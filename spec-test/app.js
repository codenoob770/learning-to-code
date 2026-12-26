/* =============================================================
   app.js: the buttons, the report card and the FPS page
   -------------------------------------------------------------
   1. Little helpers
   2. Remembering things
   3. Switching pages
   4. The monitor (Chip City)
   5. Running the test
   6. Typing in your parts
   7. The report card
   8. Which computer are we talking about?
   9. The Game FPS page
   ============================================================= */


/* 1. LITTLE HELPERS --------------------------------------------- */

const $ = (id) => document.getElementById(id);

// Makes text safe to put inside HTML, so < and > can't become real tags
const safe = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const oneDecimal = (number) => (Math.round(number * 10) / 10).toFixed(1);
const showScore = (score) => (score === null ? "?" : score >= 9.95 ? "10" : oneDecimal(score));
// Is this a phone or tablet? (iPads pretend to be Macs, but Macs don't have touch screens)
const isTablet = /iPad|iPhone|Android/i.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isMac = !isTablet && /Macintosh/.test(navigator.userAgent);

const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");


/* 2. REMEMBERING THINGS -----------------------------------------
   Saved in this browser only. If saving is blocked, the site still
   works, it just forgets everything when you close it.            */

const store = {
  get(key, instead) {
    try { return JSON.parse(localStorage.getItem("specTest." + key)) ?? instead; } catch (error) { return instead; }
  },
  set(key, value) {
    try { localStorage.setItem("specTest." + key, JSON.stringify(value)); } catch (error) { /* that's okay */ }
  },
};

const NO_PARTS = { gpu: "", cpu: "", ram: 0, drive: "", size: "", hz: 0 };

const state = {
  results: store.get("results", null),       // the last test
  report: null,                              // the scores worked out from it
  rig: store.get("rig", "any"),              // "mine" or "any"
  mine: { ...NO_PARTS, ...store.get("mine", {}) },   // parts you typed in for your computer
  source: store.get("source", "test"),       // did you last use the test, or type in your parts?
  any: store.get("any", { gpu: EXAMPLE_PCS[2].gpu, cpu: EXAMPLE_PCS[2].cpu, ram: EXAMPLE_PCS[2].ram }),
  game: store.get("game", "fortnite"),
  setting: store.get("setting", 2),          // High
  res: store.get("res", 1),                  // 1080p
  upscale: store.get("upscale", false),
  real: store.get("real", {}),               // FPS you typed in, for each computer
};
const remember = (...keys) => keys.forEach((key) => store.set(key, state[key]));


/* 3. SWITCHING PAGES --------------------------------------------
   The part of the address after # says which page to show.        */

const PAGES = ["test", "fps", "upgrade", "viewer", "card"];
const currentPage = () => (PAGES.includes(location.hash.slice(1)) ? location.hash.slice(1) : "test");

function showPage() {
  const page = currentPage();
  for (const section of document.querySelectorAll("[data-page]")) section.hidden = section.dataset.page !== page;
  for (const tab of document.querySelectorAll("[data-tab]")) {
    if (tab.dataset.tab === page) {
      tab.setAttribute("aria-current", "page");
      // Slide the tab into view on small screens
      const tabs = tab.parentElement;
      tabs.scrollLeft = tab.offsetLeft - (tabs.clientWidth - tab.offsetWidth) / 2;
    } else tab.removeAttribute("aria-current");
  }
  // The parts picker belongs to two pages, so it lives outside both
  $("rig").hidden = page !== "fps" && page !== "upgrade";
  drawPage();
  window.dispatchEvent(new CustomEvent("pageshown", { detail: page }));
}

function drawPage() {
  const page = currentPage();
  if (page === "test") drawTestPage();
  if (page === "fps" || page === "upgrade") drawRig();
  if (page === "fps") drawFpsPage();
  if (page === "upgrade") drawUpgradePage();       // in extras.js
  if (page === "card") drawCardPage();             // in extras.js
}

window.addEventListener("hashchange", () => {
  // "Skip to content" also uses a #, but it isn't a page
  if (location.hash === "#main") return;
  showPage();
  window.scrollTo(0, 0);
});


