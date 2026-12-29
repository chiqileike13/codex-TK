const {read,atomic,engine,check,browser,wait}=require('./inbox.cjs'),path=require('path'),fs=require('fs'),{file,page}=require('./panel-sync.cjs'),{data,build}=require('./panel-data.cjs')
const lock=path.join(engine,'running')
const cfg=read(path.join(engine,'local.json')),b=browser(cfg,true),api=page(),db=data('metrics'),pic=data('portraits')
let v=b.get();check(!v.query&&!v.draft,'busy');if(!v.visible){b.focus();v=b.get()}
const pending=build().people.filter(p=>(p.fans==null||p.avg==null)&&(!process.argv.includes('--known')||p.thread?.rows?.some(x=>x.side!=='system'))).sort((a,b)=>Number(!!b.priority)-Number(!!a.priority))
fs.writeFileSync(lock,String(process.pid),{flag:'wx'})
try{
if(v.active){b.all();wait(1100)}
for(const p of pending){
 const n=p.n
 try{
 let a=b.get();check(!a.draft,'busy');if(!a.visible){b.focus();a=b.get();check(!a.draft,'busy')}
 b.search(n);wait(1400)
 let row=b.poll(x=>x.query===n&&x.rows.some(y=>y.name===n),5)
 let j=row.rows.findIndex(x=>x.name===n)
 check(!row.draft,'busy');b.select(j)
 let q=b.poll(x=>x.br&&x.shop===cfg.shop&&(!x.top||x.top===n)&&x.selected.length===1&&x.selected[0]===n&&x.profile===n&&x.query===n,8)
 let r=api.im('(()=>{const a=document.body.innerText.split("个人主页"+String.fromCharCode(10)+"商品"+String.fromCharCode(10)+"定向合作"+String.fromCharCode(10)).at(-1).split(String.fromCharCode(10));let i=a.indexOf("粉丝数");const u=[...document.querySelectorAll(".arco-list-item")].find(x=>x.querySelector("[class^=uname-]")?.innerText==='+JSON.stringify(n)+')?.querySelector("img")?.src;return [a[0],a[i+1],a[i+2],a[i+3],u]})()')
 if(r[0]===n&&r[2]==='平均视频播放量'&&r[1]&&r[3]){
 Object.assign(db,data('metrics'));db[n]={...db[n],fans:r[1],views:r[3],at:new Date()};console.log(n,r[1],r[3]);atomic(file('metrics'),db)
 if(/^https:\/\/[a-z0-9-]+\.tiktokcdn\.com\//i.test(r[4])){pic[n]=r[4];atomic(file('portraits'),pic)}
 }
 }catch(e){console.log(n,e.message);if(e.message==='busy'||e instanceof ReferenceError)throw e}
}
}finally{fs.unlinkSync(lock);if(!b.get().draft)b.search('');console.log(Object.keys(db).length)}
