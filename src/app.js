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
  const baseEnv = {};
  const tuneBody = document.getElementById('tuneBody');
  function buildTune(key) {
    const e = SCENES[key].env;
    if (!baseEnv[key]) baseEnv[key] = Object.fromEntries(TUNE.map(([k, , , , , d]) => [k, e[k] ?? d]));
    const fmt = (v) => (+v).toFixed(v < 10 ? 2 : 1);
    tuneBody.innerHTML = TUNE.map(([k, name, lo, hi, st, d]) =>
      `<label><span>${name}</span><span id="v_${k}">${fmt(e[k] ?? d)}</span><input type="range" data-k="${k}" min="${lo}" max="${hi}" step="${st}" value="${e[k] ?? d}"></label>`).join('') +
      '<div class="row"><button type="button" id="tReset">Reset</button><button type="button" id="tCopy">Copy values</button></div><output id="tOut"></output>';
    const out = document.getElementById('tOut');
    const show = () => { out.textContent = key + ': ' + TUNE.map(([k, , , , , d]) => `${k} ${fmt(e[k] ?? d)}`).join(', '); };
    tuneBody.querySelectorAll('input').forEach((inp) => inp.addEventListener('input', () => {
      e[inp.dataset.k] = parseFloat(inp.value);
      document.getElementById('v_' + inp.dataset.k).textContent = fmt(inp.value);
      show();
    }));
    document.getElementById('tReset').onclick = () => { Object.assign(e, baseEnv[key]); buildTune(key); };
    document.getElementById('tCopy').onclick = () => {
      show();
      const txt = out.textContent;
      try { navigator.clipboard.writeText(txt).catch(() => {}); } catch (err) { /* select it instead */ }
      const r = document.createRange(); r.selectNodeContents(out); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    };
    show();
  }

  let current = null;
  function load(key) {
    if (!SCENES[key]) key = available[0];
    current = key;
    const sc = SCENES[key];
    R.loadScene(sc);
    titleEl.textContent = sc.title;
    subEl.textContent = sc.subtitle;
    document.body.classList.toggle('paper', !!(sc.env && sc.env.ink && sc.env.pure));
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
