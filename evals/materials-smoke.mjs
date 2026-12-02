/** 可用 node 运行离线回归，也可由临时 Cordis 测试层注入真实桌面 llm 服务。 */
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createServer } from 'node:http'
import { apply as workbench, VERSION } from '../packages/dsh-workbench/lib/index.js'
import { documentChunks, prepare, uploadSource, askModel } from '../packages/dsh-workbench/lib/materials.js'
import { openStore } from '../packages/dsh-workbench/lib/store.js'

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
