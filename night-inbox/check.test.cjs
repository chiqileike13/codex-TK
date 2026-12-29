const {test}=require('node:test'), assert=require('node:assert/strict')
const {slot,decision,valid,parseList,runOne}=require('./inbox.cjs')
test('25 Beijing slots, same night across midnight',()=>{
 const hours=[]
 for(let i=0;i<48;i++){
  const s=slot(new Date(Date.parse('2026-12-17T20:00:00+08:00')+i*1800000))
  if(s){assert.equal(s.day,'2026-12-17');hours.push(s.key)}
 }
 assert.equal(new Set(hours).size,25);assert.equal(hours.at(-1),'0800')
})
test('no work on unchanged or non-message cards',()=>{
 for(const s of ['商品已添加到橱窗','免费样品申请已通过',''])assert.equal(decision(s),'skip')
 assert.equal(decision('[计划卡片]'),'inspect')
 assert.equal(decision('[图片]'),'inspect')
 assert.equal(decision('Você tem azul?'),'inspect')
 assert.equal(valid('https://x.example'),false)
 assert.equal(valid('A amostra foi aprovada!'),false)
})
test('empty lists stay empty and emoji previews are inspected',()=>{
 for(const rows of [[],[{name:'example',preview:'🙂🙂'}]]){
  assert.equal(parseList({rows,count:rows.length}).length,rows.length)
 }
 assert.throws(()=>parseList({rows:[],count:1}))
})
test('only verified replies count; uncertain or changed chats stay unsent',()=>{
 let sent=0,models=0;const seen=new Map()
 const io={get:k=>seen.get(k),put:(k,v)=>seen.set(k,v),generate:()=>{models++;return {reply:'Qual é o modelo do seu iPad?'}},same:()=>true,send:()=>{sent++;return false}}
 assert.equal(runOne('one',io),'uncertain')
 assert.equal(runOne('one',io),'duplicate')
 assert.equal(runOne('two',{...io,same:()=>false}),'changed')
 assert.equal(sent,1);assert.equal(models,2)
 assert.equal(runOne('three',{...io,send:()=>true}),'sent')
})
test('night rollover and daytime guards',()=>{
 for(const [instant,want] of [['2026-12-31T23:30:00+08:00','2026-12-31'],['2027-01-01T00:00:00+08:00','2026-12-31'],['2027-01-01T08:00:00+08:00','2026-12-31'],['2027-01-01T08:30:00+08:00','2026-12-31'],['2027-01-01T09:10:00+08:00',undefined],['2027-01-01T19:59:00+08:00',undefined]])assert.equal(slot(new Date(instant))?.day,want)
})
test('a crash after clicking cannot repeat the outbound message',()=>{
 let saved,attempts=0
 const io={get:()=>saved,put:(k,v)=>{saved=v},generate:()=>({action:'reply',reply:'Oi, qual modelo você usa?'}),same:()=>true,send:()=>{attempts++;throw Error('no receipt')}}
 assert.throws(()=>runOne('id',io))
 assert.equal(saved,'pending');assert.equal(runOne('id',io),'duplicate');assert.equal(attempts,1)
})
test('approval, links and handoffs never reach send',()=>{
 for(const a of [{action:'manual'},{action:'skip'},{reply:'Aprovamos sua amostra'},{reply:'https://example.org'}]){
  let result=runOne('id',{get:()=>false,put:()=>{},generate:()=>a,same:()=>true,send:()=>assert.fail()})
  assert.ok(['manual','skip'].includes(result))
 }
})
