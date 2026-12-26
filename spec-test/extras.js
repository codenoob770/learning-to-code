/* =============================================================
   extras.js: upgrades, the FPS viewer and the score card
   -------------------------------------------------------------
   1. The upgrade page
   2. See FPS: balls rolling at different frame rates
   3. Score codes
   4. The score card picture
   5. Past tests, and battling a friend
   6. Start everything
   ============================================================= */


/* 1. THE UPGRADE PAGE ------------------------------------------- */

// Which parts to suggest: new ones you can put in a desktop PC
const NEW_GPUS = GPUS.filter((part) => ["NVIDIA RTX 50", "AMD Radeon RX 9000"].includes(part.group)).sort((a, b) => a.power - b.power);
const NEW_CPUS = CPUS.filter((part) => ["AMD Ryzen 9000", "AMD Ryzen 7000 and 8000", "Intel Core Ultra 200"].includes(part.group)).sort((a, b) => a.power - b.power);

const upgrade = { gpu: "", cpu: "", ram: 0 };      // the swap you're trying out

$("up-game").innerHTML = GAMES.map((game) => `<option value="${game.id}">${safe(game.name)}</option>`).join("");
$("up-setting").innerHTML = SETTINGS.map((name, i) => `<option value="${i}">${name}</option>`).join("");
$("up-res").innerHTML = RESOLUTIONS.map((res, i) => `<option value="${i}">${res.name}</option>`).join("");
$("new-gpu").innerHTML = partChoices(GPUS, "Keep the same");
$("new-cpu").innerHTML = partChoices(CPUS, "Keep the same");
$("new-ram").innerHTML = ramChoices("Keep the same");

// The same guess as the FPS page, for a rig with some parts swapped
function fpsWith(rig, changes, game) {
  const learned = learnFrom(rig, realNow(), game, state.upscale);
  const result = estimateFps({ ...rig, ...changes }, game, state.setting, state.res, state.upscale);
  const fps = result.fps * learned;
  return { ...result, fps: game.cap ? Math.min(game.cap, fps) : fps };
}

const percentMore = (before, after) => Math.round((after / before - 1) * 100);
// "+45%" for small jumps, "4x as fast" for giant ones
const sayMore = (before, after) => {
  const more = percentMore(before, after);
  if (roundFps(before) === roundFps(after)) return "no change";
  if (more >= 200) return `${Math.round(after / before)}x as fast`;
  return more > 0 ? `+${more}%` : "no change";
};

function raceRow(name, fps, most, slow) {
  return `
    <div class="race__row">
      <p><b>${safe(name)}</b><span>${roundFps(fps)} FPS</span></p>
      <div class="race__track"><div class="race__fill${slow ? " race__fill--slow" : ""}" style="width:${Math.max(1, fps / most * 100)}%"></div></div>
    </div>`;
}

