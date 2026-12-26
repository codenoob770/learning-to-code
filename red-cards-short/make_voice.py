"""Generate the narration with Kokoro TTS and write build/timeline.json.

Usage: python make_voice.py <models_dir>
"""
import hashlib, json, os, re, sys
import numpy as np
import soundfile as sf
from scipy.fft import dct
from kokoro_onnx import Kokoro

MODELS = sys.argv[1]
VOICE = "am_michael"
SPEED = 1.17  # brisk: built to be short
LEAD_IN = 0.16  # short: the last line runs straight into the first one when the video loops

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

def mfcc(x, sr, hop=0.005, win=0.025, nmel=40, ncep=14):
    """Plain MFCC frames (one every `hop` seconds), mean/variance normalised."""
    n, h, nfft = int(sr * win), int(sr * hop), 1024
    x = np.pad(np.append(x[0], x[1:] - 0.97 * x[:-1]), (n // 2, n))
    frames = np.stack([x[i:i + n] * np.hanning(n) for i in range(0, len(x) - n, h)])
    spec = np.abs(np.fft.rfft(frames, nfft)) ** 2
    mel = lambda f: 2595 * np.log10(1 + f / 700)
    edges = 700 * (10 ** (np.linspace(mel(80), mel(8000), nmel + 2) / 2595) - 1)
    bins = np.fft.rfftfreq(nfft, 1 / sr)
    fb = np.stack([np.clip(np.minimum((bins - lo) / (mi - lo), (hi - bins) / (hi - mi)), 0, None) for lo, mi, hi in zip(edges, edges[1:], edges[2:])])
    e = np.log(spec @ fb.T + 1e-7)
    c = dct(e, axis=1, norm="ortho")[:, :ncep]
    c[:, 0] *= 0.5
    return (c - c.mean(0)) / (c.std(0) + 1e-6)

def align_words(samples, sr, words):
    """Where does each word really start and end? Speak every word on its own with the same voice, glue
    the pieces together (so their boundaries are known), then warp that onto the real sentence (DTW)."""
    pieces, marks, pos = [], [], 0
    for w in words:
        p, _ = speak(re.sub(r"[^\w' -]", "", w))
        p = trim(p.astype(np.float32), sr, 0.02)
        pieces.append(p); marks.append(pos); pos += len(p)
    marks.append(pos)
    A, B = mfcc(np.concatenate(pieces), sr), mfcc(samples, sr)
    na, nb = len(A), len(B)
    cost = np.sqrt(((A[:, None] - B[None]) ** 2).sum(-1))
    D = np.full((na + 1, nb + 1), np.inf); D[0, 0] = 0
    for i in range(1, na + 1):
        for k in range(1, nb + 1):
            D[i, k] = cost[i - 1, k - 1] + min(D[i - 1, k - 1], D[i - 1, k] + 0.6, D[i, k - 1] + 0.6)
    i, k, path = na, nb, {}
    while i > 0 and k > 0:
        path.setdefault(i - 1, k - 1); path[i - 1] = k - 1
        i, k = min(((i - 1, k - 1), (i - 1, k), (i, k - 1)), key=lambda q: D[q])
    hop = 0.005
    at = [path.get(min(na - 1, int(round(m / sr / hop))), nb - 1) * hop for m in marks]
    at[0], at[-1] = 0.0, len(samples) / sr
    for q in range(1, len(at)):  # keep the order, and give every word a little time
        at[q] = max(at[q], at[q - 1] + 0.05)
    at[-1] = len(samples) / sr
    return at

# words the text-to-speech gets wrong (phoneme -> fixed phoneme)
PHONEME_FIXES = {}

def speak(text, speed=None):
    ph = fixed = kokoro.tokenizer.phonemize(text, "en-us")
    for a, b in PHONEME_FIXES.items():
        fixed = fixed.replace(a, b)
    # speaking is slow, so every spoken piece is kept in build/tts (a changed line only costs its own words)
    f = f"build/tts/{hashlib.sha1(f'{fixed}|{VOICE}|{speed or SPEED}'.encode()).hexdigest()}.npy"
    if not os.path.exists(f):
        os.makedirs("build/tts", exist_ok=True)
        np.save(f, kokoro.create(fixed, voice=VOICE, speed=speed or SPEED, is_phonemes=True)[0])
    return np.load(f), 24000

# spoken text -> on-screen caption tokens
CAPTION_MERGES = {
    ("fifty-three", "red", "cards!"): "53 RED CARDS!",
    ("forty-three", "players!"): "43 PLAYERS!",
    ("eight", "coaches!"): "8 COACHES!",
    ("two", "club", "bosses!"): "2 CLUB BOSSES!",
    ("six", "ball", "boys"): "6 BALL BOYS",
    ("red", "cards?"): "RED CARDS?",
    ("last", "minute,"): "LAST MINUTE,",
}

timeline = {"segments": []}
t = LEAD_IN
all_audio = [np.zeros(int(24000 * LEAD_IN), dtype=np.float32)]
sr_out = 24000
for seg in segments:
    samples, sr = speak(seg["text"], seg.get("speed"))
    sr_out = sr
    samples = trim(samples.astype(np.float32), sr)
    dur = len(samples) / sr
    words = seg["text"].split()
    at = align_words(samples, sr, words)
    wt = [{"w": w, "s": round(t + at[k], 3), "e": round(t + at[k + 1], 3)} for k, w in enumerate(words)]
    # merge tokens for captions (e.g. "ninety-six meters." -> "96 METERS.")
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
    print(f'{s["id"]:6s} {s["start"]:6.2f} -> {s["end"]:6.2f}  ', "  ".join(f'{w["w"]}@{w["s"]:.2f}' for w in s["words"]))
print("total", timeline["duration"])
