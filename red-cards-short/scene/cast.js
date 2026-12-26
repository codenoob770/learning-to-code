// The people in the 53-red-cards story. Friendly cartoon stand-ins: nobody here is meant to look like a real person, and the kits are made up.
import * as THREE from 'three';
import { makeAthlete, smin, smax, ell } from '/soccer-short/scene/athlete.js';
import { solid, std, mesh } from '/pickles-short/scene/props.js';

const REF = { base: '#191b22', trim: '#ffffff', numColor: '#ffffff', crest: '#ffd21f' };
export const BLUE = { base: '#1f6fe8', trim: '#ffffff', numColor: '#ffffff', crest: '#ffffff' }, YELLOW = { base: '#ffc414', trim: '#1a1c24', numColor: '#1a1c24', crest: '#1a1c24' };
function paint(R, f) { // a shirt or jacket: f(poly, x, px, Y) draws on the front (x = 0 is the middle, metres)
  const W = 2048, H = 1086, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), hw = W / 2, px = (m) => (m * hw) / 1.32, Y = (m) => H * (1 - (m - 0.82) / 0.7), poly = (col, pts) => { x.fillStyle = col; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(px(a), Y(b)) : x.moveTo(px(a), Y(b)))); x.closePath(); x.fill(); };
  f(poly, x, px, Y, W, H, hw); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = R.capabilities.getMaxAnisotropy(); return t;
}
const suit = (R, jacket, tie) => paint(R, (poly, x, px, Y, W, H, hw) => {
  x.fillStyle = jacket; x.fillRect(0, 0, W, H); x.save(); x.translate(hw / 2, 0); poly('#fbf8f0', [[-0.075, 1.56], [0.075, 1.56], [0.062, 1.42], [0, 1.16], [-0.062, 1.42]]); poly(tie, [[-0.016, 1.485], [0.016, 1.485], [0.011, 1.45], [0.024, 1.23], [0, 1.18], [-0.024, 1.23], [-0.011, 1.45]]);
  for (const s of [-1, 1]) { poly('rgba(0,0,0,0.38)', [[s * 0.07, 1.56], [s * 0.112, 1.5], [s * 0.118, 1.375], [s * 0.088, 1.36], [s * 0.1, 1.335], [0, 1.12], [0, 1.17], [s * 0.062, 1.42]]); poly('rgba(255,255,255,0.35)', [[s * 0.07, 1.56], [s * 0.075, 1.56], [s * 0.066, 1.42], [0, 1.155], [0, 1.16], [s * 0.062, 1.42]]); }
  poly('#fbf8f0', [[-0.17, 1.325], [-0.11, 1.325], [-0.11, 1.345], [-0.17, 1.35]]); x.fillStyle = '#0b0c12'; x.beginPath(); x.arc(0, Y(1.09), px(0.009), 0, 7); x.fill(); x.restore();
});
const track = (R, col, stripe) => paint(R, (poly, x, px, Y, W, H, hw) => { // a tracksuit top with a zip
  x.fillStyle = col; x.fillRect(0, 0, W, H); for (const o of [hw / 2, hw * 1.5]) { x.save(); x.translate(o, 0); for (const s of [-1, 1]) poly(stripe, [[s * 0.075, 1.56], [s * 0.1, 1.56], [s * 0.7, 1.05], [s * 0.7, 0.99]]); x.restore(); }
  x.save(); x.translate(hw / 2, 0); poly(stripe, [[-0.005, 1.56], [0.005, 1.56], [0.005, 0.8], [-0.005, 0.8]]); poly('rgba(0,0,0,0.25)', [[0.005, 1.56], [0.009, 1.56], [0.009, 0.8], [0.005, 0.8]]); x.fillStyle = stripe; x.font = `900 ${px(0.034)}px InterB, sans-serif`; x.textAlign = 'center'; x.fillText('COACH', px(0.082), Y(1.325)); x.restore();
});
function makeCap(color) { // a baseball cap, in head space
  const sd = (x, y, z) => { let d = ell(x, y, z, 0, 0.15, 0.012, 0.0895, 0.088, 0.1025); d = smax(d, 0.176 + 0.12 * Math.max(0, z) * -0.35 - y, 0.004); const b = smax(ell(x, 0, z, 0, 0, -0.095, 0.066, 1, 0.068), Math.abs(y - 0.178 + 5 * x * x + 0.16 * Math.max(0, -z - 0.09)) - 0.0028, 0.003); return smin(d, b, 0.006); };
  const g = new THREE.Group(), m = mesh(g, solid(sd, [-0.105, 0.14, -0.18], [0.105, 0.25, 0.125], 0.0034), std(color, 0.75, { vertexColors: true })); m.scale.setScalar(1.24); mesh(g, new THREE.SphereGeometry(0.009, 12, 10), std(color, 0.7), 0, 0.239 * 1.24, 0.015); return g;
}
export function makeSunglasses(h) { // sit on the nose of h
  const g = new THREE.Group(), e = h.eyes[1].position, blk = std(0x0a0a0d, 0.08, { metalness: 0.2 }); for (const s of [-1, 1]) { const f = new THREE.Shape(), a = 0.034, b = 0.026; f.moveTo(-a, b * 0.8); f.lineTo(a, b); f.quadraticCurveTo(a * 1.1, -b * 0.9, 0, -b); f.quadraticCurveTo(-a * 1.05, -b * 0.9, -a, b * 0.8); const m = mesh(g, new THREE.ExtrudeGeometry(f, { depth: 0.004, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.002, bevelSegments: 2 }), blk, s * e.x * 1.08, e.y, e.z - 0.049, 0, s * -0.2, 0); m.scale.x = s; mesh(g, new THREE.BoxGeometry(0.005, 0.008, 0.095), blk, s * 0.0935, e.y + 0.016, e.z + 0.004, 0, s * 0.12, 0); }
  mesh(g, new THREE.BoxGeometry(0.02, 0.006, 0.005), blk, 0, e.y + 0.014, e.z - 0.05); for (const m of g.children) m.material.side = THREE.DoubleSide; h.head.add(g); return g;
}
const trousers = (h, c) => { h.M.shorts.color.set(c); h.M.socks.color.set(c); h.mesh.legs.material = std(c, 0.8, { vertexColors: true }); return h; };
export const CAST = (R) => {
  const mk = (o) => { const h = makeAthlete(R, { teeth: true, ...o, faceQ: 6 }); h.faceQ = o.faceQ; h.faces.clear(); return h; }, cache = {}, T = (k, f) => (cache[k] ??= f());
  const ref = (o) => mk({ kit: REF, shorts: 0x191b22, socks: 0x191b22, boots: 0x101114, ...o });
  const blue = (number, o) => mk({ kit: { ...BLUE, number }, shorts: 0xf4f4f0, socks: 0x1f6fe8, boots: 0xff5a2a, ...o }), yel = (number, o) => mk({ kit: { ...YELLOW, number }, shorts: 0x1a1c24, socks: 0xffc414, boots: 0xf4f4f4, ...o });
  const coach = (k, col, st, o) => { const h = trousers(mk({ long: true, kit: { base: '#ffffff', trim: col }, boots: 0xf4f4f4, ...o }), new THREE.Color(col).multiplyScalar(0.8)); h.M.shirt.map = T(k, () => track(R, col, st)); if (o.cap) { h.cap = makeCap(o.cap); h.head.add(h.cap); } return h; };
  const boss = (col, tie, o) => { const h = trousers(mk({ long: true, kit: { base: '#ffffff', trim: '#fbf8f0' }, boots: 0x14110f, ...o }), new THREE.Color(col)); h.M.shirt.map = suit(R, col, tie); h.shades = makeSunglasses(h); return h; };
  const kid = (o) => mk({ kit: { base: '#ff7a1a', trim: '#ffffff', numColor: '#ffffff', crest: '#ffffff' }, shorts: 0x22252f, socks: 0xf4f4f0, boots: 0x2f7fe0, scale: 0.8, faceQ: 1.3, ...o });
  const D = {
    ref: () => ref({ skin: 0xe8a87e, hair: 0x2a1a10, hairStyle: 'fade', iris: 0x5b3a1c, moustache: true, moustacheSize: 1.15 }),
    line: () => ref({ skin: 0xf2b48e, hair: 0xb8672a, hairStyle: 'swept', iris: 0x3f7a9a }),
    tease: () => yel(7, { skin: 0xb87a50, hair: 0x17100c, hairStyle: 'curly', iris: 0x3a2210 }),
    yel2: () => yel(9, { skin: 0xf0ab80, hair: 0x5a3018, hairStyle: 'messy', iris: 0x4f7f5a }),
    yel3: () => yel(4, { skin: 0x8a5a38, hair: 0x120d0a, hairStyle: 'fade', iris: 0x3a2210 }),
    keeper: () => mk({ kit: { base: '#2fb457', trim: '#17181d', numColor: '#ffffff', number: 1 }, long: true, gloves: 0xffffff, shorts: 0x17181d, socks: 0x2fb457, skin: 0xf0b08a, hair: 0x3a2416, hairStyle: 'short', iris: 0x6b4526 }),
    blue1: () => blue(14, { skin: 0xd99a6c, hair: 0x17100c, hairStyle: 'swept', iris: 0x3a2210 }), blue2: () => blue(18, { skin: 0xf4bd97, hair: 0x9a5a28, hairStyle: 'messy', iris: 0x3f7a9a }), blue3: () => blue(22, { skin: 0x7d5033, hair: 0x120d0a, hairStyle: 'curly', iris: 0x3a2210 }), blue4: () => blue(16, { skin: 0xeaa67c, hair: 0x2a1a10, hairStyle: 'short', iris: 0x5b3a1c }),
    co1: () => coach('cb', '#17479e', '#ffffff', { cap: 0x17479e, skin: 0xe8a87e, hair: 0x77706a, hairStyle: 'fade', iris: 0x5b3a1c, moustache: 0x8d867e, moustacheSize: 1.3, build: 1.06 }), co2: () => coach('cb', '#17479e', '#ffffff', { skin: 0xb87a50, hair: 0x17100c, hairStyle: 'fade', iris: 0x3a2210, beard: 0.7 }), co3: () => coach('cb', '#17479e', '#ffffff', { skin: 0xf4bd97, hair: 0xd9a83c, hairStyle: 'swept', iris: 0x3f7a9a }), co4: () => coach('cb', '#17479e', '#ffffff', { cap: 0xf4f4f0, skin: 0x7d5033, hair: 0x120d0a, hairStyle: 'fade', iris: 0x3a2210 }),
    co5: () => coach('cy', '#23262f', '#ffc414', { cap: 0xffc414, skin: 0xd99a6c, hair: 0x2a1a10, hairStyle: 'fade', iris: 0x3a2210, build: 1.05 }), co6: () => coach('cy', '#23262f', '#ffc414', { skin: 0xf0ab80, hair: 0xb9b2a6, hairStyle: 'short', iris: 0x4a6f9a, moustache: 0xb9b2a6 }), co7: () => coach('cy', '#23262f', '#ffc414', { skin: 0x8a5a38, hair: 0x120d0a, hairStyle: 'curly', iris: 0x3a2210 }), co8: () => coach('cy', '#23262f', '#ffc414', { cap: 0x23262f, skin: 0xf2b48e, hair: 0x5a3018, hairStyle: 'fade', iris: 0x4f7f5a, beard: 0.5 }),
    boss1: () => boss('#2a3350', '#d3132a', { skin: 0xe8a87e, hair: 0x8d867e, hairStyle: 'swept', iris: 0x4a6f9a, build: 1.07 }), boss2: () => boss('#4a3a30', '#2f7fe0', { skin: 0xb87a50, hair: 0x17100c, hairStyle: 'fade', iris: 0x3a2210, beard: 0.8, build: 1.05 }),
    kid1: () => kid({ skin: 0xf4bd97, hair: 0xb8672a, hairStyle: 'messy', iris: 0x4f7f5a }), kid2: () => kid({ skin: 0x8a5a38, hair: 0x120d0a, hairStyle: 'curly', iris: 0x3a2210 }), kid3: () => kid({ skin: 0xe8a87e, hair: 0x2a1a10, hairStyle: 'swept', iris: 0x5b3a1c }), kid4: () => kid({ skin: 0xf2b48e, hair: 0xe0b45a, hairStyle: 'short', iris: 0x3f7a9a }), kid5: () => kid({ skin: 0xb87a50, hair: 0x17100c, hairStyle: 'fade', iris: 0x3a2210 }), kid6: () => kid({ skin: 0xd99a6c, hair: 0x4a2a16, hairStyle: 'curly', iris: 0x6b4526 }),
  };
  // people are only made when a shot needs them (making a face takes a moment)
  const made = {}, C = new Proxy({}, { get: (_, k) => (k === 'made' ? made : (made[k] ??= D[k]())) });
  return { C, COACHES: ['co1', 'co5', 'co2', 'co6', 'co3', 'co7', 'co4', 'co8'], KIDS: ['kid1', 'kid2', 'kid3', 'kid4', 'kid5', 'kid6'] };
};
