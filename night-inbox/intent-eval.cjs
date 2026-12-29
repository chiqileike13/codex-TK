'use strict'
const fs=require('fs'),path=require('path'),{engine,read,valid}=require('./inbox.cjs')
const before=path.join(engine,'rollback-291')
const old=require(path.join(before,'local-intent.cjs')),current=require('./local-intent.cjs')
const five=[1797816516507,1797820900374,1797822904657,1797824379868,1797824832641],six=[1797827153504,1797827336378,1797827475779,1797827527089,1797827607694,1797827691416]
const load=id=>read(path.join(engine,'manual-'+id+'.json')).events
const messages=x=>x.afterOpen.messages.map(y=>({...y,time:y.platformTime}))
function turn(m){
 return m.slice(m.findLastIndex(x=>x.side==='out')+1).map(x=>x.body).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/在达人回复之前[^。]*。[^。]*。|商品已添加到橱窗|(?:昨天 )?\d{1,2}:\d\d [ap]m/g,' ').replace(/\s+/g,' ').trim()
}
const groups=[
 ['费用和条件',/comiss|pagamento|cache\b|quanto ganho|remuner|contrato|porcentagem/],
 ['设备适配',/ipad|macbook|tablet|iphone|android|samsung|xiaomi|a16\b|geracao/],
 ['已申请或寄送进展',/solicitei|ja pedi|fiz (?:o pedido|a solicita)|ja (?:recebi|enviei)|aguardando|rastreio|chegou/],
 ['索样及实物',/amostra|envi|manda|produto gratis|receb|sem (?:a )?escada/],
 ['视频直播创意',/video|grava|live|conteudo|postar|divulga|film/],
 ['流程咨询',/como|funciona|detalh|explic|informac/],
 ['合作意向',/interess|quero|topo|aceito|parceria|sim\b|colabora/],
 ['梯子相关',/escada/],['简短社交',/^(?:oi|ola|obrigad|ok|bom dia|boa |valeu|combinado|top)/],
 ['通知或无文字',/^[^a-z]*$/]]
const category=t=>groups.find(([,re])=>re.test(t))?.[0]||'其他'
const dev=five.flatMap(load),blocked=dev.concat(six.flatMap(load)).filter(x=>x.afterOpen?.messages)
const accounts=new Set(blocked.map(x=>x.name)),texts=new Set(blocked.map(x=>turn(messages(x)))),keys=new Set(blocked.map(x=>x.id))
const train=dev.filter(x=>x.modelCall&&!old.choose(messages(x),{mayInvite:false},true))
const dir=path.join(engine,'..','2026-12-19')
const runs=fs.readdirSync(dir).filter(n=>/^\d{4}\.json$/.test(n)).map(n=>read(path.join(dir,n)))
function eligible(x){return x.afterOpen?.selected&&!accounts.has(x.name)&&!keys.has(x.id)&&!texts.has(turn(messages(x)))}
const test=runs.flatMap(r=>r.events||[]).filter(x=>x.modelCall&&eligible(x))
function stats(a){const out={};for(const x of a){const k=category(turn(messages(x)));out[k]=(out[k]||0)+1}return out}
module.exports={train,test,runs,eligible,turn,messages,old,current,stats,category}
if(require.main===module)console.log(train.length,stats(train),test.length,new Set(test.map(x=>x.name)).size,runs.flatMap(r=>r.usage||[]).length)

function archive(){
 const people=new Set(test.map(x=>x.name)),seen=new Set(test.map(x=>turn(messages(x)))),rows=[]
 const folder=path.join(engine,'threads')
 for(const file of fs.readdirSync(folder).filter(f=>f.endsWith('.json'))){
 const t=read(path.join(folder,file))
 if(!t.full||people.has(t.n)||!t.n||!t.rows||!(Date.parse(t.at)<Date.parse('2026-12-21T04:22:00Z')))continue
 for(let i=1;i<t.rows.length-1;i++){
 const r=t.rows
 if(r[i].side!=='in'||r[i+1].side!=='out'||!r[i+1].body||!r[i].body)continue
 const x={id:'isolated',name:t.n,afterOpen:{selected:true,messages:r.slice(Math.max(0,i-13),i+1).map(y=>({...y,platformTime:y.time,image:!!y.pics?.length}))}}
 if(eligible(x)&&!seen.has(turn(messages(x))))rows.push(x)
 }
 }
 return rows
}
module.exports.archive=archive
