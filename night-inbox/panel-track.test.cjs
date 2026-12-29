const {test}=require('node:test'),assert=require('node:assert/strict'),{track}=require('./panel-track.cjs')
test('apply the reviewed waiting status only for the identical product, scene and verified reply',()=>{
 const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'panel.html'),'utf8')
 const apply=Function('return '+html.match(/function reviewedWaiting\(p\)\{[\s\S]*?\n\}/)[0])()
 const p={n:'demo',workflow:{conflict:true},thread:{full:true,at:'a',rows:[{side:'in',body:'telhado'},{side:'out',body:'quando?'}]},tracks:[{id:'one',stage:'待审核',inferred:['暂停或冲突'],proof:{暂停或冲突:[0,0]},checks:{},values:{暂停或冲突:true},audit:{sceneReview:{n:'demo',id:'one',at:'a',turn:0,reply:'quando?',receipt:true}}}]}
 assert.equal(apply({...p,reviewHold:true}),false)
 assert.equal(apply({...p,thread:{...p.thread,at:'b'}}),false)
 assert.equal(apply({...p,tracks:[{...p.tracks[0],id:'two'}]}),false)
 assert.equal(apply({...p,thread:{...p.thread,rows:[...p.thread.rows,{side:'in',body:'oi'}]}}),false)
 assert.equal(apply(p),true)
 assert.equal(p.workflow.stage,'等待回复')
 assert.equal(p.workflow.conflict,false)
 assert.ok(!p.workflow.eligible)
})
const creator={n:'demo',profile:{},orders:[],samples:[{pid:'a',stage:'处理中',title:'iPad',sku:'IPAD-PINK-1'}]}
const sample={n:'demo',pid:'a',stage:'处理中',items:[]}
test('shipped and processing are separate actions',()=>{
 assert.equal(track(creator,[sample])[0].state,'待发布')
 assert.equal(track({...creator,samples:[{...sample,stage:'已发货'}]},[{...sample,stage:'已发货'}])[0].state,'在途')
 assert.equal(track(creator,[])[0].state,'待核实')
 assert.equal(track({...creator,profile:{stage:'video',url:'https://vt.tiktok.com/example'}},[sample])[0].state,'已交链接待核')
})
test('a valid order needs the same work and an attributed SKU for same-product totals',()=>{
 const r={...sample,items:[{id:'v',type:'视频',orders:1}]}
 const orders=[{id:'1',content:'v',pid:'b',valid:true},{id:'2',content:'v',pid:'a',valid:false},{id:'3',content:'other',pid:'a',valid:true}]
 let [t]=track({...creator,orders},[r])
 assert.equal(t.state,'已出单');assert.equal(t.items[0].valid,1);assert.equal(t.items[0].same,0)
 assert.equal(track(creator,[r])[0].state,'订单待核')
})
test('no orphaned completion triggers a reminder',()=>{
 assert.equal(track({...creator,samples:[{...sample,stage:'已完成'}]},[{...sample,stage:'已完成'}])[0].state,'待核实')
})
