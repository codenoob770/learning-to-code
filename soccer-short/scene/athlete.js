// Players v2: smooth, sculpted bodies with real faces, hands, gloves and kits.
//
// Every body part is described by a signed distance function (a formula that says how far a point is from
// the surface), turned into a mesh with "surface nets", and skinned to the same joints that makeHuman() in
// world.js uses. So applyPose(), runPose(), kickPose() and friends all work on these players unchanged.
//
// Faces are sculpted live: setFace(h, { open, smile, wide, brow, ... }) rebuilds the head for an expression.
import * as THREE from 'three';
import { rng } from './world.js';

const L = { thigh: 0.44, shin: 0.43, ankle: 0.07 };
const HIP_Y = L.thigh + L.shin + L.ankle;           // 0.94 m: hip height when standing
const SH = { x: 0.19, y: 0.48 }, ELBOW = 0.29, HEAD_Y = 0.6;
const BIND = { arm: 0.72, leg: 0.1 };                // the pose the body is sculpted in: arms and legs apart
const HEAD_SCALE = 1.24;                             // a slightly big, cartoony head reads better on a phone and looks friendlier

// ---------------------------------------------------------------- distance functions
const { sqrt, abs, min, max, sin, cos, hypot, exp, PI } = Math;
const cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const sstep = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz;
  const k0 = sqrt(px * px + py * py + pz * pz), k1 = sqrt((px / rx) ** 2 + (py / ry) ** 2 + (pz / rz) ** 2);
  return k1 < 1e-9 ? -min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
