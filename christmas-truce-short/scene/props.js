// Props for the Christmas truce short: the general's office, a lantern and a pair of scissors.
import * as THREE from 'three';
import { rng } from '/soccer-short/scene/world.js';

const std = (color, roughness = 0.7, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const tex = (c, r) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = r.capabilities.getMaxAnisotropy(); return t; };

// a room far away from the field; the general stands behind the desk and looks towards -z
export function makeOffice(renderer) {
  const Z = 330, g = new THREE.Group(); g.position.set(0, 0, Z); const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, sh = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = sh; o.receiveShadow = true; g.add(o); return o; };
  const [wc, wx] = canvas(1024, 1024); wx.fillStyle = '#28503f'; wx.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 16; i++) { wx.fillStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.1)'; wx.fillRect(i * 64, 0, 64, 1024); wx.fillStyle = 'rgba(224,190,110,0.35)'; for (let j = 0; j < 12; j++) { wx.save(); wx.translate(i * 64 + 32, j * 88 + (i % 2) * 44); wx.rotate(Math.PI / 4); wx.fillRect(-8, -8, 16, 16); wx.restore(); } }
  add(new THREE.PlaneGeometry(9, 5), std(0xffffff, 0.95, { map: tex(wc, renderer) }), 0, 2.5, 1.7, 0, Math.PI, 0, false); add(new THREE.PlaneGeometry(9, 9), std(0x5a3a24, 0.7), 0, 0, 0, -Math.PI / 2, 0, 0, false); add(new THREE.BoxGeometry(9, 0.95, 0.06), std(0x4a2c1a, 0.6), 0, 0.47, 1.66);
  // a map on the wall, with two wiggly lines facing each other
  const [mc, mx] = canvas(1024, 760), r = rng(3); mx.fillStyle = '#e9d9b0'; mx.fillRect(0, 0, 1024, 760); for (let i = 0; i < 60; i++) { mx.fillStyle = `rgba(${r() < 0.5 ? '120,150,90' : '170,130,70'},0.16)`; mx.beginPath(); mx.ellipse(r() * 1024, r() * 760, 30 + r() * 90, 20 + r() * 60, r() * 3, 0, 7); mx.fill(); } mx.strokeStyle = '#6f9cc0'; mx.lineWidth = 12; mx.beginPath(); mx.moveTo(0, 520); mx.bezierCurveTo(300, 420, 420, 700, 1024, 560); mx.stroke();
  for (const [col, dy] of [['#b5231c', -34], ['#24508c', 34]]) { mx.strokeStyle = col; mx.lineWidth = 14; mx.beginPath(); for (let i = 0; i <= 40; i++) { const x = 300 + 260 * (i / 40) + 40 * Math.sin(i * 0.5) + dy, y = i * 19; i ? mx.lineTo(x, y) : mx.moveTo(x, y); } mx.stroke(); } mx.strokeStyle = 'rgba(70,45,20,0.35)'; mx.lineWidth = 3; for (let i = 1; i < 6; i++) { mx.beginPath(); mx.moveTo(i * 170, 0); mx.lineTo(i * 170, 760); mx.stroke(); }
  add(new THREE.PlaneGeometry(1.75, 1.3), std(0xffffff, 0.9, { map: tex(mc, renderer) }), 0.72, 2.12, 1.66, 0, Math.PI, 0, false); add(new THREE.BoxGeometry(1.87, 1.42, 0.03), std(0x8a5a2c, 0.5), 0.72, 2.12, 1.68, 0, 0, 0, false);
  add(new THREE.PlaneGeometry(1.0, 1.7), new THREE.MeshBasicMaterial({ color: 0xdfeaf6 }), -1.12, 2.0, 1.66, 0, Math.PI, 0, false); const fr = std(0xe9e2d2, 0.6); for (const [w, h, x, y] of [[0.07, 1.8, -1.65, 2], [0.07, 1.8, -0.59, 2], [0.05, 1.7, -1.12, 2], [1.13, 0.07, -1.12, 2.87], [1.13, 0.09, -1.12, 1.13], [1.0, 0.05, -1.12, 2.15]]) add(new THREE.BoxGeometry(w, h, 0.05), fr, x, y, 1.64, 0, 0, 0, false); // a snowy window
  // desk and what is on it
  const wood = std(0x5c3319, 0.42), brass = std(0xd9a441, 0.3, { metalness: 0.5 }), black = std(0x15130f, 0.35); add(new THREE.BoxGeometry(2.3, 0.07, 0.95), wood, 0, 0.93, -0.12); for (const x of [-0.85, 0.85]) add(new THREE.BoxGeometry(0.55, 0.9, 0.85), wood, x, 0.45, -0.1);
  const J = [], thing = (x, z, f) => { const t = new THREE.Group(); t.position.set(x, 0.965, z); g.add(t); const a = (geo, m, px, py, pz, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.rotation.set(rx, 0, rz); o.castShadow = o.receiveShadow = true; t.add(o); return o; }; f(a); J.push([t, x, z]); return t; };
  thing(-0.3, -0.36, (a) => { a(new THREE.CylinderGeometry(0.075, 0.09, 0.035, 24), black, 0, 0.018, 0); a(new THREE.CylinderGeometry(0.014, 0.018, 0.24, 14), black, 0, 0.15, 0); const c = a(new THREE.ConeGeometry(0.045, 0.07, 20, 1, true), black, 0, 0.29, -0.04, Math.PI / 2); c.material.side = THREE.DoubleSide; a(new THREE.SphereGeometry(0.03, 16, 12), black, 0, 0.28, 0); a(new THREE.CylinderGeometry(0.02, 0.026, 0.15, 14), black, 0.075, 0.2, 0, 0, 0.1); a(new THREE.TorusGeometry(0.02, 0.005, 8, 16), brass, 0.045, 0.245, 0); }); // a candlestick telephone
  thing(0.36, -0.38, (a) => { a(new THREE.CylinderGeometry(0.05, 0.065, 0.02, 20), brass, 0, 0.01, 0); a(new THREE.CylinderGeometry(0.012, 0.014, 0.12, 12), brass, 0, 0.07, 0); a(new THREE.CylinderGeometry(0.016, 0.016, 0.1, 12), std(0xf6eeda, 0.6), 0, 0.18, 0); a(new THREE.SphereGeometry(0.012, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd98a }), 0, 0.245, 0).scale.y = 2; });
  thing(0.02, -0.2, (a) => { for (let i = 0; i < 4; i++) a(new THREE.BoxGeometry(0.21, 0.004, 0.29), std([0xf4ecd8, 0xefe2c4, 0xf8f2e2, 0xe9dcc0][i], 0.9), 0.02 * i, 0.003 + 0.005 * i, 0.01 * i).rotation.y = 0.12 * i - 0.2; }); thing(0.14, -0.44, (a) => { a(new THREE.CylinderGeometry(0.032, 0.036, 0.05, 16), std(0x1a2a5a, 0.15), 0, 0.025, 0); a(new THREE.ConeGeometry(0.02, 0.2, 8), std(0xf4f0ea, 0.8), 0.02, 0.13, 0, 0, -0.5); });
  // everything jumps when he hits the desk
  const shakeIt = (u) => J.forEach(([t, x, z], i) => { const k = u > 0 ? Math.max(0, Math.sin(Math.min(1, u / (0.26 + 0.03 * i)) * Math.PI)) : 0, k2 = u > 0.3 ? Math.max(0, Math.sin(Math.min(1, (u - 0.3) / 0.15) * Math.PI)) * 0.25 : 0; t.position.y = 0.965 + (0.13 + 0.03 * i) * (k + k2); t.rotation.set(0.25 * k * (i % 2 ? 1 : -1), 0.3 * k, 0.2 * k); });
  return { group: g, z: Z, shakeIt };
}

