"""Sculpts the gate the demons come through.

    blender -b --factory-startup --python art/demongate.py -- src/assets/demongate.glb

Two horns taller than a house, torn up out of the ground until they all but meet, with the mask of whatever wears them
staring from the gap. The tear itself, in the space between, is drawn by the game: 15 m across, its middle 7 m up.
Front towards -y. Metres.
"""
import math
import os
import random
import sys

import bpy
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, ball, finish_set, gather, lamp, paint, shape, solid, tube
from timber import spike

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 512 if DRAFT else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
rng = random.Random(6)
H, FIRE = 'horn', 'lit #ff3a22'


def bend(keys, n):
    """A smooth path through points with a thickness each."""
    out, rad = [], []
    for i in range(n + 1):
        s = i / n * (len(keys) - 1)
        k = min(int(s), len(keys) - 2)
        t = s - k
        a, b, c, d = (V(keys[min(max(k + j, 0), len(keys) - 1)][:3]) for j in (-1, 0, 1, 2))
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        rad.append(keys[k][3] + (keys[k + 1][3] - keys[k][3]) * t)
    return out, rad


# Half the size, so the brushes suit it. Horns, ringed like a ram's, with thorns down their backs --------------------
for s in (-1, 1):
    path, rad = bend([(s * 3.3, 0.2, -1.2, 1.15), (s * 4.5, 0.1, 0.6, 1.05), (s * 5.0, 0, 2.7, 0.9), (s * 4.6, 0, 4.9, 0.72), (s * 3.2, 0, 6.7, 0.52), (s * 1.5, -0.1, 7.6, 0.3), (s * 0.55, -0.3, 8.3, 0.03)], 64)
    rad = [r * (1 + 0.1 * abs(math.sin(i * 0.95)) + 0.05 * noise.noise(p * 2)) for i, (p, r) in enumerate(zip(path, rad))]
    tube(H, path, rad, 18, 0.92, None, Y)
    for i in range(8, 58, 6):
        d = (path[i + 1] - path[i]).normalized()
        o = (V((s, 0, 0)) - d * d.x * s).normalized()
        o = (o + Y * rng.uniform(-0.35, 0.35)).normalized()
        L = rad[i] * rng.uniform(1.3, 2.0)
        p = path[i] + o * rad[i] * 0.7
        tube(H, [p, p + o * L * 0.6 + d * L * 0.25, p + o * L + d * L * 0.8], [rad[i] * 0.42, rad[i] * 0.26, 0.015], 8)
    # Roots of rock dragged up with them.
    for i in range(9):
        a = i / 9 * math.tau + rng.uniform(-0.2, 0.2)
        d = V((math.cos(a), math.sin(a), 0))
        c = V((s * 3.9, 0.1, -0.5))
        q = rng.uniform(0.8, 1.6)
        tube(H, [c + d * 0.6 + Z * q, c + d * 1.4 + Z * (q * 0.45), c + d * rng.uniform(2.2, 3.1) - Z * 0.35], [0.5, 0.42, 0.1], 8)
shape('horns', carve=5200, reach=0.12, melt=0.075, scale=2.0, weight=1.0, sharp=52)

# The mask: a beast's brow, hollow eyes, a jaw of tusks ------------------------------------------------------------------
ball(H, (0, -0.1, 7.05), 0.85, (1.0, 0.6, 0.85), 3)
tube(H, [V((0, -0.55, 7.35)), V((0, -0.8, 6.9)), V((0, -0.85, 6.55))], [0.2, 0.24, 0.26], 9)
for s in (-1, 1):
    tube(H, [V((s * 0.1, -0.62, 7.12)), V((s * 0.45, -0.66, 7.36)), V((s * 0.95, -0.35, 7.75)), V((s * 1.3, 0.0, 8.35))], [0.16, 0.2, 0.17, 0.02], 9)
    tube(H, [V((s * 0.3, -0.62, 6.72)), V((s * 0.72, -0.45, 6.72)), V((s * 0.95, -0.1, 7.05))], [0.18, 0.2, 0.15], 8)
    tube(H, [V((s * 0.32, -0.55, 6.45)), V((s * 0.62, -0.62, 6.0)), V((s * 0.78, -0.75, 5.35)), V((s * 0.62, -0.85, 4.8))], [0.2, 0.16, 0.1, 0.01], 8)
    tube(H, [V((s * 0.62, -0.1, 6.6)), V((s * 1.1, 0.0, 6.2)), V((s * 1.5, 0.05, 5.4))], [0.2, 0.14, 0.01], 8)
    for x, L in ((0.12, 0.5), (0.22, 0.34)):
        tube(H, [V((s * x, -0.72, 6.4)), V((s * x, -0.76, 6.4 - L))], [0.075, 0.008], 6)
    ball(H, (s * 0.12, -1.0, 6.62), 0.1, n=2)
