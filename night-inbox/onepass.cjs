'use strict'
// One local run: no per-creator or per-step parent-model calls.
const {spawnSync}=require('node:child_process'),path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const {engine,read,atomic}=require('./inbox.cjs')
const {build}=require('./panel-data.cjs')
function call(script,args=[]){
 const x=spawnSync(process.execPath,[path.join(__dirname,script),...args],{windowsHide:true,encoding:'utf8',maxBuffer:3000000})
 if(x.status!==0)throw Error(script+' failed: '+(x.stdout||x.stderr||'').trim().slice(-260))
 return x.stdout.trim()
}
function main(){
 const send=process.argv[2]==='--send'
 if(!send){console.log(JSON.stringify(require('./observe.cjs').observe()));return}
 const start=new Date(),out={start,send},stamp=new Date(+start+28800000).toISOString()
 const log=path.join(os.homedir(),'.codex','operation-logs',stamp.slice(0,4),stamp.slice(5,7),stamp.slice(0,19).replace('T','_').replaceAll(':','')+'-BR批处理-'+process.pid+'.md')
 fs.mkdirSync(path.dirname(log),{recursive:true});fs.writeFileSync(log,start.toISOString()+' 单窗口巡检、更新本地面板 '+__dirname+'\n')
 try{
 let result=JSON.parse(call('manual.cjs',send?['--send']:[]))
 out.error=result.error;out.scan=result.total;out.sent=result.counts.sent||0;out.calls=result.calls;out.usage=result.usage;out.file=result.file
 out.review=result.details.filter(x=>!['sent','video','applied'].includes(x[1]))
 out.sentTo=result.details.filter(x=>x[1]==='sent').map(x=>x[0])
 call('reconcile.cjs',['--index']);const d=build(),watch=d.people.filter(p=>p.watch),req=watch.filter(p=>p.stages.includes('待审核'))
 out.cohort=[watch.length,req.length,watch.filter(p=>p.watch.reply).map(p=>p.n)]
 out.applications=result.applications
 const db=read(result.file);out.metrics=db.metrics;out.complete=db.scanComplete;out.stats=db.stats
 out.newLinks=db.events.filter(e=>e.status==='video').map(e=>e.name)
 try{call('panel-server.cjs',['--read'])}catch{out.alert='收件箱快照未更新'}
 if(out.file)atomic(path.join(engine,'last-run.json'),out);call('panel-snapshot.cjs')
 }catch(e){out.error=e.message;process.exitCode=1}
 out.seconds=Math.round((Date.now()-start)/1000)
 if(out.file)atomic(path.join(engine,'last-run.json'),out)
 fs.appendFileSync(log,new Date().toISOString()+' '+(out.error?'异常':'完成')+' 检查 '+out.scan+' 回复 '+out.sent+' 子进程用量 '+JSON.stringify(out.usage)+' 详情 '+(out.file||'last-run.json')+'\n')
 fs.readFileSync(log,'utf8')
 console.log(JSON.stringify(out))
}
if(require.main===module)main()
