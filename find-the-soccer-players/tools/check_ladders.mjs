// Ladder tester: can a real player climb every ladder straight up and get off at the top, without bumping their head?
//   node tools/check_ladders.mjs [zone=city]        (run map/build.luau first)
// The robot in check_map.mjs may hop off a ladder and around a ledge. Real players can't do that, so this test is stricter:
// at least one side of the ladder must be free all the way up, wide enough for a whole body.
import fs from 'fs';
const map = JSON.parse(fs.readFileSync(new URL('../build/map.json', import.meta.url)));
const only = process.argv.find(a => a.startsWith('zone='))?.slice(5);
const parts = map.parts.map((p, i) => {
  const [x, y, z, ...R] = p.cf, s = p.s, ex = [0, 1, 2].map(r => (Math.abs(R[r * 3]) * s[0] + Math.abs(R[r * 3 + 1]) * s[1] + Math.abs(R[r * 3 + 2]) * s[2]) / 2);
  return { ...p, i, x, y, z, R, h: s.map(v => v / 2), ex, top: y + ex[1], bot: y - ex[1] };
});
const gate = p => Array.isArray(p.tags) && p.tags.includes('Gate');
const solids = parts.filter(p => p.k && !gate(p));
const inside = (p, x, y, z) => {
  const dx = x - p.x, dy = y - p.y, dz = z - p.z, R = p.R, lx = R[0] * dx + R[3] * dy + R[6] * dz, ly = R[1] * dx + R[4] * dy + R[7] * dz, lz = R[2] * dx + R[5] * dy + R[8] * dz;
  if (p.sh === 'Ball') return dx * dx + dy * dy + dz * dz < p.h[0] ** 2;
  if (p.sh === 'Cylinder') return Math.abs(lx) < p.h[0] && ly * ly + lz * lz < p.h[1] ** 2;
  if (p.sh === 'WedgePart') return Math.abs(lx) < p.h[0] && Math.abs(lz) < p.h[2] && ly > -p.h[1] && ly < -p.h[1] + (lz + p.h[2]) / p.s[2] * p.s[1];
  return Math.abs(lx) < p.h[0] && Math.abs(ly) < p.h[1] && Math.abs(lz) < p.h[2];
};
const FACES = [['+x', 1, 0], ['-x', -1, 0], ['+z', 0, 1], ['-z', 0, -1]];
let bad = 0, n = 0;
for (const L of parts.filter(p => p.c === 'TrussPart' && (!only || map.parts[p.i].z === only))) {
  n++;
  const close = solids.filter(p => p !== L && Math.abs(p.x - L.x) < p.ex[0] + 6 && Math.abs(p.z - L.z) < p.ex[2] + 6 && p.top > L.bot - 1 && p.bot < L.top + 7);
  const hit = (x, y, z) => close.find(p => inside(p, x, y, z));
  // the first thing a body touches when its feet are at height y: 2 wide, 1 deep, 5 tall
  const touch = (fx, fz, y, lo = 0.6, hi = 5) => { for (let h = lo; h <= hi; h += 0.4) for (const w of [-0.95, 0, 0.95]) for (const d of [1.15, 1.6, 2.05]) { const p = hit(L.x + fx * d + fz * w, y + h, L.z + fz * d + fx * w); if (p) return p; } return null; };
  const res = FACES.map(([name, fx, fz]) => {
    let y = L.top, first = null; // from the top down: how far does the free stretch reach?
    for (; y >= L.bot - 0.01; y -= 0.5) { first = touch(fx, fz, y); if (first) break; }
    return { name, freeFrom: first ? y + 0.5 : L.bot, by: first };
  });
  // at the top: a floor right next to the ladder, with room for a body between the ladder and the floor
  const free = (x, y, z) => ![0.7, 2.6, 4.8].some(h => solids.some(p => p !== L && inside(p, x, y + h, z)));
  const exits = [];
  for (let a = 0; a < 16; a++) for (const d of [2, 2.6, 3.2]) {
    const x = L.x + Math.cos(a / 8 * Math.PI) * d, z = L.z + Math.sin(a / 8 * Math.PI) * d;
    for (let y = L.top + 2; y > L.top - 5; y -= 0.25) if (hit(x, y, z)) { if (free(x, y + 0.3, z) && free((x + L.x) / 2, Math.max(L.top, y + 0.3), (z + L.z) / 2)) exits.push(y); break; }
  }
  const best = res.reduce((a, b) => (b.freeFrom < a.freeFrom ? b : a));
  const blocked = best.freeFrom > L.bot + 4.5, noExit = !exits.length;
  if (blocked || noExit) bad++;
  if (blocked || noExit || process.argv.includes('--all')) {
    console.log(`${map.parts[L.i].z.padEnd(8)} ${blocked ? 'BLOCKED' : noExit ? 'NO EXIT' : 'ok     '} ${p_(L)} height ${L.bot.toFixed(1)}..${L.top.toFixed(1)}  best side ${best.name}: free from ${best.freeFrom.toFixed(1)} up${best.by ? `, bumps into ${best.by.n}/${best.by.c} at y ${best.by.bot.toFixed(1)}..${best.by.top.toFixed(1)}` : ''}  | ${res.map(r => r.name + ':' + r.freeFrom.toFixed(0)).join(' ')} | floor at the top: ${exits.length ? Math.max(...exits).toFixed(1) : 'none'}`);
  }
}
function p_(L) { return `(${[L.x, L.y, L.z].map(v => (+v).toFixed(0))})`; }
console.log(`${n} ladders, ${bad} with a problem`);
process.exit(bad ? 1 : 0);
