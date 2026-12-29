const test=require('node:test'),a=require('node:assert/strict')
const {route,key,clean,retryOpen,pending}=require('./routing.cjs')
test('only unambiguous single messages bypass generation',()=>{
 for(const t of ['Top','Obrigado','Obrigada! 💕','Perfeito','Bom dia','Eu que agradeço 🌷'])a.equal(route(t),'inspect')
 for(const t of ['Legal solicitei','Solicitei','Fico no aguardo da aprovação da amostra'])a.equal(route(t),'applied')
 for(const t of ['Solicitei, vocês enviam?','Top! Quanto custa?', 'Obrigada, mas como instalo?','Sim'])a.equal(route(t),'inspect')
 a.equal(route('https://vt.tiktok.com/test/'),'video')
 a.equal(clean('OlÁ,  bom  dia !'),'olá, bom dia !')
})
test('new content, time or unread flag invalidates shortcut',()=>{
 const x={name:'bob',preview:'Olá',stamp:'9:00 AM'}
 a.ok(key(x));a.notEqual(key(x),key({...x,stamp:'9:10 AM'}));a.notEqual(key(x),key({...x,preview:'Outra'}))
 a.equal(key({...x,unread:true}),null);a.equal(key({...x,stamp:''}),null)
})
test('only retry reversible reads',()=>{
 let i=0;a.equal(retryOpen(()=>{if(!i++)throw Error('page-timeout');return 7},()=>{}),7)
 a.throws(()=>retryOpen(()=>{throw Error('draft-or-search')},()=>a.fail()))
})
test('separate system retries and user decisions',()=>{
 a.equal(pending({status:'manual',error:'page-timeout'}),false)
 a.equal(pending({status:'uncertain',error:'page-timeout'}),true)
 a.equal(pending({status:'manual'}),true)
 a.equal(pending({status:'batch-review'}),false)
})

test('resolved event does not mute next inbound, partial scan distinct',()=>{
 const {queue,partial}=require('./routing.cjs')
 const db={creator:{resolvedAt:'1'}},e={name:'creator',status:'manual',start:'1'}
 a.equal(queue([e],db).length,0)
 a.equal(queue([{...e,start:'2'}],db).length,1)
 a.equal(partial({end:'1',count:2,events:[e]}),true)
 a.equal(partial({end:'1',events:[]}),false)
})

test('retain alternative partnership on either threshold, unknown is not a rejection',()=>{
 const {partnership:p}=require('./routing.cjs')
 a.equal(p({followers:50000}),'retain')
 a.equal(p({avgViews:1000}),'retain')
 a.equal(p({followers:36000,avgViews:11000}),'retain')
 a.equal(p({followers:49999,avgViews:999}),'reserve')
 a.equal(p({followers:49999}),'reserve')
 a.equal(p({}),'reserve')
})

test('only platform notices skip, keep social replies',()=>{
 for(const v of ['Ok, obrigada ☺️😘','Por nada!','Ok, deis de já agradeço 🙏🩷 Deus abençoe','你已经连续向商家发送多条消息。建议等达人回复后再继续沟通，以免对达人造成打扰。感谢配合。'])a.equal(route(v),v.startsWith('你已经')?'skip':'inspect')
 for(const v of ['Obrigada, tem caneta?','Por nada! Quero gravar','Ok, obrigada?','Sim, vou gravar'])a.equal(route(v),'inspect')
})

test('short acknowledgements respect preceding context and do not echo indefinitely',()=>{
 const {courtesy}=require('./routing.cjs'),out={side:'out',body:'Oi, tudo bem?'},quick=body=>courtesy([out,{side:'in',body}])
 a.equal(quick('Obrigada 💕').action,'reply')
 a.ok(require('./inbox.cjs').valid(quick('🥰').reply))
 for(const s of ['Obrigada! Vou gravar e mandar os códigos','Obrigada, e o prazo?','😭'])a.equal(quick(s),null)
 a.equal(courtesy([{side:'out',body:'🥰💗'},{side:'in',body:'❤️'}]).action,'skip')
 a.equal(courtesy([{side:'in',body:'Qual tamanho?'},{side:'in',body:'💗'}]),null)
})