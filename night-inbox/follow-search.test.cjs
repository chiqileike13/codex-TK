'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const route=require('./routing.cjs')
test('a direct creator link must be cleared before a different account is searched',()=>{
 const current={visible:true,br:true,shop:'100',url:'/affiliate/im',cid:'12345678901234567',draft:'',query:''}
 const href=route.listEntry(current,'100')
 a.equal(href,'https://seller-br.tiktok.com/affiliate/im?shop_id=100&shop_region=BR')
 a.equal(route.listEntry({...current,cid:null},'100'),null)
 for(const d of [{visible:false},{query:'something'},{draft:'typed'},{br:false},{shop:'101'},{url:'/affiliate/creator'}]){
  a.throws(()=>route.listEntry({...current,...d},'100'))
 }
})
const run=(x={})=>{
 let count=0
 const card=name=>({querySelector:()=>({innerText:name,closest:()=>null,click:()=>{count++}})})
 const doc={hidden:!!x.hidden,querySelector:q=>q==='#imTextarea'?{value:x.draft||''}:{value:x.query??'test.one'},
  querySelectorAll:()=> (x.rows||['test.one.more','test.one']).map(card)}
 const url=new URL(x.url||'https://seller-br.tiktok.com/affiliate/im?shop_id=100')
 const found=route.selectExactRow('test.one','100',doc,url)
 a.equal(found,count===1)
 return count
}
test('recycled invisible search rows never receive a click; two visible matches still stop',()=>{
 const choose=(visible,draft='')=>{
  const clicked=[]
  const doc={hidden:false,querySelector:q=>q==='#imTextarea'?{value:draft}:{value:'test.one'},
   querySelectorAll:()=>visible.map((on,i)=>({querySelector:()=>({innerText:'test.one',closest:()=>null,click:()=>clicked.push(i),getClientRects:()=>on?[{}]:[]})}))}
  const ok=route.selectExactRow('test.one','100',doc,new URL('https://seller-br.tiktok.com/affiliate/im?shop_id=100'))
  a.equal(ok,clicked.length===1);return clicked
 }
 a.deepEqual(choose([false]),[])
 a.deepEqual(choose([false,true]),[1])
 a.deepEqual(choose([true,true]),[])
 a.deepEqual(choose([true,false],'unsent'),[])
})
test('recover only one exact displayed contact in the confirmed store, never a draft, prefix, or another query',()=>{
 a.equal(run(),1)
 for(const bad of [{hidden:true},{draft:'typing'},{query:'test'},{rows:['test.one.more']},{rows:['test.one','test.one']},
  {url:'https://seller-br.tiktok.com/affiliate/im?shop_id=999'},{url:'https://example.invalid/affiliate/im?shop_id=100'}])a.equal(run(bad),0)
})
test('the empty inbox can open the exact row before the first chat composer mounts',()=>{
 let clicks=0
 const urls=new URL('https://seller-br.tiktok.com/affiliate/im?shop_id=100')
 const doc={hidden:false,querySelector:q=>q.startsWith('input[')?{value:'test.one'}:null,
  querySelectorAll:()=>[{querySelector:()=>({innerText:'test.one',closest:()=>null,click:()=>clicks++,getClientRects:()=>[{}]})}]}
 a.equal(route.selectExactRow('test.one','100',doc,urls),true)
 const blank={...doc,querySelector:q=>q==='[class^="chatRoom-"]'?{firstElementChild:{className:'emptyWrapper-demo'}}:doc.querySelector(q)}
 a.equal(route.selectExactRow('test.one','100',blank,urls),true)
 const live={...blank,querySelector:q=>q==='[class^="chatRoom-"]'?{firstElementChild:{className:'chatMessages-demo'}}:doc.querySelector(q)}
 a.equal(route.selectExactRow('test.one','100',live,urls),false)
 const busy={...doc,querySelector:q=>q.startsWith('input[')?{value:'test.one'}:q==='#imTextarea'?null:{}}
 a.equal(route.selectExactRow('test.one','100',busy,urls),false)
 a.equal(clicks,2)
})
test('one read-only refresh recovers a blank header only for our own exact follow-up selection',()=>{
 const z={visible:true,shop:'100',br:true,query:'test.one',selected:['test.one'],url:'/affiliate/im',profile:'test.one',top:'',msgs:[{side:'out'}],draft:'',can:true,button:1}
 const ok=(d,done=false)=>route.retryMissingHeader({...z,...d},'test.one','100',done)
 a.equal(ok({}),true)
 a.equal(ok({},true),false)
 for(const d of [{profile:'other'},{draft:'unsent'},{top:'another'},{top:'test.one'},{query:''},{selected:[]},{cid:'ref'},{shop:'101'},{fail:true},{msgs:[{side:'in'}]},{visible:false}])a.equal(ok(d),false)
})
