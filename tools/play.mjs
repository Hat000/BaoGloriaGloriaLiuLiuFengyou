// Drive the game headless: hold keys for a while and save frames.
// usage: node tools/play.mjs outDir world "keys:seconds,keys:seconds..." [every]   (env W H SCALE, NOSNAP=1)
import { createRequire } from 'module';
import path from 'path';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [out = 'play', world = 'yin', script = 'w:2', every = '0'] = process.argv.slice(2);
const W = +(process.env.W || 1280), H = +(process.env.H || 720), SCALE = +(process.env.SCALE || 1);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[console]', m.text().slice(0, 2000)); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('file://' + path.resolve('game.html') + `?manual=1&dpr=${SCALE}${process.env.NOSNAP ? '&nosnap=1' : ''}${process.env.EXTRA || ''}#${world}`);
await page.waitForSelector('body[data-ready="1"]', { timeout: 60000 });
await page.evaluate(() => { document.getElementById('hint').style.display = 'none'; });
const dt = 1 / 30; let f = 0;
const shot = async () => { await page.screenshot({ path: `${out}/f${String(f).padStart(4, '0')}.png` }); };
for (const seg of script.split(',')) {
  const [k, sec] = seg.split(':');
  const n = Math.round(+sec / dt);
  await page.evaluate((k) => { __game.keys.clear(); for (const c of k.split('+')) if (c && c !== '_') __game.keys.add(c); }, k);
  for (let i = 0; i < n; i++) {
    await page.evaluate((dt) => __game.tick(dt), dt);
    if (+every && f % +every === 0) await shot();
    f++;
  }
}
await shot();
const st = await page.evaluate(() => ({ ...__game.st, cur: __game.cur }));
console.log(JSON.stringify(st));
await browser.close();
