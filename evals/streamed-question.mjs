import assert from 'node:assert/strict'
import {EventEmitter,once} from 'node:events'
import {mkdtemp} from 'node:fs/promises'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {apply} from '../packages/dsh-workbench/lib/index.js'

process.env.DSH_HOME=await mkdtemp(join(tmpdir(),'parable-main-stream-'))
const response='当时最难的是哪一个取舍？'
const marker='<!--PARABLE-VISION {"changes":[],"thinking":"INTERNAL"}-->'
const events=new EventEmitter()
let server, attempts=0, release
apply({
  webServer:{register({handler}) {server=createServer(handler)}},
  effect:fn=>fn(),
  on(name,cb) {events.on(name,cb); return ()=>events.off(name,cb)},
  agentDefaultModel:{currentSelection:()=>({provider:'fixture',model:'fixture'})},
  agentLoop:{async create(){
    const agent={session:{},status:'running',followup(message){
      attempts++
      const input=message.content[0].text
      assert.match(input,/先输出一行内部标记/)
      assert.doesNotMatch(input,/<question>|本轮只负责向受访者发言|先检查最近一句里的相对词/)
      const emit=frame=>events.emit('agent/assistant-stream',{agent,frame})
      emit({type:'start'})
      emit({type:'chunk',chunk:{type:'reasoning-delta',text:'HIDDEN REASONING'}})
      for(const text of [marker.slice(0,-2),marker.slice(-2)+response.slice(0,4),response.slice(4)])
        emit({type:'chunk',chunk:{type:'text-delta',text}})
      release=()=>events.emit('session/event',agent.session,{type:'assistant/message',
        data:{message:{content:[{type:'text',text:marker+'\n'+response}]}}})
    }}
    return agent
  }},
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port+'/parable-api'
const post=(path,body={},headers={})=>fetch(base+path,{method:'POST',body:JSON.stringify(body),headers})
try{
  const record=await (await post('/interviews',{mode:'human'})).json()
  const path='/interviews/'+record.id
  await post(path+'/answer',{content:'我当时答应客户先交一半。'})
  const stream=await post(path+'/step',{}, {accept:'application/x-ndjson'})
  const reader=stream.body.getReader()
  let buffer=''
  while(!buffer.includes(response)){
    const {value,done}=await reader.read()
    assert.ok(!done)
    buffer+=Buffer.from(value).toString()
  }
  assert.ok(!buffer.includes('INTERNAL')&&!buffer.includes('HIDDEN')&&!buffer.includes('PARABLE-VISION'))
  assert.ok(buffer.includes('"stage":"preview"'))
  assert.ok(!buffer.includes('"stage":"ready"'))
  release()
  for(;;){
    const {value,done}=await reader.read()
    if(done)break
    buffer+=Buffer.from(value).toString()
  }
  const saved=JSON.parse(buffer.trim().split('\n').at(-1))
  assert.equal(saved.stage,'ready')
  assert.equal(saved.value.messages.at(-1).content,response)
  assert.equal(saved.value.messages.at(-1).visionState.revision,1)
  assert.equal(attempts,1)
  assert.equal(events.listenerCount('agent/assistant-stream'),0)
  const again=await(await post(path+'/step')).json()
  assert.equal(again.messages.length,3)
  assert.equal(attempts,1)
  console.log('One model turn, unchanged main prompt, safe preview, state save and idempotent step OK')
}finally{server.closeAllConnections();server.close()}
