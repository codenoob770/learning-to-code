/* =============================================================
   tests.js: the speed tests, and the scores out of 10
   -------------------------------------------------------------
   1. The worker: CPU, RAM and SSD tests
   2. Talking to workers
   3. The screen test
   4. Running every test in order
   5. Turning speeds into scores
   (The GPU tests are in scene.js)
   ============================================================= */


/* 1. THE WORKER -------------------------------------------------
   A "worker" is JavaScript that runs next to the page instead of
   inside it. That way the page doesn't freeze while a test runs, and
   we can start lots of workers to use every part of the CPU at once.

   This whole function gets turned into text and sent to the worker,
   so it can't use anything from outside itself.                   */

function workerMain() {

  /* --- Three jobs that games do all the time --- */

  // PHYSICS: 24 planets pulling on each other. Lots of decimal math.
  const N = 24;
  const px = new Float64Array(N), py = new Float64Array(N), vx = new Float64Array(N), vy = new Float64Array(N);
  for (let i = 0; i < N; i++) { px[i] = Math.cos(i * 1.7) * i; py[i] = Math.sin(i * 1.7) * i; }
  function physics() {
    for (let step = 0; step < 220; step++) {
      for (let i = 0; i < N; i++) {
        let ax = 0, ay = 0;
        for (let j = 0; j < N; j++) {
          const dx = px[j] - px[i], dy = py[j] - py[i];
          const near = dx * dx + dy * dy + 0.5;
          const pull = 1 / (near * Math.sqrt(near));
          ax += dx * pull; ay += dy * pull;
        }
        vx[i] += ax * 0.001; vy[i] += ay * 0.001;
      }
      for (let i = 0; i < N; i++) { px[i] += vx[i] * 0.001; py[i] += vy[i] * 0.001; }
    }
    return px[3];
  }

  // SORTING: put 12,000 random numbers in order, like a leaderboard.
  const numbers = new Uint32Array(12000);
  function sorting() {
    let seed = 12345;
    for (let i = 0; i < numbers.length; i++) {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      numbers[i] = seed;
    }
    // "Shell sort": compare numbers far apart first, then closer and closer
    for (let gap = 5461; gap > 0; gap = gap >> 1) {
      for (let i = gap; i < numbers.length; i++) {
        const value = numbers[i];
        let j = i;
        while (j >= gap && numbers[j - gap] > value) { numbers[j] = numbers[j - gap]; j -= gap; }
        numbers[j] = value;
      }
    }
    return numbers[0];
  }

  // PATHFINDING: find the way through a maze, like enemies chasing you.
  const SIZE = 180;
  const walls = new Uint8Array(SIZE * SIZE), distance = new Int32Array(SIZE * SIZE), queue = new Int32Array(SIZE * SIZE);
  for (let i = 0; i < walls.length; i++) {
    const x = i % SIZE, y = (i / SIZE) | 0;
    const edge = x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1;
    walls[i] = edge || (x % 6 === 0 && (y * 7 + x) % 23 > 2) ? 1 : 0;
  }
  function pathfinding() {
    distance.fill(-1);
    let head = 0, tail = 0;
    queue[tail++] = SIZE + 1; distance[SIZE + 1] = 0;
    while (head < tail) {
      const here = queue[head++], next = distance[here] + 1;
      for (let d = 0; d < 4; d++) {
        const there = here + (d === 0 ? 1 : d === 1 ? -1 : d === 2 ? SIZE : -SIZE);
        if (!walls[there] && distance[there] < 0) { distance[there] = next; queue[tail++] = there; }
      }
    }
    return tail;
  }

  // One "round" is all three jobs. Do rounds until the time is up.
  function cpuTest(ms) {
    let keep = 0;
    const warmUp = performance.now() + 200;       // JavaScript gets faster after a warm-up
    while (performance.now() < warmUp) keep += physics() + sorting() + pathfinding();
    let best = 0, total = 0;
    const begin = performance.now();
    while (performance.now() - begin < ms) {
      const start = performance.now();
      let rounds = 0;
      while (performance.now() - start < 150) { keep += physics() + sorting() + pathfinding(); rounds++; }
      best = Math.max(best, rounds / (performance.now() - start) * 1000);
      total += rounds;
    }
    return { best, average: total / (performance.now() - begin) * 1000, keep };
  }

  /* --- RAM --- */
  function ramTest() {
    const MB = 1024 * 1024;
    // COPYING: move 64 MB from one place to another, over and over
    const from = new Float64Array(8 * MB).fill(1.5), to = new Float64Array(8 * MB);
    let copy = 0;
    const stop = performance.now() + 500;
    do {
      const start = performance.now();
      to.set(from); from.set(to);
      copy = Math.max(copy, 0.125 / Math.max(0.0001, (performance.now() - start) / 1000));   // GB per second
    } while (performance.now() < stop);

    // WAITING TIME: hop to random spots. Each spot says where to go next,
    // so the computer can't guess ahead and has to wait for the RAM.
    const hops = 1024 * 1024, step = 16;
    const map = new Int32Array(to.buffer);
    const order = new Int32Array(hops);
    for (let i = 0; i < hops; i++) order[i] = i;
    for (let i = hops - 1; i > 0; i--) {
      const j = (Math.random() * i) | 0;
      const swap = order[i]; order[i] = order[j]; order[j] = swap;
    }
    for (let i = 0; i < hops; i++) map[order[i] * step] = order[(i + 1) % hops] * step;
    let spot = 0, count = 0;
    const start = performance.now();
    do {
      for (let i = 0; i < 200000; i++) spot = map[spot];
      count += 200000;
    } while (performance.now() - start < 400);
    return { copy, wait: (performance.now() - start) * 1e6 / count, keep: spot };            // nanoseconds
  }

  /* --- SSD (or hard drive) ---
     Websites get their own tiny private folder. We save files there,
     time how long it takes, then delete them. */
  async function diskTest() {
    const folder = await navigator.storage.getDirectory();
    const name = "speed-test.tmp";
    let file = null;
    try {
      const handle = await folder.getFileHandle(name, { create: true });
      file = await handle.createSyncAccessHandle();
      const MB = 1024 * 1024;
      const block = new Uint8Array(4 * MB);
      for (let i = 0; i < block.length; i += 65536) crypto.getRandomValues(block.subarray(i, i + 65536));

      // ONE BIG FILE. flush() means "really save it now, don't just say you did".
      let written = 0;
      const start = performance.now();
      while (written < 256 * MB && performance.now() - start < 1300) {
        written += file.write(block, { at: written });
        if (written % (32 * MB) === 0) file.flush();
      }
      file.flush();
      const big = written / MB / ((performance.now() - start) / 1000);                       // MB per second

      // LOTS OF LITTLE SAVES, in random places
      let saves = 0;
      const from = performance.now();
      while (performance.now() - from < 700) {
        const at = Math.floor(Math.random() * (written / 4096)) * 4096;
        file.write(block.subarray(0, 4096), { at });
        file.flush();
        saves++;
      }
      return { big, small: saves / ((performance.now() - from) / 1000) };                    // saves per second
    } finally {
      if (file) file.close();
      await folder.removeEntry(name).catch(() => {});
    }
  }

  self.onmessage = async (event) => {
    try {
      const { job, ms } = event.data;
      const answer = job === "cpu" ? cpuTest(ms) : job === "ram" ? ramTest() : await diskTest();
      self.postMessage({ answer });
    } catch (error) {
      self.postMessage({ problem: String(error && error.message || error) });
    }
  };
}


