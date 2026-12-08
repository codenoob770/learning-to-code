// "Why goalkeepers should stop diving on penalties" -- a 3D explainer short, rendered frame by frame.
// Reuses the stadium, players, ball and ball physics from ../../soccer-short/scene.
import * as THREE from 'three';
import { aimShot, sampleAt, timeAtZ, BALL_R } from '/soccer-short/scene/physics.js';
import {
  makeBall, makeStadium, makeGoal, makeHuman, applyPose, mixPose, POSES, runPose, kickPose,
  faceAngle, setKit, rng, GOAL,
} from '/soccer-short/scene/world.js';

const W = 1080, H = 1920;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, f) => a + (b - a) * f;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
const vlerp = (a, b, f) => a.clone().lerp(b, f);
const pop = (t, t0, d = 0.18) => (t < t0 ? 0 : t > t0 + d ? 1 : easeOutBack((t - t0) / d));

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
const ORDER = ['hook', 'fast', 'late', 'guess', 'study', 'dove', 'saves', 'why', 'y1976', 'chip', 'name'];
const SHOT_LIST = ORDER.map((id, i) => ({
  id, t0: i === 0 ? 0 : cut(ORDER[i - 1], id), t1: i === ORDER.length - 1 ? TL.duration + 1 : cut(id, ORDER[i + 1]),
}));
const SH = Object.fromEntries(SHOT_LIST.map((s) => [s.id, s]));

// ---------------------------------------------------------------- world
const stadium = makeStadium(renderer, { boards: ['PENALTY', 'SAVE IT', 'GUESS', 'STAY', 'DIVE', 'GOLAZO', 'TOP BINS', 'CHIP IT'] });
const S = stadium.scene;
const goal = makeGoal(); S.add(goal);
const ball = makeBall(renderer); S.add(ball);
const KIT = {
  kicker: { shirt: 0x1565d8, shorts: 0xffffff, socks: 0x1565d8 },
  keeper: { shirt: 0xff7a1a, socks: 0xff7a1a, arms: 0xff7a1a, shorts: 0x111111 },
  kicker76: { shirt: 0xf2f2f2, shorts: 0x23305e, socks: 0xc62828 },
  keeper76: { shirt: 0x3d3d3d, socks: 0x2a2a2a, arms: 0x3d3d3d, shorts: 0x2a2a2a },
};
const kicker = makeHuman({ ...KIT.kicker, skin: 0xc68642, hair: 0x1a1a1a, boots: 0xf2f2f2 });
const keeper = makeHuman({ ...KIT.keeper, skin: 0xf1c27d, hair: 0x6b4423, gloves: 0xffffff });
// see-through "ghost" keepers for the 94% shot
const GHOSTS = [
  { dir: 1, reach: 1.35, lift: 0.75, tilt: 1.05 }, { dir: 1, reach: 1.25, lift: 0.4, tilt: 1.25 }, { dir: 1, reach: 1.1, lift: 0.12, tilt: 1.42 },
  { dir: -1, reach: 1.35, lift: 0.75, tilt: 1.05 }, { dir: -1, reach: 1.25, lift: 0.4, tilt: 1.25 }, { dir: -1, reach: 1.1, lift: 0.12, tilt: 1.42 },
].map((g) => {
  const h = makeHuman({ ...KIT.keeper, skin: 0xf1c27d, hair: 0x6b4423, gloves: 0xffffff });
  for (const m of Object.values(h.M)) { m.transparent = true; m.depthWrite = false; m.opacity = 0.55; }
  h.holder.traverse((o) => { o.castShadow = false; });
  return { ...g, h };
});
for (const h of [kicker, keeper, ...GHOSTS.map((g) => g.h)]) S.add(h.holder);
const camera = new THREE.PerspectiveCamera(60, W / H, 0.05, 600);
const SPOT = [0, BALL_R, 11];
const KEEPER_Z = 0.3;