function drawUpgradePage() {
  const rig = currentRig();
  const game = findGame(state.game);
  $("up-game").value = game.id;
  $("up-setting").value = String(state.setting);
  $("up-res").value = String(state.res);
  $("new-gpu").value = upgrade.gpu;
  $("new-cpu").value = upgrade.cpu;
  $("new-ram").value = String(upgrade.ram);

  if (!rigReady(rig)) {
    const words = `<p>Run the test or pick your parts first, and I'll find out.</p>`;
    $("bottleneck").innerHTML = $("ideas").innerHTML = $("swap").innerHTML = words;
    return;
  }

  // Who is slower, the CPU or the GPU?
  const now = fpsWith(rig, {}, game);
  const most = Math.max(now.gpuFps, now.cpuFps);
  const ratio = now.gpuFps / now.cpuFps;
  let verdict;
  if (now.limit === "cap") verdict = `Nothing! ${game.name} stops at ${game.cap} FPS, and this computer can reach that.`;
  else if (now.limit === "vram") verdict = `The VRAM. This game would like about ${Math.ceil(now.vramNeed)} GB here. Turning the settings down helps a lot.`;
  else if (now.limit === "ram") verdict = `The RAM. ${game.name} likes at least ${game.ram} GB.`;
  else if (ratio > 0.85 && ratio < 1.18) verdict = "Nothing really. The CPU and GPU are a great match in this game.";
  else if (ratio < 1) verdict = "The GPU. The CPU could go faster, but it has to wait for the GPU to finish painting.";
  else verdict = "The CPU. The GPU could go faster, but it has to wait for the CPU to say what to draw.";
  $("bottleneck").innerHTML = `
    <p class="verdict">${safe(verdict)}</p>
    <div class="race">
      ${raceRow("The GPU could draw", now.gpuFps, most, now.gpuFps < now.cpuFps)}
      ${raceRow("The CPU could keep up with", now.cpuFps, most, now.cpuFps <= now.gpuFps)}
    </div>
    <p class="under">The shorter bar decides your FPS. For ${safe(game.name)} on ${SETTINGS[state.setting]} at ${RESOLUTIONS[state.res].name}, that's about ${roundFps(now.fps)}.</p>`;

  // Ideas: the next good step up for each part, best one first
  const ideas = [];
  const nextGpu = NEW_GPUS.find((part) => part.power >= rig.gpuPower * 1.4);
  const nextCpu = NEW_CPUS.find((part) => part.power >= rig.cpuPower * 1.25);
  const nextRam = [16, 32].find((size) => size > rig.ram);
  if (nextGpu) ideas.push({ name: nextGpu.name, part: "GPU", fps: fpsWith(rig, { gpuPower: nextGpu.power, vram: nextGpu.vram }, game).fps });
  if (nextCpu) ideas.push({ name: nextCpu.name, part: "CPU", fps: fpsWith(rig, { cpuPower: nextCpu.power }, game).fps });
  if (nextRam) ideas.push({ name: `${nextRam} GB of RAM`, part: "RAM", fps: fpsWith(rig, { ram: nextRam }, game).fps });
  ideas.sort((a, b) => b.fps - a.fps);
  $("ideas").innerHTML = ideas.length ? `<ul class="ideas">${ideas.map(({ name, part, fps }) => {
    const more = sayMore(now.fps, fps) === "no change" ? 0 : percentMore(now.fps, fps);
    return `<li>
      <div class="ideas__top"><b>New ${part}: ${safe(name)}</b><span class="ideas__gain">${sayMore(now.fps, fps)}</span></div>
      <p>${more > 0 ? `${roundFps(now.fps)} FPS goes up to about ${roundFps(fps)} in ${safe(game.name)}.` : "It wouldn't help in this game, so save your money!"}</p>
    </li>`;
  }).join("")}</ul>` : "<p>This computer already has the best parts there are. There's nothing left to upgrade!</p>";

  // Your own swap, before and after
  const changes = {};
  const newGpu = findGpu(upgrade.gpu), newCpu = findCpu(upgrade.cpu);
  if (newGpu) Object.assign(changes, { gpuPower: newGpu.power, vram: newGpu.vram });
  if (newCpu) changes.cpuPower = newCpu.power;
  if (upgrade.ram) changes.ram = upgrade.ram;
  if (!Object.keys(changes).length) {
    $("swap").innerHTML = "<p>Pick a new part to see the difference it makes.</p>";
    return;
  }
  const after = fpsWith(rig, changes, game);
  const more = sayMore(now.fps, after.fps) === "no change" ? 0 : percentMore(now.fps, after.fps);
  const result = more >= 200 ? `That's ${sayMore(now.fps, after.fps)}!` : more > 0 ? `That's ${more}% more FPS.` : more < 0 ? `That's ${-more}% less FPS, so it would be a downgrade!` : "That's about the same, so this swap wouldn't help here.";
  const top = Math.max(now.fps, after.fps);
  $("swap").innerHTML = `
    <div class="race">${raceRow("Now", now.fps, top, false)}${raceRow("After the swap", after.fps, top, true)}</div>
    <p class="verdict">${result}</p>`;
}

const upgradeBoxes = {
  "up-game": (value) => { state.game = value; remember("game"); },
  "up-setting": (value) => { state.setting = Number(value); remember("setting"); },
  "up-res": (value) => { state.res = Number(value); remember("res"); },
  "new-gpu": (value) => { upgrade.gpu = value; },
  "new-cpu": (value) => { upgrade.cpu = value; },
  "new-ram": (value) => { upgrade.ram = Number(value); },
};
for (const id in upgradeBoxes) {
  $(id).addEventListener("change", (event) => { upgradeBoxes[id](event.target.value); drawUpgradePage(); });
}


/* 2. SEE FPS -----------------------------------------------------
   Every ball rolls at the same speed. The only difference is how
   often it's allowed to move: a 30 FPS ball moves 30 times a second,
   in bigger jumps.                                                */

const viewer = { paused: false, time: 0, last: 0, running: false };

