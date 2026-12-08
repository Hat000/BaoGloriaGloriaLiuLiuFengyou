'use strict';
// Renderer v2 ("light, ink and grain"). Opt-in per scene with env.v2 = { ... }.
//
//  1. G-buffer at 4x4 texels per text cell (the legacy path uses 2x2).
//  2. Level pass: every base cell decides its glyph size. Quiet cells may merge into a
//     double-size glyph, busy cells split into four half-size glyphs.
//  3. Cell pass, once per size: each cell samples a 2x3 "shape" of the picture under it and takes
//     the glyph whose own ink shape is closest (within the material's palette), so an edge
//     through a cell becomes _ | / \ ' , instead of a grey average. It also sets the glyph colour.
//  4. Composite: a soft wash of light and shadow + glyphs (packed, with sub-cell offsets and a soft halo) + bloom.
//  5. Sprites: free glyphs anchored in the world, not on the grid (fireflies, petals, motes).
//
// One rule holds it together: glyphs draw every surface (shape, colour, texture); the ground behind
// them is only a soft wash of light and cast shadow. No cell shows colour without a glyph on it.

const V2_CHARS = (() => { let s = ''; for (let i = 32; i < 127; i++) s += String.fromCharCode(i); return s; })();
const V2_COLS = 16, V2_ROWS = 6;
// strokes carry the picture, so they are cut heavy
const V2_WEIGHT = 'bold';

// palette per material: 'core' glyphs are free, structural glyphs (edges) cost a little, the rest a lot
const V2_EDGE = '_-=|/\\\'",.`~^:;!()[]<>';
const V2_PAL = {
  VOID: " .`'-~:", GRASS: ".,'`;:!il|/\\\"", DIRT: " .,:;-~=+", WATER: " .-_~=", BARK: ".:!|l1#H", LEAF: ".,:;*o%&8@#",
  STONE: ".:-=+*#%&@MW", FIRE: ".'^*vAMW", SPARK: '.+*', CLOTH: '.:-=+*#%&@', SKIN: '.:-=+*#%&@', GLASS: '.:-=+*o#', RUNE: 'YX><}{/\\7F#',
  SHROOM: '.,noOQ@', LILY: 'oO0@', FUR: ".,'\"~^*wmM", METAL: '.:-=+#HM', MOSS: '.,:;*o%&8@#', GHOST: " .`'-:~+*o", PAPER: '.:-=+*o#',
  CLOUD: ' .-:~=+*oO&@', ROOF: '.:-=+*#%&@MW', WOOD: '.:;=+x#H', GOLD: '.:-=+#HM$', FLOWER: '*o@%&+v', BRUSH: '-/|\\.', SILK: " .`'-~:;|!",
  MARBLE: ' .:-=+*#%&@', PLANK: '.:;=x#H', EYE: '@#MW&%',
};

