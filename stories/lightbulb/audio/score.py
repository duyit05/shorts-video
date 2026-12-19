# Original score for "How You Invented the Lightbulb" (Vietnamese cut): a small tinkerer's band in F major, 100 bpm,
# synthesized with the skill's own dsp.py / instruments.py. Every hit is placed on a picture event from
# timeline.json (exported from src/videos/lightbulb/story.ts), so a new voice take only needs a new export.
# Shape: night tinkering (pizz + music box) | arc lamp brass swell and stab | "wah" fall on every failure |
# thread glock | pump strokes on pizz | DROPOUT 18 f at the twist, then a soft "vacuum" chord | clock ticks |
# tungsten fanfare | cosy pad + vibes | sneaky tuba for the cartel, stab on the fine | final F chord on the last word.
# usage: python -I stories/lightbulb/audio/score.py  (writes stories/lightbulb/audio/stem_music_raw.wav + music_cues.json)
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
Q = 0.6                                                    # quarter note at 100 bpm
F = I.m2f
R = rng(1879)


def _r():
    return rng(int(R.integers(1 << 30)))


class Band:
    def __init__(self):
        self.tr, self.send, self.cues = {}, {}, []

    def add(self, name, x, t, p=0.0, g=1.0):
        if name not in self.tr:
            self.tr[name] = np.zeros((2, N))
        place(self.tr[name], pan(x, p) if np.ndim(x) == 1 else x, t, g)

    def cue(self, t, text):
        self.cues.append((round(t, 2), round(t * FPS), text))

    def mute(self, t0, t1, fade=0.03):
        """silence every track between t0 and t1 (short fades), used for the twist dropout"""
        m = np.ones(N)
        a, b = ns(t0), ns(t1)
        f = ns(fade)
        m[a - f:a] = np.linspace(1, 0, f)
        m[a:b] = 0
        for k in self.tr:
            self.tr[k] *= m[None, :]


# chords: (bass midi, upper voicing)
CH = {"F": (41, [65, 69, 72]), "Bb": (46, [65, 70, 74]), "C": (36, [64, 67, 72]), "C7": (36, [64, 70, 72]),
      "Dm": (38, [65, 69, 74]), "Gm": (43, [67, 70, 74]), "Db": (37, [65, 68, 73]), "Fm": (41, [65, 68, 72])}

# the tinkerer motif (beat offset in quarters, length in quarters, midi)
MOTIF = [(0, .5, 72), (.5, .5, 77), (1, .5, 81), (1.5, .5, 79), (2, 1, 77), (3, .5, 76), (3.5, .5, 74),
         (4, .5, 72), (4.5, .5, 74), (5, .5, 76), (5.5, .5, 77), (6, 1.5, 79)]


def motif(b, t0, inst="musicbox", vel=0.5, tr=0, p=0.2, upto=None):
    for (o, d, m) in MOTIF:
        if upto is not None and o >= upto:
            break
        t = t0 + o * Q
        if inst == "musicbox":
            x = I.musicbox(F(m + tr), vel * R.uniform(0.92, 1.05), _r())
        elif inst == "glock":
            x = I.glock(F(m + tr), vel * R.uniform(0.92, 1.05), _r())
        else:
            x = I.vibes(F(m + tr), vel * R.uniform(0.92, 1.05), _r(), dur=max(1.2, d * Q + 0.8), damp=d * Q + 0.3)
        b.add(inst, x, t, p)


def pizz_bed(b, t0, t1, chords, vel=0.55):
    """walking pizzicato: root on 1, fifth on 3, upper chord plucks on 2 and 4; one chord per bar (4 Q)"""
    t, i = t0, 0
    while t < t1 - 1e-6:
        c = CH[chords[i % len(chords)]]
        for beat in range(4):
            tb = t + beat * Q
            if tb >= t1:
                break
            if beat in (0, 2):
                m = c[0] if beat == 0 else c[0] + 7
                b.add("pluck", I.pluck(F(m), vel * R.uniform(0.9, 1.05), _r(), dur=0.8), tb, -0.1)
            else:
                for k, m in enumerate(c[1]):
                    b.add("pluck", I.pluck(F(m - 12), vel * 0.45, _r(), dur=0.45, bright=0.6), tb + 0.004 * k, 0.25)
        t += 4 * Q
        i += 1


