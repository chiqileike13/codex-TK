'use strict'
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process')
const base='https://seller-br.tiktok.com'
function same(p,shop,chat){
 try{
  const u=new URL(p.url)
  return !!p.targetId&&u.origin===base&&u.searchParams.getAll('shop_id').length===1&&u.searchParams.get('shop_id')===shop&&
   (chat?u.pathname==='/affiliate/im':u.pathname.startsWith('/affiliate/')&&u.pathname!=='/affiliate/im')
 }catch{return false}
}
function pinned(pin,shop,pages){
 if(pin?.shop!==shop||!pin.old)return
 const chats=pages.filter(p=>same(p,shop,true))
 if(chats.length!==2||!chats.some(p=>p.targetId===pin.old))return
 const other=chats.find(p=>p.targetId!==pin.old)
 if(other&&(pin.target===other.targetId||(!pin.target&&Date.now()-pin.at<120000)))return other.targetId
}
function replaceChat(io){
 const {old,shop}=io,prior=io.read(),pages=io.list().slice(),chats=pages.filter(p=>same(p,shop,true))
 if(!shop||!old||chats.length!==1||chats[0].targetId!==old)throw Error('chat-ambiguous')
 const parent=pages.find(p=>same(p,shop,false))
 if(!parent)throw Error('no-same-shop-parent')
 if(prior?.shop===shop&&Date.now()-prior.at<1800000)throw Error('chat-cooldown')
 const pin={shop,old,at:Date.now()}
 io.save(pin)
 // Never navigate or close the failed page. An unsaved operator draft can still be there.
 try{io.create(parent,base+'/affiliate/im?shop_id='+encodeURIComponent(shop)+'&shop_region=BR')}catch{}
 const list=io.until(io.list,a=>a.some(p=>same(p,shop,true)&&p.targetId!==old),'im-open-timeout')
 const next=list.filter(p=>same(p,shop,true)&&p.targetId!==old)
 if(next.length!==1||pages.some(p=>p.targetId===next[0].targetId))throw Error('chat-ambiguous')
 io.save({...pin,target:next[0].targetId})
 return next[0]
}
function restartPlan(old,state,day,key,now){
 const elapsed=now-Date.parse(old.start)
 if(!Number.isFinite(elapsed)||elapsed<0||elapsed>480000||old.day!==day||old.key!==key||old.ok||old.end||old.recovery||!Array.isArray(old.events))return null
 const carry=[]
 for(const e of old.events){
  if(!e.attempt&&!e.reply&&!['pending','uncertain','sent'].includes(e.status))continue
  const v=state[e.id]
  if(!v||!e.name||!e.intent?.id||v.intent?.id!==e.intent.id||v.handle!==e.name||!e.reply||e.reply!==v.reply)return null
  if(e.status==='sent'&&v.status==='sent'&&e.receipt&&e.afterSend)carry.push({...e,verified:true})
  else if(['pending','uncertain'].includes(v.status))carry.push({...e,status:v.status})
  else return null
 }
 if(new Set(carry.map(e=>e.name)).size!==carry.length)return null
 return {carry}
}
function remainder(rows,plan){
 if(!plan?.carry?.length)return rows
 const skip=new Set(plan.carry.map(e=>e.name))
 return rows.filter(x=>!skip.has(x.name))
}
function nativePath(local,paths,exists=fs.existsSync){
 if(!local)return
 const root=path.win32.join(local,'OpenAI','Codex','bin')
 return paths.find(p=>path.win32.isAbsolute(p)&&/^[a-f0-9]{8,64}\\codex\.exe$/i.test(path.win32.relative(root,p))&&exists(p))
}
let cached
function codex(cfg){
 if(cached&&fs.existsSync(cached))return cached
 if(cfg.codex&&fs.existsSync(cfg.codex))return cached=cfg.codex
 const options={encoding:'utf8',windowsHide:true,timeout:10000}
 const where=path.join(process.env.SystemRoot,'System32','where.exe')
 const paths=spawnSync(where,['codex.exe'],options).stdout?.trim().split(/\r?\n/)||[]
 const exe=nativePath(process.env.LOCALAPPDATA,paths)
 if(exe)return cached=exe
 const app=spawnSync('powershell.exe',['-NoProfile','-Command','(Get-AppxPackage OpenAI.Codex).InstallLocation'],options)
 const bundled=path.join(app.stdout?.trim()||'','app','resources','codex.exe')
 if(app.status!==0||!path.isAbsolute(bundled)||!fs.existsSync(bundled))throw Error('codex-path')
 return cached=bundled
}
// This wrapper is for reads only. The caller keeps input and send outside it.
function recoverRead(br,metrics,withinBudget){
 let fresh,stopped
 return (name,read)=>{
  if(stopped)throw Error(stopped)
  if(fresh&&!fresh.has(name))throw Error('no-longer-listed')
  try{return read()}catch(e){
   if(e.message!=='session-timeout'||metrics.midRecovery||metrics.replacedStalled||metrics.imTabs!==1||!withinBudget())throw e
   try{
    const v=br.reconnect()
    if(v.draft||v.query||v.fail)throw Error('busy')
    return read()
   }catch(next){
    if(next.message!=='session-timeout'||!withinBudget())throw next
   }
   metrics.midRecovery=1
   try{
    br.replaceStalled()
    const checked=br.dual(false)
    fresh=new Set(checked.rows.map(x=>x.name))
    if(checked.gap||checked.count!==fresh.size)throw Error('list-incomplete')
    metrics.midRemaining=fresh.size
   }catch(err){stopped=err.message;throw err}
   if(!fresh.has(name))throw Error('no-longer-listed')
   if(!withinBudget())throw Error('time-budget')
   return read()
  }
 }
}
// A virtualized campaign sometimes renders the shop name first. Never treat
// that placeholder as the real card. Re-read and leave final equality to the
// same message, thread, signature and receipt checks as every other send.
function settleCard(br,initial,reference,canWait,delay){
 const card=reference.at(-4)
 if(!card?.image||card.side!=='out'||!/\nID:\s*\d{15,23}\n\d+个商品/.test(card.body))return initial
 const waiting=v=>{
  const stub=v.msgs?.at(-4)
  return stub?.side==='out'&&!stub.image&&stub.body===card.body.split('\n')[0]&&
   v.msgs.slice(-3).every((x,j)=>x.body===reference.at(j-3).body&&x.side===reference.at(j-3).side)&&canWait(v)
 }
 let v=initial
 if(!waiting(v))return v
 br.threadRead('(()=>{const s=document.querySelector(".chatd-scrollView");if(s){s.scrollTop=0;s.dispatchEvent(new Event("scroll"))}return true})()')
 for(const pause of [300,650,1100,1600]){
  delay(pause);v=br.get()
  if(!waiting(v))break
 }
 return v
}
module.exports={recoverRead,settleCard,pinned,replaceChat,restartPlan,remainder,nativePath,codex}
