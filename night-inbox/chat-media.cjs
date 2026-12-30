'use strict'
const {engine,atomic,read}=require('./inbox.cjs'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const root=path.join(engine,'chat-media')
const id=u=>crypto.createHash('sha256').update(u.split('?')[0]).digest('hex')
const allowed=u=>/^https:\/\/[a-z0-9.-]+\.(?:ibyteimg\.com|tiktokcdn\.com|tiktokcdn-us\.com)\//i.test(u)
const reference=u=>/^\/chat-media\/[0-9a-f]{64}$/.test(u)?u:'/chat-media/'+id(u)
const dest=(dir,u)=>path.join(dir,reference(u).slice(12))
const cached=(dir,u)=>fs.statSync(dest(dir,u),{throwIfNoEntry:false})?.size>=50
const local=u=>cached(root,u)?reference(u):u
async function save(u,{dir=root,fetch=globalThis.fetch,timeout=8500}={}){
 if(!allowed(u))return false
 if(cached(dir,u))return true
 let tmp
 try{
 const res=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(timeout)})
 if(!res.ok||!/^image\/(jpeg|png|webp|gif|avif)\b/i.test(res.headers.get('content-type'))||+res.headers.get('content-length')>10000000){await res.body?.cancel();return false}
 const chunks=[]
 let size=0
 for await(const chunk of res.body){
  if((size+=chunk.length)>10000000)return false
  chunks.push(chunk)
 }
 const bytes=Buffer.concat(chunks)
 if(size<50||!/^(?:\xff\xd8\xff|\x89PNG\r\n\x1a\n|GIF8[79]a|RIFF....WEBP|....ftypavi[fs])/s.test(bytes.toString('latin1',0,12)))return false
 fs.mkdirSync(dir,{recursive:true})
 const file=dest(dir,u)
 tmp=file+'.'+crypto.randomUUID()+'.tmp'
 fs.writeFileSync(tmp,bytes)
 fs.renameSync(tmp,file)
 return true
 }catch{return false}finally{if(tmp)try{fs.rmSync(tmp,{force:true})}catch{}}
}
const valid=n=>/^[-\w.]{1,64}$/.test(n)&&!/^\.{1,2}$/.test(n)
const pending=(base,n)=>path.join(base,'chat-media-retry',n+'.json')
const card=r=>/^(?:免费样品(?:申请)?\s|商品已添加到橱窗$|\[计划卡片\])|\n已售 [\d,.]+ 件R\$/.test(r.body||'')
const picture=r=>r.side==='in'&&!card(r)&&(r.image||r.pics?.length||/^\[图片/.test(r.body))
function review(rows,readings={},shots=[],resolve=local){
 const turn=rows.slice(rows.findLastIndex(x=>x.side==='out')+1)
 let missing=0,unreviewed=0
 for(const row of turn.filter(picture)){
  if(!row.pics?.length)missing++
  for(const u of row.pics||[]){
   const source=resolve(u)
   if(!source.startsWith('/chat-media/'))missing++
   else if(!readings[source]&&!shots.some(x=>x.source===source&&x.rows?.length))unreviewed++
  }
 }
 return {missing,unreviewed}
}
// Only a manifest of gaps is stored. Re-read URLs from the latest verified
// thread on every attempt, so expired signatures cannot override a refresh.
function gaps(base,rows){
 const dir=path.join(base,'chat-media'),urls=new Map()
 let unresolved=0
 for(const row of rows){
  if(picture(row)&&!row.pics?.length)unresolved++
  for(const u of row.pics||[]){
   if(cached(dir,u))continue
   if(allowed(u))urls.set(reference(u),u)
   else if(picture(row))unresolved++
  }
 }
 const sources=[...urls.values()]
 const key=crypto.createHash('sha256').update(JSON.stringify(sources)).digest('hex')
 return {sources,meta:{missing:sources.length,unresolved,key}}
}
let scheduled=false
function enqueue(n,rows,base=engine,schedule=true){
 if(!valid(n))throw Error('invalid-media-account')
 const file=pending(base,n)
 const {meta}=gaps(base,rows)
 if(!meta.missing&&!meta.unresolved){if(fs.existsSync(file))fs.rmSync(file,{force:true});return meta}
 fs.mkdirSync(path.dirname(file),{recursive:true})
 const prev=fs.existsSync(file)?read(file):null
 const same=prev?.key===meta.key
 const next={...meta,attempts:same?prev.attempts:0,due:same?prev.due:0}
 atomic(file,next)
 if(schedule&&base===engine&&meta.missing&&next.due<=Date.now()&&!scheduled){
  scheduled=true
  setImmediate(()=>{scheduled=false;drain().catch(()=>console.warn('chat-media-retry-pending'))})
 }
 return meta
}
let active
function drain(opts={}){
 if(opts.engine||opts.names)return processQueue(opts)
 if(!active)active=processQueue(opts).finally(()=>{active=null})
 return active
}
async function processQueue({engine:base=engine,fetch,names,limit=12,now=Date.now()}){
 const deadline=names?Infinity:Date.now()+12000
 const dir=path.join(base,'chat-media'),folder=path.join(base,'chat-media-retry')
 const targets=names||(!fs.existsSync(folder)?[]:fs.readdirSync(folder).filter(f=>f.endsWith('.json')).map(f=>f.slice(0,-5)))
 const result={attempted:0,saved:0,missing:0,unresolved:0,errors:0}
 const jobs=[],accounts=[]
 for(const n of new Set(targets)){
  if(!valid(n)){result.errors++;continue}
  try{
   const file=pending(base,n),prev=fs.existsSync(file)?read(file):null
   if(!names&&(!prev?.missing||prev.due>now)){result.unresolved+=prev?.unresolved||0;continue}
   const thread=path.join(base,'threads',n+'.json')
   const load=()=>{
    const t=read(thread)
    if(t.n!==n||!Array.isArray(t.rows))throw Error('media-identity')
    return gaps(base,t.rows)
   }
   const {sources,meta}=load()
   if(names)enqueue(n,read(thread).rows,base,false)
   accounts.push({file,load,meta,prev})
   jobs.push(...sources)
   if(!names&&jobs.length>=limit)break
  }catch{result.errors++}
 }
 const queue=[...new Set(jobs)].slice(0,names?Infinity:limit)
 async function worker(){
  while(queue.length&&Date.now()<deadline){
   const u=queue.shift()
   result.attempted++
   if(await save(u,{dir,fetch,timeout:Math.max(1,Math.min(8500,deadline-Date.now()))}))result.saved++
  }
 }
 await Promise.all([worker(),worker(),worker()])
 for(const {file,load,prev,meta} of accounts)try{
  const left=load().meta
  result.missing+=left.missing
  result.unresolved+=left.unresolved
  if(!left.missing&&!left.unresolved){fs.rmSync(file,{force:true});continue}
  const attempts=prev?.key===meta.key?prev.attempts+1:1
  atomic(file,{...left,attempts,due:now+Math.min(21600000,600000*2**(attempts-1))})
 }catch{result.errors++}
 return result
}
module.exports={local,save,root,reference,enqueue,drain,review}
if(require.main===module&&['--pending','--backfill'].includes(process.argv[2])){
 const names=process.argv[2]==='--backfill'?process.argv.slice(3):undefined
 if(names&&!names.length)throw Error('missing-account')
 drain({names}).then(result=>{console.log(JSON.stringify(result));if(result.errors)process.exitCode=1})
}else if(require.main===module){
 const urls=new Set(require('./panel-data.cjs').build().people.flatMap(p=>p.thread?.rows.flatMap(x=>x.pics||[])||[]).filter(x=>x.startsWith('https:')))
 let ok=0,queue=[...urls]
 async function worker(){while(queue.length){if(await save(queue.pop()))ok++}}
 Promise.all([worker(),worker(),worker()]).then(()=>console.log({count:urls.size,ok}))
}
