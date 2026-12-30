'use strict'
const fold=t=>String(t||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/https?:\/\/\S+/g,'').replace(/\s+/g,' ').trim()
const tags=['即将过期','数据待核','待补 Brief','账号受限','延期发布','不露脸创作','付费合作','特殊成交案例']
const rules=[
 [28,'梯具安全',/\b(?:telhado|laje|coqueiro|aguentar|teste de (?:carga|peso)|peso \d+)/,'普通登梯不限制，创意自由，遵循使用说明并注意安全。不建议屋顶、极限负重等危险演示。坚持危险拍法转人工。'],
 [29,'账号受限',/conta.{0,24}(?:restrita|suspensa|bloqueada)|impedid[oa] de vender|tomei restricao|ganhei.{0,10}restricao/,'账号受限先关怀，暂停邀约和催促，恢复日期只作核对提醒，确认恢复再继续。'],
 [30,'付费合作',/valor fixo|pagamento fixo|remuneracao|cache\b|publi paga|cobro .{0,24}(?:video|live)|\b(?:valor estipulado(?: de)?|cobro|minha taxa e de)\s+(?:r\$\s*)?\d+(?:[,.]\d+)?(?: reais)? (?:para|pra) (?:adicionar|colocar|incluir|manter).{0,35}\bvitrine\b/,'30A 婉拒固定费。30B 明确询问线下结算时只支持 TikTok Shop 平台内销售佣金，不承诺金额或比例。'],
 [31,'样品前构思',/sem (?:ter )?(?:a escada|o produto|produto|a amostra)|nao tenho (?:a escada|esse produto)|tenho (?:q|que) ter a escada/,'先聊构思，不要求提前拍成片。拿到后再实拍，不承诺寄样。'],
 [32,'不露脸创作',/nao (?:mostro (?:o |meu )?rosto|apareco)|sem (?:mostrar (?:o |meu )?rosto|aparecer)|so (?:minha voz|as maos)|sem rosto/,'符合任务且实拍清楚即可，接受手部和配音。问已有不露脸代表作链接，核播放互动和展示；已给链接不重复问。'],
 [33,'特殊成交案例',/(?:vendi|vendeu|vendas?).{0,75}sem (?:ter |estar |a escada|o produto)|sem (?:ter |estar ).{0,60}(?:vendi|vendas?)/,'无实物成交属自述，索取同款或同类推广内容及脱敏成交证据，核实后交人工，不直接推荐。'],
 [34,'延期发布',/imprevist|atras.{0,30}(?:postar|postagem|video)|adiar.{0,30}(?:post|video)|ainda nao consegui (?:postar|gravar|publicar)/,'理解延期，缺预计日期才问。约定前不催，临近任务截止交人工。'],
 [35,'隐私保护',/whats(?:app)?|meu (?:zap|telefone|numero|endereco)|\bcep\b|\bbairro\b|(?:\d[ ().+-]*){10,}|[\w.+-]+@[\w.-]+\.\w+/,'不复述隐私，不转私聊，继续在TK沟通，收货资料在平台填写。'],
 [36,'团队身份',/chinese|chenises|chines[ae]?s?\b|de onde (?:voces|vcs)|(?:voces|vcs) sao (?:do brasil|brasileir)/,'只介绍负责巴西站达人合作与内容创作，不推测团队国籍、所在地。'],
 [37,'挂车指引',/(?:como|onde|nao sei).{0,35}(?:colocar|adicionar|vincular|inserir).{0,28}(?:link|produto|carrinho|sacola)/,'按视频或直播提供已核实挂商品步骤，界面不符或没有可靠步骤时请发脱敏截图，不猜菜单。']
].map(([id,label,re,hint])=>({id,label,re,hint}))
function match(text){
 const t=fold(text)
 if(/^免费样品|^商品已添加|^#\S{25,}/.test(t))return []
 return rules.filter(r=>{
  if(r.id===30&&outsideSettlement(t))return !settlementException(t,[{body:text}])
  return r.re.test(t)&&!(r.id===35&&/^(?:divulguei|vendi|postei).{0,40}whats/.test(t)&&!/\d{6}/.test(t))
 })
}
function fixedQuote(rows){
 const current=rows.slice(rows.findLastIndex(x=>x.side==='out')+1).filter(x=>x.side==='in').map(x=>fold(x.body))
 const amount=/^(?:r\$\s*)?\d+(?:[.,]\d+)*(?![\d.,]*\d|\s*%)(?=\s|[.,!?;:]|$)/
 return current.some((t,i)=>{
  const cost=t.replace(/\b(?:nao|nunca|nem) (?:cobro|tenho (?:um )?valor (?:fixo|estipulado)|exijo pagamento fixo)\b/g,'')
  const fee=cost.match(/\b(valor (?:fixo|estipulado)|pagamento fixo|cache|cobro|minha taxa)(?: (?:de|e|por|seria|no valor)){0,3}[\s:]*(.*)$/)
  if(!fee)return false
  const unit=/\b(?:video|live|vitrine|post|publi|divulgacao|parceria)\b/
  if(fee[1]==='cobro'&&!unit.test(cost+' '+(current[i+1]||''))&&!/^r\$|^\d+ reais\b/.test(fee[2]))return false
  if(amount.test(fee[2]))return true
  // A second chat bubble must start with an actual price, not reach or sales.
  const price=current[i+1]||''
  return (!fee[2]||unit.test(fee[2]))&&/^(?:r\$|[\d.,]+ reais\b)/.test(price)&&amount.test(price)
 })
}
const feeTexts=Object.freeze({
 platform:'No momento, trabalhamos apenas com comissão sobre as vendas pelo TikTok Shop. Não fazemos pagamentos por fora da plataforma. Se esse formato funcionar para você, ficaremos felizes em conversar.',
 showcase:"Agradeço pela proposta! 😊 No momento, trabalhamos com comissão sobre as vendas, sem taxa fixa para inclusão na vitrine. Caso tenha interesse nesse formato, será um prazer conversar sobre a parceria!",
 general:'Agradeço pela proposta! 😊 No momento, trabalhamos com comissão sobre as vendas, sem pagamento de cachê ou taxa fixa. Caso tenha interesse nesse formato, será um prazer conversar sobre a parceria!'
})
// 30B: require a payment intent AND an external channel in this unanswered turn.
// A Pix mention, a withdrawal, or a dispute about an existing balance isn't an offer.
function outsideSettlement(t){
 const money=/\b(?:pagamentos?|pagtos?|pgtos?|pag(?:a|am|ar|ariam?|o|uem)|receb(?:o|er|emos|em)|acert(?:o|ar|am)|comiss(?:ao|oes)|repasses?|remuneracao|cache|transferencia|transferir|deposito|depositar)\b/
 const outside=/\b(?:por fora|fora (?:d[ao]|dessa) (?:plataforma|tik\s*tok|app|aplicativo|shop)|off-?line|extra[ -]?plataforma|pagamentos? externos?|(?:via|por|pelo|pelo meu|em|no|com) pix|pix direto|direto (?:na (?:minha )?conta|pra mim|para mim))\b/
 const zhMoney=/结算|结款|付款|支付|打款|转账|汇款|付钱|收款|佣金/
 const zhOutside=/线下|私下|平台[以之]?外|站外|场外|绕过平台|不走平台|pix/i
 return (zhMoney.test(t)&&zhOutside.test(t))||(money.test(t)&&outside.test(t)&&t.split(/[.?!;。？！；]/).some(part=>money.test(part)&&outside.test(part)))
}
function settlementException(t,turn){
 if(turn.some(x=>x.pics?.length||/https?:|www\.|@|(?:\d[ ().+-]*){9,}/i.test(x.body)))return true
 if(/\b(?:nao|nunca|nem|sem|parem?|chega|desist[oi]|cancele|recuso|chave|cpf|cnpj|telefone|whats(?:app)?|zap|fraude|golpe)\b/.test(t))return true
 if(/\b(?:pendentes?|atras\w*|recebi|pagaram|paguei|devem|deve me|cade|faltou|estorno|reembols\w*|devolu\w*|de volta|cobranca|divida|saldo|saque|sacar|frete|compras?|comprar|pedidos?|amostras?|produtos?)\b/.test(t))return true
 const zh=t.replace(/能不能|可不可以|支不支持|行不行|是不是|不走平台/g,'')
 return /不|别再|停止|拒绝|免打扰|从未|未收到|退款|退货|争议|欠款|拖欠|逾期|到账|到帐|没收到|没给|没付|已付|订单|运费|买家|购买|提现|收款码|手机号|身份证|银行卡/.test(zh)
}
function feeReply(rows){
 const turn=rows.slice(rows.findLastIndex(x=>x.side==='out')+1).filter(x=>x.side==='in')
 const t=turn.map(x=>fold(x.body)).join(' ')
 if(!t||turn.some(x=>x.image)||repeatedRisk(rows)||/\b(?:nao (?:me |quero )(?:mande|envie|chame|contato|receber)|parem? de (?:mandar|enviar)|nao tenho interesse|nao entre em contato|nao me contate)\b/.test(t))return
 if(outsideSettlement(t))return settlementException(t,turn)?undefined:feeTexts.platform
 if(/\b(?:sem (?:taxa fixa|cache|valor fixo)|(?:nao|nunca|nem) (?:cobro|trabalho com|exijo|preciso de|tenho|quero|peco|aceito) (?:um |uma )?(?:cache|taxa fixa|valor fixo|pagamento fixo|publi paga))\b/.test(t))return
 if(/\b(?:limpar|limpei|limpeza|apagar|apaguei|excluir|exclui|zerar) (?:[od]o? )?cache\b|\bcache (?:ja )?(?:foi pago|esta pago|pendente|em atraso)|\b(?:ainda )?nao recebi (?:o |meu )?cache\b/.test(t))return
 const explicit=/\b(?:cache|taxa fixa|valor fixo|pagamento fixo|publi paga|parceria paga|parceria remunerada)\b/.test(t)
 const price=/(?:r\$\s*\d+|\d+(?:[.,]\d+)?\s+reais\b)/
 const service=/(?:\b(?:faco|cobro|cobramos|meu valor|meu preco|minha taxa|valor estipulado|meu servico)\b.{0,30}(?:r\$|\d+ reais)|\b(?:para|pra) (?:adicionar|colocar|incluir|divulgar|gravar|fazer)\b.{0,38}(?:vitrine|video|live|publi)\b.{0,20}(?:r\$|\d+ reais))/
 if(!fixedQuote(rows)&&!explicit&&!(price.test(t)&&service.test(t)&&!/\b(?:nao cobro|nao cobramos|frete|reembolso)\b/.test(t)))return
 return /\bvitrine\b/.test(t)?feeTexts.showcase:feeTexts.general
}
function situation(rows){
 const flags=new Set()
 for(const row of rows){
  if(row.side!=='in')continue
  const t=fold(row.body)
  for(const r of match(t))flags.add(r.id)
  if(/(?:conta (?:ja )?(?:foi |esta )?(?:liberada|reativada|normal)|voltei a vender|ja posso vender|restricao acabou)/.test(t))flags.delete(29)
  if(/(?:ja (?:postei|publiquei)|video (?:ja )?(?:postado|publicado))/.test(t))flags.delete(34)
 }
 return flags
}
function annotate(p){
 const pending=p.samples.filter(s=>s.stage==='待审核'),f=p.creative,rows=p.thread?.rows||[]
 const flags=situation(rows)
 const t=new Set(p.tags),checks=[]
 if(pending.some(s=>/剩余\s*(?:[01]\s*天|\d+\s*(?:小时|分钟))/.test(s.deadline))){
  t.add('即将过期'); p.urgent=true
 }
 if(pending.length&&(!p.thread?.full||!rows.length||p.avg==null||p.ladder?.missing))t.add('数据待核')
 if(pending.length&&f?.url&&!f.brief&&rows.some(r=>r.side==='out'))t.add('待补 Brief')
 if(pending.length&&f&&!f.override&&pending.length>1&&new Set(pending.map(s=>require('./creator-guide.cjs').key(s.sku))).size>1&&!p.ladder?.done){
  if(!f.url){checks.push('多款申请，先核实本次主推款，再补对应 Brief');if(f.draft?.pt?.includes('https://'))delete f.draft}
  if(p.advice?.decision==='A'){p.advice={...p.advice,decision:'C',reason:'多款申请待核主推款'};p.next=p.advice.reason}
 }
 if(f?.reminder==='待核发送时间')t.add('数据待核')
 if(f?.reminder==='待刷新会话'){t.add('数据待核');checks.push('回执比会话新，先补读，不沿用旧稿')}
 for(const r of rules)if(tags.includes(r.label)&&flags.has(r.id))t.add(r.label)
 const incoming=rows.filter(x=>x.side==='in').map(x=>fold(x.body))
 if(pending.length&&f?.family==='iPad'&&/nao (?:tenho|possuo) (?:um |o )?ipad/.test(incoming.join(' '))&&!f.modelConfirmed){
  checks.push('曾表示没有 iPad，先核实可用设备和本次申请是否一致')
  t.add('数据待核')
  if(!f.override){delete f.draft;p.pauseFollowup=true}
 }
 if(flags.has(32))checks.push('核实不露脸代表作、互动和商品展示')
 if(flags.has(33))checks.push('无实物成交为自述，需核推广内容和成交凭证')
 if(flags.has(30))checks.push('仅 TikTok Shop 平台内销售佣金，不付固定费用或线下款项')
 if(flags.has(29))checks.push('暂停合作，核实恢复后再跟进')
 if(flags.has(34))checks.push('按约定日期复核，临近截止交人工')
 if(flags.has(29)||flags.has(34)){
  p.pauseFollowup=true
  if(f){delete f.draft;delete f.reminder}
  t.delete('48小时补问')
 }
 if(pending.length&&flags.has(29)&&!f?.override&&p.advice?.decision==='A'){
  p.advice={...p.advice,decision:'C',reason:'账号受限，待核恢复'}
  p.next=p.advice.reason
 }
 if(pending.length&&flags.has(33)&&!f?.override&&p.advice?.decision==='A'){
  p.advice={...p.advice,decision:'C',reason:'特殊成交案例待人工核实'}
  p.next=p.reviewReason=p.advice.reason
 }
 if(checks.length)p.policyChecks=checks
 p.tags=[...t]
}
function safetyWarning(x){
 return x.side==='out'&&/sem subir|nao (?:precisa |e preciso )?subir|nao suba|nao precisa escalar|evite (?:manobras arriscadas|cenas de risco|se expor a riscos)|evite (?:subir|gravar) no telhado/.test(fold(x.body))
}
function repeatedRisk(rows){
 if(!rows.some(safetyWarning))return false
 const latest=rows.slice(rows.findLastIndex(x=>x.side==='out'&&!x.card&&!x.automated&&x.body?.trim())+1)
 return latest.some(x=>x.side==='in'&&/\b(?:quero|vou|pretendo|preciso|prefiro|posso|insisto em) (?:mesmo assim )?(?:(?:subir|escalar|gravar|filmar) (?:n[oa]|em cima d[oa]|[oa]) (?:telhado|laje|muro|coqueiro|casa)|testar (?:a carga|o peso))/.test(fold(x.body).replace(/\bnao (?:quero|vou|pretendo|preciso|prefiro|posso) /g,'')))
}
function restrictive(text){
 return /\b(?:sem (?:ter que |precisar (?:de )?)?(?:subir|escalar)|nao (?:e (?:necessario|preciso) |precisa(?:m)? (?:de )?|pode(?:m)? |deve(?:m)? )?(?:suba|subam|subir|escalar)|(?:grav\w*|film\w*|sempre|apenas|somente|tudo) (?:sempre |so |apenas |tudo )?(?:do|no) chao|com os pes no chao)\b/.test(fold(text))
}
function unsafeReply(text){
 if(/[\w.+-]+@[\w.-]+\.\w+|(?:\d[ ().+-]*){10,}|\bcep\s*\d{5}|me chama (?:no|pelo) (?:whats|zap)/.test(fold(text)))return true
 return restrictive(text)||/(?:subir|suba|grave|gravar) (?:no telhado|na laje|em cima da casa)|mostr(?:e|ar) (?:voce )?subindo|teste (?:o peso|a carga)|grave (?:em cima|no telhado)/.test(fold(text))
}
function group(p){
 if(p.draftReview?.topic?.startsWith('创作复核'))return '创作校对'
 if(p.advice?.decision==='A')return '推荐无待稿'
 if(!p.thread?.rows?.length)return '缺会话'
 if(p.sentSample||['D','H','B'].includes(p.advice?.decision))return '暂缓核实'
 if(!p.thread.full||['待核发送时间','待刷新会话'].includes(p.creative?.reminder)||p.pauseFollowup||p.reviewReason||['B','D','H'].includes(p.advice?.decision))return '暂缓核实'
 if(p.creative?.reminder==='可补问一次')return '待补交流'
 const chat=p.thread.rows
 if(chat.slice(chat.findLastIndex(x=>x.side==='in')+1).some(x=>x.side==='out'&&x.body?.includes('?'))||p.creative?.reminder||p.creative?.stage?.startsWith('等'))return '等待回复'
 return '待补交流'
}
function sameManual(old,evidence,reason){
 return old?.status==='manual'&&!!evidence&&old.evidence===evidence&&(reason===undefined||reason===old.reason)
}
module.exports={feeReply,feeTexts,fixedQuote,restrictive,safetyWarning,repeatedRisk,group,sameManual,match,rules,annotate,tags,situation,unsafeReply}
