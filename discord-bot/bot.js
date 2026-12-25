const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline/promises');
const Anthropic = require('@anthropic-ai/sdk');
const {
  Client, EmbedBuilder, Events, GatewayIntentBits, InteractionContextType, MessageType, PermissionsBitField, SlashCommandBuilder,
} = require('discord.js');
const config = require('./config');
const { createStore } = require('./lib/store');
const { createLevels } = require('./lib/levels');
const { createModeration } = require('./lib/moderation');
const { createSetup, BOT_PERMISSIONS } = require('./lib/setup');
const { createGames } = require('./lib/games');
const { createChat, split } = require('./lib/chat');

const ENV_FILE = path.join(__dirname, '.env');
const PING_ONLY_AUTHOR = { parse: [], repliedUser: true }; // nobody can trick the chat into pinging people

function createBot({ store, anthropic, settings = config, roundMs }) {
  const levels = createLevels({ store });
  const moderation = createModeration({ store, config: settings });
  const setup = createSetup({ store, config: settings, log: moderation.log });
  const games = createGames({ levels, roundMs });
  const chat = createChat({ anthropic, store, config: settings });

  async function ask(interaction) {
    await interaction.deferReply();
    const question = interaction.options.getString('question');
    const [first, ...rest] = split(`> ${question.replace(/\n/g, ' ')}\n${await chat.reply(interaction.channelId, interaction.member, question)}`);
    await interaction.editReply({ content: first, allowedMentions: { parse: [] } });
    for (const part of rest) await interaction.followUp({ content: part, allowedMentions: { parse: [] } });
  }

  function help(interaction) {
    const list = (commands) => commands.map(({ data }) => `\`/${data.name}\` ${data.description}`).join('\n');
    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle(`👋 I'm ${settings.botName}!`)
        .setDescription('Ping me to chat, or use these commands.')
        .addFields(
          { name: '💬 Chat and levels', value: list([askCommand, ...levels.commands]) },
          { name: '🎮 Games and fun', value: list(games.commands) },
          { name: '🛠️ Server (admins)', value: list(setup.commands) },
          { name: '🛡️ Moderation (mods)', value: list(moderation.commands) },
        )
        .setFooter({ text: 'Fan-made bot, powered by Claude. Not made or run by Anthropic.' })],
      flags: 64,
    });
  }

  const askCommand = { run: ask, data: new SlashCommandBuilder().setName('ask').setDescription('Ask me anything').addStringOption((o) => o.setName('question').setDescription('What do you want to know?').setMaxLength(1500).setRequired(true)) };
  const helpCommand = { run: help, data: new SlashCommandBuilder().setName('help').setDescription('See everything I can do') };
  const all = [askCommand, helpCommand, ...levels.commands, ...games.commands, ...setup.commands, ...moderation.commands];
  const byName = new Map(all.map((command) => [command.data.name, command]));
  const buttons = { ...games.buttons, ...setup.buttons };

  function route(interaction) {
    if (interaction.isChatInputCommand()) {
      const command = byName.get(interaction.commandName);
      if (command?.needs && !interaction.memberPermissions.has(command.needs)) return interaction.reply({ content: 'You don\'t have permission to use that.', flags: 64 });
      return command?.run(interaction);
    }
    if (interaction.isButton() || interaction.isModalSubmit()) {
      const [name, ...rest] = interaction.customId.split(':');
      return (interaction.isButton() ? buttons : games.modals)[name]?.(interaction, rest);
    }
    return undefined;
  }

  async function onInteraction(interaction) {
    try {
      await route(interaction);
    } catch (error) {
      console.error('Something went wrong:', error.message);
      const content = error.code === 50013 || error.code === 50001
        ? 'Discord says I\'m not allowed to do that. Drag my role to the top in Server Settings > Roles, then try again.'
        : 'Something went wrong. Try again!';
      const send = interaction.deferred || interaction.replied ? interaction.followUp({ content, flags: 64 }) : interaction.reply({ content, flags: 64 });
      await send.catch(() => {});
    }
  }

  async function onMessage(message) {
    try {
      if (!message.inGuild() || message.author.bot) return;
      if (message.type === MessageType.UserJoin) {
        await setup.welcome(message);
        return;
      }
      if (![MessageType.Default, MessageType.Reply].includes(message.type) || !message.member) return;
      if (await moderation.checkFlood(message)) return;

      const level = await levels.giveSometimes(message.member, 15 + Math.floor(Math.random() * 11), 'chat');
      if (level) {
        const channel = message.guild.channels.cache.get(store.guild(message.guildId).levelChannelId) ?? message.channel;
        await channel.send(`🎉 <@${message.author.id}> reached **level ${level}**!`).catch(() => {});
      }

      if (message.mentions.has(message.client.user, { ignoreEveryone: true, ignoreRoles: true })) await answer(message);
    } catch (error) {
      console.error('Something went wrong with a message:', error.message);
    }
  }

  async function answer(message) {
    const text = message.content.replaceAll(new RegExp(`<@!?${message.client.user.id}>`, 'g'), '').trim() || 'Hi!';
    const typing = setInterval(() => message.channel.sendTyping().catch(() => {}), 8000);
    message.channel.sendTyping().catch(() => {});
    try {
      const [first, ...rest] = split(await chat.reply(message.channelId, message.member, text));
      await message.reply({ content: first, allowedMentions: PING_ONLY_AUTHOR });
      for (const part of rest) await message.channel.send({ content: part, allowedMentions: { parse: [] } });
    } finally {
      clearInterval(typing);
    }
  }

  return { onInteraction, onMessage, commands: all.map(({ data }) => data.setContexts(InteractionContextType.Guild).toJSON()) };
}

