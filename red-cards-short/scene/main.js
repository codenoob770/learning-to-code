// "This soccer game had 53 red cards!" The true story of a match in Brazil in November 2026 that ended in the biggest pile of red cards ever.
// A 3D explainer short, rendered frame by frame. The people come from ../../soccer-short/scene/athlete.js (dressed in cast.js), the crowds of
// players from mob.js and everything else from props.js. Everybody is a cartoon stand-in; the scenes are illustrations.
import * as THREE from 'three';
import { RoomEnvironment } from '/soccer-short/node_modules/three/examples/jsm/environments/RoomEnvironment.js';
import { applyPose, mixPose, POSES, runPose, kickPose, faceAngle, rng, makeBall, makeGoal } from '/soccer-short/scene/world.js';
import { setFace, WIND } from '/soccer-short/scene/athlete.js';
import { makeSummer, PITCH } from '/fastest-goal-short/scene/summer.js';
import { makeWhistle, makeWristwatch } from '/fastest-goal-short/scene/props.js';
import { CAST } from './cast.js';
import { makeMob, POSE } from './mob.js';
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

// ---------------------------------------------------------------- the world: one stadium; people and things move to where they are needed
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const N = makeSummer(renderer), S = N.S; S.environment = env; S.environmentIntensity = 0.3; for (const b of N.boards) b.visible = false;
const camera = new THREE.PerspectiveCamera(60, W / H, 0.05, 900);
const { C, COACHES, KIDS } = CAST(renderer), mob = makeMob(renderer); S.add(mob.group);
const fans = []; S.traverse((o) => { if (o.isInstancedMesh && o.geometry.attributes.aPh) fans.push(o); });
const goal = makeGoal(); S.add(goal);
const G = { ball: makeBall(renderer), card: P.makeCard(), card2: P.makeCard(), list: P.makeList(renderer), pencil: P.makePencil(), pad: new THREE.Group(), bench: P.makeBench(), step: P.makeBleachers(7, 4.5), step2: P.makeBleachers(2, 3.4, 0.7, 0.42), cloud: P.makeCloud(), flag: P.makeLineFlag(), weed: P.makeTumbleweed(), pigeon: P.makePigeon(), whistle: makeWhistle(), watch: makeWristwatch(), boot: P.makeBoot(0xff5a2a),
  slip: P.makeSlip(renderer, [['FINE', 130, 150, '#d3132a'], ['R$ 100', 330, 128, '#15161a'], ['PAY UP!', 500, 78, '#15161a']]) };
{ const g = G.pad; P.mesh(g, P.B(0.19, 0.012, 0.25), P.std(0xb9772f, 0.6), 0, -0.007, 0); P.mesh(g, P.B(0.175, 0.004, 0.235), P.std(0xfffdf4, 0.85), 0, 0.001, 0); P.mesh(g, P.B(0.07, 0.014, 0.02), P.std(0xc7ccd4, 0.3, { metalness: 0.7 }), 0, 0.008, 0.115); }
const balls = Array.from({ length: 6 }, () => makeBall(renderer)), boots = [0xff5a2a, 0xf4f4f4, 0x2f7fe0, 0xffd21f].map(P.makeBoot);
const tongue = new THREE.Group(); { const m = P.mesh(tongue, new THREE.SphereGeometry(1, 24, 18), P.std(0xf0667c, 0.45), 0, -0.012, -0.014, 0.75, 0, 0); m.scale.set(0.0215, 0.0075, 0.034); }
const PROPS = [...Object.values(G), ...balls, ...boots, tongue]; for (const o of PROPS) if (!o.parent) S.add(o);
const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = true; m.frustumCulled = false; S.add(m); return m; };
const storm = inst(P.cardGeo, P.cardMat, 420), heads = inst(P.cardGeo, P.cardMat, 60), pile = inst(P.cardGeo, P.cardMat, 520), stars = inst(P.starGeo(), P.std(0xffcf1f, 0.3, { emissive: 0x8a5a00, emissiveIntensity: 0.4 }), 26);
const IM = [storm, heads, pile, stars], iM = new THREE.Matrix4(), iQ = new THREE.Quaternion(), iE = new THREE.Euler(), NIL = V(0, 0, 0);
const setI = (m, i, p, e, s) => { iQ.setFromEuler(iE.set(...e)); iM.compose(p, iQ, typeof s === 'number' ? V(s, s, s) : s); m.setMatrixAt(i, iM); };
const show = (o) => { o.visible = true; return o; };
function ghostTex() { const [c, x] = P.canvas(400, 900); x.strokeStyle = '#ffffff'; x.lineWidth = 17; x.lineCap = 'round'; x.setLineDash([38, 34]); x.fillStyle = 'rgba(255,255,255,0.2)'; const p = new Path2D(); p.arc(200, 115, 82, 0, 7); const b = new Path2D('M130 225 H270 Q345 225 352 300 L372 520 Q374 560 335 560 Q312 560 306 530 L292 400 V860 Q292 885 262 885 H226 Q210 885 208 860 L200 600 L192 860 Q190 885 174 885 H138 Q108 885 108 860 V400 L94 530 Q88 560 65 560 Q26 560 28 520 L48 300 Q55 225 130 225 Z'); for (const q of [p, b]) { x.fill(q); x.stroke(q); } x.setLineDash([]); x.fillStyle = '#ffd60a'; x.font = '900 190px InterB, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeStyle = '#111'; x.lineWidth = 26; x.lineJoin = 'round'; x.strokeText('?', 200, 390); x.fillText('?', 200, 390); return P.tex(c, renderer); }
const ghostM = new THREE.MeshBasicMaterial({ map: ghostTex(), transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }), ghosts = Array.from({ length: 9 }, () => { const m = new THREE.Mesh(P.PL(0.8, 1.8), ghostM); m.rotation.y = Math.PI; S.add(m); return m; });

function reset() {
  for (const h of Object.values(C.made)) { h.holder.visible = false; h.holder.rotation.set(0, 0, 0); h.M.face.color.set(0xffffff); if (h.shades) { h.shades.position.set(0, 0, 0); h.shades.rotation.set(0, 0, 0); h.shades.visible = true; } }
  for (const o of PROPS) { if (o.parent !== S) S.add(o); o.visible = false; o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); }
  for (const m of [...IM, ...ghosts, ...N.puffs]) m.visible = false; for (const f of fans) f.visible = true;
  N.flags[3].position.x = 34; goal.visible = false; mob.set([]); N.joy.k.value = 0; WIND.k.value = 0; goal.userData.setBulge(null, 0, V());
}
function person(h, x, y, z, yaw, p, f = {}) { if (h.holder.parent !== S) S.add(h.holder); h.holder.visible = true; h.holder.position.set(x, y, z); h.root.rotation.set(0, yaw, 0); applyPose(h, p); setFace(h, f); h.holder.updateMatrixWorld(true); return h; }
const hand = (h, i) => { h.holder.updateMatrixWorld(true); return (i ? h.handR : h.handL).getWorldPosition(V()); }, headAt = (h, x = 0, y = 0.1, z = 0) => { h.holder.updateMatrixWorld(true); return h.head.localToWorld(V(x, y, z)); };
const onHead = (h, o, x, y, z) => { h.head.add(o); o.visible = true; o.position.set(x, y, z); return o; };
const reachBoth = (h, p, a, b, g = [1, 0.1, 1]) => { reach(h, p, 0, a, [g[0], -g[1], g[2]]); reach(h, p, 1, b, g); return p; };
function puff(i, p, size, op, color = 0xffffff) { const s = N.puffs[i % N.puffs.length]; s.visible = op > 0.004; s.position.copy(p); s.scale.setScalar(size); s.material.opacity = op; s.material.color.set(color); }
const focus = (x, z, r) => { N.focus(x, z, r); N.sky.position.copy(camera.position); };
const crowd = (t, k = 1) => { N.joy.t.value = t; N.joy.k.value = k; };
// cards everywhere: falling, and lying in a heap round (x, z)
const CR = (() => { const r = rng(21); return Array.from({ length: 520 }, () => [r(), r(), r(), r(), r(), r(), r()]); })();
function rain(t, [x, y, z], [w, h, d], n = 420, s = 1, keep = () => true) { show(storm); for (let i = 0; i < 420; i++) { const [a, b, c, e, f, g] = CR[i], u = (((b - t * (0.5 + 0.35 * e) * 2.4 / h) % 1) + 1) % 1, p = V(x + (a - 0.5) * w + 0.12 * Math.sin(t * 3 + i), y + (u - 0.5) * h, z + (c - 0.5) * d); setI(storm, i, p, [t * (2 + 4 * f) + a * 9, t * (2 + 3 * g) + b * 9, c * 9], i < n && keep(p) ? s : 0); } storm.instanceMatrix.needsUpdate = true; }
function heap(x, z, n = 520, R0 = 1.5, top = 0.55, spread = 7) { show(pile); for (let i = 0; i < 520; i++) { const [a, b, c, e, f, g] = CR[i], in_ = i < 330, q = in_ ? Math.sqrt(b) * R0 : R0 + b * spread, y = in_ ? top * (1 - q / R0) * (0.25 + 0.75 * c) + 0.02 : 0.012; setI(pile, i, V(x + Math.cos(a * 6.283) * q, y, z + Math.sin(a * 6.283) * q), [-Math.PI / 2 + (in_ ? (e - 0.5) * 1.3 : (e - 0.5) * 0.16), (in_ ? (f - 0.5) * 1.1 : 0), g * 7], i < n ? 1 : 0); } pile.instanceMatrix.needsUpdate = true; }
// red cards that pop up over people's heads: list of [position, pop 0..1]
function cardsOver(L, t, s = 1.7) { show(heads); for (let i = 0; i < 60; i++) { const a = L[i]; if (!a || a[1] <= 0) { setI(heads, i, NIL, [0, 0, 0], 0); continue; } setI(heads, i, a[0].clone().add(V(0, 0.02 * Math.sin(t * 5 + i), 0)), [0, 0.35 * Math.sin(t * 4 + i), 0.12 * Math.sin(i * 2.3)], s * a[1]); } heads.instanceMatrix.needsUpdate = true; }

