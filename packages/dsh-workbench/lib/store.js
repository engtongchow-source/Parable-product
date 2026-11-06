/**
 * Parable 工作台的本地存储：配置与访谈记录都落在 $DSH_HOME/parable 下。
 * 一条访谈一个 JSON 文件，写入走「临时文件 + 原子改名」。
 */

import { mkdir, readFile, rename, readdir, writeFile, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const PROMPT_DIR = fileURLToPath(new URL('../prompts/', import.meta.url))

/** 2.6.4 固定开场：首轮直接落库，不调用模型。 */
export const FIXED_OPENING = [
  '让我们来设想一个场景：',
  '很多年以后，您已经不再亲自经营了，企业和后代还在往前走，时代和做事的方式可能都跟现在不一样了。到那时候，您最希望留给企业和后代的，是哪些词、哪些做事的方式或原则？',
  '',
  '如果您愿意，也可以说说这些东西为什么对您重要。',
].join('\n')

/** 默认受访者：虚构创始人（本地人设）+ Jobs 历史人物模拟（本地语料）。 */
const DEFAULT_RESPONDENTS = [
  {
    id: 'founder',
    name: '虚构创始人 · 林先生',
    persona: '一位白手起家的制造业创始人，做事谨慎，重承诺，说话简短直白，愿意讲具体经历，不喜欢空谈理念。',
    skills: '',
  },
  {
    id: 'jobs-demo1',
    name: '乔布斯 · Jobs（历史人物模拟）',
    persona: '',
    skills: '',
    corpus: 'jobs/0.7.0',
  },
]

/**
 * 打开（必要时创建）存储目录。
 * @param {string} [home] DSH_HOME，缺省读环境变量。
 * @returns {Promise<{root: string, configPath: string, interviewDir: string}>}
 */
export async function openStore(home = process.env.DSH_HOME ?? join(homedir(), '.dsh')) {
  const root = join(home, 'parable')
  const interviewDir = join(root, 'interviews')
  await mkdir(interviewDir, { recursive: true })
  return {
    root,
    configPath: join(root, 'config.json'),
    foldersPath: join(root, 'folders.json'),
    interviewDir,
  }
}

/**
 * 原子写 JSON：先写临时文件再改名，避免半截记录。
 * @param {string} path
 * @param {unknown} value
 */
async function writeJson(path, value) {
  const tmp = `${path}.${randomUUID()}.tmp`
  await writeFile(tmp, JSON.stringify(value, null, 2), 'utf8')
  await rename(tmp, path)
}

/**
 * 读取内置提示词文件。
 * @param {string} name
 * @returns {Promise<string>}
 */
async function readPrompt(name) {
  try {
    return (await readFile(join(PROMPT_DIR, name), 'utf8')).trim()
  } catch {
    return ''
  }
}

/**
 * 提示词内容指纹：版本号相同、文本变了也能触发迁移。
 * @param {string} persona
 * @param {string} skills
 */
function promptHash(persona, skills) {
  return createHash('sha1').update(`${persona}\n\n${skills}`).digest('hex').slice(0, 16)
}

/**
 * 读取配置；首次运行时用内置提示词初始化。
 * @param {{configPath: string}} store
 */
export async function readConfig(store) {
  const bundledPersona = await readPrompt('interviewer.md')
  const bundledSkills = await readPrompt('skills.md')
  const bundledVersion = /^# Parable 采访者 v([\d.]+)/m.exec(bundledPersona)?.[1] ?? ''
  const bundledHash = promptHash(bundledPersona, bundledSkills)

  let config
  try {
    config = JSON.parse(await readFile(store.configPath, 'utf8'))
  } catch {
    config = {
      interviewer: {
        name: 'Parable 采访者',
        version: bundledVersion || '2.6.4',
        persona: bundledPersona,
        skills: bundledSkills,
        textHash: bundledHash,
      },
      respondents: DEFAULT_RESPONDENTS,
    }
    await writeJson(store.configPath, config)
    return config
  }

  // 迁移：补齐后来新增的内置受访者，保留用户已有的内容。
  config.respondents ??= []
  let changed = false
  for (const respondent of DEFAULT_RESPONDENTS) {
    if (!config.respondents.some((row) => row.id === respondent.id)) {
      config.respondents.push(respondent)
      changed = true
    }
  }

  // 迁移：版本号或提示词内容任一变化都跟随内置文本；已有访谈仍保留各自快照。
  config.interviewer ??= {}
  const versionChanged = Boolean(bundledVersion) && config.interviewer.version !== bundledVersion
  const textChanged = Boolean(bundledPersona) && config.interviewer.textHash !== bundledHash
  if (versionChanged || textChanged) {
    config.interviewer = {
      ...config.interviewer,
      version: bundledVersion || config.interviewer.version,
      persona: bundledPersona || config.interviewer.persona,
      skills: bundledSkills || config.interviewer.skills,
      textHash: bundledHash,
    }
    changed = true
  }

  if (changed) await writeJson(store.configPath, config)
  return config
}

/**
 * 保存配置。
 * @param {{configPath: string}} store
 * @param {unknown} config
 */
export async function writeConfig(store, config) {
  await writeJson(store.configPath, config)
  return config
}

/** 文件夹名上限，与界面输入框保持一致。 */
export const FOLDER_NAME_MAX = 24
/** 单个存储里的文件夹上限，避免无限增长。 */
const FOLDER_LIMIT = 200

/** 单行文本清洗：压空白、去首尾、截断。 */
const cleanText = (value, max) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/**
 * 清洗文件夹名：去首尾空格、压掉多余空白。
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeFolderName(value) {
  return typeof value === 'string'
    ? value.replace(/\s+/g, ' ').trim().slice(0, FOLDER_NAME_MAX)
    : ''
}

/**
 * 读取文件夹清单。文件不存在或损坏时按空处理，不阻塞记录列表。
 * @param {{foldersPath?: string}} store
 * @returns {Promise<{id: string, name: string, createdAt: string}[]>}
 */
export async function readFolders(store) {
  if (!store.foldersPath) return []
  let data
  try {
    data = JSON.parse(await readFile(store.foldersPath, 'utf8'))
  } catch {
    return []
  }
  const rows = Array.isArray(data?.folders) ? data.folders : []
  const folders = []
  for (const row of rows) {
    const id = typeof row?.id === 'string' ? row.id.slice(0, 40) : ''
    const name = normalizeFolderName(row?.name)
    if (!id || !name) continue
    if (folders.some((item) => item.id === id || item.name === name)) continue
    folders.push({ id, name, createdAt: typeof row?.createdAt === 'string' ? row.createdAt : '' })
  }
  return folders.slice(0, FOLDER_LIMIT)
}

/**
 * 保存文件夹清单。
 * @param {{foldersPath?: string}} store
 * @param {{id: string, name: string, createdAt: string}[]} folders
 */
export async function writeFolders(store, folders) {
  if (!store.foldersPath) return folders
  await writeJson(store.foldersPath, { folders: folders.slice(0, FOLDER_LIMIT) })
  return folders
}

/**
 * 访谈摘要（列表用）。
 * @param {any} interview
 */
export function summarize(interview) {
  return {
    id: interview.id,
    title: interview.title,
    mode: interview.mode,
    status: interview.status,
    createdAt: interview.createdAt,
    endedAt: interview.endedAt ?? null,
    interviewerVersion: interview.snapshot?.interviewer?.version ?? '',
    questions: interview.messages.filter((m) => m.actor === 'interviewer').length,
    answers: interview.messages.filter((m) => m.actor === 'respondent').length,
    folder: interview.folder ?? '',
    respondentName: interview.respondentName ?? interview.snapshot?.respondent?.name ?? '',
    source: interview.source === 'import' ? 'import' : 'interview',
    hasSummary: Boolean(interview.summary?.text),
    summaryPreview: interview.summary?.text ? interview.summary.text.replace(/\s+/g, ' ').slice(0, 80) : '',
  }
}

/**
 * 列出全部访谈，按创建时间倒序。
 * @param {{interviewDir: string}} store
 */
export async function listInterviews(store) {
  let names = []
  try {
    names = await readdir(store.interviewDir)
  } catch {
    return []
  }
  const rows = []
  for (const name of names) {
    if (!name.endsWith('.json')) continue
    try {
      rows.push(JSON.parse(await readFile(join(store.interviewDir, name), 'utf8')))
    } catch {
      // 半截或手工改坏的文件跳过，不阻塞列表。
    }
  }
  return rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).map(summarize)
}

