# Huonekalut (kissapatsas): python3 tests/furni_test.py
import asyncio, subprocess, sys, time, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PORT = 8886; passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1
    else: failed += 1; print('FAIL', m)
IDLE = "ISO.app.renderer.actors.every(a=>!a.step&&!(a.path&&a.path.length))"
DRAWN = """(rot)=>{const R=ISO.app.renderer,f=R.furni[0],fr=ISO.furniFrame(f.id,rot),c=ISO.tileAnchor(f.x,f.y,0,R.originX,R.originY);R.drawWorld();
  const cv=document.createElement('canvas');cv.width=fr.w;cv.height=fr.h;const g=cv.getContext('2d');g.drawImage(fr.img,0,0);const s=g.getImageData(0,0,fr.w,fr.h).data,
  b=R.buffer.getContext('2d').getImageData(Math.round(c.x-fr.ax),Math.round(c.y-fr.ay),fr.w,fr.h).data;let d=0,n=0;for(let i=0;i<s.length;i+=4)if(s[i+3]){n++;if(s[i]!==b[i]||s[i+1]!==b[i+1]||s[i+2]!==b[i+2])d++}
  let bottom=0;for(let y=fr.h-1;y>=0&&!bottom;y--)for(let x=0;x<fr.w;x++)if(s[(y*fr.w+x)*4+3]){bottom=y;break}
  return {d,n,bottomY:Math.round(c.y-fr.ay)+bottom,tileBottom:c.y+Math.round(16*fr.w/64),src:fr.img.src.split('/').pop()}}"""
