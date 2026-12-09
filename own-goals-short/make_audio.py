"""Sound design + mix for the own-goals short -> build/mix.wav (48 kHz stereo).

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
rng = np.random.default_rng(149)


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



# --------------------------------------------------------------------------- effects new in this video
def stamp_slam():
    """A rubber stamp hitting paper: a short low thump plus a papery slap."""
    t = T(int(0.4 * SR))
    body = np.sin(2 * np.pi * (60 + 120 * np.exp(-t / 0.012)) * t) * np.exp(-t / 0.07)
    slap = band(noise(0.4), 500, 3500) * np.exp(-t / 0.018)
    return norm(body + 0.7 * norm(slap))


def clang():
    """Metal trophy hitting the floor: inharmonic partials ringing out, plus a knock."""
    t = T(int(1.6 * SR))
    x = np.zeros(len(t))
    for f, a, d in ((415, 1, 0.9), (1093, 0.6, 0.6), (1712, 0.45, 0.45), (2538, 0.3, 0.3), (3327, 0.2, 0.22)):
        x += a * np.sin(2 * np.pi * f * (1 + 0.002 * np.sin(2 * np.pi * 5 * t)) * t) * np.exp(-t / d)
    knock = band(noise(1.6), 80, 900) * np.exp(-t / 0.03)
    return norm(norm(x) + 0.7 * norm(knock))


def drop_whistle(sec=0.32):
    """Cartoon falling tone for the map pin."""
    t = T(int(sec * SR))
    f = 1700 * (500 / 1700) ** (t / sec)
    return norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, t / 0.02) * np.minimum(1, (sec - t) / 0.03))


def snore(sec=0.9):
    t = T(int(sec * SR))
    x = band(noise(sec), 70, 600) * (0.55 + 0.45 * np.sin(2 * np.pi * 27 * t))
    return norm(x * np.sin(np.pi * t / sec) ** 2)


def fanfare():
    """Bright arpeggio + held major chord for the world record."""
    out = np.zeros(int(2.4 * SR))
    for k, n in enumerate((72, 76, 79, 84)):
        t = T(int(1.2 * SR))
        f = 440 * 2 ** ((n - 69) / 12)
        x = (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)) * np.exp(-t / 0.35) * np.minimum(1, t / 0.004)
        i0 = int(k * 0.075 * SR)
        out[i0:i0 + len(x)] += x
    t = T(len(out))
    chord = sum(np.sin(2 * np.pi * 440 * 2 ** ((n - 69) / 12) * t + n) for n in (60, 64, 67, 72))
    out += 0.25 * band(chord, None, 2500) * np.minimum(1, t / 0.25) * np.exp(-t / 1.1)
    return norm(out)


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


# --------------------------------------------------------------------------- music: sneaky, bouncy, a little absurd
def midi(n):
    return 440 * 2 ** ((n - 69) / 12)


def music():
    beat = 60 / 112
    bar = 4 * beat
    chords = [(57, 60, 64), (62, 65, 69), (64, 68, 71), (57, 60, 64)]  # Am Dm E Am
    out = np.zeros(N)
    t_all = T(N)
    nbars = int(np.ceil(DUR / bar)) + 1
    for b in range(nbars):
        ch = chords[b % 4]
        start = b * bar
        # staccato "tiptoe" bass on the 8ths: root, fifth, octave, fifth
        for k, iv in enumerate((0, 7, 12, 7, 0, 7, 12, 7)):
            ts = start + k * beat / 2
            i0 = int(ts * SR)
            if i0 >= N:
                break
            seg = int(0.2 * SR); tt = T(seg)
            f = midi(ch[0] - 24 + iv)
            note = (np.sin(2 * np.pi * f * tt) + 0.45 * np.sin(4 * np.pi * f * tt) + 0.2 * np.sin(6 * np.pi * f * tt)) * np.exp(-tt / 0.07) * np.minimum(1, tt / 0.004)
            j = min(N, i0 + seg)
            out[i0:j] += 0.075 * note[: j - i0]
        # pizzicato-ish plucks answering on the off-beats
        pat = [None, 2, None, 1, None, 2, 0, None]
        for k, ix in enumerate(pat):
            if ix is None:
                continue
            ts = start + k * beat / 2
            i0 = int(ts * SR)
            if i0 >= N:
                break
            seg = int(0.3 * SR); tt = T(seg)
            f = midi(ch[ix] + 12)
            note = (np.sin(2 * np.pi * f * tt) + 0.25 * np.sin(4 * np.pi * f * tt)) * np.exp(-tt / 0.09) * np.minimum(1, tt / 0.002)
            j = min(N, i0 + seg)
            out[i0:j] += 0.05 * note[: j - i0]
        # soft pad underneath
        seg = int((bar + 0.6) * SR); t = T(seg)
        env = np.minimum(1, t / 0.3) * np.minimum(1, np.maximum(0, (bar + 0.6 - t)) / 0.6)
        pad = sum(np.sin(2 * np.pi * midi(n) * 2 ** (d / 12) * t + n) for n in ch for d in (-0.07, 0.07))
        pad = band(pad, None, 1500) * env
        i0 = int(start * SR); j = min(N, i0 + seg)
        if i0 < N:
            out[i0:j] += 0.022 * pad[: j - i0]
        # light kick on 1 and 3, snap on 2 and 4
        for k in range(4):
            ts = start + k * beat
            i0 = int(ts * SR)
            if i0 >= N:
                break
            seg = int(0.3 * SR); tt = T(seg)
            if k % 2 == 0:
                note = np.sin(2 * np.pi * (48 + 60 * np.exp(-tt / 0.025)) * tt) * np.exp(-tt / 0.14)
                g = 0.13
            else:
                note = band(noise(0.3), 1200, 6000) * np.exp(-tt / 0.03)
                g = 0.05
            j = min(N, i0 + seg)
            out[i0:j] += g * note[: j - i0]
    # dropouts on the three big stamps, then back in
    g = np.ones(N)
    for t0, t1 in ((EV["twist_stamp"] - 0.05, EV["twist_stamp"] + 0.45), (EV["title_lost"] - 0.6, EV["title_lost"] + 0.5), (EV["banned"] - 0.05, EV["ban_3"] + 0.5)):
        g *= 1 - 0.85 * np.clip((t_all - t0) / 0.08, 0, 1) * np.clip(1 - (t_all - t1) / 0.3, 0, 1)
    g *= np.clip(t_all / 0.15, 0, 1)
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


def region(x, t0, t1, fade=0.15):
    n = int((t1 - t0) * SR)
    return fades(x[:n].copy(), fade, fade)


voice, vsr = sf.read("build/voice.wav")
voice = signal.resample_poly(voice, SR // vsr, 1)
voice = band(voice, 75, None)
voice = np.pad(voice, (0, max(0, N - len(voice))))[:N]

ends = dict(zip(EV["ids"], EV["cuts"][1:] + [DUR]))
# ambience per shot: a murmuring stadium (nobody is cheering these goals), sea air on the map, a quiet room for the trophy
AMB = {"hook": -32, "twist": -32, "why": -30, "protest": -33, "how": -33, "watch": -33, "rate": -42, "ban": -36, "record": -33}
for sid, g in AMB.items():
    t0, t1 = CUT[sid], ends[sid]
    place(region(crowd(t1 - t0 + 0.5, bright=0.3 if sid == "why" else 0.0), t0, t1 + 0.05), t0, g)
place(region(band(pink(ends["where"] - CUT["where"] + 0.5), 150, 1200), CUT["where"], ends["where"]), CUT["where"], -36)
place(region(room(ends["title"] - CUT["title"] + 0.5), CUT["title"], ends["title"]), CUT["title"], -40)

# transitions
for c in EV["ids"][1:]:
    place(stft_whoosh(0.4, [(0, 600), (0.7, 3000), (1, 1500)], env_peak=0.75), CUT[c] - 0.3, -24)

# HOOK: dribble, kick, the ball rips into the net right at the camera, scoreboard flips to 149
place(kick(), EV["hook_kick"], -9)
place(stft_whoosh(EV["hook_net"] - EV["hook_kick"] + 0.1, [(0, 300), (0.85, 2000), (1, 700)], env_peak=0.85, doppler=True, width_oct=1.3), EV["hook_kick"] + 0.03, -17)
place(net_hit(), EV["hook_net"], -9)
place(ding(1568), EV["hook_net"] + 0.02, -21)
place(pop(500, 380), EV["hook_zero"], -21)

# TWIST: own goal montage, stamp on each
for k, m in enumerate(EV["twist"]):
    place(kick(), m["kick"], -19)
    place(band(net_hit(), 1200, None), m["net"], -19, pan=(k - 1) * 0.3)
    if k < 2:
        place(stamp_slam(), m["net"], -19)
place(stamp_slam(), EV["twist_stamp"], -13)
place(band(impact(), None, 300), EV["twist_stamp"], -20)

# WHERE: pin drops onto Madagascar, date pops in
place(drop_whistle(), EV["pin"], -24)
place(thud(), EV["pin_land"], -15)
place(pop(900, 1300), EV["pin_land"] + 0.02, -22)
place(pop(1100, 1600), EV["date"], -20)

# WHY: referee's whistle, players shouting
place(whistle(0.6), CUT["why"] + 0.12, -20)
place(pop(800, 1200), EV["game_before"], -22)
for k in range(3):
    place(pop(600 + 150 * k, 900 + 200 * k), EV["furious"] + 0.08 * k, -22, pan=(k - 1) * 0.5)
place(pop(1200, 1700), EV["referee"], -22)

# TITLE: trophy tips off the stand and clangs on the floor
place(stft_whoosh(0.5, [(0, 300), (1, 1200)], env_peak=0.9, width_oct=1.0), EV["trophy_tip"], -24)
place(clang(), EV["trophy_land"], -14, pan=0.25)
place(stamp_slam(), EV["title_lost"], -11)
place(womp(), EV["title_lost"] + 0.15, -21)

# PROTEST: kick-off whistle, stamp, the ball booted back toward their own goal
place(whistle(0.45), EV["whistle"], -22)
place(stamp_slam(), EV["protest_stamp"], -16)
place(kick(), EV["protest_kick"], -16)
place(stft_whoosh(0.6, [(0, 1500), (1, 400)], env_peak=0.15, width_oct=1.2), EV["protest_kick"] + 0.02, -21)

# HOW: fast-forward, own goal after own goal, scoreboard ticking up
place(whir(ends["how"] - CUT["how"] - 0.05), CUT["how"], -28)
for k, m in enumerate(EV["how"]):
    place(kick(), m["kick"], -19)
    place(band(net_hit(), 1000, None), m["net"], -17, pan=[0, -0.3, 0.3][k % 3])
    place(tick(), m["net"] + 0.05, -20)

# WATCH: one more goal; a bored Adema player snoozes
place(kick(), EV["watch_kick"], -15)
place(net_hit(), EV["watch_net"], -13)
place(snore(0.9), EV["zzz"], -25, pan=0.3)

# RATE: the dial clicks round to 36 seconds, then a goal
n = 36
for k in range(n):
    u = k / n
    place(tick(), EV["rate_sweep"] + (EV["rate_36"] - EV["rate_sweep"]) * (1 - (1 - u) ** 1.0), -27)
place(ding(1760), EV["rate_36"], -18)
place(net_hit(), EV["rate_36"], -17)
place(pop(900, 1300), EV["rate_intro"], -23)

# BAN
place(pop(700, 1000), EV["ban_coach"], -22)
place(stamp_slam(), EV["banned"], -9)
place(impact(), EV["banned"], -17)
place(thud(), EV["ban_3"], -17)
place(womp(), EV["ban_3"] + 0.25, -22)

# RECORD
place(fanfare(), EV["record"], -16)
place(sparkle(1.6), EV["record"] + 0.2, -27)

# music bed, ducked under the voice
mus = music()
rel = np.exp(-1 / (0.35 * SR))
env = signal.lfilter([1 - rel], [1, -rel], np.abs(voice))
duck = 1 - 0.55 * np.clip(env / (np.percentile(env, 95) + 1e-9), 0, 1)
mus *= duck
place(mus / (np.max(np.abs(mus)) + 1e-9), 0, -20)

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
    print(f"  {seg['id']:8s} voice above music+fx: median {med:5.1f} dB, worst 10% {lo10:5.1f} dB")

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
