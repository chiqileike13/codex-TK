'use strict'
// A running panel may still have the earlier data reader in memory. Supply
// only missing, verified rows via its existing local sample index.
const C=require('./application-claim.cjs')
function project(view,checks,now=Date.now()){
 const deltas=[]
 for(const p of view.people){
  const record=checks[p.n]
  if(record?.n!==p.n||!C.visible(record,view.pendingAt,[],now))continue
  const row=p.samples.find(s=>s.application===record.application&&s.stage===record.stage&&s.pid===record.pid&&s.sku===record.sku&&s.skuId===record.skuId)
  const track=p.tracks.find(t=>t.sku===record.sku&&t.pid===record.pid&&t.stage===record.stage)
  if(!row||!track)continue
  const {n,at,application,pid,skuId,sku,title,stage,source,expiresAt}=record
  const recommended=!!(p.workflow?.sku===sku&&p.workflow.eligible&&track.recommended&&track.routes?.length&&
   !track.deferred&&!track.incompatible&&!p.reviewHold&&!p.workflow.life&&!p.workflow.conflict&&
   require('./official-policy.cjs').eligible(track))
  const official=track.official&&{rate:track.official.rate,summary:track.official.summary}
  deltas.push({n,sample:{n,at,application,pid,skuId,sku,title,stage,source,expiresAt},
   track:{pid,sku,stage,checks:track.checks,incompatible:!!track.incompatible,deferred:!!track.deferred,
    official,recommended,routes:track.routes||[]},
   next:p.workflow?.sku===sku&&(recommended||!p.workflow.eligible)?p.workflow.type:undefined})
 }
 return deltas
}
function enrich(live){
 const P=require('./panel-data.cjs'),checks=P.data('claim-checks',{}),now=Date.now()
 const names=Object.keys(checks).filter(n=>P.safe(n)&&checks[n]?.n===n&&now-Date.parse(checks[n].at)<86400000)
 const claims=names.length?project(P.build({names}),checks,now):[]
 return {...live,claims}
}
function refresh(){
 const {file}=require('./panel-sync.cjs'),{atomic,read}=require('./inbox.cjs')
 const f=file('live-counts'),previous=read(f),live=enrich(previous)
 const changed=JSON.stringify(previous.claims||[])!==JSON.stringify(live.claims)
 if(changed){
  if(JSON.stringify(previous)!==JSON.stringify(read(f)))throw Error('sample counts have moved, defer to the next refresh')
  atomic(f,live)
 }
 return {changed,count:live.claims.length}
}
module.exports={project,enrich,refresh}
