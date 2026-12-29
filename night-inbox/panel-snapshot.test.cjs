const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm')
const {snapshot}=require('./panel-snapshot.cjs')
test('offline board reuses media, survives missing files, escapes text and preserves last good file',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'board-test-'))
 t.after(()=>fs.rmSync(dir,{force:true,recursive:true}))
 const dest=path.join(dir,'board.html')
 fs.mkdirSync(path.join(dir,'media'))
 fs.writeFileSync(path.join(dir,'media','11.jpg'),'test-image')
 const template='<script>let d;function render(){window.result=d} refresh();setInterval(refresh,8000)</script>'
 const data={inbox:{counts:[]},people:[{n:'test',samples:[{img:'/media/11'}],orders:[{img:'/media/11'},{img:'/media/12'}],value:'</script>$&'}]}
 snapshot(data,dir,template,dest)
 const html=fs.readFileSync(dest,'utf8'),ctx={window:{},document:{getElementById:()=>({textContent:html.split('id="boardPayload">')[1].split('</script>')[0]})}}
 a.equal(html.split(Buffer.from('test-image').toString('base64')).length,2)
 for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInNewContext(m[1],ctx)
 const p=ctx.window.result.people[0]
 a.equal(p.value,'</script>$&')
 a.match(p.samples[0].img,/^data:image\/jpeg;base64,/)
 a.equal(p.samples[0].img,p.orders[0].img)
 a.equal(p.orders[1].img,'')
 a.throws(()=>snapshot(data,dir,'broken',dest))
 a.equal(fs.readFileSync(dest,'utf8'),html)
})

