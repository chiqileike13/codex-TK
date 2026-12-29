'use strict'
// Private workspace only. A plan is never an authorization to send.
const fs=require('node:fs'),path=require('node:path')
const {plan}=require('./sample-plan.cjs'),{digest}=require('./reliability.cjs')
function prepare(rows,previous={}){
 const next=Object.create(null)
 const stats={total:0,drafts:0,review:0,cacheHits:0,modelCalls:0}
 for(const row of rows){
  if(!/^[a-z0-9_.]{1,64}$/i.test(row.n)||next[row.n])throw Error('invalid account or duplicate')
  const key=digest([3,row])
  const old=Object.hasOwn(previous,row.n)&&previous[row.n]
  if(old?.key===key)stats.cacheHits++
  const result=old?.key===key?old.result:plan(row)
  if(result.action==='draft')stats.drafts++
  else stats.review++
  next[row.n]={key,result}
  stats.total++
 }
 return {stats,next}
}
function live(handles,op={}){
 const P=require('./panel-data.cjs'),{engine,read}=require('./inbox.cjs'),review=require('./review.cjs')
 const staff=review.load(),state=Object.values(read(path.join(engine,'seen.json')))
 const {people,pendingAt,at}=P.build()
 return handles.map(n=>{
  const p=people.find(x=>x.n===n)
  if(!p)throw Error('account missing')
  const change=op[n]?.change,request=op[n]?.request
  const rows=p.thread?.rows||[],notices=P.data('sample-follow',{})[n]
  const activeNotice=notices?.mode==='approved'&&p.samples.some(x=>x.pid===notices.pid&&x.stage!=='待审核')
  const stale=p.sampleDetailsCached||[p.thread?.at,pendingAt,at].some(t=>!t||!(Math.abs(Date.now()-Date.parse(t))<900000))
  return {n,rows,samples:p.samples,change,request,held:review.held(staff,n)||stale||!!p.inboxPreview||activeNotice||!!p.reviewReason,
   unresolved:state.some(x=>x?.handle===n&&['pending','uncertain'].includes(x.status))}
 })
}
function render({stats,next},at=new Date()){
 const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const label=new Date(at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})
 const head='<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>达人核稿 · 仅供内部审核</title><style>body{max-width:960px;margin:auto;padding:20px;color:#172b45;background:#f5f8fa;font:16px/1.55 system-ui;overflow-wrap:anywhere}article{background:white;padding:18px;margin:14px 0;border-radius:10px}h2{font-size:18px;margin:0}small{color:#07716c}p{margin:6px 0}p[lang]{border-top:1px solid #eef;padding-top:10px}article.pending{border-left:4px solid #a1661b}</style><h1>达人核稿</h1>'
 return head+'<small>北京时间 '+label+' · 待核 '+stats.drafts+' · 需判断 '+stats.review+'</small><p>仅供核对。所有草稿均未发送，核准后仍须复查最新消息、申请状态及回执。</p>'+
 Object.entries(next).sort((a,b)=>Number(a[1].result.action==='draft')-Number(b[1].result.action==='draft')).map(([n,{result:r}])=>{
  const draft=r.action==='draft'
  const info=draft?[r.sku,r.stage,r.type].map(esc).join(' · '):'人工判断'
  return '<article class="'+(draft?'ready':'pending')+'"><h2>@'+esc(n)+'</h2><small>'+info+'</small>'+(draft?'<p lang="pt-BR">'+esc(r.pt)+'</p><p>'+esc(r.zh)+'</p>':'<p>'+esc(r.reason)+'</p>')+'</article>'
 }).join('')+'</html>'
}
module.exports={prepare,render}
if(require.main===module){
 const {engine,read,atomic}=require('./inbox.cjs')
 const input=JSON.parse(fs.readFileSync(0,'utf8').replace(/^\uFEFF/,'')),f=path.join(engine,'review-prep.json')
 if(!Array.isArray(input.handles)||!input.handles.length)throw Error('handles required')
 const previous=fs.existsSync(f)?read(f).next:{}
 const {stats,next}=prepare(live(input.handles,input.op),previous)
 const at=new Date(),sheet=path.join(engine,'review-prep.html')
 atomic(f,{at,stats,next})
 fs.writeFileSync(sheet,render({stats,next},at))
 console.log(JSON.stringify({stats,review:Object.entries(next).filter(([,v])=>v.result.action==='review').map(([n,v])=>[n,v.result.reason]),file:f,sheet}))
}