"""Sound design + mix for the Pickles short -> build/mix.wav (48 kHz stereo).

Every sound is synthesized here (no samples), timed from build/events.json, which the 3D scene exports so sounds land on
the exact frames. The brass band tune was written for this video.
Usage: node render.mjs events && python make_audio.py
"""
import json
import numpy as np
import soundfile as sf
from scipy import signal
import pyloudnorm as pyln

SR = 48000
EV = E = json.load(open("build/events.json"))
E = {k: v for d in [EV] + [EV[g] for g in ("hk", "th", "cp", "fi", "su", "he", "en")] + [{q: w for q, w in EV["sn"].items()}] for k, v in d.items() if not isinstance(v, (dict, list))}
E["cup"], E["reveal"] = EV["hk"]["cup"], EV["en"]["reveal"]
TL = json.load(open("build/timeline.json"))
FRAMES = int(np.ceil(TL["duration"] * 30))
DUR = FRAMES / 30
N = int(DUR * SR)
CUT = dict(zip(EV["ids"], EV["cuts"]))
rng = np.random.default_rng(1966)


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


# --------------------------------------------------------------------------- effects new in this video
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


def choir(lines, tail=0.35):
    """A small group of men humming/singing 'ah'. lines: voices, each a list of (start, midi, length); notes glide into each other."""
    end = max(s + d for ln in lines for s, _, d in ln) + tail
    n = int(end * SR)
    t = T(n)
    out = np.zeros(n)
    for ln in lines:
        for _ in range(5):
            f = np.zeros(n) + midi(ln[0][1])
            a = np.zeros(n)
            for s, m, d in ln:
                i0, i1 = int(s * SR), int((s + d) * SR)
                f[i0:] = midi(m)
                e = np.minimum(1, np.arange(i1 - i0 + int(tail * SR)) / (0.06 * SR))
                r = np.ones(len(e)); q = int(tail * SR) if (s, m, d) == ln[-1] else int(0.05 * SR)
                r[i1 - i0:] = 0; r[i1 - i0:i1 - i0 + q] = np.linspace(1, 0, q)
                j = min(n, i0 + len(e)); a[i0:j] = np.maximum(a[i0:j], (e * r)[: j - i0])
            f = signal.filtfilt(*signal.butter(1, 14, fs=SR), f)
            f = f * rng.uniform(0.993, 1.007) * (1 + 0.006 * np.sin(2 * np.pi * rng.uniform(4.6, 5.8) * t + rng.uniform(0, 6)))
            out += signal.sawtooth(2 * np.pi * np.cumsum(f) / SR + rng.uniform(0, 6)) * a
    x = sum(g * band(out, v * 0.82, v * 1.2) for v, g in ((520, 1), (900, 0.6), (2500, 0.12)))
    x += 0.5 * band(out, 100, 420)
    for d, g in ((0.043, 0.3), (0.089, 0.22), (0.151, 0.16), (0.233, 0.1)):  # cold open air, a little echo
        i = int(d * SR); x[i:] += g * band(x[:-i], 200, 2500)
    return norm(x)


def shutter():
    """An old camera: clack, then the soft fump of flash powder."""
    out = np.zeros(int(0.7 * SR))
    put(out, stamp_slam(), 0, 0.5); put(out, tick(True), 0.012, 0.6); put(out, tick(False), 0.06, 0.5)
    t = T(int(0.6 * SR)); put(out, norm(band(noise(0.6), 150, 2500) * np.exp(-t / 0.09)), 0.02, 0.7)
    return norm(out)


def shimmer(sec=1.6):
    """A harp run up into a glowing chord, for the ball."""
    out = np.zeros(int(sec * SR))
    for k, n in enumerate((60, 64, 67, 72, 76, 79, 84, 88)):
        put(out, pluck(n, 0.7, 0.9), 0.028 * k, 0.5); put(out, glock(n + 12, 0.9), 0.028 * k, 0.22)
    return norm(out)


