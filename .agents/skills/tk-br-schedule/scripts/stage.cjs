const fs=require('fs'),path=require('path'),cp=require('child_process'),assert=require('assert/strict'),os=require('os')
const dir=path.resolve(__dirname,'../../../../build/br-plan-1218'),engine=path.join(os.homedir(),'Documents/ANBIUX-BR/nightly/engine')
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))
const {cli,store}=read(path.join(engine,'local.json')),cfg=read(path.join(engine,'studio-folder.json'))
const run=(name,...args)=>cp.execFileSync(process.execPath,[path.join(__dirname,name+'.cjs'),...args],{encoding:'utf8',windowsHide:true})
const sleep=ms=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms)
function page(cmd,...args){for(let i=0;;i++){try{return raw(cmd,...args)}catch(e){if(i>=3||!['list','screenshot','snapshot'].includes(cmd))throw e;sleep(1200)}}}
function raw(cmd,...args){
 const r=cp.spawnSync(cli,['page',cmd,'--store-id',store,...args],{encoding:'utf8',windowsHide:true,timeout:55000,maxBuffer:16000000})
 if(cmd==='visit'&&r.status===0)return
 if(!r.stdout)throw Error(cmd+' failed '+r.status+' '+r.stderr.slice(0,120))
 const o=JSON.parse(r.stdout)
 if(!o.ok)throw Error(cmd+' '+o.error?.type)
 return o.data
}
const tab=()=>{const ts=page('list').data.pages.filter(t=>/^https:\/\/www\.tiktok\.com\/tiktokstudio(?:[/?#]|$)/.test(t.url));assert.equal(ts.length,1);return ts[0]}
const target=tab().targetId
const call=(cmd,...args)=>page(cmd,'--target-id',target,...args)
const js=code=>JSON.parse(call('exec','--base64',Buffer.from(`JSON.stringify((()=>{const q=s=>document.querySelector(s),a=s=>Array.from(document.querySelectorAll(s)),b=document.body,t=b.innerText,inputs=a('input'),checks=a('input[type=checkbox]'),btn=x=>a('button').filter(e=>e.innerText===x&&e.offsetWidth&&!e.disabled).at(-1),click=x=>a('button,span,div,label').filter(e=>e.innerText?.trim()===x&&e.offsetWidth).at(-1).click(),set=(e,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}))};${code}})()??null)`).toString('base64')).data.result)
function wait(expr,n=60){for(let i=0;i<n;i++){let v;try{v=js('return '+expr)}catch(e){if(!e.message.includes('TIMEOUT')||i>=n-1)throw e;sleep(1800);continue}if(v)return v;sleep(800)}throw Error('timeout '+expr.slice(0,75))}
const visit=route=>call('visit','--url','https://www.tiktok.com/tiktokstudio'+route,'--wait-until','domcontentloaded')
function get(day,id){const r=JSON.parse(run('day','preview',day)).items.find(i=>i.id===id);assert(r&&!r.blocked&&!r.receipt);return r}
function upload(r){
 const {id,date,hash,file}=r
 assert.equal(cfg.store,store)
 const root=fs.realpathSync(cfg.folder)
 assert.equal(root,path.resolve(cfg.folder))
 const dst=path.join(root,path.basename(file))
 assert(!fs.existsSync(path.join(dir,hash+'.upload')))
 assert(fs.readFileSync(path.join(dir,date+'-brief.md'),'utf8').includes('|'+id+'|'+r.type+'|'+r.br+'|'+r.shanghai+'|')&&fs.readFileSync(path.join(dir,date+'-brief.md'),'utf8').split('\n').some(x=>x.startsWith('|'+id+'|')&&x.includes('|待处理|')))
 if(!fs.existsSync(dst))fs.copyFileSync(file,dst,fs.constants.COPYFILE_EXCL)
 assert(fs.lstatSync(dst).isFile()&&require('crypto').createHash('sha256').update(fs.readFileSync(dst)).digest('hex')===hash)
 assert(js("return location.pathname==='/tiktokstudio/content'&&!!q('a[href*=\"/@anberx/video/\"]')&&Intl.DateTimeFormat().resolvedOptions().timeZone==='America/Sao_Paulo'"))
 visit('/upload?from=creator_center&tab=video')
 wait("a('input[type=file]').length===1&&t.includes('Selecionar vídeo')")
 assert(tab().targetId===target&&JSON.stringify(call('snapshot')).includes('Selecionar vídeo'))
 run('guard','claim',id,date)
 const o=call('upload','--file',dst,'--purpose','file','--hint','Selecionar vídeo')
 console.log(id,o.stage,o.confirmationRequired)
 if(o.stage==='confirmation_pending'||o.confirmationRequired&&!o.uploadConfirmed){
 fs.writeFileSync(path.join(engine,hash+'.pending.json'),JSON.stringify(o),{flag:'wx'})
 run('guard','confirmation_pending',id,date);throw Error('confirmation_pending')
 }
 assert(o.attached&&['input_consumed','input_attached'].includes(o.stage))
 wait('t.includes('+JSON.stringify(path.basename(file))+')&&t.includes("Enviado")',90)
 run('guard','uploaded',id,date)
 console.log(id,'Enviado')
}
module.exports={run,js,visit,wait,call,dir,read,get,upload,sleep}
if(require.main===module)upload(get(...process.argv.slice(2)))



