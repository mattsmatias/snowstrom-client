# Snowstorm Avatar Engine

A layered pixel-art avatar system in the style of Habbo's avatar rendering, using only Snowstorm's own drawings.
**Isolated:** the game does not use it yet. It loads only when an admin or moderator opens **Settings → Avatar Studio**.

## Files

```
avatar/
  engine.js        SAE – palettes, recolouring, the code-drawn test mannequin's skeleton, hero compatibility, measure()
  runtime.js       SAV – renders base figure + clothing + effects from the built assets, quality check (qa())
  studio.js        Avatar Studio (developer tool)
  importer.js      Avatar Studio: Sprite Import + missing-sprite table
  base/game/<anim>/<dir>/<anim>_<dir>_<nn>.png     game size, 64×110 (lying frames 96×110)
  base/master/<anim>/<dir>/<anim>_<dir>_<nn>.png   the user's original pixels, 1024×1720, not scaled
  effects/<anim>/{game,master}/<dir>/<anim>_<dir>_<nn>_<type>.png   snowball, trail, impact, steam, sparkle
  clothing/<folder>/<item>/{game,master}/<anim>/<dir>/<anim>_<dir>_<nn>.png  (+ _hide.png body masks)
  atlas/base.png, atlas/clothing.png               runtime atlases (game size, one request each)
  metadata/base.json        animations: frames, frameMs, loop, canvas, ground, events, releaseFrame, per-frame anchors
  metadata/clothing.json    items: slot, name, per animation and direction, hide masks
  metadata/audit.json       Phase 1 audit of the 29 drawings
  metadata/build_report.json
  metadata/master_atlas.json  where each original-size frame sits in atlas/master/*.png
  tools/                    build scripts (Python): build3.py, cloth_build.py, fit.py, pieces.py, audit.py, pack_masters.py, merge_imports.py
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

## Heights

The 81 px rule is for the **bare base figure** (no clothing) in the idle pose. The dressed figure is measured separately
(the beanie adds ~20 px); the Studio shows both.

## Quality checks per frame

Size, alpha 0/255 only, empty frame, canvas edge, loose pixels (not joined to the figure), palette, feet on the ground
line (standing animations), bare idle height 81 px, head width against the idle drawing of the same direction (±3 px –
proportions), anchors inside the canvas, file names, held items drawn into the body art, visual-review notes
(`base.json` → `review`).

## Sprite Import (Avatar Studio)

Tools → **Import sprite** or click a square in **Missing sprites**. Choose layer (base figure / garment slot / effect),
garment (or a new one), animation (or a new one), direction, frame number, frame duration, the game version (64×110,
lying 96×110) and/or the original image (the game version can be made from it: majority colour per cell, outline kept,
skin on the key ramp), an optional body mask for garments, and the anchor points (auto-detected, editable, or clicked on
the preview). The form validates the sprite before saving.

Imports are kept in the browser (IndexedDB) and show in the Studio at once. **Imported sprites → Export import package**
downloads one JSON file. To make them part of the game files:

```
python3 tools/merge_imports.py store snowstorm_avatar_import_YYYY-MM-DD.json
python3 tools/build3.py && python3 tools/cloth_build.py && python3 tools/merge_imports.py apply && python3 tools/pack_masters.py
```

## Missing-sprite table

Every animation (the spec's list + any imported) × 8 directions × every frame. Green = ready, red = missing,
yellow = needs fixing (hover for the reason), blue = mirrored. Choose the base figure or a garment as the target.
