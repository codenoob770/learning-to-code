// Robot tester: walks, jumps, climbs, swims and bounces round the map like a player, and checks who can be reached.
//   node tools/check_map.mjs open     every player and golden ball can be reached
//   node tools/check_map.mjs shut     locked players can NOT be reached while the gates are shut
// (run map/build.luau first; the two can run at the same time)
import fs from 'fs';
const map = JSON.parse(fs.readFileSync(new URL('../build/map.json', import.meta.url)));
const only = process.argv.find(a => a.startsWith('zone=')); // quick test of one scene: zone=city
if (only) { const z = only.slice(5); map.parts = map.parts.filter(p => p.z === z); map.spots = map.spots.filter(p => p.zone === z); map.stars = map.stars.filter(p => p.zone === z); }
const JUMP = 50, WALK = 20, SPRINT = 32, RADIUS = 3.8;
const has = (p, t) => Array.isArray(p.tags) && p.tags.includes(t);
const parts = map.parts.map((p, i) => {
  const [x, y, z, a, b, c, d, e, f, g, h, k] = p.cf;
  const s = p.s, R = [a, b, c, d, e, f, g, h, k];
  const ex = [0, 1, 2].map(r => Math.abs(R[r * 3]) * s[0] / 2 + Math.abs(R[r * 3 + 1]) * s[1] / 2 + Math.abs(R[r * 3 + 2]) * s[2] / 2);
  return { ...p, i, x, y, z, R, h: [s[0] / 2, s[1] / 2, s[2] / 2], ex, top: y + ex[1], bot: y - ex[1], kill: has(p, 'Kill'), spin: has(p, 'Spin'), gate: has(p, 'Gate') };
});
const CELL = 4, YC = 6, off = 2048;
const key = (i, j) => i * 4096 + j, key3 = (i, k, j) => (i * 4096 + j) * 512 + k;
const hash = new Map();
const solids = parts.filter(p => (p.k || (p.kill && !p.spin)));
for (const p of solids) for (let i = Math.floor((p.x - p.ex[0] - 1) / CELL); i <= Math.floor((p.x + p.ex[0] + 1) / CELL); i++) for (let j = Math.floor((p.z - p.ex[2] - 1) / CELL); j <= Math.floor((p.z + p.ex[2] + 1) / CELL); j++) for (let k = Math.floor((p.bot - 0.1) / YC); k <= Math.floor((p.top + 0.1) / YC); k++) { const q = key3(i + off, k + 100, j + off), l = hash.get(q); if (l) l.push(p); else hash.set(q, [p]); }
const shut = process.argv.includes('shut');
const gatesOpen = !shut;
function inside(p, x, y, z, inf) {
  const dx = x - p.x, dy = y - p.y, dz = z - p.z, R = p.R;
  if (Math.abs(dy) > p.ex[1] + 0.05) return false;
  const lx = R[0] * dx + R[3] * dy + R[6] * dz, ly = R[1] * dx + R[4] * dy + R[7] * dz, lz = R[2] * dx + R[5] * dy + R[8] * dz;
  if (p.sh === 'Ball') return dx * dx + dy * dy + dz * dz < p.h[0] ** 2;
  if (p.sh === 'Cylinder') return Math.abs(lx) < p.h[0] && ly * ly + lz * lz < (p.h[1] + inf) ** 2;
  if (p.sh === 'WedgePart') return Math.abs(lx) < p.h[0] + inf && Math.abs(lz) < p.h[2] + inf && ly > -p.h[1] && ly < -p.h[1] + (lz + p.h[2]) / (2 * p.h[2]) * 2 * p.h[1];
  return Math.abs(lx) < p.h[0] + inf && Math.abs(ly) < p.h[1] && Math.abs(lz) < p.h[2] + inf;
}
function blocked(x, y, z, inf) {
  const l = hash.get(key3(Math.floor(x / CELL) + off, Math.floor(y / YC) + 100, Math.floor(z / CELL) + off));
  if (l) for (const p of l) if (!(p.gate && gatesOpen) && inside(p, x, y, z, inf)) return true;
  return false;
}
const body = (x, y, z, inf = 0.45) => blocked(x, y + 0.7, z, inf) || blocked(x, y + 2.6, z, inf) || blocked(x, y + 4.7, z, inf);
// places to stand
const nodes = [];
const add = (x, y, z, p, kind) => { nodes.push({ x, y, z, p, kind }); };
for (const p of parts) {
  if (p.c === 'TrussPart') {
    for (let y = p.bot; y <= p.top + 0.01; y += 2) for (const [dx, dz] of [[1.7, 0], [-1.7, 0], [0, 1.7], [0, -1.7]]) add(p.x + dx, Math.min(y, p.top - 0.4), p.z + dz, p, 'climb');
    continue;
  }
  if (!p.k || p.kill || p.gate || p.n === 'Edge') continue;
  const up = [p.R[3], p.R[4], p.R[5]];
  if (p.sh === 'Ball') { if (p.s[0] > 3) add(p.x, p.top, p.z, p); continue; }
  if (p.sh === 'Cylinder') {
    if (Math.abs(p.R[3]) < 0.9) continue;
    const r = p.h[1] - 0.15; add(p.x, p.top, p.z, p);
    const rings = Math.max(1, Math.ceil(r / 4));
    for (let q = 1; q <= rings; q++) { const rr = r * q / rings, n = Math.max(8, Math.ceil(rr * 6.28 / 4)); for (let a = 0; a < n; a++) add(p.x + Math.cos(a / n * 6.283) * rr, p.top, p.z + Math.sin(a / n * 6.283) * rr, p); }
    continue;
  }
  const wedge = p.sh === 'WedgePart';
  if (up[1] < 0.55) continue;
  const g = len => { const l = Math.max(len - 0.3, 0.1), n = Math.max(1, Math.ceil(l / (len > 60 ? (only || len < 200 ? 3.6 : 5.4) : 2.6))); return Array.from({ length: n + 1 }, (_, i) => -l / 2 + l * i / n); };
  for (const lx of g(p.s[0])) for (const lz of g(p.s[2])) {
    const ly = wedge ? -p.h[1] + (lz + p.h[2]) / p.s[2] * p.s[1] : p.h[1];
    add(p.x + p.R[0] * lx + p.R[1] * ly + p.R[2] * lz, p.y + p.R[3] * lx + p.R[4] * ly + p.R[5] * lz, p.z + p.R[6] * lx + p.R[7] * ly + p.R[8] * lz, p);
  }
}
const water = parts.filter(p => has(p, 'WaterFill')), carve = parts.filter(p => has(p, 'WaterCarve'));
const inWater = (x, y, z) => water.some(p => inside(p, x, y, z, 0)) && !carve.some(p => inside(p, x, y, z, 0));
for (const w of water) for (let x = w.x - w.h[0] + 2; x < w.x + w.h[0]; x += 5) for (let z = w.z - w.h[2] + 2; z < w.z + w.h[2]; z += 5) for (const y of [-4, -10, -16, -22, -27]) if (inWater(x, y + 1, z)) add(x, y, z, w, 'swim');
const start0 = nodes.length;
for (let i = nodes.length - 1; i >= 0; i--) { const n = nodes[i]; const inf = n.kind === 'climb' ? 0.3 : 0.45; if (n.kind === 'swim' ? blocked(n.x, n.y + 2, n.z, 0.6) : body(n.x, n.y, n.z, inf) || (n.kind !== 'climb' && blocked(n.x, n.y + 0.25, n.z, 0))) { nodes[i] = nodes[nodes.length - 1]; nodes.pop(); } }
const NC = 8, nh = new Map();
nodes.forEach((n, i) => { n.i = i; const k = key(Math.floor(n.x / NC) + off, Math.floor(n.z / NC) + off); if (!nh.has(k)) nh.set(k, []); nh.get(k).push(n); });
const near = (x, z, r, f) => { for (let i = Math.floor((x - r) / NC); i <= Math.floor((x + r) / NC); i++) for (let j = Math.floor((z - r) / NC); j <= Math.floor((z + r) / NC); j++) { const l = nh.get(key(i + off, j + off)); if (l) for (const n of l) f(n); } };
const seg = (ax, ay, az, bx, by, bz, n = 6, inf = 0.4) => { for (let i = 1; i < n; i++) { const t = i / n; if (body(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t, inf)) return false; } return true; };
function arc(A, B, v, g, T) { // several ways to fly the same jump
  const dy = B.y - A.y, n = Math.max(10, Math.ceil(T * 50), Math.ceil(Math.abs(v - g * T) * T / 0.9 * (dy < -6 ? 1 : 0)));
  const y = t => A.y + v * t - g * t * t / 2;
  let ok = true;
  for (let i = 1; i < n && ok; i++) { const t = T * i / n, s = i / n; if (body(A.x + (B.x - A.x) * s, Math.max(y(t), i > n * 0.8 ? B.y : -1e9), A.z + (B.z - A.z) * s, 0.35)) ok = false; }
  if (ok) return true;
  ok = true; // straight up first, then over
  const Tup = T * 0.45;
  for (let i = 1; i < n && ok; i++) { const t = T * i / n, s = Math.max(0, (t - Tup) / (T - Tup)); if (body(A.x + (B.x - A.x) * s, Math.max(y(t), s > 0.25 ? B.y : -1e9), A.z + (B.z - A.z) * s, 0.35)) ok = false; }
  return ok && Math.hypot(B.x - A.x, B.z - A.z) < SPRINT * (T - Tup) * 0.9;
}
const drop = (A, B) => { for (let i = 1; i <= 4; i++) if (body(A.x + (B.x - A.x) * i / 4, A.y + 0.1, A.z + (B.z - A.z) * i / 4, 0.35)) return false; const h = A.y - B.y; for (let y = 0.9; y < h; y += 0.9) if (body(B.x, B.y + y, B.z, 0.35)) return false; return true; };
const pads = new Map(parts.filter(p => has(p, 'Bounce')).map(p => [p.i, p.attr.Power]));
const tps = new Map(parts.filter(p => has(p, 'Teleport')).map(p => [p.i, p.attr.To]));
const vanish = p => has(p, 'Vanish');
function explore(start, opts = {}) {
  const dist = new Float64Array(nodes.length).fill(Infinity), from = new Int32Array(nodes.length).fill(-1), skill = new Float32Array(nodes.length), done = new Uint8Array(nodes.length);
  const heap = []; const push = (d, i, a = -1, sk = 0, test = null) => { let k = heap.length; heap.push([d, i, a, sk, test]); while (k) { const q = (k - 1) >> 1; if (heap[q][0] <= heap[k][0]) break; [heap[q], heap[k]] = [heap[k], heap[q]]; k = q; } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[c], heap[k]] = [heap[k], heap[c]]; k = c; } } return r; };
  const at = ([x, y, z]) => { let b = null, bd = 1e9; near(x, z, 12, n => { const d = Math.hypot(n.x - x, n.z - z) + Math.abs(n.y - y + 3) * 2; if (d < bd && n.kind !== 'climb') { bd = d; b = n; } }); return b; };
  const s = at(start); dist[s.i] = 0; push(0, s.i);
  while (heap.length) {
    const [d, ai, fi, sk0, test] = pop(); if (done[ai]) continue;
    if (test && !test()) continue; // only look for walls when this is really the best way
    done[ai] = 1; dist[ai] = d; from[ai] = fi; skill[ai] = fi < 0 ? 0 : Math.max(skill[fi], sk0);
    const A = nodes[ai], g = A.y > 780 ? 60 : 196.2;
    const relax = (B, c, sk, test) => { const nd = d + c; if (nd < dist[B.i]) { if (!test) dist[B.i] = nd; push(nd, B.i, ai, sk, test); } };
    const flatA = A.p.s[0] > 14 && A.p.s[2] > 14;
    if (tps.has(A.p.i)) { const B = at(tps.get(A.p.i)); if (B) relax(B, 1, 0); }
    const v = pads.get(A.p.i) || JUMP, pad = pads.has(A.p.i);
    const H = v * v / (2 * g);
    const reach = A.kind === 'swim' ? 7.6 : A.kind === 'climb' ? 9 : pad ? 60 : g < 100 ? 56 : 26;
    near(A.x, A.z, reach, B => {
      if (done[B.i] || B === A) return;
      const dx = B.x - A.x, dz = B.z - A.z, D = Math.hypot(dx, dz), dy = B.y - A.y;
      if (A.y > 780 && B.y < 780) return; // the game puts you back on the moon if you fall off
      if (D > reach || dist[B.i] <= d + D * 0.01) return;
      if (A.kind === 'swim' && B.kind === 'swim') { if (D < 7.6 && Math.abs(dy) < 6.5 && !blocked(A.x + dx / 2, A.y + 2 + dy / 2, A.z + dz / 2, 0.8) && !blocked(A.x + dx / 4, A.y + 2 + dy / 4, A.z + dz / 4, 0.8) && !blocked(A.x + dx * .75, A.y + 2 + dy * .75, A.z + dz * .75, 0.8)) relax(B, D * 0.01, 0); return; }
      if (B.kind === 'swim') { if (dy < 6 && D < 6 && seg(A.x, A.y + 0.3, A.z, B.x, Math.max(B.y, -40), B.z, 5, 0.3)) relax(B, D * 0.01, 0); else if (dy < 0 && D < 20 && B.y === -4 && drop(A, B)) relax(B, D * 0.02, 0); return; }
      if (A.kind === 'swim') { if (D < 6 && dy < 5 && dy > -8 && seg(A.x, Math.max(A.y, B.y), A.z, B.x, B.y, B.z, 5, 0.3)) relax(B, D * 0.01, 0); return; }
      if (A.kind === 'climb' && B.kind === 'climb' && A.p === B.p) { if (Math.abs(dy) < 2.6) relax(B, 0.03, 0); return; }
      if (B.p === A.p && D > 9) return;
      if (D > 6 && flatA && !pad && Math.abs(dy) < 1.7 && B.p.s[0] > 9 && B.p.s[2] > 9 && !A.kind && !B.kind && A.y > -1 && A.y < 1) return; // just walk
      if ((D < 4.6 || (D < 7.8 && flatA && B.p.s[0] > 14 && B.p.s[2] > 14)) && Math.abs(dy) < 1.7) { if (seg(A.x, Math.max(A.y, B.y) + 0.05, A.z, B.x, B.y + 0.05, B.z, D < 4.6 ? 5 : 8, 0.35)) return relax(B, 0.01 * D + (vanish(B.p) ? 0.3 : 0), 0); }
      if (A.kind === 'climb') { if (dy < 3.2 && D < 7 && (dy > -4 ? arc(A, B, 36, g, 0.36) || seg(A.x, Math.max(A.y, B.y), A.z, B.x, B.y, B.z, 5, 0.3) : D < 7 && drop(A, B))) relax(B, 0.1, 0.2); return; }
      if (B.kind === 'climb') { if (dy > 6 || dy < -14) return; }
      if (dy > H - 0.4 || (dy < 0 && B.p === A.p)) return;
      const T = (v + Math.sqrt(v * v - 2 * g * Math.max(dy, -300))) / g;
      const max = SPRINT * T * 0.93, ratio = Math.max(D / (SPRINT * T), dy > 0 ? dy / H * 0.75 : 0);
      if (D > max) return;
      if (D > 9.5 && !pad && blocked(A.x + dx * 0.55, A.y - 0.4, A.z + dz * 0.55, 0)) return; // there is floor in between, so walk closer first
      if (opts.maxSkill && ratio > opts.maxSkill && !pad) return;
      relax(B, 0.02 * D + (dy > 1.6 || D > 6 ? 0.25 + ratio * ratio * 2 : 0.05) + (vanish(B.p) ? 0.4 : 0), ratio, () => arc(A, B, v, g, T) || (dy < -2 && D < SPRINT * Math.sqrt(-2 * dy / g) * 0.9 + 1 && drop(A, B)));
    });
  }
  return { dist, from, skill, done };
}
const reached = (r, s) => { let best = null; near(s.pos[0], s.pos[2], RADIUS, n => { if (r.done[n.i] && Math.hypot(n.x - s.pos[0], n.z - s.pos[2]) <= RADIUS && Math.abs(n.y - s.pos[1]) < 4.5 && (!best || r.dist[n.i] < r.dist[best.i])) best = n; }); return best; };
const spawn = only ? map.zones.find(z => z.id === only.slice(5)).spawn : [0, 4, 24];
const t0 = Date.now();
const open = explore(spawn);
const names = ['', 'Very Easy', 'Easy', 'Medium', 'Tricky', 'Hard', 'Very Hard', 'Extreme', 'Insane', 'Legendary', 'Mythic', 'Godly', 'IMPOSSIBLE'];
const gated = new Set(['haaland', 'cruyff', 'maldini', 'maradona', 'messi']);
let bad = 0; const by = {};
for (const s of map.spots) {
  const n = reached(open, s);
  const path = []; if (n) for (let k = n.i; k >= 0; k = open.from[k]) path.push(nodes[k]);
  const jumps = path.filter((q, i) => i + 1 < path.length && (q.y - path[i + 1].y > 1.7 || Math.hypot(q.x - path[i + 1].x, q.z - path[i + 1].z) > 6) && q.kind !== 'climb' && q.kind !== 'swim').length;
  s.r = { ok: !!n, cost: n ? open.dist[n.i] : NaN, skill: n ? open.skill[n.i] : NaN, jumps, path };
  (by[s.rarity] ||= []).push(s);
  const want = !(shut && gated.has(s.id));
  if (!n && want) { bad++; console.log(`UNREACHABLE  ${s.id} (${names[s.rarity]}, ${s.zone}) at ${s.pos.map(v => v.toFixed(1))}`); }
  if (n && !want) { bad++; console.log(`GATE LEAK  ${s.id} can be reached with the gate shut`); }
}
for (const z of map.stars) { if (!reached(open, z)) { bad++; console.log('GOLDEN BALL UNREACHABLE', z.zone, z.pos.join(',')); } }
if (!shut && !process.argv.includes('--quiet')) for (const r in by) console.log(names[r].padEnd(11), by[r].map(s => `${s.id}:${s.r.jumps}j/${s.r.skill.toFixed(2)}/${s.r.cost.toFixed(0)}`).join('  '));
const fmt = n => `${n.x.toFixed(0)},${n.y.toFixed(1)},${n.z.toFixed(0)}${n.kind ? n.kind[0] : ''}`;
if (process.argv.includes('--stuck')) for (const s of map.spots) if (!s.r.ok) { // closest place the robot got to, and the closest it did not
  let a = null, b = null, da = 1e9, db = 1e9;
  for (const n of nodes) { const d = Math.hypot(n.x - s.pos[0], (n.y - s.pos[1]) * 4, n.z - s.pos[2]); if (open.done[n.i]) { if (d < da) { da = d; a = n; } } }
  for (const n of nodes) if (!open.done[n.i] && n.kind !== 'climb') { const d = Math.hypot(n.x - a.x, (n.y - a.y) * 1.2, n.z - a.z); if (d < db && n.y > a.y - 2) { db = d; b = n; } }
  console.log(`  ${s.id}: got to ${fmt(a)}  next missed ${b ? fmt(b) : '-'}  player at ${s.pos.map(v => v.toFixed(0))}`);
}
for (const q of process.argv.filter(a => a.startsWith('--probe='))) { const [x, y, z, r] = q.slice(8).split(',').map(Number); console.log('probe', q.slice(8), '\n  reached:', nodes.filter(n => open.done[n.i] && Math.hypot(n.x - x, n.y - y, n.z - z) < r).slice(0, 40).map(fmt).join(' '), '\n  missed:', nodes.filter(n => !open.done[n.i] && Math.hypot(n.x - x, n.y - y, n.z - z) < r).slice(0, 40).map(fmt).join(' ')); }
const why = process.argv.find(a => a.startsWith('--path='));
if (why) for (const id of why.slice(7).split(',')) {
  const path = [...map.spots.find(q => q.id === id).r.path].reverse();
  console.log(id + ': ' + path.filter((_, i) => i % Math.ceil(path.length / 45) === 0).map(fmt).join(' > '));
}
console.log(`gates ${shut ? 'shut' : 'open'}: ${nodes.length} places to stand, ${open.done.reduce((a, b) => a + b, 0)} reached, ${((Date.now() - t0) / 1000).toFixed(1)}s, ${bad} problems`);
process.exit(bad ? 1 : 0);
