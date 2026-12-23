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
