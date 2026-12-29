const test=require('node:test'),assert=require('node:assert/strict'),g=require('./creator-guide.cjs')
const pick=(body,prev='',skus=[],sent=[])=>g.select([{side:'out',body:prev},{side:'in',body}],skus,sent)?.slug
test('Briefs carry one optional-script explanation and never drop it to fit the limit',()=>{
 const valid=require('./inbox.cjs').valid
 for(const url of g.urls){
  const r={url},pt=g.attach('Que legal!',r,valid)
  assert.ok(g.safe(pt,r,valid))
  assert.equal(pt.split(g.note).length,2)
  assert.equal(g.safe('Oi! '+url,r,valid),false)
  assert.equal(g.safe('Oi! Tudo bem?',r,valid),false)
  assert.equal(g.attach('a'.repeat(380),r,valid),null)
  assert.equal(g.attach('Que legal! '+g.note,r,valid),pt)
 }
 const draft=require('./creative-flow.cjs').draft({family:'iPad',url:g.urls[0],stage:'补 Brief'})
 assert.ok(draft.pt.includes(g.note)&&draft.zh.includes(g.noteZh))
})
test('18 unique allowlisted guides, exact SKU families',()=>{
 assert.equal(new Set(g.urls).size,18)
 assert.equal(g.key('MAC-CRYSTAL'),'neo-cristal-e49250')
 assert.equal(g.key('MAC-BLACK'),undefined)
 assert.equal(g.key('TZ-TG-DGN-56'),'dupla-c816c9')
 assert.equal(g.key('BXG-5.6-A'),'inox-56')
})
test('explicit preferences and filming intent win',()=>{
 assert.equal(pick('Prefiro a azul para iPad, vou filmar de cima','',['MAC-PINK']),'ipad-azul-fc877e-b')
 assert.equal(pick('Quero gravar um unboxing da rosa','Capa para iPad?'),'ipad-rosa-49463c-b')
 assert.equal(pick('Quero testar a película do teclado do MacBook Neo branco'),'neo-branco-0ceaed-b')
 assert.equal(pick('Quero divulgar a escada inox de 5,6 m'),'inox-56')
 assert.equal(pick('Quero a escada de 5,6 m'),undefined)
})
test('no guessing, no generic thanks, no duplicate',()=>{
 for(const t of ['Obrigada!','Não quero a rosa','Quero azul e rosa','Quanto é a comissão?','Quero a capa preta','Não tenho iPad','Quero o iPad Pro rosa'])assert.equal(pick(t,'',['IPAD-PINK']),undefined,t)
 const a='https://anbiux-br.pages.dev/ipad-rosa-49463c/'
 assert.equal(pick('Quero a rosa para iPad',a),undefined)
 assert.equal(pick('Pode mandar outra ideia de vídeo?',a,['IPAD-PINK']),'ipad-rosa-49463c-b')
 assert.equal(pick('Quero a rosa para iPad','',[],[a]),undefined)
})
test('only suffix assembled by program is allowed',()=>{
 const valid=require('./inbox.cjs').valid
 const r=g.select([{side:'in',body:'Quero gravar com o iPad rosa'}])
 const p=g.attach('Que legal!',r,valid)
 assert.ok(p.endsWith(r.url)&&g.safe(p,r,valid))
 assert.ok(!g.safe(p+'?foo',r,valid))
 assert.ok(!g.safe('Oi! https://example.org',null,valid))
 assert.ok(!g.safe('Oi! https://example.org',{url:'https://example.org'},valid))
})

test('latest service question and unsupported sizes never attach an offer',()=>{
 assert.equal(pick('Quero gravar, vem com a caneta?', '',['IPAD-PINK']),undefined)
 assert.equal(pick('Quero uma escada de 3,6 m', '',['TG-3.9-A']),undefined)
 assert.equal(pick('Prefiro uma capa de celular rosa', '',['IPAD-PINK']),undefined)
})
test('all six pairs and ladder families',()=>{
 for(const [sku,idea] of [['IPAD-PINK','unboxing'],['IPAD-BLUE','filmar de cima'],['IPAD-PURPLE','luz natural'],['MAC-PINK','look'],['MAC-CRYSTAL','instalação'],['MAC-WHITE','teclado']]){
 assert.equal(pick('Quero gravar', '',[sku]),g.key(sku))
 assert.equal(pick('Quero gravar '+idea,'',[sku]),g.key(sku)+'-b')
 }
 for(const sku of ['BXG-3.2-A','BXG-3.8-D','BXG-5.6-A','TG-3.1-D','TG-3.9-C','TG-5.6-D'])assert.ok(pick('Quero gravar a escada','',[sku]))
})
