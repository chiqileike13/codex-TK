const test=require('node:test'),assert=require('node:assert/strict'),{annotate}=require('./creator-tags.cjs')
function sample(msg,valid=false){
 const p={thread:{rows:[{body:msg,side:'in'}]},tags:['重点'],samples:[{stage:'待审核',sku:'IPAD-PINK-1'}],orders:[{valid,channel:'外部流量计划'}],logs:[]}
 annotate(p)
 return p
}
test('推广不代表成交',()=>{const p=sample('Divulguei pelo WhatsApp');assert(p.tags.includes('WhatsApp推广'));assert(!p.tags.includes('站外出单'))})
test('外部成交不能确定具体渠道',()=>{let p=sample('Meu WhatsApp',true);assert(!p.tags.includes('WhatsApp推广'));assert(p.tags.includes('站外出单'))})
test('人工与产品复合筛选并存',()=>{let p=sample('');assert.deepEqual(p.manualTags,['重点']);assert(p.tags.includes('iPad·粉色'))})
test('梯子单独核实',()=>{let p=sample('');p.samples=[{sku:'BXG-3.8-A',stage:'待审核'}];p.creative={family:'梯子',brief:true,response:true,idea:true};p.advice={decision:'A'};annotate(p);assert.equal(p.advice.decision,'C');assert(p.reviewReason)})
