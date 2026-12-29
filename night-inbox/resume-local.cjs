'use strict'
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process')
const {engine,wait,read,atomic,browser}=require('./inbox.cjs'),P=require('./panel-data.cjs'),{step}=require('./panel-control.cjs')
const file=path.join(engine,'panel-resume-local.json')
const gate=require('./incremental.cjs')
function plan(people,retry){
 const out={}
 for(const p of people){
 const n=p.n
 if(!P.safe(n))continue
 if(gate.chat(p,retry.includes(n)))out['chat:'+n]={}
 if(gate.detail(p))out[(p.detail?'profile:':'lookup:')+n]={}
 }
 return out
}
function ready(x,now=Date.now()){return !x.ok&&(x.tries||0)<4&&!(x.next>now)}
function mark(x,ok,reason,now=Date.now()){
 delete x.priority;x.tries=(x.tries||0)+1;x.at=now;x.ok=!!ok
 if(ok){delete x.error;delete x.next}
 else{x.error=reason||'unavailable';x.next=now+[90000,360000,1800000,3600000][Math.min(x.tries-1,3)]}
}
function pick(q,type,now=Date.now()){
 return Object.keys(q).filter(k=>(k===type||k.startsWith(type+':'))&&ready(q[k],now))
 .sort((a,b)=>Number(!!q[b].priority)-Number(!!q[a].priority)||Number(!!q[b].error)-Number(!!q[a].error)||(q[a].next||0)-(q[b].next||0)).slice(0,type==='lookup'?6:3)
}
function run(){
 if(!process.env.TK_BOARD_STOP||process.env.TK_LOCAL_ONLY!=='1')throw Error('local only')
 const cfg=read(path.join(engine,'local.json')),lock=path.join(engine,'running'),dir=path.join(engine,'reply-sync-retry')
 const fresh=()=>plan(P.build().people,fs.existsSync(dir)?fs.readdirSync(dir).map(n=>n.replace(/\.json$/,'')):[])
 const state=fs.existsSync(file)?read(file):{started:Date.now(),tasks:{},turn:0}
 const q=state.tasks,missing=fresh()
 if(state.current)for(const k of state.current)if(!k.includes(':')&&Date.parse(P.data(k==='messages'?'inbox':k,{}).at)>=state.batchStart)mark(q[k],true)
 function updateScope(current){
 for(const k of Object.keys(q))if(k.includes(':')&&!current[k]&&!q[k].ok){
 ;(state.deferred??={})[k]=q[k];delete q[k]
 }
 for(const k of Object.keys(current))if(!q[k]||q[k].ok)q[k]={}
 }
 updateScope(missing)
 for(const k of ['messages','sales','samples','content'])q[k]??={}
 const save=label=>{
 const all=Object.values(q)
 state.done=all.filter(x=>x.ok).length;state.total=all.length
 state.errors=all.filter(x=>x.error).length;state.updated=Date.now()
 state.label=label;atomic(file,state);step(label,state.done,state.total)
 }
 const child=(name,args=[],input='',extra={})=>cp.spawnSync(process.execPath,[path.join(__dirname,name+'.cjs'),...args],{windowsHide:true,encoding:'utf8',input,env:{...process.env,...extra},maxBuffer:4000000})
 function check(){step();if(fs.existsSync(lock))return false;const h=new Date(Date.now()+28800000).getUTCHours();return h>=9&&h<19}
 const types=['chat','profile','lookup','chat','profile','chat','sales','profile','chat','samples','profile','chat','content','messages']
 const title={profile:'达人详情',chat:'补齐聊天记录',lookup:'定位达人',sales:'同步订单',content:'同步作品',samples:'同步样品',messages:'核对收件箱'}
 function resolve(key,success,error){mark(q[key],success,error);save(state.label)}
 function reconcile(){
 const candidates=fresh()
 updateScope(candidates)
 }
 function sampleTarget(){
 const cli=(...args)=>JSON.parse(cp.execFileSync(cfg.cli,['page',args[0],'--store-id',cfg.store,...args.slice(1)],{windowsHide:true,timeout:20000,encoding:'utf8',stdio:['ignore','pipe','pipe']})).data.data
 const list=()=>cli('list').pages.filter(t=>{const u=new URL(t.url);return u.origin==='https://seller-br.tiktok.com'&&u.searchParams.get('shop_id')===cfg.shop})
 const exec=(t,s)=>cli('exec','--target-id',t.targetId,'--base64',Buffer.from(s).toString('base64')).result
 const url='https://seller-br.tiktok.com/affiliate/sample/sample-request'
 const tabs=list()
 for(const t of tabs.filter(t=>new URL(t.url).pathname==='/affiliate/sample/sample-request')){
 try{if(exec(t,'document.body.innerText.includes("免费样品")&&!Array.from(document.querySelectorAll(".core-drawer")).some(x=>x.offsetWidth&&x.innerText.includes("内容详情"))&&!document.body.innerText.includes("Server error")&&!Array.from(document.querySelectorAll(\'input[placeholder^="搜索"]\')).some(x=>x.value)'))return t.targetId}catch{}
 }
 if(!state.openedSample){
 for(const t of tabs.filter(t=>!t.url.startsWith(url))){
 try{exec(t,'window.open('+JSON.stringify(url+'?shop_id='+cfg.shop+'&shop_region=BR')+',"_blank","noopener,noreferrer");true');state.openedSample=true;save(state.label);wait(10000);const added=list().find(t=>t.url.startsWith(url)&&!tabs.some(a=>a.targetId===t.targetId));if(added)return added.targetId;break}catch{}
 }
 }
 throw Error('sample-tab-unavailable')
 }
 function task(type,keys){
 const ns=keys.map(k=>k.slice(k.indexOf(':')+1))
 if(type==='chat'){
 let r
 try{r=require('./panel-gaps.cjs').run(ns,()=>step(),true,new Set(ns.filter(n=>q['chat:'+n].error==='no-visible-history')))}finally{
 const g=r||P.data('gap-run',{})
 if(r||Date.parse(g.at)>=state.batchStart)for(let j=0;j<ns.length;j++){
 const n=ns[j]
 if(g.done?.includes(n)){
 const t=read(require('./panel-thread.cjs').fname(n))
 resolve(keys[j],t.n===n&&t.full&&t.rows?.length,'partial')
 }else if(g.errors?.[n]==='busy'){
 Object.assign(q[keys[j]],{at:Date.now(),next:Date.now()+180000,tries:q[keys[j]].tries||0,error:'busy'})
 }else if(g.errors?.[n])resolve(keys[j],false,g.errors[n])
 else if(Object.values(g.errors||{}).includes('busy'))Object.assign(q[keys[j]],{at:Date.now(),next:Date.now()+90000,tries:q[keys[j]].tries||0})
 }
 }
 }else if(type==='profile'){
 const verify=ns.filter(n=>q['profile:'+n].error&&!q['profile:'+n].checkedIndex)
 if(verify.length){
 child('official-lookup',['--once-all','--scope','--verify-link'],JSON.stringify(verify));step()
 const index=P.data('discovery',{})
 for(const n of verify)if(Date.parse(index[n]?.at)>=state.batchStart)q['profile:'+n].checkedIndex=index[n].ok?'exact':'not-found'
 }
 child('detail-group',ns);step()
 const jobs=P.data('detail-jobs'),db=P.data('detail-stats')
 ns.forEach((n,i)=>resolve(keys[i],db[n]?.n===n&&db[n]?.schema===2,jobs[n]?.error))
 }else if(type==='lookup'){
 child('official-lookup',['--once-all','--scope'],JSON.stringify(ns));step()
 const links=new Set(P.data('links',[]).map(r=>r.n))
 ns.forEach((n,i)=>{if(links.has(n))q['profile:'+n]??={};resolve(keys[i],links.has(n),'no-link')})
 }else if(type==='messages'){
 browser(cfg,false)
 const r=require('./observe.cjs').observe(true,true)
 if(r.complete)reconcile()
 resolve(type,r.complete,'list-incomplete')
 }else{
 const env={}
 if(type!=='sales'){env.TK_SAMPLE_TARGET=sampleTarget();env.TK_RESUME_BATCH=String(state.started)}
 if(type==='samples'){
 env.TK_VERIFY_INDEX='1';env.TK_SAMPLE_RESUME='1';env.TK_BATCH_DETAILS='1'
 const cache=path.join(engine,'resume-sample-cache.json'),pairs=new Map()
 for(let j=1;j<=49;j++){
 const file=path.join(engine,'panel-sync-page-待审核'+j+'.json')
 if(!fs.existsSync(file)||Date.now()-fs.statSync(file).mtimeMs>86400000)continue
 const rows=read(file)
 for(let k=0;k<rows.length;k+=2)if(rows[k]?.length===9&&rows[k+1]?.length===1&&!rows[k+1][0].includes('加载样品申请信息失败'))pairs.set(rows[k][2],[rows[k],rows[k+1]])
 }
 if(pairs.size){atomic(cache,{stages:{'待审核':[...pairs.values()].flat()}});env.TK_PENDING_CACHE=cache}
 }
 const r=child(type==='samples'?'panel-sync':'panel-'+type,[], '',env);step()
 const reason=type==='samples'?P.data('sync-error').message:(r.stderr||'').match(/^Error: (.+)$/m)?.[1]?.split(' ').slice(0,2).join(' ')||'read-failed'
 resolve(type,r.status===0,reason)
 }
 }
 if(!state.repair2){
 for(const k of ['samples','content'])if(!q[k].ok){q[k].prior=q[k].tries;q[k].tries=0;q[k].next=0}
 for(const x of Object.values(q))if(['busy','interrupted'].includes(x.error)){x.tries=0;x.next=0}
 state.repair2=true;state.turn=12
 }
 if(!state.repair3){
 for(const x of Object.values(q))if(!x.ok&&x.error)x.priority=true
 state.repair3=Date.now()
 }
 if(!state.repair4){
 state.repair4=Date.now();state.chatAfter=0
 for(const x of Object.values(q))if(x.error&&!x.ok)x.priority=true
 }
 delete state.end;save('恢复增量队列')
 for(;;){
 if(!check()){save('等待店铺空闲或夜班结束');wait(15000);continue}
 let type,keys
 for(let k=0;k<types.length;k++){
 type=types[state.turn++%types.length]
 keys=type==='chat'&&state.chatAfter>Date.now()?[]:pick(q,type)
 if(keys.length)break
 }
 if(!keys.length){
 if(Object.values(q).some(x=>!x.ok&&(x.tries||0)<4)){save('等待异常退避重试');wait(15000);continue}
 break
 }
 delete state.lastError;state.batchStart=Date.now();state.current=keys;save(title[type])
 try{task(type,keys)}catch(e){
 step()
 state.lastError=String(e.message).split('\n')[0].slice(0,80)
 }
 if(type==='chat'&&keys.some(k=>q[k].error==='busy'))state.chatAfter=Date.now()+180000
 for(const k of keys)if(!q[k].ok&&!(q[k].at>=state.batchStart))mark(q[k],false,state.lastError||'interrupted')
 delete state.current;save(title[type])
 }
 state.end=Date.now();save('本轮结束')
 if(state.errors)process.exitCode=1
}
module.exports={run,plan,ready,mark,pick}

