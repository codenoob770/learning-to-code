// "Before I finish this sentence, this guy is gonna score a goal." Damian Mori's 3.69 s goal, 6 December 1995: a 3D explainer
// short, rendered frame by frame. The opening runs in real time: video time = match time, and the ball crosses the line at 3.69.
// Uses the sculpted players in ../../soccer-short/scene/athlete.js and the sunny stadium in summer.js.
// Kits, faces and the stadium are stand-ins; the scenes are illustrations, not footage.
import * as THREE from 'three';
import { RoomEnvironment } from '/soccer-short/node_modules/three/examples/jsm/environments/RoomEnvironment.js';
import { makeBall, makeGoal, applyPose, mixPose, POSES, runPose, kickPose, faceAngle, rng } from '/soccer-short/scene/world.js';
import { makeAthlete, setFace, WIND } from '/soccer-short/scene/athlete.js';
import { makeSummer, grassPatch, PITCH, MID } from '../scene/summer.js';
import { makeStopwatch, makeScoreboard, makeWhistle, makeWristwatch } from '../scene/props.js';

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
const TL = await (await fetch('./timeline.json')).json();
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
const N = makeSummer(renderer), S = N.S;
S.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; S.environmentIntensity = 0.3;
const goal = makeGoal(), goalN = makeGoal(); goalN.position.z = PITCH; goalN.rotation.y = Math.PI; S.add(goal, goalN); // z = 0: the net he scored in
const ball = makeBall(renderer); S.add(ball);
const patch = { spot: grassPatch(0.35, 51.6, 3.4, 3.8, 95000, 1) };
for (const p of Object.values(patch)) S.add(p);
const watchA = makeStopwatch(renderer, 0xffb800), watchB = makeStopwatch(renderer, 0x2f7fe0), board = makeScoreboard(renderer); S.add(watchA, watchB, board);

const CITY = { base: '#f7f6f2', stripes: '#17181d', stripeGap: 0.105, stripeW: 0.05, trim: '#17181d', numColor: '#ffd21f', numStroke: '#17181d', crest: '#ffd21f' };
const UNITED = { base: '#d3132a', trim: '#ffffff', numColor: '#ffffff' };
const mori = makeAthlete(renderer, { kit: { ...CITY, number: 9, name: 'MORI' }, shorts: 0x17181d, socks: 0x17181d, boots: 0xf4f4f4, skin: 0xf0b088, hair: 0x2a1910, hairStyle: 'short', iris: 0x6b4526 });
const mate = makeAthlete(renderer, { kit: { ...CITY, number: 10 }, shorts: 0x17181d, socks: 0x17181d, boots: 0x2f7bff, skin: 0xf4b890, hair: 0xb9783a, hairStyle: 'swept', iris: 0x3f7a55 });
const keeper = makeAthlete(renderer, { long: true, kit: { base: '#ff8420', panel: '#e65f0c', trim: '#7a2c00', number: 1 }, shorts: 0x2a2a30, socks: 0xff8420, gloves: 0xf7f7f7, boots: 0x222222, skin: 0xf4b48c, hair: 0x6e3b18, hairStyle: 'curly', iris: 0x3f7a9a });
const bolt = makeAthlete(renderer, { kit: { base: '#ffd21f', panel: '#1ca24a', trim: '#14161c', name: 'BOLT', chest: 'BOLT', numColor: '#14161c', crest: '#ffd21f' }, shorts: 0x1ca24a, socks: 0xffffff, boots: 0xffa21a, skin: 0x6a3f20, hair: 0x0a0908, hairStyle: 'fade', iris: 0x4a2c14, scale: 1.06 });
const ref = makeAthlete(renderer, { kit: { base: '#1b1c22', trim: '#ffd21f', numColor: '#ffd21f', crest: '#ffd21f' }, shorts: 0x1b1c22, socks: 0x1b1c22, boots: 0x111111, skin: 0xefa97e, hair: 0x9a958e, hairStyle: 'swept', iris: 0x4a6f9a });
const LOOKS = [
  { skin: 0x7a4a2a, hair: 0x0c0a09, hairStyle: 'curly', iris: 0x3a2210 }, { skin: 0xf0ab80, hair: 0x7a3d17, hairStyle: 'messy', iris: 0x4f7f5a },
  { skin: 0xc68a5c, hair: 0x120d0a, hairStyle: 'short', iris: 0x3a2210 }, { skin: 0xe6a273, hair: 0x18120d, hairStyle: 'swept', iris: 0x5b3a1c }, { skin: 0x5a3418, hair: 0x0a0908, hairStyle: 'fade', iris: 0x2e1a0c },
];
const city = LOOKS.slice(0, 3).map((l, i) => makeAthlete(renderer, { ...l, kit: { ...CITY, number: [7, 4, 6][i] }, shorts: 0x17181d, socks: 0x17181d, boots: [0xffe14a, 0xf2f2f2, 0xff3b6b][i] }));
const reds = LOOKS.map((l, i) => makeAthlete(renderer, { ...LOOKS[(i + 2) % 5], kit: { ...UNITED, number: [5, 8, 11, 3, 2][i] }, shorts: 0xffffff, socks: 0xd3132a, boots: 0x222222, quality: 2 }));
const PEOPLE = [mori, mate, keeper, bolt, ref, ...city, ...reds];
for (const h of PEOPLE) S.add(h.holder);
const whistle = makeWhistle(), wrist = makeWristwatch(); ref.head.add(whistle); ref.elL.add(wrist); wrist.position.set(0, -0.232, 0);
const camera = new THREE.PerspectiveCamera(60, W / H, 0.05, 900);

