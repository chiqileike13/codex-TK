'use strict'
const {engine,atomic}=require('./inbox.cjs'),{build,data}=require('./panel-data.cjs'),{convert}=require('./translate.cjs'),path=require('path'),guard=require('./reliability.cjs'),web=require('./deepl-web.cjs')
const file=path.join(engine,'panel-translations.json'),lock=file+'.lock'
function pending(view,db,drafts=[]){
 const lines=new Set(),blocked=new Set(),names=view.people.map(p=>p.n),byName=new Map(view.people.map(p=>[p.n,p]))
 const add=(t,n)=>convert(t||'',n,db,k=>{
  if(Object.hasOwn(db,k))return
  if(!web.safe(k,names)||/\b(?:visualizaç\w*|curtidas?|unidades?|compartilhamentos?|salvamentos?|vendas?|contas?)\b/i.test(k)&&/\d/.test(k))blocked.add(k)
  else lines.add(k)
 })
 for(const r of drafts)if(r.pt&&r.pt!=='—'&&!r.zh)add(r.pt,r.handle||r.n||'')
 for(const x of view.inbox.rows||[]){
  const p=byName.get(x.n),rows=p?.thread?.rows||[]
  add(x.preview,x.n)
  const last=rows.findLast(r=>r.side==='out')
  if(last?.body&&!last.zh&&last===rows.at(-1))add(last.body,x.n)
 }
 return {list:[...lines],blocked:blocked.size}
}
function missing(){return pending(build(),data('translations')).list}
async function run({limit=25,open=web.open,source}={}){
 guard.acquire(lock)
 const stat={provider:'DeepL Web',at:new Date(),requested:0,saved:0,remaining:null,blocked:0,modelCalls:0}
 let session
 try{
  const db=data('translations'),{list,blocked}=source?pending({people:[],inbox:{rows:[]}},db,source):pending(build(),db,require('./review.cjs').load().batches.flatMap(b=>b.rows.filter(r=>r.status==='draft')))
  stat.blocked=blocked;stat.remaining=list.length
  if(list.length&&limit>0){
   session=await open()
   for(const k of list.slice(0,limit)){
    stat.requested++
    const z=await session.translate(k)
    if(!web.valid(k,z))throw Error('no-verified-result')
    db[k]=z;atomic(file,db);stat.saved++;stat.remaining--
   }
  }
 }catch(e){stat.error=['source-mismatch','no-verified-result','unexpected-page'].includes(e.message)?e.message:'web-unavailable'}
 finally{
  try{if(session)await session.close()}finally{guard.release(lock)}
  atomic(path.join(engine,'translation-meter.json'),stat)
 }
 return stat
}
if(require.main===module)run({limit:process.argv.includes('--check')?0:50}).then(r=>{console.log(JSON.stringify(r));if(r.error)process.exitCode=1}).catch(()=>{console.error('translation-locked-or-unavailable');process.exitCode=1})
module.exports={missing,run,pending}
