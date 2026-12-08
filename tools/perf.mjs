// Rough frame cost: render N frames of the game (software GL, so compare runs, not absolute numbers).
// usage: node tools/perf.mjs world [frames] [extra query]
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [world = 'yang', frames = '8', extra = ''] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await page.goto('file://' + path.resolve('game.html') + `?manual=1&dpr=1${extra}#${world}`);
await page.waitForSelector('body[data-ready="1"]', { timeout: 60000 });
const ms = await page.evaluate((n) => {
  __game.keys.add('w'); __game.tick(1 / 30); { const g = __game.R.gl; g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); }
  const t0 = performance.now();
  for (let i = 0; i < n; i++) { __game.tick(1 / 30); { const g = __game.R.gl; g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); } }
  return (performance.now() - t0) / n;
}, +frames);
console.log(world, extra || '(default)', ms.toFixed(0), 'ms/frame');
await browser.close();
