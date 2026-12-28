"""Sound design + mix for the Drogba peace short -> build/mix.wav (48 kHz stereo).

Every sound is synthesized here (no samples), timed from build/events.json, which the 3D scene exports so sounds land on
the exact frames. The tune (balafon, kora, hand drums, choir) was written for this video: 64 beats that end exactly
where the video loops. It is not the real anthem of Ivory Coast, and it doesn't quote it.
Usage: node render.mjs events && python make_audio.py
"""
import json
import numpy as np
import soundfile as sf
from scipy import signal
import pyloudnorm as pyln

SR = 48000
EV = json.load(open("build/events.json"))
HK, SP, CU, MI, PL, HE, CI, SI, GO, EN = (EV[k] for k in ("hk", "sp", "cu", "mi", "pl", "he", "ci", "si", "go", "en"))
TL = json.load(open("build/timeline.json"))
FRAMES = int(np.ceil(TL["duration"] * 30))
DUR = FRAMES / 30
N = int(DUR * SR)
CUT = dict(zip(EV["ids"], EV["cuts"]))
rng = np.random.default_rng(2005)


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


# --------------------------------------------------------------------------- effects new in this video
def whap():
    """A pillow punch."""
    t = T(int(0.35 * SR))
    x = np.sin(2 * np.pi * np.cumsum(55 + 150 * np.exp(-t / 0.02)) / SR) * np.exp(-t / 0.08) + 0.8 * norm(band(noise(0.35), 300, 2600))[: len(t)] * np.exp(-t / 0.022)
    return norm(x)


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


def wind(sec):
    x = noise(sec)
    f, tt, Z = signal.stft(x, SR, nperseg=2048)
    c = 420 + 200 * np.sin(2 * np.pi * tt / 1.7) + 90 * np.sin(2 * np.pi * tt / 0.6)
    m = np.exp(-0.5 * ((np.log2(np.maximum(f, 1))[:, None] - np.log2(c)[None, :]) / 0.22) ** 2)
    _, y = signal.istft(Z * m, SR, nperseg=2048)
    return fades(norm(y[: len(x)]), 0.25, 0.2)


# --------------------------------------------------------------------------- effects new in this video
def clang(f=310, sec=0.9):
    """A heavy steel barrel."""
    t = T(int(sec * SR))
    x = sum(a * np.sin(2 * np.pi * f * m * t + m) * np.exp(-t / d) for a, m, d in ((1, 1, 0.22), (0.7, 1.63, 0.16), (0.5, 2.41, 0.1), (0.3, 3.77, 0.06)))
    return norm(x + 0.9 * norm(band(noise(sec), 80, 700))[: len(t)] * np.exp(-t / 0.04))


def creak(sec, f0=95, f1=60):
    """Rusty metal turning: a slow buzz of little sticks and slips."""
    t = T(int(sec * SR))
    f = np.linspace(f0, f1, len(t)) * (1 + 0.12 * np.sin(2 * np.pi * 5 * t))
    p = np.clip(np.sin(2 * np.pi * np.cumsum(f) / SR), 0, 1) ** 8
    return norm((norm(band(p, 500, 1100)) + 0.7 * norm(band(p, 1500, 2600))) * np.sin(np.pi * t / sec) ** 0.6)


def crack():
    """The ground splitting: a volley of snaps over a boom."""
    n = int(0.9 * SR); t = T(n)
    imp = np.zeros(n); idx = np.sort((rng.uniform(0, 1, 60) ** 2.2 * 0.6 * SR).astype(int)); imp[idx] = rng.uniform(0.3, 1, 60) * rng.choice([-1, 1], 60)
    x = norm(signal.fftconvolve(imp, norm(band(noise(0.05), 500, 5000) * np.exp(-T(int(0.05 * SR)) / 0.006)))[:n])
    return norm(x + 0.9 * np.sin(2 * np.pi * (38 + 45 * np.exp(-t / 0.05)) * t) * np.exp(-t / 0.3))


