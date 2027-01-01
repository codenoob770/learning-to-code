/* =============================================================
   glow-data.js: everything IN the Glow Up tab
   -------------------------------------------------------------
   Just information, like plan.js. glow.js reads it and builds the
   tab. Want a new tip, haircut or quest? Add it here!

   1. The Daily Glow checklist
   2. Face Care lessons
   3. Smile Timer
   4. Hair Helper
   5. Style Lab
   6. Stand Tall (posture)
   7. Confidence quests
   8. The 30-Day Glow Up
   9. Sleep tips

   The health tips follow the American Academy of Dermatology (skin
   and hair), the American Dental Association (teeth), and the CDC
   and the American Academy of Pediatrics (sleep).
   ============================================================= */


/* 1. THE DAILY GLOW CHECKLIST --------------------------------------
   when: which list it goes in.
   auto: these check themselves. They get a day, like "2026-12-31".
   go:   the tab where you do it, or "jump" for a spot on this tab.
   todo: different words for the card on the Today tab.             */

const GLOW_TIMES = [
  { id: "morning", icon: "☀️", name: "Morning" },
  { id: "day", icon: "🏃", name: "During the day" },
  { id: "night", icon: "🌙", name: "Night" },
];

const GLOW_HABITS = [
  { id: "sleep", when: "morning", icon: "😴", text: "Slept 9 hours or more", todo: "How long did you sleep?", jump: "sleep-panel", auto: (key) => ((habits[key] || {}).sleep || 0) >= 9 },
  { id: "faceAM", when: "morning", icon: "🧼", text: "Wash your face" },
  { id: "teethAM", when: "morning", icon: "🪥", text: "Brush for 2 minutes", jump: "smile-panel" },
  { id: "sun", when: "morning", icon: "🧴", text: "Moisturizer, plus sunscreen if you'll be outside" },
  { id: "hair", when: "morning", icon: "💇", text: "Fix your hair" },
  { id: "clothes", when: "morning", icon: "👕", text: "Put on clean clothes" },

  { id: "workout", when: "day", icon: "🏋️", text: "Finish today's workout", go: "today", auto: (key) => doneDays.has(key) },
  { id: "water", when: "day", icon: "💧", text: "Drink 8 glasses of water", go: "today", auto: (key) => ((habits[key] || {}).water || 0) >= 8 },
  { id: "brave", when: "day", icon: "🦁", text: "Do a confidence quest", jump: "brave-panel", auto: (key) => logOf("brave").some((entry) => entry.d === key) },

  { id: "shower", when: "night", icon: "🚿", text: "Shower or wash up" },
  { id: "facePM", when: "night", icon: "🧼", text: "Wash your face" },
  { id: "floss", when: "night", icon: "🧵", text: "Floss" },
  { id: "teethPM", when: "night", icon: "🪥", text: "Brush for 2 minutes", jump: "smile-panel" },
];

const GLOW_DAY_GOAL = 9; // this many out of 13 makes it a "glow day" for your streak


/* 2. FACE CARE LESSONS --------------------------------------------- */

