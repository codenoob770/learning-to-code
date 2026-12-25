const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, LabelBuilder, ModalBuilder, SlashCommandBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');
const questions = require('../questions');

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const GAME_LIFE = 15 * 60_000; // unfinished games are forgotten after this long

const EIGHT_BALL = ['Yes, 100%.', 'Definitely.', 'Looks good!', 'Probably.', 'Ask again later.', 'Hmm, not sure.', 'I can\'t tell you that yet.', 'Don\'t count on it.', 'Nope.', 'Very doubtful.', 'In your dreams! 😂'];
const WOULD_YOU_RATHER = [
  ['be able to fly', 'be invisible'], ['always be 10 minutes late', 'always be 20 minutes early'], ['play in a World Cup final', 'win an Olympic gold medal'],
  ['have a pet dragon', 'be a dragon'], ['only eat pizza', 'never eat pizza again'], ['talk to animals', 'speak every language'], ['live in space', 'live under the sea'],
  ['give up video games', 'give up music'], ['score an amazing goal', 'make an amazing save'], ['time travel to the past', 'time travel to the future'],
  ['have super speed', 'have super strength'], ['never need sleep', 'never need food'],
];
const TRUTHS = [
  'What\'s the most embarrassing song you like?', 'What\'s a food everyone loves but you don\'t?', 'What\'s the silliest thing you were ever scared of?', 'What\'s your most useless talent?',
  'Which game have you spent way too many hours on?', 'What\'s the worst haircut you ever had?', 'What\'s the funniest dream you remember?', 'If you could swap lives with anyone for a day, who would it be?',
];
const DARES = [
  'Type your next 3 messages with your eyes closed.', 'Talk only in emojis for 5 minutes.', 'Say something nice about everyone who\'s online.', 'Write a 4-line poem about a sandwich.',
  'Talk like a pirate for your next 5 messages.', 'Tell your best (or worst) joke right now.', 'Describe your day like a sports commentator.', 'Change your status to "I love broccoli" for an hour.',
];

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---- Board games. Tic-tac-toe and Connect 4 use the same rules code. ----
const BOARDS = {
  tictactoe: { title: 'Tic-tac-toe', cols: 3, rows: 3, need: 3, marks: ['❌', '⭕'], xp: 10 },
  connect4: { title: 'Connect 4', cols: 7, rows: 6, need: 4, marks: ['🔴', '🟡'], xp: 20 },
};

function winnerOf(kind, cells) {
  const { cols, rows, need } = BOARDS[kind];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const mark = cells[y * cols + x];
      if (mark === null) continue;
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
        const endX = x + dx * (need - 1);
        const endY = y + dy * (need - 1);
        if (endX < 0 || endX >= cols || endY >= rows) continue;
        if (Array.from({ length: need }, (_, i) => cells[(y + dy * i) * cols + x + dx * i]).every((m) => m === mark)) return mark;
      }
    }
  }
  return null;
}

// Where a move lands, or -1 if it isn't allowed. In Connect 4 a move is a column.
function landing(kind, cells, move) {
  const { cols, rows } = BOARDS[kind];
  if (kind === 'tictactoe') return cells[move] === null ? move : -1;
  for (let y = rows - 1; y >= 0; y--) if (cells[y * cols + move] === null) return y * cols + move;
  return -1;
}

const movesFor = (kind, cells) => Array.from({ length: kind === 'tictactoe' ? 9 : 7 }, (_, i) => i).filter((m) => landing(kind, cells, m) >= 0);

// The bot wins if it can, blocks if it must, and otherwise likes the middle.
function botMove(kind, cells) {
  const moves = movesFor(kind, cells);
  for (const mark of [1, 0]) {
    const best = moves.find((m) => {
      const next = [...cells];
      next[landing(kind, cells, m)] = mark;
      return winnerOf(kind, next) === mark;
    });
    if (best !== undefined) return best;
  }
  const middle = kind === 'tictactoe' ? 4 : 3;
  return moves.includes(middle) && Math.random() < 0.7 ? middle : pick(moves);
}

