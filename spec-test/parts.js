/* =============================================================
   parts.js: the big list of computer parts
   -------------------------------------------------------------
   1. GPUs (graphics cards)
   2. CPUs (processors)
   3. Memory sizes and drive types
   4. Turning those lists into objects
   5. Working out a GPU from the name the browser gives us
   6. Finding a part from what you type

   POWER is how fast a part is for games, compared with one part:
     GPUs: an RTX 4060 is 100. A card with 200 is twice as fast.
     CPUs: a Ryzen 5 5600 is 100.
   The numbers are rounded averages based on lots of published
   reviews. Real cards change a bit from game to game!
   ============================================================= */


/* 1. GPUs -------------------------------------------------------
   Each line is: name | power | VRAM in GB
   To add a new card, copy a line and change it.                  */

const GPU_LIST = {
  "NVIDIA RTX 50": `
    RTX 5090|390|32
    RTX 5080|295|16
    RTX 5070 Ti|262|16
    RTX 5070|210|12
    RTX 5060 Ti 16GB|142|16
    RTX 5060 Ti 8GB|138|8
    RTX 5060|120|8
    RTX 5050|84|8`,
  "NVIDIA RTX 40": `
    RTX 4090|332|24
    RTX 4080 SUPER|268|16
    RTX 4080|262|16
    RTX 4070 Ti SUPER|228|16
    RTX 4070 Ti|208|12
    RTX 4070 SUPER|195|12
    RTX 4070|167|12
    RTX 4060 Ti|122|8
    RTX 4060 Ti 16GB|124|16
    RTX 4060|100|8`,
  "NVIDIA RTX 30": `
    RTX 3090 Ti|205|24
    RTX 3090|188|24
    RTX 3080 Ti|184|12
    RTX 3080|170|10
    RTX 3070 Ti|137|8
    RTX 3070|129|8
    RTX 3060 Ti|113|8
    RTX 3060|84|12
    RTX 3050 6GB|50|6
    RTX 3050|61|8`,
  "NVIDIA RTX 20": `
    RTX 2080 Ti|122|11
    RTX 2080 SUPER|107|8
    RTX 2080|101|8
    RTX 2070 SUPER|93|8
    RTX 2070|81|8
    RTX 2060 SUPER|78|8
    RTX 2060|68|6`,
  "NVIDIA GTX": `
    GTX 1660 Ti|57|6
    GTX 1660 SUPER|56|6
    GTX 1660|50|6
    GTX 1650 SUPER|44|4
    GTX 1650|31|4
    GTX 1630|19|4
    GTX 1080 Ti|84|11
    GTX 1080|63|8
    GTX 1070 Ti|58|8
    GTX 1070|52|8
    GTX 1060 3GB|34|3
    GTX 1060|38|6
    GTX 1050 Ti|22|4
    GTX 1050|17|2
    GT 1030|8|2
    GTX 980 Ti|50|6
    GTX 980|40|4
    GTX 970|34|4
    GTX 960|20|2
    GTX 950|16|2
    GTX 750 Ti|11|2`,
  "AMD Radeon RX 9000": `
    RX 9070 XT|244|16
    RX 9070|215|16
    RX 9070 GRE|180|12
    RX 9060 XT 16GB|142|16
    RX 9060 XT 8GB|134|8`,
  "AMD Radeon RX 7000": `
    RX 7900 XTX|272|24
    RX 7900 XT|232|20
    RX 7900 GRE|187|16
    RX 7800 XT|175|16
    RX 7700 XT|145|12
    RX 7600 XT|106|16
    RX 7600|98|8`,
  "AMD Radeon RX 6000": `
    RX 6950 XT|187|16
    RX 6900 XT|172|16
    RX 6800 XT|162|16
    RX 6800|138|16
    RX 6750 XT|112|12
    RX 6700 XT|106|12
    RX 6650 XT|91|8
    RX 6600 XT|88|8
    RX 6600|75|8
    RX 6500 XT|32|4
    RX 6400|24|4`,
  "AMD Radeon, older": `
    RX 5700 XT|84|8
    RX 5700|74|8
    RX 5600 XT|67|6
    RX 5500 XT|46|8
    RX Vega 64|59|8
    RX Vega 56|52|8
    RX 590|43|8
    RX 580|38|8
    RX 570|33|4
    RX 480|36|8
    RX 470|31|4
    RX 560|17|4
    RX 550|10|2`,
  "Intel Arc cards": `
    Arc B580|118|12
    Arc B570|100|10
    Arc A770|88|16
    Arc A750|82|8
    Arc A580|74|8
    Arc A380|28|6
    Arc A310|18|4`,
  "Laptop graphics cards": `
    RTX 5090 Laptop|210|24
    RTX 5080 Laptop|185|16
    RTX 5070 Ti Laptop|158|12
    RTX 5070 Laptop|122|8
    RTX 5060 Laptop|108|8
    RTX 5050 Laptop|82|8
    RTX 4090 Laptop|180|16
    RTX 4080 Laptop|155|12
    RTX 4070 Laptop|103|8
    RTX 4060 Laptop|88|8
    RTX 4050 Laptop|68|6
    RTX 3080 Ti Laptop|120|16
    RTX 3080 Laptop|108|8
    RTX 3070 Ti Laptop|100|8
    RTX 3070 Laptop|92|8
    RTX 3060 Laptop|72|6
    RTX 3050 Ti Laptop|44|4
    RTX 3050 Laptop|38|4
    RTX 2070 Laptop|66|8
    RTX 2060 Laptop|57|6
    GTX 1660 Ti Laptop|50|6
    GTX 1650 Ti Laptop|36|4
    GTX 1650 Laptop|29|4`,
  /* Graphics built into the processor. They have no VRAM of their own
     (that's what the 0 means): they borrow some of your RAM instead. */
  "Built-in graphics": `
    Radeon 8060S|78|0
    Radeon 8050S|62|0
    Radeon 890M|26|0
    Radeon 880M|23|0
    Radeon 780M|22|0
    Radeon 760M|17|0
    Radeon 680M|18|0
    Radeon 660M|12|0
    Radeon Vega 8|7|0
    Radeon Graphics|8|0
    Arc B390|40|0
    Arc 140V|24|0
    Arc 140T|24|0
    Arc Graphics|20|0
    Iris Xe Graphics|10|0
    Iris Plus Graphics|6|0
    UHD Graphics 770|6|0
    UHD Graphics 730|5|0
    UHD Graphics 630|4|0
    UHD Graphics 620|3.5|0
    UHD Graphics|4|0
    HD Graphics|2.5|0
    Steam Deck|14|0`,
  "Apple": `
    Apple M5|48|0
    Apple M4 Max|115|0
    Apple M4 Pro|62|0
    Apple M4|36|0
    Apple M3 Max|95|0
    Apple M3 Pro|46|0
    Apple M3|30|0
    Apple M2 Ultra|135|0
    Apple M2 Max|80|0
    Apple M2 Pro|45|0
    Apple M2|26|0
    Apple M1 Ultra|105|0
    Apple M1 Max|62|0
    Apple M1 Pro|37|0
    Apple M1|20|0
    iPad with A16 chip|14|0
    iPad with A14 chip|10|0`,
};


