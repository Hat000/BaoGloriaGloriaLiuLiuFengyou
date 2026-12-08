'use strict';
// Look-development scenes, one per world, plus character sheets.

const SCENES = {};

// ---------------------------------------------------------------- 阴间
SCENES.yin = (() => {
  const riverZ = (x) => Math.sin(x * 0.17) * 1.1;
  const riverD = (x, z) => Math.abs(z - riverZ(x));
  // the land is an island in the abyss: past its ragged rim it drops as a sheer cliff into the mist.
  // edgeD > 0 inside, < 0 beyond the rim. Where the river crosses the rim the edge is straight (a waterfall).
  const RIM_X = 15.5, RIM_Z = 13.2;
  const edgeD = (x, z) => {
    // a rounded rim (corners of radius 5), torn into bays and headlands; straight where the river spills
    const rag = ((fbm(x * 0.2 + 2, z * 0.2 - 3) - 0.5) * 5 + (fbm(x * 0.8 + 9, z * 0.8) - 0.5) * 1.4) * smoothstep(1.5, 3.5, riverD(x, z));
    const R = 5, qx = Math.abs(x) - (RIM_X - R), qz = z - (RIM_Z - R);
    const sd = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - R;
    return -sd + rag;
  };
  // a rocky shelf on the far bank (right), with a sheer face toward the river, like the hill in the reference
  const shelf = (x, z) => smoothstep(4.2, 7.0, x) * smoothstep(12.5, 10.0, x + 0.0) * smoothstep(-4.6, -6.0, z + (fbm(x * 0.5, 7) - 0.5) * 1.4);
  const H = (x, z) => {
    let h = 0.4 + (fbm(x * 0.12 + 4, z * 0.12 + 9) - 0.5) * 1.0;
    h += smoothstep(6, 16, -z) * 1.6; // far bank rises into the mist
    // a round hill on the near bank (left), and a lower knoll to the right of the start
    h += 1.9 * Math.exp(-((x + 9.5) ** 2 + (z - 8.2) ** 2) / 9);
    h += 0.9 * Math.exp(-((x - 8.5) ** 2 + (z - 9.5) ** 2) / 5);
    // the shelf: a steep step up (2.6) that the lamp cannot climb from the river side
    h += 2.6 * shelf(x, z) * smoothstep(0.0, 1.0, (x - 4.2) * 0.35 + 0.3);
    // the land lifts a little toward the rim, then falls away
    const ed = edgeD(x, z);
    h += 0.6 * smoothstep(4, 0.5, ed) * smoothstep(-0.3, 0.5, ed);
    h -= 1.9 * smoothstep(4.4, 2.3, riverD(x, z));
    h -= 16 * smoothstep(0.3, -1.1, ed);   // deep enough to vanish into the mist
    return h;
  };
  const WATER_Y = -0.35;
  const lampPos = [1.3, H(1.3, 6.4) + 0.9, 6.4];
  // the player. The game moves hero.p and draws the lamp itself (hero.live); the lookbook leaves it here.
  const hero = { p: lampPos.slice(), yaw: Math.PI * 0.85, live: false };
  const flameAt = () => V.add(hero.p, [0, hero.live ? 0.42 : 0.72, 0.0]);
  const solids = [];
  const steep = (x, z) => Math.hypot(H(x + 0.2, z) - H(x - 0.2, z), H(x, z + 0.2) - H(x, z - 0.2)) / 0.4;
  const lanterns = [[-1.25, -5.4], [1.25, -5.4], [-1.25, 5.2], [1.25, 5.2], [-2.6, -10.5], [2.6, -10.5]]
    .map(([x, z]) => [x, H(x, z), z]);
  const boat = [-5.2, WATER_Y, riverZ(-5.2) + 0.3];
  const lilyAt = [[2.8, 5.0], [0.0, 4.6], [-2.4, 4.4], [3.6, 6.8], [-1.7, 7.2], [5.0, 4.0], [-4.5, 3.8], [2.2, -4.6], [-2.8, -4.3]];

  return {
    title: '阴间', subtitle: 'The River of Forgetting',
    // the shape of the land, for the story's 人间 (the same river, seen in the mortal world)
    geo: { H, riverZ, riverD, edgeD, steep, WATER_Y, RIM_X, RIM_Z, lanterns, lilyAt },
    camera: { target: [0.4, 0.9, 2.2], pitch: 0.56, yaw: 0.22, viewH: 10.5 },
    shadowBox: { center: [0, 0, 0], half: 22 },
    env: {
      moonDir: [-0.45, 0.6, -0.65], moonCol: [0.5, 0.68, 0.82], sky: [0.022, 0.036, 0.05], ground: [0.01, 0.012, 0.016],
      rim: [0.12, 0.22, 0.28],
      fog: { col: [0.045, 0.075, 0.09], base: WATER_Y, density: 1.8, amt: 0.35, distStart: 6, distEnd: 26, distAmt: 0.6 },
      exposure: 1.8, water: { y: WATER_Y, col: [0.012, 0.03, 0.04] }, dirt: [0.11, 0.1, 0.1],
      flowers: { a: [1.0, 0.07, 0.05], b: [0.85, 0.05, 0.12], density: 0.03 },
      wind: 0.6, bg: 0.55, fg: 1.7, sat: 0.06, redKeep: 1, glow: 1.0, vignette: 0.45, rampGamma: 0.8,
      v2: { autoFine: 0.1, pack: 1.25, minTone: 0.1, darkGlow: 0.6, glowLod: 2, crisp: 0, key: 0, ground: [0.012, 0.012, 0.016], groundAmt: 0.3, soft: 1, groundSat: 0.06, glyphGain: 1.7, cut: 0.0, contrast: 0.06, ao: 0.45,
        autoFine: 0.2, bigMats: ['VOID'], bigThr: 0.04, jitter: 0.3, halo: 0.3, bloomBg: 0.5, split: 0.07, gamma: 0.8 },
      fine: { zoneMats: ['CLOTH','SKIN','FUR','GLASS','PAPER','METAL','WOOD','GOLD','FIRE','GHOST','SPARK'], zones: () => hero.live ? [[...V.add(hero.p, [0, 0.6, 0]), 1.7]] : [[...V.add(hero.p, [0, 0.7, 0]), 1.9]] },
    },
    build() {
      const mb = new MeshBuilder();
      mb.terrain(H, -18.5, 18.5, -24, 16, 0.33,   // past the rim only enough for the cliffs to fall into the mist
        (x, z) => steep(x, z) > 1.1
          // cliff faces: dark rock in strata, a little lighter on each ledge
          ? V.mul([0.2, 0.21, 0.22], 0.65 + 0.45 * fbm(x * 0.6, H(x, z) * 2.2) + 0.25 * (Math.sin(H(x, z) * 5.5 + fbm(x, z) * 2) > 0.6 ? 1 : 0))
          : V.lerp([0.07, 0.11, 0.1], [0.11, 0.12, 0.1], fbm(x * 0.2, z * 0.2)),
        (x, z) => smoothstep(1.4, 0.6, Math.abs(x)) * smoothstep(5.2, 6.5, Math.abs(z)), // stone path to the bridge
        (x, z) => steep(x, z) > 1.1 ? MAT.STONE : MAT.GRASS,
        (x, z) => smoothstep(5.6, 4.0, riverD(x, z)) * (H(x, z) > WATER_Y + 0.15 ? 1 : 0));
      solids.length = 0;
      // water
      mb.quad([-RIM_X, WATER_Y, 6], [RIM_X, WATER_Y, 6], [RIM_X, WATER_Y, -6], [-RIM_X, WATER_Y, -6], [0, 0, 0], MAT.WATER);
      // paving on the path
      const r = rng(7);
      for (let z = 5.8; z < 14; z += 0.55) for (let x = -0.9; x <= 0.9; x += 0.6) {
        if (r() < 0.15) continue;
        mb.box([x + r.range(-0.08, 0.08), H(x, z) + 0.02, z], [0.5, 0.08, 0.45], V.mul(C.stoneDark, r.range(0.7, 1.1)), MAT.STONE);
      }
      for (let z = -6; z > -12; z -= 0.55) for (let x = -0.9; x <= 0.9; x += 0.6) {
        if (r() < 0.2) continue;
        mb.box([x + r.range(-0.08, 0.08), H(x, z) + 0.02, z], [0.5, 0.08, 0.45], V.mul(C.stoneDark, r.range(0.7, 1.1)), MAT.STONE);
      }
      // the story swaps in its own bridge (wooden planks, some of them rotten): see src/story-cast.js
      if (this.bridgeFn) this.bridgeFn(mb, WATER_Y + 0.25); else mb.with(M4.translate(0, WATER_Y + 0.25, 0), () => archBridge(mb, 11, 2.0, 1.5));
      lanterns.forEach((p) => { mb.with(M4.translate(...p), () => stoneLantern(mb, C.cyanFire, 0.9)); solids.push({ x: p[0], z: p[2], r: 0.45 }); });
      solids.push({ x: -1.8, z: -12.5, r: 0.4 }, { x: 1.8, z: -12.5, r: 0.4 });
      mb.with(M4.translate(0, H(0, -12.5), -12.5), () => gate(mb, 3.6, 3.6, C.lacquer));
      // willows and dead trees
      [[-5.5, -6.2, 1, 3], [5.8, -5.4, 1.1, 5], [-6.8, 5.0, 1.15, 8], [7.4, 4.2, 0.95, 11], [-10, -11, 1.2, 13], [9.5, -12, 1.2, 17]]
        .forEach(([x, z, s, sd]) => { mb.with(M4.translate(x, H(x, z), z), () => willow(mb, sd, s)); solids.push({ x, z, r: 0.45 * s }); });
      [[-7.5, 9.5, 21], [8.5, 8.5, 22], [-12, -3, 23], [12, -1, 24], [-3.8, -14.5, 25], [4.2, -15.5, 26]]
        .forEach(([x, z, sd]) => { mb.with(M4.translate(x, H(x, z), z), () => deadTree(mb, sd, 1.1)); solids.push({ x, z, r: 0.35 }); });
      // spider lilies near the spirit and along the banks
      lilyAt
        .forEach(([x, z], i) => mb.with(M4.translate(x, H(x, z), z), () => spiderLilies(mb, 40 + i, 9, 0.55)));
      // boat with the ferryman
      mb.with(M4.chain(M4.translate(...boat), M4.rotY(0.4)), () => {
        mb.blob([0, 0.05, 0], [0.65, 0.22, 1.7], { col: hex('#2a201b'), mat: MAT.WOOD, noise: 0.03, lat: 5, lon: 12, flatBottom: true });
        mb.with(M4.chain(M4.translate(0, 0.15, -0.6), M4.rotY(0.6), M4.scale(0.85, 0.85, 0.85)), () => ferryman(mb));
      });
      // the soul-guiding lamp, turned toward the bridge
      if (!hero.live) mb.with(M4.chain(M4.translate(...lampPos), M4.rotY(Math.PI * 0.85), M4.rotZ(0.08)), () => soulLamp(mb, { scale: 2.4 }));
      // rocks
      for (let i = 0; i < 26; i++) {
        const x = r.range(-14, 14), z = r.range(-14, 12);
        if (riverD(x, z) < 3 || Math.abs(x) < 1.6) continue;
        const rs = [r.range(0.2, 0.6), r.range(0.15, 0.4), r.range(0.2, 0.5)];
        mb.blob([x, H(x, z) - 0.05, z], rs, { col: V.mul(C.stoneDark, 0.8), mat: MAT.STONE, seed: i, noise: 0.3, lat: 5, lon: 7 });
        solids.push({ x, z, r: Math.max(rs[0], rs[2]) * 0.8 });
      }
      return mb.build();
    },
    lights(t) {
      // in the game the lights hold perfectly steady: any flicker, or the lamp's idle bob, re-cuts the
      // ground's glyphs everywhere the light reaches. The light sits where the lamp is, not where it bobs.
      const L = lanterns.map((p) => ({ p: V.add(p, [0, 1.1, 0]), r: 6, c: V.mul([0.3, 1.0, 0.85], 1.5 + (hero.live ? 0 : 0.15 * Math.sin(t * 7 + p[0]))) }));
      const fk = hero.live ? 0 : 1;
      L.push({ p: hero.lp ? V.add(hero.lp, [0, 0.42, 0]) : flameAt(), r: 6.5, c: V.mul([0.7, 0.95, 1.05], 1.1 + fk * (0.08 * Math.sin(t * 9) + 0.05 * Math.sin(t * 23))) });
      L.push({ p: V.add(boat, [0.4, 2.4, -0.2]), r: 4.0, c: [0.4, 0.9, 1.0] });
      return L;
    },
    particles(t) {
      const out = [];
      // ghost-fire wisps drifting over the river
      for (let i = 0; i < 14; i++) {
        const ph = hash2(i, 1) * 50;
        const x = ((hash2(i, 2) * 30 + t * (0.2 + hash2(i, 3) * 0.3)) % 30) - 15;
        const z = riverZ(x) + (hash2(i, 4) - 0.5) * 4 + Math.sin(t * 0.7 + ph) * 0.4;
        const y = WATER_Y + 0.5 + hash2(i, 5) * 1.6 + Math.sin(t * 1.3 + ph) * 0.2;
        const k = 0.5 + 0.5 * Math.sin(t * 2 + ph);
        out.push({ p: [x, y, z], c: V.mul([0.25, 0.9, 0.85], 0.25 + 0.4 * k), s: 1, m: MAT.SPARK });
      }
      // soul motes rising from the lamp's vents
      for (let i = 0; i < 10; i++) {
        const life = (t * 0.45 + hash2(i, 9)) % 1;
        out.push({ p: V.add(flameAt(), [Math.sin(i * 3 + t * 0.7) * 0.2 * life, 0.8 + life * 1.4, Math.cos(i * 2.3) * 0.1]), c: V.mul([0.6, 1.0, 1.0], 1.4 * (1 - life)), s: 1, m: MAT.SPARK });
      }
      return out;
    },
    // ---- play-only life (the game adds these free glyphs; k dims them with the world)
    gameSprites(t, k = 1) {
      const out = [], wet = (x, z) => H(x, z) < WATER_Y + 0.05 && !(Math.abs(x) < 1.05 && Math.abs(z) < 5.5);
      const cot = 1 / Math.tan(0.56);   // the camera's pitch: a reflection lies toward the viewer by height x cot
      // 1. reflections: lights and the bridge show on the river as broken, wavering streaks
      const refl = (p, h, col, n, w) => {
        for (let i = 0; i < n; i++) {
          const z = p[2] + (h + i * 0.3) * cot, ph = t * 1.4 + i * 1.7 + p[0];
          const x = p[0] + Math.sin(ph) * 0.12 * (1 + i * 0.25) + (hash2(i, p[0] * 7 | 0) - 0.5) * w;
          if (!wet(x, z)) continue;
          const f = (1 - i / n) * (0.55 + 0.45 * Math.sin(t * 2.1 + i * 2.3 + p[2]));
          if (f < 0.08) continue;
          out.push({ p: [x, WATER_Y + 0.04, z], c: V.mul(col, f * k), ch: i % 3 === 0 ? '=' : (i % 3 === 1 ? '~' : '-'), size: 0.6 + 0.2 * (1 - i / n), halo: 0.6 * f });
        }
      };
      lanterns.forEach((p) => refl([p[0], WATER_Y, p[2]], p[1] + 1.1 - WATER_Y, [0.3, 0.95, 0.85], 8, 0.35));
      if (hero.lp) refl([hero.lp[0], WATER_Y, hero.lp[2]], hero.lp[1] + 0.4 - WATER_Y, [0.7, 0.9, 0.95], 12, 3.2);
      refl([boat[0] + 0.4, WATER_Y, boat[2] - 0.2], 2.4, [0.3, 0.7, 0.75], 6, 0.3);
      // the bridge: its dark arch drawn again on the water, a row of dim strokes each side
      for (let i = 0; i < 22; i++) {
        const zb = -5.3 + i * 0.5, hb = 0.25 + 1.5 * Math.sin(((zb + 5.5) / 11) * Math.PI);
        for (const sx of [-1, 1]) {
          const x = sx * (1.05 + 0.1 * Math.sin(t * 1.1 + i)), z = zb + hb * cot;
          if (!wet(x, z)) continue;
          out.push({ p: [x, WATER_Y + 0.04, z], c: V.mul([0.3, 0.36, 0.38], (0.5 + 0.3 * Math.sin(t * 1.7 + i * 1.3)) * k), ch: i % 2 ? '-' : '_', size: 0.5, halo: 0.1 });
        }
      }
      // 2. wandering souls: pale figures drift from the fields to the bridge and over it, and fade into the mist
      for (let i = 0; i < (this.noWander ? 0 : 6); i++) {
        const T = 46, life = ((t + hash2(i, 81) * T) % T) / T;
        const sx = (hash2(i, 83) - 0.5) * 18, sz = 7 + hash2(i, 85) * 4;
        // from the field to the foot of the bridge (first half), then across it toward the gate
        let x, z;
        if (life < 0.45) { const u = life / 0.45; x = sx + (0.3 * (i % 2 ? 1 : -1) - sx) * u; z = sz + (5.9 - sz) * u; }
        else { const u = (life - 0.45) / 0.55; x = 0.3 * (i % 2 ? 1 : -1); z = 5.9 - u * 17.5; }
        x += Math.sin(t * 0.6 + i * 2) * 0.15;
        let y = H(x, z);
        if (Math.abs(x) < 0.9 && Math.abs(z) < 5.5) y = Math.max(y, WATER_Y + 0.25 + 1.5 * Math.sin(((z + 5.5) / 11) * Math.PI));
        y += 0.15 + Math.sin(t * 1.3 + i) * 0.05;
        const fade = Math.min(1, life * 8, (1 - life) * 4) * 0.95 * k;
        if (fade <= 0.02) continue;
        const c = [0.55, 0.66, 0.7].map((v) => v * fade), sw = Math.sin(t * 2 + i) * 0.04;
        out.push({ p: [x, y + 1.0, z], c, ch: 'o', size: 0.55, halo: 0.5 });
        out.push({ p: [x - 0.1, y + 0.72, z], c, ch: '(', size: 0.55, halo: 0.4 });
        out.push({ p: [x + 0.1, y + 0.72, z], c, ch: ')', size: 0.55, halo: 0.4 });
        out.push({ p: [x + sw, y + 0.45, z], c: V.mul(c, 0.8), ch: ')', size: 0.5, halo: 0.3 });
        out.push({ p: [x - sw * 2, y + 0.2, z], c: V.mul(c, 0.55), ch: "'", size: 0.4, halo: 0.2 });
      }
      // 3. the spider lilies glow: a faint red light hangs over each cluster, motes rising from it
      lilyAt.forEach(([x, z], j) => {
        for (let i = 0; i < 3; i++) {
          const life = (t * 0.12 + hash2(i, 90 + j)) % 1;
          const px = x + (hash2(i, 91 + j) - 0.5) * 1.0 + Math.sin(t * 0.5 + i) * 0.1, pz = z + (hash2(i, 93 + j) - 0.5) * 0.8;
          out.push({ p: [px, H(px, pz) + 0.3 + life * 1.1, pz], c: V.mul([0.9, 0.12, 0.08], Math.sin(life * Math.PI) * 1.0), ch: '.', size: 0.5, halo: 0.9 });
        }
      });
      // petals floating down the river with the current
      for (let i = 0; i < 26; i++) {
        const x = ((hash2(i, 95) * 30 + t * (0.18 + 0.1 * hash2(i, 96))) % 30) - 15;
        const z = riverZ(x) + (hash2(i, 97) - 0.5) * 3.2 + Math.sin(t * 0.4 + i) * 0.15;
        if (!wet(x, z)) continue;
        out.push({ p: [x, WATER_Y + 0.05, z], c: V.mul([0.95, 0.12, 0.08], 0.95), ch: i % 3 ? ',' : "'", size: 0.55, rot: t * 0.3 + i, halo: 0.35 });
      }
      // 5. waterfalls: where the river reaches the rim it pours over the cliff into the mist
      for (const side of [-1, 1]) {
        const xr = side * RIM_X;
        for (let c = 0; c < 12; c++) {
          const zc = riverZ(xr) - 2.2 + c * 0.4;
          for (let d = 0; d < 9; d++) {
            const sp = 1.4 + 0.6 * hash2(c, d + 7), u = ((t * sp * 0.35 + hash2(c, d) ) % 1);
            const y = WATER_Y - u * u * 7.5, x = xr + side * (0.15 + u * 0.6);
            const f = (1 - u) * (0.5 + 0.5 * hash2(c + 3, d)) * k;
            out.push({ p: [x, y, zc + (hash2(c, d + 3) - 0.5) * 0.3], c: V.mul([0.5, 0.62, 0.66], f), ch: u < 0.15 ? '~' : (d % 3 ? '|' : ':'), size: 0.55, halo: 0.3 });
          }
        }
      }
      // 4. paper money (纸钱): pale squares tumbling slowly down through the lamp's light
      if (hero.lp) {
        const [hx, hy, hz] = hero.lp;
        for (let i = 0; i < 16; i++) {
          const fall = 0.22 + 0.12 * hash2(i, 101), span = 6;
          const y0 = (hash2(i, 103) * span - t * fall) % span, yy = hy - 1 + (y0 < 0 ? y0 + span : y0);
          // anchored in the world, wrapped into a box around the lamp
          const bx = hash2(i, 105) * 12 + Math.sin(t * 0.5 + i) * 0.5, bz = hash2(i, 107) * 9;
          const x = hx + ((((bx - hx) % 12) + 18) % 12) - 6, z = hz + ((((bz - hz) % 9) + 13.5) % 9) - 4.5;
          const d = Math.hypot(x - hx, z - hz), lit = Math.max(0, 1 - d / 5);
          const ph = t * (1.2 + hash2(i, 109)) + i, edge = Math.abs(Math.sin(ph));
          const near = Math.min(1, (yy - (hy - 1)) * 2, (hy + 5 - yy) * 0.5);
          if (lit * near < 0.05) continue;
          out.push({ p: [x, yy, z], c: V.mul([0.8, 0.77, 0.66], (0.35 + 0.8 * lit) * near * k), ch: edge > 0.6 ? '=' : (edge > 0.25 ? '/' : '-'), size: 0.6, rot: Math.sin(ph * 0.7) * 0.8, halo: 0.25 });
        }
      }
      return out;
    },
    // ---- play: where the lamp may go and what it floats over
    game: {
      hero, solids, form: 'lamp',
      camera: { pitch: 0.56, yaw: 0.22, viewH: 10.5, lead: [0, 0, -1.6] },
      bounds: [-15, 15, -13.6, 13],
      speed: 3.2, radius: 0.4,
      // the lamp floats a little above whatever is under it: ground, or the deck of the bridge
      ground(x, z) {
        let g = H(x, z);
        if (Math.abs(x) < 0.9 && Math.abs(z) < 5.5) g = Math.max(g, WATER_Y + 0.25 + 1.5 * Math.sin(((z + 5.5) / 11) * Math.PI));
        return g + 0.8;
      },
      surface(x, z) { return this.ground(x, z) - 0.8; },   // what lies under the lamp (ground life sits on it)
      // the river of forgetting can only be crossed on the bridge
      // ...and the lamp keeps back from the rim of the world and cannot climb a cliff face
      blocked(x, z) {
        if (Math.abs(x) < 0.85 && Math.abs(z) < 5.5) return false;
        return H(x, z) < WATER_Y + 0.12 || edgeD(x, z) < 0.9 || steep(x, z) > 1.3;
      },
      exits: [{ x: 0, z: -12.6, r: 1.2, to: 'yang', text: '穿过鬼门 · through the gate to 阳间' }],
    },
    labels: [],
  };
})();

