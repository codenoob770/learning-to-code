// Pickles: a small, fluffy, black and white collie cross. A cartoon stand-in for the real dog.
// Like the people in soccer-short/scene/athlete.js he is sculpted from distance functions and moves on a skeleton.
// The fur is thousands of little tufts that lie along the body. He faces -z, like everybody else.
//   const d = makeDog(renderer); setDog(d, { sit: 1, headZ: 0.2, tongue: 1, wag: t, ... })
import * as THREE from 'three';
import { polygonize, smin, smax, ell, cone, ao } from '/soccer-short/scene/athlete.js';
import { rng } from '/soccer-short/scene/world.js';

const { sin, cos, abs, sqrt, hypot, max, min, exp, PI, atan2, acos } = Math;
const cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix3 = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const wob = (x, y, z) => sin(x * 47 + 3 * sin(y * 31)) * sin(y * 53 + 2 * sin(z * 29)) * sin(z * 41 + 1.7); // uneven edges between black and white

const BLACK = [0.03, 0.029, 0.036], WHITE = [0.93, 0.9, 0.84];

// ---------------------------------------------------------------- body (standing, paws on y = 0)
const FL = [[0.08, 0.37, -0.2], [0.083, 0.215, -0.17], [0.083, 0.072, -0.187]];   // shoulder, elbow, wrist
const RL = [[0.082, 0.36, 0.2], [0.095, 0.225, 0.165], [0.092, 0.1, 0.255]];      // hip, knee, hock
const TAIL = [[0, 0.46, 0.31], [0, 0.505, 0.41], [0, 0.585, 0.485], [0, 0.685, 0.51], [0, 0.75, 0.485]];
function sdTorso(x, y, z) {
  let d = ell(x, y, z, 0, 0.4, -0.17, 0.118, 0.142, 0.155);
  d = smin(d, ell(x, y, z, 0, 0.41, 0.03, 0.101, 0.112, 0.2), 0.06);
  d = smin(d, ell(x, y, z, 0, 0.405, 0.205, 0.106, 0.12, 0.122), 0.06);
  d = smin(d, ell(x, y, z, 0, 0.43, -0.265, 0.088, 0.125, 0.075), 0.05);             // chest ruff
  return smin(d, cone(x, y, z, 0, 0.47, -0.235, 0.096, 0, 0.62, -0.3, 0.076), 0.05);  // neck
}
function sdLegs(x, y, z) {
  const ax = abs(x);
  let f = cone(ax, y, z, ...FL[0], 0.056, ...FL[1], 0.04); f = smin(f, cone(ax, y, z, ...FL[1], 0.039, ...FL[2], 0.032), 0.02);
  f = smin(f, ell(ax, y, z, 0.084, 0.034, -0.206, 0.041, 0.034, 0.056), 0.022);
  f = smax(f, -y + 0.001, 0.006);
  for (const o of [-0.0145, 0.0145]) f = smax(f, -cone(ax, y, z, 0.084 + o, 0.036, -0.272, 0.0028, 0.084 + o, 0.012, -0.266, 0.0028), 0.006); // toes
  let r = ell(ax, y, z, 0.082, 0.33, 0.2, 0.062, 0.11, 0.095); r = smin(r, cone(ax, y, z, 0.09, 0.27, 0.185, 0.052, ...RL[2], 0.032), 0.04);
  r = smin(r, cone(ax, y, z, ...RL[2], 0.031, 0.09, 0.05, 0.25, 0.03), 0.02); r = smin(r, ell(ax, y, z, 0.09, 0.034, 0.226, 0.039, 0.034, 0.055), 0.022);
  r = smax(r, -y + 0.001, 0.006);
  for (const o of [-0.0135, 0.0135]) r = smax(r, -cone(ax, y, z, 0.09 + o, 0.036, 0.161, 0.0028, 0.09 + o, 0.012, 0.167, 0.0028), 0.006);
  return min(f, r);
}
function sdTail(x, y, z) {
  const R = [0.034, 0.048, 0.056, 0.044, 0.012]; let d = 1;
  for (let i = 0; i < 4; i++) d = smin(d, cone(x, y, z, ...TAIL[i], R[i], ...TAIL[i + 1], R[i + 1]), 0.03);
  return d;
}
const sdBody = (x, y, z) => { let d = smin(sdTorso(x, y, z), sdLegs(x, y, z), 0.035); if (z > 0.2) d = smin(d, sdTail(x, y, z), 0.02); return d; };
function whiteBody(x, y, z) { // 0 black .. 1 white
  const w = 0.016 * wob(x, y, z), ax = abs(x);
  let f = ss(0.29, 0.25, y + w - 0.12 * max(0, z - 0.05));                                       // socks and tummy
  if (z < -0.1) f = max(f, ss(0.33, 0.3, y + w));
  f = max(f, ss(-0.255, -0.285, z + 0.35 * ax + w * 1.4 - 0.25 * max(0, y - 0.5)));               // chest
  f = max(f, ss(0.034, 0.022, abs((y - 0.56) * 0.9 + (z + 0.27) * 0.55) + w) * (z < -0.12 && y > 0.46 ? 1 : 0)); // collar of white fur
  if (z > 0.35) f = max(f, ss(0.615, 0.655, y + w));                                             // tip of the tail
  if (z > 0.1 && z < 0.34 && y < 0.36 && y > 0.2) f = min(f, ss(0.255, 0.225, y + w));             // black trousers
  return f;
}