// ---------------------------------------------------------------- the goal, in match time: 0 = kick-off, TK = the shot, TG = over the line
const TK = 0.62, TG = 3.69, KD = 0.0125;                           // KD: air drag
const SPOT = V(0, BALL_R, MID), PK = V(0.7, BALL_R, MID - 0.95), AIM = V(0.35, 2.12, 0);
function fly(p0, v0, dt = 1 / 600, tmax = 6) {
  const p = p0.clone(), v = v0.clone(), out = [{ t: 0, p: p.clone(), v: v.clone() }];
  for (let t = dt; t < tmax; t += dt) {
    const s = v.length(); v.x -= KD * s * v.x * dt; v.y -= (9.81 + KD * s * v.y) * dt; v.z -= KD * s * v.z * dt;
    p.addScaledVector(v, dt); out.push({ t, p: p.clone(), v: v.clone() });
    if (p.z <= 0) break;
  }
  return out;
}
const sample = (A, t) => { const dt = A[1].t, i = clamp(Math.floor(t / dt), 0, A.length - 2), f = clamp(t / dt - i); return A[i].p.clone().lerp(A[i + 1].p, f); };
const bisect = (f, a, b) => { let fa = f(a); for (let i = 0; i < 40; i++) { const m = (a + b) / 2, fm = f(m); if (fa * fm <= 0) b = m; else { a = m; fa = fm; } } return (a + b) / 2; };
const flat = V(AIM.x - PK.x, 0, AIM.z - PK.z).normalize();
const launch = (el, sp) => flat.clone().multiplyScalar(Math.cos(el) * sp).add(V(0, Math.sin(el) * sp, 0));
const speedFor = (el) => bisect((sp) => fly(PK, launch(el, sp)).at(-1).t - (TG - TK), 17, 60);          // the speed that takes exactly 3.07 s...
const EL = bisect((el) => fly(PK, launch(el, speedFor(el))).at(-1).p.y - AIM.y, 0.3, 0.95), VK = speedFor(EL); // ...and the angle that drops it under the bar
const V0 = launch(EL, VK), AIR = fly(PK, V0), PG = AIR.at(-1).p, VG = AIR.at(-1).v;
const FL = (() => {
  let tHit = 0; for (let k = 0; k < 800; k++) { const p = PG.clone().addScaledVector(VG, k * 0.001); if (p.z <= goal.userData.backZ(Math.max(BALL_R, p.y)) + BALL_R || p.y < BALL_R) { tHit = k * 0.001; break; } }
  const pHit = PG.clone().addScaledVector(VG, tHit), out = V(VG.x, 0, VG.z).normalize(), sp = VG.length(), B = 0.7; pHit.y = Math.max(BALL_R, pHit.y);
  return {
    tHit: TG + tHit, out,
    at(t) {
      if (t <= 0) return { p: SPOT.clone() };
      if (t <= TK) { const u = t / TK; return { p: vlerp(SPOT, PK, u * (1.25 - 0.25 * u)) }; }
      if (t <= TG) return { p: sample(AIR, t - TK) };
      if (t <= TG + tHit) { const p = PG.clone().addScaledVector(VG, t - TG); p.y = Math.max(BALL_R, p.y); return { p }; }
      const u = t - TG - tHit, push = B * (1 - Math.exp(-u * sp / B)), o = push * (0.3 + 0.7 * (u > 0.12 ? Math.exp(-(u - 0.12) / 0.5) : 1));
      const p = V(pHit.x + out.x * o, Math.max(BALL_R, pHit.y - 4.9 * Math.max(0, u - 0.07) ** 2), pHit.z + out.z * o);
      return { p, bulge: o, c: V(p.x - out.x * (o + 0.08), p.y, p.z - out.z * (o + 0.08)) };
    },
  };
})();
function placeBall(t, o = {}) {
  const s = FL.at(t), p = o.p ?? s.p;
  ball.visible = true; ball.position.copy(p); ball.scale.setScalar(o.scale ?? 1); if (o.scale) ball.position.y = Math.max(ball.position.y, BALL_R * o.scale);
  const spin = t < 0 ? 0 : t < TK ? -9 * t : -9 * TK + 24 * Math.min(t - TK, FL.tHit - TK);
  ball.userData.mesh.quaternion.setFromAxisAngle(V(1, 0.15, 0).normalize(), spin);
  goal.userData.setBulge(s.bulge ? s.c : null, s.bulge ?? 0, FL.out);
  return s.p;
}
const RIG = kickerRig(mori, V0, PK.toArray(), 0.12), TAP = kickerRig(mate, PK.clone().sub(SPOT), SPOT.toArray(), -0.35);
// Damian and his team-mate at the kick-off; s = match time (below 0 they wait for the whistle)
function kickoffPair(s) {
  const run = poseKicker(RIG, s - TK, 0.78, 3.6), ready = { ...POSES.stand, torsoX: -0.14, hipX: [0.25, -0.12], knee: [-0.35, -0.3], shX: [-0.15, 0.3], elX: [0.7, 0.8] };
  if (s < -0.18) applyPose(mori, mixPose(ready, run, smooth(-0.42, -0.18, s)));
  mate.holder.visible = true; mate.holder.rotation.set(0, 0, 0); mate.root.rotation.set(0, TAP.theta, 0); mate.holder.position.copy(TAP.plant).addScaledVector(TAP.fwd, 0.165 + 0.25 * smooth(0, 0.7, s));
  const ph = 0.55 + (s < 0 ? Math.max(s, -0.22) / 0.42 : s / 0.42), k = mixPose(POSES.stand, kickPose(clamp(ph)), 0.55 * smooth(-0.3, -0.05, s) * (1 - smooth(0.2, 0.7, s)));
  if (s > 0.3) lookAt(mate, k, V(0.5, 0, 0), smooth(0.3, 0.8, s)); applyPose(mate, k);
}
// Usain Bolt, metres after s seconds (his 9.58 s world record: 10 m in 1.89 s, 20 m in 2.89 s, 40 m in 4.64 s)
const boltAt = (() => { const m = monotone([0.146, 1.0, 1.89, 2.89, 3.78, 4.64], [0, 3.35, 10, 20, 30, 40]); return (s) => (s <= 0.146 ? 0 : m(s)); })();
function sprintPose(ph, k = 1) { // big, upright strides
  const s = Math.sin(ph), sL = -s, c = Math.cos(ph), cL = -c;
  return { hipX: [1.05 * sL * k + 0.12, 1.05 * s * k + 0.12], knee: [-0.18 - 1.55 * Math.max(0, cL) * k, -0.18 - 1.55 * Math.max(0, c) * k], torsoX: lerp(-0.95, -0.14, k), headX: lerp(0.75, 0.08, k), shX: [-1.0 * sL * k + 0.1, -1.0 * s * k + 0.1], shZ: [-0.14, 0.14], elX: [1.55, 1.55], lift: 0.09 * Math.abs(s), torsoY: 0.1 * s };
}
const SET = { hipX: [1.35, 0.35], knee: [-1.65, -1.0], torsoX: -1.25, headX: 0.75, shX: [1.45, 1.45], shZ: [-0.16, 0.16], elX: [0.05, 0.05] }; // "on your marks..."

// the goalie: strolling way off his line, then "uh oh", then running back, a jump, and into his own net. s = match time
const KZ = 15.5;
const IDLE = (t) => ({ ...POSES.stand, hipZ: [-0.1, 0.1], headY: 0.45 * Math.sin(t * 1.7), headX: 0.05, shX: [0.75 + 0.06 * Math.sin(t * 11), 0.75 - 0.06 * Math.sin(t * 11)], shZ: [0.36, -0.36], elX: [1.45, 1.45], torsoX: 0.03 });
function keeperRun(s, t) {
  const run0 = 1.35, jump = 3.38, z = s < run0 ? KZ : KZ - 1.9 * Math.min(0.4, s - run0) - 6.9 * clamp(s - run0 - 0.4, 0, jump - run0 - 0.4), turn = smooth(run0 - 0.12, run0 + 0.22, s);
  keeper.holder.visible = true; keeper.root.rotation.set(0, Math.PI * (1 - turn), 0); keeper.holder.rotation.set(0, 0, 0);
  const up = clamp((FL.at(s).p.y - 1.7) * 0.09, 0, 0.75);
  let p = mixPose(IDLE(t), { ...POSES.keeper, headX: 0.55, torsoX: -0.05, shX: [0.9, 0.9], shZ: [-0.7, 0.7] }, smooth(0.85, 1.08, s));
  p = mixPose(p, { ...runPose(s * 15), headX: 0.25 + up, torsoX: -0.16, shX: [0.9 * Math.sin(s * 15), -0.9 * Math.sin(s * 15)], elX: [1.2, 1.2] }, smooth(run0 - 0.1, run0 + 0.15, s));
  const j = s - jump, air = 0.52, zz = z - 4.6 * Math.max(0, Math.min(j, air)) * 0.75 - 0.7 * (1 - Math.exp(-Math.max(0, j - air) * 5)) * 0.6;
  let y = 0;
  if (j > 0) {
    p = mixPose(p, { hipX: [-0.35, 0.3], knee: [-0.9, -0.5], torsoX: 0.12, headX: 0.6, shX: [2.95, 2.75], shZ: [-0.12, 0.12], elX: [0.1, 0.1] }, smooth(0, 0.12, j));
    const fall = smooth(0.2, air, j); p = mixPose(p, { hipX: [-0.1, 0.12], knee: [-0.35, -0.1], torsoX: 0.12, headX: 0.7, shX: [2.7, 2.7], shZ: [-0.3, 0.3], elX: [0.25, 0.25] }, fall);
    y = Math.max(0, 2.7 * Math.min(j, air) - 0.5 * 9.81 * Math.min(j, air) ** 2) * (1 - fall) + 0.13 * fall; keeper.holder.rotation.x = -1.5 * fall;
  }
  keeper.holder.position.set(lerp(-0.2, 0.05, smooth(run0, jump, s)), y, zz + (j > 0.2 ? 0.55 * smooth(0.2, air, j) : 0));
  if (j <= 0) p.ground = undefined;
  applyPose(keeper, p);
  const w = smooth(0.85, 1.1, s); setFace(keeper, { pucker: w > 0.5 ? 0 : 0.8, smile: lerp(0.3, -0.3, w), wide: 0.6 * w, open: 0.8 * w, brow: lerp(0.4, 1, w), sad: 0.7 * w, eyeY: -0.35 * w });
}

