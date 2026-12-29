'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const {route,usage}=require('./local-first.cjs')
const {simulator}=require('./patrol-sim.cjs')
const rows=(text,prev='Veja o convite de parceria')=>[{side:'out',body:prev},{side:'in',body:text}]
test('local routing runs under receipt & duplicate checks',()=>{
 const io=simulator({model:true}),cases=[
 'Boa noite, quanto recebo para divulgação?',
 'Obrigada. Estou aguardando',
 'Obrigado!',
 'https://vt.tiktok.com/abc/'
 ].map((x,i)=>({n:'case'+i,rows:rows(x,['Veja o convite de parceria','A supervisão avalia o pedido.','Que bom!','Aguardo o link'][i])}))
 const r=io.round(cases)
 a.deepEqual(Array.from(r.events,x=>x.status),['sent','sent','sent','sent'])
 io.round(cases)
 a.equal(io.metrics().calls,0);a.equal(io.metrics().clicks,4)
})
test('hard cases remain isolated',()=>{
 const m=rows('Qual a comissão?')
 a.equal(route(m,{held:true}).action,'manual')
 a.ok(!route(m,{blocked:true}))
 a.ok(!route([...m,{side:'in',body:'Tem cachê?'}]))
 a.ok(!route(rows('Qual a comissão? E exclusividade?')))
 a.ok(!route(rows('Qual a comissão?', 'Convite com valor fixo')))
})
test('same SKU guide and one question only',()=>{
 const m=rows('Já solicitei a amostra'),url='https://anbiux-br.pages.dev/inox-38/'
 const options={step:'补当款Brief',flow:{family:'梯子',url},guide:{url}}
 const pt=route(m,options).reply
 const {valid}=require('./inbox.cjs'),g=require('./creator-guide.cjs')
 a.ok(g.safe(g.attach(pt,options.guide,valid),options.guide,valid))
 a.ok(!route(m,{...options,history:[{side:'out',body:url}]}))
 a.ok(!route(m,{...options,guide:{url:'other'}}))
 a.equal(route(m,{step:'交流拍法',flow:{brief:true},history:[{side:'out',body:'Como vai gravar?'}]}).action,'manual')
})
test('missing usage is not zero',()=>{
 a.equal(usage([null]).total,null)
 a.equal(usage([],1).total,null)
 a.equal(usage([{input_tokens:50,cached_input_tokens:30,output_tokens:3}]).total,53)
})
test('only unknown turn reaches fallback, no real model',()=>{
 const io=simulator({model:true})
 io.round([{n:'one',rows:rows('Qual a comissão?')},{n:'two',rows:rows('Proponho um contrato de exclusividade com condições especiais, podemos discutir?')}])
 a.equal(io.metrics().calls,1);a.equal(io.metrics().captured[0].count,1)
})