/* 4. THE MONITOR ------------------------------------------------- */

let gpu = null;
let testing = false;
let cityIsReady = false;
let cityMs = 0;             // how long one picture takes to draw
let monitorOnScreen = true;

function paintMonitor(time, level) {
  if (!gpu || gpu.lost || !cityIsReady) return;
  const start = performance.now();
  drawCity(gpu, time, level);
  waitForGpu(gpu);
  cityMs = performance.now() - start;
}

async function startMonitor() {
  try {
    gpu = startGpu($("city"));
    if (!gpu) throw new Error("no 3D");
    await cityReady(gpu);
    cityIsReady = true;
    $("city-words").hidden = true;
    paintMonitor(6, 2);
    paintMonitor(6, 2);     // the first picture is always slow, so time the second one
  } catch (error) {
    if (!gpu || gpu.lost) gpu = null;
    $("city-words").hidden = false;
    $("city-words").textContent = "This browser can't show 3D, so I'll skip the GPU test.";
    return;
  }

  // Keep flying over the city, but only if it's easy for this computer
  let last = 0;
  const fly = (now) => {
    requestAnimationFrame(fly);
    const resting = testing || lessMotion.matches || cityMs > 14 || !monitorOnScreen || currentPage() !== "test";
    if (resting || now - last < 32) return;       // about 30 FPS is plenty
    last = now;
    try { paintMonitor(6 + now / 1000 * 0.6, 2); } catch (error) { cityMs = 999; }
  };
  requestAnimationFrame(fly);
}

if ("IntersectionObserver" in window) {
  const monitorWatcher = new IntersectionObserver(([entry]) => { monitorOnScreen = entry.isIntersecting; });
  monitorWatcher.observe($("city"));
}


/* 5. RUNNING THE TEST ------------------------------------------- */

function onStep(part, words, howFar, level) {
  $("progress-fill").style.width = howFar * 100 + "%";
  $("progress-words").textContent = words;
  for (const box of document.querySelectorAll("[data-part]")) box.classList.toggle("is-testing", box.dataset.part === part);
  // Show the quality setting being tested (unless this GPU finds it hard)
  if (level !== undefined && cityMs < 250) {
    try { paintMonitor(6 + howFar * 30, level); } catch (error) { /* the test itself will notice */ }
  }
}

$("start").addEventListener("click", async () => {
  if (testing) return;
  testing = true;
  $("start").disabled = true;
  $("start").textContent = "Testing";
  $("progress").hidden = false;
  $("tip").textContent = "Stay on this page until it's done.";
  for (const score of document.querySelectorAll("[data-score]")) score.textContent = "?";

  try {
    // If the GPU crashed last time, try to start it again
    if (gpu && gpu.lost) gpu = null;
    state.results = await runEveryTest(gpu, onStep);
    remember("results");
    addToHistory();                                // in extras.js
    state.rig = "mine";
    state.source = "test";
    remember("rig", "source");
  } finally {
    testing = false;
    for (const box of document.querySelectorAll(".is-testing")) box.classList.remove("is-testing");
    $("progress").hidden = true;
    $("start").disabled = false;
    updateReport();
    drawPage();
  }
  $("overall").scrollIntoView({ block: "nearest", behavior: lessMotion.matches ? "auto" : "smooth" });
});


/* 6. TYPING IN YOUR PARTS ---------------------------------------
   Parts you type in can be scored without any test. If you ran the
   test too, both get used together: the test says how fast things
   are, and you say what they're called.

   Tablets are different. If you type "RTX 4060" on an iPad, you must
   mean some other computer, so the iPad's own test is left out.   */

const usingTyped = () => !(isTablet && state.source === "test");
const testNow = () => (isTablet && state.source === "typed" ? null : state.results);

const hasParts = (parts) => Object.values(parts).some(Boolean);

function myPicks() {
  if (!usingTyped()) return {};
  const { gpu: gpuName, cpu, ram, drive, size, hz } = state.mine;
  return {
    gpu: findGpu(gpuName), cpu: findCpu(cpu), ram, hz,
    drive: DRIVES.find((one) => one.id === drive) || null,
    size: SCREEN_SIZES.find((one) => one.name === size) || null,
  };
}

