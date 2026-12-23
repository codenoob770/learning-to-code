// "This goalie scored a goal from here." Tom King's 96.01 m goal, 19 January 2021: a 3D explainer short,
// rendered frame by frame. Uses the sculpted players in ../../soccer-short/scene/athlete.js and the night stadium in night.js.
// Kits, faces and the stadium are stand-ins; the scenes are illustrations, not footage.
import * as THREE from 'three';
import { RoomEnvironment } from '/soccer-short/node_modules/three/examples/jsm/environments/RoomEnvironment.js';
import { makeBall, makeGoal, applyPose, mixPose, POSES, runPose, kickPose, faceAngle, rng } from '/soccer-short/scene/world.js';
import { makeAthlete, setFace, WIND } from '/soccer-short/scene/athlete.js';
import { makeNight, makeStatue, grassPatch, glowTexture, PITCH } from './night.js';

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
renderer.toneMappingExposure = 1.05;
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
const SH = Object.fromEntries(SHOT_LIST.map((s) => [s.id, s]));// ---------------------------------------------------------------- people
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
const facing = (x, z, tx, tz) => faceAngle(tx - x, tz - z);// ---------------------------------------------------------------- 2D helpers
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
function starPath(ctx, x, y, r, n = 5) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}// ---------------------------------------------------------------- captions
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
const N = makeNight(renderer), S = N.S;
S.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; S.environmentIntensity = 0.28;
const goal = makeGoal(), goalN = makeGoal(); goalN.position.z = PITCH; goalN.rotation.y = Math.PI; S.add(goal, goalN); // z = 0: the net he scored in; goalN: his own
const statue = makeStatue(); S.add(statue);
const ball = makeBall(renderer); S.add(ball);
const KICK = V(0, BALL_R, 96.01);
const patch = { hero: grassPatch(0, 95.2, 4.2, 4.2, 105000, 1), bounce: grassPatch(0.4, 16.2, 3.2, 3.6, 80000, 2), flag: grassPatch(-34.6, 101.3, 2.6, 2.6, 46000, 3) };
for (const p of Object.values(patch)) S.add(p);

const AMBER = { base: '#ffab22', trim: '#141414', sleeves: '#ffab22', panel: '#1a1a1a', numColor: '#ffffff', crest: '#ffffff' };
const RED = { base: '#d3132a', stripes: '#ffffff', sleeves: '#ffffff', trim: '#d3132a', numColor: '#ffffff' };
const king = makeAthlete(renderer, { long: true, kit: { base: '#1fc263', panel: '#118a47', trim: '#0b5a2e', number: 1, name: 'KING' }, shorts: 0x161616, socks: 0x1fc263, gloves: 0xff7a1a, boots: 0xff5a1f, skin: 0xe2ac88, hair: 0x3a2413, beard: 0.3, hairStyle: 'short', iris: 0x4a7f9c });
const keeper = makeAthlete(renderer, { long: true, kit: { base: '#38b6ff', panel: '#1a7fd0', trim: '#0d3f73', number: 1 }, shorts: 0x0d3f73, socks: 0x38b6ff, gloves: 0xf4f4f4, boots: 0x222222, skin: 0xe8b795, hair: 0xb98a4a, beard: 0, hairStyle: 'swept', iris: 0x3d7a4a });
const LOOKS = [
  { skin: 0x7a4a2a, hair: 0x0c0a09, hairStyle: 'curly', iris: 0x3a2210 }, { skin: 0xe6b08c, hair: 0x7a3d17, hairStyle: 'messy', iris: 0x4f7f5a, beard: 0.4 },
  { skin: 0x5a3418, hair: 0x0a0908, hairStyle: 'fade', iris: 0x2e1a0c, beard: 0.5 }, { skin: 0xd9a27c, hair: 0x18120d, hairStyle: 'swept', iris: 0x5b3a1c },
  { skin: 0xc68a5c, hair: 0x120d0a, hairStyle: 'short', iris: 0x3a2210 },
];
const amber = LOOKS.map((l, i) => makeAthlete(renderer, { ...l, kit: { ...AMBER, number: [9, 7, 4, 10, 6][i] }, shorts: 0x141414, socks: 0x141414, boots: [0xf2f2f2, 0x2f7bff, 0xffe14a, 0xff3b6b, 0xf2f2f2][i], quality: i < 4 ? 1 : 2 }));
const reds = LOOKS.map((l, i) => makeAthlete(renderer, { ...LOOKS[(i + 2) % 5], kit: { ...RED, number: [5, 8, 11, 3, 2][i] }, shorts: 0xffffff, socks: 0xd3132a, boots: 0x222222, quality: 2 }));
const PEOPLE = [king, keeper, ...amber, ...reds];
for (const h of PEOPLE) S.add(h.holder);
const camera = new THREE.PerspectiveCamera(60, W / H, 0.05, 900);

