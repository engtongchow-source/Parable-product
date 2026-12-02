/** 档案索引、用户填写的分类和模型结果分别保存，后台总结与用户编辑可同时完成。 */
import { readdir, readFile, mkdir, stat } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { askModel, documentChunks, invalid, jsonReply, sourceText, uploadSource } from './materials.js'
import { withInterviewLock } from './interview.js'
import { readInterview, writeJson } from './store.js'

const isId = value => /^[a-f0-9]{64}$/.test(value)
const names = path => readdir(path).catch(error => { if (error.code === 'ENOENT') return []; throw error })
const json = async (path, fallback) => {
  try { return JSON.parse(await readFile(path, 'utf8')) }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error }
}
const classification = value => String(value ?? '').trim().slice(0, 80)

const instruction = '按这一部分原文的内容写中文文档总结。返回 JSON 对象 {"sections":[{"title":"具体主题","body":"一至三句概括，明确谁说了什么","citations":[{"p":整数段号,"quote":"该段内连续、逐字的短引文"}]}]}。每块一到三个小节。每节的事实都要有引文支持，可引用多段；保留否定、例外与归属。'

/** 段号与段内偏移必须同时匹配。长段切块后也要回到整段的坐标系。 */
function verifySections(reply, chunk) {
  const sections = jsonReply(reply)?.sections
  if (!Array.isArray(sections) || !sections.length) throw invalid('模型没有返回可核对的总结', 502)
  return sections.map(section => {
    if (!section?.title?.trim?.() || !section.body?.trim?.() || !Array.isArray(section.citations) || !section.citations.length)
      throw invalid('总结小节缺少正文或出处', 502)
    const citations = section.citations.map(citation => {
      const line = chunk.find(row => row.p === citation?.p && citation.quote?.trim?.() && row.text.includes(citation.quote))
      if (!line) throw invalid('引文与原文不符，请重试分析', 502)
      return { p: line.p, quote: citation.quote, offset: line.offset + line.text.indexOf(citation.quote) }
    })
    return { title: section.title.trim(), body: section.body.trim(), citations }
  })
}

export function documentArchive(ctx, store) {
  const base = join(store.root, 'materials')
  const file = (id, name) => join(base, id, name + '.json')
  const jobs = new Map()
  let queue = Promise.resolve(), initializing
  async function register(source, uploadedAt, status) {
    const path = file(source.id, 'document')
    if (await json(path)) return
    // 索引最后发布，读者可立即访问完整原文。分类和总结的状态分别落盘。
    await writeJson(file(source.id, 'summary'), { status })
    await writeJson(path, { id: source.id, name: source.name, format: extname(source.name).slice(1).toLowerCase().replace(/^markdown$/, 'md'), uploadedAt })
  }

  /** 旧版本把上传件和访谈快照放在同一目录。只迁入真正上传的材料，排除已标为私阅的来源。 */
  async function migrate() {
    await mkdir(base, { recursive: true })
    const marker = join(base, 'document-migration-v1.json')
    if (await json(marker)) return
    const hidden = new Set(), uploads = new Set(), privateRecords = new Set()
    const prepDir = join(store.root, 'preparations')
    for (const name of (await names(prepDir)).filter(n => n.endsWith('.json'))) {
      const prep = await json(join(prepDir, name))
      for (const s of prep?.sources || []) {
        if (s.archive && s.snapshot) hidden.add(s.snapshot)
        if (!s.archive && s.access === 'use') uploads.add(s.id)
        if (s.access === 'private') privateRecords.add(s.id)
      }
    }
    for (const id of (await names(base)).filter(isId)) {
      if (privateRecords.has(id) || (hidden.has(id) && !uploads.has(id))) continue
      const source = await json(file(id, 'source'))
      if (source) await register({ id, name: source.name }, (await stat(file(id, 'source'))).mtime.toISOString(), 'idle')
    }
    // 记录页历史导入的原始文件同样可在文档页检索；保持原记录编号、时间和文件夹。
    const imports = join(store.root, 'imports')
    for (const id of (await names(imports)).filter(n => /^[\w-]{36}$/.test(n))) {
      if (privateRecords.has(id)) continue
      const record = await readInterview(store, id)
      if (record?.source !== 'import' || !record.originalName) continue
      const name = basename(record.originalName)
      let bytes
      try { bytes = await readFile(join(imports, id, name)) }
      catch (error) { if (error.code === 'ENOENT') continue; throw error }
      try {
        const source = await uploadSource(store, name, bytes)
        if (!privateRecords.has(source.id)) await register(source, record.createdAt, 'idle')
      } catch (error) { if (error.statusCode !== 400) throw error }
    }
    await writeJson(marker, true)
  }
  function ready() {
    return initializing ??= migrate().catch(error => { initializing = null; throw error })
  }
  async function entry(id) {
    if (!isId(id)) throw invalid('无效的文档编号')
    const doc = await json(file(id, 'document'))
    if (!doc) throw invalid('找不到该文档', 404)
    return doc
  }
  // 每次只向宿主提交一个档案任务。同一文件的并发上传或重试共用同一个任务。
  function schedule(id) {
    if (jobs.has(id)) return
    queue = queue.then(async () => {
      try {
        const { text } = await sourceText(store, { id })
        const sections = []
        for (const paragraphs of documentChunks(text)) {
          const response = await askModel(ctx, instruction, { paragraphs })
          sections.push(...verifySections(response, paragraphs))
        }
        await writeJson(file(id, 'sections'), sections)
        await writeJson(file(id, 'summary'), { status: 'done' })
      } catch (error) {
        await writeJson(file(id, 'summary'), { status: 'failed', error: error.message })
      }
    }).catch(error => console.error('[parable] 保存文档总结失败', error.message)).finally(() => jobs.delete(id))
    jobs.set(id, queue)
  }
  async function row(doc) {
    const labels = await json(file(doc.id, 'labels'), { kind: '', family: '' })
    const summary = await json(file(doc.id, 'summary'), { status: 'idle' })
    if (summary.status === 'pending') schedule(doc.id)
    return { ...doc, ...labels, ...summary }
  }
  return {
    async list() {
      await ready()
      const rows = []
      for (const id of (await names(base)).filter(isId)) {
        const doc = await json(file(id, 'document'))
        if (doc) rows.push(await row(doc))
      }
      return rows.sort((a,b) => b.uploadedAt.localeCompare(a.uploadedAt))
    },
    async upload(name, bytes) {
      await ready()
      const source = await uploadSource(store, name, bytes)
      await withInterviewLock(file(source.id, 'document'), () => register(source, new Date().toISOString(), 'pending'))
      return this.analyze(source.id)
    },
    async analyze(id) {
      const doc = await entry(id)
      await withInterviewLock(file(id, 'summary'), async () => {
        const summary = await json(file(id, 'summary'))
        if (summary?.status === 'done') return
        if (summary?.status !== 'pending') await writeJson(file(id, 'summary'), { status: 'pending' })
        schedule(id)
      })
      return row(doc)
    },
    async label(id, input) {
      const doc = await entry(id)
      await writeJson(file(id, 'labels'), { family: classification(input.family), kind: classification(input.kind) })
      return row(doc)
    },
    async detail(id) {
      const doc = await row(await entry(id))
      const { text, pages } = await sourceText(store, { id })
      return { ...doc, paragraphs: text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean), pages, sections: doc.status === 'done' ? await json(file(id, 'sections'), []) : [] }
    },
    async original(id) {
      const { name } = await entry(id)
      return { name, bytes: await readFile(join(base, id, 'original' + extname(name).toLowerCase())) }
    },
  }
}
