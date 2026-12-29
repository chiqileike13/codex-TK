'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
function fixture(){
 const engine=path.join(__dirname,'fixtures','virtual'),file=n=>path.join(engine,'panel-'+n+'.json')
 const at='2026-12-29T02:00:00Z',handles=['primary','secondary','other']
 const docs=new Map(),reads=[]
 docs.set(file('samples'),{at,stages:{待审核:handles.flatMap(n=>[['','',n,'10万','','123','','','1 条申请'],['Escada inox 3.8']])}})
 docs.set(file('catalog'),[{title:'Escada inox 3.8',pid:'100',sku:'BXG-3.8-A'}])
 docs.set(file('account-groups'),[{primary:'primary',accounts:['secondary'],singleKey:'100'}])
 docs.set(path.join(engine,'seen.json'),{x:{handle:'secondary',status:'sent',reply:'Obrigado!',at}})
 docs.set(path.join(engine,'manual-123.json'),{events:[]})
 docs.set(path.join(engine,'last-run.json'),{file:path.join(engine,'manual-123.json')})
 for(const n of handles)docs.set(path.join(engine,'threads',n+'.json'),{at,full:true,rows:[
  {side:'out',body:'Você quer a escada de inox de 3,8 m?'},
  {side:'in',body:'Quero a de 3,8 m! Vou mostrar como guardar na garagem.'},
  {side:'out',body:'Obrigado!'}
 ]})
 const fakeFs={
  existsSync:f=>docs.has(f)||f===path.join(engine,'threads'),
  readFileSync:f=>f==='csv'?'达人用户名,商品名称\n':'csv',
  readdirSync:d=>d===engine?['manual-123.json']:handles.map(n=>({name:n+'.json',isFile:()=>true}))
 }
 const load=n=>({'./inbox.cjs':{engine,read:f=>{reads.push(path.relative(engine,f));return structuredClone(docs.get(f))}},
  './panel-sync.cjs':{file},fs:fakeFs}[n]||require(n))
 const m={exports:{}}
 new Function('require','module',fs.readFileSync(path.join(__dirname,'panel-data.cjs'),'utf8'))(load,m)
 return {build:m.exports.build,reads,docs,engine,file}
}
test('a patrol snapshot that only adds the repeated shop label keeps a complete waiting conversation eligible for the 48h recheck',()=>{
 const {build,docs,engine,file}=fixture()
 const n='waiting_person',at='2026-01-02T14:00:00Z',q='Que tal mostrar a escada de inox aberta e depois recolhida?'
 const rows=[{side:'out',body:'Olá!'}, {side:'in',body:'Bom dia',time:'Jan 1, 7:15 AM'}, {side:'out',body:q,time:'Jan 1, 9:02 AM'}]
 docs.set(path.join(engine,'threads',n+'.json'),{n,at,rows,full:true})
 docs.set(path.join(engine,'seen.json'),{sent:{handle:n,status:'sent',reply:q,at:'2026-01-01T12:02:21Z'}})
 const messages=rows.map(r=>({side:r.side,body:r.side==='out'?'SHOP NAME\n'+r.body:r.body,platformTime:r.time}))
 const snap={name:n,at:'2026-01-02T14:00:01Z',selected:true,draft:false,failed:false,messages}
 docs.set(file('local-history'),{snapshots:{[n]:snap}})
 const current=()=>build({names:[n]}).people[0]
 const p=current()
 assert.equal(p.thread.full,true)
 assert.equal(p.thread.rows.at(-1).body,q)
 assert.equal(p.workflow.due,true)
 const N=require('./next-action.cjs'),ledger=docs.get(path.join(engine,'seen.json'))
 assert.deepEqual(N.queue([p],ledger,[]).map(j=>j.name),[n])
 assert.equal(N.queue([p],{...ledger,x:{handle:n,status:'uncertain'}},[]).length,0)
 assert.equal(N.queue([p],ledger,[n]).length,0)
 for(const change of [{selected:false},{draft:true},{failed:true},{name:'another'}]){
  docs.set(file('local-history'),{snapshots:{[n]:{...snap,...change}}})
  assert.equal(current().workflow.due,false)
 }
 docs.set(file('local-history'),{snapshots:{[n]:snap}})
 const receipt=ledger.sent
 ledger.sent={...receipt,reply:'Different receipt'}
 assert.equal(current().workflow.due,false)
 ledger.sent=receipt
 const last=messages.at(-1)
 for(const change of [{body:'SHOP NAME\nOutro assunto\n'+q},{body:'UNKNOWN\n'+q},{platformTime:'Jan 2, 9:02 AM'},{image:true},{side:'in'}]){
  snap.messages=[...messages.slice(0,-1),{...last,...change}]
  assert.equal(current().workflow.due,false)
 }
 snap.messages=[...messages,{side:'in',body:'Sim!'}]
 assert.equal(current().thread.rows.at(-1).body,'Sim!')
 assert.equal(current().workflow.due,false)
})
test('scoped view uses exact deduplicated accounts, keeps product and sibling safeguards, skips raw histories',()=>{
 const {build,reads}=fixture()
 const full=build().people.find(x=>x.n==='secondary')
 assert.ok(reads.includes('manual-123.json'))
 reads.length=0
 const view=build({names:['secondary','secondary','unknown']})
 assert.deepEqual(view.people.map(p=>p.n),['secondary'])
 const [one]=view.people
 for(const k of ['samples','tracks','workflow','accountGroup','detailEligible'])assert.deepEqual(one[k],full[k])
 assert.equal(one.logs.some(l=>l.body==='Obrigado!'),true)
 assert.equal(reads.some(f=>f.startsWith('manual-')),false)
 assert.deepEqual(reads.filter(f=>f.startsWith('threads')), [path.join('threads','secondary.json')])
 assert.equal(reads.filter(f=>f==='seen.json').length,1)
 assert.equal(JSON.stringify(view).includes('other'),false)
})
test('an empty or invalid scope never falls back to a full build',()=>{
 const {build,reads}=fixture()
 assert.deepEqual(build({names:[]}).people,[])
 for(const names of ['abc',null,['../x'],[undefined],['.'],['..']])assert.throws(()=>build({names}))
 assert.equal(reads.length,0)
})
