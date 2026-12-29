'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const ext=require('./creator-policy-24.cjs'),policy=require('./creator-policy.cjs')
const msg=body=>({side:'in',body})
test('fixed fee check applies before draft selection, including split quotes',()=>{
 const {replyRoute}=require('./manual.cjs')
 for(const draft of [undefined,{id:'mock',reply:'Obrigada!'}]){
  for(const turn of [[msg('Cobro 90 reais pra colocar na vitrine')],[msg('Meu cachê é de R$ 200 por vídeo')],[msg('Cobro pra gravar o vídeo'),msg('R$ 200')],[msg('Minha taxa é de 80 reais por live')]]){
   assert.equal(replyRoute(turn,draft),'commissionOnly')
   assert.equal(replyRoute([...turn,{side:'out',body:'Obrigada'},msg('Oi!')],draft),draft?'selected':'normal')
  }
  for(const text of ['Não cobro R$ 150 por vídeo','Não cobro valor fixo. Vendi R$ 150','Vendi R$ 150 na vitrine','A comissão é de 10%?','Meu vídeo teve 200 likes','Cobro 10% de comissão por vídeo']){
   assert.notEqual(replyRoute([msg(text)],draft),'commissionOnly',text)
  }
 }
})
test('a fixed quote belongs to this unanswered turn only',()=>{
 const quote=msg('Cobro 90 reais pra colocar na vitrine')
 const out={side:'out',body:'Obrigada pela proposta!'}
 assert.ok(ext.fixedQuote([quote,msg('tem interesse?')]))
 assert.ok(!ext.fixedQuote([quote,out,msg('Quero a amostra')]))
 assert.ok(!ext.fixedQuote([msg('Vocês trabalham com valor fixo?')]))
 assert.ok(!ext.fixedQuote([msg('Vendi R$ 150 na vitrine')]))
})
test('a fee for a showcase placement is a quote, ordinary sales figures are not',()=>{
 const fee=t=>ext.match(t).some(x=>x.id===30)
 for(const t of ['Tenho um valor estipulado de R$150 para adicionar a vitrine da minha conta.', 'Cobro 90 reais pra colocar na vitrine'])assert.ok(fee(t))
 for(const t of ['Vendi R$150 na vitrine','Adicionei o produto de R$150 na vitrine','Como faço para adicionar à vitrine?'])assert.ok(!fee(t))
})
const make=(...rows)=>({tags:[],samples:[{stage:'待审核',deadline:'剩余 1 天'}],creative:{draft:{}},thread:{full:true,rows}})
test('same manual work only with stable evidence',()=>{
 const old={status:'manual',evidence:'a'}
 assert.ok(ext.sameManual(old,'a'))
 assert.ok(!ext.sameManual(old,'b'))
 assert.ok(!ext.sameManual({status:'pending',evidence:'a'},'a'))
 assert.ok(!ext.sameManual({...old,reason:'other'},'a','quote'))
 assert.ok(ext.sameManual({...old,reason:'quote'},'a','quote'))
})
test('deadline does not override cooldown or missing time',()=>{
 const p=make({side:'out',body:'Como pretende gravar esse vídeo?'})
 p.logs=[]
 ext.annotate(p)
 assert.equal(p.urgent,true)
 const {remind}=require('./approved-policy.cjs')
 assert.equal(remind(p),'待核发送时间')
 p.logs.push({t:'已回读',body:p.thread.rows[0].body,at:new Date()})
 assert.equal(remind(p),'未满48小时')
 assert.equal(remind(p,Date.now()+48*3600000),'可补问一次')
})
test('chat product average only for ladder assessment',()=>{
 const p=make(msg('3,8 m'))
 p.fans=12000;p.avg=5878;p.sampleAvg=666
 const check=()=>require('./ladder-review.cjs').evaluate(p,'3.8 m',[{sku:'BXG-3.8-D'}])
 check();assert.equal(p.ladder.qualifies,true)
 p.avg=null;p.sampleAvg=8000;check();assert.equal(p.ladder.missing,true)
})
test('restriction and publishing delay suppress prompts until new evidence',()=>{
 const p=make(msg('Minha conta está suspensa, tive um imprevisto'))
 ext.annotate(p)
 assert.ok(p.pauseFollowup&&!p.creative.draft)
 assert.ok(p.tags.includes('延期发布'))
 assert.equal(ext.situation([...p.thread.rows,msg('Minha conta já está liberada e já publiquei')]).size,0)
})
test('creative freedom and previous faceless work',()=>{
 assert.ok(!ext.unsafeReply('Pode subir na escada seguindo as instruções de uso e com segurança.'))
 for(const pt of ['Filme do chão, sem subir','Não precisa subir na escada','Com os pés no chão','Grave no telhado','Pode subir no telhado']) assert.ok(ext.unsafeReply(pt),pt)
 assert.ok(policy.forTurn([msg('Posso gravar sem mostrar o rosto?')],{}).hint.includes('不露脸代表作'))
})
test('after a safety reminder only repeated risk needs escalation',()=>{
 const previous={side:'out',body:'Vamos filmar do chão, sem subir.'}
 assert.ok(!ext.repeatedRisk([previous,msg('Vou subir na escada')]))
 assert.ok(ext.repeatedRisk([previous,msg('Vou subir no telhado')]))
 assert.ok(!ext.repeatedRisk([previous,msg('Não vou subir na escada')]))
 assert.ok(!ext.repeatedRisk([msg('Vou subir na escada')]))
})
test('do not echo private contacts or confuse them with brief links',()=>{
 assert.ok(ext.unsafeReply('Seu número é (00) 00000-0000'))
 assert.ok(!ext.unsafeReply('Aqui vai a ideia 😊 https://example.org/1234567891234/'))
})
test('new service cases included in reply hints',()=>{
 const list=['Vou subir no telhado','Minha conta foi bloqueada','Tem cachê?','Não tenho a escada','Sem mostrar o rosto','Vendi sem ter a escada','Tive um imprevisto','Meu telefone','Vocês são do Brasil?','Como colocar o link?']
 list.forEach((s,i)=>assert.ok(policy.forTurn([msg(s)],{}).ids.includes(28+i),s))
})

