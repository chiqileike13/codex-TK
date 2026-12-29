'use strict'
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
function last(){
 const id=process.env.CODEX_THREAD_ID
 if(!/^[0-9a-f-]{36}$/i.test(id||''))return null
 const day=new Date(parseInt(id.replaceAll('-','').slice(0,12),16))
 for(const shift of [0,1,-1]){
 const dir=path.join(os.homedir(),'.codex','sessions',new Date(+day+shift*86400000).toISOString().slice(0,10).replaceAll('-','/'))
 if(!fs.existsSync(dir))continue
 const name=fs.readdirSync(dir).find(x=>x.endsWith(id+'.jsonl'));if(!name)continue
 const f=path.join(dir,name),fd=fs.openSync(f,'r')
 try{
 const size=fs.statSync(f).size,buf=Buffer.alloc(Math.min(2048000,size))
 fs.readSync(fd,buf,0,buf.length,size-buf.length)
 for(let s of buf.toString().split('\n').reverse()){
 if(!s.includes('"type":"token_count"'))continue
 try{let a=JSON.parse(s);if(a.payload.info?.total_token_usage)return {at:a.timestamp,...a.payload.info.total_token_usage}}catch{}
 }
 }finally{fs.closeSync(fd)}
 }
 return null
}
function delta(a,b){
 if(!a||!b)return null
 const input=b.input_tokens-a.input_tokens,cached=b.cached_input_tokens-a.cached_input_tokens,output=b.output_tokens-a.output_tokens
 if(cached<0||input<cached||output<0)return null
 return {total:input+output,cached,input:input-cached,output,standard:+(((input-cached)*200+cached*10+output*1000)/1000000).toFixed(4)}
}
module.exports={last,delta}
if(require.main===module)console.log(last())

function phases(points,starts){
 const rows=starts.map(([from,label])=>({from,label,calls:0,input:0,cached:0,output:0,total:0}))
 let prev
 for(const p of points){
  const row=rows.findLast(r=>p.time>=r.from)
  if(prev&&p.total_tokens===prev.total_tokens)continue
  if(row){
   if(!prev)throw Error('missing baseline')
   const d=delta(prev,p)
   if(!d||d.total!==p.total_tokens-prev.total_tokens||p.l!=null&&p.l!==d.total)throw Error('inconsistent usage')
   for(const key of ['input','cached','output','total'])row[key]+=d[key]
   row.calls++
  }
  prev=p
 }
 return rows
}
module.exports.phases=phases
