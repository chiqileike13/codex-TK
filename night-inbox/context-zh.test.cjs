'use strict'
const {test}=require('node:test'),a=require('node:assert/strict')
const {apply,ref}=require('./context-zh.cjs')
const t=(body,side='in')=>({side,body})
test('a short answer follows the question, not a stale topic',()=>{
 const rows=[t('Qual modelo da escada você quer?','out'),t('A de 3,8m'),t('Já pediu a amostra?','out'),t('Sim'),t('Você já gravou com a escada?','out'),t('Sim'),t('Não')]
 apply(rows,'person',{},{});a.match(rows[1].zh,/3.8 米/);a.match(rows[3].zh,/申请/);a.match(rows[5].zh,/拍过/);a.doesNotMatch(rows[6].zh||'',/申请|拍过/)
})
test('context entries match sender, previous words and handle',()=>{
 const rows=[t('Já publicou?','out'),t('Já')],db={[ref('one',rows,1)]:'已经发了。'}
 apply(rows,'one',{},db);a.equal(rows[1].zh,'已经发了。')
 for(const [name,first,side] of [['two','Já publicou?','in'],['one','Já chegou?','in'],['one','Já publicou?','out']]){
 const r=[t(first,'out'),t('Já',side)];apply(r,name,{},db);a.notEqual(r[1].zh,'已经发了。')
 }
})
test('preserve links and evidence, distinguish order count from money',()=>{
 const rows=[t('Quantas vendas vieram desse vídeo?','out'),t('30 vendas'),t('Vamos fechar essa parceria'),t('Faturamento R$ 300'),t('https://vt.tiktok.com/example/')]
 apply(rows,'one',{},{});a.match(rows[1].zh,/30 单/);a.match(rows[2].zh,/合作/);a.doesNotMatch(rows[2].zh,/关闭/);a.ok(!rows[3].zh);a.ok(!rows[4].pendingZh)
})
test('exact approved text wins, preserve the Portuguese original',()=>{
 const body='Vamos fechar essa parceria',r=[t(body)]
 apply(r,'one',{[body]:'关闭这家企业'},{});a.equal(r[0].body,body);a.ok(!r[0].pendingZh);a.doesNotMatch(r[0].zh,/关闭/)
})
