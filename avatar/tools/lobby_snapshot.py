#!/usr/bin/env python3
"""Copy the lobby layout the game uses (index.html) into pixellab/lobby_snapshot.json for the standalone lobby test view.
Run again after the lobby changes. Reads only; the game is not touched."""
import json, os, re
HERE = os.path.dirname(os.path.abspath(__file__))
IDX = os.path.normpath(os.path.join(HERE, '..', '..', 'index.html'))
OUT = os.path.normpath(os.path.join(HERE, '..', 'pixellab', 'lobby_snapshot.json'))
s = open(IDX, encoding='utf-8').read()
def js(name, pat):
    m = re.search(pat, s, re.S)
    if not m:
        raise SystemExit('not found: ' + name)
    return m.group(1)
def obj(src):                                   # tolerant JS-object -> JSON
    src = re.sub(r'([{,])\s*([A-Za-z_][A-Za-z0-9_]*)\s*:', r'\1"\2":', src)
    src = src.replace("'", '"')
    return json.loads(src)
snap = {
    'source': 'index.html', 'HALLMAP': json.loads(js('HALLMAP', r'const HALLMAP=(\{"T".*?\]\});')),
    'HALL_W': int(js('HALL_W', r'HALL_W=(\d+)')), 'HALL_H': int(js('HALL_H', r'HALL_H=(\d+)')),
    'LPK_XY': json.loads(js('LPK_XY', r'LPK_XY=(\[[^\]]*\])')), 'LPK_S': float(js('LPK_S', r'LPK_S=([\d.]+)')),
    'LPK_EMB': json.loads(js('LPK_EMB', r'LPK_EMB=(\[[^\]]*\])')),
    'LPK_SRC': dict(re.findall(r"LPK\.(ter|bld|fg|emb)\.src='([^']+)'", s)),
    'FG': json.loads(js('FG', r'for\(const q of (\[\{"sx".*?\}\])\)')),
    'PROPS': json.loads(js('PROPS', r'const PROPS=(\[.*?\]),LGLOW')),
    'DOORS': json.loads('{' + re.sub(r"'(\w+)':", r'"\1":', js('DOORS', r"const DOORS=\{(.*?\})\}")) + '}'),
    'DOOR_ANIM': js('door', r"'(door_anim\.png[^']*)'"),
    'COCOA': obj(js('COCOA', r'const COCOA=(\{x:\d+,y:\d+,h:\d+)') + '}'), 'COCOA_SRC': js('cs', r"COCOA\.img\.src='([^']+)'"),
    'VEND': obj(js('VEND', r'VEND=(\{x:\d+,y:\d+,w:\d+,h:\d+)') + '}'), 'VEND_SRC': js('vs', r"VEND\.img\.src='([^']+)'"),
    'HOOP': obj(js('HOOP', r'const HOOP=(\{x:\d+,y:\d+)') + '}'), 'HOOP_SRC': js('hs', r"H5\.img\.src='([^']+)'"),
    'H5P': json.loads(js('H5P', r'const H5=\{img:new Image\(\),P:(\{.*?\})[,}]')),
    'SNOWMAN': obj(js('SNOWMAN', r'const SNOWMAN=(\{x:\d+,y:\d+)') + '}'), 'SNOWMAN_SRC': js('ss', r"SNOWMAN\.img\.src='([^']+)'"),
    'BEACON': obj(js('BEACON', r'const BEACON=(\{x:\d+,y:\d+,h:\d+)') + '}'), 'BEACON_SRC': js('bs', r"BEACON\.img\.src='([^']+)'"),
    'DOOR': json.loads(js('DOOR', r'const DOOR=(\[[^\]]*\])')), 'STAIR_TOP': int(js('ST', r'STAIR_TOP=(\d+)')),
    'SPAWN_Y': int(js('SY', r'function lobbySpawn\(\)\{return\[Math\.round\([^)]*\)\),(\d+)\]')),
    'BENCH': next(o for o in json.loads(js('OBJLIB', r'const OBJLIB=(\[.*?\]);')) if o['id'] == 'bench'),
    # OBJLIB's bench rect does not match room_objects.webp?v=2 (it points at rocks); the bench's real place in the sheet:
    'BENCH_RECT': [806, 453, 116, 96],
    'OBJIMG': js('oi', r"OBJIMG\.src='([^']+)'"),
    'LOBBY_SCALE': float(js('LS', r'LOBBY_SCALE=([\d.]+)')), 'HWS': float(js('HWS', r'HWS=([\d.]+)')),
}
json.dump(snap, open(OUT, 'w'), separators=(',', ':'))
print('wrote', OUT, {k: (len(v) if isinstance(v, (list, dict)) else v) for k, v in snap.items() if k not in ('HALLMAP',)})
