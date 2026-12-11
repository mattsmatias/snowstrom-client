# Testipenkin (testi.html) toimintatesti: python3 tests/testpanel_test.py
import asyncio, subprocess, sys, time, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; PORT = '8899'; okc = failc = 0
def ok(c, m):
    global okc, failc
    if c: okc += 1
    else: failc += 1; print('FAIL', m)
srv = subprocess.Popen([sys.executable, '-m', 'http.server', PORT, '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
async def run(b, label, ctxargs, touch):
    ctx = await b.new_context(**ctxargs); pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(f'http://127.0.0.1:{PORT}/testi.html'); await pg.wait_for_function('window.ISO && ISO.auth'); await pg.evaluate('ISO.auth.el.hidden = true'); await pg.wait_for_timeout(600)
    dpr = ctxargs.get('device_scale_factor', 1)
    A = lambda: pg.evaluate("ISO.app.renderer.actors.map(a=>[a.skin,a.x,a.y,a.dir,a.state])")
    async def tap_tile(x, y):
        c = await pg.evaluate(f"(()=>{{const p=ISO.app.renderer.tileCenter({x},{y});return [p.x,p.y]}})()")
        if touch: await pg.touchscreen.tap(c[0] / dpr, c[1] / dpr)
        else: await pg.mouse.click(c[0] / dpr, c[1] / dpr)
        await pg.wait_for_timeout(60)
    a0 = await A(); ok(len(a0) == 1 and a0[0][0] == 'neulepaita', f'{label}: yksi hahmo (neulepaita), testihahmo poistettu {a0}')
    ok(await pg.evaluate("ISO.skinFrame('neulepaita','idle',3)!==null && !ISO.SKINS.testi_poika"), f'{label}: kuvat latautuneet, testihahmoa ei ole')
    ok(await pg.locator('#tp button').count() == 5 and 'Testihahmo' not in await pg.inner_text('#tp'), f'{label}: paneelissa vain kääntö, huone ja zoom')
    idle = lambda: pg.wait_for_function("ISO.app.renderer.actors.every(a=>!a.step&&!(a.path&&a.path.length))", timeout=8000)
    await tap_tile(4, 2); await pg.wait_for_timeout(200); w = await A()
    ok(w[0][4] == 'walk' and 'kävelee' in await pg.inner_text('#tpInfo'), f'{label}: kosketus ruutuun 4,2 -> hahmo lähtee kävelemään {w[0]}')
    fr = set()
    for _ in range(6): fr.add(await pg.evaluate("ISO.app.renderer.actors[0].frame%6")); await pg.wait_for_timeout(110)
    ok(len(fr) >= 3, f'{label}: kävelyanimaatio vaihtaa kuvaa {sorted(fr)}')
    await idle(); a = await A(); ok(a[0][1:5] == [4, 2, 2, 'idle'], f'{label}: perillä ruudussa 4,2, seisoo, katsoo suuntaan 2 (+x) {a[0]}')
    await tap_tile(1, 1); await idle(); a = await A(); ok(a[0][1:5] == [1, 1, 6, 'idle'], f'{label}: Habbo-reitti 4,2 -> 1,1: vino ensin, viimeinen askel suuntaan 6 (−x) {a[0]}')
    await tap_tile(1, 1); await pg.wait_for_timeout(150); a = await A(); ok(a[0][1:3] == [1, 1] and a[0][4] == 'idle', f'{label}: oma ruutu ei liikuta {a[0]}')
    d0 = a[0][3]; await pg.click('#tp button[data-rot="1"]'); d1 = (await A())[0][3]; await pg.click('#tp button[data-rot="-1"]'); d2 = (await A())[0][3]
    ok(d1 != d0 and d2 == d0, f'{label}: kääntöpainikkeet ↻ ja ↺ ({d0} → {d1} → {d2})')
    z0 = await pg.evaluate('ISO.app.renderer.scale'); await pg.click('#tp button[data-z="1"]'); z1 = await pg.evaluate('ISO.app.renderer.scale')
    ok(z1 == min(4, z0 + 1), f'{label}: zoom + ({z0} → {z1})'); await pg.click('#tp button[data-z="-1"]')
    for _ in range(3):
        await pg.click('#tp button[data-room]'); await pg.wait_for_timeout(50); rid = await pg.evaluate('ISO.app.renderer.room.id'); a = await A()
        on = [await pg.evaluate(f"ISO.app.renderer.room.has({x},{y})") for _, x, y, _, _ in a]
        ok(all(on), f'{label}: huone {rid}, hahmot lattialla {[(x, y) for _, x, y, _, _ in a]}')
    await pg.screenshot(path=str(ROOT / 'shots' / f'testipenkki_{label}.png'))
    ok(not errs, f'{label}: ei JavaScript-virheitä {errs}')
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        await run(b, 'tietokone', {'viewport': {'width': 1280, 'height': 800}}, False)
        await run(b, 'puhelin', {'viewport': {'width': 390, 'height': 844}, 'device_scale_factor': 3, 'is_mobile': True, 'has_touch': True}, True)
        await b.close()
asyncio.run(main()); srv.terminate()
print(f'testipenkki: {okc} ok, {failc} virhettä'); sys.exit(1 if failc else 0)
