/**
 * 纪要导入：把已有的 Word / 纯文本访谈记录读成逐轮问答。
 *
 * 只用 node:zlib 自己解 zip，不引入第三方包——插件随包分发、无构建步骤，
 * 装进用户 DSH 时不应该再多一层依赖安装。
 */

import { inflateRawSync } from 'node:zlib'

const EOCD_SIGNATURE = 0x06054b50
const CENTRAL_SIGNATURE = 0x02014b50
const LOCAL_SIGNATURE = 0x04034b50

/** 单份导入的上限，避免把整本文档塞进内存。 */
export const MAX_IMPORT_BYTES = 15 * 1024 * 1024
export const MAX_IMPORT_MESSAGES = 400
const MAX_MESSAGE_CHARS = 12_000

/** 说话人称呼：先认常见写法，认不出再按「出现两次以上的两个称呼」推断。 */
const KNOWN_SPEAKERS = [
  { role: 'interviewer', names: ['采访者', '采访人', '访谈者', '访谈人', '采访员', '主持人', '提问者', '问', 'q', 'interviewer', 'host'] },
  { role: 'respondent', names: ['受访者', '受访人', '被访者', '被访谈者', '访谈对象', '嘉宾', '答', 'a', 'interviewee', 'guest', 'respondent'] },
]

/** 行首可能带的录音时间戳：[00:12:30] 或 00:12:30 空格。 */
const TIME_PREFIX = /^\s*(?:[[(]\d{1,3}:\d{2}(?::\d{2})?[\])]|\d{1,3}:\d{2}(?::\d{2})?)\s*/

function badRequest(message, code = 'IMPORT_FAILED') {
  return Object.assign(new Error(message), { statusCode: 400, code })
}

/* ------------------------------------------------------------------ *
 * .docx：zip → word/document.xml → 段落
 * ------------------------------------------------------------------ */

/**
 * 在文件尾部找 zip 的中央目录结束标记。
 * @param {Buffer} buffer
 * @returns {number} 偏移，找不到返回 -1
 */
function findEocd(buffer) {
  const min = Math.max(0, buffer.length - 22 - 0xffff)
  for (let index = buffer.length - 22; index >= min; index -= 1) {
    if (buffer.readUInt32LE(index) === EOCD_SIGNATURE) return index
  }
  return -1
}

/**
 * 取出 zip 里某一个条目解压后的内容。
 * @param {Buffer} buffer
 * @param {string} wanted 条目名，例如 word/document.xml
 * @returns {string | null}
 */
function readZipEntry(buffer, wanted) {
  const eocd = findEocd(buffer)
  if (eocd < 0) return null
  const count = buffer.readUInt16LE(eocd + 10)
  let cursor = buffer.readUInt32LE(eocd + 16)

  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > buffer.length) return null
    if (buffer.readUInt32LE(cursor) !== CENTRAL_SIGNATURE) return null
    const method = buffer.readUInt16LE(cursor + 10)
    const compressedSize = buffer.readUInt32LE(cursor + 20)
    const nameLength = buffer.readUInt16LE(cursor + 28)
    const extraLength = buffer.readUInt16LE(cursor + 30)
    const commentLength = buffer.readUInt16LE(cursor + 32)
    const localOffset = buffer.readUInt32LE(cursor + 42)
    const name = buffer.toString('utf8', cursor + 46, cursor + 46 + nameLength)

    if (name === wanted && localOffset + 30 <= buffer.length) {
      if (buffer.readUInt32LE(localOffset) !== LOCAL_SIGNATURE) return null
      const localNameLength = buffer.readUInt16LE(localOffset + 26)
      const localExtraLength = buffer.readUInt16LE(localOffset + 28)
      const start = localOffset + 30 + localNameLength + localExtraLength
      const data = buffer.subarray(start, start + compressedSize)
      if (method === 0) return data.toString('utf8')
      if (method === 8) {
        try {
          return inflateRawSync(data, { maxOutputLength: 64 * 1024 * 1024 }).toString('utf8')
        } catch {
          return null
        }
      }
      return null
    }

    cursor += 46 + nameLength + extraLength + commentLength
  }
  return null
}

