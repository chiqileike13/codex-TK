const {file}=require('./panel-sync.cjs'),{engine,read,check,wait,atomic,browser}=require('./inbox.cjs'),path=require('path'),{spawnSync}=require('child_process'),cfg=read(path.join(engine,'local.json'))
function orderTab(){return JSON.parse(spawnSync(cfg.cli,['page','list','--store-id',cfg.store,'--request-timeout','30s'],{encoding:'utf8'}).stdout).data.data.pages.find(x=>{const u=new URL(x.url);return u.origin==='https://seller-br.tiktok.com'&&u.pathname==='/finance/cost-reconciliation'&&u.searchParams.get('shop_id')===cfg.shop})}
let tab=orderTab()
if(!tab){
 const url=new URL('https://seller-br.tiktok.com/finance/cost-reconciliation')
 url.searchParams.set('shop_id',cfg.shop);url.searchParams.set('shop_region','BR')
 const source=JSON.parse(spawnSync(cfg.cli,['page','list','--store-id',cfg.store],{encoding:'utf8',windowsHide:true}).stdout).data.data.pages.find(t=>{const u=new URL(t.url);return u.origin===url.origin&&u.searchParams.get('shop_id')===cfg.shop})
 check(source,'请打开巴西店铺')
 spawnSync(cfg.cli,['page','exec','--store-id',cfg.store,'--target-id',source.targetId,'--base64',Buffer.from('!!window.open('+JSON.stringify(url.href)+',"_blank")').toString('base64')],{windowsHide:true,timeout:30000})
 for(let i=0;i<10&&!tab;i++){wait(1000);tab=orderTab()}
}
const samp=src=>JSON.parse(spawnSync(cfg.cli,['page','exec','--store-id',cfg.store,'--target-id',tab.targetId,'--request-timeout','40s','--base64',Buffer.from(src).toString('base64')],{encoding:'utf8'}).stdout).data.data.result;
function rows(){function props(e,key){let f=e?.[Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'))];for(let j=0;j<16&&f;j++,f=f.return)if(f.memoizedProps?.[key]!=null)return f.memoizedProps;return {}};return {p:document.querySelector('.p-pagination-item-active')?.innerText,more:!!document.querySelector('.p-pagination-item-next:not(.p-pagination-item-disabled)'),rows:Array.from(document.querySelectorAll('tr')).slice(1).map(r=>{
 const order=props(r,'record').record?.sku_order_base_info_for_affiliate_seller?.sku_order_info
 return [...Array.from(r.cells).map(c=>c.innerText),{content:order?.promotion_position_info?.promotion_id,skuId:order?.sku_id,units:order?.sale_quantity,price:order?.sale_price?.currency==='BRL'?order.sale_price.amount:null}]
 })}}
let all=[],seen=new Set(),complete=false
if(tab)require('./shop-page.cjs').readReady(()=>samp('document.body.innerText.includes("订单 ID")&&document.body.innerText.includes("联盟达人")'),wait)
if(!tab||new URL(tab.url).searchParams.get('shop_id')!==cfg.shop||new URL(tab.url).hostname!=='seller-br.tiktok.com'||!samp('document.body.innerText.includes("联盟达人")&&document.body.innerText.includes("订单 ID")'))throw Error('请打开联盟达人订单首页')
for(let i=1;i<30;i++){
 require('./panel-control.cjs').step('正在读取第 '+i+' 页 · 已读 '+all.length+' 条订单')
 let v
 for(let j=0;j<10;j++){v=samp('('+rows.toString()+')()');if(v.p==i&&v.rows.length&&!seen.has(v.rows[0][0]))break;wait(900)}
 check(v.p==i&&v.rows.length&&!seen.has(v.rows[0][0]),'pagination');seen.add(v.rows[0][0])
 for(let c of v.rows){
 const id=c[0].match(/\d{14,}/)?.[0],pid=c[1].match(/商品 ID: (\d+)/)?.[1],n=c[2].split('\n')[0].trim();check(id&&pid&&/^[\w.]+$/.test(n),'row')
 const info=c.at(-1),units=Number(info.units||c[16]?.match(/x(\d+)/)?.[1])||null
 all.push({n,id,pid,units,amount:info.price&&units?Math.round(Number(info.price)*100)*units/100:null,skuId:info.skuId,content:info.content,title:c[1].split('\n')[0],channel:c[3],date:c[0].split('日期: ').at(-1),status:c[5],refund:c[17]==='是',source:'紫鸟'})
 }
 if(!v.more){complete=true;break}
 samp('document.querySelector(".p-pagination-item-next").click();true');wait(2400)
}
require('./panel-control.cjs').step('核对订单');check(all.length>0&&complete,'订单未读全');atomic(file('sales'),{at:new Date(),rows:all});console.log(all.length);samp('Array.from(document.querySelectorAll(".p-pagination-item")).find(x=>x.innerText==="1")?.click();true')
