const test=require('node:test'),a=require('node:assert/strict'),{plan,mark,ready}=require('./resume-local.cjs')
test('retry cohort has priority once, skips completed or cooling tasks',()=>{
 const {pick}=require('./resume-local.cjs')
 const q={'chat:a':{},'chat:b':{ok:true,priority:true},'chat:c':{tries:2,priority:true},'chat:d':{priority:true,next:300},samples:{ok:true}}
 a.deepEqual(pick(q,'chat',100),['chat:c','chat:a'])
 mark(q['chat:c'],true,'',101)
 a.deepEqual(pick(q,'chat',102),['chat:a'])
 a.deepEqual(pick(q,'samples'),[])
})
test('overdue retries advance even when fresh tasks keep arriving',()=>{
 const {pick}=require('./resume-local.cjs')
 const q={'chat:a':{},'chat:b':{},'chat:c':{},'chat:d':{tries:2,next:5,error:'page-timeout'},'chat:e':{ok:true}}
 a.deepEqual(pick(q,'chat',10),['chat:d','chat:a','chat:b'])
})
test('live read ignores hidden video cards and rejects wrong identity and mixed tab state',()=>{
 const ui=require('./panel-content.cjs').ui
 const active={contains:()=>true}
 const p={playCount:3,isLive:true,itemId:'1234567890123456789',uniquePrefix:'88-1'}
 const card={offsetWidth:1,closest:()=>({classList:active}),__reactFiberMock:{memoizedProps:p},querySelector:()=>null}
 const drawer={offsetWidth:1,innerText:'内容详情',closest:()=>null,className:'',querySelectorAll:s=>s==='.core-tabs-header-title'?[{innerText:'视频\n1'},{innerText:'直播\n1',classList:active}]:s.includes('videoCard')?[{offsetWidth:1,closest:()=>({classList:{contains:()=>false}})},card]:[]}
 const doc={querySelectorAll:s=>s==='.core-drawer'?[drawer]:s==='.core-tabs-header-title-active'?[{innerText:'免费样品'}]:[]}
 const read=Function('document','return ('+ui.toString()+')')(doc)
 a.equal(read('read',{idx:1,id:'88'}).items[0].type,'直播')
 a.equal(read('read',{idx:1,id:'89'}),null)
 p.isLive=false;a.equal(read('read',{idx:1,id:'88'}),null)
})
test('resume skips full snapshots and only reopens changed messages',()=>{
 const p={n:'abc',detail:'x',creatorDetail:{n:'abc',schema:2},thread:{full:true,rows:[{body:'Oi'}]},inboxPreview:{text:'Oi'}}
 a.deepEqual(plan([p],[]),{})
 p.inboxPreview.text='Nova'
 a.deepEqual(Object.keys(plan([p],[])),['chat:abc'])
 a.deepEqual(Object.keys(plan([{n:'aaa'}],[])).sort(),[])
 a.deepEqual(plan([],[]),{})
})
test('bounded retry retains failures and never repeats successes',()=>{
 const x={};mark(x,false,'timeout',10);a.ok(!ready(x,11));a.ok(ready(x,1000000))
 mark(x,true,'',12);a.ok(!ready(JSON.parse(JSON.stringify(x)),9999999))
 for(let i=0;i<5;i++)mark(x,false,'timeout',12)
 a.ok(!ready(x,9999999999))
})
test('recover crash only, never override a stop, another operation or a completed queue',()=>{
 const act=require('./resume-watch.cjs').action,p={id:'a',type:'threads',ended:1,ok:false}
 a.equal(act(p,'a',{}),'resume')
 for(const key of ['stopping','stopped','ok'])a.equal(act({...p,[key]:true},'a',{}),'stop')
 a.equal(act(p,'b',{}),'stop');a.equal(act(p,'a',{end:1}),'stop')
})