// ---------------------------------------------------------------- the flight: gravity + air drag, with the air itself moving toward -z
const KD = 0.0125, VK = 30.5, EL = 0.72; // drag, kick speed (m/s) and launch angle (rad)
function fly(p0, v0, wind, stop, dt = 1 / 600, tmax = 9) {
  const p = p0.clone(), v = v0.clone(), out = [{ t: 0, p: p.clone(), v: v.clone() }];
  for (let t = dt; t < tmax; t += dt) {
    const rx = v.x, ry = v.y, rz = v.z + wind, s = Math.hypot(rx, ry, rz);
    v.x -= KD * s * rx * dt; v.y -= (9.81 + KD * s * ry) * dt; v.z -= KD * s * rz * dt;
    p.addScaledVector(v, dt); out.push({ t, p: p.clone(), v: v.clone() });
    if (stop(p, v)) break;
  }
  return out;
}
const sample = (A, t) => { const dt = A[1].t, i = clamp(Math.floor(t / dt), 0, A.length - 2), f = clamp(t / dt - i); return A[i].p.clone().lerp(A[i + 1].p, f); };
const ground = (p, v) => p.y <= BALL_R && v.y < 0;
const bisect = (f, a, b) => { let fa = f(a); for (let i = 0; i < 40; i++) { const m = (a + b) / 2, fm = f(m); if (fa * fm <= 0) b = m; else { a = m; fa = fm; } } return (a + b) / 2; };
const BOUNCE_Z = 17.0, V0 = V(0.13, Math.sin(EL) * VK, -Math.cos(EL) * VK);
const windSpeed = bisect((w) => fly(KICK, V0, w, ground).at(-1).p.z - BOUNCE_Z, 0, 40);
const A1 = fly(KICK, V0, windSpeed, ground), T1 = A1.at(-1).t, PB = A1.at(-1).p, VB = A1.at(-1).v;
const CALM = fly(KICK, V0, 0, ground);                              // the same kick with no wind
const bounceV = (vy) => V(-0.12, vy, VB.z * 0.56);
const upV = bisect((vy) => { const e = fly(PB, bounceV(vy), windSpeed, (p) => p.z <= 0).at(-1).p; return e.y - 1.35; }, 5, 14);
const A2 = fly(PB, bounceV(upV), windSpeed, (p) => p.z <= 0), T2 = A2.at(-1).t, PG = A2.at(-1).p, VG = A2.at(-1).v;
const TG = T1 + T2;                                                 // when it crosses the line
const FL = (() => {
  let tHit = 0; for (let k = 0; k < 800; k++) { const p = PG.clone().addScaledVector(VG, k * 0.001); if (p.z <= goal.userData.backZ(Math.max(BALL_R, p.y)) + BALL_R) { tHit = k * 0.001; break; } }
  const pHit = PG.clone().addScaledVector(VG, tHit), out = V(VG.x, 0, VG.z).normalize(), sp = VG.length(), B = 0.75;
  return {
    tHit: TG + tHit, out,
    at(t) {
      if (t <= T1) return { p: sample(A1, Math.max(0, t)) };
      if (t <= TG) return { p: sample(A2, t - T1) };
      if (t <= TG + tHit) { const p = PG.clone().addScaledVector(VG, t - TG); p.y = Math.max(BALL_R, p.y); return { p }; }
      const u = t - TG - tHit, push = B * (1 - Math.exp(-u * sp / B)), o = push * (0.3 + 0.7 * (u > 0.12 ? Math.exp(-(u - 0.12) / 0.5) : 1));
      const p = V(pHit.x + out.x * o, Math.max(BALL_R, pHit.y - 4.9 * Math.max(0, u - 0.07) ** 2), pHit.z + out.z * o);
      return { p, bulge: o, c: V(p.x - out.x * (o + 0.08), p.y, p.z - out.z * (o + 0.08)) };
    },
  };
})();
const dist = (t) => clamp(KICK.z - FL.at(t).p.z, 0, 96.01);
function placeBall(t, o = {}) {
  const s = FL.at(t);
  ball.visible = true; ball.position.copy(s.p); ball.scale.setScalar(o.scale ?? 1);
  const spin = t < 0 ? 0 : t < T1 ? 26 * t : 26 * T1 - 20 * Math.min(t - T1, FL.tHit - T1);
  ball.userData.mesh.quaternion.setFromAxisAngle(V(1, 0.15, 0).normalize(), spin);
  goal.userData.setBulge(s.bulge ? s.c : null, s.bulge ?? 0, FL.out);
  const sq = o.squash ?? 0; if (sq) { ball.scale.set(1 + sq * 0.3, 1 - sq * 0.42, 1 + sq * 0.3); ball.position.y = BALL_R * (1 - sq * 0.42); }
  return s.p;
}
const RIG = kickerRig(king, V0, KICK.toArray(), 0.13);

// ---------------------------------------------------------------- staging
const GLOW = glowTexture('255,255,255', '255,240,200');
const ballGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.55 })); S.add(ballGlow);
const NDROP = 150, dropM = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 }), NDROP); dropM.frustumCulled = false; S.add(dropM);
const dr = rng(404), DROPS = Array.from({ length: NDROP }, () => ({ a: dr() * 7, s: 1.2 + dr() * 3.2, u: 2.2 + dr() * 4.6, r: 0.003 + dr() ** 3 * 0.011 }));
DROPS.forEach((d, i) => dropM.setColorAt(i, new THREE.Color(i % 3 === 0 ? 0x4a3a1c : i % 3 === 1 ? 0x4c9a3e : 0xdcecff)));
function splash(at, u) { // water, grass and mud thrown up by the ball
  dropM.visible = u > 0 && u < 1.6; if (!dropM.visible) return;
  const M = new THREE.Matrix4(), q = new THREE.Quaternion();
  DROPS.forEach((d, i) => { const y = d.u * u - 4.9 * u * u; const k = y < 0 ? 0 : d.r; M.compose(V(at.x + Math.cos(d.a) * (0.1 + d.s * u * 0.7), Math.max(0, y), at.z + Math.sin(d.a) * (0.1 + d.s * u * 0.7) - 1.6 * u), q, V(k, k * 1.25, k)); dropM.setMatrixAt(i, M); });
  dropM.instanceMatrix.needsUpdate = true;
}
function puff(i, p, size, op, color = 0xffffff) { const s = N.puffs[i]; s.visible = op > 0.004; s.position.copy(p); s.scale.setScalar(size); s.material.opacity = op; s.material.color.set(color); }
const FIELD_A = [[-11, 62], [9, 55], [-20, 44], [14, 36], [-6, 33]], FIELD_R = [[-8, 57], [12, 48], [-15, 38], [6, 26], [-10, 22]];
function reset() {
  for (const h of PEOPLE) h.holder.visible = false;
  for (const p of Object.values(patch)) p.visible = false;
  for (const p of N.puffs) p.visible = false;
  for (const k of Object.values(N.stands)) k.visible = true;
  for (const b of N.boards) b.visible = true;
  statue.visible = ball.visible = ballGlow.visible = dropM.visible = false; ball.scale.setScalar(1);
  goal.visible = goalN.visible = true; goal.userData.setBulge(null, 0, V(0, 0, -1));
  for (const f of N.flags) f.visible = true;
}
function squad(t, look = null, o = {}) { // everyone else, watching
  const one = (h, [x, z], i, own) => {
    const p = { ...POSES.stand, shZ: [-0.2, 0.2], torsoX: -0.05 - 0.03 * Math.sin(t * 2 + i) }, yaw = look ? facing(x, z, look.x, look.z) * 1 : own;
    if (o.jog) { h.holder.visible = true; h.holder.position.set(x, 0, z - o.jog * (t - o.t0)); h.root.rotation.set(0, 0, 0); applyPose(h, runPose(t * 9 + i * 1.7)); return; }
    if (look) p.headX = clamp(look.y * 0.02, 0, 0.45);
    standAt(h, x, z, yaw, p);
  };
  amber.forEach((h, i) => one(h, FIELD_A[i], i, 0)); reds.forEach((h, i) => one(h, FIELD_R[i], i + 5, 0));
}
const eye = (h, o) => setFace(h, o);
function lit(t, x, z, r, rain = {}, leaves = {}) { N.focus(x, z, r); N.setFlags(t); N.setRain(t, camera, rain); N.setLeaves(t, camera, leaves); N.sky.position.copy(camera.position); WIND.t.value = t; WIND.k.value = 1; }

