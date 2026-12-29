const {test}=require('node:test'),a=require('node:assert/strict'),{classify,platformTime}=require('./workflow-view.cjs')
test('show fixed quote reason on the active turn without locking the creator',()=>{
 const p=make()
 p.thread.rows=[{side:'in',body:'Cobro 90 reais pra colocar na vitrine'},{side:'in',body:'tem interesse?'}]
 const w=classify(p)
 a.equal(w.type,'规则30 · 仅按销售佣金合作')
 a.equal(w.conflict,false)
 p.thread.rows.push({side:'out',body:'Obrigada pela proposta!'},{side:'in',body:'Recebi o convite'})
 a.notEqual(classify(p).type,w.type)
})
test('ground-only reminder followed by waiting does not release a product review',()=>{
 const p=make()
 p.tracks=[{stage:'待审核',values:{暂停或冲突:true},audit:{note:'只接受地面展示，转人工。'},recommended:false}]
 p.thread.rows=[{side:'out',body:'Com os pés no chão, sem subir na escada nem no telhado.'},{side:'in',body:'Aguardando vcs para aprovar então'}]
 a.equal(classify(p).conflict,false)
 a.equal(p.tracks[0].values.暂停或冲突,true)
 a.equal(p.tracks[0].recommended,false)
 p.thread.rows.push({side:'out',body:'A supervisão avalia o pedido. Vamos filmar do chão, sem subir.'})
 a.equal(classify(p).conflict,false)
 p.thread.rows.push({side:'in',body:'Quando vou ter uma resposta?'})
 a.equal(classify(p).conflict,false)
 p.thread.rows.push({side:'in',body:'Vou subir no telhado'})
 a.equal(classify(p).conflict,true)
})
const make=()=>({n:'demo',thread:{full:true,at:'2026-12-22T15:00Z',rows:[{side:'out',body:'Qual modelo?',time:'Sunday, 10:44 AM'}]},tracks:[]})
test('BR absolute month timestamps survive chat refresh at 48 hours',()=>{
 a.equal(platformTime('Dec 18 9:03 AM','2026-12-28T09:29:00Z'),Date.parse('2026-12-18T12:03Z'))
 a.equal(platformTime('Dec 31 11:59 PM','2027-01-02T09:29:00Z'),Date.parse('2027-01-01T02:59Z'))
 a.equal(platformTime('Feb 31 9:03 AM','2026-03-06T09:29:00Z'),undefined)
 a.equal(platformTime('Dec 29 9:03 AM','2026-12-28T09:29:00Z'),undefined)
})
test('48h boundary, one reminder and receipt guard',()=>{
 const p=make(),now=Date.parse('2026-12-22T13:44Z')
 a.equal(platformTime(p.thread.rows[0].time,p.thread.at),now-48*3600000)
 a.ok(!classify(p,[],now-1).due);a.ok(classify(p,[],now).due);a.ok(!classify(p,['demo'],now).waiting)
 p.thread.rows.push({side:'out',body:'Só pra lembrar...'});a.ok(!classify(p,[],now).due)
 p.thread.rows.push({side:'in',body:'Oi'});a.equal(classify(p).stage,'未回复')
})
test('approved ladder takes priority and processing does not prove delivery',()=>{
 const p=make();p.tracking=[{state:'待发布',sku:'BXG-3',stage:'处理中'}];p.tracks=[{sku:'TG-5',stage:'待审核',recommended:true}]
 a.equal(classify(p).type,'核实签收');a.ok(!p.tracks[0].recommended)
 p.sampleFollow={sku:'BXG-3',due:true};a.equal(classify(p).life,'已签收待发布')
})
test('incompatible iPad does not block a separate Mac question',()=>{
 const p=make();p.thread.rows.unshift({side:'in',body:'Eu não tenho um iPad'});p.tracks=[{sku:'IPAD-X',stage:'待审核',values:{型号:false,暂停或冲突:true}},{sku:'MAC-X',stage:'待审核'}]
 a.equal(classify(p).sku,'MAC-X');a.equal(p.workflow.stage,'等待回复')
 p.reviewHold=true;a.equal(classify(p).stage,'规则冲突')
})
