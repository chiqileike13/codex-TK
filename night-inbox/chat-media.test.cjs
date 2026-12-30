'use strict'
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const media=require('./chat-media.cjs'),{read,atomic}=require('./inbox.cjs')
const n='example',shop='br',photo=i=>({side:'in',image:true,body:'',pics:['https://test.tiktokcdn.com/p'+i+'?v=1']})
const rows=[{side:'out',body:'Pode mandar um print das vendas?'},photo(1),photo(2),photo(3),{side:'in',body:'Aqui estão os resultados.'}]
function fixture(t){
 const engine=fs.mkdtempSync(path.join(os.tmpdir(),'tk-photo-'))
 t.after(()=>fs.rmSync(engine,{recursive:true,force:true}))
 const v={shop,br:true,top:n,profile:n,visible:true,msgs:rows}
 const br={get:()=>v,threadRead:()=>({rows:v.msgs,full:true})}
 const io={engine,read,atomic,wait(){}}
 const queue=path.join(engine,'chat-media-retry',n+'.json')
 return {io,br,v,queue,thread:path.join(engine,'threads',n+'.json')}
}
test('offline snapshots enqueue all three screenshots, retry failed files only, resume with renewed links',async t=>{
 const {io,br,v,queue,thread}=fixture(t)
 const get=require('./offline-stage.cjs').collect({...io,names:[n],br,shop,open:()=>v,profiles:{},details:{},proof:{},samples:[]})
 a.equal(get(n).extra.full,true)
 a.ok(fs.existsSync(queue),'no durable pending file for incoming photos')
 a.equal(read(queue).missing,3)
 a.ok(!JSON.stringify(read(queue)).includes('?v='))
 const calls=[],fetch=async u=>{
  calls.push(u)
  if(u.includes('p2?v=1'))return new Response('expired',{status:403})
  return new Response(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'),{headers:{'content-type':'image/png'}})
 }
 await media.drain({...io,fetch})
 a.equal(read(queue).missing,1)
 const old=calls.length
 await media.drain({...io,fetch})
 a.equal(calls.length,old)
 const fresh=read(thread)
 fresh.rows[2].pics[0]=fresh.rows[2].pics[0].replace('v=1','v=2')
 atomic(thread,fresh)
 await media.drain({...io,fetch,names:[n]})
 a.deepEqual(calls.slice(old),[fresh.rows[2].pics[0]])
 a.equal(fs.existsSync(queue),false)
 a.equal(fs.readdirSync(path.join(io.engine,'chat-media')).length,3)
 await media.drain({...io,fetch,names:[n]})
 a.equal(calls.length,old+1)
})
test('successful receipt keeps later image retry independent of the send ledger',async t=>{
 const {io,br,v,queue}=fixture(t)
 v.msgs=[...rows,{side:'out',body:'Obrigada!'},{side:'in',body:'[图片 · 请在 TikTok 查看原图]',pics:[]}]
 a.equal(require('./reply-sync.cjs').sync(br,n,'Obrigada!',shop,io),true)
 a.ok(fs.existsSync(queue),'missing post-send photos were not queued')
 a.equal(read(queue).unresolved,1)
 a.ok(!fs.existsSync(path.join(io.engine,'reply-sync-retry',n+'.json')))
})
test('photos followed by text stay pending for review before any automatic draft or repeat request',()=>{
 const sim=require('./patrol-sim.cjs').simulator({draftPolicy:'offline'})
 const result=sim.round([{n,rows}])
 a.equal(result.events[0].status,'manual')
 a.match(result.events[0].reason,/图片|截图/)
 a.equal(sim.metrics().calls,0)
 a.equal(sim.metrics().clicks,0)
})
