// debug: a sheet of faces, two columns by three rows per page
const FC = [
  [mori, {}, 0.1], [mori, { smile: 0.9, brow: -0.4, wide: -0.1 }, -0.3], [mori, { smile: 0.95, brow: 0.8, wide: 0.15 }, 0], [mori, { blink: 1, smile: 0.35, brow: 0.5 }, 0], [mori, { sad: 1, smile: -0.7, brow: 0.8, eyeY: 0.3 }, 0.2], [mori, { open: 0.9, smile: 1, brow: 0.7 }, 0.3],
  [mate, { smile: 0.5 }, 0.3], [keeper, { pucker: 0.9, smile: 0.2, brow: 0.6 }, 0.3], [keeper, { smile: -0.3, wide: 0.6, open: 0.8, brow: 1, sad: 0.7, eyeY: -0.35 }, 0], [bolt, { smile: 1 }, 0.1], [bolt, { smile: 1, open: 0.35, brow: 0.4 }, 0.3], [bolt, {}, -0.4],
  [ref, { pucker: 0.7, brow: 0.1 }, 0.1], [ref, { open: 0.9, brow: 1, wide: 0.55, smile: -0.1, sad: 0.3 }, 0], [mori, { open: 0.9, blink: 1, brow: 0.8, smile: 0.1 }, 0.1], [city[0], { open: 0.8, smile: 1, brow: 0.6 }, 0.3], [city[1], { open: 0.8, smile: 1, brow: 0.6 }, -0.3], [city[2], { open: 0.8, smile: 1, brow: 0.6 }, 0.2],
];
const fcam = new THREE.PerspectiveCamera(17, 540 / 640, 0.05, 900);
window.renderFrame = (t) => { renderer.setScissorTest(true); reset(); N.focus(0, 62, 3); N.sky.position.set(0, 0, 60); fx.clearRect(0, 0, W, H);
  FC.slice(t * 6, t * 6 + 6).forEach(([h, e, a], i) => { for (const o of PEOPLE) o.holder.visible = o === h; whistle.visible = i < 1; whistle.position.set(0, 0.062, -0.121); standAt(h, 0, 62, 0); setFace(h, e); const c = i % 2, r = Math.floor(i / 2); renderer.setViewport(c * 540, (2 - r) * 640, 540, 640); renderer.setScissor(c * 540, (2 - r) * 640, 540, 640); const sc = h.scale; fcam.position.set(Math.sin(a) * 1.5, 1.72 * sc, 62 - Math.cos(a) * 1.5); fcam.lookAt(0, 1.69 * sc, 62); renderer.render(S, fcam); }); return 'face'; };
