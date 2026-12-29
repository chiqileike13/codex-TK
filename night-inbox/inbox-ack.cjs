'use strict'
const templates=Object.freeze({
 safe:'Obrigada pelo interesse! 💛 Para a gravação, use sua criatividade e siga as instruções de segurança da escada. Evite manobras arriscadas. A supervisão avalia o pedido de amostra.',
 model:'Obrigada pela flexibilidade! 😊 Por enquanto, deixe o pedido como está. A supervisão precisa conferir a diferença entre o modelo solicitado e o que você escolheu antes de qualquer alteração.'
})
function limited(d,reasons,m){
 if(d?.boundary==='close'){
  if(d.guide||d.reply!=='😊💛'||!m||closing(m)!==d.reply)return false
  const prev=m[m.findLastIndex(x=>x.side==='out')]?.body?.split('\n').at(-1)
  const key=Object.keys(templates).find(k=>templates[k]===prev)
  return !!key&&limited({id:d.id,boundary:key,reply:prev},reasons)
 }
 if(!d?.id||d.guide||!Object.hasOwn(templates,d.boundary)||d.reply!==templates[d.boundary]||!reasons.length)return false
 return reasons.every(x=>typeof x==='string'&&!/暂停|拒绝|禁止|勿扰|归属|身份|暂缓|只出稿/.test(x)&&
  (d.boundary==='safe'?/^(反复涉及危险演示|曾提清理屋顶，已建议改为在地面搬运和伸缩。另有 3.2 米申请)$/.test(x):/^本人说 3.8 米不锈钢，申请为 3.9 米碳钢，愿意配合更改$/.test(x)))
}
function closing(m){
 const turn=m.slice(m.findLastIndex(x=>x.side==='out')+1)
 if(!turn.length||turn.some(x=>x.side!=='in'||x.image&&x.body!=='商品已添加到橱窗'))return
 const text=turn.map(x=>x.body?.trim()||'')
 if(m.at(-turn.length-1)?.body?.includes('?')&&text.some(t=>/^(?:ok|combinado|t[aá] bom|perfeito|show)\b/i.test(t)))return
 if(text.every(x=>require('./routing.cjs').route(x)==='video'))return text.length===1?'Obrigada pelo link! 😊 Vou conferir o vídeo que você mandou.':'Obrigada pelos links! 😊 Vou conferir os vídeos que você mandou.'
 if(text.every(x=>x==='商品已添加到橱窗'))return 'Obrigada por adicionar o produto à sua vitrine! 💛'
 if(text.length===1&&/^(?:que maravilha[,! ]+)?(?:já )?(?:estou|to) (?:super |muito )?ansios[oa] (?:pra|para) (?:ela )?chegar(?: e com[eé]çar a divulgar)?[.! ]*$/i.test(text[0]))return 'Que bom ver sua empolgação! 🥰'
 if(text.length===1&&/^tudo bem\s*,?\s*aguardo pra vendermos muito[.! \p{Extended_Pictographic}\uFE0F]*$/iu.test(text[0]))return 'Também estou na torcida! 🥰'
 const simple=t=>t.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\s!.,]+/gu,' ').trim()
 if(text.every(t=>t&&t.length<100&&(/\p{Extended_Pictographic}/u.test(t)&&!simple(t)||/^(?:(?:muit[oa]|obrigad[ao]|obg(?:ad[ao]|d[ao])?|ta bom|tudo bem|ok|valeu|estou aguardando|aguardo|combinado|de nada|show|perfeito) *)+$/.test(simple(t)))))return '😊💛'
}
module.exports={closing,templates,limited}