const typedParts = {};          // what's chosen in the two search boxes

// A search box: type part of a name, then tap the right one
function makeFinder(kind, parts) {
  const input = $("type-" + kind), list = $("list-" + kind);
  let found = [], spot = 0;

  const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
  const choose = (part) => {
    typedParts[kind] = part.name;
    input.value = part.name;
    $("typed-oops").textContent = "";
    close();
  };
  const draw = () => {
    list.innerHTML = found.length
      ? found.map((part, i) => `<li role="option" id="${kind}-${i}" data-i="${i}" aria-selected="${i === spot}"><b>${safe(part.name)}</b><small>${safe(part.group)}</small></li>`).join("")
      : `<li class="finder__none">No match. Try just the number, like ${kind === "gpu" ? "4060" : "12400"}.</li>`;
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    if (!found.length) { input.removeAttribute("aria-activedescendant"); return; }
    input.setAttribute("aria-activedescendant", `${kind}-${spot}`);
    // Keep the gold one in view, by scrolling only the list and not the whole page
    const item = list.children[spot];
    list.scrollTop = Math.min(item.offsetTop - 4, Math.max(list.scrollTop, item.offsetTop + item.offsetHeight + 4 - list.clientHeight));
  };

  input.addEventListener("input", () => {
    typedParts[kind] = "";
    found = searchParts(parts, input.value).slice(0, 30);
    spot = 0;
    if (input.value.trim()) draw(); else close();
  });
  input.addEventListener("focus", () => input.select());
  input.addEventListener("keydown", (event) => {
    if (list.hidden) return;
    if (event.key === "Escape") close();
    if (!found.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      spot = (spot + (event.key === "ArrowDown" ? 1 : found.length - 1)) % found.length;
      draw();
    }
    if (event.key === "Enter") { event.preventDefault(); choose(found[spot]); }
  });
  // "pointerdown" on the list would take the focus away before the tap counts
  list.addEventListener("pointerdown", (event) => event.preventDefault());
  list.addEventListener("click", (event) => {
    const item = event.target.closest("[data-i]");
    if (item) choose(found[item.dataset.i]);
  });
  input.addEventListener("blur", () => {
    close();
    // Typed the whole name? Then there's no need to tap it
    const exact = found.find((part) => part.name.toLowerCase() === input.value.trim().toLowerCase());
    if (exact && !typedParts[kind]) choose(exact);
  });
}
makeFinder("gpu", GPUS);
makeFinder("cpu", CPUS);

const choices = (first, list) => `<option value="">${first}</option>` + list.map(([value, words]) => `<option value="${value}">${words}</option>`).join("");
$("type-ram").innerHTML = choices("Not sure", RAM_SIZES.map((size) => [size, `${size} GB`]));
$("type-drive").innerHTML = choices("Not sure", DRIVES.map((drive) => [drive.id, drive.name]));
$("type-size").innerHTML = choices("Not sure", SCREEN_SIZES.map((size) => [size.name, `${size.name} (${size.w} × ${size.h})`]));
$("type-hz").innerHTML = choices("Not sure", SCREEN_SPEEDS.map((hz) => [hz, `${hz} Hz`]));

function fillTypedForm() {
  for (const kind of ["gpu", "cpu"]) {
    typedParts[kind] = state.mine[kind];
    $("type-" + kind).value = state.mine[kind];
  }
  for (const kind of ["ram", "drive", "size", "hz"]) $("type-" + kind).value = state.mine[kind] || "";
}

function openTyped(focusOn = "gpu") {
  fillTypedForm();
  $("typed-oops").textContent = "";
  $("typed").hidden = false;
  $("type-parts").setAttribute("aria-expanded", "true");
  $("typed").scrollIntoView({ block: "start" });      // jump there, because typing would stop a slow scroll halfway
  $("type-" + focusOn).focus({ preventScroll: true });
}
function closeTyped() {
  $("typed").hidden = true;
  $("type-parts").setAttribute("aria-expanded", "false");
}

