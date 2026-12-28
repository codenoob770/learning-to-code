// "This soccer player got on his knees, and asked a war to stop!" The true story of Didier Drogba and Ivory Coast, 2005 to 2007.
// A 3D explainer short, rendered frame by frame. The people come from ../../soccer-short/scene/athlete.js (dressed in cast.js), the places
// from sets.js and the things from props.js. Everybody is a friendly cartoon stand-in; the scenes are illustrations.
import * as THREE from 'three';
import { RoomEnvironment } from '/soccer-short/node_modules/three/examples/jsm/environments/RoomEnvironment.js';
import { applyPose, mixPose, POSES, runPose, kickPose, faceAngle, rng, makeBall, makeGoal } from '/soccer-short/scene/world.js';
import { setFace, WIND, GRIP } from '/soccer-short/scene/athlete.js';
import { makeSummer, PITCH } from '/fastest-goal-short/scene/summer.js';
import { makeMob, POSE } from '/red-cards-short/scene/mob.js';
import { CAST } from './cast.js';
import { makeLocker, makeMap, makeFront, geo2, frontAt, CITY, H0 } from './sets.js';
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
// ---------------------------------------------------------------- four places: the locker room, the map, the front and the stadium
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(60, W / H, 0.05, 900);
const lazy = (f) => { let v; return () => (v ??= f()); }; // places are only built when a shot needs them
const locker = lazy(() => makeLocker(env, renderer)), map = lazy(() => makeMap(env, renderer)), front = lazy(() => makeFront(env, renderer));
const stadium = lazy(() => {
  const N = makeSummer(renderer); N.S.environment = env; N.S.environmentIntensity = 0.38; N.lights[2].intensity = 1.35; N.lights[2].userData.dir.set(0.15, 0.2, -1).normalize(); for (const b of N.boards) b.visible = false; for (const f of N.flags) f.visible = false;
  const cols = [0xff7a14, 0xff7a14, 0xff8f2e, 0xffffff, 0xffffff, 0x1c9a55, 0x22b060], r = rng(6), c = new THREE.Color(); // fans in the colours of the flag
  N.S.traverse((o) => { if (o.isInstancedMesh && o.geometry.attributes.aPh) { for (let i = 0; i < o.count; i++) o.setColorAt(i, c.set(cols[Math.floor(r() * cols.length)]).multiplyScalar(0.85 + r() * 0.2)); o.instanceColor.needsUpdate = true; const s = o.geometry.attributes.aSkin; for (let i = 0; i < s.count; i++) { c.set([0x6b4128, 0x86532f, 0x925f3b, 0x754729, 0x9a6640][Math.floor(r() * 5)]); s.setXYZ(i, c.r, c.g, c.b); } } });
  return N;
});
const { C } = CAST(renderer), mob = lazy(() => makeMob(renderer));
const TV_RT = new THREE.WebGLRenderTarget(720, 544, { type: THREE.HalfFloatType, samples: 4 }), tvCam = new THREE.PerspectiveCamera(40, 720 / 544, 0.05, 60);
const G = Object.fromEntries(Object.entries({
  mic: () => P.makeMic(renderer), ticket: () => P.makeTicket(renderer), tankG: () => P.makeTank(0x5f7a42), tankT: () => P.makeTank(0xb8935a), dove: () => P.makeDove(), tv: () => P.makeTV(new THREE.MeshBasicMaterial({ map: TV_RT.texture })), cam: () => P.makeCamera(renderer), goal: () => makeGoal(),
  flag: () => makeFlag(), arena: () => makeArena(), pin: () => makePin(),
}).map(([k, f]) => [k, lazy(() => { const o = f(); THINGS.push(o); return o; })]));
const THINGS = [], balls = Array.from({ length: 5 }, () => { const b = lazy(() => { const o = makeBall(renderer); THINGS.push(o); return o; }); return b; });
function makeFlag() { // orange, white and green, on a pole; userData.wave(t)
  const g = new THREE.Group(), geo = new THREE.PlaneGeometry(1.5, 1, 45, 14), [c, x] = P.canvas(300, 200); ['#ff7a14', '#ffffff', '#1c9a55'].forEach((q, i) => { x.fillStyle = q; x.fillRect(i * 100, 0, 100, 200); }); const m = P.mesh(g, geo, P.std(0xffffff, 0.75, { map: P.tex(c, renderer), side: THREE.DoubleSide }), 0, 0, 0); P.mesh(g, P.CY(0.02, 0.024, 3.4, 12), P.std(0xe8eaee, 0.35, { metalness: 0.4 }), 0, 1.7, 0); P.mesh(g, new THREE.SphereGeometry(0.045, 16, 12), P.std(0xffc62e, 0.25, { metalness: 0.6 }), 0, 3.42, 0);
  const base = geo.attributes.position.clone(); g.userData.wave = (t, side = -1) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const u = (base.getX(i) + 0.75) / 1.5, v = base.getY(i), w = u * 0.16; p.setXYZ(i, side * u * 1.42, 2.82 + v * 1.0 - 0.08 * u * u + 0.04 * u * Math.sin(t * 5 - u * 5), w * Math.sin(t * 6 - u * 7 + v)); } p.needsUpdate = true; geo.computeVertexNormals(); }; void m; return g;
}
function makeArena() { // a tiny stadium for the map
  const g = new THREE.Group(), s = 1, ring = (r0, r1, y, h, col) => { const q = new THREE.Shape(); q.absellipse(0, 0, r1 * 1.25, r1, 0, 2 * Math.PI); const w = new THREE.Path(); w.absellipse(0, 0, r0 * 1.25, r0, 0, 2 * Math.PI); q.holes.push(w); const m = P.mesh(g, new THREE.ExtrudeGeometry(q, { depth: h, bevelEnabled: false, curveSegments: 40 }), P.std(col, 0.6), 0, y + h, 0, Math.PI / 2); return m; }; ring(0.1, 0.125, 0, 0.03, 0xffffff); ring(0.12, 0.145, 0, 0.055, 0xff7a14); ring(0.14, 0.16, 0, 0.08, 0xffffff); ring(0.155, 0.166, 0, 0.1, 0x1c9a55); const c = P.mesh(g, new THREE.CylinderGeometry(0.1, 0.1, 0.012, 40), P.std(0x4fb84a, 0.85), 0, 0.006, 0); c.scale.x = 1.25; const w = new THREE.MeshBasicMaterial({ color: 0xffffff }); P.mesh(g, P.B(0.003, 0.002, 0.15), w, 0, 0.0135, 0); P.mesh(g, new THREE.TorusGeometry(0.025, 0.0015, 6, 30), w, 0, 0.0135, 0, Math.PI / 2); void s; return g;
}
function makePin() { const g = new THREE.Group(), red = P.std(0xe8203a, 0.3); P.mesh(g, new THREE.ConeGeometry(0.045, 0.15, 28), red, 0, 0.075, 0, Math.PI); P.mesh(g, new THREE.SphereGeometry(0.06, 28, 20), red, 0, 0.185, 0); P.mesh(g, new THREE.SphereGeometry(0.026, 20, 14), P.std(0xffffff, 0.4), 0, 0.19, -0.042); return g; }
// confetti in the colours of the flag
const CF = 240, conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.042, 0.026), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5 }), CF), CFR = (() => { const r = rng(8), c = new THREE.Color(); return Array.from({ length: CF }, (_, i) => { conf.setColorAt(i, c.set([0xff7a14, 0xffffff, 0x1c9a55, 0xffd21f][i % 4])); return [r(), r(), r(), r(), r(), r()]; }); })(); conf.frustumCulled = false; conf.castShadow = true; THINGS.push(conf);
const PT = lazy(() => stadium().puffs[0].material.map), puffs = Array.from({ length: 40 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; THINGS.push(s); return s; });
function puffTex() { const [c, x] = P.canvas(128, 128), g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.5, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); } { const m = puffTex(); for (const s of puffs) s.material.map = m; } void PT;
const cM = new THREE.Matrix4(), cQ = new THREE.Quaternion(), cE = new THREE.Euler(), ONE = V(1, 1, 1), UP = V(0, 1, 0);

