# 🥅 The Team That Lost 149–0 (On Purpose): a 3D explainer short

A 29-second vertical video (1080×1920, 30 fps) for a soccer account, the third in the series after
[`../soccer-short`](../soccer-short) (why a soccer ball curves) and
[`../penalty-short`](../penalty-short) (why goalkeepers should stop diving).

**The finished video:** [`the_team_that_lost_149_0.mp4`](the_team_that_lost_149_0.mp4)
**Cover image:** [`cover.jpg`](cover.jpg)
**Next in the series:** [`../barbados-short`](../barbados-short) (the own goal that won the game)

The first two videos were around 45–50 seconds. This one is built to be watched all the way through
(and again):

- **Shorter:** 29 seconds.
- **The payoff is on screen from the first frame:** a big 148–0 scoreboard that flips to 149 as the ball
  smashes into the net.
- **A new shot every 2–3 seconds.**
- **The last frame matches the first:** the video loops cleanly back into the opening.

## What's in it

| Time | Shot | Narration |
|---|---|---|
| 0:00 | Behind the net: a red player blasts it in, scoreboard 148–0 → **149–0** | "This team lost a soccer game 149 to zero." |
| 0:04 | Own-goal montage from three angles, **OWN GOAL!** stamps | "And every single goal was an own goal." |
| 0:06 | 3D map, a pin drops on Madagascar, **OCTOBER 31, 2002** | "It happened in Madagascar, in 2002." |
| 0:09 | Angry players surround the referee: **THE GAME BEFORE** | "In their last game, they were furious at the referee." |
| 0:12 | A gold trophy tips off its stand: **TITLE LOST** | "They believed he cost them the title." |
| 0:14 | Kick-off: the team turns around and boots it toward **their own goal**: **PROTEST!** | "So in the next game, they protested." |
| 0:16 | Fast-forward, own goal after own goal, the score racing up | "Over and over, they kicked the ball into their own net." |
| 0:19 | Adema stand around (one sits down for a nap, Zzz) | "The other team just stood there and watched." |
| 0:21 | A dial sweeps to **36 SECONDS** | "That's about one goal every 36 seconds." |
| 0:24 | The coach on the sideline: **BANNED · 3 YEARS** | "Their coach got banned for three years." |
| 0:26 | Final 149–0 scoreboard + **WORLD RECORD** badge, back to the opening shot | "And it's still a world record today." |

## Ready to post

**Caption (5 hashtags):**
> They lost 149–0… on purpose 🤯⚽ #soccer #football #owngoal #worldrecord #footballfacts

**Other title ideas**
- The team that lost 149–0 on purpose
- 149 own goals in ONE game
- The weirdest protest in soccer history

**Tips**
- Pin a comment that's easy to answer, like "What's the biggest loss your team ever had? 👇".
- The ending runs straight back into the start. Don't add an end card, or the loop breaks.
- Like the other two, it's only *inspired by* the style of 3D explainer shorts. Don't tag or label it
  as an official Zack D. Films video, and don't use their name or logo.

## The facts (checked)

- **The match:** On 31 October 2002, AS Adema beat Stade Olympique de l'Emyrne (SOE) 149–0 in the
  final round of Madagascar's national championship. All 149 goals were own goals that SOE scored on
  purpose. Guinness World Records lists it as both the *most own goals scored in a football match by
  a team* and the *most own goals in a domestic league football match*.
- **Why:** SOE (the reigning champions) were protesting refereeing in their previous match. That
  draw against DSA Antananarivo ended their title chances. Reports disagree on that draw's score, so
  the video doesn't give it.
- **"The other team just stood there and watched":** contemporary reports describe Adema's players
  standing and watching as SOE kept scoring into their own net.
- **"About one goal every 36 seconds":** this is the video's own arithmetic, 90 minutes × 60 ÷ 149
  goals ≈ 36.2 seconds, assuming the goals were spread over a normal 90-minute game.
- **The coach:** Madagascar's football federation (FMF) suspended SOE coach Ratsimandresy
  Ratsarazaka for three years. Some players were also suspended, but reports differ on the details,
  so the video leaves them out.
- **Where:** sources disagree on the city (Toamasina or Antananarivo), so the map pin marks
  Madagascar, not a city.
- **Illustrations, not footage:** the kits are neutral stand-ins (red = SOE, blue = Adema), and the
  scenes are re-imagined. During the fast-forward the scoreboard jumps ahead several goals at a time.
  The map coastlines are simplified by hand.

Sources: [Guinness World Records: most own goals in a match by a team](https://www.guinnessworldrecords.com/world-records/110280-most-own-goals-scored-in-a-football-soccer-match-by-a-team),
[Guinness World Records: most own goals in a domestic league match](https://www.guinnessworldrecords.com/world-records/101619-most-own-goals-in-a-domestic-league-football-match),
[Wikipedia: AS Adema 149–0 SO l'Emyrne](https://en.wikipedia.org/wiki/AS_Adema_149%E2%80%930_SO_l%27Emyrne),
[The Seattle Times, 2 Nov 2002 (AP)](https://archive.seattletimes.com/archive/20021102/websoccer02/madagascar-team-scores-149-own-goals-in-a-game),
[New Vision, 2002: "149ers to be banned"](https://www.newvision.co.ug/news/1045783/149ers-banned).

## How it was made

Same engine as the first two videos: the stadium, players, ball and ball physics are imported from
`../soccer-short/scene`. New in this one:

- An extruded 3D map of Madagascar and the African coast.
- A gold trophy, lit in a dark studio with a reflection environment.
- A broadcast-style scoreboard that counts up through the video.
- Rubber-stamp captions.

The narration is [Kokoro](https://github.com/thewh1teagle/kokoro-onnx) TTS (voice `am_michael`,
sped up a little for this format). Every sound (kicks, nets, whistles, the trophy clang, the snore,
the record fanfare and the sneaky music) is synthesized in `make_audio.py`, and the frames are
rendered with headless Chromium + three.js.

```bash
cd ../soccer-short && npm install && cd ../own-goals-short   # three.js lives in ../soccer-short
pip install kokoro-onnx soundfile scipy pyloudnorm
python make_voice.py ./models          # kokoro-v1.0.onnx + voices-v1.0.bin -> build/voice.wav, build/timeline.json
node render.mjs events                 # -> build/events.json (sound cue times)
python make_audio.py                   # -> build/mix.wav
./render_all.sh                        # -> build/video_noaudio.mp4
ffmpeg -i build/video_noaudio.mp4 -i build/mix.wav -map 0:v -map 1:a \
       -c:v libx264 -preset slower -crf 21 -maxrate 7.5M -bufsize 15M -pix_fmt yuv420p \
       -c:a aac -b:a 192k -ar 48000 -movflags +faststart -shortest the_team_that_lost_149_0.mp4
```

Preview any moment with `node render.mjs stills 2.0,23.4`.
