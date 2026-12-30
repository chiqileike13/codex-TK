'use strict'
const {test}=require('node:test'), assert=require('node:assert/strict')
const {digest}=require('./reliability.cjs'),G=require('./creator-guide.cjs'),S=require('./selected-follow.cjs'),I=require('./sample-invite.cjs')
function fixture(){
 const n='sample_actor',sku='BXG-3.2-B',now=Date.now()
 const prior={handle:n,reply:'😊💛',status:'sent',at:new Date(now-1000).toISOString(),intent:{thread:'t1',id:'second',inbound:'in2',draftHash:digest('😊💛')}}
 const state={a:{...prior,at:new Date(now-86400000).toISOString(),intent:{...prior.intent,id:'first',inbound:'in1'}},b:prior}
 const rows=[{side:'out',body:'Escada de 3,8 m. '+G.urls.find(u=>u.endsWith('/inox-38/'))},{side:'in',body:'Obrigada'},{side:'out',body:'😊💛'},{side:'in',body:'Pedi a de 3,2 m'},{side:'out',body:'😊💛'}]
 const t={sku,pid:'p',stage:'待审核',id:'s',expiresAt:now+500000,checks:{当款待审核:true,无冲突或暂停:true,实质双向交流:true,型号适配:true,'当款 Brief':false,具体拍法:true},values:{},routes:[]}
 const p={n,thread:{n,full:true,rows},tracks:[t],samples:[{pid:'p',sku,application:'a',stage:'待审核'}],workflow:{}}
 const d={kind:'brief',sku,reason:'当款参考',reply:'Aqui vai o guia da escada de inox de 3,2 m.'}
 return {n,now,p,t,prior,state,d}
}
test('two identical acknowledgements from distinct verified inbound turns still permit a single missing reference',()=>{
 const {p,state,d,now}=fixture()
 const x=S.prepare(p,state,d,now)
 assert.ok(x?.action.guide)
 assert.ok(S.recheck(p,x,state,now))
 for(const bad of [{...state,a:undefined},{...state,a:{...state.a,intent:state.b.intent}},{...state,b:{...state.b,status:'uncertain'}}])assert.ok(!S.prepare(p,bad,d,now))
 p.thread.rows.push({side:'in',body:'Ok'})
 assert.ok(!S.recheck(p,x,state,now))
})
test('targeted guidance recognizes accepted shooting proposals and sample requests without interpreting items as orders',()=>{
 for(const body of ['Adoraria, gravaria ao lado de uma árvore','Eu iria fazer o vídeo na frente do portão','Me envia uma amostra grátis e eu divulgo a escada']){
  const {p,n,now}=fixture()
  p.samples=[];p.tracks=[];p.thread.rows=[{side:'out',body:'Que tal mostrar a escada?'},{side:'in',body},{side:'out',body:'Gostei da ideia!'}]
  const lookup={n,tab:'全部',at:new Date(now-4000).toISOString(),loaded:true,empty:true,candidates:0,hit:false}
  const a=I.action(p,lookup,now,{selected:true})
  assert.equal(a?.sampleStep,'first')
  assert.ok(!I.action(p,lookup,now,{selected:true,prior:[a.reply]}))
  assert.ok(!I.action(p,{...lookup,loaded:false},now,{selected:true}))
  p.thread.rows.splice(2,0,{side:'in',body:'Já fiz o pedido.'})
  assert.ok(!I.action(p,lookup,now,{selected:true}))
 }
})
test('manual delivery guard validates the current product and prior variants',()=>{
 const {t,p}=fixture(),url=G.urls.find(x=>x.endsWith('/'+G.key(t.sku)+'/'))
 const guard=require('./manual.cjs').allowReference
 assert.ok(guard(p,t.sku,url,[]))
 assert.ok(!guard(p,t.sku,url,[url.slice(0,-1)+'-b/']))
 assert.ok(!guard(p,'BXG-3.8-B',G.urls.find(x=>x.endsWith('/inox-38/')),[]))
 t.materialPending=true
 assert.ok(!guard(p,t.sku,url,[]))
})

