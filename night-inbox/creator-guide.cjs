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
module.exports={select,key,urls,attach,safe,note,noteZh}