// ---------------------------------------------------------------- extra 2D bits
function dotted(pts, o = {}) { // a dashed 3D line; f0..f1 of its length is drawn
  const P = pts.map(project).filter((p) => !p.behind); if (P.length < 2) return;
  fx.save(); fx.lineCap = 'round'; fx.lineJoin = 'round'; fx.globalAlpha = o.alpha ?? 1; if (o.dash) fx.setLineDash(o.dash); fx.lineDashOffset = o.off ?? 0;
  for (const [c, w] of [['rgba(0,0,0,0.65)', (o.width ?? 9) + 8], [o.color ?? '#ffd60a', o.width ?? 9]]) { fx.strokeStyle = c; fx.lineWidth = w; fx.beginPath(); P.forEach((p, i) => (i ? fx.lineTo(p.x, p.y) : fx.moveTo(p.x, p.y))); fx.stroke(); }
  fx.restore();
}
function tapered(pts, o = {}) { // a ribbon that fades toward its tail, for trails and gusts of wind
  const P = pts.map(project); fx.save(); fx.lineCap = 'round'; fx.strokeStyle = o.color ?? '#fff';
  for (let i = 1; i < P.length; i++) { if (P[i].behind || P[i - 1].behind) continue; const f = i / P.length, e = o.both ? Math.sin(Math.PI * f) : f; fx.globalAlpha = (o.alpha ?? 0.7) * e; fx.lineWidth = Math.max(0.5, (o.width ?? 10) * e); fx.beginPath(); fx.moveTo(P[i - 1].x, P[i - 1].y); fx.lineTo(P[i].x, P[i].y); fx.stroke(); }
  fx.restore();
}
function trail(t, len = 0.35, o = {}) { const pts = []; for (let i = 0; i <= 16; i++) pts.push(FL.at(Math.max(0, t - len + len * i / 16)).p); tapered(pts, { width: 16, alpha: 0.75, ...o }); }
const gustR = rng(909), GUSTS = Array.from({ length: 16 }, () => [gustR(), gustR(), gustR(), gustR()]);
function gusts(t, c, box, o = {}) { // curling lines of wind racing toward -z
  GUSTS.slice(0, o.n ?? 16).forEach(([a, b, d, f]) => {
    const T = o.period ?? 1.3, u = (((t / T) * (0.8 + 0.4 * f) + d) % 1 + 1) % 1, pts = [], L = o.len ?? 0.34;
    for (let i = 0; i <= 18; i++) { const w = u * (1 + L) - L * (1 - i / 18), z = 0.5 - w; pts.push(V(c.x + (a - 0.5) * box.x + 0.018 * box.x * Math.sin(w * 11 + f * 7), c.y + (b - 0.5) * box.y + 0.05 * box.y * Math.sin(w * 9 + f * 9), c.z + z * box.z)); }
    tapered(pts, { both: true, width: o.width ?? 7, alpha: (o.alpha ?? 0.55) * Math.sin(Math.PI * u), color: '#dff0ff' });
  });
}
function bubble(text, x, y, s, o = {}) { // speech bubble with its tail pointing at (tx, ty)
  if (s <= 0.01) return; const size = o.size ?? 84;
  fx.save(); fx.translate(x, y); fx.scale(s, s); fx.rotate(o.rot ?? 0); fx.font = `900 ${size}px InterB, sans-serif`;
  const w = fx.measureText(text).width + size * 1.0, h = size * 1.75, dx = (o.tx ?? x) - x, dy = (o.ty ?? y + 200) - y;
  const path = () => { fx.beginPath(); fx.roundRect(-w / 2, -h / 2, w, h, h * 0.42); }, tail = () => { const a = clamp(dx * 0.35, -w * 0.3, w * 0.3); fx.beginPath(); fx.moveTo(a - 34, h / 2 - 12); fx.lineTo(dx, dy); fx.lineTo(a + 34, h / 2 - 12); fx.closePath(); };
  fx.shadowColor = 'rgba(0,0,0,0.45)'; fx.shadowBlur = 24; fx.shadowOffsetY = 8; fx.lineJoin = 'round'; fx.strokeStyle = '#0b1120'; fx.lineWidth = 16; path(); fx.stroke(); tail(); fx.stroke(); fx.shadowColor = 'transparent'; fx.fillStyle = '#fff'; path(); fx.fill(); tail(); fx.fill();
  fx.fillStyle = o.color ?? '#0b1120'; fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.fillText(text, 0, size * 0.05); fx.restore();
}
const confR = rng(55), CONF = Array.from({ length: 110 }, () => [confR(), confR(), confR(), confR()]);
function confetti(u, cx, cy, o = {}) { if (u <= 0 || u > 1.6) return; fx.save(); CONF.forEach(([a, b, c, d], i) => { const an = -Math.PI / 2 + (a - 0.5) * 3.6, sp = 500 + 1300 * b, k = 1 - Math.exp(-u * 3.2), x = cx + Math.cos(an) * sp * k * 0.42, y = cy + Math.sin(an) * sp * k * 0.42 + 620 * u * u; fx.save(); fx.globalAlpha = clamp((1.5 - u) * 2.5); fx.translate(x, y); fx.rotate(u * (6 + 9 * c) + d * 7); fx.scale(1, Math.cos(u * 14 * (0.5 + c) + d * 6)); fx.fillStyle = ['#ffd60a', '#ffb300', '#fff3b0', '#ffffff'][i % 4]; fx.fillRect(-9, -6, 18 + 8 * c, 12); fx.restore(); }); fx.restore(); }

// ================================================================= 1. HOOK: he kicks it... from HERE
const HOOK_TK = 0.62, HERE = wordT('hook', 'here') - 0.04;
const HOOK_POS = V(0.5, 0.3, 93.7), HOOK_LOOK = V(0.14, 1.0, 97.2), HOOK_FOV = 42; // frame 0 (the last shot flies back to exactly this)
function hookPeople(a, t) {
  poseKicker(RIG, a, 1.9, 4.3);
  const up = smooth(0, 0.45, a);
  eye(king, { brow: -0.9 + 1.4 * up, wide: 0.1 + 0.5 * up, open: 0.6 * up, smile: -0.3, eyeY: a < 0 ? 0.25 : -0.4 });
}
const hook = {
  blur: (t) => (t > HOOK_TK - 0.1 ? 6 : 5),
  scene(t) {
    reset(); const a = t - HOOK_TK; hookPeople(a, t); placeBall(a); squad(t, FL.at(a).p);
    patch.hero.visible = t < 0.95;
    const k = smooth(HOOK_TK + 0.1, HERE - 0.06, t), D = 3.8 * Math.pow(116 / 3.8, k); // steady zoom-out feel: distance grows exponentially
    const L0 = vlerp(HOOK_LOOK, V(-0.05, 1.08, 97.2), smooth(0, HOOK_TK, t)), far = V(0, 6.0, -20), dir = vlerp(HOOK_POS.clone().sub(L0).normalize(), far.clone().sub(V(0, 1.0, 96)).normalize(), smooth(0, 0.45, k)).normalize();
    const look = vlerp(L0, V(0, 1.0, 96), k), pos = look.clone().addScaledVector(dir, D); pos.y = Math.max(0.3, pos.y);
    N.stands.far.visible = false; N.boards[0].visible = false;
    cam(pos, look, HOOK_FOV, k > 0.3 ? 0.4 : 0.05); if (k > 0.5) camera.rotateX(-0.07 * smooth(0.5, 1, k)); shake(t, HOOK_TK, 0.02);
    lit(t, 0, 96 - 40 * k, 5 + 60 * k, { wind: 8, opacity: 0.38 });
  },
  over(t) {
    const a = t - HOOK_TK; if (a > 0.03) trail(a, 0.3, { width: 12 });
    const w = pop(t, 0.06, 0.2) * (1 - smooth(HERE - 0.35, HERE - 0.2, t)); if (w > 0.01) label(fx, 'WORLD RECORD GOAL', W / 2, 190, { size: 86, color: '#ffd60a', scale: w });
    const q = pop(t, HERE, 0.2); if (q <= 0) return;
    const p = project(V(0, 1.0, 96.3)), g = project(V(0, 1.4, 0));
    dotted([V(0, 0.05, 1), V(0, 0.05, lerp(1, 95, smooth(HERE - 0.05, HERE + 0.2, t)))], { dash: [4, 26], width: 9, color: '#ffd60a' });
    ring(fx, p.x, p.y, 62 * q * (1 + 0.06 * Math.sin(t * 22)), { color: '#ffd60a', width: 11 });
    label(fx, 'HERE', p.x, p.y - 260, { size: 150, color: '#ffd60a', scale: q }); arrow(fx, p.x, p.y - 175, p.x, p.y - 78, { color: '#ffd60a', width: 20, alpha: clamp(q) });
  },
};

