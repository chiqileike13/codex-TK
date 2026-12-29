'use strict'
const path=require('node:path'),fs=require('node:fs')
const {engine}=require('./inbox.cjs')
function safe(t,names=[]){
 if(!t||t.length>1200||/[\u4e00-\u9fff]|https?:|www\.|@|#\S{8,}|(?:\d[\s.()\/+-]*){8,}|[\w+/=]{22,}|\b(?:cpf|celular|telefone|whats\w*|endereço|cep|pix|senha|código|email|e-mail|meu nome|me chamo|rg|rua|avenida|nascimento|contato|faturamento|gmv)\b|R\$|(?:\w+\.)+(?:com|br|net|org)\b/i.test(t))return false
 const words=new Set(t.toLowerCase().match(/[a-z0-9_.]+/g)||[])
 return !names.some(n=>n.length>=3&&(words.has(n.toLowerCase())||t.toLowerCase().includes(n.toLowerCase())&&n.length>=6))
}
function valid(source,result){
 const numbers=x=>(x.match(/\d+/g)||[]).sort().join('|')
 if(/^s[oó]\s+1\s+pergunta\b/i.test(source)&&/一个问题|一件事|问一下/.test(result))source=source.replace('1','um')
 return /[\u4e00-\u9fff]/.test(result)&&!/[<>]|https?:|无法翻译|请重试|翻译失败|字符上限|登录后|发生错误/.test(result)&&numbers(source)===numbers(result)
}
async function open(){
 const local=path.join(engine,'deepl-runtime/node_modules/playwright-core')
 const {chromium}=require(fs.existsSync(local)?local:path.join(require('os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core'))
 const browser=await chromium.launch({channel:'chrome',headless:true})
 const close=()=>browser.close()
 try{
 const context=await browser.newContext({locale:'zh-CN'})
 async function translate(t){
  if(!safe(t))throw Error('private-text')
  const p=await context.newPage()
  try{
   await p.goto('https://www.deepl.com/zh/translator#pt/zh/'+encodeURIComponent(t),{waitUntil:'domcontentloaded',timeout:45000})
   const editors=p.locator('[contenteditable=true]:visible'),src=editors.nth(0),dst=editors.nth(1)
   await dst.waitFor({timeout:35000})
   if(new URL(p.url()).origin!=='https://www.deepl.com'||await editors.count()!==2)throw Error('unexpected-page')
  let last='',stable=0
  for(let i=0;i<65;i++){
   await p.waitForTimeout(500)
   const x=(await src.innerText({timeout:3000})).trim(),y=(await dst.innerText({timeout:3000})).trim()
   if(!x)continue
   if(x.replace(/\s+/g,' ')!==t.replace(/\s+/g,' '))throw Error('source-mismatch')
   if(!valid(t,y)){stable=0;continue}
   if(y===last&&++stable>=2)return y
   if(last!==y)stable=0
   last=y
  }
  throw Error('no-verified-result')
  }finally{await p.close()}
 }
 return {translate,close}
 }catch(e){await close();throw e}
}
module.exports={open,safe,valid}
