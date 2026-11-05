/**
 * Jobs 语料库：加载本地的系统提示词与知识文件，按问题检索相关段落。
 * 语料目录由受访者配置里的 `corpus` 字段给出（相对 $DSH_HOME/parable）。
 */

import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

/** 检索时跳过的元方法文件：它们讲「怎么访谈」，不是人物记忆。 */
const META_FILES = /judgment-inquiry|research-network-guide|retrieval-guide|biography-coverage|culture-and-organization/i

/** 每次都带上的表达风格片段，保证人物口吻。 */
const STYLE_FILE = 'knowledge/language-style.md'
const STYLE_CHARS = 2200

/** 单轮参考资料的上限，避免把整库塞进请求。 */
const MAX_CHARS = 5000
const MAX_CHUNKS = 5
const MIN_CHUNK = 120

/**
 * 把长文按二级标题切成段落。
 * @param {string} text
 * @param {string} file
 * @returns {{file: string, heading: string, body: string}[]}
 */
function chunk(text, file) {
  const lines = text.split(/\r?\n/)
  const chunks = []
  let heading = file
  let buffer = []
  const flush = () => {
    const body = buffer.join('\n').trim()
    if (body.length >= MIN_CHUNK) chunks.push({ file, heading, body })
    buffer = []
  }
  for (const line of lines) {
    const match = /^##\s+(.+)$/.exec(line)
    if (match) {
      flush()
      heading = match[1].trim()
      continue
    }
    if (/^#\s+/.test(line)) continue
    buffer.push(line)
  }
  flush()
  return chunks
}

/**
 * 查询分词：中文取二元组，英文/数字取整词。
 * @param {string} text
 * @returns {string[]}
 */
function terms(text) {
  const cleaned = String(text ?? '').toLowerCase()
  const words = cleaned.match(/[a-z][a-z0-9-]{2,}/g) ?? []
  const han = cleaned.replace(/[^\u4e00-\u9fff]+/g, ' ')
  const grams = []
  for (const run of han.split(/\s+/)) {
    for (let i = 0; i + 2 <= run.length; i += 1) grams.push(run.slice(i, i + 2))
  }
  return [...new Set([...words, ...grams])]
}

/**
 * 读取一个 Jobs 语料目录。
 * @param {string} dir 绝对路径
 * @returns {Promise<null | {system: string, persona: any, docs: {file: string, heading: string, body: string}[]}>}
 */
export async function loadCorpus(dir) {
  let system = ''
  try {
    system = (await readFile(join(dir, 'system.md'), 'utf8')).trim()
  } catch {
    return null
  }

  let persona = null
  try {
    const list = JSON.parse(await readFile(join(dir, 'personas.json'), 'utf8'))
    persona = Array.isArray(list) ? list[0] : null
  } catch {
    // 没有人物卡时只靠 system.md。
  }

  const docs = []
  try {
    const names = await readdir(join(dir, 'knowledge'))
    for (const name of names) {
      if (!name.endsWith('.md')) continue
      const text = await readFile(join(dir, 'knowledge', name), 'utf8')
      docs.push(...chunk(text, `knowledge/${name}`))
    }
  } catch {
    // 没有 knowledge 目录时只有系统提示词。
  }

  return { system, persona, docs }
}

/**
 * 按问题检索相关段落。
 * @param {{docs: {file: string, heading: string, body: string}[]}} corpus
 * @param {string} query
 * @returns {string}
 */
export function retrieve(corpus, query, options = {}) {
  const maxChars = options.maxChars ?? MAX_CHARS
  const maxChunks = options.maxChunks ?? MAX_CHUNKS
  const styleChars = options.styleChars ?? STYLE_CHARS
  const keys = terms(query)
  if (corpus.docs.length === 0) return ''

  const style = styleChars > 0
    ? corpus.docs
      .filter((doc) => doc.file === STYLE_FILE)
      .map((doc) => doc.body)
      .join('\n')
      .slice(0, styleChars)
    : ''

  const scored = corpus.docs
    .filter((doc) => !META_FILES.test(doc.file) && doc.file !== STYLE_FILE)
    .map((doc) => {
      const text = `${doc.heading}\n${doc.body}`.toLowerCase()
      let score = 0
      for (const key of keys) {
        let index = text.indexOf(key)
        let hits = 0
        while (index !== -1 && hits < 6) {
          hits += 1
          index = text.indexOf(key, index + key.length)
        }
        if (hits > 0) score += hits * (key.length > 2 ? 2 : 1)
      }
      return { doc, score: score / Math.sqrt(text.length) }
    })

  scored.sort((a, b) => b.score - a.score)
  const picked = []
  let used = 0
  if (style) {
    const block = `【表达风格】\n${style}`
    picked.push(block)
    used += block.length
  }
  for (const entry of scored) {
    if (entry.score <= 0 || picked.length >= maxChunks) break
    const block = `【${entry.doc.file} · ${entry.doc.heading}】\n${entry.doc.body}`
    if (used + block.length > maxChars) continue
    picked.push(block)
    used += block.length
  }
  return picked.join('\n\n')
}

/**
 * 组合受访者的开场设定：身份在前，行为规范其次，最后是人物卡。
 * @param {{system: string, persona: any}|null} corpus
 * @param {{name?: string, persona?: string}} respondent
 * @returns {string}
 */
export function composeRespondentPersona(corpus, respondent) {
  const card = corpus?.persona
  const identity = card?.role ?? card?.name ?? respondent.name ?? '受访者'
  const parts = [`你现在扮演：${identity}。`]
  if (card?.sim_anchor) parts.push(`此刻的时间设定：${card.sim_anchor}。`)
  parts.push('下面是你作为这个人的行为规范与记忆边界。')

  if (corpus?.system) parts.push('', corpus.system)
  else if (respondent.persona) parts.push('', respondent.persona)

  if (card) {
    const lines = ['', '# 人物卡', '']
    if (card.name) lines.push(`- 姓名：${card.name}`)
    if (card.bio) lines.push(`- 生平：${card.bio}`)
    if (card.style) lines.push(`- 表达：${card.style}`)
    parts.push(lines.join('\n'))
  }
  return parts.filter(Boolean).join('\n')
}
