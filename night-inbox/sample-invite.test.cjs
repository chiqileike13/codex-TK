'use strict'
const {test}=require('node:test'),a=require('node:assert/strict')
const mod=()=>require('./sample-invite.cjs')
const n='creator.one',now=Date.parse('2026-01-02T00:00:00Z'),at=new Date(now-25000).toISOString()
const out=body=>({side:'out',body}),inb=body=>({side:'in',body})
const offer=out('Oi! Somos da ANBIUX. Topa gravar um vídeo da escada de inox de 3,8 m?')
const q={n,tab:'全部',loaded:true,hit:false,at,candidates:0,empty:true}
const person=(...rows)=>({n,workflow:{},samples:[],tracks:[],thread:{n,full:true,rows:[offer,...rows]},fans:120,avg:15})
const title='Escada Dobrável 3,9 m Aço carbono'
const expired={...q,hit:true,stage:'已过期',title,candidates:1,empty:false}
const card=inb('免费样品申请\n已取消\n免费样品\n'+title)
test('a willing creator can apply without qualifying for recommendation, no prior question is repeated',()=>{
 const p=person(inb('Topo sim'))
 const x=mod().action(p,q,now)
 a.match(x.reply,/amostra grátis/i);a.match(x.reply,/convite/i);a.doesNotMatch(x.reply,/\?|aprovad|enviamos/i)
 a.equal(x.sampleStep,'first');a.equal(p.tracks.length,0)
 a.ok(mod().action({...p,tracks:[{stage:'待确认商品'}]},q,now))
 a.ok(!mod().action({...p,tracks:[{stage:'待确认商品',pid:'1'}]},q,now))
 for(const v of [{n:'other'},{at:new Date(now+3000).toISOString()},{at:new Date(now-1800000).toISOString()},{empty:false},{tab:'待审核'},{hit:true},{loaded:false},{candidates:1}])
  a.ok(!mod().action(p,{...q,...v},now))
})
test('no duplicate invitation by text or receipt; pending sample, risk, pause, rejection, weak intent and cross-account are protected',()=>{
 const model=mod()
 for(const text of ['Cade a escada?', 'Não quero','Acho que não.','Quero só se tiver cachê','Já pedi a amostra','Topo sim, mas já solicitei','Vou gravar no telhado','Obrigado','商品已添加到橱窗','Não tenho iPad','Quero uma amostra reembolsável','Topo sim. Qual é a comissão?'])a.ok(!model.action(person(inb(text)),q,now),text)
 for(const guide of ['Se aparecer a opção de amostra grátis no convite, você pode fazer o pedido por lá.','Pode solicitar a amostra grátis por lá.','No convite, toque em “Amostra grátis”.']){
  a.ok(!model.action(person(out(guide),inb('Topo sim')),q,now),guide)
  a.ok(model.guided(guide))
 }
 const p=person(inb('Tenho interesse!'))
 for(const d of [{samples:[{stage:'待审核'}]},{tracks:[{stage:'已发货'}]},{reviewHold:true},{workflow:{conflict:true}},{workflow:{life:true}},{workflow:{declined:true}},{thread:{...p.thread,full:false}},{n:'wrong'}])
  a.ok(!model.action({...p,...d},q,now))
 a.ok(!model.action(p,q,now,{prior:['Você pode pedir a amostra grátis no convite.']}))
})
test('explicitly expired request needs matching product and current platform proof, never treat a cancellation as an expiry',()=>{
 const p=person(out('Pode pedir a amostra grátis no convite.'),card,inb('O prazo expirou, posso pedir de novo?'))
 const x=mod().action(p,expired,now)
 a.equal(x.sampleStep,'renew');a.match(x.reply,/3,9 m/);a.match(x.reply,/novo pedido/i)
 for(const change of [{stage:'已取消'},{stage:'已拒绝'},{title:'Escada de 5,6 m'},{stage:'待审核'},{candidates:2}])a.ok(!mod().action(p,{...expired,...change},now))
 a.ok(!mod().action(p,q,now))
 a.ok(!mod().action(person(card,out(x.reply),inb('O pedido expirou')),expired,now))
 a.ok(!mod().action(person(card,inb('Já fiz um novo pedido. O antigo expirou.')),expired,now))
})
test('selected supplemental guidance is exact, one-time and can never ask while waiting',()=>{
 const p=person(inb('Topo sim'),out('Como você vai gravar?')),S=require('./selected-follow.cjs')
 p.workflow.waiting=true
 const state={one:{handle:n,status:'sent',reply:p.thread.rows.at(-1).body,at}},d={kind:'application',reason:'只补申请入口',lookup:q}
 a.ok(!mod().action(p,q,now))
 const r=S.prepare(p,state,d,now)
 a.equal(r.action.sampleStep,'first')
 a.doesNotMatch(r.action.reply,/\?/)
 a.ok(S.recheck(p,r,state,now))
 for(const u of [{...q,n:'other'},{...q,hit:true},{...q,at:new Date(now).toISOString()}])a.ok(!S.recheck(p,{...r,d:{...d,lookup:u}},state,now))
 a.ok(!S.prepare(p,{...state,x:{handle:n,status:'uncertain'}},d,now))
 p.samples.push({stage:'待审核'})
 a.ok(!S.recheck(p,r,state,now))
})
