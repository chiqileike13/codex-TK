const test=require('node:test'),assert=require('node:assert/strict')
const {mayInvite,sections,video,latest,kind}=require('./followup.cjs')
test('intent, fit or strong reach, and no duplicate application',()=>{
 const p={device:'A16',fit:true,idea:true,active:true,link:true,brief:true}
 assert.ok(mayInvite(p))
 assert.ok(mayInvite({active:true,fit:true}))
 assert.ok(mayInvite({active:true,fit:false,strongIntent:true,avgViews:2000}))
 assert.ok(mayInvite({active:true,strongIntent:true,followers:50000}))
 assert.ok(!mayInvite({active:false,fit:true}))
 assert.ok(!mayInvite({active:true,fit:false}))
 assert.ok(!mayInvite({...p,applied:true}))
})
test('later technical failure is not a new request; new text is',()=>{
 const e={name:'x',preview:'Top',status:'skip'}
 const t={...e,error:'page-timeout',status:'manual'}
 assert.equal(latest([e,t])[0].status,'skip')
 assert.equal(latest([e,{...t,preview:'Outra pergunta'}])[0].status,'manual')
 assert.equal(latest([e,{name:'x',status:'manual',summary:'Qual é a cor?'}])[0].status,'manual')
})
test('links and sample claims are routed without leaking codes',()=>{
 assert.equal(video('https://vt.tiktok.com/abc123/?x=9'),'https://vt.tiktok.com/abc123/')
 assert.equal(video('https://vt.tiktok.com.evil.com/a/'),'')
 assert.equal(kind('Já solicitei!'),'applied')
 const x=sections([{name:'x',status:'skip',summary:'https://vt.tiktok.com/abc123/'}],{}).join(' ')
 assert.match(x,/产出视频/);assert.match(x,/abc123/)
})
