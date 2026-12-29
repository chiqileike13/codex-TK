'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const build=x=>require('./sample-plan.cjs').plan(x)
const input={n:'br',rows:[{side:'in',body:'Posso gravar no quintal'},{side:'out',body:'Obrigada!'}],samples:[{pid:'1',sku:'BXG-3.8-D',stage:'待发货'}]}
test('未发货先通知，绝不报在途，草稿不获得外发权限',()=>{
 const x=build(input)
 a.equal(x.action,'draft');a.match(x.pt,/quintal/);a.doesNotMatch(x.pt,/a caminho/);a.ok(x.zh)
})
test('多款获批、已有通知和新问题均不自动出稿',()=>{
 for(const extra of [{samples:input.samples.concat(input.samples)},{rows:[...input.rows,{side:'out',body:'A amostra passou na análise!'}]},{rows:[...input.rows,{side:'in',body:'Qual a comissão?'}]},{unresolved:true},{held:true},{samples:[]}])a.notEqual(build({...input,...extra}).action,'draft')
})
test('缺货换款仅凭当前操作者确认的指令，不能跨账号套用',()=>{
 const v={...input,samples:[{pid:'1',sku:'TG-5.6-D',stage:'待审核'}]}
 a.notEqual(build(v).action,'draft')
 a.notEqual(build({...v,change:{n:'other',pid:'1'}}).action,'draft')
 a.match(build({...v,change:{n:'br',pid:'1',available:['BXG-3.2','BXG-3.8'],limited:true}}).pt,/3,2.*3,8/)
})
test('已提交梯具链接不得重复索要',()=>{
 a.notEqual(build({...input,samples:[{pid:'1',sku:'BXG-3.8-A',stage:'待审核'}],rows:[{side:'in',body:'na obra https://vt.tiktok.com/one'},{side:'out',body:'Obrigado!'}]}).action,'draft')
})

test('批次核稿页保留双语、人工例外并转义原文，无发送操作',()=>{
 const {prepare,render}=require('./sample-review.cjs')
 const rows=[input,{...input,n:'otro',unresolved:true}]
 const batch=prepare(rows)
 batch.next.br.result.pt+=' <script>demo</script>'
 const html=render(batch)
 a.match(html,/&lt;script&gt;/)
 a.doesNotMatch(html,/<script|<button|<form|src=/i)
 a.ok(html.includes(batch.next.br.result.zh))
 a.ok(html.includes(batch.next.otro.result.reason))
 a.ok(html.includes('@otro'))
})
