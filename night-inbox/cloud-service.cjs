'use strict'
const fs=require('fs'),path=require('path'),{spawn}=require('child_process'),{engine,atomic}=require('./inbox.cjs')
const file=k=>path.join(engine,k+'.json'),base=path.join(engine,'site-worker'),status={},running=new Set(),next={}
let dirty=true,last=0
process.on("uncaughtExceptionMonitor",e=>fs.appendFileSync(base+".err",new Date().toISOString()+" "+e.code+" "+String(e.stack).slice(0,400)+"\n"))
function save(){try{atomic(file('site-worker'),{pid:process.pid,at:new Date(),status})}catch{}}
function launch(name,delay){
 if(name==='site-sync'&&fs.existsSync(path.join(engine,'site-sync-paused.json')))return false
 if(name!=='panel-server'&&fs.existsSync(path.join(engine,'creator-sync-paused.json')))return false
 if(running.has(name)||Date.now()<next[name])return false
 const p=spawn(process.execPath,[path.join(__dirname,name+'.cjs'),...(name==='panel-gaps'?['--scheduled']:[])],{windowsHide:true,stdio:'ignore',cwd:__dirname})
 running.add(name);status[name]={pid:p.pid,started:new Date()};save()
 p.once('error',()=>{})
 p.once('close',code=>{running.delete(name);status[name].exit=code;status[name].ended=new Date();next[name]=Date.now()+(code?Math.max(delay,90000):delay);if(name==='site-sync'&&code)dirty=true;save()})
 return true
}
let busy=false,scopeAt=0,scope=[],chatPending=false
next['panel-gaps']=Date.now()+360000
function pending(now){
 if(now-scopeAt>=60000){
 const gate=require('./incremental.cjs')
 const people=require('./panel-data.cjs').build().people
 chatPending=require('./panel-gaps.cjs').scheduled(people,now).length>0
 scope=people.filter(p=>gate.detail(p,now)).map(p=>({n:p.n,url:p.detail}))
 scopeAt=now
 }
 return scope
}
async function tick(){
 if(busy)return
 busy=true
 try{
 try{await fetch('http://127.0.0.1:17836/',{method:'GET',signal:AbortSignal.timeout(4000)}).then(r=>r.body.cancel())}catch(e){if(e.cause?.code==='ECONNREFUSED')launch('panel-server',60000)}
 const now=Date.now(),minute=Math.floor((now/60000+480)%1440)
 if(!fs.existsSync(path.join(engine,'running'))&&!fs.existsSync(path.join(engine,'creator-sync-paused.json'))&&minute>=550&&minute<1185){
 const candidates=pending(now)
 if(chatPending&&minute<1140&&!running.has('official-lookup')&&!running.has('official-detail'))launch('panel-gaps',360000)
 if(running.has('panel-gaps'))return
 if(candidates.some(x=>!x.url)&&!running.has('official-lookup')&&!(now<next['official-lookup']))launch('official-lookup',360000)
 if(!running.has('official-detail')&&!(now<next['official-detail'])){
 let db=JSON.parse(fs.readFileSync(file('panel-detail-stats'))),jobs=JSON.parse(fs.readFileSync(file('panel-detail-jobs')))
 if(candidates.some(x=>x.url&&(!db[x.n]?.schema||now-Date.parse(db[x.n].at)>86400000)&&!(now-Date.parse(jobs[x.n]?.at)<3600000)))launch('official-detail',3500)
 }
 }
 }finally{
 if((dirty||Date.now()-last>300000)&&launch('site-sync',12000)){dirty=false;last=Date.now()}
 busy=false;save()
 }
}
fs.watch(engine,(_,f)=>{if(f&&/^(panel-(?!detail-jobs|discovery|sample-worker|status)|review|followup).*\.json$/i.test(f))dirty=true}).on("error",()=>{dirty=true})
function start(){tick().catch(()=>{})}
setInterval(start,6500);start()

