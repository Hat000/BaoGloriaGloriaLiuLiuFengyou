'use strict';
// First playable: walk the player through the three worlds.
//   阴间: the soul-guiding lamp, floating.   阳间: the person, walking.   天间: the flying pig.
// WASD / arrow keys (or drag on a touch screen) to move, Shift to hurry, 1 2 3 to jump between worlds.
// Each world has an exit (the ghost gate, the top of the lane, the hall) that leads to the next.
//
// No jitter: the renderer's snapping camera (R.snap) moves the glyph grid only in whole 2-cell steps
// and slides the finished image by the remainder, so the world keeps its glyphs while the view glides.

const WORLDS = ['yin', 'yang', 'tian'];
const FORM_NAME = { lamp: '引魂灯 · the lamp', person: '人 · the person', pig: '天蓬 · the flying pig' };

// ---- the player's meshes. Poses are baked once per form into small keyframe sets and picked per frame.
// Sizes are under the lookbook's (lamp 2.4 -> 1.4, person 1.5 -> 1.3, pig 1.3 -> 1.1).
const HERO_SCALE = { lamp: 1.4, person: 1.3, pig: 1.1 };
const TASSEL = [-0.7, -0.35, 0, 0.35, 0.7];
function heroMeshes(R, form) {
  const one = (fn) => { const mb = new MeshBuilder(); fn(mb); return R.uploadMesh(mb.build()); };
  const S = HERO_SCALE[form], sc = (fn) => one((mb) => mb.with(M4.scale(S, S, S), () => fn(mb)));
  const out = {};
  if (form === 'lamp') {
    // the tassel swings on two axes (5 x 5 poses), and the lamp blinks
    out.tassel = [];
    for (const tf of TASSEL) for (const ts of TASSEL) out.tassel.push(sc((mb) => soulLamp(mb, { tassel: [tf, ts] })));
    out.blink = sc((mb) => soulLamp(mb, { eyes: 'closed' }));
  } else if (form === 'person') {
    const N = 16;
    const cyc = (f) => Array.from({ length: N }, (_, i) => { const w = (i / N) * TAU; return sc((mb) => person(mb, f(w, Math.sin(w), Math.cos(w)))); });
    // walk: hips swing, knees bend on the forward swing so the feet lift, the free arm swings against the
    // legs, the shoulders turn against the hips, and the lantern rocks on its stick
    out.walk = cyc((w, s, c) => ({ walk: w, arm: -s * 0.75, lanternSwing: c * 0.1 }));
    // run: longer stride and higher knees, a big arm swing, the lantern streams back and bounces
    out.run = cyc((w, s, c) => ({ walk: w, stride: 1.5, arm: -s * 1.4, lanternSwing: -0.35 + Math.cos(2 * w) * 0.12 }));
    // idle: a slow loop of breathing, the lantern drifting, and a look to each side
    out.idle = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * TAU;
      return sc((mb) => person(mb, { arm: Math.sin(a * 2) * 0.06, lanternSwing: Math.sin(a * 2 + 0.7) * 0.1, head: Math.sin(a) * 0.55 * Math.min(1, Math.abs(Math.sin(a)) * 1.6) }));
    });
  } else {
    // paddling cycles: drifting (soft paddle, ears flopped forward) and flying (fast paddle, ears blown back)
    const N = 12;
    out.drift = Array.from({ length: N }, (_, i) => sc((mb) => flyingPig(mb, { elegant: true, paddle: (i / N) * TAU, paddleAmt: 0.35, ear: Math.sin((i / N) * TAU) * 0.06, wag: Math.sin((i / N) * TAU * 2) * 0.8 })));
    out.fly = Array.from({ length: N }, (_, i) => sc((mb) => flyingPig(mb, { elegant: true, paddle: (i / N) * TAU, paddleAmt: 1, ear: 0.4 + Math.sin((i / N) * TAU * 2) * 0.12, wag: Math.sin((i / N) * TAU) * 1.4 })));
  }
  out.all = Object.values(out).flat();
  return out;
}

