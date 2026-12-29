'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const digest=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex')
function assert(ok,msg){if(!ok)throw Error(msg)}
function owns(file){return fs.existsSync(file)&&fs.readFileSync(file,'utf8').trim()===String(process.pid)}
function acquire(file){
 // Serialize stale-owner cleanup as well as creation. Never steal a live or malformed lock.
 const gate=file+'.claim'
 fs.writeFileSync(gate,String(process.pid),{flag:'wx'})
 try{
 if(fs.existsSync(file)){
 const pid=Number(fs.readFileSync(file,'utf8'))
 assert(Number.isSafeInteger(pid)&&pid>0,'lock-invalid')
 try{process.kill(pid,0);throw Error('busy')}catch(e){if(e.code!=='ESRCH')throw e}
 fs.renameSync(file,file+'.stale-'+Date.now())
 }
 fs.writeFileSync(file,String(process.pid),{flag:'wx'})
 }finally{fs.unlinkSync(gate)}
}
function release(file){if(owns(file))fs.unlinkSync(file)}
function plan(cfg,n,a,part='1',reviewedPhoto=null){
 const m=a.msgs.at(-1)
 if(/^follow:[a-f0-9]{64}$/.test(part)){
  assert(cfg.shop&&cfg.store&&n&&m?.side==='out'&&!!m.body&&part==='follow:'+digest([n,m.body])&&!reviewedPhoto,'hold-identity')
  const thread=a.threadId||'account:'+n
  return {id:digest([cfg.store,cfg.shop,thread,n,part]),thread,part,anchor:m.platformId||null}
 }
 if(reviewedPhoto){
  const match=u=>/^https:\/\/[a-z0-9.-]+\.(?:ibyteimg\.com|tiktokcdn\.com|tiktokcdn-us\.com)\//i.test(u)&&digest(u.split('?')[0])===reviewedPhoto
  const timestamp=m?.body===m?.time&&/^(?:昨天 |今天 |(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), )?\d{1,2}:\d{2}(?: [AP]M)?$/.test(m?.body)
  assert(m?.side==='in'&&m.image&&(!m.body||timestamp)&&!m.platformId&&m.pics?.length===1&&match(m.pics[0])&&a.msgs.slice(0,-1).some(x=>x.side==='in'&&x.body)&&a.msgs.flatMap(x=>x.pics||[]).filter(match).length===1,'hold-identity')
  const bound=plan(cfg,n,{...a,msgs:[...a.msgs.slice(0,-1),{...m,body:'reviewed-photo:'+reviewedPhoto}]},part)
  return {...bound,reviewedPhoto}
 }
 assert(cfg.shop&&cfg.store&&n&&part&&m?.side==='in'&&(m.body||m.platformId),'hold-identity')
 const thread=a.threadId||'account:'+n
 const inbound=m.platformId||'context:'+digest(a.msgs.slice(-4).map(x=>[x.side,x.body,x.time?.match(/\d+:\d+(?:\s?[AP]M)?/)?.[0]||'',!!x.image]))
 return {id:digest([cfg.store,cfg.shop,thread,n,inbound,part]),thread,inbound,part}
}
function begin({lock,state,k,n,expected,current,pt,draftHash,allowed,save,sig}){
 assert(owns(lock),'lock-lost')
 assert(expected?.id&&current?.id===expected.id&&current.anchor===expected.anchor,'hold-identity')
 assert(allowed&&pt&&draftHash===digest(pt),'hold-review')
 const prior=state[k]
 assert(!['pending','uncertain','sent'].includes(prior?.status),'readback-only')
 for(const e of Object.values(state)){
 if(e?.handle!==n)continue
 if(['pending','uncertain'].includes(e.status)||e.intent?.id===expected.id&&e.status==='sent')throw Error('readback-only')
 }
 state[k]={handle:n,status:'pending',reply:pt,at:new Date(),intent:{...expected,draftHash}}
 state['manual-'+n]={sig,id:k}
 save()
}
function confirm(v,n,pt,shop){
 if(!v.br||v.shop!==shop||v.fail||v.draft||!pt||v.top&&v.top!==n||v.profile&&v.profile!==n||v.selected?.some(x=>x!==n))return false
 const row=v.rows?.filter(x=>x.name===n)||[]
 const last=v.msgs?.at(-1)
 return !!(row.length===1&&row[0].preview===pt||(!v.top||v.top===n)&&(!v.profile||v.profile===n)&&(v.top===n||v.profile===n)&&(!v.selected?.length||v.selected.length===1&&v.selected[0]===n)&&last?.side==='out'&&(last.body===pt||last.body.endsWith('\n'+pt)))
}
function category(s){
 if(/CDP session creation|session-timeout/i.test(s))return 'session-timeout'
 if(/target closed|target not found|invalid target|no such target/i.test(s))return 'target-stale'
 return s
}
function until(get,test,ms,code,delay,now=Date.now){
 const end=now()+ms
 for(let i=0;;i++){
 const a=get()
 if(test(a))return a
 if(now()>=end)throw Error(code)
 delay(Math.min(120+i*100,650,end-now()))
 }
}
function cacheHit(row,entry,key,now){
 return !!(key&&!row.unread&&entry?.id&&entry.key===key&&['skip','applied','video','outbound','seen','sent','spam'].includes(entry.status)&&now-entry.at>=0&&now-entry.at<21600000)
}
function recover(state,proofs){
 let count=0
 for(const x of proofs||[]){
 const e=state[x.id]
 if(!['confirmed','newer'].includes(x.result)||!e||e.handle!==x.name||!['uncertain','pending'].includes(e.status)||digest(e)!==x.proof)continue
 e.status='sent';e.lateReceipt=x.result;e.verifiedAt=new Date();count++
 }
 return count
}
function loading(msgs){
 return msgs.slice(-4).some(m=>m.side==='in'&&!m.image&&(!m.body||m.body===m.time))
}
function priorConfirmed(cfg,n,v,p){
 if(v.shop!==cfg.shop||v.fail||v.draft||!p.intent||p.handle!==n||p.intent.draftHash!==digest(p.reply)||!p.reply)return false
 const hits=v.msgs.map((m,i)=>m.side==='out'&&(m.body===p.reply||m.body.endsWith('\n'+p.reply))?i:-1).filter(i=>i>0)
 if(hits.length!==1||v.msgs[hits[0]-1].side!==(p.intent.part?.startsWith('follow:')?'out':'in'))return false
 if(p.intent.anchor&&p.intent.anchor!==v.msgs[hits[0]-1].platformId)return false
 try{return plan(cfg,n,{...v,msgs:v.msgs.slice(0,hits[0])},p.intent.part,p.intent.reviewedPhoto).id===p.intent.id}catch{return false}
}
module.exports={priorConfirmed,loading,recover,acquire,release,owns,digest,plan,begin,confirm,category,until,cacheHit}
