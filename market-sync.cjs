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
if(process.argv.includes('--bind')){
 const pw=fs.readFileSync(0,'utf8').replace(/[\r\n]+$/,'')
 if(!pw)throw Error('Empty password')
 const salt=c.randomBytes(16)
 save(out+'login.bin',Buffer.concat([salt,seal(key,'login',c.pbkdf2Sync('BESDER\0'+pw,salt,1000000,32,'sha256'))]))
 process.exit(0)
}
const cache=root+'/state.json',state=fs.existsSync(cache)?JSON.parse(fs.readFileSync(cache)):{}
let changed=false
for(let i=1;i<=22;i++){
 const id=i===22?'catalog':i, file=i===22?root+'/catalog.json':src+i+(i===21?'.md':'.html')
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