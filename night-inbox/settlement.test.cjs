'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const policy=require('./creator-policy-24.cjs'),{replyRoute}=require('./manual.cjs'),{valid}=require('./inbox.cjs')
const msg=body=>({side:'in',body}),out=body=>({side:'out',body})
const approved='No momento, trabalhamos apenas com comissão sobre as vendas pelo TikTok Shop. Não fazemos pagamentos por fora da plataforma. Se esse formato funcionar para você, ficaremos felizes em conversar.'

test('30B answers only with the confirmed TikTok Shop text, including before draft selection',()=>{
 for(const body of ['支持线下结算吗？','可以通过 Pix 私下转账吗？','可以在平台外支付佣金吗','能否私下结算？','Vocês fazem pagamentos fora da plataforma?','Dá pra receber a comissão por fora do TikTok Shop?','Vcs pagam por fora?','Pode pagar direto por Pix?','Vocês pagam via Pix?','Aceitam pagamento offline?','Tem como acertar por fora?','Podem pagar o cachê fora do TikTok?']){
  const rows=[out('Oi!'),msg(body)]
  assert.equal(policy.feeReply(rows),approved,body)
  for(const draft of [undefined,{reply:'Oi!'}])assert.equal(replyRoute(rows,draft),'commissionOnly',body)
 }
 assert.equal(policy.feeReply([msg('O pagamento pode ser'),msg('por fora?')]),approved)
 assert.ok(valid(approved)&&!policy.unsafeReply(approved))
 assert.ok(!valid(approved+' Posso pagar por Pix.'))
 assert.ok(!valid('Pagamos por Pix.'))
})
test('30B keeps ordinary commissions, negations, disputes, purchases and unrelated requests separate',()=>{
 for(const body of ['Qual a comissão?','Quando recebo pelo TikTok Shop?','Pode pagar a compra por Pix?','Pix?','Recebo o saque do TikTok por Pix?','Posso gravar por fora da casa?','Não quero receber por fora','Não aceito pagamentos fora da plataforma','O pagamento por fora está atrasado','Cadê meu pagamento via Pix?','Não recebi o pagamento por fora','Pode fazer o reembolso por Pix?','Vocês pagam o frete via Pix?','佣金怎么结算？','不接受线下结算','之前的线下结算还没到账','可以线下退款吗','不需要线下结算，谢谢']){
  assert.equal(policy.feeReply([msg(body)]),undefined,body)
 }
 assert.equal(policy.feeReply([msg('Cobro um valor fixo por vídeo')]),policy.feeTexts.general)
})
test('30B considers only new text and preserves stop, privacy and evidence checks',()=>{
 const q=msg('Vocês pagam por fora?')
 for(const rows of [[q,out(approved)],[q,out(approved),msg('Tudo bem')],[q,msg('Não me mande mais mensagens')],[q,msg('不要再联系我')],[q,msg('Minha chave Pix é meu telefone')],[q,msg('https://example.org/')],[q,{...msg(''),pics:['file']}],[{...q,image:true}]]){
  assert.equal(policy.feeReply(rows),undefined)
 }
})
