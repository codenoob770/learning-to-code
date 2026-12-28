// Props for the peace short: the microphone, the TV, a friendly tank, helmets, a white dove and a golden World Cup ticket.
import * as THREE from 'three';
import { smin, smax, ell, cone, box } from '/soccer-short/scene/athlete.js';
import { std, mesh, B, CY, PL, canvas, tex, solid } from '/pickles-short/scene/props.js';
export { std, mesh, B, CY, PL, canvas, tex, solid };

const { sin, cos, PI, abs } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function makeMic(R) { // held at the origin, the head points up (+y)
  const g = new THREE.Group(), blk = std(0x15161c, 0.45);
  mesh(g, CY(0.017, 0.013, 0.17, 24), blk, 0, 0.0, 0); mesh(g, new THREE.SphereGeometry(0.0335, 28, 20), std(0x24262e, 0.95), 0, 0.118, 0); mesh(g, CY(0.0345, 0.0345, 0.009, 28), std(0xc9ced8, 0.25, { metalness: 0.7 }), 0, 0.112, 0);
  const [c, x] = canvas(256, 256); x.fillStyle = '#1f6fe8'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#fff'; x.font = '900 150px InterB, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('TV', 128, 138);
  mesh(g, B(0.056, 0.05, 0.056), std(0xffffff, 0.5, { map: tex(c, R) }), 0, 0.066, 0); return g;
}

export function makeTicket(R) { // 0.62 x 0.3 m, faces -z
  const [c, x] = canvas(1400, 680), g0 = x.createLinearGradient(0, 0, 1400, 680); for (const [k, q] of [[0, '#ffe98a'], [0.35, '#ffc52e'], [0.55, '#fff2b0'], [0.75, '#ffbf23'], [1, '#e89a0c']]) g0.addColorStop(k, q);
  x.fillStyle = g0; x.fillRect(0, 0, 1400, 680); x.strokeStyle = '#8a4b00'; x.lineWidth = 14; x.strokeRect(36, 36, 1328, 608); x.setLineDash([22, 18]); x.lineWidth = 8; x.beginPath(); x.moveTo(1090, 40); x.lineTo(1090, 640); x.stroke(); x.setLineDash([]);
  x.fillStyle = '#6b2f00'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 96px InterB, sans-serif'; x.fillText('TICKET TO THE', 565, 150); x.font = '900 178px InterB, sans-serif'; x.fillText('WORLD CUP', 565, 330, 980); x.font = '900 118px InterB, sans-serif'; x.fillText('2006', 565, 520);
  x.save(); x.translate(1226, 340); x.rotate(-PI / 2); x.font = '900 104px InterB, sans-serif'; x.fillText('FIRST TIME', 0, 0, 560); x.restore();
  const g = new THREE.Group(), s = new THREE.Shape(), w = 0.31, h = 0.15, r = 0.022; s.moveTo(-w, -h); s.lineTo(w, -h); s.lineTo(w, -r); s.absarc(w, 0, r, -PI / 2, PI / 2, true); s.lineTo(w, h); s.lineTo(-w, h); s.lineTo(-w, r); s.absarc(-w, 0, r, PI / 2, -PI / 2, true); s.lineTo(-w, -h);
  const e = new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: false }), u = e.attributes.uv, p = e.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, (p.getX(i) + w) / (2 * w), (p.getY(i) + h) / (2 * h));
  const m = mesh(g, e, new THREE.MeshStandardMaterial({ map: tex(c, R), roughness: 0.32, metalness: 0.25, emissive: 0x6a4200, emissiveIntensity: 0.35 }), 0, 0, 0.003, 0, PI, 0); void m; return g;
}

const HS = 1.24; // heads are scaled up a little (see athlete.js)
export function makeArmyHelmet(color, strap = 0x2b2a22) { // in head space, like the hats; wear: h.head.add(helmet)
  const C = new THREE.Color(color), sd = (x, y, z) => { let d = ell(x, y, z, 0, 0.158, 0.012, 0.103, 0.1, 0.116); d = smin(d, ell(x, y, z, 0, 0.158, 0.008, 0.112, 0.02, 0.127), 0.02); return smax(smax(d, -ell(x, y, z, 0, 0.152, 0.012, 0.094, 0.092, 0.107), 0.004), 0.15 - y + 0.12 * Math.max(0, z), 0.004); };
  const blot = (x, y, z) => { const n = sin(x * 71 + 1.3) * cos(z * 63 + y * 40) + 0.5 * sin(z * 111 + x * 50); return n > 0.55 ? 0.62 : n < -0.6 ? 1.35 : 1; };
  const q = new THREE.Group(), m = mesh(q, solid(sd, [-0.125, 0.13, -0.135], [0.125, 0.27, 0.155], 0.0034, (x, y, z) => { const k = blot(x, y, z); return [C.r * k, C.g * k, C.b * k]; }), std(0xffffff, 0.8, { vertexColors: true })); void m;
  const st = std(strap, 0.8); mesh(q, new THREE.TorusGeometry(0.0985, 0.0045, 8, 48), st, 0, 0.176, 0.011, PI / 2).scale.y = 1.13; q.scale.setScalar(HS); const g = new THREE.Group(); g.add(q); return g;
}
export const HELMET_Y = 0.15 * HS; // rim height above the head joint, for putting helmets on the ground

