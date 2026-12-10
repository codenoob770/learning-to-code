"""Sound design + mix for the Barbados v Grenada short -> build/mix.wav (48 kHz stereo).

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
rng = np.random.default_rng(1994)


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
def ooh(sec=1.6):
    """A whole stadium going 'ohhh?': dark vowel murmur that swells, then fades."""
    x = band(crowd(sec), 250, 1400, order=3)
    t = T(len(x))
    env = np.minimum(1, t / 0.35) ** 1.5 * np.exp(-np.maximum(0, t - 0.45) / 0.55)
    return norm(x * env)


def roll(sec):
    """Ball rolling across grass: a soft low rumble with a little flutter."""
    t = T(int(sec * SR))
    x = band(noise(sec), 60, 420) * (0.75 + 0.25 * np.sin(2 * np.pi * 11 * t))
    return norm(x * np.minimum(1, t / 0.03) * np.minimum(1, (sec - t) / 0.12))


def stampede(sec, n=60):
    """Lots of studs pounding the turf, heard from far away."""
    out = np.zeros(int(sec * SR))
    for _ in range(n):
        t = T(int(0.12 * SR))
        x = band(noise(0.12), 80, 700) * np.exp(-t / 0.025)
        i0 = int(rng.uniform(0, sec - 0.12) * SR)
        out[i0:i0 + len(x)] += x * rng.uniform(0.3, 1)
    t = T(len(out))
    return norm(out * np.minimum(1, t / 0.25) * np.minimum(1, (sec - t) / 0.3))


def heartbeat():
    """Lub-dub."""
    out = np.zeros(int(0.6 * SR))
    for st, a in ((0, 1.0), (0.17, 0.7)):
        t = T(int(0.3 * SR))
        x = np.sin(2 * np.pi * (45 + 25 * np.exp(-t / 0.02)) * t) * np.exp(-t / 0.07) * np.minimum(1, t / 0.004)
        i0 = int(st * SR)
        out[i0:i0 + len(x)] += a * x
    return norm(out)


def cha_ching():
    """Cash register: two bright dings on the notes of the chord underneath, plus coins."""
    out = np.zeros(int(1.5 * SR))
    for st, f in ((0, 2349), (0.09, 2794)):
        x = ding(f)
        i0 = int(st * SR)
        out[i0:i0 + len(x)] += x[: len(out) - i0]
    return norm(out + 0.35 * sparkle(1.5))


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


# --------------------------------------------------------------------------- music: sunny steel-pan soca (Barbados!)
def midi(n):
    return 440 * 2 ** ((n - 69) / 12)


_PAN = {}
def pan_note(n, dur=0.9):
    """A steel pan note: tuned fundamental, octave and twelfth, with the pan's quick pitch 'boing' and a stick strike."""
    if n in _PAN:
        return _PAN[n]
    f = midi(n)
    t = T(int(dur * SR))
    ph = 2 * np.pi * np.cumsum(f * (1 + 0.006 * np.exp(-t / 0.025))) / SR
    x = np.sin(ph) * np.exp(-t / 0.55) + 0.2 * np.sin(ph * 1.0035 + 0.4) * np.exp(-t / 0.5)
    x += 0.6 * np.sin(2.003 * ph) * np.exp(-t / 0.2)
    x += 0.3 * np.sin(2.998 * ph) * np.exp(-t / 0.11)
    x += 0.12 * np.sin(4.02 * ph) * np.exp(-t / 0.05)
    x += 0.12 * band(noise(dur), 1500, 5000) * np.exp(-t / 0.004)
    x = norm(x * np.minimum(1, t / 0.003) * np.minimum(1, (dur - t) / 0.05))
    _PAN[n] = x
    return x


def iron():
    """The 'engine room' brake drum: a short metallic clank."""
    t = T(int(0.15 * SR))
    x = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in ((1210, 1, 0.05), (2870, 0.7, 0.035), (4130, 0.5, 0.025), (5590, 0.3, 0.018)))
    return norm(x + 0.4 * band(noise(0.15), 3000, 9000) * np.exp(-t / 0.006))