// ---------------------------------------------------------------- character sheets
function stageEnv(extra = {}) {
  return Object.assign({
    moonDir: [-0.4, 0.6, -0.7], moonCol: [0.16, 0.24, 0.32], sky: [0.07, 0.09, 0.12], ground: [0.02, 0.025, 0.03],
    rim: [0.25, 0.4, 0.5],
    fog: { col: [0.025, 0.04, 0.05], base: -0.2, density: 1.6, amt: 0.35, distStart: 1.5, distEnd: 9, distAmt: 0.9 },
    exposure: 1.9, water: null, dirt: [0.07, 0.07, 0.075],
    flowers: { a: [1.0, 0.07, 0.05], b: [0.85, 0.05, 0.12], density: 0.06 },
    wind: 0.5, bg: 0.45, fg: 1.7, glow: 1.0, vignette: 0.55, rampGamma: 0.8, sat: 0.06, redKeep: 1, pure: true,
    v2: { autoFine: 0.1, pack: 1.25, minTone: 0.1, darkGlow: 0.6, glowLod: 2, crisp: 0, key: 0, ground: [0.012, 0.012, 0.016], groundAmt: 0.3, soft: 1, groundSat: 0.06, glyphGain: 1.7, cut: 0.03, contrast: 0.06, ao: 0.45,
      autoFine: 0.14, jitter: 0.3, halo: 0.3, bloomBg: 0.6, gamma: 0.8 },
  }, extra);
}
function stageGround(mb, w = 10, d = 7) {
  mb.terrain((x, z) => (fbm(x * 0.4, z * 0.4) - 0.5) * 0.15 - smoothstep(0, -6, z) * 0.0, -w, w, -d, 3, 0.25,
    (x, z) => V.lerp([0.04, 0.07, 0.06], [0.07, 0.08, 0.06], fbm(x, z)), (x, z) => smoothstep(2.2, 1.2, Math.abs(z + 0.1)), null, () => 0);
}