$("type-parts").addEventListener("click", () => {
  if (testing) return;
  if ($("typed").hidden) openTyped(); else closeTyped();
});
$("typed-clear").addEventListener("click", () => {
  state.mine = { ...NO_PARTS };
  if (isTablet) state.source = "test";
  remember("mine", "source");
  fillTypedForm();
  updateReport();
  drawTestPage();
  $("type-gpu").focus();
});
$("typed-form").addEventListener("submit", (event) => {
  event.preventDefault();
  // Something typed that doesn't match a real part? Say so instead of ignoring it
  for (const kind of ["gpu", "cpu"]) {
    const words = $("type-" + kind).value.trim();
    if (words && !typedParts[kind]) {
      $("typed-oops").textContent = `I don't know a ${kind.toUpperCase()} called "${words}". Type a bit of the name, then tap it in the list. If it isn't there, pick the closest one.`;
      $("type-" + kind).focus();
      return;
    }
  }
  const parts = {
    gpu: typedParts.gpu || "", cpu: typedParts.cpu || "",
    ram: Number($("type-ram").value), drive: $("type-drive").value,
    size: $("type-size").value, hz: Number($("type-hz").value),
  };
  if (!hasParts(parts)) {
    $("typed-oops").textContent = "Fill in at least one part first.";
    return;
  }
  state.mine = parts;
  state.source = "typed";
  state.rig = "mine";
  remember("mine", "source", "rig");
  updateReport();
  closeTyped();
  drawTestPage();
  window.scrollTo({ top: 0, behavior: lessMotion.matches ? "auto" : "smooth" });
});


/* 7. THE REPORT CARD -------------------------------------------- */

const PART_NAMES = { cpu: "CPU", gpu: "GPU", ram: "RAM", vram: "VRAM", disk: "SSD", screen: "Screen" };

function updateReport() {
  const results = testNow();
  state.report = results || (usingTyped() && hasParts(state.mine)) ? makeReport(results, myPicks()) : null;
}

const RANK_WORDS = {
  "Spaceship": "Wow. There's almost nothing this computer can't play.",
  "Beast mode": "This is a seriously fast computer.",
  "Game ready": "Ready for big games on nice settings.",
  "Weekend gamer": "Good for lots of games, if you pick the settings carefully.",
  "Solid starter": "Fine for lighter games, like Minecraft and Roblox.",
  "Homework helper": "Great for school and videos. Stick to simple games.",
  "Pocket calculator": "Every programmer had a computer like this once!",
};

function drawTestPage() {
  const { report } = state;
  $("hello").hidden = Boolean(report);
  $("overall").hidden = !report;
  $("report").hidden = !report;
  $("type-parts").textContent = hasParts(state.mine) ? "Change my parts" : "Type in my parts";
  if (!testing) $("start").textContent = testNow() ? "Test again" : "Start the test";
  if (!report || testing) return;

  const rank = rankOf(report.overall);
  $("overall-number").textContent = showScore(report.overall);
  $("overall-rank").textContent = rank;
  $("overall-words").textContent = RANK_WORDS[rank];
  $("tip").textContent = report.fromTest ? "Tap a part to see how it did."
    : "This score comes from the parts you typed in. To see real speeds, run the test on that computer.";

  for (const part in PART_NAMES) {
    const { score, title } = report.parts[part];
    document.querySelector(`[data-score="${part}"]`).textContent = showScore(score);
    document.querySelector(`[data-title="${part}"]`).textContent = title || (part === "vram" ? "needs your GPU" : report.fromTest ? "couldn't test this" : "not typed in");
  }

  drawWarnings(report);
  $("report-parts").innerHTML = Object.keys(PART_NAMES).map((part) => {
    const { title, lines, score, problem } = report.parts[part];
    const rows = lines.map((line) => `
      <li>
        <div class="lines__top"><b>${line.name}</b><span>${safe(line.value)}</span></div>
        ${line.score === null ? "" : `
          <div class="meter">
            <div class="meter__track"><div class="meter__fill" style="width:${line.score * 10}%"></div></div>
            <b>${showScore(line.score)}</b>
          </div>`}
        <p class="lines__about">${safe(line.about)}</p>
      </li>`).join("");
    const typeBox = { vram: "gpu", screen: "size", disk: "drive" }[part] || part;
    const fix = part !== "vram" || !report.gpu;
    const verb = usingTyped() && (state.mine[typeBox] || (part === "screen" && state.mine.hz)) ? "Change" : "Type in";
    const partWord = { vram: "GPU", screen: "screen" }[part] || PART_NAMES[part];
    return `
      <article class="chip report__part" id="part-${part}">
        <div class="report__head">
          <div><h3>${PART_NAMES[part]}</h3><p>${safe(title)}</p></div>
          <p class="report__score">${showScore(score)}<small>/10</small></p>
        </div>
        ${problem ? `<p class="report__problem">${safe(problem)}</p>` : ""}
        ${rows ? `<ul class="lines">${rows}</ul>` : ""}
        ${fix ? `<button class="plain-button" type="button" data-type="${typeBox}">${verb} my ${partWord}</button>` : ""}
      </article>`;
  }).join("");
}

