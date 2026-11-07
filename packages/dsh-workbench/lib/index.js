/**
 * Parable 工作台 · 服务端半边（DSH host plugin）
 *
 * 一组同源 HTTP 路由，供浏览器里的客户端插件调用：
 * 配置读写、访谈创建与推进、模拟受访者、口语润色、记录列表与导出。
 */

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import {
  createInterview,
  listInterviews,
  openStore,
  readConfig,
  readInterview,
  summarize,
  toMarkdown,
  writeConfig,
  writeInterview,
} from './store.js'
import { appendAnswer, polishText, releaseAgent, runInterviewerTurn, runRespondentTurn, runSummary, SUMMARY_TYPES, withInterviewLock } from './interview.js'

export const name = 'parable-workbench'

/** 与 package.json 保持一致；改动时同步两处。 */
export const VERSION = '0.1.2'

/** 需要的 Cordis 服务。 */
export const inject = ['webServer', 'agentLoop', 'agentDefaultModel']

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
          const [config, interviews] = await Promise.all([readConfig(root), listInterviews(root)])
          reply(res, 200, { version: VERSION, config, interviews })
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
          const body = await readBody(req)
          const config = await readConfig(root)
          const interview = await createInterview(root, {
            config,
            title: body?.title,
            mode: body?.mode,
            respondentId: body?.respondentId,
          })
          reply(res, 201, interview)
          return
        }

        const match = route.match(/^\/interviews\/([a-zA-Z0-9-]+)(?:\/(answer|step|simulate|finish|export|debug|summary))?$/)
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

        if (action === 'summary') {
          const body = await readBody(req)
          const type = SUMMARY_TYPES.includes(body?.type) ? body.type : 'record'
          const existing = interview.summaries?.[type]
          const runningSince = existing?.status === 'running' ? Date.parse(existing.at) || 0 : 0
          if (existing?.status === 'running' && Date.now() - runningSince < SUMMARY_RUNNING_TTL) {
            throw Object.assign(new Error('这份总结正在生成，请稍候'), { statusCode: 409, code: 'SUMMARY_RUNNING' })
          }

          // 先落一个 running 标记：页面关掉再打开时能看到"生成中"。
          const startedAt = new Date().toISOString()
          await withInterviewLock(interview.id, async () => {
            const fresh = await readInterview(root, interview.id)
            if (!fresh) throw Object.assign(new Error('这场访谈的记录已不存在'), { statusCode: 404 })
            fresh.summaries = { ...(fresh.summaries ?? {}) }
            fresh.summaries[type] = { ...(fresh.summaries[type] ?? {}), status: 'running', at: startedAt }
            await writeInterview(root, fresh)
          })

          let generated
          try {
            generated = await runSummary(ctx, root, interview, type)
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
          reply(res, 200, { summaries: updated.summaries ?? {} })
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
