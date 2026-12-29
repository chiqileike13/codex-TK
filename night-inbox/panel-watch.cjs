const {read,atomic,engine,check,browser,wait}=require('./inbox.cjs'),path=require('path'),{file}=require('./panel-sync.cjs'),{data}=require('./panel-data.cjs')
const previous=data('watch').result||{};const target=Object.entries(data('touch')).filter(([n,t])=>t.status==='sent'),map=new Map(target),result={}
const b=browser(read(path.join(engine,'local.json')),true)
let v=b.get();check(!v.query&&!v.draft&&v.visible,'busy')
if(v.active){b.all();wait(1400)}
let stuck=0,prev=''
for(let i=0;i<100&&Object.keys(result).length<map.size;i++){
 v=b.get();check(!v.active&&!v.query&&!v.draft&&v.visible,'busy')
 for(let x of v.rows)if(map.has(x.name)&&!result[x.name]){
 const clean=t=>t.replace(/\s+/g,' ').trim()
 const same=clean(x.preview)===clean(map.get(x.name).text)
 result[x.name]={reply:previous[x.name]?.reply,stamp:x.stamp,match:same,preview:same?'':x.preview.slice(0,120)}
 }
 let last=v.rows.at(-1)?.name
 stuck=last===prev?stuck+1:0;prev=last
 if(stuck>4)break
 b.scroll();wait(stuck?1200:380)
}
b.reset()
atomic(file('watch'),{at:new Date(),result})
console.log(Object.keys(result).length,Object.keys(result).filter(n=>!result[n].match).map(n=>[n,result[n].preview.slice(0,20)]),target.filter(([n])=>!result[n]).map(x=>x[0]))