function createGames({ levels, roundMs = 15_000 }) {
  const games = new Map();
  const rounds = new Map(); // one trivia question at a time in each channel
  let deck = [];

  function remember(id, game) {
    games.set(id, game);
    setTimeout(() => games.delete(id), GAME_LIFE).unref();
    return game;
  }
  const expired = (interaction) => interaction.reply({ content: 'That game is over. Start a new one!', flags: 64 });

  function trivia(interaction) {
    const { channelId } = interaction;
    if (rounds.has(channelId)) return interaction.reply({ content: 'A question is already going here. Answer that one first! ⚽', flags: 64 });
    if (deck.length === 0) deck = shuffle(questions); // no repeats until all are used
    const question = deck.pop();
    const round = { id: interaction.id, question, options: shuffle(question.answers), guesses: new Map() };
    rounds.set(channelId, round);
    setTimeout(() => finishTrivia(interaction, round).catch((error) => console.error('Could not finish a trivia round:', error.message)), roundMs);
    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(0x2ecc71).setTitle('⚽ Soccer trivia').setDescription(`**${question.q}**`).setFooter({ text: `${roundMs / 1000} seconds. One guess each!` })],
      components: [triviaButtons(round, false)],
    });
  }

  const triviaButtons = (round, over) => new ActionRowBuilder().addComponents(round.options.map((text, i) => new ButtonBuilder()
    .setCustomId(`trivia:${round.id}:${i}`).setLabel(`${'ABCD'[i]}. ${text}`).setDisabled(over)
    .setStyle(!over ? ButtonStyle.Primary : text === round.question.answers[0] ? ButtonStyle.Success : ButtonStyle.Secondary)));

  function triviaGuess(interaction, [roundId, index]) {
    const round = rounds.get(interaction.channelId);
    if (round?.id !== roundId) return interaction.reply({ content: 'That question is over. Type /trivia for a new one!', flags: 64 });
    if (round.guesses.has(interaction.user.id)) return interaction.reply({ content: 'You already guessed! One guess each. 😄', flags: 64 });
    const guess = round.options[Number(index)];
    round.guesses.set(interaction.user.id, { guess, member: interaction.member });
    return interaction.reply({ content: `Locked in: **${guess}** 🔒`, flags: 64 });
  }

  async function finishTrivia(interaction, round) {
    rounds.delete(interaction.channelId);
    const { q, answers: [correct], fact } = round.question;
    const winners = [...round.guesses.values()].filter(({ guess }) => guess === correct).map(({ member }) => member);
    for (const member of winners) await levels.give(member, 20);
    // Only names the first 20, so the message never gets too long.
    const names = winners.slice(0, 20).map((m) => `<@${m.id}>`).join(' ') + (winners.length > 20 ? ` and ${winners.length - 20} more` : '');
    const result = winners.length > 0 ? `🎉 +20 XP: ${names}` : round.guesses.size > 0 ? 'Nobody got it this time!' : 'Nobody answered!';
    await interaction.editReply({
      embeds: [new EmbedBuilder().setColor(0xf1c40f).setTitle('⚽ Time\'s up!').setDescription(`**${q}**\n\n✅ **${correct}**\n${fact}\n\n${result}`)],
      components: [triviaButtons(round, true)],
    });
  }

  const startBoard = (kind) => (interaction) => {
    const { cols, rows } = BOARDS[kind];
    const rival = interaction.options.getUser('opponent');
    if (rival?.id === interaction.user.id) return interaction.reply({ content: 'You can\'t play against yourself! Leave it empty to play against me.', flags: 64 });
    if (rival?.bot && rival.id !== interaction.client.user.id) return interaction.reply({ content: 'That bot doesn\'t know how to play. Leave it empty to play against me!', flags: 64 });
    const game = remember(interaction.id, {
      kind, id: interaction.id, cells: Array(cols * rows).fill(null), turn: 0,
      players: [interaction.user.id, rival?.id ?? interaction.client.user.id], againstBot: !rival || rival.id === interaction.client.user.id,
    });
    return interaction.reply(showBoard(game));
  };

  function showBoard(game, ending) {
    const { title, cols, rows, marks } = BOARDS[game.kind];
    const status = ending ?? `${marks[game.turn]} <@${game.players[game.turn]}>, it's your turn!`;
    const button = (move, label) => new ButtonBuilder().setCustomId(`board:${game.id}:${move}`).setStyle(ButtonStyle.Secondary).setDisabled(Boolean(ending) || landing(game.kind, game.cells, move) < 0).setLabel(label);
    const row = (moves, label) => new ActionRowBuilder().addComponents(moves.map((m) => button(m, label(m))));
    const heading = `**${title}**: ${marks[0]} <@${game.players[0]}> vs ${marks[1]} <@${game.players[1]}>`;
    if (game.kind === 'tictactoe') {
      const label = (m) => (game.cells[m] === null ? '\u200b' : marks[game.cells[m]]);
      return { content: `${heading}\n${status}`, components: [[0, 1, 2], [3, 4, 5], [6, 7, 8]].map((moves) => row(moves, label)) };
    }
    const lines = Array.from({ length: rows }, (_, y) => game.cells.slice(y * cols, (y + 1) * cols).map((m) => (m === null ? '⚪' : marks[m])).join(''));
    return { content: `${heading}\n${lines.join('\n')}\n1️⃣2️⃣3️⃣4️⃣5️⃣6️⃣7️⃣\n${status}`, components: [[0, 1, 2, 3], [4, 5, 6]].map((moves) => row(moves, (m) => String(m + 1))) };
  }

  async function playBoard(interaction, [gameId, move]) {
    const game = games.get(gameId);
    if (!game) return expired(interaction);
    if (!game.players.includes(interaction.user.id)) return interaction.reply({ content: 'This isn\'t your game. Start your own!', flags: 64 });
    if (game.players[game.turn] !== interaction.user.id) return interaction.reply({ content: 'It\'s not your turn yet!', flags: 64 });
    const spot = landing(game.kind, game.cells, Number(move));
    if (spot < 0) return interaction.reply({ content: 'You can\'t go there.', flags: 64 });

    let ending = place(game, spot);
    if (!ending && game.againstBot) ending = place(game, landing(game.kind, game.cells, botMove(game.kind, game.cells)));
    if (ending) games.delete(gameId);
    if (ending && winnerOf(game.kind, game.cells) === game.players.indexOf(interaction.user.id)) {
      await levels.giveSometimes(interaction.member, BOARDS[game.kind].xp, 'game');
    }
    return interaction.update(showBoard(game, ending));
  }

  // Puts a piece down and returns the final message if that ended the game.
  function place(game, spot) {
    game.cells[spot] = game.turn;
    if (winnerOf(game.kind, game.cells) !== null) return `🎉 <@${game.players[game.turn]}> wins!`;
    if (!game.cells.includes(null)) return '🤝 It\'s a tie!';
    game.turn = 1 - game.turn;
    return undefined;
  }

  const RPS = { rock: ['🪨', 'scissors'], paper: ['📄', 'rock'], scissors: ['✂️', 'paper'] };
  function rps(interaction) {
    return interaction.reply({
      content: 'Rock, paper, scissors... 👊',
      components: [new ActionRowBuilder().addComponents(Object.entries(RPS).map(([name, [emoji]]) => new ButtonBuilder().setCustomId(`rps:${interaction.user.id}:${name}`).setLabel(name).setEmoji(emoji).setStyle(ButtonStyle.Primary)))],
    });
  }
  async function rpsPlay(interaction, [userId, mine]) {
    if (interaction.user.id !== userId) return interaction.reply({ content: 'This isn\'t your game. Type /rps to play!', flags: 64 });
    const bots = pick(Object.keys(RPS));
    const won = RPS[mine][1] === bots;
    if (won) await levels.giveSometimes(interaction.member, 5, 'game');
    return interaction.update({ content: `You: ${RPS[mine][0]}  Me: ${RPS[bots][0]}\n${mine === bots ? '🤝 It\'s a tie!' : won ? '🎉 You win!' : '😎 I win!'}`, components: [] });
  }

  function guess(interaction) {
    remember(interaction.id, { secret: 1 + Math.floor(Math.random() * 100), tries: 0 });
    return interaction.reply({ content: '🔢 I\'m thinking of a number from **1 to 100**. Anyone can guess!', components: [guessButton(interaction.id, false)] });
  }
  const guessButton = (id, over) => new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`guess:${id}`).setLabel('Guess').setStyle(ButtonStyle.Primary).setDisabled(over));
  function guessOpen(interaction, [gameId]) {
    if (!games.has(gameId)) return expired(interaction);
    return interaction.showModal(new ModalBuilder().setCustomId(`guess:${gameId}`).setTitle('Guess the number')
      .addLabelComponents(new LabelBuilder().setLabel('Your guess (1 to 100)').setTextInputComponent(new TextInputBuilder().setCustomId('number').setStyle(TextInputStyle.Short).setMaxLength(3).setRequired(true))));
  }
  async function guessCheck(interaction, [gameId]) {
    const game = games.get(gameId);
    if (!game) return expired(interaction);
    const number = Number(interaction.fields.getTextInputValue('number'));
    if (!Number.isInteger(number) || number < 1 || number > 100) return interaction.reply({ content: 'That\'s not a number from 1 to 100!', flags: 64 });
    game.tries += 1;
    if (number !== game.secret) return interaction.update({ content: `🔢 <@${interaction.user.id}> guessed **${number}**. The number is **${number < game.secret ? 'higher ⬆️' : 'lower ⬇️'}** (guess ${game.tries})`, components: [guessButton(gameId, false)] });
    games.delete(gameId);
    await levels.giveSometimes(interaction.member, 15, 'game');
    return interaction.update({ content: `🎉 <@${interaction.user.id}> got it! The number was **${game.secret}**. It took ${game.tries} guess${game.tries === 1 ? '' : 'es'}.`, components: [guessButton(gameId, true)] });
  }

  function wouldYouRather(interaction) {
    const game = remember(interaction.id, { id: interaction.id, options: pick(WOULD_YOU_RATHER), votes: new Map() });
    return interaction.reply(showVotes(game));
  }
  function showVotes(game) {
    const count = (i) => [...game.votes.values()].filter((v) => v === i).length;
    return {
      content: `🤔 **Would you rather...**\n🅰️ ${game.options[0]}\n🅱️ ${game.options[1]}`,
      components: [new ActionRowBuilder().addComponents([0, 1].map((i) => new ButtonBuilder().setCustomId(`wyr:${game.id}:${i}`).setLabel(`${'AB'[i]} (${count(i)})`).setStyle(i ? ButtonStyle.Success : ButtonStyle.Primary)))],
    };
  }
  function vote(interaction, [gameId, choice]) {
    const game = games.get(gameId);
    if (!game) return expired(interaction);
    game.votes.set(interaction.user.id, Number(choice));
    return interaction.update(showVotes(game));
  }

  function truthOrDare(interaction) {
    const choice = interaction.options.getString('choice');
    return interaction.reply(choice === 'truth' ? `🤫 **Truth:** ${pick(TRUTHS)}` : `😈 **Dare:** ${pick(DARES)}`);
  }

  function roll(interaction) {
    const sides = interaction.options.getInteger('sides') ?? 6;
    return interaction.reply(`🎲 You rolled **${1 + Math.floor(Math.random() * sides)}** (1 to ${sides})`);
  }

  function poll(interaction) {
    const answers = ['a', 'b', 'c', 'd'].map((key) => interaction.options.getString(key)).filter(Boolean).map((text) => ({ text }));
    return interaction.reply({ poll: { question: { text: interaction.options.getString('question') }, answers, duration: interaction.options.getInteger('hours') ?? 24, allowMultiselect: false } });
  }

  const command = (name, description, run, options = (c) => c) => ({ run, data: options(new SlashCommandBuilder().setName(name).setDescription(description)) });
  const opponent = (c) => c.addUserOption((o) => o.setName('opponent').setDescription('Leave empty to play against me'));
  return {
    buttons: { trivia: triviaGuess, board: playBoard, rps: rpsPlay, guess: guessOpen, wyr: vote },
    modals: { guess: guessCheck },
    commands: [
      command('trivia', 'Soccer trivia for everyone in the channel', trivia),
      command('connect4', 'Play Connect 4', startBoard('connect4'), opponent),
      command('tictactoe', 'Play tic-tac-toe', startBoard('tictactoe'), opponent),
      command('rps', 'Play rock, paper, scissors', rps),
      command('guess', 'Guess my number', guess),
      command('wouldyourather', 'Vote on a silly question', wouldYouRather),
      command('truthordare', 'Truth or dare?', truthOrDare, (c) => c.addStringOption((o) => o.setName('choice').setDescription('Pick one').setRequired(true).addChoices({ name: 'Truth', value: 'truth' }, { name: 'Dare', value: 'dare' }))),
      command('8ball', 'Ask the magic 8-ball', (i) => i.reply({ content: `🎱 **${i.options.getString('question')}**\n${pick(EIGHT_BALL)}`, allowedMentions: { parse: [] } }), (c) => c.addStringOption((o) => o.setName('question').setDescription('What do you want to know?').setMaxLength(300).setRequired(true))),
      command('roll', 'Roll a dice', roll, (c) => c.addIntegerOption((o) => o.setName('sides').setDescription('How many sides? (normally 6)').setMinValue(2).setMaxValue(1000))),
      command('coinflip', 'Flip a coin', (i) => i.reply(`🪙 **${pick(['Heads', 'Tails'])}!**`)),
      command('soccerfact', 'Get a random soccer fact', (i) => i.reply(`⚽ ${pick(questions).fact}`)),
      command('poll', 'Start a poll', poll, (c) => c
        .addStringOption((o) => o.setName('question').setDescription('What\'s the question?').setMaxLength(300).setRequired(true))
        .addStringOption((o) => o.setName('a').setDescription('First answer').setMaxLength(55).setRequired(true))
        .addStringOption((o) => o.setName('b').setDescription('Second answer').setMaxLength(55).setRequired(true))
        .addStringOption((o) => o.setName('c').setDescription('Third answer').setMaxLength(55))
        .addStringOption((o) => o.setName('d').setDescription('Fourth answer').setMaxLength(55))
        .addIntegerOption((o) => o.setName('hours').setDescription('How long? (normally 24 hours)').setMinValue(1).setMaxValue(168))),
    ],
  };
}

module.exports = { createGames, winnerOf, landing, botMove };