const sph = (x, y, z, cx, cy, cz, r) => sqrt((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) - r;
// a capsule whose radius goes from ra to rb
export const cone = (x, y, z, ax, ay, az, ra, bx, by, bz, rb) => {
  const vx = bx - ax, vy = by - ay, vz = bz - az, wx = x - ax, wy = y - ay, wz = z - az;
  const t = cl((wx * vx + wy * vy + wz * vz) / (vx * vx + vy * vy + vz * vz));
  return sqrt((wx - vx * t) ** 2 + (wy - vy * t) ** 2 + (wz - vz * t) ** 2) - (ra + (rb - ra) * t);
};
export const box = (x, y, z, cx, cy, cz, hx, hy, hz, r) => {
  const qx = abs(x - cx) - hx + r, qy = abs(y - cy) - hy + r, qz = abs(z - cz) - hz + r;
  return sqrt(max(qx, 0) ** 2 + max(qy, 0) ** 2 + max(qz, 0) ** 2) + min(max(qx, qy, qz), 0) - r;
};

// ---------------------------------------------------------------- limb frames in the sculpting pose
const sa = sin(BIND.arm), ca = cos(BIND.arm), sl = sin(BIND.leg), clg = cos(BIND.leg);
// world -> shoulder frame (y runs down the arm as negative numbers). s = -1 left, +1 right.
const armX = (x, y, s) => (x - s * SH.x) * ca + (y - HIP_Y - SH.y) * s * sa;
const armY = (x, y, s) => -(x - s * SH.x) * s * sa + (y - HIP_Y - SH.y) * ca;
const legX = (x, y, s) => (x - s * 0.1) * clg + (y - HIP_Y) * s * sl;
const legY = (x, y, s) => -(x - s * 0.1) * s * sl + (y - HIP_Y) * clg;

// ---------------------------------------------------------------- the body
function sdTorso(x, y, z) {
  const q = y - HIP_Y, ax = abs(x);
  let d = ell(x, q, z, 0, 0.03, 0, 0.15, 0.11, 0.1);
  d = smin(d, ell(x, q, z, 0, 0.17, 0, 0.13, 0.16, 0.092), 0.06);
  d = smin(d, ell(x, q, z, 0, 0.34, 0.006, 0.162, 0.18, 0.108), 0.06);
  d = smin(d, ell(ax, q, z, 0.068, 0.385, -0.052, 0.08, 0.065, 0.05), 0.04);
  d = smin(d, cone(ax, q, z, 0, 0.465, 0.008, 0.062, 0.145, 0.462, 0.006, 0.055), 0.05);
  d = smin(d, cone(ax, q, z, 0, 0.555, 0.012, 0.05, 0.13, 0.498, 0.01, 0.044), 0.04);
  return d;
}
function sdArm(u, v, z) { // shoulder frame
  let d = ell(u, v, z, 0, -0.03, 0, 0.058, 0.08, 0.06);
  d = smin(d, cone(u, v, z, 0, -0.05, 0, 0.047, 0, -0.275, 0, 0.037), 0.03);
  d = smin(d, ell(u, v, z, 0, -0.16, -0.01, 0.043, 0.09, 0.046), 0.02);
  d = smin(d, cone(u, v, z, 0, -0.29, 0, 0.038, 0, -0.52, 0, 0.026), 0.02);
  d = smin(d, ell(u, v, z, 0, -0.355, 0, 0.043, 0.085, 0.041), 0.02);
  return d;
}
function sdHand(u, v, z, s, fat = 0, curl = 1) { // palm faces the body, thumb points forward
  const m = -s * u, f = fat; // m > 0 is the palm side
  let d = box(m, v, z, 0, -0.565, -0.001, 0.017 + f, 0.045 + f * 0.6, 0.039 + f, 0.014 + f * 0.5);
  d = smin(d, cone(m, v, z, 0, -0.5, 0, 0.027 + f * 0.7, 0, -0.54, 0, 0.026 + f * 0.7), 0.02);
  const zs = [-0.029, -0.0095, 0.0095, 0.028], ln = [0.07, 0.078, 0.073, 0.058];
  for (let i = 0; i < 4; i++) {
    const sp = 1 + f * 14, zf = zs[i] * sp, l = ln[i];
    const a = cone(m, v, z, 0, -0.6, zs[i] * (1 + f * 8), 0.0092 + f * 0.62, 0.008 * curl, -0.6 - l * 0.55, zf, 0.0088 + f * 0.62);
    const b = cone(m, v, z, 0.008 * curl, -0.6 - l * 0.55, zf, 0.0088 + f * 0.62, 0.026 * curl, -0.6 - l * 0.98, zf * 1.03, 0.0075 + f * 0.6);
    d = smin(d, smin(a, b, 0.004), 0.006 + f * 0.3);
  }
  const t1 = cone(m, v, z, 0.004, -0.54, -0.03, 0.013 + f * 0.7, 0.016, -0.588, -0.062 - f, 0.0105 + f * 0.65);
  const t2 = cone(m, v, z, 0.016, -0.588, -0.062 - f, 0.0105 + f * 0.65, 0.02, -0.624, -0.07 - f, 0.009 + f * 0.6);
  return smin(d, smin(t1, t2, 0.004), 0.012);
}
function sdLeg(u, v, z) { // hip frame
  let d = cone(u, v, z, 0, -0.02, 0.004, 0.086, 0, -0.41, 0, 0.052);
  d = smin(d, ell(u, v, z, 0, -0.18, -0.022, 0.076, 0.2, 0.074), 0.03);
  d = smin(d, ell(u, v, z, 0, -0.44, -0.012, 0.05, 0.058, 0.054), 0.03);
  d = smin(d, cone(u, v, z, 0, -0.46, 0, 0.048, 0, -0.85, 0.004, 0.034), 0.03);
  d = smin(d, ell(u, v, z, 0, -0.575, 0.022, 0.05, 0.12, 0.054), 0.03);
  return d;
}
const sdBody = (x, y, z) => { // everything, roughly: used for soft contact shading (ambient occlusion)
  const s = x < 0 ? -1 : 1;
  let d = sdTorso(x, y, z);
  const v = armY(x, y, s);
  d = min(d, sdArm(armX(x, y, s), v, z));
  if (v < -0.45) d = min(d, sdHand(armX(x, y, s), v, z, s, 0.004));
  d = min(d, sdLeg(legX(x, y, s), legY(x, y, s), z));
  d = min(d, ell(x, y - HIP_Y - HEAD_Y, z, 0, 0.12 * HEAD_SCALE, -0.005, 0.082 * HEAD_SCALE, 0.115 * HEAD_SCALE, 0.1 * HEAD_SCALE));
  return d;
};

// soft cloth folds
const folds = (x, y, z) => 0.0035 * sin(y * 46 + 9 * sin(x * 13 + z * 9)) * sin(x * 21 - y * 17 + 4 * sin(z * 23));

function sdShirt(x, y, z, long) {
  const s = x < 0 ? -1 : 1, q = y - HIP_Y;
  let b = sdTorso(x, y, z) - 0.013;
  b = smin(b, ell(x, q, z, 0, -0.03, 0.002, 0.186, 0.31, 0.144), 0.07);      // hangs loose below the chest
  b = smax(b, -(q + 0.062), 0.012);                                          // hem
  b = smax(b, q - 0.553 - 0.42 * z, 0.008);                                  // cut square around the neck
  const u = armX(x, y, s), v = armY(x, y, s);
  let a = cone(u, v, z, 0, -0.02, 0, 0.061, 0, -0.2, 0, long ? 0.056 : 0.065);
  if (long) {
    a = smin(a, cone(u, v, z, 0, -0.2, 0, 0.056, 0, -0.3, 0, 0.052), 0.03);
    a = smin(a, cone(u, v, z, 0, -0.3, 0, 0.054, 0, -0.5, 0, 0.036), 0.02);
    a = smax(a, -(v + 0.5), 0.008);
  } else a = smax(a, -(v + 0.205), 0.01);
  return smin(b, a, 0.045) + folds(x, y, z) * (long ? 1 : 0.9);
}
// collar and cuffs, in the trim colour
function sdTrim(x, y, z, long) {
  const s = x < 0 ? -1 : 1, q = y - HIP_Y;
  const ring = hypot(hypot(x / 0.0665, (z - 0.012) / 0.068) * 0.067 - 0.067, (q - 0.5475 - 0.42 * z) * 0.8) - 0.0085;
  const u = armX(x, y, s), v = armY(x, y, s), r = hypot(u, z);
  const cuff = long ? hypot(r - 0.0385, (v + 0.492) * 0.55) - 0.007 : hypot(r - 0.0655, (v + 0.2) * 0.6) - 0.0062;
  return min(ring, cuff);
}
function sdShorts(x, y, z) {
  const s = x < 0 ? -1 : 1, q = y - HIP_Y;
  let d = ell(x, q, z, 0, 0.0, 0.002, 0.156, 0.14, 0.114);
  const u = legX(x, y, s), v = legY(x, y, s);
  let l = cone(u, v, z, 0.004 * s, -0.03, 0, 0.1, 0.008 * s, -0.3, 0, 0.108);
  l = smax(l, -(v + 0.3), 0.012);
  d = smin(d, l, 0.035);
  d = smax(d, q - 0.06, 0.02);
  return d + folds(x * 1.1, y * 0.9 + 3, z) * 1.1;
}
function sdSock(x, y, z, s) {
  const u = legX(x, y, s), v = legY(x, y, s);
  let d = cone(u, v, z, 0, -0.46, 0, 0.052, 0, -0.85, 0.004, 0.039);
  d = smin(d, ell(u, v, z, 0, -0.575, 0.02, 0.056, 0.125, 0.059), 0.03);
  d = smin(d, ell(u, v, z, 0, -0.63, -0.03, 0.04, 0.13, 0.03), 0.03);   // shin pad
  d = smax(d, v + 0.5, 0.012);
  d = smin(d, cone(u, v, z, -0.001, -0.512, 0.004, 0.0585, 0.001, -0.535, 0.004, 0.0585), 0.012); // turned-over cuff
  return d;
}
function sdBoot(x, y, z, s) {
  const u = legX(x, y, s), v = legY(x, y, s);
  const zz = z;
  let d = cone(u, v, zz, 0, -0.9, 0.028, 0.038, 0.002 * s, -0.915, -0.13, 0.03);
  d = smin(d, ell(u, v, zz, 0, -0.885, -0.02, 0.041, 0.048, 0.075), 0.03);
  d = smin(d, ell(u, v, zz, 0.004 * s, -0.918, -0.1, 0.046, 0.03, 0.075), 0.02);
  d = smin(d, cone(u, v, zz, 0, -0.84, 0.01, 0.041, 0, -0.88, 0.006, 0.043), 0.02);
  d = smax(d, v + 0.832, 0.008);
  d = smax(d, -(v + 0.936), 0.006);
  const sole = smax(d - 0.0045, abs(v + 0.9305) - 0.0085, 0.004);
  return smin(d, sole, 0.004);
}

// ---------------------------------------------------------------- surface nets: distance function -> triangles
export function polygonize(sd, lo, hi, h, o = {}) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
  const F = new Float32Array(nx * ny * nz);
  // coarse pass first: cells far from the surface are skipped
  const C = 4;
  F.fill(1);
  for (let k = 0; k < nz; k += C) for (let j = 0; j < ny; j += C) for (let i = 0; i < nx; i += C) {
    const c = sd(lo[0] + (i + C / 2) * h, lo[1] + (j + C / 2) * h, lo[2] + (k + C / 2) * h);
    const far = abs(c) > h * C * 1.35;
    for (let kk = k; kk < min(nz, k + C); kk++) for (let jj = j; jj < min(ny, j + C); jj++) for (let ii = i; ii < min(nx, i + C); ii++) {
      F[(kk * ny + jj) * nx + ii] = far ? c : sd(lo[0] + ii * h, lo[1] + jj * h, lo[2] + kk * h);
    }
  }
  const P = [], id = new Int32Array(nx * ny * nz).fill(-1), I = [];
  const at = (i, j, k) => F[(k * ny + j) * nx + i];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = [at(i, j, k), at(i + 1, j, k), at(i, j + 1, k), at(i + 1, j + 1, k), at(i, j, k + 1), at(i + 1, j, k + 1), at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1)];
    let m = 0; for (let q = 0; q < 8; q++) if (v[q] < 0) m++;
    if (m === 0 || m === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of E) {
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++;
    }
    id[(k * ny + j) * nx + i] = P.length / 3;
    P.push(lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h);
  }
  const idx = (i, j, k) => id[(k * ny + j) * nx + i];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = at(i, j, k) < 0;
    if (a !== (at(i + 1, j, k) < 0)) quad(idx(i, j - 1, k - 1), idx(i, j, k - 1), idx(i, j, k), idx(i, j - 1, k), !a);
    if (a !== (at(i, j + 1, k) < 0)) quad(idx(i - 1, j, k - 1), idx(i - 1, j, k), idx(i, j, k), idx(i, j, k - 1), !a);
    if (a !== (at(i, j, k + 1) < 0)) quad(idx(i - 1, j - 1, k), idx(i, j - 1, k), idx(i, j, k), idx(i - 1, j, k), !a);
  }
  // pull the points exactly onto the surface and take smooth normals from the distance function
  const N = new Float32Array(P.length), e = h * 0.45;
  for (let q = 0; q < P.length; q += 3) {
    let x = P[q], y = P[q + 1], z = P[q + 2], gx, gy, gz, gl;
    for (let it = 0; it < 2; it++) {
      gx = sd(x + e, y, z) - sd(x - e, y, z); gy = sd(x, y + e, z) - sd(x, y - e, z); gz = sd(x, y, z + e) - sd(x, y, z - e);
      gl = hypot(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl;
      if (it === 0) { const d = cl(sd(x, y, z), -h * 0.5, h * 0.5); x -= gx * d; y -= gy * d; z -= gz * d; }
    }
    P[q] = x; P[q + 1] = y; P[q + 2] = z; N[q] = gx; N[q + 1] = gy; N[q + 2] = gz;
  }
  return { P: new Float32Array(P), N, I };
}
// even out creases: average every point with its neighbours a couple of times, then rebuild the normals
function relax(M, times = 2, f = 0.5) {
  const n = M.P.length / 3, { I } = M;
  for (let it = 0; it < times; it++) {
    const A = new Float32Array(n * 3), c = new Float32Array(n);
    for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = I[t + k], b = I[t + (k + 1) % 3]; for (let d = 0; d < 3; d++) { A[a * 3 + d] += M.P[b * 3 + d]; A[b * 3 + d] += M.P[a * 3 + d]; } c[a]++; c[b]++; }
    for (let i = 0; i < n; i++) if (c[i]) for (let d = 0; d < 3; d++) M.P[i * 3 + d] += (A[i * 3 + d] / c[i] - M.P[i * 3 + d]) * f;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(M.P, 3)); g.setIndex(I); g.computeVertexNormals();
  M.N = g.attributes.normal.array;
  return M;
}
function blurColors(g, times = 1) {
  const C = g.attributes.color.array, I = g.index.array, n = C.length / 3;
  for (let it = 0; it < times; it++) {
    const A = new Float32Array(n * 3), c = new Float32Array(n);
    for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = I[t + k], b = I[t + (k + 1) % 3]; for (let d = 0; d < 3; d++) { A[a * 3 + d] += C[b * 3 + d]; A[b * 3 + d] += C[a * 3 + d]; } c[a]++; c[b]++; }
    for (let i = 0; i < n; i++) if (c[i]) for (let d = 0; d < 3; d++) C[i * 3 + d] += (A[i * 3 + d] / c[i] - C[i * 3 + d]) * 0.5;
  }
}
// how open is the space above this point? (0 = tucked in a corner, 1 = in the open)
export function ao(sd, x, y, z, nx, ny, nz, r = 0.09) {
  let o = 0, w = 1, tot = 0;
  for (let i = 1; i <= 4; i++) { const t = r * i / 4; o += w * max(0, t - sd(x + nx * t, y + ny * t, z + nz * t)); tot += w * t; w *= 0.75; }
  return 1 - cl(o / tot);
}

