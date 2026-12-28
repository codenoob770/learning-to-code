// Lots of players at once: real players frozen in a few poses, drawn many times. Every copy gets its own shirt, skin and hair colours.
import * as THREE from 'three';
import { applyPose, runPose, POSES, rng } from '/soccer-short/scene/world.js';
import { makeAthlete, setFace } from '/soccer-short/scene/athlete.js';

const { PI, floor } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), RUNS = 10;
const YELL = { open: 1, smile: 0.2, brow: -1, wide: 0.4 }, SAD = { open: 0.1, smile: -1, sad: 1, brow: 0.4 }, SHOCK = { open: 1, smile: -0.2, brow: 1, wide: 1 };
const fist = (p) => ({ ...p, shX: [p.shX[0], 2.75 + 0.25 * Math.sin(p.shX[0] * 4)], shZ: [-0.12, 0.25], elX: [1.3, 0.75] });
const ST = POSES.stand;
export const POSE = { run: (p) => ((floor(p / (2 * PI) * RUNS) % RUNS) + RUNS) % RUNS, slump: RUNS, hands: RUNS + 1, shrug: RUNS + 2, fly1: RUNS + 3, fly2: RUNS + 4, shock: RUNS + 5, point: RUNS + 6 };
export const TEAM = [{ shirt: 0x1f6fe8, shorts: 0xf4f4f0 }, { shirt: 0xffc414, shorts: 0x1a1c24 }];
const SKINS = [0xf2b48c, 0xd99a6c, 0xb87a50, 0x8a5a38, 0xc98a5e, 0x6e4529, 0xeaa67c], HAIRS = [0x17100c, 0x2a1a10, 0x4a2a16, 0x17100c, 0x6b3f1e, 0xd9a83c, 0x120d0a];

