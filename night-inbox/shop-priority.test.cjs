const test=require('node:test'),assert=require('node:assert/strict'),{prioritize}=require('./shop-priority.cjs')
const make=()=>({orders:[{id:'1',status:'待确认',valid:true}],samples:[{stage:'待审核',pid:'a',sku:'TG-X'}],thread:{rows:[{side:'in',body:'Oi'}]},advice:{decision:'C'},reviewReason:'核实报价'})
test('本店成交加回复加免费申请直接建议通过，跨品类、短回复、不需要粉丝或脚本门槛',()=>{
 for(const status of ['待确认','已结算']){
 const p=make();p.orders[0].status=status;p.orders.push({...p.orders[0]})
 prioritize(p);prioritize(p)
 assert.equal(p.advice.decision,'A');assert.match(p.next,/有效出单 1 笔/);assert.equal(p.next.match(/有效出单/g).length,1)
 assert.equal(p.reviewReason,'核实报价');assert.equal(p.samples[0].stage,'待审核')
 }
})
test('三项缺一、平台通知、非有效订单都不提升',()=>{
 for(const patch of [{orders:[],units30:99},{samples:[]},{samples:[{stage:'已发货'}]},{thread:null},...[{side:'out',body:'Oi'},{side:'in',body:'商品已添加到橱窗'},{side:'system',body:'申请'},{side:'in',body:'免费样品申请已提交'},{side:'in',body:''}].map(row=>({thread:{rows:[row]}})),...[{status:'不符合条件'},{status:'客户未付款'},{status:'已结算',refund:true},{status:'待确认',valid:false}].map(o=>({orders:[{valid:true,...o}]}))]){
 const p=Object.assign(make(),patch);prioritize(p);assert.equal(p.advice.decision,'C')
 }
})
test('保留人工审批结果、历史推荐理由和已关闭记录',()=>{
 const p=make();p.advice={decision:'A',reason:'有具体脚本'};prioritize(p);assert.match(p.next,/有具体脚本/)
 for(const patch of [{approval:{decision:'B'}},{advice:{decision:'D'}},{advice:{decision:'H'}}]){
 const v=Object.assign(make(),patch);prioritize(v);assert.notEqual(v.advice.decision,'A')
 }
})
