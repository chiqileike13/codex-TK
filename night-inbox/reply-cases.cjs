'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{createHash}=require('node:crypto')
const root=path.join(os.homedir(),'Documents','ANBIUX-BR','nightly','engine')
const clean=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ').trim()
const redact=s=>String(s||'').replace(/https?:\/\/\S+|@[\w.]+|#[\w+/=-]{10,}|[\w.+-]+@[\w.-]+|(?:\d[ ().+-]*){8,}/gi,'[…]').trim().slice(0,1000)
const tags=[
 ['sample-objection',/nao (quer|querem|vao|vai|pode|podem) (mandar|enviar)|divulg.{0,65}nao.{0,30}amostra/,'先解释免费样品需审核，核实适配和拍法。'],
 ['portfolio',/one ?page|portfolio|media kit/,'区分作品集与实际发布。'],
 ['similar',/parecida|semelhante|outra escada/,'核对实物与在售型号。'],
 ['color',/roxa|lilas|prefiro.{0,12}cor|trocar.{0,12}cor/,'核实申请颜色和首选色。'],
 ['multi',/macbook.{0,75}ipad|ipad.{0,75}macbook|as duas capas/,'按商品分别核实机型和拍法。'],
 ['ai',/\bia\b|inteligencia artificial/,'先核实是否能用适配实物展示，不能用模拟效果证明适配。'],
 ['extra',/outra cor|mais uma colaboracao|outra amostra|mais uma amostra/,'已有合作先核对作品、成交和新内容，不能承诺追加。'],
 ['profiles',/perfis|outras? contas?|mais de um perfil/,'区分主推账号、商品型号和各账号内容。'],
 ['commission',/comiss|porcentagem|percentual/,'佣金看邀请，出单达到一定规模后再讨论长期合作，不承诺比例。'],
 ['applied',/solicitei|ja pedi|ja fiz o pedido|ja solicitei/,'已申请无需重申，有其他问题继续回答。'],
 ['mismatch',/nao (?:tenho|possuo)|nao e esse|so tenho|macbook air|ipad air|redmi|galaxy/,'先核对另一类设备，诚实说明不适配，意愿强时综合评估，边界情况交人工。'],
 ['device',/ipad|macbook|a3404|a16|geracao|polegadas/,'核实准确型号，不凭尺寸判断，已确认不重问。'],
 ['video',/gravar|video|filmagem|mostrar|demonstrar/,'认可达人创意，先给 Brief，不追问拍摄细节。'],
 ['sample',/amostra|enviar o produto/,'积极引导有意愿者申请，已申请不重复，审批由人工执行。']
]
function topics(s){return tags.filter(t=>t[1].test(clean(s))).map(t=>t[0])}
function open(dir=root){
 const db=new (require('node:sqlite').DatabaseSync)(path.join(dir,'reply-cases.sqlite'))
 db.exec('PRAGMA busy_timeout=3500;CREATE TABLE IF NOT EXISTS cases(id TEXT PRIMARY KEY,handle TEXT,question TEXT,reply TEXT,source TEXT,at TEXT,quality INTEGER,topics TEXT);CREATE TABLE IF NOT EXISTS policies(topic TEXT PRIMARY KEY,direction TEXT,at TEXT);CREATE INDEX IF NOT EXISTS by_handle ON cases(handle)')
 const add=db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET question=excluded.question,topics=excluded.topics,quality=excluded.quality,source=excluded.source,at=excluded.at WHERE excluded.quality>cases.quality OR (excluded.quality=cases.quality AND excluded.question=cases.question AND excluded.topics<>cases.topics)')
 function put(n,q,r,src,at,quality){
  if(!/^[a-z0-9._]{1,64}$/i.test(n)||typeof r!=='string'||r.length<3||/^[#\[]|^ROSIMEIRE LACERDA DOS SANTOS$|免费样品|\d+个商品|发送失败/.test(r))return
  n=n.toLowerCase();r=redact(r.replace(/^ROSIMEIRE LACERDA DOS SANTOS\s*/,''))
  q=redact(q);if(!r||!/[a-z]/i.test(r))return
  let id=createHash('sha256').update(n+'|'+clean(r)).digest('hex')
  add.run(id,n,q,r,src,at instanceof Date?at.toISOString():at||null,q?quality:0,topics(q).join(','))
 }
 function events(a,src){
  for(const e of a.events||[])if(e.status==='sent'&&e.reply)put(e.name,e.beforeSend?.messages?.at(-1)?.body||e.summary||e.preview,e.reply,src,e.end||a.end,3)
 }
 function importAll(){
  const read=f=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')):{}
  db.exec('BEGIN IMMEDIATE')
  try{
   for(const folder of [dir,...fs.readdirSync(path.dirname(dir)).filter(s=>/^20\d\d-\d\d-\d\d$/.test(s)).map(s=>path.join(dir,'..',s))]){
    for(const file of fs.readdirSync(folder).filter(n=>folder===dir?/^manual-\d+\.json$/.test(n):/^\d{4}\.json$/.test(n)))events(read(path.join(folder,file)),path.basename(folder)+'/'+file)
   }
   const sub=path.join(dir,'threads')
   if(fs.existsSync(sub))for(const file of fs.readdirSync(sub).filter(x=>x.endsWith('.json'))){
    let a=read(path.join(sub,file)),q=[]
    for(const t of a.rows||[]){
     if(t.side==='in'&&t.body&&!/商品已添加|在达人回复之前|免费样品/.test(t.body))q.push(t.body)
     if(t.side==='out'&&t.body){put(a.n||file.slice(0,-5),q.slice(-3).join(' '),t.body,'thread',t.time,2);q=[]}
    }
   }
   const get=n=>read(path.join(dir,n+'.json'))
   for(const b of get('review').batches||[])for(const x of b.rows)if(x.status==='sent'&&x.receipt)put(x.handle,'',x.pt,'review',x.at,0)
   for(const x of Object.values(get('seen')))if(x?.status==='sent')put(x.handle,'',x.reply,'seen',x.at,0)
   for(const [n,x] of Object.entries(get('panel-touch')))if(x.status==='sent')put(n,'',x.text,'touch',x.at,0)
   for(const [n,x] of Object.entries(get('unread70')))if(x.status==='sent')put(n,x.before?.preview,x.pt,'verified',x.receipt?.at,3)
   const x=get('df-new-audit');if(x.status==='sent')put(x.before.name,x.before.preview,x.txt,'verified',x.receipt?.at,3)
   db.exec('COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 function personal(handle,direction){
  if(!/^[a-z0-9._]{1,64}$/.test(handle))throw Error('handle')
  db.prepare('INSERT OR REPLACE INTO policies VALUES(?,?,?)').run('creator:'+handle,direction,new Date().toISOString())
 }
 function set(topic,direction){
  if(!tags.some(t=>t[0]===topic)||!direction?.trim())throw Error('invalid-rule')
  db.prepare('INSERT OR REPLACE INTO policies VALUES(?,?,?)').run(topic,direction,new Date().toISOString())
 }
 function suggest(text,context={}){
  const result=[],keys=topics(text)
  if(context.skus?.some(x=>x.startsWith('IPAD'))&&context.skus?.some(x=>x.startsWith('MAC'))&&/ipad|macbook|a16|a3404/.test(clean(text)))keys.unshift('multi')
  if(context.skus?.some(x=>x.startsWith('IPAD-PINK'))&&/roxa|lilas|azul/.test(clean(text)))keys.unshift('color')
  const words=new Set(clean(text).split(/[^a-z0-9]+/).filter(t=>t.length>3))
  for(const k of [...new Set(keys)].slice(0,3)){
   const policy=db.prepare('SELECT direction FROM policies WHERE topic=?').get(k)
   const candidates=db.prepare("SELECT id,question,quality FROM cases WHERE quality>0 AND instr(','||topics||',',','||?||',')>0").all(k)
   let match,score=-1
   for(const c of candidates){
    const tokens=new Set(clean(c.question).split(/[^a-z0-9]+/).filter(t=>t.length>3))
    const common=[...words].filter(t=>tokens.has(t)).length
    const value=common/Math.max(1,words.size+tokens.size-common)+c.quality/100
    if(value>score){match=c;score=value}
   }
   if(policy||match)result.push({topic:k,caseId:match?.id.slice(0,12),direction:policy?.direction||tags.find(t=>t[0]===k)[2],confirmed:!!policy})
  }
  const individual=context.handle&&db.prepare("SELECT direction FROM policies WHERE topic=?").get("creator:"+context.handle)
  if(individual)result.unshift({topic:"individual",direction:individual.direction,confirmed:true})
  return result
 }
 return {put,events,importAll,set,personal,suggest,close:()=>db.close(),stats:()=>db.prepare("SELECT count(*) templates,count(distinct handle) creators,sum(quality>0) paired,sum(quality>0 and topics!='') mapped FROM cases").get()}
}
module.exports={open,topics,redact}
if(require.main===module){let d=open();try{d.importAll();console.log(d.stats())}finally{d.close()}}
