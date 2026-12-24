#!/usr/bin/env python3
"""Draws the shore under the explorer's sky (site/assets/sky/night.webp and
dawn.webp): the mountains, the forest and the lake of boreale-site's landscape
(library/boreale-site/tools/draw_landscape.py), with their sky cut out, since
the explorer's own stars and aurora show there.

    tools/draw_shore.py          # needs numpy and Pillow; run by hand, its pictures are committed

The strip repeats sideways (the library's ridges come back to where they
start). Its waterline is at SHORE of its height: sky.css places it by that.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "library" / "boreale-site" / "tools"))
import draw_landscape  # noqa: E402

ABOVE = 300             # how much of the mountains, over the water
OUT = (1920, 350)
SHORE = ABOVE / (draw_landscape.HEIGHT - draw_landscape.WATER + ABOVE)


def main() -> None:
    folder = ROOT / "site" / "assets" / "sky"
    folder.mkdir(parents=True, exist_ok=True)
    water = draw_landscape.WATER
    for light in ("night", "dawn"):
        picture, moves = draw_landscape.draw(light)
        shown = np.full(picture.shape[:2], 255, np.uint8)
        shown[:water] = 255 - moves[water:, :, 0][:water].astype(np.uint8)      # under the curtains: white where the sky is open
        strip = Image.fromarray(np.dstack([picture, shown])[water - ABOVE:]).resize(OUT, Image.LANCZOS)
        strip.save(folder / f"{light}.webp", quality=80, method=6)
        print(f"{light}.webp: {OUT[0]} x {OUT[1]}, the water at {SHORE:.4f}, {(folder / f'{light}.webp').stat().st_size} bytes")


if __name__ == "__main__":
    main()
