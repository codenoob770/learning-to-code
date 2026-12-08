// "Why a soccer ball curves" -- a 3D explainer short, rendered frame by frame.
import * as THREE from 'three';
import { SHOTS, aimShot, sampleAt, timeAtZ, BALL_R } from './physics.js';
import {
  makeBall, makeStadium, makeGoal, makeHuman, applyPose, mixPose, POSES, runPose, kickPose,
  faceAngle, setKit, rng, GOAL,
} from './world.js';

const W = 1080, H = 1920;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, f) => a + (b - a) * f;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const vlerp = (a, b, f) => a.clone().lerp(b, f);

// monotone cubic interpolation (used to map narration time -> action time for smooth slow-mo ramps)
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
const TL = await (await fetch('/build/timeline.json')).json();
const SEG = Object.fromEntries(TL.segments.map((s) => [s.id, s]));
// time a given word (nth occurrence) starts in a segment
const wordT = (segId, word, nth = 0, edge = 's') => {
  const ws = SEG[segId].words.filter((w) => w.w.toLowerCase().replace(/[^a-z0-9-]/g, '') === word);
  return ws[Math.min(nth, ws.length - 1)][edge];
};
const cut = (a, b) => (SEG[a].end + SEG[b].start) / 2;
const SHOT_LIST = [
  { id: 'hook', t0: 0, t1: cut('hook', 'spin') },
  { id: 'spin', t0: cut('hook', 'spin'), t1: cut('spin', 'air') },
  { id: 'lab', t0: cut('spin', 'air'), t1: cut('magnus', 'sharper') },
  { id: 'sharper', t0: cut('magnus', 'sharper'), t1: cut('sharper', 'wide') },
  { id: 'wide', t0: cut('sharper', 'wide'), t1: cut('wide', 'carlos') },
  { id: 'carlos', t0: cut('wide', 'carlos'), t1: cut('carlos', 'thought') },
  { id: 'ballboy', t0: cut('carlos', 'thought'), t1: TL.duration + 1 },
];

// ---------------------------------------------------------------- world
const stadium = makeStadium(renderer);
const S = stadium.scene;
const goal = makeGoal(); S.add(goal);
const ball = makeBall(renderer); S.add(ball);
const kicker = makeHuman({ shirt: 0x1565d8, shorts: 0xffffff, socks: 0x1565d8, skin: 0x8d5524, hair: 0x111111, boots: 0xf2f2f2 });
const wall = [0x8d5524, 0xf1c27d, 0xc68642, 0xe0ac69].map((skin, i) => makeHuman({ shirt: 0xd62828, shorts: 0x111111, socks: 0xd62828, skin, hair: [0x2b1d0e, 0x6b4423, 0x111111, 0x1a1a1a][i] }));
const keeper = makeHuman({ shirt: 0x9ef01a, shorts: 0x111111, socks: 0x9ef01a, skin: 0xe0ac69, hair: 0x3b2716, gloves: 0xffffff, arms: 0x9ef01a });
const ballboy = makeHuman({ scale: 0.82, shirt: 0x0e1b3d, shorts: 0x0e1b3d, socks: 0x0e1b3d, arms: 0x0e1b3d, legs: 0x0e1b3d, skin: 0xf1c27d, hair: 0x5a3a1a, boots: 0xeeeeee });
for (const h of [kicker, keeper, ballboy, ...wall]) S.add(h.holder);
const camera = new THREE.PerspectiveCamera(60, W / H, 0.05, 600);

// the three kicks
function makeFlight(spec) {
  const K = aimShot(spec);
  const Sm = K.samples, Tg = timeAtZ(Sm, 0), g = sampleAt(Sm, Tg);
  const v = V(...g.v), speed = v.length(), dir = v.clone().normalize();
  const pg = V(...g.p);
  let tHit = 0;
  for (let k = 0; k < 400; k++) {
    const p = pg.clone().addScaledVector(v, k * 0.001);
    if (p.z <= goal.userData.backZ(p.y) + BALL_R) { tHit = k * 0.001; break; }
  }
  const pHit = pg.clone().addScaledVector(v, tHit);
  const outDir = V(dir.x, 0, dir.z).normalize();
  const f = {
    spec, Sm, Tg, tHit: Tg + tHit, pHit, dir, outDir, v0: V(...K.v0),
    // position (and net bulge) at sim time t
    at(t) {
      if (t <= Tg) return { p: V(...sampleAt(Sm, t).p), bulge: 0 };
      if (t <= Tg + tHit) return { p: pg.clone().addScaledVector(v, t - Tg), bulge: 0 };
      const u = t - Tg - tHit;
      const Smax = 0.62, tau = Smax / speed;
      const push = Smax * (1 - Math.exp(-u / tau));
      const relax = u > 0.1 ? Math.exp(-(u - 0.1) / 0.5) : 1;
      const out = push * (0.3 + 0.7 * relax);
      const y = Math.max(BALL_R, pHit.y - 0.5 * 9.81 * Math.max(0, u - 0.07) ** 2);
      const p = V(pHit.x + outDir.x * out, y, pHit.z + outDir.z * out);
      return { p, bulge: out, c: V(p.x - outDir.x * (out + BALL_R * 0.7), p.y, p.z - outDir.z * (out + BALL_R * 0.7)) };
    },
    vel(t) { return V(...sampleAt(Sm, Math.min(t, Tg)).v); },
    spinAngle(t) { const w0 = spec.spin, k = 0.08; const tt = Math.max(0, Math.min(t, Tg + 0.15)); return w0 * (1 - Math.exp(-k * tt)) / k; },
  };
  return f;
}
const FA = makeFlight(SHOTS.A), FB = makeFlight(SHOTS.B), FC = makeFlight(SHOTS.C);
const BALL_TILT = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(0.18, 1, 0.12).normalize());
function placeBall(F, t, spinMul = 1, scale = 1) {
  const st = F.at(t);
  ball.position.copy(st.p);
  ball.scale.setScalar(scale);
  if (scale !== 1) ball.position.y = Math.max(ball.position.y, BALL_R * scale);
  const q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), F.spinAngle(t) * spinMul);
  ball.userData.mesh.quaternion.copy(BALL_TILT).multiply(q);
  if (st.bulge > 0) goal.userData.setBulge(st.c, st.bulge, F.outDir);
  else goal.userData.setBulge(null, 0, F.outDir);
  return st;
}