// Things that can make the scores come out too low
function drawWarnings(report) {
  const warnings = [];
  if (report.match.kind === "software") {
    warnings.push("Your browser isn't using your GPU, so the GPU score isn't fair. Look for \"hardware acceleration\" in your browser's settings and turn it on, then test again.");
  }
  if (report.fromTest && state.results.onBattery) {
    warnings.push("Your laptop was running on its battery. Lots of laptops slow down to save power, so plug it in and try again.");
  }
  $("warnings").innerHTML = warnings.map((words) => `<p class="warning">${safe(words)}</p>`).join("");
}

// Every button in the report is about YOUR computer, so switch to it
$("report").addEventListener("click", (event) => {
  if (event.target.closest("a")) { state.rig = "mine"; remember("rig"); }
  const button = event.target.closest("[data-type]");
  if (button) openTyped(button.dataset.type);
});

// Tapping a part on the motherboard jumps to its report
for (const box of document.querySelectorAll("[data-part]")) {
  box.addEventListener("click", () => {
    if (testing) return;
    const target = state.report ? $("part-" + box.dataset.part) : $("learn");
    target.scrollIntoView({ block: "start", behavior: lessMotion.matches ? "auto" : "smooth" });
  });
}


/* 8. WHICH COMPUTER? --------------------------------------------
   "My computer" uses your test results, and you can fix any part it
   got wrong. "Any PC" lets you build whatever you like.           */

const isMine = () => state.rig === "mine";
const picksNow = () => (isMine() && !usingTyped() ? NO_PARTS : state[state.rig]);

// Changing a part on the Games page counts as typing it in
function changePart(kind, value) {
  if (isMine()) { state.source = "typed"; remember("source"); }
  state[state.rig][kind] = value;
  rigChanged();
}

function currentRig() {
  const picks = picksNow();
  const results = isMine() ? testNow() : null;
  const tested = results ? powerFromTests(results) : {};
  const found = isMine() && state.report && state.report.match.kind === "found" ? state.report.match.gpu : null;
  const gpuPart = findGpu(picks.gpu) || found;
  const cpuPart = findCpu(picks.cpu);
  const seenRam = results && results.ram ? results.ram.amount : 0;
  return {
    gpuPart, cpuPart,
    gpuPower: gpuPart ? gpuPart.power : tested.gpuPower || 0,
    cpuPower: cpuPart ? cpuPart.power : tested.cpuPower || 0,
    vram: gpuPart ? gpuPart.vram : 0,
    ram: picks.ram || seenRam || 16,
    ramGuessed: !picks.ram && !seenRam,
  };
}
const rigReady = (rig) => rig.gpuPower > 0 && rig.cpuPower > 0;