const FACE_LESSONS = [
  { id: "wash", icon: "🧼", name: "Wash your face", level: "1 minute",
    steps: ["Wet your face with lukewarm water. Hot water dries out your skin.", "Put a little gentle face wash on your fingertips. No washcloth needed!", "Rub in soft circles for about 20 seconds: forehead, nose, cheeks and chin. Don't scrub.", "Rinse it all off, then pat dry with a clean towel. Pat, don't rub."],
    tip: "Do it in the morning, at night, and after you get sweaty. More than that can bother your skin." },
  { id: "moisturize", icon: "🧴", name: "Moisturize", level: "30 seconds",
    steps: ["Do this right after washing, while your skin is still a tiny bit damp.", "Put a pea-sized dot of moisturizer on your fingers. One that says \"fragrance-free\" is the gentlest.", "Dot it on your forehead, nose, cheeks and chin.", "Spread it out softly until you can't see it anymore."],
    tip: "It's extra helpful in winter and after the pool, because both dry out your skin." },
  { id: "sunscreen", icon: "☀️", name: "Sunscreen", level: "1 minute",
    steps: ["Pick one that says SPF 30 or more, \"broad spectrum\" and \"water resistant\".", "Put it on about 15 minutes before you go outside.", "Cover your whole face, and don't forget your ears, your neck and the tops of your feet.", "Put on more every 2 hours, and after you swim or sweat."],
    tip: "Soccer practice counts! This is one of the best things you can do for your skin for your whole life." },
  { id: "pimple", icon: "🔴", name: "I got a pimple!", level: "Stay calm",
    steps: ["Don't worry. Almost everybody gets pimples, and it doesn't mean you're dirty.", "Don't pop it or pick at it. That makes it redder, makes it last longer, and can leave a mark.", "Keep washing gently, morning and night, and keep your hands off your face.", "If you get a lot of them, or they hurt, tell a parent. A doctor can help."],
    tip: "Other people notice it way less than you think." },
  { id: "sweat", icon: "⚽", name: "After sports", level: "2 minutes",
    steps: ["Wash your face after you sweat, or just rinse it with water if you're not home yet.", "Change out of your sweaty clothes.", "After swimming, take a shower to wash off the pool water. Then moisturize.", "Wash the stuff that touches your face a lot, like hats, headbands and your pillowcase."],
    tip: "Keep a small clean towel in your sports bag, so you don't wipe your face with your shirt." },
  { id: "lips", icon: "👄", name: "Dry lips", level: "10 seconds",
    steps: ["Drink some water first.", "Put on a plain lip balm. If you'll be in the sun, get one with SPF 30.", "Try not to lick your lips. It feels good for a second, but it dries them out more.", "Put on a little more before bed."],
    tip: "If your lips crack a lot, or it hurts, show a parent." },
  { id: "skip", icon: "🚫", name: "Stuff to skip", level: "Good to know",
    steps: ["Skip anti-aging creams, like retinol, and strong acids. They're made for adults, and they can burn or peel kids' skin.", "Skip rough scrubs. They scratch your skin.", "Skip 10-step routines. Face wash, moisturizer and sunscreen are all you need.", "Ask a parent before you try something new, and test a little bit on your arm first."],
    tip: "Lots of skin care videos are really ads. Your skin is already good at being skin!" },
];


/* 3. SMILE TIMER -----------------------------------------------------
   4 parts of your mouth, 30 seconds each. That's 2 minutes!          */

const SMILE_PARTS = [
  { id: "top-left", name: "Top left" },
  { id: "top-right", name: "Top right" },
  { id: "bottom-right", name: "Bottom right" },
  { id: "bottom-left", name: "Bottom left" },
];

// What to brush during each part (10 seconds each)
const SMILE_STEPS = ["The outsides: little circles by your gums", "The insides: the side your tongue touches", "The chewing part: back and forth"];

const SMILE_TIPS = [
  "Use a pea-sized bit of fluoride toothpaste. Spit it out when you're done.",
  "Floss once a day. It cleans the spots your brush can't reach.",
  "Brush your tongue too, for fresh breath.",
  "Get a new toothbrush every 3 or 4 months, or sooner if it looks messy.",
];


/* 4. HAIR HELPER ----------------------------------------------------- */

