const html=__HTML__;
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}})
export default {async fetch(req,env){
 const path=new URL(req.url).pathname
 if(req.method==='GET'&&path==='/')return new Response(html,{headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-cache','referrer-policy':'no-referrer','content-security-policy':"default-src 'self';img-src 'self' data:;script-src 'unsafe-inline';style-src 'unsafe-inline';frame-ancestors 'none'"}})
 const bucket=env.BUCKET
 if(req.method==='GET'&&path==='/data'){
 const o=await bucket.get('board')
 if(!o)return json({error:'pending'},503)
 if(req.headers.get('if-none-match')===o.httpEtag)return new Response(null,{status:304})
 return new Response(o.body,{headers:{'content-type':'application/json','cache-control':'private,no-cache','etag':o.httpEtag}})
 }
 if(req.method==='GET'&&/^\/media\/\d{15,23}$/.test(path)){const img=await bucket.get(path.slice(1));return img?new Response(img.body,{headers:{'content-type':'image/jpeg','cache-control':'private,max-age=86400'}}):new Response(null,{status:404})}
 if(req.headers.has('origin')||req.headers.has('oai-authenticated-user-id')||req.headers.get('x-board')!=='1')return json({},403)
 if(path==='/revision'&&req.method==='GET'){const o=await bucket.head('board');return json({rev:o?.etag||''})}
 if(req.method!=='POST')return json({},405)
 if(/^\/media\/\d{15,23}$/.test(path)){let b=await req.arrayBuffer();if(b.byteLength>5000000||new Uint8Array(b)[0]!==255)return json({},400);await bucket.put(path.slice(1),b);return json({ok:true})}
 if(path!=='/sync')return json({},404)
 const x=await req.json(),o=await bucket.get('board')
 if((o?.etag||'')!==x.rev)return json({},409)
 const d=o?await o.json():{people:[]}
 const people=new Map(d.people.map(p=>[p.n,p]))
 for(const p of x.changed)people.set(p.n,p)
 if(!x.keys.length||x.keys.some(n=>!people.has(n)))return json({},422)
 const data={...(x.meta||d),people:x.keys.map(n=>people.get(n)),cloudAt:new Date()}
 const written=await bucket.put('board',JSON.stringify(data),{onlyIf:o?{etagMatches:o.etag}:{etagDoesNotMatch:'*'}})
 return written?json({rev:written.etag,count:data.people.length}):json({},409)
}}
