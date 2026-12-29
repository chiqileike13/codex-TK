const test=require('node:test'),a=require('node:assert/strict')
const {decode,verify}=require('./pending-list.cjs')
const row=['','','.\nname\nNickname','','','','','','1 条申请']
const item={id:'9007199254740993001',pid:'9007199254740993011',skuId:'9007199254740993021',title:'Escada 3,8 m',status:10,remaining:7200000,sourceCode:0}
const r={n:'name',count:1,ids:[item.id],items:[item],more:false}
test('legacy panel resolves new product names only for matching snapshots',()=>{
 const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'panel.html'),'utf8')
 const hydrate=require('node:vm').runInNewContext('('+html.match(/function hydratePending\(view\)\{[\s\S]*?\n\}/)[0]+')')
 const group={n:'name',items:[{...item,title:'Impressora térmica'}]}
 const live=require('./pending-list.cjs').withIndex({counts:[]},{at:'t',pendingRecords:[group]})
 const s={stage:'待审核',title:''},view={people:[{n:'name',samples:[s]}],sampleLive:live,pendingAt:'old'}
 hydrate(view);a.equal(s.title,'')
 view.pendingAt='t';hydrate(view);hydrate(view)
 a.equal(s.title,group.items[0].title);a.equal(s.application,item.id)
})
test('retain exact platform id and reject cross-account, partial and non-pending data',()=>{
 const v=decode(row,r)
 a.equal(v.items[0].id,item.id)
 for(const q of [{n:'other'},{count:2},{ids:['other']},{items:[]},{more:true},{items:[{...item,status:20}]},{items:[{...item,id:Number(item.id)}]}])
  a.throws(()=>decode(row,{...r,...q}))
})
test('matched counts cannot conceal duplicate ids or a missing group',()=>{
 const v=decode(row,r)
 a.equal(verify([v],1),1)
 a.throws(()=>verify([v],2))
 a.throws(()=>verify([v,{...v,n:'other'}],2))
 a.throws(()=>verify([v,v],2))
})
