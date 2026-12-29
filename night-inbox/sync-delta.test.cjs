const test=require('node:test'),a=require('node:assert/strict')
const {merge}=require('./reply-sync.cjs')
const {snapshot,background,reasonFor}=require('./panel-control.cjs')
const {nextBlock}=require('./offline-stage.cjs')
const row=(side,body)=>({side,body})
test('an expanded invitation can change above a unique exchange without erasing cached history',()=>{
 const old={full:true,rows:[row('out','Oi! Somos da loja'),row('out','Como usaria a escada?'),row('in','Quero mostrar na obra')]}
 const live=[{...row('out','Oi! Somos da loja\ncard'),pics:['https://a.tiktokcdn.com/a']},...old.rows.slice(1),row('out','Legal!')]
 a.deepEqual(merge(old,live,true).rows,[...old.rows,live[3]])
 a.throws(()=>merge(old,[row('out','another creator'),...live.slice(1)],true))
})
test('empty history on a confirmed account cools down only until a new preview or retry',()=>{
 const {needsRead}=require('./panel-gaps.cjs'),p={n:'demo',stages:['待审核']},e={at:new Date(1000),reason:'no-visible-history'}
 a.equal(needsRead(p,false,e,1100),false)
 a.equal(needsRead({...p,inboxPreview:{text:'Olá'}},false,e,1100),true)
 a.equal(needsRead(p,true,e,1100),true)
 a.equal(needsRead(p,false,e,22000000),true)
})
test('late image loading preserves old pictures only inside a verified text sequence',()=>{
 const old={full:true,rows:[row('out','pedido de amostra'),{...row('in',''),pics:['https://a.tiktokcdn.com/img/1']},row('in','enviei a imagem')]}
 const lazy=[old.rows[0],row('in','[图片 · 请在 TikTok 查看原图]'),old.rows[2],row('out','obrigada')]
 a.deepEqual(merge(old,lazy,false).rows,[...old.rows,lazy[3]])
 a.throws(()=>merge(old,[lazy[0],{...row('in',''),pics:['https://a.tiktokcdn.com/img/2']},...lazy.slice(2)],true))
 a.throws(()=>merge(old,[lazy[1],lazy[3]],true))
})
test('retry closes only on the expected outgoing reply and keeps text off the retry record',()=>{
 const {ticket,covered}=require('./reply-sync.cjs')
 const t=ticket('demo','obrigada','gap')
 a.equal(t.reason,'gap');a.ok(!JSON.stringify(t).includes('obrigada'))
 a.equal(covered(t,[row('in','obrigada'),row('out','other')]),false)
 a.equal(covered(t,[row('out','obrigada'),row('in','follow-up')]),true)
 a.equal(covered({action:'read-only'},[row('out','legacy')]),true)
})
test('a returned attachment URL with a refreshed CDN signature stays one photo',()=>{
 const one={...row('in',''),pics:['https://a.tiktokcdn.com/img/unique?ts=1']}
 const two={...row('in',''),pics:['https://b.tiktokcdn.com/img/unique?ts=2']}
 const old={rows:[row('out','Primeira pergunta'),one],full:true}
 const rows=[old.rows[0],two,row('out','recebi')]
 a.deepEqual(merge(old,rows,true).rows,rows)
})
test('pending tab with old count refreshes the read-only list once before verification',()=>{
 const {stableSync}=require('./panel-sync.cjs')
 let reads=0,refresh=0
 stableSync(()=>{if(++reads===1)throw Object.assign(Error('申请分页有变化'),{countDrift:true})},()=>refresh++)
 a.equal(reads,2);a.equal(refresh,1)
})
test('a live checkpoint is not a failed patrol, stale checkpoints are failures',()=>{
 const {counts}=require('./local-status.cjs'),day='2026-12-27'
 const load=k=>k==='2000'?{ok:false,start:day+'T20:00:08+08:00',events:[]}:null
 const now=Date.parse(day+'T20:00:45+08:00')
 const r=counts(load,day,now,()=>true)
 a.deepEqual(r.running,['2000']);a.deepEqual(r.failed,[])
 a.deepEqual(counts(load,day,now,()=>false).failed,['2000'])
 a.deepEqual(counts(load,day,now+600000,()=>true).failed,['2000'])
})
test('night audit separates unverified receipts, sync gaps and duplicate inbound keys',()=>{
 const {counts}=require('./local-status.cjs')
 const e={name:'one',id:'msg',status:'sent',verified:true,receipt:true,threadSynced:true}
 const v=counts(k=>k==='2000'?{ok:true,end:true,events:[e,{...e,name:'two'},{...e,threadSynced:false},{...e,id:null,receipt:false}],usage:[{input_tokens:8,output_tokens:3}]}:null,'2026-12-27')
 a.deepEqual(v.delivery,{confirmed:3,synced:2,duplicateKeys:1,missingKeys:1})
 a.deepEqual(v.tokens,{input:8,output:3})
})
test('summary groups recurring manual events by account and message, not by shift slot',()=>{
 const {counts}=require('./local-status.cjs')
 const r=counts(k=>({ok:true,end:true,events:[{status:'manual',name:'demo',id:'one',cached:k!=='2000'}]}),'2026-12-25')
 a.equal(r.manualDistinct,1);a.equal(r.manualCached,78)
})
test('sync reads attachments only for touched threads, skips cached URLs and retries missing once',async()=>{
 const calls=[],m={local:u=>u==='a'?'/local':u,save:async u=>{calls.push(u);return calls.length>1}}
 const res=await require('./panel-gaps.cjs').attachments(['a','b','b'],m)
 a.deepEqual(calls,['b','b']);a.equal(res.missing,0)
})
test('short status replies cannot splice two unrelated full timelines',()=>{
 const old={full:true,rows:[row('out','context A'),row('in','ok')]}
 a.throws(()=>merge(old,[row('in','ok'),row('out','unrelated')],true),/gap/)
})
test('a partial tail with a missing platform notice can still join safely',()=>{
 const old={full:true,rows:[row('out','first invitation'),row('system','notice'),row('in','a specific request'),row('out','our answer')]}
 const incoming=row('in','thanks')
 const r=merge(old,[old.rows[0],...old.rows.slice(2),incoming],true)
 a.deepEqual(r.rows,[...old.rows,incoming])
 a.throws(()=>merge(old,[row('in','unrelated')],true),/gap/)
})
test('same-length clipped tail must not erase the first message',()=>{
 const old={full:true,rows:[row('out','first'),row('in','next'),row('out','answer')]}
 const extra=row('in','follow-up')
 a.deepEqual(merge(old,[...old.rows.slice(1),extra],true).rows,[...old.rows,extra])
})
test('passive updates do not change the active filter or override real errors',()=>{
 a.equal(background({active:false}),false)
 a.equal(background({active:true,draft:'draft'}),false)
 a.equal(background({active:true}),true)
 a.match(reasonFor('identity-timeout'),/账号/)
})
test('unread only accounts are not counted as unanswered and partial reads preserve old data',()=>{
 const a1={name:'aaa',sources:['未读','未回复']},b={name:'bbb',sources:['未读']}
 const dual={rows:[a1,b],counts:{unread:2,unanswered:1}}
 a.deepEqual(snapshot(dual,{}).rows.map(r=>r.n),['aaa'])
 a.equal(snapshot({...dual,gap:'unread-incomplete'},{}),null)
 a.equal(snapshot({...dual,rows:[a1,a1]},{}),null)
})
test('shorten the last block instead of silently dropping the queue after 330 seconds',()=>{
 a.ok(nextBlock(364000,12)>0&&nextBlock(364000,12)<12)
 a.equal(nextBlock(511000,12),0)
 a.equal(nextBlock(0,12),12)
})
