'use strict'
const {createHash}=require('node:crypto')
function clean(t){return String(t||'').normalize('NFC').replace(/\s+/g,' ').trim().toLowerCase()}
function route(text){
 if(/^你已经连续向商家发送多条消息。建议等达人回复后再继续沟通，以免对达人造成打扰。感谢配合。$/.test(text))return 'skip'
 const t=clean(text).replace(/[.! ,\p{Extended_Pictographic}\uFE0F]+$/gu,'')
 if(/^(?:(?:legal|já|simm? acabei de) )?(?:solicitei|solicitar|já pedi|fiz a solicitação|aguardo (?:o )?retorno sobre a amostra|fico no aguardo da aprovação da amostra)$/.test(t)&&t!=='solicitar')return 'applied'
 if(/^https:\/\/(?:(?:vt|vm)\.tiktok\.com\/[\w-]+|(?:www\.)?tiktok\.com\/@[\w.]+\/video\/\d+)\/?$/i.test(text.trim()))return 'video'
 return 'inspect'
}
function key(r){
 if(!r.stamp||r.unread||!r.preview||r.preview.length>=96||/…|\.\.\.|\[图片\]/.test(r.preview))return null
 return createHash('sha256').update(JSON.stringify([r.name,r.stamp,clean(r.preview)])).digest('hex')
}
function retryOpen(open,recover){
 try{return open()}catch(e){
  if(!/^(session-timeout|target-stale|page-timeout|cli-page-click|cli-page-exec|row-moved|tab-hidden|chat-not-ready)$/.test(e.message))throw e
  recover(e.message);return open()
 }
}
function pending(x){
 if(['uncertain','changed','checking','read-error','queued'].includes(x.status))return true
 return !x.error&&['manual','needs-review','pending'].includes(x.status)
}
function queue(events,db){
 return events.filter(e=>{
  if(e.owner==='system')return false
  if(!pending(e))return false
  if(e.status==='uncertain'||e.status==='checking'||e.status==='changed')return true
  const p=db[e.name]
  if(p?.decision)return true
  if(e.start&&p?.resolvedAt===e.start)return false
  return !(p?.note&&e.id&&(p.msgId===e.id||p.ids?.includes(e.id)))
 })
}
function partial(r){return !!(r.end&&!r.ok&&Number.isInteger(r.count)&&r.events?.length)}
function partnership({followers,avgViews}={}){
 const known=x=>Number.isFinite(x)&&x>=0
 if((known(followers)&&followers>=50000)||(known(avgViews)&&avgViews>=1000))return 'retain'
 return 'reserve'
}
function compact(messages,shop){
 const i=messages.findLastIndex(m=>m.from==='out')
 return messages.filter((m,j)=>j>=i-3||m.from==='in').map(m=>({from:m.from,text:m.from==='out'&&shop&&m.text.startsWith(shop+'\n')?m.text.slice(shop.length+1):m.text}))
}
module.exports={compact,partnership,queue,partial,clean,route,key,retryOpen,pending}

