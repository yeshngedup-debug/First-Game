"""Casts the thunder drum of the marsh and the bronze masts that call the lightning.

    blender -b --factory-startup --python art/drum.py -- src/assets/drum.glb

The thunder god of the old books lives in a marsh and makes thunder by drumming on his belly. `drum` is his altar: a
round dais with a bronze drum taller than a house, its skin towards -y; `mast` is one mast, 11 m tall. Metres.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, ball, box, finish_set, floor, lamp, paint, shape, solid, tube
from timber import Q, disc, glyph, plate, scroll, spike

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 512 if DRAFT else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
SPARK = 'lit #9fc4ff'


def ring(kind, c, r, thick, axis='z', n=28, sides=6, flat=1.0):
    pts = []
    for i in range(n + 1):
        a = i / n * math.tau
        d = V((math.cos(a), math.sin(a), 0)) if axis == 'z' else V((math.cos(a), 0, math.sin(a)))
        pts.append(V(c) + d * r)
    tube(kind, pts, [thick] * (n + 1), sides, flat, None, Z if axis == 'z' else Y)


# Dais: three round steps of wedge stones ----------------------------------------------------
for r, z0, z1 in ((8.6, -1.6, 0.35), (7.5, 0.3, 0.7), (6.4, 0.6, 1.05)):
    tube('stone', [V((0, 0, z0)), V((0, 0, z1 - 0.07)), V((0, 0, z1))], [r + 0.05, r, r - 0.08], 36)
    floor(0, 0, r, 0, z1)
for i in range(18):
    a = i / 18 * math.tau
    box('stone', (0, 0, 0), (0.09, 1.1, 0.05), w=0, m=Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((0, 6.95, 0.72)))
ring('bronze', (0, 0, 1.06), 5.9, 0.07, flat=0.6)
ring('bronze', (0, 0, 1.06), 5.0, 0.05, flat=0.6)
for i in range(8):
    # The eight signs between the two rings.
    a = i / 8 * math.tau
    m = Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((0, -5.45, 1.07))
    for k in range(3):
        for s in ((-1, 1) if (i >> k) & 1 else (0,)):
            box('bronze', (s * 0.3, (k - 1) * 0.24, 0), (0.42 if s else 1.02, 0.11, 0.07), w=0, m=m)

# The drum, slung in a frame of cloud -----------------------------------------------------------
C = V((0, 0.2, 4.35))
R, D = 2.75, 1.7
prof = [(-D, R * 0.9), (-D * 0.86, R * 0.96), (-D * 0.5, R * 1.05), (0, R * 1.09), (D * 0.5, R * 1.05), (D * 0.86, R * 0.96), (D, R * 0.9)]
tube('drum', [C + Y * y for y, _ in prof], [r for _, r in prof], 36, 1, None, Z)
for s in (-1, 1):
    plate('skin', C + Y * s * (D + 0.02), R * 0.9, Y * s, 40)
    ring('bronze', C + Y * s * (D - 0.02), R * 0.93, 0.13, 'y', 36)
    for i in range(28):
        a = i / 28 * math.tau
        ball('bronze', C + Y * s * (D - 0.36) + (X * math.cos(a) + Z * math.sin(a)) * R * 0.985, 0.1, n=1)
    # Thunder spirals round a heart of three commas.
    ring('ink', C + Y * s * (D + 0.03), R * 0.78, 0.045, 'y', 36, 4)
    ring('ink', C + Y * s * (D + 0.03), R * 0.4, 0.045, 'y', 24, 4)
    for i in range(8):
        a = i / 8 * math.tau
        c = C + Y * s * (D + 0.035) + (X * math.cos(a) + Z * math.sin(a)) * R * 0.59
        tube('ink', [c + (X * math.cos(k * 0.8 + a) + Z * math.sin(k * 0.8 + a)) * 0.36 * (1 - k * 0.085) for k in range(10)], [0.04] * 10, 4, 1, None, Y)
    for i in range(3):
        a = i / 3 * math.tau
        pts = [C + Y * s * (D + 0.035) + (X * math.cos(a + k * 0.42) + Z * math.sin(a + k * 0.42)) * (0.85 - k * 0.12) for k in range(6)]
        tube('ink', pts, [0.02, 0.09, 0.16, 0.2, 0.17, 0.06], 6, 0.25, None, Y)
ring('bronze', C, R * 1.1, 0.1, 'y', 40)
for i in range(6):
    # Beast masks hold rings round the waist.
    a = i / 6 * math.tau + 0.52
    o = X * math.cos(a) + Z * math.sin(a)
    ball('bronze', C + o * R * 1.1, 0.24, (1, 1.1, 1), 2)
    t = Matrix.Rotation(a, 4, 'Y')
    tube('bronze', [C + o * R * 1.17 + (Y * math.cos(k * math.tau / 10) + o.cross(Y) * math.sin(k * math.tau / 10)) * 0.27 for k in range(11)], [0.045] * 11, 4, 1, None, o)
for s in (-1, 1):
    x = R * 1.1 + 0.62
    box('stone', (s * x, 0.2, 1.3), (1.5, 2.9, 0.55), (0.92, 0.94), 0.08)
    # A post like a rising cloud, forked to carry the axle.
    tube('wood', [V((s * x, 0.2, 1.5)), V((s * (x + 0.12), 0.2, 3.0)), V((s * (x + 0.1), 0.2, 4.6)), V((s * (x - 0.02), 0.2, 6.4)), V((s * (x - 0.2), 0.2, 7.7))], [0.42, 0.36, 0.4, 0.3, 0.24], 9)
    for y in (-1, 1):
        tube('wood', [V((s * x, 0.2 + y * 1.25, 1.5)), V((s * (x + 0.05), 0.2 + y * 0.95, 2.4)), V((s * (x + 0.1), 0.2 + y * 0.3, 3.4))], [0.24, 0.22, 0.14], 7)
        scroll('gilt', s * (x + 0.02), 0.2 + y * 0.42, 5.2, 0.42, s, 0, 0.11, 10)
        scroll('gilt', s * (x + 0.02), 0.2 + y * 0.42, 6.5, 0.34, -s, 0, 0.09, 10)
        scroll('gilt', s * (x + 0.05), 0.2 + y * 0.42, 3.0, 0.3, -s, 0, 0.08, 9)
    disc('bronze', V((s * (R * 1.12 + 0.12), 0.2, C.z)), 0.4, 0.5, X, 12)
    for z in (2.2, 4.0, 6.0):
        tube('gilt', [V((s * (x + 0.08), 0.2, z)), V((s * (x + 0.08), 0.2, z + 0.16))], [0.46, 0.46], 10)
    solid(s * x, 0.2, 0.8, 1.45, 7, low=1)
beam = [V((-R * 1.1 - 1.5, 0.2, 8.3)), V((-R * 1.1 - 0.7, 0.2, 7.75)), V((-1.4, 0.2, 7.85)), V((0, 0.2, 8.0)), V((1.4, 0.2, 7.85)), V((R * 1.1 + 0.7, 0.2, 7.75)), V((R * 1.1 + 1.5, 0.2, 8.3))]
tube('wood', beam, [0.12, 0.3, 0.33, 0.36, 0.33, 0.3, 0.12], 9)
for s in (-1, 1):
    for x, r in ((0.95, 0.42), (1.8, 0.33), (2.6, 0.27)):
        scroll('gilt', s * x, 0.2, 8.5 + 0.12 * (x < 1), r, s, 0, 0.1, 10)
# A flaming pearl over all, with a spark in it.
ball(SPARK, (0, 0.2, 9.1), 0.3, n=2)
for a in range(5):
    q = a / 5 * math.tau
    d = V((math.cos(q), math.sin(q), 0))
    tube('gilt', [V((0, 0.2, 8.55)) + d * 0.2, V((0, 0.2, 9.0)) + d * 0.44, V((0, 0.2, 9.5)) + d * 0.22 + X * 0.05, V((0, 0.2, 9.95)) + d * 0.08], [0.09, 0.1, 0.07, 0.01], 5)
# Two beaters lie ready on a stand.
for s in (-1, 1):
    tube('wood', [V((s * 0.34, -3.7, 1.9)), V((s * 0.46, -2.6, 2.05))], [0.055, 0.06], 6)
    ball('skin', (s * 0.33, -3.85, 1.88), 0.23, n=2)
box('wood', (0, -3.0, 1.75), (1.5, 0.16, 0.14), w=0.02)
for s in (-1, 1):
    box('wood', (s * 0.62, -3.0, 1.38), (0.13, 0.13, 0.7), w=0)
solid(0, 0.2, R * 1.05, D, 7.2, low=1.0)
solid(0, -3.1, 0.75, 0.5, 2.0, low=1.0)
lamp(0, 0.2, 9.0, 16, 'spark')
shape('drum', far=0.16)

# Mast --------------------------------------------------------------------------------------------------
box('stone', (0, 0, -0.5), (2.0, 2.0, 1.5), (0.9, 0.9), 0.08)
box('stone', (0, 0, 0.42), (1.5, 1.5, 0.4), (0.86, 0.86), 0.05)
tube('bronze', [V((0, 0, z)) for z in (0.5, 0.8, 1.0)], [0.62, 0.5, 0.36], 12)
tube('bronze', [V((0, 0, 0.9)), V((0, 0, 5)), V((0, 0, 9.2))], [0.33, 0.26, 0.17], 10)
for z in (1.9, 3.6, 5.3, 7.0):
    tube('gilt', [V((0, 0, z)), V((0, 0, z + 0.09)), V((0, 0, z + 0.18))], [0.34, 0.42, 0.34], 10)
# A serpent of lightning climbs it.
N = 40
body = []
for i in range(N):
    t = i / (N - 1)
    a, q = t * math.tau * 2.6, 0.42 - 0.13 * t
    body.append(V((math.cos(a) * q, math.sin(a) * q, 1.4 + 6.9 * t)))
tube('gilt', body, [0.03 + 0.1 * min(1, i / 9) - 0.045 * max(0, i / N - 0.6) for i in range(N)], 6, 1, None, [V((p.x, p.y, 0)).normalized() for p in body])
for i in range(2, N - 1, 2):
    p = body[i]
    o = V((p.x, p.y, 0)).normalized()
    spike('gilt', p + o * 0.08, p + o * 0.2 - Z * 0.05, 0.045, 3)
h = body[-1]
o = V((h.x, h.y, 0)).normalized()
ball('gilt', h + o * 0.1 + Z * 0.1, 0.16, (1.1, 1.1, 0.9), 2)
spike('gilt', h + o * 0.2 + Z * 0.1, h + o * 0.52 + Z * 0.06, 0.1, 6)
# Three-pronged head, still humming.
tube('gilt', [V((0, 0, 9.1)), V((0, 0, 9.3)), V((0, 0, 9.5))], [0.24, 0.36, 0.2], 10)
spike('gilt', V((0, 0, 9.4)), V((0, 0, 11.4)), 0.13, 7)
for s in (-1, 1):
    tube('gilt', [V((0, 0, 9.4)), V((s * 0.55, 0, 9.55)), V((s * 0.72, 0, 10.1)), V((s * 0.56, 0, 10.9))], [0.1, 0.11, 0.08, 0.01], 6)
ball(SPARK, (0, 0, 9.85), 0.19, n=2)
for i in range(6):
    # Chains hang from its shoulders.
    for s in (-1, 1):
        c = V((s * (0.6 + 0.0 * i), 0, 9.3 - i * 0.2))
        u = X if i % 2 else Y
        tube('bronze', [c + Z * math.cos(k * math.tau / 6) * 0.13 + u * math.sin(k * math.tau / 6) * 0.07 for k in range(7)], [0.024] * 7, 3)
solid(0, 0, 0.85, 0, 8)
lamp(0, 0, 9.8, 12, 'spark')
shape('mast', far=0.22, weight=1.1)

image = bpy.data.images.new('drum', SIZE, SIZE)
MATS = {
    'stone': paint(image, 'stone', '#4c5456', '#6b7474', '#98a19c', '#252b2e', moss=0.9, cracks=0.9, edge=0.8, tone=0.2),
    'bronze': paint(image, 'bronze', '#3f6a5c', '#6f7a4c', '#c6a75c', '#24362f', edge=1.0, tone=0.06),
    'gilt': paint(image, 'gilt', '#9a7430', '#c99a44', '#ffe29a', '#4f3a18', edge=1.0, tone=0.05),
    'drum': paint(image, 'drum', '#5a2320', '#7c302a', '#aa5444', '#2a100e', edge=0.6, tone=0.0, stretch=(0.6, 2.2, 0.6)),
    'skin': paint(image, 'skin', '#cbb88e', '#e4d6b2', '#f8efd6', '#7d6a48', edge=0.4, tone=0.0),
    'ink': paint(image, 'ink', '#1d2c4a', '#2b426c', '#5d7fb4', '#0f1828', edge=0.6, tone=0.0),
    'wood': paint(image, 'wood', '#3a2b2a', '#54403c', '#7d625a', '#1c1312', edge=0.7, tone=0.05, stretch=(1.6, 1.6, 0.4)),
}
finish_set(MATS, OUT, SIZE)
