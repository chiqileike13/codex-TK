'use strict'
const inScope=s=>['已发货','处理中','已完成'].includes(s.stage)
function guide(s){
 const sku=s.sku||'',t=s.title||''
 const key=require('./creator-guide.cjs').key(sku)
 const script=/iPad/i.test(t)?'先拍手持看教程，再切到支架解放双手，最后特写闪粉和笔槽。':/MacBook/i.test(t)?'裸机与装壳效果对比，近拍上下壳安装，再展示接口和开合。':'可自由展示折叠收纳、搬运或使用场景，遵循说明并注意安全。'
 return {brief:key?'https://anbiux-br.pages.dev/'+key+'/':null,script}
}
function track(p,rows){
 const samples=p.samples.filter(inScope)
 if(!samples.length)return []
 return samples.map(s=>{
 const r=rows.find(x=>x.id===s.application)||(!s.application&&rows.find(x=>x.n===p.n&&x.pid===s.pid&&x.stage===s.stage))
 const items=(r?.items||[]).map(v=>{
 const orders=p.orders.filter(o=>o.valid&&o.content===v.id)
 return {...v,cover:/^\/(media|covers)\/\d+$/.test(v.cover)?v.cover:null,url:v.type==='视频'?'https://www.tiktok.com/@'+p.n+'/video/'+v.id:null,valid:new Set(orders.map(o=>o.id)).size,same:new Set(orders.filter(o=>o.pid===s.pid).map(o=>o.id)).size}
 })
 const submitted=!items.length&&samples.length===1&&p.profile.stage==='video'&&/^https:\/\/(vt|vm|www)\.tiktok\.com\//.test(p.profile.url||'')?p.profile.url:null
 const live=items.some(v=>v.type==='直播'),sold=items.some(v=>v.valid>0),reported=items.some(v=>Number(v.orders)>0)
 const published=!!(submitted||items.length),state=submitted?'已交链接待核':sold?'已出单':reported?'订单待核':published?'未出单':!r||r.error||s.stage==='已完成'?'待核实':s.stage==='已发货'?'在途':'待发布'
 const next=({'在途':'先确认签收，暂不催发。','待发布':'确认拍摄进度和发布时间，需要灵感时提供拍摄指南。','已交链接待核':'核对已交作品及挂车，讨论补拍，不重复催首发。','待核实':'核实作品或直播链接，暂不催发。','已出单':'复盘成交片段，讨论下一条。有追加需求可引导申请，交人工审核。','订单待核':'核实联盟订单状态，再讨论追加寄样。','未出单':live?'复盘直播演示和挂车，尝试分段讲解，先优化再谈追加样品。':'调整开头、实拍和挂车，先优化现有作品再谈追加样品。'})[state]
 return {sku:s.sku||s.pid,stage:s.stage,application:r?.id,published,submitted,state,next,items,...guide(s)}
 })
}
module.exports={track,inScope}
