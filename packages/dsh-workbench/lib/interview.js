/**
 * 访谈领域逻辑：采访者与受访者各自一个 DSH session。
 * 角色设定随每场访谈的第一条消息注入，不改宿主的系统提示词。
 */

import { randomUUID } from 'node:crypto'
import { appendFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { appendMessage, readConfig, writeInterview } from './store.js'
import { composeRespondentPersona, loadCorpus, retrieve } from './corpus.js'

/** 单轮生成预算，与线上站保持一致。 */
const TURN_TIMEOUT_MS = 180_000

/** 每个访谈每个角色一个常驻 agent。 */
const agents = new Map()

/** 语料缓存：目录 → 语料对象。 */
const corpora = new Map()

/** 串行化同一场访谈的生成，避免并发写。 */
const locks = new Map()

/** 每一轮都带在最前面的通用约定：不改宿主系统提示词，只约束本轮输出。 */
const ROLE_HEADER = [
  '你正在参与一场家族传承预访谈。',
  '本次对话只做访谈，不需要使用任何工具、不执行代码、不讨论实现。',
  '只输出这个角色此刻要说的话，不要输出标签、标题、轮次编号、解释或自我评价。',
].join('\n')

/**
 * 构造一条用户消息。用普通对象而不是 DSH 内部工厂，
 * 这样插件可以装在不同版本的宿主里，不依赖具体包版本。
 * @param {string} text
 */
function userMessage(text) {
  return Object.freeze({
    id: randomUUID(),
    role: 'user',
    source: { kind: 'user' },
    content: [{ type: 'text', text }],
  })
}

/** 本轮实际选用的主要方法，决定显示的访谈阶段。 */
const TRACE_SKILLS = {
  core_vision_sensing: '愿景察觉',
  experience_probing: '经历追问',
  contradiction_testing: '张力检验',
  rule_formulation: '规则探索',
  switch: '收束转向',
  clarify: '澄清',
  pause: '暂停',
  end: '结束',
}

/** skill → 阶段：前三个技能分别对应 陈述 / 张力 / 实践。 */
const SKILL_STAGE = {
  experience_probing: '陈述',
  contradiction_testing: '张力',
  rule_formulation: '实践',
}

/** 模拟访谈专用：每轮先输出一行内部标记，服务端剥离后只把正文给受访者。 */
const TRACE_CONTRACT = [
  '',
  '',
  '# 本轮输出格式（优先于上文「只输出这个角色要说的话」的约定）',
  '',
  '必须先输出一行内部标记，空一行，再写正文。标记会被服务端删除，受访者看不到，也不要解释它：',
  '<!--PARABLE-TRACE {"focus":"当前聚焦的愿景，没有则空字符串","skill":"experience_probing","coreVisionSensing":false,"visions":[{"label":"眼力","status":"new|discussing|clear"}],"thinking":"两三句中文，说明这轮判断依据与提问意图"}-->',
  '',
  '- skill：本轮实际选用的主要方法，只能取 experience_probing（经历与认识）、contradiction_testing（重大张力）、rule_formulation（规则探索）、core_vision_sensing（核心愿景察觉）之一；需要时可以加 switch / clarify / pause / end。',
  '- coreVisionSensing：本轮是否同时启用了核心愿景察觉，布尔值；单独主导时 skill 写 core_vision_sensing。',
  '- 阶段由 skill 推出，不要另写：experience_probing＝陈述；contradiction_testing＝张力；rule_formulation＝实践；core_vision_sensing 单独主导时不改变当前阶段。',
  '- focus：当前聚焦的愿景；还没有就留空字符串。',
  '- visions：你目前识别到的传承愿景，按出现顺序，最多 6 条；label 用简短名称（2 到 6 字，如「眼力」「技术观」「人才观」），只用于记录与侧栏，细节写进 thinking，不要塞进 label；正文仍按解释性的短说法表达；状态用 new / discussing / clear。',
  '- thinking：不要复述原话，写你为什么这样判断、为什么问这一句。',
  '- 正文与标记互不影响：该有的承接、解释与追问照常写，不要为了标记压缩正文。',
  '- 正文里不要出现这个标记，也不要输出其他内部字段。',
].join('\n')

/** 非首轮的提醒：仍带完整骨架，避免模型忘掉字段。 */
const TRACE_REMINDER = [
  '（本轮格式要求，优先于其他约定：先输出一行',
  '<!--PARABLE-TRACE {"focus":"…","skill":"experience_probing|contradiction_testing|rule_formulation|core_vision_sensing","coreVisionSensing":false,"visions":[{"label":"…","status":"new|discussing|clear"}],"thinking":"…"}-->',
  '再空一行写正文。阶段由 skill 决定，不用另写。标记会被服务端删除。）',
].join('\n')

/** 依次尝试几种模型可能写出的形式，取第一个能解析出 JSON 对象的。 */
const TRACE_CANDIDATES = [
  /<!--\s*PARABLE-TRACE\s*([\s\S]*?)-->/i,
  /PARABLE-TRACE\s*[:：]?\s*(\{[\s\S]*?\})\s*(?:\n|$)/i,
  /^\s*```(?:json)?\s*(\{[\s\S]*?\})\s*```/i,
  /^\s*(\{[\s\S]*?\})\s*(?:\n\n|\n)/,
]

/**
 * 从采访者输出里剥离内部标记。
 * 解析失败时按「全部是正文」处理，避免吞掉这一轮发言。
 * @param {string} raw
 * @returns {{body: string, trace: null | {focus: string, stage: string, thinking: string, visions: {label: string, status: string}[]}}}
 */
export function extractTrace(raw) {
  const text = String(raw ?? '')
  let match = null
  for (const pattern of TRACE_CANDIDATES) {
    const found = pattern.exec(text)
    if (!found) continue
    try {
      JSON.parse(found[1])
      match = found
      break
    } catch {
      // 换下一种形式继续试。
    }
  }
  if (!match) {
    // 标记存在但 JSON 解析不了：仍把标记从正文里剔掉，避免漏到受访者眼前。
    const stray = /<!--\s*PARABLE-TRACE[\s\S]*?-->/i.exec(text)
    const cleaned = stray
      ? `${text.slice(0, stray.index)}${text.slice(stray.index + stray[0].length)}`.trim()
      : text.trim()
    return { body: cleaned, trace: null }
  }

  let trace = null
  try {
    const parsed = JSON.parse(match[1])
    const stages = ['陈述', '张力', '实践']
    const statuses = ['new', 'discussing', 'clear']
    const skill = TRACE_SKILLS[parsed?.skill] ? parsed.skill : ''
    // 阶段由技能推出；模型若仍显式给了 stage，则作为兜底。
    const stage = SKILL_STAGE[skill] ?? (stages.includes(parsed?.stage) ? parsed.stage : '')
    trace = {
      focus: typeof parsed?.focus === 'string' ? parsed.focus.trim().slice(0, 120) : '',
      skill,
      stage,
      coreVisionSensing: parsed?.coreVisionSensing === true,
      thinking: typeof parsed?.thinking === 'string' ? parsed.thinking.trim().slice(0, 800) : '',
      visions: Array.isArray(parsed?.visions)
        ? parsed.visions
          .filter((item) => item && typeof item.label === 'string' && item.label.trim())
          .slice(0, 20)
          .map((item) => ({
            label: String(item.label).trim().slice(0, 60),
            status: statuses.includes(item.status) ? item.status : 'discussing',
          }))
        : [],
    }
  } catch {
    trace = null
  }

  const body = `${text.slice(0, match.index)}${text.slice(match.index + match[0].length)}`
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim()
  return { body, trace }
}

/**
 * 组合采访者的角色设定。
 * @param {{persona?: string, skills?: string}} interviewer
 * @returns {string}
 */
export function composeInterviewerPrompt(interviewer) {
  const parts = [ROLE_HEADER, '', '# 你的角色：采访者', '', interviewer.persona?.trim() ?? '']
  if (interviewer.skills?.trim()) parts.push('', '# 访谈方法（Skills）', '', interviewer.skills.trim())
  parts.push(
    '',
    '# 输出约定',
    '',
    '- 只输出这一轮采访者要说的内容：一句追问，或一句承接加一个问题。',
    '- 不要复述整段对话，不要在开头复述对方刚说过的话。',
  )
  return parts.join('\n')
}

/**
 * 组合受访者的角色设定。
 * @param {string} persona
 * @param {string} excerpts
 * @returns {string}
 */
export function composeRespondentRole(persona, excerpts) {
  const parts = [ROLE_HEADER, '', '# 你的角色：受访者', '', persona]
  if (excerpts) {
    parts.push('', '# 可参考的记忆片段（仅供你回忆，不要提及来源、文件或检索；原文多为英文，但你一律用中文作答）', '', excerpts)
  }
  parts.push(
    '',
    '# 输出约定',
    '',
    '- 始终以这个人物本人的第一人称、他的记忆与判断作答，不要变成泛指的创业者或旁观者。',
    '- 以第一人称回答采访者最后一个问题。',
    '- **用中文回答。**引用英文原话或术语时放进中文句子里，不要整段切换成英文。',
    '- 口语、自然；有具体经历、人物或判断依据时展开讲，可以多段，通常 4 到 10 句；没有细节时再简短。',
    '- 不要为了长度重复、铺陈或总结，也不要把一段完整的回忆压成一两句结论。',
    '- 不要编造记忆片段之外的细节；想不起来就直说。',
  )
  return parts.join('\n')
}

/**
 * 把已发生的对话压成一段上下文。
 * @param {any} interview
 * @param {string} instruction
 * @returns {string}
 */
function transcript(interview, instruction) {
  const lines = []
  let round = 0
  for (const message of interview.messages) {
    if (message.actor === 'interviewer') {
      round += 1
      lines.push(`采访者（第 ${round} 轮）：${message.content}`)
    } else {
      lines.push(`受访者：${message.content}`)
    }
    lines.push('')
  }
  lines.push(instruction)
  return lines.join('\n')
}

/**
 * 从一条 assistant/message 事件里取出正文。
 * 只认 text 块；reasoning/thinking 类内容不算正文。
 * @param {any} event
 * @returns {string}
 */
function textOf(event) {
  const blocks = event?.data?.message?.content ?? []
  const text = blocks.filter((block) => block?.type === 'text').map((block) => block.text ?? '').join('').trim()
  if (text) return text
  return blocks
    .filter((block) => (typeof block === 'string' ? true : !/reason|think|analysis/i.test(String(block?.type ?? ''))))
    .map((block) => (typeof block === 'string' ? block : block?.text ?? ''))
    .join('')
    .trim()
}

/**
 * 取模型的原生推理块（reasoning / thinking / analysis），只用于调试记录。
 * @param {any} event
 * @returns {string}
 */
function reasoningOf(event) {
  const blocks = event?.data?.message?.content ?? []
  return blocks
    .filter((block) => typeof block === 'object' && /reason|think|analysis/i.test(String(block?.type ?? '')))
    .map((block) => block.text ?? '')
    .join('\n')
    .trim()
}

/**
 * 粗判一段回答是不是整段用了英文（中文占比极低）。
 * @param {string} text
 * @returns {boolean}
 */
function mostlyEnglish(text) {
  const value = String(text ?? '')
  const latin = (value.match(/[A-Za-z]/g) ?? []).length
  const cjk = (value.match(/[\u4e00-\u9fff]/g) ?? []).length
  if (latin < 80) return false
  return cjk < latin * 0.08
}

/**
 * 追加一条调试记录到 interviews/<id>.debug.jsonl，只落本机，不进仓库与正文导出。
 * @param {any} store
 * @param {any} interview
 * @param {Record<string, any>} entry
 */
async function logTurn(store, interview, entry) {
  try {
    const dir = join(store.root, 'interviews')
    await mkdir(dir, { recursive: true })
    const line = JSON.stringify({ at: new Date().toISOString(), ...entry })
    await appendFile(join(dir, `${interview.id}.debug.jsonl`), `${line}\n`, 'utf8')
  } catch (error) {
    console.warn('[parable] debug log failed:', error?.message)
  }
}

/**
 * 取（必要时创建）某个角色在本场访谈里的 agent。
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {any} store
 * @param {any} interview
 * @param {'interviewer'|'respondent'} role
 */
async function ensureAgent(ctx, store, interview, role) {
  const key = `${interview.id}:${role}`
  const existing = agents.get(key)
  if (existing) return { agent: existing, fresh: false }

  const selection = ctx.agentDefaultModel.currentSelection()
  const options = { provider: selection.provider, model: selection.model }
  if (selection.reasoningEffort) options.reasoningEffort = selection.reasoningEffort
  const agent = await ctx.agentLoop.create(
    `parable-${interview.id}-${role}-${randomUUID().slice(0, 8)}`,
    options,
    { cwd: store.root },
  )
  agents.set(key, agent)
  return { agent, fresh: true }
}

/**
 * 尝试一轮生成，返回正文；没有正文时返回事件类型摘要。
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {any} agent
 * @param {string} input
 * @returns {Promise<string | {empty: true, types: string}>}
 */
async function attempt(ctx, agent, input) {
  const collected = []
  const dispose = ctx.on('session/event', (session, event) => {
    if (session === agent.session) collected.push(event)
  })

  try {
    agent.followup(userMessage(input))
    const startedAt = Date.now()
    const deadline = startedAt + TURN_TIMEOUT_MS
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 250))
      const reply = collected.filter((event) => event.type === 'assistant/message').at(-1)
      const text = textOf(reply)
      if (text) return { text, reasoning: reasoningOf(reply), at: reply?.at ?? null }
      if (agent.status === 'idle' && Date.now() - startedAt > 3000) break
    }
  } finally {
    dispose?.()
  }

  const reply = collected.filter((event) => event.type === 'assistant/message').at(-1)
  if (reply) {
    console.warn('[parable] assistant message without text:', JSON.stringify(reply.data).slice(0, 1200))
  }
  const types = [...new Set(collected.map((event) => event.type))].join(', ')
  return { empty: true, types }
}