def rumble(sec):
    t = T(int(sec * SR))
    return norm(band(noise(sec), 30, 160)[: len(t)] * (0.7 + 0.3 * np.sin(2 * np.pi * 9 * t)) * np.minimum(1, t / 0.08) * np.minimum(1, (sec - t) / 0.4) + 0.12 * band(noise(sec), 400, 1800)[: len(t)] * np.exp(-t / (0.5 * sec)))


def knee():
    """A knee on a tiled floor."""
    t = T(int(0.25 * SR))
    return norm(np.sin(2 * np.pi * np.cumsum(72 + 90 * np.exp(-t / 0.012)) / SR) * np.exp(-t / 0.055) + 0.35 * norm(band(noise(0.25), 300, 1800))[: len(t)] * np.exp(-t / 0.012))


def handle():
    """A hand closing round a microphone, heard through the microphone."""
    t = T(int(0.22 * SR))
    return norm(norm(band(noise(0.22), 90, 700))[: len(t)] * (np.exp(-t / 0.02) + 0.5 * np.exp(-((t - 0.07) / 0.012) ** 2)))


def feedback(sec=0.5):
    t = T(int(sec * SR))
    return norm(np.sin(2 * np.pi * 1760 * t + 0.4 * np.sin(2 * np.pi * 6 * t)) * np.sin(np.pi * t / sec) ** 2)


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


def talk(sec, f0):
    """Two people chatting, without a single real word."""
    out = np.zeros(int((sec + 0.1) * SR)); s = 0.0
    while s < sec - 0.08:
        d = rng.uniform(0.07, 0.11); v = ((730, 1150, 2500), (500, 1700, 2500), (420, 900, 2300), (320, 2100, 2800))[rng.integers(4)]
        put(out, shout(f0 * rng.uniform(0.9, 1.25), d + 0.15, v, 0.05)[: int(d * SR)] * np.hanning(int(d * SR)) ** 0.5, s, rng.uniform(0.6, 1)); s += d * 1.12
    return norm(out)


def slide_grass(sec):
    t = T(int(sec * SR))
    return norm(norm(band(noise(sec), 900, 6000))[: len(t)] * (1 - t / sec) ** 1.3 * np.minimum(1, t / 0.03) + 0.5 * norm(band(noise(sec), 80, 400))[: len(t)] * (1 - t / sec) ** 2)


def clap():
    t = T(int(0.18 * SR))
    return norm(norm(band(noise(0.18), 500, 3500))[: len(t)] * (np.exp(-t / 0.012) + 0.25 * np.exp(-t / 0.05)) + 0.5 * np.sin(2 * np.pi * 140 * t) * np.exp(-t / 0.03))


# --------------------------------------------------------------------------- music: 16 bars in D, written for this video
MUS = np.zeros(N)
B = DUR / 64                                    # one beat; the video is 64 beats long, so the loop has no seam
S16 = B / 4
env_t = lambda d: T(int(d * SR))
CH = {"D": (38, 62, 66, 69, 74), "Bm": (35, 59, 62, 66, 71), "G": (43, 59, 62, 67, 71), "Em": (40, 59, 64, 67, 71), "A": (45, 57, 61, 64, 69), "F#": (42, 58, 61, 66, 70)}
#       hook                     split                                cup                        mic                                    plea
SEQ = ["D"] * 4 + ["Bm"] * 3 + ["Bm", "Bm", "Em", "Em", "Em", "F#", "F#"] + ["D", "D", "G", "G", "A", "A", "A"] + ["Bm", "Bm", "G", "G", "D", "D", "A", "A", "A"] + ["G", "G", "Em", "Em", "A"]
#       help                              city                             sing                                         goal                             end
SEQ += ["D", "D", "G", "G", "A", "A"] + ["Bm", "Bm", "G", "G", "A", "A"] + ["D", "D", "G", "G", "D", "D", "A", "A"] + ["D", "D", "G", "G", "A", "A"] + ["G", "A", "A"]
assert len(SEQ) == 64
beat = {k: int(round(v / B)) for k, v in CUT.items()}


def memo(f):
    c = {}
    return lambda *a: c[a] if a in c else c.setdefault(a, f(*a))


