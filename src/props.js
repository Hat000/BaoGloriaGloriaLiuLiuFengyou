'use strict';
// Reusable set pieces. Every builder draws at the origin; place it with mb.with(M4.translate(...)).

const C = {
  bark: hex('#3a3430'), barkDark: hex('#241f1d'), willow: hex('#3c5a52'), willowDark: hex('#25403b'),
  stone: hex('#6d7078'), stoneDark: hex('#4a4d55'), moss: hex('#3f5a3a'),
  cyanFire: [0.35, 1.0, 0.85], ghostFire: [0.45, 0.95, 1.0], lilyRed: [1.0, 0.08, 0.06],
  lacquer: hex('#5a1712'), roofTile: hex('#2d3038'), paperWarm: [1.0, 0.55, 0.22], paperRed: [1.0, 0.22, 0.12],
  gold: [1.0, 0.78, 0.35], whiteStone: hex('#cfcac0'),
};

// Drooping underworld willow.
function willow(mb, seed, s = 1) {
  const r = rng(seed);
  const top = [r.range(-0.3, 0.3), 2.4 * s, r.range(-0.2, 0.2)];
  mb.tube([0, -0.3, 0], top, 0.32 * s, 0.16 * s, 9, C.bark, MAT.BARK, 0, { rings: 3 });
  // roots
  for (let i = 0; i < 4; i++) {
    const a = r() * TAU;
    mb.tube([0, 0.25, 0], [Math.cos(a) * 0.7 * s, -0.15, Math.sin(a) * 0.7 * s], 0.13 * s, 0.03, 5, C.barkDark, MAT.BARK, 0);
  }
  const branchEnds = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + r() * 0.8;
    const len = r.range(1.0, 1.7) * s;
    const end = [top[0] + Math.cos(a) * len, top[1] + r.range(0.3, 0.9) * s, top[2] + Math.sin(a) * len * 0.8];
    mb.tube(top, end, 0.11 * s, 0.04 * s, 5, C.bark, MAT.BARK, 0.15);
    branchEnds.push(end);
  }
  // canopy core
  mb.blob([top[0], top[1] + 0.65 * s, top[2]], [0.8 * s, 0.35 * s, 0.7 * s], { col: C.willow, mat: MAT.LEAF, aux: 0.4, noise: 0.45, seed, lat: 5, lon: 8 });
  // hanging strands
  for (let i = 0; i < 80; i++) {
    const e = branchEnds[i % branchEnds.length];
    const a = r() * TAU, rad = r.range(0.0, 0.9) * s;
    const st = [e[0] + Math.cos(a) * rad, e[1] - r.range(0, 0.3), e[2] + Math.sin(a) * rad];
    const L = r.range(1.2, 2.6) * s;
    const end = [st[0] + r.range(-0.15, 0.15), Math.max(st[1] - L, 0.35), st[2] + r.range(-0.15, 0.15)];
    const col = V.lerp(C.willow, C.willowDark, r());
    mb.tube(st, end, 0.06 * s, 0.025 * s, 3, col, MAT.LEAF, (p) => clamp((st[1] - p[1]) / L, 0, 1) * 1.4, { rings: 2 });
  }
}

// Bare, twisted dead tree.
function deadTree(mb, seed, s = 1) {
  const r = rng(seed);
  const grow = (p, dir, len, rad, depth) => {
    const end = V.add(p, V.mul(V.norm(dir), len));
    mb.tube(p, end, rad, rad * 0.62, 5, C.barkDark, MAT.BARK, depth > 1 ? 0.2 : 0);
    if (depth >= 4 || rad < 0.025) return;
    const n = depth === 0 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const d = V.add(V.norm(dir), [r.range(-0.9, 0.9), r.range(0.1, 0.6), r.range(-0.6, 0.6)]);
      grow(end, d, len * r.range(0.55, 0.8), rad * 0.62, depth + 1);
    }
  };
  grow([0, -0.2, 0], [r.range(-0.2, 0.2), 1, r.range(-0.1, 0.1)], 1.7 * s, 0.22 * s, 0);
}

