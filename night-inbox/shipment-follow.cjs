'use strict'
const norm=s=>String(s||'').normalize('NFC').replace(/[\u200b\ufeff]/g,'').replace(/\s+/g,' ').trim()
const noticeIndex=(rows,f)=>f?.notice?rows.findLastIndex(r=>r.side==='out'&&norm(r.body).endsWith(norm(f.notice))):-1
function received(body){
 const text=norm(body).toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
 if(/\?|\b(nao|se|ainda|quando|talvez|convite|mensagem|link|email|aviso|codigo|print|quebrad\w*|danificad\w*|defeito|errad\w*|problema|falt\w*)\b/.test(text))return false
 return /\b(?:(?:amostra|produto|pedido|escada|capa|capinha|kit|encomenda|pacote) (?:ja )?chegou|recebi (?:a |o |meu |minha |a minha |o meu )?(?:amostra|produto|pedido|escada|capa|capinha|kit|encomenda|pacote))\b/.test(text)||/^(?:oi[!, ]+)?(?:ja )?chegou(?: aqui| hoje| tudo| direitinho| certinho)*[^\p{L}\d]*$/u.test(text)
}
function delivery(rows,f){
 const i=noticeIndex(rows,f)
 if(i<0||f.mode!=='approved')return false
 const after=rows.slice(i+1)
 return after.slice(after.findLastIndex(x=>x.side==='out')+1).some(x=>x.side==='in'&&received(x.body))
}
function apply(p,f){
 if(!f?.pid||!f.notice)return
 const rows=p.thread?.rows||[],target=p.samples.filter(t=>t.pid===f.pid&&t.sku===f.sku)
 if(target.length!==1)return
 const {stage}=target[0],i=noticeIndex(rows,f)
 const open=p.samples.filter(s=>s.stage==='待审核')
 const tail=i>=0&&!rows.slice(i+1).some(r=>r.side==='in'||r.side==='out')
 if(f.mode==='waiting'){
  if(stage!=='待审核'||!tail||open.length!==1||p.inboxPreview)return
  p.advice={decision:'C',key:f.pid,sku:f.sku,reason:f.reason}
  p.next=f.reason
  if(p.creative){p.creative.stage='等达人补充反馈';delete p.creative.draft}
  p.sampleFollow={stage,sku:f.sku}
  return
 }
 if(f.mode!=='approved'||!['待发货','已发货','处理中','已完成'].includes(stage))return
 const work=p.tracking?.find(t=>t.sku===f.sku&&t.published)
 const active=p.samples.filter(t=>['待发货','已发货','处理中'].includes(t.stage))
 const confirmed=i>=0&&rows.slice(i+1).some(x=>x.side==='in'&&received(x.body))
 const due=!work&&active.length===1&&stage!=='待发货'&&stage!=='已完成'&&delivery(rows,f)
 const verify=!work&&stage==='处理中'&&(!confirmed||active.length!==1)
 p.sampleFollow={stage,sku:f.sku,due,verify}
 if(tail&&open.length&&open.map(x=>x.pid).sort().join(',')===f.otherPending){
  p.advice={decision:'C',key:f.otherPending,sku:open.map(x=>x.sku).join(' / '),reason:'已有一款获批，其他申请暂缓，避免重复寄样。'}
  if(p.creative){p.creative.stage='先跟进获批款';delete p.creative.draft}
 }
 const label=work?work.state:stage==='已完成'?'核查作品':due?'签收待跟进':verify?'核实签收':confirmed&&stage!=='待发货'?'已跟进签收':stage
 if(!p.tags.includes(label))p.tags.push(label)
 const next=work?work.next:stage==='已完成'?'核对视频或直播及成交。':due?'第二轮，结合收货反馈交流创作。'+f.reason:verify?'先核实物流或达人反馈，再跟进拍摄。':confirmed&&stage!=='待发货'?'跟踪发布进度，收到链接后核实作品及成交。':f.reason
 p.next=f.sku+' · '+label+' · '+next+(open.length&&tail&&f.otherPending===p.advice?.key?' 其余申请暂缓。':'')
}
function reviewedReference(p,f){
 return !!(f?.mode==='approved'&&f.reference&&f.reference===p.creative?.link&&p.samples.some(t=>t.pid===f.pid&&t.sku===f.sku&&['待发货','已发货','处理中','已完成'].includes(t.stage))&&p.works.some(w=>w.verified&&w.author===p.n&&[w.original,w.url].includes(f.reference)))
}
module.exports={apply,delivery,reviewedReference}
