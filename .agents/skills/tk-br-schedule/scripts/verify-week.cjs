const {js,wait,call,dir,read,sleep}=require('./stage.cjs')
const fs=require('fs'),path=require('path'),assert=require('assert/strict')
const plan=read(path.join(dir,'review-1223/audit.json')),meta=read(path.join(dir,'reviewed.json'))
const live=new Map(),result=[]
assert(js("return location.pathname==='/tiktokstudio/content'&&Intl.DateTimeFormat().resolvedOptions().timeZone==='America/Sao_Paulo'"))
const scroll="let e=a('*').find(e=>e.scrollHeight>e.clientHeight+220&&e.clientHeight>250);"
for(let i=0;i<16;i++){
 js(scroll+'e.scrollTo({top:'+i*510+',behavior:"instant"})')
 sleep(450)
 call('screenshot','--path',path.join(dir,'week-read.png'))
 sleep(400)
 let batch=js(`return a('a[href*="/@anberx/video/"]').map(e=>[e.pathname.split('/').at(-1),e.innerText,t.slice(t.indexOf(e.innerText)+e.innerText.length).trim().split('\\n').slice(0,2)])`)
 for(const [id,caption,[stamp,status]] of batch)live.set(id,{caption,stamp,status})
 console.log(i,live.size,batch.at(-1)?.[2][0])
 if(live.size>=28&&batch.some(x=>x[2][0].startsWith('22 de dez,')))break
}
js(scroll+"e.scrollTo({top:0,behavior:'instant'})")
for(const r of plan){
 const rec=read(path.join(dir,'receipts',r.sha+'.json'))
 const x=live.get(rec.video)
 const claims=fs.readFileSync(path.join(dir,r.sha+'.upload'),'utf8').trim().split('\n').map(JSON.parse)
 assert.equal(claims.filter(e=>e.action==='claim').length,1)
 assert.equal(claims.filter(e=>e.action==='uploaded').length,1)
 assert.equal(rec.id,r.id);assert.equal(rec.time,r.bj);assert.equal(meta[r.id][2],rec.product)
 if(!x||x.caption!==meta[r.id][1]||!x.stamp.startsWith(r.day.slice(-2)+' de dez, '+r.br)||x.status!=='Todos')console.log('inspect',r.id,x)
 result.push({...r,...rec,...x,url:'https://www.tiktok.com/@anberx/video/'+rec.video})
}
assert.equal(new Set(result.map(r=>r.video)).size,28)
assert.equal(new Set(result.map(r=>r.day+r.br)).size,28)
assert(result.every(r=>r.status==='Todos'&&r.stamp.startsWith(r.day.slice(-2)+' de dez, '+r.br)&&r.caption===meta[r.id][1]))
const week=[...live.values()].filter(x=>/^2[3-9] de dez,/.test(x.stamp))
assert.equal(week.length,28);assert(!week.some(x=>x.caption.includes('Qual tom combina com as suas unhas')))
fs.writeFileSync(path.join(dir,'review-1223','verified.json'),JSON.stringify(result,null,2))
console.log('verified',result.length)