// Stone lantern (石灯笼) with a ghost-fire light inside.
function stoneLantern(mb, fireCol, s = 1) {
  mb.box([0, 0.12 * s, 0], [0.55 * s, 0.24 * s, 0.55 * s], C.stoneDark, MAT.STONE);
  mb.tube([0, 0.24 * s, 0], [0, 0.95 * s, 0], 0.13 * s, 0.11 * s, 6, C.stone, MAT.STONE);
  mb.box([0, 1.0 * s, 0], [0.5 * s, 0.1 * s, 0.5 * s], C.stone, MAT.STONE);
  mb.box([0, 1.2 * s, 0], [0.3 * s, 0.3 * s, 0.3 * s], fireCol, MAT.GLASS, 1.4);
  // pillars round the light box
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) mb.box([x * 0.17 * s, 1.2 * s, z * 0.17 * s], [0.06 * s, 0.32 * s, 0.06 * s], C.stoneDark, MAT.STONE);
  // pyramidal cap with upturned corners
  const y0 = 1.37 * s, w = 0.42 * s;
  const apex = [0, 1.72 * s, 0];
  const cs = [[-w, y0 + 0.05 * s, -w], [w, y0 + 0.05 * s, -w], [w, y0 + 0.05 * s, w], [-w, y0 + 0.05 * s, w]];
  for (let i = 0; i < 4; i++) mb.tri(cs[i], apex, cs[(i + 1) % 4], C.stone, MAT.STONE);
  mb.blob([0, 1.78 * s, 0], [0.07 * s, 0.09 * s, 0.07 * s], { col: C.stone, mat: MAT.STONE, lat: 4, lon: 6, noise: 0 });
}

// Curved hip roof with upturned eaves.
function curvedRoof(mb, w, d, h, overhang, col, ridgeCol) {
  const seg = 8;
  const W = w / 2 + overhang, D = d / 2 + overhang;
  const lift = (t) => Math.pow(t, 2.2) * 0.35; // eave upturn at edges
  // four slopes, each a grid from eave (t=0) to ridge (t=1)
  const ridgeHalf = Math.max(W - D, 0.2);
  const pt = (side, u, t) => {
    // side 0: front (+z), 1: back(-z), 2: left(-x), 3: right(+x)
    const y = h * Math.sin(t * Math.PI / 2) * 0.9 + h * 0.1 * t;
    const k = 1 - t;
    if (side < 2) {
      const sz = side === 0 ? 1 : -1;
      const halfLen = lerp(ridgeHalf, W, k);
      const x = lerp(-halfLen, halfLen, u);
      const edge = Math.abs(u - 0.5) * 2;
      return [x, y + lift(edge) * k * 1.4, sz * D * k];
    } else {
      const sx = side === 2 ? -1 : 1;
      const halfLen = D * k;
      const z = lerp(-halfLen, halfLen, u);
      const edge = Math.abs(u - 0.5) * 2;
      return [sx * lerp(ridgeHalf, W, k), y + lift(edge) * k * 1.4, z];
    }
  };
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < seg; i++) for (let j = 0; j < seg; j++) {
      const u0 = i / seg, u1 = (i + 1) / seg, t0 = j / seg, t1 = (j + 1) / seg;
      const a = pt(side, u0, t0), b = pt(side, u1, t0), c = pt(side, u1, t1), e = pt(side, u0, t1);
      const flip = side === 1 || side === 2;
      const cc = (i + j) % 2 ? col : V.mul(col, 0.8);
      if (flip) { mb.tri(a, c, b, cc, MAT.ROOF); mb.tri(a, e, c, cc, MAT.ROOF); }
      else { mb.tri(a, b, c, cc, MAT.ROOF); mb.tri(a, c, e, cc, MAT.ROOF); }
    }
  }
  mb.tube([-ridgeHalf - 0.1, h + 0.02, 0], [ridgeHalf + 0.1, h + 0.02, 0], 0.09, 0.09, 6, ridgeCol || col, MAT.ROOF, 0, { cap: true });
}

// Hanging paper lantern.
function paperLantern(mb, col, s = 1) {
  mb.tube([0, 0.45 * s, 0], [0, 0.32 * s, 0], 0.015, 0.015, 3, C.barkDark, MAT.WOOD);
  mb.box([0, 0.3 * s, 0], [0.2 * s, 0.05 * s, 0.2 * s], C.barkDark, MAT.WOOD);
  mb.blob([0, 0.0, 0], [0.2 * s, 0.28 * s, 0.2 * s], { col, mat: MAT.PAPER, aux: 1.3, noise: 0.02, lat: 6, lon: 8 });
  mb.box([0, -0.3 * s, 0], [0.16 * s, 0.05 * s, 0.16 * s], C.barkDark, MAT.WOOD);
  mb.tube([0, -0.33 * s, 0], [0, -0.55 * s, 0], 0.02, 0.005, 3, [0.6, 0.1, 0.05], MAT.CLOTH, 1);
}

