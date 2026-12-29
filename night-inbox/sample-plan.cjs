'use strict'
// Local pre-review only. No transport, browser or writes to the authorization ledger.
const norm=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
const skuNames=[
 [/^BXG-3\.8-/,'escada de inox de 3,8 m','3.8 米不锈钢梯'],
 [/^BXG-3\.2-/,'escada de inox de 3,2 m','3.2 米不锈钢梯'],
 [/^IPAD-PINK(?:-|$)/,'capa rosa pro iPad','粉色 iPad 壳'],
 [/^IPAD-BLUE(?:-|$)/,'capa azul pro iPad','蓝色 iPad 壳'],
 [/^MAC-WHITE(?:-|$)/,'kit com glitter branco pro MacBook Neo','MacBook Neo 白闪套装']
]
const stop=reason=>({action:'review',reason})
function plan({n,rows,samples,held,unresolved,change,request}){
 if(!n||held||unresolved||!rows?.length||!samples?.length)return stop('核对授权、回执和申请')
 const chat=rows.filter(r=>['in','out'].includes(r.side)),last=chat.at(-1)
 if(!last||last.image||last.pics?.length||!last.body?.trim())return stop('图文待核')
 const inbound=chat.filter(r=>r.side==='in'&&!/^免费样品申请/.test(r.body)),c=norm(inbound.map(r=>r.body).join(' ')),s=norm(chat.filter(r=>r.side==='out').map(r=>r.body).join(' '))
 const tail=chat.slice(chat.findLastIndex(r=>r.side==='out')+1)
 const thanks=tail.length===1&&/^obrigad[oa][\s.!😊🙏]*$/u.test(norm(last.body))
 if(tail.length&&!thanks||!inbound.length||/nao (?:quero|tenho interesse)|pare de mandar|desisti/.test(c))return stop('来信需重评')
 const active=samples.filter(r=>['待发货','已发货','处理中','已完成'].includes(r.stage))
 const current=active.length?active:samples.filter(r=>r.stage==='待审核')
 if(current.length!==1||!current[0].pid)return stop('核对当款')
 const {sku,pid,stage}=current[0]
 const draft=(type,pt,zh)=>({action:'draft',type,pid,sku,stage,pt,zh})
 if(active.length){
  if(!['待发货','已发货'].includes(stage)||/aprovad[ao]|passou na analise|sinal verde|esta a caminho|foi enviad/.test(s))return stop('核对是否已通知')
  const named=skuNames.find(z=>z[0].test(sku))
  if(!named)return stop('款式未识别')
  const ladder=sku.startsWith('BXG'),shipped=stage==='已发货'
  const idea=(ladder?[
   [/5 contas|cinco perfis/,'Quero acompanhar os vídeos nos cinco perfis. Depois me manda o link do primeiro?','期待五个账号的作品，首条发布后发个链接好吗？'],
   [/quintal|frente de casa/,'Quero acompanhar de perto a gravação no quintal ou na frente de casa. Vamos pensar na abertura juntos?','我会重点跟进你家门外的拍摄，咱们一起想开场吧！'],
   [/sotao/,'Tô curiosa pra ver a ideia do sótão! Use sua criatividade e cuide da segurança.','期待你的阁楼创意，自由发挥，注意安全！'],
   [/uso diario|rotina/,'Tô curiosa pra ver como você vai mostrar o uso no dia a dia!','期待看你展示日常使用场景！']
  ]:[
   [/estudo/,'Curti a ideia do suporte na hora de estudar!','喜欢你学习时展示支架的创意！'],
   [/brilho.*luz|luz.*brilho|close da capa/,'Tô animada pra ver como você vai usar a luz pra destacar o brilho!','期待看你用光线突出闪粉效果！'],
   [/dinamico/,'Já quero ver aquele vídeo dinâmico que você imaginou!','期待你的快节奏视频！'],
   [/\ba16\b/,'Que tal mostrar o antes e depois no seu A16?','可以拍一下 A16 装壳前后的对比吗？'],
   [/./,'Quero ver como você vai mostrar o brilho do seu jeito!','期待你用自己的风格展示闪粉效果！']
  ]).find(z=>z[0].test(c))||[null,'Tô animada pra ver sua ideia ganhar vida!','期待你的创意落地！']
  return draft('获批通知',(thanks?'Eu que agradeço! 🤝 ':'Boa notícia! 😊 ')+(sku.startsWith('MAC')?'A amostra do ':'A amostra da ')+named[1]+' passou na análise'+(shipped?' e já está a caminho':'')+'! Quando chegar, me avisa se veio tudo certinho? '+idea[1],(thanks?'我才要谢谢你！':'好消息！')+named[2]+'样品已通过'+(shipped?'并已发货':'')+'！到货后告诉我是否完好。'+idea[2])
 }
 if(thanks)return stop('先回应新来信')
 if(sku==='TG-5.6-D'&&change?.n===n&&change.pid===pid&&change.limited===true&&change.available?.join()==='BXG-3.2,BXG-3.8'){
  const farm=c.includes('chacara')
  return draft('换款',(farm?'Adorei a ideia da chácara! 🌿 ':'Oi! 😊 ')+'A escada de aço carbono de 5,6 m vendeu mais do que o previsto em outros canais. Restam poucas unidades e por enquanto não estamos liberando amostras dela. As de inox de 3,2 e 3,8 m também vendem bem e temos mais estoque. Qual delas você prefere?',(farm?'很喜欢农场拍摄的想法！':'你好！')+'5.6 米碳钢梯在其他渠道销量超出预期，库存少，暂不安排这款样品。3.2 和 3.8 米不锈钢梯也很畅销、备货更多，你喜欢哪款？')
 }
 if(request?.n!==n||request.pid!==pid||!request.followup||/https?:|nao tenho video|nunca divulguei/.test(c))return stop('核实作品、上次追问及本次跟进意见')
 if(/^BXG-3\.8-/.test(sku)){
  const intro=[
   [/10 videos/,'Curti a ideia de testar 10 vídeos e ajustar conforme as vendas! 🤝','喜欢你先做十条视频，再按销量优化的思路！'],
   [/em casa.*obra/,'Gostei da ideia de gravar em casa ou na obra! 😊','喜欢你在家里或工地拍的想法！'],
   [/comparacao|estendida/,'Gostei da comparação com a escada aberta e fechada! 🛠️','喜欢你做梯子收起和展开对比的创意！']
  ].find(z=>z[0].test(c))
  if(intro&&/10 videos/.test(c))return draft('核实梯具实绩',intro[1]+' Se já divulgou escadas, me manda o link de um vídeo seu e conta o que mais gerou pedidos? Se for a primeira vez, qual cena você testaria primeiro com a de inox de 3,8 m?',intro[2]+'如果带过梯子，可以发本人视频链接并说说什么最能出单吗？如果是第一次，3.8 米不锈钢梯想先试哪个场景？')
  if(intro)return draft('核实梯具实绩',intro[1]+' Se já divulgou escadas, me manda o link de um vídeo seu e conta como foram as vendas? Vale um print só dos números, sem dados pessoais. Se for a primeira vez, me conta também!',intro[2]+'如果带过梯子，能发本人作品链接和销售表现吗？可只截数字，隐藏个人信息。第一次带也告诉我吧！')
 }
 if(/^IPAD-PINK/.test(sku)&&/\ba16\b/.test(c)&&/encaixe/.test(c))return draft('配件创作','Adorei a ideia de mostrar o encaixe e o brilho no seu A16! 💗 Que tal usar a luz da janela? Se tiver um vídeo seu nesse estilo, mesmo com outro acessório, me manda pra eu conhecer seu trabalho?','喜欢你在 A16 上展示贴合度和闪粉的创意！试试窗边自然光好吗？可以发一条同风格作品吗？其他配件也可以。')
 return stop('创作方向需核实')
}
module.exports={plan}
