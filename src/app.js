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
