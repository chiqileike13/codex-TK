'use strict'
// Read archived local counts only, never start inbox.cjs or wait for a store.
const fs=require('node:fs'), path=require('node:path'),os=require('node:os')
const {keysFor,modern}=require('./shift.cjs')
function counts(load,day,now=Date.now(),active=()=>false){
 const keys=keysFor(day),events=[],follow=require('./followup.cjs'),routing=require('./routing.cjs')
 const out={partial:[],scheduled:keys.length,finished:0,future:[],missing:[],failed:[],running:[],calls:0,metered:0,manual:0,sent:0}
 const seen=new Set(),delivery={confirmed:0,synced:0,duplicateKeys:0,missingKeys:0},tokens={input:0,output:0}
 const start=Date.parse(day+'T20:00:00+08:00'),interval=modern(day)?600000:1800000
 for(const key of keys){
  let r
  try{r=load(key)}catch{out.failed.push(key);continue}
  const due=start+keys.indexOf(key)*interval
  if(!r){
    if(due>now)out.future.push(key)
    else out.missing.push(key)
    continue
  }
  if(!Array.isArray(r.usage??[])||!Array.isArray(r.events??[])||(r.events??[]).some(e=>!e||typeof e.status!=='string')){out.failed.push(key);continue}
  if(!r.end&&!r.error&&now>=due&&now<due+interval&&Date.parse(r.start)>=due&&Date.parse(r.start)<=now&&active(r))out.running.push(key)
  else if(routing.partial(r))out.partial.push(key);else if(!r.ok||!r.end)out.failed.push(key);else out.finished++
  if(Number.isSafeInteger(r.calls))out.calls+=r.calls
  for(const u of r.usage||[])if(Number.isFinite(u?.input_tokens)&&Number.isFinite(u?.output_tokens)){
   out.metered++;tokens.input+=u.input_tokens;tokens.output+=u.output_tokens
  }
  for(const e of r.events||[]){
   if(e.status==='sent'){
    out.sent++
    if(e.receipt&&(e.verified||(!r.end&&e.afterSend&&e.attempt&&e.intent?.id&&e.id&&e.name))){delivery.confirmed++;if(e.threadSynced)delivery.synced++}
    if(!e.name||!e.id)delivery.missingKeys++
    else{
     const k=JSON.stringify([e.name,e.id])
     if(seen.has(k))delivery.duplicateKeys++
     seen.add(k)
    }
   }
   events.push(e)
  }
 }
 if(out.sent)out.delivery=delivery
 if(out.metered)out.tokens=tokens
 const latest=follow.latest(events)
 const manual=events.filter(x=>x.status==='manual')
 if(manual.length){
  out.manualDistinct=new Set(manual.filter(e=>e.id).map(e=>JSON.stringify([e.name,e.id]))).size
  out.manualCached=manual.filter(e=>e.cached).length
  const unknown=manual.filter(e=>!e.id).length
  if(unknown)out.manualWithoutId=unknown
 }
 out.manual=routing.queue(latest,follow.notes()).length
 const system=latest.filter(e=>e.owner==='system').length
 if(system)out.system=system
 return out
}
module.exports={counts}
if(require.main===module){
 const day=process.argv[2]
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)throw Error('Beijing shift start YYYY-MM-DD required')
 const root=path.join(os.homedir(),'Documents','ANBIUX-BR','nightly',day)
 console.log(JSON.stringify(counts(key=>{
   const p=path.join(root,key+'.json')
   return fs.existsSync(p)?JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')):null
 },day,Date.now(),r=>{
   const lock=path.join(root,'../engine/running')
   try{
     const pid=Number(fs.readFileSync(lock,'utf8'))
     if(!Number.isSafeInteger(pid)||pid<=0||fs.statSync(lock).mtimeMs>Date.parse(r.start)+5000)return false
     process.kill(pid,0)
     return true
   }catch{return false}
 })))
}
