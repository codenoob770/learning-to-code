// Makes single channels and roles. Used by /create and by the chat.
const { ChannelType, OverwriteType, PermissionFlagsBits: P } = require('discord.js');

const KINDS = { text: ChannelType.GuildText, voice: ChannelType.GuildVoice };

function parseColor(color) {
  const hex = /^#?([0-9a-f]{6})$/i.exec(color ?? '');
  return hex ? parseInt(hex[1], 16) : 0;
}

function cleanName(name) {
  const clean = String(name ?? '').trim().slice(0, 100);
  if (!clean) throw new Error('It needs a name.');
  return clean;
}

function staffOnly(guild, moderatorRoleId) {
  const list = [
    { id: guild.roles.everyone.id, type: OverwriteType.Role, deny: [P.ViewChannel] },
    { id: guild.members.me.id, type: OverwriteType.Member, allow: [P.ViewChannel, P.SendMessages] },
  ];
  if (moderatorRoleId && guild.roles.cache.has(moderatorRoleId)) list.push({ id: moderatorRoleId, type: OverwriteType.Role, allow: [P.ViewChannel] });
  return list;
}

function makeChannel(guild, { name, kind = 'text', isPrivate = false, moderatorRoleId }) {
  return guild.channels.create({
    name: cleanName(name), type: KINDS[kind] ?? ChannelType.GuildText,
    ...(isPrivate ? { permissionOverwrites: staffOnly(guild, moderatorRoleId) } : {}),
  });
}

function makeRole(guild, { name, color, hoist = false, permissions = [] }) {
  return guild.roles.create({ name: cleanName(name), colors: { primaryColor: parseColor(color) }, hoist, permissions, mentionable: false });
}

module.exports = { makeChannel, makeRole, staffOnly };
