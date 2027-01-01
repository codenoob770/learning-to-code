/* =============================================================
   glow.js: the Glow Up tab
   -------------------------------------------------------------
   Workouts are one part of a glow up. This tab does the rest:
   skin, smile, hair, style, sleep, posture and confidence.

   1. What's saved
   2. The Daily Glow: score, streak and checklist
   3. The 30-Day Glow Up
   4. Sleep Planner
   5. Face Care
   6. Smile Timer
   7. Stand Tall (posture workouts)
   8. Hair Helper
   9. Style Lab
   10. Confidence quests
   11. Plugging in (XP, badges, saved data: see hooks.js)

   The Glow Score counts what you DO, not how you look. Every tip
   and list is in glow-data.js. This file loads before app.js, so
   it only uses app.js's functions inside its own functions.
   ============================================================= */


/* 1. WHAT'S SAVED --------------------------------------------------- */

const GLOW_START = {
  checks: {},   // what you checked off: { "2026-12-31": ["faceAM", "floss"] }
  thirty: [],   // the day you finished each part of the 30-Day Glow Up
  sleep: { school: "08:30", home: "15:30", ready: 60, trip: 30, hours: 10 },
  hair: { type: "straight", feel: "normal", cut: "taper" },
  outfit: { top: ["hoodie", "blue"], bottom: ["jeans", "navy"], shoes: ["sneakers", "white"] },
  outfits: [],  // outfits you saved
};

let glowData = structuredCloneSafe(GLOW_START);
let faceLearned = new Set(); // Face Care lessons you know (saved)

// A full copy, so changing one doesn't change the other
function structuredCloneSafe(value) {
  return JSON.parse(JSON.stringify(value));
}

function saveGlow(changes) {
  glowData = { ...glowData, ...changes };
  saveJSON("levelUp.glow", glowData);
}

// Saves, redraws the page, and puts the keyboard focus back where it was
function glowRefresh(focusOn) {
  render();
  checkAchievements(true);
  if (focusOn) document.querySelector(focusOn)?.focus({ preventScroll: true });
}


/* 2. THE DAILY GLOW -------------------------------------------------- */

const GLOW_ALL = GLOW_HABITS.length;

function glowDone(key) {
  const checked = glowData.checks[key] || [];
  return GLOW_HABITS.filter((habit) => (habit.auto ? habit.auto(key) : checked.includes(habit.id))).map((habit) => habit.id);
}

function glowScore(key) {
  return Math.round((glowDone(key).length / GLOW_ALL) * 100);
}

function isGlowDay(key) {
  return glowDone(key).length >= GLOW_DAY_GOAL;
}

// Glow days in a row. Today only counts once you've made it, so your
// streak doesn't look broken every morning.
function glowStreak() {
  let streak = isGlowDay(toKey(today)) ? 1 : 0;
  for (let back = 1; isGlowDay(toKey(addDays(today, -back))); back++) streak += 1;
  return streak;
}

function glowBestStreak() {
  let best = 0;
  for (const key of Object.keys(glowData.checks)) {
    if (!isGlowDay(key) || isGlowDay(toKey(addDays(fromKey(key), -1)))) continue; // only look from the first day of a streak
    let length = 1;
    while (isGlowDay(toKey(addDays(fromKey(key), length)))) length += 1;
    best = Math.max(best, length);
  }
  return best;
}

function glowMessage(score) {
  if (score === 100) return "Full glow! You did every single thing! 👑";
  if (score >= 70) return "You're glowing! ✨";
  if (score >= 40) return "Looking good. Keep going!";
  if (score > 0) return "Nice start!";
  return "Pick any one to start.";
}

function checkGlow(id, on) {
  const key = toKey(today);
  const checked = (glowData.checks[key] || []).filter((item) => item !== id);
  if (on) checked.push(id);
  saveGlow({ checks: { ...glowData.checks, [key]: checked } });
}

// XP for finishing a list, or making it a glow day. Each one counts once a day.
function glowRewards() {
  const key = toKey(today);
  const done = glowDone(key);
  const finished = (when) => GLOW_HABITS.filter((habit) => habit.when === when && !habit.auto).every((habit) => done.includes(habit.id));
  const rewards = [
    ["glowAM", finished("morning"), "☀️ Morning list done! +10 XP"],
    ["glowPM", finished("night"), "🌙 Night list done! +10 XP"],
    ["glowDay", done.length >= GLOW_DAY_GOAL, "✨ It's a glow day! +20 XP"],
  ].filter(([type, earned]) => earned && !logOf(type).some((entry) => entry.d === key));
  rewards.forEach(([type]) => logActivity(type));
  if (rewards.length) {
    sounds.fanfare();
    if (rewards.some(([type]) => type === "glowDay")) confetti();
    showToast(rewards.at(-1)[2]);
  }
  return rewards.length > 0;
}

function glowRing(score, label) {
  const around = 2 * Math.PI * 52;
  return `
    <svg class="glow-ring" viewBox="0 0 120 120" role="img" aria-label="${label}">
      <circle class="glow-ring__track" cx="60" cy="60" r="52"/>
      ${score ? `<circle class="glow-ring__fill" cx="60" cy="60" r="52" stroke-dasharray="${(around * score) / 100} ${around}" transform="rotate(-90 60 60)"/>` : ""}
      <text x="60" y="62" class="glow-ring__number">${score}</text>
    </svg>`;
}

function glowRow(habit, done) {
  const on = done.includes(habit.id);
  const words = `<span aria-hidden="true">${habit.icon}</span> ${habit.text}`;
  const where = habit.go ? `data-go-tab="${habit.go}"` : habit.jump ? `data-brain-jump="${habit.jump}"` : "";
  return `
    <li class="pack-item glow-row ${on ? "is-packed" : ""}">
      ${habit.auto
        ? `<span class="check-row"><span class="glow-auto ${on ? "is-on" : ""}" aria-hidden="true">${on ? "✓" : ""}</span><span>${words}<span class="visually-hidden">${on ? " (done)" : " (checks itself)"}</span></span></span>`
        : `<label class="check-row"><input type="checkbox" data-glow="${habit.id}" ${on ? "checked" : ""}><span>${words}</span></label>`}
      ${where && !on ? `<button class="text-button" type="button" ${where} aria-label="Go to: ${habit.text}">Go</button>` : ""}
    </li>`;
}

