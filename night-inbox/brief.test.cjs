const test=require('node:test'),assert=require('node:assert/strict')
const {keys,render,date}=require('./brief.cjs')
const rows=()=>keys.map(key=>({key,run:{end:'done',ok:true,count:0,events:[],calls:0,usage:[]}}))
test('25 intervals across Beijing midnight',()=>{
 assert.equal(keys.length,25);assert.equal(keys[0],'2000');assert.equal(keys.at(-1),'0800')
 assert.equal(date(Date.parse('2026-12-31T16:00Z')),'2027-01-01')
 assert.match(render('2026-12-31',rows()),/2027-01-01 08:00/)
})
test('separate failure from missing, do not expose message contents',()=>{
 const a=rows();a[0].run=null;a[2].run={ok:false,calls:1,usage:[null]}
 a[3].run.events=[{status:'uncertain',name:'tester',body:'private'},{status:'needs-review',name:'tester'}]
 const s=render('2026-12-17',a)
 assert.match(s,/23\/25/);assert.match(s,/缺记录 20:00/);assert.match(s,/失败或未完成 21:00/);assert.match(s,/待跟进核实 1 人/);assert.doesNotMatch(s,/private/);assert.match(s,/额度不完整/)
})
test('cached input counted once and names deduplicated',()=>{
 const a=rows();a[0].run={end:'done',ok:true,count:2,events:[{name:'x',status:'sent'},{name:'x',status:'sent'}],calls:1,usage:[{input_tokens:10000,cached_input_tokens:8000,output_tokens:100}]}
 const s=render('2026-12-17',a)
 assert.match(s,/合计 10100 Token/);assert.match(s,/0.580 Credits/);assert.match(s,/已回复 1 位达人，共 2 条/)
})

test('09:10 waits for final end, 09:26 bounds missing record',()=>{
 const {waitLast}=require('./brief.cjs'),day='2026-12-21'
 let t=Date.parse('2026-12-22T09:10:00+08:00'),start=t
 const pause=ms=>{t+=ms}
 assert.equal(waitLast(day,()=>({end:t>=start+15000}),()=>t,pause),true)
 assert.equal(t-start,15000)
 assert.equal(waitLast(day,()=>null,()=>t,pause),false)
 assert.equal(t-start,960000)
 const a=require('./shift.cjs').keysFor(day).map(key=>({key,run:{end:'done',ok:true,events:[],calls:0}}))
 a[78].run={end:'done',ok:false,error:'list-incomplete'}
 const s=render(day,a)
 assert.match(s,/78\/79/);assert.match(s,/列表不完整.*09:00/);assert.match(s,/98.7%/)
})