// push a circle at (x, z) out of every solid it overlaps: circles, segments (walls) and turned boxes (houses)
function pushOut(x, z, rad, solids) {
  for (let it = 0; it < 3; it++) for (const s of solids) {
    if (s.hw !== undefined) {
      const c = Math.cos(s.ry), sn = Math.sin(s.ry);
      // into the box frame: rotY(ry) maps local +x to (cos, -sin) and local +z to (sin, cos)
      const dx = x - s.x, dz = z - s.z;
      const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
      const qx = clamp(lx, -s.hw, s.hw), qz = clamp(lz, -s.hd, s.hd);
      let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
      let nx, nz;
      if (d > 1e-6) { if (d >= rad) continue; nx = lx + (ex / d) * (rad - d); nz = lz + (ez / d) * (rad - d); }
      else { // inside: leave by the nearest face
        const px = s.hw - Math.abs(lx), pz = s.hd - Math.abs(lz);
        if (px < pz) { nx = Math.sign(lx || 1) * (s.hw + rad); nz = lz; } else { nx = lx; nz = Math.sign(lz || 1) * (s.hd + rad); }
      }
      x = s.x + nx * c + nz * sn; z = s.z - nx * sn + nz * c;
      continue;
    }
    let cx = s.x, cz = s.z;
    if (s.ax !== undefined) {
      const vx = s.bx - s.ax, vz = s.bz - s.az, t = clamp(((x - s.ax) * vx + (z - s.az) * vz) / (vx * vx + vz * vz), 0, 1);
      cx = s.ax + vx * t; cz = s.az + vz * t;
    }
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz), m = s.r + rad;
    if (d < m) { const k = d > 1e-6 ? m / d : 0; x = cx + dx * k; z = cz + (d > 1e-6 ? dz * k : m); }
  }
  return [x, z];
}

