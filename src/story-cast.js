'use strict';
// The demo storyline's set pieces and cast (see src/story.js):
//   the wooden bridge (in 阴间 and, once it is built, in 人间), its planks (sound, broken, fresh 防腐木, rotten),
//   the 判官, the souls, the townsfolk of 人间, the timber pile and the rotten logs.
// Everything stands at the origin facing +z unless it is built in world coordinates (the bridge and its planks).

// ---------------------------------------------------------------- the bridge
// The same arch as the stone bridge it replaces: 11 long, 2 wide, rising 1.5 over the river.
const BRIDGE = { len: 11, width: 2.0, rise: 1.5, n: 36 };
BRIDGE.pl = BRIDGE.len / BRIDGE.n;
BRIDGE.deck = (z) => BRIDGE.rise * Math.sin(((z + BRIDGE.len / 2) / BRIDGE.len) * Math.PI);
BRIDGE.slope = (z) => BRIDGE.rise * Math.PI / BRIDGE.len * Math.cos(((z + BRIDGE.len / 2) / BRIDGE.len) * Math.PI);
BRIDGE.zOf = (i) => -BRIDGE.len / 2 + (i + 0.5) * BRIDGE.pl;
BRIDGE.indexAt = (z) => Math.floor((z + BRIDGE.len / 2) / BRIDGE.pl);
const WOOD = {
  old: hex('#6a5a48'), oldDark: hex('#4a3f34'), beam: hex('#3b3129'), post: hex('#43372d'),
  fresh: hex('#9a4a2c'), freshDark: hex('#7a3520'),           // 防腐木: oiled, red-brown
  rot: hex('#3a3a2a'), rotDark: hex('#25261c'), mossy: hex('#3f4a2e'),   // 腐木: black-green, soft
};

// lay something along the deck at z: x across, y up from the deck, oriented with the slope
function onDeck(mb, y0, z, fn) {
  mb.with(M4.chain(M4.translate(0, y0 + BRIDGE.deck(z), z), M4.rotX(-Math.atan(BRIDGE.slope(z)))), fn);
}

// one plank of the deck (i), in world space. kind: sound | fresh | rotten | broken
function bridgePlank(mb, y0, i, kind = 'sound', seed = 0) {
  const r = rng(1000 + i * 7 + seed), z = BRIDGE.zOf(i), d = BRIDGE.pl * 0.9;
  onDeck(mb, y0, z, () => {
    if (kind === 'broken') {
      // snapped off near the stringers: two jagged stubs and splinters hanging into the gap
      for (const sx of [-1, 1]) {
        mb.box([sx * 0.78, -0.04, 0], [0.3, 0.07, d], V.mul(WOOD.oldDark, 0.8), MAT.PLANK);
        for (let k = 0; k < 3; k++) {
          const zz = (k - 1) * d * 0.32;
          mb.tube([sx * 0.62, -0.04, zz], [sx * (0.5 - r() * 0.12), -0.12 - r() * 0.2, zz + r.range(-0.03, 0.03)], 0.025, 0.006, 3, WOOD.rotDark, MAT.WOOD);
        }
      }
      return;
    }
    const col = kind === 'fresh' ? V.mul(WOOD.fresh, r.range(0.9, 1.1)) : kind === 'rotten' ? V.mul(WOOD.rot, r.range(0.8, 1.1))
      : V.mul(i % 2 ? WOOD.old : V.lerp(WOOD.old, WOOD.oldDark, 0.35), r.range(0.85, 1.12));
    const sag = kind === 'rotten' ? -0.03 : 0;
    mb.box([r.range(-0.03, 0.03), -0.04 + sag, 0], [1.86, kind === 'fresh' ? 0.09 : 0.07, d], col, MAT.PLANK);
    if (kind === 'rotten') {   // soft black patches and a little moss
      for (let k = 0; k < 3; k++) mb.blob([r.range(-0.7, 0.7), -0.005 + sag, r.range(-0.06, 0.06)], [r.range(0.08, 0.16), 0.02, 0.06], { col: WOOD.mossy, mat: MAT.MOSS, noise: 0.3, lat: 3, lon: 6, seed: i + k });
    }
    if (kind === 'fresh') for (const sx of [-1, 1]) mb.box([sx * 0.7, 0.005, 0], [0.04, 0.02, 0.04], [0.55, 0.55, 0.6], MAT.METAL);   // new nails
  });
}

