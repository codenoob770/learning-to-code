# ⚽ Find the Soccer Players

A Roblox game: 100 soccer players are hiding in 12 places. Walk into one to collect them!
Made for playing together: in CO-OP, when one of you finds a player, everybody in the party gets it.

## How to play it

You need a **Windows PC or a Mac** to set it up once. After that you can play on a phone, tablet or computer.

1. Install **Roblox Studio** (free) from create.roblox.com and log in.
2. Double-click **FindTheSoccerPlayers.rbxl**. The whole game is already inside.
3. Press **Play** (F5) to try it.
4. To play with your partner: **File > Publish to Roblox**, give it a name, and keep it private.
   If it says "available to players ages 16+", it is public. Open **Manage audience** and switch it to **Playtest**.
5. Then **File > Invite early testers** and pick your partner's Roblox account (you need to be friends on Roblox). They can now join. Roblox has age rules for this, so ask a grown-up to help.
6. In the game, press **CO-OP** and **INVITE**. Next time you both play, you are a team again by yourself.

**Getting a new version of the game?** Open the new file in Studio, choose **File > Publish to Roblox As...** and pick your
**existing** game (not "Create new"). Then everybody leaves the game and joins again. Your finds stay saved, because they belong to
the published game and not to the file. Anything you changed yourself in Studio is replaced by the new file.

Your finds are saved in the published game. When you test inside Studio, it says "Saving is off" unless you turn on
**Enable Studio Access to API Services** in the game settings (Security).

## What is in it

- **100 players, 12 rarities**: Very Easy, Easy, Medium, Tricky, Hard, Very Hard, Extreme, Insane, Legendary, Mythic, Godly, IMPOSSIBLE.
- **12 places**: stadium, city, beach, jungle, desert, snow, volcano, candy kingdom, school, crystal caves, the moon and the GOAT Tower.
- **Sticker book** with a picture, number, fact and hint for every player.
- **Secrets**: a vault that opens after 5 goals, a color code, temple buttons, and a door that only opens with two people.
- **Extras**: golden balls, radar, speed boots, trails, mini buddies, titles, fast travel.

Keys on a computer: Shift = sprint, B = book, M = map, P = co-op.

## Change it

- `src/shared/Config.luau`: easy settings (speed, coins, party size).
- **Before you ever make it public**, set `UseRealNames = false` there. Real names are fine for a private family game, but a public game should not use them without permission.
- `src/shared/Roster.luau`: the players. `map/zones/`: the places. `src/server` and `src/client`: how it works.

You can also change things right in Studio (ReplicatedStorage > Shared > Config).

## For builders

Needs [Lune](https://lune-org.github.io/docs) and Node.

- `lune run map/build.luau` builds the .rbxl
- `lune run tools/test/play.luau` plays the real scripts with three pretend players (299 checks)
- `lune run tools/art_players.luau`, then `node tools/art.mjs` draws `art/icon.png` and `art/thumbnail.png` (made-up players only)
- `node tools/check_ladders.mjs` checks that nothing blocks a ladder (both scripts below run it too)
- `tools/quick.sh` checks every place fast, `tools/check.sh` lets a robot walk and jump from the start to every player
- `node tools/preview.mjs` and `node tools/ui.mjs` draw the map, the characters and the screens
