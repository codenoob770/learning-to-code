// No Man's Land on a frosty Christmas, 1914: a white field between two trenches, with sandbags, bare trees, barbed wire and
// little Christmas trees with candles. x runs along the trenches; the British are at z = +18, the Germans at z = -18 (metres).
import * as THREE from 'three';
import { rng, applyPose, runPose, mixPose, POSES } from '/soccer-short/scene/world.js';
import { makeAthlete, setFace } from '/soccer-short/scene/athlete.js';

const { sin, cos, PI, min, max, abs, hypot, floor, sqrt } = Math;
export const TZ = 18, STEP_Y = -1.2, FLOOR_Y = -1.9, BAG_Y = 0.36, BAG_Z = 16.55;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const srgb = (c, r) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (r) t.anisotropy = r.capabilities.getMaxAnisotropy(); return t; };
const std = (color, roughness = 0.9, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sm = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function merge(list) { // [geometry, matrix or null, color or null] -> one geometry with colours
  const P = [], N = [], C = [], I = [], v = V(0, 0, 0), n3 = new THREE.Matrix3();
  for (const [g, M, col] of list) {
    const o = P.length / 3, p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color; if (M) n3.getNormalMatrix(M);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); if (M) v.applyMatrix4(M); P.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i); if (M) v.applyMatrix3(n3).normalize(); N.push(v.x, v.y, v.z);
      const k = c ? [c.getX(i), c.getY(i), c.getZ(i)] : [1, 1, 1]; C.push(k[0] * (col?.r ?? 1), k[1] * (col?.g ?? 1), k[2] * (col?.b ?? 1));
    }
    if (g.index) for (const i of g.index.array) I.push(i + o); else for (let i = 0; i < p.count; i++) I.push(i + o);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? V(...s) : V(s, s, s));

