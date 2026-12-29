'use strict'
// Only the creator's words can trigger a policy. Don't feed quoted seller offers back as facts.
const fold=t=>String(t||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/https?:\/\/\S+/g,'').replace(/\s+/g,' ').trim()
const rules=[
 [8,'邀请入口',/nao (?:recebi|acho|encontrei|estou encontrando|consigo (?:ver|achar|encontrar|localizar)).{0,45}(?:convite|link|opcao|entrada)|(?:convite|opcao).{0,24}nao (?:chegou|aparece)|onde (?:acho|encontro|fica).{0,20}(?:convite|amostra)/,'未收到邀请，未申请可从本店橱窗同款商品页申请免费样品，入口仍不可用再核查；已申请不重邀。'],
 [9,'多账号',/(?:outr[ao]|minhas|[2-9]|duas|tres|cinco|mais de uma) (?:contas?|perfi(?:l|s))\b|cada conta/,'核实是否同人、主账号和各号表现，同人同款原则只推荐一份，不推断账号归属。'],
 [10,'多款选一',/(?:apenas|somente|so|basta) um[a]?\b.{0,34}(?:estoque|model|escada|capa)|(?:tres|varios|dois|duas|modelos diferentes).{0,90}(?:apenas|somente|so) uma?\b|(?:que|qual) (?:tem|tiver) mais estoque/,'多款优先一款，结合偏好、场景、已核库存和成本，改款重新核型号与Brief。'],
 [11,'审批进度',/demora.{0,35}(?:aprov|analis)|quanto tempo.{0,40}(?:aprov|analise)|quando.{0,22}aprov|nao aprovou|(?:aprov|resultad|recus).{0,55}(?:me avis|me inform|avise|avisar)|(?:me avis|me inform|avise|avisar).{0,55}(?:aprov|recus|resultad)|nao foi aprovad/,'感谢耐心，会关注申请，不承诺时限。明确要求通知的登记，结果核实后再告知。'],
 [12,'申请被拒',/(?:foi|pedido|amostra|solicitacao).{0,28}(?:recusad|negad|reprovad)|recusaram|reprovaram/,'自述被拒先核状态，确认后委婉回应，肯定意愿；新作品或数据改善可再人工复核。'],
 [13,'发布要求',/quant[oa]s?.{0,18}(?:videos?|lives?|postagens?)|quantidade (?:minima |maxima )?de (?:videos?|lives?|postagens?)|prazo (?:para|pra|de) (?:post|public|grav|divulg)|meta de divulg|live (?:em vez|no lugar)/,'数量、期限和直播替代以当款平台任务为准，未核不报数字，鼓励不同创意不强制。'],
 [14,'投流咨询',/\bgmv\s*max\b|impulsion|trafego pago|investem em ads/,'可按作品质量、自然流量与转化评估投流，不承诺投放或预算。'],
 [15,'广告授权',/codigo.{0,25}(?:autoriz|anuncio|video|ads)|(?:envio|mandar|enviar|passo).{0,15}codigos?\b|spark ads|^#\S{25,}$/,'感谢，私下核登记作品直链、广告授权范围和有效期，核作品数据给人工。勿回显授权码或承诺投放。'],
 [16,'直播优惠',/oferta relampago|(?:desconto|cupom|preco especial|reservar).{0,70}live|live.{0,70}(?:desconto|cupom|oferta|preco especial|reservar)/,'补问缺少的直播时间、主推型号、目标价和预计销量，交人工，不承诺价格、数量。'],
 [17,'站外推广',/(?:divulg|postei|vendi|anunciei|compartilhei).{0,75}(?:whats|zap\b|instagram|telegram|facebook|youtube)|(?:whats|instagram|telegram|facebook|youtube).{0,65}(?:divulg|postei|vendi|anunciei|compartilhei)/,'标记渠道，自述不算有效成交，核实后优先复核，仍在TK核型号和创作。'],
 [18,'配件核实',/canet[aá]|apple pencil|porta[- ]?lapis|brinde|vem com|acompanha (?:a|o|um)/,'本店iPad保护壳有笔托。笔托不代表附送触控笔，其他配件须查当款清单，额外赠品交人工。'],
 [19,'追加颜色',/outr[ao]s? (?:cor|cores|capinha|capa)|mais uma (?:cor|capa|capinha)/,'聊新颜色和新拍法。已有本店有效成交且首作已核即可推荐追加，不必等新订单；否则先完善视频。'],
 [20,'借机拍摄',/emprestad|emprestar|(?:ipad|macbook|neo|aparelho) (?:do|da) (?:meu|minha|namorad|amig)|(?:namorad[oa]|amig[oa]|irmao|irma|mae|pai|marido|esposa) (?:tem|possui).{0,24}(?:neo|ipad|macbook)/,'借机也可正常评估。确认借用型号适配、能实拍，完成Brief和创作交流，无须自有设备。'],
 [21,'直播实绩',/(?:so|apenas|somente) (?:faco |trabalho com |em )?lives?\b|lives?.{0,55}(?:sem (?:link|video)|nao tenho (?:o |um )?(?:link|video|replay|gravacao))|(?:sem (?:link|video)|nao tenho (?:o |um )?(?:link|video|replay|gravacao)).{0,45}live/,'梯子账号未达标且无视频链接，可核本人梯子直播回放或后台带货记录，转人工，不按直播点赞推荐。'],
 [22,'更换创意',/sem graca|muito comum|nao (?:curti|gostei).{0,24}(?:ideia|roteiro|brief)|outr[ao] (?:roteiro|ideia|brief)/,'认可顾虑，换当款另一版Brief或给新开场，已有想法就鼓励发挥。'],
 [23,'长期合作意向',/parcerias?.{0,32}(?:duradour|longo prazo|continua|fixa)|(?:trabalhar|colaborar).{0,28}longo prazo/,'标记长期合作意向，先试一款，按有效成交和作品表现再谈新品、样品、佣金或投流，不承诺权益。']
].map(([id,label,re,hint])=>({id,label,re,hint}))
function match(text){
 if(/^免费样品|^商品已添加/.test(text))return []
 const t=fold(text)
 return rules.filter(r=>r.re.test(t)&&!(r.id===19&&/escada|dois pedidos|duas solicitacoes/.test(t))&&!(r.id===23&&/nao (?:quero|tenho interesse|busco|gosto)/.test(t))).concat(require('./creator-policy-24.cjs').match(text))
}
function inbound(rows){
 return rows.slice(rows.findLastIndex(x=>x.side==='out')+1).filter(x=>x.side==='in'&&!/^免费样品|^商品已添加/.test(x.body)).map(x=>x.body).join(' ')
}
function forTurn(rows,item){
 const text=inbound(rows)
 const hits=match(text)
 const ids=hits.map(r=>r.id)
 const hints=hits.map(r=>r.hint)
 if(/reembols/.test(fold(text)))hints.unshift('买返先付款，按当款页面成交条件和期限达标后才可返款，由达人自选，不保证返款。')
 if(/(?:nao (?:consigo|consegui|permite) (?:pedir|solicitar)|sem estoque|fora de estoque|estoque zerado|itens? indisponive|amostra gratis nao apareceu)/.test(fold(text))){
 hints.push(item.applied?'已有申请请只核当前状态，不能重复申请。':'按最新入口核实结果沟通。未申请可以在同款商品页查看免费样品入口，不保证库存或获批，反复失败再核查。')
 }
 if(!hints.length)return
 let quick
 if(ids.length===1&&ids[0]===8&&hints.length===1&&/^nao recebi o convite( para (a )?solicitacao da amostra)?[.! ]*$/.test(fold(text))&&item.mayInvite&&!item.applied){
   quick={action:'reply',reason:'优先指引橱窗找同款',reply:'Oi! 😊 Mesmo sem o convite, você pode abrir o mesmo produto na vitrine da nossa loja e pedir a amostra grátis por lá. Se a opção não aparecer, me avisa! 💛'}
 }
 if(/^a (?:capa|capinha) (?:do|para o|pro|de) ipad (?:tem|vem com) (?:o )?(?:porta[- ]?caneta|suporte (?:pra|para) (?:a )?caneta)\?*$/.test(fold(text))){
   quick={action:'reply',reason:'已确认iPad壳有笔托',reply:'Tem sim! 😊 A capa para iPad tem um espaço pra guardar a caneta. 💗'}
 }
 if(ids.length===1&&!/https?:|@/i.test(text)&&rows.at(-1)?.side==='in'&&!rows.at(-1).image){
  const q=fold(text)
  if(ids[0]===14&&/^(?:vcs|voces) (?:investem em|usam|fazem) gmv ?max[?!. ]*$/.test(q))
   quick={action:'reply',reason:'单问投流，不承诺投放',reply:'Podemos avaliar o GMV Max conforme a qualidade do vídeo, o alcance orgânico e as vendas 😊 A equipe analisa cada caso, então não consigo prometer investimento.'}
  if(ids[0]===13&&/^quantos videos (?:haveria|seriam|preciso (?:postar|fazer))[?!. ]*$/.test(q))
   quick={action:'reply',reason:'视频数量以当款任务为准',reply:'A quantidade depende da tarefa do produto no TikTok Shop 😊 Vale conferir os requisitos por lá. Se quiser, posso te ajudar com ideias pra variar os vídeos!'}
  if(ids[0]===36&&/^(?:vcs|voces) sao chines(?:es|as)[?!. ]*$/.test(q))
   quick={action:'reply',reason:'团队身份，限已核职责',reply:'Eu cuido das parcerias com criadores no TikTok Shop Brasil 😊 Não tenho a informação sobre a nacionalidade da equipe.'}
 }
 return {ids,quick,hint:'本轮适用：'+hints.join(''),service:ids.some(i=>[8,11,12,14,15,16,18,28,29,30,33,34,35,36,37].includes(i))||/reembols/.test(fold(text))}
}
function annotate(p){
 const rows=p.thread?.rows||[]
 const latest=match(inbound(rows))
 const history=rows.filter(x=>x.side==='in').map(x=>x.body||'')
 const tags=new Set(p.tags)
 const interest=history.findLast(t=>/longo prazo|duradour|parceria (?:fixa|continua)/.test(fold(t)))
 if(!p.priority&&interest&&match(interest).some(r=>r.id===23))tags.add('长期合作意向')
 if(!tags.has('多账号')&&history.some(t=>rules[1].re.test(fold(t))))tags.add('多账号待核')
 const requested=history.findLast(t=>rules[3].re.test(fold(t))&&/avis|inform/.test(fold(t)))
 if(requested)tags.add('曾要求通知结果')
 if(history.some(t=>rules[7].re.test(fold(t))))tags.add('广告授权线索')
 if(latest.length)p.replyTopics=latest.map(r=>r.label)
 if(latest.some(r=>r.id===19)&&!p.ladder)p.extraCheck=p.orders?.some(o=>o.valid)?'有有效成交，核实首条作品和新颜色拍法后可推荐追加':'未核实有效成交，先交流现有作品和新拍法'
 if(p.ladder&&!p.ladder.qualifies&&!p.ladder.missing&&latest.some(r=>r.id===21)&&!p.creative?.override&&!['H','D','B'].includes(p.approval?.decision)){
   p.reviewReason='核本人梯子直播回放或带货记录，直播点赞不代替视频点赞'
   if(p.advice?.decision==='B')p.advice={...p.advice,decision:'C',reason:p.reviewReason}
   p.next=p.reviewReason
 }
 p.tags=[...tags]
}
// Only manually confirmed account groups. Similar handles alone are never evidence.
function groupAccounts(map,groups){
 for(const {primary,accounts,singleKey} of groups){
   const lead=map.get(primary)
   if(!lead)continue
   const people=[...new Set([primary,...accounts])].map(n=>map.get(n)).filter(Boolean)
   const notify=people.some(p=>p.tags.includes('曾要求通知结果'))
   const primarySamples=lead.samples.filter(s=>['待审核','待发货','已发货','处理中','已完成'].includes(s.stage))
   for(const p of people){
     const tags=new Set(p.tags)
     tags.delete('多账号待核')
     tags.add('多账号')
     if(notify)tags.add('曾要求通知结果')
     p.accountGroup={primary,accounts:people.map(x=>x.n),single:!!singleKey&&primarySamples.filter(s=>s.stage==='待审核').map(s=>s.pid).sort().join(',')===singleKey}
     const same=p.samples.some(s=>s.stage==='待审核'&&primarySamples.some(a=>(a.pid&&a.pid===s.pid)||(a.sku&&a.sku===s.sku)))
     if(p!==lead&&same){
       tags.add('同款查重')
       if(p.advice?.decision==='A'&&!p.creative?.override&&!p.approval?.decision){
         p.next='同人同款，先核主账号，不重复推荐'
         p.advice={...p.advice,decision:'C',reason:p.next}
       }
     }
     p.tags=[...tags]
   }
 }
}
module.exports={rules,match,inbound,annotate,forTurn,groupAccounts}
