'use strict'
function locate(cfg,existingOnly,io,metrics){
 const origin='https://seller-br.tiktok.com'
 const parse=p=>{try{return new URL(p.url)}catch{return null}}
 function exact(p){
 const u=parse(p)
 return u?.origin===origin&&u.pathname==='/affiliate/im'&&u.searchParams.get('shop_id')===cfg.shop
 }
 function select(pages){
 const hits=pages.filter(exact)
 metrics.pageCount=pages.length;metrics.imTabs=hits.length
 if(hits.length>1){
  const preferred=io.preferred?.(pages)
  if(preferred&&hits.some(x=>x.targetId===preferred))return hits.find(x=>x.targetId===preferred)
 }
 if(hits.length>1&&!hits.some(p=>p.targetId===cfg.target))throw Error('multiple-im-tabs')
 return hits.find(p=>p.targetId===cfg.target)||hits[0]
 }
 const seller=pages=>pages.find(p=>{const u=parse(p);return u?.origin===origin&&(!u.searchParams.has('shop_id')||u.searchParams.get('shop_id')===cfg.shop)})
 let pages
 try{pages=io.list()}catch(e){
 if(existingOnly||!['cli-page-list','session-timeout','target-stale'].includes(e.message))throw e
 metrics.listError=e.message;pages=[]
 }
 let tab=select(pages)
 if(tab)return tab
 if(existingOnly)throw Error('check-im-tab')
 if(!seller(pages)){
 metrics.reopened=true;io.reopen()
 pages=io.until(io.list,a=>a.some(exact)||!!seller(a),'seller-tab-unavailable')
 tab=select(pages);if(tab)return tab
 }
 // Recheck before opening. A delayed bridge response must never cause another open.
 pages=io.list();tab=select(pages);if(tab)return tab
 const parent=seller(pages)
 if(!parent?.targetId)throw Error('seller-tab-unavailable')
 metrics.createdIM=true
 try{io.create(parent,origin+'/affiliate/im?shop_id='+encodeURIComponent(cfg.shop)+'&shop_region=BR')}catch(e){metrics.openError=e.message}
 return select(io.until(io.list,a=>a.some(exact),'im-open-timeout'))
}
// Only initial list acquisition may be replayed. Never wrap a send.
function preflight(scan,recover,wait,metrics,wake){
 for(let attempt=0;;attempt++){
  try{return attempt?recover(attempt):scan()}
  catch(e){
  if(attempt>=2||!['session-timeout','target-stale','scroll-stale','cli-page-visit','cli-page-click','page-timeout','list-incomplete','unread-incomplete','cli-page-list','cli-page-exec'].includes(e.message))throw e
   if(attempt && !['session-timeout','target-stale','cli-page-list','cli-page-exec'].includes(e.message))throw e
   ;(metrics.scanRetries??=[]).push(e.message)
   if(attempt===1&&wake&&metrics.imTabs===1&&metrics.scanRetries.slice(-2).every(x=>x==='session-timeout')){
    try{wake();metrics.chatWake='ok'}catch{metrics.chatWake='unavailable'}
   }
   wait(attempt?4500:1200)
  }
 }
}
function unreadSnapshot(read,metrics){
 const first=read()
 if(!first.v.more&&first.all.size===first.v.unreadCount)return first
 metrics.unreadMismatch={seen:first.all.size,expected:first.v.unreadCount}
 const next=read()
 metrics.unreadSecond={seen:next.all.size,expected:next.v.unreadCount}
 return next
}
function verifyStore(list,cfg,wait,metrics){
 for(let i=0;i<3;i++){
 let rows
 try{rows=list()}catch(e){
  if(i===2||!['cli-store-list','session-timeout','cli-json'].includes(e.message))throw e
  ;(metrics.storeRetries??=[]).push(e.message)
  wait(i?4000:1500);continue
 }
 const hits=rows.filter(s=>s.storeId===cfg.store)
 const reason=!hits.length?(rows.length?'missing':'empty'):hits.length!==1?'duplicate':hits[0].storeName!==cfg.name?'name':hits[0].platformName!==cfg.region||!/巴西/.test(cfg.region)?'region':'ok'
 ;(metrics.storeChecks??=[]).push({count:rows.length,reason})
 if(reason==='ok')return
 if(i===2||hits.length)throw Error('store')
 wait(i?4000:1500)
 }
}
function unansweredSnapshot(first,reload,metrics){
 if(first.gap!=='list-incomplete')return first
 metrics.unansweredMismatch={seen:first.count,expected:first.expected}
 const fresh=reload()
 metrics.unansweredSecond={seen:fresh.count,expected:fresh.expected??fresh.count}
 return fresh
}
module.exports={verifyStore,locate,preflight,unreadSnapshot,unansweredSnapshot}
