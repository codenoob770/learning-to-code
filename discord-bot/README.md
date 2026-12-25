# Claude Bot 🤖

A Discord bot that chats using Claude, builds your server for you, helps moderate it, and runs games.

This is a fan-made bot. It's powered by Claude, but Anthropic doesn't make or run it.

## What it does

- **Chat:** ping the bot or use `/ask`. Admins can also say things like "make a channel called memes".
- **Build a server:** `/setup` makes channels, roles, rules, role buttons and safety filters. It shows you the plan first, and only adds things. `/setup-undo` removes what it made. `/create` makes one channel or role.
- **Moderate:** `/warn`, `/timeout`, `/kick`, `/ban`, `/clear`, `/lock`, `/slowmode` and more, with a private log. It also times out people who flood the chat.
- **Games:** `/trivia`, `/connect4`, `/tictactoe`, `/guess`, `/rps`, `/wouldyourather`, `/truthordare`, `/8ball`, `/poll` and more.
- **Levels:** people earn XP by chatting and winning. See `/rank`, `/leaderboard` and `/daily`.

Type `/help` in Discord to see everything.

## Start it on Windows

1. Install the **LTS** version of [Node.js](https://nodejs.org).
2. Double-click `start.bat`.
3. Paste your Discord bot token when it asks.
4. Paste a Claude API key to turn on chatting, or press Enter to skip it.
5. Open the link it shows you and pick your server.
6. Type `/setup` in your server.

Keep the window open. Closing it turns the bot off.

On a Mac or Linux, run `npm install` and then `npm start` in this folder.

If the bot says it isn't allowed to do something, open **Server Settings > Roles** and drag the bot's role to the top.

## Chatting costs money

Everything except chatting is free. Chatting uses the Claude API, which is separate from a Claude subscription and is paid for by how much you use it.

- Make a key at https://platform.claude.com/keys/api-keys and add credits under Billing. Ask a parent first if you're not an adult.
- With the normal settings, an answer costs very roughly 1 to 2 cents.
- `config.js` limits the bot to 100 answers a day in total and 25 per person. You can change that, or switch to a cheaper model.
- Set a spending limit in the Claude Console too, to be safe.
- Messages sent to the bot go to Anthropic to be answered. The normal model needs them to be kept for 30 days.

## Keep your token and key secret

The bot saves them in a file called `.env`. Never share or upload that file. If someone sees your token, click **Reset Token** in the Discord Developer Portal. If someone sees your Claude key, delete it in the Claude Console. Then delete `.env` and start the bot again.

If you don't want other people adding your bot to their servers, turn off **Public Bot** in the Developer Portal.

## Change things

- `config.js` has the name, limits and moderation settings.
- `questions.js` has the trivia questions. The first answer must be the right one.
- `assets/avatar.png` is the first profile picture. After that, change it in the Developer Portal.

Restart the bot after changing a file.
