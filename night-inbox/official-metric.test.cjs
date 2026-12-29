const test=require('node:test'),assert=require('node:assert/strict'),{metric}=require('./official-detail.cjs')
test('official amounts preserve bounds and precision',()=>{
 for(const [raw,value,mark] of [['R$10K+',10000,'≥'],['R$ 1,4 mi',1400000,'≈'],['R$ 2.345,67',2345.67,''],['R$ 22,9 mil',22900,'≈']])assert.deepEqual(metric(raw,true),{value,mark})
 assert.deepEqual(metric('1.26 万'),{value:12600,mark:'≈'})
 assert.deepEqual(metric('165'),{value:165,mark:''})
 for(const s of ['','--','R$ 1.2.3','R$-10','R$10K-50K'])assert.equal(metric(s,true),null)
})
test('sales intervals keep both limits',()=>{
 assert.deepEqual(metric('R$100-R$1K',true),{value:100,upper:1000,mark:'≥'})
 assert.deepEqual(metric('R$0-R$100',true),{value:0,upper:100,mark:'≥'})
 assert.equal(metric('R$1K-R$100',true),null)
})
