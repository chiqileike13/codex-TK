'use strict'
// No chat selection, typing, read acknowledgement or submission. Only the inbox filter.
const {browser,read,engine,check,atomic,wait}=require('./inbox.cjs')
const {acquire,release}=require('./reliability.cjs')
const path=require('path')
function observe(select=false,save=false){
 const lock=path.join(engine,'running'),cfg=read(path.join(engine,'local.json')),metrics={}
 acquire(lock)
 try{
 const controls=require('./panel-control.cjs')
 const br=browser(cfg,!select,metrics)
 if(!select&&save&&!controls.background(br.get()))return {skipped:true}
 if(select&&save){
  const f=path.join(engine,'panel-inbox.json')
  const start=require('./im-start.cjs')
  const fetch=()=>{
   const v=br.get()
   if(v.query)throw Error('请清空收件箱搜索后刷新')
   if(v.draft)throw Error('请先处理收件箱草稿')
   check(v.br&&v.shop===cfg.shop,'wrong-shop')
   if(!v.visible)br.focus()
   controls.step('核对未读及未回复',0,2)
   const raw=br.dual(true)
   controls.step('校对名单与计数',1,2)
   const clean=controls.snapshot(raw,require('fs').existsSync(f)?read(f):null)
   if(!clean)throw Error(raw.gap||'list-incomplete')
   return clean
  }
  const result=start.preflight(fetch,()=>{br.reconnect();return fetch()},wait,metrics)
  controls.step('名单已核对',2,2)
  atomic(f,{...result,metrics})
  return result
 }
 const first=br.poll(v=>v.br&&Number.isInteger(v.count)&&Number.isInteger(v.unreadCount),6,'list-not-ready')
 if(process.env.TK_BOARD_STOP&&first.query)throw Error('请清空收件箱搜索后刷新，已保留上次完整名单')
 if(process.env.TK_BOARD_STOP&&first.draft)throw Error('请先处理收件箱草稿，已保留上次完整名单')
 check(first.br&&!first.draft&&!first.query&&Number.isInteger(first.count),'busy')
 if(select&&!first.active){
 br.filterUnanswered()
 }
 const rows=new Map()
 let a=select&&!first.active?br.poll(v=>v.br&&v.active&&!v.query&&!v.draft&&(v.rows.length||v.empty),8,'filter'):first
 for(let pass=0;pass<2&&a.active;pass++){
 if(pass){
  if(!select||!rows.size||rows.size>=a.count)break
  // Rebuild the platform list. Only the fresh unanswered filter is authoritative.
  br.filterAll()
  br.poll(v=>v.br&&!v.active&&!v.unreadActive&&!v.query&&!v.draft,10,'all-filter')
  wait(800)
  br.filterUnanswered()
  a=br.poll(v=>v.br&&v.active&&!v.query&&!v.draft&&(v.rows.length||v.empty),12,'filter')
  wait(1200);a=br.get()
  check(a.active&&a.br&&!a.query&&!a.draft,'filter')
  rows.clear();metrics.refilter=true
 }
 if(a.scrollTop){br.reset();a=br.poll(v=>v.active&&!v.scrollTop,6,'scroll-stale')}
 let prev='',retried=false
 for(let i=0;i<55;i++){
 check(a.active&&a.br&&!a.query&&!a.draft&&Number.isInteger(a.count),'filter')
 for(const x of a.rows)if(/^[a-z0-9._]{1,64}$/i.test(x.name))rows.set(x.name,{n:x.name,preview:x.preview,stamp:x.stamp,unread:x.unread})
 const sig=JSON.stringify(a.rows.map(x=>[x.name,x.preview,x.stamp]))
 require('./panel-control.cjs').step('核对未回复名单',rows.size,a.count);if(rows.size===a.count&&prev===sig)break
 prev=sig
 if(rows.size<a.count&&a.more){const prior=a.scrollTop;br.threadRead('document.querySelector(".arco-list-virtual")?.scrollBy(0,Math.min(650,document.querySelector(".arco-list-virtual").clientHeight*0.8))');a=br.poll(x=>x.active&&(x.scrollTop>prior||!x.more),5,'scroll-stale');continue}
 else if(rows.size<a.count&&!a.more&&!retried){
 retried=true
 br.threadRead('document.querySelector(".arco-list-virtual")?.scrollBy(0,-350)')
 wait(450);br.scroll();wait(1250);a=br.get();continue
 }
 else if(rows.size!==a.count&&i>4)break
 wait(200);a=br.get()
 }
 if(a.scrollTop)br.reset()
 }
 const result={at:new Date(),counts:['未读（'+a.unreadCount+'）','未回复（'+a.count+'）'],menu:a.active?'未回复':'其他',rows:[...rows.values()],filtered:false,complete:a.active&&rows.size===a.count,metrics,unreadBefore:first.unreadCount,unreadAfter:a.unreadCount}
 require('./panel-control.cjs').step('核对消息',rows.size,a.count);if(save&&result.complete){const f=path.join(engine,'panel-inbox.json');if(require('fs').existsSync(f))result.samples=read(f).samples;atomic(path.join(engine,'panel-inbox.json'),result)}
 if(save&&!result.complete&&result.menu==='未回复'&&rows.size>0&&rows.size<a.count){
 const f=path.join(engine,'panel-inbox.json')
 result.partial=true;result.missing=a.count-rows.size
 if(require('fs').existsSync(f))result.lastComplete=read(f).at
 atomic(path.join(engine,'panel-inbox-partial.json'),result)
 }
 return result
 }finally{release(lock)}
}
module.exports={observe}
if(require.main===module){const o=observe(process.argv.includes('--list'),process.argv.includes('--save'));console.log({...o,rows:o.rows.map(x=>x.n)})}
