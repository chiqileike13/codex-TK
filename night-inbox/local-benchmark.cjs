'use strict'
process.env.TK_LOCAL_ONLY='1'
const {build}=require('./panel-data.cjs'),{simulator}=require('./patrol-sim.cjs')
const view=build(),people=new Map(view.people.map(p=>[p.n,p]))
const inputs=view.inbox.rows.flatMap(x=>{
 const p=people.get(x.n)
 if(!p?.thread?.full||!p.thread.rows.length)return []
 return [{n:p.n,rows:p.thread.rows.slice(-14).map(r=>({...r,image:!!r.pics?.length}))}]
})
function measure(messages,held=[],legacyRouting=false){
 const io=simulator({held,legacyRouting,model:true,samples:view.people.flatMap(p=>p.samples)})
 const r=io.round(messages),m=io.metrics()
 return {cases:messages.length,fallback:m.captured.reduce((n,x)=>n+x.count,0),batches:m.calls,promptChars:m.captured.reduce((n,x)=>n+x.chars,0),simulatedReplies:m.clicks,errors:r.events.filter(e=>e.error&&e.error!=='model-disabled').length}
}
const simple=[['Veja o convite de parceria','Boa noite, quanto recebo para divulgação?'],['A supervisão avalia o pedido.','Obrigada. Estou aguardando'],['Que bom!','Obrigado!'],['Aguardo o link','https://vt.tiktok.com/abc/']].map(([a,b],i)=>({n:'case'+i,rows:[{side:'out',body:a},{side:'in',body:b}]}))
console.log(JSON.stringify({routine:measure(simple),withHolds:measure(inputs,view.people.filter(p=>p.reviewHold).map(p=>p.n)),sandboxBefore:measure(inputs,[],true),sandboxAfter:measure(inputs),modelDisabled:true}))