/* 2. TALKING TO WORKERS ----------------------------------------- */

function startWorker() {
  const code = new Blob([`(${workerMain.toString()})()`], { type: "text/javascript" });
  const address = URL.createObjectURL(code);
  const worker = new Worker(address);
  worker.address = address;
  return worker;
}

// Sends a job to a worker and waits for the answer (but not forever)
function askWorker(worker, message, patience = 15000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("That test took too long")), patience);
    worker.onmessage = ({ data }) => {
      clearTimeout(timer);
      if (data.problem) reject(new Error(data.problem)); else resolve(data.answer);
    };
    worker.onerror = () => { clearTimeout(timer); reject(new Error("The test couldn't start")); };
    worker.postMessage(message);
  });
}

function stopWorker(worker) {
  worker.terminate();
  URL.revokeObjectURL(worker.address);
}

async function runInWorker(message) {
  const worker = startWorker();
  try { return await askWorker(worker, message); } finally { stopWorker(worker); }
}


/* 3. THE SCREEN TEST --------------------------------------------
   The browser tells us every time the screen is about to refresh.
   Count the gaps and we know its speed in Hz (times per second).  */

function testScreen() {
  return new Promise((done) => {
    const gaps = [];
    let last = 0;
    const finish = () => {
      gaps.sort((a, b) => a - b);
      const middle = gaps[Math.floor(gaps.length / 2)] || 1000 / 60;
      const measured = 1000 / middle;
      // Snap 59.8 to 60, 143.6 to 144, and so on
      const usual = [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 170, 175, 180, 200, 240, 280, 300, 360, 480, 500, 540];
      const nearest = usual.reduce((a, b) => (Math.abs(b - measured) < Math.abs(a - measured) ? b : a));
      const hz = Math.abs(nearest - measured) / measured < 0.05 ? nearest : Math.round(measured);
      const dots = window.devicePixelRatio || 1;
      const is = (question) => window.matchMedia(question).matches;
      done({
        hz,
        w: Math.round(Math.max(screen.width, screen.height) * dots),
        h: Math.round(Math.min(screen.width, screen.height) * dots),
        colors: is("(color-gamut: p3)"),
        hdr: is("(dynamic-range: high)"),
      });
    };
    const timer = setTimeout(finish, 2500);
    const tick = (now) => {
      if (last) gaps.push(now - last);
      last = now;
      if (gaps.length < 70) requestAnimationFrame(tick);
      else { clearTimeout(timer); finish(); }
    };
    requestAnimationFrame(tick);
  });
}