let cur = null;
const put = (o) => { if (o.parent !== cur) cur.add(o); o.visible = true; return o; };
function reset(S) {
  cur = S; for (const h of Object.values(C.made)) { h.holder.visible = false; h.holder.rotation.set(0, 0, 0); if (h.helmet) { if (h.helmet.parent !== h.head) h.head.add(h.helmet); h.helmet.position.set(0, 0, 0); h.helmet.rotation.set(0, 0, 0); h.helmet.visible = true; } }
  for (const o of THINGS) { o.visible = false; if (!o.isInstancedMesh && !o.isSprite) { o.rotation.set(0, 0, 0); o.scale.setScalar(1); } } if (made.mob) mob().set([]); WIND.k.value = 0;
}
const made = { mob: false }, army = (L) => { made.mob = true; put(mob().group); mob().set(L); };
function person(h, x, y, z, yaw, p, f = {}) { put(h.holder); h.holder.position.set(x, y, z); h.root.rotation.set(0, yaw, 0); applyPose(h, p); setFace(h, f); h.holder.updateMatrixWorld(true); return h; }
const hand = (h, i) => { h.holder.updateMatrixWorld(true); return (i ? h.handR : h.handL).getWorldPosition(V()); }, headAt = (h, x = 0, y = 0.1, z = 0) => { h.holder.updateMatrixWorld(true); return h.head.localToWorld(V(x, y, z)); };
const reachBoth = (h, p, a, b, g = [1, 0.1, 1]) => { reach(h, p, 0, a, [g[0], -g[1], g[2]]); reach(h, p, 1, b, g); return p; };
function puff(i, p, size, op, color = 0xffffff) { const s = put(puffs[i % puffs.length]); s.visible = op > 0.004; s.position.copy(p); s.scale.setScalar(size); s.material.opacity = op; s.material.color.set(color); }
function confetti(t, [x, y, z], [w, h, d], k = 1) { put(conf); CFR.forEach(([a, b, c, e, f, g], i) => { const sp = 0.55 + 0.5 * e, u = (((b - t * sp / h) % 1) + 1) % 1; cQ.setFromEuler(cE.set(t * (3 + 5 * f) + a * 9, t * (2 + 4 * g) + b * 9, c * 9)); cM.compose(V(x + (a - 0.5) * w + 0.06 * Math.sin(t * 3 + i), y + (u - 0.5) * h, z + (c - 0.5) * d), cQ, i / CF < k ? ONE : V(0, 0, 0)); conf.setMatrixAt(i, cM); }); conf.instanceMatrix.needsUpdate = true; }
const crowd = (t, k = 1) => { const N = stadium(); N.joy.t.value = t; N.joy.k.value = k; };
const sun = (x, z, r) => { const N = stadium(); N.focus(x, z, r); N.sky.position.copy(camera.position); };

// ---- poses and faces
const KNEEL = { hipX: [0.06, 0.06], knee: [-1.6, -1.6], ankle: [-1.25, -1.25], hipZ: [-0.13, 0.13], shX: [0.3, 0.3], shZ: [-0.12, 0.12], elX: [0.6, 0.6], torsoX: 0, headX: 0 };
const JOY = { smile: 1, open: 0.8, brow: 0.6 }, TALK = (t, k = 1) => ({ open: 0.1 + k * 0.62 * Math.abs(Math.sin(t * 11.5)) * (0.6 + 0.4 * Math.sin(t * 5.3)) }), PLEAD = { brow: 0.8, sad: 0.6, smile: -0.1 };
const cheer = (t, ph) => ({ ...POSES.stand, shX: [2.65 + 0.2 * Math.sin(t * 9 + ph), 2.7 - 0.2 * Math.sin(t * 9 + ph)], shZ: [-0.32, 0.32], elX: [0.35, 0.35], headX: 0.08, headY: 0.1 * Math.sin(t * 3 + ph) });
const hop = (t, ph, k = 0.16) => k * Math.abs(Math.sin(t * 7.5 + ph));
const micQ = (() => { // the arm angles that put the microphone under the mouth with the fist well below the chin (found once, in the space of the chest)
  let Q = null; const R = new THREE.Matrix4(), E = new THREE.Matrix4(), g = V(), d = V(), want = V(-0.42, 0.74, 0.5).normalize(), head = V(0.012, 0.6 + 0.036, -0.158);
  const at = ([a, z, e]) => { R.makeRotationFromEuler(new THREE.Euler(a, 0, z, 'XYZ')); E.makeRotationX(e); g.set(...GRIP).applyMatrix4(E); g.y -= 0.29; g.applyMatrix4(R).add(V(0.19, 0.48, 0)); d.set(0, 0, -1).applyMatrix4(E).applyMatrix4(R); };
  const err = (q) => { at(q); const n = g.clone().addScaledVector(want, 0.13).sub(head); return n.lengthSq() * 60 + (1 - d.dot(want)) * 0.35 + (q[2] > 2.55 || q[2] < 0.1 ? 9 : 0) + 0.02 * q[1] * q[1]; };
  return () => { if (Q) return Q; let best = 1e9; for (let a = -0.4; a < 2.2; a += 0.2) for (let z = -1.2; z < 0.9; z += 0.2) for (let e = 0.6; e < 2.5; e += 0.2) { const v = err([a, z, e]); if (v < best) { best = v; Q = [a, z, e]; } } let st = 0.1; while (st > 0.002) { let ok = false; for (let k = 0; k < 3; k++) for (const x of [st, -st]) { const n = Q.slice(); n[k] += x; const v = err(n); if (v < best) { best = v; Q = n; ok = true; } } if (!ok) st *= 0.5; } at(Q); window.MICQ = { Q, best, d: d.toArray(), g: g.toArray() }; return Q; };
})();
function mic(h, p, k = 1, from = null) { // the right hand holds the microphone in front of the mouth (k = 1), or brings it there from `from`
  const g = put(G.mic()), Q = micQ(); if (from && k < 1) reach(h, p, 1, from, [1.2, 0.1, 0.7]); for (const [n, i] of [['shX', 0], ['shZ', 1], ['elX', 2]]) p[n] = [p[n][0], from && k < 1 ? lerp(p[n][1], Q[i], k) : Q[i]]; applyPose(h, p); h.holder.updateMatrixWorld(true);
  const c = h.elR.localToWorld(V(...GRIP)), axis = V(0, 0, -1).applyQuaternion(h.elR.getWorldQuaternion(new THREE.Quaternion())), to = headAt(h, 0.012, 0.03, -0.158).sub(c).normalize(); g.position.copy(c); g.quaternion.setFromUnitVectors(UP, axis.lerp(to, 0.35 + 0.65 * k).normalize()); return g;
}
// arms that end with the hand in a certain place AND turned a certain way (palm, fingers), found once per pose in the space of the chest; the left arm is the mirror image
const ARMS = {}, armTo = (key, target, palm, finger, guess) => (ARMS[key] ??= (() => {
  const R = new THREE.Matrix4(), E = new THREE.Matrix4(), g = V(), a = V(), b = V(); palm.normalize(); finger.normalize();
  const err = ([x, z, y, e]) => { R.makeRotationFromEuler(new THREE.Euler(x, y, z, 'XZY')); E.makeRotationX(e); g.set(0, -0.285, 0).applyMatrix4(E); g.y -= 0.29; g.applyMatrix4(R).add(V(0.19, 0.48, 0)); a.set(-1, 0, 0).applyMatrix4(E).applyMatrix4(R); b.set(0, -1, 0).applyMatrix4(E).applyMatrix4(R); return g.distanceToSquared(target) * 90 + (1 - a.dot(palm)) * 0.5 + (1 - b.dot(finger)) * 0.3 + 0.015 * y * y + (e > 2.45 || e < 0.02 ? 9 : 0) + (Math.abs(y) > 1.7 ? 9 : 0); };
  let q = guess.slice(), best = err(q); for (let i = 0; i < 6000; i++) { const f = (n) => { const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); }, n = [-0.6 + 2.8 * f(1), -1.3 + 2.2 * f(2), -1.6 + 3.2 * f(3), 0.1 + 2.3 * f(4)], v = err(n); if (v < best) { best = v; q = n; } }
  let st = 0.2; while (st > 0.002) { let ok = false; for (let k = 0; k < 4; k++) for (const d of [st, -st]) { const n = q.slice(); n[k] += d; const v = err(n); if (v < best) { best = v; q = n; ok = true; } } if (!ok) st *= 0.5; } (window.ARMQ ??= {})[key] = [best, ...q]; return q;
})());
const setArm = (p, i, [x, z, y, e]) => { const s = i ? 1 : -1; for (const [n, v] of [['shX', x], ['shZ', s * z], ['shY', s * y], ['elX', e]]) { p[n] = (p[n] ?? [0, 0]).slice(); p[n][i] = v; } return p; };
const pray = (h, p) => { const q = armTo('pray', V(0.021, 0.36, -0.25), V(-1, 0, 0), V(0, 0.93, -0.3), [0.3, -0.4, 0, 2.2]); setArm(p, 0, q); return setArm(p, 1, q); };
const MATES = [['t1', 0.7, 0.62, 0.1, 0.12], ['t2', -0.72, 0.66, -0.1, 0.2], ['t3', 0.36, 1.22, 0.04, 0.28], ['t4', -0.4, 1.26, -0.04, 0.05], ['t5', 1.12, 1.2, 0.14, 0.33], ['t6', -1.14, 1.24, -0.14, 0.24]]; // who, x, z, yaw, delay