test('a courtesy greeting is not an outstanding request, a real second question is',()=>{
 const {p}=fixture(),msg=p.thread.rows.at(-1)
 msg.body='Olá! Tudo bem, e você? Gostei da ideia de mostrar a montagem!'
 require('./workflow-view.cjs').classify(p)
 assert.equal(p.workflow.waiting,false)
 msg.body+=' Pode mandar um exemplo?'
 require('./workflow-view.cjs').classify(p)
 assert.equal(p.workflow.waiting,true)
})
test('a gate as a background is distinct from a request to climb onto a roof',()=>{
 const {p}=fixture();p.tracks=[];p.samples=[]
 p.thread.rows=[{side:'out',body:'Vamos mostrar a escada?'},{side:'in',body:'Eu iria fazer o vídeo em frente ao portão, onde tem o telhado do portão.'},{side:'out',body:'Gostei da ideia!'}]
 assert.equal(I.intent(p,{selected:true})?.kind,'first')
 p.thread.rows[1].body='Eu iria fazer o vídeo em cima do telhado do portão.'
 assert.ok(!I.intent(p,{selected:true}))
})
test('named review only cites two verified works, never asserts a complete list or repeats requests',()=>{
 const {p,t,n,now}=fixture(),N=require('./next-action.cjs')
 p.thread.rows=p.thread.rows.slice(1)
 t.checks['当款 Brief']=true;t.values.无同类视频=true
 const videos=[1,2].map(i=>({commerceRank:i,id:'730000000000000000'+i,url:'https://www.tiktok.com/@'+n+'/video/730000000000000000'+i,plays:201-i,likeCount:3+i,title:'Furadeira'}))
 p.creatorDetail={n,schema:2,at:new Date(now-6000).toISOString(),commerce:{视频数:5},videos}
 const opt={now,verifiedPair:videos.map(v=>v.id)}
 assert.ok(!N.plan(p,{now}))
 const action=N.plan(p,opt)
 assert.equal(action?.urls.length,2)
 assert.ok(N.safe(action.reply,p,action,require('./inbox.cjs').valid,now))
 assert.ok(!/top/i.test(action.reply))
 p.thread.rows.push({side:'out',body:'Pode mandar um vídeo seu de outro produto?'})
 assert.ok(!N.plan(p,opt))
 p.thread.rows.pop();videos[1].url=videos[0].url
 assert.ok(!N.plan(p,opt))
})

test('phone-only after both device checks closes the cases without a repeated question',()=>{
 const route=require('./local-first.cjs').route,rows=[{side:'in',body:'Não tenho iPad'},{side:'out',body:'Você tem um MacBook Neo A3404?'},{side:'in',body:'Só tenho iPhone'}]
 const result=route(rows)
 assert.equal(result?.action,'reply')
 assert.ok(result.reply.includes('iPhone')&&!result.reply.includes('?'))
 assert.ok(!route(rows,{applied:true})?.reply)
 assert.ok(!route(rows.slice(1))?.reply?.includes('iPhone'))
})

