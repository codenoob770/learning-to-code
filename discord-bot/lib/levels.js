const { EmbedBuilder, SlashCommandBuilder } = require('discord.js');

const levelFor = (xp) => Math.floor(Math.sqrt(xp / 50));
const xpFor = (level) => 50 * level * level;
const MINUTE = 60_000;

function createLevels({ store, now = Date.now }) {
  const lastXp = new Map(); // stops people farming XP by spamming

  function user(guildId, userId) {
    return (store.guild(guildId).users[userId] ??= { xp: 0, streak: 0, lastDaily: '' });
  }

  // Gives XP and returns the new level if they levelled up.
  async function give(member, amount) {
    const record = user(member.guild.id, member.id);
    const before = levelFor(record.xp);
    record.xp += amount;
    store.save();
    const level = levelFor(record.xp);
    if (level <= before) return null;
    for (const [needed, roleId] of Object.entries(store.guild(member.guild.id).levelRoles)) {
      if (level >= Number(needed)) await member.roles.add(roleId).catch(() => {});
    }
    return level;
  }

  // Same as give, but at most once a minute for each kind of thing.
  async function giveSometimes(member, amount, kind) {
    const key = `${member.guild.id}:${member.id}:${kind}`;
    if (now() - (lastXp.get(key) ?? 0) < MINUTE) return null;
    lastXp.set(key, now());
    return give(member, amount);
  }

  async function daily(interaction) {
    const record = user(interaction.guildId, interaction.user.id);
    const today = new Date(now()).toISOString().slice(0, 10);
    const yesterday = new Date(now() - 24 * 60 * MINUTE).toISOString().slice(0, 10);
    if (record.lastDaily === today) return interaction.reply({ content: 'You already got today\'s reward. Come back tomorrow! 🌙', flags: 64 });
    record.streak = record.lastDaily === yesterday ? record.streak + 1 : 1;
    record.lastDaily = today;
    const amount = 50 + 10 * Math.min(record.streak - 1, 10);
    const level = await give(interaction.member, amount);
    return interaction.reply(`🎁 +${amount} XP! Your streak is ${record.streak} day${record.streak === 1 ? '' : 's'}.${level ? ` 🎉 You reached **level ${level}**!` : ''}`);
  }

  function rank(interaction) {
    const target = interaction.options.getUser('user') ?? interaction.user;
    const { xp } = store.guild(interaction.guildId).users[target.id] ?? { xp: 0 };
    const level = levelFor(xp);
    const start = xpFor(level);
    const filled = Math.floor(((xp - start) / (xpFor(level + 1) - start)) * 10);
    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle(`⭐ Level ${level}`)
        .setDescription(`<@${target.id}> has **${xp} XP**\n${'🟩'.repeat(filled)}${'⬛'.repeat(10 - filled)}\n${xpFor(level + 1) - xp} XP to level ${level + 1}`)],
    });
  }

  function leaderboard(interaction) {
    const top = Object.entries(store.guild(interaction.guildId).users)
      .filter(([, record]) => record.xp > 0).sort((a, b) => b[1].xp - a[1].xp).slice(0, 10);
    const lines = top.map(([id, { xp }], i) => `${['🥇', '🥈', '🥉'][i] ?? `${i + 1}.`} <@${id}>: level ${levelFor(xp)} (${xp} XP)`);
    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(0xf1c40f).setTitle('🏆 Leaderboard').setDescription(lines.join('\n') || 'Nobody has XP yet. Start chatting or play a game!')],
    });
  }

  return {
    give, giveSometimes,
    commands: [
      { data: new SlashCommandBuilder().setName('daily').setDescription('Get free XP every day'), run: daily },
      { data: new SlashCommandBuilder().setName('rank').setDescription('See your level').addUserOption((o) => o.setName('user').setDescription('See someone else\'s level')), run: rank },
      { data: new SlashCommandBuilder().setName('leaderboard').setDescription('See who has the most XP'), run: leaderboard },
    ],
  };
}

module.exports = { createLevels, levelFor, xpFor };
