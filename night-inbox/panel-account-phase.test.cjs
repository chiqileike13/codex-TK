const {phases}=require('./panel-account.cjs'),assert=require('node:assert/strict'),test=require('node:test')
const pt=i=>({time:i,input_tokens:10*i,cached_input_tokens:8*i,output_tokens:i,total_tokens:11*i,l:11})
test('按阶段拆分且去重，缓存仅计一次',()=>{
 const result=phases([pt(1),pt(2),pt(2),pt(3),pt(4)],[[2,'a'],[4,'b']])
 assert.deepEqual(result.map(x=>[x.calls,x.total,x.input,x.cached,x.output]),[[2,22,4,16,2],[1,11,2,8,1]])
})
test('不把缺基线、计量断档当成真实数据',()=>{
 assert.throws(()=>phases([pt(1)],[[1,'a']]),/baseline/)
 assert.throws(()=>phases([pt(1),pt(3)],[[2,'a']]),/inconsistent/)
})
