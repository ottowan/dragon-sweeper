"""Packs the baked PNG sheets as WebP: python pack.py <png dir> <out dir>"""
import shutil
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)


def pack(p):
    Image.open(p).save(out / (p.stem + ".webp"), quality=80, alpha_quality=80, method=4)


with ThreadPoolExecutor(6) as pool:
    list(pool.map(pack, sorted(src.glob("*.png"))))
shutil.copy(src / "sprites.json", out / "sprites.json")
