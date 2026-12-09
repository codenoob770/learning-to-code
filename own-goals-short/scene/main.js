// "This team lost a soccer game 149-0... and every single goal was an own goal." A 3D explainer short,
// rendered frame by frame. Reuses the stadium, players, ball and ball physics from ../../soccer-short/scene.
// Kits are neutral stand-ins (red = SOE, blue = Adema); the scenes are illustrations, not footage.
import * as THREE from 'three';
import { RoomEnvironment } from '/soccer-short/node_modules/three/examples/jsm/environments/RoomEnvironment.js';
import { aimShot, sampleAt, timeAtZ, BALL_R } from '/soccer-short/scene/physics.js';
import {
  makeBall, makeStadium, makeGoal, makeHuman, applyPose, mixPose, POSES, runPose, kickPose, faceAngle, rng,
} from '/soccer-short/scene/world.js';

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
{ // "why" is two shots: the referee, then the lost title
  const i = SHOT_LIST.findIndex((s) => s.id === 'why'), w = SHOT_LIST[i], tS = wordT('why', 'they', 1) - 0.03;
  SHOT_LIST.splice(i, 1, { id: 'why', t0: w.t0, t1: tS }, { id: 'title', t0: tS, t1: w.t1 });
}
const ORDER = SHOT_LIST.map((s) => s.id);
const SH = Object.fromEntries(SHOT_LIST.map((s) => [s.id, s]));

// ---------------------------------------------------------------- world
const stadium = makeStadium(renderer, { boards: ['OWN GOAL', 'PROTEST', '149-0', 'FULL TIME', 'WHY?!', 'RECORD', 'KICK-OFF', 'OOPS'] });
const S = stadium.scene;
const goal = makeGoal(); S.add(goal);
const ball = makeBall(renderer); S.add(ball);
const KIT = {
  soe: { shirt: 0xd62828, shorts: 0x161616, socks: 0xd62828, boots: 0x111111 },
  ade: { shirt: 0x1f5fd6, shorts: 0xffffff, socks: 0x1f5fd6, boots: 0xf2f2f2 },
  ref: { shirt: 0x141414, shorts: 0x141414, socks: 0x141414, boots: 0x111111 },
  coach: { shirt: 0xb71c1c, arms: 0xb71c1c, shorts: 0x1c1c1f, legs: 0x1c1c1f, socks: 0x1c1c1f, boots: 0x111111 },
};
const SKINS = [0x8d5524, 0xc68642, 0x6b3e1f, 0xa0662f, 0x7a4a26, 0xb57a45];
const reds = [0, 1, 2, 3].map((i) => makeHuman({ ...KIT.soe, skin: SKINS[i % 6], hair: 0x111111 }));
const blues = [0, 1, 2, 3, 4].map((i) => makeHuman({ ...KIT.ade, skin: SKINS[(i + 2) % 6], hair: 0x111111 }));
const ref = makeHuman({ ...KIT.ref, skin: SKINS[1], hair: 0x161616 });
const coach = makeHuman({ ...KIT.coach, skin: SKINS[4], hair: 0x111111 });
const PEOPLE = [...reds, ...blues, ref, coach];
for (const h of PEOPLE) S.add(h.holder);
const camera = new THREE.PerspectiveCamera(60, W / H, 0.05, 600);

function hideAll() {
  for (const h of PEOPLE) h.holder.visible = false;
  ball.visible = false; ball.scale.setScalar(1);
  goal.userData.setBulge(null, 0, V(0, 0, -1));
}

// ---------------------------------------------------------------- ball flights
// aim from p0 so the ball centre passes through tgt = [x, y, z] (z = 0 is the goal line). No spin, so shifting along z is exact.
function aimAt(p0, speed, tgt, kd = 0.013) {
  const K = aimShot({ p0: [p0[0], p0[1], p0[2] - tgt[2]], speed, spin: 0, kd, km: 0, target: [tgt[0], tgt[1]] });
  const Sm = K.samples.map((s) => ({ ...s, p: [s.p[0], s.p[1], s.p[2] + tgt[2]] }));
  return { v0: V(...K.v0), Sm, Tc: timeAtZ(Sm, tgt[2]) };
}
// a shot that ends up in the net (with net bulge)
function goalFlight(tx, ty, speed, o = {}) {
  const p0 = o.p0, kd = o.kd ?? 0.013;
  const { v0, Sm, Tc: Tg } = aimAt(p0, speed, [tx, ty, 0], kd);
  const g = sampleAt(Sm, Tg);
  const v = V(...g.v), sp = v.length(), dir = v.clone().normalize(), pg = V(...g.p);
  let tHit = 0;
  for (let k = 0; k < 600; k++) {
    const p = pg.clone().addScaledVector(v, k * 0.001);
    if (p.z <= goal.userData.backZ(Math.max(BALL_R, p.y)) + BALL_R) { tHit = k * 0.001; break; }
  }
  const pHit = pg.clone().addScaledVector(v, tHit);
  const outDir = V(dir.x, 0, dir.z).normalize();
  const Smax = o.bulge ?? 0.62;
  return {
    p0: V(...p0), v0, Sm, Tg, tHit: Tg + tHit, outDir, spin: o.spin ?? 18, axis: o.axis ?? V(1, 0, 0),
    at(t) {
      if (t <= Tg) return { p: V(...sampleAt(Sm, Math.max(0, t)).p), bulge: 0 };
      if (t <= Tg + tHit) { const p = pg.clone().addScaledVector(v, t - Tg); p.y = Math.max(BALL_R, p.y); return { p, bulge: 0 }; }
      const u = t - Tg - tHit, tau = Smax / sp;
      const push = Smax * (1 - Math.exp(-u / tau));
      const relax = u > 0.1 ? Math.exp(-(u - 0.1) / 0.5) : 1;
      const out = push * (0.3 + 0.7 * relax);
      const y = Math.max(BALL_R, pHit.y - 0.5 * 9.81 * Math.max(0, u - 0.07) ** 2);
      const p = V(pHit.x + outDir.x * out, y, pHit.z + outDir.z * out);
      return { p, bulge: out, c: V(p.x - outDir.x * (out + BALL_R * 0.7), p.y, p.z - outDir.z * (out + BALL_R * 0.7)) };
    },
    spinAngle(t) { return this.spin * Math.min(Math.max(0, t), this.tHit + 0.1); },
  };
}
function placeBall(F, t) {
  const st = F.at(t);
  ball.visible = true;
  ball.position.copy(st.p);
  ball.userData.mesh.quaternion.setFromAxisAngle(F.axis, F.spinAngle(t));
  if (st.bulge > 0) goal.userData.setBulge(st.c, st.bulge, F.outDir);
  else goal.userData.setBulge(null, 0, F.outDir ?? V(0, 0, -1));
  return st;
}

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
// before the kick, the ball is dribbled along in front of the runner and settles on p0 at the plant
function dribble(rig, a, speed) {
  const runT = Math.max(0, KICK_PH0 - a);
  const touch = 0.22 * (1 - Math.cos(runT * 2 * Math.PI * 1.7)) * smooth(0.05, 0.45, runT);
  const d = -runT * speed * 0.98 + touch;
  ball.visible = true;
  ball.position.copy(rig.p0).addScaledVector(rig.bdir, d);
  const axis = V(rig.bdir.z, 0, -rig.bdir.x).normalize();
  ball.userData.mesh.quaternion.setFromAxisAngle(axis, d / BALL_R);
  goal.userData.setBulge(null, 0, V(0, 0, -1));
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
const AKIMBO = { ...POSES.stand, shX: [-0.3, -0.3], shZ: [-0.55, 0.55], elX: [1.6, 1.6] };
const SIT = { hipX: [1.45, 1.38], knee: [-0.1, -0.25], hipZ: [-0.12, 0.12], torsoX: 0.32, headX: -0.1, shX: [-0.6, -0.6], shZ: [-0.3, 0.3], elX: [0.1, 0.1], lift: -0.1 };
function angry(k, ph) {
  const s = Math.sin(ph), c = Math.cos(ph * 1.3);
  if (k === 0) return { ...POSES.stand, torsoX: -0.2, headX: -0.15, shX: [1.15 + 0.45 * s, 0.95 + 0.45 * c], shZ: [-0.3, 0.3], elX: [1.25, 1.45] };
  if (k === 1) return { ...POSES.stand, torsoX: -0.1, headX: -0.12, shX: [0.55, 0.55], shZ: [-1.05 - 0.15 * s, 1.05 + 0.15 * s], elX: [0.75, 0.75] };
  if (k === 2) return { ...POSES.stand, torsoX: 0.08, headX: 0.2, shX: [2.65, 2.65], shZ: [-0.45, 0.45], elX: [2.1, 2.1] };
  return { ...POSES.stand, torsoX: -0.25, headX: -0.1, shX: [1.55 + 0.25 * s, 0.2], shZ: [-0.1, 0.25], elX: [0.15, 0.35] };
}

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
function starPath(ctx, x, y, r, n = 5) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}
// faint motion trail behind the ball so it reads on a phone screen
function ballTrail(F, sim, len = 0.08, alpha = 0.55) {
  if (sim <= 0.01 || sim > F.tHit + 0.03) return;
  const pts = [];
  for (let i = 0; i <= 12; i++) pts.push(project(F.at(Math.max(0, sim - len + len * i / 12)).p));
  fx.save(); fx.lineCap = 'round';
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].behind || pts[i - 1].behind) continue;
    const f = i / pts.length;
    fx.strokeStyle = `rgba(255,255,255,${alpha * f})`; fx.lineWidth = 2 + 10 * f;
    fx.beginPath(); fx.moveTo(pts[i - 1].x, pts[i - 1].y); fx.lineTo(pts[i].x, pts[i].y); fx.stroke();
  }
  fx.restore();
}

