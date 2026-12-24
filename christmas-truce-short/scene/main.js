// "On Christmas Day, enemy soldiers stopped a war, and played soccer!" The Christmas truce of 1914: a 3D explainer short, rendered
// frame by frame. People come from ../../soccer-short/scene/athlete.js (dressed in cast.js), the frosty field from field.js.
// Everybody is a cartoon stand-in; the scenes are illustrations of what soldiers wrote and remembered, not footage. No weapons are shown.
import * as THREE from 'three';
import { RoomEnvironment } from '/soccer-short/node_modules/three/examples/jsm/environments/RoomEnvironment.js';
import { applyPose, mixPose, POSES, runPose, kickPose, faceAngle, rng } from '/soccer-short/scene/world.js';
import { makeHat, setFace, HAT_BASE, WIND, makeAthlete } from '/soccer-short/scene/athlete.js';
import { makeField, makeLeatherBall, frostPatch, makeCrowd, POSE_ID, TZ, STEP_Y, FLOOR_Y, BAG_Y, BAG_Z } from './field.js';
import { CAST } from './cast.js';
import { makeOffice, makeLantern, makeScissors } from './props.js';

const BALL_R = 0.115;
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
const KICK_DUR = 0.42, KICK_PH0 = -0.55 * KICK_DUR;
function kickerRig(h, v0, p0, approach = 0.3) {
  const v = v0.clone(); v.y = 0; v.normalize();
  const theta = faceAngle(v.x, v.z) + approach;
  const fwd = V(-Math.sin(theta), 0, -Math.cos(theta)), right = V(Math.cos(theta), 0, -Math.sin(theta));
  h.holder.position.set(0, 0, 0); h.holder.rotation.set(0, 0, 0); h.root.rotation.set(0, theta, 0);
  applyPose(h, kickPose(0.55));
  h.holder.updateMatrixWorld(true);
  const foot = new THREE.Vector3(); h.footR.getWorldPosition(foot);
  const want = V(...p0).addScaledVector(right, 0.17).addScaledVector(fwd, -0.03);
  const plant = want.sub(foot); plant.y = 0;
  plant.addScaledVector(fwd, -0.55 * 0.3);
  // the ball travels along the run line (no approach angle) when dribbled
  const bdir = V(v.x, 0, v.z);
  return { h, theta, fwd, right, plant, p0: V(...p0), bdir };
}
// a = action time relative to ball contact (s). Before -runFor the player waits at the top of his run.
function poseKicker(rig, a, runFor = 1.2, speed = 5.2) {
  const h = rig.h;
  h.holder.visible = true;
  h.holder.rotation.set(0, 0, 0);
  const ph = (a - KICK_PH0) / KICK_DUR;
  h.root.rotation.set(0, rig.theta, 0);
  let pose, pos;
  if (ph < 0) {
    const runT = -ph * KICK_DUR;
    const rt = Math.min(runT, runFor);
    pos = rig.plant.clone().addScaledVector(rig.fwd, -rt * speed);
    const rp = runPose(-rt * 2 * Math.PI * 1.7 + Math.PI * 0.4);
    pose = mixPose(rp, POSES.kick0, smooth(0.16, 0, runT));
    if (runT > runFor - 0.25) pose = mixPose(pose, { ...POSES.stand, torsoX: -0.12, shX: [0.1, 0.1] }, smooth(runFor - 0.25, runFor, runT));
  } else if (ph <= 1) {
    pos = rig.plant.clone().addScaledVector(rig.fwd, 0.3 * ph);
    pose = kickPose(ph);
  } else {
    const after = (ph - 1) * KICK_DUR;
    pos = rig.plant.clone().addScaledVector(rig.fwd, 0.3 + Math.min(after, 1.2) * 0.5);
    pose = mixPose(POSES.kick2, POSES.stand, smooth(0, 0.9, after));
  }
  h.holder.position.copy(pos);
  applyPose(h, pose);
  return pose;
}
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
// ---------------------------------------------------------------- world
const F = makeField(renderer), S = F.S;
S.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const ball = makeLeatherBall(renderer, BALL_R); S.add(ball);
const C = CAST(renderer), PEOPLE = Object.values(C); for (const h of PEOPLE) S.add(h.holder);
const crowd = makeCrowd(renderer); S.add(crowd.group);
const patch = { hook: frostPatch(0.1, -0.4, 2.6, 4.2, 60000, 1, F.height), posts: frostPatch(0, 6.4, 2.9, 3.4, 60000, 2, F.height) }; for (const p of Object.values(patch)) S.add(p);
const hatA = makeHat('service', 0x85754c), hatB = makeHat('field', 0x7c8783), flyA = makeHat('service', 0x85754c), flyB = makeHat('spike'); S.add(hatA, hatB, flyA, flyB);
const office = makeOffice(renderer); S.add(office.group);
const lantern = makeLantern(F.glowT); S.add(lantern);
const scissors = makeScissors(); C.barber.elR.add(scissors); scissors.position.set(0, -0.36, -0.02);
const camera = new THREE.PerspectiveCamera(60, W / H, 0.05, 900);
// hats people can put on: kind -> mesh on their head
const wear = (h, kind) => { h.hats ??= { own: h.mesh.hat }; if (h.hats.own) h.hats.own.visible = kind === 'own'; for (const k of ['service', 'field', 'spike']) { if (kind === k && !h.hats[k]) { h.hats[k] = makeHat(k, k === 'service' ? 0x85754c : 0x7c8783); h.head.add(h.hats[k]); } if (h.hats[k]) h.hats[k].visible = kind === k; } };
{ const neat = makeAthlete(renderer, { kit: { base: '#fff' }, hairStyle: 'swept', hair: 0x9a5a28 }).mesh.hair; C.fritz.head.add(neat); C.fritz.neat = neat; }

function reset() {
  for (const h of PEOPLE) { h.holder.visible = false; h.holder.position.set(0, 0, 0); h.holder.rotation.set(0, 0, 0); h.M.face.color.set(0xffffff); }
  for (const h of PEOPLE) wear(h, 'own'); wear(C.hans, 'spike');
  for (const p of Object.values(patch)) p.visible = false;
  for (const p of F.puffs) p.visible = false;
  for (const o of [ball, hatA, hatB, flyA, flyB, lantern, office.group, scissors]) o.visible = false;
  F.candle.forEach((l, i) => l.position.set([-2.2, 0, 2.2][i], 1.0, -BAG_Z + 0.8)); F.xt[1].position.x = -1.45; F.xt[2].position.x = 1.5;
  ball.scale.setScalar(1); F.wire.visible = false; F.trench.visible = F.bags.visible = true; crowd.set([]); C.fritz.mesh.hair.visible = true; C.fritz.mesh.hair.scale.setScalar(1); C.fritz.neat.visible = false; WIND.k.value = 0.25;
}
const lit = (t, name, o = {}, trees = 1, candles = 0) => { F.setTime(name, { ...o, candles }); F.setTrees(t, trees, name === 'night' ? 1 : 0.55); F.sky.position.copy(camera.position); WIND.t.value = t; };
function puff(i, p, size, op, color = 0xffffff) { const s = F.puffs[i]; s.visible = op > 0.004; s.position.copy(p); s.scale.setScalar(size); s.material.opacity = op; s.material.color.set(color); }
const mouth = (h) => { h.holder.updateMatrixWorld(true); return h.head.localToWorld(V(0, 0.07, -0.14)); };
const facingDir = (h) => { const q = new THREE.Quaternion(); h.head.getWorldQuaternion(q); return V(0, 0, -1).applyQuaternion(q); };
function breath(i0, h, t, phase = 0, period = 1.15, k = 1) { // little clouds of warm breath in the cold
  const m = mouth(h), d = facingDir(h); for (let i = 0; i < 4; i++) { const u = ((t + phase) / period + i * 0.06) % 1; if (u > 0.75) continue; const w = u / 0.75; puff(i0 + i, m.clone().addScaledVector(d, 0.05 + 0.34 * easeOut3(w)).add(V(0.03 * i - 0.045, 0.1 * w * w, 0)), 0.1 + 0.3 * w, 0.34 * k * Math.sin(Math.PI * Math.min(1, w * 1.05)) ** 0.8); }
}
// bend an arm so that the hand reaches a point (i: 0 = left, 1 = right). Changes the pose; call before applyPose.
const RM = new THREE.Matrix4(), RE = new THREE.Euler(), RV = new THREE.Vector3();
function reach(h, p, i, target, guess = [1, 0, 0.8]) {
  applyPose(h, p); h.holder.updateMatrixWorld(true); const s = i ? 1 : -1, loc = h.torso.worldToLocal(target.clone()).sub(V(s * 0.19, 0.48, 0)), R = new THREE.Matrix4();
  const err = ([a, z, e]) => { R.makeRotationFromEuler(RE.set(a, 0, z, 'XYZ')); RM.makeRotationX(e); RV.set(0, -0.285, 0).applyMatrix4(RM); RV.y -= 0.29; RV.applyMatrix4(R); return RV.distanceToSquared(loc) + 0.0004 * (z * z) + (e < 0.03 ? 1 : 0) + (e > 2.5 ? 1 : 0); };
  let q = guess.slice(), best = err(q), st = 0.4; while (st > 0.004) { let ok = false; for (let k = 0; k < 3; k++) for (const d of [st, -st]) { const n = q.slice(); n[k] += d; const v = err(n); if (v < best) { best = v; q = n; ok = true; } } if (!ok) st *= 0.55; }
  const set = (k, v) => { p[k] = (p[k] ?? [0, 0]).slice(); p[k][i] = v; }; set('shX', q[0]); set('shZ', q[1]); set('elX', q[2]); return p;
}
const spin = (a, ax = V(1, 0.2, 0)) => ball.userData.mesh.quaternion.setFromAxisAngle(ax.clone().normalize(), a);
const showBall = (p, a = 0, s = 1) => { ball.visible = true; ball.position.copy(p); ball.scale.setScalar(s); spin(a); };
const putHat = (m, x, z, ry = 0, tilt = 0) => { m.visible = true; m.position.set(x, F.height(x, z) - HAT_BASE + 0.075, z); m.rotation.set(tilt, ry, 0); };
const CHEER = { ...POSES.stand, shX: [2.75, 2.75], shZ: [-0.35, 0.35], elX: [0.25, 0.3], headX: 0.1 };
const jumpPose = (ph, k = 1) => { const j = Math.abs(Math.sin(ph)); return { y: 0.36 * j * k, p: { ...CHEER, hipX: [0.4 * (1 - j), 0.4 * (1 - j)], knee: [-0.75 * (1 - j) - 0.35 * j, -0.75 * (1 - j) - 0.55 * j], shX: [2.7 + 0.25 * Math.sin(ph * 2), 2.8 - 0.2 * Math.sin(ph * 2)], torsoX: -0.05 } }; };
const runner = (h, x, z, yaw, ph, o = {}) => { h.holder.visible = true; h.holder.position.set(x, F.height(x, z), z); h.root.rotation.set(0, yaw, 0); const p = { ...runPose(ph), torsoX: -0.12, headX: 0.1, ...o }; applyPose(h, p); return p; };
const tiny = (list) => crowd.set(list);