function bake(h, name) { // the posed player -> one plain geometry. aPart: 0 as painted, 1 shirt, 2 shorts, 3 skin, 4 hair
  const P = [], N = [], C = [], K = [], I = [], v = V(), PART = { shirt: 1, socks: 1, shorts: 2, legs: 3, arms: 3, hair: 4, boots: 0, trim: 0 };
  const add = (g, mat, part, col) => {
    const o = P.length / 3, pos = g.attributes.position, c = g.attributes.color; let q = g; if (mat) { q = g.clone(); q.applyMatrix4(mat); }
    const p2 = q.attributes.position, n2 = q.attributes.normal; for (let i = 0; i < pos.count; i++) { P.push(p2.getX(i), p2.getY(i), p2.getZ(i)); N.push(n2.getX(i), n2.getY(i), n2.getZ(i)); K.push(part); const a = c ? [c.getX(i), c.getY(i), c.getZ(i)] : [1, 1, 1]; C.push(a[0] * col[0], a[1] * col[1], a[2] * col[2]); }
    if (g.index) for (const i of g.index.array) I.push(i + o); else for (let i = 0; i < pos.count; i++) I.push(i + o);
  };
  h.holder.updateMatrixWorld(true);
  for (const [k, m] of Object.entries(h.mesh)) {
    if (!m.isSkinnedMesh) { add(m.geometry, m.matrixWorld, PART[k] ?? 0, [1, 1, 1]); continue; }
    m.skeleton.update(); const g = m.geometry, pos = g.attributes.position, out = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); m.applyBoneTransform(i, v); v.applyMatrix4(m.matrixWorld); out.set([v.x, v.y, v.z], i * 3); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(out, 3)); q.setIndex(g.index); if (g.attributes.color) q.setAttribute('color', g.attributes.color); q.computeVertexNormals(); add(q, null, PART[k] ?? 0, k === 'trim' ? [0.95, 0.95, 0.95] : [1, 1, 1]);
  }
  const s = new THREE.Color(h.look.skin); add(h.face.geometry, h.face.matrixWorld, 3, [1 / s.r, 1 / s.g, 1 / s.b]);
  const ball = new THREE.SphereGeometry(1, 12, 10); for (const e of h.eyes) for (const [r, d, c] of [[0.0335, 0, 0xf4f0ea], [0.0215, 0.0142, 0x5b3a1c], [0.0125, 0.0235, 0x0b0908]]) { const k = new THREE.Color(c); add(ball, e.matrixWorld.clone().multiply(new THREE.Matrix4().compose(V(0, 0, -d), new THREE.Quaternion(), V(r, r, r))), 0, [k.r, k.g, k.b]); }
  const g = new THREE.BufferGeometry(); for (const [n, a, z] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['aPart', K, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, z)); g.setIndex(I); g.name = name; return g;
}
export function makeMob(renderer, cap = 90) {
  const runs = (f) => Array.from({ length: RUNS }, (_, i) => { const p = { ...runPose((i + 0.5) / RUNS * 2 * PI), torsoX: -0.2, headX: 0.16 }; return [f ? fist(p) : p, YELL]; });
  const rest = [
    [{ ...ST, torsoX: -0.1, headX: -0.2, shX: [0.1, 0.1] }, SAD],
    [{ ...ST, headX: 0.02, shX: [1.95, 1.95], shZ: [-0.52, 0.52], elX: [2.1, 2.1] }, SAD],
    [{ ...ST, headX: 0.05, shX: [0.3, 0.3], shZ: [-0.55, 0.55], elX: [1.45, 1.45] }, SAD],
    [{ ...ST, ground: false, hipX: [1.1, -0.5], knee: [-0.9, -1.2], shX: [2.7, 1.2], shZ: [-0.7, 0.9], elX: [0.4, 0.7], headX: 0.3 }, SHOCK],
    [{ ...ST, ground: false, hipX: [0.2, 1.4], hipZ: [-0.5, 0.4], knee: [-0.3, -0.5], shX: [1.5, 2.8], shZ: [-0.9, 0.5], elX: [0.2, 0.5], headX: 0.2 }, YELL],
    [{ ...ST, headX: 0.05, torsoX: 0.06, shX: [1.95, 1.95], shZ: [-0.55, 0.55], elX: [2.1, 2.1] }, SHOCK],
    [{ ...ST, headX: 0.02, torsoX: -0.06, shX: [0.2, 1.5], shZ: [-0.2, 0.05], elX: [0.5, 0.12] }, YELL],
  ];
  const G = new THREE.Group(), sets = [], mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, vertexColors: true });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; attribute vec3 iShirt, iShorts, iSkin, iHair; varying vec3 vT;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vT = aPart < 0.5 ? vec3(1.0) : aPart < 1.5 ? iShirt : aPart < 2.5 ? iShorts : aPart < 3.5 ? iSkin : iHair;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vT;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vT;');
  };
  ['short', 'curly'].forEach((hairStyle, vi) => {
    const h = makeAthlete(renderer, { quality: 2.6, faceQ: 1.7, teeth: true, kit: { base: '#ffffff', trim: '#ffffff' }, shorts: 0xffffff, socks: 0xffffff, boots: vi ? 0xf4f4f4 : 0xff5a2a, skin: 0xd99a6c, hair: 0x2a1a10, hairStyle });
    [...runs(vi), ...rest].forEach(([p, f], i) => {
      h.holder.position.set(0, 0, 0); h.root.rotation.set(0, 0, 0); setFace(h, f); applyPose(h, p); if (p.ground === false) h.root.position.y = -0.95; else h.root.position.y = 0;
      const g = bake(h, `${hairStyle}${i}`); for (const n of ['iShirt', 'iShorts', 'iSkin', 'iHair']) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3));
      const im = new THREE.InstancedMesh(g, mat, cap); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.count = 0; G.add(im); sets.push(im);
    });
  });
  const NP = RUNS + rest.length, M = new THREE.Matrix4(), q0 = new THREE.Quaternion(), up = V(0, 1, 0), c = new THREE.Color(), LOOK = (() => { const r = rng(44); return Array.from({ length: 200 }, () => [floor(r() * SKINS.length), floor(r() * HAIRS.length), r() < 0.35 ? 1 : 0]); })();
  // list of { id, x, y, z, yaw or q, pose, team or shirt/shorts, skin, hair, s, red }: id picks the person (skin and hair stay the same in every shot)
  const set = (list) => {
    for (const m of sets) m.count = 0;
    for (const a of list) {
      const L = LOOK[(a.id ?? 0) % 200], m = sets[(a.v ?? L[2]) * NP + a.pose], n = m.count; if (n >= cap) continue; const q = a.q ?? q0.setFromAxisAngle(up, a.yaw ?? 0), s = a.s ?? 1; M.compose(V(a.x, a.y ?? 0, a.z), q, V(s, s, s)); m.setMatrixAt(n, M);
      const T = TEAM[a.team ?? 0], put = (k, hex, red = 0) => { c.set(hex); if (red) { c.r = c.r + (0.85 - c.r) * red; c.g *= 1 - 0.55 * red; c.b *= 1 - 0.6 * red; } m.geometry.attributes[k].setXYZ(n, c.r, c.g, c.b); };
      put('iShirt', a.shirt ?? T.shirt); put('iShorts', a.shorts ?? T.shorts); put('iSkin', a.skin ?? SKINS[L[0]], a.red ?? 0); put('iHair', a.hair ?? HAIRS[L[1]]); m.count++;
    }
    for (const m of sets) { m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = true; for (const k of ['iShirt', 'iShorts', 'iSkin', 'iHair']) m.geometry.attributes[k].needsUpdate = true; } }
  };
  return { group: G, set };
}
