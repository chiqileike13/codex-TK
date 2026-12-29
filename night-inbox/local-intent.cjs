'use strict'
// No account lookup, platform actions or inference. Ambiguous turns fall through.
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim()
const text=m=>norm(m.body).replace(/[.! ,\p{Extended_Pictographic}\uFE0F]+$/gu,'')
const notice=m=>/^(?:(?:昨天 |今天 )?\d{1,2}:\d{2} [AP]M\n)?商品已添加到橱窗$/.test(m.body)
function decide(msgs,{mayInvite=false}={}){
 const i=msgs.findLastIndex(m=>m.side==='out')
 if(i<0||msgs.at(-1)?.side!=='in')return null
 if(msgs.at(-1).time&&msgs.at(-1).body===msgs.at(-1).time)return {action:'manual',reason:'仅时间占位，等正文重读'}
 const incoming=msgs.slice(i+1).filter(m=>!notice(m))
 if(!incoming.length||incoming.some(m=>m.side!=='in'||m.image||!m.body?.trim()))return null
 const t=incoming.map(text).join(' '),prev=text(msgs[i])
 const context=msgs.slice(Math.max(0,i-8),i+1).filter(m=>m.side==='out').map(text).join(' ')
 const ladder=/\bescadas?\b/.test(context)&&!/ipad|macbook/.test(context)
 const reply=(topic,pt)=>({action:'reply',reason:topic,reply:pt})
 if(/^(?:ok |sim )?(?:ja )?(?:solicitei|fiz (?:a solicitacao|o pedido)(?: de amostras?)?|pedi a amostra)$/.test(t)&&/amostra|pedido|avali/.test(prev)&&!/cancel|reembolso|devolu/.test(prev))
 return reply('感谢已提交申请，不重复邀请','Obrigada por avisar! 💛 Eu acompanho a criação e nossa equipe avalia cada pedido de amostra. Estamos na torcida pelo seu conteúdo!')
 if(/^(?:oi+e? )?(?:eu )?tenho (?:o )?(?:ipad )?(?:de )?9[aª°]? geracao$/.test(t)&&/ipad/.test(context)&&!msgs.some(m=>m.side==='in'&&/macbook/i.test(m.body)))
 return reply('九代不适配，转问 Mac','Obrigada por confirmar! A capa é para iPad de 10ª geração ou A16 e não encaixa no de 9ª. Você tem acesso a um MacBook Neo de 13″ (2026, A3404)? Temos um kit rosa pra ele. 💗')
 if(/carregador/.test(prev)&&/^(?:iphone|samsung|xiaomi)(?: (?:iphone|samsung|xiaomi)){1,3}$/.test(t))
 return reply('记录充电器品牌需求','Obrigada! 💗 Anotei as marcas que você mencionou. Vou levar essa sugestão de acessórios para carregadores à nossa equipe.')
 // Identify the offer from an unambiguous invitation, not a mixed catalog card.
 const invitations=msgs.slice(0,i+1).filter(m=>m.side==='out'&&/convidar|convite|parceria/i.test(m.body))
 const offer=norm(invitations.at(-1)?.body).split('免费样品')[0]
 const categories=['escada','ipad','macbook'].filter(k=>offer.includes(k))
 const simple=t.replace(/^(?:(?:oi+e?|ola|bom dia|boa tarde|boa noite|tudo bem)[,!.? ]+)+/,'').replace(/[?!. ]+$/,'').trim()
 if(categories.length===1&&simple&&!/cancel|reembolso|devolu|defeito|recusad|pagamento|comissao|sem estoque/.test(prev)){
 const category=categories[0]
 const sample=/^(?:(?:voce|voces|vc|vcs) )?(?:(?:tem|enviam?|manda[m]?|poderia enviar|consegue me enviar|posso pedir|posso solicitar|pode mandar|pode enviar|gostaria de receber|quero receber) (?:uma )?amostras?(?: gratis)?(?: (?:pra|para) (?:eu )?(?:fazer|gravar) (?:um )?videos?)?)$/.test(simple)
 const interest=/^(?:(?:sim|eu) )?(?:tenho interesse|quero participar|quero fazer parceria|tenho interesse em participar|aceito a parceria)(?: sim)?$/.test(simple)
 const explain=/^(?:como (?:funciona|funcionaria)(?: a (?:parceria|colaboracao))?|(?:me )?envie os detalhes|pode me explicar como funciona)$/.test(simple)
 if(sample||interest||explain){
 const intro=explain?'A ideia é mostrar o produto em um vídeo ou live com o link da loja. ':sample?'Temos amostras sujeitas à análise da equipe. ':'Que bom saber do seu interesse! 💛 '
 if(category==='escada'&&ladder){
 const flow=mayInvite?(sample?'Se a opção estiver disponível no convite, você pode pedir a amostra grátis por lá.':'Se quiser testar, pode pedir a amostra grátis pelo convite. A equipe avalia cada pedido.'):'Eu acompanho a criação e a equipe responsável analisa os pedidos de amostra.'
 return reply('说明梯具合作及人工审核',intro+flow+' Que tal mostrar o espaço que a escada ocupa quando está recolhida?')
 }
 if(msgs.some(m=>m.side==='in'&&/ipad|macbook|a16|geracao|modelo|a[0-9]{4}/.test(text(m)))||/ja (?:pedi|solicitei)/.test(t))return null
 if(category==='ipad'&&!/macbook|escada/.test(context))return reply('确认平板适配',intro+'Uma ideia é mostrar a capa virando suporte. Ela serve no iPad de 10ª geração (10,9″) e no iPad A16 (11″). Qual é o seu?')
 if(category==='macbook'&&/neo/.test(offer)&&!/ipad|escada/.test(context))return reply('确认电脑适配',intro+'Que tal mostrar o antes e depois da instalação? O kit é para o MacBook Neo de 13″ (2026, A3404). É esse o seu modelo?')
 }
 }
 if(!ladder)return null
 // Only affirmative scene descriptions with no additional request or commercial condition.
 if(msgs.slice(i+1).some(notice)&&!/(?:\b(?:taxa|quero saber|condicao|cobro|pagam|custo|prazo|mandam|pedido|amostra|pix|exijo|quebrou|machuc|danific|caiu|perig|problema|reembolso|cancel|dinheiro|receb|duvida|endereco|envi|quais|quando|por que|parceria paga|exclusiv|promet|consigo|aguard|precis|preco|data|convite|contrato|percentual|ainda|valor|desde que)\w*|[%0-9])/i.test(t)&&t.length<240&&/\b(topo|tenho interesse|quero participar)\b/.test(t)&&/\bescada\b/.test(t)&&!/[?@:$]|\b(nao|sem|mas|porem|se\b|quanto|qual|como|quando|onde comprar|problema|comissao|preco|frete|valor|dinheiro|pix|quebrou|quebrada|faltou|troca|amostra|pedido|solicit|convite|pagar|pagamento|prazo|desconto|estoque|risco|defeito|link|comprar|preciso)\w*\b/.test(t)){
 const hook=/\boficina\b/.test(t)?'Gostei da ideia de mostrar a escada na oficina!':/video.*coment.*escada/.test(t)?'Adorei a ideia de retomar os comentários do seu vídeo e mostrar a escada na prática!':null
 if(hook)return reply('认可具体创作场景',hook+(mayInvite?' 💛 Se a opção aparecer no convite, você pode pedir a amostra grátis. Eu acompanho a criação e a equipe avalia o pedido.':' 💛 Estou na torcida pelo seu conteúdo!'))
 }
 if(/^(?:obrigad[oa] e agradeco pela oportunidade de vender seus produtos )?(?:caso tenha interesse em )?colaboracao (?:de|com) outras escadas estou a disposicao$/.test(t))
 return reply('其他梯型合作意愿','A gente que agradece pela confiança! 💛 Que tipo de escada combina mais com o público de vocês?')
 if(/^(?:sim )?(?:faria com certeza esse video )?(?:mas )?como (?:gravar )?sem (?:a )?escada ?\?$/.test(t))
 return reply('解释无实物时的样品流程',mayInvite?'Entendo! Se aparecer a opção de amostra grátis no convite da escada, você pode fazer o pedido por lá. A equipe avalia cada pedido e eu acompanho a criação do vídeo.':'Entendo! Para mostrar a escada em uso, vale esperar ter o produto em mãos. Eu acompanho a criação e a equipe responsável avalia os pedidos de amostra.')
 if(/^(?:topo sim ?[, ]+)?gravaria aqui na frente de casa (?:boa noite tudo bem,? )?a escada esta indisponivel (?:pra|para) venda como colocar na vitrine(?: assim)?\??$/.test(t))
 return reply('不可售商品暂不催上架','Gostei da ideia de gravar na frente de casa! Se a escada aparece indisponível, não precisa insistir em adicionar à vitrine agora. Ainda não tenho uma previsão de reposição.')

 if(/^(?:aqui )?(?:esta (?:informando|dizendo) que )?(?:esta |ta )?sem estoque$/.test(t))
 return reply('缺货提示，不承诺补货','Obrigada por avisar! Enquanto a escada aparecer sem estoque, não precisa insistir no pedido. Ainda não tenho uma previsão de reposição.')
 if(/^(?:voce )?(?:ja )?enviou o convite (?:de colaboracao )?(?:de amostra gratis )?\?$/.test(t.replace(/\s*\?$/,' ?')))
 return reply('核实邀请可见性','Ainda não consigo confirmar o envio. O convite da escada aparece na área de colaborações do seu TikTok Shop?')
 if(/^(?:ate o momento )?(?:ainda )?nao apareceu (?:para mim )?o convite(?: de colaboracao)?$/.test(t)&&/convite/.test(prev))
 return reply('邀请未显示',mayInvite?'Obrigada por avisar! Se aparecer a opção de amostra grátis na página da escada no TikTok Shop, você também pode fazer o pedido por lá. A equipe avalia cada solicitação.':'Obrigada por avisar! Vou verificar a questão do convite. Se já fez o pedido, não precisa repetir. 💛')
 if(/^(?:sim|sim seria a escada ?\?)$/.test(t)&&/expli[qc].*amostra gratis/.test(prev))
 return reply('说明寄样流程','Sobre a escada, eu acompanho a criação do conteúdo e a equipe responsável avalia os pedidos de amostra grátis pelo TikTok Shop. Você prefere mostrar a escada em vídeo ou em live?')
 if(/^top sim$/.test(t))return reply('交流内容形式','Que bom! 💛 Você prefere mostrar a escada em vídeo ou em uma live?')
 if(/^(?:pode ser )?em casa(?: mesmo)?$/.test(t)&&/onde|local|gravar|casa|video/.test(context))
 return reply('认可居家实拍','Em casa fica ótimo! 💛 Mostrar o espaço que a escada ocupa recolhida e depois aberta pode ficar bem legal. Adorei a ideia!')
 if(/^obrigad[oa] e agradeco pela oportunidade de vender seus produtos$/.test(t))
 return reply('回应合作致谢','A gente que agradece a confiança! 💛 É muito bom contar com você nessa parceria.')
 return null
}
function pack(item){
 const messages=[]
 for(const m of item.messages){
 if(m.from==='in'&&notice({body:m.text})&&messages.at(-1)?.text===m.text)continue
 if(m.from==='out'&&!m.text.trim())continue
 messages.push(m)
 }
 const obj={...item,messages,guidance:[...new Set(item.guidance||[])]}
 for(const k of Object.keys(obj))if(obj[k]==null||obj[k]===''||Array.isArray(obj[k])&&!obj[k].length)delete obj[k]
 return obj
}
function choose(m,item,respondAll){
 const last=m.at(-1)
 if(last?.side!=='in')return null
 const route=require('./routing.cjs')
 const applicationCard=last.image&&/^免费样品申请\s+待审核\s+免费样品\s+Escada\b/i.test(last.body)&&last.body.includes('同意')&&last.body.includes('拒绝')
 return respondAll&&applicationCard&&m.at(-2)?.side==="out"&&!m.slice(-3,-1).some(x=>x.side==='out'&&/recebi seu pedido|vi seu pedido|vi que você solicitou/i.test(x.body))?{action:'reply',reply:m.some(x=>x.side==='in'&&/fazer conteúdo dessa escada/i.test(x.body))?'Vi seu pedido, obrigada! 💛 Como você já quer gravar com a escada, que tal abrir o vídeo mostrando o cantinho onde ela cabe recolhida e depois mostrar o tamanho dela aberta?':'Obrigada pelo interesse na escada! Vi seu pedido. Eu acompanho a parte de criação e a equipe responsável avalia o pedido. 💛 Em que situação do dia a dia você gostaria de mostrar a escada?',reason:'收到梯子申请卡，交流拍摄想法，不承诺审批'}:decide(m,item)||require('./business-intent.cjs').match(m,item)||route.courtesy(m)
}
module.exports={decide,pack,choose}
