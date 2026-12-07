# Snowstorm Avatar Engine

A layered pixel-art avatar system in the style of Habbo's avatar rendering, using only Snowstorm's own drawings.
**Isolated:** the game does not use it yet. It loads only when an admin or moderator opens **Settings → Avatar Studio**.

## Files

```
avatar/
  engine.js        SAE – palettes, recolouring, the code-drawn test mannequin's skeleton, hero compatibility, measure()
  runtime.js       SAV – renders base figure + clothing + effects from the built assets, quality check (qa())
  studio.js        Avatar Studio (developer tool)
  base/game/<anim>/<dir>/<anim>_<dir>_<nn>.png     game size, 64×110 (lying frames 96×110)
  base/master/<anim>/<dir>/<anim>_<dir>_<nn>.png   the user's original pixels, 1024×1720, not scaled
  effects/<anim>/{game,master}/<dir>/<anim>_<dir>_<nn>_<type>.png   snowball, trail, impact, steam, sparkle
  clothing/<folder>/<item>/{game,master}/<anim>/<dir>/<anim>_<dir>_<nn>.png  (+ _hide.png body masks)
  atlas/base.png, atlas/clothing.png               runtime atlases (game size, one request each)
  metadata/base.json        animations: frames, frameMs, loop, canvas, ground, events, releaseFrame, per-frame anchors
  metadata/clothing.json    items: slot, name, per animation and direction, hide masks
  metadata/audit.json       Phase 1 audit of the 29 drawings
  metadata/build_report.json
  tools/                    build scripts (Python): build3.py, cloth_build.py, fit.py, pieces.py, audit.py
```

Directions: `n ne e se s sw w nw`. File names: `<anim>_<dir>_<nn>.png`, e.g. `snow_throw_e_01.png`.

## Technical standard (game size)

| | |
|---|---|
| Canvas | 64 × 110 px (fall, knocked_out, getup, hit: 96 × 110) |
| Ground anchor | (32, 104) – the feet's last row is y 103 (wide canvas: (48, 104)) |
| Standing height | 81 px in all 8 directions |
| Pixels | RGBA, alpha only 0 or 255, no anti-aliasing, 1 px outline, nearest-neighbour |
| Skin | stored on the key ramp `#ffe0c4 #f2c29b #d9997a #a8674f`, swapped exactly to 7 skin tones |

Master frames keep the drawings exactly as sent (only the background cleaned and the image moved onto the common canvas).
The game frames are made from them by `tools/build3.py`.

## Render order

`base → legs → shoes → torso → gloves → hair → hat → effects`. Garments carry body masks (`_hide.png`) that remove
the body parts they cover, so no arm or leg shows through. Effects are separate layers and can be hidden.

## Clothing rule

A garment is drawn only on a pose it has a drawing for. A standing-pose garment is never pasted on another pose: the
Studio shows "clothing variant missing" instead.

## Animations and what exists

See the Studio's quality check and `metadata/base.json`. Missing art is listed in the delivery report.
