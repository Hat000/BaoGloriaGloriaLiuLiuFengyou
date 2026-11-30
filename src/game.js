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

// ---- the player's meshes, built once per form (the person has a walk cycle of 12 poses)
function heroMeshes(R, form) {
  const one = (fn) => { const mb = new MeshBuilder(); fn(mb); return R.uploadMesh(mb.build()); };
  if (form === 'lamp') return [one((mb) => soulLamp(mb, { scale: 2.4 }))];
  if (form === 'pig') return [one((mb) => mb.with(M4.scale(1.3, 1.3, 1.3), () => flyingPig(mb, { elegant: true })))];
  const out = [];
  for (let i = 0; i < 12; i++) out.push(one((mb) => mb.with(M4.scale(1.5, 1.5, 1.5), () => person(mb, { step: Math.sin((i / 12) * TAU) }))));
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
  try { R = new AsciiRenderer(canvas, { dpr: parseFloat(params.get('dpr')) || undefined }); }
  catch (e) { const er = document.getElementById('error'); er.hidden = false; er.textContent = e.message; return; }
  R.snap = !params.has('nosnap');   // ?nosnap shows what the camera looks like without the fix

  // ---- input
  const keys = new Set();
  const pad = { x: 0, y: 0, on: false, ox: 0, oy: 0 };
  addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, button')) return;
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    keys.add(k);
    if (k === '1' || k === '2' || k === '3') go(WORLDS[+k - 1]);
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
  let cur = null, sc = null, G = null, meshes = [], form = null;
  const st = { x: 0, z: 0, y: 0, vy: 0, vx: 0, vz: 0, yaw: 0, lean: 0, roll: 0, phase: 0, speed: 0 };
  const cam = { x: 0, y: 0, z: 0 };
  let fade = 1, pending = null, exitCool = 0;

  function load(key, keepPos) {
    const prev = st.x, prevZ = st.z;
    cur = key; sc = SCENES[key]; G = sc.game;
    G.hero.live = true;
    const camDef = Object.assign({}, G.camera);
    sc.camera = { target: [0, 0, 0], pitch: camDef.pitch, yaw: camDef.yaw, viewH: camDef.viewH };
    R.loadScene(sc);
    if (form !== G.form) { meshes.forEach((m) => R.freeMesh(m)); meshes = heroMeshes(R, G.form); form = G.form; }
    const actor = { mesh: meshes[0], model: M4.ident() };
    R.actors = [actor];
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
  const startKey = WORLDS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'yin';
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
    if (pending) ix = iy = 0;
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
    st.vy += ((gy - st.y) * w * w - 2 * w * st.vy) * dt; st.y += st.vy * dt;
    const sp = st.speed / G.speed;
    st.lean += (clamp(sp, 0, 1.6) - st.lean) * (1 - Math.exp(-5 * dt));

    // ---- animation and the model matrix
    let m, glowLocal = null;
    if (G.form === 'lamp') {
      // idle: a slow bob and a pendulum sway; moving: it leans into the way it drifts and trails a little
      const bob = Math.sin(t * 1.7) * 0.09 + Math.sin(t * 0.63) * 0.04;
      const sway = Math.sin(t * 1.1) * 0.05 + st.roll * 0.6;
      m = M4.chain(M4.translate(st.x, st.y + bob, st.z), M4.rotY(st.yaw), M4.rotX(0.16 * st.lean + Math.sin(t * 1.3) * 0.02), M4.rotZ(sway + 0.04));
      actor.mesh = meshes[0];
    } else if (G.form === 'person') {
      // walk cycle by distance travelled; idle: breathing
      st.phase += st.speed * dt / 1.3;
      const moving = st.speed > 0.15;
      const pose = moving ? Math.floor(((st.phase % 1) + 1) % 1 * 12) % 12 : 0;
      actor.mesh = meshes[pose];
      const bounce = moving ? Math.abs(Math.sin(st.phase * TAU)) * 0.05 : Math.sin(t * 1.8) * 0.01;
      m = M4.chain(M4.translate(st.x, st.y + bounce, st.z), M4.rotY(st.yaw), M4.rotX(0.06 * st.lean));
      glowLocal = G.glowLocal;
    } else {
      // the pig bobs on its cloud, banks into turns and noses down a little when it speeds up
      const bob = Math.sin(t * 1.4) * 0.16 + Math.sin(t * 0.5) * 0.08;
      m = M4.chain(M4.translate(st.x, st.y + bob, st.z), M4.rotY(st.yaw), M4.rotX(0.12 * st.lean + Math.sin(t * 1.4 + 0.6) * 0.03), M4.rotZ(st.roll * 0.9 + Math.sin(t * 0.9) * 0.03));
      actor.mesh = meshes[0];
    }
    actor.model = m;
    G.hero.p = [st.x, st.y, st.z];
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
    for (const ex of G.exits || []) if (Math.hypot(st.x - ex.x, st.z - ex.z) < ex.r + 1.6) near = ex;
    promptEl.textContent = near ? near.text : '';
    promptEl.classList.toggle('on', !!near);
    if (near && exitCool === 0 && Math.hypot(st.x - near.x, st.z - near.z) < near.r) go(near.to);
  }

  // ---- loop
  let last = performance.now(), t = 2, hintT = 0;
  const fixedT = params.has('still') ? parseFloat(params.get('t') || '4') : null;
  window.__game = { st, keys, step, pushOut, SCENES, go: (k) => { actor = load(k); }, R, get cur() { return cur; } }; // for tests
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    t += dt;
    if (pending) { fade = Math.min(1, fade + dt * 2.5); if (fade >= 1) { actor = load(pending); pending = null; } }
    else fade = Math.max(0, fade - dt * 1.6);
    step(dt, t);
    R.render(t);
    fadeEl.style.opacity = fade.toFixed(3);
    hintT += dt; if (hintT > 9 && (st.speed > 0.5)) hintEl.classList.add('dim');
    requestAnimationFrame(frame);
  }
  if (params.has('manual')) { // tests drive the clock themselves: __game.tick(dt)
    window.__game.tick = (dt) => { t += dt; fade = 0; fadeEl.style.opacity = 0; if (pending) { actor = load(pending); pending = null; } step(dt, t); R.render(t); };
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