// ---------------------------------------------------------------- staging
const confR = rng(55), CONF = Array.from({ length: 120 }, () => [confR(), confR(), confR(), confR()]);
function confetti(u, cx, cy) { if (u <= 0 || u > 1.6) return; fx.save(); CONF.forEach(([a, b, c, d], i) => { const an = -Math.PI / 2 + (a - 0.5) * 3.6, sp = 500 + 1300 * b, k = 1 - Math.exp(-u * 3.2), x = cx + Math.cos(an) * sp * k * 0.45, y = cy + Math.sin(an) * sp * k * 0.45 + 620 * u * u; fx.save(); fx.globalAlpha = clamp((1.5 - u) * 2.5); fx.translate(x, y); fx.rotate(u * (6 + 9 * c) + d * 7); fx.scale(1, Math.cos(u * 14 * (0.5 + c) + d * 6)); fx.fillStyle = ['#ffd60a', '#ffffff', '#ff5a3c', '#2f9bff'][i % 4]; fx.fillRect(-10, -7, 20 + 8 * c, 14); fx.restore(); }); fx.restore(); }
function puff(i, p, size, op, color = 0xffffff) { const s = N.puffs[i]; s.visible = op > 0.004; s.position.copy(p); s.scale.setScalar(size); s.material.opacity = op; s.material.color.set(color); }
function dust(i0, n, u, c, r0, size) { if (u <= 0 || u > 1.3) return; const r = rng(i0 + 3); for (let i = 0; i < n; i++) { const a = r() * 7, k = 1 - Math.exp(-u * 3.5); puff(i0 + i, V(c.x + Math.cos(a) * (r0 + 2.4 * k), 0.15 + 1.1 * k * r(), c.z + Math.sin(a) * (0.4 + 1.6 * k)), size * (0.5 + 1.1 * k), 0.5 * (1 - smooth(0.05, 1.1, u)), 0xe9e2c4); } }
const FIELD_R = [[-5.2, 41.6], [6.6, 40.4], [-13, 37], [12.5, 33], [1.6, 28]], FIELD_C = [[-10, 55], [9.5, 56.5], [-4, 66]];
function reset() {
  for (const h of PEOPLE) { h.holder.visible = false; h.holder.scale.setScalar(1); }
  for (const p of Object.values(patch)) p.visible = false;
  for (const p of N.puffs) p.visible = false;
  for (const k of Object.values(N.stands)) k.visible = true;
  for (const b of N.boards) b.visible = true;
  watchA.visible = watchB.visible = board.visible = ball.visible = false; ball.scale.setScalar(1);
  goal.visible = goalN.visible = true; goal.userData.setBulge(null, 0, V(0, 0, -1));
}
function squad(t, look = null, o = {}) { // everyone else
  const one = (h, [x, z], i, own) => {
    const p = { ...POSES.stand, shZ: [-0.2, 0.2], torsoX: -0.06 - 0.03 * Math.sin(t * 2 + i), hipX: [0.12, -0.05], knee: [-0.2, -0.15] }, yaw = look ? facing(x, z, look.x, look.z) : own;
    if (look) p.headX = clamp(look.y * 0.05, 0, 0.5);
    standAt(h, x, z, yaw, p);
  };
  if (o.city !== false) city.forEach((h, i) => one(h, FIELD_C[i], i, 0)); if (o.reds !== false) reds.forEach((h, i) => one(h, FIELD_R[i], i + 5, Math.PI));
}
function lit(t, x, z, r, joy = 0.06) { N.focus(x, z, r); N.setFlags(t * 0.45, 0.55); N.joy.t.value = t; N.joy.k.value = joy; N.sky.position.copy(camera.position); WIND.t.value = t; WIND.k.value = 0.25; }

// ---------------------------------------------------------------- extra 2D bits
function dotted(pts, o = {}) {
  const P = pts.map(project).filter((p) => !p.behind); if (P.length < 2) return;
  fx.save(); fx.lineCap = 'round'; fx.lineJoin = 'round'; fx.globalAlpha = o.alpha ?? 1; if (o.dash) fx.setLineDash(o.dash); fx.lineDashOffset = o.off ?? 0;
  for (const [c, w] of [['rgba(0,0,0,0.65)', (o.width ?? 9) + 8], [o.color ?? '#ffd60a', o.width ?? 9]]) { fx.strokeStyle = c; fx.lineWidth = w; fx.beginPath(); P.forEach((p, i) => (i ? fx.lineTo(p.x, p.y) : fx.moveTo(p.x, p.y))); fx.stroke(); }
  fx.restore();
}
function tapered(pts, o = {}) {
  const P = pts.map(project); fx.save(); fx.lineCap = 'round'; fx.strokeStyle = o.color ?? '#fff';
  for (let i = 1; i < P.length; i++) { if (P[i].behind || P[i - 1].behind) continue; const f = i / P.length; fx.globalAlpha = (o.alpha ?? 0.7) * f; fx.lineWidth = Math.max(0.5, (o.width ?? 10) * f); fx.beginPath(); fx.moveTo(P[i - 1].x, P[i - 1].y); fx.lineTo(P[i].x, P[i].y); fx.stroke(); }
  fx.restore();
}
function trail(s, len = 0.35, o = {}) { const pts = []; for (let i = 0; i <= 16; i++) pts.push(FL.at(Math.max(TK, s - len + len * i / 16)).p); tapered(pts, { width: 16, alpha: 0.75, ...o }); }
function bubble(text, x, y, s, o = {}) {
  if (s <= 0.01) return; const size = o.size ?? 84;
  fx.save(); fx.translate(x, y); fx.scale(s, s); fx.rotate(o.rot ?? 0); fx.font = `900 ${size}px InterB, sans-serif`;
  const w = fx.measureText(text).width + size * 1.0, h = size * 1.75, dx = (o.tx ?? x) - x, dy = (o.ty ?? y + 200) - y;
  const path = () => { fx.beginPath(); fx.roundRect(-w / 2, -h / 2, w, h, h * 0.42); }, tail = () => { const a = clamp(dx * 0.35, -w * 0.3, w * 0.3); fx.beginPath(); fx.moveTo(a - 34, h / 2 - 12); fx.lineTo(dx, dy); fx.lineTo(a + 34, h / 2 - 12); fx.closePath(); };
  fx.shadowColor = 'rgba(0,0,0,0.45)'; fx.shadowBlur = 24; fx.shadowOffsetY = 8; fx.lineJoin = 'round'; fx.strokeStyle = '#0b1120'; fx.lineWidth = 16; path(); fx.stroke(); tail(); fx.stroke(); fx.shadowColor = 'transparent'; fx.fillStyle = '#fff'; path(); fx.fill(); tail(); fx.fill();
  fx.fillStyle = o.color ?? '#0b1120'; fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.fillText(text, 0, size * 0.05); fx.restore();
}
// the clock: every digit has its own fixed spot, so nothing wobbles while it runs
function clock(s, x, y, size, o = {}) {
  const k = o.scale ?? 1; if (k <= 0.01) return;
  const txt = s.toFixed(2), cw = size * 0.66, w = (d) => (d === '.' ? size * 0.32 : cw), tw = [...txt].reduce((a, d) => a + w(d), 0), bw = tw + size * 0.75, bh = size * 1.32, col = o.done ? '#ffd60a' : '#ffffff';
  fx.save(); fx.translate(x, y); fx.scale(k, k); fx.shadowColor = 'rgba(0,0,0,0.45)'; fx.shadowBlur = 26; fx.shadowOffsetY = 8; fx.fillStyle = 'rgba(10,14,26,0.88)'; fx.beginPath(); fx.roundRect(-bw / 2, -bh / 2, bw, bh, size * 0.3); fx.fill(); fx.shadowColor = 'transparent'; fx.strokeStyle = col; fx.lineWidth = size * 0.045; fx.stroke();
  fx.font = `900 ${size}px InterB, sans-serif`; fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.fillStyle = col; let cx = -tw / 2;
  for (const d of txt) { fx.fillText(d, cx + w(d) / 2, size * 0.05); cx += w(d); }
  fx.restore();
}

