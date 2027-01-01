// The places in the fog story: a football ground in 1937, the way in to the dressing rooms, the dressing room with the big bath, and the statue.
// They are illustrations, not exact copies of the real places. Everybody faces -z at yaw 0; cameras usually stand at -z, so screen right is -x.
import * as THREE from 'three';
import { rng } from '/soccer-short/scene/world.js';
import { makeSummer, PITCH } from '/fastest-goal-short/scene/summer.js';
import { std, canvas, tex, mesh, B, CY, PL, foam, glowTex } from './props.js';

const { sin, cos, PI, floor } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const GZ = PITCH, FOG = 0xc9d2d8;
function stage(env, { key = [0xffe6c4, 3], fill = [0xcfe0ff, 0.7], hemi = [0xe6ecff, 0x9a8a78, 1.1], envI = 0.35, bg = 0x000000, fog = null }) {
  const S = new THREE.Scene(); S.environment = env; S.environmentIntensity = envI; S.background = new THREE.Color(bg); if (fog) S.fog = new THREE.FogExp2(...fog);
  const k = new THREE.DirectionalLight(...key), f = new THREE.DirectionalLight(...fill); k.castShadow = true; k.shadow.mapSize.set(2560, 2560); k.shadow.bias = -0.0003; S.add(k, k.target, f, f.target, new THREE.HemisphereLight(...hemi));
  S.userData.focus = (x, y, z, r = 1.5, dir = [-0.5, 0.75, -0.65], fd = [0.8, 0.3, -0.5]) => { k.target.position.set(x, y, z); k.position.set(x, y, z).addScaledVector(V(...dir).normalize(), r * 3 + 8); k.target.updateMatrixWorld(); f.target.position.set(x, y, z); f.position.set(x, y, z).addScaledVector(V(...fd), 10); f.target.updateMatrixWorld(); const c = k.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 0.5; c.far = r * 6 + 22; c.updateProjectionMatrix(); k.shadow.normalBias = 0.002 + r * 0.0014; };
  return S;
}
const brick = (R, a, b, rep, seed = 3) => { const [c, x] = canvas(512, 512), r = rng(seed); x.fillStyle = '#b9ab98'; x.fillRect(0, 0, 512, 512); for (let j = 0; j < 16; j++) for (let i = -1; i < 8; i++) { const k = 0.82 + 0.32 * r(), q = r() < 0.2 ? b : a; x.fillStyle = `rgb(${q.map((v) => Math.min(255, v * k))})`; x.fillRect(i * 64 + (j % 2) * 32 + 2, j * 32 + 2, 60, 28); } return tex(c, R, rep); };

