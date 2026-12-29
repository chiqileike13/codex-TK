'use strict'
const {digest}=require('./reliability.cjs'),{convert}=require('./translate.cjs')
const fold=s=>String(s||'').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/\s+/g,' ').trim()
const pair=m=>[m.side,m.body?.trim()]
const ref=(name,rows,i)=>digest([name,...rows.slice(Math.max(0,i-2),i+1).map(pair)])
const exact=m=>digest(pair(m))
const phrases=new Map([
 ['vamos fechar essa parceria','咱们就定下这次合作吧！'],['podemos fechar essa parceria?','咱们可以敲定这次合作吗？'],
 ['podemos fechar a parceria?','咱们可以敲定合作吗？'],['podemos fechar parceria?','可以确定合作吗？'],
 ['ainda nao gravei com escadas nao','我还没拍过梯子视频。'],['ja solicitei a amostra gratis','我已经申请了免费样品。'],
 ['combinado','说定了！'],['fico no aguardo','那我等你的消息。'],['pode deixar','放心，交给我吧。'],
 ['se for aprovado agradeco','如果申请能通过就太感谢了。'],['obrigada pela confianca','谢谢你的信任！'],
 ['onde vejo a comissao?','在哪里能看到佣金？'],['vc aprovou?','我的申请通过了吗？']
])
function resolve(m,prev){
 const raw=m.body.trim(),s=fold(raw).replace(/[!. ]+$/,'')
 if(phrases.has(s)&&!(s==='vc aprovou?'&&!/amostra|pedido|solicit/.test(prev)))return phrases.get(s)
 const sale=s.match(/^(?:total (?:de )?)?(\d{1,7}) vendas?( por dia)?$/)
 if(sale)return (sale[2]?'每天':'共')+sale[1]+' 单。'
 if(m.side!=='in')return
 const size=s.match(/^(?:a de |a |de )?(\d[.,]\d{1,2})\s*m(?:etros)?$/)
 if(size&&/escada|inox|carbono/.test(prev))return raw.endsWith('?')?'是 '+size[1].replace(',','.')+' 米那款吗？':size[1].replace(',','.')+' 米那款。'
 if(!prev.endsWith('?')||prev.split('?').length>2||/\b(?:nao|ou|qual|quanto|como|onde)\b/.test(prev))return
 if(/^(?:s+i+m+|sim,? ja|ja|nao|ainda nao)$/.test(s)){
 const yes=!s.includes('nao')
 if(/\bja (?:pediu|solicitou) (?:a |uma )?amostra/.test(prev))return yes?'我已经申请样品了。':'我还没申请样品。'
 if(/\bja (?:gravou|fez videos?)\b.*escada/.test(prev))return yes?'我拍过梯子视频。':'我没拍过梯子视频。'
 if(/\b(?:a amostra ja chegou|ja recebeu a amostra)\b/.test(prev))return yes?'我已经收到样品了。':'我还没收到样品。'
 if(/\bja (?:publicou|postou) (?:o |um )?video/.test(prev))return yes?'视频已经发了。':'还没发视频。'
 }
}
function revise(body,zh){
 if(!zh||!/[一-龥]/.test(zh))return zh
 const s=fold(body)
 if(/fechar .{0,15}parceria/.test(s))zh=zh.replace(/关闭(?:这家|这次|这个)?合伙企业/g,'敲定合作')
 if(/formato viral/.test(s))zh=zh.replace(/病毒(?:式)?(?:格式|形式)/g,'爆款视频形式')
 if(/quantas vendas/.test(s))zh=zh.replace(/多少销售额/g,'多少单成交')
 if(/escada/.test(s)&&/inox|telescopica|retrat[ií]l/.test(s))zh=zh.replace(/楼梯/g,'梯子')
 return zh
}
function apply(rows,name,db,edits={}){
 let previous
 for(let i=0;i<rows.length;i++){
  const m=rows[i]
  if(!m.body||m.side==='system'){previous=null;continue}
  const context=previous?.side==='out'?fold(previous.body):''
  const checked=edits[ref(name,rows,i)]||edits['full-'+exact(m)]||resolve(m,context)
  let missing=false
  const text=checked||revise(m.body,convert(m.body,name,db,k=>{if(!db[k])missing=true}))
  if(text!==m.body)m.zh=text
  if(missing){m.pendingZh=true;m.contextId=digest([context,m.side]).slice(0,12)}
  else delete m.pendingZh
  previous=m
 }
}
module.exports={apply,ref,exact,resolve,revise}