function setViewerFps(fps) {
  $("my-fps").value = Math.min(240, Math.max(1, fps));
  $("my-fps-words").textContent = $("my-fps").value + " FPS";
}

function drawBall(paint, x, y, size, turn) {
  paint.save();
  paint.translate(x, y);
  paint.rotate(turn);
  paint.fillStyle = "#f3f7ef";
  paint.beginPath();
  paint.arc(0, 0, size, 0, Math.PI * 2);
  paint.fill();
  paint.clip();
  // Black patches, like a football: one in the middle and five around the edge
  paint.fillStyle = "#16181a";
  const patch = (px, py, r, tilt) => {
    paint.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = tilt + i * Math.PI * 0.4;
      paint.lineTo(px + Math.cos(a) * r, py + Math.sin(a) * r);
    }
    paint.fill();
  };
  patch(0, 0, size * 0.38, -Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + i * Math.PI * 0.4;
    patch(Math.cos(a) * size * 0.98, Math.sin(a) * size * 0.98, size * 0.36, a + Math.PI);
  }
  paint.restore();
}

function drawViewer() {
  const canvas = $("viewer");
  const sharp = Math.min(2, window.devicePixelRatio || 1);
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (canvas.width !== Math.round(width * sharp) || canvas.height !== Math.round(height * sharp)) {
    canvas.width = Math.round(width * sharp);
    canvas.height = Math.round(height * sharp);
  }
  const paint = canvas.getContext("2d");
  paint.setTransform(sharp, 0, 0, sharp, 0, 0);

  const mine = Number($("my-fps").value);
  const lanes = [[30, "30 FPS"], [60, "60 FPS"], [120, "120 FPS"], [mine, `${mine} FPS, your pick`]];
  const laneHeight = height / lanes.length;
  const size = Math.min(30, laneHeight * 0.29);
  const speed = Number($("ball-speed").value) * 90;          // pixels per second
  const trip = width + size * 2;

  lanes.forEach(([fps, name], i) => {
    const top = i * laneHeight;
    paint.fillStyle = i % 2 ? "#0c5f47" : "#0a4f3b";
    paint.fillRect(0, top, width, laneHeight);
    // Only move when it's time for the next frame. That's the whole trick!
    const time = Math.floor(viewer.time * fps) / fps;
    const rolled = time * speed;
    drawBall(paint, (rolled % trip) - size, top + laneHeight * 0.64, size, rolled / size);
    paint.fillStyle = "#f3f7ef";
    paint.font = "700 17px 'Atkinson Hyperlegible', system-ui, sans-serif";
    paint.fillText(name, 14, top + 24);
  });
}

function rollBalls(now) {
  if (currentPage() !== "viewer") { viewer.running = false; return; }
  if (!viewer.paused) viewer.time += Math.min(0.1, (now - viewer.last) / 1000);
  viewer.last = now;
  drawViewer();
  requestAnimationFrame(rollBalls);
}

window.addEventListener("pageshown", async ({ detail }) => {
  if (detail !== "viewer") return;
  if (!viewer.running) {
    viewer.running = true;
    viewer.last = performance.now();
    requestAnimationFrame(rollBalls);
  }
  // Tell people when their screen can't show the faster balls properly
  if (!viewer.hz) viewer.hz = (state.results && state.results.screen && state.results.screen.hz) || (await testScreen()).hz;
  $("viewer-words").textContent = viewer.hz < 115
    ? `Watch how the 30 FPS ball jumps along while the others glide. Your screen is ${viewer.hz} Hz, so anything above ${viewer.hz} FPS looks the same on it.`
    : `Watch how the 30 FPS ball jumps along while the others glide. Your screen is ${viewer.hz} Hz, so you can see the difference between 60 and 120!`;
});

$("my-fps").addEventListener("input", (event) => setViewerFps(Number(event.target.value)));
$("viewer-pause").addEventListener("click", () => {
  viewer.paused = !viewer.paused;
  $("viewer-pause").textContent = viewer.paused ? "Play" : "Pause";
});
if (lessMotion.matches) { viewer.paused = true; $("viewer-pause").textContent = "Play"; }


/* 3. SCORE CODES -------------------------------------------------
   Seven scores squeezed into a short code. Each score is a number
   from 0 to 100 (7.3 becomes 73), and they're packed together like
   digits of one huge number. At the end comes a check number, so a
   typing mistake gets noticed.                                    */

const LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";     // no I, L, O or U: too easy to mix up
const CODE_PARTS = ["overall", "gpu", "cpu", "ram", "vram", "disk", "screen"];
const NO_SCORE = 127;
const CHECK = 2039n;                                    // a prime number, which makes it a good checker

