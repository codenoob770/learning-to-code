const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline/promises');
const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, Client, EmbedBuilder, Events,
  GatewayIntentBits, InteractionContextType, MessageFlags, SlashCommandBuilder,
} = require('discord.js');
const questions = require('./questions');

const ROUND_SECONDS = 15;
const LETTERS = ['A', 'B', 'C', 'D'];
const TOKEN_FILE = path.join(__dirname, '.env');
const SCORES_FILE = path.join(__dirname, 'scores.json');

const commands = [
  ['trivia', 'Start a soccer trivia question'],
  ['leaderboard', 'See who has the most trivia points'],
  ['soccerfact', 'Get a random soccer fact'],
].map(([name, description]) => new SlashCommandBuilder()
  .setName(name).setDescription(description)
  .setContexts(InteractionContextType.Guild).toJSON());

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function createGame({ scoresFile = SCORES_FILE, roundMs = ROUND_SECONDS * 1000 } = {}) {
  // Scores look like { serverId: { userId: points } }
  const scores = fs.existsSync(scoresFile) ? JSON.parse(fs.readFileSync(scoresFile, 'utf8')) : {};
  const rounds = new Map(); // one round at a time in each channel
  let deck = [];

  function saveScores() {
    // Write a copy first so a crash can't leave a half-written scores file.
    fs.writeFileSync(`${scoresFile}.tmp`, JSON.stringify(scores, null, 2));
    fs.renameSync(`${scoresFile}.tmp`, scoresFile);
  }

  function nextQuestion() {
    if (deck.length === 0) deck = shuffle(questions); // no repeats until all are used
    return deck.pop();
  }

  function buttons(round, finished) {
    return new ActionRowBuilder().addComponents(round.options.map((text, i) => {
      const right = text === round.question.answers[0];
      return new ButtonBuilder()
        .setCustomId(`${round.id}:${i}`)
        .setLabel(`${LETTERS[i]}. ${text}`)
        .setStyle(finished && right ? ButtonStyle.Success : finished ? ButtonStyle.Secondary : ButtonStyle.Primary)
        .setDisabled(finished);
    }));
  }

  async function startTrivia(interaction) {
    const { channelId, guildId } = interaction;
    if (rounds.has(channelId)) {
      return interaction.reply({ content: 'A question is already going here. Answer that one first! ⚽', flags: MessageFlags.Ephemeral });
    }
    const question = nextQuestion();
    const round = { id: interaction.id, question, options: shuffle(question.answers), guesses: new Map() };
    rounds.set(channelId, round);
    try {
      await interaction.reply({
        embeds: [new EmbedBuilder().setColor(0x2ecc71).setTitle('⚽ Soccer trivia').setDescription(`**${question.q}**`)
          .setFooter({ text: `${roundMs / 1000} seconds. One guess each!` })],
        components: [buttons(round, false)],
      });
    } catch (error) {
      rounds.delete(channelId);
      throw error;
    }
    setTimeout(() => {
      finishTrivia(interaction, round, guildId).catch((error) => console.error('Could not finish a round:', error.message));
    }, roundMs);
  }

  async function finishTrivia(interaction, round, guildId) {
    rounds.delete(interaction.channelId);
    const correct = round.question.answers[0];
    const winners = [...round.guesses].filter(([, guess]) => guess === correct).map(([userId]) => userId);
    if (winners.length > 0) {
      const server = (scores[guildId] ??= {});
      for (const userId of winners) server[userId] = (server[userId] ?? 0) + 1;
      saveScores();
    }
    // Only name the first 20 so the message never gets too long.
    const names = winners.slice(0, 20).map((id) => `<@${id}>`).join(' ') + (winners.length > 20 ? ` and ${winners.length - 20} more` : '');
    const result = winners.length > 0 ? `🎉 +1 point: ${names}`
      : round.guesses.size > 0 ? 'Nobody got it this time!' : 'Nobody answered!';
    await interaction.editReply({
      embeds: [new EmbedBuilder().setColor(0xf1c40f).setTitle('⚽ Time\'s up!')
        .setDescription(`**${round.question.q}**\n\n✅ **${correct}**\n${round.question.fact}\n\n${result}`)
        .setFooter({ text: 'Type /trivia for another one' })],
      components: [buttons(round, true)],
    });
  }

  function answer(interaction) {
    const [roundId, index] = interaction.customId.split(':');
    const round = rounds.get(interaction.channelId);
    const say = (content) => interaction.reply({ content, flags: MessageFlags.Ephemeral });
    if (!round || round.id !== roundId) return say('That question is over. Type /trivia for a new one!');
    if (round.guesses.has(interaction.user.id)) return say('You already guessed! One guess each. 😄');
    const guess = round.options[Number(index)];
    round.guesses.set(interaction.user.id, guess);
    return say(`Locked in: **${guess}** 🔒`);
  }

  function leaderboard(interaction) {
    const top = Object.entries(scores[interaction.guildId] ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const lines = top.map(([id, points], i) => `${['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`} <@${id}>: ${points} point${points === 1 ? '' : 's'}`);
    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(0x3498db).setTitle('🏆 Leaderboard')
        .setDescription(lines.join('\n') || 'No points yet. Type /trivia to start!')],
    });
  }

  function soccerFact(interaction) {
    const { fact } = questions[Math.floor(Math.random() * questions.length)];
    return interaction.reply(`⚽ ${fact}`);
  }

  async function handle(interaction) {
    if (interaction.isButton()) return answer(interaction);
    if (!interaction.isChatInputCommand()) return undefined;
    if (interaction.commandName === 'trivia') return startTrivia(interaction);
    if (interaction.commandName === 'leaderboard') return leaderboard(interaction);
    if (interaction.commandName === 'soccerfact') return soccerFact(interaction);
    return undefined;
  }

  return { handle };
}

function savedToken() {
  if (process.env.DISCORD_TOKEN) return process.env.DISCORD_TOKEN.trim();
  if (!fs.existsSync(TOKEN_FILE)) return '';
  return fs.readFileSync(TOKEN_FILE, 'utf8').match(/^DISCORD_TOKEN=(.*)$/m)?.[1].trim() ?? '';
}

async function askForToken() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const token = (await rl.question('\nPaste your bot token here, then press Enter:\n> ')).trim();
  rl.close();
  fs.writeFileSync(TOKEN_FILE, `DISCORD_TOKEN=${token}\n`, { mode: 0o600 });
  return token;
}

async function main() {
  const token = savedToken() || await askForToken();
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });
  const game = createGame();

  client.on(Events.Error, (error) => console.error('Discord connection problem:', error.message));
  client.on(Events.InteractionCreate, (interaction) => {
    game.handle(interaction).catch((error) => console.error('Something went wrong:', error.message));
  });
  client.once(Events.ClientReady, async () => {
    try {
      await client.application.commands.set(commands);
    } catch (error) {
      console.error('Could not set up the commands:', error.message);
    }
    console.log(`\n✅ ${client.user.tag} is online!`);
    console.log('\nTo add it to a server, open this link and pick the server:');
    console.log(`https://discord.com/oauth2/authorize?client_id=${client.application.id}&scope=bot+applications.commands&permissions=0`);
    console.log('\nThen type /trivia in the server. Keep this window open, because closing it turns the bot off.');
  });

  try {
    await client.login(token);
  } catch (error) {
    await client.destroy();
    if (error.code === 'TokenInvalid') {
      if (!process.env.DISCORD_TOKEN) fs.rmSync(TOKEN_FILE, { force: true });
      console.error('\n❌ Discord did not accept that token. Copy it again (Bot tab, then Reset Token) and start the bot again.');
    } else {
      console.error('\n❌ Could not connect to Discord:', error.message);
    }
    process.exitCode = 1;
  }
}

module.exports = { commands, createGame };
if (require.main === module) main();