shape('mask', carve=2000, reach=0.07, melt=0.04, scale=2.0, weight=1.9, sharp=50)
for s in (-1, 1):
    ball(FIRE, (s * 0.36, -0.52, 6.98), 0.17, (1.35, 0.6, 0.7), 2)
    ball('coal', (s * 0.38, -0.42, 6.98), 0.27, (1.35, 0.5, 0.8), 2)
# Seams of heat run up the horns.
for s in (-1, 1):
    path, rad = bend([(s * 3.3, 0.2, -1.2, 1.15), (s * 4.5, 0.1, 0.6, 1.05), (s * 5.0, 0, 2.7, 0.9), (s * 4.6, 0, 4.9, 0.72), (s * 3.2, 0, 6.7, 0.52), (s * 1.5, -0.1, 7.6, 0.3)], 40)
    for j, (i0, i1, turn) in enumerate(((7, 19, 0.2), (14, 25, 2.4), (21, 33, 0.9), (10, 17, 4.0), (27, 36, 2.9))):
        seam = []
        for i in range(i0, i1):
            d = (path[i + 1] - path[i]).normalized()
            u = d.cross(Y).normalized()
            a = turn + 0.35 * math.sin(i * 1.7) + 0.05 * i
            seam.append(path[i] + (u * math.cos(a) + d.cross(u) * math.sin(a)) * rad[i] * 1.03)
        tube(FIRE, seam, [0.012 + 0.055 * math.sin(k / (len(seam) - 1) * math.pi) * (0.6 + 0.4 * math.sin(k * 2.3)) for k in range(len(seam))], 4)
# Chains bind it to stakes; four have held.
for sx, sy, z in ((-1, -1, 5.6), (1, -1, 4.6), (-1, 1, 4.4), (1, 1, 5.8)):
    a = V((sx * 4.75, 0, z * 0.82))
    b = V((sx * 6.6, sy * 4.2, 0.35))
    m = 17
    for i in range(m):
        t = (i + 0.5) / m
        c = a.lerp(b, t) - Z * 0.85 * math.sin(t * math.pi)
        d = ((a.lerp(b, min(1, t + 0.03)) - Z * 0.85 * math.sin(min(1, t + 0.03) * math.pi)) - c).normalized()
        u = d.cross(Z if i % 2 else X).normalized()
        tube('iron', [c + d * math.cos(k * math.tau / 7) * 0.24 + u * math.sin(k * math.tau / 7) * 0.13 for k in range(8)], [0.045] * 8, 4)
    tube('iron', [b - Z * 0.8, b + Z * 0.5, b + Z * 0.75 + X * sx * 0.12], [0.16, 0.15, 0.1], 6)
# Splinters of black glass stand all round, leaning away from the tear.
for i in range(34):
    a = i * 2.39996
    r = 5.9 + (i % 5) * 0.75
    p = V((math.cos(a) * r, math.sin(a) * r * 0.8, -0.3))
    if abs(p.x) < 2.6:
        continue
    o = V((p.x, p.y, 0)).normalized()
    L = rng.uniform(0.7, 2.3)
    w = 0.13 + L * 0.1
    tip = p + Z * L + o * L * rng.uniform(0.15, 0.5)
    tube('glass', [p, p.lerp(tip, 0.55) + V((rng.uniform(-0.08, 0.08), rng.uniform(-0.08, 0.08), 0)), tip], [w, w * 0.72, 0.01], 5)
    if i % 3 == 0:
        tube('glass', [p + o * 0.2, p + o * 0.55 + Z * L * 0.45], [w * 0.7, 0.01], 5)
shape('bonds', weight=0.9, scale=2.0)
for s in (-1, 1):
    solid(s * 8.6, 0.2, 2.2, 0, 11)
    lamp(s * 8.4, -2.4, 4.5, 12, 'fire')
lamp(0, -2, 13.6, 12, 'fire')
gather('demongate', [('horns', Matrix()), ('mask', Matrix()), ('bonds', Matrix())], far=0.18)

image = bpy.data.images.new('demongate', SIZE, SIZE)
MATS = {
    H: paint(image, H, '#2a2226', '#40343a', '#7a6468', '#120c10', cracks=0.7, edge=1.0, tone=0.0, stretch=(1.4, 1.4, 1.0), grade=(2, -0.6, 2.2, '#5a1c1c', 0.55), alone=True, deep=0.3),
    'coal': paint(image, 'coal', '#1a0c0c', '#2c1010', '#5a1a14', '#080404', edge=0.4, tone=0.0),
    'iron': paint(image, 'iron', '#332d2c', '#4e423e', '#86706a', '#171110', edge=0.9, tone=0.12),
    'glass': paint(image, 'glass', '#1f161c', '#35242c', '#8a5058', '#0c070a', edge=1.0, tone=0.2, grade=(2, 1.0, 3.0, '#6e1f28', 0.0)),
}
finish_set(MATS, OUT, SIZE)