(async function main() {
  const params = new URLSearchParams(location.search);
  const canvas = document.getElementById('view');
  const titleEl = document.getElementById('title'), subEl = document.getElementById('subtitle');
  const hintEl = document.getElementById('hint'), fadeEl = document.getElementById('fade'), promptEl = document.getElementById('prompt');
  try {
    await Promise.race([
      Promise.all([document.fonts.load('20px "JetBrains Mono"'), document.fonts.load('20px "Noto Serif SC"')]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch (e) { /* system fonts */ }

  let R;
  // the game draws at up to 1.5 device pixels per CSS pixel: the final composite is the costliest pass and its
  // cost grows with the square of this, while glyphs stay crisp (?dpr=2 for full retina sharpness)
  try { R = new AsciiRenderer(canvas, { dpr: parseFloat(params.get('dpr')) || Math.min(window.devicePixelRatio || 1, 1.5) }); }
  catch (e) { const er = document.getElementById('error'); er.hidden = false; er.textContent = e.message; return; }
  R.snap = !params.has('nosnap');   // ?nosnap shows what the camera looks like without the fix
  // the demo storyline (src/story.js) drives the game unless ?free asks for the open walk through the worlds
  const STORY = typeof Story !== 'undefined' && !params.has('free') ? Story : null;
  if (STORY) document.body.classList.add('story');

  // ---- input
  const keys = new Set();
  const pad = { x: 0, y: 0, on: false, ox: 0, oy: 0 };
  addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, button')) return;
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    keys.add(k);
    if (!STORY && (k === '1' || k === '2' || k === '3')) go(WORLDS[+k - 1]);
    if (k === 'n' && (cur === 'yang' || cur === 'yangday')) go(cur === 'yang' ? 'yangday' : 'yang', true);
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  canvas.addEventListener('pointerdown', (e) => { pad.on = true; pad.ox = e.clientX; pad.oy = e.clientY; pad.x = pad.y = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!pad.on) return;
    const dx = e.clientX - pad.ox, dy = e.clientY - pad.oy, L = Math.hypot(dx, dy), m = 60;
    pad.x = L > 8 ? dx / Math.max(L, m) : 0; pad.y = L > 8 ? dy / Math.max(L, m) : 0;
  });
  const padOff = () => { pad.on = false; pad.x = pad.y = 0; };
  canvas.addEventListener('pointerup', padOff); canvas.addEventListener('pointercancel', padOff);
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));

  // ---- world state
  let cur = null, sc = null, G = null, meshes = {}, form = null;
  const st = { x: 0, z: 0, y: 0, vy: 0, vx: 0, vz: 0, yaw: 0, lean: 0, roll: 0, phase: 0, speed: 0, idle: 0, run: 0,
    tas: [0, 0], tasV: [0, 0], blink: 2.5, look: 0, pvx: 0, pvz: 0 };
  const cam = { x: 0, y: 0, z: 0 };
  let fade = 1, pending = null, exitCool = 0, afterLoad = null;

  function load(key, keepPos) {
    const prev = st.x, prevZ = st.z;
    cur = key; sc = SCENES[key]; G = sc.game;
    G.hero.live = true;
    if (sc.env.v2) {
      // sharper contours on the player in the dark worlds (on 天间's toned ground they thin the pig out)
      sc.env.v2.heroDetail = params.has('nodetail') || (sc.env.v2.key || 0) > 0.5 ? 0 : 1;
      // the player is drawn in quarter-size glyphs; grass and needles become free line strokes
      // the player is drawn in surface glyphs: rows of small glyphs that follow its form (?nosurf for the grid)
      sc.env.v2.heroSurf = !params.has('nosurf');
      // the dark rim was for the grid-drawn player; around surface glyphs it reads as the world darkening
      if (sc.env.v2.heroSurf) sc.env.v2.rim = 0; else delete sc.env.v2.rim;
      // the lamp is small and is a light: tighter rows, and its glow carried into its glyphs
      if (G.form === 'lamp') Object.assign(sc.env.v2, { surfPitch: [0.46, 0.4], surfGlyph: [0.52, 0.52], surfEmit: 2.2, surfGain: 1.8 });
      sc.env.v2.quarter = params.has('quarter');
      sc.env.v2.lines = !params.has('nolines');
      if (params.get('ss')) sc.env.v2.ss = +params.get('ss');
      if (params.get('bladeK')) sc.env.v2.bladeK = +params.get('bladeK');   // grass blade brightness (default 0.82)
      // glow is only a quiet cheat behind the glyphs (Fengyou): scale the light wash, the bloom between
      // glyphs and the glyph halos well down from the lookbook values (once per scene)
      const yin = key === 'yin';
      const v2 = sc.env.v2, gk = params.has('glow') ? +params.get('glow') : (yin ? 0.2 : 0.35);
      // 阴间 only (Fengyou): everything but the lamp is darker with less glow, so the lamp's own glow makes it special
      v2.worldK = params.has('dim') ? +params.get('dim') : (yin ? 0.72 : 1);
      // 人间 (story): the person gets a faint aura and brighter glyphs so it reads against busy ground (Fengyou)
      const ren = key.startsWith('ren');
      v2.surfHalo = params.has('aura') ? +params.get('aura') : (yin ? 0.09 : ren ? 0.06 : 0);
      if (ren && G.form === 'person') v2.surfGain = params.has('sgain') ? +params.get('sgain') : 1.9;
      if (!v2.__lookGlow) v2.__lookGlow = { groundAmt: v2.groundAmt ?? 0.5, bloomBg: v2.bloomBg ?? 0.6, halo: v2.halo ?? 0.25, glow: sc.env.glow ?? 1 };
      const lg = v2.__lookGlow;
      v2.groundAmt = lg.groundAmt * gk; v2.bloomBg = lg.bloomBg * gk; v2.halo = lg.halo * (0.4 + 0.6 * gk); sc.env.glow = lg.glow * (0.5 + 0.5 * gk);
    }
    // small life on the ground: pebbles, fallen petals and leaves, and a little drifting dust, as single
    // glyphs off the grid (world-anchored, hidden by anything in front)
    if (!sc.__life && !params.has('nolife')) {
      const [b0, b1, b2, b3] = G.bounds, pal = {
        yin: { bits: [["'", [0.62, 0.12, 0.1]], [',', [0.55, 0.1, 0.09]], ['.', [0.32, 0.32, 0.34]], ['o', [0.24, 0.24, 0.26]]], dust: [0.5, 0.62, 0.62] },
        yang: { bits: [[',', [0.85, 0.52, 0.18]], ['`', [0.78, 0.42, 0.16]], ["'", [0.9, 0.3, 0.22]], ['.', [0.55, 0.52, 0.46]], ['o', [0.45, 0.43, 0.38]]], dust: [0.7, 0.62, 0.42] },
        tian: { bits: [["'", [0.86, 0.42, 0.5]], [',', [0.8, 0.36, 0.44]], ['`', [0.82, 0.62, 0.22]], ['.', [0.55, 0.5, 0.6]]], dust: [1, 0.96, 0.88] },
      }[key === 'yangday' ? 'yang' : key] || { bits: [['.', [0.3, 0.3, 0.3]]], dust: [0.6, 0.6, 0.6] };
      const bits = [];
      for (let i = 0; bits.length < 700 && i < 8000; i++) {
        const x = b0 + hash2(i, 41) * (b1 - b0), z = b2 + hash2(i, 43) * (b3 - b2);
        if (G.blocked(x, z)) continue;
        const [ch, c] = pal.bits[Math.floor(hash2(i, 47) * pal.bits.length)];
        const y = (G.surface || G.ground).call(G, x, z);
        bits.push({ x, z, y, ch, c, rot: (hash2(i, 53) - 0.5) * 2.4, size: 0.45 + hash2(i, 59) * 0.15 });
      }
      const base = sc.sprites;
      sc.__life = true;
      sc.sprites = (t) => {
        const out = base ? base(t) : [];
        if (sc.gameSprites && !params.has('nolife2')) out.push(...sc.gameSprites(t, sc.env.v2.worldK ?? 1));
        for (const b of bits) {
          out.push({ p: [b.x, b.y + 0.05, b.z], c: b.c.map((v) => v * (sc.env.v2.worldK ?? 1)), ch: b.ch, size: b.size, rot: b.rot, ink: true, halo: 0.9 });
        }
        for (let i = 0; i < 24; i++) {   // dust drifting in the light
          const ph = hash2(i, 61) * 40, life = (t * 0.05 + hash2(i, 67)) % 1;
          const x = st.x + (hash2(i, 71) - 0.5) * 16 + Math.sin(t * 0.3 + ph) * 0.8;
          const z = st.z + (hash2(i, 73) - 0.5) * 12 + Math.cos(t * 0.23 + ph) * 0.8;
          const y = st.y + 0.3 + life * 2.2;
          out.push({ p: [x, y, z], c: pal.dust.map((v) => v * 0.55 * Math.sin(life * Math.PI)), ch: '.', size: 0.4, halo: 0.25 });
        }
        return out;
      };
    }
    // a still world: mist holds its place, and distance fog is measured from a fixed point (the start)
    sc.env.fogDrift = 0;
    if (key === 'yin') {
      sc.env.grassWind = 0;
      sc.env.v2.bigMats = [];   // the abyss past the cliffs: mist in small faint marks, not big floating glyphs
      sc.env.shadowWind = 0;  // swaying willows keep still shadows, so the ground under them does not flicker
      // lanterns, the bridge and the gate get a line of glyphs along their borders (?outline=)
      sc.env.v2.outline = params.has('outline') ? +params.get('outline') : 0.9;
      sc.env.v2.outlineMats = ['STONE', 'WOOD', 'METAL', 'PLANK', 'ROOF'];
      // the lamp reveals the world: finer glyphs around it (?reveal= radius, 0 for off)
      const rv = params.has('reveal') ? +params.get('reveal') : 4.5;
      sc.env.v2.reveal = rv > 0 ? { p: null, r: rv, q: params.has('revealQ') ? +params.get('revealQ') : 0 } : null;
      // finer ground: a glyph-scale texture, and detailed spots drop to half-size glyphs sooner
      sc.env.groundDetail = params.has('gd') ? +params.get('gd') : 0.6;
      sc.env.v2.autoFine = params.has('af') ? +params.get('af') : 0.12;
    }
    // distance fog follows the (snapped) camera, so what the lamp walks up to comes out of the mist,
    // like the red of the ghost gate. It only changes when the camera steps, never while standing still.
    if (params.has('fogref') && !sc.env.fogRef) { const hm = G.home || G.hero.p; sc.env.fogRef = [hm[0], hm[1], hm[2]]; }
    const camDef = Object.assign({}, G.camera);
    sc.camera = { target: [0, 0, 0], pitch: camDef.pitch, yaw: camDef.yaw, viewH: camDef.viewH };
    if (params.has('dbg')) {   // debug: freeze parts of the scene to find what changes while standing still
      const b = +params.get('dbg'), frz = (f) => { let c = null; return (t) => c || (c = f(t)); };
      if (b & 1 && sc.lights) sc.lights = frz(sc.lights);
      if (b & 2) sc.env.wind = 0;
      if (b & 4 && sc.particles) sc.particles = frz(sc.particles);
      if (b & 8 && sc.sprites) sc.sprites = frz(sc.sprites);
    }
    R.loadScene(sc);
    if (form !== G.form) { if (meshes.all) meshes.all.forEach((m) => R.freeMesh(m)); meshes = heroMeshes(R, G.form); form = G.form; }
    const actor = { mesh: meshes.all[0], model: M4.ident(), hero: true };
    R.actors = [actor];
    if (STORY) STORY.onLoad(key, sc, G);
    if (!keepPos) {
      // start where the lookbook placed the player
      const home = G.home || (G.home = G.hero.p.slice()), hy = G.homeYaw ?? (G.homeYaw = G.hero.yaw);
      st.x = home[0]; st.z = home[2]; st.yaw = hy;
    } else { st.x = prev; st.z = prevZ; }
    st.vx = st.vz = st.vy = 0; st.y = G.ground(st.x, st.z);
    const L = G.camera.lead || [0, 0, 0];
    cam.x = st.x + L[0]; cam.y = st.y + L[1]; cam.z = st.z + L[2];
    titleEl.textContent = sc.title; subEl.textContent = `${sc.subtitle.split(' · ')[0]} · ${FORM_NAME[G.form]}`;
    document.querySelectorAll('[data-go]').forEach((b) => b.classList.toggle('on', b.dataset.go === key || (key === 'yangday' && b.dataset.go === 'yang')));
    document.body.classList.toggle('day', key === 'yangday');
    exitCool = 1.0;
    return actor;
  }
  let actor = null;
  function go(key, instant) {
    if (!SCENES[key] || pending) return;
    if (instant) { actor = load(key, true); return; }
    pending = key;
  }

  function size() { R.resize(innerWidth, innerHeight); }
  addEventListener('resize', size);
  size();
  const startKey = STORY ? STORY.startKey(location.hash.slice(1)) : WORLDS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'yin';
  actor = load(startKey);

  // ---- one simulation step
  function step(dt, t) {
    const c = sc.camera;
    // camera-relative input: up on the screen is away from the camera
    let ix = 0, iy = 0;
    if (keys.has('w') || keys.has('arrowup')) iy += 1;
    if (keys.has('s') || keys.has('arrowdown')) iy -= 1;
    if (keys.has('d') || keys.has('arrowright')) ix += 1;
    if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
    if (pad.on) { ix += pad.x; iy -= pad.y; }
    const il = Math.hypot(ix, iy); if (il > 1) { ix /= il; iy /= il; }
    if (pending || (STORY && STORY.locked())) ix = iy = 0;
    // the story can walk the player itself (cutscenes, tests): a camera-relative push toward a point
    const auto = STORY && !pending && STORY.autoInput(c.yaw);
    if (auto) { ix = auto[0]; iy = auto[1]; }
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
    const hurry = keys.has('shift') ? 1.6 : 1;
    const wx = (rx * ix + fx * iy) * G.speed * hurry, wz = (rz * ix + fz * iy) * G.speed * hurry;
    // ease toward the wanted velocity (the lamp drifts, the person stops quickly)
    const acc = G.form === 'person' ? 12 : G.form === 'pig' ? 4 : 5;
    const k = 1 - Math.exp(-acc * dt);
    st.vx += (wx - st.vx) * k; st.vz += (wz - st.vz) * k;
    // move, then slide along whatever is in the way
    const [b0, b1, b2, b3] = G.bounds;
    let nx = clamp(st.x + st.vx * dt, b0, b1), nz = clamp(st.z + st.vz * dt, b2, b3);
    [nx, nz] = pushOut(nx, nz, G.radius, G.solids || []);
    if (G.blocked(nx, nz)) {
      if (!G.blocked(nx, st.z)) nz = st.z; else if (!G.blocked(st.x, nz)) nx = st.x; else { nx = st.x; nz = st.z; }
    }
    const mvx = (nx - st.x) / dt, mvz = (nz - st.z) / dt;
    st.x = nx; st.z = nz;
    st.speed = Math.hypot(mvx, mvz);
    // turn to face the way it moves
    if (Math.hypot(st.vx, st.vz) > 0.25) {
      const want = Math.atan2(st.vx, st.vz);
      let d = want - st.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      const turn = (G.form === 'person' ? 10 : 5) * dt;
      st.yaw += clamp(d, -turn * 2.5, turn * 2.5) * Math.min(1, turn * 1.5);
      st.roll += (clamp(-d * 0.5, -0.35, 0.35) - st.roll) * (1 - Math.exp(-4 * dt));
    } else st.roll *= Math.exp(-3 * dt);
    // height: float or glide toward the surface below (critically damped)
    const gy = G.ground(st.x, st.z), w = G.form === 'person' ? 18 : 5;
    // small steps: one big step of this stiff spring blows up when a frame is slow (dt 0.05+)
    for (let n = Math.ceil(dt / 0.008), h = dt / n, i = 0; i < n; i++) { st.vy += ((gy - st.y) * w * w - 2 * w * st.vy) * h; st.y += st.vy * h; }
    // the story's hops and falls ride on top of the height (st.jy)
    const jy = st.jy || 0;
    const sp = st.speed / G.speed;
    st.lean += (clamp(sp, 0, 1.6) - st.lean) * (1 - Math.exp(-5 * dt));

    // ---- animation and the model matrix
    let m, glowLocal = null;
    const moving = st.speed > 0.2;
    st.idle = moving ? 0 : st.idle + dt;
    st.run += ((keys.has('shift') && moving ? 1 : 0) - st.run) * (1 - Math.exp(-6 * dt));
    // acceleration in the player's own frame (x right, z forward): swinging parts react to it
    const ax = (st.vx - st.pvx) / dt, az = (st.vz - st.pvz) / dt; st.pvx = st.vx; st.pvz = st.vz;
    const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw);
    const aF = ax * sy + az * cy, aR = ax * cy - az * sy;
    const vF = st.vx * sy + st.vz * cy;
    if (G.form === 'lamp') {
      // Idle: a slow bob, a pendulum sway, and after a while it turns to look about.
      // Moving: it leans into its drift, bobs quicker, and the red tassel trails and swings behind.
      // idle: it breathes (a slow rise and fall with its light swelling at the top), sways on an unseen
      // string, peers left and right, and every so often does a little hop and spins once to look around
      const still = clamp(st.idle / 0.8, 0, 1);
      const breath = Math.sin(st.idle * 1.6);
      const ic = st.idle - 4.5, cyc = ic > 0 ? ic % 7 : -1;   // a 7-second idle loop after 4.5 s
      const hop = cyc >= 0 && cyc < 1.1 ? Math.sin((cyc / 1.1) * Math.PI) : 0;
      const spin = cyc >= 0.15 && cyc < 1.25 ? (1 - Math.cos(((cyc - 0.15) / 1.1) * Math.PI)) * Math.PI : 0;
      const bob = Math.sin(t * 1.7) * 0.06 + Math.sin(t * 0.63) * 0.03 + (moving ? Math.sin(t * 5.2) * 0.025 : 0)
        + still * (breath * 0.06 + hop * 0.32);
      const sway = Math.sin(t * 1.1) * (0.05 + 0.04 * still) + st.roll * 0.6;
      const peer = st.idle > 1.5 && !(cyc >= 0 && cyc < 1.4) ? Math.sin((st.idle - 1.5) * 0.9) * 0.7 : 0;
      st.look += (peer - st.look) * (1 - Math.exp(-2.5 * dt));
      G.hero.pulse = 1 + still * (0.18 * breath + 0.35 * hop);
      // the tassel is a damped pendulum driven by the lamp's acceleration, plus a trail while moving
      for (let q = 0; q < 2; q++) {
        const drive = q === 0 ? -aF * 0.05 - vF * 0.09 : aR * 0.05 + st.roll * 0.4;
        const tgt = drive + (q === 0 ? Math.sin(t * 1.3) * 0.06 : Math.sin(t * 1.1 + 1) * 0.06);
        st.tasV[q] += ((tgt - st.tas[q]) * 30 - st.tasV[q] * 3.2) * dt; st.tas[q] += st.tasV[q] * dt;
        st.tas[q] = clamp(st.tas[q], -0.7, 0.7);
      }
      const ti = (v) => clamp(Math.round((v + 0.7) / 0.35), 0, 4);
      st.blink -= dt; if (st.blink < -0.14) st.blink = 2.5 + hash2(Math.floor(t), 3) * 4;
      actor.mesh = st.blink < 0 ? meshes.blink : meshes.tassel[ti(st.tas[0]) * 5 + ti(st.tas[1])];
      m = M4.chain(M4.translate(st.x, st.y + bob + jy, st.z), M4.rotY(st.yaw + st.look + spin), M4.rotX(0.18 * st.lean + Math.sin(t * 1.3) * 0.02), M4.rotZ(sway + 0.04 + (st.tumble || 0)));
      // its shadow stays put while it idles: a shadow swaying on the ground re-cut the ground's glyphs
      actor.shadowModel = M4.chain(M4.translate(st.x, st.y + Math.min(0, jy), st.z), M4.rotY(st.yaw));
    } else if (G.form === 'person') {
      // walk and run cycles run on distance travelled, so feet do not slide; idle is a slow breathing loop
      const run = st.run > 0.5;
      st.phase += st.speed * dt / (run ? 2.1 : 1.25);
      const ph = ((st.phase % 1) + 1) % 1;
      let bounce, lean, roll = 0;
      if (moving) {
        const set = run ? meshes.run : meshes.walk;
        actor.mesh = set[Math.floor(ph * 16) % 16];
        bounce = 0;   // the gait meshes rise and fall on their own (the body sits on the lowest foot)
        lean = run ? 0.16 : 0.05;
        roll = Math.sin(ph * TAU) * (run ? 0.03 : 0.015);
      } else {
        const ip = (st.idle / 7) % 1;   // a 7-second idle loop
        actor.mesh = meshes.idle[Math.floor(ip * 24) % 24];
        bounce = Math.sin(t * 1.6) * 0.008;
        lean = 0;
      }
      // its own lean (st.lean is the speed-driven lean of the floating forms; reusing it tipped the walker ~17°)
      st.plean = (st.plean || 0) + (lean - (st.plean || 0)) * (1 - Math.exp(-6 * dt));
      m = M4.chain(M4.translate(st.x, st.y + bounce + jy, st.z), M4.rotY(st.yaw), M4.rotZ(roll), M4.rotX(st.plean - aF * 0.004));
      glowLocal = G.glowLocal;
    } else {
      // the pig bobs on its cloud and paddles slowly; when it flies the legs paddle hard, the ears blow
      // back, it banks into turns and noses down; when it stops it rears up a little and settles
      const fly = clamp(st.speed / G.speed, 0, 1);
      st.phase += dt * (1.0 + fly * 2.2) * (1 + st.run * 0.5);
      const ph = ((st.phase % 1) + 1) % 1;
      actor.mesh = (fly > 0.35 ? meshes.fly : meshes.drift)[Math.floor(ph * 12) % 12];
      const bob = Math.sin(t * 1.4) * 0.16 * (1 - fly * 0.5) + Math.sin(ph * TAU * 2) * 0.04 * fly + Math.sin(t * 0.5) * 0.08;
      m = M4.chain(M4.translate(st.x, st.y + bob, st.z), M4.rotY(st.yaw), M4.rotX(0.14 * st.lean - aF * 0.02 + Math.sin(t * 1.4 + 0.6) * 0.03), M4.rotZ(st.roll * 1.1 + Math.sin(t * 0.9) * 0.03));
    }
    actor.model = m;
    G.hero.p = G.form === 'lamp' ? M4.xform(m, [0, 0, 0]) : [st.x, st.y, st.z];
    G.hero.lp = [st.x, st.y + Math.min(0, jy), st.z];   // where the light sits: the lamp's place, not its idle bob
    if (sc.env.v2 && sc.env.v2.reveal) sc.env.v2.reveal.p = G.hero.lp;
    G.hero.yaw = st.yaw;
    if (glowLocal) G.hero.glow = M4.xform(m, glowLocal);

    // ---- the camera follows with a soft lag, looking a little ahead
    const L = G.camera.lead || [0, 0, 0];
    const ck = 1 - Math.exp(-3.2 * dt);
    cam.x += (st.x + L[0] - cam.x) * ck; cam.z += (st.z + L[2] - cam.z) * ck;
    cam.y += (st.y + L[1] - cam.y) * (1 - Math.exp(-2 * dt));
    c.target = [cam.x, cam.y, cam.z];

    // ---- exits to the next world
    exitCool = Math.max(0, exitCool - dt);
    let near = null;
    for (const ex of (STORY ? [] : G.exits) || []) if (Math.hypot(st.x - ex.x, st.z - ex.z) < ex.r + 1.6) near = ex;
    if (!STORY) { promptEl.textContent = near ? near.text : ''; promptEl.classList.toggle('on', !!near); }
    if (near && exitCool === 0 && Math.hypot(st.x - near.x, st.z - near.z) < near.r) go(near.to);
  }

  // ---- loop
  let last = performance.now(), t = 2, hintT = 0;
  const fixedT = params.has('still') ? parseFloat(params.get('t') || '4') : null;
  window.__game = { st, keys, step, pushOut, SCENES, go: (k) => { actor = load(k); }, R, get cur() { return cur; } }; // for tests
  if (STORY) STORY.init({
    st, keys, R, params, get cur() { return cur; }, get G() { return G; }, get sc() { return sc; }, get fade() { return fade; },
    // change world behind a fade; then() runs once the new world is loaded
    go(key, then) { if (!SCENES[key]) return; pending = key; afterLoad = then || null; },
    // put the player somewhere, the camera with it
    place(x, z, yaw) {
      st.x = x; st.z = z; if (yaw !== undefined) st.yaw = yaw; st.vx = st.vz = st.vy = 0; st.y = G.ground(x, z);
      const L = G.camera.lead || [0, 0, 0]; cam.x = x + L[0]; cam.y = st.y + L[1]; cam.z = z + L[2];
    },
  });
  function frame(now) {
    // a slow frame still moves the world by the real time it took (up to 0.1 s), so speed stays even
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    t += dt;
    if (pending) { fade = Math.min(1, fade + dt * 2.5); if (fade >= 1) { actor = load(pending); pending = null; if (afterLoad) { const f = afterLoad; afterLoad = null; f(); } } }
    else fade = Math.max(0, fade - dt * (STORY ? STORY.fadeSpeed() : 1.6));
    if (STORY) STORY.step(dt, t);
    step(dt, t);
    if (STORY) STORY.post(dt, t);
    // a full-screen minigame covers the world: skip drawing it
    if (!STORY || !STORY.covered()) R.render(t);
    fadeEl.style.opacity = fade.toFixed(3);
    hintT += dt; if (hintT > 9 && (st.speed > 0.5)) hintEl.classList.add('dim');
    requestAnimationFrame(frame);
  }
  if (params.has('manual')) { // tests drive the clock themselves: __game.tick(dt)
    window.__game.tick = (dt) => {
      t += dt; fade = 0; fadeEl.style.opacity = 0;
      if (pending) { actor = load(pending); pending = null; if (afterLoad) { const f = afterLoad; afterLoad = null; f(); } }
      if (STORY) STORY.step(dt, t);
      step(dt, t);
      if (STORY) STORY.post(dt, t);
      if ((!STORY || !STORY.covered()) && !window.__norender) R.render(t);
    };
    document.body.dataset.ready = '1';
    return;
  }
  if (fixedT !== null) { // still frame for screenshots
    fade = 0; fadeEl.style.opacity = 0;
    for (let i = 0; i < 30; i++) step(1 / 30, fixedT);
    R.render(fixedT);
    document.body.dataset.ready = '1';
    return;
  }
  requestAnimationFrame(frame);
})();