SCENES.lamp = (() => {
  const views = [0, -Math.PI * 0.25, -Math.PI * 0.5, Math.PI];
  const xs = [-1.95, -0.65, 0.65, 1.95];
  const Y = 0.75;
  return {
    title: '引魂灯', subtitle: 'The Soul-Guiding Lamp · turnaround',
    camera: { target: [0, 0.85, 0], pitch: 0.2, yaw: 0, viewH: 2.7 },
    shadowBox: { center: [0, 0, 0], half: 7 },
    env: stageEnv(),
    build() {
      const mb = new MeshBuilder();
      stageGround(mb);
      views.forEach((a, i) => {
        mb.with(M4.chain(M4.translate(xs[i], Y, 0), M4.rotY(a)), () => soulLamp(mb, { eyes: i === 1 ? 'closed' : 'open' }));
      });
      return mb.build();
    },
    lights(t) {
      return xs.map((x, i) => ({ p: [x, Y + 0.32, 0], r: 2.6, c: V.mul([0.7, 0.95, 1.05], 1.0 + 0.08 * Math.sin(t * 9 + i * 2)) }))
        .concat([{ p: [0, 3.5, 4], r: 12, c: [0.05, 0.065, 0.08] }]);
    },
    particles(t) {
      const out = [];
      xs.forEach((x, j) => {
        for (let i = 0; i < 3; i++) {
          const life = (t * 0.4 + hash2(i, j)) % 1;
          out.push({ p: [x + Math.sin(i * 3 + t) * 0.25 * life, Y + 0.95 + life * 0.5, 0], c: V.mul([0.6, 1.0, 1.0], 1.3 * (1 - life)), s: 1, m: MAT.SPARK });
        }
      });
      return out;
    },
    labels: [
      { p: [-1.95, 0, 0.6], text: 'front' }, { p: [-0.65, 0, 0.6], text: 'three-quarter · resting' },
      { p: [0.65, 0, 0.6], text: 'side · talisman' }, { p: [1.95, 0, 0.6], text: 'back' },
    ],
  };
})();

