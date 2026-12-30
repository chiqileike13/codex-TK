const {test}=require('node:test'),a=require('node:assert/strict'),{merge,sync}=require('./reply-sync.cjs'),fs=require('fs'),path=require('path'),os=require('os')
const msg=(side,body)=>({side,body}),input=msg('in','oi'),out=msg('out','olá')
test('a fully rendered pending sample card can fill an empty tail only with the same verified conversation',()=>{
 const prefix=[msg('out','Qual é a sua ideia?'),msg('in','Vou gravar um vídeo.')]
 const blank=msg('in','免费样品申请\n待审核\n免费样品\n-\n赚')
 const card={...msg('in','免费样品申请\n待审核\n免费样品\nProduto teste\nPadrão\nR$ 149,00\n赚 R$ 7,45\n同意\n拒绝'),pics:['https://example.org/test.jpg']}
 const notice=msg('system','商品已添加到橱窗')
 const old={full:true,rows:[notice,...prefix,blank]},live=[...prefix,card]
 const joined=merge(old,live,true)
 a.deepEqual(joined,{full:true,rows:[notice,...live]})
 a.deepEqual(merge(joined,live,true),joined)
 a.equal(old.rows.at(-1),blank)
 for(const [snapshot,now,full] of [
  [old,live,false],[old,[...live,card],true],[old,[...prefix,{...card,pics:[]}],true],
  [old,[...prefix,{...card,body:card.body.replace('待审核','已拒绝')}],true],
  [old,[prefix[0],msg('in','Outra ideia'),card],true],
  [{full:true,rows:[...prefix,{...card,body:card.body.replace('teste','outro')} ]},live,true],
  [{full:true,rows:[prefix[0],blank]},[prefix[0],card],true]
 ])a.throws(()=>merge(snapshot,now,full),/gap/)
})
test('refresh timestamps on uniquely aligned chat even when a system card disappears',()=>{
 const one=msg('in','Tenho uma pergunta'),two=msg('out','Qual modelo de iPad?')
 const old={full:true,rows:[{...one,time:'昨天 10:37 PM'},msg('system','商品已添加到橱窗'),{...two,time:'5:24 AM'}]}
 const live=[{...one,time:'Dec 18 10:37 PM'},{...two,time:'Dec 19 5:24 AM'}]
 const next=merge(old,live,true)
 a.deepEqual(next.rows,[live[0],old.rows[1],live[1]])
 a.equal(old.rows[2].time,'5:24 AM')
 a.deepEqual(merge(next,live,true),next)
 a.throws(()=>merge(old,[{...one,body:'another'},live[1]],true),/gap/)
})
test('returned campaign price refresh requires a matching shop card and media',()=>{
 const card=(side,price,id='1111111111111111111',img='a')=>({...msg(side,'免费样品\nCampaign\nID:'+id+'\n1个商品\nR$ '+price),pics:[img]})
 const tail=[msg('in','Tenho interesse'),msg('out','Qual modelo?')]
 const old={full:true,rows:[card('out','8,10'),msg('out','[图片 · 请在 TikTok 查看原图]'),card('in','8,10'),...tail]}
 const fresh=[card('out','8,35'),{...msg('out',''),pics:['x']},card('in','8,35'),...tail,input]
 const joined=merge(old,fresh,true)
 a.deepEqual(joined.rows,fresh)
 a.deepEqual(merge(joined,fresh,true),joined)
 for(const c of [card('in','8,35','2222222222222222222'),card('in','8,35',undefined,'x'),card('in','8,36')]){
  a.throws(()=>merge(old,[...fresh.slice(0,2),c,...tail,input],true),/gap/)
 }
})
test('a rendered image caption does not block a confirmed receipt',()=>{
 const intro={...msg('out','demoOi! Somos da ANBIUX e queremos te convidar'),pics:['image']}
 const caption={...intro,body:intro.body+'\n点击查看完整图片'},old={full:true,rows:[intro,input]}
 a.deepEqual(merge(old,[caption,input,out],true).rows,[caption,input,out])
 a.throws(()=>merge(old,[{...caption,pics:['other']},input,out],true))
})
test('partial trailing showcase notifications do not accumulate on rereads',()=>{
 const a1=msg('out','Agradecemos os links!'),a2=msg('in','Ficarei no aguardo'),s=msg('system','商品已添加到橱窗')
 const old={full:true,rows:[input,a1,a2,s,s,s]}
 a.deepEqual(merge(old,[a1,a2,s],false),old)
 a.deepEqual(merge(old,[a1,a2,s,out],false).rows,[...old.rows,out])
})
test('a loading campaign tile retains the earlier card when the rest of the chat matches',()=>{
 const c={...msg('out','免费样品\nCampaign\nID:7714606262188787457\n34个商品\nR$ 8,10'),pics:['a']},lazy=msg('out','[图片 · 请在 TikTok 查看原图]')
 const tail=[msg('out','Nosso produto'),msg('in','Quero trabalhar')],old={full:true,rows:[c,...tail]}
 a.deepEqual(merge(old,[lazy,...tail,out],true).rows,[...old.rows,out])
 a.throws(()=>merge(old,[lazy,tail[0],input],true),/gap/)
})
test('application lifecycle and shop counters can advance, never swap model, avatar or side',()=>{
 const card=(state,sku='3,2')=>({...msg('in',`免费样品申请\n${state}\n免费样品\nEscada ${sku} m\nPadrão\nR$ 615,00\n赚 R$ 43,05`+(state==='待审核'?'\n同意\n拒绝':'')),pics:['img']})
 const live=[card('内容处理中'),input]
 a.deepEqual(merge({full:true,rows:[card('已发货'),input]},live,true).rows,live)
 a.throws(()=>merge({full:true,rows:[card('已发货','3,8'),input]},live,true),/gap/)
 const item=count=>({...msg('out',`Case for tablet\n赚 R$ 6,92\n已售 ${count} 件R$ 98,85\n7% 佣金率`),pics:['sku']})
 const old={full:true,rows:[item(20),card('待审核'),out]},next=[item(22),card('已取消'),out,input]
 a.deepEqual(merge(old,next,true).rows,next)
 a.throws(()=>merge(old,[item(22),card('已取消','3,8'),out,input],true),/gap/)
})
test('an exact named invitation and a stable picture anchor a short chat',()=>{
 const intro=msg('out','demo Oi! Somos da ANBIUX e queremos te convidar para conhecer o produto no nosso vídeo!')
 const old={full:true,rows:[{...intro,body:intro.body+'\nEscada\n免费样品\nR$ 720,00',pics:['a']},{...msg('in',''),pics:['image']}]}
 a.deepEqual(merge(old,[intro,old.rows[1],input],true).rows,[...old.rows,input])
 a.throws(()=>merge(old,[intro,{...old.rows[1],pics:['wrong']},input],true),/gap/)
})
test('same campaign and images with repriced products retain the latest card',()=>{
 const card=(id,p)=>({...msg('out',`免费样品\nCampanha\nID:${id}\n2个商品\nR$ 8,10\nR$ ${p}`),pics:['a','b']})
 const old={full:true,rows:[card('7719837215053448978','8,78'),input]},latest=card('7719837215053448978','9,06')
 a.deepEqual(merge(old,[latest,input,out],true).rows,[latest,input,out])
 a.throws(()=>merge(old,[card('7719837215053448979','9,06'),input,out],true),/gap/)
})
test('partially rendered leading photo in a tail needs two independent anchors',()=>{
 const pic={...msg('out',''),pics:['photo']},lazy=msg('out','[图片 · 请在 TikTok 查看原图]'),x=msg('out','Qual seu modelo?'),y=msg('in','Cancelei o pedido')
 const old={full:true,rows:[out,pic,x,y]}
 a.deepEqual(merge(old,[lazy,x,y,input],true).rows,[...old.rows,input])
 a.throws(()=>merge(old,[lazy,y,input],true),/gap/)
 a.throws(()=>merge(old,[lazy,x,msg('in','Outra informação'),input],true),/gap/)
})
test('live prices in a shop invitation can refresh without changing a message, product or photo',()=>{
 const card=(price,model='3,8',img='a')=>({...msg('out','demo Oi! Somos da ANBIUX e queremos te convidar\nEscada '+model+' m\n免费样品\nR$ '+price),pics:[img]})
 const old={full:true,rows:[card('720,00'),msg('in','Eu quero a escada')]}
 const fresh=[card('698,40'),old.rows[1],out]
 a.deepEqual(merge(old,fresh,true).rows,fresh)
 a.deepEqual(merge(old,fresh,false).rows,fresh)
 for(const other of [card('698,40','3,2'),card('698,40','3,8','b')])a.throws(()=>merge(old,[other,...fresh.slice(1)],true),/gap/)
 for(const side of ['in','out'])a.throws(()=>merge({full:true,rows:[msg(side,'O preço é R$ 720,00'),input]},[msg(side,'O preço é R$ 698,40'),input,out],true),/gap/)
})
test('late invitation before the old history is recovered without losing a loaded image',()=>{
 const pic={...msg('in',''),pics:['photo']},intro=msg('out','Oi! Somos da loja, aqui está o brief'),last=msg('out','Obrigado pelo seu vídeo')
 const old={full:true,rows:[msg('in','Tenho interesse sim'),pic,last]}
 const visible=[intro,old.rows[0],msg('in','[图片 · 请在 TikTok 查看原图]'),last,out]
 const next=merge(old,visible,true)
 a.deepEqual(next.rows,[intro,...old.rows,out])
 a.deepEqual(merge(next,visible,true),next)
 a.throws(()=>merge(old,[intro,...visible.slice(1,3),msg('out','diferente'),out],true))
 a.throws(()=>merge(old,[intro,...visible.slice(1,4),...visible.slice(1)],true))
})
test('preserve history when joining a reply, no duplicate or gap overwrite',()=>{
 const old={rows:[msg('in','start'),input],full:true}
 const record=merge(old,[input,out],false)
 a.equal(record.rows.length,3);a.deepEqual(merge(record,[input,out],false),record)
 a.throws(()=>merge(record,[msg('in','other')],false))
})
test('receipt refresh retries reads only and preserves incoming messages',t=>{
 const engine=fs.mkdtempSync(path.join(os.tmpdir(),'tk-sync-'))
 t.after(()=>fs.rmSync(engine,{recursive:true,force:true}))
 const io={engine,atomic:(f,v)=>fs.writeFileSync(f,JSON.stringify(v)),read:f=>JSON.parse(fs.readFileSync(f)),wait(){}}
 let i=0
 const br={get:()=>({br:true,shop:'s',top:'aaa',profile:'aaa'}),threadRead:()=>({rows:++i===1?[input]:[input,out,msg('in','nova')],full:true})}
 a.ok(sync(br,'aaa','olá','s',io));a.equal(i,2)
 a.equal(io.read(path.join(engine,'threads/aaa.json')).rows.at(-1).body,'nova')
 a.equal(sync(br,'bbb','olá','s',io),false);a.equal(i,2)
 a.ok(fs.existsSync(path.join(engine,'reply-sync-retry/bbb.json')))
})
test('at most three distinct creators',()=>{
 const {group}=require('./detail-group.cjs')
 a.throws(()=>group(['a','b','c','d']));a.throws(()=>group(['a','a']))
})

test('bind reviewed text to raw platform key despite invitation cards and relative time in notices',()=>{
 const {inboundKey}=require('./panel-thread.cjs'),{historyKey}=require('./inbox.cjs')
 const cfg={shop:'br',store:'demo'},last={side:'in',body:'Olá!',time:'',image:false}
 const view={br:true,top:'demo',profile:'demo',shop:'br',visible:true,msgs:[
 {side:'out',image:true,body:'shop',time:''},{side:'in',body:'昨天 2:04 PM\n商品已添加到橱窗',time:'昨天 2:04 PM',image:false},last]}
 const record={full:true,rows:[{side:'out',body:''},{side:'system',body:'商品已添加到橱窗'},last]}
 const key=(v,r)=>inboundKey(cfg,'demo',v,r)
 a.equal(key(view,record),historyKey(cfg.store,'demo',view.msgs))
 for(const diff of [{profile:'other'},{shop:'wrong'},{draft:'busy'},{fail:true},{msgs:[{...last,body:'Oi'}]},{msgs:[{...last,side:'out'}]}])a.equal(key({...view,...diff},record),undefined)
 a.equal(key(view,{...record,full:false}),undefined)
})
