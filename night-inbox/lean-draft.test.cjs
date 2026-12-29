'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {pack,hint,generate}=require('./lean-draft.cjs')
const row={id:'abc',messages:[{from:'out',text:'iPad https://example.org'},{from:'in',text:'A16 já solicitei'}],applied:true,mayInvite:true}
test('application wins; product clues stay separate and link is masked',()=>{
 const a=pack(row)
 assert.equal(a.s,'已申请勿邀')
 assert.equal(a.d,'a16')
 assert.equal(a.p,'ipad')
 assert.equal(a.m[0][1],'iPad [link]')
 assert.equal(a.m.at(-1)[0],'C')
})
test('one word cannot transfer another conversation direction',()=>{
 assert.equal(hint('iPad',[[['ipad'],'test']]),undefined)
})
test('draft generation only passes packed rows to injected inference',()=>{
 generate({},[row],()=>{},(_,data,record,prompt,mode)=>{
 assert.equal(data[0].id,row.id)
 assert.ok(prompt.includes('不承诺'))
 assert.equal(mode,'lean')
 },'','lean')
})