/* 2. CPUs -------------------------------------------------------
   Each line is: name | power | cores | threads
   Threads are how many jobs the processor can juggle at once.    */

const CPU_LIST = {
  "AMD Ryzen 9000": `
    Ryzen 7 9850X3D|190|8|16
    Ryzen 7 9800X3D|184|8|16
    Ryzen 9 9950X3D|182|16|32
    Ryzen 9 9950X|143|16|32
    Ryzen 9 9900X|140|12|24
    Ryzen 7 9700X|142|8|16
    Ryzen 5 9600X|137|6|12`,
  "AMD Ryzen 7000 and 8000": `
    Ryzen 7 7800X3D|165|8|16
    Ryzen 9 7950X3D|163|16|32
    Ryzen 5 7600X3D|150|6|12
    Ryzen 9 7950X|138|16|32
    Ryzen 7 7700X|136|8|16
    Ryzen 7 7700|133|8|16
    Ryzen 5 7600X|132|6|12
    Ryzen 5 7600|129|6|12
    Ryzen 5 7500F|126|6|12
    Ryzen 7 8700G|107|8|16
    Ryzen 5 8600G|100|6|12`,
  "AMD Ryzen 5000": `
    Ryzen 7 5800X3D|136|8|16
    Ryzen 7 5700X3D|127|8|16
    Ryzen 9 5950X|111|16|32
    Ryzen 9 5900X|110|12|24
    Ryzen 7 5800X|108|8|16
    Ryzen 7 5700X|105|8|16
    Ryzen 5 5600X|102|6|12
    Ryzen 5 5600|100|6|12
    Ryzen 7 5700G|92|8|16
    Ryzen 5 5600G|88|6|12
    Ryzen 5 5500|84|6|12`,
  "AMD Ryzen, older": `
    Ryzen 9 3900X|85|12|24
    Ryzen 7 3700X|82|8|16
    Ryzen 5 3600|79|6|12
    Ryzen 3 3100|66|4|8
    Ryzen 7 2700X|69|8|16
    Ryzen 5 2600|62|6|12
    Ryzen 7 1700|56|8|16
    Ryzen 5 1600|54|6|12`,
  "Intel Core Ultra 200": `
    Core Ultra 9 285K|138|24|24
    Core Ultra 7 265K|136|20|20
    Core Ultra 5 245K|127|14|14`,
  "Intel Core 12th to 14th gen": `
    Core i9-14900K|149|24|32
    Core i7-14700K|148|20|28
    Core i5-14600K|138|14|20
    Core i5-14400F|110|10|16
    Core i3-14100F|96|4|8
    Core i9-13900K|147|24|32
    Core i7-13700K|144|16|24
    Core i5-13600K|135|14|20
    Core i5-13400F|108|10|16
    Core i3-13100F|94|4|8
    Core i9-12900K|131|16|24
    Core i7-12700K|127|12|20
    Core i5-12600K|120|10|16
    Core i5-12400F|103|6|12
    Core i3-12100F|90|4|8`,
  "Intel Core, older": `
    Core i7-11700K|101|8|16
    Core i5-11400F|90|6|12
    Core i9-10900K|104|10|20
    Core i7-10700K|99|8|16
    Core i5-10400F|82|6|12
    Core i3-10100F|74|4|8
    Core i9-9900K|92|8|16
    Core i7-9700K|88|8|8
    Core i5-9400F|72|6|6
    Core i7-8700K|84|6|12
    Core i5-8400|70|6|6
    Core i7-7700K|72|4|8
    Core i5-7600K|58|4|4
    Core i7-6700K|68|4|8
    Core i5-6500|48|4|4
    Core i7-4790K|60|4|8
    Core i7-3770K|48|4|8
    Core i7-2600K|42|4|8`,
  "Laptop, AMD": `
    Ryzen 9 9955HX3D|152|16|32
    Ryzen 9 9955HX|130|16|32
    Ryzen 9 7945HX|122|16|32
    Ryzen AI 9 HX 370|106|12|24
    Ryzen 7 8845HS|100|8|16
    Ryzen 7 7840HS|100|8|16
    Ryzen 7 7735HS|88|8|16
    Ryzen 5 7535HS|82|6|12
    Ryzen 7 5800H|90|8|16
    Ryzen 5 5600H|84|6|12
    Ryzen 5 5500U|58|6|12
    Ryzen 5 4600H|72|6|12
    Ryzen 3 3200U|30|2|4
    Steam Deck chip|50|4|8`,
  "Laptop, Intel": `
    Core Ultra 9 275HX|132|24|24
    Core Ultra 7 258V|98|8|8
    Core Ultra 7 155H|100|16|22
    Core Ultra 5 125H|94|14|18
    Core i9-14900HX|132|24|32
    Core i7-13650HX|112|14|20
    Core i7-13620H|104|10|16
    Core i5-13420H|90|8|12
    Core i7-12700H|108|14|20
    Core i5-12450H|88|8|12
    Core i7-11800H|94|8|16
    Core i5-11400H|82|6|12
    Core i7-10750H|74|6|12
    Core i7-9750H|70|6|12
    Core i7-8750H|66|6|12
    Core i7-1355U|74|10|12
    Core i5-1335U|70|10|12
    Core i5-1235U|66|10|12
    Core i7-1165G7|68|4|8
    Core i5-1135G7|62|4|8
    Core i5-10210U|48|4|8
    Core i5-8250U|42|4|8
    Intel N100|32|4|4
    Celeron N4020|14|2|2`,
  "Apple": `
    Apple M5|146|10|10
    Apple M4 Pro or Max|142|14|14
    Apple M4|130|10|10
    Apple M3|112|8|8
    Apple M2|100|8|8
    Apple M1|90|8|8
    iPad with A16 chip|85|5|5
    iPad with A14 chip|72|6|6`,
};


