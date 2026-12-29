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

test('product tagging is not a request for a creator video, even after a suggestion',()=>{
 assert.ok(!asksVideo('A ideia é mostrar o uso numa obra e colocar o link do produto no vídeo. Qual tamanho seria mais útil?'))
 assert.ok(!asksVideo('Você pode mostrar o produto e colocar o link da escada no vídeo.'))
 assert.ok(asksVideo('Coloque o link do produto no vídeo. Pode me mandar o link de um vídeo parecido?'))
 assert.ok(asksVideo('Você tem algum vídeo seu de outro produto? Se tiver, pode mandar o link por aqui.'))
 assert.ok(asksVideo('Tem algum vídeo seu de outro produto que mostre seu estilo? Se tiver, pode mandar o link?'))
 assert.ok(!asksVideo('A ideia é gravar um vídeo. O link do produto está no convite.'))
})