// everybody on their knees in the locker room; k(delay): 0 = standing .. 1 = kneeling
function kneelers(t, k, mates = MATES) {
  for (const [n, x, z, yaw, d] of mates) { const h = C[n], f = k(d), p = mixPose({ ...POSES.stand, headX: -0.05 }, { ...KNEEL, headX: -0.02 }, f), b = 0.01 * Math.sin(t * 2.2 + d * 20); p.torsoX = (p.torsoX ?? 0) - 0.05 * f + b; person(h, x, 0, z, yaw, p, {}); if (f > 0.4) pray(h, p); person(h, x, 0, z, yaw, p, f > 0.5 ? { brow: 0.7, sad: 0.6, smile: -0.2, open: d > 0.2 ? 0.1 : 0, eyeX: x * -0.3 } : { smile: 0.3, brow: 0.3, eyeX: x * -0.3 }); }
}
function pleader(t, o = {}) { // Drogba on his knees, talking into the microphone, with one open hand
  const h = C.dro, b = 0.012 * Math.sin(t * 5), p = { ...KNEEL, torsoX: -0.06 + b + (o.lean ?? 0), headX: 0.05, headY: 0.07 * Math.sin(t * 2.6), torsoZ: 0.02 * Math.sin(t * 2.1) }; person(h, 0, 0, 0, 0, p, {}); const w = 0.05 * Math.sin(t * 7.5), T = h.torso.localToWorld((o.palm ?? V(-0.3, 0.34, -0.42)).clone().add(V(0, w, 0))); reach(h, p, 0, T, [1.1, -0.35, 0.8]); mic(h, p); setFace(h, { ...PLEAD, ...TALK(t), ...(o.face ?? {}) }); return h;
}
const lockerLight = (x = 0, z = 0.4, r = 2.6) => locker().S.userData.focus(x, 0.9, z, r, [-0.42, 0.72, -0.74], [0.45, 0.12, -1]);

// ---- drawn on top
function viewfinder(t, a = 1, rec = true) { // we are looking through the TV camera
  fx.save(); fx.globalAlpha = a; fx.strokeStyle = '#ffffff'; fx.lineWidth = 9; fx.lineCap = 'round'; const m = 62, l = 120; for (const [x, y, sx, sy] of [[m, 175, 1, 1], [W - m, 175, -1, 1], [m, 1620, 1, -1], [W - m, 1620, -1, -1]]) { fx.beginPath(); fx.moveTo(x + sx * l, y); fx.lineTo(x, y); fx.lineTo(x, y + sy * l); fx.stroke(); }
  if (!rec) return fx.restore(); if (t % 1 < 0.6) { fx.fillStyle = '#ff2d2d'; fx.beginPath(); fx.arc(130, 252, 23, 0, 7); fx.fill(); } fx.fillStyle = '#fff'; fx.font = '900 54px InterB, sans-serif'; fx.textAlign = 'left'; fx.textBaseline = 'middle'; fx.shadowColor = 'rgba(0,0,0,0.6)'; fx.shadowBlur = 10; fx.fillText('REC', 168, 255); fx.restore();
}
function flagCI(x, y, h, s = 1) { if (s <= 0) return; const w = h * 1.5; fx.save(); fx.translate(x, y); fx.scale(s, s); fx.shadowColor = 'rgba(0,0,0,0.4)'; fx.shadowBlur = 16; fx.fillStyle = '#fff'; fx.beginPath(); fx.roundRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12, h * 0.12); fx.fill(); fx.shadowColor = 'transparent'; fx.beginPath(); fx.roundRect(-w / 2, -h / 2, w, h, h * 0.08); fx.clip(); ['#ff7a14', '#ffffff', '#1c9a55'].forEach((c, i) => { fx.fillStyle = c; fx.fillRect(-w / 2 + i * w / 3, -h / 2, w / 3 + 1, h); }); fx.restore(); }
function note(x, y, s, a, rot, col = '#ffd60a', two = false) { if (s <= 0 || a <= 0) return; fx.save(); fx.translate(x, y); fx.rotate(rot); fx.scale(s, s); fx.globalAlpha = a; const draw = () => { fx.beginPath(); fx.ellipse(-16, 40, 25, 18, -0.35, 0, 7); if (two) { fx.moveTo(74, 28); fx.ellipse(50, 28, 25, 18, -0.35, 0, 7); } fx.fill(); fx.stroke(); fx.fillRect(4, -58, 9, 98); if (two) { fx.fillRect(70, -70, 9, 98); fx.beginPath(); fx.moveTo(4, -60); fx.lineTo(79, -74); fx.lineTo(79, -50); fx.lineTo(4, -36); fx.fill(); } else { fx.beginPath(); fx.moveTo(8, -60); fx.quadraticCurveTo(20, -30, 48, -22); fx.quadraticCurveTo(38, -8, 13, -28); fx.fill(); } }; fx.shadowColor = 'rgba(0,0,0,0.55)'; fx.shadowBlur = 14; fx.fillStyle = fx.strokeStyle = '#15161a'; fx.lineWidth = 12; draw(); fx.shadowColor = 'transparent'; fx.fillStyle = fx.strokeStyle = col; fx.lineWidth = 1; draw(); fx.restore(); }
function heart(x, y, s, a = 1, rot = 0) { if (s <= 0 || a <= 0) return; fx.save(); fx.translate(x, y); fx.rotate(rot); fx.scale(s, s); fx.globalAlpha = a; fx.beginPath(); fx.moveTo(0, 34); fx.bezierCurveTo(-62, -6, -36, -58, 0, -26); fx.bezierCurveTo(36, -58, 62, -6, 0, 34); fx.closePath(); fx.shadowColor = 'rgba(0,0,0,0.45)'; fx.shadowBlur = 14; fx.lineJoin = 'round'; fx.strokeStyle = '#fff'; fx.lineWidth = 14; fx.stroke(); fx.shadowColor = 'transparent'; fx.fillStyle = '#ff3b5c'; fx.fill(); fx.restore(); }
const T_END = TL.duration;

// ================================================================= 1. On his knees, asking a war to stop
const HK = { knees: wordT('hook', 'knees'), war: wordT('hook', 'asked') - 0.03, stop: wordT('hook', 'stop') - 0.03 };
function kneelShot(t) { // also used by the end, which flows into this picture
  reset(locker().S); const settle = Math.exp(-Math.max(0, t + 0.12) * 9); kneelers(t, (d) => smooth(-0.3 + d * 1.4, 0.02 + d * 1.4, t + 0.1)); pleader(t, { lean: -0.12 * settle });
  const k = smooth(0, HK.war, t); cam(vlerp(V(0.1, 1.22, -2.35), V(0.04, 1.2, -1.78), k), vlerp(V(0, 0.96, 0), V(0, 1.02, 0), k), 47); lockerLight();
}
// the two armies round a TV; look: 0 = staring at each other .. 1 = watching the TV
const TROOPS = [['g1', 0.74, 0.12, 0], ['r1', -0.74, 0.12, 0.7], ['g2', 1.02, 0.78, 1.6], ['r2', -1.02, 0.78, 2.5]];
function troops(t, look, f, L = TROOPS, extra = () => ({})) { for (const [n, x, z, ph] of L) { const h = C[n], a = { x: -x * 0.6, z: z - 0.1 }, b = { x: -x * 0.25, z: -0.85 }, g = { x: lerp(a.x, b.x, look), z: lerp(a.z, b.z, look) }, yaw = facing(x, z, g.x, g.z), p = { ...POSES.stand, torsoX: lerp(-0.1, -0.04, look), headX: lerp(0.02, -0.06, look), shX: [0.25, 0.25], elX: [0.7, 0.7], shZ: [-0.22, 0.22], torsoZ: 0.01 * Math.sin(t * 2 + ph), ...extra(n, ph) }; person(h, x, 0, z, yaw, p, f(n, ph)); } }
function tanks(t, down = 0, sp = 1.62, z = 2.9) { for (const [k, s] of [['tankG', 1], ['tankT', -1]]) { const g = put(G[k]()); g.position.set(s * sp, 0, z); g.rotation.y = s * 0.52; g.userData.barrel.rotation.x = 0.1 - 0.52 * down; } }
const frontLight = (r = 3.6, z = 0.6) => front().S.userData.focus(0, 0.9, z, r, [-0.55, 0.62, -0.7], [0.5, 0.15, -1]);
const hook = {
  scene(t) {
    if (t < HK.war) return kneelShot(t);
    reset(locker().S); kneelers(t, () => 1, MATES.slice(0, 4)); const q = smooth(HK.stop - 0.2, HK.stop, t); pleader(t, { palm: vlerp(V(-0.3, 0.34, -0.42), V(-0.2, 0.52, -0.52), q) }); lockerLight(); tvCam.position.set(0.05, 1.2, -1.42); tvCam.lookAt(0, 1.1, 0); renderer.setRenderTarget(TV_RT); renderer.render(cur, tvCam); renderer.setRenderTarget(null);
    reset(front().S); const u = t - HK.war, look = smooth(0.18, 0.42, u), st = t > HK.stop - 0.05; { const q = put(G.tv()); q.position.set(0, 0, 0.1); q.scale.setScalar(0.86); } tanks(t, 0, 1.75, 3.1);
    troops(t, look, () => (look < 0.5 ? { brow: -1, smile: -0.5 } : st ? { open: 0.8, wide: 0.7, brow: 1, smile: 0 } : { open: 0.3, brow: 0.9, wide: 0.4, smile: 0 }), TROOPS, (n) => (n[1] === '2' ? { headX: 0.02 } : {}));
    const k = smooth(HK.war, SH.hook.t1, t); cam(vlerp(V(0.0, 1.5, -4.3), V(0.0, 1.45, -3.75), k), V(0, 1.08, 0), 50); shake(t, HK.stop, 0.014); frontLight();
  },
  over(t) {
    if (t < HK.war) pill(fx, 'TRUE STORY', W / 2, 262, { size: 52, bg: 'rgba(211,19,42,0.95)', scale: 1 });
    else { const p = project(V(0, 1.55, 0)), s = pop(t, HK.stop, 0.14); if (s > 0) { label(fx, 'STOP!', W / 2, 350, { size: 250, color: '#ffd60a', scale: s, rot: -0.05, strokeW: 34 }); const u = t - HK.stop; if (u < 0.3) lines(W / 2, 350, 330, 1000, 22, 0.75 * (1 - u / 0.3), t); } void p; }
    flash(t, HK.war, 0.4, 0.12);
  },
};

