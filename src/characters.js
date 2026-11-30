'use strict';
// Original character models, built from primitives. Each stands at the origin facing +z.

const PAL = {
  ghost: [0.62, 0.86, 0.95], ghostPale: [0.85, 0.95, 1.0], hair: hex('#0e0f14'), red: [1.0, 0.1, 0.08],
  plum: hex('#4a2a3e'), plumDark: hex('#2b1726'), apron: hex('#8a7f6a'), skin: hex('#b89a82'), skinOld: hex('#9c8472'),
  straw: hex('#7c6a3e'), strawDark: hex('#4d4126'), bone: hex('#d8cfbc'), iron: hex('#3c3f47'), armor: hex('#4b2a22'),
};

// 魂 The spirit, the player. Floats; its robe dissolves into a wisp. Has a red thread on one wrist.
function spirit(mb, o = {}) {
  const lean = o.lean || 0;
  mb.push(M4.rotX(lean));
  const G = MAT.GHOST;
  // wisp tail
  mb.tube([0, 0.42, 0], [0.0, 0.12, -0.18], 0.26, 0.08, 10, PAL.ghost, G, 1.2, { rings: 2 });
  mb.tube([0.0, 0.12, -0.18], [0.05, 0.02, -0.5], 0.08, 0.0, 6, PAL.ghost, G, 1.6);
  // robe (wrapped burial robe, wider at hem)
  mb.tube([0, 0.4, 0], [0, 1.38, 0], 0.34, 0.2, 12, PAL.ghost, G, (p) => clamp(1.1 - p[1], 0, 1), { rings: 4 });
  // crossed collar (交领): darker band
  mb.tube([-0.16, 1.36, 0.1], [0.1, 1.0, 0.2], 0.035, 0.035, 4, PAL.ghostPale, G, 0);
  mb.tube([0.16, 1.36, 0.1], [-0.02, 1.08, 0.2], 0.03, 0.03, 4, PAL.ghostPale, G, 0);
  // sash
  mb.tube([0, 0.98, 0], [0, 1.06, 0], 0.255, 0.25, 12, [0.35, 0.42, 0.5], MAT.CLOTH, 0);
  // long hanging sleeves
  for (const sx of [-1, 1]) {
    mb.tube([sx * 0.22, 1.33, 0], [sx * 0.33, 0.95, 0.06], 0.09, 0.13, 7, PAL.ghost, G, 0.4);
    mb.tube([sx * 0.33, 0.95, 0.06], [sx * 0.34, 0.62, 0.1], 0.13, 0.16, 7, PAL.ghost, G, 1.0);
  }
  // red thread tied round the right wrist, trailing off
  mb.tube([0.3, 0.78, 0.12], [0.42, 0.76, 0.12], 0.03, 0.03, 4, PAL.red, MAT.PAPER, 0.7);
  mb.tube([0.42, 0.76, 0.12], [0.62, 0.55, 0.0], 0.018, 0.012, 3, PAL.red, MAT.PAPER, 0.7);
  mb.tube([0.62, 0.55, 0.0], [0.75, 0.25, -0.15], 0.012, 0.008, 3, PAL.red, MAT.PAPER, 0.6);
  // head and long black hair
  mb.blob([0, 1.6, 0.02], [0.16, 0.19, 0.16], { col: PAL.ghostPale, mat: G, aux: 0, noise: 0.02, lat: 7, lon: 10 });
  mb.blob([0, 1.66, -0.04], [0.19, 0.2, 0.19], { col: PAL.hair, mat: MAT.CLOTH, aux: 0, noise: 0.05, lat: 6, lon: 10 });
  mb.blob([0, 1.18, -0.14], [0.2, 0.42, 0.09], { col: PAL.hair, mat: MAT.CLOTH, aux: 0.8, noise: 0.15, lat: 6, lon: 8 });
  // fringe framing the face
  for (const sx of [-1, 1]) mb.tube([sx * 0.13, 1.72, 0.08], [sx * 0.15, 1.36, 0.1], 0.05, 0.02, 4, PAL.hair, MAT.CLOTH, 0.5);
  // closed eyes: two dark strokes
  for (const sx of [-1, 1]) mb.box([sx * 0.06, 1.6, 0.17], [0.07, 0.022, 0.02], [0.05, 0.08, 0.12], MAT.CLOTH);
  mb.pop();
}

