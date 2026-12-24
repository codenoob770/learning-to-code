"""Sound design + mix for the Christmas truce short -> build/mix.wav (48 kHz stereo).

Every sound is synthesized here (no samples), timed from build/events.json, which the 3D scene exports so sounds land on
the exact frames. The tunes are old and free to use: Jingle Bells (1857), Silent Night (1818) and Deck the Halls (16th century).
Usage: node render.mjs events && python make_audio.py
"""
import json
import numpy as np
import soundfile as sf
from scipy import signal
import pyloudnorm as pyln

SR = 48000
EV = E = json.load(open("build/events.json"))
TL = json.load(open("build/timeline.json"))
FRAMES = int(np.ceil(TL["duration"] * 30))
DUR = FRAMES / 30
N = int(DUR * SR)
CUT = dict(zip(EV["ids"], EV["cuts"]))
rng = np.random.default_rng(1914)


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


def wind(sec):
    """Cold wind: noise through a slowly wandering resonance."""
    n = int(sec * SR)
    pts = int(sec * 1.3) + 2
    fr = np.interp(np.linspace(0, pts - 1, 200), np.arange(pts), rng.uniform(280, 900, pts))
    x = stft_whoosh(sec, [(i / 199, f) for i, f in enumerate(fr)], env_peak=0.5, width_oct=0.7)
    e = np.sin(np.pi * np.linspace(0, 1, len(x)))
    x = x / (np.where(e < 0.2, 0.2, e))
    x = np.pad(x, (0, max(0, n - len(x))))[:n]
    return norm(x + 0.25 * norm(band(pink(sec), 120, 500))[:n])


def sleigh(g=1.0):
    """One shake of a strap of sleigh bells."""
    t = T(int(0.22 * SR))
    x = sum(rng.uniform(0.4, 1) * np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * np.exp(-t / rng.uniform(0.025, 0.075)) for f in rng.uniform(4200, 10500, 16))
    return g * norm(x + 0.8 * band(noise(0.22), 6000, 13000) * np.exp(-t / 0.02))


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


def sneeze():
    """ah... ah... CHOO! (the CHOO lands at 0.5 s)"""
    out = np.zeros(int(1.1 * SR))
    for s, g in ((0.0, 0.25), (0.24, 0.35)):
        put(out, shout(210 + 60 * (s > 0), 0.17, (760, 1300, 2700), 0.3), s, g)
    t = T(int(0.5 * SR))
    ch = band(noise(0.5), 1500, 8000) * np.exp(-t / 0.07) * np.minimum(1, t / 0.004)
    put(out, norm(ch), 0.5, 0.8)
    put(out, shout(240, 0.32, (420, 900, 2300), -0.35), 0.535, 0.75)
    return norm(out)


def chatter(sec):
    """Teeth chattering in the cold."""
    out = np.zeros(int(sec * SR))
    s = 0.0
    while s < sec - 0.05:
        t = T(int(0.03 * SR))
        put(out, (np.sin(2 * np.pi * rng.uniform(1700, 2300) * t) + 0.5 * noise(0.03)[: len(t)]) * np.exp(-t / 0.004), s, rng.uniform(0.6, 1))
        s += rng.uniform(0.055, 0.075) if rng.random() > 0.08 else 0.16
    return norm(out)


def snip():
    out = np.zeros(int(0.2 * SR))
    for s, f in ((0, 5200), (0.055, 6800)):
        t = T(int(0.1 * SR))
        put(out, band(noise(0.1), 2500, 11000)[: len(t)] * np.exp(-t / 0.009) + 0.4 * np.sin(2 * np.pi * f * t) * np.exp(-t / 0.02), s, 1)
    return norm(out)


def scratch():
    """A record needle dragged off the record."""
    t = T(int(0.42 * SR))
    f = 300 + 1500 * np.abs(np.sin(2 * np.pi * 3.4 * t)) ** 1.4
    x = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR) * 0.4 + band(noise(0.42), 700, 5000)[: len(t)] * (0.4 + np.abs(np.sin(2 * np.pi * 3.4 * t)))
    return norm(band(x, 400, 6000) * np.minimum(1, t / 0.005) * np.minimum(1, (0.42 - t) / 0.1))