// ================================================================= 2. A war splits the country
const SP = { year: wordT('split', 'in2002') + 0.32, war: wordT('split', 'war') - 0.05, split: wordT('split', 'split') + 0.02, name: wordT('split', 'ivorycoast') }, GAP = 0.44;
const SOLD = Array.from({ length: 22 }, (_, i) => { const s = i % 2, j = Math.floor(i / 2), lon = -7.9 + j * 0.44 + (s ? 0.12 : -0.05); return { s, lon, lat: frontAt(lon) + (s ? -0.36 : 0.38) - (j % 3 === 1 ? (s ? 0.18 : -0.18) : 0), id: [2, 3, 5, 9, 11][i % 5] + i * 7, ph: i * 1.7 }; });
const DARK = [0x6b4128, 0x86532f, 0x925f3b, 0x754729];
function minis(t, gap, go, mood = POSE.point, clear = null) { // little soldiers walk up to the front line; mood(i) = what they do when they are there
  army(SOLD.map((a, i) => { const k = clamp(go * 1.25 - 0.25 * ((i * 7) % 11) / 11), lat = a.lat + (a.s ? -1 : 1) * 1.1 * (1 - k), [x, z] = geo2(a.lon, lat), mv = k > 0.01 && k < 0.99, m = typeof mood === 'function' ? mood(i) : mood; return { id: i, x, z: z + (a.s ? -1 : 1) * gap / 2, y: H0 + (mv ? 0.006 * Math.abs(Math.sin(t * 16 + i)) : 0), yaw: a.s ? Math.PI : 0, pose: mv ? POSE.run(t * 15 + a.ph) : m, shirt: a.s ? 0x5f8a42 : 0xc79a58, shorts: a.s ? 0x3e5a30 : 0x8a673a, skin: DARK[i % 4], hair: a.s ? 0x3e5a30 : 0xb0894f, v: 0, s: go > 0 && !(clear && Math.hypot(x - clear.x, z + (a.s ? -1 : 1) * gap / 2 - clear.z) < 0.27) ? 0.088 : 0 }; }));
}
const mapLight = () => map().S.userData.focus(0, 0, 0, 1.7, [0.55, 0.7, -0.35], [-0.8, 0.4, -0.3]);
const split = {
  scene(t) {
    const M = map(); reset(M.S); const u = t - SP.split, g = u < 0 ? 0.004 * Math.sin(t * 70) * smooth(SP.war, SP.split, t) : GAP * easeOutBack(clamp(u / 0.42)); M.setGap(Math.max(0, g), u > 0 ? 0.035 * Math.min(1, u * 4) : 0); M.town.visible = true; minis(t, Math.max(0, g), smooth(SP.war - 0.75, SP.split - 0.02, t));
    for (const [k, s, lon] of [['tankG', -1, -6.6], ['tankT', 1, -4.2]]) { const go = smooth(SP.war - 0.6, SP.split, t), q = put(G[k]()), [x, z] = geo2(lon, 7.26 + s * lerp(1.7, 0.75, go)); q.position.set(x, H0, z + s * Math.max(0, g) / 2); q.rotation.y = s < 0 ? Math.PI + 0.5 : 0.6; q.scale.setScalar(0.066 * go); q.userData.barrel.rotation.x = 0.1; }
    if (u > 0 && u < 1.3) for (let i = 0; i < 26; i++) { const lon = -8.3 + i * 0.21, [x, z] = geo2(lon, 7.26), r = CFR[i]; puff(i, V(x + 0.04 * (r[0] - 0.5), 0.1 + (0.1 + 0.25 * r[1]) * easeOut3(u / 1.1), z + (r[2] - 0.5) * 0.3), 0.14 + 0.36 * u * (0.5 + r[3]), 0.75 * (1 - u / 1.3), 0xe8cfa6); }
    const k = smooth(SH.split.t0, SP.split, t), k2 = smooth(SP.split, SH.split.t1, t); cam(vlerp(vlerp(V(0.25, 2.1, -2.0), V(0, 2.0, -1.75), k), V(-0.12, 2.35, -1.75), k2), vlerp(V(0, 0, 0.02), V(0, 0, -0.03), k2), 47); shake(t, SP.split, 0.035); mapLight();
  },
  over(t) {
    const d = smooth(SP.split, SP.split + 0.3, t); if (d > 0) { fx.fillStyle = `rgba(24,20,60,${0.2 * d})`; fx.fillRect(0, 0, W, H); }
    stamp('2002', W / 2, 270, t, SP.year, { size: 150, color: '#d3132a', rot: -0.05, alpha: 1 });
    const N = project(V(0.08, H0, 0.62)), Q = project(V(0.1, H0, -0.62)); pill(fx, 'REBELS', N.x, N.y - 20, { size: 58, scale: pop(t, SP.split + 0.25, 0.18), bg: 'rgba(150,98,32,0.95)' }); pill(fx, 'GOVERNMENT', Q.x, Q.y - 70, { size: 58, scale: pop(t, SP.split + 0.42, 0.18), bg: 'rgba(42,92,40,0.95)' });
    if (t > SP.split && t < SP.split + 0.12) flash(t, SP.split, 0.5, 0.12);
  },
};

// ================================================================= 3. The World Cup, for the first time ever
const CU = { cup: wordT('cup', 'worldcup') - 0.1, first: wordT('cup', 'first') - 0.04 }, CZ = 88;
const cup = {
  scene(t) {
    const N = stadium(); reset(N.S); crowd(t, 1); const L = [['dro', 0, 0, 0], ['t1', 0.72, 0.35, 1.2], ['t2', -0.74, 0.3, 2.3], ['t3', 0.36, 1.05, 3.6], ['t4', -0.4, 1.1, 0.6], ['t5', 1.12, 1.2, 4.4], ['t6', -1.16, 1.15, 5.3]];
    if (t < CU.cup) { // the whole team runs at us and jumps
      const u = t - SH.cup.t0, run = u < 0.55, w = Math.max(0, u - 0.55); for (const [n, x, z, ph] of L) { const h = C[n], q = 3.0 * (1 - easeOut3(clamp(u / 0.6))), p = run ? { ...runPose(t * 15 + ph), shX: [2.5, 2.6], shZ: [-0.5, 0.5], elX: [0.3, 0.3], headX: 0.14 } : cheer(t, ph); person(h, x * 1.05, run ? 0 : hop(w + ph * 0.04, 0, 0.26), CZ + z + q * (1 + 0.2 * Math.sin(ph)), x * -0.06, p, { ...JOY, open: 0.7 + 0.3 * Math.sin(t * 6 + ph) }); }
      confetti(t, [0, 1.8, CZ - 0.6], [4.4, 4, 3.4], smooth(0.3, 0.9, u)); cam(vlerp(V(0.35, 0.85, CZ - 4.6), V(0, 1.05, CZ - 3.7), smooth(0, 1.5, u)), V(0, 1.42, CZ), 52); sun(0, CZ, 4);
    } else {
      const u = t - CU.cup, h = C.dro, y = hop(u, 0, 0.05), p = { ...POSES.stand, headX: 0.12, torsoX: 0.04 }, T = V(0, 2.02 + y + 0.02 * Math.sin(t * 6), CZ - 0.26), w = 0.24; person(h, 0, y, CZ, 0, p, {}); reachBoth(h, p, T.clone().add(V(-w, -0.06, 0.02)), T.clone().add(V(w, -0.06, 0.02)), [2.4, 0.25, 0.5]); person(h, 0, y, CZ, 0, p, { ...JOY, open: 0.9, eyeY: 0.35 });
      const k = put(G.ticket()); k.position.copy(T).add(V(0, 0.06, -0.095)); k.rotation.set(0, 0.1 * Math.sin(t * 4), 0.05 * Math.sin(t * 6)); k.scale.setScalar(lerp(1.7, 1.12, easeOut3(u / 0.18)));
      for (const [n, x, z, ph] of L.slice(1)) { const m = C[n], s = Math.sign(x), q = cheer(t, ph); if (Math.abs(x) < 0.8 && z < 0.6) { q.shX = s > 0 ? [2.3, 2.7] : [2.7, 2.3]; q.shZ = [-0.2, 0.2]; } person(m, x * 1.0, hop(t, ph, 0.13), CZ + z + 0.15, -x * 0.12, q, { ...JOY, eyeY: 0.3, eyeX: x * 0.4, open: 0.6 + 0.4 * Math.sin(t * 5 + ph) }); }
      confetti(t, [0, 2, CZ - 0.5], [3.6, 3.6, 2.6]); cam(vlerp(V(0.18, 1.35, CZ - 2.95), V(-0.05, 1.42, CZ - 2.55), smooth(CU.cup, SH.cup.t1, t)), V(0, 1.68, CZ), 48); sun(0, CZ, 2.6);
    }
  },
  over(t) {
    if (t < CU.cup) stamp('2005', W / 2, 270, t, SH.cup.t0 + 0.3, { size: 150, color: '#16914c', rot: 0.04 });
    if (t >= CU.cup) { const c = project(G.ticket().position); fx.save(); fx.beginPath(); fx.rect(0, 0, W, H); [[-0.31, -0.15], [0.31, -0.15], [0.31, 0.15], [-0.31, 0.15]].forEach(([x, y], i) => { const q = project(G.ticket().localToWorld(V(x, y, 0))); fx[i ? 'lineTo' : 'moveTo'](q.x, q.y); }); fx.closePath(); fx.clip('evenodd'); rays(c, t, 0.42 * smooth(CU.cup, CU.cup + 0.25, t), 640); fx.restore(); /* behind the ticket, and faded out before the faces */ for (const [x, y, ph] of [[-0.26, 0.12, 0], [0.24, 0.13, 1.7], [0.28, -0.1, 3.1], [-0.2, -0.13, 4.4]]) { const q = Math.max(0, Math.sin(t * 5 + ph)) ** 6, p = project(G.ticket().localToWorld(V(x, y, -0.03))); sparkle(p.x, p.y, 74 * q, q, t + ph); } flash(t, CU.cup, 0.45, 0.14); }
  },
};

