'use strict'
// Read-only platform tasks. Default: verify private snapshots, never open the shop.
process.env.TK_LOCAL_ONLY='1'
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process')
const {engine,atomic}=require('./inbox.cjs'),{data,build,samples}=require('./panel-data.cjs')
const guard=require('./reliability.cjs'),control=require('./panel-control.cjs')
const modes={translate:['translate-missing'],messages:['observe','--list','--save'],samples:['panel-sync'],content:['panel-content'],sales:['panel-sales'],threads:['panel-gaps']}
function pendingDrift(live,saved,count){
 const raw=live?.counts?.find(t=>t.startsWith('待审核\n'))?.split('\n')[1]
 return Date.parse(live?.at)>Date.parse(saved?.at)&&/^\d+$/.test(raw)&&Number(raw)!==count
}
function syncTasks(tasks,only){
 if(tasks.some(k=>!Object.hasOwn(modes,k)||only&&k==='translate'))throw Error('unknown-sync')
 return [...new Set(!only&&tasks.includes('messages')?[...tasks,'translate']:tasks)]
}
function audit(){
 const view=build(),counts=control.counts(view,fs.existsSync(path.join(engine,'creator-sync-paused.json')))
 const inbox=view.inbox,users=new Set(inbox.rows.map(x=>x.n)),profiles=new Map(view.people.map(p=>[p.n,p]))
 const pending=data('pending-verified'),sample=data('samples'),content=data('content'),sales=data('sales')
 const expected=Number(inbox.counts?.[1]?.match(/\d+/)?.[0]??NaN)
 const verified=Date.parse(pending.at)>=Date.parse(sample.at)?pending:sample
 const rows=samples(verified).filter(r=>r.stage==='待审核')
 const wanted=Number(verified.counts?.find(t=>t.startsWith('待审核'))?.split('\n')[1]??NaN)
 const issues=[]
 if(!inbox.complete||users.size!==expected||users.size!==inbox.rows.length)issues.push('messages')
 if(rows.length!==wanted||rows.some(r=>!r.n||!r.title))issues.push('samples')
 if(pendingDrift(data('live-counts'),verified,rows.length))issues.push('sample-count-changed')
 if(!content.rows||content.rows.some(x=>x.error||!x.id||!x.pid||!x.n||!Array.isArray(x.items)))issues.push('content')
 if(!sales.rows||sales.rows.some(x=>!x.id||!x.n||!x.pid))issues.push('sales')
 const missing=[...users].filter(n=>!profiles.get(n)?.thread?.full||require('./incremental.cjs').changed(profiles.get(n))||fs.existsSync(path.join(engine,'reply-sync-retry',n+'.json')))
 if(missing.length)issues.push('threads')
 const stats={unanswered:users.size,threadsMissing:missing.length,held:[...users].filter(n=>profiles.get(n)?.reviewHold).length,pending:rows.length,eligible:view.people.reduce((k,p)=>k+p.tracks.filter(t=>t.recommended).length,0),uniqueWorks:new Set((content.rows||[]).flatMap(r=>(r.items||[]).map(i=>i.id))).size}
 return {issues,stats,counts,asOf:{messages:inbox.at,samples:verified.at,content:content.at,sales:sales.at}}
}
function run(tasks,only=false){
 tasks=syncTasks(tasks,only)
 const lock=path.join(engine,'local-run.lock'),status=path.join(engine,'local-run.json')
 guard.acquire(lock)
 try{
  const results=[]
  for(const key of tasks){
   const [file,...args]=modes[key]
   const start=Date.now()
   const r=spawnSync(process.execPath,[path.join(__dirname,file+'.cjs'),...args],{windowsHide:true,encoding:'utf8',env:{...process.env,TK_LOCAL_ONLY:'1',TK_INBOX_ONLY:'1'},maxBuffer:8e6})
   results.push({key,ok:r.status===0,ms:Date.now()-start,code:r.status})
   if(r.status!==0&&/busy|lock-invalid|EEXIST/.test(r.stderr||''))break
  }
  const result=audit(),old=fs.existsSync(status)?JSON.parse(fs.readFileSync(status,'utf8')):{}
  const changed=Object.keys(result.stats).filter(k=>old.stats?.[k]!==result.stats[k])
  const report={at:new Date(),...result,results,changed,modelAllowed:false}
  atomic(status,report)
  return report
 }finally{guard.release(lock)}
}
module.exports={audit,run,syncTasks,pendingDrift}
if(require.main===module){
 const args=process.argv.slice(2)
 const only=args[0]?.startsWith('--sync-only=')||false
 const tasks=syncTasks(args.length===0?[]:args.length===1&&/^--sync(?:-only)?=/.test(args[0])?args[0].split('=')[1].split(','):['invalid'],only)
 const r=run(tasks,only),fail=r.results.filter(x=>!x.ok).map(x=>x.key)
 console.log(JSON.stringify({changed:r.changed,issues:r.issues,fail,stats:r.stats,modelAllowed:false}))
 if(r.issues.length||fail.length||r.results.length!==new Set(tasks).size)process.exitCode=1
}
