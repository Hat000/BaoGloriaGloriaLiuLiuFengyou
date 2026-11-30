# 引魂灯 · ASCII look-development

> Look-dev status, decisions and next steps: see [docs/LOOKDEV-NOTES.md](docs/LOOKDEV-NOTES.md).

Look-development for an ASCII game about a soul-guiding lamp (引魂灯) searching for how it died, across three worlds: 阴间 (the underworld), 阳间 (the mortal world) and 天间 (the heavenly realm).

This is **not a prototype yet**. It is a set of style frames and character sheets rendered with the real ASCII renderer the game would use, so the look can be judged and changed before gameplay work starts.

| | |
|---|---|
| ![阴间](docs/renders/yin.jpg) | ![阳间](docs/renders/yang.jpg) |
| ![天间](docs/renders/tian.jpg) | ![引魂灯 turnaround](docs/renders/lamp.jpg) |
| ![阴间 cast](docs/renders/cast.jpg) | |

## View it

Open `index.html` in a browser that supports WebGL2 (any current Chrome, Edge, Firefox or Safari). No build step. Use the bar at the bottom, or the URL hash, to switch views: `#yin`, `#lamp`, `#cast`, `#yang`, `#person`, `#tian`, `#pig`. Everything animates live: wind in the grass and willows, water ripples, lantern flicker, drifting ghost-fire, falling petals.

## How the renderer works

1. **Shadow pass.** Depth from the moon (or sun) into a 2048² shadow map, filtered with PCF.
2. **G-buffer pass.** The 3D scene is rendered at 2×2 texels per text cell into four targets: lit colour + material id, depth + wind sway + fog amount, emissive light, and a stroke direction (the screen angle of roof tiles, grass blades, pine needles, planks and silk folds). Lighting is a moon or sun with soft shadows, optional light shafts marched through the shadow map, hemisphere ambient, up to 12 flickering point lights, a cool rim light for silhouettes, height fog that drifts and glows near lights, and distance fog.
3. **Glyph pass.** Each cell picks one character. Every material has its own glyph palette (grass strokes, water ripples, stone, bark, foliage, paper, fur, metal, cloud, runes…). Palettes are sorted by the measured ink coverage of the actual font, so brightness maps to glyph density exactly. The cell colour is the lit colour; a softly filtered copy of the scene sits behind the glyphs, plus bloom from the emissive buffer and a halo where an object occludes something behind it.

Scenes can switch on **brush strokes** (`env.strokes`): stroke materials draw `- / | \` along their direction, so roofs read as hatched tile rows and grass as separate blades. Bright scenes can use **ink mode** (`env.ink`): glyph density follows darkness, and glyphs are dark ink on a paper-toned copy of the image. 阴间 uses neither and renders exactly as before.

### Avoiding grid jitter (for the playable version)

The camera is orthographic. When it moves, it will be snapped to whole-cell steps in its view plane, so every cell keeps sampling the same world ray and the world never "crawls". The remaining sub-cell offset is applied to the whole glyph grid in the composite shader, so scrolling stays smooth. Characters get their own glyph layer whose grid is anchored to the character, depth-tested against the world. The composite shader already takes the offset (`uOff`) and a world-cell index (`uCamCell`) for this.

## Files

- `src/renderer.js` – WebGL2 passes; `src/shaders.js` – GLSL; `src/glyphs.js` – font atlas and glyph palettes
- `src/mesh.js` – geometry builder; `src/props.js` – set pieces; `src/characters.js` – the lamp and the 阴间 cast
- `src/scenes.js` – the views (three worlds and four character sheets); `src/app.js` – the viewer
- `tools/shoot.mjs` – render stills with headless Chromium (`node tools/shoot.mjs renders`)
- `tools/bundle.mjs` – inline everything into `dist/lookbook.html`