/**
 * 跑一轮生成；只返回思考时补一次请求。
 * 返回正文、模型原生推理（如果有）和耗时。
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {any} agent
 * @param {string} input
 * @returns {Promise<{text: string, reasoning: string, durationMs: number}>}
 */
async function runTurn(ctx, agent, input) {
  const startedAt = Date.now()
  const first = await attempt(ctx, agent, input)
  if (!first.empty) {
    return { text: first.text, reasoning: first.reasoning, durationMs: Date.now() - startedAt }
  }

  const retry = await attempt(ctx, agent, '请直接输出你这一段发言本身，不要输出思考过程，也不要空着。')
  if (!retry.empty) {
    return { text: retry.text, reasoning: retry.reasoning, durationMs: Date.now() - startedAt }
  }

  throw Object.assign(new Error(`模型没有返回正文，本轮未保存（事件：${first.types || '无'}）`), {
    statusCode: 502,
    code: 'EMPTY_REPLY',
  })
}

/**
 * 串行执行同一场访谈的一次写操作。
 * @param {string} id
 * @param {() => Promise<any>} task
 */
async function serialize(id, task) {
  const previous = locks.get(id) ?? Promise.resolve()
  const job = previous.then(task)
  locks.set(id, job.catch(() => {}))
  return job
}

