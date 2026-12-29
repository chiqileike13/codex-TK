'use strict'
const fs=require('fs'),path=require('path'),{fork}=require('child_process'),{engine,atomic}=require('./inbox.cjs')
const reader=require('./official-detail.cjs'),{data,safe}=require('./panel-data.cjs'),{file}=require('./panel-sync.cjs'),lock=path.join(engine,'official-profile.pid'),guard=require('./reliability.cjs')
function group(names){
 if(!names.length||names.length>3||!names.every(safe)||new Set(names).size!==names.length)throw Error('invalid profile group')
 return Promise.all(names.map(n=>new Promise(resolve=>{
  const child=fork(__filename,[n],{stdio:['ignore','ignore','ignore','ipc'],windowsHide:true})
  let got=false
  child.on('message',({r,url,error})=>{
   if(got)return
   got=true
   const state=data('detail-jobs',{})
   try{
    if(!r||r.n!==n)throw Error(error||'identity')
    reader.save(r,url)
    state[n]={at:new Date(),ok:true}
   }catch(e){state[n]={at:new Date(),ok:false,error:e.message.slice(0,55)}}
   atomic(file('detail-jobs'),state)
  })
  child.on('error',()=>resolve(false))
  child.on('close',()=>resolve(got))
 })))
}
if(require.main===module){
 if(process.send)reader.readOne(process.argv[2],(r,url,error)=>process.send({r,url,error}))
 else{
  if(process.env.TK_LOCAL_ONLY!=='1'||fs.existsSync(path.join(engine,'running')))throw Error('busy')
  guard.acquire(lock)
  group(process.argv.slice(2)).finally(()=>guard.release(lock))
 }
}
module.exports={group}
