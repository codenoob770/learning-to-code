// A small stadium on a wild, wet night: floodlights, empty seats, wet grass, rain, a whipping corner flag...
// and a life-size Statue of Liberty. Goal lines at z = 0 and z = PITCH (metres). The wind blows toward -z.
import * as THREE from 'three';
import { rng } from '/soccer-short/scene/world.js';
import { polygonize, smin, smax, ell, cone, box, ao } from '/soccer-short/scene/athlete.js';

export const PITCH = 101.51;                 // so a kick from the six-yard line travels 96.01 m
const { sin, cos, PI, min, max, abs, hypot, floor } = Math;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const srgb = (c, r) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (r) t.anisotropy = r.capabilities.getMaxAnisotropy(); return t; };

// ---------------------------------------------------------------- grass
const GRASS_TINT = 0x84aa66;
const F = { x0: -41, x1: 41, z0: -9, z1: PITCH + 9 };
const stripe = (z) => (((floor(z / 5.5) % 2) + 2) % 2 === 0);
function lines(line, arc, dot) { // every pitch marking, for the texture and for painting the 3D blades
  const P = PITCH;
  line([[-34, 0], [34, 0], [34, P], [-34, P], [-34, 0], [34, 0]]); line([[-34, P / 2], [34, P / 2]]);
  arc(0, P / 2, 9.15, 0, 2 * PI); dot(0, P / 2);
  const a = Math.acos(5.5 / 9.15);
  for (const [o, d] of [[0, 1], [P, -1]]) {
    line([[-20.16, o], [-20.16, o + d * 16.5], [20.16, o + d * 16.5], [20.16, o]]);
    line([[-9.16, o], [-9.16, o + d * 5.5], [9.16, o + d * 5.5], [9.16, o]]);
    arc(0, o + d * 11, 9.15, d * PI / 2 - a, d * PI / 2 + a); dot(0, o + d * 11);
    for (const s of [-34, 34]) arc(s, o, 1, 0, 2 * PI);
  }
}
let PAINT = null;
function grassTexture(renderer) {
  const px = 48, W = Math.round((F.x1 - F.x0) * px), H = Math.round((F.z1 - F.z0) * px), [c, x] = canvas(W, H), r = rng(3);
  const X = (v) => (v - F.x0) * px, Z = (v) => (v - F.z0) * px;
  for (let i = -2; i < 21; i++) { x.fillStyle = stripe(i * 5.5 + 1) ? '#3f9138' : '#52a946'; x.fillRect(0, Z(i * 5.5), W, 5.5 * px + 1); }
  for (let i = 0; i < 1500; i++) { x.fillStyle = `rgba(${r() < 0.55 ? '18,52,18' : '120,170,70'},${0.03 + r() * 0.05})`; x.beginPath(); x.ellipse(r() * W, r() * H, 10 + r() * 60, 8 + r() * 40, r() * 3, 0, 7); x.fill(); }
  for (const [cx, cz, n, s] of [[0, 2, 260, 2.6], [0, PITCH - 2, 260, 2.6], [0, PITCH / 2, 120, 5], [0, 12, 160, 6], [0, PITCH - 12, 160, 6]]) for (let i = 0; i < n; i++) { // muddy, worn patches
    const g = () => (r() + r() + r() - 1.5) * s; x.fillStyle = `rgba(74,58,30,${0.05 + r() * 0.1})`; x.beginPath(); x.ellipse(X(cx + g()), Z(cz + g() * 0.7), 6 + r() * 26, 5 + r() * 16, r() * 3, 0, 7); x.fill();
  }
  x.strokeStyle = x.fillStyle = 'rgba(244,246,242,0.93)'; x.lineWidth = 0.12 * px;
  lines((p) => { x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(X(a), Z(b)) : x.moveTo(X(a), Z(b)))); x.stroke(); },
    (a, b, q, s, e) => { x.save(); x.beginPath(); x.rect(X(-34.06), Z(-0.06), 68.12 * px, (PITCH + 0.12) * px); x.clip(); x.beginPath(); x.arc(X(a), Z(b), q * px, s, e); x.stroke(); x.restore(); },
    (a, b) => { x.beginPath(); x.arc(X(a), Z(b), 0.14 * px, 0, 7); x.fill(); });
  PAINT = { data: x.getImageData(0, 0, W, H).data, W, H, X, Z };
  return srgb(c, renderer);
}
function detailTexture(renderer) { // one 80 cm tile of grass blades, seen from above
  const S = 1024, [c, x] = canvas(S, S), r = rng(12);
  x.fillStyle = '#5a5a5a'; x.fillRect(0, 0, S, S); x.lineCap = 'round';
  for (let i = 0; i < 15000; i++) {
    const a = r() * S, b = r() * S, t = r() * 7, l = 18 + r() * 38, k = i / 15000, v = floor(40 + 160 * k * (0.5 + 0.5 * r()) + r() * 30);
    x.strokeStyle = `rgb(${v},${v},${floor(v * 0.86)})`; x.lineWidth = 2 + r() * 3.5;
    for (const ox of [0, S, -S]) for (const oy of [0, S, -S]) { if (a + ox < -60 || a + ox > S + 60 || b + oy < -60 || b + oy > S + 60) continue; x.beginPath(); x.moveTo(a + ox, b + oy); x.quadraticCurveTo(a + ox + cos(t) * l * 0.5 + r() * 6, b + oy + sin(t) * l * 0.5, a + ox + cos(t) * l, b + oy + sin(t) * l); x.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
// real 3D blades of grass around one spot, for close-ups
export function grassPatch(cx, cz, rx, rz, n, seed = 1, height = 0.036) {
  const g = new THREE.BufferGeometry(), w = 0.0026;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-w, 0, 0, w, 0, 0, -w * 0.8, 0.55, 0.12, w * 0.8, 0.55, 0.12, 0, 1, 0.42]), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0.1, 0, 1, 0.1, 0, 1, 0.3]), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array([0.36, 0.38, 0.34, 0.36, 0.38, 0.34, 0.86, 0.88, 0.8, 0.86, 0.88, 0.8, 1.3, 1.3, 1.1]), 3));
  g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6, vertexColors: true, color: GRASS_TINT });
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); }; // light both sides of a blade like the ground
  const m = new THREE.InstancedMesh(g, mat, n);
  const r = rng(seed * 97 + 5), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = r() * 2 * PI, d = Math.sqrt(r()), k = d > 0.75 ? 1 - (d - 0.75) * 2.8 : 1;
    const x = cx + cos(a) * d * rx, z = cz + sin(a) * d * rz, h = height * (0.55 + 0.75 * r()) * k;
    e.set((r() - 0.5) * 0.7 - 0.35, r() * 2 * PI, (r() - 0.5) * 0.7); q.setFromEuler(e);
    M.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(1 + r() * 0.5, h, h)); m.setMatrixAt(i, M);
    const p = (min(PAINT.H - 1, max(0, floor(PAINT.Z(z)))) * PAINT.W + min(PAINT.W - 1, max(0, floor(PAINT.X(x))))) * 4, v = 0.85 + r() * 0.4;
    col.setRGB(min(1, PAINT.data[p] / 255 * v * (0.95 + r() * 0.15)), min(1, PAINT.data[p + 1] / 255 * v), PAINT.data[p + 2] / 255 * v * 0.95, THREE.SRGBColorSpace); m.setColorAt(i, col);
  }
  m.receiveShadow = true; m.frustumCulled = false; m.visible = false;
  return m;
}

