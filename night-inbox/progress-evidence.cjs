'use strict'
const {key}=require('./creator-guide.cjs')
const {norm}=require('./official-policy.cjs')
const number=require('./ladder-review.cjs').number

// An unlabelled chat or application average is never a commerce metric.
function commerce(p){
 const d=p.creatorDetail
 if(!d)return p.avgSource&&p.avgSource!=='commerce'?null:number(p.avg)
 if(d.n!==p.n||d.schema!==2)return null
 return number(d.commerce?.平均视频播放量)
}
const fold=s=>norm(s).replace(/(\d),(\d)/g,'$1.$2').replace(/\s+/g,' ').trim()
const family=sku=>/^(TG|BXG)-/.test(sku)?'ladder':sku?.split('-')[0]
const physical=t=>/\b(?:abertura|abrir|abrindo|aberta|fechar|fechada|fechando|guardar|guardando|guardo|transportar|transportando|carregando|dobrar|dobrada|estender|estendida|recolhida|montagem|instala\w*|encaix\w*|antes e depois|unboxing|virando suporte|como suporte|como fica|onde cabe|como cabe|espaco que|porta[ -]?mala[s]?|compacta|armazenar|recolher|extensao)\b/.test(t)
const scene=t=>/\b(?:pintura|jardim|quintal|garagem|obra|oficina|chacara|bancada|mesa|escrivaninha|rotina|setup|piscina|em casa|no trabalho|no carro|assistindo|serie|brilho|transforma\w* em suporte)\b/.test(t)
const film=t=>/\b(?:mostr\w*|grav\w*|film\w*|apresent\w*|explic\w*|demonstr\w*|fazer um video|faco um video|video|corte|compar\w*|live)\b/.test(t)
const shortYes=t=>/^(?:si+m+|pode si+m+|otima ideia)[\s!.,\p{Extended_Pictographic}\uFE0F]*$/u.test(t)
const ladderScene=t=>/\b(?:limpar janelas?|alcancar armarios? altos?|(?:lixar|lixando|lixamento|pintar|pintando|pintura)\b.{0,55}\b(?:paredes?|cantos?|teto|portas?|muros?)|(?:diy|faca voce mesmo)\b.{0,48}\bpint\w+|mezanino|churrasqueira|instala\w+\b.{0,55}\b(?:(?:varios|diferentes|diversos) (?:locais|ambientes)|(?:locais|ambientes) diferentes))\b/.test(t)
const creatorIdea=(t,ladder,asked=false)=>{
 if(/(?:geralmente|costumo|gravo bastante|ja gravei|normalmente)/.test(t))return false
 if(ladder&&ladderScene(t)&&!/\b(?:comprar|vender|ja gravei|ja lixei|ja pintei)\b/.test(t)){
  if(asked&&!/\b(?:ja|trabalho com|sou|fiz|gravei|lixei|pintei)\b/.test(t))return true
  if(/\b(?:vou|pretendo|quero|farei|pensei|posso|ideia|mostraria|gravaria|tenho .{0,24}(?:trabalhos?|servicos?) (?:para|pra) fazer)\b/.test(t)&&
    (film(t)||/\b(?:lixar|pintar|pintando|lixando|usar|usando|instala\w*)\b/.test(t)))return true
 }
 return film(t)&&(physical(t)||scene(t))&&/\b(?:vou|pretendo|quero|faria|farei|faco|gravo|gravaria|mostraria|mostro|posso|pensei|ideia|corte|mostrar|gravando|fazer)\b/.test(t)
}
const aluminium=t=>/\b(?:prefiro|quero|escolhi|melhor|preferencia)\b.{0,28}\baluminio\b|\baluminio (?:e |seria )?(?:bem |muito )?melhor\b/.test(t)
const inoxQuestion=t=>/\binox(?:idavel)?\b/.test(t)&&/\b(?:serve|funciona|pode ser|tudo bem|adequad[oa]|atende|de acordo|aceita|confirma)\b/.test(t)&&t.split('?').length===2&&!/\b(?:ou|ja vendeu|ja gravou|link)\b|\binox\b.*\baluminio\b/.test(t)
const materialYes=t=>/^(?:(?:pode |serve |funciona |aceito )?si+m+|pode ser|confirmo|aceito|serve|funciona|estou de acordo)[\s!.,\p{Extended_Pictographic}\uFE0F]*$/u.test(t)
const inoxChoice=t=>/\b(?:aceito|quero|pode ser|prefiro|confirmo|topo|estou de acordo com)\b.{0,28}\binox(?:idavel)?\b|\binox(?:idavel)? (?:serve|funciona|pode ser|me atende|esta otimo)\b/.test(t)
const risk=t=>/\b(?:telhado|em cima da casa|ultimo degrau|subir (?:na laje|no muro)|escalar (?:o muro|o telhado)|teste de peso|aguentar meu peso|limpar o ventilador|trabalho em altura)\b/.test(t.replace(/(?:sem|nao (?:vou|precisa|pretendo)) (?:precisar )?(?:de )?subir(?: (?:na escada|no telhado))?/g,''))
const accepted=t=>/\b(?:adorei|gostei|amei) (?:a |essa |da |dessa )(?:ideia|sugestao)\b|\b(?:comeco a gravar seguindo|fica combinado)\b|\b(?:farei|faco|vou fazer|vou gravar|gravo|posso fazer|faria|vamos fazer|vou mostrar|vou seguir|seguirei|pode deixar)\b.{0,35}\b(?:assim|isso|dessa (?:forma|maneira)|desse jeito|conforme|roteiro|sugestao|ideia|como (?:voces|voce)|do jeito)\b|^(?:otim[oa]|perfeito|sim+|combinado|adorei|claro|topo|fechado|pode ser)[\s!,.]*(?:\s*(?:otima ideia|adorei a ideia|farei|vou fazer|faco|combinado|perfeito|sim+|claro|topo|pode ser|pode deixar)\b|[!. ]*$)/.test(t)
const intent=t=>/\b(?:aceito|topo|estou de acordo|quero|tenho interesse|fiz a solicitacao|solicitei|prefiro|vou fazer|adoraria|farei|combinado|vou gravar|vou mostrar|gravo|posso fazer|posso gravar|pretendo|sim+)\b/.test(t)
const sizes=t=>[...new Set(Array.from(t.matchAll(/\b(\d)\s*(?:[.]|m)(\d)0?(?:\s*m(?:etros?)?)?(?!\d)/g),m=>m[1]+'.'+m[2]))]
function findTarget(t,products){
 const measures=sizes(t)
 const urls=[...t.matchAll(/anbiux-br\.pages\.dev\/([\w-]+)\//g)].map(x=>x[1].replace(/-b$/,''))
 const families=[/escada|degrau|\binox\b|carbono/.test(t)&&'ladder',/\bipad\b|\ba(?:16|2696|2757|2777|3162|3354|3355|3356)\b/.test(t)&&'IPAD',/\bmacbook\b|\ba3404\b/.test(t)&&'MAC'].filter(Boolean)
 if(!measures.length&&!urls.length&&!families.length)return undefined
 if(measures.length>1||urls.length>1||families.length>1)return null
 const pool=products.filter(s=>{
  if(families.length&&family(s.sku)!==families[0])return false
  if(urls.length&&key(s.sku)!==urls[0])return false
  if(measures.length&&family(s.sku)==='ladder'&&s.sku.split('-')[1]!==measures[0])return false
  if(measures.length&&family(s.sku)!=='ladder'&&!families.length)return false
  if(/inox/.test(t)&&!s.sku.startsWith('BXG-')||/carbono/.test(t)&&!s.sku.startsWith('TG-'))return false
  if(/\brosa\b/.test(t)&&!s.sku.includes('PINK')||/\bazul\b/.test(t)&&!s.sku.includes('BLUE'))return false
  return true
 })
 return pool.length===1?pool[0]:null
}
function correlate(rows,products){
 const bySku=new Map(products.map(s=>[s,{values:{},proof:{}}]))
 let joint=null,safety=null,focus=products.length===1?products[0]:null,proposal,offered,shop=false
 let priorPlan,question,material
 for(const [i,r] of rows.entries()){
  if(!['in','out'].includes(r.side)||!r.body||r.system||r.card||r.automated||/^(?:免费样品|商品已添加|在达人回复之前|平台提醒|\[)/.test(r.body.trim()))continue
  const written=r.side==='out'&&r.body.includes('anbiux-br.pages.dev/')?r.body.split(/\n(?:Escada Retr[aá]til |Escada Multifuncional |Kit Capa |Smart Case |免费样品)/i)[0]:r.body
  const t=fold(written)
  let body=t.replace(/https?:\/\/\S+/g,'').trim()
  if(!body&&!/anbiux-br\.pages\.dev/.test(t))continue
  // Both sizes are independently named by the creator and repeated in one shared demonstration.
  const prevJoint=joint; joint=null
  if(r.side==='in'&&prevJoint&&(accepted(body)||shortYes(body))&&!/\b(?:nao|mas|talvez|so|apenas|porem)\b|\?/.test(body)&&!sizes(body).length){
   for(const s of prevJoint.targets){
    const rec=bySku.get(s)
    for(const k of ['意愿','双向交流','型号','创意']){
     rec.values[k]=true;rec.proof[k]=[prevJoint.i-1,i]
    }
   }
   continue
  }
  if(r.side==='out'&&sizes(body).length===2&&rows[i-1]?.side==='in'&&/(?:cada uma|as duas|ambas)/.test(body)&&film(body)&&physical(body)&&!risk(body)){
   const choice=fold(rows[i-1].body),dims=sizes(body)
   const targets=dims.map(size=>findTarget('escada '+size+(/carbono/.test(body)?' carbono':/inox/.test(body)?' inox':''),products))
   if(targets.every(Boolean)&&sizes(choice).sort().join()===dims.sort().join()&&/\be\b/.test(choice)&&!/\b(?:ou|nao)\b|\?/.test(choice))joint={targets,i}
  }
  let resolved=findTarget(t,products)
  if(r.side==='out'&&focus?.sku.startsWith('BXG-')&&resolved===null&&body.includes('?')){
   // A shop clarification can contrast an existing order with the size
   // just chosen by the creator. Only keep the latter when named explicitly.
   const choice=body.match(/\ba de (\d[.m]\d0?)\s*m? que (?:voce|vc) quer\b.{0,45}\baluminio\b/)
   if(choice&&findTarget('escada '+choice[1],products)===focus)resolved=focus
  }
  if(r.side==='in'&&focus&&family(focus.sku)==='ladder'&&resolved!==focus&&/\b(?:prefiro|escolhi|solicitei|pedi|quero|optei)\b.{0,26}\b\d[.m]\d/.test(body)&&!/\?|nao/.test(body)){
   const rec=bySku.get(focus)
   if(rec.values.型号||rec.values.创意){rec.values.型号=false;rec.proof.型号=[i,i];delete rec.values.创意;delete rec.proof.创意}
  }
  const specific=/anbiux-br\.pages\.dev\/|\b\d[.m]\d|\ba3404\b|\bipad\b|\bmacbook\b/.test(t)
  if(resolved!==undefined&&(resolved||specific||!focus||findTarget(t,[focus])!==focus)){
   if(resolved!==focus){proposal=null;offered=null;safety=null}
   focus=resolved
  }
  const ladder=family(focus?.sku)==='ladder'
  const plan=priorPlan,asked=question,metal=material
  priorPlan=question=material=null
  if(r.side==='out'){
   shop=true
   safety=focus&&/sem subir|nao suba|nunca suba/.test(body)&&/do chao|no chao|piso plano/.test(body)&&!body.includes('?')?{focus,i}:null
   const clean=!risk(body)&&!/\b(?:ja (?:fez|gravou|vendeu)|link|qual (?:modelo|tamanho)|pode me mandar|aprovacao|prazo)\b/.test(body)&&!/\?.+\?/.test(body)
   const dimension=ladder&&resolved===focus&&sizes(body).length===1
   if(ladder&&clean&&film(body)&&body.includes('?'))question=focus
   if(ladder&&inoxQuestion(body))material={focus,i}
   proposal=focus&&clean&&film(body)&&(physical(body)||scene(body)||ladder&&ladderScene(body))?{focus,i,dimension}:null
   // Only an explicit adaptation and the creator's next agreement bind a
   // different size. The previous sample need not be in the pending list.
   if(plan&&dimension&&clean&&focus.sku.startsWith(plan.series)&&/\badapt\w*\b.{0,36}\b(?:ideia|roteiro|video|cena)\b/.test(body)&&body.includes('?')){
    proposal={focus,i,dimension,from:plan.i}
   }
   if(focus&&specific)offered=focus
   continue
  }
  const prev=proposal;proposal=null
  if(!risk(body)&&!/\b(?:nao|nunca|mas|porem|talvez|desisti|aluminio|ipad|macbook)\b|\?/.test(body)&&
    sizes(body).length===1&&/\b(?:escada|degraus?|inox|carbono)\b/.test(body)&&creatorIdea(body,true)){
   const series=ladder?focus.sku.split('-')[0]+'-':/carbono/.test(body)?'TG-':/inox/.test(body)||/^3[.][28]$/.test(sizes(body)[0])?'BXG-':null
   if(series)priorPlan={series,i}
  }
  if(!focus)continue
  const rec=bySku.get(focus)
  const mark=(k,v=true,from=i)=>{rec.values[k]=v;rec.proof[k]=[from,i]}
  if(focus.sku.startsWith('BXG-')&&aluminium(body)&&!/\bnao\b|\?/.test(body)){
   rec.materialPending=true;rec.proof.materialPending=[i,i]
  }
  if(/\b(?:nao (?:quero mais|tenho interesse|vou participar)|desisti|cancelei (?:o pedido|a solicitacao)|retirei (?:o pedido|a solicitacao))\b/.test(body)){mark('意愿',false);continue}
  if(rec.values.暂停或冲突&&/\b(?:vou|farei|gravarei|gravar|fazer|filmar)\b.{0,65}\b(?:do chao|no chao|em solo)\b/.test(body)&&!risk(body)&&!/\b(?:nao|mas|talvez)\b|\?/.test(body)){
   delete rec.values.暂停或冲突;delete rec.proof.暂停或冲突;mark('双向交流',shop);mark('意愿')
  }
  if(risk(body)&&!/(?:nao vai me ajudar|nao vou|sem precisar) (?:a )?subir/.test(body)&&/\b(?:vou|posso|quero|pretendo|subindo|gravar|filmando|limpar|subir (?:em cima|no telhado|na escada))\b/.test(body)){safety=null;mark('暂停或冲突');continue}
  if(!/(?:nao (?:posso|quero|vou|consigo|aceito|concordo)|\bmas\b|\bporem\b|desisti|talvez)/.test(body)){
   body=body.replace(/\b(?:ainda )?nao (?:produzi|gravei|fiz|divulguei) (?:conteudo|videos?) (?:de|com) escadas?\b/g,'').replace(/(?:a solicitacao |o pedido )?(?:ja )?(?:ficou disponivel|apareceu) (?:pra|para) voces[^?]*\?/g,'').trim()
  }
  // A request for an unreceived sample can precede the creator's own scene.
  // Only remove that one question. Keep refusals, ambiguity and safety checks.
  if(ladder&&/^((?:eu )?ainda nao tenho a escada[^?]{0,52})?[, ]*(?:seria possivel|voce pode)\b[^?]{0,95}\bamostra gratis\b[^?]{0,70}\?\s*assim que chegar,? (?:consigo|vou|posso) mostrar\b/.test(body)&&
    !/\b(?:mas|porem|nunca|talvez|desisti|cancel\w*|recus\w*|nao)\b/.test(body.replace(/^(?:eu )?ainda nao tenho a escada/,''))&&!risk(body))body=body.slice(body.indexOf('?')+1).trim()
  const answer=body.replace(/^(?:(?:oi|ola)[!, ]*)?(?:tudo bem|tudo bom)\?\s*/,'')
  if(!answer||/\b(?:nao|nunca|mas|porem|infelizmente|talvez|ainda nao|se der)\b|\?/.test(answer))continue
  if(safety?.focus===focus&&rec.values.暂停或冲突&&/^(?:ok\b|combinado\b|entendi\b|sim\b|pode deixar\b|perfeito\b)/.test(answer)){
   delete rec.values.暂停或冲突;delete rec.proof.暂停或冲突;safety=null
  }
  if(rec.materialPending&&!/\b(?:ou|aluminio)\b/.test(answer)&&(inoxChoice(answer)||metal?.focus===focus&&materialYes(answer))){
   delete rec.materialPending
   mark('型号',true,metal?.i??i)
  }
  const agrees=prev?.focus===focus&&(accepted(answer)||shortYes(answer))
  const idea=agrees||creatorIdea(body,ladder,asked===focus)
  if(idea){mark('创意',true,agrees?prev.from??prev.i:i);mark('意愿')}
  const chosen=ladder&&resolved===focus&&/\b\d[.m]\d/.test(body)&&(/\b(?:pedi|escolhi|solicitei|consegui solicitar|prefiro|pode ser|optei|seria|a de|quero|modelo|aceito|topo)\b/.test(body)||idea||/^(?:a |de )?\d[.m]\d0?\s*m?[!. ]*$/.test(body))
  if(ladder&&agrees&&prev.dimension)mark('型号',true,prev.i)
  if(chosen||ladder&&focus===offered&&/\b(?:essa|esta) escada\b/.test(body)&&intent(body))mark('型号')
  if(!ladder&&resolved===focus&&/\b(?:tenho|meu|uso|possuo)\b.{0,30}\b(?:ipad|macbook|a3404|a16|modelo)\b/.test(body)&&
    (family(focus.sku)==='MAC'?/\ba3404\b/:/\b(?:a16|a2696|a2757|a2777|a3162|a3354|a3355|a3356|10[ªa°]?\s*geracao)\b/).test(body))mark('型号')
  if(idea||chosen||rec.values.型号===true&&rec.proof.型号?.[1]===i||intent(body)&&body.length>5||/vamos (?:sim )?fazer uma parceria/.test(body)){
   mark('意愿')
   if(shop)mark('双向交流')
  }
 }
 // A sole application can corroborate the exact invitation the creator accepted.
 // Never transfer an idea to a second model or infer a device from a case application.
 if(products.length===1){
  const s=products[0],rec=bySku.get(s),slug=key(s.sku)
  if(slug&&family(s.sku)==='ladder'&&s.application&&s.stage==='待审核'&&rec.values.型号==null&&!rec.values.暂停或冲突){
   const invite=rows.findLastIndex(r=>r.side==='out'&&r.body?.includes('anbiux-br.pages.dev/'+slug+'/')&&findTarget(fold(r.body.split('\nEscada ')[0]),products)===s)
   const discussion=rows.slice(invite+1).filter(r=>['in','out'].includes(r.side)&&r.body&&!r.system&&!r.card&&!r.automated)
   const ambiguity=discussion.some(r=>findTarget(fold(r.body),products)===null||/articulad|prefiro outr|nao quero|desisti|cancelei|outra medida/.test(fold(r.body)))
   const applied=rows.findLastIndex((r,i)=>i>invite&&r.side==='in'&&!r.card&&!r.system&&
    /\b(?:eu ja solicitei|(?:solicitei|acabei de solicitar|pedi) (?:a )?amostra)\b/.test(fold(r.body))&&
    !/\b(?:nao|nunca|ainda vou|vou|tentei|se)\b|\?/.test(fold(r.body)))
   if(invite>=0&&!ambiguity&&applied>invite&&rec.values.双向交流&&rec.values.意愿){
    rec.values.型号=true;rec.proof.型号=[invite,applied]
    const answer=rows.findLastIndex((r,i)=>i>applied&&r.side==='in'&&!r.system&&!r.card&&
     /(?:obras? (?:na|em) (?:minha )?casa|construcao da minha casa).{0,72}(?:conteudos?|videos?|gravacao)/.test(fold(r.body))&&
     !risk(fold(r.body))&&!/\b(?:nao|nunca|talvez|desisti)\b|\?/.test(fold(r.body))&&
     rows[i-1]?.side==='out'&&/em que situacao.{0,62}(?:video|gravar)/.test(fold(rows[i-1].body)))
    if(answer>=0&&rec.values.创意==null){rec.values.创意=true;rec.proof.创意=[answer-1,answer]}
   }
   const end=rec.proof.创意?.[1]
   if(invite>=0&&!ambiguity&&end>invite&&rec.values.意愿&&rec.values.双向交流&&
    discussion.some(r=>r.side==='in'&&/\b(?:vamos gravar|vou gravar|vou mostrar|quero gravar|consigo (?:mostrar|demonstrar)|posso gravar|ja solicitei)\b/.test(fold(r.body)))){
    rec.values.型号=true;rec.proof.型号=[invite,end]
   }
  }
 }
 for(const rec of bySku.values())if(rec.materialPending&&rec.values.型号!==false)delete rec.values.型号
 return bySku
}
function answered(tracks,reply){
 const open=(tracks||[]).filter(t=>t.stage==='待审核'&&t.sku)
 if(!open.length)return false
 const text=fold(reply),specific=findTarget(text,open)
 const agreed=open.filter(t=>t.checks.型号适配&&t.checks.实质双向交流&&!t.deferred)
 const sameFamily=open.every(s=>family(s.sku)===family(open[0].sku))
 const generic=specific===undefined||sameFamily&&!/\d[.m]\d|ipad|macbook|a3404/.test(text)
 const primary=open.length===1?open[0]:agreed.length===1?agreed[0]:null
 const t=specific||(generic?primary:null)
 if(!t)return false
 const questions=text.split('?').slice(0,-1)
 if(questions.some(q=>t.checks.型号适配&&/\b(?:qual (?:e )?(?:o |a |seu |sua )?(?:modelo|medida|tamanho|versao|geracao|escada|ipad|macbook)|(?:voce |vc )?(?:tem|usa|possui) (?:um |o )?(?:ipad|macbook)|qual (?:delas|dos dois) (?:voce )?prefere)\b/.test(q)))return true
 if(questions.some(q=>t.checks.具体拍法&&/\b(?:(?:como|onde|qual cena|que ideia|qual ideia).{0,45}(?:gravar|filmar|mostrar|video|live)|(?:topa|que tal|pensa em|pretende) (?:gravar|mostrar|filmar))\b/.test(q)))return true
 if(t.routes.length||t.values.已核作品||t.values.已核战绩){
  if(/(?:pode|consegue|poderia|me).{0,22}(?:mandar?|enviar?|passar?).{0,40}(?:link|print|resultado|video seu)/.test(text))return true
  if(questions.some(q=>/\bja (?:gravou|publicou|divulgou|vendeu|mostrou|fez videos?)\b/.test(q)))return true
 }
 return false
}
module.exports={commerce,correlate,findTarget,answered,inoxQuestion}