/* 3. MEMORY AND DRIVES ----------------------------------------- */

const RAM_SIZES = [4, 8, 12, 16, 24, 32, 48, 64, 96, 128];

// Drives. The speeds are what each kind usually gets, and the scores
// match what the SSD test would give a drive like that.
const DRIVES = [
  { id: "nvme", name: "NVMe SSD (M.2)", speed: "often 3,000 MB a second or more", score: 8.8 },
  { id: "sata", name: "SATA SSD", speed: "about 550 MB a second", score: 6.4 },
  { id: "hdd", name: "Hard drive (HDD)", speed: "about 150 MB a second", score: 2.6 },
];

// Screens you can pick when you type in your parts
const SCREEN_SIZES = [
  { name: "720p", w: 1280, h: 720 }, { name: "768p", w: 1366, h: 768 },
  { name: "1080p", w: 1920, h: 1080 }, { name: "1200p", w: 1920, h: 1200 },
  { name: "1440p", w: 2560, h: 1440 }, { name: "1600p", w: 2560, h: 1600 },
  { name: "4K", w: 3840, h: 2160 }, { name: "8K", w: 7680, h: 4320 },
];
const SCREEN_SPEEDS = [60, 75, 90, 100, 120, 144, 165, 180, 240, 280, 360, 480];

