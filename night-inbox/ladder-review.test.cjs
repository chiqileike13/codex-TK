const test=require('node:test'),a=require('node:assert/strict'),{evaluate}=require('./ladder-review.cjs')
function check(fans,avg,msg='Vou mostrar no quintal',brief=true){
 const p={fans,avg,creative:{brief},thread:{rows:[{side:'out',body:'https://anbiux-br.pages.dev/inox-38/'},{side:'in',body:msg}]}}
 evaluate(p,'3.8 '+msg.toLowerCase(),[{sku:'BXG-3.8-A',pid:'1'}])
 return p.advice.decision
}
test('梯子单项达标',()=>{a.equal(check('10 万',0),'A');a.equal(check(0,'2,000'),'A');a.equal(check(99999,1999),'C')})
test('梯子实质拍法与当款参考',()=>{a.equal(check(100001,2000,'Ok'),'C');a.equal(check(100001,2000,undefined,false),'C')})
test('低于两项且明确无经验才不建议',()=>{a.equal(check(10,1,'Nunca vendi escadas'),'B');a.equal(check(10,'-','Nunca vendi escadas'),'C')})
