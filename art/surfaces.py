"""Turns photographed surfaces from Poly Haven (CC0: any use, no credit needed) into the sheets that every solid thing in the game wears.

blender -b --factory-startup --python art/surfaces.py -- src/assets/skins [name ...]

Each surface becomes two square pictures that repeat without a seam:
  <name>-c.webp   how much lighter, darker or warmer each spot is than the surface as a whole, so the game can lay it over any colour
  <name>-d.webp   four grey pictures in one: which way the surface leans (x, then y), how rough it is, and how high it stands
Downloads are kept in art/.cache and checked. To change what a surface is made of, edit SKINS; browse at https://polyhaven.com/textures
"""
import hashlib
import json
import os
import sys
import time
import urllib.request

import bpy
import numpy as np

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT, ONLY = os.path.abspath(ARGS[0]), ARGS[1:]
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache', 'textures')
SIZE = 1024
T0 = time.time()

# name: (Poly Haven surface, how much of its own tint it keeps, contrast, roughness, how far roughness swings, lean, quarter turns)
SKINS = {
    'meadow': ('forrest_ground_01', 0.5, 0.9, 0.9, 0.12, 0.9, 0),
    'litter': ('leafy_grass', 0.9, 0.9, 0.92, 0.1, 1.0, 0),
    'dirt': ('coast_sand_01', 0.6, 0.95, 0.93, 0.12, 1.0, 0),
    'sand': ('aerial_beach_03', 0.5, 0.9, 0.95, 0.06, 1.0, 0),
    'snow': ('snow_02', 0.5, 0.8, 0.62, 0.25, 1.0, 0),
    'ash': ('burned_ground_01', 0.6, 0.85, 0.94, 0.1, 1.0, 0),
    'mud': ('brown_mud_02', 0.6, 0.85, 0.62, 0.4, 1.0, 0),
    'pebble': ('ganges_river_pebbles', 0.8, 0.85, 0.8, 0.2, 1.0, 0),
    'paving': ('monastery_stone_floor', 0.6, 0.9, 0.82, 0.2, 1.0, 0),
    'cliff': ('rock_face_03', 0.7, 1.0, 0.88, 0.14, 1.0, 0),
    'strata': ('cliff_side', 0.6, 0.95, 0.9, 0.12, 1.0, 0),
    'moss': ('mossy_rock', 1.0, 0.9, 0.92, 0.1, 1.0, 0),
    'stone': ('rock_boulder_dry', 0.6, 0.9, 0.84, 0.18, 0.9, 0),
    'wood': ('dark_wood', 0.6, 0.8, 0.6, 0.25, 0.8, 0),
    'plank': ('weathered_brown_planks', 0.7, 0.9, 0.78, 0.2, 0.9, 0),
    'plaster': ('white_plaster_rough_01', 0.25, 0.9, 0.93, 0.08, 0.8, 0),
    'thatch': ('reed_roof_03', 0.6, 0.95, 0.95, 0.05, 1.0, 0),
    'metal': ('rusty_metal_02', 0.7, 0.85, 0.5, 0.4, 0.7, 0),
    'silk': ('quatrefoil_jacquard_fabric', 0.4, 0.8, 0.62, 0.3, 0.7, 0),
    'bark': ('pine_bark', 0.7, 0.95, 0.94, 0.08, 1.0, 0),
}


def say(what):
    print(f'SKIN {time.time() - T0:5.1f}s {what}', flush=True)


def get(url, path, md5=None):
    if not os.path.exists(path):
        data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=600).read()
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f:
            f.write(data)
    data = open(path, 'rb').read()
    if md5 and hashlib.md5(data).hexdigest() != md5:
        raise SystemExit(f'{url} arrived damaged. Delete {path} and try again.')
    return data


