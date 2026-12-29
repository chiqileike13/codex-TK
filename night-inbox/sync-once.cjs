'use strict'
const {engine,read,atomic,wait}=require('./inbox.cjs'),P=require('./panel-data.cjs'),path=require('path'),fs=require('fs'),{step}=require('./panel-control.cjs')
const f=path.join(engine,'panel-all-once.json')
function run(){
 if(!process.env.TK_BOARD_STOP||process.env.TK_LOCAL_ONLY!=='1')throw Error('local session required')
 const a=P.build().people,previous=P.data('gap-run',{}),old=new Set(previous.done||[])
 const failed=P.data('all-once',{}).errors||[]
 const priority=new Set(failed.map(x=>x.n))
 const gate=require('./incremental.cjs')
 const chats=require('./panel-gaps.cjs').targets(a).map(p=>p.n)
 const profiles=a.filter(p=>p.detail&&gate.detail(p)).sort((x,y)=>+priority.has(y.n)-priority.has(x.n)||+y.stages.includes('待审核')-x.stages.includes('待审核')).map(p=>p.n)
 const status={started:new Date(),chat:0,profile:0,total:chats.length+profiles.length,errors:[],previous:old.size}
 const progress=label=>{atomic(f,status);step(label,status.chat+status.profile+status.errors.length,status.total)}
 const rest=()=>{for(;;){progress('核对同步队列');const hour=new Date(Date.now()+28800000).getUTCHours();if(hour>=9&&hour<19&&!fs.existsSync(path.join(engine,'running')))return;step('等候空闲窗口',status.chat+status.profile,status.total);wait(15000)}}
 const cp=require('child_process')
 let fail=0
 function collect(names){
  rest();progress('达人详情')
  const start=Date.now()
  cp.spawnSync(process.execPath,[path.join(__dirname,'detail-group.cjs'),...names],{windowsHide:true,stdio:'ignore'})
  for(const n of names){
  const r=P.data('detail-jobs')[n]
  if(r?.ok&&Date.parse(r.at)>=start){status.profile++;fail=0}
  else{status.errors.push({n,type:'profile',error:r?.error||'unavailable'});fail++}
  }
  progress('达人详情')
 }
 while(chats.length||profiles.length){
  if(fail<6&&profiles.length)collect(profiles.splice(0,3))
  if(!chats.length&&fail>=6)break
  if(chats.length){
   rest();let batch=chats.splice(0,3)
   const r=require('./panel-gaps.cjs').run(batch,progress)
   if(!r||r.done.length+Object.keys(r.errors).length!==batch.length)throw Error('window unavailable')
   status.chat+=r.done.length
   for(const [n,error] of Object.entries(r.errors))status.errors.push({type:'chat',n,error})
   progress('补齐会话')
  }
 }
 rest()
 if(fail<6){
  require('child_process').spawnSync(process.execPath,[path.join(__dirname,'official-lookup.cjs'),'--once-all'],{stdio:'inherit',windowsHide:true})
  const missing=new Set(a.filter(p=>!p.detail&&gate.detail(p)).map(p=>p.n))
  const found=P.build().people.filter(p=>missing.has(p.n)&&p.detail).map(p=>p.n)
  status.total+=found.length
  while(found.length&&fail<6)collect(found.splice(0,3))
  const retry=status.errors.filter(x=>x.type==='profile'&&['read-error','unavailable','videos-not-ready','incomplete'].includes(x.error))
  if(fail<6&&retry.length){
   status.errors=status.errors.filter(e=>!retry.includes(e))
   const list=retry.map(x=>x.n)
   while(list.length&&fail<6)collect(list.splice(0,3))
   status.errors.push(...list.map(n=>({n,type:'profile',error:'retry-pending'})))
  }
 }
 status.noLink=P.build().people.filter(p=>!p.detail&&gate.detail(p)).length;status.remaining=profiles.length;status.end=new Date();progress('本轮结束')
 if(status.errors.length||status.remaining||status.noLink)process.exitCode=1
}
module.exports={run}

