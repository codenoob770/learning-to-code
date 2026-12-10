"""Generate the narration with Kokoro TTS and write build/timeline.json.

Usage: python make_voice.py <models_dir>
"""
import json, re, sys
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

MODELS = sys.argv[1]
VOICE = "am_michael"
SPEED = 1.12  # brisk: built to be short
LEAD_IN = 0.25  # seconds of silence before the first word

kokoro = Kokoro(f"{MODELS}/kokoro-v1.0.onnx", f"{MODELS}/voices-v1.0.bin")
segments = json.load(open("narration.json"))

def trim(samples, sr, thresh=0.01):
    """Cut silence off both ends so we know exactly when speech starts/stops."""
    env = np.convolve(np.abs(samples), np.ones(int(sr * 0.01)) / int(sr * 0.01), mode="same")
    idx = np.where(env > thresh)[0]
    if len(idx) == 0:
        return samples
    a = max(0, idx[0] - int(sr * 0.02))
    b = min(len(samples), idx[-1] + int(sr * 0.06))
    return samples[a:b]

def syllables(word):
    w = re.sub(r"[^a-z]", "", word.lower())
    groups = re.findall(r"[aeiouy]+", w)
    n = max(1, len(groups))
    if w.endswith("e") and n > 1 and not w.endswith("le"):
        n -= 1
    return n

def word_weights(words):
    out = []
    for w in words:
        wt = syllables(w) + 0.35
        if w.endswith((",", ".", "?", "!")):
            wt += 0.9  # the voice pauses at punctuation
        out.append(wt)
    return out

# words the text-to-speech gets wrong (phoneme -> fixed phoneme)
PHONEME_FIXES = {
    "ɡɹɛnˈɑːdə": "ɡɹənˈeɪdə",  # Grenada is "gruh-NAY-duh", not like Granada in Spain
}

# spoken text -> on-screen caption tokens
CAPTION_MERGES = {
    ("nineteen", "ninety-four,"): "1994,",
    ("two", "to", "one."): "2–1.",
    ("four", "to", "two."): "4–2.",
    ("two", "goals."): "2 GOALS.",
}

timeline = {"segments": []}
t = LEAD_IN
all_audio = [np.zeros(int(24000 * LEAD_IN), dtype=np.float32)]
sr_out = 24000
for seg in segments:
    ph = kokoro.tokenizer.phonemize(seg["text"], "en-us")
    fixed = ph
    for a, b in PHONEME_FIXES.items():
        fixed = fixed.replace(a, b)
    if fixed != ph:
        print(f"  pronunciation fix in {seg['id']}: {fixed}")
        samples, sr = kokoro.create(fixed, voice=VOICE, speed=SPEED, is_phonemes=True)
    else:
        samples, sr = kokoro.create(seg["text"], voice=VOICE, speed=SPEED, lang="en-us")
    sr_out = sr
    samples = trim(samples.astype(np.float32), sr)
    dur = len(samples) / sr
    words = seg["text"].split()
    weights = word_weights(words)
    total = sum(weights)
    # word timings, proportional to estimated syllables (+ punctuation pauses)
    wt = []
    acc = t
    for w, g in zip(words, weights):
        d = dur * g / total
        wt.append({"w": w, "s": round(acc, 3), "e": round(acc + d, 3)})
        acc += d
    # merge tokens for captions (e.g. "nineteen ninety-seven," -> "1997,")
    merged = []
    i = 0
    while i < len(wt):
        hit = False
        for key, rep in CAPTION_MERGES.items():
            n = len(key)
            if tuple(x["w"].lower() for x in wt[i:i + n]) == key:
                merged.append({"w": rep, "s": wt[i]["s"], "e": wt[i + n - 1]["e"]})
                i += n
                hit = True
                break
        if not hit:
            merged.append(wt[i])
            i += 1
    timeline["segments"].append({
        "id": seg["id"], "text": seg["text"], "start": round(t, 3),
        "end": round(t + dur, 3), "words": merged,
    })
    all_audio.append(samples)
    pause = seg.get("pause", 0.3)
    all_audio.append(np.zeros(int(sr * pause), dtype=np.float32))
    t += dur + pause

voice = np.concatenate(all_audio)
voice = voice / (np.max(np.abs(voice)) + 1e-9) * 0.89
sf.write("build/voice.wav", voice, sr_out)
timeline["duration"] = round(len(voice) / sr_out, 3)
json.dump(timeline, open("build/timeline.json", "w"), indent=1)
for s in timeline["segments"]:
    print(f'{s["id"]:8s} {s["start"]:6.2f} -> {s["end"]:6.2f}  ({s["end"]-s["start"]:.2f}s)')
print("total", timeline["duration"])
