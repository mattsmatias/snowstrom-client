# Snowstorm Avatar Engine (SAE) 1.0

A modular pixel-art avatar renderer built on layered parts (like Habbo's avatar rendering), using only Snowstorm's own art.
**Isolated:** the game does not use it yet. It loads only when the **Avatar Studio** is opened from Settings.

## Files

```
avatar/
  engine.js          the engine (window.SAE)
  studio.js          Avatar Studio test bench (window.SAESTUDIO) + the code-drawn test mannequin
  base/base.png      the base figure: atlas of 96×110 cells (user-drawn sheet, sliced)
  base/base.json     frame table "<anim>_<DIR>_<f>" → cell, frames with a drawn ball, notes, own skin tones
  README.md          this file
  parts/             part art (empty – see "Missing graphics")
    <layer>/<item>/<anim>_<DIR>_<frame>.png
```

## Fixed measures

| | |
|---|---|
| Frame canvas | 96 × 110 px, transparent (96 wide: lying and arms-out frames of the base figure do not fit in 64) |
| Ground point (FOOT) | x 48, y 104 – the feet's last pixel row is y 103 |
| Standing height | 81 px (y 23 – 103), without a hat |
| Head | centre y 33, radius 9 + 1 px outline |
| Directions | 0 N, 1 NE, 2 E, 3 SE, 4 S, 5 SW, 6 W, 7 NW (same order as the hero sheet columns) |
| Mirroring | a part that has no SW / W / NW frame uses SE / E / NE mirrored |

## Layers

`shadow, body, legs, shoes, torso, arms, gloves, head, hair, hat, accessory` + the held `object`.
`arms` and `gloves` are drawn per side (`armsL / armsR`, `glovesL / glovesR`); the engine decides each frame which side is
nearer the viewer and puts the far arm behind the torso and the near arm in front.

Layer order depends on the **direction** (front / back) and the **animation frame**:
- facing away (N, NE, NW): arms and the object behind the body, hair over the head, accessory behind the head;
- raised arms (aim, throw wind-up, basketball shot, victory) and the cocoa cup at the mouth are drawn over the head;
- the object goes with the hand: in front when the hand is nearer, behind the body when the back is to us.

`SAE.order(anim, dir, frame)` returns the order; the Studio shows it for every frame.

## Anchors (attachment points)

`SAE.anchors(anim, dir, frame)` gives whole-pixel points shared by every part of that frame:
`foot, footL, footR, hip, chest, neck, head, headTop (= hat), shoulderL, shoulderR, handL, handR, mouth`.
They come from one skeleton (body-space pose → canvas), so all parts line up pixel-perfectly. The head, hair and hat use
the anchors of the **head direction**.

## Head direction

`opts.headDir` turns the head independently of the body, limited to ±1 direction (45°) by default, ±2 with `headMax: 2`.

## Animations

| Animation | Frames | fps | Loop | Object |
|---|---|---|---|---|
| idle | 4 | 3 | yes | – |
| walk | 8 | 10 | yes | – |
| pickup | 4 | 9 | no | snowball from frame 3 |
| hold | 2 | 2 | yes | snowball |
| aim | 2 | 4 | yes | snowball |
| throw | 4 | 12 | no | snowball until frame 3 |
| shoot (basketball) | 8 | 10 | no | basketball (drawn in the base art) |
| fall | 4 | 8 | no | – |
| getup | 3 | 5 | no | – |
| run | 8 | 12 | yes | – |
| hit | 2 | 6 | no | – |
| drink (cocoa) | 6 | 5 | yes | cocoa cup |
| victory | 4 | 6 | yes | – |

Frames are separate drawings, never rotated or stretched.

## Colours

Part art is drawn with **key ramps** (4 steps, light → dark). The renderer swaps them pixel-exactly:

| Key | Colours | Swapped for |
|---|---|---|
| skin | `#ffe0c4 #f2c29b #d9997a #a8674f` | skin tone: porcelain, light, warm, tan, brown, deep |
| cloth | `#f0f0f0 #c4c4c4 #929292 #5e5e5e` | the layer's clothing colour (12 palettes) |
| cloth2 | `#f0e0f0 #c4a8c4 #927092 #5e3e5e` | a second colour on the same part (stripes, scarf) |
| hair | `#e8e0d0 #bfae94 #8c7a60 #5a4a36` | hair colour: blond, brown, black, red, white, blue |

Outline colour `#1b2235` is never swapped. Sleeves (arms) follow the torso colour.

## Objects

Drawn separately at the hand anchor: **snowball** (the match snowball's colours), **hoop ball** (the lobby hoop's ball,
`ui/hoop_ball.png`, shrunk once to 10 × 11 px with hard edges), **cocoa cup**.

## Cache

Finished frames are cached by their full description (look, animation, direction, frame, head direction, object,
hidden layers). LRU, 800 frames. `SAE.cache.stats` = hits / misses.

## Base figure

`avatar/base/` holds the base figure drawn by the user. `base/build2.py` builds `base.png` + `base.json` from the 29 single
drawings (1024×1536 each) and the first sheet: shared scale, 81 px standing height, ground line y 103, centred on the shorts,
pixel colours chosen by majority per cell (outline wins at ~30 %), skin despeckled, skin on the `skin` key ramp (all tones work).
The base figure has its own timeline (`base.json` → `anims`); `SAE.framesOf(anim, look)` returns it.

| Animation | Frames | Drawings |
|---|---|---|
| idle | 1 | own drawing in all 8 directions (S 02, SE 01, E 04, NE 05, N 06, NW 07, W 09, SW 03) |
| walk | 5 | 11–15 side view (E/SE/NE, west mirrored); N/S standing |
| run | 8 | 16–23 side view (E/SE/NE, west mirrored); N/S standing |
| aim | 1 | 24 wind-up |
| throw | 2 | 24 → 25 release (ball + trail drawn in) |
| hit | 1 | 26 hit by a snowball |
| victory | 2 | 27 cheer + 3 px hop |
| drink | 1 | 29 cocoa mug |
| pickup, hold, shoot, fall, getup | 4, 2, 8, 4, 3 | first sheet (side view) |

Unused: 08 (same as 01), 10 (same as 03), 28 (side standing pose).

## Existing heroes

`SAE.renderHero(hero, skin, opts)` draws the existing full-body hero sheets (`spr_<hero>_<skin>.png`, `sprites.json`)
on the same 64 × 110 canvas, scaled to 81 px and standing on the same ground point. Idle and walk have all 8 directions;
pickup, throw, fall and get-up are side views mirrored for the west, as in the game; cocoa uses the hand-drawn
`drink_<hero>.webp` frames where they exist.

## Asset naming (for the real part art)

```
avatar/parts/<layer>/<item>/<anim>_<DIR>_<frame>.png
  layer  = body | head | hair | hat | torso | arms | legs | shoes | gloves | accessory
  item   = lowercase id, e.g. beanie, puffer_jacket, mittens_star
  anim   = idle | walk | pickup | hold | aim | throw | shoot | fall | getup | drink | victory
  DIR    = N | NE | E | SE | S | SW | W | NW   (SW, W, NW optional – mirrored from SE, E, NE)
  frame  = 0, 1, 2 …
Example: avatar/parts/hat/beanie/walk_SE_2.png
```

Every file is a full 96 × 110 px transparent PNG, already aligned to the anchors above (draw the part where it belongs on
the canvas). Only the key ramps and the outline colour; no semi-transparent pixels.
`arms` and `gloves`: one file per side, `…/<anim>_<DIR>_<frame>_L.png` and `_R.png` (planned; the test mannequin
already draws them per side).

## Missing graphics

Base figure: walk towards the viewer (S) and away (N), idle breathing frames, 3/4 and front/back frames for the actions,
cocoa drinking frames, and its own head as a separate turnable layer. None of the clothing part art exists yet. Needed for a first wearable set:

| Layer | Needed | Frames (8 dirs, 5 drawn + 3 mirrored) |
|---|---|---|
| body / head | 1 base each, skin keys | 39 frames × 5 dirs each |
| hair | 2–3 styles | 39 × 5 each |
| hat | beanie, cap … | 39 × 5 each |
| torso | jacket, sweater … | 39 × 5 each |
| arms | per side, sleeve + hand | 39 × 5 × 2 sides |
| legs / shoes / gloves / accessory | 1–2 each | 39 × 5 each |

(39 = all frames of the 11 animations.) A real **basketball** graphic does not exist – the lobby's hoop uses a big
snowball (`ui/hoop_ball.png`), so the engine draws that. Existing heroes are missing their own frames for: hold, aim,
basketball shot and victory (they reuse standing / throw frames), 8-direction pickup / throw / fall / get-up (side view
only), and cocoa frames for kajo, river and kaiku (holding frame only).

Until the part art exists, the Studio uses a **test mannequin drawn by code** (studio.js), only inside the Studio, to test
layers, anchors, ordering, palettes and the cache. It is not a game asset and replaces nothing.

## Avatar Studio

Settings → **Avatar Studio**. Source (test mannequin / game hero), animation, frame slider, play, 8 directions,
all directions side by side, head direction (±1 / ±2), object, layer visibility, equipment, skin / hair / clothing colours,
zoom 1–8× (pixel-perfect), attachment points, canvas bounds, ground and 81 px guides, transparency checker, frame info
(size, bounding box, height, feet, transparency, edges, layer order, cache) and **Run self-test**.
