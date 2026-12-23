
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
// the cover image: his face, and the number
window.renderCover = () => {
  window.BLUR = 0; bg.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H); glc.style.visibility = 'visible';
  how.scene(HOW.fly - 0.02); standAt(mori, FACE_P.x, FACE_P.z, 0.06, { ...POSES.stand, headX: 0.04, headY: -0.06, shX: [2.7, 2.7], shZ: [-0.45, 0.45], elX: [0.35, 0.35] }); setFace(mori, { smile: 1, open: 0.55, brow: 0.6, wide: 0.1 });
  cam(V(FACE_P.x - 0.1, 1.5, FACE_P.z - 1.95), V(FACE_P.x, 1.56, FACE_P.z), 46); renderer.render(S, camera); vignette(0.28);
  label(fx, 'FASTEST\nGOAL EVER?', W / 2, 435, { size: 132 }); clock(TG, W / 2, 1290, 230, { done: true }); label(fx, 'SECONDS', W / 2, 1510, { size: 120, color: '#ffd60a' }); grain(1, 0.035);
};
window.EVENTS = {
  cuts: SHOT_LIST.map((x) => x.t0), ids: ORDER, kick: TK, over: (() => { let t = TK; while (FL.at(t).p.z > 4) t += 0.005; return t; })(), goal: TG, net: FL.tHit,
  rec_net: SH.rec.t0 + 0.66, party: REC.party, stamp: REC.stamp, bolt_go: BO.go, bolt_sky: BO.sky, bolt_stop: BO.stop, see: HOW.see, fly: HOW.fly, way: HOW.way,
  tap: ST.tap, boom: ST.boom, wide: ST.wide, mid: ST.mid, drop: OL.drop, look: OL.look, stare: OL.cam, land: CU.land, go: CU.go, stop: CU.stop, cup_end: CU.end, twist: WI.cut, board: WI.board,
  blink: LO.blink, okay: LO.okay, swing: LO.swing, end: TL.duration,
};
window.PHYS = { angleDeg: EL * 180 / Math.PI, speed: VK, kmh: VK * 3.6, apex: Math.max(...AIR.map((s) => s.p.y)), end: PG.toArray(), endV: VG.toArray(), tHit: FL.tHit, overKeeper: AIR.find((s) => s.p.z < 4).p.y, bolt369: boltAt(TG) };
window.TIMELINE = TL; window.READY = true;
