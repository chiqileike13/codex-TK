'use strict'
const {f,cfg}=require('./draft-ab.cjs'),{read,atomic,valid}=require('./inbox.cjs'),lite=require('./reply-lite.cjs'),fs=require('fs'),assert=require('assert/strict')
const all=read(f('cases.json')),jobs=all.filter(x=>!lite.local(x)),dir=n=>f('v4/'+n)
assert.equal(all.length,172)
console.log({local:172-jobs.length})
for(let i=0;i<jobs.length;i+=lite.size){
 if(process.argv[2]&&i/lite.size%2!==Number(process.argv[2]))continue
 const file=dir(i+'.json'),rows=jobs.slice(i,i+lite.size)
 if(fs.existsSync(file))continue
 const start=Date.now()
 const out=require('./lean-draft.cjs').generate(cfg(),rows,u=>fs.appendFileSync(dir('usage.jsonl'),JSON.stringify({i,u,ms:Date.now()-start})+'\n'),undefined,lite.rules)
 assert.equal(out.length,rows.length)
 for(const r of rows)assert.equal(out.filter(x=>String(x.id)===r.id).length,1)
 atomic(file,out)
 console.log(i,out.length,out.filter(x=>!valid(x.reply)).length)
}
