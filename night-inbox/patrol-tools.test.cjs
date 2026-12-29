'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const tool=()=>require('./patrol-tools.cjs')
test('a reviewed sticker closes only a single picture after a shop reply',()=>{
 const last={side:'in',image:true,pics:['one'],body:'昨天 12:30 AM',time:'昨天 12:30 AM'}
 const close=(m=last,prev='out')=>tool().sticker([{side:prev},m],'鲜花表情 · 已核图，无文字问题')
 a.ok(close());a.ok(!close({...last,body:'Tenho uma dúvida'}));a.ok(!close({...last,pics:['one','two']}));a.ok(!close(last,'in'))
 a.ok(!tool().sticker([{side:'out'},last],'图片文字不清'))
})
test('scheduled patrol can wait for an ongoing manual send but never enter a later slot',()=>{
 let t=0
 const take=()=>{if(t<20000)throw Error('busy')}
 const wait=ms=>{t+=ms}
 tool().acquire(take,wait,()=>t,0)
 a.equal(t,20000)
 t=599000
 a.throws(()=>tool().acquire(()=>{throw Error('busy')},wait,()=>t,599000),/busy|slot/)
 a.ok(t<=600000)
})
const prev={side:'out',body:'Quando chegar, me avisa?'},msg={side:'in',body:'Obrigado!'}
test('只接单条致谢，混合问题、负向和图片不能走快捷回复',()=>{
 a.ok(tool().thanks([prev,msg])?.reply)
 for(const body of ['obrigado, qual o preço?','Não, obrigado!','quando chega?','obrigado, pedi a amostra'])a.ok(!tool().thanks([prev,{...msg,body}]))
 a.ok(!tool().thanks([prev,msg,msg]));a.ok(!tool().thanks([prev,{...msg,image:true}]))
})
test('巡检在明确授权的原搜索上临时清空，保留草稿和人工搜索',()=>{
 const q={br:true,shop:'br',query:'other',draft:'',visible:true}
 const record={shop:'br',query:'other',expires:9}
 a.equal(tool().temporarySearch(q,record,'br',8),'other')
 for(const x of [{...q,query:'new'},{...q,draft:'hi'},{...q,shop:'xxx'}])a.equal(tool().temporarySearch(x,record,'br',8),null)
 a.equal(tool().temporarySearch(q,record,'br',10),null)
})
test('延迟回执仅再次读取；错误店铺、账号、未清空输入框无效',()=>{
 let reads=0
 const view={br:true,shop:'1',profile:'a',selected:['a'],rows:[],msgs:[{side:'out',body:'oi'}]}
 const io={get:()=>{reads++;return view}}
 a.equal(tool().late(io,'a','oi','1'),view)
 a.equal(reads,1)
 for(const x of [{...view,draft:'oi'},{...view,profile:'b'},{...view,fail:true},{...view,shop:'2'}])a.ok(!tool().late({get:()=>x},'a','oi','1'))
})
test('模型单批短ID和去重，保持问题、上下文及一一对应关系',()=>{
 const row={id:'long-hash-value',messages:[{from:'out',text:'O pedido?'},{from:'in',text:'Obrigada! E a comissão?'}],guidance:['A','A','B']}
 const {generate}=require('./lean-draft.cjs')
 const ans=generate({},[row],()=>{},(_,data)=>{
  a.equal(data[0].id,'1');a.deepEqual(data[0].h,['A','B']);a.match(JSON.stringify(data),/comissão/)
  return [{id:'1',action:'manual'}]
 },'','patrol')
 a.equal(ans[0].id,row.id)
 a.throws(()=>generate({},[row],()=>{},()=>[{id:'unrecognized'}],'','patrol'),/id/)
})
test('当轮遇到人工审核、申请状态变化和不确定回执都不复用旧决定',()=>{
 const m={status:'manual',evidence:'one'}
 a.equal(tool().known(m,'one'),'manual');a.equal(tool().known(m,'two'),null)
 for(const status of ['uncertain','pending'])a.equal(tool().known({status},'one'),'uncertain')
 a.equal(tool().known({status:'sent'},'one'),'seen')
})
test('夜班单一咨询按核准规则直接回答，避免反复提交模型',()=>{
 const ask=body=>require('./creator-policy.cjs').forTurn([{side:'out',body:'Oi!'},{side:'in',body}],{})?.quick?.reply
 a.match(ask('Vcs investem em GMV max?'),/avaliar/i)
 a.match(ask('Quantos vídeos haveria?'),/TikTok Shop/)
 a.match(ask('Vocês são chineses?'),/criadores/i)
 for(const mixed of ['Vcs investem em GMV max? Qual o orçamento?','Quantos vídeos haveria? e amostra?','Chenises*'])a.equal(ask(mixed),undefined)
})
test('核对申请只认新鲜单款同账号待审核记录，混合问题保留',()=>{
 const row={side:'in',body:'Eu solicitei a amostra,ve se apareceu ai no sistema'}
 const x=[{stage:'待审核',n:'a',title:'Escada 3,8 m'}],now=Date.now()
 const check=(samples,age=0,m=[row])=>tool().application(m,'a',samples,now-age,now)
 a.match(check(x).reply,/em análise/)
 a.match(check(x,900001).reply,/modelo/);a.match(check(x.concat(x)).reply,/sem dados pessoais/)
 a.doesNotMatch(check([{...x[0],n:'b'}]).reply,/em análise/)
 a.equal(check([],0,[{side:'out',body:'Pode mandar um print da solicitação?'},row]).action,'manual')
 a.equal(check(x,0,[{side:'in',body:'Como faço com o estoque?'},row]),null)
})
test('锁冲突只在巡检开始前短暂等待，不抢占外发',()=>{
 let i=0
 const acquire=()=>{if(++i<3)throw Error('busy')}
 tool().acquire(acquire,()=>{});a.equal(i,3)
 a.throws(()=>tool().acquire(()=>{throw Error('bad-lock')},()=>{}),/bad-lock/)
})