// ================================================================= 4. Drogba takes the microphone, and everybody goes down on their knees
const MI = { name: wordT('mic', 'didier') - 0.02, grab: wordT('mic', 'grabbed') + 0.06, up: wordT('mic', 'microphone') + 0.22, all: wordT('mic', 'and') - 0.05, down: wordT('mic', 'got') - 0.18, knees: wordT('mic', 'knees') };
const micS = {
  scene(t) {
    reset(locker().S); const h = C.dro;
    if (t < MI.all) {
      for (const [n, x, z, ph] of [['t1', 0.35, 1.45, 0], ['t2', -0.42, 1.3, 1.4], ['t4', -1.15, 1.5, 2.6], ['t5', 1.2, 1.55, 3.7]]) person(C[n], x, hop(t, ph, 0.17), z, x * -0.1, cheer(t, ph), { ...JOY, open: 0.6 + 0.4 * Math.sin(t * 6 + ph) });
      const r = C.rep, M0 = V(0.24, 1.3, -0.3), give = smooth(MI.grab, MI.grab + 0.12, t), rp = { ...POSES.stand, torsoX: -0.05, headX: 0.02 }; person(r, 0.86, 0, 0.0, 0.95, rp, {}); reach(r, rp, 0, vlerp(M0.clone().add(V(0.03, -0.05, 0)), V(0.5, 1.05, -0.12), give), [1.2, -0.1, 0.6]); person(r, 0.86, 0, 0.0, 0.95, rp, { smile: 0.8, open: give > 0.5 ? 0 : 0.4, brow: 0.6 });
      const e = easeOut3((t - SH.mic.t0) / 0.75), x = lerp(-1.25, -0.06, e), walk = e < 0.97, sm = smooth(MI.up - 0.2, MI.up + 0.15, t), p = walk ? { ...mixPose(runPose(t * 13), POSES.stand, 0.45 + 0.5 * e), torsoX: -0.06 } : { ...POSES.stand, torsoX: -0.03, headX: 0.02 }, f = { smile: lerp(1, -0.1, sm), open: t > MI.up + 0.1 ? 0.3 * Math.abs(Math.sin(t * 9)) : lerp(0.6, 0.1, sm), brow: lerp(0.5, 0.8, sm), sad: 0.5 * sm, eyeX: -0.5 * (1 - sm) }; p.headY = -0.35 * (1 - sm);
      person(h, x, 0, 0, walk ? -0.5 * (1 - e) : 0, p, f); const go = smooth(MI.name, MI.grab, t); if (t < MI.grab) { reach(h, p, 1, vlerp(h.torso.localToWorld(V(0.3, 0.1, -0.2)), M0.clone().add(V(0, -0.02, 0)), go), [1.2, 0.1, 0.7]); person(h, x, 0, 0, walk ? -0.5 * (1 - e) : 0, p, f); const g = put(G.mic()); g.position.copy(M0); g.rotation.set(0.2, 0, 0.25); } else { mic(h, p, smooth(MI.grab, MI.up, t), M0); setFace(h, f); }
      const k = smooth(SH.mic.t0, MI.all, t); cam(vlerp(V(0.05, 1.5, -2.75), V(-0.02, 1.56, -1.95), k), vlerp(V(0.08, 1.36, 0), V(-0.02, 1.48, 0), k), 47); lockerLight();
    } else {
      const d = (w) => smooth(MI.down + w, MI.down + w + 0.32, t), k0 = d(0); kneelers(t, (w) => d(0.14 + w * 1.0)); const p = mixPose({ ...POSES.stand, torsoX: -0.03 }, { ...KNEEL, torsoX: -0.07 }, k0), b = Math.max(0, t - MI.down - 0.32); p.torsoX -= 0.1 * Math.exp(-b * 9) * (b > 0 ? 1 : 0); person(h, 0, 0, 0, 0, p, {}); reach(h, p, 0, h.torso.localToWorld(vlerp(V(-0.26, 0.1, -0.2), V(-0.3, 0.34, -0.42), k0)), [1, -0.3, 0.8]); mic(h, p); setFace(h, { ...PLEAD, ...TALK(t, 0.5) });
      cam(vlerp(V(0.3, 1.25, -3.75), V(0.05, 1.05, -3.1), smooth(MI.all, SH.mic.t1, t)), V(0, lerp(1.28, 0.9, smooth(MI.down, MI.down + 0.5, t)), 0.2), 50); for (let i = 0; i < 7; i++) shake(t, MI.down + 0.3 + i * 0.05, 0.004); lockerLight();
    }
  },
  over(t) {
    viewfinder(t); if (t < MI.all) { const s = pop(t, MI.name, 0.18); if (s > 0) { pill(fx, 'DIDIER DROGBA', W / 2 + 40, 372, { size: 74, scale: s, bg: 'rgba(255,122,20,0.96)' }); flagCI(W - 160, 256, 74, pop(t, MI.name + 0.15, 0.16)); } } else flash(t, MI.all, 0.3, 0.12);
  },
};

// ================================================================= 5. Please, put down your weapons
const PL = { please: wordT('plea', 'please') - 0.03, down: wordT('plea', 'put') - 0.06, weap: wordT('plea', 'weapons'), hats: wordT('plea', 'your') - 0.02 };
const plea = {
  scene(t) {
    if (t < PL.down) {
      reset(locker().S); kneelers(t, () => 1); const q = smooth(PL.please - 0.12, PL.please + 0.05, t); pleader(t, { face: { sad: 0.8, brow: 1, open: t > PL.please ? 0.2 + 0.6 * Math.abs(Math.cos((t - PL.please) * 8)) : 0.3 * Math.abs(Math.sin(t * 12)) }, palm: vlerp(V(-0.3, 0.34, -0.42), V(-0.21, 0.42, -0.5), q) }); cam(vlerp(V(0.05, 1.27, -1.5), V(0.02, 1.27, -1.22), smooth(SH.plea.t0, PL.down, t)), V(-0.01, 1.15, 0), 46); lockerLight(0, 0.3, 1.6);
    } else {
      reset(front().S);
      if (t < PL.hats) { // two tanks, nose to nose: both let their barrels hang
        const dn = smooth(PL.down + 0.1, PL.down + 0.42, t), b = Math.max(0, t - PL.down - 0.42), D = dn + (b > 0 ? 0.12 * Math.exp(-b * 8) * Math.cos(b * 30) : 0); for (const [k, s] of [['tankG', 1], ['tankT', -1]]) { const g = put(G[k]()); g.position.set(s * 1.36, 0, 0.35); g.scale.setScalar(0.64); g.rotation.y = s * Math.PI / 2; g.userData.barrel.rotation.x = 0.16 - 0.72 * D; }
        cam(vlerp(V(0.1, 1.2, -4.5), V(0, 1.1, -4.1), smooth(PL.down, PL.hats, t)), V(0, 0.72, 0.4), 47); frontLight(3.2, 0.4); return;
      }
      tanks(t, 1, 1.5, 3.4); const hold = smooth(PL.hats - 0.3, PL.hats, t), low = smooth(PL.hats + 0.02, PL.hats + 0.62, t), upA = smooth(PL.hats + 0.72, PL.hats + 1.05, t); void hold; // helmets go down on the ground
      const L = [['g1', 0.5, 0.1, 0], ['r1', -0.5, 0.1, 0.04], ['g2', 0.98, 0.85, 0.1], ['r2', -0.98, 0.85, 0.14]]; for (const [n, x, z, d] of L) { const h = C[n], s = Math.sign(x), yaw = s * 0.3, l = clamp(low * 1.15 - d), sq = Math.sin(Math.PI * 0.5 * l) * 0.95 * (1 - upA), p = mixPose({ ...POSES.stand, headX: -0.04 }, { ...POSES.stand, hipX: [1.15, 0.75], knee: [-1.75, -1.65], hipZ: [-0.12, 0.12], torsoX: -0.42, headX: 0.2 }, sq); person(h, x, 0, z, yaw, p, {});
        const fr = V(x - s * 0.14, 0, z - 0.5), mid = V(x - s * 0.1, 1.15, z - 0.36), g = vlerp(mid, fr.clone().add(V(0, 0.02, 0)), l); const hm = h.helmet; put(hm); hm.position.copy(g).add(V(0, -P.HELMET_Y, 0)); hm.rotation.set(0, yaw, 0); const sd = V(0.135, 0.05, 0); if (l < 0.985) { const c = sd.clone(), a = sd.clone(); a.x *= -1; reachBoth(h, p, g.clone().add(a), g.clone().add(c), [1.2, 0.1, 0.9]); } person(h, x, 0, z, yaw, p, { brow: 0.6, sad: 0.4 * (1 - upA), smile: lerp(0.1, 0.8, upA), open: 0.05 }); }
      const v = put(G.dove()), land = smooth(PL.hats + 0.12, PL.hats + 0.62, t), to = V(-0.36, 0.235, -0.4); v.position.copy(vlerp(V(-1.0, 2.5, 0.2), to, land)); v.rotation.y = lerp(-1.3, 0.2, land); v.scale.setScalar(1.7); v.userData.flap(0.9 * Math.sin(t * 34), land < 0.97 ? 1 : 0);
      cam(vlerp(V(0.1, 1.55, -3.9), V(0, 1.45, -3.45), smooth(PL.hats, SH.plea.t1, t)), V(0, 0.92, 0.3), 47); frontLight(3.2, 0.8);
    }
  },
  over(t) {
    if (t < PL.down) { viewfinder(t, 1, t < PL.please); const m = project(headAt(C.dro, 0, 0.066, -0.13)); bubble('PLEASE!', W / 2 + 10, 330, pop(t, PL.please, 0.16), { size: 130, tx: m.x + 60, ty: m.y - 395, color: '#d3132a', rot: -0.03 }); }
    else { flash(t, PL.down, 0.4, 0.14); flash(t, PL.hats, 0.25, 0.1); }
  },
};

