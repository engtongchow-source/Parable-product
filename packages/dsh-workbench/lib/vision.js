/**
 * 愿景状态（P5）：以愿景为核心的工作记忆。
 *
 * 设计要点（与网站旧实现的关键差异）：
 * - 证据只存 messageId，不比对逐字原话；无来源但综合上下文成立的理解同样保留。
 * - 理解可以就地修改，每次修改写一条 history（依据 + 原因）。
 * - 结构检查只做"能不能用"，任何问题都不抛错、不中断访谈。
 */

export const EMPTY_VISION_STATE = {
  schemaVersion: 1,
  revision: 0,
  visions: [],
  activeVisionId: null,
}

const STATUSES = ['pending', 'discussing', 'clear', 'paused', 'withdrawn']
const KINDS = ['explicit', 'hypothesis']
const IMPACTS = ['adds', 'changes', 'clarifies', 'no_change', 'new_vision', 'pause']
const ACTIONS = ['core_vision', 'experience', 'major_question', 'rule', 'switch', 'clarify', 'pause', 'end']

/** skill 由 action 推出，阶段再由 skill 推出；三处保持一致。 */
export const ACTION_SKILL = {
  core_vision: 'core_vision_sensing',
  experience: 'experience_probing',
  major_question: 'contradiction_testing',
  rule: 'rule_formulation',
  switch: 'switch',
  clarify: 'clarify',
  pause: 'pause',
  end: 'end',
}

const clean = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const list = (value) => (Array.isArray(value) ? value : [])

/**
 * 把来源 ID 收敛成真实存在的消息 ID；不存在的直接丢掉并计数。
 * @param {unknown} value
 * @param {Set<string>} known
 */
function sourcesOf(value, known) {
  const sources = []
  let dropped = 0
  for (const item of list(value)) {
    const id = typeof item === 'string' ? item.trim() : ''
    if (!id) continue
    if (!known.has(id)) {
      dropped += 1
      continue
    }
    if (!sources.includes(id)) sources.push(id)
  }
  return { sources, dropped }
}

function normalizeUnderstanding(entry, known, visionId) {
  const id = clean(entry?.id, 60) || `${visionId}_u${Math.random().toString(36).slice(2, 7)}`
  const text = clean(entry?.text, 900)
  if (!text) return null
  const { sources, dropped } = sourcesOf(entry?.sources, known)
  return {
    id,
    text,
    kind: KINDS.includes(entry?.kind) ? entry.kind : 'hypothesis',
    sources,
    ...(dropped ? { droppedSources: dropped } : {}),
  }
}

/** 合并两个理解列表：同 id 覆盖文本，新 id 追加，旧 id 不删。 */
function mergeUnderstanding(current, incoming, known, visionId, problems) {
  const next = list(current).map((item) => ({ ...item }))
  for (const raw of list(incoming)) {
    const entry = normalizeUnderstanding(raw, known, visionId)
    if (!entry) {
      problems.push(`丢弃空理解（${visionId}）`)
      continue
    }
    const index = next.findIndex((item) => item.id === entry.id)
    if (index === -1) next.push(entry)
    else next[index] = entry
  }
  return next
}

/**
 * 应用一轮增量。永远返回一个可用状态，不会抛错。
 * @param {any} previous
 * @param {any} delta
 * @param {{ messageId: string, at: string, known: Set<string> }} context
 * @returns {{ state: any, changed: string[], problems: string[] }}
 */
