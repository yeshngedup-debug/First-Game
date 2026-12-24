"""Sculpts one limestone basin of the Jade Pools, to be laid down a hillside many times over.

    blender -b --factory-startup --python art/pools.py -- src/assets/pools.glb

After the travertine terraces of Huanglong: water leaves lime wherever it spills, so each pool builds its own wall,
scalloped along the lip and hung with stone drapery below. The lip lies at z = 0 and the water just under it; the
spill faces -y. About 14 m across. `pools` in src/world/places.ts lays them out.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, finish_set, paint, put, shape

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 512 if DRAFT else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
V = Vector


def basin(seed, lobes, squash):
    """Rings of points from the middle of the floor, up over the lip and down the drapery."""
    n = 220 if DRAFT else 420
    bm = bmesh.new()
    rings = []
    # (how far out, height, how strongly the lip's scallops and the drapery's folds show)
    inside = [(0.05, -0.95, 0), (0.3, -0.95, 0.1), (0.55, -0.88, 0.3), (0.74, -0.72, 0.6), (0.86, -0.44, 0.85), (0.93, -0.16, 1), (0.965, -0.02, 1), (0.985, 0.045, 1), (1.005, 0.05, 1), (1.025, 0.02, 1), (1.04, -0.05, 1)]
    fall = [(1.045 + 0.012 * i + 0.05 * (i / 14) ** 2, -0.12 - 5.2 * (i / 14) ** 1.25, 1) for i in range(15)]
    for q, z, s in inside + fall:
        ring = []
        down = max(0, -z - 0.05) / 5.2 if q > 1.01 else 0
        for k in range(n):
            a = k / n * math.tau
            d = V((math.cos(a), math.sin(a), 0))
            # Broad bays along the lip, and small ones within them.
            w = noise.noise(d * 1.3 + V((seed, 0, 0)))
            bays = abs(math.sin(a * lobes / 2 + w * 2.2)) ** 0.7
            bits = abs(math.sin(a * lobes * 2.5 + w * 5)) ** 0.8
            r = 7.0 * (0.9 + 0.1 * bays + 0.02 * bits + 0.07 * w)
            r = 7.0 * (1 - s) + r * s
            p = V((d.x * r * q, d.y * r * q * squash, z))
            if q > 1.03:
                # Drapery: columns of dripstone, thickest half-way down, tapering to points.
                f = a * 21 + noise.noise(V((d.x * 3, d.y * 3, z * 0.35 + seed))) * 4.5
                fold = abs(math.sin(f)) ** 0.6
                bulge = math.sin(min(1, down * 1.2) * math.pi) * 0.62 + 0.12
                p += d * (fold - 0.45) * bulge
                p += d * 0.34 * noise.noise(p * 0.55 + V((seed, 3, 0))) * min(1, down * 3)
                # Little steps where the film of water has paused on its way.
                p += d * 0.07 * abs(math.sin(z * 5.5 + w * 3 + fold * 1.4))
            elif q < 0.9:
                p.z += 0.05 * noise.noise(p * 0.8)
            else:
                p.z += 0.035 * noise.noise(p * 1.7)
            ring.append(bm.verts.new(p))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(rings[0])
    put('lime', bm)


basin(1, 9, 0.82)
shape('basin1', far=0.15, carve=2000, reach=0.35, sharp=70)
basin(7, 7, 0.95)
shape('basin2', far=0.15, carve=2000, reach=0.35, sharp=70)

image = bpy.data.images.new('pools', SIZE, SIZE)
MATS = {'lime': paint(image, 'lime', '#dfcfa8', '#eee3c8', '#fffaea', '#8f6c3c', edge=0.8, tone=0.0, stretch=(0.9, 0.9, 0.16), grade=(2, -5.4, -0.8, '#d0a262', 0.5), alone=True, deep=0.75)}
finish_set(MATS, OUT, SIZE)
