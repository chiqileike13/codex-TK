const assert=require('node:assert/strict'),test=require('node:test'),{csv,samples,safe}=require('./panel-data.cjs')
test('CSV preserves 19-digit IDs, escaped quotes and commas',()=>{
 let a=csv('达人用户名,商品名称,内容ID\r\nvideo_1,"Kit, 13""",1234567891234567890\r\n')
 assert.equal(a.length,1);assert.equal(a[0].商品名称,'Kit, 13"');assert.equal(a[0].内容ID,'1234567891234567890')
 assert.throws(()=>csv('wrong,col'))
 assert.throws(()=>csv('达人用户名,商品名称\na,"b'))
})
test('sample application counts, product detail and shipped line',()=>{
 const a=samples({stages:{待审核:[['','','.\nexample_1\nX','1万','','2000','','','2 条申请'],['Capa rosa\n剩余 2 天\n定向合作\nCapa azul\n剩余 1 天\n公开合作']],已发货:[['','.\nexample_1\nX','10000','Capa rosa\nPadrão']]}})
 assert.deepEqual(a.map(x=>x.title),['Capa rosa','Capa azul','Capa rosa']);assert.equal(a[1].source,'公开合作')
 assert.equal(a[0].n,a[2].n);assert.equal(safe('../x'),false)
})
test('renderer loads as standalone JavaScript',()=>{const s=require('fs').readFileSync(require('path').join(__dirname,'panel.html'),'utf8');new Function(s.split('<script>')[1].split('</script>')[0])})
