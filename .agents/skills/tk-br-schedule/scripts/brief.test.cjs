const assert=require('node:assert/strict'),status=require('./brief.cjs')
const r={id:'sample',date:'2026-12-21',br:'18:45',shanghai:'2026-12-22 05:45'}
assert.equal(status(r,[],0),'待处理')
assert.match(status(r,[{time:r.br}],0),/已占/)
assert.equal(status(r,[],Infinity),'时段已过')
assert.match(status({blocked:true},[],0),/失败/)
const video='1234567890123456789',record={...r,receipt:{id:r.id,time:r.shanghai,video}}
assert.match(status(record,[],0),/禁止重发/)
assert.match(status(record,[{time:r.br,id:video}],0),/一致/)
assert.throws(()=>status({...record,receipt:{}},[],0))

assert.match(status({...r,uploaded:true},[],0),/禁止重复上传/)

console.log('8 checks passed')
