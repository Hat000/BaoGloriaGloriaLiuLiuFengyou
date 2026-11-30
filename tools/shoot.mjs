// Render still frames of each scene with headless Chromium.
// usage: node tools/shoot.mjs [outDir] [scene ...]   (env W, H, SCALE, T)
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = process.argv[2] || 'renders';
const scenes = process.argv.slice(3).length ? process.argv.slice(3) : ['yin', 'lamp', 'cast', 'yang', 'yangday', 'person', 'tian', 'pig'];
const W = +(process.env.W || 1600), H = +(process.env.H || 900), SCALE = +(process.env.SCALE || 1), T = process.env.T || '4';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[console]', m.text().slice(0, 3000)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
const url = 'file://' + path.resolve('index.html');
for (const s of scenes) {
  const t0 = Date.now();
  await page.goto('about:blank');
  await page.goto(`${url}?still=1&t=${T}&dpr=${SCALE}${process.env.RAW ? '&raw=1' : ''}${process.env.LEGACY ? '&legacy=1' : ''}${process.env.SHOW ? '&show=' + process.env.SHOW : ''}${process.env.V2 ? '&v2=' + process.env.V2 : ''}#${s}`);
  try { await page.waitForSelector('body[data-ready="1"]', { timeout: 120000 }); }
  catch (e) { console.log('timeout', s); continue; }
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/${s}.png` });
  console.log('rendered', s, Date.now() - t0, 'ms');
}
await browser.close();