const HAIR_TYPES = [
  { id: "straight", name: "Straight", path: "M12 3 V45", wash: "once or twice a week",
    care: "Brush or comb it in the morning. To give it some lift, dry it while you push it up with your fingers.",
    style: "A tiny bit of light styling cream helps it stay where you put it." },
  { id: "wavy", name: "Wavy", path: "M12 3 C20 10 4 17 12 24 C20 31 4 38 12 45", wash: "once or twice a week",
    care: "Comb it when it's damp, then leave it alone while it dries so the waves stay.",
    style: "Squeeze a little light cream into damp hair with your hands." },
  { id: "curly", name: "Curly", path: "M12 3 C24 5 22 15 12 14 C2 13 4 23 12 24 C22 25 22 35 12 34 C2 33 4 43 12 45", wash: "every 7 to 10 days",
    care: "Use conditioner every time. Comb it while the conditioner is still in, from the ends up to the top. Don't brush it dry!",
    style: "Put curl cream in wet hair and let it air dry. No touching until it's dry." },
  { id: "coily", name: "Coily", path: "M12 3 L18 7 L6 11 L18 15 L6 19 L18 23 L6 27 L18 31 L6 35 L18 39 L12 45", wash: "every 7 to 10 days",
    care: "Use lots of conditioner. Get tangles out gently with a wide comb while it's wet, a small part at a time.",
    style: "A moisturizer or curl cream keeps it soft. A satin pillowcase helps at night." },
];

const HAIR_FEELS = [
  { id: "normal", name: "Just right", note: "" },
  { id: "oily", name: "Oily", note: "It looks oily, so add one more wash a week. Still oily? Add one more." },
  { id: "dry", name: "Dry", note: "It feels dry, so do one less wash a week, and use conditioner every time." },
];

// hair: which avatar hair shows it (see AVATAR_CHOICES in fun.js)
const HAIRCUTS = [
  { id: "taper", name: "Low taper", hair: "short", types: ["straight", "wavy", "curly", "coily"], time: "1 minute",
    say: "Can I get a low taper, please? Leave about 2 inches on top.", morning: "Comb it, and you're done." },
  { id: "textured", name: "Messy on top", hair: "spiky", types: ["straight", "wavy"], time: "2 minutes",
    say: "Can I get it short on the sides and longer on top? Please make the top a little choppy, so I can wear it messy.", morning: "Wet it a little, then mess it up with your fingers." },
  { id: "curls", name: "Curly top", hair: "curly", types: ["wavy", "curly", "coily"], time: "2 minutes",
    say: "Can I get a low taper on the sides? Please keep my curls on top and just shape them.", morning: "Spray it with water and squeeze in a little curl cream." },
  { id: "buzz", name: "Buzz cut", hair: "buzz", types: ["straight", "wavy", "curly", "coily"], time: "0 minutes",
    say: "Can I get a buzz cut, please? A number 3 all over.", morning: "Nothing! Just remember sunscreen or a hat, because your head can burn." },
  { id: "long", name: "Long and neat", hair: "long", types: ["straight", "wavy", "curly", "coily"], time: "3 minutes",
    say: "I'm keeping it long. Can you just trim about half an inch, so the ends look neat?", morning: "Get the tangles out from the bottom up. Tie it back for sports." },
];

const HAIR_TIPS = [
  "Bring a picture to the barber. It works better than any words.",
  "Get a trim about every 4 to 8 weeks to keep the shape.",
  "Swimming? Wet your hair and wear a cap before you get in. After, rinse it right away, then use swimmers' shampoo and conditioner.",
];


/* 5. STYLE LAB --------------------------------------------------------
   Neutral colors go with everything. For the others, "hue" is the
   spot on the color wheel, from 0 to 360.                            */

const STYLE_COLORS = [
  { id: "white", name: "White", hex: "#f3f3ef", neutral: true },
  { id: "black", name: "Black", hex: "#23252b", neutral: true },
  { id: "gray", name: "Gray", hex: "#979ca6", neutral: true },
  { id: "navy", name: "Navy", hex: "#27375f", neutral: true },
  { id: "tan", name: "Tan", hex: "#cdb48c", neutral: true },
  { id: "red", name: "Red", hex: "#d43d3d", hue: 0 },
  { id: "orange", name: "Orange", hex: "#ec8433", hue: 28 },
  { id: "yellow", name: "Yellow", hex: "#f0c83c", hue: 50 },
  { id: "green", name: "Green", hex: "#3f9a5b", hue: 135 },
  { id: "sky", name: "Light blue", hex: "#7fbbe8", hue: 205 },
  { id: "blue", name: "Blue", hex: "#3468cf", hue: 222 },
  { id: "purple", name: "Purple", hex: "#7e55c0", hue: 265 },
  { id: "pink", name: "Pink", hex: "#ea88b2", hue: 335 },
];