// Spider lily clump (彼岸花): bare stems with curled red crowns.
function spiderLilies(mb, seed, n = 7, spread = 0.5) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r.range(-spread, spread), z = r.range(-spread, spread), h = r.range(0.35, 0.65);
    mb.tube([x, 0, z], [x + r.range(-0.05, 0.05), h, z], 0.018, 0.014, 3, hex('#2f4a22'), MAT.LEAF, 0.6);
    const col = V.lerp(C.lilyRed, [1, 0.25, 0.15], r() * 0.5);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + r() * 0.5;
      const tip = [x + Math.cos(a) * 0.14, h + 0.1 + r.range(-0.02, 0.06), z + Math.sin(a) * 0.14];
      mb.tube([x, h, z], tip, 0.028, 0.01, 3, col, MAT.FLOWER, 0.6);
    }
  }
}

// Simple arched stone bridge along +z, centred at origin.
function archBridge(mb, len, width, rise) {
  const seg = 18;
  const deck = (t) => [0, rise * Math.sin(t * Math.PI), -len / 2 + t * len];
  for (let i = 0; i < seg; i++) {
    const t0 = i / seg, t1 = (i + 1) / seg;
    const a = deck(t0), b = deck(t1);
    const mid = V.lerp(a, b, 0.5);
    const dz = b[2] - a[2], dy = b[1] - a[1];
    const ang = Math.atan2(dy, dz);
    mb.with(M4.chain(M4.translate(mid[0], mid[1], mid[2]), M4.rotX(-ang)), () => {
      const col = i % 2 ? C.stone : V.mul(C.stone, 0.88);
      mb.box([0, -0.12, 0], [width, 0.24, Math.hypot(dz, dy) + 0.02], col, MAT.STONE);
      mb.box([-width / 2 + 0.06, 0.2, 0], [0.12, 0.42, Math.hypot(dz, dy)], C.stoneDark, MAT.STONE);
      mb.box([width / 2 - 0.06, 0.2, 0], [0.12, 0.42, Math.hypot(dz, dy)], C.stoneDark, MAT.STONE);
    });
    if (i % 3 === 0) for (const sx of [-1, 1]) {
      mb.box([sx * (width / 2 - 0.06), a[1] + 0.48, a[2]], [0.18, 0.2, 0.18], C.stone, MAT.STONE);
    }
  }
  // underside arch ring visible above water
  for (const sz of [-1, 1]) {
    const z0 = sz * len * 0.5;
    mb.box([0, -0.3, z0], [width + 0.3, 1.0, 0.8], C.stoneDark, MAT.STONE);
  }
}

// Pailou-style gate (牌坊): two pillars, beams, a curved roof.
function gate(mb, w, h, col) {
  for (const sx of [-1, 1]) {
    mb.tube([sx * w / 2, -0.2, 0], [sx * w / 2, h, 0], 0.2, 0.18, 8, col, MAT.WOOD);
    mb.box([sx * w / 2, 0.15, 0], [0.6, 0.4, 0.6], C.stoneDark, MAT.STONE);
  }
  mb.box([0, h * 0.78, 0], [w + 0.5, 0.25, 0.3], col, MAT.WOOD);
  mb.box([0, h * 0.95, 0], [w + 0.9, 0.3, 0.35], col, MAT.WOOD);
  mb.box([0, h * 0.865, 0.05], [w * 0.45, 0.35, 0.1], hex('#1b1b22'), MAT.METAL);
  mb.with(M4.translate(0, h * 1.02, 0), () => curvedRoof(mb, w + 0.6, 0.9, 0.7, 0.5, C.roofTile, C.roofTile));
}

// Blossoming tree (桃/梅): crooked trunk, pink blossom clouds.
function blossomTree(mb, seed, s = 1, bloom = [1.0, 0.55, 0.68]) {
  const r = rng(seed);
  const tips = [];
  const grow = (p, dir, len, rad, depth) => {
    const end = V.add(p, V.mul(V.norm(dir), len));
    mb.tube(p, end, rad, rad * 0.7, 6, C.barkDark, MAT.BARK, depth > 1 ? 0.15 : 0);
    if (depth >= 3) { tips.push(end); return; }
    for (let i = 0; i < 2 + (depth === 0 ? 1 : 0); i++) {
      const d = V.add(V.norm(dir), [r.range(-1, 1), r.range(0.2, 0.7), r.range(-0.7, 0.7)]);
      grow(end, d, len * r.range(0.6, 0.85), rad * 0.65, depth + 1);
    }
  };
  grow([0, -0.2, 0], [0.25, 1, 0.05], 1.5 * s, 0.24 * s, 0);
  tips.forEach((t, i) => {
    const col = V.lerp(bloom, [1, 0.85, 0.9], r() * 0.5);
    mb.blob(t, [r.range(0.5, 0.8) * s, r.range(0.35, 0.55) * s, r.range(0.5, 0.75) * s], { col, mat: MAT.FLOWER, aux: 0.3, noise: 0.45, seed: seed + i, lat: 5, lon: 8 });
  });
  return tips;
}

