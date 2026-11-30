// Inline every src/*.js into one self-contained HTML file (dist/lookbook.html).
// usage: node tools/bundle.mjs [in.html out.html]   (default index.html -> dist/lookbook.html)
// The output has no <html>/<head>/<body> wrapper so it can be published as a claude.ai Artifact.
import fs from 'fs';
const [src = 'index.html', dst = 'dist/lookbook.html'] = process.argv.slice(2);
const html = fs.readFileSync(src, 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
const inline = scripts.map((f) => `<script>\n/* ${f} */\n${fs.readFileSync(f, 'utf8')}\n</script>`).join('\n');
let out = html.replace(/<!--SCRIPTS-START-->[\s\S]*<!--SCRIPTS-END-->/, () => inline);
out = out.replace(/<!doctype html>\s*/i, '').replace(/<\/?html[^>]*>\s*/g, '').replace(/<\/?head>\s*/g, '').replace(/<\/?body>\s*/g, '');
out = out.replace(/<meta charset="utf-8">\s*/, '').replace(/<meta name="viewport"[^>]*>\s*/, '');
out = out.replace('<!--HEAD-START-->', '').replace('<!--HEAD-END-->', '');
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync(dst, out.trimStart());
console.log('wrote', dst, out.length, 'bytes');