function drawGlowDaily() {
  const key = toKey(today);
  const done = glowDone(key);
  const score = glowScore(key);
  const streak = glowStreak();
  const need = GLOW_DAY_GOAL - done.length;
  const week = [6, 5, 4, 3, 2, 1, 0].map((back) => {
    const date = addDays(today, -back);
    return { score: glowScore(toKey(date)), day: date.toLocaleDateString("en-US", { weekday: "short" }) };
  });
  document.querySelector("#glow-area").innerHTML = `
    <div class="glow-top">
      ${glowRing(score, `Glow Score: ${score} out of 100`)}
      <div class="glow-top__words">
        <p class="glow-message">${glowMessage(score)}</p>
        <p>${need > 0 ? `${need} more to make today a <strong>glow day</strong>.` : "Today is a <strong>glow day</strong>!"}
          ${streak ? `🔥 ${plural(streak, "glow day")} in a row.` : ""}</p>
        <p class="glow-note">Your Glow Score is for the good things you do. It's never about how you look.</p>
      </div>
      <ol class="glow-week" aria-label="Your last 7 Glow Scores">${week.map((one) => `
        <li><span class="glow-week__score">${one.score}</span><span class="glow-week__bar"><span style="height:${one.score}%"></span></span><span>${one.day}</span></li>`).join("")}
      </ol>
    </div>
    <div class="glow-lists">${GLOW_TIMES.map((time) => `
      <div>
        <h3 class="glow-lists__title"><span aria-hidden="true">${time.icon}</span> ${time.name}</h3>
        <ul class="pack-list">${GLOW_HABITS.filter((habit) => habit.when === time.id).map((habit) => glowRow(habit, done)).join("")}</ul>
      </div>`).join("")}
    </div>
    <p class="game-help">The round ones check themselves when you do them on Level Up. After sports or swimming, a shower is a must!</p>`;
}

document.querySelector("#glow-area").addEventListener("change", (event) => {
  const box = event.target.closest("[data-glow]");
  if (!box) return;
  startAudio();
  checkGlow(box.dataset.glow, box.checked);
  if (!glowRewards()) box.checked ? sounds.count() : sounds.down();
  glowRefresh(`[data-glow="${box.dataset.glow}"]`);
});

// The little Glow card on the Today tab
function drawGlowToday() {
  const key = toKey(today);
  const done = glowDone(key);
  const score = glowScore(key);
  const hour = new Date().getHours();
  const now = hour < 12 ? "morning" : hour < 18 ? "day" : "night";
  // If you already said you slept less than 9 hours, you can't change last night, so skip it
  const left = GLOW_HABITS.filter((habit) => !done.includes(habit.id) && !(habit.id === "sleep" && habitsFor(today).sleep));
  const next = left.find((habit) => habit.when === now) || left[0];
  document.querySelector("#glow-today").innerHTML = `
    ${glowRing(score, `Glow Score: ${score} out of 100`)}
    <div class="glow-today__words">
      <p class="glow-today__title">✨ Today's Glow Score</p>
      <p>${next ? `Next: <span aria-hidden="true">${next.icon}</span> ${next.todo || next.text}` : glowMessage(score)}</p>
    </div>
    <button class="button button--quiet" type="button" data-go-tab="glow">Open Glow Up</button>`;
}


/* 3. THE 30-DAY GLOW UP ------------------------------------------------ */

const GLOW_30_COINS = 50;
let thirtyLook = null; // the day you tapped, or null for the one you're on

function drawThirty() {
  const key = toKey(today);
  const count = glowData.thirty.length;
  const doneToday = glowData.thirty.includes(key);
  const finished = count >= GLOW_30.length;
  const spot = thirtyLook ?? Math.min(count - (doneToday ? 1 : 0), GLOW_30.length - 1);
  const day = GLOW_30[spot];
  const cells = GLOW_30.map((one, i) => `
    <li><button class="thirty-day ${i < count ? "is-done" : ""} ${i === count && !doneToday ? "is-next" : ""}" type="button" data-thirty="${i}" aria-pressed="${i === spot}"
      aria-label="Day ${i + 1}${i < count ? ", done" : ""}"><span aria-hidden="true">${i < count ? "✓" : i + 1}</span></button></li>`).join("");

  let action = "";
  if (finished && spot === GLOW_30.length - 1) action = `<button class="button button--quiet" type="button" data-thirty-do="again">Start over from day 1</button>`;
  else if (spot === count && !doneToday) action = `<button class="button" type="button" data-thirty-do="done">I did it! (+15 XP)</button>`;
  else if (spot === count && doneToday) action = `<p class="glow-note">This one is for tomorrow. One a day!</p>`;
  else if (spot === count - 1 && doneToday) action = `<p class="penalty-done">✓ Done for today! Come back tomorrow.</p> <button class="text-button" type="button" data-thirty-do="undo">Oops, undo</button>`;
  else if (spot > count) action = `<p class="glow-note">Coming up! You're on day ${count + 1}.</p>`;
  else action = `<p class="penalty-done">✓ You did this one!</p>`;

  document.querySelector("#thirty-area").innerHTML = `
    <ol class="thirty">${cells}</ol>
    <div class="skill-detail">
      <h3 class="skill-detail__title">Day ${spot + 1}</h3>
      <p class="thirty-task"><span aria-hidden="true">${day.icon}</span> ${day.text}</p>
      <div class="brain-start__buttons">${action}</div>
    </div>`;
}

document.querySelector("#thirty-area").addEventListener("click", (event) => {
  const cell = event.target.closest("[data-thirty]");
  if (cell) {
    thirtyLook = Number(cell.dataset.thirty);
    drawThirty();
    document.querySelector(`[data-thirty="${thirtyLook}"]`).focus();
    return;
  }
  const what = event.target.closest("[data-thirty-do]")?.dataset.thirtyDo;
  if (!what) return;
  const key = toKey(today);
  thirtyLook = null;
  startAudio();
  if (what === "done") {
    saveGlow({ thirty: [...glowData.thirty, key] });
    if (!logOf("glow30").some((entry) => entry.d === key)) logActivity("glow30", { n: glowData.thirty.length });
    if (glowData.thirty.length === GLOW_30.length) {
      if (!logOf("glow30all").some((entry) => entry.d === key)) logActivity("glow30all");
      sounds.fanfare();
      confetti();
      showToast(`👑 30 days! You finished the Glow Up! +150 XP and ${GLOW_30_COINS} coins!`);
    } else {
      sounds.finish();
      showToast(`Day ${glowData.thirty.length} done! +15 XP`);
    }
  } else if (what === "undo") {
    // The last day comes off, and so does the prize for finishing (you'll get it again)
    if (glowData.thirty.length === GLOW_30.length) {
      activityLog = activityLog.filter((entry) => !(entry.t === "glow30all" && entry.d === key));
      saveJSON("levelUp.log", activityLog);
    }
    saveGlow({ thirty: glowData.thirty.slice(0, -1) });
    sounds.down();
  } else {
    saveGlow({ thirty: [] });
  }
  glowRefresh(`[data-thirty="${Math.min(glowData.thirty.length, GLOW_30.length - 1)}"]`);
});


/* 4. SLEEP PLANNER -------------------------------------------------------
   Works backward from when school starts. Kids from 6 to 12 need 9 to
   12 hours of sleep.                                                  */

function toMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function minutesToTime(minutes) {
  const inDay = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(inDay / 60)).padStart(2, "0")}:${String(inDay % 60).padStart(2, "0")}`;
}

// Everything is counted in minutes after you wake up. That way, going
// past midnight doesn't mess up the math.
function sleepPlan() {
  const { school, home, ready, trip, hours } = glowData.sleep;
  const wake = toMinutes(school) - ready - trip;
  const atSchool = ready + trip;
  const schoolDay = (toMinutes(home) - toMinutes(school) + 1440) % 1440;
  const homeAt = atSchool + schoolDay;
  const bed = 1440 - hours * 60;
  return { wake, atSchool, homeAt, bed, at: (after) => timeText(minutesToTime(wake + after)) };
}

function sleepSteps(plan) {
  const { bed, homeAt, atSchool } = plan;
  const { ready } = glowData.sleep;
  const dinner = Math.max(homeAt + 120, bed - 180);
  return [
    { at: 0, icon: "☀️", text: "Wake up and open the curtains. Light wakes up your brain!" },
    { at: Math.min(10, ready), icon: "🥣", text: "Breakfast, then face, teeth, hair and clothes" },
    { at: ready, icon: "🎒", text: "Leave for school" },
    { at: atSchool, icon: "🏫", text: "School starts" },
    { at: homeAt, icon: "🍎", text: "Home! Snack and water" },
    { at: homeAt + 30, icon: "✏️", text: "Homework", maybe: true },
    { at: homeAt + 75, icon: "🏋️", text: "Workout, practice or play outside", maybe: true },
    { at: dinner, icon: "🍽️", text: "Dinner, then free time", maybe: true },
    { at: bed - 60, icon: "📵", text: "Screens off. Shower and pack your bag" },
    { at: bed - 30, icon: "🪥", text: "Wash your face, floss and brush" },
    { at: bed - 20, icon: "📖", text: "Read a book in bed" },
    { at: bed, icon: "🌙", text: "Lights out. Sweet dreams!" },
  ].filter((step) => !step.maybe || step.at <= bed - 90); // no time for it on a really late day
}

// The settings are only built once, so a time you're picking doesn't get wiped
function drawSleepForm() {
  const form = document.querySelector("#sleep-form");
  if (!form.childElementCount) {
    const minutes = (list) => list.map((n) => `<option value="${n}">${n} minutes</option>`).join("");
    form.innerHTML = `
      <div class="field"><label class="field-label" for="sleep-school">School starts</label><input class="input" id="sleep-school" type="time" data-sleep-set="school"></div>
      <div class="field"><label class="field-label" for="sleep-home">I get home</label><input class="input" id="sleep-home" type="time" data-sleep-set="home"></div>
      <div class="field"><label class="field-label" for="sleep-ready">Getting ready takes</label><select class="select" id="sleep-ready" data-sleep-set="ready">${minutes([30, 45, 60, 75, 90])}</select></div>
      <div class="field"><label class="field-label" for="sleep-trip">Getting to school takes</label><select class="select" id="sleep-trip" data-sleep-set="trip">${minutes([5, 10, 15, 20, 30, 45, 60])}</select></div>
      <div class="field"><label class="field-label" for="sleep-hours">Hours of sleep</label><select class="select" id="sleep-hours" data-sleep-set="hours">
        <option value="9">9 hours (the least)</option><option value="10">10 hours (great)</option><option value="11">11 hours (extra)</option></select></div>`;
  }
  form.querySelectorAll("[data-sleep-set]").forEach((input) => {
    if (input !== document.activeElement) input.value = glowData.sleep[input.dataset.sleepSet];
  });
}

function drawSleep() {
  drawSleepForm();
  const plan = sleepPlan();
  const { hours, ready } = glowData.sleep;
  const { bed, homeAt } = plan;
  const slept = habitsFor(today).sleep;
  const now = new Date();
  const until = ((plan.wake + bed - (now.getHours() * 60 + now.getMinutes())) % 1440 + 1440) % 1440; // minutes until lights out
  const parts = [
    ["ready", "Get ready", ready],
    ["school", "School", homeAt - ready],
    ["free", "Your time", Math.max(0, bed - 60 - homeAt)],
    ["wind", "Wind down", 60],
    ["sleep", `Sleep, ${hours} hours`, hours * 60],
  ].filter(([, , minutes]) => minutes > 0);

  document.querySelector("#sleep-result").innerHTML = `
    <div class="sleep-times">
      <p><span>☀️ Wake up</span><strong>${plan.at(0)}</strong></p>
      <p><span>📵 Screens off</span><strong>${plan.at(bed - 60)}</strong></p>
      <p><span>🌙 Lights out</span><strong>${plan.at(bed)}</strong></p>
    </div>
    ${bed - 60 < homeAt ? `<p class="skill-warning">That's a really late day! Try fewer minutes to get ready, or talk to a parent about the plan.</p>` : ""}
    <div class="sleep-bar" role="img" aria-label="Your day: ${parts.map(([, name, minutes]) => `${name} ${Math.round(minutes / 6) / 10} hours`).join(", ")}">
      ${parts.map(([id, name, minutes]) => `<span class="sleep-bar__part sleep-bar__part--${id}" style="flex-grow:${minutes}"><span>${name}</span></span>`).join("")}
    </div>
    ${until > 0 && until <= 240 ? `<p class="bedtime-countdown">⏰ ${until >= 60 ? `${Math.floor(until / 60)} h ` : ""}${until % 60} min until lights out</p>` : ""}
    <div class="sleep-columns">
      <div>
        <h3 class="glow-lists__title">Your school day</h3>
        <ol class="sleep-steps">${sleepSteps(plan).map((step) => `<li><span class="sleep-steps__time">${plan.at(step.at)}</span><span><span aria-hidden="true">${step.icon}</span> ${step.text}</span></li>`).join("")}</ol>
      </div>
      <div>
        <h3 class="glow-lists__title">How long did you sleep last night?</h3>
        <div class="lab-chips" role="group" aria-label="Hours you slept last night">${SLEEP_CHOICES.map((n) => `
          <button class="lab-chip" type="button" data-glow-slept="${n}" aria-pressed="${slept === n}">${n === 11 ? "11+" : n}</button>`).join("")}</div>
        <h3 class="glow-lists__title">Sleep better</h3>
        <ul class="glow-tips">${SLEEP_TIPS.map((tip) => `<li><span aria-hidden="true">${tip.icon}</span> ${tip.text}</li>`).join("")}</ul>
        <p class="glow-note">Your body grows and fixes your muscles while you sleep, so sleep is part of every workout.</p>
        <button class="button button--quiet" type="button" data-go-tab="tools">🌙 Open my Bedtime Routine</button>
      </div>
    </div>`;
}

document.querySelector("#sleep-form").addEventListener("change", (event) => {
  const input = event.target.closest("[data-sleep-set]");
  if (!input) return;
  const isTime = input.type === "time";
  if (isTime && !/^\d{2}:\d{2}$/.test(input.value)) return; // half-typed or cleared
  saveGlow({ sleep: { ...glowData.sleep, [input.dataset.sleepSet]: isTime ? input.value : Number(input.value) } });
  // The Bedtime Routine on the Tools tab uses the same wake-up time
  bedtimeData = { ...bedtimeData, wake: minutesToTime(sleepPlan().wake) };
  saveJSON("levelUp.bedtime", bedtimeData);
  drawSleep();
});

document.querySelector("#sleep-result").addEventListener("click", (event) => {
  const chip = event.target.closest("[data-glow-slept]");
  if (!chip) return;
  const hours = Number(chip.dataset.glowSlept);
  startAudio();
  sounds.count();
  saveHabits(today, { sleep: habitsFor(today).sleep === hours ? null : hours }); // in habits.js (it redraws the page)
  glowRewards();
  document.querySelector(`[data-glow-slept="${hours}"]`).focus({ preventScroll: true });
});


/* 5. FACE CARE ------------------------------------------------------------- */

let faceOpen = FACE_LESSONS[0].id;

// Turns a lesson into steps the voice coach (coach.js) can teach
function facePlan(lesson) {
  const step = (section, name, how, spoken) => ({ section, name, how, label: "", big: "", small: "", seconds: null, demo: null, say: spoken });
  return {
    title: lesson.name,
    steps: [
      step("Face Care", lesson.name, "Let's learn it!", `${lesson.name}. Tap done when you're ready.`),
      ...lesson.steps.map((text, i) => step("Steps", `Step ${i + 1} of ${lesson.steps.length}`, text, `Step ${i + 1}. ${text}`)),
      step("Tip", "💡 One more tip", lesson.tip, `One more tip. ${lesson.tip}`),
    ],
    expert: false,
    reps: 0,
    logType: "facePractice",
    logExtra: { lesson: lesson.id },
    finishTitle: "Lesson done!",
    finishText: "When you know it by heart, tap \"I know this!\" ✨",
  };
}

