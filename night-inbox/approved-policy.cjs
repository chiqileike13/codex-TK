'use strict'
const clean=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').replace(/\s+/g,' ').trim().toLowerCase()
const creative=t=>/grav|video|mostr|roteiro|ideia|film|cena|live/.test(t)&&/\?/.test(t)
function remind(p,now=Date.now()){
 const rows=(p.thread?.rows||[]).filter(x=>x.side!=='system')
 const last=rows.at(-1)
 if(last?.side!=='out'||!creative(clean(last.body))||p.sentSample||p.reviewReason||p.draftReview||p.creative?.override||['A','B','H','D'].includes(p.advice?.decision))return
 const at=p.logs.filter(x=>x.t==='已回读'&&clean(x.body).length>=15&&clean(last.body).endsWith(clean(x.body))).map(x=>Date.parse(x.at)).filter(Number.isFinite).sort((a,b)=>b-a)[0]
 const since=rows.slice(rows.findLastIndex(x=>x.side==='in')+1)
 if(since.filter(x=>creative(clean(x.body))).length>1||/passando (so )?pra|retomando|so pra lembrar/.test(clean(last.body)))return '已跟进，不再催'
 if(p.thread?.at&&p.logs.some(x=>x.t==='已回读'&&Date.parse(x.at)>Date.parse(p.thread.at)+60000&&!clean(last.body).endsWith(clean(x.body))))return '待刷新会话'
 if(since.filter(x=>x.side==='out').length>=5)return '已跟进，不再催'
 if(!at)return '待核发送时间'
 return now-at>=48*3600000?'可补问一次':'未满48小时'
}
function review(p){
 const f=p.creative
 if(!f)return
 const external=p.tags.includes('站外出单')
 if(external){p.priorityEvidence='站外有效成交，优先复核';p.tags.push('优先复核')}
 if(f.family==='梯子'&&p.ladder&&!p.ladder.qualifies&&!p.ladder.missing){
 const strong=p.works?.find(w=>w.category==='梯子'&&w.verified===true&&w.author===p.n&&w.url&&Number.isFinite(w.likes)&&w.likes>50)
 const links=p.works?.filter(w=>w.category==='梯子'&&w.author===p.n&&w.url)||[]
 if(!strong&&!f.override&&p.ladder.verified&&links.some(w=>w.url===p.ladder.link)&&links.every(w=>w.verified===true&&Number.isFinite(w.views)&&w.views>=0&&Number.isFinite(w.likes)&&w.likes>=0&&w.likes<=50)&&!p.sentSample&&!['A','H','D'].includes(p.advice?.decision)){
 const reason='本人梯子作品未超过50赞，婉拒本次免费寄样，保留新品合作'
 p.advice={...p.advice,decision:'B',reason};p.next=f.stage=reason;p.tags.push('梯子婉拒');delete f.draft
 }
 if(strong&&!f.override){p.reviewReason='本人已核梯子作品超过50赞，人工评估';p.tags.push('梯子作品超50赞')}
 }
 if(!f.modelConfirmed&&['Mac','iPad'].includes(f.family)&&!f.override&&f.idea&&f.brief&&(require('./ladder-review.cjs').number(p.fans)>=50000||require('./ladder-review.cjs').number(p.avg)>=1000)){
 const text=clean(p.thread.rows.filter(x=>x.side==='in').map(x=>x.body).join(' '))
 if(/emprestad|emprestar|sem instalar|sem encaixar|aparelho de|ipad (do|da)|macbook (do|da)/.test(text))p.reviewReason='设备例外：人工核实借机或不安装的真实展示方案'
 }
 f.reminder=remind(p)
 if(f.reminder){
 f.draft=null
 if(f.reminder==='可补问一次'){
 p.tags.push('48小时补问');p.next='已满48小时，仅补问一次，发前复核会话'
 f.draft={pt:'Oi! 😊 Passando só pra saber se a ideia do vídeo combina com seu estilo. Se você pensou em algo diferente, vou adorar ouvir! 💛',zh:'嗨！想问问上次的视频点子适不适合你的风格。如果你有别的想法，我也很想听听！'}
 const option={
 iPad:['Qual iPad você vai usar, o de 10ª geração ou o A16? Que tal mostrar a capa virando suporte na sua rotina?','你准备用第10代 iPad 还是 A16？可以拍日常使用时保护壳变成支架。'],
 Mac:['Seu MacBook é o Neo de 13″ (A3404)? Que tal um antes e depois da instalação na sua mesa?','你用的是13英寸 MacBook Neo A3404 吗？可以在桌面拍安装前后对比。'],
 梯子:['A escada que você quer mostrar é a de '+(p.samples.find(s=>s.stage==='待审核')?.sku?.split('-')[1]||'').replace('.',',')+' m? Onde você gravaria ela fechada e depois aberta?','你要展示的是申请的这款梯子吗？会在哪里拍收起与展开的对比？']
 }[f.family]
 if(!f.modelConfirmed&&option)f.draft={pt:'Oi! 😊 Passando só pra conferir: '+option[0],zh:'嗨，想再确认一下。'+option[1]}
 if(!f.family||!f.url&&p.samples.filter(s=>s.stage==='待审核').length>1)f.draft={pt:'Oi! 😊 Passando só pra saber qual dos produtos você quer mostrar primeiro e como imagina a primeira cena. 💛',zh:'嗨！想了解你想先展示哪款产品，开头准备怎么拍？'}
 else if(!f.brief&&f.url){const g=require('./creator-guide.cjs');f.draft.pt+=' '+g.note+' '+f.url;f.draft.zh+=' '+g.noteZh+' '+f.url}
 }
 }
}
module.exports={review,remind}
