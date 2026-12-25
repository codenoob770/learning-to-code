const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { PermissionFlagsBits: P, PermissionsBitField } = require('discord.js');
const { createBot } = require('./bot');
const { createStore } = require('./lib/store');
const { createChat, split } = require('./lib/chat');
const { createLevels, levelFor } = require('./lib/levels');
const { createModeration } = require('./lib/moderation');
const { winnerOf, landing, botMove } = require('./lib/games');
const { BOT_PERMISSIONS, ROLES } = require('./lib/setup');
const config = require('./config');
const questions = require('./questions');

const newStore = () => createStore(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bot-')), 'data.json'));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function fakeMember(id = 'u1', permissions = []) {
  const added = [];
  return { id, displayName: id, added, permissions: new PermissionsBitField(permissions), guild: { id: 'g1', name: 'Test' }, roles: { add: async (role) => { added.push(role); } } };
}

let nextId = 1;
function fakeInteraction(kind, name, { user = 'u1', permissions = [], options = {} } = {}) {
  const sent = [];
  const push = async (message) => { sent.push(message); };
  const get = (key) => options[key] ?? null;
  return {
    id: String(nextId++), sent, guildId: 'g1', channelId: 'c1', guild: { id: 'g1', name: 'Test' }, user: { id: user }, member: fakeMember(user, permissions),
    memberPermissions: new PermissionsBitField(permissions), client: { user: { id: 'bot' } }, commandName: name, customId: name,
    isChatInputCommand: () => kind === 'command', isButton: () => kind === 'button', isModalSubmit: () => false,
    options: { getUser: get, getMember: get, getString: get, getInteger: get }, reply: push, update: push, editReply: push, deferReply: async () => {},
  };
}
const buttonsOf = (message) => message.components.flatMap((row) => row.toJSON().components);

test('trivia questions are complete and fit on Discord buttons', () => {
  for (const item of questions) {
    assert.ok(item.q && item.fact, item.q);
    assert.strictEqual(new Set(item.answers).size, 4, item.q);
    for (const text of item.answers) assert.ok(text.length <= 77, text);
  }
});

test('commands are valid, unique, and only for servers', () => {
  const { commands } = createBot({ store: newStore(), anthropic: null });
  assert.strictEqual(new Set(commands.map((c) => c.name)).size, commands.length);
  assert.ok(commands.length <= 100);
  assert.ok(commands.every((c) => c.contexts.length === 1 && c.contexts[0] === 0));
});

test('the bot never asks for Administrator, and setup roles never outrank it', () => {
  assert.ok(!BOT_PERMISSIONS.includes(P.Administrator));
  for (const role of ROLES) for (const permission of role.permissions ?? []) assert.ok(BOT_PERMISSIONS.includes(permission), role.name);
});

