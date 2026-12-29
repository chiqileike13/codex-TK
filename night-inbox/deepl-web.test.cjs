'use strict'
const test=require('node:test'),a=require('node:assert/strict')
const {safe,valid}=require('./deepl-web.cjs'),{pending}=require('./translate-missing.cjs')
test('private data and mismatched numbers',()=>{
 for(const t of ['@example','tel 11999999999','https://tiktok.com','Código do vídeo','abc@mail.com','meu nome é Ana','example123 Oi'])a.equal(safe(t,['example123']),false)
 a.ok(valid('3,8 m','3.8 米'));a.ok(!valid('3,8 m','3.2 米'));a.ok(!valid('legal',''))
})
test('only delta and never twice',()=>{
 const item={n:'test',preview:'Quero colaborar!'}
 const v={inbox:{rows:[item,item]},people:[{n:'test',thread:{rows:[{side:'in',body:'outra mensagem'}]}}]}
 a.deepEqual(pending(v,{}).list,['Quero colaborar!'])
 a.deepEqual(pending(v,{'Quero colaborar!':'想合作'}).list,[])
 a.deepEqual(pending(v,{'Quero colaborar!':'想合作'},[{pt:'Muito obrigada!'}]).list,['Muito obrigada!'])
})
