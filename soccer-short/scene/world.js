// 3D world: pitch, stadium, goal + net, ball and simple posable players.
import * as THREE from 'three';
import { BALL_R } from './physics.js';

// ---------- seeded random so every render is identical ----------
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- the ball: a real truncated icosahedron (12 pentagons, 20 hexagons) ----------
function ballTextures(W = 4096, H = 2048) {
  const phi = (1 + Math.sqrt(5)) / 2;
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const pent = [], hex = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    pent.push(norm([0, a, b * phi]), norm([a, b * phi, 0]), norm([b * phi, 0, a]));
    hex.push(norm([0, a / phi, b * phi]), norm([a / phi, b * phi, 0]), norm([b * phi, 0, a / phi]));
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) hex.push(norm([a, b, c]));
  // face plane distances for a truncated icosahedron with edge 1
  const dP = 2.32744, dH = 2.26729;
  const faces = [...pent.map((n) => [...n, 1 / dP, 1]), ...hex.map((n) => [...n, 1 / dH, 0])];

  const col = document.createElement('canvas'); col.width = W; col.height = H;
  const bmp = document.createElement('canvas'); bmp.width = W; bmp.height = H;
  const cctx = col.getContext('2d'), bctx = bmp.getContext('2d');
  const cimg = cctx.createImageData(W, H), bimg = bctx.createImageData(W, H);
  const r = rng(7);
  const shadeP = pent.map(() => 0.9 + r() * 0.1), shadeH = hex.map(() => 0.96 + r() * 0.04);
  for (let y = 0; y < H; y++) {
    const th = ((y + 0.5) / H) * Math.PI, st = Math.sin(th), ct = Math.cos(th);
    for (let x = 0; x < W; x++) {
      const ph = ((x + 0.5) / W) * Math.PI * 2;
      const nx = -Math.cos(ph) * st, ny = ct, nz = Math.sin(ph) * st;
      let b1 = -1, b2 = -1, i1 = 0;
      for (let i = 0; i < 32; i++) {
        const f = faces[i];
        const s = (nx * f[0] + ny * f[1] + nz * f[2]) * f[3];
        if (s > b1) { b2 = b1; b1 = s; i1 = i; } else if (s > b2) b2 = s;
      }
      const edge = 1 - b2 / b1;
      const t = Math.min(1, Math.max(0, (edge - 0.0025) / 0.004));
      const seam = t * t * (3 - 2 * t);
      const isP = faces[i1][4] === 1;
      const base = isP ? 22 * shadeP[i1] : 246 * shadeH[i1 - 12];
      const v = 70 + (base - 70) * seam;
      const k = (y * W + x) * 4;
      cimg.data[k] = v; cimg.data[k + 1] = v; cimg.data[k + 2] = isP ? v * 1.02 : v * 0.985; cimg.data[k + 3] = 255;
      const bv = 255 * (0.35 + 0.65 * seam);
      bimg.data[k] = bimg.data[k + 1] = bimg.data[k + 2] = bv; bimg.data[k + 3] = 255;
    }
  }
  cctx.putImageData(cimg, 0, 0); bctx.putImageData(bimg, 0, 0);
  return { col, bmp };
}

let BALL_TEX = null;
export function makeBall(renderer, radius = BALL_R) {
  if (!BALL_TEX) {
    const { col, bmp } = ballTextures();
    const map = new THREE.CanvasTexture(col); map.colorSpace = THREE.SRGBColorSpace;
    const bump = new THREE.CanvasTexture(bmp);
    for (const t of [map, bump]) { t.anisotropy = renderer.capabilities.getMaxAnisotropy(); }
    BALL_TEX = { map, bump };
  }
  const mat = new THREE.MeshStandardMaterial({ map: BALL_TEX.map, bumpMap: BALL_TEX.bump, bumpScale: 1.2, roughness: 0.42, metalness: 0.0 });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), mat);
  mesh.castShadow = true;
  const spinner = new THREE.Group(); // outer group = position, mesh = spin
  spinner.add(mesh);
  spinner.userData.mesh = mesh;
  return spinner;
}