def bark(f0=430, small=False):
    """WOOF: a quick 'wu-uf', a buzzy throat through a mouth that snaps open and shut."""
    d = 0.17 if small else 0.24
    t = T(int(d * SR))
    u = t / d
    f = f0 * (0.75 + 0.75 * np.sin(np.pi * np.minimum(1, u * 1.15) ** 0.6)) * (1 + 0.02 * rng.standard_normal())
    s = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR) + 0.5 * signal.sawtooth(np.pi * np.cumsum(f) / SR) + 0.55 * noise(d)[: len(t)]
    a, b = band(s, 420, 900), band(s, 900, 1700)
    k = np.sin(np.pi * np.minimum(1, u * 1.1)) ** 0.7
    x = norm(a) * (1 - 0.4 * k) + norm(b) * k + 0.3 * norm(band(s, 2200, 4200)) * k + 0.5 * norm(band(s, 120, 420))
    x = np.tanh(2.2 * norm(x)) * np.minimum(1, t / 0.006) * np.minimum(1, (d - t) / (0.45 * d)) ** 1.5
    out = np.zeros(int(0.5 * SR)); out[: len(x)] = x
    for dl, g in ((0.031, 0.18), (0.067, 0.12), (0.12, 0.06)):
        i = int(dl * SR); out[i:] += g * out[:-i]
    return norm(out)


def sniff(up=True):
    d = 0.11
    t = T(int(d * SR))
    x = stft_whoosh(d, [(0, 1700 if up else 3000), (1, 3600 if up else 1500)], env_peak=0.45, width_oct=0.9)
    return norm(x + 0.25 * norm(band(noise(d), 500, 1100))[: len(x)] * np.sin(np.pi * np.linspace(0, 1, len(x))))


def pant(sec):
    out = np.zeros(int(sec * SR))
    s = 0.0
    k = 0
    while s < sec - 0.13:
        x = stft_whoosh(0.13, [(0, 1100 if k % 2 else 1700), (1, 800 if k % 2 else 2300)], env_peak=0.4, width_oct=1.0)
        put(out, x, s, 1 if k % 2 else 0.65); s += 0.15; k += 1
    return norm(out)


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


def snore():
    t = T(int(0.9 * SR))
    f = 62 + 14 * np.sin(np.pi * t / 0.9)
    x = band(signal.sawtooth(2 * np.pi * np.cumsum(f) / SR), 150, 900) * np.sin(np.pi * t / 0.9) ** 1.5
    return norm(x + 0.25 * norm(band(noise(0.9), 400, 1800))[: len(t)] * np.sin(np.pi * t / 0.9) ** 2)


def can(f=None):
    """An empty-ish tin landing on other tins."""
    t = T(int(0.22 * SR))
    f = f or rng.uniform(900, 1500)
    x = sum(a * np.sin(2 * np.pi * f * m * t + rng.uniform(0, 6)) * np.exp(-t / d) for a, m, d in ((1, 1, 0.05), (0.8, 1.62, 0.04), (0.6, 2.41, 0.03), (0.5, 3.77, 0.018)))
    return norm(x + 0.7 * norm(band(noise(0.22), 300, 4000)[: len(t)] * np.exp(-t / 0.007)))


def snap():
    """A clapperboard: CLACK."""
    out = np.zeros(int(0.45 * SR))
    t = T(int(0.3 * SR))
    put(out, norm(band(noise(0.3), 700, 6000)[: len(t)] * np.exp(-t / 0.012) + 0.6 * np.sin(2 * np.pi * 820 * t) * np.exp(-t / 0.018)), 0, 1)
    for d, g in ((0.03, 0.25), (0.07, 0.16), (0.13, 0.08)):
        put(out, band(out[: int(0.2 * SR)].copy(), 400, 3000), d, g)
    return norm(out)


def boing():
    t = T(int(0.5 * SR))
    f = 210 + 240 * t / 0.5 + 60 * np.sin(2 * np.pi * 17 * t) * np.exp(-t / 0.2)
    return norm((np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.4 * np.sin(4 * np.pi * np.cumsum(f) / SR)) * np.exp(-t / 0.16) * np.minimum(1, t / 0.004))


def drumroll(sec, a=0.35):
    out = np.zeros(int(sec * SR))
    s = 0.0
    while s < sec - 0.04:
        t = T(int(0.09 * SR))
        put(out, band(noise(0.09), 250, 6500)[: len(t)] * np.exp(-t / 0.022) + 0.5 * np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.02), s, (a + (1 - a) * (s / sec) ** 1.5) * rng.uniform(0.8, 1)); s += 0.047
    return norm(out)