SCENES.cast = (() => {
  const spots = [
    { x: -3.5, fn: (mb) => mb.with(M4.translate(0, 0.9, 0), () => soulLamp(mb)), name: '引魂灯 The Lamp', sub: 'you' },
    { x: -1.25, fn: (mb) => mb.with(M4.rotY(-0.25), () => soupKeeper(mb)), name: '汤婆 The Soup Keeper', sub: 'serves the broth of forgetting' },
    { x: 1.05, fn: (mb) => mb.with(M4.rotY(-0.35), () => ferryman(mb)), name: '渡者 The Ferryman', sub: 'poles the dead across' },
    { x: 3.4, fn: (mb) => mb.with(M4.rotY(-0.3), () => oxHead(mb)), name: '牛首 The Gatekeeper', sub: 'guards the gate of the dead' },
  ];
  return {
    title: '阴间', subtitle: 'Cast · to scale',
    camera: { target: [0.0, 1.6, 0], pitch: 0.14, yaw: 0, viewH: 5.0 },
    shadowBox: { center: [0, 0, 0], half: 9 },
    env: stageEnv(),
    build() {
      const mb = new MeshBuilder();
      stageGround(mb, 11, 7);
      spots.forEach((s) => mb.with(M4.translate(s.x, 0, 0), () => s.fn(mb)));
      return mb.build();
    },
    lights(t) {
      return [
        { p: [-3.5, 1.22, 0], r: 3.2, c: [0.7, 0.95, 1.05] },
        { p: [-1.25, 0.95, 0.7], r: 1.4, c: [0.3, 0.7, 0.5] },
        { p: [1.45, 2.5, 0.7], r: 3.5, c: V.mul([0.35, 0.9, 1.0], 0.9 + 0.1 * Math.sin(t * 6)) },
        { p: [3.4, 1.8, 2.5], r: 4.5, c: [0.75, 0.3, 0.12] },
        { p: [-1.25, 2.2, 1.6], r: 3, c: [0.5, 0.35, 0.3] },
        { p: [0, 4, 5], r: 14, c: [0.09, 0.11, 0.13] },
      ];
    },
    particles(t) {
      const out = [];
      for (let i = 0; i < 6; i++) { // steam from the bowl
        const life = (t * 0.35 + hash2(i, 4)) % 1;
        out.push({ p: [-1.25 + Math.sin(t + i) * 0.06 - 0.08, 0.95 + life * 0.7, 0.42], c: V.mul([0.5, 0.9, 0.7], 0.9 * (1 - life)), s: 1, m: MAT.SPARK });
      }
      return out;
    },
    labels: spots.map((s) => ({ p: [s.x, 0, 0.8], text: s.name, sub: s.sub })),
  };
})();

