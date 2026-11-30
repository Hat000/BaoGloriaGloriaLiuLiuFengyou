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
  - **Do not change 阴间's look without asking.** Every attempt to restyle it looked worse to Fengyou.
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

Opt-in per scene with `env.v2 = { ... }`. The old path is untouched, so `阴间` (`#yin`) is still pixel-for-pixel the original. `?legacy=1` (or the New / Before switch in the tune panel) shows any scene through the old path. `LEGACY=1` does the same for `tools/shoot.mjs`, and `V2=key:value,key:value` overrides look values for quick tests.

**The rule: the ground carries the light, the glyph carries colour and detail.** It combines Fengyou's three strategies like this.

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

State per view: 天间, 阳间 night and day, the person sheet and the pig sheet now use v2. 阴间 keeps the original, with a v2 version beside it as `#yin2` for comparison. The lamp and cast sheets are still on the old path.

Stills and before/after pairs are in the project files under `ascii-lookbook/round9/`.

Open after round 9:
- Fengyou's verdict on 阴间 old against new (`#yin` against `#yin2`), and on how much light should sit in the ground in 天间.
- In 阴间 v2 the spider lilies are finer and paler than the bold red glyphs of the original.
- The sky marks on the pig sheet are a little busy.
- Not yet checked in motion with a moving camera. Free glyphs and wind lean are animated, but the grid itself still snaps.

## Where things are

- **Branch:** `claude/project-thread-u3jvg2` (round 9), built on `claude/project-thread-e8nm8u`.
  - PR #1 is merged.
  - PR #2 holds the round-4 rebuild and everything after it.
- **Renders:**
  - `docs/renders/*.jpg` in the repo.
  - Per-round full-size stills in the project files under `ascii-lookbook/` (`round5` to `round8`). Round 5 includes before/after comparisons.
