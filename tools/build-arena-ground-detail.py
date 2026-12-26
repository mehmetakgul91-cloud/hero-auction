#!/usr/bin/env python3
"""Rebuild the arena floor detail maps from Poly Haven CC0 textures.

Usage: python3 tools/build-arena-ground-detail.py <folder with the 2K texture files>
(maps whose diffuse texture is not in the folder are skipped and left as they are)

Each map is neutral grey (128 = no change) plus the photo's real surface:
 - the high-pass of the diffuse photo's luminance (grain, joints, stains), and
 - when the displacement map is there, the stones' relief lit from the theme's
   sun side, so the floor gets real bumps and edges.
Only this fine detail is blended over the painting (soft light,
public/arena-ground-detail.js), so the painting keeps its own colours. The
blur is done in frequency space, which wraps around the edges, so a seamless
source stays seamless when tiled.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

# output name -> (Poly Haven asset id, light direction (x, y) in image space, contrast)
MAPS = {
    'ruins-stone': ('cobblestone_floor_001', (-.6, -.8), 48.0),
    'savanna-earth': ('mud_cracked_dry_03', (-.5, -.85), 44.0),
    'fjord-rock': ('rocks_ground_02', (-.45, -.9), 40.0),
}
SIZE = 768
RADIUS = 40  # px at SIZE: keeps stone-sized shapes, drops the photo's own lighting
BUDGET = 118_000
OUT = Path(__file__).resolve().parent.parent / 'public/images/arena-themes/detail'

FY = np.fft.fftfreq(SIZE)[:, None]
FX = np.fft.fftfreq(SIZE)[None, :]


def blur(a, sigma):
    return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * sigma) ** 2 * (FX ** 2 + FY ** 2))))


def high_pass(a):
    a = a - blur(a, RADIUS)
    return a / max(1e-6, float(a.std()))


def find(folder, asset, kinds):
    for path in sorted(Path(folder).rglob('*')):
        name = path.name.lower()
        if path.is_file() and asset in name and path.suffix.lower() in ('.jpg', '.jpeg', '.png') and any(k in name for k in kinds):
            return path
    return None


def load(path):
    return np.asarray(Image.open(path).convert('F').resize((SIZE, SIZE), Image.LANCZOS), np.float64)


def relief(height, light):
    h = (height - height.mean()) / max(1e-6, float(height.std())) * 5
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    sun = np.array([light[0], light[1], 1.0])
    sun /= np.linalg.norm(sun)
    normal = np.stack([-gx, -gy, np.ones_like(gx)], -1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    return high_pass(normal @ sun)


def build(diffuse, displacement, light, contrast):
    surface = high_pass(load(diffuse))
    if displacement is not None:
        surface = .55 * surface + .45 * relief(load(displacement), light)
    surface *= contrast / max(1e-6, float(surface.std()))
    return Image.fromarray(np.clip(128 + surface, 0, 255).astype(np.uint8), 'L')


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (asset, light, contrast) in MAPS.items():
        out = OUT / f'{name}.webp'
        diffuse = find(sys.argv[1], asset, ('diff', 'col'))
        if not diffuse:
            print(f'{out.name}: skipped, no {asset} diffuse in {sys.argv[1]}')
            continue
        displacement = find(sys.argv[1], asset, ('disp',))
        image = build(diffuse, displacement, light, contrast)
        # Stay light for phones (< 118 KB each): lower quality first, then size.
        # Resizing a whole seamless tile keeps it seamless.
        for side in (SIZE, 640, 512):
            sized = image if side == SIZE else image.resize((side, side), Image.LANCZOS)
            for quality in range(60, 41, -6):
                sized.save(out, 'WEBP', quality=quality, method=6)
                if out.stat().st_size < BUDGET:
                    break
            if out.stat().st_size < BUDGET:
                break
        print(f'{out.name}: {out.stat().st_size // 1024} KB, {Image.open(out).size[0]} px, from {asset}{" (+relief)" if displacement else ""}')


if __name__ == '__main__':
    main()
