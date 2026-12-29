const {build}=require('./panel-data.cjs'),{sync,fname}=require('./panel-thread.cjs'),fs=require('fs'),path=require('path'),{engine,read,browser,wait,atomic}=require('./inbox.cjs')
const cfg=read(path.join(engine,'local.json')),b=browser(cfg,true),fail={}
const pool={b,targets:build().people,names:new Set(build().people.map(p=>p.n))}
for(const {n} of build().people.sort((a,b)=>Number(!a.samples.length)-Number(!b.samples.length)||Number(!!b.approval)-Number(!!a.approval))){
 if(fs.existsSync(fname(n))&&read(fname(n)).full)continue
 if(fs.existsSync(path.join(engine,'running')))break
 try{sync(n,pool)}catch(e){
 fail[n]=e.message;atomic(path.join(engine,'thread-errors.json'),fail)
 const v=b.get();if(v.draft||v.query&&v.query!==n&&v.query!==pool.last)break
 if(v.query===n&&!v.draft)b.search('');if(e.message==='page-timeout'&&v.visible&&!v.draft){b.visitChat('https://seller-br.tiktok.com/affiliate/im?shop_id='+cfg.shop+'&shop_region=BR');wait(4500);b.poll(x=>x.br&&x.menu,18);pool.last=''}
 wait(500)
 }
}
const fin=b.get();if(fin.query===pool.last&&!fin.draft)b.search('');atomic(path.join(engine,'thread-errors.json'),fail);console.log('Done',Object.keys(fail).length)
