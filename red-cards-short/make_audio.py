"""Sound design + mix for the red cards short -> build/mix.wav (48 kHz stereo).

Every sound is synthesized here (no samples), timed from build/events.json, which the 3D scene exports so sounds land on
the exact frames. The samba was written for this video: 32 bars that end exactly where the video loops.
Usage: node render.mjs events && python make_audio.py
"""
import json
import numpy as np
import soundfile as sf
from scipy import signal
import pyloudnorm as pyln

SR = 48000
EV = json.load(open("build/events.json"))
HK, TE, RU, LI, CO, EVN, NE, EN = (EV[k] for k in ("hk", "te", "ru", "li", "co", "ev", "ne", "en"))
TL = json.load(open("build/timeline.json"))
FRAMES = int(np.ceil(TL["duration"] * 30))
DUR = FRAMES / 30
N = int(DUR * SR)
CUT = dict(zip(EV["ids"], EV["cuts"]))
rng = np.random.default_rng(53)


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


def riser(sec):
    x = stft_whoosh(sec, [(0, 250), (1, 5000)], env_peak=0.97, width_oct=1.4)
    return x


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


def gasp():
    t = T(int(0.45 * SR))
    x = stft_whoosh(0.45, [(0, 900), (1, 2600)], env_peak=0.7, width_oct=0.8)
    return norm(x[: len(t)])


def crash(sec=2.0):
    """A cymbal crash for the golden goal."""
    t = T(int(sec * SR))
    x = band(noise(sec), 3500, 14000) * np.exp(-t / 0.7) + 0.4 * band(noise(sec), 1200, 4000) * np.exp(-t / 0.15)
    return norm(x * np.minimum(1, t / 0.002))


def tick(hi=False, big=False):
    """One tick of a stopwatch: a tiny metal click with a bit of body."""
    t = T(int(0.09 * SR))
    f = 2350 if hi else 1750
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.007) + 0.6 * np.sin(2 * np.pi * f * 1.52 * t) * np.exp(-t / 0.004) + 0.5 * band(noise(0.09), 3000, 9000) * np.exp(-t / 0.002)
    if big:
        x += 0.9 * np.sin(2 * np.pi * 420 * t) * np.exp(-t / 0.02)
    return norm(x)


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


def tuba(n, dur):
    t = T(int(dur * SR))
    f = midi(n)
    x = sum(a * np.sin(2 * np.pi * f * k * t) for k, a in ((1, 1), (2, 0.6), (3, 0.35), (4, 0.15)))
    return norm(x * np.minimum(1, t / 0.012) * np.exp(-t / 0.2) * np.minimum(1, (dur - t) / 0.03))


def brass(ns, dur):
    t = T(int(dur * SR))
    x = sum(signal.sawtooth(2 * np.pi * midi(n) * d * t) for n in ns for d in (0.997, 1.003))
    return norm(band(x, 200, 3000) * np.minimum(1, t / 0.008) * np.exp(-t / 0.14) * np.minimum(1, (dur - t) / 0.03))


def rip(sec):
    """Newspaper tearing: noise chopped into hundreds of tiny snaps."""
    n = int(sec * SR)
    imp = np.zeros(n)
    idx = np.sort(rng.integers(0, n, int(900 * sec)))
    imp[idx] = rng.uniform(-1, 1, len(idx)) * rng.uniform(0.2, 1, len(idx)) ** 2
    x = norm(band(imp, 900, 9000)) + 0.5 * norm(band(noise(sec), 1800, 8000)[:n] * (0.3 + 0.7 * np.abs(band(rng.standard_normal(n), None, 40)) / 0.03).clip(0, 1.3))
    u = np.linspace(0, 1, n)
    return norm(x * (0.45 + 0.55 * u) * np.minimum(1, u / 0.03) * np.minimum(1, (1 - u) / 0.08))


def rustle(sec=0.35):
    n = int(sec * SR)
    x = rip(sec)[:n]
    return norm(band(x, 1500, 7000) * np.sin(np.pi * np.linspace(0, 1, n)))


def boing():
    t = T(int(0.5 * SR))
    f = 210 + 240 * t / 0.5 + 60 * np.sin(2 * np.pi * 17 * t) * np.exp(-t / 0.2)
    return norm((np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.4 * np.sin(4 * np.pi * np.cumsum(f) / SR)) * np.exp(-t / 0.16) * np.minimum(1, t / 0.004))