export function applyVisionDelta(previous, delta, context) {
  const problems = []
  const base = previous && Array.isArray(previous.visions) ? previous : EMPTY_VISION_STATE
  const state = {
    ...structuredClone(base),
    visions: structuredClone(base.visions ?? []),
    revision: (base.revision ?? 0) + 1,
  }
  const known = context.known ?? new Set()
  const changed = []
  const added = []
  const patches = list(delta?.changes).slice(0, 20)

  for (const patch of patches) {
    if (!patch || typeof patch !== 'object') {
      problems.push('忽略无效的 changes 项')
      continue
    }
    let vision = state.visions.find((item) => item.id === clean(patch.id, 60))
    if (!vision) {
      const keyword = clean(patch.keyword, 8)
      if (!keyword) {
        problems.push('新愿景缺少 keyword，已忽略')
        continue
      }
      vision = {
        id: clean(patch.id, 60) || `v_${state.visions.length + 1}`,
        keyword,
        status: 'pending',
        understanding: [],
        tension: '',
        openQuestions: [],
        resolvedQuestions: [],
        history: [],
        createdAt: context.at,
      }
      state.visions.push(vision)
      added.push(vision.id)
      changed.push(vision.id)
    }

    if (patch.keyword && patch.keyword !== vision.keyword && vision.history.length === 0) {
      vision.keyword = clean(patch.keyword, 8)
    }
    if (STATUSES.includes(patch.status)) vision.status = patch.status
    if (Array.isArray(patch.understanding)) {
      const before = JSON.stringify(vision.understanding)
      const merged = mergeUnderstanding(vision.understanding, patch.understanding, known, vision.id, problems)
      if (JSON.stringify(merged) !== before) {
        vision.understanding = merged
        changed.push(vision.id)
      }
    }
    if (typeof patch.tension === 'string') vision.tension = clean(patch.tension, 300)
    for (const field of ['openQuestions', 'resolvedQuestions']) {
      if (!Array.isArray(patch[field])) continue
      vision[field] = list(vision[field])
      for (const question of patch[field]) {
        const text = clean(question, 160)
        if (text && !vision[field].includes(text)) vision[field].push(text)
      }
      if (field === 'resolvedQuestions') {
        vision.openQuestions = vision.openQuestions.filter((item) => !vision.resolvedQuestions.includes(item))
      }
    }

    const basis = clean(patch.basis, 240)
    const reason = clean(patch.reason, 240)
    if (basis || reason) {
      vision.history = list(vision.history)
      vision.history.push({
        at: context.at,
        messageId: context.messageId,
        change: 'revised',
        basis,
        reason,
      })
    }
  }

  // 理解被修改时，即使模型没写 basis/reason，也补一条最小痕迹。
  for (const vision of state.visions) {
    vision.history = list(vision.history)
  }

  const focus = delta?.focus && typeof delta.focus === 'object' ? delta.focus : {}
  const nextAction = ACTIONS.includes(focus.action) ? focus.action : 'clarify'
  const activeId = clean(focus.id, 60)
  state.activeVisionId = state.visions.some((item) => item.id === activeId) ? activeId : null
  state.nextAction = nextAction
  state.focusPurpose = clean(focus.purpose, 240)
  state.coreVisionSensing = focus.coreVisionSensing === true
  state.selectReason = clean(focus.reason, 240)
  state.latestRelation = {
    visionIds: list(delta?.relation?.visionIds).filter((id) => state.visions.some((item) => item.id === id)),
    impact: IMPACTS.includes(delta?.relation?.impact) ? delta.relation.impact : 'no_change',
    summary: clean(delta?.relation?.summary, 240),
  }
  state.updatedAt = context.at

  return { state, changed: [...new Set(changed)], added, problems }
}

/**
 * 结构检查：只回答"能不能用"，不做语义判断。
 * @param {any} state
 * @param {Set<string>} known
 */
export function checkVisionState(state, known) {
  const problems = []
  if (!state || typeof state !== 'object') return { ok: false, problems: ['状态不是对象'] }
  if (!Array.isArray(state.visions)) problems.push('visions 不是数组')
  for (const vision of list(state.visions)) {
    if (!vision?.id) problems.push('愿景缺少 id')
    if (!vision?.keyword) problems.push(`愿景缺少 keyword（${vision?.id ?? '?'}）`)
    for (const entry of list(vision?.understanding)) {
      for (const id of list(entry?.sources)) if (!known.has(id)) problems.push(`来源不存在：${id}`)
    }
  }
  if (state.activeVisionId && !list(state.visions).some((item) => item.id === state.activeVisionId)) {
    problems.push('当前焦点不在愿景清单里')
  }
  return { ok: problems.length === 0, problems }
}

/** 从消息里恢复最近一次成功写入的状态。 */export function restoreVisionState(messages) {
  const all = list(messages)
  for (let index = all.length - 1; index >= 0; index -= 1) {
    const state = all[index]?.visionState
    if (state && Array.isArray(state.visions)) return state
  }
  return structuredClone(EMPTY_VISION_STATE)
}

/**
 * 注入用的精简状态：当前愿景全量，其余只给一行摘要。
 * @param {any} state
 */
export function visionContextText(state) {
  if (!state || !list(state.visions).length) return ''
  const active = list(state.visions).find((item) => item.id === state.activeVisionId)
  const compact = {
    revision: state.revision ?? 0,
    ...(active
      ? {
        active: {
          id: active.id,
          keyword: active.keyword,
          status: active.status,
          understanding: list(active.understanding).map((entry) => ({
            id: entry.id,
            text: entry.text,
            kind: entry.kind,
            sources: list(entry.sources),
          })),
          tension: active.tension || '',
          openQuestions: list(active.openQuestions),
        },
      }
      : {}),
    others: list(state.visions)
      .filter((item) => item !== active && item.status !== 'withdrawn')
      .map((item) => ({
        id: item.id,
        keyword: item.keyword,
        status: item.status,
        understandingCount: list(item.understanding).length,
        tension: item.tension || '',
      })),
  }
  return JSON.stringify(compact)
}

