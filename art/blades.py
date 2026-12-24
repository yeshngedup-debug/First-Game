"""Forges the swords of the Tomb of Ten Thousand Swords, and the greatest of them all.

    blender -b --factory-startup --python art/blades.py -- src/assets/blades.glb

Seven weapons left standing point down in the earth for a thousand years, each with its origin where it enters the
ground, and `titan`, the sword that split the Thousand Pillar Vale, a hundred metres long. The game plants them.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, ball, box, finish_set, paint, put, shape, solid, tube
from timber import Q, scroll, spike

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 512 if DRAFT else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
V = Vector
Y, Z = V((0, 1, 0)), V((0, 0, 1))
rng = random.Random(4)
# Sculpted four times over, so the brush strokes in kit.py suit them.
K = 4.0


def blade(kind, z0, z1, rows, thick, chip=0.0, curve=0.0, snap=0.0):
    """A blade standing on its point: `rows` is (share of the way up, half width). `chip` bites the edges, `snap` breaks the top off raggedly."""
    bm = bmesh.new()
    n = 30
    rings = []
    for i in range(n + 1):
        t = i / n
        k = next(j for j in range(len(rows) - 1) if rows[j + 1][0] >= t - 1e-6)
        (t0, w0), (t1, w1) = rows[k], rows[k + 1]
        w = w0 + (w1 - w0) * (t - t0) / max(1e-6, t1 - t0)
        z = z0 + (z1 - z0) * t
        bend = curve * (t - 0.2) ** 2
        ring = []
        for s, e, d in ((-1, 1, 0), (-1, 0.55, 0.7), (0, 0, 1), (1, 0.55, 0.7), (1, 1, 0), (1, 0.55, -0.7), (0, 0, -1), (-1, 0.55, -0.7)):
            x = s * e * w
            if e == 1 and chip:
                x -= s * chip * w * max(0, noise.noise(V((s * 3, 0, z * 1.9))) * 1.6 - 0.35)
            zz = z
            if snap and i == n:
                zz -= snap * (0.5 + 0.5 * math.sin(s * e * 4.7 + d))
            ring.append(bm.verts.new((x + bend, d * thick * (1 if w > 0.02 else 0.3), zz)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(8):
            bm.faces.new((a[k], a[(k + 1) % 8], b[(k + 1) % 8], b[k]))
    bm.faces.new(rings[-1])
    put(kind, bm)


def hilt(z, w, kind='bronze', grip='cord', length=0.95, wings=1.0, ring=False):
    """Guard, grip and pommel above a blade that ends at height z."""
    for s in (-1, 1):
        tube(kind, [V((0, 0, z)), V((s * w * 1.1, 0, z - 0.02)), V((s * w * 1.9 * wings, 0, z + 0.1)), V((s * w * 2.3 * wings, 0, z + 0.32 * wings))], [0.15, 0.13, 0.1, 0.02], 6, 0.8)
    ball(kind, (0, 0, z + 0.03), 0.17, (1.1, 0.95, 1))
    tube(grip, [V((0, 0, z + 0.1)), V((0, 0, z + length * 0.5)), V((0, 0, z + length))], [0.085, 0.1, 0.085], 7)
    for i in range(5):
        q = z + 0.18 + i * (length - 0.3) / 4
        tube(grip, [V((0, 0, q)), V((0, 0, q + 0.05))], [0.112, 0.112], 7)
    if ring:
        tube(kind, [V((math.cos(i * math.tau / 10) * 0.17, 0, z + length + 0.17 + math.sin(i * math.tau / 10) * 0.17)) for i in range(11)], [0.045] * 11, 5)
    else:
        ball(kind, (0, 0, z + length + 0.06), 0.15, (1, 1, 0.8))
        spike(kind, V((0, 0, z + length + 0.12)), V((0, 0, z + length + 0.3)), 0.07, 5)


def moss(z, r):
    """Earth heaped where it stands."""
    for i in range(5):
        a = i * 2.4
        ball('earth', (math.cos(a) * r * 0.7, math.sin(a) * r * 0.55, z), r * rng.uniform(0.5, 0.8), (1.2, 1.1, 0.5))


# A long straight sword, a broad one, a snapped one, a sabre, a cleaver, a halberd, and a slender one still bright.
blade('steel', -1.6, 4.4, [(0, 0.02), (0.08, 0.17), (0.7, 0.24), (1, 0.26)], 0.055, 0.5)
hilt(4.4, 0.26)
moss(0, 0.42)
shape('sword1', far=0.35, scale=1 / K * 1.25, weight=1.3)
blade('rust', -1.4, 4.0, [(0, 0.03), (0.12, 0.34), (0.8, 0.44), (1, 0.46)], 0.09, 0.42)
hilt(4.0, 0.44, 'bronze', 'cord', 1.25, 0.8, True)
moss(0, 0.6)
shape('sword2', far=0.35, scale=1 / K * 1.5, weight=1.2)
blade('rust', -1.4, 2.3, [(0, 0.03), (0.15, 0.24), (1, 0.31)], 0.07, 0.6, snap=0.9)
moss(0, 0.5)
shape('sword3', far=0.4, scale=1 / K * 1.4, weight=1.2)
blade('steel', -1.5, 4.0, [(0, 0.02), (0.18, 0.24), (0.55, 0.2), (1, 0.15)], 0.05, 0.4, 0.75)
tube('bronze', [V((0.42, 0, 4.0)), V((0.45, 0, 4.12))], [0.27, 0.27], 10, 0.7)
tube('cord', [V((0.44, 0, 4.1)), V((0.6, 0, 4.7)), V((0.86, 0, 5.2))], [0.09, 0.1, 0.08], 7)
ball('bronze', (0.9, 0, 5.27), 0.14)
moss(0, 0.42)
shape('sword4', far=0.35, scale=1 / K * 1.25, weight=1.3)
blade('rust', -1.3, 5.6, [(0, 0.04), (0.1, 0.5), (0.9, 0.66), (1, 0.6)], 0.13, 0.3)
hilt(5.6, 0.6, 'bronze', 'cord', 1.9, 0.6)
for z in (3.2, 4.0, 4.8):
    # Rings hang through the back of the great cleaver.
    tube('bronze', [V((-0.62 + math.cos(i * math.tau / 9) * 0.17, math.sin(i * math.tau / 9) * 0.17, z)) for i in range(10)], [0.035] * 10, 4)
moss(0, 0.9)
shape('sword5', far=0.35, scale=1 / K * 2.0, weight=1.0)
tube('cord', [V((0, 0, -0.9)), V((0, 0, 6.2))], [0.085, 0.085], 7)
blade('steel', 6.1, 8.2, [(0, 0.12), (0.25, 0.26), (0.7, 0.16), (1, 0.01)], 0.06, 0.4)
for s in (-1, 1):
    tube('steel', [V((s * 0.05, 0, 6.5)), V((s * 0.42, 0, 6.35)), V((s * 0.66, 0, 6.8)), V((s * 0.6, 0, 7.3))], [0.06, 0.12, 0.1, 0.01], 5, 0.35)
tube('bronze', [V((0, 0, 5.9)), V((0, 0, 6.25))], [0.14, 0.12], 8)
for i in range(9):
    # What is left of its red tassel.
    a = i * 0.7
    tube('silk', [V((math.cos(a) * 0.1, math.sin(a) * 0.1, 5.95)), V((math.cos(a) * 0.26, math.sin(a) * 0.26, 5.6)), V((math.cos(a) * 0.2, math.sin(a) * 0.2, 5.1 + 0.2 * (i % 3)))], [0.03, 0.05, 0.01], 4)
moss(0, 0.4)
shape('sword6', far=0.35, scale=1 / K * 1.35, weight=1.2)
blade('bright', -1.5, 4.7, [(0, 0.015), (0.1, 0.13), (0.8, 0.16), (1, 0.17)], 0.05, 0.08)
hilt(4.7, 0.2, 'gold', 'cord', 0.95, 1.2)
moss(0, 0.4)
shape('sword7', far=0.35, scale=1 / K * 1.3, weight=1.3)


# The titan ------------------------------------------------------------------------------------
# Sculpted ten metres long and blown up ten times. Cracked, bitten, bound with chains, with moss in its fuller.
bm = bmesh.new()
rows = [(0.0, 0.42), (0.06, 0.52), (0.45, 0.56), (0.94, 0.6), (1.0, 0.62)]
rings = []
n = 60 if DRAFT else 130
prof = [(1, 0), (0.9, 0.1), (0.46, 0.21), (0.36, 0.21), (0.27, 0.125), (0, 0.11)]
side = prof + [(-x, y) for x, y in prof[-2::-1]]
loop = side + [(x, -y) for x, y in side[-2:0:-1]]
for i in range(n + 1):
    t = i / n
    k = next(j for j in range(len(rows) - 1) if rows[j + 1][0] >= t - 1e-6)
    (t0, w0), (t1, w1) = rows[k], rows[k + 1]
    w = w0 + (w1 - w0) * (t - t0) / (t1 - t0)
    ring = []
    for x, y in loop:
        p = V((x * w, y, -0.6 + 7.4 * t))
        if abs(x) > 0.8:
            # Great notches where it met something harder.
            bite = max(0, noise.noise(V((x * 2, 0, p.z * 1.1 + 3))) * 2.4 - 0.5) + 0.9 * max(0, noise.noise(V((x * 5, 1, p.z * 4))) - 0.12)
            p.x *= 1 - 0.32 * bite
        p += V((0, 1 if y >= 0 else -1, 0)) * 0.018 * noise.noise(p * 5)
        ring.append(bm.verts.new(p))
    rings.append(ring)
for a, b in zip(rings, rings[1:]):
    for k in range(len(loop)):
        bm.faces.new((a[k], a[(k + 1) % len(loop)], b[(k + 1) % len(loop)], b[k]))
bm.faces.new(rings[-1])
put('stone', bm)
# Guard: a beast's brow with wings of cloud either side.
for s in (-1, 1):
    tube('gilt', [V((0, 0, 6.8)), V((s * 0.6, 0, 6.72)), V((s * 1.15, 0, 6.82)), V((s * 1.6, 0, 7.12)), V((s * 1.72, 0, 7.5)), V((s * 1.45, 0, 7.62))], [0.36, 0.33, 0.28, 0.22, 0.14, 0.05], 9, 0.85)
    for x, r in ((0.55, 0.2), (0.95, 0.17), (1.3, 0.14)):
        for y in (-1, 1):
            scroll('gilt', s * x, y * 0.3, 6.95 + x * 0.12, r, s, 0, 0.07, 9)
    tube('gilt', [V((s * 0.5, 0, 6.55)), V((s * 0.75, 0, 6.3)), V((s * 1.05, 0, 6.2)), V((s * 1.4, 0, 6.3))], [0.16, 0.13, 0.09, 0.02], 6, 0.7)
    for y in (-1, 1):
        ball('gilt', (s * 0.2, y * 0.3, 6.92), 0.13, (1.2, 0.8, 0.9), 2)
        ball('jade', (s * 0.2, y * 0.39, 6.92), 0.07, (1.1, 0.8, 1), 2)
        spike('gilt', V((s * 0.16, y * 0.34, 6.64)), V((s * 0.2, y * 0.36, 6.4)), 0.06, 5)
        tube('gilt', [V((s * 0.12, y * 0.3, 7.02)), V((s * 0.34, y * 0.3, 7.1)), V((s * 0.52, y * 0.26, 7.3))], [0.07, 0.06, 0.01], 5)
for y in (-1, 1):
    ball('gilt', (0, y * 0.3, 6.78), 0.15, (1.3, 1, 0.7), 2)
tube('grip', [V((0, 0, 7.0)), V((0, 0, 7.8)), V((0, 0, 8.75))], [0.19, 0.22, 0.18], 12)
for i in range(15):
    a = i * 0.9
    z = 7.12 + i * 0.108
    tube('cord', [V((math.cos(a + k * 0.7) * 0.225, math.sin(a + k * 0.7) * 0.225, z + k * 0.012)) for k in range(10)], [0.036] * 10, 5)
tube('gilt', [V((0, 0, z)) for z in (8.7, 8.76, 8.86, 9.05, 9.22, 9.34)], [0.2, 0.29, 0.31, 0.27, 0.16, 0.03], 12)
# Chains thrown round it by whoever tried to pull it out.
for z0, tilt, r in ((2.1, 0.35, 0.68), (3.5, -0.3, 0.7), (4.6, 0.22, 0.7)):
    m = 26
    for i in range(m):
        a = i / m * math.tau
        c = V((math.cos(a) * r, math.sin(a) * 0.36, z0 + math.sin(a * 1.0) * tilt * 0.5 + math.cos(a) * tilt))
        d = V((-math.sin(a) * r, math.cos(a) * 0.36, 0)).normalized()
        u = Z if i % 2 else d.cross(Z)
        tube('iron', [c + d * math.cos(k * math.tau / 7) * 0.1 + u * math.sin(k * math.tau / 7) * 0.058 for k in range(8)], [0.02] * 8, 4)
for s, z in ((1, 2.4), (-1, 3.2)):
    # Broken ends still hang.
    for i in range(12):
        c = V((s * 0.7, -0.1, z - i * 0.14))
        u = V((1, 0, 0)) if i % 2 else V((0, 1, 0))
        tube('iron', [c + Z * math.cos(k * math.tau / 7) * 0.1 + u * math.sin(k * math.tau / 7) * 0.055 for k in range(8)], [0.02] * 8, 4)
solid(0, 0, 5.6, 2.0, 74)
shape('titan', far=0.16, scale=10.4, weight=0.75, sharp=45)

image = bpy.data.images.new('blades', SIZE, SIZE)
grain = (1.8, 1.8, 0.4)
MATS = {
    'steel': paint(image, 'steel', '#5d6a70', '#85959b', '#c4d0d2', '#38332f', edge=0.9, tone=0.0, stretch=grain, grade=(2, -0.4, 2.0, '#6d5140', 0.4)),
    'bright': paint(image, 'bright', '#a9c4cc', '#d2e4e6', '#ffffff', '#5f8088', edge=0.6, tone=0.0, stretch=grain),
    'rust': paint(image, 'rust', '#4b413c', '#665c56', '#a39c95', '#241a16', edge=0.9, tone=0.0, stretch=grain, grade=(2, -0.4, 3.4, '#74452c', 0.5)),
    'bronze': paint(image, 'bronze', '#4f6a56', '#86713f', '#c9a55c', '#2f3a2a', edge=0.9, tone=0.06),
    'gold': paint(image, 'gold', '#b67f30', '#dba94c', '#ffe7a4', '#6a4219', edge=0.9, tone=0.06),
    'cord': paint(image, 'cord', '#4a3426', '#6a4c38', '#94745a', '#23150e', edge=0.7, tone=0.06),
    'silk': paint(image, 'silk', '#7a1f1c', '#a32c26', '#cf5a48', '#3a0e0c', edge=0.6, tone=0.05),
    'earth': paint(image, 'earth', '#4a4a3a', '#676550', '#8c8a6c', '#2a291f', edge=0.4, tone=0.1),
    'stone': paint(image, 'stone', '#5c6a6a', '#7f908e', '#b9c8c2', '#2d3533', moss=0.5, cracks=0.95, edge=0.9, tone=0.0, stretch=(0.9, 0.9, 0.5), grade=(2, -0.4, 2.6, '#6f7f4a', 0.45)),
    'gilt': paint(image, 'gilt', '#7a6a3e', '#a8863f', '#e4c270', '#37301e', edge=1.0, tone=0.05, grade=(2, 6.0, 7.4, '#4d7a68', 0.35)),
    'grip': paint(image, 'grip', '#3f302a', '#58443a', '#7c6456', '#1d1410', edge=0.5, tone=0.0),
    'iron': paint(image, 'iron', '#3b3634', '#5a4a40', '#8d7462', '#1c1512', edge=0.8, tone=0.12),
    'jade': paint(image, 'jade', '#2f9a86', '#5fd0b8', '#d8fff2', '#17584c', edge=0.8, tone=0.0),
}
finish_set(MATS, OUT, SIZE)