// ---- drawn on top
function counter(n, t, t0, o = {}) { // the big red card with the number of people who were sent off
  const s = (o.scale ?? 1) * pop(t, t0, 0.18), y = o.y ?? 430; if (s <= 0) return; const b = o.bump ? 1 + 0.12 * Math.exp(-o.bump * 16) : 1;
  fx.save(); fx.translate(o.x ?? W / 2, y); fx.rotate(o.rot ?? -0.06); fx.scale(s * b, s * b); fx.shadowColor = 'rgba(0,0,0,0.5)'; fx.shadowBlur = 34; fx.shadowOffsetY = 12; const w = 330, h = 400; fx.fillStyle = '#fff'; fx.beginPath(); fx.roundRect(-w / 2 - 12, -h / 2 - 12, w + 24, h + 24, 52); fx.fill(); fx.shadowColor = 'transparent';
  const g = fx.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, '#ff2f3c'); g.addColorStop(1, '#c4000f'); fx.fillStyle = g; fx.beginPath(); fx.roundRect(-w / 2, -h / 2, w, h, 42); fx.fill(); fx.restore();
  label(fx, String(n), (o.x ?? W / 2), y + 8, { size: 230, scale: s * b, rot: o.rot ?? -0.06, strokeW: 30 });
}
function burst(text, x, y, s, o = {}) { // a comic-book POW!
  if (s <= 0.01) return; const n = 13, R0 = o.r ?? 215; fx.save(); fx.translate(x, y); fx.rotate(o.rot ?? 0); fx.scale(s, s); const path = (k) => { fx.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI, q = (i % 2 ? 0.66 : 1 + 0.13 * Math.sin(i * 2.1)) * R0 * k; fx.lineTo(Math.cos(a) * q * 1.22, Math.sin(a) * q * 0.88); } fx.closePath(); };
  fx.lineJoin = 'round'; fx.shadowColor = 'rgba(0,0,0,0.4)'; fx.shadowBlur = 20; fx.fillStyle = '#15161a'; path(1.09); fx.fill(); fx.shadowColor = 'transparent'; fx.fillStyle = o.bg ?? '#ffd60a'; path(1); fx.fill(); fx.fillStyle = o.in ?? '#fff6c8'; path(0.76); fx.fill(); fx.restore();
  label(fx, text, x, y, { size: o.size ?? 104, color: o.color ?? '#e8101f', stroke: '#15161a', strokeW: 17, scale: s, rot: (o.rot ?? 0) - 0.06 });
}
function flagBR(x, y, h, a = 1) { const w = h * 1.43; fx.save(); fx.globalAlpha = a; fx.translate(x, y); fx.beginPath(); fx.roundRect(-w / 2, -h / 2, w, h, h * 0.1); fx.clip(); fx.fillStyle = '#1b9e4b'; fx.fillRect(-w / 2, -h / 2, w, h); fx.fillStyle = '#ffd60a'; fx.beginPath(); fx.moveTo(-w * 0.42, 0); fx.lineTo(0, -h * 0.4); fx.lineTo(w * 0.42, 0); fx.lineTo(0, h * 0.4); fx.fill(); fx.fillStyle = '#1a3f94'; fx.beginPath(); fx.arc(0, 0, h * 0.24, 0, 7); fx.fill(); fx.strokeStyle = '#fff'; fx.lineWidth = h * 0.045; fx.beginPath(); fx.arc(-h * 0.06, h * 0.32, h * 0.38, -2.1, -0.75); fx.stroke(); fx.restore(); }

const T_END = TL.duration, SHOCK = { open: 1, wide: 1, brow: 1, smile: -0.2 }, MAD = { open: 0.7, brow: -1, smile: -0.6 };
const HANDS_UP = { ...POSES.stand, shX: [2.65, 2.7], shZ: [-0.32, 0.32], elX: [0.35, 0.35], headX: 0.08 };
const wh = (h, on = true) => { if (on) { const w = onHead(h, G.whistle, 0, 0.066, -0.117); w.scale.setScalar(1.5); } };

// ================================================================= 1. FIFTY-THREE RED CARDS
const HK = { n53: wordT('hook', '53redcards') - 0.03 }, HZ = 90;
const DEAL = 0.1; // a new card every DEAL seconds
const hook = {
  blur: (t) => (t < HK.n53 ? 3 : 1),
  scene(t) {
    reset(); crowd(t); const h = C.ref;
    if (t < HK.n53) {
      const k = t / (2 * DEAL), i = Math.floor(k), f = k - i, arm = i % 2, p = { ...POSES.stand, torsoY: (arm ? 0.2 : -0.2) * Math.sin(Math.PI * f), torsoX: -0.05, headX: 0.02 }, back = 1 - easeOut3((t + 0.03) / 0.22); person(h, 0, 0, HZ, 0, p, {});
      const tgt = (a) => { const e = a === arm ? Math.sin(Math.PI * Math.min(1, f * 1.1)) : 0, q = V((a ? 1 : -1) * lerp(0.33, 0.24, e), lerp(1.2, 1.45, e), HZ - lerp(0.24, 0.58, e)); return a === 1 ? vlerp(q, V(0.24, 1.5, HZ - 0.6), back) : q; }; reachBoth(h, p, tgt(0), tgt(1)); person(h, 0, 0, HZ, 0, p, { pucker: 1, brow: -0.6, smile: 0, eyeY: 0.1 }); wh(h);
      show(storm); for (let j = 0; j < 420; j++) { const t0 = (j - 7) * DEAL * 0.62, u = t - t0; if (u < 0 || u > 0.62 || j > 60 || (j < 9 && t < 0.12)) { setI(storm, j, NIL, [0, 0, 0], 0); continue; } const [a, b, c, e] = CR[j + 60], sd = j % 2 ? 1 : -1, v = (u / 0.62) ** 1.25, to = V(sd * (0.14 + 0.3 * a), 1.56 + (b - 0.55) * 0.75, HZ - 1.86); setI(storm, j, vlerp(V(sd * 0.25, 1.46, HZ - 0.62), to, v), [0.5 * Math.sin(u * 9 + c * 6), sd * 0.35 + u * 5 * (c - 0.5), u * 9 * (e - 0.5) + c], 1.1 * Math.min(1, u * 14)); } storm.instanceMatrix.needsUpdate = true;
      for (const [a, c] of [[0, G.card2], [1, G.card]]) { show(c); c.position.copy(hand(h, a)).add(V(0, 0.085, -0.03)); c.scale.setScalar(1.35); c.rotation.set(0, 0, a ? -0.1 : 0.1); }
      heap(0, HZ + 0.2, 520, 1.2, 0.2, 5); cam(vlerp(V(0.0, 1.52, HZ - 2.12), V(0.0, 1.52, HZ - 1.98), smooth(0, HK.n53, t)), V(0, 1.565, HZ), 47); focus(0, HZ, 2.2);
      if (back > 0.001) { const c = G.card, e = camera.position.clone().add(V(0.05, -0.05, 0.31)); c.position.lerp(e, Math.min(1, back * 1.0)); c.rotation.set(0, 0, -0.1 - 0.15 * back); }
    } else {
      const u = t - HK.n53, L = []; for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1, j = Math.floor(i / 2); L.push({ id: i, x: s * (0.95 + 0.52 * (j % 4) + 0.12 * Math.floor(j / 4)), z: HZ + 1.5 + 0.85 * Math.floor(j / 4) + 0.3 * (j % 4), yaw: s * 0.12, pose: [POSE.hands, POSE.shock, POSE.shrug, POSE.point][(i * 7 + j) % 4], team: i % 2, y: 0.03 * Math.abs(Math.sin(t * 7 + i)) }); } mob.set(L);
      const p = { ...POSES.stand, headX: 0.1, torsoX: 0.05, headY: 0.05 * Math.sin(t * 3), shX: [2.35 + 0.1 * Math.sin(t * 8), 2.35 - 0.1 * Math.sin(t * 8)], shZ: [-0.62, 0.62], elX: [0.25, 0.25] }; person(h, 0, 0.42, HZ, 0, p, { pucker: 1, brow: -0.7, smile: 0 }); wh(h);
      for (const [a, c] of [[0, G.card], [1, G.card2]]) { show(c); c.position.copy(hand(h, a)).add(V(0, 0.1, -0.02)); c.scale.setScalar(1.9); c.rotation.set(0, 0, (a ? -0.25 : 0.25)); }
      heap(0, HZ, 520, 1.7, 0.75, 8); rain(t, [0, 2.4, HZ - 0.5], [6, 6, 5.5], 420, 1.25, (q) => q.z > HZ - 2.6 && !(Math.abs(q.x) < 0.42 && q.y > 1.5 && q.y < 2.7 && q.z < HZ + 0.1)); const k = smooth(HK.n53, SH.hook.t1, t); cam(vlerp(V(0.55, 1.0, HZ - 4.7), V(0.3, 1.1, HZ - 4.2), k), V(0, 2.02, HZ), 55); shake(t, HK.n53, 0.02); focus(0, HZ + 0.6, 4);
    }
  },
  over(t) {
    if (t < HK.n53) { const n = Math.min(52, 1 + Math.floor(52 * (t / HK.n53) ** 1.15)); counter(n, 1, 0, { y: 345, scale: 0.86, bump: (t % DEAL) }); }
    else { const u = t - HK.n53, s = lerp(2.1, 1, easeOut3(u / 0.16)); counter(53, 1, 0, { y: 400, scale: 1.14 * s, bump: u }); pill(fx, 'TRUE STORY', W / 2, 1400, { size: 56, scale: pop(t, HK.n53 + 0.35, 0.16), bg: 'rgba(211,19,42,0.95)' }); if (u < 0.3) lines(W / 2, 400, 380, 1000, 24, 0.8 * (1 - u / 0.3), t); }
    flash(t, HK.n53, 0.5, 0.16);
  },
};