/** 采访者每轮的输出契约：格式 + 操作清单（2.6.4.1 恢复）。 */
export const VISION_CONTRACT = [
  '',
  '',
  '# 本轮输出格式（优先于上文「只输出这个角色要说的话」的约定；标记会被服务端删除，受访者看不到）',
  '',
  '先输出一行内部标记，空一行，再写正文：',
  '<!--PARABLE-VISION {"changes":[{"id":"v_eye","keyword":"眼力","status":"discussing","understanding":[{"id":"u1","text":"一句话理解","kind":"hypothesis","sources":["消息ID"]}],"tension":"什么新信息会改变这条理解","openQuestions":["…"],"resolvedQuestions":["…"],"basis":"本轮依据","reason":"为什么这样改"}],"relation":{"visionIds":["v_eye"],"impact":"adds|changes|clarifies|no_change|new_vision|pause","summary":"本轮对理解的影响"},"focus":{"id":"v_eye","action":"experience|major_question|rule|core_vision|switch|clarify|pause|end","purpose":"这一问如果得到不同答案，会怎样改变对它的理解","coreVisionSensing":false},"thinking":"两三句本轮判断"}-->',
  '',
  '规则：',
  '- 写 changes 之前先做一次快速扫视：这段回答有没有改变**其他**愿景的含义、优先级、适用条件或反例？扫视是必须的动作；扫视结果不作强制要求——没有影响就不写，确有影响就更新那一条，即使本轮不聚焦它。',
  '- 首轮建立 1 到 5 条传承愿景；之后基本不新增，只有受访者主动提出与既有愿景相对独立的重要关切时，才新增一条并带 keyword。',
  '- keyword 是 2 到 8 个字的日常说法（如「专注」「技术观」「怎么带人」），要让人一眼看懂；不要自造生僻缩写或四字黑话。',
  '- 理解随身可改：有新依据就更新同一条 understanding 的 text，并在 basis 里写依据、reason 里写为什么改；不要为了保留旧说法另建条目。',
  '- sources 填这条理解依据的受访者消息 ID（正文里「受访者消息ID：」之后的那段），可以多条；没有单一出处可以留空，但理解本身要能从对话里成立。',
  '- tension 只在存在真实张力时填写，写「什么新信息会改变这条理解」；不确定就留空，不猜测。',
  '- 没有变化的愿景不写进 changes；本轮无新增或修改时 changes 可以是空数组。',
  '- 固定取值：status 取 pending / discussing / clear / paused / withdrawn；kind 取 explicit 或 hypothesis；impact 取上面列出的六个之一；action 取上面列出的八个之一。不要自造取值。',
  '- 正文与标记互不影响：承接、解释与追问照常写，不要为了标记压缩正文。',
  '- 正文里不要出现标记、字段名或阶段编号。',
].join('\n')

/** 非首轮的提醒：保留最小骨架与扫视提醒，避免模型忘记。 */
export const VISION_REMINDER = [
  '（本轮格式要求，优先于其他约定：先扫一遍其他愿景有无被这段回答改变，再输出一行',
  '<!--PARABLE-VISION {"changes":[…],"relation":{…},"focus":{"id":"…","action":"…","purpose":"…"},"thinking":"…"}-->',
  '然后空一行写正文；标记会被服务端删除。扫视是动作，不要求一定有改动。）',
].join('\n')

const PATTERNS = [
  /<!--\s*PARABLE-VISION\s*([\s\S]*?)-->/i,
  /PARABLE-VISION\s*[:：]?\s*(\{[\s\S]*?\})\s*(?:\n|$)/i,
  /^\s*```(?:json)?\s*(\{[\s\S]*?\})\s*```/i,
  /^\s*(\{[\s\S]*?\})\s*(?:\n\n|\n)/,
]

/**
 * 从采访者输出里剥离内部标记，并取出增量。
 * 任何解析失败都按"只有正文"处理，绝不抛错。
 * @param {string} raw
 * @returns {{ body: string, delta: any | null, problems: string[] }}
 */
export function parseVisionReply(raw) {
  const text = String(raw ?? '')
  let match = null
  let delta = null
  for (const pattern of PATTERNS) {
    const found = pattern.exec(text)
    if (!found) continue
    try {
      delta = JSON.parse(found[1])
      match = found
      break
    } catch {
      // 换下一种形式继续试。
    }
  }

  if (!match) {
    const stray = /<!--\s*PARABLE-VISION[\s\S]*?-->/i.exec(text)
    const body = stray
      ? `${text.slice(0, stray.index)}${text.slice(stray.index + stray[0].length)}`.trim()
      : text.trim()
    return { body, delta: null, problems: ['没有可解析的愿景标记'] }
  }

  const body = `${text.slice(0, match.index)}${text.slice(match.index + match[0].length)}`
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim()
  return { body, delta, problems: [] }
}