def clapping(sec, people=26):
    out = np.zeros(int(sec * SR))
    for _ in range(people):
        s, p, f = rng.uniform(0, 0.25), rng.uniform(0.19, 0.27), rng.uniform(900, 1700)
        while s < sec - 0.05:
            t = T(int(0.035 * SR)); put(out, band(noise(0.035), f * 0.7, f * 2)[: len(t)] * np.exp(-t / 0.006), s, rng.uniform(0.3, 1)); s += p * rng.uniform(0.92, 1.08)
    return norm(out)


# --------------------------------------------------------------------------- music: a cheeky 1960s brass band, written for this video (all in C)
MUS = np.zeros(N)
_kt = T(int(0.35 * SR))
KICKM = np.sin(2 * np.pi * np.cumsum(48 + 100 * np.exp(-_kt / 0.017)) / SR) * np.exp(-_kt / 0.12)
_st = T(int(0.16 * SR))
SNARE = norm(band(noise(0.16), 900, 7000)[: len(_st)] * np.exp(-_st / 0.035) + 0.5 * np.sin(2 * np.pi * 200 * _st) * np.exp(-_st / 0.03))
HAT = norm(band(noise(0.05), 7000, 14000) * np.exp(-T(int(0.05 * SR)) / 0.012))
TRI = dict(C=(48, (64, 67, 72)), G=(43, (62, 67, 71)), F=(41, (65, 69, 72)), Am=(45, (64, 69, 72)))


def trumpet(n, dur):
    t = T(int(dur * SR))
    f = midi(n) * (1 - 0.03 * np.exp(-t / 0.012)) * (1 + 0.004 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / 0.25))
    s = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR)
    x = norm(band(s, 300, 1900)) + 0.4 * norm(band(s, 1900, 4500)) * np.exp(-t / 0.09)
    return norm(x * np.minimum(1, t / 0.01) * (0.55 + 0.45 * np.exp(-t / 0.12)) * np.minimum(1, (dur - t) / 0.04))