test('30A direct replies only use approved commission texts and current turn',()=>{
 const {valid}=require('./inbox.cjs'),{replyRoute}=require('./manual.cjs')
 const rows=[msg('Tenho um valor estipulado de R$150 para adicionar à vitrine.'),msg('tem interesse?')]
 const pt=ext.feeReply(rows)
 assert.equal(pt,"Agradeço pela proposta! 😊 No momento, trabalhamos com comissão sobre as vendas, sem taxa fixa para inclusão na vitrine. Caso tenha interesse nesse formato, será um prazer conversar sobre a parceria!")
 assert.ok(valid(pt))
 assert.ok(!valid(pt+' Aceitamos R$150.'))
 assert.ok(!valid('Podemos pagar comissão de 50%.'))
 for(const t of ['Cobro R$ 250 por vídeo','Minha taxa é de 80 reais por live','Qual o cachê?','Trabalho só com valor fixo','Vocês trabalham com pagamento fixo?','Faço publi paga','Faço por R$ 100 por vídeo','Para colocar na vitrine é R$ 120']){
  const reply=ext.feeReply([msg(t)])
  assert.equal(replyRoute([msg(t)]),'commissionOnly',t)
  assert.ok(reply&&valid(reply)&&reply.includes('comissão sobre as vendas')&&!reply.includes('R$'),t)
  assert.equal(reply.includes('vitrine'),t.includes('vitrine'))
 }
 for(const t of ['Não cobro valor fixo','Não trabalho com cachê','Vendi R$ 150 na vitrine','Qual a comissão?','O produto custa R$150?','Cobro 10% de comissão por vídeo','O frete ficou em R$ 50','Sem cachê, só comissão','Preciso limpar o cache do TikTok','Meu cachê já foi pago','Quanto custa o frete?','Não aceito cachê']){
  assert.ok(!ext.feeReply([msg(t)]),t)
 }
 assert.ok(!ext.feeReply([...rows,{side:'out',body:pt},msg('Aceito a comissão')]))
 assert.ok(!ext.feeReply([...rows,msg('Não me mande mais mensagens')]))
})
