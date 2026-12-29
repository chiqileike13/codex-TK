const {test}=require('node:test'),assert=require('node:assert/strict')
const {apply,held,rules}=require('./review.cjs')
test('resolve a reviewed historical flag without overriding new flags or refusal',()=>{
 const row={handle:'a',status:'hold',at:'v1',reason:'口述款式冲突'}
 const s={batches:[{id:'old',rows:[row]}]}
 const op={batch:'old',action:'resolve-case',handle:'a',at:'v1',reason:row.reason,resolution:'只答当前消息，不处理申请'}
 assert.throws(()=>apply(s,{...op,at:'v2'}))
 apply(s,op)
 assert.ok(!held(s,'a'));assert.equal(row.reason,op.reason)
 for(const reason of ['禁止联系','明确暂停联系','人工暂停外发，仅出稿待审核']){
  Object.assign(row,{status:'hold',reason})
  assert.throws(()=>apply(s,{...op,reason}))
 }
})
test('ending one temporary review preserves other holds, receipts and drafts',()=>{
 const row={handle:'a',status:'hold',reason:'人工暂停联系，仅供本轮审核'}
 const s={batches:[{id:'temp',rows:[row]},{id:'separate',rows:[{handle:'b',status:'hold',reason:'人工暂停外发，仅出稿待审核'}]}]}
 const op={batch:'temp',action:'end-review',handles:['a']}
 assert.ok(held(s,'a'))
 assert.throws(()=>apply(s,{...op,handles:['b']}))
 assert.throws(()=>apply(s,{...op,batch:'separate',handles:['b']}))
 apply(s,op);assert.ok(!held(s,'a'));assert.ok(held(s,'b'))
 assert.equal(row.status,'released');assert.ok(row.reason);assert.ok(!row.receipt)
 assert.deepEqual(rules(s,'a'),[])
 assert.throws(()=>apply(s,op))
})
test('an explicit draft-only request prevents delivery but is not a rule conflict',()=>{
 const row={handle:'a',status:'hold',reason:'人工暂停外发，仅出稿待审核'}
 assert.equal(require('./review.cjs').conflict(row),false)
 assert.ok(held({batches:[{rows:[row]}]},'a'))
})
const draft={handle:'example',topic:'机型',idea:'转问其他设备',pt:'Tem iPad?',zh:'有 iPad 吗？',direction:'不适配时转问另一设备',match:'M5'}
test('batch drafts do not block routine work or count as confirmed replies',()=>{
 const s={batches:[]},op=(action,data={})=>apply(s,{batch:'day1',action,...data})
 op('list',{handles:['example','second']})
 assert.ok(!held(s,'example'));assert.ok(!held(s,'third'))
 op('draft',draft)
 assert.throws(()=>op('approve'))
 op('skip',{handle:'second',reason:'已结束'})
 op('approve');assert.ok(!held(s,'example'));assert.deepEqual(rules(s,'M5'),[])
 op('sent',{handle:'example',receipt:'回读一致'})
 assert.ok(!held(s,'example'));assert.deepEqual(rules(s,'M5'),[draft.direction])
 assert.throws(()=>op('sent',{handle:'example',receipt:'重复'}))
})
test('a change voids approval and a translation is required',()=>{
 const s={batches:[]},op=(action,data={})=>apply(s,{batch:'day2',action,...data})
 op('list',{handles:['example']})
 assert.throws(()=>op('draft',{...draft,zh:''}))
 op('draft',draft);op('approve');op('draft',{...draft,idea:'更改'})
 assert.throws(()=>op('sent',{handle:'example',receipt:'x'}))
 assert.ok(!held(s,'example'))
})

test('routine drafts and missing facts are not conflicts',()=>{
 const s={batches:[{rows:[{handle:'a',status:'draft'},{handle:'b',status:'hold',reason:'需确认型号'},{handle:'c',status:'hold',reason:'口述和申请款式冲突'},{handle:'d',status:'skip',reason:'冲突'}]}]}
 assert.deepEqual(['a','b','c','d'].map(n=>held(s,n)),[false,false,true,false])
})
