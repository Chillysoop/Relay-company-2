"""Drive the real game in headless Chrome. usage: play.py script.py  (script gets pg, shot(name), step(sec), click(text))"""
import sys, base64
from playwright.sync_api import sync_playwright
src = open(sys.argv[1]).read(); w, h = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (1280, 720)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page(viewport={'width': w, 'height': h}); logs = []
    pg.on('console', lambda m: logs.append(m.text) if m.type == 'error' else None); pg.on('pageerror', lambda e: logs.append('PAGEERR ' + str(e)[:400]))
    pg.goto('http://localhost:5199/'); pg.wait_for_function("window.G&&G.screen==='title'", timeout=60000)
    def step(s): pg.evaluate('(s)=>__step(s)', s); pg.wait_for_timeout(60)
    def shot(n):
        # The canvas is composited by hand because headless frames are stepped, not presented.
        d = pg.evaluate("()=>{G.st.render();return document.getElementById('c').toDataURL('image/jpeg',.9)}"); pg.evaluate("(d)=>{let i=document.getElementById('snap');if(!i){i=new Image();i.id='snap';i.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:0;pointer-events:none';document.getElementById('c').after(i)}i.src=d}", d); pg.wait_for_timeout(120); pg.screenshot(path=f'.shots/{n}.jpg', type='jpeg', quality=88); pg.evaluate("()=>document.getElementById('snap').remove()")
    def click(t, n=0): pg.locator(f'button:has-text("{t}")').nth(n).click(timeout=5000); pg.wait_for_timeout(80)
    step(.2)
    try: exec(src)
    except Exception as e: print('SCRIPT', repr(e)[:700])
    print('\n'.join(dict.fromkeys(logs))[:2500]); b.close()