/* 4. EVERY TEST, IN ORDER ---------------------------------------
   onStep(part, words, howFar) runs before each test so the page can
   show what's going on. A test that can't run on this device is
   skipped, and the others carry on.                              */

async function runEveryTest(gpu, onStep) {
  const results = { when: Date.now(), cpu: null, ram: null, disk: null, screen: null, gpu: null, notes: {} };
  const attempt = async (part, test) => {
    try { results[part] = await test(); }
    catch (error) { results.notes[part] = String(error.message || error); }
    await breathe();
  };

  onStep("screen", "Counting how fast your screen refreshes", 0.02);
  await attempt("screen", testScreen);

  onStep("cpu", "CPU: one core working alone", 0.08);
  const threads = Math.max(1, navigator.hardwareConcurrency || 4);
  await attempt("cpu", async () => {
    const one = await runInWorker({ job: "cpu", ms: 1200 });
    onStep("cpu", `CPU: all ${threads} threads working together`, 0.18);
    // One worker for each thread, all at the same time
    const team = [];
    try {
      for (let i = 0; i < Math.min(threads, 64); i++) team.push(startWorker());
      const answers = await Promise.all(team.map((worker) => askWorker(worker, { job: "cpu", ms: 1300 }, 30000)));
      return { threads, one: one.best, all: answers.reduce((sum, answer) => sum + answer.average, 0) };
    } finally {
      team.forEach(stopWorker);
    }
  });

  onStep("ram", "RAM: copying and hopping around", 0.32);
  await attempt("ram", async () => ({ ...(await runInWorker({ job: "ram" })), amount: navigator.deviceMemory || 0 }));

  onStep("disk", "SSD: saving a big file, then lots of little ones", 0.42);
  await attempt("disk", () => runInWorker({ job: "disk" }));

  if (gpu && !gpu.lost) {
    await attempt("gpu", async () => {
      onStep("gpu", "GPU: getting Chip City ready", 0.5);
      await cityReady(gpu);
      const found = { name: gpu.name, math: 0, triangles: 0, city: [] };
      results.gpu = found;               // keep whatever we get, even if a later test fails
      onStep("gpu", "GPU: doing billions of sums", 0.52);
      await breathe();
      found.math = await testGpuMath(gpu);
      onStep("gpu", "GPU: drawing millions of triangles", 0.58);
      await breathe();
      found.triangles = await testGpuTriangles(gpu);
      for (let level = 0; level < SETTINGS.length; level++) {
        const row = [];
        found.city.push(row);
        for (let res = 0; res < RESOLUTIONS.length; res++) {
          const part = (level * RESOLUTIONS.length + res) / (SETTINGS.length * RESOLUTIONS.length);
          onStep("gpu", `GPU: Chip City on ${SETTINGS[level]} at ${RESOLUTIONS[res].name}`, 0.62 + part * 0.36, level);
          await breathe();
          row.push(await testCity(gpu, level, res));
        }
      }
      return found;
    });
  } else {
    results.notes.gpu = "This browser can't do 3D right now";
  }

  // Laptops slow themselves down on battery, so remember if it was unplugged
  try {
    const battery = await navigator.getBattery();
    results.onBattery = !battery.charging;
  } catch (error) { /* lots of browsers don't share this, and that's fine */ }

  onStep("done", "Adding up your scores", 1);
  return results;
}