// ---------------------------------------------------------------- the scoreboard (big in the hook/ending, a small bug elsewhere)
const mixHex = (a, b, f) => {
  const A = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)), B = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * f)).join(',')})`;
};
function scoreboard(x, y, s, a, b, o = {}) {
  const w = 1000, h = 168, side = 250;
  fx.save();
  fx.globalAlpha = o.alpha ?? 1;
  fx.translate(x, y); fx.scale(s, s);
  fx.shadowColor = 'rgba(0,0,0,0.55)'; fx.shadowBlur = 34; fx.shadowOffsetY = 12;
  fx.fillStyle = '#0b1120';
  fx.beginPath(); fx.roundRect(-w / 2, -h / 2, w, h, 32); fx.fill();
  fx.shadowColor = 'transparent';
  fx.save();
  fx.beginPath(); fx.roundRect(-w / 2, -h / 2, w, h, 32); fx.clip();
  fx.fillStyle = '#1f5fd6'; fx.fillRect(-w / 2, -h / 2, side, h);
  fx.fillStyle = '#d62828'; fx.fillRect(w / 2 - side, -h / 2, side, h);
  const g = fx.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.15)');
  fx.fillStyle = g; fx.fillRect(-w / 2, -h / 2, w, h);
  fx.restore();
  fx.strokeStyle = 'rgba(255,255,255,0.9)'; fx.lineWidth = 5;
  fx.beginPath(); fx.roundRect(-w / 2, -h / 2, w, h, 32); fx.stroke();
  fx.textBaseline = 'middle'; fx.textAlign = 'center'; fx.fillStyle = '#fff';
  fx.font = '900 60px InterB, sans-serif';
  fx.fillText('ADEMA', -w / 2 + side / 2, 5);
  fx.fillText('SOE', w / 2 - side / 2, 5);
  const num = (txt, nx, align, flash, bump) => { // grows from its own centre so it never runs into the team names
    fx.save(); fx.font = '900 112px InterB, sans-serif';
    const tw = fx.measureText(txt).width;
    fx.translate(align === 'right' ? nx - tw / 2 : nx + tw / 2, 10); fx.scale(1 + 0.15 * bump, 1 + 0.15 * bump);
    fx.textAlign = 'center';
    fx.fillStyle = mixHex('#ffffff', flash.color ?? '#ffd60a', flash.f ?? 0);
    fx.fillText(txt, 0, 0); fx.restore();
  };
  num(String(a), -42, 'right', o.flashA ?? {}, o.bumpA ?? 0);
  fx.fillStyle = '#7d879b'; fx.font = '900 90px InterB, sans-serif'; fx.textAlign = 'center'; fx.fillText('–', 0, 4);
  num(String(b), 42, 'left', o.flashB ?? {}, o.bumpB ?? 0);
  fx.restore();
}
const BUG = { x: W / 2, y: 175, s: 0.6 };

// how many goals the scoreboard shows: each visible own goal rolls the counter up (the video fast-forwards)
const STEPS = [];
function addStep(t, v) { STEPS.push({ t, v }); STEPS.sort((a, b) => a.t - b.t); }
function scoreAt(t) {
  let prev = 0, val = 0;
  for (const s of STEPS) {
    if (t < s.t) break;
    val = lerp(prev, s.v, smooth(s.t, s.t + 0.28, t));
    prev = s.v;
  }
  return Math.floor(val + 1e-6);
}
function lastStep(t) { let k = null; for (const s of STEPS) if (t >= s.t) k = s; return k; }
function scoreBug(t, al = 1) {
  const k = lastStep(t);
  const f = k ? 1 - smooth(k.t, k.t + 0.55, t) : 0;
  scoreboard(BUG.x, BUG.y, BUG.s, scoreAt(t), 0, { alpha: al, flashA: { f }, bumpA: k ? Math.sin(Math.PI * clamp((t - k.t) / 0.25)) * 0.6 : 0 });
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
function cam(pos, look, fov = 60) {
  camera.fov = fov; camera.up.set(0, 1, 0);
  camera.position.copy(pos); camera.lookAt(look);
  camera.updateProjectionMatrix();
}
function shake(t, t0, amp = 0.012) {
  if (t < t0) return;
  const k = Math.exp(-(t - t0) * 9);
  camera.rotation.z += amp * k * Math.sin((t - t0) * 70);
  camera.rotation.x += amp * 0.6 * k * Math.sin((t - t0) * 53 + 1);
}

// ================================================================= HOOK: an own goal at 148-0 -> 149-0
const P_HOOK = [1.5, BALL_R, 9.2];
const F_HOOK = goalFlight(0.3, 1.38, 21, { p0: P_HOOK, spin: 16 });
const rigHook = kickerRig(reds[0], F_HOOK.v0, P_HOOK, 0.12);
const hookT = (() => {
  const tk = 1.15, tg = wordT('hook', '149');
  return { tk, tg, runFor: tk * 0.95, map: monotone([0, tk, tg, SH.hook.t1 + 0.4], [-tk * 0.95, 0, F_HOOK.tHit, F_HOOK.tHit + 0.85]) };
})();
const HOOK_CAM = [V(0.1, 1.3, -3.9), V(0.55, 1.05, 10), 38];
function behindNet(t, a, sim) {
  // the losing team's player (red) and the winners (blue) standing around
  const bp = ball.position;
  standAt(reds[1], -5.2, 15.5, facing(-5.2, 15.5, 0, 0), POSES.stand, bp);
  standAt(blues[0], -3.4, 21, facing(-3.4, 21, 0, 0), AKIMBO, bp);
  standAt(blues[1], 3.2, 23.5, facing(3.2, 23.5, 0, 0), POSES.stand, bp);
  standAt(blues[2], 7.2, 18.5, facing(7.2, 18.5, 0, 0), AKIMBO, bp);
  standAt(blues[3], -8.5, 26, facing(-8.5, 26, 0, 0), POSES.stand, bp);
}
function shotHook(t) {
  hideAll();
  const a = hookT.map(t), sim = Math.max(0, a);
  poseKicker(rigHook, a, hookT.runFor, 5.0);
  if (a < 0) dribble(rigHook, a, 5.0); else placeBall(F_HOOK, sim);
  behindNet(t, a, sim);
  const k = smooth(0, SH.hook.t1, t);
  const kp = smooth(hookT.tg, SH.hook.t1, t);
  cam(HOOK_CAM[0].clone().add(V(0, 0, 0.35 * k)), HOOK_CAM[1], lerp(HOOK_CAM[2], 31, kp));
  shake(t, hookT.tg, 0.01);
  renderer.render(S, camera);
  ballTrail(F_HOOK, sim);
  // "THIS TEAM" -> the red player
  const tTeam = wordT('hook', 'team');
  const al = clamp(pop(t, tTeam - 0.12)) * (1 - smooth(hookT.tk - 0.15, hookT.tk + 0.1, t));
  if (al > 0) {
    const hp = project(reds[0].holder.position.clone().add(V(0, 2.05, 0)));
    const p = pop(t, tTeam - 0.12);
    label(fx, 'THIS TEAM', hp.x, hp.y - 150, { size: 66, color: '#ff5252', scale: p, alpha: al });
    arrow(fx, hp.x, hp.y - 105, hp.x, hp.y - 8, { color: '#ff5252', alpha: al, width: 12 });
  }
  const tg = hookT.tg, tz = wordT('hook', 'zero');
  scoreboard(W / 2, 300, 1.0, t < tg ? 148 : 149, 0, {
    flashA: { f: t >= tg ? 1 - smooth(tg + 0.3, tg + 1.0, t) : 0 }, bumpA: Math.sin(Math.PI * clamp((t - tg) / 0.3)),
    flashB: { f: t >= tz ? 1 - smooth(tz + 0.4, tz + 0.9, t) : 0, color: '#ff5252' }, bumpB: Math.sin(Math.PI * clamp((t - tz) / 0.3)),
  });
}

// ================================================================= TWIST: own goal montage
const TWIST = [
  { p0: [-6.5, BALL_R, 8.5], tgt: [1.5, 0.7], sp: 22, cam: [V(-9.4, 1.35, 12.2), V(1.0, 0.9, 0), 40], score: 23 },
  { p0: [2.6, BALL_R, 15], tgt: [-2.3, 1.6], sp: 24, cam: [V(5.2, 6.5, 24.5), V(-0.4, 0.8, 4.5), 44], score: 88 },
  { p0: [1.8, BALL_R, 8.4], tgt: [-2.35, 0.5], sp: 21, cam: [V(-3.4, 0.45, -2.75), V(0.3, 0.8, 8), 54], score: 148 },
].map((m) => { const F = goalFlight(m.tgt[0], m.tgt[1], m.sp, { p0: m.p0 }); return { ...m, F, rig: kickerRig(reds[1], F.v0, m.p0, 0.3) }; });
const twistT = (() => {
  const s = SH.twist, slot = (s.t1 - s.t0) / TWIST.length, spd = 1.3;
  return { slot, spd, local: (t) => { const i = Math.min(TWIST.length - 1, Math.floor((t - s.t0) / slot)); return { i, a: (t - s.t0 - i * slot) * spd - 0.25 }; } };
})();
const twistNet = (i) => SH.twist.t0 + i * twistT.slot + (TWIST[i].F.tHit + 0.25) / twistT.spd;
function shotTwist(t) {
  hideAll();
  const { i, a } = twistT.local(t), m = TWIST[i], sim = Math.max(0, a);
  poseKicker(m.rig, a, 0.3, 4.5);
  if (a < 0) dribble(m.rig, a, 4.5); else placeBall(m.F, sim);
  const bp = ball.position;
  standAt(blues[0], m.p0[0] + 4, m.p0[2] + 7, facing(m.p0[0] + 4, m.p0[2] + 7, 0, 0), AKIMBO, bp);
  standAt(blues[1], m.p0[0] - 3, m.p0[2] + 9, facing(m.p0[0] - 3, m.p0[2] + 9, 0, 0), POSES.stand, bp);
  cam(m.cam[0], m.cam[1], m.cam[2]);
  shake(t, twistNet(i), 0.01);
  renderer.render(S, camera);
  ballTrail(m.F, sim);
  const tn = twistNet(i);
  scoreboard(BUG.x, BUG.y, BUG.s, t < tn ? m.score : m.score + 1, 0, { flashA: { f: t >= tn ? 1 - smooth(tn, tn + 0.4, t) : 0 }, bumpA: Math.sin(Math.PI * clamp((t - tn) / 0.25)) * 0.6 });
  if (i < TWIST.length - 1) stamp('OWN GOAL!', W / 2 + (i ? 90 : -90), 560, t, tn, { size: 92, rot: i ? 0.08 : -0.08 });
  else stamp('OWN\nGOAL!', W / 2, 470, t, Math.min(tn, wordT('twist', 'own') + 0.05), { size: 150, rot: -0.07 });
}

// ================================================================= WHERE: 3D map, pin drops on Madagascar
const MAP = (() => {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d3768);
  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x1d3550, 1.1));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.4);
  sun.position.set(-14, 30, 12); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 90 });
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  // ocean with faint 5-degree grid lines
  const c = document.createElement('canvas'); c.width = c.height = 2048;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(1024, 1024, 100, 1024, 1024, 1300);
  grd.addColorStop(0, '#2a86d6'); grd.addColorStop(1, '#0f4a8c');
  g.fillStyle = grd; g.fillRect(0, 0, 2048, 2048);
  g.strokeStyle = 'rgba(255,255,255,0.09)'; g.lineWidth = 3;
  for (let i = 0; i <= 16; i++) { const p = i * 128; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 2048); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(2048, p); g.stroke(); }
  const otex = new THREE.CanvasTexture(c); otex.colorSpace = THREE.SRGBColorSpace; otex.anisotropy = 8;
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ map: otex, roughness: 0.55 }));
  ocean.rotation.x = -Math.PI / 2; ocean.receiveShadow = true; scene.add(ocean);
  const LAT0 = -19, LON0 = 46.5, KX = Math.cos(19 * Math.PI / 180);
  const P2 = ([lon, lat]) => new THREE.Vector2((lon - LON0) * KX, lat - LAT0);
  const P3 = (lon, lat, y = 0) => V((lon - LON0) * KX, y, -(lat - LAT0));
  const land = (pts, color, depth = 0.32) => {
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(P2)), { depth, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 2 });
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    m.rotation.x = -Math.PI / 2; m.castShadow = m.receiveShadow = true; scene.add(m); return m;
  };
  // coastlines, simplified by hand from coastal-town coordinates
  const MADA = [[49.26, -11.95], [49.45, -12.35], [49.95, -13.3], [50.2, -14.2], [50.48, -15.27], [50.2, -15.95], [49.85, -15.6], [49.72, -15.45],
    [49.6, -16.1], [49.65, -16.9], [49.4, -18.15], [48.8, -19.9], [48.34, -21.23], [48.02, -22.15], [47.83, -22.82], [47.6, -23.35], [47.1, -24.6],
    [46.98, -25.03], [46.3, -25.2], [45.6, -25.55], [45.15, -25.6], [44.7, -25.3], [44.08, -25.02], [43.95, -24.68], [43.67, -23.35], [43.6, -22.6],
    [43.37, -21.75], [44.0, -20.73], [44.28, -20.28], [44.45, -19.5], [44.25, -18.7], [44.03, -18.07], [43.95, -17.5], [44.4, -16.2], [45.33, -16.1],
    [46.32, -15.72], [47.1, -15.2], [47.75, -14.63], [48.0, -14.1], [48.45, -13.68], [48.7, -13.4], [48.95, -12.85]];
  const AFRICA = [[20, -2], [39.0, -4.5], [39.28, -6.82], [39.5, -8.9], [40.18, -10.27], [40.47, -10.77], [40.52, -12.97], [40.73, -15.03], [39.9, -16.23],
    [36.88, -17.88], [36.46, -18.58], [34.84, -19.84], [35.0, -20.6], [35.5, -21.5], [35.45, -22.1], [35.5, -23.8], [35.2, -24.5], [33.64, -25.05],
    [32.57, -25.97], [32.89, -26.86], [32.04, -28.78], [31.03, -29.86], [30.0, -31.0], [20, -36]];
  const mada = land(MADA, 0x5cc24a);
  const africa = land(AFRICA, 0x8a9a74);
  const red = new THREE.MeshStandardMaterial({ color: 0xff3b30, roughness: 0.3 });
  const pin = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 20), red); head.position.y = 2.0;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.75, 24), red); cone.rotation.x = Math.PI; cone.position.y = 0.88;
  for (const m of [head, cone]) { m.castShadow = true; pin.add(m); }
  scene.add(pin);
  return { scene, mada, africa, pin, P3, topY: 0.39 };
})();
const whereT = { tPin: wordT('where', 'madagascar') - 0.2, tDate: wordT('where', '2002') };
function shotWhere(t) {
  const s = SH.where, k = smooth(s.t0, s.t1, t);
  const pinAt = MAP.P3(46.9, -19.4, MAP.topY);
  const u = t - whereT.tPin;
  const drop = u < 0 ? 12 : u < 0.32 ? 12 * (1 - (u / 0.32) ** 2) : Math.max(0, 0.55 * Math.sin(Math.PI * clamp((u - 0.32) / 0.22))) * (u < 0.54 ? 1 : 0);
  MAP.pin.visible = u > -0.5;
  MAP.pin.position.copy(pinAt).add(V(0, drop, 0));
  MAP.pin.rotation.y = t * 1.5;
  const sq = u > 0.3 && u < 0.45 ? 1 - 0.25 * Math.sin(Math.PI * (u - 0.3) / 0.15) : 1;
  MAP.pin.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  MAP.mada.material.emissive.setRGB(0.12, 0.35, 0.08).multiplyScalar(u > 0.3 ? Math.exp(-(u - 0.3) * 3) : 0);
  const e = easeOut3(k);
  cam(vlerp(V(-6, 46, 31), V(0.95, 24, 15), e), vlerp(V(-5, 0, -1.5), V(0.95, 0, 0.1), e), 40);
  shake(t, whereT.tPin + 0.32, 0.006);
  renderer.render(MAP.scene, camera);
  // landing ripple
  if (u > 0.32 && u < 1.2) {
    const pp = project(pinAt), f = (u - 0.32) / 0.88;
    fx.save(); fx.globalAlpha = 0.8 * (1 - f); fx.strokeStyle = '#fff'; fx.lineWidth = 8;
    fx.beginPath(); fx.ellipse(pp.x, pp.y, 40 + 220 * f, (40 + 220 * f) * 0.55, 0, 0, Math.PI * 2); fx.stroke(); fx.restore();
  }
  const af = project(MAP.P3(35.2, -14.5, 0.4));
  label(fx, 'AFRICA', Math.max(160, af.x), af.y, { size: 46, color: '#e8eedf', alpha: 0.85 * (1 - smooth(s.t0 + 1.2, s.t0 + 1.8, t)), strokeW: 10 });
  const p1 = pop(t, whereT.tPin + 0.3, 0.22);
  label(fx, 'MADAGASCAR', W / 2, 300, { size: 104, color: '#ffffff', scale: p1, alpha: clamp(p1), strokeW: 20 });
  const p2 = pop(t, whereT.tDate - 0.05, 0.22);
  pill(fx, 'OCTOBER 31, 2002', W / 2, 430, { size: 58, scale: p2, alpha: clamp(p2), bg: 'rgba(255,214,10,0.95)', color: '#111', border: 'rgba(0,0,0,0.4)' });
}

// ================================================================= WHY: furious at the referee (the game before)
const REF = V(0.3, 0, 24);
const ANGRY = [
  { x: -1.3, z: 24.1, k: 0 }, { x: 1.25, z: 23.65, k: 1 }, { x: -0.7, z: 22.85, k: 3 }, { x: 0.55, z: 22.75, k: 2 },
];
function shotWhy(t) {
  hideAll();
  const s = SH.why, k = smooth(s.t0, s.t1, t);
  const ry = faceAngle(0.45, 1);
  const point = { ...POSES.stand, shX: [0.15, 0.25], shZ: [-0.12, 1.5], elX: [0.2, 0.05], torsoY: -0.1, headY: 0.35 };
  standAt(ref, REF.x, REF.z, ry, point);
  ANGRY.forEach((g, i) => {
    const h = reds[i], x = REF.x + g.x, z = REF.z - 24 + g.z;
    standAt(h, x, z, facing(x, z, REF.x, REF.z), angry(g.k, t * (7 + i) + i * 2));
    h.holder.position.y = 0.04 * Math.abs(Math.sin(t * (6 + i) + i)); // bouncing with rage
  });
  const th = lerp(0.42, 0.75, k), r = lerp(5.2, 4.6, k);
  cam(V(REF.x + Math.sin(th) * r, 2.0, REF.z + Math.cos(th) * r), REF.clone().add(V(0, 1.05, -0.3)), 48);
  renderer.render(S, camera);
  const p = pop(t, wordT('why', 'last') - 0.1, 0.2);
  pill(fx, 'THE GAME BEFORE', W / 2, 200, { size: 52, scale: p, alpha: clamp(p), bg: 'rgba(10,16,30,0.88)' });
  const tf = wordT('why', 'furious');
  if (t > tf - 0.05) {
    [0, 1, 2].forEach((i) => {
      const h = reds[i], hp = project(h.holder.position.clone().add(V(0, 2.1, 0)));
      const q = pop(t, tf - 0.05 + i * 0.08, 0.16);
      label(fx, '!!', hp.x + Math.sin(t * 30 + i) * 4, hp.y - 30, { size: 92, color: '#ff3b30', scale: q, alpha: clamp(q), rot: (i - 1) * 0.2 });
    });
  }
  const tr = wordT('why', 'referee');
  if (t > tr - 0.1) {
    const q = pop(t, tr - 0.1, 0.2), hp = project(ref.holder.position.clone().add(V(0, 2.0, 0)));
    pill(fx, 'REFEREE', hp.x, hp.y - 170, { size: 50, scale: q, alpha: clamp(q), bg: 'rgba(20,20,20,0.9)', color: '#ffd60a' });
    arrow(fx, hp.x, hp.y - 120, hp.x, hp.y - 20, { color: '#ffd60a', alpha: clamp(q), width: 12 });
  }
}

// ================================================================= TITLE: the trophy falls off its stand
const STUDIO = (() => {
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.fog = new THREE.Fog(0x0b1222, 7, 20);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x1b2438, roughness: 0.55, metalness: 0.15 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.58, 1.1, 48), new THREE.MeshStandardMaterial({ color: 0x2c3754, roughness: 0.35, metalness: 0.3 }));
  ped.position.y = 0.55; ped.castShadow = ped.receiveShadow = true; scene.add(ped);
  const gold = new THREE.MeshStandardMaterial({ color: 0xf2c14e, metalness: 1, roughness: 0.2, envMapIntensity: 1.2 });
  const prof = [[0, 0], [0.3, 0], [0.3, 0.07], [0.24, 0.09], [0.22, 0.2], [0.1, 0.24], [0.06, 0.32], [0.055, 0.5], [0.09, 0.56], [0.2, 0.6],
    [0.33, 0.74], [0.39, 0.92], [0.4, 1.08], [0.37, 1.08], [0.35, 0.94], [0.29, 0.78], [0.15, 0.66], [0, 0.64]].map(([r, y]) => new THREE.Vector2(r, y));
  const trophy = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.LatheGeometry(prof, 72), gold); cup.castShadow = true; trophy.add(cup);
  for (const sx of [-1, 1]) {
    const hnd = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 12, 32, Math.PI * 1.2), gold);
    hnd.position.set(sx * 0.43, 0.82, 0); hnd.rotation.z = sx > 0 ? -Math.PI * 0.6 : Math.PI * 0.4; hnd.castShadow = true;
    trophy.add(hnd);
  }
  trophy.scale.setScalar(1.2);
  scene.add(trophy);
  const spot = new THREE.SpotLight(0xfff0d0, 140, 0, 0.42, 0.6, 2);
  spot.position.set(1.2, 7, 3.2); spot.target.position.set(0.3, 0.8, 0); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024);
  scene.add(spot, spot.target, new THREE.HemisphereLight(0x9fb4e8, 0x0c1020, 0.7));
  return { scene, trophy, gold, ped };
})();
const titleT = { tf: wordT('why', 'cost') - 0.05, tl: wordT('why', 'title') };
function trophyAt(t) {
  const T = STUDIO.trophy, u = t - titleT.tf, base = 1.1, edge = 0.36;
  if (u < 0) { T.position.set(0, base, 0); T.rotation.set(0, t * 0.7, 0); return null; }
  const T1 = 0.34, T2 = 0.36;
  const yaw = titleT.tf * 0.7;
  if (u < T1) { // tip over the edge of the stand
    const ph = (Math.PI / 2) * (u / T1) ** 2;
    T.position.set(edge - edge * Math.cos(ph), base + edge * Math.sin(ph), 0);
    T.rotation.set(0, 0, -ph); T.rotation.y = 0; T.children[0].rotation.y = yaw;
    return null;
  }
  const v = u - T1, f = clamp(v / T2);
  const land = v >= T2;
  const y0 = base + edge, y1 = 0.48;
  const bounce = land ? 0.12 * Math.abs(Math.sin(Math.PI * clamp((v - T2) / 0.22))) * (v - T2 < 0.22 ? 1 : 0) : 0;
  T.position.set(edge + 0.55 * f + (land ? 0.25 * easeOut3((v - T2) / 0.8) : 0), lerp(y0, y1, f * f) + bounce, 0);
  T.rotation.set(0, 0, -Math.PI / 2 - 0.2 * f);
  return land ? titleT.tf + T1 + T2 : null;
}
const T_LAND = titleT.tf + 0.34 + 0.36;
function shotTitle(t) {
  const s = SH.title;
  trophyAt(t);
  const g = smooth(T_LAND, T_LAND + 0.5, t);
  STUDIO.gold.color.setHex(0xf2c14e).lerp(new THREE.Color(0x5e5e60), g);
  STUDIO.gold.metalness = lerp(1, 0.5, g);
  STUDIO.gold.roughness = lerp(0.2, 0.55, g);
  // background: dark studio with a soft glow behind the stand
  const grd = bg.createRadialGradient(W / 2, 760, 50, W / 2, 760, 1100);
  grd.addColorStop(0, '#2a3a63'); grd.addColorStop(0.5, '#121a2f'); grd.addColorStop(1, '#070b16');
  bg.fillStyle = grd; bg.fillRect(0, 0, W, H);
  const k = smooth(s.t0, s.t1, t);
  cam(V(lerp(0.1, 0.9, k), lerp(1.8, 1.7, k), lerp(5.3, 5.6, k)), V(lerp(0.4, 1.35, k), lerp(1.4, 0.95, k), 0), 44);
  shake(t, T_LAND, 0.014);
  renderer.render(STUDIO.scene, camera);
  const p = pop(t, s.t0 + 0.12, 0.2);
  pill(fx, 'THE TITLE', W / 2, 230, { size: 56, scale: p, alpha: clamp(p) * (1 - smooth(titleT.tl - 0.2, titleT.tl, t)), bg: 'rgba(242,193,78,0.95)', color: '#1a1200', border: 'rgba(0,0,0,0.35)' });
  stamp('TITLE\nLOST', W / 2, 470, t, Math.max(titleT.tl, T_LAND + 0.05), { size: 130, rot: -0.09 });
}

// ================================================================= PROTEST: the next game's kick-off, they turn around
const CENTER = [0, BALL_R, 52.5];
const protestT = (() => {
  const tTurn = wordT('protest', 'they') - 0.2, tk = wordT('protest', 'protested') + 0.1;
  return { tTurn, tk, tNext: wordT('protest', 'next') - 0.05 };
})();
// the kicker steps round the ball to face his own goal, then boots it back toward it
const KO_V0 = V(0.35, 8.8, -22);
const rigKO = kickerRig(reds[0], KO_V0, CENTER, 0.25);
function koBall(u) { // u: time since the kick
  const p = V(...CENTER).addScaledVector(KO_V0, u); p.y = Math.max(BALL_R, BALL_R + KO_V0.y * u - 4.9 * u * u);
  return p;
}
function shotProtest(t) {
  hideAll();
  const a = t - protestT.tk;
  poseKicker(rigKO, a, 0.25, 3.0);
  const h = reds[0], turnF = smooth(protestT.tTurn, protestT.tTurn + 0.45, t);
  if (turnF < 1) {
    const start = V(0.3, 0, 51.85), end = h.holder.position.clone();
    h.holder.position.copy(vlerp(start, end, turnF));
    h.root.rotation.y = lerp(Math.PI, rigKO.theta + Math.PI * 2 * (rigKO.theta < 0 ? 1 : 0), turnF);
    applyPose(h, mixPose(POSES.stand, runPose(t * 14), Math.sin(Math.PI * turnF) * 0.5));
  }
  ball.visible = true;
  if (a < 0) { ball.position.set(...CENTER); ball.userData.mesh.quaternion.identity(); }
  else { ball.position.copy(koBall(a)); ball.userData.mesh.quaternion.setFromAxisAngle(V(1, 0, 0), -a * 20); }
  // teammates turn their backs too; Adema (blue) wait for a kick-off that never comes their way
  const mates = [[reds[1], -8.5, 49.2], [reds[2], 8.2, 48.6], [reds[3], -2.6, 44.5]];
  mates.forEach(([m, x, z], i) => {
    const f = smooth(protestT.tTurn + 0.1 * i, protestT.tTurn + 0.5 + 0.1 * i, t);
    standAt(m, x, z, lerp(Math.PI, Math.PI * 2, f), POSES.stand);
  });
  const look = ball.position;
  standAt(ref, -3.4, 50.2, facing(-3.4, 50.2, 0, 52.5), { ...POSES.stand, shX: [0.1, 1.2], elX: [0.2, 1.9] }, look);
  const s = SH.protest, k = smooth(s.t0, s.t1, t);
  cam(V(lerp(0.5, 0.4, k), lerp(3.0, 3.1, k), lerp(64.0, 64.6, k)), V(0.1, 0, 49.5), 44);
  renderer.render(S, camera);
  scoreBug(t);
  const p = pop(t, protestT.tNext, 0.2);
  pill(fx, 'THE NEXT GAME', W / 2, 300, { size: 48, scale: p, alpha: clamp(p) * (1 - smooth(protestT.tk - 0.3, protestT.tk - 0.1, t)) });
  if (t > protestT.tk - 0.05) {
    const gp = project(V(0, 1.2, 0)), q = pop(t, protestT.tk, 0.2);
    label(fx, 'THEIR\nOWN GOAL', gp.x + 250, gp.y + 10, { size: 52, color: '#ff5252', scale: q, alpha: clamp(q) });
    arrow(fx, gp.x + 160, gp.y + 70, gp.x + 75, gp.y + 20, { color: '#ff5252', alpha: clamp(q), width: 11 });
  }
  stamp('PROTEST!', W / 2 - 40, 330, t, wordT('protest', 'protested') - 0.05, { size: 110, rot: -0.08 });
}

// ================================================================= HOW: over and over, fast-forward from above
const HCAM = {
  C: [V(0.1, 1.3, -3.9), V(0.4, 1.0, 10), 40],
  L: [V(2.6, 0.6, -3.3), V(0.6, 1.1, 10), 46],
  R: [V(-2.4, 1.9, -3.7), V(-0.4, 0.8, 10), 44],
};
const HOW = [
  [-1.8, 10.5, 0.3, 1.35, 'C'], [2.4, 9.0, 1.8, 0.7, 'L'], [-2.6, 11.5, -1.6, 1.5, 'R'], [0.8, 8.5, 0.2, 1.2, 'C'], [3.0, 10.5, 1.9, 0.6, 'L'], [-1.0, 9.5, -1.5, 1.0, 'R'],
].map(([x, z, tx, ty, c], i) => {
  const p0 = [x, BALL_R, z], F = goalFlight(tx, ty, 21 + (i % 3), { p0 });
  return { F, rig: kickerRig(reds[i % 4], F.v0, p0, 0.3), p0, cam: HCAM[c] };
});
const howT = (() => {
  const s = SH.how, slot = (s.t1 - s.t0) / HOW.length, spd = 1.6, off = -0.22;
  return { slot, spd, off, net: (i) => s.t0 + i * slot + (HOW[i].F.tHit - off) / spd };
})();
const HOW_SCORE = [1, 6, 12, 18, 25, 31];
HOW.forEach((_, i) => addStep(howT.net(i), HOW_SCORE[i]));
function shotHow(t, frame) {
  hideAll();
  const s = SH.how, u = t - s.t0;
  const i = Math.min(HOW.length - 1, Math.floor(u / howT.slot));
  const m = HOW[i], a = (u - i * howT.slot) * howT.spd + howT.off, sim = Math.max(0, a);
  poseKicker(m.rig, a, 0.25, 4.5);
  if (a < 0) dribble(m.rig, a, 4.5); else placeBall(m.F, sim);
  const bp = ball.position;
  [[-4.5, 21], [3.5, 23.5], [7, 18.5], [-8.5, 26], [0.5, 27]].forEach(([x, z], j) => standAt(blues[j], x, z, facing(x, z, 0, 0), j % 2 ? AKIMBO : POSES.stand, bp));
  const lc = (u - i * howT.slot) / howT.slot;
  cam(m.cam[0].clone().add(V(0, 0, 0.25 * lc)), m.cam[1], m.cam[2]);
  shake(t, howT.net(i), 0.012);
  renderer.render(S, camera);
  ballTrail(m.F, sim, 0.08);
  fx.save(); fx.globalAlpha = 0.08; fx.fillStyle = '#9fc4ff'; fx.fillRect(0, 0, W, H); fx.restore();
  label(fx, '▶▶', 950, 330, { size: 60, alpha: 0.55 + 0.45 * (frame % 10 < 5 ? 1 : 0), strokeW: 10 });
  scoreBug(t);
  const q = pop(t, wordT('how', 'their') - 0.1, 0.2);
  pill(fx, 'INTO THEIR OWN NET', W / 2, 300, { size: 46, scale: q, alpha: clamp(q), bg: 'rgba(214,40,40,0.95)' });
}

// ================================================================= WATCH: the other team just stood there
const P_W = [-1.2, BALL_R, 8.6];
const F_W = goalFlight(1.4, 0.9, 21, { p0: P_W });
const rigW = kickerRig(reds[1], F_W.v0, P_W, 0.25);
const watchT = (() => {
  const s = SH.watch, tn = wordT('watch', 'watched') + 0.05;
  const tk = tn - F_W.tHit;
  return { tk, tn, map: monotone([s.t0, tk, tn, s.t1 + 0.5], [s.t0 - tk, 0, F_W.tHit, F_W.tHit + 0.6]) };
})();
addStep(watchT.tn, 58);
function shotWatch(t) {
  hideAll();
  const a = watchT.map(t), sim = Math.max(0, a);
  poseKicker(rigW, a, 1.2, 4.2);
  if (a < 0) dribble(rigW, a, 4.2); else placeBall(F_W, sim);
  const bp = ball.position;
  const row = [[-3.9, 15.2, AKIMBO], [-1.9, 16.4, POSES.stand], [0.4, 15.6, AKIMBO], [2.4, 16.6, SIT], [4.3, 15.0, POSES.stand]];
  row.forEach(([x, z, pose], j) => standAt(blues[j], x, z, facing(x, z, 0, 0) + (j - 2) * 0.05, pose, pose === SIT ? null : bp));
  standAt(reds[2], -5.5, 11, facing(-5.5, 11, 0, 0), POSES.stand, bp);
  const s = SH.watch, k = smooth(s.t0, s.t1, t);
  cam(V(0.3, lerp(3.7, 3.4, k), lerp(-4.6, -4.2, k)), V(0.2, 0.95, 14), 44);
  renderer.render(S, camera);
  ballTrail(F_W, sim);
  scoreBug(t);
  const tt = wordT('watch', 'other') - 0.1;
  const q = pop(t, tt, 0.2);
  const hp = project(V(0.4, 2.15, 15.6));
  label(fx, 'ADEMA', hp.x, hp.y - 135, { size: 66, color: '#6fa8ff', scale: q, alpha: clamp(q) });
  arrow(fx, hp.x, hp.y - 90, hp.x, hp.y - 10, { color: '#6fa8ff', alpha: clamp(q), width: 12 });
  const zp = project(V(2.4, 1.15, 16.6)), tz = wordT('watch', 'stood');
  ['z', 'Z', 'Z'].forEach((c, j) => {
    const al = smooth(tz + j * 0.25, tz + j * 0.25 + 0.2, t);
    label(fx, c, zp.x + 40 + j * 38, zp.y - 70 - j * 48 - 6 * Math.sin(t * 3 + j), { size: 44 + j * 14, alpha: al, color: '#fff', strokeW: 10 });
  });
}

// ================================================================= RATE: one goal every ~36 seconds
const P_R = [6.0, BALL_R, 7.5];
const F_R = goalFlight(-1.6, 0.85, 22, { p0: P_R });
const rateT = (() => {
  const t36 = wordT('rate', '36'), t1 = wordT('rate', 'one') - 0.05;
  return { t36, t1, tIntro: wordT('rate', 'about') - 0.15, tn: t36, map: (t) => t - (t36 - F_R.tHit) };
})();
function shotRate(t) {
  hideAll();
  const sim = rateT.map(t);
  if (sim > 0) placeBall(F_R, sim);
  const k = smooth(SH.rate.t0, SH.rate.t1, t);
  cam(V(-4.2, 1.1, lerp(3.4, 3.0, k)), V(0.6, 0.95, -0.4), 50);
  shake(t, rateT.tn, 0.008);
  renderer.render(S, camera);
  if (sim > 0) ballTrail(F_R, sim);
  fx.save(); fx.fillStyle = 'rgba(6,10,20,0.62)'; fx.fillRect(0, 0, W, H); fx.restore();
  const al = smooth(SH.rate.t0, SH.rate.t0 + 0.2, t);
  // the maths: 90 minutes / 149 goals
  const q0 = pop(t, rateT.tIntro, 0.2);
  label(fx, '90 MINUTES ÷ 149 GOALS', W / 2, 1060, { size: 46, color: '#c9d3e6', alpha: al * clamp(q0), scale: q0, strokeW: 10 });
  // dial sweeps 0 -> 36 seconds, landing on the spoken "36"
  const cx = W / 2, cy = 680, r = 270;
  const f = smooth(rateT.t1, rateT.t36, t);
  const done = t >= rateT.t36;
  fx.save(); fx.globalAlpha = al;
  fx.lineCap = 'round'; fx.lineWidth = 36;
  fx.strokeStyle = 'rgba(255,255,255,0.14)'; fx.beginPath(); fx.arc(cx, cy, r, 0, Math.PI * 2); fx.stroke();
  if (f > 0.002) { fx.strokeStyle = '#ffd60a'; fx.beginPath(); fx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f * 0.999); fx.stroke(); }
  for (let i = 0; i < 12; i++) { // ticks
    const ang = -Math.PI / 2 + i * Math.PI / 6;
    fx.strokeStyle = 'rgba(255,255,255,0.35)'; fx.lineWidth = 5;
    fx.beginPath(); fx.moveTo(cx + Math.cos(ang) * (r - 44), cy + Math.sin(ang) * (r - 44)); fx.lineTo(cx + Math.cos(ang) * (r - 62), cy + Math.sin(ang) * (r - 62)); fx.stroke();
  }
  fx.restore();
  const pulse = done ? 1 + 0.12 * Math.sin(Math.PI * clamp((t - rateT.t36) / 0.25)) : 1;
  label(fx, String(Math.round(36 * f)), cx, cy - 20, { size: 240, color: done ? '#ffd60a' : '#fff', alpha: al, scale: pulse, strokeW: 0.01 });
  label(fx, 'SECONDS', cx, cy + 118, { size: 50, color: '#c9d3e6', alpha: al, strokeW: 0.01 });
  const q1 = pop(t, rateT.t1, 0.2);
  label(fx, '1 GOAL EVERY', W / 2, 300, { size: 84, alpha: clamp(q1), scale: q1 });
  if (done) {
    const g = smooth(rateT.t36, rateT.t36 + 0.5, t);
    ring(fx, cx, cy, r + 30 + 90 * g, { color: '#ffd60a', alpha: 0.8 * (1 - g), width: 10 });
  }
}

// ================================================================= BAN: the coach
const banT = { tCoach: wordT('ban', 'coach') - 0.1, tBan: wordT('ban', 'banned') - 0.03, t3: wordT('ban', 'three') - 0.03 };
addStep(SH.ban.t0 - 0.001, 141);
addStep(SH.ban.t0 + 0.15, 149);
function shotBan(t) {
  hideAll();
  const C = V(34.6, 0, 31);
  // shouting at the pitch, then head down once the ban lands
  const shout = { ...POSES.stand, torsoX: -0.12, headX: -0.1, shX: [0.15, 1.35 + 0.12 * Math.sin(t * 9)], shZ: [-0.15, 0.2], elX: [0.3, 0.15] };
  const sad = { ...POSES.stand, torsoX: -0.06, headX: 0.42, shX: [0.05, 0.05], shZ: [-0.08, 0.08], elX: [0.15, 0.15] };
  standAt(coach, C.x, C.z, facing(C.x, C.z, 0, 31) - 0.45, mixPose(shout, sad, smooth(banT.tBan, banT.tBan + 0.4, t)));
  standAt(reds[1], 26, 25, facing(26, 25, 30, 40), POSES.stand);
  const k = smooth(SH.ban.t0, SH.ban.t1, t);
  cam(V(lerp(30.6, 31.1, k), 1.62, lerp(34.6, 34.1, k)), V(34.7, lerp(1.45, 1.4, k), 30.7), 44);
  shake(t, banT.tBan + 0.14, 0.01);
  renderer.render(S, camera);
  const g = smooth(banT.tBan, banT.tBan + 0.3, t);
  if (g > 0) glc.style.filter = `grayscale(${0.85 * g}) contrast(${1 + 0.08 * g})`;
  scoreBug(t, 1 - smooth(banT.tBan - 0.2, banT.tBan, t));
  const q = pop(t, banT.tCoach, 0.2);
  const hp = project(coach.holder.position.clone().add(V(0, 2.0, 0)));
  pill(fx, 'SOE COACH', hp.x, hp.y - 165, { size: 48, scale: q, alpha: clamp(q) * (1 - smooth(banT.tBan - 0.1, banT.tBan + 0.05, t)), bg: 'rgba(214,40,40,0.95)' });
  arrow(fx, hp.x, hp.y - 115, hp.x, hp.y - 15, { color: '#ff5252', alpha: clamp(q) * (1 - smooth(banT.tBan - 0.1, banT.tBan + 0.05, t)), width: 12 });
  stamp('BANNED', W / 2, 400, t, banT.tBan, { size: 150, rot: -0.1 });
  const q3 = pop(t, banT.t3, 0.22);
  label(fx, '3 YEARS', W / 2, 610, { size: 120, color: '#ffd60a', scale: q3, alpha: clamp(q3), strokeW: 22 });
}

// ================================================================= RECORD: 149-0, still a world record (ends on the opening frame, so it loops)
const recT = { tRec: wordT('record', 'world') - 0.08, tToday: wordT('record', 'today') };
function shotRecord(t, frame) {
  hideAll();
  // the 149th goal, resting in the net; the hook's runner back at the top of his run, ready to loop
  const a0 = hookT.map(0);
  poseKicker(rigHook, a0, hookT.runFor, 5.0);
  dribble(rigHook, a0, 5.0);
  behindNet(t, a0, 0);
  const s = SH.record, k = smooth(s.t0, TL.duration, t);
  const end = HOOK_CAM;
  cam(vlerp(V(-1.4, 1.5, -4.6), end[0], easeOut3(k)), vlerp(V(0.2, 1.0, 8), end[1], k), lerp(50, end[2], k));
  renderer.render(S, camera);
  const tr = recT.tRec;
  scoreboard(W / 2, 300, 1.0, 149, 0, { flashA: { f: 0.0 } });
  const q = pop(t, tr, 0.25);
  if (q > 0) {
    fx.save(); fx.translate(W / 2, 495); fx.scale(q, q); fx.globalAlpha = clamp(q);
    const bw = 860, bh = 150;
    const gg = fx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
    gg.addColorStop(0, '#c8901c'); gg.addColorStop(0.5, '#ffe27a'); gg.addColorStop(1, '#c8901c');
    fx.shadowColor = 'rgba(0,0,0,0.5)'; fx.shadowBlur = 26; fx.shadowOffsetY = 8;
    fx.fillStyle = gg; fx.beginPath(); fx.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2); fx.fill();
    fx.shadowColor = 'transparent';
    // light sweep
    const sx = lerp(-bw, bw, clamp((t - tr - 0.25) / 0.7));
    fx.save(); fx.beginPath(); fx.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2); fx.clip();
    const sw = fx.createLinearGradient(sx - 80, 0, sx + 80, 0);
    sw.addColorStop(0, 'rgba(255,255,255,0)'); sw.addColorStop(0.5, 'rgba(255,255,255,0.75)'); sw.addColorStop(1, 'rgba(255,255,255,0)');
    fx.fillStyle = sw; fx.fillRect(-bw / 2, -bh / 2, bw, bh); fx.restore();
    fx.strokeStyle = 'rgba(80,50,0,0.6)'; fx.lineWidth = 5; fx.beginPath(); fx.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2); fx.stroke();
    fx.fillStyle = '#3a2600'; fx.font = '900 82px InterB, sans-serif'; fx.textAlign = 'center'; fx.textBaseline = 'middle';
    fx.fillText('WORLD RECORD', 0, 5);
    for (const sx2 of [-1, 1]) { starPath(fx, sx2 * (bw / 2 - 62), 2, 30); fx.fillStyle = '#3a2600'; fx.fill(); }
    fx.restore();
    // a few sparkles
    const r = rng(frame);
    for (let i = 0; i < 6; i++) {
      const life = ((t - tr) * 1.3 + i / 6) % 1;
      const ang = i * 1.7 + 0.4, rad = 380 + 40 * Math.sin(i * 3);
      const x = W / 2 + Math.cos(ang) * rad * 0.95, y = 480 + Math.sin(ang) * 120;
      fx.save(); fx.globalAlpha = clamp(q) * Math.sin(Math.PI * life) * 0.9; starPath(fx, x, y, 12 + 10 * life + r() * 2, 4); fx.fillStyle = '#fff3b0'; fx.fill(); fx.restore();
    }
  }
}

// ---------------------------------------------------------------- frame
const SHOT_FN = { hook: shotHook, twist: shotTwist, where: shotWhere, why: shotWhy, title: shotTitle, protest: shotProtest, how: shotHow, watch: shotWatch, rate: shotRate, ban: shotBan, record: shotRecord };
window.renderFrame = (t) => {
  const frame = Math.round(t * 30);
  const shot = SHOT_LIST.find((s) => t >= s.t0 && t < s.t1) ?? SHOT_LIST[SHOT_LIST.length - 1];
  bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H);
  glc.style.filter = 'none';
  renderer.setClearColor(0x000000, 0);
  bg.fillStyle = '#000'; bg.fillRect(0, 0, W, H);
  SHOT_FN[shot.id](t, frame);
  vignette(0.36);
  grain(frame, 0.05);
  // quick white flash on each hard cut into a new place
  for (const id of ['where', 'why', 'title', 'protest']) {
    const t0 = SH[id].t0;
    if (t >= t0 && t < t0 + 0.12) { fx.fillStyle = `rgba(255,255,255,${0.5 * (1 - (t - t0) / 0.12)})`; fx.fillRect(0, 0, W, H); }
  }
  drawCaptions(t);
  return shot.id;
};

// exact times (in narration seconds) of sound-worthy moments, for the audio mix
function invert(fn, target, a, b) { // first t in [a,b] with fn(t) >= target (fn increasing)
  for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (fn(m) < target) a = m; else b = m; }
  return (a + b) / 2;
}
window.EVENTS = (() => ({
  cuts: SHOT_LIST.map((x) => x.t0), ids: ORDER,
  hook_kick: invert(hookT.map, 0, 0, SH.hook.t1), hook_net: invert(hookT.map, F_HOOK.tHit, 0, SH.hook.t1), hook_zero: wordT('hook', 'zero'),
  twist: TWIST.map((m, i) => ({ kick: SH.twist.t0 + i * twistT.slot + 0.25 / twistT.spd, net: twistNet(i) })),
  twist_stamp: Math.min(twistNet(2), wordT('twist', 'own') + 0.05),
  pin: whereT.tPin, pin_land: whereT.tPin + 0.32, date: whereT.tDate - 0.05,
  game_before: wordT('why', 'last') - 0.1, furious: wordT('why', 'furious') - 0.05, referee: wordT('why', 'referee') - 0.1,
  trophy_tip: titleT.tf, trophy_land: T_LAND, title_lost: Math.max(titleT.tl, T_LAND + 0.05),
  whistle: protestT.tTurn - 0.35, protest_kick: protestT.tk, protest_stamp: wordT('protest', 'protested') + 0.05,
  how: HOW.map((m, i) => ({ kick: SH.how.t0 + i * howT.slot + (0 - howT.off) / howT.spd, net: howT.net(i) })),
  watch_kick: watchT.tk, watch_net: watchT.tn, zzz: wordT('watch', 'stood'),
  rate_intro: rateT.tIntro, rate_sweep: rateT.t1, rate_36: rateT.t36,
  ban_coach: banT.tCoach, banned: banT.tBan, ban_3: banT.t3,
  record: recT.tRec,
  end: TL.duration,
}))();
window.DBG = { F_HOOK, hookT, TWIST, HOW, howT, watchT, rateT, titleT, T_LAND, SH, STEPS, reds, blues, ref, coach, ball, V, MAP, STUDIO };
window.TIMELINE = TL;
window.CHUNKS = CHUNKS;
window.SHOT_LIST = SHOT_LIST;
window.READY = true;