/**
 * 采访者生成下一轮发言。
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {any} store
 * @param {any} interview
 */
export async function runInterviewerTurn(ctx, store, interview) {
  if (interview.status === 'ended') throw Object.assign(new Error('这场访谈已经结束'), { statusCode: 409 })
  const last = interview.messages.at(-1)
  if (!last || last.actor !== 'respondent') throw Object.assign(new Error('还没有新的回答可以回应'), { statusCode: 409 })

  return serialize(interview.id, async () => {
    const simulation = interview.mode === 'simulation'
    const role = composeInterviewerPrompt(interview.snapshot.interviewer)
    // 契约放在最后：紧邻模型要输出的位置，避免被前面的“只输出发言”盖过。
    const trailing = simulation ? `\n${TRACE_CONTRACT}` : ''
    const preamble = `${role}\n\n# 已发生的对话\n\n${transcript(interview, '请以采访者身份给出下一轮发言。')}${trailing}`
    const { agent, fresh } = await ensureAgent(ctx, store, interview, 'interviewer')

    const input = fresh ? preamble : simulation ? `${last.content}\n\n${TRACE_REMINDER}` : last.content
    const round = interview.messages.filter((message) => message.actor === 'interviewer').length + 1
    const { text: raw, reasoning, durationMs } = await runTurn(ctx, agent, input)
    const { body, trace } = simulation ? extractTrace(raw) : { body: raw, trace: null }
    if (!body) {
      await logTurn(store, interview, { role: 'interviewer', round, input, raw, reasoning, durationMs, error: 'EMPTY_BODY' })
      throw Object.assign(new Error('模型只返回了内部标记，没有正文；本轮未保存，请重试'), { statusCode: 502, code: 'EMPTY_REPLY' })
    }
    appendMessage(interview, 'interviewer', body, trace ? { trace } : {})
    await writeInterview(store, interview)
    await logTurn(store, interview, {
      role: 'interviewer',
      round,
      fresh,
      input,
      raw,
      body,
      reasoning,
      trace,
      durationMs,
    })
    return interview
  })
}