// The whole bridge. o.skip: plank indices left out (the story draws those itself, so they can break and be
// swapped). o.kind(i): the kind of each plank (default sound). o.gap: indices with no plank at all.
function woodBridge(mb, y0, o = {}) {
  const { len, width, n, pl } = BRIDGE, skip = o.skip || new Set(), gap = o.gap || new Set();
  const r = rng(o.seed || 5);
  for (let i = 0; i < n; i++) {
    const z = BRIDGE.zOf(i);
    if (!skip.has(i) && !gap.has(i)) bridgePlank(mb, y0, i, o.kind ? o.kind(i) : 'sound');
    // two stringers under the planks
    onDeck(mb, y0, z, () => {
      for (const sx of [-1, 1]) mb.box([sx * 0.66, -0.17, 0], [0.13, 0.15, pl + 0.01], WOOD.beam, MAT.WOOD);
    });
    // railing posts every third plank, a rail between them
    if (i % 3 === 0 || i === n - 1) {
      const zp = i === n - 1 ? len / 2 - 0.08 : z;
      onDeck(mb, y0, zp, () => {
        for (const sx of [-1, 1]) {
          mb.box([sx * (width / 2 - 0.05), 0.26, 0], [0.09, 0.62, 0.09], V.mul(WOOD.post, r.range(0.85, 1.1)), MAT.WOOD);
          mb.box([sx * (width / 2 - 0.05), 0.6, 0], [0.13, 0.06, 0.13], WOOD.beam, MAT.WOOD);
        }
      });
    }
  }
  // the hand rails: short straight pieces following the arch
  const steps = 18;
  for (let k = 0; k < steps; k++) {
    const za = -len / 2 + (k / steps) * len, zb = -len / 2 + ((k + 1) / steps) * len;
    for (const sx of [-1, 1]) {
      const x = sx * (width / 2 - 0.05);
      mb.tube([x, y0 + BRIDGE.deck(za) + 0.52, za], [x, y0 + BRIDGE.deck(zb) + 0.52, zb], 0.035, 0.035, 5, WOOD.post, MAT.WOOD);
      mb.tube([x, y0 + BRIDGE.deck(za) + 0.24, za], [x, y0 + BRIDGE.deck(zb) + 0.24, zb], 0.022, 0.022, 4, WOOD.beam, MAT.WOOD);
    }
  }
  // piles driven into the river, with cross braces
  const wy = o.waterY ?? y0 - 0.25;
  for (const zp of [-3.3, 0, 3.3]) {
    const top = y0 + BRIDGE.deck(zp) - 0.22;
    for (const sx of [-1, 1]) mb.tube([sx * 0.66, wy - 0.8, zp], [sx * 0.66, top, zp], 0.1, 0.085, 7, V.mul(WOOD.beam, 0.9), MAT.WOOD);
    mb.tube([-0.66, wy + 0.1, zp], [0.66, top - 0.1, zp], 0.04, 0.04, 4, WOOD.beam, MAT.WOOD);
    mb.tube([0.66, wy + 0.1, zp], [-0.66, top - 0.1, zp], 0.04, 0.04, 4, WOOD.beam, MAT.WOOD);
  }
  // stone abutments at both ends
  for (const sz of [-1, 1]) {
    mb.box([0, y0 - 0.15, sz * (len / 2 + 0.25)], [width + 0.5, 0.7, 0.8], C.stoneDark, MAT.STONE);
    for (const sx of [-1, 1]) mb.box([sx * (width / 2 + 0.1), y0 + 0.35, sz * (len / 2 + 0.25)], [0.32, 0.5, 0.32], C.stone, MAT.STONE);
  }
}

