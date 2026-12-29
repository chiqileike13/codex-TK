const test=require('node:test'),a=require('node:assert/strict'),{key,attach,score,validate,advance,advances}=require('./product-track.cjs')
test('one reviewed ladder scene does not block progress or waive a later proposal',()=>{
 const s={n:'a',pid:'1',sku:'BXG-3.8-A',stage:'待审核'},rows=[{side:'out',body:'Escada de inox de 3,8 m'},{side:'in',body:'Vou subir no telhado com a escada de 3,8 m'}]
 const p={n:'a',samples:[s],thread:{rows}},r={values:{}},db={[key('a',s)]:r}
 const blocked=()=>{attach([p],db,{});return !!p.tracks[0].values.暂停或冲突}
 a.ok(blocked())
 r.reviewedScene=require('./product-track.cjs').sceneKey(rows,1)
 a.ok(!blocked())
 r.values.暂停或冲突=true;a.ok(blocked());delete r.values.暂停或冲突
 rows.push({side:'out',body:'Obrigada!'}, {...rows[1]})
 a.ok(blocked())
})
test('scoring boundaries and missing values',()=>{
 a.deepEqual(score({},null,null,true),{lo:0,hi:100,level:'待核'})
 const v={意愿:true,创意:true,反馈:true,多拍:true,gmv:5000,units:30,videos:[[5000,101]]}
 a.equal(score(v,100000,0,true).lo,100)
 a.equal(score({...v,videos:[[99,10]]},99999,1999,true).lo,55)
 a.equal(validate({units:-1}),false);a.equal(validate(v),true)
})
test('independent products, confirmed receipt and no newer inbound',()=>{
 const s={n:'a',pid:'1',sku:'MAC-PINK-7',stage:'待审核'},p={n:'a',fans:100000,samples:[s,{...s,sku:'other'}],thread:{rows:[{side:'out',body:'ok'}]}}
 const db={[key('a',s)]:{values:{型号:true}}},e={a:{handle:'a',at:new Date(1000),status:'sent',reply:'ok'}}
 attach([p],db,e,1000+48*36e5);a.equal(p.tracks[0].states.型号,true);a.equal(p.tracks[1].states.型号,null);a.ok(p.tracks[0].stale)
 p.thread.rows.push({side:'in',body:'oi'});attach([p],db,e);a.ok(!p.tracks[0].stale)
 a.equal(advance('a',[s],p.thread.rows,{}),'核对型号');a.ok(!advances('核对型号','Obrigada por solicitar!'))
})

test('six prerequisites AND any one verified route, independent of score',()=>{
 const {gate}=require('./product-track.cjs'),s={stage:'待审核',pid:'1',sku:'BXG-3.8-B'},v={型号:true,双向交流:true,创意:true},f={family:'梯子',brief:true}
 const run=(p={},x={},y={},z={},lock=false)=>gate({n:'a',fans:2000,avg:100,...p},{...s,...y},{...v,...x},{...f,...z},[],true,lock).recommended
 a.ok(run({fans:100000}));a.ok(run({avg:2000}));a.ok(!run({fans:99999,avg:1999}))
 a.ok(run({fans:50000},{},{},{family:'Mac'}))
 a.ok(run({},{已核作品:true,videos:[[0,1],[null,100],[3,0]]}))
 a.ok(!run({},{已核作品:true,videos:[[10000,99]]}))
 a.ok(!run({},{videos:[[2,301]]}));a.ok(run({},{同类出单:true}));a.ok(run({},{已核战绩:true,units:1}))
 a.ok(!run({},{units:12}));a.ok(!run({},{同类出单:true},{stage:'已发货'}))
 for(const k of ['型号','双向交流','创意'])a.ok(!run({avg:2000},{[k]:false}))
 a.ok(!run({avg:2000},{},{},{brief:false}));a.ok(!run({avg:2000},{},{},{},true))
 a.ok(!run({avg:2000},{暂停或冲突:true}));a.ok(run({avg:2000,draftReview:{}}))
 a.ok(run({avg:1000},{},{},{family:'Mac'}));a.ok(!run({avg:999},{},{},{family:'iPad'}))
 a.ok(run({},{无同类视频:true,已核最佳视频:true,bestLikes:501}))
 a.ok(!run({},{无同类视频:true,已核最佳视频:true,bestLikes:500}))
 a.ok(!run({},{已核最佳视频:true,bestLikes:9999}))
 a.ok(!run({},{无同类视频:true,bestLikes:9999}))
 const w={category:'梯子',verified:true,url:'ok',likes:300,author:'a'}
 a.ok(run({works:[w]}));a.ok(!run({works:[{...w,author:'other'}]}))
 a.ok(!run({works:[{...w,category:'桌子'}]}))
})

test('1A verified creator submission only, strictly over 500, no matching category',()=>{
 const s={stage:'待审核',pid:'1',sku:'BXG-3.8-B'},v={型号:true,双向交流:true,创意:true},f={family:'梯子',brief:true}
 const run=(likes,author='a',body='Nunca divulguei escadas',url='https://vt.tiktok.com/demo/',verified=true)=>require('./product-track.cjs').gate({n:'a',works:[{likes,verified,author,url}]},s,{...v},f,[{side:'in',body},{side:'in',body:'https://vt.tiktok.com/demo/'}],true,false).recommended
 a.ok(run(501));a.ok(!run(500));a.ok(!run(800,'b'));a.ok(!run(800,'a','Oi'));a.ok(!run(800,'a',undefined,'different'));a.ok(!run(800,'a',undefined,undefined,false))
})
