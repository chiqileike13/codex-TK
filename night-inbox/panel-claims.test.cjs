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

