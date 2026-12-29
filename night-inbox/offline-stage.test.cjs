const test=require('node:test'),a=require('node:assert/strict'),s=require('./offline-stage.cjs')
const v={shop:'br',br:true,top:'abc',profile:'abc',visible:true,msgs:[{side:'in',body:'Oi'}]}
test('wait once for a delayed profile without reopening or accepting a changed account',()=>{
 const b={poll:(fn,k)=>{a.ok(k>=12);a.ok(!fn({...v,selected:['wrong']}));a.ok(fn(v));return v}}
 a.equal(s.completeIdentity(b,{...v,profile:'',msgs:[]},'abc','br'),v)
 a.throws(()=>s.completeIdentity(b,{...v,top:'other',profile:'',msgs:[]},'abc','br'))
})
test('wait for matching late profile before capture, never accept mismatched profile or failed send',()=>{
 let polls=0
 const b={poll:fn=>{polls++;a.ok(!fn({...v,profile:'other'}));a.ok(fn(v));return v}}
 a.equal(s.completeIdentity(b,{...v,profile:''},'abc','br'),v)
 a.equal(polls,1)
 for(const bad of [{...v,fail:true},{...v,profile:'other'},{...v,draft:'private'}])a.throws(()=>s.completeIdentity(b,bad,'abc','br'))
 a.equal(polls,1)
})
test('offline stage isolates creator, shop and batch',()=>{
 const x=s.pack('abc','br',v,'new',{})
 a.equal(s.unpack(x,'abc','br','new').msgs[0].body,'Oi')
 for(const args of [['wrong','br','new'],['abc','x','new'],['abc','br','old']])a.throws(()=>s.unpack(x,...args))
 for(const bad of [{draft:'text'},{msgs:[]},{top:'other'},{br:false},{profile:'xyz'}])a.throws(()=>s.pack('abc','br',{...v,...bad},'new',{}))
})
test('no model before local readback, no stale fallback',()=>{
 let ledger={},calls=[]
 const snapshot=s.stage(['a','b'],n=>{calls.push(n);if(n==='b')throw Error('offline');return {ok:true}},(n,x)=>{ledger[n]=x},n=>ledger[n])
 a.deepEqual(calls,['a','b']);a.equal(snapshot('a').ok,true);a.throws(()=>snapshot('b'),/offline/);a.throws(()=>snapshot('c'))
})
test('production policy stages complete chunk and uses model before any automatic replies',()=>{
 const sim=require('./patrol-sim.cjs').simulator({draftPolicy:'offline'})
 const turns=['alpha','beta'].map(n=>({n,rows:[{side:'out',body:'Que bom!'},{side:'in',body:'Obrigado!'}]}))
 const result=sim.round(turns),stats=sim.metrics()
 a.equal(result.pipeline,'offline-v1')
 a.equal(stats.captured[0].synced,2)
 a.equal(stats.captured[0].count,2)
 a.equal(stats.clicks,0)
 a.ok(result.events.every(e=>e.offline&&e.status==='manual'))
})
