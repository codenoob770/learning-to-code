"""Sound design + mix: voice, music bed, sound effects -> build/mix.wav (48 kHz stereo).

Every effect is synthesized here (no samples), timed from build/events.json,
which the 3D scene exports so sounds land on the exact frames.
Usage: python make_audio.py
"""
import json
import numpy as np
import soundfile as sf
from scipy import signal
import pyloudnorm as pyln

SR = 48000
EV = json.load(open("build/events.json"))
TL = json.load(open("build/timeline.json"))
FRAMES = int(np.ceil(TL["duration"] * 30))
DUR = FRAMES / 30
N = int(DUR * SR)
CUT = EV["cuts"]  # hook, spin, lab, sharper, wide, carlos, ballboy
rng = np.random.default_rng(1997)


def db(x):
    return 10 ** (x / 20)


def T(n):
    return np.arange(n) / SR


def noise(sec):
    return rng.standard_normal(int(sec * SR))


def pink(sec):
    n = int(sec * SR)
    spec = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    spec /= np.sqrt(np.maximum(f, 20))
    x = np.fft.irfft(spec, n)
    return x / (np.std(x) + 1e-9)


def band(x, lo=None, hi=None, order=2):
    if lo and hi:
        sos = signal.butter(order, [lo, hi], btype="band", fs=SR, output="sos")
    elif lo:
        sos = signal.butter(order, lo, btype="high", fs=SR, output="sos")
    else:
        sos = signal.butter(order, hi, btype="low", fs=SR, output="sos")
    return signal.sosfilt(sos, x)


def norm(x):
    return x / (np.max(np.abs(x)) + 1e-9)


def fades(x, a=0.01, r=0.05):
    n = len(x)
    e = np.ones(n)
    na, nr = min(n, int(a * SR)), min(n, int(r * SR))
    if na: e[:na] = np.linspace(0, 1, na)
    if nr: e[n - nr:] *= np.linspace(1, 0, nr)
    return x * e


# --------------------------------------------------------------------------- effects
def kick(slow=False, lofi=False):
    dur = 1.4 if slow else 0.4
    t = T(int(dur * SR))
    f0, f1, k = (95, 30, 0.09) if slow else (165, 55, 0.03)
    freq = f1 + (f0 - f1) * np.exp(-t / k)
    body = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t / (0.42 if slow else 0.09))
    nz = noise(dur)
    click = band(nz, 600 if slow else 1500, 3000 if slow else 7000) * np.exp(-t / (0.014 if slow else 0.004))
    slap = band(nz, 250, 1200) * np.exp(-t / (0.06 if slow else 0.02))
    x = 0.9 * body + 0.5 * norm(click) + 0.45 * norm(slap)
    if slow:  # big slow-motion boom with a little room
        x += 0.25 * band(noise(dur), 60, 400) * np.exp(-t / 0.5)
    if lofi:
        x = band(x, 120, 3500)
    return norm(x)


def stft_whoosh(dur, freqs, env_peak=0.6, width_oct=0.9, doppler=False):
    """Filtered noise whose centre frequency follows `freqs` (list of (frac, Hz))."""
    x = noise(dur)
    f, tt, Z = signal.stft(x, SR, nperseg=1024)
    fr = tt / dur
    fx, fy = zip(*freqs)
    centre = np.exp(np.interp(fr, fx, np.log(fy)))
    lf = np.log2(np.maximum(f, 1))[:, None]
    mask = np.exp(-0.5 * ((lf - np.log2(centre)[None, :]) / (width_oct / 2)) ** 2)
    _, y = signal.istft(Z * mask, SR, nperseg=1024)
    y = y[: len(x)]
    u = np.linspace(0, 1, len(y))
    if doppler:  # quick rise, sharp drop right after the pass
        env = np.where(u < env_peak, (u / env_peak) ** 3, np.exp(-(u - env_peak) / 0.08))
    else:
        env = np.where(u < env_peak, np.sin(0.5 * np.pi * u / env_peak) ** 2, np.cos(0.5 * np.pi * (u - env_peak) / (1 - env_peak)) ** 2)
    return norm(y * env)


