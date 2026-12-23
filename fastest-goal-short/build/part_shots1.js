
// ================================================================= 1. HOOK: the whole goal in real time (t = match time)
const HOOK_CAM = [V(2.0, 1.5, 58.1), V(0.42, 1.28, 50.2), 50]; // frame 0; the last shot flies back to exactly this
const hook = {
  blur: (t) => (t < TK - 0.12 ? 2 : 5),
  scene(t) {
    reset(); kickoffPair(t); setFace(mori, { brow: -0.6, smile: 0.2 }); const p = placeBall(t); keeperRun(t, t); squad(t, t > 0.5 ? p : null); patch.spot.visible = t < 1.4;
    // the camera chases the ball: it trails a smoothed copy of it, so the start is soft and the middle is a rush
    let z = 0, y = 0, x = 0; for (let i = 0; i < 12; i++) { const q = FL.at(Math.min(TG, t - i * 0.032)).p; z += q.z / 12; y += q.y / 12; x += q.x / 12; }
    const [P0, L0, F0] = HOOK_CAM, go = smooth(0.35, 1.15, t), end = smooth(2.75, 3.62, t);
    const chase = V(x + 1.1, 1.5 + y * 0.62, z + 9.2), land = V(1.7, 2.3, 11.5), P = vlerp(vlerp(P0, chase, go), land, end); P.z = Math.max(P.z, 11.5);
    const el = (q) => Math.atan2(q.y - P.y, P.z - q.z), ek = el(V(0, 0.9, keeper.holder.position.z)), e = lerp(lerp(el(L0), Math.min(el(p) - 0.22, ek + 0.42), smooth(TK + 0.04, TK + 0.4, t)), el(V(0, 1.25, 0)), smooth(3.4, 3.8, t)), D = P.z + 1; // keep the ball just under the clock and the goalie in view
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
      const z = MID - m, k = smooth(0.1, 1.3, s); cam(V(lerp(0.35, 0.3, k), lerp(0.5, 0.95, k), z - lerp(3.0, 3.5, k)), V(lerp(-0.24, -0.4, k), lerp(0.62, 1.22, k), z), lerp(52, 46, k)); lit(t, -0.3, z, 4.5, 0.25);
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
      // he leans in, spots it, and gets a cheeky idea
      standAt(mori, FACE_P.x, FACE_P.z, 0.06, mixPose({ ...POSES.stand, headX: -0.05 }, { ...POSES.stand, torsoX: -0.17, headX: 0.12, headY: -0.04, shX: [0.05, 0.05], shZ: [-0.14, 0.14], elX: [0.25, 0.25] }, s));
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
