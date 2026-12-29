'use strict'
const {test}=require('node:test'),a=require('node:assert/strict')
const c=require('./patrol-continuity.cjs')
const shop='123',base='https://seller-br.tiktok.com',im=base+'/affiliate/im?shop_id='+shop
const src={targetId:'s',url:base+'/affiliate/sample?shop_id='+shop},dead={targetId:'f',url:im},fresh={targetId:'n',url:im}
function mock(){
 let pages=[dead,src],pin,opens=0
 const io={shop,old:'f',list:()=>pages,save:v=>{pin=v},read:()=>pin,
 create(p,url){a.equal(p,src);a.ok(url.startsWith(im));opens++;pages.push(fresh);throw Error('lost-ack')},
 until(fn,check){const list=fn();a.ok(check(list));return list}}
 return {io,pages,pin:()=>pin,opens:()=>opens}
}
test('stuck bridge creates one replacement from same shop even when open acknowledgement is lost',()=>{
 const x=mock(),tab=c.replaceChat(x.io)
 a.equal(tab.targetId,'n')
 a.equal(c.pinned(x.pin(),shop,x.pages),'n')
 a.equal(c.pinned(x.pin(),'987',x.pages),undefined)
 a.throws(()=>c.replaceChat(x.io))
 a.equal(x.opens(),1)
})
test('no additional windows on ambiguous identity, different store or unresolved open',()=>{
 for(const change of [x=>x.pages.push(fresh),x=>x.pages.pop(),x=>x.pages[1]={...src,url:src.url+'4'},x=>x.io.old='wrong']){
  const x=mock();change(x);a.throws(()=>c.replaceChat(x.io));a.equal(x.opens(),0)
 }
 const x=mock();x.io.create=()=>{throw Error('timeout')}
 a.throws(()=>c.replaceChat(x.io));a.throws(()=>c.replaceChat(x.io),/cooldown/)
})
const sent={name:'a',id:'k',reply:'Olá!',attempt:true,receipt:'readback',afterSend:{},status:'sent',threadSynced:true,intent:{id:'i'}}
const ledger={k:{status:'sent',handle:'a',intent:{id:'i'},reply:'Olá!'}}
const old={day:'2026-12-27',key:'0900',start:'2026-12-28T01:00:02Z',events:[sent,{name:'b',status:'read-error'}],handles:['a','b','c']}
const resume=(r=old,s=ledger,t=410)=>c.restartPlan(r,s,old.day,old.key,Date.parse(old.start)+t*1000)
test('native crash after receipt keeps confirmed proof and only processes fresh remaining list',()=>{
 const p=resume();a.equal(p.carry[0].verified,true)
 a.deepEqual(c.remainder([{name:'a'},{name:'b'},{name:'d'}],p).map(x=>x.name),['b','d'])
 for(const x of [{end:true},{recovery:{}},{ok:true},{key:'0850'},{day:'wrong'}])a.equal(resume({...old,...x}),null)
 a.equal(resume(old,ledger,511),null)
 a.equal(resume(old,{}),null)
 a.equal(resume(old,{k:{...ledger.k,reply:'other'}}),null)
})
test('pending and uncertain stay readback only, missing evidence never authorizes replay',()=>{
 for(const status of ['uncertain','pending']){
  const event={...sent,status,receipt:null,afterSend:null}
  const r={...old,events:[event]}
  a.equal(resume(r,{}),null)
  const p=resume(r,{k:{...ledger.k,status}})
  a.equal(p.carry[0].status,status)
  a.deepEqual(c.remainder([{name:'a'},{name:'c'}],p),[{name:'c'}])
 }
})
test('native path is discovered once without trusting a working directory executable',()=>{
 const dir='C:\\Users\\demo\\AppData\\Local',ok=dir+'\\OpenAI\\Codex\\bin\\abcd1234\\codex.exe'
 a.equal(c.nativePath(dir,['D:\\tmp\\codex.exe',ok],()=>true),ok)
 a.equal(c.nativePath(dir,['C:\\tmp\\codex.exe'],()=>true),undefined)
 a.equal(c.nativePath(dir,[ok],()=>false),undefined)
})