// Ready-made computers for the buttons on the Game FPS page
const EXAMPLE_PCS = [
  { name: "School laptop",  cpu: "Core i5-1135G7", gpu: "Iris Xe Graphics", ram: 8 },
  { name: "Starter PC",     cpu: "Ryzen 5 5600",   gpu: "RTX 3060",         ram: 16 },
  { name: "Mid-range PC",   cpu: "Ryzen 5 7600",   gpu: "RTX 5060 Ti 16GB", ram: 32 },
  { name: "Dream PC",       cpu: "Ryzen 7 9850X3D", gpu: "RTX 5090",        ram: 64 },
];


/* 4. LISTS INTO OBJECTS -----------------------------------------
   "RTX 4060|100|8" becomes { name: "RTX 4060", power: 100, vram: 8, ... } */

function readPartList(list, makePart) {
  const parts = [];
  for (const group in list) {
    for (const line of list[group].trim().split("\n")) {
      parts.push({ group, ...makePart(line.trim().split("|")) });
    }
  }
  return parts;
}

const GPUS = readPartList(GPU_LIST, ([name, power, vram]) => ({
  name, power: Number(power), vram: Number(vram),
}));

const CPUS = readPartList(CPU_LIST, ([name, power, cores, threads]) => ({
  name, power: Number(power), cores: Number(cores), threads: Number(threads),
}));

const findGpu = (name) => GPUS.find((gpu) => gpu.name === name) || null;
const findCpu = (name) => CPUS.find((cpu) => cpu.name === name) || null;

// Graphics built into the processor (or an Apple chip) can't be swapped
const isBuiltIn = (gpu) => gpu.group === "Built-in graphics" || gpu.group === "Apple";


/* 5. WHICH GPU IS THIS? -----------------------------------------
   Browsers describe the GPU in long, messy ways, like:
     ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 (0x00002882) Direct3D11 vs_5_0 ps_5_0, D3D11)
   We look for every name on our list inside that text, and keep the
   LONGEST one that fits. (Otherwise "RTX 4060" would win when the
   card is really an "RTX 4060 Ti".)                              */

// Turns a name into a pattern: spaces are optional, and the next
// character can't be a digit ("RX 550" must not match "RX 5500").
function namePattern(name) {
  const words = name
    .replace(/ (\d+)GB$/, "")
    .replace(/^Radeon Vega/, "Vega")
    .replace("RX Vega", "Vega")
    .split(" ");
  return new RegExp("(^|[^0-9a-z])" + words.join("\\s*") + "(?![0-9])", "i");
}

