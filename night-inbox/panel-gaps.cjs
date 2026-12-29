'use strict'
const fs=require('node:fs'),path=require('node:path')
const {engine,read,browser,atomic}=require('./inbox.cjs')
const {file}=require('./panel-sync.cjs'),{build}=require('./panel-data.cjs'),{sync}=require('./panel-thread.cjs')
function needsRead(p,retry,empty,now=Date.now()){
 if(!retry&&!p.inboxPreview&&!p.thread?.rows?.length&&p.communication!=='待回复'&&empty?.reason==='no-visible-history'&&now>=Date.parse(empty.at)&&now-Date.parse(empty.at)<21600000)return false
 return require('./incremental.cjs').chat(p,retry)
}
function targets(people){
 const folder=path.join(engine,'reply-sync-retry'),retry=new Set(fs.existsSync(folder)?fs.readdirSync(folder):[])
 const empty=require('./panel-data.cjs').data('empty-history',{})
 const rank=p=>p.inboxPreview?3:retry.has(p.n+'.json')?2:p.draftReview?1:0
 return people.filter(p=>needsRead(p,retry.has(p.n+'.json'),empty[p.n])).sort((a,b)=>rank(b)-rank(a))
}
async function attachments(urls,media=require('./chat-media.cjs')){
 const queue=[...new Set(urls)].filter(u=>media.local(u)===u)
 let missing=0
 async function worker(){
  while(queue.length){
   const u=queue.shift()
   if(!await media.save(u)&&!await media.save(u))missing++
  }
 }
 await Promise.all([worker(),worker(),worker()])
 return {missing}
}
function run(batch,progress,recover=false,directFirst=new Set()){
 const view=build(),people=view.people,scope=new Set(view.inbox.rows.map(x=>x.n))
 const queue=(batch?targets(people).filter(p=>batch.includes(p.n)):targets(people)).filter(p=>process.env.TK_INBOX_ONLY!=='1'||scope.has(p.n))
 if(!batch)require('./panel-control.cjs').step('待补会话',0,queue.length)
 if(!queue.length)return
 const pool={targets:people,b:browser(read(path.join(engine,'local.json')),!recover),recover,last:''}
 let restore=''
 if(recover){
 const v=pool.b.get()
 if(v.br&&v.shop===read(path.join(engine,'local.json')).shop&&!v.draft&&v.query&&(!v.visible||pool.b.threadRead('window.__tkResumedSearch==='+JSON.stringify(v.query)))&&/^[\w.]{1,64}$/.test(v.query)){
 restore=v.query;pool.last=restore
 }
 }
 let result={at:new Date(),total:queue.length,done:[],errors:{}}
 const snapshot=()=>atomic(file('gap-run'),result)
 snapshot()
 try{
 for(const {n} of queue){
 if(progress)progress('补齐会话');else require('./panel-control.cjs').step('补齐会话',result.done.length+Object.keys(result.errors).length,queue.length)
 try{
 pool.direct=recover&&directFirst.has(n)
 try{sync(n,pool)}catch(e){
 if(!['page-timeout','identity-timeout','empty-thread','gap','partial','hidden','session-timeout','target-stale','cli-page-exec','cli-page-click','receipt-not-visible'].includes(e.message))throw e
 if(['session-timeout','target-stale','cli-page-exec'].includes(e.message))pool.b.reconnect()
 pool.direct=!pool.direct;pool.prefix=true
 try{sync(n,pool)}finally{pool.direct=pool.prefix=false}
 }
 result.done.push(n)
 }
 catch(e){
 result.errors[n]=e.code||e.message
 if(['busy','draft','changed','wrong-shop'].includes(e.message)||e.code==='EEXIST')break
 }
 finally{snapshot()}
 }
 }finally{
 result.end=new Date();snapshot()
 if(pool.last||restore)try{
 const v=pool.b.get()
 if(v.query===pool.last&&!v.draft&&v.query!==restore&&v.br&&v.shop===read(path.join(engine,'local.json')).shop){
 if(!recover)pool.b.search('')
 else pool.b.threadRead('(()=>{const el=document.querySelector(\'input[placeholder="搜索用户"]\');if(!el||el.value!=='+JSON.stringify(v.query)+')return false;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,'+JSON.stringify(restore)+');el.dispatchEvent(new Event("input",{bubbles:true}));window.__tkResumedSearch=el.value;el.addEventListener("input",()=>{delete window.__tkResumedSearch},{once:true});return true})()')
 }
 }catch{result.cleanupFailed=true;snapshot()}
 }
 if(batch)return result
 if(Object.keys(result.errors).length)process.exitCode=1
 return result
}
function scheduled(people,now=Date.now(),prior=require('./panel-data.cjs').data('incremental-attempts',{})){
 return targets(people).filter(p=>p.inboxPreview||p.communication==='待回复'||p.workflow?.type==='签收跟进'||p.workflow?.type==='履约跟进'||fs.existsSync(path.join(engine,'reply-sync-retry',p.n+'.json'))).filter(p=>{
 const old=prior[p.n]
 return !old||old.preview!==require('node:crypto').createHash('sha256').update(p.inboxPreview?.text||'').digest('hex')||now-old.at>=21600000
 }).slice(0,3)
}
function auto(){
 const priority=path.join(engine,'priority-reply.until')
 if(fs.existsSync(priority)&&Number(fs.readFileSync(priority,'utf8'))>Date.now())return
 if(fs.existsSync(path.join(engine,'creator-sync-paused.json'))||fs.existsSync(path.join(engine,'running')))return
 const people=scheduled(build().people)
 if(!people.length)return
 const r=run(people.map(p=>p.n),null,false)
 if(!r)return
 const prior=require('./panel-data.cjs').data('incremental-attempts',{})
 for(const p of people){
 if(r.done.includes(p.n))delete prior[p.n]
 else if(r.errors[p.n])prior[p.n]={at:Date.now(),preview:require('node:crypto').createHash('sha256').update(p.inboxPreview?.text||'').digest('hex'),error:r.errors[p.n]}
 }
 atomic(file('incremental-attempts'),prior)
}
module.exports={targets,run,scheduled,attachments,needsRead}
if(require.main===module&&process.argv.includes('--scheduled'))auto()
else if(require.main===module){
 const marker=path.join(engine,'sync-once.request')
 if(process.env.TK_BOARD_STOP&&process.env.TK_LOCAL_ONLY==='1'&&fs.existsSync(marker)&&Date.now()-fs.statSync(marker).mtimeMs<60000){const resume=fs.readFileSync(marker,'utf8').trim()==='resume';fs.unlinkSync(marker);require(resume?'./resume-local.cjs':'./sync-once.cjs').run()}
 else {
  const result=run(undefined,undefined,true)
  if(result?.done.length){
   const urls=result.done.flatMap(n=>read(path.join(engine,'threads',n+'.json')).rows.flatMap(r=>r.pics||[]))
   attachments(urls).then(({missing})=>{
    if(!missing)return
    console.error('Error: 会话未完成，另有 '+missing+' 张图片待补')
    process.exitCode=1
   })
  }
 }
}