// ================================================================= the ground. Sam's goal line is at z = 105, the other one at z = 0
export function makeGround(renderer, env) {
  const N = makeSummer(renderer), S = N.S; S.environment = env; S.environmentIntensity = 0.42; S.background = new THREE.Color(FOG); S.fog = new THREE.FogExp2(FOG, 0.08); N.sky.visible = false;
  for (const o of [...N.boards, ...N.towers.map((t) => t.g)]) o.visible = false; N.setFlags(0, 0.05); // no floodlights in 1937
  for (const f of N.flags) f.children[1].visible = false; const pennants = N.flags.map((f) => { const g = new THREE.Shape(); g.moveTo(0, 0); g.lineTo(0, 0.34); g.lineTo(-0.5, 0.17); const m = new THREE.Mesh(new THREE.ShapeGeometry(g), std(0xcf1a2b, 0.8, { side: THREE.DoubleSide })); m.position.y = 1.12; f.add(m); return m; }); void pennants;
  N.grass.material.color.set(0x7c9070); N.lights[0].color.set(0xfff2dc); N.lights[0].intensity = 1.9; N.lights[0].userData.dir.set(-0.42, 0.8, -0.55).normalize(); N.lights[1].intensity = 0.7; N.lights[1].userData.dir.set(0.6, 0.4, -0.6).normalize(); N.lights[2].intensity = 0.4;
  S.traverse((o) => { if (o.isHemisphereLight) { o.color.set(0xe6edf5); o.groundColor.set(0x8b957c); o.intensity = 1.7; } });
  // standing terraces full of coats and caps instead of coloured seats
  const cols = [0x4b4038, 0x6b5a48, 0x34343c, 0x8a7860, 0x2c3542, 0x5d4a3a, 0x7c7468, 0x3d4a3f, 0x9a2430, 0x2b4f94], r = rng(9), c = new THREE.Color(), crowd = [];
  for (const [k, g] of Object.entries(N.stands)) {
    const [steps, seats, people, front, back, roof, fascia, strip, ...posts] = g.children; seats.visible = strip.visible = false; crowd.push(people); steps.material = std(0x8a8880, 0.95); front.material = std(0xe9e4d6, 0.8); back.material = std(0x6d5546, 0.9);
    for (let i = 0; i < people.count; i++) people.setColorAt(i, c.set(cols[floor(r() ** 1.35 * cols.length)]).multiplyScalar(0.85 + r() * 0.35)); people.instanceColor.needsUpdate = true;
    if (k !== 'left') { roof.visible = fascia.visible = false; for (const p of posts) p.visible = false; back.scale.y = 0.72; back.position.y *= 0.72; } else { roof.material = std(0x5f6b66, 0.8, { side: THREE.DoubleSide }); fascia.material = std(0xe9e4d6, 0.8); }
  }
  // the muddy goalmouths of winter
  const [mc, mx] = canvas(512, 256), q = rng(4); for (let i = 0; i < 900; i++) { const a = q() * 6.283, d = q() ** 0.7; mx.fillStyle = `rgba(${floor(96 + 40 * q())},${floor(74 + 30 * q())},${floor(48 + 20 * q())},${0.05 + 0.09 * q()})`; mx.beginPath(); mx.ellipse(256 + cos(a) * d * 190, 128 + sin(a) * d * 84, 8 + q() * 30, 5 + q() * 14, q() * 3, 0, 7); mx.fill(); }
  const mt = new THREE.CanvasTexture(mc); mt.colorSpace = THREE.SRGBColorSpace; for (const z of [1.6, GZ - 1.6]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), new THREE.MeshStandardMaterial({ map: mt, transparent: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false })); m.rotation.x = -PI / 2; m.position.set(0, 0.006, z); m.receiveShadow = true; S.add(m); }
  // the way in: a brick wall with a warm doorway, only there when a shot needs it. The door faces -z at z = 0 of the group
  const T = new THREE.Group(); T.visible = false; S.add(T); const bm = std(0xffffff, 0.9, { map: brick(renderer, [158, 78, 58], [120, 58, 46], [3, 2.4]) }), wood = std(0x2f5d43, 0.6), warm = new THREE.MeshBasicMaterial({ color: 0xffcf80, fog: false, toneMapped: false, side: THREE.DoubleSide });
  for (const s of [-1, 1]) mesh(T, B(3.4, 3.7, 0.4), bm, s * 2.75, 1.85, 0); { const g = B(2.1, 1.25, 0.4), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.1 / 3.4, uv.getY(i) * 1.25 / 3.7); mesh(T, g, bm, 0, 3.08, 0); } /* same size of bricks above the door */ mesh(T, B(9.2, 0.18, 0.6), std(0xe9e4d6, 0.8), 0, 3.79, 0); mesh(T, PL(4.4, 3.6), warm, 0, 1.6, 2.4, 0, PI, 0, false);
  for (const s of [-1, 1]) mesh(T, B(0.12, 2.5, 0.5), std(0xe9e4d6, 0.7), s * 1.08, 1.25, -0.02); mesh(T, B(2.28, 0.14, 0.5), std(0xe9e4d6, 0.7), 0, 2.5, -0.02);
  const [sc, sx] = canvas(1024, 200); sx.fillStyle = '#16314f'; sx.fillRect(0, 0, 1024, 200); sx.strokeStyle = '#fff'; sx.lineWidth = 10; sx.strokeRect(16, 16, 992, 168); sx.fillStyle = '#fff'; sx.font = '900 104px InterB, sans-serif'; sx.textAlign = 'center'; sx.textBaseline = 'middle'; sx.fillText('DRESSING ROOMS', 512, 108, 930); mesh(T, B(2.6, 0.5, 0.06), [wood, wood, wood, wood, wood, std(0xffffff, 0.5, { map: tex(sc, renderer) })], 0, 2.93, -0.24);
  const doors = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 1.03, 0, 0.05); T.add(p); mesh(p, B(1.03, 2.42, 0.07), wood, -s * 0.515, 1.21, 0); for (const y of [0.62, 1.75]) mesh(p, B(0.74, y > 1 ? 0.95 : 0.85, 0.03), std(0x3a7253, 0.6), -s * 0.515, y, -0.045); mesh(p, new THREE.SphereGeometry(0.035, 14, 10), std(0xe0b050, 0.3, { metalness: 0.6 }), -s * 0.93, 1.1, -0.07); return p; });
  T.userData.open = (k) => doors.forEach((p, i) => { p.rotation.y = (i ? 1 : -1) * 1.9 * k; }); const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('255,226,160', '255,190,100'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false, opacity: 0.5 })); glow.scale.setScalar(6); glow.position.set(0, 1.4, 2.3); // behind everybody who walks in
  T.add(glow); T.userData.glow = glow;
  return { ...N, crowd, tunnel: T, dens: (d, col = FOG) => { S.fog.density = d; S.fog.color.set(col); S.background.set(col); } };
}