// a lone abutment pair with stakes: the bridge site before the bridge (人间)
function bridgeSite(mb, y0) {
  const { len, width } = BRIDGE;
  for (const sz of [-1, 1]) {
    mb.box([0, y0 - 0.15, sz * (len / 2 + 0.25)], [width + 0.5, 0.7, 0.8], C.stoneDark, MAT.STONE);
    for (const sx of [-1, 1]) mb.box([sx * (width / 2 + 0.1), y0 + 0.35, sz * (len / 2 + 0.25)], [0.32, 0.5, 0.32], C.stone, MAT.STONE);
  }
  // surveyor's stakes with a string across the water, and a red flag on each bank
  for (const sz of [-1, 1]) {
    const z = sz * (len / 2 + 0.9);
    for (const sx of [-1, 1]) mb.tube([sx * 1.1, y0 + 0.1, z], [sx * 1.1, y0 + 0.9, z], 0.03, 0.025, 4, WOOD.post, MAT.WOOD);
    mb.tube([1.1, y0 + 0.9, z], [1.1, y0 + 1.55, z], 0.02, 0.02, 3, WOOD.beam, MAT.WOOD);
    mb.quad([1.1, y0 + 1.55, z], [1.1, y0 + 1.55, z + 0.4], [1.1, y0 + 1.33, z + 0.36], [1.1, y0 + 1.33, z], [1.0, 0.15, 0.1], MAT.CLOTH);
  }
  for (const sx of [-1, 1]) mb.tube([sx * 1.1, y0 + 0.85, -(len / 2 + 0.9)], [sx * 1.1, y0 + 0.85, len / 2 + 0.9], 0.006, 0.006, 3, hex('#d8cfbc'), MAT.CLOTH);
}

// ---------------------------------------------------------------- loose timber
// a pair of fresh 防腐木 planks lying in the grass (阴间: the souls' way across)
function loosePlanks(mb) {
  mb.with(M4.rotY(0.3), () => {
    mb.box([0, 0.05, 0], [1.6, 0.08, 0.28], WOOD.fresh, MAT.PLANK);
    mb.with(M4.chain(M4.translate(0.1, 0.13, 0.05), M4.rotY(-0.25)), () => mb.box([0, 0, 0], [1.5, 0.08, 0.26], WOOD.freshDark, MAT.PLANK));
  });
}
// the stack of good timber by the bridge site (人间)
function timberPile(mb) {
  const r = rng(77);
  for (let row = 0; row < 4; row++) for (let k = 0; k < 5 - row; k++) {
    const x = (k - (4 - row) / 2) * 0.27, y = 0.13 + row * 0.23;
    mb.box([x + r.range(-0.02, 0.02), y, r.range(-0.08, 0.08)], [0.24, 0.22, 2.2], V.mul(k % 2 ? WOOD.fresh : WOOD.freshDark, r.range(0.9, 1.1)), MAT.PLANK);
  }
  for (const z of [-0.8, 0.8]) mb.box([0, 0.03, z], [1.6, 0.06, 0.14], WOOD.beam, MAT.WOOD);
  mb.tube([-0.75, 0.05, 0.9], [0.75, 0.05, 0.9], 0.01, 0.01, 3, hex('#d8cfbc'), MAT.CLOTH);
}
// a rotten log in the forest
function rottenLog(mb, seed) {
  const r = rng(seed), L = r.range(1.1, 1.5);
  mb.tube([-L / 2, 0.18, 0], [L / 2, 0.16, r.range(-0.15, 0.15)], 0.19, 0.16, 9, WOOD.rot, MAT.BARK, 0.2, { rings: 3, cap: true });
  mb.blob([-L / 2, 0.18, 0], [0.04, 0.17, 0.17], { col: hex('#5a4630'), mat: MAT.WOOD, noise: 0.2, lat: 4, lon: 8 });
  for (let k = 0; k < 4; k++) mb.blob([r.range(-L / 2, L / 2), 0.3, r.range(-0.08, 0.08)], [0.14, 0.06, 0.1], { col: WOOD.mossy, mat: MAT.MOSS, noise: 0.4, lat: 3, lon: 6, seed: k });
  for (let k = 0; k < 3; k++) mb.blob([r.range(-L / 3, L / 3), 0.33, 0.12], [0.04, 0.03, 0.04], { col: hex('#b9a27a'), mat: MAT.SHROOM, noise: 0, lat: 3, lon: 5 });
}

