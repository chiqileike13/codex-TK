'use strict'
const i=require('./inbox.cjs'),{file}=require('./panel-sync.cjs'),fs=require('fs'),path=require('path'),cp=require('child_process')
function extract(withMedia=false){
 const text=document.body.innerText,lines=text.split('\n'),n=new URL(location.href).searchParams.get('cname'),k=lines.indexOf('GMV')
 if(!n||!lines.includes(n)||!withMedia&&(k<1||lines[k+2]!=='成交件数'))return null
 const cards=[...document.querySelectorAll('span')].filter(e=>e.innerText==='在TikTok查看视频'&&!e.childElementCount)
 const heading=[...document.querySelectorAll('*')].find(e=>e.innerText==='电商视频'&&!e.childElementCount)
 const videos=[],ranks={'热门':0,'电商':0}
 for(const el of cards){
 const type=!heading||(el.compareDocumentPosition(heading)&4)?'热门':'电商'
 const rank=++ranks[type]
 if(withMedia&&(type!=='电商'||rank>3))continue
 const row=el.closest('.flex-1')?.parentElement,img=row?.querySelector('img')
 if(!img)continue
 const a=row.innerText.split('\n').map(x=>x.trim()).filter(Boolean),j=a.findIndex(x=>x.startsWith('发布时间'))
 if(j<0)continue
 let source;let f=el[Object.keys(el).find(x=>x.startsWith('__reactFiber'))],id=''
 for(let j=0;f&&j<12;j++,f=f.return){let item=f.memoizedProps?.item;if(item?.itemId&&item.video){id=String(item.itemId);source=item;break}}
 if(!/^\d{16,22}$/.test(id))continue
 const extra=withMedia?{...(type==='电商'?{commerceRank:rank}:{hotRank:rank}),duration:source.video.duration,plays:source.playCount,likeCount:source.likeCount,media:source.video.video_infos?.[0]?.main_url,size:source.video.video_infos?.[0]?.size}:{} 
 const existing=videos.find(x=>x.id===id)
 if(existing){Object.assign(existing,extra);if(!existing.types.includes(type))existing.types.push(type);continue}
 const url='https://www.tiktok.com/@'+n+'/video/'+id
 videos.push({id,title:a.slice(0,j).join(' ')||'无标题',date:a[j].slice(5),views:a[j+1],likes:a[j+2],cover:img.src,url,types:[type],...extra})
 }
 // An empty section is meaningful only when the platform actually says so.
 const list=text.split('内容相似的达人')[0].split('\n').map(x=>x.trim()).filter(Boolean)
 const hot=list.indexOf('热门视频'),shop=list.indexOf('电商视频',hot+1)
 const rankEmpty=!cards.length&&hot>=0&&shop===hot+2&&list[hot+1]==='暂无热门视频'&&list[shop+1]==='暂无热门视频'&&
  !list.some(x=>/加载失败|加载中|网络异常|请稍后刷新|请求失败/.test(x))
 return {n,rankEmpty,...(withMedia?{cardCount:ranks.电商,commercePresent:!!heading}:{}),period:lines[k-1],gmv:lines[k+1],units:lines[k+3],videos}
}
function parse(s){
 const m=String(s).replace(/\s/g,'').match(/^R\$([\d.]+(?:,\d+)?)(mil|mi|万)?$/i)
 if(!m)return null
 const amount=Number(m[1].replaceAll('.','').replace(',','.'))*({mil:1000,mi:1e6,'万':10000}[m[2]?.toLowerCase()]||1)
 return Number.isFinite(amount)?Math.round(amount*100)/100:null
}
function run(){
 const c=i.read(i.engine+'/local.json'),cli=(...a)=>JSON.parse(cp.execFileSync(c.cli,['page',a[0],'--store-id',c.store,...a.slice(1)],{windowsHide:true,timeout:30000})).data.data
 const db=fs.existsSync(file('detail-stats'))?i.read(file('detail-stats')):{}
 let count=0
 for(const tab of cli('list').pages){
 const u=new URL(tab.url),n=u.searchParams.get('cname')
 if(u.origin!=='https://seller-br.tiktok.com'||u.pathname!=='/affiliate/creator/detail'||u.searchParams.get('shop_id')!==c.shop||!n||!/^\w[\w.]{0,62}$/.test(n)||!/^\d{15,23}$/.test(u.searchParams.get('cid')))continue
 const r=cli('exec','--target-id',tab.targetId,'--base64',Buffer.from('('+extract.toString()+')()').toString('base64')).result
 if(!r||r.n!==n||parse(r.gmv)==null||!/^\d+$/.test(r.units))continue
 r.amount=parse(r.gmv);r.units=Number(r.units);r.avg=r.units?Math.round(r.amount*100/r.units)/100:null
 r.at=new Date();r.detail=u.href
 for(const v of r.videos){
 const cover=v.cover;delete v.cover
 const f=path.join(i.engine,'media',v.id+'.jpg')
 if(!fs.existsSync(f)&&/^https:\/\/[\w.-]+\.tiktokcdn\.com\/[^"\r\n\\]+$/.test(cover)){
 const a=cp.spawnSync('curl.exe',['-fsS','--max-time','9','-K','-'],{input:'url = "'+cover+'"\n',maxBuffer:5000000,windowsHide:true})
 if(!a.status&&a.stdout[0]===255&&a.stdout[1]===216)fs.writeFileSync(f,a.stdout)
 }
 if(fs.existsSync(f))v.cover='/media/'+v.id
 }
 if(db[n]?.schema===2){count++;continue}
 if(!r.videos.length&&db[n]?.videos?.length)r.videos=db[n].videos
 db[n]=r;i.atomic(file('detail-stats'),db);count++
 console.log(n,r.units,r.amount,r.avg,r.videos.length,r.videos.filter(v=>v.cover).length)
 }
 if(!count)throw Error('请先在紫鸟打开巴西站达人详情并等页面加载完成')
}
module.exports={parse,extract}
if(require.main===module)run()
