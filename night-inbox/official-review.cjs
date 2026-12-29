'use strict'
const policy=require('./official-policy.cjs'),guide=require('./creator-guide.cjs')
const fmt=x=>Number.isFinite(x)?x.toLocaleString('pt-BR'):'—'
function describe(sku){
 let [a,b]=String(sku).split('-')
 return a==='BXG'||a==='TG'?['a escada de '+(a==='BXG'?'inox':'aço carbono')+' de '+b.replace('.',',')+' m',b+'米'+(a==='BXG'?'不锈钢':'碳钢')+'梯']:a==='MAC'?['o kit para MacBook Neo de 13″ (A3404)','MacBook Neo 13 英寸 A3404 套装']:['a capa para iPad de 10ª geração ou A16','iPad 第10代或 A16 保护壳']
}
function report(items){
 if(!items.length)return null
 const best=items.filter(x=>Number.isFinite(x.likeCount)).sort((a,b)=>b.likeCount-a.likeCount)[0]
 let pt='Na revisão que minha supervisão pediu, conferi os dados dos seus vídeos de vendas em destaque no TikTok Shop:',zh='按主管要求复核时，我查看了您在 TikTok Shop 后台的热门电商视频数据。'
 for(const v of items){
 pt+='\n'+v.commerceRank+'. '+(v.pt||'Vídeo')+' · '+fmt(v.plays)+' visualizações · '+fmt(v.likeCount)+' curtidas\n'+v.url
 zh+='\n'+v.commerceRank+'. '+(v.zh||'品种待核')+' · 播放 '+fmt(v.plays)+' · 点赞 '+fmt(v.likeCount)+'\n'+v.url
 }
 if(best?.pt&&best.likeCount>=100){
 pt+='\nO vídeo de '+best.pt+' me chamou a atenção pelas '+fmt(best.likeCount)+' curtidas.'
 zh+='\n'+best.zh+'这条视频的 '+fmt(best.likeCount)+' 个赞让我印象很深。'
 }
 if(best?.pt&&best.likeCount<100){pt+='\nEntre esses vídeos, o de '+best.pt+' teve mais curtidas. Seria interessante testar aberturas diferentes em uma série curta.';zh+='\n这些作品中，'+best.zh+'这条获赞最多。可以尝试用不同开场做成系列短视频。'}
 return {pt,zh}
}
function plan(p,t,ts,items){
 const rows=p.thread?.rows||[],ins=rows.filter(x=>x.side==='in'),outs=rows.filter(x=>x.side==='out')
 const out=policy.norm(outs.map(x=>x.body).join('\n')),incoming=policy.norm(ins.map(x=>x.body).join('\n')),last=rows.filter(x=>x.body?.trim()).at(-1)
 const finish=(status,why,pt='',zh='')=>({status,why,pt,zh})
 const manual=why=>finish('人工核查',why)
 const wait=why=>finish('已问待回',why)
 const draft=(why,pt,zh)=>finish('待审草稿',why,pt,zh)
 const checks=t.checks,sku=t.sku
 if(!sku||!t.pid||!guide.key(sku))return manual('核对当款商品和 Brief')

 if(!rows.length)return manual('缺少会话，不能判断是否已问')
 if(t.values.暂停或冲突||t.values.意愿===false||p.creative?.stage==='暂停联系'||p.creative?.stage==='图片待核'||/sem interesse|nao quero|desisti|cancelei/.test(policy.norm(ins.at(-1)?.body)))return manual('暂停、拒绝或图片待核')
 if(!checks['无冲突或暂停'])return manual('规则冲突或明确暂停，需复核')
 if(ts.length>1&&!ts.some(x=>x.checks.型号适配))return manual('多款未明确归属，合并核对后只联系一次')
 if(ts.length>1&&!checks.型号适配)return finish('暂不追问','优先跟进已明确的款式，不跨款沿用')
 const [name,cn]=describe(sku),ladder=/^(BXG|TG)-/.test(sku)
 const url=guide.urls.find(x=>x.endsWith('/'+guide.key(sku)+'/'))
 const prior=policy.norm(outs.at(-1)?.body),pending=last?.side==='out'&&prior.includes('?')
 if(!checks.型号适配||!checks.实质双向交流){
 if(pending||/qual.{0,35}(modelo|tamanho|escada)|qual (dessas|das)|seu (ipad|macbook)|a3404.{0,65}\?|prefere.{0,60}\?/.test(out))return wait('已询问型号或合作方向，不重复联系')
 if(ins.some(r=>/https?:/.test(r.body)||r.pics?.length))return manual('已收到链接或图片，先核实已有资料')
 if(!p.thread?.full&&!ins.length)return manual('记录不完整，先核前文')
 if(!checks.型号适配){
 if(ladder&&/\d[,.]\d\s*m|inox|carbono/.test(incoming))return manual('已有规格线索，先核对当款')
 if(!ladder&&/a\d{4}|ipad|macbook/.test(incoming))return manual('已有设备描述，先核实型号')
 if(!ladder)return draft('确认设备',sku.startsWith('MAC')?'Oi! Para confirmar se o kit serve, qual é o código do seu MacBook? Ele aparece na parte de baixo e começa com A. Não precisa enviar o número de série.':'Oi! Qual é o modelo do seu iPad em Ajustes > Geral > Sobre? Só o nome do modelo já ajuda 😊',sku.startsWith('MAC')?'您好，为核对套装适配，请告诉我机身底部以 A 开头的型号，无需序列号。':'您好，能告诉我 iPad 设置、通用、关于本机中的型号名称吗？')
 return draft('确认当款和合作方向','Oi! Vi seu pedido de amostra. Você gostaria de mostrar '+name+' em um vídeo? 😊','您好，看到您的样品申请了。您想拍视频展示'+cn+'吗？')
 }
 if(checks.具体拍法||t.values.意愿||p.creative?.idea)return manual('已有意愿或创意线索，先核双向交流证据')
 return draft('确认合作意愿','Oi! Vi seu pedido para '+name+'. Você pretende apresentar o produto em vídeo ou numa live?','您好，看到您申请了'+cn+'。您更想通过视频还是直播展示？')
 }
 if(!checks['当款 Brief']){
 if(!url||out.includes(guide.key(sku)))return manual('核对 Brief 链接或发送记录')
 const has=checks.具体拍法||p.creative?.idea||/ideias|roteiro/.test(incoming)
 const idea=ladder?['Uma ideia é mostrar o espaço que ela ocupa fechada e como fica fácil guardar.','可以展示收起后占用的空间和收纳方式。']:['Uma ideia é mostrar o encaixe e como fica no seu dia a dia.','可以展示安装贴合度和日常使用。']
 return draft('补当款 Brief','Separei o guia para '+name+': '+url+' '+(has?'Adorei saber que você já tem ideias. Quero muito ver seu toque pessoal!':idea[0]+' Como você imaginou a cena?'),'这是'+cn+'的拍摄指南 '+url+' '+(has?'很高兴您已有想法，期待您的个人风格！':idea[1]+'您打算怎么呈现？'))
 }
 if(!checks.具体拍法){
 if(pending||/como.{0,50}(gravar|imagina|mostra)|qual.{0,24}(ideia|cena)/.test(out))return wait('已询问拍法，等回复')
 if(p.creative?.idea||/ideias|roteiro/.test(incoming))return manual('已有创意线索，勿重复索取脚本')
 return draft('交流具体场景','Pensando em '+name+', qual cena do seu dia a dia você gostaria de mostrar primeiro?','拍'+cn+'时，您最想先展示哪个日常场景？')
 }
 const evidence=t.official.related||p.works?.length||/tiktok\.com\//.test(incoming)
 const asked=/manda.{0,45}link|envi.{0,45}link|melhor video|quantos pedidos|quantas vendas/.test(out)
 if(items.some(v=>out.includes(v.id))||out.includes('videos de vendas em destaque'))return wait('已反馈视频，不重复发')
 if(!items.length||items.some(v=>!v.pt||!Number.isFinite(v.plays)||!Number.isFinite(v.likeCount)))return manual('电商视频品种或数据待核，已有链接不再索取')
 const msg=report(items)
 if(t.recommended){
 const best=items.slice().sort((a,b)=>b.likeCount-a.likeCount)[0]
 return finish('建议通过','能力达标，反馈数据，不索证、不承诺审批',msg.pt+'\nGostei de ver a resposta do público a esse conteúdo! Para '+name+', também seria legal mostrar em outro vídeo como guardar depois do uso. A análise da amostra fica com a supervisão. 😊',msg.zh+'\n很高兴看到观众对这类内容的反馈！关于'+cn+'，也可以另拍一条用后收纳的视频。样品仍由主管审核。')
 }
 if(evidence||asked||pending)return manual('已提供、已询问或榜中有同类，先核查，不追链接')
 if(t.values.无同类视频&&t.values.已核最佳视频)return manual('本人作品已核，不重复问')
 if(t.values.无同类视频)return draft('仅一次询问本人作品',msg.pt+'\nComo você ainda não tem um vídeo desse tipo, pode me mandar o link de um vídeo seu?',msg.zh+'\n既然还没有同类视频，可以发一下您本人的任意一条视频链接吗？')
 return draft('先反馈数据，再询问同类作品',msg.pt+'\nVocê tem outro vídeo seu mostrando '+(ladder?'escadas':sku.startsWith('MAC')?'capas de MacBook':'capas de iPad')+'? Se tiver, pode me mandar o link?',msg.zh+'\n您还有展示'+(ladder?'梯子':cn)+'的同类视频吗？如有，能发一下链接吗？')
}
function stamp(p){return require('crypto').createHash('sha256').update(JSON.stringify([p.n,p.thread?.rows,p.tracks.map(t=>[t.id,t.at,t.stage]),p.creatorDetail?.at])).digest('hex')}
function attach(p,notes){
 const ts=p.tracks.filter(t=>t.stage==='待审核'),items=policy.videos(p.creatorDetail,p.n)
 p.creatorDetail.intro=''
 for(const v of items){let row=p.creatorDetail.videos.find(x=>x.id===v.id);row.productType=v.zh||'待核'}
 if(!ts.length)return
 for(const t of ts)t.review=plan(p,t,ts,items)
 if(items.length&&items.every(v=>v.pt&&Number.isFinite(v.likeCount)&&Number.isFinite(v.plays))){
 const t=ts.find(t=>Object.values(t.checks).slice(0,5).every(Boolean)&&!t.review.pt&&t.review.status==='人工核查')
 const history=(p.thread?.rows||[]).filter(x=>x.side==='out').map(x=>x.body).join(' ')
 if(t&&!items.some(v=>history.includes(v.id))&&!/暂停|拒绝|图片/.test(t.review.why)&&!history.includes('vídeos de vendas em destaque')){
 const msg=report(items)
 t.review={status:'人工核查',why:'仅反馈后台数据；已有链接或已问，待人工核对，不再索证',pt:msg.pt+'\\nObrigada por compartilhar seu trabalho comigo!'.replace('\\n','\n'),zh:msg.zh+'\n谢谢您与我分享自己的作品！'}
 }}
 const note=notes?.[p.n]
 if(note&&stamp(p)===note.stamp){
 const t=ts.find(x=>x.sku===note.sku)
 if(t){const {why,pt,zh}=note
 if(pt)t.review={status:!t.checks['无冲突或暂停']||!t.checks.型号适配?'人工核查':'待审草稿',why,pt,zh}
 else t.review={status:'已问待回',why}
 }}
 let best=ts.find(t=>t.recommended)||ts.find(t=>t.review.pt)||ts.find(t=>t.review.status==='人工核查')||ts[0]
 if(ts.filter(t=>t.review.pt).length>1)for(const t of ts)if(t.review.pt&&!t.recommended)t.review={status:'人工核查',why:'多款草稿需合并，禁止逐款发送'}
 best=ts.find(t=>t.recommended)||ts.find(t=>t.review.pt)||best
 const prior=(p.thread?.rows||[]).filter(r=>r.side==='out').some(r=>/taxa.{0,45}(publica|postag).{0,60}%|%.{0,55}taxa.{0,40}(publica|postag)/i.test(r.body||''))
 if(best.official.risk){
 const rate=best.official.rate,pt='No painel do TikTok Shop, sua taxa estimada de publicação aparece em '+String(rate).replace('.',',')+'%, abaixo de 30%. É uma estimativa da plataforma e vamos continuar avaliando sua proposta normalmente.',zh='TikTok Shop 后台显示您的预计发布率为 '+rate+'%，低于 30%。这是平台估算值，我们会继续正常评估您的合作方案。'
 const ready=Object.values(best.checks).every(Boolean)
 best.rateNotice=prior?'已告知，不重复':!ready?'流程齐备后告知':!p.thread?.full?'先核对历史告知记录':'待告知一次'
 if(!prior&&ready&&p.thread?.full&&!/暂停|拒绝|图片/.test(best.review.why)){
 const a=best.review
 a.pt=pt+(a.pt?'\n\n'+a.pt:'')
 a.zh=zh+(a.zh?'\n\n'+a.zh:'')
 a.why='低发布率提醒 · '+a.why
 if(a.status==='已问待回')a.status='待审草稿'
 best.rateNotice='已入草稿 · 未发送'
 }
 }
 p.officialReview={status:best.review.status,sku:best.sku,why:best.review.why}
 if(p.creative)delete p.creative.draft
 p.creatorDetail.intro=best.review.pt?.includes('TikTok Shop:')?best.review.pt:'按商品进度查看核稿；先完成商品确认、Brief 和拍法交流。'
}
module.exports={attach,plan,report,stamp}