/**
 * 读取一条访谈。
 * @param {{interviewDir: string}} store
 * @param {string} id
 */
export async function readInterview(store, id) {
  const path = join(store.interviewDir, `${id}.json`)
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch {
    return null
  }
}

/**
 * 保存一条访谈。
 * @param {{interviewDir: string}} store
 * @param {any} interview
 */
export async function writeInterview(store, interview) {
  await writeJson(join(store.interviewDir, `${interview.id}.json`), interview)
  return interview
}

/**
 * 删除一条访谈。
 * @param {{interviewDir: string}} store
 * @param {string} id
 */
export async function deleteInterview(store, id) {
  await unlink(join(store.interviewDir, `${id}.json`)).catch(() => {})
}

/**
 * 把一个文件夹里的纪要全部移回「未分类」。
 * 删除文件夹时调用，避免记录指向已经不存在的文件夹。
 * @param {{interviewDir: string}} store
 * @param {string} folderId
 * @returns {Promise<number>} 受影响的记录数
 */
export async function clearFolderFromInterviews(store, folderId) {
  if (!folderId) return 0
  let names = []
  try {
    names = await readdir(store.interviewDir)
  } catch {
    return 0
  }
  let count = 0
  for (const name of names) {
    if (!name.endsWith('.json')) continue
    const interview = await readInterview(store, name.slice(0, -5))
    if (!interview || interview.folder !== folderId) continue
    interview.folder = ''
    await writeInterview(store, interview)
    count += 1
  }
  return count
}

