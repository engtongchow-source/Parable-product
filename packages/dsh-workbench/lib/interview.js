/**
 * 访谈领域逻辑：采访者与受访者各自一个 DSH session。
 * 角色设定随每场访谈的第一条消息注入，不改宿主的系统提示词。
 */

import { randomUUID } from 'node:crypto'
import { appendFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { appendMessage, readConfig, readInterview, writeInterview } from './store.js'
import {
  ACTION_SKILL,
  applyVisionDelta,
  checkVisionState,
  parseVisionReply,
  restoreVisionState,
  visionContextText,
  VISION_CONTRACT,
  VISION_REMINDER,
} from './vision.js'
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

/** skill → 阶段：前三个技能分别对应 陈述 / 张力 / 实践。 */
const SKILL_STAGE = {
  experience_probing: '陈述',
  contradiction_testing: '张力',
  rule_formulation: '实践',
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
function transcript(interview, instruction, options = {}) {
  const lines = []
  let round = 0
  for (const message of interview.messages) {
    if (message.actor === 'interviewer') {
      round += 1
      lines.push(`采访者（第 ${round} 轮）：${message.content}`)
    } else if (options.ids) {
      // 给受访者消息带上 ID，采访者才能在愿景里引用来源。
      lines.push(`受访者：\n[受访者消息ID：${message.id}]\n${message.content}`)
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
async function runTurn(ctx, agent, input, retryInput = '请直接输出你这一段发言本身，不要输出思考过程，也不要空着。') {
  const startedAt = Date.now()
  const first = await attempt(ctx, agent, input)
  if (!first.empty) {
    return { text: first.text, reasoning: first.reasoning, durationMs: Date.now() - startedAt }
  }

  const retry = await attempt(ctx, agent, retryInput)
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
  const settled = job.catch(() => {})
  locks.set(id, settled)
  settled.finally(() => {
    if (locks.get(id) === settled) locks.delete(id)
  })
  return job
}

/** 在访谈的串行锁内执行一次读改写；供路由层复用。 */
export async function withInterviewLock(id, task) {
  return serialize(id, task)
}

/**
 * 人工回答：锁内重新读盘、追加受访者消息并落盘。
 * 与采访者生成共用同一把锁，避免生成期间写入的回答被覆盖。
 * @param {any} store
 * @param {string} id
 * @param {string} content
 */
export async function appendAnswer(store, id, content) {
  return serialize(id, async () => {
    const interview = await readInterview(store, id)
    if (!interview) throw Object.assign(new Error('这场访谈的记录已不存在'), { statusCode: 404 })
    if (interview.status === 'ended') throw Object.assign(new Error('这场访谈已经结束'), { statusCode: 409 })
    appendMessage(interview, 'respondent', content ?? '')
    await writeInterview(store, interview)
    return interview
  })
}

/**
 * 采访者生成下一轮发言。
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {any} store
 * @param {any} interview
 */
export async function runInterviewerTurn(ctx, store, interview) {
  return serialize(interview.id, async () => {
    // 并发或重试时重新读盘：以最新消息为准，避免基于过期快照重复生成。
    const latest = await readInterview(store, interview.id)
    if (!latest) throw Object.assign(new Error('这场访谈的记录已不存在'), { statusCode: 404 })
    interview = latest
    if (interview.status === 'ended') throw Object.assign(new Error('这场访谈已经结束'), { statusCode: 409 })
    const last = interview.messages.at(-1)
    if (!last || last.actor !== 'respondent') return interview

    const role = composeInterviewerPrompt(interview.snapshot.interviewer)
    const previous = restoreVisionState(interview.messages)
    const known = new Set(
      interview.messages.filter((message) => message.actor === 'respondent' && message.id).map((message) => message.id),
    )
    const context = visionContextText(previous)
    const stateBlock = context ? `\n\n# 上一轮愿景上下文（工作理解，允许纠正）\n${context}` : ''
    const round = interview.messages.filter((message) => message.actor === 'interviewer').length + 1

    const preamble = `${role}\n\n# 已发生的对话\n\n${transcript(interview, '请以采访者身份给出下一轮发言。', { ids: true })}\n${VISION_CONTRACT}${stateBlock}`
    const { agent, fresh } = await ensureAgent(ctx, store, interview, 'interviewer')

    const input = fresh
      ? preamble
      : `[受访者消息ID：${last.id}]\n${last.content}\n\n${VISION_REMINDER}${stateBlock}`

    let { text: raw, reasoning, durationMs } = await runTurn(ctx, agent, input)
    let parsed = parseVisionReply(raw)

    // 只有标记没有正文：补一次正文，仍然失败才报错（访谈本身不中断在上一条消息上）。
    if (!parsed.body) {
      const retry = await runTurn(ctx, agent, '请直接输出这一轮要对受访者说的话。不要只输出内部标记，也不要空着。')
      durationMs += retry.durationMs
      raw = retry.text
      reasoning = retry.reasoning || reasoning
      parsed = parseVisionReply(raw)
    }
    if (!parsed.body) {
      await logTurn(store, interview, { role: 'interviewer', round, input, raw, reasoning, durationMs, error: 'EMPTY_BODY' })
      throw Object.assign(new Error('模型只返回了内部标记，没有正文；本轮未保存，请重试'), { statusCode: 502, code: 'EMPTY_REPLY' })
    }

    // 状态更新永远是尽力而为：失败只让状态停在上一版，不影响这条回复。
    const at = new Date().toISOString()
    let visionState = previous
    let stale = !parsed.delta
    let problems = [...parsed.problems]
    let changed = []
    let added = []
    if (parsed.delta) {
      const applied = applyVisionDelta(previous, parsed.delta, { messageId: last.id, at, known })
      visionState = applied.state
      changed = applied.changed
      added = applied.added ?? []
      problems = problems.concat(applied.problems)
      const check = checkVisionState(visionState, known)
      problems = problems.concat(check.problems)
      if (!check.ok) stale = true
    }

    const action = parsed.delta?.focus?.action
    const skill = ACTION_SKILL[action] ?? ''
    // 只有三个提问技能对应阶段；收束/澄清/暂停沿用上一阶段，但界面不再显示阶段标签。
    const stage = SKILL_STAGE[skill] ?? ''
    const trace = {
      skill,
      stage,
      coreVisionSensing: visionState.coreVisionSensing === true,
      visionAdded: added.length > 0,
      thinking: typeof parsed.delta?.thinking === 'string' ? parsed.delta.thinking.trim().slice(0, 800) : '',
      relation: visionState.latestRelation ?? null,
      changed,
      stale,
    }

    appendMessage(interview, 'interviewer', parsed.body, { trace, visionState, visionStale: stale })
    await writeInterview(store, interview)
    await logTurn(store, interview, {
      role: 'interviewer',
      round,
      fresh,
      input,
      raw,
      body: parsed.body,
      reasoning,
      trace,
      visionStateRevision: visionState.revision,
      problems,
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
  return serialize(interview.id, async () => {
    // 并发或重试时重新读盘：以最新消息为准，避免同一条问题被答两次。
    const latest = await readInterview(store, interview.id)
    if (!latest) throw Object.assign(new Error('这场访谈的记录已不存在'), { statusCode: 404 })
    interview = latest
    if (interview.status === 'ended') throw Object.assign(new Error('这场访谈已经结束'), { statusCode: 409 })
    const respondent = interview.snapshot?.respondent
    if (!respondent) throw Object.assign(new Error('这场访谈没有配置模拟受访者'), { statusCode: 409 })
    const last = interview.messages.at(-1)
    if (!last || last.actor !== 'interviewer') return interview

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

/* ------------------------------------------------------------------ *
 * 纪要总结
 * ------------------------------------------------------------------ */

/** 总结口径。whole = 整体梳理（默认），respondent = 受访者要点，interviewer = 采访者复盘。 */
export const SUMMARY_MODES = ['whole', 'respondent', 'interviewer']

/** 交给模型的记录上限，超长时保留开头与结尾。 */
const SUMMARY_LIMIT = 45_000
const SUMMARY_HEAD = 32_000
const SUMMARY_TAIL = 12_000

/** 三种口径的整理要求。 */
const SUMMARY_INSTRUCTIONS = {
  whole: [
    '你是访谈纪要的整理者。下面是一场家族传承预访谈的完整记录。',
    '把它整理成一份可以独立阅读的纪要梳理：',
    '',
    '1. 按主题分段，不要按轮次逐条复述。每段先用一句话点明这一段在谈什么，再写关键内容。',
    '2. 单列「传承愿景」：受访者希望留下的东西，用 2 到 8 个字的短词，每条跟一句解释。',
    '3. 单列「关键经历与依据」：支撑这些愿景的具体事情——时间、人物、做了什么、结果如何。',
    '4. 单列「尚未解决的张力」：前后不一致、犹豫、附加条件、他自己也还没想清楚的地方。',
    '5. 单列「规则的苗头」：出现过的做法或规则设想，标明是受访者提出的，还是采访者提议的。',
    '6. 有分量的原话可以逐字引用，最多 5 处，用引号标出；引的是原话，不要改写。',
    '7. 记录里没谈清的地方如实写「记录里没有谈清」，不要补全、不要替双方推演。',
    '',
    '输出 Markdown 纯文本，可以用小标题和短列表。不要开场白，不要结尾总结语，不要评价这次访谈做得好不好。',
  ].join('\n'),
  respondent: [
    '你是访谈纪要的整理者。下面是一场家族传承预访谈的完整记录。',
    '请只针对受访者，整理一份「人物与主张」的要点：',
    '',
    '1. 他重视什么、希望留下什么（短词 + 一句解释）；',
    '2. 这些看法的来由：关键经历、当时的选择与代价；',
    '3. 他的边界与条件：在什么情况下会松、会改、会拒绝；',
    '4. 他说话的方式：常用的说法、比喻、回避的话题（用事实描述，不做心理推断）；',
    '5. 还有哪些对他的理解是建立在推断之上的，逐条标出。',
    '',
    '只写记录里能支持的内容，材料不足就写「记录里没有谈清」。不要评价他，也不要替他总结人生。',
    '输出 Markdown 纯文本，不要开场白与结尾套话。',
  ].join('\n'),
  interviewer: [
    '你是访谈方法的复盘者。下面是一场家族传承预访谈的完整记录。',
    '请只针对采访者，写一份提问复盘：',
    '',
    '1. 提问脉络：按轮次归纳采访者在推进哪条线，每轮的目的用一句话写；',
    '2. 有效的追问：哪几处追问让受访者讲出了新的、具体的材料，为什么有效；',
    '3. 错过的机会：哪些回答里出现了值得深挖的线索，采访者却转向了别处；',
    '4. 没问到的地方：按重要性列出 3 到 5 个还应该问、但整个记录里没有出现的问题；',
    '5. 三条可执行的改进建议，每条都要指向具体轮次。',
    '',
    '以记录为依据，不臆测采访者的动机，不做人格评价。输出 Markdown 纯文本，不要开场白与结尾套话。',
  ].join('\n'),
}

/**
 * 把整场访谈拼成带轮次的文本，供总结使用。
 * @param {any} interview
 * @returns {string}
 */
function dialogueText(interview) {
  const lines = []
  let round = 0
  for (const message of interview.messages) {
    if (message.actor === 'interviewer') {
      round += 1
      lines.push(`【采访者 · 第 ${round} 轮】\n${message.content}`)
    } else {
      lines.push(`【受访者】\n${message.content}`)
    }
  }
  const text = lines.join('\n\n')
  if (text.length <= SUMMARY_LIMIT) return text
  const omitted = text.length - SUMMARY_HEAD - SUMMARY_TAIL
  return `${text.slice(0, SUMMARY_HEAD)}\n\n（中间省略约 ${omitted} 字）\n\n${text.slice(-SUMMARY_TAIL)}`
}

/**
 * 生成（或重新生成）一份纪要总结，写回访谈记录。
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {any} store
 * @param {any} interview
 * @param {'whole'|'respondent'|'interviewer'} [mode]
 */
export async function runSummary(ctx, store, interview, mode = 'whole') {
  const chosen = SUMMARY_MODES.includes(mode) ? mode : 'whole'
  const content = dialogueText(interview)
  if (!content.trim()) throw Object.assign(new Error('这份记录还没有内容可以总结'), { statusCode: 400 })

  const selection = ctx.agentDefaultModel.currentSelection()
  const options = { provider: selection.provider, model: selection.model }
  if (selection.reasoningEffort) options.reasoningEffort = selection.reasoningEffort
  const agent = await ctx.agentLoop.create(
    `parable-summary-${interview.id.slice(0, 8)}-${randomUUID().slice(0, 6)}`,
    options,
    { cwd: store.root },
  )

  try {
    const input = `${SUMMARY_INSTRUCTIONS[chosen]}\n\n# 访谈记录：${interview.title}\n\n${content}`
    const { text, reasoning, durationMs } = await runTurn(
      ctx,
      agent,
      input,
      '请直接输出整理好的纪要正文，不要输出思考过程，也不要空着。',
    )
    const summary = text.trim()
    if (summary.length < 40) {
      throw Object.assign(new Error('模型没有给出可用的总结，请重试'), { statusCode: 502, code: 'EMPTY_SUMMARY' })
    }
    interview.summary = {
      text: summary,
      mode: chosen,
      at: new Date().toISOString(),
      messages: interview.messages.length,
    }
    await writeInterview(store, interview)
    await logTurn(store, interview, {
      role: 'summary',
      mode: chosen,
      input: input.slice(0, 8000),
      text: summary,
      reasoning,
      durationMs,
    })
    return interview
  } finally {
    try { agent.cancel({ kind: 'disposed' }) } catch { /* 已释放 */ }
  }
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
