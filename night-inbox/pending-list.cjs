'use strict'
// Read only the current shop's displayed application groups. No detail requests.
function capture(){
 const groups=[]
 for(const tr of document.querySelectorAll('tr')){
  if(!tr.getClientRects().length||tr.cells.length<=4||!tr.querySelector('td'))continue
  let f=tr[Object.keys(tr).find(k=>k.startsWith('__reactFiber'))],r
  for(let j=0;f&&j<16;j++,f=f.return)if(f.memoizedProps?.record){r=f.memoizedProps.record;break}
  if(!r?.apply_ids||!Array.isArray(r.apply_infos))return null
  groups.push({n:r.name,count:r.apply_count,ids:r.apply_ids,more:r.has_more,
   items:r.apply_infos.map(x=>({id:x.apply_id,pid:x.product_id,skuId:x.sku_id,title:x.product_title,
    spec:x.sku_desc,price:x.sku_price?.formatted_price,commission:x.commission_rate,
    stock:x.sku_stock,unlimited:x.no_limit_quantity,sourceCode:x.source_type,format:x.fulfillment_content_type,
    status:x.curr_status,remaining:x.expired_in,created:x.create_time}))})
 }
 return groups
}
function check(ok){if(!ok)throw Error('样品申请ID、达人或状态不一致，保留上次完整数据')}
function decode(row,group){
 const qty=Number(row.at(-1).match(/(\d+)\s*条申请/)?.[1]||parseInt(row.at(-1)))
 check(row.length===9&&group&&/^[\w.]+$/.test(group.n)&&row[2].split('\n').includes(group.n)&&!group.more)
 return verifyGroup(group,qty)
}
function verifyGroup(group,qty){
 check(group&&/^[\w.]+$/.test(group.n)&&!group.more)
 const {n,items,ids}=group
 check(qty>0&&+group.count===qty&&ids?.length===qty&&items?.length===qty&&new Set(ids).size===qty)
 for(const it of items){
  check([it.id,it.pid,it.skuId].every(v=>typeof v==='string'&&/^\d{15,23}$/.test(v)))
  check(ids.includes(it.id)&&+it.status===10&&it.title?.trim()&&!it.title.includes('\n'))
 }
 check(new Set(items.map(x=>x.id)).size===qty)
 return {n:n.toLowerCase(),items}
}
function verify(groups,count){
 const ids=new Set(),names=new Set()
 for(const g of groups){
  check(!names.has(g.n));names.add(g.n)
  for(const x of g.items){check(!ids.has(x.id));ids.add(x.id)}
 }
 check(ids.size===count)
 return ids.size
}
function format(it){
 const ms=Number(it.remaining),days=Math.floor(ms/86400000)
 const deadline=ms>0?'剩余 '+(days?days+' 天':Math.ceil(ms/3600000)+' 小时'):''
 const source=({0:'公开合作',1:'定向合作'})[it.sourceCode]||''
 return {deadline,source}
}
function legacy(items){
 return ['商品','佣金','商品库存','申请渠道','发布要求',...items.flatMap(it=>{
  const {deadline,source}=format(it)
  return [it.title,deadline,it.price&&'价格： '+it.price,it.spec&&'SKU：',it.spec,it.unlimited?'样品数量：不限':'',
   it.commission!=null?Number(it.commission)/100+'%':'',it.stock,source]
 })].filter(x=>x!=null&&x!=='').join('\n')
}
// Compact product index for older long-running panel servers.
function withIndex(live,snapshot){
 if(!snapshot?.pendingRecords)return live
 const products=Object.create(null)
 const groups=snapshot.pendingRecords.map(({n,items})=>[n,items.map(it=>{
  products[it.pid]=it.title
  return [it.id,it.pid,it.skuId]
 })])
 return {...live,pendingIndex:{at:snapshot.at,products,groups}}
}
module.exports={capture,decode,verifyGroup,verify,format,legacy,withIndex}
