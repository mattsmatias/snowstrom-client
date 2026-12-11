# Oviaukkojen suurennokset suoraan maailmapuskurista (×6, nearest neighbor): python3 tests/door_zoom.py
import asyncio, subprocess, sys, time, pathlib, base64, io
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFont
ROOT = pathlib.Path(__file__).resolve().parent.parent; PORT = '8840'; SC = 6
CASES = [('ovi_vasen', 'L0,2', 'Vasen seinä, keskellä'), ('ovi_oikea', 'R2,0', 'Oikea seinä, keskellä'), ('ovi_kulma', 'L0,0', 'Vasen, sisäkulman vieressä'),
         ('ovi_kulma2', 'R0,0', 'Oikea, sisäkulman vieressä'), ('ovi_paaty', 'L0,4', 'Vasen seinä, päädyssä'), ('ovi_paaty', 'R4,0', 'Oikea seinä, päädyssä'), ('ovi_kaukopaa', 'R4,0', 'Seinän kaukopää')]
srv = subprocess.Popen([sys.executable, '-m', 'http.server', PORT, '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
async def main():
    out = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = await b.new_page()
        await pg.goto(f'http://127.0.0.1:{PORT}/index.html'); await pg.wait_for_timeout(300)
        for rid, wid, label in CASES:
            r = await pg.evaluate(f"""(()=>{{ISO.app.loadRoom('{rid}');const R=ISO.app.renderer;R.hover=null;R.drawWorld();const e=R.walls.find(w=>w.id==='{wid}');
              const both=('{rid}'==='ovi_kulma'||'{rid}'==='ovi_kulma2')?R.walls.filter(w=>w.id==='L0,0'||w.id==='R0,0'):[e];let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
              for(const w of both)for(const u of [0,1]){{const p=ISO.wallPoint(w,u,0,R.originX,R.originY);x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y)}}
              return {{url:R.buffer.toDataURL('image/png'),box:[Math.floor(x0-12),Math.floor(y0-126),Math.ceil(x1+12),Math.ceil(y1+12)]}}}})()""")
            im = Image.open(io.BytesIO(base64.b64decode(r['url'].split(',')[1]))).convert('RGBA')
            bg = Image.new('RGBA', im.size, (0, 0, 0, 255)); bg.alpha_composite(im)
            c = bg.crop(r['box']).convert('RGB'); c = c.resize((c.width * SC, c.height * SC), Image.NEAREST); out.append((c, label))
        await b.close()
    try: f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 20)
    except Exception: f = ImageFont.load_default()
    H = max(c.height for c, _ in out) + 36; W = sum(c.width for c, _ in out) + 16 * len(out)
    sheet = Image.new('RGB', (W, H), '#222'); d = ImageDraw.Draw(sheet); x = 0
    for c, label in out: sheet.paste(c, (x, 36)); d.text((x + 4, 8), label, fill='#eee', font=f); x += c.width + 16
    sheet.save(ROOT / 'shots' / 'ovi_suurennokset.png'); print(sheet.size)
asyncio.run(main()); srv.terminate()
