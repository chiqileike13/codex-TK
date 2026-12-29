'use strict'
const {f}=require('./draft-ab.cjs'),{read,valid,atomic}=require('./inbox.cjs'),{meter}=require('./manual.cjs'),{report}=require('./draft-report.cjs'),{local,size}=require('./reply-lite.cjs')
const fs=require('fs'),assert=require('assert/strict'),p=x=>f('v4/'+x)
const rows=read(f('cases.json')),old=report('lean').out,hard=read(f('lean-review.json')).drafts
const results=[]
for(let i=0;i<rows.filter(x=>!local(x)).length;i+=size)results.push(...read(p(i+'.json')))
const combined=rows.map(x=>({id:x.id,...(local(x)||results.find(a=>a.id===x.id))}))
assert.equal(combined.filter(x=>x.action).length,172)
const logs=fs.readFileSync(p('usage.jsonl'),'utf8').trim().split(/\n/).map(JSON.parse),us=logs.map(x=>x.u).filter(Boolean)
const stats={missing:logs.length-us.length,calls:us.length,input:us.reduce((a,u)=>a+u.input_tokens,0),cache:us.reduce((a,u)=>a+u.cached_input_tokens,0),output:us.reduce((a,u)=>a+u.output_tokens,0),meter:meter(us),local:rows.length-results.length,invalid:combined.filter((x,i)=>!valid(x.reply)||(!rows[i].mayInvite&&require('./reply-lite.cjs').reinvite(x.reply))||x.action!=='reply').map(x=>x.id),long:combined.filter(x=>x.reply?.length>300).length}
console.log(stats)
atomic(p('summary.json'),stats)
atomic(p('drafts.json'),combined)
const esc=s=>String(s||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const cards=rows.map((r,i)=>{const a=combined[i],b=old[i],h=hard.find(t=>t.id===r.id)
return {priority:!!h,text:'<article><b>'+r.id+(h?' · 上次待核':'')+(local(r)?' · 本地规则':'')+'</b><details><summary>'+esc(r.messages.at(-1).text).slice(0,180)+'</summary>'+r.messages.map(t=>'<p>'+esc(t.from)+' '+esc(t.text)+'</p>').join('')+'</details><section><div>上版 · '+esc(b.reason)+'<p>'+esc(b.reply||h?.reply)+'</p></div><div>本版 · '+esc(a.reason)+'<p>'+esc(a.reply)+'</p></div></section></article>'}})
fs.writeFileSync(p('index.html'),'<!doctype html><meta charset=utf-8><style>body{font:15px/1.55 system-ui;color:#163344;background:#f3f6fa;margin:4%}article{background:white;padding:18px;margin:12px 0;border-radius:12px;overflow-wrap:anywhere}section{display:grid;grid-template-columns:1fr 1fr;gap:20px}b{color:teal}summary{cursor:pointer;margin:10px 0}</style><h2>172 条草稿 · 未外发</h2>前 13 条为上轮异常。上版未生成时展示人工备选。点击展开上下文。'+cards.sort((a,b)=>b.priority-a.priority).map(x=>x.text).join(''))