// ================================================================= 2. RECORD: ride along behind the ball
const KEEP_Z = 6.4, T_OVER = (() => { let t = T1; while (FL.at(t).p.z > KEEP_Z - 0.2) t += 0.002; return t; })();
const REC = { net: 3.98, bounce: 3.12, stamp: wordT('rec', 'world') - 0.03 };
const recMap = monotone([SH.rec.t0, 2.5, REC.bounce, 3.62, REC.net, SH.rec.t1], [0.12, T1 * 0.52, T1, T_OVER, FL.tHit, FL.tHit + 0.75]);
// the other goalie backs up, jumps, misses, and turns round to watch it go in (u = seconds from the ball passing over him)
function keeperMiss(u, o = {}) {
  const z = u < -0.42 ? KEEP_Z + 3.4 * smooth(-0.42, -2.4, u) : KEEP_Z - 0.5 * smooth(-0.42, 0.3, u), turn = smooth(0.18, 0.62, u);
  const jump = u > -0.3 && u < 0.32 ? 0.55 * (1 - ((u - 0.01) / 0.31) ** 2) : 0;
  const reach = { hipX: [0.1, -0.25], knee: [-0.25, -0.7], torsoX: 0.18, headX: 0.6, shX: [2.95, 2.85], shZ: [-0.12, 0.1], elX: [0.08, 0.1], hipZ: [-0.08, 0.08] };
  const back = { ...runPose(-u * 9), torsoX: -0.02, headX: 0.5, shX: [0.9, 0.9], shZ: [-0.7, 0.7], elX: [0.9, 0.9] };
  const crouch = { ...POSES.keeper, headX: 0.7, torsoX: -0.1, hipX: [0.7, 0.7], knee: [-1.2, -1.2] };
  let p = mixPose(back, crouch, smooth(-0.62, -0.42, u)); p = mixPose(p, reach, smooth(-0.38, -0.18, u));
  p = mixPose(p, { ...POSES.keeper, headX: 0.1, torsoX: -0.2 }, smooth(0.2, 0.42, u)); p = mixPose(p, { ...POSES.stand, hipZ: [-0.12, 0.12], torsoX: 0.02, headX: 0.05, shX: [2.55, 2.55], shZ: [-0.5, 0.5], elX: [2.15, 2.15] }, smooth(0.5, 0.85, u));
  keeper.holder.visible = true; keeper.holder.position.set(0.12 * smooth(-1, 0, u), jump, z); keeper.root.rotation.set(0, Math.PI * (1 - turn), 0);
  p.ground = true; applyPose(keeper, p);
  const f = smooth(-0.5, 0, u); eye(keeper, { wide: 0.3 + 0.7 * f, open: 0.15 + 0.85 * f, brow: 0.3 + 0.7 * f, sad: 0.8 * smooth(0.3, 0.6, u), smile: -0.5 });
}
const rec = {
  blur: () => 5,
  scene(t) {
    reset(); const s = recMap(t), p = placeBall(s, { scale: 1.25 }); squad(t, p); keeperMiss(s - T_OVER);
    king.holder.visible = true; standAt(king, 0.1, 95.4, 0, { ...POSES.stand, headX: 0.25 }); 
    const v = FL.at(s + 0.05).p.sub(FL.at(s - 0.05).p).normalize(), near = smooth(26, 9, p.z);
    const back = lerp(3.4, 4.4, near), P = p.clone().add(V(0.55, 0.75 - v.y * 0.7, back)); P.y = Math.max(0.75, P.y); P.z = Math.max(P.z, KEEP_Z + 3.4); P.x = lerp(P.x, 1.5, near * 0.7);
    const L = p.clone().add(V(-0.1, -0.3 - 1.3 * (1 - near), -9)); const L2 = V(0.1, 1.55, 0); cam(P, vlerp(L, L2, smooth(20, 8, p.z)), 58, 0.1);
    if (s > T1) shake(s, T1, 0.02); if (s > FL.tHit) shake(t, REC.net, 0.02);
    splash(PB, (s - T1) * 0.8); lit(t, p.x, Math.max(6, p.z - 6), 14, { wind: 16, len: 0.05, opacity: 0.4 });
  },
  over(t) {
    const s = recMap(t); trail(s, 0.3, { alpha: 0.6 });
    const d = dist(s), done = t >= REC.net, q = pop(t, SH.rec.t0, 0.2), b = done ? 1 + 0.12 * Math.exp(-(t - REC.net) * 7) : 1, x = W / 2, y = 300;
    fx.save(); fx.translate(x, y); fx.scale(q * b, q * b); fx.fillStyle = 'rgba(8,14,28,0.78)'; fx.strokeStyle = done ? '#ffd60a' : '#fff'; fx.lineWidth = 6; fx.beginPath(); fx.roundRect(-330, -105, 660, 210, 46); fx.fill(); fx.stroke();
    fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.fillStyle = done ? '#ffd60a' : '#fff'; fx.font = '900 138px InterB, sans-serif'; fx.fillText(done ? '96.01 m' : `${Math.floor(d)} m`, 0, -14);
    fx.fillStyle = 'rgba(255,255,255,0.22)'; fx.beginPath(); fx.roundRect(-280, 66, 560, 14, 7); fx.fill(); fx.fillStyle = '#ffd60a'; fx.beginPath(); fx.roundRect(-280, 66, Math.max(14, 560 * d / 96.01), 14, 7); fx.fill(); fx.restore();
    confetti(t - REC.stamp - 0.1, W / 2, 760); stamp('WORLD\nRECORD', W / 2, 760, t, REC.stamp, { size: 150, color: '#c98a00', rot: -0.08 });
  },
};

