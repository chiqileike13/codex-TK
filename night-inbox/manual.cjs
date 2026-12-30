'use strict'
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process')
const {browser,ask,historyKey,identity,atomic,engine,read,hash,wait,check,valid,parseList}=require('./inbox.cjs')
const review=require('./review.cjs'),follow=require('./followup.cjs'),route=require('./routing.cjs')
function signature(m){return hash(m.slice(-4).map(x=>[x.side,x.time.replace(/^昨天\s*/,''),x.side==='out'?x.body.slice(0,100):x.body,x.side==='in'&&x.image]))}
function batch(items,generate){
 if(!items.length)return []
 const results=generate(items)
 check(Array.isArray(results)&&results.length===items.length,'bad-size')
 return items.map(x=>{
  const a=results.filter(y=>y.id===x.id)
  check(a.length===1&&['reply','skip','manual'].includes(a[0].action)&&(a[0].action!=='reply'||typeof a[0].reply==='string'),'bad-response')
  return a[0]
 })
}
function meter(us){
 let t=0,c=0
 for(const u of us){
 if(!u)return [null,null]
 let {input_tokens:i,cached_input_tokens:k=0,output_tokens:o}=u
 t+=i+o;c+=(i-k)*.0002+k*.00001+o*.001
 }
 return [t,+c.toFixed(3)]
}
const local=require('./local-intent.cjs')
const compact=route.compact
const guides=require('./creator-guide.cjs')
const ext=require('./creator-policy-24.cjs')
function replyRoute(rows,draft){
 if(ext.feeReply(rows))return 'commissionOnly'
 return draft?'selected':'normal'
}
module.exports={batch,signature,meter,compact,replyRoute}
const sr=require('./reliability.cjs')
const next=require('./next-action.cjs')
const invite=require('./sample-invite.cjs')
const audit=require('./audit.cjs'),tools=require('./patrol-tools.cjs')
function allowReference(current,sku,url,prior=[],proof){
 let t=current&&next.target(current)
 if(proof?.application){
  // An explicit comparison answers a new inbound only. No preferred SKU is inferred.
  const pool=next.available(current),pending=current.samples.filter(s=>s.stage==='待审核')
  const last=current.thread.rows.filter(x=>['in','out'].includes(x.side)).at(-1)
  const pair=['3.2','3.8']
  if(t||last?.side!=='in'||!last.body||/\d[.,m]\d|alum[ií]nio|carbono|cancel/i.test(last.body)||
     pending.length!==2||pool.length!==2||new Set(pending.map(s=>s.application)).size!==2||
     !/[?]/.test(proof.reply)||!/inox/i.test(proof.reply)||!pair.every(size=>proof.reply.includes(size.replace('.',',')+' m')&&
       pool.some(v=>v.sku.startsWith('BXG-'+size+'-')&&!v.materialPending&&v.expiresAt>Date.now()&&
        pending.some(s=>s.n===current.n&&s.sku===v.sku&&s.pid===v.pid&&s.skuId&&/^\d{15,23}$/.test(s.application)))))return false
  const missing=pool.filter(v=>!v.checks['当款 Brief'])
  if(missing.length!==1||!pending.some(s=>s.application===proof.application&&s.sku===sku))return false
  t=missing[0]
 }
 if(!t||t.sku!==sku||t.materialPending||t.checks['当款 Brief']||!guides.urls.includes(url)||!guides.hasBrief(url,sku))return false
 const sample=(current.samples||[]).filter(x=>x.sku===sku&&x.pid===t.pid&&x.stage==='待审核'&&x.application&&(!x.n||x.n===current.n))
 if(sample.length!==1)return false
 return ![...prior,...current.thread.rows.filter(x=>x.side==='out').map(x=>x.body)].some(x=>guides.hasBrief(x,sku)||String(x).includes('/'+guides.key(sku)+'-b/'))
}
function referenceBlocked(current,trackId,url,rows){
 const bound=trackId?current?.tracks?.filter(t=>t.id===trackId):null
 const sku=bound?.[0]?.sku
 if(!guides.urls.includes(url)||trackId&&(bound?.length!==1||!guides.hasBrief(url,sku)))return true
 return rows.some(r=>r.side==='out'&&(r.body?.includes(url)||guides.hasBrief(r.body,sku)))
}
module.exports.referenceBlocked=referenceBlocked
module.exports.allowReference=allowReference
module.exports.execute=execute
// Never feed a reviewed follow-up into the normal inbox or scheduled queue.
// The caller supplies the exact prior receipt and the message/product anchor.
module.exports.advance=jobs=>{
 check(jobs instanceof Map&&jobs.size>0,'invalid-advance')
 return execute(true,null,null,new Map([...jobs.keys()].map(n=>[n,null])),jobs)
}
function execute(send,night=null,selection=null,scope=null,advances=null){
 if(advances)check(send&&!selection&&!night&&scope&&advances instanceof Map&&advances.size===scope.size&&
  [...advances].every(([n,x])=>x?.name===n&&x.prior?.handle===n&&x.prior.status==='sent'&&x.action?.follow===true&&x.anchor&&scope.get(n)===null),'invalid-advance')
 if(scope)check(!night&&!selection&&send&&scope instanceof Map&&scope.size&&[...scope].every(([n,x])=>/^[a-z0-9_.]{1,64}$/.test(n)&&(!x||x.n===n&&/^[0-9a-f]{64}$/.test(x.digest)&&Date.parse(x.at)>0)),'invalid-scope')
 if(selection)check(!night&&selection instanceof Map&&selection.size>0,'invalid-selection')
 const f=x=>path.join(engine,x),cfg=read(f('local.json')),lock=f('running'),statePath=f('seen.json')
 if(!send)return require("./observe.cjs").observe()
 if(!night)sr.acquire(lock);else check(sr.owns(lock),'lock-lost')
 try{
 const state=fs.existsSync(statePath)?read(statePath):{}
 const report=night?.run||{start:new Date(),send,usage:[],events:[]},file=night?.file||f('manual-'+Date.now()+'.json')
 let checkpoint=Date.now()
 const save=(writeState=true)=>{if(send){check(sr.owns(lock),'lock-lost');if(writeState)atomic(statePath,state)};atomic(file,report);checkpoint=Date.now()}
 const cache=state.__manual||={},db=follow.notes(),jobs=[]
 const catalog=require('./panel-data.cjs'),raw=catalog.data('samples',{stages:{}})
 const latestApplications=catalog.data('pending-verified',null)
 if(latestApplications&&Date.parse(latestApplications.at)>Date.parse(raw.at)){
  raw.stages['待审核']=latestApplications.stages['待审核']
  raw.pendingRecords=latestApplications.pendingRecords
 }
 const cachedDetails=new Set((Date.parse(latestApplications?.at)>Date.parse(raw.at)?latestApplications:raw).reused||[])
 const applicants=new Set(catalog.samples(raw).filter(x=>['待审核','待发货','已发货','处理中'].includes(x.stage)).map(x=>x.n))
 const profiles=catalog.data('metrics'),followFocus=catalog.data('follow-focus',{})
 const shipments=catalog.data('sample-follow',{})
 const fast=n=>Number(followFocus[n]?.urgent===true)
 const guideHistory=new Map(),skuIndex=new Map(),sampleSkus=new Map()
 for(const e of Object.values(state))if(e?.handle&&e.status==='sent'&&e.reply?.includes('anbiux-br.pages.dev/')){
 if(!guideHistory.has(e.handle))guideHistory.set(e.handle,[])
 guideHistory.get(e.handle).push(e.reply)
 }
 const productsForGuides=catalog.data('catalog',[])
 for(const x of Array.isArray(productsForGuides)?productsForGuides:[]){
 if(!x.title||!x.sku)continue
 if(!skuIndex.has(x.title))skuIndex.set(x.title,x.sku)
 else if(guides.key(skuIndex.get(x.title))!==guides.key(x.sku))skuIndex.set(x.title,null)
 }
 for(const x of catalog.samples(raw)){
 if(!['待审核','待发货','已发货','处理中','已完成'].includes(x.stage))continue
 const sku=x.sku||skuIndex.get(x.title)
 if(!sku)continue
 if(!sampleSkus.has(x.n))sampleSkus.set(x.n,[])
 sampleSkus.get(x.n).push(sku)
 }
 const rosterNames=advances||selection||scope
 const roster=catalog.build(rosterNames?{names:[...rosterNames.keys()]}:{}).people
 const byName=new Map(roster.map(p=>[p.n,p])),tracksDB=catalog.data('product-track',{})
 const sampleStamp=Math.max(Date.parse(latestApplications?.at)||0,Date.parse(raw.at)||0)
 const progressByName=new Map(roster.map(p=>[p.n,p.tracks.filter(t=>t.stage==='待审核')]))
 const blocked=new Set(roster.filter(p=>p.workflow?.conflict||p.reviewHold).map(p=>p.n))
 const ack=require('./inbox-ack.cjs')
 const holdReasons=new Map()
 if(selection){
  const tracks=catalog.data('product-track',{})
  for(const p of roster.filter(x=>blocked.has(x.n)&&selection.get(x.n)?.boundary)){
   holdReasons.set(p.n,p.tracks.filter(t=>t.values?.暂停或冲突).map(t=>tracks[t.id]?.verification79?.fact||'unknown'))
  }
 }
 const held=(n,m)=>{
  const s=review.load()
  if(!blocked.has(n)&&!review.held(s,n))return false
  if(!holdReasons.has(n))return true
  const active=s.batches.flatMap(b=>b.rows.filter(r=>r.handle===n&&(review.draftOnly(r)||review.conflict(r))))
  const d=selection.get(n)
  if(active.some(r=>review.draftOnly(r)))return true
  if(d.boundary==='close'&&!m)return false // allow read only. Validate the complete live turn below.
  return !ack.limited(d,[...holdReasons.get(n),...active.map(r=>r.reason)],m)
 }
 const proof=catalog.data('works',{}),decisions=Object.values(review.load().batches||[]).flatMap(b=>b.rows)
 const allSamples=require('./offline-stage.cjs').resolveSamples(catalog.samples(raw),catalog.data('stage-checks',{}),Date.parse(latestApplications?.at)>Date.parse(raw.at)?latestApplications.at:raw.at,roster)
 for(const pending of require('./application-claim.cjs').supplements(roster,allSamples)){
  allSamples.push(pending);applicants.add(pending.n)
  if(!sampleSkus.has(pending.n))sampleSkus.set(pending.n,[])
  if(!sampleSkus.get(pending.n).includes(pending.sku))sampleSkus.get(pending.n).push(pending.sku)
 }
 const shots=catalog.data('sales-shots',{}),readings=catalog.data('image-readings',{})
 const evidenceFor=(n,m,p)=>sr.digest([27,byName.get(n)?.creatorDetail?.at,progressByName.get(n)?.map(t=>[t.sku,t.checks,t.routes]),shipments[n]?.at,followFocus[n]||null,m.slice(-5).map(x=>[x.platformId,x.side,x.body,x.imageMeaning]),p.device,p.fit,p.applied,p.note,p.followers,p.avgViews,
   allSamples.filter(x=>x.n===n).map(x=>[x.stage,x.title,x.pid]).sort(),
   (proof[n]||[]).map(x=>[x.url,x.verified,x.views,x.likes,x.category]),decisions.filter(x=>x.handle===n).map(x=>[x.status,x.direction,x.idea,x.at])])
 report.metrics={}
 if(send&&fs.existsSync(f('panel-local-history.json'))){
 report.metrics.recovered=sr.recover(state,read(f('panel-local-history.json')).receipts)
 if(report.metrics.recovered)save()
 }
 const unresolved=new Set(Object.values(state).filter(x=>['pending','uncertain'].includes(x?.status)).map(x=>x.handle))
 let br,library,restoreQuery
 const followJobs=new Map()
 try{
 function showChat(){
 const r=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command','& ([scriptblock]::Create((Get-Content -LiteralPath $env:BR_FOCUS -Raw))) $env:BR_STORE'],{env:{...process.env,BR_FOCUS:path.join(__dirname,'focus.ps1'),BR_STORE:cfg.name},windowsHide:true,timeout:12000})
 check(r.status===0&&br.get().visible,'tab-hidden')
 }
 function focus(){
 let a=br.get()
 if(night&&a.query&&!a.draft){
  const entry=catalog.data('search-return',null)
  if(!a.visible&&tools.temporarySearch({...a,visible:true},entry,cfg.shop,Date.now())){showChat();a=br.get()}
  const q=tools.temporarySearch(a,entry,cfg.shop,Date.now())
  if(q){
   const now=br.get();check(now.query===q&&now.visible&&!now.draft&&now.shop===cfg.shop,'busy')
   restoreQuery=q;br.search('');a=br.poll(v=>!v.query&&!v.draft&&v.br,6,'search-retained')
   report.metrics.temporarySearch=true
  }
 }
 check(!a.draft&&!a.query,'busy')
 if(!a.visible)showChat()
 }
 function scan(){
 const readLists=()=>{br??=browser(cfg,false,report.metrics);focus();return br.dual(!!night||process.argv.includes('--catchup'))}
 try{return require('./im-start.cjs').preflight(readLists,attempt=>{
 if(attempt===1)spawnSync(cfg.cli,['store','open','--id',cfg.store,'--expected-name',cfg.name],{timeout:15000,windowsHide:true})
 br?.reconnect();return readLists()
 },wait,report.metrics,night?()=>{check(br,"no-chat");br.focus()}:null)}catch(e){
  if(!night||!br||e.message!=='session-timeout'||report.metrics.imTabs!==1||report.metrics.scanRetries?.length!==2||!report.metrics.scanRetries.every(x=>x===e.message))throw e
  br.replaceStalled()
  return readLists()
 }
 }
 const respondAll=process.env.TK_CURRENT_ALL==='1'||!!night||!!scope
 const liveLists=scan()
 if(scope)check(!liveLists.gap,'incomplete-inbox')
 const selectedRows=scope&&liveLists.rows.filter(x=>scope.has(x.name))
 const all=scope?{...liveLists,rows:selectedRows,count:selectedRows.length}:liveLists,work=require('./patrol-continuity.cjs').remainder(all.rows,night?.plan).filter(x=>respondAll||x.unread||/^\?+$/.test(x.preview)||parseList({rows:[x],count:1}).length);check(new Set(all.rows.map(x=>x.name)).size===all.count,'list-incomplete')
 let previous
 if(night){
  const ref=catalog.data('night',null)?.file
  if(ref&&path.dirname(ref)===path.dirname(file)&&/^\d{4}\.json$/.test(path.basename(ref))&&ref!==file&&fs.existsSync(ref))previous=read(ref)
 }
 const order=route.readOrder(previous)
 work.sort((a,b)=>Number(unresolved.has(b.name))-Number(unresolved.has(a.name))||order(a,b)||fast(b.name)-fast(a.name))
 const watchPath=f('panel-watch.json')
 if(send&&!scope&&fs.existsSync(watchPath)){
 const watch=read(watchPath)
 watch.inboxAt=new Date()
 watch.current=all.rows.filter(x=>Object.hasOwn(watch.result,x.name)).map(x=>x.name)
 atomic(watchPath,watch)
 }
 report.sources=all.counts;report.gap=all.gap;report.expectedUnread=all.expectedUnread;report.expectedUnanswered=all.expectedUnanswered
 report.list=all.rows.map(({name,stamp,unread,sources,preview,rowBadge})=>({name,stamp:stamp||null,unread,sources,preview,rowBadge,at:new Date()}))
 if(night&&!all.gap){
  try{
   const view=require('./panel-control.cjs').patrolSnapshot(report,catalog.data('inbox',{}))
   if(view)atomic(f('panel-inbox.json'),view)
  }catch{report.metrics.panelSnapshotFailed=true}
 }
 for(const x of all.rows.filter(x=>!work.includes(x)&&!night?.plan?.carry.some(e=>e.name===x.name)))report.events.push({name:x.name,status:'skip',beforeOpen:x,reason:x.preview.startsWith('[')?'平台卡片，无文字问题':/商品已添加|免费样品/.test(x.preview)?'平台状态通知':'仅表情或符号'})
 report.handles=[...new Set([...all.rows.map(x=>x.name),...(night?.plan?.carry||[]).map(e=>e.name)])];report.count=report.handles.length;report.cards=report.count-work.length-(night?.plan?.carry.length||0)
 // Do not merge proactive checks into the shop inbox snapshot or its source counts.
 if(advances){
  // Any new inbound takes priority. Never substitute an unreviewed reply.
  for(const x of work)report.events.push({name:x.name,status:'changed',beforeOpen:x,reason:'列表有新消息，暂停原定跟进'})
  work.length=0
  for(const [n,job] of advances){
   if(report.handles.includes(n))continue
   report.handles.push(n)
   const p=byName.get(n)
   if(!p||held(n)||unresolved.has(n)||!require('./selected-follow.cjs').recheck(p,job,state)){
    report.events.push({name:n,status:'skip',reason:'申请、回执或会话已变化，未发送'})
    continue
   }
   followJobs.set(n,job)
   work.push({name:n,preview:job.prior.reply,sources:['当款定向复核'],follow:true})
  }
  report.metrics.followChecks=followJobs.size
  report.count=report.handles.length
 }else if((night||scope)&&cfg.draftPolicy!=='offline'&&!all.gap&&!night?.plan&&Date.now()-Date.parse(report.start)<390000){
  const due=next.queue(roster,state,report.handles,Date.now(),scope?scope.size:3,n=>(!scope||!!scope.get(n))&&!held(n)&&!previous?.events?.some(e=>e.name===n&&e.beforeOpen?.follow&&e.status!=='sent'))
  for(const job of due){
   if(held(job.name))continue
   if(scope){
    const anchor=scope.get(job.name)
    if(!anchor||anchor.digest!==sr.digest(job.prior.reply)||Date.parse(anchor.at)!==Date.parse(job.prior.at)||anchor.track!==job.action.track||job.action.step!=='等待48小时跟进')continue
   }
   followJobs.set(job.name,job)
   work.push({name:job.name,preview:job.preview,sources:['进度复核'],follow:true})
   report.handles.push(job.name)
  }
  report.metrics.followChecks=followJobs.size
  report.count=report.handles.length
 }
 if(all.gap)report.error=all.gap;save()
 if(!all.gap&&!work.length&&!advances)return scope?{file,counts:{},events:[]}:undefined
 const matches=(a,n)=>a.shop===cfg.shop&&a.visible&&identity(a,n)&&a.can&&!a.fail&&a.button===1&&a.msgs.at(-1)?.side==='in'
 const continuity=require('./patrol-continuity.cjs')
 const readOnly=night?continuity.recoverRead(br,report.metrics,()=>sr.owns(lock)&&Date.now()-Date.parse(report.start)<450000):(_n,read)=>read()
 const direct=new Set()
 const open=n=>route.retryRead(()=>{const a=direct.has(n)?route.directRead(br,roster.find(p=>p.n===n),n,cfg.shop):br.open(n,followJobs.has(n));check(identity(a,n)&&!a.draft&&a.msgs.length,'chat-not-ready');return a},(err,final)=>{
 report.metrics.retries=(report.metrics.retries||0)+1
 if(!final&&['session-timeout','target-stale','page-timeout','cli-page-exec'].includes(err)){
 const result=spawnSync(cfg.cli,['store','open','--id',cfg.store,'--expected-name',cfg.name],{timeout:15000,windowsHide:true})
 ;(report.reopens??=[]).push({at:new Date(),name:n,err,status:result.status})
 check(result.status===0,'store-reopen')
 }
 const live=br.reconnect()
 // A failed exact-handle search may still be in the filter after reconnect.
 // cleanSearch only clears this session's own searches and never a draft.
 if(followJobs.has(n)){
  ;(report.metrics.followReadRetries??=[]).push({error:err,final:!!final,ownFilter:live.query===n})
  if(live.br&&live.shop===cfg.shop&&live.query===n&&!live.draft)br.cleanSearch()
 }
 focus()
 if(err==='cli-page-click'&&!followJobs.has(n)&&roster.find(p=>p.n===n)?.detail){direct.add(n);report.metrics.directReads=(report.metrics.directReads||0)+1}
 else if(final){br.reset();wait(900)}})
 const since=Date.now()
 const detailSnapshots=catalog.data('detail-stats',{})
 const cacheOk=x=>!x.follow&&!(respondAll&&['skip','applied','video'].includes(cache[x.name]?.status))&&!(cache[x.name]?.status==='video'&&proof[x.name]?.some(w=>w.verified&&[w.original,w.canonical].includes(x.preview)))&&sr.cacheHit(x,cache[x.name],route.key(x),since)
 report.pipeline='offline-v1'
 report.metrics.routing=cfg.draftPolicy==='offline'?'explicit-review':'local-first'
 report.collectionPolicy='incremental'
 const catchup=send&&(!!night||!!scope||process.argv.includes('--catchup'))
 const chunkSize=require('./offline-stage.cjs').chunkSize(!!selection||!!scope,catchup,work.length)
 for(let offset=0;offset<work.length;){
 jobs.length=0
 const blockStart=catchup&&!night?Date.now():Date.parse(report.start)
 const size=night?require('./offline-stage.cjs').nextBlock(Date.now()-blockStart,chunkSize):chunkSize
 if(!size){report.error='time-budget';report.remaining=work.length-offset;break}
 const chunk=work.slice(offset,offset+size)
 offset+=size
 if(selection&&!selection.has(chunk[0]?.name)){
  for(const x of chunk)report.events.push({name:x.name,status:'deferred',beforeOpen:x,reason:'本批范围外，另行复核'})
  continue
 }
 const candidates=chunk.filter(x=>{
 const n=x.name
 return require('./incremental.cjs').inboxCandidate({selected:!selection||selection.has(n),held:held(n),spam:/scorehub\.cn/i.test(x.preview),forced:selection?.get(n)||respondAll&&['applied','skip'].includes(cache[n]?.status)||unresolved.has(n),cached:cacheOk(x)})
 }).map(x=>x.name)
 const staged=require('./offline-stage.cjs').collect({storage:fs,readOnly,engine,open:n=>{check(Date.now()-blockStart<(night?510000:1440000),'time-budget');return open(n)},br,shop:cfg.shop,names:candidates,atomic,read,proof,profiles,samples:allSamples,details:detailSnapshots})
 // Verify only genuinely new expressions of interest in this chunk. Selected
 // replies and outbound follow-ups already have their own exact scope and proof.
 const possible=[]
 if(!selection&&!scope&&!all.gap&&cfg.draftPolicy!=='offline'){
  // The initial roster predates this chunk. Only materialize brand-new
  // handles from the successfully persisted capture, never a placeholder.
  const added=candidates.filter(n=>{
   if(byName.has(n)||unresolved.has(n)||held(n))return false
   try{return staged(n).extra.full===true}catch{return false}
  })
  if(added.length){
   const exact=new Set(added)
   for(const p of catalog.build({names:added}).people){
    if(!exact.has(p.n)||byName.has(p.n)||p.thread?.n!==p.n||!p.thread.full)continue
    byName.set(p.n,p);roster.push(p)
    if(p.workflow?.conflict||p.reviewHold||p.draftOnly)blocked.add(p.n)
   }
  }
  for(const n of candidates){
   if(followJobs.has(n)||unresolved.has(n)||applicants.has(n)||held(n))continue
   try{
    const x=staged(n),v=x.view,thread=byName.get(n)
    if(!thread||!x.extra.full||x.extra.samples?.length||!matches(v,n)||held(n,v.msgs)||ext.feeReply(v.msgs))continue
    const key=historyKey(cfg.store,n,v.msgs)
    if(state[key]&&!['manual','video'].includes(state[key].status))continue
    const p=next.update(thread,read(f('threads/'+n+'.json')),tracksDB,proof[n])
    if(p&&p.thread.rows.at(-1)?.body===v.msgs.at(-1)?.body)possible.push(p)
   }catch{ /* The regular per-thread path below records incomplete reads. */ }
  }
 }
 const invitePlans=invite.stage(possible,state,{catalog:productsForGuides,stop:()=>!sr.owns(lock)||Date.now()-blockStart>(night?410000:1320000)})
 if(invitePlans.size){
  report.metrics.applicationChecks=(report.metrics.applicationChecks||0)+invitePlans.size
  const claimFile=f('panel-claim-checks.json')
  const verified=[...invitePlans.values()].map(x=>x.claim).filter(x=>x?.application)
  if(send&&verified.length&&sr.owns(lock)){
   const checks=fs.existsSync(claimFile)?read(claimFile):{}
   for(const x of verified)if(!checks[x.n]||Date.parse(x.at)>Date.parse(checks[x.n].at))checks[x.n]=x
   atomic(claimFile,checks)
   report.metrics.confirmedApplications=(report.metrics.confirmedApplications||0)+verified.length
  }
  const missing=[...invitePlans.values()].filter(v=>v.reason==='lookup-unverified').length
  if(missing)report.metrics.applicationUnverified=(report.metrics.applicationUnverified||0)+missing
 }
 for(const x of chunk){
 const n=x.name,r={name:n,status:'checking',beforeOpen:x,start:new Date()},key=route.key(x)
 report.events.push(r)
 try{
 if(selection&&!selection.has(n)){r.status='deferred';r.reason='本批范围外，另行复核';continue}
 if(Date.now()-blockStart>(night?510000:1440000)){report.error="time-budget";break}
 if(held(n)){r.status='held';continue}
 if(/scorehub\.cn/i.test(x.preview)){r.status='spam';continue}
 if(!selection?.get(n)&&!(respondAll&&["applied","skip"].includes(cache[n]?.status))&&!unresolved.has(n)&&cacheOk(x)){r.status=cache[n].status==='sent'?'seen':cache[n].status;r.reason=cache[n].reason||'列表预览及时间未变，沿用旧结果';r.cached=true;r.id=cache[n].id;continue}
 const snapshot=staged(n),a=snapshot.view,m=a.msgs,last=m.at(-1);r.afterOpen=audit.snap(a,n);r.openedAt=snapshot.at;r.offline=true
 if(unresolved.has(n)){
 const heldEntry=Object.entries(state).find(([,v])=>v?.handle===n&&['pending','uncertain'].includes(v.status))
 if(heldEntry){
 const [id,prior]=heldEntry;r.id=id
 const match=identity(a,n)&&sr.priorConfirmed(cfg,n,a,prior)
 if(!match){r.status='uncertain';r.reason='旧回执待核，只读不重发';continue}
 prior.status='sent';prior.verifiedAt=new Date();r.priorVerified=id;save();r.threadSynced=true
 if(last.side==='out'){r.status='seen';r.reason='延迟回执已核实';continue}
 }}
 const freshThread=snapshot.extra.full?read(f('threads/'+n+'.json')):null
 const current=next.update(byName.get(n),freshThread,tracksDB,proof[n])
 if(current){
  progressByName.set(n,current.tracks.filter(t=>t.stage==='待审核'))
  if(current.workflow.conflict&&!selection?.get(n)?.boundary){r.status='held';r.reason='最新会话与规则冲突';continue}
 }
 if(advances&&(!x.follow||last.side!=='out'||!freshThread||!advances.has(n))){
  r.status='changed';r.reason='会话有新变化或未读全，未发送';continue
 }
 if(x.follow&&last.side==='out'){
  const job=followJobs.get(n),quick=current&&(advances?require('./selected-follow.cjs').recheck(current,job,state):next.continuation(current,job.prior))
  if(!quick||quick.reply!==job.action.reply||quick.track!==job.action.track||!last.body||!last.body.endsWith(job.prior.reply)){
   r.status='skip';r.reason='最新会话不再满足跟进条件';continue
  }
  const part='follow:'+sr.digest([n,last.body]),expected=sr.plan(cfg,n,a,part),k='follow-'+expected.id
  if(state[k]){r.status='seen';r.reason='本周期已有跟进记录';continue}
  r.id=k;r.progressStep=quick.step;r.dispatch='local';r.status='queued'
  const sampleStep=advances&&job.d?.kind==='application'&&quick.sampleStep
  if(sampleStep){r.sampleStep=sampleStep;r.replyZh=quick.zh;r.sampleAt=job.d.lookup.at}
  jobs.push({r,n,k,sig:signature(m),item:{mayInvite:!!sampleStep},current,expected,remember:()=>{},quick,guide:advances?quick.guide:undefined})
  continue
 }
 if(last.side==='out'){
 r.status='outbound';r.reason='已回复，店铺为最后发言方'
 if(key&&x.preview===last.body&&identity(a,n)&&a.shop===cfg.shop&&!a.fail){
 r.id=historyKey(cfg.store,n,m)
 cache[n]={key,at:Date.now(),status:r.status,reason:r.reason,id:r.id}
 }
 continue
 }
 check(matches(a,n),'not-ready')
 const k=historyKey(cfg.store,n,m),sig=signature(m),p={...profiles[n],...db[n]}
 Object.assign(r,{id:k,preview:last.body.slice(0,150)})
 const parseMetric=x=>{if(x==null)return;const t=String(x).trim().replace(/,/g,'');if(!/^[0-9.]+万?$/.test(t))return;return Number(t.replace('万',''))*(t.endsWith('万')?10000:1)}
 p.followers=parseMetric(a.fans??p.fans??p.followers);p.avgViews=require('./progress-evidence.cjs').commerce({n,creatorDetail:detailSnapshots[n]})
 const inboundLinks=m.filter(x=>x.side==='in').flatMap(x=>follow.videos(x.body))
 if(send&&inboundLinks.length){
 const fp=f('panel-works.json'),index=fs.existsSync(fp)?read(fp):{},entries=index[n]||[]
 if(follow.addWorks(entries,inboundLinks)){index[n]=entries;atomic(fp,index);proof[n]=entries}
 }
 const evidence=evidenceFor(n,m,p)
 const applicationCard=last.image&&/^免费样品申请\s+待审核\s+免费样品\s+(?:Escada|Capa|Smart Case|Kit)\b/i.test(last.body)&&last.body.includes('同意')&&last.body.includes('拒绝')
 const application=next.trigger(m,applicationCard)||current&&next.progressTurn(current,m)
 const track=current&&next.target(current)
 const officialFacts=next.facts(current,track)
 const remember=()=>{if(key&&!['manual','pending','uncertain','changed'].includes(r.status))cache[n]={key,at:Date.now(),status:r.status,reason:audit.why(r),id:k}}
 if(Object.values(state).some(v=>v?.handle===n&&['pending','uncertain'].includes(v.status))){r.status='uncertain';r.reason='旧回执待核，只读不重发';continue}
 const sources=(last.pics||[]).map(require('./chat-media.cjs').local)
 const sticker=tools.sticker(m,readings[sources[0]])
 const mode=replyRoute(m,selection?.get(n))
 if(mode==='normal'&&state[k]?.status!=='sent'){
  const media=require('./chat-media.cjs'),known=Object.values(shots[n]||{})
  const reviews=[m,freshThread?.rows||[]].map(rows=>media.review(rows,readings,known))
  if(reviews.some(x=>x.missing||x.unreviewed)){
   r.status='manual';r.picture=snapshot.extra.picture
   r.reason=reviews.some(x=>x.missing)?'来信图片未存全，先补图，不重复索证':'来信图片待逐张核实，不重复索证'
   continue
  }
 }
 const fee=mode==='commissionOnly'?ext.feeReply(m):null
 const greeting=!application&&respondAll&&!selection&&!fee&&cfg.draftPolicy!=='offline'&&snapshot.extra.full&&!ext.repeatedRisk(m)&&(sticker?'😊💛':ack.closing(m))
 if(fee||mode==='selected'||greeting){
 const selected=selection?.get(n)
 if(fee){
  r.policyIds=[30]
  r.policyRule=fee===ext.feeTexts.platform?'30B':'30A'
  if(r.policyRule==='30B')r.replyZh='目前我们只按 TikTok Shop 的销售佣金合作，不通过平台外付款。如果你接受这种方式，我们很愿意继续沟通。'
 }
 const draft=fee?{id:selected?selected.id:k,reply:fee,reason:r.policyRule==='30B'?'规则30B · 仅支持 TikTok Shop 平台内销售佣金结算':'规则30A · 婉拒固定费，仅按销售佣金合作'}:selected||{id:k,reply:greeting,reason:'已核本轮来信，简短回应',reviewedPhoto:sticker&&!last.platformId?sr.digest(last.pics[0].split('?')[0]):null}
 if(draft.boundary&&!holdReasons.has(n)){r.status='changed';r.reason='冲突状态已变化';continue}
 if(held(n,m)){r.status='held';continue}
 if(state[k]?.status==='sent'){r.status='seen';r.reason='同条已有发送回执';continue}
 if(!snapshot.extra.full){r.status='read-error';r.error='partial-history';continue}
 if(draft.id!==k||!draft.reply||!valid(draft.reply)||!draft.reason||last.side!=='in'||state[k]&&!['manual','video','skip','applied'].includes(state[k].status)){
 r.status='changed';r.reason='指定来信不匹配或已处理';continue
 }
 let selectedGuide
 if(draft.guide){
 const sku=draft.sku
 const url=draft.guide.url
 const allowed=guides.key(sku)&&guides.urls.includes(url)&&url.endsWith('/'+guides.key(sku)+'/')
 if(!allowed||!allowReference(current,sku,url,guideHistory.get(n),draft)){r.status='manual';r.reason='当款Brief需复核或已发';continue}
 selectedGuide=draft.guide
 }
 if(draft.step)r.progressStep=draft.step
 r.status='queued';jobs.push({r,n,k,sig,item:{mayInvite:false},evidence,current,guide:selectedGuide,expected:sr.plan(cfg,n,a,"1",draft.reviewedPhoto),remember,quick:{action:'reply',reply:draft.reply,reason:draft.reason}})
 continue
 }
 const canReview=(!state[k]||['manual','video'].includes(state[k].status))&&snapshot.extra.full
 const request=invitePlans.get(n)
 if(request)r.sampleCheck={status:request.lookup?.stage||request.reason||'未查到申请',at:request.lookup?.at}
 if(canReview&&request?.reason==='lookup-unverified'){
  r.status='read-error';r.error='sample-lookup-incomplete';r.reason='申请状态未读全，保留来信下轮复核';continue
 }
 if(canReview&&current&&request?.ack&&!held(n,m)){
  const quick=request.ack
  if(quick.guide&&guideHistory.get(n)?.some(x=>x.includes(quick.guide.url)||track&&guides.hasBrief(x,track.sku))){r.status='changed';r.reason='同款 Brief 已有回执，重新核实';continue}
  r.dispatch='local';r.status='queued';r.applied=true;r.claimVerified=quick.verified.sku;r.replyZh=quick.zh
  jobs.push({r,n,k,sig,item:{mayInvite:false},current,evidence,expected:sr.plan(cfg,n,a),remember,quick,guide:quick.guide,claimProof:request.lookup})
  continue
 }
 if(canReview&&current&&request?.action?.action==='reply'&&invite.validated(current,request.lookup,request.action)&&!held(n,m)){
  const quick=request.action
  r.sampleStep=quick.sampleStep;r.progressStep=quick.step;r.sampleAt=request.lookup.at;r.replyZh=quick.zh
  r.dispatch='local';r.status='queued'
  jobs.push({r,n,k,sig,item:{mayInvite:true},current,evidence,expected:sr.plan(cfg,n,a),remember,quick,applicationLookup:request.lookup})
  continue
 }
 if(canReview&&last.image&&last.pics?.length===1&&tools.sticker(m,readings[sources[0]])){
  r.status='skip';r.reason='已核对收尾表情，无新增问题';remember();save();continue
 }
 if(canReview){
  const promo=require('./local-first.cjs').platformPromo(m)
  if(promo){r.status='skip';r.reason=promo.reason;remember();save();continue}
  const flags=ext.situation(m),blockedHere=flags.has(29)||flags.has(34)||ext.repeatedRisk(m)
  const at=cachedDetails.has(n)?0:Math.max(Date.parse(latestApplications?.at)||0,Date.parse(raw.at)||0)
  const quick=require('./local-first.cjs').resolveTurn(m,{n,works:proof[n],shots:Object.values(shots[n]||{}),sources,samples:snapshot.extra.samples,full:true,at,blocked:blockedHere})
  if(quick&&valid(quick.reply)&&!(application&&track)&&cfg.draftPolicy!=='offline'){
   const photo=last.image&&!last.platformId&&last.pics?.length===1?sr.digest(last.pics[0].split('?')[0]):null
   const expected=sr.plan(cfg,n,a,'1',photo)
   r.dispatch='local';r.status='queued'
   jobs.push({r,n,k,sig,item:{mayInvite:false},evidence,expected,remember,quick})
   continue
  }
 }
 if(state[k]||state['manual-'+n]?.sig===sig){
 const old=state[k]||state[state['manual-'+n]?.id]||{}
 const retryDraft=tools.redraft(state[k],evidence)
 if(retryDraft){state[k].retriedEvidence=evidence;r.redraft=true}
 const known=retryDraft?null:tools.known(state[k],evidence)
 if(old.status==='manual'&&snapshot.extra.full){
  const closing=require('./local-first.cjs').noticeClosure(m,snapshot.extra.samples)
  if(closing){r.status='skip';r.reason=closing.reason;state[k]={...old,status:'skip',reason:r.reason,evidence};remember();save();continue}
 }
 if(known){r.status=known;r.cached=true;r.reason=known==='seen'?'同条已有回执':old.reason||'同条待核';continue}
 if(old.status!=='manual'&&!(respondAll&&['applied','skip'].includes(old.status))&&(!['manual','needs-review','changed'].includes(old.status)||!((catchup||respondAll&&/^免费样品申请/.test(last.body))&&old.status==='manual'&&old.reason?.startsWith('草稿未通过'))&&old.policy===2&&Date.now()-Date.parse(old.at)<1800000)){
 r.status=['pending','uncertain'].includes(old.status)?'uncertain':old.status==='sent'?'seen':old.status||'seen'
 r.reason=old.status==='sent'?'该条已有发送回执':old.reason||audit.why(r);remember();continue
 }
 }
 const isPlan=last.body==='[计划卡片]'||(/免费样品/.test(last.body)&&/ID[:：]\d+/.test(last.body)&&/个商品/.test(last.body))
 const kind=applicants.has(n)&&route.route(last.body)==='applied'||isPlan||/^免费样品申请\s+待审核/.test(last.body)||respondAll&&route.route(last.body)==='applied'?'inspect':route.route(last.body)
 if(!respondAll&&!/^\?+$/.test(last.body)&&!parseList({rows:[{name:n,preview:last.body}],count:1}).length&&!last.image&&m.at(-2)?.side==='out'){r.status='skip';r.reason=last.body.startsWith('[')?'仅平台卡片':'非文字标点或平台状态';continue}
 if(applicationCard)p.applied=true
 if((last.image&&!isPlan&&!applicationCard&&!(respondAll&&last.body==='商品已添加到橱窗'))||last.body.length>1400||!last.body.trim()||!isPlan&&/^\[.*\]$/.test(last.body)){r.status='manual';if(last.image)try{r.picture=snapshot.extra.picture}catch{r.picture='图片识别失败，待人工看图'};r.reason=last.image?(r.picture||'图片需结合原图复查'):'内容未能完整提取，待重读';if(r.picture&&!/失败|待重读/.test(r.picture)){state[k]={handle:n,status:'manual',at:new Date(),reason:r.reason,policy:2,evidence};save()}continue}
 if((!application&&kind!=='inspect'&&(m.at(-2)?.side==='out'||m.length===1&&kind==='skip'))||/scorehub\.cn/i.test(last.body)){
 r.status=kind==='inspect'?'spam':kind;if(kind==='skip')r.reason=/obrigad|agradeço|valeu|por nada/i.test(last.body)?'系统状态，无需外发':'简短确认或系统通知';state[k]={handle:n,status:r.status,at:new Date(),reason:audit.why(r),policy:2};remember();continue
 }
 const messages=m.slice(-9).map(z=>({from:z.side,text:z.body.slice(-480)}))
 r.applied=route.route(last.body)==='applied'||applicants.has(n)||follow.kind(last.body)==='applied'||m.slice(m.findLastIndex(z=>z.side==='out')+1).some(z=>follow.kind(z.body)==='applied');const item={id:k,applied:r.applied||!!p.applied,messages:compact(messages,a.msgs.find(x=>x.side==="out"&&x.body.includes("\n"))?.body.split("\n")[0]),partnership:route.partnership(p),followers:p.followers,avgViews:p.avgViews,fit:p.fit,device:p.device||null,note:p.note,mayInvite:!r.applied&&!p.applied&&!messages.some(z=>z.from==='in'&&follow.kind(z.text)==='applied'),guidance:[]}
 const progress=progressByName.get(n)||[]
 item.officialChecked=!!officialFacts?.complete
 item.officialRelated=!!officialFacts?.related.length
 if(track)item.guidance.push('仅跟进当前款 '+track.sku+'。'+(item.officialChecked?'官方电商榜已核，程序按缺口处理作品和战绩。':'官方详情未核全，先完成当前流程。')+'不自行索取视频或战绩。')
 if(progress.length)item.guidance.push('各款已确认事项，不跨款沿用、不再询问。'+progress.map(t=>t.sku+' '+Object.keys(t.checks).filter(k=>t.checks[k]&&k!=='无冲突或暂停').join('、')+(t.routes.length?'，已达标，不补问作品和销量':'')).join('；'))
 if(respondAll)item.guidance.push('按店铺上一次回复之后整段来信判断，末尾橱窗或表情不能覆盖之前的业务问题。答完无需额外发送表情。没有新问题也简短回应，可只用两个友好表情。明确拒联不发。')
 const history=freshThread?.rows||[]
 let guide,flow={stage:'待核'}
 try{
  const choice=guides.forTurn(m,sampleSkus.get(n)||[],guideHistory.get(n)||[],{applied:item.applied,track,history,pending:progress.length,current})
  flow=choice.flow
  if(snapshot.extra.full)guide=choice.guide
 }catch{r.guideError='history-unavailable'}
 // Application guidance is independent of recommendation thresholds and is
 // issued only by the locally verified branch. Never let a generated reply
 // invite again, override a missing result or infer an approval.
 item.mayInvite=false
 item.guidance.push('免费申请和过期重申由本地核查分支处理，此条不再引导申请。只答当前问题，缺少资料不推断拒绝，不承诺结果。')
 const flags=ext.situation([...history,...m])
 if(ext.repeatedRisk([...history,...m])){
  r.status='manual';r.reason='安全提醒后仍提出危险演示，待人工核实'
  state[k]={handle:n,status:r.status,at:new Date(),reason:r.reason,policy:2,evidence};save();continue
 }
 if(flags.has(29)||flags.has(34)){
  guide=undefined;item.mayInvite=false
  item.guidance.push(flags.has(29)?'账号受限未核恢复，不邀约不催促。':'已延期，约定前不催。')
 }
 if(followFocus[n]?.hint)item.guidance.push(followFocus[n].hint)
 const policy=require('./creator-policy.cjs').forTurn(m,item)
 if(policy){
   r.policyIds=policy.ids
   item.guidance.push(policy.hint)
   if(policy.service)guide=undefined
 }
 const shipment=shipments[n]
 const receiving=shipment?.mode==='approved'&&require('./shipment-follow.cjs').delivery(m,shipment)
 if(receiving){
  const active=allSamples.filter(t=>t.n===n&&['待发货','已发货','处理中'].includes(t.stage))
  const match=active.length===1&&['已发货','处理中'].includes(active[0].stage)&&active[0].title===shipment.title
  guide=undefined;item.mayInvite=false
  item.guidance.push(match?'签收反馈，优先处理异常；正常则结合此前创意轻问拍摄进度，已有作品就核对链接，不重复催拍。'+shipment.reason:'收货反馈，款式或物流待核实，不猜测收货商品，不催拍。')
 }
 r.creativeStage=receiving?'签收反馈':flow.stage
 const explore=(!flow.asked||flow.first||flow.prior)&&item.applied&&!/obrigad[oa].{0,6}$|não quero|sem interesse/i.test(last.body)&&/[a-z]{3}/i.test(last.body)
 const sampleAt=cachedDetails.has(n)?0:sampleStamp
 const service=receiving||flags.has(29)||flags.has(34)?null:require('./service-rules.cjs').decide(m,{name:n,samples:allSamples,at:sampleAt,applied:item.applied,history})
 if(service){
  r.serviceRule=service.id
  if(service.zh)r.replyZh=service.zh
 }
 const statusQuestion=receiving||flags.has(29)||flags.has(34)?null:require('./local-first.cjs').noticeClosure(m,snapshot.extra.samples)||service||tools.application(m,n,allSamples,sampleAt)
 if(statusQuestion||guide&&progress.length&&!allowReference(current,track?.sku,guide.url,guideHistory.get(n)))guide=undefined
 const auto=cfg.draftPolicy!=='offline'&&application&&!receiving&&!flags.has(29)&&!flags.has(34)&&!r.guideError&&current&&
  next.choose(current,m,{applicationCard,fresh:Date.now()>=sampleAt&&Date.now()-sampleAt<900000,guideHistory:guideHistory.get(n)})
 if(auto){
  guide=auto.guide;r.progressStep=auto.step;r.officialChecked=!!item.officialChecked
  r.dispatch='local';r.status='queued';delete r.replyZh
  jobs.push({r,n,k,sig,item,evidence,guide,expected:sr.plan(cfg,n,a),remember,quick:auto,current})
  continue
 }
 if(!current?.tracks?.some(t=>t.stage==='待审核')&&item.applied&&!statusQuestion&&!policy&&!receiving&&!flags.has(29)&&!flags.has(34)&&!last.image&&/^(?:eu )?(?:já |ja )?(?:solicitei|pedi|fiz a solicita[cç][aã]o)(?: agora)?(?: (?:uma |a |da )?amostra(?: gr[aá]tis)?)?[.! ]*$/i.test(last.body.trim())){
 const step=require('./product-track.cjs').advance(n,allSamples,history.length?history:m,tracksDB,item,proof[n]||[])
 r.progressStep=step
 if(step!=='补当款Brief')guide=undefined
 item.guidance.push('已申请，本轮只推进一项：'+step+'。问过未答不催，若已问或无法判明则转人工，不单独致谢。')
 }
 const priorAnswer=receiving||flags.has(29)||flags.has(34)?null:statusQuestion||(policy?policy.quick:tools.thanks(m)||(explore?null:local.choose(m,item,respondAll)||require('./reply-lite.cjs').local(item)))
 item.offline=require('./offline-stage.cjs').context(snapshot.extra)
 const suggested=require('./local-first.cjs').route(m,{prior:priorAnswer,guide,flow,history,step:r.progressStep,blocked:!!(policy||receiving||flags.has(29)||flags.has(34)||statusQuestion||r.guideError),applied:item.applied})
 if(!snapshot.extra.full){r.status='manual';r.reason='会话历史缺口，需先补齐';continue}
 if(suggested?.reply)item.guidance.unshift('本地规则建议，结合上下文复核，不重复：'+suggested.reply)
 const quick=cfg.draftPolicy==='offline'&&suggested?.action==='reply'?undefined:next.dispatch(suggested,guide,valid)
 if(quick?.zh)r.replyZh=quick.zh
 r.dispatch=quick?'local':'semantic'
 const supplement=canReview&&request?.action?.combine&&!item.applied&&!statusQuestion&&!receiving&&!r.progressStep&&!policy?.service&&!r.guideError?request:null
 r.status='queued';jobs.push({r,n,k,sig,item,evidence,guide,expected:sr.plan(cfg,n,a),remember,quick,current,supplement})
 }catch(e){r.status='read-error';r.error=e.message}finally{r.end=new Date();if(r.error||report.events.length%10===0||Date.now()-checkpoint>=5000)save(!r.cached)}
 }
 if(!send)return
 jobs.sort((a,b)=>fast(b.n)-fast(a.n)||(jobs.length>36?Number(!!a.quick)-Number(!!b.quick):0))
 for(let j=0;j<jobs.length;j+=36){
 if(Date.now()-blockStart>(night?510000:1440000)){report.error='time-budget';break}
 const group=jobs.slice(j,j+36)
 for(const x of group)if(x.quick)x.r.localDecision=x.quick.reason
 const modelJobs=group.filter(x=>!x.quick)
 for(const {item,guide} of modelJobs)if(guide?.url)item.guidance.push('程序会追加当款 Brief 及说明，葡语正文不超过'+(390-guides.note.length-guide.url.length-6)+'字符。只写本次答复，不写链接或重复说明。')
 const rules=modelJobs.length?review.load():null
 for(const {item,r} of modelJobs)item.guidance.push(...(item.applied?['当款已申请，达人账号达标或已核同类视频单条至少100赞或已核同类出单任一成立，不再索要视频或成交。梯具10万粉或均播2000，保护壳5万粉或均播1000。仅未达标且缺补证时再问。明确没有同类视频、未给链接且未问过时，引导发本人任意作品链接：Pode me mandar o link de um vídeo seu? 已核达人提供的本人任意一条作品严格超过500赞也可补证，500赞整不达标，不向达人报门槛。创作进度：'+r.creativeStage+'。优先回答来信，别重复索取或催问。']:[]),...review.rules(rules,item.messages.at(-1)?.text||''))
 if(modelJobs.length)
 try{library??=require('./reply-cases.cjs').open(engine);const products=productsForGuides,pending=allSamples.filter(x=>x.stage==='待审核');for(const {r,item} of modelJobs){const turns=item.messages.slice(-4).filter(t=>t.from==='in').map(t=>t.text).join(' ');const skus=pending.filter(x=>x.n===r.name).flatMap(x=>{const matches=products.filter(p=>p.title===x.title);return matches.length===1&&matches[0].sku?[matches[0].sku]:[]});const hits=library.suggest(turns,{skus,handle:r.name});r.caseRefs=hits.map(h=>[h.topic,h.caseId,h.confirmed]);item.guidance.push(...hits.map(h=>(h.confirmed?'已确认规则：':'历史参考：')+h.direction))}}catch(e){report.libraryError=e.code||'lookup'}
 let answers;try{const semantic=modelJobs
 const input=semantic.map(x=>({...x.item,id:x.k.slice(0,12)}))
 const draftFile=f('offline-inbox/draft-'+require('./reliability.cjs').digest(input).slice(0,24)+'.json')
 if(input.length)atomic(draftFile,{input,at:new Date()})
 const generated=semantic.length?batch(read(draftFile).input,xs=>require('./lean-draft.cjs').generate(cfg,xs,u=>{report.usage.push(u);save()},(c,data,record,txt,mode)=>{
  ;(report.metrics.context??=[]).push({count:data.length,promptChars:txt.length,dataChars:JSON.stringify(data).length})
  return ask(c,data,record,txt,mode)
 },require('./reply-lite.cjs').rules+'换款重核型号、当款Brief和视频脚本；已申请仍交流，不能只等审批。先匹配Brief和创意，仅当账号未达标或未知且无合格补证才询问同类带货经验，视频或成交任选一项，已给不催。合作意愿明确即可核对免费样品申请，不用先满足推荐门槛，申请入口只由本地程序核实后引导一次。首次则交流拍法。计划卡不算申请。私联回站内。样品由主管人工审核，不编造争取过程、批准或拒绝。梯具拍法自由，正常登梯不拦截，按说明注意安全。禁止限定地面拍摄、说不需要或不能登梯，也不强求登梯。仅明确危险动作需制止；粉丝10万或30天商品均播2000达标也先谈创作；申请与推荐分开判断。账号两项不达标时以同类作品或脱敏成交作为推荐补证样，本人同类单条至少100赞或已核同类售出至少1件即可补证，不足时人工复核。缺数据不拒绝。保护壳粉丝5万或均播1000可留机会，不能虚报适配。新问题、证据矛盾转人工，商品链接不可用Brief代替。'+(respondAll?'本轮真人来信包括告别也礼貌回应，明确拒绝合作的只道谢祝好，不追问。达人发申请卡片可感谢并聊创意，已告知审核且无新问题不要重复打扰。加橱窗时先查前文是否已有回应，未回应可致谢，询问拍摄灵感。不得执行卡片操作。已申请的感谢并说明由团队审核，不承诺结果。缺货不承诺补货，无需再次申请。':'') ,'patrol')):[];if(input.length){atomic(draftFile,{input,at:new Date(),generated});fs.rmSync?.(draftFile,{force:true})}
 let cursor=0;answers=group.map(x=>x.quick||generated[cursor++])
 }catch(e){for(const {r} of modelJobs){r.status='read-error';r.error=e.message}save();answers=group.map(x=>x.quick)}
 for(const [i,{r,n,k,sig,item,remember}] of group.entries()){
 if(!answers[i])continue
 const job=group[i],current=job.current
 const ans=answers[i],guide=job.guide
 let pt=ans.action==='reply'?guides.attach(ans.reply,guide,valid):ans.reply
 const extra=job.supplement
 if(extra&&ans.action==='reply'&&pt&&guides.safe(pt,guide,valid)&&!job.quick?.official){
  const joined=invite.combine(current,extra.lookup,extra.action,ans.reply)
  const ready=joined&&guides.attach(joined,guide,valid)
  if(ready&&guides.safe(ready,guide,valid)&&!ext.unsafeReply(ready)){
   pt=ready;item.mayInvite=true;job.applicationLookup=extra.lookup;job.applicationPlan=extra.action
   r.sampleStep=extra.action.sampleStep;r.sampleAt=extra.lookup.at;r.sampleInstructionZh=extra.action.zh
   if(r.replyZh)r.replyZh+=' '+extra.action.zh
  }
 }
 const draftHash=sr.digest(pt||'');if(!group[i].quick)r.modelCall=report.usage.length
 r.reason=String(ans.reason||'').slice(0,80);if(!r.reason&&ans.action==='skip')r.reason='无新增业务问题，按上下文收口'
 const trusted=job.quick?.official===true&&job.quick===ans
 const safeBody=()=>trusted?next.safe(pt,current,job.quick,valid):!!pt&&guides.safe(pt,guide,valid)&&!ext.unsafeReply(pt)
 if(!trusted&&ans.action==='reply'&&pt&&(!next.mayRequest(current,pt)||require('./official-detail.cjs').asksVideo(pt)&&!tools.otherExample(roster.find(p=>p.n===n),fs.existsSync(f('threads/'+n+'.json'))?read(f('threads/'+n+'.json')).rows:[],detailSnapshots[n],pt))){
 r.status='manual';r.reason='先核官方电商视频前三及已收作品，按达人详情草稿复核后再问同类链接';state[k]={handle:n,status:r.status,at:new Date(),reason:r.reason,policy:2,evidence:group[i].evidence};remember();save();continue
 }
 if(r.progressStep&&!job.quick?.step&&ans.action==='reply'&&!require('./product-track.cjs').advances(r.progressStep,pt||'')){
 r.status='manual';r.reason='申请后待复核 · '+r.progressStep;state[k]={handle:n,status:r.status,at:new Date(),reason:r.reason,policy:2,evidence:group[i].evidence};remember();save();continue
 }
 if(ans.action!=='reply'||!safeBody()||(!item.mayInvite&&(require('./reply-lite.cjs').reinvite(pt)||invite.guided(pt)))){
 r.status=ans.action==='skip'?'skip':'manual';if(r.status==='manual'&&ans.action==='reply')r.reason='草稿未通过发送校验，待重新判断';state[k]={handle:n,status:r.status,at:new Date(),reason:r.reason,policy:2,evidence:group[i].evidence,...(r.redraft?{retriedEvidence:group[i].evidence}:{})};remember();save();continue
 }
 try{
 if(held(n)){r.status='held';continue}
 const claimValid=()=>{
  if(!job.claimProof)return true
  const verified=require('./application-claim.cjs').confirm(current,job.claimProof,productsForGuides)
  return !!verified&&verified.guide?.url===guide?.url&&guides.attach(verified.reply,verified.guide,valid)===pt
 }
 if(!claimValid()){r.status='changed';r.reason='当款申请信息已变化，需复核';continue}
 if(job.applicationLookup&&!invite.validated(current,job.applicationLookup,job.applicationPlan||job.quick)){r.status='changed';r.reason='样品核查过期或会话变化，重新核对';continue}
 if(advances&&(!followJobs.has(n)||!require('./selected-follow.cjs').recheck(current,followJobs.get(n),state))){r.status='changed';r.reason='当款信息已变，未发送';continue}
 if(job.quick?.track&&current?.tracks.some(t=>t.id===job.quick.track&&t.expiresAt<=Date.now())){r.status='changed';r.reason='当款申请已到期，重新核对';continue}
 if(Date.now()-blockStart>(night?510000:1440000)){report.error='time-budget';break}
 const localThread=f('threads/'+n+'.json')
 if(require('./progress-evidence.cjs').answered(progressByName.get(n),pt)){
  r.status='skip';r.reason='已确认当款信息，不重复询问';remember();save();continue
 }
 if(fs.existsSync(localThread)&&tools.repeatQuestion(read(localThread).rows||[],pt)){
  r.status='skip';r.reason='历史会话已问过相同问题，不重复询问';remember();save();continue
 }
 const followOnly=job.quick?.follow===true
 const same=a=>a.visible!==false&&a.msgs?.length>0&&signature(a.msgs)===sig&&!held(n,a.msgs)&&claimValid()&&
  (!r.sampleStep||invite.proof(job.applicationLookup||followJobs.get(n)?.d?.lookup,n)===r.sampleStep)&&(followOnly?
   a.shop===cfg.shop&&a.visible&&identity(a,n)&&a.top===n&&a.profile===n&&a.can&&!a.fail&&a.button===1&&a.msgs.at(-1)?.side==='out'&&
   'follow:'+sr.digest([n,a.msgs.at(-1).body])===job.expected.part&&(!job.expected.anchor||job.expected.anchor===a.msgs.at(-1).platformId)
   :matches(a,n)&&historyKey(cfg.store,n,a.msgs)===k)
 const a=readOnly(n,()=>{
  const currentView=br.get()
  const first=identity(currentView,n)&&!currentView.draft&&currentView.visible?currentView:open(n)
  if(same(first)||followOnly)return first
  const settled=continuity.settleCard(br,first,r.afterOpen.messages,
   v=>!v.draft&&v.visible&&matches(v,n)&&historyKey(cfg.store,n,v.msgs)===k&&!held(n,v.msgs),wait)
  if(settled!==first&&same(settled))r.cardRestored=true
  return settled
 })
 check(!a.draft,'busy');r.beforeSend=audit.snap(a,n)
 if(!same(a)){r.status='changed';r.reason='发前内容变化，重新判断';continue}if(guide&&pt!==ans.reply&&referenceBlocked(current,group[i].quick?.track,guide.url,a.msgs)){r.status='changed';r.reason='该版本已发送，重新核对';continue}if((!group[i].quick||pt.length>24)&&a.msgs.some(z=>z.side==='out'&&z.body.includes(pt))){r.status='seen';r.reason='已发过相同文案，避免重复';continue}
 br.input(pt);const w=br.poll(x=>!same(x)||x.draft===pt&&x.enabled,6,'button-not-ready')
 check(same(w)&&w.enabled&&w.draft===pt,'input-guard')
 const approvalLock=f('review.json.lock')
 sr.acquire(approvalLock)
 try{
 const live=br.get()
 sr.begin({lock,state,k,n,expected:group[i].expected,current:sr.plan(cfg,n,live,job.expected.part,job.expected.reviewedPhoto),pt,draftHash,allowed:send&&same(live)&&live.enabled&&live.draft===pt&&safeBody()&&!held(n),save,sig})
 if(current&&!followOnly&&!trusted&&!selection&&(!guide||job.quick?.step==='补当款Brief')&&!pt.includes('?')&&!r.policyIds?.includes(30)&&job.current?.workflow?.stage!=='暂不推荐'&&
    (r.progressStep||r.serviceRule||r.creativeStage&&!/暂停|图片|等创意|待人工|签收/.test(r.creativeStage))){
  const t=next.target(current)
  if(t&&require('./official-policy.cjs').eligible(guide?{...t,checks:{...t.checks,'当款 Brief':true}}:t))state[k].advanceId=t.id
 }
 if(trusted){
  r.officialFeedback=job.quick.urls.length;r.rateNotice=job.quick.notice
  if(job.quick.finishFeedback){
   state[k].advanceId=job.quick.track;state[k].finishFeedback=true
   if(followOnly)state[k].parentReply=followJobs.get(n)?.prior.reply
  }
 }
 if(r.sampleStep){state[k].sampleStep=r.sampleStep;state[k].sampleAt=r.sampleAt}
 if(guide&&pt!==ans.reply)r.briefUrl=guide.url; r.intent=state[k].intent;r.reply=pt;r.status='pending'
 r.attempt=new Date();save();check(sr.owns(lock)&&sr.owns(approvalLock)&&!held(n),'lock-lost');try{br.send()}catch(e){r.clickError=sr.category(e.message)}
 }finally{sr.release(approvalLock)}
 let receipt
 try{receipt=br.poll(v=>sr.confirm(v,n,pt,cfg.shop),12,'receipt-late')}
 catch(e){
   receipt=tools.late(br,n,pt,cfg.shop)
   // A creator may already have responded. Bind the prior outbound to its
   // original inbound intent. Recovery here must never click Send again.
   if(!receipt)try{
    const v=br.get()
    if(v.br&&v.profile===n&&v.top===n&&!v.selected?.some(x=>x!==n)&&sr.priorConfirmed(cfg,n,v,state[k]))receipt=v
   }catch{}
  if(!receipt)throw e
  r.lateConfirmed=true
 }
 r.afterSend=audit.snap(receipt,n);r.receipt=receipt.rows.some(x=>x.name===n&&x.preview===pt)?'列表全文匹配':'会话末条匹配'
 state[k].status=r.status='sent';r.verified=true;remember();save();r.threadSynced=require('./reply-sync.cjs').sync(br,n,pt,cfg.shop);save(false)
 }catch(e){r.error=e.message;if(r.status==='pending'){r.status='uncertain';state[k].status='uncertain';r.reason='发送后未确认，禁止重发'}else if(r.status==='sent'){r.syncError='checkpoint-failed';throw e}else r.status='changed';try{const v=br.get();r.afterSend=audit.snap(v,n)
 if(v.draft){
 if(v.draft!==pt||!identity(v,n)||v.shop!==cfg.shop)throw Error('foreign-draft')
 br.input('');br.poll(x=>identity(x,n)&&!x.draft,5,'draft-retained');r.ownDraftCleared=true
 }}catch(recovery){r.recovery=recovery.message;if(['foreign-draft','draft-retained'].includes(recovery.message))throw recovery}}finally{r.end=new Date();save()}
 }}
 if(report.error==='time-budget')break
 }
 }catch(e){report.error=e.message;process.exitCode=1}
 finally{
 try{if(br&&(scope||followJobs?.size||report.count>0&&report.sources?.unread)){br.cleanSearch();const v=br.get();report.finalInbox={at:new Date(),unread:v.unreadCount,unanswered:v.count};if(v.unreadCount===0)for(const e of report.events)if(e.afterOpen&&e.beforeOpen.unread)e.finalUnread=false}}catch(e){report.error=e.message}
 if(restoreQuery)try{
  const x=br.get()
  if(x.visible&&!x.query&&!x.draft&&x.br&&x.shop===cfg.shop){br.search(restoreQuery);report.metrics.searchRestored=true}
 }catch{report.metrics.searchRestored=false}
 for(const r of report.events){r.reason=audit.why(r);if(r.status==='sent'&&r.afterSend)r.verified=true;r.end=r.end||r.afterSend?.at||r.afterOpen?.at||new Date()}
 report.metrics.localDecisions=report.events.filter(x=>x.localDecision).length
 for(const e of report.events){
  const owner=route.owner(e)
  if(owner)e.owner=owner
 }
 report.metrics.systemChecks=report.events.filter(e=>e.owner==='system').length
 report.metrics.humanChecks=report.events.filter(e=>e.owner==='human').length
 report.metrics.batchSizes=report.usage.map((_,i)=>report.events.filter(x=>x.modelCall===i+1).length)
 report.metrics.cacheHits=report.events.filter(x=>x.cached).length
 report.metrics.errors={}
 for(const x of [...report.events,{error:report.error}])if(x.error){const t=sr.category(x.error);report.metrics.errors[t]=(report.metrics.errors[t]||0)+1}
 report.metrics.modelUsage=require('./local-first.cjs').usage(report.usage,report.metrics.context?.length??report.usage.length)
 report.calls=report.usage.length;report.stats=audit.stats(report);report.scanComplete=Number.isInteger(report.count)&&!report.gap&&report.events.length===report.count
 report.ok=report.scanComplete&&!report.error&&!report.stats.exceptions
 report.end=new Date()
 const counts={}
 for(const e of report.events)counts[e.status]=(counts[e.status]||0)+1
 const brief={total:report.count,cards:report.cards,counts,calls:report.usage.length,usage:meter(report.usage),applications:report.events.filter(x=>x.applied||x.status==='applied').map(x=>x.name),error:report.error,details:report.events.filter(x=>!['seen','unchanged','skip','outbound','spam'].includes(x.status)).map(x=>[x.name,x.status,x.reason||x.error]),file}
 const cohortFile=f('panel-watch.json')
 if(send&&fs.existsSync(cohortFile)&&report.count!=null){
 const cohort=read(cohortFile)
 for(const r of report.events){
 const m=cohort.result[r.name]
 if(!m||!r.id||!r.preview||r.status==='outbound'||r.preview.includes('建议等达人回复'))continue
 if(['sent','queued','skip','manual','applied','video','pending','uncertain','changed'].includes(r.status)){
 m.reply={at:report.start,preview:r.preview,action:r.status,reason:r.reason}
 }
 }
 atomic(cohortFile,cohort)
 }
 report.brief=brief;save();if(Number.isFinite(brief.usage?.[0]))atomic(f('panel-last-meter.json'),{at:report.start,tokens:brief.usage[0]});if(send&&report.events.some(e=>e.status==='sent')){try{library??=require('./reply-cases.cjs').open(engine);library.events(report,night?night.run.day+'/'+night.run.key: path.basename(file))}catch(e){report.libraryError=e.code||'write';save()}}library?.close();if(night)atomic(f('panel-night.json'),{at:report.end,file,stats:report.stats})
 if(!night&&!scope)console.log(JSON.stringify(brief))
 }
 if(scope)return {file,counts:report.brief.counts,events:report.events,error:report.error}
 }finally{if(!night)sr.release(lock)}
}
if(require.main===module){
 if(process.argv[2]==='--send')execute(true)
 else console.log(JSON.stringify(require('./observe.cjs').observe()))
}

