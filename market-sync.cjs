const fs=require('node:fs'), c=require('node:crypto'), z=require('node:zlib'),path=require('node:path')
const root=path.join(require('os').homedir(),'Documents','TK-Market'),src=root+'/source/',out=__dirname+'/docs/data/'
if(!fs.existsSync(src))process.exit(0)
const keyfile=root+'/master.bin'
if(!fs.existsSync(keyfile)&&process.argv.includes('--init')&&!fs.existsSync(out+'catalog.bin'))fs.writeFileSync(keyfile,c.randomBytes(32),{flag:'wx'})
const key=fs.readFileSync(keyfile)
function seal(bytes,id,k=key){
 const iv=c.randomBytes(12),cipher=c.createCipheriv('aes-256-gcm',k,iv)
 cipher.setAAD(Buffer.from(String(id)))
 return Buffer.concat([iv,cipher.update(bytes),cipher.final(),cipher.getAuthTag()])
}
function save(file,data){
 const temp=root+'/temp-'+process.pid
 fs.writeFileSync(temp,data)
 fs.copyFileSync(temp,file)
 fs.unlinkSync(temp)
}
if(fs.existsSync(root+'/login.bin')){
 const login=fs.readFileSync(root+'/login.bin')
 if(login.length===76&&(!fs.existsSync(out+'login.bin')||!fs.readFileSync(out+'login.bin').equals(login)))save(out+'login.bin',login)
}
const cache=root+'/state.json',state=fs.existsSync(cache)?JSON.parse(fs.readFileSync(cache)):{}
let changed=false
const catalog=JSON.parse(fs.readFileSync(root+'/catalog.json','utf8'))
const registry=root+'/reports.json'
const extra=fs.existsSync(registry)?JSON.parse(fs.readFileSync(registry,'utf8')):[]
// Only explicitly published HTML belongs here. Keep IDs stable across edits.
const publish=path.join(root,'publish')
fs.mkdirSync(publish,{recursive:true})
for(const file of fs.readdirSync(publish)){
 const m=file.match(/^(BR|MX|US)_(tk|amz|ml)_(.+)\.html$/i)
 if(!m)continue
 const rel='publish/'+file
 if(extra.some(x=>x.file===rel))continue
 const id=Math.max(25,...extra.map(x=>x.id))+1
 extra.push({id,file:rel,group:m[1].toUpperCase(),country:m[1].toUpperCase(),platform:m[2].toLowerCase(),title:m[3]})
 fs.writeFileSync(registry,JSON.stringify(extra,null,2))
}
const jobs=Array.from({length:21},(_,i)=>[i+1,src+(i+1)+(i===20?'.md':'.html')])
for(const item of extra){
 if(!Number.isSafeInteger(item.id)||item.id<22||jobs.some(([i])=>i===item.id))throw Error('Duplicate report id')
 const file=path.resolve(root,item.file)
 if(!file.startsWith(path.resolve(root)+path.sep)||!file.endsWith('.html'))throw Error('Bad report path')
 jobs.push([item.id,file])
 catalog.push([item.group,item.id,item.title,item.country,item.platform,item.type||'report'])
}
const expanded=root+'/catalog-expanded.json',next=JSON.stringify(catalog)
if(!fs.existsSync(expanded)||fs.readFileSync(expanded,'utf8')!==next)fs.writeFileSync(expanded,next)
jobs.push(['catalog',expanded])
for(const [id,file] of jobs){
 const stat=fs.statSync(file),stamp=stat.size+'-'+stat.mtimeMs
 if(!stat.size)throw Error('Empty file '+id)
 if(state[id]?.stamp===stamp && state[id].files.every(f=>fs.existsSync(out+f)))continue
 const raw=fs.readFileSync(file)
 if(fs.statSync(file).mtimeMs!==stat.mtimeMs)throw Error('Source changing')
 const buf=z.gzipSync(raw,{level:2}),files=[]
 for(let start=0,j=0;start<buf.length;start+=24000000,j++){
 const name=id+(j?'-'+j:'')+'.bin'
 const end=start+24000000
 const data=seal(buf.subarray(start,end),id+':'+j+':'+(end>=buf.length?1:0))
 save(out+name,Buffer.concat([Buffer.from([Number(end>=buf.length)]),data]))
 files.push(name)
 }
 for(const old of state[id]?.files||[])if(!files.includes(old)&&/^\d+-\d+\.bin$/.test(old))fs.unlinkSync(out+old)
 state[id]={stamp,files};changed=true
 console.log(id,buf.length)
}
if(changed)fs.writeFileSync(cache,JSON.stringify(state))