// ---------------------------------------------------------------- extra 2D bits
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
function note(x, y, s, a, two, col = '#ffd98a') { // a music note
  fx.save(); fx.translate(x, y); fx.scale(s, s); fx.rotate(0.12 * Math.sin(y * 0.02)); fx.globalAlpha = a; fx.lineJoin = fx.lineCap = 'round';
  const d = () => { fx.beginPath(); fx.ellipse(-14, 34, 17, 12.5, -0.35, 0, 7); fx.moveTo(1.5, 32); fx.lineTo(1.5, -36); if (two) { fx.lineTo(48, -46); fx.lineTo(48, 22); fx.moveTo(50, 24); fx.ellipse(33, 24, 17, 12.5, -0.35, 0, 7); } else { fx.quadraticCurveTo(22, -26, 24, -2); } };
  fx.strokeStyle = 'rgba(10,14,34,0.9)'; fx.lineWidth = 17; d(); fx.stroke(); fx.strokeStyle = col; fx.fillStyle = col; fx.lineWidth = 7; d(); fx.stroke(); fx.beginPath(); fx.ellipse(-14, 34, 17, 12.5, -0.35, 0, 7); if (two) fx.ellipse(33, 24, 17, 12.5, -0.35, 0, 7); fx.fill(); fx.restore();
}
function notes(t, t0, x, y, o = {}) { for (let i = 0; i < 9; i++) { const s0 = t0 + i * 0.27, u = (t - s0) / 1.7; if (u <= 0 || u >= 1) continue; const side = (i * 0.618) % 1 - 0.5; note(x + side * (o.w ?? 860) + 46 * Math.sin(u * 5 + i), y - 300 * u, (0.85 + 0.55 * ((i * 0.37) % 1)) * pop(t, s0, 0.2), 1 - smooth(0.6, 1, u), i % 2 === 0, o.color); } }
const title = (k = 1) => { if (k <= 0.01) return; label(fx, 'CHRISTMAS', W / 2, 262, { size: 118, alpha: k }); label(fx, '1914', W / 2, 408, { size: 178, color: '#ffd60a', alpha: k }); };

// ================================================================= 1. HOOK: the game. Frame 0 is also the old photograph at the end.
const HK = { save: wordT('hook', 'stopped') - 0.72, party: wordT('hook', 'played') - 0.1 };
const KP = V(0, BALL_R, -2.1), KV = V(1.7, 3.1, 13.5), HRIG = kickerRig(C.tommy, KV, KP.toArray(), 0.1);
const hkMap = monotone([0, 0.2, 0.55, 1.0, 1.5], [-0.115, 0, 0.15, 0.35, 1.0]); // the leg swings, BANG, the ball flies past in slow motion
const HR = rng(19), EXTRAS = Array.from({ length: 30 }, (_, i) => ({ x: (HR() - 0.5) * 13, z: -7.2 - 7.5 * HR(), v: 2.4 + 1.6 * HR(), ph: HR() * 7, team: i % 2, s: 0.95 + 0.1 * HR(), tint: 0.85 + 0.25 * HR(), jump: HR() < 0.25 }));
function hookGame(t) { // t = seconds after the first frame
  const s = hkMap(t), k = smooth(0.24, 0.5, s), run = Math.max(0, s - 0.24);
  poseKicker(HRIG, s, 1.2, 5.2); if (k > 0) { const q = mixPose(kickPose(clamp(0.55 + s / 0.42)), { ...runPose(run * 11 + 1.2), torsoX: -0.1, shX: [2.2, 0.4], elX: [0.5, 1.2] }, k); C.tommy.holder.position.addScaledVector(HRIG.fwd, run * 2.6); applyPose(C.tommy, q); }
  setFace(C.tommy, { open: 0.7, smile: 1, brow: 0.5, wide: 0.1 }); runner(C.hans, -1.02 - 0.05 * s, -3.1 + 3.2 * s, Math.PI + 0.12, s * 11 + 2.2, { shX: [1.1, -0.5], elX: [0.9, 1.3], headY: -0.35 }); setFace(C.hans, { open: 0.6, smile: 1, brow: 0.6, eyeX: -0.3 });
  runner(C.alf, 1.35, -4.5 + 3.0 * s, Math.PI - 0.1, s * 10.5 + 4.4); setFace(C.alf, { open: 0.6, smile: 1 }); runner(C.karl, -2.05, -5.4 + 3.4 * s, Math.PI + 0.2, s * 11 + 0.4, { shX: [2.6, 0.3], elX: [0.3, 1.2] }); setFace(C.karl, { open: 0.7, smile: 1, brow: 0.6 }); runner(C.dev, 0.45, -6.1 + 3.1 * s, Math.PI, s * 10 + 5.5); setFace(C.dev, { open: 0.5, smile: 1 });
  tiny(EXTRAS.map((e) => ({ x: e.x, z: e.z + (e.jump ? 0.4 : e.v) * s, y: e.jump ? 0.25 * Math.abs(Math.sin(s * 7 + e.ph)) : 0, yaw: Math.PI + e.x * 0.03, pose: e.jump ? POSE_ID.cheer : POSE_ID.run(s * 11 + e.ph), team: e.team, s: e.s, tint: e.tint })));
  const f = Math.max(0, s), bp = KP.clone().addScaledVector(KV, f).add(V(0, -4.9 * f * f, 0)); showBall(bp, 0.35 - f * 16, 1); patch.hook.visible = true; return s;
}
const HOOK_CAM = [V(0.62, 0.62, 2.0), V(-0.1, 1.22, -2.4), 54];
const HD = { x: 0.8, map: monotone([HK.save, HK.save + 0.5, HK.party - 0.35, HK.party], [0, 0.3, 0.66, 0.95]) };
const hook = {
  blur: (t) => (t < HK.save ? 5 : t < HK.party ? 4 : 1), // no blur on the hug: bouncing faces have to stay crisp
  scene(t) {
    reset();
    if (t < HK.save) {
      hookGame(t); const k = smooth(0.1, HK.save, t), [P, L, Fo] = HOOK_CAM; cam(vlerp(P, V(0.75, 0.72, 3.1), k), vlerp(L, V(-0.1, 1.25, -1.5), k), Fo); shake(t, 0, 0.01);
      for (const [i, h] of [C.hans, C.alf].entries()) breath(i * 4, h, t, 0.3 * i + 0.55, 0.8); lit(t, 'morning', { x: 0, z: -4, r: 7, dir: [-0.55, 0.55, 0.62] });
    } else if (t < HK.party) { // the goalie dives between two hats
      const s = HD.map(t), T1 = 0.6, bp = V(lerp(0.4, HD.x, s / T1), 0, lerp(0.2, 6.6, s / T1)); bp.y = 0.95 + 1.35 * s - 4.9 * s * s * 0.72; if (s > T1) { bp.x = HD.x + 0.4 * (s - T1); } showBall(bp, s * 15); putHat(hatA, 1.02, 6.6, 2.7); putHat(hatB, -1.02, 6.6, 3.4);
      const g = C.otto, d = smooth(0.14, 0.5, s), air = clamp((s - 0.2) / 0.66), y = 0.75 * 4 * air * (1 - air) * 0.55; g.holder.visible = true; g.root.rotation.y = 0; let p = mixPose({ ...POSES.keeper, headX: 0.3 }, { hipX: [0.1, 0.55], knee: [-0.35, -0.9], hipZ: [-0.35, 0.1], torsoX: -0.05, headX: 0.05, headY: 0.0, shX: [2.75, 2.6], shZ: [0.05, 0.35], elX: [0.15, 0.1] }, d); applyPose(g, p); g.holder.rotation.z = -1.32 * smooth(0.24, 0.8, s); g.holder.position.set(-0.66 + 0.1 * smooth(0.12, 0.7, s), F.height(0, 6.2) + y + 0.16 * smooth(0.5, 0.75, s), 6.15);
      setFace(g, { open: 0.9, wide: 0.5, brow: 0.9, smile: lerp(0.1, -0.2, d), eyeX: 0.5 }); patch.posts.visible = true; patch.hook.visible = false;
      tiny(Array.from({ length: 34 }, (_, i) => { const x = (i % 17 - 8) * 0.95 + 0.4 * Math.sin(i * 7), z = 10.2 + 1.2 * Math.floor(i / 17) + 0.5 * Math.sin(i * 3); return { x, z, y: 0.28 * Math.abs(Math.sin(t * 8 + i)) * smooth(0.5, 0.7, s), yaw: 0.1 * Math.sin(i), pose: s > 0.52 || i % 4 === 0 ? POSE_ID.cheer + (i % 2) : POSE_ID.stand, team: i % 3 ? 0 : 1, tint: 0.85 + 0.2 * ((i * 0.618) % 1) }; }));
      const k = smooth(HK.save, HK.party, t); cam(vlerp(V(0.3, 0.8, 1.1), V(0.15, 0.7, 1.75), k), V(0.02, 0.6, 6.4), 47); shake(t, HK.save + 0.75, 0.012); lit(t, 'morning', { x: 0, z: 6.5, r: 6, dir: [-0.5, 0.55, -0.62] });
    } else {
      const Z = -3.6, spots = [[C.tommy, 0.3, 0, 0.05, 0], [C.hans, -0.34, 0.02, -0.05, 0.08], [C.alf, 1.1, 0.75, 0.2, 2.1], [C.karl, -1.12, 0.7, -0.2, 3.3], [C.dev, 0.78, 1.6, 0, 4.4], [C.otto, -0.02, 1.3, 0, 1.2]];
      spots.forEach(([h, x, d, ry, ph], i) => { const { y, p } = jumpPose(t * 9.2 + ph); h.holder.visible = true; h.holder.position.set(x, y, Z - d); h.root.rotation.y = Math.PI + ry; if (i === 0) { p.headY = -0.22; reach(h, p, 1, V(-0.44, 1.4 + y, Z - 0.2), [-0.4, 1.3, 0.2]); } if (i === 1) { p.headY = 0.22; reach(h, p, 0, V(0.42, 1.36 + y, Z - 0.24), [-0.4, -1.3, 0.2]); } applyPose(h, p); setFace(h, { open: 0.8, smile: 1, brow: 0.7 }); }); // tommy and hans hug
      tiny(EXTRAS.map((e, i) => ({ x: e.x * 0.9, z: e.z * 0.75 - 1.6, y: 0.3 * Math.abs(Math.sin(t * 8 + e.ph)), yaw: Math.PI + 0.08 * e.x, pose: POSE_ID.cheer + (i % 2), team: e.team, s: e.s, tint: e.tint })));
      const u = t - HK.party; [[hatA, 0.95, 0.2, 5.6], [hatB, -0.95, 0.9, 5.2]].forEach(([m, x, ph, v]) => { m.visible = true; const w = u + 0.12; m.position.set(x + 0.25 * w, 1.75 + v * w - 4.9 * w * w - HAT_BASE, Z - 0.5); m.rotation.set(5 * w + ph, 4 * w, 2 * w); });
      const k = smooth(HK.party, SH.hook.t1, t); cam(vlerp(V(0.3, 0.72, -0.35), V(0.05, 0.8, -0.95), k), V(0, 1.42, Z), 54); lit(t, 'morning', { x: 0, z: Z - 1, r: 6, dir: [-0.5, 0.55, 0.65] });
    }
  },
  over(t) {
    glitter(t, 0.8); title(1 - smooth(HK.save - 0.12, HK.save, t));
    if (t > HK.save && t < HK.party) { const q = pop(t, HK.party - 0.38, 0.15); if (q > 0) label(fx, 'GOAL!', W / 2, 330, { size: 240, color: '#ffd60a', scale: q, rot: -0.06 }); }
    if (t >= HK.party) pill(fx, 'TRUE STORY', W / 2, 330, { size: 84, scale: pop(t, HK.party + 0.12, 0.18), color: '#ffd60a', border: '#ffd60a' });
  },
};