// The soul-flame (魂火) that follows the spirit. Returns the light position offset.
function soulFlame(mb, at) {
  mb.blob(at, [0.07, 0.1, 0.07], { col: [0.75, 1.0, 1.0], mat: MAT.FIRE, aux: 2.2, noise: 0.1, lat: 4, lon: 6 });
  mb.blob(V.add(at, [0, 0.07, 0]), [0.05, 0.12, 0.05], { col: [0.3, 0.8, 1.0], mat: MAT.FIRE, aux: 1.5, noise: 0.2, lat: 4, lon: 6 });
}

// 汤婆 The Soup Keeper: a hunched old woman at the end of the bridge, bowl in hand.
function soupKeeper(mb) {
  mb.push(M4.rotX(0.22));
  // layered robes
  mb.tube([0, 0, 0], [0, 0.95, 0.05], 0.42, 0.26, 12, PAL.plum, MAT.CLOTH, 0.2, { rings: 3 });
  mb.tube([0, 0.3, 0.02], [0, 0.9, 0.08], 0.38, 0.27, 12, PAL.apron, MAT.CLOTH, 0.1);
  mb.tube([0, 0.0, 0], [0, 0.32, 0.0], 0.45, 0.4, 12, PAL.plumDark, MAT.CLOTH, 0.2);
  // shawl
  mb.blob([0, 1.0, 0.0], [0.38, 0.18, 0.32], { col: PAL.plumDark, mat: MAT.CLOTH, noise: 0.12, lat: 5, lon: 10 });
  // head, bun, hairpin
  mb.blob([0, 1.18, 0.12], [0.15, 0.16, 0.15], { col: PAL.skinOld, mat: MAT.SKIN, noise: 0.06, lat: 6, lon: 9 });
  mb.blob([0, 1.27, 0.06], [0.16, 0.11, 0.16], { col: hex('#bdb7ad'), mat: MAT.FUR, noise: 0.1, lat: 5, lon: 9 });
  mb.blob([0, 1.36, -0.02], [0.09, 0.08, 0.09], { col: hex('#c9c3b8'), mat: MAT.FUR, noise: 0.1, lat: 5, lon: 8 });
  mb.tube([-0.16, 1.36, -0.03], [0.17, 1.4, -0.01], 0.012, 0.012, 3, C.gold, MAT.METAL);
  // arms forward holding the bowl
  for (const sx of [-1, 1]) {
    mb.tube([sx * 0.27, 0.98, 0.05], [sx * 0.2, 0.72, 0.3], 0.1, 0.09, 6, PAL.plum, MAT.CLOTH, 0.2);
    mb.blob([sx * 0.15, 0.7, 0.36], [0.05, 0.05, 0.05], { col: PAL.skinOld, mat: MAT.SKIN, noise: 0, lat: 4, lon: 6 });
  }
  // bowl with glowing soup and steam
  mb.blob([0, 0.7, 0.4], [0.17, 0.08, 0.17], { col: hex('#9a8f80'), mat: MAT.STONE, noise: 0, lat: 5, lon: 10 });
  mb.blob([0, 0.77, 0.4], [0.14, 0.015, 0.14], { col: [0.6, 1.0, 0.75], mat: MAT.GLASS, aux: 1.0, noise: 0, lat: 3, lon: 10 });
  mb.pop();
}

// 渡者 The Ferryman: tall, straw rain cape (蓑衣), broad hat (斗笠), punting pole with a lantern.
function ferryman(mb) {
  // legs
  for (const sx of [-1, 1]) mb.tube([sx * 0.1, 0, 0], [sx * 0.09, 0.8, 0], 0.07, 0.08, 6, PAL.strawDark, MAT.CLOTH);
  // straw cape, layered tiers
  for (let k = 0; k < 4; k++) {
    const y0 = 0.55 + k * 0.32, y1 = y0 + 0.42;
    mb.tube([0, y0, 0], [0, y1, 0], 0.42 - k * 0.06, 0.26 - k * 0.04, 14, k % 2 ? PAL.straw : PAL.strawDark, MAT.FUR, 0.3 + (3 - k) * 0.2);
  }
  // gaunt face in the shadow of the hat
  mb.blob([0, 1.86, 0.03], [0.12, 0.15, 0.12], { col: hex('#57606a'), mat: MAT.SKIN, noise: 0.08, lat: 6, lon: 8 });
  for (const sx of [-1, 1]) mb.box([sx * 0.045, 1.88, 0.14], [0.03, 0.03, 0.02], [0.5, 1.0, 0.9], MAT.SPARK, 1.5);
  // conical hat
  mb.tube([0, 1.95, 0], [0, 2.32, 0], 0.62, 0.02, 16, PAL.straw, MAT.FUR, 0, { rings: 2 });
  // arm and pole
  mb.tube([0.3, 1.5, 0.05], [0.42, 1.15, 0.28], 0.08, 0.07, 5, PAL.strawDark, MAT.FUR);
  mb.tube([0.48, -0.1, 0.4], [0.32, 3.0, 0.2], 0.03, 0.03, 5, C.barkDark, MAT.WOOD);
  mb.with(M4.translate(0.34, 2.55, 0.42), () => paperLantern(mb, C.ghostFire, 0.7));
  mb.tube([0.33, 2.95, 0.21], [0.34, 2.9, 0.42], 0.015, 0.015, 3, C.barkDark, MAT.WOOD);
}