// kicker: run-up -> kick -> follow-through, positioned so the boot meets the ball
const KICK_DUR = 0.42, KICK_PH0 = -0.55 * KICK_DUR;
function kickerRig(F, approachLen = 3.0) {
  const v = F.v0.clone(); v.y = 0; v.normalize();
  const theta = faceAngle(v.x, v.z) + 0.22;
  const fwd = V(-Math.sin(theta), 0, -Math.cos(theta)), right = V(Math.cos(theta), 0, -Math.sin(theta));
  kicker.holder.position.set(0, 0, 0); kicker.root.rotation.set(0, theta, 0);
  applyPose(kicker, kickPose(0.55));
  kicker.holder.updateMatrixWorld(true);
  const foot = new THREE.Vector3(); kicker.footR.getWorldPosition(foot);
  const p0 = V(...F.spec.p0);
  const want = p0.clone().addScaledVector(right, 0.17).addScaledVector(fwd, -0.03);
  const plant = want.sub(foot); plant.y = 0;
  plant.addScaledVector(fwd, -0.55 * 0.3);
  return { theta, fwd, right, plant, approachLen };
}
function poseKicker(rig, a) {
  // a = action time relative to contact (seconds)
  const ph = (a - KICK_PH0) / KICK_DUR;
  kicker.root.rotation.set(0, rig.theta, 0);
  let pose, pos;
  if (ph < 0) {
    const runT = -ph * KICK_DUR; // time until kick starts
    const speed = 5.2;
    pos = rig.plant.clone().addScaledVector(rig.fwd, -Math.min(runT * speed, 60));
    const rp = runPose(-runT * 2 * Math.PI * 1.7 + Math.PI * 0.4);
    pose = mixPose(rp, POSES.kick0, smooth(0.16, 0, runT));
  } else if (ph <= 1) {
    pos = rig.plant.clone().addScaledVector(rig.fwd, 0.3 * ph);
    pose = kickPose(ph);
  } else {
    const after = (ph - 1) * KICK_DUR;
    pos = rig.plant.clone().addScaledVector(rig.fwd, 0.3 + Math.min(after, 1.2) * 0.5);
    pose = mixPose(POSES.kick2, POSES.stand, smooth(0, 0.9, after));
  }
  kicker.holder.position.copy(pos);
  applyPose(kicker, pose);
}

function placeWall(xs, z, from, sim) {
  wall.forEach((h, i) => {
    const on = i < xs.length;
    h.holder.visible = on;
    if (!on) return;
    h.holder.position.set(xs[i], 0, z);
    h.holder.rotation.set(0, 0, 0);
    h.root.rotation.set(0, faceAngle(from.x - xs[i], from.z - z), 0);
    const jt = clamp((sim - 0.02) / 0.55);
    const lift = sim > 0.02 ? 0.42 * Math.sin(Math.PI * jt) : 0;
    const crouch = sim > -0.12 && sim < 0.06 ? Math.sin(Math.PI * clamp((sim + 0.12) / 0.18)) : 0;
    const p = { ...POSES.wall, knee: [-0.05 - 0.6 * crouch - 0.25 * (lift > 0 ? 1 : 0), -0.05 - 0.6 * crouch - 0.25 * (lift > 0 ? 1 : 0)], hipX: [0.02 + 0.35 * crouch, 0.02 + 0.35 * crouch], lift };
    applyPose(h, p);
  });
}

function placeKeeper(x, z, from, diveStart, sim, diveDir = 1, reach = 1.25) {
  keeper.holder.visible = true;
  const p = clamp((sim - diveStart) / 0.55);
  const e = 1 - Math.pow(1 - p, 2.2);
  keeper.holder.position.set(x + diveDir * reach * e, 0.32 * Math.sin(Math.PI * Math.min(1, p * 1.25)) * (p < 1 ? 1 : 0), z);
  keeper.holder.rotation.set(0, 0, -diveDir * 1.2 * e);
  keeper.root.rotation.set(0, faceAngle(from.x - x, from.z - z), 0);
  const sway = Math.sin(sim * 9) * 0.03 * (1 - e);
  const dive = { ...POSES.keeper, shX: [0.1, 0.1], shZ: [-2.75 * (diveDir > 0 ? 1 : 0.8), 2.4 * (diveDir > 0 ? 0.85 : 1)], elX: [0.15, 0.15], knee: [-0.35, -0.25], hipX: [0.15, 0.25], torsoX: -0.05, torsoZ: 0 };
  const pose = mixPose(POSES.keeper, dive, smooth(0, 0.45, p));
  pose.torsoY = sway;
  applyPose(keeper, pose);
}

function poseBallboy(at, duck, peek = 0) {
  ballboy.holder.visible = true;
  ballboy.holder.position.copy(at);
  ballboy.holder.rotation.set(0, 0, 0);
  ballboy.root.rotation.set(0, faceAngle(2 - at.x, 30 - at.z), 0);
  const stand = { ...POSES.stand, shX: [-0.15, -0.15], shZ: [-0.1, 0.1], elX: [0.3, 0.3] };
  const d = { ...POSES.duck };
  const pose = mixPose(stand, d, duck);
  if (peek > 0) { pose.headX = lerp(pose.headX ?? 0, -0.35, peek); pose.torsoX = lerp(pose.torsoX, -0.35, peek); pose.shX = [lerp(2.75, 1.6, peek), lerp(2.75, 1.6, peek)]; }
  applyPose(ballboy, pose);
}

// ---------------------------------------------------------------- lab (science view)
const lab = new THREE.Scene();
const labBall = makeBall(renderer, 1.0); lab.add(labBall);
lab.add(new THREE.HemisphereLight(0xa8c8ff, 0x0a1430, 1.1));
const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-3, 6, 4); lab.add(key);
const rimA = new THREE.DirectionalLight(0x4fc3ff, 2.2); rimA.position.set(4, 1, -5); lab.add(rimA);
const rimB = new THREE.DirectionalLight(0xffb86b, 1.2); rimB.position.set(-5, -2, -3); lab.add(rimB);
labBall.userData.mesh.castShadow = false;

