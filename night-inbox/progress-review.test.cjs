'use strict'
const test=require('node:test'),a=require('node:assert/strict'),track=require('./product-track.cjs')
const intro='Escada de inox 3,8 m. https://anbiux-br.pages.dev/inox-38/'
const plan='Que tal mostrar como abrir, fechar e guardar a escada no chão, sem subir?'
function check(turns,skus=['BXG-3.8-B'],opts={},seed={}){
 const samples=skus.map((sku,i)=>({n:'case',sku,pid:String(i+1),stage:'待审核'}))
 const rows=turns.map(x=>({side:x[0]==='>'?'out':'in',body:x.slice(1)}))
 const p={n:'case',fans:100000,samples,thread:{full:true,rows},...opts}
 track.attach([p],{[track.key('case',samples[0])]:{values:seed}},{});return p.tracks
}
const scenario=['>'+intro,'<Quero a de 3,8 m','>'+plan,'<Siiim, ótima ideia! Farei vídeos dessa forma']
test('acceptance binds the preceding concrete example to only the chosen ladder',()=>{
 const [t,u]=check(scenario,['BXG-3.8-B','BXG-3.2-B'])
 a.ok(t.recommended);a.ok(!u.values.创意&&!u.values.型号&&!u.recommended)
})
test('a later follow-up cannot erase an accepted demonstration',()=>{
 const [t]=check(['>'+intro,'<Pode ser a 3.80','>Nossa prioridade é mostrar o espaço que ela ocupa fechada, filmando do chão.','<Ótimo. Farei dessa forma','>Tudo bem?','<Obrigado'])
 a.ok(t.recommended)
})
test('shop suggestions, conflicting measurements and unsafe ideas cannot qualify',()=>{
 for(const text of ['Obrigado','Não vou fazer isso','Quanto custa?','Aguardo','Vou subir no telhado da minha casa','Sim, mas prefiro a de 3,2 m'])a.ok(!check([...scenario.slice(0,-1),'<'+text])[0].recommended,text)
 a.ok(!check([...scenario,'<Desisti, não quero mais a parceria'])[0].recommended)
 a.ok(!check(scenario,undefined,{}, {创意:false})[0].recommended)
 a.ok(!check(scenario,['BXG-3.8-A','BXG-3.8-B']).some(t=>t.recommended))
})
test('a direct creator plan counts without repeating the shop wording',()=>{
 a.ok(check(['>'+intro,'<Topo sim, gravo no quintal com a escada recolhida e o corte abrindo até os 3,8 m, tudo do chão.'])[0].recommended)
})
test('commerce data wins across profile, score and recommendation, missing remains unknown',()=>{
 const values={创意:true,双向交流:true,型号:true}
 for(const [avg,pass] of [[0,false],[272,false],[1999,false],[2000,true],[null,false]]){
 const p={n:'case',avg:2235,creatorDetail:{n:'case',schema:2,commerce:{平均视频播放量:avg},all:{平均视频播放量:9999}}}
 const t=track.gate(p,{stage:'待审核',sku:'BXG-3.8-A',pid:'p',views:2500},values,{family:'梯子',brief:true},[],true,false)
 a.equal(t.recommended,pass)
 }
})
test('device compatibility and offer remain distinct across families',()=>{
 const [ipad,mac]=check(['>iPad https://anbiux-br.pages.dev/ipad-rosa-49463c/','<Tenho iPad A16, quero participar','>Que tal mostrar a capa virando suporte na mesa?','<Combinado, vou fazer assim!'],['IPAD-PINK-3','MAC-PINK-7'])
 a.ok(ipad.recommended);a.ok(!mac.recommended&&!mac.values.型号)
})