function drawFace() {
  const lesson = FACE_LESSONS.find((item) => item.id === faceOpen);
  document.querySelector("#face-area").innerHTML = `
    <p class="quiz-total">${faceLearned.size} of ${FACE_LESSONS.length} lessons learned</p>
    <div class="skill-cards">${FACE_LESSONS.map((item) => `
      <button class="skill-card ${faceLearned.has(item.id) ? "is-learned" : ""} ${item.id === faceOpen ? "is-open" : ""}" type="button" data-face="${item.id}" aria-pressed="${item.id === faceOpen}">
        <span class="skill-card__icon" aria-hidden="true">${item.icon}</span>
        <span class="skill-card__name">${item.name}</span>
        <span class="skill-card__meta">${faceLearned.has(item.id) ? "✓ Learned" : item.level}</span>
      </button>`).join("")}
    </div>
    <div class="skill-detail">
      <h3 class="skill-detail__title"><span aria-hidden="true">${lesson.icon}</span> ${lesson.name}</h3>
      <ol class="skill-steps">${lesson.steps.map((text) => `<li>${text}</li>`).join("")}</ol>
      <p class="skill-tip">💡 ${lesson.tip}</p>
      <div class="brain-start__buttons">
        <button class="button" type="button" data-face-do="teach">🔊 Teach me</button>
        ${faceLearned.has(lesson.id)
          ? `<span class="penalty-done">✓ You know this!</span>`
          : `<button class="button button--quiet" type="button" data-face-do="learn">✓ I know this! (+20 XP)</button>`}
      </div>
    </div>`;
}

document.querySelector("#face-area").addEventListener("click", (event) => {
  const card = event.target.closest("[data-face]");
  if (card) {
    faceOpen = card.dataset.face;
    drawFace();
    document.querySelector(`[data-face="${faceOpen}"]`).focus();
    return;
  }
  const what = event.target.closest("[data-face-do]")?.dataset.faceDo;
  const lesson = FACE_LESSONS.find((item) => item.id === faceOpen);
  if (what === "teach") openCoach(today, facePlan(lesson)); // in coach.js
  if (what === "learn" && !faceLearned.has(lesson.id)) {
    faceLearned.add(lesson.id);
    saveJSON("levelUp.faceLessons", [...faceLearned]);
    logActivity("faceLesson", { lesson: lesson.id });
    sounds.fanfare();
    showToast(`✨ You know "${lesson.name}"! +20 XP`);
    faceOpen = (FACE_LESSONS.find((item) => !faceLearned.has(item.id)) || lesson).id; // on to the next one
    glowRefresh(`[data-face="${faceOpen}"]`);
  }
});


/* 6. SMILE TIMER --------------------------------------------------------------
   Like the workout timer, it remembers when it started and checks the
   clock, so it stays right even if the browser slows down.              */

const SMILE_PART_SECONDS = 30;
const SMILE_SECONDS = SMILE_PART_SECONDS * SMILE_PARTS.length;
let smileRun = null; // { startedAt, said, timer } while you're brushing

// 10 teeth on top and 10 on the bottom, along two curves. The picture
// works like a mirror: left on the screen is YOUR left.
function mouthSVG() {
  const teeth = [];
  for (const top of [true, false]) {
    for (let i = 0; i < 10; i++) {
      const turn = ((i + 0.5) / 10) * Math.PI; // 0 is the left end, PI is the right end
      const x = 100 - Math.cos(turn) * 74;
      const y = top ? 82 - Math.sin(turn) * 54 : 98 + Math.sin(turn) * 54;
      const lean = (top ? 1 : -1) * (turn * 180 / Math.PI - 90);
      const part = `${top ? "top" : "bottom"}-${i < 5 ? "left" : "right"}`;
      teeth.push(`<rect class="tooth" data-tooth="${part}" x="${(x - 9).toFixed(1)}" y="${(y - 11).toFixed(1)}" width="18" height="22" rx="6" transform="rotate(${lean.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`);
    }
  }
  return `<svg class="mouth" viewBox="0 0 200 180" aria-hidden="true"><ellipse class="mouth__inside" cx="100" cy="90" rx="96" ry="84"/><path class="mouth__tongue" d="M62 112 Q100 84 138 112 Q128 130 100 130 Q72 130 62 112 Z"/>${teeth.join("")}</svg>`;
}

function smileSay(text) {
  if (load("levelUp.voice", "on") === "on") speakParts([{ text, rate: 1.05 }]); // in coach.js
}

function drawSmile() {
  if (smileRun) return; // don't wipe the timer while you're brushing
  const done = glowDone(toKey(today));
  document.querySelector("#smile-area").innerHTML = `
    ${mouthSVG()}
    <p class="smile-now" data-smile="part">2 minutes, 4 parts</p>
    <p class="smile-step" data-smile="step">Get your toothbrush ready, then tap Start.</p>
    <div class="brain-start__buttons smile-buttons"><button class="button" type="button" data-smile-do="start">Start brushing</button></div>
    <p class="glow-note">Today: ☀️ ${done.includes("teethAM") ? "done" : "not yet"} and 🌙 ${done.includes("teethPM") ? "done" : "not yet"}</p>
    <ul class="glow-tips">${SMILE_TIPS.map((tip) => `<li>${tip}</li>`).join("")}</ul>`;
}

function smileTick() {
  const seconds = (Date.now() - smileRun.startedAt) / 1000;
  if (seconds >= SMILE_SECONDS) {
    finishSmile();
    return;
  }
  const area = document.querySelector("#smile-area");
  const part = Math.floor(seconds / SMILE_PART_SECONDS);
  const step = Math.floor((seconds % SMILE_PART_SECONDS) / (SMILE_PART_SECONDS / SMILE_STEPS.length));
  const left = Math.ceil(SMILE_SECONDS - seconds);
  area.querySelector("[data-smile='clock']").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  if (smileRun.said === `${part}-${step}`) return;
  smileRun.said = `${part}-${step}`;
  area.querySelector("[data-smile='part']").textContent = SMILE_PARTS[part].name;
  area.querySelector("[data-smile='step']").textContent = SMILE_STEPS[step];
  area.querySelectorAll("[data-tooth]").forEach((tooth) => {
    const spot = SMILE_PARTS.findIndex((one) => one.id === tooth.dataset.tooth);
    tooth.classList.toggle("is-now", spot === part);
    tooth.classList.toggle("is-clean", spot < part);
  });
  if (step === 0) {
    if (part > 0) sounds.up();
    smileSay(part === 0 ? `Let's go! ${SMILE_PARTS[0].name}. Do the outsides first.` : `Switch! ${SMILE_PARTS[part].name}.`);
  } else {
    sounds.count();
  }
}