const STYLE_PARTS = [
  { id: "top", name: "Top", choices: [["tee", "T-shirt"], ["hoodie", "Hoodie"], ["polo", "Polo"], ["jersey", "Jersey"]] },
  { id: "bottom", name: "Bottom", choices: [["jeans", "Jeans"], ["joggers", "Joggers"], ["shorts", "Shorts"]] },
  { id: "shoes", name: "Shoes", choices: [["sneakers", "Sneakers"], ["hightops", "High-tops"], ["slides", "Slides"]] },
];

const STYLE_PLACES = [
  { id: "school", icon: "🏫", name: "School", top: ["tee", "hoodie", "polo"], bottom: ["jeans", "joggers"], shoes: ["sneakers", "hightops"] },
  { id: "sports", icon: "⚽", name: "Sports", top: ["jersey", "tee"], bottom: ["shorts", "joggers"], shoes: ["sneakers"] },
  { id: "fancy", icon: "🎂", name: "Party", top: ["polo"], bottom: ["jeans"], shoes: ["sneakers", "hightops"] },
  { id: "chill", icon: "🛋️", name: "Chill day", top: ["hoodie", "tee"], bottom: ["joggers", "shorts"], shoes: ["slides", "sneakers"] },
];

const STYLE_RULES = [
  "Clean and not wrinkly beats expensive. Every time.",
  "Clothes that fit look best: not too tight, not falling off.",
  "Wipe your shoes with a damp cloth once a week.",
  "Pick one loud thing, like bright shoes. Keep the rest calm.",
  "Lay out tomorrow's outfit tonight. No morning rush!",
];


/* 6. STAND TALL -------------------------------------------------------
   Moves for the muscles that hold you up. The voice coach runs them.  */

const POSTURE_MOVES = {
  wall: { name: "Wall check", how: "Stand with your back on a wall. Your heels, bottom, shoulders and head all touch it. Feel how tall that is!", amount: 20, unit: "sec", demo: "wallTall" },
  chin: { name: "Chin tucks", how: "Look straight ahead and slide your head back, like you're making a double chin. Hold for 2 seconds.", amount: 8, unit: "reps", demo: "chinTuck" },
  angels: { name: "Wall angels", how: "Back on the wall, arms up like a goalpost. Slide your arms up, then back down, like a snow angel.", amount: 8, unit: "reps", demo: "wallAngels" },
  squeeze: { name: "Shoulder squeezes", how: "Pull your shoulders back and down, like you're holding a pencil between them. Hold for 2 seconds.", amount: 10, unit: "reps", demo: "shoulderSqueeze" },
  superman: { name: "Superman hold", how: "Lie on your stomach. Lift your arms, chest and legs a little, and hold.", amount: 15, unit: "sec", demo: "superman" },
  catCow: { name: "Cat-cow", how: "On your hands and knees, round your back up like a cat. Then let your belly sink and look up.", amount: 8, unit: "reps", demo: "catCow" },
  bridge: { name: "Bridges", how: "Lie on your back with your knees bent. Lift your hips until your body is a straight ramp.", amount: 10, unit: "reps", demo: "bridge" },
  deadBug: { name: "Dead bugs", how: "On your back, lower your opposite arm and leg slowly. Keep your back flat on the floor.", amount: 10, unit: "reps", demo: "deadBug" },
  plank: { name: "Plank", how: "Elbows under your shoulders, body in a straight line. Keep breathing!", amount: 25, unit: "sec", demo: "plank" },
  child: { name: "Child's pose", how: "Sit back on your heels and reach your arms far in front of you. Breathe slowly.", amount: 25, unit: "sec", demo: "childsPose" },
};