// 牛首 The Ox-Head Gatekeeper: hulking guard with a bone skull mask and a guandao.
function oxHead(mb) {
  // legs and armoured skirt
  for (const sx of [-1, 1]) mb.tube([sx * 0.2, 0, 0], [sx * 0.18, 0.85, 0], 0.13, 0.15, 7, PAL.iron, MAT.METAL);
  mb.tube([0, 0.55, 0], [0, 1.05, 0], 0.48, 0.42, 12, PAL.armor, MAT.CLOTH, 0.3);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU;
    mb.box([Math.cos(a) * 0.45, 0.65, Math.sin(a) * 0.45], [0.16, 0.3, 0.05], PAL.iron, MAT.METAL);
  }
  // barrel chest
  mb.blob([0, 1.45, 0], [0.55, 0.5, 0.42], { col: PAL.armor, mat: MAT.CLOTH, noise: 0.08, lat: 7, lon: 12 });
  mb.box([0, 1.45, 0.36], [0.5, 0.45, 0.1], PAL.iron, MAT.METAL);
  // pauldrons
  for (const sx of [-1, 1]) mb.blob([sx * 0.55, 1.78, 0], [0.26, 0.17, 0.26], { col: PAL.iron, mat: MAT.METAL, noise: 0.05, lat: 5, lon: 9 });
  // arms
  mb.tube([-0.6, 1.7, 0], [-0.68, 1.05, 0.12], 0.14, 0.12, 7, PAL.armor, MAT.CLOTH);
  mb.tube([0.6, 1.7, 0], [0.62, 1.2, 0.35], 0.14, 0.12, 7, PAL.armor, MAT.CLOTH);
  // ox skull head with horns
  mb.blob([0, 2.12, 0.12], [0.22, 0.26, 0.3], { col: PAL.bone, mat: MAT.STONE, noise: 0.08, lat: 6, lon: 10 });
  mb.blob([0, 2.02, 0.36], [0.14, 0.12, 0.13], { col: PAL.bone, mat: MAT.STONE, noise: 0.05, lat: 5, lon: 8 });
  for (const sx of [-1, 1]) {
    mb.box([sx * 0.1, 2.18, 0.34], [0.07, 0.06, 0.04], [1.0, 0.3, 0.1], MAT.SPARK, 1.8);
    mb.tube([sx * 0.18, 2.3, 0.1], [sx * 0.55, 2.42, 0.05], 0.07, 0.05, 6, PAL.bone, MAT.STONE);
    mb.tube([sx * 0.55, 2.42, 0.05], [sx * 0.62, 2.75, 0.0], 0.05, 0.01, 6, PAL.bone, MAT.STONE);
  }
  // nose ring
  mb.tube([-0.05, 1.95, 0.48], [0.05, 1.95, 0.48], 0.02, 0.02, 4, C.gold, MAT.METAL);
  // guandao: pole + crescent blade
  mb.tube([0.64, -0.1, 0.38], [0.6, 3.1, 0.3], 0.04, 0.04, 5, C.barkDark, MAT.WOOD);
  mb.with(M4.translate(0.6, 3.1, 0.3), () => {
    mb.tube([0, 0, 0], [0.12, 0.45, 0], 0.1, 0.02, 4, PAL.iron, MAT.METAL);
    mb.tube([0, -0.05, 0], [0.22, 0.2, 0], 0.06, 0.04, 4, PAL.iron, MAT.METAL);
  });
}

