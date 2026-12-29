'use strict'
// Only free-sample list searches on the existing shop tab. Never transitions an application.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const handle=/^[a-z0-9_.]{1,64}$/
function resolve(n,x){
 if(!handle.test(n)||!x||x.n!==n||x.q!==n||x.tab!=='全部'||x.loaded!==true||x.busy!==false||
    x.filtered!==false||x.error!==false||!Array.isArray(x.candidates))return
 const base={n,tab:'全部',at:new Date().toISOString(),loaded:true,candidates:x.candidates.length}
 if(!x.candidates.length&&x.empty===true)return {...base,hit:false,empty:true}
 if(x.empty||x.candidates.filter(z=>z===n).length!==1||!x.details)return
 const labels=x.details.split('\n').map(s=>s.trim()).filter(s=>/^(已取消|已过期|已拒绝|待审核|待发货|已发货|处理中|已完成)$/.test(s))
 if(!labels.length)return
 const titles=x.details.split('\n').map(t=>t.trim()).filter(t=>/^(?:Kit|Capa|Smart|Escada|Case|Protetor)\b/i.test(t))
 const title=labels.length===1&&titles.length===1?titles[0]:undefined
 const row={...base,hit:true,empty:false,stage:labels.length===1?labels[0]:'多份记录待核',title}
 if(title&&row.stage==='待审核'&&x.group?.n===n&&base.candidates===1){
  try{
   // Same ID, product, status and group verification as the pending-list reader.
   const sample=require('./pending-list.cjs').verifyGroup(x.group,1).items[0]
   if(sample.title===title){
    Object.assign(row,{application:sample.id,pid:sample.pid,skuId:sample.skuId})
    // Use the same millisecond field as the full pending list. Never parse a rounded day label.
    const ms=sample.remaining,end=Date.parse(row.at)+Number(ms)
    if(['string','number'].includes(typeof ms)&&/^\d+$/.test(String(ms))&&Number.isSafeInteger(end))row.expiresAt=end
   }
  }catch{ /* A title alone cannot prove an application identifier. */ }
 }
 return row
}
function pending(scope,active,done){
 const allowed=new Set(scope.groups.filter(x=>x.group==='未匹配申请').map(x=>x.n))
 assert(new Set(scope.gaps).size===scope.gaps.length&&scope.gaps.every(n=>handle.test(n)&&allowed.has(n)),'invalid lookup scope')
 return scope.gaps.filter(n=>{
  const x=Object.hasOwn(done,n)?done[n]:null
  const valid=x&&x.n===n&&x.tab==='全部'&&Number.isFinite(Date.parse(x.at))&&
   ((x.hit===false&&x.loaded&&x.empty&&x.candidates===0)||(x.hit===true&&!!x.stage))
  return !active.has(n)&&!valid
 })
}
function filtered(fields,tags){
 return !!tags||fields.some(({value,placeholder,select})=>{
  const s=value.trim()
  if(!s)return false
  if(!select)return true
  if(placeholder==='申请渠道')return s!=='全部'
  return !!placeholder||!(s==='达人昵称'||/^\d{1,3}\s*\/\s*页$/.test(s))
 })
}
function lookupPage(shop,mode,n,old,hasFilters,capture){
 const all=s=>Array.from(document.querySelectorAll(s)),active=()=>all('.core-tabs-header-title-active').map(el=>el.innerText.split('\n')[0])
 const input=document.querySelector('input[placeholder="搜索达人昵称"]')
 if(location.origin!=='https://seller-br.tiktok.com'||location.pathname!=='/affiliate/sample/sample-request'||
  new URL(location.href).searchParams.get('shop_id')!==shop||!input||!active().includes('免费样品')||
  document.querySelector('[role=dialog],.core-modal-wrapper,input:focus,textarea:focus'))return
 const busy=()=>!!document.querySelector('.core-spin-loading,.core-spin-icon,.core-table-loading,[aria-busy=true]')
 const fields=all('input:not([type=checkbox]):not([type=radio])').filter(i=>i!==input)
 const filtered=hasFilters(fields.map(i=>({value:i.value,placeholder:i.placeholder,select:i.matches('.core-select-view-input')})),
  !!document.querySelector('.core-select-view-value:not(.core-select-view-placeholder) .core-tag,.core-input-tag-inner .core-tag'))
 if(mode==='check')return {q:input.value,tab:active().at(-1),busy:busy(),filtered}
 if(mode==='tab'){
  if(input.value||busy()||filtered||!['全部','待审核','已取消','处理中','待发货','已发货','已完成'].includes(n))return false
  const tab=all('.core-tabs-header-title').filter(e=>e.innerText.split('\n')[0]===n)
  if(tab.length!==1)return false
  tab[0].click();return true
 }
 if(!active().includes('全部')||filtered)return
 if(mode==='query'){
  if(input.value!==old||busy()||!(/^[a-z0-9_.]{0,64}$/.test(n)))return false
  window.__brSampleRead?.observer?.disconnect()
  const mark=window.__brSampleRead={n,loaded:false}
  mark.observer=new MutationObserver(()=>{
   if(input.value!==n)return
   if(busy())mark.seen=true
   else if(mark.seen){mark.loaded=true;mark.observer.disconnect()}
  })
  mark.observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','aria-busy']})
  setTimeout(()=>mark.observer.disconnect(),26000)
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,n)
  input.dispatchEvent(new Event('input',{bubbles:true}))
  for(const type of ['keydown','keyup'])input.dispatchEvent(new KeyboardEvent(type,{bubbles:true,key:'Enter',code:'Enter',keyCode:13,which:13}))
  return input.value===n
 }
 if(input.value!==n||busy()||window.__brSampleRead?.n!==n)return
 const rows=all('tbody tr').filter(tr=>tr.cells.length===8)
 const exact=rows.filter(tr=>tr.cells[1].innerText.split('\n').includes(n))
 const result={n,tab:'全部',q:input.value,candidates:rows.map(tr=>exact.includes(tr)?n:null),filtered,busy:false,
  loaded:window.__brSampleRead.loaded,empty:/列表为空/.test(document.querySelector('.core-table')?.innerText||''),
  error:/网络错误|加载失败|操作频繁|请稍后|繁忙/.test(document.body.innerText)}
 if(result.loaded&&!result.error&&exact.length===1){
  const r=exact[0],expander=r.querySelector('[role=button][aria-expanded=false]')
  if(expander){expander.click();return result}
  if(r.nextElementSibling?.cells.length===1){
   result.details=r.nextElementSibling.innerText
   if(result.details.includes('待审核')&&capture)try{
    const hits=capture()?.filter(g=>g.n===n)
    if(hits?.length===1)result.group=hits[0]
   }catch{}
  }
 }
 return result
}
function settle(read,wait,tab,q){
 for(let i=0;i<12;i++){
  const v=read()
  if(v&&!v.busy&&v.tab===tab){
   assert(!v.filtered&&v.q===q,'operator changed sample filters')
   return v
  }
  wait(750)
 }
 throw Error('sample tab still loading')
}
function run(scopeFile,outFile){
 const c=require('./inbox.cjs'),sync=require('./panel-sync.cjs'),P=require('./panel-data.cjs'),R=require('./reliability.cjs')
 assert(/^cohort-[\w-]+-scope\.json$/.test(scopeFile)&&/^cohort-[\w-]+-sample-lookup\.json$/.test(outFile),'use a scoped output file')
 const f=x=>path.join(c.engine,x),lock=f('running'),scope=c.read(f(scopeFile))
 assert(outFile===scopeFile.replace(/-scope\.json$/,'-sample-lookup.json'),'scope/output mismatch')
 const done=fs.existsSync(f(outFile))?c.read(f(outFile)):{}
 assert(Array.isArray(scope.gaps)&&Array.isArray(scope.groups))
 const active=new Set(scope.gaps.length?P.build({names:scope.gaps}).people.filter(p=>p.samples.length).map(p=>p.n):[])
 const queue=pending(scope,active,done)
 if(!queue.length)return {checked:0,remaining:0,cached:Object.keys(done).length}
 R.acquire(lock)
 let checked=0
 try{
  assert(!sync.nearPatrol(),'patrol approaching')
  lookupOwned(queue,()=>sync.nearPatrol(),row=>{done[row.n]=row;c.atomic(f(outFile),done);checked++})
 }finally{R.release(lock)}
 return {checked,remaining:queue.length-checked,cached:Object.keys(done).length}
}
// Foreground patrols already own the main lock. Operate on this shop's sample tab only.
function lookupOwned(queue,stop,onRow){
 const c=require('./inbox.cjs'),sync=require('./panel-sync.cjs'),R=require('./reliability.cjs'),lock=path.join(c.engine,'running')
 assert(R.owns(lock),'missing patrol lock')
 if(!queue.length||stop())return
 const shop=c.read(path.join(c.engine,'local.json')).shop,surface=sync.page()
 const call=(mode,n='',old='')=>{
  assert(R.owns(lock),'lost lock')
  return surface.sample('('+lookupPage.toString()+')(...'+JSON.stringify([shop,mode,n,old])+','+filtered.toString()+','+(mode==='read'?require('./pending-list.cjs').capture.toString():'null')+')')
 }
 search(queue,call,c.wait,stop,onRow)
}
function search(queue,call,wait,stop,onRow){
 assert(new Set(queue).size===queue.length&&queue.every(n=>handle.test(n)),'invalid names')
 if(!queue.length||stop())return
 let tab,owned=''
 try{
  const start=call('check')
  assert(start&&!start.busy&&!start.q&&!start.filtered,'filter or operator active')
  tab=start.tab
  if(tab!=='全部'){assert(call('tab','全部'));wait(1300);settle(()=>call('check'),wait,'全部','')}
  for(const n of queue){
   if(stop())break
   const pre=call('check')
   assert(pre?.tab==='全部'&&pre.q===owned&&!pre.busy&&!pre.filtered,'sample page changed')
   const old=owned;owned=n
   try{assert(call('query',n,old),'search not ready')}catch(e){
    const s=call('check')
    if(s?.q!==n){owned=old;throw e}
   }
   wait(2200)
   let row
   for(let j=0;j<10&&!row;j++){
    if(j)wait(1200)
    try{row=resolve(n,call('read',n))}catch(e){if(e.message!=='sample-session-timeout')throw e}
   }
   assert(row,'search result unverified, resume at the first missing account')
   onRow(row)
  }
 }finally{
  if(tab){
   const s=settle(()=>call('check'),wait,'全部',owned)
   if(owned&&s.q===owned){assert(call('query','',owned));wait(1800);settle(()=>call('check'),wait,'全部','')}
   if(tab!=='全部'){assert(call('tab',tab));wait(1000);settle(()=>call('check'),wait,tab,'')}
  }
 }
}
module.exports={pending,resolve,run,filtered,settle,search,lookupOwned}
if(require.main===module)console.log(run(process.argv[2],process.argv[3]))

