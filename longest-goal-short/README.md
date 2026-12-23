# 🌬️ He Scored From 96 Meters: a 3D explainer short

A 27-second vertical video (1080×1920, 30 fps) for a soccer account, the fifth in the series after
[`../soccer-short`](../soccer-short) (why a soccer ball curves),
[`../penalty-short`](../penalty-short) (why goalkeepers should stop diving),
[`../own-goals-short`](../own-goals-short) (the team that lost 149–0 on purpose) and
[`../barbados-short`](../barbados-short) (the own goal that won the game).

**The finished video:** [`the_96_meter_goal.mp4`](the_96_meter_goal.mp4)
**Cover image:** [`cover.jpg`](cover.jpg)
**Next in the series:** [`../fastest-goal-short`](../fastest-goal-short) (the fastest goal: 3.69 seconds)

Why this topic:

- **The 149–0 video is still the biggest one**, and its hook was one huge number. This one has "96 meters".
- **TikTok suggested the search "farthest goal in soccer"** on the last video, so people are looking for it.
- **The story is simple:** one kick, one bounce, one goal. The Barbados video had a harder rule to explain and got fewer views.
- **The ending runs into the start:** "Not a single fan was there when… this goalie scored a goal from here."

## What's in it

| Time | Shot | Narration |
|---|---|---|
| 0:00 | A goalie runs up and kicks it; the camera flies back the whole length of the field: **HERE** | "This goalie scored a goal from here." |
| 0:02 | Riding behind the ball with a live distance counter: 0 → **96.01 m**, **WORLD RECORD** | "That's ninety-six meters. The official world record!" |
| 0:05 | A life-size Statue of Liberty drops onto the field and falls over: **93 m** vs **96 m** | "That's longer than the Statue of Liberty is tall." |
| 0:08 | Close-up of the goalie: **?!** … **OOPS!** | "And he didn't even mean to do it!" |
| 0:09 | **TOM KING**, Newport County, Jan 19, 2021; the corner flag whips in the storm | "It was just a normal goal kick, on a really windy night." |
| 0:13 | The same kick with **NO WIND** against the real one; then **BOING!** | "But the wind carried the ball, it took one big bounce," |
| 0:16 | Slow motion from behind the net: the other goalie jumps and misses | "and it flew right over the other goalie." |
| 0:18 | His teammates go wild; after the game: **SORRY!** | "His team went crazy. But he said sorry to the other goalie." |
| 0:22 | He waves to the stands… and nobody is there: **0 FANS** | "And the craziest part? The stadium was totally empty." |
| 0:25 | The camera dives back down to the opening frame | "Not a single fan was there when" *(loops to the start)* |

## Ready to post

**Caption (5 hashtags):**
> He scored from 96 METERS… by accident 😱⚽ and nobody was there to see it #soccer #football #goalkeeper #worldrecord #footballfacts

**Pinned comment:**
> A goalie in Chile reportedly scored from 101 meters in 2023, but Guinness still lists this one 👀 Which one counts? 👇

**Other title ideas**
- The world record goal was an ACCIDENT
- World record goal… and 0 fans saw it
- This goalie said sorry for scoring

**Tips**
- "Farthest goal in soccer" is something people search for, so put it in the caption or on-screen title if you change anything.
- Don't add an end card. The last word runs straight into the first one, and that makes people watch twice.
- It's only *inspired by* the style of 3D explainer shorts. Don't tag or label it as an official
  Zack D. Films video, and don't use their name or logo.

## The facts (checked)

- **The goal:** Tom King, goalkeeper of Newport County, scored straight from a goal kick away to Cheltenham Town
  in League Two on 19 January 2021. It came in the 12th minute and the game ended 1–1.
- **The distance:** 96.01 m (105 yards), confirmed by Guinness World Records two days later. The old record was
  Asmir Begović's 91.9 m goal in 2013.
- **How it went in:** it was a windy night. The ball bounced once near the edge of the box and looped over the
  goalkeeper, Josh Griffiths.