// ================================================================= 2. WAR: two armies in freezing trenches
const WR = { two: wordT('war', 'two') - 0.04, cold: wordT('war', 'stuck') - 0.06, sneeze: wordT('war', 'so') - 0.04, achoo: wordT('war', 'close') + 0.12, reply: wordT('war', 'could') + 0.02 };
const LINE = (() => { const r = rng(6), L = []; for (const s of [-1, 1]) for (let i = 0; i < 74; i++) L.push({ x: -38 + i * 1.25 + r() * 0.6, z: s * 17.36, y: STEP_Y, yaw: s > 0 ? 0 : Math.PI, pose: POSE_ID.stand, team: s > 0 ? 0 : 1, tint: 0.85 + 0.2 * r(), ph: r() * 7 }); return L; })();
const standing = (t, skip = () => false) => LINE.filter((a) => !skip(a)).map((a) => ({ ...a, y: a.y + 0.03 * Math.sin(t * 2 + a.ph) }));
const shiver = (t, i) => ({ x: 0.012 * Math.sin(t * 71 + i * 2), z: 0.01 * Math.sin(t * 83 + i) });
const HUGSELF = { ...POSES.stand, shX: [0.78, 0.82], shZ: [0.5, -0.5], elX: [1.75, 1.85], torsoX: -0.14, headX: -0.08, hipX: [0.12, 0.1], knee: [-0.25, -0.22] };
const war = {
  scene(t) {
    reset(); F.wire.visible = true;
    if (t < WR.cold) {
      tiny(standing(t)); const k = smooth(SH.war.t0, WR.cold, t); for (let i = 0; i < 4; i++) { const x = [-1.85, -0.6, 0.65, 1.9][i], u = (t * 0.8 + i * 0.37) % 1; puff(i, V(x, 0.6 + 0.3 * u, 16.9 - 0.5 * u), 0.2 + 0.5 * u, 0.4 * Math.sin(Math.PI * u)); } cam(vlerp(V(-1.1, 2.6, 22.6), V(0.35, 5.6, 25.4), k), vlerp(V(0, 0.9, 0), V(0, -1.6, 0), k), 50); lit(t, 'dusk', { x: 0, z: 2, r: 24, dir: [-0.55, 0.6, 0.35], fog: 0.6 }, 0);
    } else if (t < WR.sneeze) { // inside the British trench, brrr
      F.wire.visible = false; const who = [[C.tommy, 0.05, 18.36, 0.08], [C.alf, 0.75, 17.86, -0.1], [C.dev, 1.75, 18.35, 0]];
      who.forEach(([h, x, z, dy], i) => { const q = shiver(t, i); h.holder.visible = true; h.holder.position.set(x + q.x, FLOOR_Y + 0.06, z + q.z); h.root.rotation.y = Math.PI / 2 + dy; applyPose(h, { ...HUGSELF, headY: 0.05 * Math.sin(t * 60 + i) + (i === 1 ? 0.12 : -0.05), hipX: i === 1 ? [0.12 + 0.35 * Math.max(0, Math.sin(t * 14)), 0.1 + 0.35 * Math.max(0, -Math.sin(t * 14))] : [0.12, 0.1], knee: i === 1 ? [-0.25 - 0.6 * Math.max(0, Math.sin(t * 14)), -0.22 - 0.6 * Math.max(0, -Math.sin(t * 14))] : [-0.25, -0.22] }); setFace(h, { open: Math.sin(t * 68 + i) > 0 ? 0.3 : 0.1, smile: -0.5, sad: 0.8, brow: 0.6, wide: i ? 0 : 0.2 }); h.M.face.color.set(0xdfe6ff); breath(i * 4, h, t, 0.35 * i, 0.75, 1.3); });
      const k = smooth(WR.cold, WR.sneeze, t); cam(vlerp(V(-2.15, -0.22, 18.22), V(-1.75, -0.26, 18.2), k), V(0.4, -0.42, 18.12), 50); lit(t, 'dusk', { x: 0.5, z: 18, r: 3.5, y: -1, dir: [-0.62, 0.8, 0.08] }, 0);
    } else if (t < WR.reply) { // a sneeze...
      const h = C.alf, a = smooth(WR.sneeze, WR.achoo - 0.05, t), b = smooth(WR.achoo - 0.05, WR.achoo + 0.05, t), c = smooth(WR.achoo + 0.18, WR.achoo + 0.4, t); h.holder.visible = true; h.holder.position.set(0, STEP_Y, 17.36); h.root.rotation.y = 0.0;
      let p = mixPose({ ...POSES.stand, headX: 0.05 }, { ...POSES.stand, headX: 0.42, torsoX: 0.12, shX: [0.9, 0.9], shZ: [0.3, -0.3], elX: [1.9, 1.9] }, a); p = mixPose(p, { ...POSES.stand, headX: -0.5, torsoX: -0.32, shX: [0.6, 0.6], shZ: [0.35, -0.35], elX: [2.0, 2.0] }, b); p = mixPose(p, { ...POSES.stand, headX: 0 }, c); applyPose(h, p); setFace(h, { open: lerp(0.6 * a, 0.9, b) * (1 - c), blink: b > 0.3 && c < 0.6 ? 1 : a > 0.7 ? 0.6 : 0, brow: 0.8 * a * (1 - b), smile: lerp(-0.2, 0.2, c), sad: 0.4, wide: 0 });
      const u = t - WR.achoo; h.mesh.hat.position.y = u > 0 ? 0.1 * Math.max(0, Math.sin(clamp(u / 0.28) * Math.PI)) : 0; if (u > 0) { const m = mouth(h); for (let i = 0; i < 16; i++) { const an = (i * 0.618 % 1 - 0.5) * 1.1, e = easeOut3(u / 0.5), r = 0.9 * e * (0.4 + 0.6 * ((i * 0.37) % 1)); puff(20 + i, m.clone().add(V(Math.sin(an) * r, 0.1 * Math.sin(i * 5) * e - 0.06 * e, -Math.cos(an) * r)), 0.1 + 0.36 * e, 0.6 * (1 - smooth(0.1, 0.75, u))); } }
      tiny(standing(t, (q) => q.team === 0 && Math.abs(q.x) < 0.75)); cam(V(0.42, 0.78, lerp(14.95, 15.25, smooth(WR.sneeze, WR.reply, t))), V(0.02, 0.3, 17.3), 44); shake(t, WR.achoo, 0.012); lit(t, 'dusk', { x: 0, z: 17, r: 4, dir: [-0.5, 0.65, -0.6] }, 0);
    } else { // ...and a polite answer from the other side
      const h = C.karl, a = pop(t, WR.reply + 0.02, 0.22); h.holder.visible = true; h.holder.position.set(0, STEP_Y - 0.75 * (1 - a), -17.36); h.root.rotation.y = Math.PI; const talk = Math.abs(Math.sin((t - WR.reply) * 15)) * (1 - smooth(WR.reply + 0.7, WR.reply + 0.8, t));
      applyPose(h, { ...POSES.stand, headY: 0.06 * Math.sin(t * 5), headX: 0.03, shX: [0.05, 2.6], shZ: [-0.1, 0.35 + 0.22 * Math.sin(t * 13)], elX: [0.2, 0.5] }); setFace(h, { open: 0.7 * talk, smile: 0.9, brow: 0.7 });
      tiny(standing(t, (q) => q.team === 1 && Math.abs(q.x) < 0.75)); cam(V(-0.4, 0.78, lerp(-14.95, -15.25, smooth(WR.reply, SH.war.t1, t))), V(-0.02, 0.3, -17.3), 44); lit(t, 'dusk', { x: 0, z: -17, r: 4, dir: [-0.5, 0.65, 0.6] }, 0);
    }
  },
  over(t) {
    glitter(t, 0.6);
    if (t < WR.cold) { stamp('1914', W / 2, 420, t, SH.war.t0 + 0.12, { size: 170, color: '#1d2433', rot: -0.06, alpha: 1 - smooth(WR.two - 0.2, WR.two, t) });
      for (const [txt, z, col, dt, up] of [['GERMANS', -17.4, '#cfe0ea', 0.1, 215], ['BRITISH', 17.4, '#ffd98a', 0, 156]]) { const p = project(V(0, 0.75, z)), q = pop(t, WR.two + dt, 0.18); if (q > 0) { label(fx, txt, W / 2, p.y - up, { size: 104, color: col, scale: q }); arrow(fx, W / 2, p.y - up + 66, W / 2, p.y - 18, { color: col, width: 17, alpha: q > 0.6 ? 1 : 0 }); } }
    } else if (t < WR.sneeze) label(fx, 'BRRRR!', W / 2 + 5 * Math.sin(t * 90), 430 + 4 * Math.sin(t * 77), { size: 150, color: '#a8dcff', scale: pop(t, WR.cold + 0.12, 0.18), rot: -0.05 });
    else if (t < WR.reply) { const p = project(mouth(C.alf)); bubble('ACHOO!', W / 2 - 20, 430, pop(t, WR.achoo, 0.14), { size: 132, tx: p.x - 40, ty: p.y - 190, rot: -0.05 }); }
    else { const p = project(mouth(C.karl)); bubble('GESUNDHEIT!', W / 2, 430, pop(t, WR.reply + 0.1, 0.16), { size: 112, tx: p.x + 40, ty: p.y - 200, rot: 0.03 }); }
  },
};