// ---------------------------------------------------------------- skinning: which joints move a point
const BONES = ['hips', 'torso', 'head', 'shL', 'elL', 'shR', 'elR', 'hipL', 'kneeL', 'ankleL', 'hipR', 'kneeR', 'ankleR'];
const BI = Object.fromEntries(BONES.map((b, i) => [b, i]));
const partDist = {
  hips: (x, y, z) => ell(x, y - HIP_Y, z, 0, -0.02, 0, 0.14, 0.085, 0.1),
  torso: (x, y, z) => ell(x, y - HIP_Y, z, 0, 0.32, 0, 0.15, 0.24, 0.1),
  head: (x, y, z) => cone(x, y - HIP_Y - HEAD_Y, z, 0, 0.05, 0, 0.05, 0, 0.14, 0, 0.085),
};
for (const [n, s] of [['L', -1], ['R', 1]]) {
  partDist['sh' + n] = (x, y, z) => cone(armX(x, y, s), armY(x, y, s), z, 0, -0.035, 0, 0.045, 0, -ELBOW + 0.03, 0, 0.036);
  partDist['el' + n] = (x, y, z) => cone(armX(x, y, s), armY(x, y, s), z, 0, -ELBOW - 0.03, 0, 0.034, 0, -0.6, 0, 0.03);
  partDist['hip' + n] = (x, y, z) => cone(legX(x, y, s), legY(x, y, s), z, 0, -0.08, 0, 0.075, 0, -L.thigh + 0.03, 0, 0.045);
  partDist['knee' + n] = (x, y, z) => cone(legX(x, y, s), legY(x, y, s), z, 0, -L.thigh - 0.03, 0, 0.045, 0, -L.thigh - L.shin + 0.02, 0, 0.034);
  partDist['ankle' + n] = (x, y, z) => cone(legX(x, y, s), legY(x, y, s), z, 0, -0.915, 0.03, 0.03, 0, -0.915, -0.14, 0.03);
}
function weights(list, x, y, z, eps = 0.014) {
  const w = list.map((b) => [BI[b], 1 / (max(0, partDist[b](x, y, z)) + eps) ** 4]);
  w.sort((a, b) => b[1] - a[1]);
  const top = w.slice(0, 4); while (top.length < 4) top.push([0, 0]);
  const s = top.reduce((a, b) => a + b[1], 0);
  return top.map(([i, v]) => [i, v / s]);
}
function toGeometry(M, o) {
  const n = M.P.length / 3;
  let { P, N, I } = M;
  const white = new Uint8Array(n), col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let q = 0; q < n; q++) {
    const x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2], nx = N[q * 3], ny = N[q * 3 + 1], nz = N[q * 3 + 2];
    const lo = o.aoMin ?? 0.4, k = lo + (1 - lo) * ao(o.ao ?? sdBody, x, y, z, nx, ny, nz, o.aoR ?? 0.1);
    const c = o.color ? o.color(x, y, z, nx, ny, nz) : [1, 1, 1];
    white[q] = c[0] === 0.95 ? 1 : 0;
    col[q * 3] = c[0] * (o.warm ? k ** 0.55 : k); col[q * 3 + 1] = c[1] * k; col[q * 3 + 2] = c[2] * k; // warm: skin glows a little red in its shadows
    if (o.bones) weights(o.bones(x, y, z), x, y, z).forEach(([i, v], j) => { si[q * 4 + j] = i; sw[q * 4 + j] = v; });
  }
  const g = new THREE.BufferGeometry();
  if (!o.uv) {
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (o.bones) { g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
    g.setIndex(I); g.userData.white = white;
    return g;
  }
  // flat front/back texture mapping: triangles facing forwards use the left half of the kit picture, the rest the right half
  const key = new Map(), src = [], uv = [], J = [];
  for (let t = 0; t < I.length; t += 3) {
    const fz = N[I[t] * 3 + 2] + N[I[t + 1] * 3 + 2] + N[I[t + 2] * 3 + 2], front = fz < 0;
    for (let c = 0; c < 3; c++) {
      const v = I[t + c], id = v * 2 + (front ? 0 : 1);
      if (!key.has(id)) { key.set(id, src.length); src.push(v); uv.push(...o.uv(P[v * 3], P[v * 3 + 1], front)); }
      J.push(key.get(id));
    }
  }
  const pick = (A, k) => { const B = new A.constructor(src.length * k); src.forEach((v, i) => { for (let c = 0; c < k; c++) B[i * k + c] = A[v * k + c]; }); return B; };
  g.setAttribute('position', new THREE.BufferAttribute(pick(P, 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(pick(N, 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(pick(col, 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(pick(si, 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(pick(sw, 4), 4));
  g.setIndex(J);
  return g;
}

// ---------------------------------------------------------------- body geometry (shared by all players of a type)
const KITBOX = { x: 0.66, y0: 0.82, y1: 1.52 };
const look5 = (k) => [k * 0.95, k * 0.95, k * 0.95];                       // plain white on parts whose colour is baked in
const GEO = new Map();
const cached = (k, f) => { if (!GEO.has(k)) GEO.set(k, f()); return GEO.get(k); };
function bodyGeo(part, q) { // q = quality: 1 for close-ups, 2 for people in the distance
  const h = (a) => a * q;
  const arms = () => ['shL', 'elL', 'shR', 'elR'];
  switch (part) {
    case 'shirt': case 'shirtLong': {
      const long = part === 'shirtLong', sd = (x, y, z) => sdShirt(x, y, z, long);
      return cached(part + q, () => toGeometry(polygonize(sd, [-0.64, 0.83, -0.18], [0.64, 1.54, 0.18], h(0.0085)), {
        aoR: 0.12, bones: (x) => (x < 0 ? ['torso', 'hips', 'shL', 'elL'] : ['torso', 'hips', 'shR', 'elR']),
        uv: (x, y, front) => { const u = cl((x + KITBOX.x) / (2 * KITBOX.x)); return [front ? (1 - u) / 2 : 0.5 + u / 2, cl((y - KITBOX.y0) / (KITBOX.y1 - KITBOX.y0))]; },
      }));
    }
    case 'shorts': return cached('shorts' + q, () => toGeometry(polygonize(sdShorts, [-0.3, 0.6, -0.17], [0.3, 1.06, 0.17], h(0.0085)), {
      bones: (x) => (x < 0 ? ['hips', 'hipL'] : ['hips', 'hipR']), aoR: 0.12,
      color: (x, y, z) => { const s = x < 0 ? -1 : 1, v = legY(x, y, s); return v < -0.285 ? [1.15, 1.15, 1.15] : [1, 1, 1]; },
    }));
    case 'arms': return cached('arms' + q, () => toGeometry(polygonize((x, y, z) => { const s = x < 0 ? -1 : 1; const u = armX(x, y, s), v = armY(x, y, s); return smax(smin(sdArm(u, v, z), sdHand(u, v, z, s), 0.012), v + 0.165, 0.008); }, [-0.72, 0.9, -0.1], [0.72, 1.5, 0.08], h(0.0065)), {
      bones: (x) => (x < 0 ? ['shL', 'elL'] : ['shR', 'elR']), aoR: 0.05, color: () => [1, 1, 1],
    }));
    case 'gloves': return cached('gloves' + q, () => toGeometry(polygonize((x, y, z) => {
      const s = x < 0 ? -1 : 1, u = armX(x, y, s), v = armY(x, y, s);
      let d = sdHand(u, v, z, s, 0.0105, 0.85);
      d = smin(d, cone(u, v, z, 0, -0.475, 0, 0.041, 0, -0.515, 0, 0.037), 0.01);
      return smax(d, v + 0.462, 0.006);
    }, [-0.76, 0.86, -0.12], [0.76, 1.13, 0.1], h(0.0052)), {
      bones: (x) => (x < 0 ? ['elL'] : ['elR']), aoR: 0.03,
      color: (x, y, z, nx, ny, nz) => { // coloured backs, pale palms, dark wrist strap
        const s = x < 0 ? -1 : 1, v = armY(x, y, s), m = -s * (nx * ca + ny * s * sa);
        if (v > -0.512) return [0.1, 0.1, 0.12];
        return m > 0.35 ? [1.6, 1.6, 1.6] : v < -0.6 && v > -0.612 ? [0.35, 0.35, 0.35] : [1, 1, 1];
      },
    }));
    case 'legs': return cached('legs' + q, () => toGeometry(polygonize((x, y, z) => { const s = x < 0 ? -1 : 1, v = legY(x, y, s); return smax(sdLeg(legX(x, y, s), v, z), v + 0.268, 0.008); }, [-0.34, 0.36, -0.14], [0.34, 0.9, 0.13], h(0.009)), {
      bones: (x) => (x < 0 ? ['hipL', 'kneeL'] : ['hipR', 'kneeR']), aoR: 0.08, color: () => [1, 1, 1],
    }));
    case 'socks': return cached('socks' + q, () => toGeometry(polygonize((x, y, z) => sdSock(x, y, z, x < 0 ? -1 : 1), [-0.34, 0.06, -0.12], [0.34, 0.47, 0.12], h(0.0075)), {
      bones: (x) => (x < 0 ? ['kneeL', 'ankleL'] : ['kneeR', 'ankleR']), aoR: 0.06,
      color: (x, y) => { const v = legY(x, y, x < 0 ? -1 : 1); const k = 1 - 0.75 * sstep(-0.56, -0.552, v) * sstep(-0.532, -0.54, v); return [k, k, k]; },
    }));
    case 'boots': return cached('boots' + q, () => toGeometry(polygonize((x, y, z) => sdBoot(x, y, z, x < 0 ? -1 : 1), [-0.36, -0.02, -0.22], [0.36, 0.13, 0.12], h(0.0052)), {
      bones: (x) => (x < 0 ? ['ankleL'] : ['ankleR']), aoR: 0.03,
      color: (x, y, z) => { // pale sole and a flash on the side
        const s = x < 0 ? -1 : 1, v = legY(x, y, s);
        if (v < -0.9225) return look5(1);
        return [1, 1, 1];
      },
    }));
    case 'trim': case 'trimLong': return cached(part + q, () => toGeometry(polygonize((x, y, z) => sdTrim(x, y, z, part === 'trimLong'), [-0.6, 0.9, -0.12], [0.6, 1.58, 0.12], h(0.0055)), {
      bones: (x, y) => (y > 1.42 && abs(x) < 0.12 ? ['torso'] : x < 0 ? ['shL', 'elL'] : ['shR', 'elR']), aoR: 0.03,
    }));
  }
  throw new Error(part);
}

// ---------------------------------------------------------------- the head
// expression: open (mouth 0..1), smile (-1..1), wide (eyes -0.6..1), brow (-1 angry .. 1 raised), sad (0..1), blink (0..1), pucker (0..1)
const EYE = { x: 0.0345, y: 0.1115, z: -0.0595, r: 0.0272 };
export const NEUTRAL = { open: 0, smile: 0.35, wide: 0, brow: 0, sad: 0, blink: 0, pucker: 0 };
function headField(E, look) {
  const { open, smile, wide, brow, sad, blink, pucker } = E;
  const jd = 0.027 * open, w = 0.0285 * (1 + 0.26 * max(0, smile) - 0.42 * pucker - 0.2 * open * (1 - max(0, smile))), sy = 0.0115 * smile;
  const my = 0.0535, up = my + 0.0022 + 0.0035 * open, dn = my - 0.0026 - jd * 0.82;
  const bw = look.build ?? 1;
  const parts = {};
  const mouthZ = (x) => -0.0868 + 0.0165 * (x / 0.028) ** 2;             // the lips curve around the teeth
  const lipSeg = (x, y, z, y0, r) => { // an arc from corner to corner, x is |x|
    const t = cl(x / w), yc = my + sy, yy = y0 + (yc - y0) * t ** 2, zz = mouthZ(t * w);
    return hypot(x - t * w, y - yy, z - zz) - r * (1 - 0.6 * t * t);
  };
  const lids = (ax, y, z) => { // eyelids: a thin shell over the eyeball with a big round opening
    const ex = ax - EYE.x, ey = y - EYE.y, ez = z - EYE.z - 0.0095 * blink, r = hypot(ex, ey, ez); // closed lids lie flatter
    const c = ex / EYE.r, almond = sqrt(max(0, 1 - (c * 0.98) ** 2));
    const shut = 1 - blink, glare = 0.3 * max(0, -brow);
    const topY = EYE.r * ((0.6 + 0.3 * wide - glare) * almond - sad * c * 0.2 + glare * c * 0.6) * shut - (0.0085 - 0.0065 * c * c) * blink;
    const botY = -EYE.r * ((0.62 + 0.14 * wide - 0.24 * max(0, smile - 0.35) - 0.3 * glare) * almond) * shut - (0.009 - 0.0065 * c * c) * blink;
    const openD = max(ey - topY, botY - ey);                     // < 0 inside the opening
    parts.lash = ez < 0 && abs(c) < 0.97 ? hypot(max(0, abs(ey - topY - 0.0006) - 0.0006), 0) + abs(r - EYE.r - 0.0024) * 0.3 : 1;
    const shell = r - (EYE.r + 0.0024);
    return ez < 0.006 ? smax(shell, -openD, 0.002) : shell;
  };
  const sd = (x, y, z) => {
    const ax = abs(x);
    let d = ell(x, y, z, 0, 0.137, 0.012, 0.0785, 0.085, 0.092);                      // skull
    d = smin(d, ell(x, y, z, 0, 0.095, -0.016, 0.0695 * bw, 0.076, 0.069), 0.03);     // face
    d = smin(d, ell(x, y, z, 0, 0.055 - jd * 0.72, -0.027, 0.0515 * bw, 0.04 + jd * 0.12, 0.049), 0.034); // jaw
    d = smin(d, sph(x, y, z, 0, 0.0275 - jd * 0.8, -0.063, 0.0165 + jd * 0.1), 0.032);                // chin
    d = smin(d, ell(ax, y, z, 0.0425, 0.0765 + 0.005 * max(0, smile), -0.053, 0.021, 0.0185, 0.0195 + 0.003 * max(0, smile)), 0.028); // round cheeks
    d = smax(d, -ell(ax, y, z, EYE.x, EYE.y + 0.001, -0.093, 0.024, 0.0205, 0.0125), 0.016); // shallow eye sockets
    // a small button nose
    d = smin(d, cone(x, y, z, 0, 0.114, -0.0805, 0.0045, 0, 0.0895, -0.0955, 0.0088), 0.016);
    d = smin(d, ell(ax, y, z, 0.0078, 0.0868, -0.0895, 0.0055, 0.0052, 0.0075), 0.008);
    d = smin(d, lids(ax, y, z), 0.0045);
    // mouth: cavity, lips, teeth and tongue
    d = smin(d, ell(x, y, z, 0, my, -0.0635, 0.034, 0.024 + jd * 0.5, 0.0215), 0.022);
    const cy = (up + dn) / 2, ch = max(0.0006, (up - dn) / 2 - 0.0012), curve = sy * (ax / w) ** 2;
    const cav = ell(x, y - curve, z, 0, cy, -0.0775, w * 0.97, ch, 0.03);
    if (open > 0.03) d = smax(d, -cav, 0.003);
    const lu = lipSeg(ax, y, z, up, 0.0033), ld = lipSeg(ax, y, z, dn, 0.0042);
    d = smin(d, lu, 0.006); d = smin(d, ld, 0.006);
    parts.line = open <= 0.12 && ax < w * 1.04 && z < -0.05 ? abs(y - (up + dn) / 2 - (my + sy - (up + dn) / 2) * (ax / w) ** 2) : 1; // the line between closed lips
    if (open > 0.06) {
      const arch = abs(hypot(x / 0.0275, (z + 0.0545) / 0.0275) - 1) * 0.026 - 0.003;
      parts.teeth = smax(smax(arch, abs(y - curve * 0.8 - (up - 0.0046)) - 0.0052, 0.002), z + 0.05, 0.002);
      parts.tongue = ell(x, y, z, 0, dn - 0.0005, -0.056, 0.0165, 0.0062, 0.02);
      d = min(d, parts.teeth, parts.tongue);
    } else { parts.teeth = parts.tongue = 1; }
    // small ears
    let e = ell(ax, y, z, 0.0795, 0.104, 0.012, 0.0085, 0.0245, 0.0165);
    e = smax(e, -ell(ax, y, z, 0.0885, 0.107, 0.009, 0.006, 0.0145, 0.009), 0.005);
    d = smin(d, e, 0.008);
    // neck
    d = smin(d, cone(x, y, z, 0, -0.075, 0.008, 0.044, 0, 0.055, 0.014, 0.0385), 0.02);
    // eyebrows: soft arcs, hair-coloured
    const by = 0.1505 + 0.009 * brow, tilt = -0.007 * min(0, brow) - 0.008 * sad;   // tilt > 0: inner ends drop (angry)
    const zb = (X) => -0.0835 + 0.0145 * (X / 0.05) ** 2 + 0.25 * (by - 0.1505);
    parts.brow = smin(cone(ax, y, z, 0.0155, by - tilt, zb(0.0155), 0.0032, 0.033, by + 0.0042, zb(0.033), 0.0036),
      cone(ax, y, z, 0.033, by + 0.0042, zb(0.033), 0.0036, 0.0535, by - 0.004 + tilt * 0.4, zb(0.058), 0.0018), 0.004);
    d = smin(d, parts.brow, 0.0025);
    parts.lip = min(lu, ld); parts.cav = cav;
    return d;
  };
  return { sd, parts, my };
}
function headGeo(look, E, q) {
  const F = headField(E, look), S = HEAD_SCALE;
  const M = relax(polygonize(F.sd, [-0.098, -0.12, -0.132], [0.098, 0.236, 0.118], 0.0021 * q), q > 1 ? 1 : 2);
  const skin = new THREE.Color(look.skin), hair = new THREE.Color(look.hair);
  const mixc = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  const base = [skin.r, skin.g, skin.b], hc = [hair.r, hair.g, hair.b];
  const lum = skin.r * 0.5 + skin.g * 0.5;
  const rosy = [base[0] * 1.02, base[1] * (0.7 + 0.12 * (1 - lum)), base[2] * (0.68 + 0.12 * (1 - lum))], lips = [base[0] * 0.88, base[1] * 0.56, base[2] * 0.54], lash = [base[0] * 0.12, base[1] * 0.08, base[2] * 0.07], inside = [0.2, 0.035, 0.04];
  const g = toGeometry(M, {
    ao: F.sd, aoR: 0.02, aoMin: 0.62, warm: true,
    color: (x, y, z) => {
      F.sd(x, y, z);
      const p = F.parts, ax = abs(x);
      if (p.teeth < 0.0012) return [1.35, 1.32, 1.25];
      if (p.tongue < 0.0008) return [0.62, 0.17, 0.17];
      let c = base;
      c = mixc(c, rosy, 0.5 * exp(-(((ax - 0.045) / 0.019) ** 2 + ((y - 0.079) / 0.015) ** 2)) + 0.4 * exp(-((x / 0.013) ** 2 + ((y - 0.088) / 0.011) ** 2)) * (z < -0.088 ? 1 : 0) + (ax > 0.073 && y > 0.06 ? 0.4 : 0));
      if (look.beard) { // stubble or beard: jaw, chin and upper lip
        const jaw = sstep(0.074, 0.05, y - 0.35 * max(0, z + 0.03) - 0.02 * sstep(0.05, 0.075, ax)) * sstep(-0.02, 0.0, y) * (z < 0.02 ? 1 : 0);
        const lipClear = sstep(0.002, 0.007, p.lip);
        c = mixc(c, hc, look.beard * jaw * lipClear);
      }
      c = mixc(c, lips, 0.7 * sstep(0.003, 0.0004, p.lip) * (z < -0.05 ? 1 : 0));
      if (E.open > 0.06) c = mixc(c, inside, sstep(0.0022, 0.0004, p.cav) * sstep(-0.0002, 0.0016, p.lip));
      c = mixc(c, lash, 0.95 * sstep(0.0027, 0.001, p.line));
      c = mixc(c, lash, sstep(0.0032, 0.0012, p.lash));
      c = mixc(c, hc, sstep(0.0022, 0.0004, p.brow));
      return c;
    },
  });
  blurColors(g, 1);
  const pos = g.attributes.position; for (let i = 0; i < pos.array.length; i++) pos.array[i] *= S;
  return g;
}
// hair: a thin cap on the sides, with chunky locks on top
const LOCKS = {}; // style -> list of [x, y, z, r, tipX, tipY, tipZ, tipR]
{
  const onSkull = (a, b, k = 1) => [0.0785 * k * sin(a) * cos(b), 0.137 + 0.085 * k * cos(a), 0.012 - 0.092 * k * sin(a) * sin(b)]; // a: angle from the top, b: 90 degrees = front
  const lock = (a, b, r, dx, dy, dz, r2 = 0.3) => { const p = onSkull(a, b, 0.94); return [...p, r, p[0] + dx, p[1] + dy, p[2] + dz, r * r2]; };
  const R = rng(5), S = [], W = [], Z = [], C = [];
  for (let j = 0; j < 5; j++) for (let i = -3; i <= 3; i++) {
    const front = 1 - j / 4, z = -0.067 + j * 0.033, x = i * 0.0205 + (j % 2) * 0.01, e = 1 - (x / 0.082) ** 2 - ((z - 0.012) / 0.098) ** 2;
    if (e <= 0.04) continue;
    const y = 0.137 + 0.085 * sqrt(e) + 0.003 * front, u = (R() - 0.5) * 0.008, edge = abs(i) / 3;
    if (z < -0.03 && y < 0.187) continue; // keep the forehead and eyebrows clear
    S.push(j < 2 ? [x, y, z, 0.017, x + 0.016, y + 0.011 + 0.003 * j, z + 0.004, 0.0135] : [x, y, z, 0.017, x * 1.02 + 0.018 + u, y + (0.013 + 0.02 * front) * (1 - 0.45 * edge), z - 0.012 * front - 0.002 + u, 0.0055 + 0.0065 * front * front]); // short: brushed up into a small quiff
    W.push(j < 1 ? [x, y, z, 0.0178, x + 0.02, y + 0.013, z + 0.004, 0.0135] : [x, y, z, 0.0178, x + 0.026 + u, y + (0.02 + 0.014 * front) * (1 - 0.45 * edge), z - 0.004 + u, 0.0055 + 0.0065 * front * front]);                             // swept: combed across
    Z.push([x, y, z, 0.0165, x + (R() - 0.5) * 0.036, y + 0.014 + 0.014 * R(), z - 0.01 + (R() - 0.5) * 0.03, 0.0055]);                        // messy: every which way
  }
  for (let k = 0; k < 90; k++) { const a = Math.acos(1 - (k + 0.5) / 90 * 1.12), b = k * 2.39996, p = onSkull(a, b, 1.06); if (p[2] < -0.045 && p[1] < 0.186) continue; if (p[1] < 0.13 && abs(p[0]) > 0.055 && p[2] < 0.03) continue; C.push([...p, 0.0165 + 0.003 * R(), ...p, 0.0165]); } // curly: a cloud of little balls
  Object.assign(LOCKS, { short: S, swept: W, messy: Z, curly: C, fade: [] });
}
function hairGeo(style, q) {
  return cached(`hair-${style}-${q}`, () => {
    const locks = LOCKS[style];
    const sd = (x, y, z) => {
      const ax = abs(x);
      let d = ell(x, y, z, 0, 0.137, 0.012, 0.0785, 0.085, 0.092);
      const top = sstep(0.14, 0.2, y);
      const line = z < -0.02 ? 0.181 + 0.0015 * sin(x * 85 + 1.3) - 0.62 * max(0, ax - 0.036) - (z > -0.055 ? 0.9 * (z + 0.055) : 0) : z < 0.03 ? 0.108 + 0.02 * cl((0.03 - z) / 0.05) : 0.108 - 0.05 * sstep(0.03, 0.075, z);
      const thick = (0.1 + 0.9 * sstep(-0.004, 0.016, y - line)) * (0.0042 + (style === 'fade' ? 0.004 : 0.006) * top);
      d -= thick;
      // hairline: high in front, dropping past the temples to the ears and down to the neck
      d = smax(d, (line - y) * 0.75, 0.004);
      if (ax > 0.06) d = smax(d, -ell(ax, y, z, 0.083, 0.103, 0.011, 0.013, 0.0275, 0.0195), 0.004); // clear of the ears
      if (d < 0.06) for (const l of locks) { const dx = x - l[0], dy = y - l[1], dz = z - l[2]; if (dx * dx + dy * dy + dz * dz < 0.0058) d = smin(d, l[0] === l[4] ? sph(x, y, z, l[0], l[1], l[2], l[3]) : cone(x, y, z, ...l), style === 'curly' ? 0.0065 : 0.0165); }
      return d;
    };
    const g = toGeometry(polygonize(sd, [-0.125, 0.03, -0.135], [0.125, 0.285, 0.14], 0.0034 * q), { ao: sd, aoR: 0.018, aoMin: 0.45 });
    const pos = g.attributes.position; for (let i = 0; i < pos.array.length; i++) pos.array[i] *= HEAD_SCALE;
    return g;
  });
}
const EYE_TEX = new Map();
function eyeTexture(iris) {
  if (EYE_TEX.has(iris)) return EYE_TEX.get(iris);
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const x = c.getContext('2d');
  const sh = x.createLinearGradient(0, 40, 0, 150); sh.addColorStop(0, '#b9aaa4'); sh.addColorStop(1, '#f7f4ef'); // the upper lid shades the white a little
  x.fillStyle = sh; x.fillRect(0, 0, 512, 256);
  // the sphere's u=0.75 faces -z after we turn it; draw the iris in the middle and rotate the mesh instead
  const cx = 256, cy = 128, R = 58, k = new THREE.Color(iris), hex = (f) => `#${k.clone().multiplyScalar(f).getHexString()}`; // big irises look friendly, small ones stare
  const g = x.createLinearGradient(0, cy - R, 0, cy + R); g.addColorStop(0, hex(0.45)); g.addColorStop(0.55, hex(1)); g.addColorStop(1, hex(1.9));
  x.fillStyle = hex(0.22); x.beginPath(); x.arc(cx, cy, R, 0, 2 * PI); x.fill();
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R - 6, 0, 2 * PI); x.fill();
  x.fillStyle = '#060404'; x.beginPath(); x.arc(cx, cy, 29, 0, 2 * PI); x.fill();
  x.fillStyle = '#ffffff'; x.beginPath(); x.arc(cx - 19, cy - 20, 11, 0, 2 * PI); x.fill(); x.globalAlpha = 0.6; x.beginPath(); x.arc(cx + 18, cy + 20, 5.5, 0, 2 * PI); x.fill(); x.globalAlpha = 1; // catch-lights
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  EYE_TEX.set(iris, t);
  return t;
}

// ---------------------------------------------------------------- kits: painted onto a flat front/back shirt pattern
// opt: { base, sleeves, stripes, trim, number, name, numColor, chest, panel }
export function kitTexture(renderer, k) {
  const W = 2048, H = 1086, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), hw = W / 2;
  const px = (m) => (m * hw) / (2 * KITBOX.x), Y = (m) => H * (1 - (m - KITBOX.y0) / (KITBOX.y1 - KITBOX.y0));
  for (const side of [0, 1]) {
    x.save(); x.beginPath(); x.rect(side * hw, 0, hw, H); x.clip(); x.translate(side * hw + hw / 2, 0);
    x.fillStyle = k.base; x.fillRect(-hw / 2, 0, hw, H);
    if (k.stripes) { x.fillStyle = k.stripes; const g = px(k.stripeGap ?? 0.036), w = px(k.stripeW ?? 0.0035); for (let i = -9; i <= 9; i++) x.fillRect((i + 0.5) * g - w / 2, 0, w, H); }
    if (k.panel) { x.fillStyle = k.panel; x.beginPath(); x.moveTo(-px(0.2), Y(1.33)); x.lineTo(0, Y(1.24)); x.lineTo(px(0.2), Y(1.33)); x.lineTo(px(0.2), Y(1.6)); x.lineTo(-px(0.2), Y(1.6)); x.fill(); }
    if (k.sleeves) { x.fillStyle = k.sleeves; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * px(0.075), Y(1.53)); x.lineTo(s * px(0.17), Y(1.28)); x.lineTo(s * px(0.2), Y(1.1)); x.lineTo(s * px(0.7), Y(0.8)); x.lineTo(s * px(0.7), Y(1.6)); x.lineTo(s * px(0.075), Y(1.6)); x.fill(); } }
    x.textAlign = 'center'; x.textBaseline = 'middle';
    const num = String(k.number ?? '');
    if (side === 1 && num) { x.fillStyle = k.numColor ?? '#fff'; x.font = `900 ${px(0.25)}px InterB, sans-serif`; if (k.numStroke) { x.lineJoin = 'round'; x.strokeStyle = k.numStroke; x.lineWidth = px(0.014); x.strokeText(num, 0, Y(1.235)); } x.fillText(num, 0, Y(1.235)); }
    if (side === 1 && k.name) { x.fillStyle = k.numColor ?? '#fff'; x.font = `900 ${px(0.062)}px InterB, sans-serif`; x.fillText(k.name, 0, Y(1.392)); }
    if (side === 0) {
      if (num) { x.fillStyle = k.numColor ?? '#fff'; x.font = `900 ${px(0.07)}px InterB, sans-serif`; x.fillText(num, -px(0.06), Y(1.35)); }
      x.fillStyle = k.crest ?? k.numColor ?? '#fff'; x.beginPath(); const bx = px(0.075), by = Y(1.355), r = px(0.024); // a plain made-up badge
      x.moveTo(bx - r, by - r); x.lineTo(bx + r, by - r); x.lineTo(bx + r, by + r * 0.2); x.quadraticCurveTo(bx + r * 0.8, by + r, bx, by + r * 1.4); x.quadraticCurveTo(bx - r * 0.8, by + r, bx - r, by + r * 0.2); x.fill();
      if (k.chest) { x.fillStyle = k.numColor ?? '#fff'; x.font = `900 ${px(0.05)}px InterB, sans-serif`; x.fillText(k.chest, 0, Y(1.27)); }
    }
    x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
let WEAVE = null;
function weave() { // fine cloth weave for the bump map
  if (WEAVE) return WEAVE;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), im = x.createImageData(64, 64), r = rng(5);
  for (let i = 0; i < 4096; i++) { const a = i % 64, b = i >> 6, v = 128 + 60 * sin(a * PI / 4) * sin(b * PI / 4 + (a >> 3) * PI) + (r() - 0.5) * 40; im.data.set([v, v, v, 255], i * 4); }
  x.putImageData(im, 0, 0);
  WEAVE = new THREE.CanvasTexture(c); WEAVE.wrapS = WEAVE.wrapT = THREE.RepeatWrapping; WEAVE.repeat.set(70, 37);
  return WEAVE;
}

// a copy of a geometry with everything except the white bits tinted
function tinted(g, key, c) {
  return cached(`${key}#${c.getHexString()}`, () => {
    const t = g.clone(), A = t.attributes.color.array, W = g.userData.white;
    for (let i = 0; i < A.length / 3; i++) if (!W[i]) { A[i * 3] *= c.r; A[i * 3 + 1] *= c.g; A[i * 3 + 2] *= c.b; }
    return t;
  });
}

// wind: loose cloth ripples on the camera side (set WIND.k > 0 and keep WIND.t running)
export const WIND = { t: { value: 0 }, k: { value: 0 } };
function flutter(mat, hem) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.wT = WIND.t; s.uniforms.wK = WIND.k;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float wT, wK;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float wF = wK * (0.35 + 0.65 * smoothstep(${(hem + 0.32).toFixed(3)}, ${hem.toFixed(3)}, position.y));
        transformed += normal * wF * 0.0075 * (sin(position.y * 38.0 + position.x * 17.0 - wT * 31.0) + 0.6 * sin(position.x * 41.0 - position.y * 23.0 - wT * 47.0));`);
  };
  return mat;
}

// ---------------------------------------------------------------- put a player together
// opt: { kit (see kitTexture), long, shorts, socks, boots, gloves, skin, hair, hairStyle, beard, iris, quality, scale, build }
export function makeAthlete(renderer, opt = {}) {
  const q = opt.quality ?? 1;
  const look = { skin: opt.skin ?? 0xd9a27c, hair: opt.hair ?? 0x2a1a10, beard: opt.beard ?? 0, build: opt.build ?? 1 };
  const std = (color, r, x = {}) => new THREE.MeshStandardMaterial({ color, roughness: r, vertexColors: true, ...x });
  const M = {
    shirt: std(0xffffff, 0.72, { map: kitTexture(renderer, { ...opt.kit, long: opt.long }), bumpMap: q < 2 ? weave() : null, bumpScale: 0.35 }),
    shorts: std(opt.shorts ?? 0x111111, 0.7), socks: std(opt.socks ?? 0x111111, 0.85), boots: std(0xffffff, 0.35),
    skin: std(look.skin, 0.52), face: std(0xffffff, 0.5), hair: std(look.hair, 0.62), gloves: std(opt.gloves ?? 0xffffff, 0.6),
    eye: new THREE.MeshStandardMaterial({ map: eyeTexture(opt.iris ?? 0x5b3a1c), roughness: 0.12 }), trim: std(opt.kit?.trim ?? opt.kit?.base ?? 0xffffff, 0.75),
  };
  flutter(M.shirt, 0.88); flutter(M.shorts, 0.64);
  const holder = new THREE.Group(), root = new THREE.Group(); holder.add(root);
  const bone = (p, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); p.add(b); return b; };
  const hips = bone(root, 0, HIP_Y, 0), torso = bone(hips, 0, 0, 0), head = bone(torso, 0, HEAD_Y, 0);
  const j = { holder, root, hips, torso, head };
  for (const [n, s] of [['L', -1], ['R', 1]]) {
    j['hip' + n] = bone(hips, s * 0.1, 0, 0); j['knee' + n] = bone(j['hip' + n], 0, -L.thigh, 0); j['ankle' + n] = bone(j['knee' + n], 0, -L.shin, 0);
    j['sh' + n] = bone(torso, s * SH.x, SH.y, 0); j['el' + n] = bone(j['sh' + n], 0, -ELBOW, 0);
    const f = new THREE.Object3D(); f.position.set(0, -0.035, -0.07); j['ankle' + n].add(f); j['foot' + n] = f;
    const hd = new THREE.Object3D(); hd.position.set(0, -0.3, 0); j['el' + n].add(hd); j['hand' + n] = hd;
    j['sh' + n].rotation.z = s * BIND.arm; j['hip' + n].rotation.z = s * BIND.leg;
  }
  holder.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(BONES.map((b) => j[b]));
  const add = (part, mat, tint) => { const m = new THREE.SkinnedMesh(tint ? tinted(bodyGeo(part, q), part + q, tint) : bodyGeo(part, q), mat); m.castShadow = true; m.receiveShadow = q < 2; m.frustumCulled = false; root.add(m); m.updateMatrixWorld(true); m.bind(skel, new THREE.Matrix4()); return m; };
  const mesh = {
    shirt: add(opt.long ? 'shirtLong' : 'shirt', M.shirt), shorts: add('shorts', M.shorts), legs: add('legs', M.skin), socks: add('socks', M.socks), boots: add('boots', M.boots, new THREE.Color(opt.boots ?? 0x141414)), trim: add(opt.long ? 'trimLong' : 'trim', M.trim),
  };
  if (opt.gloves !== undefined) mesh.gloves = add('gloves', M.gloves); else mesh.arms = add('arms', M.skin);
  if (opt.gloves !== undefined && !opt.long) mesh.arms = add('arms', M.skin);
  const face = new THREE.Mesh(new THREE.BufferGeometry(), M.face); face.castShadow = true; face.receiveShadow = q < 2; head.add(face);
  if (opt.hairStyle !== 'bald') { const hr = new THREE.Mesh(hairGeo(opt.hairStyle ?? 'short', q), M.hair); hr.castShadow = true; head.add(hr); mesh.hair = hr; }
  const eyes = [-1, 1].map((s) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(EYE.r * HEAD_SCALE, 28, 20), M.eye);
    const g = new THREE.Group(); g.position.set(s * EYE.x * HEAD_SCALE, EYE.y * HEAD_SCALE, EYE.z * HEAD_SCALE); g.add(m); m.rotation.y = PI / 2; head.add(g);
    return g;
  });
  root.scale.setScalar(opt.scale ?? 1);
  const h = { ...j, M, mesh, face, eyes, look, q, scale: opt.scale ?? 1, faces: new Map() };
  setFace(h, NEUTRAL);
  return h;
}
export function setFace(h, e = {}) {
  const E = { ...NEUTRAL, ...e };
  const step = h.q > 1 ? 0.5 : 0.1, r = (v) => Math.round(v / step) * step;
  for (const k of Object.keys(E)) if (k !== 'eyeX' && k !== 'eyeY') E[k] = r(E[k]);
  const key = Object.keys(NEUTRAL).map((k) => E[k].toFixed(1)).join();
  if (!h.faces.has(key)) h.faces.set(key, headGeo(h.look, E, h.q > 1 ? 1.7 : 1));
  h.face.geometry = h.faces.get(key);
  for (const g of h.eyes) g.visible = E.blink < 0.95;
  for (const g of h.eyes) g.rotation.set((e.eyeY ?? 0) * 0.4, -(e.eyeX ?? 0) * 0.5, 0); // where the eyes look: eyeX > 0 = his right
}