test('scheduled scan recovers from frozen page, then exact same inbound is not sent twice',()=>{
 const {simulator}=require('./patrol-sim.cjs')
 const turn={n:'demo',rows:[{side:'in',body:'Cobro R$ 200 por vídeo'}]}
 const io=simulator({freeze:true})
 const r=io.round([turn])
 a.equal(r.metrics.replacedStalled,true)
 a.equal(r.events[0]?.status,'sent',r.error||r.events[0]?.reason)
 io.round([turn]);a.equal(io.metrics().clicks,1)
})
test('scheduled recovery keeps prior receipt and handles only the new uncovered person',()=>{
 const {simulator}=require('./patrol-sim.cjs')
 const io=simulator(),turn=n=>({n,rows:[{side:'in',body:'Cobro R$ 200 por vídeo'}]})
 const r=io.round([turn('a'),turn('b')],resume())
 a.equal(r.events.length,2)
 a.equal(r.events[0].id,'k')
 a.equal(r.events[1].name,'b')
 a.equal(r.events[1].status,'sent')
 a.equal(io.metrics().clicks,1)
})
test('report counts verified receipts saved before interrupted finalization',()=>{
 const {counts}=require('./local-status.cjs')
 const r=counts(k=>k==='0900'?old:null,old.day)
 a.equal(r.delivery.confirmed,1);a.equal(r.delivery.synced,1)
 a.equal(r.failed.includes('0900'),true)
})

test('night scan freezes while opening a later conversation; replace once and skip already sent',()=>{
 const {simulator}=require('./patrol-sim.cjs')
 const io=simulator({freezeOnOpen:'p2'})
 const turns=Array.from({length:15},(_,i)=>({n:'p'+i,rows:[{side:'in',body:'Cobro R$ 100 por vídeo'}]}))
 const r=io.round(turns)
 a.equal(r.metrics.midRecovery,1)
 a.equal(r.events.length,15)
 a.equal(r.events.filter(x=>x.status==='sent').length,15)
 io.round(turns); a.equal(io.metrics().clicks,15)
})
test('read-only recovery never reuses a missing name, retries send, or replaces twice',()=>{
 let changed=0,reads=0
 const metrics={imTabs:1}
 const br={replaceStalled(){changed++},dual(){return {rows:[{name:'a'}],count:1}},reconnect(){throw Error('session-timeout')}}
 const get=c.recoverRead(br,metrics,()=>true)
 const bad=()=>{reads++;throw Error('session-timeout')}
 a.throws(()=>get('b',bad),/no-longer-listed/)
 a.throws(()=>get('a',bad),/session-timeout/)
 a.equal(changed,1)
 a.throws(()=>get('b',bad),/no-longer-listed/)
 a.equal(changed,1)
 a.throws(()=>get('a',()=>{throw Error('foreign-draft')}),/foreign-draft/)
})
test('lazy historical campaign is reloaded without accepting an edited card, new question or foreign draft',()=>{
 const card={side:'out',body:'Store\nCamp\nID:7777777777777777777\n1个商品\nR$ 12,34',image:true}
 const messages=[card,{side:'out',body:'Olá'},{side:'in',body:'商品已添加到橱窗'},{side:'in',body:'Pedi a amostra'}]
 const blank={...card,body:'Store',image:false},view={msgs:[blank,...messages.slice(1)]}
 const real={msgs:messages}
 for(const final of [real,{msgs:[{...card,body:card.body+'X'},...messages.slice(1)]},{msgs:[...messages,{side:'in',body:'Outra pergunta'}]},{...real,draft:'foo'}]){
  let polls=0
  const br={threadRead(){},get(){polls++;return final}}
  const result=c.settleCard(br,view,messages,v=>!v.draft&&v.msgs.at(-1).body===messages.at(-1).body,()=>{})
  a.equal(polls,1)
  a.equal(result===real,final===real)
 }
 a.equal(c.settleCard({},view,messages,()=>false,()=>{}),view)
 const stuck={threadRead(){},get(){return view}}
 a.equal(c.settleCard(stuck,view,messages,()=>true,()=>{}),view)
})
