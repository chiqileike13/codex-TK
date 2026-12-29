'use strict'
// Review alternatives only. Keep all original skip/manual decisions intact.
const {report}=require('./draft-report.cjs'),{cfg,f}=require('./draft-ab.cjs'),{valid,read,atomic}=require('./inbox.cjs')
const fs=require('fs'),assert=require('node:assert/strict')
const arm=process.argv[2]
assert(['old','lean'].includes(arm))
const file=f(arm+'-review.json')
if(fs.existsSync(file))throw Error('already generated')
const {out}=report(arm)
const rows=read(f('cases.json')).filter((x,i)=>out[i].action!=='reply'||!valid(out[i].reply))
let usage
const drafts=require('./lean-draft.cjs').generate(cfg(),rows,u=>{usage=u},undefined,'以下只作人工备选，不发送。每条提供一条可供审核的巴葡草稿，action为reply。对不确定事项仅确认收到或澄清，不许承诺。卡片可致谢聊创意，简短回应可祝好。保留原审核限制。')
assert.equal(rows.length,drafts.length)
for(const r of rows)assert.equal(drafts.filter(d=>d.id===r.id&&d.reply).length,1)
atomic(file,{usage,drafts})
console.log(arm,drafts.length,drafts.filter(d=>valid(d.reply)).length,usage)
