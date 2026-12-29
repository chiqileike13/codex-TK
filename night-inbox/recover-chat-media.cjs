'use strict'
const path=require('node:path'),fs=require('node:fs')
const {engine,read,atomic,browser}=require('./inbox.cjs')
const {build}=require('./panel-data.cjs'),{sync,fname}=require('./panel-thread.cjs')
const {save}=require('./chat-media.cjs')
const file=path.join(engine,'media-recovery.json')
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
async function main(){
 const targets=build().people
 const state=fs.existsSync(file)?read(file):{}
 const missing=p=>p.thread?.rows?.some(x=>x.body.startsWith('[图片')&&!x.pics?.length)
 const priority=p=>Number(p.stages.includes('待审核'))*4+Number(!!p.reviewReason)*8+Number(!!p.priority)
 const queue=targets.filter(missing).sort((a,b)=>priority(b)-priority(a))
 const b=browser(read(path.join(engine,'local.json')),true),pool={b,targets}
 let errors=0
 for(const p of queue){
 const n=p.n
 if(state[n]?.status==='ok'&&Date.parse(state[n].at)>=Date.parse(p.thread.at))continue
 if(fs.existsSync(path.join(engine,'running'))){await delay(6000);if(fs.existsSync(path.join(engine,'running')))break}
 try{
 sync(n,pool)
 const t=read(fname(n))
 let cached=0
 const urls=[...new Set(t.rows.flatMap(r=>r.pics||[]))]
 for(const url of urls)if(await save(url))cached++
 state[n]={at:new Date(),status:cached&&cached===urls.length&&!missing({thread:t})?'ok':'check',cached,expected:urls.length}
 errors=0
 }catch(e){
 state[n]={at:new Date(),status:'error',reason:String(e.message).slice(0,55)}
 if(/busy|hidden|lock|draft|wrong-shop/.test(e.message)||++errors>=4)break
 }finally{atomic(file,state)}
 }
 if(pool.last&&!fs.existsSync(path.join(engine,'running'))){const x=b.get();if(x.query===pool.last&&!x.draft)b.search('')}
 console.log('processed',Object.keys(state).length)
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1})
