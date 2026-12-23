"""Sound design + mix for the fastest-goal short -> build/mix.wav (48 kHz stereo).

Every effect is synthesized here (no samples), timed from build/events.json,
which the 3D scene exports so sounds land on the exact frames.
Usage: node render.mjs events && python make_audio.py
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
rng = np.random.default_rng(369)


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


def echo(x, taps=((0.16, 0.34), (0.33, 0.2), (0.52, 0.11), (0.74, 0.06)), lp=1800):
    """An empty stadium talks back: slaps off the bare stands, duller every time."""
    out = np.concatenate([x, np.zeros(int(1.0 * SR))])
    for d, g in taps:
        i0 = int(d * SR)
        out[i0:i0 + len(x)] += g * band(x, 120, lp)
    return out


def falling(sec, f0=1500, f1=420):
    """The classic whistle of something big dropping out of the sky."""
    t = T(int(sec * SR))
    f = f0 * (f1 / f0) ** (t / sec) * (1 + 0.012 * np.sin(2 * np.pi * 7 * t))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.25 * band(noise(sec), 600, 3000)
    return norm(x * np.minimum(1, t / 0.05) * np.minimum(1, (sec - t) / 0.02))


def quake(sec=2.6):
    """Something enormous hitting the ground."""
    t = T(int(sec * SR))
    sub = np.sin(2 * np.pi * np.cumsum(30 + 55 * np.exp(-t / 0.08)) / SR) * np.exp(-t / 0.75)
    rub = band(noise(sec), 35, 420) * np.exp(-t / 0.4) + 0.35 * band(noise(sec), 300, 2200) * np.exp(-t / 0.1)
    deb = np.zeros(len(t))
    idx = (rng.uniform(0.03, 1.0, 70) ** 1.6 * 1.6 * SR).astype(int)
    deb[idx] = rng.uniform(0.2, 1, 70)
    return norm(sub + 0.9 * norm(rub) + 0.25 * norm(band(deb, 300, 2500) * np.exp(-t / 0.5)))


def shout(f0, sec=0.7, vowel=(730, 1150, 2600), bend=0.25):
    """A distant team-mate yelling: a buzzy voice through vowel resonances (nobody real)."""
    t = T(int(sec * SR))
    f = f0 * (1 + bend * np.sin(np.pi * np.minimum(1, t / sec) ** 0.7)) * (1 + 0.012 * np.sin(2 * np.pi * 6.5 * t))
    src_ = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR) + 0.25 * noise(sec)[: len(t)]
    x = sum(g * band(src_, v * 0.88, v * 1.12) for v, g in zip(vowel, (1, 0.7, 0.35)))
    return norm(x * np.minimum(1, t / 0.05) * np.minimum(1, (sec - t) / 0.2))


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


# --------------------------------------------------------------------------- effects new in this video
def tick(hi=False, big=False):
    """One tick of a stopwatch: a tiny metal click with a bit of body."""
    t = T(int(0.09 * SR))
    f = 2350 if hi else 1750
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.007) + 0.6 * np.sin(2 * np.pi * f * 1.52 * t) * np.exp(-t / 0.004) + 0.5 * band(noise(0.09), 3000, 9000) * np.exp(-t / 0.002)
    if big:
        x += 0.9 * np.sin(2 * np.pi * 420 * t) * np.exp(-t / 0.02)
    return norm(x)


def pistol():
    """The starter's gun."""
    t = T(int(0.7 * SR))
    x = band(noise(0.7), 300, 9000) * np.exp(-t / 0.018) + 0.5 * band(noise(0.7), 80, 900) * np.exp(-t / 0.06) + 0.15 * band(noise(0.7), 400, 3000) * np.exp(-t / 0.2)
    return norm(x)