// ================================================================= 2. A goal in the last minute, and a player who can't keep his tongue in his mouth
const TE = { kick: wordT('tease', 'team') - 0.42, net: wordT('tease', 'scored') + 0.02, last: wordT('tease', 'lastminute') - 0.03, dance: wordT('tease', 'and') - 0.05, na: wordT('tease', 'player') - 0.02, mad: wordT('tease', 'other') - 0.1 }, BZ = 97;
const BENCH = [['blue1', -0.58, 0, 0], ['co1', 0.0, -0.12, 1.2], ['blue2', 0.58, 0, 2.6], ['blue3', -1.2, 0.05, 3.7], ['blue4', 1.2, 0.05, 5]];
const sit = (h) => ({ ...POSES.stand, hipX: [1.35, 1.35], knee: [-1.3, -1.3], hipZ: [-0.12, 0.12], ground: false, ankle: [0, 0], ...h });
function benchCrew(t, k, up = 0, lay = 1) { // k: how angry (0..1), up: 0 sitting, 1 standing
  G.bench.position.set(0, 0, BZ); show(G.bench); for (const [n, x, z, ph] of BENCH) { const h = C[n], s = sit({ torsoX: -0.12 - 0.12 * k, headX: 0.02, headY: -x * 0.12, shX: [0.52, 0.52], elX: [0.8, 0.8], shZ: [-0.02, 0.02] }), w = { ...POSES.stand, torsoX: -0.22, shX: [0.5, 0.5], elX: [1.7, 1.7], headY: -x * 0.1 }, p = mixPose(s, w, up), sh = k * 0.008 * Math.sin(t * 60 + ph); p.ground = false; p.hipX = s.hipX.map((v) => v * (1 - up)); p.knee = s.knee.map((v) => v * (1 - up)); person(h, x * lay + sh, lerp(-0.42, 0, up), BZ + z + 0.02 - 0.32 * up, 0, p, { open: k > 0.5 ? 0.5 : 0, brow: lerp(0.2, -1, k), smile: lerp(0, -0.7, k), wide: 0.2, eyeY: 0.1 }); h.M.face.color.setRGB(1, lerp(1, 0.5, k), lerp(1, 0.44, k)); }
}
const taunt = (t) => { const s = Math.sin(t * 13); return { ...POSES.stand, torsoZ: 0.13 * s, headX: 0.03, headY: 0.12 * Math.sin(t * 6.5), hipZ: [-0.04 - 0.08 * s, 0.04 - 0.08 * s], shX: [1.72 + 0.1 * Math.sin(t * 26), 1.72 - 0.1 * Math.sin(t * 26)], shZ: [-0.92, 0.92], elX: [2.2, 2.2] }; };
const tease = {
  blur: (t) => (t > TE.kick && t < TE.net + 0.1 ? 3 : 1),
  scene(t) {
    reset();
    if (t < TE.dance) { // seen from behind the net
      crowd(t, t > TE.net ? 1 : 0.35); show(goal); const h = C.yel2, sx = 1.25, u = t - TE.kick, ph = t < TE.kick ? 0.55 * clamp((t - TE.kick + 0.22) / 0.22) : 0.55 + 0.45 * clamp(u / 0.22), run = t < TE.kick - 0.22, z0 = 9.6, x0 = sx + 0.18;
      const B0 = V(sx, 0.11, z0 - 0.42), B1 = V(-0.72, 1.62, -1.3), v = clamp(u / (TE.net - TE.kick)), b = show(G.ball);
      if (t < TE.net + 0.05) { const q = run ? B0.clone().add(V(0, 0, 4.6 * (TE.kick - 0.22 - t))) : B0; b.position.copy(u < 0 ? q : vlerp(B0, B1, v).add(V(0, 0.9 * Math.sin(Math.PI * v) * 0.6, 0))); b.userData.mesh.rotation.set(-t * (u < 0 ? 12 : 20), 0, 0); } else { const w = t - TE.net - 0.05; b.position.set(-0.72, Math.max(0.11, 1.62 - 4.9 * w * w), -1.24 + 0.2 * Math.min(1, w)); }
      const c = t - TE.net, bul = c < 0 ? 0 : 0.62 * Math.exp(-c * 2.6) * Math.abs(Math.cos(c * 7)) + 0.12; if (c > -0.03) goal.userData.setBulge(V(-0.72, 1.62, -1.37), bul, V(-0.1, 0.1, -1).normalize(), 0.62);
      if (t < TE.net + 0.1) { const p = run ? runPose(t * 15) : kickPose(ph); person(h, x0, 0, z0 + (run ? 4.6 * (TE.kick - 0.22 - t) : 0), 0.12, p, { open: 0.6, brow: -0.5, smile: 0.2 }); } else { const w = t - TE.net - 0.1, p = { ...runPose(w * 13), shX: [2.6, 2.7], shZ: [-0.45, 0.45], elX: [0.3, 0.3], headX: 0.15 }; person(h, x0 - 1.0 * w, 0, z0 - 3.3 * w, 0.15, p, { smile: 1, open: 1, brow: 0.6 }); }
      const kd = easeOut3((t - TE.kick - 0.12) / 0.42), k = C.keeper, kp = mixPose({ ...POSES.keeper, headX: 0.1 }, { ...POSES.stand, ground: false, shX: [2.95, 2.95], shZ: [-0.1, 0.1], elX: [0.2, 0.2], hipX: [0.1, 0.5], knee: [-0.3, -1.0], headX: 0.2 }, clamp(kd * 1.6)); person(k, lerp(0.42, 0.12, kd), kd > 0 ? 0.5 * Math.sin(Math.PI * Math.min(1, kd * 0.8)) : 0, 0.5, Math.PI, kp, kd > 0 ? SHOCK : { brow: -0.4, open: 0.1 }); { const q = clamp((t - TE.net + 0.06) / 0.3), ld = q * q; k.holder.rotation.z = 1.05 * kd + 0.44 * ld; k.holder.position.y = lerp(0.75 * Math.sin(Math.PI * Math.min(0.72, kd * 0.72)), 0.17, ld) + (q >= 1 ? 0.05 * Math.abs(Math.sin((t - TE.net - 0.24) * 14)) * Math.exp(-(t - TE.net - 0.24) * 9) : 0); }
      const L = []; for (let i = 0; i < 7; i++) { const w = Math.max(0, t - TE.net - 0.1), s = [-3.1, -1.9, 3.3, 4.6, -4.4, 0.3, 2.6][i], z = [17, 21, 19, 24, 26, 28, 30][i]; L.push({ id: 40 + i, team: i < 5 ? 1 : 0, x: s * (1 - 0.25 * w), z: z - (i < 5 ? 5.2 : 2.6) * (t - SH.tease.t0) * 0.6 - w * 1.2, pose: POSE.run(t * 13 + i * 2.1), v: i < 5 && w > 0 ? 1 : 0 }); } mob.set(L);
      const z = smooth(SH.tease.t0, TE.net, t); cam(vlerp(V(-0.12, 1.15, -4.9), V(-0.3, 1.25, -4.5), z), vlerp(V(0.35, 1.25, 4), V(-0.12, 1.4, 4), smooth(TE.kick, TE.net, t)), 55); shake(t, TE.net, 0.03); focus(0, 4, 8);
    } else if (t < TE.mad) {
      crowd(t, 0.5); const h = C.tease, z = BZ - 4.2, j = 0.05 * Math.abs(Math.sin(t * 13)); benchCrew(t, smooth(TE.na, TE.mad, t) * 0.8, 0, 1.45); person(h, 0.02 + 0.07 * Math.sin(t * 13), j, z, 0, taunt(t), { smile: 1, open: 0.5, brow: 0.9, eyeX: 0.1 }); onHead(h, tongue, 0, 0.066, -0.104).rotation.z = 0.12 * Math.sin(t * 26);
      cam(vlerp(V(0.05, 1.5, z - 2.35), V(0.03, 1.52, z - 1.95), smooth(TE.dance, TE.mad, t)), V(0, 1.38, z), 46); focus(0, z + 1.6, 3.4);
    } else {
      crowd(t, 0.2); const k = smooth(TE.mad - 0.05, TE.mad + 0.3, t), up = smooth(SH.tease.t1 - 0.3, SH.tease.t1 + 0.05, t); benchCrew(t, k, up); const u = t - TE.mad; for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, n = BENCH[Math.floor(i / 2) % 3][0], q = ((u * 2.1 + i * 0.137) % 1), p = headAt(C[n], s * 0.11, 0.14, 0.0); if (u > 0.12) puff(i, p.add(V(s * 0.42 * q, 0.24 * q, 0)), 0.1 + 0.34 * q, 0.95 * (1 - q) * k, 0xffffff); }
      cam(vlerp(V(0, 1.18, BZ - 3.25), V(0, 1.22, BZ - 2.75), smooth(TE.mad, SH.tease.t1, t)), V(0, 1.06 + 0.3 * up, BZ), 47); camera.rotation.z += 0.006 * Math.sin(t * 55) * k; focus(0, BZ, 2.4);
    }
  },
  over(t) {
    if (t < TE.dance) { const a = pop(t, SEG.tease.start + 0.02, 0.18); fx.save(); fx.translate(W / 2, 300); fx.scale(a, a); fx.translate(-W / 2, -300); flagBR(318, 300, 118); label(fx, 'BRAZIL', 655, 304, { size: 130 }); fx.restore();
      if (t > TE.net) { const u = t - TE.net; if (u < 0.3) { const c = project(V(-0.72, 1.62, -1.3)); lines(c.x, c.y, 130, 760, 18, 0.8 * (1 - u / 0.3), t); } }
      label(fx, 'GOOOAL!', W / 2, 480, { size: 175, color: '#ffd60a', scale: pop(t, TE.net + 0.04, 0.16) * (1 - smooth(TE.last - 0.08, TE.last, t)), rot: -0.05 }); stamp("90+9'", W / 2, 520, t, TE.last, { size: 190, color: '#d3132a', rot: -0.06 }); }
    else if (t < TE.mad) { const m = project(headAt(C.tease, 0.13, 0.12, -0.05)); bubble('NA NA NA!', 350, 330, pop(t, TE.na, 0.14), { size: 100, tx: m.x - 10, ty: m.y - 60, rot: -0.06 + 0.03 * Math.sin(t * 26) }); }
    else { label(fx, 'GRRRRR!', W / 2 + 6 * Math.sin(t * 70), 340, { size: 175, color: '#ff3b30', stroke: '#fff', scale: pop(t, TE.mad + 0.1, 0.14), rot: 0.03 * Math.sin(t * 40) }); }
    flash(t, TE.dance, 0.3, 0.12); flash(t, TE.mad, 0.3, 0.12);
  },
};

