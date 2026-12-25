// The pet's brain: what it does, when it does it, and how it reacts to you.
(async () => {
  const { clamp, stepToward, slide, pickWeighted, throwSpeed } = logic;
  const $ = (id) => document.getElementById(id);
  const canvas = $('pet');
  const bubble = $('bubble');
  const menu = $('menu');
  const random = (low, high) => low + Math.random() * (high - low);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  let { name, settings } = await desktop.start();
  const cursor = { x: -999, y: -999, stillFor: 0 };
  const pet = { x: innerWidth * 0.7, y: innerHeight * 0.7, vx: 0, vy: 0, mode: 'idle', time: 0, data: {}, tilt: 0, lift: 0 };
  let pose = {};
  let ball = null;
  let snack = null;
  let dragging = false;
  let lastMagnet = 0;

  const petWidth = () => SPRITE.width * settings.size;
  const petHeight = () => SPRITE.height * settings.size;
  const walls = () => ({ left: petWidth() / 2, right: innerWidth - petWidth() / 2, top: petHeight(), bottom: innerHeight - 4 });
  const somewhere = () => ({ x: random(walls().left, walls().right), y: random(walls().top, walls().bottom) });
  const place = (element, x, y) => { element.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; };

  // ---- Sounds, made from simple beeps ----
  let audio;
  function beep(...notes) {
    if (!settings.sound) return;
    audio ??= new AudioContext();
    notes.forEach((pitch, i) => {
      const start = audio.currentTime + i * 0.09;
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.type = 'square';
      tone.frequency.value = pitch;
      volume.gain.setValueAtTime(0.035, start);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
      tone.connect(volume).connect(audio.destination);
      tone.start(start);
      tone.stop(start + 0.13);
    });
  }

  // ---- Little things on the screen ----
  function add(className, text, parent = $('things')) {
    const element = document.createElement('div');
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  }

  function sparkle(text, x = pet.x + random(-30, 30), y = pet.y - petHeight()) {
    const bit = add('bit', text);
    place(bit, x, y);
    bit.addEventListener('animationend', () => bit.remove());
  }

  let bubbleTimer;
  function say(line, seconds = 2.6) {
    bubble.textContent = line;
    bubble.hidden = false;
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => { bubble.hidden = true; }, seconds * 1000);
  }

  // Lets you drag something with the mouse. onDrop gets the speed it was thrown at.
  function draggable(element, { onStart, onMove, onDrop, onClick }) {
    element.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || event.target.closest('button')) return;
      element.setPointerCapture(event.pointerId);
      const from = { x: event.clientX, y: event.clientY };
      const samples = [];
      let moved = false;
      dragging = true;
      const move = (e) => {
        if (!moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 6) return;
        if (!moved) { moved = true; onStart?.(from); }
        samples.push({ x: e.clientX, y: e.clientY, time: performance.now() });
        if (samples.length > 20) samples.shift();
        onMove(e.clientX, e.clientY, e);
      };
      const end = () => {
        element.removeEventListener('pointermove', move);
        element.removeEventListener('lostpointercapture', end);
        dragging = false;
        if (moved) onDrop?.(throwSpeed(samples, performance.now())); else onClick?.();
      };
      element.addEventListener('pointermove', move);
      element.addEventListener('lostpointercapture', end); // also happens after you let go
    });
  }

  function makeNote() {
    const notes = document.querySelectorAll('.note');
    if (notes.length >= 5) notes[0].remove(); // never bury the screen in paper
    const note = add('note hit', '');
    if (Math.random() < 0.4) {
      const drawing = document.createElement('canvas');
      drawing.width = drawing.height = 10;
      const ctx = drawing.getContext('2d');
      pick(DRAWINGS).forEach((row, y) => [...row].forEach((letter, x) => {
        if (letter === '.') return;
        ctx.fillStyle = PAINTS[letter];
        ctx.fillRect(x, y, 1, 1);
      }));
      note.append(drawing, pick(WORDS.drawingTitles));
    } else {
      note.append(pick(WORDS.notes));
    }
    note.style.whiteSpace = 'pre-line';
    const close = document.createElement('button');
    close.textContent = '✕';
    close.addEventListener('click', () => note.remove());
    note.append(close);
    const side = pet.x > innerWidth / 2 ? -1 : 1;
    const spot = { x: clamp(pet.x + side * (petWidth() / 2 + 110) - 100, 0, innerWidth - 200), y: clamp(pet.y - 150, 0, innerHeight - note.offsetHeight) };
    place(note, spot.x, spot.y);
    let grab;
    draggable(note, {
      onStart: (from) => { grab = { x: from.x - spot.x, y: from.y - spot.y }; },
      onMove: (x, y) => { spot.x = x - grab.x; spot.y = y - grab.y; place(note, spot.x, spot.y); },
    });
  }

  function throwBall(vx = random(-500, 500), vy = random(-400, 100)) {
    if (!ball) {
      ball = { x: clamp(pet.x + random(-250, 250), 30, innerWidth - 30), y: clamp(pet.y + random(-150, 80), 30, innerHeight - 30), spin: 0, element: add('thing ball hit', '⚽') };
      draggable(ball.element, {
        onStart: () => { ball.held = true; },
        onMove: (x, y) => { ball.x = x; ball.y = y; },
        onDrop: (speed) => { ball.held = false; Object.assign(ball, speed); if (free()) go('ball'); },
      });
    }
    Object.assign(ball, { vx, vy, quiet: 0 });
  }

  function dropSnack() {
    snack?.element.remove();
    snack = { x: clamp(pet.x + random(-260, 260), 40, innerWidth - 40), y: clamp(pet.y + random(-160, 160), walls().top, innerHeight - 10), element: add('thing', pick(['🍪', '🍕', '🍩', '🍎', '🔋', '🍓'])) };
    place(snack.element, snack.x - 15, snack.y - 30);
  }

  function paintPrint() {
    const print = add('print', '', $('floor'));
    print.style.background = pet.data.color;
    print.style.width = `${settings.size * 3}px`;
    print.style.height = `${settings.size * 2}px`;
    pet.data.foot = -(pet.data.foot ?? 1);
    place(print, pet.x + pet.data.foot * settings.size * 3.5 - settings.size, pet.y - settings.size);
    print.addEventListener('animationend', () => print.remove());
  }

  // ---- What the pet can be doing. "tick" runs on every frame. ----
  const walkPose = (speed) => ({ step: (pet.time * speed / 45) % 1, bob: (pet.time * speed / 45) % 0.5 < 0.25 });
  const lookAt = (x) => (Math.abs(x - pet.x) < 25 ? 0 : Math.sign(x - pet.x));
  function moveTo(target, speed, dt) {
    Object.assign(pose, walkPose(speed), { look: lookAt(target.x) });
    return stepToward(pet, target.x, target.y, speed * dt);
  }

  const MODES = {
    idle: {
      start: (data) => { data.wait ??= random(1.5, 4.5); },
      tick: (dt, data) => {
        const near = Math.hypot(cursor.x - pet.x, cursor.y - pet.y) < 450;
        pose = { look: near ? lookAt(cursor.x) : 0, eyes: pet.time % 3.2 > 3.05 ? 'closed' : 'open', bob: pet.time % 1.2 < 0.6 };
        if (pet.time > data.wait) decide();
      },
    },
    walk: {
      start: (data) => { data.to ??= somewhere(); },
      tick: (dt, data) => { if (moveTo(data.to, data.speed ?? 85, dt)) { if (data.then) go(data.then); else go('idle'); } },
    },
    love: {
      start: () => { say(pick(WORDS.love)); beep(660, 880); for (let i = 0; i < 4; i++) setTimeout(sparkle, i * 130, '❤️'); },
      tick: () => { pose = { eyes: 'happy', arms: 'up', bob: pet.time % 0.3 < 0.15 }; if (pet.time > 1.6) go('idle'); },
    },
    wave: {
      start: (data) => { say(data.line ?? pick(WORDS.bored)); beep(520, 700); },
      tick: () => { pose = { eyes: 'happy', arms: 'wave', lit: pet.time % 0.5 < 0.25 }; if (pet.time > 2.2) go('idle'); },
    },
    held: {
      start: () => { say(pick(WORDS.held)); beep(440, 660, 880); canvas.classList.add('held'); },
      tick: () => { pose = { eyes: 'wide', arms: 'up', step: (pet.time * 4) % 1 }; pet.tilt = Math.sin(pet.time * 9) * 9; },
      stop: () => canvas.classList.remove('held'),
    },
    flung: {
      tick: (dt) => {
        const speed = slide(pet, dt, walls(), 1.6);
        pet.tilt += pet.vx * dt * 0.9;
        pose = { eyes: 'wide', arms: 'up' };
        if (speed < 45) go(pet.data.fast ? 'dizzy' : 'idle');
      },
    },
    dizzy: {
      start: () => { say(pick(WORDS.dizzy)); beep(500, 400, 300); for (let i = 0; i < 3; i++) setTimeout(sparkle, i * 350, '💫'); },
      tick: () => { pose = { eyes: 'dizzy' }; pet.tilt = Math.sin(pet.time * 5) * 8; if (pet.time > 2.4) go('idle'); },
    },
    snack: {
      start: () => { if (!snack) dropSnack(); beep(700); },
      tick: (dt, data) => {
        if (!snack) return go('idle');
        if (!data.eating) {
          if (moveTo({ x: snack.x, y: snack.y + 2 }, 210, dt)) data.eating = pet.time;
          return undefined;
        }
        const chewing = pet.time - data.eating;
        pose = { eyes: 'happy', arms: 'front', bob: chewing % 0.25 < 0.12 };
        snack.element.style.opacity = String(1 - chewing / 1.8);
        if (Math.floor(chewing / 0.35) !== data.bites) { data.bites = Math.floor(chewing / 0.35); beep(random(180, 260)); }
        if (chewing > 1.8) { snack.element.remove(); snack = null; go('wave', { line: pick(WORDS.yum) }); }
        return undefined;
      },
    },
    ball: {
      start: (data) => { if (!ball) throwBall(); data.kicks = 0; },
      tick: (dt, data) => {
        if (!ball || pet.time > 30) return go('idle');
        if (ball.held) { pose = { eyes: 'wide', look: lookAt(ball.x), bob: pet.time % 0.3 < 0.15 }; return undefined; }
        const target = { x: clamp(ball.x, walls().left, walls().right), y: clamp(ball.y + 18, walls().top, walls().bottom) };
        if (!moveTo(target, 240, dt) && Math.hypot(target.x - pet.x, target.y - pet.y) > 26) return undefined;
        if (pet.time < (data.nextKick ?? 0)) return undefined;
        // Kicks it roughly toward the middle, so the game stays on the screen.
        const angle = Math.atan2(innerHeight / 2 - ball.y, innerWidth / 2 - ball.x) + random(-1.1, 1.1);
        const power = random(500, 950);
        throwBall(Math.cos(angle) * power, Math.sin(angle) * power);
        beep(300, 600);
        data.nextKick = pet.time + 0.6;
        data.kicks += 1;
        if (data.kicks >= 5) go('wave', { line: pick(WORDS.goal) });
        return undefined;
      },
    },
    dance: {
      start: () => { sparkle('🎵'); },
      tick: (dt, data) => {
        const beat = Math.floor(pet.time / 0.28);
        pose = { eyes: 'happy', arms: beat % 2 ? 'up' : 'wave', look: beat % 4 < 2 ? -1 : 1, step: beat % 2 ? 0.2 : 0.7, bob: beat % 2 === 0, lit: beat % 2 === 0 };
        pet.tilt = beat % 2 ? 7 : -7;
        pet.lift = beat % 4 === 3 ? 14 : 0;
        if (beat !== data.beat) { data.beat = beat; beep([392, 494, 587, 494, 440, 523, 659, 523][beat % 8]); if (beat % 4 === 0) sparkle(pick(['🎵', '🎶', '✨'])); }
        if (pet.time > 5.5) go('idle');
      },
    },
    nap: {
      tick: (dt, data) => {
        pose = { eyes: 'closed', bob: pet.time % 3 < 1.5 };
        pet.tilt = 12;
        if (Math.floor(pet.time / 1.6) !== data.puff) { data.puff = Math.floor(pet.time / 1.6); sparkle('💤'); }
        if (pet.time > 35) go('wave', { line: pick(WORDS.wake) });
      },
    },
    code: {
      start: (data) => { say(pick(WORDS.code)); data.laptop = add('thing front', '💻', document.body); },
      tick: (dt, data) => {
        place(data.laptop, pet.x - 20, pet.y - settings.size * 7);
        pose = { eyes: 'open', arms: 'front', look: Math.floor(pet.time * 2) % 3 - 1, bob: pet.time % 0.2 < 0.1 };
        if (Math.floor(pet.time / 0.5) !== data.key) { data.key = Math.floor(pet.time / 0.5); sparkle(pick(['{ }', '</>', '01', ';', '#', 'if', '++'])); beep(random(800, 1100)); }
        if (pet.time > 8) go('idle');
      },
      stop: (data) => data.laptop.remove(),
    },
    note: {
      start: () => beep(300, 320, 300, 320, 300, 320),
      tick: () => { pose = { eyes: 'wide', arms: 'front', bob: pet.time % 0.12 < 0.06, lit: true }; if (pet.time > 1.1) { makeNote(); go('wave', { line: 'I printed something!' }); } },
    },
    paint: {
      start: (data) => { say(pick(WORDS.paint)); data.color = pick(['#ff5d73', '#19c3b2', '#6a5cff', '#ffc93c', '#4aa8ff']); data.stops = [somewhere(), somewhere(), somewhere()]; },
      tick: (dt, data) => {
        if (pet.time > (data.next ?? 0)) { data.next = pet.time + 0.17; paintPrint(); }
        if (moveTo(data.stops[0], 170, dt)) data.stops.shift();
        if (data.stops.length === 0) go('idle');
      },
    },
    rocket: {
      start: (data) => { say('Blast off!'); data.to = somewhere(); beep(200, 300, 450, 700); },
      tick: (dt, data) => {
        pose = { eyes: 'wide', arms: 'up', lit: true, look: lookAt(data.to.x) };
        if (pet.time < 0.5) { pet.lift = Math.random() * 5; return; }
        pet.lift = 26;
        pet.tilt = lookAt(data.to.x) * 22;
        if (pet.time > (data.next ?? 0)) { data.next = pet.time + 0.06; sparkle('🔥', pet.x - 12 + random(-8, 8), pet.y - 30); }
        if (stepToward(pet, data.to.x, data.to.y, 620 * dt)) go('idle');
      },
    },
    // Runs to the mouse, then pulls it somewhere for a couple of seconds.
    magnet: {
      start: (data) => { lastMagnet = performance.now(); say(pick(WORDS.magnet)); beep(600, 500, 600); data.icon = add('thing front', '🧲', document.body); },
      tick: (dt, data) => {
        place(data.icon, pet.x + petWidth() / 2 - 12, pet.y - petHeight() * 0.55);
        if (!data.to) {
          const target = { x: clamp(cursor.x, walls().left, walls().right), y: clamp(cursor.y + petHeight() * 0.45, walls().top, walls().bottom) };
          moveTo(target, 260, dt);
          if (Math.hypot(target.x - pet.x, target.y - pet.y) < 40) Object.assign(data, { to: somewhere(), since: pet.time, fight: 0 });
          else if (pet.time > 9) go('wave', { line: pick(WORDS.missed) });
          return;
        }
        if (!data.told) { data.told = true; say(pick(WORDS.gotcha)); }
        const arrived = moveTo(data.to, 230, dt);
        data.pull = { x: pet.x + petWidth() / 2 + 6, y: pet.y - petHeight() * 0.45 };
        desktop.moveMouse(data.pull).then((worked) => {
          if (!worked && pet.data === data) go('wave', { line: pick(WORDS.letGo) }); // you clicked, or it isn't allowed right now
        });
        if (data.fight > 500) go('wave', { line: pick(WORDS.letGo) });
        else if (arrived || pet.time - data.since > 2.8) go('idle');
      },
      stop: (data) => data.icon.remove(),
    },
  };

  function go(mode, data = {}) {
    MODES[pet.mode].stop?.(pet.data);
    Object.assign(pet, { mode, data, time: 0, tilt: 0, lift: 0 });
    pose = {};
    MODES[mode].start?.(data);
  }
  const free = () => !['held', 'flung', 'magnet'].includes(pet.mode);

  // Picks what to do next when nobody is playing with it.
  function decide() {
    if (snack) return go('snack'); // never forgets food
    if (cursor.stillFor > 300) return go('nap');
    const playful = settings.mischief;
    const magnetReady = playful && performance.now() - lastMagnet > 180_000 && performance.now() > 60_000;
    return go(pickWeighted({
      walk: 45, wave: 6, code: 7, dance: 5, rocket: 4, nap: 3, ball: ball ? 8 : 2,
      note: playful ? 5 : 0, paint: playful ? 5 : 0, magnet: magnetReady ? 8 : 0,
    }));
  }

  // ---- Playing with it ----
  draggable(canvas, {
    onClick: () => { closeMenu(); if (pet.mode === 'nap') go('wave', { line: pick(WORDS.wake) }); else go('love'); },
    onStart: () => { closeMenu(); go('held'); },
    onMove: (x, y) => { pet.x = x; pet.y = y + petHeight() * 0.4; },
    onDrop: ({ vx, vy }) => {
      pet.x = clamp(pet.x, walls().left, walls().right);
      pet.y = clamp(pet.y, walls().top, walls().bottom);
      Object.assign(pet, { vx, vy });
      go('flung', { fast: Math.hypot(vx, vy) > 700 });
    },
  });

  const ACTIONS = [
    ['snack', '🍪 Snack', () => { dropSnack(); go('snack'); }], ['ball', '⚽ Play ball', () => { throwBall(); go('ball'); }],
    ['dance', '🎵 Dance'], ['nap', '💤 Nap'], ['code', '💻 Code'], ['note', '📝 Make a note'],
    ['paint', '🎨 Paint'], ['rocket', '🚀 Rocket'],
  ];
  const SIZES = { 3: 'Small', 4: 'Medium', 6: 'Big' };
  const next = (list, current) => list[(list.indexOf(current) + 1) % list.length];

  function button(label, action, keepOpen = false) {
    const element = document.createElement('button');
    element.textContent = label;
    element.addEventListener('click', () => { action(); if (keepOpen) drawMenu(); else closeMenu(); });
    return element;
  }
  function change(changes) {
    settings = { ...settings, ...changes };
    desktop.saveSettings(changes);
  }
  function drawMenu() {
    const grid = (...buttons) => { const box = document.createElement('div'); box.className = 'grid'; box.append(...buttons); return box; };
    const title = document.createElement('h1');
    title.textContent = `What should ${name} do?`;
    const hat = settings.hat[0].toUpperCase() + settings.hat.slice(1);
    menu.replaceChildren(
      title,
      grid(...ACTIONS.map(([mode, label, action]) => button(label, action ?? (() => go(mode))))),
      document.createElement('hr'),
      grid(
        button(`🎩 Hat: ${hat}`, () => change({ hat: next(Object.keys(HATS), settings.hat) }), true),
        button(`📏 ${SIZES[settings.size] ?? 'Size'}`, () => change({ size: Number(next(Object.keys(SIZES), String(settings.size))) }), true),
        button(`😈 Mischief: ${settings.mischief ? 'on' : 'off'}`, () => change({ mischief: !settings.mischief }), true),
        button(`🔊 Sounds: ${settings.sound ? 'on' : 'off'}`, () => change({ sound: !settings.sound }), true),
        button('🧹 Clean up', cleanUp),
        button('🙈 Hide', () => desktop.hide()),
        button('👋 Quit', () => desktop.quit()),
      ),
    );
  }
  function openMenu() {
    if (pet.mode === 'magnet') go('idle');
    drawMenu();
    menu.hidden = false;
    menu.awayFor = 0;
    const x = pet.x > innerWidth / 2 ? pet.x - petWidth() / 2 - menu.offsetWidth - 8 : pet.x + petWidth() / 2 + 8;
    menu.style.left = `${clamp(x, 6, innerWidth - menu.offsetWidth - 6)}px`;
    menu.style.top = `${clamp(pet.y - petHeight(), 6, innerHeight - menu.offsetHeight - 6)}px`;
  }
  function closeMenu() { menu.hidden = true; }
  function cleanUp() {
    document.querySelectorAll('.note, .print').forEach((element) => element.remove());
    ball?.element.remove();
    snack?.element.remove();
    ball = snack = null;
    go('wave', { line: 'All clean!' });
  }
  canvas.addEventListener('contextmenu', (event) => { event.preventDefault(); if (menu.hidden) openMenu(); else closeMenu(); });

  // ---- Messages from the main program ----
  let interactive = false;
  desktop.onCursor((point) => {
    const moved = Math.hypot(point.x - cursor.x, point.y - cursor.y);
    cursor.stillFor = moved > 2 ? 0 : cursor.stillFor + 0.03;
    Object.assign(cursor, point);
    // If the mouse isn't where the magnet put it, you're pulling back.
    if (pet.mode === 'magnet' && pet.data.pull) pet.data.fight += Math.max(0, Math.hypot(point.x - pet.data.pull.x, point.y - pet.data.pull.y) - 25);
    const over = document.elementFromPoint(point.x, point.y)?.closest('.hit');
    if (!menu.hidden) {
      menu.awayFor = over === menu || over === canvas ? 0 : menu.awayFor + 0.03;
      if (menu.awayFor > 1.5) closeMenu();
    }
    // Only catches clicks while the mouse is on something you can touch.
    const wanted = Boolean(over) || dragging;
    if (wanted !== interactive) { interactive = wanted; desktop.interactive(wanted); }
  });
  desktop.onSettings((fresh) => { settings = fresh; if (!menu.hidden) drawMenu(); });
  desktop.onDo((action) => {
    if (action === 'come' && free()) go('walk', { to: { x: clamp(cursor.x, walls().left, walls().right), y: clamp(cursor.y, walls().top, walls().bottom) }, speed: 260, then: 'wave' });
  });
  addEventListener('resize', () => { pet.x = clamp(pet.x, walls().left, walls().right); pet.y = clamp(pet.y, walls().top, walls().bottom); });

  // ---- The loop that runs on every frame ----
  function moveBall(dt) {
    if (!ball) return;
    if (!ball.held) {
      const speed = slide(ball, dt, { left: 18, right: innerWidth - 18, top: 18, bottom: innerHeight - 18 }, 0.9);
      ball.spin += ball.vx * dt * 2;
      ball.quiet = speed < 5 ? ball.quiet + dt : 0;
      if (ball.quiet > 25 && pet.mode !== 'ball') { ball.element.remove(); ball = null; return; } // tidies up after itself
    }
    ball.element.style.transform = `translate(${ball.x - 20}px, ${ball.y - 17}px) rotate(${ball.spin}deg)`;
  }

  function draw() {
    drawPet(canvas, settings.size, { step: null, hat: settings.hat, ...pose });
    canvas.style.transform = `translate(${Math.round(pet.x - petWidth() / 2)}px, ${Math.round(pet.y - petHeight() - pet.lift)}px) rotate(${pet.tilt}deg)`;
    const shadow = $('shadow');
    shadow.hidden = pet.mode === 'held';
    shadow.style.width = `${settings.size * 14}px`;
    shadow.style.height = `${settings.size * 3}px`;
    place(shadow, pet.x - settings.size * 7, pet.y - settings.size * 1.6);
    if (!bubble.hidden) place(bubble, clamp(pet.x - bubble.offsetWidth / 2, 6, innerWidth - bubble.offsetWidth - 6), Math.max(6, pet.y - petHeight() - pet.lift - bubble.offsetHeight - 8));
  }

  let before = performance.now();
  function frame(now) {
    const dt = clamp((now - before) / 1000, 0, 0.05);
    before = now;
    pet.time += dt;
    if (menu.hidden || !['idle', 'walk'].includes(pet.mode)) MODES[pet.mode].tick(dt, pet.data);
    else pose = { eyes: 'happy', bob: now % 800 < 400 }; // waits while you choose
    moveBall(dt);
    draw();
    requestAnimationFrame(frame);
  }
  go('wave', { line: pick(WORDS.hello) });
  requestAnimationFrame(frame);
})();