/**
 * 新建一条访谈记录（含固定开场；导入时改用导入的逐轮内容）。
 * @param {{interviewDir: string}} store
 * @param {{config: any, title?: string, mode?: 'human'|'simulation', respondentId?: string,
 *   folder?: string, respondentName?: string, source?: string,
 *   importMessages?: {actor: 'interviewer'|'respondent', content: string}[]}} input
 */
export async function createInterview(store, input) {
  const { config } = input
  const mode = input.mode === 'simulation' ? 'simulation' : 'human'
  const respondent = mode === 'simulation'
    ? config.respondents.find((r) => r.id === input.respondentId) ?? config.respondents[0] ?? null
    : null
  const now = new Date().toISOString()
  const imported = Array.isArray(input.importMessages) ? input.importMessages : []
  const messages = imported.length
    ? imported.map((message, index) => ({
      id: randomUUID(),
      actor: message.actor === 'interviewer' ? 'interviewer' : 'respondent',
      content: String(message.content ?? '').trim(),
      at: new Date(Date.now() + index + 1).toISOString(),
    })).filter((message) => message.content)
    : [{ id: randomUUID(), actor: 'interviewer', content: FIXED_OPENING, at: new Date(Date.now() + 1).toISOString() }]
  if (messages.length === 0) throw Object.assign(new Error('导入的内容是空的'), { statusCode: 400 })

  const interview = {
    id: randomUUID(),
    title: (input.title ?? '').trim().slice(0, 120) || '一次关于传承的对话',
    mode,
    status: 'active',
    source: imported.length > 0 ? 'import' : 'interview',
    folder: typeof input.folder === 'string' ? input.folder : '',
    respondentName: cleanText(input.respondentName, 40) || respondent?.name || '',
    createdAt: now,
    snapshot: {
      interviewer: { name: config.interviewer.name, version: config.interviewer.version, persona: config.interviewer.persona, skills: config.interviewer.skills },
      respondent: respondent ? { id: respondent.id, name: respondent.name, persona: respondent.persona, skills: respondent.skills, corpus: respondent.corpus } : null,
    },
    messages,
  }
  await writeInterview(store, interview)
  return interview
}

/**
 * 追加一条发言。
 * @param {any} interview
 * @param {'interviewer'|'respondent'} actor
 * @param {string} content
 */
export function appendMessage(interview, actor, content, extra = {}) {
  const message = { id: randomUUID(), actor, content: String(content ?? '').trim(), at: new Date().toISOString(), ...extra }
  if (!message.content) throw Object.assign(new Error('发言内容为空'), { statusCode: 400 })
  interview.messages.push(message)
  return message
}

/**
 * 导出可读的 Markdown 问答。
 * @param {any} interview
 */
export function toMarkdown(interview) {
  const lines = [`# ${interview.title}`, '']
  lines.push(`- 模式：${interview.mode === 'human' ? '真人访谈' : '模拟访谈'}`)
  lines.push(`- 状态：${interview.status === 'ended' ? '已结束' : '进行中'}`)
  lines.push(`- 开始时间：${interview.createdAt}`)
  lines.push(`- 采访者版本：v${interview.snapshot?.interviewer?.version ?? ''}`)
  if (interview.respondentName) lines.push(`- 受访者：${interview.respondentName}`)
  if (interview.snapshot?.respondent) lines.push(`- 受访者（模拟）：${interview.snapshot.respondent.name}`)
  if (interview.source === 'import') lines.push('- 来源：导入的纪要')
  if (interview.summary?.text) {
    lines.push(`- 纪要总结：${interview.summary.mode ?? ''} · ${interview.summary.at ?? ''}`)
  }
  lines.push('', '---', '')
  if (interview.summary?.text) {
    lines.push('## 纪要总结', '', interview.summary.text, '', '---', '')
  }
  let round = 0
  for (const message of interview.messages) {
    if (message.actor === 'interviewer') {
      round += 1
      lines.push(`## 第 ${round} 轮 · 采访者`, '', message.content, '')
    } else {
      lines.push('**受访者**', '', message.content, '')
    }
  }
  return lines.join('\n')
}
