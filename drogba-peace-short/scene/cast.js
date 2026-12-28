// The people in the peace story. Friendly cartoon stand-ins, not portraits: made-up kits, made-up uniforms, made-up faces.
import * as THREE from 'three';
import { makeAthlete, smin, cone } from '/soccer-short/scene/athlete.js';
import { solid, std, mesh, canvas } from '/pickles-short/scene/props.js';
import { makeSunglasses } from '/red-cards-short/scene/cast.js';
import { makeArmyHelmet, headset } from './props.js';

export const ORANGE = { base: '#ff7a14', sleeves: '#ff7a14', trim: '#1c9a55', numColor: '#ffffff', crest: '#1c9a55' };
const { sin, cos, PI } = Math;
function paint(R, f) { // a shirt or jacket: f(poly, x, px, Y) draws on the front (x = 0 is the middle, metres)
  const [c, x] = canvas(2048, 1086), W = 2048, H = 1086, hw = W / 2, px = (m) => (m * hw) / 1.32, Y = (m) => H * (1 - (m - 0.82) / 0.7), poly = (col, pts) => { x.fillStyle = col; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(px(a), Y(b)) : x.moveTo(px(a), Y(b)))); x.closePath(); x.fill(); };
  f(poly, x, px, Y, W, H, hw); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = R.capabilities.getMaxAnisotropy(); return t;
}
const suit = (R, jacket, tie, pin) => paint(R, (poly, x, px, Y, W, H, hw) => {
  x.fillStyle = jacket; x.fillRect(0, 0, W, H); x.save(); x.translate(hw / 2, 0); poly('#fbf8f0', [[-0.075, 1.56], [0.075, 1.56], [0.062, 1.42], [0, 1.16], [-0.062, 1.42]]); poly(tie, [[-0.016, 1.485], [0.016, 1.485], [0.011, 1.45], [0.024, 1.23], [0, 1.18], [-0.024, 1.23], [-0.011, 1.45]]);
  for (const s of [-1, 1]) { poly('rgba(0,0,0,0.38)', [[s * 0.07, 1.56], [s * 0.112, 1.5], [s * 0.118, 1.375], [s * 0.088, 1.36], [s * 0.1, 1.335], [0, 1.12], [0, 1.17], [s * 0.062, 1.42]]); poly('rgba(255,255,255,0.35)', [[s * 0.07, 1.56], [s * 0.075, 1.56], [s * 0.066, 1.42], [0, 1.155], [0, 1.16], [s * 0.062, 1.42]]); }
  ['#ff7a14', '#ffffff', '#1c9a55'].forEach((c, i) => { x.fillStyle = c; x.fillRect(px(-0.125 + i * 0.011), Y(1.395), px(0.011), px(0.022)); }); void pin; x.fillStyle = '#0b0c12'; x.beginPath(); x.arc(0, Y(1.09), px(0.009), 0, 7); x.fill(); x.restore();
});
const camoTex = (R, cols, seed) => paint(R, (poly, x, px, Y, W, H, hw) => { // soft camouflage blobs, chest pockets and buttons
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); x.fillStyle = cols[0]; x.fillRect(0, 0, W, H); for (let i = 0; i < 260; i++) { x.fillStyle = cols[1 + (i % (cols.length - 1))]; x.beginPath(); const a = r() * W, b = r() * H, n = 7, q = 24 + r() * 44, o = r() * 6; for (let k = 0; k <= n; k++) { const u = k / n * 2 * PI + o, v = q * (0.6 + 0.6 * abs2(sin(k * 2.3 + i))); k ? x.lineTo(a + cos(u) * v * 1.5, b + sin(u) * v * 0.8) : x.moveTo(a + cos(u) * v * 1.5, b + sin(u) * v * 0.8); } x.fill(); }
  x.save(); x.translate(hw / 2, 0); poly('rgba(0,0,0,0.3)', [[-0.004, 1.5], [0.004, 1.5], [0.004, 0.82], [-0.004, 0.82]]); x.strokeStyle = 'rgba(0,0,0,0.42)'; x.lineWidth = 5; for (const q of [-0.092, 0.092]) { x.strokeRect(px(q - 0.045), Y(1.375), px(0.09), px(0.1)); x.beginPath(); x.moveTo(px(q - 0.045), Y(1.345)); x.lineTo(px(q), Y(1.33)); x.lineTo(px(q + 0.045), Y(1.345)); x.stroke(); } x.restore();
});
const abs2 = Math.abs;
function makeBraids(color) { // long dark locks swept back to the neck, in head space, plus a white headband
  const g = new THREE.Group(), L = []; for (let i = 0; i < 13; i++) { const a = -1.32 + i * 0.22, x0 = 0.083 * sin(a), z0 = 0.014 + 0.094 * cos(a), k = Math.abs(a) / 1.32; for (const [y0, y1, out] of [[0.165, 0.045 + 0.012 * sin(i * 2.1), 1.12], [0.12, 0.005 + 0.014 * cos(i * 1.7), 1.18]]) { const ex = x0 * out * (1 + 0.05 * sin(i)), ez = z0 * out - 0.012 * k, my = (y0 + y1) / 2; L.push([x0, y0, z0, 0.0145, (x0 + ex) / 2 * 1.06, my, (z0 + ez) / 2 + 0.006, 0.0135], [(x0 + ex) / 2 * 1.06, my, (z0 + ez) / 2 + 0.006, 0.0135, ex, y1, ez, 0.0085]); } }
  for (let i = -3; i <= 3; i++) { const x = i * 0.0205; L.push([x * 0.86, 0.209 - 3.2 * x * x, -0.05, 0.0125, x * 1.1, 0.231 - x * x * 7, 0.0, 0.0145], [x * 1.1, 0.231 - x * x * 7, 0.0, 0.0145, x * (1.05 - 60 * x * x), 0.196 - 7 * x * x, 0.075 - 9 * x * x, 0.0135]); }
  const sd = (x, y, z) => { let d = 1; for (const l of L) { const m = cone(x, y, z, ...l); if (m < 0.03) d = d === 1 ? m : smin(d, m, 0.006); } return d === 1 ? 0.03 : d + 0.0011 * sin(y * 330 + z * 260); };
  const m = mesh(g, solid(sd, [-0.125, -0.02, -0.085], [0.125, 0.262, 0.14], 0.0036, null, 0.014, 0.4), std(color, 0.6, { vertexColors: true })); m.scale.setScalar(1.24);
  const band = mesh(g, new THREE.TorusGeometry(1, 0.075, 10, 64), std(0xf7f7f2, 0.8), 0, 0.187 * 1.24, 0.004 * 1.24, PI / 2 + 0.12); band.scale.set(0.0815 * 1.24, 0.0975 * 1.24, 0.1); g.userData.band = band; return g;
}
export const CAST = (R) => {
  const mk = (o) => { const h = makeAthlete(R, { teeth: true, ...o, faceQ: 6 }); h.faceQ = o.faceQ; h.faces.clear(); return h; }, cache = {}, T = (k, f) => (cache[k] ??= f());
  const elf = (number, o) => mk({ kit: { ...ORANGE, number }, shorts: 0xf6f6f2, socks: 0x1c9a55, boots: 0xf4f4f4, ...o });
  const HC = { g: 0x4f6b3a, t: 0xb0894f }, soldier = (k, o) => { const cols = k === 'g' ? ['#54703c', '#3a5230', '#7f9450', '#2b3a24'] : ['#b8935a', '#8a673a', '#d3b27c', '#6b4d2b'], h = mk({ long: true, kit: { base: '#ffffff', trim: cols[1] }, slacks: new THREE.Color(cols[0]).multiplyScalar(0.92), boots: 0x2a1c12, ...o }); h.M.shirt.map = T(k, () => camoTex(R, cols, k === 'g' ? 77 : 1234)); h.helmet = makeArmyHelmet(HC[k]); h.head.add(h.helmet); return h; };
  const boss = (col, tie, o) => { const h = mk({ long: true, kit: { base: '#ffffff', trim: '#fbf8f0' }, slacks: col, boots: 0x14110f, ...o }); h.M.shirt.map = suit(R, col, tie); return h; };
  const D = {
    dro: () => { const h = elf(11, { grip: true, skin: 0x86532f, hair: 0x120c09, hairStyle: 'fade', iris: 0x3a2210, beard: 0.42, boots: 0xffd21f }); h.braids = makeBraids(0x1a120d); h.head.add(h.braids); return h; },
    t1: () => elf(5, { skin: 0x754729, hair: 0x120d0a, hairStyle: 'fade', iris: 0x3a2210 }), t2: () => elf(19, { skin: 0x8a5836, hair: 0x120d0a, hairStyle: 'curly', iris: 0x3a2210 }), t3: () => elf(4, { skin: 0x6b4128, hair: 0x0e0a08, hairStyle: 'bald', iris: 0x3a2210, beard: 0.7 }), t4: () => elf(8, { skin: 0x9a6640, hair: 0x17100c, hairStyle: 'curly', iris: 0x4a2c14, beard: 0.4 }), t5: () => elf(21, { skin: 0x7c4c2e, hair: 0x120d0a, hairStyle: 'short', iris: 0x3a2210 }), t6: () => elf(3, { skin: 0x835233, hair: 0xd9a83c, hairStyle: 'fade', iris: 0x3a2210 }),
    keep: () => mk({ kit: { base: '#7a4ad8', trim: '#17181d', numColor: '#ffffff', number: 1 }, long: true, gloves: 0xffffff, shorts: 0x17181d, socks: 0x7a4ad8, skin: 0x9a6640, hair: 0x120d0a, hairStyle: 'short', iris: 0x3a2210 }),
    rep: () => { const h = mk({ kit: { base: '#1f6fe8', trim: '#ffffff', numColor: '#ffffff', crest: '#1f6fe8', chest: 'TV' }, slacks: 0x2a3350, boots: 0x222222, skin: 0x8a5836, hair: 0x120d0a, hairStyle: 'short', iris: 0x3a2210, moustache: true }); h.hs = headset(0x1c1e25); h.head.add(h.hs); return h; },
    g1: () => soldier('g', { skin: 0x86532f, hair: 0x120d0a, hairStyle: 'fade', iris: 0x3a2210 }), g2: () => soldier('g', { skin: 0x6b4128, hair: 0x120d0a, hairStyle: 'fade', iris: 0x3a2210, moustache: true }), g3: () => soldier('g', { skin: 0x8f5c3a, hair: 0x120d0a, hairStyle: 'fade', iris: 0x3a2210 }),
    r1: () => soldier('t', { skin: 0x754729, hair: 0x120d0a, hairStyle: 'fade', iris: 0x3a2210, beard: 0.55 }), r2: () => soldier('t', { skin: 0x8a5836, hair: 0x120d0a, hairStyle: 'fade', iris: 0x3a2210 }), r3: () => soldier('t', { skin: 0x80502f, hair: 0x120d0a, hairStyle: 'fade', iris: 0x3a2210, moustache: true }),
    pres: () => boss('#2c3a66', '#d3132a', { skin: 0x80502f, hair: 0x9a948a, hairStyle: 'fade', iris: 0x3a2210, moustache: 0x8d867e, build: 1.07 }), reb: () => boss('#5a4030', '#1c9a55', { skin: 0x754729, hair: 0x120d0a, hairStyle: 'fade', iris: 0x3a2210, beard: 0.6 }),
  };
  const made = {}, C = new Proxy({}, { get: (_, k) => (k === 'made' ? made : (made[k] ??= D[k]())) }); void makeSunglasses;
  return { C };
};
