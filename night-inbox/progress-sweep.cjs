'use strict'
// Derived state only. Never replay inferred facts as manual input.
const fs=require('node:fs'),path=require('node:path')
const guard=require('./reliability.cjs')
function project(view){
 const rows=[]
 for(const p of view.people){
  for(const t of p.tracks||[]){
   if(t.stage!=='待审核')continue
   const missing=Object.keys(t.checks).filter(k=>!t.checks[k])
   if(!t.routes.length)missing.push('达标证据')
   if(t.deferred)missing.push('同类履约中')
   const inferred=Object.fromEntries(t.inferred.map(k=>[k,{value:t.values[k],turns:t.proof?.[k]}]))
   const recommended=!!(t.recommended&&!missing.length&&!p.reviewHold&&!p.workflow?.conflict)
   rows.push({next:require('./next-action.cjs').actionFor(t,p),n:p.n,id:t.id,sku:t.sku,pid:t.pid,threadAt:p.thread?.at,inferred,checks:t.checks,missing,routes:t.routes,rate:t.official?.rate,avg:p.avg,recommended,
    ...(t.materialPending?{materialPending:true,materialTurns:t.proof?.materialPending}:{})})
  }
 }
 rows.sort((a,b)=>a.id.localeCompare(b.id))
 if(new Set(rows.map(t=>t.id)).size!==rows.length)throw Error('duplicate-track')
 if(!rows.length&&view.people.some(p=>p.samples?.some(s=>s.stage==='待审核')))throw Error('missing-tracks')
 const total=a=>new Set(a.map(t=>t.n)).size
 return {pendingAt:view.pendingAt,summary:{people:total(rows),applications:rows.length,recommended:total(rows.filter(t=>t.recommended)),filled:total(rows.filter(t=>Object.keys(t.inferred).length))},rows}
}
function sweep({signature,build,read,write,force=false}){
 let key=signature(),old=read()
 if(!force&&old?.key===key)return {...old.summary,unchanged:true}
 for(let i=0;i<3;i++){
  const snapshot=project(build()),after=signature()
  if(key!==after){key=after;continue}
  write({key,at:new Date(),...snapshot})
  return snapshot.summary
 }
 throw Error('inputs-changed')
}
function refreshCandidates(people,jobs,now=Date.now()){
 const {detail}=require('./incremental.cjs')
 return people.filter(p=>p.detailEligible&&p.detail&&!p.workflow?.conflict&&p.tracks?.some(t=>!t.deferred&&require('./official-policy.cjs').eligible(t))&&detail(p,now)&&!(now-Date.parse(jobs[p.n]?.at)<3600000))
  .sort((a,b)=>(Date.parse(a.creatorDetail?.at)||0)-(Date.parse(b.creatorDetail?.at)||0)).slice(0,3).map(p=>p.n)
}
// The per-account verifier can see a new application before the full sample
// list refreshes. Include that conversation in the change detector too.
function pendingNames(rows,at,checks,now=Date.now()){
 const {safe}=require('./panel-data.cjs'),{visible}=require('./application-claim.cjs')
 const names=new Set(rows.map(s=>s.n).filter(n=>n&&safe(n)))
 for(const [n,r] of Object.entries(checks||{})){
  if(safe(n)&&r?.n===n&&!names.has(n)&&visible(r,at,[],now))names.add(n)
 }
 return [...names].sort()
}
function run(force=false,scheduled=false){
 const {engine,atomic}=require('./inbox.cjs'),P=require('./panel-data.cjs')
 const dest=path.join(engine,'auto-progress.json'),lock=dest+'.lock'
 const stamp=f=>{const st=fs.statSync(f,{throwIfNoEntry:false});return st?[st.size,st.mtimeMs]:null}
 function signature(){
  const inputs=['followup','approval-review','review','seen','panel-product-track','panel-detail-stats','panel-classified-covers','panel-sales-shots','panel-works','panel-metrics','panel-samples','panel-pending-verified','panel-claim-checks','panel-stage-checks','panel-content','panel-ops','panel-sales','panel-advice','panel-review','panel-official-review','panel-top-three']
  const deps=['next-action','progress-sweep','progress-evidence','product-track','creative-flow','official-policy','panel-data','application-claim','workflow-view','creator-guide','review']
  const sample=P.data('samples'),fresh=P.data('pending-verified',null)
  const pending=Date.parse(fresh?.at)>Date.parse(sample.pendingAt||sample.at)?fresh:sample
  const names=pendingNames(P.samples({stages:{待审核:pending.stages.待审核}}),pending.pendingAt||pending.at,P.data('claim-checks',{}))
  return guard.digest([inputs.map(x=>stamp(path.join(engine,x+'.json'))),deps.map(x=>stamp(path.join(__dirname,x+'.cjs'))),names.map(n=>[n,stamp(path.join(engine,'threads',n+'.json'))]),Math.floor(Date.now()/3600000)])
 }
 guard.acquire(lock)
 try{
  let candidates=[]
  const options={signature,build:()=>{
   const view=P.build()
   if(scheduled)candidates=refreshCandidates(view.people,P.data('detail-jobs',{}))
   return view
  },read:()=>fs.existsSync(dest)?JSON.parse(fs.readFileSync(dest,'utf8')):null,write:v=>atomic(dest,v),force}
  const result=sweep(options)
  if(!candidates.length||!scheduled)return result
  if(['running','creator-sync-paused.json','official-profile.pid'].some(f=>fs.existsSync(path.join(engine,f))))return {...result,deferred:candidates.length}
  const priority=path.join(engine,'priority-reply.until')
  if(fs.existsSync(priority)&&Number(fs.readFileSync(priority,'utf8'))>Date.now())return {...result,deferred:candidates.length}
  const child=require('node:child_process').spawnSync(process.execPath,[path.join(__dirname,'detail-group.cjs'),...candidates],{windowsHide:true,env:{...process.env,TK_LOCAL_ONLY:'1'}})
  const jobs=P.data('detail-jobs',{}),failed=candidates.filter(n=>!jobs[n]?.ok||Date.now()-Date.parse(jobs[n]?.at)>3600000)
  const latest=sweep({...options,force:true})
  if(child.status!==0||failed.length)console.error('pending detail refresh deferred',failed.length)
  return {...latest,refreshed:candidates.length-failed.length,deferred:failed.length}
 }finally{guard.release(lock)}
}
module.exports={project,sweep,run,refreshCandidates,pendingNames}
if(require.main===module){
 try{console.log(JSON.stringify(run(process.argv.includes('--force'),process.argv.includes('--scheduled'))))}
 catch(e){console.error('progress-sweep failed',e.code||e.message);process.exitCode=1}
}
