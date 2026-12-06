// Drive the storyline headless: run a script of steps and save frames.
// usage: node tools/story.mjs outDir hash script.json   (steps: {tick:sec, keys:'w+shift'}, {press:'e'}, {shot:'name'}, {eval:'js'})
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [out = 'story', hash = '', scriptFile] = process.argv.slice(2);
const steps = JSON.parse(fs.readFileSync(scriptFile, 'utf8'));
const W = +(process.env.W || 1280), H = +(process.env.H || 720);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning' || m.text().startsWith('[t]')) console.log('[console]', m.text().slice(0, 2000)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message, e.stack));
await page.goto('file://' + path.resolve('game.html') + `?manual=1&dpr=1${process.env.EXTRA || ''}${hash ? '#' + hash : ''}`);
await page.waitForSelector('body[data-ready="1"]', { timeout: 60000 });
const dt = 1 / 20;
for (const s of steps) {
  if (s.keys !== undefined) await page.evaluate((k) => { __game.keys.clear(); for (const c of k.split('+')) if (c) __game.keys.add(c); }, s.keys);
  if (s.press) await page.evaluate((k) => Story.press(k), s.press);
  if (s.eval) { const r = await page.evaluate(s.eval); if (r !== undefined) console.log('[eval]', JSON.stringify(r)); }
  if (s.tick) { const n = Math.round(s.tick / dt); await page.evaluate(async ([n, dt]) => { for (let i = 0; i < n; i++) { __game.tick(dt); await new Promise((r) => setTimeout(r)); } }, [n, dt]); }
  if (s.go) {
    const r = await page.evaluate(async ([g, max, dt, jumps]) => {
      Story._S.auto = g; let t = 0; jumps = (jumps || []).slice();
      while (Story._S.auto && t < max) { if (jumps.length && __game.st.z < jumps[0]) { jumps.shift(); Story.press(' '); } __game.tick(dt); await new Promise((r) => setTimeout(r)); t += dt; if (Story.locked() && !Story._S.lock.cut && !Story._S.lock.fall) break; }
      return { t, st: [__game.st.x, __game.st.z], lock: Story._S.lock };
    }, [s.go, s.max || 12, dt, s.jumps]);
    console.log('[go]', JSON.stringify(r));
  }
  if (s.adv) {
    const r = await page.evaluate(async ([n, dt]) => {
      const S = Story._S, seen = [];
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 8; k++) { __game.tick(dt); await new Promise((r) => setTimeout(r)); }
        if (!(S.lock.dlg || S.lock.card || S.lock.title)) { if (S.lock.fall || S.lock.cut) continue; break; }
        const d = document.querySelector('#s-dlg:not([hidden]) .txt'), c = document.querySelector('#s-card:not([hidden]) .ttl'), tt = document.querySelector('#s-title:not([hidden]) .big');
        seen.push((d && document.querySelector('#s-dlg .who').textContent + ':' + d.textContent) || (c && 'CARD ' + c.textContent) || (tt && 'TITLE ' + tt.textContent) || '?');
        Story.press(' '); __game.tick(dt); await new Promise((r) => setTimeout(r)); Story.press(' '); await new Promise((r) => setTimeout(r));
      }
      return seen;
    }, [s.adv, dt]);
    for (const l of r) console.log('  >', l);
  }
  if (s.shot) await page.screenshot({ path: `${out}/${s.shot}.png` });
}
await browser.close();
