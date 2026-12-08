# ASCII look-dev: where we are

A handoff for whoever picks this up next. It covers what the game is, what the renderer does, what was tried, what Fengyou liked and rejected, and what is still open.

## The game

- An ASCII ARPG-style game. **Beauty is the top priority.**
- The player is a spirit searching for their cause of death, travelling through three worlds:
  1. **阴间** (underworld, the start). The player is a soul-guiding lamp, 引魂灯.
  2. **阳间** (the mortal world). The player is a person.
  3. **天间** (the heavenly realm). The player is a flying pig: just the pig, with no rider. It should be cute (big floppy ears over the eyes) and elegant enough to belong in 天间.
- The current phase is mockups and look-dev only: scene renders and character sheets. There is no gameplay yet.
- The world and characters are original. Reference images are for mood only.

## How it renders

- Real-time WebGL2 in the browser. `index.html` loads `src/*.js` as plain scripts, and `node tools/bundle.mjs` inlines everything into `dist/lookbook.html`.
- The scenes are real 3D and animated.
- Each frame runs these passes:
  1. **Shadow map.** 2048², PCF filtering.
  2. **G-buffer** at 2×2 texels per character cell, with four targets:
     - colour and material id;
     - depth, sway and fog;
     - emissive (mipmapped), with **sun visibility in its alpha**;
     - stroke direction, plus the **fine-detail flag** in `.w`.
  3. **Composite.** Each cell picks a glyph by material and brightness, then adds the background, glow and bloom.
- Stills: `W=1600 H=900 SCALE=2 T=5 node tools/shoot.mjs <outDir> [scene...]`.
  - `RAW=1` shows the lit scene without glyphs, which is the best way to judge lighting.
  - The scenes are `yin`, `lamp`, `cast`, `yang`, `yangday`, `person`, `tian` and `pig`.
- Live lookbook: https://claude.ai/artifact/TWbpoGapCNYh8YbhJxdLjv.
  - It has a **Tune glow and shadow** panel in the top right with live sliders and a Copy values button.

### Scene `env` switches added during look-dev

All of these are opt-in per scene, in `src/scenes.js`.

