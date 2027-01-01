// The people in the fog story. Friendly cartoon stand-ins, not portraits: the kits, the faces and the clothes are made up in the style of 1937
// (long-sleeved shirts, no numbers on them yet, and a woolly roll-neck sweater for the goalkeeper).
import * as THREE from 'three';
import { makeAthlete } from '/soccer-short/scene/athlete.js';
import { makeHelmet } from '/pickles-short/scene/props.js';
import { canvas, makeTowel, makeRollNeck } from './props.js';

export const GREEN = 0x23914c;
const POLICE = { cloth: '#1c2545', trousers: 0x1a2240, legs: 'puttees', legColor: 0x1a2240, collar: 0x1a2240, pockets: 'patch', brass: 0xe6ebf2, seam: 'rgba(0,0,0,0.5)' };
const RED = { base: '#cf1a2b', trim: '#f6f2e8', numColor: '#cf1a2b', crest: '#cf1a2b' }, BLUE = { base: '#1f56c4', trim: '#f6f2e8', numColor: '#1f56c4', crest: '#1f56c4' };
function paint(R, f) { // a jacket: f(poly, x, px, Y) draws on the front (x = 0 is the middle, metres)
  const [c, x] = canvas(2048, 1086), W = 2048, H = 1086, hw = W / 2, px = (m) => (m * hw) / 1.32, Y = (m) => H * (1 - (m - 0.82) / 0.7), poly = (col, pts) => { x.fillStyle = col; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(px(a), Y(b)) : x.moveTo(px(a), Y(b)))); x.closePath(); x.fill(); };
  f(poly, x, px, Y, W, H, hw); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = R.capabilities.getMaxAnisotropy(); return t;
}
const suit = (R, jacket, tie) => paint(R, (poly, x, px, Y, W, H, hw) => {
  x.fillStyle = jacket; x.fillRect(0, 0, W, H); x.save(); x.translate(hw / 2, 0); poly('#fbf8f0', [[-0.075, 1.56], [0.075, 1.56], [0.062, 1.42], [0, 1.16], [-0.062, 1.42]]); if (tie) poly(tie, [[-0.016, 1.485], [0.016, 1.485], [0.011, 1.45], [0.024, 1.23], [0, 1.18], [-0.024, 1.23], [-0.011, 1.45]]);
  for (const s of [-1, 1]) { poly('rgba(0,0,0,0.38)', [[s * 0.07, 1.56], [s * 0.112, 1.5], [s * 0.118, 1.375], [s * 0.088, 1.36], [s * 0.1, 1.335], [0, 1.12], [0, 1.17], [s * 0.062, 1.42]]); poly('rgba(255,255,255,0.3)', [[s * 0.07, 1.56], [s * 0.075, 1.56], [s * 0.066, 1.42], [0, 1.155], [0, 1.16], [s * 0.062, 1.42]]); }
  x.fillStyle = '#0b0c12'; for (const y of [1.09, 1.02]) { x.beginPath(); x.arc(0, Y(y), px(0.009), 0, 7); x.fill(); } x.restore();
});
export function bronze(h, color = 0x9a6a38) { // a statue of somebody: every part in the same metal, the face keeps its lines
  const mk = (o = {}) => new THREE.MeshStandardMaterial({ color, metalness: 0.62, roughness: 0.42, ...o }), body = mk(), done = new Set();
  h.holder.traverse((m) => { if (!m.isMesh || h.eyes.some((e) => e.children.includes(m))) return; if (m === h.face) { const g = m.geometry.clone(), c = g.attributes.color, a = new Float32Array(c.count * 3); for (let i = 0; i < c.count; i++) { const l = Math.min(1, 0.32 + 0.95 * (0.3 * c.getX(i) + 0.6 * c.getY(i) + 0.1 * c.getZ(i))); a.set([l, l, l], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); m.geometry = g; m.material = mk({ vertexColors: true }); } else m.material = body; done.add(m); });
  for (const e of h.eyes) for (const m of e.children) { m.material = m.material.clone(); m.material.color.set(0xc08a4c); m.material.metalness = 0.4; m.material.roughness = 0.35; } return h;
}
export const CAST = (R) => {
  const mk = (o) => { const h = makeAthlete(R, { teeth: true, ...o, faceQ: 6 }); h.faceQ = o.faceQ; h.faces.clear(); return h; };
  const F = { // the same faces on the field and in the dressing room
    a: { skin: 0xf4b890, hair: 0x3a2416, hairStyle: 'swept', iris: 0x5b3a1c }, b: { skin: 0xeaa27a, hair: 0x17100c, hairStyle: 'short', iris: 0x4a6f9a, moustache: true }, c: { skin: 0xf6bd97, hair: 0xd9a83c, hairStyle: 'messy', iris: 0x3f7a9a }, d: { skin: 0xe8a882, hair: 0x6b3f1e, hairStyle: 'curly', iris: 0x4f7f5a },
    e: { skin: 0xf0ab80, hair: 0x2a1a10, hairStyle: 'swept', iris: 0x5b3a1c }, f: { skin: 0xf2b48c, hair: 0x8a5128, hairStyle: 'short', iris: 0x3f7a9a },
  };
  const red = (k) => mk({ long: true, kit: RED, shorts: 0xf6f4ee, socks: 0xa81524, boots: 0x3a2417, ...F[k] }), blue = (k) => mk({ long: true, kit: BLUE, shorts: 0xf6f4ee, socks: 0x1b2340, boots: 0x3a2417, ...F[k] });
  const civ = (k, col, tie, o = {}) => { const h = mk({ long: true, kit: { base: '#ffffff', trim: '#fbf8f0' }, slacks: o.legs ?? col, boots: 0x20150f, ...F[k] }); h.M.shirt.map = suit(R, col, tie); if (o.towel) { h.towel = makeTowel(...o.towel); h.torso.add(h.towel); } return h; };
  const keeper = (iris = 0x3f8f6a) => { const h = mk({ long: true, kit: { base: '#23914c', trim: '#23914c', numColor: '#23914c', crest: '#23914c' }, shorts: 0xf6f4ee, socks: 0xa81524, boots: 0x3a2417, skin: 0xf8c19c, hair: 0xe2561c, hairStyle: 'swept', iris }); h.neck = makeRollNeck(GREEN); h.torso.add(h.neck); return h; };
  const D = {
    sam: () => keeper(), statue: () => keeper(0x5a3a1c),
    cop: () => { const h = mk({ uniform: POLICE, boots: 0x111317, grip: true, hairStyle: 'fade', skin: 0xf2b08a, hair: 0x7a4a26, iris: 0x3f7a9a, moustache: true, moustacheSize: 1.35, build: 1.05 }); h.helmet = makeHelmet(); h.head.add(h.helmet); return h; },
    ref: () => { const h = mk({ long: true, kit: { base: '#ffffff', trim: '#fbf8f0' }, shorts: 0x1b1c22, socks: 0x1b1c22, boots: 0x15120f, skin: 0xf0ab80, hair: 0x9a958e, hairStyle: 'fade', iris: 0x4a6f9a, moustache: 0x9a958e }); h.M.shirt.map = suit(R, '#1d1f27', null); return h; },
    r1: () => red('a'), r2: () => red('b'), r3: () => red('c'), r4: () => red('d'), b1: () => blue('e'), b2: () => blue('f'),
    s1: () => civ('a', '#5a4636', '#a81524', { towel: [0xf4f1ea, 0xc8202e] }), s2: () => civ('b', '#3c4658', '#a81524'), s3: () => civ('c', '#6b6f5a', '#a81524', { towel: [0xbfe0f2, 0xffffff] }), s4: () => civ('d', '#4a4a52', '#a81524'),
    tub: () => mk({ kit: { base: '#f2b48c', trim: '#f2b48c', numColor: '#f2b48c', crest: '#f2b48c' }, shorts: 0xf6f4ee, socks: 0xf2b48c, boots: 0x3a2417, skin: 0xf2b48c, hair: 0x4a2a16, hairStyle: 'messy', iris: 0x5b3a1c }),
  };
  const made = {}, C = new Proxy({}, { get: (_, k) => (k === 'made' ? made : (made[k] ??= D[k]())) }); return { C };
};
