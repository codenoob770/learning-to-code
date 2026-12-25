# Soccer Trivia Bot ⚽

A Discord bot with three commands:

- `/trivia` asks a question. Everyone gets one guess and 15 seconds.
- `/leaderboard` shows who has the most points in your server.
- `/soccerfact` gives a random soccer fact.

## Start it on Windows

1. Install the **LTS** version of [Node.js](https://nodejs.org).
2. Double-click `start.bat`.
3. Paste your bot token when it asks, and press Enter. It only asks once.
4. Open the link it shows you and pick your server.
5. Type `/trivia` in your server.

Keep the window open. Closing it turns the bot off.

On a Mac or Linux, run `npm install` and then `npm start` in this folder.

## Keep your token secret

The bot saves your token in a file called `.env`. Never share or upload that file.
If someone sees your token, click **Reset Token** in the Discord Developer Portal,
delete `.env`, and start the bot again with the new token.

## Add your own questions

Open `questions.js`, copy one block, and change the words. The first answer must be
the right one. Save the file and restart the bot.
