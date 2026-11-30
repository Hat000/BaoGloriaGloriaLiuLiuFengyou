'use strict';
// Viewer: picks a scene, runs the renderer, places labels.
// URL: #yin, #lamp, #cast ...   ?still=1&t=4 renders one frame at time t (for screenshots).

const ORDER = ['yin', 'lamp', 'cast', 'yang', 'yangday', 'person', 'tian', 'pig'];

(async function main() {
  const params = new URLSearchParams(location.search);
  const still = params.has('still');
  const fixedT = parseFloat(params.get('t') || '4');
  const canvas = document.getElementById('view');
  const titleEl = document.getElementById('title');
  const subEl = document.getElementById('subtitle');
  const labelsEl = document.getElementById('labels');
  const nav = document.getElementById('nav');

  try {
    await Promise.race([
      Promise.all([document.fonts.load('20px "JetBrains Mono"'), document.fonts.load('20px "Noto Serif SC"')]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch (e) { /* fall back to system monospace */ }

  let R;
  try {
    R = new AsciiRenderer(canvas, { dpr: parseFloat(params.get('dpr')) || undefined });
  } catch (e) {
    document.getElementById('error').hidden = false;
    document.getElementById('error').textContent = e.message;
    return;
  }

  R.raw = params.has('raw');
  R.legacy = params.has('legacy');
  R.show = +(params.get('show') || 0);
  // ?v2=key:value,key:value overrides v2 look values for quick comparisons
  const v2over = (params.get('v2') || '').split(',').filter(Boolean).map((kv) => kv.split(':'));
  const applyOver = () => { if (v2over.length) for (const k in SCENES) if (SCENES[k].env.v2) v2over.forEach(([a, b]) => { SCENES[k].env.v2[a] = parseFloat(b); }); };
  const available = ORDER.filter((k) => SCENES[k]);
  nav.innerHTML = available.map((k) => `<a href="#${k}" data-k="${k}"><span class="cjk">${SCENES[k].title}</span><span>${SCENES[k].subtitle}</span></a>`).join('');

  // live tuning panel: edits the current scene's env in place
  const TUNE = [
    ['glowBg', 'Glow behind glyphs', 0, 1.2, 0.01, 0],
    ['glowLod', 'Glow softness', 0.5, 7.5, 0.1, 4.5],
    ['glow', 'Bloom around lights', 0, 2.5, 0.01, 1],
    ['bloomBg', 'Bloom between glyphs', 0, 1, 0.01, 0.25],
    ['pureCut', 'Shadow emptiness', 0, 0.3, 0.005, 0.05],
    ['shadowK', 'Shadow depth', 0, 1, 0.01, 0],
    ['pureGain', 'Glyph brightness', 0.6, 3, 0.01, 1.7],
  ];
  // the new renderer's own dials (they live in env.v2)
  const TUNE2 = [
    ['groundAmt', 'Glow: light behind glyphs', 0, 1, 0.01, 0.5],
    ['darkGlow', 'Glow: dark under shadows', 0, 1, 0.01, 0],
    ['glowLod', 'Glow softness', 0.5, 4, 0.05, 0.5],
    ['pack', 'Stroke packing (small glyphs)', 1, 1.6, 0.01, 1],
    ['minTone', 'Lightest mark on a surface', 0, 0.4, 0.005, 0],
    ['glyphGain', 'Glyph brightness (dark scenes)', 0.6, 3, 0.01, 1.7],
    ['ink', 'Ink depth (light scenes)', 0.15, 1, 0.01, 0.6],
    ['contrast', 'Glyph step from ground', 0, 0.4, 0.005, 0.1],
    ['autoFine', 'Small glyphs where detail exceeds', 0.02, 0.5, 0.005, 0],
    ['sharpen', 'Edge sharpness', 1, 4, 0.05, 1.8],
    ['halo', 'Halo around glyphs', 0, 1, 0.01, 0.25],
    ['jitter', 'Off-grid drift', 0, 0.6, 0.01, 0],
    ['shadow', 'Shadow depth', 0, 1, 0.01, 0],
    ['bloomBg', 'Bloom between glyphs', 0, 1, 0.01, 0.6],
  ];
  const baseEnv = {};
  const tuneBody = document.getElementById('tuneBody');
  function buildTune(key) {
    const sc = SCENES[key], isV2 = !!sc.env.v2;
    const useV2 = isV2 && !R.legacy;
    const e = useV2 ? sc.env.v2 : sc.env, LIST = useV2 ? TUNE2 : TUNE, bk = key + (useV2 ? ':v2' : '');
    if (!baseEnv[bk]) baseEnv[bk] = Object.fromEntries(LIST.map(([k, , , , , d]) => [k, e[k] ?? d]));
    const fmt = (v) => (+v).toFixed(v < 10 ? 2 : 1);
    tuneBody.innerHTML = (isV2 ? `<div class="row seg"><button type="button" id="tNew" class="${useV2 ? 'on' : ''}">New</button><button type="button" id="tOld" class="${useV2 ? '' : 'on'}">Before</button></div>${useV2 ? `<div class="row seg">${['Both', 'Glow only', 'Strokes only'].map((n, i) => `<button type="button" data-show="${i}" class="${(R.show || 0) === i ? 'on' : ''}">${n}</button>`).join('')}</div>` : ''}` : '') +
      LIST.map(([k, name, lo, hi, st, d]) =>
      `<label><span>${name}</span><span id="v_${k}">${fmt(e[k] ?? d)}</span><input type="range" data-k="${k}" min="${lo}" max="${hi}" step="${st}" value="${e[k] ?? d}"></label>`).join('') +
      '<div class="row"><button type="button" id="tReset">Reset</button><button type="button" id="tCopy">Copy values</button></div><output id="tOut"></output>';
    const out = document.getElementById('tOut');
    const show = () => { out.textContent = key + ': ' + LIST.map(([k, , , , , d]) => `${k} ${fmt(e[k] ?? d)}`).join(', '); };
    tuneBody.querySelectorAll('input').forEach((inp) => inp.addEventListener('input', () => {
      e[inp.dataset.k] = parseFloat(inp.value);
      document.getElementById('v_' + inp.dataset.k).textContent = fmt(inp.value);
      show();
    }));
    tuneBody.querySelectorAll('[data-show]').forEach((b) => { b.onclick = () => { R.show = +b.dataset.show; buildTune(key); }; });
    if (isV2) {
      document.getElementById('tNew').onclick = () => { R.legacy = false; buildTune(key); };
      document.getElementById('tOld').onclick = () => { R.legacy = true; buildTune(key); };
    }
    document.getElementById('tReset').onclick = () => { Object.assign(e, baseEnv[bk]); buildTune(key); };
    document.getElementById('tCopy').onclick = () => {
      show();
      const txt = out.textContent;
      try { navigator.clipboard.writeText(txt).catch(() => {}); } catch (err) { /* select it instead */ }
      const r = document.createRange(); r.selectNodeContents(out); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    };
    show();
  }

  applyOver();
  let current = null;
  function load(key) {
    if (!SCENES[key]) key = available[0];
    current = key;
    const sc = SCENES[key];
    R.loadScene(sc);
    titleEl.textContent = sc.title;
    subEl.textContent = sc.subtitle;
    document.body.classList.toggle('paper', !!(sc.env && sc.env.ink && sc.env.pure) && !(sc.env.v2 && sc.env.v2.key === 2 && !R.legacy));
    nav.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.k === key));
    buildTune(key);
    labelsEl.innerHTML = (sc.labels || []).map((l) => `<div class="label"><b>${l.text}</b>${l.sub ? `<i>${l.sub}</i>` : ''}</div>`).join('');
  }
  function size() { R.resize(window.innerWidth, window.innerHeight); }
  function placeLabels() {
    const sc = SCENES[current];
    [...labelsEl.children].forEach((el, i) => {
      const [x, y] = R.project(sc.labels[i].p);
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, 0)`;
    });
  }
  window.addEventListener('resize', size);
  window.addEventListener('hashchange', () => load(location.hash.slice(1)));
  size();
  load(location.hash.slice(1));

  if (still) {
    document.body.dataset.still = '1';
    R.render(fixedT); placeLabels();
    document.body.dataset.ready = '1';
    return;
  }
  const t0 = performance.now();
  function frame(now) {
    const t = (now - t0) / 1000 + 2;
    R.render(t); placeLabels();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
