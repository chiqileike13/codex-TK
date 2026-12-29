'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {choose,pack}=require('./local-intent.cjs'),{replay}=require('./cost-replay.cjs')
const out=body=>({side:'out',body}),incoming=body=>({side:'in',body})
const ladder=out('Quer gravar com a escada? A equipe avalia cada pedido de amostra.')
const decide=(...turns)=>choose([ladder,...turns.map(incoming)],{mayInvite:false},true)
test('simple application without a new invitation',()=>{
 for(const t of ['Já solicitei 😊','Pedi a amostra','Fiz o pedido de amostras']){
 const a=decide(t);assert.equal(a.action,'reply');assert.doesNotMatch(a.reply,/aprovad|solicite|peça/i)
 }
})
test('questions and conditions go to semantic review',()=>{
 for(const t of ['Solicitei, tem comissão?','A escada está com defeito','Sem estoque, quando volta?','Pode ser em casa mesmo?','Topo se pagar frete','Meu pedido foi cancelado','Tenho interesse na escada da oficina mas quero 10%'])assert.equal(decide(t),null)
 assert.equal(decide('Quanto vocês pagam?', 'Solicitei'),null)
 assert.equal(decide('Tenho interesse em mostrar a escada na oficina, preciso de um contrato','商品已添加到橱窗'),null)
 assert.equal(choose([out('Sem amostra, deseja cancelar o pedido?'),incoming('Solicitei')],{},true),null)
})
test('no guessing a product, identity or timestamps',()=>{
 assert.equal(choose([incoming('Top sim')],{},true),null)
 assert.equal(choose([out('Oi'),incoming('Tenho o 9 geracao')],{},true),null)
 assert.equal(choose([ladder,{...incoming('2:30 PM'),time:'2:30 PM'}],{},true).action,'manual')
 assert.equal(choose([ladder,incoming('Top sim'),out('ok')],{},true),null)
})
test('dedupe notices and preserve human turns and false flags',()=>{
 const message=text=>({from:'in',text})
 const p=pack({messages:['Oi','Oi','商品已添加到橱窗','商品已添加到橱窗'].map(message),guidance:['x','x'],mayInvite:false})
 assert.equal(p.messages.length,3);assert.equal(p.mayInvite,false);assert.deepEqual(p.guidance,['x'])
})
test('unknown semantic cost stays unknown',()=>{
 const r=replay({usage:[],events:[{modelCall:1,afterOpen:{messages:[ladder,incoming('Qual o valor da comissão?')]}}]})
 assert.equal(r.after,null);assert.equal(r.model,1)
})

test('simple sample questions require a single offer, no duplicate invitations',()=>{
 const m=[out('Quero te convidar para mostrar a escada.'),incoming('Olá! Vocês enviam amostras?')]
 assert.match(choose(m,{mayInvite:true}).reply,/convite/)
 assert.doesNotMatch(choose(m,{mayInvite:false}).reply,/convite/)
 assert.equal(choose([out('Convite para iPad e MacBook'),m[1]],{}),null)
 assert.equal(choose([...m,incoming('E o frete?')],{}),null)
})
