// Props for the fastest-goal short: a giant stopwatch, a scoreboard, a referee's whistle and his wristwatch.
import * as THREE from 'three';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const std = (color, roughness = 0.4, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });

// a stopwatch as tall as a house, standing on its edge and facing -z. set(seconds, done) redraws the dial (12 s per turn).
export function makeStopwatch(renderer, color, R = 2) {
  const g = new THREE.Group(), body = new THREE.Group(); body.position.y = R + 0.22; body.rotation.y = Math.PI; g.add(body);
  const metal = std(color, 0.28, { metalness: 0.35 }), add = (geo, m, x = 0, y = 0, z = 0, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.rotation.z = rz; o.castShadow = o.receiveShadow = true; body.add(o); return o; };
  add(new THREE.CylinderGeometry(R, R, 0.5, 72), metal, 0, 0, 0, Math.PI / 2);
  add(new THREE.TorusGeometry(R, 0.24, 24, 90), metal, 0, 0, 0.14);
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.55, 24), std(0xd8dde4, 0.3, { metalness: 0.5 }), 0, R + 0.4, 0);
  add(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 28), metal, 0, R + 0.78, 0);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.17, 0.17, 0.6, 20), metal, s * Math.sin(0.72) * (R + 0.35), Math.cos(0.72) * (R + 0.35), 0, 0, -s * 0.72);
  const [c, x] = canvas(1024, 1024), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const face = new THREE.Mesh(new THREE.CircleGeometry(R - 0.12, 72), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.22 })); face.position.z = 0.27; body.add(face);
  const hex = `#${new THREE.Color(color).getHexString()}`;
  g.userData.set = (s, done) => {
    x.fillStyle = '#fbfaf5'; x.fillRect(0, 0, 1024, 1024); x.save(); x.translate(512, 512);
    const a = (s / 12) * Math.PI * 2 - Math.PI / 2;
    x.fillStyle = hex; x.globalAlpha = 0.85; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 400, -Math.PI / 2, a); x.fill(); x.globalAlpha = 1;
    for (let i = 0; i < 60; i++) { const q = i / 60 * Math.PI * 2, big = i % 5 === 0; x.strokeStyle = '#14161c'; x.lineWidth = big ? 16 : 6; x.beginPath(); x.moveTo(Math.sin(q) * 498, -Math.cos(q) * 498); x.lineTo(Math.sin(q) * (big ? 440 : 466), -Math.cos(q) * (big ? 440 : 466)); x.stroke(); }
    x.fillStyle = '#14161c'; x.font = '900 84px InterB, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) { const q = i / 12 * Math.PI * 2; x.fillText(String(i), Math.sin(q) * 378, -Math.cos(q) * 378 + 6); }
    x.strokeStyle = '#d3132a'; x.lineCap = 'round'; x.lineWidth = 20; x.beginPath(); x.moveTo(-Math.cos(a) * 70, -Math.sin(a) * 70); x.lineTo(Math.cos(a) * 420, Math.sin(a) * 420); x.stroke();
    x.fillStyle = '#14161c'; x.beginPath(); x.arc(0, 0, 34, 0, 7); x.fill();
    x.fillStyle = done ? '#14161c' : '#ffffff'; x.strokeStyle = '#14161c'; x.lineWidth = 12; x.beginPath(); x.roundRect(-190, 110, 380, 150, 40); x.fill(); x.stroke();
    x.fillStyle = done ? '#ffd60a' : '#14161c'; x.font = '900 118px InterB, sans-serif'; x.fillText(s.toFixed(s >= 10 ? 1 : 2), 0, 192);
    x.restore(); t.needsUpdate = true;
  };
  g.userData.set(0, false);
  return g;
}

// a stadium scoreboard on two legs, facing -z
export function makeScoreboard(renderer) {
  const g = new THREE.Group(), W = 5.4, H = 3.1, [c, x] = canvas(1536, 882);
  x.fillStyle = '#0c1018'; x.fillRect(0, 0, 1536, 882); x.textBaseline = 'middle';
  x.fillStyle = '#ff5a3c'; x.font = '900 92px InterB, sans-serif'; x.textAlign = 'center'; x.fillText('FULL TIME', 768, 96);
  x.strokeStyle = '#2c3646'; x.lineWidth = 6; x.beginPath(); x.moveTo(60, 176); x.lineTo(1476, 176); x.moveTo(60, 530); x.lineTo(1476, 530); x.stroke();
  for (const [name, y] of [['ADELAIDE CITY', 356], ['SYDNEY UNITED', 706]]) { x.fillStyle = '#ffffff'; x.font = '900 112px InterB, sans-serif'; x.textAlign = 'left'; x.fillText(name, 70, y); x.fillStyle = '#ffd60a'; x.font = '900 300px InterB, sans-serif'; x.textAlign = 'center'; x.fillText('2', 1330, y + 6); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, H + 0.3, 0.35), std(0x2f7fe0, 0.45)); frame.position.y = 2.2 + H / 2; frame.castShadow = true; g.add(frame);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.75 })); face.rotation.y = Math.PI; face.position.set(0, 2.2 + H / 2, -0.19); g.add(face);
  for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 4.3, 16), std(0xd8dde4, 0.4, { metalness: 0.4 })); l.position.set(s * W * 0.36, 0.1, 0); l.castShadow = true; g.add(l); }
  return g;
}

export function makeWhistle() { // about 5 cm long; the mouthpiece points to +z (into his mouth)
  const g = new THREE.Group(), m = std(0xffd21f, 0.3), b = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.017, 24), m); b.rotation.z = Math.PI / 2; b.position.set(0, -0.004, -0.026); g.add(b);
  const p = new THREE.Mesh(new THREE.BoxGeometry(0.0145, 0.009, 0.034), m); p.position.set(0, 0.006, -0.008); g.add(p);
  const h = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.002, 0.008), std(0x222222, 0.6)); h.position.set(0, 0.0112, -0.012); g.add(h);
  for (const o of [b, p]) o.castShadow = true;
  return g;
}
export function makeWristwatch() {
  const g = new THREE.Group(), s = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0085, 12, 30), std(0x1d1f26, 0.5)); s.scale.z = 1.9; s.rotation.x = Math.PI / 2; g.add(s);
  const d = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.012, 28), std(0xffd21f, 0.3, { metalness: 0.3 })); d.rotation.x = Math.PI / 2; d.position.z = 0.043; g.add(d);
  const f = new THREE.Mesh(new THREE.CircleGeometry(0.022, 26), std(0xffffff, 0.3, { emissive: 0x555555 })); f.position.z = 0.0495; g.add(f);
  for (const [w, h, a] of [[0.003, 0.016, 0.5], [0.0022, 0.02, -1.1]]) { const n = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std(0x111111)); n.geometry.translate(0, h / 2, 0); n.rotation.z = a; n.position.z = 0.0502; g.add(n); }
  return g;
}
