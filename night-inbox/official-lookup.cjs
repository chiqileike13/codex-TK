const {engine,read,atomic,wait}=require('./inbox.cjs'),fs=require('fs'),path=require('path'),cfg=read(path.join(engine,'local.json')),P=require('./panel-data.cjs'),cli=(...a)=>JSON.parse(require('child_process').execFileSync(cfg.cli,['page',a[0],'--store-id',cfg.store,...a.slice(1)],{windowsHide:true,encoding:'utf8',timeout:15000,maxBuffer:6000000})).data.data,tabs=()=>cli('list').pages,js=(id,s)=>cli('exec','--target-id',id,'--base64',Buffer.from(s).toString('base64')).result;

function search(n){const input=document.querySelector('input[placeholder*="搜索姓名"]');if(!input||window.name!=='br_profile_lookup')return false;input.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,n);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',keyCode:13,which:13,bubbles:true}));return true}
function find(n){if(window.name!=='br_profile_lookup')return null;for(let e of document.querySelectorAll('*'))if(!e.childElementCount&&e.innerText?.trim()===n){for(let f=e[Object.keys(e).find(k=>k.startsWith('__reactFiber'))];f;f=f.return){let p=f.memoizedProps?.profile;if(p?.creator_oecuid)return [p.handle,p.creator_oecuid]}}return null}
const file=k=>path.join(engine,'panel-'+k+'.json')
 const once=process.argv.includes('--once-all')&&process.env.TK_LOCAL_ONLY==='1'
 if(!once&&fs.existsSync(path.join(engine,'creator-sync-paused.json')))process.exit(0)
const scoped=process.argv.includes('--scope')
const requested=scoped?JSON.parse(fs.readFileSync(0,'utf8').replace(/^\uFEFF/,'')):null
if(scoped&&(!once||!Array.isArray(requested)||!requested.length||!requested.every(n=>P.safe(n))))throw Error('scope')
const people=P.build(scoped?{names:requested}:{}).people,byName=new Map(people.map(p=>[p.n,p]))
const verify=scoped&&process.argv.includes('--verify-link')
// Resolve the account identifier for an exact failed pending chat, without collecting profile metrics.
const chatLink=scoped&&process.argv.includes('--chat-link')
const explicit=process.argv.includes('--target-pending')
if(explicit&&(!once||!scoped||chatLink||requested.length>3))throw Error('named pending review required')
const permit=p=>require('./incremental.cjs').permitLookup(p,{requested,explicit,running:fs.existsSync(engine+'/running')})
const gaps=chatLink?P.data('gap-run',{}):{}
const empty=chatLink?P.data('empty-history',{}):{}
const eligible=p=>chatLink
 ? p.stages.includes('待审核')&&!p.thread?.full&&!p.detail&&!empty[p.n]&&!gaps.done?.includes(p.n)
 : require('./incremental.cjs').detail(p)
const state=P.data('discovery',{}),queue=(scoped?[...new Set(requested)].map(n=>byName.get(n)||{n,stages:[]}):people).filter(p=>eligible(p)&&(!p.detail||verify&&!p.creatorDetail?.schema)&&/^[\w.]{1,64}$/.test(p.n)&&(scoped||!(Date.now()-Date.parse(state[p.n]?.at)<21600000))).sort((a,b)=>+b.stages.includes('待审核')-a.stages.includes('待审核'))
if(!queue.length)process.exit()
if(explicit&&(!queue.every(permit)||fs.existsSync(engine+'/creator-sync-paused.json')))process.exit()
let id=tabs().find(t=>t.url.startsWith('https://seller-br.tiktok.com/affiliate/creator?')&&js(t.targetId,'window.name')==='br_profile_lookup')?.targetId
if(!queue.length)process.exit()
if(!id){
 const t=tabs().find(t=>t.url.startsWith('https://seller-br.tiktok.com/affiliate/')&&new URL(t.url).searchParams.get('shop_id')===cfg.shop)
 if(!t)throw Error('shop unavailable')
 js(t.targetId,`(()=>{const a=[...document.querySelectorAll('a')].find(e=>e.innerText.includes('查找达人')&&e.href.startsWith('https://seller-br.tiktok.com/affiliate/creator?'));window.open(a?.href||'https://seller-br.tiktok.com/affiliate/creator?shop_id='+encodeURIComponent(new URL(location.href).searchParams.get('shop_id'))+'&shop_region=BR','br_profile_lookup')})()`)
 wait(5200)
 id=tabs().find(t=>t.url.startsWith('https://seller-br.tiktok.com/affiliate/creator?')&&js(t.targetId,'window.name')==='br_profile_lookup')?.targetId
 if(!id)throw Error('lookup unavailable')
}
if(new URL(tabs().find(t=>t.targetId===id)?.url).searchParams.get('shop_id')!==cfg.shop)throw Error('wrong-shop')
for(let i=0;i<18&&!js(id,'!!document.querySelector(\'input[placeholder*="搜索姓名"]\')');i++)wait(1000)
let misses=0
for(let {n} of queue){
 require('./panel-control.cjs').step('查找详情入口',queue.findIndex(x=>x.n===n),queue.length)
 if(scoped)for(let j=0;j<60&&fs.existsSync(engine+'/running');j++)wait(2000)
 if(fs.existsSync(engine+'/running')||(explicit?!permit(byName.get(n))||fs.existsSync(engine+'/creator-sync-paused.json'):new Date(Date.now()+28800000).getUTCHours()>=19))break
 if(js(id,'/验证码|安全验证|过于频繁|操作频繁/.test(document.body.innerText)'))break
 if(!js(id,'('+search+')('+JSON.stringify(n)+')'))break
 wait(3100)
 let ok=false
 for(let j=0;j<(scoped?4:2)&&!ok;j++){
 const [a,b]=js(id,'('+find+')('+JSON.stringify(n)+')')||[]
 if(a?.is_authorized&&b?.is_authorized&&a.value===n&&/^\d{15,23}$/.test(b.value)&&typeof b.value==='string'){
 let links=P.data('links',[])
 if(verify&&links.some(l=>l.n===n)){
 const old=links.filter(l=>l.n===n).at(-1)
 if(new URL(old.url).searchParams.get('cid')!==b.value){
 links.push({n,kind:'official-search',id:b.value,url:'https://seller-br.tiktok.com/affiliate/creator/detail?cid='+b.value})
 atomic(file('links'),links)
 }
 }
 if(!links.some(l=>l.n===n)){links.push({n,kind:'official-search',id:b.value,url:'https://seller-br.tiktok.com/affiliate/creator/detail?cid='+b.value});atomic(file('links'),links)}
 ok=true
 }else wait(2200)
 }
 state[n]={ok,at:new Date()};atomic(file('discovery'),state)
 if(ok)misses=0;else if(++misses>=5)break
}