def march(mel, t0, q, chords, full=1.0):
    """mel: (midi, beats); chords: one per 2 beats. Trumpets on the tune, oom-pah underneath."""
    s = t0
    for n, d in mel:
        if n:
            wput(MUS, trumpet(n, max(0.09, d * q * 0.92)), s, 0.3); wput(MUS, trumpet(n - 12, max(0.09, d * q * 0.9)), s, 0.13); wput(MUS, glock(n + 12, 0.7), s, 0.07)
        s += d * q
    for b in range(int(round(sum(d for _, d in mel)))):
        bass, ch = TRI[chords[b // 2]]
        ts = t0 + b * q
        wput(MUS, tuba(bass - (0 if b % 2 == 0 else 5), 0.26), ts, 0.4); wput(MUS, KICKM, ts, 0.45 * full)
        wput(MUS, brass(ch, 0.16), ts + q / 2, 0.15); wput(MUS, SNARE, ts + q / 2, 0.17 * full)
        for h in range(4):
            wput(MUS, HAT, ts + h * q / 4, 0.05 if h % 2 else 0.08)


Q = CUT["theft"] / 4                                           # four big beats fill the hook exactly
march([(67, 0.25), (67, 0.25), (72, 0.5), (76, 0.5), (79, 0.75), (76, 0.25), (81, 0.5), (79, 0.5), (77, 0.25), (74, 0.25)], 0.0, Q, ["C", "G"])
# THE THEFT: tiptoe, tiptoe
QS = 0.27
for k, n in enumerate((45, 0, 52, 0, 44, 0, 52, 0, 43, 0, 52, 0)):
    ts = CUT["theft"] + 0.04 + k * QS
    if n and ts < E["gone"] - 0.1:
        put(MUS, pluck(n, 0.5, 0.35), ts, 0.62); put(MUS, tuba(n, 0.16), ts, 0.16)
for k, n in enumerate((0, 69, 0, 72, 71, 0, 68, 0, 67, 71, 74, 0)):
    ts = CUT["theft"] + 0.04 + k * QS
    if n and ts < E["gone"] - 0.1:
        put(MUS, pluck(n, 0.4, 0.8), ts, 0.38); put(MUS, HAT, ts + QS / 2, 0.06)
for k, n in enumerate((67, 66, 65, 64)):                        # wah, wah, wah, waaah
    d = 0.2 if k < 3 else 0.42
    put(MUS, trumpet(n - 7, d) * (1 + 0.5 * np.sin(2 * np.pi * 6 * T(int(d * SR)))), E["gone"] + 0.06 + 0.22 * k, 0.24)
# THE POLICE: a plodding bassoon-ish waddle
QP = 0.3
for k in range(10):
    n = (45, 52, 48, 52, 47, 52, 44, 52, 45, 52)[k]
    put(MUS, tuba(n, 0.2), CUT["cops"] + 0.04 + k * QP, 0.42); put(MUS, pluck((69, 72, 0, 76, 74, 0, 71, 68, 69, 0)[k] or 57, 0.35, 0.6), CUT["cops"] + 0.04 + (k + 0.5) * QP, 0.24); put(MUS, HAT, CUT["cops"] + 0.04 + (k + 0.5) * QP, 0.07)
# A WALK WITH PICKLES: a happy whistle of a tune, then it goes quiet to sniff
QW = 0.27
s = CUT["sniff"] + 0.02
for n, d in ((79, 1), (76, 0.5), (77, 0.5), (79, 1), (84, 1), (81, 0.5), (83, 0.5), (84, 1), (79, 1)):
    put(MUS, glock(n + 12, 0.7), s, 0.16); put(MUS, pluck(n, 0.4, 0.9), s, 0.36); s += d * QW
for b in range(7):
    bass, ch = TRI[("C", "C", "F", "G")[b // 2]]
    put(MUS, tuba(bass, 0.2), CUT["sniff"] + 0.02 + b * QW, 0.34); put(MUS, brass(ch, 0.12), CUT["sniff"] + 0.02 + (b + 0.5) * QW, 0.08); put(MUS, HAT, CUT["sniff"] + 0.02 + (b + 0.5) * QW, 0.08)
for k, n in enumerate((60, 61, 62, 63, 64, 65)):
    put(MUS, pluck(n, 0.35, 0.6), E["sniff"] + 0.06 + 0.25 * k, 0.32)
# THE REVEAL: gold!
for n in (48, 55, 60, 64, 67, 72, 76):
    put(MUS, pluck(n, 0.9, 0.9), E["show"], 0.2)
for k, (n, dt, d) in enumerate(((72, 0, 0.12), (76, 0.13, 0.12), (79, 0.26, 0.12), (84, 0.39, 0.95))):
    put(MUS, trumpet(n, d), E["show"] + dt, 0.3); put(MUS, trumpet(n - 5 if n > 72 else 67, d), E["show"] + dt, 0.15)
put(MUS, brass((60, 64, 67, 72), 0.5), E["show"] + 0.39, 0.2); put(MUS, KICKM, E["show"], 0.6); put(MUS, KICKM, E["show"] + 0.39, 0.6); put(MUS, SNARE, E["show"] + 0.39, 0.3)
# UNDER SUSPICION: detective music
for dt, n in ((0.02, 45), (0.32, 45), (0.62, 51), (1.02, 45), (1.32, 45), (1.62, 50)):
    put(MUS, tuba(n, 0.28), CUT["sus"] + dt, 0.42); put(MUS, pluck(n + 12, 0.4, 0.5), CUT["sus"] + dt, 0.36); put(MUS, HAT, CUT["sus"] + dt + 0.15, 0.09)
# HERO: the whole band, then England's win keeps it going
QH = (CUT["end"] - CUT["hero"]) / 12
TUNE = [(67, 0.5), (72, 0.5), (76, 0.75), (74, 0.25), (72, 0.5), (76, 0.5), (79, 1), (81, 0.5), (79, 0.5), (77, 0.5), (76, 0.5), (74, 1), (67, 1), (67, 0.5), (72, 0.5), (76, 0.75), (77, 0.25), (79, 0.5), (81, 0.25), (83, 0.25), (84, 1)]
march(TUNE, CUT["hero"] + 0.01, QH, ["C", "C", "F", "G", "C", "G"])
QE = (E["party"] - CUT["end"]) / 4
march([(84, 0.75), (79, 0.25), (76, 0.5), (79, 0.5), (81, 0.5), (83, 0.5), (84, 1)], CUT["end"] + 0.01, QE, ["F", "C"])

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



BUSY = [(0, 1), (CUT["theft"] - 0.03, 1), (CUT["theft"], 0), (CUT["hero"], 0), (E["medal"] - 0.1, 0), (CUT["end"], 0), (CUT["end"] + 0.15, 1.3), (E["party"] - 0.02, 1.3), (E["party"], 0.25), (E["reveal"] - 0.02, 0.2), (E["reveal"] + 0.1, 1.2), (DUR, 1)]
place(looped(lambda s: crowd(s, 0.25)) * ramp(BUSY), 0, -17, duck=True)
for c in ("theft", "cops", "sniff", "sus", "end"):
    place(stft_whoosh(0.36, [(0, 600), (0.7, 2800), (1, 1300)], env_peak=0.75), CUT[c] - 0.27, -25)
for c in ("mag", "hats", "medal", "movie", "food"):
    place(stft_whoosh(0.28, [(0, 700), (0.7, 3000), (1, 1500)], env_peak=0.75), E[c] - 0.2, -27)

# HOOK: the party is already going, and the guest of honour says hello
place(clapping(1.7), 0.02, -25, duck=True)
place(bark(500, True), 0.0, -9, pan=0.15)
place(sparkle(1.0), E["cup"] - 0.1, -27); place(shimmer(1.2), E["cup"] - 0.05, -20, duck=True)

# THEFT: 1966 stamps down, a guard snores, up go the hands... poof, gone
place(stamp_slam(), CUT["theft"] + 0.12, -11)
place(snore(), 2.72, -17, pan=-0.45); place(snore(), 3.85, -19, pan=-0.45)
place(pop(500, 900), E["peek"] + 0.05, -21)
place(stft_whoosh(0.3, [(0, 500), (0.8, 2400), (1, 1500)], env_peak=0.8), E["grab"] - 0.05, -19)
place(ding(2093), E["grab"] + 0.12, -25)
place(pop(1100, 380), E["gone"] - 0.02, -13)
place(gasp(), E["gone"] + 0.08, -14)
place(stamp_slam(), E["stamp"], -8); place(band(impact(), None, 240), E["stamp"], -17)

# POLICE: paper note, giant eye, hats up, nothing
place(rustle(0.4), E["note"] - 0.22, -15)
for k in range(5):
    place(pop(520 + 70 * k, 760 + 90 * k), E["note"] + 0.04 + 0.07 * k, -25)
place(boing(), E["mag"] + 0.02, -15)
for k in range(3):
    place(pop(900 + 120 * k, 500 + 60 * k), E["hats"] + 0.05 + 0.05 * k, -18, pan=(-0.4, 0, 0.4)[k])
place(pop(700, 350), E["any"] + 0.02, -19)

# SNIFF: little paws, sniff sniff sniff... WOOF!
place(stamp_slam(), E["days"], -15)
for k in range(11):
    place(tick(k % 2 == 0), CUT["sniff"] + 0.12 + 0.165 * k, -30 + (k % 2), pan=0.1 * (-1) ** k)
place(pant(0.8), CUT["sniff"] + 0.7, -27, pan=0.2, duck=True)
place(pop(700, 1250), E["name"] + 0.02, -18)
for k, dt in enumerate((0.02, 0.17, 0.32, 0.62, 0.77, 0.92, 1.17, 1.32)):
    place(sniff(k % 2 == 0), E["sniff"] + dt, -17, pan=0.15)
place(bark(450), E["woof"], -3.5); place(bark(500, True), E["woof"] + 0.27, -6)

# FIND: rip, rip, glow... GOLD
place(rustle(0.5), CUT["find"] + 0.1, -21)
place(rip(E["show"] - E["rip"] - 0.05), E["rip"], -15, pan=0.1)
place(riser(E["show"] - CUT["find"] - 0.3), CUT["find"] + 0.3, -25, duck=True)
place(drumroll(0.55), E["show"] - 0.57, -21)
place(choir([[(0, 60, 1.0)], [(0, 64, 1.0)], [(0, 67, 1.0)], [(0, 72, 1.0)]], tail=0.4), E["show"], -17, duck=True)
place(shimmer(), E["show"] - 0.03, -16, duck=True); place(crash(1.6), E["show"] + 0.02, -26); place(sparkle(1.4), E["show"], -28)
place(bark(520, True), E["show"] + 0.5, -15, pan=-0.35)

# SUSPECT: police photos
place(shutter(), E["f1"], -11); place(shutter(), E["side"], -12)
place(pop(500, 1100), E["own"] + 0.03, -17, pan=-0.3)
place(ding(1318), E["ok"], -24)

# HERO, MEDAL, MOVIE STAR, FREE FOOD
place(stft_whoosh(0.5, [(0, 500), (0.6, 2000), (1, 700)], env_peak=0.6), CUT["hero"] + 0.05, -20)
place(stamp_slam(), E["ahero"], -11); place(crash(1.2), E["ahero"], -27); place(roar(1.6, attack=0.08, decay=0.6), E["ahero"], -20, duck=True)
place(bark(480, True), E["ahero"] + 0.42, -14, pan=0.2)
place(ding(1760), E["clink"], -14); place(ding(2637), E["clink"] + 0.05, -19); place(sparkle(0.5), E["clink"], -28)
place(snap(), E["snap"], -9)
place(pop(900, 1500), E["snap"] + 0.2, -20)
for k in range(24):
    place(can(), E["food"] + 0.08 + 0.036 * k + rng.uniform(0, 0.012), -23 + rng.uniform(-2, 2), pan=rng.uniform(-0.6, 0.6))
place(thud(), E["top"], -13); place(can(1000), E["top"] + 0.02, -17); place(bark(500, True), E["top"] + 0.36, -13)

# ENGLAND WIN, and a certain somebody behind the menu
place(roar(2.0, attack=0.06, decay=0.9), CUT["end"], -18, duck=True); place(stamp_slam(), E["england"], -12)
for k, (f, v) in enumerate(((210, (730, 1150, 2600)), (165, (600, 950, 2400)))):
    place(shout(f, 0.6, v), CUT["end"] + 0.1 + 0.12 * k, -28, pan=(-0.6, 0.6)[k], duck=True)
place(drumroll(E["reveal"] - E["party"] - 0.06, 0.25), E["party"] + 0.04, -21)
place(sniff(), E["who"] + 0.12, -20); place(sniff(False), E["who"] + 0.26, -21)
place(stft_whoosh(0.4, [(0, 600), (0.4, 2500), (1, 900)], env_peak=0.4), E["reveal"] - 0.06, -16)
place(crash(1.0), E["reveal"] + 0.02, -25); place(stamp_slam(), E["reveal"] + 0.01, -17)
place(bark(470), E["reveal"] - 0.14, -12, pan=0.15)
place(clapping(DUR - E["reveal"]), E["reveal"], -24, duck=True)

# the last two beats run back into the first bar of the video
QL = (DUR - E["reveal"]) / 2
for k, n in enumerate((67, 71, 74, 77)):
    wput(MUS, trumpet(n, QL * 0.42), E["reveal"] + 0.5 * k * QL, 0.27); wput(MUS, SNARE, E["reveal"] + 0.5 * k * QL, 0.14 + 0.03 * k)
wput(MUS, KICKM, E["reveal"], 0.55); wput(MUS, KICKM, E["reveal"] + QL, 0.45); wput(MUS, brass(TRI["G"][1], 0.3), E["reveal"], 0.2); wput(MUS, tuba(43, 0.3), E["reveal"], 0.4); wput(MUS, tuba(43, 0.3), E["reveal"] + QL, 0.4)

# music bed, ducked under the voice
mus = MUS * ramp([(0, 1), (E["sniff"] - 0.05, 1), (DUR, 1)])
rel = np.exp(-1 / (0.35 * SR))
env = signal.lfilter([1 - rel], [1, -rel], np.abs(voice))
mus *= 1 - 0.55 * np.clip(env / (np.percentile(env, 95) + 1e-9), 0, 1)
place(mus / (np.max(np.abs(mus)) + 1e-9), 0, -15)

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