function buildAtlasV2(cellW, cellH, font) {
  const mk = () => { const c = document.createElement('canvas'); c.width = V2_COLS * cellW; c.height = V2_ROWS * cellH; return c; };
  const draw = (cv, blur) => {
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
    let size = cellH * 0.92; g.font = `${V2_WEIGHT} ${size}px ${font}`;
    const adv = g.measureText('M').width; if (adv > cellW * 0.98) size *= (cellW * 0.98) / adv;
    g.font = `${V2_WEIGHT} ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    if (blur) { g.shadowColor = '#fff'; g.shadowBlur = blur; }
    [...V2_CHARS].forEach((ch, i) => {
      const x = (i % V2_COLS) * cellW, y = Math.floor(i / V2_COLS) * cellH;
      g.save(); g.beginPath(); g.rect(x, y, cellW, cellH); g.clip();
      g.fillText(ch, x + cellW / 2, y + cellH * 0.54);
      if (blur) g.fillText(ch, x + cellW / 2, y + cellH * 0.54);
      g.restore();
    });
    return g.getImageData(0, 0, cv.width, cv.height);
  };
  const a = draw(mk(), 0), b = draw(mk(), Math.max(1.5, cellW * 0.45));
  const out = new Uint8Array(a.data.length);
  for (let i = 0; i < a.data.length; i += 4) { out[i] = a.data[i]; out[i + 1] = b.data[i]; out[i + 3] = 255; }
  return { data: out, w: a.width, h: a.height, crisp: a, cellW, cellH };
}

// 2x3 ink shape of every glyph, each zone normalised by the densest glyph in that zone
function glyphShapes(atlas) {
  const { crisp, cellW, cellH } = atlas, N = V2_CHARS.length;
  const S = new Float32Array(N * 6), cov = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const x0 = (i % V2_COLS) * cellW, y0 = Math.floor(i / V2_COLS) * cellH;
    const cnt = new Float32Array(6);
    for (let y = 0; y < cellH; y++) for (let x = 0; x < cellW; x++) {
      const v = crisp.data[((y0 + y) * crisp.width + x0 + x) * 4] / 255;
      // the font leaves air above and below, so the three rows cover the inked band only
      const fy = Math.min(2, Math.max(0, Math.floor(((y + 0.5) / cellH - 0.17) / 0.62 * 3)));
      const z = fy * 2 + (x + 0.5 < cellW / 2 ? 0 : 1);
      S[i * 6 + z] += v; cnt[z]++; cov[i] += v;
    }
    for (let z = 0; z < 6; z++) S[i * 6 + z] /= Math.max(1, cnt[z]);
    cov[i] /= cellW * cellH;
  }
  for (let z = 0; z < 6; z++) { let m = 0; for (let i = 0; i < N; i++) m = Math.max(m, S[i * 6 + z]); for (let i = 0; i < N; i++) S[i * 6 + z] /= m || 1; }
  let mc = 0; for (let i = 0; i < N; i++) mc = Math.max(mc, cov[i]);
  // data texture: row 0 = zones 0..2 + coverage, row 1 = zones 3..5, rows 2.. = palette weight per material
  const W = 96, H = 34, d = new Uint8Array(W * H * 4);
  for (let i = 0; i < N; i++) {
    for (let z = 0; z < 3; z++) { d[i * 4 + z] = Math.round(S[i * 6 + z] * 255); d[(W + i) * 4 + z] = Math.round(S[i * 6 + 3 + z] * 255); }
    d[i * 4 + 3] = Math.round(cov[i] / mc * 255);
  }
  for (const k in MAT) {
    const m = MAT[k]; if (m > 31) continue;
    const pal = V2_PAL[k] || V2_PAL.STONE;
    for (let i = 0; i < N; i++) {
      const ch = V2_CHARS[i];
      d[((2 + m) * W + i) * 4] = pal.includes(ch) ? 255 : (V2_EDGE.includes(ch) ? 150 : 0);
    }
  }
  return { data: d, w: W, h: H };
}

const V2_COMMON = `
uniform sampler2D uC, uD, uE, uS;
uniform vec3 uGround, uWB; uniform float uGAmt, uGLod, uGSat, uGGain, uSat, uRedKeep, uKey, uDarkGlow, uShow;
float lum3(vec3 c){ return dot(c, vec3(0.3, 0.55, 0.15)); }
vec3 sat(vec3 c, float s){ float red = smoothstep(0.06, 0.25, c.r - max(c.g, c.b)) * uRedKeep; return max(mix(vec3(lum3(c)), c, mix(s, 1.5, red)), 0.); }
// mip sampling with a tent over the mip's own texel, so glow has no blocks or stair-steps
vec4 smoothLod(sampler2D t, vec2 uv, float lod){
  vec2 px = exp2(max(lod, 0.)) / vec2(textureSize(t, 0)) * 0.5;
  return (textureLod(t, uv + px * vec2(1, 1), lod) + textureLod(t, uv + px * vec2(-1, 1), lod)
        + textureLod(t, uv + px * vec2(1, -1), lod) + textureLod(t, uv + px * vec2(-1, -1), lod)) * 0.25;
}
// the ground: the scene's light, smooth, behind every glyph
vec3 groundAt(vec2 uv){
  vec3 pic = smoothLod(uC, uv, uGLod).rgb;
  vec3 g = min(mix(uGround, sat(pic, uGSat) * uGGain, uGAmt), vec3(1.));
  // dark glow: cast shadow pools under the glyphs as a soft darkening of the ground
  float sh = 1. - smoothLod(uE, uv, uGLod).a;
  return g * mix(vec3(1.), uKey > 0.5 ? vec3(0.62, 0.7, 0.92) : vec3(0.25, 0.3, 0.42), uDarkGlow * sh);
}
float decD(vec4 d){ return d.r + d.g / 255.; }
`;

const V2_CELL_FS = `#version 300 es
precision highp float; precision highp int;
${V2_COMMON}
uniform sampler2D uGD, uLvl;
uniform int uN, uPass, uBigMask, uFineMask, uNGlyph;
uniform ivec2 uGridL, uCamC; uniform int uSS;
uniform float uFill, uFloor, uHero, uQuarter, uLines, uHeroSurf, uOutline;
uniform int uOutMask; uniform vec4 uReveal; uniform float uRevealQ;
uniform float uTime, uGamma, uScale, uEnh, uCut, uAOK, uEdgeK, uShadowK, uMinTone, uDeep, uFgGain, uInkK, uMinC, uPaperHi, uAutoFine, uBigThr, uJit, uPalK, uFogFine, uSplit, uMark, uDither, uVoidK, uVoidFill;
layout(location=0) out vec4 oA; layout(location=1) out vec4 oB; layout(location=2) out vec4 oC;
${MAT_GLSL}
${GLSL_NOISE}
bool isLit(int m){ return m == M_FIRE || m == M_SPARK || m == M_GLASS || m == M_PAPER || m == M_RUNE || m == M_GOLD || m == M_FLOWER || m == M_LILY || m == M_GHOST; }
int ch(int c){ return c - 32; }
void main(){
  ivec2 ci = ivec2(gl_FragCoord.xy);
  // only work on cells the level map actually uses at this size (most of the half- and quarter-size
  // grids, and much of the double-size one, are never shown); the composite skips them too
  if (uPass == 1) {
    bool use;
    if (uN * 4 <= uSS) use = texelFetch(uLvl, ci / 4, 0).b > 0.5;                 // quarter: the player only
    else if (uN * 2 <= uSS) { vec4 l = texelFetch(uLvl, ci / 2, 0); use = l.r > 0.75 && l.b < 0.5; }
    else if (uN == uSS) { vec4 l = texelFetch(uLvl, ci, 0); use = l.r <= 0.75; }
    else { use = true; for (int k = 0; k < 4; k++) if (texelFetch(uLvl, ci * 2 + ivec2(k & 1, k >> 1), 0).r > 0.25) use = false; }
    if (!use) { oA = vec4(0); oB = vec4(0.5, 0.5, 0., 1.); oC = vec4(0); return; }
  }
  ivec2 gs = textureSize(uD, 0);
  ivec2 b = ivec2(ci.x * uN, (uGridL.y - 1 - ci.y) * uN);
  float step_ = float(uN) / 4., lod = max(log2(step_), 0.);
  float tl[16]; float te[16]; vec3 tc[16]; float td[16], tn[16];
  float dmin = 9., lmin = 9., lmax = 0., fine = 0., emax = 0.; int m = 0; float sway = .5, fog = 0., sun = 1.; vec4 dir = vec4(0);
  vec3 avg = vec3(0), front = vec3(0); int mats = 0; float fogAvg = 0., heroN = 0.;
  for (int k = 0; k < 16; k++) {
    vec2 tp = vec2(b) + (vec2(float(k & 3), float(k >> 2)) + 0.5) * step_;
    ivec2 ti = clamp(ivec2(tp), ivec2(0), gs - 1);
    vec4 C = textureLod(uC, tp / vec2(gs), lod), D = texelFetch(uD, ti, 0), S = texelFetch(uS, ti, 0);
    float d = decD(D);
    // an edge: this spot sits just behind a nearer neighbour
    float e = 0., ne = 0.;
    for (int j = 0; j < 4; j++) {
      ivec2 o = ivec2(j == 0 ? 1 : j == 1 ? -1 : 0, j == 2 ? 1 : j == 3 ? -1 : 0) * int(max(step_, 1.));
      float dn = decD(texelFetch(uD, clamp(ti + o, ivec2(0), gs - 1), 0));
      e = max(e, smoothstep(0.004, 0.03, d - dn));
      ne = max(ne, smoothstep(0.004, 0.03, dn - d));   // ...or in front of a farther one: a silhouette
    }
    te[k] = e; emax = max(emax, e); td[k] = d; tn[k] = ne;
    tc[k] = C.rgb; float l = lum3(sat(C.rgb, uSat)); tl[k] = l; lmin = min(lmin, l); lmax = max(lmax, l);
    avg += C.rgb; fine = max(fine, S.w); fogAvg += D.a; heroN += S.w > 0.9 ? 1. : 0.;
    int mk = int(texelFetch(uC, ti, 0).a * 255. + .5); mats |= (1 << mk);
    if (d < dmin) { dmin = d; front = C.rgb; m = mk; sway = D.b; fog = D.a; dir = S; sun = texelFetch(uE, ti, 0).a; }
  }
  avg /= 16.; fogAvg /= 16.;
  vec2 uvc = (vec2(b) + float(uN) * 0.5) / vec2(gs);

  if (uPass == 0) {
    // ---- level: 1 = split into half-size glyphs, 0 = may merge into a double-size glyph
    float detail = (lmax - lmin) + emax * 0.25;
    float lv = 0.5;
    // flowers stay at full glyph size: they are the bold marks of the scene
    if (m == M_FLOWER || m == M_LILY) lv = 0.5;
    else if (fine > 0.5 || ((uFineMask >> m) & 1) == 1) lv = 1.;
    else if (uAutoFine > 0. && detail * (1. - fogAvg * uFogFine) > uAutoFine) lv = 1.;
    else if (uBigThr > 0. && detail < uBigThr && ((uBigMask >> m) & 1) == 1 && (mats & ~uBigMask) == 0) lv = 0.;
    // the player's cells drop to quarter-size glyphs: dense, fine marks like a figure drawn in stipple
    float heroLv = (heroN > 3.5 && uQuarter > 0.5) ? 1. : 0.;
    // the lamp reveals the world: close to it every cell drops to half-size glyphs, and in its heart to
    // quarter-size (flowers keep their bold marks). Beyond its reach the world keeps its coarser grain.
    if (uReveal.z > 0. && heroN < 0.5 && m != M_VOID) {
      vec2 rq = (vec2(ci) + 0.5 - uReveal.xy) / uReveal.zw;
      // trees stand up out of the ground: their reach goes higher up the screen than the ground's
      bool tall = m == M_BARK || m == M_BRUSH || m == M_LEAF;
      if (tall && rq.y < 0.) rq.y *= 0.4;
      // a soft, ragged edge: a wide per-cell dither (keyed to the world, so it holds still)
      // half-size cells thin out gradually from the middle to well past the rim, so there is no line to see
      float rd = length(rq), hr = hash12(vec2(ci + ivec2(uCamC.x, -uCamC.y)));
      if (hr > smoothstep(0.35, 1.25, rd)) lv = 1.;
      // quarter-size only where there is detail to draw (edges, stones, planks), never on an even patch
      bool bold = m == M_FLOWER || m == M_LILY || m == M_GRASS;
      // (Fengyou: the heart was too much; quarter-size is off unless asked for, ?revealQ=)
      if (rd < uRevealQ && !bold && detail > uAutoFine * 1.5) heroLv = 1.;
    }
    if (heroLv > 0.5) lv = 1.;
    oA = vec4(lv, detail, heroLv, 1); oB = vec4(0); oC = vec4(0);
    return;
  }

  // the player is drawn by its own surface glyphs (V2_SURF): the grid leaves its cells empty
  if (uHeroSurf > 0.5 && heroN > 4.5) { oA = vec4(0); oB = vec4(0.5, 0.5, 0., 1.); oC = vec4(0); return; }
  // per-cell randomness is keyed to the world, not the screen, so a moving camera does not reshuffle it
  vec2 wc = vec2(ci + ivec2(uCamC.x, -uCamC.y) * uSS / uN) + float(uN) * 37.1;
  float h = hash12(wc), h2 = hash12(wc + 31.7);
  bool lit = isLit(m);

  // ---- two tones per cell: split the 16 spots into a light and a dark group
  float thr = (lmin + lmax) * 0.5, contrast = lmax - lmin;
  // the player (fine-detail zones, in the game): split tones sooner, cut contours deeper and keep the
  // shape sharper, so small features (eyes, ribs, a tassel, a sash) survive at half glyph size
  float hk = heroN > 0.5 ? uHero : 0.;
  // a cell on the player's silhouette (part player, part world)
  float rim = (heroN > 0.5 && heroN < 15.5) ? uHero : 0.;
  float two = smoothstep(uSplit * (1. - 0.6 * hk), uSplit * (2.5 - 1.5 * hk), contrast);
  vec3 cL = vec3(0), cD = vec3(0); float wL = 0., wD = 0.; float sk[16];
  for (int k = 0; k < 16; k++) {
    float s = smoothstep(thr - 0.03, thr + 0.03, tl[k]); sk[k] = s;
    cL += tc[k] * s; wL += s; cD += tc[k] * (1. - s); wD += 1. - s;
  }
  cL = wL > 0.01 ? cL / wL : avg; cD = wD > 0.01 ? cD / wD : avg;
  float la = clamp(lum3(sat(avg, uSat)), 0., 1.);
  // key 0: bright glyphs on a dark ground. key 1: ink on paper. key 2: a toned ground, where
  // surfaces brighter than the ground get light glyphs and darker ones get ink, so nothing is left bare
  float gref = lum3(uGround);
  bool dk = uKey < 0.5 || (uKey > 1.5 && la > gref);

  // ---- ink wanted at each of 16 spots, then pooled into the 2x3 shape
  float T[6]; for (int z = 0; z < 6; z++) T[z] = 0.;
  float shd = (lit || m == M_VOID) ? 0. : (1. - sun) * uShadowK;
  float tone;
  if (dk) tone = pow(uKey > 1.5 ? smoothstep(gref - 0.12, 0.92, la) : la, uGamma) * uScale * (1. - 0.55 * shd);
  else tone = min(1., uScale * pow(smoothstep(uKey > 1.5 ? gref + 0.12 : uPaperHi, 0.08, la), uGamma) + 0.45 * shd * smoothstep(1.0, 0.5, la));
  if (m == M_VOID) tone *= uVoidK;
  // every surface is drawn: even the palest or dimmest one keeps a light mark
  else tone = max(tone, uMinTone);
  for (int k = 0; k < 16; k++) {
    float t;
    if (dk) { t = mix(tone, sk[k] * max(tone, uMark), two); t *= 1. - min(1., uAOK * (1. + 0.8 * hk)) * te[k]; }
    else { t = mix(tone, (1. - sk[k]) * max(tone, uMark), two); t = max(t, uEdgeK * te[k]); }
    int col = (k & 3) >> 1, row = 3 - (k >> 2);       // row 0 = top of the cell
    // 4 sample rows -> 3 shape rows: the middle rows count for both neighbours
    if (row == 0) T[col] += t * 0.5;
    else if (row == 1) { T[col] += t * 0.25; T[2 + col] += t * 0.25; }
    else if (row == 2) { T[2 + col] += t * 0.25; T[4 + col] += t * 0.25; }
    else T[4 + col] += t * 0.5;
  }
  float tmax = 0., tavg = 0.;
  for (int z = 0; z < 6; z++) { T[z] /= 1.5; tmax = max(tmax, T[z]); tavg += T[z] / 6.; }
  // sharpen the shape: keep the strongest zone, push the weak ones down
  for (int z = 0; z < 6; z++) T[z] = clamp(tmax * pow(T[z] / max(tmax, 1e-4), uEnh * (1. + 0.5 * hk)) + (h - 0.5) * 0.07 * (1. - hk), 0., 1.);

  // the mark takes the colour of its own group, the ground the colour of the other
  vec3 markC = dk ? cL : cD, restC = dk ? cD : cL;
  vec3 col = mix(mix(avg, front, 0.6), markC, two);
  vec3 bgc = mix(avg, restC, two);
  bool bloomM = (m == M_FLOWER || m == M_LILY);
  if (bloomM) { col = front; bgc = mix(avg, front, 0.45); }
  float lumc = lum3(sat(col, uSat));
  int g = 0; // space
  int row = m;
  if (fog > 0.55 && m != M_SPARK && m != M_FIRE && m != M_FLOWER && h2 < (fog - 0.55) * 2.4) row = M_VOID;
  bool fixedPick = false;
  if (dir.y > 0.5 && m != M_FLOWER) {
    // brush strokes follow the surface (tiles, blades, needles, planks)
    float jit = (m == M_GRASS) ? (h - 0.5) * 0.05 : (m == M_BRUSH ? (h - 0.5) * 0.08 : 0.);
    float th = fract(dir.x + jit + 1.) * 3.14159265;
    int sg = (th < 0.52 || th > 2.62) ? ch(45) : (th < 1.31 ? ch(47) : (th < 1.83 ? ch(124) : ch(92)));
    bool line = dir.z > 0.5;
    // free line strokes (codes 200+: a thin line at one of 32 angles, longer than the cell) draw blades and needles
    // each blade leans its own way, and some cells keep only a fleck, so blades stand apart on the dark
    int ln = 200 + int(fract((th + (h - 0.5) * 0.9) / 3.14159265) * 32.) % 32;
    if (h2 > (uLines > 0.5 ? 0.88 : 0.7)) ln = ch(int[4](39, 44, 96, 46)[int(h * 3.99)]);
    // where grass meets a path or a stone, it thins out into stray blades and flecks
    bool edgeG = uLines > 0.5 && m == M_GRASS && (mats & ~(1 << M_GRASS)) != 0 && h > 0.45;
    if (edgeG) ln = ch(int[4](39, 44, 96, 46)[int(h2 * 3.99)]);
    if (m == M_GRASS) { g = (line || uLines > 0.5) && tavg > 0.03 + 0.05 * h ? (uLines > 0.5 ? ln : sg) : (tavg > 0.03 ? ch(int[6](44, 39, 46, 59, 58, 96)[int(h2 * 5.99)]) : 0); fixedPick = true; }
    else if (m == M_ROOF) { g = line ? (tavg > 0.05 ? sg : ch(46)) : (tavg > 0.03 ? ch(int[4](46, 58, 39, 45)[int(h2 * 3.99)]) : 0); fixedPick = true; }
    // foliage: needle lines (codes 164-195): like grass blades, without the short under-layer or seed heads
    else if (m == M_BRUSH) { g = line ? (uLines > 0.5 ? (ln >= 200 ? ln - 36 : ln) : sg) : 0; fixedPick = true; }
    // planks: long grain strokes along the board
    else if (line && m == M_PLANK && uLines > 0.5 && ln >= 200) { g = ln; fixedPick = true; }
    else if (line && tmax - tavg < 0.2) { g = sg; fixedPick = true; }
  }
  if (m == M_FLOWER) { g = ch(int[7](42, 111, 64, 37, 38, 43, 118)[int(sway * 6.99)]); fixedPick = true; }
  if (m == M_LILY) { g = ch(int[4](111, 79, 48, 64)[int(h * 3.99)]); fixedPick = true; }
  if (m == M_RUNE) { g = ch(int[8](89, 88, 62, 60, 125, 123, 55, 70)[int(h * 7.99)]); fixedPick = true; }
  if (m == M_WATER) {
    float w = sin(wc.x * 0.55 + uTime * 1.2 + sin(wc.y * 1.1 + uTime * 0.7) * 1.5);
    for (int z = 0; z < 6; z++) T[z] = clamp(T[z] + 0.12 + w * 0.12, 0., 1.);
    if (lumc > 0.42 && dk) { g = ch(int[3](42, 43, 39)[int(h * 2.99)]); fixedPick = true; }
  }
  // outlines: where a solid thing stands in front of what is behind it, a line of glyphs runs along its
  // border, each nudged off the grid onto the edge, so lanterns and the bridge stand out from the dark
  bool outl = false; vec2 outOff = vec2(0);
  if (uOutline > 0. && ((uOutMask >> m) & 1) == 1 && heroN < 0.5) {
    float nw_ = 0.; vec2 pc = vec2(0), gd = vec2(0); float dm = 0.;
    for (int k = 0; k < 16; k++) dm += td[k] / 16.;
    for (int k = 0; k < 16; k++) {
      vec2 sp = vec2((float(k & 3) + 0.5) / 4., 1. - (float(k >> 2) + 0.5) / 4.);   // x right, y down
      float wn = tn[k] * step(td[k], dm + 0.002);
      nw_ += wn; pc += sp * wn;
      gd += (sp - 0.5) * (td[k] - dm);
    }
    if (nw_ > 1.5 && length(gd) > 1e-5) {
      pc /= nw_;
      float an = atan(gd.y, gd.x) + 1.5708;                  // the edge runs across the depth slope
      float th = mod(an, 3.14159265);                         // screen angle, y down
      g = (th < 0.39 || th > 2.75) ? ch(45) : (th < 1.18 ? ch(92) : (th < 1.96 ? ch(124) : ch(47)));
      // a flat top or bottom edge sits low in its cell: an underscore reads as a ledge
      if (g == ch(45) && pc.y > 0.62) g = ch(95);
      outOff = clamp(pc - 0.5, vec2(-0.42), vec2(0.42)) * vec2(1., 0.9);
      outl = true; fixedPick = true;
    }
  }
  // stone: now and then a thin dark crack across the face (codes 132-163)
  if (uLines > 0.5 && m == M_STONE && !fixedPick && h2 > 0.9 && tavg > 0.08 && te[5] < 0.5) { g = 132 + int(h * 31.99); fixedPick = true; }
  if (!fixedPick) {
    float best = 1e9;
    float shapeK = smoothstep(0.03, 0.14, tmax - tavg);
    float tflat = clamp(tavg + (h - 0.5) * uDither, 0., 1.);
    float cut = dk ? uCut * (0.5 + h2) : uCut;
    bool empty = (dk) ? (!lit && lumc < cut) : (tmax < cut);
    if (!empty) for (int i = 1; i < uNGlyph; i++) {
      vec4 a = texelFetch(uGD, ivec2(i, 0), 0), c2 = texelFetch(uGD, ivec2(i, 1), 0);
      float pal = texelFetch(uGD, ivec2(i, 2 + row), 0).r;
      // zones are stored row-major: 0,1 top / 2,3 middle / 4,5 bottom
      float e = 0.;
      e += (T[0] - a.r) * (T[0] - a.r) + (T[1] - a.g) * (T[1] - a.g) + (T[2] - a.b) * (T[2] - a.b);
      e += (T[3] - c2.r) * (T[3] - c2.r) + (T[4] - c2.g) * (T[4] - c2.g) + (T[5] - c2.b) * (T[5] - c2.b);
      // an even cell has no shape to match: pick along the palette's density ramp instead
      e = mix(6. * (tflat - a.a) * (tflat - a.a), e, shapeK);
      e += (1. - pal) * (1. - pal) * uPalK * mix(6., 1., shapeK) + hash12(wc + float(i) * 3.7) * 0.004;
      if (e < best) { best = e; g = i; }
    }
  }
  if (m == M_EYE) g = !dk ? ch(64) : 0;
  // open sky and mist stay mostly empty: a few faint marks, never a wall of text
  if (m == M_VOID && h2 > uVoidFill) g = 0;
  // Fengyou's rule: every cell carries a glyph. A cell left empty above gets the faintest mark,
  // a dim stipple a step off its ground, so no patch of the picture is glow alone.
  if (g == 0 && uFill > 0.5) g = uN > uSS ? ch(int[5](58, 45, 126, 61, 59)[int(h2 * 4.99)])   // a double-size cell needs a mark that spans it
                                          : ch(int[6](46, 96, 39, 44, 46, 58)[int(h2 * 5.99)]);

  // ---- colours: the ground has the light, the glyph has the colour, a clear step away from the ground
  vec3 fg, bg;
  if (dk) {
    // things that give off light warm their own ground, like a glow sitting right behind them
    if (lit && !bloomM) bgc = mix(bgc, col, 0.6);
    bg = mix(uGround, sat(bgc, uGSat) * uGGain, min(1., uGAmt * (lit && !bloomM ? 1.5 : (bloomM ? 0.7 : 1.))));
    float bl = lum3(bg);
    vec3 cc = sat(col, uSat);
    fg = cc * uFgGain * (0.55 + 0.45 * smoothstep(0.02, 0.35, lumc));
    if (lit) fg *= 1.3;
    if (m == M_FIRE || m == M_GLASS || m == M_PAPER || m == M_SPARK) fg = mix(fg, vec3(max(fg.r, max(fg.g, fg.b))), 0.2);
    fg *= mix(1., 0.42, shd); fg *= mix(vec3(1.), vec3(0.75, 0.87, 1.15), shd);
    fg /= max(1., max(fg.r, max(fg.g, fg.b)) * 0.95);
    // ...and never so close to the ground that the cell reads as glow alone
    float need = bl + max(uMinC * (1. - 0.6 * shd), uFloor), fl = lum3(fg);
    if (fl < need) fg = fl > 0.02 ? fg * min(need / fl, 3.) : fg + (need - fl);
    if (lum3(fg) < need) fg += need - lum3(fg);
    // the player reads first: richer colour, and a dark rim of ground around its silhouette
    if (hk > 0.) { fg = min(sat(fg, 1. + 0.35 * hk) * (1. + 0.15 * hk), vec3(1.)); }
    // an outline catches the light like a rim: brighter than the face it borders
    if (outl) fg = fg * (1. + uOutline) + uOutline * 0.08;
    fg = min(fg, vec3(1.));
  } else {
    bg = mix(uGround, sat(bgc, uGSat) * uGGain, uGAmt);
    bg = min(bg, vec3(1.));
    float bl = lum3(bg);
    // ink keeps the hue and deepens it: thin strokes need more colour than the surface they stand for
    vec3 cc = sat(col / uWB, uSat * 1.5);
    float mx = max(cc.r, max(cc.g, cc.b));
    fg = cc / max(mx, 0.05) * min(mx, 1.);
    fg = mix(fg, fg * fg * (0.6 + 0.4 * fg), uDeep * (m == M_SKIN ? 0.25 : 1.)) * uInkK;
    fg = mix(fg, fg * vec3(0.55, 0.68, 1.3), shd * 0.6);
    float cap = max(bl - max(uMinC, uFloor), 0.03), fl = lum3(fg);
    if (fl > cap) fg *= cap / fl;
    if (lit) fg = mix(fg, cc, 0.5);
  }
  // sub-cell offset: organic things leave the grid a little, and lean with the wind
  vec2 off = vec2(0);
  if (uJit > 0. && (m == M_GRASS || m == M_LEAF || m == M_BRUSH || m == M_FLOWER || m == M_MOSS || m == M_SPARK || m == M_CLOUD || m == M_LILY)) {
    off = (vec2(h, h2) - 0.5) * uJit;
    if (m == M_GRASS || m == M_FLOWER || m == M_LEAF) off.x += (sway - 0.5) * uJit * 0.8;
  }
  if (outl) off = outOff;
  oA = vec4(fg, float(g) / 255.);
  oB = vec4(off * 0.5 + 0.5, lit ? 1. : 0., 1. - 0.5 * rim);   // a < 1: on the player's rim
  oC = vec4(bg, two);
}`;

// Resolve each base cell's glyph size once per frame, so the composite reads one texel per neighbour.
const V2_RESOLVE_FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uLvl;
out vec4 o;
// 0 = double-size, 1 = base, 2 = half-size, 3 = quarter-size (the player)
int levelAt(ivec2 ci){
  vec4 lv = texelFetch(uLvl, ci, 0);
  if (lv.b > 0.5) return 3;
  float v = lv.r;
  if (v > 0.75) return 2;
  if (v > 0.25) return 1;
  ivec2 b = (ci / 2) * 2;
  for (int k = 0; k < 4; k++) if (texelFetch(uLvl, b + ivec2(k & 1, k >> 1), 0).r > 0.25) return 1;
  return 0;
}
void main(){ o = vec4(float(levelAt(ivec2(gl_FragCoord.xy))) / 255., 0., 0., 1.); }`;

// The light behind the glyphs: the ground wash (with sun bloom) and the bloom of emitters, at half-cell resolution.
const V2_WASH_FS = `#version 300 es
precision highp float; precision highp int;
${V2_COMMON}
uniform vec2 uWashRes; uniform float uSunBloom;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){
  vec2 suv = gl_FragCoord.xy / uWashRes;
  vec3 bg = groundAt(suv);
  vec3 wide = smoothLod(uC, suv, uGLod + 2.5).rgb;
  bg += max(wide - 0.6, 0.) * uSunBloom;
  vec3 glow = smoothLod(uE, suv, 3.).rgb * 0.18 + smoothLod(uE, suv, 4.5).rgb * 0.22 + smoothLod(uE, suv, 6.).rgb * 0.3;
  o0 = vec4(bg, 1.); o1 = vec4(sat(glow, max(uSat, 1.)), 1.);
}`;

const V2_COMP_FS = `#version 300 es
precision highp float; precision highp int;
${V2_COMMON}
uniform sampler2D uLvl, uA0, uB0, uA1, uB1, uA2, uB2, uA3, uB3, uAt0, uAt1, uAt2, uWash0, uWash1;
uniform float uSoft, uCrisp, uPack, uRim, uLineLen, uBladeK;
uniform vec2 uRes, uCell, uGrid, uOff, uCamCw;
uniform float uWorldK, uRaw, uHalo, uGlow, uBloomBg, uVignette, uSunBloom, uGrain, uTime;
out vec4 o;
${GLSL_NOISE}
// 0 = double-size, 1 = base, 2 = half-size, 3 = quarter-size (the player); resolved once per cell in V2_RESOLVE_FS
int levelAt(ivec2 ci){
  ivec2 g = ivec2(uGrid);
  if (ci.x < 0 || ci.y < 0 || ci.x >= g.x || ci.y >= g.y) return 1;
  return int(texelFetch(uLvl, ci, 0).r * 255. + 0.5);
}
void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 c = (p + uOff - uRes * 0.5) / uCell + uGrid * 0.5;
  vec2 suv = vec2(c.x, uGrid.y - c.y) / uGrid;
  if (uRaw > 0.5) { o = vec4(textureLod(uC, suv, 0.).rgb, 1.); return; }
  ivec2 ci = ivec2(floor(c));
  int L = levelAt(ci);
  float sc = L == 0 ? 0.5 : (L == 1 ? 1. : (L == 2 ? 2. : 4.));
  vec2 cl = c * sc; ivec2 idx = ivec2(floor(cl));
  ivec2 gl = ivec2(uGrid * sc);
  float a = 0., halo = 0.; vec3 fg = vec3(0), hcol = vec3(0); float litK = 0.;
  // 3 x 5 neighbours: glyphs reach one cell around; blades (lines) reach two rows up and down
  for (int k = 0; k < 15; k++) {
    ivec2 n = idx + ivec2(k % 3 - 1, k / 3 - 2);
    bool far_ = k < 3 || k >= 12;
    if (n.x < 0 || n.y < 0 || n.x >= gl.x || n.y >= gl.y) continue;
    ivec2 nb = L == 0 ? n * 2 : (L == 1 ? n : (L == 2 ? n / 2 : n / 4));
    if (levelAt(nb) != L) continue;
    // the glyph first; its offsets only once we know it draws here
    vec4 A;
    if (L == 1) A = texelFetch(uA1, n, 0); else if (L == 2) A = texelFetch(uA2, n, 0); else if (L == 0) A = texelFetch(uA0, n, 0); else A = texelFetch(uA3, n, 0);
    int g = int(A.a * 255. + 0.5);
    if (g == 0 || (far_ && g < 164)) continue;
    vec4 B;
    if (L == 1) B = texelFetch(uB1, n, 0); else if (L == 2) B = texelFetch(uB2, n, 0); else if (L == 0) B = texelFetch(uB0, n, 0); else B = texelFetch(uB3, n, 0);
    vec2 off = (B.rg - 0.5) * 2.;
    vec2 cs = uCell / sc;
    if (g >= 132 && g < 164) {
      // a thin dark crack across a stone face (codes 132-163)
      float th = float(g - 132) / 32. * 3.14159265;
      vec2 d = vec2(cos(th), -sin(th));
      vec2 q = (cl - (vec2(n) + off) - 0.5) * cs;
      float hl = cs.y * (0.25 + 0.2 * hash12(vec2(n) * 1.3 + 7.7));
      float t = clamp(dot(q, d), -hl, hl), dist = length(q - d * t);
      float sa = (1. - smoothstep(-0.05, 0.95, dist)) * 0.8;
      if (sa > a) { a = sa; fg = A.rgb * 0.3; }
      continue;
    }
    if (g >= 164) {
      // free line strokes: thin, longer than their cell, each at its own angle (grass blades, pine needles).
      // Each cell throws two blades of different length, lean and shade, so a field is a dense tangle.
      bool needle = g < 200;
      float th0 = float(g - (needle ? 164 : 200)) / 32. * 3.14159265;
      vec2 nw = vec2(n) + vec2(uCamCw.x, -uCamCw.y) * sc;                       // world-keyed, so blades keep still as the view moves
      for (int b = 0; b < 3; b++) {
        float hb = hash12(nw * 1.7 + 3.1 + float(b) * 17.3), hc = hash12(nw * 2.3 + 9.7 + float(b) * 5.1);
        // b == 2: a third, short blade fills the lower layer
        if (needle && b == 2) break;   // foliage keeps its two long needles; the short third blade is for grass
        if (far_ && b > 0) break;      // only the long first blade reaches two rows away
        float th = th0 + (b == 0 ? 0. : (hb - 0.5) * 0.7);
        vec2 d = vec2(cos(th), -sin(th));
        vec2 q = (cl - (vec2(n) + off) - 0.5 - (b == 0 ? vec2(0) : vec2(hc - 0.5, hb - 0.5) * 0.8)) * cs;
        float hl = cs.y * (b == 0 ? 0.7 + 0.8 * hb : (b == 1 ? 0.45 + 0.6 * hc : 0.22 + 0.25 * hc)) * uLineLen;
        float t = clamp(dot(q, d), -hl, hl), dist = length(q - d * t);
        float w = max(0.42, cs.x * 0.065);
        // blades thin and fade toward their tips
        float tip = 1. - abs(t) / hl;
        float sa = (1. - smoothstep(w - 0.5, w + 0.5, dist)) * (0.55 + 0.45 * tip);
        vec3 bc = pow(A.rgb, vec3(0.85)) * (b == 0 ? 1.0 + 0.4 * hc : 0.7 + 0.35 * hb);   // thin lines carry more light
        bc = mix(bc, bc.gbr * vec3(0.9, 1.05, 0.8), (b == 1 && hc > 0.75) ? 0.35 : 0.);   // now and then a blade of another green
        if (b == 2) bc *= 0.95;
        bc *= uBladeK;   // a touch darker than the surface colour (Fengyou: barely perceptible)
        if (L >= 2) bc *= 0.72;   // finer cells throw more blades: each one dimmer, so a patch keeps its brightness
        if (sa > a) { a = sa; fg = bc; }
        // a seed head now and then at the tip of a tall blade
        if (b == 0 && hc > 0.86 && !needle) {
          vec2 tipP = d * (d.y < 0. ? hl : -hl);
          float sd = length(q - tipP) - 0.9;
          float s2 = 1. - smoothstep(-0.5, 0.6, sd);
          if (s2 > a) { a = s2; fg = mix(A.rgb, vec3(0.85, 0.78, 0.55), 0.35) * uBladeK * 1.15; }
        }
      }
      continue;
    }
    // packed strokes: fine glyphs are drawn larger than their pitch, so neighbours touch and overlap
    vec2 lf = (cl - (vec2(n) + off) - 0.5) / (L >= 2 ? uPack : 1.) + 0.5;
    if (lf.x < 0. || lf.y < 0. || lf.x >= 1. || lf.y >= 1.) continue;
    lf = clamp(lf, vec2(0.5) / cs, 1. - vec2(0.5) / cs);
    vec2 uv = (vec2(float(g % ${V2_COLS}), float(g / ${V2_COLS})) + lf) / vec2(${V2_COLS}., ${V2_ROWS}.);
    vec2 s = L == 0 ? texture(uAt0, uv).rg : (L == 1 ? texture(uAt1, uv).rg : texture(uAt2, uv).rg);   // quarter-size reuses the half-size atlas
    if (s.r > a) { a = s.r; fg = A.rgb * (L >= 2 ? 0.8 : 1.); }   // packed fine glyphs overlap: a little dimmer each
    if (s.g > halo) { halo = s.g; hcol = A.rgb; litK = B.b; }
  }
  // the ground is a smooth wash of the scene's light (the per-cell two-tone ground of round 9 is retired:
  // every view runs soft 1, crisp 0, and the freed texture units carry the player's quarter-size grid)
  // ground and glow come from the wash, worked out once per half cell (V2_WASH_FS), not per pixel
  vec3 bg = texture(uWash0, suv).rgb;
  vec3 glow = texture(uWash1, suv).rgb;
  if (uShow > 1.5) bg = uGround;
  // a dark rim of ground around the player's silhouette, so it reads against a busy world
  float rimK = 2. * (1. - (L == 0 ? texelFetch(uB0, idx, 0).a : (L == 1 ? texelFetch(uB1, idx, 0).a : (L == 2 ? texelFetch(uB2, idx, 0).a : texelFetch(uB3, idx, 0).a))));
  bg = mix(bg, uGround * 0.35, uRim * rimK);
  // sunlight spilling off bright surfaces (day) and bloom off anything that emits (night)

  vec3 outc;
  if (uKey < 0.5 || uKey > 1.5) {
    // each glyph is a small light: a tight halo of its own colour sits behind it
    if (uShow < 1.5) bg += hcol * halo * uHalo * (0.6 + 0.8 * litK);
    if (uShow > 0.5 && uShow < 1.5) a = 0.;
    outc = mix(bg, fg, a);
    outc += glow * uGlow * (uBloomBg + (1. - uBloomBg) * a) * (uShow > 1.5 ? a : 1.);
  } else {
    // ink: a little bleed into the paper around each glyph
    bg = mix(bg, hcol, halo * uHalo * 0.5);
    if (uShow > 0.5 && uShow < 1.5) a = 0.;
    outc = mix(bg, fg, a);
    if (uShow < 1.5) outc += glow * uGlow * (1. - a);
  }
  outc += (hash12(p + fract(uTime) * 13.) - 0.5) * uGrain;
  vec2 vq = p / uRes - 0.5;
  outc *= 1. - uVignette * smoothstep(0.25, 0.85, length(vq * vec2(1.0, 1.15)));
  // reds (the gate's lacquer, the spider lilies) keep their strength: the only colour in 阴间
  float red_ = clamp((outc.r - max(outc.g, outc.b)) * 6., 0., 1.);
  o = vec4(outc * mix(uWorldK, 1.25, red_), 1.);   // the world (not the player's surface glyphs, drawn later) can be dimmed
}`;

// free glyphs: instanced quads anchored in the world, hidden by nearer geometry
const V2_SPRITE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;      // world position
layout(location=1) in vec4 aCol;      // rgb, halo strength
layout(location=2) in vec4 aGS;       // glyph index, size (cells), rotation, additive
uniform mat4 uVP; uniform vec2 uRes, uCell, uGrid, uOff; uniform sampler2D uD; uniform vec3 uCamPos, uCamFwd; uniform float uNear, uFar;
out vec2 vUV; out vec4 vCol; flat out float vG; flat out float vAdd;
void main(){
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vec4 cp = uVP * vec4(aPos, 1.);
  vec2 ndc = cp.xy / cp.w;
  vec2 gridPx = uGrid * uCell;
  vec2 px = ndc * gridPx * 0.5 - uOff * vec2(1, -1); // pixels from screen centre, y up
  vec2 guv = ndc * 0.5 + 0.5;
  vec4 D = texture(uD, guv);
  float sceneD = D.r + D.g / 255.;
  float myD = clamp((dot(aPos - uCamPos, uCamFwd) - uNear) / (uFar - uNear), 0., 1.);
  float vis = (aGS.y < 0. || myD <= sceneD + 0.004) ? 1. : 0.;   // negative size: drawn over everything
  float r = aGS.z; mat2 R = mat2(cos(r), sin(r), -sin(r), cos(r));
  vec2 half_ = uCell * abs(aGS.y) * 1.6;                // room for the halo around the glyph
  vec2 o = R * (q * half_);
  gl_Position = vec4((px + o) / (uRes * 0.5), 0., vis > 0.5 && cp.w > 0. ? 1. : -1.);
  vUV = q * 1.6; vCol = aCol; vG = aGS.x; vAdd = aGS.w;
}`;
const V2_SPRITE_FS = `#version 300 es
precision highp float;
in vec2 vUV; in vec4 vCol; flat in float vG; flat in float vAdd;
uniform sampler2D uAt;
out vec4 o;
void main(){
  vec2 lf = vec2(vUV.x, -vUV.y) * 0.5 + 0.5;
  float a = 0.;
  if (lf.x > 0. && lf.y > 0. && lf.x < 1. && lf.y < 1.) {
    int g = int(vG + .5);
    vec2 uv = (vec2(float(g % ${V2_COLS}), float(g / ${V2_COLS})) + clamp(lf, 0.04, 0.96)) / vec2(${V2_COLS}., ${V2_ROWS}.);
    a = texture(uAt, uv).r;
  }
  float halo = exp(-dot(vUV, vUV) * 2.2) * vCol.a;
  if (vAdd > 0.5) o = vec4(vCol.rgb * (a + halo), 0.);         // light: adds
  else o = vec4(vCol.rgb * a * vCol.a, a * vCol.a);             // ink: covers
}`;

// Surface glyphs: the player is drawn in small glyphs that sit on its own surface, laid out in rows that
// follow its form (rings around the body, lines along a sleeve), so the glyph rows curve with the clothes
// instead of snapping to the screen grid. Each glyph takes the lit colour and depth from the G-buffer, so it
// is shaded like the rest of the world and hidden by anything in front of it (including the player's own arm).
const V2_SURF_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;      // local position on the mesh
layout(location=1) in vec3 aNor;
layout(location=2) in vec2 aH;        // per-glyph hash, glyph scale (finer on faces and hands)
uniform mat4 uVP, uModel; uniform vec2 uRes, uCell, uGrid, uOff, uGlyphPx; uniform sampler2D uD, uC, uS, uE; uniform float uEmitK;
uniform vec3 uCamPos, uCamFwd; uniform float uNear, uFar, uTol, uGain, uInk, uLift, uHaloR;
out vec2 vUV; out vec3 vCol; flat out float vG;
float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
void main(){
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vec3 wp = (uModel * vec4(aPos, 1.)).xyz;
  vec3 n = normalize(mat3(uModel) * aNor);
  vec4 cp = uVP * vec4(wp, 1.);
  vec2 ndc = cp.xy / cp.w;
  vec2 px = ndc * uGrid * uCell * 0.5 - uOff * vec2(1, -1);
  vec2 guv = ndc * 0.5 + 0.5;
  vec4 D = texture(uD, guv);
  float sceneD = D.r + D.g / 255.;
  float myD = clamp((dot(wp - uCamPos, uCamFwd) - uNear) / (uFar - uNear), 0., 1.);
  // visible if it is the nearest surface at its spot (mesh normals are not reliably outward, so no facing test)
  // grazing spots crowd glyphs together at the silhouette and pop in and out as the body moves: skip them
  bool vis = myD <= sceneD + uTol && texture(uS, guv).w > 0.9 && abs(dot(n, uCamFwd)) > 0.2;
  // lift the lit colour: a small glyph covers little of its spot, so it has to carry more light than the
  // surface itself (a gamma lift keeps the dark side readable without flattening the light side)
  // a light must read as a light: its own glow (the emissive buffer) is added to the glyph colour
  vec3 c0 = texture(uC, guv).rgb + texture(uE, guv).rgb * uEmitK;
  vec3 c = pow(max(c0, vec3(0.)), vec3(uLift)) * uGain;
  c = max(mix(vec3(lum(c)), c, 1.45), vec3(0.));          // and keep its colour: the lift alone greys it
  float L = lum(c), h = aH.x;
  // the glyph follows the tone: dots in the dark, dashes in the mids, rings and bars in the light
  int g;
  if (L < 0.14) g = h < 0.7 ? 46 : 44;                  // . ,
  else if (L < 0.3) g = h < 0.75 ? 45 : 46;             // - .
  else if (L < 0.5) g = h < 0.5 ? 61 : 45;              // = -
  else g = h < 0.8 ? 61 : 45;                           // = -
  vec3 cs = mix(vec3(lum(c0)), c0, 1.6);
  // on a light ground the form is drawn by its edges: glyphs darken where the surface turns away
  float fc = abs(dot(n, -uCamFwd));
  vec3 ink = clamp(cs * mix(0.55, 0.95, smoothstep(0.1, 0.5, fc)), 0., 1.);
  if (uInk > 0.5 && fc < 0.3) g = h < 0.5 ? 61 : 111;
  vCol = uInk > 0.5 ? ink : min(c, vec3(1.));
  gl_Position = vec4((px + q * uGlyphPx * 0.5 * max(aH.y, 0.75) * uHaloR) / (uRes * 0.5), 0., vis && cp.w > 0. ? 1. : -1.);
  vUV = q * uHaloR; vG = float(g - 32);
}`;
const V2_SURF_FS = `#version 300 es
precision highp float;
in vec2 vUV; in vec3 vCol; flat in float vG;
uniform sampler2D uAt; uniform float uHaloK;
out vec4 o;
void main(){
  vec2 lf = vec2(vUV.x, -vUV.y) * 0.5 + 0.5;
  int g = int(vG + .5);
  vec2 uv = (vec2(float(g % ${V2_COLS}), float(g / ${V2_COLS})) + clamp(lf, 0.04, 0.96)) / vec2(${V2_COLS}., ${V2_ROWS}.);
  float a = (abs(vUV.x) < 1. && abs(vUV.y) < 1.) ? texture(uAt, uv).r : 0.;
  // the character glows: each glyph adds a soft halo of its own colour (the world around it is dimmed)
  float halo = exp(-dot(vUV, vUV) * 0.9) * uHaloK;
  if (a < 0.02 && halo < 0.004) discard;
  o = vec4(vCol * (a + halo), a);
}`;

// Lay glyph spots on a mesh: rows are cuts by evenly spaced planes (horizontal planes on the sides of a
// shape, depth planes on its top), and along each row a spot sits wherever the row crosses a vertical
// lattice plane. The lattice is fixed in the mesh's own space, so the spots stay put on the body as it moves.
function surfacePoints(data, dy, dz, dx) {
  const out = [], S = STRIDE;
  const P = (i) => [data[i * S], data[i * S + 1], data[i * S + 2]];
  for (let t = 0; t + 2 < data.length / S; t += 3) {
    const v = [P(t), P(t + 1), P(t + 2)], n = [data[t * S + 3], data[t * S + 4], data[t * S + 5]];
    const top = Math.abs(n[1]) > 0.72;
    // the glyphs follow the frequency of the detail: faces, hands and eyes get finer, smaller rows
    const mat = Math.round(data[t * S + 9]), fine = (mat === MAT.SKIN || mat === MAT.EYE || mat === MAT.SPARK) ? 0.6 : 1;
    const ra = top ? 2 : 1, step = (top ? dz : dy) * fine;      // row planes: depth on tops, height on sides
    // along the row, cut by x planes or z planes, whichever the row runs along more
    const ca = top ? 0 : (Math.abs(n[2]) > Math.abs(n[0]) ? 0 : 2);
    const a = v.map((p) => p[ra] / step);
    const lo = Math.ceil(Math.min(...a)), hi = Math.floor(Math.max(...a));
    for (let k = lo; k <= hi; k++) {
      const seg = [];
      for (let e = 0; e < 3; e++) {
        const p = v[e], q = v[(e + 1) % 3], ap = a[e], aq = a[(e + 1) % 3];
        if ((ap - k) * (aq - k) > 0 || ap === aq) continue;
        const f = (k - ap) / (aq - ap);
        seg.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f]);
      }
      if (seg.length < 2) continue;
      const [s0, s1] = seg;
      const off = (k & 1) * 0.5;                                  // alternate rows interleave
      const cx = dx * fine, c0 = s0[ca] / cx - off, c1 = s1[ca] / cx - off;
      if (c0 === c1) continue;
      for (let j = Math.ceil(Math.min(c0, c1)); j <= Math.floor(Math.max(c0, c1)); j++) {
        const f = (j - c0) / (c1 - c0);
        const h = (Math.sin(j * 12.9898 + k * 78.233) * 43758.5453) % 1;
        out.push(s0[0] + (s1[0] - s0[0]) * f, s0[1] + (s1[1] - s0[1]) * f, s0[2] + (s1[2] - s0[2]) * f, n[0], n[1], n[2], Math.abs(h), fine);
      }
    }
  }
  return new Float32Array(out);
}

