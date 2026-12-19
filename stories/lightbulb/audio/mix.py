# Final mix for "How You Invented the Lightbulb" (Vietnamese cut): voice (gain only, unchanged relative to the master)
# + original score (stem_music_raw.wav from score.py), ducked 3 dB under speech (key = words.json) and set to the
# standard level (music bed -10 LU under the voice = the "+3 dB music" standard). No SFX yet (user: not needed for now);
# when SFX arrive they go in at -6 dB under the standard SFX level.
# Master: gain to -15 LUFS integrated, 4x-oversampled look-ahead limiter at -1.2 dBTP, 48 kHz stereo 24-bit,
# exact picture length. Writes mix.wav, stem_voice.wav, stem_music.wav (at mix gain, pre-limiter) and cues.md.
# usage: python -I stories/lightbulb/audio/mix.py
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import numpy as np
from scipy import ndimage, signal
from dsp import SR, ns, st, dbg, read_wav, write_wav, integrated, true_peak, lra

TL = json.load(open(os.path.join(HERE, "timeline.json"), encoding="utf-8"))
FPS = TL["fps"]
DUR = TL["duration"] / FPS
N = ns(DUR)
WORDS = json.load(open(os.path.join(HERE, "..", "voice", "words.json"), encoding="utf-8"))
MUSIC_UNDER_VOICE = -10.0   # LU, music bed relative to the voice (standard: music +3 dB over the old -13)
DUCK_DB = -3.0
TARGET_LUFS = -15.0
CEIL_DBTP = -1.2


def load_voice():
    x, sr = read_wav(os.path.join(HERE, "..", "voice", "voice.wav"))
    v = x.mean(0)
    if sr != SR:
        v = signal.resample_poly(v, SR, sr)
    out = np.zeros(N)
    out[: min(N, len(v))] = v[:N]
    return st(out)


def duck_curve(depth=DUCK_DB, pre=0.08, post=0.12, att=0.07, rel=0.45, merge=0.3):
    spans = []
    for w in WORDS:
        s, e = float(w["s"]), float(w["e"])
        if spans and s - spans[-1][1] < merge:
            spans[-1][1] = max(spans[-1][1], e)
        else:
            spans.append([s, e])
    ctrl = 1000
    nc = int(DUR * ctrl) + 2
    va = np.zeros(nc)
    for s, e in spans:
        va[max(0, int((s - pre) * ctrl)): int((e + post) * ctrl)] = 1.0
    ka, kr = 1 - np.exp(-1 / (att * ctrl)), 1 - np.exp(-1 / (rel * ctrl))
    env, e = np.zeros(nc), 0.0
    for i in range(nc):
        e += (va[i] - e) * (ka if va[i] > e else kr)
        env[i] = e
    return np.interp(np.arange(N) / SR, np.arange(nc) / ctrl, depth * env)


def limiter(x, ceil_db=CEIL_DBTP, look=0.003, rel=0.08):
    """4x-oversampled peak detection, look-ahead min filter, one-pole release, centred smoothing (from the template)"""
    c = dbg(ceil_db)
    n = x.shape[1]
    up = np.abs(signal.resample_poly(x, 4, 1, axis=-1)).max(0)
    pk = np.pad(up, (0, max(0, 4 * n - len(up))))[: 4 * n].reshape(n, 4).max(1)
    gr = np.minimum(1.0, c / np.maximum(pk, 1e-12))
    La = max(1, ns(look))
    g1 = ndimage.minimum_filter1d(gr, 2 * La + 1, mode="nearest")
    g2 = g1.copy()
    idx = np.flatnonzero(g1 < 1.0)
    if len(idx):
        kr = 1 - np.exp(-1 / (rel * SR))
        gap = ns(rel * 8)
        brk = np.flatnonzero(np.diff(idx) > gap)
        for a, b_ in zip(np.concatenate([[idx[0]], idx[brk + 1]]), np.concatenate([idx[brk], [idx[-1]]])):
            e = min(n, b_ + gap)
            seg, out, g = g1[a:e], np.empty(e - a), 1.0
            for k in range(len(seg)):
                g = min(seg[k], g + (1 - g) * kr)
                out[k] = g
            g2[a:e] = out
    g3 = np.minimum(ndimage.uniform_filter1d(g2, 2 * La + 1, mode="nearest"), 1.0)
    return x * g3[None, :], g3


def main():
    v = load_voice()
    m, sr = read_wav(os.path.join(HERE, "stem_music_raw.wav"))
    assert sr == SR and m.shape[1] == N, (sr, m.shape, N)
    m = m * dbg(duck_curve())[None, :]
    Lv, Lm = integrated(v), integrated(m)
    m = m * dbg(Lv + MUSIC_UNDER_VOICE - Lm)
    mix0 = v + m
    G = TARGET_LUFS - integrated(mix0)
    y, g = limiter(mix0 * dbg(G))
    for _ in range(2):   # the limiter shaves a little loudness: settle the master gain
        G += TARGET_LUFS - integrated(y)
        y, g = limiter(mix0 * dbg(G))
    write_wav(os.path.join(HERE, "mix.wav"), y)
    write_wav(os.path.join(HERE, "stem_voice.wav"), v * dbg(G))
    write_wav(os.path.join(HERE, "stem_music.wav"), m * dbg(G))
    rep = dict(lufs=round(integrated(y), 2), tp=round(true_peak(y), 2), lra=round(lra(y), 1),
               voice=round(integrated(v * dbg(G)), 2), music=round(integrated(m * dbg(G)), 2),
               gr_max=round(-20 * np.log10(g.min()), 2), dur=round(y.shape[1] / SR, 3))
    cues = json.load(open(os.path.join(HERE, "music_cues.json"), encoding="utf-8"))
    with open(os.path.join(HERE, "cues.md"), "w", encoding="utf-8") as f:
        f.write("# Lightbulb (Vietnamese) - sound cues\n\n")
        f.write(f"Mix: voice unchanged, music bed {MUSIC_UNDER_VOICE} LU under the voice (+3 dB standard), ducked "
                f"{DUCK_DB} dB under speech, no SFX yet (user: not needed for now).\n")
        f.write(f"Master: {rep['lufs']} LUFS integrated, true peak {rep['tp']} dBTP, LRA {rep['lra']} LU, limiter max "
                f"{rep['gr_max']} dB, {rep['dur']} s / {SR} Hz / 24-bit stereo. Voice {rep['voice']} LUFS, music {rep['music']} LUFS.\n\n")
        f.write("| s | frame | music cue |\n|---|---|---|\n")
        for t, fr, text in cues:
            f.write(f"| {t:.2f} | {fr} | {text} |\n")
    print(json.dumps(rep))


if __name__ == "__main__":
    main()
