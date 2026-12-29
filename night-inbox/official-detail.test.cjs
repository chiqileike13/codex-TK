const test=require('node:test'),assert=require('node:assert/strict'),{intro,asksVideo}=require('./official-detail.cjs')
test('mixed-language trend tabs retain the five canonical keys in the injected reader',()=>{
 const {trendLabel}=require('./official-detail.cjs')
 const map=require('node:vm').runInNewContext('('+trendLabel.toString()+')')
 const keys=['GMV','成交件数','粉丝数','视频观看次数','互动率']
 assert.deepEqual(['GMV','Items sold','Followers','Video Views','Engagement rate'].map(map),keys)
 assert.deepEqual(keys.map(map),keys)
 assert.equal(map('Unknown'),undefined)
})
test('电商榜按名次去重，排除跨账号、非电商、缺数，保留零值',()=>{
 const video=i=>({commerceRank:i,id:'700000000000000000'+i,url:'https://www.tiktok.com/@demo/video/700000000000000000'+i,plays:i*1000,likeCount:0,title:'视频'+i})
 const s=intro({n:'demo',videos:[video(3),video(2),video(1),video(1),video(4),{...video(0),commerceRank:null},{...video(1),url:'wrong'}]})
 assert.equal(s.match(/https:/g).length,3)
 assert.ok(s.includes('1.000 visualizações e 0 curtidas')&&s.indexOf('视频1')<s.indexOf('视频2'))
 assert.equal(intro({n:'other',videos:[video(1)]}),'')
 assert.equal(intro({n:'demo',videos:[{...video(1),plays:null}]}),'')
})
test('区分同类视频和产品链接',()=>{
 assert.ok(asksVideo('Pode me enviar o link de um vídeo parecido?'))
 assert.ok(!asksVideo('Vou te mandar o link do produto.'))
})
test('two empty labels must belong to the correct ranking sections, never to another profile',()=>{
 const extract=require('./panel-detail.cjs').extract
 function check(lines){
  const text='demo\n2026年11月1日 - 2026年12月1日 (GMT-3)\nGMV\nR$ 0\n成交件数\n0\n'+lines.join('\n')
  const document={body:{innerText:text},querySelectorAll:()=>[]}
  return require('node:vm').runInNewContext('('+extract.toString()+')()',{document,URL,location:{href:'https://example.org/?cname=demo'}}).rankEmpty
 }
 const ok=['热门视频','暂无热门视频','电商视频','暂无热门视频']
 assert.equal(check(ok),true)
 for(const lines of [ok.slice(0,3),['电商视频','暂无热门视频'],[...ok,'数据加载失败，请稍后刷新'],[...ok.slice(0,3),'加载中','暂无热门视频'],['热门视频','暂无热门视频','内容相似的达人','电商视频','暂无热门视频']])assert.ok(!check(lines))
})
test('only a stable explicit empty response replaces stale videos and preserves dated history',()=>{
 const {incompleteReason,rankHistory}=require('./official-detail.cjs')
 const old={n:'demo',schema:2,period:'2026年11月24日 - 2026年12月24日 (GMT-3)',at:'2026-12-26',videos:[{types:['热门'],id:'7111111111111111111',views:'404',likes:'46'}]}
 const next={n:'demo',schema:2,period:'2026年11月26日 - 2026年12月26日 (GMT-3)',commerce:{视频数:'1'},all:{视频数:'6'},rankingStatus:'empty',videos:[]}
 assert.equal(incompleteReason(old,next),'')
 for(const bad of [{n:'stranger'},{rankingStatus:null},{period:'2026年11月1日 - 2026年12月1日 (GMT-3)'},{period:''},{commerce:null},{all:null}])assert.equal(incompleteReason(old,{...next,...bad}),'videos-not-ready')
 const kept=rankHistory(old,next)
 assert.deepEqual(kept,{at:old.at,period:old.period,videos:old.videos})
 assert.deepEqual(rankHistory({...next,previousRanking:kept},next),kept)
 assert.equal(rankHistory(old,{...next,n:'stranger'}),undefined)
 assert.equal(intro(next),'')
})

test('product tagging is not a request for a creator video, even after a suggestion',()=>{
 assert.ok(!asksVideo('A ideia é mostrar o uso numa obra e colocar o link do produto no vídeo. Qual tamanho seria mais útil?'))
 assert.ok(!asksVideo('Você pode mostrar o produto e colocar o link da escada no vídeo.'))
 assert.ok(asksVideo('Coloque o link do produto no vídeo. Pode me mandar o link de um vídeo parecido?'))
 assert.ok(asksVideo('Você tem algum vídeo seu de outro produto? Se tiver, pode mandar o link por aqui.'))
 assert.ok(asksVideo('Tem algum vídeo seu de outro produto que mostre seu estilo? Se tiver, pode mandar o link?'))
 assert.ok(!asksVideo('A ideia é gravar um vídeo. O link do produto está no convite.'))
})
