function merge(u,r){
 const all=new Map()
 for(const [source,rows] of [['未读',u],['未回复',r]])for(const x of rows){
 const prev=all.get(x.name)
 all.set(x.name,{...x,sources:[...(prev?.sources||[]),source],rowBadge:x.unread??null,unread:!!(prev?.unread||source==='未读')})
 }
 return {rows:[...all.values()],count:all.size,counts:{unread:u.length,unanswered:r.length}}
}
function snap(v,n){
 const r=v.rows.find(x=>x.name===n)
 return {at:new Date(),present:!!r,stamp:r?.stamp||null,unread:v.unreadCount===0?false:r?.unread??null,rowBadge:r?.unread??null,unreadTotal:v.unreadCount??null,selected:v.selected.includes(n),draft:!!v.draft,failed:v.fail,messages:v.top===n||v.profile===n?v.msgs.map(x=>({side:x.side,platformId:x.platformId||null,platformTime:x.time||null,body:x.body,image:x.image,...(x.pics?.length?{pics:x.pics}:{})})):[]}
}
function why(x){return x.reason||x.error||({skip:'本条无新问题',outbound:'末条为我方消息',spam:'推广信息',applied:'已申请，不重复引导',video:'作品链接已登记',held:'规则冲突或明确暂停，需复核',pending:'待回读',uncertain:'回执不确定，禁止重发',changed:'上下文变动，待核对',sent:'已回读',manual:'待重新判断',seen:'该条已处理',unchanged:'同账号时间及预览相同'})[x.status]||'待复核'}
function bad(r){return ['uncertain','changed','pending','read-error','checking','queued'].includes(r.status)||!!r.error}
function stats(r){const a=r.events||[],count=f=>a.filter(f).length;return {total:r.count,listed:r.handles?.length,opened:count(x=>x.afterOpen),readConfirmed:count(x=>x.beforeOpen?.unread===true&&(x.finalUnread===false||x.afterOpen?.unread===false)),unreadCovered:count(x=>x.beforeOpen?.sources?.includes('未读')),unansweredCovered:count(x=>x.beforeOpen?.sources?.includes('未回复')),handled:count(x=>!bad(x)&&!['manual','held'].includes(x.status)),exceptions:count(bad),unprocessed:Math.max(0,(r.count||0)-a.length),sent:count(x=>x.status==='sent'),attempts:count(x=>x.attempt),review:count(x=>['manual','held'].includes(x.status))}}
module.exports={merge,snap,why,bad,stats}