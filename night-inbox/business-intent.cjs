'use strict'
const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
const clean=s=>fold(s).replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200d]/gu,' ').replace(/[!.,;\s]+/g,' ').trim()
const greeting=/^(?:(?:oi+e?|ola|opa|bom dia|boa tarde|boa noite|tudo bem|tudo bom)(?:\?+)?(?: |$))+/
// Only route whole turns. Never discard an earlier question just because the last bubble is short.
function match(m,item){
 const i=m.findLastIndex(x=>x.side==='out')
 if(i<0||m.at(-1)?.side!=='in')return null
 const batch=m.slice(i+1).filter(x=>!/^在达人回复之前.*30 天.*。$/.test(x.body)&&!/^商品已添加到橱窗$/.test(x.body))
 if(!batch.length||batch.some(x=>x.side!=='in'||x.image||!x.body||x.time===x.body))return null
 const raw=batch.map(x=>x.body).join(' ')
 if(raw.length>185||/https?:|@|\d{5}|[%$]|[\u4e00-\u9fff]/i.test(raw))return null
 const full=clean(raw),t=full.replace(greeting,'').trim(),q=t.replace(/\?+$/,'').trim()
 const outs=m.slice(0,i+1).filter(x=>x.side==='out'&&x.body).map(x=>fold(x.body.split('免费样品')[0]))
 const last=outs.at(-1)||'',offer=outs.findLast(s=>/convid|convite|parceria|brief|escada|ipad|macbook/.test(s))||''
 const kinds=['escada','ipad','macbook'].filter(k=>offer.includes(k))
 const product=kinds.length===1?kinds[0]:null
 const reply=(reason,reply)=>({action:'reply',reason,reply})
 if(/^(?:ok|ok entao|ok combinado|combinado|amem obrigado|tbm espero|excelente|muito bom|top|obrigad[ao]|combinado obrigad[ao])$/.test(t)&&!last.includes('?'))return reply('简短致意','💛😊')
 if(!product)return null
 const prior=m.slice(0,i).filter(x=>x.side==='in').map(x=>clean(x.body)).join(' ')
 const applied=item.applied||/solicitei|fiz (?:o pedido|a solicitacao)|pedido de amostra feito|待审核/.test(prior)
 const canAsk=item.mayInvite&&!applied
 if(/^(?:ja )?(?:solicitei(?: a amostra)?|fiz (?:o pedido|a solicitacao)(?: de amostras?)?|pedido de amostra feito)(?: ok)?$/.test(t))
 return reply('达人自述已申请','Obrigada por avisar! 💛 Eu acompanho a criação e a equipe responsável avalia os pedidos de amostra. Estamos na torcida pelo seu conteúdo!')
 if(/^(?:a |minha )?amostra (?:ainda )?nao foi aprovada$/.test(t))return reply('未获批，不推断结果','Entendi! Pode me dizer qual status aparece no TikTok Shop? A equipe responsável avalia cada pedido e eu acompanho a criação.')
 if(/^(?:aqui )?(?:so aparece|so tem) (?:a opcao de )?amostra reembolsavel$/.test(t))return reply('仅可退款样品','Se aparecer só a amostra reembolsável, não precisa comprar. Pode mandar um print das opções no convite, sem dados pessoais?')
 if(/^(?:(?:esta|ta) )?sem estoque$/.test(t))return reply('缺货提示','Obrigada por avisar! Se aparece sem estoque, não precisa insistir agora. Ainda não tenho uma previsão de reposição.')
 if(/^(?:sim )?(?:faco o video|vamos fazer um otimo video|aceito gravar com a escada|amanha eu posto os videos|eu geralmente faco video e testo em live|faria o video na minha residencia)$/.test(t)&&product==='escada')
 return reply('接受拍摄，表达期待','Adorei! 💛 Confiamos no seu trabalho. Fique à vontade pra adaptar a ideia ao seu estilo. Vai ser ótimo ver a escada no seu conteúdo!')
 const simple=/^(?:sim|sim sim|sim top|topo|topo sim|posso sim|quero sim|aceito (?:a )?parceria sim|tenho interesse(?: sim)?|sim podemos colaborar|vamos fazer a parceria)$/.test(t)
 const process=/^(?:como (?:que faco|funciona|funciona a parceria|vamos fazer uma parceria)|(?:me )?envie os detalhes)$/.test(q)
 const ask=/^(?:(?:e |mas |eu |topo vamos fazer )?(?:voce |voces |a parceria )?(?:tem|manda|me manda|envia|enviam|pode me mandar|pode enviar|consegue me enviar|preciso de|irei precisar de|seria com|esta disponivel|quero|vou solicitar) (?:uma |a )?amostra(?: gratis)?(?: dessa escada| (?:pra|para) (?:fazer |gravar )?(?:os )?videos?| pra gravar)?)$/.test(q)
 const hello=full&&!t
 if(!hello&&!simple&&!process&&!ask)return null
 if((simple||hello)&&(!/convid|parceria|brief/.test(offer)||prior.replace(/在达人回复之前.*?。.*?。|商品已添加到橱窗/g,'').trim()))return null
 const intro=process?'A ideia é mostrar o produto em vídeo ou live com o link da loja. ':ask?'A equipe responsável avalia os pedidos de amostra grátis. ':hello?'Oi! Tudo bem? 💛 ':'Que bom saber do seu interesse! 💛 '
 if(product==='escada'){
 const invite=canAsk&&!hello?'Se quiser testar, pode pedir a amostra grátis no convite. '+(ask?'':'A equipe avalia cada pedido. '):''
 return reply('梯具合作或索样',intro+invite+'Que tal mostrar a diferença entre a escada recolhida e aberta em um vídeo ou live?')
 }
 if(item.device||/ipad|a16|macbook|geracao/.test(prior))return null
 if(product==='ipad')return reply('确认平板型号',intro+'Uma ideia é mostrar a capa virando suporte. Você tem o iPad de 10ª geração (10,9″) ou o iPad A16 (11″)?')
 if(product==='macbook'&&/neo/.test(offer))return reply('确认电脑型号',intro+'Que tal mostrar a instalação do kit? Você tem o MacBook Neo de 13″ (2026, A3404)?')
 return null
}
module.exports={match}
