'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {preferFifty}=require('./panel-sync.cjs')
test('only reuse a verified recent list for separate fulfillment collection when counts still agree',()=>{
 const {currentPending}=require('./panel-sync.cjs')
 const d={at:new Date(1000).toISOString(),stages:{待审核:[[],[]]},counts:['待审核\n1'],pendingRecords:[{n:'a',items:[{id:'123'}]}]}
 assert.equal(currentPending(d,d.counts,1000),true)
 assert.equal(currentPending(d,['待审核\n2'],1000),false)
 assert.equal(currentPending(d,d.counts,901000),false)
 assert.equal(currentPending({...d,pendingRecords:[]},d.counts,1000),false)
})
test('incomplete middle pages and a short total trigger bounded rechecks without merging different snapshots',()=>{
 const {inspectIndex}=require('./panel-sync.cjs')
 const a={size:2,groups:[{n:'a',items:[{id:'1'},{id:'2'}]},{n:'b',items:[{id:'3'}]}]}
 const b={size:2,groups:[{n:'c',items:[{id:'4'}]}]}
 assert.deepEqual(inspectIndex([a,b],4),[])
 assert.deepEqual(inspectIndex([a,b],5),[2])
 assert.deepEqual(inspectIndex([{...a,groups:a.groups.slice(0,1)},b],4),[1,2])
 assert.deepEqual(inspectIndex([a,{...b,groups:[a.groups[1]]}],4),[1,2])
})
test('keep 50 rows or accept a single page without a selector',()=>{
 for(const size of [50,null])preferFifty(()=>({size}),()=>assert.fail('unnecessary change'),()=>{})
})
test('choose 50 once and wait for the refreshed list',()=>{
 const snapshots=[{size:20},{size:20},{size:50,busy:true},{size:50,busy:false}]
 const choices=[]
 preferFifty(()=>snapshots.shift(),n=>choices.push(n),()=>{})
 assert.deepEqual(choices,[50])
 assert.equal(snapshots.length,0)
})
test('do not read a page that never switched',()=>{
 assert.throws(()=>preferFifty(()=>({size:20}),()=>{},()=>{}),/50/)
})

test('分页变化只允许一次从头重读，其他异常不重试',()=>{
 const {stableSync}=require('./panel-sync.cjs')
 let calls=0
 const drift=()=>{throw Error('申请分页有变化，保留上次完整数据')}
 stableSync(()=>{if(++calls===1)drift()})
 assert.equal(calls,2)
 calls=0;assert.throws(()=>stableSync(()=>{calls++;drift()}));assert.equal(calls,2)
 calls=0;assert.throws(()=>stableSync(()=>{calls++;throw Error('auth')}));assert.equal(calls,1)
})

test('automatic sample checkpoints are short lived and independent of named batches',()=>{
 const {canResume}=require('./panel-sync.cjs')
  const x={at:'2026-12-27T21:20:00+08:00',pairs:[],batch:'auto'}
  assert.ok(canResume(x,undefined,Date.parse(x.at)+60000))
  assert.ok(!canResume(x,undefined,Date.parse(x.at)+900000))
  assert.ok(!canResume(x,'custom',Date.parse(x.at)))
  assert.ok(canResume({batch:'custom',pairs:[]},'custom'))
  assert.ok(!canResume({},undefined))
})
test('resume only a validated unchanged page and yield before the night slot',()=>{
 const {resumePage,nearPatrol}=require('./panel-sync.cjs')
 const g=['','', 'Name\nabc','','','','','3','1 条申请']
 const prior=[g,['商品 A 佣金']]
 assert.ok(resumePage([g],prior))
 for(const i of [2,7,8]){let q=g.slice();q[i]='changed';assert.ok(!resumePage([q],prior))}
 assert.ok(!resumePage([g],[g,['加载样品申请信息失败']]))
 const {resumeRows}=require('./panel-sync.cjs')
 const changed=g.slice();changed[7]='4'
 const another=g.slice();another[2]='Name\nxyz'
 const resume=resumeRows([changed,another],[g,prior[1],another,['商品 B 佣金']])
 assert.deepEqual(resume,[null,'商品 B 佣金'])
 assert.deepEqual(resumeRows([g],[]),[null])
 const at=t=>Date.parse('2026-12-27T'+t+':00+08:00')
 assert.ok(nearPatrol(at('21:59')))
 assert.ok(nearPatrol(at('19:59')))
 assert.ok(nearPatrol(at('20:00')))
 assert.ok(nearPatrol(at('09:00')))
 assert.ok(!nearPatrol(at('09:10')))
 assert.ok(!nearPatrol(at('19:50')))
 assert.ok(!nearPatrol(at('21:55')))
 assert.ok(!nearPatrol(at('12:59')))
})
test('样品页连接超时仅在锁定同店的只读目标上恢复一次',()=>{
 const {stableSync}=require('./panel-sync.cjs')
 let calls=0,reopens=0
 const run=()=>{calls++;throw Error('sample-session-timeout')}
 assert.throws(()=>stableSync(run,()=>{reopens++}),/sample-session-timeout/)
 assert.equal(calls,2);assert.equal(reopens,1)
 assert.throws(()=>stableSync(()=>{throw Error('login')},()=>reopens++));assert.equal(reopens,1)
})