function startSmile() {
  startAudio();
  keepScreenOn(); // in app.js
  document.querySelector("#smile-area").innerHTML = `
    ${mouthSVG()}
    <p class="smile-clock" data-smile="clock" role="timer">2:00</p>
    <p class="smile-now" data-smile="part" aria-live="polite"></p>
    <p class="smile-step" data-smile="step"></p>
    <div class="brain-start__buttons smile-buttons"><button class="button button--quiet" type="button" data-smile-do="stop">Stop</button></div>`;
  smileRun = { startedAt: Date.now(), said: "", timer: setInterval(smileTick, 250) };
  smileTick();
  document.querySelector("[data-smile-do='stop']").focus();
}

function stopSmile() {
  if (!smileRun) return;
  clearInterval(smileRun.timer);
  smileRun = null;
  stopTalking();
  letScreenSleep();
  drawSmile();
}

function finishSmile() {
  stopSmile();
  // Before 2 PM it's your morning brushing. After that, it's your night one.
  const which = new Date().getHours() < 14 ? "teethAM" : "teethPM";
  logActivity("brush", { w: which });
  checkGlow(which, true);
  sounds.finish();
  showToast("🪥 2 whole minutes! Now spit it out. +5 XP");
  smileSay("All done! Great job. Spit it out, and smile!");
  glowRewards();
  glowRefresh();
}

document.querySelector("#smile-area").addEventListener("click", (event) => {
  const what = event.target.closest("[data-smile-do]")?.dataset.smileDo;
  if (what === "start") startSmile();
  if (what === "stop") {
    stopSmile();
    document.querySelector("[data-smile-do='start']").focus();
  }
});

// Going to another tab stops the timer, so it doesn't keep talking
document.addEventListener("tabshown", (event) => {
  if (event.detail !== "glow") stopSmile();
});


/* 7. STAND TALL ------------------------------------------------------------------
   Four new stick-figure moves. See demos.js for how poses work.             */

Object.assign(DEMOS, {
  // Slouching, then standing tall against the wall
  wallTall: { props: ["wall"], hold: 900, frames: [change(standingPose(43), { h: [54, 20], n: [49, 27], e1: [51, 38], w1: [55, 47], e2: [49, 38], w2: [53, 47] }), standingPose(43)] },
  chinTuck: { hold: 700, frames: [change(STAND, { h: [66, 17] }), change(STAND, { h: [59, 16] })] },
  wallAngels: { hold: 250, frames: [change(frontPose(), { e1: [49, 27], w1: [47, 16], e2: [71, 27], w2: [73, 16] }), change(frontPose(), { e1: [52, 16], w1: [54, 4], e2: [68, 16], w2: [66, 4] })] },
  shoulderSqueeze: { hold: 600, frames: [change(frontPose(), { e1: [54, 35], w1: [50, 27], e2: [66, 35], w2: [70, 27] }), change(frontPose(), { e1: [49, 34], w1: [40, 29], e2: [71, 34], w2: [80, 29] })] },
});

function posturePlan(workout) {
  const moves = workout.moves.map((id) => POSTURE_MOVES[id]);
  return {
    title: workout.name, icon: workout.icon, minutes: workout.minutes,
    style: "rest", // no jumping jacks first: these moves are already gentle
    rounds: 1, rest: 8, moves, sportMoves: [], sport: null, expert: false,
    reps: moves.reduce((sum, move) => sum + (move.unit === "reps" ? move.amount : 0), 0), // for the boss (boss.js)
    logType: "posture", logExtra: { workout: workout.id },
    finishTitle: "Standing tall!",
    finishText: "Feel that? You look taller already. Try to stand like this all day. 🧍",
  };
}