// ---------------------------------------------------------------- skeleton
const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR', 'hiL', 'knL', 'hoL', 'hiR', 'knR', 'hoR', 'ta1', 'ta2', 'ta3'];
const BI = Object.fromEntries(BONES.map((b, i) => [b, i]));
const HEAD_AT = [0, 0.625, -0.3], POS = { hips: [0, 0.4, 0.2], spine: [0, 0.41, 0.06], chest: [0, 0.41, -0.1], neck: [0, 0.48, -0.225], head: HEAD_AT, ta1: TAIL[0], ta2: TAIL[1], ta3: TAIL[2] };
for (const [n, s] of [['L', -1], ['R', 1]]) { const m = (p) => [p[0] * s, p[1], p[2]]; Object.assign(POS, { ['sh' + n]: m(FL[0]), ['el' + n]: m(FL[1]), ['wr' + n]: m(FL[2]), ['hi' + n]: m(RL[0]), ['kn' + n]: m(RL[1]), ['ho' + n]: m(RL[2]) }); }
const PARENT = { hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', ta1: 'hips', ta2: 'ta1', ta3: 'ta2' };
for (const n of ['L', 'R']) Object.assign(PARENT, { ['sh' + n]: 'chest', ['el' + n]: 'sh' + n, ['wr' + n]: 'el' + n, ['hi' + n]: 'hips', ['kn' + n]: 'hi' + n, ['ho' + n]: 'kn' + n });
const seg = (x, y, z, a, b, r) => cone(x, y, z, ...a, r, ...b, r);
function near(x, y, z) { // distance to every bone that may move this point
  const L = [['hips', seg(x, y, z, [0, 0.41, 0.24], [0, 0.41, 0.14], 0.07)], ['spine', seg(x, y, z, [0, 0.41, 0.07], [0, 0.41, -0.04], 0.07)], ['chest', seg(x, y, z, [0, 0.42, -0.12], [0, 0.42, -0.22], 0.08)]];
  if (y > 0.4 && z < -0.08) L.push(['neck', seg(x, y, z, [0, 0.53, -0.255], [0, 0.58, -0.28], 0.06)], ['head', seg(x, y, z, [0, 0.66, -0.3], [0, 0.7, -0.31], 0.05)]);
  const n = x < 0 ? 'L' : 'R', q = [abs(x), y, z];
  if (z < -0.05 && y < 0.42) L.push(['sh' + n, seg(...q, [0.082, 0.33, -0.193], [0.083, 0.24, -0.175], 0.04)], ['el' + n, seg(...q, [0.083, 0.19, -0.173], [0.083, 0.1, -0.184], 0.03)], ['wr' + n, seg(...q, [0.084, 0.045, -0.19], [0.084, 0.03, -0.23], 0.03)]);
  if (z > 0.05 && y < 0.42) L.push(['hi' + n, seg(...q, [0.085, 0.32, 0.195], [0.093, 0.25, 0.175], 0.05)], ['kn' + n, seg(...q, [0.094, 0.2, 0.185], [0.093, 0.13, 0.235], 0.035)], ['ho' + n, seg(...q, [0.091, 0.07, 0.253], [0.09, 0.03, 0.21], 0.03)]);
  if (z > 0.28 && y > 0.42) L.push(['ta1', seg(x, y, z, [0, 0.47, 0.33], [0, 0.5, 0.4], 0.035)], ['ta2', seg(x, y, z, [0, 0.52, 0.425], [0, 0.575, 0.475], 0.045)], ['ta3', seg(x, y, z, [0, 0.61, 0.495], [0, 0.73, 0.5], 0.035)]);
  return L;
}
function weigh(x, y, z) {
  const w = near(x, y, z).map(([b, d]) => [BI[b], 1 / (max(0, d) + 0.016) ** 4]).sort((a, b) => b[1] - a[1]).slice(0, 4);
  while (w.length < 4) w.push([0, 0]); const s = w.reduce((a, b) => a + b[1], 0); return w.map(([i, v]) => [i, v / s]);
}

// ---------------------------------------------------------------- mesh + tufts of fur
// spec(x, y, z, n) -> { len, w } or null for bald spots; flow(x, y, z) -> the direction the hair lies in
function furry(M, { sd, color, spec, flow, count, seed, skin, aoR = 0.09, aoMin = 0.45 }) {
  const n = M.P.length / 3, P = Array.from(M.P), N = Array.from(M.N), I = Array.from(M.I), col = [], si = [], sw = [], r = rng(seed);
  const push = (x, y, z) => { if (!skin) return; const w = skin(x, y, z); for (const [i, v] of w) { si.push(i); sw.push(v); } };
  for (let q = 0; q < n; q++) { const x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2], k = aoMin + (1 - aoMin) * ao(sd, x, y, z, N[q * 3], N[q * 3 + 1], N[q * 3 + 2], aoR), c = color(x, y, z); col.push(c[0] * k, c[1] * k, c[2] * k); push(x, y, z); }
  // pick points evenly over the surface
  const T = M.I.length / 3, cum = new Float32Array(T); let A = 0; const v = (i, k) => M.P[M.I[i] * 3 + k];
  for (let t = 0; t < T; t++) { const a = t * 3, ux = v(a + 1, 0) - v(a, 0), uy = v(a + 1, 1) - v(a, 1), uz = v(a + 1, 2) - v(a, 2), wx = v(a + 2, 0) - v(a, 0), wy = v(a + 2, 1) - v(a, 1), wz = v(a + 2, 2) - v(a, 2); A += hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2; cum[t] = A; }
  for (let k = 0; k < count; k++) {
    const g = ((k + r()) / count) * A; let lo = 0, hi = T - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < g) lo = m + 1; else hi = m; }
    let a = r(), b = r(); if (a + b > 1) { a = 1 - a; b = 1 - b; } const c = 1 - a - b, q = [0, 1, 2].map((e) => M.I[lo * 3 + e]), at = (B, e) => B[q[0] * 3 + e] * c + B[q[1] * 3 + e] * a + B[q[2] * 3 + e] * b;
    const x = at(M.P, 0), y = at(M.P, 1), z = at(M.P, 2); let nx = at(M.N, 0), ny = at(M.N, 1), nz = at(M.N, 2); const nl = hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    const sp = spec(x, y, z, nx, ny, nz); if (!sp || r() > (sp.keep ?? 1)) continue;
    let [fx, fy, fz] = flow(x, y, z, nx, ny, nz); fx += (r() - 0.5) * 0.5; fy += (r() - 0.5) * 0.5; fz += (r() - 0.5) * 0.5; const dn = fx * nx + fy * ny + fz * nz; fx -= nx * dn; fy -= ny * dn; fz -= nz * dn; const fl = hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    const sx = ny * fz - nz * fy, sy = nz * fx - nx * fz, sz = nx * fy - ny * fx, len = sp.len * (0.7 + 0.6 * r()), w = sp.w * (0.8 + 0.4 * r()), up = sp.up ?? 0.35;
    const o = P.length / 3, base = -0.004, cc = color(x, y, z), kk = (aoMin + (1 - aoMin) * ao(sd, x, y, z, nx, ny, nz, aoR)) * (0.84 + 0.32 * r()), lum = cc[0] > 0.4;
    const put = (px, py, pz, ax, ay, az, f) => { P.push(px, py, pz); const l = hypot(ax, ay, az) || 1; N.push(ax / l, ay / l, az / l); col.push(cc[0] * kk * f, cc[1] * kk * f, cc[2] * kk * f); };
    put(x - sx * w + nx * base, y - sy * w + ny * base, z - sz * w + nz * base, nx - sx * 0.5, ny - sy * 0.5, nz - sz * 0.5, lum ? 0.86 : 0.8);
    put(x + sx * w + nx * base, y + sy * w + ny * base, z + sz * w + nz * base, nx + sx * 0.5, ny + sy * 0.5, nz + sz * 0.5, lum ? 0.86 : 0.8);
    const m = 0.45 * len; put(x + fx * m + nx * (len * up * 0.42 + 0.35 * w), y + fy * m + ny * (len * up * 0.42 + 0.35 * w), z + fz * m + nz * (len * up * 0.42 + 0.35 * w), nx, ny, nz, 1);
    const b2 = (r() - 0.5) * 0.4 * len; put(x + fx * len + nx * len * up * 0.55 + sx * b2, y + fy * len + ny * len * up * 0.55 + sy * b2, z + fz * len + nz * len * up * 0.55 + sz * b2, nx + fx * 0.6, ny + fy * 0.6, nz + fz * 0.6, lum ? 1.04 : 1.7);
    I.push(o, o + 2, o + 1, o, o + 3, o + 2, o + 1, o + 2, o + 3);
    if (skin) { const wt = skin(x, y, z); for (let e = 0; e < 4; e++) for (const [i, u] of wt) { si.push(i); sw.push(u); } }
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (skin) { G.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); G.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); }
  G.setIndex(I); return G;
}
function smoothMesh(M, times = 1) { // even out creases a little
  const n = M.P.length / 3, { I } = M;
  for (let it = 0; it < times; it++) { const A = new Float32Array(n * 3), c = new Float32Array(n); for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = I[t + k], b = I[t + (k + 1) % 3]; for (let d = 0; d < 3; d++) { A[a * 3 + d] += M.P[b * 3 + d]; A[b * 3 + d] += M.P[a * 3 + d]; } c[a]++; c[b]++; } for (let i = 0; i < n; i++) if (c[i]) for (let d = 0; d < 3; d++) M.P[i * 3 + d] += (A[i * 3 + d] / c[i] - M.P[i * 3 + d]) * 0.5; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(M.P, 3)); g.setIndex(I); g.computeVertexNormals(); M.N = g.attributes.normal.array; return M;
}

