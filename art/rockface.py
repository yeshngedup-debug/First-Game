"""Chisels a wall of rock as one picture that repeats without a seam.

    blender -b --factory-startup --python art/rockface.py -- src/assets/rock.webp

The picture is grey, half white on average: the game multiplies it by the colour of the land, so one cliff
serves snow, sand and ember alike. Up in the picture is up in the world.
"""
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, say

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 512 if DRAFT else 1024
rng = np.random.default_rng(5)
ax = (np.arange(SIZE, dtype=np.float32) + 0.5) / SIZE
# Row 0 is the bottom, as in Blender's pictures, so y grows upwards.
X, Y = np.meshgrid(ax, ax)


def wrap(d):
    """Distance the short way round, so that the right edge meets the left."""
    return (d + 0.5) % 1 - 0.5


def noise(across, up, octaves=4, seed=0):
    """Smooth value noise that repeats, with its own number of lumps each way."""
    out, amp, total = np.zeros((SIZE, SIZE), np.float32), 1.0, 0.0
    r = np.random.default_rng(seed)
    for o in range(octaves):
        nx, ny = across * 2 ** o, up * 2 ** o
        g = r.random((ny, nx), dtype=np.float32)
        u, v = X * nx, Y * ny
        i, j = u.astype(int), v.astype(int)
        f, t = u - i, v - j
        f, t = f * f * (3 - 2 * f), t * t * (3 - 2 * t)
        a, b = g[j % ny, i % nx], g[j % ny, (i + 1) % nx]
        c, d = g[(j + 1) % ny, i % nx], g[(j + 1) % ny, (i + 1) % nx]
        out += amp * ((a + (b - a) * f) * (1 - t) + (c + (d - c) * f) * t)
        total += amp
        amp *= 0.5
    return out / total * 2 - 1


def scatter(count):
    """Points spread evenly, with some play."""
    k = np.arange(count)
    return (k * 0.7548777 + rng.uniform(-0.035, 0.035, count)) % 1, (k * 0.5698403 + rng.uniform(-0.035, 0.035, count)) % 1


def near(px, py, rx, ry):
    """The patch of the picture round a point, and how far each spot in it lies from there."""
    i = np.arange(int((px - rx) * SIZE), int((px + rx) * SIZE) + 1) % SIZE
    j = np.arange(int((py - ry) * SIZE), int((py + ry) * SIZE) + 1) % SIZE
    at = np.ix_(j, i)
    return at, wrap(X[at] + wx[at] - px), wrap(Y[at] + wy[at] - py)


def slabs(count, tall, tilt, step):
    """Jointed rock: every spot belongs to its nearest block, each a flat face at its own depth and lean. Also gives the way to the joint."""
    first = np.full((SIZE, SIZE), 9.0, np.float32)
    second, h = first.copy(), np.zeros((SIZE, SIZE), np.float32)
    r = 2.3 / np.sqrt(count)
    for px, py in zip(*scatter(count)):
        at, dx, dy = near(px, py, min(0.499, r / np.sqrt(tall)), min(0.499, r * np.sqrt(tall)))
        # Squarish cells, so the joints run up and across rather than every way.
        q = (np.abs(dx) ** 3 * tall ** 1.5 + np.abs(dy) ** 3 / tall ** 1.5) ** (1 / 3)
        old, nearer = first[at], q < first[at]
        second[at] = np.where(nearer, old, np.minimum(second[at], q))
        first[at] = np.where(nearer, q, old)
        face = rng.uniform(-step, step) + rng.normal(0, tilt) * dx + rng.normal(-0.35 * tilt, tilt * 0.6) * dy
        h[at] = np.where(nearer, face, h[at])
    return h, second - first