// Courtyard house: stone plinth, red-brown timber walls, glowing lattice windows, big curved roof.
function house(mb, w, d) {
  const wall = hex('#4a2219'), timber = hex('#2a1712'), plinth = hex('#5d5a56');
  mb.box([0, 0.2, 0], [w + 0.8, 0.4, d + 0.8], plinth, MAT.STONE);
  for (let i = 0; i < 3; i++) mb.box([0, 0.06 + i * 0.13, d / 2 + 0.55 + (2 - i) * 0.28], [2.2, 0.13, 0.3], plinth, MAT.STONE); // steps
  mb.box([0, 1.6, -0.1], [w, 2.4, d - 0.4], wall, MAT.WOOD);
  // front pillars
  for (let i = 0; i <= 4; i++) mb.tube([-w / 2 + (i * w) / 4, 0.4, d / 2], [-w / 2 + (i * w) / 4, 2.85, d / 2], 0.13, 0.12, 8, hex('#6a2216'), MAT.WOOD);
  mb.box([0, 2.8, d / 2], [w + 0.3, 0.18, 0.2], timber, MAT.WOOD);
  // glowing lattice windows and open door
  const glass = [1.0, 0.62, 0.3];
  for (const x of [-w * 0.33, w * 0.33]) {
    mb.box([x, 1.65, d / 2 - 0.28], [1.1, 1.0, 0.05], glass, MAT.PAPER, 0.9);
    for (let k = -2; k <= 2; k++) mb.box([x + k * 0.22, 1.65, d / 2 - 0.24], [0.04, 1.0, 0.04], timber, MAT.WOOD);
    for (let k = -2; k <= 2; k++) mb.box([x, 1.65 + k * 0.2, d / 2 - 0.24], [1.1, 0.04, 0.04], timber, MAT.WOOD);
  }
  mb.box([0, 1.35, d / 2 - 0.28], [1.2, 1.9, 0.05], [1.0, 0.7, 0.38], MAT.PAPER, 1.3);
  mb.with(M4.translate(0, 2.9, -0.1), () => curvedRoof(mb, w, d - 0.4, 1.6, 0.9, C.roofTile, hex('#1d1f25')));
}

function well(mb) {
  const st = hex('#6a6862');
  mb.tube([0, 0, 0], [0, 0.6, 0], 0.55, 0.55, 12, st, MAT.STONE, 0, { cap: false });
  mb.tube([0, 0.6, 0], [0, 0.66, 0], 0.62, 0.62, 12, V.mul(st, 1.2), MAT.STONE);
  mb.blob([0, 0.5, 0], [0.45, 0.02, 0.45], { col: [0.01, 0.02, 0.03], mat: MAT.WATER, noise: 0, lat: 2, lon: 10 });
  for (const sx of [-1, 1]) mb.box([sx * 0.62, 1.1, 0], [0.1, 1.0, 0.1], C.barkDark, MAT.WOOD);
  mb.box([0, 1.62, 0], [1.5, 0.08, 0.1], C.barkDark, MAT.WOOD);
  mb.tube([0, 1.0, 0], [0, 1.6, 0], 0.01, 0.01, 3, hex('#7a6a50'), MAT.CLOTH);
  mb.box([0, 0.95, 0], [0.18, 0.18, 0.18], hex('#3a2a1c'), MAT.WOOD);
}