// ================================================================= 6. It helped: both sides start talking again
const HE = { helped: wordT('help', 'helped') - 0.03, both: wordT('help', 'both') - 0.05, talk: wordT('help', 'talking') - 0.05 };
const help = {
  scene(t) {
    if (t < HE.both) {
      const M = map(); reset(M.S); const g = lerp(GAP, 0.1, easeOut3((t - SH.help.t0 - 0.08) / 0.6)); M.setGap(g, 0.02 * (g / GAP)); minis(t, g, 1, POSE.shrug); cam(vlerp(V(-0.12, 2.35, -1.75), V(0, 2.1, -1.65), smooth(SH.help.t0, HE.both, t)), V(0, 0, -0.02), 47); mapLight();
    } else {
      reset(front().S); tanks(t, 1, 1.75, 4.6); const sh = smooth(HE.talk - 0.12, HE.talk + 0.15, t), K0 = V(0.0, 1.14, -0.28), shk = 0.07 * Math.sin((t - HE.talk) * 17) * (sh > 0.99 ? 1 : 0) * Math.exp(-Math.max(0, t - HE.talk - 0.3) * 2);
      for (const [n, x, z, ph] of [['g1', 0.36, -0.05, 0], ['r1', -0.36, -0.05, 2.1], ['g2', 1.15, 0.75, 1], ['r2', -1.15, 0.75, 3]]) { const h = C[n], s = Math.sign(x), near = n[1] === '1', yaw = s * (near ? 1.0 : 0.75), me = (Math.floor((t - HE.both) / 0.42) % 2 === 0) === (s > 0), p = { ...POSES.stand, headX: 0.02 + 0.05 * Math.sin(t * 6 + ph), headY: -s * 0.15 }; h.helmet.visible = false; person(h, x, 0, z, yaw, p, {}); if (near) { // right hand to right hand, palm on palm
          const iq = h.torso.getWorldQuaternion(new THREE.Quaternion()).invert(), q = armTo(`shake-${n}`, h.torso.worldToLocal(K0.clone().add(V(s * 0.012, 0, -s * 0.017))), V(0, 0, s).applyQuaternion(iq), V(-s, 0.05, 0).applyQuaternion(iq), [1.0, 0, 0, 0.7]), r = [p.shX[1], p.shZ[1], 0, p.elX[1]]; if (sh > 0) setArm(p, 1, q.map((v, k) => lerp(r[k], v, sh) + (k === 3 ? shk : 0))); if (me && sh < 0.5) { p.shX = [0.5 + 0.08 * Math.sin(t * 9), p.shX[1]]; p.elX = [1.75 + 0.25 * Math.sin(t * 12), p.elX[1]]; } }
        person(h, x, 0, z, yaw, p, { smile: 0.9, brow: 0.5, open: near && me ? 0.25 + 0.45 * Math.abs(Math.sin(t * 13)) : 0, eyeX: 0 }); }
      const v = put(G.dove()); v.position.copy(headAt(C.g1, 0, 0.275, 0.01)); v.scale.setScalar(1.35); v.rotation.y = 0.1 + 0.4 * Math.sin(t * 3); v.userData.flap(0, 0); cam(vlerp(V(-0.12, 1.5, -2.95), V(0.05, 1.48, -2.5), smooth(HE.both, SH.help.t1, t)), V(0, 1.2, 0), 47); frontLight(2.4, 0.2);
    }
  },
  over(t) {
    if (t < HE.both) { for (let i = 0; i < 7; i++) { const u = clamp((t - HE.helped - i * 0.03) / 0.7), p = project(V(0.72 - i * 0.24, H0, 0)); heart(p.x, p.y - (230 + 60 * Math.sin(i * 2.4)) * u, (1.25 + 0.4 * Math.sin(i * 1.7)) * pop(t, HE.helped + i * 0.03, 0.15), 1 - u ** 3, 0.2 * Math.sin(i * 2)); } }
    else { const n = Math.floor((t - HE.both) / 0.42), w = (t - HE.both) - n * 0.42, s = n % 2 === 0, h = project(headAt(C[s ? 'g1' : 'r1'], 0, 0.1, -0.1)); if (t < HE.talk + 0.1) bubble('. . .', s ? 590 : 750, 330, pop(w, 0.02, 0.14), { size: 120, tx: h.x + (s ? 135 : 10), ty: h.y - (s ? 95 : 185) }); else { const c = project(V(0, 1.16, -0.28)); heart(c.x, c.y - 330 - 40 * smooth(HE.talk, HE.talk + 0.6, t), 2.6 * pop(t, HE.talk + 0.12, 0.18), 1, -0.06); } flash(t, HE.both, 0.35, 0.12); }
  },
};

// ================================================================= 7. A big game, in the rebels' own city
const CI = { asked: wordT('city', 'asked'), big: wordT('city', 'big') - 0.1, reb: wordT('city', 'rebels') - 0.08, land: wordT('city', 'own') - 0.05 }, BK = (() => { const [x, z] = geo2(...CITY.bouake); return V(x, H0, z + 0.05); })();
const city = {
  scene(t) {
    const M = map(); reset(M.S); M.setGap(0.1, 0); const h = C.dro, a = smooth(CI.big, CI.reb, t), z0 = 1.36, p = { ...KNEEL, torsoX: lerp(-0.02, -0.5, a), headX: lerp(0.03, 0.1, a), headY: 0.06 * Math.sin(t * 3), torsoY: -0.1 * a }, talk = 0.15 + 0.5 * Math.abs(Math.sin(t * 11)), f = { smile: lerp(0.9, 0.5, a), open: t < CI.reb ? talk : 0.55, brow: 0.8, eyeY: lerp(0.05, -0.6, a) }; person(h, 0.02, 0, z0, 0, p, {});
    const hold = V(-0.27, 0.86, z0 - 0.42), T = vlerp(hold, BK.clone().add(V(-0.02, 0.62, 0.12)), a), drop = smooth(CI.reb, CI.land, t), bl = put(balls[0]()), up = V(0.33, 1.12 + 0.03 * Math.sin(t * 9), z0 - 0.3); reach(h, p, 0, T, [1.1, -0.1, 0.8]); reach(h, p, 1, vlerp(up, V(0.42, 0.72, z0 - 0.42), a), [1.5, 0.3, 1.7]); person(h, 0.02, 0, z0, 0, p, f);
    const hd = hand(h, 0), at = hd.clone().add(vlerp(V(0, 0.13, -0.04), V(0, -0.135, -0.03), a)); bl.position.copy(drop > 0 ? vlerp(at, BK.clone().add(V(0, 0.12, 0)), drop ** 1.6) : at); bl.userData.mesh.rotation.set(t * 2, t, 0); bl.visible = t < CI.land; const s = pop(t, CI.land, 0.22); M.town.visible = s < 0.5; if (s > 0) { const q = put(G.arena()); q.position.copy(BK); q.scale.setScalar(1.25 * s); for (let i = 0; i < 12; i++) { const w = t - CI.land, b = i * 0.52; puff(i, BK.clone().add(V(Math.cos(b) * (0.16 + 0.4 * w), 0.05 + 0.1 * w, Math.sin(b) * (0.13 + 0.35 * w))), 0.14 + 0.3 * w, 0.7 * (1 - w / 0.6), 0xffffff); } }
    minis(t, 0.1, 1, t > CI.land ? (i) => (i % 2 ? POSE.hands : POSE.shock) : POSE.shrug, t > CI.land ? BK : null); const k = smooth(CI.big - 0.1, CI.land, t); cam(vlerp(vlerp(V(0.1, 1.45, -1.1), V(0.05, 1.42, -0.9), smooth(SH.city.t0, CI.big, t)), V(0.0, 1.72, -1.62), k), vlerp(V(0, 0.86, z0), V(0, 0.4, 0.62), k), 47); shake(t, CI.land, 0.02); M.S.userData.focus(0, 0.5, 0.5, 1.9, [0.5, 0.7, -0.6], [-0.4, 0.25, -1]);
  },
  over(t) {
    if (t < CI.big) return; const p = project(BK.clone().add(V(0, 0.05, 0))), s = pop(t, CI.land + 0.05, 0.18); if (s > 0) { pill(fx, 'BOUAKÉ', p.x, p.y + 150, { size: 82, scale: s, bg: 'rgba(211,19,42,0.96)' }); }
  },
};