@memo
def kora(n, dur=1.1):
    """A West African harp: soft plucked strings with a long ring."""
    f = midi(n); p = SR / f; pi = int(p); m = int(dur * SR); x = np.zeros(m); r = np.random.default_rng(n)
    b = band(r.uniform(-1, 1, pi * 3), None, 4200)[pi * 2:]; b -= b.mean()
    for k in range(0, m, pi):
        j = min(pi, m - k); x[k:k + j] = b[:j]; b = (0.5 * (b + np.roll(b, 1))) * 0.996
    t = T(m)
    return norm(x * np.minimum(1, t / 0.003) * np.exp(-t / 0.42) * np.minimum(1, (dur - t) / 0.05))


@memo
def bala(n, dur=0.5):
    """A balafon: wooden bars over buzzing gourds."""
    t = env_t(dur); f = midi(n)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.13) + 0.32 * np.sin(2 * np.pi * f * 3.98 * t) * np.exp(-t / 0.035) + 0.12 * np.sin(2 * np.pi * f * 9.1 * t) * np.exp(-t / 0.012)
    z = np.tanh(6 * np.sin(2 * np.pi * f * t)) * np.exp(-t / 0.08); r = np.random.default_rng(n)
    return norm(x + 0.1 * norm(band(z, 1800, 5000)) + 0.12 * norm(band(r.standard_normal(len(t)), 700, 3500)) * np.exp(-t / 0.006))


@memo
def bassn(n, dur):
    t = env_t(dur); f = midi(n)
    return norm(sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t / d) for k, a, d in ((1, 1, 0.4), (2, 0.55, 0.25), (3, 0.25, 0.12), (4, 0.12, 0.08))) * np.minimum(1, t / 0.008) * np.minimum(1, (dur - t) / 0.04))


def pad(ns, dur, bright=900):
    t = env_t(dur)
    x = sum(signal.sawtooth(2 * np.pi * midi(n) * d * t + n) for n in ns for d in (0.996, 1.0, 1.0045))
    return norm(band(x, 120, bright) * np.minimum(1, t / 0.22) * np.minimum(1, (dur - t) / 0.28))


def aah(n, dur, k=0, ooh=False):
    """One singer of the choir."""
    t = env_t(dur); r = np.random.default_rng(n * 31 + k)
    f = midi(n) * (1 + r.uniform(-0.004, 0.004)) * (1 - 0.03 * np.exp(-t / 0.05)) * (1 + 0.006 * np.sin(2 * np.pi * r.uniform(4.8, 5.8) * t + k) * np.minimum(1, t / 0.3))
    s = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR + k) + 0.06 * r.standard_normal(len(t))
    x = sum(g * norm(band(s, v * 0.86, v * 1.14)) for v, g in zip((430, 850, 2400) if ooh else (720, 1180, 2650), (1, 0.62, 0.2))) + 0.35 * norm(band(s, 100, 420))
    return norm(x * np.minimum(1, t / 0.09) * np.minimum(1, (dur - t) / 0.14))


def choir(ns, dur, g, ts, ooh=False):
    for n in ns:
        for k in range(3):
            wput(MUS, aah(n, dur, k, ooh), ts + 0.012 * k, g / 3)


_t = env_t(0.45); DJ_LO = norm(np.sin(2 * np.pi * np.cumsum(66 + 45 * np.exp(-_t / 0.018)) / SR) * np.exp(-_t / 0.13) + 0.1 * norm(band(noise(0.45), 200, 1500))[: len(_t)] * np.exp(-_t / 0.008))
_t = env_t(0.2); DJ_T = norm(np.sin(2 * np.pi * np.cumsum(290 + 120 * np.exp(-_t / 0.006)) / SR) * np.exp(-_t / 0.045) + 0.35 * norm(band(noise(0.2), 600, 3000))[: len(_t)] * np.exp(-_t / 0.01))
_t = env_t(0.16); DJ_S = norm(norm(band(noise(0.16), 900, 6000))[: len(_t)] * np.exp(-_t / 0.016) + 0.6 * np.sin(2 * np.pi * 620 * _t) * np.exp(-_t / 0.02))
_t = env_t(0.07); SHK = norm(band(noise(0.07), 6000, 14000)[: len(_t)] * np.minimum(1, _t / 0.012) * np.exp(-_t / 0.02))
DJ = {"L": (DJ_LO, 0.62), "t": (DJ_T, 0.3), "S": (DJ_S, 0.22)}
PATT = "L..tt.S.L.t.t.S." "L..tt.S..tL.S.tt"              # hand drums, two bars
KPAT = (0, 2, 1, 3, 2, 4, 3, 1)                              # the kora rolls through the chord
BPAT = (1, 0, 0, 1, 0, 1, 0, 0)


