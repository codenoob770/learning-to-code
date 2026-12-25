// Everything the pet says and draws. Change or add lines here!
const WORDS = {
  hello: ['Beep boop! Hi!', 'I live here now.', 'Right-click me!'],
  love: ['Hehe!', 'That tickles!', '<3', 'More please!', 'Best human ever.'],
  yum: ['Yum!', 'Crunchy!', 'Battery: 100%!', 'Got any more?'],
  held: ['Wheee!', 'Put me down!', 'I can see my house from here!', 'I\'m flying!'],
  dizzy: ['Whoa...', 'Everything is spinning.', 'Again! Again!', 'Error 404: balance not found.'],
  wake: ['Huh? I\'m awake!', 'Five more minutes...', 'I was charging!'],
  code: ['Fixing a bug...', 'Making a bug...', 'It works on my screen!', 'Almost done. Maybe.'],
  bored: ['What are you doing?', 'Drink some water!', 'Nice wallpaper.', 'Are we winning?', 'Boop.', 'La la la...'],
  goal: ['GOOOAL!', 'Top corner!', 'Nutmeg!', 'And the crowd goes wild!'],
  paint: ['Oops, stepped in paint.', 'I\'m decorating!', 'It\'s called art.'],
  magnet: ['Ooh, a mouse!', 'Magnet time!', 'Come here, you!'],
  gotcha: ['Got it! This way!', 'Mine now! Hehe.', 'Follow me!'],
  letGo: ['OK, OK, you can have it.', 'Fine, take it back!', 'You\'re strong!'],
  missed: ['Too fast for me!', 'Next time, mouse.'],
  notes: [
    'To do:\n1. Beep\n2. Boop\n3. Nap',
    'You\'re doing great. This note is proof.',
    'I counted every pixel on your screen. There are a lot.',
    'Reminder: stretch! I can\'t. I don\'t have knees.',
    'Why did the robot go on vacation? To recharge.',
    'Why was the computer cold? It left its Windows open.',
    'IOU: 1 snack',
    'I hid something on your screen. It was me.',
    'Dear human, please throw the ball. Love, me.',
    'Today\'s weather: indoors.',
    'What\'s a robot\'s favorite snack? Computer chips.',
    'Plot twist: YOU are MY pet.',
  ],
  drawingTitles: ['I made this for you!', 'Put it on the fridge.', 'It\'s modern art.'],
};

// Pixel drawings. Each letter is a color and a dot is empty.
const PAINTS = { r: '#ff5d73', p: '#ff7ab6', y: '#ffc93c', g: '#2ecc71', b: '#4aa8ff', v: '#6a5cff', t: '#19c3b2', w: '#ffffff', k: '#1d1b3a', o: '#ff9f43' };
const DRAWINGS = [
  ['..........', '.rr...rr..', 'rrrr.rrrr.', 'rprrrrrrr.', 'rrrrrrrrr.', '.rrrrrrr..', '..rrrrr...', '...rrr....', '....r.....', '..........'],
  ['..........', '...kkkk...', '..kwwwwk..', '.kwwkkwwk.', '.kwkkkkwk.', '.kwwkkwwk.', '.kkwwwwkk.', '..kwwwwk..', '...kkkk...', 'gggggggggg'],
  ['bbbbbbbyyb', 'bbbbbbbyyb', 'bbwwbbbbbb', 'bwwwwbbbbb', 'bbbbbbbbbb', 'bbbbrrbbbb', 'bbbrrrrbbb', 'bbbwwwwbbb', 'gggwkkwggg', 'gggggggggg'],
  ['....y.....', '....k.....', '.kkkkkkkk.', '.kwwwwwwk.', 'pkwtkktwkp', 'pkwkttkwkp', '.kkkkkkkk.', '...vvvv...', '...vvvv...', '...t..t...'],
];
if (typeof module !== 'undefined') module.exports = { WORDS, DRAWINGS, PAINTS };
