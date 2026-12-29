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
test('a verified claim carries the platform expiry through to follow-up, never an invented deadline',()=>{
 const C=mod(),expiresAt=now+3600000
 const s=C.match(person(),{...q,expiresAt},catalog,now)
 a.equal(s.expiresAt,expiresAt)
 a.equal(C.match(person(),q,catalog,now).expiresAt,undefined)
 a.equal(C.match(person(),{...q,expiresAt:now},catalog,now),undefined)
 a.equal(C.match(person(),{...q,expiresAt:'tomorrow'},catalog,now),undefined)
 a.equal(C.visible(s,new Date(now-60000).toISOString(),[],expiresAt),undefined)
})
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
test('the scheduled path handles a bare self-report with an actual per-product check, not a repeated invitation or question',()=>{
 const {simulator}=require('./patrol-sim.cjs'),p=person(),input=[{n,rows:structuredClone(p.thread.rows)}]
 const seen=[]
 const sim=simulator({people:[p],records:{catalog},sampleLookup(names,stop,row){
  seen.push(...names);row({...q,at:new Date().toISOString()})
 }})
 const e=sim.round(input).events[0]
 a.equal(e.status,'sent');a.equal(e.applied,true);a.equal(e.claimVerified,sku)
 a.ok(e.verified&&e.threadSynced);a.ok(!e.sampleStep);a.doesNotMatch(e.reply,/toque|solicite|[?]/i)
 a.match(e.reply,/casa.*loja/)
 sim.round(input);a.equal(sim.metrics().clicks,1);a.equal(sim.metrics().calls,0);a.deepEqual(seen,[n])
})
test('an unverified claim cannot become a fake approval, another solicitation, or a lost receipt',()=>{
 const {simulator}=require('./patrol-sim.cjs')
 for(const data of [{...q,stage:'已取消'},{...q,n:'another'},{...q,title:'剩余 6 天'},{...q,empty:true,hit:false,candidates:0}]){
  const p=person(),sim=simulator({people:[p],records:{catalog},sampleLookup(names,stop,row){row({...data,at:new Date().toISOString()})}})
  const e=sim.round([{n,rows:p.thread.rows}]).events[0]
  a.ok(!e.claimVerified&&!e.sampleStep);a.doesNotMatch(e.reply||'',/toque|solicite|aprovad|em análise/i)
 }
})
test('exact pending carbon model selects its own brief; no cross-use of the earlier inox guide or repeated question',()=>{
 const C=mod(),p=person(),G=require('./creator-guide.cjs')
 const title='Escada de aço carbono 3,1 m',sku='TG-3.1-C',proof={...q,title},products=[{title,pid,sku}]
 const answer=C.confirm(p,proof,products,now)
 a.equal(answer?.guide?.url,G.urls.find(s=>s.endsWith('/carbono-31/')))
 a.match(answer.reply,/3,1 m/);a.match(answer.reply,/casa.*loja/)
 a.ok(G.safe(G.attach(answer.reply,answer.guide,require('./inbox.cjs').valid),answer.guide,require('./inbox.cjs').valid))
 a.ok(!C.confirm(p,{...proof,application:undefined,pid:undefined,skuId:undefined},products,now))
 const {simulator}=require('./patrol-sim.cjs'),input=[{n,rows:structuredClone(p.thread.rows)}]
 const sim=simulator({people:[p],records:{catalog:products},sampleLookup(names,stop,row){row({...proof,at:new Date().toISOString()})}})
 const e=sim.round(input).events[0]
 a.equal(e.status,'sent');a.equal(e.briefUrl,answer.guide.url)
 a.ok(!e.reply.includes('inox-38'));a.equal(e.reply.split('https://').length,2)
 sim.round(input);a.equal(sim.metrics().clicks,1)
})
test('an exact application between snapshots permits only the verified matching brief in a selected reply',()=>{
 const {simulator}=require('./patrol-sim.cjs'),p=person(),C=mod()
 const row=C.match(p,q,catalog,now)
 p.samples=[row]
 a.deepEqual(C.supplements([p],[]).map(x=>x.sku),[sku])
 a.equal(C.supplements([p],[{n,stage:'已发货',pid}]).length,0)
 a.equal(C.supplements([{...p,samples:[{...row,application:''}]}],[]).length,0)
})

