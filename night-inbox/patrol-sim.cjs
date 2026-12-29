'use strict'
// In-memory adapter: no filesystem-backed ledger, browser, subprocess, or remote inference.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),api=require('./inbox.cjs')
function simulator({freezeOnOpen,freeze=false,draftPolicy='local-templates',legacyRouting=false,baseline=__dirname,held=[],lost=false,failClick=false,query='',search,model,samples=[],sampleAt=null,sampleLookup=()=>{},reused=[],people=[],records={},hideOutbound=false,changeBeforeSend=false,oldState={}}={}){
 const drafts=[],files=new Map()
 let rows=[],q=query,sel='',draft='',clicks=0,inputCount=0,calls=0,opened=0,program=[],seen=structuredClone(oldState),captured=[]
 const view=()=>({top:sel,br:true,profile:sel,visible:true,button:1,enabled:!!draft,draft,shop:'1',can:true,active:true,selected:sel?[sel]:[],rows,query:q,msgs:rows.find(x=>x.name===sel)?.msgs||[],unreadCount:0,count:rows.length})
 let runtime
 const probe=()=>{if(freeze)throw Error('session-timeout');return view()}
 const sim={
  focus:probe,replaceStalled(){runtime.replacedStalled=true;freeze=false},
  threadRead:()=>({rows:view().msgs,full:true}),get:probe,search(v){q=v},dual(){if(q)throw Error('busy');const listed=rows.filter(r=>!hideOutbound||r.msgs.at(-1).side!=='out');return {rows:listed,count:listed.length,counts:{unread:0,unanswered:listed.length}}},
  open(n){if(freezeOnOpen===n){freeze=true;freezeOnOpen=null}if(freeze)throw Error('session-timeout');sel=n;opened++;return view()},poll(fn,ms,code){if(code==='receipt-late'&&lost)throw Error(code);const v=view();if(!fn(v))throw Error(code);return v},
  input(pt){if(pt&&changeBeforeSend){changeBeforeSend=false;view().msgs.push({side:'in',body:'Outra pergunta',time:'23:59'})}drafts.push({n:sel,pt});draft=pt;inputCount++},
  send(){clicks++;if(!failClick)rows.find(x=>x.name===sel).msgs.push({side:'out',body:draft,time:'22:00'});draft='';if(failClick)throw Error('cli-page-click')},
  cleanSearch(){},reconnect:probe
 }
 const fake={
  fs:{mkdirSync(){},existsSync:f=>files.has(f)||f.endsWith('seen.json')},'node:child_process':{spawnSync(){if(freeze)return {status:0};throw Error('process-disabled')}},
  './inbox.cjs':{...api,engine:'memory-only',wait(){},browser:(_c,_o,m)=>{runtime=m;if(freeze||freezeOnOpen)m.imTabs=1;return sim},read:f=>f.endsWith('seen.json')?seen:files.get(f)||{store:'s',shop:'1',draftPolicy},atomic:(f,o)=>{if(f.endsWith('seen.json'))seen=o;else files.set(f,structuredClone(o))},
  ask(cfg,data,record,prompt){calls++;captured.push({synced:[...files.keys()].filter(k=>k.includes('offline-inbox')&&!k.includes('draft-')).length,count:data.length,chars:JSON.stringify(data).length+prompt.length});if(model)throw Error('model-disabled');return data.map((x,i)=>({id:x.id,action:'manual',reason:'fixture'}))}},
  './review.cjs':{held:(_,n)=>held.includes(n),load:()=>({batches:[]}),rules:()=>[]},
  './followup.cjs':{...require('./followup.cjs'),notes:()=>({})},'./panel-data.cjs':{build:()=>({people:structuredClone(people)}),data:(key,d)=>records[key]??(key==='search-return'?search:key==='samples'?{at:sampleAt,stages:{},reused}:d||{}),samples:()=>samples},
  './reply-cases.cjs':{open:()=>({events(){},suggest(){return []},close(){}})},
  './reliability.cjs':{...require('./reliability.cjs'),acquire(){},owns:()=>true,release(){},begin(x){if(!x.allowed||x.expected.id!==x.current.id||x.state[x.k])throw Error('blocked');x.state[x.k]={handle:x.n,status:'pending',reply:x.pt,at:new Date().toISOString(),intent:{...x.expected,draftHash:x.draftHash}};x.save()}}
 }
 fake['node:fs']=fake.fs
 // Optional fixed fixture for the answer that precedes a local, verified
 // supplement. This process does not contact a real translation/draft API.
 if(typeof model==='function'){
  fake['./inbox.cjs'].ask=(_cfg,data)=>{
   calls++
   return data.map(x=>({id:x.id,...model(x)}))
  }
 }
 // A first-contact actor only becomes visible to the panel after the
 // in-memory chat capture, as in an actual incremental round.
 const build=fake['./panel-data.cjs'].build
 fake['./panel-data.cjs'].build=opts=>{
  const snapshot=build(opts)
  snapshot.people=snapshot.people.filter(p=>!p.firstContact||opts?.names?.includes(p.n)&&[...files.keys()].some(key=>key.endsWith('threads/'+p.n+'.json')||key.endsWith('threads\\'+p.n+'.json')))
  return snapshot
 }
 // Exercise the actual eligibility and pre-send checks, never the live sample tab.
 const inv=require('./sample-invite.cjs')
 fake['./sample-invite.cjs']={...inv,stage:(p,state,opts)=>inv.stage(p,state,{...opts,lookup:sampleLookup})}
 fake['./reply-sync.cjs']={...require('./reply-sync.cjs'),sync(_br,n,pt){
  const person=people.find(p=>p.n===n)
  if(person){
   const rows=structuredClone(view().msgs)
   if(rows.at(-1)?.side!=='out'||rows.at(-1)?.body!==pt)return false
   person.thread={n,rows,full:true,at:new Date().toISOString()}
   require('./workflow-view.cjs').classify(person)
  }
  return true
 }}
 if(legacyRouting)fake['./local-first.cjs']={...require('./local-first.cjs'),route:(m,x)=>x.prior}
 const requireSafe=name=>fake[name]||require(name)
 function load(f){
  const mod={exports:{}}
  const code=fs.readFileSync(path.join(baseline,f),'utf8')
  vm.compileFunction(code,['module','require','__dirname','process'],{filename:f})(mod,requireSafe,__dirname,{env:{},argv:[],pid:123})
  return mod.exports
 }
 fake['./offline-stage.cjs']=load('offline-stage.cjs')
 fake['./creator-policy.cjs']=load('creator-policy.cjs')
 fake['./lean-draft.cjs']=load('lean-draft.cjs')
 const app=load('manual.cjs')
 function round(messages,plan,scope){
  rows=messages.map(({n,rows:r})=>({name:n,preview:r.at(-1).body,stamp:'22:00',sources:['未回复'],msgs:r.map(m=>({...m,time:m.time||''}))}))
  const run={start:new Date(),usage:[],events:plan?.carry?.slice()||[]}
  if(scope){
   const scoped=app.execute(true,null,null,scope)
   return {...scoped,ok:!scoped.error}
  }
  app.execute(true,{run,plan,file:'memory-run'})
  program.push(run)
  return run
 }
 return {round,drafts,metrics:()=>({clicks,inputCount,calls,opened,captured,query:q,rounds:program.length,success:program.filter(r=>r.ok).length})}
}
module.exports={simulator}
