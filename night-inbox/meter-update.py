"""Update the installed Sunroom meter with a reversible local patch."""
import os, pathlib, shutil, subprocess, sys
base=pathlib.Path(os.environ['LOCALAPPDATA'])/'SunroomCandidate'
backup=base.parent/'SunroomMeterBackup-v1'
files=['contextusage.py','contextmeter.js','room.js']
if '--restore' in sys.argv:
    for name in files: shutil.copy2(backup/name,base/name)
    sys.exit()
def edit(s,a,b):
    if s.count(a)!=1: raise ValueError(a)
    return s.replace(a,b)
def patch(name):
    s=(base/name).read_text('utf-8-sig')
    if name=='contextusage.py':
        s=edit(s,'self.speed=self.base=self.turn=None','self.speed=self.base=self.turn=None\n                self.origin=None')
        s=edit(s,'self.base=self.totals[1]','self.base=self.totals[1]\n                            self.origin=self.totals if self.totals[0]!=None else (None if self.skip or self.offset>len(line)+4096 else (0,0,0))')
        s=edit(s,'self.speed=self.turn=None','self.speed=self.turn=None\n                            self.origin=None')
        s=edit(s,'self.value=(*self.window,*self.totals,self.speed)','delta=tuple(a-b if a!=None and b!=None and a>=b else None for a,b in zip(self.totals,self.origin or (None,)*3))\n            self.value=(*self.window,*self.totals,self.speed,*delta)')
        compile(s,name,'exec')
    if name=='contextmeter.js':
        s=edit(s,"['输入','输出'","['本轮输入','输出'")
        s=edit(s,'usage.length!==6','![6,9].includes(usage.length)')
        s=edit(s,'[,,inp,out,cache,speed]','[,,inp,out,cache,speed,ti,to,tc]')
        s=edit(s,'const texts=[fmt(inp),fmt(out),rate,',"""const texts=[fmt(ti),fmt(to),ti&&tc!=null&&tc<=ti?(100*tc/ti).toFixed(1)+'%':'—',""")
        s=edit(s,"details.push('本会话累计输入 ","details.push('本轮合计 '+(ti!=null&&to!=null?(ti+to).toLocaleString():'—')+' tokens','本会话累计输入 ")
    if name=='room.js':
        s=edit(s,'host&&unique&&!sideMismatch&&contextOn','host&&unique&&contextOn')
        s=edit(s,'const owner=ownerId(compose.closest', 'const owner=ownerId(compose.closest')
        s=edit(s,"if(row.appActionSidebarThreadHostId!=='local'||!id?.startsWith('local:')||!id.slice(6))return '';\n    if(selected&&selected!==id.slice(6))return '';\n    selected=id.slice(6);","if(row.appActionSidebarThreadHostId!=='local'||!ownerId(id))return '';\n    if(selected&&selected!==ownerId(id))return '';\n    selected=ownerId(id);")
    if name.endswith('.js'): subprocess.run(['node','--check'],input=s.encode(),check=True)
    return s
if not backup.exists():
    updates={name:patch(name) for name in files}
    backup.mkdir()
    for name in files: shutil.copy2(base/name,backup/name)
    for name,s in updates.items(): (base/name).write_text(s,encoding='utf-8')
sys.path.insert(0,str(base))
from contextusage import ContextUsage
c=ContextUsage()
try: print(c.read(os.environ['CODEX_THREAD_ID']))
finally: c.close()
