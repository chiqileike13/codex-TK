const test=require('node:test'),a=require('node:assert/strict'),{chat,detail}=require('./incremental.cjs')
const p={n:'a'},pending={...p,stages:['待审核']},sent={...p,stages:['已发货']},complete={...p,thread:{full:true,at:'2026-12-02',rows:[{body:'oi'}]}}
test('a named pending review can look up missing official data only in a quiet gap, never resume batch collection',()=>{
 const {permitLookup}=require('./incremental.cjs')
 const person={...complete,detailEligible:true,stages:['待审核'],workflow:{stage:'待审核'}}
 const now=Date.parse('2026-12-29T12:34:00Z')
 const opts={requested:['a'],explicit:true,running:false}
 a.ok(permitLookup(person,opts,now))
 for(const change of [{running:true},{explicit:false},{requested:null},{requested:['b']},{requested:['a','b','c','d']}])a.ok(!permitLookup(person,{...opts,...change},now))
 for(const change of [{detailEligible:false},{reviewHold:true},{workflow:{conflict:true}},{thread:{full:false}},{stages:['已完成']}])a.ok(!permitLookup({...person,...change},opts,now))
 a.ok(!permitLookup(person,opts,now+4*60000))
 a.ok(!permitLookup(person,opts,now-4*60000))
})
test('scheduled inbox keeps unread changes and receipt checks without bypassing holds',()=>{
 const {inboxCandidate}=require('./incremental.cjs')
 const p={selected:true,cached:true}
 a.ok(!inboxCandidate(p));a.ok(inboxCandidate({...p,cached:false}))
 a.ok(inboxCandidate({...p,forced:true}))
 a.ok(!inboxCandidate({...p,forced:true,held:true}))
})
test('missing category share is unknown',()=>{
 const policy=require('./official-policy.cjs')
 const result=policy.evaluate({n:'a',creatorDetail:{n:'a',schema:2,categories:[]}},'梯子')
 a.equal(result.share,null);a.equal(result.pass,false);a.match(result.summary,/相关类目% 待核/)
 a.ok(!policy.canRead({tracks:[{stage:'待审核',checks:{}}]}))
})
test('scheduled gaps limit three, back off failures, allow a new preview',()=>{
 const {scheduled}=require('./panel-gaps.cjs')
 const prior={a:{at:10,preview:require('crypto').createHash('sha256').update('').digest('hex')}}
 const rows=['a','b','c','d','e'].map(n=>({n,stages:['待审核'],communication:'待回复'}))
 a.deepEqual(scheduled(rows,20,prior).map(p=>p.n),['b','c','d'])
 rows[0].inboxPreview={text:'nova'}
 a.equal(scheduled(rows,20,prior)[0].n,'a')
})
test('do not overwrite richer snapshots or mistake missing trends for missing videos',()=>{
 const check=require('./official-detail.cjs').incompleteReason
 const old={schema:2,videos:[{}],trends:{a:[1]}}
 a.equal(check(old,{videos:[{}],trends:{}}),'trends-not-ready')
 a.equal(check(old,{videos:[]}), 'videos-not-ready')
 a.equal(check(old,old),'')
})
test('ordinary and closed accounts stay out unless new inbox or post-send catchup',()=>{
 for(const v of [p,{...p,stages:['已完成']},{...p,stages:['已取消']}]){a.ok(!chat(v));a.ok(!detail(v))}
 a.ok(chat({...p,inboxPreview:{text:'oi'}}));a.ok(chat(complete,true));a.ok(chat(sent));a.ok(chat(pending))
 a.ok(!chat({...complete,...pending}));a.ok(!chat({...complete,inboxPreview:{text:'oi',at:'2026-12-03'}}))
 a.ok(chat({...complete,inboxPreview:{text:'Olá',at:'2026-12-03'}}))
 a.ok(!chat({...complete,inboxPreview:{text:'Olá',at:'2026-12-01'}}))
})
test('no broad lookup, only qualified or shipping on demand, reuse current detail',()=>{
 a.ok(!detail(pending));a.ok(!detail(sent));a.ok(detail({...sent,inboxPreview:{text:'novo'}}))
 const v={...pending,detailEligible:true}
 a.ok(detail(v));a.ok(!detail({...v,reviewHold:true}))
 a.ok(!detail({...v,creatorDetail:{schema:2,n:'a',at:new Date()}}))
 a.ok(detail({...v,creatorDetail:{schema:2,n:'other',at:new Date()}}))
})
