// The people in the story: British soldiers in khaki, German soldiers in grey, and one very angry general.
// Everybody is a friendly cartoon stand-in; nobody here is a real person.
import { makeAthlete } from '/soccer-short/scene/athlete.js';

const GB = { cloth: '#81714a', trousers: 0x7a6b46, legs: 'puttees', legColor: 0x8c7c55, collar: 0x81714a, pockets: 'patch' };
const DE = { cloth: '#75807c', trousers: 0x6a7471, legs: 'jackboots', legColor: 0x3a261a, collar: 0x7f8a86, pockets: 'none', piping: 'rgba(170,40,34,0.9)' };
const khaki = 0x85754c, grey = 0x7c8783;
const gb = (o) => ({ uniform: { ...GB, scarf: o.scarf }, boots: 0x3a2417, hat: 'service', hatColor: khaki, hairStyle: 'fade', ...o });
const de = (o) => ({ uniform: { ...DE, scarf: o.scarf }, boots: 0x2b1b12, hat: 'field', hatColor: grey, hairStyle: 'fade', ...o });

export const CAST = (renderer) => {
  const make = (o) => makeAthlete(renderer, { teeth: true, ...o });
  return {
    tommy: make(gb({ skin: 0xf4b890, hair: 0xa8602c, iris: 0x3f7a9a, scarf: 0xc7362c })),
    alf: make(gb({ skin: 0xefa97e, hair: 0x3a2416, iris: 0x5b3a1c, moustache: true, scarf: 0x3d7a52 })),
    dev: make(gb({ skin: 0x9a623a, hair: 0x120d0a, iris: 0x3a2210, moustache: true })),
    barber: make(gb({ skin: 0xf2b08a, hair: 0x7a3d17, iris: 0x4f7f5a, moustache: true, moustacheSize: 1.25, scarf: 0xd9a22b })),
    hans: make(de({ skin: 0xf4b48c, hair: 0xd8a850, iris: 0x3f7a9a, scarf: 0x2f6fb0 })),
    karl: make(de({ skin: 0xeaa87c, hair: 0x4a2c18, iris: 0x4a6f4a, moustache: true })),
    otto: make(de({ skin: 0xf0b088, hair: 0x8a4a20, iris: 0x6b4526, scarf: 0xb5462f })),
    fritz: make(de({ skin: 0xf6bd97, hair: 0x9a5a28, iris: 0x4f7f5a, hairStyle: 'messy', hat: null })),
    general: make({ uniform: { cloth: '#5d5a3c', trousers: 0x55523a, legs: 'jackboots', legColor: 0x2b1a10, collar: 0xa3231f, pockets: 'patch', brass: 0xffc94d }, boots: 0x22140c, hat: 'service', hatColor: 0x6a3a2a, hairStyle: 'fade', skin: 0xf0946e, hair: 0xe9e4da, iris: 0x4a6f9a, moustache: 0xf4f0e6, moustacheSize: 1.5, build: 1.12 }),
  };
};
