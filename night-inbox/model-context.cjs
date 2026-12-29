'use strict'
const fs=require('fs'),path=require('path'),os=require('os')
// Scoped to isolated text-only classification. Do not change global skill settings.
function options(home=os.homedir()){
 const entries=[]
 for(const rel of ['.agents/skills','.codex/skills']){
 const dir=path.join(home,rel)
 if(!fs.existsSync(dir))continue
 for(const name of fs.readdirSync(dir).sort()){
 if(!/^[a-zA-Z0-9_.-]+$/.test(name)||/^tk-|^ziniao-|^safety|^security|^\./.test(name))continue
 const p=path.join(dir,name,'SKILL.md')
 if(fs.existsSync(p))entries.push('{path="'+p.replaceAll('\\','/')+'",enabled=false}')
 }}
 const arg='skills.config=['+entries.join(',')+']'
 return entries.length&&arg.length<26000?['-c',arg]:[]
}
function draftOptions(){
 const args=module.exports.options(),mods=path.join(os.homedir(),'.codex/skills/create-3d-model/references/modules')
 if(args.length&&fs.existsSync(mods)){
 const extra=fs.readdirSync(mods).filter(n=>/^[a-z0-9_-]+$/i.test(n)).map(n=>path.join(mods,n,'SKILL.md')).filter(p=>fs.existsSync(p)).map(p=>',{path='+JSON.stringify(p.split(path.sep).join('/'))+',enabled=false}').join('')
 if(args[1].length+extra.length<25800)args[1]=args[1].slice(0,-1)+extra+']'
 }
 if(args.length){
 const base=path.join(os.homedir(),'.codex/plugins/cache')
 for(const rel of ['codex-lark/feishu2codex','official-extras/creative-production','local-workflows/workflow-hub']){
 const root=path.join(base,rel)
 if(!fs.existsSync(root))continue
 for(const ver of fs.readdirSync(root).sort().reverse().slice(0,1)){
 const dir=path.join(root,ver,'skills')
 if(!fs.existsSync(dir))continue
 for(const n of fs.readdirSync(dir)){
 const p=path.join(dir,n,'SKILL.md')
 const extra=',{path='+JSON.stringify(p.split(path.sep).join('/'))+',enabled=false}'
 if(fs.existsSync(p)&&args[1].length+extra.length<26500)args[1]=args[1].slice(0,-1)+extra+']'
 }
 }
 }
 }
 return [...args,'--disable','multi_agent','-c','web_search="disabled"']
}
module.exports={draftOptions,options:()=>{try{return options()}catch{return []}}}
