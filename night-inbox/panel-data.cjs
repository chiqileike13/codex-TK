'use strict'
const {engine,read,atomic}=require('./inbox.cjs'),{file}=require('./panel-sync.cjs'),fs=require('fs'),path=require('path')
const get=(x,d={})=>fs.existsSync(x)?read(x):d, data=(x,d)=>get(file(x),d), safe=n=>/^[a-zA-Z0-9._]{1,64}$/.test(n)
// The room snapshot includes the sender line. A full conversation omits it.
// Preserve the full thread only for the very same verified, text-only turn.
function sameShopTurn(p,snap,rows,receipt){
 const t=p.thread,old=t?.rows?.at(-1),current=rows.at(-1)
 if(!t?.full||t.n!==p.n||!snap.selected||snap.draft||snap.failed||snap.name&&snap.name!==p.n||
    receipt?.handle!==p.n||!receipt.reply||receipt.reply!==old?.body||old.side!=='out'||current?.side!=='out'||
    !old.time||current.time!==old.time||old.pics?.length||current.pics?.length||snap.messages.at(-1).image)return false
 const incoming=t.rows.at(-2),prev=rows.at(-2)
 if(incoming?.side!=='in'||prev?.side!=='in'||!incoming.body||incoming.body!==prev.body||
    !incoming.time||incoming.time!==prev.time||incoming.pics?.length||prev.pics?.length)return false
 const label=current.body.split('\n')[0]
 if(!label||label===p.n||current.body!==label+'\n'+old.body)return false
 return rows.slice(0,-2).some(r=>r.side==='out'&&(r.body===label||r.body.startsWith(label+'\n')))
}
// A reviewed discussion is evidence for this application only. Explicit staff picks stay independent.
function discussionPick(p,pick,open,flow){
 if(pick?.source!=='verifiedDiscussion')return pick
 if(open.length!==1||pick.sku!==open[0].sku||!p.thread?.full||!flow.brief||p.sentSample)return
 if([p.approval,p.advice].some(x=>['B','D','H'].includes(x?.decision)))return
 const last=p.thread.rows.findLast(x=>x.side!=='system')
 if(last?.side!=='out'||!last.body||require('./reliability.cjs').digest(last.body)!==pick.replyHash)return
 if(flow.family==='梯子'&&!(require('./ladder-review.cjs').number(p.fans)>=100000||p.avg>=2000))return
 return pick
}
function csv(s){
 let rows=[],r=[],v='',inside=false
 for(let i=0;i<s.length;i++){
 let c=s[i]
 if(c==='"'){if(inside&&s[i+1]==='"'){i++;v+='"'}else inside=!inside}
 else if(!inside&&c===','){r.push(v.trim());v=''}
 else if(!inside&&c==='\n'){r.push(v.trim());rows.push(r);r=[];v=''}
 else v+=c
 }
 if(inside)throw Error('CSV 引号未闭合')
 if(v||r.length)rows.push([...r,v.trim()])
 let h=rows.shift();if(!h?.includes('达人用户名'))throw Error('订单表头不匹配')
 return rows.filter(r=>r.length>1).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]||''])))
}
function orders(){
 let src=fs.readFileSync(path.join(engine,'panel-source.txt'),'utf8').trim()
 return csv(fs.readFileSync(src,'utf8')).map(x=>({n:x.达人用户名.replace(/^@/,'').toLowerCase(),id:x['订单 ID'],skuId:x["SKU ID"],sku:x["卖家 SKU"],pid:x['商品 ID'],title:x.商品名称,channel:x.内容形式,content:x.内容ID,status:x.订单状态,units:Number(x.下单件数),amount:Number(x.支付金额),refund:x.已全部退货或全额退款==='是',date:x.创建时间}))
}
function samples(d,wanted=null){
 const rows=[]
 const indexed=new Map((d.pendingRecords||[]).map(g=>[g.n,g.items]))
 for(let [stage,a] of Object.entries(d.stages)){
 for(let i=0;i<a.length;i++){
 let c=a[i];if(c.length<2)continue
 let j=stage==='待审核'?2:1,n=c[j].split('\n').find(x=>safe(x)&&x!=='.'&&x!=='新')?.toLowerCase()
 if(wanted&&!wanted.has(n))continue
 if(!n)throw Error('达人账号无法识别 '+stage)
 let grouped=['待审核','待发货'].includes(stage),qty=grouped?Number(c.at(-1).match(/([0-9]+)\s*条申请/)?.[1]||parseInt(c.at(-1))):1,detail=grouped?(a[i+1]?.length===1?a[i+1][0]:''):c[3]
 let names=detail.split('\n').filter(x=>/^(?:Kit|Capa|Smart |Escada|Case |Protetor)/i.test(x))
 if(stage==='待审核'&&indexed.has(n)){
  const list=indexed.get(n)
  if(list.length!==qty)throw Error('样品申请明细数量有变化')
  for(const it of list)rows.push({n,stage,title:it.title,pid:it.pid,skuId:it.skuId,application:it.id,
   expiresAt:it.remaining!=null&&Number.isFinite(Number(it.remaining))&&Number.isFinite(Date.parse(d.pendingAt||d.at))?Date.parse(d.pendingAt||d.at)+Number(it.remaining):undefined,
   gmv30:c[j+4],units30:c[j+5],followers:c[j+1],views:c[j+3],...require('./pending-list.cjs').format(it)})
  continue
 }
 for(let k=0;k<qty;k++)rows.push({n,stage,title:names[k]||(!grouped?detail.split('\n')[0]:''),gmv30:grouped?c[j+4]:null,units30:grouped?c[j+5]:null,followers:c[j+1],deadline:detail.match(/剩余[^\n]*/g)?.[k]||'',source:detail.match(/定向合作|公开合作/g)?.[k]||'',views:grouped?c[j+3]:''})
 }}
 return rows
}
// A receipt review needs the same SKU gates as the board, not its global reporting feed.
function build({names:requested}={}){
 if(requested!==undefined&&(!Array.isArray(requested)||requested.some(n=>typeof n!=='string'||!safe(n)||/^\.+$/.test(n))))throw Error('无效账号范围')
 const scope=requested===undefined?null:new Set(requested)
 if(scope&&!scope.size)return {people:[],report:{receiptPending:[],unanswered:[]}}
 const included=n=>!scope||scope.has(n)
 const groups=data('account-groups',[]),siblings=new Map()
 const wanted=scope&&new Set([...scope,...groups.filter(g=>[g.primary,...g.accounts].some(included)).flatMap(g=>[g.primary,...g.accounts])])
 const wantedName=n=>safe(n)&&(!wanted||wanted.has(n))
 const metrics=data('metrics'),watch=data('watch'),raw=data('samples'),notes=get(path.join(engine,'followup.json')),ap=get(path.join(engine,'approval-review.json'),{rows:[]}),ops=data('ops'),touch=data('touch'),map=new Map()
 function person(n){if(!safe(n))throw Error('无效账号');if(!map.has(n))map.set(n,{n,orders:[],samples:[],logs:[],profile:notes[n]||{},op:ops[n]||{},approval:ap.rows.find(x=>x.handle===n)});return map.get(n)}
 const works=data('works')
 for(const n of Object.keys(works))if(wantedName(n))person(n)
 for(const [n,o] of Object.entries(ops))if(o.priority&&wantedName(n))person(n).priority=true
 const recentPending=data('pending-verified',null)
 const pendingOnly=recentPending&&Date.parse(recentPending.at)>Date.parse(raw.pendingAt||raw.at)
 if(pendingOnly){raw.stages['待审核']=recentPending.stages['待审核'];raw.pendingRecords=recentPending.pendingRecords;raw.pendingAt=recentPending.at}
 const gapRun=data('gap-run'),translations=data('translations'),edits=data('context-zh'),resolved=data('resolved-duplicates'),{convert}=require('./translate.cjs')
 const checks=data('stage-checks')
 const {track,inScope}=require('./panel-track.cjs'),content=data('content'),contentRows=(content.rows||[]).filter(x=>!wanted||wanted.has(x.n))
 const fresh=Date.parse(content.at)>Date.parse(raw.at)
 if(fresh)for(const r of contentRows)person(r.n).samples.push({stage:r.stage,title:r.title,pid:r.pid,skuId:r.skuId,application:r.id,followers:r.cells[2],source:'样品履约',deadline:''})
 for(let s of samples(raw,wanted)){
 const verified=checks[s.n]
 if(s.stage==='待审核'&&verified?.title===s.title&&Date.parse(verified.at)>Date.parse(pendingOnly?recentPending.at:(raw.pendingAt||raw.at))){
 s.stage=verified.stage;s.deadline='';s.source=verified.raw+' · 单独核实'
 }
 if(fresh&&(inScope(s)||s.stage==='待发货'&&contentRows.some(r=>r.n===s.n&&(s.pid?r.pid===s.pid:r.title===s.title))))continue
 person(s.n).samples.push(s)
 }
 // A just-submitted sample may post between complete sweeps. Overlay only
 // verified application IDs until a newer official snapshot supersedes them.
 const claimChecks=data('claim-checks',{})
 for(const [n,record] of Object.entries(claimChecks)){
  if(!safe(n)||!wantedName(n)||record?.n!==n)continue
  const row=require('./application-claim.cjs').visible(record,raw.pendingAt||raw.at,map.get(n)?.samples||[])
  if(row)person(n).samples.push(row)
 }
 const base=orders(),extra=data('sales',{rows:[]})
 for(let o of [...base,...extra.rows]){
 if(wanted&&!wanted.has(o.n))continue
 let p=person(o.n)
 const prev=p.orders.find(x=>x.id===o.id&&x.pid===o.pid);if(prev&&o.source){prev.status=o.status;prev.refund=o.refund;prev.valid=!o.refund&&['待确认','已结算'].includes(o.status);continue}
 o.valid=!o.refund&&['待确认','已结算'].includes(o.status)
 if(o.channel==='视频'&&/^\d{15,23}$/.test(o.content))o.url='https://www.tiktok.com/@'+o.n+'/video/'+o.content
 if(o.channel==='直播')o.live='https://www.tiktok.com/@'+o.n+'/live'
 p.orders.push(o)
 }
 for(let n of Object.keys(notes))if((!wanted||wanted.has(n))&&(['retain','close'].includes(notes[n].partnership)||notes[n].stage==='video'||notes[n].decisionCode))person(n)
 const reviewRows=Object.values(get(path.join(engine,'review.json')).batches||{}).flatMap(b=>b.rows||[]).filter(x=>safe(x.handle)&&included(x.handle))
 const conflicts=reviewRows.filter(require('./review.cjs').conflict)
 const blockedNames=new Set(conflicts.map(r=>r.handle))
 const draftOnlyNames=new Set(reviewRows.filter(require('./review.cjs').draftOnly).map(r=>r.handle))
 const drafts=conflicts.filter(x=>x.status==='draft')
 const holds=new Map(conflicts.filter(x=>x.status==='hold'&&x.reason).map(x=>[x.handle,x.reason]))
 for(const x of drafts)person(x.handle).draftReview={topic:x.topic,pt:x.pt,zh:x.zh,at:x.at,idea:x.idea,direction:x.direction}
 const add=(n,t,body,at='')=>{if(map.has(n)&&body)map.get(n).logs.push({t,body,at})}
 if(!scope){
 for(let r of data('BR-20261217',[]))if(r.本轮发送?.startsWith('已发'))add(r.达人,'已联系',r.巴葡草稿或已发原文)
 for(let r of data('phase3-followup',[]))if(r.消息?.includes('已发'))add(r.达人,'样品跟进',r.本轮原文)
 for(const r of reviewRows)if(r.status==='sent')add(r.handle,'已回读',r.pt,r.at)
 for(let f of fs.readdirSync(engine).filter(x=>/^(reply\d+|sent\d+|fan-replies\d+|hold\d+-receipts|manual-\d+)\.json$/.test(x))){
 let r=read(path.join(engine,f));if(f.startsWith('manual-')){for(let e of r.events||[])if(e.status==='sent')add(e.name,'已回读',e.reply,r.end)}
 else for(let [n,e] of Object.entries(r))if(e.status==='verified')add(n,'已回读',e.pt,e.at)
 }
 }
 const seen=get(path.join(engine,'seen.json'))
 const latestSent=new Map()
 for(const x of Object.values(seen))if(x?.status==='sent'&&wantedName(x.handle)&&Date.parse(x.at)>(Date.parse(latestSent.get(x.handle)?.at)||0))latestSent.set(x.handle,x)
 if(!scope)for(const x of Object.values(seen))if(x?.status==='sent')add(x.handle,'已回读',x.reply,x.at)
 const runs=get(path.join(engine,'last-run.json')), {scan,sent,usage,start,review:pending}=runs
 const prior=scope?null:pendingOnly&&recentPending.previousAt?{at:recentPending.previousAt,stages:{待审核:[]}}:data('previousSamples',null),old=new Set(pendingOnly&&recentPending.previousAt?recentPending.previousNames:prior?samples(prior).filter(x=>x.stage==='待审核').map(x=>x.n):[])
 const night=scope?{}:data('night'),newer=night.file&&Date.parse(night.at)>Date.parse(start||0)&&path.dirname(path.dirname(night.file))===path.dirname(engine)&&/^[0-9]{4}\.json$/.test(path.basename(night.file))
 const audit=scope?{}:newer?get(night.file):runs.file&&path.dirname(runs.file)===path.resolve(engine)&&/^manual-\d+\.json$/.test(path.basename(runs.file))?get(runs.file):{}
 const {latest,roster}=require('./reconcile.cjs'),completeInbox=data('inbox'),partialInbox=data('inbox-partial',null),inbox=partialInbox?.partial&&Date.parse(partialInbox.at)>Date.parse(completeInbox.at||'1970-01-01')?{...partialInbox,samples:completeInbox.samples}:completeInbox,platform=roster(inbox),history=data('local-history'),preferences=data('priorities')
 for(const n of [...platform.rows,...Object.keys(history.snapshots||{})])if(wantedName(n))person(n)
 const index=new Map((audit.events||[]).filter(x=>x.name).map(x=>[x.name,x])),events=[...index.values()],names=a=>[...new Set(a.filter(safe))]
 const sentNames=names(events.filter(x=>x.status==='sent').map(x=>x.name)),checked=names(audit.handles||events.map(e=>e.name))
 for(const n of checked)person(n)
 for(const row of reviewRows)if(require('./review.cjs').conflict(row))person(row.handle)
 if(fs.existsSync(path.join(engine,'threads')))for(const f of fs.readdirSync(path.join(engine,'threads'),{withFileTypes:true}).filter(x=>x.isFile()&&x.name.endsWith('.json')&&wantedName(x.name.slice(0,-5))))person(f.name.slice(0,-5))
 const creatorDetails=data('detail-stats')
 for(const k of Object.keys(creatorDetails))if(wantedName(k))person(k)
 if(scope){
  // Keep only siblings' sample metadata for same-product deduplication. Never load their chats.
  for(const [n,p] of map)if(!scope.has(n)){
   siblings.set(n,{n,samples:p.samples})
   map.delete(n)
  }
  for(const x of Object.values(seen))if(x?.status==='sent')add(x.handle,'已回读',x.reply,x.at)
 }
 const profileLinks=new Map(data('links',[]).map(x=>[x.n,x.url]))
 for(let p of map.values()){
 p.creatorDetail=creatorDetails[p.n];p.detail=p.creatorDetail?.detail||profileLinks.get(p.n)
 p.thread=get(path.join(engine,'threads',p.n+'.json'),null)
 if(Object.hasOwn(preferences,p.n))p.priority=preferences[p.n]
 const snap=[history.snapshots?.[p.n],(index.get(p.n)?.afterOpen?.selected&&index.get(p.n).afterOpen.messages?.length?index.get(p.n).afterOpen:null)].filter(Boolean).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))[0]
 if(snap&&(!p.thread?.rows?.length||Date.parse(snap.at)>Date.parse(p.thread.at))){
 const rows=snap.messages.map(x=>{
 let body=x.body||'',time=x.platformTime||''
 if(time&&body.startsWith(time))body=body.slice(time.length).trim()
 return {time,pics:x.pics||[],body:body||(x.image?'[图片 · 请在 TikTok 查看原图]':''),side:/^(在达人回复之前|免费样品申请已|商品已添加到橱窗|无法提供超过)/.test(body)?'system':x.side}
 })
 const old=p.thread?.rows||[],last=rows.at(-1)
 if(!old.length||old.at(-1).side!==last.side||old.at(-1).body!==last.body&&!sameShopTurn(p,snap,rows,latestSent.get(p.n))){
 let overlap=Math.min(old.length,rows.length)
 while(overlap&&!old.slice(-overlap).every((x,j)=>x.side===rows[j].side&&x.body===rows[j].body))overlap--
 p.thread={local:true,at:snap.at,full:false,rows:overlap?[...old,...rows.slice(overlap)]:rows}
 }
 }
 if(!p.thread?.rows?.length){
 const f=path.join(engine,'creator-'+p.n+'.json'),recent=get(f,[])
 if(Array.isArray(recent)&&recent.length)p.thread={local:true,full:false,at:fs.statSync(f).mtime.toISOString(),rows:recent.filter(x=>x.text&&['in','out','system'].includes(x.from)).map(x=>({side:x.from,body:x.text,time:x.time||''}))}
 }
 
 if(!p.thread?.full&&gapRun.errors?.[p.n])p.threadWarning=({'page-timeout':'未搜到匹配账号','no-visible-history':'平台可见期内无消息','empty-thread':'未读到聊天内容','identity-timeout':'会话身份未核实','busy':'窗口忙'}[gapRun.errors[p.n]]||'未完成读取')
 const sample=p.samples.find(s=>s.views)||p.samples[0],metric=metrics[p.n]
 p.fans=metric?.fans||sample?.followers||p.profile.followers||null
 p.sampleAvg=sample?.views??null
 const official=p.creatorDetail?.schema===2&&p.creatorDetail.n===p.n?p.creatorDetail:null
 const numeric=require('./ladder-review.cjs').number
 p.fans=numeric(official?.profile.fans)??p.fans
 p.avg=require('./progress-evidence.cjs').commerce({n:p.n,creatorDetail:official})
 p.avgSource=p.avg==null?'missing':'commerce'
 const jpg=path.join(engine,'portraits',p.n+'.jpg')
 p.avatar=fs.existsSync(jpg)&&fs.statSync(jpg).size>100?'/avatar/'+encodeURIComponent(p.n):''
 const good=p.orders.filter(o=>o.valid)
 p.sales=good.every(o=>Number.isFinite(o.amount))?Math.round(good.reduce((s,o)=>s+o.amount,0)*100)/100:null
 p.units=good.every(o=>o.units>0)?good.reduce((s,o)=>s+o.units,0):null
 p.gmv30=official?.gmv??sample?.gmv30??metric?.gmv30;p.units30=official?.units??sample?.units30??metric?.units30
 p.unitPrice=p.units>0&&Number.isFinite(p.sales)?Math.round(100*p.sales/p.units)/100:null
 const rawAmount=String(p.gmv30??'').replace(/R\$|\s/g,'')
 const amount=/^\d[\d.]*,\d{2}$/.test(rawAmount)?Number(rawAmount.replaceAll('.','').replace(',','.')):null
 const qty=Number(String(p.units30??'').replace(/[,\s]/g,''))
 p.unitPrice30=Number.isFinite(amount)&&qty>0?Math.round(amount*100/qty)/100:null
 
 
 const n=p.n,h=touch[n]||{},log=p.logs;p.watch=watch.result?.[n];
 if(p.profile.lastOutbound)add(n,'跟进记录',p.profile.lastOutbound)
 if(!scope&&p.profile.partnership==='close'&&p.profile.lastOutbound===undefined){const sent=get(path.join(engine,'fan-replies1209.json'))[n];if(sent?.status==='verified')add(n,'已回读',sent.pt,sent.at)}
 const record=path.join(path.dirname(path.dirname(engine)),'chat-'+n+'.txt');if(!scope&&fs.existsSync(record)){const t=fs.readFileSync(record,'utf8').trim().split('ROSIMEIRE LACERDA DOS SANTOS').slice(1).map(x=>x.trim().split('\n')[0]).filter(x=>/[áéíóã]|Oi[,!]|tudo bem/i.test(x));if(t.length)add(n,'本地会话',t.at(-1))}
 if(h.prior)add(n,'上次联系',h.prior);if(h.text)add(n,h.status==='sent'?'已回读':'历史触达',h.text,h.at)
 p.touch=h;p.logs=log.filter((x,i)=>log.findIndex(y=>y.body===x.body)===i)
 p.valid=p.orders.filter(x=>x.valid).length;p.settled=p.orders.filter(x=>x.status==='已结算'&&x.valid).length
 p.stages=[...new Set(p.samples.map(x=>x.stage))]
 p.contact=['pending','uncertain'].includes(h.status)?'回执待核':p.logs.length?'已联系':h.status==='missing'?'未找到会话':h.status==='blocked'?'无法发送':'待核实'
 p.tier=p.op.tier||(p.profile.partnership==='close'&&!p.valid?'归档':p.settled>=3?'长期候选':p.valid?'继续合作':p.profile.partnership==='retain'?'其他品类':'观察')
 const phase=p.stages.find(x=>x!=='待审核')
 p.sentSample=p.stages.some(x=>['已发货','处理中','已完成'].includes(x))
 const next=({'待发货':'已通过，等发货','已发货':'等签收，核对颜色和型号','处理中':p.profile.url?'查看作品和挂车情况':'确认拍摄进度，收作品链接','已完成':'核看作品表现，评估复投'})[phase]
 p.next=p.op.next||(p.watch?.reply?p.watch.reply.reason||'核对新回复':p.watch?.systemOnly?'平台提示等回复，勿再催促':p.watch?.match&&p.stages.includes('待审核')?'暂缓 · 等达人确认机型或拍摄计划':'')||(p.tier==='归档'?'结束本次合作，等适配新品':'')||(['pending','uncertain','error','missing','inspect'].includes(h.status)?h.next:'')||next||p.approval?.next||h.next||p.profile.decisionNext||p.profile.note||(p.contact!=='已联系'?'核实会话':p.stages.includes('处理中')?'跟进作品':p.valid?'讨论下一次合作':'等回复')
 }
 const pictureOCR=Object.values(data('picture-ocr')),images=data('picture-notes'),imageReadings=data('image-readings'),dataPicks=data('creative-review'),tags=data('tags'),assessments=data('assessment'),cat=data('catalog',[]),waiting=new Set((runs.review||[]).filter(x=>['manual','held'].includes(x[1])).map(x=>x[0]))
 const norm=t=>String(t||'').normalize('NFC').replace(/\s+/g,' ').trim().toLowerCase()
 function identify(r){
 const exact=cat.filter(y=>y.pid&&(r.pid?r.pid===y.pid:r.title===y.title));const set=exact.length||r.pid?exact:cat.filter(y=>y.pid&&norm(r.title)===norm(y.title))
 if(set.length===1){r.pid=set[0].pid;r.sku=r.sku||set[0].sku}
 }
 for(const p of siblings.values()){p.tags=tags[p.n]||[];p.samples.forEach(identify)}
 for(const p of map.values()){
 for(const r of [...p.samples,...p.orders]){
 identify(r)
 if(r.pid&&fs.existsSync(path.join(engine,'media',r.pid+'.jpg')))r.img='/media/'+r.pid
 if(r.content&&fs.existsSync(path.join(engine,'media',r.content+'.jpg')))r.cover='/media/'+r.content
 }
 p.tags=tags[p.n]||[];p.works=works[p.n]||[];p.tracking=track(p,contentRows)
 const advice=assessments[p.n],open=p.samples.filter(s=>s.stage==='待审核')
 if(advice&&open.length&&open.map(s=>s.pid).sort().join(',')===advice.key){
 p.advice=advice
 p.next=advice.reason
 }
 if(checks[p.n]&&p.samples.some(x=>x.source?.includes('单独核实')))p.next=p.profile.decisionNext||p.next
 if(p.thread?.afterReply&&Date.parse(p.thread.at)>Date.parse(inbox.at)&&p.thread.rows.findLast(x=>x.side!=='system')?.side==='out'&&platform.rows.includes(p.n)){
  platform.rows=platform.rows.filter(n=>n!==p.n)
  if(platform.count!=null)platform.count=Math.max(platform.rows.length,platform.count-1)
 }
 const preview=platform.rows.includes(p.n)&&inbox.rows.find(x=>x.n===p.n)
 if(preview?.preview){
 const original=preview.preview
 p.inboxPreview={text:original,zh:convert(original,p.n,translations),at:inbox.at}
 }
 const thread=p.thread?.rows||[]
 require('./context-zh.cjs').apply(thread,p.n,translations,edits)
 if(p.inboxPreview?.text){
 const last=thread.findLast(r=>r.side==='in'&&r.body)
 if(last?.zh&&last.body.trim()===p.inboxPreview.text.trim())p.inboxPreview.zh=last.zh
 }
 for(const it of pictureOCR.filter(x=>x.n===p.n)){
 const matches=thread.filter((x,i)=>x.side==='in'&&/^\[图片/.test(x.body)&&thread[i-1]?.body.trim().endsWith(it.before)&&(!it.time||x.time===it.time))
 if(matches.length===1)matches[0].imageMeaning=it.text
 }
 for(const t of thread)if(t.side==='in'&&t.pics?.length){const meaning=t.pics.map(u=>imageReadings[require('./chat-media.cjs').local(u)]).find(Boolean);if(meaning){t.imageMeaning=meaning;t.zh=meaning;t.pendingZh=false}}
 const note=images[p.n]
 if(note){
 const pos=thread.findIndex((x,i)=>x.side==='in'&&/^\[图片/.test(x.body)&&thread[i-1]?.body.includes(note.before))
 if(pos>=0){
 thread[pos].zh=note.text;thread[pos].pendingZh=false;thread[pos].imageMeaning=note.text
 }
 if(note.wait&&(!p.samples.length||open.length)){
 const at=thread.findIndex(x=>x.side==='out'&&x.body?.includes(note.wait))
 const newer=at>=0&&thread.slice(at+1).some(x=>x.side==='in')
 if(!advice||!advice.at||Date.parse(advice.at)<=Date.parse(note.at)){
 p.next=newer?'已收到新反馈，核实创作想法后评估样品':'已发粉色桌搭 Brief，等达人回应创作想法后评估样品'
 p.advice={decision:'C',sku:open.map(s=>s.sku||'').filter(Boolean).join(' / ')||'等创作反馈',reason:p.next}
 }
 }
 }
 const done=resolved[p.n]
 if(done?.key&&done.key===p.advice?.key&&p.advice.decision==='B'&&thread.some(x=>x.side==='out'&&x.body?.includes(done.notice))){
 p.advice={...p.advice,decision:'D',reason:done.reason};p.next=done.reason
 }
 if(open.length&&p.advice?.decision!=='D'){
 const flow=require('./creative-flow.cjs').assess(thread,open.map(x=>x.sku))
 p.creative=flow
 const human=discussionPick(p,dataPicks[p.n],open,flow)
 const key=open.map(s=>s.pid).sort().join(',')
 if(human?.key===key){flow.stage=human.stage;flow.override=true;if(human.reason){p.advice={key,decision:'A',sku:open.map(s=>s.sku).join(' / '),reason:human.reason};flow.draft=require('./creative-flow.cjs').draft(flow)}}
 if(human?.key!==key&&flow.stage!=='等带货经历回复'&&!p.draftReview&&!waiting.has(p.n))p.creative.draft=require('./creative-flow.cjs').draft(flow)
 const ready=flow.stage==='作品待人工核对'||flow.stage==='创意待审核'
 if(ready&&!['H','B'].includes(p.advice?.decision)&&!['H','B','D'].includes(p.approval?.decision)){
 p.advice={decision:'A',key,sku:open.map(x=>x.sku).join(' / '),reason:flow.link?'同类作品待人工核实归属与数据':'首次尝试，已交流 Brief 和拍摄想法，待人工审核'}
 }else if(p.advice?.decision==='A'&&!ready&&human?.key!==key)p.advice={...p.advice,decision:'C',reason:flow.stage+' · '+p.advice.reason}
 if(p.advice?.decision==='A')p.next=p.advice.reason;else if(!p.approval?.decision)p.next=flow.stage
 }
 const inbound=thread.some(x=>x.side==='in'&&x.body)
 if(thread.some(x=>x.side==='out'))p.contact='已联系'
 p.communication=p.draftReview?'待回复':p.contact==='无法发送'||p.contact==='未找到会话'?'联系不上':waiting.has(p.n)?'待回复':p.contact==='已联系'?'等待达人回复':'联系待核实'
 if(p.watch&&thread.length){
 const i=thread.findLastIndex(x=>x.side==='out'&&p.touch.text&&x.body.includes(p.touch.text))
 if(i>=0){const m=thread.slice(i+1).findLast(x=>x.side==='in');if(m)p.watch.reply={preview:m.body,at:p.thread.at}}
 }
 }
 const by=states=>names(events.filter(e=>states.includes(e.status)).map(e=>e.name))
 const manual=names(drafts.map(x=>x.handle)),skip=by(['skip','spam']),issues=by(['read-error','uncertain','pending','error','checking','queued','recheck']),followup=by(['manual','needs-review','changed','todo']),done=by(['seen','duplicate','outbound','applied','video','unchanged','not-inbound'])
 const why=Object.fromEntries(events.filter(x=>safe(x.name)).map(x=>[x.name,require('./audit.cjs').why(x)]))
 const missing=checked.filter(n=>!index.has(n))
 for(const n of missing)why[n]='缺处理事件，需复核'
 for(const p of map.values())if(followup.includes(p.n))p.communication='待回复';else if(issues.includes(p.n))p.communication='回执待核'
 const unresolved=platform.count!=null?platform.rows:names([...manual,...issues,...missing,...followup])
 const receiptPending=names((history.receipts||[]).filter(x=>included(x.name)&&['pending','identity'].includes(x.result)).map(x=>x.name))
 for(const n of receiptPending)if(map.has(n))map.get(n).communication='回执待核'
 for(const n of unresolved){const p=map.get(n);if(p)p.communication='待回复';why[n]=p?.inboxPreview?.zh||'平台未回复'}

 const recentReceipts=[]
 for(const p of map.values()){
 const snap=history.snapshots?.[p.n]
 if(!snap||Date.parse(snap.at)<=Math.max(Date.parse(inbox.at)||0,Date.parse(audit.end)||0)||receiptPending.includes(p.n))continue
 const last=snap.messages?.findLast(x=>x.side!=='system')
 if(last?.side!=='out'||!last.body||snap.failed||snap.draft||!snap.selected)continue
 if(!p.thread?.rows?.findLast(x=>x.side!=='system')?.body?.includes(last.body))continue
 if(p.thread.rows.findLast(x=>x.side!=='system').side!=='out')continue
 p.communication='等待达人回复'
 recentReceipts.push(p.n)
 }
 const priorReplies=checked.filter(n=>{
 const p=map.get(n),last=p?.thread?.rows?.findLast(x=>x.side!=='system'),ev=index.get(n)
 return last?.side==='out'&&(['outbound','seen'].includes(ev?.status)||ev?.status==='skip'&&/已核实最新为我方|已有发送回执|店铺已回复/.test(ev.reason||''))
 })
 for(const n of priorReplies)why[n]='之前已回复 · '+(why[n]||'已有店铺回执')
 if(platform.complete)for(const p of map.values())if(!unresolved.includes(p.n)&&p.communication==='待回复')p.communication=p.contact==='已联系'?'等待达人回复':'联系待核实'
 const verifiedManual=reviewRows.filter(r=>r.status==='sent'&&r.receipt&&Date.parse(r.at)>=Date.parse(audit.start||0)&&!receiptPending.includes(r.handle)&&map.get(r.handle)?.thread?.rows?.findLast(t=>t.side!=='system')?.side==='out').map(r=>r.handle)
 for(const n of verifiedManual)why[n]='人工核稿后已发，回执已核'
 const replied=names([...verifiedManual,...recentReceipts,...sentNames,...priorReplies,...(history.receipts||[]).filter(x=>x.result==='confirmed'&&checked.includes(x.name)).map(x=>x.name)]).filter(n=>(!unresolved.includes(n)||recentReceipts.includes(n)))
 const noReply=names([...skip,...done]).filter(n=>!unresolved.includes(n)&&!replied.includes(n))
 const unanswered=platform.count!=null?platform.rows:names([...unresolved,...checked.filter(n=>!replied.includes(n)&&!noReply.includes(n))])
 for(const n of unanswered)why[n]=map.get(n)?.draftReview?.topic||why[n]||'缺少处理结果，需核对'
 if(recentReceipts.length&&platform.count!=null){
 for(let i=unanswered.length-1;i>=0;i--)if(recentReceipts.includes(unanswered[i]))unanswered.splice(i,1)
 platform.count=unanswered.length+(inbox.missing||0)
 }
 const meter=audit.brief?.usage??(newer?null:usage)
 const tokenCount=Number.isFinite(meter?.[0])?meter[0]:Array.isArray(audit.usage)&&audit.usage.every(u=>Number.isFinite(u?.input_tokens)&&Number.isFinite(u?.output_tokens))?audit.usage.reduce((t,u)=>t+u.input_tokens+u.output_tokens,0):null
 const latestUsage=scope?null:data('last-meter',null)
 const followFocus=data('follow-focus',{}),shipments=data('sample-follow',{})
 const reviews=new Set([...manual,...waiting])
 const inboxReview=data('inbox-review',null),answers=data('review-answers')
 const reviewed=new Map((inboxReview?.items||[]).map(i=>[i.n,i]))
 if(inboxReview?.extra)reviewed.set(inboxReview.extra.n,inboxReview.extra)
 const lastDecision=new Map()
 for(const row of Object.values(seen)){
 if(row?.handle&&row.status&&row.at&&(!lastDecision.has(row.handle)||Date.parse(row.at)>Date.parse(lastDecision.get(row.handle).at)))lastDecision.set(row.handle,row)
 }
 for(const p of map.values()){
 require('./creator-tags.cjs').annotate(p)
 const e=index.get(p.n),last=p.thread?.rows?.findLast(x=>x.side!=='system')
 const prev=lastDecision.get(p.n)
 if(prev?.status==='manual'&&last?.side==='in'&&!p.reviewReason)p.reviewReason=prev.reason||'新情况待复核'
 if(e?.status==='manual'&&last?.side==='in')p.reviewReason=e.reason||'新问题或未识别意图'
 if(p.creative?.stage==='图片待核'||last?.side==='in'&&last.body?.includes('[图片')&&!last.imageMeaning)p.reviewReason='图片待核'
 if(p.creative?.link&&!require('./shipment-follow.cjs').reviewedReference(p,shipments[p.n])&&!(p.advice?.decision==='A'&&p.works.some(w=>w.verified&&w.author===p.n&&[w.original,w.url].includes(p.creative.link))))p.reviewReason='核实作品与商品'
 require('./approved-policy.cjs').review(p)
 require('./creator-policy.cjs').annotate(p)
 require('./creator-policy-24.cjs').annotate(p)
 require('./shop-priority.cjs').prioritize(p)
 const focus=followFocus[p.n]
 if(focus){
 p.fastFollow=!!focus.urgent
 if(focus.tag&&!p.tags.includes(focus.tag))p.tags.unshift(focus.tag)
 if(!p.advice&&focus.hint)p.next=focus.hint
 }
 if(holds.has(p.n))p.reviewReason=holds.get(p.n)
 if(p.reviewReason){reviews.add(p.n);if(p.creative&&!p.creative.override)delete p.creative.draft}
 if(reviews.has(p.n))p.reviewReason||=p.draftReview?.topic||'人工校对中'
 const assessment=reviewed.get(p.n)
 if(assessment)p.auditNote={zh:assessment.zh,next:assessment.next,at:assessment.at||inboxReview.at}
 // A recorded next step applies only to the same reply and sample state.
 if(assessment?.sentAnchor && assessment.next && last?.side==='out' && !reviews.has(p.n)
    && !unanswered.includes(p.n) && !receiptPending.includes(p.n) && !p.draftReview
    && (!p.advice || p.advice.decision==='C') && p.communication==='等待达人回复'
    && assessment.sentAnchor===require('./panel-question.cjs').anchor(p.thread.rows)
    && assessment.sampleState===JSON.stringify(p.samples.map(t=>[t.pid,t.stage]).sort())){
   p.next=assessment.next
   if(p.creative && assessment.waitingFor && !p.creative.override){
    p.creative.stage=assessment.waitingFor
    delete p.creative.draft
   }
 }
 if(reviews.has(p.n))p.question=require('./panel-question.cjs').question(p,assessment,answers)
 if(p.stages.includes('待审核'))p.auditGroup=require('./creator-policy-24.cjs').group(p)
 for(const t of p.thread?.rows||[])if(t.pics?.length){
 t.pics=t.pics.filter(u=>/^https:\/\/[a-z0-9.-]+\.(?:tiktokcdn\.com|tiktokcdn-us\.com|ibyteimg\.com)\//i.test(u)).map(require('./chat-media.cjs').local)
 if(t.pics.length&&t.body?.startsWith('[图片'))t.body=''
 }
 }
 require('./creator-policy.cjs').groupAccounts(siblings.size?new Map([...map,...siblings]):map,groups)
 for(const [name,entry] of Object.entries(shipments))if(map.has(name))require('./shipment-follow.cjs').apply(map.get(name),entry)
 const priorDetails=new Set((pendingOnly?recentPending:raw).reused||[])
 const salesShots=data('sales-shots',{})
 const coverTypes=data('classified-covers',{}),notes123=data('official-review',{}),top=data('top-three',{}),{needed}=require('./panel-top.cjs')
 for(const p of map.values()){
  if(priorDetails.has(p.n))p.sampleDetailsCached=true
  const cached=top[p.n],detail=p.creatorDetail?.n===p.n?p.creatorDetail:null
  const rank=require('./panel-top.cjs').rank,official=rank(detail?.videos||[])
  const superseded=detail?.rankingStatus==='empty'&&Date.parse(cached?.previousAt||cached?.at)<=Date.parse(detail.at)
  const useCache=!superseded&&cached?.videos?.length&&(!official.length||Date.parse(cached.previousAt||cached.at)>=Date.parse(detail.at))
  const videos=rank(useCache?cached.videos:official).filter(v=>/^\d{16,22}$/.test(v.id)).map(v=>{
   const facts=official.find(y=>y.id===v.id),extra=cached?.videos?.find(y=>y.id===v.id)
   const media=path.join(engine,'media',v.id)
   const has=ext=>fs.existsSync(media+ext)&&fs.statSync(media+ext).size>0
   return {...extra,...facts,...v,cover:has('.jpg')?'/media/'+v.id:has('.jpg.webp')?'/covers/'+v.id:null,local:has('.mp4')?'/top-video/'+v.id:null}
  })
  if(videos.length||cached){const saved=videos.filter(v=>v.local).length
   p.topVideos={...cached,at:useCache?cached.at:detail?.at||cached?.at,videos,saved,complete:saved===videos.length&&videos.length===3}
  }
  p.reviewHold=blockedNames.has(p.n)
  p.draftOnly=draftOnlyNames.has(p.n)
 if(detail)for(const v of detail.videos||[])if(coverTypes[v.id]?.n===p.n)v.checkedType=coverTypes[v.id]
 }
 require('./product-track.cjs').attach(map.values(),data('product-track'),seen,Date.now(),blockedNames)
 for(const p of map.values()){
 if(Object.hasOwn(salesShots,p.n))p.salesShots=Object.values(salesShots[p.n])
 const sent=p.tracks.filter(t=>t.stage==='已发货'&&/^(BXG|TG)-/.test(t.sku))
 const latest=p.thread?.rows?.findLast(r=>r.side!=='system')
 if(!p.reviewHold&&sent.length&&latest?.side==='out'&&/先核实本人梯子视频和数据|^核实作品与商品$/.test(p.reviewReason||'')&&p.creative?.stage==='先跟进获批款'){
  reviews.delete(p.n);delete p.question;delete p.reviewReason
  p.next=sent.map(t=>t.sku).join(' / ')+' 已发货 · 等签收后跟进实际拍摄，其他申请保留原状态'
 }
 p.showcase=require('./panel-control.cjs').showcase(p.thread?.rows)
 p.detailEligible=!!require('./official-policy.cjs').canRead(p)
 if(p.detailEligible&&needed(p,top))p.topQueued=true
 if(p.creatorDetail?.schema===2&&p.creatorDetail.n===p.n)require('./official-review.cjs').attach(p,notes123)
 require('./workflow-view.cjs').classify(p,receiptPending)
 if(p.creatorDetail?.similar)delete p.creatorDetail.similar
 }
 if(scope)return {pendingAt:pendingOnly?recentPending.at:(raw.pendingAt||raw.at),at:raw.at,contentAt:content.at,people:[...scope].map(n=>map.get(n)).filter(Boolean),report:{receiptPending,unanswered:unanswered.filter(included)}}
 return {pendingAt:pendingOnly?recentPending.at:(raw.pendingAt||raw.at),sampleLive:data('live-counts',null),contentAt:content.at,report:{inboxReview,reviews:[...reviews].sort((a,b)=>Number(!!map.get(b)?.fastFollow)-Number(!!map.get(a)?.fastFollow)),batchReceipt:data('batch-receipt',null),platform,receiptPending,latestUsage,replied,noReply,unanswered,tokenCount,note:audit.note,scan:audit.count??scan,sent:sentNames.length,usage:newer?audit.brief?.usage:usage,start:audit.start||start,pending,why,issues,followup,done,missing,sources:audit.sources,stats:audit.stats,checked,sentNames,manual,skip,previous:prior?.at,newNames:prior?[...map.values()].filter(p=>p.stages.includes('待审核')&&!old.has(p.n)).map(p=>p.n):null},watchAt:watch.inboxAt||watch.at,at:raw.at,counts:raw.counts,warning:raw.warning,csv:base.length,finance:extra.at,people:[...map.values()],inbox,sync:data('status')}
}
module.exports={build,data,orders,samples,csv,safe}

