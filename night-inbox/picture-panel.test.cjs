const test=require('node:test'),assert=require('node:assert/strict'),{describe}=require('./panel-picture.cjs')
test('sample screenshot shows pending only, omits private data',()=>{
 const text=describe('Pendente de aprovação Amostra grátis iPad (555) 555-0000')
 assert.match(text,/申请待审核/);assert.match(text,/iPad/);assert.doesNotMatch(text,/555|已通过/)
})
test('unreadable image cannot imply sample status',()=>{
 assert.match(describe('???'),/待看原图/)
 assert.doesNotMatch(describe('ANBERX 3.8m 100 Amostra grátis'),/已申请|已通过|申请待审核/)
 assert.match(describe('ANBERX 3,8m'),/3.8 米/)
})
