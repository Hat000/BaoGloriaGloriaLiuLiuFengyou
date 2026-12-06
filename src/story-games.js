'use strict';
// The two minigames of 人间, drawn entirely in glyphs on a character grid (no images, no shapes):
//   haggle   防止砍价: 姚沐透 chops (砍) at the price with an axe, you lift (抬) it. Mash to lift;
//            lift just as the axe comes down to block the chop. Reach the deal line before time runs out.
//   tangram  七巧板: lay the seven classic pieces over the (altered) blueprint of the bridge.
// Each returns { mount(el, done), step(dt), key(k), cover } for src/story.js.

const StoryGames = (() => {
  // ------------------------------------------------------------ a glyph grid on a canvas
  function makeGrid(el) {
    const cv = document.createElement('canvas');
    cv.className = 'grid';
    el.appendChild(cv);
    const g = { cv, ctx: cv.getContext('2d'), cw: 0, ch: 0, cols: 0, rows: 0, dpr: Math.min(2, window.devicePixelRatio || 1) };
    g.fit = () => {
      const W = el.clientWidth || innerWidth, H = el.clientHeight || innerHeight;
      cv.width = Math.round(W * g.dpr); cv.height = Math.round(H * g.dpr);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      const fs = Math.max(11, Math.min(16, Math.floor(Math.min(W / 92, H / 44)))) * g.dpr;
      g.fs = fs;
      g.ctx.font = `${fs}px "JetBrains Mono", "DejaVu Sans Mono", monospace`;
      g.cw = Math.ceil(g.ctx.measureText('M').width); g.ch = Math.round(fs * 1.25);
      g.cols = Math.floor(cv.width / g.cw); g.rows = Math.floor(cv.height / g.ch);
    };
    g.clear = (bg) => { g.ctx.fillStyle = bg; g.ctx.fillRect(0, 0, cv.width, cv.height); };
    g.put = (c, r, s, col) => {
      if (r < 0 || r >= g.rows) return;
      const x = c * g.cw, ctx = g.ctx;
      ctx.fillStyle = col; ctx.textBaseline = 'middle';
      ctx.font = `${g.fs}px "JetBrains Mono", "DejaVu Sans Mono", monospace`;
      for (let i = 0; i < s.length; i++) if (s[i] !== ' ') ctx.fillText(s[i], x + i * g.cw, (r + 0.5) * g.ch);
    };
    // CJK text: each character takes two cells
    g.cjk = (c, r, s, col, scale = 1) => {
      const ctx = g.ctx;
      ctx.fillStyle = col; ctx.textBaseline = 'middle';
      ctx.font = `600 ${Math.round(g.fs * 1.05 * scale)}px "Noto Serif SC", "Songti SC", serif`;
      for (let i = 0; i < s.length; i++) ctx.fillText(s[i], (c + i * 2 * scale) * g.cw, (r + 0.5) * g.ch);
    };
    g.cjkW = (s, scale = 1) => s.length * 2 * scale;
    g.cell = (px, py) => [Math.floor(px * g.dpr / g.cw), Math.floor(py * g.dpr / g.ch)];
    return g;
  }
  const art = (g, c, r, lines, col) => lines.forEach((l, i) => g.put(c, r + i, l, col));

  // ------------------------------------------------------------ 防止砍价
  const DIG = {
    0: ['###', '# #', '# #', '# #', '###'], 1: [' # ', '## ', ' # ', ' # ', '###'], 2: ['###', '  #', '###', '#  ', '###'],
    3: ['###', '  #', '###', '  #', '###'], 4: ['# #', '# #', '###', '  #', '  #'], 5: ['###', '#  ', '###', '  #', '###'],
    6: ['###', '#  ', '###', '# #', '###'], 7: ['###', '  #', ' # ', ' # ', ' # '], 8: ['###', '# #', '###', '# #', '###'],
    9: ['###', '# #', '###', '  #', '###'],
  };
  const BUYER = {
    idle: ['     ___     ', '   _/   \\_   ', '    (o_o)    ', '    /|=|\\    ', '   / |=| \\   ', '     |_|     ', '     / \\     ', '   _/   \\_   '],
    wind: ['     ___     ', '   _/   \\_   ', '    (>_<)  / ', '    /|=|\\/   ', '     |=|     ', '     |_|     ', '     / \\     ', '   _/   \\_   '],
    chop: ['     ___     ', '   _/   \\_   ', '    (`O`)    ', '    /|=|---  ', '     |=|     ', '     |_|     ', '     / \\     ', '   _/   \\_   '],
  };
  const SELLER = {
    lift: ['    _o_    ', '   ("o")   ', '  \\_|=|_/  ', '    |=|    ', '    |_|    ', '    / \\    ', '  _/   \\_  '],
    push: ['    _o_    ', '   (>o<)   ', '  \\_|=|_/  ', '    |=|    ', '    |_|    ', '   /   \\   ', ' _/     \\_ '],
  };
  function haggle({ start = 120, target = 500, time = 30 } = {}) {
    let g = null, done = null, el = null;
    const s = { price: start, show: start, t: time, phase: 'idle', pt: 1.6, lift: 0, flash: 0, combo: 0, lastTap: -9, floaters: [], chips: [], over: false, endT: 0, blocked: 0, now: 0, shake: 0 };
    const nextGap = () => 1.3 + Math.random() * 0.9;
    s.pt = 1.6;
    function tap() {
      if (s.over) return;
      s.lastTap = s.now;
      // lifting just as the axe comes down blocks the chop
      if (s.phase === 'wind' && s.pt < 0.32) {
        s.phase = 'block'; s.pt = 0.45; s.price += 14; s.blocked++;
        s.floaters.push({ txt: '顶住了！', cjk: true, x: 0, y: 0, t: 0, col: '#ffd27a' });
        return;
      }
      s.combo = s.now - s.lastTap2 < 0.18 ? s.combo + 1 : 0; s.lastTap2 = s.now;
      const add = 6 + Math.min(3, Math.floor(s.combo / 5));
      s.price += add; s.lift = 1;
      s.floaters.push({ txt: '+' + add, x: (Math.random() - 0.5) * 10, y: 0, t: 0, col: '#ffd27a' });
      if (Math.random() < 0.25) s.floaters.push({ txt: '抬', cjk: true, x: 8 + Math.random() * 4, y: 1, t: 0, col: '#ffb35a' });
    }
    function step(dt) {
      s.now += dt;
      if (s.over) { s.endT += dt; if (s.endT > 1.6 && done) { const d = done; done = null; d(s.win ? Math.round(s.price) : 0); } draw(); return; }
      s.t -= dt;
      s.price = Math.max(40, s.price - dt * 8);   // the sign is heavy
      s.lift = Math.max(0, s.lift - dt * 5); s.shake = Math.max(0, s.shake - dt * 3);
      // the buyer: idle, winds up (axe raised: 砍——), chops
      s.pt -= dt;
      if (s.pt <= 0) {
        if (s.phase === 'wind') {
          s.phase = 'chop'; s.pt = 0.4;
          const cut = 26 + Math.random() * 10;
          s.price = Math.max(40, s.price - cut); s.shake = 1;
          s.floaters.push({ txt: '-' + Math.round(cut), x: -12, y: 0, t: 0, col: '#ff6a5a' });
          s.floaters.push({ txt: '砍！', cjk: true, x: -16, y: -2, t: 0, col: '#ff5a4a' });
          for (let i = 0; i < 14; i++) s.chips.push({ x: 0, y: Math.random() * 6, vx: -6 - Math.random() * 14, vy: -8 - Math.random() * 10, t: 0, ch: '#=+:.%'[i % 6] });
        } else if (s.phase === 'idle') { s.phase = 'wind'; s.pt = 0.75; }
        else { s.phase = 'idle'; s.pt = nextGap(); }   // after a chop or a block
      }
      s.show += (s.price - s.show) * Math.min(1, dt * 12);
      for (const f of s.floaters) f.t += dt;
      s.floaters = s.floaters.filter((f) => f.t < 1.1);
      for (const c of s.chips) { c.t += dt; c.vy += 30 * dt; c.x += c.vx * dt; c.y += c.vy * dt; }
      s.chips = s.chips.filter((c) => c.t < 1.4);
      if (s.price >= target) { s.over = true; s.win = true; s.price = Math.round(s.price); }
      else if (s.t <= 0) { s.over = true; s.win = false; }
      draw();
    }
    function draw() {
      g.clear('#0b0907');
      const C = g.cols, R = g.rows, mid = Math.floor(C / 2);
      // ground and a scatter of sawdust
      for (let c = 0; c < C; c++) { g.put(c, R - 5, '_', '#3a2c20'); if ((c * 7) % 5 === 0) g.put(c, R - 4, c % 3 ? '.' : ',', '#2a2018'); }
      for (let r = 2; r < R - 6; r++) for (let c = (r * 3) % 7; c < C; c += 7) g.put(c, r, '.', '#17120e');
      // the title and the clock
      const title = '防止砍价';
      g.cjk(mid - g.cjkW(title, 1.3) / 2, 1, title, '#f0d9a8', 1.3);
      const W = Math.min(40, C - 20), filled = Math.round(W * Math.max(0, s.t) / time);
      g.put(mid - W / 2 - 1, 3, '[' + '#'.repeat(filled) + '-'.repeat(W - filled) + ']', s.t < 8 ? '#ff6a5a' : '#8a7a62');
      g.put(mid + W / 2 + 2, 3, Math.max(0, Math.ceil(s.t)) + 's', '#8a7a62');
      // the deal line
      const top = 6, bot = R - 13;
      for (let c = 4; c < C - 4; c += 2) g.put(c, top, '-', '#6a5a3a');
      const dl = `成交 ${target} 两`;
      g.cjk(C - 6 - g.cjkW(dl), top - 1, dl, '#f0d9a8');
      // the sign: its height is the price
      const f = Math.max(0, Math.min(1, (s.show - 40) / (target - 40)));
      // the sign's top edge rises to the deal line as the price rises (its arms are the poles beneath it)
      const span = Math.max(4, bot - 8 - (top + 1));
      const sy = top + 1 + Math.round((1 - f) * span) - (f < 1 ? Math.round(s.lift) : 0);
      const sw = 26, sx = mid - sw / 2 + (s.shake ? Math.round(Math.sin(s.now * 60) * s.shake) : 0);
      const digits = String(Math.round(s.show)).split('');
      g.put(sx, sy, '+' + '='.repeat(sw - 2) + '+', '#c8955a');
      for (let r = 1; r < 7; r++) { g.put(sx, sy + r, '|', '#c8955a'); g.put(sx + sw - 1, sy + r, '|', '#c8955a'); for (let c = 1; c < sw - 1; c++) if ((r + c) % 5 === 0) g.put(sx + c, sy + r, '-', '#3a2a1a'); }
      g.put(sx, sy + 7, '+' + '='.repeat(sw - 2) + '+', '#c8955a');
      const dw = digits.length * 4;
      digits.forEach((d, i) => art(g, sx + 3 + i * 4, sy + 1, DIG[d], '#ffe2a8'));
      g.cjk(sx + 4 + dw, sy + 3, '两', '#ffe2a8');
      g.cjk(sx + 5 + dw, sy + 5, '银', '#a8885a', 0.8);
      // the seller holds it up: arms (poles) from the sign down to his hands
      const sel = s.lift > 0.3 ? SELLER.push : SELLER.lift, selR = R - 5 - sel.length, selC = mid - 5;
      for (let r = sy + 8; r < selR + 2; r++) { g.put(selC + 1, r, '|', '#b8a27a'); g.put(selC + 9, r, '|', '#b8a27a'); }
      art(g, selC, selR, sel, '#e6dcc6');
      g.cjk(selC + 2, R - 3, '达怀澹', '#8a7a62', 0.8);
      // the buyer and his axe
      const by = BUYER[s.phase === 'wind' ? 'wind' : s.phase === 'chop' ? 'chop' : 'idle'], bc = sx - 18, br = R - 5 - by.length;
      art(g, bc, br, by, '#d9c9a8');
      g.cjk(bc + 1, R - 3, '姚沐透', '#8a7a62', 0.8);
      if (s.phase === 'wind') {
        const hr = br - 3 - Math.round((0.75 - s.pt) * 4);
        for (let k = 0; k < 4; k++) g.put(bc + 10 + k, hr + 4 - k, '/', '#8a6a4a');
        art(g, bc + 13, hr - 1, [' _', '|#>', '|#>'], '#c9d0d8');
        if (Math.floor(s.now * 8) % 2 || s.pt < 0.32) g.cjk(bc + 2, br - 3, s.pt < 0.32 ? '砍——！' : '砍——', s.pt < 0.32 ? '#ff5a4a' : '#ff9a7a', 1.1);
      } else if (s.phase === 'chop') {
        for (let c = bc + 10; c < sx; c++) g.put(c, sy + 3, '-', '#8a6a4a');
        art(g, sx - 2, sy + 1, ['_ ', '#>', '#>', '#>'], '#e6eef8');
      } else {
        art(g, bc + 9, br + 1, ['  _', ' /#>', '/ '], '#8a96a2');
      }
      if (s.phase === 'block') g.cjk(sx + 2, sy - 2, '顶住了！', '#ffd27a', 1.2);
      // chips of the sign flying off
      for (const c of s.chips) g.put(Math.round(sx + c.x), Math.round(sy + c.y), c.ch, `rgba(200,149,90,${1 - c.t / 1.4})`);
      for (const fl of s.floaters) {
        const r = Math.round(sy + 3 - fl.t * 3 + fl.y), c = Math.round((fl.x < -5 ? sx - 8 : sx + sw + 3) + Math.abs(fl.x) * 0.4);
        if (fl.cjk) g.cjk(c, r, fl.txt, fl.col); else g.put(c, r, fl.txt, fl.col);
      }
      // the button
      const btn = '抬！', bw = 16, bx = mid + 12, byy = R - 9;
      g.put(bx, byy - 1, '+' + '-'.repeat(bw) + '+', s.lift > 0.3 ? '#ffd27a' : '#8a7a62');
      g.put(bx, byy, '|', '#8a7a62'); g.put(bx + bw + 1, byy, '|', '#8a7a62');
      g.cjk(bx + bw / 2 - 1, byy, btn, s.lift > 0.3 ? '#ffe2a8' : '#f0d9a8', 1.1);
      g.put(bx, byy + 1, '+' + '-'.repeat(bw) + '+', s.lift > 0.3 ? '#ffd27a' : '#8a7a62');
      g.put(bx, byy + 2, ' 空格 / 点击 ', '#5a4a3a');
      if (s.over) {
        const msg = s.win ? '成交！' : '时间到……';
        g.cjk(mid - g.cjkW(msg, 2) / 2, Math.floor(R / 2) - 6, msg, s.win ? '#ffe2a8' : '#ff8a7a', 2);
      }
    }
    return {
      cover: true,
      mount(container, cb) {
        el = container; done = cb; g = makeGrid(el); g.fit();
        el.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(); });
        addEventListener('resize', () => g && g.fit());
        draw();
      },
      step,
      key(k) { if (k === ' ' || k === 'enter' || k === 'e' || k === 'w' || k === 'arrowup') tap(); },
      _s: s,
    };
  }

  // ------------------------------------------------------------ 七巧板
  const R2 = Math.SQRT2;
  const SHAPES = {
    L: [[0, 0], [4, 0], [2, 2]], M: [[0, 0], [2, 0], [0, 2]], S: [[0, 0], [2, 0], [1, 1]],
    Q: [[0, 0], [R2, 0], [R2, R2], [0, R2]], P: [[0, 0], [2, 0], [3, 1], [1, 1]],
  };
  // the (altered) blueprint: a humpback bridge, a little pavilion on top, a ramp up the left bank
  const SLOTS = [
    ['L', [[0, 0], [4, 0], [2, 2]]], ['L', [[4, 0], [8, 0], [6, 2]]], ['M', [[2, 2], [4, 0], [4, 2]]],
    ['S', [[4, 0], [4, 2], [5, 1]]], ['S', [[4, 2], [6, 2], [5, 1]]],
    ['Q', [[4 - R2 / 2, 2], [4 + R2 / 2, 2], [4 + R2 / 2, 2 + R2], [4 - R2 / 2, 2 + R2]]], ['P', [[-2, 0], [0, 0], [1, 1], [-1, 1]]],
  ].map(([k, v]) => ({ k, v, c: cen(v), filled: false }));
  // sample points over the silhouette: any arrangement that covers it counts
  const SIL_V = [], SIL_PTS = [];
  for (const sl of SLOTS) for (const q of sl.v) if (!SIL_V.some((w) => Math.hypot(w[0] - q[0], w[1] - q[1]) < 1e-6)) SIL_V.push(q);
  for (let y = 0.05; y < 3.6; y += 0.1) for (let x = -2.05; x < 8.1; x += 0.1) if (SLOTS.some((sl) => inside(sl.v, x, y))) SIL_PTS.push([x, y]);
  function cen(v) { return [v.reduce((a, p) => a + p[0], 0) / v.length, v.reduce((a, p) => a + p[1], 0) / v.length]; }
  function inside(v, x, y) {
    let s = false;
    for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
      const [xi, yi] = v[i], [xj, yj] = v[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) s = !s;
    }
    return s;
  }
  function tangram() {
    let g = null, done = null, el = null, dirty = true;
    const cols = ['#8a6a48', '#7a5c3e', '#9a7650', '#6e5a40', '#86704e', '#a0784a', '#7e6448'];
    const grain = ['=', '/', '|', '\\'];
    const pieces = ['L', 'L', 'M', 'S', 'S', 'Q', 'P'].map((k, i) => {
      const c = cen(SHAPES[k]);
      return { k, i, loc: SHAPES[k].map(([x, y]) => [x - c[0], y - c[1]]), x: 0, y: 0, rot: [3, 6, 1, 2, 5, 1, 0][i], flip: i === 6, slot: null, col: cols[i] };
    });
    const st = { drag: null, sel: null, win: false, t: 0, endT: 0 };
    // board: blueprint units -> screen cells
    let U = 1, ox = 0, oy = 0, boardR = 0;
    function layout() {
      const W = g.cols * g.cw, H = g.rows * g.ch;
      U = Math.min(W * 0.6 / 11.5, H / 7.2);
      ox = W * 0.04 + 2.6 * U; oy = H * 0.66;
      // the timber waits on the right, in two columns
      const tx = W * 0.62, tw = W * 0.36;
      const spots = [[0.28, 0.28], [0.76, 0.3], [0.24, 0.55], [0.62, 0.56], [0.24, 0.78], [0.88, 0.62], [0.58, 0.88]];
      pieces.forEach((p, i) => { if (!p.slot && !p.placed) { p.x = (tx + spots[i][0] * tw - ox) / U; p.y = (oy - spots[i][1] * H) / U; } });
      pieces.forEach((p) => { p.placed = true; });
      boardR = Math.floor(g.cols * 0.6);
      dirty = true;
    }
    const verts = (p) => {
      const a = (p.rot * Math.PI) / 4, c = Math.cos(a), s = Math.sin(a);
      return p.loc.map(([x, y]) => { const fx = p.flip ? -x : x; return [p.x + fx * c - y * s, p.y + fx * s + y * c]; });
    };
    const toU = (px, py) => [(px * g.dpr - ox) / U, (oy - py * g.dpr) / U];
    function pick(px, py) {
      const [x, y] = toU(px, py);
      for (let i = pieces.length - 1; i >= 0; i--) if (inside(verts(pieces[i]), x, y)) return pieces[i];
      return null;
    }
    function trySnap(p) {
      const v = verts(p), c = cen(v);
      for (const s of SLOTS) {
        if (s.filled || s.k !== p.k) continue;
        const dx = s.c[0] - c[0], dy = s.c[1] - c[1];
        if (Math.hypot(dx, dy) > 0.75) continue;
        const ok = v.every(([x, y]) => s.v.some(([sx, sy]) => Math.hypot(x + dx - sx, y + dy - sy) < 0.2));
        if (!ok) continue;
        p.x += dx; p.y += dy; p.slot = s; s.filled = true; flash(p);
        if (SLOTS.every((q) => q.filled)) st.win = true;
        return true;
      }
      return false;
    }
    // free placement: pull the nearest corner onto a blueprint corner or a neighbour's corner
    function cornerSnap(p) {
      const v = verts(p), targets = SIL_V.slice();
      for (const q of pieces) if (q !== p) targets.push(...verts(q));
      let best = null;
      for (const [x, y] of v) for (const [tx, ty] of targets) {
        const d = Math.hypot(tx - x, ty - y);
        if (d < 0.35 && (!best || d < best.d)) best = { d, dx: tx - x, dy: ty - y };
      }
      if (best) { p.x += best.dx; p.y += best.dy; }
    }
    function coverage() {
      const pv = pieces.map(verts);
      let n = 0;
      for (const [x, y] of SIL_PTS) if (pv.some((v) => inside(v, x, y))) n++;
      return n / SIL_PTS.length;
    }
    function check() {
      st.cov = coverage();
      if (!st.win && st.cov >= 0.97) { st.win = true; pieces.forEach(flash); }
    }
    function drop(p) { if (!trySnap(p)) cornerSnap(p); check(); }
    function unsnap(p) { if (p.slot) { p.slot.filled = false; p.slot = null; } }
    const flashes = [];
    function flash(p) { flashes.push({ p, t: 0 }); }
    function rotate(p, d = 1) { if (!p || st.win) return; unsnap(p); p.rot = (p.rot + d + 8) % 8; drop(p); dirty = true; }
    function flipP(p) { if (!p || st.win) return; unsnap(p); p.flip = !p.flip; drop(p); dirty = true; }
    function hintOne() {
      // lay one piece in its place (for anyone stuck)
      for (const p of pieces) {
        if (p.slot) continue;
        for (const s of SLOTS) {
          if (s.filled || s.k !== p.k) continue;
          for (let f = 0; f < 2; f++) for (let r = 0; r < 8; r++) {
            const q = Object.assign({}, p, { rot: r, flip: !!f, x: 0, y: 0 });
            const v = verts(q), c = cen(v), dx = s.c[0] - c[0], dy = s.c[1] - c[1];
            if (v.every(([x, y]) => s.v.some(([sx, sy]) => Math.hypot(x + dx - sx, y + dy - sy) < 0.05))) {
              p.rot = r; p.flip = !!f; p.x = dx; p.y = dy; p.slot = s; s.filled = true; flash(p);
              if (SLOTS.every((q2) => q2.filled)) st.win = true;
              check(); dirty = true; return;
            }
          }
        }
      }
    }
    function draw() {
      const C = g.cols, R = g.rows, ctxW = g.cw, ctxH = g.ch;
      g.clear('#08121a');
      const pv = pieces.map(verts);
      const order = pieces.map((p, i) => i).sort((a, b) => (pieces[a] === st.drag ? 1 : 0) - (pieces[b] === st.drag ? 1 : 0));
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        const px = (c + 0.5) * ctxW, py = (r + 0.5) * ctxH, x = (px - ox) / U, y = (oy - py) / U;
        let hit = -1;
        for (let k = order.length - 1; k >= 0; k--) if (inside(pv[order[k]], x, y)) { hit = order[k]; break; }
        if (hit >= 0) {
          const p = pieces[hit], v = pv[hit], ex = ctxW / U * 0.9, ey = ctxH / U * 0.9;
          const edge = !inside(v, x + ex, y) || !inside(v, x - ex, y) || !inside(v, x, y + ey) || !inside(v, x, y - ey);
          let col = p.col;
          const fl = flashes.find((f) => f.p === p);
          if (fl) col = '#ffe2a8';
          else if (p === st.drag || p === st.sel) col = '#d8b27a';
          else if (p.slot) col = '#b08a5a';
          const rot = ((p.rot % 4) + 4) % 4;
          // 腐木: here and there a soft dark rot in the grain
          const rotten = hash2(c * 3 + hit, r * 5) > 0.93;
          g.put(c, r, edge ? (p.slot ? '#' : '+') : rotten ? '%' : grain[p.flip ? (4 - rot) % 4 : rot], edge ? '#e8d2a0' : rotten ? '#4a3a2a' : col);
          continue;
        }
        let inSil = false;
        if (c < boardR) for (const s of SLOTS) if (inside(s.v, x, y)) { inSil = true; break; }
        if (inSil) g.put(c, r, ':', '#3f7f9a');
        else if (c < boardR) g.put(c, r, (c % 4 === 0 && r % 2 === 0) ? '+' : '.', (c % 4 === 0 && r % 2 === 0) ? '#1d3a4a' : '#11222c');
        else if (c === boardR) g.put(c, r, '|', '#1d3a4a');
      }
      // water under the bridge, on the blueprint
      const wy = Math.floor(oy / ctxH) + 1;
      for (let k = 0; k < 3; k++) for (let c = 2; c < boardR - 2; c++) if ((c + k * 2) % 3 === 0) g.put(c, wy + k, '~', '#2a5a7a');
      // the blueprint's title and its altered notes
      g.cjk(3, 1, '两镇桥 · 施工图', '#9fd0e8', 1.1);
      g.cjk(3, 3, '（改）', '#ff6a5a');
      const notes = [['桥板 · 防腐木', '腐木', 5], ['厚 · 三寸', '一寸', 7]];
      notes.forEach(([a, b, r]) => {
        const cc = boardR - 26;
        g.cjk(cc, r, a, '#5a8aa2', 0.85);
        g.put(cc, r, '-'.repeat(Math.round(g.cjkW(a, 0.85)) + 1), '#ff5a4a');
        g.cjk(cc + g.cjkW(a, 0.85) + 2, r, b, '#ff6a5a', 0.85);
      });
      g.cjk(boardR + 3, 1, '木料', '#c8a46a', 1.1);
      const hlp = ['拖动 · 摆放', '滚轮 / 右键 / R · 旋转', 'F · 翻面', 'H · 提示一块'];
      hlp.forEach((h, i) => g.cjk(boardR + 3, 3 + i, h, '#6a7a82', 0.7));
      const pc = st.win ? 100 : Math.min(99, Math.floor((st.cov || 0) * 100)), n = Math.round(pc / 10);
      g.put(3, R - 2, `[${'#'.repeat(n)}${'-'.repeat(10 - n)}] ${pc}%`, '#9fd0e8');
      if (st.win) { const m = '成了！'; g.cjk(Math.floor(boardR / 2) - g.cjkW(m, 2) / 2, 6, m, '#ffe2a8', 2); }
      dirty = false;
    }
    function step(dt) {
      st.t += dt;
      for (const f of flashes) f.t += dt;
      const before = flashes.length;
      for (let i = flashes.length - 1; i >= 0; i--) if (flashes[i].t > 0.5) flashes.splice(i, 1);
      if (before !== flashes.length || flashes.length) dirty = true;
      if (st.win) { st.endT += dt; if (st.endT > 1.6 && done) { const d = done; done = null; d(true); } }
      if (dirty) draw();
    }
    return {
      cover: true,
      mount(container, cb) {
        el = container; done = cb; g = makeGrid(el); g.fit(); layout(); check();
        const bar = document.createElement('div');
        bar.className = 'minibar';
        bar.innerHTML = '<button type="button" data-a="rot">[ 旋转 ]</button><button type="button" data-a="flip">[ 翻面 ]</button><button type="button" data-a="hint">[ 提示 ]</button>';
        el.appendChild(bar);
        bar.addEventListener('pointerdown', (e) => {
          e.stopPropagation(); e.preventDefault();
          const a = e.target.closest('button') && e.target.closest('button').dataset.a;
          if (a === 'rot') rotate(st.sel); if (a === 'flip') flipP(st.sel); if (a === 'hint') hintOne();
        });
        g.cv.addEventListener('contextmenu', (e) => e.preventDefault());
        g.cv.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          const p = pick(e.offsetX, e.offsetY);
          if (e.button === 2) { rotate(p || st.sel); return; }
          if (!p || st.win) return;
          st.sel = p; unsnap(p);
          const [x, y] = toU(e.offsetX, e.offsetY);
          st.drag = p; st.dx = p.x - x; st.dy = p.y - y; st.moved = 0;
          pieces.push(pieces.splice(pieces.indexOf(p), 1)[0]);   // on top
          g.cv.setPointerCapture(e.pointerId); dirty = true;
          // a double tap turns it
          if (st.lastTap && st.lastTap.p === p && st.t - st.lastTap.t < 0.3) rotate(p);
          st.lastTap = { p, t: st.t };
        });
        g.cv.addEventListener('pointermove', (e) => {
          if (!st.drag) return;
          const [x, y] = toU(e.offsetX, e.offsetY);
          st.drag.x = x + st.dx; st.drag.y = y + st.dy; st.moved++; dirty = true;
        });
        const up = () => { if (st.drag) { drop(st.drag); st.drag = null; dirty = true; } };
        g.cv.addEventListener('pointerup', up); g.cv.addEventListener('pointercancel', up);
        g.cv.addEventListener('wheel', (e) => { e.preventDefault(); rotate(pick(e.offsetX, e.offsetY) || st.sel, e.deltaY > 0 ? 1 : -1); }, { passive: false });
        addEventListener('resize', () => { if (g) { g.fit(); dirty = true; } });
        draw();
      },
      step,
      key(k) { if (k === 'r') rotate(st.sel); if (k === 'f') flipP(st.sel); if (k === 'h') hintOne(); },
      _st: st, _hint: hintOne,
    };
  }

  return { haggle, tangram };
})();
