/* =============================================================
   scene.js: Chip City, the 3D scene that tests the GPU
   -------------------------------------------------------------
   1. The shader that draws Chip City
   2. The shaders for the math test and the triangle test
   3. Starting up the GPU
   4. The three GPU tests
   5. Drawing Chip City on the little monitor

   A "shader" is a tiny program that runs on the GPU. The GPU runs
   it for every pixel, thousands at the same time. Shaders are
   written in a language called GLSL, which looks a bit like C.
   ============================================================= */


/* 1. CHIP CITY --------------------------------------------------
   There are no 3D models here at all! For every pixel we shoot an
   imaginary ray out of the camera and work out what it hits:
   a chip, a capacitor, a light or the circuit board. That's called
   ray tracing.

   uLevel is the quality setting:
     0 Low     just the ray
     1 Medium  + shadows
     2 High    + reflections
     3 Max     + soft corner shading, and 2 rays for every pixel   */

const FULL_SCREEN_SHADER = `#version 300 es
void main() {
  // One giant triangle that covers the whole screen
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const CITY_SHADER = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 uOrigin;   // which part of the picture we're drawing
uniform vec2 uSize;     // the size of the whole picture
uniform float uTime;
uniform int uLevel;
out vec4 outColor;

const vec3 SUN = vec3(0.55, 0.62, -0.56);
const float ROOF = 1.25;           // nothing in the city is taller than this

float random(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}

struct Hit { float t; vec3 normal; int kind; vec2 cell; };
// kinds: 0 sky, 1 circuit board, 2 chip, 3 capacitor, 4 heatsink, 5 light

// What is standing on this square of the board?
int kindOf(float r) {
  if (r < 0.36) return 1;
  if (r < 0.68) return 2;
  if (r < 0.82) return 3;
  if (r < 0.92) return 4;
  return 5;
}

vec3 sizeOf(int kind, float r2) {
  if (kind == 2) return vec3(0.40, 0.10 + 0.16 * r2, 0.40);
  if (kind == 3) return vec3(0.27, 0.45 + 0.70 * r2, 0.27);
  if (kind == 4) return vec3(0.38, 0.40 + 0.50 * r2, 0.38);
  return vec3(0.10, 0.12, 0.10);
}

// Does the ray hit a box? (size.y is the box's full height)
float hitBox(vec3 ro, vec3 inv, vec3 size, out vec3 normal) {
  vec3 center = vec3(0.0, size.y * 0.5, 0.0);
  vec3 halfSize = vec3(size.x, size.y * 0.5, size.z);
  vec3 a = (center - ro) * inv;
  vec3 b = abs(inv) * halfSize;
  vec3 near = a - b, far = a + b;
  float tn = max(max(near.x, near.y), near.z);
  float tf = min(min(far.x, far.y), far.z);
  if (tn > tf || tn < 0.0) return -1.0;
  normal = -sign(inv) * step(near.yzx, near.xyz) * step(near.zxy, near.xyz);
  return tn;
}

// Does the ray hit a round can? (capacitors)
float hitCan(vec3 ro, vec3 rd, vec3 size, out vec3 normal) {
  float a = dot(rd.xz, rd.xz), b = dot(ro.xz, rd.xz), c = dot(ro.xz, ro.xz) - size.x * size.x;
  float d = b * b - a * c;
  if (d < 0.0) return -1.0;
  float t = (-b - sqrt(d)) / a;
  float y = ro.y + rd.y * t;
  if (t > 0.0 && y > 0.0 && y < size.y) { normal = vec3((ro.xz + rd.xz * t) / size.x, 0.0).xzy; return t; }
  t = (size.y - ro.y) / rd.y;
  vec2 top = ro.xz + rd.xz * t;
  if (t > 0.0 && dot(top, top) < size.x * size.x && rd.y < 0.0) { normal = vec3(0.0, 1.0, 0.0); return t; }
  return -1.0;
}

// Walk the ray across the board one square at a time until it hits something
Hit trace(vec3 ro, vec3 rd, int steps) {
  Hit hit;
  hit.t = 1e5; hit.kind = 0; hit.normal = vec3(0.0, 1.0, 0.0); hit.cell = vec2(0.0);

  // Start at roof height, so we don't waste steps in empty air
  float start = 0.0;
  if (ro.y > ROOF) {
    if (rd.y >= 0.0) return hit;
    start = (ROOF - ro.y) / rd.y;
  }
  float floorT = rd.y < 0.0 ? -ro.y / rd.y : 1e5;
  vec3 inv = 1.0 / (rd + vec3(equal(rd, vec3(0.0))) * 1e-5);
  vec2 from = ro.xz + rd.xz * start;
  vec2 cell = floor(from);
  vec2 dir = sign(inv.xz);
  vec2 stepT = abs(inv.xz);
  vec2 nextT = start + (dir * (cell - from) + dir * 0.5 + 0.5) * stepT;

  for (int i = 0; i < 96; i++) {
    if (i >= steps) break;
    float r = random(cell);
    int kind = kindOf(r);
    if (kind > 1) {
      vec3 local = ro - vec3(cell.x + 0.5, 0.0, cell.y + 0.5);
      vec3 size = sizeOf(kind, random(cell + 7.7));
      vec3 normal = vec3(0.0);
      float t = kind == 3 ? hitCan(local, rd, size, normal) : hitBox(local, inv, size, normal);
      if (t > 0.0) { hit.t = t; hit.normal = normal; hit.kind = kind; hit.cell = cell; return hit; }
    }
    float leave = min(nextT.x, nextT.y);
    if (leave > floorT) { hit.t = floorT; hit.kind = 1; hit.cell = cell; return hit; }
    if (rd.y > 0.0 && ro.y + rd.y * leave > ROOF) return hit;
    vec2 side = step(nextT.xy, nextT.yx);
    nextT += side * stepT;
    cell += side * dir;
  }
  return hit;
}

vec3 sky(vec3 rd) {
  float up = clamp(rd.y * 2.2 + 0.12, 0.0, 1.0);
  vec3 low = vec3(0.62, 0.34, 0.10), high = vec3(0.01, 0.07, 0.08);
  return mix(low, high, pow(up, 0.45)) + vec3(1.0, 0.65, 0.3) * pow(max(dot(rd, SUN), 0.0), 40.0);
}

vec3 lightColor(vec2 cell) {
  float r = random(cell + 3.3);
  if (r < 0.34) return vec3(1.0, 0.22, 0.12);
  if (r < 0.67) return vec3(0.25, 0.65, 1.0);
  return vec3(1.0, 0.85, 0.35);
}

// The color of whatever the ray hit. "shine" is how mirror-like it is.
vec3 paint(Hit hit, vec3 p, out float shine, out vec3 glow) {
  vec2 inCell = fract(p.xz) - 0.5;
  shine = 0.04; glow = vec3(0.0);
  if (hit.kind == 1) {
    vec3 board = vec3(0.015, 0.20, 0.14);
    // Copper lines running across the board, with pulses of data on them
    float r = random(hit.cell + 1.1);
    vec2 line = r < 0.5 ? inCell : inCell.yx;
    float along = r < 0.5 ? p.z : p.x;
    float wire = 0.0;
    for (int i = -1; i <= 1; i++) {
      wire = max(wire, 1.0 - smoothstep(0.022, 0.034, abs(line.x - float(i) * 0.16)));
    }
    float pulse = smoothstep(0.93, 1.0, fract(along * 0.11 - uTime * 0.35 + r * 5.0));
    glow = vec3(0.35, 1.0, 0.65) * wire * pulse * 1.4;
    float hole = length(abs(inCell) - 0.33);
    vec3 color = mix(board, vec3(0.05, 0.42, 0.28), wire);
    color = mix(color, vec3(0.95, 0.68, 0.22), 1.0 - smoothstep(0.045, 0.055, hole));
    color = mix(color, vec3(0.01), 1.0 - smoothstep(0.018, 0.026, hole));
    shine = 0.16;
    return color;
  }
  float r = random(hit.cell);
  if (hit.kind == 2) {
    // A black chip: gold legs around the bottom, a label on top
    shine = 0.10;
    float side = abs(hit.normal.x) > 0.5 ? inCell.y : inCell.x;
    if (hit.normal.y < 0.5) {
      return p.y < 0.07 && fract(side * 14.0) > 0.45 ? vec3(0.95, 0.70, 0.25) : vec3(0.03, 0.032, 0.036);
    }
    float label = step(abs(inCell.x), 0.24) * step(fract(inCell.y * 9.0), 0.42) * step(abs(inCell.y), 0.17);
    label *= step(0.35, random(floor(inCell * vec2(28.0, 9.0)) + hit.cell));
    float dot1 = 1.0 - smoothstep(0.03, 0.04, length(inCell - vec2(-0.31, 0.31)));
    return mix(vec3(0.035, 0.037, 0.042), vec3(0.62), max(label * 0.75, dot1 * 0.5));
  }
  if (hit.kind == 3) {
    shine = 0.18;
    vec3 can = r < 0.75 ? vec3(0.10, 0.12, 0.35) : vec3(0.42, 0.10, 0.07);
    if (hit.normal.y > 0.5) {
      float cross1 = min(abs(inCell.x), abs(inCell.y));
      return mix(vec3(0.25), vec3(0.75, 0.77, 0.80), smoothstep(0.01, 0.02, cross1));
    }
    return atan(inCell.y, inCell.x) > 2.2 ? vec3(0.75) : can;
  }
  if (hit.kind == 4) {
    shine = 0.30;
    return vec3(0.55, 0.57, 0.60) * (fract(inCell.x * 11.0) > 0.42 ? 1.0 : 0.22);
  }
  glow = lightColor(hit.cell) * 1.6;
  return vec3(0.0);
}

// Colored light spilling onto things near a little light
vec3 spill(vec3 p) {
  vec3 total = vec3(0.0);
  vec2 cell = floor(p.xz);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec2 c = cell + vec2(x, y);
    if (kindOf(random(c)) != 5) continue;
    float d = length(p - vec3(c.x + 0.5, 0.15, c.y + 0.5));
    total += lightColor(c) * max(0.0, 1.0 - d / 1.4) * 0.35 / (0.15 + d * d);
  }
  return total;
}

vec3 shade(Hit hit, vec3 ro, vec3 rd, bool shadows, bool corners, out float shine, out vec3 p) {
  if (hit.kind == 0) { shine = 0.0; p = ro; return sky(rd); }
  p = ro + rd * hit.t;
  vec3 glow;
  vec3 color = paint(hit, p, shine, glow);
  float sun = max(dot(hit.normal, SUN), 0.0);
  vec3 off = p + hit.normal * 0.003;
  if (shadows && sun > 0.0 && trace(off, SUN, 14).kind != 0) sun = 0.0;

  // Corners get less light, because things around them block the sky
  float open = 0.55 + 0.45 * hit.normal.y;
  if (corners) {
    float blocked = 0.0;
    for (int i = 0; i < 4; i++) {
      float a = random(p.xz * 91.7 + float(i)) * 6.2832;
      float up = 0.35 + 0.6 * random(p.zx * 57.3 + float(i));
      vec3 dir = normalize(hit.normal * 1.05 + vec3(cos(a), up, sin(a)) * 0.9);
      if (trace(off, dir, 4).kind > 1) blocked += 0.25;
    }
    open *= 1.0 - blocked * 0.75;
  }
  vec3 light = vec3(2.5, 1.85, 1.15) * sun + vec3(0.16, 0.30, 0.34) * open + spill(p) * 1.5;
  color = color * light + glow;
  float fog = 1.0 - exp(-pow(hit.t * 0.042, 2.0));
  return mix(color, sky(vec3(rd.x, max(rd.y, 0.0), rd.z)), fog);
}

vec3 render(vec2 pixel) {
  vec2 uv = (pixel - 0.5 * uSize) / uSize.y;
  float drive = uTime * 0.9;
  vec3 ro = vec3(drive * 0.8, 2.15 + 0.25 * sin(uTime * 0.3), -drive * 0.5);
  float turn = 2.1 + 0.18 * sin(uTime * 0.17);
  vec3 ahead = normalize(vec3(cos(turn - 1.57), -0.42, -sin(turn - 1.57) * 0.75));
  vec3 right = normalize(cross(ahead, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, ahead);
  vec3 rd = normalize(ahead * 1.15 + right * uv.x + up * uv.y);

  int steps = uLevel == 0 ? 26 : uLevel == 1 ? 40 : uLevel == 2 ? 56 : 72;
  float shine; vec3 p;
  Hit hit = trace(ro, rd, steps);
  vec3 color = shade(hit, ro, rd, uLevel >= 1, uLevel >= 3, shine, p);
  if (uLevel >= 2 && shine > 0.03) {
    vec3 mirror = reflect(rd, hit.normal);
    vec3 off = p + hit.normal * 0.003;
    float edge = pow(1.0 - max(dot(-rd, hit.normal), 0.0), 5.0);
    float shine2; vec3 p2;
    Hit hit2 = trace(off, mirror, uLevel == 2 ? 18 : 40);
    vec3 seen = shade(hit2, off, mirror, uLevel >= 3, false, shine2, p2);
    color = mix(color, seen, (shine + (1.0 - shine) * edge) * exp(-hit.t * 0.06));
  }
  return color;
}

void main() {
  vec2 pixel = gl_FragCoord.xy + uOrigin;
  int rays = uLevel >= 3 ? 2 : 1;
  vec3 color = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    if (i >= rays) break;
    vec2 nudge = rays == 1 ? vec2(0.0) : (i == 0 ? vec2(-0.25, 0.2) : vec2(0.25, -0.2));
    color += render(pixel + nudge) / float(rays);
  }
  // Movie-style colors: squash super-bright spots, keep the shadows dark
  color *= 0.62;
  color = color * (2.51 * color + 0.03) / (color * (2.43 * color + 0.59) + 0.14);
  outColor = vec4(pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;


/* 2. MATH AND TRIANGLES ----------------------------------------- */

/* The math test: every pixel does the same sum over and over.
   Each line is 4 multiplies and 4 adds, and there are 16 lines,
   so one trip around the loop is 128 sums.                       */
const SUMS_PER_LOOP = 128;
const MATH_SHADER = `#version 300 es
precision highp float;
precision highp int;
uniform int uLoops;
uniform vec4 uMul;
uniform vec4 uAdd;
out vec4 outColor;
void main() {
  vec4 a = gl_FragCoord.xyxy * 0.001;
  for (int i = 0; i < uLoops; i++) {
    ${"a = a.yzwx * uMul + uAdd;\n    ".repeat(16)}
  }
  outColor = a;
}`;

/* The triangle test: lots and lots of tiny spinning triangles.
   3D models in games are made of triangles, millions of them.    */
const TRIANGLES_PER_DRAW = 200000;
const TRIANGLE_SHADER = `#version 300 es
precision highp float;
uniform float uTime;
out vec3 vColor;
void main() {
  int id = gl_VertexID / 3, corner = gl_VertexID % 3;
  float n = float(id) + float(gl_InstanceID) * 17.0;
  vec2 middle = fract(vec2(n * 0.61803, n * 0.75488)) * 2.0 - 1.0;
  float a = float(corner) * 2.0944 + uTime + n;
  gl_Position = vec4(middle + vec2(cos(a), sin(a)) * 0.004, fract(n * 0.123), 1.0);
  vColor = vec3(fract(n * 0.31), 0.7, 0.4);
}`;
const TRIANGLE_COLOR_SHADER = `#version 300 es
precision mediump float;
in vec3 vColor;
out vec4 outColor;
void main() { outColor = vec4(vColor, 1.0); }`;


/* 3. STARTING UP THE GPU ---------------------------------------- */

// Returns an object with all the GPU tools, or null if 3D doesn't work here
function startGpu(canvas) {
  const gl = canvas.getContext("webgl2", {
    antialias: false, depth: false, alpha: false, powerPreference: "high-performance",
  });
  if (!gl) return null;

  const names = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = {
    gl, canvas,
    name: String(names ? gl.getParameter(names.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)),
    lost: false,
    programs: {},
  };
  // If the GPU gets too busy, the browser can take it away from us
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    gpu.lost = true;
  });

  // A hidden canvas to draw the tests on. 8K pictures are drawn in 64
  // pieces, so this never needs to be bigger than one piece.
  gl.bindVertexArray(gl.createVertexArray());
  gpu.hidden = gl.createFramebuffer();
  const picture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, picture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1024, 1024);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gpu.hidden);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return gpu;
}

// Turns shader code into a program the GPU can run ("compiling" it)
function buildProgram(gpu, name, vertexCode, fragmentCode) {
  const { gl, programs } = gpu;
  if (programs[name]) return programs[name];
  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, vertexCode], [gl.FRAGMENT_SHADER, fragmentCode]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  programs[name] = { program, spots: {}, checked: false };
  return programs[name];
}

/* Chip City's shader is big, and some computers need a few seconds to
   build it. Some browsers can do that in the background, so we check
   back every now and then instead of freezing the page.             */
async function cityReady(gpu) {
  const { gl } = gpu;
  const background = gl.getExtension("KHR_parallel_shader_compile");
  const { program } = buildProgram(gpu, "city", FULL_SCREEN_SHADER, CITY_SHADER);
  const giveUp = performance.now() + 30000;
  while (background && !gpu.lost && performance.now() < giveUp &&
         !gl.getProgramParameter(program, background.COMPLETION_STATUS_KHR)) {
    await new Promise((done) => setTimeout(done, 60));
  }
}

// Switches to a shader program, building it the first time it's needed
function useProgram(gpu, name, vertexCode, fragmentCode) {
  const { gl, programs } = gpu;
  const built = buildProgram(gpu, name, vertexCode, fragmentCode);
  if (!built.checked) {
    if (!gl.getProgramParameter(built.program, gl.LINK_STATUS)) {
      const why = (gl.getAttachedShaders(built.program) || []).map((shader) => gl.getShaderInfoLog(shader)).join(" ");
      throw new Error("The GPU couldn't build a shader. " + why);
    }
    built.checked = true;
  }
  gl.useProgram(built.program);
  // Finds a uniform (a setting we can send to the shader) and remembers it
  return (uniform) => {
    const spots = programs[name].spots;
    if (!(uniform in spots)) spots[uniform] = gl.getUniformLocation(programs[name].program, uniform);
    return spots[uniform];
  };
}

/* Drawing commands go into a queue, and JavaScript doesn't wait for
   them. Reading back one pixel makes the GPU finish everything first,
   so the stopwatch measures the real work.                         */
const onePixel = new Uint8Array(4);
function waitForGpu(gpu) {
  gpu.gl.readPixels(0, 0, 1, 1, gpu.gl.RGBA, gpu.gl.UNSIGNED_BYTE, onePixel);
  if (gpu.lost || gpu.gl.isContextLost()) throw new Error("The GPU stopped answering");
}

// Lets the page redraw between tests so it never looks frozen
const breathe = () => new Promise((done) => {
  const timer = setTimeout(done, 60);          // hidden tabs don't get animation frames
  requestAnimationFrame(() => { clearTimeout(timer); setTimeout(done, 0); });
});


/* 4. THE GPU TESTS ---------------------------------------------- */

/* Keeps doubling the work until it takes long enough to time well,
   then gives back the best speed. draw(n) must do n lots of work.  */
async function findSpeed(gpu, draw, startAmount, maxAmount) {
  let amount = startAmount, best = 0;
  for (let i = 0; i < 24; i++) {
    const start = performance.now();
    draw(amount);
    waitForGpu(gpu);
    const ms = Math.max(0.05, performance.now() - start);
    best = ms > 12 ? Math.max(best, amount / ms) : best;
    if (ms > 70 || amount >= maxAmount) {
      if (!best) best = amount / ms;
      // Two more goes at full size, in case something else got in the way
      for (let again = 0; again < 2; again++) {
        await breathe();
        const from = performance.now();
        draw(amount);
        waitForGpu(gpu);
        best = Math.max(best, amount / Math.max(0.05, performance.now() - from));
      }
      break;
    }
    amount = Math.min(maxAmount, Math.ceil(amount * Math.min(4, Math.max(1.5, 80 / ms))));
    await breathe();
  }
  return best * 1000;   // per second
}

// Billions of sums per second (its real name is "gigaflops")
async function testGpuMath(gpu) {
  const { gl } = gpu;
  const spot = useProgram(gpu, "math", FULL_SCREEN_SHADER, MATH_SHADER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gpu.hidden);
  gl.viewport(0, 0, 1024, 1024);
  gl.uniform4f(spot("uMul"), 0.61, 0.57, 0.49, 0.53);
  gl.uniform4f(spot("uAdd"), 0.11, 0.23, 0.17, 0.31);
  const loops = await findSpeed(gpu, (amount) => {
    useProgram(gpu, "math", FULL_SCREEN_SHADER, MATH_SHADER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, gpu.hidden);
    gl.viewport(0, 0, 1024, 1024);
    gl.uniform1i(spot("uLoops"), amount);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }, 1, 40000);
  return loops * 1024 * 1024 * SUMS_PER_LOOP / 1e9;
}

// Millions of triangles per second
async function testGpuTriangles(gpu) {
  const { gl } = gpu;
  const copies = await findSpeed(gpu, (amount) => {
    const spot = useProgram(gpu, "triangles", TRIANGLE_SHADER, TRIANGLE_COLOR_SHADER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, gpu.hidden);
    gl.viewport(0, 0, 1024, 1024);
    gl.uniform1f(spot("uTime"), amount);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, TRIANGLES_PER_DRAW * 3, amount);
  }, 1, 20000);
  return copies * TRIANGLES_PER_DRAW / 1e6;
}

/* Real FPS in Chip City, for one setting and one resolution.
   The picture is cut into 64 pieces. Fast GPUs draw whole frames, many
   times. Slow ones would take forever at 8K, so when the time runs out
   we stop and work out the rest from the pieces that got finished.   */
const PIECES = 64;

async function testCity(gpu, level, res, budget = 180) {
  const { gl } = gpu;
  const { w, h } = RESOLUTIONS[res];
  const pw = w / 8, ph = h / 8;
  const spot = useProgram(gpu, "city", FULL_SCREEN_SHADER, CITY_SHADER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gpu.hidden);
  gl.viewport(0, 0, pw, ph);
  gl.uniform2f(spot("uSize"), w, h);
  gl.uniform1i(spot("uLevel"), level);

  let done = 0;
  const drawPieces = (count) => {
    for (let i = 0; i < count; i++, done++) {
      // Jumping 27 pieces at a time spreads the finished ones all over the
      // picture, so a half-done frame still has some sky and some city.
      const piece = (done * 27) % PIECES;
      gl.uniform2f(spot("uOrigin"), (piece % 8) * pw, Math.floor(piece / 8) * ph);
      gl.uniform1f(spot("uTime"), 4 + Math.floor(done / PIECES) * 0.2);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    waitForGpu(gpu);
  };

  drawPieces(1);                    // a warm-up that doesn't count
  done = 0;
  let count = 4, used = 0;
  const start = performance.now();
  while (used < budget) {
    const before = used;
    drawPieces(count);
    used = performance.now() - start;
    // Aim for about 40 ms at a time, and count whole frames when we can
    const perPiece = Math.max(0.0005, (used - before) / count);
    count = Math.min(PIECES * 60, Math.max(1, Math.round(40 / perPiece)));
    if (count > PIECES) count = Math.round(count / PIECES) * PIECES;
    if (done < PIECES) count = Math.min(count, PIECES - done);
  }
  return { fps: 1000 / (used / done * PIECES), whole: done >= PIECES };
}


/* 5. THE LITTLE MONITOR ----------------------------------------- */

function drawCity(gpu, time, level) {
  const { gl, canvas } = gpu;
  const spot = useProgram(gpu, "city", FULL_SCREEN_SHADER, CITY_SHADER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.uniform2f(spot("uOrigin"), 0, 0);
  gl.uniform2f(spot("uSize"), canvas.width, canvas.height);
  gl.uniform1f(spot("uTime"), time);
  gl.uniform1i(spot("uLevel"), level);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