def net_hit(lofi=False):
    dur = 1.1
    t = T(int(dur * SR))
    rustle = band(noise(dur), 1800, 7500) * (np.exp(-t / 0.16) + 0.15 * np.exp(-t / 0.5))
    # little crackles of the mesh settling
    imp = np.zeros(len(t))
    idx = rng.choice(len(t) // 2, 90, replace=False)
    imp[idx] = rng.uniform(-1, 1, 90) * np.exp(-idx / (0.25 * SR))
    crack = band(imp, 2500, 6000)
    thud = band(noise(dur), 70, 300) * np.exp(-t / 0.05)
    x = norm(rustle) + 0.35 * norm(crack) + 0.6 * norm(thud)
    if lofi:
        x = band(x, 200, 4000)
    return norm(x)


def crowd(sec, bright=0.0, lofi=False):
    base = band(pink(sec), 250, 2600)
    t = T(len(base))
    murmur = np.zeros(len(base))
    for fc in (420, 700, 1100, 1650, 2300):  # vowel-ish bands drifting in level
        am = band(rng.standard_normal(len(base)), None, 1.5)
        am = 0.6 + 0.4 * am / (np.std(am) + 1e-9)
        murmur += band(noise(sec), fc * 0.8, fc * 1.25) * np.clip(am, 0.1, 2)
    x = norm(base) + 0.7 * norm(murmur)
    if bright:
        x += bright * norm(band(pink(sec), 2000, 7000))
    if lofi:
        x = band(x, 350, 2600, order=3)
    return norm(x)


def roar(sec, lofi=False, attack=0.25, decay=2.2):
    x = crowd(sec, bright=0.7, lofi=lofi)
    t = T(len(x))
    env = np.minimum(1, t / attack) * np.exp(-np.maximum(0, t - attack - 0.6) / decay)
    return x * env


def pop(f0=900, f1=1450):
    t = T(int(0.12 * SR))
    fr = f0 + (f1 - f0) * np.minimum(1, t / 0.05)
    x = np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-t / 0.045)
    x += 0.3 * band(noise(0.12), 3000, 8000) * np.exp(-t / 0.006)
    return norm(x)


def impact():
    dur = 2.2
    t = T(int(dur * SR))
    sub = np.sin(2 * np.pi * (42 + 40 * np.exp(-t / 0.05)) * t) * np.exp(-t / 0.7)
    hit = band(noise(dur), 60, 450) * np.exp(-t / 0.18)  # low only, so it doesn't mask the words
    shimmer = band(noise(dur), 4000, 12000) * np.exp(-t / 0.6) * 0.25
    return norm(sub + 0.6 * norm(hit) + shimmer)


def riser(sec):
    x = stft_whoosh(sec, [(0, 250), (1, 5000)], env_peak=0.97, width_oct=1.4)
    return x


def tape_rewind(sec=0.55):
    t = T(int(sec * SR))
    f = 400 + 2600 * (t / sec) ** 1.6 + 120 * np.sin(2 * np.pi * 17 * t)
    saw = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR)
    x = band(saw, 300, 5000) * 0.5 + band(noise(sec), 1500, 7000) * 0.4
    env = np.minimum(1, t / 0.05) * np.minimum(1, (sec - t) / 0.04)
    return norm(x * env)


def vinyl(sec):
    x = 0.15 * band(pink(sec), 800, 6000)
    imp = np.zeros(int(sec * SR))
    k = int(sec * 14)
    imp[rng.choice(len(imp), k, replace=False)] = rng.uniform(-1, 1, k)
    return x + band(imp, 1500, 9000) * 3


# --------------------------------------------------------------------------- music
def midi(n):
    return 440 * 2 ** ((n - 69) / 12)


