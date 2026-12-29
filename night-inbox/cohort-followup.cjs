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
function run(manifest,commit=false){
 const c=require('./inbox.cjs')
 const file=x=>{if(!/^[a-zA-Z0-9_-]+\.json$/.test(x))throw Error('bad private filename');return path.join(c.engine,x)}
 const read=x=>c.read(file(x)),job=read(manifest),scope=read(job.scope)
 assert(Array.isArray(job.runs)&&job.runs.length&&job.runs.every(k=>/^manual-\d+\.json$/.test(k)),'missing run')
 const events=job.runs.flatMap(x=>{const r=read(x);assert(r.end,'incomplete run');return r.events})
 const {d}=review.load(job.batch)
 const {notes,counts}=reconcile(d,scope,read(job.search),read(job.previous).pendingRecords,read(job.cancelled).found,events,read('seen.json'),job.decisions)
 if(!commit)return counts
 const db=file('panel-cohort-notes.json'),existing=c.read(db)
 assert(existing[job.batch],'unrecognized base batch')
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
module.exports={verify,sample,reconcile,run}
if(require.main===module)console.log(JSON.stringify(run(process.argv[2],process.argv[3]==='--commit')))

