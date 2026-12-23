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

