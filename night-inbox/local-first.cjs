'use strict'
const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim()
const hold=reason=>({action:'manual',reason})
function route(m,{prior,step,guide,flow={},history=[],blocked=false,held=false,applied=false}={}){
 if(held)return hold('规则冲突或明确暂停，需复核')
 const j=m.findLastIndex(z=>z.side==='out'),turn=m.slice(j+1)
 if(!prior&&j>=0&&turn.every(x=>x.side==='in')&&turn.length){
  const bodies=turn.map(x=>fold(x.body))
  if(bodies.some(t=>/^https:\/\/(?:vt|vm|www)\.tiktok\.com\/\S+$/.test(t))&&turn.some(x=>x.image||x.pics?.length))return hold('作品及截图待核对，不询问已有证据')
  if(bodies.some(t=>/^#\S{20,}/.test(t))&&bodies.some(t=>/codigo do video/.test(t)))return hold('授权码与作品分开核对，禁止自动投放')
  if(bodies.some(t=>/oferta relampago de live/.test(t))&&bodies.some(t=>t.includes('/promotion/marketing-tools/')))return hold('促销邀请须人工确认，不操作')
 }
 if(blocked)return prior
 if(!prior&&j>=0&&turn.length>0&&turn.every(x=>x.side==='in'&&(x.image||x.pics?.length||/^https:\/\/(?:vt|vm|www)\.tiktok\.com\/\S+$/i.test(x.body||'')))&&turn.every(x=>!x.body?.trim()||/^https:\/\/(?:vt|vm|www)\.tiktok\.com\/\S+$/i.test(x.body)))return hold('仅作品或图片，先核实证据')
 if(j<0||turn.length!==1||turn[0].side!=='in'||turn[0].image||turn[0].pics?.length)return prior
 const t=fold(turn[0].body),prev=fold(m[j].body),sent=[...history,...m].filter(z=>z.side==='out').map(z=>fold(z.body)).join(' ')
 if(!t)return prior
 const draft=(reason,reply,zh)=>sent.includes(fold(reply))?hold('已发同一话术，核对新问题'):{action:'reply',reason,reply,zh}
 if(step&&/^(?:eu )?(?:ja )?(?:pedi|solicitei|fiz a solicitacao)(?: agora)?(?: (?:uma |a |da )?amostra(?: gratis)?)?[.! ]*$/.test(t)){
  if(step==='人工或等待')return hold('申请已登记，保留人工或等待状态')
  if(step==='补当款Brief'&&guide?.url&&guide.url===flow.url&&!flow.brief&&!sent.includes(fold(guide.url))){
   const pt=flow.family==='梯子'?'Uma ideia é mostrar o espaço que a escada ocupa recolhida. Fique à vontade pra adaptar a ideia ao seu estilo!':'Uma ideia é mostrar a capa no seu dia a dia.'
   if(!['梯子','iPad','Mac'].includes(flow.family))return hold('核对当款指南')
   return draft(step,'Obrigada pelo pedido! A supervisão analisa a amostra. '+pt,flow.family==='梯子'?'谢谢申请，主管审核。可自由发挥，比如展示收纳空间，附当款指南。':'谢谢申请，主管审核。可以展示日常使用场景，附当款指南。')
  }
  if(step==='交流拍法'&&flow.brief&&!flow.idea&&!guide){
   if(/(?:gravar|mostrar|ideia|filmar)[^?]{0,115}\?/.test(sent))return hold('已经询问拍法，不重复催问')
   return draft(step,'Obrigada pela solicitação! A supervisão avalia a amostra. Em que situação do seu dia a dia você gostaria de mostrar o produto?','谢谢申请！样品由主管审核。你想在哪个日常场景展示产品？')
  }
  if(['核对商品','核对型号','询问同类经历','索取同类作品','索取本人作品'].includes(step))return hold('申请后先核对已有资料 · '+step)
 }
 if(prior)return prior
 if(/^https:\/\/(?:vt|vm|www)\.tiktok\.com\/\S+$/i.test(t))return hold('先核对本人视频与数据，不重复索取')
 if(/^(?:obrigad[oa][.! ]*|(?:ta |tudo )?bom[,!. ]*|ok[,!. ]*)?(?:estou |fico )?(?:aguardando|aguardo)[.! ]*$/.test(t)&&!prev.includes('?')&&/analise|supervis|avali/.test(prev))return {action:'skip',reason:'已说明审核，达人仅表示等待'}
 if(!prev.includes('?')&&/novidade|proxima oportunidade|nao precisa solicitar de novo/.test(prev)&&/^(?:[\p{Extended_Pictographic}\uFE0F\s]+|tenho apenas smartphone,? infelizmente|tudo bem\s*,?\s*aguardo pra vendermos muito[. !\p{Extended_Pictographic}\uFE0F]*)$/u.test(t))return {action:'skip',reason:'已说明下一步，无新诉求'}
 if(!applied&&!guide&&/^(?:ta bom muito obgda|obrigad[oa]|ok|tudo bem ,? ?aguardo pra vendermos muito|tenho apenas smartphone,? infelizmente)[.!\s\p{Extended_Pictographic}\uFE0F]*$/u.test(t)&&!prev.includes('?')&&/novidade|oportunidade|nao precisa solicitar de novo/.test(prev))return {action:'skip',reason:'已约后续或确认申请，仅收尾'}
 if(!guide&&!applied&&/macbook|ipad/.test(sent)){
  if(/^(?:ola tudo bem\? gostaria muito de fazer a parceria. mas |infelizmente )?(?:eu )?nao tenho (?:um )?macbook[.! ]*$/.test(t)&&!/ipad/.test([...history,...m].map(z=>fold(z.body)).join(' ')))
   return draft('无Mac转问iPad','Temos também uma capa rosa com brilho para iPad. Você usa um iPad de 10ª geração de 10,9″ ou um iPad A16 de 11″?','也有粉色闪粉壳。你有第十代10.9英寸或A16 11英寸iPad吗？')
  const known=fold([...history,...m].filter(z=>z.side==='in').map(z=>z.body).join(' '))
  if(/^(?:eu )?so tenho (?:um )?iphone[.! ]*$/.test(t)&&/macbook neo|a3404/.test(prev)&&/nao tenho (?:um )?ipad/.test(known)&&!/(?:tenho|comprei|consigo) (?:um )?(?:macbook|ipad)/.test(known.replace(/nao tenho (?:um )?(?:ipad|macbook)/g,'')))
   return draft('两类设备均不匹配','Obrigada por me avisar! 😊 A capa de iPad e o kit para MacBook Neo não servem no iPhone. Vamos manter contato para uma próxima oportunidade com um produto compatível.','谢谢你告诉我！iPad 壳和 MacBook Neo 套装都不适用于 iPhone。以后有适合的产品，我们再联系。')
  if(!/novidade|oportunidade/.test(prev)&&/^(?:tenho apenas smartphone,? infelizmente|tbm n tenho ipad\. so um not normal e um iphone|infelizmente nao tenho)[.! ():\-]*$/.test(t)&&/ipad/.test(prev)&&/macbook|neo/.test(sent)&&/nao tenho (?:um )?macbook|apenas smartphone/.test(known)&&!/a3404|a16|10ª|tenho (?:um )?ipad|tenho (?:um )?macbook/.test(known.replace(/nao tenho (?:um )?(?:ipad|macbook)/g,'')))
   return draft('两类设备均不匹配','Obrigada por confirmar! Vamos manter o contato para quando surgir uma novidade compatível com seus aparelhos 😊','谢谢确认，等有适配设备的新品再联系。')
 }
 if(applied&&!guide&&/^(?:eu )?nao tenho (?:essa|essa mesma|a) escada[.! ]*$/.test(t)&&/escada/.test(prev)&&/link|video/.test(prev)&&/pedido|solicitacao/.test(prev))return draft('已申请，澄清无需自备实物','Não precisa ter essa escada agora! A referência era só se você já tivesse algum vídeo. A supervisão avalia o pedido e não precisa gravar nada antes de receber o produto.','现在不需要有这款梯子，之前只是询问是否有现成作品。申请由主管审核，收到产品前不用拍摄。')
 if(guide||applied)return null
 if(/^(?:(?:boa noite|bom dia|ola|oi|boa tarde)[!, ]+)?(?:quanto recebo (?:pela|para) divulgacao|qual (?:e )?a comissao|qual a porcentagem da comissao)\??$/.test(t)&&/convite|parceria|divulgar/.test(prev||sent)&&!/pagamento fixo|cache fixo|valor fixo/.test(sent))
 return draft('邀请佣金','A comissão aparece no convite. Com um bom volume de vendas, podemos conversar sobre uma comissão maior e uma parceria de longo prazo.','佣金在商品邀请里可见。销量起来后可以讨论提高佣金和长期合作。')
 return null
}
function usage(list=[],calls=list.length){
 if(!calls&&!list.length)return {calls:0,input:0,cached:0,output:0,total:0}
 if(calls!==list.length||list.some(u=>!u||!Number.isInteger(u.input_tokens)||!Number.isInteger(u.output_tokens)))return {calls,total:null}
 const sum=k=>list.reduce((s,x)=>s+(x[k]||0),0)
 const input=sum('input_tokens'),output=sum('output_tokens')
 return {calls,input,cached:sum('cached_input_tokens'),output,total:input+output}
}
function noticeClosure(m,samples){
 const last=m.at(-1),prev=m.at(-2)
 if(last?.side!=='in'||prev?.side!=='out'||last.image||last.pics?.length||!samples.some(s=>s.stage==='待发货'))return
 if(!fold(prev.body).includes('a equipe confirmou a aprovacao da sua amostra'))return
 if(/^(?:que maravilha[,! ]+)?(?:ja )?(?:estou|to) (?:super |muito )?ansios[oa] (?:pra|para) (?:ela )?chegar(?: e comecar a divulgar)?[.! ]*$/.test(fold(last.body)))
  return {action:'skip',reason:'已通知当款获批，达人仅表示期待到货'}
}
function resolveTurn(m,{n,works=[],shots=[],sources=[],samples=[],full,at,blocked=false}){
 if(!full||blocked||!n||!m.length)return
 const last=m.at(-1),prev=m.at(-2)
 if(last.side!=='in'||prev?.side!=='out')return
 const t=fold(last.body),prior=fold(prev.body)
 const local=(reason,reply)=>({action:'reply',reason,reply})
 if(last.image||last.pics?.length){
  if(!last.image||last.pics?.length!==1||sources.length!==1||!sources[0]?.startsWith('/chat-media/')||last.body&&last.body!==last.time)return
  if(!/(?:print|captura).{0,40}vendas/.test(prior))return
  const entries=shots.filter(s=>s.source===sources[0])
  if(entries.length!==1||entries[0].rows?.length!==1||/约|估算/.test(entries[0].rows[0][0]))return
  const count=entries[0].rows[0][1]
  if(Number.isSafeInteger(count)&&count>1&&count<100000)return local('已核对当条战绩截图，不再次索证','Obrigada pelo print! Vi o registro de '+count+' itens vendidos. Já anotei esse resultado para a análise da parceria. 😊')
  return
 }
 if(/^https:\/\/(?:vt|vm|www)\.tiktok\.com\/\S+$/i.test(last.body)&&/video|link/.test(prior)){
  const w=works.find(x=>x.verified===true&&x.author===n&&x.videoId&&x.canonical==='https://www.tiktok.com/@'+n+'/video/'+x.videoId&&[x.original,x.canonical].includes(last.body))
  if(!w?.product||!Number.isSafeInteger(w.likes)||w.likes<0||!Number.isSafeInteger(w.comments)||w.comments<0)return
  return local('已核本人投稿，回告互动数据，不重复索取','Conferi o vídeo que você mandou! Vi '+w.likes+(w.likes===1?' curtida':' curtidas')+' e '+w.comments+(w.comments===1?' comentário':' comentários')+'. Obrigada por compartilhar esse exemplo do seu trabalho! 😊')
 }
 const age=Date.now()-at
 if(samples.length===1&&samples[0].n===n&&samples[0].stage==='待审核'&&age>=0&&age<900000&&/amostra|pedido/.test(prior)&&/^(?:vc|voce) aprovou[?!. ]*$/.test(t))
  return local('已核当款仍待审核，不重复申请','Seu pedido de amostra ainda está em análise pela supervisão. Não precisa fazer outro pedido. 😊')
 if(/^(?:eu )?(?:pode|posso) fazer live (?:tambem )?do produto[?!. ]*$/.test(t)&&/amostra|pedido|produto|video/.test(prior))
  return local('说明直播与样品任务的区别','A ideia da live é ótima! Confira o formato exigido na campanha do TikTok Shop. Se ela pedir um vídeo, a live pode complementar o conteúdo, sem substituir o vídeo. 😊')
}
function platformPromo(m){
 const a=m.at(-1),b=m.at(-2)
 if(a?.side!=='in'||b?.side!=='out'||a.image||a.pics?.length)return
 if(fold(a.body)==='para configurar a oferta relampago de live para criadores, abra o link. voce tambem pode acessar a pagina promocoes na central do vendedor.'&&m.slice(-4,-1).some(x=>x.side==='out'&&fold(x.body).includes('respeito sua decisao')))
  return {action:'skip',reason:'仅平台促销操作说明，不操作'}
}
module.exports={route,usage,noticeClosure,resolveTurn,platformPromo}
