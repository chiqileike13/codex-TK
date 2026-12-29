const test=require('node:test'),assert=require('node:assert/strict'),{canResume,slot}=require('./inbox.cjs')
test('recover only queued work in original slot once',()=>{
 const day='2026-12-21',key='0900',e={name:'a',status:'queued'},old={day,key,calls:0,usage:[],events:[e]}
 const ok=(x={},seen=[])=>canResume({...old,...x},day,key,seen)
 assert.equal(ok(),true)
 for(const x of [{key:'0850'},{end:true},{calls:1},{recovery:{}},{events:[{...e,attempt:true}]},{events:[{...e,status:'sent'}]}])assert.equal(ok(x),false)
 for(const status of ['pending','uncertain'])assert.equal(ok({},[{handle:'a',status}]),false)
})
test('79 slots across midnight',()=>{
 const start=Date.parse('2026-12-21T20:00:00+08:00')
 const a=Array.from({length:79},(_,i)=>slot(new Date(start+i*600000)))
 assert.equal(new Set(a.map(x=>x.key)).size,79)
 assert.equal(a.at(-1).key,'0900')
 assert.equal(slot(new Date(start+79*600000)),null)
})