export function makeDove() {
  const g = new THREE.Group(), sdB = (x, y, z) => { const ax = abs(x); let d = ell(x, y, z, 0, 0.082, 0.006, 0.044, 0.048, 0.066); d = smin(d, cone(x, y, z, 0, 0.1, -0.026, 0.032, 0, 0.152, -0.036, 0.023), 0.03); d = smin(d, ell(x, y, z, 0, 0.168, -0.04, 0.031, 0.031, 0.032), 0.014); return smin(d, cone(ax * 0.62, y * 1.5 - 0.035, z, 0, 0.082, 0.05, 0.02, 0.024, 0.072, 0.135, 0.01), 0.02); };
  const wh = std(0xffffff, 0.6, { vertexColors: true, emissive: 0x555a66, emissiveIntensity: 0.35 }); mesh(g, solid(sdB, [-0.075, 0.015, -0.09], [0.075, 0.215, 0.16], 0.003), wh);
  const org = std(0xff8f4a, 0.55), blk = std(0x0b0b0e, 0.15), be = mesh(g, new THREE.ConeGeometry(0.0105, 0.034, 20), org, 0, 0.162, -0.083, -PI / 2 - 0.12); be.scale.x = 1.15;
  for (const s of [-1, 1]) { mesh(g, CY(0.0048, 0.0048, 0.05, 10), org, s * 0.02, 0.022, 0); mesh(g, new THREE.SphereGeometry(0.0088, 16, 12), blk, s * 0.0215, 0.177, -0.0625); mesh(g, new THREE.SphereGeometry(0.0028, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), s * 0.0235, 0.1805, -0.0705); }
  // wings: fold with userData.flap(angle, spread 0..1)
  const wing = (x, y, z) => { const t = Math.max(0, Math.min(1, x / 0.25)); return smax(ell(x, y - 0.012 * sin(t * PI), z, 0.11, 0, 0.012 + 0.028 * t, 0.135, 0.0085, 0.062 - 0.012 * t), abs(y) - 0.012, 0.002) - 0.0012 * abs(sin(z * 150 + x * 30)); }, wg = solid(wing, [-0.04, -0.02, -0.07], [0.27, 0.035, 0.13], 0.0042), W = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.03, 0.105, 0); g.add(p); const m = mesh(p, wg, wh); m.scale.x = s; m.material.side = THREE.DoubleSide; return p; });
  g.userData.flap = (a, spread = 1) => { W.forEach((p, i) => { const s = i ? 1 : -1; p.rotation.set(0, spread < 0.5 ? -s * 1.2 : 0, s * (spread < 0.5 ? -0.32 : a)); p.scale.setScalar(spread < 0.5 ? 0.62 : 1); p.position.z = spread < 0.5 ? -0.02 : 0; }); }; g.userData.flap(0, 0); return g;
}

export function makeTank(color, side) { // about 3 m long, the barrel points to -z; userData.barrel.rotation.x < 0 = down
  const g = new THREE.Group(), C = new THREE.Color(color), tone = (k) => [C.r * k, C.g * k, C.b * k], m = std(0xffffff, 0.72, { vertexColors: true }), camo = (x, y, z) => { const n = sin(x * 5.1 + z * 3.3) + cos(z * 4.7 - y * 6 + x * 2); return tone(n > 0.95 ? 0.6 : n < -1.05 ? 1.32 : 1); };
  const hull = (x, y, z) => { let d = box(x, y, z, 0, 0.66, 0, 0.62, 0.2, 1.22, 0.16); return smin(d, box(x, y, z, 0, 0.8, 0.1, 0.92, 0.06, 1.28, 0.06), 0.08); }; mesh(g, solid(hull, [-1.05, 0.3, -1.5], [1.05, 1.0, 1.5], 0.04, camo, 0.12), m);
  const T = new THREE.Group(); T.position.set(0, 0.88, 0.12); g.add(T); const tur = (x, y, z) => { let d = ell(x, y, z, 0, 0.12, 0, 0.66, 0.4, 0.74); d = smax(d, -y, 0.05); return smin(d, smax(ell(x, y, z, 0.2, 0.44, 0.12, 0.26, 0.14, 0.26), 0, 0.01), 0.05); }; mesh(T, solid(tur, [-0.8, -0.05, -0.85], [0.8, 0.68, 0.85], 0.036, camo, 0.12), m);
  const P = new THREE.Group(); P.position.set(0, 0.2, -0.6); T.add(P); const bm = std(new THREE.Color(...tone(0.8)), 0.6), dk = std(0x1b1c1a, 0.7); mesh(P, new THREE.SphereGeometry(0.17, 24, 18), bm); mesh(P, CY(0.075, 0.085, 1.25, 24), bm, 0, 0, -0.68, PI / 2); mesh(P, CY(0.105, 0.105, 0.2, 24), bm, 0, 0, -1.3, PI / 2); mesh(P, CY(0.062, 0.062, 0.012, 24), dk, 0, 0, -1.402, PI / 2);
  // tracks
  const rub = std(0x23241f, 0.85), hub = std(new THREE.Color(...tone(0.72)), 0.7); for (const s of [-1, 1]) { const sh = new THREE.Shape(); sh.absarc(-1.0, 0.36, 0.34, PI / 2, PI * 1.5); sh.absarc(1.0, 0.36, 0.34, -PI / 2, PI / 2); const tr = mesh(g, new THREE.ExtrudeGeometry(sh, { depth: 0.34, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 16 }), rub, s * 0.79 - 0.17, 0, 0, 0, PI / 2, 0); tr.position.z = 0; tr.position.x = s * 0.79 - 0.17;
    for (let i = 0; i < 5; i++) mesh(g, CY(0.24, 0.24, 0.4, 24), hub, s * 0.79, 0.36, -1 + i * 0.5, 0, 0, PI / 2); for (let i = 0; i < 24; i++) { mesh(g, B(0.38, 0.05, 0.05), rub, s * 0.79, 0.72, -1.05 + i * 0.091); } }
  // two round lamps make it look a bit friendly
  for (const s of [-1, 1]) { mesh(g, CY(0.1, 0.1, 0.06, 24), dk, s * 0.42, 0.75, -1.28, PI / 2); mesh(g, CY(0.08, 0.08, 0.07, 24), std(0xfff4c8, 0.2, { emissive: 0xffe08a, emissiveIntensity: 0.6 }), s * 0.42, 0.75, -1.285, PI / 2); }
  void side; g.userData.barrel = P; g.userData.turret = T; g.userData.tip = () => { g.updateMatrixWorld(true); return P.localToWorld(V(0, 0.09, -1.2)); }; return g;
}