// ================================================================= 3. CHRISTMAS EVE: little trees, and a song
const EV = { trees: wordT('eve', 'the') - 0.06, sing: wordT('eve', 'started') - 0.08, tune: wordT('eve', 'sing') + 0.02 };
const sway = (t, i) => 0.1 * Math.sin(t * 2.6 + i * 0.25);
function choir(list, z, yaw, t, on = 1) { list.forEach(([h, x], i) => { const s = sway(t, 0); h.holder.visible = true; h.holder.position.set(x + 0.35 * s, STEP_Y, z); h.root.rotation.set(0, yaw, 0); h.holder.rotation.z = (yaw ? -1 : 1) * 0 + s * 0.55; applyPose(h, { ...POSES.stand, headX: 0.12, headY: 0.06 * Math.sin(t * 1.3 + i), shX: [0.35, 0.35], shZ: [-0.3, 0.3], elX: [0.6, 0.6] }); const o = on * (0.35 + 0.45 * Math.abs(Math.sin(t * 3.4 + i * 0.5))); setFace(h, { open: o, pucker: 0.45 * on, smile: 0.2, brow: 0.7, blink: (i + Math.floor(t * 0.9)) % 3 === 0 ? 1 : 0, wide: 0 }); }); }
const popTree = (t0) => (i) => (i > 8 ? pop(EV.now, t0 + 0.9 + 0.05 * i, 0.2) : pop(EV.now, t0 + [0.42, 0, 0.8, 0.2, 1.05, 0.1, 1.15, 0, 1.2][i], 0.2));
const eve = {
  scene(t) {
    reset(); EV.now = t;
    if (t < EV.trees) { // from the British side: what are those lights?
      for (const [h, x, dy] of [[C.tommy, 0.36, 0.1], [C.dev, -0.52, -0.12]]) { h.holder.visible = true; h.holder.position.set(x, STEP_Y + 0.02 * Math.sin(t * 2 + x), 17.36); h.root.rotation.y = dy; applyPose(h, { ...POSES.stand, headY: h === C.dev ? -0.5 * smooth(10.75, 10.95, t) : 0 }); setFace(h, {}); }
      tiny(LINE.filter((q) => q.team === 1)); const k = smooth(SH.eve.t0, EV.trees, t); cam(vlerp(V(0.1, 1.6, 20.9), V(-0.06, 0.82, 20.5), k), vlerp(V(0, 6.2, 0), V(0, 0.62, 0), k), lerp(46, 33, k)); lit(t, 'night', { x: 0, z: 17, r: 4, dir: [0.5, 0.7, 0.45] }, (i) => pop(t, SH.eve.t0 + 0.55 + 0.06 * ((i * 7) % 11), 0.16), 0.3); // the lights come on, one by one
      F.xt.forEach((g) => g.userData.fl.forEach(([f, sp], j) => { sp.scale.multiplyScalar(3.4); if (j % 3) sp.visible = false; }));
    } else if (t < EV.sing) {
      const k = smooth(EV.trees - 0.3, EV.sing + 0.3, t); for (const [i, [h, x]] of [[C.otto, -2.2], [C.hans, -0.72], [C.karl, 0.78]].entries()) { h.holder.visible = true; h.holder.position.set(x, STEP_Y - 0.5 * (1 - pop(t, EV.trees + 0.1 + 0.25 * i, 0.25)), -17.36); h.root.rotation.y = Math.PI; applyPose(h, { ...POSES.stand, headY: 0.25 * Math.sin(t * 2 + i), headX: -0.05 }); setFace(h, { smile: 1, open: 0.2, brow: 0.6, eyeY: -0.3 }); }
      cam(vlerp(V(-1.9, 0.9, -13.3), V(0.0, 0.9, -13.0), k), vlerp(V(-1.4, 0.45, -16.6), V(0.35, 0.45, -16.6), k), 47); const gr = popTree(EV.trees + 0.02); lit(t, 'night', { x: 0, z: -17, r: 4.5, dir: [-0.5, 0.7, 0.5] }, gr, 0.5 * smooth(EV.trees, EV.trees + 1.1, t));
    } else {
      const k = smooth(EV.sing, SH.eve.t1, t); choir([[C.otto, -0.43], [C.hans, 0], [C.karl, 0.43]], -17.36, Math.PI, t, smooth(EV.tune - 0.25, EV.tune, t)); cam(vlerp(V(0.2, 0.8, -14.35), V(-0.05, 0.78, -14.8), k), V(0, 0.3, -17.3), 45); lit(t, 'night', { x: 0, z: -17, r: 4, dir: [-0.5, 0.6, 0.6] }, (i) => (i === 0 ? 0 : 1), 0.42); [1, 2].forEach((i) => F.xt[i].position.x = i === 1 ? -0.95 : 0.98);
    }
  },
  over(t) {
    glitter(t, 0.7); if (t < EV.trees) { const q = pop(t, 10.8, 0.16), h = project(C.dev.head.getWorldPosition(V())); if (q > 0) label(fx, '?!', Math.max(150, h.x + 15), Math.min(1010, h.y - 250), { size: 150, color: '#ffd98a', scale: q, rot: -0.1 }); }
    if (t > EV.sing) { notes(t, EV.tune - 0.1, W / 2, 690); pill(fx, 'Stille Nacht...', W / 2, 330, { size: 72, scale: pop(t, EV.tune + 0.02, 0.2), color: '#ffe2a6', border: '#ffe2a6' }); }
  },
};

// ================================================================= 4. BACK: and the British sang back
const back = {
  scene(t) {
    reset(); const k = smooth(SH.back.t0, SH.back.t1, t); choir([[C.alf, -0.43], [C.tommy, 0], [C.dev, 0.43]], 17.36, 0, t + 0.6, 1); lantern.visible = true; lantern.position.set(0.8, BAG_Y - 0.02, BAG_Z + 0.02);
    cam(vlerp(V(-0.2, 0.8, 14.35), V(0.05, 0.78, 14.8), k), V(0, 0.3, 17.3), 45); lit(t, 'night', { x: 0, z: 17, r: 4, dir: [0.5, 0.6, -0.6] }, 1, 0.42); F.candle.forEach((l, i) => l.position.set([-1.2, 0.6, 1.8][i], 0.95, BAG_Z - 0.8));
  },
  over(t) { glitter(t, 0.7); notes(t, SH.back.t0 - 0.35, W / 2, 690, { color: '#a8dcff' }); pill(fx, 'Silent Night...', W / 2, 330, { size: 72, scale: pop(t, SH.back.t0 + 0.12, 0.2), color: '#cfe8ff', border: '#cfe8ff' }); },
};

