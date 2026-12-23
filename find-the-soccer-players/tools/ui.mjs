// Draws the screens saved by tools/test/play.luau.   node tools/ui.mjs [names...]   -> build/ui/<name>.jpg
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const here = path.resolve(new URL('..', import.meta.url).pathname), root = path.resolve(here, '..');
const names = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(here + '/build/ui').filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.jpg': 'image/jpeg' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', e => console.log('page error', e.message));
await p.goto(`http://localhost:${srv.address().port}/find-the-soccer-players/tools/ui.html`); await p.waitForFunction('window.ready');
for (const n of names) {
  const phone = /^(phone|invite|partner|found_rare|found_messi)/.test(n), [w, h] = phone ? [812, 375] : [1280, 720];
  if (fs.existsSync(here + '/build/bg.jpg')) await p.evaluate(() => { document.getElementById('s').style.backgroundImage = 'url(/find-the-soccer-players/build/bg.jpg)'; });
  const small = await p.evaluate(([g, w, h]) => window.draw(g, w, h), [JSON.parse(fs.readFileSync(`${here}/build/ui/${n}.json`)), w, h]);
  if (small.length) console.log(n + ': tiny text: ' + [...new Set(small)].slice(0, 6).join(' | '));
  await p.locator('#s').screenshot({ path: `${here}/build/ui/${n}.jpg`, type: 'jpeg', quality: 88 });
}
await b.close(); srv.close();
