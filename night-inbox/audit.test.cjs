const test=require('node:test'),assert=require('node:assert/strict'),a=require('./audit.cjs'),i=require('./inbox.cjs')
test('union retains unread evidence and does not duplicate a conversation',()=>{
 const x=a.merge([{name:'u'},{name:'both'}],[{name:'both',preview:'recent'},{name:'r'}])
 assert.equal(x.count,3);assert.deepEqual(x.counts,{unread:2,unanswered:2});assert.equal(x.rows[1].unread,true);assert.equal(x.rows[1].preview,'recent')
 assert.equal(a.merge([],[]).count,0)
})
test('unknown status is not silently recorded as read',()=>{
 const s=a.snap({rows:[],top:'x',msgs:[{body:'ok',time:'3:00 PM'}],selected:[]},'x')
 assert.equal(s.unread,null);assert.equal(s.messages[0].platformTime,'3:00 PM')
 assert.equal(a.stats({count:3,events:[{status:'sent'},{status:'uncertain'}]}).unprocessed,1)
})
test('only approved commission wording allowed',()=>{
 assert.equal(i.valid('A comissão aparece no convite. Com um bom volume de vendas, podemos conversar sobre uma comissão maior e uma parceria de longo prazo.'),true)
 assert.equal(i.valid('A sua comissão será de 20%'),false)
})
test('night batch isolates missed receipt and protects replays',()=>{
 const fs=require('fs'),os=require('os'),path=require('path'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'br-fixture-'))
 let current='',draft='',sent=[],calls=0
 const view=()=>({br:true,active:true,shop:'test',visible:true,selected:[current],top:current,profile:current,can:true,enabled:!!draft,button:1,rows:[],draft,msgs:[{side:'in',time:'3:00 PM',body:'Quero participar '+current}]})
 const br={threadRead:()=>({rows:view().msgs,full:true}),dual:()=>a.merge([{name:'one',preview:'Quero participar one'}],[{name:'two',preview:'Quero participar two'}]),get:view,open:n=>{current=n;return view()},input:t=>draft=t,send:()=>{draft='';sent.push(current)},poll:fn=>{if(draft){assert.ok(fn(view()));return view()}if(current==='one')throw Error('page-timeout');let x=view();x.msgs.push({side:'out',body:'Oi, tudo bem?' });assert.ok(fn(x));return x},cleanSearch(){}}
 const fake={...i,engine:dir,wait:()=>{},browser:()=>br,ask:(c,jobs,cb)=>{calls++;cb({input_tokens:50,output_tokens:20});return jobs.map(x=>({id:x.id,action:'reply',reply:'Oi, tudo bem?',reason:'合作交流'}))}}
 const load=n=>({'./inbox.cjs':fake,'./panel-data.cjs':{build:()=>({people:[]}),data:()=>({}),samples:()=>[]},'./review.cjs':{held:()=>false,load:()=>({}),rules:()=>[]},'./followup.cjs':{notes:()=>({}),kind:()=>'',video:()=>'',videos:()=>[],mayInvite:()=>false}}[n]||require(n))
 let m={exports:{}}
 new Function('require','module',fs.readFileSync(path.join(__dirname,'manual.cjs'),'utf8'))(load,m)
 i.atomic(path.join(dir,'local.json'),{shop:'test',store:'store'})
 fs.writeFileSync(path.join(dir,"running"),String(process.pid))
 const run=()=>{let r={start:new Date(),events:[],usage:[]};m.exports.execute(true,{run:r,file:path.join(dir,'run.json')});return r}
 const r=run();assert.equal(r.error,undefined);assert.deepEqual(r.events.map(x=>x.status),['uncertain','sent']);assert.equal(r.stats.opened,2);assert.equal(r.stats.sent,1)
 run();assert.deepEqual(sent,['one','two']);assert.equal(calls,1)
})