/**
 * 读取受访者语料（带缓存）。
 * 先找 $DSH_HOME 下的副本，没有再退回插件自带的 jobs/。
 * @param {any} store
 * @param {any} respondent
 */
async function respondentCorpus(store, respondent) {
  if (!respondent?.corpus) return null
  const relative = String(respondent.corpus).replace(/^jobs[\\/]/, '')
  const candidates = [
    join(store.root, respondent.corpus),
    join(fileURLToPath(new URL('../jobs/', import.meta.url)), relative),
  ]

  for (const dir of candidates) {
    if (corpora.has(dir)) return corpora.get(dir)
  }
  for (const dir of candidates) {
    const loaded = await loadCorpus(dir)
    if (loaded) {
      corpora.set(dir, loaded)
      return loaded
    }
  }
  return null
}

/**
 * 受访者生成一轮回答。
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {any} store
 * @param {any} interview
 */
export async function runRespondentTurn(ctx, store, interview) {
  if (interview.status === 'ended') throw Object.assign(new Error('这场访谈已经结束'), { statusCode: 409 })
  const respondent = interview.snapshot?.respondent
  if (!respondent) throw Object.assign(new Error('这场访谈没有配置模拟受访者'), { statusCode: 409 })
  const last = interview.messages.at(-1)
  if (!last || last.actor !== 'interviewer') throw Object.assign(new Error('请先让采访者提问'), { statusCode: 409 })

  return serialize(interview.id, async () => {
    // 老访谈快照里没有 corpus：按 id 从配置补回，避免受访者丢人设与语料。
    if (!respondent.corpus) {
      const config = await readConfig(store)
      const known = config.respondents?.find((row) => row.id === respondent.id)
      if (known?.corpus) respondent.corpus = known.corpus
    }
    const corpus = await respondentCorpus(store, respondent)
    const persona = composeRespondentPersona(corpus, respondent)
    const excerpts = corpus ? retrieve(corpus, `${last.content}\n${interview.messages.at(-2)?.content ?? ''}`) : ''
    const role = composeRespondentRole(persona, excerpts)
    const preamble = `${role}\n\n# 已发生的对话\n\n${transcript(interview, `请回答采访者最新的问题：${last.content}`)}`
    const { agent, fresh } = await ensureAgent(ctx, store, interview, 'respondent')

    // 每轮再补一小段相关记忆，长访谈里不至于越答越空。
    const extra = !fresh && corpus
      ? retrieve(corpus, `${last.content}\n${interview.messages.at(-2)?.content ?? ''}`, { maxChars: 1600, maxChunks: 3, styleChars: 0 })
      : ''
    const input = fresh
      ? preamble
      : `${last.content}${extra ? `\n\n# 相关记忆片段（仅供回忆，不要提及来源、文件或检索；原文多为英文，你仍用中文回答）\n\n${extra}` : ''}`
    const first = await runTurn(ctx, agent, input)
    let text = first.text
    let reasoning = first.reasoning
    let durationMs = first.durationMs

    // 语料多为英文，模型偶尔整段改用英文作答：补一次中文重答。
    if (mostlyEnglish(text)) {
      const retry = await runTurn(ctx, agent, '请用中文重新回答上一个问题，内容可以更精炼，但不要换语言。')
      durationMs += retry.durationMs
      if (!mostlyEnglish(retry.text)) {
        text = retry.text
        reasoning = retry.reasoning
      }
    }

    appendMessage(interview, 'respondent', text)
    await writeInterview(store, interview)
    await logTurn(store, interview, {
      role: 'respondent',
      fresh,
      input,
      text,
      reasoning,
      durationMs,
      corpus: respondent.corpus ?? null,
    })
    return interview
  })
}

