const test=require('node:test'),assert=require('node:assert/strict'),s=require('./reliability.cjs')
test('late receipt followed by new inbound must match original intent',()=>{
 const cfg={shop:'shop',store:'br'},m={side:'in',body:'oi'},a={shop:'shop',msgs:[m]}
 const p={handle:'abc',reply:'ola',intent:{...s.plan(cfg,'abc',a),draftHash:s.digest('ola')}}
 a.msgs.push({side:'out',body:'ola'},{side:'in',body:'sim'})
 const check=()=>s.priorConfirmed(cfg,'abc',a,p)
 assert.equal(check(),true)
 a.shop='other';assert.equal(check(),false)
 a.shop='shop';m.body='changed';assert.equal(check(),false)
 m.body='oi';a.msgs[1].body='ola!';assert.equal(check(),false)
})
test('wait for delayed card but allow an image for review',()=>{
 const m={side:'in',body:'11:01 AM',time:'11:01 AM'}
 assert.equal(s.loading([m]),true)
 assert.equal(s.loading([{...m,image:true}]),false)
 assert.equal(s.loading([{...m,body:''}]),true)
})