def wah(b, t, root=58, vel=0.6):
    """the failure: two falling muted-horn notes (a sad trombone in miniature)"""
    b.add("horn", I.brass(F(root), 0.28, vel, _r(), "horn", scoop=-15), t, 0.15)
    b.add("horn", I.brass(F(root - 1), 0.55, vel * 0.9, _r(), "horn", scoop=-10, fall=-180), t + 0.32, 0.15)


def stab(b, t, chord, vel=0.75, cym=0.0):
    bass, up = CH[chord]
    for m in up + [up[0] + 12]:
        b.add("stab", I.brass(F(m), 0.22, vel, _r(), "stab", scoop=-12), t, (m - 70) / 20)
    b.add("timpani", I.timpani(F(bass + 12 if bass < 40 else bass), vel * 0.8, _r()), t, -0.1)
    if cym:
        b.add("cymbal", I.cymbal(cym, _r()), t, 0.0)


def padc(b, t0, t1, names, vel=0.45, att=0.4):
    seg = (t1 - t0) / len(names)
    for k, nm in enumerate(names):
        bass, up = CH[nm]
        b.add("pad", I.pad([F(m) for m in [bass + 12] + up], seg + 0.1, vel, _r(), att=att if k == 0 else 0.15, rel=0.6), t0 + k * seg, 0.0)


