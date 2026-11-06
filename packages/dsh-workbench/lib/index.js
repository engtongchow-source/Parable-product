/**
 * Parable 工作台 · 服务端半边（DSH host plugin）
 *
 * 一组同源 HTTP 路由，供浏览器里的客户端插件调用：
 * 配置读写、访谈创建与推进、模拟受访者、口语润色、记录列表与导出。
 */

import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import {
  appendMessage,
  clearFolderFromInterviews,
  createInterview,
  listInterviews,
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
import { appendAnswer, polishText, releaseAgent, runInterviewerTurn, runRespondentTurn, runSummary, SUMMARY_MODES, withInterviewLock } from './interview.js'
import { MAX_IMPORT_BYTES, parseDocument } from './import.js'

export const name = 'parable-workbench'

/** 与 package.json 保持一致；改动时同步两处。 */
export const VERSION = '0.0.69'

/** 需要的 Cordis 服务。 */
export const inject = ['webServer', 'agentLoop', 'agentDefaultModel']

/** 本插件独占的 HTTP 路由前缀。 */
const PREFIX = '/parable-api'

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
 * 读取 JSON 请求体。
 * @param {import('node:http').IncomingMessage} req
 * @param {number} [limit] 上限字节数，导入纪要时放宽
 * @returns {Promise<any>}
 */
async function readBody(req, limit = 2 * 1024 * 1024) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) {
      throw Object.assign(new Error('请求内容太大'), { statusCode: 413, code: 'BODY_TOO_LARGE' })
    }
    chunks.push(chunk)
  }
  if (chunks.length === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw Object.assign(new Error('请求体不是合法 JSON'), { statusCode: 400 })
  }
}

/**
 * 把请求里的文件夹 id 收敛成真实存在的那一个，找不到就归到未分类。
 * @param {{id: string}[]} folders
 * @param {unknown} value
 * @returns {string}
 */
function pickFolder(folders, value) {
  const id = typeof value === 'string' ? value.trim() : ''
  return id && folders.some((folder) => folder.id === id) ? id : ''
}

/**
 * Cordis 插件入口。
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export function apply(ctx) {
  let storePromise
  const store = () => (storePromise ??= openStore())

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

        if (route === '/state' && method === 'GET') {
          const [config, interviews, folders] = await Promise.all([
            readConfig(root),
            listInterviews(root),
            readFolders(root),
          ])
          reply(res, 200, { version: VERSION, config, folders, interviews })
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
        if (folderMatch && method === 'DELETE') {
          const folders = await readFolders(root)
          const kept = folders.filter((folder) => folder.id !== folderMatch[1])
          if (kept.length === folders.length) {
            reply(res, 404, { error: '文件夹不存在', code: 'NOT_FOUND' })
            return
          }
          await writeFolders(root, kept)
          // 记录不能指向不存在的文件夹：一并移回「未分类」。
          await clearFolderFromInterviews(root, folderMatch[1])
          reply(res, 200, { folders: kept })
          return
        }

        // 导入：浏览器把文件读成 base64 发上来，服务端解析成逐轮问答，先回预览。
        if (route === '/import/document' && method === 'POST') {
          const body = await readBody(req, Math.ceil((MAX_IMPORT_BYTES * 4) / 3) + 8192)
          const filename = typeof body?.filename === 'string' ? body.filename.slice(0, 160) : ''
          const encoded = typeof body?.dataBase64 === 'string' ? body.dataBase64 : ''
          if (!filename || !encoded) throw Object.assign(new Error('缺少文件名或文件内容'), { statusCode: 400 })
          const buffer = Buffer.from(encoded, 'base64')
          const preview = parseDocument(buffer, filename)
          reply(res, 200, { preview })
          return
        }

        if (route === '/polish' && method === 'POST') {
          const body = await readBody(req)
          const polished = await polishText(ctx, root, body?.text)
          reply(res, 200, { text: polished })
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
          const body = await readBody(req, Math.ceil((MAX_IMPORT_BYTES * 4) / 3) + 8192)
          const config = await readConfig(root)
          const folders = await readFolders(root)
          const interview = await createInterview(root, {
            config,
            title: body?.title,
            mode: body?.mode,
            respondentId: body?.respondentId,
            folder: pickFolder(folders, body?.folder),
            respondentName: body?.respondentName,
            importMessages: body?.importMessages,
          })
          reply(res, 201, interview)
          return
        }

        const match = route.match(/^\/interviews\/([a-zA-Z0-9-]+)(?:\/(answer|step|simulate|finish|export|debug|meta|summary))?$/)
        if (!match) {
          reply(res, 404, { error: '接口不存在', code: 'NOT_FOUND' })
          return
        }

        const [, id, action] = match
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

        if (method !== 'POST') {
          reply(res, 405, { error: '方法不支持', code: 'METHOD_NOT_ALLOWED' })
          return
        }

        // 导入的纪要是只读的：可以总结、导出、移动，但不再生成对话。
        if ((action === 'answer' || action === 'step' || action === 'simulate') && interview.source === 'import') {
          throw Object.assign(new Error('导入的纪要不能再往下生成对话，可以生成总结或导出'), {
            statusCode: 409,
            code: 'IMPORTED_RECORD',
          })
        }

        if (action === 'meta') {
          const body = await readBody(req)
          const folders = await readFolders(root)
          const updated = await withInterviewLock(interview.id, async () => {
            const fresh = await readInterview(root, interview.id)
            if (!fresh) throw Object.assign(new Error('这场访谈的记录已不存在'), { statusCode: 404 })
            if (typeof body?.folder === 'string') fresh.folder = pickFolder(folders, body.folder)
            if (typeof body?.respondentName === 'string') {
              fresh.respondentName = body.respondentName.replace(/\s+/g, ' ').trim().slice(0, 40)
            }
            if (typeof body?.title === 'string' && body.title.trim()) fresh.title = body.title.trim().slice(0, 120)
            await writeInterview(root, fresh)
            return fresh
          })
          reply(res, 200, updated)
          return
        }

        if (action === 'summary') {
          const body = await readBody(req)
          const mode = SUMMARY_MODES.includes(body?.mode) ? body.mode : 'whole'
          const updated = await runSummary(ctx, root, interview, mode)
          reply(res, 200, updated)
          return
        }

        if (action === 'answer') {
          const body = await readBody(req)
          const updated = await appendAnswer(root, interview.id, body?.content)
          reply(res, 200, updated)
          return
        }

        if (action === 'step') {
          const updated = await runInterviewerTurn(ctx, root, interview)
          reply(res, 200, updated)
          return
        }

        if (action === 'simulate') {
          const updated = await runRespondentTurn(ctx, root, interview)
          reply(res, 200, updated)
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
