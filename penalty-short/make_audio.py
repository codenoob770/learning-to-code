"""Sound design + mix for the penalty short -> build/mix.wav (48 kHz stereo).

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
CUT = dict(zip(EV["ids"], EV["cuts"]))
SEGS = {s["id"]: s for s in TL["segments"]}
rng = np.random.default_rng(1976)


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



# --------------------------------------------------------------------------- new effects for this video
def whistle(sec=0.55, lofi=False):
    """Referee's pea whistle: ~2.9 kHz tone, warbled by the rattling pea."""
    t = T(int(sec * SR))
    trill = 1 + 0.035 * np.sin(2 * np.pi * 38 * t)
    tone = np.sin(2 * np.pi * np.cumsum(2900 * trill) / SR) + 0.3 * np.sin(2 * np.pi * np.cumsum(5800 * trill) / SR)
    am = 0.75 + 0.25 * np.sin(2 * np.pi * 38 * t)
    breath = band(noise(sec), 2000, 6000) * 0.12
    env = np.minimum(1, t / 0.02) * np.minimum(1, (sec - t) / 0.06)
    x = (tone * am + breath) * env
    if lofi:
        x = band(x, 300, 3600, order=3)
    return norm(x)


def tick():
    t = T(int(0.03 * SR))
    return norm(band(noise(0.03), 2500, 6000) * np.exp(-t / 0.004) + 0.4 * np.sin(2 * np.pi * 3200 * t) * np.exp(-t / 0.006))


def ding(f=1568):
    t = T(int(1.2 * SR))
    x = sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t / d) for a, m, d in ((1, 1, 0.5), (0.4, 2.01, 0.25), (0.2, 3.02, 0.12)))
    return norm(x * np.minimum(1, t / 0.002))


def buzzer(sec=0.45):
    t = T(int(sec * SR))
    x = signal.sawtooth(2 * np.pi * 110 * t) + 0.6 * signal.sawtooth(2 * np.pi * 116.5 * t)
    return norm(band(x, 80, 2200) * np.minimum(1, t / 0.01) * np.minimum(1, (sec - t) / 0.05))


def glove(lofi=False):
    """Ball smacking into goalkeeper gloves: a fat low slap with a leathery top."""
    t = T(int(0.5 * SR))
    body = np.sin(2 * np.pi * (70 + 90 * np.exp(-t / 0.02)) * t) * np.exp(-t / 0.07)
    slap = band(noise(0.5), 400, 3500) * np.exp(-t / 0.018)
    x = body + 0.8 * norm(slap)
    if lofi:
        x = band(x, 120, 3500)
    return norm(x)


def thud():
    """A body landing on grass."""
    t = T(int(0.5 * SR))
    x = band(noise(0.5), 50, 350) * np.exp(-t / 0.06) + 0.25 * band(noise(0.5), 800, 3000) * np.exp(-t / 0.03)
    return norm(x)


def whir(sec):
    """Fast-forward: a tape whirr with a rising flutter."""
    t = T(int(sec * SR))
    f = 900 + 500 * (t / sec)
    x = band(signal.sawtooth(2 * np.pi * np.cumsum(f) / SR), 600, 4000) * (0.6 + 0.4 * np.sin(2 * np.pi * 22 * t))
    x += 0.5 * band(noise(sec), 2000, 7000)
    return norm(x * np.minimum(1, t / 0.08) * np.minimum(1, (sec - t) / 0.12))


def womp():
    """Two sad descending notes."""
    out = np.zeros(int(1.1 * SR))
    for k, (f0, f1, st) in enumerate(((233, 220, 0.0), (220, 185, 0.38))):
        t = T(int(0.62 * SR))
        fr = f0 + (f1 - f0) * (t / 0.62)
        x = signal.sawtooth(2 * np.pi * np.cumsum(fr) / SR) * (1 + 0.15 * np.sin(2 * np.pi * 6 * t))
        x = band(x, 120, 1600) * np.minimum(1, t / 0.03) * np.exp(-t / 0.35)
        i0 = int(st * SR)
        out[i0:i0 + len(x)] += x
    return norm(out)


# --------------------------------------------------------------------------- music
def midi(n):
    return 440 * 2 ** ((n - 69) / 12)


