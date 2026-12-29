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
test('a first ladder video is different from declining the ladder or an application',()=>{
 const m=mod(),scene=inb('Do lado da minha casa'),yesUse=inb('Eu usaria sim'),need=inb('Só que não tenho essa escada')
 const ask=out('Você já gravou algum vídeo de vendas com outro modelo de escada? Se tiver, pode me mostrar por aqui?')
 const reply=inb('Ainda não'),p=person(scene,yesUse,need,ask,inb('Bom dia'),reply)
 const action=m.action(p,q,now)
 a.equal(action?.sampleStep,'first')
 a.match(action.reply,/ao lado da sua casa/)
 a.equal(m.validated(p,q,action,now),true)
 a.equal(m.action(p,{...q,hit:true,empty:false,candidates:1,stage:'待审核'},now),undefined)
 a.equal(m.action(p,q,now,{prior:['Pode solicitar uma amostra pelo convite.']}),undefined)
 for(const x of [person(scene,need,ask,reply),person(scene,yesUse,need,out('Já fez o pedido da escada?'),reply),
  person(scene,yesUse,need,ask,inb('Ainda não. Quanto vocês pagam?')),person(scene,yesUse,need,ask,inb('Ainda não quero.')),
  person(scene,yesUse,need,inb('Já solicitei'),ask,reply),person(scene,yesUse,need,ask,{...reply,pics:['x']}),
  person(scene,yesUse,need,ask,inb('Não quero mais'),reply)])a.equal(m.action(x,q,now),undefined)
})
test('only changed willing inbound actors are looked up in the current slot, honour receipts and stop time',()=>{
 const one=person(inb('Topo sim')),m=mod(),checked=[]
 const lookup=(keys,stop,row)=>{a.equal(stop(),false);checked.push(...keys);row(q)}
 const args={now,lookup,stop:()=>false}
 const run=(p,state={})=>m.stage([p],state,args)
 a.equal(run(one).get(n)?.action.sampleStep,'first')
 a.equal(run(person(inb('Oi'))).size,0)
 a.equal(run(person(inb('Já solicitei a amostra'))).size,0)
 a.equal(run(person(inb('Topo sim'),out('Tudo bem!'))).size,0)
 a.equal(run(one,{x:{handle:n,status:'uncertain'}}).size,0)
 a.equal(run(one,{x:{handle:n,status:'sent',reply:'No convite, toque em “Amostra grátis”.'}}).size,0)
 a.equal(m.stage([one],{}, {...args,stop:()=>true}).size,0)
 a.deepEqual(checked,[n])
 for(const wrong of [{...q,n:'another'},{...q,stage:'待审核',hit:true,empty:false,candidates:1}]){
  const plan=m.stage([one],{}, {...args,lookup:(keys,stop,row)=>row(wrong)})
  a.equal(plan.get(n)?.action,undefined)
 }
 const result=m.stage([one],{}, {...args,lookup(){throw Error('busy')}})
 a.equal(result.get(n).reason,'lookup-unverified')
 a.ok(!result.get(n).action)
})
test('detect alternate instruction wording, no claim that merely explaining manual review counts as guiding',()=>{
 const m=mod()
 for(const text of ['Você pode fazer o pedido por lá se a opção de amostra aparecer no convite.','Abra o convite e toque em “Amostra grátis”.','Peça a amostra pelo convite.','Você pode fazer um novo pedido de amostra grátis.'])a.ok(m.guided(text),text)
 a.ok(!m.guided('Cada pedido de amostra passa por análise manual da supervisão.'))
 a.ok(!m.guided('Obrigada por solicitar a amostra grátis!'))
})
test('same episode cannot trigger another solicitation even if first message is out of context',()=>{
 const first=mod().action(person(inb('Topo sim')),q,now)
 a.ok(mod().guided(first.reply))
 a.ok(!mod().action(person(out(first.reply),inb('Topo sim')),q,now))
 a.ok(!mod().intent(person(inb('Topo sim, mas estou sem acesso à conta'))))
 a.ok(!mod().intent(person(inb('Topo sim. Pode mandar no WhatsApp?'))))
})
test('new and expired inquiries use only current verification, question content and actor',()=>{
 const A=mod(),p=person(inb('Como faço para solicitar uma amostra grátis?'))
 const s=A.action(p,q,now)
 a.equal(s.sampleStep,'first')
 a.ok(A.validated(p,q,s,now))
 a.ok(!A.validated(p,q,{...s,reply:'Pode pedir duas.'},now))
 a.ok(!A.validated(p,q,s,now+21*60000))
 a.ok(!A.validated({...p,samples:[{stage:'待审核'}]},q,s,now))
 for(const t of ['Não posso gravar. Como faço para solicitar uma amostra grátis?', 'Achei a entrega cara, como faço para solicitar uma amostra grátis?','Amostra paga?', 'Como faço para receber o pagamento?','Já solicitei, como faço para receber?','Posso receber a amostra e vender depois?'])a.ok(!A.intent(person(inb(t))),t)
 const p2=person(card,inb('O pedido expirou, posso solicitar outra amostra?')),r=A.action(p2,expired,now)
 a.equal(r.sampleStep,'renew')
 a.ok(A.validated(p2,expired,r,now))
})
test('unknown prior receipt is not permission to renew an expired order',()=>{
 const p=person(card,inb('Expirou o tempo e não falaram nada'))
 a.equal(mod().stage([p],{x:{handle:p.n,status:'pending'}},{lookup(){throw Error('must not search')}}).size,0)
})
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

