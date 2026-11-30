'use strict';
// Glyph atlas + glyph "palettes" per material.
// Each palette is a string of characters; palettes marked `ramp` are re-sorted by the
// measured ink coverage of the actual font, so brightness -> glyph density is exact.

const GLYPH_SETS = {
  // name: [chars, sortByCoverage]
  GEN: [' .,:;-=+*ox%#&@', true],
  GRASS: ['.,\'`;:!il|', true],
  DIRT: [' .,.:;-~=oc', true],
  WATER: [' .-_~=', true],
  BARK: ['.:!|lI1[]#H', true],
  LEAF: ['.,:;*o%&8@#', true],
  STONE: ['.:-=+*#%&@MW', true],
  FIRE: ['.\'^*vAMW', true],
  CLOTH: ['.:-=+*#%&@', true],
  FUR: [".,'\"~^*wmM", true],
  METAL: ['.:-=+#HM', true],
  SHROOM: ['.,noOQ@', true],
  PAPER: [".:-=+*o", true],
  GHOST: [" .`'-:~+*o", true],
  CLOUD: [' .-:~=+*oO&@', true],
  MIST: ["  .`'-~:", false],
  // fixed-order sets (picked by hash or direction, not brightness)
  FLOWERS: ['*o@%&+v*', false],
  RUNES: ['YX><}{/\\7F#Ψ', false],
  SPARK: ['.+*', false],
  LEAN: ['/\\', false],
  STROKE: ['-/|\\.', false],
  GLINT: ['*+\'', false],
  LILY: ['oO0@', false],
};

function buildGlyphAtlas(cellW, cellH, fontFamily) {
  const all = new Set();
  for (const k in GLYPH_SETS) for (const ch of GLYPH_SETS[k][0]) all.add(ch);
  all.add(' ');
  const chars = [...all];
  const cols = 16, rows = Math.ceil(chars.length / cols);
  const cv = document.createElement('canvas');
  cv.width = cols * cellW; cv.height = rows * cellH;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
  // Fit font so glyph height fills the cell and advance fits the width.
  let size = cellH * 0.92;
  g.font = `${size}px ${fontFamily}`;
  const adv = g.measureText('M').width;
  if (adv > cellW * 0.98) size *= (cellW * 0.98) / adv;
  g.font = `${size}px ${fontFamily}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  const index = new Map();
  chars.forEach((ch, i) => {
    const x = (i % cols) * cellW, y = Math.floor(i / cols) * cellH;
    g.save();
    g.beginPath(); g.rect(x, y, cellW, cellH); g.clip();
    g.fillText(ch, x + cellW / 2, y + cellH * 0.54);
    g.restore();
    index.set(ch, i);
  });
  // Measure coverage
  const img = g.getImageData(0, 0, cv.width, cv.height).data;
  const coverage = new Map();
  chars.forEach((ch, i) => {
    const x0 = (i % cols) * cellW, y0 = Math.floor(i / cols) * cellH;
    let s = 0;
    for (let y = 0; y < cellH; y++) for (let x = 0; x < cellW; x++) s += img[((y0 + y) * cv.width + x0 + x) * 4];
    coverage.set(ch, s / (cellW * cellH * 255));
  });
  return { canvas: cv, cols, rows, index, coverage };
}

// Emit GLSL constant arrays for every palette, using atlas indices.
function glyphTablesGLSL(atlas) {
  let src = '';
  for (const k in GLYPH_SETS) {
    let [chars, sort] = GLYPH_SETS[k];
    let arr = [...chars];
    if (sort) arr.sort((a, b) => atlas.coverage.get(a) - atlas.coverage.get(b));
    const idx = arr.map((c) => atlas.index.get(c));
    src += `const int ${k}_N = ${idx.length};\nconst int ${k}[${idx.length}] = int[${idx.length}](${idx.join(',')});\n`;
  }
  src += `const int G_SPACE = ${atlas.index.get(' ')};\n`;
  src += `const int G_SLASH = ${atlas.index.get('/')};\nconst int G_BSLASH = ${atlas.index.get('\\')};\n`;
  src += `const int G_BAR = ${atlas.index.get('|')};\nconst int G_DASH = ${atlas.index.get('-')};\nconst int G_DOT = ${atlas.index.get('.')};\n`;
  return src;
}