// ================================================================= 8. The leaders of both sides sing the same song
const SI = { sang: wordT('sing', 'sang') - 0.05, side: wordT('sing', 'side') - 0.03, both: wordT('sing', 'both') - 0.03 }, SZ = 70;
const heartHand = (h, p) => setArm(p, 1, armTo('heart', V(-0.05, 0.34, -0.178), V(0, 0, 1), V(-1, 0.3, -0.05), [0.6, 0.3, 0.8, 1.9]));
const sing = {
  scene(t) {
    const N = stadium(); reset(N.S); crowd(t, 0.0); const on = t > SI.sang, sw = on ? 0.05 * Math.sin((t - SI.sang) * 5.2) : 0, L = [['pres', 0.29, 0], ['reb', -0.29, 1]];
    for (const [n, x, i] of L) { const h = C[n], s = Math.sign(x), p = { ...POSES.stand, torsoZ: sw, headX: on ? 0.12 : 0.02, headY: on ? 0.03 * Math.sin(t * 3) : 0 }; const glare = !on && t > SH.sing.t0 + 0.35; person(h, x, 0, SZ, 0, p, {}); heartHand(h, p); const o = on ? 0.35 + 0.6 * Math.abs(Math.sin((t - SI.sang) * 5.2)) : 0; person(h, x, 0, SZ, 0, p, on ? { open: o, smile: 0.4, brow: 0.8, eyeY: 0.15 } : { smile: -0.3, brow: -0.4, eyeX: glare ? s * 0.95 : 0 }); void i; }
    if (on) { [['dro', 0.0], ['t1', 0.52], ['t2', -0.52], ['t3', 1.04], ['t4', -1.04]].forEach(([n, x], i) => { const h = C[n], p = { ...POSES.stand, torsoZ: sw, headX: 0.1 }; person(h, x, 0.32, SZ + 1.25, 0, p, {}); heartHand(h, p); person(h, x, 0.32, SZ + 1.25, 0, p, { open: 0.3 + 0.6 * Math.abs(Math.sin((t - SI.sang) * 5.2 + 0.2 * i)), smile: 0.4, brow: 0.7 }); }); }
    { const f = put(G.flag()); f.position.set(1.15, 0, SZ + 2.0); f.scale.setScalar(1.3); f.position.y = -0.55; f.userData.wave(t, -1); }
    if (!on) cam(vlerp(V(0, 1.62, SZ - 2.3), V(0, 1.62, SZ - 2.0), smooth(SH.sing.t0, SI.sang, t)), V(0, 1.42, SZ), 47); else { const k = smooth(SI.sang, SH.sing.t1, t); cam(vlerp(V(0.35, 1.25, SZ - 2.3), V(-0.12, 1.3, SZ - 2.95), k), V(0, 1.5, SZ + 0.3), 50); } sun(0, SZ + 0.5, 2.8);
  },
  over(t) {
    if (t < SI.sang) { for (const [n, tx, y, d, c] of [['pres', 'PRESIDENT', 395, 0.1, 'rgba(42,92,40,0.95)'], ['reb', 'REBEL LEADER', 285, 0.22, 'rgba(150,98,32,0.95)']]) { const p = project(headAt(C[n], 0, 0.3, 0)), s = pop(t, SH.sing.t0 + d + 0.1, 0.18), px = n === 'pres' ? 290 : 770; if (s > 0) { arrow(fx, px, y + 62, lerp(px, p.x, 0.75), Math.max(y + 130, p.y - 30), { width: 14, color: '#ffd60a', alpha: clamp(s) }); pill(fx, tx, px, y, { size: 54, scale: s, bg: c }); } } }
    else { const S2 = [[190, 640, 0.0, '#ffd60a', true], [900, 560, 0.25, '#ffffff', false], [120, 420, 0.55, '#ff9a4a', false], [960, 330, 0.8, '#5fe08f', true], [540, 330, 1.05, '#ffd60a', false], [250, 300, 1.3, '#ffffff', true], [820, 420, 1.55, '#ff9a4a', true]]; for (const [x, y, d, c, two] of S2) { const u = (t - SI.sang - d) / 1.3; if (u > 0 && u < 1) note(x + 24 * Math.sin(t * 5 + x), y - 150 * u, 1.35 * Math.min(1, u * 6), 1 - u ** 4, 0.2 * Math.sin(t * 4 + y), c, two); } flash(t, SI.sang, 0.3, 0.12); }
  },
};

// ================================================================= 9. Five-zero, and Drogba scores the last goal
const GO = { five: wordT('goal', '50') , dro: wordT('goal', 'and') + 0.05, kick: wordT('goal', 'scored') - 0.1, net: wordT('goal', 'last') + 0.02 };
const HITS = [[-1.9, 1.7, 0], [1.6, 0.8, 0], [0.2, 2.05, 0], [-0.9, 0.55, 0], [1.9, 1.9, 0]].map((q, i) => ({ to: V(q[0], q[1], -1.45), t: SH.goal.t0 + 0.2 + i * 0.13 }));
const goalS = {
  scene(t) {
    const N = stadium(); reset(N.S); crowd(t, 1); const gl = put(G.goal()); gl.position.set(0, 0, 0);
    if (t < GO.dro) {
      let last = null; HITS.forEach((q, i) => { const u = (t - q.t + 0.34) / 0.34, b = put(balls[i]()); if (u < 0) { b.visible = false; return; } const from = V(q.to.x * -0.6 + 0.6, 0.2, 13), w = Math.max(0, t - q.t); b.position.copy(u < 1 ? vlerp(from, q.to, u).add(V(0, 0.8 * Math.sin(Math.PI * u), 0)) : V(q.to.x + 0.1 * w, Math.max(0.11, q.to.y - 4.9 * w * w), -1.3 + 0.25 * Math.min(1, w))); b.userData.mesh.rotation.set(-t * 18, i, 0); if (u >= 0.97) last = [q, w]; }); if (last) gl.userData.setBulge(last[0].to.clone().add(V(0, 0, -0.1)), 0.6 * Math.exp(-last[1] * 4) + 0.08, V(0, 0.1, -1).normalize(), 0.55);
      const k = C.keep, w = t * 5; person(k, 0.55 * Math.sin(w), 0, 0.7, Math.PI, { ...POSES.keeper, shX: [2.6, 2.6], shZ: [-0.6, 0.6], elX: [0.3, 0.3], headX: 0.1, headY: 0.4 * Math.sin(w * 1.7) }, { open: 0.9, brow: 1, wide: 0.6, smile: -0.4 }); cam(vlerp(V(0.2, 1.2, -5.4), V(0, 1.25, -4.9), smooth(SH.goal.t0, GO.dro, t)), V(0, 1.55, 4), 55); for (const q of HITS) shake(t, q.t, 0.008); sun(0, 3, 7);
    } else {
      const h = C.dro, run = t < GO.kick - 0.2, u = t - GO.kick, z0 = 5.2, B0 = V(0.84, 0.11, z0 - 0.42), B1 = V(0.74, 1.45, -1.35), v = clamp(u / (GO.net - GO.kick)), b = put(balls[4]()), q = run ? B0.clone().add(V(0, 0, 4.4 * (GO.kick - 0.2 - t))) : B0, c = t - GO.net;
      b.position.copy(u < 0 ? q : c < 0 ? vlerp(B0, B1, v).add(V(0, 0.45 * Math.sin(Math.PI * v), 0)) : V(B1.x, Math.max(0.11, B1.y - 4.9 * c * c), B1.z + 0.2 * Math.min(1, c))); b.userData.mesh.rotation.set(-t * (u < 0 ? 11 : 20), 0, 0); gl.userData.setBulge(V(B1.x, B1.y, -1.45), c < 0 ? 0 : 0.62 * Math.exp(-c * 2.6) * Math.abs(Math.cos(c * 7)) + 0.12, V(-0.1, 0.1, -1).normalize(), 0.6);
      if (c < 0.1) { const ph = u < 0 ? 0.55 * clamp((u + 0.2) / 0.2) : 0.55 + 0.45 * clamp(u / 0.2), p = run ? runPose(t * 15) : kickPose(ph); p.headX = 0.05; person(h, 1.0, 0, z0 + (run ? 4.4 * (GO.kick - 0.2 - t) : 0), 0.1, p, { open: 0.5, brow: -0.4, smile: 0.3 }); } else { const w = c - 0.1; person(h, 1.0 - 1.2 * w, 0, z0 - 4.4 * w, 0.2, { ...runPose(w * 14), shX: [2.0, 2.0], shZ: [-0.9, 0.9], elX: [0.25, 0.25], headX: 0.15 }, JOY); }
      const kd = smooth(GO.kick + 0.02, GO.kick + 0.5, t), k = C.keep, kp = mixPose({ ...POSES.keeper, headX: 0.1 }, { ...POSES.stand, ground: false, shX: [2.95, 2.95], shZ: [-0.1, 0.1], elX: [0.2, 0.2], hipX: [0.1, 0.5], knee: [-0.3, -1.0], headX: 0.2 }, clamp(kd * 1.6)), ld = clamp((t - GO.net + 0.02) / 0.3) ** 2; person(k, lerp(-0.2, -0.45, kd), 0, 0.7, Math.PI, kp, kd > 0 ? { open: 1, wide: 0.8, brow: 1, smile: -0.2 } : { brow: -0.4, open: 0.1 }); k.holder.rotation.z = 1.05 * kd + 0.44 * ld; k.holder.position.y = lerp(0.75 * Math.sin(Math.PI * Math.min(0.72, kd * 0.72)), 0.17, ld);
      { const q = smooth(GO.net + 0.05, SH.goal.t1, t); cam(vlerp(V(0.25, 1.1, -4.3), V(0.2, 1.2, -3.7), smooth(GO.dro, SH.goal.t1, t)), vlerp(V(0.45, 1.45, 4), V(0.3, 1.5, 4), smooth(GO.kick, GO.net, t)), lerp(48, 40, q)); } shake(t, GO.net, 0.03); sun(0, 3.5, 7); if (c > 0) confetti(t, [0, 2.2, 1], [6, 4.4, 5], smooth(0, 0.3, c));
    }
  },
  over(t) {
    const n = t < GO.dro ? HITS.filter((q) => t >= q.t).length : t >= GO.net ? 5 : 4, tn = t < GO.dro ? (HITS[n - 1]?.t ?? 0) : t >= GO.net ? GO.net : GO.dro, b = 1 + 0.22 * Math.exp(-Math.max(0, t - tn) * 14); scoreboard(n, W / 2, 330, b, t >= GO.net || (t < GO.dro && n === 5));
    if (t >= GO.dro && t < GO.net) pill(fx, 'REPLAY', W / 2, 520, { size: 60, bg: 'rgba(211,19,42,0.95)', scale: pop(t, GO.dro + 0.06, 0.16) });
    if (t >= GO.net) { stamp('GOAL!', W / 2, 610, t, GO.net + 0.05, { size: 170, color: '#ff7a14', rot: -0.07 }); } flash(t, GO.dro, 0.35, 0.12);
  },
};
function scoreboard(n, x, y, s, gold) { fx.save(); fx.translate(x, y); fx.scale(s, s); fx.shadowColor = 'rgba(0,0,0,0.5)'; fx.shadowBlur = 30; fx.fillStyle = '#12141c'; fx.beginPath(); fx.roundRect(-330, -112, 660, 224, 44); fx.fill(); fx.shadowColor = 'transparent'; fx.lineWidth = 8; fx.strokeStyle = gold ? '#ffd60a' : '#ffffff'; fx.stroke(); fx.fillStyle = gold ? '#ffd60a' : '#fff'; fx.font = '900 190px InterB, sans-serif'; fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.fillText(`${n}–0`, 0, 10); fx.restore(); }

