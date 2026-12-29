'use strict'
// This reader never imports the shop, model, approval or scheduler code.
// The delta producer writes immutable, ID-keyed files, then commits cases.json.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {createHash,randomUUID}=require('node:crypto')
const hash=s=>createHash('sha256').update(s).digest('hex')
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))
function save(file,value){
 const tmp=file+'.'+randomUUID()+'.tmp'
 try{fs.writeFileSync(tmp,JSON.stringify(value),{flag:'wx',mode:0o600});fs.renameSync(tmp,file)}
 finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
}
function files(dir){
 const list=[]
 for(const d of fs.readdirSync(dir,{withFileTypes:true})){
  if(!d.isDirectory()||!/^\d{4}-\d{2}-\d{2}$/.test(d.name))continue
  const base=path.join(dir,d.name)
  for(const f of fs.readdirSync(base,{withFileTypes:true})){
   if(!f.isFile()||!/^delta-[a-f0-9]{16}\.json$/.test(f.name))continue
   const file=path.join(base,f.name),stat=fs.statSync(file)
   list.push({key:d.name+'/'+f.name,day:d.name,file,stamp:stat.mtimeMs+'-'+stat.size,time:stat.mtimeMs})
  }
 }
 return list.sort((a,b)=>a.time-b.time||a.key.localeCompare(b.key))
}
const short=(v,k)=>String(v||'').slice(0,k)
function preview(r){
 return {id:r.id,n:r.n,day:r.day,question:short(r.question,560),context:short(r.context,200),reason:short(r.reason,110),
  ...(r.imageReview?{imageReview:true}:{}),...(r.question.length>560||r.context.length>200||r.reason.length>110?{partial:true}:{})}
}
function run(engine,args){
 const [op='--next',id]=args,base=path.join(engine,'rule-review'),dir=path.join(engine,'handoff-review-v1')
 if(!fs.existsSync(base))throw Error('找不到原机增量目录，停止，不创建新业务库')
 if(!['--next','--init','--show','--case','--done','--status'].includes(op)||args.length>2||(['--show','--case','--done'].includes(op)?!id:!!id))throw Error('参数不正确')
 const file=path.join(dir,'cursor.json'),lock=path.join(dir,'reader.lock')
 if(op!=='--init'&&!fs.existsSync(file))throw Error('未初始化，请核实原机游标，禁止自动跳过旧数据')
 fs.mkdirSync(dir,{recursive:true})
 fs.writeFileSync(lock,String(process.pid),{flag:'wx'})
 try{
  if(op==='--init'&&fs.existsSync(file))throw Error('已初始化，禁止覆盖')
  const s=op==='--init'?{version:1,created:new Date().toISOString(),files:{},seen:{},queue:[],batches:{},baseline:0}:read(file)
  if(s.version!==1)throw Error('交接版本不匹配')
  const pending=()=>Object.keys(s.batches).filter(k=>!s.batches[k].done)
  const item=k=>read(path.join(dir,k+'.json'))
  const summary=()=>({pending:pending(),queued:s.queue.length,baseline:s.baseline})
  if(op==='--case'){
   if(!/^[0-9a-f]{24}$/.test(id)||!s.seen[id]||s.seen[id]==='baseline')throw Error('仅可读取增量案例')
   return item(id)
  }
  if(op==='--show'||op==='--done'){
   if(!/^[0-9a-f]{16}$/.test(id)||!s.batches[id])throw Error('请指定已登记批号')
   const b=s.batches[id]
   if(op==='--show')return {batch:id,closed:!!b.done,rows:b.ids.map(k=>preview(item(k)))}
   if(!b.done){b.done=new Date().toISOString();save(file,s)}
   return {closed:id,...summary()}
  }
  const changes=files(base).filter(x=>s.files[x.key]!==x.stamp)
  if(op==='--status')return {...summary(),changedFiles:changes.length}
  for(const x of changes){
   const rows=read(x.file)
   if(!Array.isArray(rows))throw Error('增量格式异常，未推进游标')
   let meta
   for(const row of rows){
    const k=row?.id
    if(typeof k!=='string'||!/^[0-9a-f]{24}$/.test(k))throw Error('异常编号，未推进游标')
    if(s.seen[k])continue
    if(op==='--init'){s.seen[k]='baseline';s.baseline++;continue}
    if(!row.n)meta??=read(path.join(path.dirname(x.file),'cases.json'))
    const n=row.n||meta?.[k]?.n
    if(!n||!/^[a-z0-9._]{1,64}$/i.test(n)||typeof row.question!=='string')throw Error('增量缺资料，稍后重试')
    save(path.join(dir,k+'.json'),{id:k,n,day:x.day,question:row.question,context:String(row.context||''),reason:String(row.reason||''),imageReview:!!row.imageReview})
    s.seen[k]='queued';s.queue.push(k)
   }
   s.files[x.key]=x.stamp
  }
  const ids=s.queue.splice(0,8),batch=ids.length?hash(JSON.stringify(ids)).slice(0,16):null
  const rows=ids.map(k=>preview(item(k)))
  if(batch){s.batches[batch]={ids,created:new Date().toISOString()};for(const k of ids)s.seen[k]=batch}
  if(op==='--init'||changes.length||ids.length)save(file,s)
  return {batch,rows,readFiles:changes.length,...summary()}
 }finally{fs.unlinkSync(lock)}
}
module.exports={run}
if(require.main===module){
 try{const base=path.join(os.homedir(),'Documents','ANBIUX-BR','nightly','engine')
 console.log(JSON.stringify(run(base,process.argv.slice(2))))}
 catch(e){console.error(e.code==='EEXIST'?'转接读取器被占用，先核实进程':e.message);process.exitCode=1}
}
