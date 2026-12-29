'use strict'
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process'),{digest}=require('./reliability.cjs')
function describe(text){
 const t=text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,'')
 const parts=[]
 if(/pendentedeaprova/.test(t))parts.push('截图显示申请待审核')
 if(/amostragratis/.test(t))parts.push('出现免费样品字样')
 if(/ipad/.test(t))parts.push('iPad')
 if(/escada|anberx/.test(t)){
 parts.push('梯具')
 let size=t.match(/(?:^|[^0-9])([35][.,][2689])m/)
 if(size)parts.push(size[1].replace(',','.')+' 米')
 }
 return parts.length?'图片文字初识别 · '+parts.join('，')+'（以平台核实为准）':'图片文字不清，待看原图'
}
function overlay(){
 const row=[...document.querySelectorAll('.chatd-message--left')].at(-1)
 const x=row&&[...row.querySelectorAll('img')].find(x=>x.width>45&&x.naturalWidth>100&&!x.closest('.chatd-message-avatar,.core-image'))
 if(!x||document.getElementById('tk-local-picture'))return
 const img=new Image(),s=Math.min((innerHeight-6)/x.naturalHeight,(innerWidth-6)/x.naturalWidth,1)
 img.src=x.currentSrc||x.src;img.id='tk-local-picture'
 const w=Math.floor(x.naturalWidth*s),h=Math.floor(x.naturalHeight*s)
 img.style.cssText='position:fixed;inset:0 auto auto 0;pointer-events:none;background:white;z-index:2147483647;width:'+w+'px;height:'+h+'px'
 document.body.append(img);setTimeout(()=>img.remove(),12000)
 return [w,h]
}
function inspect(br,n,a){
 const {engine,atomic,read,identity,wait}=require('./inbox.cjs')
 const file=path.join(engine,'panel-picture-ocr.json'),notes=fs.existsSync(file)?read(file):{}
 const m=a.msgs.at(-1),before=a.msgs.at(-2)?.body?.trim().slice(-44)
 if(!identity(a,n)||!m.image||m.side!=='in'||!before)return
 const key=digest([n,m.platformId||m.time,before])
 if(notes[key])return notes[key].text
 const tmp=path.join(engine,'ocr-'+key+'.png')
 try{
 const size=br.threadRead('('+overlay.toString()+')()')
 if(!size)return
 try{
 wait(300)
 if(!br.threadRead('document.getElementById("tk-local-picture")?.naturalWidth>0'))return
 br.clip(size,tmp)
 }finally{br.threadRead('document.getElementById("tk-local-picture")?.remove();true')}
 if(!identity(br.get(),n))return
 const r=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command','& ([scriptblock]::Create((Get-Content -LiteralPath $env:TK_OCR -Raw))) $env:TK_CLIP'],{windowsHide:true,encoding:'utf8',timeout:8500,env:{...process.env,TK_OCR:path.join(__dirname,'panel-ocr.ps1'),TK_CLIP:tmp}})
 if(r.status!==0)return
 const text=describe(r.stdout)
 notes[key]={n,before,time:m.time,text,at:new Date()}
 atomic(file,notes);return text
 }finally{fs.rmSync(tmp,{force:true})}
}
module.exports={describe,inspect}
