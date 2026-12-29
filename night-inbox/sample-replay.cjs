'use strict'
const fs=require('node:fs'),path=require('node:path'),{simulator}=require('./patrol-sim.cjs')
const {prepare}=require('./sample-review.cjs')
const {valid}=require('./inbox.cjs')
function replay(inputs,baseline){
 const result={}
 for(const [name,dir] of [['before',baseline],['after',undefined]]){
  const io=simulator({baseline:dir,model:true})
  const run=io.round(inputs)
  const locked=simulator({baseline:dir,model:true,held:inputs.map(t=>t.n)})
  const protectedRun=locked.round(inputs)
  const stats=io.metrics()
  if(stats.calls||locked.metrics().calls||!run.ok||!protectedRun.ok)throw Error('offline comparison incomplete')
  result[name]={...stats,held:protectedRun.events.filter(e=>e.status==='held').length,heldClicks:locked.metrics().clicks,outbound:run.events.filter(e=>e.status==='outbound').length,
    local:run.events.filter(e=>e.localDecision).length,token:0,credit:0}
 }
 const draft=prepare(inputs),again=prepare(inputs,draft.next)
 return {result,draft,again:again.stats}
}
function audit(inputs,generated,approved){
 const points=inputs.map(({n,samples})=>{
  const draft=generated[n].result,original=approved.find(x=>x.handle===n)
  if(!original||draft.action!=='draft')return {n,reason:draft.reason||'baseline missing'}
  const active=samples.find(x=>['已发货','待发货'].includes(x.stage))
  const check=({pt,zh})=>({
   safe:valid(pt)&&!require('./creator-policy-24.cjs').unsafeReply(pt)&&!/(?:solicite|peça|pedir) (?:outra |a )?amostra/i.test(pt),
   bilingual:/[\u4e00-\u9fff]/.test(zh),
   shipping:/a caminho/i.test(pt)===(active?.stage==='已发货'),
   status:/passou na análise|sinal verde/.test(pt)===!!active,
   product:active?(active.sku.startsWith('BXG')?/inox.*3,8/.test(pt):active.sku.startsWith('MAC')?/branco.*Neo/.test(pt):active.sku.includes('BLUE')?/azul.*iPad/.test(pt):/rosa.*iPad/.test(pt)):true,
   next:active?/chegar/.test(pt):draft.type==='换款'?/5,6.*3,2.*3,8/s.test(pt):draft.type==='配件创作'?/A16.*vídeo/s.test(pt):/vídeo/.test(pt)&&/vendas|resultado|pedidos/.test(pt)
  })
  return {n,old:check(original),now:check(draft),pt:draft.pt,zh:draft.zh,previous:original.pt,previousZh:original.zh}
 })
 return points
}
module.exports={replay,audit}
if(require.main===module){
 const dir=path.resolve(process.argv[2]),load=f=>JSON.parse(fs.readFileSync(path.join(dir,f+'.json'),'utf8').replace(/^\uFEFF/,''))
 const inputs=load('offline-input')
 const {result,draft,again}=replay(inputs,path.join(dir,'offline-baseline'))
 const points=audit(inputs,draft.next,[...load('notice'),...load('drafts')])
 const quality=Object.fromEntries(['old','now'].map(k=>[k,points.filter(x=>x[k]&&Object.values(x[k]).every(Boolean)).length]))
 const summary={result,drafts:draft.stats,again,quality}
 fs.writeFileSync(path.join(dir,'replay-summary.json'),JSON.stringify({summary,points},null,2))
 console.log(JSON.stringify(summary))
}