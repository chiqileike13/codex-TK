'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {match,forTurn,groupAccounts,annotate}=require('./creator-policy.cjs')
const rows=body=>[{side:'in',body}]
const cases=[
 'Não recebi o convite para solicitação da amostra',
 'Vou postar nas minhas 5 contas',
 'Solicitei três modelos diferentes mas quero apenas um',
 'Mesmo se não for aprovado me avise',
 'Pois então foi recusado kk',
 'Quantos vídeos seriam?',
 'Vcs investem em GMV max?',
 'Te envio os códigos',
 'Cupom pra live?',
 'Divulguei pelo WhatsApp em um grupo',
 'Tem suporte para a caneta?',
 'Adoraria mostrar outra cor',
 'Meu namorado tem um Neo e consegui gravar nele',
 'Já vendi escadas em live mas não tenho link',
 'Mas não ficaria sem graça?',
 'Adoro parcerias a longo prazo'
]
cases.forEach((s,i)=>test('确认规则 '+(8+i),()=>{
 const p=forTurn(rows(s),{mayInvite:true})
 assert.deepEqual(p.ids,[8+i])
 if(p.quick)assert.ok(require('./inbox.cjs').valid(p.quick.reply))
}))
test('只回答当前来信，区分笔托和赠笔',()=>{
 const body='A capa do iPad tem suporte para a caneta?'
 assert.equal(forTurn([...rows(body),{side:'out',body:'Sim!'},...rows('Ok')],{}),undefined)
 const q=forTurn(rows(body),{}).quick
 assert.ok(require('./inbox.cjs').valid(q.reply))
 assert.ok(q.reply.includes('guardar'))
 assert.equal(forTurn(rows(body+' Pode mandar a caneta?'),{}).quick,undefined)
 assert.equal(forTurn(rows(cases[0]),{mayInvite:false,applied:true}).quick,undefined)
})
test('旧卡片、尚待批准、拒绝合作、无法直播不误判',()=>{
 for(const t of ['免费样品申请 待审核 Porta-Caneta','Se a amostra for aprovada, eu lhe aviso','Não quero uma parceria a longo prazo','Live seria complicado pois não tenho o produto','Fiz dois pedidos uma escada prata e outra cor de ouro'])assert.deepEqual(match(t),[])
 assert.ok(!match('Minha amostra ainda não foi aprovada').some(r=>r.id===12))
})
test('同人确认才按款查重，换款不继承本批限制',()=>{
 const person=n=>({n,tags:[],samples:[{stage:'待审核',pid:'p1'}],advice:{decision:'A'}})
 const a=person('main'),b=person('secondary'),m=new Map([[a.n,a],[b.n,b]])
 const g=[{primary:a.n,accounts:[b.n],singleKey:'p1'}]
 groupAccounts(m,[])
 assert.equal(b.advice.decision,'A')
 groupAccounts(m,g)
 assert.equal(b.advice.decision,'C')
 assert.ok(a.accountGroup.single)
 a.samples[0].pid='p2'
 groupAccounts(m,g)
 assert.ok(!a.accountGroup.single)
})
test('直播实绩只转人工，换当款备用 Brief',()=>{
 const p={thread:{rows:rows(cases[13])},tags:[],ladder:{qualifies:false,missing:false},advice:{decision:'B'}}
 annotate(p)
 assert.equal(p.advice.decision,'C')
 assert.ok(p.reviewReason.includes('直播'))
 const g=require('./creator-guide.cjs')
 const guide=g.select(rows(cases[14]),['IPAD-PINK-3'],['https://anbiux-br.pages.dev/ipad-rosa-49463c/'])
 assert.equal(guide?.slug,'ipad-rosa-49463c-b')
})

test('已手动标记长期合作也支持意向筛选，不能自动设为重点',()=>{
 const p={thread:{rows:rows(cases[15])},tags:['长期合作']}
 annotate(p)
 assert.deepEqual(p.tags,['长期合作','长期合作意向'])
 assert.ok(!p.priority)
})

test('数量下限按第13条处理',()=>assert.deepEqual(match('Existe uma quantidade mínima de vídeos que vocês esperam que eu publique?').map(r=>r.id),[13]))

test('邀请未收到可以从同款直接申请，不重复引导有申请的人',()=>{
 const first=forTurn(rows('Não recebi o convite'),{mayInvite:true,applied:false})
 assert.match(first.quick.reply,/pedir a amostra grátis/)
 assert.ok(require('./inbox.cjs').valid(first.quick.reply))
 assert.match(forTurn(rows('Está fora de estoque'),{applied:true}).hint,/不能重复申请/)
 assert.equal(forTurn(rows('Está fora de estoque'),{applied:true}).quick,undefined)
 assert.equal(forTurn(rows('Oi 😊'),{}),undefined)
})
