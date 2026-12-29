'use strict'
const fs=require('fs'),path=require('path'),{Worker}=require('worker_threads'),{execFileSync}=require('child_process')
const {engine}=require('./inbox.cjs')
const {options}=require('./model-context.cjs')
async function measure(dir){
 const worker=new Worker(path.resolve(dir,'tikTokenizerWorker.js'))
 const run=(fn,...args)=>new Promise((resolve,reject)=>{worker.once('message',m=>m.err?reject(m.err):resolve(m.res));worker.postMessage({id:1,fn,args})})
 try{
 const id=await run('init',path.join(dir,'o200k_base.tiktoken'),'o200k_base',true)
 const count=async s=>(await run('encode',id,s)).length
 const result=[]
 for(const next of [false,true]){
 const args=['debug','prompt-input','--disable','apps','--disable','shell_tool','--disable','unified_exec',...(next?options():[]),'probe']
 const chunks=JSON.parse(execFileSync('codex.exe',args,{cwd:engine,encoding:'utf8',windowsHide:true,timeout:20000})).flatMap(x=>x.content||[]).map(x=>x.text||'').filter(t=>t!=='probe')
 const p=next?__dirname:path.join(engine,'rollback-291')
 const source=n=>fs.readFileSync(path.join(p,n+'.cjs'),'utf8')
 const instructions=source('inbox').match(/const instructions='(.*)'/)[1]
 const prompt=source('manual').split('let answers;try')[1].match(/'\\n(.*?)'\)\):\[\]/)[1]
 result.push({base:await count(chunks.join('\n')),skills:await count(chunks.find(x=>x.startsWith('<skills_instructions>'))||''),business:await count(instructions+'\n'+prompt)})
 }
 const {runs,eligible,messages,test,archive,old,current,train}=require('./intent-eval.cjs')
 const {compact}=require('./routing.cjs')
 const {valid}=require('./inbox.cjs')
 for(const [label,rows] of [['dev',train],['holdout',test],['archive',archive()]]){
 const tally=[old,current].map(v=>rows.map(x=>v.choose(messages(x),{applied:x.applied,mayInvite:false},true)))
 console.log(label,rows.length,new Set(rows.map(x=>x.name)).size,tally.map(a=>a.filter(y=>y?.reply).length),'different',tally[0].filter((y,i)=>y?.reply!==tally[1][i]?.reply).length,'invalid',tally[1].filter(y=>y?.reply&&!valid(y.reply)).length)
 }
 const delta=result[0].base+result[0].business-result[1].base-result[1].business
 console.log(result,'per-call proxy saving',delta)
 let n=0,all=0,clean=[]
 for(const r of runs){
 const jobs=r.events.filter(x=>x.modelCall)
 const selected=jobs.filter(eligible)
 if(!selected.length)continue
 const payload=JSON.stringify(selected.map((x,i)=>{const m=messages(x);return {id:String(i),messages:compact(m.slice(-9).map(z=>({from:z.side,text:z.body.slice(-480)})),m.find(z=>z.side==='out'&&z.body.includes('\n'))?.body.split('\n')[0])}}))
 n++;all+=await count(payload)
 if(selected.length===jobs.length&&r.usage.length===1)clean.push(r.usage[0])
 }
 console.log('holdout batches',n,'payload',all,'before/after input proxy',result.map(x=>n*(x.base+x.business)+all))
 console.log('unmixed only',clean.length,clean.reduce((a,u)=>[a[0]+u.input_tokens,a[1]+u.cached_input_tokens,a[2]+u.output_tokens],[0,0,0]))
 }finally{await worker.terminate()}
}
if(require.main===module)measure(process.argv[2])
