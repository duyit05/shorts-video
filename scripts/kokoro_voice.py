"""Make the voice-over with Kokoro TTS (local, free, Apache-2.0).

Usage: python scripts/kokoro_voice.py stories/<slug>/SCRIPT.md <out.wav> [voice] [speed]
Reads the lines under "## Script" in SCRIPT.md and speaks them as one flowing take.
"""
import re
import sys

import numpy as np
import soundfile as sf
from kokoro import KPipeline


def script_text(path):
    text = open(path, encoding="utf-8").read()
    body = text.split("## Script", 1)[1].split("\n## ", 1)[0]
    lines = [l.strip() for l in body.splitlines() if l.strip()]
    return " ".join(lines)


def main():
    src, out = sys.argv[1], sys.argv[2]
    voice = sys.argv[3] if len(sys.argv) > 3 else "am_michael"
    speed = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
    text = script_text(src)
    pipe = KPipeline(lang_code=voice[0])
    parts = [np.asarray(a) for _, _, a in pipe(text, voice=voice, speed=speed, split_pattern=None)]
    audio = np.concatenate(parts)
    sf.write(out, audio, 24000)
    words = len(re.findall(r"[A-Za-z']+", text))
    secs = len(audio) / 24000
    print(f"{out}: {secs:.1f} s, {words} words, {words / secs:.2f} words/s")


if __name__ == "__main__":
    main()
