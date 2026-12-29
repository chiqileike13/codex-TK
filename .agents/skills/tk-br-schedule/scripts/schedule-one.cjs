const {run,js,wait,call,dir,read,get,upload,sleep}=require('./stage.cjs')
const path=require('path'),fs=require('fs'),assert=require('assert/strict'),cp=require('child_process')
const [date,id,mode]=process.argv.slice(2),r=get(date,id),[hh,mm]=r.br.split(':')
const [frame,caption,product,title,color]=read(path.join(dir,'reviewed.json'))[id]
assert(product===read(path.join(dir,'products.json'))[r.sku]);const log=(...msg)=>{console.log(new Date().toISOString(),id,...msg);fs.appendFileSync(path.join(dir,'week.log'),[new Date().toISOString(),date,id,...msg].join(' ')+'\n')}
const str=JSON.stringify,mac=r.type.startsWith('Mac'),name=str(path.basename(r.file))
const dateLong=new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(date))
const short=dateLong.replace(/ de (\w+) de /,(_,m)=>' de '+m.slice(0,3)+' de ')
const head=short.split(' de 20')[0]+', '+r.br
assert(title.length<=30&&/^\d{19}$/.test(product)&&caption.length>40)
function attach(){
 js("btn('Adicionar').click()")
 wait("t.includes('Tipo de link')&&t.includes('Produtos')&&!!btn('Avançar')")
 js("btn('Avançar').click()")
 wait("!!q('[placeholder=\"Procurar produtos\"]')&&a('tr').length>1")
 if(mode!=='cover')js(`let e=q('[placeholder="Procurar produtos"]');set(e,'${product}');e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',keyCode:13,bubbles:true}))`)
 const row=wait(`a('tr').length===2&&a('tr')[1].innerText.includes('${product}')&&a('tr')[1].innerText`)
 const parts=row.split('\n').map(s=>s.trim()).filter(Boolean)
 log('product',product,parts.slice(-2).join(' '))
 assert(parts.at(-1)==='Ativo'&&Number(parts.at(-2))>0&&new RegExp(color,'i').test(row)&&(mac?/Neo/i.test(row)&&/A3404/i.test(row):/iPad/i.test(row)&&/10/.test(parts[0])&&/A16/i.test(row)),row.slice(0,300))
 js("a('tr')[1].querySelector('input[type=radio]').click()")
 wait("!!btn('Avançar')")
 js("btn('Avançar').click()")
 wait("t.includes('Nome do produto')&&inputs.at(-1).type==='text'")
 js(`set(inputs.at(-1),${str(title)})`)
 wait(`inputs.at(-1).value===${str(title)}&&!!btn('Adicionar')`)
 js("btn('Adicionar').click()")
 call('screenshot','--path',path.join(dir,'link-check.png'))
 wait(`!t.includes('Nome do produto')&&t.includes(${str(title)})`)
}
function cover(){
 if(mode!=='cover')js(`let e=q('[contenteditable=true]');e.focus();document.execCommand('selectAll');document.execCommand('insertText',false,${str(caption)});click('Editar capa')`)
 wait("q('.FramePicker__indicator')?.offsetWidth>0")
 for(let k=0;k<40;k++){
 if(js("return q('.StageCanvas__screen')?.offsetWidth>250&&q('.CoverEditorProfilePreview__canvas')?.width!==300"))break
 call('screenshot','--path',path.join(dir,'cover-loading.png'));sleep(1500)
 }
 wait("q('.StageCanvas__screen')?.offsetWidth>250&&q('.CoverEditorProfilePreview__canvas')?.width!==300",80)
 const seconds=read(path.join(dir,id+'-times.json')).times[frame-1]
 run('pick-cover',id,String(seconds),date);sleep(3500)
 const shot=(tag,rect)=>{const file=path.join(dir,id+'-'+tag+'.png');const raw=path.join(dir,'studio-check.png');call('screenshot','--path',raw);const [x,y,w,h]=rect.map(Math.round);cp.execFileSync('ffmpeg',['-loglevel','error','-y','-i',raw,'-vf','crop='+[w,h,x,y].join(':'),file]);return file}
 wait("q('.StageCanvas__screen')?.getBoundingClientRect().width>250")
 const rect=js("let e=q('.StageCanvas__screen').getBoundingClientRect();return [e.x+e.width/2-e.height*3/8,e.y,e.height*.75,e.height]")
 const edit=shot('edit',rect)
 js("click('Salvar')")
 wait("!q('.FramePicker__indicator')&&!!q('.cover-container')")
 wait("!q('.cover-container').innerText.includes('Carregando')",240);sleep(1200)
 const saved=shot('saved',js("let e=q('.cover-container');e.scrollIntoView({block:'center',behavior:'instant'});let {x,y,width,height}=e.getBoundingClientRect();return [x,y,width,height]"))
 const rgb=file=>cp.execFileSync('ffmpeg',['-loglevel','error','-i',file,'-vf','scale=24:32,crop=24:23:0:0','-pix_fmt','rgb24','-f','rawvideo','-'])
 const x=rgb(edit),y=rgb(saved),diff=x.reduce((s,v,i)=>s+Math.abs(v-y[i]),0)/x.length
 log('cover',seconds,diff.toFixed(2));assert(diff<13&&x.length===y.length)
}
function configure(){
 if(!js("return q('[value=schedule]').checked"))js("click('Programar')")
 if(js("return t.includes('Exibir mais')"))js("click('Exibir mais')")
 const d=wait("t.match(/Programar\\n([^\\n]+)\\n\\d+:\\d+/)?.[1]")
 if(d!==short){
 js('click('+str(d)+')')
 const selector='.DatePicker__day[aria-label$=", '+dateLong+'"][data-disabled=false]'
 wait('!!q('+str(selector)+')')
 js('q('+str(selector)+').click()')
 }
 const time=wait("t.match(/Programar\\n"+short+"\\n(\\d+:\\d+)/)?.[1]")
 js('click('+str(time)+')')
 for(const label of ['Hours '+hh,'Minutes '+mm]){
 const sel='.TimePicker__item[aria-label="'+label+'"][data-disabled=false]'
 wait('!!q('+str(sel)+')');js('q('+str(sel)+').click()')
 }
 js("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true}))")
 for(const [idx,txt] of [[3,'Divulgue'],[4,'Sua marca'],[6,'Conteúdo gerado por IA']]){
 assert(js(`let e=checks[${idx}];if(!e||!e.parentElement.parentElement.parentElement.parentElement.parentElement.innerText.includes('${txt}'))return false;if(!e.checked)e.click();return true`),txt)
 }
 log('settings',short,r.br)
}
function submit(){
 wait("t.includes('Verificação de direitos autorais de música\\nNenhum problema encontrado')&&!!btn('Agendar')",120)
 const state=js("let e=checks.at(-1);if(!e.closest('.headline-wrapper')?.innerText.includes('conteúdo simples'))return 'unknown';if(e.checked&&t.includes('Verificação em andamento')&&q('[value=schedule]').checked)e.click();return e.checked?'checked':'optional_off'")
 log('checks',state)
 assert(state!=='unknown')
 const check=`location.pathname==='/tiktokstudio/upload'&&t.includes(${name})&&t.includes('Enviado')&&t.includes(${str(short+'\n'+r.br+'\nQuem pode ver esta publicação\nTodos')})&&q('[value=schedule]').checked&&inputs.some(i=>i.value.startsWith('(GMT-3)'))&&t.includes('Verificação de direitos autorais de música\\nNenhum problema encontrado')&&(t.split('Nenhum problema encontrado').length===3||(!checks[9].checked&&t.includes('Verificaremos se o seu conteúdo pode aparecer')))&&t.includes('Marcado pelo criador como gerado por IA')&&t.slice(t.lastIndexOf('Expandir visualização')).includes(${str(caption)})&&t.includes(${str(title)})&&checks.map(e=>+e.checked).join('').match(/^1..110101[01]$/)&&!!btn('Agendar')`
 assert(js('return !!('+check+')'),'review')
 assert(Date.parse(date+'T'+r.br+':00-03:00')>Date.now()+600000)
 const last=JSON.parse(run('guard','check',id,date).trim().split('\n').at(-1))
 if(mode==='resume-dialog'){
  assert(last.action==='submitting'&&id==='TK-27'&&date==='2026-12-26')

 }else assert(last.action==='uploaded')
 if(mode!=='resume-dialog')run('guard','submitting',id,date);log('submitting',r.br)
 assert(js('if('+check+'){btn("Agendar").click();return true}'))
 sleep(2400);if(js("return location.pathname==='/tiktokstudio/upload'")){try{call('screenshot','--path',path.join(dir,'after-submit.png'))}catch{}}
 const outcome=wait("location.pathname==='/tiktokstudio/content'?'list':t.includes('Continuar publicando?')&&t.includes('antes da verificação ser concluída?')&&btn('Publicar agora')?'dialog':null",140)
 if(outcome==='dialog'){
  assert(js("if(q('[value=schedule]').checked&&t.includes('Continuar publicando?')&&btn('Cancelar')){btn('Cancelar').click();return true}"))
  log('immediate option declined')
  wait("t.split('Nenhum problema encontrado').length===3&&!!btn('Agendar')&&!t.includes('Continuar publicando?')",650)
  assert(js('if('+check+'){btn("Agendar").click();return true}'))
 }
 const matchLink=(`location.pathname==='/tiktokstudio/content'&&a('a[href*="/@anberx/video/"]').find(e=>e.innerText.includes(${str(caption.slice(0,28))})&&t.slice(t.indexOf(e.innerText)+e.innerText.length).trim().startsWith('${head}'))?.pathname`);let link;try{link=wait(matchLink,10)}catch(e){if(!js("return location.pathname===\x27/tiktokstudio/content\x27"))throw e;require("./stage.cjs").visit("/content");link=wait(matchLink,60)}
 const video=link.match(/^\/\@anberx\/video\/(\d{19})$/)[1]
 run('day','record',id,video,product,date);log('recorded',video)
}
if(!mode){run('brief',date);upload(r)}
else assert(['edit','linked','cover','settings','submit','resume-dialog'].includes(mode)&&js('return t.includes('+name+')&&t.includes("Enviado")'))
if(!mode||mode==='edit'){attach();cover()}
if(mode==='linked'||mode==='cover')cover()
if(!['submit','resume-dialog'].includes(mode))configure()
submit()











