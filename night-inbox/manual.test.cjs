const test=require('node:test'),a=require('node:assert/strict')
const {batch,signature,meter}=require('./manual.cjs')
test('empty needs no model, reorder by ID and reject malformed results',()=>{
 a.deepEqual(batch([],()=>a.fail()),[])
 let x=[{id:'a'},{id:'b'}],y=x.map(z=>({...z,action:'skip'}))
 a.deepEqual(batch(x,()=>[...y].reverse()),y)
 for(let bad of [[y[0]], [y[0],y[0]], [y[1],{id:'c',action:'skip'}], [{id:'a',action:'send'},y[1]]])a.throws(()=>batch(x,()=>bad))
})
test('stable across midnight, different inbound and new images must invalidate',()=>{
 const sig=(body,time='1:00 PM',image=false)=>signature([{side:'in',body,time,image}])
 a.equal(sig('Oi'),sig('Oi','昨天 1:00 PM'))
 a.notEqual(sig('Oi'),sig('Oi?'));a.notEqual(sig('Oi'),sig('Oi','1:00 PM',true))
})
test('usage accounted once',()=>{a.deepEqual(meter([{input_tokens:10000,cached_input_tokens:8000,output_tokens:100}]),[10100,0.58])})

test('context keeps unanswered messages and strips invitation boilerplate',()=>{
 const {compact}=require('./manual.cjs')
 let m=Array.from({length:8},(_,i)=>({from:'out',text:'shop\n'+i}))
 m.push({from:'in',text:'A16'},{from:'in',text:'Tenho uma ideia'})
 const z=compact(m,'shop')
 a.equal(z.length,6);a.equal(z.at(-3).text,'7');a.equal(z.at(-1).text,'Tenho uma ideia')
 a.equal(compact(m.slice(-2),'shop').length,2)
})
