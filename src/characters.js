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
  // red tassel: knot + strands. o.tassel = [forward, side] swing in radians (the game swings it)
  const [tf, ts] = o.tassel || [0, 0];
  mb.with(M4.chain(M4.translate(0, Y0 - 0.12, 0), M4.rotX(tf), M4.rotZ(ts), M4.translate(0, -(Y0 - 0.12), 0)), () => {
    mb.blob([0, Y0 - 0.17, 0], [0.04, 0.05, 0.04], { col: PAL.red, mat: MAT.PAPER, aux: 0.6, noise: 0, lat: 4, lon: 6 });
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU, fl = 1 + 0.6 * Math.hypot(tf, ts);   // strands fan out as it swings
      mb.tube([0, Y0 - 0.2, 0], [Math.cos(a) * 0.06 * fl, Y0 - 0.45, Math.sin(a) * 0.06 * fl], 0.02, 0.01, 3, PAL.red, MAT.PAPER, 0.6);
    }
  });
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

// 阳间 form: the player as a living person. Plain commoner's clothes, a topknot tied with a
// red ribbon (the same red thread as the lamp's tassel), carrying a small lantern on a stick.
const PERSON = { jacket: hex('#2c3f6e'), jacketTrim: hex('#c9b78f'), trousers: hex('#3a3632'), shoe: hex('#141210'),
  skin: hex('#d9a982'), hair: hex('#14110f'), sash: hex('#b8862f') };
