"""Step the game's clock in headless Chrome and save stills. usage: shot.py out.png url_query seconds[,seconds] [w h]"""
import sys, time, base64
from playwright.sync_api import sync_playwright
out, query, secs = sys.argv[1], sys.argv[2], [float(x) for x in sys.argv[3].split(',')]
w, h = (int(sys.argv[4]), int(sys.argv[5])) if len(sys.argv) > 5 else (1280, 720)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'])
    pg = b.new_page(viewport={'width': w, 'height': h}); logs = []
    pg.on('console', lambda m: logs.append(m.text) if m.type in ('error', 'warning') else None); pg.on('pageerror', lambda e: logs.append('PAGEERR ' + str(e)))
    pg.goto('http://localhost:5199/dev.html?auto=0&' + query); 
    try: pg.wait_for_function('window.ready===true', timeout=90000)
    except Exception as e: print('not ready', str(e)[:80])
    t = 0; t0 = time.time()
    for i, s in enumerate(secs):
        d = pg.evaluate('''(n)=>{const r=st.render.bind(st);st.render=()=>{};for(let i=0;i<n;i++)tick(1/30);st.render=r;tick(1/60);return document.getElementById('c').toDataURL('image/jpeg',.9)}''', max(1, int((s - t) * 30))); t = s
        open(out.replace('.jpg', f'_{i}.jpg') if len(secs) > 1 else out, 'wb').write(base64.b64decode(d.split(',')[1]))
    print('took', round(time.time() - t0, 1)); print('\n'.join(dict.fromkeys(logs))[:3000]); b.close()
