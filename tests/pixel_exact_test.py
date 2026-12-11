# Alkuperäiset pikselit näytöllä asti: python3 tests/pixel_exact_test.py
# Jokaisella pikselisuhteella ja zoomilla jokainen testihahmon pikseli on näytöllä tasan s×s laitepikselin neliö,
# täsmälleen alkuperäisen PNG:n värinen. Ei venytystä, ei pehmennystä, ei tuplattuja tai kadonneita rivejä.
import asyncio, subprocess, sys, time, pathlib, io
from playwright.async_api import async_playwright
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parent.parent; PORT = '8895'; okc = failc = 0
def ok(c, m):
    global okc, failc
    if c: okc += 1
    else: failc += 1; print('FAIL', m)
srv = subprocess.Popen([sys.executable, '-m', 'http.server', PORT, '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
SKINS = {'neulepaita': (96, 49, 77)}
SRC = {(k, d): Image.open(ROOT / f'assets/skins/{k}/idle_{d}.png').convert('RGBA') for k in SKINS for d in range(8)}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for (vw, vh, dpr, mobile) in [(1280, 800, 1, False), (1280, 800, 1.25, False), (1280, 800, 1.5, False), (1280, 800, 2, False), (412, 915, 2.625, True), (390, 844, 3, True)]:
            ctx = await b.new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=dpr, is_mobile=mobile, has_touch=mobile); pg = await ctx.new_page()
            await pg.goto(f'http://127.0.0.1:{PORT}/index.html'); await pg.evaluate("ISO.preloadSkin('neulepaita')"); await pg.wait_for_timeout(300)
            for sk, d in (('neulepaita', 3), ('neulepaita', 2), ('neulepaita', 7), ('neulepaita', 1), ('neulepaita', 4), ('neulepaita', 6)):
                N = SKINS[sk][0]
                await pg.evaluate(f"ISO.app.setActors([{{x:2,y:2,skin:'{sk}',state:'idle',dir:{d}}}])")
                for z in (1, 2, 3, 4):
                    await pg.evaluate(f"ISO.app.setScale({z})"); await pg.wait_for_timeout(30)
                    g = await pg.evaluate(f"""(()=>{{const R=ISO.app.renderer,c=ISO.tileAnchor(2,2,0,R.originX,R.originY),f=ISO.SKINS['{sk}'].anchor;
                      return {{s:R.scale,x0:R.ox+(c.x-f.x)*R.scale,y0:R.oy+(c.y-f.y)*R.scale,cw:R.canvas.width,ch:R.canvas.height}}}})()""")
                    shot = Image.open(io.BytesIO(await pg.screenshot())).convert('RGB'); px = shot.load(); s = g['s']
                    src = SRC[(sk, d)]; sp = src.load(); bad = checked = 0
                    for sy in range(N):
                        for sx in range(N):
                            r, gg, bb, a = sp[sx, sy]
                            if not a: continue
                            X0, Y0 = g['x0'] + sx * s, g['y0'] + sy * s
                            if X0 < 0 or Y0 < 0 or X0 + s > shot.width or Y0 + s > shot.height: continue
                            checked += 1
                            if any(px[X0 + i, Y0 + j] != (r, gg, bb) for i in range(s) for j in range(s)): bad += 1
                    ok(g['cw'] == shot.width and g['ch'] == shot.height, f'DPR {dpr} {vw}×{vh}: kanvas = näytön laitepikselit ({g["cw"]}×{g["ch"]} / {shot.width}×{shot.height})')
                    ok(bad == 0 and checked > 300, f'DPR {dpr} {sk} suunta {d} zoom ×{z}: {checked} hahmon pikseliä näytöllä tasan {s}×{s} alkuperäisen värisinä, virheitä {bad}')
            await ctx.close()
        await b.close()
asyncio.run(main()); srv.terminate()
print(f'pikselitarkkuus näytöllä: {okc} ok, {failc} virhettä'); sys.exit(1 if failc else 0)