Object.assign(AsciiRenderer.prototype, {
  v2Init() {
    const gl = this.gl;
    if (this.v2) return;
    const mkTex = (a) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, a.w, a.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, a.data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    const base = buildAtlasV2(this.cellW, this.cellH, this.font);
    const at = [buildAtlasV2(this.cellW * 2, this.cellH * 2, this.font), base, buildAtlasV2(Math.max(3, Math.round(this.cellW / 2)), Math.max(5, Math.round(this.cellH / 2)), this.font)];
    const gd = glyphShapes(base);
    const gdT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, gdT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gd.w, gd.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, gd.data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const sb = gl.createBuffer(), sv = gl.createVertexArray();
    gl.bindVertexArray(sv); gl.bindBuffer(gl.ARRAY_BUFFER, sb);
    [[0, 3, 0], [1, 4, 12], [2, 4, 28]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 44, o); gl.vertexAttribDivisor(i, 1); });
    gl.bindVertexArray(null);
    this.v2 = {
      at: at.map(mkTex), gd: gdT, cell: this.program(QUAD_VS, V2_CELL_FS), comp: this.program(QUAD_VS, V2_COMP_FS), resolve: this.program(QUAD_VS, V2_RESOLVE_FS), washP: this.program(QUAD_VS, V2_WASH_FS),
      sprite: this.program(V2_SPRITE_VS, V2_SPRITE_FS), sb, sv, rt: null, surf: this.program(V2_SURF_VS, V2_SURF_FS),
    };
  },
  drawSurfaceGlyphs(cam, o, rs) {
    const gl = this.gl, v = this.v2, c = this.scene.camera;
    const wpp = c.viewH / this.canvas.height;                     // world units per device pixel
    const sp = o.surfPitch || ((o.key ?? 0) > 0.5 ? [0.5, 0.42] : [0.62, 0.48]);                          // spacing in cells: row, along the row
    const rowPx = this.cellH * sp[0], colPx = this.cellW * sp[1];
    const pitch = c.pitch || 0.7;
    const dy = rowPx * wpp / Math.max(0.3, Math.cos(pitch)), dz = rowPx * wpp / Math.max(0.3, Math.sin(pitch)), dx = colPx * wpp;
    const key = [dy, dz, dx].map((x) => x.toFixed(4)).join();
    const pp = v.surf, u = pp.u;
    let used = false;
    for (const a of this.actors || []) {
      if (!a.hero || !a.mesh || a.hidden || !a.mesh.data) continue;
      const m = a.mesh;
      if (m.surfKey !== key) {
        const pts = surfacePoints(m.data, dy, dz, dx);
        if (!m.surfVbo) { m.surfVbo = gl.createBuffer(); m.surfVao = gl.createVertexArray(); }
        gl.bindVertexArray(m.surfVao); gl.bindBuffer(gl.ARRAY_BUFFER, m.surfVbo);
        gl.bufferData(gl.ARRAY_BUFFER, pts, gl.STATIC_DRAW);
        [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([i, nn, off]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, nn, gl.FLOAT, false, 32, off); gl.vertexAttribDivisor(i, 1); });
        gl.bindVertexArray(null);
        m.surfN = pts.length / 8; m.surfKey = key;
      }
      if (!used) {
        used = true;
        gl.useProgram(pp.p);
        gl.uniformMatrix4fv(u.uVP, false, cam.vp);
        gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height); gl.uniform2f(u.uCell, this.cellW, this.cellH); gl.uniform2f(u.uGrid, this.cols, this.rows); gl.uniform2f(u.uOff, rs[0], -rs[1]);
        const gs = o.surfGlyph || [0.58, 0.58];
        gl.uniform2f(u.uGlyphPx, this.cellW * gs[1], this.cellH * gs[0]);
        gl.uniform3fv(u.uCamPos, cam.eye); gl.uniform3fv(u.uCamFwd, cam.f); gl.uniform1f(u.uNear, cam.near); gl.uniform1f(u.uFar, cam.far);
        gl.uniform1f(u.uTol, (o.surfTol ?? 0.07) / (cam.far - cam.near));
        const light = (o.key ?? 0) > 0.5;   // on 天间's light ground the glyphs keep their own colour, saturated, not lifted
        gl.uniform1f(u.uGain, o.surfGain ?? (light ? 1.0 : 1.5)); gl.uniform1f(u.uLift, o.surfLift ?? (light ? 1.0 : 0.42)); gl.uniform1f(u.uInk, light ? 1 : 0);
        const bt = (unit, tex, name) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u[name], unit); };
        bt(0, this.gb.tex[1], 'uD'); bt(1, this.gb.tex[0], 'uC'); bt(2, this.gb.tex[3], 'uS'); bt(3, v.at[2], 'uAt'); bt(4, this.gb.tex[2], 'uE'); gl.uniform1f(u.uEmitK, o.surfEmit ?? 1.2); gl.uniform1f(u.uHaloR, (o.surfHalo ?? 0) > 0 ? 2.4 : 1); gl.uniform1f(u.uHaloK, o.surfHalo ?? 0);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      gl.uniformMatrix4fv(u.uModel, false, a.model);
      gl.bindVertexArray(m.surfVao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, m.surfN);
    }
    if (used) { gl.disable(gl.BLEND); gl.bindVertexArray(null); }
  },
  v2Targets() {
    const gl = this.gl, v = this.v2, key = this.cols + 'x' + this.rows;
    if (v.rtKey === key) return;
    v.rtKey = key;
    const mk = (w, h) => {
      const tex = [this.tex(w, h), this.tex(w, h), this.tex(w, h)], fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      tex.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
      return { fb, tex, w, h };
    };
    v.lvl = mk(this.cols, this.rows); v.lvlR = mk(this.cols, this.rows);
    v.wash = mk(this.cols * 2, this.rows * 2);
    v.wash.tex.forEach((t) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); });
    v.rt = [mk(this.cols / 2, this.rows / 2), mk(this.cols, this.rows), mk(this.cols * 2, this.rows * 2), mk(this.cols * 4, this.rows * 4)];
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  },
  compositeV2(t, cam) {
    const gl = this.gl, e = this.scene.env, o = e.v2;
    this.v2Init(); this.v2Targets();
    const v = this.v2, ss = this.ss;
    const key = o.key ?? 0;
    // where the lamp's reveal lands on the cell grid: its centre and its radii in cells (an ellipse,
    // because the ground is seen at an angle)
    this.revealCells = null;
    if (o.reveal && o.reveal.p) {
      const m = cam.vp, [x, y, z] = o.reveal.p, wq = m[3] * x + m[7] * y + m[11] * z + m[15];
      const nx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / wq, ny = (m[1] * x + m[5] * y + m[9] * z + m[13]) / wq;
      const c = this.scene.camera, wpp = c.viewH / this.canvas.height, R = o.reveal.r || 3;
      this.revealCells = [(nx * 0.5 + 0.5) * this.cols, (0.5 - ny * 0.5) * this.rows, R / (wpp * this.cellW), R * Math.sin(c.pitch) / (wpp * this.cellH)];
    }
    const common = (u, unit0) => {
      const bind = (unit, tex, name) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u[name], unit); };
      bind(0, this.gb.tex[0], 'uC'); bind(1, this.gb.tex[1], 'uD'); bind(2, this.gb.tex[2], 'uE'); bind(3, this.gb.tex[3], 'uS');
      gl.uniform3fv(u.uGround, o.ground || [0.012, 0.012, 0.016]);
      gl.uniform1f(u.uGAmt, o.groundAmt ?? 0.5); gl.uniform1f(u.uGLod, Math.log2(ss) + (o.glowLod ?? 0.5)); gl.uniform1f(u.uDarkGlow, o.darkGlow ?? 0); gl.uniform1f(u.uShow, this.show || 0); gl.uniform3fv(u.uWB, e.wb || [1, 1, 1]);
      gl.uniform1f(u.uGSat, o.groundSat ?? (e.sat ?? 1.3)); gl.uniform1f(u.uGGain, o.groundGain ?? 1);
      gl.uniform1f(u.uSat, e.sat ?? 1.35); gl.uniform1f(u.uRedKeep, e.redKeep ?? 0); gl.uniform1f(u.uKey, key);
      return bind;
    };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.bindVertexArray(this.emptyVao);
    // ---- level + cell passes
    const cp = v.cell, u = cp.u;
    gl.useProgram(cp.p);
    const bind = common(u);
    bind(4, v.gd, 'uGD');
    bind(5, null, 'uLvl');
    gl.uniform1i(u.uNGlyph, V2_CHARS.length); gl.uniform1f(u.uTime, t);
    const cc = this.camCell || [0, 0], rs = this.resid || [0, 0];
    gl.uniform1f(u.uQuarter, o.quarter ? 1 : 0); gl.uniform1f(u.uLines, o.lines ? 1 : 0);
    gl.uniform1f(u.uHeroSurf, o.heroSurf ? 1 : 0);
    gl.uniform1f(u.uOutline, o.outline ?? 0); gl.uniform1i(u.uOutMask, (o.outlineMats || []).reduce((a, k) => a | (1 << MAT[k]), 0));
    gl.uniform4fv(u.uReveal, this.revealCells || [0, 0, 0, 0]); gl.uniform1f(u.uRevealQ, (o.reveal && o.reveal.q) || 0);
    gl.uniform1f(u.uFill, o.fill ?? 1); gl.uniform1f(u.uFloor, o.floor ?? 0.12); gl.uniform1f(u.uHero, o.heroDetail ?? 0);
    gl.uniform2i(u.uCamC, cc[0], cc[1]); gl.uniform1i(u.uSS, ss);
    gl.uniform1f(u.uGamma, o.gamma ?? 0.8); gl.uniform1f(u.uScale, o.density ?? 1); gl.uniform1f(u.uEnh, o.sharpen ?? 1.8);
    gl.uniform1f(u.uCut, o.cut ?? 0.05); gl.uniform1f(u.uAOK, o.ao ?? 0.45); gl.uniform1f(u.uEdgeK, o.edge ?? 0.6);
    gl.uniform1f(u.uShadowK, o.shadow ?? 0); gl.uniform1f(u.uMinTone, o.minTone ?? 0); gl.uniform1f(u.uDeep, o.deep ?? 0); gl.uniform1f(u.uFgGain, o.glyphGain ?? 1.7); gl.uniform1f(u.uInkK, o.ink ?? 0.6);
    gl.uniform1f(u.uMinC, o.contrast ?? 0.1); gl.uniform1f(u.uPaperHi, o.paper ?? 0.8);
    gl.uniform1f(u.uAutoFine, o.autoFine ?? 0); gl.uniform1f(u.uBigThr, o.bigThr ?? 0); gl.uniform1f(u.uFogFine, o.fogFine ?? 1);
    gl.uniform1i(u.uBigMask, (o.bigMats || []).reduce((a, k) => a | (1 << MAT[k]), 0));
    gl.uniform1i(u.uFineMask, (o.fineMats || []).reduce((a, k) => a | (1 << MAT[k]), 0));
    gl.uniform1f(u.uJit, o.jitter ?? 0); gl.uniform1f(u.uPalK, o.palette ?? 1.0);
    gl.uniform1f(u.uDither, o.dither ?? 0.14); gl.uniform1f(u.uVoidK, o.voidK ?? 0.3); gl.uniform1f(u.uVoidFill, o.voidFill ?? 0.22); gl.uniform1f(u.uSplit, o.split ?? 0.07); gl.uniform1f(u.uMark, o.mark ?? 0.8);
    const pass = (rt, n, mode) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fb); gl.viewport(0, 0, rt.w, rt.h);
      gl.uniform1i(u.uN, n); gl.uniform1i(u.uPass, mode); gl.uniform2i(u.uGridL, rt.w, rt.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    pass(v.lvl, ss, 0);
    bind(5, v.lvl.tex[0], 'uLvl');
    pass(v.rt[0], ss * 2, 1); pass(v.rt[1], ss, 1); pass(v.rt[2], ss / 2, 1);
    if (o.quarter || (this.revealCells && o.reveal.q)) pass(v.rt[3], ss / 4, 1);
    bind(5, null, 'uLvl');   // never leave the level map bound while the level pass writes it
    gl.useProgram(v.resolve.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, v.lvl.tex[0]); gl.uniform1i(v.resolve.u.uLvl, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, v.lvlR.fb); gl.viewport(0, 0, this.cols, this.rows);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
    // ---- wash: ground light and bloom, once per half cell
    {
      const w = v.wash, uw = v.washP.u;
      gl.useProgram(v.washP.p); common(uw);
      gl.uniform2f(uw.uWashRes, w.w, w.h); gl.uniform1f(uw.uSunBloom, o.sunBloom ?? 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, w.fb); gl.viewport(0, 0, w.w, w.h);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
    }
    // ---- composite
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const c2 = v.comp, u2 = c2.u;
    gl.useProgram(c2.p);
    const b2 = common(u2);
    b2(4, v.lvlR.tex[0], 'uLvl');
    v.rt.forEach((r, i) => { b2(5 + i * 2, r.tex[0], 'uA' + i); b2(6 + i * 2, r.tex[1], 'uB' + i); });
    v.at.forEach((tx, i) => b2(13 + i, tx, 'uAt' + i));
    b2(1, v.wash.tex[0], 'uWash0'); b2(2, v.wash.tex[1], 'uWash1');   // units 1-2: uD and uE are not used by the composite
    gl.uniform1f(u2.uLineLen, o.lineLen ?? 1); gl.uniform1f(u2.uWorldK, o.worldK ?? 1); gl.uniform1f(u2.uBladeK, o.bladeK ?? 0.82); gl.uniform2f(u2.uCamCw, cc[0], cc[1]);
    gl.uniform1f(u2.uRim, o.rim ?? (key < 0.5 ? 0.5 : 0)); gl.uniform1f(u2.uSoft, o.soft ?? 1); gl.uniform1f(u2.uCrisp, o.crisp ?? 1); gl.uniform1f(u2.uPack, o.pack ?? 1);
    gl.uniform2f(u2.uRes, this.canvas.width, this.canvas.height); gl.uniform2f(u2.uCell, this.cellW, this.cellH); gl.uniform2f(u2.uGrid, this.cols, this.rows);
    gl.uniform2f(u2.uOff, rs[0], -rs[1]);
    gl.uniform1f(u2.uRaw, this.raw ? 1 : 0); gl.uniform1f(u2.uHalo, o.halo ?? 0.25); gl.uniform1f(u2.uGlow, e.glow ?? 1);
    gl.uniform1f(u2.uBloomBg, o.bloomBg ?? 0.6); gl.uniform1f(u2.uVignette, e.vignette ?? 0.45); gl.uniform1f(u2.uSunBloom, o.sunBloom ?? 0);
    gl.uniform1f(u2.uGrain, o.grain ?? 0); gl.uniform1f(u2.uTime, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // ---- the player's surface glyphs
    if (o.heroSurf && !this.raw) this.drawSurfaceGlyphs(cam, o, rs);
    // ---- free glyphs
    let sp = this.scene.sprites && !this.raw ? this.scene.sprites(t) : [];
    if (!this.raw && this.v2Parts) {
      // light particles leave the grid: each is a free glyph with its own halo
      const ex = e.exposure || 1.6, tm = (x) => Math.pow(1 - Math.exp(-x * ex), 1 / 2.2);
      sp = sp.concat(this.v2Parts.map((q) => {
        const c = q.c.map(tm), l = Math.max(...c);
        if (key > 0.5) return { p: q.p, c: o.moteCol || [0.86, 0.42, 0.4], ch: q.ch || (l > 0.6 ? "'" : ','), size: q.size ?? 0.5, halo: Math.min(0.85, l), ink: true, rot: q.p[0] * 3 + t * 0.4 };
        return { p: q.p, c, ch: q.ch || (l > 0.75 ? '*' : l > 0.45 ? '+' : '.'), size: q.size ?? 0.55, halo: q.halo ?? 0.55 };
      }));
    }
    if (sp.length) {
      const arr = new Float32Array(sp.length * 11);
      sp.forEach((s, i) => arr.set([...s.p, ...s.c, s.halo ?? 0.5, V2_CHARS.indexOf(s.ch), (s.size ?? 1) * (s.top ? -1 : 1), s.rot ?? 0, s.ink ? 0 : 1], i * 11));
      const pp = v.sprite, us = pp.u;
      gl.useProgram(pp.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, v.sb); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
      gl.uniformMatrix4fv(us.uVP, false, cam.vp);
      gl.uniform2f(us.uRes, this.canvas.width, this.canvas.height); gl.uniform2f(us.uCell, this.cellW, this.cellH); gl.uniform2f(us.uGrid, this.cols, this.rows); gl.uniform2f(us.uOff, rs[0], -rs[1]);
      gl.uniform3fv(us.uCamPos, cam.eye); gl.uniform3fv(us.uCamFwd, cam.f); gl.uniform1f(us.uNear, cam.near); gl.uniform1f(us.uFar, cam.far);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.gb.tex[1]); gl.uniform1i(us.uD, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, v.at[1]); gl.uniform1i(us.uAt, 1);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(v.sv);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, sp.length);
      gl.disable(gl.BLEND); gl.bindVertexArray(null);
    }
  },
});
