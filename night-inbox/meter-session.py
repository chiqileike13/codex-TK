"""Temporary current-thread counter for an already running desktop window."""
import ctypes as C, os, sys, pathlib, tkinter as tk
from ctypes.wintypes import RECT
sys.path.insert(0,str(pathlib.Path(os.environ['LOCALAPPDATA'])/'SunroomCandidate'))
from contextusage import ContextUsage
hwnd=int(sys.argv[1])
chat=os.environ['CODEX_THREAD_ID']
u=C.windll.user32
u.SetProcessDPIAware()
meter=ContextUsage()
app=tk.Tk()
app.withdraw()
app.overrideredirect(True)
label=tk.Label(app,bg='#f5f6ff',fg='#243551',font=('Microsoft YaHei UI',10),padx=12,pady=3)
label.pack()
app.update_idletasks()
win=u.GetParent(app.winfo_id())
u.SetWindowLongW(win,-20,u.GetWindowLongW(win,-20)|0x08000080)
def stop(*args):
    meter.close()
    app.destroy()
label.bind('<Button-3>',stop)
def tick():
    if not u.IsWindow(hwnd):return stop()
    if u.GetForegroundWindow()!=hwnd or u.IsIconic(hwnd):
        u.ShowWindow(win,0)
    else:
        v=meter.packet(chat)
        if isinstance(v,tuple) and len(v)==9:
            used,limit,_,_,_,speed,i,o,c=v
            fmt=lambda x:f'{x:,}' if x is not None else '—'
            pct=lambda a,b:f'{a/b:.1%}' if a is not None and b else '—'
            label.config(text=f'TK 达人 · 本轮输入 {fmt(i)}   输出 {fmt(o)}   缓存 {pct(c,i)}   上下文 {pct(used,limit)}   右键关闭')
            app.update_idletasks()
            rect=RECT()
            u.GetWindowRect(hwnd,C.byref(rect))
            width=label.winfo_reqwidth()
            height=label.winfo_reqheight()
            if rect.right-rect.left>=width:
                u.SetWindowPos(win,-1,(rect.left+rect.right-width)//2,rect.bottom-height-10,width,height,0x50)
            else:u.ShowWindow(win,0)
    app.after(1200,tick)
app.after(100,tick)
app.mainloop()
