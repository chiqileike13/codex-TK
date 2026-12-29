'use strict'
const {engine}=require('./inbox.cjs'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const root=path.join(engine,'chat-media')
const id=u=>crypto.createHash('sha256').update(u.split('?')[0]).digest('hex')
const local=u=>fs.existsSync(path.join(root,id(u)))?'/chat-media/'+id(u):u
async function save(u){
 if(!/^https:\/\/[a-z0-9.-]+\.(?:ibyteimg\.com|tiktokcdn\.com|tiktokcdn-us\.com)\//i.test(u))return false
 if(local(u)!==u)return true
 try{
 const res=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(8500)})
 if(!res.ok||!/^image\/(jpeg|png|webp|gif|avif)/.test(res.headers.get('content-type'))||+res.headers.get('content-length')>10000000)return false
 const bytes=Buffer.from(await res.arrayBuffer())
 if(bytes.length<50||bytes.length>10000000)return false
 fs.mkdirSync(root,{recursive:true})
 const dest=path.join(root,id(u))
 fs.writeFileSync(dest+'.'+process.pid,bytes);fs.renameSync(dest+'.'+process.pid,dest);return true
 }catch{return false}
}
// Stable identity for a cached panel link and the original signed source.
const reference=u=>/^\/chat-media\/[0-9a-f]{64}$/.test(u)?u:'/chat-media/'+id(u)
module.exports={local,save,root,reference}
if(require.main===module){
 const urls=new Set(require('./panel-data.cjs').build().people.flatMap(p=>p.thread?.rows.flatMap(x=>x.pics||[])||[]).filter(x=>x.startsWith('https:')))
 let ok=0,queue=[...urls]
 async function worker(){while(queue.length){if(await save(queue.pop()))ok++}}
 Promise.all([worker(),worker(),worker()]).then(()=>console.log({count:urls.size,ok}))
}
