// "This dog saved the World Cup!" The true story of Pickles, who found the stolen World Cup trophy in London in 1966.
// A 3D explainer short, rendered frame by frame. People come from ../../soccer-short/scene/athlete.js (dressed in cast.js), Pickles from
// dog.js, the places from sets.js and everything he sniffs at from props.js. Everybody is a cartoon stand-in; the scenes are illustrations.
import * as THREE from 'three';
import { RoomEnvironment } from '/soccer-short/node_modules/three/examples/jsm/environments/RoomEnvironment.js';
import { applyPose, mixPose, POSES, runPose, faceAngle, rng } from '/soccer-short/scene/world.js';
import { setFace, WIND } from '/soccer-short/scene/athlete.js';
import { makeSummer, MID } from '/fastest-goal-short/scene/summer.js';
import { makeDog, setDog, trot } from './dog.js';
import { CAST, wear, mask } from './cast.js';
import { makeHall, makeStreet, makeStation, makeShow, makeParty, glowTex, glowSprite } from './sets.js';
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
const GL = (() => { const r = rng(71); return Array.from({ length: 90 }, () => [r(), r(), r(), r()]); })();
function glitter(t, k = 1) { // ice crystals floating in the air
  fx.save(); fx.globalCompositeOperation = 'lighter';
  for (const [a, b, c, d] of GL) { const z = 0.35 + 0.65 * c, x = ((a + 0.02 * t * z + 0.012 * Math.sin(t * 1.3 + d * 9)) % 1) * W, y = ((b + 0.045 * t * z) % 1) * H, tw = 0.35 + 0.65 * Math.sin(t * (3 + 5 * d) + a * 40) ** 2, r = 2 + 4.5 * z * z; fx.globalAlpha = 0.55 * k * tw * z; const g = fx.createRadialGradient(x, y, 0, x, y, r * 1.7); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.65)'); g.addColorStop(1, 'rgba(230,240,255,0)'); fx.fillStyle = g; fx.fillRect(x - 2 * r, y - 2 * r, 4 * r, 4 * r); }
  fx.restore();
}
function bubble(text, x, y, s, o = {}) {
  if (s <= 0.01) return; const size = o.size ?? 84;
  fx.save(); fx.translate(x, y); fx.scale(s, s); fx.rotate(o.rot ?? 0); fx.font = `900 ${size}px InterB, sans-serif`;
  const w = fx.measureText(text).width + size * 1.0, h = size * 1.75, dx = (o.tx ?? x) - x, dy = (o.ty ?? y + 200) - y;
  const path = () => { fx.beginPath(); fx.roundRect(-w / 2, -h / 2, w, h, h * 0.42); }, tail = () => { const a = clamp(dx * 0.35, -w * 0.3, w * 0.3); fx.beginPath(); fx.moveTo(a - 34, h / 2 - 12); fx.lineTo(dx, dy); fx.lineTo(a + 34, h / 2 - 12); fx.closePath(); };
  fx.shadowColor = 'rgba(0,0,0,0.45)'; fx.shadowBlur = 24; fx.shadowOffsetY = 8; fx.lineJoin = 'round'; fx.strokeStyle = '#0b1120'; fx.lineWidth = 16; path(); fx.stroke(); tail(); fx.stroke(); fx.shadowColor = 'transparent'; fx.fillStyle = '#fff'; path(); fx.fill(); tail(); fx.fill();
  fx.fillStyle = o.color ?? '#0b1120'; fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.fillText(text, 0, size * 0.05); fx.restore();
}
// ---------------------------------------------------------------- the world: one scene for every place; people and things move to where they are needed
const move = (id, t) => { const i = SHOT_LIST.findIndex((s) => s.id === id); SHOT_LIST[i].t0 = SHOT_LIST[i - 1].t1 = t; };
move('find', SEG.find.start - 0.06); move('hero', SEG.hero.start - 0.05);
renderer.localClippingEnabled = true;
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const hall = makeHall(env, renderer), street = makeStreet(env, renderer), station = makeStation(env, renderer), show = makeShow(env, renderer), party = makeParty(env, renderer);
const N = makeSummer(renderer); N.S.environment = env; N.S.environmentIntensity = 0.3; for (const b of N.boards) b.visible = false;
const camera = new THREE.PerspectiveCamera(60, W / H, 0.05, 900);
const C = CAST(renderer), D = makeDog(renderer, { scale: 1.05 });
const news = P.newsTexture(renderer), scraps = P.makeScraps(34, news), G = {
  cup: P.makeTrophy(), parcel: P.makeParcel(renderer, news), parcelB: P.makeParcel(renderer, news), note: P.makeNote(renderer), mag: P.makeMagnifier(), clapper: P.makeClapper(renderer), menu: P.makeMenu(renderer),
  sus: P.makeSign(renderer, ['SUSPECT', 'No. 1'], 0.5, 0.3), good: P.makeSign(renderer, ['GOOD', 'BOY'], 0.3, 0.2), stool: new THREE.Group(), glow: glowSprite(glowTex('255,246,205', '255,196,60'), 1, 1),
};
{ const s = G.stool; P.mesh(s, P.CY(0.25, 0.25, 0.07, 40), P.std(0xa81c2c, 0.6), 0, 0.565, 0); P.mesh(s, P.CY(0.255, 0.255, 0.03, 40), P.std(0xd8a445, 0.3, { metalness: 0.5 }), 0, 0.52, 0); P.mesh(s, P.CY(0.05, 0.06, 0.52, 20), P.std(0x2a2c33, 0.4), 0, 0.26, 0); P.mesh(s, P.CY(0.2, 0.22, 0.04, 32), P.std(0x2a2c33, 0.4), 0, 0.02, 0); }
// what Pickles can wear
const bow = P.makeBowTie(0x16171d); bow.castShadow = true; bow.scale.setScalar(1.25);
const shades = P.makeShades(); D.hs.add(shades);
const medal = P.makeMedal(); const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.0085, 10, 48), P.std(0x1f55c4, 0.6)); ribbon.rotation.x = Math.PI / 2; ribbon.scale.set(1, 1.02, 1.9);
D.collar.add(ribbon); medal.scale.setScalar(1.3);
// a hero's cape, waving behind him
const cape = (() => { const nu = 26, nv = 18, g = new THREE.PlaneGeometry(1, 1, nv, nu), m = new THREE.Mesh(g, P.std(0xe0182c, 0.6, { side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; D.root.add(m);
  m.userData.wave = (t) => { const p = g.attributes.position; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = (j / nv - 0.5) * 2, w = 0.09 + 0.34 * u, a = Math.sin(u * 5 - t * 9 + v * 0.8), b = Math.sin(u * 8 - t * 12 - v * 2); p.setXYZ(i * (nv + 1) + j, v * w + 0.16 * u + 0.06 * u * b, 0.55 + 0.34 * u - 0.12 * u * u + 0.075 * u * a - 0.035 * v * v * (1 - u) , -0.13 + 0.56 * u + 0.03 * a * u); } p.needsUpdate = true; g.computeVertexNormals(); }; return m; })();
// the lead between his collar and a hand
const lead = new THREE.Mesh(new THREE.BufferGeometry(), P.std(0x9a2430, 0.55)); lead.castShadow = true; lead.frustumCulled = false;
function setLead(a, b, sag = 0.12) { const m = a.clone().add(b).multiplyScalar(0.5); m.y -= sag; lead.geometry.dispose(); lead.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 24, 0.0065, 7); put(lead); }
// tins of dog food in a big pile. row 0 is at the bottom
const CAN = { r: 0.054, h: 0.125 }, canL = []; { const r = rng(6); for (let k = 0; k < 6; k++) { const n = 10 - k, dp = 4; for (let j = 0; j < dp; j++) for (let i = 0; i < n; i++) canL.push({ x: (i - (n - 1) / 2) * CAN.r * 2.06 + (j % 2) * 0.012, y: k * CAN.h, z: (j - (dp - 1) / 2) * CAN.r * 2.06, k, ry: (r() - 0.5) * 1.1, d: r(), s: r() }); } }
const cans = new THREE.InstancedMesh(new THREE.CylinderGeometry(CAN.r, CAN.r, CAN.h - 0.004, 30), [P.std(0xffffff, 0.34, { map: P.canTexture(renderer) }), P.std(0xdfe3e8, 0.25, { metalness: 0.6 }), P.std(0xdfe3e8, 0.25, { metalness: 0.6 })], canL.length); cans.castShadow = cans.receiveShadow = true; cans.frustumCulled = false;
// confetti in the air
const CF = 260, conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.03, 0.019), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5 }), CF), CFR = (() => { const r = rng(8), c = new THREE.Color(); return Array.from({ length: CF }, (_, i) => { conf.setColorAt(i, c.set([0xffd21f, 0xe0303c, 0xffffff, 0x2f7fe0, 0x35b558][i % 5])); return [r(), r(), r(), r(), r(), r()]; }); })(); conf.frustumCulled = false; conf.castShadow = true;
const cM = new THREE.Matrix4(), cQ = new THREE.Quaternion(), cE = new THREE.Euler(), ONE = V(1, 1, 1);
function confetti(t, [x, y, z], [w, h, d], k = 1) { put(conf); CFR.forEach(([a, b, c, e, f, g], i) => { const sp = 0.55 + 0.5 * e, u = (((b - t * sp / h) % 1) + 1) % 1; cE.set(t * (3 + 5 * f) + a * 9, t * (2 + 4 * g) + b * 9, c * 9); cQ.setFromEuler(cE); cM.compose(V(x + (a - 0.5) * w + 0.06 * Math.sin(t * 3 + i), y + (u - 0.5) * h, z + (c - 0.5) * d), cQ, i / CF < k ? ONE : V(0, 0, 0)); conf.setMatrixAt(i, cM); }); conf.instanceMatrix.needsUpdate = true; }
// Pickles needs his eyes to be found by labels and arrows
let cur = party.S; const PEOPLE = Object.values(C), THINGS = [...PEOPLE.map((h) => h.holder), D.holder, ...Object.values(G), ...scraps, lead, cans, conf, medal, bow];
function put(o) { if (o.parent !== cur) cur.add(o); o.visible = true; return o; }
function reset(S) { cur = S; for (const o of THINGS) o.visible = false; for (const h of PEOPLE) { h.holder.position.set(0, 0, 0); h.holder.rotation.set(0, 0, 0); h.M.face.color.set(0xffffff); if (h.helmet) { h.helmet.visible = true; if (h.helmet.parent !== h.head) h.head.add(h.helmet); h.helmet.position.set(0, 0, 0); h.helmet.rotation.set(0, 0, 0); } wear(h, 'kit'); }
  for (const o of Object.values(G)) { o.rotation.set(0, 0, 0); } G.cup.scale.setScalar(1.12); G.menu.scale.setScalar(1); hall.glass.position.y = hall.caseY; hall.glass.rotation.set(0, 0, 0); hall.glass.visible = true; shades.visible = ribbon.visible = cape.visible = false; D.band.visible = D.tag.visible = true; D.holder.rotation.set(0, 0, 0); WIND.k.value = 0; show.ped.visible = show.film.visible = false; }
