'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm')
// Verify the same serialized view that the IM reader runs.
test('showcase notices do not displace the last creator turn',()=>{
 const source=fs.readFileSync(path.join(__dirname,'inbox.cjs'),'utf8')
 const fn=source.slice(source.indexOf('function view()'),source.indexOf('function browser('))
 function read(lines){
  const elements=lines.map(innerText=>({innerText,querySelector:()=>null,querySelectorAll:()=>[],getAttribute:()=>null,classList:{contains:k=>k.endsWith('--left')}}))
  const document={querySelector:()=>null,querySelectorAll:s=>s.includes('.chatd-message')?elements:[],body:{innerText:''}}
  return vm.runInNewContext(fn+';view().msgs',{document,location:new URL('https://example.com/'),URL,URLSearchParams})
 }
 const cards=Array(16).fill('商品已添加到橱窗')
 assert.equal(read(['Aguardo a amostra',...cards]).at(-1).body,'Aguardo a amostra')
 assert.equal(read(['Oi',...cards,'免费样品申请已拒绝']).at(-1).body,'免费样品申请已拒绝')
 assert.equal(read(['Oi',...cards,'Obrigado']).at(-1).body,'Obrigado')
 assert.ok(read(cards).length<=1)
})
for(const recover of [true,false])test('refilter '+(recover?'recovers the missing account':'keeps a partial snapshot separate'),()=>{
 let switched=0,files=[]
 const partial={gap:'list-incomplete',count:41,expected:42},start=require('./im-start.cjs')
 const b={get:()=>({br:true,visible:true,shop:'br'}),reconnect(){},dual:()=>start.unansweredSnapshot(partial,()=>{switched++;return recover?{count:42}:partial},{})}
 const deps={'./inbox.cjs':{engine:'/test',read:()=>({shop:'br'}),browser:()=>b,check:assert.ok,wait:()=>{},atomic:f=>files.push(path.basename(f))},'./im-start.cjs':start,'./panel-control.cjs':{step(){},snapshot:r=>r.gap?null:r},'./reliability.cjs':{acquire(){},release(){}},path,fs:{existsSync:()=>false}}
 const m={exports:{}}
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'observe.cjs'),'utf8'),{module:m,require:n=>deps[n],process:{env:{}}})
 if(recover)assert.equal(m.exports.observe(true,true).count,42)
 else assert.throws(()=>m.exports.observe(true,true),/list-incomplete/)
 assert.equal(switched,recover?1:2)
 assert.deepEqual(files,recover?['panel-inbox.json']:[])
})
