'use strict'
// Local review only. Never invoke a model, approve, unlock or send.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto')
const clean=s=>String(s??'').replace(/^ROSIMEIRE LACERDA DOS SANTOS\s*/,'').replace(/https?:\/\/\S+|#\S{20,}|[\w.+-]+@[\w.-]+|(?:\+?\d[ .()\-]*){9,}/ig,'[已隐藏]').trim()
const esc=x=>String(x||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function merge(previous,events){
 const db={...previous},added=[],tail=new Map()
 for(const v of Object.values(db))tail.set(v.n,v)
 for(const e of events){
  const n=e.name?.toLowerCase()
  if(!n||!/^[a-z0-9._]{1,64}$/.test(n)||e.status!=='manual'||e.owner==='system')continue
  const m=(e.afterOpen?.messages||[]).filter(x=>['in','out'].includes(x.side))
  const k=m.findLastIndex(t=>t.side==='out')
  const part=m.slice(k+1),image=part.some(t=>t.image||t.pics?.length)
  const original=part.map(t=>clean(t.body)).filter(t=>t&&!/^\d{1,2}:\d{2} [AP]M$/i.test(t)).join('\n')
  if(!e.id&&!e.start)continue
  const id=createHash('sha256').update(JSON.stringify([n,e.id||e.start])).digest('hex').slice(0,24)
  if(Object.hasOwn(db,id))continue
  const last=tail.get(n),prompt=clean(m[k]?.body)
  const overlap=last&&last.prompt===prompt&&last.block&&original.startsWith(last.block+'\n')
  const row={id,n,at:e.start,platformTime:part.at(-1)?.platformTime||null,reason:clean(e.reason),image,
   prompt,block:original,prior:overlap?last.block:undefined,
   original:overlap?original.slice(last.block.length+1):original|| (image?'[图片待核]':'[原文待核]')}
  db[id]=row;tail.set(n,row);added.push(row)
 }
 return {db,added}
}
function compact(rows){
 return rows.map(r=>({id:r.id,question:r.original,context:(r.prior||r.prompt||'').slice(-240),reason:r.reason,...(r.image?{imageReview:true}:{})}))
}
function html(db){
 return '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>达人规则复审</title><style>body{font:16px/1.6 system-ui;max-width:900px;margin:3% auto;color:#182f48;background:#f3f7f9;padding:12px}article{background:white;padding:18px;border-radius:12px;margin-bottom:14px;overflow-wrap:anywhere}small{color:#51627a}b,h2{color:#006f68}p{white-space:pre-wrap}h2{font-size:18px;margin:0}aside{padding:10px;background:#e6f5ef}</style><h1>达人规则复审</h1><p>仅供内部核对。此页没有发送、邀请或审批功能。下列时间为北京时间的日志采集时间。</p>'+
 Object.values(db).map((r,i)=>{
 const t=r.at?new Date(r.at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}):''
 return '<article><h2>'+(i+1)+' · @'+esc(r.n)+'</h2><small>'+esc(t)+' · '+esc(r.status||'待判断')+'</small><p>'+esc(r.question||r.reason)+'</p>'+
 (r.prior?'<small>上次未解决的来信</small><p>'+esc(r.prior)+'</p>':'')+
 '<b>达人原话</b><p lang="pt-BR">'+esc(r.original)+'</p>'+(r.image?'<small>有图片，请结合原会话核实</small>':'')+
 (r.zh?'<p>'+esc(r.zh)+'</p>':'')+(r.pt?'<b>建议稿 · A</b><p lang="pt-BR">'+esc(r.pt)+'</p><p>'+esc(r.translation)+'</p>':'')+
 (r.options?'<aside>'+r.options.map((v,j)=>'<p>'+String.fromCharCode(65+j)+'　'+esc(v)+'</p>').join('')+'</aside>':'')+'</article>'
 }).join('')
}
function ingest(file,events,engine,atomic){
 if(!events.some(e=>e.status==='manual'))return
 const date=path.basename(path.dirname(file))
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return
 const dir=path.join(engine,'rule-review',date),f=path.join(dir,'cases.json')
 fs.mkdirSync(dir,{recursive:true})
 const {db,added}=merge(fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):{},events)
 if(!added.length)return
 const name=createHash('sha256').update(JSON.stringify(added.map(v=>v.id))).digest('hex').slice(0,16)
 // Private review packets carry the account so a new chat never needs old case bodies.
 const packet=compact(added).map((v,i)=>({...v,n:added[i].n}))
 atomic(path.join(dir,'delta-'+name+'.json'),packet)
 const tmp=path.join(dir,'index.html.tmp')
 fs.writeFileSync(tmp,html(db));fs.renameSync(tmp,path.join(dir,'index.html'))
 atomic(f,db)
}
module.exports={merge,compact,html,ingest}
if(require.main===module){
 const date=process.argv[2]
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('YYYY-MM-DD')
 const {engine,read,atomic}=require('./inbox.cjs')
 const folder=path.join(engine,'..',date)
 const files=fs.readdirSync(folder).filter(f=>/^\d{4}\.json$/.test(f))
 const events=files.flatMap(f=>read(path.join(folder,f)).events||[]).sort((a,b)=>String(a.start).localeCompare(String(b.start)))
 const dir=path.join(engine,'rule-review',date)
 const existing=path.join(dir,'cases.json')
 const count=()=>fs.existsSync(existing)?Object.keys(read(existing)).length:0
 const before=count()
 ingest(path.join(folder,'replay.json'),events,engine,atomic)
 const total=count()
 console.log(JSON.stringify({files:files.length,total,added:total-before,modelCalls:0,...(total?{folder:dir}:{})}))
}
