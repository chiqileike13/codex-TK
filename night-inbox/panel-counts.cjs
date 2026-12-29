'use strict'
const {page,file}=require('./panel-sync.cjs')
const {atomic,read,check}=require('./inbox.cjs')
const fs=require('fs')
function peek(){
 const v=page().sample(`(()=>({counts:[...document.querySelectorAll('.pulse-tabs-pane-title')].filter(x=>x.offsetWidth).map(x=>x.innerText.trim()),free:[...document.querySelectorAll('.core-tabs-header-title-active')].some(x=>x.innerText.trim()==='免费样品'),filtered:[...document.querySelectorAll('input[placeholder^="搜索"]')].some(x=>x.value)||!!document.querySelector('input[type=checkbox]:checked'),busy:!!document.querySelector('.core-spin-loading')}))()`)
 check(v.free&&!v.busy&&!v.filtered&&v.counts.some(x=>/^待审核\s*\d+$/.test(x)),'样品页不可用或正在筛选')
 const snapshots=['pending-verified','samples'].map(file).filter(f=>fs.existsSync(f)).map(f=>read(f)).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
 const indexed=require('./pending-list.cjs').withIndex({at:new Date(),counts:v.counts},snapshots[0])
 atomic(file('live-counts'),require('./panel-claims.cjs').enrich(indexed))
 return v
}
function changed(v,old){
 return ['待审核','待发货','已发货','处理中'].some(k=>v.counts.find(x=>x.startsWith(k))!==old.counts?.find(x=>x.startsWith(k)))
}
if(require.main===module){
 const live=peek(),old=fs.existsSync(file('samples'))?read(file('samples')):{}
 console.log(changed(live,old)?'refresh':'current')
}
module.exports={peek,changed}
