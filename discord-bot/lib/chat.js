// The part that talks. It sends messages to Claude and gives back the answer.
const Anthropic = require('@anthropic-ai/sdk');
const { betaTool } = require('@anthropic-ai/sdk/helpers/beta/json-schema');
const { PermissionFlagsBits: P } = require('discord.js');
const { makeChannel, makeRole } = require('./make');

const REMEMBER = 16; // how many past messages it keeps for each channel
const MAX_NEW_THINGS = 10; // channels and roles one message can make

function systemPrompt(botName, serverName) {
  return `You are Claude, made by Anthropic, chatting in the Discord server "${serverName}" through a fan-made bot called ${botName}. The bot is run by the server owner, not by Anthropic.

Talk like a fun, kind friend who is good at explaining things. Discord messages are short, so answer in a few sentences unless someone asks for more. Discord formatting works (bold, lists, code blocks), but tables don't.

Several people share this chat. Each message starts with the name of the person who wrote it. Some of them may be teenagers, so keep everything suitable for them.

You only see messages that ping you, not the rest of the chat, and you can't see pictures. The bot also has slash commands that people run themselves: /setup builds a whole server, /help lists everything, and there are moderation commands and games. If someone wants moderation done, tell them which command to use, because you can't do it from chat.

If you have tools for making channels and roles, the person you're talking to is allowed to use them. Use them only when that person asks. If someone asks for a channel or role and you don't have the tools, tell them they need the Manage Channels or Manage Roles permission.`;
}

function createChat({ anthropic, store, config, today = () => new Date().toISOString().slice(0, 10) }) {
  const histories = new Map();
  const queues = new Map(); // answers one message at a time in each channel

  // Counts the message and returns a reason if they're over today's limit.
  function overLimit(userId) {
    const { data } = store;
    if (data.usage.day !== today()) data.usage = { day: today(), total: 0, users: {} };
    if (data.usage.total >= config.chatRepliesPerDay) return 'I\'ve used up all my chat messages for today. Come back tomorrow! 😴 (Games and commands still work.)';
    if ((data.usage.users[userId] ?? 0) >= config.chatRepliesPerPersonPerDay) return 'You\'ve used all your chat messages for today. Talk tomorrow! 😴 (Games and commands still work.)';
    data.usage.total += 1;
    data.usage.users[userId] = (data.usage.users[userId] ?? 0) + 1;
    store.save();
    return '';
  }

  function toolsFor(member) {
    const tools = [];
    let made = 0;
    const guarded = (permission, action) => async (input) => {
      if (!member.permissions.has(permission)) throw new Error('This person isn\'t allowed to do that.');
      if (made >= MAX_NEW_THINGS) throw new Error(`Only ${MAX_NEW_THINGS} new things can be made per message.`);
      made += 1;
      return action(input);
    };
    if (member.permissions.has(P.ManageChannels)) {
      tools.push(betaTool({
        name: 'create_channel',
        description: 'Create a new channel in this Discord server.',
        inputSchema: {
          type: 'object', additionalProperties: false, required: ['name', 'kind'],
          properties: {
            name: { type: 'string', description: 'Channel name' },
            kind: { type: 'string', enum: ['text', 'voice'] },
          },
        },
        run: guarded(P.ManageChannels, async ({ name, kind }) => {
          const channel = await makeChannel(member.guild, { name, kind });
          return `Created. Link to it by writing <#${channel.id}>`;
        }),
      }));
    }
    if (member.permissions.has(P.ManageRoles)) {
      tools.push(betaTool({
        name: 'create_role',
        description: 'Create a new role in this Discord server. The role is only a name and a color, with no special permissions.',
        inputSchema: {
          type: 'object', additionalProperties: false, required: ['name'],
          properties: {
            name: { type: 'string', description: 'Role name' },
            color: { type: 'string', description: 'Hex color such as #ff8800' },
          },
        },
        run: guarded(P.ManageRoles, async ({ name, color }) => {
          const role = await makeRole(member.guild, { name, color });
          return `Created the role "${role.name}".`;
        }),
      }));
    }
    return tools;
  }

  async function ask(channelId, member, text) {
    const history = histories.get(channelId) ?? [];
    const question = { role: 'user', content: `${member.displayName}: ${text}` };
    const tools = toolsFor(member);
    const request = {
      model: config.model,
      max_tokens: 4000, // keeps the cost of a single answer small
      output_config: { effort: 'low' },
      system: systemPrompt(config.botName, member.guild.name),
      messages: [...history, question],
    };
    // If the model declines something harmless by mistake, another one tries. Haiku doesn't have this.
    if (!config.model.includes('haiku')) Object.assign(request, { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });

    const answer = tools.length > 0
      ? await anthropic.beta.messages.toolRunner({ ...request, tools, thread: false, max_iterations: 6 })
      : await anthropic.beta.messages.create(request);
    if (answer.stop_reason === 'refusal') return 'Sorry, I can\'t help with that one. Ask me something else!';

    const reply = answer.content.filter((block) => block.type === 'text').map((block) => block.text).join('\n').trim() || 'Done! ✅';
    histories.set(channelId, [...history, question, { role: 'assistant', content: reply }].slice(-REMEMBER));
    return reply;
  }

  // Always gives back something to say, even when it goes wrong.
  async function reply(channelId, member, text) {
    if (!anthropic) return 'I can\'t chat yet, because my owner hasn\'t added a Claude API key. Everything else works, so try /help!';
    const limit = overLimit(member.id);
    if (limit) return limit;
    const turn = (queues.get(channelId) ?? Promise.resolve()).then(() => ask(channelId, member, text));
    queues.set(channelId, turn.catch(() => {}));
    try {
      return await turn;
    } catch (error) {
      console.error('Chat problem:', error.message);
      if (error instanceof Anthropic.AuthenticationError) return 'My Claude API key isn\'t working. My owner needs to check it!';
      if (/credit balance/i.test(error.message)) return 'I\'m out of Claude API credits. My owner needs to add more!';
      if (error instanceof Anthropic.RateLimitError) return 'I\'m getting too many messages. Try again in a minute!';
      return 'My brain glitched. 😵 Try again in a bit!';
    }
  }

  return { reply };
}

// Discord messages can be 2000 characters at most, so long answers get split.
function split(text, size = 1900) {
  const parts = [];
  let rest = text;
  while (rest.length > size) {
    let cut = rest.lastIndexOf('\n', size);
    if (cut < size / 2) cut = rest.lastIndexOf(' ', size);
    if (cut < size / 2) cut = size;
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  if (rest) parts.push(rest);
  return parts;
}

module.exports = { createChat, split };
