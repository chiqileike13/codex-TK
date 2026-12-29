'use strict'
const path=require('node:path'),fs=require('node:fs'),cp=require('node:child_process')
const {engine,atomic,read,wait}=require('./inbox.cjs')
const file=x=>path.join(engine,'panel-'+x+'.json')
const current=x=>fs.existsSync(file(x))?read(file(x)):{}
const key=p=>p.samples.filter(t=>t.stage==='待审核').map(t=>t.pid||t.sku||t.title).sort().join(',')
function needed(p,db,now=Date.now()){
 if(!key(p)||p.advice?.decision!=='A')return false
 const d=p.creatorDetail,age=now-Date.parse(d?.at)
 if(d?.schema===2&&d.n===p.n&&d.rankingStatus==='empty'&&d.videos?.length===0&&age>=0&&age<86400000)return false
 const t=db[p.n]
 return !t||t.key!==key(p)||!(Date.parse(t.at)+(t.complete?86400000:1800000)>now)
}
function match(url,n,shop){
 try{const u=new URL(url),q=u.searchParams
 return !u.username&&!u.password&&u.origin==='https://seller-br.tiktok.com'&&u.pathname==='/affiliate/creator/detail'&&q.get('cname')===n&&q.get('shop_id')===shop&&/^\d{15,23}$/.test(q.get('cid'))&&['cid','cname','shop_id'].every(k=>q.getAll(k).length===1)
 }catch{return false}
}
function detailUrl(url,n,shop){
 try{
 const u=new URL(url),q=u.searchParams
 for(const [k,v] of [['shop_id',shop],['shop_region','BR'],['cname',n]]){
  if(q.has(k)&&q.get(k)!==v)return null
  q.set(k,v)
 }
 return match(u.href,n,shop)?u.href:null
 }catch{return null}
}
function rank(rows){
 const sorted=rows.filter(x=>Number.isInteger(x.commerceRank)&&x.commerceRank>=1&&x.commerceRank<=3).sort((a,b)=>a.commerceRank-b.commerceRank)
 return sorted.filter((x,i)=>sorted.findIndex(y=>x.id===y.id||x.commerceRank===y.commerceRank)===i).slice(0,3)
}
function missing(videos){
 const lack=[1,2,3].filter(i=>!videos.some(v=>v.commerceRank===i))
 const pending=videos.filter(v=>!v.local).map(v=>v.commerceRank)
 return [lack.length?'未获取到电商第 '+lack.join('、')+' 名':'',pending.length?'第 '+pending.join('、')+' 名原片待补':''].filter(Boolean).join(' · ')
}
function fetchFile(url,id,video,expected){
 if(!/^\d{16,22}$/.test(id))return
 const ext=video?'.mp4':'.jpg',dir=path.join(engine,'media'),f=path.join(dir,id+ext),ref=(video?'/top-video/':'/media/')+id
 fs.mkdirSync(dir,{recursive:true})
 if(fs.existsSync(f)&&fs.statSync(f).size>0)return ref
 if(!/^https:\/\/[\w.-]+\.(?:tiktokcdn|tiktokcdn-us|ibyteimg)\.com\/[^"\\\s]+$/i.test(url))return
 const tmp=f+'.'+process.pid+'.partial'
 try{
 if(video&&Number.isSafeInteger(+expected)&&+expected>0&&+expected<=125829120){
 const parts=[],opt=[]
 try{
 for(let offset=0;offset<+expected;offset+=2097152){
 const end=Math.min(+expected-1,offset+2097151),slice=tmp+'.'+offset
 parts.push({slice,size:end-offset+1})
 opt.push('fail','silent','proto = "=https"','max-time = 22','max-filesize = 2097152','range = "'+offset+'-'+end+'"','output = "'+slice.replaceAll('\\','/')+'"','url = "'+url+'"','next')
 }
 const grab=cp.spawnSync('curl.exe',['--parallel','--parallel-max','3','-K','-'],{input:opt.slice(0,-1).join('\n')+'\n',windowsHide:true,timeout:Math.min(140000,26000*Math.ceil(parts.length/3))})
 if(grab.status!==0||parts.some(p=>!fs.existsSync(p.slice)||fs.statSync(p.slice).size!==p.size))return
 for(const p of parts)fs.appendFileSync(tmp,fs.readFileSync(p.slice))
 }finally{for(const p of parts)if(fs.existsSync(p.slice))fs.unlinkSync(p.slice)}
 }else{
 const r=cp.spawnSync('curl.exe',['--proto','=https','-fsS','--max-filesize',video?'125829120':'6000000','--max-time',video?'35':'9','-o',tmp,'-K','-'],{input:'url = "'+url+'"\n',windowsHide:true,timeout:40000})
 if(r.status!==0||!fs.existsSync(tmp))return
 }
 if(video){
  if(+expected>0&&+expected!==fs.statSync(tmp).size)return
  const check=cp.spawnSync('ffprobe.exe',['-v','error','-protocol_whitelist','file','-select_streams','v:0','-show_entries','stream=codec_type','-of','csv=p=0',tmp],{encoding:'utf8',windowsHide:true,timeout:6500})
  if(check.status!==0||check.stdout.trim()!=='video')return
 }else if(fs.readFileSync(tmp).readUInt16BE(0)!==0xffd8)return
 fs.renameSync(tmp,f);return ref
 }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
}
function run(names,mediaOnly=false){
 const P=require('./panel-data.cjs'),cfg=read(path.join(engine,'local.json')),db=current('top-three')
 if(names?.size===0)return
 const candidates=P.build(names?{names:[...names]}:{}).people.filter(p=>require('./incremental.cjs').allowed(p)&&(!mediaOnly||p.creatorDetail?.n===p.n&&p.creatorDetail?.videos?.some(v=>v.commerceRank))).filter(p=>names?names.has(p.n)&&(mediaOnly||!db[p.n]?.complete):needed(p,db))
 if(!candidates.length)return
 const detail=require('./panel-detail.cjs')
 const cli=(...a)=>{
  const r=cp.spawnSync(cfg.cli,['page',a[0],'--store-id',cfg.store,...a.slice(1)],{windowsHide:true,timeout:21000,encoding:'utf8',maxBuffer:4000000})
  if(r.status!==0)throw Error('detail-cli')
  return JSON.parse(r.stdout).data.data
 }
 const tabs=()=>cli('list').pages
 const js=(id,s)=>cli('exec','--target-id',id,'--base64',Buffer.from(s).toString('base64')).result
 for(const p of candidates.slice(0,names?names.size:2)){
  if(fs.existsSync(path.join(engine,'running'))||mediaOnly&&fs.existsSync(file('video-stop')))break
  const n=p.n,log={key:key(p),at:new Date(),complete:false}
  let owned,tab
  try{
   const target=detailUrl(p.detail,n,cfg.shop)
   if(!target)throw Error('缺少已核实的联盟详情链接')
   const before=tabs()
   tab=before.find(t=>match(t.url,n,cfg.shop))
   if(!tab){
    const parent=before.find(t=>{try{const u=new URL(t.url);return u.origin==='https://seller-br.tiktok.com'&&u.pathname!=='/affiliate/im'&&u.searchParams.get('shop_id')===cfg.shop}catch{return false}})
    if(!parent)throw Error('待打开同店商家页')
    const marker='tk_detail_'+require('crypto').randomUUID().replaceAll('-','')
    js(parent.targetId,'(()=>{const w=window.open("about:blank",'+JSON.stringify(marker)+');if(!w)return false;w.opener=null;w.location.replace('+JSON.stringify(target)+');return true})()')
    for(let i=0;i<7&&!tab;i++){wait(750);tab=tabs().find(t=>match(t.url,n,cfg.shop)&&!before.some(o=>o.targetId===t.targetId))}
    if(!tab)throw Error('详情页未就绪')
    owned=marker
   }
   const code='(()=>{const u=new URL(location.href);if(u.searchParams.get("shop_id")!=='+JSON.stringify(cfg.shop)+'||u.searchParams.get("cname")!=='+JSON.stringify(n)+'||u.pathname!=="/affiliate/creator/detail")return null;return ('+detail.extract.toString()+')(true)})()'
   let r
   for(let i=0;i<9;i++){
    r=js(tab.targetId,code)
    if(r?.n===n&&r.videos.filter(x=>x.commerceRank).length>=(mediaOnly?rank(p.creatorDetail.videos).length:3))break
    wait(850)
   }
   if(r?.n===n)log.cardCount=r.cardCount
   if(r?.n===n&&r.commercePresent&&r.cardCount===0)throw Error('电商榜未展示视频，待人工判断')
   if(!r||r.n!==n||!r.commercePresent||!r.videos?.length)throw Error('暂无可核视频，保留原记录')
   const videos=rank(r.videos).map(({cover,media,size,...v})=>{
    const local=fetchFile(media,v.id,true,size)
    if(local){
     const dest=path.join(engine,'media',v.id+'.jpg')
     if(!fs.existsSync(dest))cp.spawnSync('ffmpeg.exe',['-v','error','-nostdin','-protocol_whitelist','file','-i',path.join(engine,'media',v.id+'.mp4'),'-frames:v','1','-vf','scale=240:240:force_original_aspect_ratio=decrease','-q:v','3','-n',dest],{windowsHide:true,timeout:9000})
    }
    return {...v,cover:fetchFile(cover,v.id,false),local}
   })
   Object.assign(log,{videos,at:new Date(),complete:videos.length===3&&videos.every(x=>x.local),count:videos.length,saved:videos.filter(x=>x.local).length})
   if(!log.complete)log.reason=missing(videos)
  }catch(e){log.reason=/^[\u4e00-\u9fff，]+$/.test(e.message)?e.message:'详情页读取未完成'}
  finally{
   if(owned&&tab)try{js(tab.targetId,'(()=>{if(window.name==='+JSON.stringify(owned)+'&&location.pathname==="/affiliate/creator/detail"&&new URL(location.href).searchParams.get("cname")==='+JSON.stringify(n)+')window.close();return true})()')}catch{}
  }
  if(!log.videos&&db[n]?.videos?.length){const videos=rank(db[n].videos);Object.assign(log,{videos,count:videos.length,saved:videos.filter(v=>v.local).length,previousAt:db[n].previousAt||db[n].at})}
  db[n]=log;atomic(file('top-three'),db)
  console.log(n,log.count||0,log.saved||0,log.reason||'ok')
 }
}
module.exports={missing,detailUrl,match,rank,needed,run}
if(require.main===module){
 if(fs.existsSync(file('video-stop'))||fs.existsSync(path.join(engine,'creator-sync-paused.json')))process.exit(0)
 const sr=require('./reliability.cjs'),lock=file('detail-worker-lock')
 sr.acquire(lock)
 try{run(process.argv[2]==='--backfill'?new Set(process.argv.slice(3)):null)}finally{sr.release(lock)}
}
