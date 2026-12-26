// Things in the 53-red-cards story: cards, a list that never ends, the bench, a cartoon dust cloud, a flag, a tumbleweed and a very guilty pigeon.
import * as THREE from 'three';
import { rng } from '/soccer-short/scene/world.js';
import { smin, smax, cone, ell } from '/soccer-short/scene/athlete.js';
import { solid, std, mesh, B, CY, PL, canvas, tex } from '/pickles-short/scene/props.js';
export { std, mesh, B, CY, PL, canvas, tex };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const CARD = { w: 0.092, h: 0.13 }; // a bit bigger than real, so you can see it on a phone
const cardShape = (() => { const s = new THREE.Shape(), a = CARD.w / 2, b = CARD.h / 2, r = 0.011; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); return s; })();
export const cardGeo = new THREE.ExtrudeGeometry(cardShape, { depth: 0.0022, bevelEnabled: false }); cardGeo.translate(0, 0, -0.0011);
export const cardMat = new THREE.MeshStandardMaterial({ color: 0xe8101f, roughness: 0.7, envMapIntensity: 0.4, emissive: 0x8a0008, emissiveIntensity: 0.5 });
export const makeCard = () => { const m = new THREE.Mesh(cardGeo, cardMat); m.castShadow = true; return m; };

// the list: a strip of paper that hangs from his hand, reaches the grass and rolls away towards the camera (-z)
const LIST_W = 0.34, LIST_LEN = 9.5;
function listTexture(R) {
  const S = 1000, L = Math.round(S * LIST_LEN / LIST_W / 4), [c, x] = canvas(S / 2, L / 2); x.scale(0.5, 0.5); const r = rng(5);
  x.fillStyle = '#fffdf4'; x.fillRect(0, 0, S, L); x.strokeStyle = '#9cc4ea'; x.lineWidth = 5; const row = 170; for (let y = row; y < L; y += row) { x.beginPath(); x.moveTo(0, y); x.lineTo(S, y); x.stroke(); } x.strokeStyle = '#f08a8a'; x.beginPath(); x.moveTo(190, 0); x.lineTo(190, L); x.stroke();
  x.textBaseline = 'middle'; x.font = '900 150px InterB, sans-serif'; x.fillStyle = '#d3132a'; x.save(); x.translate(212, row * 0.55); x.scale(0.86, 1); x.fillText('SENT OFF:', 0, 0); x.restore(); const odd = { 6: 'COACH', 9: 'HIS COACH', 13: 'THE BOSS', 17: 'PIGEON??', 22: 'COACH No. 5', 26: 'THE BENCH', 30: 'EVERYBODY' };
  for (let i = 1; i * row < L; i++) { const y = (i + 0.55) * row; x.fillStyle = '#e8101f'; x.save(); x.translate(100, y); x.rotate((r() - 0.5) * 0.3); x.beginPath(); x.roundRect(-38, -56, 76, 112, 12); x.fill(); x.restore(); x.fillStyle = '#23305e'; x.save(); x.translate(230, y + 6); x.rotate((r() - 0.5) * 0.02); x.fillText(odd[i] ?? `No. ${1 + Math.floor(r() * 23)}`, 0, 0, 735); x.restore(); }
  return tex(c, R);
}
export function makeList(R) { // userData.set(top point, y of the ground, how much is out in metres, sway)
  const n = 220, g = new THREE.PlaneGeometry(1, 1, 1, n), map = listTexture(R), m = new THREE.Mesh(g, std(0xffffff, 0.85, { map, side: THREE.DoubleSide })), G = new THREE.Group(); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; G.add(m);
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, LIST_W, 26), std(0xf3efdf, 0.85)); roll.rotation.z = Math.PI / 2; roll.castShadow = true; G.add(roll);
  G.userData.set = (top, gy, out, sway = 0) => {
    const p = g.attributes.position, uv = g.attributes.uv, drop = top.y - gy, bend = 0.16; const at = (s) => { // s = metres from his hand
      const a = drop - bend, arc = bend * Math.PI / 2; if (s < a) return [top.y - s, top.z - 0.02 * Math.sin(s * 3 + sway) * (s / a)]; if (s < a + arc) { const q = (s - a) / bend; return [gy + bend * (1 - Math.sin(q)), top.z - bend * (1 - Math.cos(q))]; } const d = s - a - arc; return [gy + 0.012 + 0.012 * Math.abs(Math.sin(d * 5 + 1)), top.z - bend - d]; };
    for (let i = 0; i <= n; i++) { const s = (i / n) * out, [y, z] = at(s), wx = top.x + 0.012 * Math.sin(s * 2.2 + sway); p.setXYZ(i * 2, wx + LIST_W / 2, y, z); p.setXYZ(i * 2 + 1, wx - LIST_W / 2, y, z); const v = 1 - s / LIST_LEN; uv.setXY(i * 2, 0, v); uv.setXY(i * 2 + 1, 1, v); }
    p.needsUpdate = uv.needsUpdate = true; g.computeVertexNormals(); const [y, z] = at(out), rr = 0.03 + 0.075 * (1 - out / LIST_LEN); roll.scale.set(rr / 0.07, 1, rr / 0.07); const onGround = out > drop; roll.position.set(top.x + 0.012 * Math.sin(out * 2.2 + sway), onGround ? gy + rr : y - rr * 0.3, onGround ? z : z - rr);
  };
  G.userData.len = LIST_LEN; return G;
}
export function makePencil() { // tip at the origin, points down (-y)
  const g = new THREE.Group(); mesh(g, new THREE.ConeGeometry(0.0032, 0.012, 12), std(0x222222, 0.5), 0, 0.006, 0, Math.PI, 0, 0); mesh(g, CY(0.011, 0.003, 0.028, 6), std(0xe9c79a, 0.7), 0, 0.026, 0); mesh(g, CY(0.011, 0.011, 0.2, 6), std(0xffb81f, 0.45), 0, 0.14, 0); mesh(g, CY(0.0115, 0.0115, 0.018, 16), std(0xb9c0c8, 0.3, { metalness: 0.6 }), 0, 0.249, 0); mesh(g, CY(0.0105, 0.0115, 0.022, 16), std(0xf07a8a, 0.8), 0, 0.268, 0); return g;
}
// the bench by the side of the pitch, facing -z
export function makeBench() {
  const g = new THREE.Group(), w = 4.4, wh = std(0xf2f4f6, 0.4), st = std(0x1b57cf, 0.55), gl = new THREE.MeshStandardMaterial({ color: 0xbfe0ff, roughness: 0.12, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
  mesh(g, B(w, 0.07, 0.42), st, 0, 0.47, 0); mesh(g, B(w, 0.5, 0.06), st, 0, 0.8, 0.24, -0.12, 0, 0); for (const x of [-2, -1, 0, 1, 2]) mesh(g, B(0.06, 0.46, 0.36), wh, x * 1.0, 0.23, 0);
  const pts = [[0.62, 0], [0.66, 0.9], [0.6, 1.6], [0.4, 2.02], [0.0, 2.24], [-0.55, 2.28]], n = pts.length; for (let i = 0; i < n - 1; i++) { const [z0, y0] = pts[i], [z1, y1] = pts[i + 1], L = Math.hypot(z1 - z0, y1 - y0), a = Math.atan2(z1 - z0, y1 - y0); mesh(g, PL(w + 0.5, L), gl, 0, (y0 + y1) / 2, (z0 + z1) / 2, a, 0, 0, false); for (const s of [-1, 0, 1]) mesh(g, B(0.06, L + 0.03, 0.06), wh, s * (w / 2 + 0.25), (y0 + y1) / 2, (z0 + z1) / 2, a, 0, 0); }
  mesh(g, B(w + 0.56, 0.12, 0.08), wh, 0, 2.28, -0.56); return g;
}
export function makeBleachers(rows, w, d = 0.62, h = 0.36) { const g = new THREE.Group(); for (let i = 0; i < rows; i++) { mesh(g, B(w, h * (i + 1), d), std(i % 2 ? 0xe9edf2 : 0xd7dde6, 0.7), 0, h * (i + 1) / 2, i * d); mesh(g, B(w + 0.02, 0.05, 0.05), std(0x1b57cf, 0.5), 0, h * (i + 1) - 0.02, i * d - d / 2); } g.userData = { d, h }; return g; }

// a cartoon fight cloud: soft round puffs that bubble around
export function makeCloud(n = 150) {
  const g = new THREE.IcosahedronGeometry(1, 4), m = new THREE.InstancedMesh(g, std(0xffffff, 0.95), n), r = rng(12), M = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  const L = Array.from({ length: n }, (_, i) => { const a = i * 2.39996, y = 1 - (i + 0.5) / n * 1.12; m.setColorAt(i, c.set([0xf0dcb6, 0xe6cb9b, 0xf8ead0][i % 3])); return { a, y, s: 0.75 + 0.6 * r(), p: r() * 7, f: 2.5 + 3 * r() }; });
  m.userData.set = (t, k, W = 2.3, H = 1.55) => { L.forEach((o, i) => { const e = Math.sqrt(Math.max(0, 1 - o.y * o.y)), b = 1 + 0.1 * Math.sin(t * o.f * 2 + o.p), a = o.a + t * 0.9, s = 0.43 * o.s * k * (1 + 0.22 * Math.sin(t * o.f * 1.7 + o.p * 2)); M.compose(V(Math.cos(a) * e * W * b * k, Math.max(0.12, H * 0.66 + o.y * H * b) * k, Math.sin(a) * e * W * 0.75 * b * k), q, V(s, s, s)); m.setMatrixAt(i, M); }); m.instanceMatrix.needsUpdate = true; };
  return m;
}
export function starGeo(r0 = 0.12) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, q = i % 2 ? r0 * 0.46 : r0; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }); g.translate(0, 0, -0.015); return g; }
export function makeBoot(color) { const sd = (x, y, z) => { let d = ell(x, y, z, 0, 0.045, -0.05, 0.046, 0.042, 0.095); d = smin(d, cone(x, y, z, 0, 0.05, 0.05, 0.043, 0, 0.13, 0.055, 0.045), 0.03); d = smax(d, y - 0.135, 0.006); return smax(d, -ell(x, y, z, 0, 0.15, 0.055, 0.034, 0.05, 0.038), 0.004); }; const g = new THREE.Group(); mesh(g, solid(sd, [-0.06, -0.005, -0.16], [0.06, 0.15, 0.11], 0.005), std(color, 0.4, { vertexColors: true })); for (const s of [-1, 1]) for (const z of [-0.1, -0.05, 0.05]) mesh(g, CY(0.008, 0.006, 0.016, 8), std(0xe9edf2, 0.3), s * 0.022, -0.002, z); return g; }

