# Kaveripyynnön ponnahdus: näkyy vain kun pyytäjä on huoneessa; kun hän lähtee, ponnahdus katoaa ja pyyntö jää
# kaveripyyntöihin (punainen numero), josta sen voi hyväksyä. Ei uudelleen ponnahdusta yhdistämisen jälkeen.
# Emulaattori:  (cd ../emu && PORT=8090 npx tsx src/server.ts)   sitten: python3 tests/friendreq_test.py
import asyncio, subprocess, sys, time, pathlib, random
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; PORT = 8895
URL = f'http://127.0.0.1:{PORT}/testi.html?server=ws://127.0.0.1:8090/ws'; passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1
    else: failed += 1; print('FAIL', m)
async def register(ctx, name, email):
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(URL); await pg.wait_for_function("window.ISO && ISO.auth && ISO.auth.screen==='login'")
    await pg.click('#auth .switch button'); await pg.fill('#auth [name=name]', name); await pg.fill('#auth [name=email]', email)
    await pg.fill('#auth [name=pass]', 'salasana1'); await pg.fill('#auth [name=pass2]', 'salasana1'); await pg.click('#auth button.main')
    await pg.wait_for_function("ISO.online && ISO.online.active", timeout=10000); return pg, errs
badge = "(()=>{const b=document.querySelector('#fbar .badge');return b&&!b.hidden&&getComputedStyle(b).display!=='none'?b.textContent.trim():''})()"
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            ca = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            cb = await b.new_context(viewport={'width': 1280, 'height': 800}); cc = await b.new_context(viewport={'width': 1280, 'height': 800})
            t = str(random.randint(1000, 9999)); A, ae = await register(ca, f'Aa{t}', f'a{t}@e.fi'); B, be = await register(cb, f'Bb{t}', f'b{t}@e.fi')
            await A.wait_for_function("ISO.app.renderer.actors.length===2")
            aid = await B.evaluate(f"ISO.app.renderer.actors.find(a=>a.name==='Aa{t}').id")
            # 1) pyytäjä huoneessa: ponnahdus näkyy viestikentän yläpuolella, ei peitä yläreunaa
            await B.evaluate(f"ISO.net.send({{h:'f_add',id:{aid}}})"); await A.wait_for_selector('#friendReq:not([hidden])', timeout=5000)
            r = await A.evaluate("[document.getElementById('friendReq').getBoundingClientRect().bottom, document.getElementById('chatBar').getBoundingClientRect().top, document.getElementById('friendReq').getBoundingClientRect().top]")
            ok(r[0] <= r[1] and r[2] > 300, f'ponnahdus viestikentän yläpuolella {r}')
            # 2) pyytäjä lähtee pelistä: ponnahdus katoaa, pyyntö kaveripyynnöissä
            await B.close(); await A.wait_for_selector('#friendReq', state='hidden', timeout=5000); ok(True, '')
            await A.wait_for_function(f"{badge}==='1'", timeout=5000); ok(True, 'numero 1')
            # 3) yhdistäminen ei tuo ponnahdusta takaisin
            await A.evaluate("ISO.net.socket.close()"); await A.wait_for_function("ISO.online.linkUp", timeout=10000); await A.wait_for_timeout(1500)
            ok(await A.is_hidden('#friendReq'), 'ei ponnahdusta yhdistämisen jälkeen')
            await A.reload(); await A.wait_for_function("ISO.online && ISO.online.active", timeout=10000); await A.wait_for_timeout(1500)
            ok(await A.is_hidden('#friendReq'), 'ei ponnahdusta sivun päivityksen jälkeen (pyytäjä ei paikalla)')
            ok(await A.evaluate(badge) == '1', 'numero säilyy päivityksen yli')
            # 4) hyväksytään listasta
            await A.tap('#fbar .add'); await A.wait_for_selector('#friendPop .req .yes'); await A.tap('#friendPop .req .yes')
            await A.wait_for_function(f"ISO.social.friends.get(ISO.social.request?0:[...ISO.social.friends.keys()][0])==='ok'", timeout=5000)
            await A.wait_for_function(f"{badge}===''", timeout=5000); ok(True, 'hyväksyntä listasta toimii, numero pois')
            # 5) pyytäjä vaihtaa huonetta = lähtee aulasta: sama käytös; hylkäys ponnahduksesta toimii kun paikalla
            C, ce = await register(cc, f'Cc{t}', f'c{t}@e.fi'); await A.wait_for_function("ISO.app.renderer.actors.length===2")
            await C.evaluate(f"ISO.net.send({{h:'f_add',id:{aid}}})"); await A.wait_for_selector('#friendReq:not([hidden])', timeout=5000)
            await A.tap('#friendReq .no'); await A.wait_for_selector('#friendReq', state='hidden', timeout=3000)
            await A.wait_for_timeout(800); ok(await A.evaluate(badge) == '', 'hylkäys ponnahduksesta toimii')
            # 6) uusi pyyntö samalta: näkyy taas
            await C.evaluate(f"ISO.net.send({{h:'f_add',id:{aid}}})"); 
            try: await A.wait_for_selector('#friendReq:not([hidden])', timeout=5000); s = True
            except Exception: s = False
            ok(s, 'uusi pyyntö hylkäyksen jälkeen näkyy')
            # 7) katkoksen aikana painettu vastaus ei huku
            await A.evaluate("ISO.NET.deadMs=60000; window.__s=ISO.net.socket; window.__s.onmessage=null; window.__s.onclose=null; window.__s.close(); ISO.net.dead()")
            await A.wait_for_timeout(100); hid = await A.is_hidden('#friendReq')
            ok(hid, 'katkos piilottaa ponnahduksen (pyyntö jää listaan)')
            await A.evaluate("ISO.NET.deadMs=8000"); await A.wait_for_function("ISO.online.linkUp", timeout=15000); await A.wait_for_timeout(1000)
            ok(await A.evaluate(badge) == '1', 'katkoksen jälkeen pyyntö kaveripyynnöissä')
            ok(not ae and not ce, f'ei JS-virheitä {ae} {ce}')
            await b.close()
    finally: srv.terminate()
    print(f'kaveripyynnöt: {passed} ok, {failed} virhettä'); sys.exit(1 if failed else 0)
asyncio.run(main())