async def run(p, label, vp, dpr, mobile):
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = await b.new_context(viewport=vp, device_scale_factor=dpr, is_mobile=mobile, has_touch=mobile); pg = await ctx.new_page()
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(f'http://127.0.0.1:{PORT}/testi.html'); await pg.wait_for_function('window.ISO && ISO.auth'); await pg.evaluate('ISO.auth.el.hidden = true')
    await pg.evaluate("ISO.preloadFurni('kissapatsas')"); await pg.wait_for_timeout(300)
    f = await pg.evaluate("JSON.parse(JSON.stringify(ISO.app.renderer.furni))")
    ok(len(f) == 1 and f[0]['id'] == 'kissapatsas' and (f[0]['x'], f[0]['y']) == (4, 0), f'{label}: kissapatsas huoneessa ruudussa 4,0 {f}')
    for rot in range(4):
        await pg.evaluate(f"ISO.app.renderer.furni[0].rot={rot}")
        d = await pg.evaluate(f"({DRAWN})({rot})")
        ok(d['d'] == 0 and d['n'] > 1500 and d['src'] == f'rot_{rot}.png' and abs(d['bottomY'] - d['tileBottom']) <= 1, f'{label}: kulma {rot}: piirretty pikselilleen, jalusta ruudun alakärjessä {d}')
    await pg.evaluate("ISO.app.renderer.furni[0].rot=0;ISO.app.renderer.dirty=true;ISO.app.draw()")
    # este: ruutu varattu, reitti kiertää, ruutuun ei voi kävellä
    ok(await pg.evaluate("ISO.app.renderer.room.get(4,0).blocked===true"), f'{label}: patsaan ruutu on varattu')
    ok(await pg.evaluate("ISO.app.walk(ISO.app.renderer.actors[0],{x:4,y:0})") is False, f'{label}: patsaan ruutuun ei voi kävellä')
    path = await pg.evaluate("ISO.findPath(ISO.app.renderer.room,{x:3,y:0},{x:4,y:1}).map(t=>t.x+','+t.y)")
    ok('4,0' not in path, f'{label}: reitti kiertää patsaan {path}')
    # syvyys: hahmo patsaan takana jää patsaan taakse, edessä näkyy edessä
    async def covered(x, y):
        await pg.evaluate(f"(()=>{{const a=ISO.app.renderer.actors[0];Object.assign(a,{{x:{x},y:{y},state:'idle',dir:3,step:null,path:[],fx:undefined,fy:undefined}});ISO.app.renderer.dirty=true;ISO.app.draw()}})()")
        return await pg.evaluate("""(()=>{const R=ISO.app.renderer,a=R.actors[0],f=ISO.skinFrame(a.skin,'idle',a.dir),c=ISO.tileAnchor(a.x,a.y,0,R.originX,R.originY);R.drawWorld();
          const cv=document.createElement('canvas');cv.width=f.w;cv.height=f.h;const g=cv.getContext('2d');g.drawImage(f.img,0,0);const s=g.getImageData(0,0,f.w,f.h).data,
          b=R.buffer.getContext('2d').getImageData(c.x-f.ax,c.y-f.ay,f.w,f.h).data;let d=0,n=0;for(let i=0;i<s.length;i+=4)if(s[i+3]){n++;if(s[i]!==b[i]||s[i+1]!==b[i+1]||s[i+2]!==b[i+2])d++}return d/n})()""")
    await pg.evaluate("ISO.app.loadRoom('8x8');ISO.app.setActors(ISO.app.renderer.actors);ISO.app.setFurni([{id:'kissapatsas',x:4,y:4,rot:0}])"); await pg.wait_for_timeout(100)
    behind, front = await covered(3, 3), await covered(5, 5)
    ok(behind > 0.2 and front == 0, f'{label}: syvyys: takana oleva hahmo jää patsaan taakse ({behind:.2f}), edessä oleva näkyy kokonaan ({front})')
    await pg.click('#tp button[data-room]'); await pg.wait_for_timeout(100)
    for _ in range(6):
        await pg.click('#tp button[data-room]'); await pg.wait_for_timeout(80)
    ok(await pg.evaluate("ISO.app.renderer.room.id") == '5x5' and await pg.evaluate("ISO.app.renderer.furni.length") == 1, f'{label}: huoneen vaihto: patsas uudessa huoneessa')
    # kosketus avaa kortin, Käännä kääntää, lattia sulkee
    await pg.evaluate("ISO.preloadFurni('kissapatsas')"); await pg.wait_for_timeout(150)
    x, y = await pg.evaluate("""(()=>{const R=ISO.app.renderer,f=R.furni[0],c=ISO.tileAnchor(f.x,f.y,0,R.originX,R.originY),k=R.canvas.width/R.canvas.clientWidth,r=R.canvas.getBoundingClientRect();
       return [r.left+(R.ox+c.x*R.scale)/k, r.top+(R.oy+(c.y-40)*R.scale)/k]})()""")
    await pg.mouse.click(x, y); await pg.wait_for_timeout(150)
    st = await pg.evaluate("(()=>{const e=ISO.furniInfo.el;return {hidden:e.hidden,name:e.querySelector('.name').textContent,rot:e.querySelector('.rot')&&e.querySelector('.rot').textContent,img:e.querySelector('.pic img').src.split('/').pop()}})()")
    ok(not st['hidden'] and st['name'] == 'Kissapatsas' and st['img'] == 'kortti_0.png' and st['rot'] is None, f'{label}: patsaan kosketus avaa kortin {st}')
    ok(await pg.evaluate("ISO.profile.el.hidden"), f'{label}: profiili ei aukea patsaasta')
    rr = await pg.evaluate("(()=>{const e=ISO.furniInfo.el,h=e.querySelector('header');return {cls:e.classList.contains('ltd'),rb:e.querySelector('.rb').textContent,rs:e.querySelector('.rs').textContent,line:getComputedStyle(h).borderBottomColor,shadow:getComputedStyle(h).boxShadow}})()")
    ok(rr['cls'] and rr['rb'] == 'LTD' and rr['rs'] == 'Limited Edition' and rr['line'] == 'rgb(201, 162, 74)' and 'rgba' in rr['shadow'], f'{label}: LTD-otsikko: merkki, teksti, kultainen alaraita {rr}')
    for rar, badge in (('rare', 'RARE'), ('common', 'COMMON')):
        got = await pg.evaluate(f"(()=>{{ISO.FURNI.kissapatsas.rarity='{rar}';ISO.furniInfo.refresh();const e=ISO.furniInfo.el;return [e.classList.contains('{rar}'),e.querySelector('.rb').textContent,getComputedStyle(e.querySelector('header')).borderBottomColor]}})()")
        ok(got[0] and got[1] == badge and got[2] != 'rgb(201, 162, 74)', f'{label}: {badge}-otsikko ilman kultaa {got}')
    await pg.evaluate("ISO.FURNI.kissapatsas.rarity='ltd';ISO.furniInfo.refresh()")
    rots = []
    for _ in range(4):
        await pg.click('#furniCard .turn'); rots.append(await pg.evaluate("[ISO.app.renderer.furni[0].rot, document.querySelector('#furniCard .pic img').src.split('/').pop()]"))
    ok([r[0] for r in rots] == [1, 2, 3, 0] and [r[1] for r in rots] == ['kortti_1.png', 'kortti_2.png', 'kortti_3.png', 'kortti_0.png'], f'{label}: Käännä kiertää 4 kulmaa {rots}')
    d = await pg.evaluate("(()=>{ISO.app.renderer.furni[0].rot=2;return 0})()"); d = await pg.evaluate(f"({DRAWN})(2)")
    ok(d['d'] == 0, f'{label}: käännetty kulma piirtyy huoneeseen')
    fx, fy = await pg.evaluate("""(()=>{const R=ISO.app.renderer,c=R.tileCenter(1,3),k=R.canvas.width/R.canvas.clientWidth,r=R.canvas.getBoundingClientRect();return [r.left+c.x/k,r.top+c.y/k]})()""")
    await pg.mouse.click(fx, fy); await pg.wait_for_timeout(150)
    ok(await pg.evaluate("ISO.furniInfo.el.hidden"), f'{label}: lattian kosketus sulkee kortin')
    await pg.wait_for_function(IDLE, timeout=8000)
    ok(await pg.evaluate("[ISO.app.renderer.actors[0].x,ISO.app.renderer.actors[0].y]") == [1, 3], f'{label}: ja hahmo kävelee')
    hx, hy = await pg.evaluate("""(()=>{const R=ISO.app.renderer,a=R.actors[0],c=ISO.tileAnchor(a.x,a.y,0,R.originX,R.originY),k=R.canvas.width/R.canvas.clientWidth,r=R.canvas.getBoundingClientRect();return [r.left+(R.ox+c.x*R.scale)/k, r.top+(R.oy+(c.y-30)*R.scale)/k]})()""")
    await pg.mouse.click(hx, hy); await pg.wait_for_timeout(150)
    ok(await pg.evaluate("!ISO.profile.el.hidden && ISO.furniInfo.el.hidden"), f'{label}: hahmon kosketus avaa edelleen profiilin')
    await pg.screenshot(path=str(ROOT / 'shots' / f'patsas_{label}.png'))
    ok(not errs, f'{label}: ei virheitä {errs}')
    await b.close()
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            await run(p, 'puhelin', {'width': 390, 'height': 844}, 3, True)
            await run(p, 'tietokone', {'width': 1280, 'height': 800}, 1, False)
    finally: srv.terminate()
    print(f'huonekalut: {passed} ok, {failed} virhettä'); sys.exit(1 if failed else 0)
asyncio.run(main())
