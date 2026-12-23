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