// ================================================================= the dressing room. Back wall at z = 2.6, side walls at x = -3 and 3; the bath is on the screen's right (-x)
export function makeRoom(env, R) {
  const S = stage(env, { key: [0xfff0da, 2.5], fill: [0xbfd8ff, 0.7], hemi: [0xf4f0ea, 0x8a7a66, 1.15], bg: 0x3a4640 }), g = new THREE.Group(); S.add(g); const r = rng(15);
  const [fc, fx] = canvas(1024, 1024); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const k = 0.93 + 0.1 * r(), a = (i + j) % 2 ? [222, 214, 198] : [150, 60, 52]; fx.fillStyle = `rgb(${a.map((v) => v * k)})`; fx.fillRect(i * 128, j * 128, 128, 128); fx.strokeStyle = 'rgba(80,70,60,0.6)'; fx.lineWidth = 4; fx.strokeRect(i * 128, j * 128, 128, 128); }
  mesh(g, PL(14, 12), std(0xffffff, 0.35, { map: tex(fc, R, [4.4, 3.8]) }), 0, 0, -1, -PI / 2);
  const [wc, wx] = canvas(1024, 1024); wx.fillStyle = '#d8d3c4'; wx.fillRect(0, 0, 1024, 1024); for (let j = 0; j < 16; j++) for (let i = -1; i < 9; i++) { const k = 0.95 + 0.08 * r(); wx.fillStyle = j > 11 ? `rgb(${[42 * k, 96 * k, 76 * k]})` : j === 11 ? '#16342a' : `rgb(${[246 * k, 240 * k, 226 * k]})`; wx.fillRect(i * 128 + (j % 2) * 64 + 2, j * 64 + 2, 124, 60); } const wall = std(0xffffff, 0.3, { map: tex(wc, R, [3, 1]) });
  mesh(g, PL(10, 3.2), wall, 0, 1.6, 2.6, 0, PI); for (const s of [-1, 1]) mesh(g, PL(12, 3.2), wall, s * 3, 1.6, -1, 0, -s * PI / 2, 0, false); mesh(g, PL(12, 12), std(0xe9e6de, 0.9), 0, 3.2, -1, PI / 2, 0, 0, false);
  const wood = std(0x9a6a3c, 0.5), iron = std(0x23262b, 0.45, { metalness: 0.4 }), white = std(0xf7f5ee, 0.22);
  // pegs with red shirts, white shorts, a bench and boots along the back wall
  const shirtGeo = (() => { const s = new THREE.Shape(); s.moveTo(-0.16, 0); s.lineTo(0.16, 0); s.lineTo(0.165, 0.36); s.lineTo(0.215, 0.06); s.lineTo(0.29, 0.08); s.lineTo(0.2, 0.52); s.lineTo(0.07, 0.565); s.quadraticCurveTo(0, 0.5, -0.07, 0.565); s.lineTo(-0.2, 0.52); s.lineTo(-0.29, 0.08); s.lineTo(-0.215, 0.06); s.lineTo(-0.165, 0.36); s.lineTo(-0.16, 0); return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.014, bevelSegments: 3 }); })();
  mesh(g, B(5.9, 0.14, 0.05), wood, 0, 1.86, 2.55); for (let i = 0; i < 7; i++) { const x = 2.55 - i * 0.62; if (x < -1.0) break; mesh(g, CY(0.012, 0.012, 0.1, 10), iron, x, 1.86, 2.49, PI / 2); const m = mesh(g, shirtGeo, std([0xcf1a2b, 0xcf1a2b, 0xd8232f][i % 3], 0.85), x, 1.27, 2.44, 0, 0, 0.05 * sin(i * 2.1)); mesh(g, B(0.07, 0.05, 0.05), std(0xf6f2e8, 0.8), x, 1.82, 2.44); void m; }
  mesh(g, B(4.1, 0.06, 0.42), wood, 0.95, 0.46, 2.3); for (const x of [2.8, 0.95, -0.95]) mesh(g, B(0.07, 0.44, 0.36), wood, x, 0.22, 2.3); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) mesh(g, new THREE.CapsuleGeometry(0.038, 0.17, 6, 12), std(0x3a2417, 0.6), 2.5 - i * 0.78 + s * 0.06, 0.05, 2.18, PI / 2);
  // the big bath: tiled sides, soapy water, taps, foam
  const tub = new THREE.Group(); tub.position.set(-2.0, 0, 1.45); g.add(tub); const tile = (() => { const [c, x] = canvas(512, 256); x.fillStyle = '#c4d8d6'; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) { const k = 0.95 + 0.07 * r(); x.fillStyle = `rgb(${[245 * k, 250 * k, 248 * k]})`; x.fillRect(i * 32 + 1.5, j * 32 + 1.5, 29, 29); } return std(0xffffff, 0.2, { map: tex(c, R, [1, 1]) }); })();
  mesh(tub, B(2.1, 0.72, 0.14), tile, 0, 0.36, -0.95); mesh(tub, B(0.14, 0.72, 1.9), tile, 1.0, 0.36, 0); mesh(tub, B(2.24, 0.06, 0.24), white, 0, 0.74, -0.95); mesh(tub, B(0.24, 0.06, 2.0), white, 1.0, 0.74, 0); mesh(tub, PL(2, 1.9), std(0x9fd6d8, 0.12, { emissive: 0x2c5a60, emissiveIntensity: 0.25 }), 0, 0.6, 0, -PI / 2); const fo = foam(90, 6, 0.86, 0.8, 0.6, 0.12); tub.add(fo);
  for (const x of [-0.35, 0.1]) { mesh(tub, CY(0.022, 0.022, 0.5, 14), std(0xd9b45a, 0.25, { metalness: 0.7 }), x, 1.12, 1.08); mesh(tub, CY(0.02, 0.026, 0.2, 14), std(0xd9b45a, 0.25, { metalness: 0.7 }), x, 1.34, 0.99, PI / 2 - 0.5); }
  for (const x of [-1.3, 1.3]) { mesh(g, CY(0.008, 0.008, 0.6, 8), iron, x, 2.9, 0.7); mesh(g, CY(0.05, 0.24, 0.14, 28), std(0x2a5a46, 0.4, { side: THREE.DoubleSide }), x, 2.56, 0.7); mesh(g, new THREE.SphereGeometry(0.075, 18, 14), new THREE.MeshBasicMaterial({ color: 0xfff3cf }), x, 2.5, 0.7, 0, 0, 0, false); }
  return { S };
}

