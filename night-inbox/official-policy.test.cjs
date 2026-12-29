const test=require('node:test'),a=require('node:assert/strict'),{gate}=require('./product-track.cjs'),policy=require('./official-policy.cjs')
function sample(title='Furadeira',rate=60,likes=100){
 const id='7000000000000000001'
 return {n:'test',creatorDetail:{schema:2,n:'test',amount:50000,units:100,cooperation:{预计发布率:rate+'%'},categories:[['工具及五金','20%'],['家居装修','10%']],videos:[{id,commerceRank:1,likeCount:likes,title,url:'https://www.tiktok.com/@test/video/'+id}]}}
}
const run=(p,v={},brief=true)=>gate(p,{stage:'待审核',pid:'1',sku:'BXG-3.8-A'},{双向交流:true,型号:true,创意:true,...v},{family:'梯子',brief},[],true,false)
test('1A 2A 达标等号，五项必需，低于60不走综合路径',()=>{
 a.ok(run(sample()).recommended)
 for(const [k,v] of [['units',99],['amount',49999],['categories',[]],['cooperation',{}],['videos',[]]]){let p=sample();p.creatorDetail[k]=v;a.ok(!run(p).recommended)}
 a.ok(!run(sample('角磨机',59.99)).recommended)
 a.ok(!run(sample(),{},false).recommended)
})
test('低于30标记但保留其他能力路径，30不标记',()=>{
 let p=sample('Escada de inox',29.99);p.fans=100000;a.ok(run(p,{同类出单:true}).recommended);a.ok(run(p).official.risk);a.ok(!run(sample('Escada',30)).official.risk);a.ok(!run(sample('Furadeira',29)).recommended);a.ok(run(sample('Furadeira',0),{同类出单:true}).recommended)
 a.ok(run(sample('Escada de inox',30)).recommended)
 a.ok(!run(sample('Escada de inox',35,99),{无同类视频:true,已核最佳视频:true,bestLikes:501}).recommended)
})
test('非本人、标签、配件、平板本体不冒充同类；保护壳门槛',()=>{
 const p=sample('Escada');p.creatorDetail.videos[0].url='https://www.tiktok.com/@other/video/7000000000000000001'
 a.ok(!run(p).recommended)
 for(const t of ['#escada','sapata para escada','tablet iPad','Capa para teclado MacBook'])a.ok(!policy.classify(t).family)
 a.equal(policy.classify('Capa para iPad A16').family,'iPad')
 a.equal(policy.classify('Case Macbook Neo').family,'Mac')
 Object.assign(p.creatorDetail,{units:50,amount:15000,categories:[['电脑和办公设备','30%']],videos:sample().creatorDetail.videos})
 a.ok(policy.evaluate(p,'iPad').pass)
})
test('缺前置步骤或在校对中均不采集',()=>{
 let p={tracks:[{stage:'待审核',checks:{'当款待审核':true,'实质双向交流':true,'型号适配':true,'当款 Brief':false,'具体拍法':true,'无冲突或暂停':true}}]}
 a.ok(!policy.canRead(p));p.tracks[0].checks['当款 Brief']=true;a.ok(policy.canRead(p));p.reviewHold=true;a.ok(!policy.canRead(p))
})