| key | what it does |
|---|---|
| `bg`, `fg`, `sat`, `rampGamma`, `rampScale`, `ao` | The original look: glyphs drawn over a softly filtered copy of the scene. 阴间 uses only these. |
| `fine: { mats, zoneMats, zones }` | **Half-size glyph grid.** Applies to cells whose material is in `mats`, or in `zoneMats` and inside a world-space sphere `[x,y,z,r]` in `zones`. Used on the lamp, the person, lit windows and the pig. Fengyou: "the dynamic glyph sizing is perfect, keep that". |
| `pure` | Drops the filtered image. The background becomes the flat `ground2` plus glow, and each glyph carries its own colour. |
| `glowBg`, `glowLod`, `bloomBg`, `glow` | Light under the glyphs in `pure` mode: strength, blur (mip level, so lower is sharper) and bloom. |
| `pureGain`, `pureCut` | Glyph brightness, and how dark a cell must be before it is left empty. |
| `shadowK` | Daylight: cells in cast shadow thin out to sparse, dim, cool glyphs, so shadows carry the picture. |
| `ink`, `wb`, `inkPaper` | Dark ink glyphs over light, used for 天间. Bright paper-like materials go empty, and shade becomes dense marks. |
| `strokes`, `tile` | Brush-stroke glyphs (`- / \| \`) that follow roof tiles, grass blades, pine needles and planks. |
| `rays` | Light shafts through the shadow map. |

## Current state of each view

- **阴间** (`#yin`): the round-1 look Fengyou loved. It is near black and white, with red spider lilies as the only colour. It is unchanged except that the lamp now uses the fine grid; an image diff against the original shows changes only in the lamp area.
  - **Do not change 阴间's look without asking.** Every attempt to restyle it looked worse to Fengyou, until round 9 (see below).
- **阳间 at night** (`#yang`): the village lane with warm windows, hatched roofs, brush pines and fireflies. It uses `pure`, a low-softness glow and the fine grid on the person and windows.
- **阳间 by day** (`#yangday`): the same lane under sun, with `shadowK` so cast shadows read.
  - Fengyou found that "glow behind glyphs" and "glyph brightness" alone can turn this view from day to night.
- **天间** (`#tian`): a marble stair up to a red-pillared hall above the clouds, with a crowd carrying parasols and the pig on a 祥云 cloud. It uses ink glyphs over soft light with lower softness.
  - **This is the weakest view and still unfinished.** The raw render (`RAW=1`) is lovely, but the glyph treatment loses the red pillars, the parasols and the crisp shadows that make the references work.
- **Character sheets:**
  - `#lamp`: the lamp turnaround.
  - `#cast`: the 阴间 cast to scale.
  - `#person`: the person turnaround.
  - `#pig`: the redesigned cute pig. It has a big head, floppy ears over round eyes with catch-lights, rosy cheeks, stubby legs and a curly tail. In 天间 it also wears a collar, a bell and a sash.

## What Fengyou said, in order

1. Beauty first. 阴间 in round 1 was the best world. 阳间 and 天间 were "not up to my standards", and every world must be beautiful in its own right.
2. "The tian looks like a blurred image with text over it… Why are we not coloring the ASCII text?" This led to `pure` mode.
3. With no picture underneath, it looked "a lot worse". Fengyou asked for a little glow and said the fine glyph sizing is perfect.
4. At night the glow carries the look. **In daytime, shadows should carry it.** 天间's red pillars, parasols and shadows matter most, and the pig must feel elegant, not out of place.
5. Insight from the ASCII-only references: glyphs don't have to sit on a monospaced grid. They can sit closer together or further apart, down to pixel density. "The art resides in how much or little density, glow, colour and fidelity we provide."
6. Glow is hard to tune, and lower softness is better. There is not enough high-frequency detail in places.

## Open problems and suggested next steps

1. **Variable-size, free-spacing glyphs.** This generalises the fine grid. Glyph size should follow local detail automatically, from big and sparse to quarter-size and packed like pixels. Glyphs should also be allowed off-grid offsets, overlap and rotation along stroke direction.
2. **More detail to draw from.**
   - Sample 4×4 per cell instead of 2×2.
   - Add surface detail where the references have it: marble veins and step edges, roof tiles, bracket carving, cloth folds, parasol ribs.
3. **天间 daylight with shadows doing the work.** Aim for red pillars and parasols in crisp light, with dappled shade on white marble.
4. **Simpler controls.**
   - One glow slider with its blur fixed at the light-only level.
   - A single day/night slider that drives glow and glyph brightness together.
5. **Grey-box prototype** once the look is settled: move the lamp through 阴间 with a following camera, and check for grid jitter in motion.

## Round 9: the new renderer (`src/v2.js`)

Opt-in per scene with `env.v2 = { ... }`. The old path is untouched and every scene still carries its old settings, so `?legacy=1` (or the New / Before switch in the tune panel) shows any scene through the old path. `LEGACY=1` does the same for `tools/shoot.mjs`, and `V2=key:value,key:value` overrides look values for quick tests.

**The round-9 rule (revised in round 10 below): the ground carries the light, the glyph carries colour and detail.** It combines Fengyou's three strategies like this.

1. **Glow behind the glyphs is a per-cell ground, not a blurred picture.**
   - Each cell gets its own ground colour, as in text-mode art and in round-1 阴间. It is crisp where the cell holds an edge and melts into a smooth ground where the cell is flat (`soft`).
   - `groundAmt` sets how much of the scene's light sits in the ground. Night scenes use about 0.5 on black, 天间 uses 0.7 on warm paper.
   - Bloom is sampled with a tent filter so it has no blocks, things that emit light warm their own ground, and each glyph has a small halo (`halo`).
2. **High-frequency detail comes from three things.**
   - **Shape-matched glyphs.** The G-buffer is 4x4 texels per cell. Each cell splits its 16 samples into a light and a dark group, and takes the glyph whose 2x3 ink shape matches where the marked group sits. An edge through a cell becomes `_ | / \ ' ,` in the right place. Even cells fall back to the material's density ramp. Palettes per material are in `V2_PAL`.
   - **Three glyph sizes.** Half-size where detail is high (`autoFine`, plus the old `fine` zones), double-size where nothing happens (`bigMats`, `bigThr`), base size elsewhere.
   - **Off-grid glyphs.** Grass, leaves, cloud and flowers drift off the grid and lean with the wind (`jitter`). Particles (fireflies, soul motes, petals) are free glyphs anchored in the world with their own halo, so they move smoothly instead of snapping between cells.
3. **Glyph colour and brightness.**
   - Dark scenes (`key: 0`): the glyph is the bright group's colour, always a clear step above its ground (`glyphGain`, `contrast`). Hue is kept, never clipped to white.
   - Light scenes (`key: 1`): the glyph is ink, the dark group's colour deepened and saturated, a clear step below its ground (`ink`, `contrast`). Depth edges are inked as contour lines (`edge`).
   - Daylight (`shadow`): cells in cast shadow thin out and cool down in dark scenes, and take more ink in light scenes.

State per view: every view now uses v2. Fengyou compared 阴间 old against new and chose the new renderer with the original's bold red spider lilies, so flowers stay at full glyph size, keep their own colour and sit on a dim red ground. The original 阴间 is still one click away with the Before switch.

Stills and before/after pairs are in the project files under `ascii-lookbook/round9/`.

Open after round 9:
- Fengyou's verdict on how much light should sit in the ground in 天间.
- The sky marks on the pig sheet are a little busy.
- Not yet checked in motion with a moving camera. Free glyphs and wind lean are animated, but the grid itself still snaps.

## Round 10: brush leads, glow supports

Fengyou's correction after round 9: too much was resting on glow and colour blocks. Some cells showed colour with no glyph at all. The target is about 60-40, brush to glow. Glow is for lighting only: which side is brighter, and shadows, including a dark glow.

**The rule now: glyphs draw every surface (shape, colour, texture). The ground behind them is only a soft wash of light and cast shadow. No cell shows colour without a glyph on it.**

What changed in `src/v2.js`:
- **No colour blocks.** `crisp: 0` with `soft: 1` removes the per-cell two-tone ground. The ground is a smooth wash (`glowLod`, in mip levels above the cell) at a lower amount (`groundAmt` about 0.3 at night, 0.18 in 天间).
- **Dark glow** (`darkGlow`): cast shadow, read from the sun-visibility channel, darkens and cools the wash.
- **Every surface keeps a mark** (`minTone`). Grass and roof cells between strokes get short marks instead of staying empty.
- **Tighter strokes.** Glyphs are cut bold (`V2_WEIGHT`). `fineMats` forces half-size glyphs for whole materials (grass, roof, brush, leaf in 阳间). `pack` draws half-size glyphs larger than their pitch so neighbours touch. `autoFine` thresholds are lower.
- **Deeper ink in light scenes** (`deep`), more hatching in shadow, and shadow ink leans blue.
- `voidFill` sets how many sky cells carry a mark (pig sheet 0.06).

How the balance is checked: `SHOW=2` renders strokes only on the flat ground, `SHOW=1` renders glow only (`?show=` in the page, and Both / Glow only / Strokes only in the tune panel). Brush share is the contrast (standard deviation of brightness) of the strokes-only image over the sum of both. It is a rough measure, not a perceptual one. Round 10 values: 阴间 69%, lamp 63%, cast 66%, 阳间 night 65%, 阳间 day 75%, person 70%, 天间 66%, pig 72%. The test that matters is that the strokes-only view reads as the full picture on its own.

Stills are in the project files under `ascii-lookbook/round10/`: `<scene>.png`, `<scene>_before_after.png` (round 9 against now) and `<scene>_strokes_glow.png`.

**天间 on a toned ground (`key: 2`).** Ink on pale paper left bright marble as bare paper with a few dots, and Fengyou rejected that: the background colour must not convey the scene. 天间 now sits on a mid sky-blue ground. Surfaces brighter than the ground are drawn with dense light glyphs (marble, stairs, parasols, cloud), darker ones with ink (lattice, roofs, pine). Stills: `ascii-lookbook/round10/tian_toned*.png`.

Open after round 10:
- 天间: the hall and the pine are low in contrast against the blue ground, and the palette is now blue and white instead of pale paper. Awaiting Fengyou's verdict.
- Not yet checked in motion with a moving camera, or for frame rate on a real GPU.

## Where things are

- **Branch:** `claude/project-thread-u3jvg2` (round 9), built on `claude/project-thread-e8nm8u`.
  - PR #1 is merged.
  - PR #2 holds the round-4 rebuild and everything after it.
- **Renders:**
  - `docs/renders/*.jpg` in the repo.
  - Per-round full-size stills in the project files under `ascii-lookbook/` (`round5` to `round8`). Round 5 includes before/after comparisons.

## First playable (`game.html`)

`game.html` loads the same scenes and renderer with `src/game.js` instead of the lookbook viewer. Bundle it with `node tools/bundle.mjs game.html dist/game.html`.

- **Controls.** WASD or arrows (camera-relative), Shift to hurry, drag on touch screens. 1 2 3 jump between worlds, N toggles day and night in 阳间.
- **Forms.** 阴间: the lamp floats over ground and the bridge deck, bobs and sways at rest, leans into its drift. 阳间: the person walks with a 12-pose walk cycle, and its lantern light follows the hand. 天间: the pig glides above the steps, banks into turns and rises as it climbs.
- **Collision.** Each scene's `game` block has `ground(x, z)`, `blocked(x, z)` (the river in 阴间 is crossed only on the bridge), `bounds`, and `solids` filled in by `build()`: circles (trees, lanterns, rocks), segments (walls) and turned boxes (houses). The player slides along them.
- **Exits.** The ghost gate in 阴间 leads to 阳间, the top of the lane to 天间, the hall in 天间 back to 阴间.
- **The player is its own mesh.** `R.actors` are drawn with a model matrix in the shadow and G-buffer passes. Scenes keep a `hero` object; with `hero.live` set they leave the baked player out and their lights, fine zones and motes follow `hero.p`.
- **Game cameras are orthographic,** including 天间 (the lookbook view there is perspective). A perspective camera that follows the player zooms the world as it moves, which re-cuts every glyph.

### No jitter: the snapping camera (`R.snap`)

The camera moves only in whole steps of 2 cells across the screen, so every surface keeps its glyph from frame to frame. The remainder is applied as a sub-pixel shift of the finished image (`resid`, `uOff` in the composite and sprite shaders), so the view still glides. Per-cell randomness in the cell pass is keyed to world cells (`uCamC`), so the drift and dither do not reshuffle on each step. The grid gets a wider margin while snapping. The lookbook does not snap, and renders pixel-identical to before.

`node tools/jitter.mjs <world>` pans one pixel per frame with the clock frozen and measures change beyond the pan. Mean change per frame (0-255 scale): 阴间 0.07 snapped against 19.2 unsnapped; 阳间 0.07; 天间 0.15. The small spike on each 2-cell step is the widest bloom mip. `?nosnap` in the page shows the old behaviour.

`node tools/play.mjs <outDir> <world> "w:2,d+shift:1" [every]` holds keys for a number of seconds and saves frames.

### Round 2 of the playable (Fengyou's notes)

- **Every cell carries a glyph** (rule from Fengyou: a cell that is only glow breaks the ASCII feel). In `src/v2.js`, a cell left empty gets the faintest stipple (`. ` ' , :`, or `: - ~ = ;` in a double-size cell), and every glyph sits at least `floor` (0.12) off its ground, so dark patches still read as marks. On by default (`fill`, `floor` in `env.v2`), so the lookbook follows the rule too.
- **Smaller heroes:** lamp 2.4 → 2.0, person 1.5 → 1.3, pig 1.3 → 1.1 (`HERO_SCALE` in `src/game.js`).
- **More detail:** the game samples the G-buffer at 8x8 per cell (`env.v2.ss`, lookbook stays at 4x4), so half-size glyphs match a real 4x4 shape. The player is flagged in the G-buffer (`uHero`, `S.w = 1`). In the dark worlds its cells get sharper contours and richer colour (`heroDetail`), and its silhouette a dark rim of ground (`rim`, off on 天间's toned ground). `?ss=4` and `?nodetail` in the page switch these off.
- **Animation:** pose options on the characters (defaults leave the lookbook pixel-identical): `soulLamp` `tassel`, `person` `arm`, `lanternSwing`, `head`, `stride`, `flyingPig` `paddle`, `paddleAmt`, `ear`, `wag`. The game bakes keyframe sets per form:
  - Lamp: 25 tassel poses driven by a damped pendulum on the lamp's acceleration, a blink every few seconds, a quicker bob while moving, and a slow look-around after standing still.
  - Person: 16-frame walk and run cycles (Shift) on distance travelled, so feet don't slide. The free arm swings, the lantern rocks or streams back, and the body leans and rolls when running. A 7-second idle loop breathes, lets the lantern drift and looks to each side.
  - Pig: 12-frame paddle cycles, soft while drifting (ears flopped forward, tail wagging) and hard while flying (ears blown back). It banks into turns and rears slightly when it stops.

## Round 3 of the playable: speed, dense strokes, quiet glow

Fengyou's feedback on round 2: it was laggier, and not as detailed as the reference, where the grass is almost all ASCII strokes and the character is drawn in tiny dense glyphs. The glow should be only a quiet cheat.

- **Speed.** 8×8 sampling per cell was the lag, so the game is back to 4×4. The cell passes now skip cells their glyph size will never be used for. The composite reads one resolved level per cell instead of recomputing it for each neighbour, and the background and glow are computed once in a half-cell "wash" pass instead of about 24 samples per pixel. In swiftshader that is about 770 ms a frame against round 1's 815 to 887.
- **Line strokes.** Grass and brush cells can draw a free line segment (glyph codes 200 to 231 encode 32 angles) along the stroke direction, so fields read as long, thin, coloured blades. `?nolines` turns it off.
- **Hero detail.** Where the player covers a cell, it is drawn with quarter-size glyphs (a fourth cell pass). `?noquarter` turns it off.
- **Glow.** In the game, ground wash, background bloom, halos and env glow are scaled to about 35% (`?glow=0..1`). The lookbook is unchanged.
- Jitter test: 阴间 0.035 mean change per frame beyond the pan.

## Round 4 of the playable: glyphs that follow form

Fengyou on round 3: the quarter-size glyphs on the character were too much detail and read as pixels, not ASCII ("align the ascii with the frequency of details"); the grass needed more high-frequency detail; the person's animation looked odd. In the reference, the lines on the character's clothes run parallel with the glyphs, which are off the grid, so they form clean curves.

- **Surface glyphs** (`env.v2.heroSurf`, `?nosurf` for the grid): the player is drawn in half-size glyphs laid on its own surface. Rows are cuts of the mesh by evenly spaced planes (horizontal on its sides, depth planes on its tops); along each row a glyph sits wherever the row crosses a lattice plane fixed in the mesh's own space, so the glyphs stay put on the body as it moves. Each glyph takes its colour and depth from the G-buffer, so it is lit like the world and hidden by whatever is nearer. Spacing is set in screen cells, and the points are rebuilt when the window changes size. Skin, eyes and highlights get finer rows (0.6×), so the detail follows the frequency of the form. The grid leaves the player's cells empty. Mesh normals are not reliably outward (blobs point in), so visibility uses depth only.
- **Grass:** each line cell throws two blades of different length, lean and shade, reaching two rows up and down (the composite now looks at 3×5 neighbours, but only for lines in the outer rows). Fewer cells fall back to flecks, and blade hashes are keyed to the world.
- **Walk:** the person was tipping forward about 17° while walking, because it shared `st.lean` with the floating forms. It now has its own lean. The gait meshes have a hip swing, a knee bend on the forward swing (so the foot lifts), a shoulder turn, and the body sits on the lowest foot, which gives the rise and fall.
- Jitter: 阴间 0.036, 阳间 0.040. Swiftshader: 阳间 1029 ms per frame, against 910 with `?nosurf&nolines`.

## Playable rounds 5–6 (阴间)

- **Still ground.** When the player stands still, only things that move change glyphs: water, trees, lilies, souls, falling paper and the lamp. Sources we removed:
  - Grass wind (`env.grassWind` 0) and mist drift (`env.fogDrift` 0).
  - Light flicker, and the lamp light riding the idle bob (`hero.lp` is the steady light position).
  - Swaying willow shadows (`env.shadowWind` 0).
  - The lamp's own shadow bobbing (`actor.shadowModel`).

  To find a new source, use `?dbg=` bits (1 lights, 2 wind, 4 particles, 8 sprites) with a frame diff.
- **Distance fog follows the snapped camera again.** A fixed fog origin (`?fogref`) buried the red gate in mist, and Fengyou loves that red. Reds also skip the 阴间 dimming in the composite.
- **Outlines** (`v2.outline`, `outlineMats`): on a silhouette cell (in front of something farther), a `- _ | / \` glyph is placed along the edge and nudged off the grid onto it, brighter than the face.
- **Lamp reveal** (`v2.reveal`, `?reveal=` radius): inside the lamp's reach every cell is half-size; in its heart, detailed non-grass cells are quarter-size.
- **Life** (`scene.gameSprites`, `?nolife2`):
  - Reflections of the lanterns, lamp, boat and bridge on the river.
  - Wandering souls crossing the bridge to the gate.
  - Red motes over the lilies, and petals on the current.
  - Paper money tumbling in the lamp light.
