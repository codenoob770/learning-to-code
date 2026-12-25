const { ChannelType, EmbedBuilder, PermissionFlagsBits: P, SlashCommandBuilder } = require('discord.js');

const MINUTE = 60_000;
const FLOOD_MESSAGES = 7; // this many messages...
const FLOOD_WINDOW = 5_000; // ...in this many milliseconds counts as spam

function createModeration({ store, config, now = Date.now }) {
  const recent = new Map();

  async function log(guild, text) {
    const channel = guild.channels.cache.get(store.guild(guild.id).logChannelId);
    await channel?.send({ embeds: [new EmbedBuilder().setColor(0xe74c3c).setDescription(text).setTimestamp()], allowedMentions: { parse: [] } }).catch(() => {});
  }

  // Says why a moderator can't act on someone, or returns '' if they can.
  function blocked(interaction, member) {
    if (!member) return 'That person isn\'t in this server.';
    if (member.id === interaction.user.id) return 'You can\'t do that to yourself. 😅';
    if (member.id === interaction.client.user.id) return 'Nice try, but I can\'t do that to myself. 😅';
    if (member.id === interaction.guild.ownerId) return 'That\'s the server owner, so I can\'t do that.';
    const isOwner = interaction.user.id === interaction.guild.ownerId;
    if (!isOwner && interaction.member.roles.highest.comparePositionTo(member.roles.highest) <= 0) return 'Their role is the same as yours or higher, so you can\'t do that.';
    if (!member.manageable) return 'Their role is above mine. Drag my role higher in Server Settings > Roles.';
    return '';
  }

  async function onMember(interaction, action) {
    await interaction.deferReply({ flags: 64 });
    const member = interaction.options.getMember('user');
    const problem = blocked(interaction, member);
    if (problem) return interaction.editReply(problem);
    const reason = interaction.options.getString('reason') ?? 'No reason given';
    return interaction.editReply(await action(member, reason));
  }

  const tell = (member, text) => member.send(text).catch(() => {}); // they may have DMs off

  const warn = (interaction) => onMember(interaction, async (member, reason) => {
    const list = (store.guild(interaction.guildId).warnings[member.id] ??= []);
    list.push({ reason, by: interaction.user.id, at: new Date(now()).toISOString() });
    store.save();
    await tell(member, `⚠️ You got a warning in **${interaction.guild.name}**: ${reason}`);
    await log(interaction.guild, `⚠️ <@${interaction.user.id}> warned <@${member.id}> (warning ${list.length}): ${reason}`);
    if (list.length % config.warningsBeforeTimeout !== 0) return `⚠️ Warned <@${member.id}>. They have ${list.length} warning${list.length === 1 ? '' : 's'}.`;
    await member.timeout(60 * MINUTE, `${list.length} warnings`);
    await log(interaction.guild, `⏳ <@${member.id}> was timed out for 1 hour (${list.length} warnings)`);
    return `⚠️ Warned <@${member.id}>. That's warning ${list.length}, so they're timed out for 1 hour.`;
  });

  function warnings(interaction) {
    const target = interaction.options.getUser('user');
    const list = store.guild(interaction.guildId).warnings[target.id] ?? [];
    const lines = list.slice(-10).map((w) => `• ${w.at.slice(0, 10)}: ${w.reason.slice(0, 150)}`);
    return interaction.reply({ content: `<@${target.id}> has ${list.length} warning${list.length === 1 ? '' : 's'}.\n${lines.join('\n')}`, flags: 64, allowedMentions: { parse: [] } });
  }

  async function clearWarnings(interaction) {
    const target = interaction.options.getUser('user');
    delete store.guild(interaction.guildId).warnings[target.id];
    store.save();
    await interaction.reply({ content: `Cleared all warnings for <@${target.id}>.`, flags: 64 });
    await log(interaction.guild, `🧽 <@${interaction.user.id}> cleared the warnings of <@${target.id}>`);
  }

  const timeout = (interaction) => onMember(interaction, async (member, reason) => {
    const minutes = interaction.options.getInteger('minutes');
    await member.timeout(minutes * MINUTE, reason);
    await tell(member, `⏳ You were timed out in **${interaction.guild.name}** for ${minutes} minutes: ${reason}`);
    await log(interaction.guild, `⏳ <@${interaction.user.id}> timed out <@${member.id}> for ${minutes} minutes: ${reason}`);
    return `⏳ Timed out <@${member.id}> for ${minutes} minutes.`;
  });

  const untimeout = (interaction) => onMember(interaction, async (member) => {
    await member.timeout(null);
    await log(interaction.guild, `✅ <@${interaction.user.id}> ended the timeout of <@${member.id}>`);
    return `✅ <@${member.id}> can talk again.`;
  });

  const kick = (interaction) => onMember(interaction, async (member, reason) => {
    await tell(member, `👢 You were kicked from **${interaction.guild.name}**: ${reason}`);
    await member.kick(reason);
    await log(interaction.guild, `👢 <@${interaction.user.id}> kicked ${member.user.username}: ${reason}`);
    return `👢 Kicked ${member.user.username}.`;
  });

  async function ban(interaction) {
    const target = interaction.options.getUser('user');
    // Someone who already left can still be banned, so they can't come back.
    if (interaction.options.getMember('user')) {
      return onMember(interaction, async (member, reason) => {
        await tell(member, `🔨 You were banned from **${interaction.guild.name}**: ${reason}`);
        return doBan(interaction, target, reason);
      });
    }
    await interaction.deferReply({ flags: 64 });
    return interaction.editReply(await doBan(interaction, target, interaction.options.getString('reason') ?? 'No reason given'));
  }

  async function doBan(interaction, target, reason) {
    await interaction.guild.members.ban(target.id, { reason });
    await log(interaction.guild, `🔨 <@${interaction.user.id}> banned ${target.username} (${target.id}): ${reason}`);
    return `🔨 Banned ${target.username}. To undo it, use /unban with this ID: ${target.id}`;
  }

  async function unban(interaction) {
    const id = interaction.options.getString('user_id').trim();
    if (!/^\d{17,20}$/.test(id)) return interaction.reply({ content: 'That isn\'t a user ID. It\'s a long number, and it\'s in the mod log next to the ban.', flags: 64 });
    await interaction.deferReply({ flags: 64 });
    try {
      await interaction.guild.members.unban(id);
    } catch (error) {
      if (error.code === 10026) return interaction.editReply('That person isn\'t banned.');
      throw error;
    }
    await log(interaction.guild, `✅ <@${interaction.user.id}> unbanned <@${id}>`);
    return interaction.editReply(`✅ Unbanned <@${id}>.`);
  }

  async function clear(interaction) {
    await interaction.deferReply({ flags: 64 });
    const deleted = await interaction.channel.bulkDelete(interaction.options.getInteger('amount'), true);
    await log(interaction.guild, `🧹 <@${interaction.user.id}> deleted ${deleted.size} messages in <#${interaction.channelId}>`);
    return interaction.editReply(`🧹 Deleted ${deleted.size} messages. (Discord won't let bots bulk-delete ones older than 14 days.)`);
  }

  const setLock = (locked) => async (interaction) => {
    if (interaction.channel.type !== ChannelType.GuildText) return interaction.reply({ content: 'That only works in a normal text channel.', flags: 64 });
    await interaction.deferReply();
    await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: locked ? false : null });
    await log(interaction.guild, `${locked ? '🔒' : '🔓'} <@${interaction.user.id}> ${locked ? 'locked' : 'unlocked'} <#${interaction.channelId}>`);
    return interaction.editReply(locked ? '🔒 This channel is locked.' : '🔓 This channel is open again.');
  };

  async function slowmode(interaction) {
    const seconds = interaction.options.getInteger('seconds');
    await interaction.channel.setRateLimitPerUser(seconds);
    return interaction.reply(seconds ? `🐢 Slowmode is on: one message every ${seconds} seconds.` : '🐇 Slowmode is off.');
  }

  // Times someone out for a minute if they send messages much too fast.
  async function checkFlood(message) {
    if (message.member.permissions.has(P.ManageMessages)) return false;
    const key = `${message.guildId}:${message.author.id}`;
    const times = [...(recent.get(key) ?? []), now()].filter((t) => now() - t < FLOOD_WINDOW);
    recent.set(key, times);
    if (times.length < FLOOD_MESSAGES || !message.member.moderatable) return false;
    recent.delete(key);
    await message.member.timeout(MINUTE, 'Sending messages too fast');
    await log(message.guild, `🌊 <@${message.author.id}> was timed out for 1 minute for sending messages too fast in <#${message.channelId}>`);
    return true;
  }

  const command = (name, description, needs, run, options = (c) => c) => ({
    needs, run, data: options(new SlashCommandBuilder().setName(name).setDescription(description).setDefaultMemberPermissions(needs)),
  });
  const who = (c) => c.addUserOption((o) => o.setName('user').setDescription('Who?').setRequired(true));
  const why = (c) => c.addStringOption((o) => o.setName('reason').setDescription('Why?').setMaxLength(300));

  return {
    log, checkFlood,
    commands: [
      command('warn', 'Give someone a warning', P.ModerateMembers, warn, (c) => why(who(c))),
      command('warnings', 'See someone\'s warnings', P.ModerateMembers, warnings, who),
      command('clear-warnings', 'Remove all of someone\'s warnings', P.ModerateMembers, clearWarnings, who),
      command('timeout', 'Stop someone from talking for a while', P.ModerateMembers, timeout, (c) => why(who(c)
        .addIntegerOption((o) => o.setName('minutes').setDescription('How long? (up to 28 days)').setMinValue(1).setMaxValue(40320).setRequired(true)))),
      command('untimeout', 'Let someone talk again', P.ModerateMembers, untimeout, who),
      command('kick', 'Kick someone out (they can rejoin)', P.KickMembers, kick, (c) => why(who(c))),
      command('ban', 'Ban someone', P.BanMembers, ban, (c) => why(who(c))),
      command('unban', 'Undo a ban', P.BanMembers, unban, (c) => c.addStringOption((o) => o.setName('user_id').setDescription('Their user ID (it\'s in the mod log)').setRequired(true))),
      command('clear', 'Delete the newest messages here', P.ManageMessages, clear, (c) => c.addIntegerOption((o) => o.setName('amount').setDescription('How many?').setMinValue(1).setMaxValue(100).setRequired(true))),
      command('lock', 'Stop people from talking in this channel', P.ManageChannels, setLock(true)),
      command('unlock', 'Open this channel again', P.ManageChannels, setLock(false)),
      command('slowmode', 'Make people wait between messages here', P.ManageChannels, slowmode, (c) => c.addIntegerOption((o) => o.setName('seconds').setDescription('0 turns it off').setMinValue(0).setMaxValue(21600).setRequired(true))),
    ],
  };
}

module.exports = { createModeration };
