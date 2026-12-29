'use strict'
// Confirmed A choices. No shop access, model calls or authorisation changes.
const rules=[
 '团队国籍不明，只说明创作对接职责，回到合作',
 '邀请缺货先核原申请、同款样品入口；确认恢复且无有效申请才建议重试',
 '商品库存不代表样品名额，按同人同款新鲜记录确认，缺信息问一次，重复异常转人工',
 '仅承接明确投流追问，不保证投流；已发作品可提交评估',
 '连续问候合并未解申请，一次回复，创作未沟通时再轻问',
 '达人要查 iPad 型号，给查询路径，不收序列号',
 '换款核新申请，不沿用旧款；延续安全创意，不必提供住宅照片',
 '重邀先查原申请和邀请；无有效申请查同款橱窗，确需重邀转人工',
 '申请按钮失效只问一次提示或脱敏截图，已有截图、异常重复转人工'
]
const fold=x=>String(x||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ').trim()
const reply=(id,pt,zh)=>({id,action:'reply',reason:rules[id-1],reply:pt,zh})
const hold=(id,reason)=>({id,action:'manual',reason})
function decide(messages,{name,at,samples=[],now=Date.now(),applied=false,history=[]}={}){
 const m=messages.filter(x=>['in','out'].includes(x.side)),i=m.findLastIndex(x=>x.side==='out')
 const turn=m.slice(i+1),prev=fold(m[i]?.body)
 const words=turn.map(x=>fold(x.body)).filter(x=>x&&!/^\d{1,2}:\d\d [ap]m$/.test(x))
 const t=words.join(' '),pic=turn.some(x=>x.image||x.pics?.length)
 if(!t||t.length>650||/\b(?:nao quero|recuso|parar|pare|devolucao|pedido errado|amostra errada|telefone|endereco|senha|frete|valor|preco|whatsapp|pagamento|dinheiro)\b/.test(t)||/https?:|@|comiss|pagamento|desconto|reembols|pix\b|cancel|reclama|orcamento|nao quero|golpe|nao tenho interesse|[0-9]{8}/.test(t))return null
 const old=[...history,...m.slice(0,i+1)].slice(-20)
 const asked=re=>old.some(x=>x.side==='out'&&re.test(fold(x.body)))
 if(!pic&&/^(?:vcs|voces) sao (?:chinese|chines(?:es|as)?)[?!. ]*(?:chenises\*?|chineses\*?)?$/.test(t))
  return reply(1,'Oi! 😊 Eu cuido das parcerias com criadores e não tenho essa informação sobre a equipe. Tem alguma dúvida sobre a parceria que eu possa te ajudar a esclarecer?','嗨！我负责达人合作，不清楚团队国籍。有什么合作问题我能帮你解答吗？')
 if(!pic&&/^(?:isso|sim|isso mesmo)[. !]*$/.test(t)&&/gmv ?max/.test(prev)&&/voce quer saber se [^?]*(?:impulsionamento|impulsionad[oa]s?)\?\s*[\p{Emoji_Presentation} ]*$/u.test(prev)&&prev.split('?').length===2){
  if(old.some(x=>x.side==='in'&&/https?:/.test(x.body)))return hold(4,'已有链接，先核对作品，不重复索取')
  return reply(4,'Entendi! 😊 Ainda não tenho confirmação de que o vídeo vai receber impulsionamento pelo GMV Max. Depois que o vídeo sair, me manda o link? Assim a equipe pode avaliar se faz sentido investir nele.','明白了！目前还不能确认这条视频能否获得 GMV Max 投流。视频发布后可以把链接发来吗？团队可以评估是否适合推广。')
 }
 if(!pic&&/^(?:eu )?nao tenho certeza do modelo (?:de|do) ipad (?:que eu tenho )?(?:vou verificar|vou conferir)(?: um instante)?[. ,!]*(?:desculpe a demora (?:para|pra) responder)?[\s.!,😅😊]*$/.test(t))
  return reply(6,'Imagina, sem pressa! 🥰 No iPad, abra Ajustes, depois Geral e Sobre. É só me dizer o que aparece em “Nome do Modelo”. Não precisa mandar o número de série.','不用着急！打开 iPad 设置 → 通用 → 关于本机，只告诉我机型名称，不用发序列号。')
 const button=/^(?:nao consigo (?:solicitar|pedir) a (?:a?mostra)[. !]*)?o botao (?:fica sem pode toca[r]?|nao funciona|esta desativado|nao da pra clicar)[. !]*$/.test(t)&&/a?mostra|solicita|pedido/.test(t+' '+prev)
 const invite=/^(?:(?:ce|voce|vcs) (?:tem que|pode[m]?|precisa[m]?) )?(?:mandar de novo o convite|reenviar o convite|mandar o convite de novo)(?: pra mim pedir| pra eu pedir)?[?!. ]*$/.test(t)
 const stock=/\bconvite\b/.test(t)&&/amostra.{0,12}3[.,]80?\s*m\b/.test(t)&&/(sem estoque|fora de estoque|estoque zerado)/.test(t)&&/reposicao|disponibilidade/.test(t)&&!/ja solicitei|consegui (?:pedir|solicitar)|quando chega|outra|outr[oa]s|[?].*[?]|[?].*(?:mas | e |quero |quanto)/.test(t)&&(!t.includes('?')||/^(?:|continuo interessad[oa] em gravar o video)[ !🤝]*$/.test(t.split('?').at(-1).trim()))
 const conflict=/\b(?:solicitei|consegui solicitar)\b/.test(t)&&/3[.,]80?\b/.test(t)&&/\blink\b/.test(t)&&/(?:fora de|sem) estoque/.test(t)&&/ve se (?:apareceu|chegou)(?: ai)? no sistema[.!? ]*(?:oi boa noite[.! ]*)?$/.test(t)&&!/trocar|outra escada|[?].*[?]/.test(t)
 const attic=/sotao/.test(prev)&&/sotao/.test(t)
 const ladder=old.some(x=>/\bescadas?\b/.test(fold(x.body)))
 const swap=ladder&&/^(?:eu )?(?:solicitei|pedi) (?:essa|esta|outra)(?: aqui)? (?:porque|pois) .{0,92}(?:fora de estoque|sem estoque|esgotad[ao]s?)[! .]*$/.test(words.at(-1))&&
  (words.length===1||words.length===2&&attic&&/foto do sotao/.test(words[0])&&!/[?]|(?:quero saber|desconto|frete|subir|telhado|perig|preco)/.test(words[0]))
 const id=button?9:invite?8:swap?7:conflict?(/boa noite/.test(t)?5:3):stock?2:0
 if(!id)return null
 if(pic)return hold(id,'附图未核，结合截图核实申请，不重复索图')
 const rows=samples.filter(s=>s.n===name&&['待审核','待发货','已发货','处理中'].includes(s.stage))
 const fresh=Number.isFinite(at)&&now>=at&&now-at<900000
 const single=rows.length===1&&fresh&&rows[0].stage==='待审核'?rows[0]:null
 const confirmed=single&&(/^BXG-3\.8(?:-|$)/.test(single.sku||'')||!single.sku&&/escada/.test(fold(single.title))&&/\b3[.,]80?\s*m\b/.test(fold(single.title))&&/inox/.test(fold(single.title)))
 if(fresh&&rows.some(r=>r.stage!=='待审核'))return hold(id,'有履约记录，先核对新旧申请')
 if(button){
  if(rows.length||applied||asked(/(?:print|captura).{0,60}(?:aviso|botao|erro)|(?:aviso|botao).{0,60}(?:print|captura)/)||old.some(x=>x.side==='in'&&(x.image||x.pics?.length)))
   return hold(9,'按钮异常已反馈或有申请、截图，人工核实')
  return reply(9,'Entendi, o botão nem deixa clicar 😕 Aparece algum aviso ali perto? Se puder, manda um print só do botão e do aviso, sem dados pessoais.','明白了，按钮点不了。附近有提示吗？方便的话只截按钮和提示，隐藏个人信息。')
 }
 const greet=id===5?'Boa noite! 😊 ':'',zh=id===5?'晚上好！':''
 if(confirmed&&(stock||conflict)){
  const creative=id===5&&!asked(/(?:cena|roteiro|como .{0,25}(?:gravar|mostrar)|que tal|brief)/)&&!old.some(x=>x.side==='in'&&/gravar|film|mostrar|ideia/.test(fold(x.body)))
  return reply(id,greet+'Vi o pedido da escada de inox de 3,8 m em análise. O estoque do anúncio e a disponibilidade de amostras podem ser diferentes. Não precisa pedir de novo.'+(creative?' Como vocês mostrariam a escada fechada no vídeo?':''),
   zh+'已看到 3.8 米不锈钢梯申请，正在审核。商品库存和样品名额可能不同，不用重申。'+(creative?'你们会怎么拍收起的梯子？':''))
 }
 if(stock&&!rows.length&&!applied)
  return reply(2,'Que bom que você quer gravar! 🤝 Ainda não tenho uma data de reposição confirmada. Vou conferir a opção de amostra grátis da escada de 3,8 m no convite. Se o pedido já estiver em análise, não precisa repetir.','很高兴你愿意拍摄！补货日期还没确认。我会核对邀请里的 3.8 米梯样品入口，已在审核就不用重申。')
 if(invite){
  if(asked(/(?:reenviar|novo convite|convite ainda esta ativo|convite continua ativo)/))return hold(8,'已询问重邀，交人工核实邀请')
  if(single)return reply(8,'Vi um pedido de amostra em análise 😊 Se for o mesmo produto, não precisa de outro convite.','看到一份申请在审核。如果是同款，无需新邀请。')
  if(!rows.length&&!applied&&fresh)return reply(8,'Vou conferir se o convite ainda está ativo 😊 Se não tiver um pedido em análise, aparece “Amostra grátis” no anúncio do mesmo produto na nossa vitrine?','我会核实原邀请是否有效。如果没有在审申请，店铺橱窗的同款商品页有免费样品入口吗？')
  return hold(8,'先核原邀请与申请是否同款，不自动重邀')
 }
 if(swap&&rows.length&&!confirmed)return hold(7,'换款后已有申请线索，查新款再沟通')
 if(asked(/qual (?:foi )?(?:o )?modelo.{0,40}(?:solicit|pedi)|print da solicitacao/))return hold(id,'已问过申请信息，未能对应转人工')
 if(swap){
  const start=attic?'Adorei a ideia do sótão! 😊 Não precisa mandar foto da sua casa. Use sua criatividade e siga as instruções de segurança. ':'Obrigada por avisar! 😊 '
  return reply(7,start+(confirmed?'Vi o pedido da escada de inox de 3,8 m em análise.':'Me confirma qual modelo você pediu?'),(attic?'喜欢阁楼创意！不用发家里的照片，自由发挥并遵循安全说明。':'谢谢告知！')+(confirmed?'3.8 米不锈钢梯申请在审核。':'能确认一下申请的是哪款吗？'))
 }
 if(conflict&&rows.length===1&&fresh&&!confirmed)return hold(id,'申请与来信中的款式无法核对')
 return reply(id,greet+'O estoque do anúncio e as amostras podem ser diferentes. Ainda não consegui confirmar o pedido. Pode mandar um print da solicitação sem dados pessoais? Não precisa pedir de novo 💛',zh+'商品库存和样品可能不同。暂时没确认到申请，可以发脱敏申请截图吗？不需要重申。')
}
module.exports={rules,decide}