export function makeLineFlag() { // held at the origin, points up (+y)
  const g = new THREE.Group(); mesh(g, CY(0.011, 0.012, 0.5, 14), std(0x1c1e26, 0.5), 0, 0.2, 0); mesh(g, CY(0.015, 0.015, 0.12, 14), std(0x2c2f3a, 0.8), 0, 0, 0);
  const [c, x] = canvas(256, 256); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#ff4a1c' : '#ffe01f'; x.fillRect(i * 64, j * 64, 64, 64); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const fg = new THREE.PlaneGeometry(0.32, 0.27, 18, 10), f = new THREE.Mesh(fg, std(0xffffff, 0.7, { map: t, side: THREE.DoubleSide })); f.castShadow = true; f.frustumCulled = false; g.add(f);
  g.userData.wave = (u, droop = 0) => { const p = fg.attributes.position; for (let j = 0; j <= 10; j++) for (let i = 0; i <= 18; i++) { const a = i / 18, b = j / 10; p.setXYZ(j * 19 + i, a * 0.32 * (1 - 0.65 * droop), 0.445 - b * 0.27 - droop * a * 0.2, 0.035 * a * Math.sin(u * 11 - a * 6 + b) * (1 - 0.6 * droop)); } p.needsUpdate = true; fg.computeVertexNormals(); }; return g;
}
export function makeSlip(R, lines) { const [c, x] = canvas(512, 640); x.fillStyle = '#fffdf4'; x.fillRect(0, 0, 512, 640); x.strokeStyle = '#d3132a'; x.lineWidth = 18; x.strokeRect(20, 20, 472, 600); x.textAlign = 'center'; x.textBaseline = 'middle'; lines.forEach(([s, y, z, k]) => { x.fillStyle = k; x.font = `900 ${z}px InterB, sans-serif`; x.fillText(s, 256, y); }); const m = new THREE.Mesh(PL(0.2, 0.25), std(0xffffff, 0.8, { map: tex(c, R), side: THREE.DoubleSide })); m.rotation.y = Math.PI; m.castShadow = true; const g = new THREE.Group(); g.add(m); return g; }
export function makeTumbleweed(R0 = 0.42) { const g = new THREE.Group(), r = rng(7), ms = [std(0xa87a3e, 0.95), std(0x8a6230, 0.95), std(0xc29a58, 0.95)]; for (let i = 0; i < 46; i++) { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 7, r() * 7, r() * 7)), k = 0.55 + 0.45 * Math.sqrt(r()), P = Array.from({ length: 9 }, (_, j) => { const a = j / 8 * (2.2 + 3 * r()); return V(Math.cos(a) * R0 * k * (0.86 + 0.28 * r()), Math.sin(a) * R0 * k * (0.86 + 0.28 * r()), (r() - 0.5) * 0.24).applyQuaternion(q); }); mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 34, 0.0065, 5), ms[i % 3]); } return g; }