// ================================================================= 3. BIG MISTAKE: everybody runs onto the field
const RU = { oh: wordT('run', 'big') - 0.05, turn: wordT('run', 'mistake') + 0.06, go: wordT('run', 'everybody') - 0.06, cloud: wordT('run', 'the') - 0.02 }, CZ = 84, V0 = 6.4;
const SPOT = (() => { const r = rng(33); return Array.from({ length: 40 }, () => [r(), r(), r(), r(), r()]); })();
// the fight: a big cartoon cloud with arms, legs and boots sticking out of it
function brawl(t, k, o = {}) {
  const X = o.x ?? 0, Z = o.z ?? CZ, W0 = 2.1, H0 = 1.4, L = o.list ?? []; show(G.cloud); G.cloud.position.set(X, 0, Z); G.cloud.userData.set(t, k, W0, H0); const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), up = V(0, 1, 0);
  for (let i = 0; i < 34; i++) { const T0 = 0.5, a = t / T0 + i * 0.618, n = Math.floor(a), f = a - n, r = SPOT[(i * 7 + n * 11) % 40], th = (i / 34 + 0.08 * r[0]) * 6.283 + t * 0.5, el = 0.02 + 1.15 * r[1], d = V(Math.cos(th) * Math.cos(el), Math.sin(el), Math.sin(th) * Math.cos(el) * 0.9), out = Math.sin(Math.PI * f); if (d.z > 0.4) continue; const legs = r[2] < 0.5, p = V(X + d.x * W0 * k * 1.02, (0.62 + d.y * H0 * 1.12) * k, Z + d.z * W0 * 0.8 * k).addScaledVector(d, 0.8 * out - (legs ? 0.2 : 0.3)); q.setFromUnitVectors(up, legs ? d.clone().negate() : d).multiply(q2.setFromAxisAngle(up, (r[3] - 0.5) * 1.4 + (legs ? 0 : th * 0 + 0))); L.push({ id: 60 + ((i * 5 + n * 3) % 60), x: p.x, y: p.y, z: p.z, q: q.clone(), pose: r[4] < 0.5 ? POSE.fly1 : POSE.fly2, team: (i + n) % 2, s: k }); }
  mob.set(L); show(stars); for (let i = 0; i < 26; i++) { const a = t * 1.3 + i * 0.77, n = Math.floor(a), f = a - n, r = SPOT[(i * 3 + n * 7) % 40], th = r[0] * 6.283, d = V(Math.cos(th), 0.5 + 0.8 * r[1], Math.sin(th) * 0.5 - 0.35), p = V(X, 1.3, Z).addScaledVector(d, (1.4 + 3.1 * f) * k); p.y -= 2.6 * f * f; setI(stars, i, p, [0, t * 3 + i, t * 5 + i], k * 1.7 * Math.sin(Math.PI * f)); } stars.instanceMatrix.needsUpdate = true;
  [...boots, balls[0], balls[1]].forEach((b, i) => { const a = t * 0.95 + i * 0.37, n = Math.floor(a), f = a - n, r = SPOT[(i * 5 + n * 9 + 3) % 40], s = r[0] < 0.5 ? -1 : 1, p = V(X + s * (0.8 + 2.4 * f * (0.6 + r[2])) * k, 1.8 + 5.2 * f - 6.4 * f * f, Z - (1.0 + 1.4 * f) * k); show(b); b.position.copy(p); b.rotation.set(t * 7 + i, t * 5, i); b.scale.setScalar(k * 1.5 * Math.min(1, 5 * Math.sin(Math.PI * f))); });
}
const POWS = [['POW!', 250, 560, 0.02, -0.15, '#ffd60a'], ['BONK!', 830, 470, 0.24, 0.12, '#7fd6ff'], ['OUCH!', 300, 880, 0.46, 0.1, '#ff9f43'], ['HEY!', 830, 830, 0.68, -0.1, '#b6f36b']];
const run = {
  blur: (t) => (t >= RU.go && t < RU.cloud ? 3 : 1),
  scene(t) {
    reset(); const h = C.tease;
    if (t < RU.go) { // he hears something behind him
      crowd(t, 0.4); const z = BZ - 4.2, a = smooth(RU.turn, RU.turn + 0.12, t), b = smooth(RU.oh + 0.02, RU.oh + 0.14, t) * (1 - a), far = 9 - 6.5 * (t - RU.oh), L = []; for (let i = 0; i < 26; i++) { const r = Math.floor(i / 6), c = i % 6 - 2.5; L.push({ id: i, x: c * 0.72 + 0.2 * Math.sin(i * 5), z: z + far + 0.9 * r, pose: POSE.run(t * 14 + i * 1.7), team: 0, red: 0.25 }); } mob.set(L);
      person(h, 0.004 * Math.sin(t * 60) * a, 0, z, 0, { ...mixPose(taunt(t * 0.5), { ...POSES.stand, shX: [0.9, 0.9], shZ: [-0.35, 0.35], elX: [2.1, 2.1], headX: 0.02 }, Math.max(a, b * 0.5)), headY: 1.0 * b }, a > 0.4 ? { ...SHOCK, eyeX: 0 } : { smile: 0.4, open: 0.3, brow: 0.8, eyeX: b > 0.3 ? 1 : 0 }); if (b < 0.4 && a < 0.1) onHead(h, tongue, 0, 0.066, -0.104);
      cam(vlerp(V(0.03, 1.56, z - 1.45), V(0.02, 1.57, z - 1.1), smooth(SH.run.t0, RU.go, t)), V(0, 1.53, z), 45); camera.rotation.z += 0.009 * Math.sin(t * 50); camera.position.y += 0.008 * Math.sin(t * 43); focus(0, z + 1.5, 4);
    } else if (t < RU.cloud) { // RUN!
      crowd(t); const u = t - RU.go, z = 96 - V0 * u, L = []; for (let i = 0; i < 46; i++) { const r = Math.floor(i / 7), c = i % 7 - 3, q = SPOT[i % 40]; L.push({ id: i, x: c * (0.62 + 0.05 * r) + (q[0] - 0.5) * 0.3, z: z + 2.7 + 0.98 * r + (q[1] - 0.5) * 0.45, pose: POSE.run(t * 15 + q[2] * 6.28), v: q[3] < 0.55 ? 1 : 0, team: 0, red: 0.22, y: 0 }); } mob.set(L);
      const f = (n, x, dz, ph) => { const p = { ...runPose(t * 15 + ph), torsoX: -0.24, headX: 0.2 }; if (ph > 1) { p.shX = [p.shX[0], 2.7 + 0.2 * Math.sin(t * 20)]; p.elX = [1.3, 0.9]; } person(C[n], x, 0, z + dz, 0, p, { open: 1, brow: -1, smile: -0.2 }); C[n].M.face.color.setRGB(1, 0.66, 0.6); }; f('co1', 0.62, 1.55, 2.2); f('blue1', -0.7, 1.4, 0.3); f('blue2', -0.05, 2.05, 4);
      person(h, 0.02 + 0.08 * Math.sin(u * 6), 0, z, 0, { ...runPose(t * 19), torsoX: -0.06, headX: 0.06, shX: [2.55 + 0.35 * Math.sin(t * 30), 2.55 - 0.35 * Math.sin(t * 30)], shZ: [-0.5, 0.5], elX: [0.5, 0.5] }, { ...SHOCK });
      for (let i = 0; i < 40; i++) { const q = ((u * 1.7 + i * 0.173) % 1), r = SPOT[i]; puff(i, V((r[0] - 0.5) * 6, 0.15 + 0.7 * q, z + 1.2 + 4.5 * r[1] + V0 * q * 0.35), 0.5 + 1.2 * q, 0.34 * (1 - q), 0xe9dcb8); }
      cam(V(0.12 * Math.sin(u * 3), 0.98, z - 2.55), V(0.02, 1.32, z + 1), 52); camera.rotation.z += 0.012 * Math.sin(t * 41); camera.position.y += 0.02 * Math.sin(t * 33); focus(0, z + 2, 5);
    } else { // CRASH
      crowd(t); const u = t - RU.cloud, k = 0.35 + 0.65 * pop(t, RU.cloud, 0.26), L = []; for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1, r = SPOT[i], x = s * (2.6 + 0.62 * Math.floor(i / 2) - 6.8 * u + r[0]); if (x * s < 1.5) continue; L.push({ id: i, x, z: CZ - 1.4 + 2.6 * r[1], yaw: s * Math.PI / 2, pose: POSE.run(t * 14 + r[2] * 6), team: s > 0 ? 0 : 1 }); } brawl(t, k, { list: L });
      cam(vlerp(V(0.2, 1.9, CZ - 9.6), V(0, 2.0, CZ - 8.8), smooth(RU.cloud, SH.run.t1, t)), V(0, 1.75, CZ), 47); camera.rotation.z += 0.007 * Math.sin(t * 47); shake(t, RU.cloud, 0.03); focus(0, CZ, 5);
    }
  },
  over(t) {
    if (t < RU.go) { label(fx, 'UH OH...', W / 2, 310, { size: 160, color: '#ffd60a', scale: pop(t, RU.turn + 0.06, 0.15), rot: -0.04 + 0.02 * Math.sin(t * 40) }); }
    else if (t < RU.cloud) { label(fx, 'RUN!!!', W / 2, 300, { size: 215, color: '#ff3b30', stroke: '#fff', scale: pop(t, RU.go + 0.12, 0.14), rot: -0.05 + 0.02 * Math.sin(t * 30) }); }
    else { for (const [s, x, y, d, r, c] of POWS) { const u = t - RU.cloud - d; if (u > 0) burst(s, x, y, pop(u, 0, 0.12) * (1 - smooth(0.42, 0.52, u)), { bg: c, rot: r, r: 190, size: 92 }); } }
    flash(t, RU.go, 0.3, 0.12); flash(t, RU.cloud, 0.6, 0.16);
  },
};

