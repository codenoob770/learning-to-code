// "This goalie guarded his goal for fifteen minutes, but the game was already over!" The true story of Sam Bartram, Christmas Day 1937.
// A 3D explainer short, rendered frame by frame. The people come from ../../soccer-short/scene/athlete.js (dressed in cast.js), the places
// from sets.js and the things from props.js. Everybody is a friendly cartoon stand-in; the scenes are illustrations.
import * as THREE from 'three';
import { RoomEnvironment } from '/soccer-short/node_modules/three/examples/jsm/environments/RoomEnvironment.js';
import { applyPose, mixPose, POSES, runPose, faceAngle, rng, makeBall, makeGoal } from '/soccer-short/scene/world.js';
import { setFace, WIND, GRIP } from '/soccer-short/scene/athlete.js';
import { makeMob, POSE } from '/red-cards-short/scene/mob.js';
import { CAST, bronze } from './cast.js';
import { makeGround, makeRoom, makePlaza, GZ, FOG, PH, SK } from './sets.js';
import * as P from './props.js';

const W = 1080, H = 1920;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, f) => a + (b - a) * f;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const easeOut3 = (x) => 1 - Math.pow(1 - clamp(x), 3);
const vlerp = (a, b, f) => a.clone().lerp(b, f);
const pop = (t, t0, d = 0.18) => (t < t0 ? 0 : t > t0 + d ? 1 : easeOutBack((t - t0) / d));
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// monotone cubic interpolation: maps narration time -> action time for smooth slow-mo ramps
function monotone(xs, ys) {
  const n = xs.length, d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0] + m[0] * (x - xs[0]);
    if (x >= xs[n - 1]) return ys[n - 1] + m[n - 1] * (x - xs[n - 1]);
    let i = 0; while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

// ---------------------------------------------------------------- setup
const bgc = document.getElementById('bg'), glc = document.getElementById('gl'), fxc = document.getElementById('fx');
const bg = bgc.getContext('2d'), fx = fxc.getContext('2d');
const renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.98;
renderer.outputColorSpace = THREE.SRGBColorSpace;

