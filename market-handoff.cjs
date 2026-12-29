'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),z=require('node:zlib')
const root=path.resolve(process.env.TK_MARKET_ROOT||path.join(require('node:os').homedir(),'Documents','TK-Market'))
const read=f=>fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')
const json=f=>JSON.parse(read(f))
const hash=s=>crypto.createHash('sha256').update(s).digest('hex')
const ids={BR:22,MX:23,US:24,index:26}
const fail=message=>{throw Error(message)}
const base='https://chiqileike13.github.io/codex-TK/'
const registry=path.join(root,'reports.json')
function directory(){
 const reports=json(registry)
 const files=Object.entries(ids).map(([c,id])=>{
  const x=reports.find(r=>r.id===id)
  if(!x||x.platform!=='tk'||(c!=='index'&&x.country!==c))fail('报告编号与站点不符 '+id)
  const f=path.resolve(root,x.file)
  if(!f.startsWith(root+path.sep)||path.basename(f)!==c+'.html')fail('报告路径不符 '+id)
  return path.dirname(f)
 })
 if(new Set(files).size!==1)fail('报告目录不一致')
 return files[0]
}
const anchor=/^const PAYLOAD = (\{[^\r\n]*\});$/m
const parse=html=>JSON.parse(html.match(anchor)?.[1]||fail('缺少可解析的 PAYLOAD'))
const embed=(html,d)=>html.replace(anchor,()=> 'const PAYLOAD = '+JSON.stringify(d).replaceAll('<','\\u003c')+';')
const siteKeys=['BR','MX','US']
const url=c=>base+'?'+(c==='index'?'':'site='+c+'&platform=tk&')+'r='+ids[c]
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
function validate(d,c){
 if(!Number.isInteger(d.poolVersion)||d.poolVersion<19||d.project?.country!==c||!d.portableSnapshotId||!Array.isArray(d.products)||!d.products.length)fail(c+' 无效版本、站点或空池')
 const keys=new Set()
 for(const p of d.products){
  if(typeof p.id!=='string'||!/^\d{16,22}$/.test(p.id)||keys.has(p.id)||p.country!==c||!p.market19?.src)fail(c+' 商品ID重复、错站或缺少来源')
  for(const k of ['salesMonth','sales28','sales7','totalSales'])if(p[k]!=null&&(!Number.isSafeInteger(p[k])||p[k]<0))fail(c+' 销量无效 '+k)
  if(p.salesMonth==null&&p.market19.video==null)fail(c+' 缺少月销和视频榜来源')
  keys.add(p.id)
 }
 for(const k of ['manualReviews','strongCompetitors'])for(const id of Object.keys(d[k]||{}))if(!keys.has(id))fail(c+' 孤立审核记录')
 for(const x of d.fmResearch?.records||[])if(!keys.has(String(x.id)))fail(c+' 孤立 FastMoss 记录')
}
function preserve(old,d,c){
 if(!old)return
 if(old.schemaVersion!==d.schemaVersion||old.project.country!==c||old.project.productSlug!==d.project.productSlug||old.portableSnapshotId!==d.portableSnapshotId||old.poolVersion>d.poolVersion)fail(c+' 版本回退或项目、编辑存储键不匹配')
 const map=new Map(d.products.map(p=>[p.id,p]))
 for(const p of old.products){
  const x=map.get(p.id)
  if(!x)fail(c+' 商品丢失，已停止同步')
  if(p.manualReviewOriginal&&!x.manualReviewOriginal)x.manualReviewOriginal=p.manualReviewOriginal
 }
 for(const key of ['manualReviews','strongCompetitors','layoutEditsV32018','manualPlanV32016']){
  if(!old[key]||Array.isArray(old[key]))continue
  d[key]??={}
  for(const [id,v] of Object.entries(old[key])){
   if(!Object.hasOwn(d[key],id)){d[key][id]=v;continue}
   const incoming=d[key][id]
   if(eq(incoming,v))continue
   if(key==='manualReviews'){
    const last=x=>x.history?.at(-1)?.time||''
    if(last(v)===last(incoming))fail(c+' 审核记录同时间冲突')
    const [a,b]=last(v)>last(incoming)?[incoming,v]:[v,incoming]
    const history=[...new Map([...a.history,...b.history].map(h=>[JSON.stringify(h),h])).values()].sort((x,y)=>x.time.localeCompare(y.time))
    d[key][id]={...a,...b,fields:{...a.fields,...b.fields},groups:{...a.groups,...b.groups},history}
   }else if(key==='strongCompetitors'&&incoming.updatedAt>v.updatedAt)continue
   else fail(c+' '+key+' 存在冲突，请先合并原编辑')
  }
 }
 for(const k of ['financeV318','settlementLedger','manualPlanV32016']){
  if(old[k]!=null&&d[k]==null)d[k]=old[k]
 }
 const beforeChannels=new Map((d.channelSnapshots||[]).map(x=>[String(x.productId),x]))
 for(const x of old.channelSnapshots||[])if(!beforeChannels.has(String(x.productId)))(d.channelSnapshots??=[]).push(x)
 const existing=new Set((d.fmResearch?.records||[]).map(x=>String(x.id)))
 for(const x of old.fmResearch?.records||[])if(!existing.has(String(x.id)))fail(c+' FastMoss 记录缺失')
}
function summary(d){
 let top=new Map(),vol=0,fresh=0,count=0
 for(const x of d.products){
  if(x.salesMonth==null)continue
  count++;vol+=x.salesMonth;if(x.listingDate>='2026-11-01')fresh+=x.salesMonth
  let name=x.rawSourceRecord?.商品类目||x.categoryL3||'待核';top.set(name,(top.get(name)||0)+x.salesMonth)
 }
 return {total:d.products.length,count,vol,fresh,coverage:d.fmResearch?.records?.length||0,top:[...top].map(([name,sales])=>({name,sales})).sort((a,b)=>b.sales-a.sales).slice(0,3)}
}
const summaryRE=/^const (summaries19|data)=(\[.*?\])(?=,fmt=|\r?$)/m
function updateSummary(html,stats){
 const m=html.match(summaryRE)
 if(!m)fail('未找到 V19 三站汇总，请先升级适配器')
 const rows=JSON.parse(m[2])
 if(rows.length!==3||!siteKeys.every(c=>rows.some(x=>x.c===c)))fail('跨站汇总站点不符')
 for(const x of rows){
  const item=stats[x.c]
  if(x.total===item.total&&x.count===item.count&&x.vol===item.vol&&x.fresh===item.fresh&&x.coverage===item.coverage&&eq(x.top,item.top))continue
  Object.assign(x,item)
 }
 return html.replace(summaryRE,()=> 'const '+m[1]+'='+JSON.stringify(rows).replaceAll('<','\\u003c'))
}
const pretty=x=>JSON.stringify(x,null,2)+'\n'
function atomic(file,content){
 const temp=file+'.'+crypto.randomUUID()+'.tmp'
 fs.writeFileSync(temp,content,{flag:'wx'})
 fs.renameSync(temp,file)
}
const schema={format:1,identity:'project.country + products[].id (string)',version:'poolVersion / schemaVersion / portableSnapshotId',fields:{
 'products':'全量商品，按站点和长字符串 ID 去重','products[].sourceUrl':'FastMoss 链接','products[].tiktok':'TikTok 商品页','products[].matchedSearchTerms':'搜索词','products[].market19.src':'榜单与排名','products[].market19.video':'视频榜销量，独立统计','products[].salesMonth':'2026 年 11 月商品销量，缺测保留 null','products[].sales7 / sales28 / totalSales':'实测近 7 天、28 天、累计，不从月销折算','products[].tagGroups':'六维标签','fmResearch.records':'按 id 关联原始快照，含渠道、达人、直播、视频、投流及 voc.text','manualReviews':'按商品 ID 的人工审核和 history，应用优先于原始标签','strongCompetitors':'强竞品标记','facts16':'HTML 内的 TK 历史采样和评论，不属于 PAYLOAD。媒体和模板在 HTML 中独立保留'}}
