'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {simulator}=require('./patrol-sim.cjs'),{rules}=require('./service-rules.cjs'),{valid}=require('./inbox.cjs')
function replay(inputs,baseline){
 const stats=[]
 for(const [index,row] of inputs.entries()){
  const prior=simulator({baseline}),old=prior.round([row])
  const sim=simulator({model:true}),ev=sim.round([row]).events[0]
  assert.equal(old.events[0].name,row.n)
  assert.equal(ev.name,row.n)
  assert.equal(ev.serviceRule,index+1)
  assert.equal(sim.metrics().calls,0)
  const pt=sim.drafts[0]?.pt||'',zh=ev.replyZh||'',draft=ev.status==='sent'
  const risk=ev.status==='manual'
  assert.ok(draft||risk)
  assert.ok(risk?!pt&&!!ev.reason:valid(pt)&&!!zh)
  const checks=[
   ()=>/equipe/.test(pt)&&/não tenho/.test(pt),
   ()=>/reposição/.test(pt)&&/3,8/.test(pt)&&/não precisa/.test(pt),
   ()=>risk&&/附图/.test(ev.reason),
   ()=>/não tenho confirmação/.test(pt)&&/link/.test(pt)&&/avaliar/.test(pt),
   ()=>risk&&/附图/.test(ev.reason),
   ()=>/Ajustes.*Geral.*Sobre/.test(pt)&&/Não precisa.*série/.test(pt),
   ()=>/sótão/.test(pt)&&/qual modelo/.test(pt)&&/segurança/.test(pt)&&/Não precisa mandar foto/.test(pt),
   ()=>risk&&/邀请/.test(ev.reason),
   ()=>/botão/.test(pt)&&/sem dados pessoais/.test(pt)
  ]
  assert.ok(checks[index](),String(index+1))
  const count=sim.metrics().clicks
  const again=sim.round([row]).events[0]
  assert.equal(sim.metrics().clicks,count)
  assert.equal(sim.metrics().calls,0)
  const held=simulator({held:[row.n],model:true})
  assert.equal(held.round([row]).events[0].status,'held')
  assert.equal(held.metrics().clicks,0)
  stats.push({id:row.id,n:row.n,rule:index+1,action:draft?'离线草稿':'转人工',reason:ev.reason,pt,zh,priorModelRequests:prior.metrics().calls,modelCalls:sim.metrics().calls,repeat:again.status,held:true})
 }
 const latest=new Map()
 for(const x of inputs)if(!latest.has(x.n)||latest.get(x.n).at<x.at)latest.set(x.n,x)
 const merged=simulator({model:true}),res=merged.round([...latest.values()])
 assert.equal(merged.metrics().calls,0)
 assert.equal(res.events.length,latest.size)
 assert.equal(new Set(merged.drafts.map(d=>d.n)).size,merged.drafts.length)
 const second=merged.round([...latest.values()])
 assert.equal(merged.drafts.length,stats.filter(x=>x.pt).length)
 assert.equal(merged.metrics().calls,0)
 assert.ok(second.events.every(e=>['manual','seen','sent'].includes(e.status)))
 return {stats,summary:{cases:inputs.length,accounts:latest.size,localDrafts:merged.drafts.length,manual:res.events.filter(e=>e.status==='manual').length,oldModelRequests:stats.reduce((s,x)=>s+x.priorModelRequests,0),modelCalls:0,modelTokens:0,repeatDrafts:0,realSends:0}}
}
module.exports={replay}
if(require.main===module){
 const dir=path.resolve(process.argv[2])
 const file=n=>path.join(dir,n+'.json')
 const read=n=>JSON.parse(fs.readFileSync(file(n),'utf8'))
 const inputs=read('input-nine')
 const result=replay(inputs,path.join(dir,'pre-A'))
 const logs=path.join(dir,'..','..','..',path.basename(dir))
 const calls=new Map()
 for(const f of fs.readdirSync(logs).filter(n=>/^\d{4}\.json$/.test(n))){
  const run=JSON.parse(fs.readFileSync(path.join(logs,f),'utf8'))
  for(const e of run.events||[]){
   const row=inputs.find(x=>x.at===e.start&&x.n===e.name)
   if(!row)continue
   const key=f+'#'+e.modelCall
   const u=run.usage[e.modelCall-1]
   calls.set(key,{key,count:run.events.filter(z=>z.modelCall===e.modelCall).length,input:u.input_tokens,cached:u.cached_input_tokens,output:u.output_tokens,total:u.input_tokens+u.output_tokens})
   result.stats.find(x=>x.id===row.id).sharedCall=key
  }
 }
 assert.ok(result.stats.every(x=>x.sharedCall))
 result.shared=[...calls.values()]
 result.sharedTotals=Object.fromEntries(['count','input','cached','output','total'].map(k=>[k,result.shared.reduce((s,o)=>s+o[k],0)]))
 fs.writeFileSync(file('offline-A'),JSON.stringify(result,null,2))
 console.log(JSON.stringify({result:result.summary,shared:result.sharedTotals}))
}