def scars(count, tall, steep, bend):
    """Chisel strokes: each point holds up a small leaning dome, and the highest wins, with crisp ridges between."""
    h = np.full((SIZE, SIZE), -9.0, np.float32)
    r = 2.1 / np.sqrt(count)
    for px, py in zip(*scatter(count)):
        at, dx, dy = near(px, py, r, min(0.499, r * tall))
        q = rng.uniform(-0.3, 0.3) * steep * r + rng.normal(0, steep) * dx + rng.normal(-0.2 * steep, steep * 0.7) * dy / tall - bend * (dx * dx + dy * dy / tall ** 2)
        h[at] = np.maximum(h[at], q)
    return h


def blur(a, r):
    """Round-the-corner blur."""
    f = np.fft.rfft2(a)
    fy, fx = np.fft.fftfreq(SIZE)[:, None] * SIZE, np.fft.rfftfreq(SIZE)[None] * SIZE
    return np.fft.irfft2(f * np.exp(-2 * (np.pi * r) ** 2 * (fx * fx + fy * fy)), s=a.shape).astype(np.float32)


wx, wy = noise(5, 5, 5, 1) * 0.03, noise(5, 5, 5, 2) * 0.03
a, ea = slabs(22, 2.4, 0.22, 0.05)
b, eb = slabs(80, 1.9, 0.3, 0.016)
c = scars(420, 1.5, 0.55, 26.0)
d = scars(1500, 1.2, 0.5, 60.0)
say('chiselled')
beds = noise(3, 16, 3, 3)
h = a + b + c * 0.34 + d * 0.16 + beds * 0.012 + noise(28, 28, 5, 4) * 0.009
# The arrises of the blocks are worn, and grit has washed out of some joints.
open_ = np.clip(noise(6, 6, 3, 9) * 2.6 + 0.45, 0, 1)
h -= np.clip(1 - ea / 0.02, 0, 1) ** 2 * 0.012 * (0.35 + 0.65 * open_) + np.clip(1 - eb / 0.012, 0, 1) ** 2 * 0.007 * open_
h = blur(h, 0.0006)
crack = np.clip(1 - ea / 0.0035, 0, 1) * np.clip(noise(7, 7, 3, 8) * 3 + 0.4, 0, 1)

step = 1 / SIZE
nx = (np.roll(h, 1, 1) - np.roll(h, -1, 1)) / (2 * step)
ny = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) / (2 * step)
n = 1 / np.sqrt(nx * nx + ny * ny + 1.4)
light = np.clip((nx * -0.32 + ny * 0.66 + 0.8) * n / 1.05, 0, 1.25)
hollow = np.ones_like(h)
for r, k in ((0.004, 15), (0.013, 8), (0.04, 5)):
    hollow *= np.clip(1 + (h - blur(h, r)) * k, 0.45, 1.12)
ridge = np.clip((h - blur(h, 0.0022)) * 150, 0, 1)
tone = 1 + noise(5, 5, 4, 5) * 0.16 + beds * 0.1
rain = 1 - 0.16 * np.clip(noise(18, 2, 4, 6) * 2.2 - 0.1, 0, 1)
v = (0.3 + 0.7 * light) * hollow * tone * rain + ridge * 0.16
v *= 1 - 0.4 * blur(crack, 0.0006)
# No part of the picture may stand out from afar, or its repeats would show.
v /= 0.25 + 0.75 * blur(v, 0.11) / v.mean()
v = 0.5 + (v - v.mean()) * 0.155 / v.std()
v = np.clip(v, 0.04, 0.97)
px = np.ones((SIZE, SIZE, 4), np.float32)
# Shadows lean cool and light warm.
for i, k in enumerate((1.04, 1.0, 0.94)):
    px[..., i] = 0.5 * (v / 0.5) ** k
done = bpy.data.images.new('done', SIZE, SIZE)
done.pixels.foreach_set(px.ravel())
done.filepath_raw = os.path.abspath(OUT)
done.file_format = 'WEBP'
done.save(quality=82)
say(f'saved, average {px[..., :3].mean():.3f}, spread {px[..., :3].std():.3f}')