test('no sales idiom or platform card counts as physical evidence',()=>{
 a.ok(check([...scenario,'<Vou postar mais vídeos para escalar ainda mais'])[0].recommended)
 a.ok(!check([...scenario,'<Sim, subir em cima da casa e mostrar a escada compacta'])[0].recommended)
 a.ok(!check(['>'+intro,'<Sim gravo bastante conteúdo de ferramentas na obra'])[0].values.创意)
 a.ok(!check(['>Oi!','<Já consegui solicitar a amostra grátis da capa para o iPad A16'],['IPAD-PINK-3'])[0].values.型号)
})
test('a greeting and a question do not obscure an explicit commitment to a specified demonstration',()=>{
 const [t]=check(['>Escada de inox 3,8 m. '+plan+' '+intro,'<Oi, tudo bem? Adorei a sugestão! Assim que chegar começo a gravar seguindo essa linha!'])
 a.ok(t.recommended)
 a.ok(!check(['>'+intro,'>Você já vendeu escada? Que tal mostrar como guardar?', '<Sim'])[0].recommended)
 a.ok(!check(['>'+intro,'>Que tal mostrar como guardar? Você já vendeu escada?', '<Sim'])[0].values.创意)
})
test('a mismatched choice cannot inherit a plan from another size',()=>{
 a.ok(!check([...scenario,'<Prefiro a de 5,6 m'])[0].recommended)
 a.ok(!check(['>'+intro,'<Sim, prefiro a de 5,6 m','<Vou mostrar abrindo na obra'])[0].values.创意)
})

test('ground-only correction must be accepted, renewed risk overrides it again',()=>{
 const hazard='<Vou subir no telhado para gravar'
 const turns=[...scenario,hazard,'>Grave do chão, sem subir.']
 a.ok(!check(turns)[0].recommended)
 a.ok(check([...turns,'<Combinado!'])[0].recommended)
 a.ok(!check([...turns,'<Combinado!',hazard])[0].recommended)
})
test('known facts suppress only matching pending questions',()=>{
 const [t,u]=check(scenario,['BXG-3.8-B','BXG-3.2-B'])
 const {answered}=require('./progress-evidence.cjs')
 a.ok(answered([t,u],'Qual tamanho de escada você prefere?'))
 a.ok(answered([t],'Como você pretende gravar?'))
 a.ok(answered([t],'Já divulgou escadas?'))
 a.ok(!answered([t,u],'Como pretende mostrar a de 3,2 m?'))
 a.ok(!answered([t],'Tudo certo com a entrega?'))
})
test('unchanged sweeps skip, changed and empty batches replace previous derived rows, races retry',()=>{
 const {sweep}=require('./progress-sweep.cjs')
 let key=1,builds=0,writes=0,out,tracks=check(scenario)
 const run=()=>sweep({signature:()=>key,read:()=>out,write:v=>{writes++;out=v},build:()=>{
  builds++
  if(key===3)key=4
  return {people:[{n:'case',tracks}]}
 }})
 a.equal(run().recommended,1);a.ok(run().unchanged);a.equal(builds,1)
 key=2;tracks=check([...scenario,'<Desisti']);a.equal(run().recommended,0)
 key=3;tracks=[];a.equal(run().people,0);a.equal(builds,4);a.equal(writes,3)
 key=5;tracks=check(scenario);tracks.push(tracks[0]);a.throws(run,/duplicate/);a.equal(writes,3)
})

test('watch verified applications between snapshots until their own expiry or a newer list',()=>{
 const {pendingNames}=require('./progress-sweep.cjs')
 const now=Date.parse('2026-10-01T11:00:00Z'),before='2026-10-01T10:00:00Z'
 const sample={n:'case.b',stage:'待审核',title:'Escada 3.8 m',sku:'BXG-3.8-B',pid:'10000000000000001',
  skuId:'10000000000000002',application:'10000000000000003',at:'2026-10-01T10:30:00Z',expiresAt:now+1}
 const list=[{n:'case.a'},{n:'case.a'}],checks={'case.b':sample}
 a.deepEqual(pendingNames(list,before,checks,now),['case.a','case.b'])
 a.deepEqual(pendingNames(list,before,checks,now+1),['case.a'])
 a.deepEqual(pendingNames(list,sample.at,checks,now),['case.a'])
 a.deepEqual(pendingNames([],before,{'case.c':sample},now),[])
 a.deepEqual(pendingNames([],before,{'case.b':{...sample,application:''}},now),[])
 a.deepEqual(pendingNames([],before,{'../x':{...sample,n:'../x'}},now),[])
 a.deepEqual(pendingNames([...list,sample],before,checks,now),['case.a','case.b'])
})
test('scheduled official reads require a complete pending flow and skip current, held and cooling down profiles',()=>{
 const {refreshCandidates}=require('./progress-sweep.cjs')
 const p={n:'case',tracks:check(scenario),detailEligible:true,detail:'local'}
 a.deepEqual(refreshCandidates([p],{}),['case'])
 a.deepEqual(refreshCandidates([p],{case:{at:new Date()}}),[])
 for(const q of [{reviewHold:true},{creatorDetail:{schema:2,n:'case',at:new Date()}},{tracks:check(['>'+intro])},{detailEligible:false},{tracks:[{...p.tracks[0],deferred:true}]}])a.deepEqual(refreshCandidates([{...p,...q}],{}),[])
})

