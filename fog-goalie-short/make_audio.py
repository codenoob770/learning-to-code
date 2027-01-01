"""Sound design + mix for the fog short -> build/mix.wav (48 kHz stereo).

Every sound is synthesized here (no samples), timed from build/events.json, which the 3D scene exports so sounds land on
the exact frames. The tune (tuba, banjo, brushes, clarinet, a muted trumpet) was written for this video in the style of a
1930s dance band: 64 beats that end exactly where the video loops. It doesn't quote any real song.
Usage: node render.mjs events && python make_audio.py
"""
import json
import numpy as np
import soundfile as sf
from scipy import signal
import pyloudnorm as pyln

SR = 48000
EV = json.load(open("build/events.json"))
HK, RO, ST, SA, TH, WA, SP, CO, LA, EN = (EV[k] for k in ("hk", "ro", "st", "sa", "th", "wa", "sp", "co", "la", "en"))
TL = json.load(open("build/timeline.json"))
FRAMES = int(np.ceil(TL["duration"] * 30))
DUR = FRAMES / 30
N = int(DUR * SR)
CUT = dict(zip(EV["ids"], EV["cuts"]))
rng = np.random.default_rng(1937)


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


def ding(f=1568):
    t = T(int(1.2 * SR))
    x = sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t / d) for a, m, d in ((1, 1, 0.5), (0.4, 2.01, 0.25), (0.2, 3.02, 0.12)))
    return norm(x * np.minimum(1, t / 0.002))


def thud():
    """A body landing on grass."""
    t = T(int(0.5 * SR))
    x = band(noise(0.5), 50, 350) * np.exp(-t / 0.06) + 0.25 * band(noise(0.5), 800, 3000) * np.exp(-t / 0.03)
    return norm(x)


def stamp_slam():
    """A rubber stamp hitting paper: a short low thump plus a papery slap."""
    t = T(int(0.4 * SR))
    body = np.sin(2 * np.pi * (60 + 120 * np.exp(-t / 0.012)) * t) * np.exp(-t / 0.07)
    slap = band(noise(0.4), 500, 3500) * np.exp(-t / 0.018)
    return norm(body + 0.7 * norm(slap))


def sparkle(sec=1.4):
    out = np.zeros(int(sec * SR))
    for k in range(9):
        t = T(int(0.25 * SR))
        f = rng.uniform(3000, 7000)
        x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.05)
        i0 = int(rng.uniform(0, sec - 0.25) * SR)
        out[i0:i0 + len(x)] += x * rng.uniform(0.4, 1)
    return norm(out)


def shout(f0, sec=0.7, vowel=(730, 1150, 2600), bend=0.25):
    """A distant team-mate yelling: a buzzy voice through vowel resonances (nobody real)."""
    t = T(int(sec * SR))
    f = f0 * (1 + bend * np.sin(np.pi * np.minimum(1, t / sec) ** 0.7)) * (1 + 0.012 * np.sin(2 * np.pi * 6.5 * t))
    src_ = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR) + 0.25 * noise(sec)[: len(t)]
    x = sum(g * band(src_, v * 0.88, v * 1.12) for v, g in zip(vowel, (1, 0.7, 0.35)))
    return norm(x * np.minimum(1, t / 0.05) * np.minimum(1, (sec - t) / 0.2))


def crash(sec=2.0):
    """A cymbal crash for the golden goal."""
    t = T(int(sec * SR))
    x = band(noise(sec), 3500, 14000) * np.exp(-t / 0.7) + 0.4 * band(noise(sec), 1200, 4000) * np.exp(-t / 0.15)
    return norm(x * np.minimum(1, t / 0.002))


def midi(n):
    return 440 * 2 ** ((n - 69) / 12)


def pluck(n, dur=0.5, bright=0.5):
    """A pizzicato string (Karplus-Strong)."""
    f = midi(n)
    p = int(SR / f)
    buf = band(np.random.default_rng(n).uniform(-1, 1, p * 3), None, 2500 + 5000 * bright)[p * 2:]
    m = int(dur * SR)
    x = np.zeros(m)
    b = buf - np.mean(buf)
    for k in range(0, m, p):
        j = min(p, m - k)
        x[k:k + j] = b[:j]
        b = 0.5 * (b + np.roll(b, 1)) * 0.985
    t = T(m)
    return norm(x * np.minimum(1, t / 0.002) * np.exp(-t / 0.22) * np.minimum(1, (dur - t) / 0.03))


def put(out, x, ts, g):
    i0 = int(round(ts * SR))
    if i0 >= len(out) or i0 + len(x) <= 0:
        return
    if i0 < 0:
        x, i0 = x[-i0:], 0
    j = min(len(out), i0 + len(x))
    out[i0:j] += g * x[: j - i0]


def wput(out, x, ts, g):
    """put(), wrapped around the end of the video so the loop is seamless."""
    for d in (-DUR, 0, DUR):
        put(out, x, ts + d, g)


def ramp(points):
    """Piecewise-linear gain curve through (time, gain) points."""
    tx, gy = zip(*points)
    return np.interp(T(N), tx, gy)


