'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const top=()=>require('./panel-top.cjs')
test('按电商榜顺序，不足留空，相同 ID 不重复',()=>{
 const v=(id,types,commerceRank)=>({id,types,commerceRank})
 const rows=[v('1',['热门','电商'],2),v('2',['热门']),v('4',['电商'],4),v('3',['电商'],1),v('3',['电商'],1)]
 a.deepEqual(top().rank(rows).map(v=>v.id),['3','1'])
})
test('详情严格核对账号和店铺，拒绝外站和串号',()=>{
 const url='https://seller-br.tiktok.com/affiliate/creator/detail?shop_id=1&cname=a&cid=12345678901234567'
 a.ok(top().match(url,'a','1'))
 a.ok(!top().match(url,'b','1'));a.ok(!top().match(url,'a','2'))
 a.ok(!top().match('https://evil.invalid/?u='+url,'a','1'))
})
test('有效期内不重复拉取；换商品重新核查',()=>{
 const p={n:'a',advice:{decision:'A'},samples:[{stage:'待审核',pid:'2'}]}
 a.ok(top().needed(p,{},100))
 const db={a:{key:'2',at:new Date(90).toISOString(),complete:true}}
 a.ok(!top().needed(p,db,100))
 p.samples[0].pid='3';a.ok(top().needed(p,db,100))
 p.advice.decision='C';a.ok(!top().needed(p,db,100))
})
test('已关联实名账号的缺参链接可补参数，禁止覆盖已有冲突',()=>{
 const u='https://seller-br.tiktok.com/affiliate/creator/detail?cid=12345678901234567'
 a.ok(top().match(top().detailUrl(u,'ana','23'),'ana','23'))
 a.equal(top().detailUrl(u+'&shop_id=88','ana','23'),null)
 a.equal(top().detailUrl(u+'&cname=other','ana','23'),null)
})
