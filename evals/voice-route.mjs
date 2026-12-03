import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {apply} from '../packages/dsh-workbench/lib/index.js'

let server, mountSpeech, calls = 0, unblock
const scope = {effect:fn => fn(), speechController:{
  catalog:() => ({
    providers:[{id:'sensevoice-local',location:'host-local',preparation:{phase:'ready'}}],
    maxDurationSeconds:10,
    maxAudioBytes:100,
  }),
  async transcribe(request,signal) {
    calls++
    assert.equal(request.providerId,'sensevoice-local')
    assert.equal(request.language,'zh')
    assert.equal(Buffer.from(request.audioBase64,'base64').subarray(0,4).toString(),'RIFF')
    assert.equal(signal.aborted,false)
    return {text:'拟稿'}
  },
}}

apply({
  effect:fn => fn(),
  inject(deps,fn) { assert.deepEqual(deps,['speechController']); mountSpeech=fn },
  get:() => ({requestRejection: req => req.headers['x-test-auth'] ? undefined : 401}),
  webServer:{register({handler}) { server=createServer(handler) }},
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
try {
  const url='http://127.0.0.1:'+server.address().port+'/parable-api/voice'
  const headers={'x-test-auth':'yes'}
  assert.equal((await fetch(url)).status,401)
  assert.equal((await fetch(url,{headers})).status,503)
  unblock=mountSpeech(scope)
  const ready=await fetch(url,{headers})
  assert.deepEqual(await ready.json(),{maxDurationSeconds:10,maxAudioBytes:100})
  assert.equal((await fetch(url,{method:'POST',headers,body:'not audio'})).status,415)
  const waveHeaders={...headers,'content-type':'audio/wav'}
  assert.equal((await fetch(url,{method:'POST',headers:waveHeaders,body:Buffer.alloc(101)})).status,413)
  const good=await fetch(url,{method:'POST',headers:waveHeaders,body:Buffer.from('RIFF test bytes')})
  assert.deepEqual(await good.json(),{text:'拟稿'})
  assert.equal(calls,1)
  unblock()
  assert.equal((await fetch(url,{headers})).status,503)
  console.log('Voice service availability, auth, audio limit and transcription routing OK')
} finally {
  server.closeAllConnections()
  server.close()
}