// ================================================================= 10. ...because (he slides on his knees, right into the first picture)
const EN = { fade: T_END - 0.22 };
const end = {
  scene(t) {
    const N = stadium(); reset(N.S); crowd(t, 1); const u = t - SH.end.t0, D = SH.end.t1 - 1 - SH.end.t0, e = easeOut3(u / (D - 0.18)), z = 80 + 5.2 * (1 - e), v = (1 - clamp(u / (D - 0.18))) ** 2, h = C.dro, cl = smooth(EN.fade - 0.12, T_END, t), p = { ...KNEEL, torsoX: lerp(0.16, -0.12, smooth(0.3, 1, u / D)), headX: 0.05, shZ: [-0.12, 0.12] };
    person(h, 0, 0, z, 0, p, {}); const open = (i) => h.torso.localToWorld(V((i ? 1 : -1) * 0.62, 0.62 + 0.03 * Math.sin(t * 9 + i), -0.2)); reach(h, p, 0, vlerp(open(0), h.torso.localToWorld(V(-0.3, 0.34, -0.42)), cl), [1.5, -0.8, 0.4]); reach(h, p, 1, vlerp(open(1), h.torso.localToWorld(V(0.07, 0.5, -0.28)), cl), [1.5, 0.8, 0.4]); person(h, 0, 0, z, 0, p, { ...JOY, open: lerp(1, 0.4, cl), smile: lerp(1, 0.2, cl) });
    for (let i = 0; i < 16; i++) { const r = CFR[i], a = (t * 3 + r[0]) % 1; puff(i, V((i % 2 ? 1 : -1) * (0.16 + 0.35 * a * r[1]), 0.05 + 0.25 * a * r[2], z + 0.1 + 1.1 * a), 0.12 + 0.3 * a, 0.65 * v * (1 - a), 0xd9f0c0); }
    for (const [n, x, dz, ph] of [['t1', 0.85, 2.2, 0], ['t2', -0.9, 2.5, 1.8], ['t3', 0.4, 3.3, 3], ['t4', -0.45, 3.5, 4.4]]) person(C[n], x, 0, 80 + dz + 3.4 * (1 - e) , -x * 0.1, { ...runPose(t * 14 + ph), shX: [2.5, 2.6], shZ: [-0.5, 0.5], elX: [0.3, 0.3], headX: 0.12 }, { ...JOY });
    confetti(t, [0, 1.9, 80.6], [4, 4, 4], 0.7); const k = smooth(0, D, u); cam(vlerp(V(0.45, 0.75, 80 - 3.3), V(0.1, 1.22, 80 - 2.35), k), V(0, lerp(1.0, 0.96, k), lerp(z, 80, k)), 47); sun(0, 81, 3.4);
  },
  over(t) { void t; },
};

// ---------------------------------------------------------------- frame
const SHOTS = { hook, split, cup, mic: micS, plea, help, city, sing, goal: goalS, end };
const FLASH = SHOT_LIST.slice(1).map((s) => [s.t0, s.id === 'sing' ? 0.22 : 0.3]);
window.BLUR = 1;
const capY = (t) => (t >= HK.war && t < SH.hook.t1 ? 1330 : t >= SH.split.t0 && t < SH.split.t1 ? 1500 : t >= SH.cup.t0 && t < CU.cup ? 1300 : t >= SH.help.t0 && t < HE.both ? 1480 : t >= SH.city.t0 && t < CI.big ? 1330 : t >= CI.big && t < SH.city.t1 ? 1130 : t >= PL.down && t < PL.hats ? 1480 : 1235);
window.renderFrame = (t) => {
  const frame = Math.round(t * 30), sh = SHOT_LIST.find((s) => t >= s.t0 && t < s.t1) ?? SHOT_LIST.at(-1), X = SHOTS[sh.id];
  bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H); glc.style.visibility = 'visible'; X.scene(t); renderer.render(cur, camera);
  if (t > EN.fade) { // the end melts into the very first picture
    bg.drawImage(glc, 0, 0); kneelShot(t - T_END); renderer.render(cur, camera); bg.globalAlpha = smooth(EN.fade, T_END - 0.03, t); bg.drawImage(glc, 0, 0); bg.globalAlpha = 1; glc.style.visibility = 'hidden';
  }
  vignette(0.24); X.over?.(t, frame); if (t > EN.fade) pill(fx, 'TRUE STORY', W / 2, 262, { size: 52, bg: 'rgba(211,19,42,0.95)', scale: smooth(EN.fade, T_END - 0.03, t) }); grain(frame, 0.03);
  for (const [a, k] of FLASH) flash(t, a, k, 0.12);
  drawCaptions(t, capY(t)); return sh.id;
};
window.renderCover = () => {
  bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H); glc.style.visibility = 'visible'; reset(locker().S); kneelers(1, () => 1); pleader(1, { face: { open: 0.4 } }); cam(V(0.05, 1.2, -2.25), V(0, 1.02, 0), 47); lockerLight(); renderer.render(cur, camera); vignette(0.35);
  label(fx, 'HE ASKED', W / 2, 250, { size: 150 }); label(fx, 'A WAR', W / 2, 1330, { size: 190 }); label(fx, 'TO STOP', W / 2, 1530, { size: 200, color: '#ffd60a' }); grain(1, 0.03);
};
window.EVENTS = { cuts: SHOT_LIST.map((x) => x.t0), ids: ORDER, hk: HK, sp: SP, cu: CU, mi: MI, pl: PL, he: HE, ci: CI, si: SI, go: GO, hits: HITS.map((q) => q.t), en: EN, end: T_END };
window.TIMELINE = TL; window.READY = true;
