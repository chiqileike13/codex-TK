const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'../../../..'),dir=path.join(root,'build/br-plan-1218'),lib='D:/codex/AI_Video_Workflow/成片库'
const read=f=>fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const xml=path.join(dir,'plan.xml'),index=JSON.parse(read(path.join(lib,'00-成片索引.json')))
const stamp=i=>new Date(Date.UTC(2026,11,18+i)).toISOString().slice(0,10)
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date())
const [action='today',arg,video,product]=process.argv.slice(2)
const manifest=path.join(dir,'authorized.json')
if(action==='freeze'){
 const rows=[...read(xml).matchAll(/<p>(\d\d:\d\d) \/ (\d\d:\d\d)　(\S+) (\S+) · (.*?)　([^\s<]+)[^<]*<\/p>/g)].map(([,br,bj,id,type,scene,sku],i)=>{
 const x=index.find(v=>v.id===id)
 assert(x&&x.product===type&&x.language==='pt-BR'&&/^(Mac|iPad)/.test(type)&&!x.note.includes('内部样片'))
 return {date:stamp(i>>2),br,shanghai:stamp((i>>2)+1)+' '+bj,id,type,scene,sku,hash:x.sha256}
 })
 assert.equal(rows.length,76)
 fs.writeFileSync(manifest,JSON.stringify(rows,null,2),{flag:'wx'})
}
assert.equal(sha(manifest),'2a7abdf693578954589e5fde481b80db37a086a7831bd06562f760a20d554f15','approved plan changed')
const rows=JSON.parse(read(manifest))
assert.equal(rows.length,76)
for(const k of ['hash','id','shanghai'])assert.equal(new Set(rows.map(x=>x[k])).size,76)
for(const [i,r] of rows.entries()){
 assert.equal(r.date,stamp(i>>2))
 assert(/^(18|19|2[0-3]):[0-5][05]$/.test(r.br))
 const ms=Date.parse(r.date+'T'+r.br+':00-03:00')
 assert.equal(ms,Date.parse(r.shanghai.replace(' ','T')+':00+08:00'))
 if(i%4)assert(ms-Date.parse(rows[i-1].date+'T'+rows[i-1].br+':00-03:00')>=1800000)
}
const ledger=path.join(dir,'receipts')
fs.mkdirSync(ledger,{recursive:true})
const day=action==='preview'?arg:action==='record'&&process.argv[6]?process.argv[6]:today
const audit=path.join(dir,'review-1223','audit.json')
assert.equal(sha(audit),'0078c203db012c907e38936a6efb5a5b876c16eb14d0e63d27413f73fe7b2020')
const reviewed=JSON.parse(read(audit))
const skus={'iPad粉闪':'IPAD-PINK-2','iPad蓝闪':'IPAD-BLUE','iPad紫闪':'IPAD-PURPLE','Mac粉闪':'MAC-PINK-7','Mac粉满闪':'MAC-PINK-7','Mac透明':'MAC-CLEAR','Mac白闪':'MAC-WHITE-1','Mac黑闪':'MAC-BLACK'}
assert(reviewed.length===28&&new Set(reviewed.map(x=>x.sha)).size===28)
const html=read(path.join(lib,'00-打开成片库.html'))
const selected=reviewed.map((x,i)=>{
 const slot=rows[20+i]
 assert(x.day===slot.date&&x.br===slot.br&&x.bj===slot.shanghai&&x.id!=='TK-80'&&skus[x.product])
 return {date:x.day,br:x.br,shanghai:x.bj,type:x.product,sku:['TK-28','BRF6-00'].includes(x.id)?'MAC-WHITE-1':skus[x.product],hash:x.sha,id:x.id,filename:x.file}
})
const batch=(day>='2026-12-23'&&day<='2026-12-29'?selected:rows).filter(r=>r.date===day)
function resolve(r){
 const x=index.find(v=>v.sha256===r.hash&&v.id===r.id&&v.product===r.type&&v.language==='pt-BR')
 assert(x&&path.basename(x.file)===x.file&&x.file.endsWith('.mp4'),r.id)
 assert(r.id!=='TK-80'&&(!r.filename||r.filename===x.file))
 assert(html.includes(`data-version="latest" data-sha="${r.hash}" data-lang="pt-BR" data-product="${r.type}" data-id="${r.id}"`),r.id)
 const file=path.join(lib,x.file)
 assert.equal(sha(file),r.hash,r.id)
 const record=path.join(ledger,r.hash+'.json')
 return {...r,file,method:x.method,note:x.note,record,receipt:fs.existsSync(record)?JSON.parse(read(record)):null}
}
if(action==='record'){
 const r=resolve(batch.find(v=>v.id===arg))
 assert(/^\d{19}$/.test(video)&&/^\d{19}$/.test(product))
 for(const f of fs.readdirSync(ledger))assert.notEqual(JSON.parse(read(path.join(ledger,f))).video,video)
 fs.writeFileSync(r.record,JSON.stringify({id:r.id,video,product,time:r.shanghai,at:new Date().toISOString()}),{flag:'wx'})
}else if(action==='check'){
 for(const r of selected)resolve(r)
 console.log('validated',selected.length,'unique approved files, 7 days')
}else console.log(JSON.stringify({day,today,items:batch.map(r=>{try{return resolve(r)}catch(e){return {id:r.id,blocked:e.message}}})}))





