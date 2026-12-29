'use strict'
function hasReply(row){
 if(row.side!=='in'||row.automated||row.system||row.card)return false
 const body=String(row.body||'').trim()
 if(/^(?:免费样品(?:申请|$|\s)|商品已添加到橱窗|在达人回复之前|无法提供超过|平台提醒|你已经连续|\[图片|\[商品卡)/.test(body))return false
 return !!body||!!row.imageMeaning
}
function prioritize(p){
 const pending=p.samples.filter(x=>x.stage==='待审核')
 if(!pending.length)return
 const orders=p.orders.filter(o=>o.valid&&!o.refund&&['待确认','已结算'].includes(o.status))
 if(!orders.length||!p.thread?.rows?.some(hasReply))return
 // A staff decision or a closed duplicate stays independent of the ranking.
 if([p.advice,p.approval].some(a=>['D','H'].includes(a?.decision)||a?.decision==='B'&&a===p.approval))return
 const count=new Set(orders.map(o=>o.id)).size
 const reason='本店有效出单 '+count+' 笔，达人已回复并申请免费样品。'
 const detail=p.advice?.decision==='A'?p.advice.reason:''
 const key=pending.map(x=>x.pid).sort().join(',')
 p.advice={...(p.advice||{}),decision:'A',key,sku:p.advice?.sku||[...new Set(pending.map(x=>x.sku).filter(Boolean))].join(' / '),shopPriority:true,reason:detail?.startsWith(reason)?detail:reason+(detail||'待人工审核。')}
 p.next=p.advice.reason
 if(p.creative&&!p.draftReview){delete p.creative.draft;p.creative.stage='本店出单优先 · 待人工审核'}
 p.tags=[...new Set([...(p.tags||[]),'本店出单','优先复核'])]
}
module.exports={prioritize,hasReply}