def level(t, points):
    tx, g = zip(*points)
    return g[max(0, np.searchsorted(tx, t + 1e-6, side="right") - 1)]


c_ = CUT
DRM = [(0, 0), (c_["cup"], 1), (c_["mic"], 0.45), (MI["up"], 0), (HE["helped"] - 0.1, 0.55), (HE["both"], 0.7), (c_["city"], 0.9), (CI["reb"], 0), (CI["land"], 1), (c_["sing"], 0), (SI["side"], 0.55), (c_["goal"], 1.15), (EN["fade"] - 0.9, 0.6), (EN["fade"] - 0.3, 0)]
SHA = [(0, 0), (c_["cup"], 1), (MI["up"], 0), (HE["both"], 0.8), (c_["sing"], 0.0), (SI["sang"], 0.4), (c_["goal"], 1.1), (EN["fade"] - 0.3, 0)]
KOR = [(0, 0.85), (HK["war"], 0.5), (c_["split"], 0), (c_["cup"], 0.7), (c_["mic"], 0.9), (MI["up"], 0.75), (c_["plea"], 0.7), (c_["help"], 1), (c_["sing"], 0.6), (c_["goal"], 0.7), (c_["end"], 0.9)]
BAS = [(0, 0.55), (c_["split"], 0), (c_["cup"], 1), (MI["up"], 0.5), (c_["plea"], 0.45), (c_["help"], 0.9), (CI["reb"], 0), (CI["land"], 1), (c_["sing"], 0.8), (c_["goal"], 1.1), (c_["end"], 0.7)]
PADG = [(0, 0.8), (c_["split"], 0.9), (c_["cup"], 0.35), (MI["up"], 0.85), (c_["help"], 0.6), (c_["city"], 0.3), (c_["sing"], 0.8), (c_["goal"], 0.4), (c_["end"], 0.7)]
for i in range(256):
    ts = i * S16; c = CH[SEQ[i // 4]]; d, sh, kr, bs = (level(ts, q) for q in (DRM, SHA, KOR, BAS))
    if d and PATT[i % 32] != ".": x, g = DJ[PATT[i % 32]]; wput(MUS, x, ts, g * d)
    if sh: wput(MUS, SHK, ts, (0.11 if i % 4 == 2 else 0.05) * sh)
    if kr and (i % 2 == 0 or (kr > 0.65 and i % 8 == 5)): wput(MUS, kora(c[1:][KPAT[(i // 2) % 8] % 4] + (12 if i % 16 in (6, 10) else 0)), ts + 0.004 * (i % 3), 0.24 * kr)
    if bs and BPAT[i % 8]: wput(MUS, bassn(c[0] + (7 if i % 8 == 5 else 0) + (12 if c[0] < 38 else 0), 0.42), ts, (0.4 if i % 8 == 0 else 0.26) * bs)
i = 0
while i < 64:                                                 # long soft chords underneath
    j = i
    while j < 64 and SEQ[j] == SEQ[i] and (j == i or j not in beat.values()): j += 1
    c, g = CH[SEQ[i]], level(i * B + 0.01, PADG); dark = beat["split"] <= i < beat["cup"]
    wput(MUS, pad([c[0], c[0] + 12] + ([c[1], c[2]] if dark else list(c[1:4])), (j - i) * B + 0.3, 420 if dark else 950), i * B - 0.05, 0.2 * g); i = j


def tune(notes, b0, g, inst=bala, oct2=False):
    """notes: (midi, sixteenths), 0 = rest"""
    s = b0 * B
    for n, d in notes:
        if n:
            wput(MUS, inst(n), s, g)
            if oct2: wput(MUS, inst(n - 12), s, g * 0.5)
        s += d * S16


# the melody: first as a small, sad question...
tune([(78, 3), (76, 1), (74, 2), (69, 2), (74, 3), (76, 1), (78, 4), (74, 3), (71, 1), (69, 4)], 0, 0.2, kora)
# ...the war: low drum hits and a sour note
for k, b in enumerate((7, 8.5, 9, 10.5, 11, 12.5)):
    wput(MUS, DJ_LO, b * B, 0.5 - 0.03 * k)
for b, n in ((7, 59), (9, 64), (11, 67), (12, 66)):
    wput(MUS, pad([n], 2 * B * 0.95, 1500), b * B, 0.09)
# ...the World Cup: the same melody, dancing
tune([(78, 2), (76, 1), (74, 2), (69, 1), (74, 1), (76, 1), (78, 2), (79, 1), (78, 2), (76, 1), (74, 2), (76, 1), (78, 1), (81, 2), (0, 1), (81, 1), (83, 2), (81, 2)], 14, 0.27, bala, True)
# the microphone and the plea: hardly anything, one string at a time
tune([(74, 4), (73, 4), (71, 4), (69, 6), (71, 2), (73, 4), (76, 4)], 23, 0.17, kora)
tune([(74, 6), (71, 2), (67, 4), (69, 2), (71, 2), (73, 4)], 30, 0.19, kora)
for b, ns in ((30, (62, 67)), (32, (59, 64)), (34, (61, 64))):
    choir(ns, (2 if b < 34 else 1) * B + 0.1, 0.13, b * B, True)
# it helped
tune([(69, 1), (74, 1), (76, 1), (78, 3), (76, 1), (74, 1), (79, 2), (78, 1), (76, 2), (74, 3), (76, 1), (78, 1), (76, 2), (73, 2), (76, 2)], 35, 0.25, bala, True)
tune([(74, 1), (0, 1), (74, 1), (78, 2), (76, 1), (74, 2), (71, 1), (74, 2), (71, 1), (67, 2)], 41, 0.24, bala, True)
# both leaders, one song: a small hymn, in four voices
HYMN = [(0, 1.5, (50, 57, 66, 74)), (1.5, 0.5, (50, 57, 67, 76)), (2, 1.5, (55, 59, 67, 79)), (3.5, 0.5, (55, 59, 67, 78)), (4, 1, (50, 57, 69, 78)), (5, 1, (47, 59, 66, 74)), (6, 1, (45, 57, 64, 76)), (7, 1, (45, 57, 67, 73))]
for b, d, ns in HYMN:
    ts = (47 + b) * B
    choir(ns, d * B + 0.12, 0.42 if ts >= SI["sang"] - 0.3 else 0.16, ts, ts < SI["sang"] - 0.3)
# five-nil, and the last goal
tune([(78, 1), (0, 1), (78, 1), (79, 1), (81, 2), (81, 1), (79, 1), (83, 1), (0, 1), (83, 1), (81, 1), (79, 2), (78, 2), (76, 1), (78, 1), (79, 1), (81, 2)], 55, 0.26, bala, True)
gb = int(np.ceil(GO["net"] / B)); choir((62, 66, 69, 74, 78), 1.9 * B, 0.34, gb * B)
# and it all started, because... (back to the question)
tune([(79, 2), (78, 2), (76, 4), (73, 2), (76, 2)], 61, 0.2, kora)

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

HITS, NET = EV["hits"], GO["net"]
# the stadium crowd is only there in the stadium; the locker room and the war zone are quiet
BUSY = [(0, 0), (c_["cup"] - 0.03, 0), (c_["cup"] + 0.05, 1.2), (c_["mic"] - 0.05, 1), (c_["mic"] + 0.05, 0), (c_["sing"] - 0.02, 0), (c_["sing"] + 0.15, 0.55), (SI["sang"], 0.6), (c_["goal"], 1), (NET, 0.8), (NET + 0.12, 1.4), (EN["fade"] - 0.25, 1.1), (DUR - 0.03, 0), (DUR, 0)]
place(looped(lambda s: crowd(s, 0.25)) * ramp(BUSY), 0, -17, duck=True)
WIND = [(0, 0), (HK["war"] - 0.02, 0), (HK["war"] + 0.1, 1), (c_["cup"] - 0.1, 0.7), (c_["cup"], 0), (PL["down"], 0), (PL["down"] + 0.1, 0.8), (c_["help"], 0.6), (HE["both"] + 0.4, 0), (DUR, 0)]
place(looped(wind) * ramp(WIND), 0, -27, duck=True)
for c in ("split", "cup", "mic", "help", "city", "sing", "goal", "end"):
    place(stft_whoosh(0.36, [(0, 600), (0.7, 2800), (1, 1300)], env_peak=0.75), CUT[c] - 0.27, -25)
for ts in (HK["war"], PL["down"], PL["hats"], HE["both"], GO["dro"]):
    place(stft_whoosh(0.28, [(0, 700), (0.7, 3000), (1, 1500)], env_peak=0.75), ts - 0.2, -26)

# HOOK: knees on the floor, a TV clicks on between two armies, STOP!
for k, d in enumerate((0.05, 0.12, 0.2, 0.24, 0.28, 0.33)):
    place(knee(), 0.3 + d, -15 - k % 2, pan=(-0.3, 0.3, -0.5, 0.5, -0.1, 0.2)[k])
place(handle(), 0.02, -17)
place(pop(500, 1500), HK["war"] + 0.03, -17); place(fades(band(noise(0.3), 1500, 9000), 0.01, 0.25), HK["war"] + 0.03, -31)
place(stamp_slam(), HK["stop"], -9); place(impact(), HK["stop"], -15)

# SPLIT: 2002, tanks, and the country cracks in two
place(stamp_slam(), SP["year"], -9)
for k in range(2):
    place(clang(210 - 30 * k), SP["war"] + 0.03 + 0.1 * k, -18, pan=0.35 * (-1) ** k)
place(crack(), SP["split"], -7); place(rumble(1.35), SP["split"], -12)
for k in range(2):
    place(pop(600 + 150 * k, 1000 + 200 * k), SP["name"] + 0.12 * k, -21, pan=0.2 * (-1) ** k)

# WORLD CUP
place(roar(3.2, attack=0.12, decay=1.4), c_["cup"], -17, duck=True); place(stamp_slam(), c_["cup"] + 0.3, -12)
place(ding(1568), CU["cup"] + 0.04, -19); place(sparkle(1.3), CU["cup"] + 0.05, -24); place(stft_whoosh(0.35, [(0, 500), (1, 3200)], env_peak=0.8), CU["cup"] - 0.22, -20)
place(roar(1.6, attack=0.08, decay=0.7), CU["first"], -18, duck=True); place(crash(1.4), CU["first"], -27); place(ding(2093), CU["first"] + 0.02, -23)

# MICROPHONE: the party in the locker room goes quiet, everybody kneels
place(fades(roar(1.9, attack=0.02, decay=3), 0.03, 1.0), c_["mic"], -23, duck=True); place(pop(700, 1200), MI["name"], -20)
place(handle(), MI["grab"], -8); place(handle(), MI["up"] - 0.05, -15); place(feedback(), MI["up"] + 0.05, -31)
for k, d in enumerate((0.3, 0.42, 0.5, 0.54, 0.62, 0.66, 0.76)):
    place(knee(), MI["down"] + d, -9 - (k % 3) * 1.5, pan=(0, 0.35, -0.35, 0.2, -0.2, 0.5, -0.5)[k])

# PLEASE. Barrels down, helmets down, a dove comes in
for k in range(3):
    place(heart(), c_["plea"] + 0.02 + 0.56 * k, -12 - k)
place(pop(500, 900), PL["please"], -17)
place(creak(0.42), PL["down"] + 0.08, -17); place(clang(190), PL["down"] + 0.42, -14, pan=0.3); place(clang(165), PL["down"] + 0.46, -15, pan=-0.3)
for k, d in enumerate((0.53, 0.57, 0.62, 0.66)):
    place(thud(), PL["hats"] + d, -11 - k % 2 * 2, pan=(0.3, -0.3, 0.6, -0.6)[k]); place(clang(520 + 40 * k, 0.25), PL["hats"] + d, -27)
place(flaps(), PL["hats"] + 0.1, -18, pan=-0.3); place(coo(), PL["hats"] + 0.72, -19, pan=-0.2)

# IT HELPED: the map closes, they talk, they shake hands
j_ = c_["help"] + 0.62
place(rumble(0.7)[::-1], c_["help"], -17); place(thud(), j_, -8); place(ding(1175), j_ + 0.02, -21)
for k in range(5):
    place(glock((74, 78, 81, 86, 90)[k], 0.5), HE["helped"] + 0.05 * k, -24, pan=0.5 - 0.25 * k)
k, ts = 0, HE["both"] + 0.02
while ts < HE["talk"] + 0.05:
    place(pop(600, 950), ts, -23, pan=0.35 * (-1) ** k); place(talk(0.34, (125, 160)[k % 2]), ts + 0.02, -21, pan=0.35 * (-1) ** k, duck=True); ts += 0.42; k += 1
place(clap(), HE["talk"] + 0.15, -11); place(pop(500, 1100), HE["talk"] + 0.14, -19); place(ding(1760), HE["talk"] + 0.18, -23); place(coo(), HE["talk"] + 0.5, -24, pan=0.4)

# THE REBELS' CITY: the ball drops, a stadium pops up
for k in range(2):
    place(pop(450 + 80 * k, 800 + 100 * k), c_["city"] + 0.12 + 0.2 * k, -25)
place(stft_whoosh(CI["land"] - CI["reb"] + 0.05, [(0, 2600), (1, 500)], env_peak=0.9), CI["reb"], -17)
place(bounce(), CI["land"], -9); place(impact(), CI["land"], -13); place(pop(400, 1300), CI["land"] + 0.03, -13); place(band(roar(1.2, attack=0.05, decay=0.5), 900, 7000), CI["land"] + 0.08, -24, duck=True); place(pop(700, 1200), CI["land"] + 0.2, -21)

# ONE SONG
for k in range(2):
    place(pop(600 + 120 * k, 950 + 150 * k), c_["sing"] + 0.2 + 0.12 * k, -21, pan=0.3 * (-1) ** k)
for k, n in enumerate((45, 46)):
    place(bassn(n, 0.3), c_["sing"] + 0.42 + 0.22 * k, -16)           # hmm. (they don't look at each other)
place(sparkle(1.2), SI["sang"], -28)

# FIVE GOALS, the last one by Drogba
for k, ts in enumerate(HITS):
    place(net_hit(), ts, -15, pan=(0.5, -0.4, 0, 0.3, -0.5)[k]); place(whap(), ts - 0.02, -16); place(glock(74 + (0, 2, 4, 7, 12)[k], 0.4), ts, -20)
place(roar(1.6, attack=0.1, decay=0.7), HITS[-1], -20, duck=True); place(stamp_slam(), HITS[-1], -14)
place(whap(), GO["kick"], -8); place(stft_whoosh(0.6, [(0, 1500), (1, 700)], env_peak=0.6), GO["kick"], -20)
place(net_hit(), NET, -11); place(roar(2.6, attack=0.08, decay=1.6), NET, -13, duck=True); place(impact(), NET, -16); place(crash(1.5), NET, -25); place(stamp_slam(), NET + 0.05, -11); place(thud(), NET + 0.28, -18, pan=-0.4)

# END: he slides on his knees, right back into the locker room
place(slide_grass(1.05), c_["end"], -13); place(stft_whoosh(0.5, [(0, 500), (1, 2600)], env_peak=0.95), DUR - 0.5, -21)

# music bed, ducked under the voice
# every section of the tune gets its own loudness (dB against the voice), so quiet strings carry as well as the full band
WANT = dict(hook=-10.5, split=-12.5, cup=-10.5, mic=-10.5, plea=-10.5, help=-9.5, city=-7, sing=-7.5, goal=-10, end=-10)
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
