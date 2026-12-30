'use strict'
const base='https://anbiux-br.pages.dev/'
const products={
 'IPAD-PINK':['ipad-rosa-49463c',/unbox|desembal|abrir a caixa|mesa|setup|escrivaninha/],
 'IPAD-BLUE':['ipad-azul-fc877e',/de cima|instala|encaixe|luz|sombra|reflex/],
 'IPAD-PURPLE':['ipad-roxa-906a12',/natural|janela|aparecer|rosto/],
 'MAC-PINK':['neo-rosa-2b42cf',/look|rotina|roupa|combinar|dia a dia/],
 'MAC-CRYSTAL':['neo-cristal-e49250',/personaliz|instala|adesivo|estilo|montar/],
 'MAC-WHITE':['neo-branco-0ceaed',/teclado|pelicula|digit/],
 'BXG-3.2':['inox-b7cbae'],'BXG-3.8':['inox-38'],'BXG-5.6':['inox-56'],
 'TG-3.1':['carbono-31'],'TG-3.9':['carbono-a7ddf5'],'TG-5.6':['dupla-c816c9']
}
const urls=Object.values(products).flatMap(([k,b])=>[base+k+'/',...b?[base+k+'-b/']:[]])
function key(sku=''){
 const s=String(sku).toUpperCase().replace(/^TZ-(TG|BXG)-(?:ZT|DGN)-(\d)(\d)(?:-\d+)?$/,'$1-$2.$3')
 return products[s.replace(/^(IPAD-\w+|MAC-\w+)-\d+$/,'$1').replace(/^((?:TG|BXG)-\d\.\d)-[A-Z]$/,'$1')]?.[0]
}
const fold=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
function hasBrief(text,sku){
 const k=key(sku)
 return !!k&&[k,k+'-b'].some(slug=>urls.includes(base+slug+'/')&&String(text||'').includes(base+slug+'/'))
}
function positive(m){
 const turn=m.slice(m.findLastIndex(r=>r.side==='out')+1)
 if(!turn.length||turn.some(r=>r.side!=='in'||r.image||r.pics?.length||r.card||r.system))return false
 const t=fold(turn.map(r=>r.body||'').join(' ')).trim()
 if(/[?@<>]|https?:|\b(?:nao|nunca|mas|se|talvez|sem|porem|outro|outra|errad\w*|trocar|mudar|aluminio|desisti|cancel\w*|comiss\w*|pag\w*|valor|preco|fixo|pix|cache|aprov\w*|problema|prazo|estoque|demora|quando|quanto|recebi|link|perigo|telhado|altura|degrau)\b/.test(t))return false
 return /\b(?:(?:topo|aceito|quero|adoraria|vamos|tenho interesse)(?: muito)?(?: (?:em )?fazer)? (?:essa |a |uma |na )?parceria|tenho interesse|(?:vou|quero|posso|pretendo) (?:gravar|mostrar|filmar|divulgar|fazer (?:um )?video)|farei (?:um )?video)\b|^(?:sim[,! ]+)?(?:topo|aceito|vamos sim)[.! ]*$/.test(t)
}
// A verified application identifies the reference. It does not establish
// compatibility, agreement with the new size or a scene for recommendation.
function pendingReference(p,t,m){
 if(!t||!p||t.materialPending||!t.checks.当款待审核||!t.checks.无冲突或暂停||t.checks['当款 Brief']||
    !/^(?:BXG|TG)-/.test(t.sku)||!positive(m)||p.tracks.filter(x=>x.stage==='待审核').length!==1)return false
 const open=(p.samples||[]).filter(s=>s.stage==='待审核')
 const s=open[0]
 if(open.length!==1||s.n!==p.n||!s.application||s.pid!==t.pid||s.sku!==t.sku)return false
 const rows=p.thread.rows
 const selected=rows.findLast(r=>r.side==='in'&&!r.card&&!r.system&&/\b\d[.,m]\d|\b(?:inox|carbono|aluminio|ipad|macbook)\b/.test(fold(r.body||'')))
 if(!selected)return true
 const text=fold(selected.body).replace(/(\d),(\d)/g,'$1.$2')
 return !/aluminio/.test(text)&&require('./progress-evidence.cjs').findTarget(text,[t])===t
}
function forTurn(m,skus=[],prior=[],{applied,track,history=[],pending,current}={}){
 const scoped=applied||pending||track
 const choices=scoped?(track?[track.sku]:[]):skus
 const flow=require('./creative-flow.cjs').assess([...history,...m],choices)
 const sent=prior.concat(history.filter(r=>r.side==='out').map(r=>r.body))
 if(!scoped)return {flow,guide:select(m,choices,sent)}
 if(!track||track.materialPending||!flow.url||flow.brief||track.checks['当款 Brief']||
    !track.checks.当款待审核||!track.checks.无冲突或暂停||sent.some(x=>hasBrief(x,track.sku)))return {flow}
 if(pendingReference(current,track,m))return {flow,guide:{url:flow.url}}
 if(!track.checks.型号适配)return {flow}
 const choice=select(m,choices,sent)
 if(choice)return {flow,guide:hasBrief(choice.url,track.sku)?choice:undefined}
 const body=fold(m.at(-1)?.body||'')
 if(['补 Brief','交流拍法'].includes(flow.stage)&&/^(?:eu )?(?:ja |acabei de )?(?:solicitei|pedi|fiz a solicitacao)(?: (?:a |uma )?amostra(?: gratis)?)?[.! ]*$/.test(body))return {flow,guide:{url:flow.url}}
 return {flow}
}
function select(m,skus=[],sent=[]){
 const last=m.findLastIndex(x=>x.side==='out')
 const text=xs=>fold(xs.map(x=>x.body||'').join(' ').replace(/https?:\/\/\S+/gi,''))
 const t=text(m.slice(last+1)),prev=text(m.slice(Math.max(0,last-3),last+1))
 const latest=text(m.slice(-1))
 if(/vem com|tem (?:o |a )?(?:suporte|caneta|porta.caneta)|quanto custa|tem estoque|cad[eê] a amostra|reclamacao|rastreio|nao chegou|iphone|celular|samsung|android|xiaomi|outro produto/.test(latest))return
 if(!t||/nao (?:tenho|quero|posso|consigo|serve|deu|recebi)|sem (?:ipad|mac|interesse)|comiss|esgotad|estoque|reembols|cancel|defeito|quebrad|ja (?:postei|publiquei)|\b(?:preta?|preto|verde|vermelh[oa]|amarel[oa])\b|ipad (?:mini|air|pro|9)|mac(?:book)? (?:air|pro)|a2251/.test(t))return
 if(!/sem graca|quero|prefiro|gostaria|escolhi|tenho preferencia|me envia|pode enviar|tutorial|unboxing|gostei|vou filmar|adoraria|vou divulgar|posso mostrar|^azul$|^rosa$|^lilas$|interess|gravar|vou mostrar|divulgar|roteiro|brief|ideia|inspirac|como (?:fazer|filmar)|unbox|vou fazer|me manda|pode mandar|^a (?:rosa|azul|roxa|lilas|branca|transparente)\b|^tenho (?:o |um )?ipad/.test(t))return
 const families=s=>[...(/ipad|\ba16\b/.test(s)?['IPAD']:[]),...(/\bmac(?:book)?\b|\bneo\b|a3404/.test(s)?['MAC']:[]),...(/escada|inox|carbono/.test(s)?['L']:[])]
 const colors=s=>Object.entries({PINK:/\b(?:rosa|pink)\b/,BLUE:/\bazul\b/,PURPLE:/\b(?:rox[ao]|lilas|violeta)\b/,WHITE:/\bbranc[oa]\b/,CRYSTAL:/transparente|cristal/}).filter(([,re])=>re.test(s)).map(([c])=>c)
 const choices=Object.keys(products).filter(id=>skus.some(s=>key(s)===products[id][0]))
 const fam=id=>/^(TG|BXG)/.test(id)?'L':id.split('-')[0]
 const fs=families(t),cs=colors(t)
 if(fs.length>1||cs.length>1)return
 const context=families(prev)
 const candidates=choices.filter(id=>!cs.length||id.endsWith('-'+cs[0]))
 const inferred=candidates.length===1?fam(candidates[0]):null
 const family=fs[0]||(/\b(?:azul|lilas|roxa)\b/.test(t)&&context.includes('IPAD')?'IPAD':context.length===1?context[0]:inferred)
 let id
 if(family==='L'){
 if(cs.length||/\b\d+(?:[.,]\d+)?\s*m(?:etros?)?\b/.test(t)&&!/\b(?:3[.,][1289]|5[.,]6)0?\s*m(?:etros?)?\b/.test(t))return
 const sizes=[...new Set([...t.matchAll(/\b([35])[.,](\d)(?!\d)|\b([35])[.,](\d)0\b/g)].map(x=>(x[1]||x[3])+'.'+(x[2]||x[4])))]
 if(sizes.length>1||!sizes.length&&/\d\s*(?:m|metro)/.test(t))return
 const metal=/inox/.test(t)?'BXG':/carbono/.test(t)?'TG':''
 if(/aluminio/.test(t)||/inox/.test(t)&&/carbono/.test(t))return
 const possible=Object.keys(products).filter(k=>fam(k)==='L'&&k.startsWith(metal)&&(!sizes.length||k.endsWith(sizes[0])))
 const narrowed=possible.filter(k=>choices.includes(k))
 if(possible.length===1)id=possible[0]
 else if(narrowed.length===1)id=narrowed[0]
 }else if(family){
 const matches=candidates.filter(k=>fam(k)===family)
 if(cs.length)id=family+'-'+cs[0]
 else if(matches.length===1)id=matches[0]
 else if(!matches.length&&context.length===1&&context[0]===family&&colors(prev).length===1)id=family+'-'+colors(prev)[0]
 }
 if(!products[id])return
 const [k,b]=products[id],prior=sent.concat(m.filter(x=>x.side==='out').map(x=>x.body||''))
 const used=s=>prior.some(x=>String(x).includes(base+s+'/'))
 const more=/sem graca|outr[oa]|mais (?:uma|um|ideias)|nov[ao] (?:ideia|roteiro|video)/.test(t)
 if((used(k)||used(k+'-b'))&&!more)return
 let slug=b&&b.test(t)?k+'-b':k
 if(used(slug)&&more&&b)slug=slug===k?k+'-b':k
 if(!used(slug))return {slug,url:base+slug+'/'}
}
const note='O brief é só um roteiro básico pra te poupar tempo analisando vídeos de outros criadores. Não precisa seguir à risca. Aposto que você tem ideias ainda melhores! 💛'
const noteZh='这份 Brief 是按对标视频整理的基础脚本，帮你节省分析其他创作者视频的时间。仅供参考，不用照着拍，相信你有更好的创意！💛'
function attach(pt,r,valid){
 if(!r||!urls.includes(r.url)||!valid(pt))return pt
 const result=(pt.endsWith(note)?pt:pt+' '+note)+' '+r.url
 return result.length<=390?result:null
}
function safe(pt,r,valid){
 if(!r)return valid(pt)
 if(typeof pt!=='string'||!urls.includes(r.url)||pt.length>390)return false
 const end=' '+note+' '+r.url
 return pt.endsWith(end)&&valid(pt.slice(0,-end.length))&&!pt.slice(0,-end.length).includes(note)
}
module.exports={select,key,urls,attach,safe,note,noteZh,hasBrief,pendingReference,forTurn}