function trial(p,options={}){
 const {simulator}=require('./patrol-sim.cjs'),keys=[],input=[{n,rows:structuredClone(p.thread.rows)}]
 let proof=options.proof||q
 const io=simulator({people:[structuredClone(p)],sampleLookup(names,stop,row){
  keys.push(...names)
  if(proof==='busy')throw Error('sample-session-timeout')
  if(proof)row({...proof,at:new Date().toISOString()})
 },...options})
 return {io,keys,run:()=>io.round(input).events[0],set:value=>{proof=value}}
}
test('scheduled message flow obtains current proof locally, syncs one receipt and never replays an invitation',()=>{
 for(const [p,proof,kind] of [[person(inb('Topo sim')),q,'first'],[person(card,inb('O prazo expirou, posso pedir de novo?')),expired,'renew']]){
  const {run,io,keys}=trial(p,{proof}),first=run()
  a.equal(first.status,'sent');a.equal(first.sampleStep,kind)
  a.ok(first.verified&&first.threadSynced&&first.replyZh)
  a.equal(run().status,'seen');a.equal(io.metrics().clicks,1);a.equal(io.metrics().calls,0)
  a.deepEqual(keys,[n])
 }
})
test('lookup outage retains a business-only request for recheck instead of a speculative reply or model fallback',()=>{
 const {run,io,set}=trial(person(inb('Topo sim')),{proof:'busy'})
 a.equal(run().status,'read-error')
 a.equal(io.metrics().calls,0);a.equal(io.metrics().clicks,0)
 set(q)
 a.equal(run().status,'sent');a.equal(run().status,'seen')
 a.equal(io.metrics().clicks,1)
})
test('first contact added by this exact capture starts from the new local row and respects a newly discovered hold',()=>{
 const p={...person(inb('Tenho interesse!')),firstContact:true}
 const x=trial(p)
 a.equal(x.run().sampleStep,'first');a.equal(x.io.metrics().clicks,1)
 const held=trial({...p,reviewHold:true})
 held.run();a.equal(held.io.metrics().clicks,0);a.deepEqual(held.keys,[])
})
test('a completed lookup is not lost when a later sample search times out',()=>{
 const first=person(inb('Tenho interesse!')),name='creator.two',second={...first,n:name,thread:{...first.thread,n:name}}
 const results=mod().stage([first,second],{},{now,lookup(keys,stop,row){row(q);throw Error('sample-session-timeout')}})
 a.equal(results.get(n)?.action?.sampleStep,'first');a.equal(results.get(name)?.reason,'lookup-unverified')
})
test('never send on input change; uncertain click is only inspected on re-entry',()=>{
 const x=trial(person(inb('Topo sim')),{changeBeforeSend:true})
 a.equal(x.run().status,'changed');a.equal(x.io.metrics().clicks,0)
 const y=trial(person(inb('Topo sim')),{failClick:true})
 a.equal(y.run().status,'uncertain');a.equal(y.run().status,'uncertain')
 a.equal(y.io.metrics().clicks,1);a.deepEqual(y.keys,[n])
})
test('understands Brazilian sample requests with an opening and split acceptance, without replacing a different issue',()=>{
 for(const text of ['Topo sim! Como faço pra pedir a amostra?', 'Gostaria de receber uma amostra grátis para gravar o vídeo.', 'Tenho interesse em fazer uma parceria!', 'Eu gostaria de solicitar uma amostra da escada.', 'Boa tarde, gostaria de uma amostra grátis', 'Como faço para pedir a amostra gratuita?', 'Quero fazer parceria com vocês 😊']){
  a.equal(mod().intent(person(inb(text)))?.kind,'first',text)
 }
 a.equal(mod().intent(person(inb('Topo sim!'),inb('Como faço pra pedir a amostra?')))?.asks,true)
 for(const text of ['Tenho interesse, mas o convite não chegou.', 'Topo sim! Já solicitei.', 'Topo sim, qual a comissão?', 'Como funciona a parceria?', 'Como pedir uma amostra? E a taxa fixa?', 'Quero fazer parceria com vocês mas meu pedido está pendente.']){
  a.ok(!mod().intent(person(inb(text))),text)
 }
})
test('expiry alone is not consent to reapply; new submission, refusal, resubmission instructions and other issues take priority',()=>{
 for(const text of ['O pedido expirou e já mandei outro pedido.', 'O pedido expirou mas não tenho mais interesse.', 'Expirou. Não precisa mais.', 'Expirou. Fiz outro pedido.', 'O prazo expirou, mas só trabalho com cachê.', 'Esse pedido expirou. Fiz uma nova solicitação.', 'Expirou e agora quero outra escada de 5,6 m.','O meu pedido expirou.']){
  a.ok(!mod().action(person(card,inb(text)),expired,now),text)
 }
 a.equal(mod().action(person(card,inb('O pedido expirou e ainda tenho interesse.')),expired,now)?.sampleStep,'renew')
})

