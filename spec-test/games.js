/* =============================================================
   games.js: the games, and the FPS guesser
   -------------------------------------------------------------
   1. Settings and resolutions
   2. The games
   3. estimateFps(): the guess itself
   4. Making guesses better with FPS you really got
   5. Words for how an FPS feels

   HOW THE GUESS WORKS
   To draw one frame, the CPU and the GPU each have a job. The CPU
   works out what's happening (where's the ball?), and the GPU paints
   it. Whichever one is slower decides your FPS. So we guess both, and
   the smaller number wins. That slower part is the "bottleneck".
   ============================================================= */


/* 1. SETTINGS AND RESOLUTIONS ---------------------------------- */

const SETTINGS = ["Low", "Medium", "High", "Max"];

// "memory" is how much more VRAM a game wants at that resolution
const RESOLUTIONS = [
  { name: "720p",  w: 1280, h: 720,  memory: 0.85 },
  { name: "1080p", w: 1920, h: 1080, memory: 1 },
  { name: "1440p", w: 2560, h: 1440, memory: 1.12 },
  { name: "4K",    w: 3840, h: 2160, memory: 1.4 },
  { name: "8K",    w: 7680, h: 4320, memory: 2.4 },
];
const PIXELS_1080P = 1920 * 1080;


/* 2. THE GAMES --------------------------------------------------
   gpu:   FPS an RTX 4060 can draw at 1080p on [Low, Medium, High, Max]
   cpu:   FPS a Ryzen 5 5600 can keep up with on [Low, Medium, High, Max]
   fixed: the part of the GPU's work that stays the same at every
          resolution (0.5 means half of it)
   vram:  GB of VRAM the game likes at 1080p, for each setting
   ram:   GB of RAM the game likes
   cap:   the game's own FPS limit, if it has one
   up:    true if the game has upscaling (DLSS or FSR)
   mac:   true if the game comes out for Mac

   The numbers are rounded from published tests and FPS databases.
   Games get updates, so change them if you find better ones!      */

const GAMES = [
  {
    id: "minecraft", name: "Minecraft", note: "Java Edition. Max means seeing really far.",
    gpu: [900, 650, 480, 330], cpu: [420, 330, 240, 150], fixed: 0.5,
    vram: [1, 1, 1.5, 2], ram: 8, mac: true,
  },
  {
    id: "minecraft-shaders", name: "Minecraft + shaders", note: "Shaders add shadows, shiny water and sunbeams.",
    gpu: [300, 220, 160, 90], cpu: [250, 220, 170, 130], fixed: 0.25,
    vram: [2, 3, 3, 4], ram: 12, mac: true,
  },
  {
    id: "roblox", name: "Roblox", note: "Every Roblox game is different, so this is a typical one. It stops at 240 FPS.",
    gpu: [900, 700, 480, 330], cpu: [300, 260, 220, 180], fixed: 0.5,
    vram: [1, 1, 2, 2], ram: 8, cap: 240, mac: true,
  },
  {
    id: "fortnite", name: "Fortnite", note: "Max is called Epic in the game.",
    gpu: [330, 180, 136, 92], cpu: [300, 230, 190, 150], fixed: 0.48,
    vram: [3, 4, 6, 7], ram: 16, up: true, mac: false,
  },
  {
    id: "rocket-league", name: "Rocket League", note: "",
    gpu: [700, 600, 500, 400], cpu: [420, 390, 350, 310], fixed: 0.35,
    vram: [1, 2, 2, 3], ram: 8, mac: false,
  },
  {
    id: "ea-fc", name: "EA Sports FC 26", note: "Matches only. Replays and goal scenes can run slower.",
    gpu: [235, 185, 139, 107], cpu: [260, 240, 220, 200], fixed: 0.33,
    vram: [3, 4, 5, 6], ram: 12, mac: false,
  },
  {
    id: "forza-5", name: "Forza Horizon 5", note: "",
    gpu: [230, 170, 130, 95], cpu: [190, 170, 150, 135], fixed: 0.35,
    vram: [4, 5, 6.5, 8], ram: 16, up: true, mac: false,
  },
  {
    id: "forza-6", name: "Forza Horizon 6", note: "Really likes 12 GB of VRAM or more on Max.",
    gpu: [135, 110, 85, 58], cpu: [130, 120, 110, 95], fixed: 0.4,
    vram: [6, 7, 8, 10], ram: 16, up: true, mac: false,
  },
  {
    id: "valorant", name: "Valorant", note: "Mostly uses the CPU.",
    gpu: [1100, 950, 800, 650], cpu: [480, 430, 390, 350], fixed: 0.45,
    vram: [1, 2, 2, 3], ram: 8, mac: false,
  },
  {
    id: "marvel-rivals", name: "Marvel Rivals", note: "",
    gpu: [174, 135, 103, 79], cpu: [150, 140, 130, 115], fixed: 0.5,
    vram: [5, 6, 7, 8], ram: 16, up: true, mac: false,
  },
  {
    id: "overwatch", name: "Overwatch", note: "Max is called Epic in the game.",
    gpu: [480, 350, 220, 165], cpu: [380, 330, 290, 250], fixed: 0.52,
    vram: [3, 4, 5, 6], ram: 8, cap: 600, up: true, mac: false,
  },
  {
    id: "apex", name: "Apex Legends", note: "It stops at 300 FPS.",
    gpu: [300, 250, 200, 165], cpu: [260, 240, 220, 200], fixed: 0.45,
    vram: [2, 4, 6, 8], ram: 8, cap: 300, mac: false,
  },
  {
    id: "spider-man", name: "Spider-Man Remastered", note: "With ray tracing turned off.",
    gpu: [210, 180, 149, 105], cpu: [140, 130, 118, 105], fixed: 0.48,
    vram: [4, 5, 6, 8], ram: 16, up: true, mac: false,
  },
  {
    id: "hogwarts", name: "Hogwarts Legacy", note: "With ray tracing turned off.",
    gpu: [150, 110, 76, 63], cpu: [100, 92, 82, 74], fixed: 0.4,
    vram: [5, 6, 7, 8], ram: 16, up: true, mac: false,
  },
];

