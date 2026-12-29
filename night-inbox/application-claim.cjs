'use strict'
// Reconcile only a new self-report after application guidance. The panel may
// display a new pending row only with all IDs captured from a single record.
const guides=require('./creator-guide.cjs'),ext=require('./creator-policy-24.cjs')
const clean=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ').trim()
const notice=/^(?:(?:oi|ola|ok|sim|bom dia|boa tarde|boa noite)[,!. ]+)?(?:eu )?(?:ja )?(?:(?:solicitei|pedi|fiz (?:a solicitacao|o pedido))|acabei de (?:solicitar|pedir|fazer (?:a solicitacao|o pedido)))(?: (?:uma |a |de |da |de uma )?amostra(?: gratis| gratuita)?)?(?: agora)?(?:[,!. ]+(?:muito )?obrigad[oa])?[!., \p{Extended_Pictographic}\uFE0F]*$/u
function reported(p){
 if(!p?.n||!p.workflow||p.n!==p.thread?.n||!p.thread.full||p.thread.draft||p.thread.failed||p.reviewHold||p.draftOnly||
    p.samples?.length||p.workflow.conflict||p.workflow.declined||p.workflow.life||p.creative?.stage==='暂停联系'||
    p.tracks?.some(t=>t.stage!=='待确认商品'||t.application||t.pid||t.sku||t.incompatible||t.values?.暂停或冲突||t.values?.意愿===false||t.values?.型号===false))return false
 const rows=p.thread.rows.filter(x=>['in','out'].includes(x.side))
 const i=rows.findLastIndex(r=>r.side==='out'),incoming=rows.slice(i+1)
 if(i<0||!incoming.length||incoming.some(r=>!r.body||r.image||r.pics?.length)||!notice.test(clean(incoming.map(r=>r.body).join(' '))))return false
 const flags=ext.situation(rows)
 if(flags.has(29)||flags.has(34)||ext.repeatedRisk(rows))return false
 const earlier=rows.slice(0,i+1)
 if(earlier.some(r=>r.side==='in'&&/(?:免费样品申请|\b(?:ja solicitei|pedi a amostra|solicitei|ja pedi|fiz (?:o pedido|a solicitacao)|sem interesse|desisti|nao me mande|nao quero)\b)/.test(clean(r.body))))return false
 return earlier.some(r=>r.side==='out'&&require('./sample-invite.cjs').guided(r.body))
}
const id=x=>typeof x==='string'&&/^\d{15,23}$/.test(x)
const current=(at,now,duration)=>now>=Date.parse(at)&&now-Date.parse(at)<duration
function match(p,q,catalog,now=Date.now()){
 if(!reported(p)||q?.n!==p.n||q.tab!=='全部'||q.loaded!==true||q.hit!==true||q.empty!==false||q.candidates!==1||q.stage!=='待审核'||!q.title||!current(q.at,now,20*60000))return
 const products=catalog.filter(x=>x.title===q.title)
 if(products.length!==1)return
 const {pid,sku,title}=products[0]
 if(!id(pid)||!guides.key(sku)||q.pid!=null&&q.pid!==pid)return
 const all=[q.pid,q.skuId,q.application]
 if(all.some(x=>x!=null)&&!all.every(id))return
 return {n:p.n,at:q.at,stage:q.stage,sku,pid,title,skuId:q.skuId,application:q.application,source:'按账号核实 · 免费样品全部页'}
}
function visible(record,snapshotAt,other,now=Date.now()){
 if(!record||record.stage!=='待审核'||!record.n||!record.title||!guides.key(record.sku)||![record.pid,record.skuId,record.application].every(id)||
   !(Date.parse(record.at)>Date.parse(snapshotAt))||!current(record.at,now,24*3600000)||
   other.some(x=>x.n===record.n&&(x.application===record.application||x.pid===record.pid||x.title===record.title)))return
 return {...record}
}
function confirm(p,q,catalog,now=Date.now()){
 const verified=match(p,q,catalog,now)
 if(!verified)return
 const key=guides.key(verified.sku)
 const sent=p.thread.rows.filter(r=>r.side==='out').map(r=>r.body||'')
 if(!sent.some(text=>text.includes('https://anbiux-br.pages.dev/'+key+'/')))return
 const m=verified.sku.match(/^(BXG|TG)-(\d\.\d)(?:-[A-Z])?$/)
 const product=clean(verified.title)
 if(!m||!product.includes('escada')||!product.includes(m[2].replace('.',','))&&!product.includes(m[2])||!product.includes(m[1]==='BXG'?'inox':'carbono'))return
 const creator=p.thread.rows.filter(r=>r.side==='in').map(r=>clean(r.body))
 // Use concrete plans only when the creator already mentioned both places.
 const places=creator.some(t=>/\b(?:casa|lar)\b/.test(t)&&/\bloja\b/.test(t)&&/organi/.test(t)&&!/\b(?:nao|desisti)\b/.test(t))
 const sku=(m[1]==='BXG'?'inox':'aço carbono')+' de '+m[2].replace('.',',')+' m'
 const pt='Conferi no TikTok Shop que seu pedido da escada de '+sku+' está em análise. 😊'
 const zh='我在 TikTok Shop 核实了，你的 '+m[2]+' 米'+(m[1]==='BXG'?'不锈钢':'碳钢')+'梯样品申请正在审核。'
 return {action:'reply',reply:pt+(places?' Já anotei sua ideia de mostrar como ela ajuda na organização em casa e na sua loja.':'')+' A equipe avalia cada pedido manualmente.',
  zh:zh+(places?' 已记下你用梯子展示家庭和店铺收纳的想法。':'')+' 每份申请都由团队人工审核。',reason:'已核准申请记录及当款 Brief，沿用已聊信息，不重复询问',verified}
}
module.exports={reported,match,visible,confirm}
