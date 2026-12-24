"""Builds the bridge over the River of Forgetting, and what stands on its banks.

    blender -b --factory-startup --python art/soulbridge.py -- src/assets/soulbridge.glb

`bridge` is one stone arch, running along y with its ends at y = -19 and 19 and its deck three times a man's height
over the water; `lifestone` the Stone of Three Lives; `soullamp` a stone post with a caged cold flame. Metres.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, ball, box, finish_set, floor, gather, lamp, paint, put, shape, solid, tube
from timber import Q, disc, glyph, scroll, spike

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 512 if DRAFT else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
L, W, RISE = 19.0, 2.7, 5.4
SPAN, HIGH = 11.0, 4.5
COLD = 'lit #9ff5dc'


def deck(y):
    return 0.35 + RISE * 0.5 * (1 + math.cos(min(1, abs(y) / L) * math.pi))


def arch(y):
    """Underside of the arch; far below ground where there is none."""
    y = abs(y)
    return -4.0 if y >= SPAN else -2.6 + (HIGH + 2.6) * math.sqrt(1 - (y / SPAN) ** 2)


def prism(kind, corners, x0, x1, w=0.03):
    """A stone with a four-cornered face in the plane of the side wall, given as (y, z)."""
    bm = bmesh.new()
    a, b = ([bm.verts.new((x, y, z)) for y, z in corners] for x in (x0, x1))
    # Nobody ever sees the back.
    bm.faces.new(b[::-1])
    for i in range(4):
        bm.faces.new((a[i], b[i], b[(i + 1) % 4], a[(i + 1) % 4]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bm.faces and max(bm.faces, key=lambda f: abs(f.normal.x)).normal.x < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    if w:
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges if all(abs(v.co.x - x1) < 1e-4 for v in e.verts)], offset=w, segments=1, affect='EDGES', clamp_overlap=True)
    put(kind, bm, tidy=False)


# Side wall, sculpted for x > 0, y > 0 and mirrored: wedge stones round the arch, then level courses.
n = 13
for i in range(n):
    t0, t1 = (i / n * Q * 0.995, (i + 1) / n * Q * 0.995)
    pts = []
    for r, t in ((1, t0), (1, t1), (1.095, t1), (1.095, t0)):
        pts.append((math.sin(t) * SPAN * r, -2.6 + math.cos(t) * (HIGH + 2.6) * (r + (0.02 if r > 1 else 0))))
    prism('ring', [(y + (0.02 if k in (0, 3) else -0.02), z) for k, (y, z) in enumerate(pts)], W - 0.55, W + 0.1, 0.05)
outer = lambda y: -4.0 if y >= SPAN * 1.095 else -2.6 + (HIGH + 2.6) * 1.115 * math.sqrt(1 - (y / (SPAN * 1.095)) ** 2)
course, z = 0, -2.2
while z < RISE + 0.4:
    h, y = 0.62, -0.6 * (course % 2)
    while y < L:
        a, b = max(0, y), min(L, y + 1.25)
        lo, hi = [max(z, outer(q)) for q in (a, b)], [min(z + h, deck(q) - 0.28) for q in (a, b)]
        if b - a > 0.15 and (hi[0] - lo[0] > 0.08 or hi[1] - lo[1] > 0.08):
            hi = [max(q, p + 0.01) for q, p in zip(hi, lo)]
            prism('stone', [(a + 0.015, lo[0] + 0.012), (b - 0.015, lo[1] + 0.012), (b - 0.015, hi[1] - 0.012), (a + 0.015, hi[0] - 0.012)], W - 0.12, W + 0.02 * (course % 3), 0)
        y += 1.25
    z += h
    course += 1
# Vault underneath.
bm = bmesh.new()
rows = [[bm.verts.new((x, math.sin(i / 10 * Q) * SPAN * 1.002, -2.6 + math.cos(i / 10 * Q) * (HIGH + 2.6) * 1.002)) for x in (0, W * 0.5, W - 0.3)] for i in range(11)]
for a, b in zip(rows, rows[1:]):
    for k in range(2):
        bm.faces.new((a[k], a[k + 1], b[k + 1], b[k]))
bm.normal_update()
bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f.normal.z > 0])
put('under', bm, tidy=False)
# Moulding, steps and paving.
edge = [V((W + 0.06, i / 24 * L, deck(i / 24 * L) - 0.16)) for i in range(25)]
tube('ring', edge, [0.17] * 25, 4, 1.0, None, X)
STEPS = 26
for i in range(STEPS):
    a, b = i / STEPS * L, (i + 1) / STEPS * L
    box('paving', (W * 0.5 - 0.16, (a + b) / 2, deck(b) - 0.2), (W - 0.3, b - a - 0.015, 0.4), w=0)
# Balustrade: posts crowned with buds and flames, carved panels between.
P = 9
ys = [0.0] + [1.05 + i * 2.1 for i in range(P)]
for i, y in enumerate(ys[1:]):
    z = deck(y)
    box('ring', (W - 0.12, y, z + 0.62), (0.34, 0.34, 1.45), (0.92, 0.92), 0)
    box('ring', (W - 0.12, y, z + 1.38), (0.42, 0.42, 0.1), w=0)
    if i % 2:
        # A lotus bud.
        ball('ring', (W - 0.12, y, z + 1.62), 0.2, (1, 1, 1.15), 1)
        spike('ring', V((W - 0.12, y, z + 1.76)), V((W - 0.12, y, z + 2.02)), 0.12, 7)
        for k in range(6):
            a = k * math.tau / 6
            ball('ring', (W - 0.12 + math.cos(a) * 0.17, y + math.sin(a) * 0.17, z + 1.52), 0.1, (0.7, 0.7, 1.25))
    else:
        # A cage of stone round a cold flame.
        for k in range(4):
            a = k * Q + Q / 2
            tube('ring', [V((W - 0.12 + math.cos(a) * 0.15, y + math.sin(a) * 0.15, z + 1.4)), V((W - 0.12 + math.cos(a) * 0.17, y + math.sin(a) * 0.17, z + 1.82))], [0.035, 0.035], 4)
        ball(COLD, (W - 0.12, y, z + 1.6), 0.11, (1, 1, 1.5), 1)
        tube('ring', [V((W - 0.12, y, z + 1.8)), V((W - 0.12, y, z + 1.88)), V((W - 0.12, y, z + 2.16))], [0.27, 0.25, 0.02], 8)
for y0, y1 in zip([-1.05] + ys[1:], ys[1:]):
    a, b = V((W - 0.12, y0 + 0.15, deck(y0))), V((W - 0.12, y1 - 0.15, deck(y1)))
    for h, r in ((1.16, 0.1), (0.2, 0.08)):
        tube('ring', [a + Z * h, b + Z * h], [r, r], 4)
    m = (a + b) / 2
    slope = math.atan2(b.z - a.z, b.y - a.y)
    turn = Matrix.Translation(m + Z * 0.66) @ Matrix.Rotation(slope, 4, 'X')
    box('stone', (0, 0, 0), (0.13, (b - a).length, 0.66), w=0, m=turn)
    for s in (-1, 1):
        tube('ring', [turn @ V((s * 0.075, math.cos(k * 0.75) * 0.24 * (1 - k * 0.085), math.sin(k * 0.75) * 0.22 * (1 - k * 0.085))) for k in range(8)], [0.03] * 8, 3, 1, None, X)
# The keystone is a beast that drinks what the dead let fall.
ball('ring', (W + 0.12, 0, HIGH + 0.38), 0.5, (0.6, 0.95, 0.85), 2)
for s in (1,):
    ball('ring', (W + 0.36, 0.2, HIGH + 0.55), 0.13, (0.8, 1, 0.9), 2)
    ball(COLD, (W + 0.45, 0.2, HIGH + 0.55), 0.06, (0.6, 1, 1), 1)
    tube('ring', [V((W + 0.2, 0.22, HIGH + 0.75)), V((W + 0.25, 0.45, HIGH + 1.0)), V((W + 0.2, 0.42, HIGH + 1.3))], [0.1, 0.07, 0.01], 6)
    tube('ring', [V((W + 0.36, 0.0, HIGH + 0.2)), V((W + 0.4, 0.25, HIGH + 0.16)), V((W + 0.25, 0.44, HIGH + 0.3))], [0.09, 0.07, 0.03], 6)
    spike('ring', V((W + 0.38, 0.14, HIGH + 0.16)), V((W + 0.36, 0.15, HIGH - 0.08)), 0.05, 4)
for i in range(38):
    y = -L + 0.5 + i
    floor(0, y, W, 0.55, max(deck(y - 0.5), deck(y + 0.5)) if abs(y) > 0.6 else deck(0))
for s in (-1, 1):
    for i in range(10):
        y = -L + 1.9 + i * 3.8
        solid(s * (W - 0.12), y, 0.2, 1.9, deck(y) + 1.3, 0, max(0, deck(y) - 1.4))
for i in (0, 2, 4, 6, 8):
    for sx in (-1, 1):
        for sy in (-1, 1):
            if i % 4 == 0 and sx == sy:
                lamp(sx * (W - 0.12), sy * ys[i + 1], deck(ys[i + 1]) + 1.6, 9, 'cold')
shape('bridge', 'xy', far=0.16, weight=0.85)

# Stone of Three Lives ---------------------------------------------------------------------------------
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=6 if not DRAFT else 5, radius=1)
for v in bm.verts:
    d = v.co.copy()
    p = V((d.x * 1.35, d.y * 0.72, d.z * 2.35 + 1.75))
    # Water-worn: a waist, holes begun and never finished, one flat face for the writing.
    p.x *= 1 - 0.24 * math.exp(-((p.z - 1.2) / 0.6) ** 2)
    p += d * (0.34 * noise.noise(d * 1.7 + V((4, 0, 0))) + 0.13 * noise.noise(d * 4.6) + 0.05 * noise.noise(d * 11))
    p.y = max(p.y, -0.52 + 0.05 * noise.noise(p * 1.5))
    v.co = p
put('relic', bm)
shape('stonebody', carve=900, reach=0.12, weight=1.7, sharp=60)
for i, line in enumerate(('STONE', 'OF THREE', 'LIVES')):
    glyph(line, 0.4, [Matrix.Translation((0.02, -0.56, 2.95 - i * 0.62)) @ Matrix.Rotation(Q, 4, 'X')], 1, 1.45)
box('stone', (0, 0, -0.1), (3.6, 2.3, 0.5), (0.94, 0.9), 0.06)
box('stone', (0, 0, 0.24), (3.0, 1.8, 0.24), (0.94, 0.9), 0.04)
for i in range(9):
    # Red cords tied by lovers.
    a = i * 0.7
    tube('cord', [V((math.cos(k * math.tau / 14) * 1.2, math.sin(k * math.tau / 14) * 0.72 - 0.02, 0.74 + 0.06 * math.sin(k * 2.1 + a) + i * 0.024)) for k in range(15)], [0.022] * 15, 4) if i < 4 else None
for x, h in ((-0.7, 0.8), (-0.35, 1.0), (0.45, 0.9), (0.8, 0.7)):
    tube('cord', [V((x, -0.74, 0.78)), V((x + 0.04, -0.82, 0.78 - h * 0.25)), V((x - 0.02, -0.84, 0.78 - h * 0.45))], [0.022, 0.03, 0.01], 4)
shape('stonesign', weight=1.4)
solid(0, 0, 1.4, 0.85, 4.4)
gather('lifestone', [('stonebody', Matrix()), ('stonesign', Matrix())], far=0.25)

# Lamp ----------------------------------------------------------------------------------------------------
tube('stone', [V((0, 0, z)) for z in (-0.4, 0.12, 0.2, 0.34)], [0.42, 0.4, 0.3, 0.24], 8)
tube('stone', [V((0, 0, 0.3)), V((0, 0, 1.0)), V((0, 0, 1.45))], [0.15, 0.115, 0.14], 8)
tube('ring', [V((0, 0, z)) for z in (1.4, 1.5, 1.6)], [0.16, 0.36, 0.38], 8)
for k in range(6):
    a = k * math.tau / 6
    d = V((math.cos(a), math.sin(a), 0))
    tube('ring', [d * 0.27 + Z * 1.6, d * 0.31 + Z * 1.85, d * 0.25 + Z * 2.12], [0.035] * 3, 4)
    tube('ring', [d * 0.2 + Z * 2.3, d * 0.42 + Z * 2.16, d * 0.56 + Z * 2.24], [0.06, 0.05, 0.015], 4)
ball(COLD, (0, 0, 1.82), 0.17, (1, 1, 1.35), 1)
spike(COLD, V((0, 0, 1.95)), V((0.03, 0, 2.24)), 0.1, 6)
tube('stone', [V((0, 0, z)) for z in (2.1, 2.16, 2.34, 2.52)], [0.4, 0.42, 0.2, 0.03], 8)
solid(0, 0, 0.34, 0, 2.4)
lamp(0, 0, 1.85, 8.5, 'cold')
shape('soullamp', far=0.4, weight=2.2)

image = bpy.data.images.new('soulbridge', SIZE, SIZE)
MATS = {
    'stone': paint(image, 'stone', '#4b484d', '#67636a', '#918c90', '#26232a', moss=0.35, cracks=0.8, edge=0.8, tone=0.3),
    'ring': paint(image, 'ring', '#5c585e', '#7c777d', '#aaa4a6', '#2b272f', cracks=0.5, edge=0.9, tone=0.14),
    'paving': paint(image, 'paving', '#57535a', '#747078', '#9a959a', '#2e2a32', cracks=0.7, edge=0.7, tone=0.24),
    'under': paint(image, 'under', '#37343b', '#4a464e', '#5f5b63', '#1c1a21', moss=0.6, cracks=0.8, edge=0.3, tone=0.0),
    'relic': paint(image, 'relic', '#5a4a4c', '#7a6668', '#a8908e', '#2a1f24', moss=0.4, cracks=0.7, edge=0.9, tone=0.0),
    'glyph': paint(image, 'glyph', '#c2202a', '#e23a3a', '#ff8a70', '#7a0f1a', edge=0.5, tone=0.0),
    'cord': paint(image, 'cord', '#a81f26', '#cf3232', '#f0685a', '#5a0f14', edge=0.5, tone=0.1),
}
finish_set(MATS, OUT, SIZE)