const findGame = (id) => GAMES.find((game) => game.id === id) || GAMES[0];


/* 3. THE GUESS --------------------------------------------------
   rig is { gpuPower, cpuPower, vram, ram }. A vram of 0 means the
   graphics are built in, so they borrow from the RAM.
   setting is 0 to 3, and res is 0 to 4.                          */

function estimateFps(rig, game, setting, res, upscaling = false) {
  const screen = RESOLUTIONS[res];

  // Upscaling draws a smaller picture and stretches it cleverly:
  // about 44% of the pixels, plus a little work to do the stretching.
  const upscaled = upscaling && game.up;
  const pixels = (screen.w * screen.h / PIXELS_1080P) * (upscaled ? 0.5 : 1);

  // GPU: more pixels means more painting, except for the "fixed" part
  let gpuFps = game.gpu[setting] * (rig.gpuPower / 100) / (game.fixed + (1 - game.fixed) * pixels);

  // Not enough VRAM: the GPU keeps swapping things in and out, which is slow
  const vramNeed = game.vram[setting] * screen.memory * (upscaled ? 0.9 : 1);
  const vramHave = rig.vram || Math.min(rig.ram / 2, 16);
  const vramShort = vramHave < vramNeed;
  if (vramShort) gpuFps *= Math.pow(vramHave / vramNeed, 1.2);

  // CPU: the same work at every resolution
  let cpuFps = game.cpu[setting] * (rig.cpuPower / 100);

  // Not enough RAM slows the whole computer down
  const ramShort = rig.ram < game.ram;
  if (ramShort) cpuFps *= Math.max(0.4, Math.pow(rig.ram / game.ram, 0.6));

  // The slower one decides. When they're nearly equal they get in each
  // other's way a bit, so this blend dips a little below the smaller one.
  let fps = Math.pow(Math.pow(gpuFps, -6) + Math.pow(cpuFps, -6), -1 / 6);

  let limit = gpuFps < cpuFps ? (vramShort ? "vram" : "gpu") : (ramShort ? "ram" : "cpu");
  if (game.cap && fps > game.cap) {
    fps = game.cap;
    limit = "cap";
  }
  return { fps, gpuFps, cpuFps, limit, vramNeed, vramHave };
}

/* A guess like 143.7 looks more exact than it is, so round it.
   Big numbers are rounded to the nearest 5.                      */
function roundFps(fps) {
  if (fps >= 100) return Math.round(fps / 5) * 5;
  return Math.max(1, Math.round(fps));
}


/* 4. LEARNING FROM REAL FPS --------------------------------------
   When you type in the FPS you really got, we compare it with the
   guess. If you got 20% more, that game's other guesses go up 20%.
   Other games move halfway, because they might be different.
   realFps looks like { "fortnite:2:1": 140 } (game:setting:res)   */

const realKey = (game, setting, res) => `${game.id}:${setting}:${res}`;

function learnFrom(rig, realFps, game, upscaling) {
  const sameGame = [];
  const otherGames = [];
  for (const key in realFps) {
    const [id, setting, res] = key.split(":");
    const other = GAMES.find((one) => one.id === id);
    if (!other) continue;
    const guess = estimateFps(rig, other, Number(setting), Number(res), upscaling).fps;
    const ratio = Math.min(3, Math.max(0.33, realFps[key] / guess));
    (other === game ? sameGame : otherGames).push(ratio);
  }
  // The "geometric" average is the fair way to average ratios
  const average = (list) => Math.exp(list.reduce((sum, ratio) => sum + Math.log(ratio), 0) / list.length);
  if (sameGame.length) return average(sameGame);
  if (otherGames.length) return Math.sqrt(average(otherGames));
  return 1;
}


/* 5. HOW DOES IT FEEL? ------------------------------------------ */

function feelOf(fps) {
  if (fps < 30) return { id: "laggy", word: "laggy", say: "It would feel laggy" };
  if (fps < 60) return { id: "okay", word: "okay", say: "You can play, but it won't feel super smooth" };
  if (fps < 120) return { id: "smooth", word: "smooth", say: "It would feel smooth" };
  return { id: "super", word: "super", say: "It would feel super smooth" };
}