// ---------------------------------------------------------------- 阳间
SCENES.yang = (() => {
  // A hillside village lane at night. Cold moonlight and low mist (the 阴间 palette), but the
  // mortal world is alive: warm windows, lanterns along the lane, fireflies over tall grass.
  const laneX = (z) => Math.sin(z * 0.22 + 0.6) * 2.2 - 0.4;
  const laneD = (x, z) => Math.abs(x - laneX(z));
  const H = (x, z) => {
    let h = (fbm(x * 0.13 + 3, z * 0.13 + 1) - 0.5) * 0.9;
    h += smoothstep(2, -12, z) * 1.4;           // the hill rises toward the back
    h -= 0.18 * smoothstep(1.6, 0.4, laneD(x, z)); // the lane is worn into the hill
    return h;
  };
  const houses = [
    { p: [5.4, 0.2], ry: -1.15, w: 5.2, d: 3.6, seed: 2, roofH: 1.6 },
    { p: [0.9, -8.2], ry: 0.12, w: 6.4, d: 4.0, seed: 5, roofH: 1.9, wallH: 2.7 },
    { p: [-6.6, -5.0], ry: 0.55, w: 4.4, d: 3.2, seed: 9, roofH: 1.4 },
    { p: [8.2, -7.6], ry: -0.5, w: 4.6, d: 3.4, seed: 13, roofH: 1.5 },
    { p: [-3.2, -13.5], ry: 0.2, w: 5.0, d: 3.4, seed: 17, roofH: 1.6 },
  ];
  const laneLanterns = [3.8, -1.2, -5.6].map((z, i) => { const x = laneX(z) + (i % 2 ? -1.15 : 1.15); return [x, H(x, z), z]; });
  const personPos = [laneX(1.6) + 0.15, 0, 1.6];
  personPos[1] = H(personPos[0], personPos[2]);
  const handLantern = V.add(personPos, [-0.8, 1.6, 0.8]);
  // the player; in the game hero.glow follows the hand lantern
  const hero = { p: personPos.slice(), yaw: Math.PI * 0.82, live: false, glow: null };
  const lanternAt = () => hero.glow || handLantern;
  const solids = [];
  const pinePos = [-12.5, 6.5];
  return {
    title: '阳间', subtitle: 'The Mortal World · the village lane at night',
    camera: { target: [1.0, 1.0, -1.2], pitch: 0.58, yaw: -0.3, viewH: 14.5 },
    shadowBox: { center: [0, 0, -2], half: 18 },
    env: {
      moonDir: [-0.5, 0.62, -0.6], moonCol: [0.22, 0.34, 0.5], sky: [0.02, 0.034, 0.05], ground: [0.01, 0.012, 0.016],
      rim: [0.12, 0.24, 0.3],
      fog: { col: [0.04, 0.07, 0.085], base: -0.7, density: 1.6, amt: 0.25, distStart: 10, distEnd: 30, distAmt: 0.6 },
      exposure: 1.7, water: null, dirt: [0.13, 0.12, 0.11],
      flowers: { a: [0.85, 0.9, 1.0], b: [1.0, 0.85, 0.5], density: 0.012 },
      wind: 0.6, bg: 0.5, fg: 1.5, glow: 1.0, vignette: 0.5, rampGamma: 0.85, rampScale: 0.9, sat: 1.3, tile: 4.2, strokes: true,
      v2: { fineMats: ['GRASS', 'ROOF', 'BRUSH', 'LEAF'], autoFine: 0.08, pack: 1.25, minTone: 0.1, darkGlow: 0.6, glowLod: 2, crisp: 0, key: 0, ground: [0.006, 0.009, 0.014], groundAmt: 0.3, soft: 1, glyphGain: 1.9, cut: 0.06, contrast: 0.08, ao: 0.45,
        autoFine: 0.14, bigMats: ['VOID'], bigThr: 0.05, jitter: 0.35, halo: 0.3, bloomBg: 0.7, split: 0.06 },
      pure: true, pureGain: 2.1, pureCut: 0.07, glowBg: 0.3, glowLod: 2.5, bloomBg: 0.7, fine: { mats: ['GLASS', 'PAPER'], zoneMats: ['CLOTH','SKIN','FUR','GLASS','PAPER','METAL','WOOD','GOLD','FIRE','GHOST','SPARK'], zones: () => hero.live ? [[...V.add(hero.p, [0, 1.2, 0]), 1.8], [...lanternAt(), 0.8]] : [[...V.add(hero.p, [0, 1.4, 0]), 2.0], [...lanternAt(), 0.9]] },
    },
    build() {
      const mb = new MeshBuilder();
      mb.terrain(H, -20, 20, -22, 14, 0.3,
        (x, z) => V.lerp([0.03, 0.075, 0.065], [0.08, 0.1, 0.045], fbm(x * 0.25 + 9, z * 0.25)),
        (x, z) => smoothstep(1.5, 0.7, laneD(x, z)),
        null, () => 0);
      const r = rng(11);
      solids.length = 0;
      // flagstones along the lane
      for (let z = 9; z > -11; z -= 0.5) {
        const cx = laneX(z);
        for (let k = -1; k <= 1; k++) {
          if (r() < 0.22) continue;
          const x = cx + k * 0.48 + r.range(-0.07, 0.07);
          mb.box([x, H(x, z) + 0.03, z + r.range(-0.05, 0.05)], [r.range(0.34, 0.44), 0.07, r.range(0.34, 0.44)], V.mul(hex('#5b5e64'), r.range(0.65, 1.05)), MAT.STONE);
        }
      }
      houses.forEach((hs) => {
        const [x, z] = hs.p;
        mb.with(M4.chain(M4.translate(x, H(x, z) - 0.1, z), M4.rotY(hs.ry)), () => villageHouse(mb, hs.w, hs.d, hs));
        solids.push({ x, z, ry: hs.ry, hw: hs.w / 2 + 0.3, hd: hs.d / 2 + 0.3 });
      });
      // dry-stone walls bordering the lane
      for (const [w, sd] of [[[[2.3, 8.5], [2.6, 5.5], [2.2, 3.2]], 4], [[[-2.8, -1.0], [-3.4, -4.0], [-3.0, -7.0]], 8]]) {
        stoneWall(mb, w.map(([x, z]) => [x, H(x, z), z]), 0.6, sd);
        for (let k = 0; k < w.length - 1; k++) solids.push({ ax: w[k][0], az: w[k][1], bx: w[k + 1][0], bz: w[k + 1][1], r: 0.35 });
      }
      // the great pine leaning over the lane, and smaller ones behind
      mb.with(M4.chain(M4.translate(pinePos[0], H(...pinePos), pinePos[1]), M4.rotZ(-0.12)), () => brushPine(mb, 31, 1.35));
      solids.push({ x: pinePos[0], z: pinePos[1], r: 0.6 });
      [[-9.5, -9, 1.1, 33], [12, -3, 1.0, 35], [-14, -2, 1.15, 37], [5.5, -14, 1.2, 39]]
        .forEach(([x, z, s, sd]) => { mb.with(M4.translate(x, H(x, z), z), () => brushPine(mb, sd, s, hex('#3f7f7a'))); solids.push({ x, z, r: 0.5 * s }); });
      // stone lanterns with warm candlelight along the lane
      laneLanterns.forEach((p) => { mb.with(M4.translate(...p), () => stoneLantern(mb, [1.0, 0.6, 0.25], 0.75)); solids.push({ x: p[0], z: p[2], r: 0.4 }); });
      // a well and stacked firewood by the first house
      mb.with(M4.translate(3.4, H(3.4, -2.6), -2.6), () => well(mb));
      solids.push({ x: 3.4, z: -2.6, r: 0.7 }, { x: 6.6, z: 3.2, r: 0.7 });
      for (let i = 0; i < 5; i++) mb.tube([6.6, H(6.6, 3.2) + 0.12 + i * 0.12, 2.6 + (i % 2) * 0.05], [6.6, H(6.6, 3.2) + 0.12 + i * 0.12, 3.8], 0.07, 0.07, 5, hex('#4a3524'), MAT.WOOD, 0, { cap: true });
      // tall grass tufts in the foreground and around the walls
      for (let i = 0; i < 130; i++) {
        const x = r.range(-12, 12), z = r.range(-6, 10);
        if (laneD(x, z) < 1.6) continue;
        if (houses.some((hs) => Math.hypot(x - hs.p[0], z - hs.p[1]) < hs.w * 0.6)) continue;
        mb.with(M4.translate(x, H(x, z), z), () => grassTuft(mb, 100 + i, r.range(0.6, 1.2)));
      }
      // rocks
      for (let i = 0; i < 18; i++) {
        const x = r.range(-12, 12), z = r.range(-10, 10);
        if (laneD(x, z) < 1.8) continue;
        const rs = [r.range(0.2, 0.5), r.range(0.14, 0.32), r.range(0.2, 0.45)];
        mb.blob([x, H(x, z) - 0.05, z], rs, { col: V.mul(hex('#585c63'), 0.8), mat: MAT.STONE, seed: i, noise: 0.3, lat: 5, lon: 7 });
        solids.push({ x, z, r: Math.max(rs[0], rs[2]) * 0.8 });
      }
      // a string of paper lanterns between the first house and the pine
      const a = [3.0, H(3, 1.2) + 3.2, 1.2], b = [-2.3, H(-2.3, 1.6) + 3.6, 1.6];
      let prev = a;
      for (let i = 1; i <= 6; i++) {
        const t = i / 6, p = V.add(V.lerp(a, b, t), [0, -Math.sin(t * Math.PI) * 0.7, 0]);
        mb.tube(prev, p, 0.01, 0.01, 3, C.barkDark, MAT.WOOD); prev = p;
        if (i < 6) mb.with(M4.translate(...V.add(p, [0, -0.35, 0])), () => paperLantern(mb, i % 2 ? [1.0, 0.35, 0.15] : [1.0, 0.7, 0.3], 0.55));
      }
      // the player, a person walking up the lane with a hand lantern
      if (!hero.live) mb.with(M4.chain(M4.translate(...personPos), M4.rotY(Math.PI * 0.82), M4.scale(1.5, 1.5, 1.5)), () => person(mb, { step: 0.5 }));
      return mb.build();
    },
    lights(t) {
      const L = [];
      laneLanterns.forEach((p, i) => L.push({ p: V.add(p, [0, 0.95, 0]), r: 4.5, c: V.mul([1.2, 0.55, 0.2], 1.0 + 0.12 * Math.sin(t * 8 + i * 2)) }));
      L.push({ p: lanternAt(), r: 7.5, c: V.mul([1.5, 0.95, 0.5], 1.0 + 0.08 * Math.sin(t * 9) + 0.04 * Math.sin(t * 23)) });
      houses.slice(0, 4).forEach((hs, i) => {
        const [x, z] = hs.p, f = [Math.sin(hs.ry), 0, Math.cos(hs.ry)];
        L.push({ p: [x + f[0] * (hs.d / 2 + 1.0), H(x, z) + 1.4, z + f[2] * (hs.d / 2 + 1.0)], r: 5.5, c: V.mul([1.1, 0.55, 0.22], 0.9 + 0.05 * Math.sin(t * 3 + i)) });
      });
      L.push({ p: [0.4, H(0.4, 1.4) + 2.6, 1.4], r: 4.0, c: [1.0, 0.45, 0.2] });
      return L;
    },
    particles(t) {
      const out = [];
      for (let i = 0; i < 46; i++) { // fireflies over the grass
        const ph = hash2(i, 5) * 40;
        const k = Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 + ph), 3);
        const x = (hash2(i, 6) - 0.5) * 22 + Math.sin(t * 0.3 + ph) * 0.8;
        const z = (hash2(i, 7) - 0.5) * 18 + Math.cos(t * 0.25 + ph) * 0.8;
        out.push({ p: [x, H(x, z) + 0.4 + hash2(i, 8) * 1.4 + Math.sin(t + ph) * 0.15, z], c: V.mul([0.75, 1.0, 0.45], 0.15 + 1.1 * k), s: 1, m: MAT.SPARK });
      }
      return out;
    },
    game: {
      hero, solids, form: 'person',
      camera: { pitch: 0.74, yaw: -0.3, viewH: 11.5, lead: [0, 0, -1.0] },
      bounds: [-12.5, 12.5, -12, 10],
      speed: 2.6, radius: 0.35,
      ground: (x, z) => H(x, z),
      surface: (x, z) => H(x, z),
      blocked: () => false,
      // the lantern on its stick, in the person's own frame (x right, z forward, already scaled)
      glowLocal: [0.42, 1.37, 1.12],
      exits: [{ x: laneX(-10.6), z: -10.6, r: 1.1, to: 'tian', text: '登天 · up the lane to 天间' }],
    },
    labels: [],
  };
})();