// ================================================================= 5. MORNING: out of the trenches
const MO = { shake: wordT('morn', 'shook') - 0.1, swap: wordT('morn', 'swapped') - 0.06, cut: wordT('morn', 'and') - 0.04, tada: wordT('morn', 'haircut') + 0.05 };
MO.toss = MO.swap + 0.1;
const CLIMB = { hipX: [1.35, -0.15], knee: [-1.75, -0.35], torsoX: -0.55, headX: 0.35, shX: [0.7, 0.7], shZ: [-0.45, 0.45], elX: [0.4, 0.4], ground: false };
function climber(h, x, u, side, o = {}) { // u: 0 in the trench, 1 standing on the field. side: +1 British, -1 German
  const a = smooth(0, 0.55, u), b = smooth(0.45, 1, u), y = lerp(STEP_Y, BAG_Y + 0.02, a) * (1 - b), z = side * lerp(17.36, lerp(16.7, 15.3, b), a); h.holder.visible = true; h.holder.position.set(x, y, z); h.root.rotation.y = side > 0 ? 0 : Math.PI;
  let p = mixPose({ ...POSES.stand, shX: [1.2, 1.2], elX: [0.7, 0.7] }, CLIMB, Math.sin(Math.PI * clamp(u * 1.05)) ** 0.7); p = mixPose(p, { ...POSES.stand, shX: [0.1, 2.75], shZ: [-0.15, 0.3 + 0.25 * Math.sin((o.t ?? 0) * 12)], elX: [0.2, 0.35] }, b); delete p.ground; applyPose(h, p);
}
const MR = rng(88), COMING = Array.from({ length: 46 }, (_, i) => ({ x: (MR() - 0.5) * 24, z: -2 - 13 * MR(), v: 1.2 + 0.6 * MR(), ph: MR() * 7, tint: 0.85 + 0.2 * MR(), wave: MR() < 0.4 }));
const morn = {
  blur: (t) => (t > MO.toss && t < MO.toss + 0.5 ? 3 : 1),
  scene(t) {
    reset();
    if (t < MO.shake) {
      const u = t - SH.morn.t0, c0 = wordT('morn', 'they') - SH.morn.t0 - 0.15; climber(C.tommy, 0.12, clamp((u - c0) / 0.75), 1, { t }); climber(C.alf, -1.05, clamp((u - c0 - 0.22) / 0.75), 1, { t }); climber(C.dev, 1.3, clamp((u - c0 - 0.12) / 0.75), 1, { t });
      for (const [h, x, z] of [[C.hans, -0.35, 6.2], [C.karl, 0.95, 4.8], [C.otto, -1.6, 3.6]]) { const zz = z + 1.5 * u; h.holder.visible = true; h.holder.position.set(x, 0, zz); h.root.rotation.y = Math.PI; applyPose(h, { ...mixPose(POSES.stand, runPose(u * 7 + x * 3), 0.45), torsoX: 0, shX: [0.2, 2.75], shZ: [-0.15, 0.3 + 0.25 * Math.sin(t * 12 + x)], elX: [0.3, 0.3] }); setFace(h, { smile: 1, open: 0.4, brow: 0.6 }); }
      tiny([...COMING.map((e) => ({ x: e.x + Math.sign(e.x) * 1.2, z: e.z + e.v * u, yaw: Math.PI + e.x * 0.02, pose: e.wave ? POSE_ID.cheer2 : Math.sin(u * 6 + e.ph) > 0 ? POSE_ID.walk : POSE_ID.stand, team: 1, tint: e.tint })), ...LINE.filter((q) => q.team === 0 && Math.abs(q.x) > 2 && Math.abs(q.x) < 14).map((q, i) => ({ ...q, z: i % 2 ? 15 - (i % 3) - 0.8 * u : q.z, y: i % 2 ? 0 : q.y }))]);
      const k = smooth(0, SH.morn.t1 - SH.morn.t0 - 3, u); cam(vlerp(V(0.75, 1.25, 20.6), V(0.35, 1.62, 19.7), k), vlerp(V(0, 0.75, 8), V(0, 1.0, 8), k), 48); lit(t, 'morning', { x: 0, z: 13, r: 9, dir: [-0.62, 0.5, 0.35] });
    } else if (t < MO.swap) {
      const mid = V(0, 1.12 + 0.045 * Math.sin((t - MO.shake) * 17), 0), A = C.tommy, B = C.hans; for (const [h, x, yaw, hy] of [[A, 0.47, Math.PI / 2, -0.28], [B, -0.47, -Math.PI / 2, 0.28]]) { h.holder.visible = true; h.holder.position.set(x, 0, 0.02); h.root.rotation.y = yaw; const p = { ...POSES.stand, torsoX: -0.1, headY: hy, headX: 0.02, hipX: [0.1, -0.12] }; reach(h, p, 1, mid.clone().add(V(x * 0.02, 0, 0)), [1.0, -0.1, 0.5]); applyPose(h, p); setFace(h, { smile: 1, open: 0.45, brow: 0.6 }); }
      const k = smooth(MO.shake, MO.swap, t); cam(vlerp(V(0.25, 1.32, -2.95), V(0.0, 1.36, -2.6), k), V(0, 1.24, 0), 46); breath(0, A, t, 0, 0.9); breath(4, B, t, 0.4, 0.9); tiny(PAIRS(t, 2)); lit(t, 'morning', { x: 0, z: 1, r: 5, dir: [-0.5, 0.6, -0.62] });
    } else if (t < MO.cut) {
      const u = clamp((t - MO.toss) / 0.42), done = u >= 1, A = C.tommy, B = C.hans; for (const [h, x, s] of [[A, 0.35, 1], [B, -0.35, -1]]) { h.holder.visible = true; const b = done ? 0.05 * Math.exp(-(t - MO.toss - 0.42) * 9) * Math.cos((t - MO.toss) * 40) : 0; h.holder.position.set(x, 0, 0); h.root.rotation.y = -0.08 * s; applyPose(h, { ...POSES.stand, torsoX: -b, headX: 0.04 + 0.25 * Math.sin(Math.PI * u) - b, headY: 0.12 * s, shX: done ? [0.3, 0.3] : [1.25 * Math.sin(Math.PI * u), 1.25 * Math.sin(Math.PI * u)], shZ: [-0.3, 0.3], elX: [0.8, 0.8] }); setFace(h, done ? { smile: 1, open: 0.7, brow: 0.8, eyeY: 0.7 } : { smile: 0.8, open: 0.3, brow: 0.7, eyeY: 0.6 * u }); wear(h, u <= 0 ? (h === A ? 'own' : 'spike') : done ? (h === A ? 'spike' : 'service') : 'none'); }
      if (u > 0 && !done) for (const [m, x0, up, dir] of [[flyA, 0.35, 0.66, 1], [flyB, -0.35, 0.34, -1]]) { m.visible = true; const y = 1.54 + 4 * up * u * (1 - u); m.position.set(lerp(x0, -x0, u), y, 0.02 - 0.1 * dir * Math.sin(Math.PI * u)); m.rotation.set(0, 0, dir * u * Math.PI * 2); }
      cam(V(0.05, 1.5, lerp(-2.6, -2.35, smooth(MO.swap, MO.cut, t))), V(0, 1.54, 0), 47); tiny(PAIRS(t, 5)); lit(t, 'morning', { x: 0, z: 1, r: 5, dir: [-0.5, 0.6, -0.62] });
    } else {
      const A = C.fritz, B = C.barber, ta = pop(t, MO.tada, 0.2), done = t >= MO.tada, sn = Math.sin(t * 26); A.holder.visible = B.holder.visible = true; A.holder.position.set(0, 0, 0); A.root.rotation.y = 0.0;
      applyPose(A, { hipX: [0.08, 0.08], knee: [-1.62, -1.62], ankle: [0.05, 0.05], hipZ: [-0.1, 0.1], torsoX: 0.02, headX: done ? 0.1 * ta : -0.1 + 0.02 * sn, headY: done ? 0 : 0.12 * Math.sin(t * 3), shX: done ? [0.3 + 0.9 * ta, 0.3 + 0.9 * ta] : [0.35, 0.35], shZ: done ? [-0.75 * ta, 0.75 * ta] : [-0.05, 0.05], elX: done ? [0.7, 0.7] : [0.5, 0.5] });
      setFace(A, done ? { smile: 1, open: 0.65, brow: 0.8 } : { smile: -0.1, open: 0.1, wide: 0.4, brow: 0.8, sad: 0.4, eyeY: 0.8, eyeX: 0.4 * Math.sin(t * 3) }); A.mesh.hair.visible = !done; A.mesh.hair.scale.set(1.16, 1.2, 1.14); A.neat.visible = done;
      B.holder.position.set(0.3, 0, 0.62); B.root.rotation.y = 0.12; const p = { ...POSES.stand, torsoX: -0.2 * (1 - ta), headX: done ? 0.05 : -0.22, headY: done ? 0 : 0.22, hipX: [0.15, -0.1] }; if (!done) { reach(B, p, 1, V(0.21 + 0.04 * Math.sin(t * 9), 1.24 + 0.03 * Math.cos(t * 11), 0.1), [1.1, 0, 0.8]); reach(B, p, 0, V(-0.15, 1.34 + 0.02 * Math.sin(t * 7), 0.12), [1.1, 0, 0.8]); } else { p.shX = [lerp(1.2, 2.3, ta), lerp(1.2, 2.3, ta)]; p.shZ = [-0.75, 0.75]; p.elX = [0.4, 0.4]; } applyPose(B, p); setFace(B, done ? { smile: 1, open: 0.6, brow: 0.8 } : { smile: 0.6, open: 0.05, brow: 0.3, eyeY: -0.6 }); scissors.visible = true; scissors.userData.open(done ? 0.25 : 0.3 + 0.3 * sn);
      const k = smooth(MO.cut, SH.morn.t1, t); cam(vlerp(V(-0.25, 1.28, -2.75), V(0.0, 1.32, -2.45), k), V(0.08, 1.28, 0.2), 47); shake(t, MO.tada, 0.008); tiny(PAIRS(t, 9)); lit(t, 'morning', { x: 0, z: 0.5, r: 5, dir: [-0.5, 0.6, -0.62] });
    }
  },
  over(t) {
    glitter(t, 0.8);
    if (t >= MO.cut && t < MO.tada) { const h = project(C.fritz.head.localToWorld(V(0, 0.24, 0))); fx.save(); fx.strokeStyle = '#7a3c14'; fx.lineCap = 'round'; for (let i = 0; i < 26; i++) { const s0 = MO.cut + 0.1 + (i % 13) * 0.075, u = t - s0 - 0.035 * (i % 2); if (u < 0 || u > 0.7) continue; const a = i * 2.4, sd = i % 2 ? 1 : -1, x = h.x + sd * (120 + 70 * Math.abs(Math.cos(a)) + (240 + 260 * Math.abs(Math.sin(a * 1.7))) * u), y = h.y - 380 * u + 1500 * u * u + 40 * Math.sin(a); fx.globalAlpha = 1 - smooth(0.45, 0.7, u); fx.lineWidth = 13; fx.beginPath(); fx.arc(x, y, 30, a + 7 * u, a + 7 * u + 1.6); fx.stroke(); } fx.restore(); label(fx, 'SNIP', 235, 520, { size: 104, color: '#ffffff', scale: pop(t, MO.cut + 0.2, 0.14), rot: -0.16 }); label(fx, 'SNIP', W - 235, 620, { size: 104, color: '#ffffff', scale: pop(t, MO.cut + 0.6, 0.14), rot: 0.14 }); }
    if (t >= MO.tada) { const h = project(C.fritz.head.localToWorld(V(0, 0.2, 0))), u = (t - MO.tada) / 0.5; if (u < 1) ring(fx, h.x, h.y, 120 + 420 * easeOut3(u), { alpha: 0.8 * (1 - u), width: 12, color: '#ffd60a' }); label(fx, 'TA-DA!', W / 2, 330, { size: 190, color: '#ffd60a', scale: pop(t, MO.tada, 0.16), rot: -0.05 }); }
  },
};
// little groups chatting in the background
function PAIRS(t, seed) { const r = rng(seed), L = []; for (let i = 0; i < 15; i++) { const x = (r() - 0.5) * 15, z = 4.5 + 9 * r(), a = r() * 7; for (const s of [0, 1]) L.push({ x: x + 0.45 * Math.cos(a) * (s ? 1 : -1), z: z + 0.45 * Math.sin(a) * (s ? 1 : -1), yaw: facing(0, 0, Math.cos(a) * (s ? -1 : 1), Math.sin(a) * (s ? -1 : 1)), pose: r() < 0.25 ? POSE_ID.cheer2 : POSE_ID.stand, team: s, tint: 0.85 + 0.2 * r(), y: 0.015 * Math.sin(t * 5 + i) }); } return L; }