const POSTURE_WORKOUTS = [
  { id: "quick", icon: "⚡", name: "Quick Stand Tall", minutes: 3, show: "angels", moves: ["wall", "chin", "angels", "squeeze", "superman"] },
  { id: "full", icon: "🏛️", name: "Full Stand Tall", minutes: 7, show: "squeeze", moves: ["wall", "chin", "angels", "squeeze", "catCow", "superman", "bridge", "deadBug", "plank", "child"] },
];

const POSTURE_TIPS = [
  { icon: "🎈", text: "Walking: pretend a balloon is pulling up the top of your head." },
  { icon: "📱", text: "Using a screen: bring it up to your eyes, so your head doesn't hang down." },
  { icon: "🪑", text: "Sitting: feet flat, bottom all the way back in the chair." },
  { icon: "🎒", text: "Backpack: wear both straps, and only carry what you need." },
];


/* 7. CONFIDENCE QUESTS -------------------------------------------------
   A new one each day. They're all for people you already know.         */

const BRAVE_QUESTS = [
  { id: "hi", icon: "👋", text: "Say hi first to 3 people you know", tip: "Most people are waiting for someone else to go first." },
  { id: "eyes", icon: "👀", text: "Look someone in the eye while they talk to you", tip: "Too hard? Look at the spot between their eyebrows. They can't tell!" },
  { id: "compliment", icon: "💬", text: "Give someone a real compliment", tip: "Pick something they did, like \"That was a great pass!\"" },
  { id: "hand", icon: "✋", text: "Raise your hand in class, or share an idea", tip: "It's okay if you're wrong. Trying is the brave part." },
  { id: "name", icon: "📛", text: "Use someone's name when you say hi", tip: "People love hearing their own name." },
  { id: "loud", icon: "📣", text: "Talk a little louder and slower than usual, all day", tip: "Pretend you're talking to someone across the room." },
  { id: "thanks", icon: "🙏", text: "When someone says something nice to you, just say \"Thank you!\"", tip: "No \"it was nothing\". You earned it." },
  { id: "invite", icon: "🤝", text: "Ask someone to play or sit with you", tip: "Look for a kid who's by themselves. You could make their whole day." },
  { id: "tall", icon: "🧍", text: "Walk into a room standing tall", tip: "Shoulders back, chin level, little smile." },
  { id: "smile", icon: "😄", text: "Smile at 5 people you know", tip: "Count how many smile back!" },
  { id: "question", icon: "❓", text: "Ask a friend a question, then ask one more about their answer", tip: "People like talking to good listeners." },
  { id: "new", icon: "🌱", text: "Try something you're bad at for 10 minutes", tip: "Everyone good at it was bad at it first." },
  { id: "order", icon: "🍔", text: "Order your own food, or ask a store worker for help", tip: "Do this one with a grown-up close by." },
  { id: "proud", icon: "🏆", text: "Tell someone at home about something you're proud of", tip: "That's not bragging. That's sharing!" },
  { id: "sorry", icon: "🕊️", text: "Say sorry for something, and mean it", tip: "Say what you did, not \"sorry IF...\"" },
  { id: "teach", icon: "🧑‍🏫", text: "Teach someone something you're good at", tip: "Like a taekwondo kick, or a soccer trick." },
  { id: "handshake", icon: "🤜", text: "Give a good handshake or fist bump, with eye contact", tip: "Try it with your coach before practice." },
  { id: "joke", icon: "😂", text: "Tell someone a joke", tip: "If nobody laughs, laugh at yourself. That's confidence!" },
  { id: "three", icon: "📝", text: "Write down 3 things you like about yourself", tip: "At least 2 that aren't about how you look." },
  { id: "help", icon: "🆘", text: "Ask for help with something hard", tip: "Asking is what smart people do." },
  { id: "kind", icon: "💛", text: "Do something kind and don't tell anyone", tip: "You'll know. That's enough." },
];