# --------------------------------------------------------------------------- effects new in this video
def ref_whistle(sec, trill=34, f=2950):
    """A referee's pea whistle: two close tones chopped by the rattling pea."""
    t = T(int(sec * SR))
    w = 1 + 0.018 * np.sin(2 * np.pi * trill * t) + 0.004 * band(rng.standard_normal(len(t)), None, 30) / 0.03
    ph = 2 * np.pi * np.cumsum(f * w * (1 - 0.06 * np.exp(-t / 0.02))) / SR
    x = np.sin(ph) + 0.55 * np.sin(1.31 * ph + 1) + 0.18 * np.sin(2 * ph) + 0.22 * norm(band(noise(sec), 2200, 6000))[: len(t)]
    return norm(x * (0.62 + 0.38 * np.sin(2 * np.pi * trill * t)) * np.minimum(1, t / 0.008) * np.minimum(1, (sec - t) / 0.035))


def flick():
    """A card whipped out of a pocket: a tiny fwip and a snap."""
    d = 0.13
    t = T(int(d * SR))
    x = 0.6 * stft_whoosh(d, [(0, 1200), (1, 5200)], env_peak=0.55, width_oct=0.8)[: len(t)]
    s = band(noise(d), 1500, 9000)[: len(t)] * np.exp(-np.maximum(0, t - 0.055) / 0.006) * (t > 0.055)
    return norm(x + 0.9 * norm(s))


def bonk(f=520):
    """A coconut on a cartoon head."""
    t = T(int(0.25 * SR))
    fr = f * (1 + 0.5 * np.exp(-t / 0.008))
    x = np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-t / 0.05) + 0.5 * np.sin(2 * np.pi * np.cumsum(fr * 2.7) / SR) * np.exp(-t / 0.018) + 0.4 * norm(band(noise(0.25), 400, 4000))[: len(t)] * np.exp(-t / 0.005)
    return norm(x)


def whap():
    """A pillow punch."""
    t = T(int(0.35 * SR))
    x = np.sin(2 * np.pi * np.cumsum(55 + 150 * np.exp(-t / 0.02)) / SR) * np.exp(-t / 0.08) + 0.8 * norm(band(noise(0.35), 300, 2600))[: len(t)] * np.exp(-t / 0.022)
    return norm(x)


