const test=require('node:test'),assert=require('node:assert/strict')
const {keysFor}=require('./shift.cjs'),{slot,valid}=require('./inbox.cjs'),{local}=require('./reply-lite.cjs')
test('79 unique slots, Beijing overnight, old days retained',()=>{
 const day='2026-12-21',start=Date.parse(day+'T20:00:00+08:00'),keys=keysFor(day)
 assert.equal(keysFor('2026-12-20').length,25)
 assert.equal(new Set(keys).size,79)
 keys.forEach((key,i)=>assert.deepEqual(slot(new Date(start+i*600000)),{day,key}))
 assert.equal(slot(new Date(start+79*600000)),null)
 assert.equal(slot(new Date(start-1)),null)
})
test('a second inbound or an image cannot trigger short reply',()=>{
 const messages=[{from:'out',text:'iPad?'},{from:'in',text:'Tenho um 11 pra gravar!'}]
 assert.ok(valid(local({messages}).reply))
 assert.equal(local({messages:[...messages,{from:'in',text:'O'}]}),undefined)
 messages[1].image=true
 assert.equal(local({messages}),undefined)
})
test('gratitude is not a repeat invitation',()=>{
 const {reinvite}=require('./reply-lite.cjs')
 assert.equal(reinvite('Obrigada por solicitar a amostra!'),false)
 assert.equal(reinvite('Obrigada por solicitar a amostra! Peça a amostra de novo.'),true)
 assert.equal(reinvite('Pode solicitar a amostra?'),true)
})
