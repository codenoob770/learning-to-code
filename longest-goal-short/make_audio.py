"""Sound design + mix for the longest-goal short -> build/mix.wav (48 kHz stereo).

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
rng = np.random.default_rng(96)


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


def ding(f=1568):
    t = T(int(1.2 * SR))
    x = sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t / d) for a, m, d in ((1, 1, 0.5), (0.4, 2.01, 0.25), (0.2, 3.02, 0.12)))
    return norm(x * np.minimum(1, t / 0.002))


def buzzer(sec=0.45):
    t = T(int(sec * SR))
    x = signal.sawtooth(2 * np.pi * 110 * t) + 0.6 * signal.sawtooth(2 * np.pi * 116.5 * t)
    return norm(band(x, 80, 2200) * np.minimum(1, t / 0.01) * np.minimum(1, (sec - t) / 0.05))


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


def room(sec):
    return norm(band(pink(sec), 60, 900)) * 0.6

# --------------------------------------------------------------------------- effects new in this video
def echo(x, taps=((0.16, 0.34), (0.33, 0.2), (0.52, 0.11), (0.74, 0.06)), lp=1800):
    """An empty stadium talks back: slaps off the bare stands, duller every time."""
    out = np.concatenate([x, np.zeros(int(1.0 * SR))])
    for d, g in taps:
        i0 = int(d * SR)
        out[i0:i0 + len(x)] += g * band(x, 120, lp)
    return out


def wind(sec, lo=260, hi=760, rate=0.45, seed=0):
    """Howling wind: noise through two drifting resonances, breathing in and out."""
    r = np.random.default_rng(700 + seed)
    n = int(sec * SR)
    x = r.standard_normal(n)
    f, tt, Z = signal.stft(x, SR, nperseg=2048)
    ph = r.uniform(0, 6.28, 3)
    u = 0.5 + 0.32 * np.sin(2 * np.pi * rate * tt + ph[0]) + 0.18 * np.sin(2 * np.pi * rate * 2.3 * tt + ph[1])
    c = lo * (hi / lo) ** u
    lf = np.log2(np.maximum(f, 1))[:, None]
    m = np.exp(-0.5 * ((lf - np.log2(c)) / 0.16) ** 2) + 0.45 * np.exp(-0.5 * ((lf - np.log2(c * 2.1)) / 0.12) ** 2) + 0.5 * np.exp(-0.5 * ((lf - np.log2(180)) / 0.7) ** 2)
    _, y = signal.istft(Z * m * (0.35 + 0.65 * u), SR, nperseg=2048)
    return norm(np.pad(y, (0, max(0, n - len(y))))[:n])


def rain(sec):
    n = int(sec * SR)
    x = band(noise(sec), 1800, 9000) * 0.5
    drops = np.zeros(n)
    idx = rng.choice(n, int(sec * 160), replace=False)
    drops[idx] = rng.uniform(0.2, 1, len(idx))
    return norm(x + 7 * band(drops, 1500, 7000))


def boing():
    """A cartoon spring."""
    dur = 0.95
    t = T(int(dur * SR))
    f = 150 * (1 + 0.55 * t / dur) * (1 + 0.34 * np.exp(-t / 0.4) * np.sin(2 * np.pi * (15 - 5 * t) * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.55 * np.sin(2 * ph + 0.3) + 0.3 * np.sin(3 * ph) + 0.18 * np.sin(5 * ph)
    return norm(x * np.exp(-t / 0.3) * np.minimum(1, t / 0.004))


def splat():
    """A ball smacking a soggy pitch."""
    t = T(int(0.5 * SR))
    body = np.sin(2 * np.pi * (70 + 130 * np.exp(-t / 0.02)) * t) * np.exp(-t / 0.08)
    wet = band(noise(0.5), 700, 5200) * np.exp(-t / 0.05) + 0.3 * band(noise(0.5), 2500, 9000) * np.exp(-t / 0.16)
    return norm(body + 0.8 * norm(wet))


def falling(sec, f0=1500, f1=420):
    """The classic whistle of something big dropping out of the sky."""
    t = T(int(sec * SR))
    f = f0 * (f1 / f0) ** (t / sec) * (1 + 0.012 * np.sin(2 * np.pi * 7 * t))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.25 * band(noise(sec), 600, 3000)
    return norm(x * np.minimum(1, t / 0.05) * np.minimum(1, (sec - t) / 0.02))


def quake(sec=2.6):
    """93 metres of statue hitting the ground."""
    t = T(int(sec * SR))
    sub = np.sin(2 * np.pi * np.cumsum(30 + 55 * np.exp(-t / 0.08)) / SR) * np.exp(-t / 0.75)
    rub = band(noise(sec), 35, 420) * np.exp(-t / 0.4) + 0.35 * band(noise(sec), 300, 2200) * np.exp(-t / 0.1)
    deb = np.zeros(len(t))
    idx = (rng.uniform(0.03, 1.0, 70) ** 1.6 * 1.6 * SR).astype(int)
    deb[idx] = rng.uniform(0.2, 1, 70)
    return norm(sub + 0.9 * norm(rub) + 0.25 * norm(band(deb, 300, 2500) * np.exp(-t / 0.5)))


def creak(sec):
    """Stone and copper starting to topple."""
    t = T(int(sec * SR))
    rate = 18 + 60 * (t / sec) ** 2
    pulses = np.diff(np.floor(np.cumsum(rate) / SR), prepend=0) * rng.uniform(0.5, 1, len(t))
    x = sum(band(pulses, f * 0.9, f * 1.1) * g for f, g in ((210, 1), (430, 0.8), (880, 0.5), (1500, 0.25)))
    return norm(x * (0.3 + 0.7 * t / sec) * np.minimum(1, (sec - t) / 0.05))


def shout(f0, sec=0.7, vowel=(730, 1150, 2600), bend=0.25):
    """A distant team-mate yelling: a buzzy voice through vowel resonances (nobody real)."""
    t = T(int(sec * SR))
    f = f0 * (1 + bend * np.sin(np.pi * np.minimum(1, t / sec) ** 0.7)) * (1 + 0.012 * np.sin(2 * np.pi * 6.5 * t))
    src_ = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR) + 0.25 * noise(sec)[: len(t)]
    x = sum(g * band(src_, v * 0.88, v * 1.12) for v, g in zip(vowel, (1, 0.7, 0.35)))
    return norm(x * np.minimum(1, t / 0.05) * np.minimum(1, (sec - t) / 0.2))


def crickets(sec):
    out = np.zeros(int(sec * SR))
    for f, per, ph, g in ((4350, 0.62, 0.0, 1.0), (4750, 0.81, 0.3, 0.5)):
        for k in range(int(sec / per) + 1):
            for j in range(3):
                t = T(int(0.034 * SR))
                put(out, np.sin(2 * np.pi * f * t) * np.sin(np.pi * t / 0.034) ** 2 * (0.7 + 0.3 * np.sin(2 * np.pi * 260 * t)), ph + k * per + j * 0.05, g)
    return norm(out)


def ticks(t0, t1, n=24):
    """The distance counter racing up."""
    out = np.zeros(int((t1 - t0 + 0.2) * SR))
    for k in range(n):
        t = T(int(0.03 * SR))
        put(out, np.sin(2 * np.pi * (1300 + 1100 * k / n) * t) * np.exp(-t / 0.006), (t1 - t0) * (k / n), 0.6)
    return norm(out)


def gasp():
    t = T(int(0.45 * SR))
    x = stft_whoosh(0.45, [(0, 900), (1, 2600)], env_peak=0.7, width_oct=0.8)
    return norm(x[: len(t)])


def crash(sec=2.0):
    """A cymbal crash for the golden goal."""
    t = T(int(sec * SR))
    x = band(noise(sec), 3500, 14000) * np.exp(-t / 0.7) + 0.4 * band(noise(sec), 1200, 4000) * np.exp(-t / 0.15)
    return norm(x * np.minimum(1, t / 0.002))

def tape_stop(x, t_end, dur):
    """The music slows to a halt like a turntable losing power, ending at t_end; silent after."""
    i_end, n = int(t_end * SR), int(dur * SR)
    i0 = i_end - n
    u = np.arange(n) / n
    rate = (1 - u) ** 1.6
    pos = i0 + np.cumsum(rate)
    y = x.copy()
    y[i0:i_end] = np.interp(pos, np.arange(len(x)), x) * (1 - u ** 3)
    return y, i_end

# --------------------------------------------------------------------------- music: sneaky plucked strings over a deep beat
def midi(n):
    return 440 * 2 ** ((n - 69) / 12)


# Exactly 12 bars fit in the video, so the music loops without a seam when the video restarts.
BAR = DUR / 12
BEAT = BAR / 4
STEP = BEAT / 4
_KEYS = [(EV["hook_kick"], 2), (EV["rec_net"], 1), (EV["lib_land"], 2), (EV["lib_down"], 2), (EV["kick2"], 1.5), (EV["boing"], 2), (EV["net2"], 1.5), (EV["party"], 2)]
_ph = np.linspace(0, BEAT, 400, endpoint=False)
_err = [sum(w * min((t - p) % BEAT, BEAT - (t - p) % BEAT) ** 2 for t, w in _KEYS) for p in _ph]
GRID0 = _ph[int(np.argmin(_err))] - BAR
CHORDS = [  # D minor: Dm  Bb  Gm  A
    dict(bass=38, arp=(62, 65, 69, 74)), dict(bass=34, arp=(58, 62, 65, 70)), dict(bass=31, arp=(58, 62, 67, 70)), dict(bass=33, arp=(57, 61, 64, 69)),
]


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


def fanfare(root=77):
    """Bright arpeggio + held major chord, in the key of the music (F)."""
    out = np.zeros(int(2.4 * SR))
    for k, n in enumerate((root, root + 4, root + 7, root + 12)):
        t = T(int(1.2 * SR))
        f = midi(n)
        x = (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)) * np.exp(-t / 0.35) * np.minimum(1, t / 0.004)
        i0 = int(k * 0.075 * SR)
        out[i0:i0 + len(x)] += x
    t = T(len(out))
    chord = sum(np.sin(2 * np.pi * midi(n) * t + n) for n in (root - 12, root - 8, root - 5, root))
    out += 0.25 * band(chord, None, 2500) * np.minimum(1, t / 0.25) * np.exp(-t / 1.1)
    return norm(out)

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


def music_stems():
    drums, bass, strings, big = (np.zeros(N) for _ in range(4))
    tk = T(int(0.4 * SR))
    kick_m = np.sin(2 * np.pi * np.cumsum(46 + 95 * np.exp(-tk / 0.018)) / SR) * np.exp(-tk / 0.15)
    tt = T(int(0.22 * SR))
    clap = sum(band(noise(0.22), 900, 5000) * np.exp(-np.maximum(0, tt - d) / 0.035) * (tt >= d) for d in (0, 0.012, 0.024))
    hat = band(noise(0.05), 7500, None) * np.exp(-T(int(0.05 * SR)) / 0.011)
    for b in range(12):
        start = GRID0 + b * BAR
        ch = CHORDS[b % 4]
        for s in range(16):
            ts = start + s * STEP
            if s in (0, 6, 10):
                wput(drums, kick_m, ts, 0.62 if s == 0 else 0.45)
            if s in (4, 12):
                wput(drums, clap, ts, 0.2)
            wput(drums, hat, ts, 0.075 if s % 4 == 2 else 0.03)
            if s in (0, 6, 10, 14):
                tb = T(int(0.42 * SR))
                f = midi(ch["bass"] + (12 if s == 14 else 0))
                wput(bass, (np.sin(2 * np.pi * f * tb) + 0.45 * np.sin(4 * np.pi * f * tb) + 0.18 * np.sin(6 * np.pi * f * tb)) * np.exp(-tb / 0.2) * np.minimum(1, tb / 0.005), ts, 0.34)
            if s % 2 == 0:
                wput(strings, pluck(ch["arp"][(0, 2, 1, 3, 2, 1, 3, 2)[s // 2]] + (12 if s in (6, 14) else 0)), ts, 0.17)
            if s in (0, 3, 6, 8, 11, 14):  # the brighter layer for the record and the party
                wput(big, pluck(ch["arp"][(0, 1, 2, 3, 2, 3)[(0, 3, 6, 8, 11, 14).index(s)]] + 12, 0.6, 1.0), ts, 0.16)
                if s in (0, 8):
                    for n in ch["arp"]:
                        td = T(int(0.5 * SR))
                        wput(big, band(signal.sawtooth(2 * np.pi * midi(n) * td), 200, 2200) * np.exp(-td / 0.16) * np.minimum(1, td / 0.006), ts, 0.035)
    return drums, bass, strings, big


def ramp(points):
    """Piecewise-linear gain curve through (time, gain) points."""
    tx, gy = zip(*points)
    return np.interp(T(N), tx, gy)

def music():
    drums, bass, strings, big = music_stems()
    E = EV
    g_big = ramp([(0, 0), (E["rec_net"] - 0.02, 0), (E["rec_net"], 1), (CUT["lib"] - 0.02, 1), (CUT["lib"], 0), (E["party"] - 0.02, 0), (E["party"], 1), (E["talk"] - 0.05, 1), (E["talk"], 0), (DUR, 0)])
    mus = drums + bass + strings + big * g_big
    lp = band(mus, None, 520, order=4)  # muffled for the quiet apology
    w = ramp([(0, 0), (E["talk"] - 0.03, 0), (E["talk"] + 0.1, 1), (E["empty_in"], 1), (DUR, 1)])
    mus = mus * (1 - w) + 1.4 * lp * w
    mus, _ = tape_stop(mus, E["gasp"], 0.28)
    return mus * ramp([(0, 1),
        (CUT["lib"], 1), (CUT["lib"] + 0.05, 0.0), (E["lib_land"] - 0.01, 0.0), (E["lib_land"], 1),   # breath before the statue lands
        (E["lib_tip"], 1), (E["lib_tip"] + 0.1, 0.25), (E["lib_down"] - 0.01, 0.25), (E["lib_down"], 1),
        (E["gasp"], 1), (E["gasp"] + 0.001, 0), (CUT["kick"] - 0.02, 0), (CUT["kick"] + 0.05, 0.85),          # record scratch: he didn't mean it
        (E["windy"], 0.85), (E["drop_in"], 1), (E["drop_in"] + 0.05, 0.0), (E["boing"] - 0.01, 0.0), (E["boing"], 1),
        (E["empty_in"] - 0.05, 0.9), (E["empty_in"] + 0.25, 0.0), (E["dive"] + 0.3, 0.0), (DUR - 0.12, 1), (DUR, 1)])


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


def region(x, t0, t1, fade=0.15):
    n = int((t1 - t0) * SR)
    return fades(x[:n].copy(), fade, fade)


def wordT(seg, word):
    for w in SEGS[seg]["words"]:
        if "".join(c for c in w["w"].lower() if c.isalnum()) == word:
            return w["s"]
    raise KeyError((seg, word))


voice, vsr = sf.read("build/voice.wav")
voice = signal.resample_poly(voice, SR // vsr, 1)
voice = band(voice, 75, None)
voice = np.pad(voice, (0, max(0, N - len(voice))))[:N]
_rel = np.exp(-1 / (0.25 * SR))
_venv = signal.lfilter([1 - _rel], [1, -_rel], np.abs(voice))
VDUCK = 1 - 0.7 * np.clip(_venv / (np.percentile(_venv, 95) + 1e-9), 0, 1)
ends = dict(zip(EV["ids"], EV["cuts"][1:] + [DUR]))
E = EV
# ambience: no crowd at all, just wind and rain on an empty ground (louder in the storm shots). Both wrap around the loop.
def looped(f, fade=1.2):
    x = f(DUR + fade)
    n, m = N, int(fade * SR)
    y = x[:n].copy()
    k = np.linspace(0, 1, m)
    y[:m] = y[:m] * np.sqrt(k) + x[n:n + m] * np.sqrt(1 - k)
    return y


gw = ramp([(0, 0.5), (CUT["lib"], 0.45), (CUT["oops"], 0.4), (E["windy"] - 0.1, 0.5), (E["windy"] + 0.15, 1.5), (CUT["wind"], 1.3), (E["drop_in"], 1.0), (E["over_in"], 0.6), (E["talk"], 0.45), (E["empty_in"] + 0.4, 0.8), (E["dive"], 0.9), (DUR, 0.5)])
place(looped(lambda s: wind(s, seed=1)) * gw, 0, -23, pan=-0.35, duck=True)
place(looped(lambda s: wind(s, 330, 980, 0.6, seed=2)) * gw, 0, -25, pan=0.4, duck=True)
place(looped(rain) * ramp([(0, 1), (CUT["lib"], 1), (CUT["lib"] + 0.1, 0.25), (CUT["oops"], 1), (E["windy"], 1), (E["windy"] + 0.1, 1.8), (CUT["wind"], 1), (E["empty_in"], 0.7), (DUR, 1)]), 0, -37)

for c in ("oops", "kick", "wind", "over", "sorry", "empty"):
    place(stft_whoosh(0.4, [(0, 600), (0.7, 3000), (1, 1500)], env_peak=0.75), CUT[c] - 0.3, -24)

# HOOK: two running steps, a huge kick that echoes round the empty stands, and a rush backwards the length of the pitch
for k, ts in enumerate((0.05, 0.3)):
    place(thud(), ts, -24, pan=-0.1)
place(echo(kick()), E["hook_kick"], -8)
place(band(impact(), None, 260), E["hook_kick"], -18)
place(stft_whoosh(0.95, [(0, 2600), (0.35, 1500), (1, 300)], env_peak=0.3, width_oct=1.4), E["hook_kick"] + 0.06, -20, duck=True)
place(ding(1175), E["here"] + 0.01, -20)
place(stamp_slam(), E["here"], -16)

# RECORD: riding behind the ball, the counter ticking up, the bounce, the net... world record
place(stft_whoosh(E["rec_bounce"] - E["rec_in"] + 0.3, [(0, 500), (0.6, 1700), (1, 900)], env_peak=0.6, width_oct=1.2), E["rec_in"] - 0.05, -21, duck=True)
place(ticks(E["rec_in"] + 0.05, E["rec_net"], 34), E["rec_in"] + 0.05, -27)
place(splat(), E["rec_bounce"], -12)
place(echo(net_hit()), E["rec_net"], -10)
place(stamp_slam(), E["rec_stamp"], -9)
place(crash(1.8), E["rec_stamp"], -24)
place(fanfare(74), E["rec_stamp"] + 0.02, -20, duck=True)
place(sparkle(1.0), E["rec_stamp"] + 0.1, -29)

# LIBERTY: drops out of the sky, stands there, topples
place(falling(E["lib_land"] - CUT["lib"] + 0.03), CUT["lib"] - 0.02, -21)
place(quake(1.6), E["lib_land"], -10, duck=True)
place(creak(E["lib_down"] - E["lib_tip"]), E["lib_tip"], -20, duck=True)
place(stft_whoosh(0.7, [(0, 160), (1, 900)], env_peak=0.92, width_oct=1.5), E["lib_down"] - 0.66, -20, duck=True)
place(echo(quake(2.0), ((0.21, 0.3), (0.45, 0.15)), 500), E["lib_down"], -6, duck=True)
place(pop(800, 1200), E["lib_down"] + 0.14, -22, pan=0.4)
place(pop(1000, 1500), E["lib_96"] + 0.1, -20, pan=-0.4)

# OOPS: the record stops; gasp; a tiny awkward note
place(gasp(), E["gasp"] - 0.05, -22)
place(pop(1300, 1900), E["gasp"] + 0.05, -21)
place(pluck(62, 0.6), E["oops"] + 0.0, -17)
place(pluck(61, 0.6), E["oops"] + 0.2, -17)

# KICK: just a normal goal kick... in a storm
place(pop(900, 1300), E["kick_pill"], -22)
for k in range(5):
    place(thud(), E["kick2"] - 0.27 * (k + 1) - 0.05, -27)
place(echo(kick()), E["kick2"], -9)
place(stft_whoosh(1.3, [(0, 500), (0.4, 2200), (1, 700)], env_peak=0.35, width_oct=1.3), E["windy"] - 0.12, -17, duck=True)
flap = sum(np.roll(np.pad(band(noise(0.05), 120, 1600) * np.exp(-T(int(0.05 * SR)) / 0.012), (0, int(1.35 * SR))), int((0.03 + 0.115 * k) * SR)) for k in range(11))
place(norm(flap), E["windy"], -23, duck=True)

# WIND: a gust picks the ball up; the no-wind version flops
place(stft_whoosh(1.7, [(0, 350), (0.5, 1500), (1, 600)], env_peak=0.45, width_oct=1.3), E["wind_in"], -18, pan=-0.2, duck=True)
place(buzzer(0.22), E["no_wind"], -27)
place(falling(E["boing"] - E["drop_in"] - 0.05, 1300, 500), E["drop_in"] + 0.05, -27)
place(splat(), E["boing"], -8)
place(boing(), E["boing"] + 0.03, -13)
place(band(impact(), None, 250), E["boing"], -16)

# OVER: slow motion past his gloves, then the net
place(stft_whoosh(1.15, [(0, 300), (0.7, 1300), (1, 380)], env_peak=0.74, width_oct=1.2, doppler=True), E["over"] - 0.85, -18, duck=True)
place(shout(170, 0.55, (640, 1000, 2400), -0.35), E["over"] + 0.12, -27)
place(echo(net_hit()), E["net2"], -11)
place(band(impact(), None, 260), E["net2"], -17)

# PARTY: a handful of team-mates, the only noise in the ground
for k, (f, v) in enumerate(((210, (730, 1150, 2600)), (165, (600, 950, 2400)), (245, (780, 1250, 2700)), (190, (560, 880, 2350)))):
    for j in range(2):
        place(echo(shout(f * (1 + 0.07 * j), 0.62, v)), E["party"] + 0.02 + 0.09 * k + 0.6 * j, -25, pan=(-0.6, 0.6, -0.2, 0.35)[k], duck=True)
for k in range(6):
    place(thud(), E["party"] + 0.1 + 0.19 * k, -24, pan=(-1) ** k * 0.4)
place(pop(800, 1250), E["talk"] + 0.08, -23)
place(pop(1000, 1500), E["sorry"], -18)

# EMPTY: the music dies; crickets; then the camera falls out of the sky back to the first frame
place(crickets(E["dive"] - E["empty_in"] + 0.3), E["empty_in"] + 0.35, -29)
place(stft_whoosh(1.2, [(0, 250), (0.6, 1100), (1, 350)], env_peak=0.55, width_oct=1.3), E["rise"], -21)
place(stamp_slam(), E["zero"], -11)
place(band(impact(), None, 220), E["zero"], -17)
place(riser(DUR - E["dive"]), E["dive"], -23)
for k in range(5):
    place(thud(), DUR - 0.12 - 0.27 * k, -25 - 1.5 * k)

# music bed, ducked under the voice
mus = music()
rel = np.exp(-1 / (0.35 * SR))
env = signal.lfilter([1 - rel], [1, -rel], np.abs(voice))
duck = 1 - 0.55 * np.clip(env / (np.percentile(env, 95) + 1e-9), 0, 1)
mus *= duck
place(mus / (np.max(np.abs(mus)) + 1e-9), 0, -17.5)
print(f"music: {60 / BEAT:.1f} BPM, beats off the key moments by", " ".join(f"{(((t - GRID0) + BEAT / 2) % BEAT - BEAT / 2) * 1000:+.0f}ms" for t, _ in _KEYS))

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
