# 🧤 Why Goalkeepers Should Stop Diving on Penalties: a 3D explainer short

A 50-second vertical video (1080×1920, 30 fps) for a soccer account, the second
in the series after [`../soccer-short`](../soccer-short) (why a soccer ball curves).

**The finished video:** [`why_goalkeepers_should_stop_diving.mp4`](why_goalkeepers_should_stop_diving.mp4)
**Cover image:** [`cover.jpg`](cover.jpg)
**Next in the series:** [`../own-goals-short`](../own-goals-short) (the team that lost 149–0 on purpose)

## What's in it

| Time | Shot | Narration |
|---|---|---|
| 0:00 | Keeper dives, the ball goes straight down the middle | "This is why goalkeepers should probably stop diving on penalties." |
| 0:04 | Slow motion with a stopwatch: 0.48 s from kick to goal line | "A hard penalty can reach the goal in about half a second." |
| 0:08 | Same kick from behind the goal: BALL vs DIVE race bars, "TOO LATE!" | "And diving to the corner takes even longer than that." |
| 0:11 | "LEFT? RIGHT?", the keeper guesses, dives before the kick, and saves it | "That means keepers have to guess, and dive before they can see where it's going." |
| 0:16 | Fast-forward montage, counter to 286 | "But scientists studied 286 penalties, and found something weird." |
| 0:20 | Ghost keepers diving both ways, **94%** | "Keepers dived left or right 94% of the time." |
| 0:24 | Keeper stays and catches it, save-rate bars: 14% / **33%** / 13% | "Yet the keepers who stayed in the middle saved more than twice as often." |
| 0:28 | Keeper stands still, ball goes in: "JUST STOOD THERE..." | "So why do they keep diving? Because letting in a goal while just standing there feels way worse." |
| 0:34 | 1976 flashback (old-film look), Panenka at the top of his run-up | "In 1976, one player used this to win the Euros." |
| 0:39 | The keeper dives, the chip floats down the middle | "He knew the keeper would dive. So he chipped it, softly, right down the middle." |
| 0:43 | Into the net, Panenka celebrates: **THE PANENKA** | "His name was Antonin Panenka. And today, that kick is called a Panenka." |

## Ready to post

**Caption (5 hashtags):**
> Goalkeepers have been doing it wrong 😳🧤 #soccer #football #penalty #goalkeeper #panenka

**Other title ideas**
- Why goalkeepers should stop diving on penalties
- Science says goalkeepers are doing penalties wrong
- The penalty trick that won the Euros

**Tips**
- Pin a comment like "Would you dive or stay in the middle? 👇": it's an easy question to answer.
- Post it a day or two after the curve video, so people who liked that one see this one.
- Like the first video, it's *inspired by* the style of 3D explainer shorts. Don't tag or label it
  as an official Zack D. Films video, and don't use their name or logo.

## The facts (checked)

- **The study:** Bar-Eli, Azar, Ritov, Keidar-Levin & Schein, *"Action bias among elite soccer
  goalkeepers: The case of penalty kicks"*, Journal of Economic Psychology 28(5), 606–621 (2007).
  They analysed **286** penalty kicks from top leagues and championships. Keepers jumped left or
  right in **93.7%** of them. Keepers who stayed in the centre stopped **33.3%** of kicks, against
  **14.2%** when diving left and **12.6%** when diving right (also summarised by the British
  Psychological Society's Research Digest). The authors explain it with *norm theory*: because
  diving is the norm, conceding a goal after staying still feels worse than conceding one after
  diving.
- **"About half a second":** research on penalties puts the ball's flight at roughly 0.5 s or less.
  A keeper needs at least about 0.6 s, and up to about 1 s, to dive to a corner, so keepers have to
  move before or right as the ball is struck (see e.g. doi:10.1007/s12662-018-0506-3). The 0.48 s on
  screen is the video's own simulated shot (26.5 m/s, about 59 mph, into the top corner).
- **1976:** The Euro 1976 final in Belgrade on 20 June 1976 ended Czechoslovakia 2–2 West Germany.
  Uli Hoeneß missed West Germany's fourth penalty. Antonín Panenka took the decisive kick and chipped
  it softly down the middle as Sepp Maier dived to his left. Czechoslovakia won the shoot-out 5–3,
  and the chipped penalty has been called a "Panenka" ever since (UEFA's history pages).
- The kit colours in the flashback are neutral stand-ins, not the real 1976 kits.

## How it was made

Same engine as the first video (stadium, players, ball and ball physics are imported from
`../soccer-short/scene`). The narration is [Kokoro](https://github.com/thewh1teagle/kokoro-onnx)
TTS (voice `am_michael`, with a phoneme fix so it says "pa-NEN-ka"), every sound is synthesized in
`make_audio.py`, and the frames are rendered with headless Chromium + three.js.

```bash
cd ../soccer-short && npm install && cd ../penalty-short   # three.js lives in ../soccer-short
pip install kokoro-onnx soundfile scipy pyloudnorm
python make_voice.py ./models          # kokoro-v1.0.onnx + voices-v1.0.bin -> build/voice.wav, build/timeline.json
node render.mjs events                 # -> build/events.json (sound cue times)
python make_audio.py                   # -> build/mix.wav
./render_all.sh                        # -> build/video_noaudio.mp4
ffmpeg -i build/video_noaudio.mp4 -i build/mix.wav -map 0:v -map 1:a \
       -c:v libx264 -preset slower -crf 21 -maxrate 7.5M -bufsize 15M -pix_fmt yuv420p \
       -c:a aac -b:a 192k -ar 48000 -movflags +faststart -shortest why_goalkeepers_should_stop_diving.mp4
```

Preview any moment with `node render.mjs stills 2.0,22.5`.