// ================================================================= 3. STATUE OF LIBERTY
const LIB = { land: 5.3, tip: wordT('lib', 'statue') + 0.02, down: 6.92, tall: wordT('lib', 'tall') - 0.1 };
const libAng = (t) => { if (t < LIB.tip) return 0; const u = clamp((t - LIB.tip) / (LIB.down - LIB.tip)); if (u < 1) return Math.PI / 2 * Math.pow(u, 2.5); const v = t - LIB.down; return Math.PI / 2 * (1 - 0.022 * Math.abs(Math.sin(v * 13)) * Math.exp(-v * 7)); };
const lib = {
  blur: (t) => (t < LIB.land + 0.05 || (t > LIB.tip + 0.3 && t < LIB.down + 0.05) ? 4 : 1),
  scene(t) {
    reset(); statue.visible = true; goalN.visible = false; N.stands.near.visible = false; N.boards[1].visible = false;
    for (const i of [2, 3]) { N.flags[i].visible = false; N.towers[i].g.visible = false; }
    const drop = t < LIB.land ? 300 * (LIB.land - t) : 0, a = libAng(t);
    // hinge on the pedestal's back edge, right at the kick spot
    const zh = 96, hw = 11; statue.rotation.set(-a, 0, 0); statue.position.set(0, drop + Math.sin(a) * hw, zh + Math.cos(a) * hw);
    statue.userData.flame.scale.set(1, 1 + 0.1 * Math.sin(t * 25), 1);
    squad(t); amber.concat(reds).forEach((h) => { h.holder.visible = false; });
    standAt(king, 15, 118, Math.PI * 0.15, { ...POSES.stand, headX: 0.6 });
    const k = smooth(LIB.tip - 0.15, LIB.down - 0.1, t);
    cam(vlerp(V(17, 4, 188), V(0, 92, 143), k), vlerp(V(0, 45, 106), V(0, 0, 50), k), lerp(60, 57, k), 2);
    shake(t, LIB.land, 0.02); shake(t, LIB.down, 0.035);
    const dust = (i0, n, u, at, size) => { if (u <= 0 || u > 1.5) return; const r = rng(i0 + 3); for (let i = 0; i < n; i++) { const [p, d] = at(r(), r(), r()); puff(i0 + i, p.addScaledVector(d, 15 * (1 - Math.exp(-u * 3))).add(V(0, 2 + 5 * u * r(), 0)), size * (0.5 + 1.1 * (1 - Math.exp(-u * 3))), 0.42 * (1 - smooth(0.1, 1.3, u)), 0xcfd6c6); } };
    dust(0, 26, t - LIB.land, (a1, b) => { const an = a1 * 7; return [V(Math.cos(an) * 12, 0, 107 + Math.sin(an) * 12), V(Math.cos(an), 0, Math.sin(an))]; }, 16);
    dust(30, 56, t - LIB.down, (a1, b) => { const s = a1 < 0.5 ? -1 : 1; return [V(s * 7, 0, 3 + b * 92), V(s, 0, 0)]; }, 15);
    lit(t, 0, 62, 78, { on: false });
  },
  over(t) {
    const q0 = pop(t, LIB.tip - 0.05, 0.18) * (1 - smooth(LIB.down - 0.35, LIB.down - 0.15, t)); if (q0 > 0.01) pill(fx, 'STATUE OF LIBERTY', W / 2, 250, { size: 62, scale: q0 });
    const ru = (x, z1, tt, txt, col, side) => {
      const k = easeOut3((t - tt) / 0.32); if (t < tt) return; const y = 0.3, z0 = 96, ze = lerp(z0, z1, k), A = project(V(x, y, z0)), B = project(V(x, y, ze));
      fx.save(); fx.lineCap = 'butt'; for (const [c, w] of [['#000', 26], [col, 15]]) { fx.strokeStyle = c; fx.lineWidth = w; fx.beginPath(); fx.moveTo(A.x, A.y); fx.lineTo(B.x, B.y); for (const [p, h] of [[A, 44], [B, 30]]) { fx.moveTo(p.x - h, p.y); fx.lineTo(p.x + h, p.y); } fx.stroke(); } fx.restore();
      const m = project(V(x, y, 40)); label(fx, txt, m.x + side * 118, m.y, { size: 112, color: col, scale: pop(t, tt + 0.12, 0.2) });
    };
    ru(18, 3, LIB.down + 0.02, '93 m', '#8ff0cf', 1); ru(-18, 0, LIB.tall, '96 m', '#ffd60a', -1);
  },
};

// ================================================================= 4. OOPS: he didn't mean to
const OOPS = { gasp: wordT('oops', 'didnt') - 0.05, shrug: wordT('oops', 'mean') - 0.12 };
const oops = {
  scene(t) {
    reset(); patch.hero.visible = false; const g = smooth(OOPS.gasp, OOPS.gasp + 0.14, t), s = smooth(OOPS.shrug, OOPS.shrug + 0.22, t);
    let p = { ...POSES.stand, headX: 0.32, torsoX: -0.05 }; p = mixPose(p, { ...POSES.stand, headX: 0.12, torsoX: 0.04, shX: [2.5, 2.5], shZ: [-0.52, 0.52], elX: [2.1, 2.1] }, g); p = mixPose(p, { ...POSES.stand, headX: 0.05, torsoX: -0.02, torsoZ: 0.05, shX: [0.55, 0.55], shZ: [-0.72, 0.72], elX: [1.75, 1.75] }, s);
    p.headY = -0.05 + 0.16 * Math.sin((t - OOPS.shrug) * 15) * s * Math.exp(-(t - OOPS.shrug) * 1.5);
    standAt(king, 0, 96.8, 0.12, p); const bl = Math.abs(t - (OOPS.shrug + 0.05)) < 0.07 ? 1 : 0;
    eye(king, { wide: lerp(0.2 + 0.8 * g, 0.4, s), open: lerp(0.9 * g, 0.35, s), brow: lerp(0.3 + 0.7 * g, 1, s), sad: 0.75 * s, smile: lerp(-0.2, 0.5, s), blink: bl, eyeY: -0.6 * (1 - s), eyeX: 0 });
    const k = smooth(SH.oops.t0, SH.oops.t1, t); cam(vlerp(V(0.42, 1.52, 94.75), V(0.3, 1.5, 94.95), k), V(0.02, lerp(1.62, 1.55, s), 96.8), 39);
    lit(t, 0, 96.5, 4, { wind: 6, opacity: 0.28 });
  },
  over(t) {
    const h = project(V(0, 1.98, 96.8)); const q = pop(t, OOPS.gasp + 0.02, 0.2) * (1 - smooth(OOPS.shrug - 0.02, OOPS.shrug + 0.1, t)); if (q > 0.01) label(fx, '?!', h.x + 270, h.y + 10, { size: 190, color: '#ffd60a', scale: q, rot: 0.15 });
    const o = pop(t, OOPS.shrug + 0.12, 0.2); if (o > 0) bubble('OOPS!', 760, 330, o, { size: 104, tx: h.x + 120, ty: h.y + 150, rot: 0.05 });
  },
};