// 阳间 by day: the same lane under a high spring sun, warm light and long cool shadows
SCENES.yangday = (() => {
  const night = SCENES.yang;
  return Object.assign({}, night, {
    title: '阳间 · 昼', subtitle: 'The Mortal World · the village lane by day',
    env: Object.assign({}, night.env, {
      moonDir: [-0.5, 0.7, 0.5], moonCol: [3.4, 3.0, 2.4], sky: [0.55, 0.7, 0.95], ground: [0.35, 0.32, 0.2],
      rim: [0.5, 0.55, 0.6],
      fog: { col: [0.72, 0.82, 0.92], base: -0.7, density: 0.8, amt: 0.15, distStart: 12, distEnd: 40, distAmt: 0.55 },
      exposure: 1.5, sat: 1.5, glowBg: 0.45, glowLod: 2.5, bloomBg: 0.5, glow: 0.4, pureGain: 1.6, pureCut: 0.0, shadowK: 0.75, ao: 0.3, ground2: [0.03, 0.04, 0.05],
      flowers: { a: [1.0, 0.55, 0.65], b: [1.0, 0.9, 0.4], density: 0.03 },
      v2: { fineMats: ['GRASS', 'ROOF', 'BRUSH', 'LEAF'], autoFine: 0.08, pack: 1.25, minTone: 0.1, darkGlow: 0.7, glowLod: 2, crisp: 0, key: 0, ground: [0.02, 0.03, 0.04], groundAmt: 0.3, soft: 1, glyphGain: 1.5, cut: 0.0, contrast: 0.1, ao: 0.3, shadow: 0.7,
        autoFine: 0.14, bigMats: ['VOID'], bigThr: 0.05, jitter: 0.35, halo: 0.15, bloomBg: 0.5, split: 0.06 },
    }),
    lights: () => [],
    particles: () => [],
  });
})();


