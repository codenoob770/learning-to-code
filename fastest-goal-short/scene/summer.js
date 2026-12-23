// A sunny summer evening in Australia: blue sky, golden light, dry grass and a crowd that can jump up and down.
// Built from the night stadium in ../../longest-goal-short/scene/night.js. Goal lines at z = 0 and z = PITCH (metres).
import * as THREE from 'three';
import { rng } from '/soccer-short/scene/world.js';

export const PITCH = 105, MID = PITCH / 2;
const { sin, cos, PI, min, max, abs, hypot, floor } = Math;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const srgb = (c, r) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (r) t.anisotropy = r.capabilities.getMaxAnisotropy(); return t; };

// ---------------------------------------------------------------- grass
const GRASS_TINT = 0x9cc070;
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
  for (let i = -2; i < 21; i++) { x.fillStyle = stripe(i * 5.5 + 1) ? '#4a9c36' : '#66b845'; x.fillRect(0, Z(i * 5.5), W, 5.5 * px + 1); }
  for (let i = 0; i < 1500; i++) { x.fillStyle = `rgba(${r() < 0.55 ? '18,52,18' : '120,170,70'},${0.03 + r() * 0.05})`; x.beginPath(); x.ellipse(r() * W, r() * H, 10 + r() * 60, 8 + r() * 40, r() * 3, 0, 7); x.fill(); }
  for (const [cx, cz, n, s] of [[0, 2, 260, 2.6], [0, PITCH - 2, 260, 2.6], [0, PITCH / 2, 120, 5], [0, 12, 160, 6], [0, PITCH - 12, 160, 6]]) for (let i = 0; i < n; i++) { // sun-dried, worn patches
    const g = () => (r() + r() + r() - 1.5) * s; x.fillStyle = `rgba(176,160,74,${0.03 + r() * 0.06})`; x.beginPath(); x.ellipse(X(cx + g()), Z(cz + g() * 0.7), 6 + r() * 26, 5 + r() * 16, r() * 3, 0, 7); x.fill();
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
  const g = x.createLinearGradient(0, 0, 0, H * 0.53);
  g.addColorStop(0, '#1f6fd6'); g.addColorStop(0.5, '#4fa0ee'); g.addColorStop(0.82, '#a6d3f7'); g.addColorStop(1, '#ffe9c4');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // fluffy clouds: a flat, slightly shaded bottom and a bright top
  const puff = (px, py, s, a, col) => { for (const o of [0, W, -W]) { const q = x.createRadialGradient(px + o, py, 0, px + o, py, s); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(0.6, `rgba(${col},${a * 0.6})`); q.addColorStop(1, `rgba(${col},0)`); x.fillStyle = q; x.fillRect(px + o - s, py - s, s * 2, s * 2); } };
  for (let k = 0; k < 26; k++) {
    const bx = (k + r() * 0.8) / 26 * W, by = H * (0.2 + 0.24 * r()), len = 60 + r() * 130;
    for (let i = 0; i < 22; i++) { const u = r(), h = Math.sin(Math.PI * u), s = 10 + 26 * h * (0.5 + r()), px = bx + (u - 0.5) * len; puff(px, by + 4, s, 0.16, '196,212,236'); puff(px + 2, by - 6 - 12 * h * r(), s * 0.95, 0.3, '255,253,246'); }
  }
  const [c2, x2] = canvas(W, H); x2.filter = 'blur(2.5px)'; for (const o of [-W, 0, W]) x2.drawImage(c, o, 0);
  const t = srgb(c2), m = new THREE.Mesh(new THREE.SphereGeometry(420, 48, 32), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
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
export function makeSummer(renderer) {
  const S = new THREE.Scene();
  S.fog = new THREE.FogExp2(0xcfe4f5, 0.0011);
  const sky = skyDome(); S.add(sky);
  // grass
  const detail = detailTexture(renderer), gm = new THREE.MeshStandardMaterial({ map: grassTexture(renderer), roughness: 0.9, color: GRASS_TINT });
  gm.onBeforeCompile = (s) => {
    s.uniforms.dT = { value: detail };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D dT;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 gp = vMapUv * vec2(${(F.x1 - F.x0).toFixed(2)}, ${(F.z1 - F.z0).toFixed(2)});
        float dA = texture2D(dT, gp / 0.8).g, dB = texture2D(dT, gp.yx / 6.1 + 0.37).g;
        diffuseColor.rgb *= (0.42 + 1.35 * dA) * (0.72 + 0.66 * dB);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + (dB - 0.42) * 0.2, 0.75, 1.0);');
  };
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(F.x1 - F.x0, F.z1 - F.z0), gm);
  grass.rotation.x = -PI / 2; grass.position.set(0, 0, (F.z0 + F.z1) / 2); grass.receiveShadow = true; S.add(grass);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshStandardMaterial({ color: 0xb9ad8f, roughness: 0.95 })); outer.rotation.x = -PI / 2; outer.position.y = -0.03; S.add(outer);

  // stands with empty seats
  const std = (color, roughness = 0.8, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });
  const concrete = std(0xb9b7ae, 0.85), steel = std(0x9aa6b8, 0.45, { metalness: 0.4 }), roofM = std(0xf1efe8, 0.6, { side: THREE.DoubleSide }), wallM = std(0x1f6fd6, 0.6), dark = std(0x52708f, 0.8);
  const seatGeo = (() => { // seat pan + back, merged
    const a = new THREE.BoxGeometry(0.44, 0.06, 0.4), b = new THREE.BoxGeometry(0.44, 0.46, 0.05); a.translate(0, 0.42, 0); b.translate(0, 0.66, -0.2); b.rotateX(0);
    const P = [], N = [], I = []; for (const g of [a, b]) { const o = P.length / 3; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); I.push(...[...g.index.array].map((i) => i + o)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
  })();
  const seatM = std(0xffffff, 0.45);
  // a fan: legs + body (shirt colour), head and arms (skin), hair or a hat. aPart: 0 shirt, 1 skin, 2 hair, 3 arm
  const fanGeo = (() => {
    const P = [], N = [], I = [], K = [], add = (g, k) => { const o = P.length / 3; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) K.push(k); I.push(...(g.index ? [...g.index.array] : Array.from({ length: g.attributes.position.count }, (_, i) => i)).map((i) => i + o)); };
    const body = new THREE.CylinderGeometry(0.17, 0.2, 0.56, 7, 1); body.translate(0, 0.3, 0); add(body, 0);
    const lap = new THREE.BoxGeometry(0.34, 0.16, 0.42); lap.translate(0, 0.06, 0.18); add(lap, 4);
    const hd = new THREE.SphereGeometry(0.125, 7, 5); hd.translate(0, 0.74, 0.02); add(hd, 1);
    const hr = new THREE.SphereGeometry(0.135, 7, 3, 0, 6.2832, 0, 1.45); hr.translate(0, 0.765, -0.005); add(hr, 2);
    for (const s of [-1, 1]) { const a = new THREE.BoxGeometry(0.085, 0.46, 0.085); a.translate(0, 0.23, 0); a.rotateZ(-s * 0.3); a.translate(s * 0.2, 0.5, 0); add(a, 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I); return g;
  })();
  const joy = { t: { value: 0 }, k: { value: 0 } }, fanM = std(0xffffff, 0.8); // k: 0 = sitting down, 1 = jumping up and down with both arms in the air
  fanM.onBeforeCompile = (s) => {
    s.uniforms.jT = joy.t; s.uniforms.jK = joy.k;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart, aPh; attribute vec3 aSkin; uniform float jT, jK; varying vec3 vFan;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float on = smoothstep(0.0, 0.35, jK * 1.35 - fract(aPh * 3.7) * 0.35), hop = abs(sin(jT * (6.5 + sin(aPh * 5.0)) + aPh));
        if (aPart > 2.5 && aPart < 3.5) { transformed = mix(vec3(position.x * 0.6, 0.48 - (position.y - 0.5) * 0.7, 0.16), transformed + vec3(0.05 * sin(jT * 9.0 + aPh), 0.0, 0.0), on); }
        if (aPart > 3.5) transformed.z *= mix(1.0, 0.45, on);
        transformed.y += on * (0.22 + 0.24 * hop) + (1.0 - on) * 0.012 * sin(jT * 2.0 + aPh);
        transformed.x += (1.0 - on) * 0.02 * sin(jT * 1.3 + aPh * 2.0);
        vFan = aPart < 0.5 ? instanceColor : aPart < 1.5 || (aPart > 2.5 && aPart < 3.5) ? aSkin : aPart < 2.5 ? mix(vec3(0.03, 0.02, 0.015), vec3(0.32, 0.16, 0.06), fract(aPh * 1.9)) : vec3(0.05, 0.09, 0.2);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFan;').replace('#include <color_fragment>', 'diffuseColor.rgb *= vFan;');
  };
  const stand = (width, rows, seed) => { // local: front edge along x at z = 0, rising toward -z
    const g = new THREE.Group(), D = 0.82, R = 0.42, y0 = 0.9;
    const steps = new THREE.InstancedMesh(new THREE.BoxGeometry(width, 1, D), concrete, rows), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let j = 0; j < rows; j++) { const top = y0 + j * R; M.compose(new THREE.Vector3(0, top / 2, -(j + 0.5) * D), q, new THREE.Vector3(1, top, 1)); steps.setMatrixAt(j, M); }
    steps.receiveShadow = true; g.add(steps);
    const cols = floor(width / 0.52), pos = [], r = rng(seed), col = new THREE.Color();
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (i % 26 > 1) pos.push([(i + 0.5) * 0.52 - width / 2, y0 + j * R, -(j + 0.62) * D, i, j]);
    const seats = new THREE.InstancedMesh(seatGeo, seatM, pos.length);
    pos.forEach(([x, y, z, i, j], k) => { M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)); seats.setMatrixAt(k, M); const w = ((i + j) % 26) > 21; col.set(w ? 0xf4f4f0 : 0x2f7fe0).multiplyScalar(0.78 + r() * 0.3); seats.setColorAt(k, col); });
    g.add(seats);
    const fans = pos.filter(() => r() < 0.8), people = new THREE.InstancedMesh(fanGeo, fanM, fans.length), skins = [0xf2b48c, 0xe0a070, 0xc98a5a, 0x8a5a34, 0xf6c4a0], tops = [0xffffff, 0x1b1b1f, 0xffffff, 0xd8202f, 0xffc928, 0x2f7fe0, 0xff7f2a, 0x3cb55a, 0xf06aa8, 0x9bd6ff];
    const ph = new Float32Array(fans.length), sk = new Float32Array(fans.length * 3), q2 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    fans.forEach(([x, y, z], k) => { const s = 0.92 + r() * 0.18; q2.setFromAxisAngle(up, (r() - 0.5) * 0.7); M.compose(new THREE.Vector3(x + (r() - 0.5) * 0.08, y + 0.44, z + 0.02), q2, new THREE.Vector3(s, s, s)); people.setMatrixAt(k, M); col.set(tops[floor(r() * tops.length)]).multiplyScalar(0.85 + r() * 0.2); people.setColorAt(k, col); ph[k] = r() * 6.28; col.set(skins[floor(r() * skins.length)]).toArray(sk, k * 3); });
    people.geometry = fanGeo.clone(); people.geometry.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1)); people.geometry.setAttribute('aSkin', new THREE.InstancedBufferAttribute(sk, 3));
    people.frustumCulled = false; g.add(people);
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
  const words = ["DON'T BLINK", 'TICK TOCK', 'ZOOM!', 'KICKOFF', "G'DAY", 'TOO FAST', 'WOW', '3... 2... 1...'], cols = ['#0b3d91', '#e85d04', '#0f7b6c', '#b5179e', '#111111', '#c1121f', '#006d77', '#5b2a86'];
  const [bc, bx] = canvas(4096, 64); words.forEach((w, i) => { bx.fillStyle = cols[i]; bx.fillRect(i * 512, 0, 512, 64); bx.fillStyle = '#fff'; bx.font = '900 42px InterB, sans-serif'; bx.textAlign = 'center'; bx.textBaseline = 'middle'; bx.fillText(w, i * 512 + 256, 34); });
  const board = (len) => { const t = srgb(bc, renderer); t.wrapS = THREE.RepeatWrapping; t.repeat.set(len / 60, 1); const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12, roughness: 0.5 }); return new THREE.Mesh(new THREE.PlaneGeometry(len, 0.92), m); };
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
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0 })); sp.scale.setScalar(1); sp.position.set(0, H + 1, 0); g.add(sp);
    S.add(g); towers.push({ g, sp });
  }

  // light: a low golden sun with crisp shadows, a soft fill from the other side, and a big blue sky
  const L = [[0xffe2b0, 3.6, 0.62, 0.62, -0.48, 1], [0xcfe4ff, 0.85, -0.6, 0.5, 0.62, 0], [0xfff0d8, 0.45, -0.2, 0.3, -0.9, 0]].map(([c, i, x, y, z, sh]) => {
    const l = new THREE.DirectionalLight(c, i); l.userData.dir = new THREE.Vector3(x, y, z).normalize(); l.castShadow = !!sh; l.userData.base = i;
    if (sh) { l.shadow.mapSize.set(3072, 3072); l.shadow.bias = -0.0003; }
    S.add(l, l.target); return l;
  });
  S.add(new THREE.HemisphereLight(0xbcdcff, 0x8fa860, 1.25));
  const focus = (x, z, r = 6) => { // aim the shadow maps at a circle of radius r
    for (const l of L) {
      l.target.position.set(x, 0.8, z); l.position.copy(l.target.position).addScaledVector(l.userData.dir, r * 3 + 20); l.target.updateMatrixWorld();
      if (l.castShadow) { const c = l.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 0.5; c.far = r * 6 + 40; c.updateProjectionMatrix(); l.shadow.normalBias = 0.002 + r * 0.0012; }
    }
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
  return { S, sky, stands, boards, towers, lights: L, focus, setFlags, flags, puffs, grass, joy };
}

