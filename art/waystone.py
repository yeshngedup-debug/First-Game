"""Sculpts and paints the waystone, then saves it as a GLB the game can load.

blender -b --factory-startup --python art/waystone.py -- src/assets/waystone.glb

One quarter is modelled and painted, then mirrored, so a single 1024 texture stays sharp up close.
Sizes are metres with the ground at z = 0. The game keeps its own crystal, light and collisions, so
the step (z 0.55) and the gap between the pillars (0.75 either side at z 2.3) must stay where they are.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, PARTS, ball, box, chamfer, finish, paint, put, tube

SIZE = 512 if DRAFT else 1024

OUT = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
rnd = random.Random(9)


def block(kind, r0, r1, a0, a1, z0, z1, w=0.025, n=2, gap=0.0):
    """One curved stone of a ring."""
    bm = bmesh.new()
    g0, g1 = gap / r0, gap / r1
    rows = []
    for i in range(n + 1):
        t = i / n
        a, b = a0 + g0 + (a1 - a0 - 2 * g0) * t, a0 + g1 + (a1 - a0 - 2 * g1) * t
        rows.append([bm.verts.new((math.cos(q) * r, math.sin(q) * r, z)) for q, r, z in ((a, r0, z0), (b, r1, z0), (b, r1, z1), (a, r0, z1))])
    for p, q in zip(rows, rows[1:]):
        for j in range(4):
            bm.faces.new((p[j], p[(j + 1) % 4], q[(j + 1) % 4], q[j]))
    bm.faces.new(rows[0][::-1])
    bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    sharp = [e for e in bm.edges if e.is_manifold and e.calc_face_angle() > 0.7]
    chamfer(bm, w, sharp)
    put(kind, bm)


def petal(kind, a, r, z, w, h, lean):
    """A carved lotus petal: broad, cupped, with its tip curling outward."""
    bm = bmesh.new()
    grid = []
    for j in range(5):
        t = j / 4
        half = w * (0.78 + 0.5 * t - 1.27 * t * t * t) / 2 if j < 4 else 0.0
        out = lean * math.sin(t * 2.2) + 0.05 * t * t
        row = []
        for i in range(5 if j < 4 else 1):
            u = (i / 2 - 1) if j < 4 else 0
            bulge = 0.055 * (1 - u * u) * (1 - 0.6 * t) + (0.012 if abs(u) < 0.1 else 0)
            row.append(bm.verts.new((r + out + bulge, u * half, z + h * t)))
        grid.append(row)
    for p, q in zip(grid, grid[1:]):
        for i in range(len(p) - 1):
            bm.faces.new((p[i], p[i + 1], q[i + 1], q[i]) if len(q) > 1 else (p[i], p[i + 1], q[0]))
    # Give it thickness so the edge catches the light.
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bm.faces[0].normal.x < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    put(kind, bm, Matrix.Rotation(a, 4, 'Z'))


Q = math.pi / 2
# Two courses of dressed stone, joints staggered, each block set a little differently.
for i in range(3):
    j = rnd.uniform(-0.012, 0.012)
    block('stone', 1.2, 2.02 + j, Q * i / 3, Q * (i + 1) / 3, -0.4, -0.01 + j, 0.04, 3, 0.006)
for i in range(4):
    j = rnd.uniform(-0.014, 0.014)
    block('stone', 1.2, 1.86 + j, Q * i / 4, Q * (i + 1) / 4, -0.02, 0.27 + j, 0.035, 2, 0.006)
    # Trigrams in raised bronze on every block.
    a = Q * (i + 0.5) / 4
    for k in range(3):
        for e in ((-1, 1) if (i * 3 + 5) >> k & 1 else (0,)):
            w = 0.13 if e else 0.32
            box('bronze', (1.862 + j, e * 0.095, 0.055 + k * 0.066), (0.03, w, 0.036), w=0.008, m=Matrix.Rotation(a, 4, 'Z'))
# Lotus throne: a tall row behind, a short row in front.
for i in range(7):
    petal('petal', Q * i / 6, 1.40, 0.24, 0.40, 0.335, 0.07)
for i in range(6):
    petal('petal', Q * (i + 0.5) / 6, 1.46, 0.24, 0.34, 0.25, 0.10)
# The step: rim stones, a gold inlay, then paving round a centre disc.
for i in range(3):
    block('stone', 1.09, 1.43, Q * i / 3, Q * (i + 1) / 3, 0.2, 0.575, 0.022, 3, 0.004)
    block('stone', 0.44, 1.02, Q * i / 3, Q * (i + 1) / 3, 0.3, 0.552, 0.014, 3, 0.005)
block('gold', 1.025, 1.085, 0, Q, 0.4, 0.588, 0.01, 9)
block('gold', 0.385, 0.435, 0, Q, 0.4, 0.57, 0.008, 6)
block('stone', 0.02, 0.38, 0, Q, 0.4, 0.556, 0.008, 5)

# Pillars lean in slightly, so everything on them is built upright and then tilted.
LEAN = Matrix.Translation((1.1, 0, 0.56)) @ Matrix.Rotation(-0.088, 4, 'Y')
box('stone', (0, 0, 0.12), (0.60, 0.86, 0.26), (0.9, 0.93), 0.035, LEAN)
box('stone', (0, 0, 0.30), (0.48, 0.72, 0.12), (0.86, 0.9), 0.025, LEAN)
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1)
for v in bm.verts:
    k = 0.86 if v.co.z > 0 else 1
    v.co = Vector((v.co.x * 0.35 * k, v.co.y * 0.56 * k, 1.56 + v.co.z * 2.46))
chamfer(bm, 0.04, [e for e in bm.edges if abs((e.verts[0].co - e.verts[1].co).z) > 1])
bm.faces.ensure_lookup_table()
# Sunken panels on the broad faces.
broad = [f for f in bm.faces if f.calc_area() > 0.4]
for f in broad:
    bmesh.ops.inset_region(bm, faces=[f], thickness=0.045, depth=0)
    bmesh.ops.inset_region(bm, faces=[f], thickness=0.015, depth=-0.028)
put('stone', bm, LEAN)
# Cloud scrolls climb the front panel, each growing out of the last.
for k in range(5):
    s = 1 if k % 2 else -1
    z = 0.68 + k * 0.42
    pts = [Vector((-s * 0.07, 0, z - 0.33)), Vector((-s * 0.02, 0, z - 0.24)), Vector((s * 0.07, 0, z - 0.14))]
    for i in range(14):
        t = i / 13
        a = -0.5 + t * math.tau * 1.25
        r = 0.112 * (1 - t * 0.8)
        pts.append(Vector((s * (-0.012 + math.cos(a) * r), 0, z + math.sin(a) * r)))
    y = 0.264 - (z - 0.33) * 0.0165
    tube('petal', [p + Vector((0, y, 0)) for p in pts], [0.008, 0.02, 0.028] + [0.03 - 0.014 * i / 13 for i in range(14)], 5, 0.8, LEAN)
# Gilt settings on the inner and outer faces. The game lights a jade in each.
for z in (0.95, 1.55, 2.15):
    for sx in (-1, 1):
        x = sx * (0.175 - (z - 0.33) * 0.01 - 0.028)
        loop = [Vector((x, math.sin(q) * 0.10, z + math.cos(q) * 0.19)) for q in (0, Q, 2 * Q, 3 * Q, 4 * Q)]
        for a, b in zip(loop, loop[1:]):
            tube('gold', [a, b], [0.017, 0.017], 4, 1.5, LEAN, Vector((1, 0, 0)))
# Bronze collars with studs.
for z, w in ((0.42, 1.0), (2.62, 0.885)):
    box('bronze', (0, 0, z), (0.42 * w, 0.63 * w, 0.13), w=0.018, m=LEAN)
    box('gold', (0, 0, z + 0.08), (0.40 * w, 0.61 * w, 0.03), w=0.008, m=LEAN)
    for x in (-0.12, 0, 0.12):
        ball('gold', (x * w, 0.318 * w, z), 0.026, (1, 0.7, 1), 1, LEAN)
    ball('gold', (0.213 * w, 0.13, z), 0.026, (0.7, 1, 1), 1, LEAN)
# The gilt cap: a flared slab, a shoulder, and a horn that sweeps up and curls inward.
box('gold', (0, 0, 2.80), (0.40, 0.60, 0.09), (1.3, 1.22), 0.016, LEAN)
box('gold', (0, 0, 2.875), (0.54, 0.75, 0.06), w=0.018, m=LEAN)
box('gold', (0, 0, 2.965), (0.42, 0.60, 0.13), (0.62, 0.6), 0.02, LEAN)
# Rising like the tip of a temple roof: out, up, then sweeping in over the gate.
horn, thick = [], []
for i in range(12):
    t = i / 11
    a = -0.35 + t * 2.55
    horn.append(Vector((-0.40 + math.cos(a) * 0.42, 0, 3.10 + math.sin(a) * 0.62 + 0.10 * t * t)))
    thick.append(0.115 * (1 - t) ** 0.62 + 0.012)
tube('gold', horn, thick, 8, 1.5, LEAN)
for i in (3, 5):
    d = horn[i + 1] - horn[i]
    tube('bronze', [horn[i] - d * 0.13, horn[i] + d * 0.13], [thick[i] * 1.13] * 2, 8, 1.5, LEAN)
# A flame-shaped finial stands on each shoulder.
for y in (-0.2, 0.2):
    ball('gold', (0.05, y, 3.07), 0.055, (0.8, 0.8, 1.5), 1, LEAN)

# Paint ------------------------------------------------------------------------
image = bpy.data.images.new('waystone', SIZE, SIZE)


MATS = {
    'stone': paint(image, 'stone', '#7d857d', '#a3a99c', '#d6d6c4', '#363d38', 0.8, 1.0, 0.8, 0.28),
    'petal': paint(image, 'petal', '#a9a893', '#cbc7b1', '#f1ecd8', '#55594a', 0.35, 0.0, 0.8, 0.12),
    'gold': paint(image, 'gold', '#a8742a', '#d19c42', '#ffe39a', '#5a3a18', 0.0, 0.0, 0.9, 0.06),
    'bronze': paint(image, 'bronze', '#5f5a3c', '#8a6b38', '#c9a45a', '#2f3a30', 0.0, 0.0, 0.8, 0.1),
}

finish('waystone', MATS, OUT, SIZE, 0.5, far=0.25)
