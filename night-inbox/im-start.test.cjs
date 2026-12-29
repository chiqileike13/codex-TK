const {test}=require('node:test'),a=require('node:assert/strict'),{locate}=require('./im-start.cjs')
const cfg={shop:'111',target:'closed'},seller={targetId:'1',url:'https://seller-br.tiktok.com/homepage'},im={targetId:'2',url:'https://seller-br.tiktok.com/affiliate/im?shop_id=111'}
function fixture(pages){
 const m={createCount:0,openCount:0}
 const io={list:()=>pages,reopen(){m.openCount++;pages=[seller]},create(p,u){a.equal(p,seller);a.equal(new URL(u).searchParams.get('shop_id'),cfg.shop);m.createCount++;pages.push(im)},until(read,test,code){const v=read();if(!test(v))throw Error(code);return v}}
 return {m,io,go:(only=false)=>locate(cfg,only,io,m)}
}
test('restore missing IM once even with more than five unrelated pages',()=>{
 const x=fixture([seller,...Array(8).fill({url:'about:blank'})])
 a.equal(x.go(),im);a.equal(x.go(),im);a.equal(x.m.createCount,1)
})
test('bridge timeout or missing seller reopens store before IM',()=>{
 const x=fixture([]),read=x.io.list;x.io.list=()=>{x.io.list=read;throw Error('cli-page-list')}
 a.equal(x.go(),im);a.equal(x.m.openCount,1)
})
test('never open in existing-only mode or pick ambiguous IM',()=>{
 const x=fixture([seller]);a.throws(()=>x.go(true),/check-im-tab/);a.equal(x.m.createCount,0)
 a.throws(()=>fixture([im,{...im,targetId:'3'}]).go(),/multiple-im-tabs/)
})
test('lost open acknowledgement checks tabs without second open',()=>{
 const x=fixture([seller]),create=x.io.create;x.io.create=(...args)=>{create(...args);throw Error('timeout')}
 a.equal(x.go(),im);a.equal(x.m.createCount,1)
})
test('store list retries absence only and keeps exact identity',()=>{
 const verify=require('./im-start.cjs').verifyStore,c={store:'1',name:'A',region:'巴西'},s={storeId:'1',storeName:'A',platformName:'巴西'}
 let m={},i=0
 verify(()=>++i===3?[s]:[],c,()=>{},m)
 a.equal(i,3)
 for(const rows of [[s,s],[{...s,storeName:'B'}],[{...s,platformName:'US'}]])a.throws(()=>verify(()=>rows,c,()=>a.fail(),{}),/^Error: store$/)
 a.throws(()=>verify(()=>[],c,()=>{},{}),/^Error: store$/)
})

test('second consecutive timeout can wake a single chat tab before re-reading, without sending',()=>{
 const {preflight}=require('./im-start.cjs')
 for(const [reason,tabs,wakes] of [['session-timeout',1,1],['target-stale',1,0],['session-timeout',2,0]]){
  const m={imTabs:tabs},calls=[]
  const fail=()=>{throw Error(reason)}
  const result=preflight(fail,i=>{calls.push(i);if(i===1)fail();return 'ok'},()=>{},m,()=>calls.push('wake'))
  a.equal(result,'ok')
  a.deepEqual(calls,wakes?[1,'wake',2]:[1,2])
 }
})