// ================================================================= 5. JUST A GOAL KICK, on a really windy night
const GK = { tk: wordT('kick', 'kick') + 0.06, windy: wordT('kick', 'really') - 0.3, pill: SH.kick.t0 + 0.2 };
const kick = {
  blur: (t) => (t > GK.windy ? 4 : t > GK.tk - 0.2 ? 4 : 2),
  scene(t) {
    reset();
    if (t < GK.windy) {
      const a = t - GK.tk; hookPeople(a, t); placeBall(a); squad(t, FL.at(a).p); goalN.visible = false; patch.hero.visible = true;
      const kz = king.holder.position.z, k = smooth(SH.kick.t0, GK.windy, t); cam(V(king.holder.position.x + 0.7 - 0.2 * k, 1.05 + 0.25 * k, Math.max(99.7, kz + 3.5)), V(-0.05, 1.45 + 1.7 * smooth(0, 0.45, a), 90), 50); shake(t, GK.tk, 0.02);
      lit(t, 0, 95, 6, { wind: 9, opacity: 0.4 }, { on: true, box: [8, 3, 14], at: V(0, 0, 93) });
    } else {
      const k = (t - GK.windy) / (SH.kick.t1 - GK.windy); patch.flag.visible = true; squad(t, KICK); standAt(king, 0.1, 97, 0, POSES.stand); placeBall(0);
      cam(V(-35.75 + 0.12 * k, 0.95, 102.72 - 0.12 * k), V(-30.2, 1.75, 97.0), 46); camera.rotation.z += 0.012 * Math.sin(t * 13) + 0.008 * Math.sin(t * 21);
      lit(t, -34, 101, 4, { wind: 19, vx: 2.2, len: 0.045, opacity: 0.5 }, { on: true, speed: 17, box: [7, 3, 12], at: V(-33, 0, 97) });
    }
  },
  over(t) {
    const q = pop(t, GK.pill, 0.2) * (1 - smooth(GK.tk + 0.1, GK.tk + 0.3, t)); if (q > 0.01) { pill(fx, 'TOM KING', W / 2, 235, { size: 74, scale: q, color: '#ffd60a' }); label(fx, 'NEWPORT COUNTY · JAN 19, 2021', W / 2, 345, { size: 40, scale: q }); }
    if (t < GK.windy) { if (t > GK.tk) trail(t - GK.tk, 0.25, { width: 12 }); gusts(t, V(0, 3, 86), V(12, 6, 26), { n: 6, alpha: 0.35, width: 6 }); } else gusts(t, V(-32.5, 1.9, 97.5), V(5, 3.4, 13), { n: 12, period: 0.75, alpha: 0.6, width: 9 });
  },
};

// ================================================================= 6. THE WIND CARRIES IT... and one big bounce
const WD = { b: wordT('wind', 'took') - 0.14, boing: wordT('wind', 'big') + 0.02, lab: wordT('wind', 'wind') - 0.05, ghost: SH.wind.t0 + 0.5 };
const wMapA = monotone([SH.wind.t0, WD.lab + 0.25, WD.b], [0.25, T1 * 0.42, T1 * 0.985]), wMapB = monotone([WD.b, WD.boing, WD.boing + 0.28, SH.wind.t1], [T1 - 0.5, T1, T1 + 0.13, T1 + 0.62]);
const calmEnd = CALM.at(-1).p, calmT = CALM.at(-1).t;
const wind = {
  blur: () => 3,
  scene(t) {
    reset();
    if (t < WD.b) {
      const s = wMapA(t), p = placeBall(s, { scale: 5 }); squad(t, p); standAt(king, 0.1, 95.6, 0, { ...POSES.stand, headX: 0.35 }); keeperMiss(-2.4); patch.bounce.visible = false;
      const k = smooth(SH.wind.t0, WD.b, t); cam(vlerp(V(27, 31, 131), V(24, 32, 121), k), vlerp(V(1, 3, 60), V(0, 2, 51), k), 54, 1); lit(t, 0, 55, 58, { on: false }); N.stands.near.visible = false;
    } else {
      const s = wMapB(t), imp = Math.exp(-(((t - WD.boing) / 0.035) ** 2)), p = placeBall(s, { squash: imp > 0.05 ? imp : 0 }); patch.bounce.visible = true; squad(t, p); standAt(king, 0.1, 95.6, 0);
      const k = smooth(WD.b, SH.wind.t1, t); cam(V(1.15 - 0.2 * k, 0.34, 13.7), V(p.x * 0.6, clamp(p.y * 0.62 + 0.25, 0.5, 2.6), 17.6), 52); shake(t, WD.boing, 0.035); splash(PB, (t - WD.boing) * 0.75);
      lit(t, 0, 16.5, 5, { wind: 12, opacity: 0.45 });
    }
  },
  over(t) {
    if (t < WD.b) {
      const s = wMapA(t), pts = (A, T) => { const o = []; for (let i = 0; i <= 50; i++) o.push(sample(A, T * i / 50)); return o; };
      const cs = calmT * smooth(SH.wind.t0 + 0.02, WD.ghost, t); dotted(pts(CALM, cs), { dash: [2, 22], width: 9, color: '#ffffff', alpha: 0.9 }); dotted(pts(A1, s), { width: 13, color: '#ffd60a' });
      gusts(t, V(0, 11, 50), V(26, 20, 105), { n: 14, period: 0.9, alpha: 0.75, width: 11, len: 0.28 });
      const p = project(FL.at(s).p); const q = pop(t, WD.lab, 0.2); label(fx, 'WIND', W / 2 + 190, 330, { size: 130, color: '#bfe6ff', scale: q, rot: -0.06 });
      if (t > WD.ghost) { const e = project(calmEnd), c = pop(t, WD.ghost, 0.2); label(fx, '✕', e.x, e.y, { size: 84, color: '#ff5252', scale: c }); label(fx, 'NO WIND', e.x + 175, e.y - 6, { size: 60, scale: c }); }
    } else { const s = wMapB(t); if (s > 0) trail(s, 0.16, { width: 20, alpha: 0.5 }); const q = pop(t, WD.boing + 0.03, 0.2); if (q > 0) label(fx, 'BOING!', W / 2, 400, { size: 190, color: '#ffd60a', scale: q * (1 + 0.05 * Math.sin((t - WD.boing) * 38) * Math.exp(-(t - WD.boing) * 5)), rot: -0.07 }); }
  },
};

// ================================================================= 7. RIGHT OVER THE OTHER GOALIE
const OV = { over: wordT('over', 'over') + 0.04, net: wordT('over', 'goalie') - 0.02 };
const oMap = monotone([SH.over.t0, OV.over, OV.net, SH.over.t1], [T1 + 0.3, T_OVER, FL.tHit, FL.tHit + 0.42]);
const over = {
  blur: () => 3,
  scene(t) {
    reset(); const s = oMap(t), p = placeBall(s); squad(t, p); standAt(king, 0.1, 95.6, 0); keeperMiss(s - T_OVER + (t > OV.net ? (t - OV.net) * 0.5 : 0));
    const k = smooth(SH.over.t0, OV.net, t); cam(vlerp(V(0.75, 0.8, -4.7), V(0.6, 1.0, -4.5), k), vlerp(V(0.05, 1.75, 6), V(0.0, 1.15, 6), smooth(OV.over - 0.1, OV.net, t)), lerp(42, 35, k)); shake(t, OV.net, 0.03);
    lit(t, 0, 4, 9, { wind: 8, opacity: 0.35 });
  },
  over(t) { const s = oMap(t); trail(s, 0.22, { width: 22, alpha: 0.6 }); if (t > OV.net) { const u = (t - OV.net) / 0.4; if (u < 1) { const p = project(FL.at(s).p); ring(fx, p.x, p.y, 80 + 420 * easeOut3(u), { alpha: 0.8 * (1 - u), width: 12, color: '#ffd60a' }); } } },
};

