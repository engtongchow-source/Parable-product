/**
 * Parable 工作台 · 服务端半边（DSH host plugin）
 *
 * 一组同源 HTTP 路由，供浏览器里的客户端插件调用：
 * 配置读写、访谈创建与推进、模拟受访者、口语润色、记录列表与导出。
 */

import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { basename, extname, join } from 'node:path'

import {
  createInterview,
  appendMessage,
  listInterviews,
  listTrash,
  requireActive,
  setTrashed,
  normalizeFolderName,
  openStore,
  readConfig,
  readFolders,
  readInterview,
  summarize,
  toMarkdown,
  writeConfig,
  writeFolders,
  writeInterview,
} from './store.js'
import { appendAnswer, polishText, releaseAgent, runInterviewerTurn, runRespondentTurn, runSummary, SUMMARY_TYPES, withInterviewLock } from './interview.js'
import { MAX_IMPORT_BYTES, parseDocument, transcriptFromText } from './import.js'
import { askModel, invalid, prepare, readPreparation, readSourceParagraphs, retrieveBackground, uploadSource } from './materials.js'

import { documentArchive } from './documents.js'

export const name = 'parable-workbench'

/** 与 package.json 保持一致；改动时同步两处。 */
export const VERSION = '0.7.1'

/** 需要的 Cordis 服务。 */
export const inject = ['webServer', 'agentLoop', 'agentDefaultModel', 'llm']

/** 本插件独占的 HTTP 路由前缀。 */
const PREFIX = '/parable-api'

/** 生成中的总结超过这个时长视为中断，允许重新生成。 */
const SUMMARY_RUNNING_TTL = 10 * 60 * 1000

/**
 * 写一个 JSON 响应。
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {unknown} payload
 */
function reply(res, status, payload) {
  const body = JSON.stringify(payload)
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.setHeader('content-length', Buffer.byteLength(body))
  res.end(body)
}

/**
 * A preview is replaceable, the terminal result is authoritative. Coalesce rapid model chunks
 * and let background writes finish if the viewer leaves; never persist the transport preview.
 */
async function modelOutput(req, res, work) {
  if (!String(req.headers.accept).includes('application/x-ndjson')) {
    reply(res, 200, await work())
    return
  }
  res.writeHead(200, { 'content-type':'application/x-ndjson; charset=utf-8', 'cache-control':'no-store', 'x-accel-buffering':'no' })
  res.flushHeaders()
  const send = event => { if (!res.destroyed && !res.writableEnded) res.write(JSON.stringify(event) + '\n') }
  let pending, timer, lastSent = 0
  const flush = () => {
    clearTimeout(timer); timer = undefined
    if (pending === undefined || res.destroyed || res.writableNeedDrain) return
    send({ stage:'preview', value:pending }); pending = undefined; lastSent = Date.now()
  }
  const lifetime = new AbortController()
  const closed = () => { clearTimeout(timer); lifetime.abort() }
  res.once('close', closed)
  try {
    const value = await work(value => {
      if (res.destroyed) return
      pending = value
      if (Date.now() - lastSent >= 60) flush()
      else timer ??= setTimeout(flush, 60)
    }, lifetime.signal)
    flush()
    send({ stage:'ready', value })
  } catch (error) {
    send({ stage:'error', message:String(error?.message || error), code:error?.code })
  } finally {
    clearTimeout(timer); res.off('close', closed)
    if (!res.destroyed) res.end()
  }
}

/**
 * 读取 JSON 请求体。
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<any>}
 */
async function readBody(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  if (chunks.length === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw Object.assign(new Error('请求体不是合法 JSON'), { statusCode: 400 })
  }
}

