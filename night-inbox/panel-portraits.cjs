const {page,file}=require('./panel-sync.cjs'),{build,data}=require('./panel-data.cjs'),{read,wait,atomic,browser,engine,check}=require('./inbox.cjs'),path=require('path'),fs=require('fs')
let api=page(),users=new Set(build().people.map(p=>p.n)),db=data('portraits')
function collect(a){
 for(const [n,u] of a)if(users.has(n)&&/^https:\/\/[a-z0-9-]+\.tiktokcdn\.com\//i.test(u))db[n]=u
 atomic(file('portraits'),db)
}
function sample(){return [...document.querySelectorAll('tr')].flatMap(r=>{let i=r.querySelector('.pulse-avatar img');if(!i)return [];let n=i.closest('td').innerText.split('\n').filter(x=>/^[\w.]+$/.test(x)&&x!=='.')[0];return [[n,i.src]]})}
function inbox(){return [...document.querySelectorAll('.arco-list-item')].map(r=>[r.querySelector('[class^=uname-]')?.innerText?.trim(),r.querySelector('img')?.src])}
const get=()=>collect(api.sample('('+sample.toString()+')()'))
get()
if(process.argv.includes('--all')){
 let from=api.sample('document.querySelector(".core-pagination-item-active")?.innerText')
 for(const stage of ['待审核','待发货','已发货','处理中','已完成','待审核']){
  api.sample('Array.from(document.querySelectorAll(".pulse-tabs-pane-title")).find(x=>x.innerText.startsWith("'+stage+'")).click();true');wait(2400);get()
  if(stage==='待审核'&&Object.keys(db).length<56&&from==='1'){
   api.sample('document.querySelector(".core-pagination-item-next")?.click();true');wait(2600);get()
  }
 }
 const b=browser(read(path.join(engine,'local.json')),true),v=b.get()
 check(!v.query&&!v.draft&&v.visible,'busy')
 if(v.active){b.all();wait(1400)}
 let stale=0,last=''
 for(let i=0;i<70;i++){
 const rows=api.im('('+inbox.toString()+')()')
 collect(rows);let next=rows.at(-1)?.[0];stale=next===last?stale+1:0;last=next
 if(stale>=4||Object.keys(db).length>=users.size)break
 b.scroll();wait(stale?1400:400)
 }
 b.reset()
}
console.log(Object.keys(db).length)