def music():
    beat = 60 / 104
    bar = 4 * beat
    chords = [(62, 65, 69), (58, 62, 65), (65, 69, 72), (60, 64, 67)]  # Dm Bb F C
    out = np.zeros(N)
    t_all = T(N)
    nbars = int(np.ceil(DUR / bar)) + 1
    for b in range(nbars):
        ch = chords[b % 4]
        start = b * bar
        seg = int((bar + 0.8) * SR)
        t = T(seg)
        env = np.minimum(1, t / 0.4) * np.minimum(1, np.maximum(0, (bar + 0.8 - t)) / 0.8)
        pad = np.zeros(seg)
        for n in ch:
            for det in (-0.08, 0.08):
                fr = midi(n - 12) * 2 ** (det / 12)
                for h in range(1, 7):
                    pad += np.sin(2 * np.pi * fr * h * t + h) / h ** 1.7
        pad = band(pad, None, 1300) * env
        i0 = int(start * SR)
        j = min(N, i0 + seg)
        if i0 < N:
            out[i0:j] += 0.05 * pad[: j - i0]
        # bouncy plucks on the off-beats (16ths pattern)
        pat = [0, 2, 1, 2, 0, 2, 1, 3]
        notes = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[0] + 24]
        for k, ix in enumerate(pat):
            ts = start + k * beat / 2 + (beat / 4 if k % 2 else 0)
            i0 = int(ts * SR)
            if i0 >= N:
                break
            seg = int(0.4 * SR)
            tt = T(seg)
            n = notes[ix]
            note = (np.sin(2 * np.pi * midi(n) * tt) + 0.3 * np.sin(4 * np.pi * midi(n) * tt)) * np.exp(-tt / 0.15) * np.minimum(1, tt / 0.003)
            j = min(N, i0 + seg)
            out[i0:j] += 0.055 * note[: j - i0]
        # kick-ish sub on beats 1 and 3, soft shaker on the 8ths
        for k in range(4):
            ts = start + k * beat
            i0 = int(ts * SR)
            if i0 >= N:
                break
            if k % 2 == 0:
                seg = int(0.4 * SR)
                tt = T(seg)
                note = np.sin(2 * np.pi * (45 + 60 * np.exp(-tt / 0.03)) * tt) * np.exp(-tt / 0.18)
                j = min(N, i0 + seg)
                out[i0:j] += 0.14 * note[: j - i0]
            for h in (0, 0.5):
                i1 = int((ts + h * beat) * SR)
                if i1 >= N:
                    break
                seg = int(0.06 * SR)
                sh = band(noise(0.06), 5000, 11000) * np.exp(-T(seg) / 0.015)
                j = min(N, i1 + seg)
                out[i1:j] += 0.025 * sh[: j - i1]
    d = int(0.29 * SR)
    echo = np.zeros(N); echo[d:] = out[:-d] * 0.25
    out = out + echo
    # 1976 flashback: muffled old-radio music
    lo = band(out, 250, 1800, order=3)
    w = np.clip((t_all - CUT["y1976"]) / 0.15, 0, 1)
    out = out * (1 - w) + lo * 1.4 * w
    # dropouts: the "94%" hit, the "JUST STOOD THERE" stamp, and the title
    g = np.ones(N)
    for t0, t1 in ((EV["dove_94"] - 0.45, EV["dove_94"] + 0.6), (EV["why_stood"] - 0.1, EV["why_stood"] + 1.3), (EV["chip_kick"] - 0.2, EV["chip_net"] + 0.1)):
        g *= 1 - 0.85 * np.clip((t_all - t0) / 0.2, 0, 1) * np.clip(1 - (t_all - t1) / 0.5, 0, 1)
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
    return fades(x[:n].copy(), fade, fade)