function bamboo(mb, seed, n = 9) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r.range(-0.8, 0.8), z = r.range(-0.6, 0.6), h = r.range(3, 4.6);
    const lean = [r.range(-0.3, 0.3), 0, r.range(-0.2, 0.2)];
    let prev = [x, 0, z];
    for (let k = 1; k <= 6; k++) {
      const t = k / 6;
      const p = [x + lean[0] * t * t * h * 0.3, h * t, z + lean[2] * t * t * h * 0.3];
      mb.tube(prev, p, 0.05, 0.045, 5, V.lerp(hex('#3d5a2a'), hex('#5a7a3a'), r()), MAT.BARK, t * 0.8);
      if (k > 2) for (let j = 0; j < 2; j++) {
        const a = r() * TAU;
        mb.tube(p, V.add(p, [Math.cos(a) * 0.5, -0.15, Math.sin(a) * 0.5]), 0.05, 0.01, 3, hex('#2f5a2a'), MAT.LEAF, 1);
      }
      prev = p;
    }
  }
}

// Heavenly pavilion (亭): round stone base, vermilion pillars, gold-trimmed roof.
function pavilion(mb, r0 = 1.4, h = 2.2) {
  const pillar = hex('#b8402a');
  mb.tube([0, -0.4, 0], [0, 0.3, 0], r0 + 0.5, r0 + 0.4, 16, C.whiteStone, MAT.STONE, 0, { cap: true });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU;
    mb.tube([Math.cos(a) * r0, 0.3, Math.sin(a) * r0], [Math.cos(a) * r0, 0.3 + h, Math.sin(a) * r0], 0.1, 0.09, 8, pillar, MAT.WOOD);
  }
  mb.tube([0, 0.3 + h - 0.1, 0], [0, 0.3 + h + 0.1, 0], r0 + 0.15, r0 + 0.15, 6, C.gold, MAT.GOLD, 0.5);
  mb.tube([0, 0.3 + h + 0.1, 0], [0, 0.3 + h + 1.3, 0], r0 + 0.9, 0.08, 6, hex('#2b5a5a'), MAT.ROOF, 0, { rings: 3 });
  mb.blob([0, 0.3 + h + 1.4, 0], [0.13, 0.22, 0.13], { col: C.gold, mat: MAT.GOLD, aux: 0.7, noise: 0, lat: 5, lon: 8 });
  for (let k = 0; k < 6; k++) { // upswept eave tips
    const a = (k / 6) * TAU;
    mb.tube([Math.cos(a) * (r0 + 0.8), 0.3 + h + 0.12, Math.sin(a) * (r0 + 0.8)], [Math.cos(a) * (r0 + 1.15), 0.3 + h + 0.45, Math.sin(a) * (r0 + 1.15)], 0.06, 0.02, 4, C.gold, MAT.GOLD, 0.5);
  }
}

// ---------------------------------------------------------------- 阳间 village pieces
// Village house: stone plinth, whitewashed lower wall, timber (PLANK) upper wall with glowing
// paper lattice windows, a big hatched tile roof with upturned eaves. Front faces +z.
function villageHouse(mb, w, d, o = {}) {
  const r = rng(o.seed || 1);
  const plaster = o.plaster || hex('#8d8a80'), timber = hex('#3a2418'), plinth = hex('#4d4b48');
  const wallH = o.wallH || 2.3;
  mb.box([0, 0.18, 0], [w + 0.5, 0.36, d + 0.5], plinth, MAT.STONE);
  mb.box([0, 0.36 + 0.55, 0], [w, 1.1, d], plaster, MAT.STONE);
  mb.box([0, 1.46 + (wallH - 1.1) / 2, 0], [w - 0.05, wallH - 1.1, d - 0.05], timber, MAT.PLANK);
  // corner and front posts
  const posts = Math.max(2, Math.round(w / 1.4));
  for (let i = 0; i <= posts; i++) {
    const x = -w / 2 + (i * w) / posts;
    mb.box([x, 0.36 + wallH / 2, d / 2 + 0.02], [0.14, wallH, 0.14], hex('#2a1810'), MAT.WOOD);
  }
  mb.box([0, 0.36 + wallH, d / 2 + 0.03], [w + 0.2, 0.16, 0.16], hex('#2a1810'), MAT.WOOD);
  // lattice windows (warm), one per bay except the door bay
  const bays = posts, door = o.door ?? Math.floor(bays / 2);
  for (let i = 0; i < bays; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / bays, bw = w / bays - 0.35;
    if (i === door) {
      mb.box([x, 0.36 + 0.95, d / 2 + 0.01], [bw * 0.8, 1.85, 0.04], [1.0, 0.62, 0.3], MAT.PAPER, o.doorGlow ?? 1.1);
      continue;
    }
    if (r() < (o.darkChance || 0.25)) continue;
    const y = 1.75, wh = 0.75;
    mb.box([x, y, d / 2 + 0.01], [bw, wh, 0.04], [1.0, 0.6, 0.28], MAT.PAPER, r.range(0.6, 1.0));
    for (let k = -2; k <= 2; k++) mb.box([x + (k * bw) / 5, y, d / 2 + 0.05], [0.035, wh, 0.03], timber, MAT.WOOD);
    for (let k = -1; k <= 1; k++) mb.box([x, y + (k * wh) / 3, d / 2 + 0.05], [bw, 0.035, 0.03], timber, MAT.WOOD);
  }
  // side windows
  for (const sx of [-1, 1]) if (r() < 0.6) mb.box([sx * (w / 2 + 0.01), 1.8, 0], [0.04, 0.6, d * 0.35], [1.0, 0.58, 0.26], MAT.PAPER, 0.7);
  mb.with(M4.translate(0, 0.36 + wallH + 0.05, 0), () => curvedRoof(mb, w, d, o.roofH || 1.5, o.overhang || 0.8, o.tile || hex('#3a4252'), hex('#20242c')));
}