def music():
    bpm, beat = 100, 0.6
    bar = 4 * beat
    chords = [(57, 60, 64), (53, 57, 60), (48, 52, 55), (55, 59, 62)]  # Am F C G
    out = np.zeros(N)
    t_all = T(N)
    nbars = int(np.ceil(DUR / bar)) + 1
    for b in range(nbars):
        ch = chords[b % 4]
        start = b * bar
        # pad: soft additive saw, slow attack
        seg = int((bar + 0.8) * SR)
        t = T(seg)
        env = np.minimum(1, t / 0.5) * np.minimum(1, np.maximum(0, (bar + 0.8 - t)) / 0.8)
        pad = np.zeros(seg)
        for n in ch:
            for det in (-0.07, 0.07):
                fr = midi(n) * 2 ** (det / 12)
                for h in range(1, 7):
                    pad += np.sin(2 * np.pi * fr * h * t + h) / h ** 1.6
        pad = band(pad, None, 1400) * env
        i0 = int(start * SR)
        j = min(N, i0 + seg)
        if i0 < N:
            out[i0:j] += 0.05 * pad[: j - i0]
        # plucked arpeggio (8th notes)
        arp = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 24, ch[2] + 12, ch[1] + 12, ch[0] + 24, ch[2] + 12]
        for k, n in enumerate(arp):
            ts = start + k * beat / 2
            i0 = int(ts * SR)
            if i0 >= N:
                break
            seg = int(0.6 * SR)
            tt = T(seg)
            note = (np.sin(2 * np.pi * midi(n) * tt) + 0.25 * np.sin(4 * np.pi * midi(n) * tt)) * np.exp(-tt / 0.22)
            note *= np.minimum(1, tt / 0.004)
            j = min(N, i0 + seg)
            out[i0:j] += 0.06 * note[: j - i0]
        # soft sub pulse on each beat
        for k in range(4):
            ts = start + k * beat
            i0 = int(ts * SR)
            if i0 >= N:
                break
            seg = int(0.45 * SR)
            tt = T(seg)
            note = np.sin(2 * np.pi * midi(ch[0] - 12) * tt) * np.exp(-tt / 0.16) * np.minimum(1, tt / 0.01)
            j = min(N, i0 + seg)
            out[i0:j] += 0.11 * note[: j - i0]
    # simple echo on the whole bed
    d = int(0.3 * SR)
    echo = np.zeros(N); echo[d:] = out[:-d] * 0.28
    out = out + echo
    # 1997 flashback: muffled, old-radio music
    lo = band(out, 250, 1800, order=3)
    w = np.clip((t_all - CUT[5]) / 0.15, 0, 1)
    out = out * (1 - w) + lo * 1.4 * w
    # dropouts: before the MAGNUS title hit and before "It went in."
    g = np.ones(N)
    g *= 1 - 0.85 * np.clip((t_all - (EV["magnus"] - 0.55)) / 0.25, 0, 1) * np.clip(1 - (t_all - (EV["magnus"] + 0.2)) / 0.6, 0, 1)
    g *= np.clip(1 - (t_all - (EV["wentin"] - 0.45)) / 0.25, 0, 1)
    g *= np.clip(t_all / 0.3, 0, 1)
    return out * g


# --------------------------------------------------------------------------- mix
L = np.zeros(N)
R = np.zeros(N)


def place(x, t, gain_db, pan=0.0):
    i0 = int(round(t * SR))
    if i0 < 0:
        x = x[-i0:]; i0 = 0
    j = min(N, i0 + len(x))
    if j <= i0:
        return
    g = db(gain_db)
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    L[i0:j] += x[: j - i0] * g * l * 1.414
    R[i0:j] += x[: j - i0] * g * r * 1.414


def region(x, t0, t1, fade=0.25):
    n = int((t1 - t0) * SR)
    y = x[:n].copy()
    return fades(y, fade, fade)


