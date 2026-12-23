// "Before I finish this sentence, this guy is gonna score a goal." Damian Mori's 3.69 s goal, 6 December 1995: a 3D explainer
// short, rendered frame by frame. The opening runs in real time: video time = match time, and the ball crosses the line at 3.69.
// Uses the sculpted players in ../../soccer-short/scene/athlete.js and the sunny stadium in summer.js.
// Kits, faces and the stadium are stand-ins; the scenes are illustrations, not footage.
import * as THREE from 'three';
import { RoomEnvironment } from '/soccer-short/node_modules/three/examples/jsm/environments/RoomEnvironment.js';
import { makeBall, makeGoal, applyPose, mixPose, POSES, runPose, kickPose, faceAngle, rng } from '/soccer-short/scene/world.js';
import { makeAthlete, setFace, WIND } from '/soccer-short/scene/athlete.js';
import { makeSummer, grassPatch, PITCH, MID } from './summer.js';
import { makeStopwatch, makeScoreboard, makeWhistle, makeWristwatch } from './props.js';

const BALL_R = 0.11;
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
