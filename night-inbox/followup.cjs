'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const root=path.join(os.homedir(),'Documents','ANBIUX-BR','nightly','engine')
const safe=n=>/^[\w.]{1,64}$/.test(n)
function load(p){return fs.existsSync(p)?JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')):{}}
function notes(){return load(path.join(root,'followup.json'))}
function mayInvite(p={}){
 if(p.applied||p.active!==true)return false
 return p.fit===true||p.recommend===true||((p.followers>=50000||p.avgViews>=1000)&&p.strongIntent===true)
}
function videos(s=''){
 return [...new Set(String(s).match(/https:\/\/(?:(?:vt|vm)\.tiktok\.com\/[a-zA-Z0-9_-]+\/?|(?:www\.)?tiktok\.com\/@[\w.]+\/video\/\d+)/gi)||[])]
}
function video(s=''){return videos(s)[0]||''}
function addWorks(rows,links){
 const key=u=>u?.split('?')[0].replace(/\/$/,'')
 const known=new Set(rows.flatMap(x=>[x.url,x.original,x.canonical].map(key)))
 const start=rows.length
 for(const url of links)if(!known.has(key(url))){
  known.add(key(url))
  rows.push({url,original:url,source:'达人发来 · 待内置浏览器核实',receivedAt:new Date(),views:null,likes:null,comments:null,saves:null,shares:null})
 }
 return rows.length-start
}
function kind(s=''){
 if(video(s))return 'video'
 if(/solicitei|já pedi|pedido da amostra|aguardo.{0,20}aprova|reenviei|reenviar o pedido/i.test(s))return 'applied'
 if(/não (?:tenho|possuo).{0,14}ipad/i.test(s))return 'no-device'
 if(/convite/i.test(s))return 'invite'
 if(/A16|10[ª°a]?\s*(?:geração|geracao)|A3404/i.test(s))return 'device'
 return 'message'
}
function latest(events){
 const map=new Map()
 for(const e of events){
  if(!safe(e.name))continue
  const old=map.get(e.name)
  if(old&&e.error&&e.preview&&e.preview===old.preview)continue
  if(old&&['duplicate','needs-review'].includes(e.status)&&((e.id&&e.id===old.id)||(e.preview&&old.preview===e.preview&&!e.summary)))continue
  if(old&&e.status==='skip'&&!e.summary&&!e.preview)continue
  map.set(e.name,e)
 }
 return [...map.values()]
}
function sections(events,db=notes()){
 const groups=[[],[]],links=new Map()
 for(const e of events){
  const url=video(e.summary)||video(e.preview)
  if(url&&safe(e.name))links.set(e.name,url)
 }
 for(const e of latest(events)){
  const p=Object.hasOwn(db,e.name)?db[e.name]:{}
  const text=e.summary||e.preview||'',url=links.get(e.name)||p.url
  const match=(e.start&&p.resolvedAt===e.start)||(e.id&&e.id===p.msgId)||(p.last&&text&&text.trim().replace(/\s+/g,' ')===p.last.trim().replace(/\s+/g,' '))||(e.id&&p.ids?.includes(e.id))
  const note=match?p.note:''
  const k=kind(text)
  let reason=note
  if(!reason){
   if(k==='applied')reason='达人称已申请，核对后台、机型和拍摄计划后人工审核'
   else if(k==='video')reason='新作品待看，记录展示质量、播放和成交'
   else if(e.error)reason='本轮读取异常，未确认新内容'
   else if(['skip','duplicate','not-inbound','seen','outbound','spam','unchanged'].includes(e.status))continue
   else if(e.status==='uncertain')reason='发送结果不明，先核实，不重发'
   else if(e.status==='batch-review')reason='本轮新消息待校对'
   else if(k==='no-device')reason='没有 iPad，先核实另一款设备'
   else if(k==='invite')reason='涉及合作邀请，核对适配及入口'
   else if(k==='device')reason='有设备信息，核实是否适配'
   else if(e.status==='sent')reason='已回复，等新反馈'
   else reason=e.reason||'待继续核对'
  }
  if(e.status==='uncertain')reason='发送未确认，请勿重发'
  if(e.status==='sent'&&!url)reason='已回复，等新反馈'
  const snippet=!note&&text&&!url&&!/^#/.test(text)&&!/(https?:|@|\d{7})/.test(text)&&!/(?:\d[ .()-]*){8}/.test(text)?' · '+text.replace(/[\r\n]/g,' ').slice(0,68):''
  const label=p.applied&&!url&&p.stage!=='video'?'[人工审批 · '+p.asOf+'] ':''
  const line=label+e.name+' — '+reason+snippet+(url?' '+url:'')
  groups[url||p.stage==='video'?1:0].push(line)
 }
 const known=new Set(events.map(x=>x.name))
 const other=Object.entries(db).filter(([n,p])=>safe(n)&&!known.has(n)&&p.applied&&p.stage!=='video')
 for(const [n,p] of other)if(p.note)groups[0].push('[人工审批 · '+p.asOf+'] '+n+' — '+p.note)
 const absent=other.filter(([,p])=>p.noHistory&&!p.note)
 if(absent.length)groups[0].push('待查首次联系（'+absent[0][1].asOf+' 本地无记录）：'+absent.map(([n])=>n).join('、'))
 for(const [n,p] of Object.entries(db))if(!known.has(n)&&safe(n)&&p.stage==='video'&&p.url&&video(p.url)&&!p.reviewed)groups[1].push(n+' — 作品待看 '+video(p.url))
 return ['一、免费样品申请跟进',...(groups[0].length?groups[0]:['无新增记录']),'二、样品发送后产出视频跟进',...(groups[1].length?groups[1]:['无新增记录'])]
}
module.exports={mayInvite,video,videos,addWorks,kind,latest,sections,notes}