// ================================================================= 6. THE BALL
const BL = { up: wordT('ball', 'aball') - 0.04 };
const ballShot = {
  scene(t) {
    reset(); const h = C.dev, Z = -2, a = smooth(BL.up - 0.05, BL.up + 0.2, t), o = pop(t, BL.up - 0.05, 0.3); h.holder.visible = true; h.holder.position.set(0, 0.06 * Math.abs(Math.sin(clamp((t - BL.up) / 0.3) * Math.PI)), Z); h.root.rotation.y = Math.PI;
    const bp = vlerp(V(0, 0.98, Z - 0.28), V(0, 2.13, Z + 0.12), clamp(o, 0, 1.06)); bp.z += 0.42 * Math.sin(Math.PI * clamp(a)); const p = { ...POSES.stand, headX: lerp(0, 0.12, a), torsoX: 0.03, hipZ: [-0.1, 0.1] };
    if (a < 0.02) { p.shX = [-0.45, -0.45]; p.shZ = [-0.12, 0.12]; p.elX = [0.75, 0.75]; p.headY = 0.12 * Math.sin(t * 7); } else { reach(h, p, 0, bp.clone().add(V(0.115, -0.05, 0)), [lerp(0.6, 2.6, a), 0, 0.6]); reach(h, p, 1, bp.clone().add(V(-0.115, -0.05, 0)), [lerp(0.6, 2.6, a), 0, 0.6]); }
    applyPose(h, p); setFace(h, { smile: 1, open: lerp(0, 0.8, a), brow: lerp(0.5, 0.8, a), eyeY: 0.0 }); if (a > 0.02) showBall(bp, 0.4 + 0.5 * a);
    for (const [q, x, z, s] of [[C.tommy, 0.95, Z - 0.55, 1], [C.hans, -0.98, Z - 0.5, -1], [C.karl, -0.55, Z - 1.5, -1], [C.alf, 0.6, Z - 1.55, 1]]) { q.holder.visible = true; q.holder.position.set(x, 0, z); const d = smooth(BL.up, BL.up + 0.2, t); q.root.rotation.y = Math.PI + 0.35 * s; applyPose(q, { ...POSES.stand, headY: 0.42 * s, headX: lerp(0, 0.35, d), shX: [0.05 + 1.2 * d, 0.05 + 1.2 * d], shZ: [lerp(-0.12, 0.35, d), lerp(0.12, -0.35, d)], elX: [0.2 + 1.7 * d, 0.2 + 1.7 * d] }); setFace(q, { open: lerp(0.05, 0.9, d), wide: 0.5 * d, brow: lerp(0.3, 1, d), smile: lerp(0.3, 0.6, d), eyeY: 0.8 * d, eyeX: 0.4 * s }); }
    tiny(EXTRAS.slice(0, 18).map((e, i) => ({ x: e.x, z: e.z - 0.6, yaw: Math.PI + 0.06 * e.x, pose: t > BL.up + 0.2 ? POSE_ID.cheer + (i % 2) : POSE_ID.stand, y: t > BL.up + 0.2 ? 0.2 * Math.abs(Math.sin(t * 9 + e.ph)) : 0, team: e.team, s: e.s, tint: e.tint })));
    const k = smooth(SH.ball.t0, SH.ball.t1, t); cam(vlerp(V(0.22, 1.0, 1.35), V(0.0, 0.85, 0.75), k), vlerp(V(0, 1.38, Z), V(0, 1.6, Z), smooth(BL.up - 0.1, BL.up + 0.25, t)), 52); lit(t, 'morning', { x: 0, z: Z - 0.5, r: 5, dir: [-0.5, 0.55, 0.65] });
  },
  over(t) {
    const k = smooth(BL.up + 0.02, BL.up + 0.2, t); if (k > 0) { const c = project(ball.position); fx.save(); fx.translate(c.x, c.y); fx.globalCompositeOperation = 'screen'; fx.globalAlpha = 0.42 * k; for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + t * 0.35; const g = fx.createRadialGradient(0, 0, 90, 0, 0, 1050); g.addColorStop(0, 'rgba(255,226,130,0.95)'); g.addColorStop(1, 'rgba(255,214,110,0)'); fx.fillStyle = g; fx.beginPath(); fx.moveTo(Math.cos(a - 0.03) * 84, Math.sin(a - 0.03) * 84); fx.lineTo(Math.cos(a - 0.11) * 1100, Math.sin(a - 0.11) * 1100); fx.lineTo(Math.cos(a + 0.11) * 1100, Math.sin(a + 0.11) * 1100); fx.lineTo(Math.cos(a + 0.03) * 84, Math.sin(a + 0.03) * 84); fx.fill(); } fx.restore(); }
    glitter(t, 0.8);
  },
};

