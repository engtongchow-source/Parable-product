/** 以临时目录中的虚构档案验证历史迁移、逐字引文、失败重试和异步去重。 */
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { documentArchive } from '../packages/dsh-workbench/lib/documents.js'
import { uploadSource } from '../packages/dsh-workbench/lib/materials.js'
import { openStore, writeJson } from '../packages/dsh-workbench/lib/store.js'

const home = await mkdtemp(join(tmpdir(), 'parable-doc-test-'))
const store = await openStore(home)
const privateSource = await uploadSource(store, '私阅.txt', Buffer.from('私阅的虚构资料'))
const snapshot = await uploadSource(store, '历史记录.txt', Buffer.from('只供旧访谈核对'))
const legacy = await uploadSource(store, '旧家书.md', Buffer.from('后来她去了柳桥。'))
const prepDir = join(store.root, 'preparations')
await mkdir(prepDir)
await writeJson(join(prepDir, 'legacy.json'), { sources:[
  { id:privateSource.id, access:'private' }, { id:'old', archive:true, snapshot:snapshot.id, access:'use' }
] })
let calls = 0, wrong = true
const ctx = { agentDefaultModel:{currentSelection:()=>({provider:'fixture',model:'test'})}, llm:{async *stream(options) {
  calls++
  const { paragraphs } = JSON.parse(options.messages[0].content[0].text)
  const line = paragraphs.at(-1)
  const actual = line.text.slice(-5)
  const text = JSON.stringify({sections:[{title:'家书',body:'家书记下了旧事。',citations:[{p:line.p,quote:wrong?'未出现的文字':actual}]}]})
  yield {type:'text-delta',index:0,text}
  yield {type:'finish',reason:{kind:'stop'}}
}} }
try {
  const archive = documentArchive(ctx,store)
  assert.deepEqual((await archive.list()).map(d=>d.id),[legacy.id])
  assert.equal(calls,0)
  const bytes=Buffer.from('林青在柳桥开店。\n'+'她'.repeat(4300)+'后来妹妹接手。')
  const [a,b] = await Promise.all([archive.upload('家书.txt',bytes),archive.upload('家书.txt',bytes)])
  assert.equal(a.id,b.id)
  async function settled() {
    for(let i=0;i<120;i++) {
      const doc=await archive.detail(a.id)
      if(doc.status!=='pending') return doc
      await new Promise(r=>setTimeout(r,25))
    }
    throw Error('文档分析未结束')
  }
  const failed = await settled()
  assert.equal(failed.status,'failed')
  assert.equal(calls,1)
  wrong=false
  await Promise.all([archive.analyze(a.id),archive.analyze(a.id),archive.label(a.id,{family:'林家',kind:'书信'})])
  const result=await settled()
  assert.equal(result.status,'done')
  assert.equal(result.family,'林家')
  assert.equal(result.kind,'书信')
  assert.ok(result.sections.length>=2)
  for(const s of result.sections) for(const c of s.citations)
    assert.equal(result.paragraphs[c.p-1].slice(c.offset,c.offset+c.quote.length),c.quote)
  assert.ok(result.sections.at(-1).citations[0].offset>=4000)
  const count=calls
  await archive.upload('家书.txt',bytes)
  assert.equal(calls,count)
  const original=await archive.original(a.id)
  assert.deepEqual(original.bytes,bytes)
  assert.deepEqual((await documentArchive(ctx,store).detail(a.id)).sections,result.sections)
  console.log('旧件迁移、私阅隔离、上传去重、失败重试、尾段偏移、归档元数据与重启读取通过')
} finally {
  await rm(home,{recursive:true,force:true})
}

