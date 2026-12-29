const test=require('node:test'),assert=require('node:assert/strict')
const {preflight,unreadSnapshot}=require('./im-start.cjs')
test('one other-category example only after a clear no, complete zero commerce evidence and no prior request',()=>{
 const allow=require('./patrol-tools.cjs').otherExample
 const person={n:'a',fans:4000,avg:180,tracks:[{stage:'待审核',sku:'BXG-3.8-B',routes:[],checks:{'当款 Brief':true}}]}
 const detail={n:'a',schema:2,commerce:{视频数:'0'},videos:[]}
 const rows=[{side:'out',body:'Você já fez algum vídeo de venda de escadas?'},{side:'in',body:'Não'}]
 const ok=(p=person,r=rows,d=detail)=>allow(p,r,d,'Pode me mandar o link de um vídeo seu sobre outro produto?')
 assert.ok(ok())
 assert.ok(!ok({...person,fans:100000}));assert.ok(!ok({...person,avg:2000}))
 assert.ok(!ok(person,[{side:'in',body:'Não'}]))
 assert.ok(!ok(person,[{side:'out',body:'Me manda o link de outro produto?'},...rows]))
 assert.ok(!ok(person,[{side:'in',body:'https://vt.tiktok.com/example/'},...rows]))
 assert.ok(!ok(person,rows,{...detail,commerce:{}}));assert.ok(!ok(person,rows,{...detail,n:'b'}))
 assert.ok(!ok({...person,works:[{}]}))
})
test('no re-asking for the same model or a ladder example after an earlier turn',()=>{
 const repeat=require('./patrol-tools.cjs').repeatQuestion
 const rows=[{side:'out',body:'Olá! Qual é o modelo do seu iPad? 😊'},{side:'out',body:'Você já divulgou escadas? Pode me mandar o link?'},{side:'in',body:'Já mandei.'}]
 assert.ok(repeat(rows,'Oi, tudo bem? Qual é o modelo do seu iPad?'))
 assert.ok(repeat(rows,'Já fez algum vídeo de escada?'))
 assert.ok(!repeat(rows,'Qual é o modelo do seu MacBook?'))
 assert.ok(!repeat(rows,'Quer gravar na garagem?'))
 assert.ok(!repeat([{side:'in',body:'Você tem iPad?'}],'Você tem iPad?'))
})
test('unanswered gap gets one fresh list before opening any conversation',()=>{
 const {unansweredSnapshot}=require('./im-start.cjs')
 const gap={count:1,expected:2,gap:'list-incomplete',rows:[{name:'stale'}]}
 const good={count:2,rows:[{name:'a'},{name:'b'}]}
 let retries=0
 const retry=()=>{retries++;return good}
 assert.equal(unansweredSnapshot(good,retry,{}),good)
 assert.equal(retries,0)
 assert.equal(unansweredSnapshot(gap,retry,{}),good)
 assert.equal(retries,1)
 assert.equal(unansweredSnapshot(gap,()=>gap,{}).gap,'list-incomplete')
 assert.throws(()=>unansweredSnapshot(gap,()=>{throw Error('draft-or-search')},{}),/draft-or-search/)
})
test('panel background reads leave Beijing night patrol and its startup buffer free',()=>{
 const {backgroundAllowed}=require('./panel-control.cjs')
 for(const [t,ok] of [['19:44',true],['19:45',false],['20:00',false],['00:00',false],['09:09',false],['09:10',true]])
 assert.equal(backgroundAllowed(Date.parse('2026-12-24T'+t+':00+08:00')),ok,t)
})
test('panel accepts only complete unanswered lists and preserves sample counts',()=>{
 const {patrolSnapshot}=require('./panel-control.cjs')
 const rows=[{name:'a',sources:['未回复','未读']},{name:'b',sources:['未读']}]
 const report={list:rows,sources:{unanswered:1,unread:2}}
 const v=patrolSnapshot(report,{samples:7})
 assert.deepEqual(v.rows.map(x=>x.n),['a'])
 assert.equal(v.samples,7)
 assert.equal(patrolSnapshot({...report,gap:'list-incomplete'},{}),null)
 assert.equal(patrolSnapshot({...report,list:[]},{}),null)
})
test('session-timeout during reconnect retries before work starts',()=>{
 let calls=0
 const retry=()=>{if(++calls<3)throw Error('session-timeout');return 'ready'}
 assert.equal(preflight(retry,retry,()=>{},{}),'ready')
 assert.equal(calls,3)
})
test('wrong shop and unresolved timeout fail closed',()=>{
 let calls=0
 assert.throws(()=>preflight(()=>{throw Error('wrong-shop')},()=>calls++,()=>{},{}),/wrong-shop/)
 assert.equal(calls,0)
 const fail=()=>{calls++;throw Error('session-timeout')}
 assert.throws(()=>preflight(fail,fail,()=>{},{}),/session-timeout/)
 assert.equal(calls,3)
})
test('discard stale unread rows only after a fresh complete pass',()=>{
 const pass=(names,count)=>({all:new Map(names.map(n=>[n,n])),v:{unreadCount:count}})
 const seq=[pass(['a','b','c'],2),pass(['b','c'],2)]
 assert.deepEqual([...unreadSnapshot(()=>seq.shift(),{}).all.keys()],['b','c'])
 const gap=pass(['a'],2)
 assert.notEqual(unreadSnapshot(()=>gap,{}).all.size,2)
})
test('equal counts before reaching bottom do not establish complete coverage',()=>{
 const first={all:new Map([['old',1]]),v:{unreadCount:1,more:true}}
 const last={all:new Map([['new',1]]),v:{unreadCount:1,more:false}}
 const passes=[first,last]
 assert.equal(unreadSnapshot(()=>passes.shift(),{}),last)
})