voice, vsr = sf.read("build/voice.wav")
voice = signal.resample_poly(voice, SR // vsr, 1)
voice = band(voice, 75, None)
voice = np.pad(voice, (0, max(0, N - len(voice))))[:N]

C76 = CUT["y1976"]
# ambience: stadium crowd everywhere in the modern part (quieter under the stats), old-radio crowd for 1976
for t0, t1, g in ((0, CUT["study"], -33), (CUT["study"], CUT["why"], -40), (CUT["why"], C76, -34)):
    place(region(crowd(t1 - t0 + 0.5), t0, t1 + 0.1), t0, g)
place(region(crowd(DUR - C76 + 0.5, lofi=True), C76, DUR), C76, -31)
place(region(vinyl(DUR - C76 + 0.5), C76, DUR, 0.1), C76, -33)

# transitions
for c in ("fast", "late", "guess", "study", "dove", "saves", "why", "chip", "name"):
    place(stft_whoosh(0.45, [(0, 600), (0.7, 3000), (1, 1500)], env_peak=0.75), CUT[c] - 0.34, -22)

# HOOK
place(whistle(0.42), 0.02, -17)
place(kick(), EV["hook_kick"], -7)
place(stft_whoosh(EV["hook_net"] - EV["hook_kick"] + 0.1, [(0, 300), (0.6, 900), (1, 500)], env_peak=0.55, width_oct=1.2), EV["hook_kick"] + 0.05, -23)
place(thud(), EV["hook_land"], -16, pan=0.35)
place(net_hit(), EV["hook_net"], -10)
place(roar(2.6), EV["hook_net"] + 0.05, -22)
place(pop(1200, 1700), EV["hook_net"] + 0.35, -20, pan=-0.2)
place(pop(700, 1000), EV["hook_net"] + 0.7, -20, pan=0.3)

# FAST: slow-motion kick + stopwatch ticking until the ball crosses the line
place(kick(slow=True), EV["fast_kick"] - 0.02, -12)
n_ticks = int((EV["fast_line"] - EV["fast_kick"]) / 0.1)
for k in range(n_ticks):
    place(tick(), EV["fast_kick"] + k * (EV["fast_line"] - EV["fast_kick"]) / n_ticks, -24)
place(ding(), EV["fast_line"], -19)
place(stft_whoosh(EV["fast_line"] - EV["fast_kick"], [(0, 200), (0.5, 500), (1, 350)], env_peak=0.6, width_oct=1.2), EV["fast_kick"], -26)

# LATE: from behind the goal -- ball whooshes at us, net, buzzer
place(kick(), EV["late_kick"], -17)
place(stft_whoosh(EV["late_line"] - EV["late_kick"] + 0.25, [(0, 300), (0.85, 1800), (1, 700)], env_peak=0.85, doppler=True, width_oct=1.3), EV["late_kick"], -17, pan=-0.3)
place(net_hit(), EV["late_net"], -11, pan=-0.3)
place(buzzer(), EV["late_line"] + 0.05, -21)

# GUESS
place(pop(800, 1200), EV["guess_q"], -19, pan=-0.4)
place(pop(1000, 1500), EV["guess_q"] + 0.25, -19, pan=0.4)
place(stft_whoosh(0.5, [(0, 400), (0.5, 1400), (1, 600)], env_peak=0.5), EV["guess_dive"] - 0.05, -20, pan=0.3)
place(kick(), EV["guess_kick"], -12)
place(glove(), EV["guess_save"], -11, pan=0.3)
place(roar(2.2), EV["guess_save"] + 0.05, -21)
place(thud(), EV["guess_save"] + 0.25, -17, pan=0.4)

# STUDY: fast-forward montage
place(whir(EV["found"] - CUT["study"]), CUT["study"], -25)
for m in EV["montage"]:
    place(kick(), m["kick"], -21)
    if m["net"]:
        place(net_hit(), m["net"], -22)
place(ding(1760), EV["count_done"], -19)
place(stft_whoosh(0.35, [(0, 2500), (1, 300)], env_peak=0.2), EV["found"] - 0.05, -18)  # tape stop

# DOVE
place(stft_whoosh(0.5, [(0, 500), (0.5, 1800), (1, 700)], env_peak=0.5), EV["dove_left"] - 0.3, -20, pan=0.5)
place(stft_whoosh(0.5, [(0, 500), (0.5, 1800), (1, 700)], env_peak=0.5), EV["dove_right"] - 0.3, -20, pan=-0.5)
place(riser(0.5), EV["dove_94"] - 0.5, -22)
place(impact(), EV["dove_94"] - 0.05, -14)

# SAVES
place(kick(), EV["saves_kick"], -16)
place(glove(), EV["saves_catch"], -9)
place(roar(1.8), EV["saves_catch"] + 0.05, -22)
for k in range(3):
    place(pop(600 + 250 * k, 900 + 300 * k), EV["bars"] + (0.45 if k == 1 else 0.05 * k), -18 if k == 1 else -21, pan=(k - 1) * 0.5)

# WHY
place(kick(), EV["why_kick"], -17)
place(stft_whoosh(EV["why_net"] - EV["why_kick"] + 0.2, [(0, 300), (0.8, 1500), (1, 600)], env_peak=0.8, doppler=True, width_oct=1.2), EV["why_kick"], -20, pan=0.4)
place(net_hit(), EV["why_net"], -14, pan=0.5)
place(womp(), EV["why_stood"] - 0.05, -21)

# 1976
place(tape_rewind(0.55), C76 - 0.5, -15)
place(stft_whoosh(0.5, [(0, 2000), (0.3, 6000), (1, 1200)], env_peak=0.2), C76 - 0.03, -16)
place(whistle(0.5, lofi=True), SEGS["y1976"]["end"] + 0.03, -16)
place(stft_whoosh(0.6, [(0, 400), (0.5, 1500), (1, 600)], env_peak=0.5), EV["maier_dive"], -22, pan=0.3)
place(kick(lofi=True) * 0.7, EV["chip_kick"], -14)
fl = EV["chip_net"] - EV["chip_kick"]
place(band(stft_whoosh(fl, [(0, 250), (0.5, 500), (1, 400)], env_peak=0.5, width_oct=1.0), 150, 3500), EV["chip_kick"] + 0.05, -27)
place(net_hit(lofi=True), EV["chip_net"], -13)
place(roar(DUR - EV["chip_net"] + 0.5, lofi=True, attack=0.35, decay=3.5), EV["chip_net"] + 0.1, -17)
place(impact(), EV["title"] - 0.05, -15)

# music bed, ducked under the voice
mus = music()
rel = np.exp(-1 / (0.35 * SR))
env = signal.lfilter([1 - rel], [1, -rel], np.abs(voice))
duck = 1 - 0.55 * np.clip(env / (np.percentile(env, 95) + 1e-9), 0, 1)
mus *= duck
place(mus / (np.max(np.abs(mus)) + 1e-9), 0, -21)

# how far the voice sits above everything else while it speaks
bgm = (L + R) / 2
for seg in TL["segments"]:
    i0, i1 = int(seg["start"] * SR), int(seg["end"] * SR)
    w = int(0.1 * SR); k = (i1 - i0) // w
    vv = np.sqrt(np.mean((voice[i0:i0 + k * w] * db(-1)).reshape(k, w) ** 2, axis=1))
    bb = np.sqrt(np.mean(bgm[i0:i0 + k * w].reshape(k, w) ** 2, axis=1))
    act = vv > 0.3 * np.max(vv)
    med = np.median(20 * np.log10(vv[act] / (bb[act] + 1e-9)))
    lo10 = np.percentile(20 * np.log10(vv[act] / (bb[act] + 1e-9)), 10)
    print(f"  {seg['id']:6s} voice above music+fx: median {med:5.1f} dB, worst 10% {lo10:5.1f} dB")

L += voice * db(-1)
R += voice * db(-1)

mix = np.stack([L, R], axis=1)
mix[-int(0.25 * SR):] *= np.linspace(1, 0, int(0.25 * SR))[:, None]
meter = pyln.Meter(SR)
lufs = meter.integrated_loudness(mix)
mix = pyln.normalize.loudness(mix, lufs, -14.0)
ceil = db(-1.0)
lvl = np.max(np.abs(mix), axis=1)
lvl = np.maximum.reduce([np.roll(lvl, k) for k in range(-96, 97, 8)])
need = np.minimum(1.0, ceil / np.maximum(lvl, 1e-9))
gain = np.empty_like(need)
g, rel = 1.0, np.exp(-1 / (0.08 * SR))
for i, nd in enumerate(need):
    g = nd if nd < g else nd + (g - nd) * rel
    gain[i] = g
mix = np.clip(mix * gain[:, None], -ceil, ceil)
sf.write("build/mix.wav", mix.astype(np.float32), SR, subtype="PCM_16")
print(f"mix.wav  {DUR:.3f}s  loudness {lufs:.1f} -> -14 LUFS, peak {20*np.log10(np.max(np.abs(mix))):.1f} dBFS")
