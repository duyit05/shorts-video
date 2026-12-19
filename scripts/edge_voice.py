"""Make the voice-over with Edge TTS (free, online, no API key).

Usage: python scripts/edge_voice.py stories/<slug>/SCRIPT.md <out.wav> [voice] [rate]
  voice default vi-VN-NamMinhNeural; rate like "+0%" or "+10%".
Reads the lines under "## Script" in SCRIPT.md and speaks them as one flowing take.
Needs ffmpeg on PATH (mp3 -> 24 kHz mono wav).
"""
import asyncio
import os
import subprocess
import sys

import edge_tts


def script_text(path):
    text = open(path, encoding="utf-8").read()
    body = text.split("## Script", 1)[1].split("\n## ", 1)[0]
    lines = [l.strip() for l in body.splitlines() if l.strip()]
    return " ".join(lines)


async def speak(text, voice, rate, mp3, tries=5):
    for i in range(tries):
        try:
            await edge_tts.Communicate(text, voice, rate=rate).save(mp3)
            return
        except edge_tts.exceptions.EdgeTTSException as e:
            print(f"try {i + 1} failed: {type(e).__name__}", file=sys.stderr)
            await asyncio.sleep(5 * (i + 1))
    raise SystemExit("Edge TTS failed after retries")


def main():
    src, out = sys.argv[1], sys.argv[2]
    voice = sys.argv[3] if len(sys.argv) > 3 else "vi-VN-NamMinhNeural"
    rate = sys.argv[4] if len(sys.argv) > 4 else "+0%"
    text = script_text(src)
    mp3 = os.path.splitext(out)[0] + ".mp3"
    asyncio.run(speak(text, voice, rate, mp3))
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", mp3, "-ac", "1", "-ar", "24000", out], check=True)
    secs = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out],
                                capture_output=True, text=True, check=True).stdout)
    words = len(text.split())
    print(f"{out}: {secs:.1f} s, {words} syllables, {words / secs:.2f} syll/s")


if __name__ == "__main__":
    main()