// ================================================================= 8. PARTY... and an apology
const SO = { b: wordT('sorry', 'but') - 0.08, sorry: wordT('sorry', 'sorry') - 0.06, other: wordT('sorry', 'other') };
const sorry = {
  blur: (t) => (t < SO.b ? 3 : 1),
  scene(t) {
    reset();
    if (t < SO.b) {
      const Z = 70, spots = [[-0.62, -0.55, 0.25], [0.66, -0.5, -0.3], [-1.25, 0.75, 0.5], [1.3, 0.8, -0.5]];
      amber.slice(0, 4).forEach((h, i) => {
        const ph = t * 8.4 + [0, 2.2, 4.1, 1.2][i], j = Math.abs(Math.sin(ph)), [x, z, y] = spots[i]; standAt(h, x + 0.05 * Math.sin(ph * 0.5), Z + z, y + 0.25 * Math.sin(ph * 0.5 + i), { ...POSES.stand, hipX: [0.35 * (1 - j), 0.35 * (1 - j)], knee: [-0.7 * (1 - j) - 0.3 * j, -0.7 * (1 - j) - 0.5 * j], torsoX: -0.08, headX: 0.18, shX: [2.7 + 0.35 * Math.sin(ph * 2), i % 2 ? 2.8 : 1.6 + 0.4 * Math.sin(ph)], shZ: [-0.35, 0.35], elX: [0.35, i % 2 ? 0.3 : 1.2] });
        h.holder.position.y = 0.42 * j; eye(h, { open: 0.8 + 0.2 * Math.round(j), smile: 1, wide: i % 2 ? 0.2 : -0.2, brow: 0.7 });
      });
      standAt(king, 0.02, Z + 0.35, 0, { ...POSES.stand, torsoZ: 0.06 * Math.sin(t * 9), shX: [0.5, 0.5], shZ: [-0.35, 0.35], elX: [1.7, 1.7], headX: 0.05 }); eye(king, { wide: 0.6, open: 0.2, smile: 0.3, brow: 0.9, sad: 0.5 });
      const k = smooth(SH.sorry.t0, SO.b, t); cam(vlerp(V(0.25, 0.75, Z - 4.3), V(-0.15, 0.85, Z - 3.7), k), V(0, 1.4, Z), 50); lit(t, 0, Z, 5, { opacity: 0.35 });
    } else {
      const Z = 60, g = smooth(SO.sorry - 0.15, SO.sorry + 0.1, t), f = smooth(SO.other, SO.other + 0.35, t);
      let p = { ...POSES.stand, torsoX: -0.06 - 0.12 * g, headX: 0.05 - 0.1 * g, shX: [0.35, 0.3 + 0.12 * g], shZ: [-0.12, 0.12 - 0.42 * g], elX: [0.35, 0.35 + 1.5 * g], headY: 0.12 }; standAt(king, 0.5, Z, facing(0.5, Z, -0.5, Z - 1.0), p);
      eye(king, { sad: 1, brow: 0.6, wide: 0.1, open: 0.45 * Math.abs(Math.sin((t - SO.sorry) * 13)) * (t > SO.sorry && t < SO.sorry + 0.55 ? 1 : 0), smile: -0.1, eyeX: -0.35 });
      standAt(keeper, -0.5, Z, facing(-0.5, Z, 0.5, Z - 1.05), { ...POSES.stand, shX: [-0.3, -0.3], shZ: [-0.6, 0.6], elX: [1.65, 1.65], headY: -0.1 + 0.18 * Math.sin((t - SO.other) * 12) * f, headX: -0.02 });
      eye(keeper, { brow: lerp(-0.9, -0.2, f), smile: lerp(-0.8, 0.1, f), wide: -0.2, eyeX: 0.35 });
      const k = smooth(SO.b, SH.sorry.t1, t); cam(vlerp(V(0.05, 1.5, Z - 3.25), V(0.02, 1.5, Z - 2.85), k), V(0, 1.42, Z), 44); lit(t, 0, Z, 4, { wind: 4, opacity: 0.25 });
    }
  },
  over(t) {
    if (t < SO.b) { const q = pop(t, wordT('sorry', 'went') - 0.05, 0.2); label(fx, 'GOOOAL!', W / 2, 330, { size: 150, color: '#ff9d14', scale: q, rot: -0.05 }); return; }
    pill(fx, 'AFTER THE GAME', W / 2, 215, { size: 46, scale: pop(t, SO.b + 0.05, 0.2) }); const h = project(V(0.5, 1.95, 60)); bubble('SORRY!', clamp(h.x + 90, 330, 700), h.y - 170, pop(t, SO.sorry, 0.2), { size: 100, tx: h.x + 10, ty: h.y + 10 });
  },
};