// ================================================================= the statue, today: a plinth in front of the brick stadium. The figure stands at y = PH
export const PH = 1.35, SK = 1.3;
export function makePlaza(env, R) {
  const S = stage(env, { key: [0xfff0d2, 2.9], fill: [0xcfe0ff, 0.8], hemi: [0xdcecff, 0x9a948a, 1.25], envI: 0.6, bg: 0xbcd6ea, fog: [0xbcd6ea, 0.006] }), g = new THREE.Group(); S.add(g); const r = rng(21);
  const [pc, px] = canvas(1024, 1024); px.fillStyle = '#8d8a84'; px.fillRect(0, 0, 1024, 1024); for (let j = 0; j < 8; j++) for (let i = -1; i < 5; i++) { const k = 0.9 + 0.16 * r(); px.fillStyle = `rgb(${[196 * k, 190 * k, 180 * k]})`; px.fillRect(i * 256 + (j % 2) * 128 + 3, j * 128 + 3, 250, 122); } mesh(g, PL(60, 40), std(0xffffff, 0.8, { map: tex(pc, R, [15, 10]) }), 0, 0, 0, -PI / 2);
  const red = std(0xcf1a2b, 0.5), white = std(0xf4f2ec, 0.6), bm = std(0xffffff, 0.9, { map: brick(R, [170, 84, 62], [140, 66, 50], [14, 4], 8) }); mesh(g, B(40, 6.4, 0.6), bm, 0, 3.2, 8); mesh(g, B(40, 0.5, 0.8), white, 0, 6.6, 8); mesh(g, B(40, 2.4, 0.5), red, 0, 8.0, 8.2);
  for (const x of [-9, -3, 3, 9]) { mesh(g, B(2.6, 3.0, 0.1), std(0x9c1420, 0.5), x, 1.5, 7.66); for (let i = -2; i <= 2; i++) mesh(g, B(0.05, 2.9, 0.04), std(0x6e0e17, 0.5), x + i * 0.52, 1.5, 7.6); mesh(g, B(2.9, 0.22, 0.2), white, x, 3.1, 7.62); }
  for (const x of [-6, 0, 6]) mesh(g, B(0.5, 6.4, 0.3), white, x, 3.2, 7.62);
  // plinth with a plaque
  const st = std(0xb9b2a4, 0.75), st2 = std(0xa39c8e, 0.8); mesh(g, B(2.5, 0.16, 2.1), st2, 0, 0.08, 0); mesh(g, B(2.1, 0.16, 1.75), st, 0, 0.24, 0); mesh(g, B(1.75, PH - 0.42, 1.4), st, 0, 0.3 + (PH - 0.42) / 2, 0); mesh(g, B(1.95, 0.12, 1.6), st2, 0, PH - 0.06, 0);
  const [c, x] = canvas(1024, 420); x.fillStyle = '#5b3d1f'; x.fillRect(0, 0, 1024, 420); x.strokeStyle = '#f1cf8c'; x.lineWidth = 14; x.strokeRect(22, 22, 980, 376); x.fillStyle = '#ffe2a6'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 150px InterB, sans-serif'; x.fillText('SAM', 512, 130); x.fillText('BARTRAM', 512, 290); mesh(g, B(1.3, 0.54, 0.04), [st, st, st, st, st, std(0xffffff, 0.4, { map: tex(c, R), metalness: 0.2 })], 0, 0.76, -0.72);
  // two bare winter trees and some clouds
  for (const [x0, z0, k] of [[5.2, 4.2, 1], [-5.0, 4.6, 1.15]]) { const T = new THREE.Group(); T.position.set(x0, 0, z0); T.scale.setScalar(k); g.add(T); const bark = std(0x6b5444, 0.9), limb = (p, q, a, b, d) => { const m = mesh(T, CY(b, a, p.distanceTo(q), 8), bark); m.position.copy(p).lerp(q, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), q.clone().sub(p).normalize()); if (d > 0) for (let i = 0; i < 3; i++) limb(q, q.clone().add(V((r() - 0.5) * 1.5 * (0.5 + d * 0.25), (0.45 + r() * 0.5) * (0.5 + d * 0.28), (r() - 0.5) * 1.5 * (0.5 + d * 0.25))), b, b * 0.55, d - 1); }; limb(V(), V(0, 1.9, 0), 0.14, 0.1, 4); }
  return { S };
}
void cos;