// ---------------------------------------------------------------- 2D helpers
function project(v) {
  const p = v.clone().project(camera);
  return { x: (p.x * 0.5 + 0.5) * W, y: (-p.y * 0.5 + 0.5) * H, z: p.z, behind: p.z > 1 };
}
function pxRadius(center, r) {
  const d = center.distanceTo(camera.position);
  return (r / d) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (H / 2);
}
function label(ctx, text, x, y, o = {}) {
  const size = o.size ?? 56;
  ctx.save();
  ctx.translate(x, y);
  if (o.scale) ctx.scale(o.scale, o.scale);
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
  const path = () => {
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - Math.cos(a) * hd * 0.6, y1 - Math.sin(a) * hd * 0.6);
  };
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
// arc with arrowheads around a screen-space circle (angles in screen radians, clockwise positive)
function arcArrow(ctx, cx, cy, r, a0, a1, o = {}) {
  const w = o.width ?? 12;
  ctx.save();
  ctx.globalAlpha = o.alpha ?? 1;
  ctx.lineCap = 'round';
  const ccw = a1 < a0;
  ctx.strokeStyle = '#000'; ctx.lineWidth = w + 10;
  ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1, ccw); ctx.stroke();
  ctx.strokeStyle = o.color ?? '#fff'; ctx.lineWidth = w;
  ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1, ccw); ctx.stroke();
  const ex = cx + Math.cos(a1) * r, ey = cy + Math.sin(a1) * r;
  const tang = a1 + (ccw ? -Math.PI / 2 : Math.PI / 2);
  const hd = w * 2.6;
  ctx.beginPath();
  ctx.moveTo(ex + Math.cos(tang) * hd * 0.7, ey + Math.sin(tang) * hd * 0.7);
  ctx.lineTo(ex + Math.cos(tang + 2.5) * hd * 0.7, ey + Math.sin(tang + 2.5) * hd * 0.7);
  ctx.lineTo(ex + Math.cos(tang - 2.5) * hd * 0.7, ey + Math.sin(tang - 2.5) * hd * 0.7);
  ctx.closePath();
  ctx.strokeStyle = '#000'; ctx.lineWidth = 8; ctx.stroke();
  ctx.fillStyle = o.color ?? '#fff'; ctx.fill();
  ctx.restore();
}
function pill(ctx, text, x, y, o = {}) {
  const size = o.size ?? 40;
  ctx.save();
  ctx.globalAlpha = o.alpha ?? 1;
  ctx.translate(x, y); if (o.scale) ctx.scale(o.scale, o.scale);
  ctx.font = `900 ${size}px InterB, sans-serif`;
  const w = ctx.measureText(text).width + size * 1.2, h = size * 1.6;
  ctx.fillStyle = o.bg ?? 'rgba(10,16,30,0.82)';
  ctx.strokeStyle = o.border ?? 'rgba(255,255,255,0.9)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, h / 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = o.color ?? '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, size * 0.04);
  ctx.restore();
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
  const g = c.getContext('2d'), img = g.createImageData(256, 256), r = rng(100 + k);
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

// ---------------------------------------------------------------- shot: HOOK
const rigA = kickerRig(FA);
const WALL_A = { xs: [2.0, 2.55, 3.1, 3.65], z: 22 - 9.15 };
const hookT = (() => {
  const s = SHOT_LIST[0];
  const tc = 0.72, tg = SEG.hook.end - 0.45;
  return monotone([s.t0, tc, tg, s.t1 + 0.5], [-0.62, 0, FA.Tg, FA.Tg + 0.42]);
})();
function setupModernKits() {
  setKit(kicker, { shirt: 0x1565d8, shorts: 0xffffff, socks: 0x1565d8 });
  wall.forEach((h) => setKit(h, { shirt: 0xd62828, shorts: 0x111111, socks: 0xd62828 }));
  setKit(keeper, { shirt: 0x9ef01a, socks: 0x9ef01a, arms: 0x9ef01a, shorts: 0x111111 });
}
function stadiumCommon() {
  for (const o of [kicker, keeper, ...wall]) { o.holder.visible = true; o.torso.visible = true; }
  ballboy.holder.visible = false;
  ball.visible = true;
}
function shotHook(t) {
  setupModernKits(); stadiumCommon();
  const a = hookT(t);
  const sim = Math.max(0, a);
  const st = placeBall(FA, sim, 0.55);
  poseKicker(rigA, a);
  placeWall(WALL_A.xs, WALL_A.z, V(...FA.spec.p0), a);
  placeKeeper(0.3, 0.5, V(...FA.spec.p0), 0.6, a, 1, 1.15);
  const p0 = V(...FA.spec.p0);
  const pre = p0.clone().add(V(0.35, 1.75, 6.6)), preLook = p0.clone().add(V(0.5, 0.9, -10));
  const lag = FA.at(Math.max(0, sim - 0.17)).p;
  const chase = lag.clone().add(V(1.35, 0.85, 2.6));
  chase.z = Math.max(chase.z, 2.6); chase.y = Math.max(chase.y, 0.5);
  const chaseLook = st.p.clone().lerp(V(1.6, 1.3, -1), 0.25);
  const f = smooth(0.0, 0.3, sim);
  camera.fov = 60; camera.up.set(0, 1, 0);
  camera.position.copy(vlerp(pre, chase, f));
  camera.lookAt(vlerp(preLook, chaseLook, f));
  // subtle handheld shake once the ball is struck
  camera.rotation.z += 0.004 * Math.sin(t * 23) * smooth(0, 0.05, sim);
  camera.updateProjectionMatrix();
  renderer.render(S, camera);
}

