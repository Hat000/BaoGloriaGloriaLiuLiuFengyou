'use strict';
// Look-development scenes, one per world, plus character sheets.

const SCENES = {};

// ---------------------------------------------------------------- 阴间
SCENES.yin = (() => {
  const riverZ = (x) => Math.sin(x * 0.17) * 1.1;
  const riverD = (x, z) => Math.abs(z - riverZ(x));
  const H = (x, z) => {
    let h = 0.4 + (fbm(x * 0.12 + 4, z * 0.12 + 9) - 0.5) * 1.0;
    h += smoothstep(6, 16, -z) * 1.6; // far bank rises into the mist
    h -= 1.9 * smoothstep(4.4, 2.3, riverD(x, z));
    return h;
  };
  const WATER_Y = -0.35;
  const lampPos = [1.3, H(1.3, 6.4) + 0.9, 6.4];
  const flamePos = V.add(lampPos, [0, 0.72, 0.0]);
  const lanterns = [[-1.25, -5.4], [1.25, -5.4], [-1.25, 5.2], [1.25, 5.2], [-2.6, -10.5], [2.6, -10.5]]
    .map(([x, z]) => [x, H(x, z), z]);
  const boat = [-5.2, WATER_Y, riverZ(-5.2) + 0.3];

  return {
    title: '阴间', subtitle: 'The River of Forgetting',
    camera: { target: [0.4, 0.9, 2.2], pitch: 0.56, yaw: 0.22, viewH: 10.5 },
    shadowBox: { center: [0, 0, 0], half: 22 },
    env: {
      moonDir: [-0.45, 0.6, -0.65], moonCol: [0.5, 0.68, 0.82], sky: [0.022, 0.036, 0.05], ground: [0.01, 0.012, 0.016],
      rim: [0.12, 0.22, 0.28],
      fog: { col: [0.045, 0.075, 0.09], base: WATER_Y, density: 1.8, amt: 0.35, distStart: 6, distEnd: 26, distAmt: 0.6 },
      exposure: 1.8, water: { y: WATER_Y, col: [0.012, 0.03, 0.04] }, dirt: [0.11, 0.1, 0.1],
      flowers: { a: [1.0, 0.07, 0.05], b: [0.85, 0.05, 0.12], density: 0.03 },
      wind: 0.6, bg: 0.55, fg: 1.7, sat: 0.06, redKeep: 1, glow: 1.0, vignette: 0.45, rampGamma: 0.8,
    },
    build() {
      const mb = new MeshBuilder();
      mb.terrain(H, -22, 22, -24, 16, 0.35,
        (x, z) => V.lerp([0.07, 0.11, 0.1], [0.11, 0.12, 0.1], fbm(x * 0.2, z * 0.2)),
        (x, z) => smoothstep(1.4, 0.6, Math.abs(x)) * smoothstep(5.2, 6.5, Math.abs(z)), // stone path to the bridge
        null,
        (x, z) => smoothstep(5.6, 4.0, riverD(x, z)) * (H(x, z) > WATER_Y + 0.15 ? 1 : 0));
      void lampPos;
      // water
      mb.quad([-24, WATER_Y, 6], [24, WATER_Y, 6], [24, WATER_Y, -6], [-24, WATER_Y, -6], [0, 0, 0], MAT.WATER);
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
      mb.with(M4.translate(0, WATER_Y + 0.25, 0), () => archBridge(mb, 11, 2.0, 1.5));
      lanterns.forEach((p) => mb.with(M4.translate(...p), () => stoneLantern(mb, C.cyanFire, 0.9)));
      mb.with(M4.translate(0, H(0, -12.5), -12.5), () => gate(mb, 3.6, 3.6, C.lacquer));
      // willows and dead trees
      [[-5.5, -6.2, 1, 3], [5.8, -5.4, 1.1, 5], [-6.8, 5.0, 1.15, 8], [7.4, 4.2, 0.95, 11], [-10, -11, 1.2, 13], [9.5, -12, 1.2, 17]]
        .forEach(([x, z, s, sd]) => mb.with(M4.translate(x, H(x, z), z), () => willow(mb, sd, s)));
      [[-7.5, 9.5, 21], [8.5, 8.5, 22], [-12, -3, 23], [12, -1, 24], [-3.8, -14.5, 25], [4.2, -15.5, 26]]
        .forEach(([x, z, sd]) => mb.with(M4.translate(x, H(x, z), z), () => deadTree(mb, sd, 1.1)));
      // spider lilies near the spirit and along the banks
      [[2.8, 5.0], [0.0, 4.6], [-2.4, 4.4], [3.6, 6.8], [-1.7, 7.2], [5.0, 4.0], [-4.5, 3.8], [2.2, -4.6], [-2.8, -4.3]]
        .forEach(([x, z], i) => mb.with(M4.translate(x, H(x, z), z), () => spiderLilies(mb, 40 + i, 9, 0.55)));
      // boat with the ferryman
      mb.with(M4.chain(M4.translate(...boat), M4.rotY(0.4)), () => {
        mb.blob([0, 0.05, 0], [0.65, 0.22, 1.7], { col: hex('#2a201b'), mat: MAT.WOOD, noise: 0.03, lat: 5, lon: 12, flatBottom: true });
        mb.with(M4.chain(M4.translate(0, 0.15, -0.6), M4.rotY(0.6), M4.scale(0.85, 0.85, 0.85)), () => ferryman(mb));
      });
      // the soul-guiding lamp, turned toward the bridge
      mb.with(M4.chain(M4.translate(...lampPos), M4.rotY(Math.PI * 0.85), M4.rotZ(0.08)), () => soulLamp(mb, { scale: 2.4 }));
      // rocks
      for (let i = 0; i < 26; i++) {
        const x = r.range(-14, 14), z = r.range(-14, 12);
        if (riverD(x, z) < 3 || Math.abs(x) < 1.6) continue;
        mb.blob([x, H(x, z) - 0.05, z], [r.range(0.2, 0.6), r.range(0.15, 0.4), r.range(0.2, 0.5)], { col: V.mul(C.stoneDark, 0.8), mat: MAT.STONE, seed: i, noise: 0.3, lat: 5, lon: 7 });
      }
      return mb.build();
    },
    lights(t) {
      const L = lanterns.map((p) => ({ p: V.add(p, [0, 1.1, 0]), r: 6, c: V.mul([0.3, 1.0, 0.85], 1.5 + 0.15 * Math.sin(t * 7 + p[0])) }));
      L.push({ p: flamePos, r: 6.5, c: V.mul([0.7, 0.95, 1.05], 1.1 + 0.08 * Math.sin(t * 9) + 0.05 * Math.sin(t * 23)) });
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
        out.push({ p: V.add(flamePos, [Math.sin(i * 3 + t * 0.7) * 0.2 * life, 0.8 + life * 1.4, Math.cos(i * 2.3) * 0.1]), c: V.mul([0.6, 1.0, 1.0], 1.4 * (1 - life)), s: 1, m: MAT.SPARK });
      }
      return out;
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
    wind: 0.5, bg: 0.45, fg: 1.7, glow: 1.0, vignette: 0.55, rampGamma: 0.8, sat: 0.06, redKeep: 1,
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
function makeYang(night) {
  const H = (x, z) => (fbm(x * 0.15, z * 0.15) - 0.5) * 0.25 + smoothstep(8, 14, Math.hypot(x, z + 2)) * 0.6;
  const lampPos = [0.7, 0, 3.3];
  const lanterns = [[-2.3, 3.3, -2.35], [2.3, 3.3, -2.35]];
  const stringCols = [[1, 0.2, 0.1], [1, 0.55, 0.12], [1, 0.85, 0.3], [1, 0.35, 0.5], [0.4, 0.75, 1.0]];
  const stringLan = [];
  for (let i = 0; i < 9; i++) {
    const t = i / 8, x = lerp(-5.8, 5.8, t);
    stringLan.push({ p: [x, 3.0 - Math.sin(t * Math.PI) * 0.9, 1.4], c: stringCols[i % stringCols.length] });
  }
  const doorLight = [0, 1.4, -2.0];
  return {
    title: '阳间', subtitle: night ? 'The Mortal World · the old courtyard at night' : 'The Mortal World · the old courtyard at dusk',
    camera: { target: [0.3, 1.3, 0.8], pitch: 0.4, yaw: -0.3, viewH: 8.6 },
    shadowBox: { center: [0, 0, -1], half: 16 },
    env: night ? {
      // night: the same cold moonlight and low mist that 阴间 had in round one, with the lanterns as warm islands
      moonDir: [-0.45, 0.6, -0.65], moonCol: [0.5, 0.68, 0.82], sky: [0.022, 0.036, 0.05], ground: [0.01, 0.012, 0.016],
      rim: [0.12, 0.22, 0.28],
      fog: { col: [0.045, 0.075, 0.09], base: 0.4, density: 1.6, amt: 0.5, distStart: 6, distEnd: 22, distAmt: 0.6 },
      exposure: 1.15, water: null, dirt: [0.11, 0.1, 0.1],
      flowers: { a: [1.0, 0.6, 0.7], b: [0.7, 0.85, 1.0], density: 0.03 },
      wind: 0.6, bg: 0.55, fg: 1.7, glow: 1.0, vignette: 0.45, rampGamma: 0.8,
    } : {
      // golden hour: warm low sun, blue-violet sky fill, so every surface carries colour
      moonDir: [-0.55, 0.45, 0.7], moonCol: [1.25, 0.78, 0.45], sky: [0.16, 0.17, 0.3], ground: [0.09, 0.06, 0.04],
      rim: [0.6, 0.35, 0.3],
      fog: { col: [0.55, 0.35, 0.4], base: -0.3, density: 1.2, amt: 0.18, distStart: 6, distEnd: 22, distAmt: 0.55 },
      exposure: 1.3, water: null, dirt: [0.3, 0.2, 0.13],
      flowers: { a: [1.0, 0.6, 0.7], b: [1.0, 0.85, 0.6], density: 0.03 },
      wind: 0.7, bg: 0.5, fg: 1.7, glow: 1.0, vignette: 0.4, rampGamma: 0.85, rampScale: 0.95, sat: 1.75,
    },
    build() {
      const mb = new MeshBuilder();
      mb.terrain(H, -16, 16, -16, 12, 0.35,
        (x, z) => V.lerp([0.07, 0.1, 0.06], [0.1, 0.12, 0.07], fbm(x * 0.3, z * 0.3)),
        (x, z) => smoothstep(7.5, 5.5, Math.abs(x)) * smoothstep(-6, -4, z) * smoothstep(8, 6, z) + 0.0,
        null, () => 0);
      // paving grid
      const r = rng(3);
      for (let x = -4.5; x <= 4.5; x += 0.75) for (let z = -1.6; z <= 6; z += 0.75) {
        if (r() < 0.07) continue;
        const sh = r.range(0.75, 1.15);
        mb.box([x, H(x, z) + 0.03, z], [0.7, 0.08, 0.7], V.mul(hex('#4f4d4a'), sh), MAT.STONE);
      }
      mb.with(M4.translate(0, 0, -4.2), () => house(mb, 7.0, 3.2));
      // side walls with tiled caps
      for (const sx of [-1, 1]) {
        mb.box([sx * 6.2, 1.0, 0.5], [0.4, 2.0, 11], hex('#6e6a64'), MAT.STONE);
        mb.box([sx * 6.2, 2.08, 0.5], [0.8, 0.16, 11.2], C.roofTile, MAT.ROOF);
      }
      lanterns.forEach((p) => mb.with(M4.translate(...p), () => paperLantern(mb, C.paperRed, 1.1)));
      mb.with(M4.translate(-4.6, H(-4.6, 3.2), 3.2), () => blossomTree(mb, 5, 1.2, [0.85, 0.32, 0.45]));
      mb.with(M4.translate(3.6, H(3.6, 2.4), 2.4), () => well(mb));
      mb.with(M4.translate(5.0, H(5, -1.8), -1.8), () => bamboo(mb, 4, 11));
      mb.with(M4.translate(-5.2, H(-5.2, 5.5), 5.5), () => bamboo(mb, 9, 7));
      // the player, as a person, holding a small lantern
      mb.with(M4.chain(M4.translate(lampPos[0], H(lampPos[0], lampPos[2]), lampPos[2]), M4.rotY(Math.PI * 0.8)), () => person(mb, { step: 0.4 }));
      // a string of festival lanterns across the courtyard
      for (let i = 0; i < stringLan.length - 1; i++) mb.tube(V.add(stringLan[i].p, [0, 0.45, 0]), V.add(stringLan[i + 1].p, [0, 0.45, 0]), 0.012, 0.012, 3, C.barkDark, MAT.WOOD);
      stringLan.forEach((L) => mb.with(M4.translate(...L.p), () => paperLantern(mb, L.c, 0.75)));
      // flower pots by the steps
      [[-1.6, 1.6], [1.6, -1.6]].forEach(([x, z], i) => {
        mb.tube([x, 0, z], [x, 0.45, z], 0.25, 0.32, 10, hex('#3a5a8a'), MAT.STONE, 0, { cap: true });
        mb.blob([x, 0.65, z], [0.35, 0.28, 0.35], { col: hex('#3f7a3a'), mat: MAT.LEAF, noise: 0.4, seed: i, lat: 5, lon: 8, aux: 0.3 });
        for (let k = 0; k < 7; k++) mb.blob([x + Math.cos(k * 1.9) * 0.22, 0.8 + (k % 3) * 0.05, z + Math.sin(k * 1.9) * 0.22], [0.07, 0.06, 0.07], { col: i ? [1, 0.75, 0.2] : [1, 0.3, 0.45], mat: MAT.FLOWER, noise: 0, lat: 3, lon: 5 });
      });
      // stone stools and a table
      mb.tube([1.6, 0, 0.6], [1.6, 0.75, 0.6], 0.45, 0.35, 10, hex('#77736b'), MAT.STONE, 0, { cap: true });
      for (const [dx, dz] of [[0.8, 0.2], [-0.7, 0.5], [0.2, -0.7]]) mb.tube([1.6 + dx, 0, 0.6 + dz], [1.6 + dx, 0.42, 0.6 + dz], 0.2, 0.17, 8, hex('#77736b'), MAT.STONE, 0, { cap: true });
      return mb.build();
    },
    lights(t) {
      return [
        ...lanterns.map((p, i) => ({ p: V.add(p, [0, -0.05, 0.1]), r: 6.5, c: V.mul([1.2, 0.36, 0.14], 1.0 + 0.1 * Math.sin(t * 6 + i * 2)) })),
        { p: doorLight, r: 8, c: [1.2, 0.65, 0.3] },
        { p: [-2.3, 1.6, -2.3], r: 3.5, c: [0.8, 0.45, 0.2] },
        { p: [2.3, 1.6, -2.3], r: 3.5, c: [0.8, 0.45, 0.2] },
        { p: [0.2, 1.1, 3.9], r: 3.5, c: V.mul([1.0, 0.8, 0.5], 1.0 + 0.06 * Math.sin(t * 9)) },
        ...stringLan.filter((_, i) => i % 2 === 1).map((L, i) => ({ p: L.p, r: 3.5, c: V.mul(L.c, 0.9 + 0.1 * Math.sin(t * 5 + i)) })),
      ];
    },
    particles(t) {
      const out = [];
      for (let i = 0; i < 30; i++) { // falling blossom petals
        const life = (t * 0.12 + hash2(i, 2)) % 1;
        const x = -4.6 + (hash2(i, 3) - 0.5) * 3 + Math.sin(t * 0.8 + i) * 0.4 + life * 2.0;
        const z = 3.2 + (hash2(i, 4) - 0.5) * 3;
        out.push({ p: [x, 3.6 * (1 - life), z], c: [1.0, 0.62, 0.72], s: 1, m: MAT.FLOWER });
      }
      for (let i = 0; i < 12; i++) { // fireflies
        const ph = hash2(i, 5) * 40;
        const k = 0.5 + 0.5 * Math.sin(t * 2.2 + ph);
        out.push({ p: [Math.sin(t * 0.3 + ph) * 5, 0.6 + hash2(i, 6) * 2 + Math.sin(t + ph) * 0.2, 2 + Math.cos(t * 0.25 + ph) * 3], c: V.mul([0.9, 1.0, 0.4], 0.3 + k), s: 1, m: MAT.SPARK });
      }
      return out;
    },
    labels: [],
  };
}
SCENES.yang = makeYang(true);
SCENES.dusk = makeYang(false);


// ---------------------------------------------------------------- 天间
SCENES.tian = (() => {
  const cloudH = (x, z) => (fbm(x * 0.09 + 2, z * 0.09) - 0.5) * 2.2 + (fbm(x * 0.35, z * 0.35) - 0.5) * 0.5;
  const steps = [];
  for (let i = 0; i < 46; i++) steps.push([0.0 + Math.sin(i * 0.08) * 1.4, -0.4 + i * 0.22, 6 - i * 0.55]);
  const lampPos = V.add(steps[15], [0.2, 0.9, 0]);
  const pigPos = V.add(lampPos, [-3.3, 0.3, 2.0]);
  return {
    title: '天间', subtitle: 'The Heavenly Realm · the sea of clouds',
    camera: { target: [0.4, 5.3, -11], pitch: 0.14, yaw: 0.1, viewH: 13, fov: 0.62, dist: 24 },
    shadowBox: { center: [0, 2, -10], half: 30 },
    env: {
      moonDir: [-0.3, 0.3, -0.9], moonCol: [1.6, 1.05, 0.55], sky: [0.3, 0.26, 0.34], ground: [0.2, 0.13, 0.1],
      rim: [0.9, 0.6, 0.35],
      fog: { col: [0.85, 0.55, 0.36], base: -1.0, density: 0.6, amt: 0.4, distStart: 8, distEnd: 42, distAmt: 0.8 },
      exposure: 1.3, water: null, dirt: [0.5, 0.45, 0.4],
      flowers: { a: [1, 0.9, 0.6], b: [1, 1, 1], density: 0.0 },
      wind: 0.4, bg: 0.6, fg: 1.25, glow: 0.8, vignette: 0.35, rampGamma: 1.0, rampScale: 0.75, voidBg: 0.7, cloudBg: 0.72, voidTop: [0.36, 0.3, 0.44], ao: 0.15,
    },
    build() {
      const mb = new MeshBuilder();
      mb.terrain(cloudH, -40, 40, -60, 14, 0.5, (x, z) => V.lerp([0.95, 0.78, 0.72], [1, 0.92, 0.85], fbm(x * 0.2, z * 0.2)), () => 0, () => MAT.CLOUD, () => 0);
      // white stone stairway
      steps.forEach((p, i) => {
        mb.box(p, [2.2, 0.22, 0.6], V.mul(C.whiteStone, i % 2 ? 1 : 0.9), MAT.STONE);
        if (i % 4 === 0) for (const sx of [-1, 1]) mb.box(V.add(p, [sx * 1.15, 0.35, 0]), [0.18, 0.5, 0.18], C.whiteStone, MAT.STONE);
      });
      // gate at the top of the stairs
      const top = steps[steps.length - 1];
      mb.with(M4.translate(top[0], top[1] + 0.1, top[2] - 1.2), () => gate(mb, 4.4, 4.8, hex('#b8402a')));
      // floating islands with pavilions
      [[-9, 3.5, -16, 1.0], [10, 5.5, -22, 1.2], [-15, 8, -34, 1.4]].forEach(([x, y, z, s], i) => {
        mb.blob([x, y - 1.2 * s, z], [3.2 * s, 1.8 * s, 3.0 * s], { col: hex('#c9bfb2'), mat: MAT.STONE, noise: 0.5, seed: 50 + i, lat: 7, lon: 12 });
        mb.blob([x, y - 0.25 * s, z], [3.0 * s, 0.35 * s, 2.8 * s], { col: hex('#7fae6a'), mat: MAT.MOSS, noise: 0.15, seed: 60 + i, lat: 4, lon: 12 });
        mb.with(M4.chain(M4.translate(x, y, z), M4.scale(s, s, s)), () => pavilion(mb));
      });
      // the player, as the flying pig, riding its cloud beside the stairs
      mb.with(M4.chain(M4.translate(...pigPos), M4.rotY(1.0), M4.scale(1.5, 1.5, 1.5)), () => flyingPig(mb));
      return mb.build();
    },
    lights(t) {
      return [{ p: V.add(pigPos, [1.2, 2.2, 2.4]), r: 7, c: [0.9, 0.72, 0.66] }];
    },
    particles(t) {
      const out = [];
      for (let i = 0; i < 60; i++) { // golden motes drifting upward
        const life = (t * 0.05 + hash2(i, 1)) % 1;
        const x = (hash2(i, 2) - 0.5) * 30, z = -hash2(i, 3) * 30;
        out.push({ p: [x + Math.sin(t * 0.5 + i) * 0.5, 0.5 + life * 10, z], c: V.mul([1, 0.85, 0.5], 1.2 * Math.sin(life * Math.PI)), s: 1, m: MAT.SPARK });
      }
      return out;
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
    dirt: [0.12, 0.09, 0.07], flowers: { a: [1, 0.4, 0.5], b: [1, 0.8, 0.3], density: 0.05 } }),
  lights: (t) => [-2.1, -0.7, 0.7, 2.1].map((x, i) => ({ p: [x + 0.6, 1.3, 1.2], r: 2.6, c: V.mul([1.0, 0.7, 0.4], 0.9 + 0.08 * Math.sin(t * 8 + i)) }))
    .concat([{ p: [0, 3, -2], r: 8, c: [0.5, 0.2, 0.15] }]),
  ground: (mb) => stageGround(mb),
});

SCENES.pig = turnaround({
  title: '天间 · 天蓬', subtitle: 'The Flying Pig · your form in the heavenly realm',
  xs: [-4.1, -1.45, 1.45, 4.1], viewH: 6.4, targetY: 1.2, y: 0.4,
  build: (mb) => flyingPig(mb),
  env: {
    moonDir: [-0.4, 0.5, 0.75], moonCol: [1.25, 1.05, 0.95], sky: [0.35, 0.3, 0.38], ground: [0.22, 0.15, 0.12],
    rim: [0.8, 0.55, 0.35],
    fog: { col: [0.85, 0.6, 0.45], base: -1, density: 0.6, amt: 0.2, distStart: 2, distEnd: 9, distAmt: 0.9 },
    exposure: 1.2, water: null, dirt: [0.5, 0.45, 0.4], flowers: { a: [1, 1, 1], b: [1, 1, 1], density: 0 },
    wind: 0.4, bg: 0.6, fg: 1.25, glow: 0.7, vignette: 0.3, rampGamma: 1.0, rampScale: 0.75, voidBg: 0.7, cloudBg: 0.72, voidTop: [0.4, 0.34, 0.48], ao: 0.12,
  },
  lights: () => [],
  ground: (mb) => mb.terrain((x, z) => (fbm(x * 0.3 + 2, z * 0.3) - 0.5) * 0.6 - 1.5, -10, 10, -8, 3, 0.3,
    () => [1, 0.92, 0.86], () => 0, () => MAT.CLOUD, () => 0),
});
