const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict')
const dir=path.resolve(__dirname,'../../../..','build/br-plan-1218')
const read=f=>JSON.parse(fs.readFileSync(path.join(dir,f),'utf8').replace(/^\uFEFF/,''))

function classify(r,posts,now){
 if(r.blocked)return '素材校验失败'
 const at=Date.parse(r.date+'T'+r.br+':00-03:00')
 assert(Number.isFinite(at))
 if(r.receipt){
  assert(r.receipt.id===r.id&&r.receipt.time===r.shanghai&&/^\d{19}$/.test(r.receipt.video))
  return posts.some(p=>p.id===r.receipt.video&&p.time===r.br)?'后台与回执一致':'已有回执，禁止重发，待复核'
 }
 if(r.uploaded)return '上传已登记，禁止重复上传，待核对'
 if(posts.some(p=>p.time===r.br))return '时段已占，待核对'
 if(at<=now)return '时段已过'
 return '待处理'
}
function run(){
 const {day,items}=JSON.parse(cp.execFileSync(process.execPath,[path.join(__dirname,'day.cjs'),...(process.argv[2]?['preview',process.argv[2]]:[])],{encoding:'utf8'}))
 if(!items.length)return console.log('排期外，退出')
 const products=read('products.json'),board=read('authorized.json')
 const report=path.join(dir,day+'-brief.md')
 let posts=[],reason='',verified=false
 try{
 const {view,call}=require('./ziniao.cjs')()
 const exec=source=>call('exec','--base64',Buffer.from(source).toString('base64')).result
 const visit=route=>call('visit','--url','https://www.tiktok.com/tiktokstudio'+route,'--wait-until','domcontentloaded')
 function wait(source){
  for(let i=0;i<50;i++){
   const v=exec(source)
   if(v)return v
   Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,600)
  }
  throw Error('Studio 页面未就绪')
 }
 assert.equal(view.zone,'America/Sao_Paulo')
 if(view.route==='/tiktokstudio/upload'&&!view.ready)throw Error('上传页可能有草稿，保留现场')
 assert(['/tiktokstudio','/tiktokstudio/content','/tiktokstudio/upload'].includes(view.route))
 if(view.route!=='/tiktokstudio')visit('')
 wait('document.body.innerText.split(/\\s+/).some(x=>/^@?anberx$/.test(x))')
 assert(require('./ziniao.cjs')().view.account)
 visit('/content')
 const data=JSON.parse(wait(`document.querySelector('a[href*="/@anberx/video/"]')&&JSON.stringify({text:document.body.innerText,links:Array.from(document.links).filter(a=>a.pathname.includes('/video/')).map(a=>[a.pathname,a.innerText])})`))
 const parts=new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'short',timeZone:'UTC'}).formatToParts(new Date(day))
 const prefix=Number(day.slice(-2))+' de '+parts.find(p=>p.type==='month').value.replace('.','')+', '
 for(const [url,caption] of data.links){
  const id=url.match(/^\/@anberx\/video\/(\d{19})$/)?.[1]
  assert(id)
  const start=caption&&data.text.indexOf(caption)
  if(typeof start!=='number'||start<0)continue
  const line=data.text.slice(start+caption.length).trim().split('\n')[0]
  if(line.startsWith(prefix))posts.push({id,time:line.slice(prefix.length).split(' ')[0].padStart(5,'0')})
 }
 if(data.text.split(prefix).length-1!==posts.length)throw Error('当日作品时间需人工核验')
 verified=true
 }catch(e){reason=e.message.split('\n')[0].slice(0,100)}
 const rows=items.map(x=>{
  const r={...board.find(v=>v.id===x.id),...x}
  const sku=({'iPad紫闪':'IPAD-PURPLE','Mac黑闪':'MAC-BLACK'})[r.type]||r.sku
  const status=classify({...r,uploaded:fs.existsSync(path.join(dir,r.hash+".upload"))},posts,Date.now())
  return [r.id,r.type,r.br,r.shanghai,products[sku]||'待核链接',status==='待处理'&&!verified?'后台未核实':status,r.receipt?'https://www.tiktok.com/@anberx/video/'+r.receipt.video:'']
 })
 const note=''
 const lines=['# @anberx 视频预约简报 · '+day,'',verified?'Studio 已核对，当天列表匹配 '+posts.length+' 条。':'暂停提交。'+reason,note,'','|素材|款式|巴西时间|北京时间|商品候选|状态|回执|','|---|---|---|---|---|---|---|',...rows.map(row=>'|'+row.join('|')+'|')]
 fs.writeFileSync(report,lines.join('\n'))
 console.log(lines.join('\n'))
 if(!verified)process.exitCode=2
}
module.exports=classify
if(require.main===module)run()




