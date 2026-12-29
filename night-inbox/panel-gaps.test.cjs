const assert=require('node:assert/strict'),test=require('node:test')
const {targets}=require('./panel-gaps.cjs')
const {convert}=require('./translate.cjs')
test('only incomplete conversations in queue, review first',()=>{
 const people=[{n:'unknown'},{n:'complete',thread:{full:true,rows:[{}]}},{n:'empty',stages:['待审核'],thread:{full:true,rows:[]}},{n:'review',communication:'待回复',draftReview:{},thread:{full:false,rows:[{}]}}]
 assert.deepEqual(targets(people).map(x=>x.n),['review','empty'])
 assert.deepEqual(targets([]),[])
})
test('chat toggle retains links, source, media and bilingual review',()=>{
 const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'panel.html'),'utf8')
 assert.ok(!html.includes('联盟佣金状态说明'))
 const src=html.split('<script>')[1].split('</script>')[0]
 const nodes={},msg={dataset:{msg:0},getBoundingClientRect:()=>({bottom:0})}
 const node=()=>({dataset:{},setAttribute(){},getBoundingClientRect:()=>({bottom:0}),querySelectorAll:()=>[msg],addEventListener(){}})
 const document={...node(),getElementById:k=>nodes[k]??={...node(),children:[node(),node()]}}
 const body='Boa noite https://example.org/',zh=convert(body,'demo',{'Boa noite':'晚上好'})
 const person={n:'demo',thread:{rows:[{side:'in',body,zh,pics:['https://example.org/test.jpg']}]},draftReview:{topic:'核对意愿',pt:'Olá',zh:'你好'}}
 const render=new Function('document','location','localStorage','p',src.replace('refresh();setInterval(refresh,8000)',"active=p.n;drawThread(p);return reviewBox(p)"))
 const box=render(document,{protocol:'http:'},{},person)
 for(const text of ['Boa noite','晚上好','Olá','你好'])assert.ok(box.includes(text))
 const original=msg.innerHTML
 nodes.zhLang.onclick()
 assert.match(msg.innerHTML,/晚上好/)
 assert.ok(msg.innerHTML.includes('href="https://example.org/"'))
 assert.ok(nodes.thread.innerHTML.includes('test.jpg'))
 nodes.ptLang.onclick()
 assert.equal(msg.innerHTML,original)
})
