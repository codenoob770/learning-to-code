// /setup builds a whole server: roles, channels, rules, role buttons and safety filters.
const {
  ActionRowBuilder, AutoModerationActionType: Action, AutoModerationRuleEventType, AutoModerationRuleKeywordPresetType: Preset,
  AutoModerationRuleTriggerType: Trigger, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, OverwriteType,
  PermissionFlagsBits: P, SlashCommandBuilder, SystemChannelFlagsBitField,
} = require('discord.js');
const { makeChannel, makeRole, staffOnly } = require('./make');

// Everything the bot needs to be allowed to do. The invite link asks for exactly these.
const BOT_PERMISSIONS = [
  P.ViewChannel, P.SendMessages, P.SendMessagesInThreads, P.CreatePublicThreads, P.CreatePrivateThreads, P.EmbedLinks,
  P.AttachFiles, P.ReadMessageHistory, P.AddReactions, P.SendPolls, P.ManageMessages, P.ManageChannels, P.ManageRoles,
  P.ManageGuild, P.KickMembers, P.BanMembers, P.ModerateMembers,
];

// Discord puts new roles at the bottom, so the most important ones are made first.
const ROLES = [
  { key: 'moderator', name: 'Moderator', color: '#e74c3c', hoist: true, permissions: [P.KickMembers, P.ModerateMembers, P.ManageMessages] },
  { key: 'color', name: 'Red', color: '#ff5555' },
  { key: 'color', name: 'Orange', color: '#ff9f43' },
  { key: 'color', name: 'Green', color: '#2ecc71' },
  { key: 'color', name: 'Blue', color: '#3498db' },
  { key: 'color', name: 'Purple', color: '#9b59b6' },
  { key: 'level', level: 20, name: 'Level 20', color: '#f1c40f', hoist: true },
  { key: 'level', level: 10, name: 'Level 10', color: '#1abc9c', hoist: true },
  { key: 'level', level: 5, name: 'Level 5', color: '#95a5a6', hoist: true },
  { key: 'ping', name: 'Game Night' },
  { key: 'ping', name: 'News' },
  { key: 'member', name: 'Member' },
];

const THEMES = {
  friends: { label: 'Friends', text: ['plans', 'birthdays'], voice: 'Movie Night' },
  gaming: { label: 'Gaming', text: ['clips', 'looking-for-group'], voice: 'Gaming' },
  soccer: { label: 'Soccer', text: ['match-talk', 'highlights', 'predictions'], voice: 'Match Watch' },
  school: { label: 'School', text: ['homework-help', 'study-group'], voice: 'Study Room' },
};

function layout(theme) {
  const extra = THEMES[theme];
  return [
    { name: '📢 INFO', access: 'readOnly', text: ['welcome', 'rules', 'announcements', 'roles'], voice: [] },
    { name: '💬 CHAT', text: ['general', 'memes', 'media', 'ask-claude', ...extra.text], voice: [] },
    { name: '🎮 GAMES', text: ['bot-games', 'level-ups'], voice: [] },
    { name: '🔊 VOICE', text: [], voice: ['Hangout', extra.voice] },
    { name: '🛡️ STAFF', access: 'staff', text: ['staff-chat', 'mod-log'], voice: [] },
  ];
}

const RULES = [
  '**1. Be kind.** No bullying, hate or threats.',
  '**2. No spam.** That includes mass pings and flooding the chat.',
  '**3. Keep it clean.** Nothing sexual, gory or illegal.',
  '**4. Stay private.** Never share anyone\'s personal info, including your own.',
  '**5. No ads or invite links** unless a mod says it\'s OK.',
  '**6. Listen to the mods.** If something is wrong, tell them.',
  '**7. Follow Discord\'s rules** too: https://discord.com/terms',
].join('\n');

