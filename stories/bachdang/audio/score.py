# Original score for "Bạch Đằng 938": a small war band in D minor pentatonic (D F G A C), 96 bpm, synthesized with
# the skill's own dsp.py / instruments.py. Every hit sits on a picture event from timeline.json (exported from
# src/videos/bachdang/story.ts with export_timeline.ts), so a new voice take only needs a new export.
# Colours: plucked zither-like strings (pluck, bright), bamboo flute (fife), war drums (timpani + snare), gong
# (cymbal), low brass for the Han fleet. Shape:
# hammer thocks on every stake blow | flood swell | tense pluck ostinato (citadel) | Han brass theme + gong (king) |
# breathing pad with the water | comic horn laughs (scorn) | flute motif under Ngô Quyền's line | DROPOUT + deep pad
# (under the water) | pluck run + fake "wah" on "giả vờ thua" | Han march drums for the chase | ticking ebb, a glock
# note per stake tip | brass swell + stab on "rừng cọc" | sneaky tuba (king waits) | war drum hits on "đánh" + battle
# motif | stab on "thủng", falling brass on "chìm" | sad wah on "khóc" | F major fanfare at Cổ Loa | coda: flute
# motif, hammer thocks on the new stake, final D chord on the last word, rings to the last frame.
# usage: python stories/bachdang/audio/score.py  (writes stem_music_raw.wav + music_cues.json)
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import numpy as np
from dsp import SR, ns, rng, pan, place, dbg, make_ir, convolve_st, integrated, hp, write_wav
import instruments as I

TL = json.load(open(os.path.join(HERE, "timeline.json"), encoding="utf-8"))
FPS = TL["fps"]
E = {k: v / FPS for k, v in TL["T"].items()}             # event times (s)
BEAT = [b / FPS for b in TL["beats"]]                      # beat starts (s), index 0 = beat 1
WORDS = json.load(open(os.path.join(HERE, "..", "voice", "words.json"), encoding="utf-8"))
LAST_WORD_END = WORDS[-1]["e"]
DUR = TL["duration"] / FPS
N = ns(DUR)
Q = 0.625                                                  # quarter note at 96 bpm
F = I.m2f
R = rng(938)


def _r():
    return rng(int(R.integers(1 << 30)))


class Band:
    def __init__(self):
        self.tr, self.cues = {}, []

    def add(self, name, x, t, p=0.0, g=1.0):
        if t < 0 or t >= DUR:
            return
        if name not in self.tr:
            self.tr[name] = np.zeros((2, N))
        place(self.tr[name], pan(x, p) if np.ndim(x) == 1 else x, t, g)

    def cue(self, t, text):
        self.cues.append((round(t, 2), round(t * FPS), text))

    def mute(self, t0, t1, fade=0.03):
        m = np.ones(N)
        a, b, f = ns(t0), ns(t1), ns(fade)
        m[a - f:a] = np.linspace(1, 0, f)
        m[a:b] = 0
        for k in self.tr:
            self.tr[k] *= m[None, :]


# chords: (bass midi, upper voicing)
CH = {"Dm": (38, [62, 65, 69]), "Dm9": (38, [62, 65, 69, 76]), "C": (36, [60, 64, 67]), "Bb": (34, [62, 65, 70]),
      "Gm": (43, [62, 67, 70]), "Am": (45, [60, 64, 69]), "F": (41, [60, 65, 69]), "Dsus": (38, [62, 67, 69]),
      "Eb": (39, [63, 67, 70]), "D": (38, [62, 66, 69])}
PENT = [62, 65, 67, 69, 72, 74, 77, 79, 81, 84]          # D minor pentatonic
# Ngô Quyền's motif on the flute (quarter offset, length in quarters, midi)
MOTIF = [(0, .5, 74), (.5, .5, 77), (1, 1, 79), (2, .5, 81), (2.5, .5, 79), (3, 1, 77), (4, .5, 74), (4.5, .5, 72), (5, 1.5, 74)]
MOTIF_MAJOR = [(0, .5, 72), (.5, .5, 74), (1, 1, 77), (2, .5, 79), (2.5, .5, 81), (3, 1, 84), (4, .5, 81), (4.5, .5, 79), (5, 2, 77)]