// ================================================================= 1. HOOK: the whole goal in real time (t = match time)
const HOOK_CAM = [V(2.0, 1.5, 58.1), V(0.42, 1.28, 50.2), 50]; // frame 0; the last shot flies back to exactly this
const hook = {
  blur: (t) => (t < TK - 0.12 ? 2 : 5),
  scene(t) {
    reset(); kickoffPair(t); setFace(mori, { brow: -0.6, smile: 0.2 }); const p = placeBall(t); keeperRun(t, t); squad(t, t > 0.5 ? p : null); patch.spot.visible = t < 1.4;
    // the camera chases the ball: it trails a smoothed copy of it, so the start is soft and the middle is a rush
    let z = 0, y = 0, x = 0; for (let i = 0; i < 12; i++) { const q = FL.at(Math.min(TG, t - i * 0.032)).p; z += q.z / 12; y += q.y / 12; x += q.x / 12; }
    const [P0, L0, F0] = HOOK_CAM, go = smooth(0.35, 1.15, t), end = smooth(2.75, 3.62, t);
    const chase = V(x + 1.1, 1.5 + y * 0.42, z + 7.2), land = V(1.7, 2.3, 11.5), P = vlerp(vlerp(P0, chase, go), land, end); P.z = Math.max(P.z, 11.5);
    const el = (q) => Math.atan2(q.y - P.y, P.z - q.z), eb = el(p), eg = el(V(0, 1, Math.min(KZ, 6))), e = lerp(lerp(eb, eg, 0.52), el(V(0, 1.25, 0)), smooth(3.35, 3.75, t)), D = P.z + 1; // aim between the ball and the goalie
    const L = vlerp(L0, V(lerp(p.x, 0.2, 0.5), P.y + Math.tan(e) * D, -1), go);
    cam(P, L, lerp(F0, 60, go) - 14 * smooth(3.2, 3.8, t), 0.05); shake(t, TK, 0.02); if (t > FL.tHit) shake(t, FL.tHit, 0.025);
    const k = smooth(0.4, 1.4, t); lit(t, lerp(0.8, p.x, k), lerp(52, Math.max(7, p.z - 5), k), lerp(5, 13, k), 0.06 + 0.94 * smooth(3.45, 3.9, t));
  },
  over(t) {
    if (t > TK + 0.02) trail(t, 0.32, { width: 14 });
    const done = t >= TG, b = done ? 1 + 0.16 * Math.exp(-(t - TG) * 8) : 1; clock(Math.min(TG, t), W / 2, 235, 168, { done, scale: b });
    const q = 1 - smooth(TK - 0.1, TK + 0.08, t); if (q > 0.01) { const h = project(mori.holder.position.clone().add(V(0, 2.12, 0))); label(fx, 'THIS GUY', h.x, h.y - 128, { size: 84, color: '#ffd60a', scale: q, alpha: q }); arrow(fx, h.x, h.y - 85, h.x, h.y - 12, { color: '#ffd60a', width: 17, alpha: q }); }
    if (done) { const u = (t - TG) / 0.45; if (u < 1) { const c = project(FL.at(t).p); ring(fx, c.x, c.y, 60 + 460 * easeOut3(u), { alpha: 0.85 * (1 - u), width: 13, color: '#ffd60a' }); } label(fx, 'GOAL!', W / 2, 520, { size: 230, color: '#ffd60a', scale: pop(t, TG + 0.02, 0.16), rot: -0.05 }); }
  },
};

// ================================================================= 2. RECORD: the same goal from behind the net, then the party
const REC = { party: wordT('rec', 'the') - 0.06, stamp: wordT('rec', 'world') - 0.03 };
const recMap = monotone([SH.rec.t0, SH.rec.t0 + 0.62, REC.party], [TG - 0.42, TG + 0.06, TG + 0.62]);
const partyRun = (t, z0, z) => { mori.holder.visible = true; mori.holder.rotation.set(0, 0, 0); mori.holder.position.set(0.12 * Math.sin(t * 3), 0, z); mori.root.rotation.set(0, 0.1 * Math.sin(t * 3 + 0.5), 0.13 * Math.sin(t * 3)); applyPose(mori, { ...runPose(t * 13), torsoX: -0.12, headX: 0.12, shX: [0.05, 0.05], shZ: [-1.42, 1.42], elX: [0.06, 0.06] }); setFace(mori, { open: 0.9, smile: 1, brow: 0.7, wide: 0 }); };
const rec = {
  blur: (t) => (t < REC.party ? 3 : 4),
  scene(t) {
    reset();
    if (t < REC.party) {
      const s = recMap(t); placeBall(s); keeperRun(s, s); squad(t, FL.at(s).p, { city: false }); standAt(mori, 0.9, 49, 0, { ...POSES.stand, shX: [2.7, 2.7], shZ: [-0.4, 0.4] });
      const k = smooth(SH.rec.t0, REC.party, t); cam(vlerp(V(-0.95, 0.75, -4.9), V(-0.5, 0.85, -4.15), k), vlerp(V(0.12, 1.15, 0), V(0.12, 0.28, 0), k), lerp(50, 45, k)); shake(t, SH.rec.t0 + 0.65, 0.025);
      lit(t, 0, 2.5, 8, 1);
    } else {
      const z = 33 - 6.2 * (t - REC.party); partyRun(t, 33, z); city.forEach((h, i) => { const [x, d] = [[-1.25, 1.7], [1.2, 1.3], [0.1, 3.0]][i]; h.holder.visible = true; h.holder.rotation.set(0, 0, 0); h.holder.position.set(x, 0, z + d); h.root.rotation.set(0, 0, 0); applyPose(h, { ...runPose(t * 12.5 + 1.7 * i), shX: [2.6 + 0.3 * Math.sin(t * 9 + i), i % 2 ? 2.7 : 0.6], shZ: [-0.35, 0.35], elX: [0.3, 0.4] }); setFace(h, { open: 0.8, smile: 1, brow: 0.6 }); });
      const k = smooth(REC.party, SH.rec.t1, t); cam(V(0.55 - 0.3 * k, 0.95, z - lerp(4.3, 3.5, k)), V(0, 1.45, z), 50); lit(t, 0, z, 6, 1);
    }
  },
  over(t) {
    const b = 1 + 0.03 * Math.sin((t - SH.rec.t0) * 40) * Math.exp(-(t - SH.rec.t0) * 5); clock(TG, W / 2, 245, 210, { done: true, scale: b * lerp(0.8, 1, pop(t, SH.rec.t0, 0.2)) });
    const q = pop(t, SH.rec.t0 + 0.75, 0.2); if (q > 0) label(fx, 'SECONDS', W / 2, 455, { size: 92, scale: q });
    if (t >= REC.party) { confetti(t - REC.party, W / 2, 700); stamp('WORLD\nRECORD', W / 2, 1520, t, REC.stamp, { size: 128, color: '#c98a00', rot: -0.07 }); }
  },
};