// Builds the choices in a drop-down list, sorted into groups
function partChoices(parts, firstChoice) {
  const groups = {};
  for (const part of parts) (groups[part.group] ||= []).push(part);
  return `<option value="">${safe(firstChoice)}</option>` + Object.keys(groups).map((group) =>
    `<optgroup label="${safe(group)}">${groups[group].map((part) => `<option>${safe(part.name)}</option>`).join("")}</optgroup>`).join("");
}
const ramChoices = (firstChoice) =>
  `<option value="0">${firstChoice}</option>` + RAM_SIZES.map((size) => `<option value="${size}">${size} GB</option>`).join("");

function drawRig() {
  $("rig-title").textContent = currentPage() === "fps" ? "How much FPS will I get?" : "What should I upgrade?";
  const picks = picksNow();
  const { report } = state;
  const results = testNow();
  for (const button of document.querySelectorAll("[data-rig]")) button.setAttribute("aria-pressed", String(button.dataset.rig === state.rig));

  let gpuFirst = "Pick a GPU", cpuFirst = "Pick a CPU", ramFirst = "Pick a size";
  if (isMine() && results) {
    if (results.gpu && report.match.kind !== "software") gpuFirst = report.match.kind === "found" ? `${report.match.gpu.name} (found)` : "Use my test speed";
    if (results.cpu) cpuFirst = "Use my test speed";
    if (results.ram && results.ram.amount) ramFirst = `About ${results.ram.amount} GB`;
  }
  $("pick-gpu").innerHTML = partChoices(GPUS, gpuFirst);
  $("pick-cpu").innerHTML = partChoices(CPUS, cpuFirst);
  $("pick-ram").innerHTML = ramChoices(ramFirst);
  $("pick-gpu").value = picks.gpu;
  $("pick-cpu").value = picks.cpu;
  $("pick-ram").value = String(picks.ram);

  $("examples").hidden = isMine();
  $("examples").innerHTML = EXAMPLE_PCS.map((pc, i) => {
    const chosen = pc.gpu === picks.gpu && pc.cpu === picks.cpu && pc.ram === picks.ram;
    return `<button class="pill" type="button" data-example="${i}" aria-pressed="${chosen}">${pc.name}</button>`;
  }).join("");

  const rig = currentRig();
  const notes = [];
  if (isMine() && !results && !rigReady(rig)) notes.push("Run the test first, or tell me your parts here.");
  else if (isMine() && report && report.match.kind === "software" && !picks.gpu) notes.push("Your browser isn't using your GPU, so pick your real one to see your FPS.");
  else if (isMine() && results && !rig.gpuPart) notes.push("Your browser hides your GPU's name, so I'm using your test speed. Pick your real GPU for a better guess.");
  if (isMine() && isTablet && results) notes.push("These are PC games, and most of them don't run on tablets. This shows what a PC as fast as this would get.");
  if (rigReady(rig) && rig.ramGuessed) notes.push("I'm guessing 16 GB of RAM.");
  $("rig-note").textContent = notes.join(" ");
}

function rigChanged() {
  remember("rig", "mine", "any");
  updateReport();
  drawPage();
}

for (const button of document.querySelectorAll("[data-rig]")) {
  button.addEventListener("click", () => { state.rig = button.dataset.rig; rigChanged(); });
}
$("examples").addEventListener("click", (event) => {
  const button = event.target.closest("[data-example]");
  if (!button) return;
  const { gpu: gpuName, cpu, ram } = EXAMPLE_PCS[button.dataset.example];
  state.any = { gpu: gpuName, cpu, ram };
  rigChanged();
});
$("pick-gpu").addEventListener("change", (event) => changePart("gpu", event.target.value));
$("pick-cpu").addEventListener("change", (event) => changePart("cpu", event.target.value));
$("pick-ram").addEventListener("change", (event) => changePart("ram", Number(event.target.value)));


/* 9. THE GAME FPS PAGE ------------------------------------------ */

// FPS you typed in belongs to one computer, so each set of parts gets its own list
const rigKey = () => { const { gpu: gpuName, cpu, ram } = picksNow(); return [state.rig, gpuName, cpu, ram].join("|"); };
const realNow = () => state.real[rigKey()] || {};

