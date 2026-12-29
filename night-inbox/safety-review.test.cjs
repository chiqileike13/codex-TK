const test=require('node:test'),a=require('node:assert/strict')
const review=require('./review.cjs'),policy=require('./creator-policy-24.cjs')
const {classify}=require('./workflow-view.cjs')
const old={at:'2026-12-23T02:23:00Z',handle:'demo',status:'hold',reason:'反复涉及危险演示'}
const input=body=>({side:'in',body}),shop=body=>({side:'out',body})
const reminder=shop('Evite cenas de risco, como gravar no telhado.')
test('retire only legacy safety records once and leave independent conflicts intact',()=>{
 const batch={id:'review',rows:[{...old},{...old,handle:'explicit',ruleConflict:true},{...old,handle:'other',reason:'多账号归属'},{...old,handle:'later',at:'2026-12-30T01:00Z'},{...old,handle:'attempt',attempt:true}]}
 const tracks={one:{at:old.at,values:{暂停或冲突:true,型号:true},audit:{note:'拟在车间换灯泡，店铺已建议只从地面展示，待确认安全拍法。'}},two:{at:old.at,values:{暂停或冲突:true},audit:{note:'型号冲突'}}}
 const state={batches:[batch]}
 a.deepEqual(review.retireSafety(state,tracks),{reviews:1,products:1})
 a.equal(review.held(state,'demo'),false)
 for(const n of ['explicit','other','later','attempt'])a.ok(review.held(state,n))
 a.deepEqual(tracks.one.values,{型号:true});a.equal(tracks.two.values.暂停或冲突,true)
 a.deepEqual(review.retireSafety(state,tracks),{reviews:0,products:0})
})
test('only new incoming insistence after the warning is escalated',()=>{
 const risk=input('Vou subir no telhado')
 a.ok(policy.repeatedRisk([reminder,risk]))
 a.ok(!policy.repeatedRisk([reminder,input('Não vou subir no telhado')]))
 a.ok(!policy.repeatedRisk([shop('Não suba no telhado'),risk,reminder,input('Já enviou?')]))
 a.ok(!policy.repeatedRisk([reminder,input('Vou subir na escada')]))
 a.ok(policy.repeatedRisk([reminder,risk,input('Ok')]))
 a.ok(policy.repeatedRisk([reminder,input('Vou gravar em cima do telhado')]))
 a.ok(policy.repeatedRisk([reminder,input('Vou filmar no telhado')]))
})
test('an old risky idea does not prevent a later ordinary status reply',()=>{
 const p={n:'demo',thread:{rows:[input('Vou subir no telhado'),reminder,input('Já enviou?')]},tracks:[{stage:'待审核',inferred:['暂停或冲突'],proof:{暂停或冲突:[0,0]},values:{暂停或冲突:true},recommended:false}]}
 a.equal(classify(p).conflict,false);a.equal(p.tracks[0].recommended,false)
 p.thread.rows.push(input('Vou subir no telhado'))
 a.equal(classify(p).conflict,true)
})
test('a previous warning does not conceal a different later risk or a product mismatch',()=>{
 const p={n:'demo',thread:{rows:[reminder,input('Quero testar o último degrau')]},tracks:[{stage:'待审核',inferred:['暂停或冲突'],proof:{暂停或冲突:[1,1]},values:{暂停或冲突:true}}]}
 a.equal(classify(p).conflict,true)
 p.thread.rows=[reminder,input('Qual o status?')]
 p.tracks[0].inferred=[]
 a.equal(classify(p).conflict,true)
})
