'use strict'
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const now=Date.parse('2026-12-29T12:00:00Z'),n='creator.test',at=new Date(now-20000).toISOString(),pendingAt=new Date(now-40000).toISOString()
const check={n,at,stage:'待审核',source:'按账号核实 · 免费样品全部页',sku:'BXG-3.8-B',title:'Escada de inox 3,8 m',pid:'1234567891234567',application:'1234567891234568',skuId:'1234567891234569'}
function data(){
 const track={stage:check.stage,sku:check.sku,pid:check.pid,checks:{'当款 Brief':true},privateValue:'not for transfer'}
 return {pendingAt,people:[{n,thread:{rows:[{body:'private'}]},samples:[check],tracks:[track],workflow:{sku:check.sku,stage:'待审核',type:'核对申请'}}]}
}
function hydrate(d){
 const source=fs.readFileSync(path.join(__dirname,'panel.html'),'utf8').match(/function hydratePending\(view\)\{[\s\S]*?\n\}/)[0]
 vm.runInNewContext('('+source+')(data)',{data:d,Date:{parse:Date.parse,now:()=>now}})
 return d.people[0]
}
test('claim overlay shows verified evidence, respects deadlines and leaves an active fulfillment or unresolved claim alone',()=>{
 const m=require('./panel-claims.cjs'),view=data(),p=view.people[0]
 const status={...check,expiresAt:now+30000}
 p.samples=[status]
 p.tracks[0].official={summary:'GMV / 成交',rate:62}
 const base={n,stages:[],samples:[],tracks:[],workflow:{stage:'等待回复'}}
 const overlay=()=>({pendingAt,sampleLive:{claims:m.project(view,{[n]:status},now)},people:[structuredClone(base)]})
 const earlier=overlay(),unmet=hydrate(overlay())
 a.equal(unmet.tracks[0].official?.summary,'GMV / 成交')
 a.ok(!unmet.workflow.eligible)
 earlier.sampleLive.claims[0].sample.expiresAt=now
 a.equal(hydrate(earlier).samples.length,0)
 p.workflow={stage:'建议通过',type:'主管审批',eligible:true,sku:check.sku}
 Object.assign(p.tracks[0],{recommended:true,routes:['账号达标'],checks:{当款待审核:true,实质双向交流:true,型号适配:true,'当款 Brief':true,具体拍法:true,无冲突或暂停:true}})
 const candidate=hydrate(overlay())
 a.ok(candidate.workflow.eligible&&candidate.tracks[0].recommended)
 a.equal(candidate.workflow.stage,'建议通过')
 a.equal(candidate.workflow.type,'主管审批')
 a.equal(candidate.tracks[0].routes[0],'账号达标')
 for(const change of [{life:'运输中'},{conflict:true}]){
  const active=overlay()
  Object.assign(active.people[0].workflow,change)
  a.ok(!hydrate(active).workflow.eligible)
 }
 p.tracks[0].checks.具体拍法=false
 a.ok(!hydrate(overlay()).workflow.eligible)
})
test('legacy browser view receives only the exact, verified status. It ignores stale or superseded records and missing IDs',()=>{
 const m=require('./panel-claims.cjs'),extra=m.project(data(),{[n]:check},now)
 a.equal(extra.length,1)
 a.doesNotMatch(JSON.stringify(extra),/private|not for transfer/)
 const d={pendingAt,sampleLive:{claims:extra},people:[{n,stages:[],samples:[],tracks:[],workflow:{stage:'等待回复'}}]}
 const p=hydrate(structuredClone(d))
 a.equal(p.samples[0]?.sku,check.sku);a.equal(p.tracks[0]?.checks['当款 Brief'],true)
 const original=structuredClone(d);hydrate(original);hydrate(original);a.equal(original.people[0].samples.length,1)
 a.equal(hydrate({...structuredClone(d),pendingAt:at}).samples.length,0)
 const old=structuredClone(d);old.people[0].samples.push({stage:'已发货',sku:check.sku})
 a.equal(hydrate(old).samples.length,1)
 const wrong=structuredClone(d);wrong.people[0].n='another';a.equal(hydrate(wrong).samples.length,0)
 for(const q of [{...check,application:''},{...check,stage:'待发货'},{...check,n:'other'}])a.equal(m.project(data(),{[n]:q},now).length,0)
})