test('an attached product list never overrides the written brief, unrelated questions do not delete a plan',()=>{
 const [t,u]=check(['>'+intro+'\nEscada Retrátil 3,8 m\n免费样品\nEscada Retrátil 3,2 m','<Sim tenho interesse','<Vou fazer o vídeo em casa mostrando como guardar.'],['BXG-3.8-A','BXG-3.2-C'])
 a.ok(t.values.创意&&!u.values.创意)
 const [v]=check(['>'+intro,'<Consegui solicitar a amostra de 3,8 m. Ainda não produzi conteúdo de escadas. Quero gravar mostrando como guardar na garagem. Apareceu pra vocês?'])
 a.ok(v.recommended)
})
test('a specific two-ladder plan needs explicit agreement to both and never supplies a missing brief',()=>{
 const [a1,b,c]=check(['>'+intro,'<A de 3,90 e a de 5,6','>As de 3,9 m e 5,6 m são de aço carbono. Na live, que tal mostrar como guardar cada uma fechada?', '<Sim sim'],['BXG-3.8-B','TG-3.9-C','TG-5.6-D'])
 a.ok(!a1.values.创意&&b.values.创意&&c.values.创意&&!b.recommended&&!c.recommended)
})
test('short agreement confirms only the preceding concrete proposal',()=>{
 for(const reply of ['Siiim! 😍','Ótima ideia!','Pode sim']){
  const [t]=check([...scenario.slice(0,-1),'<'+reply,'>Obrigada!'])
  a.deepEqual(t.proof.创意,[2,3],reply)
  a.equal(t.recommended,true)
  for(const prompt of ['Você já gravou na obra?','Quer a escada de inox?','Como você imagina o vídeo?']){
   a.ok(!check(['>'+intro,'>'+prompt,'<'+reply])[0].values.创意)
  }
 }
})
test('a specific ladder task can be the filming answer without a repeated video verb',()=>{
 for(const answer of ['Já pedi a amostra, quero lixar os cantos altos da parede.',
  'Quero fazer um DIY pintando a parede.', 'No mezanino e na churrasqueira.',
  'Nas instalações em diferentes ambientes.']){
  const [t]=check(['>'+intro,'<Quero a de 3,8 m','>Em que situação pretende mostrar a escada?', '<'+answer])
  a.ok(t.recommended,answer)
 }
 for(const reply of ['Sou pintor','Trabalho com instalações','Já lixei os cantos altos da parede','Talvez na churrasqueira','Vou subir no telhado para pintar a parede']){
  a.ok(!check(['>'+intro,'>Como pretende gravar?', '<'+reply])[0].values.创意,reply)
 }
 a.ok(check(['>'+intro,'<Já pedi a amostra, quero lixar os cantos altos da parede.'])[0].values.创意)
})
test('only explicit agreement to adapt a concrete plan binds it to the requested size',()=>{
 const turns=['>'+intro,'<Vou mostrar a abertura, a firmeza dos degraus da de 3,8 m e o acabamento.',
  '>O pedido é da escada de inox de 3,2 m. Podemos adaptar sua ideia para essa medida?', '<Pode sim']
 for(const skus of [['BXG-3.2-A'],['BXG-3.2-A','BXG-3.8-A']]){
  const [t]=check(turns,skus)
  a.deepEqual(t.proof.创意,[1,3])
  a.ok(t.checks.型号适配&&!t.checks['当款 Brief']&&!t.recommended)
  a.ok(check([...turns,'>https://anbiux-br.pages.dev/inox-b7cbae/'],skus)[0].recommended)
  a.ok(!check(turns.slice(0,-1),skus)[0].values.创意)
  a.ok(!check([turns[0],'<Quero fazer um vídeo',...turns.slice(2)],skus)[0].values.创意)
  a.ok(!check([...turns.slice(0,2),'>O pedido é da de inox de 3,2 m. Pode ser?',turns[3]],skus)[0].values.创意)
 }
})
test('aluminium preference suspends only fit until explicit inox confirmation, retaining proof for the scheduled sweep',()=>{
 const turns=[...scenario,'<A de alumínio é melhor por ser leve','<Prefiro a de 3,8 m','>Vi seu pedido da escada de aço inox de 3,8 m. Ela atende você?']
 const [t]=check(turns,undefined,{}, {型号:true})
 a.equal(t.materialPending,true)
 a.equal(t.states.型号,null)
 a.ok(!t.checks.型号适配&&t.checks.具体拍法&&t.checks.无冲突或暂停&&!t.recommended)
 const {project}=require('./progress-sweep.cjs')
 const [row]=project({people:[{n:'case',tracks:[t]}]}).rows
 a.deepEqual(row.inferred.创意.turns,[2,3])
 a.equal(row.materialPending,true)
 for(const answer of ['Sim!','Pode ser a de inox.']){
  const [done]=check([...turns,'<'+answer])
  a.ok(!done.materialPending&&done.recommended)
 }
 a.ok(check([...turns,'<Não sei'])[0].materialPending)
 a.ok(check([...turns,'>Já divulgou escadas?','<Sim'])[0].materialPending)
 a.ok(check([...turns,'<Ótima ideia'])[0].materialPending)
})
test('a later confirmed pair can fill an old incomplete idea after another turn, preserving a reviewed or newer negative',()=>{
 const sample={n:'a',pid:'1',sku:'BXG-3.8-B',stage:'待审核'}
 const rows=[...scenario.slice(0,-1),'<Siiim!','>Obrigada!','<Obrigado'].map((x,i)=>({side:x[0]==='>'?'out':'in',body:x.slice(1),time:'Dec 15, 09:0'+i}))
 const p={n:'a',fans:100000,samples:[sample],thread:{at:'2026-12-15T13:00:00Z',rows}}
 function run(at,audit){
  track.attach([p],{[track.key('a',sample)]:{at,values:{创意:false},audit}},{})
  return p.tracks[0]
 }
 a.ok(run('2026-12-15T12:01:00Z').recommended)
 a.ok(!run('2026-12-15T12:04:00Z').recommended)
 a.ok(!run('2026-12-15T12:01:00Z',{sceneReview:true}).recommended)
})
test('an unrelated household purchase does not explain how to demonstrate a ladder',()=>{
 a.ok(!check(['>'+intro,'<Quero comprar uma churrasqueira'])[0].values.创意)
})
test('a material question comparing two sizes keeps the explicitly requested size separate from the other order',()=>{
 const turns=['<Queria a de 3,8 para um serviço na parede.',
  '>O pedido é de 3,1 m. A de 3,8 m que você quer é de alumínio ou de aço carbono?',
  '<De alumínio é melhor, mais leve para transportar.',
  '>Já fez vídeo da escada de 3,8 m?', '>'+intro,
  '<Já fiz o pedido de amostra, tenho trabalhos para fazer em casa, lixar os cantos altos da parede.',
  '>Você prefere alumínio pelo peso. O pedido de 3,8 m é de aço inox. Essa versão também funciona para o seu trabalho?']
 const skus=['BXG-3.8-B','TG-3.1-A']
 const [t,u]=check(turns,skus,{}, {型号:true})
 a.ok(t.materialPending&&!t.checks.型号适配)
 a.ok(t.checks.具体拍法&&!u.checks.具体拍法&&!u.materialPending)
 a.ok(check([...turns,'<Sim!'],skus)[0].recommended)
})
test('a sample question and a later concrete plan in one turn keep the scene without choosing a second SKU',()=>{
 const reply='<Ainda não tenho a escada, seria possível mandar a amostra grátis? Assim que chegar, consigo mostrar ela em uso para alcançar armários altos e limpar janelas.'
 const pair=['BXG-3.8-B','BXG-3.2-B']
 const turns=['>'+intro,'>Já pensou em alguma tarefa em que poderia mostrar a escada em uso?']
 const [x,y]=check([...turns,reply,'>Prefere a de inox de 3,2 m ou a de 3,8 m?'],pair)
 a.ok(x.values.创意&&!x.values.型号&&!y.values.创意&&!y.values.型号)
 for(const neg of ['Não quero a amostra grátis?','Ainda não tenho a escada, seria possível mandar a amostra grátis? Não quero gravar.','Você pode me enviar a amostra grátis? Talvez.']){
  const [bad]=check([...turns,reply.replace(/^<.*?\?/, '<'+neg)],pair)
  a.ok(!bad.values.创意)
 }
})