export function makeLantern(glow) {
  const g = new THREE.Group(), iron = std(0x2a2623, 0.5, { metalness: 0.4 }), a = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = true; g.add(o); return o; };
  a(new THREE.CylinderGeometry(0.075, 0.085, 0.04, 20), iron, 0.02); a(new THREE.CylinderGeometry(0.055, 0.065, 0.16, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffa040, emissiveIntensity: 1.4, transparent: true, opacity: 0.75 }), 0.12); a(new THREE.ConeGeometry(0.085, 0.07, 20), iron, 0.235); const t = a(new THREE.TorusGeometry(0.05, 0.005, 8, 24), iron, 0.3); t.castShadow = false; for (let i = 0; i < 4; i++) { const b = a(new THREE.CylinderGeometry(0.004, 0.004, 0.17, 6), iron, 0.12); b.position.x = 0.068 * Math.cos(i * 1.57 + 0.78); b.position.z = 0.068 * Math.sin(i * 1.57 + 0.78); }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true, opacity: 0.8 })); s.position.y = 0.13; s.scale.setScalar(0.95); g.add(s); return g;
}

export function makeScissors() { // held in the fist, blades pointing away from the arm
  const g = new THREE.Group(), steel = std(0xd9dee6, 0.22, { metalness: 0.6 }), halves = [-1, 1].map((s) => { const h = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.17, 0.005), steel); b.position.set(0, -0.085, 0.003 * s); h.add(b); const r = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.005, 8, 20), steel); r.position.set(0.014 * s, 0.055, 0); h.add(r); const l = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.05, 0.005), steel); l.position.set(0.004 * s, 0.022, 0); h.add(l); for (const o of [b, r, l]) o.castShadow = true; g.add(h); return h; });
  g.userData.open = (a) => { halves[0].rotation.z = a * 0.6; halves[1].rotation.z = -a * 0.6; }; g.userData.open(0.4); return g;
}