// ================================================================= 3. USAIN BOLT against the ball
const BO = { go: SH.bolt.t0 + 0.42, sky: wordT('bolt', 'cant') - 0.06, stop: wordT('bolt', '30meters') - 0.02 };
const boMap = monotone([SH.bolt.t0, BO.go, BO.sky], [-0.42, 0, 1.55]), boMap2 = monotone([BO.sky, BO.stop], [1.45, TG]), BX = -3.4;
const boltStride = (s) => { const m = boltAt(s); return 2 * Math.PI * m / (2.1 + 2.6 * smooth(0, 22, m)); };
function boltScene(s, x) { const m = boltAt(s), k = smooth(0.1, 1.5, s), p = mixPose(SET, sprintPose(boltStride(s) + 1.2, lerp(0.55, 1, k)), smooth(0.12, 0.36, s)); bolt.holder.visible = true; bolt.holder.rotation.set(0, 0, 0); bolt.holder.position.set(x, 0, MID - m - 0.2); bolt.root.rotation.set(0, 0, 0); applyPose(bolt, p); return m; }
const boBall = (s) => { const p = FL.at(TK + Math.max(0, s) * (TG - TK) / TG).p.clone(); p.x += 2.2; return p; };
const boltShot = {
  blur: (t) => (t < BO.sky ? 5 : t < BO.stop ? 3 : 1),
  scene(t) {
    reset();
    if (t < BO.sky) {
      const s = boMap(t), m = boltScene(s, -0.45); placeBall(s < 0 ? -1 : TK + s, { p: s < 0 ? V(0.42, BALL_R, MID - 0.3) : boBall(s).add(V(-2.48, 0, 0)) }); patch.spot.visible = s < 0.6;
      setFace(bolt, { smile: lerp(0.5, 1, smooth(0.3, 0.9, s)), open: 0.35 * smooth(0.5, 1, s), brow: lerp(-0.5, 0.4, smooth(0.4, 0.9, s)), eyeY: s < 0.2 ? -0.5 : 0 });
      const z = MID - m, k = smooth(0.1, 1.3, s); cam(V(lerp(0.35, 0.3, k), lerp(0.5, 0.95, k), z - lerp(3.0, 3.5, k)), V(lerp(-0.12, -0.38, k), lerp(0.62, 1.22, k), z), lerp(52, 46, k)); lit(t, -0.3, z, 4.5, 0.25);
    } else {
      const s = t < BO.stop ? boMap2(t) : TG, m = boltScene(s, BX); bolt.holder.scale.setScalar(3); // drawn 3x, so you can see him from up there
      setFace(bolt, { smile: 1 }); const b = boBall(s), p = V(b.x, b.y, b.z); placeBall(s >= TG ? TG + 0.2 + (t - BO.stop) : TK + s * (TG - TK) / TG, { scale: 5, p: s >= TG ? FL.at(FL.tHit + (t - BO.stop)).p : p });
      const k = smooth(BO.sky, BO.stop + 0.3, t); cam(vlerp(V(-0.6, 45, 66), V(-0.5, 43, 63), k), V(-0.5, 0, 25.5), 58, 1); N.stands.near.visible = false; lit(t, 0, 27, 36, s >= TG ? 1 : 0.25); shake(t, BO.stop, 0.012);
    }
  },
  over(t) {
    const q = pop(t, wordT('bolt', 'usainbolt') - 0.08, 0.2) * (1 - smooth(BO.sky - 0.1, BO.sky, t));
    if (t < BO.sky) { if (q > 0.01) { pill(fx, 'USAIN BOLT', W / 2, 455, { size: 80, scale: q, color: '#ffd60a' }); label(fx, 'FASTEST MAN EVER', W / 2, 565, { size: 46, scale: q }); } clock(Math.max(0, boMap(t)), W / 2, 235, 140); return; }
    const s = t < BO.stop ? boMap2(t) : TG, m = Math.min(29, boltAt(s)), z1 = MID - m, bz = s >= TG ? 0 : boBall(s).z, xb = 3.3, xr = -5.6;
    // distance marks in Bolt's lane
    for (const d of [10, 20, 30]) { const hot = d === 30, A = project(V(BX - 1.4, 0.02, MID - d)), B = project(V(BX + 1.4, 0.02, MID - d)), hit = hot && t >= BO.stop; fx.save(); fx.lineCap = 'round'; for (const [c, w] of [['rgba(0,0,0,0.6)', 14], [hit ? '#ff4d3d' : '#ffffff', 7]]) { fx.strokeStyle = c; fx.lineWidth = w; fx.beginPath(); fx.moveTo(A.x, A.y); fx.lineTo(B.x, B.y); fx.stroke(); } fx.restore(); if (hot) label(fx, '30 m', B.x + 78, B.y - 2, { size: hit ? 58 : 44, color: hit ? '#ff4d3d' : '#fff' }); }
    const rule = (x, ze, txt, col, side, on) => { const A = project(V(x, 0.05, MID)), B = project(V(x, 0.05, ze)); fx.save(); fx.lineCap = 'butt'; for (const [c, w] of [['#000', 24], [col, 14]]) { fx.strokeStyle = c; fx.lineWidth = w; fx.beginPath(); fx.moveTo(A.x, A.y); fx.lineTo(B.x, B.y); for (const [p, h] of [[A, 38], [B, 30]]) { fx.moveTo(p.x - h, p.y); fx.lineTo(p.x + h, p.y); } fx.stroke(); } fx.restore(); const M = project(V(x, 0.05, lerp(MID, ze, 0.78))); label(fx, txt, clamp(M.x + side * 140, 150, W - 150), M.y, { size: 100 * (on ? 1.1 : 1), color: col, scale: on ? 1 + 0.12 * Math.exp(-(t - BO.stop) * 8) : 1 }); };
    rule(xr, z1, `${Math.round(m)} m`, '#8ff0cf', -1, t >= BO.stop); rule(xb, bz, `${Math.round((MID - bz) * 50 / MID)} m`, '#ffd60a', 1, t >= BO.stop);
    if (s < TG) { const pts = []; for (let i = 0; i <= 14; i++) pts.push(boBall(Math.max(0, s - 0.5 + 0.5 * i / 14))); tapered(pts, { width: 18 }); }
    if (t >= BO.stop) { const u = (t - BO.stop) / 0.45, c = project(V(0.4, 1.2, 0)); if (u < 1) ring(fx, c.x, c.y, 40 + 300 * easeOut3(u), { alpha: 0.85 * (1 - u), width: 11, color: '#ffd60a' }); label(fx, 'GOAL!', c.x + 40, c.y - 95, { size: 92, color: '#ffd60a', scale: pop(t, BO.stop, 0.18) }); }
    clock(s, W / 2, 215, 140, { done: s >= TG });
  },
};

// ================================================================= 4. HOW? He saw the goalie way off his line
const HOW = { see: wordT('how', 'he') + 0.02, fly: wordT('how', 'goalie') - 0.12, way: wordT('how', 'way') - 0.05 };
const FACE_P = V(0.95, 0, 53.1), KP = V(-0.2, 0, KZ);
const howCam = (t) => {
  const a = [V(0.6, 1.62, 51.35), V(1.02, 1.6, 53.1), 34], b = [V(1.75, 2.0, 21.8), V(-0.72, 0.95, 7), 50]; // a: his face; b: beside the goalie, looking back at his empty goal
  if (t < HOW.fly) { const k = smooth(SH.how.t0, HOW.fly, t); cam(vlerp(a[0], V(0.66, 1.62, 51.55), k), a[1], a[2]); return; }
  const u = smooth(HOW.fly, HOW.fly + 0.42, t), v = smooth(HOW.fly + 0.42, SH.how.t1, t), p0 = V(0.95, 1.7, 52.2);
  cam(vlerp(vlerp(p0, b[0], u), V(1.6, 1.95, 21.2), v), vlerp(V(-0.2, 1.1, KZ), b[1], u), lerp(34, b[2], u), 0.1);
};
const how = {
  blur: (t) => (t > HOW.fly - 0.02 && t < HOW.fly + 0.45 ? 5 : 1),
  scene(t) {
    reset(); squad(t, null, { city: false }); reds[0].holder.visible = reds[4].holder.visible = false; // out of the camera's way
    if (t < HOW.fly) {
      const s = smooth(HOW.see - 0.1, HOW.see + 0.12, t), g = smooth(HOW.see + 0.2, HOW.see + 0.38, t);
      // one hand over his eyes, like a pirate
      standAt(mori, FACE_P.x, FACE_P.z, 0.06, mixPose({ ...POSES.stand, headX: -0.05 }, { ...POSES.stand, torsoX: -0.1, headX: 0.08, headY: -0.04, shX: [0.05, 1.62], shZ: [-0.12, 0.5], elX: [0.2, 2.2] }, s));
      setFace(mori, { smile: lerp(0.1, 0.9, g), brow: lerp(0.5, -0.4, g), wide: lerp(0.4 * s, -0.1, g), eyeX: lerp(0.5 * Math.sin((t - SH.how.t0) * 14) * (1 - s), 0, s) }); patch.spot.visible = false;
    } else standAt(mori, FACE_P.x, FACE_P.z, 0);
    keeperRun(0, t); setFace(keeper, { pucker: 0.9, smile: 0.2, brow: 0.6 }); placeBall(-1); howCam(t);
    lit(t, t < HOW.fly + 0.1 ? 1 : -0.2, t < HOW.fly + 0.1 ? 52.8 : 11, t < HOW.fly + 0.1 ? 3.5 : 12, 0.06);
  },
  over(t) {
    if (t < HOW.fly) { const q = pop(t, SH.how.t0 + 0.05, 0.18) * (1 - smooth(HOW.see - 0.1, HOW.see, t)); if (q > 0.01) label(fx, 'HOW?!', W / 2, 330, { size: 190, color: '#ffd60a', scale: q, rot: -0.05 }); return; }
    if (t > HOW.way) {
      const A = V(0.95, 0.05, 0.2), k = smooth(HOW.way, HOW.way + 0.3, t), B = V(0.35, 0.05, KZ - 0.2); dotted([B, vlerp(B, A, k)], { width: 13, color: '#ff4d3d', dash: [2, 26] });
      const g = project(V(0, 2.44, 0)); label(fx, 'YOUR GOAL\nIS BACK THERE!', clamp(g.x, 320, W - 330), g.y - 165, { size: 66, scale: pop(t, HOW.way + 0.18, 0.2) }); if (t > HOW.way + 0.25) arrow(fx, clamp(g.x, 320, W - 330), g.y - 75, g.x, g.y - 12, { width: 14, color: '#ffffff' });
    }
    const h = project(V(-0.2, 1.95, KZ)); for (let i = 0; i < 3; i++) { const u = ((t * 1.1 + i / 3) % 1); label(fx, i % 2 ? '♪' : '♫', h.x + 95 + 60 * Math.sin(u * 5 + i * 2), h.y - 10 - 190 * u, { size: 74, alpha: Math.sin(Math.PI * u) * smooth(HOW.fly + 0.3, HOW.fly + 0.5, t), font: 'DejaVu Sans' }); }
  },
};

