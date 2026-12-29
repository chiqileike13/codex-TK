'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const {decide,rules}=require('./service-rules.cjs')
const msg=(body,side='in')=>({body,side}), run=(t,ctx={},prev='Oi!')=>decide([msg(prev,'out'),...[t].flat().map(x=>typeof x==='string'?msg(x):x)],{name:'br',...ctx})
const active={n:'br',title:'Escada de inox 3,8 m',sku:'BXG-3.8-D',stage:'待审核'}
const fresh={at:Date.now()-100,samples:[active]}
test('九条人工 A 已登记，国籍拼写更正不编身份',()=>{
 a.equal(rules.length,9)
 a.equal(run(['Vcs são chinese','Chenises*']).id,1)
 a.equal(run('Chenises*'),null)
 a.equal(run('Vocês são chineses? Qual a comissão?'),null)
})
test('链接无货不承诺补货，不让已申请者重申',()=>{
 const t='Fui solicitar a amostra de 3,8 m pelo convite, mas apareceu sem estoque. Vocês têm previsão de reposição?'
 a.equal(run(t).id,2);a.doesNotMatch(run(t).reply,/amanhã|pedir de novo/i)
 a.match(run(t,fresh).reply,/em análise/)
 a.equal(run(t+' E a comissão?'),null)
})
test('库存冲突和问候核同人同款，缓存或多款禁止报已收到',()=>{
 const t=['Consegui solicitar essa de 3.80 tem 100und em estoque, porem pelo seu link da fora de estoque','Eu solicitei a amostra,ve se apareceu ai no sistema']
 a.equal(run(t,fresh).id,3)
 const q=run([...t,'Oi boa noite'],fresh)
 a.equal(q.id,5);a.match(q.reply,/Boa noite.*em análise/)
 for(const ctx of [{...fresh,at:0},{...fresh,samples:[active,active]},{...fresh,samples:[{...active,n:'other'}]},{...fresh,samples:[{...active,sku:'BXG-3.2-A',title:'Escada de inox 3,2 m'}]}]){
 a.doesNotMatch(run(t,ctx).reply||'',/em análise/i)
 }
 a.equal(run([...t,{side:'in',image:true,body:''},'Oi boa noite']).action,'manual')
 a.equal(run([...t,{side:'in',image:true,body:''},'Oi boa noite'],fresh).action,'manual')
 a.equal(run('Oi boa noite'),null)
})
test('只承接明确投流追问，不重索已给链接',()=>{
 const prev='GMV Max. Você quer saber se os vídeos podem receber impulsionamento?'
 a.equal(run('Isso',{},prev).id,4)
 a.equal(run('Isso'),null)
 a.equal(run('Isso e o valor?',{},prev),null)
 a.match(run('Isso',{},prev).reply,/não tenho confirmação/)
 a.equal(run('Isso',{},prev+' E a comissão?'),null)
})
test('设备待查、换款、重邀、按钮失效及重复故障',()=>{
 a.equal(run(['Não tenho certeza do','modelo de iPad que eu tenho vou verificar um instante','Desculpe a demora para responder 😅']).id,6)
 const swap='Eu solicitei essa porque as opções a cima que me enviou, esta fora de estoque !'
 a.equal(run(swap,{},'Escada?').id,7)
 a.doesNotMatch(run(swap,fresh,'Escada?').reply,/qual modelo/i)
 const ask='Cê tem que mandar de novo o convite pra mim pedir'
 a.equal(run(ask).id,8)
 a.doesNotMatch(run(ask,fresh).reply,/vitrine/)
 const err=['Não consigo solicitar a mostra','O botão fica sem pode toca']
 a.equal(run(err).id,9)
 a.equal(run(err,{},'Pode mandar um print do botão?').action,'manual')
 a.equal(run([...err,{side:'in',image:true,body:''}]).action,'manual')
 a.equal(run('O botão fica sem pode toca'),null)
})

test('投流及设置指引通过真实发送前安全校验，原拦截项仍有效',()=>{
 const {valid}=require('./inbox.cjs')
 a.ok(valid(run('Isso',{},'GMV Max. Você quer saber se os vídeos podem receber impulsionamento?').reply))
 a.ok(valid(run('Não tenho certeza do modelo de iPad que eu tenho vou verificar').reply))
 a.ok(!valid('Eu garanto a aprovação!'))
 a.ok(!valid('Clique <a>'))
})

test('重邀仅在新鲜空申请记录下提示同款入口，重复重邀转人工',()=>{
 const t='Cê tem que mandar de novo o convite pra mim pedir'
 const ctx={name:'br',samples:[],at:Date.now()}
 a.match(run(t,ctx).reply,/vitrine/)
 a.equal(run(t,ctx,'Vou conferir se o convite ainda está ativo').action,'manual')
 a.equal(run(t,{}).action,'manual')
})
test('切换到有履约记录的商品时不延用申请话术，其他用户的申请不能作依据',()=>{
 const ask='Eu solicitei essa porque as opções acima que me enviou, esta fora de estoque !'
 a.equal(run(ask,{...fresh,samples:[{...active,stage:'已发货'}]},'Escada').action,'manual')
 a.match(run(ask,{...fresh,samples:[{...active,n:'outro'}]},'Escada').reply,/qual modelo/)
})
