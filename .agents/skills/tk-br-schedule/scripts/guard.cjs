const fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict')
const [action,id,day]=process.argv.slice(2)
const {items}=JSON.parse(cp.execFileSync(process.execPath,[path.join(__dirname,'day.cjs'),...(day?['preview',day]:[])],{encoding:'utf8'}))
const r=items.find(i=>i.id===id)
assert(r&&!r.blocked&&!r.receipt,'Unknown, blocked or already recorded')
const log=path.join(path.dirname(path.dirname(r.record)),r.hash+'.upload')
const line=JSON.stringify({at:new Date().toISOString(),id,action,br:r.br,day:r.date})+'\n'
if(action==='claim'){
 assert(Date.parse(r.date+'T'+r.br+':00-03:00')>Date.now(),'Expired')
 fs.writeFileSync(log,line,{flag:'wx'})
}else{
 assert(['uploaded','submitting','confirmation_pending','check'].includes(action))
 if(action!=='check'){assert(fs.existsSync(log));fs.appendFileSync(log,line)}
}
console.log(fs.existsSync(log)?fs.readFileSync(log,'utf8'):'unclaimed')

