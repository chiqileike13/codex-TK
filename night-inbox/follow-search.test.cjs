'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const route=require('./routing.cjs')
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
test('recover only one exact displayed contact in the confirmed store, never a draft, prefix, or another query',()=>{
 a.equal(run(),1)
 for(const bad of [{hidden:true},{draft:'typing'},{query:'test'},{rows:['test.one.more']},{rows:['test.one','test.one']},
  {url:'https://seller-br.tiktok.com/affiliate/im?shop_id=999'},{url:'https://example.invalid/affiliate/im?shop_id=100'}])a.equal(run(bad),0)
})