def looped(f, fade=1.2):
    """A long sound whose end runs into its start, so the loop has no seam."""
    x = f(DUR + fade)
    m = int(fade * SR)
    y = x[:N].copy()
    k = np.linspace(0, 1, m)
    y[:m] = y[:m] * np.sqrt(k) + x[N:N + m] * np.sqrt(1 - k)
    return y


def glock(n, dur=1.0):
    """A toy glockenspiel / music box."""
    t = T(int(dur * SR))
    f = midi(n)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.33) + 0.35 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / 0.09) + 0.18 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t / 0.035)
    return norm(x * np.minimum(1, t / 0.0015) * np.minimum(1, (dur - t) / 0.05))


def whap():
    """A pillow punch."""
    t = T(int(0.35 * SR))
    x = np.sin(2 * np.pi * np.cumsum(55 + 150 * np.exp(-t / 0.02)) / SR) * np.exp(-t / 0.08) + 0.8 * norm(band(noise(0.35), 300, 2600))[: len(t)] * np.exp(-t / 0.022)
    return norm(x)


def bounce():
    t = T(int(0.22 * SR))
    x = np.sin(2 * np.pi * np.cumsum(120 + 130 * np.exp(-t / 0.015)) / SR) * np.exp(-t / 0.05) + 0.25 * norm(band(noise(0.22), 500, 2500))[: len(t)] * np.exp(-t / 0.008)
    return norm(x)


def wind(sec):
    x = noise(sec)
    f, tt, Z = signal.stft(x, SR, nperseg=2048)
    c = 420 + 200 * np.sin(2 * np.pi * tt / 1.7) + 90 * np.sin(2 * np.pi * tt / 0.6)
    m = np.exp(-0.5 * ((np.log2(np.maximum(f, 1))[:, None] - np.log2(c)[None, :]) / 0.22) ** 2)
    _, y = signal.istft(Z * m, SR, nperseg=2048)
    return fades(norm(y[: len(x)]), 0.25, 0.2)


def creak(sec, f0=95, f1=60):
    """Rusty metal turning: a slow buzz of little sticks and slips."""
    t = T(int(sec * SR))
    f = np.linspace(f0, f1, len(t)) * (1 + 0.12 * np.sin(2 * np.pi * 5 * t))
    p = np.clip(np.sin(2 * np.pi * np.cumsum(f) / SR), 0, 1) ** 8
    return norm((norm(band(p, 500, 1100)) + 0.7 * norm(band(p, 1500, 2600))) * np.sin(np.pi * t / sec) ** 0.6)


def rumble(sec):
    t = T(int(sec * SR))
    return norm(band(noise(sec), 30, 160)[: len(t)] * (0.7 + 0.3 * np.sin(2 * np.pi * 9 * t)) * np.minimum(1, t / 0.08) * np.minimum(1, (sec - t) / 0.4) + 0.12 * band(noise(sec), 400, 1800)[: len(t)] * np.exp(-t / (0.5 * sec)))


def heart():
    t = T(int(0.42 * SR)); x = np.zeros(len(t))
    for s, g in ((0, 1), (0.16, 0.7)):
        u = np.maximum(0, t - s); x += g * (t >= s) * np.sin(2 * np.pi * np.cumsum(48 + 40 * np.exp(-u / 0.02)) / SR) * np.exp(-u / 0.06)
    return norm(x)


def flaps(n=7, sec=0.62):
    out = np.zeros(int((sec + 0.12) * SR))
    for k in range(n):
        d = 0.075; put(out, band(noise(d), 350, 2600) * np.sin(np.pi * np.linspace(0, 1, int(d * SR))) ** 1.5, k * sec / n, 1 - 0.6 * k / n)
    return norm(out)


def clap():
    t = T(int(0.18 * SR))
    return norm(norm(band(noise(0.18), 500, 3500))[: len(t)] * (np.exp(-t / 0.012) + 0.25 * np.exp(-t / 0.05)) + 0.5 * np.sin(2 * np.pi * 140 * t) * np.exp(-t / 0.03))


def memo(f):
    c = {}
    return lambda *a: c[a] if a in c else c.setdefault(a, f(*a))


# --------------------------------------------------------------------------- effects new in this video
def whistle(sec=0.9, far=False):
    """A referee's pea whistle: two close tones that flutter."""
    t = T(int(sec * SR)); fl = 0.5 + 0.5 * np.sin(2 * np.pi * 34 * t + 0.6 * np.sin(2 * np.pi * 5 * t))
    x = (np.sin(2 * np.pi * np.cumsum(2480 + 150 * fl) / SR) + 0.7 * np.sin(2 * np.pi * np.cumsum(2710 + 190 * fl) / SR)) * (0.45 + 0.55 * fl) + 0.18 * norm(band(noise(sec), 2000, 5000))[: len(t)]
    x *= np.minimum(1, t / 0.015) * np.minimum(1, (sec - t) / 0.06)
    return norm(echo(band(x, 900, 2600), 0.17, 0.5, 5)) if far else norm(x)


def echo(x, d, g, n):
    k = int(d * SR); out = np.zeros(len(x) + n * k)
    for i in range(n + 1):
        out[i * k:i * k + len(x)] += x * g ** i
    return out