- **By accident:** King said it was "not something that I intentionally set out to do". It was the first goal of his career.
- **The apology:** he said sorry to the other goalkeeper after full time.
- **No fans:** the game was played behind closed doors, in the Covid-19 pandemic.
- **The Statue of Liberty** is 93 m (305 ft) from the ground to the tip of the torch. That includes the pedestal.
- **About that word "official":** in March 2023 Leandro Requena scored for Cobresal in Chile from a reported 101 m.
  His club said it would apply for the record. One later article calls it the record, but Guinness's own page still
  listed Tom King's goal when we checked (December 2026). That's why the video says "official world record" and not
  "longest goal ever", and why it makes a good pinned comment.
- **Illustrations, not footage:** the faces are made up, the stadium is a generic small ground, and the kits are
  close but not exact. Exactly how windy it was isn't on record, so the simulation just uses the wind that makes the
  ball land where it really did (about 17 m/s). In that simulation the same kick without wind drops after 53 m.

Sources: [Guinness World Records: longest goal](https://www.guinnessworldrecords.com/world-records/111981-longest-goal-scored-in-a-competitive-football-soccer-match),
[Guinness World Records news, 2021](https://www.guinnessworldrecords.com/news/2021/1/british-goalkeeper-tom-king-breaks-record-for-longest-football-goal-646285),
[ITV News: King scores from goal kick, apologises](https://www.itv.com/news/wales/2021-01-20/newport-keeper-tom-king-scores-from-stunning-goal-kick-in-draw-with-cheltenham),
[Newport County: King's reaction](https://www.newport-county.co.uk/news/2021/january/tom-king-post-cheltenham),
[Cheltenham Town: match behind closed doors](https://www.ctfc.com/news/2021/january/newport-county-kick-off-time-changed/),
[Sky Sports](https://www.skysports.com/football/news/12194518/tom-king-newport-keepers-goal-lands-guinness-world-record),
[National Park Service: Statue of Liberty statistics](https://www.nps.gov/stli/historyculture/statue-statistics.htm),
[CNN: Leandro Requena](https://edition.cnn.com/2023/03/22/football/leandro-requena-goalkeeper-longest-goal-spt-intl).

## How it was made

Everything on screen is drawn by code; there are no downloaded models, photos or sounds. New in this one:

- **Players with faces** (`../soccer-short/scene/athlete.js`): bodies, hands, gloves, boots, hair and faces are sculpted from
  math formulas and can smile, gasp, frown and blink. They use the same skeleton as the old players, so later videos can use them too.
- **A rainy night stadium** (`scene/night.js`): floodlights that cast shadows, real 3D grass in the close-ups, almost 8,000 empty seats,
  flapping corner flags and rain.
- **A true-to-scale Statue of Liberty**, 93 m from the ground to the torch.
- **Wind in the ball physics:** gravity and air drag, with the air itself moving.
- **Motion blur:** fast shots average up to 6 renders per frame.
- **Captions that follow the voice:** each word is matched to the audio instead of being estimated.
- **Sound with no crowd:** wind, rain, kicks that echo around the empty stands, and crickets. The music is exactly 12 bars,
  so it loops without a seam.

The narration is [Kokoro](https://github.com/thewh1teagle/kokoro-onnx) TTS (voice `am_michael`, sped up a little). The frames
are rendered with headless Chromium + three.js.

```bash
cd ../soccer-short && npm install && cd ../longest-goal-short   # three.js lives in ../soccer-short
pip install kokoro-onnx soundfile scipy pyloudnorm
python make_voice.py ./models          # kokoro-v1.0.onnx + voices-v1.0.bin -> build/voice.wav, build/timeline.json
node render.mjs events                 # -> build/events.json (sound cue times)
python make_audio.py                   # -> build/mix.wav
./render_all.sh                        # -> build/video_noaudio.mp4
ffmpeg -i build/video_noaudio.mp4 -i build/mix.wav -map 0:v -map 1:a \
       -c:v libx264 -preset slower -crf 21 -maxrate 7.5M -bufsize 15M -pix_fmt yuv420p \
       -c:a aac -b:a 192k -ar 48000 -movflags +faststart -shortest the_96_meter_goal.mp4
```

Preview any moment with `BLUR=0 node render.mjs stills 2.0,23.4`. Make the cover with `node render.mjs cover cover.jpg`.
