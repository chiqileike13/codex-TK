'use strict'
// Local replay only. Never opens the store, sends messages or writes to live queues.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {read,atomic}=require('./inbox.cjs'),{sync}=require('./reply-sync.cjs')
function sample(){
 return require('./panel-data.cjs').build().people.filter(p=>p.thread?.full&&p.thread.afterReply&&p.thread.rows.length>2&&p.thread.rows.at(-1).side==='out'&&p.thread.rows.at(-1).body).sort((a,b)=>Date.parse(b.thread.at)-Date.parse(a.thread.at)).slice(0,5).map((p,i)=>({n:'test'+i,rows:p.thread.rows.map(({side,body})=>({side,body}))}))
}
function replay(cases,batch,root){
 const io={engine:root,read,atomic,wait(){throw Error('invalid fixture')}}
 const file=n=>path.join(root,'threads',n+'.json')
 let current,reads=0,switches=0,pending=0,peak=0
 const br={get(){reads++;return {br:true,shop:'test',top:current.n,profile:current.n}},threadRead(){reads++;return {full:true,rows:current.rows}}}
 for(const c of cases)atomic(file(c.n),{n:c.n,full:true,rows:c.rows.slice(0,-1)})
 const consume=c=>{
 if(current!==c){switches++;current=c}
 assert.ok(sync(br,c.n,c.rows.at(-1).body,'test',io));pending--
 }
 const start=performance.now()
 for(const c of cases){
 current=c;peak=Math.max(peak,++pending)
 if(!batch)consume(c)
 }
 if(batch)for(const c of cases.slice().reverse())consume(c)
 const ms=performance.now()-start
 for(const c of cases)assert.deepEqual(read(file(c.n)).rows,c.rows)
 assert.equal(pending,0)
 return {reads,switches,peak,ms}
}
if(require.main===module){
 const cases=sample();assert.equal(cases.length,5)
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'br-sync-replay-'))
 try{
 fs.mkdirSync(path.join(root,'threads'))
 const times=[[],[]],stats=[]
 for(let r=0;r<6;r++)for(const mode of [r%2,1-r%2]){
 const {ms,...data}=replay(cases,mode,root)
 if(r)times[mode].push(ms)
 stats[mode]=data
 }
 console.log(JSON.stringify(stats.map((s,i)=>({...s,medianMs:+times[i].sort((a,b)=>a-b)[2].toFixed(2)}))))
 }finally{fs.rmSync(root,{recursive:true,force:true})}
}
module.exports={replay}