// ---------------------------------------------------------------- 天间
SCENES.tian = (() => {
  // The heavenly city. A white marble stairway climbs to a great hall hung with silk; a tower of
  // balconies rises out of frame on the left; the sea of clouds opens on the right. Hard sun from
  // behind the hall throws long shadows and shafts of light down the steps.
  const N = 64, run = 0.62, rise = 0.27, z0 = 12, W = 9;
  const stepY = (i) => i * rise, stepZ = (i) => z0 - i * run;
  const topY = stepY(N), topZ = stepZ(N);
  const landing = (i) => i === 22 || i === 44;
  const pigPos = [3.4, 6.2, 4.2];
  const hero = { p: pigPos.slice(), yaw: -0.55, live: false };
  const pines = [[-W / 2 - 2.0, 24, 1.2, 61], [W / 2 + 2.6, 36, 1.2, 63], [-W / 2 - 2.4, 46, 1.1, 65]];
  return {
    title: '天间', subtitle: 'The Heavenly Realm · the stair to the hall above the clouds',
    camera: { target: [0.6, 10.5, -14], pitch: -0.14, yaw: -0.08, viewH: 13, fov: 0.95, dist: 25 },
    shadowBox: { center: [0, 8, -14], half: 34 },
    env: {
      // high clear sun from the right: white marble blazing, the hall's red pillars and the crowd's
      // parasols cut out by long, crisp shadows. Shadows carry the picture here, the way glow does at night.
      moonDir: [0.72, 0.5, 0.25], moonCol: [2.6, 2.2, 1.65], sky: [0.16, 0.2, 0.3], ground: [0.16, 0.13, 0.1],
      rim: [0.7, 0.62, 0.45],
      fog: { col: [1.0, 0.92, 0.8], base: -2.5, density: 0.5, amt: 0.3, distStart: 22, distEnd: 80, distAmt: 0.7 },
      rays: { amt: 0.18, len: 40, col: [1.0, 0.88, 0.66] },
      exposure: 1.05, water: null, dirt: [0.5, 0.45, 0.4],
      flowers: { a: [1, 0.9, 0.6], b: [1, 1, 1], density: 0.0 },
      strokes: true, pure: true, ink: true, wb: [1, 0.95, 0.88], ground2: [0.06, 0.055, 0.05], glowBg: 1.0, glowLod: 3, bloomBg: 0.6, glow: 0.5,
      inkPaper: 0.7,
      fine: { mats: ['GOLD'], zoneMats: ['CLOTH','SKIN','FUR','GLASS','PAPER','METAL','WOOD','GOLD','FIRE','GHOST','SPARK','CLOUD','EYE','SILK'], zones: () => [[...hero.p, hero.live ? 2.6 : 3.0]] },
      wind: 0.5, fg: 1.3, vignette: 0.35, rampGamma: 0.85, rampScale: 0.95, sat: 1.5,
      voidTop: [0.86, 0.85, 0.82], ao: 0.15, tile: 1.6,
      v2: { voidFill: 0.05, contrast: 0.12, deep: 0.15, pack: 1.25, autoFine: 0.06, minTone: 0.2, darkGlow: 0.7, glowLod: 2.5, crisp: 0, key: 2, ground: [0.46, 0.53, 0.64], glyphGain: 1.5, groundAmt: 0.15, soft: 1, groundSat: 1.8, ink: 1.2, paper: 0.8, edge: 0.6, shadow: 1, density: 1.0,
        contrast: 0.25, autoFine: 0.1, bigMats: ['VOID', 'CLOUD'], bigThr: 0.06, jitter: 0.3, halo: 0.3, sunBloom: 0.3, sharpen: 1.8, palette: 1.0 },
    },
    build() {
      const mb = new MeshBuilder();
      const r = rng(21);
      // sea of clouds all around and below
      const cloudH = (x, z) => -3 + (fbm(x * 0.06 + 2, z * 0.06) - 0.5) * 4 + (fbm(x * 0.25, z * 0.25) - 0.5) * 0.8;
      mb.terrain(cloudH, -90, 90, -120, 30, 1.0, (x, z) => V.lerp([0.98, 0.95, 0.9], [1, 0.98, 0.95], fbm(x * 0.1, z * 0.1)), () => 0, () => MAT.CLOUD, () => 0);
      // the stairway: steps, side balustrades with posts, two landings
      for (let i = 0; i < N; i++) {
        const y = stepY(i), z = stepZ(i);
        const deep = landing(i) ? run * 4 : run;
        mb.box([0, y - 0.5, z - deep / 2 + run / 2], [W, 1.0 + rise, deep + 0.02], i % 2 ? TIAN.marble : TIAN.marbleShade, MAT.MARBLE);
        if (i % 3 === 0) for (const sx of [-1, 1]) {
          mb.box([sx * (W / 2 + 0.2), y + 0.55, z], [0.32, 1.1, 0.32], TIAN.marble, MAT.MARBLE);
          mb.blob([sx * (W / 2 + 0.2), y + 1.2, z], [0.18, 0.2, 0.18], { col: TIAN.marble, mat: MAT.MARBLE, noise: 0, lat: 4, lon: 6 });
        }
      }
      for (const sx of [-1, 1]) {
        // rails and the solid stringer under them
        for (let i = 0; i < N; i += 3) {
          const a = [sx * (W / 2 + 0.2), stepY(i) + 0.95, stepZ(i)], b = [sx * (W / 2 + 0.2), stepY(Math.min(i + 3, N)) + 0.95, stepZ(Math.min(i + 3, N))];
          mb.tube(a, b, 0.09, 0.09, 4, TIAN.marble, MAT.MARBLE);
        }
        mb.with(M4.chain(M4.translate(sx * (W / 2 + 0.6), topY / 2 - 1.5, (z0 + topZ) / 2), M4.rotX(Math.atan2(rise, run))), () =>
          mb.box([0, 0, 0], [0.9, 3.0, Math.hypot(topY, z0 - topZ) + 2], TIAN.marbleShade, MAT.MARBLE));
      }
      // the great hall on the upper terrace
      mb.box([0, topY - 0.6, topZ - 9], [40, 1.2, 20], TIAN.marble, MAT.MARBLE);
      mb.with(M4.translate(0, topY, topZ - 9), () => palaceHall(mb, { w: 26, d: 11, colH: 9, bays: 7, seed: 3 }));
      // lanterns under the hall eaves and along the stair, so the heaven glows from within
      for (let k = -3; k <= 3; k++) {
        const lp = [k * 3.6, topY + 7.4, topZ - 2.6];
        mb.tube(V.add(lp, [0, 0.9, 0]), V.add(lp, [0, 0.45, 0]), 0.03, 0.03, 4, [0.3, 0.2, 0.1], MAT.WOOD);
        mb.blob(lp, [0.42, 0.55, 0.42], { col: [1.0, 0.55, 0.25], mat: MAT.PAPER, aux: 1.4, noise: 0, lat: 6, lon: 10 });
      }
      for (let i = 6; i < N; i += 9) for (const sx of [-1, 1])
        mb.blob([sx * (W / 2 + 0.2), stepY(i) + 1.75, stepZ(i)], [0.22, 0.3, 0.22], { col: [1.0, 0.62, 0.3], mat: MAT.PAPER, aux: 1.2, noise: 0, lat: 5, lon: 8 });
      // tower rising out of frame on the left
      // a lesser hall on the right, at the cloud edge, and the cliff it stands on
      mb.blob([17, 1, -22], [9, 7, 8], { col: hex('#cfc6b4'), mat: MAT.STONE, noise: 0.35, seed: 5, lat: 7, lon: 10 });
      mb.with(M4.chain(M4.translate(16, 7.6, -22), M4.rotY(-0.55)), () => palaceHall(mb, { w: 12, d: 7, colH: 5.5, bays: 4, seed: 8, openBays: 0.5 }));
      // floating islands with pavilions far out over the clouds
      [[38, 9, -48, 1.6], [58, 15, -70, 2.2], [26, 18, -78, 1.8]].forEach(([x, y, z, s], i) => {
        mb.blob([x, y - 1.4 * s, z], [3.2 * s, 2.0 * s, 3.0 * s], { col: hex('#cbbfae'), mat: MAT.STONE, noise: 0.5, seed: 50 + i, lat: 6, lon: 10 });
        mb.with(M4.chain(M4.translate(x, y, z), M4.scale(s, s, s)), () => pavilion(mb));
      });
      // pines by the stair, to throw dappled shade across the steps
      pines.forEach(([x, i, s, sd]) =>
        mb.with(M4.translate(x, stepY(i) - 0.4, stepZ(i)), () => brushPine(mb, sd, s, hex('#5d7a5c'))));
      // the crowd of the heavenly court on the steps
      for (let k = 0; k < 64; k++) {
        const i = 3 + Math.floor(Math.pow(r(), 1.3) * (N - 12));
        const x = r.range(-W / 2 + 0.6, W / 2 - 0.6) * (r() < 0.3 ? 0.4 : 1);
        mb.with(M4.chain(M4.translate(x, stepY(i), stepZ(i) - run * 0.3), M4.rotY(r.range(-0.5, 0.5) + (r() < 0.6 ? Math.PI : 0)), M4.scale(1.05, 1.05, 1.05)), () => robedFigure(mb, 300 + k, { parasol: r() < 0.4 }));
      }
      // the player: the flying pig, gliding up beside the stairs
      if (!hero.live) mb.with(M4.chain(M4.translate(...pigPos), M4.rotY(-0.55), M4.rotX(0.15), M4.rotZ(0.06), M4.scale(1.3, 1.3, 1.3)), () => flyingPig(mb, { elegant: true }));
      return mb.build();
    },
    lights(t) {
      const L = [{ p: V.add(hero.p, [-2.6, 1.6, 2.4]), r: 6, c: [0.5, 0.4, 0.32] }];
      for (let k = -3; k <= 3; k += 2) L.push({ p: [k * 3.6, topY + 6.6, topZ - 1.6], r: 12, c: V.mul([1.0, 0.62, 0.3], 1.3 + 0.08 * Math.sin(t * 3 + k)) });
      for (let i = 6; i < N; i += 18) for (const sx of [-1, 1]) L.push({ p: [sx * (W / 2 + 0.2), stepY(i) + 1.75, stepZ(i)], r: 5, c: [1.0, 0.6, 0.3] });
      return L.slice(0, 12);
    },
    particles(t) {
      const out = [];
      for (let i = 0; i < 90; i++) { // dust and petals glinting in the light shafts
        const life = (t * 0.04 + hash2(i, 1)) % 1;
        const x = (hash2(i, 2) - 0.5) * 22, z = 8 - hash2(i, 3) * 40;
        out.push({ p: [x + Math.sin(t * 0.5 + i) * 0.6, 1 + (12 - z * 0.35) * (0.2 + life), z], c: V.mul([1, 0.92, 0.75], 1.3 * Math.sin(life * Math.PI)), s: 1, m: MAT.SPARK });
      }
      return out;
    },
    game: {
      hero, form: 'pig',
      solids: pines.map(([x, i, s]) => ({ x, z: stepZ(i), r: 0.9 * s })),
      // a fixed-angle game camera (orthographic, so the world does not swim as it follows the pig)
      camera: { pitch: 0.42, yaw: -0.08, viewH: 15, lead: [0, 0, -2.2] },
      bounds: [-14, 16, topZ - 3, 13],
      speed: 4.2, radius: 0.6,
      // the pig glides a little above the steps, so it rises as it climbs toward the hall
      ground: (x, z) => clamp((z0 - z) / run, 0, N) * rise + 2.6 + (z < topZ ? 0.4 : 0),
      surface: (x, z) => clamp((z0 - z) / run, 0, N) * rise + (z < topZ ? 0.4 : 0),
      blocked: () => false,
      exits: [{ x: 0, z: topZ - 2.6, r: 1.6, to: 'yin', text: '归 · back down to 阴间' }],
    },
    labels: [],
  };
})();

