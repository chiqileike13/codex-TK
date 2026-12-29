'use strict'
// Probe a read-only page first. An open-window command is never retried here.
function responsive(tabs,shop,probe){
 for(const tab of tabs){
  let u
  try{u=new URL(tab.url)}catch{continue}
  if(u.origin!=='https://seller-br.tiktok.com'||u.searchParams.get('shop_id')!==shop||
    !['/affiliate/creator','/finance/cost-reconciliation','/affiliate/sample/sample-request','/affiliate/creator/detail'].includes(u.pathname))continue
  try{if(probe(tab))return tab}catch{}
 }
}
function readReady(read,wait){
 for(let i=0;i<14;i++){
  if(i)wait(900)
  try{if(read())return true}catch(e){
   if(!(e instanceof SyntaxError)&&!['CLI exec','sample-session-timeout'].includes(e.message))throw e
  }
 }
 throw Error('orders-not-ready')
}
function sampleTarget(tabs,explicit,cached,ready,reopen){
 if(explicit){
  const exact=tabs.find(x=>x.targetId===explicit)
  if(!exact)throw Error('样品页需要核实')
  return exact
 }
 if(!tabs.length)throw Error('请打开对应的巴西店铺页面')
 const ordered=[...tabs].sort((a,b)=>Number(b.targetId===cached)-Number(a.targetId===cached))
 for(const x of ordered)if(ready(x))return x
 return reopen()
}
const sampleLauncher=(tabs,shop,locked,idle)=>idleLauncher(tabs,shop,locked,idle,'/affiliate/sample/sample-request')
function idleLauncher(tabs,shop,locked,idle,pathname='/affiliate/im'){
 if(!locked)return
 const im=tabs.filter(t=>{
  try{const u=new URL(t.url);return u.origin==='https://seller-br.tiktok.com'&&u.pathname===pathname&&u.searchParams.get('shop_id')===shop}catch{return false}
 })
 if(im.length===1&&idle(im[0]))return im[0]
}
module.exports={responsive,readReady,sampleTarget,idleLauncher,sampleLauncher}
