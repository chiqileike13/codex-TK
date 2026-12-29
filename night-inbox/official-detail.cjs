'use strict'
const {engine,atomic,read,wait}=require('./inbox.cjs'),fs=require('fs'),path=require('path'),cp=require('child_process')
const {file}=require('./panel-sync.cjs'),{extract,parse}=require('./panel-detail.cjs')
const {match,detailUrl}=require('./panel-top.cjs')
function trendLabel(label){
 const key=String(label).trim().toLowerCase()
 return new Map([['gmv','GMV'],['items sold','成交件数'],['followers','粉丝数'],['video views','视频观看次数'],['engagement rate','互动率'],['成交件数','成交件数'],['粉丝数','粉丝数'],['视频观看次数','视频观看次数'],['互动率','互动率']]).get(key)
}
async function capture(extract,label=trendLabel){
 const pause=ms=>new Promise(r=>setTimeout(r,ms))
 let base=extract(false)
 if(!base)return null
 const initialPage=base
 const snapshot=()=>document.body.innerText.split('内容相似的达人')[0].split('\n').map(t=>t.replace(/\u00a0/g,' ').trim()).filter(Boolean)
 for(let retry=0;retry<8;retry++){
 const lines=snapshot(),lo=lines.indexOf('按商品类目查看 GMV'),hi=lines.indexOf('合作指标',lo+1)
 if(lo>=0&&hi>lo&&lines.slice(lo+1,hi).some(v=>v.endsWith('%')))break
 await pause(500)
 }
 const a=snapshot(),start=a.indexOf(base.n),k=a.indexOf('GMV'),h=a.slice(start,k)
 const after=(lines,label)=>{const i=lines.indexOf(label);return i<0?null:lines[i+1]??null}
 const pairs=(lines,keys)=>Object.fromEntries(keys.map(label=>[label,after(lines,label)]))
 const between=(left,right)=>{const l=a.indexOf(left,k),r=a.indexOf(right,l+1);return l<0||r<0?[]:a.slice(l+1,r)}
 const dist=arr=>{const labels=arr.filter(s=>!s.endsWith('%')),ns=arr.filter(s=>s.endsWith('%'));return labels.length===ns.length?labels.map((x,i)=>[x,ns[i]]):[]}
 const sales=pairs(a.slice(k),['GMV','成交件数','千次曝光成交金额','客单价'])
 const cooperation=pairs(a.slice(k),['预计发布率','平均佣金率','商品','品牌合作'])
 const stats=()=>pairs(snapshot().slice(k),['视频GPM','视频数','平均视频播放量','视频平均互动率','直播 GPM','直播数','平均直播播放量','直播平均互动率'])
 const profile={name:h[2],level:h.find(v=>/^[0-6]\s*级$/.test(v)),fans:after(h,'粉丝数'),rating:after(h,'评价'),categories:h.slice(h.indexOf('类目')+1,h.indexOf('粉丝数')).join(' '),intro:h.slice(3,h.indexOf('邀请')).join('\n')}
 const channels=dist(between('每个销售渠道的 GMV','按商品类目查看 GMV')),categories=dist(between('按商品类目查看 GMV','合作指标'))
 const gender=dist(between('性别','年龄')),age=dist(between('年龄','前 5 名地区'))
 function chart(cls){
 const p=document.querySelector(cls)
 let f=p?.[Object.keys(p||{}).find(x=>x.startsWith('__reactFiber'))]
 for(let i=0;f&&i<7;i++,f=f.return){
 const props=f.memoizedProps
 if(props?.data?.lines?.[0]?.points)return props.data.lines[0].points; if(Array.isArray(props?.data))return props.data
 }
 return []
 }
 const regions=chart('.ecom-data-horizontal-barchart__chart').map(o=>[o.key,o.value+'%'])
 const options=()=>Array.from(document.querySelectorAll('span')).filter(e=>e.parentElement.className?.includes?.('SelectOptionDiv')&&label(e.innerText))
 const trends={},trendPeriod=after(a.slice(k),'趋势'),sw=[...document.querySelectorAll('[role=switch]')].filter(e=>e.parentElement?.innerText?.includes('仅显示带货视频')||e.parentElement?.parentElement?.innerText?.includes('仅显示带货视频'))
 const initial=sw.map(e=>e.getAttribute('aria-checked')),getTrend=()=>chart('.pcm-tr-trend-chart').filter(r=>r.is_authorized!==false&&r.status===0).map(r=>[r.timestamp,r.value?.value??r.value?.amount??(typeof r.value==='number'?r.value:null),r.value?.format??r.value?.amountFormatted])
 const active=()=>{const e=document.querySelector('.pcm-tr-trend-chart');let f=e?.[Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'))];for(let i=0;f&&i<7;i++,f=f.return)if(f.memoizedProps?.metric)return f.memoizedProps.metric}
 const current=()=>options().find(el=>{const e=el.parentElement;return getComputedStyle(e).borderBottomColor==='rgb(0, 153, 149)'||e.getAttribute('aria-selected')==='true'})?.innerText
 const selected=current()||'GMV',change=async flag=>{if(sw.length!==2)return;for(const e of sw)if(e.getAttribute('aria-checked')!==flag)e.click();await pause(1400)}
 let all,commerce
 try{
 if(initial.includes('true'))await change('false')
 if(!sw.some(e=>e.getAttribute('aria-checked')==='true'))all=stats()
 if(sw.length===2){await change('true');if(sw.every(e=>e.getAttribute('aria-checked')==='true'))commerce=stats()}
 for(const el of options()){
 const title=el.innerText
 if(current()!==title){options().find(e=>e.innerText===title)?.parentElement.click();await pause(1150)}
 for(let i=0;i<5&&(!getTrend().length||current()!==title);i++)await pause(200)
 if(current()===title)trends[label(title)]=getTrend()
 }
 }finally{
 sw.forEach((e,i)=>{if(e.isConnected&&e.getAttribute('aria-checked')!==initial[i])e.click()})
 if(current()!==selected)options().find(e=>e.innerText===selected)?.parentElement.click()
 }
 base=extract(false);const media=extract(true)
 if(!media||!base||media.n!==base.n||base.n!==initialPage.n||initialPage.period!==base.period)return null
 if(initialPage.rankEmpty&&base.rankEmpty&&media.rankEmpty&&media.commercePresent&&media.cardCount===0&&
    !base.videos.length&&all&&commerce)base.rankingStatus='empty'
 delete base.rankEmpty
 for(const v of base.videos){const item=media.videos.find(x=>x.id===v.id);if(item)Object.assign(v,{commerceRank:item.commerceRank,plays:item.plays,likeCount:item.likeCount,duration:item.duration})}
 return {...base,profile,sales,cooperation,channels,categories,gender,age,regions,all,commerce,trendPeriod,trends,schema:2}
}
function asksVideo(pt){
 const s=String(pt||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/\blink (?:do produto|da escada|da capa|do kit|de compra)\b/g,'')
 if(/\b(?:tem|teria|possui)\b.{0,32}\bvideos?\b.{0,110}\b(?:mandar|enviar|passar|compartilhar)\b.{0,20}\blinks?\b/.test(s))return true
 return /(?:mand|envi|compartilh|pass|mostr|voce tem|teria).{0,85}(?:links?\b.{0,40}(?:video|conteudo|semelhante|parecido)|videos?\b.{0,45}(?:link|semelhante|parecido|exemplo|referencia|ja fez))/.test(s)
}
function intro(r){
 const seen=new Set()
 const videos=(r?.videos||[]).filter(v=>v.commerceRank&&v.url==='https://www.tiktok.com/@'+r.n+'/video/'+v.id&&/^\d{16,22}$/.test(v.id)&&Number.isFinite(v.plays)&&Number.isFinite(v.likeCount)).sort((a,b)=>a.commerceRank-b.commerceRank).filter(v=>!seen.has(v.id)&&seen.add(v.id)).slice(0,3)
 if(!videos.length)return ''
 const fmt=n=>n.toLocaleString('pt-BR')
 return 'Vi no painel do TikTok Shop os dados dos seus vídeos de vendas em destaque 👇\n'+videos.map(v=>v.commerceRank+'. '+String(v.title||'').replace(/https?:\S+|www\.\S+|@\S+|[\r\n]/gi,' ').trim().slice(0,46)+' · '+fmt(v.plays)+(v.plays===1?' visualização e ':' visualizações e ')+fmt(v.likeCount)+(v.likeCount===1?' curtida\n':' curtidas\n')+v.url).join('\n')
}
function metric(value,currency=false){
 const range=currency&&String(value).replace(/\s/g,'').match(/^(R\$[\d.,]+(?:mil|mi|万|k|m)?)[–-](R\$[\d.,]+(?:mil|mi|万|k|m)?)$/i)
 if(range){
 const lo=metric(range[1],true),hi=metric(range[2],true)
 return lo&&hi&&lo.value<=hi.value?{value:lo.value,upper:hi.value,mark:'≥'}:null
 }
 const m=String(value).replace(/\s/g,'').match(currency?/^R\$(\d+(?:[.,]\d+)*)(mil|mi|万|k|m)?(\+)?$/i:/^(\d+(?:[.,]\d+)*)(mil|mi|万|k|m)?(\+)?$/i)
 if(!m)return null
 const scale={mil:1000,mi:1e6,k:1000,m:1e6,万:10000}[m[2]?.toLowerCase()]||1
 let s=m[1]
 if(scale===1&&/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s))s=s.replaceAll('.','')
 if(!/^\d+(?:[.,]\d{1,2})?$/.test(s))return null
 const n=Math.round(Number(s.replace(',','.'))*scale*100)/100
 if(!Number.isSafeInteger(Math.round(n*100))||(!currency&&!Number.isInteger(n)))return null
 return {value:n,mark:m[3]?'≥':scale>1?'≈':''}
}
function confirmedEmpty(old,r){
 if(!old?.n||old.n!==r.n||r.schema!==2||r.rankingStatus!=='empty'||!Array.isArray(r.videos)||r.videos.length||!r.commerce||!r.all)return false
 const end=period=>{
  const m=String(period).match(/-\s*(\d{4})年(\d{1,2})月(\d{1,2})日\s*\(GMT-3\)$/)
  return m?Date.UTC(+m[1],+m[2]-1,+m[3]):NaN
 }
 return end(r.period)>=end(old.period)
}
function rankHistory(old,r){
 if(!old||old.n!==r.n)return
 if(old.videos?.length&&confirmedEmpty(old,r))return {at:old.at,period:old.period,videos:old.videos}
 return old.previousRanking
}
function incompleteReason(old,r){
 if(old?.schema!==2)return ''
 if(old.videos?.length&&!r.videos?.length&&!confirmedEmpty(old,r))return 'videos-not-ready'
 if(old.commerce&&!r.commerce)return 'commerce-not-ready'
 if(Object.keys(old.trends||{}).length>Object.keys(r.trends||{}).length)return 'trends-not-ready'
 return ''
}
function save(r,url){
 const amount=metric(r?.gmv,true),count=metric(r?.units)
 if(!r||!r.profile||!r.all||!r.commerce||!amount||!count)throw Error('incomplete')
 const db=require('./panel-data.cjs').data('detail-stats'),old=db[r.n]
 const reason=incompleteReason(old,r)
 if(reason)throw Error(reason)
 const prior=rankHistory(old,r)
 if(prior)r.previousRanking=prior
 for(const v of r.videos){
 const src=v.cover;delete v.cover
 if(!/^\d{16,22}$/.test(v.id))continue
 const f=path.join(engine,'media',v.id+'.jpg')
 if(!fs.existsSync(f)&&/^https:\/\/[\w.-]+\.tiktokcdn\.com\/[^"\r\n\\]+$/.test(src)){
 const a=cp.spawnSync('curl.exe',['-fsS','--max-time','6','-K','-'],{input:'url = "'+src+'"\n',maxBuffer:5000000,windowsHide:true})
 if(!a.status&&a.stdout[0]===255&&a.stdout[1]===216)fs.writeFileSync(f,a.stdout)
 }
 if(fs.existsSync(f))v.cover='/media/'+v.id
 }
 r.at=new Date();r.detail=url;r.unitsRaw=r.units;r.units=count.value;r.unitsMark=count.mark;r.amount=amount.value;r.amountUpper=amount.upper;r.amountMark=amount.mark;r.avg=parse(r.sales['客单价']);r.intro=intro(r)
 db[r.n]=r;atomic(file('detail-stats'),db)
 return r
}
function run(...args){
 const once=args[3]===true&&args[0]?.length&&process.env.TK_LOCAL_ONLY==='1'
 if(!once&&fs.existsSync(path.join(engine,'creator-sync-paused.json')))return
 const lock=path.join(engine,'official-profile.pid')
 try{
 if(fs.existsSync(lock)){
 const pid=Number(fs.readFileSync(lock,'utf8'))
 if(!pid)return
 try{process.kill(pid,0);return}catch(e){if(e.code!=='ESRCH')return}
 fs.unlinkSync(lock)
 }
 fs.writeFileSync(lock,String(process.pid),{flag:'wx'})
 }catch{return}
 try{return collect(args[0],args[1],args[2],once)}finally{fs.unlinkSync(lock)}
}
function collect(names=[],limit=1,force=false,once=false,deliver=null){
 const cfg=read(path.join(engine,'local.json')),P=require('./panel-data.cjs')
 const cli=(...a)=>JSON.parse(cp.execFileSync(cfg.cli,['page',a[0],'--store-id',cfg.store,...a.slice(1)],{windowsHide:true,encoding:'utf8',timeout:35000,maxBuffer:6000000})).data.data
 const tabs=()=>cli('list').pages,js=(id,s)=>cli('exec','--target-id',id,'--base64',Buffer.from(s).toString('base64')).result
 const before=tabs(),status=P.data('detail-jobs')
 const queue=P.build(names.length?{names}:{}).people.filter(p=>require('./incremental.cjs').detail(p)&&p.detail&&detailUrl(p.detail,p.n,cfg.shop)&&(!names.length||names.includes(p.n))&&(force||!(Date.now()-Date.parse(status[p.n]?.at)<3600000))).sort((a,b)=>Number(!!a.creatorDetail?.schema)-Number(!!b.creatorDetail?.schema)||Number(b.stages.includes('待审核'))-Number(a.stages.includes('待审核')))
 for(const p of queue.slice(0,limit)){
 if(fs.existsSync(path.join(engine,'running'))||process.env.TK_BOARD_STOP&&fs.existsSync(process.env.TK_BOARD_STOP))break
 const n=p.n,validated=detailUrl(p.detail,n,cfg.shop)
 if(!validated)continue
 const u=new URL(validated)
 if(status[n]?.error&&u.searchParams.get('enter_from')===n&&!u.searchParams.get('pair_source')){
 u.searchParams.delete('enter_from');u.searchParams.delete('pair_source')
 }
 const url=u.href
 let tab,owned
 try{
 tab=before.find(t=>match(t.url,n,cfg.shop))
 if(!tab){
 const parent=require('./shop-page.cjs').responsive(before,cfg.shop,t=>js(t.targetId,'!!document.body'))
 if(!parent)throw Error('no-shop')
 owned='detail_'+require('crypto').randomUUID().replaceAll('-','')
 js(parent.targetId,'(()=>{const w=window.open("about:blank",'+JSON.stringify(owned)+');if(w){w.opener=null;w.location.replace('+JSON.stringify(url)+')}})()')
 for(let i=0;i<10&&!tab;i++){wait(750);tab=tabs().find(t=>match(t.url,n,cfg.shop)&&!before.some(o=>o.targetId===t.targetId))}
 }
 if(!tab)throw Error('unavailable')
 if(owned)wait(1800)
 let r,attempts=0,reloaded=false,transportFails=0
 const deadline=Date.now()+105000
 while(Date.now()<deadline&&attempts<3&&(!r||r.failed)){
 require('./panel-control.cjs').step('核实官方资料',0,1)
 try{
 r=js(tab.targetId,'(()=>{if(document.body.innerText.includes("数据加载失败，请稍后刷新")&&window.name.startsWith("detail_")){if(!window.__retryAt){window.__retryAt=Date.now();const retry=[...document.querySelectorAll("button,span,div")].find(e=>e.childElementCount===0&&e.innerText==="重试"&&e.offsetWidth);if(retry)retry.click()}return Date.now()-window.__retryAt>18000?{pageFailed:true}:null}if(!document.body.innerText.includes("视频GPM")||!document.body.innerText.includes("成交件数"))return null;if(window.name.startsWith("detail_")&&!window.__brScrolled){const e=[...document.querySelectorAll("*")].find(x=>!x.childElementCount&&x.innerText==="电商视频");if(!e)return null;e.scrollIntoView({block:"end"});window.__brScrolled=Date.now();return null}if(Date.now()-window.__brScrolled<2700)return null;if(!window.__brLocalSnapshot){const state=window.__brLocalSnapshot={};('+capture.toString()+')('+extract.toString()+','+trendLabel.toString()+').then(x=>state.value=x||{failed:true}).catch(()=>state.value={failed:true})}const v=window.__brLocalSnapshot.value;if(v)delete window.__brLocalSnapshot;return v||null})()')
 }catch(e){
 if(!owned||++transportFails>1)throw e
 wait(3000);continue
 }
 if(r?.pageFailed&&owned&&!reloaded&&js(tab.targetId,'(()=>{if(window.name!=='+JSON.stringify(owned)+'||document.querySelector("input:focus,textarea:focus"))return false;location.reload();return true})()')){
 reloaded=true;r=null;wait(4500);continue
 }
 if(r?.n===n&&attempts<2&&incompleteReason(p.creatorDetail,r)){
 attempts++;r=null;wait(3400);continue
 }
 if(r?.failed)attempts++
 if(!r||r.failed)wait(1350)
 }
 if(r?.pageFailed)throw Error('platform-load-failed')
 if(r?.n!==n){console.log(js(tab.targetId,"['达人详情','GMV','视频GPM','成交件数','登录','验证','无权限',new URL(location.href).searchParams.get('cname')].map(s=>document.body.innerText.includes(s))"));throw Error('incomplete')}
 require('./panel-control.cjs').step('保存详情',1,1);if(deliver)deliver(r,url);else save(r,url);status[n]={at:new Date(),ok:true};console.log('saved',r.videos.length,Object.keys(r.trends).length,!!r.commerce)
 }catch(e){status[n]={at:new Date(),ok:false,error:['incomplete','no-shop','unavailable','videos-not-ready','trends-not-ready','commerce-not-ready','platform-load-failed'].includes(e.message)?e.message:'read-error'};console.log(status[n].error)}
 finally{if(owned&&tab)try{js(tab.targetId,'if(window.name==='+JSON.stringify(owned)+')window.close()')}catch{};if(!deliver)atomic(file('detail-jobs'),status);else if(!status[n]?.ok)deliver(null,url,status[n]?.error)}
 }
}
module.exports={trendLabel,incompleteReason,rankHistory,metric,capture,save,run,intro,asksVideo,readOne(n,deliver){if(!process.send||process.env.TK_LOCAL_ONLY!=='1'||!n)throw Error('local worker only');collect([n],1,true,true,deliver)}}
if(require.main===module){const names=process.argv.slice(2).filter(n=>/^[\w.]{1,64}$/.test(n));run(names,names.length||1,!!names.length)}