# voice (24 kHz -> 48 kHz), light clean-up
voice, vsr = sf.read("build/voice.wav")
voice = signal.resample_poly(voice, SR // vsr, 1)
voice = band(voice, 75, None)
voice = np.pad(voice, (0, max(0, N - len(voice))))[:N]

# ambience beds
stadium = [(0, CUT[1] + 0.1, -34), (CUT[1], CUT[2], -39), (CUT[3], CUT[5], -35)]
for t0, t1, g in stadium:
    place(region(crowd(t1 - t0 + 0.5), t0, t1), t0, g)
place(region(crowd(DUR - CUT[5] + 0.5, lofi=True), CUT[5], DUR), CUT[5], -33)
place(region(vinyl(DUR - CUT[5] + 0.5), CUT[5], DUR, 0.1), CUT[5], -33)
wind = band(pink(CUT[3] - CUT[2] + 0.5), None, 900) + 0.3 * band(pink(CUT[3] - CUT[2] + 0.5), 1200, 4000)
place(region(norm(wind), CUT[2], CUT[3], 0.4), CUT[2], -30)

# transitions
for c in (CUT[1], CUT[2], CUT[3], CUT[4], CUT[6]):
    place(stft_whoosh(0.45, [(0, 600), (0.7, 3000), (1, 1500)], env_peak=0.75), c - 0.34, -21)

# HOOK
place(kick(), EV["hook_kick"], -7)
fl = EV["hook_net"] - EV["hook_kick"]
place(stft_whoosh(fl, [(0, 300), (0.6, 900), (1, 500)], env_peak=0.55, width_oct=1.2), EV["hook_kick"] + 0.05, -24, pan=0.2)
place(net_hit(), EV["hook_net"], -11, pan=-0.1)
place(roar(3.0), EV["hook_net"] + 0.05, -22)

# SPIN close-up
place(kick(slow=True), EV["spin_kick"] - 0.02, -8)
whirr_len = CUT[2] - EV["spin_kick"] - 0.2
w = band(noise(whirr_len), 160, 900)
tt = T(len(w))
w = norm(w) * (0.55 + 0.45 * np.sin(2 * np.pi * 1.9 * tt)) * np.minimum(1, tt / 0.6)
place(fades(w, 0.3, 0.4), EV["spin_kick"] + 0.2, -29)
place(pop(), EV["ten"] - 0.12, -19)

# LAB
place(pop(), EV["with"] - 0.08, -18, pan=-0.4)
place(pop(1000, 1600), EV["against"] - 0.08, -18, pan=0.4)
place(stft_whoosh(0.9, [(0, 500), (0.5, 2200), (1, 900)], env_peak=0.45), EV["flung"] - 0.1, -17, pan=0.5)
place(kick() * 0.6, EV["pushed"] - 0.05, -14, pan=-0.4)
place(pop(700, 1100), EV["pushed"] - 0.05, -20, pan=-0.4)
place(riser(0.85), EV["magnus"] - 0.95, -19)
place(impact(), EV["magnus"] - 0.1, -7)

# SHARPER (top-down)
place(kick(), EV["sharp_kick"], -15)
place(stft_whoosh(EV["sharp_net"] - EV["sharp_kick"], [(0, 400), (1, 300)], env_peak=0.3, width_oct=1.0), EV["sharp_kick"], -27)
place(pop(1200, 1800), EV["sharper_word"] - 0.08, -18)
place(net_hit(), EV["sharp_net"], -17)

# WIDE (behind the goal: ball flies right at us)
place(kick(), EV["wide_kick"], -20)
fl = EV["wide_net"] - EV["wide_kick"]
place(stft_whoosh(fl + 0.25, [(0, 300), (0.85, 1600), (1, 700)], env_peak=0.88, doppler=True, width_oct=1.3), EV["wide_kick"], -19)
place(net_hit(), EV["wide_net"], -8)
r = roar(1.2)
place(fades(r, 0.05, 0.3), EV["wide_net"] + 0.05, -20)

# 1997 flashback
place(tape_rewind(0.55), CUT[5] - 0.5, -15)
place(stft_whoosh(0.5, [(0, 2000), (0.3, 6000), (1, 1200)], env_peak=0.2), CUT[5] - 0.03, -16)
place(kick(lofi=True), EV["c_kick"], -9)
fl = EV["duck"] - EV["c_kick"]
place(band(stft_whoosh(fl, [(0, 250), (0.5, 600), (1, 450)], env_peak=0.6, width_oct=1.1), 150, 3500), EV["c_kick"] + 0.05, -21)
place(stft_whoosh(1.6, [(0, 300), (0.62, 2200), (1, 500)], env_peak=0.62, doppler=True, width_oct=1.3), EV["boy_pass"] - 1.0, -15, pan=0.3)
place(net_hit(lofi=True), EV["c_net"], -12, pan=-0.2)
roar_at = max(EV["c_net"] + 0.08, TL["segments"][-1]["end"] - 0.12)  # let "It went in." land first
place(roar(DUR - roar_at + 0.5, lofi=True, attack=0.3, decay=3.0), roar_at, -11)

# music bed, ducked under the voice
mus = music()
rel = np.exp(-1 / (0.35 * SR))
env = signal.lfilter([1 - rel], [1, -rel], np.abs(voice))  # smooth envelope follower
duck = 1 - 0.55 * np.clip(env / (np.percentile(env, 95) + 1e-9), 0, 1)
mus *= duck
place(mus / (np.max(np.abs(mus)) + 1e-9), 0, -21)

# report how far the voice sits above everything else while it speaks
bg = (L + R) / 2
for seg in TL["segments"]:
    i0, i1 = int(seg["start"] * SR), int(seg["end"] * SR)
    rv = np.sqrt(np.mean((voice[i0:i1] * db(-1)) ** 2)); rb = np.sqrt(np.mean(bg[i0:i1] ** 2))
    w = int(0.1 * SR); k = (i1 - i0) // w
    vv = np.sqrt(np.mean((voice[i0:i0 + k * w] * db(-1)).reshape(k, w) ** 2, axis=1))
    bb = np.sqrt(np.mean(bg[i0:i0 + k * w].reshape(k, w) ** 2, axis=1))
    act = vv > 0.3 * np.max(vv)
    med = np.median(20 * np.log10(vv[act] / (bb[act] + 1e-9)))
    print(f"  {seg['id']:8s} voice is {20*np.log10(rv/rb):5.1f} dB above music+fx on average, {med:5.1f} dB median while speaking")

# voice on top (centre)
L += voice * db(-1)
R += voice * db(-1)

mix = np.stack([L, R], axis=1)
mix[-int(0.25 * SR):] *= np.linspace(1, 0, int(0.25 * SR))[:, None]
meter = pyln.Meter(SR)
lufs = meter.integrated_loudness(mix)
mix = pyln.normalize.loudness(mix, lufs, -14.0)
# peak limiter (only acts on peaks above -1 dBFS): instant attack, 80 ms release
ceil = db(-1.0)
lvl = np.max(np.abs(mix), axis=1)
lvl = np.maximum.reduce([np.roll(lvl, k) for k in range(-96, 97, 8)])  # ~2 ms look-around
need = np.minimum(1.0, ceil / np.maximum(lvl, 1e-9))
gain = np.empty_like(need)
g, rel = 1.0, np.exp(-1 / (0.08 * SR))
for i, nd in enumerate(need):
    g = nd if nd < g else nd + (g - nd) * rel
    gain[i] = g
mix = np.clip(mix * gain[:, None], -ceil, ceil)
sf.write("build/mix.wav", mix.astype(np.float32), SR, subtype="PCM_16")
print(f"mix.wav  {DUR:.3f}s  loudness {lufs:.1f} -> -14 LUFS, peak {20*np.log10(np.max(np.abs(mix))):.1f} dBFS")
