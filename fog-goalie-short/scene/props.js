// Props for the fog short: a robin, a lantern, towels, a whistle, foam and a soft cloud picture for the fog.
import * as THREE from 'three';
import { smin, smax, ell, cone, box } from '/soccer-short/scene/athlete.js';
import { rng } from '/soccer-short/scene/world.js';
import { std, mesh, B, CY, PL, canvas, tex, solid } from '/pickles-short/scene/props.js';
import { glowTex } from '/pickles-short/scene/sets.js';
export { std, mesh, B, CY, PL, canvas, tex, solid, glowTex };
export { makeLantern } from '/christmas-truce-short/scene/props.js';
export { makeWhistle } from '/fastest-goal-short/scene/props.js';

const { sin, cos, PI, abs, max, min } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// a lump of fog: hundreds of soft blobs, lighter on top, that fade out well before the edge of the picture
// crisp > 0 gives it a clear, bumpy outline (the big cloud that rolls in)
export function cloudTexture(seed = 1, shade = 0.16, crisp = 0) {
  const S = 384, [c, x] = canvas(S, S), r = rng(seed), blob = (px, py, s, a, v) => { const g = x.createRadialGradient(px, py, 0, px, py, s); g.addColorStop(0, `rgba(${v},${v},${v},${a})`); g.addColorStop(0.55, `rgba(${v},${v},${v},${a * 0.45})`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); x.fillStyle = g; x.fillRect(px - s, py - s, s * 2, s * 2); };
  for (let i = 0; i < 260; i++) { const a = r() * 6.283, q = 0.33 * Math.sqrt(r()) * S, px = S / 2 + cos(a) * q, py = S / 2 + sin(a) * q * 0.86, up = (S / 2 - py) / (0.33 * S); blob(px, py, 20 + 44 * r() * (1 - q / (0.42 * S)), crisp ? 0.5 : 0.17, Math.round(255 * (1 - shade * (0.5 - 0.5 * up) - 0.05 * r()))); }
  const d = x.getImageData(0, 0, S, S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const q = Math.hypot(i - S / 2, j - S / 2) / (S / 2), k = q > 0.97 ? 0 : q < 0.5 ? 1 : 1 - ((q - 0.5) / 0.47) ** 1.6; const o = (j * S + i) * 4 + 3; if (crisp) { const a = max(0, min(1, (d.data[o] / 255 - 0.3) / 0.4)); d.data[o] = 255 * a * a * (3 - 2 * a) * min(1, k * 1.6); } else d.data[o] *= k; } x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeRobin() { // a round little robin, about 12 cm tall, looks at -z; userData.flap(angle, 0 folded .. 1 spread)
  const g = new THREE.Group(), sdB = (x, y, z) => { let d = ell(x, y, z, 0, 0.066, 0, 0.042, 0.043, 0.047); d = smin(d, ell(x, y, z, 0, 0.112, -0.016, 0.033, 0.031, 0.033), 0.018); return smin(d, cone(x * 0.7, y * 1.6 - 0.045, z, 0, 0.07, 0.035, 0.014, 0, 0.088, 0.105, 0.006), 0.014); };
  const back = new THREE.Color(0x7a5a3c), red = new THREE.Color(0xf0561d), belly = new THREE.Color(0xf7efe2), G = solid(sdB, [-0.055, 0.015, -0.06], [0.055, 0.15, 0.12], 0.0022), p = G.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), old = G.attributes.color;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = max(0, min(1, (-z - 0.012 + 0.006 * sin(x * 300)) / 0.008)), b = max(0, min(1, (0.066 - y) / 0.01)), crown = max(0, min(1, (y - 0.128) / 0.006)); c.copy(back).lerp(red, f * (1 - crown)).lerp(belly, b * f); const k = old ? old.getX(i) : 1; col.set([c.r * k, c.g * k, c.b * k], i * 3); }
  G.setAttribute('color', new THREE.BufferAttribute(col, 3)); mesh(g, G, std(0xffffff, 0.75, { vertexColors: true }));
  const blk = std(0x0b0b0e, 0.12), bk = std(0x3a2f28, 0.5); mesh(g, new THREE.ConeGeometry(0.0065, 0.02, 14), bk, 0, 0.111, -0.054, -PI / 2);
  for (const s of [-1, 1]) { mesh(g, new THREE.SphereGeometry(0.0068, 16, 12), blk, s * 0.021, 0.12, -0.037); mesh(g, new THREE.SphereGeometry(0.0021, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), s * 0.0228, 0.1228, -0.0428); mesh(g, CY(0.0022, 0.0022, 0.032, 8), bk, s * 0.014, 0.014, -0.004); }
  const wing = solid((x, y, z) => smax(ell(x, y, z, 0.045, 0, 0.012, 0.056, 0.007, 0.034), abs(y) - 0.0055, 0.002), [-0.02, -0.012, -0.03], [0.11, 0.012, 0.055], 0.0026), wm = std(0x6b4c32, 0.8, { side: THREE.DoubleSide }), W = [-1, 1].map((s) => { const q = new THREE.Group(); q.position.set(s * 0.032, 0.083, 0); g.add(q); const m = mesh(q, wing, wm); m.scale.x = s; return q; });
  g.userData.flap = (a, spread = 1) => W.forEach((q, i) => { const s = i ? 1 : -1; if (spread < 0.5) { q.rotation.set(0, -s * 1.25, -s * 0.5); q.scale.setScalar(0.72); q.position.set(s * 0.036, 0.078, -0.012); } else { q.rotation.set(0, 0, s * a); q.scale.setScalar(1.15); q.position.set(s * 0.03, 0.083, 0); } }); g.userData.flap(0, 0); return g;
}