function drawPosture() {
  const count = logOf("posture").length;
  document.querySelector("#posture-area").innerHTML = `
    ${POSTURE_WORKOUTS.map((workout) => `
      <div class="posture-card">
        <span class="posture-card__icon" data-posture-demo="${workout.show}" aria-hidden="true"></span>
        <div class="posture-card__words">
          <h3>${workout.icon} ${workout.name}</h3>
          <p class="glow-note">About ${workout.minutes} minutes, ${workout.moves.length} moves: ${workout.moves.map((id) => POSTURE_MOVES[id].name).join(", ")}</p>
          <button class="button" type="button" data-posture="${workout.id}">Start with the coach (+20 XP)</button>
        </div>
      </div>`).join("")}
    <p class="quiz-total">${count ? `You've done ${plural(count, "posture workout")}.` : "2 or 3 times a week is great."}</p>
    <h3 class="glow-lists__title">All day long</h3>
    <ul class="glow-tips">${POSTURE_TIPS.map((tip) => `<li><span aria-hidden="true">${tip.icon}</span> ${tip.text}</li>`).join("")}</ul>`;
  document.querySelectorAll("[data-posture-demo]").forEach((spot) => {
    const picture = createDemo(POSTURE_MOVES[spot.dataset.postureDemo].demo, ""); // in demos.js
    picture.setAttribute("viewBox", "30 0 60 78"); // zoom in on the person
    spot.append(picture);
  });
}

document.querySelector("#posture-area").addEventListener("click", (event) => {
  const button = event.target.closest("[data-posture]");
  if (button) openCoach(today, posturePlan(POSTURE_WORKOUTS.find((workout) => workout.id === button.dataset.posture)));
});


/* 8. HAIR HELPER --------------------------------------------------------------------- */

function drawHair() {
  const { type: typeId, feel: feelId, cut: cutId } = glowData.hair;
  const type = HAIR_TYPES.find((one) => one.id === typeId);
  const feel = HAIR_FEELS.find((one) => one.id === feelId);
  const cuts = HAIRCUTS.filter((one) => one.types.includes(typeId));
  const cut = cuts.find((one) => one.id === cutId) || cuts[0];
  const look = { ...avatarData, hair: cut.hair, outfit: avatarData.outfit === "swim" ? "jersey" : avatarData.outfit, extra: "none" }; // a swim cap would hide it
  document.querySelector("#hair-area").innerHTML = `
    <div class="hair-picks">
      <div>
        <p class="field-label" id="hair-type-label">My hair is</p>
        <div class="hair-types" role="group" aria-labelledby="hair-type-label">${HAIR_TYPES.map((one) => `
          <button class="hair-type" type="button" data-hair="type:${one.id}" aria-pressed="${one.id === typeId}">
            <svg viewBox="0 0 24 48" aria-hidden="true"><path d="${one.path}"/></svg>${one.name}</button>`).join("")}</div>
      </div>
      <div>
        <p class="field-label" id="hair-feel-label">It feels</p>
        <div class="lab-chips" role="group" aria-labelledby="hair-feel-label">${HAIR_FEELS.map((one) => `
          <button class="lab-chip" type="button" data-hair="feel:${one.id}" aria-pressed="${one.id === feelId}">${one.name}</button>`).join("")}</div>
      </div>
    </div>
    <ul class="glow-tips glow-tips--box">
      <li><strong>Wash it</strong> with shampoo ${type.wash}. ${feel.note} Always wash it after swimming.</li>
      <li><strong>Every day:</strong> ${type.care}</li>
      <li><strong>Styling:</strong> ${type.style}</li>
    </ul>
    <h3 class="glow-lists__title">Pick a haircut</h3>
    <div class="lab-chips" role="group" aria-label="Haircuts">${cuts.map((one) => `
      <button class="lab-chip" type="button" data-hair="cut:${one.id}" aria-pressed="${one.id === cut.id}">${one.name}</button>`).join("")}</div>
    <div class="hair-cut">
      <div class="avatar-preview hair-cut__picture">${avatarSVG(look, `My avatar with this haircut: ${cut.name}`)}</div>
      <div class="hair-cut__words">
        <h4>Say this to the barber:</h4>
        <blockquote>“${cut.say}”</blockquote>
        <p><strong>Every morning (${cut.time}):</strong> ${cut.morning}</p>
        ${avatarData.hair === cut.hair ? `<p class="penalty-done">✓ Your avatar has this hair</p>` : `<button class="button button--quiet" type="button" data-hair-avatar="${cut.hair}">Put it on my avatar</button>`}
      </div>
    </div>
    <ul class="glow-tips">${HAIR_TIPS.map((tip) => `<li>${tip}</li>`).join("")}</ul>`;
}

document.querySelector("#hair-area").addEventListener("click", (event) => {
  const pick = event.target.closest("[data-hair]");
  if (pick) {
    const [what, id] = pick.dataset.hair.split(":");
    saveGlow({ hair: { ...glowData.hair, [what]: id } });
    drawHair();
    document.querySelector(`[data-hair="${pick.dataset.hair}"]`).focus();
    return;
  }
  const button = event.target.closest("[data-hair-avatar]");
  if (button) {
    avatarData = { ...avatarData, hair: button.dataset.hairAvatar };
    saveAvatar(); // in fun.js
    sounds.finish();
    showToast("💇 Fresh cut! Your avatar loves it.");
    glowRefresh();
  }
});


/* 9. STYLE LAB ---------------------------------------------------------------------------
   Pick clothes and colors, and see how well the colors go together.                    */

const OUTFIT_MAX = 12;

function styleColor(id) {
  return STYLE_COLORS.find((color) => color.id === id) || STYLE_COLORS[0];
}

// How far apart two colors are on the color wheel, from 0 to 180
function hueGap(a, b) {
  const gap = Math.abs(a.hue - b.hue);
  return Math.min(gap, 360 - gap);
}

function matchOutfit(outfit) {
  const worn = STYLE_PARTS.map((part) => styleColor(outfit[part.id][1]));
  const bright = [...new Set(worn.filter((color) => !color.neutral))];
  const names = bright.map((color) => color.name.toLowerCase());
  if (bright.length === 0) return { stars: 3, why: "All calm colors. That always works! Want more pop? Make one thing bright." };
  if (bright.length === 1) {
    const times = worn.filter((color) => color === bright[0]).length;
    if (times === 3) return { stars: 2, why: `Whoa, all ${names[0]}! It's a bold look. Calm shoes would balance it out.` };
    if (times === 2) return { stars: 3, why: `The ${names[0]} matches, and the calm color lets it stand out. Pro move!` };
    return { stars: 3, why: `One bright color with calm ones. ${bright[0].name} gets to be the star!` };
  }
  if (bright.length === 2) {
    const gap = hueGap(bright[0], bright[1]);
    if (gap <= 60) return { stars: 3, why: `${bright[0].name} and ${names[1]} are close on the color wheel, so they go together.` };
    if (gap >= 140) return { stars: 3, why: `${bright[0].name} and ${names[1]} are almost opposite on the color wheel, so they both pop!` };
    return { stars: 2, why: `${bright[0].name} and ${names[1]} both want to be the star. Try making one of them white, black, gray, navy or tan.` };
  }
  return { stars: 1, why: "Three bright colors is loud! That can be fun, but for a cleaner look, make two of them calm." };
}

// The clothes, laid out flat like on your bed
const CLOTHES = {
  tee: () => `<path d="M52 16 L64 11 Q80 24 96 11 L108 16 L134 42 L118 57 L109 49 V100 H51 V49 L42 57 L26 42 Z"/>`,
  polo: () => `<path d="M52 16 L64 11 Q80 24 96 11 L108 16 L134 42 L118 57 L109 49 V100 H51 V49 L42 57 L26 42 Z"/><path class="cloth-dark" d="M64 11 L80 27 L96 11 L102 17 L89 33 L80 26 L71 33 L58 17 Z"/><path class="cloth-line" d="M80 28 V46"/>`,
  jersey: () => `<path d="M52 16 L64 11 L80 25 L96 11 L108 16 L134 42 L118 57 L109 49 V100 H51 V49 L42 57 L26 42 Z"/><path class="cloth-light" d="M30 38 L38 30 L52 45 L46 53 Z M130 38 L122 30 L108 45 L114 53 Z"/><text x="80" y="74" class="cloth-number">${Number(avatarData.number) || 10}</text>`,
  hoodie: () => `<path d="M52 20 H108 L138 84 L122 92 L109 62 V102 H51 V62 L38 92 L22 84 Z"/><path d="M54 22 Q56 0 80 0 Q104 0 106 22 Q98 40 80 40 Q62 40 54 22 Z"/><path class="cloth-dark" d="M63 22 Q65 9 80 9 Q95 9 97 22 Q91 32 80 32 Q69 32 63 22 Z"/><path class="cloth-line" d="M74 41 V56 M86 41 V56 M64 78 H96 L103 96 M64 78 L57 96"/>`,
  jeans: () => `<path d="M52 108 H108 L114 186 H88 L80 134 L72 186 H46 Z"/><path class="cloth-line" d="M52 115 H108 M80 115 V132 M56 115 Q58 126 67 127 M104 115 Q102 126 93 127"/>`,
  joggers: () => `<path d="M52 108 H108 L113 160 L106 186 H90 L80 134 L70 186 H54 L47 160 Z"/><path class="cloth-line" d="M52 115 H108 M77 115 V127 M83 115 V127 M55 180 H70 M90 180 H105"/>`,
  shorts: () => `<path d="M52 108 H108 L114 154 H84 L80 132 L76 154 H46 Z"/><path class="cloth-line" d="M52 115 H108 M77 115 V127 M83 115 V127"/>`,
  sneakers: () => ["", ` transform="translate(160 0) scale(-1 1)"`].map((side) => `<g${side}><path d="M74 212 H36 Q32 202 42 200 L54 192 H72 Q75 200 74 212 Z"/><path class="cloth-sole" d="M32 210 H75 V217 H36 Q32 217 32 210 Z"/><path class="cloth-line" d="M52 195 L56 201 M58 193 L62 199"/></g>`).join(""),
  hightops: () => ["", ` transform="translate(160 0) scale(-1 1)"`].map((side) => `<g${side}><path d="M74 212 H36 Q32 202 42 200 L54 194 V180 H74 Z"/><path class="cloth-sole" d="M32 210 H75 V217 H36 Q32 217 32 210 Z"/><path class="cloth-line" d="M55 185 H63 M55 191 H63 M50 197 L55 202"/></g>`).join(""),
  slides: () => ["", ` transform="translate(160 0) scale(-1 1)"`].map((side) => `<g${side}><path class="cloth-sole" d="M32 208 Q34 204 42 206 H75 V216 H36 Q32 216 32 208 Z"/><path d="M42 207 Q46 192 58 194 Q67 196 66 207 Z"/></g>`).join(""),
};