function createSetup({ store, config, log }) {
  const busy = new Set();

  const missing = (guild) => new Set(guild.members.me.permissions.missing(BOT_PERMISSIONS));

  function setup(interaction) {
    const lacking = missing(interaction.guild);
    if (lacking.size > 0) {
      return interaction.reply({ content: `I need more permissions first: **${[...lacking].join(', ')}**.\nOpen the invite link from my window again and pick this server. That adds them.`, flags: 64 });
    }
    const theme = interaction.options.getString('theme');
    const lines = layout(theme).map((c) => `**${c.name}**${c.access === 'staff' ? ' (mods only)' : ''}\n${[...c.text.map((t) => `#${t}`), ...c.voice.map((v) => `🔈 ${v}`)].join(', ')}`);
    return interaction.reply({
      embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle(`🛠️ ${THEMES[theme].label} server setup`)
        .setDescription(`${lines.join('\n\n')}\n\n**Roles**\n${ROLES.map((r) => r.name).join(', ')}\n\n**Safety**\nBlocks slurs, sexual words${config.blockSwearing ? ', swearing' : ''}, spam, mass pings and invite links.\n\nI only add things. Anything you already have stays, and "someone joined" messages will go to #welcome.`)],
      components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`setup:go:${theme}`).setLabel('Build it!').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('setup:cancel').setLabel('Cancel').setStyle(ButtonStyle.Secondary),
      )],
      flags: 64,
    });
  }

  function undo(interaction) {
    const { created } = store.guild(interaction.guildId);
    const total = created.channels.length + created.roles.length + created.rules.length;
    if (total === 0) return interaction.reply({ content: 'There\'s nothing to undo.', flags: 64 });
    return interaction.reply({
      content: `⚠️ This deletes the **${created.channels.length} channels** (with every message in them), **${created.roles.length} roles** and **${created.rules.length} safety filters** that /setup made. It can't be undone. Things you made yourself stay.`,
      components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('setup:undo').setLabel('Delete them').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('setup:cancel').setLabel('Keep everything').setStyle(ButtonStyle.Secondary),
      )],
      flags: 64,
    });
  }

  async function onButton(interaction, [action, theme]) {
    if (action === 'cancel') return interaction.update({ content: 'OK, I didn\'t change anything.', embeds: [], components: [] });
    if (!interaction.memberPermissions.has(P.Administrator)) return interaction.reply({ content: 'Only admins can do that.', flags: 64 });
    if (busy.has(interaction.guildId)) return interaction.reply({ content: 'I\'m already working on it!', flags: 64 });
    busy.add(interaction.guildId);
    try {
      await interaction.update({ content: '🔨 Working on it. This can take a minute...', embeds: [], components: [] });
      const result = action === 'go' ? await build(interaction.guild, theme) : await removeAll(interaction.guild);
      await log(interaction.guild, `🛠️ <@${interaction.user.id}> ran ${action === 'go' ? '/setup' : '/setup-undo'}`);
      // The channel this was used in may be gone after an undo, so a failed edit is fine.
      return await interaction.editReply(result).catch(() => {});
    } finally {
      busy.delete(interaction.guildId);
    }
  }

  async function build(guild, theme) {
    const saved = store.guild(guild.id);
    const problems = [];
    const count = { channels: 0, roles: 0 };
    const remember = (kind, thing) => {
      saved.created[kind].push(thing.id);
      store.save(); // saved after every step, so /setup-undo works even if this stops halfway
    };

    saved.colorRoles = [];
    saved.pingRoles = [];
    for (const role of ROLES) {
      let made = guild.roles.cache.find((r) => r.name.toLowerCase() === role.name.toLowerCase() && !r.managed);
      // An existing role could have powerful permissions, so people never get one of those from a button or a level.
      if (made && role.key !== 'moderator' && made.permissions.bitfield & ~guild.roles.everyone.permissions.bitfield) {
        problems.push(`I skipped the **${role.name}** role, because yours already has special permissions.`);
        continue;
      }
      if (!made) {
        made = await makeRole(guild, role);
        remember('roles', made);
        count.roles += 1;
      }
      if (role.key === 'moderator') saved.moderatorRoleId = made.id;
      if (role.key === 'member') saved.memberRoleId = made.id;
      if (role.key === 'color') saved.colorRoles.push(made.id);
      if (role.key === 'ping') saved.pingRoles.push(made.id);
      if (role.key === 'level') saved.levelRoles[role.level] = made.id;
    }

    const channels = {};
    const fresh = new Set();
    for (const category of layout(theme)) {
      const permissionOverwrites = category.access === 'staff' ? staffOnly(guild, saved.moderatorRoleId)
        : category.access === 'readOnly' ? readOnly(guild, saved.moderatorRoleId) : undefined;
      const ensure = async (name, type, parent) => {
        const existing = guild.channels.cache.find((c) => c.type === type && c.name.toLowerCase() === name.toLowerCase());
        if (existing) return existing;
        const channel = await guild.channels.create({ name, type, parent, permissionOverwrites });
        remember('channels', channel);
        count.channels += 1;
        fresh.add(name);
        return channel;
      };
      const parent = await ensure(category.name, ChannelType.GuildCategory);
      for (const name of category.text) channels[name] = await ensure(name, ChannelType.GuildText, parent.id);
      for (const name of category.voice) await ensure(name, ChannelType.GuildVoice, parent.id);
    }
    saved.logChannelId = channels['mod-log'].id;
    saved.levelChannelId = channels['level-ups'].id;
    store.save();

    if (fresh.has('rules')) await channels.rules.send({ embeds: [new EmbedBuilder().setColor(0xe74c3c).setTitle('📜 Rules').setDescription(RULES)] });
    if (fresh.has('roles')) await channels.roles.send(rolePicker(guild, saved));
    if (fresh.has('ask-claude')) await channels['ask-claude'].send(`👋 Ping <@${guild.members.me.id}> with a question and I'll answer. You can also use \`/ask\`.`);
    if (fresh.has('bot-games')) await channels['bot-games'].send('🎮 Try `/trivia`, `/connect4`, `/tictactoe`, `/guess` or `/rps`. Type `/help` to see everything!');
    if (fresh.has('welcome')) {
      saved.oldSystemChannelId = guild.systemChannelId;
      store.save();
      const flags = new SystemChannelFlagsBitField(guild.systemChannelFlags.bitfield).remove('SuppressJoinNotifications');
      await guild.edit({ systemChannel: channels.welcome, systemChannelFlags: flags.bitfield });
    }

    problems.push(...await addFilters(guild, saved, remember));
    return [
      `✅ Done! I made **${count.channels} channels** and **${count.roles} roles**.`,
      `**Next:** give your helpers the <@&${saved.moderatorRoleId}> role, and pick your colors in <#${channels.roles.id}>.`,
      'Don\'t like it? `/setup-undo` removes what I made.',
      ...problems.map((p) => `⚠️ ${p}`),
    ].join('\n').slice(0, 2000);
  }

  function readOnly(guild, moderatorRoleId) {
    const talking = [P.SendMessages, P.SendMessagesInThreads, P.CreatePublicThreads, P.CreatePrivateThreads];
    return [
      { id: guild.roles.everyone.id, type: OverwriteType.Role, deny: talking },
      { id: guild.members.me.id, type: OverwriteType.Member, allow: [P.ViewChannel, P.SendMessages] },
      { id: moderatorRoleId, type: OverwriteType.Role, allow: [P.SendMessages] },
    ];
  }

  function rolePicker(guild, saved) {
    const row = (ids, style) => new ActionRowBuilder().addComponents(ids.map((id) => new ButtonBuilder()
      .setCustomId(`role:${id}`).setLabel(guild.roles.cache.get(id).name).setStyle(style)));
    return {
      embeds: [new EmbedBuilder().setColor(0x9b59b6).setTitle('🎨 Pick your roles').setDescription('**Top row:** the color of your name.\n**Bottom row:** what you want to get pinged for.\n\nClick again to remove one.')],
      components: [[saved.colorRoles, ButtonStyle.Primary], [saved.pingRoles, ButtonStyle.Secondary]].filter(([ids]) => ids.length > 0).map(([ids, style]) => row(ids, style)),
    };
  }

  async function onRoleButton(interaction, [roleId]) {
    const saved = store.guild(interaction.guildId);
    const isColor = saved.colorRoles.includes(roleId);
    if (!isColor && !saved.pingRoles.includes(roleId)) return interaction.reply({ content: 'That role isn\'t available anymore.', flags: 64 });
    await interaction.deferReply({ flags: 64 });
    const { roles } = interaction.member;
    if (roles.cache.has(roleId)) {
      await roles.remove(roleId);
      return interaction.editReply(`Removed <@&${roleId}>.`);
    }
    if (isColor) for (const old of saved.colorRoles.filter((id) => roles.cache.has(id))) await roles.remove(old); // one color at a time
    await roles.add(roleId);
    return interaction.editReply(`You now have <@&${roleId}>!`);
  }

  // These are Discord's own filters, so they keep working even when the bot is off.
  async function addFilters(guild, saved, remember) {
    const alert = { type: Action.SendAlertMessage, metadata: { channel: saved.logChannelId } };
    const block = (customMessage) => ({ type: Action.BlockMessage, metadata: { customMessage } });
    const filters = [
      { name: 'Bad words', triggerType: Trigger.KeywordPreset, triggerMetadata: { presets: [Preset.Slurs, Preset.SexualContent, ...(config.blockSwearing ? [Preset.Profanity] : [])] }, actions: [block('That word isn\'t allowed here.'), alert] },
      { name: 'Spam', triggerType: Trigger.Spam, actions: [block('That looks like spam.'), alert] },
      { name: 'Mass pings', triggerType: Trigger.MentionSpam, triggerMetadata: { mentionTotalLimit: 5 }, actions: [block('That\'s too many pings.'), alert, { type: Action.Timeout, metadata: { durationSeconds: 300 } }] },
      { name: 'Invite links', triggerType: Trigger.Keyword, triggerMetadata: { keywordFilter: ['*discord.gg/*', '*discord.com/invite/*'] }, actions: [block('Please don\'t post server invites here.'), alert] },
    ];
    const existing = await guild.autoModerationRules.fetch();
    const problems = [];
    for (const filter of filters) {
      // Discord allows only one of most filter types, so a filter you already have stays as it is.
      const taken = existing.some((rule) => rule.triggerType === filter.triggerType && (filter.triggerType !== Trigger.Keyword || rule.name === filter.name));
      if (taken) continue;
      try {
        remember('rules', await guild.autoModerationRules.create({ ...filter, eventType: AutoModerationRuleEventType.MessageSend, enabled: true, exemptRoles: [saved.moderatorRoleId] }));
      } catch (error) {
        problems.push(`I couldn't add the "${filter.name}" filter: ${error.message.slice(0, 150)}`);
      }
    }
    return problems;
  }

  async function removeAll(guild) {
    const saved = store.guild(guild.id);
    const { created } = saved;
    const failed = { channels: [], roles: [], rules: [] };
    const remove = async (kind, codeWhenGone, action) => {
      for (const id of [...created[kind]].reverse()) {
        try {
          await action(id);
        } catch (error) {
          if (error.code !== codeWhenGone) failed[kind].push(id); // already deleted by hand is fine
        }
      }
    };
    if (saved.oldSystemChannelId && guild.channels.cache.has(saved.oldSystemChannelId)) await guild.setSystemChannel(saved.oldSystemChannelId).catch(() => {});
    await remove('rules', 10066, (id) => guild.autoModerationRules.delete(id));
    await remove('channels', 10003, (id) => guild.channels.delete(id));
    await remove('roles', 10011, (id) => guild.roles.delete(id));
    Object.assign(saved, { created: failed, colorRoles: [], pingRoles: [], levelRoles: {}, oldSystemChannelId: null, logChannelId: null, levelChannelId: null, memberRoleId: null, moderatorRoleId: null });
    store.save();
    const left = failed.channels.length + failed.roles.length + failed.rules.length;
    return left === 0 ? '🧹 Done. Everything /setup made is gone.' : `🧹 Mostly done, but I couldn't delete ${left} thing${left === 1 ? '' : 's'}. Check that my role is near the top in Server Settings > Roles, then try /setup-undo again.`;
  }

  async function create(interaction) {
    const kind = interaction.options.getSubcommand();
    if (kind === 'role' && !interaction.memberPermissions.has(P.ManageRoles)) return interaction.reply({ content: 'You need the Manage Roles permission for that.', flags: 64 });
    await interaction.deferReply({ flags: 64 });
    const name = interaction.options.getString('name');
    if (kind === 'role') {
      const role = await makeRole(interaction.guild, { name, color: interaction.options.getString('color') });
      return interaction.editReply(`✅ Made <@&${role.id}>.`);
    }
    const channel = await makeChannel(interaction.guild, {
      name, kind: interaction.options.getString('type') ?? 'text',
      isPrivate: interaction.options.getBoolean('mods_only') ?? false, moderatorRoleId: store.guild(interaction.guildId).moderatorRoleId,
    });
    return interaction.editReply(`✅ Made <#${channel.id}>.`);
  }

  // Discord posts a "someone joined" message. This answers it and gives them the Member role.
  async function welcome(message) {
    const saved = store.guild(message.guildId);
    if (!saved.memberRoleId) return;
    const member = message.member ?? await message.guild.members.fetch(message.author.id);
    await member.roles.add(saved.memberRoleId).catch((error) => console.error('Could not give the Member role:', error.message));
    const find = (name) => message.guild.channels.cache.find((c) => c.name === name && c.type === ChannelType.GuildText);
    const links = [['rules', 'Read'], ['roles', 'Pick a color in'], ['general', 'Say hi in']].filter(([name]) => find(name)).map(([name, verb]) => `${verb} <#${find(name).id}>`);
    await message.channel.send({ embeds: [new EmbedBuilder().setColor(0x2ecc71).setTitle('👋 Welcome!').setDescription(`Hey <@${member.id}>, welcome to **${message.guild.name}**!\n${links.join(' • ')}`)] });
  }

  const themeOption = (o) => o.setName('theme').setDescription('What\'s your server about?').setRequired(true)
    .addChoices(...Object.entries(THEMES).map(([value, { label }]) => ({ name: label, value })));

  return {
    welcome,
    buttons: { setup: onButton, role: onRoleButton },
    commands: [
      { needs: P.Administrator, run: setup, data: new SlashCommandBuilder().setName('setup').setDescription('Build a whole server: channels, roles, rules and safety').setDefaultMemberPermissions(P.Administrator).addStringOption(themeOption) },
      { needs: P.Administrator, run: undo, data: new SlashCommandBuilder().setName('setup-undo').setDescription('Delete what /setup made').setDefaultMemberPermissions(P.Administrator) },
      { needs: P.ManageChannels, run: create, data: new SlashCommandBuilder().setName('create').setDescription('Make a channel or a role').setDefaultMemberPermissions(P.ManageChannels)
        .addSubcommand((s) => s.setName('channel').setDescription('Make a channel')
          .addStringOption((o) => o.setName('name').setDescription('Channel name').setMaxLength(100).setRequired(true))
          .addStringOption((o) => o.setName('type').setDescription('Text or voice?').addChoices({ name: 'Text', value: 'text' }, { name: 'Voice', value: 'voice' }))
          .addBooleanOption((o) => o.setName('mods_only').setDescription('Only mods can see it?')))
        .addSubcommand((s) => s.setName('role').setDescription('Make a role')
          .addStringOption((o) => o.setName('name').setDescription('Role name').setMaxLength(100).setRequired(true))
          .addStringOption((o) => o.setName('color').setDescription('A color code like #ff8800'))) },
    ],
  };
}

module.exports = { createSetup, BOT_PERMISSIONS, ROLES, THEMES, layout };