const FACE_CAM = Math.PI; void FACE_CAM; // everybody looks towards -z, where the cameras are
function person(h, x, y, z, yaw, p, f = {}) { put(h.holder); h.holder.position.set(x, y, z); h.root.rotation.set(0, yaw, 0); applyPose(h, p); setFace(h, f); h.holder.updateMatrixWorld(true); return h; }
function pickles(x, y, z, yaw, p) { put(D.holder); D.holder.position.set(x, y, z); D.root.rotation.set(0, yaw, 0); setDog(D, p); D.holder.updateMatrixWorld(true); }
const dogAt = (x, y, z) => { D.holder.updateMatrixWorld(true); return D.hs.localToWorld(V(x, y, z)); }, hand = (h, i) => { h.holder.updateMatrixWorld(true); return (i ? h.handR : h.handL).getWorldPosition(V()); }, headOf = (h, x = 0, y = 0.1, z = 0) => { h.holder.updateMatrixWorld(true); return h.head.localToWorld(V(x, y, z)); };
const cup = (p, ry = 0, s = 1.12) => { put(G.cup); G.cup.position.copy(p); G.cup.rotation.set(0, ry, 0); G.cup.scale.setScalar(s); };
const glow = (p, s, o) => { if (o < 0.01) return; put(G.glow); G.glow.position.copy(p); G.glow.scale.setScalar(s); G.glow.material.opacity = o; };
const HAPPY = { smile: 1, open: 0.75, brow: 0.5 }, PANT = (t) => ({ breath: t, pant: true, open: 0.5 + 0.125 * (Math.sin(t * 20) > 0 ? 1 : 0), tongue: 1, smile: 1 });
const cheerPose = (t, ph, k = 1) => ({ ...POSES.stand, shX: [2.65 + 0.2 * Math.sin(t * 9 + ph), 2.7 - 0.2 * Math.sin(t * 9 + ph)], shZ: [-0.32, 0.32], elX: [0.35, 0.35], headX: 0.08, headY: 0.1 * Math.sin(t * 3 + ph), lift: 0.05 * k * Math.abs(Math.sin(t * 8 + ph)) });
const clap = (t, ph) => { const c = 0.5 + 0.5 * Math.sin(t * 21 + ph); return { ...POSES.stand, shX: [0.95, 0.95], shZ: [lerp(0.42, 0.12, c), lerp(-0.42, -0.12, c)], elX: [1.05, 1.05], headY: 0.12 * Math.sin(t * 2 + ph) }; };
// rays of light behind something (drawn on top, softly)
function rays(c, t, k, r1 = 1050) { if (k <= 0) return; fx.save(); fx.translate(c.x, c.y); fx.globalCompositeOperation = 'screen'; fx.globalAlpha = k; for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + t * 0.35, g = fx.createRadialGradient(0, 0, 90, 0, 0, r1); g.addColorStop(0, 'rgba(255,226,130,0.95)'); g.addColorStop(1, 'rgba(255,214,110,0)'); fx.fillStyle = g; fx.beginPath(); fx.moveTo(0, 0); fx.arc(0, 0, r1, a, a + 0.2); fx.closePath(); fx.fill(); } fx.restore(); }
function sparkle(x, y, r, a = 1, rot = 0) { if (r < 1) return; fx.save(); fx.translate(x, y); fx.rotate(rot); fx.globalAlpha = a; fx.fillStyle = '#fffbe2'; fx.shadowColor = '#ffd23c'; fx.shadowBlur = 26; fx.beginPath(); for (let i = 0; i < 8; i++) { const q = i % 2 ? r * 0.16 : r, b = i * Math.PI / 4; fx.lineTo(Math.cos(b) * q, Math.sin(b) * q); } fx.closePath(); fx.fill(); fx.restore(); }
function cupSparkles(t, s = 1) { const L = [[0.02, 0.34, 0], [-0.03, 0.2, 1.7], [0.045, 0.27, 3.1], [-0.045, 0.33, 4.4]]; for (const [x, y, ph] of L) { const u = Math.max(0, Math.sin(t * 5 + ph)) ** 6, p = project(G.cup.localToWorld(V(x, y, -0.04))); sparkle(p.x, p.y, 62 * u * s, u, t + ph); } }
function flash(t, t0, k = 0.9, d = 0.22) { if (t >= t0 && t < t0 + d) { fx.fillStyle = `rgba(255,255,255,${k * (1 - (t - t0) / d) ** 1.5})`; fx.fillRect(0, 0, W, H); } }
function lines(cx, cy, r0, r1, n, a, t) { fx.save(); fx.strokeStyle = `rgba(255,255,255,${a})`; fx.lineCap = 'round'; const q = rng(Math.floor(t * 15) + 3); for (let i = 0; i < n; i++) { const b = (i + q()) / n * Math.PI * 2, u = r0 + q() * 120; fx.lineWidth = 4 + 9 * q(); fx.beginPath(); fx.moveTo(cx + Math.cos(b) * u, cy + Math.sin(b) * u); fx.lineTo(cx + Math.cos(b) * r1, cy + Math.sin(b) * r1); fx.stroke(); } fx.restore(); }

