// Deterministic fixtures for the actual HTTP stream, including cancellation and split private markers.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../packages/dsh-workbench/lib/index.js'
import { summaryDraft } from '../packages/dsh-workbench/lib/documents.js'
import { visibleQuestion } from '../packages/dsh-workbench/lib/vision.js'

const hidden = '<!--PARABLE-VISION {"thinking":"internal-only"}-->'
for (const raw of ['先谈哪件事？\n'+hidden, hidden+'\n先谈哪件事？']) {
  for (let i=1; i<=raw.length; i++) {
    const publicText = visibleQuestion(raw.slice(0,i))
    assert.ok('先谈哪件事？'.startsWith(publicText), JSON.stringify(publicText))
  }
  assert.equal(visibleQuestion(raw), '先谈哪件事？')
}
const structured = JSON.stringify({sections:[{title:'纸灯',body:'他说“先尝试”。',citations:[{quote:'private-quote',p:1}]}]})
let growing = false
for (let i=1;i<=structured.length;i++) {
  const body = summaryDraft(structured.slice(0,i))
  assert.doesNotMatch(body,/private-quote|citations|"title"/)
  if (body.endsWith('先尝')) growing = true
}
assert.ok(growing)
assert.equal(summaryDraft(structured),'纸灯\n\n他说“先尝试”。')

const dir = await mkdtemp(join(tmpdir(),'parable-stream-fixture-'))
let server, release, abortReply = false
try {
  // The model is held after its first public delta until the client has read it. A buffered
  // response cannot pass this check. Reasoning arrives first and must not reach the client.
  const ctx = {effect:fn=>fn(), webServer:{register:({handler})=>{server=createServer(handler)}},
    agentDefaultModel:{currentSelection:()=>({provider:'fixture',model:'fixture'})},
    llm:{async *stream() {
      const gate = new Promise(resolve=>{release=resolve})
      yield {type:'reasoning-delta',index:0,text:'internal-only'}
      yield {type:'text-delta',index:1,text:'第一句'}
      await gate
      yield {type:'text-delta',index:1,text:'。第二句。'}
      yield {type:'finish',reason:{kind:abortReply?'aborted':'stop'}}
    }}}
  apply(ctx,{dataHome:dir})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const base='http://127.0.0.1:'+server.address().port+'/parable-api'
  for (abortReply of [false,true]) {
    const response=await fetch(base+'/polish',{method:'POST',headers:{accept:'application/x-ndjson'},
      body:JSON.stringify({text:'虚构口述'}),signal:AbortSignal.timeout(4000)})
    const reader=response.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer='', terminal
    for (;;) {
      const {value,done}=await reader.read()
      if(done) break
      buffer+=value
      const lines=buffer.split('\n'); buffer=lines.pop()
      for(const line of lines) {
        assert.ok(!line.includes('internal-only'))
        const event=JSON.parse(line)
        if (event.stage==='preview' && event.value==='第一句') release()
        if (event.stage==='ready'||event.stage==='error') terminal=event
      }
    }
    if(abortReply) assert.equal(terminal.stage,'error')
    else assert.deepEqual(terminal,{stage:'ready',value:{text:'第一句。第二句。'}})
  }
  console.log('流式首段、正式结果、模型中断、结构化摘要与逐字符隐藏内部标记验证通过')
} finally {
  release?.()
  if(server?.listening) await new Promise(resolve=>server.close(resolve))
  await rm(dir,{recursive:true,force:true})
}
