// Inline every src/*.js into one self-contained HTML file (dist/lookbook.html).
// The output has no <html>/<head>/<body> wrapper so it can be published as a claude.ai Artifact.
import fs from 'fs';
const html = fs.readFileSync('index.html', 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
const inline = scripts.map((f) => `<script>\n/* ${f} */\n${fs.readFileSync(f, 'utf8')}\n</script>`).join('\n');
let out = html.replace(/<!--SCRIPTS-START-->[\s\S]*<!--SCRIPTS-END-->/, () => inline);
out = out.replace(/<!doctype html>\s*/i, '').replace(/<\/?html[^>]*>\s*/g, '').replace(/<\/?head>\s*/g, '').replace(/<\/?body>\s*/g, '');
out = out.replace(/<meta charset="utf-8">\s*/, '').replace(/<meta name="viewport"[^>]*>\s*/, '');
out = out.replace('<!--HEAD-START-->', '').replace('<!--HEAD-END-->', '');
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/lookbook.html', out.trimStart());
console.log('wrote dist/lookbook.html', out.length, 'bytes');
