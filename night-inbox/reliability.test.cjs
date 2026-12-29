'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path')
const g=require('./reliability.cjs'),{receipt,latest,roster,priority}=require('./reconcile.cjs')
const cfg={shop:'s',store:'b'},a={msgs:[{side:'in',platformId:'123',body:'Oi'}]},pt='Olá! 💗'
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'br-test-')),lock=path.join(dir,'running')
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 g.acquire(lock)
 const expected=g.plan(cfg,'a',a),state={}
 return {dir,lock,k:'k',n:'a',pt,expected,current:expected,allowed:true,state,draftHash:g.digest(pt),save(){require('./inbox.cjs').atomic(path.join(dir,'seen.json'),state)}}
}
test('empty, duplicates and later replies',()=>{
 assert.deepEqual(latest([]),[])
 assert.equal(latest([{name:'a',status:'changed'},{name:'a',status:'sent'}])[0].status,'sent')
 assert.equal(roster({counts:['未回复（9）'],menu:'全部',rows:[{n:'foo'}]}).rows.length,0)
 assert.equal(roster({counts:['未回复（1）'],menu:'未回复',rows:[{n:'foo'}]}).complete,true)
})
test('lock conflict / loss / approval / draft / identity',t=>{
 const p=fixture(t)
 assert.throws(()=>g.acquire(p.lock))
 for(const changes of [{allowed:false},{pt:'edited'},{current:g.plan(cfg,'b',a)},{current:g.plan(cfg,'a',a,'2')},{current:g.plan({...cfg,shop:'z'},'a',a)},{current:g.plan(cfg,'a',{...a,threadId:'z'})},{current:g.plan(cfg,'a',{msgs:[{...a.msgs[0],platformId:'456'}]})}])assert.throws(()=>g.begin({...p,...changes}))
 g.release(p.lock);assert.throws(()=>g.begin(p))
})
test('crash after intent / changed draft / restart / confirmed rerun',t=>{
 const p=fixture(t);g.begin(p);const state=JSON.parse(fs.readFileSync(path.join(p.dir,'seen.json')))
 for(const status of ['pending','uncertain','sent']){state.k.status=status;assert.throws(()=>g.begin({...p,k:'other',state,pt:'edited',draftHash:g.digest('edited')}),/readback/)}
})
test('late exact receipt and different creator',()=>{
 let now=0,i=0;const v={br:true,shop:'s',top:'a',rows:[],msgs:[{side:'out',body:pt}]}
 assert.ok(g.until(()=>++i<3?{}:v,x=>g.confirm(x,'a',pt,'s'),1000,'timeout',x=>now+=x,()=>now))
 assert.ok(!g.confirm(v,'b',pt,'s'));assert.ok(!g.confirm(v,'a','Olá','s'))
 assert.throws(()=>g.until(()=>0,Boolean,100,'timeout',x=>now+=x,()=>now))
})
test('newer message separated from delivery, no inference from unread',()=>{
 const e={name:'a',id:'k',reply:pt,beforeSend:{messages:a.msgs},attempt:'2026-01-01'},s={handle:'a',reply:pt,status:'uncertain'}
 assert.equal(receipt(e,s), 'pending')
 assert.equal(receipt(e,s,{name:'b'}),'identity')
 assert.equal(receipt(e,s,{name:'a',selected:true,at:'2026-02-01',messages:[...a.msgs,{side:'out',body:pt},...a.msgs]}),'newer')
})
test('cache and manual priority survive reload',t=>{
 const p=fixture(t),entry={key:'x',at:1,id:'k',status:'skip'}
 assert.ok(g.cacheHit({},entry,'x',2));assert.ok(!g.cacheHit({unread:true},entry,'x',2));assert.ok(!g.cacheHit({},entry,'y',2))
 for(const v of [true,false])assert.ok(priority('a',v,p.dir))
})

test('late recovery binds exact record, is idempotent and cannot replay',()=>{
 const r=require('./reliability.cjs'),s={k:{handle:'abc',status:'uncertain',reply:'oi'}}
 const x={name:'abc',id:'k',proof:r.digest(s.k),result:'newer'}
 assert.equal(r.recover(s,[{...x,name:'other'},{...x,proof:'bad'}]),0)
 assert.equal(r.recover(s,[x,x]),1)
 assert.equal(s.k.status,'sent')
})

test('wrong room despite identical preview never confirms',()=>{
 assert.equal(g.confirm({br:true,shop:'s',top:'b',rows:[{name:'a',preview:pt}]},'a',pt,'s'),false)
})
test('changed, expired and unread previews bypass cached outbound',()=>{
 const row={name:'a',stamp:'1:00 PM',preview:'Bom dia'},key=require('./routing.cjs').key(row),item={status:'outbound',key,at:1,id:'k'}
 assert.ok(g.cacheHit(row,item,key,2))
 for(const v of [{...row,unread:true},{...row,stamp:'1:01 PM'},{...row,preview:'Oi'}])assert.ok(!g.cacheHit(v,item,require('./routing.cjs').key(v),2))
 assert.ok(!g.cacheHit(row,item,key,21600001))
})
test('reviewed single photo is bound to this exact turn only',()=>{
 const url='https://p16-oec-sg.ibyteimg.com/path/a?x=1',m={side:'in',body:'',image:true,pics:[url]}
 const v={msgs:[{side:'in',body:'resultado'},m]}
 assert.throws(()=>g.plan(cfg,'a',v),/hold-identity/)
 const approved=g.digest(url.split('?')[0])
 const id=g.plan(cfg,'a',v,'1',approved).id
 const stamp='昨天 5:58 AM',stamped={...m,body:stamp,time:stamp}
 const photo=x=>g.plan(cfg,'a',{msgs:[v.msgs[0],x]},'1',approved)
 assert.ok(photo(stamped).id)
 assert.throws(()=>photo({...stamped,body:'Oi'}),/hold-identity/)
 assert.throws(()=>photo({...stamped,body:'Oi',time:'Oi'}),/hold-identity/)
 assert.notEqual(g.plan(cfg,'b',v,'1',approved).id,id)
 for(const msgs of [[m,m],[{...m,pics:[]}],[{...m,pics:[url+'a',url]}],[{...m,pics:[url.replace('/a','/b')]}]])assert.throws(()=>g.plan(cfg,'a',{msgs},'1',approved),/hold-identity/)
})