const categoryNames={'1':'case','3':'ladder'}
const categorySlugs={'1':'br_tablet_notebook_case_l2_20261130','3':'br_ladder_fastmoss_deep_20261125_snapshot'}
const categorySchema={format:1,identity:'reportId + project.country + products[].id (string)',version:'htmlVersion / schemaVersion / portableSnapshotId / revision',fields:{
 'products':'完整商品和原始证据，按报告独立保存','products[].sales7 / sales28 / totalSales':'近7天、28天、历史累计，缺测保留 null','products[].tagGroups':'品类规格','channelSnapshots':'渠道快照','creatorRecords':'达人明细','videoAnalysis':'视频（有数据时）','manualReviews':'人工编辑与历史','strongCompetitors':'强竞品','financeV318':'利润与SKU配置，云草稿独立加载'}}
function validateCategory(d,c){
 if(d.project?.country!=='BR'||d.project.productSlug!==categorySlugs[c]||!d.portableSnapshotId||d.schemaVersion!=='V3.19.0'||!Array.isArray(d.products)||!d.products.length)fail(c+' 品类、版本或商品池错误')
 const keys=new Set()
 for(const x of d.products){
  if(typeof x.id!=='string'||!/^\d{16,22}$/.test(x.id)||keys.has(x.id)||x.country!=='BR')fail(c+' 商品 ID 无效、重复或错站')
  for(const k of ['sales7','sales28','totalSales'])if(x[k]!=null&&(!Number.isSafeInteger(x[k])||x[k]<0))fail(c+' 无效销量 '+k)
  keys.add(x.id)
 }
 for(const k of ['manualReviews','strongCompetitors'])for(const id of Object.keys(d[k]||{}))if(!keys.has(id))fail(c+' 孤立审核记录')
}
function protectCategory(a,b,c){
 for(const key of ['market','platform'])if(a.project[key]!==b.project[key])fail(c+' 编辑命名空间变更')
 for(const k of ['channelSnapshots','creatorRecords','creatorProfiles','originalCreatorRecords','channelSnapshotArchive']){
  if(Array.isArray(a[k])&&(!Array.isArray(b[k])||a[k].length>b[k].length))fail(c+' 缺少证据 '+k)
 }
 if(a.videoAnalysis?.rows?.length>(b.videoAnalysis?.rows?.length||0))fail(c+' 视频记录缺失')
 if(!eq(a.financeV318?.products?.map(x=>x.sku),b.financeV318?.products?.map(x=>x.sku)))fail(c+' 财务SKU变化，请先核对独立云编辑')
}
function makeHandoff({ids,siteKeys,directory,url,validate,category=false}){
function ensure(){
 try{return run('check')}
 catch(e){
  if(!e.message.includes('已变动，请先执行 sync'))throw e
  run('sync')
  return run('check')
 }
}
function run(mode='check',from){
 const dir=directory(),loc=f=>path.join(dir,f),mf=loc('manifest.json'),prev=fs.existsSync(mf)?json(mf):null
 if((mode==='check'||(category&&mode!=='apply'))&&!prev)fail('缺少交接清单')
 const writable=['sync','apply'].includes(mode)
 if(!writable&&mode!=='check')fail('仅支持 check / sync / apply / online')
 if(mode==='apply'&&!from)fail('apply 需要构建目录')
 const lock=loc('.handoff.lock')
 if(category&&!prev&&[...siteKeys.map(c=>c+'.json'),'.handoff'].some(f=>fs.existsSync(loc(f))))fail('品类交接清单缺失，拒绝覆盖')
 if(writable)fs.writeFileSync(lock,String(process.pid),{flag:'wx'})
 else if(fs.existsSync(lock))fail('交接进行中')
 try{
 if(mode==='check'){
  for(const c of Object.keys(ids)){
   const x=prev.sites[c]
   if(x.reportId!==ids[c]||x.html!==c+'.html'||hash(fs.readFileSync(loc(c+'.html')))!==x.htmlSha256)fail(c+' HTML 已变动，请先执行 sync')
   if(c!=='index'&&(x.json!==c+'.json'||hash(fs.readFileSync(loc(c+'.json')))!==x.jsonSha256))fail(c+' JSON 已变动，请先执行 sync')
  }
  if(fs.existsSync(lock)||json(mf).revision!==prev.revision)fail('交接期间发生变化，请重试')
  return prev
 }
 const stat={},changes=new Map(),originals=new Map(),snap={},sites={},htmls={}
 const record=f=>{const text=read(loc(f));originals.set(f,hash(text));return text}
 for(const c of siteKeys){
  const h=c+'.html',j=c+'.json',old=prev?.sites[c],html=record(h),raw=category&&!prev?null:record(j),a=parse(html),b=raw===null?a:JSON.parse(raw)
  const hc=hash(html)!==old?.htmlSha256,jc=raw===null||hash(raw)!==old?.jsonSha256
  validate(a,c)
  
  if(mode==='apply'&&(!category||prev)&&(!old||hc||jc))fail(c+' 共享文件已变化，请先同步再构建')
  if(old&&hc&&jc&&(category||!eq(a,b)))fail(c+' HTML 与 JSON 双向冲突，停止写入')
  let d=old&&jc?b:a
  if(old)validate(d,c)
  if(old){
   if(!/^[a-f0-9]{64}$/.test(old.jsonSha256))fail('无效基线哈希')
   const good=JSON.parse(z.gunzipSync(fs.readFileSync(loc('.handoff/'+old.jsonSha256+'.gz'))))
   if(hash(JSON.stringify(good))!==old.payloadSha256)fail(c+' 基线损坏')
   if(category)protectCategory(good,d,c)
   preserve(good,d,category?'BR':c)
  }else if(!category)preserve(b,d,c)
  let template=html
  if(mode==='apply'){
   const name=category?categoryNames[c]:c
   template=read(path.join(from,name+'.html'))
   const built=parse(template)
   if(!eq(json(path.join(from,name+'.json')),built))fail(c+' 构建 HTML 与 JSON 不一致')
   if(!eq(built,d))fail(c+' 构建数据过期或不一致')
  }
  validate(d,c)
  if(category){
   for(const anchor of ['id="market-view19"','id="market19-shell"','id="finance-v318"','const CHANNEL_STORAGE_KEY','const REVIEW_KEY'])if(!template.includes(anchor))fail(c+' 新版模板缺失 '+anchor)
  }else if(!template.includes('id="facts16"')||!template.includes('id="studio16"')||!template.includes('id="app16"'))fail(c+' 缺失网页或历史证据区')
  const bytes=JSON.stringify(d)
  snap[c]=bytes
  htmls[c]=eq(parse(template),d)?template:embed(template,d)
  if(raw===null||!eq(b,d))changes.set(j,bytes+'\n')
  if(category){
   sites[c]={reportId:ids[c],country:'BR',platform:'tk',url:url(c),html:h,json:j,viewVersion:'V19',schemaVersion:d.schemaVersion,project:d.project.productSlug,storageId:d.portableSnapshotId,products:d.products.length,sales28:d.products.reduce((n,p)=>n+(p.sales28??0),0),channels:d.channelSnapshots.length,manualReviews:Object.keys(d.manualReviews||{}).length,jsonSha256:hash(changes.get(j)??raw),payloadSha256:hash(bytes)}
   continue
  }
  stat[c]=summary(d)
  sites[c]={reportId:ids[c],url:url(c),html:h,json:j,poolVersion:d.poolVersion,schemaVersion:d.schemaVersion,project:d.project.productSlug,storageId:d.portableSnapshotId,products:stat[c].total,monthlyProducts:stat[c].count,monthlySales:stat[c].vol,manualReviews:Object.keys(d.manualReviews||{}).length,fastmoss:stat[c].coverage,jsonSha256:hash(changes.get(j)??raw),payloadSha256:hash(bytes)}
 }
 if(!category){
 const idx=record('index.html')
 htmls.index=mode==='apply'?read(path.join(from,'index.html')):idx
 }
 for(const c of Object.keys(ids)){
  const h=c+'.html',html=category?htmls[c]:updateSummary(htmls[c],stat),sha=hash(html)
  if(hash(html)!==originals.get(h))changes.set(h,html)
  if(c!=='index')sites[c].htmlSha256=sha
  else sites.index={reportId:ids.index,url:url('index'),html:h,htmlSha256:sha}
 }
 const changed=Object.keys(sites).filter(c=>!eq(sites[c],prev?.sites[c]))
 if(!changed.length&&!changes.size&&prev)return prev
 if(!writable)fail('清单或跨站汇总不匹配')
 const timestamp=new Date().toISOString(),revision=crypto.randomUUID()
 const manifest={format:1,htmlVersion:category?'V19':'V'+Math.max(...siteKeys.map(c=>sites[c].poolVersion)),updatedAt:timestamp,revision,previous:prev?.revision||null,sites}
 const dirBak=loc('.handoff/'+revision)
 fs.mkdirSync(dirBak,{recursive:true})
 for(const c of siteKeys){
  const file=loc('.handoff/'+sites[c].jsonSha256+'.gz')
  if(!fs.existsSync(file))atomic(file,z.gzipSync(snap[c],{level:1}))
 }
 changes.set('schema.json',pretty(category?categorySchema:schema))
 changes.set('DATA_GUIDE.md',read(path.join(__dirname,category?'market-categories.md':'market-handoff.md')))
 const log=loc('CHANGELOG.md')
 changes.set('CHANGELOG.md',(fs.existsSync(log)?read(log):'# 市场报告交接记录\n')+'\n- '+timestamp+' '+revision+' '+mode+' '+(changed.join(', ')||'修复文件')+' · '+siteKeys.map(c=>c+' '+sites[c].products+' 条').join(' / ')+'\n')
 changes.set('manifest.json',pretty(manifest))
 for(const [file,sha] of originals)if(hash(read(loc(file)))!==sha)fail('同步期间文件被修改 '+file)
 for(const file of changes.keys())if(fs.existsSync(loc(file)))fs.copyFileSync(loc(file),path.join(dirBak,file))
 const written=[]
 try{
  for(const [file,text] of changes){atomic(loc(file),text);written.push(file);if(read(loc(file))!==text)fail('回读不一致 '+file)}
 }catch(err){
  for(const f of written.reverse()){
   const backup=path.join(dirBak,f)
   if(fs.existsSync(backup))atomic(loc(f),fs.readFileSync(backup))
   else fs.unlinkSync(loc(f))
  }
  throw err
 }
 return manifest
 }finally{if(writable)fs.unlinkSync(lock)}
}
return {run,ensure,directory,root,ids,siteKeys,parse,embed,updateSummary,summary,hash,read}
}
const power=makeHandoff({ids,siteKeys,directory,url,validate})
const categories=makeHandoff({ids:{1:1,3:3},siteKeys:Object.keys(categoryNames),directory:()=>path.join(root,'source'),url:c=>base+'?site=BR&platform=tk&r='+c,validate:validateCategory,category:true})
module.exports={...power,categories}
function cli(){
 const [mode='check',from]=process.argv.slice(2).filter(x=>x!=='--categories')
 const groups=process.argv.includes('--categories')?[categories]:[power]
 if(['ensure','check'].includes(mode)&&groups[0]===power&&fs.existsSync(path.join(categories.directory(),'manifest.json')))groups.push(categories)
 for(const h of groups){
  const m=mode==='ensure'?h.ensure():h.run(mode,from)
  console.log(m.htmlVersion,m.revision,m.updatedAt)
  for(const c of h.siteKeys)console.log(c,m.sites[c].products,m.sites[c].monthlySales??m.sites[c].sales28,m.sites[c].htmlSha256.slice(0,12))
 }
}
module.exports.cli=cli
if(require.main===module){
 try{cli()}catch(e){console.error(e.message.slice(0,160));process.exitCode=1}
}
