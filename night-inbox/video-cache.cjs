'use strict'
const fs=require('fs'),path=require('path'),{engine,atomic,wait}=require('./inbox.cjs')
const {build,data}=require('./panel-data.cjs'),{file}=require('./panel-sync.cjs'),{rank,run}=require('./panel-top.cjs'),guard=require('./reliability.cjs')
function work(){
 const db=data('top-three'),people=build().people.filter(p=>p.creatorDetail?.n===p.n&&p.detail)
 const rows=people.map(p=>{const batch=db[p.n],src=batch?.videos?.length&&Date.parse(batch.at)>=Date.parse(p.creatorDetail.at)?batch.videos:p.creatorDetail.videos
 const videos=rank(src||[]),saved=videos.filter(v=>/^\d{16,22}$/.test(v.id)&&fs.existsSync(path.join(engine,'media',v.id+'.mp4'))).length
 return {name:p.n,total:videos.length,saved,priority:Number(!!p.inboxPreview)*4+Number(!!p.reviewHold)*2+Number(!!p.priority)}
 }).filter(x=>x.total).sort((a,b)=>b.priority-a.priority)
 return {rows,pending:rows.filter(r=>r.saved<r.total).map(r=>r.name),summary:{people:rows.length,total:rows.reduce((s,r)=>s+r.total,0),saved:rows.reduce((s,r)=>s+r.saved,0)}}
}
function main(){
 const task=work()
 if(!process.argv.includes('--download'))return console.log(task.summary)
 if(fs.existsSync(file('video-stop')))return console.log('视频采集已暂停')
 const lock=file('detail-worker-lock'),progress=file('video-progress')
 guard.acquire(lock)
 try{
 const targets=task.pending.slice(0,5),done=[]
 const stop=()=>fs.existsSync(file('video-stop'))||fs.statfsSync(engine).bavail*fs.statfsSync(engine).bsize<3e9
 const lockPath=path.join(engine,'running')
 function busy(){
  if(!fs.existsSync(lockPath))return false
  try{const pid=Number(fs.readFileSync(lockPath));if(!Number.isSafeInteger(pid)||pid<=0)return true;process.kill(pid,0);return true}catch(e){return !['ESRCH','ENOENT'].includes(e.code)}
 }
 const save=state=>atomic(progress,{state,at:new Date(),planned:targets.length+done.length,done,summary:work().summary})
 for(let i=0;i<targets.length;){
 if(stop())break
 if(busy()){wait(5000);continue}
 const group=targets.slice(i,i+4),start=Date.now()
 run(new Set(group),true)
 const db=data('top-three')
 const processed=group.filter(n=>Date.parse(db[n]?.at)>=start)
 if(!processed.length){if(fs.existsSync(lockPath)&&!busy())break;wait(5000);continue}
 done.push(...processed)
 for(const n of processed)targets.splice(targets.indexOf(n),1)
 save('running')
 if(done.length>=6&&done.slice(-6).every(n=>!db[n]?.saved))break
 }
 save(targets.length===0?'finished':'interrupted')
 }finally{guard.release(lock)}
}
if(require.main===module)main()
module.exports={work}