// ---- Starting the bot ----

function readEnv() {
  const text = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8') : '';
  return Object.fromEntries([...text.matchAll(/^([A-Z_]+)=(.*)$/gm)].map(([, key, value]) => [key, value.trim()]));
}

function saveEnv(changes) {
  const values = Object.entries({ ...readEnv(), ...changes }).filter(([, value]) => value);
  fs.writeFileSync(ENV_FILE, values.map(([key, value]) => `${key}=${value}\n`).join(''), { mode: 0o600 });
}

async function prompt(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question(question)).trim();
  rl.close();
  return answer;
}

async function getKeys() {
  const saved = { ...readEnv(), ...process.env };
  let token = saved.DISCORD_TOKEN;
  if (!token) {
    token = await prompt('\nPaste your Discord bot token here, then press Enter:\n> ');
    saveEnv({ DISCORD_TOKEN: token });
  }
  let claudeKey = saved.ANTHROPIC_API_KEY;
  if (!claudeKey && process.stdin.isTTY) {
    claudeKey = await prompt('\nTo turn on chatting, paste a Claude API key (see README.md).\nOr just press Enter to skip it. Everything else still works:\n> ');
    if (claudeKey) saveEnv({ ANTHROPIC_API_KEY: claudeKey });
  }
  return { token, claudeKey };
}

// Sets the bot's name and picture once. After that, you can change them in the Developer Portal.
async function setProfile(client, store) {
  if (store.data.profileSet) return;
  try {
    await client.user.edit({ username: config.botName, avatar: path.join(__dirname, 'assets', 'avatar.png') });
    store.data.profileSet = true;
    store.save();
  } catch (error) {
    console.error('Could not set the bot\'s name and picture. You can do it in the Developer Portal:', error.message);
  }
}

async function main() {
  const { token, claudeKey } = await getKeys();
  const store = createStore(path.join(__dirname, 'data.json'));
  const bot = createBot({ store, anthropic: claudeKey ? new Anthropic({ apiKey: claudeKey }) : null });
  const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages], allowedMentions: { parse: ['users'], repliedUser: true } });

  client.on(Events.Error, (error) => console.error('Discord connection problem:', error.message));
  client.on(Events.InteractionCreate, bot.onInteraction);
  client.on(Events.MessageCreate, bot.onMessage);
  client.once(Events.ClientReady, async () => {
    try {
      await client.application.commands.set(bot.commands);
    } catch (error) {
      console.error('Could not set up the commands:', error.message);
    }
    await setProfile(client, store);
    client.user.setActivity('/help');
    console.log(`\n✅ ${client.user.username} is online! Chatting is ${claudeKey ? 'ON' : 'OFF (no Claude API key)'}.`);
    console.log('\nTo add it to a server, open this link and pick the server:');
    console.log(`https://discord.com/oauth2/authorize?client_id=${client.application.id}&scope=bot+applications.commands&permissions=${new PermissionsBitField(BOT_PERMISSIONS).bitfield}`);
    console.log('\nThen type /setup in the server. Keep this window open, because closing it turns the bot off.');
  });

  try {
    await client.login(token);
  } catch (error) {
    await client.destroy();
    if (error.code === 'TokenInvalid') {
      if (!process.env.DISCORD_TOKEN) saveEnv({ DISCORD_TOKEN: '' });
      console.error('\n❌ Discord did not accept that token. Copy it again (Bot tab, then Reset Token) and start the bot again.');
    } else {
      console.error('\n❌ Could not connect to Discord:', error.message);
    }
    process.exitCode = 1;
  }
}

module.exports = { createBot };
if (require.main === module) main();
