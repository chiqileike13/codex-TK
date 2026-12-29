'use strict'
const {engine,atomic}=require('./inbox.cjs'),P=require('./panel-data.cjs'),path=require('path'),fs=require('fs'),cp=require('child_process')
const root='https://anbiux-br-creator-board.afloatbaton9.chatgpt.site'
const digest=x=>require('crypto').createHash('sha256').update(JSON.stringify(x)).digest('hex')
const read=k=>{try{return JSON.parse(fs.readFileSync(path.join(engine,k+'.json')))}catch{return {}}}
const save=(k,v)=>atomic(path.join(engine,k+'.json'),v)
function snapshot(){
 const d=P.build()
 d.inbox={counts:d.inbox.counts,at:d.inbox.at};d.job=''
 for(const p of d.people){
 for(const k of ['inboxPreview','thread','logs','op','touch','watch','profile','communication','question','detail','avatar','reviewReason','manualTags','draftReview'])delete p[k]
 p.profile={};p.thread={rows:[]}
 for(const t of p.tracks||[]){delete t.audit;t.values=Object.fromEntries(Object.entries(t.values||{}).filter(([k,v])=>typeof v==="boolean"||typeof v==="number"))}
 }
 for(const k of ['inboxReview','manual','why','issues','followup','skip','batchReceipt','platform','note','stats','missing','receiptPending','usage','latestUsage'])delete d.report[k]
 return JSON.parse(JSON.stringify(d,(k,v)=>{
 if(/^(?:body|message|pics|raw|auth|authorization|authCode|code|token|cookie|chat|chatText|lastInbound|lastOutbound|conversation|messageText|secret|password|evidence|original|incoming|outgoing|contactInfo|detail)$/i.test(k))return
 if(typeof v==='string'){
 if(/https?:\/\//i.test(v)&&!/^https:\/\/(?:www\.|vt\.|vm\.)?tiktok\.com\/[^?\s]+$/.test(v)&&k!=='intro')return ''
 if(/(?:access_token|signature|shop_id|sessionid|[?&]token)=|#[\w+/=-]{30,}|[\w.-]+@[\w.-]+\.\w+/i.test(v))return ''
 }
 return v
 }))
}
function delta(d,prior){
 const {people,...meta}=d,hashes={},changed=[]
 for(const p of people){const h=digest(p);hashes[p.n]=h;if(h!==prior.hashes?.[p.n])changed.push(p)}
 const keys=people.map(p=>p.n),m=digest([meta,keys])
 return {state:{hashes,m},payload:{keys,changed,rev:prior.rev,meta:m===prior.m?undefined:meta}}
}
async function run(verify=false){
 if(fs.existsSync(path.join(engine,'creator-sync-paused.json'))||fs.existsSync(path.join(engine,'site-sync-paused.json')))return
 const token=cp.execFileSync(path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-Command',"$s=Get-Content -LiteralPath \"$HOME/Documents/ANBIUX-BR/nightly/engine/site-access.dpapi\"|ConvertTo-SecureString;[System.Net.NetworkCredential]::new('',$s).Password"],{encoding:'utf8',windowsHide:true}).trim()
 const call=async(route,body)=>{let r=await fetch(root+route,{headers:{'OAI-Sites-Authorization':'Bearer '+token,'X-Board':'1','Content-Type':Buffer.isBuffer(body)?'image/jpeg':'application/json'},redirect:'manual',signal:AbortSignal.timeout(60000),method:body?'POST':'GET',body:Buffer.isBuffer(body)?body:JSON.stringify(body)})
 if(!r.ok||!r.headers.get('content-type')?.includes('json'))throw Error('HTTP '+r.status)
 return r.json()}
 const {rev}=await call('/revision')
 let prev=read('site-index')
 if(!prev.rev||prev.rev!==rev)prev={rev}
 let d=snapshot(),{state,payload}=delta(d,prev)
 if(payload.changed.length||payload.meta){
 const a=await call('/sync',payload)
 if(!a.rev||a.count!==d.people.length)throw Error('count')
 save('site-index',{...state,rev:a.rev})
 }
 const report={at:new Date(),total:d.people.length,changed:payload.changed.length,details:d.people.filter(p=>p.creatorDetail?.schema===2).length}
 if(verify){const x=await call('/data');if(digest(x.people)!==digest(d.people))throw Error('verification');report.verified=true}
 save('site-status',report);save('site-error',{at:new Date(),error:null});console.log(report)
 const images=read('site-images')
 let count=0
 for(const p of d.people)for(const v of p.creatorDetail?.videos||[]){
 if(!/^\d{15,23}$/.test(v.id)||images[v.id]||!v.cover||count>=10)continue
 const f=path.join(engine,'media',v.id+'.jpg')
 if(fs.existsSync(f)){await call('/media/'+v.id,fs.readFileSync(f));images[v.id]=true;save('site-images',images);count++}
 }
}
module.exports={run,delta,snapshot}
if(require.main===module)run(process.argv.includes('--verify')).catch(e=>{const error=String(e.message).slice(0,80);console.error(error);save('site-error',{error,at:new Date()});process.exitCode=1})