function courtesy(msgs){
 const last=msgs.at(-1),prev=msgs.at(-2)
 if(!last||last.side!=='in'||last.image||prev?.side!=='out')return null
 const t=clean(last.body)
 if(/minha agenda está esgotada/i.test(last.body)&&/não consigo pegar a parceria por enquanto/i.test(last.body)&&/grata! até mais!$/i.test(last.body.trim())&&!last.body.includes('?'))return {action:'reply',reply:'Obrigada pelo carinho e por avisar! 💗 Entendo como a agenda fica corrida nessa época. Boas festas e, quando tiver disponibilidade, vai ser um prazer retomar a conversa!',reason:'档期已满，感谢并保留未来合作机会'}
 if(/caso tenha interesse em colaboração de outras escadas estou a disposição/i.test(last.body)&&!last.body.includes('?'))return {action:'reply',reply:'A gente que agradece pela confiança! 💛 Adorei saber que vocês também têm interesse em outras escadas. Qual modelo faria mais sentido para o público de vocês?',reason:'回应其他梯型合作意愿，了解需求'}
 const words=t.replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200d\s!.,]+/gu,'')
 const previous=clean(prev.body.split('\n').at(-1))
 if(!words&&/^[💗🩷💕❤💖😘🥰😍😊☺🙂👍🙏👏🙌🤍✨🤗🥳😉\p{Emoji_Modifier}\uFE0F\s]+$/u.test(t)){
 if(/^[💗🩷💕❤💖😘🥰😍😊☺🙂👍🙏👏🙌🤍✨🤗🥳😉\uFE0F\s]+$/u.test(previous))return {action:'skip',reason:'双方已互发表情，本轮收口'}
 return {action:'reply',reply:'🥰💗',reason:'回应友好表情'}
 }
 if(/^(ok)?(muito)?(obrigad[ao]|euqueagradeço|valeu|agradeço)$/.test(words))return {action:'reply',reply:'A gente que agradece! 💗',reason:'回应达人致谢'}
 return null
}
module.exports.courtesy=courtesy
module.exports.owner=function owner(e){
 if(['uncertain','read-error','pending','changed','checking','queued','video'].includes(e.status))return 'system'
 if(e.status==='held')return 'human'
 if(e.status!=='manual')return null
 const reason=e.reason||''
 if(/冲突|矛盾|危险|拒绝联系|暂停|不一致|不符|身份不明|归属不明|授权|促销|承重|价格|禁止|申请.{0,10}消失.{0,12}缺少对应申请记录/.test(reason))return 'human'
 if(/(?:截图|图片|原图|销售补证|成交补证|作品数据).{0,22}(?:待|需|尚未|先)(?:程序|人工|重新|进一步)?(?:核实|核验|识别|核对|复查|看图)/.test(reason))return 'system'
 if(/^(?:图片需结合原图复查|图片文字|图片识别失败|作品及截图待核对|仅作品或图片|先核官方电商视频|先核对本人视频|草稿未通过发送校验|内容未能完整提取|会话历史缺口|申请后待复核|申请后先核对已有资料)/.test(reason))return 'system'
 return 'system'
}
module.exports.directRead=function(br,p,n,shop){
 const current=br.get()
 const safe=x=>x.br&&x.shop===shop&&x.visible&&!x.query&&!x.draft&&!x.fail
 if(!safe(current)||p?.n!==n||!p.detail)throw Error('direct-unavailable')
 const u=new URL(p.detail),cid=u.searchParams.get('cid')
 if(u.origin!=='https://seller-br.tiktok.com'||u.pathname!=='/affiliate/creator/detail'||!/^\d{15,23}$/.test(cid)||
  ['shop_id','cname'].some(k=>u.searchParams.has(k)&&u.searchParams.get(k)!==(k==='cname'?n:shop)))throw Error('direct-identity')
 const link=new URL('/affiliate/im',u.origin)
 link.search=new URLSearchParams({shop_id:shop,shop_region:'BR',creator_id:cid})
 br.visitChat(link.href)
 return br.poll(x=>safe(x)&&x.cid===cid&&x.top===n&&x.profile===n&&x.msgs?.length&&!x.selected?.some(y=>y!==n),15,'direct-timeout')
}
module.exports.listEntry=function listEntry(view,shop){
 if(!view.visible||!view.br||view.shop!==shop||view.url!=='/affiliate/im'||view.draft||view.query||view.fail)
  throw Error('busy')
 if(!view.cid)return null
 const url=new URL('https://seller-br.tiktok.com/affiliate/im')
 url.search=new URLSearchParams({shop_id:shop,shop_region:'BR'})
 return url.href
}
// Runs in the existing shop tab. A virtual list may move between the CLI's
// selector check and its click. A fresh exact name lookup is navigation only.
module.exports.selectExactRow=function selectExactRow(n,shop,doc,url){
 if(doc.hidden||url.origin!=='https://seller-br.tiktok.com'||url.pathname!=='/affiliate/im'||
  url.searchParams.get('shop_id')!==shop||!/^[a-zA-Z0-9._]{1,64}$/.test(n))return false
 const input=doc.querySelector('input[placeholder="搜索用户"]'),draft=doc.querySelector('#imTextarea')
 if(input?.value!==n)return false
 // The empty inbox has no composer until a contact is selected. Never
 // switch away from an existing conversation if its editor is unavailable.
 if(draft){if(draft.value!=='')return false}
 else{
  const room=doc.querySelector('[class^="chatRoom-"]')
  if(room&&!String(room.firstElementChild?.className||'').startsWith('emptyWrapper-'))return false
  if(doc.querySelector('textarea,[contenteditable="true"],[data-conversation-id]'))return false
 }
 const hits=Array.from(doc.querySelectorAll('[class^="contactCard-"]'),e=>e.querySelector('[class^="uname-"]'))
  .filter(e=>e?.innerText.trim()===n&&(!e.getClientRects||e.getClientRects().length>0)&&!e.closest('[hidden],[aria-hidden="true"]'))
 if(hits.length!==1||hits[0].closest('a,button,[contenteditable="true"]'))return false
 hits[0].click()
 return true
}
// Only use for selecting a conversation, never for input or send.
module.exports.retryRead=function retryRead(open,restore){
 try{return retryOpen(open,restore)}catch(e){
  if(!['cli-page-click','tab-hidden','row-moved','chat-not-ready','scroll-stale'].includes(e.message))throw e
  restore(e.message,true)
  return open()
 }
}
module.exports.readOrder=function readOrder(previous){
 const done=new Map((previous?.events||[]).map(x=>[x.name,x.status]))
 const missed=new Set((previous?.handles||[]).filter(n=>!done.has(n)||['read-error','changed','checking','queued'].includes(done.get(n))))
 const rank=x=>x.unread?2:missed.has(x.name)?1:0
 return (a,b)=>rank(b)-rank(a)
}
module.exports.retryMissingHeader=function retryMissingHeader(a,n,shop,done){
 return !!(!done&&a.br&&a.visible&&a.shop===shop&&a.url==='/affiliate/im'&&!a.cid&&!a.draft&&!a.fail&&
  a.query===n&&a.selected?.length===1&&a.selected[0]===n&&a.profile===n&&!a.top&&a.can&&a.button===1&&a.msgs?.at(-1)?.side==='out')
}