test('people without permission cannot use admin or mod commands', async () => {
  const bot = createBot({ store: newStore(), anthropic: null });
  for (const name of ['setup', 'setup-undo', 'create', 'ban', 'kick', 'warn', 'clear', 'lock']) {
    const interaction = fakeInteraction('command', name);
    await bot.onInteraction(interaction);
    assert.match(interaction.sent[0].content, /don't have permission/, name);
  }
  const button = fakeInteraction('button', 'setup:undo');
  await bot.onInteraction(button);
  assert.match(button.sent[0].content, /Only admins/);
});

test('help fits inside Discord\'s limits', async () => {
  const bot = createBot({ store: newStore(), anthropic: null });
  const help = fakeInteraction('command', 'help');
  await bot.onInteraction(help);
  for (const field of help.sent[0].embeds[0].toJSON().fields) assert.ok(field.value.length <= 1024, field.name);
});

test('trivia gives XP for right answers only, with one guess each', async () => {
  const store = newStore();
  const bot = createBot({ store, anthropic: null, roundMs: 40 });
  const start = fakeInteraction('command', 'trivia');
  await bot.onInteraction(start);
  const question = questions.find((item) => start.sent[0].embeds[0].toJSON().description === `**${item.q}**`);
  const choices = buttonsOf(start.sent[0]);
  const right = choices.find((b) => b.label.slice(3) === question.answers[0]);
  const wrong = choices.find((b) => b !== right);
  await bot.onInteraction(fakeInteraction('button', right.custom_id, { user: 'winner' }));
  await bot.onInteraction(fakeInteraction('button', wrong.custom_id, { user: 'loser' }));
  const again = fakeInteraction('button', right.custom_id, { user: 'loser' });
  await bot.onInteraction(again);
  assert.match(again.sent[0].content, /already guessed/);
  await wait(80);
  assert.strictEqual(store.guild('g1').users.winner.xp, 20);
  assert.strictEqual(store.guild('g1').users.loser, undefined);
  assert.ok(buttonsOf(start.sent[1]).every((b) => b.disabled));
});

test('board games spot every kind of win, and the bot wins or blocks', () => {
  const _ = null;
  assert.strictEqual(winnerOf('tictactoe', [0, 0, 0, 1, 1, _, _, _, _]), 0);
  assert.strictEqual(winnerOf('tictactoe', [1, 0, 0, _, 1, _, _, _, 1]), 1);
  assert.strictEqual(winnerOf('tictactoe', [0, 0, 1, 0, 1, _, 1, _, _]), 1);
  assert.strictEqual(winnerOf('tictactoe', [0, 0, 1, 1, 1, 0, 0, 0, 1]), null);
  assert.strictEqual(botMove('tictactoe', [1, 1, _, 0, 0, _, _, _, _]), 2);
  assert.strictEqual(botMove('tictactoe', [0, 0, _, _, 1, _, _, _, _]), 2);
  const four = Array(42).fill(null);
  for (const column of [0, 1, 2]) four[landing('connect4', four, column)] = 0;
  assert.strictEqual(botMove('connect4', four), 3);
  // Pieces at the end of one row and the start of the next aren't in a line.
  const wrap = Array(42).fill(null);
  for (const cell of [5, 6, 7, 8]) wrap[cell] = 0;
  assert.strictEqual(winnerOf('connect4', wrap), null);
  for (let i = 0; i < 6; i++) four[landing('connect4', four, 6)] = i % 2;
  assert.strictEqual(landing('connect4', four, 6), -1);
});

test('a full tic-tac-toe game against the bot always finishes', async () => {
  const bot = createBot({ store: newStore(), anthropic: null });
  for (let round = 0; round < 30; round++) {
    const start = fakeInteraction('command', 'tictactoe');
    await bot.onInteraction(start);
    let screen = start.sent[0];
    for (let turn = 0; turn < 5 && /your turn/.test(screen.content); turn++) {
      const free = buttonsOf(screen).find((b) => !b.disabled);
      const move = fakeInteraction('button', free.custom_id);
      await bot.onInteraction(move);
      screen = move.sent[0];
    }
    assert.match(screen.content, /wins!|tie!/);
  }
});

test('levels: XP cooldown, level roles, and the daily streak', async () => {
  let time = Date.parse('2026-01-01T12:00:00Z');
  const store = newStore();
  store.guild('g1').levelRoles = { 1: 'role1', 5: 'role5' };
  const levels = createLevels({ store, now: () => time });
  const member = fakeMember();
  assert.strictEqual(levelFor(49), 0);
  assert.strictEqual(await levels.giveSometimes(member, 60, 'chat'), 1);
  assert.strictEqual(await levels.giveSometimes(member, 5000, 'chat'), null);
  assert.strictEqual(store.guild('g1').users.u1.xp, 60);
  assert.deepStrictEqual(member.added, ['role1']);
  const daily = levels.commands.find((c) => c.data.name === 'daily').run;
  const claim = async () => { const i = fakeInteraction('command', 'daily'); await daily(i); return i.sent[0].content ?? i.sent[0]; };
  assert.match(await claim(), /\+50 XP/);
  assert.match(await claim(), /already got/);
  time += 24 * 3600_000;
  assert.match(await claim(), /\+60 XP.*2 days/);
  time += 3 * 24 * 3600_000;
  assert.match(await claim(), /\+50 XP.*1 day\./);
});

test('mods cannot act on themselves, the owner, or anyone with an equal or higher role', async () => {
  const mod = createModeration({ store: newStore(), config });
  const warn = mod.commands.find((c) => c.data.name === 'warn').run;
  const attempt = async (target, compare = 1) => {
    const interaction = fakeInteraction('command', 'warn', { user: 'mod', options: { user: target } });
    interaction.guild = { id: 'g1', name: 'Test', ownerId: 'owner', channels: { cache: new Map() } };
    interaction.member = { roles: { highest: { comparePositionTo: () => compare } } };
    await warn(interaction);
    return interaction.sent[0];
  };
  const timeouts = [];
  const target = { id: 'x', manageable: true, roles: { highest: {} }, send: async () => {}, timeout: async (ms) => { timeouts.push(ms); } };
  assert.match(await attempt({ ...target, id: 'mod' }), /yourself/);
  assert.match(await attempt({ ...target, id: 'owner' }), /owner/);
  assert.match(await attempt(target, 0), /same as yours or higher/);
  assert.match(await attempt({ ...target, manageable: false }), /above mine/);
  assert.match(await attempt(target), /1 warning\./);
  await attempt(target);
  assert.match(await attempt(target), /timed out for 1 hour/);
  assert.deepStrictEqual(timeouts, [3600_000]);
});

function fakeClaude() {
  const calls = [];
  const answer = async (request) => { calls.push(request); return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'hello' }] }; };
  return { calls, beta: { messages: { create: answer, toolRunner: answer } } };
}

