'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const follow=require('./followup.cjs')
const base=path.join(os.homedir(),'Documents','ANBIUX-BR','nightly')
const date=t=>new Date(t+8*3600000).toISOString().slice(0,10)
const local=t=>new Date(Date.parse(t)+8*3600000).toISOString().slice(11,16)
const {keysFor,modern}=require('./shift.cjs'),keys=keysFor('2026-12-20')
const time=k=>k.slice(0,2)+':'+k.slice(2)
function load(file){
 if(!fs.existsSync(file))return null
 try{return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))}
 catch{return {error:'日志不可读'}}
}
function render(day,items,test){
 const rows=items.filter(x=>x.run).map(x=>x.run)
 const ok=rows.filter(r=>r.ok&&r.end)
 const missing=items.filter(x=>!x.run).map(x=>time(x.key))
 const routing=require('./routing.cjs')
 const partial=items.filter(x=>x.run&&routing.partial(x.run)).map(x=>time(x.key))
 const fail=items.filter(x=>x.run&&!routing.partial(x.run)&&(!x.run.ok||!x.run.end)).map(x=>time(x.key))
 const events=rows.flatMap(r=>r.events||[])
 const sent=events.filter(x=>x.status==='sent')
 const handle=x=>/^[\w.]{1,64}$/.test(x.name)?x.name:'未知账号'
 const names=xs=>[...new Set(xs.map(handle))]
 const review=routing.queue(follow.latest(events),follow.notes())
 const calls=rows.reduce((s,x)=>s+Math.max(x.calls||0,x.usage?.length||0),0)
 const usage=rows.flatMap(x=>x.usage||[]).filter(x=>x&&Number.isFinite(x.input_tokens)&&Number.isFinite(x.output_tokens))
 const sum=k=>usage.reduce((s,x)=>s+Number(x[k]||0),0)
 const input=sum('input_tokens'),cached=sum('cached_input_tokens'),output=sum('output_tokens')
 const equiv=(input-cached)*.0002+cached*.00001+output*.001
 const lines=[test?'巴西达人简报 · 手动实测（单轮）':'巴西达人夜报 · 北京时间',
 test?day+' '+local(rows[0].start)+'，用时 '+((Date.parse(rows[0].end)-Date.parse(rows[0].start))/1000).toFixed(1)+' 秒':day+' 20:00 至 '+date(Date.parse(day)+86400000)+' '+time(items.at(-1)?.key||'0800'),
 '巡检成功 '+ok.length+'/'+items.length+' 轮，空列表 '+ok.filter(x=>x.count===0).length+' 轮，未调用模型 '+ok.filter(x=>x.calls===0).length+' 轮。',
 '已回复 '+names(sent).length+' 位达人，共 '+sent.length+' 条。待跟进核实 '+names(review).length+' 人。']
 lines.push('成功率 '+(100*ok.length/items.length).toFixed(1)+'%，部分异常 '+partial.length+'，失败或未完成 '+fail.length+'，缺记录 '+missing.length+'。')
 const causes=new Map()
 const labels={'model-failed':'模型调用失败','time-budget':'巡检超时','list-incomplete':'列表不完整','session-timeout':'连接超时','uncertain':'发送回执待核','pending':'等待回执','read-error':'会话读取异常','changed':'会话变化','receipt-late':'回执超时'}
 for(const {key,run:r} of items){
 if(!r||r.ok&&r.end)continue
 const errors=[r.error,r.gap,...(r.events||[]).filter(require('./audit.cjs').bad).map(e=>e.error||e.status)].filter(Boolean)
 if(!errors.length)errors.push(r.end?'原因未记录':'未记录结束时间')
 for(const code of new Set(errors)){
 const why=Object.hasOwn(labels,code)?labels[code]:/^[a-z0-9-]{2,60}$|^(日志不可读|原因未记录|未记录结束时间)$/.test(code)?code:'未分类错误'
 if(!causes.has(why))causes.set(why,new Set())
 causes.get(why).add(time(key))
 }
 }
 for(const [why,times] of causes)lines.push('异常原因 · '+why+'（'+times.size+' 轮） '+[...times].join('、'))
 if(missing.length)lines.push('缺记录 '+missing.join('、'))
 const resumed=items.filter(x=>x.run?.recovery).map(x=>time(x.key))
 if(resumed.length)lines.push('发送前中断后重新读取 '+resumed.join('、')+'，按恢复结果统计。')
 if(partial.length)lines.push('部分会话异常 '+partial.join('、'))
 const marked=events.filter(e=>e.modelCall)
 if(marked.length)lines.push('已标记模型调用结果 '+[...new Set(marked.map(e=>e.status))].map(k=>k+' '+marked.filter(e=>e.status===k).length).join('，'))
 if(fail.length)lines.push('失败或未完成 '+fail.join('、'))
 if(sent.length)lines.push('已回复 '+names(sent).join('、'))
 const skipped=events.filter(x=>x.status==='skip'||x.status==='duplicate'||x.status==='not-inbound'||x.status==='outbound'||x.status==='seen'||x.status==='spam')
 if(skipped.length)lines.push('跳过 '+skipped.length+' 次，涉及 '+names(skipped).join('、')+'。'+(skipped.every(x=>x.reason==='emoji-or-card')?'仅表情或系统卡片。':''))
 const measured=rows.filter(r=>r.stats)
 if(measured.length){
 const total=k=>measured.reduce((s,r)=>s+(r.stats[k]||0),0)
 lines.push('双列表去重后 '+total('total')+' 人次，打开 '+total('opened')+'，有效处理 '+total('handled')+'，未处理 '+total('unprocessed')+'，异常 '+total('exceptions')+'，发送回执 '+total('sent')+'/'+total('attempts'))
 const src=k=>measured.reduce((s,r)=>s+(r.sources?.[k]||0),0)
 const ratio=(n,d)=>d?n+'/'+d+'（'+(100*n/d).toFixed(1)+'%）':'—'
 lines.push('未读列表核对 '+ratio(total('unreadCovered'),src('unread'))+' · 未回复列表核对 '+ratio(total('unansweredCovered'),src('unanswered'))+' · 确认未读转已读 '+total('readConfirmed')+' · 处理率 '+ratio(total('handled'),total('total'))+' · 发送确认率 '+ratio(total('sent'),total('attempts')))
 const last=new Map(events.map(x=>[x.name,x]))
 const issues=[...last.values()].filter(x=>require('./audit.cjs').bad(x))
 if(issues.length)lines.push('待核异常 '+issues.map(e=>handle(e)+' '+(e.error||e.status)).join('、'))
 }
 if(!test){
 lines.push(...follow.sections(events))
 const pending=Object.entries(load(path.join(base,'engine','panel-works.json'))||{}).flatMap(([n,rows])=>rows.filter(x=>!x.checkedAt).map(x=>n+' '+x.url))
 if(pending.length)lines.push('待内置浏览器核对作品 '+pending.join('、'))
 }
 lines.push('回复模型调用 '+calls+' 次，输入 '+input+'（含缓存 '+cached+'），输出 '+output+'，合计 '+(input+output)+' Token。')
 if(usage.length!==calls||missing.length||rows.some(r=>!r.end))lines.push('仅计入有记录的 '+usage.length+' 次，额度不完整。'+(usage.length?'已知部分折算约 '+equiv.toFixed(3)+' Credits。':'Credits 未知。'))
 else lines.push('回复用量'+(calls?'按 GPT-6.3 Astra 标准价折算约 '+equiv.toFixed(3):'为 0')+' Credits。')
 lines.push('统计不含简报投递开销。')
 return lines.join('\n')
}
function waitLast(day,readLast,clock=Date.now,pause=ms=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms)){
 const deadline=Date.parse(day+'T20:00:00+08:00')+((modern(day)?780:720)+26)*60000
 while(!readLast()?.end){
 const left=deadline-clock()
 if(left<=0)return false
 pause(Math.min(5000,left))
 }
 return true
}
module.exports={render,keys,date,waitLast}
if(require.main===module){
 const test=process.argv[2]==='--test-run'
 const day=test?null:date(Date.now()-86400000)
 const dir=path.join(base,test?'tests':day)
 const keys=keysFor(day||'2026-12-20')
 const file=test?'manual-live-1797493628025.json':keys.at(-1)+'.json'
 if(!test)waitLast(day,()=>load(path.join(dir,file)))
 const items=test?[{key:'1547',run:load(path.join(dir,file))}]:keys.map(key=>({key,run:load(path.join(dir,key+'.json'))}))
 if(test&&!items[0].run?.end)throw Error('missing test data')
 let report=render(test?date(Date.parse(items[0].run.start)):day,items,test)
 if(!test){
 try{const stalled=require('./panel-data.cjs').build().people.flatMap(p=>p.tracks.filter(t=>t.stale).map(t=>'@'+p.n+' · '+t.sku+' · '+t.progress.join('、')))
 report+='\n48h 人工跟进（仅列名单，不自动催促） '+stalled.length+' 款\n'+stalled.join('\n')
 }catch{report+='\n48h 跟进名单读取失败，请核对面板'}
 }
 fs.mkdirSync(dir,{recursive:true})
 fs.writeFileSync(path.join(dir,test?'brief-test.txt':'brief.txt'),report+'\n')
 console.log(report)
}
