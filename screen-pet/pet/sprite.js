// Draws the robot, one chunky pixel at a time.
const SPRITE = { width: 22, height: 27 };
const COLORS = { line: '#1d1b3a', shell: '#fdfcff', shade: '#d9d4f2', visor: '#2a2758', glow: '#7ff5e6', pink: '#ff7ab6', body: '#6a5cff', bodyDark: '#4b3fd1', foot: '#19c3b2', bulb: '#ffd54a' };

const HATS = {
  none: null,
  party: (px) => { px(10, 0, 2, 1, '#ffd54a'); px(10, 1, 2, 2, '#ff5d73'); px(9, 3, 4, 2, '#4aa8ff'); px(8, 5, 6, 2, '#ff5d73'); },
  crown: (px) => { for (const x of [6, 10, 14]) px(x, 3, 2, 2, '#ffc93c'); px(6, 5, 10, 2, '#ffc93c'); px(8, 5, 1, 1, '#ff5d73'); px(13, 5, 1, 1, '#4aa8ff'); },
  headband: (px) => { px(4, 8, 14, 2, '#ff5d73'); px(10, 8, 2, 2, '#ffffff'); },
  cap: (px) => { px(6, 4, 10, 1, '#2ecc71'); px(5, 5, 12, 2, '#2ecc71'); px(15, 6, 6, 1, '#1b9e55'); },
};

// pose: { eyes, look (-1 to 1), step (0 to 1, or null when standing), bob, arms, hat, lit }
function drawPet(canvas, scale, pose) {
  const width = SPRITE.width * scale;
  const height = SPRITE.height * scale;
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  const c = COLORS;
  const bob = pose.bob ? 1 : 0;
  const draw = (lift) => (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x * scale, (y + lift) * scale, w * scale, h * scale); };
  const low = draw(0);
  const px = draw(bob);

  // Feet take turns lifting up.
  const left = pose.step !== null && pose.step < 0.5 ? 1 : 0;
  const right = pose.step !== null && pose.step >= 0.5 ? 1 : 0;
  for (const [x, up] of [[6, left], [12, right]]) {
    low(x, 24 - up, 4, 3, c.line);
    low(x + 1, 24 - up, 2, 2, c.foot);
  }

  // Body and arms.
  px(6, 17, 10, 7, c.line);
  px(7, 18, 8, 5, c.body);
  px(7, 22, 8, 1, c.bodyDark);
  px(9, 19, 4, 2, c.glow);
  // Each arm is [how far out, how far down]. Raised arms stick out below the ears.
  const [down, front, up] = [[0, 18], [-1, 19], [2, 15]];
  const waving = pose.lit ? up : [1, 16];
  const [leftArm, rightArm] = { down: [down, down], front: [front, front], up: [up, up], wave: [down, waving] }[pose.arms ?? 'down'];
  px(3 - leftArm[0], leftArm[1], 4, 4, c.line); px(4 - leftArm[0], leftArm[1] + 1, 2, 2, c.shell);
  px(15 + rightArm[0], rightArm[1], 4, 4, c.line); px(16 + rightArm[0], rightArm[1] + 1, 2, 2, c.shell);

  // Antenna, unless a hat is sitting there.
  if (!pose.hat || pose.hat === 'none' || pose.hat === 'headband') {
    px(10, 4, 2, 3, c.line);
    px(9, 1, 4, 4, c.line);
    px(10, 2, 2, 2, pose.lit ? '#fff3c0' : c.bulb);
  }

  // Head, ears and screen.
  px(1, 10, 3, 5, c.line); px(2, 11, 2, 3, c.pink);
  px(18, 10, 3, 5, c.line); px(18, 11, 2, 3, c.pink);
  px(4, 7, 14, 11, c.line); px(3, 8, 16, 9, c.line);
  px(4, 8, 14, 9, c.shell); px(4, 16, 14, 1, c.shade);
  px(6, 9, 10, 6, c.visor); px(5, 10, 12, 4, c.visor);

  const look = Math.round(pose.look ?? 0);
  const eyes = pose.eyes ?? 'open';
  for (const x of [7 + look, 13 + look]) {
    if (eyes === 'open') px(x, 10, 2, 3, c.glow);
    if (eyes === 'closed') px(x, 12, 2, 1, c.glow);
    if (eyes === 'happy') { px(x - 0.5, 11, 1, 1, c.glow); px(x + 0.5, 10, 1, 1, c.glow); px(x + 1.5, 11, 1, 1, c.glow); }
    if (eyes === 'dizzy') { px(x - 0.5, 10, 1, 1, c.glow); px(x + 1.5, 10, 1, 1, c.glow); px(x + 0.5, 11, 1, 1, c.glow); px(x - 0.5, 12, 1, 1, c.glow); px(x + 1.5, 12, 1, 1, c.glow); }
    if (eyes === 'wide') { px(x - 0.5, 9, 3, 4, c.glow); px(x + 0.5, 10, 1, 2, c.visor); }
  }
  if (eyes === 'happy' || eyes === 'open') px(10 + look, 13, 2, 1, c.glow);
  if (eyes === 'wide') px(10 + look, 13, 2, 2, c.glow);
  if (eyes === 'happy') { px(6, 13, 1, 1, c.pink); px(15, 13, 1, 1, c.pink); }

  HATS[pose.hat]?.(px);
}
