// Small pieces of maths with no drawing in them, so they are easy to test.
(function (root) {
  const clamp = (value, low, high) => Math.min(Math.max(value, low), Math.max(low, high));

  // Moves something one step toward a point. Returns true when it gets there.
  function stepToward(thing, x, y, distance) {
    const dx = x - thing.x;
    const dy = y - thing.y;
    const left = Math.hypot(dx, dy);
    if (left <= distance) {
      thing.x = x;
      thing.y = y;
      return true;
    }
    thing.x += (dx / left) * distance;
    thing.y += (dy / left) * distance;
    return false;
  }

  // Slides something, slows it down, and bounces it off the walls. Returns its speed.
  function slide(thing, seconds, walls, friction) {
    thing.x += thing.vx * seconds;
    thing.y += thing.vy * seconds;
    if (thing.x < walls.left || thing.x > walls.right) thing.vx *= -0.7;
    if (thing.y < walls.top || thing.y > walls.bottom) thing.vy *= -0.7;
    thing.x = clamp(thing.x, walls.left, walls.right);
    thing.y = clamp(thing.y, walls.top, walls.bottom);
    const keep = Math.exp(-friction * seconds);
    thing.vx *= keep;
    thing.vy *= keep;
    return Math.hypot(thing.vx, thing.vy);
  }

  // Picks a key at random. Bigger numbers get picked more often, and 0 never does.
  function pickWeighted(weights, random = Math.random) {
    const entries = Object.entries(weights).filter(([, weight]) => weight > 0);
    let roll = random() * entries.reduce((sum, [, weight]) => sum + weight, 0);
    for (const [key, weight] of entries) {
      roll -= weight;
      if (roll < 0) return key;
    }
    return entries.at(-1)[0];
  }

  // How fast something was being dragged when you let go.
  function throwSpeed(samples, now, max = 1800) {
    const recent = samples.filter((s) => now - s.time < 100);
    if (recent.length < 2) return { vx: 0, vy: 0 };
    const first = recent[0];
    const last = recent.at(-1);
    const seconds = Math.max((last.time - first.time) / 1000, 0.01);
    const vx = (last.x - first.x) / seconds;
    const vy = (last.y - first.y) / seconds;
    const scale = Math.min(1, max / (Math.hypot(vx, vy) || 1));
    return { vx: vx * scale, vy: vy * scale };
  }

  const logic = { clamp, stepToward, slide, pickWeighted, throwSpeed };
  if (typeof module !== 'undefined') module.exports = logic; else root.logic = logic;
}(this));
