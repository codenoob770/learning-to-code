// The people in the Pickles story. Friendly cartoon stand-ins: nobody here is meant to look like a real person.
import * as THREE from 'three';
import { makeAthlete, setFace } from '/soccer-short/scene/athlete.js';
import { makeHelmet, makeBeanie, std } from './props.js';

const POLICE = { cloth: '#1c2545', trousers: 0x1a2240, legs: 'puttees', legColor: 0x1a2240, collar: 0x1a2240, pockets: 'patch', brass: 0xe6ebf2, seam: 'rgba(0,0,0,0.5)' };
const RED = { base: '#d3132a', trim: '#d3132a', numColor: '#ffffff', crest: '#ffffff' };
// a dinner jacket with a bow tie, painted on a long-sleeved shirt; wear(h, 'suit' | 'kit') swaps clothes
function suitTexture(R, jacket = '#1d2030', bow = '#111218') {
  const W = 2048, H = 1086, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), hw = W / 2, px = (m) => (m * hw) / 1.32, Y = (m) => H * (1 - (m - 0.82) / 0.7), poly = (col, pts) => { x.fillStyle = col; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(px(a), Y(b)) : x.moveTo(px(a), Y(b)))); x.closePath(); x.fill(); };
  x.fillStyle = jacket; x.fillRect(0, 0, W, H); x.save(); x.translate(hw / 2, 0); poly('#fbf8f0', [[-0.075, 1.56], [0.075, 1.56], [0.062, 1.42], [0, 1.16], [-0.062, 1.42]]); for (const s of [-1, 1]) { poly('#0b0c12', [[s * 0.07, 1.56], [s * 0.108, 1.5], [s * 0.112, 1.375], [s * 0.085, 1.36], [s * 0.098, 1.335], [0, 1.12], [0, 1.17], [s * 0.062, 1.42]]); poly('rgba(255,255,255,0.5)', [[s * 0.07, 1.56], [s * 0.075, 1.56], [s * 0.066, 1.42], [0, 1.155], [0, 1.16], [s * 0.062, 1.42]]); }
  poly('#d3132a', [[0.13, 1.37], [0.165, 1.385], [0.175, 1.35], [0.14, 1.335]]); poly('#fbf8f0', [[-0.17, 1.325], [-0.11, 1.325], [-0.11, 1.345], [-0.17, 1.35]]); for (const y of [1.36, 1.29, 1.22]) { x.fillStyle = '#23242c'; x.beginPath(); x.arc(0, Y(y), px(0.0055), 0, 7); x.fill(); } x.fillStyle = '#0b0c12'; x.beginPath(); x.arc(0, Y(1.09), px(0.009), 0, 7); x.fill();
  poly(bow, [[-0.048, 1.485], [-0.01, 1.462], [0.01, 1.462], [0.048, 1.485], [0.048, 1.425], [0.01, 1.448], [-0.01, 1.448], [-0.048, 1.425]]); x.restore(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = R.capabilities.getMaxAnisotropy(); return t;
}
let SUITS = null;
export function wear(h, what) { if (!h.kitMap) return; const s = what === 'suit'; h.M.shirt.map = s ? h.suitMap : h.kitMap; h.M.trim.color.set(s ? 0xfbf8f0 : 0xd3132a); h.M.shorts.color.set(s ? 0x1d2030 : 0xf6f4ee); h.M.socks.color.set(s ? 0x1d2030 : 0xd3132a); h.legM ??= [h.mesh.legs.material, std(0x1d2030, 0.8)]; h.mesh.legs.material = h.legM[s ? 1 : 0]; }
// a burglar's mask, painted round the eyes of whatever face he is pulling
export function mask(h) { const g = h.face.geometry; if (g.userData.masked) return; g.userData.masked = true; const p = g.attributes.position, c = g.attributes.color, e = h.eyes[1].position; for (let i = 0; i < p.count; i++) { const x = Math.abs(p.getX(i)), y = p.getY(i) - e.y, z = p.getZ(i); if (z > 0.045) continue; const d = Math.max(Math.abs(y) - (0.034 - 0.12 * Math.max(0, x - 0.075)), 0), k = Math.max(0, 1 - Math.max(0, d) / 0.0035); if (k > 0) c.setXYZ(i, c.getX(i) * (1 - k) + 0.012 * k, c.getY(i) * (1 - k) + 0.012 * k, c.getZ(i) * (1 - k) + 0.016 * k); } c.needsUpdate = true; }
function stripes(h) { const c = h.M.shirt.map.image, x = c.getContext('2d'); x.fillStyle = '#f2efe6'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#1a1b21'; for (let i = 0; i < 12; i++) x.fillRect(0, i * 96, c.width, 50); h.M.shirt.map.needsUpdate = true; }
export const CAST = (R) => {
  const mk = (o) => makeAthlete(R, { teeth: true, ...o }), cop = (o) => { const h = mk({ uniform: POLICE, boots: 0x111317, hairStyle: 'fade', ...o }); h.helmet = makeHelmet(); h.head.add(h.helmet); return h; };
  const red = (o) => { const h = mk({ long: true, kit: { ...RED, number: o.number }, shorts: 0xf6f4ee, socks: 0xd3132a, boots: 0x18181c, ...o }); SUITS ??= suitTexture(R); h.kitMap = h.M.shirt.map; h.suitMap = SUITS; return h; };
  return {
    owner: mk({ uniform: { cloth: '#b98d5a', trousers: 0x4a5568, legs: 'puttees', legColor: 0x4a5568, collar: 0xa67c4c, pockets: 'none', brass: 0x4a2c18, scarf: 0x2f7a5a }, boots: 0x3a2417, skin: 0xf2b48e, hair: 0x4a2a16, iris: 0x4f7f5a, hairStyle: 'swept' }),
    guard: cop({ skin: 0xf4b890, hair: 0x8a5a30, iris: 0x3f7a9a, moustache: true, moustacheSize: 1.15 }),
    cop1: cop({ skin: 0xf0a87c, hair: 0x9a958e, iris: 0x4a6f9a, moustache: 0xb9b2a6, moustacheSize: 1.4, build: 1.06 }),
    cop2: cop({ skin: 0x9a623a, hair: 0x120d0a, iris: 0x3a2210 }),
    thief: (() => { const h = mk({ long: true, kit: { base: '#f2efe6', trim: '#1a1b21' }, shorts: 0x16171c, socks: 0x16171c, boots: 0x101114, gloves: 0x1a1b21, skin: 0xf0b08a, hair: 0x3a2416, hairStyle: 'fade', iris: 0x5b3a1c }); stripes(h); h.beanie = makeBeanie(); h.head.add(h.beanie); return h; })(),
    cap: red({ number: 6, skin: 0xf4b890, hair: 0xe0b45a, hairStyle: 'swept', iris: 0x3f7a9a }),
    red1: red({ number: 9, skin: 0xf0ab80, hair: 0x5a3018, hairStyle: 'short', iris: 0x5b3a1c }),
    red2: red({ number: 10, skin: 0xeaa27a, hair: 0x2a1a10, hairStyle: 'swept', iris: 0x4f7f5a }),
    red3: red({ number: 4, skin: 0xf6bd97, hair: 0x8a5128, hairStyle: 'messy', iris: 0x6b4526 }),
  };
};