function person(mb, o = {}) {
  const step = o.step || 0; // walk pose, -1..1
  // optional pose (all default to the lookbook pose): arm swing -1..1, lantern swing (radians),
  // head turn (radians), stride length scale
  const arm = o.arm || 0, lsw = o.lanternSwing || 0, head = o.head || 0, stride = o.stride ?? 1;
  // legs + shoes
  if (o.walk !== undefined) {
    // a real gait (the game): each leg swings from the hip and bends at the knee while it travels forward,
    // so the swinging foot lifts off the ground; the body sits on whichever foot is lowest, which gives
    // the natural rise and fall of a walk
    const legs = [-1, 1].map((sx) => {
      const ph = o.walk + (sx > 0 ? Math.PI : 0);
      const a = Math.sin(ph) * 0.33 * stride, k = Math.max(0, Math.cos(ph)) * (0.55 + 0.45 * stride) + 0.06;
      const hip = [sx * 0.1, 0.82, 0], T = 0.38;
      const knee = [sx * 0.105, hip[1] - T * Math.cos(a), T * Math.sin(a)];
      const foot = [sx * 0.11, knee[1] - T * Math.cos(a - k), knee[2] + T * Math.sin(a - k)];
      return { sx, hip, knee, foot, a, k };
    });
    const drop = Math.min(...legs.map((l) => l.foot[1])) - 0.08;
    mb.push(M4.translate(0, -drop, 0));
    for (const l of legs) {
      mb.tube(l.hip, l.knee, 0.1, 0.085, 7, PERSON.trousers, MAT.CLOTH, 0.1);
      mb.tube(l.knee, l.foot, 0.085, 0.075, 7, PERSON.trousers, MAT.CLOTH, 0.1);
      mb.with(M4.chain(M4.translate(l.foot[0], l.foot[1] - 0.03, l.foot[2]), M4.rotX(-(l.a - l.k) * 0.6)), () =>
        mb.blob([0, 0, 0.05], [0.07, 0.05, 0.12], { col: PERSON.shoe, mat: MAT.CLOTH, noise: 0, lat: 4, lon: 6 }));
    }
  } else for (const sx of [-1, 1]) {
    const sw = step * sx * 0.18 * stride;
    mb.tube([sx * 0.1, 0.82, 0], [sx * 0.11, 0.08, sw], 0.1, 0.075, 7, PERSON.trousers, MAT.CLOTH, 0.1);
    mb.blob([sx * 0.11, 0.05, sw + 0.05], [0.07, 0.05, 0.12], { col: PERSON.shoe, mat: MAT.CLOTH, noise: 0, lat: 4, lon: 6 });
  }
  // the upper body turns a little against the stride
  if (o.walk !== undefined) mb.push(M4.chain(M4.translate(0, 0.9, 0), M4.rotY(Math.sin(o.walk) * 0.1 * stride), M4.translate(0, -0.9, 0)));
  // jacket (褂) with flared hem, crossed collar, sash
  mb.tube([0, 0.62, 0], [0, 0.95, 0], 0.27, 0.2, 12, PERSON.jacket, MAT.CLOTH, (p) => clamp(1.0 - p[1], 0, 0.4), { rings: 2 });
  mb.tube([0, 0.95, 0], [0, 1.38, 0], 0.2, 0.2, 12, PERSON.jacket, MAT.CLOTH, 0, { rings: 2 });
  for (const sx of [-1, 1]) mb.blob([sx * 0.17, 1.36, 0], [0.11, 0.08, 0.11], { col: PERSON.jacket, mat: MAT.CLOTH, noise: 0, lat: 5, lon: 8 });
  mb.tube([0, 0.9, 0], [0, 0.98, 0], 0.235, 0.23, 12, PERSON.sash, MAT.CLOTH);
  mb.tube([-0.14, 1.4, 0.12], [0.08, 1.0, 0.2], 0.03, 0.03, 4, PERSON.jacketTrim, MAT.CLOTH);
  mb.tube([0.14, 1.4, 0.12], [0.0, 1.18, 0.2], 0.03, 0.03, 4, PERSON.jacketTrim, MAT.CLOTH);
  // sash ends hanging
  mb.tube([0.12, 0.92, 0.2], [0.16, 0.6, 0.22], 0.04, 0.03, 4, PERSON.sash, MAT.CLOTH, 0.6);
  // arms: left arm relaxed (it swings against the stride), right holding the lantern stick forward
  const shoulder = (x, rot, fn) => mb.with(M4.chain(M4.translate(x, 1.36, 0), rot, M4.translate(-x, -1.36, 0)), fn);
  shoulder(-0.25, M4.rotX(-arm * 0.55), () => {
    mb.tube([-0.25, 1.36, 0], [-0.32, 1.0, 0.04], 0.08, 0.1, 6, PERSON.jacket, MAT.CLOTH, 0.2);
    mb.with(M4.chain(M4.translate(-0.32, 1.0, 0.04), M4.rotX(-Math.max(0, -arm) * 0.5), M4.translate(0.32, -1.0, -0.04)), () => {
      mb.tube([-0.32, 1.0, 0.04], [-0.31, 0.78, 0.08], 0.1, 0.06, 6, PERSON.jacket, MAT.CLOTH, 0.3);
      mb.blob([-0.31, 0.74, 0.09], [0.045, 0.05, 0.045], { col: PERSON.skin, mat: MAT.SKIN, noise: 0, lat: 4, lon: 6 });
    });
  });
  shoulder(0.25, M4.rotX(arm * 0.12), () => {
    mb.tube([0.25, 1.36, 0], [0.33, 1.08, 0.18], 0.08, 0.09, 6, PERSON.jacket, MAT.CLOTH, 0.2);
    mb.tube([0.33, 1.08, 0.18], [0.3, 1.0, 0.38], 0.09, 0.06, 6, PERSON.jacket, MAT.CLOTH, 0.2);
    mb.blob([0.3, 0.99, 0.42], [0.045, 0.05, 0.045], { col: PERSON.skin, mat: MAT.SKIN, noise: 0, lat: 4, lon: 6 });
    if (o.lantern !== false) {
      mb.tube([0.3, 0.95, 0.42], [0.32, 1.35, 0.85], 0.015, 0.015, 3, C.barkDark, MAT.WOOD);
      // the lantern hangs from the tip of the stick and swings like a pendulum
      mb.with(M4.chain(M4.translate(0.32, 1.35, 0.85), M4.rotX(lsw), M4.translate(-0.32, -1.35, -0.85)), () => {
        if (lsw) mb.tube([0.32, 1.35, 0.85], [0.32, 1.2, 0.86], 0.008, 0.008, 3, C.barkDark, MAT.WOOD);
        mb.with(M4.translate(0.32, 1.05, 0.86), () => paperLantern(mb, [1.0, 0.86, 0.6], 0.45));
      });
    }
  });
  // neck, head, ears (the head can turn to look around)
  mb.push(M4.chain(M4.translate(0, 1.47, 0), M4.rotY(head), M4.translate(0, -1.47, 0)));
  mb.tube([0, 1.42, 0.01], [0, 1.52, 0.02], 0.06, 0.06, 6, PERSON.skin, MAT.SKIN);
  mb.blob([0, 1.65, 0.03], [0.13, 0.155, 0.135], { col: PERSON.skin, mat: MAT.SKIN, noise: 0.02, lat: 7, lon: 10 });
  for (const sx of [-1, 1]) mb.blob([sx * 0.13, 1.64, 0.0], [0.025, 0.04, 0.03], { col: PERSON.skin, mat: MAT.SKIN, noise: 0, lat: 3, lon: 5 });
  // face: eyes, brows
  for (const sx of [-1, 1]) {
    mb.box([sx * 0.05, 1.66, 0.155], [0.035, 0.02, 0.02], [0.05, 0.04, 0.04], MAT.CLOTH);
    mb.box([sx * 0.05, 1.7, 0.15], [0.05, 0.012, 0.02], PERSON.hair, MAT.CLOTH);
  }
  // hair: cap of hair, topknot, red ribbon trailing back
  mb.blob([0, 1.72, -0.01], [0.145, 0.12, 0.15], { col: PERSON.hair, mat: MAT.CLOTH, noise: 0.06, lat: 6, lon: 10 });
  mb.blob([0, 1.86, -0.03], [0.065, 0.06, 0.065], { col: PERSON.hair, mat: MAT.CLOTH, noise: 0.05, lat: 5, lon: 8 });
  mb.tube([-0.07, 1.84, -0.03], [0.07, 1.84, -0.03], 0.03, 0.03, 4, PAL.red, MAT.CLOTH);
  mb.tube([0.0, 1.84, -0.08], [0.06, 1.62, -0.2], 0.025, 0.015, 3, PAL.red, MAT.CLOTH, 0.9);
  mb.tube([0.0, 1.84, -0.08], [-0.05, 1.58, -0.17], 0.025, 0.015, 3, PAL.red, MAT.CLOTH, 0.9);
  mb.pop();
  if (o.walk !== undefined) { mb.pop(); mb.pop(); }
}

