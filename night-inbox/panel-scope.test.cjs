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
 return {build:m.exports.build,reads}
}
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