// ---------------------------------------------------------------- shot: SPIN (close-up)
const spinShot = (() => {
  const s = SHOT_LIST[1];
  const tc = wordT('spin', 'off-center') + 0.25;
  return { tc, map: monotone([s.t0, tc, tc + 0.6, s.t1 + 0.5], [-0.16, 0, 0.05, 0.05 + (s.t1 + 0.5 - tc - 0.6) * 0.075]) };
})();
function shotSpin(t) {
  setupModernKits(); stadiumCommon();
  const a = spinShot.map(t);
  const sim = Math.max(0, a);
  const st = placeBall(FA, sim, 0.12);
  poseKicker(rigA, a);
  kicker.torso.visible = false; // the camera sits where his chest would be
  placeWall(WALL_A.xs, WALL_A.z, V(...FA.spec.p0), a);
  placeKeeper(0.3, 0.5, V(...FA.spec.p0), 0.6, a, 1, 1.15);
  const p0 = V(...FA.spec.p0);
  // top-down close-up on the contact, then a chase from above/behind
  const top = p0.clone().add(V(0.03, 1.1, 0.05));
  const follow = st.p.clone().add(V(0.75, 0.5, 1.1));
  const f = smooth(0.003, 0.035, sim);
  camera.fov = 40;
  camera.position.copy(vlerp(top, follow, f));
  camera.up.copy(vlerp(rigA.fwd, V(0, 1, 0), f)).normalize();
  camera.lookAt(st.p.clone().add(V(0, 0, -0.3 * f)));
  camera.updateProjectionMatrix();
  renderer.render(S, camera);

  // overlays
  const c = project(st.p), r = pxRadius(st.p, BALL_R);
  const tau = t - spinShot.tc;
  if (tau < 0.5) {
    const al = smooth(-1.1, -0.8, tau) * (1 - smooth(0.25, 0.5, tau));
    fx.save(); fx.globalAlpha = al;
    fx.setLineDash([14, 12]); fx.strokeStyle = '#fff'; fx.lineWidth = 5;
    fx.beginPath(); fx.moveTo(c.x, c.y + r * 1.9); fx.lineTo(c.x, c.y - r * 1.9); fx.stroke();
    fx.setLineDash([]);
    fx.fillStyle = '#fff'; fx.beginPath(); fx.arc(c.x, c.y, 9, 0, Math.PI * 2); fx.fill();
    // contact point: right-back side of the ball
    const hit = project(p0.clone().add(rigA.right.clone().multiplyScalar(BALL_R * 0.92)).add(rigA.fwd.clone().multiplyScalar(-0.035)));
    fx.strokeStyle = '#000'; fx.lineWidth = 12; fx.beginPath(); fx.arc(hit.x, hit.y, 22, 0, Math.PI * 2); fx.stroke();
    fx.strokeStyle = '#ffd60a'; fx.lineWidth = 7; fx.beginPath(); fx.arc(hit.x, hit.y, 22, 0, Math.PI * 2); fx.stroke();
    fx.restore();
    label(fx, 'CENTER', c.x, c.y - r * 1.9 - 40, { size: 40, alpha: al });
    label(fx, 'HIT IT\nHERE', hit.x - 30, hit.y - 250, { size: 54, color: '#ffd60a', alpha: al });
    arrow(fx, hit.x - 20, hit.y - 185, hit.x - 4, hit.y - 34, { color: '#ffd60a', width: 10, alpha: al });
  }
  if (tau > 0.25) {
    const al = smooth(0.25, 0.6, tau);
    // spin ring around the ball (horizontal circle), hidden behind the ball
    const ringR = BALL_R * 2.0, rot = t * 3.2;
    fx.save(); fx.globalAlpha = al; fx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const a0 = rot + k * (Math.PI * 2 / 3);
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const ang = a0 + i * 0.09;
        const wp = st.p.clone().add(V(Math.cos(ang) * ringR, 0, -Math.sin(ang) * ringR));
        const pp = project(wp);
        const hidden = wp.distanceTo(camera.position) > st.p.distanceTo(camera.position) && Math.hypot(pp.x - c.x, pp.y - c.y) < r;
        pts.push({ ...pp, hidden });
      }
      for (const [col, lw] of [['#000', 22], ['#4fd1ff', 12]]) {
        fx.strokeStyle = col; fx.lineWidth = lw;
        for (let i = 0; i < pts.length - 1; i++) {
          if (pts[i].hidden || pts[i + 1].hidden) continue;
          fx.beginPath(); fx.moveTo(pts[i].x, pts[i].y); fx.lineTo(pts[i + 1].x, pts[i + 1].y); fx.stroke();
        }
      }
      const e = pts[pts.length - 1], e2 = pts[pts.length - 3];
      if (!e.hidden) {
        const ang = Math.atan2(e.y - e2.y, e.x - e2.x), hd = 30;
        fx.beginPath(); fx.moveTo(e.x + Math.cos(ang) * hd * 0.6, e.y + Math.sin(ang) * hd * 0.6);
        fx.lineTo(e.x + Math.cos(ang + 2.4) * hd, e.y + Math.sin(ang + 2.4) * hd);
        fx.lineTo(e.x + Math.cos(ang - 2.4) * hd, e.y + Math.sin(ang - 2.4) * hd); fx.closePath();
        fx.strokeStyle = '#000'; fx.lineWidth = 8; fx.stroke(); fx.fillStyle = '#4fd1ff'; fx.fill();
      }
    }
    fx.restore();
    const tw = wordT('spin', 'ten');
    const pop = smooth(tw - 0.15, tw + 0.1, t);
    if (pop > 0) {
      const sc = lerp(0.6, 1, easeOutBack(clamp((t - tw + 0.15) / 0.3)));
      pill(fx, 'UP TO 10 SPINS / SEC', W / 2, 330, { size: 48, scale: sc, alpha: pop, color: '#4fd1ff', border: '#4fd1ff' });
    }
  }
}

