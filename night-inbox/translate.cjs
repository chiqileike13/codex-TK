const urls=/(https?:\/\/[^\s<>"']+|\r?\n)/g
function use(s){return !/^(?:https?:|ID:|R\$|\d+%|Padrão$|\[图片|ROSIMEIRE LACERDA DOS SANTOS|\d+:\d+ [AP]M$|#\S{15,})/.test(s)&&/[A-Za-zÀ-ÿ]{2,}/.test(s)&&!/[\u4e00-\u9fa5]/.test(s)}
function key(s,n){return s.replace(new RegExp('^'+n.replaceAll('.','\\.')+'(?=\\s|Oi|Olá)','i'),'').trim().replace(/\s+/g,' ')}
function convert(s,n,db,add){
 return s.split(urls).map(part=>{
 const txt=part.trim(),k=key(txt,n)
 if(!use(k))return part
 if(add)add(k)
 const out=db[k]
 return out?part.replace(txt,(txt.length>k.length&&txt.toLowerCase().startsWith(n.toLowerCase())?n+' ':'')+out):part
 }).join('')
}
module.exports={convert}
