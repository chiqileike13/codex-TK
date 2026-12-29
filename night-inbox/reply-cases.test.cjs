const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),lib=require('./reply-cases.cjs')
test('only sent replies, stable repeat ingestion, approved policy distinct from examples',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'br-cases-')),d=lib.open(dir)
 try{
 const batch={events:['pending','skip','uncertain','sent'].map((status,n)=>({status,name:'sample_'+n,preview:'Tenho 3 perfis',reply:'Muito obrigado!'}))}
 d.events(batch,'test');d.events(batch,'test');assert.equal(d.stats().templates,1)
 assert.equal(d.suggest('Tenho 3 perfis')[0].confirmed,false)
 d.set('profiles','核对主账号');const h=d.suggest('Tenho 3 perfis')[0];assert.equal(h.direction,'核对主账号');assert.equal(h.confirmed,true);assert.ok(h.caseId)
 assert.doesNotMatch(JSON.stringify(h),/sample_|Muito obrigado/)
 assert.deepEqual(d.suggest('Tudo bem?'),[])
 }finally{d.close()}
})
test('remove contacts and detect topics',()=>{
 assert.doesNotMatch(lib.redact('WhatsApp 11 99999-1234 https://example.org @somebody'),/99999|example|somebody/)
 assert.ok(lib.topics('Através de IA').includes('ai'))
 assert.ok(lib.topics('Gostaria de outra cor').includes('extra'))
 assert.ok(lib.topics('Comissões?').includes('commission'))
})
test('live Date timestamps and JSON replay yield one confirmed case',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'br-live-')),d=lib.open(dir)
 try{
 const batch={events:[{name:'example',status:'sent',end:new Date(),reply:'Muito obrigado!',preview:'Tenho um iPad'}]}
 d.events(batch,'live');d.events(JSON.parse(JSON.stringify(batch)),'live')
 assert.equal(d.stats().templates,1)
 }finally{d.close();fs.rmSync(dir,{recursive:true,force:true})}
})
