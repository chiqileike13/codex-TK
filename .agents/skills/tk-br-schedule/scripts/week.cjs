const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict')
const [first,flag]=process.argv.slice(2)
const dir=path.resolve(__dirname,'../../../../build/br-plan-1218')
const run=(script,...args)=>cp.execFileSync(process.execPath,[path.join(__dirname,script+'.cjs'),...args],{encoding:'utf8',windowsHide:true})
const reviewed=JSON.parse(fs.readFileSync(path.join(dir,'reviewed.json'),'utf8').replace(/^\uFEFF/,''))
assert(/^\d{4}-\d\d-\d\d$/.test(first)&&(!flag||flag==='--execute'))
const days=Array.from({length:7},(_,i)=>new Date(Date.parse(first)+86400000*i).toISOString().slice(0,10))
const queue=days.flatMap(d=>{
 const rows=JSON.parse(run('day','preview',d)).items
 assert(rows.length===4&&rows.every(r=>!r.blocked&&r.date===d))
 return rows
})
assert(new Set(queue.map(r=>r.hash)).size===28)
for(const r of queue){
 const review=reviewed[r.id]
 assert(review&&Number.isInteger(review[0])&&review[0]>=1&&review[0]<=12&&/^\d{19}$/.test(review[2])&&review[3].length<=30,r.id)
 if(!r.receipt)assert(fs.existsSync(path.join(dir,r.id+'-times.json')))
 console.log(r.date,r.br,r.id,r.receipt?'recorded':fs.existsSync(path.join(dir,r.hash+'.upload'))?'locked':'planned')
}
if(!flag)process.exit(0)
const held=()=>fs.existsSync(path.join(dir,'held.json'))?JSON.parse(fs.readFileSync(path.join(dir,'held.json'),'utf8').replace(/^\uFEFF/,'')):[]
const lock=path.join(dir,'weekly.lock')
fs.writeFileSync(lock,String(process.pid),{flag:'wx'})
try{
 for(const r of queue){
 if(held().includes(r.id)){console.log('held',r.id);continue}
 if(!r.receipt){
 assert(!fs.existsSync(path.join(dir,r.hash+'.upload')),'inspect '+r.id)
 assert(Date.parse(r.date+'T'+r.br+':00-03:00')>Date.now()+600000)
 cp.execFileSync(process.execPath,[path.join(__dirname,'schedule-one.cjs'),r.date,r.id],{stdio:'inherit',windowsHide:true})
 }
 if(queue.some(x=>x.date===r.date&&!x.receipt)&&queue.filter(x=>x.date===r.date).at(-1)===r){
 const report=run('brief',r.date)
 assert.equal(report.split('后台与回执一致').length,5-queue.filter(x=>x.date===r.date&&held().includes(x.id)).length,report)
 console.log('verified',r.date)
 }
 }
}finally{fs.unlinkSync(lock)}