def build():
    b = Band()
    # ===== 1-2 night tinkering: pizz bed, music-box motif; sparkle when the torch lights; "uh-oh" on the curtain
    pizz_bed(b, 0.0, BEAT[2] - 0.3, ["F", "Dm", "Bb", "C7"], 0.5)
    motif(b, 0.6, "musicbox", 0.5)
    for j, m in enumerate([84, 88, 91, 96]):
        b.add("glock", I.glock(F(m), 0.35 + 0.05 * j, _r()), E["torchLight"] + 0.06 * j, -0.3)
    b.cue(0.0, "night tinkering: pizz bed F-Dm-Bb-C7, music-box motif; glock sparkle on the torch lighting")
    wah(b, E["curtain"] + 0.1, 58, 0.55)
    b.cue(E["curtain"] + 0.1, "wah fall: the curtain catches")

    # ===== 3 arc lamp: brass swell into a C stab on the spark, glock run on "đèn hồ quang"
    for k, m in enumerate([48, 52, 55, 60]):
        b.add("horn", I.brass(F(m), E["arcOn"] - E["arcIn"], 0.35 + 0.08 * k, _r(), "soft", scoop=-8), E["arcIn"], -0.2 + 0.13 * k)
    stab(b, E["arcOn"], "C", 0.8, cym=0.4)
    padc(b, E["arcOn"], E["harsh"] - 0.2, ["C", "F", "C"], 0.4)
    for j, m in enumerate([72, 76, 79, 84, 88]):
        b.add("glock", I.glock(F(m), 0.4, _r()), E["arcName"] + 0.09 * j, -0.3)
    b.cue(E["arcOn"], "C brass stab + cymbal on the spark; bright pad; glock run on 'đèn hồ quang'")
    # ===== 4 harsh glare: wah, then the music thins out to nothing when the arc dies
    wah(b, E["harsh"] + 0.15, 60, 0.6)
    padc(b, E["harsh"] + 0.4, E["arcOff"] / 1.0, ["Fm"], 0.3)
    b.cue(E["harsh"] + 0.15, "wah fall on 'gắt'; dark Fm pad until the arc dies")

    # ===== 5 thread: pizz returns, motif on glock, ting on the glow
    pizz_bed(b, E["threadIn"], E["threadBurn"] - 0.1, ["F", "Bb", "F", "C7"], 0.5)
    motif(b, E["threadIn"] + 0.4, "glock", 0.33, 0, -0.3, upto=4)
    b.add("triangle", I.triangle(0.4, _r()), E["threadGlow"], 0.35)
    b.cue(E["threadIn"], "pizz bed back for the thread; glock motif; triangle on 'phát sáng'")
    # ===== 6 burn: snare crack + cymbal, wah
    b.add("snare", I.snare(0.7, _r()), E["threadBurn"], 0.05)
    b.add("cymbal", I.cymbal(0.3, _r(), dur=1.2), E["threadBurn"], 0.0)
    wah(b, E["threadBurn"] + 0.35, 57, 0.6)
    b.cue(E["threadBurn"], "snare crack + cymbal on 'cháy rụi', wah fall")

    # ===== 7 dome + pump: timpani on the dome landing, pizz on every pump stroke (16 f)
    b.add("timpani", I.timpani(F(41), 0.6, _r()), E["domeDown"], -0.1)
    t, k = E["pump0"], 0
    while t < min(E["pump1"], BEAT[7] - 0.15):
        m = [41, 48, 45, 48][k % 4]
        b.add("pluck", I.pluck(F(m), 0.6, _r(), dur=0.5), t + 8 / FPS, -0.1)
        b.add("pluck", I.pluck(F(m + 24), 0.25, _r(), dur=0.3, bright=0.7), t + 8 / FPS, 0.3)
        t += 16 / FPS
        k += 1
    b.cue(E["domeDown"], "timpani on the dome landing; pizz on every pump down-stroke")

    # ===== 8 twist: 18 f dropout, then a soft wide Db->F 'vacuum' chord, vibes ting on the steady glow
    padc(b, BEAT[7] + 18 / FPS, E["clever"] - 0.1, ["Db", "F"], 0.5, att=0.6)
    b.add("vibes", I.vibes(F(84), 0.45, _r(), dur=2.0), E["steadyGlow"], 0.2)
    b.add("vibes", I.vibes(F(89), 0.35, _r(), dur=2.0), E["steadyGlow"] + 0.3, -0.2)
    b.cue(BEAT[7], "DROPOUT 18 f at the twist 'Bóng đèn rỗng...' (music only), then soft Db-F vacuum pad; vibes on 'chẳng còn gì'")

    # ===== 9 'Thông minh đấy.' smug two-note vibes; blackening: slow minor sink
    b.add("vibes", I.vibes(F(77), 0.5, _r()), E["clever"] + 0.1, 0.2)
    b.add("vibes", I.vibes(F(81), 0.5, _r()), E["clever"] + 0.4, 0.2)
    padc(b, E["blacken0"] - 0.2, E["bake"] - 0.2, ["Dm", "Gm"], 0.35)
    wah(b, E["blacken1"] - 0.5, 55, 0.5)
    b.cue(E["clever"], "smug vibes on 'Thông minh đấy'; Dm-Gm sink while the glass blackens; wah on 'đen sì'")

    # ===== 10 bamboo: pizz + music box again, glock on the glow, clock ticks while the clock spins
    pizz_bed(b, E["bake"], E["dial"] - 0.1, ["F", "Dm", "Bb", "C7"], 0.52)
    motif(b, E["bake"] + 0.3, "musicbox", 0.45, 0, 0.2, upto=4)
    b.add("glock", I.glock(F(84), 0.45, _r()), E["bulbGlow"], -0.3)
    t = E["clock0"]
    while t < E["clock1"]:
        b.add("glock", I.glock(F(96), 0.18, _r(), dur=0.25), t, 0.4)
        t += Q / 4
    b.cue(E["clock0"], "glock 16th ticks while the clock spins ('hơn một nghìn giờ')")
    # ===== 11 dial up: rising tremolo, cymbal + wah when the bamboo breaks
    for k in range(int((E["bambooBreak"] - E["dial"]) / (Q / 4))):
        b.add("glock", I.glock(F(79 + k // 2), 0.15 + 0.01 * k, _r(), dur=0.3), E["dial"] + k * Q / 4, -0.3)
    b.add("cymbal", I.cymbal(0.35, _r(), dur=1.0), E["bambooBreak"], 0.0)
    wah(b, E["bambooBreak"] + 0.2, 56, 0.6)
    b.cue(E["dial"], "rising glock tremolo on 'vặn sáng'; cymbal + wah on 'đứt vụn'")

    # ===== 12 tungsten: fanfare
    for k, m in enumerate([53, 57, 60]):
        b.add("horn", I.brass(F(m), 0.18, 0.5, _r(), "horn"), E["tungIn"] + 0.2 * k, 0.1)
    stab(b, E["tungOn"], "F", 0.85, cym=0.45)
    padc(b, E["tungOn"], BEAT[12] - 0.1, ["F", "Bb", "C7"], 0.45)
    motif(b, E["tungOn"] + 0.6, "glock", 0.35, 0, -0.3, upto=6)
    b.cue(E["tungOn"], "F fanfare stab + cymbal on 'vonfram'; bright pad F-Bb-C7")

    # ===== 13 cosy then the cartel
    padc(b, BEAT[12], E["cartelIn"], ["F", "Dm", "Bb"], 0.45, att=0.5)
    motif(b, E["midnight"], "vibes", 0.4, -12, 0.2, upto=6)
    b.add("triangle", I.triangle(0.45, _r()), E["switchOn"], 0.35)
    t, k = E["cartelIn"], 0
    sneak = [41, 42, 43, 44, 45, 44, 43, 42]
    while t < E["fine"] - 0.05:
        b.add("tuba", I.brass(F(sneak[k % 8] - 12 + 12), 0.16, 0.6, _r(), "tuba"), t, -0.1)
        b.add("pluck", I.pluck(F(sneak[k % 8] + 12), 0.3, _r(), dur=0.3), t, 0.3)
        t += Q / 2
        k += 1
    stab(b, E["fine"], "Db", 0.75, cym=0.0)
    b.add("snare", I.snare(0.6, _r()), E["fine"], 0.05)
    pizz_bed(b, E["fine"] + 0.8, BEAT[13] - 0.1, ["Fm", "C7"], 0.4)
    b.cue(E["midnight"], "cosy F-Dm-Bb pad + vibes motif; triangle on the switch")
    b.cue(E["cartelIn"], "sneaky chromatic tuba eighths as the cartel walks in; Db stab + snare on 'phạt'")

    # ===== 14 payoff: music-box run up, final F chord on the end of the last word, rings to the last frame
    for j, m in enumerate([72, 77, 81, 84, 89]):
        b.add("musicbox", I.musicbox(F(m), 0.45 + 0.04 * j, _r()), BEAT[13] + 0.15 + 0.22 * j, 0.2)
    pizz_bed(b, BEAT[13], LAST_WORD_END - 0.05, ["Bb", "C7"], 0.45)
    tf = LAST_WORD_END
    stab(b, tf, "F", 0.8, cym=0.35)
    b.add("pad", I.pad([F(m) for m in [53, 65, 69, 72, 77]], DUR - tf, 0.5, _r(), att=0.05, rel=0.01), tf, 0.0)
    b.add("glock", I.glock(F(89), 0.5, _r()), tf, -0.3)
    b.cue(tf, "final F chord (stab, pad, glock, cymbal) on the end of the last word 'đèn'; rings out to the last frame")
    end = np.ones(N)
    a = ns(DUR - 0.35)
    end[a:] = np.linspace(1, 0, N - a) ** 1.5
    for k in b.tr:
        b.tr[k] *= end[None, :]
    b.mute(BEAT[7], BEAT[7] + 18 / FPS)
    return b


TARGET = {"musicbox": -2.0, "glock": -5.0, "vibes": -2.5, "pluck": -3.5, "horn": -3.0, "stab": -2.0, "timpani": -5.0,
          "pad": -5.0, "cymbal": -11.0, "snare": -7.0, "triangle": -14.0, "tuba": -3.0}
SEND = {"musicbox": 0.28, "glock": 0.24, "vibes": 0.26, "pluck": 0.16, "horn": 0.18, "stab": 0.16, "timpani": 0.18,
        "pad": 0.25, "cymbal": 0.16, "snare": 0.12, "triangle": 0.25, "tuba": 0.1}


def render(b, ref=-20.0):
    room = make_ir(1.2, 7, pre=0.015, hf=1.5)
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