// Low dry-stone wall along a polyline.
function stoneWall(mb, pts, h = 0.6, seed = 3) {
  const r = rng(seed);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const n = Math.ceil(V.len(V.sub(b, a)) / 0.45);
    for (let k = 0; k < n; k++) {
      const p = V.lerp(a, b, (k + 0.5) / n);
      for (let layer = 0; layer < 2; layer++) {
        mb.blob([p[0] + r.range(-0.06, 0.06), p[1] + 0.15 + layer * h * 0.45, p[2] + r.range(-0.06, 0.06)],
          [r.range(0.22, 0.3), r.range(0.14, 0.2), r.range(0.2, 0.28)],
          { col: V.mul(hex('#5d6066'), r.range(0.7, 1.05)), mat: MAT.STONE, noise: 0.25, seed: i * 31 + k * 3 + layer, lat: 4, lon: 6 });
      }
    }
  }
}

// Brush-stroke pine (松): crooked trunk, layered flat needle pads drawn as strokes.
function brushPine(mb, seed, s = 1, col = hex('#4f9a8e')) {
  const r = rng(seed);
  const pads = [];
  const grow = (p, dir, len, rad, depth) => {
    const end = V.add(p, V.mul(V.norm(dir), len));
    mb.tube(p, end, rad, rad * 0.7, 6, C.barkDark, MAT.BARK, depth > 1 ? 0.1 : 0);
    if (depth >= 3) { pads.push(end); return; }
    const n = depth === 0 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const d = V.add(V.norm(dir), [r.range(-1.3, 1.3), r.range(-0.1, 0.45), r.range(-1.0, 1.0)]);
      grow(end, d, len * r.range(0.6, 0.85), rad * 0.62, depth + 1);
    }
    if (depth >= 1) pads.push(end);
  };
  grow([0, -0.2, 0], [r.range(-0.4, 0.4), 1, r.range(-0.2, 0.2)], 1.9 * s, 0.3 * s, 0);
  pads.forEach((t, i) => {
    const c = V.lerp(col, V.mul(col, 0.55), r() * 0.7);
    mb.blob(V.add(t, [0, 0.12 * s, 0]), [r.range(0.7, 1.15) * s, r.range(0.22, 0.34) * s, r.range(0.6, 1.0) * s],
      { col: c, mat: MAT.BRUSH, aux: 0.25, noise: 0.35, seed: seed * 7 + i, lat: 5, lon: 9 });
  });
}

// Tall grass tuft: a fan of thin blades (strokes) for the foreground.
function grassTuft(mb, seed, h = 0.9, col = hex('#4d7a5a')) {
  const r = rng(seed);
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU, lean = r.range(0.1, 0.45);
    const base = [Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08];
    const tip = [base[0] + Math.cos(a) * lean * h, h * r.range(0.7, 1.1), base[2] + Math.sin(a) * lean * h * 0.6];
    mb.tube(base, tip, 0.035, 0.006, 3, V.lerp(col, hex("#a3b45a"), r() * r()), MAT.GRASS, 0);
  }
}

// ---------------------------------------------------------------- 天间 palace pieces
const TIAN = {
  marble: hex('#e9e3d6'), marbleShade: hex('#d8d0c0'), lacquer: hex('#9a2a1c'), timber: hex('#1c140f'),
  timberWarm: hex('#2e2016'), tile: hex('#2e3640'), gold: [1.0, 0.8, 0.45], silk: hex('#f2ede2'),
};