// Chip City isn't a guess: it's what the test really measured
const CITY = { id: "chip-city", name: "Chip City", note: "My own 3D test scene. These are real FPS from your test, not guesses!" };
const cityResults = () => {
  const results = isMine() ? testNow() : null;
  return results && results.gpu && results.gpu.city.length === SETTINGS.length && results.gpu.city[SETTINGS.length - 1].length === RESOLUTIONS.length
    ? results.gpu.city : null;
};

const gameNow = () => (state.game === CITY.id && cityResults() ? CITY : findGame(state.game));

/* The number to show in one box. It's either real FPS or a guess.  */
function fpsFor(rig, game, setting, res) {
  if (game === CITY) {
    const { fps } = cityResults()[setting][res];
    return { fps, shown: roundFps(fps), real: true };
  }
  const guess = estimateFps(rig, game, setting, res, state.upscale);
  const typed = realNow()[realKey(game, setting, res)];
  if (typed) return { ...guess, fps: typed, shown: typed, real: true, typed: true };
  let fps = guess.fps * learnFrom(rig, realNow(), game, state.upscale);
  if (game.cap) fps = Math.min(game.cap, fps);
  return { ...guess, fps, shown: roundFps(fps), real: false };
}

function drawFpsPage() {
  const game = gameNow();
  const rig = currentRig();
  const ready = game === CITY || rigReady(rig);

  const games = cityResults() ? [CITY, ...GAMES] : GAMES;
  $("games").innerHTML = games.map((one) =>
    `<button class="pill" type="button" data-game="${one.id}" aria-pressed="${one === game}">${safe(one.name)}</button>`).join("");

  $("game-name").textContent = game.name;
  const notOnMac = isMine() && testNow() && isMac && game.mac === false ? " This game doesn't come out for Mac, so this is what a PC this fast would get." : "";
  $("game-note").textContent = (game.note || "") + notOnMac;
  $("upscale-box").hidden = !game.up;
  $("upscale").checked = state.upscale;

  $("fps-grid").innerHTML = `
    <caption class="visually-hidden">${safe(game.name)}: FPS for every setting and resolution</caption>
    <colgroup><col><col span="${RESOLUTIONS.length}"></colgroup>
    <thead><tr><td></td>${RESOLUTIONS.map((res) => `<th scope="col">${res.name}</th>`).join("")}</tr></thead>
    <tbody>${SETTINGS.map((setting, s) => `
      <tr><th scope="row">${setting}</th>${RESOLUTIONS.map((res, r) => {
        if (!ready) return `<td><span class="cell"><b>?</b></span></td>`;
        const { shown, fps } = fpsFor(rig, game, s, r);
        const feel = feelOf(fps);
        const chosen = s === state.setting && r === state.res;
        return `<td><button class="cell feel--${feel.id}" type="button" data-setting="${s}" data-res="${r}" aria-pressed="${chosen}"
          aria-label="${setting}, ${res.name}: ${shown} FPS, ${feel.word}"><b>${shown > 999 ? "999+" : shown}</b><span>${feel.word}</span></button></td>`;
      }).join("")}</tr>`).join("")}
    </tbody>`;

  drawDetail(rig, game, ready);
  drawAllGames(rig);
}

const LIMIT_WORDS = {
  gpu: () => "Your GPU is the slower part here. Lower settings or a lower resolution would help.",
  cpu: () => "Your CPU is the slower part here, so lowering the resolution won't help much.",
  vram: ({ vramNeed, vramHave }) => `It would like about ${Math.ceil(vramNeed)} GB of VRAM, and you have ${oneDecimal(vramHave).replace(".0", "")} GB. That slows it down.`,
  ram: () => "There isn't enough RAM for this game, so the whole computer slows down.",
  cap: (result, game) => `The game itself stops at ${game.cap} FPS.`,
};