// ================================================================= 4. So many that he has to write a list
const LI = { look: SEG.list.start + 0.1, card: wordT('list', 'ref') - 0.05, bonk: wordT('list', 'show') + 0.04, write: wordT('list', 'he') - 0.05, roll: wordT('list', 'write') - 0.06 }, RZ = 76;
const list = {
  blur: (t) => (t > LI.bonk - 0.12 && t < LI.bonk + 0.25 ? 3 : 1),
  scene(t) {
    reset(); crowd(t, 0.8); const h = C.ref;
    if (t < LI.write) {
      brawl(t, 1, { z: RZ + 6.6, x: -0.35 }); const up = pop(t, LI.card, 0.2), b = smooth(LI.bonk, LI.bonk + 0.1, t), sh = smooth(LI.bonk + 0.28, LI.bonk + 0.42, t), lk = smooth(SH.list.t0 + 0.05, SH.list.t0 + 0.2, t) * (1 - smooth(LI.card - 0.1, LI.card + 0.05, t)), p = { ...POSES.stand, headY: 0.95 * lk - 0.12 * b, torsoY: 0.3 * lk, headX: 0.02 };
      person(h, 0.06, 0, RZ, 0, p, {}); const hp = V(0.06 + 0.3, lerp(1.0, 1.92, up) - 0.12 * b, RZ - 0.2); if (sh > 0) { const q = { ...POSES.stand, shX: [0.35, 0.35], shZ: [-0.62, 0.62], elX: [1.55, 1.55], headX: 0.02, headZ: 0.1 }; person(h, 0.06, 0.02 * Math.sin(Math.PI * sh), RZ, 0, mixPose(p, q, sh), {}); reach(h, p, 1, hp, [2.4, 0.2, 0.5]); Object.assign(p, mixPose(p, q, sh)); } else { reach(h, p, 1, hp, [2.4, 0.2, 0.5]); reach(h, p, 0, V(-0.18, 1.02, RZ - 0.1), [0.3, -0.2, 0.9]); }
      person(h, 0.06, 0, RZ, 0, p, t < LI.card - 0.05 ? { open: 0.5, wide: 1, brow: 1, smile: -0.4, eyeX: 0.8 * lk } : t < LI.bonk ? { pucker: 1, brow: -0.5, smile: 0 } : sh < 0.5 ? { ...SHOCK, eyeX: 0.8, eyeY: 0.5 } : { smile: -0.6, brow: 0.7, open: 0.1, sad: 0.3 }); if (t > LI.card - 0.02 && t < LI.bonk) wh(h);
      if (up > 0) { const c = show(G.card), q = hand(h, 1); c.scale.setScalar(1.75); if (t < LI.bonk) { c.position.copy(q).add(V(0, 0.115, -0.03)); c.rotation.set(0, 0, 0.08 * Math.sin(t * 9)); } else { const u = t - LI.bonk; c.position.set(0.4 + 2.2 * u, 2.03 + 2.6 * u - 5 * u * u, RZ - 0.25 - 0.9 * u); c.rotation.set(u * 17, u * 11, u * 9); } }
      { const u = t - LI.bonk, b2 = show(G.boot); if (u > -0.32 && u < 0.6) { b2.scale.setScalar(1.3); b2.position.copy(u < 0 ? vlerp(V(0.38, 1.98, RZ - 0.18), V(-1.1, 2.8, RZ + 5.6), -u / 0.32) : V(0.38 - 1.6 * u, 1.98 + 2.3 * u - 5 * u * u, RZ - 0.3 - 1.0 * u)); b2.rotation.set(t * 13, t * 7, 1); } else b2.visible = false; }
      cam(vlerp(V(0.1, 1.62, RZ - 2.35), V(0.06, 1.62, RZ - 2.1), smooth(SH.list.t0, LI.write, t)), V(0.02, 1.56, RZ), 47); shake(t, LI.bonk, 0.02); focus(0, RZ + 3, 6);
    } else {
      brawl(t, 1, { z: RZ + 9.5, x: 1.5 }); const u = t - LI.write, k = smooth(LI.roll, SH.list.t1 + 0.1, t), pad = V(-0.02, 1.14, RZ - 0.34), w = V(0.045 * Math.sin(t * 47), 0, 0.03 * Math.sin(t * 31)), p = { ...POSES.stand, torsoX: -0.08, headX: -0.22 + 0.02 * Math.sin(t * 23), headY: 0.03 };
      person(h, 0, 0, RZ, 0, p, {}); reachBoth(h, p, pad.clone().add(V(-0.11, -0.05, 0.04)), pad.clone().add(V(0.06, 0.11, 0.06)).add(w)); person(h, 0, 0, RZ, 0, p, { brow: -0.5, smile: -0.2, pucker: 0.4, eyeY: -0.8, eyeX: 0.2 * Math.sin(t * 20) });
      const g = show(G.pad); g.position.copy(pad); g.rotation.set(0.62, 0, 0); const pc = show(G.pencil); pc.position.copy(pad).add(V(0.0, 0.012, -0.0)).add(w); pc.rotation.set(0.75, 0.15 * Math.sin(t * 40), -0.62); pc.scale.setScalar(1.1);
      show(G.list); G.list.userData.set(V(pad.x, pad.y - 0.055, pad.z - 0.1), 0, 0.35 + 8.6 * Math.pow(clamp((t - LI.write) / (SH.list.t1 - LI.write)), 1.5), t * 5);
      cam(vlerp(V(0.3, 1.66, RZ - 2.15), V(0.62, 1.75, RZ - 5.7), k), vlerp(V(0.02, 1.5, RZ), V(0.03, 0.72, RZ - 1.6), k), lerp(46, 50, k)); focus(0, RZ - 2, 5);
    }
  },
  over(t) {
    if (t < LI.write) { const u = t - LI.bonk; if (u > 0) { const c = project(V(0.38, 2.0, RZ - 0.2)); burst('BONK!', Math.max(285, c.x), Math.max(400, c.y), pop(u, 0, 0.12) * (1 - smooth(0.4, 0.5, u)), { rot: 0.1, r: 200, size: 98 }); } const v = t - LI.look; if (t < LI.card) burst('POW!', 250, 420, pop(v, 0.1, 0.12) * (1 - smooth(0.55, 0.65, v)), { rot: -0.12, r: 170, size: 88 }); }
    else { const c = project(headAt(C.ref, 0, 0.3, 0)); for (let i = 0; i < 6; i++) { const q = ((t * 2.6 + i / 6) % 1), a = -Math.PI / 2 + (i - 2.5) * 0.42; if (t < LI.roll + 0.35) { fx.save(); fx.globalAlpha = 1 - q; fx.fillStyle = '#8fd8ff'; fx.strokeStyle = '#1a3f94'; fx.lineWidth = 5; fx.beginPath(); const x = c.x + Math.cos(a) * (110 + 120 * q), y = c.y + 40 + Math.sin(a) * (60 + 120 * q); fx.ellipse(x, y, 13, 20, a + Math.PI / 2, 0, 7); fx.fill(); fx.stroke(); fx.restore(); } }
      label(fx, 'SCRIBBLE', 300, 270, { size: 98, scale: pop(t, LI.write + 0.1, 0.14), rot: -0.14 + 0.02 * Math.sin(t * 50), color: '#ffd60a' }); label(fx, 'SCRIBBLE!', 745, 385, { size: 104, scale: pop(t, LI.write + 0.32, 0.14), rot: 0.08 + 0.02 * Math.sin(t * 45), color: '#ffd60a' }); }
    flash(t, LI.write, 0.3, 0.12);
  },
};

