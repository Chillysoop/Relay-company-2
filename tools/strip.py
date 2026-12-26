"""Close-up film strip of one unit. usage: strip.py out.jpg query unitIndex start frames step"""
import sys, base64, io
from playwright.sync_api import sync_playwright
from PIL import Image
out, query, ui, t0, n, dt = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]), int(sys.argv[5]), float(sys.argv[6])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'])
    pg = b.new_page(viewport={'width': 480, 'height': 400}); pg.goto('http://localhost:5199/dev.html?auto=0&' + query); pg.wait_for_function('window.ready===true', timeout=90000)
    pg.evaluate("""([ui,n])=>{const r=st.render.bind(st);st.render=()=>{};for(let i=0;i<n;i++)tick(1/60);st.render=r;const pick=window.b.units.filter(u=>u.team===(ui<0?1:0))[Math.abs(ui)-(ui<0?1:0)];window.uu=pick;v.frame=()=>{st.want.set(pick.x/40,.9,pick.y/40);st.wantDist=9.5;st.wantPitch=.42;st.wantYaw=0;st.snap=true}}""", [int(ui), int(t0 * 60)])
    ims = []
    for i in range(n):
        d = pg.evaluate("(k)=>{for(let i=0;i<k-1;i++){const r=st.render;st.render=()=>{};tick(1/60);st.render=r}tick(1/60);return document.getElementById('c').toDataURL('image/jpeg',.9)}", max(1, round(dt * 60))); ims.append(Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))))
    cols = 5; S = Image.new('RGB', (cols * 384, (n + cols - 1) // cols * 320))
    for i, m in enumerate(ims): S.paste(m.resize((384, 320)), (i % cols * 384, i // cols * 320))
    S.save(out, quality=84); b.close()