def picture(name, kind):
    """One map as rows of red, green and blue, the bottom row first."""
    home = os.path.join(CACHE, name)
    listing = json.loads(get(f'https://api.polyhaven.com/files/{name}', os.path.join(home, 'files.json')))
    f = listing[kind]['1k']['jpg']
    path = os.path.join(home, f'{kind}.jpg')
    get(f['url'], path, f['md5'])
    im = bpy.data.images.load(path)
    im.colorspace_settings.name = 'Non-Color'
    w, h = im.size
    px = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(px)
    bpy.data.images.remove(im)
    px = px.reshape(h, w, 4)[..., :3]
    if (w, h) != (SIZE, SIZE):
        px = px[(np.arange(SIZE) * h // SIZE)][:, (np.arange(SIZE) * w // SIZE)]
    return px


FY, FX = np.fft.fftfreq(SIZE)[:, None] * SIZE, np.fft.rfftfreq(SIZE)[None] * SIZE


def blur(a, r):
    """Round-the-corner blur; `r` is a share of the tile."""
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (np.pi * r) ** 2 * (FX * FX + FY * FY)), s=a.shape).astype(np.float32)


def raise_(nx, ny, nz):
    """The heights whose slopes these are."""
    gx, gy = -nx / np.maximum(nz, 0.15), -ny / np.maximum(nz, 0.15)
    a, b = np.fft.rfft2(gx - gx.mean()), np.fft.rfft2(gy - gy.mean())
    d = FX * FX + FY * FY
    d[0, 0] = 1
    h = np.fft.irfft2((FX * a + FY * b) / (1j * d), s=gx.shape).astype(np.float32)
    h -= blur(h, 0.12)
    lo, hi = np.percentile(h, (1, 99))
    return np.clip((h - lo) / (hi - lo + 1e-6), 0, 1)


def store(px, path, quality):
    size = px.shape[0]
    full = np.ones((size, size, 4), np.float32)
    full[..., :3] = px if px.ndim == 3 else px[..., None]
    im = bpy.data.images.new('done', size, size)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.clip(full, 0, 1).ravel())
    im.filepath_raw = path
    im.file_format = 'WEBP'
    im.save(quality=quality)
    bpy.data.images.remove(im)
    return os.path.getsize(path) // 1024


os.makedirs(OUT, exist_ok=True)
for name, (source, tint, contrast, rough, swing, lean, turn) in SKINS.items():
    if ONLY and name not in ONLY:
        continue
    c = picture(source, 'Diffuse')
    n = picture(source, 'nor_gl') * 2 - 1
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    # Broad patches would give the repeats away: every part of the tile is brought to the same average.
    even = np.stack([c[..., i] / (blur(c[..., i], 0.13) * 0.8 + c[..., i].mean() * 0.2 + 1e-4) for i in range(3)], -1)
    grey = (even @ np.array([0.2126, 0.7152, 0.0722], np.float32))[..., None]
    # Moss on stone stays green and leaves stay red, by as much as the surface is allowed.
    own = grey * np.clip(even / np.maximum(grey, 1e-3), 0.3, 3) ** tint
    own = np.clip(own, 0.02, 6) ** contrast
    own /= own.reshape(-1, 3).mean(0)
    nx, ny, nz = n[..., 0] * lean, n[..., 1] * lean, np.maximum(n[..., 2], 0.05)
    k = 1 / np.sqrt(nx * nx + ny * ny + nz * nz)
    nx, ny, nz = nx * k, ny * k, nz * k
    h = raise_(nx, ny, nz)
    # What stands proud is rubbed smooth; hollows hold dust.
    g = grey[..., 0]
    r = np.clip(rough + swing * (0.5 - h) * 0.9 - swing * np.clip(g / (blur(g, 0.02) + 1e-3) - 1, -0.6, 0.9) * 0.5, 0.05, 1)
    maps = [np.sqrt(np.clip(own, 0, 4) / 4), nx * 0.5 + 0.5, ny * 0.5 + 0.5, r, h]
    if turn:
        maps = [np.rot90(m, turn).copy() for m in maps]
        if turn == 1:
            maps[1], maps[2] = 1 - maps[2], maps[1]
    col, nx, ny, r, h = maps
    a = store(col, os.path.join(OUT, f'{name}-c.webp'), 80)
    b = store(np.block([[nx, ny], [r, h]]), os.path.join(OUT, f'{name}-d.webp'), 64)
    say(f'{name:8s} from {source}: {a} + {b} KB, spread {col.std():.3f}')
