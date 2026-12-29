'use strict'
const {test}=require('node:test'),a=require('node:assert/strict')
const run=()=>require('./cohort-followup.cjs')
const at='2026-01-01T01:10:00Z',n='test.example'
test('keep search findings and communication outcomes separate, verify recipient, kind, lookup and actual delivery',()=>{
 const q={n,at,tab:'全部',empty:true,loaded:true,hit:false,candidates:0}
 const state={one:{handle:n,reply:'Pode solicitar a amostra grátis pelo convite.',status:'sent'}}
 const e={id:'one',name:n,status:'sent',sampleStep:'first',sampleAt:at,attempt:at,reply:state.one.reply,verified:true,threadSynced:true}
 const p={n,samples:[],thread:{n,full:true,rows:[{side:'in',body:'Topo'},{side:'out',body:e.reply}]}}
 const old={product:'沟通合作',memo:'有意愿',audit:{status:'未查到申请'}}
 const good={key:require('./cohort-review.cjs').anchor(p),next:'等平台申请',memo:'已说明入口',result:'first'}
 const check=(event=e,d=good)=>run().applications([p],{[n]:old},{[n]:q},[],[],event?[event]:[],state,{[n]:d})[n]
 a.equal(check().audit.status,'未查到申请')
 a.equal(check().audit.contact,'first')
 a.equal(check().audit.at,at)
 for(const event of [null,{...e,sampleStep:'renew'},{...e,sampleAt:'unknown'},{...e,verified:false},{...e,name:'second'}])a.throws(()=>check(event))
 a.throws(()=>check(e,{...good,key:'stale'}))
 a.throws(()=>check(e,{...good,result:'wait'}))
 a.throws(()=>check(null,{...good,result:'wait'}))
 old.key=good.key
 a.equal(check(null,{...good,result:'prior'}).audit.contact,'prior')
 p.samples.push({stage:'待审核'})
 a.throws(()=>check(null,{...good,result:'prior'}))
})
test('a simple lookup gap is not evidence of missing applications or rejection',()=>{
 const x={n,at,tab:'全部',empty:true,loaded:true,hit:false,candidates:0}
 a.equal(run().sample(n,x).status,'未查到申请')
 for(const d of [{n:'wrong'},{loaded:false},{candidates:1},{hit:undefined},{empty:false},{tab:'待审核'},{at:null}])
  a.throws(()=>run().sample(n,{...x,...d}))
 const rec={n,at,tab:'全部',hit:true,stage:'已过期',title:'Example'}
 const old={n,items:[{pid:'1',id:'2',created:'3',title:'Example'}]}
 a.equal(run().sample(n,rec,old,old).status,'已过期')
 for(const key of ['pid','id','created','title']){
  const changed={n,items:[{...old.items[0],[key]:'different'}]}
  a.throws(()=>run().sample(n,rec,old,changed))
 }
 a.throws(()=>run().sample(n,{...rec,stage:'已取消'},old,old))
})
test('exactly one corroborated send per targeted account, no attempts outside the list',()=>{
 const s={one:{handle:n,reply:'Boa tarde',status:'sent'}}
 const e={id:'one',name:n,status:'sent',attempt:at,reply:s.one.reply,verified:true,threadSynced:true}
 const person={n,thread:{n,full:true,rows:[{side:'out',body:e.reply}]}}
 const result=run().verify([person],[e],s)
 a.equal(result.get(n).status,'已发送')
 for(const list of [[e,e],[{...e,name:'another'}],[{...e,verified:false}],[{...e,threadSynced:false}],[{...e,status:'uncertain'}],[{...e,reply:'changed'}]]){
  a.throws(()=>run().verify([person],list,s))
 }
 a.throws(()=>run().verify([{...person,thread:{...person.thread,rows:[...person.thread.rows,...person.thread.rows]}}],[e],s))
 a.throws(()=>run().verify([person],[e],{...s,other:s.one}))
 a.equal(run().verify([person],[{name:n,status:'read-error'}],s).size,0)
})
test('do not retain an obsolete no-match badge once the chat or application changes',()=>{
 const {project,anchor}=require('./cohort-review.cjs')
 const p={n,samples:[],tracks:[],thread:{n,rows:[]}}
 const note={key:anchor(p),audit:{status:'未查到申请',at}}
 a.equal(project(p,note).audit.status,note.audit.status)
 p.thread.rows.push({side:'in',body:'Pedi a amostra'})
 a.equal(project(p,note).audit,undefined)
})

