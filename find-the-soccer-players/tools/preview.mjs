// Draws the map and the characters with three.js so they can be looked at without Roblox Studio.
//   node tools/preview.mjs out.jpg shots.json      shots: [{name, eye:[x,y,z], at:[x,y,z], fov, light}]   or   avatars
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(new URL('..', import.meta.url).pathname, '..');
const [, , out, spec, W = '640', H = '420', cols = '3'] = process.argv;
const mime = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0);
const port = srv.address().port;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +W * +cols, height: 900 } });
p.on('pageerror', e => console.log('page error', e.message)); p.on('console', m => m.type() === 'error' && console.log(m.text()));
await p.goto(`http://localhost:${port}/find-the-soccer-players/tools/preview.html`);
await p.waitForFunction('window.ready', null, { timeout: 60000 });
const shots = spec === 'avatars' ? 'avatars' : JSON.parse(fs.readFileSync(spec));
await p.evaluate(([s, w, h, c]) => window.draw(s, w, h, c), [shots, +W, +H, +cols]);
await p.locator('#sheet').screenshot({ path: out, type: 'jpeg', quality: 88 });
await b.close(); srv.close();
