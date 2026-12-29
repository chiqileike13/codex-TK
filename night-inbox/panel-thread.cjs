'use strict'
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process')
const {browser,engine,read,wait,atomic,check}=require('./inbox.cjs')
const {build,safe}=require('./panel-data.cjs')
const folder=path.join(engine,'threads')
const fname=n=>path.join(folder,n+'.json')
function extract(){
 const root=document.querySelector('.chatd-scrollView-content'),t=x=>x?.innerText?.trim()||''
 if(!root)return null
 const rows=Array.from(root.querySelectorAll('.chatd-message')).map(e=>{
  const info=e.querySelector('.chatd-message-body-info-message')||e.querySelector('.chatd-message-body')
  const time=t(e.querySelector('.chatd-time')),body=t(info)||(info?'':t(e).replace(time,'').trim())
  let side=e.classList.contains('chatd-message--right')?'out':e.classList.contains('chatd-message--left')?'in':'system'
  if(/^(在达人回复之前|你已经连续|免费样品申请已|商品已添加到橱窗|无法提供超过)/.test(body))side='system'
  const pics=Array.from(info?.querySelectorAll('img')||[]).filter(x=>Math.max(x.width,x.naturalWidth)>45&&!x.closest('.chatd-message-avatar')).map(x=>x.currentSrc||x.src).filter(u=>/^https:\/\/[a-z0-9.-]+\.(tiktokcdn\.com|ibyteimg\.com|tiktokcdn-us\.com)\//i.test(u))
  return {side,time,body:body||(!pics.length&&e.querySelector('img')?'[图片 · 请在 TikTok 查看原图]':''),pics}
 })
 return {rows,head:t(root).slice(0,80),full:/无法提供超过\s*365\s*天|没有更多消息|No more messages/i.test(t(root).slice(0,100))}
}
function inboundKey(cfg,n,view,record){
 // Keep the platform card text and platform IDs in the key, never reconstruct
 // them from the translated or display-only thread rows.
 if(!record?.full||!cfg.store||!cfg.shop||!view?.br||view.shop!==cfg.shop||view.top!==n||view.profile!==n||view.selected?.some(x=>x!==n)||!view.visible||view.fail||view.draft)return
 const last=view.msgs?.at(-1),row=record.rows?.at(-1)
 if(last?.side!=='in'||row?.side!=='in'||last.image||!last.body?.trim()||row.body!==last.body||row.time!==last.time)return
 return require('./inbox.cjs').historyKey(cfg.store,n,view.msgs)
}
function sync(n,pool){
 check(safe(n),'unknown')
 const targets=pool?.targets||build({names:[n]}).people
 check(targets.some(x=>x.n===n),'unknown')
 const lock=path.join(engine,'running'),cfg=read(path.join(engine,'local.json'))
 fs.mkdirSync(folder,{recursive:true});require('./reliability.cjs').acquire(lock)
 try{
 const b=pool?.b||browser(cfg,true)
 let v=b.get()
 check(!v.draft&&(!v.query||v.query===n||v.query===pool?.last),'busy')
 if(!v.visible){
 spawnSync('powershell.exe',['-NoProfile','-Command','& ([scriptblock]::Create((Get-Content -LiteralPath $env:FOCUS -Raw))) $env:SHOP'],{env:{...process.env,FOCUS:path.join(__dirname,'focus.ps1'),SHOP:cfg.name},windowsHide:true,timeout:11000})
 v=b.get()
 }
 check(v.visible&&!v.draft,'busy')
 const person=targets.find(x=>x.n===n)
 const cid=person?.detail?new URL(person.detail).searchParams.get('cid'):null
 const same=x=>x.br&&x.shop===cfg.shop&&(x.top===n||(!x.top&&x.query===n&&x.selected.length===1&&x.selected[0]===n))&&x.profile===n&&(x.selected.length===1&&x.selected[0]===n||!x.selected.length&&cid&&x.cid===cid||!x.selected.length&&x.query===n&&x.rows.length===1&&x.rows[0].name===n)&&!x.draft
 if(!same(v)){
 if((!pool||pool.direct||process.argv.includes("--direct"))&&cid&&/^\d{15,23}$/.test(cid)){
 const u=new URL('https://seller-br.tiktok.com/affiliate/im');u.searchParams.set('shop_id',cfg.shop);u.searchParams.set('shop_region','BR');u.searchParams.set('creator_id',cid)
 try{b.visitChat(u.href)}catch(e){if(e.message!=='cli-page-visit')throw e}
 if(pool)pool.last=''
 }else{
 if(v.active){b.all();wait(1000)}
 const term=pool?.prefix?n.slice(0,Math.max(5,n.length-3)):n;if(pool?.recover){
 const before=b.get()
 check(before.br&&before.shop===cfg.shop&&!before.draft&&(!before.query||before.query===pool.last||before.query===n),'busy')
 pool.last=term
 check(b.threadRead('(()=>{const el=document.querySelector(\'input[placeholder="搜索用户"]\');if(!el||el.value!=='+JSON.stringify(before.query||'')+')return false;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,'+JSON.stringify(term)+');el.dispatchEvent(new Event("input",{bubbles:true}));return true})()'),'busy')
 }else{b.search(term);if(pool)pool.last=term}
 wait(1750)
 v=b.poll(x=>x.query===term&&x.rows.some(y=>y.name===n),12)
 check(!v.draft,'draft');if(!same(v))b.select(v.rows.findIndex(x=>x.name===n))
 }
 }
 try{b.poll(x=>same(x)&&x.msgs.length>0,16)}catch(e){
 const x=b.get()
 if(x.visible&&same(x)&&!x.msgs.length){
 const empty=()=>{const t=b.threadRead('('+extract.toString()+')()');return t?.full&&t.rows.length===0}
 if(empty()){
 wait(1600)
 const last=b.get()
 if(last.visible&&same(last)&&!last.msgs.length&&empty()){
 const file=path.join(engine,'panel-empty-history.json')
 const found=fs.existsSync(file)?read(file):{}
 found[n]={at:new Date(),reason:'no-visible-history'}
 atomic(file,found)
 throw Error('no-visible-history')
 }
 }
 }
 throw Error(!x.visible?'hidden':!same(x)?'identity-timeout':'empty-thread')
 }
 const take=()=>b.threadRead('('+extract.toString()+')()')
 const f=fname(n),old=fs.existsSync(f)?read(f):null
 const count=rows=>rows.filter(x=>x.side!=='system').length
 const missing=x=>old?.full&&count(x.rows)<count(old.rows)
 wait(470)
 let a=take()
 // The platform may show "no more messages" before prepending the invitation.
 // Confirm a stable beginning after requesting the top, including on cached chats.
 let stable=false
 for(let i=0;i<22&&a&&(!stable||!a.full||missing(a));i++){
 if(stable&&old?.full&&a.rows.length>=2&&!missing(a)){
  try{if(require('./reply-sync.cjs').merge(old,a.rows,a.full).full)break}catch{}
 }
 require('./panel-control.cjs').step()
 check(same(b.get()),'changed')
 b.threadRead('(()=>{const e=document.querySelector(".chatd-scrollView");e.scrollTop=0;e.dispatchEvent(new WheelEvent("wheel",{deltaY:-2800,bubbles:true}));return true})()')
 wait(950);const next=take();if(!next||next.rows.length<a.rows.length)break
 stable=next.rows.length===a.rows.length&&next.rows[0]?.body===a.rows[0]?.body
 a=next
 if(i>=2&&a.full&&missing(a))break
 }
 const final=b.get()
 check(same(final)&&a?.rows.length,'empty')
 check(stable,'partial')
 if(final.fans&&final.views){
 const mf=path.join(engine,'panel-metrics.json'),metrics=fs.existsSync(mf)?read(mf):{}
 metrics[n]={...metrics[n],fans:final.fans,views:final.views,at:new Date()}
 atomic(mf,metrics)
 }
 if(final.msgs.at(-1)?.image&&final.msgs.at(-1).side==='in')try{require('./panel-picture.cjs').inspect(b,n,final)}catch{console.warn('picture-review-needed')}
 const merged=old?.full?require('./reply-sync.cjs').merge(old,a.rows,a.full):{full:a.full,rows:a.rows}
 const r={n,at:new Date(),...merged,lastInboundKey:inboundKey(cfg,n,final,merged)}
 if(!r.full)throw Error('partial')
 const retry=path.join(engine,'reply-sync-retry',n+'.json')
 if(fs.existsSync(retry)&&!require('./reply-sync.cjs').covered(read(retry),r.rows))throw Error('receipt-not-visible')
 atomic(f,r);if(r.full)fs.rmSync(retry,{force:true});console.log(n,r.rows.length,r.full)
 if(!pool&&b.get().query===n&&!b.get().draft)b.search('')
 }finally{require('./reliability.cjs').release(lock)}
}
module.exports={sync,fname,extract,inboundKey}
if(require.main===module){const n=process.argv[2];sync(n);const urls=[...new Set(read(fname(n)).rows.flatMap(x=>x.pics||[]))];(async()=>{for(const url of urls)await require('./chat-media.cjs').save(url)})()}
