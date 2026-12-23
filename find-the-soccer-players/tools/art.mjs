// Draws the game icon and thumbnail.   lune run tools/art_players.luau && node tools/art.mjs
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const here = path.resolve(new URL('..', import.meta.url).pathname), root = path.resolve(here, '..');
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.jpg': 'image/jpeg' }[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1600 } });
p.on('pageerror', e => console.log('page error', e.message));
await p.goto(`http://localhost:${srv.address().port}/find-the-soccer-players/tools/art.html`); await p.waitForFunction('window.ready', null, { timeout: 60000 });
await p.locator('#icon').screenshot({ path: here + '/art/icon.png' }); await p.locator('#thumb').screenshot({ path: here + '/art/thumbnail.png' });
await b.close(); srv.close();
