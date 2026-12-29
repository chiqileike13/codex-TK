'use strict'
function number(value){
 const s=String(value??'').trim().replace(/\s/g,'')
 if(!s||!/^(\d+([.,]\d+)?)(万|mil|k)?$/i.test(s))return null
 const scale=/万$/.test(s)?10000:/mil$|k$/i.test(s)?1000:1
 const v=parseFloat(scale===1?s.replace(/[.,](?=\d{3}$)/,''):s.replace(',','.'))
 return Math.round(v*scale)
}
function evaluate(p,mine,products){
 const f=p.creative,followers=number(p.fans),views=number(p.avg)
 const qualifies=followers>=100000||views>=2000
 const missing=!qualifies&&(followers===null||views===null)
 const rows=p.thread?.rows||[]
 const card=rows.filter(x=>x.side==='in'&&/^免费样品申请/.test(x.body)&&/Escada/i.test(x.body)).map(x=>x.body).join(' ').replace(/,/g,'.')
 const matching=products.filter(s=>s.sku&&(mine.replace(/,/g,'.').includes(s.sku.split('-')[1])||card.includes(s.sku.split('-')[1]+' m')&&(s.sku.startsWith('BXG')?/inox/i:/carbono/i).test(card)))
 const selected=matching.length&&new Set(matching.map(x=>x.sku.split('-').slice(0,2).join('-'))).size===1?matching[0]:null
 const priorNo=/nunca (?:vendi|divulguei|gravei|trabalhei|fiz videos?)[^\n]{0,60}escada|primeira vez [^\n]{0,35}escada/.test(mine)
 const plan=/(?:vou|posso|pretendo|quero|farei|faria|mostraria|gravaria|gravar|mostrar|filmar|fazer|mostrando|gravando|filmando|demonstrar)[^\n]{0,110}(?:quintal|garagem|obra\b|casa|sot[aã]o|oficina|recolhida|aberta|fechada|estendida|guardar|transport|desdobrar|espaco|compacta)/i
 const slug=selected&&require('./creator-guide.cjs').key(selected.sku)
 if(selected)f.modelConfirmed=true
 const start=slug?rows.findIndex(x=>x.side==='out'&&x.body?.includes('/'+slug+'/')):-1
 const discussed=start>=0&&rows.slice(start+1).some(x=>x.side==='in'&&(/(?:soton|sótão|casa|quintal|obra).{0,65}(?:farei o v[ií]deo|vou gravar)/i.test(x.body)||plan.test((x.body||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()))&&!/\b(não|nao|nunca)\b/i.test(x.body))
 const done=!!selected&&f.brief&&discussed
 const link=f.link
 const proof=(p.works||[]).find(w=>w.verified===true&&w.category==='梯子'&&w.author===p.n&&w.url===link&&w.url&&Number.isFinite(w.likes)&&Number.isFinite(w.views))
 p.ladder={qualifies,missing,done,followers,views,link,verified:!!proof}
 if(f.override||['B','D','H'].includes(p.advice?.decision)||['B','D','H'].includes(p.approval?.decision))return
 const blocked=/暂停|图片待核|补聊天/.test(f.stage)
 let label=blocked?f.stage:!selected?'核对梯型':!f.brief?'补当款 Brief':!discussed?'补视频交流':missing?'核实账号数据':link?'核实梯子作品':'索取梯子作品'
 let decision='C'
 if(!blocked&&done&&qualifies){
 decision='A';label=(followers>=100000?'粉丝达标':'均播达标')+'，已确认当款并交流实景拍法，待人工审批'
 }else if(!blocked&&!missing&&!qualifies&&priorNo&&!link){
 decision='B';label='未达梯子门槛，明确没有梯子推广经验，不建议免费寄样'
 }else if(!blocked&&!qualifies&&link){
 p.reviewReason=proof?'已核实作品数据，人工评估梯子合作':'先核实本人梯子视频和数据'
 if(done)label=p.reviewReason
 }
 if(p.advice?.decision==='A'&&decision==='C')p.reviewReason=label
 if(decision!=='C'||f.asked||blocked)delete f.draft
 if(decision==='C'&&done&&!qualifies&&!missing&&!link&&!f.asked&&!blocked)f.draft={pt:'Você já divulgou escadas em vídeo ou live? 😊 Se tiver, me manda o link de um vídeo seu com a escada pra equipe dar uma olhada?',zh:'你以前用视频或直播推广过梯子吗？有的话，能发一条自己的梯子视频给团队看看吗？'}
 f.stage=label
 p.advice={decision:decision,key:products.map(x=>x.pid).sort().join(','),sku:selected?.sku||products.map(x=>x.sku).join(' / '),reason:label}
 p.next=label
}
module.exports={number,evaluate}
