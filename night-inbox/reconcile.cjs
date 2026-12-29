'use strict'
const fs=require('node:fs'),path=require('node:path')
const {engine,read,atomic}=require('./inbox.cjs')
const sr=require('./reliability.cjs')
function latest(events){
 const m=new Map()
 for(const x of events)if(x.name)m.set(x.name,x)
 return [...m.values()]
}
function roster(inbox){
 const count=inbox.counts?.join(' ').match(/未回复\s*[（(](\d+)/)?.[1]
 const valid=!inbox.filtered&&/^未回复/.test(inbox.menu||'')
 const rows=valid?[...new Set((inbox.rows||[]).map(x=>x.n).filter(n=>/^[\w.]{1,64}$/.test(n)))]:[]
 return {count:count==null?null:Number(count),rows,complete:count!=null&&rows.length===Number(count)&&(valid||count==='0')}
}
function priority(n,value,base=engine){
 if(!/^[\w.]{1,64}$/.test(n)||typeof value!=='boolean')throw Error('bad-priority')
 const f=path.join(base,'panel-priorities.json'),lock=f+'.lock'
 sr.acquire(lock)
 try{const db=fs.existsSync(f)?read(f):{}
 Object.defineProperty(db,n,{value,enumerable:true,configurable:true})
 atomic(f,db);return read(f)[n]===value
 }finally{sr.release(lock)}
}
function receipt(e,state,snap){
 if(!e?.id||!state||state.handle!==e.name||!e.reply||e.reply!==state.reply)return 'identity'
 if(state.status==='sent')return 'confirmed'
 if(snap&&snap.name!==e.name)return 'identity'
 if(!snap||!snap.selected||snap.failed||snap.draft||!(Date.parse(snap.at)>Date.parse(e.attempt)))return 'pending'
 const rows=snap.messages||[]
 const i=rows.findLastIndex(m=>m.side==='out'&&(m.body===e.reply||m.body?.endsWith('\n'+e.reply)))
 if(i<0)return 'pending'
 const prev=rows.slice(0,i).findLast(m=>m.side==='in')
 const original=e.beforeSend?.messages?.at(-1)
 if(!original||!prev||!(original.platformId?prev.platformId===original.platformId:original.body&&original.body===prev.body))return 'pending'
 return rows.slice(i+1).some(m=>m.side==='in')?'newer':'confirmed'
}
async function collect(dir=engine){
 const files=fs.readdirSync(dir).filter(f=>/^manual-\d+\.json$/.test(f)).sort()
 const logs=[]
 for(let i=0;i<files.length;i+=3){
 const batch=await Promise.all(files.slice(i,i+3).map(async f=>JSON.parse((await fs.promises.readFile(path.join(dir,f),'utf8')).replace(/^\uFEFF/,''))))
 for(const r of batch)if(!r.summaryOnly)logs.push(...(r.events||[]))
 }
 if(dir===engine){
 // Retain previously indexed evidence across shift changes. Night events live outside manual logs.
 const cache=path.join(dir,'panel-local-history.json')
 if(fs.existsSync(cache))for(const s of Object.values(read(cache).snapshots||{}))logs.push({name:s.name,afterOpen:s})
 const base=path.join(dir,'..')
 for(const day of fs.readdirSync(base).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)).sort().slice(-2)){
 for(const file of fs.readdirSync(path.join(base,day)).filter(x=>/^\d{4}\.json$/.test(x))){
 const r=read(path.join(base,day,file))
 if(!r.summaryOnly)logs.push(...(r.events||[]))
 }
 }
 }
 const snapshots={},people={},seen=read(path.join(dir,'seen.json'))
 for(const x of logs){
 if(!/^[\w.]{1,64}$/.test(x.name))continue
 for(const snap of [x.afterOpen,x.beforeSend,x.afterSend]){
 if(!snap?.selected||!snap.messages?.length||snap.failed||snap.draft)continue
 if(!snapshots[x.name]||snap.at>snapshots[x.name].at)snapshots[x.name]={...snap,name:x.name}
 }
 if(x.status==='sent'&&x.receipt&&x.reply&&x.afterSend?.at){
 const s=snapshots[x.name]
 if(s&&s.at<=x.afterSend.at&&s.messages.at(-1)?.side==='in'&&x.beforeSend?.messages?.at(-1)?.body===s.messages.at(-1).body)
 snapshots[x.name]={...s,at:x.afterSend.at,messages:[...s.messages,{body:x.reply,side:'out',verified:true}]}
 }
 }
 // Night shifts are filed by Beijing shift date. Only revisit slots with open intents.
 if(dir===engine){
 const slots=new Set()
 for(const e of Object.values(seen)){
 if(!['uncertain','pending'].includes(e?.status)||!e.reply||!Number.isFinite(Date.parse(e.at)))continue
 const d=new Date(Date.parse(e.at)+8*3600000),hr=d.getUTCHours()
 if(hr>9&&hr<20)continue
 const file=String(hr).padStart(2,'0')+String(Math.floor(d.getUTCMinutes()/10)*10).padStart(2,'0')+'.json'
 if(hr<=9)d.setUTCDate(d.getUTCDate()-1)
 slots.add(path.join(dir,'..',d.toISOString().slice(0,10),file))
 }
 for(const file of slots)if(fs.existsSync(file)){
 for(const e of read(file).events||[]){
 if(e.status!=='uncertain'||!e.attempt||!e.reply||seen[e.id]?.status!=='uncertain')continue
 const s=snapshots[e.name]
 if(s&&!logs.some(v=>v.id===e.id&&v.status==='uncertain')&&receipt(e,seen[e.id],s)==='newer')logs.push(e)
 }
 }
 }
 const receipts=[]
 const evidence=fs.readdirSync(dir).filter(f=>/^receipt-search-\d+\.json$/.test(f)).flatMap(f=>read(path.join(dir,f)))
 for(const x of logs.filter(x=>x.status==='uncertain'&&x.attempt&&x.reply)){
 if(receipts.some(v=>v.id===x.id))continue
 const s=snapshots[x.name]
 let result=receipt(x,seen[x.id],s)
 const fp=/^[a-z0-9._]{1,64}$/i.test(x.name)?path.join(dir,'threads',x.name+'.json'):null
 if(result==='pending'&&fp&&fs.existsSync(fp)){
 const t=read(fp)
 if(t.n===x.name&&t.full===true&&Array.isArray(t.rows)&&Date.parse(t.at)>Date.parse(seen[x.id].at)){
 const matched=t.rows.filter(m=>m.side==='out'&&m.body===x.reply)
 if(matched.length===1)result=receipt(x,seen[x.id],{name:t.n,selected:true,at:t.at,messages:t.rows})
 }
 }
 const record=evidence.find(y=>y.n===x.name&&y.id===x.id&&y.found===true&&['prior','list'].includes(y.source)&&Date.parse(y.at)>Date.parse(x.attempt)&&Date.parse(y.at)>Date.parse(seen[x.id]?.at))
 if(result==='pending'&&record)result='confirmed'
 receipts.push({name:x.name,id:x.id,proof:sr.digest(seen[x.id]||null),result,checkedAt:record?.at})
 }
 return {snapshots,receipts,files:files.length}
}
module.exports={latest,roster,priority,collect,receipt}
if(require.main===module)collect().then(x=>{
 console.log(JSON.stringify({accounts:Object.keys(x.snapshots).length,receipts:x.receipts.reduce((r,x)=>{r[x.result]=(r[x.result]||0)+1;return r},{})}))
 if(process.argv.includes('--index'))atomic(path.join(engine,'panel-local-history.json'),x)
})