// Bracket set (斗拱): three stepped layers of blocks, wider as they rise.
function dougong(mb, s = 1) {
  for (let L = 0; L < 3; L++) {
    const y = L * 0.22 * s, w = (0.35 + L * 0.32) * s;
    mb.box([0, y, 0], [0.22 * s, 0.14 * s, 0.22 * s], TIAN.timberWarm, MAT.WOOD);
    mb.box([0, y + 0.11 * s, 0.05 * s * L], [w, 0.08 * s, 0.14 * s], L === 2 ? TIAN.gold : TIAN.timber, L === 2 ? MAT.GOLD : MAT.WOOD, 0.15);
    for (const sx of [-1, 1]) mb.box([sx * w / 2, y + 0.18 * s, 0.05 * s * L], [0.16 * s, 0.1 * s, 0.16 * s], TIAN.timberWarm, MAT.WOOD);
  }
}

// A great hall (殿): marble terrace, red columns, bracketed eaves, double hipped roof,
// white silk drapes hung between the columns. Front faces +z.
function palaceHall(mb, o = {}) {
  const w = o.w || 24, d = o.d || 10, colH = o.colH || 8, bays = o.bays || 7;
  mb.box([0, -0.6, 0], [w + 3, 1.2, d + 3], TIAN.marble, MAT.MARBLE);
  // inner wall: dark latticed timber, deep in shadow
  mb.box([0, colH / 2, -0.8], [w - 1.2, colH, d - 2.4], TIAN.timber, MAT.PLANK);
  for (let i = 0; i <= bays; i++) {
    const x = -w / 2 + (i * w) / bays;
    for (const z of [d / 2, -d / 2]) {
      mb.tube([x, 0, z], [x, colH, z], 0.42, 0.38, 10, TIAN.lacquer, MAT.WOOD);
      mb.tube([x, 0, z], [x, 0.35, z], 0.6, 0.55, 10, TIAN.marbleShade, MAT.MARBLE, 0, { cap: true });
    }
    // brackets on top of every column, and between columns
    mb.with(M4.translate(x, colH + 0.25, d / 2 + 0.2), () => dougong(mb, 1.4));
    if (i < bays) mb.with(M4.translate(x + w / bays / 2, colH + 0.25, d / 2 + 0.2), () => dougong(mb, 1.2));
  }
  // architrave beams with a gold band
  mb.box([0, colH + 0.05, d / 2], [w + 0.8, 0.5, 0.5], TIAN.timber, MAT.WOOD);
  mb.box([0, colH - 0.25, d / 2 + 0.26], [w + 0.6, 0.12, 0.04], TIAN.gold, MAT.GOLD, 0.25);
  // silk drapes, gathered unevenly
  const r = rng(o.seed || 4);
  for (let i = 0; i < bays; i++) {
    if (r() < (o.openBays ?? 0.25)) continue;
    const x = -w / 2 + ((i + 0.5) * w) / bays, bw = w / bays - 1.0;
    const hang = colH - 0.4 - r.range(0, 1.5);
    mb.with(M4.chain(M4.translate(x, colH - 0.35, d / 2 + 0.55), M4.rotX(r.range(-0.06, 0.03))), () => {
      mb.box([0, -hang / 2, 0], [bw, hang, 0.06], TIAN.silk, MAT.SILK, 0.4);
    });
  }
  // lower eave roof, upper storey, upper roof
  mb.with(M4.translate(0, colH + 1.15, 0), () => curvedRoof(mb, w + 1, d + 1, 2.4, 2.4, TIAN.tile, hex('#1f252c')));
  const uw = w * 0.72, ud = d * 0.6, uh = colH * 0.45;
  mb.box([0, colH + 2.8 + uh / 2, 0], [uw, uh, ud], TIAN.timberWarm, MAT.PLANK);
  for (let i = 0; i <= 5; i++) mb.tube([-uw / 2 + (i * uw) / 5, colH + 2.8, ud / 2 + 0.1], [-uw / 2 + (i * uw) / 5, colH + 2.8 + uh, ud / 2 + 0.1], 0.28, 0.26, 8, TIAN.lacquer, MAT.WOOD);
  for (let i = 0; i < 9; i++) mb.with(M4.translate(-uw / 2 + ((i + 0.5) * uw) / 9, colH + 2.9 + uh, ud / 2 + 0.25), () => dougong(mb, 1.0));
  mb.with(M4.translate(0, colH + 3.5 + uh, 0), () => curvedRoof(mb, uw + 1, ud + 1, 3.2, 2.2, TIAN.tile, hex('#1f252c')));
  // gold ridge beasts
  for (const sx of [-1, 1]) mb.blob([sx * (uw / 2 - 2.2), colH + 3.5 + uh + 3.5, 0], [0.4, 0.7, 0.3], { col: TIAN.gold, mat: MAT.GOLD, aux: 0.5, noise: 0.2, lat: 4, lon: 6 });
}