test('substantive filming plans preserve the relevant context; shelf events alone are never consent',()=>{
 for(const [text,why] of [['Sim, vou mostrar uma tarefa do meu dia a dia com a escada.',/dia a dia/],['Estou reformando a casa e já me imagino gravando a pintura dos quartos com a escada.',/pintura/],['Posso gravar com a escada, poderia mandar uma para o vídeo?',/gravar/],['Vamos fazer uma parceria?',/parceria/],['Preciso de uma amostra para entender o funcionamento antes de gravar.',/conhecer/]]){
  const a1=mod().action(person(inb(text)),q,now)
  a.equal(a1?.sampleStep,'first',text);a.match(a1.reply,why);a.ok(require('./inbox.cjs').valid(a1.reply));a.ok(!a1.reply.includes('?'))
 }
 const shelf=inb('商品已添加到橱窗'),yes=inb('Boa noite, eu topo a parceria!')
 a.ok(!mod().action(person(shelf),q,now))
 a.equal(mod().action(person(shelf,yes,shelf),q,now)?.sampleStep,'first')
 const cases=person(shelf,yes)
 cases.thread.rows[0]=out('A capa para iPad e o kit de MacBook Neo estão no convite.')
 const conditional=mod().action(cases,q,now)
 a.match(conditional.reply,/produto compatível/)
 a.doesNotMatch(conditional.reply,/da escada/)
 for(const text of ['Quero fazer um vídeo com a escada se tiver cachê.', 'Topo gravar com a escada. Será que chega em 3 dias?', 'Vou mostrar uma tarefa no telhado com a escada.', 'Vou mostrar uma tarefa no meu vídeo mas já pedi a amostra.','Vou mostrar a escada, mas preciso de autorização pra usar suas fotos.', 'Preciso de uma amostra. O link do convite não abre.'])a.ok(!mod().action(person(inb(text)),q,now),text)
})
test('a cancellation card may be followed by confirmation of the OLD application, never treat later resubmission as the old one',()=>{
 const old=inb('Solicitei essa, se precisar solicito outra'),done=inb('O prazo expirou, ainda tenho interesse')
 const p=person(card,old,out('Entendi, a equipe analisa cada pedido.'),done)
 a.equal(mod().action(p,expired,now)?.sampleStep,'renew')
 a.ok(!mod().action(person(card,old,done,inb('Já solicitei outra. Expirou a anterior.')),expired,now))
 a.ok(!mod().action(person(card,inb('Fiz outro pedido'),done),expired,now))
})
test('only relevant evidence from an interested creator can enrich an existing response, never send the supplement on its own',()=>{
 const m=mod(),p=person(inb('Tenho interesse sim'),out('Você tem algum vídeo para compartilhar?'),inb('Fiz esse vídeo de música, olha: https://vt.tiktok.com/sample/'))
 const a1=m.action(p,q,now)
 a.equal(a1?.combine,true)
 const base='Obrigado pelo link! Vou conferir o vídeo de música que você mandou.'
 const signed=m.combine(p,q,a1,base,now)
 a.ok(signed?.startsWith(base));a.match(signed,/Amostra grátis/);a.ok(require('./inbox.cjs').valid(signed))
 for(const text of ['', '😊💛','Solicite uma amostra pelo convite.','Seu pedido está em análise.','O produto está esgotado.','Qual é o modelo do seu iPad?','Só um momento, por favor.'])a.ok(!m.combine(p,q,a1,text,now))
 a.ok(!m.combine(p,expired,a1,base,now));a.ok(!m.combine(p,q,a1,base,now+1500000))
 a.ok(!m.combine(person(inb('Segue meu vídeo')),q,a1,base,now))
})

