'use strict'
const fs=require('fs'),path=require('path')
const digest=s=>require('node:crypto').createHash('sha256').update(s).digest('hex')
const ticket=(n,pt,reason)=>({n,at:new Date(),action:'read-only',replyHash:digest(pt),reason})
const covered=(record,rows)=>!record.replyHash||rows.some(r=>r.side==='out'&&typeof r.body==='string'&&digest(r.body)===record.replyHash)
function historyBody(x){
 // Card text is live. Always keep the latest card in the returned history.
 if(x.pics?.length&&/^免费样品申请\n(?:待审核|已取消|已过期|已拒绝|已通过|已发货|处理中|内容处理中|已完成|待发货)\n免费样品\n[^\n]+\n[^\n]+\nR\$ [\d.,]+\n赚 R\$ [\d.,]+(?:\n同意\n拒绝)?$/.test(x.body)){
  return x.body.split('\n').slice(2,5).join('\n')+'\n[application]'
 }
 if(x.pics?.length&&/^[^\n]+\n赚 R\$ [\d.,]+\n已售 [\d,.]+ 件R\$ [\d.,]+\n[\d.,]+% 佣金率$/.test(x.body))return x.body.split('\n')[0]+'\n[product]'
 // Only the platform-rendered price under the free sample badge can float.
 if(x.side==='out'&&x.pics?.length&&/^免费样品\n[^\n]+\nID:\d{15,23}\n\d+个商品(?:\nR\$ \d+(?:\.\d{3})*,\d{2})+$/.test(x.body))return x.body.replace(/\nR\$ [\d.,]+/g,'\nR$ [price]')
 if(x.side!=='out'||!x.pics?.length||!/(?:^[\w.]{0,64}|\s)Oi!\s*Somos da ANBIUX\b/i.test(x.body||''))return x.body
 return x.body.replace(/\n点击查看完整图片$/,'').replace(/(\n免费样品\nR\$\s*)\d+(?:\.\d{3})*,\d{2}(?=\n|$)/g,'$1[price]')
}
function merge(old,rows,full){
 const result=joinHistory(old,rows,full)
 if(!old?.rows?.length||result.rows===rows)return result
 // History matching can retain older rows to preserve cards or images. Their relative
 // times belong to the previous snapshot. Refresh only the exact live suffix.
 const kept=result.rows.slice()
 let i=kept.length-1,j=rows.length-1
 while(i>=0&&j>=0){
  const prev=kept[i],live=rows[j]
  if(prev.side==='system'){i--;continue}
  if(live.side==='system'){j--;continue}
  if(prev.side!==live.side||prev.body!==live.body)break
  if(live.time&&live.time!==prev.time)kept[i]={...prev,time:live.time}
  i--;j--
 }
 return {...result,rows:kept}
}
function joinHistory(old,rows,full){
 if(!old?.rows?.length)return {rows,full:!!full}
 const key=x=>[x.side,historyBody(x),(x.pics||[]).map(s=>s.split('?')[0].replace(/^https:\/\/[a-z0-9.-]+\.(tiktokcdn\.com|ibyteimg\.com|tiktokcdn-us\.com)\//i,'$1/'))].join('|')
 if(full&&rows.length>=old.rows.length&&old.rows.every((x,j)=>key(x)===key(rows[j])))return {rows,full:true}
 for(let i=Math.min(old.rows.length,rows.length);i>0;i--){
  if(i===1&&full&&old.full&&old.rows.length>1&&(!rows[0].body||rows[0].body.trim().length<8||rows[0].side==='system'))break
  if(old.rows.slice(-i).every((x,j)=>key(x)===key(rows[j]))){
   return {rows:old.rows.slice(0,-i).concat(rows),full:!!old.full||!!full&&i===old.rows.length}
  }
 }
 // TikTok may hide a system notice or report a complete 20-message tail.
 // A unique ordered pair of actual chat messages is required for this fallback.
 const real=a=>a.map((x,j)=>({key:key(x),j})).filter(({j})=>a[j].side!=='system')
 const a=real(old.rows),b=real(rows)
 for(let n=Math.min(a.length,b.length);n>=2;n--){
  if(!a.slice(-n).every((x,j)=>x.key===b[j].key))continue
  const pair=b.slice(0,n)
  const unique=list=>list.filter((_,i)=>pair.every((x,j)=>x.key===list[i+j]?.key)).length===1
  if(!unique(a)||!unique(b))break
  if(full&&n===a.length&&b[n-1].j>=old.rows.length-1)return {rows,full:true}
  const trailing=old.rows.slice(a.at(-1).j+1),additional=rows.slice(b[n-1].j+1)
  const shelf=r=>r.side==='system'&&r.body==='商品已添加到橱窗'&&!r.pics?.length
  let shared=0
  if(trailing.length&&trailing.every(shelf)){
   while(shared<trailing.length&&shared<additional.length&&shelf(additional[shared])&&
    (!trailing[shared].time||!additional[shared].time||trailing[shared].time===additional[shared].time))shared++
  }
  return {rows:old.rows.concat(additional.slice(shared)),full:!!old.full}
 }
 // A lazy image may render as a placeholder until it scrolls into view.
 // Only align a complete shared prefix with two independent text anchors.
 const lazy=x=>x.body==='[图片 · 请在 TikTok 查看原图]'&&!x.pics?.length
 const photo=x=>!x.body&&x.pics?.length
 // A page boundary may hide the original invitation. Keep the stored prefix
 // and require an unambiguous contiguous suffix, including the last real turn.
 if(old.full&&a.length>=3&&b.length>=3&&(lazy(rows[b[0].j])||photo(rows[b[0].j]))){
  for(let start=1;start<=a.length-3;start++){
   const tail=a.slice(start)
   if(tail.length>b.length)continue
   const matches=(x,y)=>x.side===y.side&&(key(x)===key(y)||lazy(x)&&photo(y)||lazy(y)&&photo(x))
   if(!tail.every(({j},k)=>matches(old.rows[j],rows[b[k].j])))continue
   const anchors=new Set(tail.filter(({j},k)=>!lazy(old.rows[j])&&old.rows[j].body?.length>=8&&key(rows[b[k].j])===key(old.rows[j])).map(x=>x.key))
   if(anchors.size<2||[a,b].some(list=>[...anchors].some(k=>list.filter(x=>x.key===k).length!==1)))continue
   const kept=old.rows.slice()
   tail.forEach(({j},k)=>{if(lazy(kept[j])&&photo(rows[b[k].j]))kept[j]=rows[b[k].j]})
   return {rows:kept.concat(rows.slice(b[tail.length-1].j+1)),full:true}
  }
 }
 // The top of a supposedly complete chat may arrive a page late. Keep its
 // earlier invitation only when the entire old sequence has a unique match.
 if(full&&old.full&&rows.length>old.rows.length){
  const anchors=new Set(old.rows.filter(x=>x.side!=='system'&&!lazy(x)&&x.body?.length>=8).map(key))
  if(anchors.size>=2){
   const offsets=[]
   for(let i=0;i<=rows.length-old.rows.length;i++){
    if(old.rows.every((x,j)=>{
     const y=rows[i+j]
     return x.side===y.side&&(key(x)===key(y)||photo(x)&&lazy(y)||lazy(x)&&photo(y))
    }))offsets.push(i)
   }
   if(offsets.length>1)throw Error('gap')
   if(offsets[0]>0){
    const kept=rows.slice()
    old.rows.forEach((x,j)=>{if(photo(x)&&lazy(kept[offsets[0]+j]))kept[offsets[0]+j]=x})
    return {rows:kept,full:true}
   }
  }
 }
 if(old.full&&a.length>1&&b.length>=a.length){
  const kept=old.rows.slice(),anchors=new Set()
  const linked=a.every(({key:k,j},i)=>{
   const left=old.rows[j],right=rows[b[i].j]
   if(left.side!==right.side)return false
   if(k===b[i].key){
    if(historyBody(left)!==left.body&&left.body!==right.body)kept[j]=right
    if(photo(left)&&photo(right)&&full)anchors.add(k)
    if(!lazy(left)&&left.body?.length>=8)anchors.add(k)
    return true
   }
   // IM may paint the last pending request before its product has loaded.
   // Only enrich an empty card at the same position in two complete snapshots.
   if(full&&i===a.length-1&&a.length===b.length&&anchors.size>=2&&
      left.side==='in'&&!left.pics?.length&&left.body==='免费样品申请\n待审核\n免费样品\n-\n赚'&&
      right.pics?.length===1&&/^免费样品申请\n待审核\n免费样品\n(?!-\n)[^\n]+\n[^\n]+\nR\$ [\d.]+,\d{2}\n赚 R\$ [\d.]+,\d{2}\n同意\n拒绝$/.test(right.body)&&
      a.slice(0,i).every((prior,q)=>prior.key===b[q].key)){
    kept[j]=right
    return true
   }
   // A creator can return the shop's own live campaign. Verify both copies
   // for each snapshot and require the same original card before the reply.
   if(full&&left.side==='in'&&left.pics?.length&&/^免费样品\n[^\n]+\nID:\d{15,23}\n\d+个商品\n/.test(left.body)){
    const echoed=(row,prior)=>prior.side==='out'&&row.body===prior.body&&key({...row,side:'out'})===key(prior)
    if(a.slice(0,i).some((p,q)=>p.key===b[q].key&&echoed(left,old.rows[p.j])&&echoed(right,rows[b[q].j]))){
     kept[j]=right
     return true
    }
   }
   if(lazy(left)&&photo(right)){kept[j]=right;return true}
   if(i===0&&full&&left.side==='out'&&lazy(right)&&left.pics?.length&&/^免费样品\n[^\n]+\nID:\d{15,23}\n\d+个商品\n/.test(left.body))return true
   if(left.side==='out'&&!!left.pics?.length!==!!right.pics?.length){
    const intro=x=>String(x.body||'').replace(/点击查看完整图片/g,'').replace(/\s+/g,'')
    const [short,long]=[intro(left),intro(right)].sort((x,y)=>x.length-y.length)
    if(/Oi!Somosda/i.test(short)&&long.startsWith(short)){
     if(full&&short.length>=60&&/^[\w.]+Oi!SomosdaANBIUX/i.test(short))anchors.add(short)
     if(right.pics?.length&&intro(right).length>=intro(left).length&&/Oi!SomosdaANBIUX/i.test(short))kept[j]=right
     return true
    }
   }
   return photo(left)&&lazy(right)
  })
  if(linked&&anchors.size>=2)return {rows:kept.concat(rows.slice(b[a.length-1].j+1)),full:true}
 }
 if(full&&rows.length>old.rows.length&&!old.full)return {rows,full:true}
 throw Error('gap')
}
function sync(br,n,pt,shop,io){
 if(typeof br?.threadRead!=='function'||!pt||!shop||!/^[-\w.]{1,64}$/.test(n))return false
 try{
  const {engine,read,atomic,wait}=io||require('./inbox.cjs')
  const {extract}=require('./panel-thread.cjs')
  const dir=path.join(engine,'threads'),f=path.join(dir,n+'.json'),retry=path.join(engine,'reply-sync-retry',n+'.json')
  const valid=v=>v?.br&&v.shop===shop&&v.top===n&&v.profile===n&&!v.draft&&!v.fail
  let reason='receipt-not-visible'
  for(let i=0;i<3;i++)try{
   if(i)wait(450*i)
   if(!valid(br.get())){reason='identity-changed';break}
   const shot=br.threadRead('('+extract.toString()+')()')
   if(!valid(br.get())||!shot?.rows?.some(x=>x.side==='out'&&(x.body===pt||x.body?.endsWith('\n'+pt))))continue
   const record=merge(fs.existsSync(f)?read(f):null,shot.rows,shot.full)
   fs.mkdirSync(dir,{recursive:true})
   atomic(f,{n,at:new Date(),afterReply:true,...record})
   require('./chat-media.cjs').enqueue(n,record.rows,engine)
   if(fs.existsSync(retry))fs.unlinkSync(retry)
   return true
  }catch(e){reason=e.message==='gap'?'gap':'read-failed'}
  fs.mkdirSync(path.dirname(retry),{recursive:true})
  atomic(retry,ticket(n,pt,reason))
 }catch{}
 return false
}
module.exports={merge,sync,ticket,covered,historyBody}
