const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createGame } = require('./bot');
const questions = require('./questions');

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const tempScores = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'trivia-')), 'scores.json');

let nextId = 1;
function fake(kind, value, userId = 'u1', guildId = 'g1', channelId = 'c1') {
  const sent = { replies: [], edits: [] };
  return {
    id: String(nextId++), sent, guildId, channelId, user: { id: userId },
    commandName: kind === 'command' ? value : undefined,
    customId: kind === 'button' ? value : undefined,
    isButton: () => kind === 'button',
    isChatInputCommand: () => kind === 'command',
    reply: async (message) => { sent.replies.push(message); },
    editReply: async (message) => { sent.edits.push(message); },
  };
}
const buttonsOf = (message) => message.components[0].toJSON().components;
const embedOf = (message) => message.embeds[0].toJSON();

function rightAndWrong(start) {
  const message = start.sent.replies[0];
  const question = questions.find((item) => embedOf(message).description === `**${item.q}**`);
  const all = buttonsOf(message);
  const right = all.find((b) => b.label.slice(3) === question.answers[0]);
  return { right: right.custom_id, wrong: all.find((b) => b !== right).custom_id };
}

test('every question is complete and fits on Discord buttons', () => {
  for (const item of questions) {
    assert.ok(item.q && item.fact, item.q);
    assert.strictEqual(item.answers.length, 4, item.q);
    assert.strictEqual(new Set(item.answers).size, 4, item.q);
    for (const text of item.answers) assert.ok(text.length <= 77, text);
  }
  assert.strictEqual(new Set(questions.map((item) => item.q)).size, questions.length);
});

test('right guess scores, wrong guess does not, and only the first guess counts', async () => {
  const scoresFile = tempScores();
  const game = createGame({ scoresFile, roundMs: 40 });
  const start = fake('command', 'trivia');
  await game.handle(start);
  const { right, wrong } = rightAndWrong(start);

  await game.handle(fake('button', right, 'winner'));
  await game.handle(fake('button', wrong, 'loser'));
  const secondTry = fake('button', right, 'loser');
  await game.handle(secondTry);
  assert.match(secondTry.sent.replies[0].content, /already guessed/);

  await wait(80);
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(scoresFile, 'utf8')), { g1: { winner: 1 } });
  assert.match(embedOf(start.sent.edits[0]).description, /<@winner>/);
  assert.ok(buttonsOf(start.sent.edits[0]).every((b) => b.disabled));

  const late = fake('button', right, 'late');
  await game.handle(late);
  assert.match(late.sent.replies[0].content, /over/);
});

test('one round per channel, and a new one can start afterwards', async () => {
  const game = createGame({ scoresFile: tempScores(), roundMs: 40 });
  await game.handle(fake('command', 'trivia'));
  const second = fake('command', 'trivia');
  await game.handle(second);
  assert.match(second.sent.replies[0].content, /already going/);
  const otherChannel = fake('command', 'trivia', 'u1', 'g1', 'c2');
  await game.handle(otherChannel);
  assert.ok(otherChannel.sent.replies[0].embeds);
  await wait(80);
  const third = fake('command', 'trivia');
  await game.handle(third);
  assert.ok(third.sent.replies[0].embeds);
  await wait(80);
});

test('leaderboard is sorted, per server, and survives a restart', async () => {
  const scoresFile = tempScores();
  fs.writeFileSync(scoresFile, JSON.stringify({ g1: { a: 1, b: 5 }, g2: { c: 9 } }));
  const board = fake('command', 'leaderboard');
  await createGame({ scoresFile }).handle(board);
  assert.strictEqual(embedOf(board.sent.replies[0]).description, '🥇 <@b>: 5 points\n🥈 <@a>: 1 point');
  const empty = fake('command', 'leaderboard', 'u1', 'g3');
  await createGame({ scoresFile }).handle(empty);
  assert.match(embedOf(empty.sent.replies[0]).description, /No points yet/);
});