// ================================================================= 7. THE GAME: 200 players, no referee, hats for goalposts
const GA = { many: wordT('game', '200players') - 0.05, ref: wordT('game', 'no') - 0.08, hats: wordT('game', 'and') - 0.05, posts: wordT('game', 'hats') - 0.02 };
// 200 people chasing one ball, worked out once (30 steps a second)
const SWARM = (() => {
  const r = rng(200), N2 = 200, P = Array.from({ length: N2 }, (_, i) => { const a = r() * 7, d = 2 + 19 * Math.sqrt(r()); return { x: Math.cos(a) * d * 1.05, z: Math.sin(a) * d * 0.72, vx: 0, vz: 0, ph: r() * 7, team: i % 2, sp: 3.2 + 1.8 * r(), tint: 0.82 + 0.25 * r(), s: 0.94 + 0.12 * r() }; });
  const steps = Math.ceil((GA.ref - SH.game.t0 + 0.2) * 30) + 2, out = [], bp = (t) => V(3.2 * Math.sin(t * 1.35), BALL_R + 0.55 * Math.abs(Math.sin(t * 4.2)), 2.4 * Math.sin(t * 1.9 + 0.6));
  for (let k = 0; k < steps; k++) { const b = bp(k / 30 + 0.4); out.push(P.map((q) => [q.x, q.z, Math.atan2(-q.vx, -q.vz), q.ph])); for (const q of P) { const dx = b.x - q.x, dz = b.z - q.z, d = Math.hypot(dx, dz) || 1, w = d > 1.0 ? 1 : -0.4; let ax = dx / d * q.sp * w, az = dz / d * q.sp * w; for (const o of P) { if (o === q) continue; const ex = q.x - o.x, ez = q.z - o.z, e2 = ex * ex + ez * ez; if (e2 < 1.7) { const e = Math.sqrt(e2) || 0.01; ax += ex / e * (1.3 - e) * 9; az += ez / e * (1.3 - e) * 9; } } q.vx += (ax - q.vx) * 0.14; q.vz += (az - q.vz) * 0.14; } for (const q of P) { q.x += q.vx / 30; q.z += q.vz / 30; q.ph += (2 + Math.hypot(q.vx, q.vz) * 2.1) / 30; } }
  return { P, bp, at: (t) => { const f = clamp(t * 30, 0, steps - 1.001), i = Math.floor(f), u = f - i; return P.map((q, j) => { const A = out[i][j], B = out[i + 1][j]; return { x: lerp(A[0], B[0], u), z: lerp(A[1], B[1], u), yaw: A[2] + wrapA(B[2] - A[2]) * u, pose: POSE_ID.run(lerp(A[3], B[3], u)), team: q.team, tint: q.tint, s: q.s }; }); } };
})();
const game = {
  blur: (t) => (t < GA.ref ? 3 : t < GA.hats ? 1 : 3),
  scene(t) {
    reset();
    if (t < GA.ref) {
      const u = t - SH.game.t0, b = SWARM.bp(u + 0.4), up = smooth(0.12, 1.25, u); tiny(SWARM.at(u)); showBall(b.clone().setY(b.y * lerp(1, 2.2, up) + BALL_R * 2 * up), u * 14, lerp(1, 3.6, up));
      const P = vlerp(V(b.x + 0.6, 1.5, b.z + 5.2), V(1.5, 33 + 3 * (u - 1.2), 16.5), up); cam(P, vlerp(b, V(0, 0, 0.6), smooth(0, 0.8, u)), lerp(56, 50, up), 0.1); lit(t, 'morning', { x: 0, z: 0, r: lerp(9, 24, up), dir: [-0.62, 0.55, 0.3], fog: lerp(1, 0.35, up) });
    } else if (t < GA.hats) { // goal! no goal! ... who decides?
      const u = t - GA.ref, sh = 0.03 * Math.sin(t * 34), q = smooth(0.62, 0.78, u); for (const [h, x, yaw, s] of [[C.alf, 0.45, Math.PI / 2 - 0.42, 1], [C.karl, -0.45, -Math.PI / 2 + 0.42, -1]]) { h.holder.visible = true; h.holder.position.set(x + sh * s * (1 - q), 0, 0); h.root.rotation.y = lerp(yaw, 0.1 * s, q); const p1 = { ...POSES.stand, torsoX: -0.18 + sh, headX: 0.05, headY: 0.12 * s, hipX: [0.2, -0.15], shX: s > 0 ? [0.4, 1.75] : [1.75, 0.4], shZ: s > 0 ? [-0.3, 0.9] : [-0.9, 0.3], elX: s > 0 ? [1.2, 0.1] : [0.1, 1.2] }, p2 = { ...POSES.stand, headY: 0, shX: [0.45, 0.45], shZ: s > 0 ? [-0.25, 0.6] : [-0.6, 0.25], elX: [1.45, 1.45], headX: 0.02 }; applyPose(h, mixPose(p1, p2, q)); setFace(h, q > 0.5 ? { smile: -0.2, open: 0.1, brow: 1, wide: 0.3 } : { open: 0.4 + 0.5 * Math.abs(Math.sin(t * 17 + s)), smile: -0.3, brow: -0.7 }); }
      cam(V(0.05, 1.42, lerp(-2.85, -2.6, smooth(GA.ref, GA.hats, t))), V(0, 1.36, 0), 47); tiny(PAIRS(t, 12).slice(0, 22)); if (q < 0.1) { breath(0, C.alf, t, 0, 0.5); breath(4, C.karl, t, 0.25, 0.5); } lit(t, 'morning', { x: 0, z: 1, r: 5, dir: [-0.5, 0.6, -0.62] });
    } else {
      const u = t - GA.hats, X = 0.62, s = clamp(u / 0.95), bz = lerp(1.2, 9.2, s * 0.92 + 0.08 * s * s), by = BALL_R + 0.5 * Math.abs(Math.sin(u * 5.2)) * (1 - 0.5 * s); putHat(hatA, X, 6.6, 2.4); putHat(hatB, -X, 6.6, 3.8); patch.posts.visible = true; showBall(V(0.12 - 0.22 * s, by, bz), u * 15);
      const d = smooth(0.2, 0.5, u), g = C.otto; g.holder.visible = true; g.root.rotation.y = 0; g.holder.position.set(lerp(0.2, 0.75, d), 0.14 * d + 0.5 * Math.sin(Math.PI * clamp((u - 0.2) / 0.45)) * 0.6, 5.2); g.holder.rotation.z = -1.35 * smooth(0.22, 0.6, u); applyPose(g, mixPose(POSES.keeper, { hipX: [0.1, 0.5], knee: [-0.3, -0.8], shX: [2.7, 2.7], shZ: [0, 0.3], elX: [0.1, 0.1] }, d)); setFace(g, { open: 0.8, wide: 0.4 });
      [[C.tommy, -0.5, 1.3, 0.2], [C.hans, 0.62, 0.6, 2.2], [C.dev, -1.35, -0.4, 4], [C.barber, 1.5, -0.6, 1]].forEach(([h, x, z, ph]) => { runner(h, x, z + 2.4 * u, Math.PI, u * 11 + ph, u > 0.75 ? { shX: [2.7, 2.7], shZ: [-0.4, 0.4], elX: [0.3, 0.3] } : {}); setFace(h, { open: 0.7, smile: 1, brow: 0.5 }); });
      tiny(EXTRAS.map((e, i) => ({ x: e.x * 0.8, z: e.z + 3 + e.v * u, yaw: Math.PI, pose: POSE_ID.run(u * 11 + e.ph), team: e.team, s: e.s, tint: e.tint })));
      cam(V(0.04, 0.45, lerp(9.95, 9.6, s)), V(0, 0.96, 4.4), 54); lit(t, 'morning', { x: 0, z: 4.5, r: 6, dir: [-0.5, 0.55, 0.62] });
    }
  },
  over(t) {
    glitter(t, 0.7);
    if (t < GA.ref) { const c = project(ball.position), q = pop(t, GA.many + 0.25, 0.2); if (q > 0) { ring(fx, c.x, c.y, 58 * q, { color: '#ffd60a', width: 10 }); label(fx, '1 BALL', c.x, c.y - 118, { size: 88, color: '#ffd60a', scale: q }); } if (t > GA.many) stamp('200\nPLAYERS', W / 2, 390, t, GA.many, { size: 168, color: '#d3132a', rot: -0.06 }); }
    else if (t < GA.hats) { const u = t - GA.ref, k = 1 - smooth(0.6, 0.68, u), a = project(mouth(C.alf)), b = project(mouth(C.karl)); bubble('GOAL!', 250, 520, pop(t, GA.ref + 0.04, 0.12) * k, { size: 92, tx: a.x - 30, ty: a.y - 150, rot: -0.05 }); bubble('NO GOAL!', W - 325, 385, pop(t, GA.ref + 0.18, 0.12) * k, { size: 92, tx: b.x + 30, ty: b.y - 150, rot: 0.05 }); stamp('NO\nREFEREE', W / 2, 345, t, GA.ref + 0.64, { size: 132, color: '#d3132a', rot: -0.07 }); }
    else { const q = pop(t, GA.posts, 0.16); for (const [m, txt, dx] of [[hatA, 'POST', 30], [hatB, 'POST', -30]]) { const p = project(m.position.clone().add(V(0, HAT_BASE + 0.13, 0))), x = clamp(p.x + dx, 190, W - 190); if (q > 0) { label(fx, txt, x, p.y + 290, { size: 104, color: '#ffd60a', scale: q }); arrow(fx, x, p.y + 222, p.x, p.y + 105, { color: '#ffd60a', width: 17, alpha: clamp(q) }); } } }
  },
};