function scoresOf(report) {
  const scores = { overall: report.overall };
  for (const part in PART_NAMES) scores[part] = report.parts[part].score;
  return scores;
}

function makeScoreCode(scores) {
  let big = 0n;
  for (const part of CODE_PARTS) {
    const score = scores[part];
    big = big * 128n + BigInt(score === null || score === undefined ? NO_SCORE : Math.round(score * 10));
  }
  big = big * 2048n + (big * 7n + 1234n) % CHECK;
  let letters = "";
  for (let i = 0; i < 12; i++) { letters = LETTERS[Number(big % 32n)] + letters; big /= 32n; }
  return "ST-" + letters.match(/.{4}/g).join("-");
}

// Returns the scores, or null if the code has a mistake in it
function readScoreCode(text) {
  const letters = text.toUpperCase().replace(/^\s*ST\b/, "").replace(/[\s-]/g, "")
    .replace(/O/g, "0").replace(/[IL]/g, "1");
  if (letters.length !== 12) return null;
  let big = 0n;
  for (const letter of letters) {
    const value = LETTERS.indexOf(letter);
    if (value < 0) return null;
    big = big * 32n + BigInt(value);
  }
  const check = big % 2048n;
  big /= 2048n;
  if (check !== (big * 7n + 1234n) % CHECK) return null;
  const scores = {};
  for (const part of [...CODE_PARTS].reverse()) {
    const value = Number(big % 128n);
    big /= 128n;
    if (value > 100 && value !== NO_SCORE) return null;
    scores[part] = value === NO_SCORE ? null : value / 10;
  }
  return big === 0n && scores.overall !== null ? scores : null;
}


/* 4. THE SCORE CARD PICTURE -------------------------------------- */

async function paintCard(report, code) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200; canvas.height = 630;
  const paint = canvas.getContext("2d");
  // Make sure the fonts have loaded, or the words come out in a boring one
  if (document.fonts) await Promise.all(["700 40px Tektur", "400 26px 'Atkinson Hyperlegible'"].map((font) => document.fonts.load(font).catch(() => {})));
  const big = (size) => `700 ${size}px Tektur, 'Trebuchet MS', sans-serif`;
  const words = (size, weight = 400) => `${weight} ${size}px 'Atkinson Hyperlegible', system-ui, sans-serif`;
  const box = (x, y, w, h, color) => { paint.fillStyle = color; paint.beginPath(); paint.roundRect(x, y, w, h, 10); paint.fill(); };
  const write = (text, x, y, font, color, align = "left", room = 9999) => {
    paint.font = font; paint.fillStyle = color; paint.textAlign = align;
    paint.fillText(text, x, y, room);
  };

  // The board, with copper lines behind everything
  paint.fillStyle = "#0b5540";
  paint.fillRect(0, 0, 1200, 630);
  paint.strokeStyle = "#146b50"; paint.lineWidth = 5;
  for (let i = 0; i < 6; i++) {
    paint.beginPath();
    paint.moveTo(0, 60 + i * 16); paint.lineTo(330 - i * 7, 60 + i * 16); paint.lineTo(560 - i * 7, 290 + i * 16); paint.lineTo(1200, 290 + i * 16);
    paint.stroke();
  }

  paint.strokeStyle = "#1f8a69"; paint.lineWidth = 8;
  paint.strokeRect(4, 4, 1192, 622);

  // The overall score, on a metal lid with gold pins
  box(50, 50, 430, 440, "#16181a");
  paint.fillStyle = "#f0bd4a";
  for (let i = 0; i < 24; i++) {
    const along = 78 + i * 16;
    paint.fillRect(along, 58, 8, 14); paint.fillRect(along, 468, 8, 14);
    paint.fillRect(58, along + 2, 14, 8); paint.fillRect(458, along + 2, 14, 8);
  }
  box(84, 84, 362, 372, "#ccd2d4");
  write(showScore(report.overall), 265, 268, big(160), "#15181a", "center");
  write("out of 10", 265, 316, words(30), "#3a4246", "center");
  write(rankOf(report.overall), 265, 390, big(38), "#15181a", "center", 340);

  // One row for each part
  Object.keys(PART_NAMES).forEach((part, i) => {
    const y = 50 + i * 74;
    const { score, title } = report.parts[part];
    box(520, y, 630, 64, "#16181a");
    write(PART_NAMES[part], 544, y + 42, big(26), "#f3f7ef");
    write(title || "not tested", 660, y + 42, words(24), "#b0b8bc", "left", 230);
    paint.fillStyle = "#453a1d"; paint.fillRect(905, y + 25, 150, 14);
    if (score !== null) { paint.fillStyle = "#f0bd4a"; paint.fillRect(905, y + 25, 15 * score, 14); }
    write(showScore(score), 1130, y + 43, big(30), "#f3f7ef", "right");
  });

  write("Spec Test", 50, 580, big(44), "#f3f7ef");
  write(code, 1150, 578, big(30), "#f0bd4a", "right");
  return canvas;
}