// 天间 form: the flying pig (天蓬). Just the pig, and a cute one: a round body, a big head,
// a wide snout disc, rosy cheeks, two big floppy ears that fall forward over its eyes,
// stubby legs and a curly tail. It faces +z. Cloud wisps trail from its trotters.
const PIG = { skin: hex('#f6c2b6'), skinDark: hex('#eaa89b'), ear: hex('#e38a80'), earIn: hex('#cf6f6c'),
  nose: hex('#ee9d95'), nostril: hex('#7a3434'), cheek: hex('#f07f86'), hoof: hex('#8a5a50'),
  eye: [0.05, 0.03, 0.04], cloud: [1, 0.96, 0.93] };
function flyingPig(mb, o = {}) {
  // optional pose: paddle phase (radians) and amount for the legs, ear lift (radians, + = blown back), tail wag
  const pd = o.paddle || 0, pk = o.paddleAmt ?? 0, earUp = o.ear || 0, wag = o.wag || 0;
  mb.push(M4.translate(0, 0.25, 0));
  const S = { mat: MAT.SKIN, noise: 0.015 };
  // body: a round, plump bean
  mb.blob([0, 0.78, -0.12], [0.55, 0.52, 0.6], { ...S, col: PIG.skin, lat: 10, lon: 16 });
  mb.blob([0, 0.6, -0.06], [0.47, 0.36, 0.5], { ...S, col: PIG.skinDark, lat: 7, lon: 12 }); // belly
  // big head, almost as wide as the body
  const hz = 0.52, hy = 1.0;
  mb.blob([0, hy, hz], [0.46, 0.43, 0.42], { ...S, col: PIG.skin, lat: 10, lon: 16 });
  mb.blob([0, hy - 0.2, hz + 0.06], [0.38, 0.22, 0.34], { ...S, col: PIG.skin, lat: 6, lon: 10 }); // chubby jowls
  // short, wide snout ending in a big round disc
  mb.tube([0, hy - 0.08, hz + 0.32], [0, hy - 0.1, hz + 0.45], 0.19, 0.18, 14, PIG.skin, MAT.SKIN, 0, { rings: 2 });
  mb.blob([0, hy - 0.1, hz + 0.46], [0.19, 0.16, 0.04], { col: PIG.nose, mat: MAT.SKIN, noise: 0, lat: 4, lon: 14 });
  for (const sx of [-1, 1]) {
    mb.blob([sx * 0.065, hy - 0.1, hz + 0.495], [0.035, 0.055, 0.014], { col: PIG.nostril, mat: MAT.EYE, noise: 0, lat: 3, lon: 6 });
    // round shiny eyes with a catch-light, peeking out under the ears
    mb.blob([sx * 0.18, hy + 0.02, hz + 0.36], [0.075, 0.085, 0.04], { col: PIG.eye, mat: MAT.EYE, noise: 0, lat: 4, lon: 6 });
    mb.blob([sx * 0.16, hy + 0.06, hz + 0.395], [0.025, 0.025, 0.012], { col: [1, 1, 1], mat: MAT.SPARK, noise: 0, lat: 2, lon: 4 });
    // rosy cheeks
    mb.blob([sx * 0.3, hy - 0.1, hz + 0.26], [0.1, 0.07, 0.05], { col: PIG.cheek, mat: MAT.SKIN, noise: 0, lat: 3, lon: 6 });
    // big floppy ears: rooted at the top corners of the head, flopping forward over the eyes
    mb.with(M4.chain(M4.translate(sx * 0.3, hy + 0.34, hz + 0.02), M4.rotZ(sx * -0.6), M4.rotX(0.5 - earUp)), () => {
      mb.blob([sx * 0.15, 0.02, 0.12], [0.24, 0.05, 0.26], { col: PIG.ear, mat: MAT.SKIN, noise: 0.02, lat: 5, lon: 10, aux: 0.4 });
      mb.blob([sx * 0.22, -0.03, 0.32], [0.16, 0.045, 0.16], { col: PIG.ear, mat: MAT.SKIN, noise: 0.02, lat: 4, lon: 8 });
      mb.blob([sx * 0.15, -0.035, 0.16], [0.15, 0.02, 0.18], { col: PIG.earIn, mat: MAT.SKIN, noise: 0, lat: 3, lon: 8 });
    });
  }
  // four stubby legs, paddling the air
  for (const sx of [-1, 1]) for (const [lz, sw, ph] of [[0.24, 0.06, 0], [-0.46, 0.12, Math.PI]]) {
    const top = [sx * 0.28, 0.46, lz], bot = [sx * 0.3, 0.2, lz - sw];
    // legs paddle the air in a trot: diagonal pairs move together
    const a = Math.sin(pd + ph + (sx > 0 ? Math.PI : 0)) * 0.55 * pk;
    mb.with(M4.chain(M4.translate(...top), M4.rotX(a), M4.translate(...V.mul(top, -1))), () => {
      mb.tube(top, bot, 0.13, 0.1, 8, PIG.skin, MAT.SKIN, 0, { rings: 2 });
      mb.blob(V.add(bot, [0, -0.03, 0]), [0.095, 0.05, 0.095], { col: PIG.hoof, mat: MAT.SKIN, noise: 0, lat: 4, lon: 6 });
    });
  }
  // curly tail
  const tail = [];
  for (let i = 0; i <= 10; i++) { const a = i * 0.95; tail.push([Math.sin(a) * 0.06 + wag * i * 0.012, 0.92 + i * 0.012 + Math.cos(a) * 0.06, -0.72 - i * 0.018]); }
  for (let i = 0; i < tail.length - 1; i++) mb.tube(tail[i], tail[i + 1], 0.03, 0.026, 5, PIG.skinDark, MAT.SKIN);
  if (o.elegant) {
    // a mount of the heavenly court: red silk collar with a small gold bell, a 披帛 sash that floats
    // in an arc above the back and trails behind, and an auspicious cloud (祥云) to ride on
    const collar = hex('#a8242a'), gold = hex('#d9ab4f'), sash = hex('#c9343a'), sashIn = hex('#efe2c8');
    for (let k = 0; k < 14; k++) {
      const a0 = k / 14 * Math.PI * 2, a1 = (k + 1) / 14 * Math.PI * 2;
      const P0 = [Math.cos(a0) * 0.47, 0.8 + Math.sin(a0) * 0.42, 0.18], P1 = [Math.cos(a1) * 0.47, 0.8 + Math.sin(a1) * 0.42, 0.18];
      mb.tube(P0, P1, 0.028, 0.028, 5, collar, MAT.CLOTH);
    }
    mb.blob([0, 0.37, 0.24], [0.07, 0.08, 0.07], { col: gold, mat: MAT.GOLD, aux: 0.6, noise: 0, lat: 5, lon: 8 });
    const pts = [];
    for (let k = 0; k <= 26; k++) {
      const u = k / 26;
      pts.push([0.42 * Math.cos(u * Math.PI * 1.2) - 0.1 * u, 1.18 + 0.32 * Math.sin(u * Math.PI) + 0.12 * Math.sin(u * 9), 0.25 - 1.7 * u]);
    }
    for (let k = 0; k < pts.length - 1; k++) mb.tube(pts[k], pts[k + 1], 0.045, 0.045, 4, k % 5 === 0 ? sashIn : sash, MAT.SILK);
    const cl = hex('#f6f1e8');
    for (let k = 0; k < 9; k++) {
      const x = -0.75 + k * 0.19;
      mb.blob([x, 0.05 + 0.04 * Math.sin(k), -0.1 - 0.05 * Math.cos(k * 1.3)], [0.2, 0.09, 0.32], { col: cl, mat: MAT.CLOUD, noise: 0.05, seed: 90 + k, lat: 4, lon: 8 });
    }
    for (const sx of [-1, 1]) for (let k = 0; k < 10; k++) {
      const a = k * 0.62, rr = 0.2 - k * 0.016;
      mb.blob([sx * 0.95 + Math.cos(a) * rr * sx, 0.08 + Math.sin(a) * rr, -0.1], [0.05, 0.05, 0.12], { col: cl, mat: MAT.CLOUD, noise: 0, lat: 3, lon: 6 });
    }
  }
  // cloud wisps trailing from the trotters
  if (o.cloud !== false && !o.elegant) {
    const r = rng(77);
    for (let i = 0; i < 7; i++) {
      const z = 0.3 - i * 0.28;
      mb.blob([r.range(-0.3, 0.3), 0.06 + i * 0.03, z], [0.24 - i * 0.02, 0.1, 0.2], { col: PIG.cloud, mat: MAT.CLOUD, noise: 0.2, seed: i, lat: 4, lon: 7 });
    }
  }
  mb.pop();
}