def tick(hi=True):
    """A stopwatch / wooden clock."""
    t = T(int(0.09 * SR)); f = 2300 if hi else 1700
    return norm(np.sin(2 * np.pi * f * t) * np.exp(-t / 0.008) + 0.5 * np.sin(2 * np.pi * f * 0.41 * t) * np.exp(-t / 0.018) + 0.4 * norm(band(noise(0.09), 2500, 9000))[: len(t)] * np.exp(-t / 0.002))


def gong():
    """A wall clock strikes."""
    t = T(int(1.5 * SR))
    return norm(sum(a * np.sin(2 * np.pi * 392 * m * t) * np.exp(-t / d) for a, m, d in ((1, 1, 0.6), (0.7, 2.0, 0.4), (0.45, 2.76, 0.25), (0.25, 5.4, 0.09))) * np.minimum(1, t / 0.002))


def step_grass():
    t = T(int(0.16 * SR))
    return norm(norm(band(noise(0.16), 250, 2200))[: len(t)] * np.minimum(1, t / 0.012) * np.exp(-t / 0.03) + 0.7 * np.sin(2 * np.pi * 75 * t) * np.exp(-t / 0.035))


def door():
    """Two heavy wooden doors bang shut."""
    t = T(int(0.9 * SR))
    return norm(np.sin(2 * np.pi * np.cumsum(58 + 90 * np.exp(-t / 0.015)) / SR) * np.exp(-t / 0.16) + 0.9 * norm(band(noise(0.9), 120, 1400))[: len(t)] * (np.exp(-t / 0.03) + 0.1 * np.exp(-t / 0.3)) + 0.25 * np.sin(2 * np.pi * 410 * t) * np.exp(-t / 0.03))


def chirp(n=5, hi=4200):
    """A robin: quick silvery bits that jump about."""
    out = np.zeros(int((0.12 * n + 0.15) * SR)); s = 0.0
    for k in range(n):
        d = rng.uniform(0.05, 0.1); t = T(int(d * SR)); a = hi * rng.uniform(0.75, 1.25); b = a * rng.choice([0.78, 1.22, 1.1])
        put(out, np.sin(2 * np.pi * np.cumsum(a + (b - a) * t / d + 130 * np.sin(2 * np.pi * 45 * t)) / SR) * np.sin(np.pi * t / d), s, rng.uniform(0.6, 1)); s += d + rng.uniform(0.01, 0.05)
    return norm(out)


def haha(f0, n=6, rate=5.6, vowel=(720, 1180, 2550)):
    """Somebody laughing: breathy ha-ha-has that slide down (nobody real)."""
    d = 1 / rate; out = np.zeros(int((n + 1.5) * d * SR)); m = int(d * SR)
    for k in range(n):
        t = T(m); f = f0 * (1.3 - 0.4 * k / n) * (1 + 0.22 * np.exp(-t / 0.03)) * rng.uniform(0.96, 1.04)
        s = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR) + 0.12 * rng.standard_normal(m); v = sum(g * norm(band(s, q * 0.86, q * 1.14)) for q, g in zip(vowel, (1, 0.65, 0.25))) + 0.3 * norm(band(s, 90, 400))
        h = norm(band(noise(d + 0.01), 700, 4500))[:m] * np.exp(-((t - 0.02) / 0.018) ** 2) * 0.35
        put(out, v * np.clip((t - 0.028) / 0.02, 0, 1) * np.clip((0.13 - t) / 0.05, 0, 1) + h, k * d, 1 - 0.35 * k / n)
    return norm(out)


def splash():
    t = T(int(0.7 * SR)); x = norm(band(noise(0.7), 700, 6000))[: len(t)] * np.minimum(1, t / 0.02) * np.exp(-t / 0.14)
    for k in range(9):
        f = rng.uniform(450, 1300); u = T(int(0.06 * SR)); put(x, np.sin(2 * np.pi * np.cumsum(f * (1 + 6 * u)) / SR) * np.exp(-u / 0.016), rng.uniform(0.05, 0.55), 0.4)
    return norm(x)


def gallop(sec):
    """A whole team running: many soft boots on grass."""
    out = np.zeros(int((sec + 0.2) * SR))
    for s in np.arange(0, sec, 0.055):
        put(out, step_grass(), s + rng.uniform(0, 0.03), rng.uniform(0.4, 1))
    return norm(out)


