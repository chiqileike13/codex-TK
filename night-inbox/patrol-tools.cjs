'use strict'
const sr=require('./reliability.cjs')
function thanks(m){
 const last=m.at(-1),prev=m.at(-2)
 if(!prev||prev.side!=='out'||last?.side!=='in'||last.image||last.pics?.length)return null
 if(!/^(?:muito\s+)?(?:obrigad[oa]+|valeu+)[\s!.🙏💛💗😊🥰🤝]*$/iu.test(last.body?.trim()))return null
 if(/desculp|atras|falt|cancel|problem|recus|não temos|sinto muito/i.test(prev.body))return null
 return {action:'reply',reason:'回应单独致谢',reply:'Eu que agradeço! 😊💛'}
}
function temporarySearch(v,entry,shop,now){
 return v.br&&v.visible&&v.shop===shop&&entry?.shop===shop&&entry.expires>now&&v.query===entry.query&&/^[a-z0-9_.]{1,64}$/i.test(v.query)&&!v.draft?v.query:null
}
function late(io,n,pt,shop){
 try{
  const v=io.get()
  if((v.profile===n||v.top===n)&&sr.confirm(v,n,pt,shop))return v
 }catch{}
 return null
}
function known(old,evidence){
 if(old?.status==='sent')return 'seen'
 if(['pending','uncertain'].includes(old?.status))return 'uncertain'
 return require('./creator-policy-24.cjs').sameManual(old,evidence)?'manual':null
}
function acquire(take,pause,clock=Date.now,start=clock()){
 const until=Math.min(start+240000,(Math.floor(start/600000)+1)*600000)
 for(let i=0;;i++){
  if(clock()>=until)throw Error('slot-busy')
  try{return take()}catch(e){
   if(i>=240||!(e.message==='busy'||e.code==='EEXIST'))throw e
   pause(Math.max(0,Math.min(1000,until-clock())))
  }
 }
}
function application(m,n,samples,at,now=Date.now()){
 const last=m.at(-1),rows=samples.filter(s=>s.n===n&&['待审核','待发货','已发货','处理中'].includes(s.stage))
 if(last?.side!=='in'||last.image||last.pics?.length||m.length>1&&m.at(-2).side!=='out')return null
 const txt=String(last.body||"").normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase()
 if(!/^(?:eu )?(?:solicitei a amostra|fiz a solicitacao(?: pelo meu mesmo)?)[,.! ]+(?:ai )?(?:vc |voce )?(?:ve|ver|pode ver) se (?:chegou|apareceu)(?: ai)?(?: no sistema)?[?!. ]*$/.test(txt))return null
 if(!(now-at>=0&&now-at<900000)||rows.length!==1||rows[0].stage!=='待审核'||!rows[0].title){
  if(m.slice(-10,-1).some(t=>t.side==='out'&&/(?:print|captura).{0,45}(?:solicita|pedido|análise)|qual (?:foi )?(?:o )?modelo.{0,35}(?:solicit|pedi)/i.test(t.body)))
   return {action:'manual',reason:'已请核对款式或截图，申请仍无法对应'}
  if(rows.some(x=>x.stage!=='待审核')&&now-at>=0&&now-at<900000)return {action:'manual',reason:'有履约记录，人工核对新旧申请'}
  return {action:'reply',reason:'核对申请款式，避免重复申请',reply:'Ainda não consegui confirmar por aqui 😊 Qual foi o modelo que você pediu? Se preferir, pode mandar um print da solicitação sem dados pessoais. Não precisa pedir de novo 💛'}
 }
 return {action:'reply',reason:'单款申请已核，未承诺审批',reply:'Apareceu sim! 😊 Vi uma solicitação de amostra em análise no seu perfil. Não precisa pedir de novo. A equipe vai avaliar o pedido. 💛'}
}
function repeatQuestion(rows,reply){
 const questions=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  .split('?').slice(0,-1).map(x=>x.split(/[.!\n]/).at(-1).replace(/[^a-z0-9]+/g,' ').trim())
  .map(x=>{
   if(/\bipad\b/.test(x)&&/qual (?:e )?(?:o )?modelo/.test(x)&&!/[0-9]/.test(x))return 'ipad-model'
   if(/\bescadas?\b/.test(x)&&/\bja (?:fez|gravou|divulgou|mostrou|publicou|postou)\b/.test(x)&&!/[0-9]/.test(x))return 'ladder-example'
   return x.length>=18?x:null
  }).filter(Boolean)
 const q=questions(reply)
 if(!q.length)return false
 const asked=new Set(rows.filter(r=>r.side==='out').flatMap(r=>questions(r.body)))
 return q.some(k=>asked.has(k))
}
function otherExample(p,rows,d,reply){
 if(!p||p.workflow?.conflict||p.draftOnly||!d||d.n!==p.n||!d.schema||!['0',0].includes(d.commerce?.视频数))return false
 if(!Array.isArray(d.videos)||d.videos.some(v=>v.commerceRank)||p.works?.length)return false
 if(!Number.isFinite(p.fans)||!Number.isFinite(p.avg)||p.fans>=100000||p.avg>=2000)return false
 const open=p.tracks?.filter(t=>t.stage==='待审核')||[]
 const active=open.length===1?open:open.filter(t=>t.checks?.['型号适配']&&t.checks?.['当款 Brief']&&t.checks?.['具体拍法'])
 if(active.length!==1||!/^BXG-|^TG-/.test(active[0].sku)||active[0].routes?.length||!active[0].checks?.['当款 Brief'])return false
 const messages=rows.filter(x=>['in','out'].includes(x.side)&&x.body?.trim())
 const last=messages.at(-1),prev=messages.at(-2)
 if(last?.side!=='in'||!/^(?:bom dia[,! ]+)?(?:ainda )?n[aã]o(?: fiz por n[aã]o ter a escada)?[.! ]*$/i.test(last.body.trim())||prev?.side!=='out'||!/j[aá] (?:fez|gravou|publicou).{0,40}v[ií]deo.{0,35}escadas?\?(?: se sim, pode me mostrar\?)?\s*$/i.test(prev.body))return false
 if(messages.some(x=>x.side==='in'?/https?:|tiktok\.com|\[图片/i.test(x.body):/\blink\b|outro produto|qualquer v[ií]deo|me (?:manda|envia).{0,22}v[ií]deo/i.test(x.body)))return false
 return /v[ií]deo seu.{0,25}outro produto/i.test(reply)&&!/(?:escadas?|similares?|semelhantes?)\s*\?/i.test(reply)
}
function sticker(m,reading){
 const last=m.at(-1)
 return m.at(-2)?.side==='out'&&last?.side==='in'&&last.image&&last.pics?.length===1&&
  (!last.body||last.body===last.time&&/^(?:昨天 |今天 |(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), )?\d{1,2}:\d{2}(?: [AP]M)?$/.test(last.body))&&
  /表情 · 已核图，无文字问题$/.test(reading||'')
}
module.exports={acquire,application,thanks,temporarySearch,late,known,repeatQuestion,otherExample,sticker}
module.exports.redraft=(old,evidence,now=Date.now())=>!!(old?.status==='manual'&&old.reason==='草稿未通过发送校验，待重新判断'&&evidence&&old.evidence===evidence&&old.retriedEvidence!==evidence&&now-Date.parse(old.at)>=600000)
