'use strict'
const {test}=require('node:test'),a=require('node:assert/strict')
const mod=()=>require('./next-action.cjs')
const {valid}=require('./inbox.cjs'),g=require('./creator-guide.cjs')
const now=Date.now(),at=new Date(now-3600000).toISOString(),n='test.local',sku='BXG-3.8-D'
const out=body=>({side:'out',body}),inc=body=>({side:'in',body})
const all={'当款待审核':true,'无冲突或暂停':true,'实质双向交流':true,'型号适配':true,'当款 Brief':true,'具体拍法':true}
function fixture(missing={},v={}){
 const t={sku,id:'track',pid:'1',stage:'待审核',checks:{...all,...missing},values:v,routes:[]}
 const videos=[1,2,3].map(i=>{const id='730000000000000000'+i;return {id,commerceRank:i,url:'https://www.tiktok.com/@'+n+'/video/'+id,title:'Furadeira',plays:1570000+i,likeCount:32+i}})
 return {n,tracks:[t],samples:[{sku,pid:'1',stage:'待审核'}],workflow:{},thread:{full:true,rows:[out('Olá!'),inc('Já solicitei a amostra.')]},creatorDetail:{n,schema:2,at,videos,cooperation:{预计发布率:'22.5%'}}}
}
test('status answer advances to exact Brief even after a prior question',()=>{
 const p=fixture({'当款 Brief':false,'具体拍法':false})
 p.thread.rows=[out('Você pediu o modelo de 3,8 m?'),inc('Solicitei a amostra, pode ver se chegou?')]
 const x=mod().plan(p,{now,status:'Vi o pedido em análise.'})
 a.match(x.reply,/em análise/);a.ok(g.safe(g.attach(x.reply,x.guide,valid),x.guide,valid));a.ok(x.guide.url.endsWith('/inox-38/'))
})
test('reviewed product names allow the standalone term 3D, not arbitrary numbers',()=>{
 const p=fixture()
 const v=p.creatorDetail.videos[0]
 v.checkedType={n,pt:'bico de impressora 3D'}
 a.ok(mod().facts(p,p.tracks[0],now).complete)
 a.match(mod().plan(p,{now}).reply,/impressora 3D/)
 for(const label of ['impressora 13D','bico 43','3Dispositivo','modelo3D']){
  v.checkedType.pt=label
  a.ok(!mod().facts(p,p.tracks[0],now).complete)
 }
})
test('official top three and low rate: bounded, only exact creator URLs, no repeat',()=>{
 const p=fixture();p.tracks[0].routes=['账号达标']
 const x=mod().plan(p,{now})
 a.ok(x.reply.length<=390);a.ok(mod().safe(x.reply,p,x,valid));a.equal(x.reply.match(/https:/g).length,3)
 a.match(x.reply,/22,5%/);a.ok(!x.reply.includes('?'));a.ok(!valid(x.reply))
 a.ok(!mod().safe(x.reply.replace(n,'another'),p,x,valid))
 p.thread.rows.push(out(x.reply),inc('Ok!'));a.ok(!mod().plan(p,{now}))
})
test('seller of extension ladders needs numeric evidence only, never repeat a sales question',()=>{
 const p=fixture()
 p.creatorDetail.cooperation.预计发布率='92%'
 p.thread.rows=[out('Qual escada?'),inc('Prefiro a escada inox, já vendo a extensiva mas quero começar com a articulada.'),out('Que tal mostrar duas tarefas?'),inc('Perfeito!')]
 const x=mod().plan(p,{now})
 a.match(x.reply,/números de vendas da extensiva/)
 a.doesNotMatch(x.reply,/Tem vídeo|Tem vendas|Tem .* ou vendas/)
 a.ok(x.reply.length<=390&&mod().safe(x.reply,p,x,valid))
 p.thread.rows.push(out(x.reply),inc('Vou separar os dados.'))
 a.ok(!mod().plan(p,{now}))
 p.thread.rows.splice(-2)
 p.thread.rows.push(out('Quantas unidades da extensiva você vendeu?'),inc('Vou olhar.'))
 a.doesNotMatch(mod().plan(p,{now})?.reply||'',/\?/)
 p.thread.rows.splice(-2)
 p.thread.rows[1]=inc('Ainda não vendo a extensiva.')
 a.doesNotMatch(mod().plan(p,{now})?.reply||'',/vendas da extensiva/)
})
test('checked detail allows only missing evidence, no asking twice',()=>{
 const p=fixture({}, {无同类视频:true})
 const x=mod().plan(p,{now});a.equal(x.step,'索取本人作品')
 p.thread.rows.unshift(inc('https://vt.tiktok.com/xxx/'));a.ok(!mod().plan(p,{now})?.reply?.includes('?'))
 p.creatorDetail.n='another';a.ok(!mod().plan(p,{now}))
})
test('three long official URLs keep the missing evidence question and the supervisor context',()=>{
 const p=fixture(),name='test.abcdefghijklmn'
 p.n=p.creatorDetail.n=name
 p.creatorDetail.cooperation.预计发布率='90%'
 p.creatorDetail.videos.forEach((v,i)=>{
  v.url=v.url.replace('@'+n+'/', '@'+name+'/')
  v.checkedType={n:name,pt:i===2?'máquina de solda':'iscas em bolas'}
  v.plays=30500-i
  v.likeCount=i?80:112
 })
 const x=mod().plan(p,{now})
 a.equal(x.step,'询问同类经历')
 a.match(x.reply,/supervisão/i)
 a.match(x.reply,/escadas.*\?$/)
 a.ok(x.reply.length<=390&&mod().safe(x.reply,p,x,valid))
 for(const v of p.creatorDetail.videos)a.ok(x.reply.includes(v.url))
 a.equal(x.finishFeedback,false)
 p.thread.rows.push(out(x.reply),inc('Ok'))
 a.ok(!mod().plan(p,{now})?.reply?.includes('?'))
})
test('48h cycle requires confirmed question, complete history and no newer reply',()=>{
 const p=fixture({'具体拍法':false}),q='Como você quer mostrar a escada no vídeo?'
 p.thread.rows.push(out(q));p.workflow={waiting:true,due:true}
 const e={handle:n,status:'sent',reply:q,at:new Date(now-48*3600000).toISOString()}
 a.ok(mod().continuation(p,e,now));a.ok(!mod().continuation(p,e,now-1))
 a.ok(!mod().continuation(p,{...e,status:'uncertain'},now))
 p.thread.rows.push(inc('Vou gravar amanhã'));a.ok(!mod().continuation(p,e,now))
})
test('deterministic replies default to local, unknown stays semantic',()=>{
 const x={action:'reply',reply:'Obrigada pela parceria!'}
 a.equal(mod().dispatch(x,undefined,valid),x);a.ok(!mod().dispatch(null,undefined,valid))
 a.ok(!mod().dispatch({...x,reply:'https://example.org'},undefined,valid))
})
test('SKU separation, no model re-question, no mixing Brief URLs',()=>{
 const p=fixture({'当款 Brief':false,'具体拍法':false})
 p.tracks.push({...p.tracks[0],sku:'IPAD-PINK-3',pid:'2',id:'second',checks:{...all,型号适配:false,'当款 Brief':false}})
 p.thread.rows.push(inc('Quero a escada de inox de 3,8 m'))
 a.match(mod().plan(p).guide.url,/inox-38/)
 p.thread.rows.push(inc('O iPad rosa'));a.equal(mod().plan(p).step,'核对型号')
 p.thread.rows.unshift(out('Qual o modelo do seu iPad?'))
 a.equal(mod().plan(p),undefined)
 p.thread.rows.push(inc('Quero a escada de 5,6 m'));a.equal(mod().plan(p),undefined)
})
test('zero commerce, stale/missing facts, known related video below 100, no extra question',()=>{
 const p=fixture()
 p.creatorDetail.videos[0].title='Escada de inox'
 a.equal(mod().plan(p).reply.includes('?'),false)
 p.creatorDetail.cooperation.预计发布率='30%';a.ok(!mod().plan(p).notice)
 p.creatorDetail.videos[0].plays=null;a.ok(!mod().plan(p))
 p.creatorDetail.videos=[];p.creatorDetail.commerce={视频数:'0'}
 a.equal(mod().plan(p).step,'询问同类经历')
 p.creatorDetail.at=new Date(now-86400000).toISOString();a.ok(!mod().plan(p,{now}))
})
test('unverified link, pending upload or previous request cannot become a duplicate request',()=>{
 for(const row of [inc('https://vt.tiktok.com/foo'),out('Pode me mandar o link?'),{...inc(''),pics:['image']}]){
  const p=fixture()
  p.thread.rows.unshift(row);a.ok(!mod().plan(p).reply.includes('?'))
  a.ok(!mod().mayRequest(p,'Pode me enviar o link de um vídeo seu?'))
 }
})
test('no reminder on conflict, no contact, shipping, missing history, draft, repeated reminder or no verified receipt',()=>{
 const p=fixture({'具体拍法':false}),q='Como vai mostrar a escada?'
 p.workflow={waiting:true,due:true}
 p.thread.rows.push(out(q))
 const e={handle:n,status:'sent',reply:q,at:new Date(now-50*3600000)}
 for(const change of [{thread:{...p.thread,full:false}},{thread:{...p.thread,draft:'x'}},{reviewHold:true},{workflow:{...p.workflow,life:'运输中'}},{workflow:{...p.workflow,conflict:true}},{workflow:{...p.workflow,reminded:true}}]){
  a.ok(!mod().continuation({...p,...change},e,now))
 }
 a.equal(mod().queue([p],{e,pending:{handle:n,status:'uncertain'}},[],now).length,0)
 a.equal(mod().queue([p],{e},[n],now).length,0)
 p.thread.rows.splice(-1,0,inc('Não tenho interesse'));a.ok(!mod().continuation(p,e,now))
})
test('expiry closes the pending route, independently from age of previous evidence',()=>{
 const p=fixture(),s=p.samples[0]
 s.expiresAt=now-1
 require('./product-track.cjs').attach([p],{},{},now)
 a.equal(p.tracks[0].checks.当款待审核,false)
 a.equal(mod().actionFor(p.tracks[0],p),'申请过期')
 a.ok(!mod().plan(p))
})
test('readback for an interrupted outgoing follow-up binds the exact store, parent and recipient',()=>{
 const r=require('./reliability.cjs'),cfg={shop:'s',store:'1'},parent={...out('Qual modelo?'),platformId:'10'},reply='Oi! Passando só pra retomar.'
 const intent={...r.plan(cfg,n,{msgs:[parent]},'follow:'+r.digest([n,parent.body])),draftHash:r.digest(reply)}
 const record={intent,handle:n,reply}
 const v={shop:'s',msgs:[parent,out(reply),inc('ok')]}
 a.ok(r.priorConfirmed(cfg,n,v,record))
 a.ok(!r.priorConfirmed(cfg,'else',v,record))
 a.ok(!r.priorConfirmed(cfg,n,{...v,shop:'x'},record))
 a.ok(!r.priorConfirmed(cfg,n,{...v,msgs:[{...parent,platformId:'11'},out(reply)]},record))
 a.throws(()=>r.plan(cfg,n,{msgs:[parent]}))
})

