/** 以临时目录中的虚构档案验证历史迁移、逐字引文、失败重试和异步去重。 */
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { documentArchive } from '../packages/dsh-workbench/lib/documents.js'
import { askModel, uploadSource } from '../packages/dsh-workbench/lib/materials.js'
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
let calls = 0, wrong = true, abortAt = 0
const ctx = { agentDefaultModel:{currentSelection:()=>({provider:'fixture',model:'test'})}, llm:{async *stream(options) {
  calls++
  if (calls === abortAt) {
    yield {type:'finish',reason:{kind:'aborted',failure:{code:'ABORTED'}}}
    return
  }
  const { paragraphs } = JSON.parse(options.messages[0].content[0].text)
  const line = paragraphs.at(-1)
  const actual = line.text.slice(-5)
  const text = JSON.stringify({sections:[{title:'家书',body:'家书记下了旧事。',citations:[{p:line.p,quote:wrong?'未出现的文字':actual}]}]})
  yield {type:'text-delta',index:0,text}
  yield {type:'finish',reason:{kind:'stop'}}
}} }
try {
  let archive = documentArchive(ctx,store)
  assert.deepEqual((await archive.list()).map(d=>d.id),[legacy.id])
  assert.equal(calls,0)
  const bytes=Buffer.from('林青在柳桥开店。\n'+'她'.repeat(4300)+'后来妹妹接手。')
  const [a,b] = await Promise.all([archive.upload('家书.txt',bytes),archive.upload('家书.txt',bytes)])
  assert.equal(a.id,b.id)
  async function settled(reader = archive, id = a.id) {
    for(let i=0;i<120;i++) {
      const doc=await reader.detail(id)
      if(doc.status!=='pending') return doc
      await new Promise(r=>setTimeout(r,25))
    }
    throw Error('文档分析未结束')
  }
  const failed = await settled()
  assert.equal(failed.status,'failed')
  assert.equal(calls,1)
  wrong=false
  // 第一块已落盘，第二块收到宿主取消事件。重建服务对象，确保重试真的使用磁盘检查点。
  abortAt=calls+2
  await archive.analyze(a.id)
  const interrupted=await settled()
  assert.equal(interrupted.status,'failed')
  assert.equal(interrupted.completed,1)
  assert.match(interrupted.error,/中途被取消.*ABORTED/)
  assert.doesNotMatch(interrupted.error,/插件等待模型回复超时/)
  archive=documentArchive(ctx,store)
  const beforeRetry=calls
  await Promise.all([archive.analyze(a.id),archive.analyze(a.id),archive.label(a.id,{family:'林家',kind:'书信'})])
  const result=await settled()
  assert.equal(result.status,'done',result.error)
  assert.equal(result.completed,result.total)
  assert.equal(calls-beforeRetry,result.total-interrupted.completed)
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
  // 第一块仍在模型中时移入回收站。重启后目录过滤仍生效，恢复时继续使用已核验的第一块。
  let entered, release
  const inModel = new Promise(resolve=>{entered=resolve})
  const gate = new Promise(resolve=>{release=resolve})
  let issued = 0
  const gated = documentArchive({...ctx,llm:{async *stream(options) {
    if (++issued === 1) { entered(); await gate }
    yield* ctx.llm.stream(options)
  }}},store)
  const paused=await gated.upload('虚构灯铺.txt',Buffer.from('灯'.repeat(8200)))
  await inModel
  await gated.trash(paused.id,true)
  release()
  const progressFile = join(store.root,'materials',paused.id,'summary.json')
  let saved
  for(let i=0;i<120;i++) {
    saved=JSON.parse(await readFile(progressFile,'utf8'))
    if (saved.completed===1) break
    await new Promise(r=>setTimeout(r,25))
  }
  assert.equal(saved.completed,1)
  assert.equal(issued,1)
  const reopened=documentArchive(ctx,store)
  assert.ok(!(await reopened.list()).some(doc=>doc.id===paused.id))
  const beforeRestore=calls
  await reopened.trash(paused.id,false)
  const resumed=await settled(reopened,paused.id)
  assert.equal(resumed.status,'done',resumed.error)
  assert.equal(calls-beforeRestore,resumed.total-1)
  // 将测试超时压缩到几毫秒。覆盖宿主在取消后发出结束事件或抛出异常的两种契约。
  for (const throws of [false,true]) {
    const slow={...ctx,llm:{async *stream({signal}) {
      await new Promise(r=>setTimeout(r,20))
      assert.ok(signal.aborted)
      if (throws) throw signal.reason
      yield {type:'finish',reason:{kind:'aborted',failure:{code:'ABORTED'}}}
    }}}
    await assert.rejects(askModel(slow,'测试',{}, {timeoutMs:5}),e=>e.statusCode===504 && e.message.includes('插件等待模型回复超时'))
  }
  console.log('旧件迁移、私阅隔离、上传去重、失败重试、尾段偏移、宿主中断与本地超时区分、重启续跑通过')
} finally {
  await rm(home,{recursive:true,force:true})
}

