'use strict'
// Offline projection of a single reconciled send window. No browser, sender, or approval calls.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto')
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const steps=['当款待审核','实质双向交流','型号适配','当款 Brief','具体拍法','无冲突或暂停']
const short=['待审申请','双向交流','型号','当款 Brief','具体拍法','解除冲突']
function receipts(events){
 const senders=new Map(),ids=new Map()
 for(const e of events){
  if(e.status!=='sent'||!e.verified||!e.threadSynced)continue
  if(!e.id||!e.reply||!/^[\w.]{1,64}$/.test(e.name))throw Error('invalid receipt')
  if(ids.has(e.id)){
   if(ids.get(e.id).name!==e.name||ids.get(e.id).reply!==e.reply)throw Error('receipt collision')
   continue
  }
  ids.set(e.id,e)
  if(!senders.has(e.name))senders.set(e.name,[])
  senders.get(e.name).push(e)
 }
 return senders
}
function verify(p,events){
 if(!p?.thread?.full||p.thread.failed||p.thread.n&&p.thread.n!==p.n)throw Error('incomplete conversation')
 let cursor=-1
 for(const e of events){
  cursor=p.thread.rows.findIndex((r,j)=>j>cursor&&r.side==='out'&&r.body===e.reply)
  if(e.name!==p.n||cursor<0)throw Error('outgoing mismatch')
 }
 return true
}
function anchor(p){
 return hash([p.n,p.thread.rows.map(x=>[x.side,x.body,x.pics?.length]),p.inboxPreview?.text,
  (p.samples||[]).map(x=>[x.application,x.pid,x.sku,x.stage]).sort()])
}
function project(p,note={}){
 const ok=note.key===anchor(p),wf=p.workflow||{}
 const pending=(p.tracks||[]).filter(t=>t.stage==='待审核')
 const sku=pending.map(t=>{
  const flags=steps.map(k=>t.checks?.[k]===true)
  const missing=short.filter((_,i)=>!flags[i])
  if(!t.routes?.length)missing.push('达标证据')
  if(t.deferred)missing.unshift('先履约')
  if(t.applicationExpired)missing.unshift('申请期限待核')
  if(wf.conflict||p.reviewHold)missing.unshift('有冲突')
  const ready=!!(t.recommended&&!missing.length&&t.sku&&t.pid)
  const s=p.samples.find(s=>s.pid===t.pid&&s.sku===t.sku&&s.stage===t.stage)
  const brief=require('./creator-guide.cjs').key(t.sku)
  const k=brief?p.thread.rows.findIndex(x=>x.side==='out'&&new RegExp('/'+brief+'(?:-b)?/').test(x.body)):-1
  const turns=steps.map((_,i)=>[null,t.proof?.双向交流,t.proof?.型号,k>=0?[k]:null,t.proof?.创意,null][i]?.map(v=>v+1))
  return {sku:t.sku||'待核款式',application:s?.application,flags,missing,turns,ready,routes:t.routes||[],
   filled:t.inferred||[],official:t.official?.summary,expired:!!t.applicationExpired,rate:t.official?.rate}
 })
 const approved=sku.filter(t=>t.ready)
 const active=p.samples.filter(s=>['已发货','待发货','处理中','已完成'].includes(s.stage))
 const group=approved.length?'建议通过':active.length||wf.life?'履约复盘':wf.conflict||p.reviewHold?'规则冲突':
  sku.some(t=>!t.expired&&t.flags.every(Boolean))?'待补证据':sku.length?'待补流程':
  ok&&note.closed?'当款结束':'未匹配申请'
 const focus=approved[0]||sku.find(t=>t.flags.every(Boolean))||sku[0]
 const next=approved.length?'主管人工审批':wf.conflict?'核对冲突':ok&&note.next||focus?.missing[0]||wf.type||'核对申请'
 const rate=focus?.rate??parseFloat(p.creatorDetail?.cooperation?.预计发布率)
 const works=(p.works||[]).filter(x=>x.verified&&x.author===p.n).map(x=>({type:x.category||x.product||'品类待核',likes:x.likes}))
 return {n:p.n,group,sku,active:active.map(s=>[s.sku,s.stage]),next,memo:ok?note.memo||'':'',product:ok?note.product:'',
  stale:!!note.key&&!ok,threadAt:p.thread.at,last:p.thread.rows.findLastIndex(x=>x.side==='in')+1,
  latest:p.thread.rows.findLast(x=>['in','out'].includes(x.side))?.side==='in',
  fans:p.fans??null,avg:p.avg??null,rate:Number.isFinite(rate)?rate:null,detailAt:p.creatorDetail?.at,
  works,sourceAt:ok?note.turns:undefined,audit:ok?note.audit:undefined}
}
// A changed conversation invalidates its notes. Only retain a delivered fact
// when its exact private receipt and the outgoing message still agree.
function history(p,audit,records,seen){
 const at=audit?.status==='已发送'?audit.at:audit?.contactAt
 if(!at||!p.thread?.full||p.thread.failed)return
 const matches=records.filter(r=>r.handle===p.n&&r.status==='sent'&&r.at===at&&r.receipt&&r.pt)
 if(matches.length!==1)return
 const r=matches[0],v=seen[r.receipt]
 if(v?.handle!==p.n||v.status!=='sent'||v.reply!==r.pt)return
 if(p.thread.rows.filter(row=>row.side==='out'&&row.body===r.pt).length!==1)return
 return {status:'已发送',at,historical:true}
}
// Keep the original batch and its denominators. Only replace the live
// description if there is a second, distinct, reconciled outbound receipt.
function afterContact(original,p,record,seen,claim){
 if(original.n!==p.n||record.handle!==p.n||original.group!=='未匹配申请'||
    !(Date.parse(record.at)>Date.parse(original.audit?.contactAt))||
    !history(p,{status:'已发送',at:record.at},[record],seen)||!record.direction||p.inboxPreview)return
 const last=p.thread.rows.findLast(x=>['in','out'].includes(x.side))
 if(last?.side!=='out'||last.body!==record.pt)return
 if(p.samples.length&&(!claim?.application||claim.n!==p.n||p.samples.length!==1||
    !p.samples.some(s=>s.application===claim.application&&s.stage==='待审核'&&s.sku===claim.sku&&s.pid===claim.pid)))return
 const current=project(p)
 if(p.samples.length&&!current.sku.some(t=>t.application===claim.application))return
 const sku=current.sku[0]
 return {...original,sku:current.sku,threadAt:current.threadAt,last:current.last,sourceAt:[current.last],
  next:sku?(current.next==='型号'?'等当款型号确认':current.next):'等待新进展',memo:(sku?sku.sku+' · ':'')+record.direction,latest:false,
  audit:{...original.audit,respondedAt:record.at,checkedAt:sku?claim.at:undefined}}
}
function load(file){
 const c=require('./inbox.cjs'),P=require('./panel-data.cjs')
 if(!/^[a-zA-Z0-9_-]+\.json$/.test(file))throw Error('batch filename')
 const read=x=>c.read(path.join(c.engine,x)),b=read(file)
 const begin=Date.parse(b.started),end=Date.parse(b.ending)
 if(!(begin<=end&&end-begin<86400000))throw Error('invalid window')
 const files=fs.readdirSync(c.engine).filter(x=>/^manual-\d+\.json$/.test(x)&&+x.slice(7,-5)>=begin-1000&&+x.slice(7,-5)<=end).sort()
 const map=receipts(files.flatMap(x=>read(x).events)),names=[...map.keys()],sent=[...map.values()].flat().length
 if(!names.length||files.length!==b.runs||sent!==b.sent||names.length!==b.uniq)throw Error('batch counts changed')
 const seen=read('seen.json'),d=P.build({names})
 if(d.people.length!==map.size)throw Error('missing person')
 for(const p of d.people){
  verify(p,map.get(p.n))
  for(const e of map.get(p.n))if(seen[e.id]?.status!=='sent'||seen[e.id].handle!==p.n)throw Error('ledger mismatch')
 }
 return {d,file,map,begin,end,sent,seen}
}
function run(file){
 const {d,map,begin,end,sent,seen}=load(file),c=require('./inbox.cjs')
 const notes=require('./panel-data.cjs').data('cohort-notes',{})[file]||{}
 let records
 const rows=d.people.map(p=>{
  const row=project(p,notes[p.n])
  if(row.stale){
   records??=require('./review.cjs').load().batches.filter(b=>b.source==='规则内直接跟进').flatMap(b=>b.rows)
   row.audit=history(p,notes[p.n]?.audit,records,seen)
   row.memo=p.inboxPreview||row.latest?'有新来信，先前跟进结论已失效':'资料有变化，先前跟进结论已失效'
   row.next=p.inboxPreview||row.latest?'核对新来信':'重新核对'
  }
  return {...row,receipts:map.get(p.n).length}
 })
 const counts={}
 for(const r of rows)counts[r.group]=(counts[r.group]||0)+1
 const progress=require('./progress-sweep.cjs').project(d)
 const summary={people:rows.length,sent,counts,applications:progress.rows.length,filled:progress.summary.filled,
  inferred:progress.rows.reduce((a,r)=>a+Object.keys(r.inferred).length,0),stale:rows.filter(x=>x.stale).length}
 if(progress.summary.recommended!==(counts.建议通过||0))throw Error('gate mismatch')
 const data={begin,end,pendingAt:d.pendingAt,activeAt:d.at,summary,rows}
 const template=fs.readFileSync(path.join(__dirname,'cohort.html'),'utf8')
 const dir=c.engine,out=path.join(dir,'cohort-review.html')
 const key=hash([template,data,progress]),state=path.join(dir,'panel-cohort.json')
 if(fs.existsSync(state)&&c.read(state).key===key&&fs.existsSync(out))return {...summary,unchanged:true}
 data.at=new Date()
 if(template.split('/*REVIEW_DATA*/').length!==2)throw Error('missing template marker')
 const html=template.replace('/*REVIEW_DATA*/',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
 const tmp=out+'.'+process.pid+'.tmp'
 try{fs.writeFileSync(tmp,html,{flag:'wx'});fs.renameSync(tmp,out)}finally{fs.rmSync(tmp,{force:true})}
 c.atomic(state,{key,...data,progress:progress.rows})
 return summary
}
module.exports={steps,receipts,verify,anchor,project,load,run,history,afterContact}
if(require.main===module)console.log(JSON.stringify(run(process.argv[2])))