test('explicit supplemental reference is bound to exactly one missing application, after a verified distinct follow-up',()=>{
 const {p,n,now,t,state}=fixture(),x=p.samples[0]
 const url=G.urls.find(u=>u.endsWith('/inox-38/'))
 x.application='1111111111111111111';x.skuId='2222222222222222222';x.n=n
 const other={...t,id:'s2',sku:'BXG-3.8-A',pid:'p2',checks:{...t.checks,'当款 Brief':true}}
 p.tracks.push(other)
 p.samples.push({...x,sku:other.sku,application:'3333333333333333333',pid:'p2'})
 p.thread.rows=[{side:'out',body:'Veja '+url},{side:'in',body:'Quero uma escada'},{side:'out',body:'Adorei a ideia!'}]
 const d={kind:'brief',sku:t.sku,application:x.application,reason:'有明确待审款，单独补缺',reply:'Aqui está o guia da escada de inox de 3,2 m.'}
 const prior={handle:n,status:'sent',reply:'Adorei a ideia!',at:new Date(now-4000).toISOString()}
 const s={a:prior}
 assert.ok(!S.prepare(p,s,{...d,application:'wrong'},now))
 assert.ok(S.prepare(p,s,d,now))
 const feedback='A pedido da supervisão, conferi seu top (views/curtidas): 180/7.'
 p.thread.rows.push({side:'out',body:feedback})
 s.b={...prior,reply:feedback,at:new Date(now-1000).toISOString()}
 assert.ok(!S.prepare(p,s,d,now))
 s.b.intent={part:'follow:'+digest([n,prior.reply]),draftHash:digest(feedback)}
 const job=S.prepare(p,s,d,now)
 assert.ok(job)
 const display='Example shop\n'+prior.reply
 s.b.intent.part='follow:'+digest([n,display])
 assert.ok(!S.prepare(p,s,d,now))
 assert.ok(S.prepare(p,s,{...d,priorDisplay:display},now))
 assert.ok(!S.prepare(p,s,{...d,priorDisplay:'other'},now))
 s.b.intent.part='follow:'+digest([n,prior.reply])
 x.application='4444444444444444444'
 assert.ok(!S.recheck(p,job,s,now))
 x.application=d.application
 assert.ok(!S.prepare(p,s,{...d,reply:'Aqui está o guia da escada de inox de 3,8 m.'},now))
 assert.ok(!S.prepare(p,s,{...d,reply:d.reply+' Pode confirmar?'},now))
 other.checks['当款 Brief']=false
 assert.ok(!S.prepare(p,s,d,now))
})
test('named example for an unspecific daily use idea never reopens a confirmed plan',()=>{
 const {p,n,now,t}=fixture()
 p.thread.rows=[{side:'out',body:'Em que situação usaria a escada?'},{side:'in',body:'Pensei em uma situação do cotidiano.'},{side:'out',body:'Que bom!'}]
 t.checks['当款 Brief']=true;t.checks.具体拍法=false
 const s={a:{handle:n,status:'sent',reply:'Que bom!',at:new Date(now-60000).toISOString()}}
 const d={kind:'scene',sku:t.sku,reason:'仅提供新示例'}
 const job=S.prepare(p,s,d,now)
 assert.ok(job&&!job.action.reply.includes('?'))
 t.checks.具体拍法=true
 assert.ok(!S.recheck(p,job,s,now))
})
test('live reply can compare two verified inox requests and include only the one unseen guide',()=>{
 const {p,t,n}=fixture(),url=G.urls.find(x=>x.endsWith('/'+G.key(t.sku)+'/'))
 const guard=require('./manual.cjs').allowReference
 const application='1111111111111111111'
 Object.assign(p.samples[0],{n,application,skuId:'a'})
 p.samples.push({...p.samples[0],sku:'BXG-3.8-B',pid:'q',application:'2222222222222222222',skuId:'b'})
 const other={...t,sku:'BXG-3.8-B',pid:'q',id:'s2',checks:{...t.checks,'当款 Brief':true}}
 p.tracks.push(other)
 p.thread.rows=[p.thread.rows[0],{side:'in',body:'Queria a amostra para limpar as janelas.'}]
 const proof={application,reply:'Quer mostrar a escada de inox de 3,2 m ou de 3,8 m? Segue o guia de 3,2 m.'}
 assert.ok(guard(p,t.sku,url,[],proof))
 for(const bad of [undefined,{...proof,application:p.samples[1].application},{...proof,reply:'A de 3,2 m.'}])assert.ok(!guard(p,t.sku,url,[],bad))
 assert.ok(!guard(p,t.sku,url,[url],proof))
 other.checks['当款 Brief']=false
 assert.ok(!guard(p,t.sku,url,[],proof))
 other.checks['当款 Brief']=true
 p.thread.rows.push({side:'in',body:'Quero a escada de 3,8 m'})
 assert.ok(!guard(p,t.sku,url,[],proof))
})
test('final live duplicate check is bound to the actual guide track, even if a different size is primary',()=>{
 const {p,t}=fixture(),old={...t,id:'primary',sku:'BXG-3.8-B'}
 const seen=require('./manual.cjs').referenceBlocked
 const url=G.urls.find(x=>x.endsWith('/'+G.key(t.sku)+'/')),rows=[p.thread.rows[0]]
 p.tracks.unshift(old)
 assert.equal(seen(p,t.id,url,rows),false)
 assert.equal(seen(p,old.id,url,rows),true)
 assert.equal(seen(p,'unknown',url,rows),true)
 assert.equal(seen(p,t.id,url,[...rows,{side:'out',body:url}]),true)
 assert.equal(seen(p,undefined,url,[{side:'out',body:url}]),true)
 assert.equal(seen(p,undefined,url,rows),false)
})
