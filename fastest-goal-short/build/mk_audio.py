import re
src = open('../longest-goal-short/make_audio.py').read()
top = src[:src.index("# --------------------------------------------------------------------------- effects\n")]
top = top.replace('Sound design + mix for the longest-goal short','Sound design + mix for the fastest-goal short').replace('default_rng(96)','default_rng(369)').replace('Usage: python make_audio.py','Usage: node render.mjs events && python make_audio.py')
body = src[len(top):]
def fn(name):
    m = re.search(r'^def %s\(.*?(?=^(?:def |# -{10}|[A-Z_]+ = |_|[a-zA-Z]))' % name, body, re.S | re.M)
    return m.group(0).rstrip() + "\n\n\n"
fx = "# --------------------------------------------------------------------------- effects\n" + "".join(fn(n) for n in "kick stft_whoosh net_hit crowd roar pop impact riser whistle ding buzzer thud stamp_slam sparkle echo falling quake shout ticks gasp crash tape_stop".split())
mus_helpers = fn('midi') + "".join(fn(n) for n in "pluck fanfare put wput ramp".split())
mixhelp = "# --------------------------------------------------------------------------- mix\nL = np.zeros(N)\nR = np.zeros(N)\n\n\n" + fn('place')
voice = body[body.index('voice, vsr = sf.read'):body.index('ends = dict(zip')]
tail = body[body.index('# music bed, ducked under the voice'):]
new_fx = open('build/audio_fx.py').read(); music = open('build/audio_music.py').read(); mix = open('build/audio_mix.py').read()
open('make_audio.py','w').write(top + fx + new_fx + "\n\n# --------------------------------------------------------------------------- music: sunny and quick, 16 bars at about 135 BPM\n" + mus_helpers + music + "\n\n" + mixhelp + voice + mix + "\n" + tail)