// ================================================================= 5. Forty-three players, eight coaches, two club bosses
const CO = { p0: wordT('count', '43players') - 0.02, c: wordT('count', '8coaches') - 0.06, b: wordT('count', '2clubbosses') - 0.06, slap: wordT('count', '2clubbosses') + 0.42 }, PZ = 92;
const TEAMPIC = (() => { const L = []; for (let r = 0; r < 7; r++) { const n = r === 6 ? 7 : 6; for (let i = 0; i < n; i++) L.push({ id: L.length, x: ((n - 1) / 2 - i) * 0.68 + (r === 6 ? 0 : r % 2 ? 0.17 : -0.17), y: 0.36 * (r + 1), z: PZ + r * 0.62, pose: [POSE.slump, POSE.hands, POSE.shrug, POSE.shock, POSE.slump, POSE.hands, POSE.shrug][(L.length * 5 + r) % 7], team: (i + r) % 2, yaw: 0.1 * Math.sin(L.length * 3) }); } return L; })();
const cardT = (i) => CO.p0 + 0.02 + 0.86 * i / 42;
const COL = COACHES.map((n, i) => ({ n, x: (1.5 - (i % 4)) * 0.72 + (i > 3 ? 0.18 : -0.18), r: i > 3 ? 1 : 0, t: CO.c + 0.1 + 0.085 * i }));
const count = {
  scene(t) {
    reset(); crowd(t, 1);
    if (t < CO.c) {
      show(G.step); G.step.position.set(0, 0, PZ); mob.set(TEAMPIC.map((a, i) => ({ ...a, y: a.y + 0.07 * Math.max(0, Math.sin(Math.PI * clamp((t - cardT(i)) / 0.22))) }))); cardsOver(TEAMPIC.map((a, i) => [V(a.x, a.y + 2.02, a.z - 0.06), pop(t, cardT(i), 0.13)]), t, 1.75);
      const k = easeOut3((t - SH.count.t0) / (CO.c - SH.count.t0 - 0.1)); cam(vlerp(V(0.55, 1.9, PZ - 3.6), V(0, 3.1, PZ - 8.7), k), vlerp(V(0.35, 2.0, PZ), V(0, 3.2, PZ + 1.5), k), 50); focus(0, PZ + 2, 4.6);
    } else if (t < CO.b) {
      show(G.step2); G.step2.position.set(0, 0, PZ); for (const c of COL) { const on = t > c.t, a = pop(t, c.t, 0.16), h = C[c.n]; person(h, c.x, 0.42 * (c.r + 1) + 0.05 * Math.sin(Math.PI * clamp((t - c.t) / 0.2)), PZ + 0.7 * c.r, 0, on ? { ...POSES.stand, headX: 0.03, shX: [0.35 * a, 0.35 * a], shZ: [-0.12 - 0.45 * a, 0.12 + 0.45 * a], elX: [1.5 * a, 1.5 * a] } : { ...POSES.stand, shX: [0.5, 0.5], shZ: [0.35, -0.35], elX: [1.5, 1.5] }, on ? SHOCK : { brow: -0.4, smile: 0 }); }
      cardsOver(COL.map((c) => [V(c.x, 0.42 * (c.r + 1) + 2.08, PZ + 0.7 * c.r - 0.05), pop(t, c.t, 0.14)]), t, 1.7); cam(vlerp(V(0.25, 2.1, PZ - 6.6), V(0, 2.1, PZ - 6.0), smooth(CO.c, CO.b, t)), V(0, 2.32, PZ + 0.3), 48); focus(0, PZ, 2.8);
    } else {
      const s = smooth(CO.slap, CO.slap + 0.06, t), u = t - CO.slap; [['boss1', 0.33, 0], ['boss2', -0.33, 1]].forEach(([n, x, i]) => { const h = C[n], v = t - CO.slap - 0.09 * i, on = v > 0, r = on ? Math.exp(-v * 7) : 0, p = { ...POSES.stand, headX: 0.04 + 0.3 * r, torsoX: 0.03 + 0.1 * r, headY: (i ? 1 : -1) * 0.05, torsoY: 0 }; person(h, x, 0, PZ, x > 0 ? 0.06 : -0.06, p, {}); if (!on) reachBoth(h, p, V(x - 0.05, 0.99, PZ - 0.24), V(x + 0.05, 0.99, PZ - 0.25), [0.5, -0.3, 0.6]); else { const q = { ...POSES.stand, shX: [0.4, 0.4], shZ: [-0.5, 0.5], elX: [1.6, 1.6] }; p.shX = q.shX; p.shZ = q.shZ; p.elX = q.elX; }
        person(h, x, 0, PZ, x > 0 ? 0.06 : -0.06, p, on ? { ...SHOCK, eyeY: 0.5 } : { smile: 0.5, brow: 0.3 }); if (on) { h.shades.position.set(0, -0.052 * easeOut3(v / 0.12), -0.012); h.shades.rotation.x = 0.0; }
        const c = i ? G.card2 : G.card; if (v > -0.16) { show(c); c.scale.setScalar(1.12); if (!on) { const f = headAt(h, 0, 0.245, -0.14); c.position.copy(vlerp(f, V(x * 0.4, 1.6, PZ - 1.9), -v / 0.16)); c.rotation.set(0, 0, 9 * v); } else { onHead(h, c, 0, 0.243, -0.121); c.scale.setScalar(0.92); c.rotation.set(0.2, 0, i ? -0.12 : 0.1); } } }); void s; void u;
      cam(vlerp(V(0.04, 1.62, PZ - 3.0), V(0.0, 1.62, PZ - 2.55), smooth(CO.b, SH.count.t1, t)), V(0, 1.62, PZ), 46); shake(t, CO.slap, 0.025); focus(0, PZ, 1.8);
    }
  },
  over(t) {
    let n = 0, last = 0; for (let i = 0; i < 43; i++) if (t >= cardT(i)) { n++; last = cardT(i); } for (const c of COL) if (t >= c.t) { n++; last = c.t; } for (const q of [CO.slap, CO.slap + 0.09]) if (t >= q) { n++; last = q; }
    counter(n, t, SH.count.t0 - 0.1, { y: 370, bump: Math.max(0, t - last), scale: 0.84 }); if (t > CO.slap && t < CO.slap + 0.35) burst('SLAP!', 540, 760, pop(t, CO.slap, 0.1) * (1 - smooth(CO.slap + 0.45, CO.slap + 0.55, t)), { rot: 0.12, r: 150, size: 74 }); flash(t, CO.c, 0.3, 0.12); flash(t, CO.b, 0.3, 0.12);
  },
};

