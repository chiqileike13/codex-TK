'use strict'
const G=require('./creator-guide.cjs'),O=require('./official-policy.cjs'),E=require('./progress-evidence.cjs')
const T=require('./product-track.cjs'),W=require('./workflow-view.cjs')
const ext=require('./creator-policy-24.cjs'),fold=x=>O.norm(x).replace(/\s+/g,' ').trim()
const hour=3600000,day=24*hour
const msgs=p=>p.thread.rows.filter(x=>['in','out'].includes(x.side))
const label=t=>t.sku.startsWith('MAC')?'o kit para MacBook Neo':t.sku.startsWith('IPAD')?'a capa para iPad':
 'a escada de '+(t.sku.startsWith('BXG')?'inox':'aço carbono')+' de '+t.sku.split('-')[1].replace('.',',')+' m'
const family=t=>t.sku.startsWith('MAC')?'Mac':t.sku.startsWith('IPAD')?'iPad':'梯子'
const kind=t=>({Mac:'capas para MacBook',iPad:'capas para iPad',梯子:'escadas'})[family(t)]
const say=(step,reply,extra={})=>({action:'reply',reason:step,step,reply,...extra})
const normTarget=s=>fold(s).replace(/(\d),(\d)/g,'$1.$2')
const productName=s=>typeof s==='string'&&s.length<=40&&/^[\p{L}’ -]+$/u.test(s.replace(/(?<!\S)3D(?!\S)/g,'D'))
function update(person,thread,db,works,now=Date.now()){
 if(!person||!thread?.full||thread.n!==person.n)return
 const p={...person,works:works||person.works,thread,creative:{...person.creative},inboxPreview:null}
 T.attach([p],db,{},now)
 W.classify(p,[],now)
 return p
}
function available(p){
 if(!p?.thread?.full||p.thread.draft||p.thread.failed||p.workflow?.conflict||p.workflow?.life||p.workflow?.declined||p.reviewHold||p.draftOnly||p.creative?.stage==='暂停联系')return []
 const rows=msgs(p),flags=ext.situation(rows)
 if(flags.has(29)||flags.has(34)||ext.repeatedRisk(rows))return []
 const latest=rows.filter(x=>x.side==='in').at(-1)
 if(!latest||/\b(?:nao (?:me |quero|tenho interesse|vou participar|mand[ae])|sem interesse|desisti|cancelei|pare de|nao envie|nao entre em contato)\b/.test(fold(latest.body)))return []
 return (p.tracks||[]).filter(t=>t.stage==='待审核'&&t.pid&&G.key(t.sku)&&t.checks.当款待审核&&t.checks.无冲突或暂停&&!t.deferred&&!t.expired&&!t.incompatible&&!t.values.暂停或冲突&&t.values.型号!==false&&t.values.意愿!==false)
}
function target(p,pool=available(p)){
 if(!pool.length)return
 const rows=msgs(p),last=rows.findLast(x=>x.side==='in')
 const stated=E.findTarget(normTarget(last.body),p.tracks.filter(t=>t.sku))
 if(stated!==undefined)return pool.includes(stated)?stated:undefined
 if(pool.length===1&&p.tracks.filter(t=>t.stage==='待审核'&&!t.deferred).length===1)return pool[0]
 const agreed=pool.filter(t=>t.checks.型号适配&&t.checks.实质双向交流)
 if(agreed.length===1)return agreed[0]
}
function facts(p,t,now=Date.now()){
 const d=p?.creatorDetail
 if(!t||t.expiresAt<=now||!O.eligible(t)||d?.schema!==2||d.n!==p.n||!(now-Date.parse(d.at)>=0&&now-Date.parse(d.at)<day))return
 const {items,related,rate}=O.evaluate(p,family(t))
 const ranked=(d.videos||[]).filter(v=>[1,2,3].includes(v.commerceRank))
 const count=Number(String(d.commerce?.视频数??'').replace(/,/g,''))
 const complete=Array.isArray(d.videos)&&ranked.length===items.length&&
  (items.length===3||String(d.commerce?.视频数??'').trim()!==''&&count===items.length)&&
  items.every((v,i)=>v.commerceRank===i+1&&v.url==='https://www.tiktok.com/@'+p.n+'/video/'+v.id&&/^\d{16,22}$/.test(v.id)&&
   productName(v.pt)&&Number.isSafeInteger(v.plays)&&v.plays>=0&&Number.isSafeInteger(v.likeCount)&&v.likeCount>=0)
 return {items,related,rate,complete}
}
function canAsk(p,t,f){
 if(!f?.complete||!O.eligible(t)||f.related.length||t.routes.length||t.recommended||t.values.已核作品||t.values.已核最佳视频||t.values.已核战绩||p.works?.length||p.salesShots?.length)return false
 if(family(t)==='梯子'&&msgs(p).some(r=>r.side==='out'
  ?/numeros de venda|quant[oa]s? (?:unidades|escadas)|vendeu.{0,45}\?|print.{0,40}venda/.test(fold(r.body))
  :/\b(?:vendi|vendemos|venderam) (?:mais de |umas? )?\d+\b|\b\d+ (?:escadas?|vendas?|unidades?)\b/.test(fold(r.body))))return false
 return !msgs(p).some(r=>r.side==='in'?r.image||r.pics?.length||/https?:|tiktok\.com|\[图片/i.test(r.body):
  /(?:mand|envi|compartilh|pass|mostr).{0,50}(?:link|print|video seu|seu video|resultado|exemplo)|(?:ja|tem|teria|possui).{0,35}(?:video|vendeu|venda|divulgou|gravou).{0,60}\?|quant[oa]s? (?:pedidos|vendas)|melhor video|mais curtidas|outro produto.{0,45}\?/i.test(fold(r.body)))
}
function official(p,t,now,exampleId,spotlight,verifiedPair){
 const f=facts(p,t,now)
 if(!f)return
 const out=fold(msgs(p).filter(r=>r.side==='out').map(r=>r.body).join(' '))
 const {rate,items}=f
 const notice=Number.isFinite(rate)&&rate>=0&&rate<30&&!/taxa.{0,45}(publica|postag).{0,65}%|%.{0,55}taxa.{0,40}(publica|postag)/.test(out)
 const rateText=notice?'Taxa estimada de publicação: '+String(rate).replace('.',',')+'%. Seguimos com a análise.':''
 const feedback=f.complete&&items.length&&!items.some(v=>out.includes(v.id))&&!/videos de vendas em destaque|conferi seu top|revisei seu top/.test(out)
 const ask=canAsk(p,t,f)
 const other=t.values.无同类视频===true
 const extension=ask&&!other&&family(t)==='梯子'&&msgs(p).some(r=>r.side==='in'&&
   /\bja vendo (?:a |as )?(?:escadas? )?extensivas?\b/.test(fold(r.body))&&!/\bnao\b|\?/.test(fold(r.body)))
 let question=ask?extension?'Pode mandar só os números de vendas da extensiva?':other?'Pode me enviar o link de um vídeo seu de outro produto?':'Tem vídeo de '+kind(t)+' ou dados de vendas desse tipo para compartilhar?':''
 const best=feedback&&items.slice().sort((a,b)=>b.likeCount-a.likeCount)[0]
 const fmt=v=>v.toLocaleString('pt-BR')
 const lines=feedback?items.map(v=>v.pt+' '+fmt(v.plays)+'/'+fmt(v.likeCount)+' '+v.url):[]
 const lead=feedback?'A pedido da supervisão, conferi seu top (views/curtidas):':''
 const note=best?'Destaque em curtidas: '+best.pt+'.':''
 const join=(...s)=>s.filter(Boolean).join(' ')
 // Explicit review of one visible commerce card. Preserve "incomplete" for
 // all ranking decisions, and do not use this to request evidence again.
 // A named follow-up may cite the two verified examples that are actually
 // visible. Do not infer a third rank or absence of ladder work from a partial list.
 if(verifiedPair!=null){
  if(exampleId!=null||spotlight!=null||!Array.isArray(verifiedPair)||verifiedPair.length!==2||
    f.complete||items.length!==2||!other||notice||p.workflow?.waiting||p.workflow?.reminded||
    t.routes.length||t.recommended||t.values.已核作品||t.values.已核最佳视频||t.values.已核战绩||
    p.works?.length||p.salesShots?.length||family(t)!=='梯子'||f.related.length||
    msgs(p).some(r=>r.side==='in'?/https?:|tiktok\.com/.test(r.body)||(!/^免费样品申请/.test(r.body)&&(r.pics?.length||r.image)):
       /outro produto|outro video|qualquer video|melhor video|mais curtidas|destaque|conf[ei]ri seu top/.test(fold(r.body))))return
  if(!items.every((v,i)=>v.id===verifiedPair[i]&&v.commerceRank===i+1&&!out.includes(v.id)&&
    v.pt&&/^[\p{L}’ -]{1,40}$/u.test(v.pt)&&[v.plays,v.likeCount].every(n=>Number.isSafeInteger(n)&&n>=0)))return
  const body=join('A pedido da supervisão, conferi dois vídeos seus no TikTok Shop (views/curtidas):',
   ...items.map(v=>v.pt+' '+fmt(v.plays)+'/'+fmt(v.likeCount)+' '+v.url),
   'Como é sua primeira vez com escadas, pode mandar um vídeo seu de outro produto que teve boa repercussão?')
  if(body.length>390)return
  return say('反馈两条已核作品并补本人作品',body,{track:t.id,official:true,officialChecked:false,urls:items.map(v=>v.url),verifiedPair})
 }
 if(spotlight!=null){
  const {id,note:comment}=spotlight,v=items.find(x=>x.id===id)
  if(exampleId!=null||f.complete||notice||p.workflow?.waiting||p.workflow?.reminded||!v||items.length!==1||
     v.commerceRank!==1||!productName(v.pt)||out.includes(id)||
     ![v.plays,v.likeCount].every(n=>Number.isSafeInteger(n)&&n>=0)||
     typeof comment!=='string'||!comment.trim()||comment.length>215||/[?？]|\b(?:link|print|mande|envie|confirme|garantimos|aprovamos|cupom|comissão|ranking|top)\b/iu.test(comment)||
     out.includes(fold(comment))||!mayRequest(p,comment)||ext.unsafeReply(comment))return
  const reply=join('A pedido da supervisão, conferi este vídeo seu no TikTok Shop:',v.pt+' ('+fmt(v.plays)+' visualizações e '+fmt(v.likeCount)+' curtidas)',v.url,comment)
  if(reply.length>390)return
  return say('反馈已核实单条电商视频',reply,{track:t.id,official:true,officialChecked:false,urls:[v.url],spotlight:{id,note:comment}})
 }
 // Only a named, reviewed follow-up may cite a profile work. Finding it on
 // the creator's page is not evidence that they submitted that particular URL.
 if(exampleId!=null){
  if(!feedback||notice||ask||t.routes?.length||t.recommended||t.values.无同类视频!==true||f.related.length||
     p.workflow?.waiting||p.workflow?.reminded||typeof exampleId!=='string'||!/^\d{16,22}$/.test(exampleId))return
  const prior=msgs(p).filter(r=>r.side==='in').map(r=>fold(r.body))
  if(!prior.some(x=>/meu perfil/.test(x)&&/olhada|olhar|conferir|dar uma olhada/.test(x))||
     prior.some(x=>/https?:|tiktok\.com/.test(x))||/(?:posso|podemos).{0,100}(?:referencia|citar|indicar).{0,65}\?/.test(out))return
  const works=(p.works||[]).filter(w=>w.author===p.n&&w.authorVerified===true&&w.verified===true&&
   w.canonical==='https://www.tiktok.com/@'+p.n+'/video/'+w.videoId&&Number.isSafeInteger(w.likes)&&w.likes>500)
  const w=works.find(x=>x.videoId===exampleId)
  if(!w||!(now-Date.parse(w.checkedAt)>=0&&now-Date.parse(w.checkedAt)<day)||items.some(v=>v.id===exampleId)||
     works.filter(x=>x.likes===w.likes).length!==1)return
  const amount=w.likesApprox&&w.likes>=1000?fmt(w.likes/1000)+' mil':fmt(w.likes)
  const intro='A pedido da supervisão, vi no Shop (views/likes):'
  const check='Posso citar o vídeo de '+amount+' curtidas como referência?'
  const peak=items.length>1&&best.likeCount>0&&items.filter(x=>x.likeCount===best.likeCount).length===1
  let reply=join(intro,...lines,peak?'O '+best.commerceRank+'º se destacou!':'',check)
  if(reply.length>390)reply=join(intro,...lines,check)
  if(reply.length>390)return
  return say('确认已核主页作品',reply,{track:t.id,official:true,officialChecked:true,urls:items.map(v=>v.url),exampleId})
 }
 let reply=join(lead,...lines,note,rateText,question)
 if(notice&&!feedback&&!question){
  reply='A pedido da supervisão, conferi seu perfil para '+label(t)+'. Taxa estimada de publicação no TikTok Shop: '+String(rate).replace('.',',')+'%. É uma estimativa da plataforma e seguimos com a análise. 😊'
 }
 if(reply.length>390&&feedback&&question){
  const compact=extension?question:other?'Pode mandar um link de outro vídeo seu?':'Tem vídeo ou vendas de '+kind(t)+'?'
  const head='A pedido da supervisão, vi seu top (views/curtidas):'
  const peak=best.likeCount>0&&items.filter(v=>v.likeCount===best.likeCount).length===1
  const compactNote=peak?'O '+best.commerceRank+'º se destacou!':''
  const attempt=join(head,...lines,compactNote,rateText,compact)
  if(attempt.length<=390){reply=attempt;question=compact}
 }
 if(reply.length>390)reply=join('Revisei seu top (views/curtidas):',...lines,note,rateText,question)
 if(reply.length>390&&feedback)reply=join('Top (views/curtidas):',...lines,'Destaque: '+best.pt+'.',notice?'Taxa estimada de publicação: '+String(rate).replace('.',',')+'%.':'',question)
 if(reply.length>390&&feedback)reply=join(lead,...lines,note)
 if(reply.length>390&&feedback)reply=join('Top (views/curtidas):',...lines,'Destaque: '+best.pt+'.')
 if(reply.length>390||!reply)return
 const step=question&&reply.endsWith(question)?(extension?'补同类成交数据':other?'索取本人作品':'询问同类经历'):feedback?'反馈官方电商数据':'提醒预计发布率'
 return say(step,reply,{track:t.id,official:true,officialChecked:f.complete,urls:feedback?items.map(v=>v.url):[],notice:!!rateText&&reply.includes('Taxa estimada'),finishFeedback:!!(feedback&&(notice&&!reply.includes('Taxa estimada')||question&&!reply.endsWith(question)))})
}
function plan(p,{now=Date.now(),status='',guideHistory=[],exampleId,spotlight,verifiedPair}={}){
 const pool=available(p)
 if(!pool.length)return
 const rows=msgs(p),outs=rows.filter(r=>r.side==='out').map(r=>r.body).concat(guideHistory)
 const t=target(p,pool),sent=fold(outs.join(' '))
 if(!t){
  if(pool.length>1&&!pool.some(t=>t.checks.型号适配)&&!/qual.{0,65}(?:primeiro|prefere|modelo|produto)|prefere.{0,45}\?/.test(sent))
   return say('核对商品','Qual dos produtos que você solicitou gostaria de mostrar primeiro?')
  return
 }
 const prev=outs.filter(Boolean).map(b=>normTarget(b)).filter(b=>{const x=E.findTarget(b,p.tracks.filter(y=>y.sku));return !x||x===t})
 const asked=re=>prev.some(s=>re.test(s))
 const c=t.checks,product=label(t),base=status||'Obrigada por avisar! A supervisão avalia os pedidos de amostra.'
 const next=(step,body,guide)=>say(step,base+' '+body,{track:t.id,guide})
 if(t.materialPending){
  if(prev.some(E.inoxQuestion))return
  return say('核对材质','A escada do seu pedido é de aço inox. Esse material serve para você?',{track:t.id})
 }
 const reference=G.pendingReference(p,t,rows)
 if(!c.型号适配&&!reference){
  if(asked(/(?:qual|confirma|voce usa|seu ipad|seu macbook|modelo|medida|a3404|geracao|escada|prefere).{0,95}\?/))return
  if(family(t)==='梯子')return next('核对商品','Você confirma que o modelo escolhido é '+product+'?')
  return next('核对型号',family(t)==='Mac'?'O modelo do seu MacBook Neo é o A3404 de 13″?':'Qual é o modelo do seu iPad? A capa serve no de 10ª geração e no A16.')
 }
 const askIdea=!c.具体拍法&&!(pool.length===1&&p.creative?.idea)&&!asked(/(?:como|qual cena|qual ideia|que ideia|que tal|onde|topa|gravar|filmar|mostrar|ideia|cena|roteiro).{0,90}\?/)
 if(!c['当款 Brief']){
  const slug=G.key(t.sku),url=G.urls.find(x=>x.endsWith('/'+slug+'/'))
  if(!url||outs.some(s=>G.hasBrief(s,t.sku)))return
  const body=reference?'Aqui vai a referência para '+product+' do seu pedido.':askIdea?'Como você imagina mostrar '+product+' no vídeo?':'Aqui vai uma referência para '+product+'.'
  const guide={url}
  if((base+' '+body+' '+G.note+' '+url).length>390)return
  return next('补当款Brief',body,guide)
 }
 if(askIdea)return next('交流拍法','Em que cena você gostaria de mostrar '+product+' no vídeo?')
 if(!c.实质双向交流&&!asked(/(?:parceria|interesse|topa).{0,55}\?/))return next('确认合作','Ainda tem interesse em fazer a parceria com '+product+'?')
 return official(p,t,now,exampleId,spotlight,verifiedPair)
}

function safe(text,p,action,valid,now=Date.now()){
 if(!action?.official||text!==action.reply||text.length>390||!/^[a-z0-9_.]{1,64}$/i.test(p.n))return false
 const t=target(p)
 if(t?.id!==action.track||!t)return false
 const canonical=official(p,t,now,action.exampleId,action.spotlight,action.verifiedPair)
 if(!canonical||canonical.reply!==text)return false
 let plain=text
 for(const url of canonical.urls)plain=plain.replace(url,'obra')
 return valid(plain)&&!ext.unsafeReply(plain)
}
function dispatch(x,guide,valid){
 if(!x||x.action!=='reply')return x
 const body=G.attach(x.reply,guide,valid)
 if(body&&G.safe(body,guide,valid)&&!ext.unsafeReply(body))return x
}
function trigger(m,applicationCard){
 const turn=m.slice(m.findLastIndex(r=>r.side==='out')+1)
 if(applicationCard&&turn.length===1)return 'applied'
 if(!turn.length||turn.some(r=>r.image||r.pics?.length||r.side!=='in'))return
 const s=fold(turn.map(r=>r.body).join(' ')).replace(/^(?:(?:ola|oi|bom dia|boa tarde|boa noite)[!,.\s]+)?/,'')
 if(/^(?:(?:eu )?(?:ja |acabei de )?(?:solicitei|pedi|fiz (?:a |o )?(?:solicitacao|pedido))(?: agora)?(?: (?:uma |a |da )?amostra(?: gratis| gratuita)?)?(?: agora| pelo meu mesmo)?[!., ]*)?(?:(?:ai )?(?:vc |voce )?(?:ve|ver|pode ver) se (?:chegou|apareceu)(?: ai)?(?: no sistema)?|(?:vc |voce )?aprovou|(?:meu |o )?(?:pedido|solicitacao|amostra) (?:esta|ta) em analise)[?!. ]*$/.test(s))return 'status'
 if(/^(?:eu )?(?:ja |acabei de )?(?:solicitei|pedi|fiz (?:a |o )?(?:solicitacao|pedido))(?: agora)?(?: (?:uma |a |da )?amostra(?: gratis| gratuita)?)?(?: agora)?[.! ]*$/.test(s))return 'applied'
}
// Only advance locally on a declarative turn with an actual new, SKU-scoped fact.
// Leave requests, exceptions, product switches and mixed topics to service/semantic routing.
function progressTurn(p,m){
 const t=target(p)
 if(!t)return
 const turn=m.slice(m.findLastIndex(r=>r.side==='out')+1)
 if(!turn.length||turn.some(r=>r.side!=='in'||r.image||r.pics?.length))return
 const s=fold(turn.map(r=>r.body).join(' '))
 if(/[?@<>]|https?:|(?:^| )(?:mas|nao|se |so |quanto|qual|como faco|pode me|quando|demora|porque|cade|onde|sera|que dia|prazo|duvida|ainda|aprov|cancel|problema|estoque|convite|errad|recebi|chegou|outro|outra|trocar|preco|valor|pix|cach[eê]|pago|cobr|reais|fixo|comiss|vendas|vend[ei]|link|pedido de ajuda|altura|telhado|degrau|perigo|endereco|depois|obrigad|aguard)/.test(s))return
 if(G.pendingReference(p,t,m))return 'partnership'
 if(t.materialPending&&t.proof?.materialPending?.[1]>=p.thread.rows.length-turn.length)return 'material'
 const fresh=k=>t.inferred?.includes(k)&&t.proof?.[k]?.[1]>=p.thread.rows.length-turn.length
 if(fresh('型号')&&t.checks.型号适配&&E.inoxQuestion(fold(p.thread.rows[t.proof.型号[0]]?.body||'')))return 'confirmed'
 if(fresh('型号')&&/^(?:(?:eu |ja )?(?:tenho|uso|prefiro|escolhi|pedi|solicitei|quero|meu|e |o |a )|(?:ipad|macbook|a3404|a16|\d[,.]\d))/.test(s)&&s.length<85)return 'confirmed'
 if(fresh('创意')&&t.checks.具体拍法&&/^(?:(?:eu |ja |sim[,!. ]+)*(?:solicitei|pedi|vou |quero |pretendo |pensei |adorei |gostei |posso mostrar|farei |otima ideia))/.test(s))return 'idea'
}
function mayRequest(p,pt){
 if(!p)return true
 const s=fold(pt)
 const ask=/(?:mand|envi|compartilh|pass|mostr).{0,48}(?:link|print|seu video|video seu|dados de venda|resultado)|(?:tem|teria|ja|possui).{0,36}(?:outro video|video de|vendeu|venda|divulgou|gravou).{0,55}\?|quant[oa]s? (?:pedidos|vendas)/.test(s)
 if(!ask||!p.tracks.some(t=>t.stage==='待审核')||/print da solicitacao|print do pedido/.test(s))return true
 const t=target(p)
 return !!t&&canAsk(p,t,facts(p,t))&&(!t.values.无同类视频||/outro produto|um video seu/.test(s))
}
function actionFor(t,p){
 if(t.applicationExpired)return '申请过期'
 if(t.deferred)return '优先履约'
 if(p.reviewHold||p.workflow?.conflict||t.values?.暂停或冲突)return '核实冲突'
 if(t.recommended)return '主管审批'
 if(!p.thread?.full)return '补齐会话'
 if(p.workflow?.waiting)return p.workflow.due?'到期复核':'等待回复'
 if(!t.checks?.当款待审核)return '核对申请'
 if(t.materialPending)return '核对材质'
 if(!t.checks.型号适配)return '核对型号'
 if(!t.checks.实质双向交流)return '确认合作'
 if(!t.checks['当款 Brief'])return '补当款Brief'
 if(!t.checks.具体拍法)return '交流拍法'
 if(!facts(p,t)?.complete)return '核对官方详情'
 return canAsk(p,t,facts(p,t))?(t.values.无同类视频?'索取本人作品':'询问同类经历'):'核查已有证据'
}
function choose(p,m,{applicationCard=false,fresh=false,guideHistory=[],now=Date.now()}={}){
 const type=trigger(m,applicationCard)||progressTurn(p,m)
 if(!type)return
 if(!available(p).length){
  if(type!=='applied'||p.samples?.length||p.workflow?.life||p.reviewHold||p.draftOnly||p.workflow?.conflict||
     !p.thread.full||p.creative?.stage==='暂停联系'||p.thread.draft||p.thread.failed)return
  const old=fold(msgs(p).map(x=>x.body).join(' '))
  if(!/escada|ipad|macbook|amostra|pedido|produto|modelo|print|solicitacao|parceria|nao quero|sem interesse/.test(old))
   return say('核对商品','Obrigada por avisar! Qual foi o produto que você pediu como amostra?')
  return
 }
 const status=type==='status'?fresh&&!!target(p)&&p.tracks.filter(t=>t.stage==='待审核').length===1?'Vi seu pedido em análise pela supervisão.':'Ainda não consigo confirmar a situação do pedido.':type==='idea'?'Gostei da ideia! 😊':type==='confirmed'?'Obrigada por confirmar!':type==='partnership'?'Que bom que topa a parceria! 😊':''
 const x=plan(p,{now,status,guideHistory})
 if(type==='material'&&!x)return {action:'skip',reason:'已问过当款不锈钢材质是否合适，等待确认'}
 if(x&&!x.official)return x
 if(x&&type!=='status')return x
 return {...say('接续申请',status||'Obrigada por avisar! A supervisão avalia os pedidos de amostra. 😊'),track:target(p)?.id}
}
// A non-sample conversation can still have a confirmed, unanswered business question.
// Never start a conversation solely because a sample or a creator profile exists.
function followText(p,body,t){
 const q=fold(body)
 // Greetings, quoted hooks, soft closures and already-answered topics are not unpaid questions.
 if(/proxim[ao] (?:vez|oportunidade)|surgir outro produto|quando tivermos novidades|se quiser testar outro video|[“"][^”"]*\?["”]|sem precisar subir|sem subir|pes no chao|sempre do chao|(?:nao precisa|nao precisa de) subir/.test(q))return
 const questions=q.split('?').slice(0,-1).map(s=>s.split(/[!.]/).at(-1).trim()).join(' ')
 if(!questions||/^(?:ola,? )?tudo bem,? e voce$/.test(questions))return
 const product=t?label(t):/\bescada/.test(questions)?'a escada':/ipad/.test(questions)&&!/macbook/.test(questions)?'a capa para iPad':/macbook|a3404/.test(questions)&&!/ipad/.test(questions)?'o kit para MacBook Neo':'a parceria'
 const devices=/ipad|macbook|a3404|notebook|ajustes/.test(questions)&&/modelo|ajustes|(?:voce |vc )?(?:tem|teria|usa) |geracao|a16|a3404/.test(questions)
 const idea=/cena|grav|mostrar|imagina|ideia|estilo|tarefa|situacao|conteudo|film|video|live/.test(questions)&&!/ja (?:fez|gravou)|link|venda|compartilhar/.test(questions)
 const model=/modelo|medida|tamanho|qual escada/.test(questions)
 if(devices){
  const incoming=fold(msgs(p).filter(x=>x.side==='in'&&!x.body?.includes('免费样品')).map(x=>x.body).join(' '))
  if(t?.checks.型号适配||/a3404|a16|10[ªa]? geracao|ipad pro|ipad air|ipad mini/.test(incoming))return
  return 'Oi! 😊 Passando só pra retomar nossa conversa sobre '+product+'. Quando puder, me avise sobre o modelo do aparelho pra eu conferir a compatibilidade.'
 }
 if(idea){
  if(t?.checks.具体拍法)return
  return 'Oi! 😊 Passando só pra retomar nossa conversa sobre '+product+'. Se ainda fizer sentido pra você, vou adorar saber o que achou da ideia. Fique à vontade pra criar do seu jeito!'
 }
 if(model&&t?.checks.型号适配)return
 return 'Oi! 😊 Passando só pra retomar nossa conversa sobre '+product+'. Quando puder, fique à vontade para responder à minha mensagem anterior.'
}
function waitingOnly(p,e,now){
 if(!p.workflow?.due||!p.workflow.waiting||!p.thread?.full||p.thread.draft||p.thread.failed||p.reviewHold||p.draftOnly||
    p.workflow.conflict||p.workflow.life||p.workflow.declined||p.workflow.reminded||p.workflow.eligible||p.creative?.stage==='暂停联系'||
    p.samples?.length||p.tracks?.some(t=>t.stage!=='待确认商品')||e?.status!=='sent'||p.n!==e.handle||!e.reply||!(now-Date.parse(e.at)>=48*hour))return
 const rows=msgs(p),i=rows.findLastIndex(x=>x.side==='in')
 if(i<0||i!==rows.length-2||rows.at(-1).body!==e.reply||rows.filter(x=>x.side==='out'&&x.body===e.reply).length!==1)return
 const q=fold(e.reply),flags=ext.situation(rows)
 if(flags.has(29)||flags.has(34)||ext.repeatedRisk(rows)||/nao (?:quero|me|tenho interesse)|sem interesse|desisti|cancelei|pare de|nao envie/.test(fold(rows[i].body)))return
 if(!q.includes('?')||!/parceria|modelo|ipad|macbook|escada|gravar|mostrar|ideia/.test(q)||
   /pedido|amostra|aprov|problema|cancel|estoque|prazo|pagamento|aguar|desist|seguranca|perigo|atras|endereco|convite|recebeu|link|venda|print|taxa|mandar|enviar|lembrar/.test(q))return
 const text=followText(p,e.reply)
 if(text)return say('等待48小时跟进',text,{follow:true})
}
function continuation(p,e,now=Date.now()){
 const t=target(p)
 if(!t)return waitingOnly(p,e,now)
 if(e?.handle!==p.n||e.status!=='sent'||!e.reply||!Number.isFinite(Date.parse(e.at))||Date.parse(e.at)>now)return
 const rows=msgs(p),last=rows.at(-1),body=last.body||''
 if(last.side!=='out'||body!==e.reply&& !body.endsWith('\n'+e.reply)||rows.filter(r=>r.side==='out'&&(r.body===body||r.body===e.reply)).length!==1)return
 const tail=rows.slice(rows.findLastIndex(r=>r.side==='in')+1)
 if(p.workflow.reminded||tail.length!==1&&!(e.advanceId===t.id&&e.finishFeedback&&tail.length===2&&tail[0].body===e.parentReply))return
 const named=E.findTarget(normTarget(body),p.tracks.filter(r=>r.sku))
 if(named!==undefined&&named!==t)return
 if(p.workflow.waiting&&p.workflow.due&&now-Date.parse(e.at)>=48*hour&&body.includes('?')&&!t.recommended){
  const q=fold(body),c=t.checks
  if(/prazo|aguard|problema|cancel|estoque|pagamento|desist|nao precisa|seguranca|perigo|atras|endereco|convite|recebeu/.test(q))return
  const proof=/(?:link|vendas|vendeu|outro video|video seu|resultado|divulgou|gravou|print)/.test(q)
  const fit=/(?:modelo|ipad|macbook|medida|versao|geracao|a3404|tamanho|prefere)/.test(q)
  const idea=/gravar|mostrar|film|cena|ideia|roteiro/.test(q)
  if(proof&&(t.routes.length||p.works?.length||p.salesShots?.length||t.official?.related||t.values.已核作品||t.values.已核战绩||rows.some(r=>r.side==='in'&&(r.pics?.length||/https?:/i.test(r.body)))))return
  if(!(proof||fit&&!c.型号适配||idea&&!c.具体拍法||/parceria|interesse/.test(q)&&!c.实质双向交流))return
  const text=followText(p,body,t)
  if(text)return say('等待48小时跟进',text,{track:t.id,follow:true})
 }
 if(e.advanceId===t.id&&!p.workflow.waiting&&!/[?]|me avisa|me mande/i.test(body)){
  const x=official(p,t,now)
  if(x)return {...x,follow:true}
 }
}
function queue(people,state,exclude,now=Date.now(),limit=3,allow=()=>true){
 const latest=new Map(),blocked=new Set(exclude),out=[]
 for(const e of Object.values(state)){
  if(!e?.handle)continue
  if(['pending','uncertain'].includes(e.status))blocked.add(e.handle)
  if(e.status==='sent'&&Date.parse(e.at)>(Date.parse(latest.get(e.handle)?.at)||0))latest.set(e.handle,e)
 }
 for(const p of people){
  const e=latest.get(p.n)
  if(!e||blocked.has(p.n)||!p.workflow?.due&&!e.advanceId)continue
  const action=continuation(p,e,now)
  if(action&&allow(p.n))out.push({name:p.n,preview:e.reply,prior:e,action})
 }
 return out.sort((a,b)=>Number(!!b.action.official)-Number(!!a.action.official)||Date.parse(a.prior.at)-Date.parse(b.prior.at)).slice(0,limit)
}
module.exports={progressTurn,mayRequest,actionFor,facts,target,update,plan,safe,dispatch,trigger,choose,continuation,queue,canAsk,available}