function outfitSVG(outfit, label) {
  const [bottom, top, shoes] = ["bottom", "top", "shoes"].map((id) => `<g fill="${styleColor(outfit[id][1]).hex}">${CLOTHES[outfit[id][0]]()}</g>`);
  return `<svg class="outfit" viewBox="14 -4 132 228" role="img" aria-label="${label}">${bottom}${top}${shoes}</svg>`;
}

function clothesName(partId, [kind, color]) {
  const name = STYLE_PARTS.find((part) => part.id === partId).choices.find(([id]) => id === kind)[1];
  return `${styleColor(color).name} ${name.toLowerCase()}`;
}

function outfitName(outfit) {
  return STYLE_PARTS.map((part) => clothesName(part.id, outfit[part.id])).join(", ");
}

// A random outfit for a place. It keeps trying until the colors get 3 stars.
function randomOutfit(place) {
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  for (let tries = 0; tries < 50; tries++) {
    const outfit = Object.fromEntries(STYLE_PARTS.map((part) => [part.id, [pick(place[part.id]), pick(STYLE_COLORS.filter((color) => part.id !== "bottom" || color.neutral)).id]]));
    if (matchOutfit(outfit).stars === 3) return outfit;
  }
  return GLOW_START.outfit;
}

function sameOutfit(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function drawStyle() {
  const { outfit, outfits } = glowData;
  const match = matchOutfit(outfit);
  const saved = outfits.some((one) => sameOutfit(one, outfit));
  document.querySelector("#style-area").innerHTML = `
    <div class="style-layout">
      <div class="style-look">
        ${outfitSVG(outfit, `Your outfit: ${outfitName(outfit)}`)}
        <p class="style-stars"><span aria-hidden="true">${"★".repeat(match.stars)}${"☆".repeat(3 - match.stars)}</span><span class="visually-hidden">Color match: ${match.stars} out of 3 stars</span></p>
        <p>${match.why}</p>
        ${saved ? `<p class="penalty-done">✓ Saved</p>` : `<button class="button" type="button" data-style-do="save" ${outfits.length >= OUTFIT_MAX ? "disabled" : ""}>Save this outfit</button>`}
        ${!saved && outfits.length >= OUTFIT_MAX ? `<p class="glow-note">Your closet is full. Take one out below to save a new one.</p>` : ""}
      </div>
      <div class="style-picks">
        <div>
          <p class="field-label" id="style-place-label">Pick one for me</p>
          <div class="lab-chips" role="group" aria-labelledby="style-place-label">${STYLE_PLACES.map((place) => `
            <button class="lab-chip" type="button" data-style-place="${place.id}"><span aria-hidden="true">${place.icon}</span> ${place.name}</button>`).join("")}</div>
        </div>
        ${STYLE_PARTS.map((part) => `
          <div>
            <p class="field-label">${part.name}: ${clothesName(part.id, outfit[part.id])}</p>
            <div class="lab-chips" role="group" aria-label="${part.name}">${part.choices.map(([id, name]) => `
              <button class="lab-chip" type="button" data-style="${part.id}:0:${id}" aria-pressed="${outfit[part.id][0] === id}">${name}</button>`).join("")}</div>
            <div class="style-colors" role="group" aria-label="${part.name} color">${STYLE_COLORS.map((color) => `
              <button class="avatar-swatch" type="button" data-style="${part.id}:1:${color.id}" style="background:${color.hex}" aria-pressed="${outfit[part.id][1] === color.id}" aria-label="${color.name}" title="${color.name}"></button>`).join("")}</div>
          </div>`).join("")}
      </div>
    </div>
    ${outfits.length ? `
      <h3 class="glow-lists__title">My closet</h3>
      <ul class="closet">${outfits.map((one, i) => `
        <li><button class="closet__wear" type="button" data-style-wear="${i}" aria-label="Try on: ${outfitName(one)}">${outfitSVG(one, "")}</button>
          <button class="text-button" type="button" data-style-remove="${i}" aria-label="Take out: ${outfitName(one)}">Take out</button></li>`).join("")}</ul>` : ""}
    <h3 class="glow-lists__title">5 style rules</h3>
    <ol class="glow-tips glow-tips--numbers">${STYLE_RULES.map((rule) => `<li>${rule}</li>`).join("")}</ol>`;
}

document.querySelector("#style-area").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const { style, stylePlace, styleWear, styleRemove, styleDo } = button.dataset;
  let focusOn = "";
  if (style) {
    const [part, spot, id] = style.split(":");
    const next = [...glowData.outfit[part]];
    next[Number(spot)] = id;
    saveGlow({ outfit: { ...glowData.outfit, [part]: next } });
    focusOn = `[data-style="${style}"]`;
  } else if (stylePlace) {
    saveGlow({ outfit: randomOutfit(STYLE_PLACES.find((place) => place.id === stylePlace)) });
    startAudio();
    sounds.count();
    focusOn = `[data-style-place="${stylePlace}"]`;
  } else if (styleWear) {
    saveGlow({ outfit: structuredCloneSafe(glowData.outfits[styleWear]) });
    focusOn = `[data-style-wear="${styleWear}"]`;
  } else if (styleRemove) {
    saveGlow({ outfits: glowData.outfits.filter((_, i) => i !== Number(styleRemove)) });
    focusOn = "[data-style-remove]";
  } else if (styleDo === "save" && glowData.outfits.length < OUTFIT_MAX) {
    saveGlow({ outfits: [...glowData.outfits, structuredCloneSafe(glowData.outfit)] });
    logActivity("outfit");
    sounds.finish();
    showToast("👕 Saved to your closet!");
    glowRefresh("[data-style-wear]");
    return;
  }
  drawStyle();
  if (focusOn) document.querySelector(focusOn)?.focus({ preventScroll: true });
});


/* 10. CONFIDENCE QUESTS ----------------------------------------------------------------- */

let braveSkip = 0; // "Give me another one" moves this along