test('chat remembers the conversation and stops at the daily limits', async () => {
  let day = '2026-01-01';
  const anthropic = fakeClaude();
  const chat = createChat({ anthropic, store: newStore(), config: { ...config, chatRepliesPerDay: 3, chatRepliesPerPersonPerDay: 2 }, today: () => day });
  assert.strictEqual(await chat.reply('c1', fakeMember('a'), 'one'), 'hello');
  await chat.reply('c1', fakeMember('a'), 'two');
  assert.deepStrictEqual(anthropic.calls[1].messages.map((m) => m.content), ['a: one', 'hello', 'a: two']);
  assert.match(await chat.reply('c1', fakeMember('a'), 'three'), /You've used all/);
  await chat.reply('c2', fakeMember('b'), 'hi');
  assert.match(await chat.reply('c2', fakeMember('c'), 'hi'), /used up all/);
  assert.strictEqual(anthropic.calls.length, 3);
  day = '2026-01-02';
  assert.strictEqual(await chat.reply('c1', fakeMember('a'), 'new day'), 'hello');
});

test('chat only gets the channel and role tools when the person is allowed', async () => {
  const anthropic = fakeClaude();
  const chat = createChat({ anthropic, store: newStore(), config });
  await chat.reply('c1', fakeMember('a'), 'make a channel');
  assert.strictEqual(anthropic.calls[0].tools, undefined);
  const admin = fakeMember('b', [P.ManageChannels]);
  await chat.reply('c1', admin, 'make a channel');
  assert.deepStrictEqual(anthropic.calls[1].tools.map((t) => t.name), ['create_channel']);
  admin.permissions = new PermissionsBitField();
  await assert.rejects(anthropic.calls[1].tools[0].run({ name: 'x', kind: 'text' }), /isn't allowed/);
});

test('long answers are split without losing words', () => {
  const text = Array.from({ length: 900 }, (_, i) => `word${i}`).join(' ');
  const parts = split(text);
  assert.ok(parts.every((p) => p.length > 0 && p.length <= 2000));
  assert.strictEqual(parts.join(' '), text);
});
