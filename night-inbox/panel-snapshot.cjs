const {build}=require('./panel-data.cjs'),{engine}=require('./inbox.cjs'),fs=require('fs'),path=require('path')
let data=build()
data.job='';data.inbox={counts:data.inbox.counts};for(const p of data.people){delete p.logs;delete p.op;delete p.touch}
for(const p of data.people)if(p.avatar)p.avatar='data:image/jpeg;base64,'+fs.readFileSync(path.join(engine,'portraits',p.n+'.jpg')).toString('base64')
for(const p of data.people)for(const r of [...p.samples,...p.orders,...(p.creatorDetail?.videos||[]),...(p.topVideos?.videos||[])])for(const k of ['img','cover'])if(r[k])r[k]='data:image/jpeg;base64,'+fs.readFileSync(path.join(engine,r[k].slice(1)+'.jpg')).toString('base64')
for(const p of data.people)for(const t of p.tracking||[])for(const v of t.items)if(v.cover){
 const web=v.cover.startsWith('/covers/')
 v.cover='data:image/'+(web?'webp':'jpeg')+';base64,'+fs.readFileSync(path.join(engine,'media',v.id+'.jpg'+(web?'.webp':''))).toString('base64')
}
const html=fs.readFileSync(path.join(__dirname,'panel.html'),'utf8')
.replace("if(location.protocol==='file:')location.replace('http://127.0.0.1:17836/')",'')
.replace("refresh();setInterval(refresh,8000)",()=> 'd='+JSON.stringify(data).replaceAll('<','\\u003c')+';render();')
.replace(/document\.querySelectorAll\('\[data-sync\]'\).forEach\(b=>b.disabled=!!d.job\)/,"document.querySelector('.sync').hidden=true;$('state').innerHTML='<a style=\"color:white\" href=\"http://127.0.0.1:17836/\">只读快照 · 打开实时工作台 ↗</a>'")
const out=path.join(path.dirname(path.dirname(engine)),'ANBIUX-Creator-Board.html')
new Function(html.split('<script>')[1].split('</script>')[0]);fs.writeFileSync(out,html);console.log(out,data.people.length)