# --------------------------------------------------------------------------- music: a jaunty foxtrot in F, written for this video
MUS = np.zeros(N)
B = DUR / 64                                    # one beat; the video is 64 beats long, so the loop has no seam
env_t = lambda d: T(int(d * SR))
CH = {"F": (41, 57, 60, 65), "F6": (41, 57, 62, 65), "D7": (38, 60, 66, 69), "G7": (43, 59, 65, 67), "C7": (36, 58, 64, 67), "Gm": (43, 58, 62, 67), "Bb": (46, 58, 62, 65), "Bo": (47, 59, 62, 68), "Dm": (38, 57, 62, 65), "A7": (45, 55, 61, 64), "Eb7": (39, 58, 61, 67), "Db": (37, 56, 61, 65)}
#       hook                                                  roll              the fog             stop                                       sam
SEQ = ["F", "F", "D7", "D7", "Gm", "Gm", "C7", "C7"] + ["F", "F6", "C7"] + ["Bo", "Db", "Db", "Eb7"] + ["Gm", "Gm", "C7", "C7", "F", "F"] + ["Bb", "Bb", "Bo", "F", "D7"]
#       think                                                 wait                                     shape                            cop
SEQ += ["Gm", "Gm", "C7", "C7", "F", "F6", "G7", "C7"] + ["Dm", "Dm", "Gm", "Gm", "A7", "A7"] + ["Dm", "Dm", "Db", "Db", "Eb7"] + ["C7", "C7", "Gm", "Gm", "C7"]
#       laugh                                     end
SEQ += ["F", "F6", "D7", "D7", "G7", "C7"] + ["Bb", "Bo", "F", "D7", "G7", "C7", "F", "C7"]
assert len(SEQ) == 64, len(SEQ)
SW = 2 / 3                                      # the swing: the second half of every beat comes late


@memo
def tuba(n, dur=0.34):
    t = env_t(dur); f = midi(n) * (1 - 0.05 * np.exp(-t / 0.018)); s = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR)
    return norm((band(s, 35, 420) + 0.25 * band(s, 420, 1100)) * np.minimum(1, t / 0.018) * np.exp(-t / 0.3) * np.minimum(1, (dur - t) / 0.06))


@memo
def banjo(ns, dur=0.16):
    """A tenor banjo chop: three short, bright strings."""
    m = int(dur * SR); x = np.zeros(m)
    for k, n in enumerate(ns):
        p = pluck(n + 12, dur, 1.0); put(x, p * np.exp(-env_t(dur)[: len(p)] / 0.05), 0.006 * k, 1)
    return norm(x + 0.5 * norm(band(x, 1500, 7000)))


@memo
def clar(n, dur):
    """A clarinet: hollow (mostly odd overtones), with a little vibrato."""
    t = env_t(dur); f = midi(n) * (1 + 0.007 * np.sin(2 * np.pi * 5.4 * t) * np.minimum(1, t / 0.18)) * (1 - 0.025 * np.exp(-t / 0.02)); p = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(p) + 0.06 * np.sin(2 * p) + 0.42 * np.sin(3 * p) + 0.05 * np.sin(4 * p) + 0.2 * np.sin(5 * p) + 0.09 * np.sin(7 * p)
    return norm(x * np.minimum(1, t / 0.025) * np.minimum(1, (dur - t) / 0.05))


@memo
def tpt(n, dur, wah=0):
    """A muted trumpet. wah > 0: the player opens and closes the plunger that many times."""
    t = env_t(dur); f = midi(n) * (1 + 0.009 * np.sin(2 * np.pi * 5.8 * t) * np.minimum(1, t / 0.15)) * (1 - 0.04 * np.exp(-t / 0.018)); s = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR)
    k = 0.5 - 0.5 * np.cos(2 * np.pi * wah * t / dur) if wah else np.full(len(t), 0.65); shut, opn = norm(band(s, 420, 800)), norm(band(s, 900, 2600))
    return norm((shut * (1 - k) * 0.6 + opn * k + 0.25 * norm(band(s, 150, 500))) * np.minimum(1, t / 0.02) * np.minimum(1, (dur - t) / 0.05))


def trem(ns, dur, g0=0.3, g1=1.0, rate=11):
    """Strings that shiver, louder and louder."""
    t = env_t(dur); x = sum(signal.sawtooth(2 * np.pi * midi(n) * d * t + n) for n in ns for d in (0.995, 1.004))
    return norm(band(x, 110, 1500) * (0.55 + 0.45 * np.sin(2 * np.pi * rate * t)) * np.linspace(g0, g1, len(t)) * np.minimum(1, t / 0.05) * np.minimum(1, (dur - t) / 0.08))


_t = env_t(0.24); BRUSH = norm(band(noise(0.24), 2200, 9000)[: len(_t)] * (0.5 * np.sin(np.pi * np.minimum(1, _t / 0.2)) ** 2 + np.exp(-((_t - 0.11) / 0.022) ** 2)))
_t = env_t(0.06); TAP = norm(band(noise(0.06), 3000, 11000)[: len(_t)] * np.exp(-_t / 0.012))
_t = env_t(0.12); BLOCK = norm(np.sin(2 * np.pi * 880 * _t) * np.exp(-_t / 0.016) + 0.5 * np.sin(2 * np.pi * 1420 * _t) * np.exp(-_t / 0.01))
_t = env_t(0.3); KICK = norm(np.sin(2 * np.pi * np.cumsum(52 + 60 * np.exp(-_t / 0.014)) / SR) * np.exp(-_t / 0.09))


def level(t, points):
    tx, g = zip(*points)
    return g[max(0, np.searchsorted(tx, t + 1e-6, side="right") - 1)]