// ---------------------------------------------------------------- shot: LAB (air flow)
const LAB = { R: 200, cx: 540, cy: 840, U: 4.6, gam: 1.15 };
const flow = { n: 760, x: [], y: [], hist: [], frame: -1, r: null };
function flowReset() {
  flow.r = rng(42); flow.x = []; flow.y = []; flow.hist = []; flow.frame = -1;
  for (let i = 0; i < flow.n; i++) {
    flow.x.push((flow.r() - 0.5) * 6.2); flow.y.push(-6 + flow.r() * 11.5); flow.hist.push([]);
    if (Math.hypot(flow.x[i], flow.y[i]) < 1.1) flow.y[i] += 2.4;
  }
}
// velocity at (X, Y) in ball radii, math axes (y up). Air flows DOWN the screen (ball moving up/forward).
function flowVel(X, Y, wake) {
  // potential flow past a spinning cylinder:  dW/dz = iU(1 + 1/z^2) - i*G/z
  const r2 = X * X + Y * Y;
  const zr = X / r2, zi = -Y / r2;                 // 1/z
  const z2r = zr * zr - zi * zi, z2i = 2 * zr * zi; // 1/z^2
  const U = LAB.U, G = LAB.gam * U;
  // iU(1 + 1/z^2) = iU + iU*z2  -> real: -U*z2i ; imag: U + U*z2r
  let wr = -U * z2i, wi = U + U * z2r;
  // - i*G/z  -> real: G*zi ; imag: -G*zr
  wr += G * zi; wi += -G * zr;
  let u = wr, v = -wi; // dW/dz = u - i v
  if (wake > 0 && Y < 0) {
    const along = clamp(-Y / 1.6);
    const wx = X - 0.9 * wake * Math.min(-Y, 3) * 0.55;
    const k = Math.exp(-(wx * wx) / 1.1) * along;
    u += wake * U * 0.85 * k * (1 - 0.35 * clamp((-Y - 2) / 3));
    v *= 1 - 0.25 * wake * k;
  }
  return [u, v];
}
function flowStep(dt, wake, frame) {
  const R = flow.r;
  for (let i = 0; i < flow.n; i++) {
    let x = flow.x[i], y = flow.y[i];
    const sub = 3;
    for (let s = 0; s < sub; s++) {
      const [u, v] = flowVel(x, y, wake);
      // midpoint integration
      const [u2, v2] = flowVel(x + u * dt / sub / 2, y + v * dt / sub / 2, wake);
      x += u2 * dt / sub; y += v2 * dt / sub;
      const rr = Math.hypot(x, y);
      if (rr < 1.03) { x *= 1.03 / rr; y *= 1.03 / rr; }
    }
    if (wake > 0 && y < -0.5) { x += (R() - 0.5) * 0.02 * wake; }
    if (y < -6.2 || Math.abs(x) > 3.6) { x = (R() - 0.5) * 6.2; y = 4.9 + R() * 0.5; flow.hist[i] = []; }
    flow.x[i] = x; flow.y[i] = y;
    const h = flow.hist[i]; h.push([x, y]); if (h.length > 9) h.shift();
  }
  flow.frame = frame;
}
function flowAdvanceTo(frame, t0frame, wakeAt) {
  if (flow.frame < 0 || frame < flow.frame || flow.frame < t0frame - 1) {
    flowReset();
    for (let k = 0; k < 40; k++) flowStep(1 / 30, 0, t0frame - 40 + k); // pre-roll
    flow.frame = t0frame - 1;
  }
  while (flow.frame < frame) flowStep(1 / 30, wakeAt(flow.frame + 1), flow.frame + 1);
}
function drawFlow(cx, cy, alpha, wake) {
  const R = LAB.R;
  fx.save(); fx.globalAlpha = alpha; fx.lineCap = 'round';
  for (let i = 0; i < flow.n; i++) {
    const h = flow.hist[i];
    if (h.length < 2) continue;
    const [x, y] = h[h.length - 1];
    const [u, v] = flowVel(x, y, wake);
    const sp = Math.hypot(u, v) / LAB.U;
    const hot = clamp((sp - 0.8) / 1.2);
    const col = `rgb(${Math.round(lerp(70, 235, hot))},${Math.round(lerp(150, 250, hot))},255)`;
    fx.strokeStyle = col;
    for (let k = 1; k < h.length; k++) {
      fx.globalAlpha = alpha * (k / h.length) * 0.9;
      fx.lineWidth = lerp(1.5, 4.5, k / h.length);
      fx.beginPath();
      fx.moveTo(cx + h[k - 1][0] * R, cy - h[k - 1][1] * R);
      fx.lineTo(cx + h[k][0] * R, cy - h[k][1] * R);
      fx.stroke();
    }
  }
  fx.restore();
}
function labBackground(t, gridAlpha, glow = 0) {
  const g = bg.createRadialGradient(W / 2, 800, 50, W / 2, 900, 1250);
  g.addColorStop(0, `rgb(${22 + glow * 20},${52 + glow * 30},${98 + glow * 40})`);
  g.addColorStop(1, '#040914');
  bg.fillStyle = g; bg.fillRect(0, 0, W, H);
  if (gridAlpha > 0) {
    bg.save(); bg.strokeStyle = `rgba(140,190,255,${0.09 * gridAlpha})`; bg.lineWidth = 2;
    const off = (t * LAB.U * LAB.R * 0.35) % 90;
    for (let x = 0; x <= W; x += 90) { bg.beginPath(); bg.moveTo(x, 0); bg.lineTo(x, H); bg.stroke(); }
    for (let y = -90 + off; y <= H; y += 90) { bg.beginPath(); bg.moveTo(0, y); bg.lineTo(W, y); bg.stroke(); }
    bg.restore();
  }
}
const LABT = {
  with: wordT('air', 'with'), against: wordT('air', 'against'),
  flung: wordT('push', 'flung'), pushed: wordT('push', 'pushed'),
  magnus: SEG.magnus.start, magnusWord: wordT('magnus', 'magnus'),
};
function wakeAt(frame) { return smooth(LABT.flung - 0.1, LABT.flung + 0.7, frame / 30); }
function shotLab(t, frame) {
  const s = SHOT_LIST[2];
  const toTitle = smooth(LABT.magnus - 0.35, LABT.magnus + 0.55, t);
  labBackground(t, 1 - toTitle, toTitle);
  const shift = -55 * smooth(LABT.pushed - 0.05, LABT.pushed + 1.0, t);
  const cx = LAB.cx + shift, cy = LAB.cy;
  // camera: top-down -> 3/4 hero angle for the title
  const pxPerUnitTop = LAB.R; // ball radius 1 -> R px
  const dist = lerp(1 / Math.tan(THREE.MathUtils.degToRad(15)) * (H / 2) / pxPerUnitTop, 7.0, toTitle);
  const elev = THREE.MathUtils.degToRad(lerp(89.6, 16, toTitle));
  camera.fov = 30; camera.up.set(0, 1, 0);
  // ball offset in world so it sits at (cx, cy) on screen in the top view
  const wx = (cx - W / 2) / pxPerUnitTop, wz = (cy - H / 2) / pxPerUnitTop;
  const titleOff = V(0, -0.55, 0);
  labBall.position.set(lerp(wx, 0, toTitle), 0, lerp(wz, 0, toTitle)).add(titleOff.clone().multiplyScalar(toTitle));
  camera.position.set(0, dist * Math.sin(elev), dist * Math.cos(elev));
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  // spin: counter-clockwise seen from above
  const spinA = (t - s.t0) * 2 * Math.PI * 0.85;
  labBall.userData.mesh.quaternion.copy(BALL_TILT).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), spinA));
  renderer.render(lab, camera);

  // air
  const wake = wakeAt(frame);
  const fa = 1 - smooth(LABT.magnus - 0.4, LABT.magnus + 0.05, t);
  if (fa > 0) {
    flowAdvanceTo(frame, Math.round(s.t0 * 30), wakeAt);
    drawFlow(cx, cy, fa * smooth(s.t0, s.t0 + 0.25, t), wake);
  }
  const R = LAB.R;
  // with / against labels
  const labelFade = 1 - smooth(LABT.flung - 0.2, LABT.flung + 0.2, t);
  const aw = smooth(LABT.with - 0.1, LABT.with + 0.2, t) * fa;
  const aa = smooth(LABT.against - 0.1, LABT.against + 0.2, t) * fa;
  const spinPh = (t * 1.6) % 1;
  if (aw > 0) {
    arcArrow(fx, cx, cy, R + 34, Math.PI * (1.3 - 0.05 * spinPh), Math.PI * (0.74 - 0.05 * spinPh), { color: '#3ddc84', width: 14, alpha: aw });
    // the left surface moves DOWN the screen (with the air): arrowhead at the bottom
    label(fx, 'WITH\nTHE AIR', Math.max(170, cx - R - 160), cy - R - 70, { size: 54, color: '#3ddc84', alpha: aw * labelFade, scale: lerp(0.7, 1, easeOutBack(clamp((t - LABT.with + 0.1) / 0.3))) });
  }
  if (aa > 0) {
    arcArrow(fx, cx, cy, R + 34, Math.PI * (0.3 - 0.05 * spinPh), -Math.PI * (0.26 + 0.05 * spinPh), { color: '#ff5252', width: 14, alpha: aa });
    label(fx, 'AGAINST\nTHE AIR', Math.min(900, cx + R + 150), cy - R - 70, { size: 54, color: '#ff5252', alpha: aa * labelFade, scale: lerp(0.7, 1, easeOutBack(clamp((t - LABT.against + 0.1) / 0.3))) });
  }
  // air thrown to one side
  const af = smooth(LABT.flung - 0.05, LABT.flung + 0.3, t) * fa;
  if (af > 0) {
    const x0 = cx + 20, y0 = 1385;
    arrow(fx, x0, y0, x0 + 230 * af, y0 + 130 * af, { color: '#7fdcff', width: 18, alpha: af });
    label(fx, 'AIR', x0 - 90, y0 + 10, { size: 64, color: '#7fdcff', alpha: af });
  }
  const ap = smooth(LABT.pushed - 0.1, LABT.pushed + 0.25, t) * fa;
  if (ap > 0) {
    const pulse = 1 + 0.06 * Math.sin((t - LABT.pushed) * 14) * (1 - smooth(LABT.pushed, LABT.pushed + 1, t));
    arrow(fx, cx - R - 22, cy, cx - R - 22 - 175 * ap * pulse, cy, { color: '#ffd60a', width: 26, alpha: ap });
    label(fx, 'PUSH', cx - R - 108, cy + 85, { size: 60, color: '#ffd60a', alpha: ap });
  }
  // title
  const ti = smooth(LABT.magnusWord - 0.12, LABT.magnusWord + 0.08, t);
  if (ti > 0) {
    const sc = lerp(1.6, 1, easeOutBack(clamp((t - LABT.magnusWord + 0.12) / 0.32)));
    label(fx, 'MAGNUS', W / 2, 470, { size: 168, color: '#ffffff', glow: '#4fc3ff', alpha: ti, scale: sc, strokeW: 26 });
    label(fx, 'EFFECT', W / 2, 640, { size: 168, color: '#ffd60a', glow: '#ffb000', alpha: ti, scale: sc, strokeW: 26 });
  }
}