export function makeTV(screen) { // an old TV on a crate, faces -z; `screen` is a material
  const g = new THREE.Group(), wood = std(0x8a5a2e, 0.75), dk = std(0x2a2320, 0.5); mesh(g, B(1.0, 0.62, 0.62), wood, 0, 0.31, 0); for (const y of [0.1, 0.31, 0.52]) mesh(g, B(1.03, 0.16, 0.65), std(0xa87440, 0.8), 0, y, 0); for (const x of [-0.45, 0.45]) mesh(g, B(0.1, 0.62, 0.68), wood, x, 0.31, 0);
  const b = (x, y, z) => box(x, y, z, 0, 1.06, 0.02, 0.56, 0.44, 0.28, 0.07); mesh(g, solid(b, [-0.6, 0.6, -0.32], [0.6, 1.52, 0.35], 0.03, null, 0.05), std(0xb5452a, 0.5, { vertexColors: true })); mesh(g, B(0.96, 0.74, 0.02), dk, 0, 1.07, -0.262);
  const s = mesh(g, PL(0.9, 0.68), screen, 0, 1.07, -0.2745, 0, PI, 0, false); s.receiveShadow = false; g.userData.screen = s; for (const a of [-0.45, 0.5]) mesh(g, CY(0.008, 0.008, 0.62, 8), std(0xd5dae2, 0.25, { metalness: 0.7 }), 0.27 * Math.sign(a), 1.75, 0.05, 0, 0, -a); return g;
}

export function makeCamera(R) { // a TV camera on a shoulder; lens to -z
  const g = new THREE.Group(), blk = std(0x1c1e25, 0.55), gr = std(0x5d6470, 0.4); mesh(g, B(0.13, 0.17, 0.34), blk); mesh(g, CY(0.055, 0.062, 0.16, 28), blk, 0, 0.01, -0.24, PI / 2); mesh(g, CY(0.045, 0.045, 0.01, 28), std(0x3a6ea8, 0.08, { metalness: 0.5 }), 0, 0.01, -0.323, PI / 2); mesh(g, B(0.03, 0.03, 0.2), gr, 0, 0.12, -0.02); mesh(g, B(0.05, 0.05, 0.12), blk, -0.09, 0.05, -0.1); const l = mesh(g, new THREE.SphereGeometry(0.014, 14, 10), new THREE.MeshBasicMaterial({ color: 0xff2a2a }), 0.04, 0.095, -0.17); g.userData.lamp = l;
  const [c, x] = canvas(256, 256); x.fillStyle = '#1f6fe8'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#fff'; x.font = '900 140px InterB, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('TV', 128, 138); for (const s of [-1, 1]) mesh(g, PL(0.13, 0.13), std(0xffffff, 0.6, { map: tex(c, R) }), s * 0.0665, 0, 0.05, 0, s * PI / 2, 0); return g;
}

export function headset(color, mic = false) { void mic; const g = new THREE.Group(); mesh(g, new THREE.TorusGeometry(0.108, 0.008, 8, 40, PI), std(color, 0.5), 0, 0.14, 0.012); for (const s of [-1, 1]) mesh(g, CY(0.034, 0.034, 0.03, 20), std(0x1c1e25, 0.6), s * 0.108, 0.13, 0.012, 0, 0, PI / 2); g.scale.setScalar(1.02); return g; }
