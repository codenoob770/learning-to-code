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
