'use strict';
// The demo storyline. Level 1 阴间 (the lamp at the bridge), level 2 人间 (达怀澹 and the bridge he built).
// game.js runs the world; this file runs the story on top of it:
//   - scripts are async functions that await dialogue, cards, waits and conditions (all resolved from step())
//   - actors (NPCs, souls, planks, logs) are pushed into R.actors whenever a world loads
//   - free glyphs (splashes, markers) are added to the scene's sprites
//   - the HUD (top-left task, top-right backpack), dialogue, cards and captions are HTML in the game's ASCII style
// All in-game text is Chinese and plain text.

const Story = (() => {
  let A = null;   // the game (set by init)
  const S = {
    time: 0, chapter: 0, lock: {}, inv: { silver: 0, good: 0, rot: 0, clues: [] },
    jy: 0, jv: 0, fall: null, trail: [], camOverride: null, fadeSpeed: 1.6, covered: false,
    acts: [], near: null, sprites: [], world: null,
  };
  const params = new URLSearchParams(location.search);

  // ------------------------------------------------------------ script helpers
  const waiters = [];
  const until = (fn) => new Promise((res) => waiters.push({ fn, res }));
  const wait = (s) => { const t0 = S.time; return until(() => S.time - t0 >= s); };
  const locked = () => Object.values(S.lock).some(Boolean);

  // ------------------------------------------------------------ UI
  const $ = (id) => document.getElementById(id);
  let ui = null;
  function buildUI() {
    const root = document.createElement('div');
    root.id = 'story';
    root.innerHTML = `
      <div id="s-task" class="abox" hidden><div class="tag">任 务</div><div class="body"></div></div>
      <div id="s-bag" class="abox" hidden><div class="tag">行 囊</div><div class="body"></div></div>
      <div id="s-toast"></div>
      <div id="s-hint"></div>
      <div id="s-cap"></div>
      <div id="s-dlg" class="abox" hidden><div class="who"></div><div class="txt"></div><div class="more">v</div></div>
      <div id="s-card" hidden><div class="abox inner"><pre class="art"></pre><div class="ttl"></div><div class="body"></div><div class="more">空格 / 点击 继续</div></div></div>
      <div id="s-title" hidden><pre class="orn"></pre><div class="big"></div><div class="sub"></div><pre class="orn"></pre></div>
      <div id="s-fade"></div>
      <div id="s-touch"><button type="button" data-k="e">E<br><small>互动</small></button><button type="button" data-k=" ">跳<br><small>空格</small></button></div>
      <div id="s-mini" hidden></div>`;
    document.body.appendChild(root);
    ui = {
      task: $('s-task'), bag: $('s-bag'), toast: $('s-toast'), hint: $('s-hint'), cap: $('s-cap'), dlg: $('s-dlg'),
      card: $('s-card'), title: $('s-title'), fade: $('s-fade'), mini: $('s-mini'), touch: $('s-touch'),
    };
    ui.dlg.addEventListener('pointerdown', (e) => { e.preventDefault(); advance(); });
    ui.card.addEventListener('pointerdown', (e) => { e.preventDefault(); advance(); });
    ui.title.addEventListener('pointerdown', (e) => { e.preventDefault(); advance(); });
    ui.touch.querySelectorAll('button').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); press(b.dataset.k); }));
    ui.bag.addEventListener('pointerdown', (e) => {
      const c = e.target.closest('[data-clue]');
      if (c && !locked()) showClue(c.dataset.clue);
    });
  }
  // world colours: 阴间 bone and soul-cyan on ink; 人间 warm paper and amber
  function setWorldLook(w) {
    document.body.dataset.storyWorld = w;
    const col = w === 'yin' ? '#7f9496' : '#c8a46a';
    const svg = (ch, w2, h2) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w2}' height='${h2}'><text x='${w2 / 2}' y='${h2 * 0.72}' font-family='monospace' font-size='13' fill='${col}' text-anchor='middle'>${ch}</text></svg>`)}")`;
    const r = document.documentElement.style;
    r.setProperty('--fr-h', svg('-', 9, 16)); r.setProperty('--fr-v', svg('|', 12, 15)); r.setProperty('--fr-c', svg('+', 12, 16));
  }

  // --- dialogue: a speaker and a line, typed out; advance with space / E / enter / click
  let dlg = null;
  function say(who, text, o = {}) {
    return new Promise((res) => {
      ui.dlg.hidden = false; ui.dlg.classList.toggle('narr', !who); ui.dlg.classList.toggle('me', who === '达怀澹' || o.me);
      ui.dlg.querySelector('.who').textContent = who || '';
      dlg = { text, shown: 0, res, el: ui.dlg.querySelector('.txt'), done: false };
      dlg.el.textContent = '';
      ui.dlg.classList.remove('ready');
      S.lock.dlg = true;
    });
  }
  function stepDialogue(dt) {
    if (!dlg || dlg.done) return;
    dlg.shown = Math.min(dlg.text.length, dlg.shown + dt * 34);
    dlg.el.textContent = dlg.text.slice(0, Math.floor(dlg.shown));
    if (dlg.shown >= dlg.text.length) { dlg.done = true; ui.dlg.classList.add('ready'); }
  }
  async function talk(lines) { for (const [who, text] of lines) await say(who, text); closeDialogue(); }
  function closeDialogue() { ui.dlg.hidden = true; S.lock.dlg = false; dlg = null; }

  // --- a card: an item, a clue, a task list. Art is pure ASCII (so it lines up); text below it.
  let cardRes = null;
  function card({ art = '', title = '', body = '', cls = '' }) {
    return new Promise((res) => {
      closeDialogue();
      ui.card.hidden = false; ui.card.className = cls;
      ui.card.querySelector('.art').textContent = art;
      ui.card.querySelector('.art').hidden = !art;
      ui.card.querySelector('.ttl').textContent = title;
      ui.card.querySelector('.body').innerHTML = body;
      S.lock.card = true; cardRes = res; S.cardT = S.time;
    });
  }
  // --- a full-screen title: chapter cards and "seven days later"
  let titleRes = null;
  function titleCard(big, sub, hold = 0) {
    return new Promise((res) => {
      closeDialogue();
      ui.title.hidden = false; ui.title.querySelector('.big').textContent = big; ui.title.querySelector('.sub').textContent = sub || '';
      const orn = '- - -=<>=- - -   . - ~ - .   - - -=<>=- - -';
      ui.title.querySelectorAll('.orn').forEach((p) => { p.textContent = orn; });
      ui.title.classList.remove('out'); void ui.title.offsetWidth; ui.title.classList.add('in');
      S.lock.title = true; titleRes = res; S.titleT = S.time; S.titleHold = hold;
    });
  }
  function advance() {
    if (dlg) {
      if (!dlg.done) { dlg.shown = dlg.text.length; return; }
      const r = dlg.res; dlg = null; ui.dlg.classList.remove('ready'); r(); return;
    }
    if (cardRes && S.time - S.cardT > 0.35) { ui.card.hidden = true; S.lock.card = false; const r = cardRes; cardRes = null; r(); return; }
    if (titleRes && S.time - S.titleT > Math.max(0.8, S.titleHold)) {
      ui.title.classList.remove('in'); ui.title.classList.add('out');
      const r = titleRes; titleRes = null;
      setTimeout(() => { ui.title.hidden = true; }, 900);
      S.lock.title = false; r();
    }
  }
  // --- small things: a toast at the top, a caption at the bottom, the controls hint
  let toastT = 0, capT = 0;
  function toast(text, sec = 2.6) { ui.toast.textContent = text; ui.toast.classList.add('on'); toastT = sec; }
  function caption(text, sec = 3.5) { ui.cap.textContent = text; ui.cap.classList.add('on'); capT = sec; }
  function hint(text) { ui.hint.innerHTML = text || ''; ui.hint.classList.toggle('on', !!text); }
  function task(text) { ui.task.hidden = !text; ui.task.querySelector('.body').innerHTML = text || ''; }
  // the screen fades to black and back (separate from the world change fade)
  let fadeTo = 0, fadeNow = 0;
  const blackout = (on) => { fadeTo = on ? 1 : 0; return until(() => Math.abs(fadeNow - fadeTo) < 0.01); };

  // --- the backpack
  const CLUE = {
    badge: { name: '工牌', art: [
      '            .-.',
      '            | |',
      '     .------\' \'------.',
      '     |  .----------.  |',
      '     |  |   .--.   |  |',
      '     |  |  ( oo )  |  |',
      '     |  |   `--\'   |  |',
      '     |  \'----------\'  |',
      '     |   ==========   |',
      '     |   ====  ====   |',
      '     \'----------------\''].join('\n'),
      title: '工牌', body: '<p class="hl">姓名 · 达怀澹</p><p>一块泡过水的工牌，边角都磨圆了。<br>名字还认得出。</p>' },
    ledger: { name: '账本', art: [
      '   _____________  _____________',
      '  |  ---- 300   ||  ---- 600   |',
      '  |  ---- 120   ||  ---- 2OO   |',
      '  |  --  XXXX   ||  --  ~~~    |',
      '  |  ---- 30O   ||  ---- 4OO   |',
      '  |  ~~~~~~~~   ||   ~~~~~~~   |',
      '  |_____________||_____________|',
      '                \'\''].join('\n'),
      title: '账本', body: '<p>「购防腐木三百根，银六百两。」</p><p>旁边一行小字：<span class="hl">「实购腐木。差价，入达。」</span></p><p>一笔一笔，都是偷工减料省下的银子。</p>' },
    plan: { name: '图纸', art: [
      '  +------------------------------------+',
      '  |               _______              |',
      '  |         _.--""   |   ""--._        |',
      '  |    _.-"" |   |   |   |   | ""-._   |',
      '  |  =========X=======X=======X======  |',
      '  |   ~ ~ ~ | ~ ~ ~ ~|~ ~ ~ ~ | ~ ~ ~  |',
      '  |  ~ ~ ~ ~|~ ~ ~ ~ | ~ ~ ~ ~|~ ~ ~   |',
      '  +------------------------------------+'].join('\n'),
      title: '建桥图纸', body: '<p>「桥板：防腐木，厚三寸。」</p><p>这一行被人划掉了，改成：<span class="hl">「腐木，厚一寸。」</span></p><p>三处改动，都画着叉。</p>' },
  };
  function renderBag() {
    const v = S.inv, rows = [];
    if (S.world === 'ren' || v.silver) rows.push(`<div class="row"><span>银子</span><b class="${S.bagFlash === 'silver' ? 'flash' : ''}">${v.silver} 两</b></div>`);
    if (v.good) rows.push(`<div class="row"><span>防腐木</span><b>x ${v.good}</b></div>`);
    if (v.rot) rows.push(`<div class="row"><span>木头</span><b class="${S.bagFlash === 'rot' ? 'flash' : ''}">x ${v.rot}</b></div>`);
    if (v.clues.length) rows.push(`<div class="row clues"><span>线索</span><b>${v.clues.map((c) => `<a data-clue="${c}">${CLUE[c].name}</a>`).join(' ')}</b></div>`);
    ui.bag.hidden = !rows.length;
    ui.bag.querySelector('.body').innerHTML = rows.join('');
  }
  async function showClue(id) { const c = CLUE[id]; await card({ art: c.art, title: c.title, body: c.body, cls: 'clue' }); }

  // ------------------------------------------------------------ actors
  const meshCache = {};
  function mesh(name, fn) {
    if (!meshCache[name]) { const mb = new MeshBuilder(); fn(mb); meshCache[name] = A.R.uploadMesh(mb.build()); }
    return meshCache[name];
  }
  const actors = {};   // by name: { mesh, model, hero, hidden, world }
  function actor(name, world, m, model, hero = true) {
    const a = actors[name] || (actors[name] = { name });
    Object.assign(a, { world, mesh: m, model: model || M4.ident(), hero, hidden: false });
    if (A && S.key === world && !A.R.actors.includes(a)) A.R.actors.push(a);
    return a;
  }
  const place = (x, y, z, yaw = 0, s = 1) => M4.chain(M4.translate(x, y, z), M4.rotY(yaw), M4.scale(s, s, s));
  const yawTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);

  // ------------------------------------------------------------ the bridge in 阴间
  const SPOTS = [28, 19, 9].map((i0, k) => ({ i0, zc: (BRIDGE.zOf(i0) + BRIDGE.zOf(i0 + 1)) / 2, state: 'hidden', clue: ['badge', 'ledger', 'plan'][k] }));
  const SKIP = new Set(SPOTS.flatMap((s) => [s.i0, s.i0 + 1]));
  if (!params.has('free')) {   // ?free keeps the open walk through the worlds, with the stone bridge
    SCENES.yin.bridgeFn = (mb, y0) => woodBridge(mb, y0, { skip: SKIP, waterY: y0 - 0.25 });
    SCENES.yin.noWander = true;   // the wandering souls cross a bridge that holds; in the story it does not
  }
  const Y0 = SCENES.yin.geo.WATER_Y + 0.25, WATER_Y = SCENES.yin.geo.WATER_Y;
  function spotMesh(s, kind) { return mesh(`spot${s.i0}${kind}`, (mb) => { bridgePlank(mb, Y0, s.i0, kind); bridgePlank(mb, Y0, s.i0 + 1, kind, 3); }); }
  // fresh planks lying in the grass, waiting to be found
  const GOOD = [{ x: -2.7, z: 7.6 }, { x: 4.2, z: 7.4 }, { x: 2.4, z: -7.4 }].map((p, i) => ({ ...p, got: false, i }));
  const JUDGE_AT = { x: -2.2, z: -8.3 };
  const SOULS = ['楚柳', '洛淌', '采椌', '崴峤', '桦朷'];
  const SOUL_LINES = [
    '我记得……脚下一出溜，就什么都不知道了。',
    '桥板之间那么大的缝……我掉下去的时候，水好冷。',
    '那块木头，一踩就空了。',
    '桥面坑坑洼洼的，我崴了脚……',
    '那天下雨，桥上滑得站不住。',
  ];
  const QUEUE = [[-1.7, 8.0], [-2.6, 8.7], [-1.2, 9.2], [-2.3, 9.8], [-1.4, 10.4]];
  const souls = SOULS.map((name, i) => ({ name, i, x: QUEUE[i][0], z: QUEUE[i][1], y: 0, state: 'wait', yaw: Math.PI, fade: 1, met: false, t: 0 }));
  S.soulN = 0; S.soulFalls = 0; S.planksHint = false;

  // ------------------------------------------------------------ 人间
  const REN = {
    start: [0.9, -7.0], pile: [-1.7, -7.2], zheng: [2.9, -8.7], bi: [3.9, -8.2], shi: [-2.2, -8.3], site: [0, -6.4],
    yaoFrom: [6.5, -10.2],
    logs: [[-8.3, -6.9], [-10.6, -8.6], [-7.6, -11.0], [-12.0, -6.4], [-9.6, -12.2]],
  };
  const logs = REN.logs.map(([x, z], i) => ({ x, z, got: false, i }));
  const yao = { x: REN.yaoFrom[0], z: REN.yaoFrom[1], yaw: -2, walk: 0, moving: false, hidden: true };

  // ------------------------------------------------------------ the game calls these
  function startKey(hash) {
    if (hash === 'ren' || hash === 'renNight' || hash === 'end') return 'ren';
    return 'yin';
  }
  function init(api) {
    A = api;
    buildUI();
    if (params.has('fast')) S.fast = true;
    const h = location.hash.slice(1);
    addEventListener('keydown', (e) => {
      if (e.target.closest && e.target.closest('input, button')) return;
      const k = e.key.toLowerCase();
      if (k === ' ' || k === 'e' || k === 'enter') e.preventDefault();
      if (mini && mini.key) { mini.key(k, e); return; }
      press(k);
    });
    if (S.pendingLoad) onLoad(...S.pendingLoad);
    if (h === 'ren') chapter2(); else if (h === 'renNight') ending(); else if (h === 'end') theEnd(); else chapter1();
  }
  function press(k) {
    if (mini && mini.key) { mini.key(k); return; }
    if (dlg || cardRes || titleRes) { if (k === ' ' || k === 'e' || k === 'enter') advance(); return; }
    if (locked()) return;
    if (k === ' ' && S.world === 'yin' && !S.fall) {
      if (S.jy === 0) { S.jv = 4.3; S.jy = 0.0001; S.air = 1; }
      // the 判官's gift: a second jump in the air rides a gust of 阴风 and glides down slowly
      else if (S.canFly && S.air === 1) { S.air = 2; S.jv = 5.2; S.glide = true; toast('阴风起', 1); }
    }
    if (k === 'e' && S.near) S.near.fn();
  }
  function onLoad(key, sc, G) {
    if (!A) { S.pendingLoad = [key, sc, G]; return; }
    S.world = key === 'yin' ? 'yin' : 'ren';
    S.key = key;
    setWorldLook(S.world);
    for (const a of Object.values(actors)) if (a.world === key && !A.R.actors.includes(a)) A.R.actors.push(a);
    if (!sc.__story) {
      sc.__story = true;
      const base = sc.sprites;
      sc.sprites = (t) => { const out = base ? base(t) : []; for (const s of S.sprites) out.push(s); return out; };
    }
    setupActors(key);
    renderBag();
  }
  function setupActors(key) {
    if (key === 'yin') {
      SPOTS.forEach((s) => actor('spot' + s.i0, 'yin', spotMesh(s, s.state === 'hidden' ? 'sound' : s.state === 'broken' ? 'broken' : 'fresh'), null, false));
      const H = SCENES.yin.geo.H;
      actor('judge', 'yin', mesh('judge', (mb) => judge(mb)), place(JUDGE_AT.x, H(JUDGE_AT.x, JUDGE_AT.z), JUDGE_AT.z, yawTo(JUDGE_AT.x, JUDGE_AT.z, 0, -5.5), 1.15));
      GOOD.forEach((g) => { const a = actor('good' + g.i, 'yin', mesh('loose', (mb) => loosePlanks(mb)), place(g.x, H(g.x, g.z), g.z, g.i * 1.3), false); a.hidden = g.got; });
      souls.forEach((s) => { const a = actor('soul' + s.i, 'yin', mesh('soul', (mb) => soulMesh(mb))); a.hidden = s.state === 'gone' || !S.soulsOut; });
    } else {
      const g = SCENES[key].game, H = (x, z) => g.ground(x, z);
      const folk = (who, at, look, s = 1) => actor(who + key, key, mesh('folk' + who, (mb) => townsfolk(mb, who)), place(at[0], H(at[0], at[1]), at[1], look), true);
      if (key !== 'renNight') {
        folk('zheng', REN.zheng, yawTo(...REN.zheng, ...REN.start));
        folk('bi', REN.bi, yawTo(...REN.bi, ...REN.start));
        folk('shi', REN.shi, yawTo(...REN.shi, 0, -5));
      }
      if (key === 'ren') {
        const p = actor('pile', 'ren', mesh('pile', (mb) => timberPile(mb)), place(REN.pile[0], H(...REN.pile), REN.pile[1], 0.4), false);
        p.hidden = !!S.pileGone;
        logs.forEach((l) => { const a = actor('log' + l.i, 'ren', mesh('log' + l.i, (mb) => rottenLog(mb, 90 + l.i)), place(l.x, H(l.x, l.z), l.z, l.i * 1.9), false); a.hidden = l.got || !S.logsOut; });
        const ya = actor('yao', 'ren', yaoMesh(0, false), null, true); ya.hidden = yao.hidden;
      }
    }
  }
  const YAO_N = 12;
  function yaoMesh(f, moving) {
    if (!moving) return mesh('yaoIdle', (mb) => townsfolk(mb, 'yao'));
    return mesh('yaoWalk' + f, (mb) => townsfolk(mb, 'yao', { walk: (f / YAO_N) * TAU, arm: -Math.sin((f / YAO_N) * TAU) * 0.6 }));
  }

  // per frame, before the game moves the player
  function step(dt, t) {
    S.time += dt;
    for (let i = waiters.length - 1; i >= 0; i--) if (waiters[i].fn()) { const w = waiters.splice(i, 1)[0]; w.res(); }
    stepDialogue(dt);
    if (toastT > 0 && (toastT -= dt) <= 0) ui.toast.classList.remove('on');
    if (capT > 0 && (capT -= dt) <= 0) ui.cap.classList.remove('on');
    if (S.titleHold && titleRes && S.time - S.titleT > S.titleHold && S.titleAuto) advance();
    fadeNow += Math.sign(fadeTo - fadeNow) * Math.min(Math.abs(fadeTo - fadeNow), dt * 1.8);
    ui.fade.style.opacity = fadeNow.toFixed(3);
    if (mini && mini.step) mini.step(dt);
    // the lamp's hop (space): a little arc over the gaps
    if (!S.fall && S.jy > 0) {
      S.jy += S.jv * dt;
      // gliding: gravity is gentle once it starts to come down, so the lamp floats a long way
      S.jv -= (S.glide && S.jv < 0 ? 3.2 : 11) * dt;
      if (S.glide) S.jv = Math.max(S.jv, -1.4);
      if (S.jy <= 0) { S.jy = 0; S.jv = 0; S.air = 0; S.glide = false; }
    }
    // wind marks streaming off the gliding lamp
    if (S.glide && S.world === 'yin' && A) for (let k = 0; k < 2; k++) bits.push({ x: A.st.x + (Math.random() - 0.5) * 0.8, y: A.st.y + S.jy + 0.2, z: A.st.z + (Math.random() - 0.5) * 0.5, vx: (Math.random() - 0.5) * 0.6, vy: -0.6, vz: 0.4, t: 1.9, ch: Math.random() < 0.5 ? '~' : '-', col: [0.55, 0.85, 0.9], size: 0.55, water: true });
    if (S.fall) stepFall(dt);
    A.st.jy = S.jy;
  }
  // per frame, after the player has moved
  function post(dt, t) {
    const st = A.st;
    S.sprites = [];
    if (S.world === 'yin') postYin(dt, t, st); else postRen(dt, t, st);
    // what can be done here (E)
    let best = null, bd = 1e9;
    for (const a of S.acts) {
      if (a.cond && !a.cond()) continue;
      const d = Math.hypot(st.x - a.x, st.z - a.z);
      if (d < (a.r || 1.4) && d < bd) { best = a; bd = d; }
    }
    S.near = locked() ? null : best;
    const pr = document.getElementById('prompt');
    const txt = S.near ? `E · ${S.near.text}` : '';
    if (pr.textContent !== txt) pr.textContent = txt;
    pr.classList.toggle('on', !!S.near);
    if (S.camOverride) A.sc.camera.target = S.camOverride.slice();
  }
  const covered = () => !!(mini && mini.cover);
  // walk the player toward S.auto = [x, z] (tests, and the story's own little walks)
  function autoInput(yaw) {
    if (!S.auto || (locked() && !S.lock.cut)) return null;
    const dx = S.auto[0] - A.st.x, dz = S.auto[1] - A.st.z, d = Math.hypot(dx, dz);
    if (d < 0.15) { S.auto = null; return [0, 0]; }
    const k = Math.min(1, d / 0.6), nx = dx / d * k, nz = dz / d * k;
    return [nx * Math.cos(yaw) - nz * Math.sin(yaw), -nx * Math.sin(yaw) - nz * Math.cos(yaw)];
  }
  const fadeSpeed = () => S.fadeSpeed;

  // ------------------------------------------------------------ 阴间: the falls
  function postYin(dt, t, st) {
    const onBridge = Math.abs(st.x) < 0.95 && Math.abs(st.z) < 5.6;
    if (onBridge && !S.fall && !locked()) {
      for (const s of SPOTS) {
        if (Math.abs(st.z - s.zc) > 0.32) continue;
        if (s.state === 'hidden') { fall(s); break; }               // a hidden weak spot gives way under anything
        if (s.state === 'broken' && S.jy < 0.12) { fall(s); break; } // a known hole is jumped, or fallen through
      }
    }
    // marks over the holes so they can be seen and jumped: splinters and a dark gap
    for (const s of SPOTS) if (s.state === 'broken') {
      const y = Y0 + BRIDGE.deck(s.zc);
      for (let k = -3; k <= 3; k++) S.sprites.push({ p: [k * 0.2, y + 0.02, s.zc + (k % 2) * 0.05], c: [0.5, 0.42, 0.36], ch: k % 2 ? '/' : '\\', size: 0.55, halo: 0.1 });
    }
    // the souls
    stepSouls(dt, t, st);
    // the judge waits with a mark over his head until he has spoken
    const H = SCENES.yin.geo.H;
    if (!S.metJudge || S.judgeCalls) S.sprites.push({ p: [JUDGE_AT.x, H(JUDGE_AT.x, JUDGE_AT.z) + 2.75 + Math.sin(t * 3) * 0.06, JUDGE_AT.z], c: [1.0, 0.3, 0.2], ch: '!', size: 1.1, halo: 0.8 });
    // carrying 防腐木: red arrows over every hole that still needs mending
    if (S.planksHint && S.inv.good > 0) for (const sp of SPOTS) if (sp.state === 'broken') {
      const y = Y0 + BRIDGE.deck(sp.zc);
      S.sprites.push({ p: [0, y + 1.1 + Math.sin(t * 3) * 0.08, sp.zc], c: [1.0, 0.25, 0.15], ch: 'v', size: 1.2, halo: 0.9 });
      S.sprites.push({ p: [0, y + 1.5 + Math.sin(t * 3) * 0.08, sp.zc], c: [1.0, 0.25, 0.15], ch: '|', size: 0.9, halo: 0.6 });
    }
    // fresh planks glint once the player knows what they are for
    if (S.planksHint) GOOD.forEach((g, i) => { if (!g.got) S.sprites.push({ p: [g.x, H(g.x, g.z) + 0.6 + Math.sin(t * 2 + i) * 0.05, g.z], c: [1.0, 0.45, 0.25], ch: 'v', size: 0.7, halo: 0.6 }); });
    S.sprites.push(...splashes(t));
  }
  function fall(s) {
    const first = s.state === 'hidden';
    S.fall = { t: 0, s, first, y0: A.st.y, depth: A.st.y - (WATER_Y - 1.1), splashT: -1, busy: false, x: A.st.x, z: A.st.z };
    S.lock.fall = true;
    if (first) { s.state = 'broken'; actors['spot' + s.i0].mesh = spotMesh(s, 'broken'); }
    toast(first ? '咔——嚓！' : '扑通——', 1.6);
    // the planks burst: shards and splinters fly up and tumble into the river
    const y = Y0 + BRIDGE.deck(s.zc);
    for (let k = 0; k < 26; k++) bits.push({ x: (hash2(k, s.i0) - 0.5) * 1.7, y: y + 0.05, z: s.zc + (hash2(k, 7) - 0.5) * 0.5,
      vx: (hash2(k, 11) - 0.5) * 2.2, vy: 1.2 + hash2(k, 3) * 2.6, vz: (hash2(k, 13) - 0.5) * 1.2, t: 0,
      ch: ['=', '/', '\\', '-', '.', "'"][k % 6], col: k % 6 > 3 ? [0.6, 0.55, 0.48] : [0.75, 0.6, 0.45], size: k % 6 < 2 ? 0.8 : 0.6 });
  }
  const bits = [], splash = [];
  function splashes(t) {
    const out = [];
    for (const b of bits) out.push({ p: [b.x, b.y, b.z], c: b.col || [0.55, 0.45, 0.38], ch: b.ch, size: b.size || 0.55, rot: b.t * 5, halo: b.water ? 0.5 : 0.15 });
    for (const s of splash) {
      if (s.t < 0) continue;
      const u = s.t / 1.6, f = 1 - u;
      // two rings spreading over the water, and a white crown where it went in
      for (const [rk, n] of [[1, 18], [0.55, 12]]) for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU + rk, r = (0.25 + u * 1.9) * rk;
        out.push({ p: [s.x + Math.cos(a) * r, WATER_Y + 0.05, s.z + Math.sin(a) * r * 0.75], c: V.mul(s.col || [0.7, 0.9, 0.95], f * (rk === 1 ? 1 : 0.7)), ch: k % 3 ? '~' : 'o', size: 0.6, halo: 0.5 });
      }
      if (u < 0.35) for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU;
        out.push({ p: [s.x + Math.cos(a) * 0.3, WATER_Y + 0.15 + Math.sin(u / 0.35 * Math.PI) * 0.5, s.z + Math.sin(a) * 0.25], c: V.mul([0.9, 1, 1], 1 - u / 0.35), ch: k % 2 ? '*' : "'", size: 0.6, halo: 0.6 });
      }
    }
    return out;
  }
  // a column of spray thrown up where something hits the water
  function spray(x, z, col) {
    splash.push({ x, z, t: 0, col });
    for (let k = 0; k < 30; k++) {
      const a = hash2(k, 31) * TAU, sp = 0.4 + hash2(k, 37) * 1.4;
      bits.push({ x, y: WATER_Y + 0.1, z, vx: Math.cos(a) * sp, vy: 2.5 + hash2(k, 41) * 3.5, vz: Math.sin(a) * sp * 0.7, t: 0, water: true,
        ch: ['|', "'", '.', ':', '!'][k % 5], col: col || [0.8, 0.95, 1.0], size: 0.72 });
    }
  }
  function stepBits(dt) {
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i]; b.t += dt; b.vy -= 9 * dt; b.y += b.vy * dt; b.x += (b.vx || 0) * dt; b.z += (b.vz || 0) * dt;
      if (b.y < WATER_Y || b.t > 3) bits.splice(i, 1);
    }
    for (let i = splash.length - 1; i >= 0; i--) { splash[i].t += dt; if (splash[i].t > 1.6) splash.splice(i, 1); }
  }
  async function stepFall(dt) {
    const f = S.fall;
    if (f.busy) return;   // the world is dark: the lamp is being put back on the bank
    f.t += dt;
    // 1. the plank gives: the lamp hangs and shudders for a moment
    const HANG = 0.45;
    if (f.t < HANG) {
      S.jy = -0.08 * (f.t / HANG);
      A.st.tumble = Math.sin(f.t * 60) * 0.12 * (f.t / HANG);
    } else {
      // 2. it drops through the hole, tumbling, its light going down with it; 3. it sinks
      const u = f.t - HANG, drop = 4.5 * u * u;
      const toWater = f.y0 - WATER_Y;
      if (f.splashT < 0 && drop >= toWater) { f.splashT = f.t; spray(f.x, f.z); }
      S.jy = f.splashT < 0 ? -drop : -(toWater + Math.min(1.1, (f.t - f.splashT) * 0.9));
      A.st.tumble = Math.min(2.4, u * 3.2);
    }
    if (f.splashT > 0 && f.t - f.splashT > 1.3) {
      f.busy = true;
      await blackout(true);
      S.jy = 0; S.jv = 0; A.st.tumble = 0;
      A.place(0.2, 6.5, Math.PI);
      if (f.first) {
        S.inv.clues.push(f.s.clue); renderBag();
        await showClue(f.s.clue);
        S.clueN = S.inv.clues.length;
        if (S.clueN === 1) hint('<b>空格</b> 跳过桥上的破洞');
      }
      S.fall = null; S.lock.fall = false;
      await blackout(false);
      if (f.first && S.clueN === 1) await talkFree([[null, '桥板断了的地方，现在看得见了。跳过去。']]);
    }
  }
  // dialogue that does not hold the world still for long
  async function talkFree(lines) { await talk(lines); }

  // ------------------------------------------------------------ 阴间: the souls
  function stepSouls(dt, t, st) {
    const g = A.G;
    stepBits(dt);
    // the lamp's trail, for the soul to follow
    const tr = S.trail, last = tr[tr.length - 1];
    if (!last || Math.hypot(st.x - last[0], st.z - last[1]) > 0.12) { tr.push([st.x, st.z]); if (tr.length > 300) tr.shift(); }
    for (const s of souls) {
      const a = actors['soul' + s.i];
      if (!a) continue;
      a.hidden = s.state === 'gone' || !S.soulsOut;
      if (a.hidden) continue;
      s.t += dt;
      if (s.state === 'follow') {
        // walk along the lamp's trail, staying about 1.3 behind it
        let acc = 0, k = tr.length - 1, tx = st.x, tz = st.z;
        for (; k > 0 && acc < 1.3; k--) { acc += Math.hypot(tr[k][0] - tr[k - 1][0], tr[k][1] - tr[k - 1][1]); tx = tr[k - 1][0]; tz = tr[k - 1][1]; }
        const dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz);
        if (d > 0.05 && Math.hypot(st.x - s.x, st.z - s.z) > 1.1) { const m = Math.min(d, 3.4 * dt); s.x += dx / d * m; s.z += dz / d * m; s.yaw = Math.atan2(dx, dz); }
        // the soul cannot jump: an unmended plank takes it
        if (Math.abs(s.x) < 0.95) for (const sp of SPOTS) if (sp.state !== 'fixed' && Math.abs(s.z - sp.zc) < 0.28) { soulFalls(s); break; }
        if (s.z < -6.3) soulArrives(s);
      } else if (s.state === 'walk') {
        const dx = s.tx - s.x, dz = s.tz - s.z, d = Math.hypot(dx, dz);
        if (d > 0.05) { const m = Math.min(d, 1.8 * dt); s.x += dx / d * m; s.z += dz / d * m; s.yaw = Math.atan2(dx, dz); }
        if (s.fadeOut) { s.fade = Math.max(0, s.fade - dt * 0.5); if (s.fade <= 0) s.state = 'gone'; }
      }
      let y = g.ground(s.x, s.z) - 0.8 + 0.12 + Math.sin(t * 1.4 + s.i) * 0.05;
      if (s.state === 'falling') { s.ft += dt; y -= 6 * s.ft * s.ft; s.fade = Math.max(0, 1 - s.ft * 0.9); }
      const sc = s.fade < 1 ? Math.max(0.01, s.fade) : 1;
      a.model = M4.chain(M4.translate(s.x, y, s.z), M4.rotY(s.yaw), M4.scale(sc, sc, sc));
      // waiting souls: a faint mark, the next one brighter
      if (s.state === 'wait' && S.soulsOut && s.i === S.soulN) S.sprites.push({ p: [s.x, y + 1.75 + Math.sin(t * 3) * 0.05, s.z], c: [0.7, 0.95, 1.0], ch: '?', size: 0.9, halo: 0.7 });
    }
  }
  async function soulFalls(s) {
    s.state = 'falling'; s.ft = 0;
    const sx = s.x, sz = s.z; wait(0.45).then(() => spray(sx, sz, [0.7, 0.85, 0.9]));
    S.soulFalls++;
    caption(`${s.name}：啊——！`, 2);
    await wait(1.5);
    s.x = 0.5; s.z = 6.6; s.state = 'wait'; s.fade = 1; s.yaw = Math.PI;
    S.trail.length = 0;
    if (S.soulFalls === 1) await talk([[s.name, '……我掉下去了。那座桥，我过不去。'], [null, '亡魂不会跳。']]);
    if (S.soulFalls >= 2 && !S.planksHint) {
      S.planksHint = true;
      await talk([[null, '桥边散落着几块好木材——上了桐油的防腐木。'], [null, '把它们捡起来，换掉桥上烂掉的木板，亡魂就能走过去了。']]);
      hint('找到发光的防腐木，按 <b>E</b> 拾起');
      updateYinTask();
    }
  }
  async function soulArrives(s) {
    s.state = 'walk'; s.tx = JUDGE_AT.x + 0.9; s.tz = JUDGE_AT.z + 1.1;
    await until(() => Math.hypot(s.x - s.tx, s.z - s.tz) < 0.1);
    await talk([[s.name, SOUL_LINES[s.i]], ['判官', `${s.name}。……过。`]]);
    s.tx = 0; s.tz = -12.6; s.fadeOut = true;
    S.soulN++;
    updateYinTask();
    if (S.soulN === 5) { await wait(1.5); yinFinale(); }
  }
  function updateYinTask() {
    if (S.soulN >= 5) return task('');
    const fixed = SPOTS.filter((s) => s.state === 'fixed').length;
    let t = `接亡魂过桥 <b>(${S.soulN}/5)</b>`;
    if (S.planksHint && fixed < 3) t += `<br>换掉腐烂的桥板 <b>(${fixed}/3)</b>`;
    task(t);
  }

  // ------------------------------------------------------------ chapter 1: 阴间
  async function chapter1() {
    S.chapter = 1;
    hint('');
    if (!S.fast) {
      await titleCard('第一关 · 阴间', '忘川 · 奈何桥', 1.2);
      await talk([[null, '忘川之上，一盏引魂灯醒了过来。'], [null, '它不记得自己是谁，也不记得自己是怎么死的。'], [null, '只记得——要过桥。']]);
    }
    hint('<b>WASD</b> / <b>方向键</b> 移动 · <b>Shift</b> 快走');
    task('过桥');
    // the three falls give the three clues; then the far bank and the judge
    await until(() => S.inv.clues.length === 3 && !S.fall && A.st.z < -6.4 && Math.hypot(A.st.x - JUDGE_AT.x, A.st.z - JUDGE_AT.z) < 3.4 && !locked());
    S.metJudge = true;
    hint('');
    await talk([
      ['判官', '又一盏灯。掉了三回水，总算爬上岸来了。'],
      ['判官', '你攥着的东西，本官都看见了。工牌、账本、图纸——收好，往后用得着。'],
      ['判官', '这座桥，近来不太平。有五个亡魂过不来，困在对岸。'],
      ['判官', '你是引魂灯。回去，把他们一个一个接过来。'],
      ['判官', '本官赐你一阵阴风。跳起来以后，在空中再跳一次——便能乘风飞上一程。'],
    ]);
    S.canFly = true;
    await titleCard('获得 · 阴风', '空中再按 空格 · 二段跳，乘风滑翔', 0.6);
    S.soulsOut = true;
    souls.forEach((s) => { if (actors['soul' + s.i]) actors['soul' + s.i].hidden = false; });
    updateYinTask();
    hint('回到对岸 · 走近亡魂，它会跟着你 · 空中再按 <b>空格</b> 乘风飞');
    // each soul: meet it on the near bank, it follows
    for (const s of souls) {
      S.acts = S.acts.filter((a) => !a.soul);
    }
    S.acts.push({ soul: true, get x() { return souls[S.soulN] ? souls[S.soulN].x : 99; }, get z() { return souls[S.soulN] ? souls[S.soulN].z : 99; }, r: 1.7, text: '接引亡魂',
      cond: () => souls[S.soulN] && souls[S.soulN].state === 'wait', fn: () => meetSoul(souls[S.soulN]) });
    // fresh planks: pick up, then mend
    GOOD.forEach((g) => S.acts.push({ x: g.x, z: g.z, r: 1.3, text: '拾起防腐木', cond: () => S.planksHint && !g.got, fn: () => {
      g.got = true; actors['good' + g.i].hidden = true; S.inv.good++; renderBag(); toast('拾得 · 防腐木');
      hint('带着防腐木走上桥，站在红色箭头标出的破洞边，按 <b>E</b> 换上');
      if (!S.repairTold) { S.repairTold = true; talk([[null, '拿到一块防腐木。'], [null, '走上桥，到破洞边上（红色箭头标着的地方），按 E，把烂木板换下来。']]); }
    } }));
    SPOTS.forEach((sp) => {
      for (const side of [1, -1]) S.acts.push({ x: 0, z: sp.zc + side * 0.8, r: 0.65, text: '换上防腐木', cond: () => sp.state === 'broken' && S.inv.good > 0 && S.planksHint, fn: () => {
        sp.state = 'fixed'; actors['spot' + sp.i0].mesh = spotMesh(sp, 'fresh'); S.inv.good--; renderBag();
        const n = SPOTS.filter((x) => x.state === 'fixed').length;
        toast(n === 3 ? '桥修好了' : '换上了防腐木');
        if (n < 3) hint(S.inv.good > 0 ? '还有破洞 · 带着防腐木去红色箭头处，按 <b>E</b>' : `还差 ${3 - n} 块 · 去找发光的防腐木（按 <b>E</b> 拾起）`);
        updateYinTask();
        if (n === 3) { hint('回到对岸，接亡魂过桥'); talk([[null, '三处烂木板都换掉了。这回，亡魂走得过去了。']]); }
      } });
    });
  }
  async function meetSoul(s) {
    if (!s.met) {
      s.met = true;
      const first = s.i === 0;
      await talk(first ? [[s.name, '……灯？你是来接我的吗？'], [s.name, '我一踩上那座桥，脚底下就出溜一下……'], [null, '亡魂会跟着灯走。']] : [[s.name, '你来了。我跟着你。']]);
    }
    S.trail.length = 0; S.trail.push([s.x, s.z]);
    s.state = 'follow';
    if (S.soulN === 0) hint('');
  }
  async function yinFinale() {
    await talk([
      ['判官', '五个，都齐了。'],
      ['判官', '楚柳、洛淌、采椌、崴峤、桦朷——都死在同一座桥上。你说巧不巧？'],
      ['判官', '引魂灯，你在这桥边守了这么久，可还记得自己是谁？'],
      ['判官', '回阳间走一趟吧。'],
    ]);
    task(''); hint('');
    await titleCard('第一关 · 完', '五个亡魂，都已过桥', 1.0);
    S.fadeSpeed = 0.8;
    A.go('ren', () => chapter2());
  }

  // ------------------------------------------------------------ chapter 2: 人间
  function postRen(dt, t, st) {
    const g = A.G;
    // the buyer walks
    const ya = actors.yao;
    if (ya && S.key === 'ren') {
      ya.hidden = yao.hidden;
      if (yao.target) {
        const dx = yao.target[0] - yao.x, dz = yao.target[1] - yao.z, d = Math.hypot(dx, dz);
        yao.moving = d > 0.05;
        if (yao.moving) { const m = Math.min(d, 2.0 * dt); yao.x += dx / d * m; yao.z += dz / d * m; yao.yaw = Math.atan2(dx, dz); yao.walk += m / 1.6; }
      } else yao.moving = false;
      const f = Math.floor(((yao.walk % 1) + 1) % 1 * YAO_N) % YAO_N;
      ya.mesh = yaoMesh(f, yao.moving);
      ya.model = place(yao.x, g.ground(yao.x, yao.z), yao.z, yao.yaw);
      if (yao.carry) { const p = actors.pile; p.hidden = false; p.model = M4.chain(place(yao.x, g.ground(yao.x, yao.z), yao.z, yao.yaw), M4.translate(0, 1.85, 0), M4.rotY(Math.PI / 2), M4.scale(0.5, 0.5, 0.5)); }
    }
    // marks over whoever has something to say
    for (const [who, at, on] of [['shi', REN.shi, S.shiWaits], ['zheng', REN.zheng, S.zhengWaits]]) {
      if (on && S.key !== 'renNight') S.sprites.push({ p: [at[0], g.ground(...at) + 2.7 + Math.sin(t * 3) * 0.06, at[1]], c: [1.0, 0.75, 0.3], ch: '!', size: 1.1, halo: 0.6 });
    }
    // arrows over the logs ride above the pine tops and are never hidden by them
    if (S.logsOut) logs.forEach((l, i) => {
      if (l.got) return;
      const y = g.ground(l.x, l.z) + 4.2 + Math.sin(t * 2 + i) * 0.08;
      S.sprites.push({ p: [l.x, y, l.z], c: [1.0, 0.8, 0.35], ch: 'v', size: 1.3, halo: 0.7, top: true });
      S.sprites.push({ p: [l.x, y + 0.55, l.z], c: [1.0, 0.8, 0.35], ch: '|', size: 1.0, halo: 0.5, top: true });
    });
    if (S.siteWaits) S.sprites.push({ p: [REN.site[0], g.ground(...REN.site) + 1.6 + Math.sin(t * 3) * 0.06, REN.site[1]], c: [1.0, 0.75, 0.3], ch: 'v', size: 1.0, halo: 0.6 });
    // the rotten logs are picked up by walking over them
    if (S.logsOut && !locked()) for (const l of logs) {
      if (l.got || Math.hypot(st.x - l.x, st.z - l.z) > 1.0) continue;
      l.got = true; actors['log' + l.i].hidden = true; S.inv.rot++; S.bagFlash = 'rot'; renderBag();
      task(`木头收集数量 <b>(${S.inv.rot}/5)</b>`);
      toast(`木头 +1`);
    }
    if (S.key === 'renNight') stepVictims(dt, t);
    S.sprites.push(...splashes(t)); stepBits(dt);
  }

  async function chapter2() {
    S.chapter = 2; S.fadeSpeed = 1.6;
    task(''); hint('');
    if (S.world !== 'ren') { await new Promise((r) => A.go('ren', r)); }
    A.place(REN.start[0], REN.start[1], 0.1);
    if (!S.inv.clues.length) S.inv.clues = ['badge', 'ledger', 'plan'];
    S.inv.good = 0; renderBag();
    if (!S.fast) {
      await titleCard('第二关 · 人间', '河边 · 桥还没有修', 1.2);
      await talk([[null, '河水声。太阳晒在脸上。这一回，你有了手和脚。'], [null, '河上还没有桥。岸边堆着一垛上好的防腐木。'], [null, '腰间系着一块木牌，被手磨得发亮。']]);
      await showClue('badge');
      await talk([['达怀澹', '达怀澹……修桥总管……'], ['达怀澹', '原来这座桥，是我修的。']]);
      await talk([
        ['征芝嫣', '达怀澹！莫负我睁只眼与毕炙炎对你的信任！此桥关系两镇百姓，务必尽心修建。'],
        ['毕炙炎', '（捋着胡子，点了点头。）'],
      ]);
    }
    hint('<b>WASD</b> / <b>方向键</b> 走动 · <b>Shift</b> 快走');
    task('四处走走');
    S.shiWaits = true;
    await until(() => Math.hypot(A.st.x - REN.shi[0], A.st.z - REN.shi[1]) < 2.4 && !locked());
    S.shiWaits = false; hint('');
    await talk([['史淮', '啪！——这位爷，留步。'], ['史淮', '你这木头可以卖个好价格，那边就有收木头的。']]);
    await card({ title: '任务一', cls: 'rule', body: '<p>通过谈判，给旁边的木头卖个好价钱。</p>' });
    task('');
    await task1();
    await task2();
    await task3();
    await ending();
  }

  async function task1() {
    // 姚沐透 comes for the timber
    yao.hidden = false; yao.x = REN.yaoFrom[0]; yao.z = REN.yaoFrom[1];
    S.lock.cut = true;
    yao.target = [REN.pile[0] + 1.2, REN.pile[1] - 0.9];
    await until(() => !yao.moving && Math.hypot(yao.x - yao.target[0], yao.z - yao.target[1]) < 0.06);
    yao.target = null; yao.yaw = yawTo(yao.x, yao.z, A.st.x, A.st.z);
    S.lock.cut = false;
    await talk([['姚沐透', '（盯着那垛防腐木，眼睛发光）'], ['姚沐透', '您这木头好啊，卖吗？'], ['达怀澹', '卖卖！']]);
    await card({ title: '【 防止砍价！】', cls: 'rule', body: '<p>姚沐透抡起斧子，要<b>砍</b>价了。</p><p>疯狂点击<b>「抬」</b>，把价钱<b>抬</b>上去！</p><p class="sm">斧子举起来的时候抬一下，能把这一斧挡回去。</p>' });
    let price = 0;
    for (;;) {
      price = await runMini(StoryGames.haggle({ start: 120, target: 500, time: 30 }));
      if (price) break;
      await talk([['姚沐透', '嘿嘿，就这个价，爱卖不卖。'], ['达怀澹', '慢着！再来！']]);
    }
    await titleCard('【 任务成功！】', `成交 · 银子 ${price} 两`, 0.6);
    // the silver counts up into the backpack
    S.bagFlash = 'silver';
    const t0 = S.time;
    await until(() => { S.inv.silver = Math.round(price * Math.min(1, (S.time - t0) / 1.2)); renderBag(); return S.time - t0 >= 1.2; });
    S.bagFlash = null; renderBag();
    await talk([['姚沐透', '痛快！这垛木头归我了。'], ['达怀澹', '好说，好说。']]);
    yao.carry = true; S.pileGone = true;
    yao.target = REN.yaoFrom.slice();
    await wait(2.5);
  }
  async function task2() {
    task('回去找史淮');
    S.shiWaits = true;
    await until(() => Math.hypot(A.st.x - REN.shi[0], A.st.z - REN.shi[1]) < 2.4 && !locked());
    S.shiWaits = false; task('');
    await talk([['史淮', '恭喜这位爷！'], ['史淮', '桥还得修不是？桥头左边的松林里横着几根木头，没人要，捡来便是，一文钱不花。']]);
    await card({ title: '任务二', cls: 'rule', body: '<p>去森林里寻找木头。</p><p class="sm">桥头左边的松林里，木头上方有箭头标着。</p>' });
    S.logsOut = true;
    logs.forEach((l) => { if (actors['log' + l.i]) actors['log' + l.i].hidden = false; });
    task(`木头收集数量 <b>(${S.inv.rot}/5)</b>`);
    hint('走到木头上就能捡起');
    await until(() => S.inv.rot >= 5 && !locked());
    yao.hidden = true; yao.carry = false;
    hint(''); task('');
    await titleCard('【 任务成功！】', '行囊里：木头 x 5', 0.6);
    S.bagFlash = null; renderBag();
    await talk([['史淮', '木头齐了。图纸您带着呢，照着搭便是。']]);
    await card({ title: '任务三', cls: 'rule', body: '<p>照着图纸，把桥搭起来。</p>' });
  }
  async function task3() {
    task('根据图纸搭建桥<br><span class="sm">去桥头</span>');
    S.siteWaits = true;
    await new Promise((res) => {
      S.acts.push({ id: 'site', x: REN.site[0], z: REN.site[1], r: 1.6, text: '按图纸搭桥', cond: () => S.siteWaits, fn: res });
    });
    S.siteWaits = false; task('');
    await card({ title: '【 七巧板 】', cls: 'rule', body: '<p>照着图纸，把七块木料拼成一座桥。</p><p class="sm">拖动木料 · 滚轮 / 右键 / R 旋转 · F 翻面</p>' });
    await runMini(StoryGames.tangram());
    S.inv.rot = 0; renderBag();
    await titleCard('【 任务成功！】', '桥 · 搭好了', 0.6);
    S.fadeSpeed = 1.0;
    await new Promise((r) => A.go('renBridge', r));
    A.place(0.9, -7.2, 0.15);
    await wait(1.2);
    await talk([['征芝嫣', '达怀澹！这桥修得真不错！不愧是咱们镇上的第一聪明人！果然没辜负我和毕炙炎对你的期望！'], ['毕炙炎', '（捋着胡子，笑了。）']]);
    await wait(0.6);
  }

  // ------------------------------------------------------------ seven days later
  const VICTIMS = [
    { name: '楚柳', z: BRIDGE.zOf(30), how: 'slide', line: '楚柳 —— 踩上桥上腐烂的木头，出溜一下，滑了下去。' },
    { name: '洛淌', z: BRIDGE.zOf(19), how: 'drop', line: '洛淌 —— 从桥板的空隙掉进水里。' },
    { name: '采椌', z: BRIDGE.zOf(24) + 0.15, how: 'sink', line: '采椌 —— 一脚踩在腐木上，踩空了。' },
    { name: '崴峤', z: BRIDGE.zOf(13), how: 'twist', line: '崴峤 —— 桥面不平，崴了脚，跌了下去。' },
    { name: '桦朷', z: BRIDGE.zOf(8), how: 'slip', line: '桦朷 —— 在湿滑的桥上滑倒，再没起来。' },
  ];
  const vict = [];
  function victimMeshes(k) {
    return { walk: Array.from({ length: 12 }, (_, f) => mesh(`vic${k}w${f}`, (mb) => victim(mb, k, { walk: (f / 12) * TAU, arm: -Math.sin((f / 12) * TAU) * 0.7 }))),
      stand: mesh(`vic${k}s`, (mb) => victim(mb, k, {})) };
  }
  function stepVictims(dt, t) {
    const g = A.G;
    for (const v of vict) {
      const a = actors['vic' + v.k];
      if (!v.on) { a.hidden = true; continue; }
      a.hidden = false; v.t += dt;
      let x = v.x, z = v.z, y = g.ground(x, z), rx = 0, rz = 0, yaw = Math.PI, m = v.ms.stand;
      if (v.phase === 'walk') {
        const sp = 1.4;
        v.z -= sp * dt; v.walk += sp * dt / 1.6; z = v.z; y = g.ground(x, z);
        m = v.ms.walk[Math.floor(((v.walk % 1) + 1) % 1 * 12) % 12];
        if (v.z <= v.V.z) { v.phase = v.V.how; v.t = 0; caption(v.V.line, 4.5); }
      } else {
        const u = v.t, H0 = Y0 + BRIDGE.deck(v.V.z);
        if (v.phase === 'slide') { x += Math.min(1.6, u * u * 2.2); rz = -Math.min(1.4, u * 1.6); y = H0 - Math.max(0, u - 0.8) ** 2 * 6; }
        if (v.phase === 'drop') { y = H0 - Math.max(0, u - 0.25) ** 2 * 7; rx = Math.min(0.3, u * 0.3); }
        if (v.phase === 'sink') { y = H0 - Math.min(0.5, u * 1.2) - Math.max(0, u - 0.9) ** 2 * 7; rx = Math.min(0.5, u * 0.6); }
        if (v.phase === 'twist') { rz = Math.sin(u * 9) * 0.25 * Math.max(0, 1 - u) + (u > 1 ? Math.min(1.5, (u - 1) * 2.5) : 0); x -= u > 1 ? Math.min(1.4, (u - 1) * 1.8) : 0; y = H0 - Math.max(0, u - 1.5) ** 2 * 6; }
        if (v.phase === 'slip') { rx = -Math.min(1.5, u * 4); y = H0 + Math.sin(Math.min(1, u * 2) * Math.PI) * 0.4 - Math.max(0, u - 0.9) ** 2 * 6; x += u > 0.9 ? Math.min(1.5, (u - 0.9) * 1.5) : 0; }
        if (!v.splashed && y < WATER_Y) { v.splashed = true; spray(x, z, [0.5, 0.62, 0.68]); }
        if (y < WATER_Y - 1.5) { v.on = false; v.done = true; }
      }
      a.mesh = m;
      a.model = M4.chain(M4.translate(x, y, z), M4.rotY(yaw), M4.rotZ(rz), M4.rotX(rx));
      if (v.on) S.camOverride = [x * 0.4, Y0 + 0.9, z - 0.4];
    }
  }
  async function ending() {
    task(''); hint('');
    if (S.world !== 'ren') await new Promise((r) => A.go('renBridge', r));
    await titleCard('七日之后', '', 1.6);
    S.fadeSpeed = 0.7;
    await new Promise((r) => A.go('renNight', r));
    A.place(1.9, -7.4, -0.2);
    S.lock.cut = true;
    VICTIMS.forEach((V2, k) => {
      const ms = victimMeshes(k);
      vict[k] = { k, V: V2, ms, x: (k % 2 ? -0.25 : 0.25), z: 7.5, t: 0, phase: 'walk', walk: 0, on: false };
      actor('vic' + k, 'renNight', ms.stand, null, true).hidden = true;
    });
    S.camOverride = [0, Y0 + 1.2, 3.0];
    await wait(1.5);
    await talk([[null, '七日之后，桥通了。两镇的人，第一回从桥上走过。']]);
    for (const v of vict) {
      v.on = true;
      await until(() => v.done);
      await wait(1.2);
    }
    S.camOverride = null;
    await wait(0.8);
    await talk([[null, '五个名字。你在奈何桥边，一个一个，都接过。'], ['达怀澹', '……']]);
    await theEnd();
  }
  async function theEnd() {
    S.lock.cut = true; task(''); hint('');
    await blackout(true);
    ui.mini.hidden = false; ui.mini.className = 'end';
    ui.mini.innerHTML = `<div class="endcard">
      <pre class="orn">- - -=&lt;&gt;=- - -   . - ~ - .   - - -=&lt;&gt;=- - -</pre>
      <div class="big">Demo · 完</div>
      <div class="sub">原来，那盏灯一直在找的死因——是自己修的桥。</div>
      <table class="puns">
        <tr><td>达怀澹</td><td>大坏蛋</td></tr>
        <tr><td>征芝嫣 · 毕炙炎</td><td>睁只眼 · 闭只眼</td></tr>
        <tr><td>姚沐透</td><td>要木头</td></tr>
        <tr><td>史淮</td><td>使坏</td></tr>
        <tr><td>楚柳 · 洛淌 · 采椌 · 崴峤 · 桦朷</td><td>出溜 · 落汤 · 踩空 · 崴脚 · 滑倒</td></tr>
      </table>
      <pre class="orn">- - -=&lt;&gt;=- - -   . - ~ - .   - - -=&lt;&gt;=- - -</pre>
      <button type="button" id="s-again">[ 再来一次 ]</button></div>`;
    document.getElementById('s-again').addEventListener('click', () => { location.hash = ''; location.reload(); });
  }

  // ------------------------------------------------------------ minigames
  let mini = null;
  function runMini(game) {
    return new Promise((res) => {
      closeDialogue();
      ui.mini.hidden = false; ui.mini.className = 'game'; ui.mini.innerHTML = '';
      S.lock.mini = true;
      mini = game;
      game.mount(ui.mini, (result) => {
        mini = null; S.lock.mini = false;
        ui.mini.hidden = true; ui.mini.innerHTML = '';
        res(result);
      });
    });
  }

  return { init, onLoad, startKey, step, post, locked, covered, fadeSpeed, autoInput, _S: S, _souls: souls, _SPOTS: SPOTS, advance, press };
})();
