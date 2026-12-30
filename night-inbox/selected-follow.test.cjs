'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {valid}=require('./inbox.cjs'),N=require('./next-action.cjs'),guides=require('./creator-guide.cjs')
const mod=()=>require('./selected-follow.cjs')
function scenario(){
 const now=Date.now(),n='test_one',sku='BXG-3.2-D'
 const t={sku,id:'row',pid:'1',expiresAt:now+7200000,stage:'待审核',checks:{当款待审核:true,无冲突或暂停:true,实质双向交流:true,型号适配:false,'当款 Brief':false,具体拍法:false},values:{},routes:[]}
 const prior={at:new Date(now-3600000).toISOString(),handle:n,status:'sent',reply:'Como você mostraria a escada de 3,8 m?'}
 const rows=[{side:'out',body:'Veja o modelo de 3,8 m. '+guides.urls.find(u=>u.endsWith('/inox-38/'))},{side:'in',body:'Pedi uma amostra'},{side:'out',body:prior.reply}]
 const p={n,workflow:{waiting:true},tracks:[t],thread:{n,full:true,rows}}
 return {now,p,state:{a:prior},d:{sku,kind:'brief',reply:'A escada do seu pedido é a de inox de 3,2 m. Aqui vai a referência certa.',reason:'按申请纠正之前提到的尺寸'}}
}
test('exact prior receipt permits one correction, not a repeated question or cross-SKU guide',()=>{
 const {now,p,state,d}=scenario(),m=mod(),x=m.prepare(p,state,d,now)
 assert.ok(x?.action.follow&&x.action.guide.url.endsWith('/'+guides.key(d.sku)+'/'))
 assert.ok(m.recheck(p,x,state,now))
 assert.ok(!m.prepare(p,state,{...d,reply:d.reply+' Pode confirmar?'},now))
 assert.ok(!m.prepare(p,state,{...d,sku:'BXG-3.8-A'},now))
 assert.ok(!m.prepare(p,state,{...d,kind:'choose'},now))
 p.thread.rows.unshift({side:'out',body:x.action.guide.url})
 assert.ok(!m.recheck(p,x,state,now))
})
test('a corrective reference must wait for an unresolved material choice',()=>{
 const {p,state,d,now}=scenario()
 p.tracks[0].materialPending=true
 assert.ok(!mod().prepare(p,state,d,now))
})
test('stop on a new reply, changed order, incomplete thread, missing or uncertain receipt, hold or reused topic',()=>{
 for(const change of [
  ({p})=>p.thread.rows.push({side:'in',body:'Ok'}),
  ({p})=>p.tracks[0].id='other',({p})=>p.tracks[0].stage='已发货',
  ({p})=>p.thread.full=false,({p})=>p.workflow.conflict=true,
  ({p})=>p.thread.rows[1].body='Não quero mais contato',
  ({state})=>delete state.a,({state})=>state.a.status='uncertain',
  ({state})=>state.b={handle:state.a.handle,status:'pending'},
  ({p,now})=>p.tracks[0].expiresAt=now-100,
  ({p})=>p.thread.rows.push({...p.thread.rows.at(-1)}),
  ({p})=>p.thread.rows[1].body='Outro contexto',
  ({p})=>p.thread.rows[1].pics=['https://example.invalid/one.jpg'],
  ({d})=>d.reply='Nova mensagem',({p})=>p.n='other',
  ({state,now})=>state.b={...state.a,reply:'Outro assunto',at:new Date(now-10)}
 ]){
  const q=scenario(),{p,state,d,now}=q,m=mod(),x=m.prepare(p,state,d,now)
  assert.ok(x);change(q)
  assert.ok(!m.recheck(p,x,state,now),String(change))
 }
})
test('ignore only the floating price on a prior store invitation, not its product or creator statements',()=>{
 const {p,state,d,now}=scenario(),card=p.thread.rows[0]
 card.pics=['https://example.invalid/cover']
 card.body='test_one Oi! Somos da ANBIUX '+card.body+'\nEscada modelo A\n免费样品\nR$ 111,00'
 const x=mod().prepare(p,state,d,now)
 assert.ok(x)
 card.body=card.body.replace('111,00','120,00')
 assert.ok(mod().recheck(p,x,state,now))
 card.body=card.body.replace('modelo A','modelo B')
 assert.ok(!mod().recheck(p,x,state,now))
 p.thread.rows[1].body='Preciso de R$ 100,00'
 const changed=mod().prepare(p,state,d,now)
 assert.ok(changed)
 p.thread.rows[1].body='Preciso de R$ 125,00'
 assert.ok(!mod().recheck(p,changed,state,now))
})
test('cached media and a signed URL for the same source share an anchor, different media blocks',()=>{
 const {p,state,d,now}=scenario(),link='https://sample.invalid/files/screen.jpg'
 const id=require('node:crypto').createHash('sha256').update(link).digest('hex')
 p.thread.rows[1].pics=['/chat-media/'+id]
 const job=mod().prepare(p,state,d,now)
 p.thread.rows[1].pics=[link+'?size=sm']
 assert.ok(mod().recheck(p,job,state,now))
 p.thread.rows[1].pics=[link+'.two?size=sm']
 assert.ok(!mod().recheck(p,job,state,now))
})
test('first size choice is not a later discrepancy check, which must only be asked once',()=>{
 const {p,state,now}=scenario()
 p.workflow.waiting=false
 const d={sku:p.tracks[0].sku,reason:'只核差异',kind:'discrepancy',stated:'3,8',
  reply:'Você escolheu 3,8 m mas o pedido aparece como 3,2 m. Essa medida também serve?'}
 p.thread.rows[0].body='Pode fazer o pedido pelo convite. Prefere 3,8 m ou 3,2 m?'
 p.thread.rows[1].body='3,8'
 p.thread.rows[2].body=state.a.reply='Obrigada pelo retorno!'
 assert.ok(mod().prepare(p,state,d,now))
 p.thread.rows.splice(2,0,{side:'out',body:'Você falou 3,8 m, mas seu pedido é de 3,2 m. Serve?'},{side:'in',body:'Oi'})
 assert.ok(!mod().prepare(p,state,d,now))
})
test('official feedback regenerates from the original account and current verified facts',()=>{
 const {now,p,state,d}=scenario(),m=mod()
 p.workflow.waiting=false
 state.a.reply=p.thread.rows.at(-1).body='Combinado, obrigada!'
 Object.assign(p.tracks[0].checks,{型号适配:true,'当款 Brief':true,具体拍法:true})
 p.creatorDetail={n:p.n,schema:2,at:new Date(now-3600000).toISOString(),commerce:{视频数:0},videos:[],cooperation:{预计发布率:'0%'}}
 const x=m.prepare(p,state,{kind:'official',sku:d.sku,reason:'回告低发布率'},now)
 assert.ok(x?.action.notice&&N.safe(x.action.reply,p,x.action,valid,now))
 p.creatorDetail.cooperation.预计发布率='40%'
 assert.ok(!m.recheck(p,x,state,now))
})
test('a selected profile example asks about that specific work once, never asks for the link again or counts it as supplied',()=>{
 const {now,p,state,d}=scenario(),m=mod(),t=p.tracks[0]
 p.workflow.waiting=false
 state.a.reply=p.thread.rows.at(-1).body='Anotei sua ideia para o vídeo!'
 p.thread.rows[1].body='Meu perfil tem alguns, consegue dar uma olhada?'
 Object.assign(t.checks,{型号适配:true,'当款 Brief':true,具体拍法:true})
 t.values.无同类视频=true
 const exampleId='7412345678901234567',id='7512345678901234567',url='https://www.tiktok.com/@'+p.n+'/video/'
 const work={author:p.n,videoId:exampleId,canonical:url+exampleId,verified:true,authorVerified:true,likes:88700,likesApprox:true,checkedAt:new Date(now-60000).toISOString()}
 p.works=[work]
 p.creatorDetail={n:p.n,schema:2,at:new Date(now-5000).toISOString(),commerce:{视频数:1},videos:[{commerceRank:1,id,url:url+id,title:'Mochila de viagem',plays:820,likeCount:28}]}
 const pick={kind:'official',exampleId,sku:d.sku,reason:'只确认已核过的那条主页作品'}
 const job=m.prepare(p,state,pick,now)
 assert.ok(job?.action.official)
 assert.match(job.action.reply,/88,7 mil/)
 assert.match(job.action.reply,/referência\?$/)
 assert.doesNotMatch(job.action.reply,/mande|link|enviar|aprovad/i)
 assert.ok(N.safe(job.action.reply,p,job.action,valid,now))
 assert.ok(!N.safe(job.action.reply.replace('88,7','88,8'),p,job.action,valid,now))
 assert.deepEqual(t.routes,[])
 assert.ok(!m.prepare(p,state,{...pick,exampleId:id},now))
 for(const change of [{author:'another'},{authorVerified:false},{likes:500},{verified:false},{checkedAt:'2020-01-01'}]){
  p.works=[{...work,...change}]
  assert.ok(!m.prepare(p,state,pick,now))
 }
 p.works=[work]
 p.thread.rows.unshift({side:'out',body:'Posso indicar o vídeo de 88,7 mil curtidas como referência?'})
 assert.ok(!m.prepare(p,state,pick,now))
 p.thread.rows.shift()
 t.values.无同类视频=false
 assert.ok(!m.prepare(p,state,pick,now))
})
test('one verified commerce card can be discussed by exact video without treating an incomplete ranking as complete',()=>{
 const {now,p,state,d}=scenario(),m=mod(),t=p.tracks[0]
 p.workflow.waiting=false
 state.a.reply=p.thread.rows.at(-1).body='Anotei sua ideia de vídeo!'
 Object.assign(t.checks,{型号适配:true,'当款 Brief':true,具体拍法:true})
 const id='7412345678901234567',url='https://www.tiktok.com/@'+p.n+'/video/'+id
 const one={commerceRank:1,id,url,title:'Mochila de viagem',plays:589,likeCount:16}
 p.creatorDetail={n:p.n,schema:2,at:new Date(now-10000).toISOString(),commerce:{视频数:2},videos:[one]}
 const pick={kind:'official',sku:d.sku,reason:'只反馈已核实的一条数据',spotlight:{id,note:'Gostei da comparação dos dois tamanhos!'}}
 assert.equal(N.facts(p,t,now).complete,false)
 assert.ok(!N.plan(p,{now}))
 const job=m.prepare(p,state,pick,now)
 assert.ok(job?.action.official&&!job.action.officialChecked)
 assert.ok(N.safe(job.action.reply,p,job.action,valid,now))
 assert.match(job.action.reply,/589 visualizaç.*16 curtidas/)
 assert.ok(job.action.reply.includes(url)&&job.action.reply.includes(pick.spotlight.note))
 assert.doesNotMatch(job.action.reply,/top|ranking|\?/i)
 for(const note of ['Pode enviar o vídeo de novo?','Consulte https://example.org','Pedido aprovado!','Tem mais vendas?']){
  assert.ok(!m.prepare(p,state,{...pick,spotlight:{id,note}},now))
 }
 for(const change of [{url:url.replace(p.n,'wrong')},{commerceRank:0},{plays:undefined},{likeCount:null}]){
  p.creatorDetail.videos=[{...one,...change}]
  assert.ok(!m.prepare(p,state,pick,now))
 }
 p.creatorDetail.videos=[one]
 one.likeCount++
 assert.ok(!m.recheck(p,job,state,now))
 p.thread.rows.unshift({side:'out',body:'Já vi '+url})
 assert.ok(!m.prepare(p,state,pick,now))
})