// ---------------------------------------------------------------- sky, glow and small textures
function skyDome() {
  const W = 2048, H = 1024, [c, x] = canvas(W, H), r = rng(8);
  const g = x.createLinearGradient(0, 0, 0, H * 0.52);
  g.addColorStop(0, '#0a1330'); g.addColorStop(0.55, '#152449'); g.addColorStop(0.88, '#2b3f66'); g.addColorStop(1, '#4a5a78');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // torn storm clouds
  const puff = (px, py, s, a, col) => { for (const o of [0, W, -W]) { const q = x.createRadialGradient(px + o, py, 0, px + o, py, s); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`); x.fillStyle = q; x.fillRect(px + o - s, py - s, s * 2, s * 2); } };
  for (let k = 0; k < 70; k++) {
    const bx = r() * W, by = H * (0.08 + 0.38 * r()), len = 120 + r() * 320, d = by / (H * 0.5);
    for (let i = 0; i < 26; i++) { const u = r(), px = bx + (u - 0.5) * len, py = by + (r() - 0.5) * 34 * (1 - abs(u - 0.5) * 1.6), s = 18 + r() * 46; puff(px, py, s, 0.05 + 0.03 * d, '122,142,178'); puff(px, py + s * 0.45, s * 0.9, 0.06, '10,16,34'); }
  }
  const [c2, x2] = canvas(W, H); x2.filter = 'blur(5px)'; for (const o of [-W, 0, W]) x2.drawImage(c, o, 0); // smooth, so no pattern shows up close
  const t = srgb(c2), m = new THREE.Mesh(new THREE.SphereGeometry(420, 48, 32), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -10; m.frustumCulled = false;
  return m;
}
export function glowTexture(inner = '255,255,255', mid = '190,215,255') {
  const [c, x] = canvas(256, 256), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, `rgba(${inner},1)`); g.addColorStop(0.06, `rgba(${inner},0.75)`); g.addColorStop(0.2, `rgba(${mid},0.26)`); g.addColorStop(0.5, `rgba(${mid},0.07)`); g.addColorStop(1, `rgba(${mid},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  return srgb(c);
}
function puffTexture() {
  const [c, x] = canvas(128, 128), r = rng(31);
  for (let i = 0; i < 60; i++) { const a = r() * 7, d = r() * 34, s = 12 + r() * 20, px = 64 + cos(a) * d, py = 64 + sin(a) * d, g = x.createRadialGradient(px, py, 0, px, py, s); g.addColorStop(0, 'rgba(255,255,255,0.11)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  return srgb(c);
}

// ---------------------------------------------------------------- the ground
export function makeNight(renderer) {
  const S = new THREE.Scene();
  S.fog = new THREE.FogExp2(0x22314f, 0.0042);
  const sky = skyDome(); S.add(sky);
  // wet grass
  const detail = detailTexture(renderer), gm = new THREE.MeshStandardMaterial({ map: grassTexture(renderer), roughness: 0.62, color: GRASS_TINT });
  gm.onBeforeCompile = (s) => {
    s.uniforms.dT = { value: detail };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D dT;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 gp = vMapUv * vec2(${(F.x1 - F.x0).toFixed(2)}, ${(F.z1 - F.z0).toFixed(2)});
        float dA = texture2D(dT, gp / 0.8).g, dB = texture2D(dT, gp.yx / 6.1 + 0.37).g;
        diffuseColor.rgb *= (0.42 + 1.35 * dA) * (0.72 + 0.66 * dB);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + (dB - 0.42) * 0.7 - (dA - 0.42) * 0.25, 0.3, 1.0);');
  };
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(F.x1 - F.x0, F.z1 - F.z0), gm);
  grass.rotation.x = -PI / 2; grass.position.set(0, 0, (F.z0 + F.z1) / 2); grass.receiveShadow = true; S.add(grass);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshStandardMaterial({ color: 0x1c2430, roughness: 0.9 })); outer.rotation.x = -PI / 2; outer.position.y = -0.03; S.add(outer);

  // stands with empty seats
  const std = (color, roughness = 0.8, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });
  const concrete = std(0x6d7686, 0.85), steel = std(0x9aa6b8, 0.45, { metalness: 0.4 }), roofM = std(0x39465c, 0.6, { side: THREE.DoubleSide }), wallM = std(0xb3172b, 0.6), dark = std(0x222b3a, 0.8);
  const seatGeo = (() => { // seat pan + back, merged
    const a = new THREE.BoxGeometry(0.44, 0.06, 0.4), b = new THREE.BoxGeometry(0.44, 0.46, 0.05); a.translate(0, 0.42, 0); b.translate(0, 0.66, -0.2); b.rotateX(0);
    const P = [], N = [], I = []; for (const g of [a, b]) { const o = P.length / 3; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); I.push(...[...g.index.array].map((i) => i + o)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
  })();
  const seatM = std(0xffffff, 0.45);
  const stand = (width, rows, seed) => { // local: front edge along x at z = 0, rising toward -z
    const g = new THREE.Group(), D = 0.82, R = 0.42, y0 = 0.9;
    const steps = new THREE.InstancedMesh(new THREE.BoxGeometry(width, 1, D), concrete, rows), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let j = 0; j < rows; j++) { const top = y0 + j * R; M.compose(new THREE.Vector3(0, top / 2, -(j + 0.5) * D), q, new THREE.Vector3(1, top, 1)); steps.setMatrixAt(j, M); }
    steps.receiveShadow = true; g.add(steps);
    const cols = floor(width / 0.52), pos = [], r = rng(seed), col = new THREE.Color();
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (i % 26 > 1) pos.push([(i + 0.5) * 0.52 - width / 2, y0 + j * R, -(j + 0.62) * D, i, j]);
    const seats = new THREE.InstancedMesh(seatGeo, seatM, pos.length);
    pos.forEach(([x, y, z, i, j], k) => { M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)); seats.setMatrixAt(k, M); const w = ((i + j) % 26) > 21; col.set(w ? 0xe8ecf2 : 0xcf1c33).multiplyScalar(0.78 + r() * 0.3); seats.setColorAt(k, col); });
    g.add(seats);
    const add = (geo, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; g.add(o); return o; };
    const depth = rows * D, h = y0 + rows * R;
    add(new THREE.BoxGeometry(width, 1.1, 0.18), wallM, 0, 0.55, 0.12);
    add(new THREE.BoxGeometry(width + 0.4, h + 3.4, 0.25), dark, 0, (h + 3.4) / 2, -depth - 0.2);
    add(new THREE.PlaneGeometry(width + 1, depth + 1.6), roofM, 0, h + 3.7, -depth / 2 + 0.3, -PI / 2 - 0.09);
    add(new THREE.BoxGeometry(width + 1, 0.55, 0.2), wallM, 0, h + 3.95, 1.05);
    add(new THREE.BoxGeometry(width, 0.07, 0.12), new THREE.MeshBasicMaterial({ color: 0xdfe9ff }), 0, h + 3.15, -depth * 0.45);
    for (let i = 0; i <= 5; i++) add(new THREE.CylinderGeometry(0.09, 0.09, h + 3.6, 8), steel, (i / 5 - 0.5) * (width - 1), (h + 3.6) / 2, -0.35);
    return g;
  };
  const stands = { far: stand(62, 13, 1), near: stand(62, 13, 2), left: stand(96, 15, 3), right: stand(96, 15, 4) };
  stands.far.position.set(0, 0, -9.5);
  stands.near.position.set(0, 0, PITCH + 9.5); stands.near.rotation.y = PI;
  stands.left.position.set(-41.5, 0, PITCH / 2); stands.left.rotation.y = PI / 2;
  stands.right.position.set(41.5, 0, PITCH / 2); stands.right.rotation.y = -PI / 2;
  for (const s of Object.values(stands)) S.add(s);

  // advertising boards
  const words = ['WINDY!', '96 METERS', 'GOAL KICK', 'BIG BOUNCE', 'OOPS', 'WHOOSH', 'NO WAY', 'BOING'], cols = ['#0b3d91', '#101010', '#0f7b6c', '#b5179e', '#e85d04', '#1b1b3a', '#c1121f', '#006d77'];
  const [bc, bx] = canvas(4096, 64); words.forEach((w, i) => { bx.fillStyle = cols[i]; bx.fillRect(i * 512, 0, 512, 64); bx.fillStyle = '#fff'; bx.font = '900 42px InterB, sans-serif'; bx.textAlign = 'center'; bx.textBaseline = 'middle'; bx.fillText(w, i * 512 + 256, 34); });
  const board = (len) => { const t = srgb(bc, renderer); t.wrapS = THREE.RepeatWrapping; t.repeat.set(len / 60, 1); const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.55, roughness: 0.4 }); return new THREE.Mesh(new THREE.PlaneGeometry(len, 0.92), m); };
  const boards = [];
  for (const [x, z, ry, len] of [[0, -6.5, 0, 66], [0, PITCH + 6.5, PI, 66], [-38, PITCH / 2, PI / 2, 98], [38, PITCH / 2, -PI / 2, 98]]) { const b = board(len); b.position.set(x, 0.46, z); b.rotation.y = ry; S.add(b); boards.push(b); }

  // floodlight towers
  const glow = glowTexture(), towers = [], lampM = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  for (const [sx, z] of [[-1, -13], [1, -13], [-1, PITCH + 13], [1, PITCH + 13]]) {
    const g = new THREE.Group(), H = 31; g.position.set(sx * 45, 0, z);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p0 = new THREE.Vector3(a * 1.3, 0, b * 1.3), p1 = new THREE.Vector3(a * 0.45, H, b * 0.45), m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, H, 6), steel);
      m.position.copy(p0).add(p1).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize()); g.add(m);
    }
    for (let i = 1; i < 12; i++) { const k = 1 - i / 12, w = 0.45 + 0.85 * k, m = new THREE.Mesh(new THREE.BoxGeometry(w * 2, 0.07, w * 2), steel); m.position.y = i * H / 12; g.add(m); }
    const head = new THREE.Group(); head.position.y = H + 1; head.lookAt(new THREE.Vector3(-sx * 45, -26, z < 0 ? 60 : -60).add(new THREE.Vector3(0, H, 0))); g.add(head);
    const back = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.6, 0.25), dark); head.add(back);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.36, 16), lampM); l.position.set((i - 2.5) * 0.9, (j - 1.5) * 0.86, 0.15); head.add(l); }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.95 })); sp.scale.setScalar(34); sp.position.set(0, H + 1, 0); g.add(sp);
    S.add(g); towers.push({ g, sp });
  }

  // light: two shadow-casting floodlights that follow the action, two softer ones, and sky light
  const L = [[0xf3f7ff, 2.5, -0.55, 0.78, -0.62, 1], [0xe9f1ff, 2.0, 0.66, 0.72, 0.5, 1], [0xdfeaff, 0.75, 0.6, 0.6, -0.6, 0], [0xdfeaff, 0.6, -0.6, 0.6, 0.6, 0]].map(([c, i, x, y, z, sh]) => {
    const l = new THREE.DirectionalLight(c, i); l.userData.dir = new THREE.Vector3(x, y, z).normalize(); l.castShadow = !!sh; l.userData.base = i;
    if (sh) { l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -0.0003; }
    S.add(l, l.target); return l;
  });
  S.add(new THREE.HemisphereLight(0x9db8e8, 0x2c4a2a, 0.6));
  const focus = (x, z, r = 6) => { // aim the shadow maps at a circle of radius r
    for (const l of L) {
      l.target.position.set(x, 0.8, z); l.position.copy(l.target.position).addScaledVector(l.userData.dir, r * 3 + 20); l.target.updateMatrixWorld();
      if (l.castShadow) { const c = l.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 0.5; c.far = r * 6 + 40; c.updateProjectionMatrix(); l.shadow.normalBias = 0.002 + r * 0.0012; }
    }
  };

  // rain: streaks in a box that travels with the camera
  const NR = 2600, rp = new Float32Array(NR * 6), rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); rain.frustumCulled = false; S.add(rain);
  const rr = rng(77), seeds = Array.from({ length: NR }, () => [rr(), rr(), rr(), 0.8 + rr() * 0.4]);
  const setRain = (t, cam, o = {}) => {
    const B = o.box ?? [16, 12, 16], v = [o.vx ?? 0.6, -8.5, -(o.wind ?? 6)], len = o.len ?? 0.035, c = cam.position, mod = (a, m) => ((a % m) + m) % m;
    seeds.forEach(([a, b, d, k], i) => {
      const x = mod(a * B[0] + v[0] * t - c.x, B[0]) - B[0] / 2 + c.x, y = mod(b * B[1] + v[1] * k * t - c.y, B[1]) - B[1] / 2 + c.y, z = mod(d * B[2] + v[2] * k * t - c.z, B[2]) - B[2] / 2 + c.z;
      rp[i * 6] = x; rp[i * 6 + 1] = y; rp[i * 6 + 2] = z; rp[i * 6 + 3] = x + v[0] * len; rp[i * 6 + 4] = y + v[1] * len * k; rp[i * 6 + 5] = z + v[2] * len * k;
    });
    rg.attributes.position.needsUpdate = true; rain.visible = o.on ?? true; rain.material.opacity = o.opacity ?? 0.32;
  };
  // leaves and litter tumbling past
  const NL = 60, lg = new THREE.PlaneGeometry(0.07, 0.05, 2, 1); lg.attributes.position.setZ(1, 0.012); lg.attributes.position.setZ(4, 0.012);
  const leaves = new THREE.InstancedMesh(lg, std(0xffffff, 0.8, { side: THREE.DoubleSide }), NL); leaves.frustumCulled = false; S.add(leaves);
  const ls = Array.from({ length: NL }, () => [rr(), rr(), rr(), rr(), 0.7 + rr() * 0.6]);
  ls.forEach((s, i) => leaves.setColorAt(i, new THREE.Color([0xb5651d, 0xd98a2b, 0x8a5a24, 0xe8e2d0][i % 4])));
  const setLeaves = (t, cam, o = {}) => {
    leaves.visible = o.on ?? false; if (!leaves.visible) return;
    const B = o.box ?? [9, 3.2, 14], c = o.at ?? cam.position, mod = (a, m) => ((a % m) + m) % m, M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), k = o.size ?? 1;
    ls.forEach(([a, b, d, f, s], i) => {
      const w = t * (o.speed ?? 11) * s; e.set(t * 9 * s + f * 6, f * 6 + t * 7, t * 11 * s); q.setFromEuler(e);
      M.compose(new THREE.Vector3(c.x + (a - 0.5) * B[0] + 0.3 * sin(t * 5 + f * 9), 0.08 + b * B[1] + 0.25 * sin(t * 6 * s + f * 7), mod(d * B[2] - w - c.z, B[2]) - B[2] / 2 + c.z), q, new THREE.Vector3(k, k, k)); leaves.setMatrixAt(i, M);
    });
    leaves.instanceMatrix.needsUpdate = true;
  };
  // corner flags
  const flags = [[-34, 0], [34, 0], [-34, PITCH], [34, PITCH]].map(([x, z], i) => {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 1.5, 10), std(0xf2f2ee, 0.4)); p.position.y = 0.75; p.castShadow = true; g.add(p);
    const fg = new THREE.PlaneGeometry(0.62, 0.42, 26, 12), f = new THREE.Mesh(fg, std(0xe3152f, 0.7, { side: THREE.DoubleSide })); f.castShadow = true; g.add(f); g.userData = { fg, i }; S.add(g); return g;
  });
  const setFlags = (t, k = 1) => flags.forEach((g) => {
    const { fg, i } = g.userData, p = fg.attributes.position;
    for (let b = 0; b <= 12; b++) for (let a = 0; a <= 26; a++) {
      const u = a / 26, v = b / 12, w = u * (0.5 + 0.5 * u);
      const y = 1.47 - v * 0.42 - u * 0.05 + 0.025 * w * sin(t * 21 - u * 7 + i), wave = 0.1 * k * w * sin(t * 27 - u * 9.5 + v * 1.6 + i) + 0.035 * w * sin(t * 47 - u * 17 + v * 4);
      p.setXYZ(b * 27 + a, wave, y, -0.02 - u * 0.58 + 0.03 * w * cos(t * 27 - u * 9.5));
    }
    p.needsUpdate = true; fg.computeVertexNormals();
  });
  // puffs of dust and spray
  const pt = puffTexture(), puffs = Array.from({ length: 90 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pt, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; S.add(s); return s; });
  return { S, sky, stands, boards, towers, lights: L, focus, setRain, setLeaves, setFlags, flags, puffs, grass };
}

