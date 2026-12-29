'use strict'
const guides=require('./creator-guide.cjs')
const norm=x=>String(x||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
function assess(rows,skus){
 const keys=[...new Set(skus.map(s=>guides.key(s)).filter(Boolean))]
 const families=[...new Set(keys.map(k=>k.startsWith('ipad')?'iPad':k.startsWith('neo')?'Mac':'梯子'))]
 const family=families.length===1?families[0]:null
 const out=rows.filter(x=>x.side==='out').map(x=>x.body||'').join('\n')
 const ins=rows.filter(x=>x.side==='in').map(x=>x.body||'').filter(x=>!/^免费样品|^商品已添加/.test(x))
 const text=norm(ins.join('\n')),last=norm(ins.at(-1))
 const url=keys.length===1?guides.urls.find(x=>x.endsWith('/'+keys[0]+'/')):null
 const brief=keys.some(k=>out.includes('/'+k+'/')||out.includes('/'+k+'-b/'))
 const asked=/ja (?:vendeu|divulgou|gravou|trabalhou|fez video|promoveu)|experiencia com/.test(norm(out))
 const first=/nunca (?:vendi|divulguei|gravei|fiz|trabalhei)|primeira vez|ainda nao (?:vendi|divulguei|gravei)/.test(text)
 const prior=!first&&/ja (?:vendi|divulguei|gravei|trabalhei|fiz videos?)\b/.test(text)
 const idea=/vou (?:gravar|mostrar|filmar|fazer)|pretendo (?:gravar|mostrar)|mostrando|mostraria|faria um video|posso gravar|no quintal|na obra|na oficina|na garagem|oficina|construcao|contrucao|produzo 10 videos|5 contas|cinco contas|na minha bancada|unboxing|roteiro|fazendo live|em live|comparando|iluminacao|evidenciar|video bem dinamico/.test(text)
 const link=ins.join(' ').match(/https:\/\/(?:(?:vt|vm|www)\.)?tiktok\.com\/(?:@[^/\s]+\/video\/\d+|t\/[\w-]+|[\w-]+\/)/i)?.[0]
 const blocked=/sem interesse|nao (?:tenho interesse|quero|precisa enviar)|desisti|cancelei/.test(last)
 const photo=rows.slice(rows.findLastIndex(x=>x.side==='out')+1).some(x=>x.side==='in'&&!x.imageMeaning&&(/^\[图片/.test(x.body)||x.pics?.length))
 const briefAt=rows.findLastIndex(x=>x.side==='out'&&keys.some(k=>x.body?.includes('/'+k+'/')||x.body?.includes('/'+k+'-b/')))
 const creativeAt=rows.findLastIndex(x=>x.side==='out'&&/gravar|mostrar|film|roteiro|video|brief|curte essa ideia|como voce faria|ideias pra/.test(norm(x.body)))
 const response=briefAt>=0&&creativeAt>=0&&rows.slice(Math.max(briefAt,creativeAt)+1).some(x=>x.side==='in'&&!/nao quero|nao consigo|nao posso|nao gostei/.test(norm(x.body))&&/\bsim\b|topo|gostei|adorei|vou |posso gravar|pretendo|mostraria|faria|boa ideia/.test(norm(x.body)))
 const waiting=creativeAt>=0&&/\?/.test(rows[creativeAt].body)&&!rows.slice(creativeAt+1).some(x=>x.side==='in')
 const stage=blocked?'暂停联系':photo?'图片待核':!rows.length?'补聊天记录':waiting&&!asked&&!first&&!link?'等创意回复':asked&&!first&&!prior&&!link?'等带货经历回复':!family||keys.length!==1&&!brief?'核对商品':link&&/escada|ipad|macbook|capa|video|link/.test(text)&&rows.some(x=>x.side==='out')?'作品待人工核对':link?'核对商品':prior?'索取同类作品':first&&response&&brief?'创意待审核':asked&&!first?'等带货经历回复':!brief?'补 Brief':!idea?'交流拍法':'询问同类经历'
 return {stage,response,brief,asked,first,prior,idea,link,family,url}
}
function draft(f){
 if(!f.family||(!f.url&&!f.brief)||/暂停|图片|核对|待审核|等创意|等带|补聊天/.test(f.stage))return
 const [product,scene,zh]=f.family==='梯子'?['escadas','mostrar a escada fechada e depois aberta','拍梯子收起和展开的对比']:f.family==='Mac'?['capas de MacBook','mostrar o antes e depois da capa no MacBook Neo','展示 MacBook Neo 装壳前后']:['capas de iPad','mostrar a capa virando suporte na sua rotina','展示日常使用中保护壳变支架']
 const pt=[],cn=[]
 if(f.prior){pt.push('Que legal! 😍 Me manda o link de um desses vídeos pra eu mostrar à equipe?');cn.push('太棒了！能发一条同类视频给我看看，方便转给团队吗？')}
 else{
 if(!f.brief){const g=require('./creator-guide.cjs');pt.push(g.note+' '+f.url);cn.push(g.noteZh+' '+f.url)}
 if(!f.idea&&(!f.asked||f.first)){pt.push('Que tal '+scene+'? Como você faria do seu jeito? 😊');cn.push('可以试试'+zh+'。你会怎么拍出自己的风格？')}
 if(!f.first&&!f.asked){pt.push('Você já divulgou '+product+' ou algo parecido em vídeo ou live? Se tiver um vídeo, me manda o link? 💛');cn.push('以前用视频或直播推广过'+f.family+'类产品吗？有作品的话麻烦发个链接 💛')}
 }
 return pt.length?{pt:pt.join('\n'),zh:cn.join('\n')}:null
}
module.exports={assess,draft}
