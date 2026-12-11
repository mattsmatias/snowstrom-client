# Kuplat kahden puhujan keskustelussa: yksi yhteinen pino, ei päällekkäisyyksiä, pehmeä liike. python3 tests/bubbles_test.py
import asyncio, subprocess, sys, time, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8895; passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1
    else: failed += 1; print('FAIL', m)
SAMPLE = """(()=>{const out=[];for(const b of ISO.chat.bubbles){const r=b.el.getBoundingClientRect();if(!b.el.classList.contains('fade'))out.push({t:b.text,top:r.top,bottom:r.bottom,left:r.left,right:r.right,row:b.row})}return out})()"""
async def run(p, label, vp, dpr, mobile):
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = await (await b.new_context(viewport=vp, device_scale_factor=dpr, is_mobile=mobile, has_touch=mobile)).new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(f'http://127.0.0.1:{PORT}/testi.html'); await pg.wait_for_function('window.ISO && ISO.auth'); await pg.evaluate('ISO.auth.el.hidden = true')
    # kaksi hahmoa eri korkeuksilla ja kohdissa (5×5): A edessä, B takana
    await pg.evaluate("""(()=>{const R=ISO.app.renderer,A=R.actors[0];Object.assign(A,{x:1,y:3,name:'Aino'});
      const B={x:3,y:1,skin:'neulepaita',state:'idle',dir:4,name:'Bruno'};ISO.app.setActors([A,B]);window.__B=B})()""")
    await pg.evaluate("""window.__log=[];(function f(){window.__log.push(%s);if(window.__log.length<2000)requestAnimationFrame(f)})()""" % SAMPLE)
    msgs = [('A', 'Moi!'), ('B', 'Moro :D'), ('A', 'Mitä kuuluu tänään, onko kaikki hyvin siellä Pixeltownissa?'), ('B', 'Hyvää'),
            ('A', 'Kävellään'), ('B', 'Ok, tullaan perässä ja katsotaan miltä patsas näyttää takaa :)'), ('A', 'Jes'), ('B', 'Moikka')]
    for i, (w, t) in enumerate(msgs):
        who = 'ISO.app.renderer.actors[0]' if w == 'A' else 'window.__B'
        await pg.evaluate(f"ISO.chat.say({t!r}, {who})")
        if i == 4: await pg.evaluate("ISO.app.walk(ISO.app.renderer.actors[0],{x:3,y:3})")
        await pg.wait_for_timeout(700 if i % 2 else 350)
    await pg.wait_for_timeout(3500)
    log = await pg.evaluate("window.__log")
    overl = []; jumps = []; prev = {}
    for fr in log:
        for i in range(len(fr)):
            for j in range(i + 1, len(fr)):
                a, c = fr[i], fr[j]
                if a['left'] < c['right'] - 1 and c['left'] < a['right'] - 1 and a['top'] < c['bottom'] - 1 and c['top'] < a['bottom'] - 1: overl.append((a['t'], c['t'], round(a['top']), round(c['top'])))
        cur = {x['t']: x['top'] for x in fr}
        for t, y in cur.items():
            if t in prev and abs(y - prev[t]) > 14: jumps.append((t, round(prev[t]), round(y)))
        prev = cur
    ok(len(log) > 200, f'{label}: kuvia mitattu {len(log)}')
    ok(not overl, f'{label}: ei päällekkäisiä kuplia yhdessäkään kuvassa ({len(overl)} kpl, esim. {overl[:3]})')
    ok(not jumps, f'{label}: ei hyppäyksiä, liike liukuu (yli 14 px / kuva: {jumps[:3]})')
    last = await pg.evaluate(SAMPLE)
    hy = await pg.evaluate("""(()=>{const R=ISO.app.renderer,k=R.canvas.width/R.canvas.clientWidth;return Math.min(...R.actors.map(a=>{const c=ISO.tileAnchor(a.x,a.y,0,R.originX,R.originY);return (R.oy+(c.y-66)*R.scale)/k}))})()""")
    newest = min(last, key=lambda x: x['row'])
    ok(newest['bottom'] <= hy + 1.5, f'{label}: uusin kupla korkeimman pään yläpuolella ({newest["bottom"]:.0f} <= {hy:.0f})')
    srt = sorted(last, key=lambda x: x['row'])
    ok(all(srt[i]['top'] >= srt[i + 1]['bottom'] - 1 for i in range(len(srt) - 1)), f'{label}: vanhemmat kuplat järjestyksessä uusimman yläpuolella')
    # häntä vain uusimmassa
    ok(await pg.evaluate("ISO.chat.bubbles.filter(b=>b.el.classList.contains('tail')).length") <= 1, f'{label}: häntä vain alimmassa kuplassa')
    await pg.screenshot(path=str(ROOT / 'shots' / f'kuplat_{label}.png'))
    ok(not errs, f'{label}: ei virheitä {errs}')
    await b.close()
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            await run(p, 'puhelin', {'width': 390, 'height': 844}, 3, True)
            await run(p, 'tietokone', {'width': 1280, 'height': 800}, 1, False)
    finally: srv.terminate()
    print(f'kuplat: {passed} ok, {failed} virhettä'); sys.exit(1 if failed else 0)
asyncio.run(main())
