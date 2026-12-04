/**
 * 上传资料入库前整理成规范 Markdown：一级标题、小节标题、说话人行加粗。
 *
 * 只在行首加标记，不增删行——PDF 的页码按段落序号对应，行数一变页码就错位。
 * 说话人按「行首人名 + 全角空格/冒号」识别，全文出现两次以上才算，避免把人名里的普通词当说话人。
 */

const SPEAKER_MARKUP = /^\*\*([^*\n]{1,12})\*\*([　:：])\s*(.+)$/
const SPEAKER_PLAIN = /^([^\s\u3000:：*#>]{1,12})([　:：])\s*(.+)$/
const NAME = /^[\u4e00-\u9fa5A-Za-z][\u4e00-\u9fa5A-Za-z·]{0,11}$/
const META = /^(访谈人|受访人|采访人|被访人|记录|时间|地点|日期|整理|主题)[　:：]/
const SENTENCE = /[。！？；，、,.!?;…“”"'（）()【】\[\]｜|]/
const MARKUP = /^(#{1,6}\s|[-*+]\s|\d{1,3}[.)]\s|>|```|~~~)/

/**
 * 行首说话人。`**名字**：内容` 与 `名字　内容` 都能认，冒号保留给逐轮问答的解析。
 * @returns {{name: string, separator: string, body: string} | null}
 */
export function speakerLead(line) {
  const text = String(line ?? '').trim()
  if (!text || META.test(text)) return null
  const match = SPEAKER_MARKUP.exec(text) ?? SPEAKER_PLAIN.exec(text)
  if (!match || !NAME.test(match[1]) || !match[3].trim()) return null
  return { name: match[1], separator: match[2], body: match[3].trim() }
}

/** 短行、无句读、无数字、不是元信息，才当小节标题。 */
export function headingLine(line) {
  const text = String(line ?? '').trim()
  if (text.length < 3 || text.length > 16) return false
  if (MARKUP.test(text) || META.test(text) || SENTENCE.test(text) || /\d/.test(text)) return false
  return !speakerLead(text)
}

/**
 * @param {string} text 抽取出来的正文
 * @param {{heuristic?: boolean}} options .md 文件已自带标题层级，不需要再猜
 */
export function normalizeDocumentText(text, { heuristic = true } = {}) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n')
  const counts = new Map()
  for (const line of lines) {
    const lead = speakerLead(line)
    if (lead) counts.set(lead.name, (counts.get(lead.name) ?? 0) + 1)
  }
  const speakers = new Set([...counts].filter(([, count]) => count >= 2).map(([name]) => name))

  let started = false
  return lines.map(line => {
    const trimmed = line.trim()
    if (!trimmed) return line
    const lead = speakerLead(trimmed)
    if (lead && speakers.has(lead.name)) {
      started = true
      return `**${lead.name}**${lead.separator}${lead.body}`
    }
    if (MARKUP.test(trimmed)) { started = true; return line }
    if (!started) {
      started = true
      return '# ' + trimmed
    }
    if (heuristic && !trimmed.startsWith('#') && headingLine(trimmed)) return '## ' + trimmed
    return line
  }).join('\n')
}