# The tempo is chosen so that "genius" and the golden goal both land exactly on a downbeat.
BAR = (EV["win_net"] - EV["genius"]) / 11
BEAT = BAR / 4
STEP = BEAT / 4
GRID0 = EV["genius"] - 3 * BAR  # music is already mid-groove when the video starts (it loops)
CHORDS = [  # F  Bb  C  F   (I IV V I, sunny calypso changes)
    dict(bass=41, strum=(60, 65, 69), mel={0: 72, 3: 69, 6: 77, 8: 72, 10: 69, 12: 72, 14: 74}),
    dict(bass=46, strum=(62, 65, 70), mel={0: 74, 3: 70, 6: 77, 8: 74, 10: 77, 12: 74, 14: 72}),
    dict(bass=36, strum=(60, 64, 67), mel={0: 76, 3: 72, 6: 79, 8: 76, 10: 79, 12: 76, 14: 74}),
    dict(bass=41, strum=(60, 65, 69), mel={0: 77, 3: 72, 6: 81, 10: 77, 12: 72, 14: 76}),
]


def next_beat(t):
    return GRID0 + np.ceil((t - GRID0) / BEAT) * BEAT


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


def music_stems():
    drums, bass, pans, strum, lift = (np.zeros(N) for _ in range(5))
    kick_m = (lambda t: np.sin(2 * np.pi * (50 + 70 * np.exp(-t / 0.02)) * t) * np.exp(-t / 0.12))(T(int(0.35 * SR)))
    tt = T(int(0.2 * SR))
    clap = sum(band(noise(0.2), 900, 4500) * np.exp(-np.maximum(0, tt - d) / 0.03) * (tt >= d) for d in (0, 0.011, 0.022))
    hat = band(noise(0.06), 7000, None) * np.exp(-T(int(0.06 * SR)) / 0.015)
    ir = iron()
    for b in range(-2, int(np.ceil((DUR - GRID0) / BAR)) + 1):
        start = GRID0 + b * BAR
        if start > DUR:
            break
        ch = CHORDS[(b - 3) % 4]  # bar 3 (where "genius" lands) is the F chord
        for s in range(16):
            ts = start + s * STEP
            if s % 4 == 0:
                put(drums, kick_m, ts, 0.5)  # four on the floor
            if s in (4, 12):
                put(drums, clap, ts, 0.22)
            put(drums, hat, ts, 0.09 if s % 4 == 2 else 0.035)
            if s in (2, 6, 10, 14):
                put(drums, ir, ts, 0.05)
            elif s in (3, 11):
                put(drums, ir, ts, 0.025)
            # bouncy soca bass: root, root, fifth / root, octave, fifth
            bn = {0: 0, 3: 0, 6: 7, 8: 0, 11: 12, 14: 7}.get(s)
            if bn is not None:
                f = midi(ch["bass"] + bn)
                tb = T(int(0.28 * SR))
                note = (np.sin(2 * np.pi * f * tb) + 0.35 * np.sin(4 * np.pi * f * tb) + 0.12 * np.sin(6 * np.pi * f * tb)) * np.exp(-tb / 0.16) * np.minimum(1, tb / 0.004)
                put(bass, note, ts, 0.36)
            if s in ch["mel"]:
                put(pans, pan_note(ch["mel"][s]), ts, 0.16)
                put(lift, pan_note(ch["mel"][s] + 12), ts + 0.004, 0.08)
            if s in (2, 6, 10, 14):  # the double-seconds strumming chords on the off-beats
                for k, n in enumerate(ch["strum"]):
                    put(strum, pan_note(n), ts + 0.006 * k, 0.045)
    return drums, bass, pans, strum, lift


def ramp(points):
    """Piecewise-linear gain curve through (time, gain) points."""
    tx, gy = zip(*points)
    return np.interp(T(N), tx, gy)