c_, br = CUT, lambda b: b * B
# who plays when: the band (tuba, banjo, brushes) drops out whenever Sam is alone in the fog
BAND = [(0, 0.55), (HK["but"] - 0.05, 0), (c_["roll"] - 0.05, 1), (RO["fog"] - 0.05, 0), (ST["whistle"] + 0.35, 0.8), (ST["shut"], 0), (c_["sam"] + 0.15, 0.9), (SA["he"], 0.5), (c_["think"], 0), (TH["my"] - 0.1, 1.15), (c_["wait"], 0), (c_["cop"], 0), (CO["what"] + 0.1, 0.55), (c_["laugh"] - 0.05, 1.1), (c_["end"], 0.8), (EN["fade"], 0.55)]
fast = lambda t: TH["my"] - 0.1 <= t < c_["wait"] - 0.1   # his team attacks: the band plays twice as fast
for i in range(64):
    ts = br(i); c = CH[SEQ[i]]; root = c[0] + (12 if c[0] < 38 else 0)
    for h in (0, 0.5) if fast(ts) else (0,):
        t = ts + h * B; g = level(t, BAND); beat = 2 * i + int(h * 2) if fast(ts) else i
        if not g: continue
        if beat % 2 == 0:
            wput(MUS, tuba(root if (beat // 2) % 2 == 0 else root - 5), t, 0.5 * g); wput(MUS, KICK, t, 0.3 * g)
        else:
            wput(MUS, banjo(c[1:]), t, 0.34 * g); wput(MUS, BRUSH, t - 0.1, 0.22 * g)
        if not fast(ts): wput(MUS, TAP, t + SW * B, 0.07 * g); wput(MUS, banjo(c[1:]), t + SW * B, 0.1 * g)


def tune(notes, b0, g, inst=clar, oct2=False):
    """notes: (midi, length in swung eighths, 0 = rest); b0: first beat"""
    k = 0
    for n, d, *w in notes:
        at = lambda q: (b0 + q // 2 + (SW if q % 2 else 0)) * B
        if n:
            x = inst(n, max(0.07, (at(k + d) - at(k)) * 0.92), *w); wput(MUS, x, at(k), g)
            if oct2: wput(MUS, inst(n - 12, max(0.07, (at(k + d) - at(k)) * 0.92)), at(k), g * 0.5)
        k += d


def pizz(notes, b0, g):
    for n, b in notes:
        wput(MUS, pluck(n, 0.5, 0.35), (b0 + b) * B, g)


# hook: a sneaky, lonely clarinet over plucked strings... then a slide down when the game turns out to be over
tune([(72, 1), (74, 1), (72, 2), (69, 1), (65, 1), (66, 2)], 0, 0.24, clar)
pizz([(53, 0), (57, 1), (54, 2), (50, 3), (55, 4)], 0, 0.3)
for k, n in enumerate((70, 69, 67, 64)):
    wput(MUS, tpt(n, 0.5 * B * (1 if k < 3 else 3.2), 0 if k < 3 else 2), HK["but"] + 0.1 + 0.55 * B * k, 0.24)
# Christmas Day: the real tune, whole band
tune([(77, 1), (76, 1), (77, 1), (81, 2), (77, 1), (79, 1)], 8, 0.3, clar, True)
# the fog: shivering strings that climb
wput(MUS, trem((38, 50, 53, 59), c_["stop"] - RO["fog"] + 0.15, 0.15, 1), RO["fog"], 0.5)
for k, n in enumerate((59, 62, 65, 68, 71)):
    wput(MUS, trem((n,), 0.45, 0.5, 1, 13), RO["fog"] + 0.34 * k, 0.16 + 0.03 * k)
# everybody trots inside
tune([(70, 1), (72, 1), (74, 1), (76, 1)], ST["all"] / B, 0.24, clar, True)
# Sam!
tune([(74, 1), (77, 1), (82, 2, 1), (80, 1), (77, 1), (81, 2, 1), (78, 1), (74, 1)], 21, 0.3, tpt)
# he thinks: one question, plucked...
pizz([(58, 0), (62, 0.5), (67, 1), (66, 1.67)], 26, 0.4)
pizz([(64, 0), (70, 0.5), (73, 1)], TH["thought"] / B - 0.1, 0.36)
# ...and his team attacks: double speed
s = TH["my"]; run = [77, 79, 81, 77, 84, 81, 77, 81, 79, 76, 79, 82, 86, 84, 82, 79]; step = (c_["wait"] - 0.06 - s) / len(run)
for k, n in enumerate(run):
    wput(MUS, clar(n, step * 0.9), s + k * step, 0.3); wput(MUS, clar(n - 12, step * 0.9), s + k * step, 0.14)
# five... ten... fifteen minutes: the clock, and one low note each time
pizz([(50, 0), (57, 1), (53, 2)], c_["wait"] / B, 0.36)
for k, (ts, n) in enumerate(((WA["a"], 55), (WA["b"], 58), (WA["c"], 61))):
    wput(MUS, trem((n - 12, n, n + 3), 0.62, 1, 0.5), ts, 0.28 + 0.05 * k); wput(MUS, tuba(n - 24 if n > 57 else n - 12, 0.5), ts, 0.4)
# the shape: two low notes that come closer and closer
ts, gap, k = c_["shape"] + 0.05, 0.5, 0
while ts < SP["a"] - 0.05:
    wput(MUS, tuba(38 + k % 2, 0.3), ts, 0.5 + 0.03 * k); wput(MUS, trem((50 + k % 2, 57 + k % 2), 0.2, 1, 0.6), ts, 0.16 + 0.02 * k); ts += gap; gap = max(0.12, gap * 0.78); k += 1
wput(MUS, trem((49, 55, 61, 64), SP["striker"] - SP["a"], 0.4, 1), SP["a"], 0.4); wput(MUS, tpt(73, 0.5, 1), SP["striker"], 0.34); wput(MUS, tpt(67, 0.5, 1), SP["striker"], 0.26)
# a policeman! and then a puzzled tuba and clarinet
for n in (60, 64, 67, 72):
    wput(MUS, tpt(n, 0.34), CO["cop"], 0.17)
tune([(67, 1), (0, 1), (66, 1), (67, 1), (70, 2), (67, 1), (64, 1)], CO["what"] / B + 0.1, 0.16, clar)
# laughing: the trumpet laughs too
tune([(77, 1), (76, 1), (77, 1), (81, 2), (77, 1), (78, 2)], 50, 0.26, clar, True)
for k in range(6):
    wput(MUS, tpt((81, 79, 77, 81, 79, 76)[k], 0.2, 1), LA["and"] + 0.06 + 0.235 * k, 0.28)
# the statue: the tune one last time, and a turnaround that leads straight back to the start
tune([(82, 2), (80, 1), (77, 1), (81, 1), (77, 1), (78, 2), (79, 1), (81, 1), (82, 1), (79, 1), (77, 2), (76, 1), (70, 1)], 56, 0.28, clar, True)
for k, n in enumerate((89, 93, 96)):
    wput(MUS, glock(n, 0.8), EN["statue"] + 0.07 * k, 0.1)

# --------------------------------------------------------------------------- mix
L = np.zeros(N)
R = np.zeros(N)


def place(x, t, gain_db, pan=0.0, duck=False):
    i0 = int(round(t * SR))
    if i0 < 0:
        x = x[-i0:]; i0 = 0
    j = min(N, i0 + len(x))
    if j <= i0:
        return
    g = db(gain_db)
    if duck:  # long sounds (the roar) dip under the words and swell back in the gaps
        x = x[: j - i0] * VDUCK[i0:j]
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    L[i0:j] += x[: j - i0] * g * l * 1.414
    R[i0:j] += x[: j - i0] * g * r * 1.414


voice, vsr = sf.read("build/voice.wav")
voice = signal.resample_poly(voice, SR // vsr, 1)
voice = band(voice, 75, None)
voice = np.pad(voice, (0, max(0, N - len(voice))))[:N]
_rel = np.exp(-1 / (0.25 * SR))
_venv = signal.lfilter([1 - _rel], [1, -_rel], np.abs(voice))
VDUCK = 1 - 0.7 * np.clip(_venv / (np.percentile(_venv, 95) + 1e-9), 0, 1)


# the crowd is only there while the game is on (and, for Sam, right behind his goal)
BUSY = [(0, 0), (c_["roll"] - 0.03, 0), (c_["roll"] + 0.05, 1), (RO["fog"], 0.9), (c_["stop"] - 0.1, 0.25), (ST["all"], 0.12), (c_["sam"] - 0.02, 0.1), (c_["sam"] + 0.08, 0.7), (SA["he"] - 0.02, 0.8), (SA["he"] + 0.08, 1.2), (c_["think"] - 0.05, 1.15), (c_["think"] + 0.05, 0), (DUR, 0)]
place(looped(lambda s: crowd(s, 0.25)) * ramp(BUSY), 0, -17, duck=True)
FOGW = [(0, 0.9), (c_["roll"] - 0.1, 0.9), (c_["roll"], 0), (RO["fog"], 0), (c_["stop"] - 0.2, 1.3), (c_["stop"] + 0.3, 0.6), (c_["sam"], 0.3), (c_["think"], 0.3), (c_["think"] + 0.1, 1), (TH["so"], 0.7), (c_["wait"], 0.8), (c_["shape"], 1.2), (c_["cop"], 0.8), (c_["laugh"] - 0.05, 0.5), (c_["laugh"] + 0.05, 0), (EN["still"] - 0.4, 0), (DUR, 0.9)]
place(looped(wind) * ramp(FOGW), 0, -27, duck=True)
for c in ("sam", "think", "wait", "shape", "cop", "laugh", "end"):
    place(stft_whoosh(0.36, [(0, 600), (0.7, 2800), (1, 1300)], env_peak=0.75), CUT[c] - 0.27, -25)
for ts in (SA["he"], TH["so"], SP["a"], CO["what"], LA["and"]):
    place(stft_whoosh(0.28, [(0, 700), (0.7, 3000), (1, 1500)], env_peak=0.75), ts - 0.2, -27)

# HOOK: tick tock, the clock races to fifteen; then high above the empty field
ts, gap, k = 0.14, 0.2, 0
while ts < HK["end"] - 0.14:
    place(tick(k % 2 == 0), ts, -18); ts += gap; gap = max(0.05, gap * 0.92); k += 1
place(gong(), HK["end"] - 0.12, -13)
place(stft_whoosh(0.9, [(0, 400), (0.5, 2600), (1, 700)], env_peak=0.35), HK["but"] - 0.12, -15); place(pop(700, 1200), HK["but"] + 0.34, -19); place(stamp_slam(), HK["over"], -11); place(impact(), HK["over"], -16)

# CHRISTMAS DAY 1937: a game, then the fog rolls over the stand
place(stamp_slam(), c_["roll"] + 0.14, -11); place(roar(1.9, attack=0.1, decay=1.0), c_["roll"], -21, duck=True)
for k in range(7):
    place(step_grass(), c_["roll"] + 0.06 + k * np.pi / 14.5, -17, pan=0.12 * (-1) ** k)
for k in range(3):
    place(bounce(), c_["roll"] + 0.2 + k * 2 * np.pi / 14.5, -22)
fog = c_["stop"] - RO["fog"] + 0.25
place(rumble(fog + 0.6) * np.linspace(0.15, 1, int((fog + 0.6) * SR)), RO["fog"] - 0.05, -14, duck=True); place(stft_whoosh(fog, [(0, 180), (0.8, 900), (1, 2600)], env_peak=0.9, width_oct=1.6), RO["fog"], -11, duck=True)
for f0, d, v in ((150, 0.0, (430, 850, 2400)), (190, 0.08, (430, 850, 2400)), (230, 0.15, (500, 950, 2500))):
    place(shout(f0, 0.8, v, 0.18), RO["giant"] + 0.15 + d, -25, pan=(f0 - 190) / 100, duck=True)   # ooooh!

# THE REF: fweeet, and everybody trots into the warm
place(whistle(0.72), ST["whistle"], -16); place(echo(whistle(0.25), 0.2, 0.4, 3), ST["whistle"] + 0.06, -25)
for k in range(18):
    place(step_grass(), ST["all"] - 0.05 + 0.068 * k, -15 - 0.3 * k, pan=0.4 * np.sin(k * 2.1))
place(creak(0.3, 120, 80), ST["shut"] - 0.12, -21); place(door(), ST["shut"] + 0.18, -7)

# EXCEPT SAM: a loud crowd, and a whistle that nobody could hear
place(pop(500, 1300), SA["name"], -15); place(ding(1568), SA["name"] + 0.03, -20)
place(roar(1.9, attack=0.06, decay=1.6), SA["he"], -16, duck=True); place(whistle(0.4, far=True), SA["he"] + 0.12, -25)
for k, d in enumerate((0.1, 0.44, 0.8)):
    place(shout((210, 160, 250)[k], 0.55, ((730, 1150, 2600), (500, 900, 2400), (650, 1600, 2600))[k], 0.3), SA["he"] + d, -19, pan=(0.5, -0.5, 0.3)[k], duck=True); place(pop(600 + 90 * k, 1100), SA["he"] + d, -23)
for k in range(6):
    place(clap(), SA["he"] + 0.1 + k * 2 * np.pi / 9.4 / 1.0 * 0.5, -22)

# HE THINKS: question marks, a cloud, and seven goals in his head
for k, d in enumerate((0.27, 0.45, 0.63)):
    place(pop(500 + 130 * k, 800 + 180 * k), c_["think"] + d, -19, pan=(-0.4, 0.1, 0.5)[k])
place(pop(420, 900), TH["thought"] - 0.1, -19); place(pop(380, 1300), TH["thought"], -16); place(sparkle(0.8), TH["thought"], -28)
place(gallop(c_["wait"] - TH["my"] - 0.1), TH["my"], -21, duck=True); place(roar(1.9, attack=0.3, decay=2), TH["my"], -19, duck=True)
for k, ts in enumerate(EV["goals"]):
    place(whap(), ts - 0.05, -17); place(net_hit(), ts, -18, pan=(-0.5, 0.4, -0.1, 0.6, -0.3, 0.2, -0.6)[k]); place(glock(77 + (0, 2, 4, 5, 7, 9, 12)[k], 0.4), ts, -19)

# FIVE. TEN. FIFTEEN.
for ts, k in ((WA["a"], 0), (WA["b"], 1), (WA["c"], 2)):
    place(stamp_slam(), ts, -12); place(gong(), ts, -17 + k)
for k in range(5):
    place(tick(k % 2 == 0), c_["wait"] + 0.1 + 0.24 * k, -19)
for k in range(5):
    place(thud(), WA["a"] + 0.02 + k * 2 * np.pi / 21, -19)                     # hop, hop, hop
place(flaps(6, 0.36), WA["b"] + 0.02, -20, pan=-0.3); place(chirp(4), WA["b"] + 0.34, -21, pan=-0.3); place(flaps(5, 0.3), WA["c"] + 0.02, -20); place(chirp(5), WA["c"] + 0.4, -20)

# A SHAPE: boots in the grass, a squeaky lantern, a heartbeat
k, ts = 0, c_["shape"] + 0.1
while ts < SP["a"] - 0.05:
    place(step_grass(), ts, -17 + 1.2 * k, pan=-0.15); place(creak(0.2, 300, 360), ts + 0.1, -29 + k, pan=-0.2); ts += np.pi / 7.4; k += 1
place(heart(), c_["shape"] + 0.35, -13); place(heart(), c_["shape"] + 0.95, -11); place(pop(450, 800), SP["shape"] + 0.36, -19)
place(heart(), SP["a"] + 0.02, -10); place(stamp_slam(), SP["striker"], -10); place(flaps(8, 0.6), SP["striker"] + 0.02, -18); place(chirp(4, 4800), SP["striker"] + 0.12, -20)

# A POLICEMAN!
place(stft_whoosh(0.5, [(0, 500), (1, 2400)], env_peak=0.5), c_["cop"], -17); place(stamp_slam(), CO["cop"], -9); place(impact(), CO["cop"], -17); place(creak(0.25, 320, 260), CO["cop"] + 0.2, -25)
place(pop(500, 1000), CO["what"] + 0.04, -17); place(chirp(2), CO["here"] + 0.05, -23, pan=0.35)

# THE BATH, and a whole team that can't stop laughing
place(splash(), c_["laugh"] + 0.02, -18, pan=0.5); place(splash(), c_["laugh"] + 0.75, -23, pan=0.5)
for k in range(3):
    place(step_grass(), LA["bath"] - 0.25 + 0.2 * k, -21)
place(pop(600, 1000), LA["and"] + 0.1, -21)
for k, (f0, d, n, pan) in enumerate(((128, 0.0, 8, -0.5), (165, 0.1, 9, 0.15), (108, 0.28, 7, 0.5), (190, 0.42, 7, -0.15), (142, 0.75, 5, 0.7))):
    place(haha(f0, n, 5.2 + 0.35 * k), LA["and"] + d, -14, pan=pan, duck=True)
place(chirp(5), LA["laugh"] + 0.2, -22)

# THE STATUE: a robin lands, and the fog comes back
place(sparkle(1.3), EN["statue"], -25); place(ding(1397), EN["statue"] + 0.02, -21); place(flaps(7, 0.5), EN["statue"] + 0.18, -21); place(chirp(6), EN["statue"] + 0.75, -20)
place(stamp_slam(), EN["still"], -9); place(impact(), EN["still"], -18); place(flaps(7, 0.5), EN["still"] + 0.28, -21); place(stft_whoosh(0.9, [(0, 250), (1, 1500)], env_peak=0.85, width_oct=1.4), DUR - 0.92, -19)

# music bed, ducked under the voice
# every section of the tune gets its own loudness (dB against the voice), so one plucked string carries as well as the full band
WANT = dict(hook=-9.5, roll=-9, stop=-9.5, sam=-9, think=-8.5, wait=-9, shape=-8.5, cop=-10, laugh=-9.5, end=-8.5)
vref = np.sqrt(np.mean(band(voice, 250, 5000)[np.abs(voice) > 0.02] ** 2)); mb = band(MUS, 250, 5000); pts = []
for i, k in enumerate(EV["ids"]):
    a, b = CUT[k], (list(CUT.values()) + [DUR])[i + 1]
    seg = mb[int(a * SR):int(b * SR)]; gdb = float(np.clip(WANT[k] - 20 * np.log10(np.sqrt(np.mean(seg ** 2)) / vref + 1e-9), -24, 24)); print(f"  music {k:6s} {gdb:+.1f} dB"); pts += [(a + (0.12 if i else 0), db(gdb)), (b - 0.12, db(gdb))]
g0 = 0.5 * (pts[0][1] + pts[-1][1]); mus = MUS * ramp([(0, g0), (0.12, pts[0][1])] + pts[1:-1] + [(DUR - 0.12, pts[-1][1]), (DUR, g0)])
rel = np.exp(-1 / (0.35 * SR))
env = signal.lfilter([1 - rel], [1, -rel], np.abs(voice))
mus *= 1 - 0.55 * np.clip(env / (np.percentile(env, 95) + 1e-9), 0, 1)
place(np.tanh(mus * 1.1) / 1.1, 0, 0)

# everything else steps back a little while somebody is talking
step = 1 - 0.36 * (1 - VDUCK) / 0.7
L *= step
R *= step

# how far the voice sits above everything else while it speaks
bgm = band((L + R) / 2, 250, 5000)  # judged in the range that matters for speech (and that phone speakers play)
voice_b = band(voice, 250, 5000)
for seg in TL["segments"]:
    i0, i1 = int(seg["start"] * SR), int(seg["end"] * SR)
    w = int(0.1 * SR); k = (i1 - i0) // w
    vv = np.sqrt(np.mean((voice_b[i0:i0 + k * w] * db(-1)).reshape(k, w) ** 2, axis=1))
    bb = np.sqrt(np.mean(bgm[i0:i0 + k * w].reshape(k, w) ** 2, axis=1))
    act = vv > 0.3 * np.max(vv)
    med = np.median(20 * np.log10(vv[act] / (bb[act] + 1e-9)))
    lo10 = np.percentile(20 * np.log10(vv[act] / (bb[act] + 1e-9)), 10)
    print(f"  {seg['id']:8s} voice above music+fx: median {med:5.1f} dB, worst 10% {lo10:5.1f} dB")

L += voice * db(-1)
R += voice * db(-1)

mix = np.stack([L, R], axis=1)
mix[-int(0.012 * SR):] *= np.linspace(1, 0, int(0.012 * SR))[:, None]  # just enough to avoid a click where it loops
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