// ---------------------------------------------------------------- shot: SHARPER (top-down)
const sharpT = (() => {
  const s = SHOT_LIST[3];
  const t0 = s.t0 + 0.55, tg = wordT('sharper', 'sharper', 0, 'e') - 0.15;
  return { t0, map: monotone([s.t0, t0, tg, s.t1 + 0.5], [-0.25, 0, FB.Tg, FB.Tg + 0.6]) };
})();
const rigB = kickerRig(FB);
const WALL_B = (() => {
  const p = V(...FB.spec.p0), post = V(3.66, 0, 0);
  const d = post.clone().sub(p).normalize();
  const c = p.clone().addScaledVector(d, 9.15);
  const perp = V(-d.z, 0, d.x);
  return { pts: [-0.85, -0.3, 0.25, 0.8].map((k) => c.clone().addScaledVector(perp, k)) };
})();
function curvatureAt(F, t) {
  const a = sampleAt(F.Sm, t), b = sampleAt(F.Sm, t + 0.01);
  const vx = a.v[0], vz = a.v[2];
  const ax = (b.v[0] - a.v[0]) / 0.01, az = (b.v[2] - a.v[2]) / 0.01;
  return Math.abs(vx * az - vz * ax) / Math.pow(vx * vx + vz * vz, 1.5);
}
const KB0 = curvatureAt(FB, 0.01), KB1 = curvatureAt(FB, FB.Tg - 0.01);
function shotSharper(t) {
  setupModernKits(); stadiumCommon();
  const a = sharpT.map(t), sim = Math.max(0, a);
  const st = placeBall(FB, sim, 0.25, 6);
  poseKicker(rigB, a);
  wall.forEach((h, i) => { h.holder.visible = true; });
  WALL_B.pts.forEach((p, i) => {
    const h = wall[i]; h.holder.position.copy(p); h.holder.rotation.set(0, 0, 0);
    h.root.rotation.set(0, faceAngle(FB.spec.p0[0] - p.x, FB.spec.p0[2] - p.z), 0);
    applyPose(h, { ...POSES.wall, lift: sim > 0.02 ? 0.4 * Math.sin(Math.PI * clamp((sim - 0.02) / 0.55)) : 0 });
  });
  placeKeeper(-0.4, 0.5, V(...FB.spec.p0), 1.35, a, 1, 1.2);
  const s = SHOT_LIST[3];
  const k = smooth(s.t0, s.t1, t);
  camera.fov = 42; camera.up.set(0, 0, -1);
  camera.position.set(1.6, lerp(60, 57, k), 11.5);
  camera.lookAt(1.6, 0, 11.5);
  camera.updateProjectionMatrix();
  renderer.render(S, camera);

  // trail coloured by how sharply it is curving
  const steps = 90;
  const tEnd = Math.min(sim, FB.Tg);
  if (tEnd > 0.01) {
    let prev = null;
    for (let i = 0; i <= steps; i++) {
      const tt = tEnd * i / steps;
      const p = FB.at(tt).p; p.y = 0.05;
      const q = project(p);
      if (prev) {
        const kk = clamp((curvatureAt(FB, tt) - KB0) / (KB1 - KB0));
        const col = kk < 0.5 ? `rgb(${Math.round(lerp(80, 255, kk * 2))},${Math.round(lerp(220, 214, kk * 2))},${Math.round(lerp(255, 10, kk * 2))})`
          : `rgb(255,${Math.round(lerp(214, 70, (kk - 0.5) * 2))},${Math.round(lerp(10, 40, (kk - 0.5) * 2))})`;
        fx.strokeStyle = 'rgba(0,0,0,0.55)'; fx.lineWidth = 22; fx.lineCap = 'round';
        fx.beginPath(); fx.moveTo(prev.x, prev.y); fx.lineTo(q.x, q.y); fx.stroke();
        fx.strokeStyle = col; fx.lineWidth = 12;
        fx.beginPath(); fx.moveTo(prev.x, prev.y); fx.lineTo(q.x, q.y); fx.stroke();
      }
      prev = q;
    }
  }
  // "no spin" straight line for reference
  const p0 = V(...FB.spec.p0);
  const dirH = FB.v0.clone(); dirH.y = 0; dirH.normalize();
  const nl = smooth(sharpT.t0 + 0.1, sharpT.t0 + 0.5, t) * (1 - smooth(SHOT_LIST[3].t1 - 0.6, SHOT_LIST[3].t1 - 0.2, t) * 0.5);
  if (nl > 0) {
    const a0 = project(p0.clone().setY(0.05)), a1 = project(p0.clone().addScaledVector(dirH, 31 / -dirH.z * Math.min(1, smooth(0, 0.6, sim) + 0.15)).setY(0.05));
    fx.save(); fx.globalAlpha = nl * 0.85; fx.setLineDash([22, 18]); fx.strokeStyle = '#fff'; fx.lineWidth = 7;
    fx.beginPath(); fx.moveTo(a0.x, a0.y); fx.lineTo(a1.x, a1.y); fx.stroke(); fx.restore();
    const lp = project(p0.clone().addScaledVector(dirH, 7 / -dirH.z).setY(0.05));
    label(fx, 'NO SPIN', Math.min(940, lp.x + 120), lp.y, { size: 42, alpha: nl * 0.9 });
  }
  // speed + curve meters
  const vNow = FB.vel(Math.min(sim, FB.Tg)).length() * 3.6;
  const kNow = clamp((curvatureAt(FB, clamp(sim, 0.01, FB.Tg - 0.01)) - KB0) / (KB1 - KB0));
  const m = smooth(SHOT_LIST[3].t0 + 0.1, SHOT_LIST[3].t0 + 0.4, t);
  fx.save(); fx.globalAlpha = m;
  fx.fillStyle = 'rgba(8,14,28,0.82)'; fx.strokeStyle = 'rgba(255,255,255,0.85)'; fx.lineWidth = 4;
  fx.beginPath(); fx.roundRect(110, 180, 860, 190, 34); fx.fill(); fx.stroke();
  fx.restore();
  if (m > 0) {
    label(fx, 'SPEED', 300, 230, { size: 38, alpha: m, color: '#9fb3d1', strokeW: 0 });
    label(fx, `${Math.round(vNow)} km/h`, 300, 305, { size: 66, alpha: m, strokeW: 0 });
    label(fx, 'CURVE', 735, 230, { size: 38, alpha: m, color: '#9fb3d1', strokeW: 0 });
    fx.save(); fx.globalAlpha = m;
    fx.fillStyle = 'rgba(255,255,255,0.15)'; fx.beginPath(); fx.roundRect(585, 280, 300, 46, 23); fx.fill();
    const col = kNow < 0.5 ? '#ffd60a' : '#ff5a36';
    fx.fillStyle = sim > 0 ? col : 'rgba(0,0,0,0)';
    fx.beginPath(); fx.roundRect(585, 280, Math.max(46, 300 * (0.08 + 0.92 * kNow)), 46, 23); fx.fill();
    fx.restore();
  }
  const tw = wordT('sharper', 'sharper');
  const sh = smooth(tw - 0.1, tw + 0.15, t);
  if (sh > 0) {
    const q = project(FB.at(FB.Tg - 0.25).p.setY(0));
    label(fx, 'SHARPER!', Math.min(860, Math.max(220, q.x - 170)), q.y + 40, { size: 64, color: '#ff5a36', alpha: sh, scale: lerp(0.6, 1, easeOutBack(clamp((t - tw + 0.1) / 0.3))) });
  }
}