// ================================================================= 9 + 10. THE EMPTY STADIUM, and one long flight back to the first frame
const EM = { rise: wordT('empty', 'the', 1) - 0.12, zero: wordT('empty', 'totally') - 0.05 };
const EK = V(-26.5, 0, 62), KEYS = [ // camera path: time, position, target, field of view
  [SH.empty.t0, V(-23.4, 1.62, 62.75), V(-40, 2.6, 61.4), 50], [EM.rise, V(-23.8, 1.68, 62.6), V(-40, 3.0, 61.4), 50],
  [EM.zero + 0.3, V(-1, 45, -36), V(0, 0, 50), 72], [SH.loop.t0, V(1, 43, -30), V(0, 0, 54), 71], [TL.duration, HOOK_POS, HOOK_LOOK, HOOK_FOV],
];
function emptyCam(t) {
  let i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
  const [a, p0, l0, f0] = KEYS[i], [b, p1, l1, f1] = KEYS[i + 1], u = clamp((t - a) / (b - a));
  if (i === 0 || i === 2) { cam(vlerp(p0, p1, u), vlerp(l0, l1, u), lerp(f0, f1, u), i ? 0.5 : 0.05); return; }
  if (i === 1) { // up and out: swing round from the empty stand to the whole ground
    const k = u * u * (3 - 2 * u), p = vlerp(p0, p1, k), d0 = l0.clone().sub(p0).normalize(), d1 = l1.clone().sub(p1).normalize(), y0 = faceAngle(d0.x, d0.z), dy = wrapA(faceAngle(d1.x, d1.z) - y0), e0 = Math.asin(d0.y), e1 = Math.asin(d1.y);
    p.y = lerp(p0.y, p1.y, Math.pow(k, 1.25)); const y = y0 + dy * smooth(0.05, 0.95, u), e = lerp(e0, e1, k) - 0.12 * Math.sin(Math.PI * u);
    cam(p, p.clone().add(V(-Math.sin(y) * Math.cos(e), Math.sin(e), -Math.cos(y) * Math.cos(e))), lerp(f0, f1, k), 0.2); return;
  }
  // the dive: the distance to the goalie shrinks at a steady rate, the reverse of the opening
  const k = smooth(0, 1, u), D0 = p0.distanceTo(l1), D1 = p1.distanceTo(l1), D = D0 * Math.pow(D1 / D0, Math.pow(k, 0.85));
  const dir = vlerp(p0.clone().sub(l1).normalize(), p1.clone().sub(l1).normalize(), smooth(0.25, 1, u)).normalize(), pos = l1.clone().addScaledVector(dir, D);
  cam(pos, vlerp(l0, l1, smooth(0, 0.45, u)), lerp(f0, f1, k), u > 0.8 ? 0.05 : 0.3);
}
const empty = {
  blur: (t) => (t > EM.rise && t < EM.zero + 0.3 ? 4 : t > SH.loop.t0 + 0.2 ? 4 : 1),
  scene(t) {
    reset(); emptyCam(t);
    if (t < EM.zero + 0.1) {
      const w = Math.sin((t - SH.empty.t0) * 7.5), c = smooth(22.45, 22.75, t);
      let p = { ...POSES.stand, torsoX: 0.05, headX: 0.12, shX: [2.35, 2.35], shZ: [-0.75 - 0.22 * w, 0.75 + 0.22 * w], elX: [0.35, 0.35] };
      p = mixPose(p, { ...POSES.stand, headX: 0.06, headY: 0.55 * Math.sin((t - 22.45) * 3.2), shX: [0.25, 0.25], shZ: [-0.55, 0.55], elX: [0.9, 0.9] }, c); standAt(king, EK.x, EK.z, facing(EK.x, EK.z, -41, EK.z), p); eye(king, { smile: 0.6 * (1 - c), wide: 0.5 * c, brow: 0.6 });
    } else hookPeople(Math.min(-HOOK_TK, -HOOK_TK - (TL.duration - t)), t);
    if (t >= EM.zero + 0.1) { placeBall(-1); squad(t, KICK); patch.hero.visible = t > TL.duration - 1.0; }
    const h = clamp(camera.position.y / 30); N.stands.far.visible = N.boards[0].visible = camera.position.z > 2 || camera.position.y > 30; for (const i of [0, 1]) N.towers[i].sp.visible = camera.position.z > 0;
    lit(t, t < EM.zero + 0.1 ? lerp(EK.x, 0, h) : 0, t < EM.zero + 0.1 ? lerp(EK.z, 50, h) : lerp(96, 50, h), lerp(5, 62, Math.sqrt(h)), { wind: 8, opacity: 0.36 }, { on: t < EM.zero, box: [10, 2.2, 16], at: V(-31, 0.1, 60), speed: 8 });
  },
  over(t) {
    const q = pop(t, EM.zero, 0.22) * (1 - smooth(SH.loop.t0 + 0.75, SH.loop.t0 + 0.95, t)); if (q <= 0.01) return; const b = 1 + 0.04 * Math.sin((t - EM.zero) * 30) * Math.exp(-(t - EM.zero) * 6);
    const al = clamp(q * 1.2), z = Math.max(0.9, q) * b * (t < EM.zero + 0.25 ? q : 1); label(fx, '0', W / 2, 420, { size: 330, color: '#ff4040', scale: z, alpha: al }); label(fx, 'FANS', W / 2, 640, { size: 130, scale: z, alpha: al });
  },
};

// ---------------------------------------------------------------- frame
const SHOTS = { hook, rec, lib, oops, kick, wind, over, sorry, empty, loop: empty };
const SHUTTER = 0.45 / 30; // how long each frame is exposed, for motion blur
window.BLUR = Number(new URLSearchParams(location.search).get('blur') ?? 1); // ?blur=0 for quick previews
window.renderFrame = (t) => {
  const frame = Math.round(t * 30), sh = SHOT_LIST.find((s) => t >= s.t0 && t < s.t1) ?? SHOT_LIST.at(-1), X = SHOTS[sh.id];
  const n = window.BLUR ? X.blur?.(t) ?? 1 : 1;
  bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H); glc.style.visibility = n > 1 ? 'hidden' : 'visible';
  for (const w of N.towers) w.g.visible = w.sp.visible = true;
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? clamp(t + ((i + 1) / n - 1) * SHUTTER, sh.t0 + (i + 1) * 1e-4, sh.t1 - 1e-4) : t;
    X.scene(u); renderer.render(S, camera);
    if (n > 1) { bg.globalAlpha = 1 / (i + 1); bg.drawImage(glc, 0, 0); bg.globalAlpha = 1; }
  }
  vignette(0.38); X.over?.(t, frame); grain(frame, 0.045);
  for (const [t0, k] of [[SH.rec.t0, 0.3], [SH.oops.t0, 0.35], [SH.kick.t0, 0.3], [GK.windy, 0.25], [SH.wind.t0, 0.3], [WD.b, 0.2], [SH.over.t0, 0.25], [SH.sorry.t0, 0.35], [SO.b, 0.25], [SH.empty.t0, 0.3]]) if (t >= t0 && t < t0 + 0.12) { fx.fillStyle = `rgba(255,255,255,${k * (1 - (t - t0) / 0.12)})`; fx.fillRect(0, 0, W, H); }
  drawCaptions(t);
  return sh.id;
};
// the cover image: the first frame with a big title
window.renderCover = () => {
  const t = 0.13; window.BLUR = 0; renderFrame(t); fx.clearRect(0, 0, W, H); vignette(0.38);
  label(fx, 'HE SCORED FROM', W / 2, 225, { size: 88 }); label(fx, '96 METERS', W / 2, 375, { size: 172, color: '#ffd60a' }); grain(1, 0.045);
};
window.EVENTS = {
  cuts: SHOT_LIST.map((x) => x.t0), ids: ORDER, hook_kick: HOOK_TK, here: HERE, rec_in: SH.rec.t0, rec_bounce: REC.bounce, rec_net: REC.net, rec_stamp: REC.stamp,
  lib_land: LIB.land, lib_tip: LIB.tip, lib_down: LIB.down, lib_96: LIB.tall, gasp: OOPS.gasp, oops: OOPS.shrug + 0.12, kick_pill: GK.pill, kick2: GK.tk, windy: GK.windy,
  wind_in: SH.wind.t0, no_wind: WD.ghost, drop_in: WD.b, boing: WD.boing, over_in: SH.over.t0, jump: OV.over - 0.3, over: OV.over, net2: OV.net,
  party: SH.sorry.t0, talk: SO.b, sorry: SO.sorry, empty_in: SH.empty.t0, rise: EM.rise, zero: EM.zero, dive: SH.loop.t0, end: TL.duration,
};
window.PHYS = { windSpeed, T1, T2, upV, vb: VB.toArray(), calmZ: calmEnd.z, apex: Math.max(...A1.map((s) => s.p.y)), overY: FL.at(T_OVER).p.y, T_OVER, tHit: FL.tHit };
window.TIMELINE = TL; window.READY = true;
