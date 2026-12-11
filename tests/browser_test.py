# Selaintestit (Playwright + Chrome): python3 tests/browser_test.py
import asyncio, json, subprocess, sys, time, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent; PORT = '8810'; SH = ROOT / 'shots'
srv = subprocess.Popen([sys.executable, '-m', 'http.server', PORT, '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R = {'pass': 0, 'fail': []}
def ok(c, m):
    if c: R['pass'] += 1; R.setdefault('ok', []).append(m)
    else: R['fail'].append(m); print('FAIL', m)
PALETTE = {'#000000','#a3aec4','#4a546d','#5f6a7e','#566174','#3b4453','#77b3d5','#5a9cc6', '#dfe2e8','#c3c7cf','#8e95a5','#7f8697','#eef0f4','#6d7383'}
SKINPAL = set()
AVPAL = {'#e3b994','#c9997a','#8f939b','#777b84','#4a3a33','#2a2730'}
JS_COLORS = """(()=>{const c=document.getElementById('game'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,s=new Set();
 for(let i=0;i<d.length;i+=4)s.add('#'+[d[i],d[i+1],d[i+2]].map(v=>v.toString(16).padStart(2,'0')).join(''));return [...s]})()"""
JS_PX = "([x,y])=>{const d=document.getElementById('game').getContext('2d').getImageData(Math.floor(x),Math.floor(y),1,1).data;return '#'+[d[0],d[1],d[2]].map(v=>v.toString(16).padStart(2,'0')).join('')}"
async def pick_all(pg, dpr, label, use_touch=False, sample=None):
    tiles = await pg.evaluate("ISO.app.renderer.room.list.map(t=>[t.x,t.y])")
    if sample: tiles = tiles[::sample]
    bad = 0; skipped = [0]; checked = set()
    for x, y in tiles:
        for ox, oy in [(0, 0), (24, 0), (-24, 0), (0, 12), (0, -12)]:
            c = await pg.evaluate(f"(()=>{{const R=ISO.app.renderer,p=R.tileCenter({x},{y});return [p.x+{ox}*R.scale,p.y+{oy}*R.scale]}})()")
            cx, cy = c[0] / dpr, c[1] / dpr
            vw = await pg.evaluate('[innerWidth,innerHeight]')
            if not (1 <= cx < vw[0] - 1 and 40 <= cy < vw[1] - 30): skipped[0] += 1; continue   # näkymän ulkopuolella / työkalurivin alla
            checked.add((x, y))
            if use_touch: await pg.touchscreen.tap(cx, cy)
            else: await pg.mouse.move(cx, cy)
            h = await pg.evaluate("(()=>{const t=ISO.app.renderer.hover;return t&&[t.x,t.y]})()")
            if h != [x, y]: bad += 1
            if (ox, oy) == (0, 0):
                col = await pg.evaluate(JS_PX, c)
                if col != '#77b3d5' and col not in AVPAL and col not in SKINPAL: bad += 1   # hahmo saa peittää korostuksen keskipisteen (piirtyy korostuksen päälle)
            if use_touch:
                s = await pg.evaluate("(()=>{const t=ISO.app.renderer.selected;return t&&[t.x,t.y]})()")
                if s != [x, y]: bad += 1
                break
    ok(bad == 0 and len(checked) > 0, f'{label}: jokainen näkyvä ruutu tunnistetaan (tarkistettu {len(checked)}/{len(tiles)} ruutua, näkymän ulkopuolella {skipped[0]} pistettä), virheitä {bad}')
async def reach_all(pg):
    """Siirrä kamera ääriasentoihin: kussakin huoneen reuna (koko puskuri) on näkymässä ja marginaali säilyy."""
    return await pg.evaluate("""(()=>{const R=ISO.app.renderer,c=R.canvas,s=R.scale,bw=R.buffer.width*s,bh=R.buffer.height*s;let ok=true;
      for(const [dx,dy] of [[1e6,0],[-1e6,0],[0,1e6],[0,-1e6]]){R.camX=0;R.camY=0;ISO.app.pan(dx,dy);R.render();
        if(dx>0&&!(R.ox>=0&&R.ox<=8))ok=false; if(dx<0&&!(R.ox+bw<=c.width&&R.ox+bw>=c.width-8))ok=false;
        if(bh>c.height){ if(dy>0&&!(R.oy>=0))ok=false; if(dy<0&&!(R.oy+bh<=c.height))ok=false; }}
      R.camX=R.camY=0;ISO.app.draw();return ok})()""")
async def gaps(pg):
    """Mustat raot: seinäpikselien välissä samassa sarakkeessa ei saa olla läpinäkyvää pikseliä."""
    return await pg.evaluate("""(()=>{const R=ISO.app.renderer;R.drawWorld();const b=R.buffer,d=b.getContext('2d').getImageData(0,0,b.width,b.height).data,W=b.width;
      const wall=new Set(['223,226,232','195,199,207','142,149,165','127,134,151','238,240,244','109,115,131']);let n=0;
      for(let x=0;x<W;x++){let seen=false,gap=false;for(let y=0;y<b.height;y++){const i=(y*W+x)*4,k=d[i]+','+d[i+1]+','+d[i+2];
        if(d[i+3]&&wall.has(k)){if(gap){n++;break}seen=true}else if(seen&&!d[i+3])gap=true;else if(seen&&d[i+3])break}}return n})()""")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        # ---------- tietokone ----------
        ctx = await b.new_context(viewport={'width': 1280, 'height': 800}); pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(f'http://127.0.0.1:{PORT}/index.html?dev=1'); await pg.wait_for_timeout(300)
        await pg.evaluate("ISO.app.setDev(false)")   # kehittäjämerkinnät pois pikselitarkistuksista; info-teksti näkyy silti (?dev=1)
        # ---- vaihe 1 lukittu: pelkkä lattia täsmälleen sama kuin hyväksytyssä versiossa ----
        lock = json.load(open(ROOT / 'tests' / 'floor_lock.json'))
        cur = await pg.evaluate("""(()=>{ISO.app.setWalls(false);const out={};for(const r of ISO.ROOMS){ISO.app.loadRoom(r.id);const R=ISO.app.renderer;R.drawWorld();const b=R.buffer,d=b.getContext('2d').getImageData(0,0,b.width,b.height).data;
          let h=2166136261>>>0;for(let i=0;i<d.length;i++){h^=d[i];h=Math.imul(h,16777619)>>>0}out[r.id]={w:b.width,h:b.height,fnv:h.toString(16)}}return out})()""")
        for rid, v in lock.items(): ok(cur.get(rid) == v, f'lukittu lattia {rid}: identtinen hyväksytyn version kanssa ({cur.get(rid)})')
        # seinät päällä: jokainen lattiapikseli (myös reunapinnat) on edelleen sama, eikä seinä peitä yhtään lattiapikseliä
        for rid in [r['id'] for r in await pg.evaluate('ISO.ROOMS')]:
            res = await pg.evaluate(f"""(()=>{{const R=ISO.app.renderer;ISO.app.setWalls(false);ISO.app.loadRoom('{rid}');R.drawWorld();const f=R.buffer,fd=f.getContext('2d').getImageData(0,0,f.width,f.height).data,fo=[R.originX,R.originY],fw=f.width,fh=f.height;
              ISO.app.setWalls(true);ISO.app.loadRoom('{rid}');R.drawWorld();const w=R.buffer,wd=w.getContext('2d').getImageData(0,0,w.width,w.height).data,dx=R.originX-fo[0],dy=R.originY-fo[1];
              let diff=0,floorPx=0,wallPx=0,wallPick=0;
              for(let y=0;y<fh;y++)for(let x=0;x<fw;x++){{const i=(y*fw+x)*4;if(!fd[i+3])continue;floorPx++;const j=((y+dy)*w.width+x+dx)*4;if(fd[i]!==wd[j]||fd[i+1]!==wd[j+1]||fd[i+2]!==wd[j+2]||wd[j+3]!==255)diff++}}
              for(let y=0;y<w.height;y++)for(let x=0;x<w.width;x++){{const j=(y*w.width+x)*4;if(!wd[j+3])continue;const fx=x-dx,fy=y-dy;if(fx>=0&&fy>=0&&fx<fw&&fy<fh&&fd[(fy*fw+fx)*4+3])continue;wallPx++;
                const t=ISO.toTile(x+0.5,y+0.5,0,R.originX,R.originY);if(R.room.has(t.x,t.y))wallPick++}}
              return {{diff,floorPx,wallPx,wallPick,walls:R.walls.length}}}})()""")
            ok(res['diff'] == 0 and res['wallPick'] == 0, f'{rid}: seinät eivät muuta lattiaa ({res["floorPx"]} lattiapikseliä, muuttuneita {res["diff"]}); seinäpikseleitä {res["wallPx"]}, joista lattiaruuduksi tunnistuvia {res["wallPick"]}')
        # vaiheen 2 hyväksytyt seinät: renderöinti tavulleen sama
        wl = json.load(open(ROOT / 'tests' / 'wall_lock.json'))
        cur = await pg.evaluate("""(ids=>{ISO.app.setWalls(true);const out={};for(const id of ids){ISO.app.loadRoom(id);const R=ISO.app.renderer;R.drawWorld();const b=R.buffer,d=b.getContext('2d').getImageData(0,0,b.width,b.height).data;
          let h=2166136261>>>0;for(let i=0;i<d.length;i++){h^=d[i];h=Math.imul(h,16777619)>>>0}out[id]=b.width+'x'+b.height+':'+h.toString(16)}return out})""", list(wl))
        for rid, v in wl.items(): ok(cur[rid] == v, f'hyväksytyt seinät {rid}: identtinen vaiheen 2 kanssa ({cur[rid]})')
        await pg.evaluate("ISO.app.setWalls(false)"); await pg.evaluate("ISO.app.loadRoom('5x5')")
        geo = await pg.evaluate("""(()=>{const R=ISO.app.renderer,b=R.buffer,d=b.getContext('2d').getImageData(0,0,b.width,b.height).data,W=b.width;
          const hex=(x,y)=>{const i=(y*W+x)*4;return d[i+3]?'#'+[d[i],d[i+1],d[i+2]].map(v=>v.toString(16).padStart(2,'0')).join(''):null};
          let dbl=0;for(let x=0;x<W;x++)for(let y=1;y<b.height;y++)if(y%16!==0&&hex(x,y)==='#4a546d'&&hex(x,y-1)==='#4a546d')dbl++;
          // reunapinnan paksuus: jokaisessa sarakkeessa lattian alla tasan 8 px reunapintaa (alin = sauma/alareuna)
          const side=new Set(['#5f6a7e','#566174','#3b4453']);let thick={};for(let x=0;x<W;x++){let n=0;for(let y=0;y<b.height;y++)if(side.has(hex(x,y)))n++;thick[n]=(thick[n]||0)+1}
          // saumat: tummat pystyviivat ruutujen rajoilla
          let seams=0;for(let x=0;x<W;x++){let run=0,best=0;for(let y=0;y<b.height;y++){if(hex(x,y)==='#3b4453'){run++;best=Math.max(best,run)}else run=0}if(best>=8)seams++}
          return {dbl,thick,seams,bw:W,bh:b.height}})()""")
        ok(geo['dbl'] == 0, f'5×5: ei kaksinkertaisia rajaviivoja: jokainen raja 1 px (rinnakkaisia viivapikseleitä {geo["dbl"]}, kulmapisteitä ei lasketa)')
        ok(set(geo['thick'].keys()) <= {'0', '8'}, f'5×5: reunapinta 8 px joka sarakkeessa {geo["thick"]}')
        ok(geo['seams'] == 10, f'5×5: reunapinnan sauma jokaisen reunaruudun rajalla ({geo["seams"]}, odotus 5 + 5)')
        ok(geo['bw'] == 10 * 32 and geo['bh'] == 10 * 16 + 8, f'5×5: lattian koko {geo["bw"]}×{geo["bh"]} (odotus 320×168 = 5 ruutua × 64/32 + 8 px reuna)')
        await pg.evaluate("ISO.app.setWalls(true)")
        counts = {'3x3': 9, '5x5': 25, '8x8': 64, '10x10': 100, '10x15': 150, '20x20': 400, 'L': 64, 'holes': 56, 'L2': 64, 'kulma': 40, 'uloke': 20, 'syvennys': 22, 'syvennys2': 22}
        for rid, n in counts.items():
            await pg.evaluate(f"ISO.app.loadRoom('{rid}')"); await pg.mouse.move(2, 790); await pg.wait_for_timeout(100)
            st = await pg.evaluate("(()=>{const R=ISO.app.renderer;return {n:R.room.count,s:R.scale,bw:R.buffer.width,bh:R.buffer.height,cw:R.canvas.width,ch:R.canvas.height,ox:R.ox,oy:R.oy}})()")
            ok(st['n'] == n, f'{rid}: {st["n"]} ruutua (odotus {n})')
            fits = st['bw'] * st['s'] <= st['cw'] and st['bh'] * st['s'] <= st['ch']
            if fits: ok(True, f'{rid}: mahtuu kokonaan (lattia, seinät ja päätypinnat) skaalalla ×{st["s"]}')
            else: ok(await reach_all(pg), f'{rid}: ei mahdu ×{st["s"]} – kameran siirrolla jokainen reuna saadaan näkyviin')
            ok(abs((st['cw'] - st['bw'] * st['s']) / 2 - st['ox']) <= 0.5 and abs((st['ch'] - st['bh'] * st['s']) / 2 - st['oy']) <= 0.5, f'{rid}: keskitetty')
            cols = set(await pg.evaluate(JS_COLORS)); ok(cols <= PALETTE, f'{rid}: ei pehmennystä, vain paletin värit {sorted(cols - PALETTE)}')
            await pg.screenshot(path=str(SH / f'huone_{rid}.png'))
            if False:
                holes = await pg.evaluate("""(()=>{const b=ISO.app.renderer.buffer,d=b.getContext('2d').getImageData(0,0,b.width,b.height).data;let n=0;
                  for(let x=0;x<b.width;x++){let st=0;for(let y=0;y<b.height;y++){const a=d[(y*b.width+x)*4+3]>0;if(st===0&&a)st=1;else if(st===1&&!a)st=2;else if(st===2&&a){n++;break}}}return n})()""")
                ok(holes == 0, f'{rid}: lattia ja reunapinta yhtenäisiä, ei mustia rakoja ({holes} saraketta)')
        # tunnistus kaikilla zoomaustasoilla
        for rid, s in (('8x8', 1), ('8x8', 2), ('5x5', 1), ('5x5', 2), ('5x5', 3), ('5x5', 4), ('8x8', 4), ('kulma', 2)):
            await pg.evaluate(f"ISO.app.loadRoom('{rid}')")
            await pg.evaluate(f"ISO.app.setScale({s})"); await pick_all(pg, 1, f'{rid} zoom ×{s}')
            cols = set(await pg.evaluate(JS_COLORS)); ok(cols <= PALETTE, f'{rid} zoom ×{s}: terävät pikselit, seinät mukana {sorted(cols - PALETTE)}')
            if rid == '5x5': await pg.screenshot(path=str(SH / f'seinat_5x5_zoom{s}.png'))
        for rid in ('L', 'holes', '10x15', 'L2', 'kulma'):
            await pg.evaluate(f"ISO.app.loadRoom('{rid}')"); await pick_all(pg, 1, f'{rid} sovitettu ×' + str(await pg.evaluate('ISO.app.renderer.scale')), sample=1 if rid != '10x15' else 3)
        # klikkaus valitsee, ulkopuoli ei
        await pg.evaluate("ISO.app.loadRoom('L')")
        async def click_tile(x, y):
            c = await pg.evaluate(f"(()=>{{const p=ISO.app.renderer.tileCenter({x},{y});return [p.x,p.y]}})()"); await pg.mouse.click(c[0], c[1])
        await click_tile(2, 6); ok(await pg.evaluate("(()=>{const t=ISO.app.renderer.selected;return t&&t.x===2&&t.y===6})()"), 'klikkaus valitsee ruudun 2,6')
        await click_tile(8, 1)   # L-muodon puuttuva kulma
        ok(await pg.evaluate("(()=>{const t=ISO.app.renderer.selected;return t&&t.x===2&&t.y===6})()"), 'L-muodon puuttuvaa kulmaa ei voi valita')
        await pg.mouse.click(5, 790); ok(await pg.evaluate("ISO.app.renderer.selected.x===2"), 'huoneen ulkopuolta ei voi valita')
        info = await pg.inner_text('#info'); ok('valittu x 2, y 6, z 0' in info, 'kehitystila näyttää koordinaatit: ' + info)
        # ---- vaihe 2.1: mustat raot, kamera ----
        for rid in [r['id'] for r in await pg.evaluate('ISO.ROOMS.filter(r=>!r.doors)')]:
            await pg.evaluate(f"ISO.app.loadRoom('{rid}')"); g = await gaps(pg); ok(g == 0, f'{rid}: ei mustia rakoja seinissä ({g} saraketta)')
        # ---- vaihe 3: oviaukot ----
        door_rooms = await pg.evaluate('ISO.ROOMS.filter(r=>r.doors).map(r=>r.id)')
        for rid in door_rooms:
            await pg.evaluate(f"ISO.app.loadRoom('{rid}')")
            errs_d = await pg.evaluate("ISO.app.renderer.entranceErrors"); ne = await pg.evaluate("ISO.app.renderer.entrances.length")
            ok(not errs_d and ne > 0, f'{rid}: {ne} oviaukkoa, validointivirheitä {len(errs_d)}')
            for z in (1, 2, 3, 4):
                await pg.evaluate(f"ISO.app.setScale({z})")
                res = await pg.evaluate("""(()=>{const R=ISO.app.renderer,g=R.canvas.getContext('2d'),out=[];
                  const hex=(x,y)=>{if(x<0||y<0||x>=R.canvas.width||y>=R.canvas.height)return null;const d=g.getImageData(Math.floor(x),Math.floor(y),1,1).data;return '#'+[d[0],d[1],d[2]].map(v=>v.toString(16).padStart(2,'0')).join('')};
                  for(const en of R.entrances){const e=R.walls.find(w=>w.id===en.wallId);
                    const at=(u,h)=>{const p=ISO.wallPoint(e,u,h,R.originX,R.originY);return hex(R.ox+p.x*R.scale,R.oy+p.y*R.scale)};
                    const jambU=e.side==='L'?0.9:0.1, holeU=e.side==='L'?0.35:0.65;
                    out.push({id:en.id,side:e.side,door:e.door,hole:at(holeU,50),sill:at(holeU,3),above:at(0.5,100),jamb:e.door[0]==='j'?at(jambU,40):'-'})}
                  return out})()""")
                for d in res:
                    if None in d.values(): continue                                  # kameran ulkopuolella tällä zoomilla
                    face = '#dfe2e8' if d['side'] == 'L' else '#c3c7cf'; jamb = '#c3c7cf' if d['side'] == 'L' else '#dfe2e8'
                    good = d['hole'] == '#000000' and d['sill'] == '#a3aec4' and d['above'] == face and d['jamb'] in (jamb, '-')
                    ok(good, f'{rid} zoom ×{z} ovi {d["id"]} ({d["side"]}): aukosta näkyy musta {d["hole"]}, kynnys {d["sill"]}, yläpuolella seinä {d["above"]}, sivupinta {d["jamb"]}')
                cols = set(await pg.evaluate(JS_COLORS)); ok(cols <= PALETTE, f'{rid} zoom ×{z}: vain paletin värejä {sorted(cols - PALETTE)}')
        for rid, zs in (('ovi_vasen', (1, 2, 3, 4)), ('ovi_oikea', (1, 4)), ('ovi_kulma', (2, 4)), ('ovi_kulma2', (2, 4)), ('ovi_paaty', (2,)), ('ovi_L', (1,)), ('ovi_ulkokulma', (2,))):
            await pg.evaluate(f"ISO.app.loadRoom('{rid}')")
            for z in zs: await pg.evaluate(f"ISO.app.setScale({z})"); await pick_all(pg, 1, f'{rid} zoom ×{z}: ruudut oviaukon kanssa')
        await pg.evaluate("ISO.app.loadRoom('ovi_20x20')"); await pg.evaluate("ISO.app.setScale(3)"); await pg.evaluate("ISO.app.pan(1e6,1e6)")
        await pick_all(pg, 1, 'ovi_20x20 zoom ×3 kamera siirretty vasempaan yläkulmaan', sample=3)
        # suurennokset oven pikseleistä
        for rid, wid in (('ovi_vasen', 'L0,2'), ('ovi_oikea', 'R2,0'), ('ovi_kulma', 'L0,0'), ('ovi_paaty', 'L0,4')):
            await pg.evaluate(f"ISO.app.loadRoom('{rid}')"); await pg.evaluate("ISO.app.setScale(4)"); await pg.mouse.move(2, 798)
            box = await pg.evaluate(f"""(()=>{{const R=ISO.app.renderer,e=R.walls.find(w=>w.id==='{wid}');const a=ISO.wallPoint(e,0,0,R.originX,R.originY),b=ISO.wallPoint(e,1,0,R.originX,R.originY);
              const x0=Math.min(a.x,b.x)-14,x1=Math.max(a.x,b.x)+14,y0=Math.min(a.y,b.y)-128,y1=Math.max(a.y,b.y)+10;return [R.ox+x0*R.scale,R.oy+y0*R.scale,R.ox+x1*R.scale,R.oy+y1*R.scale]}})()""")
            await pg.screenshot(path=str(SH / f'ovi_suurennos_{rid}.png'), clip={'x': max(0, box[0]), 'y': max(0, box[1]), 'width': min(1280, box[2]) - max(0, box[0]), 'height': min(800, box[3]) - max(0, box[1])})
        await pg.evaluate("ISO.app.loadRoom('20x20')")
        for z in (1, 2, 3, 4):
            await pg.evaluate(f"ISO.app.setScale({z})"); ok(await reach_all(pg), f'20×20 zoom ×{z}: kameran siirrolla huoneen kaikki reunat näkyviin')
            cols = set(await pg.evaluate(JS_COLORS)); ok(cols <= PALETTE, f'20×20 zoom ×{z}: terävät pikselit')
        await pg.evaluate("ISO.app.setScale(1)"); st = await pg.evaluate("[ISO.app.renderer.buffer.width,ISO.app.renderer.buffer.height]")
        ok(st == [1296, 768], f'20×20 kokonaismitat lattia + seinät + päätypinnat {st[0]}×{st[1]} px')
        # hiirellä vetäminen siirtää kameraa, ja ruudun tunnistus on oikein siirron jälkeen
        for z in (1, 3):
            await pg.evaluate(f"ISO.app.setScale({z})"); await pg.evaluate("ISO.app.renderer.camX=0;ISO.app.renderer.camY=0;ISO.app.draw()")
            await pg.mouse.move(640, 400); await pg.mouse.down(); await pg.mouse.move(700, 430, steps=5); await pg.mouse.move(760, 460, steps=5); await pg.mouse.up()
            cam = await pg.evaluate("[ISO.app.renderer.camX,ISO.app.renderer.camY]")
            ok(cam[0] > 0 or cam[1] > 0, f'20×20 zoom ×{z}: hiiren veto siirtää kameraa ({cam})')
            sel_before = await pg.evaluate("ISO.app.renderer.selected&&ISO.app.renderer.selected.x")
            await pick_all(pg, 1, f'20×20 zoom ×{z} kameran siirron jälkeen', sample=7)
            ok(await pg.evaluate("ISO.app.renderer.selected&&ISO.app.renderer.selected.x") == sel_before, f'20×20 zoom ×{z}: veto ei valitse ruutua')
            await pg.screenshot(path=str(SH / f'kamera_20x20_zoom{z}.png'))
        await pg.evaluate("ISO.app.loadRoom('20x20')")
        for name, d in (('vasen', (1e6, 0)), ('oikea', (-1e6, 0))):
            await pg.evaluate(f"ISO.app.pan({d[0]},{d[1]})"); await pg.mouse.move(2, 798); await pg.screenshot(path=str(SH / f'kamera_20x20_{name}.png')); await pg.evaluate("ISO.app.renderer.camX=0;ISO.app.draw()")
        # nuolinäppäimet siirtävät kameraa 48 px askelin rajattuna, ja ruudut tunnistetaan oikein siirron jälkeen
        await pg.evaluate("ISO.app.loadRoom('20x20')"); await pg.evaluate("ISO.app.setScale(3)")
        start = await pg.evaluate("[ISO.app.renderer.camX,ISO.app.renderer.camY]")
        await pg.keyboard.press('ArrowLeft'); a1 = await pg.evaluate("[ISO.app.renderer.camX,ISO.app.renderer.camY]")
        await pg.keyboard.press('ArrowUp'); a2 = await pg.evaluate("[ISO.app.renderer.camX,ISO.app.renderer.camY]")
        await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('ArrowRight'); a3 = await pg.evaluate("[ISO.app.renderer.camX,ISO.app.renderer.camY]")
        await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('ArrowDown'); a4 = await pg.evaluate("[ISO.app.renderer.camX,ISO.app.renderer.camY]")
        ok(a1 == [start[0] + 48, start[1]] and a2 == [a1[0], a1[1] + 48] and a3 == [a2[0] - 96, a2[1]] and a4 == [a3[0], a3[1] - 96], f'nuolinäppäimet siirtävät kameraa 48 px askelin ({start} → {a1} → {a2} → {a3} → {a4})')
        await pick_all(pg, 1, '20×20 zoom ×3 nuolinäppäinsiirron jälkeen', sample=5)
        for _ in range(80): await pg.keyboard.press('ArrowLeft')
        lim = await pg.evaluate("(()=>{const R=ISO.app.renderer;return R.ox})()"); ok(0 <= lim <= 8, f'nuolinäppäimillä kamera pysähtyy huoneen reunaan (vasen reuna x = {lim})')
        for _ in range(80): await pg.keyboard.press('ArrowRight')
        lim = await pg.evaluate("(()=>{const R=ISO.app.renderer;return R.canvas.width-(R.ox+R.buffer.width*R.scale)})()"); ok(0 <= lim <= 8, f'nuolinäppäimillä oikea reuna saadaan näkyviin (marginaali {lim})')
        await pick_all(pg, 1, '20×20 zoom ×3 kamera oikeassa reunassa', sample=5)
        await pg.evaluate("ISO.app.loadRoom('5x5')"); c0 = await pg.evaluate("[ISO.app.renderer.camX,ISO.app.renderer.camY]")
        await pg.keyboard.press('ArrowLeft'); ok(await pg.evaluate("[ISO.app.renderer.camX,ISO.app.renderer.camY]") == c0, 'nuolinäppäimet eivät siirrä huonetta, joka mahtuu näkymään')
        # ---- vaihe 3.1: zoomin rajat ×1–×4 kaikille ohjaustavoille ----
        await pg.evaluate("ISO.app.loadRoom('5x5')")
        await pg.evaluate("ISO.app.setScale(8)"); a8 = await pg.evaluate('ISO.app.renderer.scale')
        await pg.evaluate("ISO.app.setScale(0)"); a0 = await pg.evaluate('ISO.app.renderer.scale')
        await pg.evaluate("ISO.app.setScale(2.6)"); a26 = await pg.evaluate('ISO.app.renderer.scale')
        ok(a8 == 4 and a0 == 1 and a26 == 3, f'ohjelmallinen zoom rajattu ×1–×4 ja kokonaislukuun (8 → ×{a8}, 0 → ×{a0}, 2.6 → ×{a26})')
        await pg.mouse.move(640, 400)
        for _ in range(10): await pg.mouse.wheel(0, -100); await pg.wait_for_timeout(15)
        w_hi = await pg.evaluate('ISO.app.renderer.scale')
        for _ in range(10): await pg.mouse.wheel(0, 100); await pg.wait_for_timeout(15)
        w_lo = await pg.evaluate('ISO.app.renderer.scale')
        ok(w_hi == 4 and w_lo == 1, f'hiiren rulla: enintään ×{w_hi}, vähintään ×{w_lo}')
        for _ in range(10): await pg.keyboard.press('+')
        k_hi = await pg.evaluate('ISO.app.renderer.scale')
        for _ in range(10): await pg.keyboard.press('-')
        k_lo = await pg.evaluate('ISO.app.renderer.scale')
        ok(k_hi == 4 and k_lo == 1, f'näppäimistö + / −: enintään ×{k_hi}, vähintään ×{k_lo}')
        await pg.keyboard.press('0'); k0 = await pg.evaluate('ISO.app.renderer.scale'); ok(1 <= k0 <= 4, f'näppäin 0 (sovita): ×{k0}')
        await pg.evaluate("ISO.app.setWalls(false)"); await pg.evaluate("ISO.app.loadRoom('3x3')"); f3 = await pg.evaluate('ISO.app.renderer.scale')
        ok(f3 == 4, f'automaattinen sovitus rajattu: 3×3 ilman seiniä mahtuisi ×7, sovitus ×{f3}'); await pg.evaluate("ISO.app.setWalls(true)"); await pg.evaluate("ISO.app.loadRoom('3x3')")
        cols = set(await pg.evaluate(JS_COLORS)); ok(cols <= PALETTE, '3×3 ×4: terävät pikselit')
        # ---- vaihe 3.1: saapumisruutu kehittäjätilassa ----
        for rid in ('ovi_vasen', 'ovi_oikea', 'ovi_paaty', 'ovi_kulma', 'ovi_kulma2', 'ovi_L'):
            await pg.evaluate(f"ISO.app.loadRoom('{rid}')"); await pg.mouse.move(2, 798)
            cols = set(await pg.evaluate(JS_COLORS)); ok(cols <= PALETTE, f'{rid}: normaalinäkymässä ei kehittäjämerkintöjä')
            await pg.evaluate("ISO.app.setDev(true)")
            dv = await pg.evaluate("""(()=>{const R=ISO.app.renderer,g=R.canvas.getContext('2d'),out=[];
              for(const en of R.entrances){const c=R.tileCenter(en.arrival.x,en.arrival.y),d=g.getImageData(Math.floor(c.x+6*R.scale),Math.floor(c.y-3*R.scale),1,1).data;
                out.push({id:en.id,px:[d[0],d[1],d[2]],arr:en.arrival,f:en.facing})}return out})()""")
            cols_dev = set(await pg.evaluate(JS_COLORS))
            ok(all(d['px'][0] > d['px'][2] for d in dv) and len(cols_dev - PALETTE) > 0, f'{rid}: kehittäjätilassa saapumisruutu korostettu ({[(d["id"], d["arr"], d["f"]) for d in dv]})')
            if rid in ('ovi_vasen', 'ovi_oikea', 'ovi_L'): await pg.screenshot(path=str(SH / f'kehitys_{rid}.png'))
            await pg.evaluate("ISO.app.setDev(false)")
        # ---- vaihe 4.0: pohjahahmo ----
        await pg.evaluate("ISO.app.loadRoom('5x5')"); await pg.evaluate("ISO.app.setActors([])")
        base_fnv = await pg.evaluate("""(()=>{const R=ISO.app.renderer;R.drawWorld();const b=R.buffer,d=b.getContext('2d').getImageData(0,0,b.width,b.height).data;let h=2166136261>>>0;for(let i=0;i<d.length;i++){h^=d[i];h=Math.imul(h,16777619)>>>0}return b.width+'x'+b.height+':'+h.toString(16)})()""")
        ok(base_fnv == json.load(open(ROOT / 'tests' / 'wall_lock.json'))['5x5'], f'ilman hahmoja huone renderöityy kuten hyväksytty ({base_fnv})')
        for H in (64, 68, 72, 80):
            for d in range(8):
                r = await pg.evaluate(f"""(()=>{{ISO.app.setActors([{{x:2,y:2,H:{H},dir:{d}}}]);const R=ISO.app.renderer;R.drawWorld();const b=R.buffer,W=b.width,dd=b.getContext('2d').getImageData(0,0,W,b.height).data;
                  const c=ISO.tileAnchor(2,2,0,R.originX,R.originY),pal=new Set({json.dumps(sorted(AVPAL))});let top=1e9,bot=-1,xs=[];
                  for(let y=0;y<b.height;y++)for(let x=0;x<W;x++){{const i=(y*W+x)*4;const k='#'+[dd[i],dd[i+1],dd[i+2]].map(v=>v.toString(16).padStart(2,'0')).join('');if(dd[i+3]&&pal.has(k)){{top=Math.min(top,y);bot=Math.max(bot,y)}}}}
                  for(let x=0;x<W;x++){{const i=(bot*W+x)*4;const k='#'+[dd[i],dd[i+1],dd[i+2]].map(v=>v.toString(16).padStart(2,'0')).join('');if(pal.has(k))xs.push(x)}}
                  return {{cx:c.x,cy:c.y,top,bot,l:Math.min(...xs),r:Math.max(...xs),int:Number.isInteger(c.x)&&Number.isInteger(c.y)}}}})()""")
                mid = (r['l'] + r['r'] + 1) / 2
                ok(r['int'] and r['bot'] == r['cy'] - 1 and r['bot'] - r['top'] + 1 == H and abs(mid - r['cx']) <= 2,
                   f'{H} px suunta {d}: piirretty kokonaisluvuin, jalat ruudun 2,2 keskipisteessä (alin rivi {r["bot"]} / keskipiste {r["cy"]}, keskikohta {mid} / {r["cx"]}), korkeus {r["bot"] - r["top"] + 1}')
        # renderöintijärjestys: hahmo seinän edessä, takimmainen hahmo jää etummaisen taakse; korostus hahmon alla
        ro = await pg.evaluate("""(()=>{const R=ISO.app.renderer;ISO.app.setActors([{x:0,y:0,H:80,dir:3}]);R.drawWorld();const g=R.buffer.getContext('2d'),c=ISO.tileAnchor(0,0,0,R.originX,R.originY);
            const hx=(x,y)=>{const d=g.getImageData(x,y,1,1).data;return '#'+[d[0],d[1],d[2]].map(v=>v.toString(16).padStart(2,'0')).join('')};
            const head=hx(c.x,c.y-60);
            ISO.app.setActors([{x:2,y:2,H:80,dir:3},{x:2,y:3,H:64,dir:3}]);R.drawWorld();const c2=ISO.tileAnchor(2,3,0,R.originX,R.originY),front=hx(c2.x-1,c2.y-30);
            ISO.app.setActors([{x:2,y:3,H:64,dir:3},{x:2,y:2,H:80,dir:3}]);R.drawWorld();const front2=hx(c2.x-1,c2.y-30);
            R.hover=R.room.get(3,3);ISO.app.setActors([{x:3,y:3,H:72,dir:3}]);R.hover=R.room.get(3,3);R.dirty=true;R.drawWorld();const c3=ISO.tileAnchor(3,3,0,R.originX,R.originY),hov=hx(c3.x+20,c3.y),feet=hx(c3.x-2,c3.y-1);R.hover=null;
            return {head,front,front2,hov,feet}})()""")
        ok(ro['head'] in AVPAL, f'sisäkulman hahmo piirtyy seinän eteen ({ro["head"]})')
        ok(ro['front'] == ro['front2'] and ro['front'] in AVPAL, f'etummainen hahmo (2,3) piirtyy takimmaisen (2,2) eteen listan järjestyksestä riippumatta ({ro["front"]})')
        ok(ro['hov'] == '#77b3d5' and ro['feet'] in AVPAL, f'ruudun korostus näkyy hahmon alla ja jalat sen päällä ({ro["hov"]}, {ro["feet"]})')
        # ruudun tunnistus hahmojen alla: hahmon jalkojen kohdalla tunnistetaan hahmon ruutu, zoomit ×1–×4
        acts = [{'x': x, 'y': y, 'H': H, 'dir': 3} for (x, y), H in zip([(1, 1), (3, 1), (1, 3), (3, 3)], (64, 68, 72, 80))]
        await pg.evaluate(f"ISO.app.setActors({json.dumps(acts)})")
        for z in (1, 2, 3, 4):
            await pg.evaluate(f"ISO.app.setScale({z})"); bad = []
            for a in acts:
                c = await pg.evaluate(f"(()=>{{const R=ISO.app.renderer,p=R.tileCenter({a['x']},{a['y']});return [p.x,p.y-R.scale*2]}})()")
                await pg.mouse.move(*c); h = await pg.evaluate("(()=>{const t=ISO.app.renderer.hover;return t&&[t.x,t.y]})()")
                if h != [a['x'], a['y']]: bad.append((a, h))
            ok(not bad, f'zoom ×{z}: hahmon jalkojen kohdalla tunnistetaan hahmon ruutu ({bad})')
            await pick_all(pg, 1, f'5×5 neljällä hahmolla zoom ×{z}: lattian tunnistus ennallaan')
            await pg.mouse.move(2, 798); cols = set(await pg.evaluate(JS_COLORS)); ok(cols <= PALETTE | AVPAL, f'hahmot zoom ×{z}: terävät pikselit, ei pehmennystä {sorted(cols - PALETTE - AVPAL)}')
        await pg.evaluate("ISO.app.setActors([])")
        # ---- skinit (kokonaiset hahmot): neulepaita ----
        skins = await pg.evaluate("Object.keys(ISO.SKINS)")
        ok(skins == ['neulepaita'], f'skinit rekisterissä (testihahmo poistettu): {skins}')
        for sk in skins: await pg.evaluate(f"ISO.preloadSkin('{sk}')")
        await pg.wait_for_timeout(300)
        skinpal = set(await pg.evaluate("""(()=>{const s=new Set();for(const [id,sk] of Object.entries(ISO.SKINS))for(const st of sk.states)for(let d=0;d<8;d++)for(let k=0;k<ISO.skinFrames(id,st);k++){const f=ISO.skinFrame(id,st,d,k),c=document.createElement('canvas');c.width=f.w;c.height=f.h;const g=c.getContext('2d');g.drawImage(f.img,0,0);const dd=g.getImageData(0,0,f.w,f.h).data;
          for(let i=0;i<dd.length;i+=4)if(dd[i+3])s.add('#'+[dd[i],dd[i+1],dd[i+2]].map(v=>v.toString(16).padStart(2,'0')).join(''))}return [...s]})()"""))
        ok(len(skinpal) > 10, f'skinien kuvat ladattu ({len(skinpal)} väriä)'); SKINPAL.update(skinpal)
        await pg.evaluate("ISO.app.loadRoom('5x5')")
        for sk in skins:
          meta = await pg.evaluate(f"(()=>{{const s=ISO.SKINS['{sk}'];return [s.states,s.anchor.x,s.anchor.y,s.frames,s.offset||{{}}]}})()")
          for st in ('idle', 'walk'):
            n = meta[3].get(st, 1)
            for d in range(8):
              off = meta[4].get(st, {}).get(str(d), [0, 0])
              for k in range(n):
                r = await pg.evaluate(f"""(()=>{{ISO.app.setActors([{{x:2,y:2,skin:'{sk}',state:'{st}',dir:{d},frame:{k}}}]);const R=ISO.app.renderer;R.drawWorld();const f=ISO.skinFrame('{sk}','{st}',{d},{k}),c=ISO.tileAnchor(2,2,0,R.originX,R.originY);
                  const cv=document.createElement('canvas');cv.width=f.w;cv.height=f.h;const g=cv.getContext('2d');g.drawImage(f.img,0,0);const s=g.getImageData(0,0,f.w,f.h).data,b=R.buffer.getContext('2d').getImageData(c.x-f.ax,c.y-f.ay,f.w,f.h).data;
                  let diff=0;for(let i=0;i<s.length;i+=4)if(s[i+3]&&(s[i]!==b[i]||s[i+1]!==b[i+1]||s[i+2]!==b[i+2]))diff++;
                  return {{diff,int:Number.isInteger(c.x-f.ax)&&Number.isInteger(c.y-f.ay),ax:f.ax,ay:f.ay,src:f.img.src.split('/').pop()}}}})()""")
                want = f'{st}_{d}.png' if n == 1 else f'{st}_{d}_{k}.png'
                ea, eb = meta[1] + off[0], meta[2] + off[1]
                ok(r['diff'] == 0 and r['int'] and (r['ax'], r['ay']) == (ea, eb) and r['src'] == want,
                   f'{sk} {st} suunta {d} kuva {k}: {r["src"]} piirretty pikselilleen sellaisenaan kokonaislukukohtaan, kiinnityspiste ({ea}, {eb}) ruudun 2,2 keskellä ({r["diff"]} eroa)')
        # kävely selaimessa: hahmo kävelee reittiä pitkin, animaatio vaihtuu, perillä seisoo
        await pg.evaluate("ISO.app.loadRoom('5x5')")
        wk = await pg.evaluate("""new Promise(res=>{const a={x:0,y:2,skin:'neulepaita',state:'idle',dir:3};ISO.app.setActors([a]);const seen=new Set();let n=0;
          ISO.app.onWalkUpdate=()=>{if(a.step){seen.add(a.frame%6);n++;}if(!a.step&&!(a.path&&a.path.length)){ISO.app.onWalkUpdate=null;res({x:a.x,y:a.y,state:a.state,dir:a.dir,frames:seen.size,n})}};
          ISO.app.walk(a,{x:4,y:2});})""")
        ok(wk['x'] == 4 and wk['y'] == 2 and wk['state'] == 'idle' and wk['dir'] == 2, f'kävely selaimessa: 0,2 -> 4,2 perillä, seisoo, katsoo suuntaan 2 ({wk})')
        ok(wk['frames'] >= 5 and wk['n'] > 20, f'kävely selaimessa: animaatio käy läpi kuvat ({wk["frames"]}/6), liike piirtyy {wk["n"]} kuvana')
        mid = await pg.evaluate("""(()=>{const R=ISO.app.renderer,a={x:1,y:1,skin:'neulepaita',state:'walk',dir:3,frame:2,step:{x:2,y:2},fx:1.5,fy:1.5};ISO.app.setActors([a]);R.drawWorld();
          const f=ISO.skinFrame('neulepaita','walk',3,2),c0=ISO.tileAnchor(1.5,1.5,0,R.originX,R.originY),c={x:Math.round(c0.x),y:Math.round(c0.y)};
          const cv=document.createElement('canvas');cv.width=f.w;cv.height=f.h;const g=cv.getContext('2d');g.drawImage(f.img,0,0);const s=g.getImageData(0,0,f.w,f.h).data,b=R.buffer.getContext('2d').getImageData(c.x-f.ax,c.y-f.ay,f.w,f.h).data;
          let diff=0;for(let i=0;i<s.length;i+=4)if(s[i+3]&&(s[i]!==b[i]||s[i+1]!==b[i+1]||s[i+2]!==b[i+2]))diff++;return diff})()""")
        ok(mid == 0, f'kesken askeleen (1,5; 1,5) kävelykuva piirtyy pikselilleen sellaisenaan ({mid} eroa)')
        await pg.evaluate("ISO.app.setActors([])")
        ro = await pg.evaluate("""(()=>{const R=ISO.app.renderer;ISO.app.setActors([{x:0,y:0,skin:'neulepaita',dir:3}]);R.drawWorld();const g=R.buffer.getContext('2d'),c=ISO.tileAnchor(0,0,0,R.originX,R.originY);
          const d=g.getImageData(c.x,c.y-50,1,1).data;return '#'+[d[0],d[1],d[2]].map(v=>v.toString(16).padStart(2,'0')).join('')})()""")
        ok(ro in skinpal, f'hahmo sisäkulmassa piirtyy seinän eteen ({ro})')
        acts = [{'x': x, 'y': y, 'skin': sk, 'dir': 3} for (x, y), sk in zip(((1, 1), (3, 1), (1, 3), (3, 3), (2, 2)), ('neulepaita',) * 5)]
        await pg.evaluate(f"ISO.app.setActors({json.dumps(acts)})")
        for z in (1, 2, 3, 4):
            await pg.evaluate(f"ISO.app.setScale({z})"); bad = []
            for a in acts:
                c = await pg.evaluate(f"(()=>{{const R=ISO.app.renderer,p=R.tileCenter({a['x']},{a['y']});return [p.x,p.y-R.scale*2]}})()")
                await pg.mouse.move(*c); h = await pg.evaluate("(()=>{const t=ISO.app.renderer.hover;return t&&[t.x,t.y]})()")
                if h != [a['x'], a['y']]: bad.append((a['x'], a['y'], h))
            ok(not bad, f'hahmot zoom ×{z}: jalkojen kohdalla tunnistetaan hahmon ruutu ({bad})')
            await pick_all(pg, 1, f'5×5 hahmoilla zoom ×{z}: lattian tunnistus ennallaan')
            await pg.mouse.move(2, 798); cols = set(await pg.evaluate(JS_COLORS)); extra = cols - PALETTE - skinpal
            ok(not extra, f'hahmot zoom ×{z}: terävät pikselit, vain huoneen ja hahmon värit {sorted(extra)[:5]}')
        await pg.evaluate("ISO.app.setActors([])")
        # korostuksen kuvakaappaus
        await pg.evaluate("ISO.app.loadRoom('5x5')"); await pg.evaluate("ISO.app.setScale(3)")
        await click_tile(1, 3)
        c = await pg.evaluate("(()=>{const p=ISO.app.renderer.tileCenter(2,2);return [p.x,p.y]})()"); await pg.mouse.move(c[0], c[1]); await pg.wait_for_timeout(100)
        await pg.screenshot(path=str(SH / 'korostus_5x5_zoom3.png'))
        # korostuksen koko = ruudun koko (vain yksi ruutu muuttuu)
        hov = await pg.evaluate("""(()=>{const c=document.getElementById('game'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;
          for(let i=0;i<d.length;i+=4)if(d[i]===0x77&&d[i+1]===0xb3&&d[i+2]===0xd5)n++;return n/ (ISO.app.renderer.scale**2)})()""")
        ok(hov == 1024 - 62, f'korostus = yhden ruudun pinta ilman sen rajaviivoja ({hov} px, odotus 962)')
        line_ok = await pg.evaluate("""(()=>{const R=ISO.app.renderer,c=R.tileCenter(2,2),d=document.getElementById('game').getContext('2d'),s=R.scale;
          const hexAt=(x,y)=>{const p=d.getImageData(Math.floor(x),Math.floor(y),1,1).data;return '#'+[p[0],p[1],p[2]].map(v=>v.toString(16).padStart(2,'0')).join('')};
          return [hexAt(c.x,c.y-15.5*s),hexAt(c.x,c.y+15.5*s+s)]})()""")
        ok(line_ok == ['#4a546d', '#4a546d'], f'korostetun ruudun ylä- ja alarajaviivat säilyvät ({line_ok})')
        await pg.evaluate("ISO.app.loadRoom('20x20')"); await pg.evaluate("ISO.app.setScale(2)"); await pg.screenshot(path=str(SH / 'zoom2_20x20.png'))
        pg2 = await ctx.new_page(); await pg2.goto(f'http://127.0.0.1:{PORT}/index.html?room=ovi_vasen'); await pg2.wait_for_timeout(300)
        nd = await pg2.evaluate("[ISO.app.renderer.dev, document.getElementById('info').textContent]"); cols = set(await pg2.evaluate(JS_COLORS))
        ok(nd[0] is False and nd[1] == '' and cols <= PALETTE, f'normaali pelinäkymä (ilman ?dev=1): ei saapumisruudun merkintää eikä tekstiä')
        await pg2.screenshot(path=str(SH / 'normaali_ovi_vasen.png')); await pg2.close()
        ok(not errs, 'ei JavaScript-virheitä: ' + str(errs))
        await ctx.close()
        # ---------- puhelin (kosketus, DPR 3) ----------
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=3, has_touch=True, is_mobile=True); pg = await ctx.new_page()
        await pg.goto(f'http://127.0.0.1:{PORT}/index.html'); await pg.wait_for_timeout(300)
        await pick_all(pg, 3, 'puhelin 5×5 kosketus', use_touch=True)
        await pg.evaluate("ISO.app.loadRoom('L')"); await pick_all(pg, 3, 'puhelin L kosketus', use_touch=True, sample=2)
        for z in (1, 2, 3, 4):
            await pg.evaluate("ISO.app.loadRoom('5x5')"); await pg.evaluate(f"ISO.app.setScale({z})"); await pick_all(pg, 3, f'puhelin 5×5 zoom ×{z} kosketus', use_touch=True, sample=3)
            if z == 4: ok(await reach_all(pg), 'puhelin 5×5 zoom ×4: kameran siirrolla kaikki näkyviin')
        await pg.evaluate("ISO.app.loadRoom('20x20')"); ok(await reach_all(pg), 'puhelin 20×20: kameran siirrolla kaikki reunat näkyviin')
        cdp = await ctx.new_cdp_session(pg)
        async def swipe(x0, y0, x1, y1):
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x0, 'y': y0}]})
            for i in range(1, 11): await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x0 + (x1 - x0) * i / 10, 'y': y0 + (y1 - y0) * i / 10}]})
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        await swipe(300, 400, 100, 400); cam = await pg.evaluate("ISO.app.renderer.camX")
        ok(cam < 0, f'puhelin 20×20: sormella vetäminen siirtää kameraa ({cam})')
        await pick_all(pg, 3, 'puhelin 20×20 kosketus kameran siirron jälkeen', use_touch=True, sample=13)
        await pg.screenshot(path=str(SH / 'puhelin_20x20_kamera.png'))
        # kahden sormen nipistys: sormet erilleen = zoom suurenee, yhteen = pienenee; kokonaislukuskaala; tunnistus oikein sen jälkeen
        async def pinch(cx, cy, d0, d1):
            pts = lambda d: [{'x': cx - d / 2, 'y': cy, 'id': 1}, {'x': cx + d / 2, 'y': cy, 'id': 2}]
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': pts(d0)})
            for i in range(1, 13): await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': pts(d0 + (d1 - d0) * i / 12)})
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        await pg.evaluate("ISO.app.loadRoom('5x5')"); s0 = await pg.evaluate('ISO.app.renderer.scale'); sel0 = await pg.evaluate("ISO.app.renderer.selected")
        await pinch(195, 420, 80, 240); s1 = await pg.evaluate('ISO.app.renderer.scale')
        ok(s1 > s0 and s1 == int(s1) and s1 <= 4, f'nipistys erilleen suurentaa zoomia ×{s0} → ×{s1} (kokonaisluku, enintään ×4)')
        ok(await pg.evaluate("ISO.app.renderer.selected") == sel0, 'nipistys ei valitse ruutua')
        await pick_all(pg, 3, f'puhelin 5×5 nipistyszoomin (×{s1}) jälkeen', use_touch=True, sample=2)
        cols = set(await pg.evaluate(JS_COLORS)); ok(cols <= PALETTE, 'nipistyszoomin jälkeen terävät pikselit')
        await pinch(195, 420, 240, 80); s2 = await pg.evaluate('ISO.app.renderer.scale')
        ok(s2 < s1, f'nipistys yhteen pienentää zoomia ×{s1} → ×{s2}')
        await pick_all(pg, 3, f'puhelin 5×5 toisen nipistyksen (×{s2}) jälkeen', use_touch=True, sample=2)
        await pg.evaluate("ISO.app.loadRoom('20x20')"); await pinch(195, 420, 60, 300); s3 = await pg.evaluate('ISO.app.renderer.scale')
        await swipe(100, 400, 300, 450); cam = await pg.evaluate("[ISO.app.renderer.camX,ISO.app.renderer.camY]")
        ok(1 < s3 <= 4 and (cam[0] != 0 or cam[1] != 0), f'puhelin 20×20: nipistys ×{s3} (≤ ×4) ja sen jälkeen siirto {cam}')
        await pick_all(pg, 3, f'puhelin 20×20 nipistyksen ja siirron jälkeen', use_touch=True, sample=9)
        ok(await reach_all(pg), f'puhelin 20×20 ×{s3}: kaikki reunat saatavissa näkyviin')
        await pg.evaluate("ISO.app.loadRoom('5x5')"); await pg.screenshot(path=str(SH / 'puhelin_5x5.png'))
        for rid in ('ovi_vasen', 'ovi_oikea', 'ovi_kulma', 'ovi_kulma2'):
            for z in (1, 2, 3, 4):
                await pg.evaluate(f"ISO.app.loadRoom('{rid}')"); await pg.evaluate(f"ISO.app.setScale({z})")
                await pick_all(pg, 3, f'puhelin {rid} zoom ×{z}: ruudut oviaukon kanssa (kosketus)', use_touch=True, sample=3)
                cols = set(await pg.evaluate(JS_COLORS)); ok(cols <= PALETTE, f'puhelin {rid} zoom ×{z}: terävät pikselit')
        await pg.evaluate("ISO.app.loadRoom('ovi_kulma')"); await pg.screenshot(path=str(SH / 'puhelin_ovi_kulma.png'))
        acts = [{'x': x, 'y': y, 'H': H, 'dir': 3} for (x, y), H in zip([(1, 3), (2, 2), (3, 1), (4, 0)], (64, 68, 72, 80))]
        await pg.evaluate("ISO.app.loadRoom('5x5')"); await pg.evaluate(f"ISO.app.setActors({json.dumps(acts)})")
        for z in (1, 2, 3, 4):
            await pg.evaluate(f"ISO.app.setScale({z})"); await pick_all(pg, 3, f'puhelin 5×5 hahmoilla zoom ×{z} (kosketus)', use_touch=True, sample=2)
            cols = set(await pg.evaluate(JS_COLORS)); ok(cols <= PALETTE | AVPAL, f'puhelin hahmot zoom ×{z}: terävät pikselit')
        await pg.evaluate("ISO.app.setScale(1)"); await pg.screenshot(path=str(SH / 'puhelin_hahmot.png')); await pg.evaluate("ISO.app.setActors([])")
        await pg.evaluate("ISO.app.loadRoom('8x8')")
        c = await pg.evaluate("(()=>{const p=ISO.app.renderer.tileCenter(3,4);return [p.x/3,p.y/3]})()"); await pg.touchscreen.tap(*c)
        await pg.screenshot(path=str(SH / 'puhelin_8x8_kosketus.png'))
        cols = set(await pg.evaluate(JS_COLORS)); ok(cols <= PALETTE, 'puhelin: terävät pikselit')
        await ctx.close(); await b.close()
asyncio.run(main()); srv.terminate()
print(f"selaintestit: {R['pass']} ok, {len(R['fail'])} virhettä"); json.dump(R, open(ROOT / 'shots' / 'browser_results.json', 'w'), ensure_ascii=False, indent=1)
