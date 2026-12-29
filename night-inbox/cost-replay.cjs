'use strict'
// Offline routing replay. No browser, send, account state or inference functions.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {choose}=require('./local-intent.cjs')
const dir=path.join(os.homedir(),'Documents','ANBIUX-BR','nightly','engine')
function replay(r){
 const u=r.usage.reduce((a,b)=>{assert(b);a.input+=b.input_tokens;a.cache+=b.cached_input_tokens;a.output+=b.output_tokens;return a},{input:0,cache:0,output:0})
 let model=0,local=0,hold=0,prior=0,simulated=0
 for(const x of r.events){
 // Freeze original eligibility and pre-click safety outcomes. Never feed drafts or later replies to choose().
 if(x.modelCall)prior++
 else if(!x.attempt&&x.status!=='manual')continue
 const messages=x.afterOpen.messages.map(({body,side,image,platformTime})=>({body,side,image,time:platformTime||''}))
 const result=choose(messages,{mayInvite:x.applied===false},true)
 if(!result){model++;continue}
 if(result.action!=='reply'){hold++;assert.ok(!x.attempt);continue}
 assert(result.reply.length<=390&&!/https?:|@|[<>]|[\r\n]|aprovad|garant|R\$|[\u4e00-\u9fff]/i.test(result.reply))
 local++
 if(x.attempt)simulated++
 }
 return {...u,tokens:u.input+u.output,credits:+((u.input-u.cache)*.0002+u.cache*.00001+u.output*.001).toFixed(5),events:r.events.length,prior,calls:r.usage.length,local,hold,simulated,model,after:model?null:0}
}
if(require.main===module){
 const ids=process.argv.slice(2);assert(ids.length&&ids.every(x=>/^\d+$/.test(x)))
 const rows=ids.map(id=>replay(JSON.parse(fs.readFileSync(path.join(dir,'manual-'+id+'.json'),'utf8'))))
 console.table(rows)
}
module.exports={replay}
