// Ball flight physics: gravity + air drag + Magnus force.
//
//   a = g  -  kd*|v|*v  +  km*(w x v)
//
// The Magnus term is proportional to spin * speed, so the sideways push
// shrinks more slowly than the speed does. Curvature = km*w/|v|, which means
// the path bends HARDER as the ball slows down -- the "spinning ball spiral"
// (Dupeux, Le Goff, Quere & Clanet, New Journal of Physics, 2010).

export const BALL_R = 0.11;

export function simulate({ p0, v0, spin, kd = 0.013, km = 0.0075, spinDecay = 0.08,
                           dt = 1 / 600, tmax = 4, stopZ = 0 }) {
  let [x, y, z] = p0;
  let [vx, vy, vz] = v0;
  let w = spin; // rad/s about +y (positive = counter-clockwise seen from above = curls LEFT when moving to -z)
  const out = [{ t: 0, p: [x, y, z], v: [vx, vy, vz], w }];
  let t = 0;
  while (t < tmax) {
    const sp = Math.hypot(vx, vy, vz);
    // w x v with w = (0, w, 0):  (w*vz, 0, -w*vx)
    const ax = -kd * sp * vx + km * (w * vz);
    const ay = -9.81 - kd * sp * vy;
    const az = -kd * sp * vz + km * (-w * vx);
    vx += ax * dt; vy += ay * dt; vz += az * dt;
    x += vx * dt; y += vy * dt; z += vz * dt;
    w *= Math.exp(-spinDecay * dt);
    t += dt;
    out.push({ t, p: [x, y, z], v: [vx, vy, vz], w });
    if (z <= stopZ) break;
  }
  return out;
}

// Find the launch direction (for a given speed) that makes the ball cross the
// goal line (z = 0) at (tx, ty).  Newton iteration on two angles.
export function aimShot({ p0, speed, spin, kd, km, target }) {
  const [tx, ty] = target;
  const dx0 = tx - p0[0], dz0 = 0 - p0[2];
  let yaw = Math.atan2(dx0, -dz0);   // 0 = straight down -z, + = toward +x
  let pitch = 0.15;
  const vel = (yw, pt) => [speed * Math.cos(pt) * Math.sin(yw), speed * Math.sin(pt), -speed * Math.cos(pt) * Math.cos(yw)];
  const endAt = (yw, pt) => {
    const s = simulate({ p0, v0: vel(yw, pt), spin, kd, km });
    const a = s[s.length - 2], b = s[s.length - 1];
    const f = (0 - a.p[2]) / (b.p[2] - a.p[2]);
    return [a.p[0] + (b.p[0] - a.p[0]) * f, a.p[1] + (b.p[1] - a.p[1]) * f];
  };
  for (let i = 0; i < 60; i++) {
    const e = endAt(yaw, pitch);
    const rx = e[0] - tx, ry = e[1] - ty;
    if (Math.abs(rx) < 1e-4 && Math.abs(ry) < 1e-4) break;
    const h = 1e-4;
    const ey = endAt(yaw + h, pitch), ep = endAt(yaw, pitch + h);
    const J = [[(ey[0] - e[0]) / h, (ep[0] - e[0]) / h], [(ey[1] - e[1]) / h, (ep[1] - e[1]) / h]];
    const det = J[0][0] * J[1][1] - J[0][1] * J[1][0];
    const clamp = (d) => Math.max(-0.08, Math.min(0.08, d)); // damped Newton step
    yaw -= clamp((J[1][1] * rx - J[0][1] * ry) / det);
    pitch -= clamp((-J[1][0] * rx + J[0][0] * ry) / det);
  }
  const v0 = vel(yaw, pitch);
  return { v0, samples: simulate({ p0, v0, spin, kd, km }) };
}

// Linear interpolation into a sample list by time.
export function sampleAt(samples, t) {
  if (t <= 0) return samples[0];
  const last = samples[samples.length - 1];
  if (t >= last.t) return last;
  const dt = samples[1].t - samples[0].t;
  const i = Math.min(samples.length - 2, Math.floor(t / dt));
  const a = samples[i], b = samples[i + 1];
  const f = (t - a.t) / (b.t - a.t);
  const L = (u, v) => [u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f, u[2] + (v[2] - u[2]) * f];
  return { t, p: L(a.p, b.p), v: L(a.v, b.v), w: a.w + (b.w - a.w) * f };
}

// First time the ball reaches a given z (interpolated).
export function timeAtZ(samples, z) {
  for (let i = 1; i < samples.length; i++) {
    if (samples[i].p[2] <= z) {
      const a = samples[i - 1], b = samples[i];
      return a.t + (b.t - a.t) * (z - a.p[2]) / (b.p[2] - a.p[2]);
    }
  }
  return samples[samples.length - 1].t;
}

// The three kicks used in the video.
export const SHOTS = {
  // Modern free kick around the wall (hook + "looks wide" shots)
  A: { p0: [2.0, BALL_R, 22], speed: 29, spin: 63, kd: 0.016, km: 0.01362, target: [2.85, 1.9] },
  // Top-down "spiral" diagram: stronger drag so the slowdown is obvious
  B: { p0: [-2.5, BALL_R, 31], speed: 31, spin: 70, kd: 0.024, km: 0.0105, target: [2.4, 1.6] },
  // 1997: ~35 m out, huge bend, ball boy standing wide of the goal ducks
  C: { p0: [2.0, BALL_R, 35], speed: 36, spin: 70, kd: 0.014, km: 0.012886, target: [3.25, 1.3] },
};