// ================================================================= 5. SHOT: tap... boom, from the middle of the field
const ST = { tap: wordT('shot', 'tapped') + 0.06, boom: wordT('shot', 'shot') + 0.08, wide: wordT('shot', 'from') + 0.02, mid: wordT('shot', 'middle') - 0.06 };
const stMap = monotone([SH.shot.t0, ST.tap, ST.boom - 0.12, ST.boom, ST.wide], [-0.34, 0, TK - 0.09, TK, TK + 0.075]), stMap2 = monotone([ST.wide, SH.shot.t1], [TK + 0.12, TK + 1.95]);
const shot = {
  blur: (t) => (t < ST.wide ? 3 : 2),
  scene(t) {
    reset();
    if (t < ST.wide) {
      const s = stMap(t); kickoffPair(s); placeBall(s); keeperRun(s, t); squad(t, null, { reds: false }); patch.spot.visible = true;
      setFace(mori, { brow: -0.7, smile: 0.3, open: 0.5 * smooth(TK - 0.1, TK, s) }); setFace(mate, { smile: 0.5, eyeX: 0.2, eyeY: 0.3 });
      const k = smooth(SH.shot.t0, ST.wide, t), z = smooth(ST.tap + 0.1, ST.boom, t); cam(vlerp(V(1.9, 0.42, 49.15), V(2.35, 0.5, 48.6), k), vlerp(V(0.12, 0.42, 52.4), V(0.72, 0.44, 52.0), z), 50); shake(t, ST.boom, 0.035); lit(t, 0.4, 51.8, 3.6, 0.1);
      const u = t - ST.boom; if (u > 0 && u < 0.6) { const r = rng(9); for (let i = 0; i < 9; i++) { const a = r() * 7; puff(i, V(PK.x + Math.cos(a) * 0.5 * u * 3, 0.08 + 0.7 * u * r(), PK.z + Math.sin(a) * 0.5 * u * 3), 0.2 + 0.9 * u, 0.32 * (1 - u / 0.6), 0xd8d2a0); } }
    } else {
      const s = stMap2(t); kickoffPair(s); placeBall(s, { scale: 5 }); keeperRun(s, t); squad(t, FL.at(s).p); N.stands.near.visible = false;
      const k = smooth(ST.wide, SH.shot.t1, t); cam(vlerp(V(31, 33, 90), V(29, 34, 86), k), vlerp(V(-1, 1, 38), V(-0.5, 2, 36), k), 56, 1); lit(t, 0, 28, 40, 0.3);
    }
  },
  over(t) {
    if (t < ST.wide) {
      const s = stMap(t), b = project(FL.at(s).p), q = pop(t, ST.tap, 0.16) * (1 - smooth(ST.tap + 0.42, ST.tap + 0.55, t)); if (q > 0.01) label(fx, 'TAP', b.x, 1500, { size: 150, scale: q, rot: -0.08 });
      if (t > ST.boom) { const u = (t - ST.boom) / 0.35, c = project(PK); trail(s, 0.08, { width: 26 }); if (u < 1) ring(fx, c.x, c.y, 50 + 420 * easeOut3(u), { alpha: 0.85 * (1 - u), width: 14, color: '#ffd60a' }); label(fx, 'BOOM!', W / 2, 1500, { size: 230, color: '#ffd60a', scale: pop(t, ST.boom, 0.14), rot: -0.06 }); }
      return;
    }
    const s = stMap2(t), pts = []; for (let i = 0; i <= 60; i++) pts.push(FL.at(lerp(TK, s, i / 60)).p); dotted(pts, { width: 13, color: '#ffd60a' });
    const c = [], k = smooth(ST.wide + 0.02, ST.wide + 0.3, t); for (let i = 0; i <= 70; i++) { const a = i / 70 * Math.PI * 2 * k; c.push(V(9.15 * Math.sin(a), 0.05, MID + 9.15 * Math.cos(a))); } dotted(c, { width: 11, color: '#ff4d3d' });
    const m = project(V(0, 0, MID)); const q = pop(t, ST.mid, 0.18); label(fx, 'FROM HERE!', Math.max(m.x + 20, 400), m.y - 265, { size: 112, color: '#ff4d3d', scale: q, stroke: '#ffffff' }); if (q > 0.5) arrow(fx, m.x + 10, m.y - 195, m.x + 4, m.y - 40, { color: '#ff4d3d', width: 18 });
  },
};

// ================================================================= 6. The referee cannot believe his watch
const OL = { drop: wordT('old', 'wasnt') - 0.05, look: wordT('old', 'even') - 0.02, cam: wordT('old', 'old') - 0.12 };
const RP = V(0, 0, 57);
const old = {
  scene(t) {
    reset(); const a = smooth(OL.drop, OL.drop + 0.12, t), b = smooth(OL.look - 0.1, OL.look + 0.16, t), c = smooth(OL.cam, OL.cam + 0.14, t);
    let p = { ...POSES.stand, headX: 0.02, shX: [0.05, 0.05] }; p = mixPose(p, { ...POSES.stand, torsoX: 0.05, headX: 0.1, shZ: [-0.35, 0.35], elX: [0.5, 0.5] }, a);
    p = mixPose(p, { ...POSES.stand, torsoX: -0.08, headX: lerp(-0.34, 0, c), headY: lerp(0.42, -0.02, c), shX: [1.12, 0.1], shZ: [0.12, 0.3], elX: [1.72, 0.3], elY: [0, 0] }, b);
    standAt(ref, RP.x, RP.z, 0.05, p); const fall = Math.max(0, t - OL.drop - 0.03); whistle.visible = fall < 0.7; whistle.position.set(0, 0.062 - 2.6 * fall * fall, -0.121 - 0.05 * fall); whistle.rotation.x = 5 * fall;
    const bl = Math.abs(t - OL.look + 0.02) < 0.05 || Math.abs(t - OL.cam - 0.02) < 0.05 ? 1 : 0;
    setFace(ref, { pucker: 0.7 * (1 - a), open: lerp(0.8 * a, 0.2, b) * (1 - c) + 0.8 * c, brow: lerp(0.1, 1, a), wide: 0.25 * a, smile: 0, sad: 0.3 * b, blink: bl, eyeY: 0.45 * b * (1 - c), eyeX: -0.35 * b * (1 - c) });
    wrist.rotation.y = Math.PI * 0.5; const k = smooth(SH.old.t0, SH.old.t1, t); cam(vlerp(V(0.35, 1.62, RP.z - 1.75), V(0.2, 1.6, RP.z - 1.38), k), V(-0.02, 1.55, RP.z), 42); lit(t, 0, RP.z, 3.2, 1);
  },
  over(t) {
    const q = pop(t, OL.look, 0.18); if (q > 0) { label(fx, 'GAME CLOCK', W / 2, 165, { size: 54, scale: q }); fx.save(); fx.translate(W / 2, 300); fx.scale(q, q); fx.fillStyle = 'rgba(10,14,26,0.9)'; fx.strokeStyle = '#ff5a3c'; fx.lineWidth = 8; fx.beginPath(); fx.roundRect(-250, -92, 500, 184, 44); fx.fill(); fx.stroke(); fx.font = '900 150px InterB, sans-serif'; fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.fillStyle = '#ff5a3c'; fx.fillText('0:03', 0, 8); fx.restore(); }
    const c = pop(t, OL.cam + 0.04, 0.16), h = project(V(0, 1.98, RP.z)); if (c > 0) label(fx, '?!', h.x + 330, h.y + 150, { size: 180, color: '#ffd60a', scale: c, rot: 0.14 });
  },
};

