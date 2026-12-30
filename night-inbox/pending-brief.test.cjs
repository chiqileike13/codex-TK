'use strict'
const {test}=require('node:test'),a=require('node:assert/strict')
const N=require('./next-action.cjs'),G=require('./creator-guide.cjs'),T=require('./product-track.cjs')
const out=body=>({side:'out',body}),inc=body=>({side:'in',body})
const n='fixture',sku='BXG-3.2-D',stage='待审核',pid='123',sample={n,sku,pid,stage,application:'456',expiresAt:Date.now()+86400000}
const other='https://anbiux-br.pages.dev/inox-38/',actual='https://anbiux-br.pages.dev/inox-b7cbae/'
function person(body='Sim, quero fazer a parceria!'){
 const rows=[out('Topa a parceria com a escada de 3,8 m? '+other),inc(body)]
 const p={n,workflow:{},thread:{n,rows,full:true},samples:[{...sample}],creative:{idea:true}}
 T.attach([p],{},{})
 return p
}
test('positive collaboration after a different invitation sends the actual pending reference without transplanting an idea or eligibility',()=>{
 for(const body of ['Sim, quero fazer a parceria!','Topo a parceria!','Vou gravar um vídeo mostrando a escada na garagem.']){
  const p=person(body),rows=p.thread.rows,action=N.choose(p,rows)
  a.equal(action?.guide?.url,actual,body)
  a.match(action.reply,/3,2 m/)
  a.doesNotMatch(action.reply,/3,8|\?|aprovad|solicite/i)
  a.ok(!p.tracks[0].checks.型号适配&&!p.tracks[0].recommended)
  a.ok(!N.choose(p,rows,{guideHistory:[actual]})?.guide)
  rows.unshift(out(actual))
  a.ok(!N.choose(p,rows)?.guide)
 }
})
test('no unconfirmed reference on conflicting selections, missing evidence, unrelated service or ambiguous pending orders',()=>{
 for(const body of ['Prefiro a de 3,8 m','Não quero a parceria','Quero a parceria, mas qual a comissão?','Sim, quero a escada de alumínio','Obrigado!']){
  const p=person(body)
  a.ok(!N.choose(p,p.thread.rows)?.guide,body)
 }
 for(const change of [p=>p.workflow.conflict=true,p=>p.workflow.life='已发货',p=>delete p.samples[0].application,
  p=>p.tracks.push({...p.tracks[0],sku:'BXG-3.8-D',pid:'987',id:'other'})]){
  const p=person()
  change(p)
  a.ok(!N.choose(p,p.thread.rows)?.guide,String(change))
 }
})
test('pending material only asks about inox once without a guide',()=>{
 const p=person('Já solicitei a amostra.')
 p.tracks[0].materialPending=true
 const x=N.choose(p,p.thread.rows)
 a.match(x.reply,/inox.*serve/i)
 a.doesNotMatch(x.reply,/3,2|3,8|vídeo|modelo/)
 a.ok(!x.guide)
 p.thread.rows.push(out(x.reply),inc('Já solicitei a amostra.'))
 a.ok(!N.plan(p))
 a.ok(!N.choose(p,p.thread.rows)?.reply?.includes('?'))
})
test('a new aluminium preference and explicit agreement to inox each advance once',()=>{
 const p=person('Prefiro a escada de alumínio.')
 const rows=p.thread.rows
 rows[0]=out('Seu pedido é da escada de inox de 3,2 m.')
 T.attach([p],{},{})
 const answer=N.choose(p,rows)
 a.equal(answer?.step,'核对材质')
 a.ok(!answer.guide)
 rows.push(out(answer.reply),inc('Sim!'))
 T.attach([p],{},{})
 a.equal(N.choose(p,rows)?.guide?.url,actual)
})
test('semantic routing ignores old order SKUs and checks all sent versions of the pending SKU',()=>{
 const p=person(),track=p.tracks[0],rows=p.thread.rows
 const select=(sent=[],t=track)=>G.forTurn(rows,['BXG-3.8-A',t.sku],sent,{track:t,pending:1,applied:true,current:p})
 a.equal(select().guide?.url,actual)
 a.equal(select().flow.url,actual)
 a.ok(!select([actual]).guide)
 a.ok(!select([],{...track,materialPending:true}).guide)
 const ipad={...track,sku:'IPAD-PINK-3',checks:{...track.checks,型号适配:true}}
 rows[1]=inc('Quero gravar um unboxing do iPad rosa.')
 a.ok(!select(['https://anbiux-br.pages.dev/ipad-rosa-49463c/'],ipad).guide)
 rows[1]=inc('Quero a de 3,8 m.')
 a.ok(!select().guide)
})
test('scheduled path sends one corrective reference in memory and suppresses replay',()=>{
 const p=person(),rows=structuredClone(p.thread.rows)
 const io=require('./patrol-sim.cjs').simulator({model:true,draftPolicy:null,people:[p],samples:p.samples,sampleAt:new Date().toISOString()})
 const result=io.round([{n,rows}]),e=result.events[0]
 a.equal(e?.status,'sent',e?.reason||e?.error||result.error)
 a.equal(e.briefUrl,actual)
 a.ok(e.verified&&e.threadSynced)
 a.doesNotMatch(e.reply,/3,8|inox-38|\?/)
 io.round([{n,rows}])
 a.equal(io.metrics().clicks,1)
 a.equal(io.metrics().calls,0)
})
