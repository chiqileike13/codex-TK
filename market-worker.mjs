// Stores opaque encrypted per-report drafts. Only the authenticated front end has the decryption key.
const origin='https://chiqileike13.github.io'
export default {async fetch(req,env){
 const u=new URL(req.url),cors={'access-control-allow-origin':origin,'access-control-allow-methods':'GET, PUT, OPTIONS','access-control-allow-headers':'authorization, content-type, if-match','cache-control':'no-store','content-type':'application/json','vary':'Origin'}
 const reply=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:cors})
 if(req.headers.get('Origin')&&req.headers.get('Origin')!==origin)return reply({},403)
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors})
 if(u.pathname==='/health')return reply({ok:!!env.DB&&!!env.AUTH_HASH})
 const m=u.pathname.match(/^\/v1\/([a-z0-9_-]{1,80})$/i)
 if(!m||!env.AUTH_HASH)return reply({},404)
 const auth=(req.headers.get('Authorization')||'').replace(/^Bearer /,'')
 if(!/^[a-f0-9]{64}$/.test(auth))return reply({},401)
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(auth))
 const compare=new Uint8Array(env.AUTH_HASH.match(/../g).map(x=>parseInt(x,16)))
 if(!crypto.subtle.timingSafeEqual(digest,compare))return reply({},403)
 const id=m[1]
 if(req.method==='GET'){
 const v=await env.DB.prepare('SELECT rev,body,stamp FROM edits WHERE report=?').bind(id).first()
 return reply(v||{rev:0,body:null})
 }
 if(req.method!=='PUT')return reply({},405)
 const rev=Number(req.headers.get('If-Match'))
 if(!req.headers.has('If-Match')||!Number.isSafeInteger(rev)||rev<0)return reply({},400)
 if(Number(req.headers.get('content-length'))>1800000)return reply({},413)
 const b=await req.text()
 if(b.length>1800000||b.length<40||!/^[A-Za-z0-9+/]+=*$/.test(b))return reply({},400)
 const stmt=rev===0?env.DB.prepare('INSERT OR IGNORE INTO edits(report,rev,body,stamp) VALUES(?,1,?,?)').bind(id,b,Date.now()):env.DB.prepare('UPDATE edits SET rev=rev+1,body=?,stamp=? WHERE report=? AND rev=?').bind(b,Date.now(),id,rev)
 const r=await stmt.run()
 if(r.meta.changes!==1)return reply({conflict:true},409)
 return reply({rev:rev+1})
}}
