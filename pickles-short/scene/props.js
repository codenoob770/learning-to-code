// Props for the Pickles short: the gold trophy, police helmets, the parcel, the ransom note, dog food and more.
import * as THREE from 'three';
import { polygonize, smin, smax, ell, cone, box, ao, HAT_BASE } from '/soccer-short/scene/athlete.js';
import { rng } from '/soccer-short/scene/world.js';

const { sin, cos, PI, abs, max, min, hypot, atan2 } = Math, HS = HAT_BASE / 0.166;
export const std = (color, roughness = 0.7, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });
export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export const tex = (c, r, rep) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = r.capabilities.getMaxAnisotropy(); if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; };
export const mesh = (parent, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sh = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = sh; o.receiveShadow = true; parent.add(o); return o; };
export const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), CY = (a, b, h, n = 28, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open), PL = (w, h) => new THREE.PlaneGeometry(w, h);
export function solid(sd, lo, hi, h, color, aoR = 0.02, aoMin = 0.55) { // distance function -> mesh with shaded creases
  const M = polygonize(sd, lo, hi, h), n = M.P.length / 3, col = new Float32Array(n * 3), g = new THREE.BufferGeometry();
  for (let i = 0; i < n; i++) { const p = [M.P[i * 3], M.P[i * 3 + 1], M.P[i * 3 + 2]], k = aoMin + (1 - aoMin) * ao(sd, ...p, M.N[i * 3], M.N[i * 3 + 1], M.N[i * 3 + 2], aoR), c = color?.(...p) ?? [1, 1, 1]; col.set([c[0] * k, c[1] * k, c[2] * k], i * 3); }
  g.setAttribute('position', new THREE.BufferAttribute(M.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(M.N, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(M.I); return g;
}

// ---------------------------------------------------------------- the trophy: a gold winged goddess who holds up a cup, on a dark blue stone base (35 cm)
const oct = (x, z, r) => { const ax = abs(x), az = abs(z); return max(ax, az, (ax + az) * 0.7071) - r; };
export function makeTrophy() {
  const g = new THREE.Group(), gold = std(0xffbe30, 0.2, { metalness: 0.82, vertexColors: true }), plate = std(0xffbe30, 0.2, { metalness: 0.82 }), stone = std(0x182a63, 0.22, { vertexColors: true });
  const fig = (x, y, z) => {
    const ax = abs(x), a = atan2(z, x);
    let d = cone(x, y, z * 1.15, 0, 0.112, 0.002, 0.03, 0, 0.196, 0, 0.0145) - 0.0016 * sin(a * 11) * max(0, min(1, (0.2 - y) / 0.06));   // long dress with folds
    d = smin(d, ell(x, y, z, 0, 0.215, -0.001, 0.0168, 0.025, 0.0135), 0.014);
    d = smin(d, cone(ax, y, z, 0.0155, 0.235, 0, 0.0062, 0.0315, 0.264, -0.004, 0.0048), 0.006); d = smin(d, cone(ax, y, z, 0.0315, 0.264, -0.004, 0.0046, 0.0225, 0.298, -0.002, 0.0042), 0.003);
    d = smin(d, cone(x, y, z, 0, 0.235, 0, 0.0055, 0, 0.25, -0.001, 0.005), 0.006); d = min(d, ell(x, y, z, 0, 0.262, -0.0025, 0.0098, 0.0122, 0.0108)); d = smin(d, ell(x, y, z, 0, 0.268, 0.0025, 0.0112, 0.0095, 0.0108), 0.002);
    // wings
    const w = smin(cone(ax, y, z * 2.2, 0.012, 0.232, 0.03, 0.011, 0.046, 0.262, 0.036, 0.0165), cone(ax, y, z * 2.2, 0.046, 0.262, 0.036, 0.0165, 0.064, 0.326, 0.033, 0.0045), 0.014) * 0.62 + 0.0011 * sin((ax * 0.75 + y * 0.25) * 620) * (ax > 0.024 ? 1 : 0);
    d = smin(d, w, 0.004);
    // cup: eight sides, hollow
    const r = 0.0175 + 0.42 * max(0, y - 0.3), o = oct(x, z, r) * 0.92; let c = smax(smax(o, y - 0.352, 0.0015), 0.297 - y, 0.002); c = smax(c, -max(oct(x, z, r - 0.0042), 0.307 - y), 0.0012); return min(d, c);
  };
  mesh(g, solid(fig, [-0.075, 0.1, -0.05], [0.075, 0.356, 0.05], 0.0017, null, 0.012, 0.42), gold);
  const base = (x, y, z) => smax(oct(x, z, 0.052 - 0.07 * max(0, y - 0.012)), abs(y - 0.054) - 0.046, 0.002); mesh(g, solid(base, [-0.06, 0, -0.06], [0.06, 0.104, 0.06], 0.003), stone);
  const rim = (x, y, z) => min(smax(oct(x, z, 0.0565), abs(y - 0.006) - 0.006, 0.002), smax(oct(x, z, 0.0485), abs(y - 0.103) - 0.0055, 0.002)); mesh(g, solid(rim, [-0.062, -0.002, -0.062], [0.062, 0.112, 0.062], 0.0028), gold);
  for (let i = 0; i < 8; i++) { const a = i * PI / 4, p = mesh(g, B(0.026, 0.034, 0.004), plate, sin(a) * 0.0485, 0.055, cos(a) * 0.0485, 0, a, 0); p.rotation.order = 'YXZ'; p.rotation.x = -0.07; }
  g.scale.setScalar(1.12); return g;
}

// ---------------------------------------------------------------- police helmet (sits on the head like the other hats)
export function makeHelmet() {
  const g = new THREE.Group(), pts = [[0.112, 0.166], [0.1125, 0.1705], [0.099, 0.1765], [0.0945, 0.186], [0.095, 0.212], [0.092, 0.245], [0.083, 0.278], [0.066, 0.306], [0.04, 0.325], [0.016, 0.332], [0, 0.333]].map(([r, y]) => new THREE.Vector2(r, y)), cloth = std(0x18203a, 0.75, { side: THREE.DoubleSide }), silver = std(0xe6ebf2, 0.22, { metalness: 0.7 });
  const c = new THREE.SplineCurve(pts); mesh(g, new THREE.LatheGeometry(c.getPoints(40), 48), cloth); mesh(g, new THREE.TorusGeometry(0.0955, 0.0042, 10, 48), std(0x0b0f1c, 0.5), 0, 0.193, 0, PI / 2); mesh(g, new THREE.SphereGeometry(0.0125, 16, 12), silver, 0, 0.337, 0); mesh(g, CY(0.02, 0.024, 0.006), silver, 0, 0.329, 0);
  const s = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = i * PI / 8 + PI / 2, r = i % 2 ? 0.0225 : 0.033; i ? s.lineTo(cos(a) * r, sin(a) * r) : s.moveTo(cos(a) * r, sin(a) * r); } mesh(g, new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2 }), silver, 0, 0.246, -0.099, -0.17); mesh(g, new THREE.SphereGeometry(0.0125, 18, 12), std(0x24408f, 0.3), 0, 0.2465, -0.1, 0).scale.z = 0.5;
  const G = new THREE.Group(); g.scale.set(0.93, 1, 1.04); g.position.z = 0.011; const q = new THREE.Group(); q.add(g); q.scale.setScalar(HS); G.add(q); return G;
}

