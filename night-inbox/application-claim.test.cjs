'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const n='creator.test',now=Date.parse('2026-12-29T12:00:00Z'),pid='12345678912345678',sku='BXG-3.8-B',title='Escada de inox 3,8 m'
const q={n,title,pid,skuId:'12345678912345679',application:'12345678912345670',hit:true,empty:false,loaded:true,candidates:1,tab:'全部',stage:'待审核',at:new Date(now-5000).toISOString()}
const catalog=[{pid,sku,title}]
const out=body=>({side:'out',body}),inb=body=>({side:'in',body})
function person(t='Solicitei'){
 const rows=[out('Veja a escada de inox de 3,8 m, se quiser ideias: https://anbiux-br.pages.dev/inox-38/'),inb('Quero mostrar a organização em casa e na loja'),out('No convite da escada, toque em “Amostra grátis” se aparecer. A análise é manual.'),inb(t)]
 return {n,workflow:{},tracks:[],samples:[],thread:{n,rows,full:true},creative:{},works:[]}
}
const mod=()=>require('./application-claim.cjs')
test('only a new product claim after guidance, not a repeat, service question or approval, triggers a check',()=>{
 const C=mod()
 for(const s of ['Solicitei','Fiz o pedido, muito obrigado!','Pedi a amostra grátis.','Já solicitei 😊','Acabei de fazer o pedido'])a.ok(C.reported(person(s)),s)
 for(const s of ['Vou solicitar','Solicitei?','Solicitei mas apareceu um erro','Já enviei outro pedido','Pedi, vocês podem enviar amanhã?','Tá aprovado','Obrigado','Já recebi','Fiz o pedido em outra loja'])a.ok(!C.reported(person(s)),s)
 const p=person();p.thread.rows.unshift(inb('Eu já solicitei'))
 a.ok(!C.reported(p))
 for(const bad of [{n:'other'},{workflow:{conflict:true}},{samples:[{stage:'待审核'}]},{reviewHold:true},{thread:{...person().thread,full:false}}])a.ok(!C.reported({...person(),...bad}))
})
test('a verified single pending title can guide a reply but cannot stand in for an application number',()=>{
 const C=mod(),p=person()
 const result=C.match(p,q,catalog,now)
 a.equal(result.sku,sku);a.equal(result.application,q.application)
 for(const d of [{n:'other'},{hit:false},{loaded:false},{title:'剩余 6 天'},{stage:'已过期'},{stage:'待发货'},{tab:'待发货'},{candidates:2},{pid:'98765432198765432'},{at:new Date(now-30*60000).toISOString()}])a.ok(!C.match(p,{...q,...d},catalog,now))
 a.ok(!C.match(p,q,[...catalog,{...catalog[0],sku:'BXG-3.2-D'}],now))
 const plain={...q};delete plain.application;delete plain.pid;delete plain.skuId
 a.ok(!C.match(p,plain,catalog,now)?.application)
 const response=C.confirm(p,plain,catalog,now)
 a.ok(response?.reply?.includes('3,8 m'));a.match(response.reply,/análise/i);a.match(response.reply,/casa.*loja/)
 a.ok(!/solicite|toque|[?]|aprovad|https|enviamos/i.test(response.reply))
 a.ok(!C.confirm(p,q,[{...catalog[0],sku:'BXG-3.2-C'}],now))
})
test('only persist a fully identified application; do not compete with new official snapshots, later decisions or a different SKU',()=>{
 const C=mod(),verified=C.match(person(),q,catalog,now)
 const earlier=new Date(now-90000).toISOString()
 a.equal(C.visible(verified,earlier,[],now)?.application,q.application)
 for(const newer of [q.at,new Date(now).toISOString()])a.ok(!C.visible(verified,newer,[],now))
 for(const v of [{n,stage:'待审核',title},{n,stage:'待发货',pid},{n,stage:'处理中',title}])a.ok(!C.visible(verified,earlier,[v],now))
 a.ok(!C.visible({...verified,application:undefined},earlier,[],now))
 a.ok(!C.visible(verified,earlier,[],now+24*60*60000))
})

