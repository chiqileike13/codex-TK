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
test('resume from the same sample snapshot, skip completed lookups and current applicants',()=>{
 const names=[n,'second','third'],scope=[{n,group:'未匹配申请'},{n:'second',group:'未匹配申请'},{n:'third',group:'未匹配申请'}]
 const base={gaps:names,groups:scope}
 a.deepEqual(mod().pending(base,new Set(['third']),{[n]:{n,hit:false,loaded:true,empty:true,candidates:0,tab:'全部',at:new Date().toISOString()}}),['second'])
 a.throws(()=>mod().pending({...base,gaps:[n,n]},new Set(),{}))
 a.throws(()=>mod().pending({...base,gaps:[n,'outsider']},new Set(),{}))
 a.deepEqual(mod().pending({...base,gaps:[]},new Set(),{}),[])
})