// ---------------------------------------------------------------- 阴间 cast
// 判官 The Judge: crimson official's robe with a square badge, a black winged hat, a long beard,
// the ledger of life and death in one hand and the judge's brush in the other.
const JUDGE = { robe: hex('#7a1410'), robeDark: hex('#4a0c0a'), face: hex('#8a9690'), hat: hex('#111114'), beard: hex('#141416'), gold: [0.9, 0.7, 0.3] };
function judge(mb) {
  // robe: wide at the hem, over boots
  for (const sx of [-1, 1]) mb.blob([sx * 0.13, 0.05, 0.1], [0.09, 0.06, 0.15], { col: JUDGE.hat, mat: MAT.CLOTH, noise: 0, lat: 4, lon: 6 });
  mb.tube([0, 0.02, 0], [0, 0.95, 0], 0.44, 0.3, 14, JUDGE.robe, MAT.SILK, 0.1, { rings: 3 });
  mb.tube([0, 0.95, 0], [0, 1.5, 0], 0.3, 0.26, 14, JUDGE.robe, MAT.SILK, 0, { rings: 2 });
  mb.tube([0, 0.02, 0.0], [0, 0.18, 0.0], 0.46, 0.45, 14, JUDGE.robeDark, MAT.SILK, 0);
  // jade belt, worn low and loose
  mb.tube([0, 0.9, 0.02], [0, 0.98, 0.04], 0.33, 0.33, 14, JUDGE.gold, MAT.GOLD);
  // the square badge (补子) on the chest: gold frame, a dark field
  mb.box([0, 1.2, 0.27], [0.3, 0.3, 0.03], JUDGE.gold, MAT.GOLD);
  mb.box([0, 1.2, 0.285], [0.24, 0.24, 0.02], JUDGE.robeDark, MAT.SILK);
  mb.box([0, 1.2, 0.3], [0.1, 0.1, 0.01], [1, 0.2, 0.1], MAT.RUNE, 0.8);
  // round collar
  mb.tube([0, 1.47, 0], [0, 1.53, 0], 0.17, 0.15, 12, JUDGE.robeDark, MAT.SILK);
  // big sleeves; left arm holds the ledger to the chest, right raises the brush
  for (const sx of [-1, 1]) mb.blob([sx * 0.3, 1.42, 0], [0.13, 0.11, 0.13], { col: JUDGE.robe, mat: MAT.SILK, noise: 0, lat: 5, lon: 8 });
  mb.tube([-0.32, 1.42, 0], [-0.3, 1.05, 0.22], 0.12, 0.2, 8, JUDGE.robe, MAT.SILK, 0.3);
  mb.box([-0.12, 1.12, 0.36], [0.34, 0.44, 0.07], hex('#2a2620'), MAT.PAPER);   // 生死簿
  mb.box([-0.12, 1.12, 0.4], [0.3, 0.4, 0.01], hex('#c9b78f'), MAT.PAPER);
  mb.box([-0.12, 1.12, 0.41], [0.08, 0.3, 0.005], [0.12, 0.1, 0.1], MAT.RUNE);
  mb.tube([0.32, 1.42, 0], [0.42, 1.2, 0.25], 0.11, 0.17, 8, JUDGE.robe, MAT.SILK, 0.3);
  mb.blob([0.43, 1.2, 0.33], [0.05, 0.05, 0.05], { col: JUDGE.face, mat: MAT.SKIN, noise: 0, lat: 4, lon: 6 });
  mb.tube([0.43, 1.05, 0.33], [0.46, 1.62, 0.4], 0.02, 0.018, 4, hex('#2b1b12'), MAT.WOOD);   // the brush
  mb.tube([0.46, 1.62, 0.4], [0.47, 1.72, 0.42], 0.035, 0.005, 5, hex('#0b0b0c'), MAT.FUR);
  // head: pale grey-green face, heavy brows, glaring eyes, a long forked beard
  mb.tube([0, 1.5, 0.01], [0, 1.6, 0.02], 0.07, 0.07, 6, JUDGE.face, MAT.SKIN);
  mb.blob([0, 1.75, 0.03], [0.15, 0.17, 0.15], { col: JUDGE.face, mat: MAT.SKIN, noise: 0.03, lat: 7, lon: 10 });
  for (const sx of [-1, 1]) {
    mb.box([sx * 0.06, 1.8, 0.16], [0.07, 0.025, 0.02], JUDGE.beard, MAT.CLOTH);
    mb.box([sx * 0.055, 1.765, 0.165], [0.04, 0.022, 0.02], [1.0, 0.5, 0.2], MAT.SPARK, 1.2);
    mb.tube([sx * 0.04, 1.66, 0.15], [sx * 0.08, 1.3, 0.2], 0.045, 0.01, 4, JUDGE.beard, MAT.FUR, 0.5);
  }
  mb.tube([0, 1.68, 0.15], [0, 1.25, 0.2], 0.06, 0.012, 5, JUDGE.beard, MAT.FUR, 0.5);
  // the black hat (展脚幞头): a stepped crown and two long flat wings
  mb.tube([0, 1.82, -0.01], [0, 1.98, -0.02], 0.165, 0.16, 12, JUDGE.hat, MAT.CLOTH);
  mb.blob([0, 2.02, -0.05], [0.12, 0.09, 0.11], { col: JUDGE.hat, mat: MAT.CLOTH, noise: 0, lat: 5, lon: 9 });
  for (const sx of [-1, 1]) mb.box([sx * 0.42, 1.93, -0.1], [0.62, 0.025, 0.07], JUDGE.hat, MAT.METAL);
}

