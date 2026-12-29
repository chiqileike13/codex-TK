const {test}=require('node:test'),a=require('node:assert/strict')
const {pendingDrift,syncTasks}=require('./local-run.cjs')
test('newer platform count invalidates an internally complete but stale sample snapshot',()=>{
 const saved={at:'2026-12-26T03:00:00Z'},live={at:'2026-12-27T03:00:00Z',counts:['待审核\n514']}
 a.equal(pendingDrift(live,saved,482),true)
 a.equal(pendingDrift(live,saved,514),false)
 a.equal(pendingDrift({...live,at:'2026-12-25T03:00:00Z'},saved,482),false)
 a.equal(pendingDrift({},{},0),false)
})
test('standalone sync never invokes translation and preserves existing default',()=>{
 a.deepEqual(syncTasks(['messages','threads','messages'],true),['messages','threads'])
 a.deepEqual(syncTasks(['messages'],false),['messages','translate'])
 a.throws(()=>syncTasks(['translate'],true))
 a.deepEqual(syncTasks([],true),[])
})