export function makeTowel(color = 0xf4f1ea, stripe = 0xc8202e) { // round the neck, both ends hanging down the chest; in the space of the chest (torso)
  const g = new THREE.Group(), [c, x] = canvas(64, 512), hx = (v) => `#${new THREE.Color(v).getHexString()}`; x.fillStyle = hx(color); x.fillRect(0, 0, 64, 512); x.fillStyle = hx(stripe); for (const y of [40, 62, 440, 462]) x.fillRect(0, y, 64, 12); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const path = new THREE.CatmullRomCurve3([V(-0.115, 0.2, -0.155), V(-0.115, 0.34, -0.15), V(-0.108, 0.46, -0.105), V(-0.092, 0.53, -0.01), V(0, 0.548, 0.092), V(0.092, 0.53, -0.01), V(0.108, 0.46, -0.105), V(0.115, 0.34, -0.15), V(0.115, 0.15, -0.155)]), n = 90, P = [], U = [], I = [], w = 0.05;
  for (let i = 0; i <= n; i++) { const q = path.getPoint(i / n), d = path.getTangent(i / n), side = Math.abs(q.x) / 0.115, out = V(q.x * 0.6, 0.15, q.z).normalize(), a = d.clone().cross(out).normalize(); void side; for (let k = 0; k <= 6; k++) { const u = k / 6 - 0.5, b = q.clone().addScaledVector(a, u * 2 * w).addScaledVector(out, 0.012 * cos(u * PI) + 0.003 * sin(i * 0.7 + k)); P.push(b.x, b.y, b.z); U.push(k / 6, i / n); if (i < n && k < 6) { const o = i * 7 + k; I.push(o, o + 1, o + 7, o + 1, o + 8, o + 7); } } }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); G.setIndex(I); G.computeVertexNormals(); mesh(g, G, std(0xffffff, 0.95, { map: t, side: THREE.DoubleSide })); return g;
}
export function makeRollNeck(color) { // the thick collar of a goalkeeper's sweater, in the space of the chest (torso)
  const g = new THREE.Group(), [c, x] = canvas(512, 32); for (let i = 0; i < 64; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#a8a8a8'; x.fillRect(i * 8, 0, 8, 32); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(2, 1);
  const pts = [[0.07, -0.012], [0.077, 0.0], [0.081, 0.014], [0.081, 0.036], [0.074, 0.05], [0.062, 0.054], [0.054, 0.046]].map(([a, b]) => V(a, b, 0)), m = mesh(g, new THREE.LatheGeometry(new THREE.CatmullRomCurve3(pts).getPoints(26).map((q) => new THREE.Vector2(q.x, q.y)), 56), std(color, 0.9, { map: t, side: THREE.DoubleSide }), 0, 0.522, 0.004, -0.1); m.scale.set(0.95, 1, 1); const s = mesh(g, new THREE.LatheGeometry(new THREE.CatmullRomCurve3([[0.076, 0.012], [0.083, -0.008], [0.096, -0.028], [0.105, -0.05], [0.106, -0.075]].map(([a, b]) => V(a, b, 0))).getPoints(20).map((q) => new THREE.Vector2(q.x, q.y)), 48), std(color, 0.9, { side: THREE.DoubleSide }), 0, 0.522, 0.004, -0.1); s.scale.set(0.95, 1, 0.97); // plain sweater sloping down from the collar, so no skin shows when they crouch
  return g;
}
export function foam(n, seed, rx, rz, y, s = 0.09) { // soap bubbles floating on the bath
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), std(0xffffff, 0.35, { transparent: true, opacity: 0.93 }), n), r = rng(seed), M = new THREE.Matrix4(), q = new THREE.Quaternion(); for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()), k = s * (0.35 + 0.8 * r()); M.compose(V(cos(a) * d * rx, y + k * 0.3, sin(a) * d * rz), q, V(k, k * 0.8, k)); m.setMatrixAt(i, M); } m.castShadow = m.receiveShadow = true; return m;
}
void box;