// ================================================================= 7. Two giant stopwatches: this goal against the fastest World Cup goal
const CU = { land: SH.cup.t0 + 0.24, go: SH.cup.t0 + 0.42, end: wordT('cup', 'goal') + 0.02 }, CZ = 70, WX = 2.42;
CU.rate = 10.8 / (CU.end - CU.go); CU.stop = CU.go + TG / CU.rate;
const cupT = (t) => clamp((t - CU.go) * CU.rate, 0, 10.8);
const cup = {
  blur: (t) => (t < CU.land + 0.05 ? 4 : 1),
  scene(t) {
    reset(); const s = cupT(t), y = t < CU.land ? 60 * (CU.land - t) : 0.18 * Math.abs(Math.sin((t - CU.land) * 17)) * Math.exp(-(t - CU.land) * 9);
    for (const [w, x, lim] of [[watchA, WX, TG], [watchB, -WX, 10.8]]) { w.visible = true; const done = s >= lim - 1e-6, u = t - (lim === TG ? CU.stop : CU.end), j = done ? Math.exp(-u * 6) * Math.sin(u * 60) * 0.035 : 0; w.position.set(x, y, CZ); w.rotation.set(0, 0, j); w.userData.set(Math.min(s, lim), done); }
    dust(0, 26, t - CU.land, V(WX, 0, CZ), 0.9, 2.2); dust(30, 26, t - CU.land, V(-WX, 0, CZ), 0.9, 2.2);
    const w = smooth(CU.stop + 0.25, CU.stop + 0.5, t), yawn = smooth(CU.stop + 0.75, CU.stop + 0.95, t) * (1 - smooth(CU.stop + 1.4, CU.stop + 1.55, t)), h = clamp((t - CU.stop) / 0.3), jump = h > 0 && h < 1 ? 0.45 * 4 * h * (1 - h) : 0;
    let p = { ...POSES.stand, headX: 0.35, headY: 0 }; p = mixPose(p, { ...POSES.stand, shX: [2.8, 2.8], shZ: [-0.35, 0.35], headX: 0.1 }, smooth(CU.stop - 0.02, CU.stop + 0.1, t)); // his watch stops: yes!
    p = mixPose(p, { ...POSES.stand, headX: 0.04, headY: -0.12, shX: [0.75, 0.75], shZ: [0.42, -0.42], elX: [1.85, 1.85], hipZ: [-0.08, 0.08], torsoZ: 0.04 * Math.sin(t * 5) }, w); p = mixPose(p, { ...POSES.stand, headX: 0.2, torsoX: 0.08, shX: [0.4, 2.15], shZ: [-0.2, 0.1], elX: [0.5, 1.95] }, yawn);
    if (t > CU.land + 0.02) { standAt(mori, 0.02, CZ - 8.4, 0, p); mori.holder.position.y = jump; }
    setFace(mori, { open: 0.7 * (1 - w) * smooth(CU.stop, CU.stop + 0.08, t) + 0.9 * yawn, smile: lerp(0.8, 0.15, w) * (1 - yawn), blink: yawn > 0.5 ? 1 : 0, brow: lerp(0.4, 0.8, yawn), eyeX: 0.6 * w * (1 - yawn) });
    const k = smooth(CU.land, SH.cup.t1, t); cam(vlerp(V(0.25, 2.5, CZ - 17.6), V(-0.1, 2.5, CZ - 16.9), k), V(0, 2.25, CZ), 46); shake(t, CU.land, 0.03); shake(t, CU.stop, 0.008); lit(t, 0, CZ - 3, 9, 0.3);
  },
  over(t) {
    const L = project(V(WX, 5.9, CZ)), Q = project(V(-WX, 5.9, CZ)), a = pop(t, CU.land + 0.05, 0.18), b = pop(t, CU.land + 0.12, 0.18);
    label(fx, 'THIS\nGOAL', L.x, L.y - 60, { size: 92, color: '#ffd60a', scale: a }); label(fx, 'WORLD\nCUP', Q.x, Q.y - 60, { size: 92, color: '#8fd0ff', scale: b });
    for (const [x, lim, at] of [[WX, '3.69 s', CU.stop], [-WX, '10.8 s', CU.end]]) { if (t < at) continue; const c = project(V(x, 2.3, CZ - 0.4)), u = (t - at) / 0.4; if (u < 1) ring(fx, c.x, c.y, 180 + 220 * easeOut3(u), { alpha: 0.8 * (1 - u), width: 12, color: '#ffd60a' }); }
    const y = smooth(CU.stop + 0.8, CU.stop + 0.95, t) * (1 - smooth(CU.stop + 1.45, CU.stop + 1.6, t)); if (y > 0.01) { const h = project(V(0.02, 1.95, CZ - 8.4)); label(fx, 'z', h.x + 62, h.y - 4, { size: 56, scale: y }); label(fx, 'Z', h.x + 100, h.y - 60, { size: 78, scale: y }); }
  },
};

// ================================================================= 8. TWIST: they didn't even win
const WI = { cut: wordT('win', 'his') - 0.08, board: wordT('win', 'didnt') + 0.02 };
const win = {
  blur: (t) => (t < WI.cut ? 3 : t < WI.board + 0.05 ? 3 : 1),
  scene(t) {
    reset(); const Z = 62;
    if (t < WI.cut) {
      const spots = [[0, 0, 0], [-0.95, 0.5, 0.35], [0.95, 0.55, -0.35], [0.05, 1.5, 0]];
      [mori, ...city].forEach((h, i) => { const ph = t * 8.6 + [0, 2.2, 4.1, 1.2][i], j = Math.abs(Math.sin(ph)), [x, z, y] = spots[i]; standAt(h, x, Z + z, y, { ...POSES.stand, hipX: [0.35 * (1 - j), 0.35 * (1 - j)], knee: [-0.7 * (1 - j) - 0.3 * j, -0.7 * (1 - j) - 0.5 * j], torsoX: -0.06, headX: 0.14, shX: [2.75 + 0.3 * Math.sin(ph * 2), i === 0 ? 2.85 : 1.8 + 0.5 * Math.sin(ph)], shZ: [-0.38, 0.38], elX: [0.35, 0.4] }); h.holder.position.y = 0.4 * j; setFace(h, { open: 0.8, smile: 1, brow: 0.7 }); });
      const k = smooth(SH.win.t0, WI.cut, t); cam(vlerp(V(0.35, 0.95, Z - 4.5), V(0.1, 1.05, Z - 3.6), k), V(0, 1.45, Z), 50); lit(t, 0, Z, 5, 1);
    } else {
      const g = smooth(WI.board + 0.04, WI.board + 0.22, t), s = smooth(WI.board + 0.32, WI.board + 0.6, t);
      let p = { ...POSES.stand, headX: 0.08, shX: [2.75, 2.75], shZ: [-0.42, 0.42], elX: [0.3, 0.3] }; p = mixPose(p, { ...POSES.stand, headX: 0.3, headY: 0.35, torsoY: 0.2, shX: [1.6, 1.6], shZ: [-0.5, 0.5], elX: [1.2, 1.2] }, g); p = mixPose(p, { ...POSES.stand, headX: -0.2, torsoX: -0.12, torsoY: 0, shX: [0.12, 0.12], shZ: [-0.08, 0.08], elX: [0.1, 0.1] }, s);
      standAt(mori, 0, Z, 0, p); setFace(mori, { open: lerp(0.8, 0.5, g) * (1 - s), smile: lerp(lerp(1, -0.1, g), -0.7, s), brow: 0.8, sad: lerp(0.5 * g, 1, s), wide: 0.5 * g * (1 - s), eyeX: -0.4 * g * (1 - s), eyeY: 0.3 * s });
      const u = t - WI.board, drop = u < 0 ? 46 * -u : 0.12 * Math.abs(Math.sin(u * 16)) * Math.exp(-u * 8); board.visible = true; board.position.set(0, drop, Z + 6);
      dust(0, 30, u, V(0, 0, Z + 6), 2, 1.8); const k = smooth(WI.cut, SH.win.t1, t); cam(vlerp(V(0.25, 1.25, Z - 7.0), V(0.05, 1.3, Z - 6.5), k), V(0, 1.72, Z), 48); shake(t, WI.board, 0.03); lit(t, 0, Z + 2, 8, 0.06);
    }
  },
};