// ================================================================= 1 + 8b. THE PARTY: the first picture, and where the story ends (it loops)
const T_END = TL.duration, HK = { cup: wordT('hook', 'worldcup', 0) - 0.05 };
const EN = { stadium: SH.end.t0, party: wordT('end', 'guess') - 0.06, reveal: wordT('end', 'party') - 0.08 };
// u = time since the video starts over (so u < 0 at the end of the video), on = 0 while the menu still hides him
function partyScene(u, on = 1) {
  reset(party.S); const Z = 0.26; const nod = Math.sin(u * 2 * Math.PI * 1.6), bnc = on > 0 && on < 1 ? 0.06 * Math.sin(Math.PI * on) : 0;
  pickles(-0.115, party.seat + bnc, Z, -0.02, { sit: 1, ...(on > 0.35 ? PANT(u) : { smile: 0.5 }), wag: u, wagAmp: 0.5, headZ: 0.09 * nod + 0.04, headX: 0.0, headY: -0.1 + 0.04 * Math.sin(u * 5), ear: 0.35 + 0.35 * Math.sin(u * 9) * (on < 0.5 ? 1 : 0.35), brow: 0.5, wide: 0.5, paws: [[-0.2, 0.262], [-0.2, 0.262]], eyeX: 0.1 });
  { const q = D.collar.localToWorld(V(0, 0, -0.125)); put(bow); bow.position.set(q.x, q.y - 0.062, q.z - 0.028); bow.rotation.set(-0.15, 0, 0.05 * Math.sin(u * 6)); D.tag.visible = false; }
  cup(V(0.2, party.table + 0.004, -0.3), -0.12, 1.2);
  const L = [[C.red1, -0.6, 1.0, 0], [C.cap, 0.55, 1.08, 1.4], [C.red2, 1.2, 1.4, 2.9], [C.red3, -1.22, 1.45, 4.1]];
  for (const [h, x, z, ph] of L) { wear(h, 'suit'); const s = Math.sign(x), peek = { ...POSES.stand, torsoX: -0.12, torsoY: 0.18 * s, headY: 0.5 * s, headX: -0.18, shX: [0.3, 0.3], elX: [0.6, 0.6] }, c = ph === 0 || ph > 2.5 ? cheerPose(u, ph, 0.7) : clap(u, ph); person(h, x, 0, z, 0.1 * s, mixPose(peek, c, on), on < 0.5 ? { smile: 0.4, brow: 0.8, open: 0.1, eyeX: -0.5 * s, eyeY: -0.5 } : { ...HAPPY, eyeX: -0.25 * s, eyeY: -0.3 }); }
  if (on < 1) { put(G.menu); G.menu.scale.setScalar(1.08); G.menu.position.set(-0.115 - 0.75 * on, party.table + 0.004 + 1.9 * on - 0.5 * on * on, -0.4 - 0.25 * on); G.menu.rotation.set(0.04 + 1.6 * on, 0.4 * on, 0.02 * Math.sin(u * 7) * (1 - on) - 2.4 * on); }
  party.flags.forEach((f) => { f.rotation.x = 0.16 * Math.sin(u * 3 + f.userData.ph); }); party.bulbs.forEach((b, i) => { b.material.opacity = 0.55 + 0.35 * Math.sin(u * 4 + i * 2.1); });
  if (on > 0) confetti(u + 0.6, [0, 1.35, 0.35], [2.6, 2.4, 1.9], on);
  party.S.userData.focus(0, 1.05, 0.3, 1.6, [-0.55, 0.62, -0.75]);
}
const HOOKCAM = [V(0.03, 1.3, -1.78), V(0.02, 1.075, 0), 44];
const hook = {
  scene(t) {
    partyScene(t); if (t < HK.cup) { const k = smooth(0, HK.cup, t); cam(vlerp(HOOKCAM[0], V(0.03, 1.27, -1.6), k), vlerp(HOOKCAM[1], V(0.02, 1.09, 0), k), HOOKCAM[2]); }
    else { const k = smooth(HK.cup, SH.hook.t1, t); cam(vlerp(V(0.42, 1.12, -1.18), V(0.3, 1.14, -1.02), k), V(0.045, 1.12, -0.05), 43); } return party.S;
  },
  over(t) { cupSparkles(t, t < HK.cup ? 1 : 1.5); pill(fx, 'TRUE STORY', W / 2, 228, { size: 46, scale: 1, bg: 'rgba(211,19,42,0.95)' }); flash(t, HK.cup, 0.3, 0.12); },
};

// ================================================================= 2. STOLEN! London, March 1966
const TH = { peek: wordT('theft', 'somebody') - 0.12, grab: wordT('theft', 'stole'), gone: wordT('theft', 'trophy') - 0.02, stamp: wordT('theft', 'london') - 0.12 };
const sneak = (h, y, p, f) => { person(h, 0, y, 0.74, 0, p, f); };
const theft = {
  blur: (t) => (t < TH.peek ? 1 : 1),
  scene(t) {
    reset(hall.S); const top = hall.cushion;
    if (t < TH.peek) {
      cup(V(0, top, 0), 0.25 + (t - SH.theft.t0) * 0.35); const u = t - SH.theft.t0; person(C.guard, -0.86, 0, 1.05, -0.1, { ...POSES.stand, shX: [-0.35, -0.35], shZ: [0.12, -0.12], elX: [0.75, 0.75], headY: 0.32 * Math.sin(u * 2.4), torsoX: 0.05 }, { smile: 0.8, brow: 0.2 });
      const k = easeOut3(u / (TH.peek - SH.theft.t0)); cam(vlerp(V(0.75, 1.75, -3.3), V(0.12, 1.36, -1.42), k), vlerp(V(0, 1.45, 0.6), V(-0.05, 1.33, 0), k), 47);
    } else if (t < TH.gone) {
      const u = t - TH.peek, up = easeOut3((u - 0.06) / 0.26), g = smooth(TH.grab - 0.12, TH.grab + 0.03, t), aw = smooth(TH.grab + 0.06, TH.grab + 0.34, t), dn = smooth(TH.grab + 0.28, TH.gone, t); hall.glass.position.y = hall.caseY + 0.5 * smooth(TH.grab - 0.2, TH.grab, t) - 0.5 * smooth(TH.gone - 0.16, TH.gone - 0.02, t); hall.glass.rotation.z = 0.12 * smooth(TH.grab - 0.2, TH.grab, t) - 0.12 * dn;
      const y = lerp(-0.62, 0.05, up) - 0.8 * dn, look = 0.9 * Math.sin(u * 9), h = C.thief, cp = vlerp(V(0, top, 0), V(0.0, top + 0.24, 0.32), aw).add(V(0, -0.75 * dn, 0.2 * dn)), p = { ...POSES.stand, torsoX: -0.1 - 0.12 * g, headY: 0.35 * Math.sin(u * 9) * (1 - g), headX: 0.06, shX: [0.4, 0.4], elX: [1.5, 1.5] };
      put(h.holder); h.holder.position.set(0, y, 0.74); h.root.rotation.set(0, 0, 0); const wig = 0.02 * Math.sin(u * 30) * (1 - g), hold = vlerp(V(0, top + 0.36 + wig, 0.4), cp.clone().add(V(0, 0.18, 0.05)), g); reach(h, p, 0, hold.clone().add(V(lerp(-0.13, -0.06, g), -0.02, 0)), [1.0, -0.1, 1.0]); reach(h, p, 1, hold.clone().add(V(lerp(0.13, 0.06, g), -0.02 - 2 * wig, 0)), [1.0, 0.1, 1.0]); sneak(h, y, p, { smile: 1, brow: g > 0.5 ? 0.6 : -0.4, eyeX: look * (1 - g), eyeY: g > 0.2 ? -0.5 : 0 }); mask(h); cup(cp, 0.3 + 1.2 * aw);
      person(C.guard, 0.72, 0, 1.75, 0.16, { ...POSES.stand, headX: -0.32 + 0.05 * Math.sin(u * 3), headY: -0.15, torsoX: -0.05, torsoZ: 0.06, shX: [-0.35, -0.35], shZ: [0.12, -0.12], elX: [0.75, 0.75] }, { blink: 1, open: 0.3 + 0.2 * Math.sin(u * 5), smile: 0.1 });
      cam(V(0.16, 1.55, -1.72), V(0.06, 1.42, 0.3), 46);
    } else {
      const u = t - TH.gone, a = pop(t, TH.gone + 0.05, 0.22), sh = u > 0.2 ? 0.012 * Math.sin(t * 60) : 0; const h = person(C.guard, sh, 0.1 * Math.sin(Math.PI * clamp((u - 0.1) / 0.3)), 0.62, 0, { ...POSES.stand, torsoX: -0.16 * a, headX: -0.18, shX: [1.9 * a, 1.9 * a], shZ: [-0.52, 0.52], elX: [2.1, 2.1] }, { open: u > 0.05 ? 1 : 0.2, wide: u > 0.05 ? 1 : 0, brow: 1, smile: -0.4, eyeY: -0.55 }); h.helmet.position.y = 0.12 * Math.sin(Math.PI * clamp((u - 0.05) / 0.4)); h.helmet.rotation.z = 0.08 * Math.sin(t * 30) * Math.exp(-u * 3);
      const k = smooth(TH.gone, SH.theft.t1, t); cam(vlerp(V(0.06, 1.72, -1.8), V(0.02, 1.7, -1.5), k), V(0, 1.42, 0.2), 45); shake(t, TH.gone + 0.05, 0.02);
    }
    hall.S.userData.focus(0, 1.1, 0.4, 1.9, [-0.5, 0.72, -0.7]); return hall.S;
  },
  over(t) {
    if (t < TH.peek) { cupSparkles(t, 1.2); stamp('1966', W / 2, 330, t, SEG.theft.start + 0.12, { size: 200, color: '#d3132a', rot: -0.06 }); pill(fx, 'LONDON, ENGLAND', W / 2, 545, { size: 50, scale: pop(t, SEG.theft.start + 0.5, 0.16) }); }
    else if (t < TH.gone) { const z = project(headOf(C.guard, 0.1, 0.42, 0)); for (let i = 0; i < 3; i++) { const q = ((t - TH.peek) * 0.8 + i / 3) % 1; label(fx, 'Z', z.x + 26 + 80 * q, z.y - 20 - 190 * q, { size: 46 + 46 * q, alpha: Math.sin(Math.PI * q), color: '#bfe3ff' }); } const p = project(headOf(C.thief, 0, 0.36, 0)); label(fx, '?', p.x, p.y - 60, { size: 170, color: '#ffd60a', scale: pop(t, TH.peek + 0.22, 0.16) * (1 - smooth(TH.gone - 0.2, TH.gone - 0.08, t)), rot: 0.1 * Math.sin(t * 8) }); }
    else { stamp('GONE!', W / 2, 300, t, TH.stamp, { size: 190, color: '#d3132a', rot: -0.07 }); const c = project(V(0, hall.cushion + 0.12, 0)); if (t > TH.gone + 0.1) { fx.save(); fx.setLineDash([22, 18]); fx.lineDashOffset = -t * 60; ring(fx, c.x, c.y, 128, { alpha: clamp((t - TH.gone - 0.1) * 6), color: '#ffd60a', width: 9 }); fx.restore(); } }
    flash(t, TH.peek, 0.3, 0.12); flash(t, TH.gone, 0.35, 0.12);
  },
};