def steam(sec):
    """A kettle about to blow, for the general's ears."""
    t = T(int(sec * SR))
    f = 1500 + 900 * np.minimum(1, t / (0.6 * sec))
    x = 0.5 * np.sin(2 * np.pi * np.cumsum(f * (1 + 0.01 * np.sin(2 * np.pi * 21 * t))) / SR) + 0.8 * norm(band(noise(sec), 2500, 9000))[: len(t)]
    return norm(x * np.minimum(1, t / 0.12) * np.minimum(1, (sec - t) / 0.05))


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


# --------------------------------------------------------------------------- music (all in C, so every part fits the next)
MEL = dict(C=72, D=74, E=76, F=77, G=79, A=81, B=71)
JB1 = [("E", 1), ("E", 1), ("E", 2), ("E", 1), ("E", 1), ("E", 2), ("E", 1), ("G", 1), ("C", 1.5), ("D", 0.5), ("E", 4)]          # jingle bells, jingle bells, jingle all the way
JB2 = [("F", 1), ("F", 1), ("F", 1.5), ("F", 0.5), ("F", 1), ("E", 1), ("E", 1), ("E", 0.5), ("E", 0.5), ("G", 1), ("G", 1), ("F", 1), ("D", 1), ("C", 4)]  # oh what fun it is to ride ... open sleigh
DECK = [("G", 1.5), ("F", 0.5), ("E", 1), ("D", 1), ("C", 1), ("D", 1), ("E", 1), ("C", 1), ("D", 0.5), ("E", 0.5), ("F", 0.5), ("D", 0.5), ("E", 1.5), ("D", 0.5), ("C", 1), ("B", 1), ("C", 1)]
CH = dict(C=(48, (60, 64, 67)), G=(43, (59, 62, 67)), F=(41, (60, 65, 69)), Am=(45, (60, 64, 69)))
MUS = np.zeros(N)
_kt = T(int(0.35 * SR))
KICKM = np.sin(2 * np.pi * np.cumsum(48 + 100 * np.exp(-_kt / 0.017)) / SR) * np.exp(-_kt / 0.12)
_ct = T(int(0.2 * SR))
CLAP = sum(band(noise(0.2), 900, 5000) * np.exp(-np.maximum(0, _ct - d) / 0.03) * (_ct >= d) for d in (0, 0.011, 0.022))