await document.fonts.load('900 80px InterB');
await document.fonts.load('800 40px InterX');
const TL = await (await fetch('../build/timeline.json')).json();
const SEG = Object.fromEntries(TL.segments.map((s) => [s.id, s]));
const wordT = (segId, word, nth = 0, edge = 's') => {
  const ws = SEG[segId].words.filter((w) => w.w.toLowerCase().replace(/[^a-z0-9-]/g, '') === word);
  if (!ws.length) throw new Error(`no word "${word}" in ${segId}`);
  return ws[Math.min(nth, ws.length - 1)][edge];
};
const cut = (a, b) => (SEG[a].end + SEG[b].start) / 2;
const SEGS = TL.segments.map((s) => s.id);
const SHOT_LIST = SEGS.map((id, i) => ({
  id, t0: i === 0 ? 0 : cut(SEGS[i - 1], id), t1: i === SEGS.length - 1 ? TL.duration + 1 : cut(id, SEGS[i + 1]),
}));
const ORDER = SHOT_LIST.map((s) => s.id);
const SH = Object.fromEntries(SHOT_LIST.map((s) => [s.id, s]));
// ---------------------------------------------------------------- people
function lookAt(h, pose, target, k = 1) {
  const hp = h.holder.position, yaw = h.root.rotation.y;
  const d = clamp(wrapA(faceAngle(target.x - hp.x, target.z - hp.z) - yaw), -1.5, 1.5) * k;
  pose.headY = clamp(d * 0.7, -1.0, 1.0);
  pose.torsoY = (pose.torsoY ?? 0) + clamp(d * 0.3, -0.45, 0.45);
  return pose;
}
function standAt(h, x, z, yaw, pose = POSES.stand, look = null) {
  h.holder.visible = true;
  h.holder.position.set(x, 0, z); h.holder.rotation.set(0, 0, 0); h.root.rotation.set(0, yaw, 0);
  const p = { ...pose };
  if (look) lookAt(h, p, look);
  applyPose(h, p);
}
const facing = (x, z, tx, tz) => faceAngle(tx - x, tz - z);
// ---------------------------------------------------------------- 2D helpers
function project(v) {
  const p = v.clone().project(camera);
  return { x: (p.x * 0.5 + 0.5) * W, y: (-p.y * 0.5 + 0.5) * H, z: p.z, behind: p.z > 1 };
}
function label(ctx, text, x, y, o = {}) {
  const size = o.size ?? 56;
  ctx.save();
  ctx.translate(x, y);
  if (o.rot) ctx.rotate(o.rot);
  if (o.scale !== undefined) ctx.scale(o.scale, o.scale);
  ctx.globalAlpha = o.alpha ?? 1;
  ctx.font = `${o.weight ?? 900} ${size}px ${o.font ?? 'InterB'}, sans-serif`;
  ctx.textAlign = o.align ?? 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  const lines = String(text).split('\n');
  lines.forEach((ln, i) => {
    const yy = (i - (lines.length - 1) / 2) * size * 1.05;
    if (o.glow) { ctx.shadowColor = o.glow; ctx.shadowBlur = 30; }
    ctx.strokeStyle = o.stroke ?? '#000';
    ctx.lineWidth = o.strokeW ?? size * 0.2;
    ctx.strokeText(ln, 0, yy);
    ctx.shadowBlur = 0;
    ctx.fillStyle = o.color ?? '#fff';
    ctx.fillText(ln, 0, yy);
  });
  ctx.restore();
}
function arrow(ctx, x0, y0, x1, y1, o = {}) {
  const w = o.width ?? 14, hd = o.head ?? w * 2.6;
  const a = Math.atan2(y1 - y0, x1 - x0);
  ctx.save();
  ctx.globalAlpha = o.alpha ?? 1;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const path = () => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - Math.cos(a) * hd * 0.6, y1 - Math.sin(a) * hd * 0.6); };
  const head = () => {
    ctx.beginPath(); ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - Math.cos(a - 0.5) * hd, y1 - Math.sin(a - 0.5) * hd);
    ctx.lineTo(x1 - Math.cos(a + 0.5) * hd, y1 - Math.sin(a + 0.5) * hd); ctx.closePath();
  };
  ctx.strokeStyle = '#000'; ctx.lineWidth = w + 10; path(); ctx.stroke();
  ctx.fillStyle = '#000'; ctx.lineWidth = 10; head(); ctx.stroke(); ctx.fill();
  ctx.strokeStyle = o.color ?? '#fff'; ctx.lineWidth = w; path(); ctx.stroke();
  ctx.fillStyle = o.color ?? '#fff'; head(); ctx.fill();
  ctx.restore();
}
function pill(ctx, text, x, y, o = {}) {
  const size = o.size ?? 40;
  ctx.save();
  ctx.globalAlpha = o.alpha ?? 1;
  ctx.translate(x, y); if (o.scale !== undefined) ctx.scale(o.scale, o.scale);
  ctx.font = `900 ${size}px InterB, sans-serif`;
  const w = ctx.measureText(text).width + size * 1.2, h = size * 1.6;
  ctx.fillStyle = o.bg ?? 'rgba(10,16,30,0.82)';
  ctx.strokeStyle = o.border ?? 'rgba(255,255,255,0.9)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, h / 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = o.color ?? '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, size * 0.04);
  ctx.restore();
}
function ring(ctx, x, y, r, o = {}) {
  ctx.save(); ctx.globalAlpha = o.alpha ?? 1;
  ctx.lineWidth = (o.width ?? 9) + 8; ctx.strokeStyle = '#000';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = o.width ?? 9; ctx.strokeStyle = o.color ?? '#fff';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
// rubber stamp that slams in from big to its size
function stamp(text, x, y, t, t0, o = {}) {
  if (t < t0) return;
  const size = o.size ?? 120, color = o.color ?? '#ff3b30';
  const p = clamp((t - t0) / 0.14);
  const sc = lerp(2.3, 1, easeOut3(p)) * (o.scale ?? 1);
  const shake = p >= 1 ? Math.exp(-(t - t0 - 0.14) * 18) * Math.sin((t - t0) * 90) * 6 : 0;
  fx.save();
  fx.translate(x + shake, y);
  fx.rotate(o.rot ?? -0.1);
  fx.scale(sc, sc);
  fx.globalAlpha = clamp(p * 2.5) * (o.alpha ?? 1);
  fx.font = `900 ${size}px InterB, sans-serif`;
  fx.textAlign = 'center'; fx.textBaseline = 'middle';
  const lines = String(text).split('\n');
  const tw = Math.max(...lines.map((l) => fx.measureText(l).width));
  const bw = tw + size * 0.7, bh = size * (1.05 * lines.length + 0.3);
  fx.shadowColor = 'rgba(0,0,0,0.6)'; fx.shadowBlur = 24; fx.shadowOffsetY = 8;
  fx.fillStyle = o.fill ?? 'rgba(255,255,255,0.94)';
  fx.beginPath(); fx.roundRect(-bw / 2, -bh / 2, bw, bh, size * 0.18); fx.fill();
  fx.shadowColor = 'transparent';
  fx.strokeStyle = color; fx.lineWidth = size * 0.1;
  fx.beginPath(); fx.roundRect(-bw / 2 + size * 0.1, -bh / 2 + size * 0.1, bw - size * 0.2, bh - size * 0.2, size * 0.12); fx.stroke();
  fx.fillStyle = color;
  lines.forEach((l, i) => fx.fillText(l, 0, (i - (lines.length - 1) / 2) * size * 1.05 + size * 0.05));
  fx.restore();
}
// ---------------------------------------------------------------- captions
const CHUNKS = [];
for (const s of TL.segments) {
  let cur = [];
  const flush = () => { if (cur.length) CHUNKS.push({ words: cur, seg: s }); cur = []; };
  s.words.forEach((w) => {
    const len = cur.reduce((a, x) => a + x.w.length + 1, 0) + w.w.length;
    if (cur.length >= 3 || (cur.length && len > 17)) flush();
    cur.push(w);
    if (/[,.?!]$/.test(w.w)) flush();
  });
  flush();
}
CHUNKS.forEach((c) => { c.s = c.words[0].s; });
CHUNKS.forEach((c, i) => {
  const next = CHUNKS[i + 1];
  c.e = next && next.seg === c.seg ? next.s : c.seg.end + 0.25;
});
function drawCaptions(t, y = 1235) {
  const c = CHUNKS.find((k) => t >= k.s - 0.04 && t < k.e);
  if (!c) return;
  const age = t - (c.s - 0.04);
  const sc = age < 0.12 ? lerp(0.8, 1, easeOutBack(age / 0.12)) : 1;
  const size = 88;
  fx.save();
  fx.font = `900 ${size}px InterB, sans-serif`;
  const words = c.words.map((w) => w.w.toUpperCase());
  const space = size * 0.28;
  const widths = words.map((w) => fx.measureText(w).width);
  const total = widths.reduce((a, b) => a + b, 0) + space * (words.length - 1);
  const fit = Math.min(1, 880 / total);
  fx.translate(W / 2, y); fx.scale(sc * fit, sc * fit);
  fx.textBaseline = 'middle'; fx.lineJoin = 'round';
  let x = -total / 2;
  words.forEach((w, i) => {
    const active = t >= c.words[i].s - 0.03 && (i === words.length - 1 || t < c.words[i + 1].s - 0.03);
    fx.shadowColor = 'rgba(0,0,0,0.55)'; fx.shadowBlur = 18; fx.shadowOffsetY = 6;
    fx.strokeStyle = '#000'; fx.lineWidth = 20; fx.strokeText(w, x, 0);
    fx.shadowColor = 'transparent';
    fx.fillStyle = active ? '#ffd60a' : '#ffffff';
    fx.fillText(w, x, 0);
    x += widths[i] + space;
  });
  fx.restore();
}

// ---------------------------------------------------------------- grain / vignette
const grainTiles = [0, 1, 2, 3].map((k) => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), img = g.createImageData(256, 256), r = rng(300 + k);
  for (let i = 0; i < img.data.length; i += 4) { const v = r() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0); return c;
});
function vignette(strength = 0.45) {
  const g = fx.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, H * 0.62);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${strength})`);
  fx.fillStyle = g; fx.fillRect(0, 0, W, H);
}
function grain(frame, alpha) {
  fx.save(); fx.globalAlpha = alpha; fx.globalCompositeOperation = 'overlay';
  const tile = grainTiles[frame % 4], r = rng(frame * 13 + 1);
  const ox = Math.floor(r() * 256), oy = Math.floor(r() * 256);
  for (let y = -oy; y < H; y += 256) for (let x = -ox; x < W; x += 256) fx.drawImage(tile, x, y);
  fx.restore();
}
function cam(pos, look, fov = 60, near = 0.05) {
  camera.fov = fov; camera.near = near; camera.up.set(0, 1, 0);
  camera.position.copy(pos); camera.lookAt(look);
  camera.updateProjectionMatrix();
}
function shake(t, t0, amp = 0.012) {
  if (t < t0) return;
  const k = Math.exp(-(t - t0) * 9);
  camera.rotation.z += amp * k * Math.sin((t - t0) * 70);
  camera.rotation.x += amp * 0.6 * k * Math.sin((t - t0) * 53 + 1);
}
const RM = new THREE.Matrix4(), RE = new THREE.Euler(), RV = new THREE.Vector3();
function reach(h, p, i, target, guess = [1, 0, 0.8]) {
  applyPose(h, p); h.holder.updateMatrixWorld(true); const s = i ? 1 : -1, loc = h.torso.worldToLocal(target.clone()).sub(V(s * 0.19, 0.48, 0)), R = new THREE.Matrix4();
  const err = ([a, z, e]) => { R.makeRotationFromEuler(RE.set(a, 0, z, 'XYZ')); RM.makeRotationX(e); RV.set(0, -0.285, 0).applyMatrix4(RM); RV.y -= 0.29; RV.applyMatrix4(R); return RV.distanceToSquared(loc) + 0.0004 * (z * z) + (e < 0.03 ? 1 : 0) + (e > 2.5 ? 1 : 0); };
  let q = guess.slice(), best = err(q), st = 0.4; while (st > 0.004) { let ok = false; for (let k = 0; k < 3; k++) for (const d of [st, -st]) { const n = q.slice(); n[k] += d; const v = err(n); if (v < best) { best = v; q = n; ok = true; } } if (!ok) st *= 0.55; }
  const set = (k, v) => { p[k] = (p[k] ?? [0, 0]).slice(); p[k][i] = v; }; set('shX', q[0]); set('shZ', q[1]); set('elX', q[2]); return p;
}
function bubble(text, x, y, s, o = {}) {
  if (s <= 0.01) return; const size = o.size ?? 84;
  fx.save(); fx.translate(x, y); fx.scale(s, s); fx.rotate(o.rot ?? 0); fx.font = `900 ${size}px InterB, sans-serif`;
  const w = fx.measureText(text).width + size * 1.0, h = size * 1.75, dx = (o.tx ?? x) - x, dy = (o.ty ?? y + 200) - y;
  const path = () => { fx.beginPath(); fx.roundRect(-w / 2, -h / 2, w, h, h * 0.42); }, tail = () => { const a = clamp(dx * 0.35, -w * 0.3, w * 0.3); fx.beginPath(); fx.moveTo(a - 34, h / 2 - 12); fx.lineTo(dx, dy); fx.lineTo(a + 34, h / 2 - 12); fx.closePath(); };
  fx.shadowColor = 'rgba(0,0,0,0.45)'; fx.shadowBlur = 24; fx.shadowOffsetY = 8; fx.lineJoin = 'round'; fx.strokeStyle = '#0b1120'; fx.lineWidth = 16; path(); fx.stroke(); tail(); fx.stroke(); fx.shadowColor = 'transparent'; fx.fillStyle = '#fff'; path(); fx.fill(); tail(); fx.fill();
  fx.fillStyle = o.color ?? '#0b1120'; fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.fillText(text, 0, size * 0.05); fx.restore();
}
function rays(c, t, k, r1 = 1050) { if (k <= 0) return; fx.save(); fx.translate(c.x, c.y); fx.globalCompositeOperation = 'screen'; fx.globalAlpha = k; for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + t * 0.35, g = fx.createRadialGradient(0, 0, 90, 0, 0, r1); g.addColorStop(0, 'rgba(255,226,130,0.95)'); g.addColorStop(1, 'rgba(255,214,110,0)'); fx.fillStyle = g; fx.beginPath(); fx.moveTo(0, 0); fx.arc(0, 0, r1, a, a + 0.2); fx.closePath(); fx.fill(); } fx.restore(); }
function sparkle(x, y, r, a = 1, rot = 0) { if (r < 1) return; fx.save(); fx.translate(x, y); fx.rotate(rot); fx.globalAlpha = a; fx.fillStyle = '#fffbe2'; fx.shadowColor = '#ffd23c'; fx.shadowBlur = 26; fx.beginPath(); for (let i = 0; i < 8; i++) { const q = i % 2 ? r * 0.16 : r, b = i * Math.PI / 4; fx.lineTo(Math.cos(b) * q, Math.sin(b) * q); } fx.closePath(); fx.fill(); fx.restore(); }
function flash(t, t0, k = 0.9, d = 0.22) { if (t >= t0 && t < t0 + d) { fx.fillStyle = `rgba(255,255,255,${k * (1 - (t - t0) / d) ** 1.5})`; fx.fillRect(0, 0, W, H); } }
function lines(cx, cy, r0, r1, n, a, t) { fx.save(); fx.strokeStyle = `rgba(255,255,255,${a})`; fx.lineCap = 'round'; const q = rng(Math.floor(t * 15) + 3); for (let i = 0; i < n; i++) { const b = (i + q()) / n * Math.PI * 2, u = r0 + q() * 120; fx.lineWidth = 4 + 9 * q(); fx.beginPath(); fx.moveTo(cx + Math.cos(b) * u, cy + Math.sin(b) * u); fx.lineTo(cx + Math.cos(b) * r1, cy + Math.sin(b) * r1); fx.stroke(); } fx.restore(); }
// ---------------------------------------------------------------- three places: the ground, the dressing room and the statue
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(60, W / H, 0.05, 900);
const lazy = (f) => { let v; return () => (v ??= f()); }; // places are only built when a shot needs them
const ground = lazy(() => makeGround(renderer, env)), room = lazy(() => makeRoom(env, renderer)), plaza = lazy(() => makePlaza(env, renderer));
const { C } = CAST(renderer), mob = lazy(() => makeMob(renderer)), THINGS = [];
const thing = (f) => lazy(() => { const o = f(); THINGS.push(o); return o; });
const G = Object.fromEntries(Object.entries({ goal: () => makeGoal(), robin: () => P.makeRobin(), lantern: () => P.makeLantern(P.glowTex('255,232,170', '255,180,80')), whistle: () => P.makeWhistle() }).map(([k, f]) => [k, thing(f)]));
const balls = Array.from({ length: 7 }, () => thing(() => makeBall(renderer)));
const MAPS = [1, 2, 3].map((s) => P.cloudTexture(s)), LUMPS = [4, 5, 6].map((s) => P.cloudTexture(s, 0.34, 1)), FOGC = new THREE.Color(FOG), WISP = new THREE.Color(0xe6ecef);
const puffs = Array.from({ length: 110 }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: MAPS[i % 3], transparent: true, depthWrite: false, opacity: 0, fog: false, toneMapped: false })); s.visible = false; THINGS.push(s); return s; });
const UP = V(0, 1, 0), RND = (() => { const r = rng(77); return Array.from({ length: 400 }, () => [r(), r(), r(), r(), r()]); })();

let cur = null, pn = 0, solidFog = true;
const put = (o) => { if (o.parent !== cur) cur.add(o); o.visible = true; return o; };
const made = { mob: false }, army = (L) => { made.mob = true; put(mob().group); mob().set(L); };
function reset(S) { cur = S; pn = 0; solidFog = true; for (const h of Object.values(C.made)) { h.holder.visible = false; h.holder.rotation.set(0, 0, 0); h.holder.scale.setScalar(1); } for (const [m, k] of DARK) m.material = k; DARK.length = 0; for (const o of THINGS) { o.visible = false; if (!o.isSprite) { o.rotation.set(0, 0, 0); o.scale.setScalar(1); } } if (made.mob) mob().set([]); WIND.k.value = 0; }
// somebody in the fog: one flat dark shape (reset() gives the clothes back)
const DARK = [], SHADE = new THREE.MeshBasicMaterial({ fog: false, toneMapped: false }); function shadow(o, col) { SHADE.color.copy(col); o.traverse((m) => { if (m.isMesh) { DARK.push([m, m.material]); m.material = SHADE; } }); }
function person(h, x, y, z, yaw, p, f = {}) { put(h.holder); h.holder.position.set(x, y, z); h.root.rotation.set(0, yaw, 0); applyPose(h, p); setFace(h, f); h.holder.updateMatrixWorld(true); return h; }
const hand = (h, i) => { h.holder.updateMatrixWorld(true); return (i ? h.handR : h.handL).getWorldPosition(V()); }, headAt = (h, x = 0, y = 0.1, z = 0) => { h.holder.updateMatrixWorld(true); return h.head.localToWorld(V(x, y, z)); };

// ---- fog. puff(): one lump. wisps(): soft lumps that drift slowly across the picture round one spot
function puff(p, size, op, col = WISP, rot = 0, maps = MAPS) { if (op <= 0.004 || pn >= puffs.length) return; const s = put(puffs[pn++]); s.material.map = maps[pn % 3]; s.material.depthTest = solidFog; s.position.copy(p); s.scale.set(size, size * 0.82, 1); s.material.opacity = op; s.material.color.copy(col); s.material.rotation = rot; }
function wisps(t, [x, y, z], [w, h, d], n, size, op, seed = 0, sp = 0.35) { for (let i = 0; i < n; i++) { const [a, b, c, e, f] = RND[(i + seed) % 400], u = (((a + t * sp * (0.5 + e) / w) % 1) + 1) % 1; puff(V(x + (u - 0.5) * w, y + b * h, z + (c - 0.5) * d), size * (0.7 + 0.7 * f), op * Math.sin(Math.PI * u) ** 0.7 * (0.6 + 0.4 * Math.sin(t * 0.7 + i * 2)), WISP, (f - 0.5) * 1.2 + 0.05 * t * (e - 0.5)); } }
const crowd = (t, k) => { const N = ground(); N.joy.t.value = t; N.joy.k.value = k; for (const c of N.crowd) c.visible = k >= 0; }; // k < 0: everybody has gone home
function field(dens, r = [0, GZ - 2, 4], col = FOG) { const N = ground(); reset(N.S); N.tunnel.visible = false; N.dens(dens, col); N.focus(...r); const g = put(G.goal()); g.position.set(0, 0, GZ); g.rotation.y = Math.PI; return N; }

// ---- poses and faces
const READY = { hipX: [0.36, 0.36], knee: [-0.7, -0.7], hipZ: [-0.18, 0.18], torsoX: -0.25, headX: 0.2, shX: [0.72, 0.72], shZ: [-0.62, 0.62], elX: [0.55, 0.55] }, READYF = { brow: -0.4, smile: 0.2 };
const DEEP = { hipX: [0.75, 0.75], knee: [-1.3, -1.3], hipZ: [-0.3, 0.3], torsoX: -0.42, headX: 0.38, shX: [0.85, 0.85], shZ: [-0.85, 0.85], elX: [0.6, 0.6] };
const talk = (t, k = 1) => 0.12 + k * 0.6 * Math.abs(Math.sin(t * 11.5)) * (0.6 + 0.4 * Math.sin(t * 5.3)), hop = (t, ph, k = 0.16) => k * Math.abs(Math.sin(t * 7.5 + ph));
const cheer = (t, ph) => ({ ...POSES.stand, shX: [2.65 + 0.2 * Math.sin(t * 9 + ph), 2.7 - 0.2 * Math.sin(t * 9 + ph)], shZ: [-0.32, 0.32], elX: [0.35, 0.35], headX: 0.08 });
function robinOn(h, t, o = {}) { const b = put(G.robin()); b.position.copy(headAt(h, 0, 0.292, 0.012)); b.rotation.set(0, o.yaw ?? 0.35 * Math.sin(t * 2.3), 0); b.scale.setScalar(1.25); b.userData.flap(0, 0); return b; }
function robinFly(from, to, u, t, yaw = 0) { const b = put(G.robin()), k = easeOut3(u); b.position.copy(vlerp(from, to, k)).add(V(0, 0.18 * Math.sin(Math.PI * k), 0)); b.rotation.set(0, yaw, 0); b.scale.setScalar(1.25); b.userData.flap(u < 0.97 ? 0.9 * Math.sin(t * 46) : 0, u < 0.97 ? 1 : 0); return b; }
const T_END = TL.duration, SZ = GZ - 0.9; // where Sam stands

// ---- drawn on top
function clock(min, s, o = {}) { // the stopwatch at the top: how long he has been alone
  if (s <= 0) return; const m = Math.floor(min + 1e-6), sec = Math.floor((min - m) * 60 + 1e-6), txt = `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`; fx.save(); fx.translate(W / 2, o.y ?? 300); fx.scale(s, s); fx.shadowColor = 'rgba(0,0,0,0.45)'; fx.shadowBlur = 28; fx.shadowOffsetY = 8;
  fx.fillStyle = '#12141c'; fx.beginPath(); fx.roundRect(-300, -108, 600, 216, 50); fx.fill(); fx.shadowColor = 'transparent'; fx.lineWidth = 9; fx.strokeStyle = o.hot ? '#ffd60a' : '#ffffff'; fx.stroke(); fx.fillStyle = o.hot ? '#ffd60a' : '#ffffff'; fx.font = '900 168px InterB, sans-serif'; fx.textAlign = 'center'; fx.textBaseline = 'middle'; for (let i = 0; i < 5; i++) fx.fillText(txt[i], [-203, -92, 0, 92, 203][i], i === 2 ? -6 : 10);
  fx.font = '900 46px InterB, sans-serif'; const tw = fx.measureText('ALL ALONE').width; fx.fillStyle = '#d3132a'; fx.beginPath(); fx.roundRect(-tw / 2 - 34, -150, tw + 68, 74, 37); fx.fill(); fx.lineWidth = 6; fx.strokeStyle = '#fff'; fx.stroke(); fx.fillStyle = '#fff'; fx.fillText('ALL ALONE', 0, -111); fx.restore();
}
const veil = (a) => { if (a > 0) { fx.fillStyle = `rgba(222,229,233,${clamp(a)})`; fx.fillRect(0, 0, W, H); } };

// ================================================================= 1. All alone in the fog
const HK = { min: wordT('hook', '15minutes'), end: wordT('hook', '15minutes', 0, 'e'), but: wordT('hook', 'but') - 0.12, over: wordT('hook', 'over') - 0.02 };
const HOOKCAM = [V(0.1, 1.25, -3.75), V(0, 1.1, 0)]; // seen from where he stands; the statue at the end uses the same picture
function alone(t) { // the very first picture; the end flows into it
  field(0.118, [0, SZ, 3]); crowd(t, -1); const m = smooth(0.35, 0.8, t), s = 0.16 * Math.sin((t - 0.35) * 5.4) * m, p = { ...READY, headY: 0.5 * Math.sin(t * 3.1 + 0.0) * smooth(0, 0.5, t) }; p.hipX = [0.36 + 0.08 * m * Math.sin(t * 10.8), 0.36 - 0.08 * m * Math.sin(t * 10.8)]; p.knee = [-0.7 - 0.2 * m * Math.max(0, Math.sin(t * 10.8)), -0.7 - 0.2 * m * Math.max(0, -Math.sin(t * 10.8))];
  person(C.sam, s, 0, SZ, 0, p, { ...READYF, eyeX: 0.75 * Math.sin(t * 3.1) * smooth(0, 0.5, t) }); wisps(t + 40, [0, -0.1, SZ - 1.3], [6, 1.2, 1.6], 12, 1.9, 0.42, 0); wisps(t + 20, [0, 0.2, SZ + 1.6], [8, 2.8, 2], 16, 3.4, 0.62, 30);
  const k = smooth(0, HK.but, t); cam(vlerp(HOOKCAM[0], V(-0.05, 1.28, -3.2), k).add(V(0, 0, SZ)), vlerp(HOOKCAM[1], V(0, 1.18, 0), k).add(V(0, 0, SZ)), 47);
}
const hook = {
  scene(t) {
    if (t < HK.but) return alone(t);
    const N = field(0.0052, [0, GZ - 20, 34]), u = (t - HK.but) / (SH.hook.t1 - HK.but), k = easeOut3(u * 1.15), s = Math.sin((t - HK.but) * 6); crowd(t, -1); void N; person(C.sam, 0.4 * s, 0, SZ, 0, { ...READY, hipX: [0.36 + 0.1 * s, 0.36 - 0.1 * s] }, READYF);
    solidFog = false; // from high up the fog lies over everything
    for (let i = 0; i < 105; i++) { const [a, b, c, e, f] = RND[i], x = (a - 0.5) * 100 + t * 1.2 * (0.5 + e), z = -14 + b * 140, near = Math.hypot(x / 1.3, z - (SZ - 3)); puff(V(x, 1.5 + 4 * c, z), 19 + 13 * f, smooth(6, 20, near) * (0.75 + 0.25 * e), WISP, f * 6); }
    cam(vlerp(V(0, 6, SZ - 16), V(0, 30, SZ - 44), k), vlerp(V(0, 0.8, SZ), V(0, 0, SZ - 8.5), k), 40);
  },
  over(t) {
    if (t < HK.but) return clock(15 * clamp((t - 0.12) / (HK.end - 0.27)) ** 1.35, 1 + 0.16 * Math.exp(-Math.max(0, t - HK.end + 0.15) * 12) * (t > HK.end - 0.15 ? 1 : 0), { hot: t > HK.end - 0.15 });
    const p = project(V(0, 2.4, SZ)), a = pop(t, HK.but + 0.32, 0.16); if (a > 0) { arrow(fx, p.x, p.y - 210, p.x, p.y - 26 + 8 * Math.sin(t * 11), { width: 22, color: '#ffd60a', alpha: a }); label(fx, 'SAM', p.x, p.y - 262, { size: 100, color: '#ffd60a', scale: a }); }
    stamp('GAME OVER', W / 2, 985, t, HK.over, { size: 142, color: '#d3132a', rot: -0.07 }); flash(t, HK.but, 0.35, 0.12);
  },
};

// ================================================================= 2. Christmas Day 1937: a giant fog rolls in
const RO = { fog: wordT('roll', 'a') - 0.12, giant: wordT('roll', 'giant'), roll: wordT('roll', 'rolled') };
const GAME = Array.from({ length: 18 }, (_, i) => { const [a, b, c] = RND[i + 100]; return { id: i * 3 + 1, team: i % 2, x: (a - 0.5) * 34, z: 6 + b * 26, ph: c * 6.3 }; });
const KIT = [{ shirt: 0xcf1a2b, shorts: 0xf6f4ee }, { shirt: 0x1f56c4, shorts: 0xf6f4ee }];
const roll = {
  scene(t) {
    const z0 = 60;
    if (t < RO.fog) { // the game: a dribble straight at us
      field(0.007, [0, z0, 6], 0xa9bccb); crowd(t, 0.5); const u = t - SH.roll.t0, z = z0 + 5.4 - 4.3 * u, ph = t * 14.5; person(C.r1, 0.32, 0, z, 0, { ...runPose(ph), headX: 0.05 }, { smile: 0.7, open: 0.4, brow: 0.3 }); person(C.b1, -0.62, 0, z + 1.35, 0.12, runPose(ph + 2.2), { brow: -0.8, open: 0.5, smile: -0.2 }); person(C.r2, 1.7, 0, z + 3.4, 0, runPose(ph + 4), { open: 0.5, smile: 0.5 }); person(C.b2, -1.9, 0, z + 3.8, 0, runPose(ph + 1), { brow: -0.4, open: 0.3 });
      const b = put(balls[0]()); b.position.set(0.12, 0.11, z - 0.75 - 0.22 * Math.sin(ph)); b.userData.mesh.rotation.set(-t * 16, 0, 0); army(GAME.map((g) => ({ id: g.id, ...KIT[g.team], x: g.x, z: z + 7 + g.z, yaw: 0.2 * Math.sin(g.ph), pose: POSE.run(ph + g.ph) }))); cam(V(0.15, 0.85 + 0.15 * u, z - 3.9 - 0.2 * u), V(0, 1.22, z), 47); ground().focus(0, z + 1, 6); wisps(t, [0, 0, z + 9], [30, 3, 8], 8, 8, 0.12, 60, 2); return;
    }
    // everybody turns round: behind the far stand something very big is coming (we look towards -z now)
    const u = t - RO.fog, D = SH.roll.t1 - RO.fog, k = clamp(u / D), zc = 78; field(0.0026, [0, zc - 6, 16], 0x8fa8bc); crowd(t, 0.12); const back = [['r1', 0.62, zc - 5.0, 0.2], ['b1', -0.6, zc - 5.4, -0.12], ['r2', 1.75, zc - 7.2, 0.1], ['b2', -1.8, zc - 7.6, -0.2]];
    for (const [n, x, z, y] of back) { const lean = 0.12 * smooth(RO.giant, RO.giant + 0.3, t); person(C[n], x, hop(t, x * 3, 0.03), z, y, { ...POSES.stand, torsoX: lean, headX: 0.12 + lean, shX: [0.3, 0.3], shZ: [-0.5 - lean * 2, 0.5 + lean * 2], elX: [0.6, 0.6] }, { open: 0.8, wide: 0.8, brow: 1 }); }
    army(GAME.map((g) => ({ id: g.id, ...KIT[g.team], x: g.x * 1.1, z: 26 + g.z * 0.9, yaw: 0.3 * Math.sin(g.ph), pose: POSE.shock })));
    const zf = lerp(-30, 60, k ** 1.7), N2 = 104; // the front of the fog: a big wave that tumbles over the stand
    for (let i = 0; i < N2; i++) { const [a, , c, e, f] = RND[i + 150], row = i % 6, h = [1, 6, 12, 18, 24, 30][row] * (0.85 + 0.3 * a), hang = 11 * Math.sin((h / 34) * Math.PI), tw = t * 1.9 + e * 6.3, x = (((i * 0.618) % 1) - 0.5) * 92 + 2 * Math.sin(tw), z = zf - row * 1.2 + hang - 13 * c + 2 * Math.cos(tw), sh = 0.7 + 0.3 * clamp(h / 30) + 0.06 * (f - 0.5); puff(V(x, h * lerp(0.8, 1.05, k) + 1.2 * Math.sin(tw), z), 12 + 7 * f, 1, new THREE.Color(0.95 * sh, 0.965 * sh, 0.99 * sh), 0.35 * Math.sin(tw), LUMPS); }
    cam(vlerp(V(0.2, 1.1, zc), V(0, 1.25, zc - 0.7), k), vlerp(V(0, 4.6, zc - 30), V(0, 6.2, zc - 30), smooth(0, 0.7, u)), 52); for (let i = 0; i < 6; i++) shake(t, RO.giant + 0.2 * i, 0.004); ground().focus(0, zc - 8, 14);
  },
  over(t) {
    if (t < RO.fog) { const s = pop(t, SH.roll.t0 + 0.12, 0.18), y = 300; if (s > 0) { fx.save(); fx.translate(W / 2, y); fx.scale(s, s); fx.rotate(-0.03); fx.shadowColor = 'rgba(0,0,0,0.45)'; fx.shadowBlur = 26; fx.shadowOffsetY = 8; fx.fillStyle = '#fffdf6'; fx.beginPath(); fx.roundRect(-290, -170, 580, 340, 34); fx.fill(); fx.shadowColor = 'transparent'; fx.save(); fx.clip(); fx.fillStyle = '#c8202e'; fx.fillRect(-290, -170, 580, 110); fx.restore(); fx.fillStyle = '#fff'; fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.font = '900 66px InterB, sans-serif'; fx.fillText('CHRISTMAS DAY', 0, -112, 540); fx.fillStyle = '#15171d'; fx.font = '900 190px InterB, sans-serif'; fx.fillText('1937', 0, 62); fx.restore(); } }
    else { flash(t, RO.fog, 0.3, 0.12); veil(smooth(SH.roll.t1 - 0.42, SH.roll.t1 - 0.03, t)); }
  },
};

// ================================================================= 3. The ref stops the game, everybody goes in
const ST = { ref: wordT('stop', 'ref'), whistle: wordT('stop', 'stopped') - 0.08, all: wordT('stop', 'and') - 0.06, go: wordT('stop', 'everybody'), shut: wordT('stop', 'inside') + 0.12 };
const stop = {
  scene(t) {
    if (t < ST.all) {
      const z = 60; field(0.115, [0, z, 3]); crowd(t, -1); const h = C.ref, up = smooth(ST.ref - 0.1, ST.whistle, t), bl = t > ST.whistle, w = bl ? 0.02 * Math.sin(t * 60) : 0, p = { ...POSES.stand, torsoX: 0.05 * up, headX: 0.06 + 0.04 * up, shX: [0.1, lerp(0.3, 2.95, up)], shZ: [-0.14, 0.12], elX: [0.3, 0.12] }; person(h, 0, 0, z, 0, p, { pucker: bl ? 1 : 0, open: 0, brow: bl ? 0.6 : 0, smile: 0 }); const m = headAt(h, 0, 0.045, -0.142); reach(h, p, 0, m.clone().add(V(0.0, -0.1, -0.035)), [1.9, 0.2, 2.2]); person(h, 0, 0, z, 0, p, { pucker: bl ? 1 : 0.4, brow: bl ? 0.8 : 0, smile: 0, wide: bl ? 0.4 : 0 }); const q = put(G.whistle()); q.position.copy(headAt(h, 0, 0.045, -0.15)).add(V(0, w * 0.1, 0)); q.scale.setScalar(1.7);
      army([[-2.6, 5, 0, 2], [2.4, 4.4, 1, 5], [3.6, 7.5, 0, 8], [-3.9, 8, 1, 11], [0.9, 9, 0, 14]].map(([x, dz, tm, id]) => ({ id, ...KIT[tm], x, z: z + dz, yaw: x * 0.05, pose: bl ? POSE.shrug : POSE.run(t * 9 + id) }))); wisps(t + 9, [0, 0.2, z - 1.2], [6, 1.8, 2], 9, 2.3, 0.32, 12, 0.6); wisps(t, [0, 0.5, z + 2.4], [10, 2.6, 3], 10, 4, 0.45, 50, 0.6);
      cam(vlerp(V(0.35, 1.3, z - 2.9), V(0.1, 1.42, z - 2.35), smooth(SH.stop.t0, ST.all, t)), V(0, 1.45, z), 47); return;
    }
    const N = field(0.07, [0, 46, 7]), T = N.tunnel, zt = 50; crowd(t, -1); N.S.traverse; T.visible = true; T.position.set(0, 0, zt); T.userData.open(1 - smooth(ST.shut, ST.shut + 0.2, t)); T.userData.glow.material.opacity = 0.16 * (1 - 0.8 * smooth(ST.shut, ST.shut + 0.2, t));
    const u = t - ST.all, L = [['r1', 0.35, 1.6, 0.0], ['b1', -0.4, 2.6, 0.4], ['r2', 0.42, 3.9, 1.2], ['b2', -0.32, 5.0, 2.0], ['ref', 0.12, 6.2, 2.8]]; // they trot off into the warm light, hugging themselves
    for (const [n, x, d, ph] of L) { const v = 5.6, z = zt - d + v * u, q = runPose(t * 13 + ph); if (z > zt + 1.9) continue; const nx = x * lerp(2.2, 0.9, clamp(1 - (zt - z) / 6)); person(C[n], nx, 0, z, Math.PI, { ...q, torsoX: -0.3, headX: -0.1, shX: [0.75, 0.75], shZ: [0.35, -0.35], elX: [1.7, 1.7] }, {}); }
    wisps(t + 4, [0, -0.1, zt - 3.0], [11, 1.3, 4], 20, 3.0, 0.5, 80, 0.8); cam(vlerp(V(0.3, 1.9, zt - 9.6), V(0, 1.7, zt - 7.6), smooth(ST.all, SH.stop.t1, t)), V(0, 1.75, zt), 47); shake(t, ST.shut + 0.18, 0.016);
  },
  over(t) {
    if (t < ST.all) { veil(1 - smooth(SH.stop.t0, SH.stop.t0 + 0.34, t)); const u = t - ST.whistle; if (u > 0) { const s = pop(t, ST.whistle, 0.12) * (1 + 0.03 * Math.sin(t * 50)); label(fx, 'FWEEEET!', W / 2, 330, { size: 170, color: '#ffd60a', scale: s, rot: -0.05, strokeW: 30 }); const m = project(headAt(C.ref, 0, 0.045, -0.2)); for (let i = 0; i < 3; i++) { const q = (u * 2.2 + i / 3) % 1; ring(fx, m.x, m.y, 170 + 300 * q, { alpha: 0.75 * (1 - q) * clamp(u * 8), width: 10 }); } } }
    else { flash(t, ST.all, 0.3, 0.12); const s = pop(t, ST.shut + 0.18, 0.12); if (s > 0) label(fx, 'SLAM!', W / 2, 420, { size: 170, color: '#fff', scale: s, rot: 0.05, strokeW: 30 }); }
  },
};

// ================================================================= 4. Everybody, except Sam
const SA = { ex: wordT('sam', 'except') - 0.05, name: wordT('sam', 'sam') - 0.04, he: wordT('sam', 'he') - 0.12, heard: wordT('sam', 'heard'), whistle: wordT('sam', 'whistle') - 0.05 };
const sam = {
  scene(t) {
    const h = C.sam, w = t * 6.2, p = { ...READY, torsoZ: 0.05 * Math.sin(w), headY: 0.25 * Math.sin(t * 2.2) };
    if (t < SA.he) { field(0.092, [0, SZ, 3]); crowd(t, 0.6); const y = 0.02 * Math.abs(Math.sin(w)); person(h, 0.12 * Math.sin(w / 2), y, SZ, 0, p, { smile: 0.6, brow: 0.3 }); const k = smooth(SA.ex, SA.name + 0.06, t) , e = k; cam(vlerp(V(0.2, 1.6, SZ - 7.2), V(0.02, 1.45, SZ - 2.35), e), vlerp(V(0, 1.2, SZ), V(0, 1.36, SZ), e), 45); wisps(t + 11, [0, 0, SZ - 1.0], [6, 1.1, 1.6], 8, 1.9, 0.26, 20); wisps(t + 30, [0, 0.4, SZ + 1.8], [9, 2.4, 1.6], 8, 3.2, 0.34, 44); return; }
    field(0.062, [0, SZ, 3]); crowd(t, 1); const b = 0.04 * Math.sin(t * 9.4); person(h, 0, 0, SZ, 0.42, { ...POSES.stand, hipX: [0.2, 0.2], knee: [-0.4, -0.4], torsoX: -0.1, torsoZ: b, headX: 0.1, headY: -0.2 + 0.08 * Math.sin(t * 4.7), shX: [0.85, 0.85], shZ: [0.12, -0.12], elX: [1.75 + 0.25 * Math.sin(t * 9.4), 1.75 - 0.25 * Math.sin(t * 9.4)] }, { smile: 0.9, brow: 0.7, blink: (t - SA.he) % 0.94 > 0.84 ? 1 : 0, eyeX: 0.5 * Math.sin(t * 2.4) });
    cam(vlerp(V(0.75, 1.58, SZ - 1.75), V(0.6, 1.6, SZ - 1.45), smooth(SA.he, SH.sam.t1, t)), V(0.0, 1.5, SZ + 0.1), 47); wisps(t + 11, [0, 0, SZ - 0.5], [5, 0.9, 1.0], 6, 1.4, 0.2, 20); wisps(t + 31, [0, 0.3, SZ + 2], [8, 2, 1.6], 5, 2.8, 0.22, 44);
  },
  over(t) {
    if (t < SA.he) { const s = pop(t, SA.name, 0.16); if (s > 0) { pill(fx, 'SAM BARTRAM', W / 2, 318, { size: 92, scale: s, bg: 'rgba(35,145,76,0.97)' }); pill(fx, "CHARLTON'S GOALIE", W / 2, 452, { size: 50, scale: pop(t, SA.name + 0.14, 0.16) }); } if (t > SA.name && t < SA.name + 0.3) lines(W / 2, 900, 560, 1300, 22, 0.6 * (1 - (t - SA.name) / 0.3), t); return; }
    flash(t, SA.he, 0.25, 0.1); // the whistle is tiny and fades away; the crowd behind him is much louder
    const u = clamp((t - SA.he - 0.05) / 1.25), a = smooth(0, 0.1, u) * (1 - smooth(0.55, 1, u)); label(fx, 'fweeet...', lerp(245, 350, u), lerp(570, 640, u), { size: lerp(88, 44, u), alpha: a, rot: 0.1 * Math.sin(t * 9), color: '#ffd60a' });
    [['YAAAY!', 770, 300, 116, 0.0, -0.08, '#ffffff'], ['GO ON!', 255, 400, 100, 0.34, 0.07, '#ffb3b3'], ['HOORAY!', 770, 455, 96, 0.7, 0.05, '#ffffff']].forEach(([w, x, y, sz, d, r, c]) => { const s = pop(t, SA.he + 0.1 + d, 0.14); if (s > 0) label(fx, w, x + 5 * Math.sin(t * 31 + d), y + 5 * Math.cos(t * 27 + d), { size: sz, scale: s, rot: r, color: c }); });
  },
};

// ================================================================= 5. "My team must be attacking like crazy!"
const TH = { so: wordT('think', 'so') - 0.12, thought: wordT('think', 'thought') - 0.02, my: wordT('think', 'my'), att: wordT('think', 'attacking'), crazy: wordT('think', 'crazy') - 0.04 };
const DREAM = document.createElement('canvas'); DREAM.width = W; DREAM.height = 1000; const dx = DREAM.getContext('2d');
const GOALS = Array.from({ length: 7 }, (_, i) => ({ t: TH.my + 0.18 + i * 0.235, to: V([-2.1, 1.7, -0.4, 2.4, -1.4, 0.8, -2.5][i], [1.6, 0.7, 2.0, 1.75, 0.6, 1.25, 2.1][i], -1.45) }));
function dream(t) { // the other goal, seen from behind the net: his whole team is shooting at once
  field(0.004, [0, 5, 9], 0xbfe0f7); crowd(t, 0.9); G.goal().position.set(0, 0, 0); G.goal().rotation.y = 0;  const ph = t * 15;
  army(Array.from({ length: 9 }, (_, i) => { const [a, , c] = RND[i + 210], x = (i - 4) * 0.82 + (a - 0.5) * 0.6, z = 2.3 + 2.4 * c + 0.8 * Math.sin(t * 4 + i); return { id: i * 5 + 2, ...KIT[0], x, y: i % 3 === 1 ? hop(t, i, 0.4) : 0, z, yaw: x * 0.05, pose: i % 3 === 1 ? POSE.fly1 : POSE.run(ph + i * 1.3) }; }));
  person(C.b1, 0.7 * Math.sin(t * 6), hop(t, 0, 0.1), 0.6, Math.PI, { ...cheer(t, 0), headY: 0.6 * Math.sin(t * 9) }, {}); GOALS.forEach((q, i) => { const u = (t - q.t + 0.3) / 0.3, b = put(balls[i]()); if (u < 0) { b.visible = false; return; } const w = Math.max(0, t - q.t); b.position.copy(u < 1 ? vlerp(V(q.to.x * 0.5, 0.3, 5.5), q.to, u) : V(q.to.x, Math.max(0.11, q.to.y - 4.9 * w * w), -1.5 - 0.2 * Math.min(1, w))); b.userData.mesh.rotation.set(t * 14, i, 0); });
  let L = null; for (const q of GOALS) if (t >= q.t) L = q; if (L) G.goal().userData.setBulge(L.to, 0.6 * Math.exp(-(t - L.t) * 7), V(0, 0, -1), 0.7); else G.goal().userData.setBulge(null, 0, V(0, 0, -1)); cam(V(0.2 * Math.sin(t), 1.7, -4.6), V(0, 1.3, 3), 58); renderer.render(cur, camera); dx.drawImage(glc, 0, 360, W, 1000, 0, 0, W, 1000); G.goal().userData.setBulge(null, 0, V(0, 0, -1));
}
const think = {
  scene(t) {
    const h = C.sam;
    if (t < TH.so) { // over his shoulder: nothing but fog
      field(0.145, [0, SZ - 1.5, 3]); crowd(t, -1); G.goal().visible = false; const p = { ...POSES.stand, torsoX: -0.12, headX: 0.02, headY: 0.55 * Math.sin((t - SH.think.t0) * 4.6), shZ: [-0.3, 0.2] }; person(h, 0.22, 0, SZ - 1.5, 0, p, {}); reach(h, p, 0, headAt(h, -0.06, 0.165, -0.17), [2.2, -0.4, 2.0]); person(h, 0.22, 0, SZ - 1.5, 0, p, {}); wisps(t + 3, [0, 0.2, SZ - 6], [12, 2.4, 6], 26, 3.8, 0.62, 90, 0.9);
      cam(vlerp(V(-0.35, 1.75, SZ + 0.75), V(-0.3, 1.72, SZ + 0.45), smooth(SH.think.t0, TH.so, t)), V(0, 1.45, SZ - 6), 50); return;
    }
    if (t > TH.thought - 0.05) dream(t); field(0.118, [0, SZ, 3]); crowd(t, -1); const on = t > TH.my, p = { ...POSES.stand, headX: 0.14, headY: 0.1, torsoX: 0.02, shX: [0.4, 0.5], shZ: [0.1, 0.1], elX: [1.5, 1.9] }; person(h, 0, on ? hop(t, 0, 0.035) : 0, SZ, 0, p, { smile: on ? 1 : 0.2, open: on ? 0.55 + 0.35 * Math.sin(t * 7) : 0, brow: 1, eyeY: 0.75, eyeX: 0.0 }); reach(h, p, 1, headAt(h, 0.03, -0.055, -0.125), [1.4, 0.2, 2.2]); if (on) { p.shX = [2.3, 2.3]; p.shZ = [-0.45, 0.45]; p.elX = [1.2 + 0.3 * Math.sin(t * 15), 1.2 - 0.3 * Math.sin(t * 15)]; } person(h, 0, on ? hop(t, 0, 0.035) : 0, SZ, 0, p, { smile: on ? 1 : 0.2, open: on ? 0.55 + 0.35 * Math.sin(t * 7) : 0, brow: 1, eyeY: 0.75 });
    wisps(t + 20, [0, 0.4, SZ + 1.6], [9, 2.4, 2], 9, 3.4, 0.42, 30); wisps(t + 40, [0, 0, SZ - 1.2], [7, 0.7, 1.4], 7, 1.9, 0.26, 0); cam(vlerp(V(0.1, 1.45, SZ - 3.1), V(0, 1.5, SZ - 2.75), smooth(TH.so, SH.think.t1, t)), V(0, 2.02, SZ), 47);
  },
  over(t) {
    if (t < TH.so) { [['?', 300, 520, 0.12, -0.2], ['?', 640, 380, 0.3, 0.12], ['?', 850, 560, 0.48, 0.25]].forEach(([c, x, y, d, r]) => { const s = pop(t, SH.think.t0 + 0.15 + d, 0.16); if (s > 0) label(fx, c, x, y + 10 * Math.sin(t * 5 + d * 9), { size: 190, scale: s, rot: r, alpha: 0.95 }); }); return; }
    flash(t, TH.so, 0.25, 0.1); const s = pop(t, TH.thought, 0.22); if (s <= 0) return; const cx = W / 2, cy = 505, big = 1 + 0.03 * Math.sin(t * 3); // the thought cloud
    const m = project(headAt(C.sam, 0, 0.3, 0)); [[m.x + 190, m.y - 20, 26, 0], [m.x + 215, m.y - 92, 40, 0.05]].forEach(([x, y, r, d]) => { const q = pop(t, TH.thought - 0.1 + d, 0.12); if (q > 0) { fx.beginPath(); fx.arc(x, y, r * q, 0, 7); fx.fillStyle = '#fff'; fx.strokeStyle = '#0b1120'; fx.lineWidth = 12; fx.stroke(); fx.fill(); } });
    const path = (g) => { fx.beginPath(); for (let i = 0; i <= 180; i++) { const a = i / 180 * Math.PI * 2, r = 1 + 0.055 * Math.abs(Math.sin(a * 5.5 + t * 0.4)) - 0.02, x = Math.cos(a), y = Math.sin(a), sq = (v) => Math.sign(v) * Math.abs(v) ** 0.72; fx.lineTo(sq(x) * (445 + g) * r, sq(y) * (352 + g) * r); } fx.closePath(); };
    fx.save(); fx.translate(cx, cy); fx.scale(s * big, s * big); fx.shadowColor = 'rgba(0,0,0,0.4)'; fx.shadowBlur = 30; path(26); fx.fillStyle = '#0b1120'; fx.fill(); fx.shadowColor = 'transparent'; path(16); fx.fillStyle = '#fff'; fx.fill(); path(-8); fx.save(); fx.clip(); fx.drawImage(DREAM, 0, 0, W, 1000, -510, -470, 1020, 944); fx.restore(); fx.restore();
    const n = 1 + GOALS.filter((q) => t >= q.t).length, last = n > 1 ? GOALS[n - 2].t : 0, b = 1 + 0.25 * Math.exp(-(t - last) * 13); if (s > 0.9) { label(fx, `${n}–1`, cx, 262, { size: 170, scale: b, color: n > 1 ? '#ffd60a' : '#fff', strokeW: 28 }); }
  },
};

// ================================================================= 6. Five, ten, fifteen minutes
const WA = { ready: wordT('wait', 'ready') - 0.05, a: wordT('wait', '5minutes') - 0.05, b: wordT('wait', '10minutes') - 0.05, c: wordT('wait', '15minutes') - 0.05 };
const wait = {
  scene(t) {
    const h = C.sam; field(t < WA.a ? 0.11 : t < WA.b ? 0.115 : t < WA.c ? 0.125 : 0.12, [0, SZ, 3.4]); crowd(t, -1);
    if (t < WA.a) { const k = smooth(SH.wait.t0, WA.ready + 0.05, t), p = mixPose({ ...READY }, { ...DEEP }, k), j = 0.02 * Math.sin(t * 22) * k; p.torsoZ = j; person(h, 0, 0, SZ, 0, p, { brow: -1, smile: 0.2, wide: 0.2, eyeX: 0.6 * Math.sin(t * 7) }); wisps(t + 40, [0, 0, SZ - 1.0], [6, 0.8, 1.6], 8, 1.7, 0.28, 0); wisps(t + 20, [0, 0.4, SZ + 1.6], [9, 2.4, 2], 9, 3.4, 0.42, 30); cam(vlerp(V(0.55, 0.62, SZ - 2.9), V(0.3, 0.66, SZ - 2.2), smooth(SH.wait.t0, WA.a, t)), V(0, lerp(1.2, 1.0, k), SZ), 47); }
    else if (t < WA.b) { // he hops up and down to keep warm
      const u = t - WA.a, w = u * 21, y = 0.24 * Math.abs(Math.sin(w / 2)), o = 0.5 - 0.5 * Math.cos(w); person(h, 0, y, SZ, 0, { ...POSES.stand, hipZ: [-0.08 - 0.4 * o, 0.08 + 0.4 * o], knee: [-0.15, -0.15], shX: [0.1, 0.1], shZ: [-0.35 - 2.3 * o, 0.35 + 2.3 * o], elX: [0.15, 0.15], headX: 0.06 }, { smile: 0.5, open: 0.4, brow: 0.4 }); wisps(t + 40, [0, 0, SZ - 1.4], [7, 1.0, 1.6], 9, 2.1, 0.32, 5); wisps(t + 20, [0, 0.4, SZ + 1.6], [9, 2.4, 2], 9, 3.4, 0.46, 36); cam(V(0.1, 1.25, SZ - 4.0), V(0, 1.42, SZ), 47); }
    else if (t < WA.c) { // he leans on the post, and a robin comes to see who is there
      const u = t - WA.b, x0 = 3.05, p = { ...POSES.stand, torsoZ: -0.12, headX: 0.03, headY: 0.32, hipX: [0.02, 0.3], knee: [-0.06, -0.55], shZ: [-0.12, 0.3] }; person(h, x0, 0, GZ - 0.25, 0, p, {}); reach(h, p, 1, V(3.6, 1.45, GZ - 0.02), [1.2, 1.0, 0.5]); reach(h, p, 0, h.torso.localToWorld(V(-0.24, 0.06, -0.05)), [-0.3, -0.7, 1.4]); person(h, x0, 0, GZ - 0.25, 0, p, { smile: 0.1, brow: 0.6, open: 0.25, eyeX: 0.9, eyeY: 0.5 }); robinFly(V(2.2, 3.3, GZ - 1.4), V(3.2, 2.5, GZ), u / 0.4, t, 0.5); wisps(t + 40, [x0, 0, GZ - 1.6], [6, 1.0, 1.4], 8, 2, 0.32, 9); wisps(t + 20, [x0, 0.4, GZ + 1.4], [8, 2.4, 2], 8, 3.2, 0.44, 36); ground().focus(x0, GZ, 3.2); cam(V(x0 - 0.45, 1.5, GZ - 3.7), V(x0 + 0.05, 2.02, GZ), 50); }
    else { const u = t - WA.c, k = Math.exp(-u * 7), p = { ...READY, headX: 0.12 }; person(h, 0, 0, SZ, 0, p, { brow: 0.3 + 0.7 * smooth(0.45, 0.6, u), smile: 0.1, eyeY: 0.9 * smooth(0.4, 0.52, u), wide: 0.6 * smooth(0.45, 0.6, u) }); void k; const to = headAt(h, 0, 0.292, 0.012); if (u < 0.36) robinFly(to.clone().add(V(-0.9, 0.7, -0.2)), to, u / 0.34, t, 0.3); else robinOn(h, t); wisps(t + 40, [0, 0, SZ - 1.0], [6, 0.8, 1.6], 8, 1.7, 0.28, 0); wisps(t + 20, [0, 0.4, SZ + 1.6], [9, 2.4, 2], 9, 3.4, 0.42, 30); cam(vlerp(V(0.05, 1.45, SZ - 2.7), V(0, 1.55, SZ - 2.0), smooth(0, 1.1, u)), vlerp(V(0, 1.5, SZ), V(0, 1.62, SZ), smooth(0, 1, u)), 47); }
  },
  over(t) {
    for (const [a, b, m] of [[WA.a, WA.b, 5], [WA.b, WA.c, 10], [WA.c, 1e9, 15]]) if (t >= a && t < b) { clock(m, 1 + 0.3 * Math.exp(-(t - a) * 13), { hot: m === 15 }); flash(t, a, 0.4, 0.12); }
  },
};

// ================================================================= 7. A shape in the fog
const SP = { shape: wordT('shape', 'shape') - 0.05, a: wordT('shape', 'a', 1) - 0.12, striker: wordT('shape', 'striker') - 0.03 };
function copWalk(t, z, k = 1) { const h = C.cop, ph = t * 7.4, q = runPose(ph), p = { ...mixPose(POSES.stand, q, 0.42 * k), torsoX: -0.05, headX: 0.04, headY: 0.12 * Math.sin(t * 2.6) }; p.shX = [p.shX[0], 0.75 + 0.06 * Math.sin(ph)]; p.shZ = [-0.14, 0.3]; p.elX = [0.35, 0.95]; person(h, h.userX ?? 0, 0, z, Math.PI, p, { brow: 0.6, wide: 0.3, smile: 0 }); return p; }
function lantern(h, t, s = 1.0) { const l = put(G.lantern()); l.children.at(-1).scale.setScalar(0.62); l.children.at(-1).material.opacity = 0.4; const g = h.elR.localToWorld(V(...GRIP)); l.scale.setScalar(s); l.position.copy(g).add(V(0, -0.345 * s, 0)); l.rotation.set(0.1 * Math.sin(t * 6), 0, 0.1 * Math.cos(t * 5)); return l; }
const shape = {
  scene(t) {
    const h = C.sam;
    if (t < SP.a) { // from behind Sam: a light, then somebody dark
      field(0.13, [0, SZ - 1.4, 5]); crowd(t, -1); G.goal().visible = false; const k = smooth(SH.shape.t0, SP.a, t), z = lerp(SZ - 13, SZ - 6.8, k), p = { ...READY, headY: 0.25, torsoX: -0.2 }; person(h, 0.34, 0, SZ - 1.0, 0.05, p, {}); robinOn(h, t, { yaw: Math.PI - 0.5 }); C.cop.userX = -0.36; copWalk(t, z); C.cop.holder.position.x += 0.05 * Math.sin(t * 7.4); C.cop.holder.updateMatrixWorld(true);
      const l = lantern(C.cop, t, 1.25), dk = smooth(SH.shape.t0 + 0.05, SP.a - 0.2, t), col = new THREE.Color(FOG).lerp(new THREE.Color(0x3a4656), 0.12 + 0.75 * dk); shadow(C.cop.holder, col); for (const m of l.children.slice(0, -1)) if (m.isMesh) { DARK.push([m, m.material]); m.material = SHADE; } l.children.at(-1).scale.setScalar(1.1); l.children.at(-1).material.opacity = 0.35 + 0.35 * dk;
      wisps(t + 3, [-0.3, 0.0, z + 1.2], [5, 1.7, 1.6], 14, 2.2, 0.62 - 0.36 * k, 90, 0.9); wisps(t + 13, [0, -0.1, SZ - 3.0], [7, 0.7, 1.6], 9, 1.9, 0.4, 33, 0.7); cam(vlerp(V(-0.12, 1.5, SZ + 1.9), V(-0.1, 1.5, SZ + 1.5), k), V(-0.1, 1.36, SZ - 7), 44); return;
    }
    field(0.118, [0, SZ, 3]); crowd(t, -1); const d = smooth(SP.striker - 0.02, SP.striker + 0.14, t), p = mixPose({ ...READY, headX: 0.1 }, { ...DEEP, headX: 0.42 }, d); p.torsoZ = 0.02 * d * Math.sin(t * 40); person(h, 0, 0, SZ, 0, p, d < 0.5 ? { wide: 1, brow: 1, open: 0.4, smile: 0 } : { brow: -1, wide: 0.3, smile: 0.1 }); robinOn(h, t); if (d > 0.3) { G.robin().userData.flap(0.7 * Math.sin(t * 40), 1); G.robin().position.y += 0.05 * d; }
    wisps(t + 20, [0, 0.4, SZ + 1.6], [9, 2.4, 2], 9, 3.4, 0.42, 30); wisps(t + 40, [0, 0, SZ - 1.0], [6, 0.6, 1.2], 6, 1.5, 0.24, 0); cam(vlerp(V(0.05, 1.45, SZ - 1.95), V(0, 1.15, SZ - 1.95), d), V(0, lerp(1.5, 1.37, d), SZ), 47); shake(t, SP.striker, 0.016);
  },
  over(t) {
    if (t < SP.a) { const g = smooth(SP.shape - 0.1, SP.shape + 0.4, t); fx.fillStyle = `rgba(20,30,60,${0.14 * g})`; fx.fillRect(0, 0, W, H); const p = project(C.cop.holder.position.clone().add(V(0, 2.5, 0))), s = pop(t, SP.shape + 0.35, 0.16); if (s > 0) label(fx, '???', p.x, p.y - 40 + 8 * Math.sin(t * 8), { size: 130, scale: s }); return; }
    flash(t, SP.a, 0.25, 0.1); const s = pop(t, SP.striker, 0.14); if (s > 0) label(fx, 'A STRIKER?!', W / 2, 262, { size: 142, scale: s, rot: -0.04, color: '#ffd60a', strokeW: 30 });
  },
};

// ================================================================= 8. "What on earth are you doing here?"
const CO = { cop: wordT('cop', 'policeman') - 0.1, what: wordT('cop', 'what') - 0.08, here: wordT('cop', 'here') };
const cop = {
  scene(t) {
    const h = C.sam, c = C.cop; field(0.1, [0, SZ - 1.6, 3.2]); crowd(t, -1);
    if (t < CO.what) { // he steps out of the fog, right in front of us (Sam's view, looking towards -z)
      G.goal().visible = false; const k = easeOut3((t - SH.cop.t0) / 0.5), z = lerp(SZ - 5.4, SZ - 3.2, k), b = Math.exp(-Math.max(0, t - CO.cop) * 8); person(c, 0, 0, z, Math.PI, { ...POSES.stand, torsoX: 0.05 * (1 - k) - 0.03, headX: 0.04, shX: [0.1, 0.85], shZ: [-0.2, 0.25], elX: [0.3, 1.0] }, { wide: 0.9, brow: 1, open: t > CO.cop ? 0.55 : 0.2, smile: 0 }); c.helmet.position.y = 0.05 * b * Math.abs(Math.sin((t - CO.cop) * 20)) * (t > CO.cop ? 1 : 0); lantern(c, t); wisps(t + 3, [0, 0.1, z + 0.9], [5, 1.8, 0.8], 12, 2.1, 0.6 * (1 - k) + 0.05, 90, 1.4); wisps(t + 13, [0, 0.3, z - 2], [9, 2.4, 2], 10, 3.4, 0.45, 33, 0.7);
      cam(vlerp(V(0.15, 1.5, SZ - 1.0), V(0.05, 1.52, SZ - 1.15), k), V(0, 1.47, SZ - 4), 47); shake(t, CO.cop, 0.02); return;
    }
    c.helmet.position.y = 0; const u = t - CO.what, hu = smooth(CO.here - 0.15, CO.here + 0.1, t), zc = SZ - 1.0, lean = 0.1 * Math.abs(Math.sin(u * 6)); // side by side: he stares at Sam, Sam slowly looks at us
    const pc = { ...POSES.stand, torsoX: -0.1 - lean * 0.6, headX: 0.02, headY: -0.12, shX: [0.4, 0.1], shZ: [-0.2, 0.16], elX: [1.2, 0.35] }, Q = V(-0.4, 0, zc - 0.42); person(c, 0.52, 0, zc - 0.55, facing(0.52, zc - 0.55, -0.4, zc - 0.35) * 0.62, pc, {}); const pm = c.torso.localToWorld(V(-0.42, 0.18 + 0.05 * Math.sin(u * 13), -0.32)); reach(c, pc, 0, pm, [0.8, -0.6, 1.2]); person(c, 0.52, 0, zc - 0.55, facing(0.52, zc - 0.55, -0.4, zc - 0.35) * 0.62, pc, { wide: 0.8, brow: 1, smile: -0.1, open: t < CO.here + 0.25 ? talk(t) : 0.3, eyeX: -0.5 }); { const l = lantern(c, t); l.position.set(0.98, 0, zc - 1.0); l.rotation.set(0, 0.4, 0); l.scale.setScalar(1.25); } void Q;
    const ps = { ...mixPose(READY, { ...READY, torsoX: -0.12, headX: 0.12 }, hu), headY: lerp(-0.62, 0.2, hu) }; person(h, -0.5, 0, zc, -0.42, ps, { wide: 0.8, brow: lerp(0.4, 1, hu), sad: 0.5 * hu, open: 0.25 * (1 - hu), smile: lerp(0, -0.4, hu), eyeX: lerp(0.6, 0, hu) }); robinOn(h, t, { yaw: -0.6 }); wisps(t + 20, [0, 0.4, SZ + 1.4], [9, 2.4, 2], 9, 3.4, 0.42, 30); wisps(t + 40, [0, 0, SZ - 2.1], [6, 0.6, 1.0], 7, 1.5, 0.22, 0);
    cam(vlerp(V(0.05, 1.42, SZ - 5.1), V(-0.05, 1.45, SZ - 4.7), smooth(CO.what, SH.cop.t1, t)), V(0, 1.42, zc), 47);
  },
  over(t) {
    if (t < CO.what) { const s = pop(t, CO.cop, 0.14); if (s > 0) { label(fx, 'A POLICEMAN!', W / 2, 330, { size: 116, scale: s, rot: 0.03, color: '#ffffff', strokeW: 30 }); if (t < CO.cop + 0.3) lines(W / 2, 900, 520, 1300, 24, 0.7 * (1 - (t - CO.cop) / 0.3), t); } return; }
    flash(t, CO.what, 0.25, 0.1); const m = project(headAt(C.cop, 0, 0.05, -0.14)), s = pop(t, CO.what + 0.04, 0.16); if (s > 0) bubble2(['WHAT ON EARTH ARE', 'YOU DOING HERE?!'], W / 2, 330, s, { size: 82, tx: m.x + 40, ty: m.y - 330, color: '#d3132a' });
  },
};
function bubble2(L, x, y, s, o) { const size = o.size; fx.save(); fx.translate(x, y); fx.scale(s, s); fx.font = `900 ${size}px InterB, sans-serif`; const w = Math.max(...L.map((q) => fx.measureText(q).width)) + size * 0.9, h = size * (1.12 * L.length + 0.75), tx = o.tx - x, ty = o.ty - y + 0, a = clamp(tx, -w * 0.3, w * 0.3), path = () => { fx.beginPath(); fx.roundRect(-w / 2, -h / 2, w, h, 60); }, tail = () => { fx.beginPath(); fx.moveTo(a - 40, h / 2 - 12); fx.lineTo(tx, Math.max(h / 2 + 60, ty)); fx.lineTo(a + 40, h / 2 - 12); fx.closePath(); };
  fx.shadowColor = 'rgba(0,0,0,0.4)'; fx.shadowBlur = 24; fx.shadowOffsetY = 8; fx.lineJoin = 'round'; fx.strokeStyle = '#0b1120'; fx.lineWidth = 18; path(); fx.stroke(); tail(); fx.stroke(); fx.shadowColor = 'transparent'; fx.fillStyle = '#fff'; path(); fx.fill(); tail(); fx.fill(); fx.fillStyle = o.color ?? '#0b1120'; fx.textAlign = 'center'; fx.textBaseline = 'middle'; L.forEach((q, i) => fx.fillText(q, 0, (i - (L.length - 1) / 2) * size * 1.12 + size * 0.04)); fx.restore(); }

// ================================================================= 9. His team is already out of the bath
const LA = { bath: wordT('laugh', 'bath') - 0.05, and: wordT('laugh', 'and') - 0.08, laugh: wordT('laugh', 'laughing') - 0.05 };
const HA = [['s1', 0.78, 0.75, 0.35, 0.0, 0], ['s2', 0.4, 2.2, 0.05, 1.3, 0.49], ['s4', -0.42, 2.2, -0.05, 2.6, 0.49], ['s3', -0.66, 0.95, -0.3, 3.8, 0]]; // who, x, z, yaw, delay, height (two of them stand on the bench)
const laugher = (t, ph, k) => { const b = Math.sin(t * 17 + ph); return { ...POSES.stand, torsoX: lerp(-0.02, 0.1 + 0.07 * b, k), headX: lerp(0, 0.16 + 0.06 * b, k), knee: [-0.06 - 0.12 * k, -0.06 - 0.12 * k], hipX: [0.06 * k, 0.06 * k] }; };
const laugh = {
  scene(t) {
    const S = room().S; reset(S); const u = t - SH.laugh.t0, two = t >= LA.and, k = smooth(LA.and - 0.1, LA.and + 0.12, t), F = (ph) => (k < 0.5 ? { smile: 0.8, open: 0.1, brow: 0.5 } : { smile: 1, open: 0.8 + 0.2 * Math.sin(t * 17 + ph), brow: 0.6, blink: Math.sin(t * 2.1 + ph) > -0.2 ? 1 : 0 });
    for (const [n, x, z, yaw, ph, y0] of HA) { const h = C[n], p = laugher(t, ph, k), y = y0 + (two ? 0.02 * Math.abs(Math.sin(t * 8.5 + ph)) : 0), yy = two ? yaw * 1.6 : yaw; person(h, x, y, z, yy, p, F(ph)); if (n === 's1' || n === 's4') { reach(h, p, 1, h.torso.localToWorld(V(0.03, 0.16, -0.19)), [0.7, 0.2, 1.6]); reach(h, p, 0, h.torso.localToWorld(V(-0.07, 0.1, -0.19)), [0.7, -0.2, 1.6]); } else if (two) { reach(h, p, 0, headAt(C.sam, 0, 0, 0).lerp(h.torso.localToWorld(V(-0.1, 0.4, -0.3)), 0.45), [1.4, -0.2, 0.3]); } else { p.shX = [1.9 + 0.3 * Math.sin(t * 12 + ph), 1.9 - 0.3 * Math.sin(t * 12 + ph)]; p.shZ = [-0.3, 0.3]; p.elX = [1.9, 1.9]; } person(h, x, y, z, yy, p, F(ph)); }
    const q = C.tub, qp = { ...laugher(t, 5, k), ground: true, shX: [1.0, 1.0], shZ: [-0.5, 0.5], elX: [0.9, 0.9] }; person(q, -1.75, -0.86 + (two ? 0.02 * Math.sin(t * 17) : 0), 1.15, -0.35, qp, F(5)); // one of them is still in the bath
    const e = easeOut3((t - LA.bath + 0.35) / 0.55), h = C.sam, sx = lerp(0.55, 0.05, e), zz = lerp(-3.0, -0.5, e), walk = e < 0.96; // Sam comes in from our side, and turns to us
    if (e > 0) { const tn = smooth(LA.and - 0.05, LA.and + 0.25, t), p = walk ? { ...mixPose(runPose(t * 12), POSES.stand, 0.35 + 0.6 * e), torsoX: -0.05 } : { ...POSES.stand, headX: lerp(0, -0.02, tn), torsoX: -0.03 }, yaw = lerp(Math.PI, 0.05, tn), sh = smooth(LA.laugh - 0.1, LA.laugh + 0.12, t); if (!walk) { p.shX = [0.35 * sh + 0.05, 0.35 * sh + 0.05]; p.shZ = [-0.12 - 0.5 * sh, 0.12 + 0.5 * sh]; p.elX = [0.2 + 1.3 * sh, 0.2 + 1.3 * sh]; } person(h, sx, 0, zz, yaw, p, { sad: 0.5 * (1 - sh), brow: 1, smile: lerp(-0.1, 0.7, sh), open: 0, eyeX: sh > 0.5 ? 0.6 : 0, eyeY: 0 }); robinOn(h, t, { yaw: 0.3 * Math.sin(t * 3) }); }
    for (let i = 0; i < 16; i++) { const [a, b, c, d, f] = RND[i + 240], v = (t * 0.32 * (0.6 + d) + a) % 1; puff(V(-1.95 + (b - 0.5) * 1.7, 0.75 + 1.7 * v, 1.3 + (c - 0.5) * 1.4), 0.55 + 0.9 * v, 0.34 * Math.sin(Math.PI * v), new THREE.Color(0xffffff), f * 6); }
    if (!two) cam(vlerp(V(0.75, 1.75, -3.5), V(0.55, 1.7, -4.0), smooth(0, 1.7, u)), vlerp(V(-0.85, 1.05, 1.2), V(-0.35, 1.2, 1.0), smooth(0, 1.6, u)), 50); else cam(vlerp(V(0.05, 1.5, -3.5), V(0, 1.55, -3.05), smooth(LA.and, SH.laugh.t1, t)), V(0.0, 1.5, 0.2), 50); S.userData.focus(0, 0.9, 0.5, 2.9, [-0.38, 0.8, -0.72], [0.45, 0.12, -1]);
  },
  over(t) {
    if (t >= LA.and) { flash(t, LA.and, 0.25, 0.1); [['HA HA!', 275, 235, 118, 0, -0.1], ['HA HA HA!', 760, 385, 94, 0.28, 0.08], ['HA!', 790, 225, 104, 0.55, 0.02], ['HA HA!', 230, 430, 88, 0.82, 0.06]].forEach(([w, x, y, z, d, r]) => { const s = pop(t, LA.and + 0.1 + d, 0.14); if (s > 0) label(fx, w, x, y + 9 * Math.sin(t * 17 + d * 7), { size: z, scale: s, rot: r + 0.03 * Math.sin(t * 17 + d), color: d === 0.28 ? '#ffd60a' : '#fff' }); }); }
  },
};

// ================================================================= 10. The statue. The fog comes back, and the statue turns into the very first picture
const EN = { sam: wordT('end', 'sam') - 0.04, his: wordT('end', 'his') - 0.02, statue: wordT('end', 'statue') - 0.05, still: wordT('end', 'still') - 0.04, fade: T_END - 0.3 };
let BRZ = null; const statue = () => { const h = C.statue; if (!BRZ) { setFace(h, READYF); applyPose(h, READY); bronze(h); BRZ = true; } return h; };
const end = {
  scene(t) {
    const h = statue(), S = plaza().S; reset(S); put(h.holder); h.holder.position.set(0, PH, 0); h.holder.scale.setScalar(SK); h.root.rotation.set(0, 0, 0); applyPose(h, READY); h.holder.updateMatrixWorld(true); const k = smooth(EN.statue, EN.fade + 0.05, t), f = smooth(EN.still - 0.35, T_END - 0.05, t), end2 = V(0, PH, 0);
    const A = HOOKCAM.map((v) => v.clone().multiplyScalar(SK).add(end2)); cam(vlerp(V(2.1, 0.95, -6.2), A[0], k), vlerp(V(0, 1.95, 0), A[1], k), lerp(50, 47, k)); S.userData.focus(0, 1.8, 0, 3.4, [-0.55, 0.75, -0.7], [0.7, 0.3, -0.7]); S.fog.density = lerp(0.006, 0.12, f); S.fog.color.set(0xbcd6ea).lerp(FOGC, f); S.background.copy(S.fog.color);
    const to = h.head.localToWorld(V(0, 0.292, 0.012)), a = EN.statue + 0.15; if (t > a && t < EN.still + 0.25) { const b = robinFly(to.clone().add(V(-1.4, 1.0, -0.8)), to, (t - a) / 0.55, t, 0.4); b.scale.setScalar(1.7); } else if (t >= EN.still + 0.25) { const u = (t - EN.still - 0.25) / 0.6, b = robinFly(to, to.clone().add(V(1.8, 1.5, -0.6)), u, t, -0.9); b.scale.setScalar(1.7); }
    wisps(t + 40, [0, PH - 0.3, -1.6], [9, 2.2, 2.4], 12, 3.2, 0.36 * f, 0, 0.9); wisps(t + 20, [0, PH - 0.4, 2.4], [12, 3.4, 2.4], 14, 4.8, 0.6 * f, 30, 0.9);
  },
  over(t) { stamp('STILL ON\nGUARD!', W / 2, 330, t, EN.still, { size: 128, color: '#23914c', rot: -0.05, alpha: 1 - smooth(EN.fade - 0.1, EN.fade + 0.12, t) }); },
};

// ---------------------------------------------------------------- frame
const SHOTS = { hook, roll, stop, sam, think, wait, shape, cop, laugh, end };
const FLASH = SHOT_LIST.slice(1).filter((s) => !['stop'].includes(s.id)).map((s) => [s.t0, 0.28]);
window.BLUR = 1;
const capY = (t) => (t >= HK.but && t < SH.hook.t1 ? 1290 : t >= RO.fog && t < SH.roll.t1 ? 1330 : t >= SH.think.t0 && t < SH.think.t1 ? (t < TH.so ? 1290 : 1590) : t >= WA.b && t < WA.c ? 1500 : t >= SH.shape.t0 && t < SP.a ? 1330 : t >= SH.end.t0 && t < EN.his ? 1590 : 1290);
window.renderFrame = (t) => {
  const frame = Math.round(t * 30), sh = SHOT_LIST.find((s) => t >= s.t0 && t < s.t1) ?? SHOT_LIST.at(-1), X = SHOTS[sh.id];
  bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H); glc.style.visibility = 'visible'; X.scene(t); renderer.render(cur, camera);
  if (t > EN.fade) { bg.drawImage(glc, 0, 0); alone(t - T_END); renderer.render(cur, camera); bg.globalAlpha = smooth(EN.fade, T_END - 0.03, t); bg.drawImage(glc, 0, 0); bg.globalAlpha = 1; glc.style.visibility = 'hidden'; }
  vignette(0.2); X.over?.(t, frame); if (t > EN.fade) clock(0, smooth(EN.fade, T_END - 0.03, t)); grain(frame, 0.03);
  for (const [a, k] of FLASH) flash(t, a, k, 0.12);
  drawCaptions(t, capY(t)); return sh.id;
};
window.renderCover = () => {
  bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H); glc.style.visibility = 'visible'; field(0.118, [0, SZ, 3]); crowd(1, -1); person(C.sam, 0, 0, SZ, 0, { ...READY, headY: 0.12 }, { brow: 0.8, wide: 0.6, smile: 0, open: 0.2, eyeX: 0.6 }); robinOn(C.sam, 1, { yaw: 0.3 }); wisps(47, [0, 0, SZ - 1.4], [7, 0.8, 2], 8, 2, 0.28, 0); wisps(23, [0, 0.4, SZ + 1.6], [9, 2.4, 2], 9, 3.4, 0.42, 30); cam(V(0.05, 1.45, SZ - 2.75), V(0, 1.24, SZ), 47); renderer.render(cur, camera); vignette(0.3);
  label(fx, 'EVERYBODY LEFT.', W / 2, 250, { size: 104 }); label(fx, 'NOBODY', W / 2, 1400, { size: 160, color: '#ffd60a', strokeW: 30 }); label(fx, 'TOLD HIM!', W / 2, 1565, { size: 160, color: '#ffd60a', strokeW: 30 }); grain(1, 0.03);
};
window.EVENTS = { cuts: SHOT_LIST.map((x) => x.t0), ids: ORDER, hk: HK, ro: RO, st: ST, sa: SA, th: TH, goals: GOALS.map((q) => q.t), wa: WA, sp: SP, co: CO, la: LA, en: EN, end: T_END };
window.TIMELINE = TL; window.READY = true;
