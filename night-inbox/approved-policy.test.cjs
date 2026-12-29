const test=require('node:test'),a=require('node:assert/strict'),{review,remind}=require('./approved-policy.cjs')
const pt='Como você quer gravar o vídeo?'
function create(){return {samples:[],creative:{family:'梯子'},ladder:{qualifies:false,missing:false},tags:[],n:'test',thread:{rows:[{side:'out',body:pt}]},logs:[{t:'已回读',body:pt,at:'2026-01-01T00:00:00Z'}]}}
test('48小时含边界，只催一次',()=>{let p=create();a.equal(remind(p,Date.parse('2026-01-02T23:59Z')),'未满48小时');a.equal(remind(p,Date.parse('2026-01-03T00:00Z')),'可补问一次');p.thread.rows.push({side:'out',body:pt});a.equal(remind(p),'已跟进，不再催')})
test('收到消息不催',()=>{let p=create();p.thread.rows.push({side:'in',body:'Ok'});a.equal(remind(p),undefined)})
test('严格超过50赞只列人工',()=>{for(let likes of [50,51]){let p=create();p.thread.rows=[];p.works=[{verified:true,category:'梯子',author:p.n,url:'test',likes}];review(p);a.equal(!!p.reviewReason,likes>50);a.equal(p.advice,undefined)}})
test('低数据本人作品核全才婉拒',()=>{for(const likes of [null,0,50,51]){let p=create();p.ladder.verified=true;p.ladder.link='x';p.works=[{category:'梯子',verified:true,url:'x',author:p.n,views:128,likes}];review(p);a.equal(p.advice?.decision==='B',likes===0||likes===50)}})
