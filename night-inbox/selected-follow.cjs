'use strict'
// Explicit, per-turn follow-ups only. This module cannot open the inbox or send.
const R=require('./reliability.cjs'),N=require('./next-action.cjs'),G=require('./creator-guide.cjs')
const {valid}=require('./inbox.cjs'),guard=require('./creator-policy-24.cjs')
const tools=require('./patrol-tools.cjs'),evidence=require('./progress-evidence.cjs')
const {reference}=require('./chat-media.cjs')
const {historyBody}=require('./reply-sync.cjs')
// Historical store invitation cards render today's price. Keep all product,
// sender, attachment and incoming fields, including creator price questions.
const messageKey=x=>clean(x.side==='out'&&x.pics?.length&&/\bOi!\s*Somos da ANBIUX\b/i.test(x.body)&&
 /\n免费样品\nR\$ [\d.,]+$/.test(x.body)?historyBody(x):x.body)
const clean=s=>String(s||'').replace(/\s+/g,' ').trim()
const matches=(s,prior)=>s===prior||s.endsWith('\n'+prior)
// Matching emoji can be the receipt of two different, completed inbound
// turns. Reconcile every occurrence before permitting a missing reference.
function separateAcks(rows,sent,prior,d){
 if(!['brief','official'].includes(d.kind)||!/^\p{Extended_Pictographic}[\p{Extended_Pictographic}\uFE0F\u200D\p{Emoji_Modifier}]*$/u.test(prior.reply))return false
 const occurrences=rows.flatMap((r,i)=>r.side==='out'&&matches(r.body||'',prior.reply)?[i]:[])
 const receipts=sent.filter(([,e])=>e.reply===prior.reply).map(([,e])=>e)
 return occurrences.length===receipts.length&&occurrences.every(i=>rows[i-1]?.side==='in')&&
  receipts.every((e,i)=>e.intent?.id&&e.intent.inbound&&e.intent.thread&&e.intent.thread===prior.intent.thread&&
   e.intent.draftHash===R.digest(e.reply)&&(!i||Date.parse(e.at)<Date.parse(receipts[i-1].at)))&&
  ['id','inbound'].every(k=>new Set(receipts.map(e=>e.intent[k])).size===receipts.length)
}
function prepare(p,state,d,now=Date.now()){
 if(!p||!d?.reason||p.thread?.n!==p.n||!p.thread?.full||!p.workflow||p.workflow.reminded||p.workflow.eligible||p.inboxPreview)return
 const rows=p.thread.rows.filter(x=>['in','out'].includes(x.side)),last=rows.at(-1)
 const separate=d.kind==='brief'&&!!d.application
 if(last?.side!=='out'||!last.body||rows.at(-2)?.side!=='in'&&!separate)return
 const ledger=Object.entries(state).filter(([,v])=>v?.handle===p.n)
 if(ledger.some(([,v])=>['pending','uncertain'].includes(v.status)))return
 const sent=ledger.filter(([,v])=>v.status==='sent'&&v.reply).sort((a,b)=>Date.parse(b[1].at)-Date.parse(a[1].at))
 const [receipt,prior]=sent[0]||[]
 if(!prior||!matches(last.body,prior.reply)||!(now>=Date.parse(prior.at))||rows.filter(r=>r.side==='out'&&matches(r.body||'',prior.reply)).length!==1&&!separateAcks(rows,sent,prior,d))return
 if(rows.at(-2)?.side!=='in'){
  const penultimate=rows.at(-2)?.body
  const display=d.priorDisplay||penultimate
  if(!separate||!penultimate||!matches(display,penultimate)||rows.at(-3)?.side!=='in'||prior.intent?.part!=='follow:'+R.digest([p.n,display])||
     prior.intent.draftHash!==R.digest(prior.reply)||sent[1]?.[1]?.reply!==penultimate||
     !/taxa estimada de publicação|views\/curtidas|views\/likes/i.test(prior.reply))return
 }
 const open=N.available(p).filter(t=>t.id&&t.expiresAt>now)
 const t=open.find(t=>t.sku===d.sku),target=N.target(p,open)
 const out=rows.filter(r=>r.side==='out').map(x=>x.body||'').concat(sent.map(([,s])=>s.reply))
 if(d.kind==='application'){
  if(open.length||d.reply||d.guide||d.sku)return
  const a=require('./sample-invite.cjs').action(p,d.lookup,now,{selected:true,prior:sent.map(([,s])=>s.reply),lead:d.lead,leadZh:d.leadZh})
  if(!a||!valid(a.reply)||guard.unsafeReply(a.reply)||/[?？]/.test(a.reply)||!N.mayRequest(p,a.reply)||
    out.some(s=>clean(s).includes(clean(a.reply)))||tools.repeatQuestion(rows,a.reply))return
  const action={...a,follow:true,reason:d.reason}
  const anchor=R.digest([p.n,receipt,prior.at,prior.reply,rows.map(x=>[x.side,messageKey(x),(x.pics||[]).map(reference)]),d.lookup,action])
  return {name:p.n,prior,receipt,action,anchor,d}
 }
 if(!open.length||p.workflow.waiting&&(d.kind!=='brief'||/\?|me avisa|me mande/i.test(d.reply)))return
 let action
 if(d.kind==='scene'){
  const fold=text=>clean(text).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  if(!t||t!==target||!/^BXG-/.test(t.sku)||!t.checks.实质双向交流||!t.checks.型号适配||!t.checks['当款 Brief']||
     t.checks.具体拍法||t.materialPending||t.values.创意===true||p.workflow.waiting||
     !rows.some(r=>r.side==='in'&&/situacao (?:do cotidiano|do dia a dia)/.test(fold(r.body)))||
     out.some(v=>/prateleira|armario|mala|organizar caixas/.test(fold(v))))return
  action={action:'reply',step:'提供日常使用示例',track:t.id,
   reply:'Pensei em uma cena para a sua ideia do dia a dia: começar com uma prateleira alta que precisa de limpeza, mostrar como a escada ajuda nessa tarefa e terminar com ela guardada. É só uma inspiração, fique à vontade para criar do seu jeito! 😊'}
 }else if(d.kind==='official'){
  action=N.plan(p,{now,exampleId:d.exampleId,spotlight:d.spotlight,verifiedPair:d.verifiedPair})
  if(d.verifiedPair!=null&&!action?.verifiedPair)return
  if(d.exampleId!=null&&action?.exampleId!==d.exampleId)return
  if(d.spotlight!=null&&(!action?.spotlight||!valid(d.spotlight.note)))return
  if(!t||action?.track!==t.id||!action.official||!N.safe(action.reply,p,action,valid,now))return
 }else{
  if(!valid(d.reply)||guard.unsafeReply(d.reply)||!N.mayRequest(p,d.reply)||require('./reply-lite.cjs').reinvite(d.reply))return
  let guide,step
  if(d.kind==='brief'){
   if(!t||t.materialPending||t.checks['当款 Brief']||!G.key(t.sku))return
   if(separate){
    const current=(p.samples||[]).filter(s=>s.stage==='待审核')
    const chosen=current.filter(s=>s.n===p.n&&s.application===d.application&&s.sku===t.sku&&s.pid===t.pid&&s.skuId)
    const size=t.sku.split('-')[1]?.replace('.',',')
    if(open.length<2||open.length!==current.length||open.filter(x=>!x.checks['当款 Brief']).length!==1||
       chosen.length!==1||!/^\d{15,23}$/.test(d.application)||!size||!d.reply.includes(size+' m')||
       /[?？]|me avisa|me mande|aprovad|confirmad|enviar a amostra/i.test(d.reply)||
       !(/^BXG-/.test(t.sku)?/inox/i.test(d.reply):/^TG-/.test(t.sku)&&/carbono/i.test(d.reply)))return
   }else if(t!==target)return
   const slug=G.key(t.sku),url=G.urls.find(u=>u.endsWith('/'+slug+'/'))
   if(!url||out.some(s=>G.hasBrief(s,t.sku)))return
   // Only a corrective reference is allowed while an earlier question is open.
   if(!separate&&(!t.checks.型号适配||p.workflow.waiting)){
    const size=t.sku.split('-')[1]?.replace('.',',')
    if(!/^(BXG|TG)-/.test(t.sku)||open.length!==1||!d.reply.includes(size+' m')||!out.some(s=>G.urls.some(u=>u.includes('/inox-')&&s.includes(u)&&u!==url)))return
   }
   guide={url};step='补当款Brief'
  }else if(d.kind==='choose'){
   if(target||open.length<2||N.plan(p,{now})?.step!=='核对商品'||!d.reply.includes('?'))return
   step='核对商品'
  }else if(d.kind==='discrepancy'){
   // A stated size absent from the shop list has no matching target by design.
   // A discrepancy question may reference only the single verified pending SKU.
   if(!t||p.tracks.filter(x=>x.stage==='待审核').length!==1||t.checks.型号适配||!/^BXG-/.test(t.sku))return
   const requested=t.sku.split('-')[1].replace('.',',')
   const choice=rows.findIndex(r=>r.side==='in'&&clean(r.body).replace('.',',')===d.stated)
   if(!['3,2','3,8','5,6'].includes(d.stated)||requested===d.stated||!d.reply.includes(d.stated+' m')||!d.reply.includes(requested+' m')||choice<0||
    rows.slice(choice+1).some(r=>r.side==='out'&&r.body.includes(d.stated+' m')&&r.body.includes(requested+' m')&&/pedido|solicitaç/i.test(r.body)||
     r.side==='in'&&clean(r.body).replace('.',',').includes(requested)))return
   step='核对申请差异'
  }else return
  const text=G.attach(d.reply,guide,valid)
  if(!text||!G.safe(text,guide,valid)||guide&&!text.includes(guide.url)||guard.unsafeReply(text))return
  action={action:'reply',reply:d.reply,guide,step,track:t?.id}
 }
 if(out.some(s=>clean(s).includes(clean(action.reply)))||tools.repeatQuestion(rows,action.reply)||evidence.answered(open,action.reply))return
 action={...action,follow:true,reason:d.reason}
 const anchor=R.digest([p.n,receipt,prior.at,prior.reply,
  rows.map(x=>[x.side,messageKey(x),(x.pics||[]).map(reference)]),
  open.map(t=>[t.id,t.pid,t.sku]).sort(),action])
 return {name:p.n,prior,receipt,action,anchor,d}
}
function recheck(p,x,state,now=Date.now()){
 const fresh=x&&prepare(p,state,x.d,now)
 if(fresh&&fresh.anchor===x.anchor&&fresh.name===x.name&&fresh.prior.reply===x.prior.reply)return fresh.action
}
module.exports={prepare,recheck}

