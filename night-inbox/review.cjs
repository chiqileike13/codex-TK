'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const file=path.join(os.homedir(),'Documents','ANBIUX-BR','nightly','engine','review.json')
const load=()=>fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')):{batches:[]}
function requireValue(x){if(!x)throw Error('Invalid review transition or missing fields')}
const text=x=>typeof x==='string'&&x.trim().length>0
const temporary=r=>r.status==='hold'&&r.reason==='人工暂停联系，仅供本轮审核'&&!r.ruleConflict
const draftOnly=r=>temporary(r)||(['hold','draft'].includes(r.status)&&(r.draftOnly===true||r.reason==='人工暂停外发，仅出稿待审核'))
function conflict(r){
 if(!['hold','draft'].includes(r.status))return false
 if(r.ruleConflict===true)return true
 if(draftOnly(r))return false
 if(r.status!=='hold')return false
 return /冲突|矛盾|暂停联系|人工暂停|人工暂缓|危险演示|安全和支撑|安全拍法|安全核对|多账号归属|款式不符|信息不符|禁止联系/.test((r.reason||'').replace(/无冲突|没有冲突|冲突已解除/g,''))
}
function held(s,n){
 return s.batches.some(b=>b.rows.some(r=>r.handle===n.toLowerCase()&&(draftOnly(r)||conflict(r))))
}
function rules(s,body){
 const found=new Map()
 for(const b of s.batches)for(const r of b.rows){
  if(r.status==='sent'&&r.match&&r.match.split('|').some(x=>x.trim()&&body.toLowerCase().includes(x.trim().toLowerCase())))found.set(r.topic,r.direction)
 }
 return [...found.values()].slice(-4)
}
// A retrospective receipt does not create a draft, an approval or a reusable rule.
function reconcileSent(s,id,entries,events,seen){
 requireValue(text(id)&&Array.isArray(entries)&&entries.length&&Array.isArray(events)&&seen)
 const handles=new Set(),receipts=new Set()
 const rows=entries.map(({handle,receipt,topic,idea,direction,zh})=>{
  requireValue([handle,receipt,topic,idea,direction,zh].every(text)&&/^[a-z0-9._]{1,64}$/.test(handle))
  requireValue(!handles.has(handle)&&!receipts.has(receipt))
  handles.add(handle);receipts.add(receipt)
  const matches=events.filter(e=>e.id===receipt&&e.attempt)
  requireValue(matches.length===1&&Object.hasOwn(seen,receipt))
  const [e]=matches,v=seen[receipt]
  requireValue(e.name===handle&&e.status==='sent'&&e.verified===true&&e.threadSynced===true&&text(e.reply)&&Number.isFinite(Date.parse(e.attempt)))
  requireValue(v?.handle===handle&&v.status==='sent'&&v.reply===e.reply)
  return {handle,receipt,topic,idea,direction,zh,pt:e.reply,at:e.attempt,status:'sent',match:''}
 })
 requireValue(!s.batches.some(b=>b.id!==id&&b.rows.some(r=>receipts.has(r.receipt))))
 const prior=s.batches.filter(b=>b.id===id),batch={id,source:'规则内直接跟进',rows}
 if(prior.length){
  requireValue(prior.length===1&&JSON.stringify(prior[0])===JSON.stringify(batch))
  return false
 }
 s.batches.push(batch)
 return true
}
function apply(s,x){
 requireValue(text(x.batch))
 let b=s.batches.find(v=>v.id===x.batch)
 const now=new Date().toISOString()
 if(x.action==='list'){
  requireValue(Array.isArray(x.handles)&&x.handles.length&&x.handles.every(h=>/^[a-zA-Z0-9._]{1,64}$/.test(h)))
  if(!b){b={id:x.batch,rows:[]};s.batches.push(b)}
  for(const name of x.handles){
   const handle=name.toLowerCase()
   if(!b.rows.some(r=>r.handle===handle)){
    requireValue(!held(s,handle))
    b.rows.push({handle,status:'hold',at:now});delete b.approved
   }
  }
  return
 }
 requireValue(b)
 if(x.action==='end-review'){
  const scope=new Set(x.handles)
  requireValue(Array.isArray(x.handles)&&scope.size>0&&scope.size===x.handles.length&&scope.size===b.rows.length)
  requireValue(b.rows.every(r=>scope.has(r.handle)&&temporary(r)&&!r.draftOnly&&!r.receipt&&!r.pt))
  for(const r of b.rows)Object.assign(r,{status:'released',releasedAt:now})
  delete b.approved
  return
 }
 if(x.action==='approve'){
  requireValue(b.rows.every(r=>['draft','skip','sent'].includes(r.status)))
  b.approved=now;return
 }
 const r=b.rows.find(v=>v.handle===x.handle?.toLowerCase())
 requireValue(r&&r.status!=='sent')
 if(x.action==='resolve-case'){
  requireValue(r.status==='hold'&&!draftOnly(r)&&!r.ruleConflict&&r.at===x.at&&text(r.reason)&&r.reason===x.reason&&text(x.resolution))
  requireValue(!/暂停联系|禁止联系|拒绝|勿扰|不联系|停止联系|暂停外发|人工暂停/.test(r.reason))
  Object.assign(r,{status:'released',releasedAt:now,resolution:x.resolution})
  delete b.approved
  return
 }
 if(x.action==='sent'){
  requireValue(b.approved&&r.status==='draft'&&text(x.receipt))
  Object.assign(r,{status:'sent',receipt:x.receipt,at:now});return
 }
 if(x.action==='skip'){
  requireValue(text(x.reason));Object.assign(r,{status:'skip',reason:x.reason,at:now})
 }else if(x.action==='hold'){
  r.status='hold';r.at=now
  if(text(x.reason))r.reason=x.reason.trim()
  else delete r.reason
 }else{
  requireValue(x.action==='draft'&&['topic','idea','pt','zh','direction'].every(k=>text(x[k]))&&/[\u4e00-\u9fff]/.test(x.zh))
  const {topic,idea,pt,zh,direction}=x
  Object.assign(r,{topic,idea,pt,zh,direction,match:text(x.match)?x.match:'',status:'draft',at:now})
 }
 delete b.approved
}
// One-time authorization. Never retire new draft instructions or an unresolved delivery.
function retireLegacy(s){
 const names=[]
 for(const b of s.batches)for(const r of b.rows){
  if(!draftOnly(r)||conflict(r)||r.receipt||r.attempt||r.pt||!(Date.parse(r.at)<=Date.parse('2026-12-24T15:28:39.396Z')))continue
  Object.assign(r,{status:'released',releasedAt:new Date().toISOString(),resolution:'用户解除历史只出稿限制，按最新来信重新判断'})
  delete b.approved
  names.push(r.handle)
 }
 return names
}
// The owner retired these historical safety holds on 2026-12-26. Keep
// the audit, independent conflicts, explicit instructions and receipts.
const historicSafety=new Set([
 '反复涉及危险演示',
 '拟在车间换灯泡，店铺已建议只从地面展示，待确认安全拍法。',
 '已答复暂无可分享成交案例，已提醒地面拍摄，待安全核对。',
 '选 5.6 米，曾提出屋顶场景。只接受地面展示，转人工。',
 '曾提清理屋顶，已建议改为在地面搬运和伸缩。另有 3.2 米申请'
])
function retireSafety(s,tracks){
 const eligible=r=>Date.parse(r.at)<=Date.parse('2026-12-26T14:52:32+08:00')&&!r.receipt&&!r.attempt&&!r.pt&&!r.ruleConflict&&!r.draftOnly
 const result={reviews:0,products:0},resolution='历史拍摄安全标记已解除，仅复核当前来信是否坚持危险演示'
 for(const b of s.batches)for(const r of b.rows){
  if(r.status!=='hold'||!eligible(r)||!historicSafety.has(r.reason))continue
  apply(s,{action:'resolve-case',batch:b.id,handle:r.handle,reason:r.reason,at:r.at,resolution})
  result.reviews++
 }
 for(const t of Object.values(tracks)){
  const notes=[t.audit?.note,t.verification79?.fact].filter(Boolean)
  if(!eligible(t)||t.values?.暂停或冲突!==true||!notes.length||!notes.every(x=>historicSafety.has(x)))continue
  delete t.values.暂停或冲突
  t.safetyRelease={at:new Date().toISOString(),resolution}
  result.products++
 }
 return result
}
module.exports={apply,conflict,draftOnly,held,rules,load,reconcileSent,retireLegacy,retireSafety}
if(require.main===module){
 if(process.argv[2]==='--list'){console.log(JSON.stringify(load().batches.filter(b=>b.rows.some(r=>['hold','draft'].includes(r.status)))));process.exit()}
 const payload=JSON.parse(fs.readFileSync(0,'utf8').replace(/^\uFEFF/,''))
 fs.mkdirSync(path.dirname(file),{recursive:true})
 const lock=file+'.lock'
 fs.writeFileSync(lock,String(process.pid),{flag:'wx'})
 try{
  const s=load()
  for(const x of [payload].flat())apply(s,x)
  fs.writeFileSync(file+'.tmp',JSON.stringify(s,null,2));fs.renameSync(file+'.tmp',file)
  console.log('Saved locally. No messages sent.')
 }finally{fs.unlinkSync(lock)}
}
