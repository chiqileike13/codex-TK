const {test}=require('node:test'),a=require('node:assert/strict'),{delta}=require('./panel-account.cjs')
test('split cached and uncached without double counting',()=>{
 const start={input_tokens:100,cached_input_tokens:90,output_tokens:1}
 a.deepEqual(delta(start,{input_tokens:6535923,cached_input_tokens:6521900,output_tokens:5820}),{total:6541642,cached:6521810,input:14013,output:5819,standard:73.8397})
 a.equal(delta(start,null),null)
})