function drawDetail(rig, game, ready) {
  const box = $("fps-detail");
  if (!ready) {
    box.innerHTML = `<h3>Which computer is it?</h3>
      <p>Run the test, or tell me your GPU and CPU above. You can also switch to "Any PC" and build your dream computer.</p>
      <a class="gold-button" href="#test">Go to the test</a>`;
    return;
  }
  const { setting, res } = state;
  const result = fpsFor(rig, game, setting, res);
  const feel = feelOf(result.fps);
  const hz = isMine() && state.report ? state.report.hz : 0;
  const words = [`${feel.say}.`];
  if (result.limit && !result.typed) words.push(LIMIT_WORDS[result.limit](result, game));
  if (hz && result.fps > hz * 1.1) words.push(`Your screen is ${hz} Hz, so you'd only see ${hz} of those frames each second.`);
  if (game === CITY && !cityResults()[setting][res].whole) words.push("This one was so slow that I timed part of the picture and worked out the rest.");

  box.innerHTML = `
    <h3>${SETTINGS[setting]} settings, ${RESOLUTIONS[res].name}</h3>
    <p class="big-fps">${result.shown.toLocaleString("en-US")} <small>FPS, ${result.typed ? "typed in by you" : result.real ? "really measured" : "my guess"}</small></p>
    <p>${words.map(safe).join(" ")}</p>
    <button class="plain-button" type="button" id="see-it">See what ${result.shown} FPS looks like</button>
    ${game === CITY ? "" : `
      <form class="real" id="real-form">
        <label for="real-fps">Got a real number? Type the FPS you get</label>
        <div class="real__row">
          <input type="number" id="real-fps" inputmode="numeric" min="1" max="2000" value="${result.typed ? result.shown : ""}">
          <button class="gold-button" type="submit">Save</button>
        </div>
        ${Object.keys(realNow()).length ? `<button class="plain-button" type="button" id="real-clear">Forget my real numbers</button>` : ""}
      </form>`}`;

  $("see-it").addEventListener("click", () => { setViewerFps(result.shown); location.hash = "#viewer"; });
  if (game === CITY) return;
  $("real-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const typed = Math.round(Number($("real-fps").value));
    const list = { ...realNow() };
    if (typed > 0 && typed <= 2000) list[realKey(game, setting, res)] = typed;
    else delete list[realKey(game, setting, res)];
    state.real[rigKey()] = list;
    remember("real");
    drawFpsPage();
  });
  if ($("real-clear")) $("real-clear").addEventListener("click", () => {
    delete state.real[rigKey()];
    remember("real");
    drawFpsPage();
  });
}

function drawAllGames(rig) {
  const { setting, res } = state;
  $("all-games-title").textContent = `Every game on ${SETTINGS[setting]} at ${RESOLUTIONS[res].name}`;
  $("all-games-title").hidden = $("all-games").hidden = !rigReady(rig);
  if (!rigReady(rig)) return;
  const list = GAMES.map((game) => ({ game, ...fpsFor(rig, game, setting, res) })).sort((a, b) => b.fps - a.fps);
  const most = list[0].fps;
  $("all-games").innerHTML = list.map(({ game, fps, shown }) => {
    const feel = feelOf(fps);
    return `
      <div class="bar">
        <button class="bar__name" type="button" data-game="${game.id}">${safe(game.name)}</button>
        <div class="bar__line"><div class="bar__fill feel--${feel.id}" style="width:${fps / most * 72}%"></div><span><b>${shown}</b> ${feel.word}</span></div>
      </div>`;
  }).join("");
}

function pickGame(event) {
  const button = event.target.closest("[data-game]");
  if (!button) return;
  state.game = button.dataset.game;
  remember("game");
  drawFpsPage();
  // The buttons were just drawn again, so put the keyboard focus back
  document.querySelector(`#games [data-game="${state.game}"]`).focus({ preventScroll: event.currentTarget === $("games") });
}
$("games").addEventListener("click", pickGame);
$("all-games").addEventListener("click", pickGame);

$("fps-grid").addEventListener("click", (event) => {
  const cell = event.target.closest("[data-setting]");
  if (!cell) return;
  state.setting = Number(cell.dataset.setting);
  state.res = Number(cell.dataset.res);
  remember("setting", "res");
  drawFpsPage();
  $("fps-grid").querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
});
$("upscale").addEventListener("change", (event) => {
  state.upscale = event.target.checked;
  remember("upscale");
  drawFpsPage();
});
