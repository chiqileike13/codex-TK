const {test}=require('node:test'),assert=require('node:assert/strict')
const {match}=require('./business-intent.cjs')
const invite={side:'out',body:'Queremos te convidar para a parceria da escada.'}
const run=(s,item={},prior=[])=>match([invite,...prior,{side:'in',body:s}],item)
test('no new pitch after an application or another question',()=>{
 assert.doesNotMatch(run('Pode me mandar uma amostra grátis?',{mayInvite:true,applied:true}).reply,/pedir/)
 assert.equal(run('Oi',{mayInvite:true},[{side:'in',body:'Posso ganhar 20%?'}]),null)
 assert.equal(run('Sim, mas quanto custa?'),null)
 assert.equal(run('Não quero parceria'),null)
 assert.equal(run('Tenho um iPad. Precisa ser qual geração?'),null)
})
test('policy and language',()=>{
 assert.match(run('Só aparece amostra reembolsável').reply,/não precisa comprar/)
 assert.doesNotMatch(run('Minha amostra ainda não foi aprovada').reply,/aprovad/)
 assert.match(run('Oi, como funciona?',{mayInvite:true}).reply,/equipe/)
 assert.equal(run('Recebi e quero devolver a amostra'),null)
})
test('unknown, mixed offers and duplicates',()=>{
 assert.equal(match([{...invite,body:'iPad ou MacBook?'},{side:'in',body:'Como funciona?'}],{}),null)
 assert.equal(run('Como funciona? E a comissão?'),null)
 assert.equal(run('Posso sim',{},[{side:'in',body:'Já fiz o pedido'},{side:'out',body:'Tudo certo?'}]),null)
})