// ---------------------------------------------------------------- shot: WIDE (behind the goal)
const wideT = (() => {
  const s = SHOT_LIST[4];
  const tk = s.t0 + 0.35, tg = wordT('wide', 'second') + 0.05;
  return monotone([s.t0, tk, tg, s.t1 + 0.5], [-0.3, 0, FA.Tg, FA.Tg + 0.5]);
})();
function shotWide(t) {
  setupModernKits(); stadiumCommon();
  const a = wideT(t), sim = Math.max(0, a);
  const st = placeBall(FA, sim, 0.3);
  poseKicker(rigA, a);
  placeWall(WALL_A.xs, WALL_A.z, V(...FA.spec.p0), a);
  placeKeeper(0.1, 0.5, V(...FA.spec.p0), 9, a, 1, 0.9);
  const s = SHOT_LIST[4];
  camera.fov = 62; camera.up.set(0, 1, 0);
  camera.position.set(lerp(3.45, 3.3, smooth(s.t0, s.t1, t)), 1.3, lerp(-4.4, -4.1, smooth(s.t0, s.t1, t)));
  // follow the ball harder as it gets close, so the net bulge lands in frame
  const look = V(4.4, 1.4, 14).lerp(st.p, 0.3 + 0.62 * smooth(0.45, 0.97, sim / FA.Tg));
  camera.lookAt(look);
  camera.updateProjectionMatrix();
  renderer.render(S, camera);
  // where the ball is heading right now (straight-line projection of its velocity)
  if (sim > 0.05 && sim < FA.Tg - 0.03) {
    const v = FA.vel(sim); const p = st.p;
    const k = -p.z / v.z;
    const hit = p.clone().addScaledVector(v, k); hit.y = Math.max(0.3, Math.min(hit.y, 2.2));
    const inside = Math.abs(hit.x) < GOAL.half - 0.1;
    const A = project(p), B = project(hit);
    const al = smooth(0.05, 0.15, sim) * (1 - smooth(FA.Tg - 0.12, FA.Tg - 0.03, sim));
    fx.save(); fx.globalAlpha = al * 0.95;
    fx.setLineDash([20, 16]); fx.lineWidth = 7; fx.strokeStyle = inside ? '#3ddc84' : '#ff5252';
    fx.beginPath(); fx.moveTo(A.x, A.y); fx.lineTo(B.x, B.y); fx.stroke(); fx.setLineDash([]);
    fx.fillStyle = inside ? '#3ddc84' : '#ff5252';
    fx.strokeStyle = '#000'; fx.lineWidth = 6; fx.beginPath(); fx.arc(B.x, B.y, 16, 0, Math.PI * 2); fx.fill(); fx.stroke();
    fx.restore();
    label(fx, inside ? 'IN' : 'WIDE?', B.x, B.y - 60, { size: 54, color: inside ? '#3ddc84' : '#ff5252', alpha: al });
  }
}