// ================================================================= 8. THE END: a furious general, and an old photograph that comes back to life
const EN = { slam: wordT('end', 'furious') - 0.03, photo: wordT('end', 'but') - 0.1, zoom: wordT('end', 'forgot') };
const [woodC, woodX] = (() => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; })();
{ const r = rng(14); for (let i = 0; i < 7; i++) { const k = 0.8 + 0.3 * r(); woodX.fillStyle = `rgb(${74 * k},${46 * k},${28 * k})`; woodX.fillRect(i * 160, 0, 161, H); for (let j = 0; j < 90; j++) { woodX.strokeStyle = `rgba(${r() < 0.6 ? '20,10,5' : '150,100,60'},${0.05 + 0.12 * r()})`; woodX.lineWidth = 1 + 3 * r(); const x0 = i * 160 + 8 + r() * 144; woodX.beginPath(); woodX.moveTo(x0, 0); woodX.bezierCurveTo(x0 + 12 * (r() - 0.5), 600, x0 + 12 * (r() - 0.5), 1300, x0 + 6 * (r() - 0.5), H); woodX.stroke(); } woodX.fillStyle = 'rgba(0,0,0,0.6)'; woodX.fillRect(i * 160 - 2, 0, 5, H); } const g = woodX.createRadialGradient(W / 2, H * 0.42, 200, W / 2, H / 2, 1200); g.addColorStop(0, 'rgba(255,190,110,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0.55)'); woodX.fillStyle = g; woodX.fillRect(0, 0, W, H); }
const end = {
  photo: (t) => t >= EN.photo,
  scene(t) {
    reset();
    if (t < EN.photo) {
      const h = C.general, Z = office.z, a = smooth(EN.slam - 0.32, EN.slam - 0.12, t), b = smooth(EN.slam - 0.07, EN.slam, t), u = t - EN.slam, tr = u > 0 ? Math.sin(t * 62) : 0; office.group.visible = true; F.trench.visible = F.bags.visible = false; office.shakeIt(u);
      h.holder.visible = true; h.holder.position.set(0.006 * tr, 0, Z + 0.52); h.root.rotation.y = 0; let p = { ...POSES.stand, torsoX: -0.1, headX: -0.18, shX: [0.75, 0.75], shZ: [-0.2, 0.2], elX: [1.1, 1.1] }; p = mixPose(p, { ...POSES.stand, torsoX: 0.08, headX: 0.1, shX: [2.35, 2.35], shZ: [-0.3, 0.3], elX: [1.1, 1.1] }, a); if (b > 0) { const q = { ...POSES.stand, torsoX: -0.34, headX: 0.22 + 0.02 * tr, headY: 0.03 * tr }; for (const i of [0, 1]) reach(h, q, i, V(i ? 0.27 : -0.27, 0.98, Z + 0.06), [0.9, 0, 0.5]); p = mixPose(p, q, b); } applyPose(h, p);
      setFace(h, { brow: -1, smile: -0.9, open: b > 0.5 ? 0.6 + 0.35 * Math.abs(Math.sin(t * 19)) : 0.1, wide: b * 0.3, eyeY: b > 0.5 ? 0 : -0.7 }); h.M.face.color.setRGB(1, lerp(0.95, 0.5, smooth(EN.slam - 0.2, EN.slam + 0.3, t)), lerp(0.92, 0.42, smooth(EN.slam - 0.2, EN.slam + 0.3, t)));
      if (u > 0) { h.holder.updateMatrixWorld(true); for (const s of [-1, 1]) { const e = h.head.localToWorld(V(s * 0.11, 0.14, 0.01)); for (let i = 0; i < 9; i++) { const w = ((u * 2.1 + i / 9) % 1), on = smooth(0, 0.12, u - 0.1 * (i / 9)); puff((s > 0 ? 0 : 9) + i, e.clone().add(V(s * 0.62 * easeOut3(w), 0.32 * w * w + 0.03 * Math.sin(i * 7), 0.05)), 0.11 + 0.42 * w, 1.0 * on * (1 - w) ** 0.8); } } }
      const k = smooth(SH.end.t0, EN.photo, t); cam(vlerp(V(0.2, 1.52, Z - 2.3), V(0.02, 1.5, Z - 1.95), k), V(0, 1.38, Z + 0.4), 48); shake(t, EN.slam, 0.03); F.setTime('morning', { x: 0, z: Z, r: 3.5, dir: [-0.55, 0.6, -0.75] }); F.sky.position.copy(camera.position); F.setTrees(0, 0, 0); WIND.k.value = 0;
    } else { hookGame(0); const [P, L, Fo] = HOOK_CAM; cam(P, L, Fo); for (const [i, h] of [C.hans, C.alf].entries()) breath(i * 4, h, 0, 0.3 * i + 0.55, 0.8); lit(0, 'morning', { x: 0, z: -4, r: 7, dir: [-0.55, 0.55, 0.62] }); }
  },
  over(t) {
    if (t < EN.photo) { const u = t - EN.slam, p = project(mouth(C.general)); bubble('SOCCER?!', W / 2, 370, pop(t, EN.slam + 0.02, 0.14), { size: 138, tx: p.x + 20, ty: p.y - 330, rot: -0.04 + 0.01 * Math.sin(t * 50), color: '#d3132a' }); return; }
    // the photograph: first small, brown and lying on a table, then it fills the screen and the colours come back
    const T = TL.duration, z = smooth(EN.zoom, T - 0.02, t), se = 1 - smooth(EN.zoom + 0.12, T - 0.06, t), sc = lerp(0.66 + 0.02 * (t - EN.photo), 1, z * z), rot = lerp(-0.075, 0, z), cx = lerp(W / 2, W / 2, z), cy = lerp(790, H / 2, z), b = 34;
    bg.clearRect(0, 0, W, H); bg.drawImage(woodC, 0, 0); bg.save(); bg.translate(cx, cy); bg.rotate(rot); bg.scale(sc, sc); bg.shadowColor = 'rgba(0,0,0,0.65)'; bg.shadowBlur = 60; bg.shadowOffsetY = 24; bg.fillStyle = '#efe4cb'; bg.fillRect(-W / 2 - b, -H / 2 - b, W + 2 * b, H + 2 * b); bg.shadowColor = 'transparent';
    bg.filter = `grayscale(${se.toFixed(3)}) contrast(${(1 + 0.16 * se).toFixed(3)}) brightness(${(1 - 0.12 * se).toFixed(3)})`; bg.drawImage(glc, -W / 2, -H / 2); bg.filter = 'none'; if (se > 0) { bg.globalCompositeOperation = 'multiply'; bg.globalAlpha = se; bg.fillStyle = '#e8c79a'; bg.fillRect(-W / 2, -H / 2, W, H); bg.globalAlpha = 1; bg.globalCompositeOperation = 'source-over'; }
    if (se > 0.02) { const r = rng(4); bg.globalAlpha = 0.6 * se; for (let i = 0; i < 26; i++) { bg.strokeStyle = `rgba(255,246,220,${0.15 + 0.3 * r()})`; bg.lineWidth = 1 + 1.6 * r(); const x = (r() - 0.5) * W, y = (r() - 0.5) * H; bg.beginPath(); bg.moveTo(x, y); bg.lineTo(x + 50 * (r() - 0.5), y + 240 * (r() - 0.5)); bg.stroke(); } const g = bg.createRadialGradient(0, 0, 500, 0, 0, 1150); g.addColorStop(0, 'rgba(60,30,10,0)'); g.addColorStop(1, 'rgba(60,30,10,0.75)'); bg.fillStyle = g; bg.fillRect(-W / 2, -H / 2, W, H); bg.globalAlpha = 1; }
    bg.restore(); glc.style.visibility = 'hidden'; glitter(t - T, 0.8 * z); title(smooth(0.7, 0.98, z));
  },
};

// ---------------------------------------------------------------- frame
const SHOTS = { hook, war, eve, back, morn, ball: ballShot, game, end };
const FLASH = [[HK.save, 0.25], [HK.party, 0.3], [SH.morn.t0, 0.45], [MO.shake, 0.2], [MO.swap, 0.2], [MO.cut, 0.2], [SH.game.t0, 0.25], [GA.ref, 0.25], [GA.hats, 0.25], [SH.end.t0, 0.25], [EN.photo, 0.6]];
const INNER = [HK.save, HK.party, MO.shake, MO.swap, MO.cut, GA.ref, GA.hats, EN.photo]; // cuts inside a shot
const SHUTTER = 0.45 / 30; // how long each frame is exposed, for motion blur
window.BLUR = Number(new URLSearchParams(location.search).get('blur') ?? 1); // ?blur=0 for quick previews
window.renderFrame = (t) => {
  const frame = Math.round(t * 30), sh = SHOT_LIST.find((s) => t >= s.t0 && t < s.t1) ?? SHOT_LIST.at(-1), X = SHOTS[sh.id];
  const n = window.BLUR ? X.blur?.(t) ?? 1 : 1;
  bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H); glc.style.visibility = n > 1 ? 'hidden' : 'visible';
  const t0 = Math.max(sh.t0, ...INNER.filter((c) => c <= t)); // the blur never reaches back over a cut
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? clamp(t + ((i + 1) / n - 1) * SHUTTER, t0 + (i + 1) * 1e-4, sh.t1 - 1e-4) : t;
    X.scene(u); renderer.render(S, camera);
    if (n > 1) { bg.globalAlpha = 1 / (i + 1); bg.drawImage(glc, 0, 0); bg.globalAlpha = 1; }
  }
  vignette(0.28); X.over?.(t, frame); grain(frame, 0.035);
  for (const [t0, k] of FLASH) if (t >= t0 && t < t0 + 0.12) { fx.fillStyle = `rgba(255,255,255,${k * (1 - (t - t0) / 0.12)})`; fx.fillRect(0, 0, W, H); }
  drawCaptions(t);
  return sh.id;
};
// the cover image: two enemies, one ball
window.renderCover = () => {
  window.BLUR = 0; bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H); glc.style.visibility = 'visible'; reset();
  const Z = -3; for (const [h, x, s] of [[C.tommy, 0.36, 1], [C.hans, -0.36, -1]]) { h.holder.visible = true; h.holder.position.set(x, 0, Z); h.root.rotation.y = Math.PI - 0.1 * s; const p = { ...POSES.stand, headY: -0.08 * s, headX: 0.03, shX: s > 0 ? [2.5, 0.3] : [0.3, 2.5], shZ: s > 0 ? [-0.5, 1.1] : [-1.1, 0.5], elX: s > 0 ? [0.5, 0.2] : [0.2, 0.5] }; const i = s > 0 ? 1 : 0; reach(h, p, i, V(-0.1 * s * -1, 1.12, Z + 0.4), [0.9, 0, 0.9]); applyPose(h, p); setFace(h, { smile: 1, open: 0.6, brow: 0.6 }); }
  showBall(V(0, 1.14, Z + 0.46), 0.6, 1.15); tiny(EXTRAS.map((e, i) => ({ x: e.x * 0.9, z: e.z * 0.8 - 1.4, yaw: Math.PI, pose: POSE_ID.cheer + (i % 2), team: e.team, s: e.s, tint: e.tint })));
  cam(V(0.0, 1.35, Z + 2.35), V(0, 1.43, Z), 47); lit(0, 'morning', { x: 0, z: Z, r: 5, dir: [-0.5, 0.55, 0.65] }); renderer.render(S, camera); vignette(0.3); glitter(3, 1);
  label(fx, 'THEY STOPPED\nA WAR', W / 2, 385, { size: 132 }); label(fx, 'TO PLAY SOCCER', W / 2, 1512, { size: 112, color: '#ffd60a' }); pill(fx, 'CHRISTMAS 1914', W / 2, 1660, { size: 62 }); grain(1, 0.035);
};
window.EVENTS = {
  cuts: SHOT_LIST.map((x) => x.t0), ids: ORDER, save: HK.save, party: HK.party, two: WR.two, cold: WR.cold, sneeze: WR.sneeze, achoo: WR.achoo, reply: WR.reply, trees: EV.trees, sing: EV.sing, tune: EV.tune,
  climb: wordT('morn', 'they'), shake: MO.shake, swap: MO.swap, toss: MO.toss, cut: MO.cut, tada: MO.tada, up: BL.up, many: GA.many, ref: GA.ref, hats: GA.hats, posts: GA.posts, slam: EN.slam, photo: EN.photo, zoom: EN.zoom, end: TL.duration,
};
window.TIMELINE = TL; window.READY = true;
