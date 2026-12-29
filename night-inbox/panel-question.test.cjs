const test=require('node:test'),assert=require('node:assert/strict')
const {anchor,question,candidate}=require('./panel-question.cjs')
const p={n:'example',thread:{at:'2026-01-02',rows:[{side:'in',body:'oi'}]}}
const item={anchor:anchor(p.thread.rows),question:'请选择',options:['A','B'],at:'2026-01-01'}
test('审核选项只记录本账号本次问题，拒绝跨账号和越界输入',()=>{
 const q=question(p,item,{}),x={id:q.id,n:p.n,choice:0},person={...p,question:q}
 assert.equal(q.choice,null)
 assert.equal(candidate(person,x).answer,'A')
 for(const bad of [{n:'two'},{id:'wrong'},{choice:-1},{choice:2},{choice:null},{choice:'1'}])assert.equal(candidate(person,{...x,...bad}),null)
 assert.equal(question(p,item,{[q.id]:candidate(person,x)}).choice,0)
})
test('新会话及改稿不沿用旧选项',()=>{
 const old=question(p,item,{})
 const changed=question({...p,thread:{...p.thread,rows:[...p.thread.rows,{side:'in',body:'nova'}]}},item,{[old.id]:{choice:0}})
 assert.notEqual(changed.id,old.id)
 assert.notEqual(changed.question,old.question)
 assert.equal(changed.choice,null)
 assert.notEqual(question({...p,draftReview:{pt:'outro'}},item,{}).id,old.id)
})
test('没有样品或只有图片也可分流',()=>{
 const q=question({n:'example',reviewReason:'图片待核'},null,{})
 assert.ok(q.options.length>=2)
 assert.match(q.question,/图片待核/)
})

test('已明确处理方向且已有草稿时显示核稿选项，不重复问旧问题',()=>{
 const q=question({...p,draftReview:{pt:'Exemplo'}},item,{})
 assert.match(q.question,/草稿/)
 assert.notEqual(q.question,item.question)
})
