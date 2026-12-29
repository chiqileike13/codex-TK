'use strict'
const http=require('http'),fs=require('fs'),path=require('path'),{spawn}=require('child_process')
const {build,data,safe}=require('./panel-data.cjs'),{page,file}=require('./panel-sync.cjs'),{atomic,engine}=require('./inbox.cjs')
const host='127.0.0.1:17836',lock=path.join(engine,'running'),events=path.join(engine,'panel-events.jsonl')
let job='',last=0,lastCount=0,lastDetails=Date.now(),checking=false
function log(x){fs.appendFileSync(events,JSON.stringify({at:new Date(),...x})+'\n')}
function detailRunning(){
 try{
 const pid=Number(fs.readFileSync(path.join(engine,'official-profile.pid'),'utf8'))
 if(!Number.isSafeInteger(pid)||pid<1)return false
 process.kill(pid,0);return true
 }catch{return false}
}
function occupied(){
 if(detailRunning())return true
 try{
 const value=fs.readFileSync(lock,'utf8').trim()
 if(!/^\d+$/.test(value))return true
 try{process.kill(Number(value),0);return true}catch(e){
 if(e.code!=='ESRCH'||fs.readFileSync(lock,'utf8').trim()!==value)return true
 return false
 }
 }catch(e){return e.code!=='ENOENT'}
}
let progress='',control=null
const controls=require('./panel-control.cjs'),paused=()=>fs.existsSync(path.join(engine,'creator-sync-paused.json'))
function sampleRunning(){
 const pid=data('sample-worker',{}).pid
 if(!Number.isSafeInteger(pid)||pid<=0)return false
 try{process.kill(pid,0);return true}catch{return false}
}
let translator=null
function translateDelta(){
 if(translator)return
 const task=translator=spawn(process.execPath,[path.join(__dirname,'translate-missing.cjs')],{windowsHide:true,env:{...process.env,TK_LOCAL_ONLY:'1'},stdio:'ignore'})
 const done=ok=>{if(translator===task){translator=null;log({type:'deepl',ok})}}
 task.once('error',()=>done(false));task.once('close',c=>done(c===0))
}
function run(type,active=true){
 if(type==='profiles'&&(videoWorker||paused()||!build().people.some(p=>p.detail&&require('./incremental.cjs').detail(p))))return false
 if(type==='samples'&&sampleRunning())return false
 if(job||occupied())return false
 const modes={content:'panel-content.cjs',profiles:'official-detail.cjs',threads:'panel-gaps.cjs',samples:'panel-sync.cjs',sales:'panel-sales.cjs',messages:'panel-server.cjs'}
 if(!Object.hasOwn(modes,type))return false
 const current=control=controls.session(engine,type)
 job=type;progress='';log({type,start:true})
 const task=spawn(process.execPath,[path.join(__dirname,modes[type]),'--read',...(type==='messages'&&active?['--list']:[])],{env:{...process.env,TK_LOCAL_ONLY:'1',TK_BOARD_STOP:current.flag},windowsHide:true,stdio:['ignore','pipe','pipe']})
 if(type==='samples'&&task.pid)atomic(file('sample-worker'),{pid:task.pid,at:new Date()})
 let finished=false,reason='',skipped=false
 task.stdout.on('data',buf=>{if(buf.toString().includes('BOARD_SKIPPED'))skipped=true})
 require('node:readline').createInterface({input:task.stdout}).on('line',s=>{if(s.startsWith('BOARD_PROGRESS '))try{const {label,done,total}=JSON.parse(s.slice(15));Object.assign(current.state,{label,done,total})}catch{}})
 task.stdout.on('data',buf=>{const line=buf.toString().trim().split('\n').at(-1);if(/^(待审核|待发货|已发货|处理中|已完成)/.test(line))progress=line.slice(0,48)})
 task.stderr.on('data',buf=>{const m=buf.toString().match(/Error: ([^\n]+)/);if(m)reason=controls.reasonFor(m[1].trim())})
 function end(ok){if(finished)return;finished=true;const stopped=current.end(ok);if(stopped){reason='已停止，保留已核实记录';ok=false;last=Date.now()}if(type==='samples'){lastDetails=Date.now();if(task.pid&&data('sample-worker',{}).pid===task.pid)atomic(file('sample-worker'),{pid:null,endedAt:new Date()})}job='';progress='';let d=data('status');d[type]={at:new Date(),ok,stopped,reason:ok?'':reason};atomic(file('status'),d);log({type,ok});if(ok&&active&&['messages','threads'].includes(type))translateDelta()}
 task.on('close',c=>{
  if(!finished&&c===0&&skipped&&!active){
   finished=true;current.end(true);job='';progress='';log({type,skipped:true});return
  }
  if(c!==0&&!reason&&type==='threads'){
   const r=data('gap-run',{})
   if(r.errors&&Date.parse(r.at)>=current.state.started)reason='完成 '+r.done.length+'/'+r.total+'，'+controls.reasonFor(Object.values(r.errors)[0]||'')
  }
  if(c!==0&&reason)log({type,reason,active})
  end(c===0)
 });task.on('error',()=>end(false));return true
}
function topVideo(req,res){
 const match=req.url.match(/^\/top-video\/(\d{16,22})$/)
 if(!match||!['GET','HEAD'].includes(req.method))return false
 const f=path.join(engine,'media',match[1]+'.mp4')
 if(!fs.existsSync(f)){res.writeHead(404);res.end();return true}
 const size=fs.statSync(f).size,range=req.headers.range
 const m=range?.match(/^bytes=(\d+)-(\d*)$/),start=m?Number(m[1]):0,end=m?.[2]?Math.min(size-1,Number(m[2])):size-1
 if(range&&(!m||start>end||start>=size)){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return true}
 const headers={'Content-Type':'video/mp4','Content-Length':end-start+1,'Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=3600','Cross-Origin-Resource-Policy':'same-origin'}
 if(range)headers['Content-Range']='bytes '+start+'-'+end+'/'+size
 res.writeHead(range?206:200,headers)
 if(req.method==='HEAD')res.end()
 else{const stream=fs.createReadStream(f,{start,end});stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res)}
 return true
}
let lastVideoCheck=0,videoWorker
function checkVideo(view){
 if(fs.existsSync(path.join(engine,'creator-sync-paused.json')))return
 if(videoWorker||Date.now()-lastVideoCheck<60000||job||occupied()||sampleRunning())return
 lastVideoCheck=Date.now()
 const hasTop=view.people.some(p=>p.topQueued),jobs=data('detail-jobs',{})
 const needsProfile=view.people.some(p=>p.detail&&require('./incremental.cjs').detail(p)&&!(Date.now()-Date.parse(jobs[p.n]?.at)<3600000))
 if(!hasTop&&!needsProfile)return
 // Details never take the inbox lock. Leave scheduled chat an uninterrupted window.
 if(!controls.backgroundAllowed())return
 videoWorker=spawn(process.execPath,[path.join(__dirname,hasTop?'panel-top.cjs':'official-detail.cjs')],{windowsHide:true,stdio:'ignore'})
 videoWorker.once('error',()=>{videoWorker=null;log({type:'top-three',ok:false})})
 videoWorker.once('close',code=>{videoWorker=null;log({type:'top-three',ok:code===0})})
}
function checkSamples(){
 if(checking||job||sampleRunning()||occupied()||Date.now()-lastCount<60000)return
 const failure=Date.parse(data('sync-error',{}).at||'')
 if(Date.now()-failure<3600000&&failure>Date.parse(data('samples',{}).at||0))return
 checking=true;lastCount=Date.now()
 const proc=spawn(process.execPath,[path.join(__dirname,'panel-counts.cjs')],{windowsHide:true,stdio:['ignore','pipe','ignore']})
 let out=''
 proc.stdout.on('data',buf=>out+=buf)
 proc.on('error',()=>{checking=false})
 proc.on('close',code=>{
 checking=false
 if(code){log({type:'sample-counts',ok:false});return}
 const age=Date.now()-Date.parse(data('samples').at||0)
 if(controls.backgroundAllowed()&&(out.trim()==='refresh'||age>3600000)&&Date.now()-lastDetails>300000&&!job&&!occupied()){
 if(run('samples',false))lastDetails=Date.now()
 }
 })
}
function messages(select=false){
 const msg=require('./observe.cjs').observe(select,true)
 if(msg.skipped)return console.log('BOARD_SKIPPED')
 if(!msg.complete&&!msg.partial)throw Error('未读全，保留上次完整快照')
 if(msg.partial)require('./panel-control.cjs').step('已读取 '+msg.rows.length+' 位，平台差 '+msg.missing+' 位待核',msg.rows.length,msg.rows.length+msg.missing)
}
if(process.argv.includes('--read'))messages(process.argv.includes('--list'))
else{
setInterval(()=>{
 if(!job&&!checking&&!videoWorker&&!occupied()&&Date.now()-lastVideoCheck>=60000){
  try{checkVideo(build())}catch{log({type:'top-three',ok:false})}
 }
},90000).unref()
http.createServer(async(req,res)=>{
 const send=(c,x,m='application/json')=>{res.writeHead(c,{'Content-Type':m+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; img-src 'self' https://*.tiktokcdn.com https://*.ibyteimg.com https://*.tiktokcdn-us.com; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"});res.end(typeof x==='string'?x:JSON.stringify(x))}
 try{
 if(req.headers.host!==host)return send(403,{})
 if(req.method==='GET'&&req.url==='/cohort'){
  const f=path.join(engine,'cohort-review.html')
  return fs.existsSync(f)?send(200,fs.readFileSync(f,'utf8'),'text/html'):send(404,{})
 }
 if(req.method==='GET'&&req.url==='/draft-review'){
 const f=path.join(engine,'review-1223.html')
 return fs.existsSync(f)?send(200,fs.readFileSync(f,'utf8'),'text/html'):send(404,{})
 }
 if(req.method==='GET'&&req.url==='/sync-state')return send(200,control?.state||{})
 if(topVideo(req,res))return
 if(req.method==='GET'&&/^\/covers\/\d{15,23}$/.test(req.url)){const f=path.join(engine,'media',req.url.slice(8)+'.jpg.webp');if(!fs.existsSync(f))return send(404,{});res.writeHead(200,{'Content-Type':'image/webp','Cache-Control':'private, max-age=3600'});return res.end(fs.readFileSync(f))}
 if(req.method==='GET'&&/^\/media\/[0-9]{15,23}$/.test(req.url)){const f=path.join(engine,'media',req.url.slice(7)+'.jpg');if(!fs.existsSync(f))return send(404,{});res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'private, max-age=3600'});return res.end(fs.readFileSync(f))}
 if(req.method==='GET'&&/^\/chat-media\/[0-9a-f]{64}$/.test(req.url)){
 const dest=path.join(require('./chat-media.cjs').root,req.url.slice(12))
 if(!fs.existsSync(dest))return send(404,{})
 const b=fs.readFileSync(dest),fmt=b[0]===255?'jpeg':b[0]===137?'png':b[0]===71?'gif':b[0]===82?'webp':'avif'
 res.writeHead(200,{'Content-Type':'image/'+fmt,'X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=86400'});return res.end(b)
 }
 if(req.method==='GET'&&/^\/avatar\/[a-z0-9._]{1,64}$/i.test(req.url)){
 const f=path.join(engine,'portraits',req.url.slice(8)+'.jpg')
 if(!fs.existsSync(f))return send(404,{})
 res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'private, max-age=3600','X-Content-Type-Options':'nosniff'});return res.end(fs.readFileSync(f))
 }
 if(req.method==='GET'&&['/','/offline'].includes(req.url))return send(200,fs.readFileSync(path.join(__dirname,'panel.html'),'utf8'),'text/html')
 if(req.method==='GET'&&['/data','/local-data'].includes(req.url)){
 const offline=req.url==='/local-data'
 if(!offline&&controls.backgroundAllowed()){checkSamples();if(!checking&&Date.now()-last>60000&&!job&&!occupied()){last=Date.now();run('messages',false)}}
 const view=build()
 if(fs.existsSync(path.join(engine,'cohort-review.html')))view.batchReview=data('cohort',{}).summary
 if(offline){
  const audit=data('five-review',{})
  for(const p of view.people){
   if(!Object.hasOwn(audit,p.n))continue
   const r=audit[p.n]
   const key=require('node:crypto').createHash('sha256').update(JSON.stringify([p.thread?.rows?.map(x=>[x.side,x.body,x.at]),p.reviewHold,p.fans,p.avg,p.tracks?.map(t=>[t.sku,t.stage,t.checks,t.official,t.routes]),p.topVideos?.at,p.creatorDetail?.at,p.works,p.advice])).digest('hex')
   p.fiveReview=r.key===key?r:{order:r.order,stale:true}
  }
 }
 view.reviewReady=fs.existsSync(path.join(engine,'review-1223.html'));view.syncCounts=controls.counts(view,paused());view.syncTask=control?.state;if(!offline)checkVideo(view);view.inbox={partial:view.inbox.partial,missing:view.inbox.missing,lastComplete:view.inbox.lastComplete,counts:view.inbox.counts,at:view.inbox.at,samples:view.inbox.samples};for(const p of view.people){delete p.op;delete p.logs;delete p.touch};return send(200,{...view,progress,job:job||(detailRunning()?'profiles':'')||(sampleRunning()?'samples':'')||(occupied()?'busy':'')})}
 if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return send(403,{})
 let body='';for await(const c of req){body+=c;if(body.length>6000)throw Error()}
 const x=JSON.parse(body)
 if(req.url==='/sync-stop')return control?.stop(x.id)?send(202,{ok:true}):send(409,{})
 if(req.url==='/detail-sync'&&paused())return send(409,{})
 if(req.url==='/product-track'){
 const mod=require('./product-track.cjs')
 if(!safe(x.n)||!mod.validate(x.values))return send(400,{})
 const t=build().people.find(p=>p.n===x.n)?.tracks.find(t=>t.id===x.id)
 if(!t||!t.pid||!t.sku||t.at!==x.at)return send(409,{})
 const db=data('product-track');db[t.id]={...db[t.id],values:x.values,at:new Date().toISOString()};atomic(file('product-track'),db);return send(200,{ok:true})
 }
 if(req.url==='/review-choice'){
 if(!safe(x.n)||!/^([a-f0-9]{64})$/.test(x.id))return send(400,{})
 const choice=require('./panel-question.cjs').candidate(build().people.find(p=>p.n===x.n),x)
 if(!choice)return send(409,{})
 const answers=data('review-answers')
 if(answers[x.id]?.choice!==x.choice){
 answers[x.id]=choice
 atomic(file('review-answers'),answers)
 log({type:'review-choice',n:x.n,id:x.id,choice:x.choice})
 }
 return send(200,{ok:true})
 }
 if(req.url==='/tags'&&safe(x.n)&&Array.isArray(x.value)&&x.value.length<=15&&x.value.every(t=>typeof t==='string'&&/^[\p{L}\p{N}_-]{1,20}$/u.test(t))&&build().people.some(p=>p.n===x.n)){
 const tags=data('tags');tags[x.n]=[...new Set(x.value)];atomic(path.join(engine,'panel-tags.json'),tags);log({type:'tags',n:x.n,count:tags[x.n].length});return send(200,{ok:true})
 }
 if(req.url==='/priority'&&safe(x.n)&&typeof x.value==='boolean'&&build().people.some(p=>p.n===x.n)){
 const ok=require('./reconcile.cjs').priority(x.n,x.value)
 log({type:'priority',n:x.n,value:x.value,ok});return send(ok?200:409,{ok})
 }
 if(req.url==='/detail-sync'&&safe(x.n)&&build().people.some(p=>p.n===x.n&&p.detail&&require('./incremental.cjs').detail(p))){
 if(job||videoWorker||occupied()||sampleRunning())return send(409,{})
 job='detail';const at=Date.now()
 try{
 await new Promise(resolve=>{const proc=spawn(process.execPath,[path.join(__dirname,'official-detail.cjs'),x.n],{windowsHide:true,stdio:'ignore'});proc.once('close',resolve);proc.once('error',resolve)})
 const result=data('detail-jobs',{})[x.n]
 return result?.ok&&Date.parse(result.at)>=at?send(200,{ok:true}):send(409,{})
 }finally{job=''}
 }
 if(req.url==='/sync')return run(x.type)?send(202,{ok:true}):send(409,{})
 if(req.url==='/thread'&&safe(x.n)&&require('./panel-gaps.cjs').targets(build().people).some(p=>p.n===x.n)){
 if(job||occupied())return send(409,{})
 job='thread'
 let ok=false;try{ok=await new Promise(resolve=>{
 const t=spawn(process.execPath,[path.join(__dirname,'panel-thread.cjs'),x.n],{windowsHide:true,stdio:'ignore'})
 t.on('exit',c=>resolve(c===0));t.on('error',()=>resolve(false))})
 }finally{job=''};log({type:'thread',n:x.n,ok});if(ok)translateDelta();return send(ok?200:409,{ok})
 }

 send(404,{})
 }catch{send(500,{error:'读取失败，请检查本机数据源'})}
}).listen(17836,'127.0.0.1')
}