def tune(notes):
    """The goalie whistling to himself: a breathy sine with vibrato. notes = [(start, midi, length)]"""
    out = np.zeros(int((max(s + d for s, _, d in notes) + 0.2) * SR))
    for s, n, d in notes:
        t = T(int(d * SR))
        f = 440 * 2 ** ((n - 69) / 12) * (1 + 0.012 * np.sin(2 * np.pi * 6 * t)) * (1 - 0.05 * np.exp(-t / 0.02))
        x = (np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.06 * band(noise(d), 1500, 5000)[: len(t)]) * np.minimum(1, t / 0.02) * np.minimum(1, (d - t) / 0.04)
        i0 = int(s * SR)
        out[i0:i0 + len(x)] += x
    return norm(out)


def aww(sec=1.1):
    """A whole crowd being disappointed: many buzzy voices sliding down together."""
    t = T(int(sec * SR))
    src_ = np.zeros(len(t))
    for _ in range(26):
        f0 = rng.choice([110, 130, 165, 196, 220, 262]) * rng.uniform(0.94, 1.06)
        f = f0 * (1.12 - 0.3 * (t / sec) ** 1.3) * (1 + 0.012 * np.sin(2 * np.pi * rng.uniform(4, 6.5) * t + rng.uniform(0, 6)))
        d = rng.uniform(0, 0.09)
        src_ += signal.sawtooth(2 * np.pi * np.cumsum(f) / SR + rng.uniform(0, 6)) * (t > d)
    src_ += 4 * noise(sec)[: len(t)]
    x = sum(g * band(src_, v * 0.85, v * 1.15) for v, g in ((640, 1), (980, 0.75), (2450, 0.2)))
    return norm(x * np.minimum(1, t / 0.12) * np.minimum(1, (sec - t) / 0.4))


def clang():
    """Two giant stopwatches landing on the grass."""
    t = T(int(1.3 * SR))
    ring = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for a, f, d in ((1, 311, 0.35), (0.7, 523, 0.3), (0.5, 847, 0.2), (0.35, 1310, 0.14), (0.25, 2120, 0.09)))
    body = np.sin(2 * np.pi * (44 + 70 * np.exp(-t / 0.03)) * t) * np.exp(-t / 0.22)
    return norm(0.55 * norm(ring) + body + 0.5 * norm(band(noise(1.3), 80, 900) * np.exp(-t / 0.07)))


def bell():
    """A stopwatch stopping: a proud double ding."""
    out = np.zeros(int(1.5 * SR))
    for s, f in ((0, 1396.9), (0.085, 2093.0)):
        x = ding(f)
        out[int(s * SR):int(s * SR) + len(x)] += x
    return norm(out)



# --------------------------------------------------------------------------- music: sunny and quick, 16 bars at about 135 BPM
def midi(n):
    return 440 * 2 ** ((n - 69) / 12)


# Exactly 12 bars fit in the video, so the music loops without a seam when the video restarts.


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


def ramp(points):
    """Piecewise-linear gain curve through (time, gain) points."""
    tx, gy = zip(*points)
    return np.interp(T(N), tx, gy)


# Exactly 16 bars fit in the video, so the music loops without a seam when the video restarts.
BAR = DUR / 16
BEAT = BAR / 4
STEP = BEAT / 4
_KEYS = [(EV["kick"], 1), (EV["goal"], 3), (EV["party"], 1.5), (EV["boom"], 2), (EV["land"], 2), (EV["stop"], 1), (EV["board"], 1)]
_ph = np.linspace(0, BEAT, 400, endpoint=False)
_err = [sum(w * min((t - p) % BEAT, BEAT - (t - p) % BEAT) ** 2 for t, w in _KEYS) for p in _ph]
GRID0 = _ph[int(np.argmin(_err))] - BAR
CHORDS = [  # F major: F  C  Dm  Bb
    dict(bass=41, arp=(65, 69, 72, 77)), dict(bass=36, arp=(64, 67, 72, 76)), dict(bass=38, arp=(62, 65, 69, 74)), dict(bass=34, arp=(62, 65, 70, 74)),
]


