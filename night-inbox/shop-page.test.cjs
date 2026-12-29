const test=require('node:test'),a=require('node:assert/strict')
const {responsive,readReady}=require('./shop-page.cjs')
test('sample recovery is scoped to a known store, explicit targets never switch',()=>{
 const {sampleTarget}=require('./shop-page.cjs')
 const a1={targetId:'1'},a2={targetId:'2'}
 let opens=0
 const open=()=>{opens++;return a2}
 a.equal(sampleTarget([a1,a2],null,null,x=>x===a2,open),a2)
 a.equal(sampleTarget([a1,a2],null,null,()=>false,open),a2)
 a.throws(()=>sampleTarget([a1],'2',null,()=>true,open))
 a.throws(()=>sampleTarget([],null,null,()=>false,open))
 a.equal(opens,1)
})
const tab=(id,p,shop='1')=>({targetId:id,url:'https://seller-br.tiktok.com/'+p+'?shop_id='+shop})
test('count drift recovers from one idle sample view, never an unrelated or busy tab',()=>{
 const {sampleLauncher}=require('./shop-page.cjs')
 const p=tab('x','affiliate/sample/sample-request'),other=tab('y','affiliate/sample/sample-request','2')
 a.equal(sampleLauncher([p,other],'1',true,()=>true),p)
 for(const pages of [[other],[p,p],[tab('h','homepage')]])a.equal(sampleLauncher(pages,'1',true,()=>true),undefined)
 a.equal(sampleLauncher([p],'1',false,()=>true),undefined)
 a.equal(sampleLauncher([p],'1',true,()=>false),undefined)
})
test('launcher only when locked, unique, idle and same shop',()=>{
 const {idleLauncher}=require('./shop-page.cjs')
 const im=tab('im','affiliate/im'),other=tab('no','affiliate/im','2')
 a.equal(idleLauncher([other,im],'1',true,()=>true),im)
 a.equal(idleLauncher([im],'1',false,()=>true),undefined)
 a.equal(idleLauncher([im,im],'1',true,()=>true),undefined)
 a.equal(idleLauncher([im],'1',true,()=>false),undefined)
 a.equal(idleLauncher([other],'1',true,()=>true),undefined)
})
test('skip dead tabs and never open from IM or another store',()=>{
 const tabs=[tab('a','affiliate/im'),tab('b','affiliate/creator','2'),tab('c','affiliate/creator'),tab('d','finance/cost-reconciliation')]
 const seen=[]
 a.equal(responsive(tabs,'1',t=>{seen.push(t.targetId);if(t.targetId==='c')throw Error('stale');return true}).targetId,'d')
 a.deepEqual(seen,['c','d'])
 a.equal(responsive(tabs,'1',()=>false),undefined)
})
test('read-only order readiness tolerates a transient empty CLI output, bounded',()=>{
 let n=0
 a.equal(readReady(()=>{if(++n===1)throw new SyntaxError('empty');return true},()=>{}),true)
 a.throws(()=>readReady(()=>{throw Error('wrong-shop')},()=>{}),/wrong-shop/)
 a.throws(()=>readReady(()=>false,()=>{}),/orders-not-ready/)
})