// ---------------------------------------------------------------- the Statue of Liberty, ground to torch: 93 m. Faces +z, foot at y = 0.
export function makeStatue() {
  const G = new THREE.Group();
  const copper = new THREE.MeshStandardMaterial({ color: 0x86cdb0, roughness: 0.62, metalness: 0.15, vertexColors: true });
  const stone = new THREE.MeshStandardMaterial({ color: 0xcbb99b, roughness: 0.85 }), stone2 = new THREE.MeshStandardMaterial({ color: 0xb4a285, roughness: 0.9 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc23a, roughness: 0.3, metalness: 0.3, emissive: 0xff9a1f, emissiveIntensity: 0.9 });
  const frustum = (wb, wt, h, y, m) => { const g = new THREE.CylinderGeometry(wt * Math.SQRT1_2 * 2 / 2, wb * Math.SQRT1_2 * 2 / 2, h, 4, 1); g.rotateY(PI / 4); const n = g.toNonIndexed(); n.computeVertexNormals(); const o = new THREE.Mesh(n, m); o.position.y = y + h / 2; o.castShadow = o.receiveShadow = true; G.add(o); return o; };
  // pedestal: 47 m of stone
  frustum(22, 21, 5, 0, stone2); frustum(20, 18.6, 13, 5, stone); frustum(20, 20, 1.2, 18, stone2);
  frustum(17, 16, 2.5, 19.2, stone); frustum(14.6, 13.2, 19, 21.7, stone); frustum(16, 16, 1.4, 40.7, stone2); frustum(14.2, 13.6, 3.2, 42.1, stone); frustum(15, 15, 0.9, 45.3, stone2); frustum(12, 11.6, 0.8, 46.2, stone);
  for (let s = 0; s < 4; s++) { // columns and door on each face
    const f = new THREE.Group(); f.rotation.y = s * PI / 2; G.add(f);
    for (let i = -2; i <= 2; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 12, 10), stone2); c.position.set(i * 2.1, 31.5, 6.75); c.castShadow = true; f.add(c); }
    const d = new THREE.Mesh(new THREE.BoxGeometry(3.2, 6, 0.4), new THREE.MeshStandardMaterial({ color: 0x4d4334, roughness: 0.9 })); d.position.set(0, 10.4, 9.75); d.rotation.x = -0.055; f.add(d);
  }
  // the figure: 46 m of copper
  const fig = (x, y, z) => {
    const th = Math.atan2(x, z), r = hypot(x, z * 1.12);
    const R = y < 19 ? 6.3 - 2.3 * (max(0, y) / 19) ** 0.8 : y < 27 ? 4.0 + 0.55 * sin((y - 19) / 8 * PI) : 4.0 - (y - 27) * 1.6;
    const deep = max(0, min(1, (27 - y) / 8)), sweep = th * 1 + (y - 12) * 0.018;
    const fold = 0.42 * deep * sin(sweep * 15) + 0.2 * deep * sin(sweep * 31 + y * 0.2);
    let d = max((r - R - fold) * 0.82, -y - 0.2, y - 29);
    // the draped stola across the body
    const dr = (y - (17.5 + x * 1.15 + z * 0.3)); d = smin(d, max((r - R - 0.55 - 0.25 * sin(dr * 3.2)) * 0.82, abs(dr) - 3.1), 0.8);
    d = smin(d, cone(abs(x), y, z, 0, 27.6, 0, 1.6, 3.4, 26.4, 0, 1.5), 1.2);
    d = smin(d, cone(x, y, z, 0, 27.5, 0, 1.35, 0, 30, 0.2, 1.15), 0.7);                      // neck
    let h = ell(x, y, z, 0, 31.3, 0.35, 1.62, 2.25, 1.8); h = smin(h, ell(x, y, z, 0, 31.6, -0.8, 1.85, 1.9, 1.7), 0.6); // head and hair
    h = smin(h, cone(x, y, z, 0, 31.7, 1.95, 0.2, 0, 30.95, 2.25, 0.3), 0.35);                 // nose
    h = smin(h, ell(x, y, z, 0, 30.25, 2.0, 0.55, 0.2, 0.25), 0.25);
    h = smax(h, -ell(abs(x), y, z, 0.68, 31.65, 2.25, 0.5, 0.28, 0.5), 0.3);
    d = smin(d, h, 0.5);
    d = min(d, max(hypot(hypot(x, z) - 2.05, (y - 32.75) * 0.8) - 0.42, -z - 1.1));                 // crown band
    // right arm up with the torch (x < 0), left arm holding the tablet
    let a = cone(x, y, z, -3.6, 26.3, 0, 1.55, -5.1, 31.6, 0.2, 1.25); a = smin(a, cone(x, y, z, -5.1, 31.6, 0.2, 1.1, -5.0, 37.0, 0.5, 0.72), 0.5); a += 0.12 * sin(y * 2.6 + x) * (y < 32 ? 1 : 0);
    a = smin(a, ell(x, y, z, -5.0, 37.9, 0.6, 0.85, 1.0, 0.85), 0.4);
    d = smin(d, a, 0.6);
    d = min(d, cone(x, y, z, -5, 36.2, 0.6, 0.32, -5, 40.6, 0.6, 0.62)); d = min(d, max(hypot(x + 5, z - 0.6) - 1.55, abs(y - 41.0) - 0.28)); d = min(d, max(abs(hypot(x + 5, z - 0.6) - 1.45) - 0.1, abs(y - 41.6) - 0.55));
    let l = cone(x, y, z, 3.6, 26.2, 0, 1.5, 5.0, 20.6, 0.6, 1.25); l = smin(l, cone(x, y, z, 5.0, 20.6, 0.6, 1.1, 3.4, 19.6, 4.0, 0.75), 0.6); d = smin(d, l + 0.12 * sin(y * 2.4), 0.6);
    const ty = (y - 22.8) * 0.97 + (z - 4.2) * 0.25, tz = (z - 4.2) * 0.97 - (y - 22.8) * 0.25; d = min(d, box(x, ty, tz, 4.1, 0, 0, 2.05, 3.55, 0.34, 0.12)); // tablet
    return d;
  };
  const M = polygonize(fig, [-8, -0.4, -7.4], [8, 42.6, 7.6], 0.155), n = M.P.length / 3, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const k = 0.35 + 0.65 * ao(fig, M.P[i * 3], M.P[i * 3 + 1], M.P[i * 3 + 2], M.N[i * 3], M.N[i * 3 + 1], M.N[i * 3 + 2], 1.6); col[i * 3] = k; col[i * 3 + 1] = k; col[i * 3 + 2] = k; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(M.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(M.N, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(M.I);
  const m = new THREE.Mesh(g, copper); m.position.y = 47; m.castShadow = m.receiveShadow = true; G.add(m);
  const plain = copper.clone(); plain.vertexColors = false;
  for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.5, c = new THREE.Mesh(new THREE.ConeGeometry(0.3, 3.4, 8), plain); const dir = new THREE.Vector3(sin(a), cos(a) * 0.95, 0.12).normalize(); c.position.set(0, 47 + 32.4, 0.1).addScaledVector(dir, 3.6); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); c.castShadow = true; G.add(c); }
  const flame = new THREE.Mesh((() => { const f = polygonize((x, y, z) => smin(ell(x, y, z, 0, 1.4, 0, 1.15, 1.5, 1.15), cone(x, y, z, 0.1, 2.0, 0, 0.8, 0.25 * sin(y), 4.3, 0, 0.1), 0.6) + 0.1 * sin(Math.atan2(x, z) * 5 + y * 2), [-1.7, -0.6, -1.7], [1.7, 4.8, 1.7], 0.12); const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(f.P, 3)); q.setAttribute('normal', new THREE.BufferAttribute(f.N, 3)); q.setIndex(f.I); return q; })(), gold);
  flame.position.set(-5, 47 + 41.6, 0.6); G.add(flame);
  G.userData.flame = flame;
  return G;
}
