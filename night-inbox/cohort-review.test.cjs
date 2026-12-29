'use strict'
require('node:test').test('later verified response keeps its original cohort, but expires on a new message or unrelated application',()=>{
 const a=require('node:assert/strict'),C=require('./cohort-review.cjs'),n='creator.test',at='2026-01-05T07:15:00Z'
 const original={n,group:'未匹配申请',audit:{contact:'first',contactAt:'2026-01-05T07:00:00Z'},receipts:1}
 const record={at,handle:n,status:'sent',receipt:'r',pt:'Verificado.',direction:'已按最新反馈核实'}
 const ledger={r:{handle:n,status:'sent',reply:record.pt}},rows=[{side:'in',body:'Mensagem'},{side:'out',body:record.pt}]
 const p={n,thread:{at,full:true,rows},samples:[],tracks:[],workflow:{stage:'等待回复'}}
 const out=C.afterContact(original,p,record,ledger)
 a.equal(out.group,original.group);a.equal(out.memo,record.direction);a.equal(out.audit.respondedAt,at)
 for(const change of [{handle:'other'},{at:original.audit.contactAt},{pt:'wrong'},{receipt:'old'}])a.ok(!C.afterContact(original,p,{...record,...change},ledger))
 rows.push({side:'in',body:'new'});a.ok(!C.afterContact(original,p,record,ledger))
})
require('node:test').test('a new message invalidates the next step and lookup, not the separately proven past receipt',()=>{
 const assert=require('node:assert/strict'),m=require('./cohort-review.cjs'),n='fixture'
 const at='2026-01-01T00:00:00Z',audit={at,status:'已发送'},e={at,status:'sent',handle:n,receipt:'ok',pt:'Teste'},state={ok:{reply:e.pt,handle:n,status:'sent'}}
 const p={n,thread:{full:true,rows:[{side:'out',body:e.pt}]}}
 assert.equal(m.history(p,audit,[e],state).historical,true)
 for(const bad of [{at:null},{handle:'someone'},{pt:'changed'},{status:'hold'},{receipt:'other'}])assert.equal(m.history(p,audit,[{...e,...bad}],state),undefined)
 assert.equal(m.history(p,{status:'未查到申请',at},[e],state),undefined)
 assert.equal(m.history(p,audit,[e,e],state),undefined)
})
const test=require('node:test'),assert=require('node:assert/strict')
const review=require('./cohort-review.cjs')
const row={name:'abc',id:'m1',reply:'Obrigado',verified:true,threadSynced:true,status:'sent'}
const p={n:'abc',thread:{full:true,rows:[{side:'out',body:row.reply}]},workflow:{},samples:[],tracks:[]}
test('only reconcile distinct receipts and require matching outbound chat',()=>{
 const receipts=review.receipts([row,row,{...row,id:'m2'},{...row,name:'def',verified:false}])
 assert.equal(receipts.size,1)
 assert.equal(receipts.get('abc').length,2)
 assert.throws(()=>review.receipts([row,{...row,name:'def'}]))
 assert.throws(()=>review.verify(p,receipts.get('abc')))
 assert.ok(review.verify(p,[row]))
 assert.throws(()=>review.verify({...p,thread:{full:false}},[row]))
})
test('no sample, expired application, mismatch or missing evidence cannot be recommended',()=>{
 const checks=Object.fromEntries(review.steps.map(k=>[k,true]))
 const t={id:'i',sku:'BXG-3.8-B',pid:'p',stage:'待审核',checks,recommended:true,routes:['账号达标'],inferred:[],values:{}}
 const state=changes=>review.project({...p,tracks:[{...t,...changes}]}).group
 assert.equal(state({}),'建议通过')
 for(const bad of [{routes:[]},{deferred:true},{applicationExpired:true},{checks:{...checks,具体拍法:false}},{stage:'已完成'}])assert.notEqual(state(bad),'建议通过')
 assert.equal(review.project(p).group,'未匹配申请')
 assert.notEqual(review.project({...p,tracks:[t],workflow:{conflict:true}}).group,'建议通过')
})
test('notes expire when the conversation or applications change, no raw conversation in report',()=>{
 const key=review.anchor(p)
 const note={key,memo:'已记录',next:'留档'}
 assert.equal(review.project(p,note).memo,note.memo)
 assert.notEqual(review.project({...p,inboxPreview:{text:'new'}},note).memo,note.memo)
 assert.notEqual(review.project({...p,samples:[{application:'1'}]},note).memo,note.memo)
 assert.ok(!JSON.stringify(review.project(p,note)).includes(row.reply))
})
test('unique matching invitation, accepted specific comparison and actual application backfill model, not another size',()=>{
 const E=require('./progress-evidence.cjs')
 const r=[{side:'out',body:'Escada de inox de 3,8 m. https://anbiux-br.pages.dev/inox-38/ Topa gravar essa comparação?'},{side:'in',body:'Vamos gravar em casa.'},{side:'in',body:'Consigo mostrar a comparação de uma pessoa e como cabe no porta malas.'}]
 const s={sku:'BXG-3.8-X',stage:'待审核',application:'10'}
 assert.equal(E.correlate(r,[s]).get(s).values.型号,true)
 for(const wrong of [{...s,sku:'BXG-3.2-A'},{...s,application:undefined}])assert.notEqual(E.correlate(r,[wrong]).get(wrong).values.型号,true)
 assert.notEqual(E.correlate([...r.slice(0,1),{side:'in',body:'Aceito participar'}],[s]).get(s).values.型号,true)
})
test('two product proposals never convert a refusal or a bare request into creative evidence',()=>{
 const E=require('./progress-evidence.cjs')
 const s={sku:'BXG-3.8-X',stage:'待审核',application:'10'}
 for(const body of ['Não vou gravar na obra','Gravo vídeos de qualidade','A de 3,2 é a que quero','Quero solicitar a amostra']){
  const rows=[{side:'out',body:'Escada de inox de 3,8 m. https://anbiux-br.pages.dev/inox-38/'},{side:'in',body}]
  const t=E.correlate(rows,[s]).get(s).values
  assert.notEqual(t.创意,true)
  assert.notEqual(t.型号,true)
 }
})
test('explicit application and a home building scene answer belong only to the invited ladder',()=>{
 const s={sku:'BXG-3.8-B',stage:'待审核',application:'10'},E=require('./progress-evidence.cjs')
 const r=[{side:'out',body:'Escada de inox de 3,8 m. https://anbiux-br.pages.dev/inox-38/'},
  {side:'in',body:'Eu já solicitei amigo'},
  {side:'out',body:'Em que situação você usaria a escada no vídeo?'},
  {side:'in',body:'Tenho obras na minha casa que poderia usar pra ótimos conteúdos'}]
 const check=rs=>E.correlate(rs,[s]).get(s).values
 assert.equal(check(r).型号,true)
 assert.equal(check(r).创意,true)
 assert.equal(check(r.slice(0,3)).创意,undefined)
 assert.notEqual(check([...r,{side:'in',body:'Quero a de 3,2 m'}]).型号,true)
 assert.notEqual(check([...r.slice(0,3),{side:'in',body:'Não vou gravar na obra da minha casa'}]).创意,true)
})
