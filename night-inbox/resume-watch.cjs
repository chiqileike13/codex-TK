'use strict'
const fs=require('node:fs'),path=require('node:path'),{engine,read,wait}=require('./inbox.cjs')
const url='http://127.0.0.1:17836'
function action(panel,id,ledger){
 if(panel.stopping||panel.stopped||ledger?.end)return 'stop'
 if(panel.id!==id||panel.type!=='threads')return 'stop'
 if(!panel.ended)return 'wait'
 return panel.ok?'stop':'resume'
}
async function request(endpoint,body){
 const response=await fetch(url+endpoint,{signal:AbortSignal.timeout(15000),redirect:'error',...body?{method:'POST',headers:{Origin:url,'Content-Type':'application/json'},body:JSON.stringify(body)}:{}})
 if(!response.ok)throw Error('panel '+response.status)
 return response.json()
}
async function watch(){
 let id=process.argv[2],retries=0,offline=0
 if(!/^[a-f0-9-]{36}$/.test(id))throw Error('id')
 const state=path.join(engine,'panel-resume-local.json'),marker=path.join(engine,'sync-once.request')
 for(;;){
 wait(60000)
 let p
 try{p=await request('/sync-state');offline=0}catch{if(++offline>30)return;continue}
 const a=action(p,id,fs.existsSync(state)?read(state):null)
 if(a==='stop')return
 if(a!=='resume'||fs.existsSync(path.join(engine,'running')))continue
 if(++retries>3)return
 fs.writeFileSync(marker,'resume',{flag:'wx'})
 try{
 await request('/sync',{type:'threads'})
 const next=await request('/sync-state')
 if(next.type!=='threads'||!next.id||next.id===id)return
 id=next.id
 }catch{if(fs.existsSync(marker)&&fs.readFileSync(marker,'utf8')==='resume')fs.unlinkSync(marker)}
 }
}
module.exports={action}
if(require.main===module)watch().catch(()=>{process.exitCode=1})
