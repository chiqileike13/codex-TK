'use strict'
function local(item){
 const a=item.messages,i=a.findLastIndex(x=>x.from==='out')
 if(i<0||a.length!==i+2||a[i+1].from!=='in'||a[i+1].image)return
 const t=a[i+1].text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[.!💗💖🥰🙏🏻😊 ]+$/gu,'')
 const prev=a[i].text
 const reply=(reply,reason)=>({action:'reply',reply,reason})
 if(/^(por nada|de nada|imagina|disponha)$/.test(t)&&/obrigad|agradec/i.test(prev))return reply('💗🥰','回应致谢')
 if(/^(ta bom|combinado|tudo bem|ok)$/.test(t)&&!prev.includes('?')&&/oportunidade|novidade|nao encaixa|não encaixa|não serve/i.test(prev))return reply('Obrigada pela compreensão! 💗 Até uma próxima oportunidade!','友好收尾')
 if(/^(aviso sim|mando sim|vou avisar)$/.test(t)&&/avis|mand|envi/i.test(prev))return reply('Combinado! Obrigada pelo carinho 💗','回应告知承诺')
 if(/^(tenho um |tenho |o meu e )?11( polegadas|”|")?( pra gravar)?$/.test(t)&&/ipad/i.test(prev))return reply('Que ótimo! 💗 Existem vários iPads de 11″. Em Ajustes, Geral, Sobre, aparece iPad (A16) no nome do modelo?','11寸需确认型号')
 if(/^o$/.test(t))return reply('Oi! 😊 Acho que a mensagem veio incompleta. Pode mandar o restante?','单字澄清')
 if(/^(simm? )?(ja |acabei de )?(solicitei|solicitar|pedi)( a amostra)?$/.test(t)&&/amostra/i.test(prev))return reply('Obrigada por avisar! 💗 Eu acompanho a parte de criação e a equipe responsável avalia os pedidos de amostra.','申请致谢，不重复邀')
}
const rules='达人产品偏好优先于旧邀请。产品、颜色或梯子材质不明确时自然询问，只在需要时问。链接由程序添加，不自行填写，不承诺另发。真实来信优先礼貌接话，单字澄清、致谢收尾。计划卡聊创意，申请卡致谢说明审核。商品图矛盾、库存、赠品、活动或未收到邀请先答已知再澄清，不确认未知事项。私联转回站内。梯子可聊场景，不承诺寄样。仅尺寸问机型。禁尖括号。'
function reinvite(text){
 const rest=text.replace(/\b(?:obrigad[oa]|agradeço) por (?:explicar e por )?solicitar\b/gi,'')
 return /(?:solicite|peça|pedir|solicitar|solicitação|pede|peça agora).{0,48}amostra|amostra.{0,35}(?:solicitar|pedir|peça)|(?:novamente|de novo|outra vez).{0,30}amostra|amostra.{0,40}(?:novamente|de novo|outra vez)/i.test(rest)
}
module.exports={reinvite,local,rules,size:36}