def music():
    drums, bass, pans, strum, lift = music_stems()
    # tension in the split screen: the melody steps back, only the groove keeps going
    mel_g = ramp([(0, 1), (EV["both_in"] - 0.05, 1), (EV["both_in"] + 0.3, 0.2), (EV["win_net"] - 0.02, 0.2), (EV["win_net"], 1), (DUR, 1)])
    lift_g = ramp([(0, 0), (EV["win_net"] - 0.02, 0), (EV["win_net"], 1), (EV["loop_rewind"], 1), (EV["loop_rewind"] + 0.3, 0), (DUR, 0)])
    mus = drums + bass + (pans + strum) * mel_g + lift * lift_g
    # muffled, "under the desk" while the rule is explained in the studio
    lp = band(mus, None, 650, order=4)
    w = ramp([(0, 0), (CUT["rule"] - 0.03, 0), (CUT["rule"] + 0.12, 1), (CUT["og"] - 0.2, 1), (CUT["og"], 0), (DUR, 0)])
    mus = mus * (1 - w) + 1.6 * lp * w
    # the record stops on "on purpose" and comes back on "genius"
    mus, i_stop = tape_stop(mus, EV["purpose"], 0.32)
    g = ramp([(0, 0), (0.12, 1), (EV["purpose"], 1), (EV["purpose"] + 0.001, 0), (EV["genius"] - 0.03, 0), (EV["genius"], 1),
              # drops out on "BOTH!", back in on the beat after the whistle
              (EV["both_stamp"] - 0.04, 1), (EV["both_stamp"], 0), (next_beat(EV["whistle"]) - 0.03, 0), (next_beat(EV["whistle"]), 1),
              # cut under the tape rewind, back for the loop
              (EV["loop_rewind"] - 0.02, 1), (EV["loop_rewind"] + 0.08, 0), (next_beat(EV["this_"]) - 0.03, 0), (next_beat(EV["this_"]), 1), (DUR, 1)])
    return mus * g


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
# ambience per shot: a small packed stadium; the versus screen and the studio are quiet rooms
AMB = {"hook": -31, "genius": -32, "late": -30, "og": -31, "either": -32, "both": -30, "win": -30, "loop": -33}
for sid, g in AMB.items():
    t0, t1 = CUT[sid], ends[sid]
    x = crowd(t1 - t0 + 0.5, bright=0.25 if sid in ("late", "win") else 0.0, lofi=sid == "either")
    place(region(x, t0, t1 + 0.05), t0, g)
for sid in ("need", "rule"):
    place(region(room(ends[sid] - CUT[sid] + 0.5), CUT[sid], ends[sid]), CUT[sid], -40)

# transitions (the loop has its own tape rewind)
for c in EV["ids"][1:-1]:
    place(stft_whoosh(0.4, [(0, 600), (0.7, 3000), (1, 1500)], env_peak=0.75), CUT[c] - 0.3, -24)

# HOOK: a Barbados player smashes it into his OWN net; the crowd goes "ohhh?"; the record stops
place(pop(900, 1300), wordT("hook", "team") - 0.15, -24)
place(kick(), EV["hook_kick"], -9)
place(stft_whoosh(EV["hook_net"] - EV["hook_kick"] + 0.1, [(0, 300), (0.85, 2000), (1, 700)], env_peak=0.85, doppler=True, width_oct=1.3), EV["hook_kick"] + 0.03, -17)
place(net_hit(), EV["hook_net"], -9)
place(pop(700, 1000), EV["hook_net"] + 0.05, -24)  # scoreboard flips to 2-2
place(ooh(1.8), EV["hook_net"] + 0.08, -20, duck=True)
place(stamp_slam(), EV["purpose"], -11)
place(band(impact(), None, 300), EV["purpose"], -21)

# GENIUS: light bulb
place(ding(1760), EV["genius"], -17)
place(sparkle(1.2), EV["genius"] + 0.05, -26)

# NEED: versus screen
place(stft_whoosh(0.45, [(0, 400), (1, 2500)], env_peak=0.8), EV["need_in"] - 0.05, -23, pan=-0.4)
place(stft_whoosh(0.45, [(0, 400), (1, 2500)], env_peak=0.8), EV["need_in"] - 0.02, -23, pan=0.4)
place(pop(1100, 1600), EV["year"], -21)
place(pop(800, 1200), EV["brb"], -22, pan=-0.35)
place(pop(800, 1200), EV["grn"], -22, pan=0.35)
place(stamp_slam(), EV["need_stamp"], -12)

