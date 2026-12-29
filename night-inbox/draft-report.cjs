'use strict'
const {f}=require('./draft-ab.cjs'),{valid,read}=require('./inbox.cjs'),{meter}=require('./manual.cjs')
const fs=require('fs'),assert=require('assert/strict')
const cases=read(f('cases.json')),esc=t=>String(t??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function report(arm){
 const out=cases.flatMap((_,i)=>i%24?[]:read(f(arm+'-'+i+'.json')))
 assert.equal(out.length,cases.length)
 const logs=fs.readFileSync(f(arm+'.jsonl'),'utf8').trim().split(/\r?\n/).map(JSON.parse)
 const us=logs.map(x=>x.u).filter(Boolean),sum=k=>us.reduce((a,b)=>a+b[k],0)
 const metrics={missing:logs.length-us.length,calls:us.length,input:sum('input_tokens'),cached:sum('cached_input_tokens'),output:sum('output_tokens'),total:meter(us)[0],referenceCredits:meter(us)[1],reply:0,skip:0,manual:0,guard:0,over300:0}
 out.forEach((a,i)=>{
 assert.equal(a.id,cases[i].id)
 metrics[a.action]++
 if(a.action==='reply'){if(valid(a.reply))metrics.guard++;if(a.reply.length>300)metrics.over300++}
 })
 return {arm,metrics,out}
}
if(require.main===module){
 const arms=['old','new','lean'].map(report)
 const review=read(f("lean-review.json"))
 const stats=Object.fromEntries(arms.map(a=>[a.arm,a.metrics]))
 stats.supplement=meter([review.usage]);console.log(stats)
 fs.writeFileSync(f('summary.json'),JSON.stringify(stats,null,2))
 const card=a=>'<td><b>'+esc(a.action)+'</b> '+esc(a.reason)+'<p>'+esc(a.reply)+'</p></td>'
 fs.writeFileSync(f('comparison.html'),'<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="default-src '+String.fromCharCode(39)+'none'+String.fromCharCode(39)+'; style-src '+String.fromCharCode(39)+'unsafe-inline'+String.fromCharCode(39)+'"><style>body{font:15px/1.55 system-ui;color:#173550;margin:3%}table{width:100%;table-layout:fixed;border-collapse:collapse}th{background:#175959;color:white;position:sticky;top:0}td,th{padding:12px;vertical-align:top;overflow-wrap:anywhere;text-align:left}tr:nth-child(even){background:#eef5f7}b{color:#08766c}small{display:block}</style><h2>巴西达人 · 172 条草稿对照</h2>仅供复核 · 未发送 · Credits 为项目公式折算，非账单。'+arms.map(({arm,metrics:m})=>'<p>'+arm+'　'+m.total+' Token　'+m.referenceCredits+' 参考 Credits　'+m.guard+' 条通过格式检查</p>').join('')+'<p>最终版另补人工备选 '+stats.supplement[0]+' Token · '+stats.supplement[1]+' 参考 Credits。旧版另有一次超时无回执。</p><table><thead><tr><th>历史会话</th><th>旧版 old</th><th>精简版 new</th><th>最终版 lean</th></tr></thead>'+cases.map((x,i)=>'<tr><td><b>'+x.id+'</b><details open><summary>对话</summary>'+x.messages.map(t=>'<small>'+(t.from==='in'?'达人':'店铺')+' · '+esc(t.text)+'</small>').join('')+'</details></td>'+arms.map(a=>{let d=a.arm==='lean'&&review.drafts.find(t=>t.id===x.id);return d?card({...a.out[i],reply:(a.out[i].reply||'')+' 【人工备选】 '+d.reply}):card(a.out[i])}).join('')+'</tr>').join('')+'</table>')
}
module.exports={report}
