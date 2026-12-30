'use strict'
const fs=require('node:fs'),path=require('node:path')
function pack(n,shop,v,batch,extra){
 if(!/^[\w.]{1,64}$/.test(n)||!shop||!batch||!v.br||v.shop!==shop||!v.visible||v.draft||v.fail||v.top!==n||v.profile!==n||v.selected?.some(x=>x!==n)||!v.msgs?.length)throw Error('snapshot-identity')
 const {rows,...view}=v
 view.rows=(rows||[]).filter(x=>x.name===n)
 return {n,batch,at:new Date(),view,extra}
}
function unpack(x,n,shop,batch){
 if(!x||x.n!==n||x.batch!==batch)throw Error('snapshot-stale')
 return pack(n,shop,x.view,batch,x.extra).view
}
function stage(names,capture,save,read){
 const errors=new Map(),done=new Set()
 for(const n of names){
 try{save(n,capture(n));done.add(n)}catch(e){errors.set(n,e.message)}
 }
 return n=>{if(!done.has(n)||errors.has(n))throw Error(errors.get(n)||'snapshot-missing');return read(n)}
}
function completeIdentity(br,v,n,shop){
 const recoverable=x=>x.br&&x.shop===shop&&!x.draft&&!x.fail&&x.top===n&&x.profile===n&&!x.selected?.some(k=>k!==n)
 if(!v.visible&&recoverable(v)&&typeof br.focus==='function'){
  br.focus()
  v=br.get()
  if(!recoverable(v))throw Error('snapshot-identity')
 }
 const valid=x=>x.br&&x.shop===shop&&x.visible&&!x.draft&&!x.fail&&!x.selected?.some(k=>k!==n)&&x.msgs?.length
 const loading=v.top===n&&!v.profile&&v.visible&&v.br&&v.shop===shop&&!v.draft&&!v.fail&&!v.selected?.some(k=>k!==n)
 if((!valid(v)&&!loading)||v.top&&v.top!==n||v.profile&&v.profile!==n)throw Error(v.fail?'receipt-flag':!v.visible?'hidden':'snapshot-identity')
 if(v.top===n&&v.profile===n)return v
 return br.poll(x=>valid(x)&&x.top===n&&x.profile===n,12,'profile-not-ready')
}
function resolveSamples(rows,checks,at,people=[]){
 const index=new Map(people.map(p=>[p.n,p.samples]))
 return rows.map(s=>{
  const c=checks[s.n]
  if(!c||s.stage!=='待审核'||!c.pid||!c.sku||!s.title||s.title!==c.title||c.stage!=='待发货'||!(Date.parse(c.at)>Date.parse(at)))return s
  if(s.pid&&s.pid!==c.pid||s.sku&&s.sku!==c.sku)return s
  if(!s.pid||!s.sku){
   const exact=(index.get(s.n)||[]).filter(x=>x.title===s.title)
   if(exact.length!==1||exact[0].pid!==c.pid||exact[0].sku!==c.sku||exact[0].stage!==c.stage)return s
  }
  return {...s,sku:c.sku,pid:c.pid,stage:c.stage,source:c.raw,deadline:''}
 })
}
function collect({storage=fs,readOnly=(_n,read)=>read(),engine,open,br,shop,names,atomic,read,proof,profiles,samples,details}){
 const batch=require('node:crypto').randomUUID(),dir=path.join(engine,'offline-inbox'),file=n=>path.join(dir,n+'.json')
 storage.mkdirSync(dir,{recursive:true})
 const capture=n=>{
 const v=completeIdentity(br,open(n),n,shop),detail=details[n],extra={profile:profiles[n],sales:detail?.sales,commerce:detail?.commerce,period:detail?.period,works:proof[n],samples:samples.filter(x=>x.n===n)}
 if(detail?.n===n){
 extra.videos=(detail.videos||[]).filter(x=>x.commerceRank>0&&x.commerceRank<=3).map(x=>({type:x.productType,views:x.views,likes:x.likes}))
 extra.rate=detail.cooperation?.['预计发布率']
 extra.detailAt=detail.at
 }
 const snap=pack(n,shop,v,batch,extra)
 if(v.msgs.at(-1).image)try{extra.picture=require('./panel-picture.cjs').inspect(br,n,v)}catch{extra.picture='图片识别失败，待人工看图'}
 const thread=require('./panel-thread.cjs'),f=path.join(engine,'threads',n+'.json')
 const take=()=>br.threadRead('('+thread.extract.toString()+')()')
 let shot=take()
 const old=storage.existsSync(f)?read(f):null
 for(let i=0;shot&&!shot.full&&i<12;i++){
 if(old?.full){try{require('./reply-sync.cjs').merge(old,shot.rows,false);break}catch{}}
 pack(n,shop,completeIdentity(br,br.get(),n,shop),batch,{})
 br.threadRead('document.querySelector(".chatd-scrollView").dispatchEvent(new WheelEvent("wheel",{deltaY:-2800,bubbles:true}));true')
 require('./inbox.cjs').wait(900)
 shot=take()
 }
 const after=completeIdentity(br,br.get(),n,shop)
 pack(n,shop,after,batch,{})
 if(!shot?.rows?.length||JSON.stringify(after.msgs.slice(-v.msgs.length))!==JSON.stringify(v.msgs))throw Error('snapshot-changed')
 const merged=require('./reply-sync.cjs').merge(old,shot.rows,shot.full)
 storage.mkdirSync(path.dirname(f),{recursive:true})
 atomic(f,{n,at:snap.at,...merged})
 if(storage===require('node:fs')&&path.isAbsolute(engine))extra.media=require('./chat-media.cjs').enqueue(n,merged.rows,engine)
 extra.full=merged.full
 return snap
 }
 const get=stage(names,n=>readOnly(n,()=>{
 try{return capture(n)}catch(e){
 if(!['gap','snapshot-identity','snapshot-changed','profile-not-ready','hidden','tab-hidden'].includes(e.message))throw e
 const now=br.get()
 // A blank sidebar can outlast the first wait. Permit one re-open only
 // on the exact selected row. capture still requires both identities twice.
 const waiting=e.message==='profile-not-ready'&&!now.profile&&now.visible&&now.selected?.length===1&&now.selected[0]===n&&(now.active||now.query===n)
 if(now.draft||now.fail||now.shop!==shop||!now.br||now.top!==n||now.query&&now.query!==n||now.profile!==n&&!waiting||now.selected?.some(k=>k!==n))throw e
 if(!now.visible)br.focus()
 if(e.message==='gap')br.threadRead('(()=>{const el=document.querySelector(".chatd-scrollView");if(el){el.scrollTop=0;el.dispatchEvent(new WheelEvent("wheel",{deltaY:-2800,bubbles:true}))}return true})()')
 require('./inbox.cjs').wait(950)
 return capture(n)
 }
 }),(n,x)=>atomic(file(n),x),n=>read(file(n)))
 return n=>{const x=get(n);return {view:unpack(x,n,shop,batch),extra:x.extra,at:x.at}}
}
function context(extra){
 const x={samples:extra.samples.map(s=>[s.sku||s.title?.slice(0,48),s.stage]),proof:(extra.works||[]).slice(-3).map(w=>[w.category,w.likes,!!w.verified])}
 if(extra.detailAt&&Date.now()-Date.parse(extra.detailAt)<86400000)Object.assign(x,{period:extra.period,rate:extra.rate,top:extra.videos,units:extra.sales?.['成交件数']})
 return x
}
module.exports={completeIdentity,pack,unpack,stage,collect,context,resolveSamples}
module.exports.chunkSize=(selected,catchup,total)=>selected?1:catchup?12:Math.max(1,total)
module.exports.nextBlock=(elapsed,limit)=>Math.min(limit,Math.max(0,Math.floor((510000-elapsed-30000)/15000)))
