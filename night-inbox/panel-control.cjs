'use strict'
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto')
function session(engine,type){
 const id=randomUUID(),flag=path.join(engine,'sync-stop-'+id)
 const state={id,type,started:Date.now(),done:0,total:null,label:'准备读取',stopping:false}
 return {state,flag,stop(key){
 if(key!==id||state.ended)return false
 fs.writeFileSync(flag,'1');state.stopping=true;return true
 },end(ok){
 const stopped=fs.existsSync(flag+'.ack')
 Object.assign(state,{ended:Date.now(),ok:!!ok&&!stopped,stopped,stopping:false})
 for(const f of [flag,flag+'.ack'])fs.rmSync(f,{force:true})
 return stopped
 }}
}
function step(label,done=0,total=null){
 const flag=process.env.TK_BOARD_STOP
 if(!flag)return
 if(fs.existsSync(flag)){fs.writeFileSync(flag+'.ack','1');throw Error('panel-sync-cancelled')}
 if(label)console.log('BOARD_PROGRESS '+JSON.stringify({label,done,total}))
}
function showcase(rows=[]){
 const platform=rows.filter(r=>r.side==='system'&&/^商品已添加到橱窗/.test(r.body||''))
 const declarations=rows.filter(r=>r.side==='in'&&/vitrine/i.test(r.body||'')&&!/[?？]|não |nao |ainda vou|como |retirei|removi/i.test(r.body)&&/\b(adicionei|coloquei|inclu[ií]|adicionei|j[aá] est[aá])\b.{0,50}vitrine/i.test(r.body))
 const list=platform.length?platform:declarations
 return {status:platform.length?'平台有添加记录':declarations.length?'达人自述已添加':'暂无添加证据',count:list.length,at:list.at(-1)?.time||''}
}
function counts(v,paused){
 const pp=v.people,valid=pp.filter(p=>require('./incremental.cjs').detail(p))
 return {paused,messages:(v.inbox?.counts||[]).join(' · ')||'暂无记录',profiles:valid.length+' 人待更新'+(paused?' · 已暂停':''),threads:require('./panel-gaps.cjs').targets(pp).length+' 人待补',samples:pp.reduce((n,p)=>n+p.samples.length,0)+' 条申请记录',content:pp.reduce((n,p)=>n+(p.tracking||[]).reduce((k,t)=>k+(t.items?.length||0),0),0)+' 条作品',sales:new Set(pp.flatMap(p=>p.orders.map(o=>o.id)).filter(Boolean)).size+' 笔订单'}
}
function backgroundAllowed(now=Date.now()){
 const d=new Date(now+28800000),m=d.getUTCHours()*60+d.getUTCMinutes()
 return m>=550&&m<1185
}
function patrolSnapshot(report,previous){
 const {list,sources,gap}=report
 if(gap||!list||!Number.isInteger(sources?.unread)||!Number.isInteger(sources.unanswered))return null
 const rows=list.filter(x=>x.sources?.includes('未回复')).map(({name,preview,stamp,unread})=>({n:name,preview,stamp,unread}))
 if(rows.length!==sources.unanswered||new Set(rows.map(x=>x.n)).size!==rows.length)return null
 return {at:new Date(),counts:['未读（'+sources.unread+'）','未回复（'+sources.unanswered+'）'],menu:'未回复',rows,filtered:false,complete:true,samples:previous?.samples}
}
module.exports={session,step,showcase,counts,backgroundAllowed,patrolSnapshot}
module.exports.background=v=>!!v.active&&!v.draft&&!v.query&&v.visible!==false
module.exports.snapshot=(raw,previous)=>{
 if(raw.gap||!raw.counts||new Set(raw.rows.map(r=>r.name)).size!==raw.rows.length||
 raw.rows.filter(r=>r.sources?.includes('未读')).length!==raw.counts.unread)return null
 return patrolSnapshot({list:raw.rows,sources:raw.counts},previous)
}
module.exports.reasonFor=code=>{
 if(code==='patrol-priority')return '临近夜班巡检，已保留完整快照。下次同步将核对并复用未变化的近期分页。'
 if(code==='receipt-not-visible')return '已发送，等原会话显示回执后再同步'
 if(code==='no-visible-history')return '平台暂未显示聊天记录'
 const known={'identity-timeout':'达人账号核对超时','chat-not-ready':'会话尚未加载','gap':'聊天历史衔接不完整','partial':'历史记录尚未读全','unread-incomplete':'未读名单数量不符','list-incomplete':'未回复名单数量不符','hidden':'聊天窗口未显示','tab-hidden':'未能切回聊天窗口','busy':'聊天窗口正忙','draft':'请先处理现有草稿','wrong-shop':'店铺身份不符','EEXIST':'其他同步正在执行','page-timeout':'页面响应超时','empty-thread':'会话暂未显示'}
 if(Object.hasOwn(known,code))return known[code]
 if(/^(请打开|请清空|订单|请先|样品|申请分页|数量不符|内容未|未读全|会话未完成)/.test(code))return code.slice(0,72)
 return /cli-|session-timeout|target-stale|CLI/.test(code)?'紫鸟页面连接异常，重试后仍未完成':'读取未完成，已保留旧数据'
}