// a soul: the pale burial-robed spirit, smaller than the living
function soulMesh(mb) { mb.with(M4.scale(0.78, 0.78, 0.78), () => spirit(mb)); }

// ---------------------------------------------------------------- 人间 cast
// Townsfolk are the person model in their own colours, with what makes each of them themselves:
// a hat, a beard, eyes open or shut, a fan or an axe.
function withPalette(pal, fn) {
  const keep = Object.assign({}, PERSON);
  Object.assign(PERSON, pal);
  try { fn(); } finally { Object.assign(PERSON, keep); }
}
const FOLK = {
  // 征芝嫣: the overseer who keeps an eye open. Plum silk, gold sash, hair up with a pin.
  zheng: { pal: { jacket: hex('#6a2050'), jacketTrim: hex('#e2c27a'), trousers: hex('#3a1a30'), sash: hex('#d9a441'), hair: hex('#14110f') },
    skirt: hex('#4a1838'), bun: true, eyes: 'wide' },
  // 毕炙炎: the overseer who keeps an eye shut. Dark green, a round official's cap, belly, one eye closed.
  bi: { pal: { jacket: hex('#24483a'), jacketTrim: hex('#c9b78f'), trousers: hex('#20302a'), sash: hex('#8a6a2a') }, skirt: hex('#1c3a2e'),
    cap: 'round', eyes: 'wink', belly: true },
  // 史淮: the storyteller. Grey-blue scholar's robe, a square cap, a long beard, a fan.
  shi: { pal: { jacket: hex('#55657a'), jacketTrim: hex('#d8cfbc'), trousers: hex('#3a4250'), sash: hex('#2a2a30') }, skirt: hex('#46546a'),
    cap: 'square', beard: hex('#d8d2c8'), prop: 'fan' },
  // 姚沐透: the timber buyer. Brown work clothes, a straw hat, an axe over the shoulder.
  yao: { pal: { jacket: hex('#7a5a32'), jacketTrim: hex('#3a2a1a'), trousers: hex('#4a3a28'), sash: hex('#a33a22') }, cap: 'straw', prop: 'axe', beard: hex('#1a1410'), stubble: true },
};
// the five who will cross the finished bridge
const VICTIM_PAL = [
  { jacket: hex('#3f6f8f'), trousers: hex('#2a3440'), sash: hex('#d9c38a') },   // 楚柳
  { jacket: hex('#8f6a3a'), trousers: hex('#3a3228'), sash: hex('#5a7a4a') },   // 洛淌
  { jacket: hex('#6f3a3a'), trousers: hex('#302626'), sash: hex('#c9a35a') },   // 采椌
  { jacket: hex('#4a6f4a'), trousers: hex('#2a3228'), sash: hex('#b85a3a') },   // 崴峤
  { jacket: hex('#7a5a8a'), trousers: hex('#2e2834'), sash: hex('#e0b070') },   // 桦朷
];

