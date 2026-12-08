'use strict';
// 人间 for the demo storyline: the same river as 阴间 (the same land, the same banks), in the mortal world.
//   ren       by day, before the bridge: a bridge site with stakes, a pile of good timber, a pine wood on the far bank
//   renBridge by day, the bridge built (of rotten wood)
//   renNight  seven days later, at night: the same bridge under lanterns
// The shape of the land comes from SCENES.yin.geo so the two worlds stay the same map.

function makeRen(variant) {
  const yin = SCENES.yin, { H, riverZ, riverD, edgeD, steep, WATER_Y, RIM_X } = yin.geo;
  const night = variant === 'night', built = variant !== 'site';
  const Y0 = WATER_Y + 0.25;   // the bridge's base, as in 阴间
  // the player starts on the far bank, across from where the lamp woke in 阴间
  const start = [0.9, 0, -7.0];
  const hero = { p: [start[0], H(start[0], start[2]), start[2]], yaw: Math.PI * 0.05, live: false, glow: null };
  const solids = [];
  const lanterns = yin.geo.lanterns;
  // the far bank's village (one town) and the near bank's (the other)
  const houses = [
    { p: [-5.2, -11.2], ry: 0.25, w: 4.4, d: 3.0, seed: 3, roofH: 1.4 },
    { p: [5.6, -12.4], ry: -0.2, w: 4.8, d: 3.2, seed: 7, roofH: 1.5 },
    { p: [-6.8, 11.2], ry: Math.PI + 0.35, w: 4.4, d: 3.0, seed: 11, roofH: 1.4 },
    { p: [7.0, 11.4], ry: Math.PI - 0.35, w: 4.0, d: 2.8, seed: 13, roofH: 1.3 },
  ];
  // the pine wood on the far bank, left of the path: where the rotten logs lie
  const pines = [[-7.2, -7.2, 1.0, 41], [-9.6, -6.2, 1.15, 43], [-11.8, -8.0, 1.05, 45], [-8.4, -9.6, 1.2, 47], [-12.2, -4.2, 1.0, 49],
    [-10.4, -11.4, 1.1, 51], [-6.6, -9.8, 0.9, 53], [-13.0, -10.2, 1.0, 55], [9.5, -12, 1.2, 57], [12, -1, 1.0, 59], [-12, -2.6, 0.95, 61]];
  const willows = [[-5.5, -6.2, 1, 3], [5.8, -5.4, 1.1, 5], [-6.8, 5.0, 1.15, 8], [7.4, 4.2, 0.95, 11]];
  const sunEnv = {
    moonDir: [-0.45, 0.72, 0.5], moonCol: [3.2, 2.85, 2.3], sky: [0.5, 0.66, 0.9], ground: [0.3, 0.3, 0.2],
    rim: [0.5, 0.55, 0.6],
    fog: { col: [0.74, 0.82, 0.9], base: WATER_Y, density: 0.7, amt: 0.12, distStart: 12, distEnd: 34, distAmt: 0.75 },
    exposure: 1.5, water: { y: WATER_Y, col: [0.05, 0.16, 0.2] }, dirt: [0.42, 0.33, 0.22],
    flowers: { a: [1.0, 0.55, 0.65], b: [1.0, 0.9, 0.4], density: 0.03 },
    wind: 0.6, bg: 0.5, fg: 1.5, glow: 0.4, vignette: 0.4, rampGamma: 0.85, rampScale: 0.9, sat: 1.45, tile: 4.2, strokes: true,
    pure: true, pureGain: 1.6, pureCut: 0.0, glowBg: 0.45, glowLod: 2.5, bloomBg: 0.5, shadowK: 0.75, ao: 0.3, ground2: [0.03, 0.04, 0.05],
    v2: { fineMats: ['GRASS', 'ROOF', 'BRUSH', 'LEAF'], pack: 1.25, minTone: 0.1, darkGlow: 0.7, glowLod: 2, crisp: 0, key: 0, ground: [0.02, 0.03, 0.04], groundAmt: 0.3, soft: 1, glyphGain: 1.5, cut: 0.0, contrast: 0.1, ao: 0.3, shadow: 0.7,
      autoFine: 0.14, bigMats: ['VOID'], bigThr: 0.05, jitter: 0.35, halo: 0.15, bloomBg: 0.5, split: 0.06 },
    fine: { mats: ['GLASS', 'PAPER'], zoneMats: ['CLOTH', 'SKIN', 'FUR', 'GLASS', 'PAPER', 'METAL', 'WOOD', 'GOLD', 'FIRE', 'GHOST', 'SPARK', 'SILK', 'EYE'], zones: () => [[...V.add(hero.p, [0, 1.2, 0]), 1.8]] },
  };
  // night: the 阳间 lane's night (which is the 阴间's moonlight and mist, with warm lights)
  const nightEnv = Object.assign({}, SCENES.yang.env, {
    fog: { col: [0.04, 0.07, 0.085], base: WATER_Y, density: 1.6, amt: 0.25, distStart: 9, distEnd: 28, distAmt: 0.6 },
    water: { y: WATER_Y, col: [0.012, 0.03, 0.04] },
    v2: Object.assign({}, SCENES.yang.env.v2),
    fine: { mats: ['GLASS', 'PAPER'], zoneMats: ['CLOTH', 'SKIN', 'FUR', 'GLASS', 'PAPER', 'METAL', 'WOOD', 'GOLD', 'FIRE', 'SPARK', 'SILK'], zones: () => [[...V.add(hero.p, [0, 1.2, 0]), 1.8]] },
  });
  return {
    title: '人间', subtitle: night ? 'The Mortal World · seven days later' : 'The Mortal World · the river crossing',
    camera: { target: [0.4, 0.9, -4], pitch: 0.56, yaw: 0.22, viewH: 11 },
    shadowBox: { center: [0, 0, 0], half: 22 },
    env: night ? nightEnv : sunEnv,
    build() {
      const mb = new MeshBuilder();
      mb.terrain(H, -18.5, 18.5, -24, 16, 0.33,
        (x, z) => steep(x, z) > 1.1
          ? V.mul(night ? [0.2, 0.21, 0.22] : [0.42, 0.4, 0.37], 0.65 + 0.45 * fbm(x * 0.6, H(x, z) * 2.2))
          : (night ? V.lerp([0.03, 0.075, 0.065], [0.08, 0.1, 0.045], fbm(x * 0.25 + 9, z * 0.25))
            : V.lerp([0.16, 0.32, 0.1], [0.3, 0.36, 0.12], fbm(x * 0.2, z * 0.2))),
        (x, z) => smoothstep(1.4, 0.6, Math.abs(x)) * smoothstep(5.2, 6.5, Math.abs(z)),
        (x, z) => steep(x, z) > 1.1 ? MAT.STONE : MAT.GRASS,
        (x, z) => smoothstep(5.6, 4.0, riverD(x, z)) * (H(x, z) > WATER_Y + 0.15 ? 1 : 0));
      solids.length = 0;
      mb.quad([-RIM_X, WATER_Y, 6], [RIM_X, WATER_Y, 6], [RIM_X, WATER_Y, -6], [-RIM_X, WATER_Y, -6], [0, 0, 0], MAT.WATER);
      // the path to the crossing on both banks
      const r = rng(7);
      for (const [za, zb] of [[5.9, 14], [-6.2, -12.5]]) for (let z = za; za > 0 ? z < zb : z > zb; z += za > 0 ? 0.55 : -0.55) for (let x = -0.9; x <= 0.9; x += 0.6) {
        if (r() < 0.2) continue;
        mb.box([x + r.range(-0.08, 0.08), H(x, z) + 0.02, z], [0.5, 0.08, 0.45], V.mul(night ? C.stoneDark : hex('#8a8478'), r.range(0.7, 1.1)), MAT.STONE);
      }
      if (built) woodBridge(mb, Y0, { waterY: WATER_Y, gap: new Set([19]), kind: (i) => [7, 8, 13, 24, 25, 30].includes(i) ? 'rotten' : 'sound' });
      else bridgeSite(mb, Y0);
      lanterns.forEach((p) => { mb.with(M4.translate(...p), () => stoneLantern(mb, [1.0, 0.6, 0.25], 0.85)); solids.push({ x: p[0], z: p[2], r: 0.45 }); });
      houses.forEach((hs) => {
        const [x, z] = hs.p;
        mb.with(M4.chain(M4.translate(x, H(x, z) - 0.1, z), M4.rotY(hs.ry)), () => villageHouse(mb, hs.w, hs.d, Object.assign({ doorGlow: night ? 1.1 : 0.15 }, hs)));
        solids.push({ x, z, ry: hs.ry, hw: hs.w / 2 + 0.3, hd: hs.d / 2 + 0.3 });
      });
      willows.forEach(([x, z, s, sd]) => { mb.with(M4.translate(x, H(x, z), z), () => willow(mb, sd, s)); solids.push({ x, z, r: 0.45 * s }); });
      pines.forEach(([x, z, s, sd]) => { mb.with(M4.translate(x, H(x, z), z), () => brushPine(mb, sd, s, hex(night ? '#3f7f7a' : '#4f8a4a'))); solids.push({ x, z, r: 0.5 * s }); });
      // undergrowth in the wood, reeds by the water
      for (let i = 0; i < 70; i++) {
        const x = r.range(-14, -4), z = r.range(-12.5, -4.5);
        if (steep(x, z) > 0.9 || H(x, z) < WATER_Y + 0.2 || edgeD(x, z) < 1) continue;
        mb.with(M4.translate(x, H(x, z), z), () => grassTuft(mb, 300 + i, r.range(0.5, 0.9), hex(night ? '#3d6a4a' : '#5a8a3a')));
      }
      for (let i = 0; i < 60; i++) {
        const x = r.range(-14, 14); if (Math.abs(x) < 1.8) continue;
        const z = riverZ(x) + (r() < 0.5 ? -1 : 1) * r.range(3.6, 4.6);
        if (H(x, z) < WATER_Y + 0.1 || edgeD(x, z) < 1) continue;
        mb.with(M4.translate(x, H(x, z), z), () => grassTuft(mb, 500 + i, r.range(0.7, 1.1), hex(night ? '#3a5a44' : '#7a8a3a')));
      }
      // rocks, as in 阴间
      const rr = rng(7); for (let i = 0; i < 400; i++) rr();
      for (let i = 0; i < 20; i++) {
        const x = r.range(-14, 14), z = r.range(-14, 12);
        if (riverD(x, z) < 3 || Math.abs(x) < 1.6 || (x < -4 && z < -4)) continue;
        const rs = [r.range(0.2, 0.6), r.range(0.15, 0.4), r.range(0.2, 0.5)];
        mb.blob([x, H(x, z) - 0.05, z], rs, { col: V.mul(night ? C.stoneDark : hex('#8a8680'), 0.8), mat: MAT.STONE, seed: i, noise: 0.3, lat: 5, lon: 7 });
        solids.push({ x, z, r: Math.max(rs[0], rs[2]) * 0.8 });
      }
      return mb.build();
    },
    lights(t) {
      if (!night) return [];
      const L = lanterns.map((p, i) => ({ p: V.add(p, [0, 1.0, 0]), r: 5, c: V.mul([1.2, 0.6, 0.22], 1.0) }));
      houses.forEach((hs) => {
        const [x, z] = hs.p, f = [Math.sin(hs.ry), 0, Math.cos(hs.ry)];
        L.push({ p: [x + f[0] * (hs.d / 2 + 1.0), H(x, z) + 1.4, z + f[2] * (hs.d / 2 + 1.0)], r: 5.5, c: [1.0, 0.5, 0.2] });
      });
      return L;
    },
    particles(t) {
      if (!night) return [];
      const out = [];
      for (let i = 0; i < 30; i++) { // fireflies by the river
        const ph = hash2(i, 5) * 40, k = Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 + ph), 3);
        const x = (hash2(i, 6) - 0.5) * 24, z = riverZ(x) + (hash2(i, 7) - 0.5) * 9;
        out.push({ p: [x + Math.sin(t * 0.3 + ph) * 0.6, Math.max(H(x, z), WATER_Y) + 0.5 + hash2(i, 8) * 1.2, z], c: V.mul([0.75, 1.0, 0.45], 0.15 + 0.9 * k), s: 1, m: MAT.SPARK });
      }
      return out;
    },
    gameSprites(t, k = 1) {
      // the river runs: ripples drift with the current, glints of sky (by day) or of the lanterns (by night)
      const out = [], wet = (x, z) => H(x, z) < WATER_Y + 0.05 && !(built && Math.abs(x) < 1.05 && Math.abs(z) < 5.5);
      for (let i = 0; i < 60; i++) {
        const x = ((hash2(i, 95) * 30 + t * (0.25 + 0.15 * hash2(i, 96))) % 30) - 15;
        const z = riverZ(x) + (hash2(i, 97) - 0.5) * 4 + Math.sin(t * 0.4 + i) * 0.15;
        if (!wet(x, z)) continue;
        const f = 0.5 + 0.5 * Math.sin(t * 1.7 + i * 2.1);
        out.push({ p: [x, WATER_Y + 0.04, z], c: night ? V.mul([0.3, 0.45, 0.5], f * 0.7) : V.mul([0.85, 0.95, 1.0], 0.35 + 0.5 * f), ch: i % 3 ? '~' : '-', size: 0.55, halo: night ? 0.2 : 0.05 });
      }
      return out;
    },
    game: {
      hero, solids, form: 'person',
      camera: { pitch: 0.6, yaw: 0.22, viewH: 11, lead: [0, 0, -1.0] },
      bounds: [-15, 15, -13.6, 13],
      speed: 2.6, radius: 0.35,
      ground(x, z) {
        let g = H(x, z);
        if (built && Math.abs(x) < 0.9 && Math.abs(z) < 5.5) g = Math.max(g, Y0 + BRIDGE.deck(z));
        return g;
      },
      surface(x, z) { return this.ground(x, z); },
      blocked(x, z) {
        if (built && Math.abs(x) < 0.85 && Math.abs(z) < 5.5) return false;
        return H(x, z) < WATER_Y + 0.12 || edgeD(x, z) < 0.9 || steep(x, z) > 1.3;
      },
      glowLocal: [0.42, 1.37, 1.12],
      exits: [],
    },
    labels: [],
  };
}
SCENES.ren = makeRen('site');
SCENES.renBridge = makeRen('day');
SCENES.renNight = makeRen('night');
