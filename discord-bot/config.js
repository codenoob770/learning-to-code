// Settings you can change. Save this file and restart the bot after a change.
module.exports = {
  botName: 'Claude Bot',

  // Chatting costs real money (see README.md), so these limits stop surprise bills.
  // They count replies per day, across every server the bot is in.
  chatRepliesPerDay: 100,
  chatRepliesPerPersonPerDay: 25,

  // The Claude model that answers. 'claude-haiku-5-5' costs far less but is less smart.
  model: 'claude-opus-5-6',

  // Warnings before someone is automatically timed out for an hour.
  warningsBeforeTimeout: 3,

  // Should /setup make Discord block swear words? (Slurs and sexual words are always blocked.)
  blockSwearing: true,
};
