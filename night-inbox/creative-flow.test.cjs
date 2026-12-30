const test=require('node:test'),assert=require('node:assert/strict'),{assess,draft}=require('./creative-flow.cjs')
const flow=(...rows)=>assess(rows.map(body=>({side:body.startsWith('>')?'out':'in',body})),['IPAD-PINK-3'])
const brief='>Que tal mostrar no vídeo? https://anbiux-br.pages.dev/ipad-rosa-49463c-b/'
test('申请不跳过创作',()=>{const f=flow('Solicitei');assert.equal(f.stage,'补 Brief');assert.match(draft(f).pt,/já divulgou/);assert.doesNotMatch(draft(f).pt,/solicitar/)})
test('已问不催',()=>assert.equal(flow(brief,'>Já vendeu capas?').stage,'等带货经历回复'))
test('新人有创意反馈才推荐',()=>{assert.equal(flow(brief,'Nunca vendi. Vou mostrar na mesa').stage,'创意待审核');assert.notEqual(flow(brief,'Nunca vendi').stage,'创意待审核')})
test('链接人工复核',()=>assert.equal(flow(brief,'Meu vídeo de capa https://vt.tiktok.com/abc/').stage,'作品待人工核对'))
test('仅图片保留',()=>assert.equal(flow('[图片 · 请在 TikTok 查看原图]').stage,'图片待核'))
test('未见记录不写稿',()=>assert.equal(draft(flow()),undefined))
test('只发过其中一款时，未分款的面板不得把多款都标成已发',()=>{
 for(const skus of [['IPAD-PINK-3','IPAD-BLUE-3'],['IPAD-PINK-3','']]){
  const f=assess([{side:'out',body:brief},{side:'in',body:'Sim!'}],skus)
  assert.equal(f.brief,false)
  assert.equal(f.url,null)
 }
})
