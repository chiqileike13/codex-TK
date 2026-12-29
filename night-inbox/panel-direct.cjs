'use strict'
const {browser,engine,check,read,wait,atomic,valid}=require('./inbox.cjs'),{build,data,safe}=require('./panel-data.cjs'),{file}=require('./panel-sync.cjs'),review=require('./review.cjs'),path=require('path'),fs=require('fs')
const cfg=read(path.join(engine,'local.json')),store=data('touch'),lock=path.join(engine,'running')
function plan(p,m){
 const o=p.orders.find(x=>x.valid),a=p.samples.find(x=>x.stage==='待审核')
 if(o){
 const prod=/escada/i.test(o.title)?'a escada':/macbook/i.test(o.title)?'o kit para MacBook':'a capa para iPad'
 if(o.channel==='视频')return 'Oi! 💛 Obrigada por mostrar '+prod+' no TikTok! Seu vídeo já gerou pedidos na nossa loja. Que dúvida apareceu mais nos comentários? Adoraríamos pensar com você em um próximo vídeo respondendo a essa pergunta.'
 if(o.channel==='商品橱窗')return 'Oi! Obrigada por divulgar '+prod+' na sua vitrine! 💛 Vimos pedidos por lá. Você tem interesse em continuar a parceria? Como gostaria de apresentar o produto?'
 return 'Oi! Vimos pedidos de afiliado de '+prod.slice(2)+' vinculados ao seu perfil. Obrigada pela divulgação! Qual canal funcionou melhor pra você? Tem interesse em continuar a parceria?'
 }
 if(!a||!a.title)return ''
 const products=p.samples.filter(s=>s.stage==='待审核').map(s=>s.title).join(' ')
 const ipad=/ipad/i.test(products),mac=/macbook/i.test(products)
 if(ipad&&mac)return 'Oi! Vi seus pedidos de amostra 💗 Você tem um iPad de 10ª geração, um iPad A16 ou um MacBook Neo de 13″ (2026, A3404)? Qual produto gostaria de mostrar primeiro e como imagina o vídeo?'
 if(ipad)return 'Oi! Vi seu pedido da capa para iPad 💗 Seu iPad é de 10ª geração (10,9″) ou é o modelo com chip A16 (11″)? Em qual momento da sua rotina você mostraria a capa virando suporte?'
 if(mac)return 'Oi! Vi seu pedido do kit para MacBook 💗 Seu modelo é o MacBook Neo de 13″ de 2026 (A3404)? Que detalhe do kit você gostaria de destacar no vídeo?'
 if(/escada/i.test(products))return 'Oi! Vi seu pedido de amostra da escada. Qual modelo você quer mostrar e como imagina gravar a demonstração?'
 return ''
}
const openId=(br,n,cid)=>{check(/^\d{12,25}$/.test(cid),'cid');let a=br.get();check(!a.draft&&a.visible,'busy');const u=new URL('https://seller-br.tiktok.com/affiliate/im');u.searchParams.set('shop_id',cfg.shop);u.searchParams.set('creator_id',cid);u.searchParams.set('shop_region','BR');br.visitChat(u.href);let v=br.poll(x=>x.br&&x.top===n&&x.profile===n&&x.visible&&x.can,22);wait(1450);return br.get()}
const ids=new Map(data('links',[]).map(x=>[x.n,new URL(x.url).searchParams.get('cid')]))
function run(){
 const br=browser(cfg,true)
 function mismatch(p){
 const t=p.touch.text||'',order=p.orders.find(o=>o.valid),target=order?.title||p.samples[0]?.title||''
 if(!/Oi! Somos da ANBIUX|link anterior/.test(t))return false
 return /escada/i.test(target)&&/iPad/i.test(t)||/ipad/i.test(target)&&/MacBook/i.test(t)
 }
 const queue=build().people.sort((a,b)=>b.valid-a.valid).filter(p=>ids.has(p.n)&&(p.valid||p.samples.some(s=>s.stage==='待审核'))&&(p.contact!=='已联系'||mismatch(p))&&!store[p.n]?.status?.match(/pending|uncertain/))
 const put=(n,x)=>{store[n]={...x,at:new Date()};atomic(file('touch'),store);console.log(n,x.status)}
 function look(n){
 let a=br.get();check(!a.draft&&a.br,'busy')
 if(!a.visible){
 const r=require('child_process').spawnSync('powershell.exe',['-NoProfile','-Command','& ([scriptblock]::Create((Get-Content -LiteralPath $env:FOCUS -Raw))) $env:SHOP'],{env:{...process.env,FOCUS:path.join(__dirname,'focus.ps1'),SHOP:cfg.name},windowsHide:true});wait(500);a=br.get();check(a.visible&&!a.draft,'busy')
 }
 if(a.top===n&&a.profile===n&&a.selected[0]===n)return a
 return openId(br,n,ids.get(n))

 }
 const id=(a,n)=>a.br&&a.visible&&a.shop===cfg.shop&&a.top===n&&a.profile===n&&(a.selected.length===1&&a.selected[0]===n||a.selected.length===0&&a.cid===ids.get(n))&&!a.fail
 for(let p of queue){
 let n=p.n
 if(!safe(n)||review.held(review.load(),n))continue
 try{
 let a;try{a=look(n)}catch(e){throw e}
 if(!a){put(n,{status:'missing',next:'聊天搜索未找到，需从商品或样品入口查找'});continue}
 check(id(a,n)&&!a.draft,'identity')
 const m=a.msgs.filter(x=>!x.body.includes('在达人回复之前')),out=m.findLast(x=>x.side==='out'&&x.body.length>32&&!/免费样品申请|ID:/.test(x.body)),last=m.at(-1)
 const brief={last:last?.body.slice(-200),side:last?.side,text:out?.body.split('\n').slice(1).join(' ').slice(-450)}
 if(out&&(!mismatch(p)||last.side!=='out'||m.some(x=>x.side==='out'&&/pedidos na nossa loja|pedido de amostra da escada|pedido da capa para iPad/.test(x.body)))){put(n,{...brief,status:'history',next:last.side==='in'?'核对达人反馈':'已触达，等回复'});continue}
 if(!a.can||a.button!==1){put(n,{...brief,status:'blocked',next:'当前会话不可发送'});continue}
 if(p.profile.last==='Legal solicitei'){put(n,{...brief,status:'inspect',next:'申请已收到，本条按人工要求跳过'});continue}
 if(last?.side==='in'&&!/商品已添加到橱窗|申请|免费样品/.test(last.body)){put(n,{...brief,status:'inspect',next:'新来信需结合上下文'});continue}
 const pt=plan(p,m)
 if(!pt||!valid(pt)||process.argv[2]!=='--send'){put(n,{...brief,status:'inspect',next:'核实商品及合作方向'});continue}
 const same=x=>id(x,n)&&x.can&&x.button===1&&JSON.stringify(x.msgs.map(t=>t.body))===JSON.stringify(a.msgs.map(t=>t.body))
 const v=br.get();check(same(v)&&!v.draft,'changed')
 br.input(pt);wait(500);const w=br.get();check(same(w)&&w.draft===pt&&!review.held(review.load(),n),'guard')
 put(n,{status:'pending',draft:pt,next:'待回读，禁止重发'});br.send();wait(1750)
 const receipt=x=>x.top===n&&x.profile===n&&!x.fail&&!x.draft&&x.msgs.slice(-3).some(z=>z.side==='out'&&z.body.includes(pt))
 try{br.poll(receipt,8)}catch{check(receipt(openId(br,n,ids.get(n))),'unknown')}
 put(n,{status:'sent',text:pt,next:p.valid?'已问续合作意向':'等机型及拍摄计划'})
 require('./reply-sync.cjs').sync(br,n,pt,cfg.shop)
 }catch(e){if(store[n]?.status==='pending'){put(n,{...store[n],status:'uncertain',next:'结果待核，不重发'});if(br.get().draft)throw e;continue}if(e.message==='busy'||e.message==='guard')throw e;put(n,{status:'error',next:'读取异常 '+e.message})}
 }
 
}
if(require.main===module){fs.writeFileSync(lock,String(process.pid),{flag:'wx'});try{run()}finally{fs.unlinkSync(lock)}}
module.exports={plan}