function townsfolk(mb, who, pose = {}) {
  const f = FOLK[who] || {};
  withPalette(f.pal || {}, () => {
    mb.push(M4.scale(1.3, 1.3, 1.3));
    if (f.belly) mb.blob([0, 0.92, 0.1], [0.27, 0.24, 0.22], { col: PERSON.jacket, mat: MAT.CLOTH, noise: 0, lat: 6, lon: 10 });
    person(mb, Object.assign({ lantern: false }, pose));
    // a long skirt or robe over the legs
    if (f.skirt) mb.tube([0, 0.05, 0], [0, 0.9, 0], 0.3, 0.22, 12, f.skirt, MAT.SILK, 0.15, { rings: 2 });
    // eyes: wide open, or one shut (a skin lid and a closed curve over the left eye)
    if (f.eyes === 'wink') {
      mb.box([0.05, 1.665, 0.162], [0.05, 0.035, 0.02], PERSON.skin, MAT.SKIN);
      mb.box([0.05, 1.655, 0.172], [0.045, 0.01, 0.01], [0.05, 0.04, 0.04], MAT.CLOTH);
    }
    if (f.eyes === 'wide') for (const sx of [-1, 1]) mb.box([sx * 0.05, 1.665, 0.163], [0.022, 0.03, 0.01], [0.9, 0.88, 0.85], MAT.EYE);
    if (f.bun) {
      mb.blob([0, 1.84, -0.08], [0.1, 0.08, 0.09], { col: PERSON.hair, mat: MAT.CLOTH, noise: 0.05, lat: 5, lon: 8 });
      mb.tube([-0.16, 1.86, -0.08], [0.16, 1.9, -0.06], 0.012, 0.012, 3, C.gold, MAT.GOLD);
      mb.blob([0.16, 1.9, -0.06], [0.025, 0.025, 0.025], { col: [1, 0.25, 0.2], mat: MAT.GLASS, noise: 0, lat: 3, lon: 5 });
    }
    if (f.cap === 'round') { mb.blob([0, 1.8, -0.01], [0.155, 0.1, 0.16], { col: hex('#111114'), mat: MAT.CLOTH, noise: 0, lat: 5, lon: 10 }); mb.tube([0, 1.72, -0.01], [0, 1.78, -0.01], 0.155, 0.155, 12, hex('#1a1a1e'), MAT.CLOTH); }
    if (f.cap === 'square') mb.box([0, 1.86, -0.01], [0.27, 0.2, 0.27], hex('#22242a'), MAT.CLOTH);
    if (f.cap === 'straw') mb.tube([0, 1.76, 0], [0, 2.02, 0], 0.42, 0.03, 14, hex('#b59a5a'), MAT.FUR, 0, { rings: 2 });
    if (f.beard) {
      mb.tube([0, 1.6, 0.13], [0, f.stubble ? 1.52 : 1.3, f.stubble ? 0.15 : 0.18], f.stubble ? 0.09 : 0.06, 0.015, 6, f.beard, MAT.FUR, 0.5);
      if (!f.stubble) for (const sx of [-1, 1]) mb.tube([sx * 0.04, 1.62, 0.15], [sx * 0.09, 1.52, 0.15], 0.012, 0.006, 3, f.beard, MAT.FUR, 0.5);
    }
    if (f.prop === 'fan') {
      mb.with(M4.chain(M4.translate(0.3, 1.02, 0.42), M4.rotX(-0.9)), () => {
        for (let k = 0; k < 7; k++) { const a = -0.6 + k * 0.2; mb.quad([0, 0, 0], [Math.sin(a) * 0.32, Math.cos(a) * 0.32, 0], [Math.sin(a + 0.2) * 0.32, Math.cos(a + 0.2) * 0.32, 0], [0, 0, 0], k % 2 ? hex('#efe6d2') : hex('#d8c9a8'), MAT.PAPER); }
      });
    }
    if (f.prop === 'axe') {
      mb.tube([0.3, 1.0, 0.42], [0.1, 1.85, -0.25], 0.025, 0.025, 4, hex('#5a4026'), MAT.WOOD);
      mb.with(M4.chain(M4.translate(0.12, 1.8, -0.2), M4.rotX(-0.8)), () => mb.box([0.0, 0, -0.12], [0.04, 0.22, 0.26], hex('#8a8f98'), MAT.METAL));
    }
    mb.pop();
  });
}

// the five who cross the finished bridge: walking (o.walk phase) in their own colours
function victim(mb, k, pose = {}) {
  withPalette(VICTIM_PAL[k], () => mb.with(M4.scale(1.3, 1.3, 1.3), () => person(mb, Object.assign({ lantern: false }, pose))));
}
