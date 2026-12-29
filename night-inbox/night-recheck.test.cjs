const test=require('node:test'),assert=require('node:assert/strict')
const im=require('./im-start.cjs'),stage=require('./offline-stage.cjs')
test('a thanks after the verified safety response can close without resuming the underlying product',()=>{
 const a=require('./inbox-ack.cjs'),body=a.templates.safe
 const d={boundary:'close',reply:'😊💛',id:'k'},m=[{side:'out',body},{side:'in',body:'Ok, obrigado'}]
 assert.ok(a.limited(d,['反复涉及危险演示'],m))
 assert.ok(!a.limited(d,['禁止联系'],m))
 assert.ok(!a.limited(d,['反复涉及危险演示'],[{side:'out',body:'Olá!'},m.at(-1)]))
 assert.ok(!a.limited(d,['反复涉及危险演示'],[m[0],{side:'in',body:'Posso subir no telhado?'}]))
})
test('only explicit conflicts enter human review; pending context stays with the program',()=>{
 const owner=require('./routing.cjs').owner
 assert.equal(owner({status:'manual',reason:'尚需补全会话信息'}),'system')
 assert.equal(owner({status:'manual',reason:'样品审批权限冲突'}),'human')
})
test('courtesy does not overshadow a reply to the shop question, or a refusal',()=>{
 const {closing}=require('./inbox-ack.cjs')
 assert.ok(!closing([{side:'out',body:'Pode gravar?'},{side:'in',body:'Ok'}]))
 assert.ok(!closing([{side:'in',body:'Por favor não me procure mais'},{side:'in',body:'👍'}]))
 assert.ok(!closing([{side:'in',body:'💛',image:true,pics:['unverified']}]))
})
test('night answers showcase, link and emoji once, without turning a second message into another send',()=>{
 const sim=require('./patrol-sim.cjs').simulator({model:true})
 const turns=['商品已添加到橱窗','https://vt.tiktok.com/abc/','😊','Obrigada. Estou aguardando','Que maravilha, já estou super ansioso pra ela chegar e começar a divulgar'].map((body,i)=>({n:'ack'+i,rows:[{side:'out',body:'Até logo!'},{side:'in',body}]}))
 const r=sim.round(turns)
 assert.deepEqual(Array.from(r.events,x=>x.status),turns.map(()=> 'sent'))
 sim.round(turns)
 assert.equal(sim.metrics().clicks,5)
 assert.equal(sim.metrics().calls,0)
})
test('closing must preserve messages behind the last shelf notification or sticker',()=>{
 const {closing}=require('./inbox-ack.cjs')
 assert.ok(!closing([{side:'in',body:'Quero uma parceria'},{side:'in',body:'商品已添加到橱窗'}]))
 assert.ok(!closing([{side:'in',body:'Não'},{side:'in',body:'😊'}]))
 assert.ok(!closing([{side:'in',body:'Não quero mais receber mensagens'}]))
})
test('historic draft-only rows retire once without changing new instructions or conflict receipts',()=>{
 const r=require('./review.cjs'),s={batches:[{id:'old',rows:[{}, {ruleConflict:true},{receipt:'ok'},{at:'2026-12-25T00:00:00Z'}].map((v,i)=>({handle:'h'+i,at:'2026-12-24T10:00:00Z',status:'hold',draftOnly:true,...v}))}]}
 assert.deepEqual(r.retireLegacy(s),['h0'])
 assert.deepEqual(r.retireLegacy(s),[])
 assert.deepEqual([0,1,2,3].map(i=>r.held(s,'h'+i)),[false,true,true,true])
})
test('courtesy only for a clear closing turn or showcase. never replace an open question',()=>{
 const ack=require('./inbox-ack.cjs').closing
 const run=(...a)=>ack(a.map(body=>({side:'in',body})))
 for(const t of ['👍','Muito obrigada!','Tá bom muito obgda','商品已添加到橱窗','Obrigada. Estou aguardando'])assert.ok(run(t))
 for(const t of ['obrigada, como faço?', 'não me mande mais mensagens', 'https://x.test','[图片]'])assert.ok(!run(t))
 assert.ok(!run('Quando chega?', '💛'))
 assert.ok(!ack([{side:'out',body:'💛'}]))
})
test('conflict acknowledgements require the fixed reply, scope and exact reason, and never override no-contact',()=>{
 const {limited,templates}=require('./inbox-ack.cjs')
 const d={boundary:'safe',reply:templates.safe,id:'k'}
 assert.ok(limited(d,['反复涉及危险演示']))
 assert.ok(!limited({...d,reply:'Other'},['反复涉及危险演示']))
 assert.ok(!limited(d,['反复涉及危险演示','暂停联系']))
 assert.ok(!limited(d,['型号不符']))
})
test('free-form screenshot and sales evidence reasons stay in system processing unless an actual conflict exists',()=>{
 const owner=require('./routing.cjs').owner
 const decide=reason=>owner({status:'manual',reason})
 assert.equal(decide('达人已提供十二月销售补证线索，图片内容待人工核实，不重复索取。'),'system')
 assert.equal(decide('已提供作品，但身份归属不明，图片内容待人工核实'),'human')
 assert.equal(decide('达人已提供截图，不过型号不符，待人工核实'),'human')
 assert.equal(decide('申请七天后消失，缺少对应申请记录，需人工核查。'),'human')
})
test('a failed validation can be redrafted once, never resurrect sent or receipt-pending messages',()=>{
 const tools=require('./patrol-tools.cjs')
 const old={status:'manual',reason:'草稿未通过发送校验，待重新判断',at:new Date(0).toISOString(),evidence:'e'}
 assert.equal(tools.redraft(old,'e',600001),true)
 assert.equal(tools.redraft(old,'e',10),false)
 for(const patch of [{retriedEvidence:'e'},{status:'sent'},{status:'pending'},{status:'uncertain'},{reason:'资料冲突'}])assert.equal(tools.redraft({...old,...patch},'e',600001),false)
})
test('system checks remain distinct from real review queue',()=>{
 const rt=require('./routing.cjs')
 const rows=[{name:'a',owner:'system',status:'manual'},{name:'b',owner:'human',status:'manual'}]
 assert.deepEqual(rt.queue(rows,{}).map(e=>e.name),['b'])
})
test('routine evidence and delivery uncertainty stay on system queue, hard conflicts stay visible',()=>{
 const rt=require('./routing.cjs')
 const regular={status:'manual',reason:'先核官方电商视频前三及已收作品，按达人详情草稿复核后再问同类链接'}
 assert.equal(rt.owner(regular),'system')
 assert.equal(rt.owner({status:'uncertain'}),'system')
 assert.equal(rt.owner({...regular,reason:'图片需结合原图复查，型号冲突'}),'human')
 assert.equal(rt.owner({status:'held'}),'human')
 assert.equal(rt.owner({status:'sent'}),null)
 assert.equal(rt.owner({status:'manual',reason:'草稿未通过发送校验，待重新判断'}),'system')
})
test('only known promo notification after shop closing, never auto accept or follow link',()=>{
 const fn=require('./local-first.cjs').platformPromo
 const m=[{side:'out',body:'Respeito sua decisão e desejo muito sucesso nas lives de vocês!'},{side:'out',body:'💗'},{side:'in',body:'Para configurar a Oferta relâmpago de LIVE para criadores, abra o link. Você também pode acessar a página Promoções na Central do vendedor.'}]
 assert.equal(fn(m)?.action,'skip')
 m[2].body+=' Pode confirmar?'
 assert.ok(!fn(m))
})
test('explicit reviewed batches stage one account and validate while still open',()=>{
 const size=require('./offline-stage.cjs').chunkSize
 assert.equal(size(true,true,33),1)
 assert.equal(size(false,true,33),12)
 assert.equal(size(false,false,33),33)
})
test('read-only direct fallback binds exact shop, author and numeric ID after list click failure only',()=>{
 const fn=require('./routing.cjs').directRead
 const v={visible:true,br:true,shop:'br'},cid='1234567890123456789'
 const chat={...v,cid,top:'user',profile:'user',msgs:[{}],selected:['user']}
 let visits=0
 const br={get:()=>v,visitChat:url=>{visits++;assert.equal(new URL(url).searchParams.get('creator_id'),cid)},poll:ok=>{assert.ok(!ok({...chat,profile:'other'}));assert.ok(!ok({...chat,draft:'draft'}));assert.ok(ok(chat));return chat}}
 const p={n:'user',detail:'https://seller-br.tiktok.com/affiliate/creator/detail?cid='+cid+'&cname=user&shop_id=br'}
 assert.equal(fn(br,p,'user','br'),chat)
 for(const change of [{draft:'text'},{query:'name'},{shop:'other'}])assert.throws(()=>fn({...br,get:()=>({...v,...change})},p,'user','br'))
 assert.throws(()=>fn(br,p,'another','br'))
 assert.equal(visits,1)
})
test('verified evidence uses only matching author + link and never interprets a view count as likes',()=>{
 const answer=require('./local-first.cjs').resolveTurn
 const m=[{side:'out',body:'Pode compartilhar o link de um vídeo seu?'},{side:'in',body:'https://vt.tiktok.com/example/'}]
 const work={verified:true,author:'abc',original:m[1].body,likes:346,comments:56,product:'洗车泡沫壶',videoId:'7681763251536809224',canonical:'https://www.tiktok.com/@abc/video/7681763251536809224'}
 const get=w=>answer(m,{n:'abc',works:[w],samples:[],full:true})
 assert.match(get(work).reply,/346 curtidas/)
 for(const d of [{author:'other'},{likes:null},{original:'https://vt.tiktok.com/different/'},{verified:false}])assert.ok(!get({...work,...d}))
})
test('sample status and live questions use only narrowly matched requests, never assume approval',()=>{
 const call=(body,stage='待审核',at=Date.now())=>require('./local-first.cjs').resolveTurn([{side:'out',body:'A supervisão avalia o pedido de amostra.'},{side:'in',body}],{n:'abc',samples:[{stage,n:'abc'}],full:true,at})
 assert.match(call('Vc aprovou?').reply,/em análise/)
 assert.ok(!call('Vc aprovou?','待发货'))
 assert.ok(!call('Vc aprovou?','待审核',0))
 assert.match(call('Pode fazer live também do produto?').reply,/campanha/)
 assert.ok(!call('Pode fazer live também do produto e subir no telhado?'))
})
test('photo only handoff restricted to a verified sticker or real sales evidence',()=>{
 const fn=require('./local-first.cjs').resolveTurn
 const opt={n:'abc',samples:[],full:true,shots:[{rows:[['套装',17,'1K']],source:'/chat-media/file'}]}
 const m=[{side:'out',body:'Pode mandar um print das vendas?'},{side:'in',image:true,body:'',pics:['a']}]
 assert.ok(!fn(m,opt))
 assert.ok(fn(m,{...opt,sources:['/chat-media/file']}).reply.includes('17'))
 assert.ok(!fn(m,{...opt,sources:['/chat-media/file'],full:false}))
})
test('read recovery only for transient opening failures and unchanged identity',()=>{
 const retry=require('./routing.cjs').retryRead
 let calls=0,repairs=0
 assert.equal(retry(()=>{if(++calls<3)throw Error('cli-page-click');return 'ready'},()=>repairs++),'ready')
 assert.equal(repairs,2)
 assert.throws(()=>retry(()=>{throw Error('wrong-shop')},()=>repairs++),/wrong-shop/)
 assert.equal(repairs,2)
})
test('retry incomplete slots before old manual cases without overriding new messages',()=>{
 const priority=require('./routing.cjs').readOrder
 const rows=[{name:'c'},{name:'b'},{name:'a'},{name:'d',unread:true}]
 const previous={handles:['a','b','c'],events:[{name:'c',status:'manual'},{name:'a',status:'read-error'}]}
 assert.deepEqual(rows.sort(priority(previous)).map(x=>x.name),['d','b','a','c'])
})
test('known photo sticker closes only that last turn after shop reply',()=>{
 const sticker=require('./patrol-tools.cjs').sticker
 assert.ok(sticker([{side:'out'},{side:'in',time:'Tuesday, 11:56 AM',body:'Tuesday, 11:56 AM',image:true,pics:['a']}],'猫咪表情 · 已核图，无文字问题'))
})
test('no ladder yet, one confirmed current SKU among pending, no repeated general evidence request',()=>{
 const ask=require('./patrol-tools.cjs').otherExample
 const p={n:'abc',fans:4000,avg:0,tracks:['BXG-3.8-B','BXG-3.2-B'].map((sku,i)=>({sku,stage:'待审核',checks:{'当款 Brief':!i,'型号适配':!i,'具体拍法':!i},routes:[]}))}
 const d={n:'abc',schema:2,commerce:{视频数:'0'},videos:[]}
 const rows=[{side:'out',body:'Você já fez algum vídeo de escada? Se sim, pode me mostrar?'},{side:'in',body:'Bom dia, ainda não fiz por não ter a escada.'}]
 const ok=()=>ask(p,rows,d,'Pode me mandar o link de um vídeo seu de outro produto?')
 assert.ok(ok());rows.unshift({side:'out',body:'Tem algum vídeo seu de outro produto?'})
 assert.ok(!ok())
})
test('weekday photo timestamp still needs a unique matching image hash',()=>{
 const {digest,plan}=require('./reliability.cjs'),u='https://test.tiktokcdn.com/img'
 const t='Tuesday, 11:56 AM',a={msgs:[{side:'in',body:'modelo'},{side:'in',image:true,body:t,time:t,pics:[u]}]}
 assert.ok(plan({store:'s',shop:'b'},'abc',a,'1',digest(u)))
 assert.throws(()=>plan({store:'s',shop:'b'},'abc',a,'1',digest('other')))
})
test('arrival anticipation after verified notice is closure only, question remains open',()=>{
 const route=require('./local-first.cjs').noticeClosure
 const m=[{side:'out',body:'A equipe confirmou a aprovação da sua amostra da escada de inox de 3,8 m.'},{side:'in',body:'Que maravilha, já estou super ansioso pra ela chegar e começar a divulgar'}]
 assert.equal(route(m,[{stage:'待发货'}])?.action,'skip')
 assert.ok(!route(m,[{stage:'待审核'}]))
 m[1].body+=' quando chega?';assert.ok(!route(m,[{stage:'待发货'}]))
})
test('store bridge timeout retries only reads, wrong identity stops',()=>{
 const cfg={store:1,name:'shop',region:'巴西'},ok={storeId:1,storeName:'shop',platformName:'巴西'}
 let i=0
 im.verifyStore(()=>{if(!i++)throw Error('cli-store-list');return [ok]},cfg,()=>{},{})
 assert.equal(i,2)
 assert.throws(()=>im.verifyStore(()=>[{...ok,storeName:'bad'}],cfg,()=>{},{}),/store/)
})
test('hidden mid-capture recovers once and rechecks exact identity, never on draft or wrong chat',()=>{
 const v={br:true,shop:'br',top:'a',profile:'a',visible:false,selected:['a'],msgs:[{}]}
 let count=0
 const br={focus(){count++},get(){return {...v,visible:true}}}
 assert.equal(stage.completeIdentity(br,v,'a','br').visible,true)
 assert.equal(count,1)
 for(const bad of [{shop:'other'},{top:'b'},{draft:'text'},{fail:true},{selected:['b']}])assert.throws(()=>stage.completeIdentity(br,{...v,...bad},'a','br'))
 assert.equal(count,1)
 assert.throws(()=>stage.completeIdentity({...br,get:()=>({...v,visible:true,profile:'b'})},v,'a','br'))
})
test('fresh exact approved SKU wins over stale batch and cannot cross products',()=>{
 const x={n:'a',pid:'1',sku:'A',title:'T',stage:'待审核'},v={...x,at:'2026-01-02',stage:'待发货'}
 const apply=(s,c)=>stage.resolveSamples([s],{a:c},'2026-01-01')[0].stage
 assert.equal(apply(x,v),'待发货')
 for(const d of [{sku:'B'},{pid:'2'},{title:'X'},{at:'2025-01-01'}])assert.equal(apply(x,{...v,...d}),'待审核')
 assert.equal(apply({...x,stage:'已发货'},v),'已发货')
})
