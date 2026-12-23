# 🇧🇧 The Own Goal That Won the Game: a 3D explainer short

A 29-second vertical video (1080×1920, 30 fps) for a soccer account, the fourth in the series after
[`../soccer-short`](../soccer-short) (why a soccer ball curves),
[`../penalty-short`](../penalty-short) (why goalkeepers should stop diving) and
[`../own-goals-short`](../own-goals-short) (the team that lost 149–0 on purpose).

**The finished video:** [`the_own_goal_that_won_the_game.mp4`](the_own_goal_that_won_the_game.mp4)
**Cover image:** [`cover.jpg`](cover.jpg)
**Next in the series:** [`../longest-goal-short`](../longest-goal-short) (the world record goal: 96 meters, by accident)

The 149–0 video got about 3–4 times the views of the first two. This one uses the same recipe:

- **A crazy true match.**
- **Under 30 seconds.**
- **The payoff in the first second:** a player smashes the ball into his *own* net, and the scoreboard flips to 2–2.
- **A new shot every 2–3 seconds.**
- **A clean loop:** the last frame rewinds into the first.

## What's in it

| Time | Shot | Narration |
|---|---|---|
| 0:00 | A Barbados player blasts it into his own net; the scoreboard goes 2–1 → **2–2**; **ON PURPOSE?!** | "This team scored an own goal on purpose." |
| 0:02 | He runs off celebrating; a light bulb and **GENIUS** | "And it was genius." |
| 0:04 | Versus screen, Barbados flag vs Grenada flag, **1994**, **MUST WIN BY 2** | "In 1994, Barbados had to beat Grenada by 2 goals." |
| 0:09 | Grenada score in the 83rd minute: 2–0 → **2–1**, **NOT ENOUGH** | "But late in the game, they only led 2–1." |
| 0:11 | Studio: a golden ball rises and splits in two: **1 GOAL = 2 GOALS** | "And in this tournament, a goal in extra time counted double." |
| 0:15 | The keeper rolls it out; the defender turns and fires it into his own net: **2–2, EXTRA TIME!** | "So Barbados scored on themselves, to force extra time." |
| 0:18 | The whole pitch from above, arrows to both nets: **EITHER ONE = BARBADOS OUT** | "Now Grenada could score in either net to knock them out." |
| 0:21 | Split screen: Barbados defending Grenada's net *and* their own: **BOTH!** | "So Barbados defended both goals!" |
| 0:24 | Extra time: the golden goal, the ball turns gold, the scoreboard jumps to **4–2**, **WON BY EXACTLY 2** | "They held on, scored in extra time, and won 4–2." |
| 0:27 | The tape rewinds to the own goal from the start: **THIS** | "All thanks to this." |

## Ready to post

**Caption (5 hashtags):**
> Craziest soccer matches pt. 2: they scored an own goal ON PURPOSE… and it won them the game 🤯⚽ #soccer #football #owngoal #footballfacts #barbados

**Other title ideas**
- The own goal that WON the game
- Barbados scored on themselves… on purpose
- The weirdest rule in soccer history

**Tips**
- Calling it "pt. 2" links it to the 149–0 video, so people who liked that one know there's a series to follow.
- Pin a comment that's easy to answer, like "Would YOU have scored the own goal? 👇".
- The ending runs straight back into the start. Don't add an end card, or the loop breaks.
- Like the others, it's only *inspired by* the style of 3D explainer shorts. Don't tag or label it
  as an official Zack D. Films video, and don't use their name or logo.

## The facts (checked)

- **The match:** 27 January 1994, a qualifier for the 1994 Shell Caribbean Cup. Barbados needed to win by
  at least two goals to reach the finals.
- **The rule:** the organisers wanted no draws. A game level after 90 minutes went to extra time, and
  the first goal in extra time (a "golden goal") won the game *and* counted as two goals.
- **What happened:**
  - Barbados led 2–0, and Grenada pulled one back late (most accounts say the 83rd minute). A 2–1
    win wasn't enough.
  - With a few minutes left, Barbados deliberately put the ball into their own net to make it 2–2
    and force extra time, where one golden goal would give them the 2-goal win they needed.
  - Now any goal before full time, at *either* end, would leave a one-goal margin and put Grenada
    through, so Grenada attacked both nets. Barbados defended both ends until full time.
  - In extra time Barbados scored the golden goal (Trevor Thorne, by most accounts), which counted
    double: a 4–2 win by exactly 2 goals.
- **Afterwards:** FIFA did not punish Barbados, and the double golden goal rule was dropped after
  that tournament. Barbados went out in the group stage of the finals.
- **Illustrations, not footage:** the players and scenes are re-imagined, and the kit colours follow
  each country's flag. Accounts differ on some details (exact minutes, who scored the own goal), so
  the video sticks to what they agree on and names no players.

Sources: [Wikipedia: Barbados 4–2 Grenada](https://en.wikipedia.org/wiki/Barbados_4%E2%80%932_Grenada),
[Wikipedia: 1994 Caribbean Cup](https://en.wikipedia.org/wiki/1994_Caribbean_Cup),
[Mental Floss: The Strangest Soccer Match Ever Played](https://mentalfloss.com/article/29080/strangest-soccer-match-ever-played),
[Bleacher Report: Barbados vs. Grenada in '94](https://bleacherreport.com/articles/74831-barbados-vs-grenada-in-94-the-most-bizarre-match-ever),
[Sportskeeda: the most bizarre football match ever played](https://www.sportskeeda.com/football/barbados-vs-grenada-1994-the-most-bizzare-football-match-ever-played),
[Snopes: Barbados own goal](https://www.snopes.com/sports/soccer/barbados.asp).

## How it was made

Same engine as the other videos: the stadium, players, ball and ball physics are imported from
`../soccer-short/scene`. New in this one:

- **A full-length pitch** with a goal at each end (`fullPitch` in `../soccer-short/scene/world.js`).
  The older videos render exactly as before.
- **Split-screen shots:** one renderer drawing two cameras.
- **A versus screen:** both national flags drawn in code.
- **A gold studio ball** that splits in two.
- **A tape-rewind loop back to the opening.**

The narration is [Kokoro](https://github.com/thewh1teagle/kokoro-onnx) TTS (voice `am_michael`,
sped up a little, with "Grenada" fixed to the right pronunciation). Every sound is synthesized in
`make_audio.py`:

- The music: a sunny steel-pan soca groove, timed so "genius" and the golden goal land on a downbeat.
  It stops like a record on "on purpose".
- Kicks, nets, whistles, the crowd's confused "ohhh", the heartbeat and the golden-goal roar.

The frames are rendered with headless Chromium + three.js.

```bash
cd ../soccer-short && npm install && cd ../barbados-short   # three.js lives in ../soccer-short
pip install kokoro-onnx soundfile scipy pyloudnorm
python make_voice.py ./models          # kokoro-v1.0.onnx + voices-v1.0.bin -> build/voice.wav, build/timeline.json
node render.mjs events                 # -> build/events.json (sound cue times)
python make_audio.py                   # -> build/mix.wav
./render_all.sh                        # -> build/video_noaudio.mp4
ffmpeg -i build/video_noaudio.mp4 -i build/mix.wav -map 0:v -map 1:a \
       -c:v libx264 -preset slower -crf 21 -maxrate 7.5M -bufsize 15M -pix_fmt yuv420p \
       -c:a aac -b:a 192k -ar 48000 -movflags +faststart -shortest the_own_goal_that_won_the_game.mp4
```

Preview any moment with `node render.mjs stills 2.0,23.4`.