/** 润色专用 agent：跨请求复用，积累过多时重建。 */
let polishAgent = null
let polishTurns = 0

/**
 * 把口语转写润色成通顺的书面表达。
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {any} store
 * @param {string} text
 * @returns {Promise<string>}
 */
export async function polishText(ctx, store, text) {
  const input = String(text ?? '').trim()
  if (!input) throw Object.assign(new Error('没有可以润色的内容'), { statusCode: 400 })
  if (input.length > 4000) throw Object.assign(new Error('这段文字太长，先删减一些再润色'), { statusCode: 400 })

  if (!polishAgent || polishTurns > 40) {
    if (polishAgent) {
      try { polishAgent.cancel({ kind: 'disposed' }) } catch { /* 已释放 */ }
    }
    const selection = ctx.agentDefaultModel.currentSelection()
    const options = { provider: selection.provider, model: selection.model }
    if (selection.reasoningEffort) options.reasoningEffort = selection.reasoningEffort
    polishAgent = await ctx.agentLoop.create(
      `parable-polish-${randomUUID().slice(0, 8)}`,
      options,
      { cwd: store.root },
    )
    polishTurns = 0
  }

  const instruction = [
    ROLE_HEADER,
    '',
    '# 你的角色：访谈转写润色助手',
    '',
    '把受访者的一段口语转写整理成通顺、自然的书面表达。',
    '- 去掉语气词、口吃和重复，补全标点，理顺断句。',
    '- 保持第一人称与原本的意思和语气，不添加任何事实、评价或总结。',
    '- 不改变说话人的用词习惯，不把它改写成书面报告。',
    '- 只输出润色后的文字本身，不要解释，不要加引号。',
    '',
    '待润色的转写：',
    input,
  ].join('\n')

  polishTurns += 1
  const { text: polished } = await runTurn(ctx, polishAgent, instruction)
  return polished.replace(/^["“”'']|["“”'']$/g, '').trim()
}

/**
 * 释放一场访谈的常驻 agent。
 * @param {string} interviewId
 */
export function releaseAgent(interviewId) {
  for (const role of ['interviewer', 'respondent']) {
    const key = `${interviewId}:${role}`
    const agent = agents.get(key)
    agents.delete(key)
    try {
      agent?.cancel?.({ kind: 'disposed' })
    } catch {
      // 已释放的 agent 再取消没有意义。
    }
  }
}