// ================================================================= 9. LOOP: did you blink? One more time: the camera swings round behind him to the very first frame
const LO = { blink: wordT('loop', 'blink') + 0.02, okay: wordT('loop', 'okay'), swing: wordT('loop', 'okay') + 0.38 };
const loop = {
  blur: (t) => (t > LO.swing ? 4 : 1),
  scene(t) {
    reset(); const s = t - TL.duration; kickoffPair(s); placeBall(Math.min(0, s)); keeperRun(0, s); squad(0, null); patch.spot.visible = true;
    const near = 1 - smooth(LO.swing, LO.swing + 0.5, t), ok = smooth(LO.okay, LO.okay + 0.14, t), u0 = t - LO.blink, bl = (u0 > 0 && u0 < 0.11) || (u0 > 0.2 && u0 < 0.3) ? 1 : 0;
    if (near > 0.01) { const p = { ...POSES.stand, headX: 0.02 + 0.1 * Math.sin(Math.PI * clamp((t - LO.okay) / 0.3)), headY: 0, shX: [0.05, 0.05] }; const q = poseKicker(RIG, s - TK, 0.78, 3.6); applyPose(mori, mixPose({ ...POSES.stand, torsoX: -0.14, hipX: [0.25, -0.12], knee: [-0.35, -0.3], shX: [-0.15, 0.3], elX: [0.7, 0.8] }, p, near)); }
    setFace(mori, { smile: lerp(lerp(0.35, 0.95, ok), 0.2, 1 - near), brow: lerp(lerp(0.5, 0.8, ok), -0.6, 1 - near), wide: 0.15 * near, blink: bl });
    const hp = mori.holder.position, H0 = V(hp.x, 1.63, hp.z), [P1, L1, F1] = HOOK_CAM, k = smooth(LO.swing, TL.duration, t), a1 = Math.atan2(P1.x - H0.x, P1.z - H0.z), a = lerp(Math.PI - 0.12, a1, k), r = lerp(1.32 - 0.1 * smooth(SH.loop.t0, LO.swing, t), Math.hypot(P1.x - H0.x, P1.z - H0.z), smooth(0.05, 0.95, k));
    cam(V(H0.x + Math.sin(a) * r, lerp(1.6, P1.y, k), H0.z + Math.cos(a) * r), vlerp(H0, L1, smooth(0.6, 1, k)), lerp(36, F1, k)); lit(0, lerp(H0.x, 0.8, k), lerp(H0.z, 52, k), lerp(3, 5, k), 0.06); N.joy.t.value = s;
  },
  over(t) { if (t > LO.swing + 0.1) { const q = pop(t, LO.swing + 0.1, 0.2); clock(0, W / 2, 235, 168, { scale: q }); } },
};

// ---------------------------------------------------------------- frame
const SHOTS = { hook, rec, bolt: boltShot, how, shot, old, cup, win, loop };
const FLASH = [[SH.rec.t0, 0.35], [REC.party, 0.3], [SH.bolt.t0, 0.3], [BO.sky, 0.25], [SH.how.t0, 0.3], [SH.shot.t0, 0.25], [ST.wide, 0.3], [SH.old.t0, 0.3], [SH.cup.t0, 0.3], [SH.win.t0, 0.3], [WI.cut, 0.2], [SH.loop.t0, 0.25]];
const SHUTTER = 0.45 / 30; // how long each frame is exposed, for motion blur
window.BLUR = Number(new URLSearchParams(location.search).get('blur') ?? 1); // ?blur=0 for quick previews
window.renderFrame = (t) => {
  const frame = Math.round(t * 30), sh = SHOT_LIST.find((s) => t >= s.t0 && t < s.t1) ?? SHOT_LIST.at(-1), X = SHOTS[sh.id];
  const n = window.BLUR ? X.blur?.(t) ?? 1 : 1;
  bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H); glc.style.visibility = n > 1 ? 'hidden' : 'visible';
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? clamp(t + ((i + 1) / n - 1) * SHUTTER, sh.t0 + (i + 1) * 1e-4, sh.t1 - 1e-4) : t;
    X.scene(u); renderer.render(S, camera);
    if (n > 1) { bg.globalAlpha = 1 / (i + 1); bg.drawImage(glc, 0, 0); bg.globalAlpha = 1; }
  }
  vignette(0.26); X.over?.(t, frame); grain(frame, 0.035);
  for (const [t0, k] of FLASH) if (t >= t0 && t < t0 + 0.12) { fx.fillStyle = `rgba(255,255,255,${k * (1 - (t - t0) / 0.12)})`; fx.fillRect(0, 0, W, H); }
  drawCaptions(t);
  return sh.id;
};
// the cover image: the kick-off with a big title
window.renderCover = () => {
  window.BLUR = 0; renderFrame(TK - 0.06); fx.clearRect(0, 0, W, H); vignette(0.3);
  label(fx, 'FASTEST GOAL EVER?', W / 2, 215, { size: 82 }); clock(TG, W / 2, 385, 200, { done: true }); label(fx, 'SECONDS', W / 2, 585, { size: 92, color: '#ffd60a' }); grain(1, 0.035);
};
window.EVENTS = {
  cuts: SHOT_LIST.map((x) => x.t0), ids: ORDER, kick: TK, over: (() => { let t = TK; while (FL.at(t).p.z > 4) t += 0.005; return t; })(), goal: TG, net: FL.tHit,
  rec_net: SH.rec.t0 + 0.66, party: REC.party, stamp: REC.stamp, bolt_go: BO.go, bolt_sky: BO.sky, bolt_stop: BO.stop, see: HOW.see, fly: HOW.fly, way: HOW.way,
  tap: ST.tap, boom: ST.boom, wide: ST.wide, mid: ST.mid, drop: OL.drop, look: OL.look, stare: OL.cam, land: CU.land, go: CU.go, stop: CU.stop, cup_end: CU.end, twist: WI.cut, board: WI.board,
  blink: LO.blink, okay: LO.okay, swing: LO.swing, end: TL.duration,
};
window.PHYS = { angleDeg: EL * 180 / Math.PI, speed: VK, kmh: VK * 3.6, apex: Math.max(...AIR.map((s) => s.p.y)), end: PG.toArray(), endV: VG.toArray(), tHit: FL.tHit, overKeeper: AIR.find((s) => s.p.z < 4).p.y, bolt369: boltAt(TG) };
window.TIMELINE = TL; window.READY = true;
// debug: a sheet of faces, two columns by three rows per page
const FC = [
  [mori, {}, 0.1], [mori, { smile: 0.9, brow: -0.4, wide: -0.1 }, -0.3], [mori, { smile: 0.95, brow: 0.8, wide: 0.15 }, 0], [mori, { blink: 1, smile: 0.35, brow: 0.5 }, 0], [mori, { sad: 1, smile: -0.7, brow: 0.8, eyeY: 0.3 }, 0.2], [mori, { open: 0.9, smile: 1, brow: 0.7 }, 0.3],
  [mate, { smile: 0.5 }, 0.3], [keeper, { pucker: 0.9, smile: 0.2, brow: 0.6 }, 0.3], [keeper, { smile: -0.3, wide: 0.6, open: 0.8, brow: 1, sad: 0.7, eyeY: -0.35 }, 0], [bolt, { smile: 1 }, 0.1], [bolt, { smile: 1, open: 0.35, brow: 0.4 }, 0.3], [bolt, {}, -0.4],
  [ref, { pucker: 0.7, brow: 0.1 }, 0.1], [ref, { open: 0.9, brow: 1, wide: 0.55, smile: -0.1, sad: 0.3 }, 0], [mori, { open: 0.9, blink: 1, brow: 0.8, smile: 0.1 }, 0.1], [city[0], { open: 0.8, smile: 1, brow: 0.6 }, 0.3], [city[1], { open: 0.8, smile: 1, brow: 0.6 }, -0.3], [city[2], { open: 0.8, smile: 1, brow: 0.6 }, 0.2],
];
const fcam = new THREE.PerspectiveCamera(17, 540 / 640, 0.05, 900);
window.renderFrame = (t) => { renderer.setScissorTest(true); reset(); N.focus(0, 62, 3); N.sky.position.set(0, 0, 60); fx.clearRect(0, 0, W, H);
  FC.slice(t * 6, t * 6 + 6).forEach(([h, e, a], i) => { for (const o of PEOPLE) o.holder.visible = o === h; whistle.visible = i < 1; whistle.position.set(0, 0.062, -0.121); standAt(h, 0, 62, 0); setFace(h, e); const c = i % 2, r = Math.floor(i / 2); renderer.setViewport(c * 540, (2 - r) * 640, 540, 640); renderer.setScissor(c * 540, (2 - r) * 640, 540, 640); const sc = h.scale; fcam.position.set(Math.sin(a) * 1.5, 1.72 * sc, 62 - Math.cos(a) * 1.5); fcam.lookAt(0, 1.69 * sc, 62); renderer.render(S, fcam); }); return 'face'; };
window.SAL = () => (() => { const T = new THREE.Vector3(0.13, 1.735, -0.185), v = new THREE.Vector3(); let best = [9]; mori.holder.position.set(0,0,0); mori.root.rotation.set(0,0,0);
 for (let a = -0.4; a <= 3; a += 0.1) for (let b = -0.4; b <= 1.8; b += 0.1) for (let c = 0.6; c <= 2.6; c += 0.1) { applyPose(mori, { ...POSES.stand, torsoX: 0, shX: [0.05, a], shZ: [-0.12, b], elX: [0.2, c] }); mori.holder.updateMatrixWorld(true); mori.handR.getWorldPosition(v); const d = v.distanceTo(T) + 0.02 * Math.max(0, a - 2); if (d < best[0]) best = [d, a, b, c, v.toArray()]; } return best; })();
