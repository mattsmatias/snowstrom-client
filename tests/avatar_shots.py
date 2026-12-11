# Vaihe 4.0: hahmojen vertailukuvat: python3 tests/avatar_shots.py
import asyncio, subprocess, sys, time, pathlib, io, base64, json
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw, ImageFont
ROOT = pathlib.Path(__file__).resolve().parent.parent; PORT = '8850'; SH = ROOT / 'shots'
SIZES = [64, 68, 72, 80]
try: F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 20); FS = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 15)
except Exception: F = FS = ImageFont.load_default()
srv = subprocess.Popen([sys.executable, '-m', 'http.server', PORT, '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
def sheet(items, cols, name, title):
    w = max(i.width for i, _ in items); h = max(i.height for i, _ in items)
    rows = (len(items) + cols - 1) // cols; S = Image.new('RGB', (cols * w, rows * (h + 30) + 40), '#111'); d = ImageDraw.Draw(S)
    d.text((10, 8), title, fill='#fff', font=F)
    for k, (im, lab) in enumerate(items):
        x = (k % cols) * w; y = 40 + (k // cols) * (h + 30); S.paste(im, (x + (w - im.width) // 2, y + 28)); d.text((x + 8, y + 4), lab, fill='#ddd', font=FS)
    S.save(SH / name); return S.size
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); pg = await b.new_page(viewport={'width': 1280, 'height': 800})
        await pg.goto(f'http://127.0.0.1:{PORT}/index.html'); await pg.wait_for_timeout(300)
        async def shot(room, actors, scale, dev=False, crop=None):
            await pg.evaluate(f"ISO.app.loadRoom('{room}')"); await pg.evaluate(f"ISO.app.setActors({json.dumps(actors)})")
            await pg.evaluate(f"ISO.app.setScale({scale})"); await pg.evaluate(f"ISO.app.setDev({'true' if dev else 'false'})"); await pg.mouse.move(2, 798)
            im = Image.open(io.BytesIO(await pg.screenshot())).convert('RGB')
            if crop:
                box = await pg.evaluate(f"""(()=>{{const R=ISO.app.renderer;return [R.ox,R.oy,R.ox+R.buffer.width*R.scale,R.oy+R.buffer.height*R.scale]}})()""")
                box = [max(0, box[0] - 8), max(0, box[1] - 8), min(1280, box[2] + 8), min(800, box[3] + 8)]; im = im.crop(box)
            return im
        A = lambda x, y, H, d=3: {'x': x, 'y': y, 'H': H, 'dir': d}
        # 1. rinnakkain samalla lattialla, sama zoom: 8×8, sama syvyys x + y = 7
        im = await shot('8x8', [A(2, 5, 64), A(3, 4, 68), A(4, 3, 72), A(5, 2, 80)], 2); im.save(SH / 'hahmo_rinnakkain_8x8.png')
        im = await shot('5x5', [A(1, 3, 64), A(2, 2, 68), A(3, 1, 72), A(4, 0, 80)], 3, crop=True); im.save(SH / 'hahmo_rinnakkain_5x5_zoom3.png')
        # 2.–7. tilanteet, jokainen neljällä koolla
        cases = [('hahmo_keskella.png', '5×5 keskellä (ruutu 2,2)', '5x5', lambda H: [A(2, 2, H, 3)]),
                 ('hahmo_seinan_vieressa.png', 'Seinän vieressä (ruutu 0,2, katsoo +x)', '5x5', lambda H: [A(0, 2, H, 2)]),
                 ('hahmo_sisakulmassa.png', 'Sisäkulmassa (ruutu 0,0)', '5x5', lambda H: [A(0, 0, H, 3)]),
                 ('hahmo_vasen_ovi.png', 'Vasemman oviaukon kohdalla (saapumisruutu 0,2, suunta 2)', 'ovi_vasen', lambda H: [A(0, 2, H, 2)]),
                 ('hahmo_oikea_ovi.png', 'Oikean oviaukon kohdalla (saapumisruutu 2,0, suunta 4)', 'ovi_oikea', lambda H: [A(2, 0, H, 4)])]
        for name, title, room, act in cases:
            items = [(await shot(room, act(H), 2, crop=True), f'{H} px') for H in SIZES]; print(name, sheet(items, 4, name, title))
        items = [(await shot(rid, [A(*xy, H, d)], 2, dev=True, crop=True), f'{H} px') for rid, xy, d in [('ovi_vasen', (0, 2), 2)] for H in SIZES]
        print(sheet(items, 4, 'hahmo_saapumisruutu_kehitys.png', 'Saapumisruudussa, kehittäjätila (ovi d1, ruutu 0,2,0, suunta 2)'))
        # 8 suuntaa huoneessa (72 px) ja spritet ×4 kaikilla koilla
        ring = [(1, 1, 0), (2, 1, 1), (3, 1, 2), (3, 2, 3), (3, 3, 4), (2, 3, 5), (1, 3, 6), (1, 2, 7)]
        im = await shot('5x5', [A(x, y, 72, d) for x, y, d in ring], 3, crop=True); im.save(SH / 'hahmo_8_suuntaa_huoneessa.png')
        sprites = await pg.evaluate("""(()=>{const out=[];for(const H of [64,68,72,80])for(let d=0;d<8;d++){const s=ISO.avatarCanvas(H,d);out.push([H,d,s.canvas.toDataURL(),s.ax,s.ay])}return out})()""")
        cells = []
        for H, d, url, ax, ay in sprites:
            sp = Image.open(io.BytesIO(base64.b64decode(url.split(',')[1]))).convert('RGBA'); bg = Image.new('RGBA', (56, 86), (40, 44, 52, 255))
            ox, oy = 28 - ax, 84 - ay; bg.alpha_composite(sp, (ox, oy)); dd = ImageDraw.Draw(bg); dd.point((27, 84), fill=(255, 60, 60, 255)); dd.point((28, 84), fill=(255, 60, 60, 255))
            cells.append((bg.convert('RGB').resize((56 * 4, 86 * 4), Image.NEAREST), f'{H} px, suunta {d}'))
        print(sheet(cells, 8, 'hahmo_8_suuntaa_spritet.png', 'Kaikki 8 suuntaa (ISO.DIRS 0–7) ×4, punainen = kiinnityspiste'))
        await b.close()
asyncio.run(main()); srv.terminate()
