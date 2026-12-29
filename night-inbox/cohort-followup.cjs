'use strict'
// Batch-local reconciliation. No browser, network, outgoing action or approval.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const review=require('./cohort-review.cjs')
const validTime=t=>typeof t==='string'&&Number.isFinite(Date.parse(t))
function sample(n,q,old,cancel){
 assert(q?.n===n&&q.tab==='全部'&&validTime(q.at),'unverified search')
 if(q.hit===false){
  assert(q.loaded===true&&q.empty===true&&q.candidates===0,'search did not finish with an empty result')
  return {status:'未查到申请',at:q.at}
 }
 assert(q.hit===true&&q.stage==='已过期'&&q.title,'missing specific platform status')
 assert(old?.n===n&&cancel?.n===n,'wrong owner')
 const matches=cancel.items.filter(v=>v.title===q.title&&old.items.some(x=>
  ['pid','id','created','title'].every(k=>typeof v[k]==='string'&&v[k]&&v[k]===x[k])))
 assert(matches.length===1,'no unique prior application')
 return {status:'已过期',at:q.at}
}
function verify(people,events,state){
 const pool=new Map(people.map(p=>[p.n,p])),out=new Map()
 assert.equal(pool.size,people.length,'scope contains duplicate accounts')
 const ledger=new Map()
 for(const v of Object.values(state)){
  if(!pool.has(v?.handle)||!v.reply||v.status!=='sent')continue
  const k=JSON.stringify([v.handle,v.reply])
  ledger.set(k,(ledger.get(k)||0)+1)
 }
 for(const e of events){
  if(!e.attempt&&!['pending','uncertain','sent'].includes(e.status))continue
  const p=pool.get(e.name)
  assert(p&&!out.has(e.name),'attempt outside scope or duplicate recipient')
  assert(e.status==='sent'&&e.verified&&e.threadSynced&&validTime(e.attempt),'unconfirmed delivery or incomplete sync')
  assert(state[e.id]?.status==='sent'&&state[e.id].handle===e.name&&state[e.id].reply===e.reply,'ledger mismatch')
  assert.equal(ledger.get(JSON.stringify([p.n,e.reply])),1,'repeated receipt')
  review.verify(p,[e])
  assert.equal(p.thread.rows.filter(r=>r.side==='out'&&r.body===e.reply).length,1,'repeated outbound')
  out.set(p.n,{status:'已发送',at:e.attempt})
 }
 return out
}
function reconcile(base,scope,search,old,cancel,events,state,decisions){
 const names=scope.targets.concat(scope.gaps),pool=new Map(base.people.map(p=>[p.n,p]))
 assert(names.length&&names.length===new Set(names).size&&names.every(n=>pool.has(n)),'unexpected scope')
 const sent=verify(scope.targets.map(n=>pool.get(n)),events,state),notes={}
 const counts={}
 for(const n of names){
  const p=pool.get(n),d=decisions[n]
  assert(p?.thread?.full&&!p.thread.failed&&d?.memo&&d.next&&d.key===review.anchor(p),'changed or incomplete input for '+n)
  let audit
  if(scope.gaps.includes(n)){
   assert.equal(p.samples.length,0,'new sample record, re-check before classifying')
   audit=sample(n,search[n],old.find(x=>x.n===n),cancel.find(x=>x.n===n))
  }else if(sent.has(n)){
   assert.equal(d.sent,true,'unexpected delivery')
   audit=sent.get(n)
  }else{
   assert(d.sent===false&&d.hold&&p.thread.rows.findLast(x=>['out','in'].includes(x.side))?.side==='out','unresolved follow-up')
   audit={status:'不重问',at:p.thread.at}
  }
  counts[audit.status]=(counts[audit.status]||0)+1
  const {key,memo,next,turns,product}=d
  notes[n]={key,memo,next,turns,product,audit}
 }
 return {notes,counts}
}
// Retain both dimensions: a checked empty/expired result and what we did with it.
function applications(people,notes,search,old,cancel,events,state,decisions){
 const sent=verify(people,events,state),result={}
 const accepted=new Map(events.filter(e=>e.status==='sent').map(e=>[e.name,e]))
 for(const p of people){
  const n=p.n,prev=notes[n],d=decisions[n],q=search[n],e=accepted.get(n)
  assert(prev?.audit&&p.thread.full&&!p.thread.failed&&!p.samples.length&&d?.key===review.anchor(p)&&d.memo&&d.next,'application changed or thread stale')
  const audit=sample(n,q,old.find(s=>s.n===n),cancel.find(s=>s.n===n))
  if(sent.has(n)){
   assert(e.sampleAt===q.at&&d.result===e.sampleStep&&e.sampleStep===require('./sample-invite.cjs').proof(q,n,Date.parse(e.attempt)),'incorrect sample guidance')
   assert.equal(e.sampleStep,audit.status==='已过期'?'renew':'first')
   audit.contactAt=e.attempt
  }else{
   assert(['prior','wait'].includes(d.result)&&prev.key===d.key&&p.thread.rows.findLast(r=>['in','out'].includes(r.side))?.side==='out','missing confirmation')
   if(d.result==='prior')assert(p.thread.rows.some(r=>r.side==='out'&&require('./sample-invite.cjs').guided(r.body)),'no prior guidance')
  }
  audit.contact=d.result
  const turns=[...new Set([...(prev.turns||[]),p.thread.rows.findLastIndex(r=>r.side==='in')+1,p.thread.rows.findLastIndex(r=>r.side==='out')+1])].filter(i=>i>0&&i<=p.thread.rows.length)
  result[n]={...prev,key:d.key,memo:d.memo,next:d.next,audit,turns}
 }
 return result
}
function run(manifest,commit=false){
 const c=require('./inbox.cjs')
 const file=x=>{if(!/^[a-zA-Z0-9_-]+\.json$/.test(x))throw Error('bad private filename');return path.join(c.engine,x)}
 const read=x=>c.read(file(x)),job=read(manifest),scope=read(job.scope)
 assert(Array.isArray(job.runs)&&job.runs.length&&job.runs.every(k=>/^manual-\d+\.json$/.test(k)),'missing run')
 const events=job.runs.flatMap(x=>{const r=read(x);assert(r.end,'incomplete run');return r.events})
 const {d}=review.load(job.batch)
 const db=file('panel-cohort-notes.json'),existing=c.read(db)
 assert(existing[job.batch],'unrecognized base batch')
 const args=[read(job.search),read(job.previous).pendingRecords,read(job.cancelled).found,events,read('seen.json'),job.decisions]
 let notes,counts
 if(job.mode==='applications'){
  const names=new Set(scope.gaps),actors=d.people.filter(p=>names.has(p.n))
  assert(actors.length&&actors.length===scope.gaps.length&&actors.length===Object.keys(job.decisions).length,'application batch mismatch')
  notes=applications(actors,existing[job.batch],...args)
  counts={}
  for(const {audit} of Object.values(notes))counts[audit.contact]=(counts[audit.contact]||0)+1
 }else{
  assert(!job.mode,'unknown audit mode')
  ;({notes,counts}=reconcile(d,scope,...args))
 }
 if(!commit)return counts
 const backup=file(manifest.replace(/\.json$/,'-prior.json'))
 if(!fs.existsSync(backup))fs.copyFileSync(db,backup,fs.constants.COPYFILE_EXCL)
 const changed=Object.entries(notes).some(([n,note])=>JSON.stringify(existing[job.batch][n])!==JSON.stringify(note))
 if(changed){
  Object.assign(existing[job.batch],notes)
  c.atomic(db,existing)
 }
 const summary=review.run(job.batch)
 const result=read('panel-cohort.json')
 for(const [n,x] of Object.entries(notes))assert.deepEqual(result.rows.find(p=>p.n===n)?.audit,x.audit,'stale projection')
 return {counts,summary,changed}
}
module.exports={verify,sample,reconcile,applications,run}
if(require.main===module)console.log(JSON.stringify(run(process.argv[2],process.argv[3]==='--commit')))

