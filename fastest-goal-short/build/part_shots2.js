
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
    const c = pop(t, OL.cam + 0.04, 0.16), h = project(V(0, 1.98, RP.z)); if (c > 0) label(fx, '?!', W - 175, 620, { size: 200, color: '#ffd60a', scale: c, rot: 0.14 });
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
    if (t > CU.land + 0.02) { standAt(mori, 0.02, CZ - 10.2, 0, p); mori.holder.position.y = jump; }
    setFace(mori, { open: 0.7 * (1 - w) * smooth(CU.stop, CU.stop + 0.08, t) + 0.9 * yawn, smile: lerp(0.8, 0.15, w) * (1 - yawn), blink: yawn > 0.5 ? 1 : 0, brow: lerp(0.4, 0.8, yawn), eyeX: 0.6 * w * (1 - yawn) });
    const k = smooth(CU.land, SH.cup.t1, t); cam(vlerp(V(0.2, 2.5, CZ - 19.3), V(-0.08, 2.5, CZ - 18.7), k), V(0, 2.25, CZ), 46); shake(t, CU.land, 0.03); shake(t, CU.stop, 0.008); lit(t, 0, CZ - 3, 9, 0.3);
  },
  over(t) {
    const L = project(V(WX, 5.9, CZ)), Q = project(V(-WX, 5.9, CZ)), a = pop(t, CU.land + 0.05, 0.18), b = pop(t, CU.land + 0.12, 0.18);
    label(fx, 'THIS\nGOAL', L.x, L.y - 60, { size: 92, color: '#ffd60a', scale: a }); label(fx, 'WORLD\nCUP', Q.x, Q.y - 60, { size: 92, color: '#8fd0ff', scale: b });
    for (const [x, lim, at] of [[WX, '3.69 s', CU.stop], [-WX, '10.8 s', CU.end]]) { if (t < at) continue; const c = project(V(x, 2.3, CZ - 0.4)), u = (t - at) / 0.4; if (u < 1) ring(fx, c.x, c.y, 180 + 220 * easeOut3(u), { alpha: 0.8 * (1 - u), width: 12, color: '#ffd60a' }); }
    const y = smooth(CU.stop + 0.8, CU.stop + 0.95, t) * (1 - smooth(CU.stop + 1.45, CU.stop + 1.6, t)); if (y > 0.01) { const h = project(V(0.02, 1.95, CZ - 10.2)); label(fx, 'z', h.x + 62, h.y - 4, { size: 56, scale: y }); label(fx, 'Z', h.x + 100, h.y - 60, { size: 78, scale: y }); }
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
      standAt(mori, 0, Z - 2.3, 0, p); setFace(mori, { open: lerp(0.8, 0.5, g) * (1 - s), smile: lerp(lerp(1, -0.1, g), -0.7, s), brow: 0.8, sad: lerp(0.5 * g, 1, s), wide: 0.5 * g * (1 - s), eyeX: -0.4 * g * (1 - s), eyeY: 0.3 * s });
      const u = t - WI.board, drop = u < 0 ? 46 * -u : 0.12 * Math.abs(Math.sin(u * 16)) * Math.exp(-u * 8); board.visible = true; board.position.set(0, drop + 1, Z + 6);
      dust(0, 30, u, V(0, 0, Z + 6), 2, 1.8); const k = smooth(WI.cut, SH.win.t1, t); cam(vlerp(V(0.25, 1.25, Z - 7.0), V(0.05, 1.3, Z - 6.5), k), V(0, 1.72, Z), 48); shake(t, WI.board, 0.03); lit(t, 0, Z + 1.5, 8.5, 0.06);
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