export function makeBeanie(color = 0x17181d) { // a burglar's woolly hat
  const g = new THREE.Group(), pts = [[0.099, 0.158], [0.104, 0.162], [0.104, 0.196], [0.099, 0.201], [0.0985, 0.205], [0.096, 0.225], [0.085, 0.25], [0.063, 0.268], [0.032, 0.277], [0, 0.279]].map(([r, y]) => new THREE.Vector2(r, y)), [c, x] = canvas(512, 64); for (let i = 0; i < 64; i++) { x.fillStyle = i % 2 ? '#fff' : '#9a9a9a'; x.fillRect(i * 8, 0, 8, 64); } const t = new THREE.CanvasTexture(c); mesh(g, new THREE.LatheGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, p.y, 0))).getPoints(50).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), 64), std(color, 0.95, { side: THREE.DoubleSide, bumpMap: t, bumpScale: 2 }));
  g.scale.set(0.93, 1, 1.05); g.position.z = 0.011; const q = new THREE.Group(); q.add(g); q.scale.setScalar(HS); const G = new THREE.Group(); G.add(q); return G;
}

// ---------------------------------------------------------------- newspaper: made-up headlines on yellowish paper
export function newsTexture(renderer, seed = 4) {
  const [c, x] = canvas(1024, 1024), r = rng(seed); x.fillStyle = '#e9e1cb'; x.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '120,100,60' : '255,255,240'},0.05)`; x.beginPath(); x.ellipse(r() * 1024, r() * 1024, 10 + r() * 60, 10 + r() * 40, r() * 3, 0, 7); x.fill(); }
  x.fillStyle = '#2a2723'; x.textAlign = 'center'; x.textBaseline = 'middle'; const H = ['WHERE IS IT?', 'CUP STILL MISSING', 'DAILY NEWS', 'POLICE BAFFLED', 'SUNNY SPELLS', 'NO CLUES!']; let y = 20, k = seed;
  while (y < 1024) { const s = 44 + r() * 46; x.font = `900 ${s}px InterB, sans-serif`; const h = H[k++ % H.length]; x.fillText(h, 512, y + s * 0.6, 980); y += s * 1.25; x.fillRect(16, y, 992, 3); y += 12; const n = 9 + Math.floor(r() * 8); for (let col = 0; col < 5; col++) for (let i = 0; i < n; i++) { if (col === (k % 5) && i < n - 2) continue; x.globalAlpha = 0.62; x.fillRect(20 + col * 200, y + i * 13, (i === n - 1 ? 60 + 90 * r() : 180) - r() * 8, 5); } x.globalAlpha = 1; x.fillStyle = '#8f887a'; x.fillRect(20 + (k % 5) * 200, y, 180, (n - 2) * 13 - 6); x.fillStyle = '#5b554b'; x.beginPath(); x.arc(20 + (k % 5) * 200 + 90, y + (n - 2) * 6, 30, 0, 7); x.fill(); x.fillStyle = '#2a2723'; y += n * 13 + 14; }
  return tex(c, renderer, [1, 1]);
}
// the parcel: a lumpy, crumpled bundle with string round it. rip(k): 0 = closed, 1 = torn open down to the base
export function makeParcel(renderer, news) {
  const g = new THREE.Group(), wob = (x, y, z) => 0.0075 * sin(x * 61 + 3 * sin(y * 37)) * sin(z * 57 + 2 * sin(y * 43 + 1)) + 0.004 * abs(sin(x * 90 + y * 71 + z * 50));
  const sd = (x, y, z) => { let d = cone(x, y, z, 0, 0.06, 0, 0.078, 0, 0.2, 0, 0.066); d = smin(d, cone(x, y, z, 0, 0.27, 0, 0.074, 0, 0.36, 0, 0.052), 0.05); d = smax(d, -y, 0.012); return d + wob(x, y, z); };
  const M = polygonize(sd, [-0.11, -0.005, -0.11], [0.11, 0.45, 0.11], 0.0085), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(M.P, 3)); geo.setIndex(M.I); const f = geo.toNonIndexed(); f.computeVertexNormals(); const P = f.attributes.position, uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i += 3) { const a0 = atan2(P.getX(i) + P.getX(i + 1) + P.getX(i + 2), -(P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2))); for (let e = 0; e < 3; e++) { let a = atan2(P.getX(i + e), -P.getZ(i + e)); if (a - a0 > PI) a -= 2 * PI; if (a0 - a > PI) a += 2 * PI; uv.set([0.5 - a / PI * 0.62, P.getY(i + e) * 2.4], (i + e) * 2); } } f.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 9), m = std(0xffffff, 0.85, { map: news, side: THREE.DoubleSide, clippingPlanes: [plane], clipShadows: true }); mesh(g, f, m); const s = std(0x9a6a34, 0.8, { clippingPlanes: [plane] }), rad = (y, a) => { let r = 0.03; while (sd(sin(a) * r, y, cos(a) * r) < 0 && r < 0.12) r += 0.001; return r + 0.0015; };
  const loop = (pt) => mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 28 }, (_, i) => pt(i / 28 * 2 * PI)), true), 90, 0.0034, 6, true), s); for (const y of [0.09, 0.225, 0.33]) loop((a) => { const r = rad(y, a); return new THREE.Vector3(sin(a) * r, y, cos(a) * r); });
  for (const a of [0, PI / 2]) for (const sg of [0, PI]) { const pts = Array.from({ length: 14 }, (_, i) => { const y = 0.02 + i * 0.028, r = rad(y, a + sg); return new THREE.Vector3(sin(a + sg) * r, y, cos(a + sg) * r); }); mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0034, 6), s); }
  g.userData.rip = (k) => { g.updateWorldMatrix(true, false); const n = new THREE.Vector3(0.12, -1, 0.1).normalize().transformDirection(g.matrixWorld), p = new THREE.Vector3(0, 0.46 - 0.34 * k, 0).applyMatrix4(g.matrixWorld); if (k <= 0) plane.set(new THREE.Vector3(0, -1, 0), 99); else plane.setFromNormalAndCoplanarPoint(n, p); }; return g;
}
// scraps of paper: curled little pieces with a torn edge
export function makeScraps(n, news) {
  const L = [], r = rng(31); for (let i = 0; i < n; i++) { const s = new THREE.Shape(), k = 7; for (let j = 0; j < k; j++) { const a = j / k * 2 * PI, q = 0.03 + 0.045 * r(); j ? s.lineTo(cos(a) * q, sin(a) * q) : s.moveTo(cos(a) * q, sin(a) * q); } const g = new THREE.ShapeGeometry(s, 1), P = g.attributes.position, uv = g.attributes.uv, u0 = r(), v0 = r(); for (let j = 0; j < P.count; j++) { uv.setXY(j, u0 + P.getX(j) * 2.2, v0 + P.getY(j) * 2.2); P.setZ(j, P.getX(j) ** 2 * 6 * (r() - 0.2)); } g.computeVertexNormals(); const m = new THREE.Mesh(g, std(0xffffff, 0.85, { map: news, side: THREE.DoubleSide })); m.castShadow = true; m.visible = false; m.userData = { a: r() * 7, v: 0.6 + r(), up: 1.2 + 1.8 * r(), w: 3 + 8 * r(), ax: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), d: r() }; L.push(m); } return L;
}

// ---------------------------------------------------------------- the ransom note, with letters cut out of magazines
export function makeNote(renderer) {
  const [c, x] = canvas(1000, 1240), r = rng(9); x.fillStyle = '#f1ead9'; x.fillRect(0, 0, 1000, 1240); for (let i = 0; i < 160; i++) { x.fillStyle = 'rgba(120,96,50,0.05)'; x.beginPath(); x.ellipse(r() * 1000, r() * 1240, 20 + r() * 90, 20 + r() * 60, r() * 3, 0, 7); x.fill(); } x.strokeStyle = 'rgba(90,70,40,0.25)'; x.lineWidth = 4; for (const y of [413, 827]) { x.beginPath(); x.moveTo(0, y); x.lineTo(1000, y + 6); x.stroke(); }
  const cols = [['#c81d25', '#fff'], ['#fff', '#111'], ['#111', '#ffd60a'], ['#ffd21f', '#111'], ['#1f5fbf', '#fff'], ['#e8e2d2', '#c81d25'], ['#2a8f4c', '#fff']], fonts = ['InterB', 'Georgia, serif', 'InterB', 'monospace'];
  const row = (txt, y, s) => { const w = s * 0.8, tot = [...txt].reduce((a, k) => a + (k === ' ' ? 0.5 : 1) * w, 0); let q = 500 - tot / 2; for (const k of txt) { if (k === ' ') { q += w * 0.5; continue; } const [b, f] = cols[Math.floor(r() * cols.length)], a = (r() - 0.5) * 0.24, dy = (r() - 0.5) * s * 0.14; x.save(); x.translate(q + w / 2, y + dy); x.rotate(a); x.shadowColor = 'rgba(0,0,0,0.35)'; x.shadowBlur = 8; x.shadowOffsetY = 4; x.fillStyle = b; x.fillRect(-w * 0.48, -s * 0.56, w * 0.96, s * 1.12); x.shadowColor = 'transparent'; x.fillStyle = f; x.font = `900 ${s * 0.92}px ${fonts[Math.floor(r() * 4)]}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(k, 0, s * 0.04, w * 0.86); x.restore(); q += w; } };
  row('WE HAVE', 190, 158); row('THE CUP!', 400, 158); row('PAY', 640, 150); row('£15,000', 850, 160); row('OR ELSE', 1090, 130);
  const g = new THREE.Group(), geo = new THREE.PlaneGeometry(0.42, 0.52, 14, 14), P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, 0.012 * sin(P.getX(i) * 9) + 0.006 * sin(P.getY(i) * 24)); geo.computeVertexNormals(); const m = mesh(g, geo, std(0xffffff, 0.85, { map: tex(c, renderer), side: THREE.DoubleSide })); m.rotation.y = PI; return g;
}
export function makeMagnifier() {
  const g = new THREE.Group(), brass = std(0xe0aa45, 0.25, { metalness: 0.6 }); mesh(g, new THREE.TorusGeometry(0.105, 0.0105, 16, 64), brass); mesh(g, CY(0.012, 0.015, 0.2), std(0x3a1f10, 0.4), 0, -0.225, 0); mesh(g, CY(0.014, 0.014, 0.03), brass, 0, -0.125, 0); const l = mesh(g, new THREE.CircleGeometry(0.1, 48), new THREE.MeshStandardMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.12, roughness: 0.03, side: THREE.DoubleSide, depthWrite: false }), 0, 0, 0, 0, 0, 0, false); l.receiveShadow = false; return g;
}

