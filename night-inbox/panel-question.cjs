'use strict'
const {createHash}=require('node:crypto')
function question(p,item,answers){
 const msgs=p.thread?.rows?.filter(t=>t.side!=='system')||[]
 const last=msgs.at(-1)
 const reason=p.reviewReason||'待核对'
 const changed=item&&Date.parse(p.thread?.at)>Date.parse(item.at)&&item.anchor&&anchor(msgs)!==item.anchor
 const use=item?.question&&!changed&&!p.draftReview
 const question=use?item.question:changed?'有新消息，原处理方向是否还适用？':p.draftReview?'本条草稿是否符合最新沟通？':reason+'，接下来如何处理？'
 const options=use?item.options:p.draftReview&&!changed?['保留草稿，等整批核准','退回改稿','暂缓跟进']:['核对最新资料，准备针对性回复','先补充证据或询问达人','暂缓跟进']
 const id=hash([p.n,anchor(msgs),p.advice?.key,p.draftReview?.pt,question,options])
 const saved=Object.hasOwn(answers,id)?answers[id].choice:null
 return {id,question,options,summary:use?item.zh:(last?.side==='in'?(last.imageMeaning||last.zh||last.body||'图片待核'):reason),choice:saved}
}
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const anchor=msgs=>hash(msgs.filter(t=>t.side!=='system').slice(-3).map(t=>[t.side,t.body?.trim(),t.pics?.length||0]))
function candidate(p,x){
 const q=p?.question
 return q&&p.n===x.n&&x.id===q.id&&Number.isInteger(x.choice)&&x.choice>=0&&x.choice<q.options.length?
 {n:p.n,choice:x.choice,question:q.question,answer:q.options[x.choice],at:new Date()}:null
}
module.exports={question,anchor,candidate}
