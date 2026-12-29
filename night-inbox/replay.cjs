'use strict'
// Compare only a stable outbound workload. No CLI, model, input or send implementation.
const fs=require('fs'),os=require('os'),path=require('path'),assert=require('node:assert/strict')
const io=require('./inbox.cjs'),audit=require('./audit.cjs')
function run(source){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'br-cache-'))
 const rows=Array.from({length:100},(_,i)=>({name:'test'+i,preview:'Obrigada pelo retorno '+i,stamp:'2:15 PM',unread:false}))
 let reads=0,calls=0
 const br={dual(){calls++;return audit.merge([],rows)},get(){calls++;return {visible:true}},open(n){
 reads++;calls++;let x=rows.find(x=>x.name===n)
 return {br:true,active:true,shop:'fixture',visible:true,selected:[n],top:n,profile:n,rows:[x],msgs:[{side:'out',time:x.stamp,body:x.preview}]}
 }}
 const deps={'node:fs':fs,'node:path':path,'node:child_process':{},'./inbox.cjs':{...io,engine:dir,browser:()=>br,ask:null,wait:null},'./panel-data.cjs':{data:()=>({}),samples:()=>[]},'./review.cjs':{held:()=>false,load:()=>({})},'./followup.cjs':{notes:()=>({})},'./audit.cjs':audit,'./routing.cjs':require('./routing.cjs'),'./reliability.cjs':require('./reliability.cjs')}
 const m={exports:{}}
 new Function('require','module',fs.readFileSync(source,'utf8'))(n=>{assert.ok(Object.hasOwn(deps,n));return deps[n]},m)
 io.atomic(path.join(dir,'local.json'),{shop:'fixture',store:'fixture'})
 fs.writeFileSync(path.join(dir,'running'),String(process.pid))
 for(let i=0;i<2;i++){
 calls=reads=0
 const start=performance.now(),r={start:new Date(),events:[],usage:[]}
 m.exports.execute(true,{run:r,file:path.join(dir,'run.json')})
 const ms=performance.now()-start
 assert.equal(r.error,undefined);assert.equal(r.events.length,100);assert.ok(r.events.every(x=>x.status==='outbound'));assert.equal(r.stats.attempts,0)
 console.log({pass:i+1,ms,calls,reads,errors:r.stats.exceptions})
 }
 for(const f of ['local.json','running','seen.json','run.json','panel-last-meter.json','panel-night.json'])if(fs.existsSync(path.join(dir,f)))fs.unlinkSync(path.join(dir,f))
 fs.rmdirSync(dir)
}
if(require.main===module){
 if(process.argv[2])run(path.join(io.engine,path.basename(process.argv[2]),'manual.cjs'))
 run(path.join(__dirname,'manual.cjs'))
}