// ================================================================= 3. A RANSOM NOTE ... and no trophy anywhere
const CP = { note: wordT('cops', 'got') - 0.1, mag: wordT('cops', 'but') - 0.05, hats: wordT('cops', 'find') - 0.06, any: wordT('cops', 'anywhere') - 0.02 };
const magnify = { c: V(), on: false };
const cops = {
  scene(t) {
    magnify.on = false;
    if (t < CP.mag) {
      reset(station.S); const X = station.officeX, a = pop(t, CP.note, 0.26), tr = 0.004 * Math.sin(t * 55), np = V(X + 0.0, lerp(0.95, 1.3, a) + tr, 0.12), h = C.cop1, p = { ...POSES.stand, torsoX: -0.05, headX: -0.16 + 0.05 * Math.sin(t * 6) };
      put(h.holder); h.holder.position.set(X, 0, 0.62); h.root.rotation.set(0, 0, 0); for (const i of [0, 1]) reach(h, p, i, np.clone().add(V((i ? 1 : -1) * 0.18, -0.1, 0.03)), [1.0, i ? 0.1 : -0.1, 0.9]); person(h, X, 0, 0.62, 0, p, { open: 0.5 + 0.3 * Math.sin(t * 13), brow: 0.9, wide: 0.7, smile: -0.3, eyeY: -0.35, eyeX: 0.3 * Math.sin(t * 5) }); put(G.note); G.note.scale.setScalar(0.86); G.note.position.copy(np); G.note.rotation.set(0.1, 0, 0.03 * Math.sin(t * 6));
      person(C.cop2, X + 0.62, 0, 0.95, 0.22, { ...POSES.stand, torsoX: -0.16, torsoZ: 0.16, headY: 0.3, headX: -0.15, shX: [0.5, 1.9], shZ: [-0.1, 0.4], elX: [0.8, 2.2] }, { open: 0.7, wide: 0.6, brow: 1, smile: -0.2, eyeX: -0.6, eyeY: -0.4 });
      const k = easeOut3((t - SH.cops.t0) / 1.2); cam(vlerp(V(X + 0.1, 1.5, -1.9), V(X + 0.03, 1.4, -1.38), k), vlerp(V(X, 1.42, 0.2), V(X, 1.2, 0.1), k), 46); station.S.userData.focus(X, 1.2, 0.5, 1.7, [-0.55, 0.6, -0.8]); return station.S;
    }
    reset(street.S);
    if (t < CP.hats) { const u = t - CP.mag, h = C.cop2, p = { ...POSES.stand, torsoX: -0.2, headX: 0.08, headY: 0.1 * Math.sin(u * 8) }, cp = vlerp(V(0.03, 1.64, -1.18), V(0.0, 1.62, -1.02), smooth(CP.mag, CP.hats, t)); put(h.holder); h.holder.position.set(0, 0, 0); h.root.rotation.set(0, 0, 0); applyPose(h, p); h.holder.updateMatrixWorld(true); const m = h.eyes[0].getWorldPosition(V()).lerp(cp, 0.17).add(V(0.012 * Math.sin(u * 9), 0.01 * Math.sin(u * 13) - 0.004, 0)); reach(h, p, 0, m.clone().add(V(-0.02, -0.29, 0.02)), [1.2, -0.1, 1.8]); person(h, 0, 0, 0, 0, p, { smile: -0.1, open: 0.2, wide: 0.6, brow: 0.7, eyeX: 0.6 * Math.sin(u * 7) }); put(G.mag); G.mag.position.copy(m); G.mag.rotation.set(0, 0, -0.06); magnify.on = true; magnify.c.copy(m);
      cam(cp, V(-0.01, 1.58, 0), 44); street.S.userData.focus(0, 1.3, 0, 1.4, [-0.6, 0.55, -0.6]); }
    else { // looking under each other's helmet
      const u = t - CP.hats, a = pop(t, CP.hats + 0.02, 0.2), A = C.cop1, Bc = C.cop2; const hp = V(0.27, lerp(1.83, 2.02, a), 0.02), p = { ...POSES.stand, torsoX: -0.12, torsoZ: -0.05, headY: -0.62, headX: 0.12, shX: [0.4, 0.4], elX: [1.2, 1.2] }; put(A.holder); A.holder.position.set(-0.36, 0.02, 0.02); A.root.rotation.set(0, -0.35, 0); reach(A, p, 1, hp.clone().add(V(-0.13, 0.02, -0.03)), [2.2, 0.2, 0.6]); person(A, -0.36, 0.02, 0.02, -0.35, p, { open: 0.3, wide: 0.7, brow: 1, smile: -0.4, eyeX: -0.6, eyeY: 0.35 });
      person(Bc, 0.3, -0.06, 0.05, 0.12, { ...POSES.stand, shX: [0.75, 0.75], shZ: [-0.75, 0.75], elX: [1.5, 1.5], headX: 0.06, torsoX: 0.03 }, { smile: -0.6, sad: 0.4, brow: 0.6, eyeY: 0.7 }); put(Bc.helmet); Bc.helmet.position.copy(hp).add(V(0, -0.2, 0)); Bc.helmet.rotation.set(-0.12, 0.1, 0.32 * a + 0.05 * Math.sin(u * 16));
      cam(vlerp(V(0.0, 1.62, -1.95), V(0.0, 1.62, -1.75), smooth(CP.hats, SH.cops.t1, t)), V(0, 1.52, 0), 45); street.S.userData.focus(0, 1.2, 0, 1.6, [-0.6, 0.55, -0.6]); }
    return street.S;
  },
  over(t) {
    if (t >= CP.mag && t < CP.hats) { const c = project(magnify.c), e = project(magnify.c.clone().add(V(0.1, 0, 0))), r = Math.abs(e.x - c.x), z = 1.9; fx.save(); fx.beginPath(); fx.arc(c.x, c.y, r * 0.985, 0, 7); fx.clip(); fx.drawImage(glc, c.x - r / z, c.y - r / z, 2 * r / z, 2 * r / z, c.x - r, c.y - r, 2 * r, 2 * r); const g = fx.createLinearGradient(c.x - r, c.y - r, c.x + r, c.y + r); g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(0.3, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(190,225,255,0.16)'); fx.fillStyle = g; fx.fillRect(c.x - r, c.y - r, 2 * r, 2 * r); fx.restore(); }
    if (t >= CP.hats) { for (const [x, y, s, d, r] of [[170, 420, 150, 0.12, -0.25], [905, 330, 190, 0.2, 0.2], [540, 260, 130, 0.3, 0.05]]) label(fx, '?', x, y + 10 * Math.sin(t * 6 + x), { size: s, color: '#ffd60a', scale: pop(t, CP.hats + d, 0.16), rot: r }); stamp('NOTHING!', W / 2, 1010, t, CP.any, { size: 150, color: '#d3132a', rot: -0.05 }); }
    flash(t, CP.mag, 0.3, 0.12); flash(t, CP.hats, 0.3, 0.12);
  },
};

// ================================================================= 4. ONE WEEK LATER: a man takes his dog for a walk
const SN = { days: wordT('sniff', 'week') - 0.06, name: wordT('sniff', 'pickles') - 0.02, sniff: wordT('sniff', 'sniffed') - 0.1, woof: SEG.sniff.end + 0.05 };
const PAR = V(-0.42, 0.0, 0.93);
const walker = (h, x, z, t, i = 1) => { const ph = t * 2 * Math.PI * 0.95, r = runPose(ph), s = Math.sin(ph), c = Math.cos(ph); void r; return { hipX: [-0.42 * s, 0.42 * s], knee: [-0.12 - 0.55 * Math.max(0, -c), -0.12 - 0.55 * Math.max(0, c)], hipZ: [-0.03, 0.03], torsoX: -0.04, shX: [0.4 * s, 0.75], shZ: [-0.1, 0.12], elX: [0.35, 0.75], lift: 0.015 * Math.abs(c) }; };
const sniff = {
  blur: (t) => (t < SN.sniff ? 3 : 1),
  scene(t) {
    reset(street.S); const own = C.owner;
    if (t < SN.sniff) { // towards the camera, along the pavement (-x)
      const u = t - SH.sniff.t0, x = 1.5 - 1.15 * u, ph = u * 2.15, T = trot(ph, 0.14, 0.075); pickles(x, 0, 0.12, Math.PI / 2 + 0.05 * Math.sin(u * 5), { ...T, ...PANT(u), wag: u, wagAmp: 0.6, tail: 0.3, headX: 0.05 + 0.05 * Math.sin(ph * 4 * Math.PI), headY: 0.12 * Math.sin(u * 3), headZ: 0.06 * Math.sin(ph * 2 * Math.PI), ear: 0.3 * Math.sin(ph * 4 * Math.PI), flop: 0.25 * Math.sin(ph * 4 * Math.PI + 1), wide: 0.4, brow: 0.4, tagSwing: 0.3 * Math.sin(ph * 4 * Math.PI) });
      person(own, x + 1.3, 0, -0.4, Math.PI / 2, walker(own, 0, 0, u), { smile: 0.9, open: 0.1, eyeX: 0.1, eyeY: -0.3 }); D.holder.updateMatrixWorld(true); setLead(D.collar.localToWorld(V(0, 0.01, 0.11)), hand(own, 1), 0.1);
      cam(V(x - 1.78, 0.62, -0.34), V(x + 0.2, 0.84, 0.0), 50); street.S.userData.focus(x + 0.3, 0.7, 0, 1.9, [-0.75, 0.55, -0.45]); return street.S;
    }
    put(G.parcel); G.parcel.position.copy(PAR); G.parcel.rotation.set(0, 0.5, 0); G.parcel.rotation.z = 1.32; G.parcel.position.y = 0.075; G.parcel.position.x += 0.17; G.parcel.userData.rip(0);
    if (t < SN.woof) { // nose down
      const u = t - SN.sniff, a = smooth(0, 0.28, u), s = Math.sin(u * 2 * Math.PI * 5.2), go = 0.16 * (1 - a); pickles(0.36 + go, 0, 0.62, Math.PI / 2 - 0.42, { neckX: -1.12 * a, headX: lerp(0, -0.12, a) + 0.045 * s * a, headY: 0.12 * Math.sin(u * 6), pitch: -0.05 * a, wag: u, wagHz: 4.2, wagAmp: 0.5, tail: 0.5, ear: 0.5, smile: 0.25, open: 0, wide: 0.3, eyeY: -0.5, paws: [[0.02, 0], [-0.06, 0], [0.02, 0], [-0.03, 0]] });
      person(own, 1.35, 0, 0.0, Math.PI / 2 - 0.2, { ...POSES.stand, torsoX: -0.05, shX: [0.2, 0.85], elX: [0.4, 0.4] }, { smile: 0.4, brow: 0.6, eyeY: -0.6 }); setLead(D.collar.localToWorld(V(0, 0.01, 0.11)), hand(own, 1), 0.06);
      const k = smooth(SN.sniff, SN.woof, t); cam(vlerp(V(-0.72, 0.62, -1.5), V(-0.62, 0.5, -1.05), k), vlerp(V(0.16, 0.33, 0.7), V(0.02, 0.2, 0.76), k), 45);
    } else { const u = t - SN.woof, b = Math.max(0, Math.sin(clamp((u % 0.34) / 0.2) * Math.PI)); pickles(0.3, 0.05 * b, 0.66, 0.72, { headX: 0.12 + 0.2 * b, headZ: 0.05, open: b, tongue: 0, smile: 0.8, ear: 0.9, brow: 0.8, wide: 0.8, wag: u, wagHz: 5, wagAmp: 0.6, tail: 0.6, neckX: 0.06 * b, pitch: 0.06 * b }); person(own, 1.35, 0, 0.0, Math.PI / 2 - 0.2, { ...POSES.stand, shX: [0.2, 0.85], elX: [0.4, 0.4] }, {}); setLead(D.collar.localToWorld(V(0, 0.01, 0.11)), hand(own, 1), 0.1);
      cam(V(-0.42, 0.66, -1.6), V(0.03, 0.62, 0.62), 42); shake(t, SN.woof + 0.06, 0.02); }
    street.S.userData.focus(0.1, 0.4, 0.5, 1.5, [-0.7, 0.55, -0.55]); return street.S;
  },
  over(t) {
    if (t < SN.sniff) { stamp('7 DAYS LATER', W / 2, 255, t, SN.days, { size: 118, color: '#d3132a', rot: -0.04, alpha: 1 - smooth(SN.name - 0.12, SN.name - 0.02, t) }); const q = pop(t, SN.name, 0.18); if (q > 0) { const p = project(dogAt(0, 0.26, 0)); label(fx, 'PICKLES', W / 2, 235, { size: 178, color: '#ffd60a', scale: q, rot: -0.03 }); arrow(fx, W / 2 + 60, 345, lerp(W / 2, p.x, 0.75), Math.min(p.y - 26, 560), { color: '#ffd60a', width: 20, alpha: clamp(q) }); } }
    else if (t < SN.woof) { const n = project(dogAt(0, 0.07, -0.2)), u = t - SN.sniff; for (let i = 0; i < 3; i++) { const q = (u * 2.6 + i / 3) % 1; fx.save(); fx.globalAlpha = 0.85 * Math.sin(Math.PI * q); fx.strokeStyle = '#fff'; fx.lineWidth = 9; fx.lineCap = 'round'; fx.beginPath(); const x0 = n.x - 190 + 150 * q, y0 = n.y + 30 - 50 * i + 25 * Math.sin(q * 6); fx.moveTo(x0 - 60, y0); fx.quadraticCurveTo(x0 - 30, y0 - 26, x0, y0); fx.quadraticCurveTo(x0 + 26, y0 + 22, x0 + 50, y0); fx.stroke(); fx.restore(); }
      label(fx, 'SNIFF', 300, 420, { size: 128, scale: pop(t, SN.sniff + 0.3, 0.14), rot: -0.12 }); label(fx, 'SNIFF!', 730, 290, { size: 150, scale: pop(t, SN.sniff + 0.62, 0.14), rot: 0.08, color: '#ffd60a' }); }
    else { const m = project(dogAt(0, 0.02, -0.18)); bubble('WOOF!', 640, 290, pop(t, SN.woof + 0.03, 0.13), { size: 150, tx: m.x + 90, ty: m.y - 120, rot: -0.04 + 0.02 * Math.sin(t * 40) }); }
    flash(t, SN.sniff, 0.25, 0.12); flash(t, SN.woof, 0.25, 0.12);
  },
};

// ================================================================= 5. WHAT IS IN THE PARCEL?
const FI = { rip: wordT('find', 'ripped') - 0.02, open: wordT('find', 'open') + 0.05, show: wordT('find', 'it', 1) - 0.12, cup: wordT('find', 'worldcup') - 0.03 };
const kneel = { ...POSES.stand, hipX: [0.95, 0.95], knee: [-2.35, -2.35], hipZ: [-0.12, 0.12] };
const find = {
  blur: () => 1,
  scene(t) {
    reset(street.S); const h = C.owner;
    if (t < FI.show) {
      const k = clamp((t - FI.rip) / (FI.open - FI.rip + 0.05)), sh = k > 0 && k < 1 ? 0.012 * Math.sin(t * 70) : 0, pp = V(0.0 + sh, 0.98, -0.2), p = { ...POSES.stand, torsoX: -0.12, headX: -0.34, headY: 0.06 }, top = pp.y + 0.44 - 0.3 * k; put(h.holder); h.holder.position.set(0, 0, 0.18); h.root.rotation.set(0, 0, 0); reach(h, p, 0, pp.clone().add(V(-0.09, 0.09, 0.0)), [0.7, 0.1, 1.2]); const pull = Math.sin(Math.PI * k); reach(h, p, 1, V(0.07 + 0.3 * smooth(0.1, 1, k), top - 0.02 + 0.12 * pull, -0.2 - 0.05 * pull), [1.2, 0, 1.1]);
      person(h, 0, 0, 0.18, 0, p, { open: lerp(0.1, 0.9, k), wide: k, brow: 0.5 + 0.5 * k, smile: 0.5, eyeY: -0.8 }); put(G.parcel); G.parcel.position.copy(pp); G.parcel.rotation.set(0, 0.2, sh * 3); G.parcel.updateMatrixWorld(true); G.parcel.userData.rip(k); if (k > 0.02) cup(pp.clone().add(V(0, 0.03, 0)), 0.1, 1.02);
      glow(V(pp.x, top + 0.06, -0.24), 0.35 + 0.5 * k, 0.8 * smooth(0.15, 0.9, k)); const v = t - SH.find.t0, j = Math.abs(Math.sin(v * 2 * Math.PI * 1.35)); pickles(0.5, 0.42 * j, 0.1, 0.5, { sit: 0, pitch: 0.55, y: 0, neckX: 0.05, headX: 0.12, headY: 0.35, ...PANT(v), wag: v, wagHz: 5, ear: 1 - 1.7 * j, flop: 0.5 * (1 - j), wide: 0.8, brow: 0.8, eyeX: -0.4, paws: [[-0.16, 0.24], [-0.16, 0.2], [0.02, 0], [0.02, 0]] });
      scraps.forEach((s, i) => { const u = t - FI.rip - 0.42 * s.userData.d; if (u < 0 || u > 1.3) return; const q = s.userData; put(s); const a = q.a; s.scale.setScalar(0.8); s.position.set(pp.x + Math.sign(Math.cos(a)) * (0.12 + 0.75 * q.v * u), pp.y + 0.36 - 0.25 * q.d + q.up * 0.62 * u - 3.0 * u * u, pp.z - 0.05 - 0.28 * Math.abs(Math.sin(a)) * q.v * u); s.quaternion.setFromAxisAngle(q.ax, u * q.w * 1.6 + i); });
      const z = smooth(SH.find.t0, FI.show, t); cam(vlerp(V(0.18, 1.42, -1.85), V(0.16, 1.42, -1.6), z), V(0.13, 1.3, 0), 46); shake(t, FI.rip, 0.012); street.S.userData.focus(0.1, 1.1, 0, 1.5, [-0.7, 0.55, -0.55]);
    } else {
      const u = t - FI.show, a = pop(t, FI.show, 0.3), cp = V(-0.02, lerp(0.62, 0.86, a) + 0.012 * Math.sin(u * 5), -0.18), p = { ...kneel, torsoX: 0.02, headX: -0.02, headY: -0.42 }; put(h.holder); h.holder.position.set(-0.36, 0, 0.12); h.root.rotation.set(0, -0.18, 0); reach(h, p, 1, cp.clone().add(V(0.0, 0.05, 0.035)), [1.2, 0.1, 0.8]); reach(h, p, 0, cp.clone().add(V(-0.06, 0.02, 0.0)), [1.2, -0.4, 0.9]); person(h, -0.36, 0, 0.12, -0.18, p, { open: 1, wide: 0.8, brow: 1, smile: 0.7, eyeX: -0.5, eyeY: 0.1 }); cup(cp, 0.1 + 0.5 * u, 1.3);
      pickles(0.33, 0.05 + 0.03 * Math.abs(Math.sin(u * 9)), 0.12, 0.22, { sit: 1, headY: 0.3, headX: 0.1, headZ: -0.06, open: u > 0.75 ? 0.75 : 1, tongue: u > 0.75 ? 1 : 0, smile: 1, wide: 1, brow: 1, ear: 1, wag: u, wagHz: 5, eyeX: -0.4, eyeY: 0.1 }); glow(cp.clone().add(V(0, 0.3, 0.12)), 1.7 + 0.1 * Math.sin(t * 9), 0.75 * a);
      cam(vlerp(V(0.05, 0.9, -1.85), V(0.03, 0.9, -1.62), smooth(FI.show, SH.find.t1, t)), V(-0.01, 0.92, 0), 45); shake(t, FI.show, 0.02); street.S.userData.focus(0, 0.9, 0, 1.5, [-0.7, 0.55, -0.55]);
    }
    return street.S;
  },
  over(t) {
    if (t < FI.show) { const k = pop(t, FI.rip, 0.12) * (1 - smooth(FI.open + 0.15, FI.show, t)); label(fx, 'RRRIP!', 330, 370, { size: 170, scale: k, rot: -0.12 + 0.02 * Math.sin(t * 60), color: '#ffd60a' }); }
    else { const c = project(G.cup.localToWorld(V(0, 0.2, 0))); rays(c, t, 0.42 * smooth(FI.show, FI.show + 0.2, t)); cupSparkles(t, 1.7); label(fx, 'NO WAY!', W / 2, 270, { size: 168, scale: pop(t, FI.cup - 0.3, 0.16), rot: -0.04 }); }
    flash(t, FI.show, 0.8, 0.25);
  },
};

// ================================================================= 6. "IT WAS YOU!" A police photo
const SU = { f1: wordT('sus', 'police') + 0.12, side: wordT('sus', 'thought') - 0.05, own: wordT('sus', 'owner') - 0.04, ok: wordT('sus', 'did') + 0.02 };
const sus = {
  scene(t) {
    reset(station.S); const h = C.owner, sd = smooth(SU.side - 0.04, SU.side + 0.06, t) - smooth(SU.own - 0.04, SU.own + 0.06, t), scared = t > SU.own, tr = scared ? 0.006 * Math.sin(t * 70) : 0, yaw = 1.35 * sd, p = { ...POSES.stand, headX: scared ? 0.06 : 0 }, sg = V(-0.21, 1.17, 0.02), q = new THREE.Vector3();
    put(h.holder); h.holder.position.set(-0.21 + tr, 0, 0.34); h.root.rotation.set(0, yaw, 0); q.copy(sg).sub(h.holder.position).applyAxisAngle(V(0, 1, 0), yaw).add(h.holder.position); for (const i of [0, 1]) { const o = V((i ? 1 : -1) * 0.235, -0.05, 0.02).applyAxisAngle(V(0, 1, 0), yaw); reach(h, p, i, q.clone().add(o), [0.8, i ? 0.2 : -0.2, 1.2]); } person(h, -0.21 + tr, 0, 0.34, yaw, p, scared ? { open: 0.85, wide: 1, brow: 1, smile: -0.5, eyeX: -0.1 } : { smile: -0.7, brow: 0.7, sad: 0.5, wide: 0.3 }); put(G.sus); G.sus.position.copy(q); G.sus.rotation.set(0.1, yaw, 0.02);
    put(G.stool); G.stool.position.set(0.36, 0, 0.34); const u = t - SH.sus.t0, look = t > SU.side && t < SU.own; pickles(0.36, 0.6, 0.38, -0.05 + yaw * 0.75, { sit: 1, ...PANT(u), headZ: 0.14 * Math.sin(u * 4), headY: look ? 0.1 : 0.2 * Math.sin(u * 3), wag: u, wide: 0.5, brow: 0.5, ear: 0.4 }); put(G.good); const gp = V(0, 0, -0.32).applyAxisAngle(V(0, 1, 0), yaw * 0.75); G.good.position.set(0.36 + gp.x, 0.87, 0.38 + gp.z); G.good.rotation.set(0.16, yaw * 0.75, -0.03);
    const z = smooth(SU.own - 0.02, SU.own + 0.16, t); cam(vlerp(V(0.05, 1.42, -2.25), V(0.04, 1.44, -2.05), z), vlerp(V(0.05, 1.27, 0.3), V(0.055, 1.3, 0.3), z), 45); station.S.userData.focus(0, 1.1, 0.4, 1.6, [-0.35, 0.5, -0.9]); return station.S;
  },
  over(t) { flash(t, SU.f1, 0.95, 0.26); flash(t, SU.side + 0.08, 0.95, 0.26); if (t >= SU.own) { const m = project(headOf(C.owner, 0.03, 0.05, -0.14)); bubble('ME?!', 330, 330, pop(t, SU.own + 0.03, 0.13), { size: 140, tx: m.x - 150, ty: m.y - 90, rot: -0.05 }); } stamp('NOT GUILTY!', W / 2, 985, t, SU.ok, { size: 128, color: '#1d9a4a', rot: -0.07 }); },
};

// ================================================================= 7. THE HERO: a medal, a movie and a mountain of dog food
const HE = { medal: wordT('hero', 'he') - 0.06, clink: wordT('hero', 'medal') - 0.02, movie: wordT('hero', 'a', 1) - 0.08, snap: wordT('hero', 'movierole') + 0.06, food: wordT('hero', 'and') - 0.06, top: wordT('hero', 'dogfood') - 0.02 };
const hero = {
  blur: (t) => (t >= HE.food && t < HE.top + 0.1 ? 3 : 1),
  scene(t) {
    reset(show.S); const F = show.S.userData.focus;
    if (t < HE.medal) { const u = t - SH.hero.t0; show.ped.visible = cape.visible = true; cape.userData.wave(t); show.setBurst(0x1b57cf, 0x3c8bf4, t * 0.5, 0.47); pickles(0, 0.45 + 0.12 * (1 - pop(t, SH.hero.t0, 0.25)), 0.12, 0.42, { pitch: 0, neckX: 0.05, headX: -0.02, headY: -0.3, smile: 1, brow: 0.35, wide: 0.45, ear: 0.7, open: t > wordT('hero', 'ahero') ? 0.5 : 0, tongue: t > wordT('hero', 'ahero') ? 1 : 0, wag: t, wagAmp: 0.4, tail: 0.4, eyeX: 0.1, paws: [[-0.02, 0], [0.03, 0], [-0.03, 0], [0.03, 0]] }); cam(vlerp(V(-0.12, 0.66, -2.2), V(-0.04, 0.74, -1.9), smooth(SH.hero.t0, HE.medal, t)), V(-0.02, 0.92, 0), 47); confetti(t, [0, 1.3, 0.1], [2.6, 2.6, 1.6], 0.7); F(0, 0.9, 0, 1.6, [-0.55, 0.65, -0.75]); void u; }
    else if (t < HE.movie) { const u = t - HE.clink, d = u < 0 ? 0.55 * (-u / (HE.clink - HE.medal)) ** 0.8 : 0.035 * Math.abs(Math.sin(u * 14)) * Math.exp(-u * 7); ribbon.visible = u > -0.02; D.band.visible = false; show.setBurst(0x6d28c9, 0x9b5cf0, t * 0.5, 0.52); D.tag.visible = false;
      pickles(0, 0.45, 0.1, -0.12, { sit: 1, headX: u < 0 ? 0.04 : lerp(0.04, -0.03, smooth(0.0, 0.2, u)), headY: 0.08, headZ: 0.05 * Math.sin(t * 4), open: u > 0.05 ? 0.375 : 0, smile: 1, tongue: 0, eyeY: u < 0 ? 0.8 : -0.5, wide: 0.7, brow: 0.8, ear: 0.6, wag: t }); { const q = D.collar.localToWorld(V(0, -0.01, -0.13)); put(medal); medal.position.set(q.x, q.y + d - 0.045, q.z - 0.075); medal.rotation.set(0.1, 0, u > 0 ? 0.35 * Math.sin(u * 13) * Math.exp(-u * 4) : 0); } cam(vlerp(V(0.12, 1.12, -1.6), V(0.08, 1.1, -1.42), smooth(HE.medal, HE.movie, t)), V(0, 1.1, 0), 45); F(0, 1, 0, 1.2, [-0.55, 0.65, -0.75]); }
    else if (t < HE.food) { const u = t - HE.movie, o = t < HE.snap ? 0.62 * smooth(0, 0.16, u) + 0.05 : 0, out = easeOut3((t - HE.snap - 0.1) / 0.3); show.film.visible = shades.visible = true; show.setBurst(0xe07b12, 0xffb52e, t * 0.4, 0.5); pickles(0, 0.42, 0.15, 0.1 + 0.22 * out, { sit: 1, headX: 0.1, headY: lerp(0.45, -0.12, out), smile: 1, open: 0, brow: 0.6, ear: 0.6, wag: t, headZ: -0.07 * out }); if (out < 1) { put(G.clapper); G.clapper.position.set(0.02 + 0.2 * out, 1.17 - 1.15 * out, -0.42); G.clapper.scale.setScalar(1.05); G.clapper.rotation.set(0, 0, -0.03 + 0.5 * out + (t > HE.snap ? 0.03 * Math.sin((t - HE.snap) * 60) * Math.exp(-(t - HE.snap) * 14) : 0)); G.clapper.userData.open(o); } put(G.stool); G.stool.position.set(0, -0.18, 0.12); cam(vlerp(V(0, 1.12, -1.62), V(0.02, 1.12, -1.4), smooth(HE.movie, HE.food, t)), V(0, 1.1, 0), 46); shake(t, HE.snap, 0.02); F(0, 1, 0, 1.4, [-0.4, 0.65, -0.85]); }
    else { const u = t - HE.food, span = HE.top - HE.food - 0.12, k8 = 6 * CAN.h - 0.03; show.setBurst(0x128a43, 0x39bd62, t * 0.5, 0.52); put(cans); canL.forEach((c, i) => { const t0 = (c.k + 0.9 * c.d) / 6.9 * span - 0.24, v = (u - t0) / 0.26, y = v < 0 ? 9 : v < 1 ? c.y + 2.0 * (1 - v * v) : c.y + 0.02 * Math.sin(Math.min(1, (v - 1) * 2.2) * Math.PI); cE.set(v < 1 ? (1 - v) * (c.s - 0.5) * 3 : 0, Math.PI / 2 + c.ry, v < 1 ? (1 - v) * (c.d - 0.5) * 3 : 0); cQ.setFromEuler(cE); cM.compose(V(c.x, y + CAN.h / 2, c.z), cQ, ONE); cans.setMatrixAt(i, cM); }); cans.instanceMatrix.needsUpdate = true;
      const v = (t - HE.top + 0.3) / 0.3, y = v < 0 ? 9 : v < 1 ? k8 + 1.1 * (1 - v * v) : k8 + 0.05 * Math.abs(Math.sin((v - 1) * 3.2)) * Math.exp(-(v - 1) * 1.6); pickles(0, y, 0.0, 0.06, { sit: v < 0.9 ? 0.3 : 1, ...PANT(t), wag: t, wagHz: 5, wide: v < 1 ? 1 : 0.6, brow: 0.8, ear: v < 1 ? 1 : 0.4, flop: v < 1 ? -0.4 : 0, headZ: 0.1 * Math.sin(t * 7) }); const z = smooth(HE.top - 0.3, HE.top + 0.1, t); cam(vlerp(V(0.2, 0.95, -2.45), V(0.1, 1.2, -2.4), z), vlerp(V(0, 0.8, 0), V(0, 1.1, 0), z), 47); shake(t, HE.top, 0.02); F(0, 0.8, 0, 1.6, [-0.5, 0.65, -0.8]); }
    return show.S;
  },
  over(t) {
    if (t < HE.medal) { const r = rng(17); for (let i = 0; i < 9; i++) { const a = SH.hero.t0 + 0.1 + r() * (HE.medal - SH.hero.t0 - 0.2), x = r() < 0.5 ? 40 + 190 * r() : 850 + 190 * r(), y = 560 + 600 * r(), k = 1 - Math.abs(t - a) / 0.09; if (k > 0) sparkle(x, y, 190 * k, k, i); } label(fx, 'HERO!', W / 2, 265, { size: 230, color: '#ffd60a', scale: pop(t, wordT('hero', 'ahero') - 0.04, 0.18), rot: -0.05 }); }
    else if (t < HE.movie) { const u = t - HE.clink, m = project(medal.localToWorld(V(0, -0.112, -0.01))); if (u > 0 && u < 0.45) { ring(fx, m.x, m.y, 60 + 420 * easeOut3(u / 0.45), { alpha: 0.8 * (1 - u / 0.45), color: '#ffffff', width: 12 }); } if (u > 0) sparkle(m.x + 40, m.y - 40, 95 * Math.abs(Math.sin(u * 7)), 0.95, t * 2); label(fx, 'A MEDAL', W / 2, 270, { size: 158, color: '#ffd60a', scale: pop(t, HE.clink, 0.16), rot: -0.04 }); }
    else if (t < HE.food) { if (t > HE.snap && t < HE.snap + 0.2) lines(W / 2, 560, 330, 900, 22, 0.8 * (1 - (t - HE.snap) / 0.2), t); label(fx, 'MOVIE STAR', W / 2, 270, { size: 140, color: '#ffd60a', scale: pop(t, HE.snap + 0.2, 0.16), rot: -0.04 }); }
    else { label(fx, '1 YEAR', W / 2, 215, { size: 160, color: '#ffd60a', scale: pop(t, wordT('hero', 'year') - 0.05, 0.16), rot: -0.04 }); label(fx, 'OF FREE FOOD!', W / 2, 345, { size: 88, scale: pop(t, wordT('hero', 'free') - 0.04, 0.16), rot: -0.04 }); }
    for (const c of [HE.medal, HE.movie, HE.food]) flash(t, c, 0.35, 0.12);
  },
};

// ================================================================= 8. 30 JULY 1966: England win the World Cup, and somebody is invited
const end = {
  blur: () => 1,
  scene(t) {
    if (t < EN.party) {
      const S = N.S, u = t - SH.end.t0, Z = MID; reset(S); N.focus(0, Z, 3.2); N.joy.t.value = t; N.joy.k.value = 1; N.sky.position.copy(camera.position); const b = 0.03 * Math.abs(Math.sin(u * 7)), h = C.cap, cp = V(0.06, 2.5 + b + 0.05 * Math.sin(u * 8), Z - 0.06), p = { ...POSES.stand, ground: false, hipX: [1.35, 1.35], hipZ: [-0.16, 0.16], knee: [-1.45, -1.45], torsoX: 0.05, headX: 0.12, headY: 0.06 * Math.sin(u * 4), shX: [2.4, 2.6], shZ: [-0.5, 0.2], elX: [0.4, 0.2] };
      put(h.holder); h.holder.position.set(0, 0.52 + b, Z); h.root.rotation.set(0, 0, 0); reach(h, p, 1, cp.clone().add(V(0.02, 0.05, 0)), [2.7, 0.1, 0.4]); person(h, 0, 0.52 + b, Z, 0, p, HAPPY); cup(cp, 0.2 + 0.4 * u, 1.35);
      for (const [q, x, s, i] of [[C.red1, -0.29, -1, 1], [C.red2, 0.29, 1, 0]]) { const p2 = { ...POSES.stand, headY: 0.05 * s, shX: [2.3, 2.3], shZ: [-0.3, 0.3], elX: [0.9, 0.9], headX: 0.05 }; p2.shX[i] = 0.75; p2.shZ[i] = i ? 0.05 : -0.05; p2.elX[i] = 1.25; person(q, x, b, Z + 0.1, 0.05 * s, p2, { ...HAPPY, eyeY: 0.3 }); }
      person(C.red3, -0.95, 0.1 * Math.abs(Math.sin(u * 8)), Z + 0.5, -0.2, cheerPose(u, 1), HAPPY); person(C.cop2, 0, 0, Z + 40, 0, POSES.stand, {}); C.cop2.holder.visible = false; confetti(t, [0, 2, Z - 0.2], [3.4, 3.6, 2.4], 1);
      cam(vlerp(V(0.35, 1.1, Z - 3.6), V(0.1, 1.35, Z - 3.0), smooth(SH.end.t0, EN.party, t)), vlerp(V(0, 2.0, Z), V(0, 2.1, Z), smooth(SH.end.t0, EN.party, t)), 50); N.sky.position.copy(camera.position); return S;
    }
    const on = clamp((t - EN.reveal) / 0.3), z = smooth(EN.party, T_END - 0.02, t); partyScene(t - T_END, on); cam(vlerp(V(0.05, 1.36, -2.15), HOOKCAM[0], z), vlerp(V(0.02, 1.12, 0), HOOKCAM[1], z), HOOKCAM[2]); return party.S;
  },
  over(t) {
    if (t < EN.party) { stamp('ENGLAND WIN!', W / 2, 235, t, wordT('end', 'england') - 0.02, { size: 118, color: '#d3132a', rot: -0.05 }); pill(fx, '30 JULY 1966', 235, 470, { size: 42, scale: pop(t, wordT('end', 'won'), 0.16) }); cupSparkles(t, 1); }
    else { cupSparkles(t - T_END); const k = pop(t, wordT('end', 'who') - 0.04, 0.16) * (1 - smooth(EN.reveal, EN.reveal + 0.1, t)); label(fx, 'WHO?', W / 2, 330, { size: 190, color: '#ffd60a', scale: k, rot: -0.05 }); const q = smooth(T_END - 0.22, T_END - 0.04, t); if (q > 0) pill(fx, 'TRUE STORY', W / 2, 228, { size: 46, scale: q, bg: 'rgba(211,19,42,0.95)' }); }
    flash(t, EN.party, 0.35, 0.12);
  },
};

// ---------------------------------------------------------------- frame
const SHOTS = { hook, theft, cops, sniff, find, sus, hero, end };
const FLASH = SHOT_LIST.slice(1).filter((s) => s.id !== 'find').map((s) => [s.t0, 0.3]);
const INNER = [HK.cup, TH.peek, TH.gone, CP.mag, CP.hats, SN.sniff, SN.woof, FI.show, HE.medal, HE.movie, HE.food, EN.party]; // cuts inside a shot
const SHUTTER = 0.45 / 30; // how long each frame is exposed, for motion blur
window.BLUR = Number(new URLSearchParams(location.search).get('blur') ?? 1); // ?blur=0 for quick previews
const capY = (t) => (t >= HE.medal && t < HE.movie ? 1420 : t >= SH.end.t0 && t < EN.party ? 1340 : 1235); // captions move down where they would hide a medal or a face
window.renderFrame = (t) => {
  const frame = Math.round(t * 30), sh = SHOT_LIST.find((s) => t >= s.t0 && t < s.t1) ?? SHOT_LIST.at(-1), X = SHOTS[sh.id], n = window.BLUR ? X.blur?.(t) ?? 1 : 1;
  bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H); glc.style.visibility = n > 1 ? 'hidden' : 'visible';
  const t0 = Math.max(sh.t0, ...INNER.filter((c) => c <= t)); // the blur never reaches back over a cut
  D.tag.visible = true;
  for (let i = 0; i < n; i++) { const u = n > 1 ? clamp(t + ((i + 1) / n - 1) * SHUTTER, t0 + (i + 1) * 1e-4, sh.t1 - 1e-4) : t, S = X.scene(u); renderer.render(S, camera); if (n > 1) { bg.globalAlpha = 1 / (i + 1); bg.drawImage(glc, 0, 0); bg.globalAlpha = 1; } }
  vignette(0.26); X.over?.(t, frame); grain(frame, 0.03);
  for (const [a, k] of FLASH) flash(t, a, k, 0.12);
  drawCaptions(t, capY(t)); return sh.id;
};
window.renderCover = () => {
  window.BLUR = 0; bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H); glc.style.visibility = 'visible'; partyScene(0.1); party.S.traverse((o) => { if (o.userData.banner) o.userData.banner.visible = false; }); cam(V(0.03, 1.2, -1.62), V(0.02, 1.13, 0), 44); renderer.render(party.S, camera); vignette(0.3); cupSparkles(0.3, 1.6);
  label(fx, 'THIS DOG SAVED', W / 2, 300, { size: 112 }); label(fx, 'THE WORLD CUP', W / 2, 1450, { size: 122, color: '#ffd60a' }); pill(fx, 'TRUE STORY, 1966', W / 2, 1600, { size: 60 }); grain(1, 0.03);
};
window.EVENTS = { cuts: SHOT_LIST.map((x) => x.t0), ids: ORDER, hk: HK, th: TH, cp: CP, sn: SN, fi: FI, su: SU, he: HE, en: EN, ahero: wordT('hero', 'ahero'), england: wordT('end', 'england'), who: wordT('end', 'who'), end: T_END };
window.TIMELINE = TL; window.READY = true;
