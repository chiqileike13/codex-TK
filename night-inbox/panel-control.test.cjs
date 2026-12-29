'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {session,step,showcase}=require('./panel-control.cjs')
test('only matching active sync can be cancelled and acknowledged at checkpoint',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'board-')),a=session(dir,'threads'),b=session(dir,'messages')
 const prev=process.env.TK_BOARD_STOP
 try{
 assert.equal(a.stop(b.state.id),false)
 assert.equal(a.stop(a.state.id),true)
 process.env.TK_BOARD_STOP=b.flag;step()
 process.env.TK_BOARD_STOP=a.flag;assert.throws(()=>step(),/cancelled/)
 assert.equal(a.end(false),true);assert.equal(b.end(true),false)
 assert.equal(a.stop(a.state.id),false);assert.deepEqual(fs.readdirSync(dir),[])
 }finally{if(prev==null)delete process.env.TK_BOARD_STOP;else process.env.TK_BOARD_STOP=prev;fs.rmdirSync(dir)}
})
test('showcase distinguishes platform event from explicit creator statements',()=>{
 const row={side:'in',body:'Já adicionei os produtos à minha vitrine'}
 assert.equal(showcase([row]).status,'达人自述已添加')
 assert.equal(showcase([row,{side:'system',body:'商品已添加到橱窗',time:'today'}]).at,'today')
 for(const body of ['Não adicionei à vitrine','Como adiciono à vitrine?','Apareceu adicionar à vitrine'])assert.equal(showcase([{side:'in',body}]).count,0)
 assert.equal(showcase([{...row,side:'out'}]).count,0)
})
