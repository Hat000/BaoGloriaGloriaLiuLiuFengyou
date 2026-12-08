// Inline every src/*.js into one self-contained HTML file.
// usage: node tools/bundle.mjs [--standalone] [in.html out.html]   (default index.html -> dist/lookbook.html)
// Default output has no <html>/<head>/<body> wrapper so it can be published as a claude.ai Artifact.
// --standalone keeps the full document (doctype, charset, viewport) so the file runs on its own:
// double-click it, or host it anywhere (GitHub Pages, itch.io, any static server).
import fs from 'fs';
import path from 'path';
const args = process.argv.slice(2);
const standalone = args.includes('--standalone');
const [src = 'index.html', dst = 'dist/lookbook.html'] = args.filter((a) => a !== '--standalone');
const html = fs.readFileSync(src, 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
// "</script" inside a script would end the inline tag early; escape it.
const inline = scripts.map((f) => `<script>\n/* ${f} */\n${fs.readFileSync(path.join(path.dirname(src), f), 'utf8').replace(/<\/script/gi, '<\\/script')}\n</script>`).join('\n');
let out = html.replace(/<!--SCRIPTS-START-->[\s\S]*<!--SCRIPTS-END-->/, () => inline);
out = out.replace('<!--HEAD-START-->', '').replace('<!--HEAD-END-->', '');
if (!standalone) {
  out = out.replace(/<!doctype html>\s*/i, '').replace(/<\/?html[^>]*>\s*/g, '').replace(/<\/?head>\s*/g, '').replace(/<\/?body>\s*/g, '');
  out = out.replace(/<meta charset="utf-8">\s*/, '').replace(/<meta name="viewport"[^>]*>\s*/, '');
}
fs.mkdirSync(path.dirname(dst), { recursive: true });
fs.writeFileSync(dst, out.trimStart());
console.log('wrote', dst, out.length, 'bytes', standalone ? '(standalone)' : '(artifact)');
