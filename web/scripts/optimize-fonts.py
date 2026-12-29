#!/usr/bin/env python3
"""Thu gon font tu host (public/fonts/*.woff2) - chay lai khi them / cap nhat font.

  python3 -m venv /tmp/ft && /tmp/ft/bin/pip install fonttools brotli
  /tmp/ft/bin/python web/scripts/optimize-fonts.py

- Truc dam nhat (wght) cat ve 300..700: giao dien chi dung font-light..font-bold -> bo du lieu bien the
  (gvar) cua cac net qua manh / qua mong. Hinh chu o moi do dam dang dung KHONG doi.
- Chi giu tinh nang OpenType dang dung (dau tieng Viet: ccmp / mark / mkmk, kern, liga, calt, so tnum / lnum),
  bo ten glyph (bang post).
- Idempotent: font da thu gon chay lai khong doi.
Nho cap nhat font-weight trong app/fonts.css theo dai moi (in ra cuoi).
"""
import glob
import io
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

LO, HI = 300, 700
# Font tieu de khong lo cua trang chu (Unbounded): chi dung 600..900 (dam -> rat dam)
RANGES = {"unbounded": (600, 900)}
FEATURES = ["calt", "ccmp", "locl", "tnum", "lnum", "kern", "mark", "mkmk", "liga", "rlig", "case"]
DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "fonts")


def optimize(path):
    font = TTFont(path)
    axis = next(a for a in font["fvar"].axes if a.axisTag == "wght")
    want = next((r for k, r in RANGES.items() if os.path.basename(path).startswith(k)), (LO, HI))
    lo, hi = max(axis.minValue, want[0]), min(axis.maxValue, want[1])
    if (lo, hi) != (axis.minValue, axis.maxValue):
        default = min(max(axis.defaultValue, lo), hi)
        font = instancer.instantiateVariableFont(font, {"wght": instancer.AxisTriple(lo, default, hi)})
        buf = io.BytesIO()
        font.save(buf)
        buf.seek(0)
        font = TTFont(buf)
    opts = subset.Options()
    opts.layout_features = FEATURES
    opts.glyph_names = False
    opts.notdef_outline = True
    opts.name_IDs = ["*"]
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=font.getBestCmap().keys())
    sub.subset(font)
    font.flavor = "woff2"
    buf = io.BytesIO()
    font.save(buf)
    data = buf.getvalue()
    before = os.path.getsize(path)
    if len(data) < before:
        with open(path, "wb") as fh:
            fh.write(data)
    return before, min(before, len(data)), (int(lo), int(hi))


def main():
    total = [0, 0]
    for path in sorted(glob.glob(os.path.join(DIR, "*.woff2"))):
        before, after, rng = optimize(path)
        total[0] += before
        total[1] += after
        print(f"{os.path.basename(path):48} {before:7} -> {after:7}  wght {rng[0]}-{rng[1]}")
    print(f"tong: {total[0]} -> {total[1]}")


if __name__ == "__main__":
    sys.exit(main())