# LATE: Grenada pull one back
place(kick(), EV["late_kick"], -12)
place(stft_whoosh(EV["late_net"] - EV["late_kick"] + 0.1, [(0, 300), (0.85, 1800), (1, 700)], env_peak=0.85, doppler=True, width_oct=1.3), EV["late_kick"] + 0.03, -19)
place(thud(), EV["late_kick"] + 0.55, -19, pan=-0.3)
place(net_hit(), EV["late_net"], -11)
place(roar(2.0, attack=0.2, decay=1.0), EV["late_net"] + 0.05, -21, duck=True)
place(pop(700, 1000), EV["late_net"] + 0.05, -24)
place(stamp_slam(), EV["not_enough"], -12)
place(band(impact(), None, 250), EV["not_enough"], -22)

# RULE: the golden ball rises, then splits in two
place(riser(1.4), EV["rule_rise"] + 0.05, -27)
place(pop(1000, 1400), EV["rule_goal"], -21)
place(pop(1200, 1700), EV["rule_extra"], -21)
place(cha_ching(), EV["rule_double"], -17)

# OG: keeper rolls it out, the defender takes a touch and smashes it into his own net on purpose
place(roll(0.6), CUT["og"], -24)
place(band(kick(), 200, None), EV["og_pass"] + 0.65, -24)  # first touch
place(kick(), EV["og_kick"], -11)
place(stft_whoosh(EV["og_net"] - EV["og_kick"] + 0.1, [(0, 300), (0.85, 1800), (1, 700)], env_peak=0.85, doppler=True, width_oct=1.3), EV["og_kick"] + 0.03, -18)
place(net_hit(), EV["og_net"], -10)
place(ooh(1.8), EV["og_net"] + 0.1, -19, duck=True)
place(pop(700, 1000), EV["og_net"] + 0.05, -24)
place(stamp_slam(), EV["et_stamp"], -12)
place(whistle(0.5), EV["et_stamp"] + 0.25, -24)

# EITHER: the whole pitch from above; arrows to both nets
place(stampede(EV["out_stamp"] - EV["either_go"] + 0.9), EV["either_go"], -22)
place(stft_whoosh(0.4, [(0, 700), (1, 2500)], env_peak=0.8), EV["either_a"] - 0.1, -22, pan=-0.5)
place(stft_whoosh(0.4, [(0, 700), (1, 2500)], env_peak=0.8), EV["either_b"] - 0.1, -22, pan=0.5)
place(stamp_slam(), EV["out_stamp"], -12)
place(buzzer(0.4), EV["out_stamp"] + 0.05, -25)

# BOTH: split screen, heartbeat, then "BOTH!"
for k in range(2):
    place(heartbeat(), EV["both_in"] + 0.25 + 0.68 * k, -16)
place(stamp_slam(), EV["both_stamp"], -9)
place(impact(), EV["both_stamp"], -17)

# WIN: whistle for extra time, then the golden goal
place(whistle(0.6), EV["whistle"], -24)
place(kick(), EV["win_kick"], -14)
place(stft_whoosh(EV["win_net"] - EV["win_kick"] + 0.1, [(0, 300), (0.85, 2200), (1, 800)], env_peak=0.85, doppler=True, width_oct=1.3), EV["win_kick"] + 0.03, -19)
place(thud(), EV["win_kick"] + 0.62, -21, pan=0.3)
place(net_hit(), EV["win_net"], -13)
place(crash(2.2), EV["win_net"], -23)
place(roar(3.6, attack=0.15, decay=1.8), EV["win_net"] + 0.05, -18, duck=True)
place(fanfare(), EV["win_net"] + 0.08, -23)
place(stamp_slam(), EV["win_net"] + 0.05, -18)
place(sparkle(1.6), EV["win_net"] + 0.2, -29)
place(pop(900, 1400), EV["won"], -21)
place(ding(2093), EV["won"] + 0.02, -25)

# LOOP: rewind back to the start
place(tape_rewind(0.75), EV["loop_rewind"], -18)
place(pop(1100, 1600), EV["this_"], -21)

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

w = int(0.1 * SR)
for k in range(int(CUT["win"] * 10), int(ends["win"] * 10)):
    i0 = k * w
    vv = np.sqrt(np.mean((voice[i0:i0 + w] * db(-1)) ** 2)); bb = np.sqrt(np.mean(bgm[i0:i0 + w] ** 2))
    if vv > 0.02 and 20 * np.log10(vv / (bb + 1e-9)) < 3:
        print(f"    low at {k / 10:.1f}s: {20 * np.log10(vv / (bb + 1e-9)):.1f} dB")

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