/* 5. PAST TESTS, AND BATTLING A FRIEND --------------------------- */

function addToHistory() {
  // On a tablet, typed-in parts belong to a different computer, so leave them out
  const report = makeReport(state.results, isTablet ? {} : myPicks());
  const list = store.get("history", []);
  list.unshift({ when: state.results.when, overall: report.overall });
  store.set("history", list.slice(0, 10));
}

let cardTurn = 0;
async function drawCardPage() {
  const { report } = state;
  $("card-empty").hidden = Boolean(report);
  $("card-full").hidden = !report;

  const history = store.get("history", []);
  $("history").innerHTML = history.length
    ? `<ul class="history">${history.map(({ when, overall }) => `<li><span>${new Date(when).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span><b>${showScore(overall)}</b></li>`).join("")}</ul>`
    : "<p>Your last 10 scores will show up here.</p>";
  drawBattle();
  if (!report) return;

  const code = makeScoreCode(scoresOf(report));
  $("my-code").textContent = code;
  const turn = ++cardTurn;
  const canvas = await paintCard(report, code);
  if (turn !== cardTurn) return;                    // a newer card is already being painted
  const picture = canvas.toDataURL("image/png");
  $("card-picture").src = picture;
  $("card-picture").alt = `Score card: ${showScore(report.overall)} out of 10, ${rankOf(report.overall)}`;
  // Some apps show this page inside a frame, where downloads are blocked
  const framed = window.self !== window.top;
  $("card-save").hidden = framed;
  $("card-save").href = picture;
  $("card-hint").textContent = framed || isTablet ? "You can also press and hold the picture to save it." : "";
}

$("card-copy").addEventListener("click", async () => {
  const button = $("card-copy");
  try {
    await navigator.clipboard.writeText($("my-code").textContent);
    button.textContent = "Copied!";
  } catch (error) {
    // Copying was blocked, so select the code to make it easy to copy by hand
    const range = document.createRange();
    range.selectNodeContents($("my-code"));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    button.textContent = "Selected, now copy it";
  }
  setTimeout(() => { button.textContent = "Copy my code"; }, 2500);
});

let friend = null;
$("friend-form").addEventListener("submit", (event) => {
  event.preventDefault();
  friend = readScoreCode($("friend-code").value);
  $("friend-oops").textContent = friend ? "" : "That code doesn't look right. Check it for typing mistakes. It should look like ST-1234-5678-9ABC.";
  drawBattle();
});

function drawBattle() {
  if (!friend) { $("battle").innerHTML = ""; return; }
  const mine = state.report ? scoresOf(state.report) : null;
  const names = { overall: "Overall", ...PART_NAMES };
  const rows = CODE_PARTS.map((part) => {
    // Compare the rounded scores, so 7.31 against 7.3 counts as a tie
    const a = mine && mine[part] !== null ? Math.round(mine[part] * 10) : null;
    const b = friend[part] !== null ? Math.round(friend[part] * 10) : null;
    const both = a !== null && b !== null;
    return `<tr><th scope="row">${names[part]}</th>
      <td class="${both && a > b ? "wins" : ""}">${showScore(a === null ? null : a / 10)}</td>
      <td class="${both && b > a ? "wins" : ""}">${showScore(b === null ? null : b / 10)}</td></tr>`;
  }).join("");
  $("battle").innerHTML = `<table class="battle"><thead><tr><th scope="col">Part</th><th scope="col">You</th><th scope="col">Friend</th></tr></thead><tbody>${rows}</tbody></table>
    ${mine ? "" : `<p class="under">Run the test to fill in your side.</p>`}`;
}


/* 6. START EVERYTHING -------------------------------------------- */

// The link home only makes sense on my website
if (window.self !== window.top) $("home-link").hidden = true;

updateReport();
showPage();
startMonitor();