function drawBrave() {
  const key = toKey(today);
  const doneToday = logOf("brave").filter((entry) => entry.d === key).map((entry) => entry.q);
  const count = logOf("brave").length;
  const spot = luckyNumber(`${key} brave`); // the same number all day, on every device (app.js)
  const start = Math.floor(spot * BRAVE_QUESTS.length);
  const quest = BRAVE_QUESTS[(start + braveSkip) % BRAVE_QUESTS.length];
  const line = MIRROR_LINES[Math.floor(luckyNumber(`${key} mirror`) * MIRROR_LINES.length)];
  document.querySelector("#brave-area").innerHTML = `
    <div class="brave-quest">
      <span class="brave-quest__icon" aria-hidden="true">${quest.icon}</span>
      <div>
        <p class="brave-quest__text">${quest.text}</p>
        <p class="skill-tip">💡 ${quest.tip}</p>
      </div>
    </div>
    <div class="brain-start__buttons">
      ${doneToday.includes(quest.id)
        ? `<span class="penalty-done">✓ You did it! That was brave.</span>`
        : `<button class="button" type="button" data-brave="${quest.id}">I did it! (+15 XP)</button>`}
      <button class="button button--quiet" type="button" data-brave-next>Give me another one</button>
    </div>
    <p class="quiz-total">${count ? `🦁 ${plural(count, "brave thing")} done so far` : "Do your first brave thing today!"}</p>
    <div class="mirror">
      <p class="field-label">Say this in the mirror, out loud</p>
      <p class="mirror__line">“${line}”</p>
    </div>
    <p class="glow-note">These are for people you already know, like friends, family, classmates and teachers. If someone makes you feel weird or bad, you don't have to be nice. Go tell a grown-up you trust.</p>`;
}

document.querySelector("#brave-area").addEventListener("click", (event) => {
  if (event.target.closest("[data-brave-next]")) {
    braveSkip += 1;
    drawBrave();
    document.querySelector("[data-brave-next]").focus();
    return;
  }
  const button = event.target.closest("[data-brave]");
  if (!button) return;
  logActivity("brave", { q: button.dataset.brave });
  startAudio();
  if (!glowRewards()) {
    sounds.finish();
    showToast("🦁 That was brave! +15 XP");
  }
  glowRefresh("[data-brave-next]");
});


/* 11. PLUGGING IN (see hooks.js) ------------------------------------------------------------ */

function drawGlow() {
  drawGlowDaily();
  drawThirty();
  drawSleep();
  drawFace();
  drawSmile();
  drawPosture();
  drawHair();
  drawStyle();
  drawBrave();
}

addPagePart("glow", drawGlow);
addPagePart("today", drawGlowToday);

// Saved data might be old or broken, so every piece gets checked first
addSavedData("levelUp.glow", () => {
  const saved = loadJSON("levelUp.glow", {}) || {};
  const start = structuredCloneSafe(GLOW_START);
  const isTime = (time) => /^\d{2}:\d{2}$/.test(time);
  const known = (list, id) => list.some((one) => one.id === id);
  const goodOutfit = (outfit) => Boolean(outfit) && STYLE_PARTS.every((part) => Array.isArray(outfit[part.id])
    && part.choices.some(([id]) => id === outfit[part.id][0]) && known(STYLE_COLORS, outfit[part.id][1]));
  const sleep = { ...start.sleep, ...saved.sleep };
  const hair = { ...start.hair, ...saved.hair };
  glowData = {
    checks: Object.fromEntries(Object.entries(saved.checks || {}).filter(([key, ids]) => /^\d{4}-\d{2}-\d{2}$/.test(key) && Array.isArray(ids))),
    thirty: Array.isArray(saved.thirty) ? saved.thirty.slice(0, GLOW_30.length) : [],
    sleep: {
      school: isTime(sleep.school) ? sleep.school : start.sleep.school,
      home: isTime(sleep.home) ? sleep.home : start.sleep.home,
      ready: Number(sleep.ready) || start.sleep.ready,
      trip: Number(sleep.trip) || start.sleep.trip,
      hours: [9, 10, 11].includes(sleep.hours) ? sleep.hours : start.sleep.hours,
    },
    hair: {
      type: known(HAIR_TYPES, hair.type) ? hair.type : start.hair.type,
      feel: known(HAIR_FEELS, hair.feel) ? hair.feel : start.hair.feel,
      cut: known(HAIRCUTS, hair.cut) ? hair.cut : start.hair.cut,
    },
    outfit: goodOutfit(saved.outfit) ? saved.outfit : start.outfit,
    outfits: (Array.isArray(saved.outfits) ? saved.outfits : []).filter(goodOutfit).slice(0, OUTFIT_MAX),
  };
});
addSavedData("levelUp.faceLessons", () => {
  const saved = loadJSON("levelUp.faceLessons", []);
  faceLearned = new Set((Array.isArray(saved) ? saved : []).filter((id) => FACE_LESSONS.some((lesson) => lesson.id === id)));
});

addXP("glowAM", () => 10, 1);
addXP("glowPM", () => 10, 1);
addXP("glowDay", () => 20, 1);
addXP("glow30", () => 15, 1);
addXP("glow30all", () => 150, 1);
addXP("brush", () => 5, 2);
addXP("faceLesson", () => 20);
addXP("posture", () => 20, 2);
addXP("outfit", () => 5, 1);
addXP("brave", () => 15, 2);
addCoins(() => logOf("glow30all").length * GLOW_30_COINS);

addXPRule("Finish your morning or night glow list", "+10 each");
addXPRule(`Make it a glow day (${GLOW_DAY_GOAL} of ${GLOW_ALL} things)`, "+20");
addXPRule("Each day of the 30-Day Glow Up", "+15 (+150 for all 30)");
addXPRule("Learn a Face Care lesson", "+20");
addXPRule("Finish a Stand Tall workout", "+20");
addXPRule("Do a confidence quest", "+15");
addXPRule("Brush with the Smile Timer", "+5");

addBadge({ id: "firstGlow", icon: "✨", name: "First Glow", how: `Do ${GLOW_DAY_GOAL} of your ${GLOW_ALL} glow things in one day`, earned: () => glowBestStreak() >= 1 });
addBadge({ id: "glowWeek", icon: "🌟", name: "Glowing", how: "7 glow days in a row", earned: () => glowBestStreak() >= 7 });
addBadge({ id: "freshFace", icon: "🧼", name: "Fresh Face", how: "Learn every Face Care lesson", earned: () => faceLearned.size >= FACE_LESSONS.length });
addBadge({ id: "superSmile", icon: "😁", name: "Super Smile", how: "Use the Smile Timer 14 times", earned: () => logOf("brush").length >= 14 });
addBadge({ id: "standTall", icon: "🧍", name: "Stand Tall", how: "Finish 10 Stand Tall workouts", earned: () => logOf("posture").length >= 10 });
addBadge({ id: "styleStar", icon: "👕", name: "Style Star", how: "Save 5 outfits in the Style Lab", earned: () => logOf("outfit").length >= 5 });
addBadge({ id: "braveHeart", icon: "🦁", name: "Brave Heart", how: "Do 10 confidence quests", earned: () => logOf("brave").length >= 10 });
addBadge({ id: "glowedUp", icon: "👑", name: "Glowed Up", how: "Finish the 30-Day Glow Up", earned: () => logOf("glow30all").length >= 1 });
