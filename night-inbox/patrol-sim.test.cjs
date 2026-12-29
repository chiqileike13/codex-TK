'use strict'
const test=require('node:test'),a=require('node:assert/strict'),{simulator}=require('./patrol-sim.cjs')
const turn={n:'test',rows:[{side:'out',body:'Que bom!'},{side:'in',body:'Obrigado!'}]}
test('79轮空箱和人工锁不调用模型也不发送',()=>{
 const io=simulator({held:['test']})
 for(let i=0;i<79;i++)a.ok(io.round(i%2===0?[turn]:[]).ok)
 a.equal(io.metrics().calls,0);a.equal(io.metrics().clicks,0)
})
test('延迟回执只读确认、同一来信不重复',()=>{
 const io=simulator({lost:true}),event=io.round([turn]).events[0]
 a.equal(event.status,'sent',event.error||event.reason);a.equal(event.lateConfirmed,true)
 io.round([turn]);a.equal(io.metrics().clicks,1);a.equal(io.metrics().calls,0)
})
test('模拟点击未回执时后续轮次不能重发',()=>{
 const io=simulator({failClick:true})
 a.equal(io.round([turn]).events[0].status,'uncertain')
 a.equal(io.round([turn]).events[0].status,'uncertain')
 a.equal(io.metrics().clicks,1)
})
test('同一条人工待核不再传模型，新问题重新判断',()=>{
 const io=simulator()
 const ask=body=>io.round([{...turn,rows:[turn.rows[0],{side:'in',body}]}])
 ask('Podemos discutir a logística especial da produção?');ask('Podemos discutir a logística especial da produção?')
 a.equal(io.metrics().calls,1)
 // Replacing an inbound row is a history gap. A real new question appends to it.
 const missing=ask('Como funciona um acordo de exclusividade?')
 a.equal(missing.events[0].error,'gap')
 a.equal(io.metrics().calls,1)
 const r=io.round([{...turn,rows:[turn.rows[0],{side:'in',body:'Podemos discutir a logística especial da produção?'},{side:'in',body:'Como funciona um acordo de exclusividade?'}]}])
 a.equal(r.events[0].status,'manual')
 a.equal(io.metrics().calls,2)
})
test('临时搜索恢复，不抢占陌生搜索',()=>{
 const io=simulator({query:'test',search:{shop:'1',query:'test',expires:Date.now()+50000}})
 a.equal(io.round([]).ok,true);a.equal(io.metrics().query,'test')
 const other=simulator({query:'other'})
 a.equal(other.round([]).error,'busy');a.equal(other.metrics().clicks,0)
})