def slide(f0, f1, sec, vib=0.0):
    """A slide whistle."""
    t = T(int(sec * SR))
    f = f0 * (f1 / f0) ** (t / sec) * (1 + vib * np.sin(2 * np.pi * 9 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    return norm((np.sin(ph) + 0.15 * np.sin(2 * ph) + 0.05 * norm(band(noise(sec), 1500, 6000))[: len(t)]) * np.minimum(1, t / 0.015) * np.minimum(1, (sec - t) / 0.05))


def kazoo(n, dur):
    """The most annoying instrument there is."""
    t = T(int(dur * SR))
    f = midi(n) * (1 + 0.03 * np.exp(-t / 0.02)) * (1 + 0.01 * np.sin(2 * np.pi * 7 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.tanh(3 * np.sin(ph)) + 0.5 * signal.sawtooth(ph * 2) * (0.6 + 0.4 * np.sin(2 * np.pi * 61 * t))
    x = norm(band(x, 600, 1500)) + 0.7 * norm(band(x, 1800, 4200))
    return norm(x * np.minimum(1, t / 0.01) * np.minimum(1, (dur - t) / 0.03))


def cuica(points, sec):
    """The laughing, squeaking friction drum of every samba band. points: (seconds, Hz)."""
    t = T(int(sec * SR))
    tx, fy = zip(*points)
    f = np.exp(np.interp(t, tx, np.log(fy))) * (1 + 0.012 * np.sin(2 * np.pi * 21 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.6 * np.sin(2 * ph) + 0.3 * np.sin(3 * ph) + 0.25 * norm(band(noise(sec), 600, 2500))[: len(t)]
    return norm(np.tanh(1.5 * x) * np.minimum(1, t / 0.012) * np.minimum(1, (sec - t) / 0.04))


def growl(sec=0.8):
    t = T(int(sec * SR))
    f = 88 * (1 + 0.35 * t / sec) * (1 + 0.03 * np.sin(2 * np.pi * 27 * t))
    s = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR) * (0.55 + 0.45 * np.sin(2 * np.pi * 24 * t)) + 0.3 * noise(sec)[: len(t)]
    x = norm(band(s, 250, 700)) + 0.5 * norm(band(s, 1000, 2100)) + 0.4 * norm(band(s, 70, 200))
    return norm(np.tanh(1.8 * x) * np.minimum(1, t / 0.08) * np.minimum(1, (sec - t) / 0.12))


def kettle(sec):
    """Steam out of the ears."""
    t = T(int(sec * SR))
    f = 1500 + 1500 * (t / sec) ** 0.6 + 40 * np.sin(2 * np.pi * 19 * t)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.5 + 0.8 * norm(band(noise(sec), 2500, 9000))[: len(t)]
    return norm(x * np.minimum(1, t / 0.12) ** 1.5 * np.minimum(1, (sec - t) / 0.06))


def stampede(sec):
    """Eighty boots on grass, getting closer."""
    out = np.zeros(int((sec + 0.4) * SR))
    base = thud()
    for _ in range(int(62 * sec)):
        s = rng.uniform(0, sec)
        k = signal.resample(base, int(len(base) * rng.uniform(0.7, 1.4)))
        put(out, k, s, rng.uniform(0.25, 1) * (0.35 + 0.65 * s / sec))
    r = band(noise(sec + 0.4), 35, 140)
    out += 0.5 * np.max(np.abs(out)) * norm(r[: len(out)]) * np.minimum(1, T(len(out)) / 0.2)
    return norm(out * np.minimum(1, (sec + 0.4 - T(len(out))) / 0.3))


def mob_yell(sec, people=14):
    out = np.zeros(int((sec + 0.3) * SR))
    for _ in range(people):
        d = rng.uniform(0.5, 0.9) * sec
        put(out, shout(rng.uniform(130, 330), d, ((730, 1150, 2600), (600, 950, 2400), (820, 1350, 2700))[rng.integers(3)], rng.uniform(-0.1, 0.3)), rng.uniform(0, sec - d + 0.15), rng.uniform(0.4, 1))
    return norm(out)


def scribble(sec):
    out = np.zeros(int(sec * SR))
    s, k = 0.0, 0
    while s < sec - 0.09:
        d = rng.uniform(0.045, 0.085)
        put(out, stft_whoosh(d, [(0, 2200 + 900 * (k % 2)), (1, 3600 - 900 * (k % 2))], env_peak=0.5, width_oct=0.9), s, rng.uniform(0.5, 1))
        s += d * rng.uniform(0.95, 1.25); k += 1
    return norm(out)


def paper_roll(sec):
    """The list running out across the grass."""
    n = int(sec * SR)
    f = 26 + 30 * np.linspace(0, 1, n)
    flap = 0.45 + 0.55 * np.clip(np.sin(2 * np.pi * np.cumsum(f) / SR), 0, 1) ** 2
    x = norm(rip(sec)[:n]) * 0.5 + norm(band(noise(sec), 900, 6500)[:n])
    return norm(x * flap * np.minimum(1, np.linspace(0, 1, n) / 0.06) * np.minimum(1, np.linspace(1, 0, n) / 0.08))


def bounce():
    t = T(int(0.22 * SR))
    x = np.sin(2 * np.pi * np.cumsum(120 + 130 * np.exp(-t / 0.015)) / SR) * np.exp(-t / 0.05) + 0.25 * norm(band(noise(0.22), 500, 2500))[: len(t)] * np.exp(-t / 0.008)
    return norm(x)


def coo():
    """Pigeon!"""
    out = np.zeros(int(0.75 * SR))
    for s, d, a, b in ((0, 0.14, 420, 470), (0.17, 0.34, 480, 400), (0.55, 0.15, 430, 390)):
        t = T(int(d * SR))
        f = (a + (b - a) * t / d) * (1 + 0.035 * np.sin(2 * np.pi * 27 * t))
        put(out, (np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.25 * np.sin(4 * np.pi * np.cumsum(f) / SR)) * np.sin(np.pi * t / d) ** 0.6, s, 1)
    return norm(out)


def crickets(sec):
    t = T(int(sec * SR))
    chirp = (np.sin(2 * np.pi * 2.6 * t) > 0.2) * np.clip(np.sin(2 * np.pi * 31 * t), 0, 1)
    return norm(np.sin(2 * np.pi * 4350 * t) * band(chirp.astype(float), None, 200) + 0.6 * np.sin(2 * np.pi * 4720 * t) * band(np.roll(chirp, 9000).astype(float), None, 200))


def wind(sec):
    x = noise(sec)
    f, tt, Z = signal.stft(x, SR, nperseg=2048)
    c = 420 + 200 * np.sin(2 * np.pi * tt / 1.7) + 90 * np.sin(2 * np.pi * tt / 0.6)
    m = np.exp(-0.5 * ((np.log2(np.maximum(f, 1))[:, None] - np.log2(c)[None, :]) / 0.22) ** 2)
    _, y = signal.istft(Z * m, SR, nperseg=2048)
    return fades(norm(y[: len(x)]), 0.25, 0.2)


def wah(n, dur, wob=0.0):
    """A sad muted trombone."""
    t = T(int(dur * SR))
    f = midi(n) * (1 - 0.035 * np.exp(-t / 0.03)) * (1 + wob * np.sin(2 * np.pi * 6 * t))
    s = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR)
    k = 0.5 - 0.5 * np.cos(2 * np.pi * np.minimum(1, t / dur * 1.0))
    return norm((norm(band(s, 250, 700)) * (1 - 0.5 * k) + norm(band(s, 700, 1900)) * k) * np.minimum(1, t / 0.02) * np.minimum(1, (dur - t) / 0.06))


# --------------------------------------------------------------------------- music: a samba in C, 32 bars of 2/4, written for this video
MUS = np.zeros(N)
B = DUR / 64                                    # one beat; the video is 64 beats long, so the loop has no seam
S16 = B / 4


def env_t(d):
    return T(int(d * SR))


_t = env_t(0.5); SURDO_LO = norm(np.sin(2 * np.pi * np.cumsum(62 + 26 * np.exp(-_t / 0.03)) / SR) * np.exp(-_t / 0.17) + 0.08 * norm(band(noise(0.5), 200, 1500))[: len(_t)] * np.exp(-_t / 0.01))
_t = env_t(0.4); SURDO_HI = norm(np.sin(2 * np.pi * np.cumsum(96 + 40 * np.exp(-_t / 0.02)) / SR) * np.exp(-_t / 0.1) + 0.1 * norm(band(noise(0.4), 200, 1500))[: len(_t)] * np.exp(-_t / 0.01))
_t = env_t(0.12); CAIXA = norm(norm(band(noise(0.12), 1400, 8500))[: len(_t)] * np.exp(-_t / 0.028) + 0.45 * np.sin(2 * np.pi * 235 * _t) * np.exp(-_t / 0.025))
_t = env_t(0.07); GANZA = norm(band(noise(0.07), 6500, 14000)[: len(_t)] * np.minimum(1, _t / 0.012) * np.exp(-_t / 0.018))
_t = env_t(0.09); TAMB = norm(np.sin(2 * np.pi * np.cumsum(760 + 320 * np.exp(-_t / 0.006)) / SR) * np.exp(-_t / 0.02) + 0.6 * norm(band(noise(0.09), 2000, 8000))[: len(_t)] * np.exp(-_t / 0.006))


def agogo(hi):
    t = env_t(0.3); f = 1180 if hi else 860
    return norm(sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t / d) for a, m, d in ((1, 1, 0.09), (0.5, 1.51, 0.06), (0.4, 2.43, 0.035))))


AGO = (agogo(False), agogo(True))
TELECO = (1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 0)          # the tamborim's swinging pattern, two bars long
AGPAT = (2, 0, 1, 0, 1, 1, 0, 2, 0, 2, 0, 1, 0, 1, 0, 0)
CHORDS = {"C": (48, (64, 67, 69, 74)), "A7": (45, (61, 64, 67, 73)), "Dm": (50, (62, 65, 69, 72)), "G7": (43, (62, 65, 71, 74)), "F": (41, (65, 69, 72, 76)), "Am": (45, (60, 64, 69, 72))}
CAVA = (1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0)            # strumming pattern of the little cavaquinho guitar
SEQ = ["C", "A7", "Dm", "G7"]


def level(t, points):
    tx, g = zip(*points)
    i = np.searchsorted(tx, t + 1e-6, side="right") - 1
    return g[max(0, i)]


LINE, MAD, OH, GO, CLOUD, NEXT, END = CUT["list"], TE["mad"], RU["oh"], RU["go"], RU["cloud"], CUT["next"], CUT["end"]
# how busy each part of the band is, section by section: (from this second, level)
DR = [(0, 1), (CUT["tease"], 0.0), (TE["net"], 0.9), (TE["dance"], 0.45), (MAD, 0), (GO, 1.15), (LINE, 0.75), (LI["bonk"], 0), (LI["write"], 0.6), (CUT["count"], 1), (CUT["even"], 0.5), (EVN["ban"], 0), (EVN["line"], 0.5), (EVN["fine"], 0), (END, 0.0), (EN["q"], 0)]
SH = [(0, 1), (CUT["tease"], 1), (MAD, 0), (GO, 1), (LI["bonk"], 0), (LI["write"], 1), (EVN["ban"], 0), (EVN["line"], 1), (EVN["fine"], 0), (END, 0.0)]
CV = [(0, 1), (CUT["tease"], 0.9), (MAD, 0), (GO, 0.7), (LINE, 0.6), (LI["bonk"], 0), (LI["write"], 0.9), (CUT["count"], 1), (EVN["ban"], 0), (EVN["line"], 0.9), (EVN["fine"], 0)]
BS = [(0, 1), (MAD, 0), (GO, 1), (LI["bonk"], 0), (LI["write"], 0.9), (EVN["ban"], 0), (EVN["line"], 0.9), (EVN["fine"], 0)]
strum = {c: [norm(sum(pluck(n + 12, 0.24, 0.95) * a for n, a in zip(ns if up else ns[::-1], (1, 0.9, 0.8, 0.7)))) for up in (0, 1)] for c, (_, ns) in CHORDS.items()}
for i in range(256):
    ts = i * S16 + (0.010 if i % 4 in (1, 3) else 0)       # a little samba swing
    bar, st, p = i // 8, i % 8, i % 16
    d, sh, cv, bs = (level(ts, q) for q in (DR, SH, CV, BS))
    c = SEQ[(bar // 2) % 4]
    if d:
        if st == 4: wput(MUS, SURDO_LO, ts, 0.62 * d)
        if st == 0: wput(MUS, SURDO_HI, ts, 0.36 * d)
        if st in (3, 7) and d > 0.8: wput(MUS, SURDO_HI, ts, 0.17 * d)
        wput(MUS, CAIXA, ts, (0.17 if st in (0, 3, 6) else 0.055) * d)
        if TELECO[p]: wput(MUS, TAMB, ts, 0.13 * d)
        if AGPAT[p]: wput(MUS, AGO[AGPAT[p] - 1], ts, 0.085 * d)
    if sh: wput(MUS, GANZA, ts, (0.1 if i % 4 == 0 else 0.05 if i % 2 else 0.07) * sh)
    if cv and CAVA[p]: wput(MUS, strum[c][p % 2], ts, 0.24 * cv)
    if bs and st in (0, 3, 4, 7):
        b = CHORDS[c][0]; nn = {0: b, 3: b + 7, 4: b + 7, 7: b if p < 8 else b + 12}[st]
        wput(MUS, tuba(nn - (12 if nn > 52 else 0), 0.22), ts, (0.34 if st in (0, 4) else 0.2) * bs)


def horn(n, dur):
    t = T(int(dur * SR))
    f = midi(n) * (1 - 0.03 * np.exp(-t / 0.012)) * (1 + 0.004 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / 0.25))
    s = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR)
    x = norm(band(s, 300, 1900)) + 0.4 * norm(band(s, 1900, 4500)) * np.exp(-t / 0.09)
    return norm(x * np.minimum(1, t / 0.01) * (0.55 + 0.45 * np.exp(-t / 0.12)) * np.minimum(1, (dur - t) / 0.04))


def tune(notes, beat, g=0.28, inst=None, low=True):
    """notes: (midi, sixteenths), 0 = rest"""
    s = beat * B
    for n, d in notes:
        if n:
            L_ = max(0.09, d * S16 * 0.9)
            wput(MUS, (inst or horn)(n, L_), s, g)
            if low: wput(MUS, horn(n - 12, L_), s, g * 0.45)
        s += d * S16


bt = lambda t: int(np.ceil(t / B - 0.05))
RIFF = [(76, 1), (0, 1), (76, 1), (79, 2), (76, 1), (74, 2), (72, 1), (0, 1), (69, 1), (72, 2), (74, 1), (76, 2), (0, 1)]
tune([(79, 1), (0, 1), (79, 1), (81, 2), (79, 1), (76, 2), (79, 1), (0, 1), (76, 1), (74, 2), (76, 1), (72, 3)], 0)                       # the hook: whole band
tune([(72, 1), (74, 1), (76, 1), (79, 1), (84, 4)], bt(TE["net"]), 0.26)                                                                  # goal!
for k, n in enumerate((67, 67, 64, 69, 67, 64)):                                                                                            # na na na-na na na (kazoo)
    put(MUS, kazoo(n + 5, (0.2, 0.1, 0.2, 0.1, 0.2, 0.2)[k]), TE["na"] + (0, 0.21, 0.32, 0.43, 0.54, 0.65)[k] * 0.98 + 0.02, 0.3)
for k in range(5):                                                                                                                          # the bench stares
    put(MUS, tuba(36 + k // 2, 0.2), MAD + 0.04 + 0.17 * k, 0.45 + 0.05 * k)
tune(RIFF, bt(GO), 0.26); tune([(79, 2), (81, 1), (79, 1), (76, 2), (77, 1), (79, 3), (84, 3), (0, 1), (83, 2)], bt(CLOUD), 0.24)
for k, n in enumerate((67, 66, 65, 64)):                                                                                                    # card gone: wah wah wah waaah
    put(MUS, wah(n - 7, 0.15 if k < 3 else 0.3), LI["bonk"] + 0.22 + 0.14 * k, 0.24)
k0 = bt(LI["write"])                                                                                                                       # writing, writing, writing
for k in range(int((CUT["count"] - LI["write"]) / S16)):
    n = (72, 76, 79, 76, 73, 76, 81, 76, 74, 77, 81, 77, 71, 74, 79, 83)[k % 16]
    put(MUS, pluck(n, 0.3, 0.9), k0 * B + k * S16, 0.26)
b0 = bt(CUT["count"])
tune([(72, 1), (0, 1), (72, 1), (74, 1), (76, 1), (0, 1), (76, 1), (77, 1)], b0, 0.24); tune([(79, 1), (0, 1), (79, 1), (81, 1), (83, 1), (0, 1), (83, 1), (81, 1)], b0 + 2, 0.24); tune([(84, 2), (83, 1), (84, 3), (79, 1), (84, 3)], b0 + 4, 0.26)
tune([(67, 2), (71, 1), (72, 2), (74, 1), (76, 2)], bt(CUT["even"]), 0.18, lambda n, d: pluck(n + 12, d + 0.15, 0.9), False)
put(MUS, wah(57, 0.2), EVN["ban"] + 0.06, 0.3)
tune([(76, 2), (74, 1), (76, 2), (79, 1), (76, 2), (72, 2)], bt(EVN["line"]), 0.18, lambda n, d: pluck(n + 12, d + 0.15, 0.9), False)
for k, n in enumerate((62, 60)):
    put(MUS, wah(n - 5, 0.17 + 0.1 * k), EVN["fine"] + 0.05 + 0.2 * k, 0.26)
# the next game: one lonely flute, then a shrug
for dt, n, d in ((0.3, 76, 0.4), (0.75, 74, 0.25), (1.05, 71, 0.5)):
    t = T(int(d * SR)); put(MUS, norm(np.sin(2 * np.pi * midi(n) * t + 0.12 * np.sin(2 * np.pi * 5 * t)) + 0.08 * norm(band(noise(d), 1500, 5000))[: len(t)]) * np.minimum(1, t / 0.05) * np.minimum(1, (d - t) / 0.12), NEXT + dt, 0.12)
for k in range(8):
    put(MUS, pluck((57, 0, 64, 0, 56, 0, 64, 0)[k] or 69, 0.35, 0.5), NE["line"] + 0.05 + 0.2 * k, 0.3 if k % 2 == 0 else 0.13)
# wait, how many? the snare winds up and the video starts again
for k in range(int((DUR - EN["q"]) / (S16 / 2)) + 1):
    ts = DUR - k * S16 / 2
    put(MUS, CAIXA, ts, 0.3 * max(0.12, 1 - (DUR - ts) / (DUR - EN["q"])))
for k, n in enumerate((67, 71, 74, 77)):
    put(MUS, horn(n, S16 * 1.6), DUR - (4 - k) * S16 * 1.0, 0.2 + 0.03 * k)
for k in range(3):
    put(MUS, pluck(57 + 3 * k, 0.4, 0.5), END + 0.1 + 0.17 * k, 0.3)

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

GOAL_T, POWS, CARDS, COACH = TE["net"], EV["pows"], EV["cards"], EV["coaches"]
BUSY = [(0, 1), (CUT["tease"], 0.55), (GOAL_T, 0.6), (GOAL_T + 0.12, 1.3), (TE["dance"], 1), (MAD, 0.35), (GO - 0.05, 0.4), (GO + 0.1, 1.3), (LINE, 1.1), (CUT["count"], 1), (CUT["even"], 0.8), (NEXT - 0.02, 0.8), (NEXT, 0), (END - 0.02, 0), (END + 0.15, 0.6), (DUR, 1)]
place(looped(lambda s: crowd(s, 0.25)) * ramp(BUSY), 0, -18, duck=True)
for c in ("tease", "run", "list", "count", "even", "next", "end"):
    place(stft_whoosh(0.36, [(0, 600), (0.7, 2800), (1, 1300)], env_peak=0.75), CUT[c] - 0.27, -25)
for ts in (TE["dance"], MAD, LI["write"], CO["c"], CO["b"], EVN["line"], NE["line"]):
    place(stft_whoosh(0.28, [(0, 700), (0.7, 3000), (1, 1500)], env_peak=0.75), ts - 0.2, -27)

# HOOK: whistle, and the cards start flying. FIFTY-THREE.
place(ref_whistle(0.34), 0.0, -14); place(ref_whistle(0.2), 0.4, -22)
for k in range(int(HK["n53"] / 0.062)):
    place(flick(), k * 0.062, -20 + (k % 2), pan=0.45 * (-1) ** k)
place(riser(HK["n53"]), 0.0, -25)
place(impact(), HK["n53"], -9); place(stamp_slam(), HK["n53"], -11); place(crash(1.8), HK["n53"], -24); place(roar(1.5, attack=0.06, decay=0.6), HK["n53"], -21, duck=True)
for k in range(26):
    place(flick(), HK["n53"] + 0.12 + 1.3 * (k / 26) + rng.uniform(0, 0.04), -31 + rng.uniform(-3, 2), pan=rng.uniform(-0.8, 0.8))
place(pop(700, 1250), HK["n53"] + 0.36, -22)

# TEASE: shot, net, roar. Then: na na na
place(pop(600, 1000), CUT["tease"] + 0.18, -22); place(ref_whistle(0.12), CUT["tease"] + 0.02, -27)
place(whap(), TE["kick"], -10); place(stft_whoosh(0.7, [(0, 1500), (1, 700)], env_peak=0.5), TE["kick"], -21); place(shout(230, 0.4, (600, 950, 2400)), TE["kick"] + 0.1, -26, duck=True)
place(net_hit(), GOAL_T, -13); place(roar(2.4, attack=0.1, decay=0.9), GOAL_T, -15, duck=True); place(thud(), GOAL_T + 0.24, -15)
place(stamp_slam(), TE["last"], -9); place(ding(1568), TE["last"] + 0.03, -23)
for k in range(5):
    place(boing(), TE["dance"] + 0.05 + 0.26 * k, -26, pan=0.3 * (-1) ** k)
place(growl(0.85), MAD + 0.08, -11); place(kettle(0.8), MAD + 0.12, -20)

# RUN: uh oh... here they come... CRASH
place(cuica([(0, 520), (0.12, 760), (0.3, 420), (0.42, 640)], 0.42), OH - 0.02, -20)
place(slide(1500, 480, 0.42, 0.03), RU["turn"] + 0.02, -19); place(gasp(), RU["turn"] + 0.02, -17)
place(stampede(CLOUD - RU["turn"]), RU["turn"], -13); place(mob_yell(CLOUD - GO + 0.2), GO - 0.02, -18, duck=True); place(shout(430, 1.1, (800, 1300, 2800), 0.35), GO + 0.05, -20, pan=0.05, duck=True)
place(ref_whistle(0.5), GO + 0.25, -26, pan=0.6)
place(impact(), CLOUD, -10); place(whap(), CLOUD, -9); place(crash(1.2), CLOUD, -25)
for k, ts in enumerate(POWS):
    place([whap, bonk, whap, bonk][k](), ts, -11 - k, pan=(-0.4, 0.4, -0.35, 0.4)[k])
FIGHT = [lambda: bonk(rng.uniform(380, 800)), whap, boing, lambda: slide(500, 1500, 0.25), lambda: cuica([(0, 500), (0.1, 900), (0.24, 520)], 0.24), lambda: pop(900, 1500), lambda: slide(1400, 500, 0.22)]
ts, k = CLOUD + 0.3, 0
while ts < CUT["count"] - 0.2:                                              # the fight keeps rumbling behind the referee
    far = ts > LINE
    place(FIGHT[(k * 3 + k // 7) % 7](), ts, (-25 if far else -18) - (4 if ts > LI["write"] else 0) + rng.uniform(-2, 2), pan=rng.uniform(-0.7, 0.7)); ts += rng.uniform(0.1, 0.2); k += 1
place(fades(stampede(CUT["count"] - CLOUD), 0.1, 0.6), CLOUD, -23, duck=True)

# LIST: card up, whistle, BONK. Pencil out.
place(flick(), LI["card"], -13); place(ref_whistle(0.3), LI["card"] + 0.12, -20)
place(stft_whoosh(0.34, [(0, 700), (0.85, 2600), (1, 1800)], env_peak=0.85), LI["bonk"] - 0.3, -18); place(bonk(600), LI["bonk"], -7); place(whap(), LI["bonk"], -13); place(slide(700, 1900, 0.35), LI["bonk"] + 0.05, -22, pan=-0.3)
place(scribble(CUT["count"] - LI["write"] - 0.1), LI["write"], -17); place(paper_roll(CUT["count"] - LI["roll"]), LI["roll"], -17)
place(slide(420, 1300, CUT["count"] - LI["roll"] - 0.1, 0.01), LI["roll"] + 0.05, -27)

# COUNT: 43 little pops running up the scale, 8 bells, 2 slaps
SCALE = [0, 2, 4, 5, 7, 9, 11]
for i, ts in enumerate(CARDS):
    if i % 2 == 0:
        place(glock(60 + 12 * (i // 2 // 7) + SCALE[(i // 2) % 7], 0.3), ts, -26 + 0.1 * i, pan=rng.uniform(-0.5, 0.5))
    place(tick(i % 2 == 0), ts, -29, pan=rng.uniform(-0.5, 0.5))
place(stamp_slam(), CARDS[-1], -13); place(ding(1568), CARDS[-1], -20)
for i, ts in enumerate(COACH):
    place(glock((72, 74, 76, 77, 79, 81, 83, 84)[i], 0.5), ts, -20, pan=0.5 - i % 4 / 3); place(flick(), ts, -25)
for k, dt in enumerate((0, 0.09)):
    place(whap(), CO["slap"] + dt, -9, pan=(0.3, -0.3)[k]); place(bonk(720 - 120 * k), CO["slap"] + dt, -16, pan=(0.3, -0.3)[k])
place(ding(2093), CO["slap"] + 0.1, -17); place(gasp(), CO["slap"] + 0.16, -17); place(crash(0.9), CO["slap"], -28)

# EVEN: BANNED!, six balls drop, a flag droops, a pigeon objects
place(stamp_slam(), EVN["ban"], -7); place(band(impact(), None, 240), EVN["ban"], -17); place(pop(700, 1100), EVN["ban"] + 0.17, -22)
for i in range(6):
    s, h = EVN["ban"] + 0.03 + (0.41 if i < 3 else 0.41) + 0.01 * i, 0.48
    for k in range(3):
        if s < CUT["next"]: place(bounce(), s, -17 - 5 * k - (6 if s > EVN["line"] else 0), pan=(0.5, 0, -0.5)[i % 3]); s += h; h *= 0.8
place(coo(), EVN["line"] + 0.12, -20, pan=-0.45)
place(stft_whoosh(0.2, [(0, 900), (1, 2600)], env_peak=0.85), EVN["fine"] - 0.18, -21); place(whap(), EVN["fine"], -10); place(stamp_slam(), EVN["fine"] + 0.02, -13)
place(slide(900, 330, 0.36), EVN["fine"] + 0.06, -21, pan=0.3)
place(flick(), EVN["pig"], -15, pan=-0.45); place(coo(), EVN["pig"] + 0.05, -14, pan=-0.45)

# NEXT GAME: nothing. Wind. Crickets.
place(wind(END - NEXT), NEXT, -22, duck=True); place(crickets(END - NEXT - 0.1), NEXT + 0.05, -34)
for k in range(9):
    place(rustle(0.16), NEXT + 0.12 + 0.17 * k, -29 + (4 - abs(k - 5)) * 1.0, pan=0.8 - 0.2 * k)
place(stamp_slam(), NE["never"], -8)
place(coo(), NE["line"] + 0.55, -21, pan=-0.4); place(pop(600, 1000), NE["enough"], -18)
for i in range(7):
    place(pop(500 + 60 * i, 700 + 80 * i), NE["line"] + 0.12 + 0.06 * i, -25, pan=rng.uniform(-0.5, 0.5))

# END: hm? ... and here comes the first card again
for k in range(3):
    place(pop(600 + 200 * k, 1000 + 250 * k), EN["q"] + 0.12 * k + 0.02, -20, pan=(-0.4, 0.4, 0)[k])
place(scribble(0.35), EN["q"] + 0.12, -27); place(cuica([(0, 430), (0.2, 760), (0.3, 700)], 0.3), EN["q"] + 0.3, -23)
place(flick(), EN["card"], -13); place(stft_whoosh(DUR - EN["card"], [(0, 500), (1, 3200)], env_peak=0.95), EN["card"], -15); place(riser(DUR - EN["q"]), EN["q"], -27)

# music bed, ducked under the voice
mus = MUS * ramp([(0, 1), (DUR, 1)])
rel = np.exp(-1 / (0.35 * SR))
env = signal.lfilter([1 - rel], [1, -rel], np.abs(voice))
mus *= 1 - 0.55 * np.clip(env / (np.percentile(env, 95) + 1e-9), 0, 1)
place(mus / (np.max(np.abs(mus)) + 1e-9), 0, -13)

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