/** 读取原始二进制请求体（用于文件导入）。 */
async function readRawBody(req, limit = MAX_IMPORT_BYTES, tooLarge = '文件太大，请拆分后再导入（上限 15MB）') {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) {
      throw Object.assign(new Error(tooLarge), { statusCode: 413, code: 'FILE_TOO_LARGE' })
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

/**
 * Cordis 插件入口。
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export function apply(ctx, config = {}) {
  let archive
  let storePromise
  const store = () => (storePromise ??= openStore(config.dataHome))

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: PREFIX,
    handler: async (req, res) => {
      try {
        const url = new URL(String(req.url ?? '/'), 'http://localhost')
        const route = url.pathname.slice(PREFIX.length) || '/'
        const method = req.method ?? 'GET'

        if (route === '/ping') {
          reply(res, 200, { ok: true, plugin: name, version: VERSION, runtime: process.version, now: new Date().toISOString() })
          return
        }

        // 与 DSH 的登录态共用一个门：经隧道或反代暴露时，没持有会话 cookie 的请求会被拒。
        const connection = typeof ctx.get === 'function' ? ctx.get('connection') : undefined
        const rejection = connection?.requestRejection?.(req)
        if (rejection) {
          res.statusCode = rejection
          res.end()
          return
        }

        const root = await store()

        if (route === '/assets/mural.jpg' && method === 'GET') {
          const file = await readFile(new URL('../assets/mural.jpg', import.meta.url))
          res.statusCode = 200
          res.setHeader('content-type', 'image/jpeg')
          res.setHeader('cache-control', 'public, max-age=3600')
          res.setHeader('content-length', file.length)
          res.end(file)
          return
        }

        const speechStatus = route === '/speech/status' && method === 'GET'
        if (speechStatus || (route === '/speech' && (method === 'GET' || method === 'POST'))) {
          // Resolve at request time: enabling/disabling the optional DSH bundle can happen live.
          // Audio remains in memory and only the selected host-local provider may receive it.
          const speech = ctx.get?.('speechController')
          const catalog = speech && await speech.catalog()
          const local = catalog?.providers.filter(item => item.location === 'host-local') || []
          const provider = local.find(item => item.id === catalog.selection.providerId) || local[0]
          // Readiness is observable before installation. Keep this endpoint read-only. Mutations go
          // through the client's permission-checked DSH Remote with its own authenticated identity.
          if (!provider) {
            if (speechStatus) { reply(res, 200, { phase:'needs-enable' }); return }
            throw invalid('本地语音输入尚未启用，请在工作台点击「语音输入」完成准备。', 409)
          }
          const state = provider.preparation
          if (speechStatus) {
            reply(res, 200, { phase:state.phase, providerId:provider.id, providerName:provider.name,
              completedBytes:state.completedBytes, totalBytes:state.totalBytes, message:state.message,
              maxDurationSeconds:catalog.maxDurationSeconds, maxAudioBytes:catalog.maxAudioBytes })
            return
          }
          if (!['ready','standby','waking'].includes(state.phase)) {
            const message = state.phase === 'failed' ? '语音模型准备失败：' + state.message
              : state.phase === 'downloading' ? '宿主正在下载本地语音模型，请在插件页查看进度。'
              : ['checking','loading'].includes(state.phase) ? '宿主正在检查或加载语音模型，请稍后再试。'
              : '请在 DeepSeek Harness 的「插件 → 语音输入」中准备本地模型。'
            throw invalid(message, 409)
          }
          if (method === 'GET') { reply(res, 200, { providerId:provider.id, maxDurationSeconds:catalog.maxDurationSeconds, maxAudioBytes:catalog.maxAudioBytes }); return }
          if (url.searchParams.get('provider') !== provider.id) throw invalid('语音引擎已切换，请重新录音。', 409)
          const bytes = await readRawBody(req, catalog.maxAudioBytes, '录音超过宿主大小限制，请分段听写。')
          if (res.destroyed) return
          const abort = new AbortController()
          const cancel = () => abort.abort()
          res.once('close', cancel)
          try {
            const result = await speech.transcribe({ audioBase64:bytes.toString('base64'), providerId:provider.id,
              language:provider.languages.includes('zh') ? 'zh' : catalog.selection.language }, abort.signal)
            if (!res.destroyed) reply(res, 200, { text:result.text })
          } catch (error) { throw invalid('宿主转写失败：' + error.message, 502) }
          finally { res.off('close', cancel) }
          return
        }

        if (route === '/state' && method === 'GET') {
          const [config, interviews, folders] = await Promise.all([readConfig(root), listInterviews(root), readFolders(root)])
          reply(res, 200, { version: VERSION, config, interviews, folders })
          return
        }

        archive ??= documentArchive(ctx, root)
        const bin = route.match(/^\/trash\/(documents|interviews)$/)
        if (bin && method === 'GET') {
          reply(res, 200, await listTrash(root, bin[1]))
          return
        }
        const recycle = route.match(/^\/(documents|interviews)\/([a-zA-Z0-9-]{1,80})(\/restore)?$/)
        if (recycle && (recycle[3] ? method === 'POST' : method === 'DELETE')) {
          const [, type, id, restore] = recycle
          const result = await withInterviewLock('trash/' + type + '/' + id, async () => {
            if (type === 'documents') return archive.trash(id, !restore)
            const record = await readInterview(root, id)
            if (!record) throw invalid('找不到这条记录', 404)
            return setTrashed(root, type, id, record.title, !restore)
          })
          reply(res, 200, result)
          return
        }
        if (route === '/documents' && method === 'GET') {
          reply(res, 200, await archive.list())
          return
        }
        if (route === '/documents' && method === 'POST') {
          reply(res, 201, await archive.upload(url.searchParams.get('name') || '', await readRawBody(req)))
          return
        }
        const documentRoute = route.match(/^\/documents\/([a-f0-9]{64})(?:\/(analyze|transcript|preview))?$/)
        if (documentRoute) {
          const [, id, action] = documentRoute
          if (!action && method === 'GET') reply(res, 200, await archive.detail(id))
          else if (!action && method === 'PUT') reply(res, 200, await archive.label(id, await readBody(req)))
          else if (action === 'analyze' && method === 'POST') reply(res, 202, await archive.analyze(id))
          else if (action === 'preview' && method === 'GET') {
            await modelOutput(req, res, (notify, signal) => archive.follow(id, notify, signal))
          } else if (action === 'transcript' && method === 'GET') {
            const doc = await archive.detail(id)
            const parsed = transcriptFromText(doc.paragraphs.join('\n'), doc.name, doc.format)
            reply(res, 200, { ...parsed, messages: undefined, turns: parsed.messages.length, sample: parsed.messages.slice(0, 6) })
          } else reply(res, 405, { error: '不支持的文档操作' })
          return
        }
        if (route === '/materials' && method === 'POST') {
          reply(res, 201, await uploadSource(root, url.searchParams.get('name') || '', await readRawBody(req)))
          return
        }
        if (route === '/preparations' && method === 'POST') {
          const input = await readBody(req)
          if (req.headers.accept === 'application/x-ndjson') {
            // 进度随同一次 POST 返回；浏览器拿到最终编号后才创建访谈。
            res.writeHead(200, { 'content-type':'application/x-ndjson; charset=utf-8', 'cache-control':'no-store' })
            const send = event => {
              if (res.destroyed) throw invalid('准备页面已断开', 499)
              res.write(JSON.stringify(event) + '\n')
            }
            try {
              const prep = await prepare(ctx, root, input, send)
              send({ stage:'ready', id:prep.id })
            } catch (error) { if (!res.destroyed) send({ stage:'error', message:error.message }) }
            res.end()
          } else reply(res, 201, await prepare(ctx, root, input))
          return
        }
        const preparationRoute = route.match(/^\/preparations\/([\w-]+)(?:\/sources\/(\d+))?$/)
        if (preparationRoute && method === 'GET') {
          const prep = await readPreparation(root, preparationRoute[1])
          const page = Number(url.searchParams.get('p') || 1)
          if (!Number.isSafeInteger(page) || page < 1) throw invalid('无效段号')
          const publicView = { id: prep.id, person: prep.person, evidence: prep.evidence, brief: prep.brief, briefItems: prep.briefItems || [] }
          reply(res, 200, preparationRoute[2] === undefined ? publicView : await readSourceParagraphs(root, prep, Number(preparationRoute[2]), page, req.headers['x-parable-private']))
          return
        }

        if (route === '/folders' && method === 'POST') {
          const body = await readBody(req)
          const name = normalizeFolderName(body?.name)
          if (!name) throw Object.assign(new Error('文件夹名称不能为空'), { statusCode: 400 })
          const folders = await readFolders(root)
          if (folders.some((folder) => folder.name === name)) {
            throw Object.assign(new Error('已经有同名文件夹了'), { statusCode: 409, code: 'FOLDER_EXISTS' })
          }
          const folder = { id: randomUUID().slice(0, 8), name, createdAt: new Date().toISOString() }
          folders.push(folder)
          await writeFolders(root, folders)
          reply(res, 201, { folder, folders })
          return
        }

        const folderMatch = route.match(/^\/folders\/([a-zA-Z0-9-]+)$/)
        if (folderMatch && method === 'PUT') {
          const body = await readBody(req)
          const id = folderMatch[1]
          const name = normalizeFolderName(body?.name)
          if (!name) throw Object.assign(new Error('文件夹名称不能为空'), { statusCode: 400 })
          const folders = await readFolders(root)
          if (folders.some((folder) => folder.id !== id && folder.name === name)) {
            throw Object.assign(new Error('已经有同名文件夹了'), { statusCode: 409, code: 'FOLDER_EXISTS' })
          }
          const target = folders.find((folder) => folder.id === id)
          if (!target) throw Object.assign(new Error('文件夹不存在'), { statusCode: 404 })
          target.name = name
          await writeFolders(root, folders)
          reply(res, 200, { folders })
          return
        }

        if (folderMatch && method === 'DELETE') {
          const id = folderMatch[1]
          const folders = await readFolders(root)
          const next = folders.filter((folder) => folder.id !== id)
          if (next.length === folders.length) throw Object.assign(new Error('文件夹不存在'), { statusCode: 404 })
          await writeFolders(root, next)
          // 里面的记录退回未分类，不删数据。
          const rows = await listInterviews(root, { includeTrashed: true })
          for (const row of rows) {
            if (row.folder !== id) continue
            const fresh = await readInterview(root, row.id)
            if (!fresh) continue
            fresh.folder = ''
            await writeInterview(root, fresh)
          }
          reply(res, 200, { folders: next })
          return
        }

        if (route === '/import/preview' && method === 'POST') {
          const filename = url.searchParams.get('filename') || 'import.txt'
          const buffer = await readRawBody(req)
          const parsed = parseDocument(buffer, filename)
          const token = randomUUID().slice(0, 8)
          const tmpDir = join(root.root, 'imports', 'tmp')
          await mkdir(tmpDir, { recursive: true })
          await writeFile(join(tmpDir, `${token}${extname(filename).toLowerCase()}`), buffer)
          reply(res, 200, {
            token,
            filename,
            title: parsed.title,
            format: parsed.format,
            speakers: parsed.speakers,
            turns: parsed.messages.length,
            chars: parsed.chars,
            sample: parsed.messages.slice(0, 6),
          })
          return
        }

        if (route === '/interviews/import' && method === 'POST') {
          const body = await readBody(req)
          const token = String(body?.token ?? '').replace(/[^a-zA-Z0-9-]/g, '')
          const tmpDir = join(root.root, 'imports', 'tmp')
          let fileName, buffer, parsed
          if (body.documentId) {
            const doc = await archive.detail(body.documentId)
            const original = await archive.original(doc.id)
            fileName = original.name
            buffer = original.bytes
            parsed = transcriptFromText(doc.paragraphs.join('\n'), doc.name, doc.format)
          } else {
            // 兼容仍持有旧版导入预览令牌的客户端。
            const names = await readdir(tmpDir).catch(() => [])
            fileName = names.find(name => name.startsWith(token + '.'))
            if (!token || !fileName) throw invalid('导入文件已过期，请重新选择')
            buffer = await readFile(join(tmpDir, fileName))
            parsed = parseDocument(buffer, fileName)
          }
          const id = randomUUID()
          const now = new Date().toISOString()
          const folders = await readFolders(root)
          const folder = folders.some((item) => item.id === body?.folder) ? body.folder : ''
          const interview = {
            id,
            title: String(body?.title ?? parsed.title).trim().slice(0, 120) || parsed.title,
            mode: 'import',
            source: 'import',
            format: parsed.format,
            originalName: basename(String(body?.originalName || fileName)).replace(/[<>:"|?*]/g, '_').slice(-160) || fileName,
            respondentName: String(body?.respondentName ?? '').replace(/\s+/g, ' ').trim().slice(0, 40),
            status: 'ended',
            folder,
            createdAt: now,
            endedAt: now,
            snapshot: { interviewer: { version: 'import' }, importedAt: now },
            messages: parsed.messages.map((message) => ({
              id: randomUUID(),
              actor: message.actor,
              content: message.content,
              at: now,
            })),
            summaries: {},
          }
          const dir = join(root.root, 'imports', id)
          await mkdir(dir, { recursive: true })
          await writeFile(join(dir, interview.originalName || fileName), buffer)
          await writeInterview(root, interview)
          if (!body.documentId) await unlink(join(tmpDir, fileName)).catch(() => {})
          reply(res, 201, interview)
          return
        }

        if (route === '/polish' && method === 'POST') {
          const body = await readBody(req)
          await modelOutput(req, res, async notify => ({ text: await polishText(ctx, root, body?.text, notify) }))
          return
        }

        if (route === '/config' && method === 'PUT') {
          const body = await readBody(req)
          if (!body?.interviewer?.name || typeof body?.interviewer?.persona !== 'string') {
            throw Object.assign(new Error('配置缺少采访者名称或人设'), { statusCode: 400 })
          }
          await writeConfig(root, body)
          reply(res, 200, body)
          return
        }

        if (route === '/interviews' && method === 'POST') {
          const body = await readBody(req)
          const config = await readConfig(root)
          if (body.preparationId) {
            const prep = await readPreparation(root, body.preparationId)
            // 同一次准备仅创建一次；重试直接恢复，不重复计费或生成首问。
            const created = await withInterviewLock(prep.id, async () => {
              const existing = await readInterview(root, prep.id)
              if (existing) {
                await requireActive(root, 'interviews', prep.id)
                return existing
              }
              const clue = prep.evidence[Number(body.topic) || 0]
              const opening = body.freeOpening ? '' : clue?.question
              return createInterview(root, { config, preparationId: prep.id, person: prep.person, opening,
                host: body.host === 'lawyer' ? 'lawyer' : 'ai', title: body.title || prep.person + '的传承访谈' })
            })
            reply(res, 201, created)
            return
          }
          const interview = await createInterview(root, {
            config,
            host: body.mode === 'human' && body.host === 'lawyer' ? 'lawyer' : undefined,
            title: body?.title,
            mode: body?.mode,
            respondentId: body?.respondentId,
          })
          reply(res, 201, interview)
          return
        }

        const match = route.match(/^\/interviews\/([a-zA-Z0-9-]+)(?:\/(answer|step|simulate|finish|export|debug|summary|folder|host|live|suggest|speech-token))?$/)
        if (!match) {
          reply(res, 404, { error: '接口不存在', code: 'NOT_FOUND' })
          return
        }

        const [, id, action] = match
        await requireActive(root, 'interviews', id)
        const interview = await readInterview(root, id)
        if (!interview) {
          reply(res, 404, { error: '访谈不存在', code: 'NOT_FOUND' })
          return
        }

        if (method === 'GET' && action === undefined) {
          reply(res, 200, interview)
          return
        }

        if (method === 'GET' && action === 'export') {
          const summaryType = url.searchParams.get('summary')
          if (SUMMARY_TYPES.includes(summaryType)) {
            const saved = interview.summaries?.[summaryType]
            if (!saved?.text) {
              reply(res, 404, { error: '这份总结还没有生成', code: 'NO_SUMMARY' })
              return
            }
            const body = `# ${interview.title} · ${summaryType === 'record' ? '访谈纪要' : '采访者复盘'}\n\n${saved.text}\n`
            res.statusCode = 200
            res.setHeader('content-type', 'text/markdown; charset=utf-8')
            res.setHeader('content-disposition', `attachment; filename="parable-${id}-${summaryType}.md"`)
            res.end(body)
            return
          }
          const format = url.searchParams.get('format') === 'json' ? 'json' : 'md'
          const body = format === 'json' ? JSON.stringify(interview, null, 2) : toMarkdown(interview)
          res.statusCode = 200
          res.setHeader('content-type', format === 'json' ? 'application/json; charset=utf-8' : 'text/markdown; charset=utf-8')
          res.setHeader('content-disposition', `attachment; filename="parable-${id}.${format}"`)
          res.end(body)
          return
        }

        // 调试记录：每轮的输入、原始输出、原生推理、技能与耗时（JSONL，仅本机）。
        if (method === 'GET' && action === 'debug') {
          try {
            const body = await readFile(join(root, 'interviews', `${id}.debug.jsonl`))
            res.statusCode = 200
            res.setHeader('content-type', 'application/x-ndjson; charset=utf-8')
            res.setHeader('content-disposition', `attachment; filename="parable-${id}.debug.jsonl"`)
            res.end(body)
          } catch {
            reply(res, 404, { error: '这场访谈还没有调试记录', code: 'NO_DEBUG_LOG' })
          }
          return
        }

        if (method === 'PUT' && action === 'folder') {
          const body = await readBody(req)
          const folders = await readFolders(root)
          const folder = folders.some((item) => item.id === body?.folder) ? body.folder : ''
          const updated = await withInterviewLock(interview.id, async () => {
            const fresh = await readInterview(root, interview.id)
            if (!fresh) throw Object.assign(new Error('这场访谈的记录已不存在'), { statusCode: 404 })
            fresh.folder = folder
            await writeInterview(root, fresh)
            return fresh
          })
          reply(res, 200, summarize(updated))
          return
        }

        if (method === 'PUT' && action === 'summary') {
          const body = await readBody(req)
          const type = SUMMARY_TYPES.includes(body?.type) ? body.type : 'record'
          if (typeof body?.text !== 'string') throw Object.assign(new Error('缺少总结正文'), { statusCode: 400 })
          const updated = await withInterviewLock(interview.id, async () => {
            const fresh = await readInterview(root, interview.id)
            if (!fresh) throw Object.assign(new Error('这场访谈的记录已不存在'), { statusCode: 404 })
            fresh.summaries = { ...(fresh.summaries ?? {}) }
            fresh.summaries[type] = { ...(fresh.summaries[type] ?? {}), text: body.text, editedAt: new Date().toISOString() }
            await writeInterview(root, fresh)
            return fresh
          })
          reply(res, 200, { summaries: updated.summaries ?? {} })
          return
        }

        if (method !== 'POST') {
          reply(res, 405, { error: '方法不支持', code: 'METHOD_NOT_ALLOWED' })
          return
        }

        if (['host', 'live', 'suggest', 'speech-token'].includes(action)) {
          if (interview.status !== 'active' || interview.mode !== 'human') throw invalid('需要进行中的真人访谈', 409)
          const body = await readBody(req)
          if (action === 'speech-token') {
            if (interview.host !== 'lawyer') throw invalid('双人收音需要律师主持', 409)
            const key = process.env.PARABLE_DEEPGRAM_KEY
            if (!key) throw invalid('尚未配置双人云转写。可使用按角色听写或键入。', 409)
            const result = await fetch('https://api.deepgram.com/v1/auth/grant', {
              method: 'POST', headers: { Authorization: 'Token ' + key }, signal: AbortSignal.timeout(15000),
            })
            if (!result.ok) throw invalid('无法获取临时语音凭据，请检查转写服务配置', 502)
            reply(res, 200, { token: (await result.json()).access_token })
            return
          }
          if (action === 'suggest') {
            if (interview.host !== 'lawyer') throw invalid('仅律师主持可请求现场建议', 409)
            const prep = interview.preparationId ? await readPreparation(root, interview.preparationId) : null
            const turns = interview.messages.slice(-8).map(m => ({ actor: m.actor, text: m.content.slice(-1800) }))
            for (const item of (Array.isArray(body.draft) ? body.draft.slice(-8) : [])) {
              if (typeof item.text === 'string' && ['interviewer','respondent'].includes(item.actor)) turns.push({actor:item.actor, text:item.text.slice(-1800)})
            }
            const background = retrieveBackground(prep, turns.at(-1)?.text || '')
            await modelOutput(req, res, async notify => {
              const question = await askModel(ctx, '你是律师的访谈助手。根据最新实际回答和获准材料给出一个适合当面的中文开放式追问，仅返回问句。保留归属，接纳更正，不重复已答问题。', {
                turns, background,
              }, { onText:notify })
              return { question, references: background ? JSON.parse(background).sources : [], after: interview.messages.at(-1)?.id || '' }
            })
            return
          }
          const updated = await withInterviewLock(id, async () => {
            const fresh = await readInterview(root, id)
            if (fresh?.status !== 'active') throw invalid('访谈已结束', 409)
            if (action === 'host') {
              if (!['lawyer', 'ai'].includes(body.host)) throw invalid('无效主持方式')
              fresh.host = body.host
              if (body.host === 'ai' && !fresh.messages.length) appendMessage(fresh, 'interviewer', '您今天最想从哪件事讲起？')
              releaseAgent(id)
            } else {
              if (fresh.host !== 'lawyer') throw invalid('主持方式已经改变', 409)
              if (!Array.isArray(body.segments) || !body.segments.length) throw invalid('没有要保存的发言')
              for (const s of body.segments) {
                if (!/^[a-zA-Z0-9-]{8,80}$/.test(s.id || '') || !['interviewer', 'respondent'].includes(s.actor) || typeof s.content !== 'string' || !s.content.trim()) throw invalid('请核对每段文字和说话人')
                if (fresh.messages.some(m => m.id === s.id)) continue
                appendMessage(fresh, s.actor, s.content, { id: s.id, host: 'lawyer', rawText: String(s.rawText || ''), capturedAt: s.at || null })
              }
            }
            return writeInterview(root, fresh)
          })
          reply(res, 200, updated)
          return
        }

        if (action === 'summary') {
          const body = await readBody(req)
          const type = SUMMARY_TYPES.includes(body?.type) ? body.type : 'record'
          if (interview.source === 'import' && type === 'interviewer') {
            throw Object.assign(new Error('导入记录只生成访谈纪要，不提供采访者总结'), { statusCode: 400, code: 'SUMMARY_NOT_AVAILABLE' })
          }
          // 先落一个 running 标记：页面关掉再打开时能看到"生成中"。
          const startedAt = new Date().toISOString()
          await withInterviewLock(interview.id, async () => {
            const fresh = await readInterview(root, interview.id)
            if (!fresh) throw Object.assign(new Error('这场访谈的记录已不存在'), { statusCode: 404 })
            const existing = fresh.summaries?.[type]
            const runningSince = existing?.status === 'running' ? Date.parse(existing.at) || 0 : 0
            if (existing?.status === 'running' && Date.now() - runningSince < SUMMARY_RUNNING_TTL) {
              throw Object.assign(new Error('这份总结正在生成，请稍候'), { statusCode: 409, code: 'SUMMARY_RUNNING' })
            }
            fresh.summaries = { ...(fresh.summaries ?? {}) }
            fresh.summaries[type] = { ...(fresh.summaries[type] ?? {}), status: 'running', at: startedAt }
            await writeInterview(root, fresh)
          })

          await modelOutput(req, res, async notify => {
            let generated
            try {
              generated = await runSummary(ctx, root, interview, type, notify)
            } catch (error) {
              await withInterviewLock(interview.id, async () => {
                const fresh = await readInterview(root, interview.id)
                if (!fresh) return
                fresh.summaries = { ...(fresh.summaries ?? {}) }
                fresh.summaries[type] = {
                  ...(fresh.summaries[type] ?? {}),
                  status: 'failed',
                  error: String(error?.message ?? error).slice(0, 300),
                  at: new Date().toISOString(),
                }
                await writeInterview(root, fresh)
              })
              throw error
            }

            const updated = await withInterviewLock(interview.id, async () => {
              const fresh = await readInterview(root, interview.id)
              if (!fresh) throw Object.assign(new Error('这场访谈的记录已不存在'), { statusCode: 404 })
              fresh.summaries = { ...(fresh.summaries ?? {}) }
              fresh.summaries[type] = { ...generated, status: 'done' }
              await writeInterview(root, fresh)
              return fresh
            })
            return { summaries: updated.summaries ?? {} }
          })
          return
        }

        if (action === 'answer') {
          const body = await readBody(req)
          const updated = await appendAnswer(root, interview.id, body?.content)
          reply(res, 200, updated)
          return
        }

        if (action === 'step') {
          await modelOutput(req, res, notify => runInterviewerTurn(ctx, root, interview, notify))
          return
        }

        if (action === 'simulate') {
          await modelOutput(req, res, notify => runRespondentTurn(ctx, root, interview, notify))
          return
        }

        if (action === 'finish') {
          const updated = await withInterviewLock(interview.id, async () => {
            const fresh = await readInterview(root, interview.id)
            if (!fresh) throw Object.assign(new Error('这场访谈的记录已不存在'), { statusCode: 404 })
            fresh.status = 'ended'
            fresh.endedAt = new Date().toISOString()
            await writeInterview(root, fresh)
            return fresh
          })
          releaseAgent(interview.id)
          reply(res, 200, summarize(updated))
          return
        }

        reply(res, 405, { error: '方法不支持', code: 'METHOD_NOT_ALLOWED' })
      } catch (error) {
        if (res.destroyed || res.writableEnded) return
        const status = Number(error?.statusCode) || 500
        reply(res, status, {
          error: status === 500 ? '访谈服务暂时无法完成请求，请稍后重试。' : String(error?.message ?? error),
          code: error?.code ?? 'INTERNAL',
          ...(status === 500 ? { detail: String(error?.message ?? error) } : {}),
        })
      }
    },
  }), 'parable-workbench: /parable-api routes')
}