// ---------------------------------------------------------------- turnarounds for the other forms
function turnaround({ title, subtitle, build, xs, viewH, targetY, env, lights, ground, labels, y = 0 }) {
  const views = [0, -Math.PI * 0.25, -Math.PI * 0.5, Math.PI];
  return {
    title, subtitle,
    camera: { target: [0, targetY, 0], pitch: 0.16, yaw: 0, viewH },
    shadowBox: { center: [0, 0, 0], half: 8 },
    env,
    build() {
      const mb = new MeshBuilder();
      ground(mb);
      views.forEach((a, i) => mb.with(M4.chain(M4.translate(xs[i], y, 0), M4.rotY(a)), () => build(mb, i)));
      return mb.build();
    },
    lights,
    particles: () => [],
    labels: (labels || ['front', 'three-quarter', 'side', 'back']).map((text, i) => ({ p: [xs[i], 0, 0.7], text })),
  };
}

SCENES.person = turnaround({
  title: '阳间 · 人', subtitle: 'The Person · your form in the mortal world',
  xs: [-2.1, -0.7, 0.7, 2.1], viewH: 2.9, targetY: 1.0,
  build: (mb) => person(mb),
  env: stageEnv({ sat: 1.6, redKeep: 0, moonCol: [0.25, 0.32, 0.5], rim: [0.3, 0.35, 0.6],
    fog: { col: [0.05, 0.035, 0.04], base: -0.2, density: 1.6, amt: 0.3, distStart: 1.5, distEnd: 9, distAmt: 0.9 },
    dirt: [0.12, 0.09, 0.07], flowers: { a: [1, 0.4, 0.5], b: [1, 0.8, 0.3], density: 0.05 },
    v2: { autoFine: 0.1, pack: 1.25, minTone: 0.1, darkGlow: 0.6, glowLod: 2, crisp: 0, key: 0, ground: [0.008, 0.008, 0.012], groundAmt: 0.3, soft: 1, glyphGain: 1.8, cut: 0.03, contrast: 0.08, ao: 0.4,
      autoFine: 0.12, jitter: 0.3, halo: 0.3, bloomBg: 0.7 } }),
  lights: (t) => [-2.1, -0.7, 0.7, 2.1].map((x, i) => ({ p: [x + 0.6, 1.3, 1.2], r: 2.6, c: V.mul([1.0, 0.7, 0.4], 0.9 + 0.08 * Math.sin(t * 8 + i)) }))
    .concat([{ p: [0, 3, -2], r: 8, c: [0.5, 0.2, 0.15] }]),
  ground: (mb) => stageGround(mb),
});

SCENES.pig = turnaround({
  title: '天间 · 天蓬', subtitle: 'The Flying Pig · your form in the heavenly realm',
  xs: [-3.6, -1.25, 1.25, 3.6], viewH: 5.2, targetY: 1.15, y: 0.3,
  build: (mb) => flyingPig(mb),
  env: {
    // the same blue hour as 天间: cool moonlight from the right, a warm lantern glow from the front
    moonDir: [0.7, 0.55, 0.35], moonCol: [0.9, 1.0, 1.3], sky: [0.06, 0.07, 0.14], ground: [0.04, 0.04, 0.06],
    rim: [0.45, 0.55, 0.9],
    fog: { col: [0.2, 0.25, 0.45], base: -1, density: 0.6, amt: 0.2, distStart: 2, distEnd: 12, distAmt: 0.8 },
    exposure: 1.4, water: null, dirt: [0.5, 0.45, 0.4], flowers: { a: [1, 1, 1], b: [1, 1, 1], density: 0 },
    wind: 0.4, fg: 1.3, glow: 1.0, vignette: 0.4, rampGamma: 0.8, rampScale: 0.95, sat: 1.4, ao: 0.25,
    voidTop: [0.03, 0.05, 0.14], pure: true, ground2: [0.008, 0.012, 0.03], glowBg: 0.32, glowLod: 2.5, bloomBg: 0.85, pureGain: 1.6, pureCut: 0.03,
    fine: { mats: ['SKIN', 'EYE', 'SPARK', 'CLOUD'] },
    v2: { voidFill: 0.06, pack: 1.25, minTone: 0.1, glowLod: 2, darkGlow: 0.6, crisp: 0, key: 0, ground: [0.008, 0.012, 0.03], groundAmt: 0.3, soft: 1, glyphGain: 1.6, cut: 0.03, contrast: 0.08, ao: 0.25,
      autoFine: 0.12, bigMats: ['VOID'], bigThr: 0.04, jitter: 0.3, halo: 0.3, bloomBg: 0.8 },
  },
  lights: () => [-3.6, -1.25, 1.25, 3.6].map((x) => ({ p: [x - 0.6, 2.2, 2.2], r: 4.5, c: [1.4, 1.0, 0.75] })),
  ground: (mb) => mb.terrain((x, z) => (fbm(x * 0.3 + 2, z * 0.3) - 0.5) * 0.6 - 1.5, -10, 10, -8, 3, 0.3,
    () => [0.85, 0.88, 0.98], () => 0, () => MAT.CLOUD, () => 0),
});