/**
 * 还原 XML 文本里的实体与换行。
 * @param {string} value
 */
function decodeXml(value) {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, name) => ({
      amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
    }[name]))
}

/**
 * 把 document.xml 拆成纯文本段落。
 * @param {string} xml
 * @returns {string[]}
 */
export function docxParagraphs(xml) {
  const paragraphs = []
  const paragraphRe = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g
  let paragraph
  while ((paragraph = paragraphRe.exec(xml))) {
    let line = ''
    const tokenRe = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br\s*\/>/g
    let token
    while ((token = tokenRe.exec(paragraph[1]))) {
      if (token[1] !== undefined) line += decodeXml(token[1])
      else if (token[0].startsWith('<w:tab')) line += '\t'
      else line += '\n'
    }
    paragraphs.push(line.replace(/\u00a0/g, ' ').replace(/[ \t]+$/g, ''))
  }
  return paragraphs
}

/* ------------------------------------------------------------------ *
 * 对话体切分
 * ------------------------------------------------------------------ */

/**
 * 判断一行是不是「称呼：内容」形式的发言。
 * @param {string} line
 * @returns {{label: string, body: string} | null}
 */
function speakerLine(line) {
  // 入库时正文会整理成 Markdown，说话人写成 `**名字**：`；先剥掉标记再认称呼。
  const stripped = line.replace(TIME_PREFIX, '').replace(/^\*\*([^*]{1,12})\*\*/, '$1')
  const match = /^([^：:\s]{1,12})\s*[：:]\s*(.*)$/.exec(stripped)
  if (!match) return null
  const label = match[1].trim()
  if (!label) return null
  // 冒号后面没有内容时，也算一条发言的开头（下一行接着写）。
  return { label, body: match[2].trim() }
}

/**
 * 把称呼映射到角色。
 * @param {string} label
 * @returns {'interviewer' | 'respondent' | ''}
 */
function knownRole(label) {
  const key = label.toLowerCase().replace(/[\s·．.、]/g, '')
  for (const group of KNOWN_SPEAKERS) {
    if (group.names.some((name) => key === name || key.endsWith(name))) return group.role
  }
  return ''
}

/**
 * 把整篇文本切成逐轮问答。
 * @param {string} text
 * @returns {{messages: {actor: 'interviewer'|'respondent', content: string}[], speakers: {label: string, role: string, count: number}[], format: 'dialogue'|'monologue'}}
 */
export function parseTranscript(text) {
  const lines = String(text ?? '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')

  // 先看每一行是不是「称呼：」开头，统计出现的称呼与各自说话量。
  const labels = new Map()
  const volume = new Map()
  const entries = []
  for (const line of lines) {
    const found = speakerLine(line)
    if (found) {
      labels.set(found.label, (labels.get(found.label) ?? 0) + 1)
      entries.push({ label: found.label, body: found.body })
    } else if (entries.length > 0) {
      entries[entries.length - 1].body += `\n${line}`
    }
  }
  for (const entry of entries) {
    volume.set(entry.label, (volume.get(entry.label) ?? 0) + entry.body.length)
  }

  // 角色映射：先认常见称呼，认不出再看是否只有两个反复出现的称呼。
  // 两个都认不出时，说话更多的一方更可能是受访者。
  const roles = new Map()
  for (const [label] of labels) {
    const role = knownRole(label)
    if (role) roles.set(label, role)
  }
  if (roles.size === 0 && labels.size === 2) {
    const recurring = [...labels.entries()]
      .filter(([, count]) => count >= 2)
      .map(([label]) => label)
    if (recurring.length === 2) {
      const [first, second] = recurring
      const firstVolume = volume.get(first) ?? 0
      const secondVolume = volume.get(second) ?? 0
      const talker = firstVolume === secondVolume ? first : firstVolume > secondVolume ? first : second
      const other = talker === first ? second : first
      roles.set(talker, 'respondent')
      roles.set(other, 'interviewer')
    }
  }

  const speakers = [...labels.entries()]
    .map(([label, count]) => ({ label, role: roles.get(label) ?? '', count }))
    .sort((a, b) => b.count - a.count)

  const canDialogue = roles.size > 0 && entries.filter((entry) => roles.has(entry.label)).length >= 2

  if (!canDialogue) {
    const whole = String(text ?? '').replace(/\r\n?/g, '\n').trim()
    return {
      messages: whole ? [{ actor: 'unknown', content: whole.slice(0, MAX_MESSAGE_CHARS) }] : [],
      speakers,
      format: 'monologue',
    }
  }

  const messages = []
  for (const entry of entries) {
    const actor = roles.get(entry.label)
    if (!actor) continue
    const content = entry.body.trim()
    if (!content) continue
    const last = messages.at(-1)
    if (last && last.actor === actor) last.content += `\n${content}`
    else messages.push({ actor, content })
  }

  for (const message of messages) message.content = message.content.slice(0, MAX_MESSAGE_CHARS)

  return {
    messages: messages.slice(0, MAX_IMPORT_MESSAGES),
    speakers,
    format: 'dialogue',
  }
}

