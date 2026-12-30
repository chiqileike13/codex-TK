'use strict'
// Free sample application guidance only. No recommendation, approval or shipment transition.
const boundary=require('./creator-policy-24.cjs')
const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim()
const paid=/\b(?:taxa fixa|cache|valor fixo|quanto (?:paga|pagam)|comissao|pagamento|cobro|reembolsavel|reembolso|remuneracao|pago por video|publi paga)\b/
const stop=/\b(?:nao (?:quero|tenho interesse|posso|vou|aceito|consigo|me (?:mande|chame|procure))|sem interesse|pare de|desisti|desisto|nao envie|nao entre em contato|cancelei|rejeitado|negado|violacao|infracao|telhado|ultimo degrau|laje|teste de peso|subir no muro|suspens[oa]|conta bloqueada)\b/
const claim=/免费样品申请|\b(?:solicitei|pedi (?:a|uma|outra|de novo|pelo|essa|aquela)|ja pedi\b|fiz (?:a |uma |o |um )?(?:nov[oa] )?(?:solicitacao|pedido)|pedid[oa] (?:feito|em analise|aprovad[oa])|aguard[oa] (?:a )?aprovacao|minha solicitacao|meu pedido esta|ja (?:apliquei|recebi|enviei o pedido)|ja (?:foi )?aprova[dr][oa]?)\b/
const ended=/\b(?:expir\w+|prazo (?:acabou|encerrou|venceu)|tempo (?:acabou|venceu)|perdi o prazo)\b/
const renewal=/\b(?:novo pedido|nova solicitacao|novo envio|pedir (?:outra|novamente|de novo)|solicitar (?:novamente|de novo)|peca (?:outra|novamente|de novo)|solicite (?:outra|novamente|de novo))\b/
function guided(body){
 const s=fold(body)
 if(/(?:fazer um novo pedido|fazer uma nova solicitacao|pedir de novo|pedir novamente).{0,80}(?:amostra|convite|pagina)/.test(s))return true
 if(/(?:amostra|convite|pagina).{0,120}(?:fazer um novo pedido|fazer uma nova solicitacao|pedir de novo|pedir novamente)/.test(s))return true
 return /(?:\b(?:solicite|peca|pode(?:m)? (?:pedir|solicitar|fazer o pedido)|consegue (?:pedir|solicitar)|tente (?:pedir|solicitar)|toque|clique|selecione)\b.{0,76}(?:amostra|pedido|convite|produto|por la)|amostra.{0,100}\b(?:solicite|peca|solicitar|pedir|fazer o pedido|faca o pedido|tocar|clicar|selecione|toque|clique)\b|(?:convite|pagina do produto).{0,60}(?:faca o pedido|pode solicitar|pode pedir|solicite|peca uma))/.test(s)
}
const fresh=(q,n,now)=>q?.n===n&&q.tab==='全部'&&q.loaded===true&&Number.isFinite(Date.parse(q.at))&&now>=Date.parse(q.at)&&now-Date.parse(q.at)<20*60000
function proof(q,n,now=Date.now()){
 if(!fresh(q,n,now))return
 if(q.hit===false&&q.empty===true&&q.candidates===0)return 'first'
 if(q.hit===true&&q.empty===false&&q.candidates===1&&q.stage==='已过期'&&q.title?.trim())return 'renew'
}
const yes=/\b(?:topo|tenho interesse|quero (?:sim|gravar|realizar|fazer|divulgar|participar)|aceito (?:sim|a parceria|participar)|adoraria (?:fazer|gravar|participar)|posso fazer|vamos fazer (?:a |uma )?parceria|vou solicitar a amostra|pretendo (?:gravar|fazer o video)|preciso de uma amostra|poderia mandar uma|manda uma (?:a?mostra)|me manda.{0,36}(?:gravar|video)|me manda (?:a|uma) escada|(?:envia|manda) (?:uma |a |essa )?escada (?:que eu|pra|para)|(?:gostaria|quero|preciso) (?:de )?(?:uma |a )?amostra)\b/
// Match the whole inbound turn. A positive opener must not hide an unrelated
// question, a prior request, a condition or an objection later in the turn.
function direct(s){
 const body=s.replace(/^(?:(?:oi|ola|bom dia|boa tarde|boa noite|tudo bem)[!,. ]+)+/,'')
   .replace(/[!. ,\p{Extended_Pictographic}\uFE0F]+$/gu,'')
 const question=body.replace(/^(?:eu )?(?:topo(?: sim)?|tenho interesse|quero sim|aceito sim)[.,! ]+(?:e )?/,'')
 if(/^(?:(?:como|onde) (?:faco (?:pra|para) |posso |consigo )?(?:pedir|solicitar|receber)|(?:posso|consigo) (?:pedir|solicitar|receber)|(?:voces? )?(?:enviam|mandam|fornecem)) (?:uma |a )?amostra(?: gratis| gratuita)?(?: da escada)?[!? .]*$/.test(question))return 'asks'
 if(/^vamos fazer (?:a |uma )?parceria(?: com voces)?\s*\??$/.test(body))return 'accepts'
 if(/^(?:eu )?(?:topo(?: sim| a parceria)?|tenho interesse(?: sim| na parceria| em fazer (?:uma |a )?parceria)?|aceito (?:sim|a parceria|participar)|quero (?:sim|participar)|(?:quero|gostaria de|adoraria) fazer (?:uma |a )?parceria(?: com voces?)?|vou solicitar a amostra(?: entao)?|topo gravar(?: um video)?(?: (?:da|com a) escada)?)$/.test(body))return 'accepts'
 if(/^(?:eu )?(?:quero|gostaria de|preciso de|tenho interesse em receber) (?:(?:pedir|solicitar|receber) )?(?:uma |a )?amostra(?: gratis| gratuita)?(?: da escada)?(?: (?:para|pra) (?:gravar|fazer) (?:(?:o|um) )?video)?$/.test(body))return 'requests'
}
const shelf=r=>/^商品已添加到橱窗[。！!\s]*$/.test(r.body||'')
// A filming plan can supply the opening, without asking for another script.
// Evidence, on the other hand, still needs a substantive answer before a link to the application.
function filming(recent,s,offer){
 if(!recent||/\b(?:taxa|se tiver|se voce|caso|so se|permissa[o]|autoriz\w*|direitos?|imagens? de voces|prazo|entrega|estoque|esgotad\w+|problema|erro|cancel\w*|whatsapp|preco|valor|reembols\w*|comissao|pagamento|contrato|exclusiv\w*|aprov\w*|ja (?:mandei|enviei|fiz)|cade|nao consigo|nao (?:abre|aparece)|fora do ar|link (?:do|da) (?:convite|produto|escada)|ipad|macbook)\b/.test(recent))return
 const video=/\b(?:videos?|gravar|gravando|mostraria|mostrar|mostrando|demonstrar|filmaria|exibir)\b/.test(recent)
 const wants=/\b(?:vou (?:mostrar|gravar|demonstrar)|pretendo (?:fazer|gravar)|mostraria|me imagino gravando|quero (?:gravar|realizar|fazer (?:o|um) video)|topo gravar|posso gravar|gostaria de gravar|faco o video)\b/.test(recent)
 const needed=/\b(?:preciso de uma amostra|poderia mandar uma|manda(?:r)? uma (?:a?mostra|escada)|envia(?:r)? uma amostra)\b/.test(recent)
 const priorPlan=yes.test(s)||/\b(?:vou|pretendo|posso|quero) (?:gravar|fazer) (?:o |um )?video\b|\bfaco o video\b/.test(s)
 if(priorPlan&&/^(?:beleza[,! ]+)?(?:mas )?e a escada[.? !]*$/.test(recent))return {intro:['Sobre a escada, a solicitação é pelo TikTok Shop. 😊','关于这款梯子，可以在 TikTok Shop 上提交申请。']}
 if(priorPlan&&/\b(?:vendi|vendas|unidades)\b/.test(recent)&&/\b(?:tem|alguma|uma) (?:alguma )?(?:posicao|novidade)[?!. ]*$/.test(recent))return {combine:true}
 if(/https?:|www\.|@/.test(recent))return yes.test(s)&&/https:\/\/(?:(?:vt|vm|www)\.)?tiktok\.com\//.test(recent)&&!/\?[^=\s]*\s/.test(recent)?{combine:true}:undefined
 if(/\?/.test(recent)&&!(needed&&/\b(?:poderia|pode) mandar uma (?:para|pra) (?:os nossos |o |um )?videos?\s*\?[! ]*$/.test(recent)))return
 if(/\b(?:nao|nem|porem|so que|quando|quanto custa|como faco|qual (?:o|a))\b/.test(recent))return
 if(needed&&/entender|conhecer|testar/.test(recent))return {intro:['Faz sentido querer conhecer a escada antes de gravar. 😊','理解你想在拍摄前先了解这款梯子。']}
 if(needed&&/lampada/.test(recent)&&video)return {intro:['A cena que você pensou ajuda a mostrar a utilidade da escada. Siga as instruções de segurança na gravação.','你设想的场景能让人看懂梯子的用途。拍摄时请遵守安全说明。']}
 if(needed&&video)return {intro:['Entendi, você quer a escada para gravar o vídeo. 😊','明白了，你想用这款梯子拍视频。']}
 if(/^sim[, ]+estou (?:construindo|reformando)(?: minha casa)?[.! ]*$/.test(recent)&&/ideia|gravar|mostrar/.test(offer)&&/vitrine/.test(offer))return {intro:['A obra pode render um vídeo bem natural sobre a utilidade da escada. 😊','施工场景很适合自然地展示梯子的用途。']}
 if(wants&&video&&/\b(?:escada|com ela|usando ela|subindo nela)\b/.test(recent)){
  if(/pintura|pintar/.test(recent))return {intro:['Gostei da ideia de mostrar a escada durante a pintura. Dá para acompanhar a transformação do ambiente! 😊','我喜欢你在刷漆时展示梯子的想法，观众能看到空间的变化。']}
  if(/dia a dia|dia dia|tarefa|rotina/.test(recent))return {intro:['Mostrar uma tarefa do dia a dia ajuda a ver a utilidade da escada. Gostei da ideia! 😊','展示日常任务能让人看懂梯子的用途，我喜欢这个想法！']}
 }
 if(yes.test(s)&&video&&/\b(?:produtos?|comerciais|vendas|vendi|alicates?|ferramentas|eletrica)\b/.test(recent))return {combine:true}
}
// A short negative belongs to the preceding question. Require explicit
// willingness and a location from this creator before explaining the sample.
function firstLadderVideo(rows,recent){
 if(!/^(?:(?:oi|ola|bom dia|boa tarde|boa noite)[,! .]+)?ainda nao[.! ]*$/.test(recent))return
 const i=rows.findLastIndex(r=>r.side==='out')
 if(i<1)return
 const ask=fold(rows[i].body)
 if(!/^[^?]*\bja (?:gravou|fez) (?:algum |um )?video (?:de vendas )?(?:com |de |sobre )(?:outro modelo de |uma )?escadas?\?(?: se tiver,? pode me mostrar por aqui\?)?$/.test(ask))return
 const older=rows.slice(0,i),before=older.slice(older.findLastIndex(r=>r.side==='out')+1).map(r=>fold(r.body))
 if(!/^(?:(?:oi|ola|bom dia|boa tarde|boa noite)[,! .]+)?(?:(?:ao|do) lado da minha casa[.! ]+)?(?:eu )?usaria sim[,!. ]+(?:so que |mas )?nao tenho (?:essa |a |uma )?escada[.! ]*$/.test(before.join(' ')))return
 if(!older.some(r=>r.side==='in'&&/^(?:ao|do) lado da minha casa[.! ]*$/.test(fold(r.body))))return
 return {intro:['Entendi, seria seu primeiro vídeo de vendas com uma escada! 😊 Gostei da ideia de gravar ao lado da sua casa. Você pode mostrar quanto espaço ela ocupa fechada e depois aberta.','明白了，这是你第一次拍梯子带货视频！😊 我喜欢你在家旁边拍摄的想法，可以对比一下梯子收拢和展开时占用的空间。']}
}
function intent(p,{selected=false,prior=[]}={}){
 if(!p?.n||!p.workflow||p.thread?.n!==p.n||!p.thread.full||p.thread.failed||p.thread.draft||p.reviewHold||p.draftOnly||
    p.workflow.conflict||p.workflow.declined||p.workflow.life||p.creative?.stage==='暂停联系'||p.samples?.length||
    p.tracks?.some(t=>t.stage!=='待确认商品'||t.sku||t.pid||t.application||t.values?.暂停或冲突||t.values?.意愿===false||t.values?.型号===false||t.incompatible))return
 const rows=p.thread.rows.filter(r=>r.side==='in'||r.side==='out')
 const last=rows.at(-1)
 if(!last||last.side!==(selected?'out':'in')||selected&&(p.inboxPreview||p.workflow.reminded))return
 const flags=boundary.situation(rows)
 if(flags.has(29)||flags.has(34)||boundary.repeatedRisk(rows))return
 const shop=rows.filter(r=>r.side==='out').map(r=>r.body||'')
 const ins=rows.filter(r=>r.side==='in'),texts=ins.map(r=>fold(r.body))
 const turn=rows.slice(rows.findLastIndex(r=>r.side==='out')+1).filter(r=>!shelf(r))
 const s=fold(texts.join(' ')),recent=fold(turn.map(r=>r.body).join(' '))
 // A background in a named review is not itself a proposal to climb onto it.
 const checked=selected?texts.map(t=>t.replace(/^eu iria fazer o video (?:em frente|enfrente) ao portao,? ?(?:a )?onde tem o telhado do portao[.! ]*$/,'gravar em frente ao portao')).join(' '):s
 if(!shop.length||!ins.length||stop.test(checked)||paid.test(s))return
 const offer=fold(shop.join(' '))
 const hasLadder=/\bescadas?\b/.test(offer),hasIpad=/\bipad\b/.test(offer),hasMac=/\bmacbook\b/.test(offer)
 const category=hasLadder&&!hasIpad&&!hasMac?'ladder':!hasLadder&&hasIpad&&!hasMac?'ipad':!hasLadder&&!hasIpad&&hasMac?'mac':null
 if(ended.test(s)){
  const index=rows.findLastIndex(r=>r.side==='in'&&/^免费样品申请\s+已取消\s+免费样品\s+/.test(r.body||''))
  if(index<0||!ended.test(texts.at(-1))||!selected&&!ended.test(recent))return
  const after=rows.slice(index+1)
  const requestText=fold(after.slice(after.findLastIndex(r=>r.side==='out')+1).map(r=>r.body).join(' '))
  if(after.some(r=>r.side==='out'&&guided(r.body)&&renewal.test(fold(r.body)))||prior.some(x=>renewal.test(fold(x))&&guided(x)))return
  const end=after.findIndex(r=>r.side==='in'&&ended.test(fold(r.body)))
  if(end<0||after.some((r,i)=>r.side==='in'&&(i>=end&&claim.test(fold(r.body))||/\b(?:(?:fiz|enviei|mandei|abri|tenho|solicitei|pedi) (?:outro|outra|nov[oa])|nao (?:tenho mais interesse|precisa mais|preciso mais)|pedido pendente|pedido em andamento)\b/.test(fold(r.body)))))return
  const offeredAgain=after.slice(0,end).some(r=>r.side==='in'&&/\b(?:se (?:quiser|precisar) (?:eu )?(?:solicito|peco) (?:outra|de novo|novamente))\b/.test(fold(r.body)))
  const willing=offeredAgain||/\b(?:posso|consigo|gostaria de|quero) (?:fazer (?:um novo pedido|uma nova solicitacao)|(?:pedir|solicitar) (?:outra|de novo|novamente))\b|\b(?:ainda tenho interesse|continuo interessad[oa]|tenho interesse na parceria)\b/.test(requestText)
  if(!selected&&(!willing||/(?:outr[ao] (?:produto|modelo|escada)|nao (?:preciso|quero|tenho|precisa)|\d[,.]\d\s*m\b)/.test(requestText)))return
  if(!selected&&/preco|problema|taxa|como (?:faco|vai)|onde esta|envio|entrega|aprovacao|estoque|link|produto errado|nao consigo|reprov/.test(requestText))return
  return {kind:'renew',category,card:rows[index].body}
 }
 if(claim.test(s)||shop.concat(prior).some(guided))return
 const scene=/sim estou construindo/.test(s)&&/vitrine/.test(offer)&&/ideia/.test(offer)
 const experience=/fornece amostra gratis/.test(s)&&/trabalhei.{0,20}escadas/.test(s)
 const request=/faco o video.{0,30}dia a dia/.test(s)&&/uso escada/.test(s)
 const mode=direct(recent),asks=mode==='asks'
 const context=!selected&&!mode&&category==='ladder'?firstLadderVideo(rows,recent)||filming(recent,s,offer):undefined
 const agreedScene=selected&&category==='ladder'&&texts.some(t=>
  !/\b(?:nao|talvez|mas|porem|so se|depende|sem|antes de|se puder)\b|[?]/.test(t)&&
  /^(?:(?:oi|ola|sim)[,! ]+)?(?:adoraria[,! ]+(?:eu )?gravaria |(?:eu )?iria (?:fazer (?:o|um) video|gravar) |(?:me )?(?:envia|manda) uma amostra gratis e (?:eu )?(?:divulgo|gravo) )/.test(t))
 if(!mode&&!context&&!yes.test(s)&&!(selected&&(scene||experience||request||agreedScene)))return
 if(!selected){
  // Never let the invitation replace a real question, attachment, negotiation or negative.
  if(!mode&&!context||!hasLadder&&/\bescada\b/.test(recent)||turn.some(r=>r.image||r.pics?.length||!r.body))return
 }
 if(!category&&!((selected||mode)&&hasIpad&&hasMac&&!hasLadder))return
 if((hasIpad||hasMac)&&/nao tenho|incompativel|outro modelo/.test(s))return
 return {kind:'first',category:category||'cases',asks,...context}
}
function action(p,q,now=Date.now(),options={}){
 const x=intent(p,options)
 if(!x||proof(q,p.n,now)!==x.kind)return
 const renew=x.kind==='renew'
 let reply,zh
 if(renew){
  if(!x.card.split('\n').map(s=>s.trim()).includes(q.title))return
  if(!/escada/.test(fold(q.title)))return
  const specs=fold(q.title).match(/\b(\d[.,]\d)\s*m\b/g)
  const material=fold(q.title).includes('carbono')?'aço carbono':fold(q.title).includes('inox')?'inox':''
  if(!material||specs?.length!==1)return
  const measure=specs[0].slice(0,3).replace('.',',')
  const product='escada de '+material+' de '+measure+' m'
  reply='Conferi no TikTok Shop e o pedido da '+product+' expirou. Desculpe pela espera! Se ainda tiver interesse e a opção “Amostra grátis” estiver disponível na página dessa escada, pode fazer um novo pedido por lá. Se já fez outro, não precisa repetir. A equipe avalia cada pedido manualmente. 😊'
  zh='我在 TikTok Shop 核实了，'+measure.replace(',','.')+' 米'+(material==='inox'?'不锈钢':'碳钢')+'梯的申请已过期。抱歉让你久等！如果还感兴趣，且该款商品页仍有免费样品入口，可以重新申请。已重新提交就不用再申请，团队会逐份人工审核。'
 }else{
  const lead=options.lead||'',leadZh=options.leadZh||''
  if(!!lead!==!!leadZh||lead&&(!options.selected||/[\n?？]|https?:|@|\d{5}|aprova|enviare|garant|amostra|pedido|solicit|comiss|gr[aá]tis|prazo/i.test(lead)||boundary.unsafeReply(lead)))return
  const ladder=x.category==='ladder'
  const item=ladder?'da escada':x.category==='ipad'?'da capa para iPad':x.category==='mac'?'do kit para MacBook Neo':'do produto compatível'
  const subject=ladder?'梯子':x.category==='ipad'?'iPad 保护壳':x.category==='mac'?'MacBook Neo 套装':'适配商品'
  const prefix=lead||x.intro?.[0]||(ladder?(x.asks?'Para a escada, o caminho é pelo próprio TikTok Shop. 😊':'Que bom que topa a parceria! 😊'):'Confira primeiro se o modelo indicado no convite é o do seu aparelho. 😊')
  if(!ladder&&lead&&!/modelo|compativel|encaix/.test(fold(lead)))return
  reply=prefix+' Se ainda não fez o pedido, abra o convite '+item+' no TikTok Shop e toque em “Amostra grátis”, se a opção aparecer. A equipe analisa cada solicitação manualmente.'
  zh=(leadZh||x.intro?.[1]||(ladder?(x.asks?'梯子可以在 TikTok Shop 里申请。':'很高兴你愿意合作！'):'请先确认邀请中的型号和你的设备一致。'))+' 如果还没申请，可以打开 TikTok Shop 的'+subject+'邀请，看到“免费样品”入口后点击申请。每份申请由团队人工审核。'
  if(x.combine)return {action:'supplement',sampleStep:'first',combine:true,step:'引导免费申请',
   reply:'Se ainda não pediu, toque em “Amostra grátis” no convite da escada, se aparecer. A análise é manual.',
   zh:'如果还没申请，梯子邀请里有“免费样品”入口时可以点选申请。由团队人工审核。'}
 }
 return {action:'reply',sampleStep:x.kind,step:renew?'引导过期重申':'引导免费申请',reason:renew?'平台已核当款过期，未发现新申请':'合作意愿明确，免费样品全部页未查到申请，首次说明入口',reply,zh}
}
// Only changed inbound turns reach this function. Gather proofs in a single sample-tab
// session, then evaluate the saved conversation. No search or retry of historic leads.
function stage(people,state,{lookup,stop=()=>false,now,catalog=[]}={}){
 const byName=new Map(),prior=new Map(),blocked=new Set()
 for(const p of people)if(p?.n&&p.thread?.rows?.at(-1)?.side==='in'){
  byName.set(p.n,p);prior.set(p.n,[])
 }
 if(!byName.size||stop())return new Map()
 for(const v of Object.values(state)){
  if(!byName.has(v?.handle))continue
  if(['pending','uncertain'].includes(v.status))blocked.add(v.handle)
  if(v.status==='sent'&&v.reply)prior.get(v.handle).push(v.reply)
 }
 const result=new Map(),claims=new Set(),C=require('./application-claim.cjs')
 for(const [n,p] of byName){
  if(blocked.has(n))continue
  if(C.reported(p))claims.add(n)
  if(claims.has(n)||intent(p,{prior:prior.get(n)}))result.set(n,{reason:'lookup-unverified'})
 }
 if(!result.size)return result
 const found=new Map()
 try{
  const search=lookup||require('./sample-lookup.cjs').lookupOwned
  search([...result.keys()],stop,q=>{
   if(!result.has(q?.n))return
   found.set(q.n,found.has(q.n)?null:q)
  })
 }catch{
  // Retain only complete per-actor proofs already returned by the adapter.
  // Missing actors remain unverified and must be checked on a future turn.
 }
 for(const [n,q] of found){
  if(!q)continue
  if(claims.has(n)){
   const p=byName.get(n),time=now??Date.now()
   const claim=C.match(p,q,catalog,time)
   result.set(n,{claim,lookup:q,ack:claim&&C.confirm(p,q,catalog,time),reason:claim?'application-on-file':fresh(q,n,time)?'claim-unconfirmed':'lookup-unverified'})
   continue
  }
  const a=action(byName.get(n),q,now??Date.now(),{prior:prior.get(n)})
  const freshEmpty=proof(q,n,now??Date.now())==='first'
  result.set(n,a?{action:a,lookup:q}:{reason:freshEmpty?'expiry-unconfirmed':q.hit&&fresh(q,n,now??Date.now())?'application-on-file':'lookup-unverified',lookup:q})
 }
 return result
}
function validated(p,q,planned,now=Date.now()){
 const next=action(p,q,now)
 return !!next&&planned?.action===next.action&&planned.combine===next.combine&&planned.sampleStep===next.sampleStep&&planned.reply===next.reply&&planned.step===next.step
}
function combine(p,q,plan,base,now=Date.now()){
 if(!plan?.combine||!validated(p,q,plan,now)||typeof base!=='string'||base.length<16||guided(base)||require('./reply-lite.cjs').reinvite(base)||boundary.unsafeReply(base))return
 const b=fold(base)
 if(!/\b(?:videos?|link|conteudo|gravacao|mostr\w*|vendas?|visualizacoes|curtidas|demonstra\w*|experiencia|divulgacao)\b/.test(b)||
  /(?:pedido|amostra|solicit|analise|nao podemos|nao estamos|estoque|esgotad|indisponivel|aprov|comissao|contrato|envio|entrega|aguard|momento|ipad|macbook|autoriza)/.test(b))return
 const result=base.trim()+' '+plan.reply
 if(result.length<=390)return result
}
module.exports={proof,intent,action,guided,stage,validated,combine}