def music_stems():
    drums, bass, strings, big = (np.zeros(N) for _ in range(4))
    tk = T(int(0.35 * SR))
    kick_m = np.sin(2 * np.pi * np.cumsum(48 + 100 * np.exp(-tk / 0.017)) / SR) * np.exp(-tk / 0.12)
    tt = T(int(0.2 * SR))
    clap = sum(band(noise(0.2), 900, 5000) * np.exp(-np.maximum(0, tt - d) / 0.03) * (tt >= d) for d in (0, 0.011, 0.022))
    hat = band(noise(0.05), 7500, None) * np.exp(-T(int(0.05 * SR)) / 0.01)
    plucks = {}
    for b in range(16):
        start = GRID0 + b * BAR
        ch = CHORDS[b % 4]
        for s in range(16):
            ts = start + s * STEP
            if s % 4 == 0:
                wput(drums, kick_m, ts, 0.55)
            if s in (4, 12):
                wput(drums, clap, ts, 0.2)
            wput(drums, hat, ts, 0.085 if s % 4 == 2 else 0.025)
            if s in (0, 3, 6, 8, 11, 14):  # bouncy bass
                tb = T(int(0.26 * SR))
                f = midi(ch["bass"] + (12 if s in (3, 11) else 0))
                wput(bass, (np.sin(2 * np.pi * f * tb) + 0.45 * np.sin(4 * np.pi * f * tb) + 0.2 * np.sin(6 * np.pi * f * tb)) * np.exp(-tb / 0.13) * np.minimum(1, tb / 0.005) * np.minimum(1, (0.26 - tb) / 0.03), ts, 0.32)
            if s % 2 == 0:
                n = ch["arp"][(0, 2, 3, 2, 1, 3, 2, 3)[s // 2]] + (12 if s in (4, 12) else 0)
                plucks.setdefault(n, pluck(n, 0.5, 0.7))
                wput(strings, plucks[n], ts, 0.17)
            if s in (2, 6, 10, 14):  # the bright off-beat chords for the goal, the record and the party
                for n in ch["arp"]:
                    td = T(int(0.3 * SR))
                    wput(big, band(signal.sawtooth(2 * np.pi * midi(n) * td) + signal.sawtooth(2 * np.pi * midi(n) * 1.006 * td), 250, 3200) * np.exp(-td / 0.1) * np.minimum(1, td / 0.005), ts, 0.045)
    return drums, bass, strings, big


def music():
    drums, bass, strings, big = music_stems()
    E = EV
    g_big = ramp([(0, 0), (E["goal"] - 0.02, 0), (E["goal"], 1), (CUT["bolt"] - 0.02, 1), (CUT["bolt"], 0.3), (CUT["how"], 0), (E["wide"], 0), (E["wide"] + 0.01, 1), (CUT["old"], 0), (E["stop"], 0), (E["stop"] + 0.01, 1), (E["twist"], 1), (DUR, 0)])
    g_drum = ramp([(0, 0.55), (E["goal"] - 0.02, 0.55), (E["goal"], 1), (CUT["how"], 1), (CUT["how"] + 0.01, 0.35), (E["boom"], 0.35), (E["boom"] + 0.01, 1), (CUT["old"], 1), (CUT["old"] + 0.01, 0.3), (E["land"], 0.3), (E["land"] + 0.01, 1), (DUR - 0.01, 0.8), (DUR, 0.55)])
    mus = drums * g_drum + bass + strings + big * g_big
    mus, _ = tape_stop(mus, E["board"], 0.3)  # the music dies when he sees the score
    return mus * ramp([(0, 0.85), (E["goal"] - 0.16, 0.95), (E["goal"] - 0.12, 0.1), (E["goal"] - 0.01, 0.1), (E["goal"], 1),   # a breath right before the net
        (CUT["bolt"], 1), (CUT["bolt"] + 0.03, 0.35), (E["bolt_go"] - 0.01, 0.35), (E["bolt_go"], 1),
        (E["tap"], 0.95), (E["boom"] - 0.14, 0.8), (E["boom"] - 0.1, 0.0), (E["boom"] - 0.005, 0.0), (E["boom"], 1),
        (CUT["cup"], 0.9), (CUT["cup"] + 0.04, 0.1), (E["land"] - 0.01, 0.1), (E["land"], 1),
        (E["board"], 1), (E["board"] + 0.001, 0), (E["okay"], 0), (E["okay"] + 0.05, 0.5), (DUR, 0.85)])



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
E = EV


def looped(f, fade=1.2):
    """A long sound whose end runs into its start, so the loop has no seam."""
    x = f(DUR + fade)
    m = int(fade * SR)
    y = x[:N].copy()
    k = np.linspace(0, 1, m)
    y[:m] = y[:m] * np.sqrt(k) + x[N:N + m] * np.sqrt(1 - k)
    return y


# a full, happy ground on a sunny day
place(looped(lambda s: crowd(s, 0.2)) * ramp([(0, 0.8), (E["goal"], 1), (E["goal"] + 0.3, 1.8), (CUT["bolt"], 1.3), (CUT["how"], 0.6), (E["boom"], 0.7), (CUT["old"], 1.5), (CUT["cup"], 1.1), (CUT["win"], 1.2), (E["board"], 1.0), (E["board"] + 0.1, 0.35), (DUR, 0.8)]), 0, -27, duck=True)
for c in ("bolt", "how", "shot", "old", "win"):
    place(stft_whoosh(0.36, [(0, 600), (0.7, 3000), (1, 1500)], env_peak=0.75), CUT[c] - 0.27, -25)

# HOOK, in real time: whistle, tap, a huge strike, the ball in the air, a stopwatch ticking faster and faster... goal
place(whistle(0.2), 0.0, -24, pan=0.2)
place(thud(), 0.16, -22, pan=-0.3)
place(kick(), 0.02, -21, pan=-0.3)
place(kick(), E["kick"], -8)
place(band(impact(), None, 260), E["kick"], -18)
place(stft_whoosh(2.9, [(0, 2200), (0.25, 1200), (0.6, 700), (1, 1700)], env_peak=0.2, width_oct=1.2), E["kick"] + 0.05, -22, duck=True)
ts, k = 0.1, 0
while ts < E["goal"] - 0.05:
    place(tick(k % 2 == 0, big=ts > 2.6), ts, -23 + 2.5 * ts / 3.7, pan=0.25 * (-1) ** k)
    ts += 0.25 if ts < 2.6 else 0.125
    k += 1
place(riser(1.2), E["goal"] - 1.22, -26, duck=True)
place(net_hit(), E["net"], -9)
place(band(impact(), None, 300), E["goal"], -14)
place(bell(), E["goal"], -17)
place(roar(3.6, attack=0.12, decay=1.5), E["goal"] - 0.05, -15, duck=True)

# RECORD: from behind the net in slow motion, then confetti
place(stft_whoosh(0.7, [(0, 300), (0.8, 1300), (1, 380)], env_peak=0.8, width_oct=1.2, doppler=True), E["rec_net"] - 0.56, -20, duck=True)
place(net_hit(), E["rec_net"], -13)
place(thud(), 5.12, -14)
place(roar(2.0, attack=0.1, decay=1.0), E["party"], -18, duck=True)
place(stamp_slam(), E["stamp"], -9)
place(crash(1.6), E["stamp"], -25)
place(fanfare(77), E["stamp"] + 0.02, -20, duck=True)
place(sparkle(1.0), E["stamp"] + 0.1, -29)

# BOLT: gun, sprint, and the counter climbing from above
place(pistol(), E["bolt_go"], -13)
for k in range(8):
    place(thud(), E["bolt_go"] + 0.1 + 0.2 * k, -21 - 0.3 * k, pan=0.12 * (-1) ** k)
place(stft_whoosh(0.6, [(0, 500), (0.6, 2600), (1, 900)], env_peak=0.5), E["bolt_sky"] - 0.2, -20, duck=True)
place(ticks(E["bolt_sky"], E["bolt_stop"], 20), E["bolt_sky"], -25)
place(bell(), E["bolt_stop"], -20)
place(net_hit(), E["bolt_stop"], -21)
place(buzzer(0.22), E["bolt_stop"] + 0.3, -27)

# HOW: he spots something, and we fly down the pitch to a goalie whistling a tune
place(pop(500, 1100), CUT["how"] + 0.05, -17)
place(ding(1975), E["see"] + 0.05, -24)
place(sparkle(0.5), E["see"] + 0.05, -30)
place(stft_whoosh(0.62, [(0, 400), (0.5, 2400), (1, 600)], env_peak=0.5, width_oct=1.2), E["fly"] - 0.08, -19, duck=True)
place(tune([(0, 84, 0.16), (0.2, 81, 0.1), (0.32, 82, 0.1), (0.44, 84, 0.16), (0.66, 89, 0.3), (1.02, 88, 0.12), (1.16, 86, 0.12), (1.3, 84, 0.22)]), E["fly"] + 0.36, -29, pan=-0.25)
place(ticks(E["way"], E["way"] + 0.3, 9), E["way"], -26)
place(pop(1000, 1500), E["way"] + 0.18, -20, pan=0.3)

# SHOT: tap... (everything holds its breath) ...BOOM, then the big picture
place(kick(), E["tap"], -15, pan=0.1)
place(pop(700, 1000), E["tap"] + 0.02, -22)
for k in range(3):
    place(thud(), E["boom"] - 0.62 + 0.22 * k, -20)
place(riser(0.6), E["boom"] - 0.62, -25, duck=True)
place(kick(slow=True), E["boom"], -6)
place(impact(), E["boom"], -12, duck=True)
place(stft_whoosh(1.4, [(0, 2400), (0.3, 1300), (1, 400)], env_peak=0.18, width_oct=1.3), E["boom"] + 0.05, -18, duck=True)
place(stamp_slam(), E["mid"], -16)

# OLD: the ref's whistle falls out, he checks his watch
place(whistle(0.28) * np.linspace(1, 0.2, int(0.28 * SR)), CUT["old"] + 0.05, -26)
place(pop(1500, 700), E["drop"], -18)
place(tick(True), E["drop"] + 0.62, -20)
place(pop(900, 1300), E["look"], -21)
for k in range(3):
    place(tick(k % 2 == 0, big=True), E["look"] + 0.2 + 0.25 * k, -18, pan=0.3)
place(gasp(), E["stare"] - 0.1, -19)
place(ding(1318), E["stare"] + 0.04, -21)

# CUP: two giant stopwatches race
place(falling(E["land"] - CUT["cup"] + 0.02), CUT["cup"] - 0.02, -24)
place(clang(), E["land"], -11)
place(quake(1.7), E["land"], -15, duck=True)
place(ticks(E["go"], E["stop"], 16), E["go"], -27)
place(bell(), E["stop"], -19)
place(roar(1.0, attack=0.06, decay=0.5), E["stop"], -24, duck=True)
place(ticks(E["stop"], E["cup_end"], 32), E["stop"], -32)
place(pop(500, 350), E["cup_end"], -17)
place(ding(784), E["cup_end"], -21)

# WIN: a big party, then the scoreboard slams down
place(roar(2.4, attack=0.08, decay=2.0), CUT["win"], -21, duck=True)
for k, (f, v) in enumerate(((210, (730, 1150, 2600)), (165, (600, 950, 2400)), (245, (780, 1250, 2700)))):
    place(shout(f, 0.6, v), CUT["win"] + 0.05 + 0.13 * k, -30, pan=(-0.6, 0.6, -0.2)[k], duck=True)
place(falling(0.5), E["board"] - 0.52, -25)
place(quake(1.6), E["board"], -8, duck=True)
place(clang(), E["board"], -16)
place(aww(1.2), E["board"] + 0.22, -17, duck=True)
for k, n in enumerate((65, 64, 61)):
    place(pluck(n, 0.6), E["board"] + 0.36 + 0.2 * k, -18)

# LOOP: blink blink, "okay", and the camera swings back round to the very first frame
place(pop(1500, 2100), E["blink"], -20)
place(pop(1700, 2300), E["blink"] + 0.2, -20)
place(ding(1760), E["okay"] + 0.03, -22)
place(riser(DUR - E["swing"]), E["swing"], -23)
place(stft_whoosh(DUR - E["swing"], [(0, 300), (0.6, 1500), (1, 700)], env_peak=0.6, width_oct=1.3), E["swing"], -20, duck=True)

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