// ---------------------------------------------------------------- things Pickles gets
export function makeMedal() { // hangs from the origin
  const g = new THREE.Group(), silver = std(0xdfe5ee, 0.2, { metalness: 0.75 }), s = new THREE.Shape(); s.moveTo(-0.034, 0.012); s.lineTo(0.034, 0.012); s.lineTo(0.034, -0.05); s.lineTo(0, -0.066); s.lineTo(-0.034, -0.05);
  mesh(g, new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false }), std(0x1f55c4, 0.6), 0, 0, -0.002); mesh(g, B(0.016, 0.066, 0.0055), std(0xf4f4f0, 0.6), 0, -0.02, 0); mesh(g, CY(0.052, 0.052, 0.009, 48), silver, 0, -0.112, 0, PI / 2); mesh(g, new THREE.TorusGeometry(0.052, 0.0055, 12, 48), silver, 0, -0.112, 0);
  for (const sd of [-1, 1]) { const q = new THREE.Group(); q.position.set(0, -0.112, 0.005 * sd); g.add(q); const dark = std(0x5f6c80, 0.35, { metalness: 0.5 }), e = (x, y, a, b) => { const o = mesh(q, new THREE.SphereGeometry(1, 16, 10), dark, x, y, 0); o.scale.set(a, b, 0.004); }; e(0, -0.012, 0.0165, 0.0135); e(-0.02, 0.006, 0.0065, 0.009); e(0.02, 0.006, 0.0065, 0.009); e(-0.0075, 0.018, 0.0065, 0.009); e(0.0075, 0.018, 0.0065, 0.009); } return g;
}
export function makeClapper(renderer) { // faces -z
  const g = new THREE.Group(), [c, x] = canvas(1024, 760); x.fillStyle = '#17181c'; x.fillRect(0, 0, 1024, 760); x.strokeStyle = '#f2f2ee'; x.lineWidth = 7; x.strokeRect(18, 18, 988, 724); for (const y of [430, 590]) { x.beginPath(); x.moveTo(18, y); x.lineTo(1006, y); x.stroke(); } x.beginPath(); x.moveTo(512, 430); x.lineTo(512, 590); x.stroke();
  x.fillStyle = '#f2f2ee'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 104px InterB, sans-serif'; x.fillText('THE SPY WITH', 512, 150, 940); x.fillText('A COLD NOSE', 512, 300, 940); x.font = '900 68px InterB, sans-serif'; x.fillText('SCENE 1', 262, 512); x.fillText('TAKE 1', 762, 512); x.fillStyle = '#ffd60a'; x.font = '900 84px InterB, sans-serif'; x.fillText('STAR: PICKLES', 512, 670, 930);
  const [c2, x2] = canvas(1024, 128); x2.fillStyle = '#17181c'; x2.fillRect(0, 0, 1024, 128); x2.fillStyle = '#f2f2ee'; for (let i = -1; i < 7; i++) { x2.beginPath(); x2.moveTo(i * 170, 128); x2.lineTo(i * 170 + 85, 128); x2.lineTo(i * 170 + 165, 0); x2.lineTo(i * 170 + 80, 0); x2.fill(); }
  const dark = std(0x17181c, 0.5), f = std(0xffffff, 0.5, { map: tex(c, renderer) }), st = std(0xffffff, 0.5, { map: tex(c2, renderer) }); mesh(g, B(0.44, 0.326, 0.014), [dark, dark, dark, dark, dark, f]); mesh(g, B(0.44, 0.05, 0.018), [dark, dark, dark, dark, dark, st], 0, 0.19, 0);
  const arm = new THREE.Group(); arm.position.set(0.215, 0.218, 0); g.add(arm); mesh(arm, B(0.44, 0.05, 0.018), [dark, dark, dark, dark, dark, st], -0.215, 0.026, 0); g.userData.open = (a) => { arm.rotation.z = -a; }; return g;
}
export function makeShades() { // sunglasses for a dog (in the space of his head)
  const g = new THREE.Group(), blk = std(0x0b0b0e, 0.12), lens = std(0x15161c, 0.05, { metalness: 0.3 }); for (const s of [-1, 1]) { const f = new THREE.Shape(); f.moveTo(-0.038, 0.027); f.lineTo(0.04, 0.03); f.quadraticCurveTo(0.043, -0.012, 0.012, -0.031); f.quadraticCurveTo(-0.03, -0.036, -0.038, 0.027); const m = mesh(g, new THREE.ExtrudeGeometry(f, { depth: 0.006, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.003, bevelSegments: 3 }), lens, s * 0.0485, 0.096, -0.119, 0.05, s * -0.2, 0); m.scale.x = s; mesh(g, B(0.005, 0.009, 0.12), blk, s * 0.093, 0.119, -0.052, 0, s * -0.1, 0); } mesh(g, B(0.03, 0.009, 0.008), blk, 0, 0.117, -0.12); return g;
}
export function canTexture(renderer) {
  const [c, x] = canvas(1024, 512); x.fillStyle = '#d3132a'; x.fillRect(0, 0, 1024, 512); x.fillStyle = '#ffd21f'; x.fillRect(0, 0, 1024, 46); x.fillRect(0, 466, 1024, 46); for (const u of [256, 768]) { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(u, 256, 178, 176, 0, 0, 7); x.fill(); x.fillStyle = '#231815'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 92px InterB, sans-serif'; x.fillText('DOG', u, 158); x.fillText('FOOD', u, 248, 250); const e = (a, b, p, q) => { x.beginPath(); x.ellipse(u + a, 350 + b, p, q, 0, 0, 7); x.fill(); }; e(0, 16, 34, 28); e(-40, -14, 13, 18); e(40, -14, 13, 18); e(-15, -34, 13, 18); e(15, -34, 13, 18); } return tex(c, renderer);
}
export function makeBowTie(color = 0xd4202a) { const sd = (x, y, z) => { const ax = abs(x); let d = smax(cone(ax, y, z * 1.6, 0.01, 0, 0, 0.012, 0.055, 0, 0, 0.034), ax - 0.062, 0.006) * 0.7 + 0.0016 * sin(y * 260) * (ax > 0.012 ? 1 : 0); return smin(d, box(x, y, z, 0, 0, -0.004, 0.0115, 0.016, 0.016, 0.006), 0.002); }; return new THREE.Mesh(solid(sd, [-0.075, -0.045, -0.035], [0.075, 0.045, 0.035], 0.0028), std(color, 0.55, { vertexColors: true })); }
export function makeSign(renderer, lines, w = 0.5, h = 0.3, bg = '#15161a', fg = '#fff') { const [c, x] = canvas(1000, Math.round(1000 * h / w)); x.fillStyle = bg; x.fillRect(0, 0, 1000, c.height); x.strokeStyle = fg; x.lineWidth = 14; x.strokeRect(22, 22, 956, c.height - 44); x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; const s = min(c.height / (lines.length + 0.45) * 0.86, 260); x.font = `900 ${s}px InterB, sans-serif`; lines.forEach((l, i) => x.fillText(l, 500, c.height / 2 + (i - (lines.length - 1) / 2) * s * 1.08 + s * 0.04, 900)); const g = new THREE.Group(), d = std(0x15161a, 0.6); mesh(g, B(w, h, 0.012), [d, d, d, d, d, std(0xffffff, 0.6, { map: tex(c, renderer) })]); return g; }
export function makeMenu(renderer) {
  const [c, x] = canvas(1000, 1340); x.fillStyle = '#fbf5e6'; x.fillRect(0, 0, 1000, 1340); x.strokeStyle = '#c4912c'; x.lineWidth = 16; x.strokeRect(38, 38, 924, 1264); x.lineWidth = 5; x.strokeRect(64, 64, 872, 1212); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#7a1420'; x.font = '900 190px InterB, sans-serif'; x.fillText('MENU', 500, 230); x.fillStyle = '#c4912c'; x.fillRect(180, 350, 640, 9); x.fillStyle = '#2a211a'; x.font = '900 82px InterB, sans-serif'; ['WORLD CUP', 'WINNERS’ PARTY'].forEach((t, i) => x.fillText(t, 500, 450 + i * 98, 800)); x.fillStyle = '#7a1420'; x.font = '900 520px InterB, sans-serif'; x.fillText('?', 500, 900); x.fillStyle = '#2a211a'; x.font = '900 70px InterB, sans-serif'; x.fillText('30 JULY 1966', 500, 1190); const g = new THREE.Group(), d = std(0x7a1420, 0.6); mesh(g, B(0.4, 0.536, 0.008), [d, d, d, d, d, std(0xffffff, 0.7, { map: tex(c, renderer) })], 0, 0.268, 0); return g;
}