// 引魂灯 The Soul-Guiding Lamp, the player. A hexagonal paper lantern on a bronze frame,
// lit from inside by a soul-flame, with a red tassel (the thread of its past life) and a
// yellow talisman pasted on one side. It floats; `bob` is just a vertical offset.
const LAMP = { glow: [0.75, 0.97, 1.0], paper: [0.85, 0.95, 0.98], bronze: hex('#8a6a3a'), bronzeDark: hex('#4a3820') };
function soulLamp(mb, o = {}) {
  const s = o.scale || 1;
  mb.push(M4.scale(s, s, s));
  const Y0 = 0.0; // bottom of paper body
  // paper body: six-sided, slightly barrel-shaped
  const rings = [[Y0, 0.15], [Y0 + 0.06, 0.25], [Y0 + 0.16, 0.32], [Y0 + 0.3, 0.345], [Y0 + 0.44, 0.32], [Y0 + 0.54, 0.25], [Y0 + 0.6, 0.15]];
  for (let i = 0; i < rings.length - 1; i++) {
    const [y0, r0] = rings[i], [y1, r1] = rings[i + 1];
    mb.tube([0, y0, 0], [0, y1, 0], r0, r1, 12, LAMP.paper, MAT.PAPER, o.glow ?? 0.5);
  }
  // bamboo ribs at each corner + horizontal bands
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + Math.PI / 8;
    let prev = null;
    for (const [y, r] of rings) {
      const p = [Math.cos(a) * (r + 0.015), y, Math.sin(a) * (r + 0.015)];
      if (prev) mb.tube(prev, p, 0.03, 0.03, 3, LAMP.bronzeDark, MAT.WOOD);
      prev = p;
    }
  }
  
  // bronze cap: flared roof with a finial and hook ring
  mb.tube([0, Y0 + 0.6, 0], [0, Y0 + 0.66, 0], 0.2, 0.2, 12, LAMP.bronze, MAT.METAL);
  mb.tube([0, Y0 + 0.66, 0], [0, Y0 + 0.8, 0], 0.33, 0.1, 6, LAMP.bronze, MAT.METAL, 0, { cap: true });
  for (let k = 0; k < 6; k++) { // upturned corners
    const a = (k / 6) * TAU;
    mb.tube([Math.cos(a) * 0.3, Y0 + 0.67, Math.sin(a) * 0.3], [Math.cos(a) * 0.4, Y0 + 0.74, Math.sin(a) * 0.4], 0.025, 0.01, 3, LAMP.bronze, MAT.METAL);
  }
  mb.blob([0, Y0 + 0.86, 0], [0.06, 0.07, 0.06], { col: LAMP.bronze, mat: MAT.METAL, noise: 0, lat: 4, lon: 6 });
  // handle ring
  const ringPts = [];
  for (let k = 0; k <= 10; k++) { const a = (k / 10) * TAU; ringPts.push([Math.cos(a) * 0.09, Y0 + 1.0 + Math.sin(a) * 0.09, 0]); }
  for (let k = 0; k < 10; k++) mb.tube(ringPts[k], ringPts[k + 1], 0.016, 0.016, 3, LAMP.bronze, MAT.METAL);
  // bronze base and drip
  mb.tube([0, Y0 - 0.05, 0], [0, Y0 + 0.01, 0], 0.2, 0.2, 12, LAMP.bronze, MAT.METAL, 0, { cap: false });
  mb.tube([0, Y0 - 0.05, 0], [0, Y0 - 0.12, 0], 0.2, 0.06, 6, LAMP.bronzeDark, MAT.METAL);
  // red tassel: knot + strands
  mb.blob([0, Y0 - 0.17, 0], [0.04, 0.05, 0.04], { col: PAL.red, mat: MAT.PAPER, aux: 0.6, noise: 0, lat: 4, lon: 6 });
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU;
    mb.tube([0, Y0 - 0.2, 0], [Math.cos(a) * 0.06, Y0 - 0.45, Math.sin(a) * 0.06], 0.02, 0.01, 3, PAL.red, MAT.PAPER, 0.6);
  }
  // face on the front paper: two soft dark eyes (shadows of the flame's "gaze")
  const eye = o.eyes || 'open';
  for (const sx of [-1, 1]) {
    const ex = sx * 0.1, ey = Y0 + 0.33, ez = 0.355;
    if (eye === 'open') mb.blob([ex, ey, ez], [0.055, 0.08, 0.025], { col: [0.01, 0.015, 0.03], mat: MAT.CLOTH, noise: 0, lat: 4, lon: 6 });
    else mb.box([ex, ey - 0.02, ez], [0.1, 0.03, 0.03], [0.02, 0.03, 0.05], MAT.CLOTH);
  }
  // talisman (符) pasted on the left side
  mb.with(M4.chain(M4.rotY(-Math.PI / 3 * 1.5), M4.translate(0, 0, 0.32)), () => {
    mb.box([0, Y0 + 0.3, 0], [0.11, 0.42, 0.01], hex('#d8b24a'), MAT.CLOTH);
    for (let k = 0; k < 4; k++) mb.box([0, Y0 + 0.42 - k * 0.08, 0.008], [0.06, 0.025, 0.01], PAL.red, MAT.CLOTH);
  });
  mb.pop();
}
