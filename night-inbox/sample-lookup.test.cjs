'use strict'
const {test}=require('node:test'),a=require('node:assert/strict')
const n='example.one',mod=()=>require('./sample-lookup.cjs')
test('waits for asynchronous tab and search cleanup without clearing another query',()=>{
 const states=[{tab:'待审核',busy:true},{tab:'全部',busy:true},{tab:'全部',busy:false,q:'',filtered:false}]
 a.equal(mod().settle(()=>states.shift(),()=>{},'全部','').busy,false)
 a.throws(()=>mod().settle(()=>({tab:'全部',q:'operator',busy:false}),()=>{},'全部',''))
 a.throws(()=>mod().settle(()=>({tab:'全部',q:'',busy:true}),()=>{},'全部',''))
})
const empty={n,q:n,tab:'全部',loaded:true,candidates:[],empty:true,busy:false,filtered:false,error:false}
test('patrol reuses the current lock and restores the original tab even on ambiguous results',()=>{
 for(const broken of [false,true]){
  let tab='待审核',query='',searches=0
  const call=(m,k,old)=>{
   if(m==='check')return {q:query,tab,busy:false,filtered:false}
   if(m==='tab'){tab=k;return true}
   if(m==='query'){a.equal(old,query);query=k;if(k)searches++;return true}
   if(m==='read')return {...empty,loaded:!broken}
  }
  const rows=[],go=()=>mod().search([n],call,()=>{},()=>false,row=>rows.push(row))
  if(broken)a.throws(go);else go()
  a.equal(query,'');a.equal(tab,'待审核');a.equal(searches,1);a.equal(rows.length,broken?0:1)
 }
})
test('skip an occupied sample search and do not take a new job at the end of a patrol',()=>{
 let writes=0
 const call=m=>{if(m==='check')return {q:'in use',tab:'全部',busy:false,filtered:false};writes++}
 a.throws(()=>mod().search([n],call,()=>{},()=>false,()=>{}))
 a.equal(writes,0)
 mod().search([n],()=>{writes++},()=>{},()=>true,()=>{})
 a.equal(writes,0)
})
test('default nickname, all channels and page size do not filter the list, operator filters still block',()=>{
 const field=(placeholder,value,select=true)=>({placeholder,value,select})
 const controls=[field('','达人昵称'),field('申请渠道','全部'),field('','50/页'),field('请选择','',false)]
 a.equal(mod().filtered(controls,false),false)
 a.equal(mod().filtered(controls,true),true)
 for(const c of [field('申请渠道','定向合作'),field('','商品名称'),field('','50/页',false),field('申请日期','今天'),field('商品','全部')])
  a.equal(mod().filtered([...controls,c],false),true)
})
test('new search needs a completed loading cycle and explicit empty state, not an empty DOM',()=>{
 a.equal(mod().resolve(n,empty).hit,false)
 for(const change of [{q:'other'},{tab:'待审核'},{loaded:false},{busy:true},{empty:false},{error:true},{filtered:true},{candidates:['example.one2']},{candidates:null}])
  a.equal(mod().resolve(n,{...empty,...change}),undefined)
})
test('fuzzy matches cannot transfer a status or applicant',()=>{
 const x={...empty,empty:false,candidates:['test.example',n],details:'Escada\n已过期\n价格： X',title:'Escada'}
 a.equal(mod().resolve(n,x).stage,'已过期')
 a.ok(!mod().resolve(n,{...x,candidates:[n,n]}))
 a.ok(!mod().resolve(n,{...x,candidates:['example.two']}))
 a.ok(!mod().resolve(n,{...x,candidates:[n],details:''}))
 a.ok(!mod().resolve(n,{...x,details:'Escada\n已取消'}).stage.includes('过期'))
})
test('a pending countdown is not the product, and only an exact pending record may provide identifiers',()=>{
 const title='Escada de inox 3,8 m',deadline='剩余 6 天'
 const x={...empty,empty:false,candidates:[n],details:'商品\n'+title+'\n'+deadline+'\n待审核',title:deadline}
 const m=mod(),item={title,id:'1234567891234567',pid:'1234567891234568',skuId:'1234567891234569',status:10}
 const group={n,items:[item],ids:[item.id],count:1,more:false}
 a.equal(m.resolve(n,x).title,title)
 a.equal(m.resolve(n,{...x,group}).application,item.id)
 for(const remaining of [60000,'60000',0]){
  const checked=m.resolve(n,{...x,group:{...group,items:[{...item,remaining}]}})
  a.equal(checked.expiresAt,Date.parse(checked.at)+Number(remaining))
 }
 for(const remaining of [null,undefined,'','6 days',-1]){
  a.equal(m.resolve(n,{...x,group:{...group,items:[{...item,remaining}]}}).expiresAt,undefined)
 }
 for(const bad of [{n:'other'},{more:true},{count:2},{ids:[]},{items:[{...item,status:20}]},{items:[{...item,title:'Escada 5 m'}]}])a.equal(m.resolve(n,{...x,group:{...group,...bad}}).application,undefined)
 a.ok(!m.resolve(n,{...x,details:'剩余 6 天\n待审核'}).title)
 a.ok(!m.resolve(n,{...x,details:'Escada 1\n待审核\nEscada 2\n已取消'}).title)
})
test('resume from the same sample snapshot, skip completed lookups and current applicants',()=>{
 const names=[n,'second','third'],scope=[{n,group:'未匹配申请'},{n:'second',group:'未匹配申请'},{n:'third',group:'未匹配申请'}]
 const base={gaps:names,groups:scope}
 a.deepEqual(mod().pending(base,new Set(['third']),{[n]:{n,hit:false,loaded:true,empty:true,candidates:0,tab:'全部',at:new Date().toISOString()}}),['second'])
 a.throws(()=>mod().pending({...base,gaps:[n,n]},new Set(),{}))
 a.throws(()=>mod().pending({...base,gaps:[n,'outsider']},new Set(),{}))
 a.deepEqual(mod().pending({...base,gaps:[]},new Set(),{}),[])
})

