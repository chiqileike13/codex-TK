const fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path'),os=require('node:os')
const {cli,store}=JSON.parse(fs.readFileSync(path.join(os.homedir(),'Documents/ANBIUX-BR/nightly/engine/local.json'),'utf8').replace(/^\uFEFF/,''))
function page(command,...args){
 const r=cp.spawnSync(cli,['page',command,'--store-id',store,...args],{encoding:'utf8',windowsHide:true,timeout:35000,maxBuffer:8388608})
 if(r.status!==0)throw Error('Ziniao '+command+' unavailable')
 if(command==='visit')return
 return JSON.parse(r.stdout).data.data
}
function connect(){
const tabs=page('list').pages.filter(t=>/^https:\/\/www\.tiktok\.com\/tiktokstudio(?:[/?#]|$)/.test(t.url))
if(tabs.length!==1)throw Error('Expected one Studio tab, found '+tabs.length)
const tab=tabs[0]
const script=`JSON.stringify({route:location.pathname,zone:Intl.DateTimeFormat().resolvedOptions().timeZone,account:document.body.innerText.split(/\\s+/).some(x=>/^@?anberx$/.test(x)),files:document.querySelectorAll('input[type=file]').length,ready:document.body.innerText.includes('Selecionar vídeo')})`
const result=page('exec','--target-id',tab.targetId,'--base64',Buffer.from(script).toString('base64')).result
const view=typeof result==='string'?JSON.parse(result):result
return {view,call:(cmd,...args)=>page(cmd,'--target-id',tab.targetId,...args)}
}
module.exports=connect
if(require.main===module){
const {view}=connect();console.log(JSON.stringify(view))
if(view.zone!=='America/Sao_Paulo'||!(view.route==='/tiktokstudio'&&view.account||view.route==='/tiktokstudio/upload'&&view.files===1&&view.ready))process.exitCode=2

}