// ---------------------------------------------------------------- the head (its own little space: 0,0,0 is where it meets the neck)
// expression: open (jaw 0..1), smile (-0.5..1), blink (0..1), brow (-1 worried/angry .. 1 surprised), wide (0..1)
const EYE = { x: 0.0475, y: 0.094, z: -0.0735, r: 0.0305 };
const REST = { open: 0, smile: 0.5, blink: 0, brow: 0, wide: 0 };
function headField(E) {
  const { open, smile, blink, brow, wide } = E, a = 0.5 * open, ca = cos(a), sa = sin(a), parts = {};
  const lids = (ax, y, z) => {
    const ex = ax - EYE.x, ey = y - EYE.y, ez = z - EYE.z - 0.008 * blink, r = hypot(ex, ey, ez), c = ex / EYE.r, al = sqrt(max(0, 1 - (c * 0.97) ** 2)), shut = 1 - blink;
    const top = EYE.r * ((0.62 + 0.26 * wide + 0.08 * brow) * al + 0.12 * min(0, brow) * c) * shut - (0.008 - 0.007 * c * c) * blink, bot = -EYE.r * ((0.66 + 0.14 * wide - 0.16 * max(0, smile - 0.4)) * al) * shut - (0.0085 - 0.007 * c * c) * blink;
    const op = max(ey - top, bot - ey), sh = r - (EYE.r + 0.0034); parts.rim = ez < 0.006 && r < EYE.r + 0.0085 ? max(0, op) : 1; return ez < 0.008 ? smax(sh, -op, 0.0025) : sh;
  };
  const sd = (x, y, z) => {
    const ax = abs(x);
    let d = ell(x, y, z, 0, 0.09, 0.006, 0.1, 0.092, 0.1);                                            // skull
    d = smin(d, ell(ax, y, z, 0.058, 0.044, -0.012, 0.05, 0.05, 0.062), 0.035);                        // fluffy cheeks
    d = smin(d, cone(x, y, z, 0, -0.03, 0.03, 0.075, 0, 0.04, 0.012, 0.07), 0.04);                     // into the neck
    d = smax(d, -ell(ax, y, z, EYE.x, EYE.y + 0.002, -0.112, 0.03, 0.026, 0.017), 0.018);
    let m = cone(x, y, z, 0, 0.056, -0.07, 0.046, 0, 0.053, -0.148, 0.032); m = smin(m, ell(ax, y, z, 0.0185, 0.0375, -0.146, 0.0265, 0.0225 + 0.002 * smile, 0.033), 0.012); // muzzle with two round cheeks
    m = smax(m, -cone(x, y, z, 0, 0.05, -0.19, 0.0022, 0, 0.016, -0.178, 0.0022), 0.006);              // the little line below the nose
    const jy = y - 0.03, jz = z + 0.035, yy = 0.03 + jy * ca - jz * sa, zz = -0.035 + jy * sa + jz * ca; // the jaw swings open
    let j = cone(x, yy, zz, 0, 0.017, -0.05, 0.032, 0, 0.012, -0.138, 0.0205); j = smax(j, yy - 0.026, 0.006);
    parts.in = ell(x, y, z, 0, 0.024 - 0.012 * open, -0.115, 0.03, 0.004 + 0.02 * open, 0.05);
    if (open > 0.05) { m = smax(m, -parts.in, 0.004); j = smax(j, -ell(x, yy, zz, 0, 0.03, -0.112, 0.021, 0.0125, 0.045), 0.004); }
    parts.m = m; parts.j = j;
    d = smin(d, m, 0.03); d = z < -0.09 ? smin(d, j, 0.0035) : smin(d, j, 0.0035 + 0.02 * ss(-0.09, -0.05, z));
    // the smile runs from the muzzle up into the cheeks
    const u = cl((-0.075 - z) / 0.05), cy = 0.021 + (0.012 + 0.018 * smile) * (1 - u) ** 1.5; parts.smile = z > -0.135 && z < -0.066 && ax > 0.02 ? abs(y - cy) : 1;
    d = smin(d, lids(ax, y, z), 0.005);
    return d;
  };
  return { sd, parts };
}
const browSpot = (ax, y, E) => ((ax - 0.0425) / 0.0135) ** 2 + ((y - 0.143 - 0.011 * E.brow - 0.35 * (ax - 0.0425) * min(0, E.brow)) / 0.0068) ** 2; // two pale dots that work like eyebrows
function headColor(x, y, z, E) {
  const ax = abs(x), w = 0.007 * wob(x * 1.3, y * 1.3, z * 1.3);
  const blaze = ss(0.004, -0.004, ax - (0.0135 + 0.055 * ss(0.12, 0.055, y) + 0.05 * ss(-0.075, -0.115, z) + 0.012 * ss(0.15, 0.2, y)) + w);
  const low = ss(0.052, 0.036, y - 0.15 * ax + w + 0.12 * max(0, z)); // white chin and cheeks
  return max(z < 0.06 ? blaze : 0, low, 0.8 * ss(1.25, 0.7, browSpot(ax, y, E)) * (z < -0.03 ? 1 : 0));
}
function headGeo(E) {
  const F = headField(E), M = smoothMesh(polygonize(F.sd, [-0.122, -0.115, -0.2], [0.122, 0.196, 0.124], 0.0023), 1), n = M.P.length / 3, col = new Float32Array(n * 3);
  for (let q = 0; q < n; q++) {
    const x = M.P[q * 3], y = M.P[q * 3 + 1], z = M.P[q * 3 + 2]; F.sd(x, y, z); const p = F.parts;
    let c = mix3(BLACK, WHITE, headColor(x, y, z, E)); const k = 0.6 + 0.4 * ao(F.sd, x, y, z, M.N[q * 3], M.N[q * 3 + 1], M.N[q * 3 + 2], 0.03);
    if (z < -0.095) c = mix3(c, [0.95, 0.72, 0.68], 0.28 * exp(-(((y - 0.052) / 0.02) ** 2)) * ss(-0.12, -0.17, z)); // a hint of pink round the nose
    if (E.open > 0.05 && z < -0.05) c = mix3(c, [0.24, 0.035, 0.045], ss(0.0035, 0.0008, p.in));
    if (z < -0.06) c = mix3(c, [0.035, 0.022, 0.024], 0.95 * ss(0.0042, 0.0016, abs(p.m - p.j)) * ss(0.006, 0.002, min(p.m, p.j)) * (z < -0.085 && y > 0.013 ? 1 : 0));
    c = mix3(c, [0.035, 0.022, 0.024], 0.92 * ss(0.0048, 0.0022, p.smile)); c = mix3(c, [0.012, 0.01, 0.012], ss(0.0066, 0.0036, p.rim));
    col[q * 3] = c[0] * k; col[q * 3 + 1] = c[1] * k; col[q * 3 + 2] = c[2] * k;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(M.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(M.N, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(M.I); return g;
}
function eyeTexture() { // big brown puppy eyes
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), cx = 256, cy = 128, R = 80;
  const s = x.createLinearGradient(0, 40, 0, 150); s.addColorStop(0, '#b9aaa4'); s.addColorStop(1, '#f7f4ef'); x.fillStyle = s; x.fillRect(0, 0, 512, 256);
  const g = x.createLinearGradient(0, cy - R, 0, cy + R); g.addColorStop(0, '#3a1c0a'); g.addColorStop(0.5, '#7d4418'); g.addColorStop(1, '#d08a3c');
  x.fillStyle = '#1d0d05'; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill(); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R - 7, 0, 7); x.fill(); x.fillStyle = '#060404'; x.beginPath(); x.arc(cx, cy, 46, 0, 7); x.fill();
  x.fillStyle = '#fff'; x.beginPath(); x.arc(cx - 25, cy - 27, 16, 0, 7); x.fill(); x.globalAlpha = 0.7; x.beginPath(); x.arc(cx + 24, cy + 26, 8, 0, 7); x.fill(); x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---------------------------------------------------------------- put him together
export function makeDog(renderer, opt = {}) {
  const fur = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }), holder = new THREE.Group(), root = new THREE.Group(); holder.add(root);
  const B = {}; for (const b of BONES) { const p = PARENT[b], o = new THREE.Bone(), q = p ? POS[p] : [0, 0, 0]; o.position.set(POS[b][0] - q[0], POS[b][1] - q[1], POS[b][2] - q[2]); (p ? B[p] : root).add(o); B[b] = o; }
  holder.updateMatrixWorld(true);
  const M = smoothMesh(polygonize(sdBody, [-0.17, -0.01, -0.36], [0.17, 0.79, 0.58], 0.0088), 1);
  const g = furry(M, {
    sd: sdBody, seed: 11, count: 15000, skin: weigh, color: (x, y, z) => mix3(BLACK, WHITE, whiteBody(x, y, z)),
    spec: (x, y, z) => { if (y < 0.055) return null; if (y > 0.64 && z < -0.2) return null; if (z < -0.1 && abs((y - 0.548) * 0.87 + (z + 0.25) * 0.5) < 0.011) return null; if (y < 0.2) return { len: z > 0 ? 0.017 : 0.02, w: 0.006, up: 0.18, keep: 0.8 }; if (z > 0.33) return { len: 0.062, w: 0.0095, up: 0.5 }; if (z < -0.2) return { len: 0.056, w: 0.0105, up: 0.42 }; if (y < 0.33) return { len: 0.046, w: 0.009, up: 0.35 }; return { len: 0.036, w: 0.0095, up: 0.3 }; },
    flow: (x, y, z) => (z > 0.33 ? [x * 4, 0.45, 0.8] : z < -0.22 ? [x * 3, -1, 0.25] : y < 0.33 ? [0, -0.9, 0.5] : [x * 1.5, -0.42, 1]),
  });
  const body = new THREE.SkinnedMesh(g, fur); body.castShadow = body.receiveShadow = true; body.frustumCulled = false; root.add(body); body.updateMatrixWorld(true);
  body.bind(new THREE.Skeleton(BONES.map((b) => B[b])), new THREE.Matrix4());
  // head
  const hs = new THREE.Group(); hs.scale.setScalar(1.18); B.head.add(hs);
  const face = new THREE.Mesh(new THREE.BufferGeometry(), fur); face.castShadow = face.receiveShadow = true; hs.add(face);
  const F0 = headField(REST), tuftM = polygonize(F0.sd, [-0.122, -0.115, -0.2], [0.122, 0.196, 0.124], 0.006), onlyTufts = furry(tuftM, {
    sd: F0.sd, seed: 5, count: 5200, aoR: 0.03, aoMin: 0.6, color: (x, y, z) => mix3(BLACK, WHITE, headColor(x, y, z, REST)),
    spec: (x, y, z) => { const ax = abs(x), e = hypot(ax - EYE.x, y - EYE.y, z - EYE.z); if (z < -0.045 && ax < 0.09 && abs(y - 0.021 - 0.021 * (1 - cl((-0.075 - z) / 0.05)) ** 1.5) < 0.0095) return null; if (z < -0.085 || e < 0.047 || (z < -0.05 && y < 0.05 && ax < 0.045)) return null; const f = ss(-0.07, 0.0, z); if (y < 0.07) return { len: 0.016 + 0.034 * f, w: 0.0058 + 0.002 * f, up: 0.2 + 0.25 * f }; return { len: 0.012 + 0.014 * f, w: 0.005 + 0.002 * f, up: 0.2 }; },
    flow: (x, y, z) => (y < 0.07 ? [x * 9, -0.75, 0.75] : [x * 5, 0.05, 1]),
  });
  const n0 = tuftM.P.length / 3 | 0, idx = Array.from(onlyTufts.index.array).slice(tuftM.I.length); onlyTufts.setIndex(idx); void n0;
  const tufts = new THREE.Mesh(onlyTufts, fur); tufts.castShadow = tufts.receiveShadow = true; hs.add(tufts);
  const nose = new THREE.Mesh((() => { const sd = (x, y, z) => { const ax = abs(x); let d = ell(x, y, z, 0, 0.0715, -0.177, 0.0235, 0.0165, 0.0165); d = smin(d, ell(x, y, z, 0, 0.0605, -0.18, 0.0095, 0.012, 0.01), 0.01); return smax(d, -ell(ax, y, z, 0.0135, 0.068, -0.194, 0.0048, 0.0042, 0.008), 0.004); }, m = polygonize(sd, [-0.03, 0.045, -0.2], [0.03, 0.095, -0.155], 0.0016), q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(m.P, 3)); q.setAttribute('normal', new THREE.BufferAttribute(m.N, 3)); q.setIndex(m.I); return q; })(), new THREE.MeshStandardMaterial({ color: 0x0d0b0d, roughness: 0.26 })); nose.castShadow = true; hs.add(nose);
  // tongue: a soft strip that hangs over the lower lip
  const tongue = new THREE.Group(); hs.add(tongue); tongue.position.set(0, 0.03, -0.035); const tm = new THREE.Mesh((() => { const sd = (x, y, z) => { const c = 0.0025 * exp(-((x / 0.004) ** 2)); let d = ell(x, y, z, 0, -0.004, -0.07, 0.0165, 0.0055, 0.05); d = smin(d, ell(x, y, z, 0, -0.0085, -0.118, 0.0172, 0.006, 0.018), 0.01); d = smin(d, ell(x, y, z, 0, -0.031, -0.1285, 0.017, 0.0255, 0.006), 0.012); return d + c; }, m = polygonize(sd, [-0.025, -0.066, -0.145], [0.025, 0.01, -0.01], 0.002), q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(m.P, 3)); q.setAttribute('normal', new THREE.BufferAttribute(m.N, 3)); q.setIndex(m.I); return q; })(), new THREE.MeshStandardMaterial({ color: 0xe8707e, roughness: 0.38 })); tm.castShadow = true; tongue.add(tm);
  const etex = eyeTexture(), eyes = [-1, 1].map((s) => { const m = new THREE.Mesh(new THREE.SphereGeometry(EYE.r, 28, 20), new THREE.MeshStandardMaterial({ map: etex, roughness: 0.1 })), q = new THREE.Group(); q.position.set(s * EYE.x, EYE.y, EYE.z); m.rotation.y = PI / 2; q.add(m); hs.add(q); return q; });
  // ears: half up, with floppy tips
  const earG = (() => {
    const sd = (x, y, z) => { const f = (a, b, c, d, r1, r2) => cone(x, y, z * 2.1, a[0], a[1], a[2] * 2.1, r1, b[0], b[1], b[2] * 2.1, r2) * 0.62; void f; let d = cone(x, y, z * 2, 0, -0.012, 0.004, 0.036, 0.016, 0.052, -0.004, 0.027) * 0.6; return smin(d, cone(x, y * 1.0, z * 1.5, 0.017, 0.056, -0.012, 0.0245, 0.036, 0.014, -0.066, 0.0085) * 0.72, 0.014); };
    const m = smoothMesh(polygonize(sd, [-0.05, -0.06, -0.075], [0.07, 0.1, 0.04], 0.0036), 1);
    return furry(m, { sd, seed: 8, count: 700, aoR: 0.02, aoMin: 0.6, color: () => BLACK, spec: () => ({ len: 0.02, w: 0.005, up: 0.22 }), flow: (x, y, z) => (z < -0.02 ? [0.4, -0.8, -0.7] : [0.2, 1, -0.1]) });
  })();
  const ears = [-1, 1].map((s) => { const q = new THREE.Group(), m = new THREE.Mesh(earG, fur); m.scale.x = s; m.castShadow = m.receiveShadow = true; q.position.set(s * 0.062, 0.158, 0.008); q.add(m); hs.add(q); return q; });
  fur.side = THREE.DoubleSide; fur.shadowSide = THREE.FrontSide; fur.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; // hairs are lit the same from both sides
  // collar with a gold tag
  const collar = new THREE.Group(); B.neck.add(collar); collar.position.set(0, 0.062, -0.03); collar.rotation.x = 0.52; const band = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.0125, 14, 48), new THREE.MeshStandardMaterial({ color: opt.collar ?? 0xd4202a, roughness: 0.45 })); band.rotation.x = PI / 2; band.scale.set(1, 1, 1.5); band.castShadow = true; collar.add(band);
  const tag = new THREE.Group(); tag.position.set(0, -0.012, -0.126); collar.add(tag); const tagM = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.005, 28), new THREE.MeshStandardMaterial({ color: 0xffc23a, roughness: 0.25, metalness: 0.7 })); tagM.rotation.x = PI / 2 - 0.2; tagM.position.y = -0.022; tagM.castShadow = true; tag.add(tagM);
  const d = { holder, root, band, B, body, hs, face, tufts, nose, tongue, eyes, ears, collar, tag, fur, faces: new Map() };
  holder.scale.setScalar(opt.scale ?? 1.12);
  setDog(d, {}); return d;
}
export function dogFace(d, e = {}) {
  const E = { ...REST, ...e }, r = (v) => Math.round(v * 8) / 8; for (const k of Object.keys(REST)) E[k] = r(E[k]);
  const key = Object.keys(REST).map((k) => E[k].toFixed(2)).join(); if (!d.faces.has(key)) d.faces.set(key, headGeo(E)); d.face.geometry = d.faces.get(key);
  for (const g of d.eyes) { g.visible = E.blink < 0.95; g.rotation.set((e.eyeY ?? 0) * 0.4, -(e.eyeX ?? 0) * 0.4, 0); }
  const T = e.tongue ?? 0; d.tongue.visible = T > 0.02 || E.open > 0.1; d.tongue.rotation.x = -0.5 * E.open * 0.92 - 0.02; d.tongue.scale.set(0.9 + 0.1 * T, 1, 0.62 + 0.38 * T); d.tongue.position.y = 0.0265;
}
// two-bone leg: put the paw where we want it. Angles are measured from straight down, positive towards +z
const ang = (y, z) => atan2(z, -y);
function leg(d, names, bind, par, J, T, bend, paw = 0) {
  const [a, b, c] = bind, L1 = hypot(b[1] - a[1], b[2] - a[2]), L2 = hypot(c[1] - b[1], c[2] - b[2]), dy = T[0] - J[0], dz = T[1] - J[1], D = cl(hypot(dy, dz), abs(L1 - L2) + 0.004, L1 + L2 - 0.0005);
  const u = ang(dy, dz) + bend * acos(cl((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1)), ey = J[0] - L1 * cos(u), ez = J[1] + L1 * sin(u), l = ang(T[0] - ey, T[1] - ez);
  const ru = -(u - ang(b[1] - a[1], b[2] - a[2])), rl = -(l - ang(c[1] - b[1], c[2] - b[2])); d.B[names[0]].rotation.x = ru - par; d.B[names[1]].rotation.x = rl - ru; d.B[names[2]].rotation.x = paw - rl;
}
const Q = new THREE.Vector3();
// pose: sit 0..1, y (hop), pitch, neckX/neckY, headX/headY/headZ, lie 0..1, paws: [fl, fr, rl, rr] each [dz, lift], wag (time) + wagAmp, tail (raise), ear (perk -1..1), breath (time), plus everything dogFace knows
export function setDog(d, p = {}) {
  const { B } = d, s = p.sit ?? 0, li = p.lie ?? 0, br = p.breath !== undefined ? sin(p.breath * 2 * PI * (p.pant ? 3.2 : 0.55)) : 0;
  const pitch = 0.78 * s + (p.pitch ?? 0), hy = 0.4 - 0.225 * s - 0.2 * li + (p.y ?? 0) + (p.pant ? 0.0035 * br : 0), hz = 0.2 - 0.09 * s;
  B.hips.position.set(0, hy, hz); B.hips.rotation.set(pitch, p.hipY ?? 0, p.hipZ ?? 0); B.spine.rotation.set(-0.1 * s, p.bend ?? 0, 0); B.chest.rotation.set(-0.06 * s + 0.012 * br, p.bend ?? 0, 0); B.chest.scale.setScalar(1 + 0.008 * br);
  B.neck.rotation.set(-0.3 * s + (p.neckX ?? 0), p.neckY ?? 0, 0); B.head.rotation.set(-0.32 * s + (p.headX ?? 0) + (p.pant ? 0.012 * br : 0), p.headY ?? 0, p.headZ ?? 0, 'YXZ');
  d.holder.updateWorldMatrix(true, true); const W = p.paws ?? [], at = (b) => { Q.setFromMatrixPosition(B[b].matrixWorld); d.root.worldToLocal(Q); return [Q.y, Q.z]; }, parF = pitch - 0.16 * s;
  for (const [i, n] of [[0, 'L'], [1, 'R']]) { const w = W[i] ?? [0, 0], J = at('sh' + n), z = (s > 0 ? FL[2][2] * (1 - s) + s * (J[1] + 0.005) : FL[2][2]) + w[0] - 0.1 * li; leg(d, ['sh' + n, 'el' + n, 'wr' + n], FL, parF, J, [0.072 + w[1], z], 1, w[2] ?? 0); }
  for (const [i, n] of [[2, 'L'], [3, 'R']]) { const w = W[i] ?? [0, 0], J = at('hi' + n), z = RL[2][2] * (1 - s) + s * (hz + 0.075) + w[0]; leg(d, ['hi' + n, 'kn' + n, 'ho' + n], RL, pitch, J, [0.1 - 0.052 * s + w[1], z], -1, w[2] ?? 0.62 * s * 0); B['hi' + n].rotation.z = (n === 'L' ? -1 : 1) * 0.3 * s; }
  const wg = p.wag !== undefined ? sin(p.wag * 2 * PI * (p.wagHz ?? 3.4)) * (p.wagAmp ?? 0.55) : 0, tl = p.tail ?? 0; B.ta1.rotation.set(0.9 * s - 0.5 * tl, wg * 0.9, 0); B.ta2.rotation.set(-0.35 * s, wg * 0.7, wg * 0.2); B.ta3.rotation.set(-0.3 * s, wg * 0.6, wg * 0.3);
  const e = p.ear ?? 0, fl = p.flop ?? 0; d.ears.forEach((q, i) => { const k = i ? 1 : -1; q.rotation.set(-0.28 * e + 0.3 * fl, k * (0.18 - 0.16 * e), k * (-0.42 + 0.34 * e) + 0.12 * fl); });
  d.tag.rotation.x = -pitch * 0.5 + (p.tagSwing ?? 0); dogFace(d, p);
}
// a happy trot: ph in turns (1 = one full cycle of all legs)
export function trot(ph, stride = 0.13, lift = 0.07) { const f = (o) => { const u = ((ph + o) % 1 + 1) % 1; return u < 0.5 ? [stride * (4 * u - 1), 0, 0] : [stride * (3 - 4 * u), lift * sin((u - 0.5) * 2 * PI), 0.5 * sin((u - 0.5) * 2 * PI)]; }; return { paws: [f(0), f(0.5), f(0.5), f(0)], y: 0.012 * abs(sin(ph * 2 * PI)) - 0.006 }; }