// ---------------------------------------------------------------- frost
function noiseTexture() { // smooth, tiling noise in 3 sizes (r, g, b)
  const S = 512, [c, x] = canvas(S, S), im = x.createImageData(S, S), r = rng(41);
  const oct = (n) => { const g = Array.from({ length: n * n }, () => r()); return (u, v) => { const a = u * n, b = v * n, i = floor(a), j = floor(b), f = a - i, h = b - j, q = (t) => t * t * (3 - 2 * t), G = (p, k) => g[((k % n) + n) % n * n + ((p % n) + n) % n]; return (G(i, j) * (1 - q(f)) + G(i + 1, j) * q(f)) * (1 - q(h)) + (G(i, j + 1) * (1 - q(f)) + G(i + 1, j + 1) * q(f)) * q(h); }; };
  const A = [4, 8, 16].map(oct), B = [16, 32].map(oct), C = [64, 128].map(oct);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const u = i / S, v = j / S; im.data.set([255 * (A[0](u, v) * 0.5 + A[1](u, v) * 0.3 + A[2](u, v) * 0.2), 255 * (B[0](u, v) * 0.6 + B[1](u, v) * 0.4), 255 * (C[0](u, v) * 0.5 + C[1](u, v) * 0.5), 255], (j * S + i) * 4); }
  x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function bladeTexture(renderer) { // one 90 cm tile of grass seen from above; brighter = higher = frostier
  const S = 1024, [c, x] = canvas(S, S), r = rng(12); x.fillStyle = '#202020'; x.fillRect(0, 0, S, S); x.lineCap = 'round';
  for (let i = 0; i < 13000; i++) {
    const a = r() * S, b = r() * S, t = r() * 7, l = 18 + r() * 42, k = i / 13000, v = floor(25 + 205 * k * (0.45 + 0.55 * r())); x.strokeStyle = `rgb(${v},${v},${v})`; x.lineWidth = 2 + r() * 3.6;
    for (const ox of [0, S, -S]) for (const oy of [0, S, -S]) { if (a + ox < -60 || a + ox > S + 60 || b + oy < -60 || b + oy > S + 60) continue; x.beginPath(); x.moveTo(a + ox, b + oy); x.quadraticCurveTo(a + ox + cos(t) * l * 0.5 + r() * 6, b + oy + sin(t) * l * 0.5, a + ox + cos(t) * l, b + oy + sin(t) * l); x.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t;
}
let NOISE, BLADES;
const FROST = { k: { value: 1 } };
function groundMaterial() {
  const m = std(0xffffff, 0.95);
  m.onBeforeCompile = (s) => {
    s.uniforms.nT = { value: NOISE }; s.uniforms.bT = { value: BLADES };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D nT, bT;')
      .replace('#include <map_fragment>', `
        vec3 nA = texture2D(nT, vW.xz / 41.0).rgb, nB = texture2D(nT, vW.zx / 9.7 + 0.3).rgb; float far = smoothstep(9.0, 45.0, length(vViewPosition));
        float bl = mix(texture2D(bT, vW.xz / 0.9).g, 0.5, far * 0.8), bl2 = texture2D(bT, vW.zx / 3.7 + 0.4).g;
        float snow = smoothstep(0.40, 0.62, nA.r * 0.62 + nB.r * 0.38 + (bl - 0.45) * 0.3 + (nB.b - 0.5) * 0.12);
        vec3 grass = mix(vec3(0.075, 0.085, 0.045), vec3(0.30, 0.33, 0.20), bl), frosted = mix(grass, vec3(0.80, 0.86, 0.90), smoothstep(0.22, 0.72, bl * 0.75 + bl2 * 0.3 + nB.g * 0.12));
        vec3 white = vec3(0.86, 0.90, 0.95) * (0.86 + 0.14 * bl + 0.08 * (nB.b - 0.5));
        diffuseColor.rgb = mix(frosted, white, snow * 0.88);`);
  };
  return m;
}
// whitens everything that faces the sky: sandbags, wood, branches
function frosted(m, k = 0.85, lo = 0.35, hi = 0.8) {
  m.onBeforeCompile = (s) => {
    s.uniforms.nT = { value: NOISE };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW, vNw;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        mat4 mm = modelMatrix;
        #ifdef USE_INSTANCING
          mm = modelMatrix * instanceMatrix;
        #endif
        vW = (mm * vec4(position, 1.0)).xyz; vNw = normalize(mat3(mm) * normal);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW, vNw; uniform sampler2D nT;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float nz = texture2D(nT, vW.xz * 0.9 + vW.y).g; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.90, 0.95), ${k.toFixed(2)} * smoothstep(${lo.toFixed(2)}, ${hi.toFixed(2)}, vNw.y + (nz - 0.5) * 0.7));`);
  };
  return m;
}

// ---------------------------------------------------------------- the leather ball (18 panels, sewn and laced, as in 1914)
export function makeLeatherBall(renderer, R = 0.115) {
  const W = 2048, H = 1024, [c, x] = canvas(W, H), [b, y] = canvas(W, H), im = x.createImageData(W, H), bm = y.createImageData(W, H), r = rng(77);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const th = (j + 0.5) / H * PI, ph = (i + 0.5) / W * 2 * PI, d = [sin(th) * cos(ph), cos(th), sin(th) * sin(ph)], A = d.map(abs), f = A[0] > A[1] && A[0] > A[2] ? 0 : A[1] > A[2] ? 1 : 2;
    const u = Math.atan(d[(f + 1) % 3] / d[f]) / (PI / 4), v = Math.atan(d[(f + 2) % 3] / d[f]) / (PI / 4); // each cube side has three long panels
    const e = min(1 - abs(u), 1 - abs(v)), q = min(abs(abs(u) - 1 / 3), e), n = r(), edge = sm(0.0, 0.045, q), panel = (f * 3 + floor((u + 1) * 1.5)) % 4;
    const st = q > 0.03 && q < 0.055 && floor((q === e ? (1 - abs(u) < 1 - abs(v) ? v : u) : v) * 26 + 40) % 2 ? 0.8 : 1, lace = f === 0 && d[0] > 0 && abs(u - 1 / 3) < 0.16 && abs(v) < 0.42 && abs(((v * 11 + 40) % 1) - 0.5) < 0.2;
    const k = (0.32 + 0.68 * edge) * st * (0.93 + 0.1 * n) * [1, 0.9, 1.06, 0.96][panel], col = lace ? [226, 205, 165] : [176 * k, 104 * k, 52 * k], o = (j * W + i) * 4, h = lace ? 255 : 60 + 130 * sm(0, 0.1, q) + 14 * n;
    im.data.set([...col, 255], o); bm.data.set([h, h, h, 255], o);
  }
  x.putImageData(im, 0, 0); y.putImageData(bm, 0, 0);
  const m = new THREE.Mesh(new THREE.SphereGeometry(R, 72, 48), new THREE.MeshStandardMaterial({ map: srgb(c, renderer), bumpMap: new THREE.CanvasTexture(b), bumpScale: 1.6, roughness: 0.55 })); m.castShadow = true;
  const g = new THREE.Group(); g.add(m); g.userData.mesh = m; return g;
}

// ---------------------------------------------------------------- skies
const HAZE = { morning: 0xf6dcc6, dusk: 0x93a3b5, night: 0x142446 };
function skyTexture(kind) {
  const W = 2048, H = 1024, [c, x] = canvas(W, H), r = rng(kind === 'night' ? 9 : 21), g = x.createLinearGradient(0, 0, 0, H * 0.52), hz = `#${new THREE.Color(HAZE[kind]).getHexString()}`;
  const stops = { morning: [[0, '#3f7fc4'], [0.45, '#8fb9e2'], [0.72, '#f3cdbb'], [0.88, '#ffc79a'], [1, hz]], dusk: [[0, '#4a596b'], [0.6, '#74859a'], [1, hz]], night: [[0, '#050b22'], [0.55, '#0c1c48'], [0.9, '#1a326a'], [1, hz]] }[kind];
  stops.forEach(([a, b]) => g.addColorStop(a, b)); x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = hz; x.fillRect(0, H * 0.52, W, H);
  const puff = (px, py, s, a, col) => { for (const o of [0, W, -W]) { const q = x.createRadialGradient(px + o, py, 0, px + o, py, s); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`); x.fillStyle = q; x.save(); x.translate(0, py); x.scale(1, 0.32); x.translate(0, -py); x.fillRect(px + o - s, py - s, 2 * s, 2 * s); x.restore(); } };
  if (kind === 'night') {
    for (let i = 0; i < 1500; i++) { const a = r(), py = H * 0.5 * sqrt(r()) * 0.97, s = 0.5 + 1.5 * a * a * a; x.fillStyle = `rgba(${230 + 25 * r()},${235 + 20 * r()},255,${(0.3 + 0.7 * a) * (1 - 0.7 * sm(H * 0.4, H * 0.5, py))})`; x.beginPath(); x.arc(r() * W, py, s, 0, 7); x.fill(); }
    for (let i = 0; i < 26; i++) { const px = r() * W, py = H * (0.08 + 0.34 * r()), q = x.createRadialGradient(px, py, 0, px, py, 9); q.addColorStop(0, 'rgba(255,255,255,0.95)'); q.addColorStop(0.2, 'rgba(200,220,255,0.4)'); q.addColorStop(1, 'rgba(200,220,255,0)'); x.fillStyle = q; x.fillRect(px - 9, py - 9, 18, 18); }
  } else for (let k = 0; k < (kind === 'dusk' ? 90 : 46); k++) { const bx = r() * W, by = H * (0.12 + 0.36 * r()), len = 120 + 240 * r(), col = kind === 'dusk' ? (r() < 0.5 ? '72,86,102' : '160,174,190') : r() < 0.6 ? '255,214,190' : '255,244,232'; for (let i = 0; i < 12; i++) puff(bx + (r() - 0.5) * len, by + (r() - 0.5) * 16, 40 + 60 * r(), kind === 'dusk' ? 0.12 : 0.13, col); }
  return srgb(c);
}
export function glowTexture(inner = '255,236,190', mid = '255,170,70') {
  const [c, x] = canvas(256, 256), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, `rgba(${inner},1)`); g.addColorStop(0.08, `rgba(${inner},0.7)`); g.addColorStop(0.25, `rgba(${mid},0.24)`); g.addColorStop(0.55, `rgba(${mid},0.06)`); g.addColorStop(1, `rgba(${mid},0)`); x.fillStyle = g; x.fillRect(0, 0, 256, 256); return srgb(c);
}
function puffTexture() {
  const [c, x] = canvas(128, 128), r = rng(31);
  for (let i = 0; i < 60; i++) { const a = r() * 7, d = r() * 34, s = 12 + r() * 20, px = 64 + cos(a) * d, py = 64 + sin(a) * d, g = x.createRadialGradient(px, py, 0, px, py, s); g.addColorStop(0, 'rgba(255,255,255,0.11)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  return srgb(c);
}

// ---------------------------------------------------------------- things
function bareTree(seed) { // trunk and branches, no leaves
  const r = rng(seed), L = [], cyl = new THREE.CylinderGeometry(0.72, 1, 1, 6, 1, true); cyl.translate(0, 0.5, 0);
  const grow = (p, d, len, rad, n) => {
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d); L.push([cyl, new THREE.Matrix4().compose(p, q, V(rad, len * 1.04, rad)), null]); if (n === 0) return;
    const e = p.clone().addScaledVector(d, len), k = n > 3 ? 2 : 2 + (r() < 0.45 ? 1 : 0);
    for (let i = 0; i < k; i++) { const a = r() * 7, t = 0.35 + r() * 0.5, nd = d.clone().add(V(cos(a) * t, 0.12, sin(a) * t)).normalize(); grow(e, nd, len * (0.66 + 0.2 * r()), rad * 0.66, n - 1); }
  };
  grow(V(0, -0.2, 0), V(0.05 * (r() - 0.5), 1, 0.05 * (r() - 0.5)).normalize(), 2.1 + r(), 0.17, 5); return merge(L);
}
function xmasTree(seed) { // a little fir, 1 unit tall
  const r = rng(seed), L = [], g1 = new THREE.Color(0x1d5a34), P = [], N = [], C = [], I = [];
  for (let l = 0; l < 6; l++) { // six skirts of drooping branches
    const y0 = 0.12 + l * 0.135, R = 0.36 * (1 - l / 6.6), hh = 0.27 - l * 0.012, n = 15 - l, o = P.length / 3; P.push(0, y0 + hh, 0); N.push(0, 1, 0); C.push(g1.r * 0.6, g1.g * 0.6, g1.b * 0.6);
    for (let i = 0; i < n * 2; i++) { const a = (i + l * 0.5) / (n * 2) * 2 * PI, out = i % 2 === 0, q = R * (out ? 1 + 0.12 * (r() - 0.5) : 0.6), y = y0 + (out ? -0.035 : 0.055) + 0.02 * (r() - 0.5); P.push(cos(a) * q, y, sin(a) * q); N.push(cos(a) * 0.8, 0.55, sin(a) * 0.8); const k = out ? 1.7 : 0.75; C.push(g1.r * k + (out ? 0.1 : 0), g1.g * k + (out ? 0.12 : 0), g1.b * k + (out ? 0.12 : 0)); I.push(o, o + 1 + (i + 1) % (n * 2), o + 1 + i); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const tr = new THREE.CylinderGeometry(0.03, 0.035, 0.2, 8), bx = new THREE.BoxGeometry(0.2, 0.06, 0.2); L.push([g, null, null], [tr, at(0, 0.1, 0), new THREE.Color(0x4a2e18)], [bx, at(0, 0.03, 0), new THREE.Color(0x6a4526)]); return merge(L);
}
const CANDLES = Array.from({ length: 11 }, (_, i) => { const l = i < 5 ? 0 : i < 8 ? 2 : i < 10 ? 3.6 : 5.6, k = [5, 5, 5, 5, 5, 3, 3, 3, 2, 2, 1][i], a = i * 2.4 + (l ? 0.9 : 0), R = i === 10 ? 0 : 0.33 * (1 - l / 6.6); return [cos(a) * R, i === 10 ? 1.035 : 0.13 + l * 0.135, sin(a) * R]; });

export function makeField(renderer) {
  NOISE = noiseTexture(); BLADES = bladeTexture(renderer);
  const S = new THREE.Scene(), r = rng(5); S.fog = new THREE.FogExp2(0xffffff, 0.01);
  const skies = Object.fromEntries(['morning', 'dusk', 'night'].map((k) => [k, skyTexture(k)]));
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), new THREE.MeshBasicMaterial({ map: skies.morning, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })); sky.renderOrder = -10; sky.frustumCulled = false; S.add(sky);

  // ground: the field in the middle, and the land behind each trench
  const holes = [[-15, 4, 2.2], [17, -5, 2.6], [-24, -7, 3], [25, 6, 2.4], [-34, 2, 2.6], [36, -2, 3], [-20, 10, 1.8], [30, -9, 2]];
  const height = (x, z) => { let y = 0.035 * sin(x * 0.7 + z * 0.4) * sin(z * 0.9 - x * 0.23) + 0.02 * sin(x * 2.3 + 1) * sin(z * 2.9); for (const [a, b, q] of holes) { const d = hypot(x - a, z - b) / q; if (d < 1.6) y += -0.62 * (1 - sm(0, 1, d)) + 0.2 * Math.exp(-(((d - 1.08) / 0.2) ** 2)); } return y * sm(0, 1.2, 17 - abs(z)) ; };
  const gm = groundMaterial(), plane = (x0, x1, z0, z1, nx, nz, f) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2); if (f) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, f(p.getX(i), p.getZ(i))); g.computeVertexNormals(); } const m = new THREE.Mesh(g, gm); m.receiveShadow = true; S.add(m); return m; };
  plane(-70, 70, -17, 17, 420, 110, height);
  for (const s of [-1, 1]) { plane(-70, 70, s > 0 ? 19 : -170, s > 0 ? 170 : -19, 70, 70, (x, z) => { const d = abs(z) - 19; return 1.6 * sm(20, 120, d) * (1 + 0.6 * sin(x * 0.05 + s)) + 0.15 * sm(1, 6, d) * sin(x * 0.4 + z * 0.3); }); plane(s > 0 ? 70 : -250, s > 0 ? 250 : -70, -170, 170, 20, 20, (x, z) => 3 * sm(80, 200, abs(x)) * (1 + 0.5 * sin(z * 0.05))); }

  // trenches: planks, posts, a step to stand on, duckboards
  const [wc, wx] = canvas(1024, 512); { const q = rng(8); for (let i = 0; i < 6; i++) { const y = i * 85.4, k = 0.75 + 0.35 * q(); wx.fillStyle = `rgb(${112 * k},${78 * k},${50 * k})`; wx.fillRect(0, y, 1024, 86); for (let j = 0; j < 60; j++) { wx.strokeStyle = `rgba(30,16,8,${0.08 + 0.16 * q()})`; wx.lineWidth = 1 + 2 * q(); wx.beginPath(); const yy = y + 6 + q() * 74; wx.moveTo(q() * 900, yy); wx.lineTo(q() * 1024, yy + 5 * (q() - 0.5)); wx.stroke(); } wx.fillStyle = 'rgba(16,9,5,0.85)'; wx.fillRect(0, y + 80, 1024, 6); } }
  const planks = (rx, ry) => { const t = srgb(wc, renderer); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t; };
  const LEN = 130, wallM = std(0xffffff, 0.95, { map: planks(45, 1) }), wood = frosted(std(0x7a5a3c, 0.95), 0.75), earth = std(0x4d3a29, 1);
  const trench = new THREE.Group(); S.add(trench); const add = (g, m, x, y, z, ry = 0, rx = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.castShadow = o.receiveShadow = true; trench.add(o); return o; };
  for (const s of [-1, 1]) {
    add(new THREE.PlaneGeometry(LEN, 1.95), wallM, 0, -0.96, s * 17, s > 0 ? 0 : PI); add(new THREE.PlaneGeometry(LEN, 1.95), wallM, 0, -0.96, s * 19, s > 0 ? PI : 0);
    add(new THREE.PlaneGeometry(LEN, 2.1), earth, 0, FLOOR_Y, s * TZ, 0, -PI / 2); add(new THREE.BoxGeometry(LEN, STEP_Y - FLOOR_Y, 0.62), std(0x6b4e34, 0.95, { map: planks(45, 0.4) }), 0, (STEP_Y + FLOOR_Y) / 2, s * 17.31);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 2.05, 0.1), wood, 120), boards = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.05, 1.1), wood, 560); let k = 0;
    for (let i = 0; i < 60; i++) for (const z of [17.06, 18.94]) posts.setMatrixAt(k++, at((i - 29.5) * 2.15 + 0.3, -0.92, s * z, 0, 0, 0.03 * (r() - 0.5))); for (let i = 0; i < 560; i++) boards.setMatrixAt(i, at((i - 280) * 0.225, FLOOR_Y + 0.04, s * 18.3, 0, 0.05 * (r() - 0.5), 0));
    posts.castShadow = posts.receiveShadow = boards.receiveShadow = true; posts.frustumCulled = boards.frustumCulled = false; trench.add(posts, boards);
  }
  // sandbags
  const bag = new THREE.SphereGeometry(1, 18, 12); { const p = bag.attributes.position; for (let i = 0; i < p.count; i++) { const f = (v, e) => Math.sign(v) * abs(v) ** e; let x = f(p.getX(i), 0.55), y = f(p.getY(i), 0.7), z = f(p.getZ(i), 0.6); const pinch = 1 - 0.28 * sm(0.75, 1, abs(x)); p.setXYZ(i, x * 0.3, y * 0.1 * pinch * (1 - 0.12 * sin(x * 5 + z * 3)), z * 0.165 * pinch); } bag.computeVertexNormals(); }
  const B = []; for (const s of [-1, 1]) for (const [y, z, sh, q] of [[0.09, 16.75, 0, 1], [0.09, 16.4, 0.3, 1], [0.27, 16.62, 0.15, 1], [0.1, 19.3, 0, 1]]) for (let i = -115; i < 115; i++) B.push([(i + 0.5) * 0.56 + sh, y, s * z, s]);
  const bags = new THREE.InstancedMesh(bag, frosted(std(0xffffff, 0.95), 0.8, 0.45, 0.95), B.length), cc = new THREE.Color(); B.forEach(([x, y, z, s], i) => { bags.setMatrixAt(i, at(x + 0.05 * (r() - 0.5), y, z + 0.05 * (r() - 0.5), 0.12 * (r() - 0.5), 0.16 * (r() - 0.5), 0.08 * (r() - 0.5), [0.96, 1 + 0.12 * r(), 1])); bags.setColorAt(i, cc.set(s > 0 ? 0xa58a5e : 0x9a8c70).multiplyScalar(0.75 + 0.35 * r())); });
  bags.castShadow = bags.receiveShadow = true; bags.frustumCulled = false; S.add(bags);

  // barbed wire (only in the war scenes)
  const wire = new THREE.Group(); S.add(wire); {
    const pts = []; for (let i = 0; i <= 260; i++) { const a = i / 260 * 2 * PI * 9; pts.push(V(i / 260 * 6 - 3, 0.42 + 0.4 * sin(a), 0.36 * cos(a))); }
    const L = [[new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 520, 0.009, 4), null, new THREE.Color(0x4a443e)]], barb = new THREE.BoxGeometry(0.006, 0.075, 0.006), q = rng(3);
    for (let i = 6; i < 260; i += 6) L.push([barb, at(pts[i].x, pts[i].y, pts[i].z, q() * 3, 0, q() * 3), new THREE.Color(0x4a443e)], [barb, at(pts[i].x, pts[i].y, pts[i].z, q() * 3, 0, q() * 3), new THREE.Color(0x4a443e)]);
    const post = new THREE.CylinderGeometry(0.04, 0.05, 1.5, 7); for (const x of [-3, 0]) for (const t of [-0.5, 0.5]) L.push([post, at(x, 0.5, 0, t, 0, 0), new THREE.Color(0x6a4c30)]);
    const g = merge(L), n = 20, im = new THREE.InstancedMesh(g, frosted(std(0xffffff, 0.7, { vertexColors: true }), 0.5, 0.5, 1), n * 2); let k = 0; for (const s of [-1, 1]) for (let i = 0; i < n; i++) im.setMatrixAt(k++, at((i - n / 2 + 0.5) * 6, 0, s * 12.2 + 0.5 * sin(i * 2.1), 0, 0.06 * sin(i * 3), 0)); im.castShadow = true; im.frustumCulled = false; wire.add(im);
  }
  // bare trees and a ruined farmhouse in the mist
  const treeM = frosted(std(0x5b4a3d, 0.95), 0.75, 0.2, 0.7); for (let k = 0; k < 4; k++) { const n = 26, im = new THREE.InstancedMesh(bareTree(20 + k), treeM, n); for (let i = 0; i < n; i++) { let x, z; do { const a = r() * 7, d = 34 + 85 * r(); x = cos(a) * d; z = sin(a) * d; } while (abs(z) < 24); im.setMatrixAt(i, at(x, 0, z, 0, r() * 7, 0, 0.8 + 0.7 * r())); } im.frustumCulled = false; S.add(im); }
  const farm = (x, z, ry, s) => { const L = [], brick = new THREE.Color(0x8a5648), roof = new THREE.Color(0x5a4038), b = (w, h, d, px, py, pz, c = brick, rx = 0, rz = 0) => L.push([new THREE.BoxGeometry(w, h, d), at(px, py, pz, rx, 0, rz), c]);
    b(9, 3.4, 0.4, 0, 1.7, 3); b(9, 3.4, 0.4, 0, 1.7, -3); b(0.4, 4.6, 6, -4.5, 2.3, 0); b(0.4, 3.2, 6, 4.5, 1.6, 0); b(5, 0.18, 3.7, -2, 4.3, 1.5, roof, 0.62); b(3.2, 0.18, 3.7, -2.9, 4.3, -1.5, roof, -0.62); b(0.9, 3.4, 0.9, -3.2, 5, 0); for (const px of [-2.2, 0.4, 2.8]) b(0.9, 1.2, 0.5, px, 1.9, 0, new THREE.Color(0x14100e)); for (const px of [-2.2, 0.4, 2.8]) b(0.9, 1.2, 6.5, px, 1.9, 0, new THREE.Color(0x1c1614));
    const m = new THREE.Mesh(merge(L), frosted(std(0xffffff, 0.95, { vertexColors: true }), 0.85, 0.3, 0.7)); m.position.set(x, 0, z); m.rotation.y = ry; m.scale.setScalar(s); S.add(m); };
  farm(-17, -47, 0.4, 1.3); farm(24, 52, 3.6, 1.3); farm(66, -14, 1.2, 1.5);
  const church = (() => { const L = [], c = new THREE.Color(0x76706c), d = new THREE.Color(0x4a4442); L.push([new THREE.BoxGeometry(4, 15, 4), at(0, 7.5, 0), c], [new THREE.ConeGeometry(3.1, 9, 4), at(0, 19.4, 0, 0, PI / 4), d], [new THREE.BoxGeometry(6, 7, 13), at(0, 3.5, -8), c], [new THREE.CylinderGeometry(0.1, 3.7, 4, 4, 1), at(0, 8.8, -8, 0, PI / 4, 0, [1.2, 1, 2.5]), d]); const m = new THREE.Mesh(merge(L), frosted(std(0xffffff, 0.95, { vertexColors: true }), 0.8, 0.3, 0.7)); S.add(m); return m; })(); church.position.set(12, 0, -92); church.scale.setScalar(1.4);

  // Christmas trees with candles along the German parapet
  const treeG = xmasTree(4), treeMat = std(0xffffff, 0.8, { vertexColors: true, side: THREE.DoubleSide }), wax = new THREE.CylinderGeometry(0.011, 0.012, 0.07, 8), flameG = new THREE.SphereGeometry(0.017, 10, 8); flameG.scale(1, 1.9, 1);
  const glowT = glowTexture(), waxM = std(0xfff4dc, 0.6), flameM = new THREE.MeshBasicMaterial({ color: 0xffd98a, toneMapped: false, fog: false });
  const xt = [0, -1.45, 1.5, -2.95, 3.05, -4.6, 4.7, -7, 7.2, -10, 10.4, -14, 14.6, -19, 19.5, -25, 26].map((x, i) => {
    const g = new THREE.Group(), t = new THREE.Mesh(treeG, treeMat); t.castShadow = t.receiveShadow = true; g.add(t); g.position.set(x, BAG_Y - 0.01, -BAG_Z); g.rotation.y = i * 1.3; g.userData = { s: 0.62 + 0.08 * sin(i * 5), fl: [], i };
    CANDLES.forEach(([a, b, c]) => { const w = new THREE.Mesh(wax, waxM); w.position.set(a, b + 0.03, c); g.add(w); const f = new THREE.Mesh(flameG, flameM); f.position.set(a, b + 0.095, c); g.add(f); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true })); sp.position.copy(f.position); g.add(sp); g.userData.fl.push([f, sp]); });
    S.add(g); return g;
  });
  const candle = [-2.2, 0, 2.2].map((x) => { const l = new THREE.PointLight(0xffbd78, 0, 7, 1.6); l.position.set(x, 1.0, -BAG_Z + 0.35); S.add(l); return l; });
  // grow: how far each tree has popped up (0..1), lit: how bright the candles are
  const setTrees = (t, grow = 1, lit = 1) => xt.forEach((g) => { const k = typeof grow === 'function' ? grow(g.userData.i, g.position.x) : grow, q = g.userData; g.visible = k > 0.01; g.scale.setScalar(max(0.001, q.s * k)); q.fl.forEach(([f, sp], j) => { const fk = 0.82 + 0.18 * sin(t * 13 + j * 2.1 + q.i) * sin(t * 7.3 + j); f.visible = sp.visible = lit > 0.02 && k > 0.9; f.scale.set(1, 0.85 + 0.3 * fk, 1); sp.scale.setScalar(0.62 * fk * lit); sp.material.opacity = 0.85 * lit; }); });

  // lights and times of day
  const key = new THREE.DirectionalLight(0xffffff, 3), fill = new THREE.DirectionalLight(0xffffff, 0.8), rim = new THREE.DirectionalLight(0xffffff, 0.6), hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); key.castShadow = true; key.shadow.mapSize.set(3072, 3072); key.shadow.bias = -0.0003; S.add(key, key.target, fill, fill.target, rim, rim.target, hemi);
  const TIMES = {
    morning: { key: [0xffd6a0, 3.7], fill: [0xc9dcff, 0.9], rim: [0xffc890, 1.1], hemi: [0xd6e6ff, 0xd9c6b4, 1.25], fog: 0.0125, env: 0.32 },
    dusk: { key: [0xc4d4ea, 1.7], fill: [0x9fb6d8, 0.7], rim: [0xdfeaff, 0.8], hemi: [0xaebfd4, 0x6d7074, 1.2], fog: 0.0165, env: 0.26 },
    night: { key: [0x8fb0ff, 1.15], fill: [0x5a7fd6, 0.35], rim: [0x9fc0ff, 0.7], hemi: [0x31508f, 0x1a2440, 0.95], fog: 0.012, env: 0.12 },
  };
  // o: { x, z, r: what the shadows should cover, dir: where the main light comes from, y }
  const setTime = (name, o = {}) => {
    const T = TIMES[name]; sky.material.map = skies[name]; S.fog.color.set(HAZE[name]); S.fog.density = (o.fog ?? 1) * T.fog; key.color.set(T.key[0]); key.intensity = T.key[1]; fill.color.set(T.fill[0]); fill.intensity = T.fill[1]; rim.color.set(T.rim[0]); rim.intensity = T.rim[1]; hemi.color.set(T.hemi[0]); hemi.groundColor.set(T.hemi[1]); hemi.intensity = T.hemi[2]; S.environmentIntensity = T.env;
    const d = V(...(o.dir ?? [-0.6, 0.5, 0.6])).normalize(), R = o.r ?? 6, c = V(o.x ?? 0, o.y ?? 0.8, o.z ?? 0), sc = key.shadow.camera; key.target.position.copy(c); key.position.copy(c).addScaledVector(d, R * 3 + 20); sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 0.5; sc.far = R * 6 + 40; sc.updateProjectionMatrix(); key.shadow.normalBias = 0.003 + R * 0.0014;
    fill.target.position.copy(c); fill.position.copy(c).add(V(-d.x, 0.5, d.z).multiplyScalar(20)); rim.target.position.copy(c); rim.position.copy(c).add(V(-d.x * 0.7, 0.6, -d.z).multiplyScalar(20)); for (const l of [key, fill, rim]) l.target.updateMatrixWorld();
    candle.forEach((l) => { l.intensity = (o.candles ?? 0) * 5.5; });
  };
  const pt = puffTexture(), puffs = Array.from({ length: 80 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pt, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; S.add(s); return s; });
  return { S, sky, setTime, setTrees, xt, candle, wire, puffs, height, glowT, bags, trench };
}

// frosty 3D blades of grass around one spot, for close-ups
export function frostPatch(cx, cz, rx, rz, n, seed = 1, height = () => 0) {
  const g = new THREE.BufferGeometry(), w = 0.0034;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, -w * 0.8, 0.55, 0.12, w * 0.8, 0.55, 0.12, 0, 1, 0.42], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0.1, 0, 1, 0.1, 0, 1, 0.3], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([0.2, 0.24, 0.12, 0.2, 0.24, 0.12, 0.62, 0.69, 0.62, 0.62, 0.69, 0.62, 0.95, 1.0, 1.05], 3)); g.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const mat = std(0xffffff, 0.7, { side: THREE.DoubleSide, vertexColors: true }); mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  const m = new THREE.InstancedMesh(g, mat, n), r = rng(seed * 97 + 5), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  for (let i = 0; i < n; i++) { const a = r() * 2 * PI, d = sqrt(r()), k = d > 0.7 ? 1 - (d - 0.7) * 2.6 : 1, x = cx + cos(a) * d * rx, z = cz + sin(a) * d * rz, h = 0.05 * (0.45 + 0.9 * r()) * k; e.set((r() - 0.5) * 0.9 - 0.3, r() * 2 * PI, (r() - 0.5) * 0.9); q.setFromEuler(e); M.compose(V(x, height(x, z), z), q, V(1 + r() * 0.6, h, h)); m.setMatrixAt(i, M); m.setColorAt(i, col.setScalar(0.8 + 0.35 * r())); }
  m.receiveShadow = true; m.frustumCulled = false; m.visible = false; return m;
}

// ---------------------------------------------------------------- the big crowd: real soldiers frozen in a few poses, drawn hundreds of times
const RUNS = 10, CHEER = { ...POSES.stand, shX: [2.75, 2.6], shZ: [-0.35, 0.35], elX: [0.25, 0.35], hipX: [0.12, -0.1], knee: [-0.25, -0.3], headX: 0.1 };
export const POSE_ID = { run: (p) => ((floor(p / (2 * PI) * RUNS) % RUNS) + RUNS) % RUNS, cheer: RUNS, cheer2: RUNS + 1, stand: RUNS + 2, walk: RUNS + 3 };
export function makeCrowd(renderer, cap = 230) {
  const poses = [...Array.from({ length: RUNS }, (_, i) => ({ ...runPose((i + 0.5) / RUNS * 2 * PI), torsoX: -0.14 })), CHEER, { ...CHEER, shX: [2.9, 1.2], elX: [0.2, 1.4], hipX: [0.5, 0.1], knee: [-0.9, -0.2] }, POSES.stand, mixPose(POSES.stand, runPose(1.2), 0.45)];
  const teams = [{ cloth: '#81714a', trousers: 0x7a6b46, legs: 'puttees', legColor: 0x8c7c55, hat: 'service', hatColor: 0x85754c, boots: 0x3a2417 }, { cloth: '#75807c', trousers: 0x6a7471, legs: 'jackboots', legColor: 0x3a261a, hat: 'field', hatColor: 0x7c8783, boots: 0x2b1b12 }];
  const G = new THREE.Group(), sets = [], head = new THREE.SphereGeometry(1, 12, 10), v = V(0, 0, 0);
  teams.forEach((T, ti) => {
    const h = makeAthlete(renderer, { quality: 3.4, faceQ: 2.6, teeth: true, uniform: { ...T, scarf: undefined }, hat: T.hat, hatColor: T.hatColor, hairStyle: 'fade', boots: T.boots, skin: 0xf0b088, hair: ti ? 0x9a6a3a : 0x4a2c18 });
    setFace(h, { smile: 1, brow: 0.5 });
    poses.forEach((p) => {
      h.holder.position.set(0, 0, 0); h.root.rotation.set(0, 0, 0); applyPose(h, p); h.holder.updateMatrixWorld(true); const L = [];
      for (const [name, m] of Object.entries(h.mesh)) {
        if (name === 'buttons') continue; const g = m.geometry, col = m.material.map ? new THREE.Color(T.cloth) : m.material.color;
        if (!m.isSkinnedMesh) { L.push([g, m.matrixWorld.clone(), col]); continue; }
        m.skeleton.update(); const pos = g.attributes.position, out = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld); out.set([v.x, v.y, v.z], i * 3); }
        const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(out, 3)); q.setIndex(g.index); if (g.attributes.color) q.setAttribute('color', g.attributes.color); q.computeVertexNormals(); L.push([q, null, col]);
      }
      // a real, happy face, with simple eyes: white, coloured and black balls inside each other
      const eye = (e, r, d, c) => L.push([head, e.matrixWorld.clone().multiply(at(0, 0, -d, 0, 0, 0, r)), new THREE.Color(c)]); L.push([h.face.geometry, h.face.matrixWorld.clone(), null]);
      for (const e of h.eyes) { eye(e, 0.0335, 0, 0xf4f0ea); eye(e, 0.0215, 0.0142, ti ? 0x3f7a9a : 0x5b3a1c); eye(e, 0.0125, 0.0235, 0x0b0908); }
      const im = new THREE.InstancedMesh(merge(L), std(0xffffff, 0.9, { vertexColors: true }), cap); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; for (let i = 0; i < cap; i++) im.setColorAt(i, new THREE.Color(1, 1, 1)); G.add(im); sets.push(im);
    });
  });
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0), s3 = V(1, 1, 1), c = new THREE.Color();
  // list of { x, y, z, yaw, pose, team, s, tint }
  const set = (list) => { for (const m of sets) m.count = 0; for (const a of list) { const m = sets[a.team * poses.length + a.pose]; if (m.count >= cap) continue; q.setFromAxisAngle(up, a.yaw); M.compose(V(a.x, a.y ?? 0, a.z), q, s3.setScalar(a.s ?? 1)); m.setMatrixAt(m.count, M); m.setColorAt(m.count, c.setScalar(a.tint ?? 1)); m.count++; } for (const m of sets) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } };
  return { group: G, set };
}
