'use strict'
const hours=3600000
function platformTime(text,anchor){
 if(!text||!anchor||!Number.isFinite(Date.parse(anchor)))return
 // Older messages switch from weekday labels to month/day in the BR inbox.
 const date=text.match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2}),?\s+(\d{1,2}):(\d\d)(?:\s*([AP]M))?$/i)
 if(date){
  const month='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(date[1].toLowerCase())
  if(+date[4]>59||+date[3]>(date[5]?12:23)||date[5]&&+date[3]<1)return
  const local=new Date(Date.parse(anchor)-3*hours)
  let year=local.getUTCFullYear()
  if(month>local.getUTCMonth()&&month-local.getUTCMonth()>6)year--
  const dt=new Date(Date.UTC(year,month,+date[2],date[5]?+date[3]%12+(/pm/i.test(date[5])?12:0):+date[3],+date[4]))
  if(dt.getUTCMonth()!==month||dt>new Date(+local+60000))return
  return +dt+3*hours
 }
 const m=text.match(/^(?:(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|昨天|今天|Yesterday|Today),?\s+)?(\d{1,2}):(\d\d)\s*(AM|PM)?$/i)
 if(!m)return
 const d=new Date(Date.parse(anchor)-3*hours),day=m[1]?.toLowerCase(),weekday='sunday monday tuesday wednesday thursday friday saturday'.split(' ').indexOf(day)
 d.setUTCDate(d.getUTCDate()-(weekday>=0?(d.getUTCDay()-weekday+7)%7:/昨天|yesterday/.test(day)?1:0))
 d.setUTCHours(m[4]?+m[2]%12+(/pm/i.test(m[4])?12:0):+m[2],+m[3],0,0)
 if(d.getTime()+3*hours>Date.parse(anchor)+60000)return
 return d.getTime()+3*hours
}
function classify(p,receipts=[],now=Date.now()){
 const rows=(p.thread?.rows||[]).filter(r=>['in','out'].includes(r.side)&&(r.body?.trim()||r.pics?.length))
 const last=rows.at(-1),body=last?.body||'',tracks=p.tracks||[],open=tracks.filter(t=>t.stage==='待审核')
 const fulfilled=(p.tracking||[]).find(t=>['在途','待发布'].includes(t.state))
 const same=(a,b)=>[a,b].every(s=>/^(TG|BXG)-/.test(s))||!!a&&!!b&&a.split('-')[0]===b.split('-')[0]
 const shipping=tracks.find(t=>['已发货','处理中','待发货'].includes(t.stage))
 const active=fulfilled||shipping
 const paused=active?open.filter(t=>same(t.sku,active.sku)):[]
 for(const t of paused){t.recommended=false;t.deferred=true}
 const yes=open.filter(t=>t.recommended)
 if(paused.length&&p.advice?.decision==='A')p.advice={...p.advice,decision:yes.length?'A':'C',sku:yes.map(t=>t.sku).join(' / ')}
 const noDevice=rows.some(r=>r.side==='in'&&/n[aã]o (?:tenho|possuo) (?:um )?ipad\b/i.test(r.body))
 const groundAck=rows.findLastIndex((r,i)=>{
  const prev=rows[i-1]
  return r.side==='in'&&prev?.side==='out'&&/chão/i.test(prev.body)&&/sem subir/i.test(prev.body)&&/^(?:estou )?aguardando(?: (?:vcs|vocês) (?:para |pra )?aprovar(?:em)?)?(?: então)?[!. ]*$/i.test(r.body?.trim()||'')
 })
 // The sample gate remains closed. A later risky proposal reopens the chat conflict.
 const groundWaiting=groundAck>=0&&!rows.slice(groundAck+1).some(r=>r.side==='in'&&/telhado|ultimo degrau|escalar o muro|laje|teste de (?:carga|peso)|aguentar|altura|rejeito|n[aã]o aceito/i.test(r.body))
 const safety=require('./creator-policy-24.cjs')
 const currentDanger=safety.repeatedRisk(rows)
 // A handled safety warning must not block an unrelated service question.
 // Do not change eligibility, product conflicts or a supervisor's pause.
 const warning=(p.thread?.rows||[]).findLastIndex(safety.safetyWarning)
 const addressed=t=>t.inferred?.includes('暂停或冲突')&&warning>t.proof?.暂停或冲突?.[1]
 const conflict=!!p.reviewHold||currentDanger||/身份不明|归属不明|资料矛盾|规则冲突/.test(p.reviewReason||'')||(warning<0&&/危险演示/.test(p.reviewReason||''))||tracks.some(t=>t.values?.暂停或冲突===true&&!addressed(t)&&!(noDevice&&/^IPAD/.test(t.sku)&&t.values.型号===false)&&!(groundWaiting&&/只接受地面展示/.test(t.audit?.note||'')))
 const inbound=!!p.inboxPreview||last?.side==='in'
 const wait=!inbound&&!conflict&&!receipts.includes(p.n)&&last?.side==='out'&&!!body.trim()&&!/^(免费样品|合作计划|https?:\/\/\S+$)/.test(body)&&!p.thread.failed
 const noPad=noDevice
 const latest=rows.findLastIndex(r=>r.side==='in')
 const asks=rows.slice(latest+1).filter(r=>r.side==='out'&&/\?|me avisa|me mande/i.test((r.body||'').replace(/^(?:oi|olá)[!, ]+tudo bem,? e voc[eê]\?\s*/i,'')))
 const first=asks[0],at=platformTime(first?.time,p.thread?.at)
 const rejected=!yes.length&&!active&&!inbound&&open.length>0&&(p.approval?.decision==='B'||p.profile?.caseReview?.priority==='暂缓推荐'||open.every(t=>t.values?.意愿===false||t.values?.已核作品===true&&t.values?.已核战绩===true&&!t.routes?.length&&t.checks?.['当款 Brief']&&t.checks?.具体拍法))
 const confirmed=active&&p.sampleFollow?.sku===active.sku&&(p.sampleFollow.due||p.sampleFollow.stage==='已跟进签收')
 const life=confirmed?'已签收待发布':fulfilled||shipping?.stage==='已发货'||shipping?.stage==='处理中'?'运输中':shipping?'已批准待发货':p.tracking?.some(t=>t.state==='已出单')?'已出单':p.tracking?.some(t=>t.published)?'已发布':''
 const waiting=!!(wait&&!active&&!rejected&&!yes.length&&!life&&asks.length)
 const reminded=asks.length>1||rows.slice(latest+1).some(r=>/passando (s[oó] )?pra|retomando|s[oó] pra lembrar/i.test(r.body))
 const due=!!(waiting&&!reminded&&at&&now-at>=48*hours&&asks.length===1&&p.thread.full&&!p.thread.draft&&p.thread.rows.at(-1)?.body===first.body)
 const focus=yes[0]||active||open.find(t=>noPad?/^MAC/.test(t.sku):t.checks?.型号适配)||open[0]
 const stage=conflict?'规则冲突':life|| (yes.length?'建议通过':rejected?'暂不推荐':waiting?'等待回复':inbound?'未回复':open.length?'待审核':'')
 const type=!stage?'暂无':conflict?'人工核实':life==='运输中'?(active?.stage==='处理中'?'核实签收':'等待签收'):life==='已签收待发布'?'拍摄跟进':life==='已批准待发货'?'等待发货':life?'作品复盘':yes.length?'主管审批':rejected?'新证据复评':waiting?(/macbook|ipad|a3404/i.test(body)?'确认设备':/pedidos|vendas/i.test(body)?'确认成交':'等待答复'):open.length>1&&!open.some(t=>t.checks?.型号适配)?'确认首选款':focus&&!focus.checks?.型号适配?'确认适配':focus&&!focus.checks?.['当款 Brief']?'产品 Brief':focus&&!focus.checks?.具体拍法?'确认拍法':'作品核查'
 const shelf=platformTime(p.showcase?.at,p.thread?.at)
 if(shelf)p.showcase.at=new Date(shelf-3*hours).toISOString().slice(0,16).replace('T',' ')+' (GMT-3)'
 else if(p.showcase?.at&&/day|昨天|今天/i.test(p.showcase.at))p.showcase.at='日期待核'
 for(const t of tracks)if(noPad&&/^IPAD/.test(t.sku))t.incompatible=true
 const fee=stage==='未回复'&&safety.feeReply(rows)
 const turnType=fee===safety.feeTexts.platform?'规则30B · 仅平台内佣金结算':fee?'规则30 · 仅按销售佣金合作':type
 p.workflow={stage,type:turnType,waiting,life,conflict,due,sku:type==='确认首选款'?'':focus?.sku,eligible:!!yes.length,declined:!!rejected,reminded}
 if(p.creative){if(reminded)p.creative.reminder='已跟进，不再催';else if(due)p.creative.reminder='可补问一次';else if(p.creative.reminder==='可补问一次')delete p.creative.reminder}
 for(const t of tracks)t.stale=due&&focus===t
 if(stage)p.next=stage+' · '+turnType
 return p.workflow
}
module.exports={classify,platformTime}