/* 5. SCORES OUT OF 10 -------------------------------------------
   Computer parts can be hundreds of times faster than each other, so
   an ordinary ruler doesn't work: nearly everyone would get a 1. We
   use a "doubling" ruler instead (its real name is a logarithm).
   Every time the speed doubles, the score goes up by the same amount.

   low is the speed that gets a 1, and high is the speed that gets a 10. */

function doublingScore(value, low, high) {
  if (!(value > 0)) return null;
  const score = 1 + 9 * Math.log(value / low) / Math.log(high / low);
  return Math.min(10, Math.max(1, score));
}

// The speeds I use as my measuring stick
const CPU_ROUND_SPEED = 580;    // rounds a second for a CPU power of 100 (see parts.js)
const RULER = {
  one:       [22, 175],         // CPU power, one core
  all:       [45, 3000],        // CPU power, all cores added up
  copy:      [2, 45],           // GB per second
  wait:      [220, 30],         // nanoseconds (smaller is better, so it's backwards)
  ramSize:   [1.6, 48],         // GB
  vramSize:  [1, 26],           // GB
  big:       [40, 2500],        // MB per second
  small:     [60, 12000],       // saves per second
  math:      [60, 80000],       // billions of sums per second
  triangles: [15, 12000],       // millions per second
  city:      [4, 2500],         // FPS on High at 1080p
  power:     [4, 390],          // GPU power from parts.js
  hz:        [24, 260],
  sharp:     [480, 3600],       // rows of dots on the screen
};
const ruler = (name, value) => doublingScore(value, ...RULER[name]);

// How much each part counts towards the overall score
const WEIGHTS = { gpu: 35, cpu: 25, ram: 13, vram: 10, disk: 10, screen: 7 };

function averageScore(lines) {
  const scored = lines.filter((line) => line.score !== null);
  if (!scored.length) return null;
  const weight = scored.reduce((sum, line) => sum + (line.weight || 1), 0);
  return scored.reduce((sum, line) => sum + line.score * (line.weight || 1), 0) / weight;
}

const pretty = (number) => {
  if (number >= 1000) return Math.round(number).toLocaleString("en-US");
  if (number >= 10) return String(Math.round(number));
  return number.toFixed(1);
};

const cpuPowerOne = (results) => results.cpu.one / CPU_ROUND_SPEED * 100;

/* Makes the report card. It can use test results, parts you typed in,
   or both together.
     results: from runEveryTest(), or null if there was no test
     picks:   { gpu, cpu, ram, drive, size, hz }, all optional      */
