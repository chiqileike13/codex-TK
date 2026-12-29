'use strict'
const {test}=require('node:test'),a=require('node:assert/strict'),{simulator}=require('./patrol-sim.cjs')
const n='demo',sku='BXG-3.8-D',pid='10',stage='待审核',s={n,sku,pid,stage,title:'Escada'},id=require('./product-track.cjs').key(n,s)
const out=(body,time='')=>({side:'out',body,time}),inc=body=>({side:'in',body})
const url='https://anbiux-br.pages.dev/inox-38/'
function setup(rows,idea=false,opts={}){
 const at=new Date().toISOString()
 const creatorDetail={at,n,schema:2,videos:[1,2,3].map(i=>({id:'730000000000000000'+i,commerceRank:i,title:'Furadeira',plays:3500+i,likeCount:4+i,url:'https://www.tiktok.com/@demo/video/730000000000000000'+i})),cooperation:{预计发布率:'24%'}}
 const p={n,tracks:[{stage,id,pid,sku}],samples:[s],creatorDetail,workflow:{},thread:{n,full:true,at,rows}}
 const records={'detail-stats':{[n]:creatorDetail},'product-track':{[id]:{at:new Date(Date.now()-72*3600000).toISOString(),values:{型号:true,双向交流:true,意愿:true,创意:idea}}}}
 require('./product-track.cjs').attach([p],records['product-track'],{})
 require('./workflow-view.cjs').classify(p)
 return simulator({model:true,draftPolicy:null,sampleAt:at,samples:[s],people:[p],records,...opts})
}
test('night: status + correct brief in one local reply, replay suppressed',()=>{
 const rows=[out('Você pediu o modelo de 3,8 m?'),inc('Solicitei a amostra, pode ver se chegou?')]
 const io=setup(rows);const r=io.round([{n,rows}])
 a.ok(io.drafts[0]?.pt.includes(url),r.events[0]?.reason);a.match(io.drafts[0].pt,/em análise/)
 io.round([{n,rows}]);a.equal(io.metrics().clicks,1);a.equal(io.metrics().calls,0)
})
test('night: official feedback passes the real send guards, one notice',()=>{
 const rows=[out('Aqui vai o brief '+url),inc('Já solicitei a amostra.')]
 const io=setup(rows,true);const r=io.round([{n,rows}])
 a.equal(r.events[0]?.status,'sent',r.error||r.events[0]?.reason)
 a.equal(io.drafts[0].pt.match(/@demo/g)?.length,3);a.match(io.drafts[0].pt,/24%/);a.equal(io.metrics().calls,0)
})
test('night: confirmed question outside dual lists is followed only once',()=>{
 const q='Como você quer mostrar a escada no vídeo?'
 const time=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date(Date.now()-75*3600000).getUTCDay()]+', 00:01'
 const rows=[out('Aqui vai o brief '+url),inc('Pedi a escada de 3,8 m'),out(q,time)]
 const io=setup(rows,false,{hideOutbound:true,oldState:{orig:{handle:n,status:'sent',reply:q,at:new Date(Date.now()-72*3600000).toISOString()}}})
 const r=io.round([{n,rows}]);a.equal(io.metrics().clicks,1,r.error||r.events[0]?.reason);a.equal(r.events[0].verified,true)
 io.round([{n,rows}]);a.equal(io.metrics().clicks,1);a.equal(io.metrics().calls,0)
})
test('night: change between input and click invalidates draft',()=>{
 const rows=[out('Olá!'),inc('Já solicitei a amostra.')]
 const io=setup(rows,false,{changeBeforeSend:true});io.round([{n,rows}])
 a.ok(io.metrics().inputCount);a.equal(io.metrics().clicks,0)
})
test('night: default dispatch uses no model for a known local rule',()=>{
 const rows=[out('Como vai a parceria?'),inc('Qual a comissão?')]
 const io=simulator({model:true,draftPolicy:null});io.round([{n,rows}])
 a.equal(io.metrics().calls,0);a.equal(io.metrics().clicks,1)
})
test('status first, verified stats next round even with empty inbox, then stop',()=>{
 const rows=[out('Aqui vai o brief '+url),inc('Solicitei a amostra, pode ver se chegou?')]
 const io=setup(rows,true,{hideOutbound:true})
 let r=io.round([{n,rows}]);a.equal(r.events[0].status,'sent');a.match(io.drafts[0].pt,/em análise/)
 rows.push(out(io.drafts[0].pt,'22:00'))
 r=io.round([{n,rows}]);a.equal(r.events[0]?.status,'sent',r.events[0]?.error||r.events[0]?.reason||'no feedback')
 a.equal(r.events[0].officialFeedback,3)
 rows.push(out(io.drafts[1].pt,'22:00'));io.round([{n,rows}])
 a.equal(io.metrics().clicks,2);a.equal(io.metrics().calls,0)
})
test('compound application with a new concrete idea advances without re-asking',()=>{
 const rows=[out('Pense na escada de 3,8 m.'),{...inc('Solicitei a amostra e vou gravar um vídeo mostrando como guardar a escada na garagem.'),time:'Yesterday, 12:34 PM'}]
 const io=setup(rows);const r=io.round([{n,rows}])
 a.equal(r.events[0].status,'sent',r.events[0].reason)
 a.ok(io.drafts[0].pt.includes(url));a.ok(!io.drafts[0].pt.includes('?'))
})
test('account-matched feedback cannot be replayed after a click without a receipt',()=>{
 const rows=[out('Aqui vai o brief '+url),inc('Já solicitei a amostra.')]
 const io=setup(rows,true,{failClick:true})
 a.equal(io.round([{n,rows}]).events[0].status,'uncertain')
 a.equal(io.round([{n,rows}]).events[0].status,'uncertain')
 a.equal(io.metrics().clicks,1)
})
test('scoped follow-up binds prior receipt and excludes unrelated inbox names',()=>{
 const q='Como você quer mostrar a escada no vídeo?',at=new Date(Date.now()-72*3600000).toISOString()
 const time=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date(Date.now()-75*3600000).getUTCDay()]+', 00:01'
 const rows=[out('Aqui vai o brief '+url),inc('Pedi a escada de 3,8 m'),out(q,time)]
 const io=setup(rows,false,{hideOutbound:true,oldState:{orig:{handle:n,status:'sent',reply:q,at}}})
 const scope=new Map([[n,{n,digest:require('./reliability.cjs').digest(q),track:id,at}]])
 const others=[{n,rows},{n:'elsewhere',rows:[out('Olá'),inc('Obrigado!')]}]
 const r=io.round(others,null,scope);a.equal(r.events.length,1);a.equal(r.events[0].name,n);a.equal(r.events[0].status,'sent')
 io.round(others,null,scope);a.equal(io.metrics().clicks,1);a.equal(io.metrics().calls,0)
})
