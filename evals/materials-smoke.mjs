/** 可用 node 运行离线回归，也可由临时 Cordis 测试层注入真实桌面 llm 服务。 */
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createServer } from 'node:http'
import { apply as workbench, VERSION } from '../packages/dsh-workbench/lib/index.js'
import { documentChunks, prepare, uploadSource, askModel } from '../packages/dsh-workbench/lib/materials.js'
import { openStore, writeJson } from '../packages/dsh-workbench/lib/store.js'

const story = '林青：我在柳桥开修伞铺，是想让邻居在雨天也有地方歇脚。'
const secret = '这句仅供律师核对不进模型'
const answer = '其实是妹妹先提的，我起初还反对。'

/** 只替换模型与监听地址；其余请求走正式 HTTP 路由与真实的临时文件系统。 */
async function smoke(ctx) {
  const home = await mkdtemp(join(tmpdir(), 'parable-fixture-'))
  let server
  try {
    const store = await openStore(home)
    const modelInputs = []
    const fixture = { agentDefaultModel: {currentSelection:()=>({provider:'fixture',model:'test'})},
      llm: {async *stream(options) {
        modelInputs.push(JSON.stringify(options))
        const data = JSON.parse(options.messages.at(-1).content[0].text)
        let text = '您如今希望孩子们自己决定什么？'
        if (data.paragraphs) {
          const line = data.paragraphs.at(-1)
          text = JSON.stringify({items:[{p:line.p,quote:line.text.slice(-12),speaker:'材料所述',point:'旧材料记下选择',question:'当时为什么这样选择？'}]})
        }
        if (data.paragraphs && options.system.includes('文档总结')) {
          const row = data.paragraphs[0]
          text = JSON.stringify({ sections:[{title:'资料性质',body:'虚构记录',citations:[{p:row.p,quote:row.text}]},{title:'搬迁商议', body:row.text, citations:[{p:row.p,quote:row.text}]}] })
        }
        yield {type:'text-delta',index:0,text}
        yield {type:'finish',reason:{kind:'stop'}}
      }} }
    const model = ctx || fixture
    workbench({ llm:model.llm, agentDefaultModel:model.agentDefaultModel, effect:callback=>callback(),
      webServer:{register({handler}) {server=createServer(handler)}} }, {dataHome:home})
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
    const base = 'http://127.0.0.1:' + server.address().port + '/parable-api'
    const post = async (route, body, raw=false) => {
      const res=await fetch(base+'/'+route,{method:'POST',body:raw?body:JSON.stringify(body)})
      const result=await res.json()
      if(!res.ok) throw new Error(route+' HTTP '+res.status+' '+(result.detail||result.error))
      return result
    }
    const s=await post('materials?name=fiction.txt','问：开修伞铺的初衷是什么？\n'+story,true)
    const p=await post('materials?name=private.txt',secret,true)
    const prep=await post('preparations',{person:'林青（虚构）',sources:[{...s,access:'use',kind:'本人访谈'},{...p,access:'private'}]})
    assert.ok(prep.evidence.length && prep.brief.trim())
    const view=await (await fetch(base+'/preparations/'+prep.id)).json()
    assert.ok(!JSON.stringify(view).includes('private.txt') && !view.privateKey)
    const privatePage=base+'/preparations/'+prep.id+'/sources/1'
    assert.equal((await fetch(privatePage)).status,403)
    assert.ok(JSON.stringify(await (await fetch(privatePage,{headers:{'x-parable-private':prep.privateKey}})).json()).includes(secret))
    for (const clue of prep.evidence) {
      const res=await fetch(base+'/preparations/'+prep.id+'/sources/'+clue.source+'?p='+clue.p)
      assert.ok((await res.json()).some(row=>row.p===clue.p && row.text.includes(clue.quote)))
    }
    const created=await post('interviews',{preparationId:prep.id,host:'ai'})
    assert.equal(created.messages[0].content,prep.evidence[0].question)
    assert.equal((await post('interviews',{preparationId:prep.id})).id,created.id)
    const route='interviews/'+created.id+'/'
    await post(route+'answer',{content:answer})
    const continued=await post(route+'step',{})
    assert.equal(continued.messages.length,3)
    await post(route+'host',{host:'lawyer'})
    const suggestion=await post(route+'suggest',{draft:[{actor:'respondent',text:'我想让孩子自己选择。'}]})
    assert.ok(suggestion.question.trim())
    const actual={id:'synthetic-segment-001',actor:'interviewer',content:'您后来怎样改变主意的？'}
    for(let i=0;i<2;i++) assert.equal((await post(route+'live',{segments:[actual]})).messages.length,4)
    const switched=await post(route+'host',{host:'ai'})
    assert.equal(switched.messages[3].content,actual.content)
    assert.ok(!JSON.stringify(switched).includes(secret))
    assert.ok(!modelInputs.join('').includes(secret))
    const ended=await post(route+'finish',{})
    assert.equal(ended.status,'ended')
    assert.equal((await fetch(base+'/'+route+'live',{method:'POST',body:'{"segments":[]}'})).status,409)
    if (!ctx) {
      // 回收站使用生产 HTTP 路由。先建立引用，再分别回收原文档与由它导入的记录。
      const get = async path => {
        const response = await fetch(base + '/' + path)
        assert.equal(response.status, 200)
        return response.json()
      }
      const remove = async path => assert.equal((await fetch(base+'/'+path,{method:'DELETE'})).status,200)
      const docs = await get('documents')
      assert.ok(docs.some(row => row.id === s.id))
      const imported = await post('interviews/import',{documentId:s.id,title:'虚构导入'})
      const linked = await post('preparations',{person:'林青',sources:[
        {id:s.id,access:'use'}, {id:imported.id,archive:true,access:'use'}]})
      const docPath = 'documents/'+s.id
      const recordPath = 'interviews/'+imported.id
      await Promise.all([remove(docPath),remove(docPath)])
      assert.equal((await get('trash/documents')).length,1)
      assert.ok(!(await get('documents')).some(row => row.id === s.id))
      assert.equal((await get(recordPath)).title,imported.title)
      assert.equal((await fetch(base+'/'+docPath+'/transcript')).status,409)
      await assert.rejects(()=>post('preparations',{person:'测试',sources:[{id:s.id,access:'use'}]}),/409/)
      await remove(recordPath)
      assert.ok(!(await get('state')).interviews.some(row => row.id === imported.id))
      assert.equal((await fetch(base+'/'+recordPath+'/export')).status,409)
      for (const clue of linked.evidence) {
        const lines = await get('preparations/'+linked.id+'/sources/'+clue.source+'?p='+clue.p)
        assert.ok(lines.some(row=>row.p===clue.p && row.text.includes(clue.quote)))
      }
      await post(docPath+'/restore',{})
      assert.equal((await get('trash/interviews'))[0].id,imported.id)
      await post(recordPath+'/restore',{})
      await post(recordPath+'/restore',{})
      assert.deepEqual(await get(recordPath),imported)
      assert.equal((await get('trash/documents')).length,0)
      assert.equal((await get('trash/interviews')).length,0)
      for (const mode of ['human','simulation']) {
        const active = await post('interviews',{mode})
        const path = 'interviews/'+active.id
        await remove(path)
        assert.equal((await fetch(base+'/'+path+'/finish',{method:'POST'})).status,409)
        await post(path+'/restore',{})
        assert.deepEqual(await get(path),active)
      }
      // 三份已核验文档经正式流式入口启动访谈，应当没有额外模型调用。
      const readyDocs=[]
      for (let i=1;i<=3;i++) {
        const doc=await post('documents?name=ready'+i+'.txt','第'+i+'份虚构材料记载了铺面迁移。',true)
        readyDocs.push({id:doc.id,access:'use'})
      }
      for (const ref of readyDocs) {
        let doc
        for(let i=0;i<100;i++) {
          doc=await get('documents/'+ref.id)
          if(doc.status!=='pending') break
          await new Promise(resolve=>setTimeout(resolve,20))
        }
        assert.equal(doc.status,'done',doc.error)
      }
      const baseline=modelInputs.length
      const startTime=performance.now()
      const stream=await fetch(base+'/preparations',{method:'POST',headers:{accept:'application/x-ndjson'},body:JSON.stringify({person:'本人',sources:readyDocs})})
      const events=(await stream.text()).trim().split('\n').map(line=>JSON.parse(line))
      assert.deepEqual(events.map(e=>e.stage),['reuse','reuse','reuse','ready'])
      const readyPrep=await get('preparations/'+events.at(-1).id)
      assert.equal(readyPrep.briefItems.length,3)
      const fast=await post('interviews',{preparationId:readyPrep.id})
      assert.equal(fast.messages[0].content,readyPrep.evidence[0].question)
      assert.ok(fast.messages[0].content.includes('搬迁商议'))
      for(const clue of readyPrep.evidence) {
        const lines=await get('preparations/'+readyPrep.id+'/sources/'+clue.source+'?p='+clue.p)
        assert.equal(lines.find(r=>r.p===clue.p).text.slice(clue.offset,clue.offset+clue.quote.length),clue.quote)
      }
      assert.equal(modelInputs.length,baseline)
      console.log('三份总结复用；新增模型调用 0 次，HTTP 准备、建访谈与引文回查耗时 '+Math.round(performance.now()-startTime)+' ms')
      // 损坏的归档引文只让对应来源回退；其余两份仍直接复用。
      await writeJson(join(store.root,'materials',readyDocs[0].id,'sections.json'),[{title:'旧格式',body:'旧记录',citations:[{p:1,quote:'错误引文',offset:0}]}])
      const mixed=await post('preparations',{person:'本人',sources:readyDocs})
      assert.equal(mixed.sources.filter(x=>x.reusedSummary).length,2)
      assert.equal(modelInputs.length,baseline+1)
      const long = Array.from({length:420},(_,i)=>'记录'+i).join('\n')+'\n'+'旧'.repeat(13000)+'文末例外'
      const pieces=[...documentChunks(long)]
      assert.equal(pieces.flat().map(x=>x.text).join(''),long.replaceAll('\n',''))
      const file=await uploadSource(store,'long.txt',Buffer.from(long))
      const data=await prepare(model,store,{person:'虚构',sources:[{...file,access:'use'}]})
      assert.ok(data.evidence.some(x=>x.quote.includes('文末例外')))
      await assert.rejects(()=>askModel({...fixture,llm:{async *stream(){yield {type:'finish',reason:{kind:'error',failure:{code:'MISSING_CREDENTIAL'}}} } }},'测',{}),/MISSING_CREDENTIAL/)
    }
    return {version:VERSION,evidence:prep.evidence.length,opening:created.messages[0].content,followup:continued.messages[2].content,lawyerSuggestion:suggestion.question}
  } finally {
    if (server?.listening) await new Promise(resolve=>server.close(resolve))
    // 清理仅限 mkdtemp 创建、位于系统临时目录的虚构测试档案。
    if (dirname(resolve(home)) === resolve(tmpdir()) && home.startsWith(join(tmpdir(),'parable-fixture-'))) await rm(home,{recursive:true,force:true})
  }
}

export const name = 'parable-fixture-check'
export const inject = ['llm','agentDefaultModel']
/** 临时挂载时只写验收状态及虚构回复。生产插件不会加载这个评测入口。 */
export function apply(ctx, config) {
  void smoke(ctx).then(result=>({ok:true,...result}),error=>({ok:false,error:String(error.message)})).then(async result=>{
    await mkdir(dirname(config.result),{recursive:true})
    await writeFile(config.result+'.tmp',JSON.stringify(result),'utf8')
    await rename(config.result+'.tmp',config.result)
  })
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log(JSON.stringify(await smoke(),null,2))
}