// ================================================================= 6. Even the ball boys, and a linesman (and somebody else)
const EV = { ban: wordT('even', 'banned') - 0.03, line: wordT('even', 'and') - 0.05, fine: wordT('even', 'fine') - 0.12, pig: wordT('even', 'fine') + 0.14 };
const KID = KIDS.map((n, i) => ({ n, x: (1 - (i % 3)) * 0.72 + (i > 2 ? 0 : 0), r: i > 2 ? 1 : 0, ph: i * 1.3 })), FX = 25.0, LX = FX - 0.75, LZ = PITCH - 0.7;
const even = {
  scene(t) {
    reset();
    if (t < EV.line) {
      crowd(t, 0.5); show(G.step2); G.step2.position.set(0, 0, PZ + 0.1); const u = t - EV.ban, d = clamp(u / 0.08); KID.forEach((c, i) => { const h = C[c.n], y = c.r ? 0.84 : 0, z = PZ + (c.r ? 0.8 : -0.75), hop = u < 0 ? 0.035 * Math.abs(Math.sin(t * 8 + c.ph)) : 0.08 * Math.sin(Math.PI * clamp(u / 0.2)), bc = V(c.x, y + 0.92 + hop, z - 0.27), p = { ...POSES.stand, headX: 0.04, headY: u > 0.2 ? 0.35 * Math.sin(i * 2.4) : 0.06 * Math.sin(t * 5 + c.ph) }; person(h, c.x, y + hop, z, 0, p, {}); const w = 0.12 + 0.14 * d; reachBoth(h, p, bc.clone().add(V(-w, 0, 0)), bc.clone().add(V(w, 0, 0)));
        person(h, c.x, y + hop, z, 0, p, u < 0 ? { smile: 1, open: i % 2 ? 0.6 : 0.3, brow: 0.4 } : u < 0.28 ? SHOCK : { smile: -1, sad: 1, open: 0.2, brow: 0.3 }); const b = show(balls[i]), g0 = y + 0.11, v = Math.max(0, u - 0.03), T1 = Math.sqrt(2 * (0.81) / 9.8), fall = v < T1 ? bc.y - 4.9 * v * v : g0 + 0.42 * Math.abs(Math.sin((v - T1) * 6.5)) * Math.exp(-(v - T1) * 1.8); b.position.set(bc.x + (v > T1 ? 0.3 * (v - T1) * (i % 2 ? 1 : -1) : 0), u < 0 ? bc.y : fall, bc.z - (v > T1 ? 0.5 * (v - T1) : 0)); b.userData.mesh.rotation.set(i + 3 * v, i * 2, 0); });
      cam(vlerp(V(0.2, 1.55, PZ - 5.0), V(0, 1.55, PZ - 4.5), smooth(SH.even.t0, EV.line, t)), V(0, 1.4, PZ), 47); shake(t, EV.ban, 0.02); focus(0, PZ, 2.8);
    } else {
      crowd(t, 0.4); N.flags[3].position.x = FX; N.setFlags(t, 0.4); const h = C.line, u = t - EV.fine, on = u > 0, r = on ? Math.exp(-u * 8) : 0, wv = Math.sin(t * 9), p = { ...POSES.stand, headX: 0.05 + 0.3 * r, torsoX: 0.1 * r, headY: on ? 0 : 0.08 * Math.sin(t * 5) }; person(h, LX, 0, LZ, 0, p, {}); const hp = on ? V(LX - 0.34, 1.28 - 0.22 * smooth(0, 0.3, u), LZ - 0.2) : V(LX - 0.3 + 0.05 * wv, 1.6, LZ - 0.18); reach(h, p, 0, hp, on ? [0.9, -0.3, 1] : [2.0, -0.4, 0.8]); person(h, LX, 0, LZ, 0, p, on ? { smile: -1, sad: 1, open: 0.2, eyeY: 0.7, brow: 0.6 } : { smile: 1, open: 0.5, brow: 0.6 });
      const f = show(G.flag); f.position.copy(hand(h, 0)); f.rotation.set(0, 0, on ? 1.0 * smooth(0, 0.3, u) + 0.1 : 0.12 + 0.28 * wv); f.rotation.y = Math.PI; f.userData.wave(t, on ? smooth(0, 0.3, u) : 0); f.scale.setScalar(1.15);
      if (u > -0.16) { const s = show(G.slip); if (!on) { s.position.copy(vlerp(headAt(h, 0, 0.24, -0.14), V(LX - 0.1, 1.55, LZ - 1.8), -u / 0.16)); s.rotation.set(0, 0, 7 * u); } else { onHead(h, s, 0, 0.262, -0.122); s.scale.setScalar(0.82); s.rotation.set(0.16, 0, -0.06 + 0.05 * Math.sin(t * 9)); } }
      const g = show(G.pigeon), c = pop(t, EV.pig, 0.14); g.position.set(FX, 1.5, PITCH); g.scale.setScalar(1.75); g.rotation.y = 0.42 + (t > EV.pig ? -0.2 : 0.3 * Math.sin(t * 3)); g.position.y += 0.05 * Math.sin(Math.PI * clamp((t - EV.pig) / 0.2)); if (c > 0) { const k = show(G.card); k.position.set(FX, 2.05, PITCH - 0.05); k.scale.setScalar(1.35 * c); k.rotation.set(0, 0, 0.12 * Math.sin(t * 9)); }
      cam(vlerp(V(LX + 0.16, 1.62, LZ - 3.15), V(LX + 0.15, 1.64, LZ - 2.9), smooth(EV.line, SH.even.t1, t)), V(LX + 0.14, 1.55, LZ), 46); shake(t, EV.fine, 0.02); focus(LX + 0.3, LZ, 2);
    }
  },
  over(t) {
    if (t < EV.line) { stamp('BANNED!', W / 2, 330, t, EV.ban, { size: 175, color: '#d3132a', rot: -0.06 }); pill(fx, 'FOR 30 DAYS', W / 2, 505, { size: 54, scale: pop(t, EV.ban + 0.16, 0.15) }); }
    else { if (t > EV.fine) stamp('NOT FINE!', 690, 270, t, EV.fine + 0.02, { size: 112, color: '#d3132a', rot: -0.06 }); const c = project(V(FX, 2.05, PITCH)); if (t > EV.pig) label(fx, 'YOU TOO!', Math.max(255, c.x), c.y - 135, { size: 84, color: '#ffd60a', scale: pop(t, EV.pig + 0.04, 0.14), rot: 0.05 }); }
    flash(t, EV.line, 0.3, 0.12);
  },
};

// ================================================================= 7. The next game: nobody is there
const NE = { never: wordT('next', 'never') - 0.03, line: wordT('next', 'because') - 0.05, enough: wordT('next', 'enough') - 0.03 }, QZ = 60;
const SLOT = [[-1.08, 0, 0], [1.08, 0, 0], [-1.45, 0.62, 0.42], [-0.73, 0.62, 0.42], [0, 0.62, 0.42], [0.73, 0.62, 0.42], [1.45, 0.62, 0.42]]; // [x, z, y]: a team photo with gaps
const next = {
  scene(t) {
    reset(); for (const f of fans) f.visible = false; const h = C.ref;
    if (t < NE.line) {
      const u = t - SH.next.t0, b = show(G.ball), lk = Math.sin(u * 3.4); b.position.set(-0.75, 0.11, QZ - 0.6); const w = smooth(0.25, 0.5, u) * (1 - smooth(1.0, 1.2, u)), p = { ...POSES.stand, headY: 0.75 * lk * (1 - w), torsoY: 0.12 * lk * (1 - w), headX: 0.02 - 0.2 * w }; person(h, 0.12, 0, QZ, 0, p, {}); if (w > 0.01) { const q = { ...p }; reach(h, q, 0, V(-0.08, 1.2, QZ - 0.32), [1.0, 0.3, 1.5]); Object.assign(p, mixPose(p, q, w)); } person(h, 0.12, 0, QZ, 0, p, { smile: -0.3, brow: 0.5, sad: 0.3, eyeX: 0.5 * lk * (1 - w), eyeY: -0.5 * w });
      h.elL.add(G.watch); show(G.watch); G.watch.position.set(0, -0.235, 0); G.watch.rotation.set(0, Math.PI, 0);
      const g = show(G.weed), x = 2.35 - 2.5 * u; g.position.set(x, 0.42 + 0.13 * Math.abs(Math.sin(u * 5)), QZ - 1.25); g.rotation.z = x / 0.42 * -1; g.rotation.x = 0.4; g.scale.setScalar(0.82); cam(vlerp(V(0.35, 0.95, QZ - 4.6), V(0.2, 1.0, QZ - 4.0), smooth(SH.next.t0, NE.line, t)), V(0, 1.3, QZ), 48); focus(0, QZ, 3.4);
    } else {
      const u = t - NE.line, a = C.tease, b = C.yel3, s = Math.sin(u * 4.2), sh = smooth(NE.enough - 0.05, NE.enough + 0.1, t), shr = { ...POSES.stand, shX: [0.35, 0.35], shZ: [-0.6, 0.6], elX: [1.55, 1.55], headX: 0.02 }; show(G.step2); G.step2.position.set(0, -0.0, QZ + 0.62); ghosts.forEach((g, i) => { if (!SLOT[i]) return; const k = pop(t, NE.line + 0.1 + 0.06 * i, 0.16); g.visible = k > 0; g.position.set(SLOT[i][0], SLOT[i][2] + 0.92 * k + 0.02, QZ + SLOT[i][1]); g.scale.setScalar(k); });
      person(a, 0.36, 0, QZ - 0.25, 0, { ...mixPose({ ...POSES.stand, headY: 0.8 * s, torsoY: 0.15 * s }, shr, sh), headY: 0.8 * s * (1 - sh) - 0.1 * sh }, sh > 0.5 ? { smile: 0.8, open: 0.3, brow: 0.8, sad: 0.4 } : { smile: -0.3, brow: 0.6, eyeX: 0.7 * s, open: 0.1 }); person(b, -0.33 - 0.0, 0, QZ - 0.2, 0, { ...mixPose({ ...POSES.stand, headY: -0.8 * s, torsoY: -0.15 * s }, shr, sh), headY: -0.8 * s * (1 - sh) + 0.45 * sh }, sh > 0.5 ? { smile: -0.8, brow: -0.5, eyeX: -0.6 } : { smile: -0.3, brow: 0.6, eyeX: -0.7 * s, open: 0.1 });
      const g = show(G.pigeon); g.position.set(0.86, 0.02 * Math.abs(Math.sin(t * 9)), QZ - 0.55); g.scale.setScalar(2.4); g.rotation.y = 0.35 * Math.sin(t * 2.5) + 0.15; const c = show(G.card); c.position.set(0.86, 0.62, QZ - 0.56); c.rotation.set(0, 0, 0.12 * Math.sin(t * 7)); c.scale.setScalar(1.2);
      cam(vlerp(V(0.15, 1.5, QZ - 7.4), V(0.05, 1.48, QZ - 6.7), smooth(NE.line, SH.next.t1, t)), V(0, 1.55, QZ), 48); focus(0, QZ, 3.2);
    }
  },
  over(t) {
    if (t < NE.line) { pill(fx, 'THE NEXT GAME', W / 2, 262, { size: 66, scale: pop(t, SH.next.t0 + 0.1, 0.16) }); stamp('CANCELLED', W / 2, 450, t, NE.never, { size: 142, color: '#d3132a', rot: -0.06 }); }
    else label(fx, 'WHERE IS\nEVERYBODY?', W / 2, 350, { size: 128, color: '#ffd60a', scale: pop(t, NE.enough, 0.16), rot: -0.04 }); flash(t, NE.line, 0.3, 0.12);
  },
};

