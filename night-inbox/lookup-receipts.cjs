'use strict'
// Only menu navigation + list previews. Do not select conversations.
const {engine,browser,atomic,read,check}=require('./inbox.cjs'),path=require('node:path'),g=require('./reliability.cjs')
function inspect(){
 const f=n=>path.join(engine,n),lock=f('running'),metrics={}
 g.acquire(lock)
 try{
 const proof=read(f('panel-local-history.json')),seen=read(f('seen.json')),pending=proof.receipts.filter(x=>x.result==='pending'&&seen[x.id]?.handle===x.name&&x.proof===g.digest(seen[x.id]))
 if(!pending.length)return {pending:0}
 const br=browser(read(f('local.json')),true,metrics),start=br.get()
 check(start.br&&start.active&&!start.query&&!start.draft&&!start.scrollTop,'busy')
 const hits=new Map()
 let v
 try{
 br.filterAll()
 v=br.poll(x=>!x.active&&!x.unreadActive&&x.br&&x.rows.length&&!x.query&&!x.draft,8,'filter')
 for(let i=0;i<45;i++){
 check(!v.active&&!v.unreadActive&&!v.draft&&!v.query&&v.br,'busy')
 for(const e of pending){
 const row=v.rows.find(r=>r.name===e.name)
 if(!row||hits.has(e.id))continue
 const pt=seen[e.id].reply
 hits.set(e.id,{id:e.id,name:e.name,proof:e.proof,at:new Date(),result:row.unread?'unread':row.preview===pt&&pt.length>=24&&!/…|\.\.\.$/.test(pt)?'exact':'insufficient'})
 }
 if(hits.size===pending.length||!v.more)break
 const prev=v
 br.threadRead('document.querySelector(".arco-list-virtual").scrollBy(0,document.querySelector(".arco-list-virtual").clientHeight*.8)')
 v=br.poll(x=>x.scrollTop>prev.scrollTop&&x.rows.at(-1)?.name!==prev.rows.at(-1)?.name||!x.more,5,'scroll-stale')
 }
 }finally{
 const x=br.get()
 if(!x.active&&!x.unreadActive&&!x.query&&!x.draft){br.reset();br.filterUnanswered();br.poll(x=>x.active,6,'filter');br.reset()}
 }
 const end=br.get()
 atomic(f('receipt-previews.json'),[...hits.values()])
 return {start:start.unreadCount,end:end.unreadCount,pending:pending.length,found:hits.size,exact:[...hits.values()].filter(x=>x.result==='exact').length,metrics}
 }finally{g.release(lock)}
}
if(require.main===module)console.log(inspect())