def sing(mel, t0, q, chords, full=1.0):
    """A cheerful little band: glockenspiel + plucked strings on the tune, oom-pah tuba, brass, sleigh bells and drums."""
    s = t0
    for name, d in mel:
        n = MEL[name]
        wput(MUS, glock(n + 12, 0.9), s, 0.2); wput(MUS, pluck(n, 0.5, 0.9), s, 0.3); wput(MUS, pluck(n - 12, 0.5, 0.6), s, 0.2)
        s += d * q
    for b in range(int(round(sum(d for _, d in mel)))):
        bass, ch = CH[chords[b // 2]]
        ts = t0 + b * q
        if b % 2 == 0:
            wput(MUS, tuba(bass - (0 if b % 4 == 0 else 5), 0.3), ts, 0.34); wput(MUS, KICKM, ts, 0.5 * full)
        else:
            wput(MUS, brass(ch, 0.24), ts, 0.13); wput(MUS, CLAP, ts, 0.16 * full)
        wput(MUS, sleigh(), ts, 0.16); wput(MUS, sleigh(), ts + q / 2, 0.07)


Q = CUT["war"] / 16                                    # 16 beats fill the hook exactly
sing(JB1, 0.0, Q, ["C", "C", "C", "C", "C", "C", "C", "C"])
Q2 = 0.262
sing(JB2, CUT["game"] + 0.02, Q2, ["F", "F", "C", "C", "G", "G", "C", "C"])
for k, (n, f) in enumerate(((67, 1), (67, 1), (71, 1), (74, 1))):  # the last beats run back into the first bar of the video
    wput(MUS, pluck(n, 0.4, 0.9), DUR - (4 - k) * Q, 0.3); wput(MUS, glock(n + 12, 0.6), DUR - (4 - k) * Q, 0.16); wput(MUS, sleigh(), DUR - (4 - k) * Q, 0.2); wput(MUS, sleigh(), DUR - (3.5 - k) * Q, 0.12)
    wput(MUS, CLAP, DUR - (4 - k) * Q, 0.06 + 0.04 * k)

# the trenches: one low, lonely chord
t = T(int(5.9 * SR))
pad = sum(np.sin(2 * np.pi * midi(n) * d * t + n) for n in (36, 43, 48, 51, 55) for d in (0.998, 1.002)) + 0.25 * sum(signal.sawtooth(2 * np.pi * midi(n) * t) for n in (48, 51, 55))
put(MUS, norm(band(pad, 60, 900)) * np.minimum(1, t / 0.7) * np.minimum(1, (5.9 - t) / 1.0), CUT["war"], 0.2)
for k, n in enumerate((75, 74, 72, 67)):
    put(MUS, pluck(n - 12, 1.0, 0.3), CUT["war"] + 0.3 + 1.15 * k, 0.22)
# Christmas Eve: every little tree gets its own note
for k, (dt, n) in enumerate(((0.02, 72), (0.22, 76), (0.44, 79), (0.82, 84), (1.07, 88), (1.17, 91))):
    put(MUS, glock(n, 1.4), E["trees"] + dt, 0.3)
put(MUS, glock(84, 1.6), CUT["eve"] + 0.35, 0.16); put(MUS, glock(91, 1.6), CUT["eve"] + 0.62, 0.12)
for k in range(8):
    put(MUS, glock((84, 86, 88, 91)[k % 4] + 12 * (k > 3), 0.8), CUT["eve"] + 0.62 + 0.06 * k, 0.05)
# morning: Deck the Halls on a music box and plucked strings, ending on TA-DA
QM = 0.3
s = E["tada"] - 14 * QM
for name, d in DECK:
    n = MEL[name]
    put(MUS, glock(n + 12, 0.8), s, 0.17); put(MUS, pluck(n, 0.45, 0.8), s, 0.3)
    s += d * QM
for b, c in enumerate(["C", "C", "C", "C", "G", "C", "G"]):
    ts = E["tada"] - 14 * QM + 2 * b * QM
    put(MUS, pluck(CH[c][0], 0.5, 0.4), ts, 0.42)
    for n in CH[c][1]:
        put(MUS, pluck(n, 0.35, 0.5), ts + QM, 0.13)
    put(MUS, sleigh(), ts + QM, 0.08)
for n in (48, 60, 64, 67, 72, 76):
    put(MUS, pluck(n, 0.9, 0.9), E["tada"], 0.24)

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


# the cold wind is always there, loudest in the trenches
place(looped(wind) * ramp([(0, 0.25), (CUT["war"] - 0.02, 0.25), (CUT["war"] + 0.2, 1), (CUT["eve"], 0.8), (CUT["eve"] + 0.5, 0.45), (CUT["morn"], 0.4), (CUT["end"] - 0.02, 0.3), (CUT["end"], 0), (E["photo"], 0), (DUR, 0.25)]), 0, -19, duck=True)
for c in ("war", "game"):
    place(stft_whoosh(0.4, [(0, 500), (0.7, 2600), (1, 1300)], env_peak=0.75), CUT[c] - 0.3, -24)
for c in ("shake", "swap", "cut", "hats"):
    place(stft_whoosh(0.3, [(0, 700), (0.7, 3000), (1, 1500)], env_peak=0.75), E[c] - 0.22, -28)

# HOOK: a big kick, the ball whooshes past your ear, the goalie dives... goal, and everybody goes wild
place(looped(lambda s: crowd(s, 0.2)) * ramp([(0, 0.8), (E["save"], 0.8), (E["party"] - 0.3, 1.6), (CUT["war"] - 0.02, 1.8), (CUT["war"], 0), (CUT["morn"], 0), (CUT["morn"] + 0.5, 0.35), (CUT["ball"], 0.4), (E["up"], 0.4), (E["up"] + 0.25, 1.4), (CUT["game"], 1.3), (CUT["end"] - 0.02, 1.3), (CUT["end"], 0), (E["zoom"], 0), (DUR, 0.8)]), 0, -27, duck=True)
place(kick(), 0.2, -7)
place(band(impact(), None, 260), 0.2, -17)
place(stft_whoosh(0.9, [(0, 400), (0.72, 1900), (1, 420)], env_peak=0.8, width_oct=1.2, doppler=True), 0.36, -13, pan=-0.2, duck=True)
for k in range(5):
    place(thud(), 0.45 + 0.24 * k, -25, pan=0.2 * (-1) ** k)
place(kick(), E["save"] - 0.02, -17, pan=0.2)
place(gasp(), E["save"] + 0.55, -22)
place(thud(), E["party"] - 0.42, -11, pan=-0.2)
place(stft_whoosh(0.6, [(0, 700), (0.6, 1700), (1, 600)], env_peak=0.6), E["save"] + 0.55, -21, pan=-0.2, duck=True)
place(ding(1568), E["party"] - 0.37, -20)
place(roar(2.2, attack=0.1, decay=1.0), E["party"] - 0.35, -14, duck=True)
for k, (f, v) in enumerate(((210, (730, 1150, 2600)), (165, (600, 950, 2400)), (245, (780, 1250, 2700)))):
    place(shout(f, 0.6, v), E["party"] + 0.02 + 0.12 * k, -27, pan=(-0.6, 0.6, -0.2)[k], duck=True)
place(pop(700, 1200), E["party"] + 0.12, -20)

# WAR: 1914 slams down, the cold bites, a sneeze flies over to the other side
place(stamp_slam(), CUT["war"] + 0.13, -9)
place(band(impact(), None, 240), CUT["war"] + 0.05, -16)
place(pop(500, 800), E["two"] + 0.02, -21, pan=0.3); place(pop(600, 950), E["two"] + 0.12, -21, pan=-0.3)
place(chatter(1.25), E["cold"] + 0.08, -23, pan=0.15)
for k in range(5):
    place(thud(), E["cold"] + 0.12 + 0.225 * k, -21, pan=-0.3)
place(sneeze(), E["achoo"] - 0.5, -10, pan=0.1)
place(stft_whoosh(0.4, [(0, 700), (0.5, 2600), (1, 900)], env_peak=0.5), E["reply"] - 0.2, -22)
place(pop(900, 1500), E["reply"] + 0.1, -16)
place(ding(1318), E["reply"] + 0.12, -23); place(ding(1760), E["reply"] + 0.24, -25)

# CHRISTMAS EVE: lights far away, "?!", trees, and the song (first one side, then the other)
place(pop(600, 1300), 10.8, -20, pan=-0.2)
for k, dt in enumerate((0.02, 0.22, 0.44, 0.82, 1.07)):
    place(pop(500 + 90 * k, 950 + 120 * k), E["trees"] + dt, -21, pan=(-0.3, 0.2, 0, 0.3, 0.1)[k])
place(sparkle(1.4), E["trees"] + 0.3, -32)
e1, e2 = 0.165, 0.17
place(choir([[(0, 55, 3 * e1), (3 * e1, 57, e1), (4 * e1, 55, 2 * e1), (6 * e1, 52, 0.55)], [(0, 48, 3 * e1), (3 * e1, 48, e1), (4 * e1, 48, 2 * e1), (6 * e1, 48, 0.55)]]), E["tune"] - 0.2, -15, pan=-0.25, duck=True)
place(choir([[(0, 67, 3 * e2), (3 * e2, 69, e2), (4 * e2, 67, 2 * e2), (6 * e2, 64, 0.85)], [(0, 60, 3 * e2), (3 * e2, 60, e2), (4 * e2, 60, 2 * e2), (6 * e2, 60, 0.85)], [(0, 52, 3 * e2), (3 * e2, 53, e2), (4 * e2, 52, 2 * e2), (6 * e2, 48, 0.85)]]), CUT["back"] + 0.42, -13, pan=0.2, duck=True)

# MORNING: climbing out, a handshake, flying hats, a haircut
for k, dt in enumerate((0.25, 0.42, 0.62)):
    place(thud(), E["climb"] + dt - 0.1, -17 - k, pan=(0, -0.3, 0.3)[k])
for k in range(4):
    place(pop(300 + 60 * (k % 2), 200), E["shake"] + 0.12 + 0.185 * k, -23)
place(ding(1568), E["shake"] + 0.1, -26)
place(stft_whoosh(0.46, [(0, 500), (0.5, 1900), (1, 800)], env_peak=0.5), E["toss"] - 0.02, -17)
place(pop(900, 500), E["toss"] + 0.42, -15, pan=-0.3); place(pop(1000, 560), E["toss"] + 0.45, -16, pan=0.3)
for k in range(9):
    place(snip(), E["cut"] + 0.1 + 0.145 * k, -20 + 1.5 * (k % 2), pan=-0.2)
place(crash(1.2), E["tada"], -26); place(sparkle(0.6), E["tada"], -28); place(ding(2093), E["tada"], -21)

# THE BALL: everyone holds their breath, then it glows
place(riser(1.0), E["up"] - 1.0, -27, duck=True)
place(gasp(), E["up"] - 0.1, -20)
place(shimmer(), E["up"] - 0.02, -13, duck=True)
place(choir([[(0, 60, 0.6)], [(0, 64, 0.6)], [(0, 67, 0.6)], [(0, 72, 0.6)]], tail=0.3), E["up"] + 0.05, -21, duck=True)

# THE GAME: two hundred people chasing one ball
place(kick(), CUT["game"] + 0.03, -13)
place(stft_whoosh(1.1, [(0, 400), (0.5, 1500), (1, 700)], env_peak=0.45, width_oct=1.3), CUT["game"] + 0.1, -20, duck=True)
for k in range(26):
    place(thud(), CUT["game"] + 0.06 + 0.07 * k + rng.uniform(0, 0.03), -27 - 0.15 * k, pan=rng.uniform(-0.7, 0.7))
place(stamp_slam(), E["many"], -9); place(band(impact(), None, 240), E["many"], -18)
place(pop(900, 1400), E["many"] + 0.27, -19)
place(shout(220, 0.32, (560, 900, 2400), 0.2), E["ref"] + 0.05, -17, pan=-0.4, duck=True)
place(shout(170, 0.4, (560, 900, 2400), -0.15), E["ref"] + 0.2, -17, pan=0.4, duck=True)
place(pop(700, 1200), E["ref"] + 0.05, -20, pan=-0.4); place(pop(600, 1000), E["ref"] + 0.19, -20, pan=0.4)
place(stamp_slam(), E["ref"] + 0.64, -11)
place(kick(), E["hats"] + 0.02, -15)
place(pop(1000, 1500), E["posts"], -18, pan=0.3); place(pop(1100, 1650), E["posts"] + 0.07, -18, pan=-0.3)
place(thud(), E["hats"] + 0.62, -15, pan=0.3)
place(roar(1.1, attack=0.08, decay=0.4), E["hats"] + 0.62, -18, duck=True)
place(stft_whoosh(0.7, [(0, 500), (0.75, 1500), (1, 400)], env_peak=0.8, doppler=True), E["hats"] + 0.62, -18, duck=True)

# THE GENERAL: the music dies, a clock ticks, BANG
place(scratch(), CUT["end"] - 0.03, -12)
place(tick(True, True), CUT["end"] + 0.42, -20); place(tick(False, True), CUT["end"] + 0.67, -20)
place(stft_whoosh(0.22, [(0, 500), (1, 1800)], env_peak=0.9), E["slam"] - 0.2, -20)
place(impact(), E["slam"], -8, duck=True); place(stamp_slam(), E["slam"], -8)
for k in range(7):  # everything on the desk rattles
    place(tick(k % 2 == 0), E["slam"] + 0.05 + 0.045 * k + rng.uniform(0, 0.02), -22 - k, pan=rng.uniform(-0.5, 0.5))
place(ding(1175), E["slam"] + 0.04, -24)
place(shout(130, 0.55, (640, 1000, 2400), 0.3), E["slam"] + 0.03, -19, duck=True)
place(steam(E["photo"] - E["slam"] - 0.03), E["slam"] + 0.03, -27)

# THE PHOTOGRAPH: click... and it comes back to life
place(shutter(), E["photo"], -11)
for k, n in enumerate((76, 76, 76, 79, 72)):
    place(glock(n + 12, 1.2), E["photo"] + 0.16 + 0.17 * k, -24)
place(riser(DUR - E["zoom"] - 0.02), E["zoom"], -23, duck=True)
place(stft_whoosh(DUR - E["zoom"], [(0, 300), (0.7, 1500), (1, 800)], env_peak=0.7, width_oct=1.3), E["zoom"], -21, duck=True)
place(sparkle(0.9), E["zoom"], -30)

# music bed, ducked under the voice; it stops dead for the general
mus = MUS * ramp([(0, 1), (CUT["war"], 1), (CUT["end"] - 0.03, 1), (CUT["end"], 0), (DUR - 1.3, 0), (DUR - 1.25, 1), (DUR, 1)])
rel = np.exp(-1 / (0.35 * SR))
env = signal.lfilter([1 - rel], [1, -rel], np.abs(voice))
duck = 1 - 0.55 * np.clip(env / (np.percentile(env, 95) + 1e-9), 0, 1)
mus *= duck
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
