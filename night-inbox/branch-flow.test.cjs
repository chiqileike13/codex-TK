const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs')
const html=fs.readFileSync(require.resolve('./panel.html'),'utf8')
const nodes=JSON.parse(html.split('const branchGroups=')[1].split('\n')[0]).flatMap(g=>g.nodes)
test('workflow routes resolve and all branches have a response or internal action',()=>{
 const map=new Map(nodes.map(x=>[x.id,x]))
 a.equal(map.size,nodes.length)
 const seen=new Set(['入口','发前'])
 for(const id of seen){
 const x=map.get(id);a.ok(x?.pt&&x.zh&&x.choices.length,id)
 for(const [label,next] of x.choices){a.ok(label&&map.has(next),next);seen.add(next)}
 }
 a.equal(seen.size,map.size)
})
test('workflow is review only and demo uses valid nodes',()=>{
 const flow=html.split('// END_BRANCH_DATA')[1].split('</script>')[0]
 a.doesNotMatch(flow,/fetch\(|XMLHttpRequest|sendBeacon/)
 const ids=flow.match(/const demo=\[([^\]]+)\]/)[1].replaceAll("'","").split(',')
 a.ok(ids.every(id=>nodes.some(n=>n.id===id)))
})
test('creator evidence appears in profile only, before recommendations',()=>{
 a.doesNotMatch(html,/fproof|达人与战绩|fpeople/)
 a.ok(html.includes('视频与带货战绩'))
 a.match(html,/达人数据与橱窗<\/summary>[^\n]*creatorStats\(p\)[^\n]*officialCard\(p\)[^\n]*worksCard\(p\)/)
 a.doesNotMatch(html,/data-clips|同播默认静音/);a.match(html,/profileUrls.*达人主页.*联盟资料/)
})
test('multiple inbound works are retained, excluding repeats and non-video links',()=>{
 const {videos,video}=require('./followup.cjs')
 const x='https://vt.tiktok.com/abc/',y='https://www.tiktok.com/@shop/video/12345678901234567'
 a.deepEqual(videos(x+'?src=z '+y+' '+x+' https://www.tiktok.com/@shop'),[x,y])
 a.deepEqual(videos(''),[])
 a.equal(video(x+' '+y),x)
})

test('inbound counts isolate participants and retain unmatched messages',()=>{
 const count=new Function(html.slice(html.indexOf('function storyCounts'),html.indexOf('const cast='))+';return storyCounts')()
 const stats=count([{n:'sample',thread:{rows:[{side:'out',body:'video'},{side:'system'},...['vendi 3','vendi 4','https://vt.tiktok.com/example/','xyz'].map(body=>({side:'in',body}))]}}])
 a.equal(stats.total,4);a.equal(stats.accounts,1);a.equal(stats.rows.reduce((s,r)=>s+r.n,0),4)
 a.equal(stats.rows[0].count,1);a.equal(stats.rows[0].n,2);a.equal(stats.rows.find(r=>r.label==='其他待辨').n,1)
})
test('new unanswered message keeps manual review despite old receipt',()=>{
 const reconcile=new Function(html.slice(html.indexOf('function reviewedWaiting'),html.indexOf('function reconcileEvidence')+html.slice(html.indexOf('function reconcileEvidence')).indexOf('\n}')+2)+';return reconcileEvidence')()
 const p={n:'test',reviewReason:'audit',samples:[],thread:{rows:[{side:'out',body:'ok'}]},profile:{replyAudit:{receipt:true,handle:'test',reason:'audit',samples:'[]',links:'[]',reply:'ok'}}}
 const d={people:[p],report:{platform:{complete:true},reviews:['test'],unanswered:['test']}}
 reconcile(d);a.equal(d.report.reviews.length,1);d.report.unanswered=[];reconcile(d);a.equal(d.report.reviews.length,0)
})

test('application acknowledgement is not evidence of completed model check',()=>{
 const audit=new Function(html.slice(html.indexOf('function applicationGap'),html.indexOf('function trackCard'))+';return applicationGap')()
 const p={creative:{stage:'核对型号',brief:true},samples:[{stage:'待审核'}],thread:{rows:[{side:'in',body:'Eu solicitei agora uma amostra grátis'},{side:'out',body:'Obrigada! A equipe analisa cada pedido.'}]}}
 a.match(audit(p),/核对型号/)
 p.thread.rows.push({side:'out',body:'É o A3404?'})
 a.equal(audit(p),'')
 p.thread.rows.pop();p.creative.stage='等创意回复';a.equal(audit(p),'')
})

test('metric ranges include bounds, exclude unknown only on filtered fields',()=>{
 const number=Number,fn=new Function('number',html.slice(html.indexOf('function metricRange'),html.indexOf('const limits='))+';return metricRange')(x=>x==null?null:Number(x))
 a.ok(fn({fans:2000,avg:1000},['2000','3000','','1000']))
 a.ok(!fn({fans:2000},['2000','','1000','']))
 a.ok(fn({fans:0},['','0','','']))
 a.ok(!fn({fans:2000,avg:2000},['1000','1999','','']))
})