// Tower of stacked balconied storeys rising out of frame.
function palaceTower(mb, floors = 6, r0 = 5, fh = 5.5, seed = 9) {
  const r = rng(seed);
  for (let f = 0; f < floors; f++) {
    const y = f * fh, rr = r0 * (1 - f * 0.05);
    mb.tube([0, y, 0], [0, y + fh * 0.75, 0], rr * 0.8, rr * 0.8, 16, TIAN.timber, MAT.PLANK, 0, { cap: true });
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      mb.tube([Math.cos(a) * rr, y, Math.sin(a) * rr], [Math.cos(a) * rr, y + fh * 0.75, Math.sin(a) * rr], 0.22, 0.2, 6, TIAN.lacquer, MAT.WOOD);
      mb.with(M4.chain(M4.translate(Math.cos(a) * rr, y + fh * 0.75 + 0.1, Math.sin(a) * rr), M4.rotY(-a + Math.PI / 2)), () => dougong(mb, 0.9));
    }
    // balcony ring and railing
    mb.tube([0, y + 0.0, 0], [0, y + 0.35, 0], rr + 0.9, rr + 0.9, 18, TIAN.timberWarm, MAT.WOOD, 0, { cap: true });
    mb.tube([0, y + 1.0, 0], [0, y + 1.1, 0], rr + 0.85, rr + 0.85, 18, TIAN.lacquer, MAT.WOOD);
    // eave skirt
    mb.tube([0, y + fh * 0.78, 0], [0, y + fh * 0.98, 0], rr + 2.4, rr * 0.7, 18, TIAN.tile, MAT.ROOF, 0, { rings: 2 });
    // long silk banners from some storeys
    if (f > 1 && f < floors - 1) for (let k = 0; k < 2; k++) {
      if (r() < 0.6) continue;
      const a = r.range(0.6, 1.8), L = r.range(4, 9);
      mb.with(M4.chain(M4.translate(Math.cos(a) * (rr + 0.95), y + 0.6, Math.sin(a) * (rr + 0.95)), M4.rotY(-a + Math.PI / 2)), () =>
        mb.box([0, -L / 2, 0], [r.range(1.4, 2.4), L, 0.05], TIAN.silk, MAT.SILK, 0.6));
    }
  }
}

// A small robed figure for the crowds; some carry paper parasols.
function robedFigure(mb, seed, o = {}) {
  const r = rng(seed);
  const robe = o.robe || r.pick([hex('#efe6d2'), hex('#e6dcc6'), hex('#f4efe4'), hex('#c9b48e'), hex('#5c6c80'), hex('#2a2a30'), hex('#d8c9a8')]);
  const h = r.range(0.9, 1.1);
  mb.tube([0, 0, 0], [0, 1.25 * h, 0], r.range(0.26, 0.36), 0.13, 8, robe, MAT.CLOTH, 0.2, { rings: 2 });
  for (const sx of [-1, 1]) mb.tube([sx * 0.14, 1.15 * h, 0], [sx * 0.22, 0.65 * h, 0.06], 0.07, 0.13, 5, robe, MAT.CLOTH, 0.5);
  mb.blob([0, 1.4 * h, 0], [0.1, 0.12, 0.1], { col: hex('#e0bfa0'), mat: MAT.SKIN, noise: 0, lat: 4, lon: 6 });
  mb.blob([0, 1.5 * h, -0.03], [0.1, 0.09, 0.1], { col: hex('#151316'), mat: MAT.CLOTH, noise: 0, lat: 4, lon: 6 });
  if (o.parasol ?? r() < 0.25) {
    const top = [0.18, 1.95 * h, 0.05];
    mb.tube([0.2, 0.9 * h, 0.1], top, 0.012, 0.012, 3, hex('#5a4630'), MAT.WOOD);
    mb.tube(V.sub(top, [0, 0.18, 0]), V.add(top, [0, 0.05, 0]), 0.62, 0.03, 12, r.pick([hex('#efe3c4'), hex('#e8d6a8'), hex('#f3eee2')]), MAT.CLOTH, 0, { rings: 1 });
  }
}
