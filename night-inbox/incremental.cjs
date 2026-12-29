'use strict'
const text=s=>String(s||'').replace(/\s+/g,'')
const has=(p,stages)=>p.stages?.some(s=>stages.includes(s))||p.samples?.some(s=>stages.includes(s.stage))
function changed(p){
 const last=p.thread?.rows?.at(-1),preview=p.inboxPreview
 return !!preview?.text&&(!last||text(preview.text)!==text(last.body)&&!(Date.parse(p.thread.at)>=Date.parse(preview.at)))
}
function chat(p,retry=false){
 if(retry||changed(p))return true
 if(p.thread?.full&&p.thread.rows?.length)return false
 return !!(p.inboxPreview||p.communication==='待回复'||has(p,['待审核','待发货','已发货','处理中']))
}
function allowed(p){
 return !p.reviewHold&&!!(p.detailEligible||has(p,['已发货','处理中'])&&changed(p))
}
function detail(p,now=Date.now()){
 const d=p.creatorDetail
 return allowed(p)&&!(d?.schema===2&&d.n===p.n&&now-Date.parse(d.at)<86400000)
}
function inboxCandidate({selected,held,spam,forced,cached}){
 return !!(selected&&!held&&!spam&&(forced||!cached))
}
module.exports={chat,allowed,detail,changed,inboxCandidate}
