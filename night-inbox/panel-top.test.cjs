'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const top=()=>require('./panel-top.cjs')
test('a confirmed empty ranking suppresses repeated downloads and old cards only for the right creator',()=>{
 const now=Date.now(),p={n:'demo',advice:{decision:'A'},samples:[{stage:'待审核',pid:'2'}],creatorDetail:{
  n:'demo',at:new Date(now-1000).toISOString(),schema:2,rankingStatus:'empty',period:'本期',videos:[],commerce:{视频数:'0'}}}
 a.equal(top().needed(p,{},now),false)
 a.equal(top().needed(p,{},now+86400000),true)
 a.equal(top().needed({...p,n:'another'},{},now),true)
 const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'panel.html'),'utf8')
 const source=html.match(/function topVideos\(p\)\{[\s\S]*?\n\}/)[0]
 const view=require('node:vm').runInNewContext('('+source+')',{esc:String})
 a.match(view(p),/本期暂无上榜作品/)
 a.doesNotMatch(view({...p,topQueued:true,topVideos:{at:new Date(now-10000),videos:[{commerceRank:1}]}}),/待补|clipGrid/)
 a.equal(view({...p,n:'another'}),'')
})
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
