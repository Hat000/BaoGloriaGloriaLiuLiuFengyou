// Jitter check: pan the game camera one device pixel per frame with the clock frozen, and measure how much
// of the picture changes beyond the pan itself. A stable world scores near 0.
// usage: node tools/jitter.mjs world [frames]   (env NOSNAP=1 for the unsnapped camera, DY=1 to pan vertically)
import { createRequire } from 'module';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [world = 'yin', frames = '24'] = process.argv.slice(2);
const W = 640, H = 400;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto('file://' + path.resolve('game.html') + `?manual=1&dpr=1${process.env.NOSNAP ? '&nosnap=1' : ''}#${world}`);
await page.waitForSelector('body[data-ready="1"]', { timeout: 60000 });
const res = await page.evaluate(async ({ n, dy }) => {
  const g = __game, R = g.R, c = R.scene.camera;
  g.tick(1 / 30);
  R.scene.particles = () => []; R.scene.env.wind = 0;   // freeze what moves by itself
  const base = c.target.slice();
  const f = [-Math.sin(c.yaw) * Math.cos(c.pitch), -Math.sin(c.pitch), -Math.cos(c.yaw) * Math.cos(c.pitch)];
  const rt = [Math.cos(c.yaw), 0, -Math.sin(c.yaw)];
  const up = [rt[1] * f[2] - rt[2] * f[1], rt[2] * f[0] - rt[0] * f[2], rt[0] * f[1] - rt[1] * f[0]];
  const wpp = c.viewH / R.canvas.height;
  const gl = R.gl, Wd = R.canvas.width, Hd = R.canvas.height;
  const grab = () => { const a = new Uint8Array(Wd * Hd * 4); gl.readPixels(0, 0, Wd, Hd, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
  let prev = null, errs = [];
  for (let k = 0; k < n; k++) {
    const d = dy ? up : rt;
    c.target = base.map((v, i) => v + d[i] * k * wpp);
    R.render(4);
    const cur = grab();
    if (prev) {
      // the world should have moved exactly one pixel (left for a pan right, down for a pan up)
      let e = 0, cnt = 0;
      for (let y = 40; y < Hd - 40; y++) for (let x = 40; x < Wd - 40; x++) {
        const i = (y * Wd + x) * 4;
        const j = dy ? ((y + 1) * Wd + x) * 4 : (y * Wd + x + 1) * 4;  // readPixels rows are bottom-up
        e += Math.abs(cur[i] - prev[j]) + Math.abs(cur[i + 1] - prev[j + 1]) + Math.abs(cur[i + 2] - prev[j + 2]); cnt += 3;
      }
      errs.push(e / cnt);
    }
    prev = cur;
  }
  return errs;
}, { n: +frames, dy: !!process.env.DY });
const mean = res.reduce((a, b) => a + b, 0) / res.length;
console.log(world, process.env.NOSNAP ? 'nosnap' : 'snap', process.env.DY ? 'vertical' : 'horizontal', 'mean change per frame beyond the pan:', mean.toFixed(3), 'max', Math.max(...res).toFixed(3));
console.log(res.map((v) => v.toFixed(2)).join(' '));
await browser.close();
