'use strict'
const {engine,read,atomic,wait,check}=require('./inbox.cjs'),fs=require('fs'),path=require('path'),{spawnSync}=require('child_process')
const file=x=>path.join(engine,'panel-'+x+'.json'),cfg=read(path.join(engine,'local.json'))
function cli(...args){
 const r=spawnSync(cfg.cli,args,{encoding:'utf8',timeout:55000,maxBuffer:8000000,windowsHide:true})
 if(r.status!==0&&args[1]==='exec'&&(/CDP session creation timed out|ZClaw request timed out|\[TIMEOUT\]/i.test((r.stdout||'')+(r.stderr||''))||r.error?.code==='ETIMEDOUT'))throw Error('sample-session-timeout')
 check(r.status===0,'CLI '+args[1]);let t=JSON.parse(r.stdout);check(t.ok,'cli');return t.data.data
}
function page(){
 const pages=cli('page','list','--store-id',cfg.store,'--request-timeout','30s').pages
 const match=(p,s)=>{let u=new URL(p.url);return u.origin==='https://seller-br.tiktok.com'&&u.pathname===s&&u.searchParams.get('shop_id')===cfg.shop}
 const tabs=pages.filter(p=>match(p,'/affiliate/sample/sample-request')),im=pages.filter(p=>match(p,'/affiliate/im'))
 let t
 const select=()=>require('./shop-page.cjs').sampleTarget(tabs,process.env.TK_SAMPLE_TARGET,fs.existsSync(file('tab'))&&read(file('tab')),tab=>{
  try{return cli('page','exec','--store-id',cfg.store,'--target-id',tab.targetId,'--request-timeout','4s','--base64',Buffer.from('!!document.body').toString('base64')).result}
  catch(e){if(['sample-session-timeout','CLI exec'].includes(e.message))return false;throw e}
 },()=>{
  check(require('./reliability.cjs').owns(path.join(engine,'running')),'sample-session-timeout')
  return reopenSamples()
 })
 function exec(tab,src){check(tab,'请打开对应的巴西店铺页面');return cli('page','exec','--store-id',cfg.store,'--target-id',tab.targetId,'--request-timeout','45s','--base64',Buffer.from(src).toString('base64')).result}
 return {sample:s=>exec(t??=select(),s),im:s=>exec(im.length===1&&im[0],s)}
}
function snapshot(capture){
 const all=s=>Array.from(document.querySelectorAll(s)).filter(x=>x.getClientRects().length),text=x=>x.innerText.trim()
 const tabs=all('.core-tabs-header-title-active').map(text)
 const size=parseInt(all('[role=combobox]').map(text).find(t=>/^\d+\/页$/.test(t)))||null
 return {tabs,size,groups:capture?.(),head:document.body.innerText.slice(0,245),counts:all('.pulse-tabs-pane-title').map(text),page:all('.core-pagination-item-active')[0]?.innerText||'1',next:!!all('.core-pagination-item-next:not(.core-pagination-item-disabled)')[0],expand:document.body.innerText.includes('全部展开'),rows:all('tr').slice(1).map(r=>Array.from(r.cells).map(text)),busy:!!all('.core-spin-loading')[0],query:all('input[placeholder^="搜索"]').some(x=>x.value)}
}
function groupPage(stage,ids,action){
 const all=(s,e=document)=>Array.from(e.querySelectorAll(s)).filter(x=>x.getClientRects().length)
 if(!all('.core-tabs-header-title-active').some(x=>x.innerText.startsWith(stage)))return null
 const index=stage==='待审核'?2:1,rows=all('tr').filter(r=>r.cells.length>4&&r.cells[index]?.innerText?.includes('\n'))
 const result=[]
 if(action==='open'&&ids.length===rows.length&&ids.length>5){
 const expand=all('button').find(x=>x.innerText.trim()==='全部展开'&&x.offsetWidth)
 if(expand){expand.click();return []}
 }
 for(const r of rows){
 const n=r.cells[index].innerText.split('\n').find(x=>/^[\w.]+$/.test(x)&&x!=='.')
 if(!ids.includes(n))continue
 const btn=r.querySelector('[role=button][aria-expanded]'),next=r.nextElementSibling
 const detail=next?.cells?.length===1?next.innerText.trim():''
 if(action==='open'&&btn?.getAttribute('aria-expanded')==='false')btn.click()
 if(action==='close'&&btn?.getAttribute('aria-expanded')==='true')btn.click()
 if(action==='read'){
 if(detail.includes('加载样品申请信息失败'))all('button,span,div',next).find(x=>!x.childElementCount&&x.innerText==='重试')?.click()
 else if(detail.includes('商品')&&detail.includes('佣金'))result.push([n,detail])
 }
 }
 return result
}
function nearPatrol(now=Date.now()){
 const d=new Date(now+28800000),h=d.getUTCHours(),m=d.getUTCMinutes()
 const before=(h>=20||h<9||h===19&&m===59)&&m%10===9
 const starting=(h>=20||h<9||h===9&&m===0)&&m%10===0&&d.getUTCSeconds()<20
 return before||starting
}
function resumePage(groups,prior){
 return Array.isArray(prior)&&groups.length>0&&prior.length===groups.length*2&&groups.every((g,i)=>{
  const [p,d]=prior.slice(2*i,2*i+2)
  return g.length===9&&p?.length===9&&g[2]===p[2]&&g[7]===p[7]&&g[8]===p[8]&&
    d?.length===1&&typeof d[0]==='string'&&d[0].includes('商品')&&d[0].includes('佣金')&&!d[0].includes('加载样品申请信息失败')
 })
}
function resumeRows(groups,prior){
 return groups.map((g,i)=>{
  const pair=Array.isArray(prior)?prior.slice(2*i,2*i+2):[]
  return resumePage([g],pair)?pair[1][0]:null
 })
}
function canResume(prior,batch,now=Date.now()){
 if(!Array.isArray(prior?.pairs))return false
 if(batch)return prior.batch===batch
 const age=now-Date.parse(prior.at)
 return prior.batch==='auto'&&age>=0&&age<900000
}
function yieldToPatrol(){
 if(process.env.TK_LOCAL_ONLY==='1'&&nearPatrol())throw Error('patrol-priority')
}
function grouped(s,v,stage,pageNo,reused){
 const index=stage==='待审核'?2:1
 const groups=v.rows.filter(c=>c.length>4)
 const names=groups.map(c=>c[index].split('\n').find(x=>/^[\w.]+$/.test(x)&&x!=='.'))
 check(names.every(Boolean)&&names.length===new Set(names).size,'分组账号异常')
 const details=new Map()
 if(stage==='待审核'){
  const recent=file('sync-page-'+stage+pageNo)
  if(process.env.TK_VERIFY_INDEX==='1'&&fs.existsSync(recent)&&Date.now()-fs.statSync(recent).mtimeMs<900000){
   const prior=read(recent)
   resumeRows(groups,prior).forEach((text,i)=>{
    if(text){details.set(names[i],text);reused.add(names[i])}
   })
  }
  for(let i=0;i<v.rows.length;i++){
   const c=v.rows[i],d=v.rows[i+1]
    if(c.length===9&&d?.length===1&&d[0].includes('商品')&&d[0].includes('佣金')&&!d[0].includes('加载样品申请信息失败')){
     const n=c[2].split('\n')[1];details.set(n,d[0]);reused.delete(n)
    }
  }
  if(process.env.TK_INCREMENTAL_PENDING==='1'||process.env.TK_REUSE_PENDING==='1'||process.env.TK_VERIFY_INDEX==='1'){
   const prev=read(process.env.TK_PENDING_CACHE||file('pending-verified')).stages[stage]
   for(const row of groups){
    const name=row[2].split('\n')[1],i=prev.findIndex(x=>x.length===9&&x[2].split('\n')[1]===name&&x.at(-1)===row.at(-1))
    if(i>=0&&!details.has(name)&&prev[i+1]?.length===1&&(process.env.TK_VERIFY_INDEX!=='1'||(prev[i][2]===row[2]&&require('node:util').isDeepStrictEqual(prev[i].slice(-2),row.slice(-2))))){details.set(name,prev[i+1][0]);reused.add(name)}
   }
  }
  if(details.size===groups.length)return groups.flatMap((r,j)=>[r,[details.get(names[j])]])
 }
 if(stage==='待审核'&&process.env.TK_DETAIL_SINCE){
  const cache=file('sync-page-'+stage+pageNo)
  if(fs.existsSync(cache)&&fs.statSync(cache).mtimeMs>=Date.parse(process.env.TK_DETAIL_SINCE)){
   const prev=read(cache)
   if(prev.length===groups.length*2&&groups.every((x,i)=>x[index]===prev[2*i][index]&&x.at(-1)===prev[2*i].at(-1)&&prev[i*2+1].length===1))return groups.flatMap((x,i)=>[x,prev[2*i+1]])
  }
 }
 if(stage==='待审核'&&!process.env.TK_RESUME_BATCH&&(process.env.TK_BATCH_DETAILS==='1'||process.env.TK_DETAIL_REFRESH==='1')&&names.length<=5){
  const pending=names.filter(n=>!details.has(n))
  const run=action=>s('('+groupPage.toString()+')('+[stage,pending,action].map(x=>JSON.stringify(x)).join(',')+')')
  run('open')
  for(let j=0;j<5;j++){
   wait(1000+j*260)
   for(const [n,t] of run('read')||[])details.set(n,t)
   if(details.size===names.length)return groups.flatMap((r,i)=>[r,[details.get(names[i])]])
  }
 }
 const cache=file('sync-page-'+stage+pageNo)
 if(process.env.TK_SAMPLE_RESUME==='1'&&fs.existsSync(cache)&&Date.now()-fs.statSync(cache).mtimeMs<900000){
 const prev=read(cache)
 if(stage==='待审核'&&resumePage(groups,prev))return groups.flatMap((x,i)=>[x,prev[2*i+1]])
 }
 if(names.length&&stage!=='待审核'){
 const run=action=>s('('+groupPage.toString()+')('+[stage,names,action].map(x=>JSON.stringify(x)).join(',')+')')
 run('open')
 for(let j=0;j<4;j++){
 wait(1300)
 for(const [n,text] of run('read')||[])details.set(n,text)
 if(details.size===names.length)return groups.flatMap((r,j)=>[r,[details.get(names[j])]])
 }
 }
 const batch=process.env.TK_RESUME_BATCH
 const saved=file((batch?'partial-':'checkpoint-')+stage+pageNo)
 const resume=stage==='待审核'
 if(resume&&fs.existsSync(saved)){
 const prior=read(saved)
 if(canResume(prior,batch))for(const [name,row,detail] of prior.pairs){
 const cur=groups[names.indexOf(name)]
 if(cur&&resumePage([cur],[row,[detail]])&&!details.has(name)){details.set(name,detail);reused.add(name)}
 }
 }
 const missing=names.filter(n=>!details.has(n)),chunk=resume&&batch?2:5
 for(let offset=0;offset<missing.length;offset+=chunk){
 yieldToPatrol()
 require('./panel-control.cjs').step()
 const ids=missing.slice(offset,offset+chunk);if(!ids.length)continue
 const cmd=action=>s('('+groupPage.toString()+')('+[stage,ids,action].map(x=>JSON.stringify(x)).join(',')+')')
 require('./panel-control.cjs').step(stage+' · 第'+pageNo+'页 · 已核 '+details.size+'/'+names.length,stage==='待审核'?0:1,5)
 console.log(stage,'第'+pageNo+'页',offset+'/'+names.length)
 try{
 for(let k=0;k<6;k++){
 if(k%3===0)cmd('open')
 wait(900+k*300)
 const rows=cmd('read')||[]
 for(const [n,text] of rows)details.set(n,text)
 if(resume&&rows.length)atomic(saved,{batch:batch||'auto',at:new Date(),pairs:[...details].map(([name,detail])=>[name,groups[names.indexOf(name)],detail])})
 if(ids.every(n=>details.has(n)))break
 }
 check(ids.every(n=>details.has(n)),'样品详情不完整')
 }finally{
  // Collapsing rows is cosmetic. Never repeat a read or hide its error because cleanup timed out.
  try{cmd('close')}catch(e){if(!resume||(!batch&&e.message!=='sample-session-timeout'))throw e}
 }
 }
 return groups.flatMap((r,j)=>[r,[details.get(names[j])]])
}
function preferFifty(get,select,pause=wait){
 let changed=false
 for(let i=0;i<15;i++){
  const v=get()
  if(!v.busy){
   if(v.size===50||(!v.size&&!v.next&&!changed))return
   if(v.size&&!changed){select(50);changed=true}
  }
  pause(350)
 }
 throw Error('未确认每页50条，保留上次完整明细')
}
function inspectIndex(pages,expected){
 const checkPages=new Set(),seen=new Map()
 let total=0
 for(const [i,{groups,size}] of pages.entries()){
  if(size&&i<pages.length-1&&groups.length<size)checkPages.add(i+1)
  for(const g of groups){
   total+=g.items.length
   for(const key of ['n:'+g.n,...g.items.map(x=>'id:'+x.id)]){
    if(seen.has(key)){checkPages.add(seen.get(key));checkPages.add(i+1)}
    seen.set(key,i+1)
   }
  }
 }
 if(total!==expected)checkPages.add(pages.length)
 return [...checkPages].sort((a,b)=>a-b)
}
function currentPending(d,counts,now=Date.now()){
 const age=now-Date.parse(d?.at),tab=counts.find(x=>/^待审核\n\d+$/.test(x))
 if(!tab||!d?.counts?.includes(tab)||!(age>=0&&age<900000)||!Array.isArray(d.pendingRecords)||d.stages?.待审核?.length!==2*d.pendingRecords.length)return false
 try{require('./pending-list.cjs').verify(d.pendingRecords,Number(tab.split('\n')[1]));return true}catch{return false}
}
function sync(){
 yieldToPatrol()
 const {sample:execute}=page()
 const s=src=>{for(let i=0;;i++){try{return execute(src)}catch(e){if(i>=2||src.includes('item-next')||src.includes('.click()')&&e.message==='sample-session-timeout')throw e;wait(1800)}}}
 const pending=require('./pending-list.cjs')
 const get=(index=false)=>s('('+snapshot.toString()+')('+(index===true?pending.capture.toString():'')+')')
 let v=get()
 for(let attempt=0;attempt<15&&(!v.tabs.includes('免费样品')||v.busy||!v.counts.length);attempt++){wait(900);v=get()}
 check(v.tabs.includes('免费样品')&&v.counts.length,'免费样品页未加载完成，请检查店铺页面')
 check(!v.query,'请清空样品筛选')
 atomic(file('live-counts'),{at:new Date(),counts:v.counts})
 let data={at:new Date(),counts:v.counts,stages:{},warning:v.head.match(/.{0,8}订单生成失败/)?.[0]}
 for(const stage of ['待审核','待发货','已发货','处理中','已完成']){
  yieldToPatrol()
  if(stage==='待审核'&&process.env.TK_FULFILLMENT_ONLY==='1'){
   const recent=read(file('pending-verified'))
   check(currentPending(recent,v.counts),'待审核索引已变化，请重新核查')
   data.pendingAt=recent.at;data.pendingRecords=recent.pendingRecords;data.stages[stage]=recent.stages[stage]
   continue
  }
  if(data.counts.some(x=>x===stage+'\n0')){data.stages[stage]=[];continue}
  if(!get().tabs.some(x=>x.startsWith(stage)))s('Array.from(document.querySelectorAll(".pulse-tabs-pane-title")).find(x=>x.offsetWidth&&x.innerText.trim().split("\\n")[0]==='+JSON.stringify(stage)+').click();true');wait(2000)
 const choose=(pattern,label)=>{
 const open=s('(()=>{const el=[...document.querySelectorAll("[role=combobox]")].find(x=>x.offsetWidth&&new RegExp('+JSON.stringify(pattern)+').test(x.innerText.trim()));if(!el||el.innerText.trim()==='+JSON.stringify(label)+')return false;if(el.getAttribute("aria-expanded")!=="true")el.click();return true})()')
 if(open){wait(550);check(s('(()=>{const opt=[...document.querySelectorAll("[role=option]")].find(x=>x.offsetWidth&&x.innerText.trim()==='+JSON.stringify(label)+');if(!opt)return false;opt.click();return true})()'),'排序选项缺失');wait(1800)}
 }
 if(stage==='待审核')choose('^(相关性|GMV|每个视频的平均播放量|履约率|申请日期)$','申请日期')
 preferFifty(get,size=>choose('^[0-9]+/页$',size+'/页'))
 if(+get().page!==1){s('Array.from(document.querySelectorAll(".core-pagination-item")).find(x=>x.offsetWidth&&x.innerText==="1")?.click();true');wait(3000)}
  let out=[],reused=new Set(),records=[],indexed
  const pages=[]
  for(let i=1;i<50;i++){
   yieldToPatrol()
   require('./panel-control.cjs').step(stage+' · 第 '+i+' 页',['待审核','待发货','已发货','处理中','已完成'].indexOf(stage),5)
   for(let j=0;j<32;j++){v=get(stage==='待审核');if(!v.busy&&v.tabs.some(x=>x.startsWith(stage))&&+v.page===i&&(v.rows.length||!v.counts.find(x=>x.startsWith(stage))?.match(/[1-9]/)))break;wait(900)}
   check(!v.query&&!v.busy&&v.tabs.some(x=>x.startsWith(stage))&&+v.page===i&&v.rows.length,'stage '+stage+' page '+i+' active '+v.page+' busy '+v.busy+' rows '+v.rows.length)
   console.log(stage,'第'+i+'页 · 核对中',v.size||'单页',v.rows.filter(x=>x.length>4).length)
   if(['待审核','待发货'].includes(stage)){
    atomic(file('read-'+stage+i),v.rows)
    if(stage==='待审核'&&i===1)indexed=Array.isArray(v.groups)&&v.groups.length>0
    if(indexed){
     const groups=v.rows.filter(row=>row.length>4)
     check(groups.length===v.groups?.length,'样品列表行数变化')
     const pageRecords=groups.map((row,k)=>pending.decode(row,v.groups[k]))
     pages.push({groups:pageRecords,size:v.size,rows:groups})
     records.push(...pageRecords)
     v.rows=groups.flatMap((row,k)=>[row,[pending.legacy(pageRecords[k].items)]])
    }else v.rows=grouped(s,v,stage,i,reused)
   }
   console.log(stage,i,v.rows.length,v.next);atomic(file('sync-page-'+stage+i),v.rows)
   out.push(...v.rows);if(!v.next)break
   const next='(()=>{if(+Array.from(document.querySelectorAll(".core-pagination-item-active")).find(x=>x.offsetWidth)?.innerText!=='+i+')return false;const t=Array.from(document.querySelectorAll(".core-pagination-item-next:not(.core-pagination-item-disabled)")).find(x=>x.offsetWidth);if(!t)return false;t.click();return true})()'
   try{s(next)}catch(e){if(e.message==='sample-session-timeout')throw e;if(+get().page===i)s(next)}
   wait(2100)
  }
  if(stage==='待审核'){
    if(indexed){
     const count=Number(data.counts.find(x=>x.startsWith(stage+'\n')).split('\n')[1])
     const retry=inspectIndex(pages,count)
     // Replace a whole suspect page, never splice individual applicants across snapshots.
     for(const number of retry.slice(0,3)){
      yieldToPatrol()
      require('./panel-control.cjs').step('复核申请 · 第 '+number+' 页',0,5)
      const current=get()
      check(!current.busy&&!current.query&&current.tabs.includes(stage+'\n'+count),'申请分页有变化，页签已变化')
      if(+current.page!==number){
       const jumped=s('(()=>{const x=Array.from(document.querySelectorAll(".core-pagination-item")).find(x=>x.offsetWidth&&x.innerText.trim()==="'+number+'");if(!x)return false;x.click();return true})()')
       if(!jumped)continue
      }
      wait(1800)
      const again=get(true),rows=again.rows.filter(x=>x.length>4)
      if(+again.page!==number||again.busy||again.query||!again.tabs.includes(stage+'\n'+count)||!rows.length||rows.length!==again.groups?.length||again.next!==(number<pages.length))continue
      const groups=rows.map((r,k)=>pending.decode(r,again.groups[k]))
      pages[number-1]={groups,rows,size:again.size}
      console.log(stage,'复核第'+number+'页',groups.length)
     }
     if(retry.length){
      records=pages.flatMap(x=>x.groups)
      out=pages.flatMap(x=>x.rows.flatMap((r,i)=>[r,[pending.legacy(x.groups[i].items)]]))
     }
    }
    let byName=new Map()
    function merge(arr,allow){
     for(let i=0;i<arr.length;i+=2){
      const c=arr[i],d=arr[i+1]
      check(c?.length===9&&d?.length===1&&!d[0].includes('加载样品申请信息失败'),'样品详情不完整')
      const name=c[2].split('\n')[1];if(!byName.has(name)||allow)byName.set(name,[c,d])
     }
    }
    merge(out,true)
    const expected=Number(data.counts.find(x=>x.startsWith(stage)).split('\n')[1])
    const total=()=>[...byName.values()].reduce((a,x)=>a+Number(x[0].at(-1).match(/([0-9]+)\s*条申请/)?.[1]||parseInt(x[0].at(-1))),0)
    if(!indexed&&total()<expected){
     s('Array.from(document.querySelectorAll(".core-pagination-item")).find(x=>x.offsetWidth&&x.innerText==="1")?.click();true');wait(2800)
     const missing=get().rows.filter(x=>x.length===9&&!byName.has(x[2].split('\n')[1])).map(x=>x[2].split('\n')[1])
     for(const n of missing){
      check(/^[a-zA-Z0-9._]+$/.test(n),'name')
      s('Array.from(document.querySelectorAll("tr")).find(x=>x.cells[2]?.innerText.split(String.fromCharCode(10))[1]==='+JSON.stringify(n)+')?.querySelector("[aria-expanded=false]")?.click();true');wait(900)
     }
     wait(1800)
     const r=get().rows
     r.forEach((x,i)=>{if(x.length===9&&missing.includes(x[2].split('\n')[1]))merge([x,r[i+1]],false)})
    }
    const final=get()
    check(!final.query&&!final.busy&&final.tabs.some(x=>x.startsWith(stage)),'申请分页有变化，保留上次完整数据')
    if(!final.counts.includes(stage+'\n'+expected)||total()!==expected)
     throw Object.assign(Error('申请分页有变化，页签 '+expected+' 份，逐页 '+total()+' 份，保留上次完整数据'),{countDrift:true})
    if(indexed){
     pending.verify(records,expected)
     data.pendingRecords=records
    }
    out=[...byName.values()].flat()
   }
   if(stage==='待审核'){
    data.reused=[...reused]
    const ready={reused:[...reused],stages:{[stage]:out},at:new Date(),counts:data.counts,pendingRecords:data.pendingRecords}
    const parse=require('./panel-data.cjs').samples
    const baseline=fs.existsSync(file('pending-verified'))?read(file('pending-verified')):fs.existsSync(file('samples'))?read(file('samples')):null
    if(baseline?.stages?.待审核){
      ready.previousAt=baseline.at
      ready.previousNames=[...new Set(parse(baseline).filter(s=>s.stage==='待审核').map(s=>s.n))]
    }
    const rows=parse(ready)
    check(rows.length===Number(data.counts.find(x=>x.startsWith(stage)).split('\n')[1])&&rows.every(x=>x.title),'审核明细不完整')
    if(indexed){
     const ordered=records.flatMap(g=>g.items)
     check(rows.every((r,i)=>r.application===ordered[i]?.id),'样品明细ID对应失败')
    }
    require('./panel-control.cjs').step()
    if(baseline)atomic(file('previous-pending'),baseline)
    atomic(file('pending-verified'),ready)
    if(indexed)atomic(file('live-counts'),pending.withIndex(read(file('live-counts')),ready))
   }
   if(stage==='待审核'&&(process.env.TK_INCREMENTAL_PENDING==='1'||process.env.TK_DETAIL_REFRESH==='1'))return;data.stages[stage]=out;console.log(stage,out.length);atomic(file('progress'),data)
 }
 for(const [stage,rows] of Object.entries(data.stages)){
 const expected=data.counts.find(x=>x.startsWith(stage))?.split('\n')[1]
 if(expected!=null)check(rows.filter(x=>x.length>1).reduce((sum,x)=>sum+(['待审核','待发货'].includes(stage)?Number(x.at(-1).match(/([0-9]+)\s*条申请/)?.[1]||parseInt(x.at(-1))):1),0)===Number(expected),'数量不符 '+stage)
 }
 const parsed=require('./panel-data.cjs').samples(data)
 check(parsed.every(x=>x.title)&&parsed.length===Object.entries(data.stages).reduce((n,[stage,a])=>n+a.filter(x=>x.length>1).reduce((t,x)=>t+(['待审核','待发货'].includes(stage)?Number(x.at(-1).match(/([0-9]+)\s*条申请/)?.[1]||parseInt(x.at(-1))):1),0),0),'样品资料未完整解析')
 if(data.pendingAt){
  const latest=read(file('pending-verified'))
  check(latest.at===data.pendingAt&&currentPending(latest,get().counts),'待审核索引已变化，请重新核查')
 }
 data.at=new Date()
 require('./panel-control.cjs').step('核对样品',5,5);if(fs.existsSync(file('samples')))atomic(file('previousSamples'),read(file('samples')))
 atomic(file('samples'),data)
 if(data.pendingRecords)atomic(file('live-counts'),pending.withIndex(read(file('live-counts')),{...data,at:data.pendingAt||data.at}))
}
function reopenSamples(){
 const tabs=cli('page','list','--store-id',cfg.store).pages.filter(p=>{
  try{const u=new URL(p.url);return u.origin==='https://seller-br.tiktok.com'&&u.pathname==='/affiliate/sample/sample-request'&&u.searchParams.get('shop_id')===cfg.shop}catch{return false}
 })
 check(tabs.length&&!process.env.TK_SAMPLE_TARGET,'样品页需要核实')
 const current=cli('page','list','--store-id',cfg.store).pages
 const idle='!document.querySelector("input:focus,textarea:focus,[contenteditable=true]:focus")&&!Array.from(document.querySelectorAll("textarea,[contenteditable=true]")).some(x=>(x.value||x.innerText||"").trim())'
 const source=require('./shop-page.cjs').responsive(current.filter(p=>!p.url.includes('sample-request')),cfg.shop,
  p=>cli('page','exec','--store-id',cfg.store,'--target-id',p.targetId,'--request-timeout','5s','--base64',Buffer.from('!!document.body').toString('base64')).result)
  ||require('./shop-page.cjs').idleLauncher(current,cfg.shop,require('./reliability.cjs').owns(path.join(engine,'running')),
    p=>cli('page','exec','--store-id',cfg.store,'--target-id',p.targetId,'--request-timeout','5s','--base64',Buffer.from(idle).toString('base64')).result)
  ||require('./shop-page.cjs').sampleLauncher(current,cfg.shop,require('./reliability.cjs').owns(path.join(engine,'running')),
    p=>cli('page','exec','--store-id',cfg.store,'--target-id',p.targetId,'--request-timeout','5s','--base64',Buffer.from(idle+'&&!document.querySelector("[role=dialog],.core-modal-wrapper")').toString('base64')).result)
 check(source,'未找到可用的同店页面')
 const url=new URL('https://seller-br.tiktok.com/affiliate/sample/sample-request')
 url.searchParams.set('shop_id',cfg.shop);url.searchParams.set('shop_region','BR')
 const safe='location.origin==="https://seller-br.tiktok.com"&&location.pathname==='+JSON.stringify(new URL(source.url).pathname)+'&&new URL(location.href).searchParams.get("shop_id")==='+JSON.stringify(cfg.shop)+'&&'+idle+'&&!document.querySelector("[role=dialog],.core-modal-wrapper")'
 check(cli('page','exec','--store-id',cfg.store,'--target-id',source.targetId,'--base64',Buffer.from('(()=>{if(!('+safe+'))return false;window.open('+JSON.stringify(url.href)+',"_blank","noopener,noreferrer");return true})()').toString('base64')).result,'同店页面正在操作')
 wait(2300)
 const next=cli('page','list','--store-id',cfg.store).pages.filter(p=>{const u=new URL(p.url);return u.origin===url.origin&&u.pathname===url.pathname&&u.searchParams.get('shop_id')===cfg.shop&&!current.some(x=>x.targetId===p.targetId)})
 check(next.length===1,'新样品页未确认')
 for(let i=0;i<12;i++){
  wait(1100)
  if(cli('page','exec','--store-id',cfg.store,'--target-id',next[0].targetId,'--base64',Buffer.from('document.body.innerText.includes("免费样品")').toString('base64')).result){atomic(file('tab'),next[0].targetId);return next[0]}
 }
 throw Error('样品页未就绪')
}
function retryIndex(run){
 if(run!==sync||!fs.existsSync(file('pending-verified')))return run()
 const prior=process.env.TK_VERIFY_INDEX
 try{process.env.TK_VERIFY_INDEX='1';return run()}
 finally{if(prior===undefined)delete process.env.TK_VERIFY_INDEX;else process.env.TK_VERIFY_INDEX=prior}
}
function stableSync(run=sync,reopen=reopenSamples){
 try{return run()}catch(e){
  if(e.message==='sample-session-timeout'){
   console.log('样品页连接超时，重新打开同店样品页')
   if(process.env.TK_RESUME_BATCH&&process.env.TK_SAMPLE_TARGET)throw e
   reopen()
   return retryIndex(run)
  }
  if(!e.message.startsWith('申请分页有变化'))throw e
  if(e.countDrift&&!process.env.TK_SAMPLE_TARGET&&!process.env.TK_RESUME_BATCH)reopen()
  console.log('待审核 分页变化，重新核对一次')
  return retryIndex(run)
 }
}
module.exports={snapshot,page,file,sync,preferFifty,stableSync,reopenSamples,groupPage,grouped,nearPatrol,resumePage,resumeRows,canResume,inspectIndex,currentPending}
if(require.main===module){
 const lock=path.join(engine,'running'),guard=require('./reliability.cjs')
 yieldToPatrol()
 guard.acquire(lock)
 try{
  atomic(file('sample-worker'),{pid:process.pid,at:new Date()})
  if(fs.existsSync(file('pending-verified'))&&process.env.TK_VERIFY_INDEX==null)process.env.TK_VERIFY_INDEX='1'
  stableSync()}catch(e){atomic(file('sync-error'),{at:new Date(),message:e.message,line:e.stack.split('\n').find(x=>x.includes('at sync '))});throw e}finally{try{if(read(file('sample-worker')).pid===process.pid)atomic(file('sample-worker'),{pid:null,endedAt:new Date()})}finally{guard.release(lock)}}}