test('one real dispatcher pass joins the approved answer and instruction and keeps evidence ahead of the one-click receipt',()=>{
 const p=person(inb('Tenho interesse sim'),out('Você tem algum vídeo para compartilhar?'),inb('Fiz esse vídeo de música, olha: https://vt.tiktok.com/sample/'))
 const base='Obrigado pelo link! Vou conferir o vídeo de música que você mandou.'
 const model=()=>({action:'reply',reply:base,reason:'fixture'})
 const x=trial(p,{model}),e=x.run()
 a.equal(e.status,'sent');a.equal(e.sampleStep,'first');a.ok(e.verified&&e.threadSynced)
 a.ok(e.reply.startsWith(base));a.equal(e.reply.match(/Amostra grátis/g)?.length,1)
 x.run();a.equal(x.io.metrics().clicks,1);a.equal(x.io.metrics().calls,1)
 const noAnswer=trial(p)
 noAnswer.run();a.equal(noAnswer.io.metrics().clicks,0)
 const pending=trial(p,{model,proof:{...expired,stage:'待审核'}})
 a.doesNotMatch(pending.run().reply||'',/Amostra grátis/)
 const lost=trial(p,{model,failClick:true})
 a.equal(lost.run().status,'uncertain');a.equal(lost.run().status,'uncertain');a.equal(lost.io.metrics().clicks,1)
})
test('prior explicit willingness can resolve a short product follow-up or an expiry complaint; never qualify politeness by itself',()=>{
 const m=mod()
 a.equal(m.action(person(inb('Pretendo fazer o vídeo como uma dica para os amigos'),out('Adorei a ideia.'),inb('Beleza, mas e a escada?')),q,now)?.sampleStep,'first')
 a.equal(m.action(person(inb('Quero fazer um vídeo com a escada para mostrar uma tarefa do dia a dia')),q,now)?.sampleStep,'first')
 a.equal(m.action(person(inb('Quero gravar com a escada.'),out('Vamos continuar a conversa.'),inb('Vendi multímetros e mostrei a escada. Tem alguma posição?')),q,now)?.combine,true)
 for(const t of ['Beleza, mas e a escada?', 'Ok 🤝','Obrigada', 'Bom dia!', 'Tem alguma posição?'])a.ok(!m.intent(person(inb(t))),t)
 const renewal=person(card,inb('Solicitei essa aí'),inb('Se quiser solicito outra'),out('Entendi. Vamos aguardar.'),inb('O prazo expirou e não tive resposta.'))
 a.equal(m.action(renewal,expired,now)?.sampleStep,'renew')
 const t=trial(renewal,{proof:expired})
 a.equal(t.run().status,'sent');t.run();a.equal(t.io.metrics().clicks,1)
 a.ok(!m.action(person(card,inb('Se quiser solicito outra'),out('Ok!'),inb('Expirou, mas não quero mais participar.')),expired,now))
})