// ---------------------------------------------------------------- ball flights
// aim from p0 so the ball centre passes through tgt = [x, y, z] (z = 0 is the goal line).
// No spin on these, so shifting the problem along z is exact.
function aimAt(p0, speed, tgt, kd = 0.013) {
  const K = aimShot({ p0: [p0[0], p0[1], p0[2] - tgt[2]], speed, spin: 0, kd, km: 0, target: [tgt[0], tgt[1]] });
  const Sm = K.samples.map((s) => ({ ...s, p: [s.p[0], s.p[1], s.p[2] + tgt[2]] }));
  return { v0: V(...K.v0), Sm, Tc: timeAtZ(Sm, tgt[2]) };
}
// a shot that ends up in the net (with net bulge)
function goalFlight(tx, ty, speed, o = {}) {
  const p0 = o.p0 ?? SPOT, kd = o.kd ?? 0.013;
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
function placeBall(F, t, scale = 1) {
  const st = F.at(t);
  ball.visible = true;
  ball.position.copy(st.p);
  ball.scale.setScalar(scale);
  ball.userData.mesh.quaternion.setFromAxisAngle(F.axis, F.spinAngle(t));
  if (st.bulge > 0) goal.userData.setBulge(st.c, st.bulge, F.outDir);
  else goal.userData.setBulge(null, 0, F.outDir ?? V(0, 0, -1));
  return st;
}

// ---------------------------------------------------------------- people
const KICK_DUR = 0.42, KICK_PH0 = -0.55 * KICK_DUR;
function kickerRig(v0, p0 = SPOT, approach = 0.38) {
  const v = v0.clone(); v.y = 0; v.normalize();
  const theta = faceAngle(v.x, v.z) + approach;
  const fwd = V(-Math.sin(theta), 0, -Math.cos(theta)), right = V(Math.cos(theta), 0, -Math.sin(theta));
  kicker.holder.position.set(0, 0, 0); kicker.holder.rotation.set(0, 0, 0); kicker.root.rotation.set(0, theta, 0);
  applyPose(kicker, kickPose(0.55));
  kicker.holder.updateMatrixWorld(true);
  const foot = new THREE.Vector3(); kicker.footR.getWorldPosition(foot);
  const want = V(...p0).addScaledVector(right, 0.17).addScaledVector(fwd, -0.03);
  const plant = want.sub(foot); plant.y = 0;
  plant.addScaledVector(fwd, -0.55 * 0.3);
  return { theta, fwd, right, plant };
}
// a = action time relative to ball contact (s). Before -runFor the kicker waits at the top of his run.
function poseKicker(rig, a, runFor = 1.2, speed = 5.2) {
  kicker.holder.visible = true;
  kicker.holder.rotation.set(0, 0, 0);
  const ph = (a - KICK_PH0) / KICK_DUR;
  kicker.root.rotation.set(0, rig.theta, 0);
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
  kicker.holder.position.copy(pos);
  applyPose(kicker, pose);
}

// goalkeeper. p: dive progress (0 = set, 1 = landed), dir: +1 dives toward +x (his LEFT), -1 toward -x (his RIGHT)
const DIVE_POSE = { ...POSES.keeper, shX: [0.1, 0.1], shZ: [-2.6, 2.6], elX: [0.15, 0.15], knee: [-0.35, -0.25], hipX: [0.15, 0.25], torsoX: -0.05, torsoZ: 0 };
function poseKeeper(h, o) {
  const { x = 0, z = KEEPER_Z, p = 0, dir = 1, reach = 1.3, lift = 0.4, tilt = 1.2, t = 0, look = null, extra = null } = o;
  h.holder.visible = true;
  const pc = clamp(p);
  const e = 1 - Math.pow(1 - pc, 2.2);
  const land = smooth(1, 1.3, p); // after landing: settle flat on the grass
  const air = lift * Math.sin(Math.PI * Math.min(1, pc * 1.25)) * (pc < 1 ? 1 : 0);
  h.holder.position.set(x + dir * (reach * e + 0.12 * land), air + 0.1 * land, z);
  h.holder.rotation.set(0, 0, -dir * (tilt * e + (1.42 - tilt) * land));
  h.root.rotation.set(0, faceAngle(0 - x, SPOT[2] - z), 0);
  let pose = mixPose(POSES.keeper, DIVE_POSE, smooth(0, 0.45, pc));
  if (extra) pose = mixPose(pose, extra.pose, extra.f);
  pose.torsoY = Math.sin(t * 9) * 0.03 * (1 - e);
  if (look) pose.headY = look;
  applyPose(h, pose);
}
const diveP = (sim, start, dur = 0.55) => (sim - start) / dur;
const CATCH_POSE = { ...POSES.keeper, hipX: [0.3, 0.3], knee: [-0.55, -0.55], torsoX: -0.3, headX: 0.15, shX: [1.15, 1.15], shZ: [0.32, -0.32], elX: [0.85, 0.85] };
const SHRUG_POSE = { ...POSES.stand, shX: [0.25, 0.25], shZ: [-0.75, 0.75], elX: [1.75, 1.75], headX: 0.2, torsoX: 0.05 };
function gloveWorld(h, side = 'R') {
  h.holder.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  h['el' + side].children[1].getWorldPosition(p);
  return p;
}

function hideAll() {
  for (const h of [kicker, keeper, ...GHOSTS.map((g) => g.h)]) h.holder.visible = false;
  ball.visible = false;
  goal.userData.setBulge(null, 0, V(0, 0, -1));
}
function kits(era) {
  setKit(kicker, era === 76 ? KIT.kicker76 : KIT.kicker);
  setKit(keeper, era === 76 ? KIT.keeper76 : KIT.keeper);
}

// ---------------------------------------------------------------- the shots' ball flights
const F_HOOK = goalFlight(0.3, 1.15, 24, { spin: 14 });            // straight down the middle
const F_FAST = goalFlight(2.85, 1.85, 26.5, { spin: 20 });         // hard, top corner
const F_WHY = goalFlight(-2.95, 0.42, 25, { spin: 20 });           // low corner past a keeper who stands still
const F_CHIP = goalFlight(0.05, 1.3, 12.5, { spin: -9, bulge: 0.35 }); // the Panenka: soft chip, backspin
const MONTAGE = [
  [-2.6, 0.6, -1], [2.4, 1.6, -1], [0.2, 0.8, 1], [-2.9, 1.7, -1], [2.8, 0.4, -1],
  [-1.9, 0.35, 1], [0.0, 1.5, -1], [2.1, 1.0, 1], [-2.4, 1.2, 1], [2.6, 1.9, -1], [-0.3, 0.5, 1], [1.6, 0.4, -1],
].map(([x, y, d], i) => ({ F: goalFlight(x, y, 24 + (i % 3) * 1.5, { spin: 18 }), dir: d }));

// GUESS: keeper guesses his right (-x) and gets a glove to it. Aim the ball at his glove at contact time.
const GUESS = (() => {
  const start = -0.08, dir = -1, opt = { dir, reach: 1.3, lift: 0.45, tilt: 1.1 };
  let tc = 0.42, tgt, A;
  for (let k = 0; k < 6; k++) {
    poseKeeper(keeper, { ...opt, p: diveP(tc, start) });
    const g = gloveWorld(keeper, 'R');
    tgt = [g.x + 0.02, g.y + 0.03, g.z + 0.13];
    A = aimAt(SPOT, 23, tgt);
    tc = A.Tc;
  }
  const vin = V(...sampleAt(A.Sm, tc).v), pc = V(...tgt);
  const vout = V(vin.x * 0.3 - 2.4, 2.6, -vin.z * 0.16);
  return {
    start, opt, tc, p0: V(...SPOT), v0: A.v0, spin: 18, axis: V(1, 0, 0), Tg: tc, tHit: tc,
    at(t) {
      if (t <= tc) return { p: V(...sampleAt(A.Sm, Math.max(0, t)).p), bulge: 0 };
      const u = t - tc;
      const p = pc.clone().addScaledVector(vout, u); p.y = pc.y + vout.y * u - 4.9 * u * u;
      if (p.y < BALL_R) p.y = BALL_R + Math.abs(p.y - BALL_R) * 0.45;
      return { p, bulge: 0 };
    },
    spinAngle(t) { return this.spin * Math.max(0, t) * (t > tc ? -1.5 : 1); },
  };
})();

// SAVES: keeper stays in the middle and catches it at the chest
const CATCH = (() => {
  const tgt = [0.05, 1.12, KEEPER_Z + 0.42];
  const A = aimAt(SPOT, 22, tgt);
  return {
    tc: A.Tc, p0: V(...SPOT), v0: A.v0, spin: 16, axis: V(1, 0, 0), Tg: A.Tc, tHit: A.Tc, Sm: A.Sm,
    at(t) { return { p: V(...sampleAt(A.Sm, Math.min(Math.max(0, t), A.Tc)).p), bulge: 0 }; },
    spinAngle(t) { return this.spin * Math.min(Math.max(0, t), this.tc); },
  };
})();

const rigHook = kickerRig(F_HOOK.v0), rigFast = kickerRig(F_FAST.v0), rigGuess = kickerRig(GUESS.v0);
const rigCatch = kickerRig(CATCH.v0), rigChip = kickerRig(F_CHIP.v0, SPOT, 0.5);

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
function panel(ctx, x, y, w, h, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(9,14,26,0.86)'; ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 34); ctx.fill(); ctx.stroke();
  ctx.restore();
}
// faint motion trail behind the ball so it reads on a phone screen
function ballTrail(F, sim, len = 0.08, alpha = 0.55, until = null) {
  const end = until ?? F.tHit + 0.03;
  if (sim <= 0.01 || sim > end) return;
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

// ---------------------------------------------------------------- grain / vignette / retro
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
function retro(frame) {
  glc.style.filter = 'sepia(0.5) saturate(0.65) contrast(1.1) brightness(0.96)';
  grain(frame, 0.17);
  // occasional film scratch
  const r = rng(frame * 7 + 3);
  if (r() < 0.35) { fx.save(); fx.globalAlpha = 0.18; fx.fillStyle = '#fff'; fx.fillRect(r() * W, 0, 2, H); fx.restore(); }
}
function stamp76(t, t0) {
  const al = smooth(t0 + 0.05, t0 + 0.35, t);
  label(fx, '1976', 130, 300, { size: 92, align: 'left', alpha: al, strokeW: 16 });
  label(fx, 'EURO FINAL', 134, 372, { size: 40, align: 'left', alpha: al * 0.95, color: '#f7d417', strokeW: 10 });
}

function cam(pos, look, fov = 60) {
  camera.fov = fov; camera.up.set(0, 1, 0);
  camera.position.copy(pos); camera.lookAt(look);
  camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- HOOK: keeper dives, ball goes down the middle
const hookT = (() => {
  const s = SH.hook, tk = 0.95, tg = 2.2;
  return { tk, tg, map: monotone([s.t0, tk, tg, s.t1 + 0.5], [-0.95, 0, F_HOOK.tHit, F_HOOK.tHit + 0.95]) };
})();
const HOOK_DIVE = { start: -0.06, dir: 1 };
function shotHook(t) {
  kits(); hideAll();
  const a = hookT.map(t), sim = Math.max(0, a);
  const st = placeBall(F_HOOK, sim);
  poseKicker(rigHook, a, 0.95);
  poseKeeper(keeper, { dir: HOOK_DIVE.dir, p: diveP(a, HOOK_DIVE.start), reach: 1.3, lift: 0.45, tilt: 1.15, t });
  const k = smooth(-0.1, 0.45, a);
  const pos = V(1.7, lerp(2.5, 2.2, k), lerp(20.5, 19.5, k));
  const look = vlerp(V(0.4, 0.9, 6), V(0.55, 1.0, 0), k);
  cam(pos, look, lerp(46, 28, k));
  camera.rotation.z += 0.003 * Math.sin(t * 23) * smooth(0, 0.05, sim) * (1 - smooth(0.4, 0.9, sim));
  renderer.render(S, camera);
  ballTrail(F_HOOK, sim);
  // after the goal: where the keeper went vs where the ball went
  const tA = hookT.tg + 0.35;
  if (t > tA) {
    const b = project(st.p), kp = project(keeper.holder.position.clone().add(V(0, 0.5, 0)));
    const a1 = pop(t, tA), a2 = pop(t, tA + 0.35);
    ring(fx, b.x, b.y, 62 * a1, { color: '#3ddc84', alpha: clamp(a1) });
    label(fx, 'MIDDLE', b.x, b.y - 120, { size: 58, color: '#3ddc84', scale: a1, alpha: clamp(a1) });
    const kx = clamp(kp.x, 170, W - 170);
    label(fx, 'DIVED', kx, kp.y - 230, { size: 58, color: '#ff5252', scale: a2, alpha: clamp(a2) });
    arrow(fx, kx, kp.y - 180, kp.x, kp.y - 70, { color: '#ff5252', alpha: clamp(a2), width: 12 });
  }
}

// ---------------------------------------------------------------- FAST: stopwatch on a hard penalty
const LATE = { start: 0.2, dir: 1 }; // keeper only reacts after seeing the shot
const fastT = (() => {
  const s = SH.fast, tk = s.t0 + 0.6, tg = tk + 2.0;
  return { tk, tg, map: monotone([s.t0, tk, tg, s.t1 + 0.5], [-0.6, 0, F_FAST.Tg, F_FAST.Tg + 0.4]) };
})();
function stopwatch(sec, x, y, al, done) {
  const sc = done ? 1 + 0.08 * Math.sin(Math.min(1, done) * Math.PI) : 1;
  panel(fx, x - 260, y - 120, 520, 240, al);
  label(fx, sec.toFixed(2), x - 34, y - 8, { size: 150, alpha: al, color: done ? '#ffd60a' : '#fff', scale: sc, strokeW: 0.01 });
  label(fx, 's', x + 196, y + 22, { size: 70, alpha: al, color: done ? '#ffd60a' : '#fff', strokeW: 0.01 });
  label(fx, 'TO REACH THE GOAL', x, y + 92, { size: 30, alpha: al * 0.85, font: 'InterX', weight: 800, strokeW: 0.01, color: '#c9d3e6' });
}
function shotFast(t) {
  kits(); hideAll();
  const a = fastT.map(t), sim = Math.max(0, a);
  placeBall(F_FAST, sim);
  poseKicker(rigFast, a, 0.6);
  poseKeeper(keeper, { dir: LATE.dir, p: diveP(a, LATE.start), reach: 1.3, lift: 0.5, tilt: 1.05, t });
  const s = SH.fast;
  const k = smooth(s.t0, s.t1, t);
  cam(V(lerp(3.0, 2.7, k), lerp(2.4, 2.2, k), lerp(15.0, 14.0, k)), V(0.9, 1.25, 1.5), 50);
  renderer.render(S, camera);
  ballTrail(F_FAST, sim, 0.07);
  const al = smooth(s.t0 + 0.1, s.t0 + 0.35, t);
  const shown = Math.min(sim, F_FAST.Tg);
  stopwatch(a < 0 ? 0 : shown, W / 2, 330, al, sim >= F_FAST.Tg ? smooth(F_FAST.Tg, F_FAST.Tg + 0.15, sim) : 0);
  if (sim > 0 && sim < F_FAST.Tg + 0.1) pill(fx, 'SLOW MOTION', W / 2, 520, { size: 32, alpha: al * 0.9, bg: 'rgba(200,20,40,0.85)' });
}

// ---------------------------------------------------------------- LATE: same kick from behind the goal, keeper too slow
const lateT = (() => {
  const s = SH.late, tk = s.t0 + 0.35;
  return { tk, map: monotone([s.t0, tk, tk + 2.3, s.t1 + 0.5], [-0.35, 0, 0.82, 1.05]) };
})();
const LATE_DONE = LATE.start + 0.55; // when his dive would reach the corner
function raceBar(y, name, f, color, al) {
  const x0 = 250, x1 = 900;
  label(fx, name, x0 - 24, y, { size: 44, align: 'right', alpha: al, strokeW: 0.01 });
  fx.save(); fx.globalAlpha = al;
  fx.fillStyle = 'rgba(255,255,255,0.14)'; fx.beginPath(); fx.roundRect(x0, y - 26, x1 - x0, 52, 26); fx.fill();
  fx.fillStyle = color; fx.beginPath(); fx.roundRect(x0, y - 26, Math.max(52, (x1 - x0) * f), 52, 26); fx.fill();
  fx.restore();
}
function shotLate(t) {
  kits(); hideAll();
  const a = lateT.map(t), sim = Math.max(0, a);
  placeBall(F_FAST, sim);
  poseKicker(rigFast, a, 0.35);
  poseKeeper(keeper, { dir: LATE.dir, p: diveP(a, LATE.start), reach: 1.3, lift: 0.5, tilt: 1.05, t });
  cam(V(3.3, 1.55, -3.2), V(0.9, 1.25, 8), 60);
  renderer.render(S, camera);
  ballTrail(F_FAST, sim, 0.07);
  const s = SH.late, al = smooth(s.t0 + 0.05, s.t0 + 0.3, t);
  panel(fx, 60, 150, 960, 260, al);
  raceBar(230, 'BALL', clamp(sim / F_FAST.Tg), '#ffd60a', al);
  raceBar(330, 'DIVE', clamp((sim - LATE.start) / (LATE_DONE - LATE.start)), '#ff7a1a', al);
  // finish line
  fx.save(); fx.globalAlpha = al; fx.strokeStyle = '#fff'; fx.lineWidth = 5; fx.setLineDash([12, 10]);
  fx.beginPath(); fx.moveTo(900, 185); fx.lineTo(900, 375); fx.stroke(); fx.restore();
  if (sim >= F_FAST.Tg) {
    const p = pop(sim, F_FAST.Tg, 0.12);
    label(fx, 'TOO LATE!', W / 2, 560, { size: 110, color: '#ff5252', scale: p, rot: -0.06, alpha: clamp(p) });
  }
}

// ---------------------------------------------------------------- GUESS: pick a side before the kick
const guessT = (() => {
  const s = SH.guess, td = wordT('guess', 'dive');
  const a0 = GUESS.start - (td - s.t0);
  return { td, map: monotone([s.t0, td - 1.4, td, td + 1.5, s.t1 + 0.5], [a0, GUESS.start - 1.4, GUESS.start, 0.62, 0.95]) };
})();
function shotGuess(t) {
  kits(); hideAll();
  const a = guessT.map(t), sim = Math.max(0, a);
  const st = placeBall(GUESS, sim);
  poseKicker(rigGuess, a, 1.0);
  poseKeeper(keeper, { ...GUESS.opt, p: diveP(a, GUESS.start), t });
  const s = SH.guess, k = smooth(s.t0, s.t1, t);
  cam(V(lerp(-0.4, -0.7, k), lerp(1.95, 1.85, k), lerp(-6.4, -6.0, k)), V(-0.85, 1.05, 5), 62);
  renderer.render(S, camera);
  ballTrail(GUESS, sim, 0.07, 0.55, GUESS.tc + 0.4);
  // LEFT? RIGHT? before he goes (his left is screen-left from behind him)
  const tq = wordT('guess', 'guess');
  const al = smooth(tq - 0.1, tq + 0.1, t) * (1 - smooth(guessT.td + 0.1, guessT.td + 0.4, t));
  if (al > 0) {
    const kp = project(V(0, 1.0, KEEPER_Z));
    const L = project(V(1.1, 1.2, KEEPER_Z)), R = project(V(-2.2, 1.2, KEEPER_Z));
    const pl = pop(t, tq), pr = pop(t, tq + 0.25);
    arrow(fx, kp.x - 70, kp.y - 40, L.x + 20, L.y - 40, { color: '#ffd60a', alpha: al * clamp(pl), width: 13 });
    arrow(fx, kp.x + 70, kp.y - 40, R.x - 20, R.y - 40, { color: '#ffd60a', alpha: al * clamp(pr), width: 13 });
    label(fx, 'LEFT?', clamp(L.x, 150, W - 150), L.y - 130, { size: 62, alpha: al, scale: pl });
    label(fx, 'RIGHT?', clamp(R.x, 170, W - 170), R.y - 130, { size: 62, alpha: al, scale: pr });
  }
  if (sim > GUESS.tc) {
    const p = pop(sim, GUESS.tc + 0.03, 0.12), b = project(st.p);
    label(fx, 'SAVED!', W / 2, 560, { size: 110, color: '#3ddc84', scale: p, rot: -0.05, alpha: clamp(p) });
    void b;
  }
}

// ---------------------------------------------------------------- STUDY: fast-forward montage, counter to 286
const studyT = (() => {
  const s = SH.study;
  const tCount = wordT('study', '286', 0, 'e');
  const tFound = wordT('study', 'found');
  return { tCount, tFound, slot: 0.36 };
})();
function shotStudy(t, frame) {
  kits(); hideAll();
  const s = SH.study;
  const u = Math.min(t, studyT.tFound) - s.t0;
  const i = Math.min(MONTAGE.length - 1, Math.floor(u / studyT.slot));
  const m = MONTAGE[i];
  const local = (u - i * studyT.slot) * 1.75 - 0.08; // fast forward
  const frozen = t > studyT.tFound;
  const sim = frozen ? m.F.tHit + 0.3 : local;
  placeBall(m.F, Math.max(0, sim));
  poseKeeper(keeper, { dir: m.dir, p: diveP(sim, -0.05), reach: 1.25, lift: 0.4, tilt: 1.15, t });
  const k = smooth(studyT.tFound, s.t1, t);
  cam(vlerp(V(0, 2.7, 14.2), V(0, 1.9, 9.0), k), V(0, 1.0, 0), 58);
  renderer.render(S, camera);
  if (!frozen) ballTrail(m.F, Math.max(0, sim), 0.08);
  // fast-forward look
  if (!frozen) {
    fx.save(); fx.globalAlpha = 0.1; fx.fillStyle = '#9fc4ff'; fx.fillRect(0, 0, W, H); fx.restore();
    label(fx, '▶▶', 930, 140, { size: 64, alpha: 0.6 + 0.4 * (frame % 10 < 5 ? 1 : 0), strokeW: 10 });
  }
  const al = smooth(s.t0 + 0.05, s.t0 + 0.3, t);
  const n = Math.round(286 * smooth(s.t0 + 0.1, studyT.tCount, t) ** 0.9);
  panel(fx, W / 2 - 330, 170, 660, 330, al);
  label(fx, 'PENALTIES STUDIED', W / 2, 235, { size: 40, alpha: al, color: '#c9d3e6', strokeW: 0.01 });
  label(fx, String(n), W / 2, 365, { size: 190, alpha: al, color: n === 286 ? '#ffd60a' : '#fff', strokeW: 0.01, scale: n === 286 ? 1 + 0.06 * (1 - smooth(studyT.tCount, studyT.tCount + 0.25, t)) : 1 });
  if (frozen) {
    const p = pop(t, studyT.tFound + 0.25);
    label(fx, 'WAIT...', W / 2, 620, { size: 96, color: '#ffd60a', scale: p, alpha: clamp(p), rot: -0.05 });
  }
}

// ---------------------------------------------------------------- DOVE: 94% dive, ghosts of all the dives
const doveT = (() => ({ td: wordT('dove', 'dived'), tl: wordT('dove', 'left'), tr: wordT('dove', 'right'), t94: wordT('dove', '94') }))();
function shotDove(t) {
  kits(); hideAll();
  const s = SH.dove;
  poseKeeper(keeper, { p: 0, t });
  GHOSTS.forEach((g, i) => {
    const t0 = (g.dir > 0 ? doveT.tl : doveT.tr) - 0.35 + (i % 3) * 0.14;
    const p = smooth(t0, t0 + 0.55, t) * 1.0;
    if (p <= 0) return;
    poseKeeper(g.h, { dir: g.dir, p: p * 0.92, reach: g.reach, lift: g.lift, tilt: g.tilt, t: 0 });
    // poseKeeper's lift is an arc; freeze each ghost mid-air at its own height instead
    g.h.holder.position.y = g.lift * 0.85 * smooth(0, 0.6, p);
  });
  const k = smooth(s.t0, s.t1, t);
  cam(V(0, 1.3, lerp(10.2, 9.6, k)), V(0, 1.15, 0), 62);
  renderer.render(S, camera);
  // 94% hero number
  const p = pop(t, doveT.t94 - 0.05, 0.22);
  const al = clamp(p);
  label(fx, `${Math.round(94 * smooth(doveT.t94 - 0.05, doveT.t94 + 0.5, t))}%`, W / 2, 330, { size: 230, color: '#ffd60a', scale: p, alpha: al, strokeW: 30 });
  label(fx, 'DIVED LEFT OR RIGHT', W / 2, 480, { size: 52, alpha: al, strokeW: 12 });
  // arrows each way + the lonely middle
  const kp = project(V(0, 1.0, KEEPER_Z)), L = project(V(2.9, 1.0, KEEPER_Z)), R = project(V(-2.9, 1.0, KEEPER_Z));
  const aL = smooth(doveT.tl - 0.2, doveT.tl + 0.1, t), aR = smooth(doveT.tr - 0.2, doveT.tr + 0.1, t);
  // from the kicker's side, the keeper's LEFT (+x) is on the right of the screen
  const ay = 640;
  arrow(fx, W / 2 + 150, ay, Math.min(W - 40, L.x), ay, { color: '#fff', alpha: aL * 0.9, width: 12 });
  arrow(fx, W / 2 - 150, ay, Math.max(40, R.x), ay, { color: '#fff', alpha: aR * 0.9, width: 12 });
  const am = smooth(doveT.t94 + 0.6, doveT.t94 + 0.9, t);
  if (am > 0) {
    label(fx, '6%', W / 2, ay - 12, { size: 64, alpha: am, color: '#fff' });
    label(fx, 'STAYED', W / 2, ay + 48, { size: 32, alpha: am * 0.9, color: '#c9d3e6', strokeW: 8 });
  }
}

// ---------------------------------------------------------------- SAVES: stay in the middle, catch it; save-rate bars
const savesT = (() => {
  const s = SH.saves, tk = s.t0 + 0.55;
  return { tk, tb: wordT('saves', 'saved'), map: monotone([s.t0, tk, tk + 0.9, s.t1 + 0.5], [-0.55, 0, CATCH.tc, CATCH.tc + 0.6]) };
})();
// emphasis bars: the one that matters in accent green, the rest in de-emphasis gray (values: Bar-Eli et al. 2007)
const BARS = [
  { name: 'DIVED\nLEFT', v: 14.2, color: '#6b7280' },
  { name: 'STAYED\nMIDDLE', v: 33.3, color: '#27b36a' },
  { name: 'DIVED\nRIGHT', v: 12.6, color: '#6b7280' },
];
function saveBars(t, t0, al) {
  const x0 = 110, y0 = 140, w = 860, h = 640;
  panel(fx, x0, y0, w, h, al);
  label(fx, 'PENALTIES SAVED', W / 2, y0 + 62, { size: 44, alpha: al, color: '#fff', strokeW: 0.01 });
  const base = y0 + h - 130, maxH = 280, bw = 200, gap = 62;
  const left = W / 2 - (3 * bw + 2 * gap) / 2;
  // baseline
  fx.save(); fx.globalAlpha = al; fx.fillStyle = 'rgba(255,255,255,0.35)'; fx.fillRect(left - 20, base, 3 * bw + 2 * gap + 40, 3); fx.restore();
  BARS.forEach((b, i) => {
    const tg = t0 + (i === 1 ? 0.45 : 0.05 * i);
    const g = smooth(tg, tg + 0.5, t);
    const bh = maxH * (b.v / 33.3) * g;
    const x = left + i * (bw + gap);
    fx.save(); fx.globalAlpha = al; fx.fillStyle = b.color;
    // rounded data-end, square at the baseline
    fx.beginPath(); fx.roundRect(x, base - bh, bw, bh, [14, 14, 0, 0]); fx.fill(); fx.restore();
    if (g > 0.05) label(fx, `${Math.round(b.v * g)}%`, x + bw / 2, base - bh - 44, { size: i === 1 ? 72 : 54, alpha: al * clamp(g * 3), strokeW: 0.01 });
    label(fx, b.name, x + bw / 2, base + 66, { size: 36, alpha: al, color: i === 1 ? '#fff' : '#c9d3e6', strokeW: 0.01, font: 'InterX', weight: 800 });
  });
  const x2 = smooth(t0 + 1.2, t0 + 1.5, t);
  if (x2 > 0) label(fx, '2X+', left + 1.5 * bw + gap + 128, base - maxH + 10, { size: 58, color: '#ffd60a', alpha: al * x2, scale: pop(t, t0 + 1.2), rot: 0.12 });
}
function shotSaves(t) {
  kits(); hideAll();
  const a = savesT.map(t), sim = Math.max(0, a);
  poseKicker(rigCatch, a, 0.55);
  const caught = smooth(CATCH.tc - 0.12, CATCH.tc, sim);
  poseKeeper(keeper, { p: 0, t, extra: { pose: CATCH_POSE, f: caught } });
  if (sim < CATCH.tc) placeBall(CATCH, sim);
  else {
    const gl = gloveWorld(keeper, 'L'), gr = gloveWorld(keeper, 'R');
    ball.visible = true; ball.scale.setScalar(1);
    ball.position.copy(gl.add(gr).multiplyScalar(0.5)).add(V(0, 0.04, 0.1));
  }
  const s = SH.saves, k = smooth(s.t0, s.t1, t);
  cam(V(lerp(0.7, 0.5, k), lerp(1.75, 1.65, k), lerp(-3.4, -3.0, k)), V(0, 1.1, 7), 60);
  renderer.render(S, camera);
  if (sim < CATCH.tc) ballTrail(CATCH, sim, 0.07, 0.55, CATCH.tc);
  if (sim >= CATCH.tc && t < savesT.tb - 0.2) {
    const p = pop(sim, CATCH.tc, 0.12);
    label(fx, 'SAVED!', W / 2, 560, { size: 110, color: '#3ddc84', scale: p, rot: -0.05, alpha: clamp(p) * (1 - smooth(savesT.tb - 0.5, savesT.tb - 0.2, t)) });
  }
  const al = smooth(savesT.tb - 0.3, savesT.tb, t);
  if (al > 0) saveBars(t, savesT.tb, al);
}

// ---------------------------------------------------------------- WHY: he just stands there and it goes in
const whyT = (() => {
  const s = SH.why, tk = wordT('why', 'letting') - 0.1;
  return { tk, ts: wordT('why', 'standing'), map: monotone([s.t0, tk, tk + 0.8, s.t1 + 0.5], [-(tk - s.t0), 0, F_WHY.tHit, F_WHY.tHit + 1.5]) };
})();
function shotWhy(t) {
  kits(); hideAll();
  const a = whyT.map(t), sim = Math.max(0, a);
  const st = sim > 0 ? placeBall(F_WHY, sim) : (placeBall(F_WHY, 0), ball.visible = false, null);
  const watch = smooth(0.15, 0.45, sim);
  const shrug = smooth(F_WHY.tHit + 0.25, F_WHY.tHit + 0.7, sim);
  poseKeeper(keeper, { p: 0, t, look: -1.1 * watch * (1 - 0.6 * shrug), extra: { pose: SHRUG_POSE, f: shrug } });
  const s = SH.why, k = smooth(s.t0, s.t1, t);
  cam(V(lerp(2.4, 1.8, k), lerp(1.3, 1.25, k), lerp(7.5, 6.2, k)), V(-0.7, 1.05, 0), 60);
  renderer.render(S, camera);
  if (st) ballTrail(F_WHY, sim, 0.07);
  if (t < whyT.tk) {
    const kp = project(V(0, 2.3, KEEPER_Z)), p = pop(t, s.t0 + 0.3);
    label(fx, '?', kp.x, kp.y - 40, { size: 150, color: '#ffd60a', scale: p, alpha: clamp(p) });
  }
  if (t > whyT.ts - 0.1) {
    const p = pop(t, whyT.ts - 0.1, 0.16);
    label(fx, 'JUST STOOD\nTHERE...', W / 2, 520, { size: 100, color: '#ff5252', scale: p, rot: -0.06, alpha: clamp(p) });
  }
}

// ---------------------------------------------------------------- 1976: Panenka
const chipT = (() => {
  const s = SH.chip, tk = wordT('chip', 'chipped') + 0.12;
  const runFor = 1.5;
  return { tk, runFor, map: monotone([s.t0, tk, tk + 1.2, s.t1, s.t1 + 0.5], [-(tk - s.t0) * 0.75, 0, 0.42, 0.42 + (s.t1 - tk - 1.2) * 0.33, 0.42 + (s.t1 + 0.5 - tk - 1.2) * 0.33]) };
})();
const nameT = (() => {
  const s = SH.name, a0 = chipT.map(s.t0);
  const tg = s.t0 + 1.4;
  return { tg, tt: wordT('name', 'called'), map: monotone([s.t0, tg, tg + 2.5], [a0, F_CHIP.tHit, F_CHIP.tHit + 1.3]) };
})();
const MAIER = { start: -0.1, dir: 1 }; // he dived to his left
function scene76(a) {
  kits(76); hideAll();
  const sim = Math.max(0, a);
  const st = placeBall(F_CHIP, sim);
  poseKicker(rigChip, a, chipT.runFor, 5.6);
  const cel = smooth(F_CHIP.tHit + 0.15, F_CHIP.tHit + 0.6, sim);
  if (cel > 0) {
    kicker.holder.position.y = 0.25 * Math.abs(Math.sin(Math.PI * clamp((sim - F_CHIP.tHit - 0.15) / 0.45))) * (sim < F_CHIP.tHit + 0.6 ? 1 : 0);
    applyPose(kicker, mixPose(POSES.stand, { ...POSES.stand, shX: [2.9, 2.9], shZ: [-0.35, 0.35], elX: [0.2, 0.2], headX: -0.25 }, cel));
  }
  poseKeeper(keeper, { dir: MAIER.dir, p: diveP(a, MAIER.start, 0.6), reach: 1.35, lift: 0.5, tilt: 1.1, t: a });
  return st;
}
function shotY1976(t, frame) {
  const s = SH.y1976;
  const a = chipT.map(SH.chip.t0) - 0.001; // frozen at the top of the run-up
  scene76(a);
  const k = smooth(s.t0, s.t1, t);
  cam(vlerp(V(9.5, 7.5, 30), V(6.6, 2.1, 23.2), k), vlerp(V(1.0, 0.5, 5), V(1.6, 1.0, 7), k), 50);
  renderer.render(S, camera);
  retro(frame);
  stamp76(t, s.t0);
}
function shotChip(t, frame) {
  const s = SH.chip, a = chipT.map(t), sim = Math.max(0, a);
  const st = scene76(a);
  const k = smooth(s.t0, chipT.tk, t);
  const pre = vlerp(V(6.6, 2.1, 23.2), V(2.1, 1.7, 15.6), k);
  const preLook = vlerp(V(1.6, 1.0, 7), V(0, 1.0, 3), k);
  const follow = st.p.clone().add(V(1.5, 0.45, 4.6)); follow.y = Math.max(follow.y, 1.4);
  const f = smooth(0.0, 0.5, sim);
  cam(vlerp(pre, follow, f), vlerp(preLook, st.p.clone().lerp(V(0, 1.1, 0), 0.45), f), 50);
  renderer.render(S, camera);
  ballTrail(F_CHIP, sim, 0.12, 0.45);
  retro(frame);
  stamp76(t, SH.y1976.t0);
}
function shotName(t, frame) {
  const s = SH.name, a = nameT.map(t), sim = Math.max(0, a);
  const st = scene76(a);
  const k = smooth(s.t0, nameT.tg + 1.5, t);
  const look = st.p.clone().lerp(V(0.7, 1.1, 8), 0.3);
  const e = smooth(nameT.tg, nameT.tg + 1.4, t);
  cam(V(lerp(0.6, 0.75, k), lerp(1.45, 1.6, k), lerp(-4.5, -5.0, k)), vlerp(look, V(0.35, 0.95, 6), e), lerp(62, 50, e));
  renderer.render(S, camera);
  ballTrail(F_CHIP, sim, 0.12, 0.45);
  retro(frame);
  stamp76(t, SH.y1976.t0);
  // title card
  const p = pop(t, nameT.tt + 0.25, 0.25);
  if (p > 0) {
    fx.save(); fx.globalAlpha = 0.5 * clamp(p); fx.fillStyle = '#000'; fx.fillRect(0, 380, W, 380); fx.restore();
    label(fx, 'THE', W / 2, 470, { size: 70, color: '#fff', scale: p, alpha: clamp(p) });
    label(fx, 'PANENKA', W / 2, 600, { size: 170, color: '#ffd60a', scale: p, alpha: clamp(p), strokeW: 26, glow: 'rgba(255,214,10,0.6)' });
  }
}

// ---------------------------------------------------------------- frame
const SHOT_FN = { hook: shotHook, fast: shotFast, late: shotLate, guess: shotGuess, study: shotStudy, dove: shotDove, saves: shotSaves, why: shotWhy, y1976: shotY1976, chip: shotChip, name: shotName };
window.renderFrame = (t) => {
  const frame = Math.round(t * 30);
  const shot = SHOT_LIST.find((s) => t >= s.t0 && t < s.t1) ?? SHOT_LIST[SHOT_LIST.length - 1];
  bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H);
  glc.style.filter = 'none';
  renderer.setClearColor(0x000000, 0);
  bg.fillStyle = '#000'; bg.fillRect(0, 0, W, H);
  SHOT_FN[shot.id](t, frame);
  vignette(0.38);
  // white flash into the 1976 flashback
  const fl = SH.y1976.t0;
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
  const montage = [];
  for (let i = 0; i < MONTAGE.length; i++) {
    const t0 = SH.study.t0 + i * studyT.slot;
    if (t0 >= studyT.tFound) break;
    const kick = t0 + 0.08 / 1.75, net = t0 + (MONTAGE[i].F.tHit + 0.08) / 1.75;
    montage.push({ kick, net: net < studyT.tFound ? net : null });
  }
  return {
    cuts: SHOT_LIST.map((x) => x.t0), ids: ORDER,
    hook_kick: invert(hookT.map, 0, 0, SH.hook.t1), hook_net: invert(hookT.map, F_HOOK.tHit, 0, SH.hook.t1 + 0.5),
    hook_land: invert(hookT.map, HOOK_DIVE.start + 0.55, 0, SH.hook.t1 + 0.5),
    fast_kick: invert(fastT.map, 0, SH.fast.t0, SH.fast.t1), fast_line: invert(fastT.map, F_FAST.Tg, SH.fast.t0, SH.fast.t1 + 0.5),
    late_kick: invert(lateT.map, 0, SH.late.t0, SH.late.t1), late_line: invert(lateT.map, F_FAST.Tg, SH.late.t0, SH.late.t1 + 0.5),
    late_net: invert(lateT.map, F_FAST.tHit, SH.late.t0, SH.late.t1 + 0.5),
    guess_q: wordT('guess', 'guess'), guess_dive: guessT.td, guess_kick: invert(guessT.map, 0, SH.guess.t0, SH.guess.t1),
    guess_save: invert(guessT.map, GUESS.tc, SH.guess.t0, SH.guess.t1 + 0.5),
    montage, count_done: studyT.tCount, found: studyT.tFound,
    dove_left: doveT.tl, dove_right: doveT.tr, dove_94: doveT.t94,
    saves_kick: invert(savesT.map, 0, SH.saves.t0, SH.saves.t1), saves_catch: invert(savesT.map, CATCH.tc, SH.saves.t0, SH.saves.t1 + 0.5),
    bars: savesT.tb,
    why_kick: invert(whyT.map, 0, SH.why.t0, SH.why.t1), why_net: invert(whyT.map, F_WHY.tHit, SH.why.t0, SH.why.t1 + 0.5), why_stood: whyT.ts,
    flash76: SH.y1976.t0, whistle76: SH.chip.t0 - 0.9,
    chip_kick: chipT.tk, maier_dive: invert(chipT.map, MAIER.start, SH.chip.t0, SH.chip.t1),
    chip_net: invert(nameT.map, F_CHIP.tHit, SH.name.t0, SH.name.t1), title: nameT.tt + 0.25,
    end: TL.duration,
  };
})();
window.DBG = { F_HOOK, F_FAST, F_WHY, F_CHIP, GUESS, CATCH, chipT, nameT, guessT, SH, keeper, kicker, ball, V };
window.TIMELINE = TL;
window.CHUNKS = CHUNKS;
window.SHOT_LIST = SHOT_LIST;
window.READY = true;
