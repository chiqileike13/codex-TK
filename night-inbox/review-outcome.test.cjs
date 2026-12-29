'use strict'
const {test}=require('node:test'),a=require('node:assert/strict')
const R=require('./review.cjs')
const n='creator.one',state={id1:{status:'sent',handle:n,reply:'Obrigado!'}},event={id:'id1',name:n,status:'sent',verified:true,threadSynced:true,attempt:'2026-01-01T00:00:00Z',reply:'Obrigado!'}
const row={handle:n,receipt:'id1',topic:'合作',idea:'规则内跟进',direction:'感谢并记录',zh:'谢谢！'}
test('post-send record needs an exact verified receipt and is idempotent without claiming manual approval',()=>{
 const s={batches:[]},rec=()=>R.reconcileSent(s,'round1',[row],[event],state)
 a.equal(rec(),true);a.equal(rec(),false)
 a.equal(s.batches.length,1);a.equal(s.batches[0].approved,undefined)
 a.equal(s.batches[0].rows[0].status,'sent')
 a.equal(R.held(s,n),false)
 a.throws(()=>R.reconcileSent(s,'round2',[row],[event],state))
 a.throws(()=>R.reconcileSent(s,'round1',[{...row,direction:'different'}],[event],state))
})
test('incomplete, uncertain, cross-account, repeated or edited delivery cannot be registered',()=>{
 for(const d of [{name:'another'},{threadSynced:false},{verified:false},{status:'uncertain'},{id:'missing'},{reply:'edited'}]){
  const s={batches:[]}
  a.throws(()=>R.reconcileSent(s,'round',[row],[{...event,...d}],state))
  a.equal(s.batches.length,0)
 }
 a.throws(()=>R.reconcileSent({batches:[]},'round',[row],[event,event],state))
 const s={batches:[{id:'draft',rows:[{handle:n,status:'hold',reason:'人工暂停联系'}]}]}
 a.throws(()=>R.reconcileSent(s,'draft',[row],[event],state))
 a.equal(R.held(s,n),true)
})