// ---------------------------------------------------------------- shot: 1997
const C97 = { boy: V(8.6, 0, -1.2), wallXs: null };
const rigC = kickerRig(FC);
const carlosT = (() => {
  const s = SHOT_LIST[5];
  const tk = wordT('carlos', 'curved') + 0.12;
  const tDuck = wordT('carlos', 'ducked');
  const sDuck = 0.84;
  return { tk, tDuck, sDuck, map: monotone([s.t0, tk, tk + 1.2, tDuck, s.t1 + 0.5], [-1.9, 0, 0.42, sDuck, sDuck + (s.t1 + 0.5 - tDuck) * 0.2]) };
})();
const boyT = (() => {
  const s = SHOT_LIST[6];
  const tg = wordT('wentin', 'went') + 0.02;
  const s0 = carlosT.map(s.t0);
  return { tg, map: monotone([s.t0, tg, tg + 2], [s0, FC.Tg + 0.02, FC.Tg + 0.75]) };
})();
function setup97() {
  setKit(kicker, { shirt: 0xf7d417, shorts: 0x1d3fa8, socks: 0xffffff });
  wall.forEach((h) => setKit(h, { shirt: 0x1b2a6b, shorts: 0xffffff, socks: 0xd62828 }));
  setKit(keeper, { shirt: 0x5b5b5b, socks: 0x222222, arms: 0x5b5b5b, shorts: 0x222222 });
}
const WALL_C = (() => {
  const p = V(...FC.spec.p0), post = V(3.66, 0, 0);
  const d = post.clone().sub(p).normalize();
  const c = p.clone().addScaledVector(d, 9.15);
  const perp = V(-d.z, 0, d.x);
  return [-1.1, -0.55, 0, 0.55, 1.1].map((k) => c.clone().addScaledVector(perp, k));
})();
function scene97(sim, a) {
  setup97();
  stadiumCommon();
  ballboy.holder.visible = true;
  const st = placeBall(FC, sim, 0.32);
  poseKicker(rigC, a);
  wall.forEach((h, i) => {
    const p = WALL_C[i]; if (!p) { h.holder.visible = false; return; }
    h.holder.position.copy(p); h.holder.rotation.set(0, 0, 0);
    h.root.rotation.set(0, faceAngle(FC.spec.p0[0] - p.x, FC.spec.p0[2] - p.z), 0);
    applyPose(h, { ...POSES.wall, lift: sim > 0.02 ? 0.4 * Math.sin(Math.PI * clamp((sim - 0.02) / 0.55)) : 0 });
  });
  placeKeeper(-0.2, 0.6, V(...FC.spec.p0), 1.12, sim, 1, 0.9);
  const duck = smooth(carlosT.sDuck - 0.05, carlosT.sDuck + 0.1, sim);
  const peek = smooth(FC.Tg + 0.25, FC.Tg + 0.6, sim);
  poseBallboy(C97.boy, duck, peek);
  return st;
}
// faint motion trail behind the ball so it reads on a phone screen
function ballTrail(F, sim, len = 0.1) {
  if (sim <= 0.01 || sim > F.Tg + 0.03) return;
  const pts = [];
  for (let i = 0; i <= 12; i++) pts.push(project(F.at(Math.max(0, sim - len + len * i / 12)).p));
  fx.save(); fx.lineCap = 'round';
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].behind || pts[i - 1].behind) continue;
    const f = i / pts.length;
    fx.strokeStyle = `rgba(255,255,255,${0.55 * f})`; fx.lineWidth = 2 + 10 * f;
    fx.beginPath(); fx.moveTo(pts[i - 1].x, pts[i - 1].y); fx.lineTo(pts[i].x, pts[i].y); fx.stroke();
  }
  fx.restore();
}
function retro(frame, k = 1) {
  glc.style.filter = `sepia(${0.42 * k}) saturate(${1 - 0.3 * k}) contrast(${1 + 0.08 * k}) brightness(${1 - 0.03 * k})`;
  grain(frame, 0.16 * k);
}
function stamp1997(t, t0) {
  const al = smooth(t0 + 0.05, t0 + 0.35, t);
  label(fx, '1997', 130, 300, { size: 92, align: 'left', alpha: al, font: 'InterB', strokeW: 16 });
  label(fx, 'FRANCE', 134, 372, { size: 40, align: 'left', alpha: al * 0.9, color: '#f7d417', strokeW: 10 });
}
function shotCarlos(t, frame) {
  const a = carlosT.map(t), sim = Math.max(0, a);
  const st = scene97(sim, a);
  const s = SHOT_LIST[5];
  const p0 = V(...FC.spec.p0);
  // establishing push-in behind the kicker, then crane along behind the ball
  const k = smooth(s.t0, carlosT.tk, t);
  const est = V(lerp(-2.8, -1.2, k), lerp(4.2, 3.2, k), lerp(p0.z + 15, p0.z + 10.5, k));
  const estLook = V(4.0, 0.9, 6);
  const lagT = Math.max(0, sim - 0.12);
  const chase = FC.at(lagT).p.clone().add(V(-1.3, 1.5, 4.8));
  chase.y = Math.max(chase.y, 1.8);
  const chaseLook = st.p.clone().lerp(V(5.5, 1.0, -1), 0.45);
  const f = smooth(0.02, 0.35, sim);
  camera.fov = 55; camera.up.set(0, 1, 0);
  camera.position.copy(vlerp(est, chase, f));
  camera.lookAt(vlerp(estLook, chaseLook, f));
  camera.updateProjectionMatrix();
  renderer.render(S, camera);
  ballTrail(FC, sim);
  retro(frame);
  stamp1997(t, s.t0);
}
function shotBallboy(t, frame) {
  const sim = boyT.map(t);
  const st = scene97(sim, 5);
  const s = SHOT_LIST[6];
  const head = C97.boy.clone().add(V(0, 0.9, 0));
  camera.fov = 55; camera.up.set(0, 1, 0);
  const k = smooth(s.t0, boyT.tg, t);
  camera.position.copy(V(lerp(11.2, 10.6, k), lerp(0.95, 1.05, k), lerp(-3.6, -3.9, k)));
  const pre = st.p.clone().lerp(head, 0.45); pre.y = lerp(pre.y, 1.0, 0.5);
  const post = V(2.6, 1.0, -1.0);
  camera.lookAt(vlerp(pre, post, smooth(FC.Tg - 0.22, FC.Tg + 0.05, sim)));
  camera.updateProjectionMatrix();
  renderer.render(S, camera);
  ballTrail(FC, sim);
  retro(frame);
  stamp1997(t, s.t0 - 1);
}

// ---------------------------------------------------------------- frame
const SHOT_FN = { hook: shotHook, spin: shotSpin, lab: shotLab, sharper: shotSharper, wide: shotWide, carlos: shotCarlos, ballboy: shotBallboy };
window.renderFrame = (t) => {
  const frame = Math.round(t * 30);
  const shot = SHOT_LIST.find((s) => t >= s.t0 && t < s.t1) ?? SHOT_LIST[SHOT_LIST.length - 1];
  bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H);
  glc.style.filter = 'none';
  renderer.setClearColor(0x000000, 0);
  if (shot.id !== 'lab') { bg.fillStyle = '#000'; bg.fillRect(0, 0, W, H); }
  SHOT_FN[shot.id](t, frame);
  vignette(shot.id === 'lab' ? 0.3 : 0.38);
  // quick white flash into the 1997 flashback
  const fl = SHOT_LIST[5].t0;
  if (t >= fl - 0.05 && t < fl + 0.3) {
    fx.fillStyle = `rgba(255,255,255,${0.85 * (1 - smooth(fl, fl + 0.3, t))})`; fx.fillRect(0, 0, W, H);
  }
  drawCaptions(t);
  return shot.id;
};
// exact times (in narration seconds) of sound-worthy moments, for the audio mix
function invert(fn, target, a, b) { // first t in [a,b] with fn(t) >= target (fn increasing)
  for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (fn(m) < target) a = m; else b = m; }
  return (a + b) / 2;
}
window.EVENTS = (() => {
  const S5 = SHOT_LIST[5], S6 = SHOT_LIST[6];
  let pass = S6.t0, best = 1e9;
  for (let t = S6.t0; t < boyT.tg; t += 0.01) {
    const d = FC.at(boyT.map(t)).p.distanceTo(C97.boy.clone().add(V(0, 1, 0)));
    if (d < best) { best = d; pass = t; }
  }
  return {
    cuts: SHOT_LIST.map((x) => x.t0),
    hook_kick: invert(hookT, 0, 0, SHOT_LIST[0].t1), hook_net: invert(hookT, FA.tHit, 0, SHOT_LIST[0].t1 + 0.5),
    spin_kick: spinShot.tc,
    with: LABT.with, against: LABT.against, flung: LABT.flung, pushed: LABT.pushed, magnus: LABT.magnusWord,
    sharp_kick: sharpT.t0, sharp_net: invert(sharpT.map, FB.tHit, sharpT.t0, SHOT_LIST[3].t1 + 1),
    wide_kick: invert(wideT, 0, SHOT_LIST[4].t0, SHOT_LIST[4].t1), wide_net: invert(wideT, FA.tHit, SHOT_LIST[4].t0, SHOT_LIST[4].t1 + 1),
    flash97: S5.t0, c_kick: carlosT.tk, duck: carlosT.tDuck, boy_pass: pass,
    c_net: invert(boyT.map, FC.tHit, S6.t0, S6.t1), ten: wordT('spin', 'ten'), sharper_word: wordT('sharper', 'sharper'),
    wentin: SEG.wentin.start, end: TL.duration,
  };
})();
window.TIMELINE = TL;
window.CHUNKS = CHUNKS;
window.SHOT_LIST = SHOT_LIST;
window.READY = true;
