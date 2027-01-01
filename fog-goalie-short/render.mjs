// Render the fog short frame-by-frame with headless Chromium.
// Serves the whole repo so the scene can reuse ../soccer-short/scene (world, physics, fonts, three.js).
//   node render.mjs stills 1.2,5.0,12.3 [outDir]     -> PNG test frames
//   node render.mjs video out.mp4 [fromFrame] [toFrame] -> H.264 video (no audio)
//   node render.mjs cover cover.jpg                    -> the cover image
//   node render.mjs eval "<js expression>"                -> print a value from the page (debugging)
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright'); // pre-installed globally
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.dirname(HERE);
const FPS = 30;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.otf': 'font/otf' };

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
      if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

async function openPage(port) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error('[page]', m.text()); });
  page.on('pageerror', (e) => { console.error('[pageerror]', e.message, (e.stack ?? '').split('\n').slice(0, 4).join(' | ')); process.exit(1); }); // stop at once, don't wait
  await page.goto(`http://127.0.0.1:${port}/${path.basename(HERE)}/${process.env.PAGE || 'scene/index.html'}${process.env.BLUR === '0' ? '?blur=0' : ''}`);
  await page.waitForFunction(() => window.READY === true, null, { timeout: 180000 });
  return { browser, page };
}

const [mode, arg, a3, a4] = process.argv.slice(2);
const srv = await serve();
const port = srv.address().port;
const { browser, page } = await openPage(port);
const duration = await page.evaluate(() => window.TIMELINE?.duration ?? 0);

if (mode === 'events') {
  const ev = await page.evaluate(() => window.EVENTS);
  fs.writeFileSync(path.join(HERE, 'build', 'events.json'), JSON.stringify(ev, null, 1));
  console.log(ev);
} else if (mode === 'cover') {
  await page.evaluate(() => window.renderCover());
  await page.screenshot({ path: arg, type: 'jpeg', quality: 92 });
} else if (mode === 'eval') {
  console.log(JSON.stringify(await page.evaluate(arg), null, 1));
} else if (mode === 'stills') {
  const out = a3 || path.join(HERE, 'build', 'stills');
  fs.mkdirSync(out, { recursive: true });
  for (const t of arg.split(',').map(Number)) {
    const t0 = Date.now();
    const shot = await page.evaluate((t) => window.renderFrame(t), t);
    const file = path.join(out, `t${t.toFixed(2).padStart(6, '0')}_${shot}.png`);
    await page.screenshot({ path: file });
    console.log(file, `${Date.now() - t0}ms`);
  }
} else if (mode === 'video') {
  const total = Math.ceil(duration * FPS);
  const from = Number(a3 ?? 0), to = Math.min(Number(a4 ?? total), total);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-f', 'mp4', arg + '.part'], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now();
  for (let f = from; f < to; f++) {
    await page.evaluate((t) => window.renderFrame(t), f / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if ((f - from) % 60 === 0) console.log(`frame ${f}/${to}  ${((Date.now() - t0) / 1000 / Math.max(1, f - from + 1)).toFixed(2)} s/frame`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  fs.renameSync(arg + '.part', arg); // only complete files get the final name
  console.log('done', arg, ((Date.now() - t0) / 1000).toFixed(0), 's');
}
await browser.close();
srv.close();
