'use strict'
const {page,file}=require('./panel-sync.cjs'),{wait,atomic,read,engine}=require('./inbox.cjs'),fs=require('fs'),path=require('path')
const stages=['已发货','处理中','已完成']
function ui(action,value){
 function props(e,key){let f=e?.[Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'))];for(let j=0;j<16&&f;j++,f=f.return)if(f.memoizedProps?.[key]!=null)return f.memoizedProps;return {}}
 const all=(s,e=document)=>[...e.querySelectorAll(s)],txt=e=>e.innerText.trim(),drawer=all('.core-drawer').filter(x=>x.offsetWidth&&!x.closest('.core-drawer-wrapper-hide,[aria-hidden=true]')&&!x.className.includes('slideRight-exit')&&txt(x).startsWith('内容详情')).at(-1)
 if(!all('.core-tabs-header-title-active').some(e=>txt(e)==='免费样品'))throw Error('免费样品页未加载完成')
 if(all('input[placeholder^="搜索"]').some(e=>e.value))throw Error('请清空样品搜索条件')
 const active=all('.core-tabs-header-title-active').map(txt).find(x=>/^(已发货|处理中|已完成)/.test(x))?.split('\n')[0]
 if(action==='close'){drawer?.querySelector('.core-drawer-close-icon')?.click();return true}
 if(action==='stage'){if(drawer)throw Error('请先关闭内容详情');if(active!==value)all('.pulse-tabs-pane-title').find(x=>txt(x).split('\n')[0]===value).click();else if(document.querySelector('.core-pagination-item-active')?.innerText!=='1')all('.core-pagination-item').find(x=>txt(x)==='1')?.click();return true}
 if(action==='next'){document.querySelector('.core-pagination-item-next:not(.core-pagination-item-disabled)').click();return true}
 if(action==='read'){
 if(!drawer)return null
 if(/Server error|发生未知错误/.test(txt(drawer))){
 const retry=all('button,[role=button]',drawer).find(e=>txt(e)==='重试')
 if(retry&&Number(drawer.dataset.localRetries||0)<2){drawer.dataset.localRetries=String(Number(drawer.dataset.localRetries||0)+1);retry.click()}
 return null
 }
 const tabs=all('.core-tabs-header-title',drawer),counts=tabs.map(x=>Number(txt(x).split('\n')[1]))
 if(counts.length!==2||!counts.every(Number.isInteger))return null
 const idx=value.idx
 if(!counts[0]&&!counts[1])return null
 if(!counts[idx])return {total:0,items:[]}
 if(!tabs[idx].classList.contains('core-tabs-header-title-active')){tabs[idx].click();return null}
 const items=[]
 for(const el of all('[class*=videoCard-]',drawer).filter(e=>e.offsetWidth)){
 const pane=el.closest('[role=tabpanel]')
 if(pane&&!pane.classList.contains('core-tabs-content-item-active'))continue
 const p=props(el,'playCount')
 if(typeof p.isLive==='boolean'&&p.isLive!==!!idx)return null
 if(!p.uniquePrefix?.startsWith(value.id+'-')||!p.itemId)return null
 const cover=el.querySelector('xg-poster')?.style.backgroundImage.match(/https:[^"]+/)?.[0]||el.querySelector('img')?.src
 items.push({type:idx?'直播':'视频',id:String(p.itemId),title:p.title,date:p.releasedDate,end:idx?p.finishedDate:null,views:p.playCount,likes:p.likeCount,comments:idx?null:p.commentCount,orders:p.orderCount,cover})
 }
 if(items.length!==counts[idx]){for(let e of all('.arco-list,.arco-list-content,.core-drawer-body',drawer))e.scrollTop=e.scrollHeight;return null}
 return {total:counts[idx],items}
 }
 const rows=[]
 for(const e of all('tr')){
 const r=props(e,'record').record
 if(!r?.apply_id||e.cells.length<5)continue
 const btn=all('span,a,button,div',e).find(x=>txt(x)==='查看内容')
 if(action==='open'&&String(r.apply_id)===value&&btn&&!drawer){btn.click();return true}
 rows.push({n:r.name,id:String(r.apply_id),pid:String(r.product_id),skuId:String(r.sku_id),title:r.product_title,stage:active,can:!!btn,cells:Array.from(e.cells).map(txt)})
 }
 if(action==='open')return drawer?'closing':false
 return {active,rows,page:+(document.querySelector('.core-pagination-item-active')?.innerText||1),next:!!document.querySelector('.core-pagination-item-next:not(.core-pagination-item-disabled)'),busy:!!document.querySelector('.core-spin-loading'),counts:all('.pulse-tabs-pane-title').map(txt)}
}
function save(out){
 const folder=path.join(engine,'media');fs.mkdirSync(folder,{recursive:true})
 for(const r of out.rows)for(const v of r.items){
 if(!/^\d{15,23}$/.test(v.id))throw Error('content id')
 const f=path.join(folder,v.id+'.jpg'),url=v.cover
 delete v.cover
 if(!fs.existsSync(f)&&!fs.existsSync(f+'.webp')&&/^https:\/\/[\w.-]+\.(tiktokcdn\.com|ibyteimg\.com|tiktokcdn-us\.com)\/[^"\r\n\\]+$/.test(url)){
 const q=require('child_process').spawnSync('curl.exe',['-fsS','--max-time','7','-K','-'],{input:'url = "'+url+'"\n',maxBuffer:5000000,windowsHide:true})
 if(!q.status&&q.stdout[0]===255&&q.stdout[1]===216)fs.writeFileSync(f,q.stdout)
 else if(!q.status&&q.stdout.toString('ascii',8,12)==='WEBP')fs.writeFileSync(f+'.webp',q.stdout)
 }
 if(fs.existsSync(f))v.cover='/media/'+v.id
 else if(fs.existsSync(f+'.webp'))v.cover='/covers/'+v.id
 }
 if(out.rows.some(r=>r.error||new Set(r.items.map(i=>i.type+':'+i.id)).size!==r.items.length))throw Error('未读全，保留上次快照')
 atomic(file('content'),out)
 if(arguments[1]!==false)fs.appendFileSync(path.join(engine,'content-history.jsonl'),JSON.stringify({at:out.at,rows:out.rows.map(({id,n,pid,stage,items})=>({id,n,pid,stage,items:items.map(({id,type,views,likes,comments,orders})=>({id,type,views,likes,comments,orders}))}))})+'\n')
}
function run(){
 const exec=page().sample,call=(action,value)=>{
 const src='('+ui.toString()+')('+JSON.stringify(action)+','+JSON.stringify(value)+')'
 for(let i=0;;i++){try{return exec(src)}catch(e){
 if(i>=3||!['stage','list','read'].includes(action)||!['CLI exec','sample-session-timeout'].includes(e.message))throw e
 wait(1800*(1+i))
 }}
}
 const prev=fs.existsSync(file('content-progress'))?read(file('content-progress')):null
 const resume=Number(process.env.TK_RESUME_BATCH)
 const reuse=prev&&(Date.now()-Date.parse(prev.at)<900000||Date.parse(prev.at)>=resume)?prev.rows:[]
 const checkpoint=()=>atomic(file('content-progress'),{...out,rows:[...out.rows,...reuse.filter(r=>!r.error&&!out.rows.some(x=>x.id===r.id))]})
 const out={at:reuse.length?prev.at:new Date(),rows:[]},lock=path.join(engine,'running')
 const guard=require('./reliability.cjs')
 guard.acquire(lock)
 try{
 for(const stage of stages){
 if(process.env.TK_LOCAL_ONLY==='1'&&require('./panel-sync.cjs').nearPatrol())throw Error('patrol-priority')
 call('stage',stage);wait(1600)
 let count=0
 for(let j=1;j<=50;j++){
 require('./panel-control.cjs').step(stage+' · 第 '+j+' 页',stages.indexOf(stage),stages.length)
 let s
 for(let k=0;k<10;k++){s=call('list');if(!s.busy&&s.active===stage&&s.page===j)break;wait(700)}
 if(s.busy||s.active!==stage||s.page!==j)throw Error(stage+' page')
 const expected=s.counts.find(x=>x.startsWith(stage))?.split('\n')[1]
 if(!s.rows.length&&expected!=='0'&&!s.counts.includes(stage))throw Error('empty '+stage)
 for(const r of s.rows){
 require('./panel-control.cjs').step(stage+' · 第 '+j+' 页 · 已读取 '+out.rows.length+' 条记录',stages.indexOf(stage),stages.length)
 if(!r.n||!r.pid||!r.cells.join(' ').includes(r.n)||out.rows.some(x=>x.id===r.id))throw Error('identity '+stage)
 r.items=[];count++
 if(r.can){
 if(process.env.TK_LOCAL_ONLY==='1'&&require('./panel-sync.cjs').nearPatrol())throw Error('patrol-priority')
 const cached=reuse.find(x=>!x.error&&x.items?.length&&x.n===r.n&&x.id===r.id&&x.pid===r.pid&&x.stage===r.stage&&JSON.stringify(x.cells)===JSON.stringify(r.cells))
 if(cached){out.rows.push(cached);continue}
 let opened=false;for(let t=0;t<12&&!opened;t++){const state=call('open',r.id);opened=state===true;if(!opened){if(state==='closing'&&t===3)call('close');wait(1000)}}if(!opened)throw Error('内容未打开')
 try{
 wait(resume?6500:2100)
 for(let idx of [0,1]){
 let a
 for(let t=0;t<13&&!a;t++){
 if(t)wait(idx&&t===1?4000:1650)
 a=call('read',{idx,id:r.id})
 if(!a&&t===8){call('close');wait(3300);if(call('open',r.id)!==true)break;wait(6500)}
 }
 if(!a){r.error=idx?'直播未完整读取':'视频未完整读取';break}
 r.items.push(...a.items)
 }
 }finally{call('close');wait(resume?3200:1350)}
 }else if(stage==='已完成')r.error='无内容入口'
 console.log(stage,r.n,r.items.length,r.error||'')
 out.rows.push(r);checkpoint()
 }
 if(!s.next){if(expected&&Number(expected)!==count)throw Error('count '+stage+' '+expected+' '+count);break}
 call('next');wait(1600)
 }
 }
 require('./panel-control.cjs').step('核对作品',3,3);out.at=new Date();save(out)
 }finally{guard.release(lock)}
}
if(require.main===module)try{run()}catch(e){console.error('Error: '+e.message);process.exitCode=1}
module.exports={run,ui,stages,save}
