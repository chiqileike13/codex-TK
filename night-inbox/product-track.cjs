'use strict'
const num=require('./ladder-review.cjs').number,creative=require('./creative-flow.cjs')
const evidence=require('./progress-evidence.cjs')
const fields=['意愿','型号','创意','反馈','多拍','双向交流','同类出单','无同类视频','已核最佳视频','暂停或冲突','经验','已核作品','已核战绩','履约']
const key=(n,s)=>JSON.stringify([n,String(s.pid||''),s.sku||''])
// Product-scoped acknowledgement of one previously discussed scene, including its occurrence.
function sceneKey(rows,i){
 if(!Number.isInteger(i)||rows[i]?.side!=='in'||!rows[i].body)return null
 return require('./reliability.cjs').digest(rows.slice(0,i+1).filter(r=>r.side==='in').map(r=>r.body))
}
function reviewedEvidence(source,record,rows){
 if(!source?.values.暂停或冲突||!record?.reviewedScene||record.reviewedScene!==sceneKey(rows,source.proof?.暂停或冲突?.[1]))return source
 const values={...source.values},proof={...source.proof}
 delete values.暂停或冲突
 delete proof.暂停或冲突
 return {...source,values,proof}
}
function validate(v){
 if(!v||typeof v!=='object'||Array.isArray(v))return false
 return Object.entries(v).every(([k,x])=>fields.includes(k)?typeof x==='boolean':['units','gmv','bestLikes'].includes(k)?Number.isFinite(x)&&x>=0&&(k==='gmv'||Number.isSafeInteger(x)):k==='videos'&&Array.isArray(x)&&x.length<=3&&x.every(row=>Array.isArray(row)&&row.length===2&&row.every(y=>y===null||Number.isSafeInteger(y)&&y>=0)))
}
function score(v,fan,avg,ladder){
 let lo=0,hi=0
 function give(n,max){lo+=n??0;hi+=n??max}
 give(fan>=(ladder?100000:50000)||avg>=(ladder?2000:1000)?25:fan==null||avg==null?null:0,25)
 function scale(n,steps){give(n==null?null:steps.filter(([min])=>n>=min).at(-1)?.[1]||0,steps.at(-1)[1])}
 const med=i=>{const a=(v.videos||[]).map(r=>r[i]).sort((a,b)=>a-b);return !a.length||a.includes(null)?null:(a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2}
 scale(med(0),[[100,2],[500,5],[2000,8],[5000,10]])
 scale(med(1),[[11,3],[51,6],[101,10]])
 scale(v.units,[[1,5],[3,12],[10,20],[30,25]])
 scale(v.gmv,[[Number.MIN_VALUE,2],[500,5],[2000,8],[5000,10]])
 for(const k of ['意愿','创意','反馈','多拍'])give(v[k]==null?null:v[k]?5:0,5)

 const level=n=>n>=80?'S':n>=60?'A':n>=40?'B':'C'
 return {lo,hi,level:level(lo)===level(hi)?level(lo):'待核'}
}
function gate(p,s,v,f,rows,single,blocked){
 const pending=s.stage==='待审核',ladder=f.family==='梯子'||/梯|escada/i.test(s.title||'')
 const fans=num(p.fans)??num(s.followers),avg=evidence.commerce(p)
 const routes=[],official=require('./official-policy.cjs').evaluate(p,ladder?'梯子':f.family)
 if(official.pass)routes.push('官方带货能力五项达标')
 if(v.已核作品!==false&&official.related.some(x=>x.likeCount>=100))routes.push('本人官方同类视频 ≥100 赞')
 if(fans>=(ladder?100000:50000)||avg>=(ladder?2000:1000))routes.push('账号达标')
 const match=w=>w.verified===true&&w.author===p.n&&w.url&&(w.category===(ladder?'梯子':f.family==='Mac'?'MacBook保护壳':f.family==='iPad'?'iPad保护壳':'__unknown')||!!s.pid&&w.pid===s.pid)
 if(v.已核作品!==false&&((p.works||[]).some(w=>match(w)&&w.likes>=100)||v.已核作品&&v.videos?.some(r=>r[1]>=100)))routes.push('本人同类视频 ≥100 赞')
 const incoming=rows.filter(r=>r.side==='in').map(r=>r.body||'')
 const none=ladder&&incoming.some(body=>/\b(?:ainda n[aã]o tive (?:a )?oportunidade de (?:gravar|filmar)|nunca (?:gravei|filmei|divulguei)|n[aã]o tenho v[ií]deos?) (?:sobre |de |com )?escadas?\b/i.test(body))
 if(none&&v.无同类视频==null)v.无同类视频=true
 const supplied=(p.works||[]).filter(w=>w.verified===true&&w.author===p.n&&Number.isSafeInteger(w.likes)&&w.likes>500&&[w.original,w.url,w.canonical].some(url=>url&&incoming.some(body=>body.split(/\s+/).includes(url))))
 if(!official.related.length&&v.无同类视频===true&&!v.已核作品&&!(p.works||[]).some(match)&&(supplied.length||v.已核最佳视频===true&&v.bestLikes>500))routes.push('无同类视频，本人提供作品 >500 赞'+(supplied.length?' · '+supplied.map(w=>w.likes).join(' / ')+' 赞':''))
 if(v.已核战绩!==false&&(v.同类出单||v.已核战绩&&v.units>=1))routes.push('同类成交 ≥1 件')
 const conflict=!!(blocked||p.creative?.stage==='暂停联系'||f.stage==='暂停联系'||/冲突|矛盾|暂停联系|人工暂停|款式不符|信息不符/.test([p.reviewReason,p.creative?.stage,p.profile?.note].join(' '))||['B','H','D','C'].includes(p.approval?.decision)&&p.approval?.platform==='待审核'||['D','H'].includes(p.advice?.decision)||v.暂停或冲突||v.意愿===false)
 const checks={'当款待审核':pending&&!!(s.pid&&s.sku),'实质双向交流':v.双向交流===true,'型号适配':v.型号===true,'当款 Brief':!!f.brief,'具体拍法':v.创意===true,'无冲突或暂停':!conflict}
 const progress=Object.keys(checks).filter(k=>!checks[k])
 // A low posting rate is a disclosure flag, independent of eligibility.
 if(pending&&!routes.length)progress.push('账号未达标或待核，可补同类作品、成交；无同类作品可补本人任意作品')
 return {official,checks,progress,routes,conflict,recommended:!progress.length,reason:routes.join(' / ')}
}
function attach(people,db,seen,now=Date.now(),locks=new Set()){
 const sent=new Map()
 for(const x of Object.values(seen))if(x.status==='sent'&&x.reply&&Date.parse(x.at)>(Date.parse(sent.get(x.handle)?.at)||0))sent.set(x.handle,x)
 for(const p of people){
 const rows=p.thread?.rows||[],last=rows.findLast(x=>['in','out'].includes(x.side)),e=sent.get(p.n)
 const unique=new Map(p.samples.map(s=>[key(p.n,s),s]))
 if(!unique.size)unique.set(key(p.n,{}),{stage:'待确认商品'})
 p.tracks=[]
 const inferredTurns=evidence.correlate(rows,[...unique.values()].filter(x=>x.sku))
 for(const [id,s] of unique){
 const record=db[id]||{},v={...record.values},f=creative.assess(rows,[s.sku||'']),single=unique.size===1&&!!f.family&&p.creative?.family===f.family
 const expired=now-Date.parse(record.at)>=30*86400000
 if(expired)for(const k of ['units','gmv','bestLikes','已核最佳视频','videos','已核作品','已核战绩','操作','结果','场景','特写','讲解'])delete v[k]
 const source=reviewedEvidence(inferredTurns.get(s),record,rows),inferred=[]
 if(source&&s.stage==='待审核'&&!v.暂停或冲突){
  for(const [k,value] of Object.entries(source.values)){
   // A previously uncompleted step may now have an explicit, SKU-bound answer.
   // Never clear a refusal, a product mismatch or a conflict based on inference.
   const turn=source.proof?.[k]?.[1]
   const completed=['创意','双向交流'].includes(k)&&value===true&&v[k]===false&&
    turn===rows.findLastIndex(r=>r.side==='in')&&source.proof[k][0]===turn&&
    require('./workflow-view.cjs').platformTime(rows[turn]?.time,p.thread?.at)>Date.parse(record.at)&&!record.audit?.sceneReview
   if(k==='暂停或冲突'||['意愿','型号'].includes(k)&&value===false||v[k]==null||completed){v[k]=value;inferred.push(k)}
  }
 }
 const materialPending=s.stage==='待审核'&&!!source?.materialPending
 if(materialPending&&v.型号!==false)delete v.型号
 const applicationExpired=s.stage==='待审核'&&Number.isFinite(s.expiresAt)&&s.expiresAt<=now
 const pending=s.stage==='待审核'&&!applicationExpired,brief=!!f.brief
 const states={'合作意愿':v.意愿,'商品':!!(s.pid&&s.sku),'型号':v.型号,'Brief':brief,'拍摄创意':v.创意,'带货经历':v.经验??(single&&(f.first||f.prior)||undefined),'作品核查':v.已核作品,'战绩核查':v.已核战绩,'已申请':s.stage==='待确认商品'?undefined:true,'人工已批':['待发货','已发货','处理中','已完成'].includes(s.stage)||undefined,'履约':v.履约}
 const points=score(v,num(p.fans)??num(s.followers),evidence.commerce(p),f.family==='梯子'||/梯|escada/i.test(s.title||''))
 const {official,checks,progress,routes,recommended,reason,conflict}=gate(p,applicationExpired?{...s,stage:'已过期'}:s,v,f,rows,single,locks.has(p.n))
 const valuable=routes.length||p.priorityEvidence||p.priority||p.valid>0||points.lo>=60||num(p.fans)>=(f.family==='梯子'?100000:50000)||num(p.avg)>=(f.family==='梯子'?2000:1000)||v.意愿&&v.创意
 const stale=!!(!conflict&&pending&&progress.length&&valuable&&last?.side==='out'&&e&&last.body?.endsWith(e.reply)&&now-Date.parse(e.at)>=48*3600000&&p.creative?.stage!=='暂停联系'&&v.意愿!==false)
 for(const k in states)states[k]??=null
 p.tracks.push({applicationExpired,materialPending,expiresAt:s.expiresAt,inferred,proof:source?.proof,filled:record.filled||[],official:{rate:Number.isFinite(official.rate)?official.rate:null,summary:official.summary,priority:official.priority,risk:official.risk,pass:official.pass,related:official.related.length},audit:record.audit,id,sku:s.sku,pid:s.pid,stage:s.stage,states,points,stale,progress,recommended,checks,routes,reason,values:v,at:record.at||'',expired,fields})
 }
 const open=p.tracks.filter(t=>t.stage==='待审核'),ok=open.filter(t=>t.recommended)
 if(open.length){
 const decision=ok.length?'A':(p.advice?.decision==='A'||!p.advice?'C':p.advice.decision)
 const list=ok.length?ok:open
 const reason=list.map(t=>t.sku+' · '+(t.recommended?t.reason:t.progress.join(' / '))).join('；')
 p.advice={...p.advice,decision,sku:list.map(t=>t.sku).join(' / '),key:list.map(t=>t.pid).sort().join(','),reason}
 p.next=reason
 if(ok.length&&p.creative)delete p.creative.draft
 }
 }
}
function advance(n,samples,rows,db,item={},works=[]){
 const open=samples.filter(s=>s.n===n&&s.stage==='待审核')
 const matched=evidence.correlate(rows,samples.filter(s=>s.n===n&&s.sku))
 for(const [s,source] of matched)matched.set(s,reviewedEvidence(source,db[key(n,s)],rows))
 const values=s=>({...matched.get(s)?.values,...db[key(n,s)]?.values})
 const primary=open.filter(s=>!matched.get(s)?.materialPending&&values(s).型号&&values(s).双向交流)
 const s=open.length===1?open[0]:primary.length===1?primary[0]:null
 if(!s?.sku)return '核对商品'
 const v=values(s),f=creative.assess(rows,[s.sku])
 if(v.暂停或冲突||matched.get(s)?.values.暂停或冲突||matched.get(s)?.values.意愿===false)return '人工或等待'
 if(!f.family||/暂停|图片|待人工|等创意|等带货/.test(f.stage))return '人工或等待'
 if(v.意愿===false||v.型号===false)return '人工或等待'
 const prev=rows.findLast(x=>x.side==='out')?.body||''
 if(matched.get(s)?.materialPending)return prev.includes('?')?'人工或等待':'核对商品'
 if(!f.brief&&v.型号===true&&v.双向交流===true)return '补当款Brief'
 if(/\?/.test(prev)&&/a3404|modelo|ipad|gravar|mostrar|experi|link|divulg/i.test(prev))return '人工或等待'
 const incoming=rows.filter(x=>x.side==='in').map(x=>x.body).join(' ')
 if(!v.型号&&f.family!=='梯子'&&!(f.family==='Mac'?/a3404/i:/a16|10ª geração/i).test(incoming))return '核对型号'
 if(f.family==='梯子'&&!v.型号&&!incoming.replace(/,/g,'.').includes(s.sku.split('-')[1]||'未知'))return '核对商品'
 if(!f.brief)return '补当款Brief'
 if(!v.创意){
  if(rows.some(r=>r.side==='out'&&/\b(?:que tal|como|onde|topa|ideia).{0,55}(?:grav|mostr|film|v[ií]deo).*\?/i.test(r.body)&&[s,undefined].includes(evidence.findTarget(require('./official-policy.cjs').norm(r.body).replace(/(\d),(\d)/g,'$1.$2'),open))))return '人工或等待'
  return '交流拍法'
 }
 if(gate({n,fans:item.followers,avg:item.avgViews,works},s,v,f,rows,true,false).routes.length)return '人工或等待'
 if(!item.officialChecked||item.officialRelated||works.length||v.已核作品||v.已核战绩||
    rows.some(r=>r.side==='in'?(r.image||r.pics?.length||/tiktok\.com\//i.test(r.body)):/me (?:mand|envi)|(?:link|print|vendas|melhor v[ií]deo).{0,55}\?/i.test(r.body)))return '人工或等待'
 if(v.无同类视频&&!v.已核最佳视频&&!f.link&&!rows.some(r=>r.side==='in'&&/tiktok\.com\//i.test(r.body))&&!/melhor v[ií]deo|mais curtidas|um v[ií]deo seu/i.test(prev))return '索取本人作品'
 if(!v.经验&&!f.first&&!f.prior&&!f.asked)return '询问同类经历'
 if(f.prior&&!f.link&&!v.已核作品)return '索取同类作品'
 return '人工或等待'
}
function advances(step,text){
 const tests={'索取本人作品':/melhor v[ií]deo|mais curtidas|um v[ií]deo seu/i,'核对商品':/produto|modelo|medida|qual/i,'核对型号':/modelo|a3404|ipad|neo|ajustes/i,'补当款Brief':/https?:/i,'交流拍法':/mostrar|video|vídeo|gravar|ideia|film/i,'询问同类经历':/experi|divulg|vendeu|promov/i,'索取同类作品':/link|vídeo|video/i}
 return tests[step]?.test(text)===true&&(step==='补当款Brief'||(text.match(/\?/g)||[]).length===1)
}
module.exports={gate,advance,advances,attach,score,validate,key,sceneKey}
