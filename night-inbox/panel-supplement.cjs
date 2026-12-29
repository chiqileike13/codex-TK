'use strict'
const {engine,read,check,wait,atomic}=require('./inbox.cjs'),{file,page}=require('./panel-sync.cjs'),{build,data}=require('./panel-data.cjs'),{spawnSync}=require('child_process'),path=require('path'),fs=require('fs')
const cfg=read(path.join(engine,'local.json')),id=data('tab'),back=data('original'),db=data('metrics'),images=data('portraits')
const call=(cmd,...args)=>{let r=spawnSync(cfg.cli,['page',cmd,'--store-id',cfg.store,'--request-timeout','35s',...args],{timeout:40000,encoding:'utf8',windowsHide:true});check(r.status===0,'cli-'+cmd);if(cmd==='visit')return;return JSON.parse(r.stdout).data.data}
const tab=()=>call('list').pages.find(x=>x.targetId===id)
const visit=u=>call('visit','--target-id',id,'--url',u,'--wait-until','domcontentloaded','--timeout','25000')
const js=s=>call('exec','--target-id',id,'--base64',Buffer.from(s).toString('base64')).result
function extract(){
 const t=document.body.innerText.split('\n')
 const fans=t.indexOf('粉丝数'),views=t.findIndex(x=>/平均每个视频的播放量|平均视频播放量|视频平均播放量/.test(x))
 return {intro:t.slice(0,10),fans:fans>=0?t[fans+1]:null,views:views>=0?t[views+1]:null,img:document.querySelector('.pulse-avatar img')?.src||'',labels:t.filter(x=>/播放量/.test(x)).slice(0,4)}
}
const list=build().people.filter(p=>p.detail&&(!images[p.n]||!p.avg))
if(tab()?.url!==back||!js('document.hidden'))throw Error('sample tab busy')
try{
 for(let p of list){
 const u=new URL(p.detail)
 if(u.origin!=='https://seller-br.tiktok.com'||u.pathname!=='/affiliate/creator/detail')continue
 try{
 visit(u.href);wait(3100)
 let a
 for(let j=0;j<8;j++){a=js('('+extract.toString()+')()');if(a.intro.includes(p.n)&&a.fans&&a.img&&a.labels.length)break;wait(1100)}
 if(!a.intro.includes(p.n))continue
 if(/^https:\/\/[a-z0-9-]+\.tiktokcdn\.com\//i.test(a.img)){images[p.n]=a.img;atomic(file('portraits'),images)}
 if(a.fans)db[p.n]={fans:a.fans,views:a.views,at:new Date()}
 atomic(file('metrics'),db);console.log(p.n,!!a.img,a.fans,a.views,a.labels)
 }catch{console.log('missing',p.n)}
 }
}finally{visit(back)}