def motif(b, t0, notes=MOTIF, inst="fife", vel=0.5, tr=0, p=0.15, upto=None):
    for (o, d, m) in notes:
        if upto is not None and o >= upto:
            break
        t = t0 + o * Q
        if inst == "fife":
            b.add("fife", I.fife(F(m + tr), d * Q * 0.95, vel * R.uniform(0.92, 1.05), _r()), t, p)
        elif inst == "glock":
            b.add("glock", I.glock(F(m + tr), vel * R.uniform(0.92, 1.05), _r()), t, p)
        else:
            b.add("zither", I.pluck(F(m + tr), vel, _r(), dur=1.2, bright=0.85, pos=0.12), t, p)


def ostinato(b, t0, t1, chords, vel=0.5, step=0.5):
    """zither ostinato: root - fifth - octave - pentatonic neighbour, eighth notes, one chord per bar"""
    t, i = t0, 0
    while t < t1 - 1e-6:
        bass, up = CH[chords[(i // 8) % len(chords)]]
        pat = [bass + 12, bass + 19, bass + 24, up[-1], bass + 24, bass + 19, up[1], bass + 19]
        m = pat[i % 8]
        b.add("zither", I.pluck(F(m), vel * (1.0 if i % 2 == 0 else 0.7) * R.uniform(0.9, 1.05), _r(), dur=0.6, bright=0.8, pos=0.12), t, -0.2 + 0.4 * ((i % 4) / 3))
        t += step * Q
        i += 1


def drums(b, t0, t1, vel=0.6, pattern="march"):
    """war drums: low drum (timpani) on 1 and 3 (+ the 'and' of 4 in battle), snare ruffs on 2 and 4"""
    t, k = t0, 0
    while t < t1 - 1e-6:
        beat = k % 4
        if beat in (0, 2):
            b.add("drum", I.timpani(F(38 if beat == 0 else 45), vel, _r(), dur=1.0), t, -0.1)
        else:
            b.add("snare", I.snare(vel * 0.55, _r(), tune=0.8), t, 0.1)
        if pattern == "battle":
            b.add("drum", I.timpani(F(38), vel * 0.7, _r(), dur=0.6), t + 0.5 * Q, -0.1)
        t += Q
        k += 1


def thock(b, t, vel=0.6):
    """a wooden mallet on a stake: dull low drum + a short brush"""
    b.add("drum", I.timpani(F(33), vel, _r(), dur=0.5), t, -0.05)
    b.add("brush", I.brush(vel * 0.8, _r(), dur=0.12), t, 0.05)


def wah(b, t, root=57, vel=0.6):
    b.add("horn", I.brass(F(root), 0.28, vel, _r(), "horn", scoop=-15), t, 0.15)
    b.add("horn", I.brass(F(root - 1), 0.6, vel * 0.9, _r(), "horn", scoop=-10, fall=-180), t + 0.32, 0.15)


def stab(b, t, chord, vel=0.75, cym=0.0):
    bass, up = CH[chord]
    for m in up + [up[0] + 12]:
        b.add("stab", I.brass(F(m), 0.24, vel, _r(), "stab", scoop=-12), t, (m - 68) / 20)
    b.add("drum", I.timpani(F(bass + 12 if bass < 40 else bass), vel * 0.9, _r()), t, -0.1)
    if cym:
        b.add("gong", I.cymbal(cym, _r(), dur=2.6, bright=0.6), t, 0.0)


def padc(b, t0, t1, names, vel=0.45, att=0.4, warm=900.0):
    seg = (t1 - t0) / len(names)
    for k, nm in enumerate(names):
        bass, up = CH[nm]
        b.add("pad", I.pad([F(m) for m in [bass + 12] + up], seg + 0.1, vel, _r(), att=att if k == 0 else 0.15, rel=0.6, warm=warm), t0 + k * seg, 0.0)


def han_theme(b, t0, vel=0.6, n=2):
    """the Han fleet: heavy low brass, a half-step menace (D - Eb - D), tuba doubling"""
    for r in range(n):
        tt = t0 + r * 4 * Q
        for (o, d, m) in [(0, 1, 50), (1, 1, 51), (2, 2, 50)]:
            b.add("horn", I.brass(F(m), d * Q * 0.9, vel, _r(), "horn", scoop=-10), tt + o * Q, 0.1)
            b.add("tuba", I.brass(F(m - 12), d * Q * 0.9, vel * 0.9, _r(), "tuba"), tt + o * Q, -0.1)


def build():
    b = Band()
    # ===== 1 hook: low Dm pad, zither ostinato, a thock on every hammer blow, swell as the water floods in
    padc(b, 0.0, E["flood0"], ["Dm"], 0.35, att=1.0, warm=700)
    ostinato(b, 0.4, E["flood0"], ["Dm", "Dm", "C", "Dm"], 0.42)
    f = 27
    while f <= TL["T"]["crewOut"]:
        thock(b, f / FPS, 0.55)
        f += 18
    b.cue(0.0, "low Dm pad + zither ostinato; a mallet thock on every hammer blow (frames 27, 45, ...)")
    for k, m in enumerate([50, 57, 62, 65]):
        b.add("horn", I.brass(F(m), E["flood1"] - E["flood0"], 0.3 + 0.07 * k, _r(), "soft", scoop=-6), E["flood0"], -0.2 + 0.13 * k)
    b.add("gong", I.cymbal(0.35, _r(), dur=3.0, bright=0.5), E["flood1"] - 0.2, 0.0)
    padc(b, E["flood0"], BEAT[1] - 0.05, ["Dm9"], 0.45, att=0.6)
    b.cue(E["flood0"], "brass swell while the water floods over the stakes; soft gong as the last tip goes under")

    # ===== 2-3 citadel: tense ostinato; drum hit on 'giết'; flute motif when Ngô Quyền marches in; stab on 'diệt'
    ostinato(b, BEAT[1], E["fleetSeen"] - 0.1, ["Dm", "Bb", "Gm", "Am"], 0.45)
    b.add("drum", I.timpani(F(38), 0.8, _r()), E["strike"], -0.1)
    b.add("snare", I.snare(0.6, _r()), E["strike"], 0.05)
    padc(b, E["strike"] + 0.1, BEAT[2] - 0.05, ["Gm", "Am"], 0.35)
    b.cue(E["strike"], "drum + snare hit on 'giết'; Gm-Am pad under the gold and the envoy")
    motif(b, E["nqIn"] + 0.1, vel=0.45, upto=3)
    stab(b, E["ktFall"], "Dm", 0.7)
    b.cue(E["nqIn"], "flute motif as Ngô Quyền marches in; Dm stab on 'diệt'")
    han_theme(b, E["fleetSeen"], 0.45, n=1)
    b.cue(E["fleetSeen"], "Han theme (low brass D-Eb-D) as the fleet shows on the horizon")

    # ===== 4 Hải Môn: gong on 'sai', Han theme, march drums from 'đi thuyền'
    b.add("gong", I.cymbal(0.55, _r(), dur=3.0, bright=0.6), E["kingPoint"], 0.0)
    han_theme(b, BEAT[3] + 0.1, 0.6, n=2)
    drums(b, E["sail0"], BEAT[4] - 0.1, 0.5)
    b.cue(E["kingPoint"], "gong on 'sai'; Han theme; march drums from 'đi thuyền'")

    # ===== 5 the water breathes: pad swells in and out with the shoreline, long flute notes
    span = (BEAT[5] - BEAT[4])
    padc(b, BEAT[4], BEAT[4] + span / 2, ["Dm9"], 0.5, att=1.2)
    padc(b, BEAT[4] + span / 2, BEAT[5] - 0.05, ["C"], 0.38, att=0.8)
    b.add("fife", I.fife(F(81), 1.6, 0.35, _r()), BEAT[4] + 0.4, 0.2)
    b.add("fife", I.fife(F(79), 1.8, 0.3, _r()), BEAT[4] + span / 2 + 0.2, 0.2)
    b.cue(BEAT[4], "pad swells in and out with the water; two long flute notes")

    # ===== 6 scorn: staccato zither, comic horn laughs on 'ăn tươi nuốt sống'
    ostinato(b, BEAT[5], BEAT[6] - 0.1, ["Am", "Dm"], 0.4, step=1.0)
    for k in range(4):
        b.add("horn", I.brass(F(62 - k * 2), 0.14, 0.5, _r(), "horn", scoop=-20), E["laugh"] + 0.18 * k, 0.2)
    b.cue(E["laugh"], "staccato zither; four comic horn 'ha-ha' notes on 'ăn tươi nuốt sống'")

    # ===== 7 Ngô Quyền's line: flute motif, soft pad
    padc(b, BEAT[6], BEAT[7] - 0.05, ["Dm", "F"], 0.35)
    motif(b, BEAT[6] + 0.2, vel=0.42)
    b.cue(BEAT[6], "flute motif under Ngô Quyền's line; Dm-F pad")

    # ===== 8 under the water: 12 f dropout, then a deep dark pad and a low glock ting
    padc(b, BEAT[7] + 12 / FPS, BEAT[8] - 0.05, ["Dm9"], 0.5, att=0.5, warm=420)
    b.add("glock", I.glock(F(74), 0.35, _r(), dur=2.5), E["under"] + 1.0, 0.2)
    b.cue(BEAT[7], "DROPOUT 12 f, then a deep muffled Dm9 pad under the water; one low glock ting")

    # ===== 9 the lure: fast zither run, snare roll; a fake 'wah' on 'giả vờ thua'
    ostinato(b, BEAT[8], BEAT[9] - 0.1, ["Dm", "C"], 0.5, step=0.25)
    t = E["dart"]
    while t < E["flee"]:
        b.add("snare", I.snare(0.18 + 0.3 * (t - E["dart"]) / max(0.1, E["flee"] - E["dart"]), _r(), dur=0.12), t, 0.05)
        t += Q / 4
    wah(b, E["flee"] - 0.6, 57, 0.55)
    b.cue(E["dart"], "fast zither run, rising snare as the light boats dart out; fake 'wah' on 'giả vờ thua'")

    # ===== 10 the chase: Han march drums + theme; a high glock tremolo while the hulls pass over the hidden tips
    drums(b, BEAT[9], BEAT[10] - 0.1, 0.62)
    han_theme(b, BEAT[9] + 0.05, 0.5, n=2)
    t = E["overField"] - 0.6
    while t < E["deep"]:
        b.add("glock", I.glock(F(86), 0.16, _r(), dur=0.3), t, -0.3)
        t += Q / 4
    b.cue(BEAT[9], "Han march drums + theme for the chase; high glock tremolo while the hulls glide over the tips")

    # ===== 11 the ebb: drums stop; slowing ticks; a glock note per stake tip
    padc(b, BEAT[10], BEAT[11] - 0.05, ["Dm", "Bb"], 0.35, warm=700)
    t, gap = E["ebb0"], Q / 2
    while t < BEAT[11] - 0.1:
        b.add("zither", I.pluck(F(74), 0.3, _r(), dur=0.3, bright=0.9, pos=0.1), t, 0.25)
        t += gap
        gap *= 1.05
    for k, m in enumerate([74, 77, 79, 81]):
        b.add("glock", I.glock(F(m), 0.3, _r()), E["tips"] + 0.25 * k, -0.25)
    b.cue(E["ebb0"], "music thins to a slowing tick as the water drops; a glock note per tip on 'ló lên'")

    # ===== 12 the reveal: brass swell into a stab + gong on 'rừng cọc'
    for k, m in enumerate([38, 45, 50, 57]):
        b.add("horn", I.brass(F(m), E["forest"] - E["ebbFast"], 0.35 + 0.08 * k, _r(), "soft", scoop=-8), E["ebbFast"], -0.2 + 0.13 * k)
    stab(b, E["forest"], "Dm", 0.85, cym=0.5)
    padc(b, E["forest"], BEAT[12] - 0.05, ["Dm", "Bb", "C"], 0.45)
    b.cue(E["forest"], "brass swell, Dm stab + gong on 'rừng cọc'")

    # ===== 13 meanwhile: sneaky tuba (the king waits, smug)
    t, k = BEAT[12] + 0.1, 0
    sneak = [38, 39, 40, 41, 42, 41, 40, 39]
    while t < BEAT[13] - 0.15:
        b.add("tuba", I.brass(F(sneak[k % 8]), 0.16, 0.55, _r(), "tuba"), t, -0.1)
        b.add("zither", I.pluck(F(sneak[k % 8] + 24), 0.25, _r(), dur=0.3), t, 0.3)
        t += Q / 2
        k += 1
    b.cue(BEAT[12], "sneaky chromatic tuba eighths while the Han king waits")

    # ===== 14 the order: war drum hit + gong on 'đánh'; battle drums + flute motif; stab on 'lao'
    stab(b, E["order"], "Dm", 0.9, cym=0.6)
    drums(b, E["order"] + Q, E["hit"], 0.7, "battle")
    motif(b, E["order"] + Q, vel=0.55, tr=12, p=-0.1)
    ostinato(b, E["order"] + Q, E["hit"], ["Dm", "C"], 0.45, step=0.5)
    stab(b, E["hit"], "Bb", 0.85, cym=0.45)
    b.cue(E["order"], "war drum stab + gong on 'đánh'; battle drums, flute motif up an octave; Bb stab on 'lao'")

    # ===== 15 pierced and sinking; the capture
    stab(b, E["pierce"], "Gm", 0.8)
    for k, m in enumerate([57, 55, 53, 50]):
        b.add("horn", I.brass(F(m), 0.4, 0.6, _r(), "horn", scoop=-8, fall=-60 if k == 3 else 0), E["sink"] + 0.35 * k, 0.1)
    padc(b, E["sink"] + 1.2, BEAT[15] - 0.05, ["Dm", "Gm", "Dm"], 0.4)
    b.add("snare", I.snare(0.6, _r()), E["seized"], 0.05)
    b.add("drum", I.timpani(F(38), 0.7, _r()), E["seized"], -0.1)
    b.cue(E["pierce"], "Gm stab on 'thủng'; falling horn line on 'chìm'; snare + drum on 'bắt'")

    # ===== 16 the king weeps: a sad wah, a lone flute
    wah(b, E["weep"] + 0.1, 55, 0.55)
    b.add("fife", I.fife(F(69), 1.4, 0.3, _r()), E["retreat"], 0.2)
    padc(b, BEAT[15], BEAT[16] - 0.05, ["Gm"], 0.3, warm=600)
    b.cue(E["weep"], "sad wah on 'khóc'; lone flute as he turns back")

    # ===== 17 Cổ Loa: F major fanfare
    for k, m in enumerate([53, 57, 60]):
        b.add("horn", I.brass(F(m), 0.2, 0.55, _r(), "horn"), BEAT[16] + 0.1 + 0.22 * k, 0.1)
    stab(b, E["crowned"], "F", 0.85, cym=0.5)
    padc(b, E["crowned"], BEAT[17] - 0.05, ["F", "Bb", "C", "F"], 0.45)
    motif(b, E["crowned"] + 0.5, MOTIF_MAJOR, vel=0.5)
    drums(b, E["crowned"] + 0.5, BEAT[17] - 0.2, 0.45)
    b.cue(E["crowned"], "F major fanfare stab + gong on 'xưng vương'; flute motif in major; light drums")

    # ===== 18 coda: the motif again (minor, quiet), thocks on the new stake, final D chord on the last word
    padc(b, BEAT[17], LAST_WORD_END, ["Dm", "Bb", "C", "Dsus"], 0.4)
    motif(b, E["tran"], vel=0.45)
    f = TL["T"]["drive"] - 20 + 18
    while f <= TL["T"]["drive"] + 140 and f / FPS < LAST_WORD_END:
        thock(b, f / FPS, 0.5)
        f += 18
    tf = LAST_WORD_END
    stab(b, tf, "D", 0.8, cym=0.45)
    b.add("pad", I.pad([F(m) for m in [50, 62, 66, 69, 74]], DUR - tf, 0.5, _r(), att=0.05, rel=0.01), tf, 0.0)
    b.add("zither", I.pluck(F(74), 0.5, _r(), dur=1.0, bright=0.9), tf, -0.2)
    b.cue(BEAT[17], "coda: flute motif on 'Trần Hưng Đạo'; mallet thocks on the new stake")
    b.cue(tf, "final D (Picardy) chord + gong on the end of the last word 'ấy'; rings out to the last frame")
    end = np.ones(N)
    a = ns(DUR - 0.35)
    end[a:] = np.linspace(1, 0, N - a) ** 1.5
    for k in b.tr:
        b.tr[k] *= end[None, :]
    b.mute(BEAT[7], BEAT[7] + 12 / FPS)
    return b


TARGET = {"zither": -3.0, "fife": -2.5, "glock": -6.0, "horn": -3.0, "stab": -2.0, "drum": -4.0, "pad": -5.0,
          "gong": -10.0, "snare": -7.0, "brush": -12.0, "tuba": -3.5}
SEND = {"zither": 0.2, "fife": 0.28, "glock": 0.24, "horn": 0.18, "stab": 0.16, "drum": 0.2, "pad": 0.25,
        "gong": 0.2, "snare": 0.12, "brush": 0.1, "tuba": 0.1}


def render(b, ref=-20.0):
    room = make_ir(1.4, 7, pre=0.015, hf=1.5)
    dry = np.zeros((2, N))
    wet = np.zeros((2, N))
    for k, x in b.tr.items():
        L = integrated(x)
        if not np.isfinite(L):
            continue
        x = x * dbg(ref + TARGET.get(k, -6) - L)
        dry += x
        wet += SEND.get(k, 0.15) * x
    out = dry + 0.7 * convolve_st(wet.mean(0), room)
    return hp(out, 30, 2)


if __name__ == "__main__":
    band = build()
    y = render(band)
    y = y / max(1e-9, np.abs(y).max()) * 0.5
    write_wav(os.path.join(HERE, "stem_music_raw.wav"), y)
    json.dump(sorted(band.cues), open(os.path.join(HERE, "music_cues.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"music {DUR:.2f} s, {len(band.cues)} cues, last word end {LAST_WORD_END:.2f} s")
