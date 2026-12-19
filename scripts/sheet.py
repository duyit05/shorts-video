# usage: python scripts/sheet.py <dir> <out.jpg> [cols=6]  (frame-ordered contact sheet of <dir>/f*.png and f*.jpg)
import sys, glob, os, re
from PIL import Image, ImageDraw
d, out = sys.argv[1], sys.argv[2]; cols = int(sys.argv[3]) if len(sys.argv) > 3 else 6
fs = sorted(glob.glob(os.path.join(d, "f*.png")) + glob.glob(os.path.join(d, "f*.jpg")), key=lambda p: int(re.findall(r"\d+", os.path.basename(p))[0]))
W, H = 216, 384; rows = (len(fs) + cols - 1) // cols
s = Image.new("RGB", (W * cols, (H + 18) * rows), "white"); g = ImageDraw.Draw(s)
for i, f in enumerate(fs):
    x, y = (i % cols) * W, (i // cols) * (H + 18)
    s.paste(Image.open(f).convert("RGB").resize((W, H)), (x, y + 18)); g.text((x + 4, y + 3), os.path.basename(f), fill="black")
s.save(out, quality=88)
