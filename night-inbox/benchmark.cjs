'use strict'
// Offline only. Pass archived manual run numbers, never credentials or message text.
const {read,engine}=require('./inbox.cjs'),{latest}=require('./reconcile.cjs'),assert=require('node:assert/strict')
const ids=process.argv.slice(2)
assert(ids.length&&ids.every(x=>/^\d+$/.test(x)))
const logs=ids.map(x=>read(engine+'/manual-'+x+'.json'))
const events=logs.flatMap(x=>x.events),seconds=logs.reduce((a,x)=>a+(Date.parse(x.end)-Date.parse(x.start))/1000,0)
const selected=events.filter(x=>x.afterOpen?.selected)
const repeat=selected.length-new Set(selected.map(x=>JSON.stringify([x.name,x.afterOpen.messages?.map(y=>[y.body,y.side,y.platformId])]))).size
const hundred=latest(events).slice(0,100).map(x=>x.name)
const old=()=>hundred.map(n=>events.findLast(x=>x.name===n))
const next=()=>{const m=new Map(events.map(x=>[x.name,x]));return hundred.map(n=>m.get(n))}
assert.deepEqual(old(),next())
function time(fn){const values=[];for(let i=0;i<21;i++){let t=performance.now();for(let j=0;j<100;j++)fn();values.push((performance.now()-t)/100)}return values.sort((a,b)=>a-b)[10]}
const errors={}
for(const e of events)if(e.error){let k=e.error.split(':')[0].slice(0,40);errors[k]=(errors[k]||0)+1}
console.log({seconds,events:events.length,mean:seconds/events.length,attempts:events.filter(x=>x.attempt).length,sent:events.filter(x=>x.status==='sent').length,errors,selected:selected.length,repeat,n:hundred.length,oldMs:time(old),newMs:time(next),usage:logs.flatMap(x=>x.usage||[]).reduce((n,u)=>n+u.input_tokens+u.output_tokens,0)})
