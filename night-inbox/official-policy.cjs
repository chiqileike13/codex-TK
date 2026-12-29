'use strict'
const norm=x=>String(x||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
const kinds=[
 [/\bescadas?\b(?! rolante| para pet| de agilidade| de treino| para cachorro| de academia)/,'escada','梯子','梯子'],
 [/\b(?:capas?|case|carcaca|hard shell)\b.{0,45}\bipad\b|\bipad\b.{0,30}\b(?:case|capa)\b/,'capa para iPad','iPad 保护壳','iPad'],
 [/\b(?:capas?|case|carcaca|hard shell)\b.{0,45}\bmacbook\b|\bmacbook\b.{0,30}\b(?:case|capa)\b/,'capa para MacBook','MacBook 保护壳','Mac'],
 [/ventosa eletrica/,'ventosa elétrica','电动吸盘'],[/kit para porta de correr/,'kit para porta de correr','移门五金套装'],[/maquina de solda/,'máquina de solda','焊机'],[/nivel a laser/,'nível a laser','激光水平仪'],[/rebitador/,'rebitador manual','手动铆钉枪'],[/soprador/,'soprador','吹风机'],[/paleta nude/,'paleta de maquiagem','彩妆盘'],[/esmerilhadeira/,'esmerilhadeira','角磨机'],[/rocadeira/,'roçadeira','割草机'],[/patinete/,'patinete','滑板车'],[/fone.{0,12}(bluetooth|sem fio|ouvido)|earbuds/,'fones de ouvido','耳机'],[/parafusadeira/,'parafusadeira','电动螺丝刀'],[/furadeira/,'furadeira','电钻'],[/serra circular/,'serra circular','圆锯'],[/motosserra/,'motosserra','链锯'],[/cavalete/,'cavalete','支架'],[/lavadora/,'lavadora','清洗机'],[/bomba.{0,18}agua/,"bomba d’água",'水泵'],[/semead(or|eira)/,'semeadora','播种机'],[/pulverizador/,'pulverizador','喷雾器'],[/kit automotivo/,'kit automotivo','车用品套装'],[/\btablet\b/,'tablet','平板电脑'],[/\bcamera\b/,'câmera','相机'],[/carregador/,'carregador','充电器'],[/aspirador/,'aspirador','吸尘器'],[/parafuso/,'parafusos','螺丝'],[/martelo/,'martelo','锤子'],[/trena/,'trena','卷尺'],[/lixadeira/,'lixadeira','打磨机'],[/chave de impacto/,'chave de impacto','冲击扳手'],[/panela/,'panela','锅具'],[/ventilador/,'ventilador','风扇'],[/relogio|smartwatch/,'relógio','手表'],[/tenis/,'tênis','运动鞋'],[/mochila/,'mochila','背包'],[/luva/,'luvas','手套'],[/capacete/,'capacete','头盔'],[/suporte/,'suporte','支架'],[/lanterna/,'lanterna','手电筒'],[/organizador/,'organizador','收纳用品']
]
function classify(title){
 const t=norm(title).replace(/https?:\S+|#\S+/g,' ')
 if(/acessorio para escada|pezinho|sapata|degrau para|escada de corda|escada para animais|miniatura|escada de pet|escada para piscina|capa de teclado|capa para (mouse|teclado)|bolsa para|pelicula para/.test(t))return {}
 const found=kinds.filter(([re])=>re.test(t))
 if(found.filter(k=>k[3]).length>1)return {}
 const [,pt,zh,family]=found[0]||[]
 return {pt,zh,family}
}
function videos(r,n){
 const ids=new Set(),ranks=new Set()
 return (r?.n===n&&r?.schema===2?r.videos||[]:[]).filter(v=>[1,2,3].includes(v.commerceRank)&&/^\d{16,22}$/.test(v.id)&&v.url==='https://www.tiktok.com/@'+n+'/video/'+v.id&&!ids.has(v.id)&&!ranks.has(v.commerceRank)&&ids.add(v.id)&&ranks.add(v.commerceRank)).sort((a,b)=>a.commerceRank-b.commerceRank).map(v=>({...v,...(v.checkedType?.n===n?v.checkedType:classify(v.title))}))
}
function evaluate(p,family){
 const r=p.creatorDetail
 if(!r||r.schema!==2||r.n!==p.n)return {items:[],related:[],pass:false}
 const ladder=family==='梯子',known=ladder||['iPad','Mac'].includes(family)
 const cats=ladder?['工具及五金','家居装修']:['手机和电子产品','电脑和办公设备']
 const share=!r.categories?.length?null:Math.round((r.categories||[]).reduce((sum,[k,v])=>sum+(cats.includes(k)?parseFloat(v):0),0)*100)/100
 const items=videos(r,p.n),related=items.filter(v=>v.family&&v.family===family)
 const rate=parseFloat(r.cooperation?.预计发布率),peak=Math.max(-1,...items.filter(v=>Number.isFinite(v.likeCount)).map(v=>v.likeCount))
 const targets=[ladder?50000:15000,ladder?100:50,60,30,100]
 const vals=[r.amount,r.units,rate,share,peak]
 const pass=known&&share<=100.1&&rate<=100&&vals.every((v,i)=>Number.isFinite(v)&&v>=targets[i])
 const priority=known&&r.amount>=(ladder?15000:2000)&&r.units>=30&&share>=50&&rate>=(ladder?70:80)
 return {items,related,rate,share,pass,priority,risk:rate<30,summary:['GMV','成交件数','预计发布率%','相关类目%','最高赞'].map((k,i)=>k+' '+(!Number.isFinite(vals[i])||vals[i]<0?'待核':vals[i])+' / '+targets[i]).join(' · ')}
}
function infer(p,s,rows,single,v){
 if(!single)return []
 const added=[],a=rows.filter(x=>x.side==='in').map(x=>norm(x.body)),b=rows.filter(x=>x.side==='out').map(x=>norm(x.body))
 const mark=(k,ok)=>{if(ok&&v[k]==null){added.push(k);v[k]=true}}
 const model=s.sku?.match(/^(?:TG|BXG)-(\d\.\d)/)?.[1]
 const positive=a.filter(t=>!t.includes('r$')&&!t.includes('同意')&&!/\b(nao quero|nao tenho interesse|desisti|cancelei|nao consigo|nao posso|nao serve|nao e|nao tenho esse)\b/.test(t))
 const intent=positive.some(t=>/\b(topo|tenho interesse|quero (?:gravar|divulgar|fazer|testar)|posso (?:fazer|gravar|mostrar)|pretendo|faco (?:um |o )?video|vou (?:fazer|gravar|mostrar)|adoraria|aceito|podemos vender|gostaria sim|gostaria de (?:gravar|divulgar)|gravarei|vou divulgar)\b/.test(t))
 mark('意愿',intent)
 mark('双向交流',intent&&b.some(t=>/escada|ipad|macbook|video|gravar|mostrar|amostra|parceria/.test(t)))
 mark('型号',model&&positive.some(t=>t.replace(/,/g,'.').includes(model)&&/solicitei|pedi |quero|prefiro|escolhi|optei/.test(t)&&!t.includes('?')&&!/\d[.,]\d.*\d[.,]\d/.test(t)))
 mark('创意',positive.some(t=>/(?:gravar|vou|faria|faco|pretendo|mostra|filmar|demonstrar).{0,110}(?:quintal|garagem|obra\b|em casa|oficina|bancada|guardar|transport|desdobrar|unboxing|instalacao|montagem|antes e depois|pintura|rotina|jardim)/.test(t)))
 mark('无同类视频',!!model&&positive.some(t=>/(?:ainda nao fiz videos? de escadas|nao tenho (?:nenhum )?videos? (?:de|com|sobre) escada|nunca (?:gravei|fiz) videos? (?:de|com|sobre) escada)/.test(t)))
 return added
}
const eligible=t=>t.stage==='待审核'&&!t.expired&&['当款待审核','实质双向交流','型号适配','当款 Brief','具体拍法','无冲突或暂停'].every(k=>t.checks?.[k]===true)
const canRead=p=>p.tracks?.some(eligible)&&!p.reviewHold
module.exports={evaluate,videos,classify,infer,eligible,canRead,norm}