// the pigeon (stands on the origin, faces -z)
export function makePigeon() {
  const g = new THREE.Group();
  const body = (x, y, z) => { const ax = Math.abs(x); let d = ell(x, y, z, 0, 0.082, 0.006, 0.046, 0.05, 0.066); d = smin(d, cone(x, y, z, 0, 0.1, -0.026, 0.034, 0, 0.158, -0.036, 0.024), 0.03); d = smin(d, ell(x, y, z, 0, 0.172, -0.04, 0.031, 0.031, 0.032), 0.014); d = smin(d, cone(ax * 0.8, y, z, 0, 0.082, 0.05, 0.022, 0.012, 0.066, 0.115, 0.012), 0.02); return smin(d, ell(ax, y, z, 0.043, 0.084, 0.022, 0.012, 0.035, 0.062), 0.006); };
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, k)));
  const col = (x, y, z) => { let c = mix([0.2, 0.25, 0.36], [0.36, 0.42, 0.54], (y - 0.05) * 9); const n = Math.min((y - 0.108) / 0.012, (0.15 - y) / 0.012); if (z < 0.02) c = mix(c, y > 0.128 ? [0.02, 0.32, 0.18] : [0.32, 0.06, 0.42], n); if (y > 0.146) c = mix(c, [0.2, 0.25, 0.36], (y - 0.146) / 0.008); if (Math.abs(x) > 0.043 && z > 0.02) c = Math.sin(z * 190) > 0.35 ? [0.04, 0.045, 0.065] : c; return c; };
  mesh(g, solid(body, [-0.075, 0.015, -0.09], [0.075, 0.215, 0.14], 0.0028, col), std(0xffffff, 0.6, { vertexColors: true }));
  const org = std(0xff7a2e, 0.55), blk = std(0x0b0b0e, 0.15), be = mesh(g, new THREE.ConeGeometry(0.0105, 0.034, 20), std(0xf2a43a, 0.5), 0, 0.165, -0.083, -Math.PI / 2 - 0.12); be.scale.x = 1.15; mesh(g, new THREE.SphereGeometry(0.0075, 14, 10), std(0xf5f2ec, 0.6), 0, 0.1725, -0.073);
  for (const s of [-1, 1]) { mesh(g, CY(0.0048, 0.0048, 0.05, 10), org, s * 0.02, 0.022, 0.0); for (const a of [-0.5, 0, 0.5]) { const t = mesh(g, new THREE.CapsuleGeometry(0.0042, 0.022, 4, 8), org, s * 0.02 + Math.sin(a) * 0.013, 0.002, -Math.cos(a) * 0.013); t.rotation.set(Math.PI / 2, 0, a, 'XYZ'); }
    const e = mesh(g, new THREE.SphereGeometry(0.0125, 18, 14), std(0xffffff, 0.15), s * 0.0185, 0.184, -0.0615); void e; mesh(g, new THREE.SphereGeometry(0.0078, 14, 10), blk, s * 0.0205, 0.1845, -0.0695); mesh(g, new THREE.SphereGeometry(0.0024, 8, 6), std(0xffffff, 0.2, { emissive: 0xffffff, emissiveIntensity: 0.6 }), s * 0.0195, 0.1885, -0.0762); }
  return g;
}
