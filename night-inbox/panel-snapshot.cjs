'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
function snapshot(data,engine,template,out){
 const marker='refresh();setInterval(refresh,8000)'
 if(template.split(marker).length!==2)throw Error('snapshot template changed')
 data.job='';data.inbox={counts:data.inbox.counts}
 const report=path.join(engine,'cohort-review.html'),cohort=path.join(engine,'panel-cohort.json')
 if(fs.existsSync(report)&&fs.existsSync(cohort))data.batchReview=JSON.parse(fs.readFileSync(cohort,'utf8')).summary
 const ids=new Map(),files=new Map(),media=[]
 let missing=0
 function asset(file,type='jpeg'){
  if(!file.startsWith(engine+path.sep))throw Error('media outside engine')
  if(files.has(file))return files.get(file)
  if(!fs.existsSync(file)){missing++;return ''}
  const hash=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
  if(!ids.has(hash)){ids.set(hash,media.length);media.push({file,type})}
  const key='snapshot:'+ids.get(hash)
  files.set(file,key)
  return key
 }
 for(const p of data.people){
  delete p.logs;delete p.op;delete p.touch
  if(p.avatar)p.avatar=asset(path.join(engine,'portraits',p.n+'.jpg'))
  for(const r of [...p.samples,...p.orders,...(p.creatorDetail?.videos||[]),...(p.topVideos?.videos||[])])
   for(const k of ['img','cover'])if(r[k]?.startsWith('/'))r[k]=asset(path.join(engine,r[k].slice(1)+'.jpg'))
  for(const t of p.tracking||[])for(const v of t.items)if(v.cover?.startsWith('/')){
   const web=v.cover.startsWith('/covers/')
   v.cover=asset(path.join(engine,'media',v.id+'.jpg'+(web?'.webp':'')),web?'webp':'jpeg')
  }
 }
 const [start,end]=template.replace("if(location.protocol==='file:')location.replace('http://127.0.0.1:17836/')",'').split(marker)
 const head="window.SNAPSHOT=true;{const images=["
 const tail="];d=JSON.parse(document.getElementById('boardPayload').textContent,(k,v)=>['avatar','cover','img'].includes(k)&&typeof v==='string'&&/^snapshot:[0-9]+$/.test(v)?images[Number(v.slice(9))]:v);render();if(typeof $==='function'){document.querySelectorAll('[data-sync]').forEach(b=>b.disabled=true);if($('state'))$('state').textContent='只读快照'}}"
 const pos=start.lastIndexOf('<script>')
 if(pos<0)throw Error('snapshot script missing')
 const before=start.slice(0,pos),script=start.slice(pos+8)
 // Keep assets and user data out of the giant JS string during validation and output.
 const body=script+head+tail+end.split('</script>')[0]
 new Function(body)
 const tmp=out+'.'+process.pid+'.tmp'
 try{
  const fd=fs.openSync(tmp,'wx')
  try{
   const write=s=>fs.writeFileSync(fd,s)
   const json=x=>JSON.stringify(x).replaceAll('<','\\u003c')
   write(before+'<script type="application/json" id="boardPayload">')
   const {people,...rest}=data
   write(json(rest).slice(0,-1)+',"people":[')
   for(let i=0;i<people.length;i++)write((i?',':'')+json(people[i]))
   write(']}</script><script>'+script+head)
   for(const {file,type} of media)write('"data:image/'+type+';base64,'+fs.readFileSync(file).toString('base64')+'",')
   write(tail+end);fs.fsyncSync(fd)
  }finally{fs.closeSync(fd)}
  fs.renameSync(tmp,out)
 }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
 return {people:data.people.length,files:files.size,unique:media.length,missing}
}
module.exports={snapshot}
if(require.main===module){
 const {build}=require('./panel-data.cjs'),{engine}=require('./inbox.cjs')
 const out=path.join(path.dirname(path.dirname(engine)),'ANBIUX-Creator-Board.html')
 console.log(out,snapshot(build(),engine,fs.readFileSync(path.join(__dirname,'panel.html'),'utf8'),out))
}