/* ------------------------------------------------------------------ *
 * 入口
 * ------------------------------------------------------------------ */

/**
 * 把文件名整理成默认纪要名称。
 * @param {string} filename
 */
function titleFromFilename(filename) {
  const base = String(filename ?? '').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim()
  return base.slice(0, 60) || '导入的纪要'
}

/**
 * 解析一份上传的纪要文件。
 * @param {Buffer} buffer 文件内容
 * @param {string} filename 原始文件名，决定解析方式与默认标题
 * @returns {{title: string, format: 'docx'|'text', messages: any[], speakers: any[], chars: number}}
 */
export function readDocumentText(buffer, filename) {
  const name = String(filename ?? '')
  const lower = name.toLowerCase()
  const extension = /\.([a-z0-9]+)$/.exec(lower)?.[1] ?? ''

  if (!buffer || buffer.length === 0) throw badRequest('这个文件是空的', 'EMPTY_FILE')
  if (buffer.length > MAX_IMPORT_BYTES) throw badRequest('文件太大，请拆分后再导入（上限 15MB）', 'FILE_TOO_LARGE')

  let text
  let format
  if (extension === 'docx') {
    const xml = readZipEntry(buffer, 'word/document.xml')
    if (xml === null) throw badRequest('读不出这份 .docx，请另存为 .docx 后重试', 'BAD_DOCX')
    text = docxParagraphs(xml).join('\n')
    format = 'docx'
  } else if (extension === 'txt' || extension === 'md' || extension === 'markdown') {
    text = buffer.toString('utf8')
    format = 'text'
  } else if (extension === 'doc') {
    throw badRequest('暂不支持旧版 .doc，请在 Word 里另存为 .docx 再导入', 'UNSUPPORTED_FORMAT')
  } else {
    throw badRequest('暂时只支持 .docx / .txt / .md', 'UNSUPPORTED_FORMAT')
  }

  text = text.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  if (!text) throw badRequest('文件里没有可读的文字', 'EMPTY_TEXT')

  return { text, format }
}

/** 记录页继续使用原有问答视图；访前分析直接使用上面的完整文本。 */
export function parseDocument(buffer, filename) {
  const { text, format } = readDocumentText(buffer, filename)
  return transcriptFromText(text, filename, format)
}

/** 已归档的 PDF、Word 或文本可直接使用同一套说话人识别。 */
export function transcriptFromText(text, filename, format) {
  const name = String(filename ?? '')
  const parsed = parseTranscript(text)
  // 标题优先取文件里第一行短标题，否则用文件名。入库后的正文第一行带 `# `，先剥掉标记。
  const firstLine = (text.split('\n').find((line) => line.trim())?.trim() ?? '')
    .replace(/^#{1,6}\s+/, '').replace(/\*\*/g, '')
  const title = firstLine && firstLine.length <= 40 && !/[：:]/.test(firstLine)
    ? firstLine
    : titleFromFilename(name)

  return {
    title,
    format,
    messages: parsed.messages,
    speakers: parsed.speakers,
    chars: text.length,
  }
}