const MIRROR_LINES = [
  "I work hard, and it shows.",
  "I don't have to be perfect to be great.",
  "I'm a good friend.",
  "I can do hard things.",
  "I'm getting better every day.",
  "I like being me.",
  "Mistakes help me learn.",
  "I'm strong, and I'm kind.",
  "Today I'm going to try my best.",
];


/* 8. THE 30-DAY GLOW UP -------------------------------------------------
   One a day. Miss a day? Just keep going where you stopped.            */

const GLOW_30 = [
  { icon: "🧼", text: "Do the \"Wash your face\" lesson in Face Care" },
  { icon: "😴", text: "Fill in the Sleep Planner, and go to bed on time tonight" },
  { icon: "🪥", text: "Use the Smile Timer in the morning AND at night" },
  { icon: "🧍", text: "Do the Quick Stand Tall workout" },
  { icon: "👋", text: "Say hi first to 3 people you know" },
  { icon: "👕", text: "Try on your clothes. Ask a parent what to do with ones that don't fit" },
  { icon: "🏋️", text: "Finish today's workout, then drink a big glass of water" },
  { icon: "💇", text: "Fill in the Hair Helper and try one new way to wear your hair" },
  { icon: "🧵", text: "Floss today, and try to keep it going" },
  { icon: "🌟", text: "Day 10! Try to get a Glow Score of 70 or more today" },
  { icon: "👟", text: "Clean your shoes" },
  { icon: "🥦", text: "Eat 3 different colors of fruits and veggies" },
  { icon: "💬", text: "Give 2 real compliments" },
  { icon: "🛏️", text: "Put a clean pillowcase on your pillow" },
  { icon: "🧍", text: "Do the Full Stand Tall workout" },
  { icon: "📵", text: "Screens off 1 hour before bed" },
  { icon: "🎨", text: "Make 3 outfits in the Style Lab, and wear one" },
  { icon: "☀️", text: "Do the \"Sunscreen\" lesson in Face Care" },
  { icon: "👀", text: "Practice eye contact in 3 talks today" },
  { icon: "🌟", text: "Day 20! Drink 8 glasses of water and finish your workout" },
  { icon: "✂️", text: "Trim your nails and clean under them" },
  { icon: "🧹", text: "Clean your room for 15 minutes" },
  { icon: "🏆", text: "Tell someone at home about something you're proud of" },
  { icon: "😴", text: "Sleep 10 hours tonight" },
  { icon: "⚽", text: "Play outside for 30 minutes" },
  { icon: "🤝", text: "Ask someone to play or sit with you" },
  { icon: "📝", text: "Write down 3 things you like about yourself" },
  { icon: "🎒", text: "Lay out your outfit and pack your bag tonight" },
  { icon: "🧑‍🏫", text: "Teach someone in your family your favorite glow up tip" },
  { icon: "👑", text: "Day 30! Get a Glow Score of 80 or more. You did it!" },
];


/* 9. SLEEP TIPS ----------------------------------------------------------- */

const SLEEP_TIPS = [
  { icon: "📵", text: "Screens off 1 hour before bed. Charge your iPad outside your room." },
  { icon: "🌑", text: "Keep your room dark, quiet and a little cool." },
  { icon: "🔁", text: "Go to bed and wake up at about the same time every day, even on weekends." },
  { icon: "🥤", text: "No soda, energy drinks or iced tea. Caffeine keeps you awake." },
  { icon: "🥱", text: "Hard to wake up, or sleepy at school? Go to bed 15 minutes earlier this week." },
];
