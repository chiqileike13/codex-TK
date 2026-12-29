'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {apply,delivery}=require('./shipment-follow.cjs')
const f={pid:'01',sku:'X',mode:'approved',notice:'Boa notícia!',reason:'跟进开场'}
const out=body=>({body,side:'out'}),incoming=body=>({body,side:'in'})
function view(stage,rows=[],opts={},note=f){
 const p={tags:[],samples:[{pid:'01',sku:'X',stage}],thread:{rows:[out(f.notice),...rows]},...opts}
 apply(p,note)
 return p
}
test('发货、在途和处理中都不能作为签收证明',()=>{
 for(const stage of ['待发货','已发货','处理中'])assert.ok(!view(stage).sampleFollow.due)
 assert.equal(view('处理中').sampleFollow.verify,true)
 for(const msg of ['Ainda não chegou','Recebi o convite','Quando chegar aviso','Já chegou?', 'Recebi a mensagem','A amostra não chegou ainda','Se chegou, não vi','A escada chegou quebrada','Recebi o link da amostra'])assert.ok(!delivery([out(f.notice),incoming(msg)],f),msg)
})
test('仅从本款通知后跟进一次',()=>{
 const yes=incoming('Minha amostra chegou hoje! 😊')
 assert.equal(view('已发货',[yes]).sampleFollow.due,true)
 assert.equal(view('处理中',[yes,out('Obrigada!')]).sampleFollow.due,false)
 assert.equal(delivery([yes,out(f.notice)],f),false)
 assert.equal(view('已发货',[yes],{samples:[{pid:'02',sku:'X',stage:'已发货'}]}).sampleFollow,undefined)
 assert.ok(!view('已完成',[yes],{tracking:[{published:true,sku:'X',next:'核对视频'}]}).sampleFollow?.due)
 assert.equal(view('已发货',[yes],{samples:[{pid:'01',sku:'X',stage:'已发货'},{pid:'02',sku:'Y',stage:'已发货'}]}).sampleFollow.due,false)
})
test('补资料只暂停当款，收到新回复后重新评估',()=>{
 const r={...f,mode:'waiting'},opts={advice:{decision:'A'}}
 assert.equal(view('待审核',[],opts,r).advice.decision,'C')
 assert.equal(view('待审核',[incoming('Aqui está')],opts,r).advice.decision,'A')
 assert.equal(view('待审核',[],{...opts,samples:[{pid:'02',stage:'待审核'}]},r).advice.decision,'A')
})

test('签收前有普通交流也要跟进，收货后已回复就不重复提示',()=>{
 const yes=incoming('Já recebi a escada')
 const msgs=[incoming('Obrigada'),out('Imagina!'),yes]
 assert.equal(view('已发货',msgs).sampleFollow.due,true)
 assert.equal(view('处理中',[...msgs,out('Obrigada'),incoming('Sim')]).sampleFollow.due,false)
})
test('仅对同款获批时已核实过的原作品消除重复核实',()=>{
 const {reviewedReference}=require('./shipment-follow.cjs')
 const p={n:'a',samples:[{pid:'01',sku:'X',stage:'已发货'}],creative:{link:'one'},works:[{author:'a',verified:true,original:'one'}]}
 assert.ok(reviewedReference(p,{...f,reference:'one'}))
 assert.ok(!reviewedReference(p,{...f,reference:'two'}))
 assert.ok(!reviewedReference(p,{...f,reference:'one',pid:'02'}))
})
