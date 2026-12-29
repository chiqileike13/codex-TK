'use strict'
function annotate(p){
 const rows=p.thread?.rows||[],last=rows.findLast(x=>x.side==='in'),mine=rows.filter(x=>x.side==='in').map(x=>x.body||'').filter(x=>!/^免费样品|^商品已添加/.test(x)).join('\n').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
 const tags=new Set(),add=x=>tags.add(x)
 const products=p.samples.filter(s=>s.stage==='待审核')
 for(const s of (products.length?products:p.samples)){
 const k=s.sku||''
 if(/^(BXG|TG)-/.test(k)){add('梯子');add(k.split('-')[1]+'米');add(k.startsWith('BXG')?'不锈钢':'碳钢');add((k.startsWith('BXG')?'不锈钢':'碳钢')+k.split('-')[1]+'米')}
 if(/^IPAD-/.test(k))add('iPad')
 if(/^MAC-/.test(k))add('Mac')
 const color={PINK:'粉色',BLUE:'蓝色',PURPLE:'紫色',WHITE:'白色',CRYSTAL:'透明'}[k.split('-')[1]]
 if(color){add(color);add((k.startsWith('IPAD')?'iPad':'Mac')+'·'+color)}
 }
 if(!products.length){
 if(/\bescadas?\b/.test(mine))add('梯子')
 if(/\bipad\b/.test(mine))add('iPad')
 if(/\bmac(book)?\b/.test(mine))add('Mac')
 }
 if(/parceria.{0,15}(duradoura|longo prazo|continua|fixa)/.test(mine)||p.priority)add('长期合作')
 const external=p.orders.some(o=>o.valid&&o.channel==='外部流量计划')
 if(external)add('站外出单')
 for(const [k,r] of [['WhatsApp',/whats\s*app|whats|zap/],['Instagram',/instagram|insta\b/],['Facebook',/facebook/],['Telegram',/telegram/]]){
 if(mine.split('\n').some(t=>r.test(t)&&/divulg|postei|vendi|anunciei|compartilhei/.test(t)&&!/\bnao\b/.test(t)))add(k+'推广')
 }
 if(p.units>0)add('本店出单')
 const history=[...p.logs.map(x=>x.body||''),p.profile?.note||'',p.op?.next||''].join(' ').toLowerCase()
 if(/长期合作意向|长期合作达人|已确认长期合作/.test(history))add('长期合作')
 if(!products.length&&!p.samples.length&&!mine.trim()){
 if(/escada|梯子/.test(history))add('曾邀梯子')
 if(/ipad/.test(history))add('曾邀iPad')
 if(/macbook/.test(history))add('曾邀Mac')
 }
 p.manualTags=p.tags||[]
 p.tags=[...new Set([...p.manualTags,...tags])]
 const f=p.creative
 if(!f)return
 const device=!/nao (?:tenho|uso|possuo) (?:um |o )?(?:ipad|mac)|nao e (?:o )?a16/.test(mine)&&(f.family==='iPad'?/\ba16\b|ipad.{0,18}\b10\b|\b10.{0,4}geracao|a(2696|2757|2777|3162|3354|3355|3356)\b/.test(mine):f.family==='Mac'?/a3404|macbook neo/.test(mine):f.family==='梯子'?products.some(s=>{const size=s.sku?.split('-')[1];return size&&mine.replace(/,/g,'.').includes(size)}):false)
 f.modelConfirmed=device
 if(!device&&!/待核|核对|暂停|补聊天|等创意|等带货|人工指定/.test(f.stage)){
 const q={iPad:['Qual é o modelo do seu iPad? A capa é pro iPad de 10ª geração ou A16 😊','你的 iPad 是哪款？壳适配第10代或 A16。'],Mac:['Esse kit é pro MacBook Neo de 13″ (A3404). É esse o seu? 😊','套装适配13英寸 MacBook Neo A3404，你用的是这款吗？'],梯子:['Qual modelo de escada você quer mostrar primeiro? 😊','你想先展示哪款梯子？']}[f.family]
 f.stage='核对型号'
 if(q&&f.draft)f.draft=/nao tenho|nao uso|ipad 9|macbook air|meu e o m5/.test(mine)?null:{pt:q[0],zh:q[1]}
 }
 if(f.family==='梯子')return require('./ladder-review.cjs').evaluate(p,mine,products)
 if(p.advice?.decision==='A'&&!f.override&&(!device||!f.brief||!f.response||f.family==='梯子')){
 p.advice={...p.advice,decision:'C',reason:f.family==='梯子'?'高成本梯具 · 核对同类实绩及拍法':'需核对型号、Brief及创作反馈'}
 p.reviewReason=p.advice.reason
 }
}
module.exports={annotate}
