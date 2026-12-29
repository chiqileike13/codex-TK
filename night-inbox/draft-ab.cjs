'use strict'
// No UI, sender or application-state updates. Store outputs only in the private evaluation directory.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {read,engine,ask,atomic}=require('./inbox.cjs'),dir=path.join(engine,'ab172')
const f=n=>path.join(dir,n),cfg=()=>({codex:read(path.join(engine,'local.json')).codex})
const clean=t=>String(t||'').replace(/https?:\/\/\S+/gi,'[link]').replace(/#\S{24,}|[\w.+-]+@[\w.-]+|(?:\+?\d[ .()\-]*){9,}/g,'[privado]')
function freeze(){
 const {test,archive,current,messages}=require('./intent-eval.cjs')
 const rows=[]
 for(const x of [...test,...archive()]){
 const m=messages(x)
 if(current.choose(m,{applied:x.applied,mayInvite:false},true)?.reply)continue
 const turns=m.map(y=>({from:y.side,text:clean(y.body).replaceAll(x.name,'[criador]'),image:!!y.image}))
 const applied=!!x.applied||turns.some(t=>t.from==='in'&&/solicitei|fiz o pedido|ja pedi|já pedi|待审核|申请卡片/i.test(t.text))
 rows.push({id:String(rows.length+1001),messages:turns,applied,mayInvite:!applied,source:rows.length<test.length?'night':'archive'})
 }
 assert.equal(rows.length,172)
 fs.writeFileSync(f('cases.json'),JSON.stringify(rows),{flag:'wx'})
}
function baseline(rows,record){
 const {compact}=require('./routing.cjs'),{pack}=require('./local-intent.cjs')
 const src=fs.readFileSync(f('manual.cjs'),'utf8')
 const prompt=src.split("respondAll?'本轮")[1].split("':'')+'")[1].split("')):[]")[0].replaceAll('\\n','\n').replaceAll('\\"','"')
 assert(prompt.includes('results'))
 return ask(cfg(),rows.map(({id,messages,applied,mayInvite})=>pack({id,applied,mayInvite,partnership:'reserve',messages:compact(messages.slice(-9).map(({from,text})=>({from,text:text.slice(-480)})),messages.find(x=>x.from==='out'&&x.text.includes('\n'))?.text.split('\n')[0])})),record,prompt)
}
function run(arm){
 assert(['old','new','lean'].includes(arm))
 const all=read(f('cases.json'))
 
 for(let i=0;i<all.length;i+=24){
 if(process.argv[3]&&i/24%2!==Number(process.argv[3]))continue
 const file=f(arm+'-'+i+'.json')
 if(fs.existsSync(file))continue
 const rows=all.slice(i,i+24),start=Date.now()
 const meter=u=>fs.appendFileSync(f(arm+'.jsonl'),JSON.stringify({i,start,ms:Date.now()-start,u})+'\n')
 const out=arm==='old'?baseline(rows,meter):require('./lean-draft.cjs').generate(cfg(),rows,meter,ask,'',arm==='lean'?'lean':true)
 assert.equal(out.length,rows.length)
 const sorted=rows.map(r=>{let a=out.filter(x=>String(x.id)===r.id);assert.equal(a.length,1);assert(['reply','manual','skip'].includes(a[0].action));return {...a[0],id:r.id}})
 atomic(file,sorted);console.log(arm,i,sorted.length,Date.now()-start)
 }
}
if(require.main===module)process.argv[2]==='freeze'?freeze():run(process.argv[2])
module.exports={dir,f,cfg,baseline}