// ---------- pitch ----------
const FIELD = { x0: -50, x1: 50, z0: -16, z1: 84 };
// fullPitch: the whole 105 m pitch, with the second goal's markings at z = 105
const FIELD_FULL = { x0: -50, x1: 50, z0: -16, z1: 121 };
export const PITCH_LEN = 105;
function grassTexture(renderer, F = FIELD, full = false) {
  const S = 4096;
  const pxPerM = S / (F.x1 - F.x0);
  const SZ = Math.round((F.z1 - F.z0) * pxPerM);
  const c = document.createElement('canvas'); c.width = S; c.height = SZ;
  const ctx = c.getContext('2d');
  const r = rng(3);
  const X = (x) => (x - F.x0) * pxPerM, Z = (z) => (z - F.z0) * pxPerM;
  // mowing stripes (across the pitch, every 5.5 m from the goal line)
  for (let i = -4; i < (full ? 23 : 20); i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3c8a37' : '#47993f';
    ctx.fillRect(0, Z(i * 5.5), S, 5.5 * pxPerM + 1);
  }
  // grain
  const img = ctx.getImageData(0, 0, S, SZ);
  for (let k = 0; k < img.data.length; k += 4) {
    const n = (r() - 0.5) * 26;
    img.data[k] += n * 0.6; img.data[k + 1] += n; img.data[k + 2] += n * 0.4;
  }
  ctx.putImageData(img, 0, 0);
  // soft blotches
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(${r() < 0.5 ? '20,60,20' : '120,160,70'},${0.03 + r() * 0.04})`;
    ctx.beginPath(); ctx.arc(r() * S, r() * SZ, 10 + r() * 60, 0, Math.PI * 2); ctx.fill();
  }
  // lines
  ctx.strokeStyle = 'rgba(245,245,240,0.92)';
  ctx.lineWidth = 0.12 * pxPerM;
  const line = (pts) => { ctx.beginPath(); pts.forEach(([x, z], i) => (i ? ctx.lineTo(X(x), Z(z)) : ctx.moveTo(X(x), Z(z)))); ctx.stroke(); };
  line([[-34, 0], [34, 0]]);                                   // goal line
  const zEnd = full ? PITCH_LEN : 84;
  line([[-34, 0], [-34, zEnd]]); line([[34, 0], [34, zEnd]]);  // touchlines
  if (full) { // the far end: the same markings, mirrored
    const L2 = PITCH_LEN;
    line([[-34, L2], [34, L2]]);
    line([[-20.16, L2], [-20.16, L2 - 16.5], [20.16, L2 - 16.5], [20.16, L2]]);
    line([[-9.16, L2], [-9.16, L2 - 5.5], [9.16, L2 - 5.5], [9.16, L2]]);
    const a2 = Math.acos(5.5 / 9.15);
    ctx.beginPath(); ctx.arc(X(0), Z(L2 - 11), 9.15 * pxPerM, -Math.PI / 2 - a2, -Math.PI / 2 + a2); ctx.stroke();
    ctx.fillStyle = 'rgba(245,245,240,0.92)';
    ctx.beginPath(); ctx.arc(X(0), Z(L2 - 11), 0.15 * pxPerM, 0, Math.PI * 2); ctx.fill();
    for (const sx of [-34, 34]) { ctx.beginPath(); ctx.arc(X(sx), Z(L2), 1 * pxPerM, sx < 0 ? -Math.PI / 2 : Math.PI, sx < 0 ? 0 : Math.PI * 1.5); ctx.stroke(); }
  }
  line([[-20.16, 0], [-20.16, 16.5], [20.16, 16.5], [20.16, 0]]); // penalty box
  line([[-9.16, 0], [-9.16, 5.5], [9.16, 5.5], [9.16, 0]]);   // six-yard box
  line([[-34, 52.5], [34, 52.5]]);                              // halfway
  ctx.beginPath(); ctx.arc(X(0), Z(52.5), 9.15 * pxPerM, 0, Math.PI * 2); ctx.stroke();
  // penalty arc (only the part outside the box)
  const a = Math.acos(5.5 / 9.15);
  ctx.beginPath(); ctx.arc(X(0), Z(11), 9.15 * pxPerM, Math.PI / 2 - a, Math.PI / 2 + a); ctx.stroke();
  ctx.fillStyle = 'rgba(245,245,240,0.92)';
  for (const [x, z] of [[0, 11], [0, 52.5]]) { ctx.beginPath(); ctx.arc(X(x), Z(z), 0.15 * pxPerM, 0, Math.PI * 2); ctx.fill(); }
  // corner arcs
  for (const sx of [-34, 34]) { ctx.beginPath(); ctx.arc(X(sx), Z(0), 1 * pxPerM, sx < 0 ? 0 : Math.PI / 2, sx < 0 ? Math.PI / 2 : Math.PI); ctx.stroke(); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function crowdTexture() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const r = rng(11);
  ctx.fillStyle = '#161a22'; ctx.fillRect(0, 0, W, H);
  const shirts = ['#a33a3a', '#b9bcc2', '#34508f', '#b8a24a', '#2a2a2a', '#a8644f', '#3f7f77', '#8f949c', '#7d2a2f', '#4d6ea8', '#3a3f4a', '#5a5f6a'];
  const skins = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
  const rows = 28, cols = 64;
  for (let j = 0; j < rows; j++) {
    const y = (j + 0.6) * (H / rows);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, y + 6, W, 3);
    for (let i = 0; i < cols; i++) {
      if (r() < 0.08) continue;
      const x = (i + 0.5 + (r() - 0.5) * 0.4) * (W / cols);
      ctx.fillStyle = shirts[Math.floor(r() * shirts.length)];
      ctx.fillRect(x - 5, y - 2, 10, 9);
      ctx.fillStyle = skins[Math.floor(r() * skins.length)];
      ctx.beginPath(); ctx.arc(x, y - 6, 3.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const DEFAULT_BOARDS = ['CURVE IT', 'SPIN', 'TOP BINS', 'MAGNUS', 'BEND IT', 'GOLAZO', 'AIR', 'FREE KICK'];
function boardTexture(words = DEFAULT_BOARDS) {
  const W = 2048, H = 64;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const cols = ['#0b3d91', '#111111', '#0f7b6c', '#b5179e', '#e85d04', '#1b1b3a', '#c1121f', '#006d77'];
  const w = W / words.length;
  words.forEach((wd, i) => {
    ctx.fillStyle = cols[i]; ctx.fillRect(i * w, 0, w, H);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 40px InterB, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(wd, i * w + w / 2, H / 2 + 2);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}

function skyTexture() {
  const c = document.createElement('canvas'); c.width = 16; c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#3f7fd6'); g.addColorStop(0.55, '#8fbbe8'); g.addColorStop(1, '#dbe9f5');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeStadium(renderer, opts = {}) {
  const scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog(0xc9d9e6, 30, 300);

  const hemi = new THREE.HemisphereLight(0xdfeeff, 0x3d6b2f, 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sun.position.set(-28, 45, 26);
  sun.target.position.set(0, 0, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -34; sc.right = 34; sc.top = 40; sc.bottom = -40; sc.near = 10; sc.far = 140;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  // pitch
  const F = opts.fullPitch ? FIELD_FULL : FIELD;
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(F.x1 - F.x0, F.z1 - F.z0),
    new THREE.MeshStandardMaterial({ map: grassTexture(renderer, F, !!opts.fullPitch), roughness: 0.95 }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.set((F.x0 + F.x1) / 2, 0, (F.z0 + F.z1) / 2);
  grass.receiveShadow = true;
  scene.add(grass);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x2f6b2b, roughness: 1 }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.01;
  scene.add(outer);

  // stands: behind the goal, both sides and far end, each with a roof
  const crowd = crowdTexture();
  crowd.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const standMat = (rx, ry) => { const t = crowd.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return new THREE.MeshStandardMaterial({ map: t, roughness: 1, color: 0xa8a8a8 }); };
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.8, side: THREE.DoubleSide });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x1b2230, roughness: 0.9 });
  const trussMat = new THREE.MeshStandardMaterial({ color: 0xb8c0cc, roughness: 0.5, metalness: 0.4 });
  // build one stand in local space (front edge along x at z=0, rising toward -z), then place it
  const makeStand = (width) => {
    const g = new THREE.Group();
    const tier = new THREE.Mesh(new THREE.PlaneGeometry(width, 25), standMat(width / 18, 1.6));
    tier.rotation.x = -0.65; tier.position.set(0, 1.6 + 10, -7.6);
    g.add(tier);
    const front = new THREE.Mesh(new THREE.BoxGeometry(width, 1.7, 0.4), wallMat);
    front.position.set(0, 0.85, 0.2); g.add(front);
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(width, 22), roofMat);
    roof.rotation.x = -Math.PI / 2 + 0.12; roof.position.set(0, 24.5, -10);
    g.add(roof);
    const back = new THREE.Mesh(new THREE.BoxGeometry(width, 5.5, 0.4), wallMat);
    back.position.set(0, 22.8, -15.3); g.add(back);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(width, 0.8, 0.8), trussMat);
    lip.position.set(0, 23.2, 0.8); g.add(lip);
    return g;
  };
  const behind = makeStand(150); behind.position.set(0, 0, -10); scene.add(behind);
  const far = makeStand(150); far.position.set(0, 0, 115); far.rotation.y = Math.PI; scene.add(far);
  for (const sx of [-1, 1]) {
    const side = makeStand(160); side.position.set(sx * 44, 0, 50); side.rotation.y = -sx * Math.PI / 2; scene.add(side);
  }

  // advertising boards
  const btex = boardTexture(opts.boards);
  const boardMat = new THREE.MeshStandardMaterial({ map: btex, roughness: 0.5, emissive: 0xffffff, emissiveMap: btex, emissiveIntensity: 0.25 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(70, 0.9, 0.15), [0, 0, 0, 0, boardMat, boardMat].map((m) => m || new THREE.MeshStandardMaterial({ color: 0x111111 })));
  back.position.set(0, 0.45, -5.5); back.castShadow = true; scene.add(back);
  if (opts.fullPitch) {
    const back2 = back.clone(); back2.position.set(0, 0.45, PITCH_LEN + 5.5); back2.rotation.y = Math.PI; scene.add(back2);
  }
  for (const sx of [-1, 1]) {
    const len = opts.fullPitch ? 126 : 90;
    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.9, len), new THREE.MeshStandardMaterial({ color: 0x0b3d91 }));
    sb.position.set(sx * 38, 0.45, opts.fullPitch ? PITCH_LEN / 2 : 40); scene.add(sb);
  }

  return { scene, sun, hemi };
}

// ---------- goal + net ----------
export const GOAL = { half: 3.66, h: 2.44, topDepth: 1.0, baseDepth: 2.0 };
export function makeGoal() {
  const g = new THREE.Group();
  const post = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
  const pr = 0.06;
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, GOAL.h, 16), post);
    p.position.set(sx * GOAL.half, GOAL.h / 2, 0); p.castShadow = true; g.add(p);
    // back frame (thin grey)
    const fm = new THREE.MeshStandardMaterial({ color: 0xcfd4da, roughness: 0.5 });
    const a = new THREE.Vector3(sx * GOAL.half, GOAL.h, -GOAL.topDepth), b = new THREE.Vector3(sx * GOAL.half, 0, -GOAL.baseDepth);
    const len = a.distanceTo(b);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, len, 8), fm);
    bar.position.copy(a).add(b).multiplyScalar(0.5);
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize());
    g.add(bar);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, GOAL.topDepth, 8), fm);
    top.rotation.x = Math.PI / 2; top.position.set(sx * GOAL.half, GOAL.h, -GOAL.topDepth / 2); g.add(top);
  }
  const cb = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, GOAL.half * 2 + pr * 2, 16), post);
  cb.rotation.z = Math.PI / 2; cb.position.set(0, GOAL.h, 0); cb.castShadow = true; g.add(cb);

  // net as a grid of line segments we can deform
  const step = 0.13;
  const panels = [];
  const backP = (u, v) => [(-GOAL.half + 2 * GOAL.half * u), GOAL.h * v, -(GOAL.baseDepth + (GOAL.topDepth - GOAL.baseDepth) * v)];
  const topP = (u, v) => [(-GOAL.half + 2 * GOAL.half * u), GOAL.h, -GOAL.topDepth * v];
  const sideP = (sx) => (u, v) => { const zb = -(GOAL.baseDepth + (GOAL.topDepth - GOAL.baseDepth) * v); return [sx * GOAL.half, GOAL.h * v, zb * u]; };
  panels.push({ f: backP, nu: Math.round(2 * GOAL.half / step), nv: Math.round(GOAL.h / step), deform: 1 });
  panels.push({ f: topP, nu: Math.round(2 * GOAL.half / step), nv: Math.round(GOAL.topDepth / step), deform: 0.6 });
  panels.push({ f: sideP(-1), nu: Math.round(GOAL.baseDepth / step), nv: Math.round(GOAL.h / step), deform: 0.3 });
  panels.push({ f: sideP(1), nu: Math.round(GOAL.baseDepth / step), nv: Math.round(GOAL.h / step), deform: 0.3 });
  const base = [], weight = [], idx = [];
  for (const P of panels) {
    const o = base.length / 3;
    for (let j = 0; j <= P.nv; j++) for (let i = 0; i <= P.nu; i++) {
      const p = P.f(i / P.nu, j / P.nv);
      // slight sag between frame bars
      const sag = P.f === backP ? 0.06 * Math.sin(Math.PI * i / P.nu) : 0;
      base.push(p[0], p[1], p[2] - sag); weight.push(P.deform);
    }
    const id = (i, j) => o + j * (P.nu + 1) + i;
    for (let j = 0; j <= P.nv; j++) for (let i = 0; i <= P.nu; i++) {
      if (i < P.nu) idx.push(id(i, j), id(i + 1, j));
      if (j < P.nv) idx.push(id(i, j), id(i, j + 1));
    }
  }
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(base);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const net = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xf4f4f4, transparent: true, opacity: 0.85 }));
  g.add(net);
  const baseArr = Float32Array.from(base);
  // bulge the net around point c (world == goal space), by `amount` metres along dir
  g.userData.setBulge = (c, amount, dir, sigma = 0.55) => {
    const a = pos;
    for (let k = 0, n = baseArr.length / 3; k < n; k++) {
      const x = baseArr[k * 3], y = baseArr[k * 3 + 1], z = baseArr[k * 3 + 2];
      let d = 0;
      if (c && amount > 0) {
        const dx = x - c.x, dy = y - c.y, dz = z - c.z;
        d = amount * Math.exp(-(dx * dx + dy * dy + dz * dz) / (sigma * sigma)) * weight[k];
      }
      a[k * 3] = x + dir.x * d; a[k * 3 + 1] = y + dir.y * d; a[k * 3 + 2] = z + dir.z * d;
    }
    geo.attributes.position.needsUpdate = true;
  };
  g.userData.backZ = (y) => -(GOAL.baseDepth + (GOAL.topDepth - GOAL.baseDepth) * (y / GOAL.h));
  return g;
}

// ---------- simple posable humans ----------
const L = { thigh: 0.44, shin: 0.43, ankle: 0.07 };
export function makeHuman(opt = {}) {
  const s = opt.scale ?? 1;
  const std = (c, r = 0.75) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const M = {
    shirt: std(opt.shirt ?? 0x1e6fe0), shorts: std(opt.shorts ?? 0xffffff), socks: std(opt.socks ?? 0x1e6fe0),
    skin: std(opt.skin ?? 0xc68642, 0.6), boots: std(opt.boots ?? 0x111111, 0.4), hair: std(opt.hair ?? 0x1a1410, 0.9),
    gloves: std(opt.gloves ?? opt.skin ?? 0xc68642, 0.6), arms: std(opt.arms ?? opt.skin ?? 0xc68642, 0.6), legs: std(opt.legs ?? opt.skin ?? 0xc68642, 0.6),
  };
  const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m; };
  const cap = (r, len) => new THREE.CapsuleGeometry(r, len, 6, 14);

  const holder = new THREE.Group();   // world placement + tilts
  const root = new THREE.Group();     // facing direction
  holder.add(root);
  root.scale.setScalar(s);
  const hips = new THREE.Group(); hips.position.y = L.thigh + L.shin + L.ankle; root.add(hips);
  const j = { holder, root, hips };

  hips.add(mesh(cap(0.13, 0.08), M.shorts, 0, 0.02, 0)).scale.set(1.25, 1, 0.9);
  for (const [side, n] of [[-1, 'L'], [1, 'R']]) {
    const hip = new THREE.Group(); hip.position.set(side * 0.1, 0, 0); hips.add(hip);
    hip.add(mesh(new THREE.CylinderGeometry(0.09, 0.085, 0.2, 14), M.shorts, 0, -0.08, 0));
    hip.add(mesh(cap(0.072, L.thigh - 0.12), M.legs, 0, -L.thigh / 2 - 0.02, 0));
    const knee = new THREE.Group(); knee.position.y = -L.thigh; hip.add(knee);
    knee.add(mesh(cap(0.062, L.shin - 0.1), M.socks, 0, -L.shin / 2, 0));
    const ankle = new THREE.Group(); ankle.position.y = -L.shin; knee.add(ankle);
    const foot = mesh(new THREE.BoxGeometry(0.1, 0.075, 0.27, 2, 2, 2), M.boots, 0, -0.035, -0.07);
    ankle.add(foot);
    j['hip' + n] = hip; j['knee' + n] = knee; j['ankle' + n] = ankle; j['foot' + n] = foot;
  }
  const torso = new THREE.Group(); hips.add(torso); j.torso = torso;
  torso.add(mesh(cap(0.155, 0.26), M.shirt, 0, 0.3, 0)).scale.set(1.18, 1, 0.78);
  torso.add(mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 10), M.skin, 0, 0.58, 0));
  const head = new THREE.Group(); head.position.y = 0.62; torso.add(head); j.head = head;
  head.add(mesh(new THREE.SphereGeometry(0.105, 20, 16), M.skin, 0, 0.1, 0)).scale.set(0.92, 1.05, 1);
  const hair = mesh(new THREE.SphereGeometry(0.112, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), M.hair, 0, 0.115, 0.01);
  hair.scale.set(0.95, 1, 1.02); hair.rotation.x = 0.5; hair.position.z = 0.02; head.add(hair);
  for (const [side, n] of [[-1, 'L'], [1, 'R']]) {
    const sh = new THREE.Group(); sh.position.set(side * 0.215, 0.49, 0); torso.add(sh);
    sh.add(mesh(new THREE.SphereGeometry(0.068, 12, 10), M.shirt, 0, -0.02, 0));
    sh.add(mesh(new THREE.CylinderGeometry(0.064, 0.058, 0.14, 12), M.shirt, 0, -0.08, 0));
    sh.add(mesh(cap(0.048, 0.2), M.arms, 0, -0.16, 0));
    const el = new THREE.Group(); el.position.y = -0.29; sh.add(el);
    el.add(mesh(cap(0.042, 0.19), M.arms, 0, -0.13, 0));
    el.add(mesh(new THREE.SphereGeometry(0.05, 12, 10), M.gloves, 0, -0.28, 0));
    j['sh' + n] = sh; j['el' + n] = el;
  }
  return { ...j, M, scale: s };
}

// pose: { torsoX, torsoY, torsoZ, headX, headY, hipX:[l,r], hipY, hipZ, knee, ankle, shX, shZ, elX, ground:true }
export function applyPose(h, p) {
  const g = (k, i, d = 0) => (p[k] ? p[k][i] ?? d : d);
  h.torso.rotation.set(p.torsoX ?? 0, p.torsoY ?? 0, p.torsoZ ?? 0);
  h.head.rotation.set(p.headX ?? 0, p.headY ?? 0, 0);
  ['L', 'R'].forEach((n, i) => {
    h['hip' + n].rotation.set(g('hipX', i), g('hipY', i), g('hipZ', i), 'YXZ');
    h['knee' + n].rotation.set(g('knee', i), 0, 0);
    // keep feet roughly flat unless told otherwise
    const flat = -(g('hipX', i) + g('knee', i));
    h['ankle' + n].rotation.set(p.ankle ? g('ankle', i) : flat * 0.85, 0, 0);
    h['sh' + n].rotation.set(g('shX', i), g('shY', i), g('shZ', i), p.shY ? 'XZY' : 'XYZ'); // shY (optional) turns the arm about its own length
    h['el' + n].rotation.set(g('elX', i), 0, 0);
  });
  // put the lowest foot on the ground
  let drop = 0;
  ['L', 'R'].forEach((n, i) => {
    const hx = g('hipX', i), k = g('knee', i), hz = g('hipZ', i);
    const d = (L.thigh * Math.cos(hx) + L.shin * Math.cos(hx + k)) * Math.cos(hz);
    drop = Math.max(drop, d);
  });
  h.hips.position.y = (p.ground === false ? L.thigh + L.shin : drop) + L.ankle + (p.lift ?? 0);
  h.hips.position.z = p.hipsZ ?? 0;
}

export function mixPose(a, b, f) {
  const out = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const va = a[k], vb = b[k];
    if (Array.isArray(va) || Array.isArray(vb)) {
      const A = va ?? [0, 0], B = vb ?? [0, 0];
      out[k] = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f];
    } else if (typeof (va ?? vb) === 'number') {
      out[k] = (va ?? 0) + ((vb ?? 0) - (va ?? 0)) * f;
    } else out[k] = f < 0.5 ? va : vb;
  }
  return out;
}

export const POSES = {
  stand: { hipX: [0.02, -0.02], knee: [-0.06, -0.06], hipZ: [-0.04, 0.04], shX: [0.05, 0.05], shZ: [-0.12, 0.12], elX: [0.2, 0.2] },
  wall: { hipX: [0.02, 0.02], knee: [-0.05, -0.05], hipZ: [-0.05, 0.05], shX: [0.42, 0.42], shZ: [0.38, -0.38], elX: [0.95, 0.95], torsoX: -0.06, headX: 0.06 },
  keeper: { hipX: [0.38, 0.38], knee: [-0.75, -0.75], hipZ: [-0.16, 0.16], torsoX: -0.34, headX: 0.25, shX: [0.55, 0.55], shZ: [-0.55, 0.55], elX: [0.55, 0.55] },
  duck: { hipX: [1.25, 1.15], knee: [-2.05, -2.0], hipZ: [-0.12, 0.12], torsoX: -0.75, headX: -0.2, shX: [2.75, 2.75], shZ: [-0.25, 0.25], elX: [1.95, 1.95] },
  kick0: { hipX: [0.32, -0.75], knee: [-0.5, -1.65], torsoX: 0.1, torsoY: -0.15, shX: [0.35, -0.55], shZ: [-1.05, 0.45], elX: [0.4, 0.6] },
  kick1: { hipX: [0.18, 0.42], hipY: [0, -0.62], knee: [-0.38, -0.22], torsoX: 0.06, torsoY: 0.22, torsoZ: -0.08, shX: [0.25, 0.25], shZ: [-1.25, 0.35], elX: [0.35, 0.6] },
  kick2: { hipX: [0.12, 1.05], hipY: [0, -0.3], hipZ: [0, -0.32], knee: [-0.3, -0.38], torsoX: -0.12, torsoY: 0.35, torsoZ: -0.05, shX: [0.1, 0.65], shZ: [-0.95, 0.2], elX: [0.35, 0.9] },
};

export function runPose(p) {
  const s = Math.sin(p), c = Math.cos(p);
  const sL = Math.sin(p + Math.PI), cL = Math.cos(p + Math.PI);
  return {
    hipX: [0.75 * sL, 0.75 * s],
    knee: [-0.2 - 1.15 * Math.max(0, cL), -0.2 - 1.15 * Math.max(0, c)],
    torsoX: -0.18, headX: 0.12,
    shX: [-0.65 * sL, -0.65 * s], shZ: [-0.12, 0.12], elX: [1.3, 1.3],
    lift: 0.05 * Math.abs(Math.sin(p)),
  };
}

export function kickPose(ph) {
  // ph: 0 = back-swing (plant), 0.55 = contact, 1 = follow-through
  const sm = (x) => x * x * (3 - 2 * x);
  if (ph <= 0.55) return mixPose(POSES.kick0, POSES.kick1, sm(Math.max(0, ph) / 0.55));
  return mixPose(POSES.kick1, POSES.kick2, sm(Math.min(1, (ph - 0.55) / 0.45)));
}

export function faceAngle(dx, dz) { return Math.atan2(-dx, -dz); }

export function setKit(h, c) {
  for (const k of Object.keys(c)) if (h.M[k]) h.M[k].color.set(c[k]);
}