/* Answers one of these:
     { kind: "found", gpu }     we know exactly which GPU it is
     { kind: "software" }       the browser is drawing WITHOUT the GPU
     { kind: "hidden", hint }   the browser won't tell us             */
function matchGpu(rawName) {
  const raw = String(rawName || "").replace(/\((R|TM)\)/gi, "").replace(/\s+/g, " ");
  if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(raw)) return { kind: "software" };
  // Firefox says things like "GeForce GTX 980, or similar" on purpose
  if (/or similar/i.test(raw)) return { kind: "hidden", hint: "" };
  // The Steam Deck's chip has its own odd names
  if (/custom gpu 0405|vangogh/i.test(raw)) return { kind: "found", gpu: findGpu("Steam Deck") };

  const isLaptop = /laptop|max-q|mobile/i.test(raw);
  let best = null;
  for (const gpu of GPUS) {
    if (gpu.name.startsWith("iPad")) continue;
    // "RTX 4060 Laptop" is matched as "RTX 4060" plus the word laptop
    const laptopCard = gpu.group === "Laptop graphics cards";
    if (laptopCard && !isLaptop) continue;
    const plainName = gpu.name.replace(/ Laptop$/, "");
    if (!namePattern(plainName).test(raw)) continue;

    // Longer names win. A laptop card beats the desktop card on a laptop,
    // and a matching memory size ("16GB") beats one that isn't mentioned.
    let points = plainName.length * 10;
    if (laptopCard) points += 60;
    const size = gpu.name.match(/(\d+)GB$/);
    if (size) points += new RegExp(size[1] + "\\s*GB", "i").test(raw) ? 4 : -50;
    if (!best || points > best.points) best = { gpu, points };
  }
  if (best) return { kind: "found", gpu: best.gpu };

  const plain = raw.replace(/^ANGLE \(|\)$/g, "").trim();
  return { kind: "hidden", hint: /apple gpu/i.test(raw) ? "an Apple chip" : plain.slice(0, 60) };
}


/* 6. FINDING A PART FROM WHAT YOU TYPE --------------------------
   "nvidia rtx4060 ti", "4060ti" and "RTX 4060 Ti" should all work. So
   we chop what you typed into pieces, ignore words that don't help,
   and look for parts with every piece in their name.              */

const EXTRA_WORDS = /^(nvidia|geforce|amd|radeon|intel|graphics|card|gpu|cpu|processor|with|the|gen|\d+th)$/;

function searchParts(parts, typed) {
  const pieces = typed.toLowerCase()
    .replace(/\((r|tm)\)|\d+-core|@.*/g, " ")          // Task Manager says "Intel(R) Core(TM) i5-12400F @ 2.5GHz"
    .replace(/([a-z])(\d{3,})/g, "$1 $2")              // rtx4060 -> rtx 4060
    .replace(/(\d{3,})(ti|super|xtx|xt|gre)/g, "$1 $2")  // 4060ti -> 4060 ti
    .split(/[^a-z0-9]+/)
    .filter((piece) => piece && !EXTRA_WORDS.test(piece));
  const squash = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!pieces.length) {
    // Only words like "radeon" were typed, so look for those instead
    const word = squash(typed);
    return word ? parts.filter((part) => squash(part.group + part.name).includes(word)) : [];
  }
  const fits = (part) => pieces.every((piece) => squash(part.name).includes(piece));
  const found = parts.filter(fits);
  // "RTX 4060 8GB" isn't in my list with its memory size, so try again without it
  const noMemory = typed.replace(/\d+\s*gb/i, "");
  if (!found.length && noMemory !== typed) return searchParts(parts, noMemory);
  // Best match first: names with your exact words in them, then the plainest name.
  // Ties stay in list order, which is newest first.
  const words = (part) => part.name.toLowerCase().split(/[^a-z0-9]+/);
  const exact = (part) => pieces.filter((piece) => words(part).includes(piece)).length;
  return found.sort((a, b) => exact(b) - exact(a) || words(a).length - words(b).length);
}