// ================================================================= 8. Wait, how many? (the card that fills the screen starts the video again)
const EN = { q: wordT('end', 'how') - 0.04, card: T_END - 0.52, full: T_END - 0.05 };
const end = {
  blur: (t) => (t > EN.card ? 3 : 1),
  scene(t) {
    reset(); crowd(t, 1); const h = C.ref, z = HZ, u = t - SH.end.t0, q = smooth(EN.q, EN.q + 0.12, t), r = smooth(EN.card, EN.card + 0.2, t), pad = V(-0.05, 1.12, z - 0.33), sc = Math.sin(t * 22), p = { ...POSES.stand, headX: lerp(-0.26, 0.03, q), headY: 0.1 * q * Math.sin(t * 4), torsoX: -0.03 };
    person(h, 0, 0, z, 0, p, {}); reach(h, p, 0, pad.clone().add(V(-0.1, -0.04, 0.04)), [1, -0.1, 1]); const ear = headAt(h, 0.12, 0.27, 0.0).add(V(0.02, 0.014 * sc, 0)), out = V(0.12, 1.5, z - 0.6); reach(h, p, 1, r > 0 ? vlerp(ear, out, r) : vlerp(pad.clone().add(V(0.07, 0.1, 0.05)), ear, q), q > 0.5 && r < 0.5 ? [2.0, 0.5, 2.0] : [1, 0.1, 1]);
    person(h, 0, 0, z, 0, p, r > 0.4 ? { pucker: 1, brow: -0.6, smile: 0 } : q > 0.4 ? { open: 0.4, brow: 1, sad: 0.5, smile: -0.4, wide: 0.5, eyeY: 0.1 } : { open: 0.2, smile: -0.2, brow: 0.4, eyeY: -0.8, eyeX: 0.3 * Math.sin(t * 14) });
    const g = show(G.pad); g.position.copy(pad); g.rotation.set(0.62, 0, 0); show(G.list); G.list.userData.set(V(pad.x, pad.y - 0.055, pad.z - 0.1), 0, 8.4, u * 4); if (r < 0.5) { const pc = show(G.pencil), hh = hand(h, 1); pc.position.copy(hh).add(vlerp(V(-0.02, -0.05, -0.02), V(0.17, 0.12, -0.02), q)); pc.rotation.set(0.3 * (1 - q), 0, lerp(-0.6, 2.15, q)); pc.scale.setScalar(1.1); }
    heap(0, z + 0.3, 520, 1.6, 0.3, 6); const cp = V(0.04, 1.5, z - 1.72); cam(vlerp(V(0.06, 1.52, z - 1.95), cp, smooth(SH.end.t0, EN.card, t)), V(0, 1.44, z), 46);
    if (r > 0.02) { const c = show(G.card), k = smooth(EN.card + 0.08, EN.full, t) ** 1.4, a = hand(h, 1).add(V(-0.03, 0.09, -0.05)), to = camera.position.clone().add(V(0, -0.004, 0.1)); c.position.copy(vlerp(a, to, k)); c.scale.setScalar(1.35); c.rotation.set(0, 0, 0.35 * (1 - k)); }
    focus(0, z, 2.2);
  },
  over(t) {
    const k = 1 - smooth(EN.card, EN.card + 0.1, t); for (const [x, y, s, d, r] of [[190, 470, 170, 0.0, -0.22], [890, 420, 220, 0.12, 0.18], [540, 280, 150, 0.24, 0.04]]) label(fx, '?', x, y + 12 * Math.sin(t * 6 + x), { size: s, color: '#ffd60a', scale: pop(t, EN.q + d, 0.15) * k, rot: r });
    const f = smooth(EN.full - 0.05, EN.full + 0.02, t); if (f > 0) { fx.fillStyle = `rgba(226,16,30,${f})`; fx.fillRect(0, 0, W, H); }
  },
};

// ---------------------------------------------------------------- frame
const SHOTS = { hook, tease, run, list, count, even, next, end };
const FLASH = SHOT_LIST.slice(1).map((s) => [s.t0, 0.3]);
const INNER = [HK.n53, TE.dance, TE.mad, RU.go, RU.cloud, LI.write, CO.c, CO.b, EV.line, NE.line]; // cuts inside a shot
const SHUTTER = 0.45 / 30; // how long each frame is exposed, for motion blur
window.BLUR = Number(new URLSearchParams(location.search).get('blur') ?? 1); // ?blur=0 for quick previews
const capY = (t) => (t >= SH.count.t0 && t < CO.c ? 1330 : 1235);
window.renderFrame = (t) => {
  const frame = Math.round(t * 30), sh = SHOT_LIST.find((s) => t >= s.t0 && t < s.t1) ?? SHOT_LIST.at(-1), X = SHOTS[sh.id], n = window.BLUR ? X.blur?.(t) ?? 1 : 1;
  bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H); glc.style.visibility = n > 1 ? 'hidden' : 'visible';
  const t0 = Math.max(sh.t0, ...INNER.filter((c) => c <= t)); // the blur never reaches back over a cut
  for (let i = 0; i < n; i++) { const u = n > 1 ? clamp(t + ((i + 1) / n - 1) * SHUTTER, t0 + (i + 1) * 1e-4, sh.t1 - 1e-4) : t; X.scene(u); renderer.render(S, camera); if (n > 1) { bg.globalAlpha = 1 / (i + 1); bg.drawImage(glc, 0, 0); bg.globalAlpha = 1; } }
  vignette(0.24); X.over?.(t, frame); grain(frame, 0.03);
  for (const [a, k] of FLASH) flash(t, a, k, 0.12);
  drawCaptions(t, capY(t)); return sh.id;
};
window.renderCover = () => {
  window.BLUR = 0; bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H); glc.style.visibility = 'visible'; hook.scene(HK.n53 + 0.5); cam(V(0.2, 1.35, HZ - 3.75), V(0, 2.18, HZ), 54); N.sky.position.copy(camera.position); renderer.render(S, camera); vignette(0.3);
  counter(53, 1, 0, { y: 390, scale: 1.3 }); label(fx, 'RED CARDS', W / 2, 1390, { size: 165, color: '#ff3b30', stroke: '#fff', strokeW: 30 }); label(fx, 'IN ONE GAME!', W / 2, 1545, { size: 118 }); grain(1, 0.03);
};
window.EVENTS = { cuts: SHOT_LIST.map((x) => x.t0), ids: ORDER, hk: HK, te: TE, ru: RU, li: LI, co: CO, ev: EV, ne: NE, en: EN, deal: DEAL, cards: Array.from({ length: 43 }, (_, i) => cardT(i)), coaches: COL.map((c) => c.t), pows: POWS.map((q) => RU.cloud + q[3]), end: T_END };
window.TIMELINE = TL; window.READY = true;