function makeReport(results, picks = {}) {
  const tested = results || { notes: {} };
  const match = tested.gpu ? matchGpu(tested.gpu.name) : { kind: "hidden", hint: "" };
  const gpu = picks.gpu || (match.kind === "found" ? match.gpu : null);
  const ramSize = picks.ram || (tested.ram && tested.ram.amount) || 0;
  const report = { match, gpu, ramSize, fromTest: Boolean(results), parts: {} };
  const add = (part, title, lines, problem) => {
    report.parts[part] = { title, lines, score: averageScore(lines), problem: problem || "" };
  };
  // What to say about a part we know nothing about
  const missing = (part) => tested.notes[part] || "You didn't type this one in, so it doesn't count towards your score.";

  // CPU
  const cpuLines = [];
  if (tested.cpu) {
    const all = tested.cpu.all / CPU_ROUND_SPEED * 100;
    cpuLines.push(
      { name: "One core", value: `${pretty(cpuPowerOne(tested) * 10)} points`, score: ruler("one", cpuPowerOne(tested)), weight: 3,
        about: "One worker doing physics, sorting and mazes. Most games care about this the most." },
      { name: "All cores", value: `${pretty(all * 10)} points`, score: ruler("all", all), weight: 2,
        about: "Every worker at once. This helps with big games, and with making videos." });
  }
  if (picks.cpu) {
    const { power, cores, threads } = picks.cpu;
    cpuLines.push({ name: "In real games", value: `${pretty(power)} power`, score: ruler("one", power), weight: 3,
      about: "How this CPU does in published game tests. A Ryzen 5 5600 has 100 power." });
    if (!tested.cpu) {
      cpuLines.push({ name: "Cores", value: `${cores} cores, ${threads} threads`, score: ruler("all", power * 0.8 * (cores + (threads - cores) * 0.25)), weight: 2,
        about: "Cores are workers, and threads are how many jobs they can juggle at once." });
    }
  }
  add("cpu", picks.cpu ? picks.cpu.name : tested.cpu ? `${tested.cpu.threads} threads` : "", cpuLines, cpuLines.length ? "" : missing("cpu"));

  // GPU
  const gpuLines = [];
  const unused = match.kind === "software";         // the browser drew everything without the GPU
  if (tested.gpu) {
    const { math, triangles, city } = tested.gpu;
    const cityFps = city[2] && city[2][1] ? city[2][1].fps : 0;
    gpuLines.push(
      { name: "Sums", value: `${pretty(math)} billion a second`, score: ruler("math", math), weight: 2,
        about: "GPUs do simple math on thousands of things at once." },
      { name: "Triangles", value: `${pretty(triangles)} million a second`, score: ruler("triangles", triangles), weight: 1,
        about: "Everything in a 3D game is made of triangles." },
      { name: "Chip City", value: cityFps ? `${pretty(cityFps)} FPS` : "didn't finish", score: ruler("city", cityFps), weight: 2,
        about: "My 3D city, on High at 1080p. This FPS is real, not a guess." });
    // It isn't fair to score a GPU that never got to try
    if (unused) gpuLines.forEach((line) => { line.score = null; });
  }
  if (gpu) {
    gpuLines.push({ name: "In real games", value: `${pretty(gpu.power)} power`, score: ruler("power", gpu.power), weight: 5,
      about: "How this GPU does in published game tests. An RTX 4060 has 100 power." });
  }
  add("gpu", gpu ? gpu.name : unused ? "Not being used!" : tested.gpu ? match.hint || "Name hidden" : "", gpuLines,
    unused ? "Your browser did these tests without your GPU, so they don't count towards your score." : gpuLines.length ? "" : missing("gpu"));

  // VRAM: a website can't see it, so it comes from the GPU's name
  if (gpu && gpu.vram) {
    add("vram", `${gpu.vram} GB`, [
      { name: "Size", value: `${gpu.vram} GB`, score: ruler("vramSize", gpu.vram),
        about: "The GPU's own memory. It holds the pictures and models a game needs. I looked this up from your GPU's name." },
    ]);
  } else {
    add("vram", gpu ? "Shares your RAM" : "", [], gpu
      ? "This GPU is built in, so it doesn't have its own memory. It borrows some of your RAM."
      : "Websites can't see VRAM. Type in your GPU and I'll look it up.");
  }

  // RAM
  const ramLines = [];
  if (tested.ram) {
    const { copy, wait } = tested.ram;
    ramLines.push(
      { name: "Copying", value: `${pretty(copy)} GB a second`, score: ruler("copy", copy),
        about: "How fast it can move big things around." },
      { name: "Waiting time", value: `${pretty(wait)} nanoseconds`, score: ruler("wait", wait),
        about: "How long it takes to find one random thing. Smaller is better!" });
  }
  if (tested.ram || ramSize) {
    ramLines.push({ name: "Size", value: ramSize ? `${ramSize} GB` : "type it in to add this", score: ruler("ramSize", ramSize), weight: 2,
      about: "How much your computer can keep ready at once. 16 GB is good for gaming." });
  }
  add("ram", ramSize ? `${picks.ram ? "" : "about "}${ramSize} GB` : tested.ram ? "Size hidden" : "", ramLines, ramLines.length ? "" : missing("ram"));

  // SSD
  if (tested.disk) {
    const { big, small } = tested.disk;
    add("disk", picks.drive ? picks.drive.name : small < 220 && big < 260 ? "Maybe a hard drive" : "Speed test only", [
      { name: "One big file", value: `${pretty(big)} MB a second`, score: ruler("big", big),
        about: "Like installing a game." },
      { name: "Little files", value: `${pretty(small)} saves a second`, score: ruler("small", small),
        about: "Like autosaving, or starting up your computer." },
    ]);
  } else if (picks.drive) {
    add("disk", picks.drive.name, [
      { name: "Usual speed", value: picks.drive.speed, score: picks.drive.score,
        about: "What this kind of drive normally gets. Run the test on that computer for the real speed." },
    ]);
  } else {
    add("disk", "", [], results ? "This browser wouldn't let me test your drive. (Private windows often block it.)" : missing("disk"));
  }

  // Screen: what you typed in wins, in case you use a different monitor for games
  const size = picks.size || tested.screen;
  const hz = picks.hz || (tested.screen && tested.screen.hz) || 0;
  report.hz = hz;
  if (size || hz) {
    const lines = [];
    if (hz) lines.push({ name: "Refresh speed", value: `${hz} Hz`, score: ruler("hz", hz),
      about: `It changes ${hz} times a second, so ${hz} FPS is the most you can see on it.` });
    if (size) lines.push({ name: "Sharpness", value: `${pretty(size.h)} rows of dots`, score: ruler("sharp", size.h),
      about: "More dots means a sharper picture, but your GPU has to work harder." });
    if (tested.screen && !picks.size) {
      const { hdr, colors } = tested.screen;
      lines.push({ name: "Colors", value: hdr ? "Extra colors + HDR" : colors ? "Extra colors" : "Normal colors", score: null,
        about: "Some screens can show brighter, deeper colors. This one doesn't change your score." });
    }
    add("screen", size ? `${size.w} × ${size.h}` : `${hz} Hz`, lines);
  } else add("screen", "", [], missing("screen"));

  // Overall: parts we don't know about are left out, so they don't hurt the score
  let sum = 0, weight = 0;
  for (const part in WEIGHTS) {
    const { score } = report.parts[part];
    if (score === null) continue;
    sum += score * WEIGHTS[part];
    weight += WEIGHTS[part];
  }
  report.overall = weight ? sum / weight : 0;
  return report;
}

const RANKS = [
  [9.2, "Spaceship"],
  [8, "Beast mode"],
  [6.5, "Game ready"],
  [5, "Weekend gamer"],
  [3.5, "Solid starter"],
  [2, "Homework helper"],
  [0, "Pocket calculator"],
];
const rankOf = (score) => RANKS.find(([least]) => score >= least)[1];


/* The FPS guesser needs "power" numbers. If you haven't picked a part,
   these turn your test results into a power.                       */
function powerFromTests(results) {
  const power = {};
  if (results.cpu) {
    // Games slow down on CPUs that can't juggle many jobs at once
    const juggling = Math.min(1, Math.pow(results.cpu.threads / 8, 0.3));
    power.cpuPower = Math.min(190, Math.max(8, cpuPowerOne(results) * juggling));
  }
  if (results.gpu && results.gpu.math && matchGpu(results.gpu.name).kind !== "software") {
    power.gpuPower = Math.min(390, Math.max(0.5, 100 * Math.pow(results.gpu.math / 11000, 0.9)));
  }
  return power;
}
