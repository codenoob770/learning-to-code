const test = require('node:test');
const assert = require('node:assert');
const { clamp, stepToward, slide, pickWeighted, throwSpeed } = require('./pet/logic');
const { WORDS, DRAWINGS, PAINTS } = require('./pet/words');

test('walking gets there without overshooting', () => {
  const thing = { x: 0, y: 0 };
  assert.strictEqual(stepToward(thing, 30, 40, 25), false);
  assert.deepStrictEqual([thing.x, thing.y].map(Math.round), [15, 20]);
  assert.strictEqual(stepToward(thing, 30, 40, 100), true);
  assert.deepStrictEqual(thing, { x: 30, y: 40 });
});

test('thrown things bounce, stay on the screen, and stop', () => {
  const walls = { left: 0, right: 100, top: 0, bottom: 100 };
  const thing = { x: 50, y: 50, vx: 1800, vy: -1700 };
  let speed;
  for (let i = 0; i < 600; i++) {
    speed = slide(thing, 1 / 60, walls, 1.6);
    assert.ok(thing.x >= 0 && thing.x <= 100 && thing.y >= 0 && thing.y <= 100);
  }
  assert.ok(speed < 1);
});

test('picking respects the weights', () => {
  assert.strictEqual(pickWeighted({ a: 1, b: 0, c: 1 }, () => 0), 'a');
  assert.strictEqual(pickWeighted({ a: 1, b: 0, c: 1 }, () => 0.999), 'c');
  for (let i = 0; i < 500; i++) assert.notStrictEqual(pickWeighted({ a: 1, b: 0, c: 3 }), 'b');
});

test('throw speed uses only the last moment and has a limit', () => {
  const at = (x, time) => ({ x, y: 0, time });
  assert.strictEqual(Math.round(throwSpeed([at(0, 0), at(900, 500), at(920, 550), at(940, 590)], 600).vx), 500);
  assert.deepStrictEqual(throwSpeed([at(0, 0), at(900, 100)], 900), { vx: 0, vy: 0 });
  assert.ok(throwSpeed([at(0, 580), at(5000, 590)], 600).vx <= 1800);
});

test('clamp copes with a space that is too small', () => assert.strictEqual(clamp(5, 10, 0), 10));

test('drawings are 10 by 10 and use real colors, and no line is empty', () => {
  for (const drawing of DRAWINGS) {
    assert.strictEqual(drawing.length, 10);
    for (const row of drawing) assert.ok(row.length === 10 && [...row].every((c) => c === '.' || PAINTS[c]), row);
  }
  for (const lines of Object.values(WORDS)) assert.ok(lines.length > 0 && lines.every(Boolean));
});
