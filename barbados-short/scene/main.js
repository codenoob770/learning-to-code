// "This team scored an own goal on purpose... and it was genius." Barbados v Grenada, 1994: a 3D explainer short,
// rendered frame by frame. Reuses the stadium, players, ball and ball physics from ../../soccer-short/scene.
// Kits are stand-ins in each country's flag colours; the scenes are illustrations, not footage.
import * as THREE from 'three';
import { RoomEnvironment } from '/soccer-short/node_modules/three/examples/jsm/environments/RoomEnvironment.js';
import { aimShot, sampleAt, timeAtZ, BALL_R } from '/soccer-short/scene/physics.js';
import {
  makeBall, makeStadium, makeGoal, makeHuman, applyPose, mixPose, POSES, runPose, kickPose, faceAngle, rng, PITCH_LEN,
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
const ORDER = SHOT_LIST.map((s) => s.id);
const SH = Object.fromEntries(SHOT_LIST.map((s) => [s.id, s]));

// ---------------------------------------------------------------- world
const stadium = makeStadium(renderer, { fullPitch: true, boards: ['OWN GOAL', 'GOLDEN', 'x2', 'BOTH ENDS', 'GENIUS', '1994', 'WIN BY 2', 'RULES?!'] });
const S = stadium.scene;
const goal = makeGoal(); S.add(goal); // Barbados' net at z = 0 (close-ups of Grenada's net reuse it with Grenada's keeper)
const goal2 = makeGoal(); goal2.position.set(0, 0, PITCH_LEN); goal2.rotation.y = Math.PI; S.add(goal2); // Grenada's net, seen in the wide shot
// the stand behind Barbados' net (its roof would hide that net in the high wide shot)
const NEAR_STAND = S.children.filter((o) => o.isGroup && o.position.x === 0 && Math.abs(o.position.z + 10) < 0.01);
const ball = makeBall(renderer); S.add(ball);
const pmrem = new THREE.PMREMGenerator(renderer);
const ENV = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const BALL_MAT = ball.userData.mesh.material;
function goldify(m, glow = 0.35) { // the same panels, in gold
  const g = m.clone();
  g.color.set(0xffd062); g.metalness = 1; g.roughness = 0.24; g.envMap = ENV; g.envMapIntensity = 1.5;
  g.emissive = new THREE.Color(0x6b4600); g.emissiveIntensity = glow;
  return g;
}
const GOLD_BALL = goldify(BALL_MAT);
const KIT = {
  brb: { shirt: 0xffc629, shorts: 0x12318f, socks: 0xffc629, boots: 0x111111 },
  grn: { shirt: 0xd3132a, shorts: 0x0b7d4f, socks: 0xd3132a, boots: 0x111111 },
  gkB: { shirt: 0x22c55e, shorts: 0x161616, socks: 0x22c55e, gloves: 0xf2f2f2, boots: 0x111111 },
  gkG: { shirt: 0x7b3fe4, shorts: 0x161616, socks: 0x7b3fe4, gloves: 0xf2f2f2, boots: 0x111111 },
};
const SKINS = [0x5a3418, 0x8d5524, 0x6b3e1f, 0x7a4a26, 0x9a6033, 0x4e2c14];
const yel = [0, 1, 2, 3, 4, 5].map((i) => makeHuman({ ...KIT.brb, skin: SKINS[i % 6], hair: 0x111111 }));
const red = [0, 1, 2, 3, 4, 5].map((i) => makeHuman({ ...KIT.grn, skin: SKINS[(i + 3) % 6], hair: 0x111111 }));
const gkB = makeHuman({ ...KIT.gkB, skin: SKINS[1], hair: 0x111111 });
const gkG = makeHuman({ ...KIT.gkG, skin: SKINS[4], hair: 0x111111 });
const PEOPLE = [...yel, ...red, gkB, gkG];
for (const h of PEOPLE) S.add(h.holder);
const camera = new THREE.PerspectiveCamera(60, W / H, 0.05, 600);
const camHalf = new THREE.PerspectiveCamera(36, W / (H / 2), 0.05, 600); // for the split-screen halves

function hideAll() {
  for (const h of PEOPLE) { h.holder.visible = false; h.holder.scale.setScalar(1); }
  ball.visible = false; ball.scale.setScalar(1);
  ball.userData.mesh.material = BALL_MAT;
  goal.userData.setBulge(null, 0, V(0, 0, -1));
  for (const o of NEAR_STAND) o.visible = true;
  stadium.sun.castShadow = true;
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

// ---------------------------------------------------------------- flags (drawn, simplified)
// Barbados: ultramarine | gold | ultramarine, with the black broken-trident head in the middle
function flagBRB(ctx, cx, cy, w, h) {
  ctx.save();
  ctx.translate(cx - w / 2, cy - h / 2);
  ctx.fillStyle = '#00267f'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffc726'; ctx.fillRect(w / 3, 0, w / 3, h);
  ctx.translate(w / 2, h / 2);
  const s = h * 0.36; ctx.scale(s, s);
  ctx.fillStyle = '#000'; ctx.strokeStyle = '#000';
  ctx.fillRect(-0.075, -0.55, 0.15, 1.5);                       // shaft
  ctx.fillRect(-0.24, 0.48, 0.48, 0.12);                        // the broken end's crosspiece
  ctx.lineWidth = 0.15; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(-0.55, -0.6); ctx.quadraticCurveTo(-0.52, 0.22, 0, 0.22); ctx.quadraticCurveTo(0.52, 0.22, 0.55, -0.6); ctx.stroke();
  const tip = (x) => { ctx.beginPath(); ctx.moveTo(x - 0.17, -0.55); ctx.lineTo(x, -0.98); ctx.lineTo(x + 0.17, -0.55); ctx.closePath(); ctx.fill(); };
  tip(-0.55); tip(0); tip(0.55);
  ctx.restore();
}
// Grenada: red border with six gold stars, gold and green triangles, red disc with a star, a nutmeg at the hoist
function flagGRN(ctx, cx, cy, w, h) {
  ctx.save();
  ctx.translate(cx - w / 2, cy - h / 2);
  const b = h / 7, x0 = b, y0 = b, x1 = w - b, y1 = h - b, mx = w / 2, my = h / 2;
  ctx.fillStyle = '#ce1126'; ctx.fillRect(0, 0, w, h);
  const tri = (ax, ay, bx, by, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(mx, my); ctx.closePath(); ctx.fill(); };
  tri(x0, y0, x1, y0, '#fcd116'); tri(x0, y1, x1, y1, '#fcd116');
  tri(x0, y0, x0, y1, '#007a5e'); tri(x1, y0, x1, y1, '#007a5e');
  ctx.fillStyle = '#ce1126'; ctx.beginPath(); ctx.arc(mx, my, h * 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fcd116';
  starPath(ctx, mx, my + h * 0.01, h * 0.11); ctx.fill();
  for (const i of [-1, 0, 1]) {
    starPath(ctx, mx + i * w * 0.27, b / 2, b * 0.4); ctx.fill();
    starPath(ctx, mx + i * w * 0.27, h - b / 2, b * 0.4); ctx.fill();
  }
  ctx.beginPath(); ctx.ellipse(x0 + (mx - x0) * 0.32, my, h * 0.045, h * 0.07, 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ce1126'; ctx.beginPath(); ctx.ellipse(x0 + (mx - x0) * 0.32 + h * 0.012, my - h * 0.01, h * 0.02, h * 0.04, 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function flagCard(ctx, fn, cx, cy, w, h) { // a flag with a thin white edge and a shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#fff'; ctx.fillRect(cx - w / 2 - 4, cy - h / 2 - 4, w + 8, h + 8);
  ctx.restore();
  fn(ctx, cx, cy, w, h);
}

// ---------------------------------------------------------------- the scoreboard (a small bug at the top; big at the end)
const mixHex = (a, b, f) => {
  const A = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)), B = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * f)).join(',')})`;
};
function scoreboard(x, y, s, a, b, o = {}) {
  const w = 1000, h = 168, side = 280;
  fx.save();
  fx.globalAlpha = o.alpha ?? 1;
  fx.translate(x, y); fx.scale(s, s);
  if (o.clock) { // match clock tab under the middle
    fx.font = '900 48px InterB, sans-serif';
    const cw = Math.max(184, fx.measureText(o.clock).width + 56);
    fx.fillStyle = o.clockBg ?? '#f4f4f4';
    fx.beginPath(); fx.roundRect(-cw / 2, h / 2 - 14, cw, 74, 16); fx.fill();
    fx.fillStyle = o.clockColor ?? '#0b1120'; fx.textAlign = 'center'; fx.textBaseline = 'middle';
    fx.fillText(o.clock, 0, h / 2 + 26);
  }
  fx.shadowColor = 'rgba(0,0,0,0.55)'; fx.shadowBlur = 34; fx.shadowOffsetY = 12;
  fx.fillStyle = '#0b1120';
  fx.beginPath(); fx.roundRect(-w / 2, -h / 2, w, h, 32); fx.fill();
  fx.shadowColor = 'transparent';
  fx.save();
  fx.beginPath(); fx.roundRect(-w / 2, -h / 2, w, h, 32); fx.clip();
  fx.fillStyle = '#0d2a7a'; fx.fillRect(-w / 2, -h / 2, side, h);
  fx.fillStyle = '#a3101f'; fx.fillRect(w / 2 - side, -h / 2, side, h);
  const g = fx.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.15)');
  fx.fillStyle = g; fx.fillRect(-w / 2, -h / 2, w, h);
  fx.restore();
  fx.strokeStyle = 'rgba(255,255,255,0.9)'; fx.lineWidth = 5;
  fx.beginPath(); fx.roundRect(-w / 2, -h / 2, w, h, 32); fx.stroke();
  flagCard(fx, flagBRB, -w / 2 + side / 2, -24, 120, 72);
  flagCard(fx, flagGRN, w / 2 - side / 2, -24, 120, 72);
  fx.textBaseline = 'middle'; fx.textAlign = 'center'; fx.fillStyle = '#fff';
  fx.font = '900 38px InterB, sans-serif';
  fx.fillText('BARBADOS', -w / 2 + side / 2, 50);
  fx.fillText('GRENADA', w / 2 - side / 2, 50);
  const num = (txt, nx, align, flash, bump) => { // grows from its own centre so it never runs into the names
    fx.save(); fx.font = '900 112px InterB, sans-serif';
    const tw = fx.measureText(txt).width;
    fx.translate(align === 'right' ? nx - tw / 2 : nx + tw / 2, 10); fx.scale(1 + 0.2 * bump, 1 + 0.2 * bump);
    fx.textAlign = 'center';
    fx.fillStyle = mixHex('#ffffff', flash.color ?? '#ffd60a', flash.f ?? 0);
    fx.fillText(txt, 0, 0); fx.restore();
  };
  num(String(a), -48, 'right', o.flashA ?? {}, o.bumpA ?? 0);
  fx.fillStyle = '#7d879b'; fx.font = '900 90px InterB, sans-serif'; fx.textAlign = 'center'; fx.fillText('–', 0, 4);
  num(String(b), 48, 'left', o.flashB ?? {}, o.bumpB ?? 0);
  fx.restore();
}
const BUG = { x: W / 2, y: 178, s: 0.62 };
const flashAt = (t, tc, color) => ({ f: tc != null && t >= tc ? 1 - smooth(tc + 0.35, tc + 1.1, t) : 0, color });
const bumpAt = (t, tc) => (tc != null && t >= tc ? Math.sin(Math.PI * clamp((t - tc) / 0.3)) : 0);
// the score bug: b goes from b0 to b1 at tc (a Grenada goal), or a from a0 to a1 (Barbados)
function bug(t, a, b, clock, o = {}) {
  scoreboard(o.x ?? BUG.x, o.y ?? BUG.y, o.s ?? BUG.s, a, b, {
    clock, alpha: o.alpha ?? 1,
    flashA: flashAt(t, o.tA, '#ffd60a'), bumpA: bumpAt(t, o.tA),
    flashB: flashAt(t, o.tB, '#ff5252'), bumpB: bumpAt(t, o.tB),
    clockBg: o.clockBg, clockColor: o.clockColor,
  });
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

// ---------------------------------------------------------------- more people
const GOAHEAD = { ...POSES.stand, shX: [0.35, 0.35], shZ: [-1.0, 1.0], elX: [0.35, 0.35] };
const SHRUG = { ...POSES.stand, shX: [0.25, 0.25], shZ: [-0.75, 0.75], elX: [1.75, 1.75], headX: 0.2, torsoX: 0.05 };
const HANDS_HEAD = { ...POSES.stand, torsoX: 0.08, headX: 0.2, shX: [2.65, 2.65], shZ: [-0.45, 0.45], elX: [2.1, 2.1] };
const ARMS_UP = { shX: [2.85, 2.85], shZ: [-0.42, 0.42], elX: [0.25, 0.25] };
const DEF = { ...POSES.keeper, shX: [0.3, 0.3], shZ: [-1.2, 1.2], elX: [0.2, 0.2], torsoX: -0.22 };
const withArms = (pose, arms, f) => mixPose(pose, { ...pose, ...arms }, f);
const blendAt = (A, B, a, a0, d = 0.3) => mixPose(A, B, smooth(a0, a0 + d, a));
function runAt(h, x, z, yaw, ph, arms = null) {
  h.holder.visible = true;
  h.holder.position.set(x, 0, z); h.holder.rotation.set(0, 0, 0); h.root.rotation.set(0, yaw, 0);
  let p = runPose(ph);
  if (arms) p = { ...p, ...arms };
  applyPose(h, p);
}
// goalkeeper: p = dive progress (0 = set, 1 = landed); dir +1 dives toward +x
const DIVE_POSE = { ...POSES.keeper, shX: [0.1, 0.1], shZ: [-2.6, 2.6], elX: [0.15, 0.15], knee: [-0.35, -0.25], hipX: [0.15, 0.25], torsoX: -0.05, torsoZ: 0 };
function poseKeeper(h, o) {
  const { x = 0, z = 0.35, p = 0, dir = 1, reach = 1.3, lift = 0.4, tilt = 1.2, t = 0, face = V(0, 0, 11) } = o;
  h.holder.visible = true;
  const pc = clamp(p);
  const e = 1 - Math.pow(1 - pc, 2.2);
  const land = smooth(1, 1.3, p);
  const air = lift * Math.sin(Math.PI * Math.min(1, pc * 1.25)) * (pc < 1 ? 1 : 0);
  h.holder.position.set(x + dir * (reach * e + 0.12 * land), air + 0.1 * land, z);
  h.holder.rotation.set(0, 0, -dir * (tilt * e + (1.42 - tilt) * land));
  h.root.rotation.set(0, faceAngle(face.x - x, face.z - z), 0);
  const pose = mixPose(POSES.keeper, DIVE_POSE, smooth(0, 0.45, pc));
  pose.torsoY = Math.sin(t * 9) * 0.03 * (1 - e);
  applyPose(h, pose);
}
const diveP = (a, start, dur = 0.55) => (a - start) / dur;
// after scoring: spin round and run back up the pitch with both arms up
function poseCeleb(rig, a, a0, speed = 3.0) {
  const h = rig.h, u = a - a0;
  h.holder.visible = true; h.holder.rotation.set(0, 0, 0);
  h.root.rotation.set(0, rig.theta + Math.PI * smooth(0, 0.45, u), 0);
  const after0 = a0 - KICK_PH0 - KICK_DUR; // where poseKicker's follow-through had got to
  const pos = rig.plant.clone().addScaledVector(rig.fwd, 0.3 + Math.min(after0, 1.2) * 0.5);
  pos.addScaledVector(rig.fwd, -speed * Math.max(0, u - 0.25) * smooth(0.25, 0.6, u));
  h.holder.position.copy(pos);
  const start = mixPose(POSES.kick2, POSES.stand, smooth(0, 0.9, after0));
  let pose = mixPose(start, runPose(u * 2 * Math.PI * 1.7), smooth(0, 0.35, u));
  pose = withArms(pose, ARMS_UP, smooth(0.05, 0.35, u));
  pose.headX = -0.2;
  applyPose(h, pose);
}
// a ground pass that rolls from p0 and stops at p1 after D seconds
function rollPath(p0, p1, D) {
  const d = p1.clone().sub(p0), L = d.length(), dir = d.normalize();
  return (u) => { const f = clamp(u / D), s = L * (2 * f - f * f); return { p: p0.clone().addScaledVector(dir, s), s, dir }; };
}
function placeRoll(path, u) {
  const st = path(u);
  ball.visible = true; ball.position.copy(st.p); ball.position.y = BALL_R;
  ball.userData.mesh.quaternion.setFromAxisAngle(V(st.dir.z, 0, -st.dir.x).normalize(), st.s / BALL_R);
}
function projectWith(v, c, y0, h) { const p = v.clone().project(c); return { x: (p.x * 0.5 + 0.5) * W, y: y0 + (-p.y * 0.5 + 0.5) * h, behind: p.z > 1 }; }
// render one horizontal band of the frame (y0 = its top, in pixels) with camHalf
function renderBand(scene, y0, h, xoff = 0) {
  const yb = H - y0 - h;
  renderer.setScissorTest(true);
  renderer.setViewport(xoff, yb, W, h); renderer.setScissor(0, yb, W, h);
  renderer.render(scene, camHalf);
  renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
}
function camH(pos, look, fov, aspect = W / (H / 2)) {
  camHalf.fov = fov; camHalf.aspect = aspect; camHalf.up.set(0, 1, 0);
  camHalf.position.copy(pos); camHalf.lookAt(look); camHalf.updateProjectionMatrix();
}
function bulb(x, y, s) { // a little light bulb, for "genius"
  fx.save(); fx.translate(x, y); fx.scale(s, s); fx.globalAlpha = clamp(s);
  fx.strokeStyle = '#ffd60a'; fx.lineWidth = 11; fx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI + i * Math.PI / 6;
    fx.beginPath(); fx.moveTo(Math.cos(a) * 78, -10 + Math.sin(a) * 78); fx.lineTo(Math.cos(a) * 110, -10 + Math.sin(a) * 110); fx.stroke();
  }
  fx.fillStyle = '#fff3a8'; fx.strokeStyle = '#000'; fx.lineWidth = 9; fx.lineJoin = 'round';
  fx.beginPath(); fx.arc(0, -10, 54, Math.PI * 0.75, Math.PI * 2.25); fx.lineTo(22, 60); fx.lineTo(-22, 60); fx.closePath(); fx.stroke(); fx.fill();
  fx.fillStyle = '#9aa3b2'; fx.beginPath(); fx.roundRect(-25, 60, 50, 30, 6); fx.stroke(); fx.fill();
  fx.restore();
}
function sparkles(frame, cx, cy, rx, ry, q, n = 7) {
  const r = rng(frame);
  for (let i = 0; i < n; i++) {
    const life = (frame / 30 * 1.3 + i / n) % 1;
    const ang = i * 2.1 + 0.4;
    const x = cx + Math.cos(ang) * rx, y = cy + Math.sin(ang) * ry;
    fx.save(); fx.globalAlpha = clamp(q) * Math.sin(Math.PI * life) * 0.95;
    starPath(fx, x, y, 12 + 12 * life + r() * 2, 4); fx.fillStyle = '#fff3b0'; fx.fill(); fx.restore();
  }
}

// ================================================================= HOOK: a Barbados defender knocks it into his own net (2-1 -> 2-2)
const P_OG = [1.3, BALL_R, 8.2];
const F_OG = goalFlight(-1.15, 0.3, 14.5, { p0: P_OG, spin: 14 });
const rigOG = kickerRig(yel[0], F_OG.v0, P_OG, 0.22);
const hookT = (() => {
  const tg = wordT('hook', 'goal') + 0.03, tk = tg - F_OG.tHit, tEnd = SH.genius.t1;
  return { tk, tg, runFor: tk + 0.4, celeb: F_OG.tHit + 0.12, map: monotone([0, tk, tg, tEnd], [-tk, 0, F_OG.tHit, F_OG.tHit + 0.62 * (tEnd - tg)]) };
})();
const HOOK_CAM = [V(2.6, 3.0, 19.5), V(0.3, 0.8, 1.5), 42];
function hookAction(a) {
  if (a < hookT.celeb) poseKicker(rigOG, a, hookT.runFor, 4.6); else poseCeleb(rigOG, a, hookT.celeb);
  if (a < 0) dribble(rigOG, a, 4.6); else placeBall(F_OG, a);
  const bp = ball.position, g = F_OG.tHit;
  // Barbados' own keeper stands aside: "go on then"
  standAt(gkB, 2.75, 0.9, facing(2.75, 0.9, 1.3, 8.2), GOAHEAD, bp);
  // Grenada can't believe it
  standAt(red[0], -1.4, 6.0, facing(-1.4, 6.0, 1.3, 8.2), blendAt(POSES.stand, HANDS_HEAD, a, g + 0.05), bp);
  standAt(red[1], 3.4, 4.6, facing(3.4, 4.6, 1.3, 8.2), blendAt(AKIMBO, SHRUG, a, g + 0.2), bp);
  standAt(red[2], -0.6, 12.6, facing(-0.6, 12.6, 0, 0), AKIMBO, bp);
  // a Barbados teammate who's in on it
  standAt(yel[1], -6.6, 8.2, facing(-6.6, 8.2, 0, 4), blendAt(POSES.stand, { ...POSES.stand, ...ARMS_UP }, a, g), bp);
}
function shotHook(t) {
  hideAll();
  const a = hookT.map(t);
  hookAction(a);
  const k = smooth(0, SH.hook.t1, t), kp = smooth(hookT.tg, SH.hook.t1, t);
  cam(HOOK_CAM[0].clone().add(V(-0.3 * k, -0.2 * k, -1.2 * k)), HOOK_CAM[1], lerp(HOOK_CAM[2], 38, kp));
  shake(t, hookT.tg, 0.01);
  renderer.render(S, camera);
  ballTrail(F_OG, Math.max(0, a));
  const tTeam = wordT('hook', 'team');
  const al = clamp(pop(t, tTeam - 0.15)) * (1 - smooth(hookT.tg - 0.1, hookT.tg + 0.15, t));
  if (al > 0) {
    const hp = project(yel[0].holder.position.clone().add(V(0, 2.05, 0)));
    const p = pop(t, tTeam - 0.15);
    label(fx, 'THIS TEAM', hp.x, hp.y - 150, { size: 66, color: '#ffd60a', scale: p, alpha: al });
    arrow(fx, hp.x, hp.y - 105, hp.x, hp.y - 8, { color: '#ffd60a', alpha: al, width: 12 });
  }
  bug(t, 2, t < hookT.tg ? 1 : 2, "87'", { tB: hookT.tg });
  stamp('ON PURPOSE?!', W / 2, 480, t, wordT('hook', 'purpose') - 0.05, { size: 100 });
}

// ================================================================= GENIUS: he celebrates, Grenada are stunned
const geniusT = { tg: wordT('genius', 'genius') - 0.06 };
function shotGenius(t, frame) {
  hideAll();
  hookAction(hookT.map(t));
  const s = SH.genius, k = easeOut3(smooth(s.t0, s.t1, t));
  const dp = yel[0].holder.position;
  cam(dp.clone().add(vlerp(V(1.9, 0.45, 6.8), V(1.4, 0.35, 5.6), k)), dp.clone().add(V(-0.35, 1.15, -1.2)), 36);
  renderer.render(S, camera);
  bug(t, 2, 2, "87'");
  const q = pop(t, geniusT.tg, 0.22);
  if (q > 0) {
    bulb(W / 2, 400, q);
    label(fx, 'GENIUS', W / 2, 575, { size: 150, color: '#ffd60a', scale: q, alpha: clamp(q), glow: 'rgba(255,214,10,0.8)', strokeW: 26 });
    sparkles(frame, W / 2, 500, 420, 150, q, 6);
  }
}

// ================================================================= NEED: Barbados vs Grenada, 1994 (a versus screen)
const VS = (() => {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.25));
  const key = new THREE.DirectionalLight(0xfff1dc, 2.7); key.position.set(-2.5, 3.5, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0xcfe0ff, 2.2); rim.position.set(2.5, 2.5, -3); scene.add(rim);
  const b = makeHuman({ ...KIT.brb, skin: SKINS[1], hair: 0x111111 });
  const g = makeHuman({ ...KIT.grn, skin: SKINS[0], hair: 0x111111 });
  scene.add(b.holder, g.holder);
  return { scene, b, g };
})();
const needT = { t94: wordT('need', '1994'), tB: wordT('need', 'barbados'), tG: wordT('need', 'grenada'), tBy: wordT('need', 'by') - 0.03 };
function vsBust(h, y0, xoff, t, yaw) {
  VS.b.holder.visible = h === VS.b; VS.g.holder.visible = h === VS.g;
  h.holder.position.set(0, 0, 0); h.root.rotation.set(0, Math.PI + yaw, 0);
  applyPose(h, { ...AKIMBO, torsoX: -0.04 + 0.02 * Math.sin(t * 3.2), headY: -yaw * 0.6 });
  camH(V(0, 1.62, 2.75), V(0, 1.75, 0), 30);
  renderBand(VS.scene, y0, H / 2, xoff);
}
function shotNeed(t) {
  hideAll();
  const s = SH.need;
  const kt = easeOut3(clamp((t - s.t0) / 0.3)), kb = easeOut3(clamp((t - s.t0 - 0.1) / 0.3));
  const xt = Math.round((kt - 1) * W), xb = Math.round((1 - kb) * W);
  const z = 1 + 0.05 * smooth(s.t0, s.t1, t);
  const half = (y0, xo, fn, w, h) => {
    bg.save(); bg.beginPath(); bg.rect(0, y0, W, H / 2); bg.clip();
    bg.translate(W / 2 + xo, y0 + H / 4); bg.scale(z, z); fn(bg, 0, 0, w, h);
    bg.restore();
    const g = bg.createRadialGradient(W / 2 + xo, y0 + H / 4, 120, W / 2 + xo, y0 + H / 4, 700);
    g.addColorStop(0, 'rgba(0,0,0,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.45)');
    bg.fillStyle = g; bg.fillRect(xo, y0, W, H / 2);
  };
  half(0, xt, flagBRB, 1476, 984);
  half(H / 2, xb, flagGRN, 1640, 984);
  vsBust(VS.b, 0, xt, t, 0.32);
  vsBust(VS.g, H / 2, xb, t, -0.32);
  // the seam and the VS badge
  fx.save(); fx.fillStyle = '#0b1120'; fx.fillRect(0, H / 2 - 9, W, 18); fx.fillStyle = '#fff'; fx.fillRect(0, H / 2 - 3, W, 6); fx.restore();
  const qv = pop(t, s.t0 + 0.3, 0.22) * (1 - smooth(needT.tBy - 0.05, needT.tBy + 0.05, t));
  if (qv > 0.01) {
    fx.save(); fx.translate(W / 2, H / 2); fx.scale(qv, qv);
    fx.fillStyle = '#0b1120'; fx.strokeStyle = '#fff'; fx.lineWidth = 8;
    fx.beginPath(); fx.arc(0, 0, 78, 0, Math.PI * 2); fx.fill(); fx.stroke();
    fx.fillStyle = '#ffd60a'; fx.font = '900 76px InterB, sans-serif'; fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.fillText('VS', 0, 4);
    fx.restore();
  }
  const p94 = pop(t, needT.t94 - 0.05, 0.22);
  pill(fx, '1994', W / 2, 205, { size: 70, scale: p94, alpha: clamp(p94), bg: 'rgba(255,214,10,0.95)', color: '#111', border: 'rgba(0,0,0,0.4)' });
  const pb = pop(t, needT.tB - 0.05, 0.22), pg = pop(t, needT.tG - 0.05, 0.22);
  label(fx, 'BARBADOS', 70, 812, { size: 84, align: 'left', scale: pb, alpha: clamp(pb), strokeW: 18 });
  label(fx, 'GRENADA', W - 70, 1108, { size: 84, align: 'right', scale: pg, alpha: clamp(pg), strokeW: 18 });
  stamp('MUST WIN BY 2', W / 2, H / 2, t, needT.tBy, { size: 100, color: '#0b7d4f', rot: -0.05 });
}

// ================================================================= LATE: Grenada pull one back (2-0 -> 2-1)
const P_LATE = [2.6, BALL_R, 12.4];
const F_LATE = goalFlight(-2.55, 0.7, 20, { p0: P_LATE, spin: 18 });
const rigLate = kickerRig(red[0], F_LATE.v0, P_LATE, 0.3);
const lateT = (() => {
  const s = SH.late, tg = wordT('late', 'game') + 0.08, tk = tg - F_LATE.tHit;
  return { tg, tk, runFor: 1.0, t21: wordT('late', '21') - 0.05,
    map: monotone([s.t0, tk, tg, s.t1], [s.t0 - tk, 0, F_LATE.tHit, F_LATE.tHit + 0.75 * (s.t1 - tg)]) };
})();
function shotLate(t) {
  hideAll();
  const a = lateT.map(t), g = F_LATE.tHit;
  if (a < g + 0.15) poseKicker(rigLate, a, lateT.runFor, 5.2); else poseCeleb(rigLate, a, g + 0.15, 2.6);
  if (a < 0) dribble(rigLate, a, 5.2); else placeBall(F_LATE, a);
  const bp = ball.position;
  poseKeeper(gkB, { x: 0.2, p: diveP(a, 0.1), dir: -1, reach: 1.2, lift: 0.45, tilt: 1.1, t, face: V(2.6, 0, 12.4) });
  const u = a + 1.2;
  runAt(yel[1], 5.4 - 0.5 * u, 11.5 - 2.6 * u, facing(5, 11, 1.5, 0), u * 2 * Math.PI * 1.6);
  standAt(yel[2], -2.9, 8.6, facing(-2.9, 8.6, 2.6, 12.4), DEF, bp);
  standAt(red[1], -5.2, 13.5, facing(-5.2, 13.5, 0, 0), blendAt(POSES.stand, { ...POSES.stand, ...ARMS_UP }, a, g + 0.1), bp);
  const s = SH.late, k = smooth(s.t0, s.t1, t);
  cam(vlerp(V(5.8, 2.5, 21.8), V(5.0, 2.3, 20.2), k), V(-0.4, 0.9, 3.6), 33);
  shake(t, lateT.tg, 0.008);
  renderer.render(S, camera);
  ballTrail(F_LATE, Math.max(0, a));
  bug(t, 2, t < lateT.tg ? 0 : 1, "83'", { tB: lateT.tg });
  stamp('NOT ENOUGH', W / 2, 480, t, lateT.t21, { size: 104 });
  const q = pop(t, lateT.t21 + 0.25, 0.22);
  pill(fx, 'THEY NEEDED +2', W / 2, 625, { size: 54, scale: q, alpha: clamp(q) });
}

// ================================================================= RULE: a goal in extra time counted double (gold ball splits in two)
const STUDIO = (() => {
  const scene = new THREE.Scene();
  scene.environment = ENV;
  scene.fog = new THREE.Fog(0x0b1222, 7, 20);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x1b2438, roughness: 0.55, metalness: 0.15 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.58, 1.1, 48), new THREE.MeshStandardMaterial({ color: 0x2c3754, roughness: 0.35, metalness: 0.3 }));
  ped.position.y = 0.55; ped.castShadow = ped.receiveShadow = true; scene.add(ped);
  const balls = [0, 1].map(() => {
    const b = makeBall(renderer, 0.3);
    b.userData.mesh.material = goldify(b.userData.mesh.material, 0.12);
    scene.add(b); return b;
  });
  const spot = new THREE.SpotLight(0xfff0d0, 150, 0, 0.45, 0.6, 2);
  spot.position.set(1.0, 7, 3.4); spot.target.position.set(0, 1.4, 0); spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024);
  scene.add(spot, spot.target, new THREE.HemisphereLight(0x9fb4e8, 0x0c1020, 0.7));
  return { scene, balls, ped };
})();
const ruleT = { tGoal: wordT('rule', 'goal') - 0.05, tExtra: wordT('rule', 'extra') - 0.05, tDouble: wordT('rule', 'double') - 0.04 };
function shotRule(t, frame) {
  const s = SH.rule;
  const [b1, b2] = STUDIO.balls;
  const rise = easeOut3(clamp((t - s.t0) / 0.5));
  const y = lerp(1.4, 1.66 + 0.03 * Math.sin(t * 2.4), rise);
  const sp = clamp((t - ruleT.tDouble) / 0.3), e = sp > 0 ? easeOutBack(sp) : 0;
  b1.position.set(-0.36 * e, y, 0); b1.userData.mesh.rotation.set(0.35, t * 1.7, 0);
  b2.visible = sp > 0; b2.position.set(0.36 * e, y, -0.02); b2.userData.mesh.rotation.set(0.35, t * 1.7 + 1.3, 0);
  b2.scale.setScalar(lerp(0.5, 1, clamp(sp * 1.4)));
  const k = easeOut3(smooth(s.t0, s.t1, t));
  cam(vlerp(V(0.45, 2.0, 5.0), V(0, 1.9, 4.35), k), V(0, 1.55, 0), 36);
  shake(t, ruleT.tDouble, 0.008);
  renderer.render(STUDIO.scene, camera);
  if (t >= ruleT.tDouble && t < ruleT.tDouble + 0.15) { fx.fillStyle = `rgba(255,240,180,${0.45 * (1 - (t - ruleT.tDouble) / 0.15)})`; fx.fillRect(0, 0, W, H); }
  const pe = pop(t, ruleT.tExtra, 0.22);
  pill(fx, 'EXTRA TIME', W / 2, 390, { size: 64, scale: pe, alpha: clamp(pe), bg: 'rgba(10,16,30,0.9)', color: '#ffd60a' });
  const p1 = pop(t, ruleT.tGoal, 0.22) * (1 - smooth(ruleT.tDouble - 0.06, ruleT.tDouble, t));
  if (p1 > 0.01) label(fx, '1 GOAL', W / 2, 560, { size: 120, scale: p1, alpha: clamp(p1), strokeW: 22 });
  const p2 = pop(t, ruleT.tDouble, 0.25);
  if (p2 > 0) {
    label(fx, '= 2 GOALS', W / 2, 560, { size: 132, color: '#ffd60a', scale: p2, alpha: clamp(p2), glow: 'rgba(255,214,10,0.7)', strokeW: 24 });
    sparkles(frame, W / 2, 820, 360, 200, p2, 8);
  }
}

// ================================================================= OG: the real thing, wide: keeper passes, defender scores on purpose
const P_OG2 = [-3.4, BALL_R, 8.8];
const F_OG2 = goalFlight(-0.75, 0.28, 12.5, { p0: P_OG2, spin: 12 });
const rigOG2 = kickerRig(yel[0], F_OG2.v0, P_OG2, 0.12);
const ogT = (() => {
  const tg = wordT('og', 'themselves') + 0.55, tk = tg - F_OG2.tHit, runFor = 0.4, speed = 3.0;
  const tRun = tk + KICK_PH0 - runFor;
  const recv = rigOG2.p0.clone().addScaledVector(rigOG2.bdir, -runFor * speed * 0.98);
  const G0 = V(0.3, BALL_R, 2.6), D = 0.65, tPass = tRun - D;
  const rigGK = kickerRig(gkB, recv.clone().sub(G0), [G0.x, G0.y, G0.z], 0.25);
  return { tg, tk, runFor, speed, tRun, recv, G0, tPass, D, roll: rollPath(G0, recv, D), rigGK, tForce: wordT('og', 'force') - 0.05 };
})();
function shotOg(t) {
  hideAll();
  const a = t - ogT.tk, g = F_OG2.tHit;
  if (a < g + 0.15) poseKicker(rigOG2, a, ogT.runFor, ogT.speed); else poseCeleb(rigOG2, a, g + 0.15, 2.4);
  if (t < ogT.tPass) { ball.visible = true; ball.position.copy(ogT.G0); }
  else if (t < ogT.tRun) placeRoll(ogT.roll, t - ogT.tPass);
  else if (a < 0) dribble(rigOG2, a, ogT.speed);
  else placeBall(F_OG2, a);
  const bp = ball.position;
  // the keeper plays it out, then strolls out of the way
  const ag = t - ogT.tPass;
  if (ag < 0.55) poseKicker(ogT.rigGK, ag, 0.35, 2.5);
  else {
    const w = smooth(0.55, 1.5, ag), p0 = ogT.rigGK.plant.clone().addScaledVector(ogT.rigGK.fwd, 0.45);
    const x = lerp(p0.x, 2.9, w), z = lerp(p0.z, 1.2, w);
    const walking = w > 0 && w < 1 ? 0.4 : 0;
    gkB.holder.visible = true; gkB.holder.position.set(x, 0, z); gkB.holder.rotation.set(0, 0, 0);
    gkB.root.rotation.set(0, facing(x, z, bp.x, bp.z), 0);
    const pose = withArms(mixPose(POSES.stand, runPose(ag * 2 * Math.PI * 1.3), walking), GOAHEAD, smooth(0.8, 1.3, ag));
    lookAt(gkB, pose, bp); applyPose(gkB, pose);
  }
  standAt(red[0], -5.8, 13.6, facing(-5.8, 13.6, -2, 4), blendAt(POSES.stand, HANDS_HEAD, a, g + 0.05), bp);
  standAt(red[1], 0.6, 15.8, facing(0.6, 15.8, -1, 3), blendAt(AKIMBO, SHRUG, a, g + 0.15), bp);
  standAt(red[2], -3.2, 19.5, facing(-3.2, 19.5, -1, 3), POSES.stand, bp);
  standAt(yel[1], 2.8, 12.0, facing(2.8, 12.0, -1, 3), blendAt(POSES.stand, { ...POSES.stand, ...ARMS_UP }, a, g), bp);
  const s = SH.og, k = easeOut3(smooth(s.t0, s.t1, t));
  cam(vlerp(V(-1.2, 9.6, -12.2), V(-1.4, 8.6, -10.8), k), V(-1.4, 0, 7.2), 44);
  renderer.render(S, camera);
  if (a >= 0) ballTrail(F_OG2, a, 0.1, 0.45);
  bug(t, 2, t < ogT.tg ? 1 : 2, "87'", { tB: ogT.tg });
  stamp('EXTRA TIME!', W / 2, 480, t, ogT.tForce, { size: 104, color: '#1f5fd6' });
}

// ================================================================= EITHER: one goal at either end knocks Barbados out (the whole pitch)
const eitherT = { tGo: wordT('either', 'either') - 0.35, tEither: wordT('either', 'either'), tNet: wordT('either', 'net'), tOut: wordT('either', 'knock') - 0.05 };
const E_RED = [[-1.2, 54, 1], [3.5, 50.5, 1], [-5.5, 49, -1], [5.8, 55.5, -1], [0.8, 46.5, -1]];
const E_YEL = [[-9, 61, 1], [8.5, 43, -1], [-3, 39, -1], [12, 63, 1], [0.5, 67, 1], [-12, 44, -1]];
function shotEither(t) {
  hideAll();
  const s = SH.either, u = t - s.t0;
  const run = (d) => Math.max(0, t - eitherT.tGo) * 6.8 * smooth(eitherT.tGo, eitherT.tGo + 0.4, t) * d;
  E_RED.forEach(([x, z, d], i) => {
    const h = red[i], zz = z + run(d) + 0.6 * d * u;
    runAt(h, x, zz, d > 0 ? Math.PI : 0, u * 2 * Math.PI * 1.6 + i);
    h.holder.scale.setScalar(2.3);
    if (i === 0) { ball.visible = true; ball.scale.setScalar(2.3); ball.position.set(x + 0.1, BALL_R * 2.3, zz + 1.3); ball.userData.mesh.rotation.x = zz * 4; }
  });
  E_YEL.forEach(([x, z, d], i) => {
    const h = yel[i], zz = z + 0.55 * run(d) + 0.8 * d * u;
    runAt(h, x, zz, d > 0 ? Math.PI : 0, u * 2 * Math.PI * 1.5 + i * 0.7);
    h.holder.scale.setScalar(2.3);
  });
  standAt(gkB, 0, 1.2, Math.PI, POSES.keeper); gkB.holder.scale.setScalar(2.3);
  for (const o of NEAR_STAND) o.visible = false;
  stadium.sun.castShadow = false; // the shadow map covers only one half of the pitch, so no shadows in the wide view
  standAt(gkG, 0, PITCH_LEN - 1.2, 0, POSES.keeper); gkG.holder.scale.setScalar(2.3);
  const k = easeOut3(smooth(s.t0, s.t1, t));
  cam(vlerp(V(0, 62, -47), V(0, 59, -43), k), V(0, 0, 36), 46, 8); // a far near-plane: from up here the grass and the ground under it would z-fight
  renderer.render(S, camera);
  // arrows from the Grenada players to both nets, each net circled
  const c = project(V(0, 2, 51)), gB = project(V(0, 1.2, 0)), gG = project(V(0, 1.2, PITCH_LEN));
  const pa = pop(t, eitherT.tEither - 0.05, 0.25), pb = pop(t, eitherT.tNet - 0.05, 0.25);
  if (pa > 0) {
    const al = clamp(pa);
    arrow(fx, c.x, c.y - 40, lerp(c.x, gG.x, 0.86 * clamp(pa)), lerp(c.y - 40, gG.y + 40, 0.86 * clamp(pa)), { color: '#ff5252', width: 16, alpha: al });
    ring(fx, gG.x, gG.y, 60 + 8 * Math.sin(t * 9), { color: '#ff5252', alpha: al, width: 9 });
    label(fx, 'THEIR\nOWN NET', gG.x - 265, gG.y + 10, { size: 54, color: '#ff8a8a', scale: pa, alpha: al, strokeW: 12 });
  }
  if (pb > 0) {
    const al = clamp(pb);
    arrow(fx, c.x, c.y + 40, lerp(c.x, gB.x, 0.86 * clamp(pb)), lerp(c.y + 40, gB.y - 40, 0.86 * clamp(pb)), { color: '#ff5252', width: 16, alpha: al });
    ring(fx, gB.x, gB.y, 78 + 9 * Math.sin(t * 9), { color: '#ff5252', alpha: al, width: 10 });
    label(fx, 'BARBADOS’\nNET', gB.x + 270, gB.y - 10, { size: 54, color: '#ff8a8a', scale: pb, alpha: al, strokeW: 12 });
  }
  bug(t, 2, 2, "88'");
  stamp('EITHER ONE =\nBARBADOS OUT', W / 2, 905, t, eitherT.tOut, { size: 84 });
}

// ================================================================= BOTH: split screen, Barbados defending both nets
const bothT = { tDef: wordT('both', 'defended') - 0.05, tBoth: wordT('both', 'both') - 0.04 };
function bothHalf(top, u) {
  hideAll();
  const att = top ? red[0] : red[1], sx = top ? -1 : 1;
  const ax = 0.6 * sx, az = 14.5 - 3.0 * u;
  runAt(att, ax, az, 0, u * 2 * Math.PI * 1.7);
  ball.visible = true; ball.position.set(ax + 0.05, BALL_R, az - 0.75); ball.userData.mesh.rotation.x = -az / BALL_R;
  const defs = top ? [yel[1], yel[2], yel[3]] : [yel[4], yel[5], yel[0]];
  const spots = top ? [[-2.2, 4.2], [0.2, 2.6], [2.3, 4.0]] : [[-2.5, 4.4], [-0.1, 3.4], [2.4, 4.6]];
  defs.forEach((h, i) => {
    const [x, z] = spots[i], wob = 0.28 * Math.sin(u * 6 + i * 2);
    standAt(h, x + wob, z, facing(x, z, ax, az), { ...DEF, hipZ: [-0.3, 0.3] });
  });
  if (top) { // Grenada's keeper steps aside and lets his own team shoot
    standAt(gkG, 4.7, 0.9, facing(4.7, 0.9, ax, az), GOAHEAD, ball.position);
  } else poseKeeper(gkB, { x: 0.1, p: 0, t: u, face: V(ax, 0, az) });
  camH(V(-2.2 * sx, 2.3, 19.5 - 0.6 * u), V(0.25 * sx, 0.95, 3.2), 36);
  renderBand(S, top ? 0 : H / 2, H / 2);
}
function shotBoth(t) {
  const s = SH.both, u = t - s.t0;
  bothHalf(true, u);
  bothHalf(false, u);
  fx.save(); fx.fillStyle = '#0b1120'; fx.fillRect(0, H / 2 - 9, W, 18); fx.fillStyle = '#fff'; fx.fillRect(0, H / 2 - 3, W, 6); fx.restore();
  const p1 = pop(t, s.t0 + 0.05, 0.2), p2 = pop(t, s.t0 + 0.2, 0.2);
  pill(fx, 'GRENADA’S NET', W / 2, 345, { size: 54, scale: p1, alpha: clamp(p1), border: '#b38cff' });
  pill(fx, 'BARBADOS’ NET', W / 2, 1122, { size: 54, scale: p2, alpha: clamp(p2), border: '#4ade80' });
  bug(t, 2, 2, "89'");
  stamp('BOTH!', W / 2, H / 2, t, bothT.tBoth, { size: 120, color: '#1f5fd6', rot: -0.08 });
}

// ================================================================= WIN: hold on, then the golden goal in extra time (2-2 -> 4-2)
const P_WIN = [-1.6, BALL_R, 13.2];
const F_WIN = goalFlight(2.3, 1.55, 22, { p0: P_WIN, spin: 18 });
const rigWin = kickerRig(yel[0], F_WIN.v0, P_WIN, 0.3);
const winT = (() => {
  const s = SH.win, tg = wordT('win', 'scored') + 0.5, tk = tg - F_WIN.tHit, tE = s.t1 + 1;
  return { tg, tk, runFor: 1.0, tET: wordT('win', 'on'), tWon: wordT('win', 'won') - 0.05,
    map: monotone([s.t0, tk, tg, tE], [s.t0 - tk, 0, F_WIN.tHit, F_WIN.tHit + 0.75 * (tE - tg)]) };
})();
function shotWin(t, frame) {
  hideAll();
  const a = winT.map(t), g = F_WIN.tHit;
  if (a < g + 0.15) poseKicker(rigWin, a, winT.runFor, 5.2); else poseCeleb(rigWin, a, g + 0.15, 1.9);
  if (a < 0) dribble(rigWin, a, 5.2); else placeBall(F_WIN, a);
  if (a > 0.02) ball.userData.mesh.material = GOLD_BALL;
  const bp = ball.position;
  poseKeeper(gkG, { x: -0.1, p: diveP(a, 0.16), dir: 1, reach: 1.25, lift: 0.5, tilt: 1.1, t, face: V(-1.6, 0, 13.2) });
  standAt(red[2], 3.6, 7.2, facing(3.6, 7.2, -1.6, 13.2), blendAt(DEF, HANDS_HEAD, a, g + 0.1), bp);
  standAt(red[3], -4.4, 9.4, facing(-4.4, 9.4, -1.6, 13.2), blendAt(DEF, SHRUG, a, g + 0.2), bp);
  const ua = a - g;
  runAt(yel[1], -6.5 + 1.8 * Math.max(0, ua), 15.5 - 1.2 * Math.max(0, ua), facing(-6.5, 15, -2, 9), a * 2 * Math.PI * 1.6, ua > 0 ? ARMS_UP : null);
  const s = SH.win, k = easeOut3(smooth(s.t0, s.t1, t));
  cam(vlerp(V(-3.8, 3.0, 21.5), V(-3.2, 2.7, 19.8), k), V(-0.2, 1.0, 1.5), lerp(42, 36, smooth(winT.tg, winT.tg + 0.8, t)));
  shake(t, winT.tg, 0.012);
  renderer.render(S, camera);
  // golden trail
  if (a > 0 && a < F_WIN.tHit + 0.05) {
    for (let i = 0; i < 10; i++) {
      const pp = project(F_WIN.at(Math.max(0, a - 0.012 * i * 1.5)).p);
      fx.save(); fx.globalAlpha = 0.85 * (1 - i / 10); starPath(fx, pp.x + Math.sin(i * 7) * 10, pp.y + Math.cos(i * 5) * 10, 16 - i, 4); fx.fillStyle = '#ffe27a'; fx.fill(); fx.restore();
    }
  }
  // score bug: 90' -> extra time; the golden goal counts two
  const big = easeOut3(clamp((t - winT.tWon) / 0.35));
  const clock = t < winT.tET ? "90'" : 'EXTRA TIME';
  bug(t, t < winT.tg ? 2 : 4, 2, clock, { tA: winT.tg, x: W / 2, y: lerp(BUG.y, 600, big), s: lerp(BUG.s, 1.0, big), clockBg: t < winT.tET ? undefined : '#ffd60a' });
  const pg = clamp((t - winT.tg - 0.05) / 0.01) * (1 - smooth(winT.tWon - 0.1, winT.tWon + 0.1, t));
  if (pg > 0) stamp('GOLDEN GOAL\nCOUNTS 2', W / 2, 520, t, winT.tg + 0.05, { size: 90, color: '#b7791f', fill: 'rgba(255,246,214,0.96)', alpha: pg });
  const pw = pop(t, winT.tWon + 0.3, 0.25);
  if (pw > 0) {
    pill(fx, 'WON BY EXACTLY 2', W / 2, 830, { size: 60, scale: pw, alpha: clamp(pw), bg: 'rgba(255,214,10,0.96)', color: '#111', border: 'rgba(0,0,0,0.45)' });
    sparkles(frame, W / 2, 640, 470, 170, pw, 7);
  }
}

// ================================================================= LOOP: "all thanks to this" -> rewinds to the opening frame
const loopT = { tThis: wordT('loop', 'this') - 0.05 };
const loopMap = monotone([SH.loop.t0, SH.loop.t0 + 0.75, TL.duration], [F_OG.tHit + 0.9, hookT.map(0), hookT.map(0)]);
function shotLoop(t) {
  hideAll();
  hookAction(Math.max(hookT.map(0), loopMap(t)));
  const s = SH.loop, k = easeOut3(smooth(s.t0, TL.duration, t));
  cam(vlerp(V(-1.0, 9.5, 30), HOOK_CAM[0], k), vlerp(V(0.2, 0.5, 4), HOOK_CAM[1], k), lerp(48, HOOK_CAM[2], k));
  renderer.render(S, camera);
  // a quick tape-rewind glitch on the cut
  const rw = 1 - clamp((t - s.t0) / 0.35);
  if (rw > 0) {
    const r = rng(Math.round(t * 30) + 7);
    fx.save();
    for (let i = 0; i < 9; i++) { fx.globalAlpha = 0.35 * rw; fx.fillStyle = '#fff'; fx.fillRect(0, r() * H, W, 4 + r() * 14); }
    fx.globalAlpha = rw; fx.fillStyle = '#fff'; fx.strokeStyle = '#000'; fx.lineWidth = 8;
    for (const dx of [0, 70]) { fx.beginPath(); fx.moveTo(W / 2 + 20 - dx, 960 - 55); fx.lineTo(W / 2 - 70 - dx, 960); fx.lineTo(W / 2 + 20 - dx, 960 + 55); fx.closePath(); fx.stroke(); fx.fill(); }
    fx.restore();
  }
  const q = pop(t, loopT.tThis, 0.22) * (1 - smooth(TL.duration - 0.55, TL.duration - 0.15, t));
  if (q > 0.01) {
    const bp = project(ball.position), hp = project(yel[0].holder.position.clone().add(V(0, 2.05, 0)));
    ring(fx, bp.x, bp.y, 70 * q, { color: '#ffd60a', alpha: clamp(q), width: 9 });
    label(fx, 'THIS', hp.x, hp.y - 120, { size: 84, color: '#ffd60a', scale: q, alpha: clamp(q) });
    arrow(fx, hp.x, hp.y - 75, hp.x, hp.y - 5, { color: '#ffd60a', alpha: clamp(q), width: 12 });
  }
  bug(t, 2, 1, "87'");
}

// ---------------------------------------------------------------- frame
const SHOT_FN = { hook: shotHook, genius: shotGenius, need: shotNeed, late: shotLate, rule: shotRule, og: shotOg, either: shotEither, both: shotBoth, win: shotWin, loop: shotLoop };
window.renderFrame = (t) => {
  const frame = Math.round(t * 30);
  const shot = SHOT_LIST.find((s) => t >= s.t0 && t < s.t1) ?? SHOT_LIST[SHOT_LIST.length - 1];
  bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H);
  renderer.setClearColor(0x000000, 0);
  bg.fillStyle = '#000'; bg.fillRect(0, 0, W, H);
  SHOT_FN[shot.id](t, frame);
  vignette(0.34);
  grain(frame, 0.05);
  for (const id of ['need', 'late', 'rule', 'either', 'both']) { // quick white flash on the hard cuts
    const t0 = SH[id].t0;
    if (t >= t0 && t < t0 + 0.12) { fx.fillStyle = `rgba(255,255,255,${0.45 * (1 - (t - t0) / 0.12)})`; fx.fillRect(0, 0, W, H); }
  }
  drawCaptions(t);
  return shot.id;
};

// exact times (narration seconds) of sound-worthy moments, for the audio mix
window.EVENTS = (() => ({
  cuts: SHOT_LIST.map((x) => x.t0), ids: ORDER,
  hook_kick: hookT.tk, hook_net: hookT.tg, purpose: wordT('hook', 'purpose') - 0.05, genius: geniusT.tg,
  need_in: SH.need.t0, year: needT.t94 - 0.05, brb: needT.tB - 0.05, grn: needT.tG - 0.05, need_stamp: needT.tBy,
  late_kick: lateT.tk, late_net: lateT.tg, not_enough: lateT.t21,
  rule_rise: SH.rule.t0, rule_extra: ruleT.tExtra, rule_goal: ruleT.tGoal, rule_double: ruleT.tDouble,
  og_pass: ogT.tPass, og_kick: ogT.tk, og_net: ogT.tg, et_stamp: ogT.tForce,
  either_go: eitherT.tGo, either_a: eitherT.tEither - 0.05, either_b: eitherT.tNet - 0.05, out_stamp: eitherT.tOut,
  both_in: SH.both.t0, both_stamp: bothT.tBoth,
  whistle: winT.tET - 0.25, win_kick: winT.tk, win_net: winT.tg, won: winT.tWon,
  loop_rewind: SH.loop.t0, this_: loopT.tThis,
  end: TL.duration,
}))();
window.DBG = { F_OG, hookT, lateT, ogT, winT, SH, ball, V, red, yel, gkB, gkG, camera, S, THREE };
window.TIMELINE = TL;
window.CHUNKS = CHUNKS;
window.SHOT_LIST = SHOT_LIST;
window.READY = true;
