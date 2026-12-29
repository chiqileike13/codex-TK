const test=require('node:test'),assert=require('node:assert/strict'),{delta}=require('./site-sync.cjs')
test('首次、重跑、变化、移除和回执丢失恢复',()=>{
const d={at:'2026',people:[{n:'abc',fans:0},{n:'x',avg:100}]}
const a=delta(d,{rev:''});assert.equal(a.payload.changed.length,2)
const b=delta(d,a.state);assert.equal(b.payload.changed.length,0);assert.equal(b.payload.meta,undefined)
d.people[1].avg=101;const c=delta(d,a.state);assert.deepEqual(c.payload.changed,[d.people[1]])
assert.equal(delta(d,{}).payload.changed.length,2)
d.people.pop();assert.deepEqual(delta(d,c.state).payload.keys,['abc']);assert(delta(d,c.state).payload.meta)
})
test('无快照数据保留空名单，服务端拒绝清空',()=>assert.deepEqual(delta({people:[]},{}).payload.keys,[]))
