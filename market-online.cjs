const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),z=require('node:zlib')
const h=require('./market-handoff.cjs')
const root=path.join(require('node:os').homedir(),'Documents','TK-Market')
if(h.root!==root)throw Error('线上核对仅允许登记的本机发布目录')
const key=fs.readFileSync(path.join(root,'master.bin'))
async function checkSite(c,m,h){
 const id=h.ids[c],chunks=[]
 for(let n=0;n<32;n++){
  const file=id+(n?'-'+n:'')+'.bin'
  const url='https://chiqileike13.github.io/codex-TK/data/'+file+'?v='+Date.now()
  const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(90000)})
  if(!r.ok)throw Error('Pages HTTP '+r.status)
  const b=Buffer.from(await r.arrayBuffer()),dec=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(1,13))
  dec.setAuthTag(b.subarray(-16));dec.setAAD(Buffer.from(id+':'+n+':'+b[0]))
  chunks.push(dec.update(b.subarray(13,-16)),dec.final())
  if(b[0]===1)break
 }
 const digest=h.hash(z.gunzipSync(Buffer.concat(chunks)))
 if(digest!==m.sites[c].htmlSha256)throw Error(c+' 线上与本地版本不一致')
 if(c==='index')return {site:c,id,digest}
 const auth=crypto.createHash('sha256').update(key).update('tk-market/edit-auth/v1').digest('hex')
 const r=await fetch('https://tk-market-edits.chiqileike13.workers.dev/v1/'+id,{redirect:'error',headers:{Authorization:'Bearer '+auth},signal:AbortSignal.timeout(20000)})
 if(!r.ok)throw Error('云端编辑 HTTP '+r.status)
 const v=await r.json()
 let reviews=0
 if(v.body){
  const b=Buffer.from(v.body,'base64'),dec=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12))
  dec.setAuthTag(b.subarray(-16));dec.setAAD(Buffer.from('draft:'+id))
  const data=JSON.parse(z.gunzipSync(Buffer.concat([dec.update(b.subarray(12,-16)),dec.final()])))
  for(const k of Object.keys(data))if(k.startsWith('market-review-'))reviews+=Object.keys(JSON.parse(data[k])).length
  const to=path.join(h.directory(),'.handoff','draft-'+id+'-'+v.rev+'.bin')
  if(!fs.existsSync(to))fs.writeFileSync(to,b,{flag:'wx'})
 }
 return {site:c,id,digest,revision:v.rev,reviews}
}
async function verify(h){
 const m=h.run('check')
 const result=await Promise.all(Object.keys(h.ids).map(c=>checkSite(c,m,h)))
 if(h.run('check').revision!==m.revision)throw Error('核验期间版本发生变化')
 const file=path.join(h.directory(),'.handoff','online.json')
 fs.writeFileSync(file,JSON.stringify({checkedAt:new Date().toISOString(),revision:m.revision,sites:result},null,2))
 for(const r of result)console.log(r.site,'SHA256 OK',r.revision==null?'':'cloud rev '+r.revision+' / reviews '+r.reviews)
}
async function main(){
 if(!process.argv.includes('--categories'))await verify(h)
 if(process.argv.includes('--categories')||fs.existsSync(path.join(h.categories.directory(),'manifest.json')))await verify(h.categories)
}
main().catch(e=>{console.error(String(e.message).slice(0,100));process.exitCode=1})
