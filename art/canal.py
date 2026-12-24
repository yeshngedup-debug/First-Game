"""Builds the waterside of the harbour town, and the well of the village: quays, water steps, the moon bridge, boats, a beacon, a mill wheel.

    blender -b --factory-startup --python art/canal.py -- src/assets/canal.glb

The quays and boats are laid out with z = 0 at the level of the water, everything else with z = 0 on the ground. Metres, z up, front towards -y.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from halls import PANE, Q, M, V, X, Y, Z, column, dou, lantern, lattice, move, ring, turned
from kit import DRAFT, MADE, ball, box, chamfer, finish_set, floor, gather, lamp, paint, put, ramp, roofing, shape, solid, tube
from timber import glyph, lay, plate, scroll, sheet, side_roof, spike
from yard import bamboo, block, coping, polar, slab, stripes

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 4096 // (2 if DRAFT else 1)
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(8)
MADE.update(slate=8, slateside=8, white=2, stone=3, wet=3, silk=10, cloth=10, teal=10, red=10)
FIRE = 'lit #ff8a2c'
UP = M.Rotation(Q, 4, 'X')


def prism(kind, pts, d, w=0.0):
    """A flat outline pushed out along `d`."""
    bm = bmesh.new()
    a, b = [bm.verts.new(p) for p in pts], [bm.verts.new(p + d) for p in pts]
    bm.faces.new(a[::-1])
    bm.faces.new(b)
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if w:
        chamfer(bm, w)
    put(kind, bm)


# The quay ---------------------------------------------------------------------------------------------------------------
# Eight metres of wall and pavement. DZ is the height of the pavement over the water; the ground of the town lies a hand lower.
DZ, L = 3.1, 4.0


def ashlar(x0, x1, y, z0, z1, wide=1.3, high=0.62):
    """Courses of cut stone, none quite flush with the next. The lowest are wet and green."""
    rows = round((z1 - z0) / high)
    for j in range(rows):
        za, zb = z0 + (z1 - z0) * j / rows, z0 + (z1 - z0) * (j + 1) / rows
        n = max(1, round((x1 - x0) / wide))
        cut = [x0] + [x0 + (x1 - x0) * (i + (0.5 if j % 2 else 0.0) + rng.uniform(-0.12, 0.12)) / n for i in range(0 if j % 2 else 1, n)] + [x1]
        for a, b in zip(cut, cut[1:]):
            q = rng.uniform(0, 0.07)
            box('wet' if zb < 0.75 else 'stone', ((a + b) / 2, y + 0.25 - q, (za + zb) / 2), (b - a - 0.015, 0.5, zb - za - 0.015), w=0)
    box('joint', ((x0 + x1) / 2, y + 0.3, (z0 + z1) / 2), (x1 - x0, 0.5, z1 - z0), w=0)


def pave(x0, x1, y0, y1, z):
    """Worn slabs, a little uneven."""
    rows = round((y1 - y0) / 0.86)
    for j in range(rows):
        ya, yb = y0 + (y1 - y0) * j / rows, y0 + (y1 - y0) * (j + 1) / rows
        n = max(1, round((x1 - x0) / 1.35))
        cut = [x0] + [x0 + (x1 - x0) * (i + (0.5 if j % 2 else 0.0) + rng.uniform(-0.14, 0.14)) / n for i in range(0 if j % 2 else 1, n)] + [x1]
        for a, b in zip(cut, cut[1:]):
            q = rng.uniform(-0.012, 0.006)
            box('paving', ((a + b) / 2, (ya + yb) / 2, z - 0.04 + q), (b - a - 0.02, yb - ya - 0.02, 0.08), w=0)
    box('joint', ((x0 + x1) / 2, (y0 + y1) / 2, z - 0.2), (x1 - x0, y1 - y0, 0.34), w=0)


def edge(x0, x1, y=0.0):
    """Cap stones along the brink."""
    n = max(1, round((x1 - x0) / 2))
    for i in range(n):
        a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
        box('stone', ((a + b) / 2, y + 0.26, DZ - 0.13), (b - a - 0.015, 0.76, 0.27), w=0.02)


def posts(x0, x1, y=0.22, first=True, turn=None):
    """A low stone rail from x0 to x1, a post every two metres."""
    n = max(1, round((x1 - x0) / 2))
    for i in range(n):
        a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
        c = (a + b) / 2
        box('white', (c, y, DZ + 0.42), (0.2, 0.2, 0.86), w=0.015)
        box('white', (c, y, DZ + 0.88), (0.26, 0.26, 0.07), w=0.01)
        ball('white', (c, y, DZ + 0.98), 0.1, (1, 1, 1.1), 1)
        for z, h in ((0.66, 0.14), (0.3, 0.1)):
            box('white', (c, y, DZ + z), (b - a, 0.13, h), w=0)


ashlar(-L, L, 0, -2.2, DZ - 0.26)
edge(-L, L)
pave(-L, L, 0.64, 7.5, DZ)
box('stone', (0, 7.52, DZ - 0.08), (2 * L, 0.24, 0.2), w=0)
posts(-L, L)
shape('bank_', weight=0.75)
# What stands for it from afar.
box('stone', (0, 0.3, 0.3), (2 * L, 0.7, 5.0), w=0)
box('paving', (0, 4.1, DZ - 0.1), (2 * L, 7.0, 0.22), w=0)
for z, h in ((0.66, 0.14), (0.3, 0.1)):
    box('white', (0, 0.22, DZ + z), (2 * L, 0.13, h), w=0)
for i in range(4):
    box('white', (-3 + i * 2, 0.22, DZ + 0.46), (0.2, 0.2, 1.04), w=0)
shape('bank_~', weight=0.5)
floor(0, 3.85, L + 0.05, 3.82, DZ)
solid(0, 0.4, L + 0.05, 0.4, DZ - 0.06, 0, -3)
solid(0, 0.22, L, 0.12, DZ + 1, 0, DZ - 0.4)
gather('bank', [('bank_', M())], far=0.22)
# The same without a rail, where boats are loaded: bollards, a coil of rope, an iron ring.
ashlar(-L, L, 0, -2.2, DZ - 0.26)
edge(-L, L)
pave(-L, L, 0.64, 7.5, DZ)
box('stone', (0, 7.52, DZ - 0.08), (2 * L, 0.24, 0.2), w=0)
for s in (-1, 1):
    tube('stone', [V((s * 2.4, 0.42, DZ + q)) for q in (0, 0.3, 0.44, 0.52, 0.58)], [0.17, 0.14, 0.2, 0.2, 0.1], 10)
    for k in range(3):
        tube('rope', [V((s * 2.4 + math.cos(a * math.tau / 12) * 0.18, 0.42 + math.sin(a * math.tau / 12) * 0.18, DZ + 0.12 + k * 0.055)) for a in range(13)], [0.03] * 13, 4, 1, None, Z)
    tube('iron', [V((s * 1.1 + math.sin(a * math.tau / 10) * 0.16, -0.1, 1.7 - math.cos(a * math.tau / 10) * 0.16)) for a in range(11)], [0.022] * 11, 4)
tube('rope', [V((2.4, 0.3, DZ + 0.2)), V((2.7, -0.1, DZ - 0.1)), V((3.1, -0.3, 1.2)), V((3.6, -0.6, 0.35))], [0.025] * 4, 4)
floor(0, 3.85, L + 0.05, 3.82, DZ)
solid(0, 0.4, L + 0.05, 0.4, DZ - 0.06, 0, -3)
shape('landing', far=0.22, weight=0.75)
# Steps down to the water, cut into the wall. Whoever swims climbs out here.
ashlar(-L, -3.2, 0, -2.2, DZ - 0.26, 0.9)
ashlar(3.2, L, 0, -2.2, DZ - 0.26, 0.9)
ashlar(-3.2, 3.2, 1.9, -2.2, DZ - 0.26)
edge(-L, -3.2)
edge(3.2, L)
edge(-3.2, 3.2, 1.9)
pave(-L, L, 2.55, 7.5, DZ)
pave(-L, -3.2, 0.64, 2.55, DZ)
pave(3.2, L, 0.64, 2.55, DZ)
box('stone', (0, 7.52, DZ - 0.08), (2 * L, 0.24, 0.2), w=0)
STEPS = 14
for i in range(STEPS):
    z = 0.22 + (DZ - 0.22) * (i + 1) / STEPS
    x = -1.7 + 4.9 * i / STEPS
    box('wet' if z < 0.8 else 'stone', ((x + 3.2) / 2, 0.96, z - 0.11), (3.2 - x, 1.86, 0.22), w=0.012)
box('wet', (0, 0.96, -1.0), (6.4, 1.86, 2.44), w=0.02)
posts(-3.2, 3.2, 2.1)
tube('iron', [V((-2.6 + math.sin(a * math.tau / 10) * 0.15, 1.86, 1.4 - math.cos(a * math.tau / 10) * 0.15)) for a in range(11)], [0.022] * 11, 4)
floor(0, 5.0, L + 0.05, 2.7, DZ)
for s in (-1, 1):
    floor(s * 3.62, 1.4, 0.42, 1.4, DZ)
    solid(s * 3.62, 0.4, 0.42, 0.4, DZ - 0.06, 0, -3)
    solid(s * 3.35, 1.1, 0.14, 1.0, DZ - 0.1, 0, -3)
floor(-2.45, 0.96, 0.8, 0.95, 0.24)
ramp(0.75, 0.96, 0.95, 2.45, 0.24, DZ, -Q)
solid(0, 2.2, 3.2, 0.3, DZ - 0.06, 0, -3)
solid(0, 2.1, 3.2, 0.12, DZ + 1, 0, DZ - 0.4)
shape('watersteps', far=0.22, weight=0.75)
# The end of a run of quay: a short wall square to the water, and the rail along it.
box('stone', (0, 3.75, 0.45), (0.5, 7.6, 5.2), w=0.02)
for i in range(4):
    y = 0.9 + i * 1.95
    box('white', (0, y, DZ + 0.42), (0.2, 0.2, 0.86), w=0.015)
    box('white', (0, y, DZ + 0.88), (0.26, 0.26, 0.07), w=0.01)
    ball('white', (0, y, DZ + 0.98), 0.1, (1, 1, 1.1), 1)
for z, h in ((0.66, 0.14), (0.3, 0.1)):
    box('white', (0, 3.8, DZ + z), (0.13, 6.4, h), w=0)
solid(0, 3.8, 0.14, 3.7, DZ + 1, 0, -3)
shape('bankend', far=0.25, weight=0.75)

# The moon bridge -----------------------------------------------------------------------------------------------------------
# Half a circle over the water; with its reflection it makes a full moon. It spans along x.
RA, ZC, SPAN, WIDE = 6.3, 0.3, 15.0, 2.25
crown = lambda x: DZ + 4.3 * (0.5 + 0.5 * math.cos(math.pi * x / SPAN)) if abs(x) < SPAN else DZ
for s in (-1, 1):
    y = -WIDE * s
    for a, b in ((-SPAN, -RA), (RA, SPAN)):
        n = 9
        xs = [a + (b - a) * i / n for i in range(n + 1)]
        lay('stone', sheet('', [[V((x, y, -2.4)) for x in xs], [V((x, y, crown(x) * 0.5 - 0.4)) for x in xs], [V((x, y, crown(x) - 0.1)) for x in xs]])[1], Y * -s)
    angles = [math.pi - math.pi * i / 24 for i in range(25)]
    under = [V((math.cos(a) * RA, y, ZC + math.sin(a) * RA)) for a in angles]
    lay('stone', sheet('', [under, [V((p.x, y, crown(p.x) - 0.1)) for p in under]])[1], Y * -s)
    # The ring of cut stones, and a band under the pavement.
    for i in range(21):
        a, b = math.pi * (i + 0.04) / 21, math.pi * (i + 0.96) / 21
        r0, r1 = RA - 0.04, RA + (0.62 if i != 10 else 0.86)
        prism('white', [V((math.cos(q) * r, y, ZC + math.sin(q) * r)) for q, r in ((a, r0), (b, r0), (b, r1), (a, r1))], V((0, -0.07 * s, 0)))
    xs = [-SPAN + 2 * SPAN * i / 30 for i in range(31)]
    for x0, x1 in zip(xs, xs[1:]):
        prism('white', [V((x0, y, crown(x0) - 0.28)), V((x1, y, crown(x1) - 0.28)), V((x1, y, crown(x1) - 0.04)), V((x0, y, crown(x0) - 0.04))], V((0, -0.1 * s, 0)))
    # The rail: carved slabs between posts with lotus heads.
    n = 15
    for i in range(n):
        x0, x1 = -SPAN + 2 * SPAN * i / n, -SPAN + 2 * SPAN * (i + 1) / n
        z0, z1 = crown(x0), crown(x1)
        inn = V((0, 0.13 * s, 0))
        at = lambda u, h: V((x0 + (x1 - x0) * u, y, z0 + (z1 - z0) * u + h))
        prism('white', [at(0.08, 0.02), at(0.92, 0.02), at(0.92, 0.62), at(0.08, 0.62)], inn)
        prism('white', [at(0.0, 0.7), at(1.0, 0.7), at(1.0, 0.82), at(0.0, 0.82)], V((0, 0.17 * s, 0)))
        for w in (-1, 1):
            q = 0.0 if w * s < 0 else 0.13
            m = at(0.5, 0.32) + V((0, s * (q + 0.012) if q else -0.012 * s, 0))
            plate('ash', m, 0.2, Y * (s if q else -s), 10)
    for i in range(n + 1):
        x = -SPAN + 2 * SPAN * i / n
        z = crown(x)
        box('white', (x, y + 0.07 * s, z + 0.5), (0.24, 0.24, 1.06), w=0.015)
        tube('white', [V((x, y + 0.07 * s, z + q)) for q in (1.02, 1.08, 1.2, 1.32, 1.4)], [0.1, 0.15, 0.17, 0.1, 0.02], 8)
    # Its name over the crown of the arch.
    box('dark', (0, y - 0.12 * s, 7.06), (2.9, 0.08, 0.46), w=0.01)
    for q in (-1, 1):
        box('gold', (0, y - 0.13 * s, 7.06 + q * 0.26), (3.06, 0.12, 0.07), w=0.01)
        box('gold', (q * 1.49, y - 0.13 * s, 7.06), (0.07, 0.12, 0.58), w=0.01)
    glyph('MOON BRIDGE', 0.28, [(M() if s > 0 else turned(math.pi)) @ move((0, -WIDE - 0.18, 7.06)) @ UP], 2, 2.6)
lay('wet', sheet('', [[V((math.cos(a) * RA, y, ZC + math.sin(a) * RA)) for a in [math.pi - math.pi * i / 24 for i in range(25)]] for y in (-WIDE, WIDE)])[1], -Z)
n = 46
for i in range(n):
    x0, x1 = -SPAN + 2 * SPAN * i / n, -SPAN + 2 * SPAN * (i + 1) / n
    box('paving', ((x0 + x1) / 2, 0, min(crown(x0), crown(x1)) - 0.09 + 0.02), (x1 - x0 + 0.03, 2 * WIDE - 0.1, 0.2), w=0)
k = 10
for i in range(k):
    for s in (-1, 1):
        a, b = SPAN * i / k, SPAN * (i + 1) / k
        ramp(s * (a + b) / 2, 0, WIDE - 0.05, (b - a) / 2 + 0.05, crown(b), crown(a), s * Q)
        for t in (-1, 1):
            solid(s * (a + b) / 2, t * (WIDE - 0.05), (b - a) / 2 + 0.05, 0.13, crown(a) + 0.9, 0, crown(b) - 0.5)
        if a >= 6:
            solid(s * (a + b) / 2, 0, (b - a) / 2 + 0.02, WIDE - 0.2, DZ - 0.15, 0, -3)
for s in (-1, 1):
    solid(s * 6.9, 0, 0.6, WIDE - 0.2, 4.6, 0, -3)
shape('moonbridge', far=0.2, weight=0.85)

# Boats ----------------------------------------------------------------------------------------------------------------------
def hull(long, wide, high, name='plank'):
    """A slim river boat, its ends drawn up. Gives the width and the height of its side at y."""
    half = long / 2
    beam = lambda y: wide / 2 * (1 - abs(y / half) ** 2.6 * 0.72)
    side = lambda y: high * (1 + 0.95 * abs(y / half) ** 3)
    keel = lambda y: -0.16 + (high * 1.5 + 0.16) * max(0, abs(y / half) - 0.62) ** 2 / 0.144 * 0.62
    ys = [-half + long * i / 14 for i in range(15)]
    for q, off in ((1, 0.0), (-1, 0.055)):
        for s in (-1, 1):
            rows = []
            for t in (0, 0.45, 0.8, 1):
                rows.append([V((s * (beam(y) - off) * (0.62 + 0.38 * t ** 0.7) * (0 if t == 0 and q > 0 and abs(y) == half else 1), y, keel(y) + off + (side(y) - keel(y) - off) * t)) for y in ys])
            lay(name if q > 0 else 'board', sheet('', rows)[1], X * s * q)
        lay(name if q > 0 else 'board', sheet('', [[V((s * (beam(y) - off) * 0.62, y, keel(y) + off)) for y in ys] for s in (-1, 1)])[1], -Z * q)
    for s in (-1, 1):
        tube('beam', [V((s * beam(y), y, side(y) + 0.02)) for y in ys], [0.05] * 15, 5, 0.8, None, Z)
    for e in (-1, 1):
        box('beam', (0, e * (half - 0.03), side(half) - 0.02), (beam(half) * 2 + 0.1, 0.14, 0.12), w=0.01)
        prism(name, [V((s * beam(half) * k_, e * half, z)) for s, k_, z in ((-1, 0.62, keel(half)), (1, 0.62, keel(half)), (1, 1, side(half)), (-1, 1, side(half)))], V((0, e * 0.05, 0)))
    # A floor of boards, and thwarts.
    for i in range(9):
        y = -half * 0.72 + long * 0.72 * i / 8
        box('board', (0, y, 0.12), (beam(y) * 1.5, long * 0.72 / 8 - 0.02, 0.04), w=0)
    return beam, side


def oar(a, b):
    tube('beam', [a, b], [0.035, 0.03], 6)
    d = (b - a).normalized()
    s = d.cross(Z).normalized()
    prism('board', [b - s * 0.05, b + d * 0.75 - s * 0.1, b + d * 0.8, b + d * 0.75 + s * 0.1, b + s * 0.05], d.cross(s) * 0.03)


# A boat with a mat for a roof, and a lantern at its prow.
beam_, side_ = hull(7.2, 1.7, 0.46)
arch = lambda a, y, r=0.82: V((math.cos(a) * r, y, 0.42 + math.sin(a) * r * 1.12))
for y0, y1, r in ((-1.35, -0.1, 0.82), (-0.2, 1.05, 0.86), (0.95, 2.1, 0.82)):
    rows = [[arch(math.pi * i / 12, y, r) for i in range(13)] for y in (y0, (y0 + y1) / 2, y1)]
    lay('mat', sheet('', rows)[1], Z)
    lay('mat', sheet('', [[p - Z * 0.02 for p in q] for q in rows])[1], -Z)
    for y in (y0, y1):
        tube('cane', [arch(math.pi * i / 12, y, r + 0.012) for i in range(13)], [0.022] * 13, 4, 1, None, Y)
for i in range(1, 6):
    a = math.pi * i / 6
    tube('cane', [arch(a, -1.35, 0.85), arch(a, 2.1, 0.85)], [0.014, 0.014], 4)
box('board', (0, 0.2, 0.46), (1.3, 1.6, 0.05), w=0.01)
tube('teal', [V((0.2, 0.2, 0.49 + q)) for q in (0, 0.04, 0.13, 0.17)], [0.06, 0.1, 0.08, 0.03], 8)
oar(V((0.1, 2.0, 1.15)), V((0.55, 4.2, 0.0)))
tube('beam', [V((0, -2.7, 0.7)), V((0, -2.75, 1.95)), V((0, -3.05, 2.12))], [0.03, 0.026, 0.02], 5)
lantern(0, -3.05, 1.68, 0.15)
for i in range(3):
    tube('rope', [V((-0.3 + math.cos(a * math.tau / 10) * 0.2, -2.35 + math.sin(a * math.tau / 10) * 0.2, 0.17 + i * 0.045)) for a in range(11)], [0.025] * 11, 4, 1, None, Z)
floor(0, 0, 0.8, 2.9, 0.16)
lamp(0, -3.05, 1.6, 8)
shape('sampan', far=0.2, weight=1.0)
# An open boat with its load of jars, sacks and baskets.
beam_, side_ = hull(6.4, 1.8, 0.48, 'plank2')
for i in range(5):
    for s in (-1, 1):
        tube('jar', [V((s * 0.34, -1.5 + i * 0.52, 0.14 + q * 0.3)) for q in (0, 0.2, 1.0, 1.7, 1.85, 2.0)], [0.14, 0.17, 0.24, 0.16, 0.12, 0.14], 9)
        ball('red', (s * 0.34, -1.5 + i * 0.52, 0.75), 0.14, (1, 1, 0.5), 1)
for i in range(3):
    tube('straw', [V((-0.3 + 0.32 * i, 1.45 + 0.1 * (i % 2), 0.14 + q)) for q in (0, 0.02, 0.36, 0.38)], [0.2, 0.24, 0.3, 0.25], 10)
    for k in range(7):
        a = k * 2.4
        ball(('leaf', 'persimmon', 'gold')[i], (-0.3 + 0.32 * i + math.cos(a) * 0.14, 1.45 + 0.1 * (i % 2) + math.sin(a) * 0.14, 0.54), 0.085, n=1)
tube('cane', [V((0.55, -2.9, 0.62)), V((0.6, 2.6, 0.66))], [0.03, 0.025], 5)
oar(V((-0.5, -0.4, 0.62)), V((-0.62, 2.0, 0.6)))
floor(0, 0, 0.8, 2.6, 0.16)
shape('barge', far=0.2, weight=1.0)

# The beacon ------------------------------------------------------------------------------------------------------------------
# An eight-sided tower of white stone. A fire burns in its open crown, for ships that come in through the clouds.
def octagon(kind, r0, r1, z0, z1, n=8):
    t = math.tan(math.pi / n)
    lay(kind, sheet('', [[V((-r0 * t, -r0, z0)), V((r0 * t, -r0, z0))], [V((-r1 * t, -r1, z1)), V((r1 * t, -r1, z1))]])[1], -Y)


T8 = math.tan(math.pi / 8)
taper = lambda z: 3.3 - 0.95 * (z - 0.9) / 8.6
box('stone', (0, -3.62, 0.2), (2 * 4.1 * T8, 0.98, 0.5), w=0.02)
box('stone', (0, -3.45, 0.62), (2 * 3.75 * T8, 0.6, 0.6), w=0.02)
for j in range(9):
    z0, z1 = 0.9 + 8.6 * j / 9, 0.9 + 8.6 * (j + 1) / 9
    r0, r1 = taper(z0), taper(z1)
    n = 2 + (j % 2)
    for i in range(n):
        a, b = -1 + 2 * i / n, -1 + 2 * (i + 1) / n
        q = rng.uniform(0, 0.03)
        lay('wall', sheet('', [[V((r0 * T8 * u, -r0 - q, z0 + 0.012)) for u in (a + 0.012, b - 0.012)], [V((r1 * T8 * u, -r1 - q, z1 - 0.012)) for u in (a + 0.012, b - 0.012)]])[1], -Y)
    lay('joint', sheet('', [[V((s * r0 * T8, -r0 + 0.02, z0)) for s in (-1, 1)], [V((s * r1 * T8, -r1 + 0.02, z1)) for s in (-1, 1)]])[1], -Y)
# Quoins at every corner, a slit of a window, a cornice that carries the gallery.
tube('stone', [V((taper(0.9) * T8, -taper(0.9), 0.9)), V((taper(9.5) * T8, -taper(9.5), 9.5))], [0.17, 0.14], 6)
r = taper(6.0)
box(PANE, (0, -r - 0.02, 6.0), (0.42, 0.06, 1.0), w=0)
for s in (-1, 1):
    box('stone', (s * 0.28, -r - 0.04, 6.0), (0.14, 0.2, 1.26), w=0)
    box('stone', (0, -r - 0.05, 6.0 + s * 0.58), (0.74, 0.24, 0.16), w=0)
box('beam', (0, -r - 0.05, 6.0), (0.035, 0.05, 1.0), w=0)
for i, (q, h) in enumerate(((2.55, 0.2), (2.8, 0.2), (3.1, 0.22))):
    box('white', (0, -q + 0.3, 9.4 + i * 0.2), (2 * q * T8, 0.62, h), w=0)
lay('paving', sheet('', [[V((-3.2 * T8, -3.2, 10.0)), V((3.2 * T8, -3.2, 10.0))], [V((-0.02, -0.05, 10.0)), V((0.02, -0.05, 10.0))]])[1], Z)
box('white', (3.05 * T8, -3.05, 10.5), (0.24, 0.24, 1.0), w=0.015, m=None)
tube('white', [V((3.05 * T8, -3.05, 10.0 + q)) for q in (1.0, 1.06, 1.18, 1.3, 1.38)], [0.1, 0.15, 0.17, 0.1, 0.02], 8)
for z, h in ((0.7, 0.14), (0.32, 0.12)):
    box('white', (0, -3.05, 10.0 + z), (2 * 3.05 * T8, 0.14, h), w=0)
shape('beacon_side', weight=0.9)
ring('beacon_top', 8, 2.0, 2.6, 3.5, 0.12, 2.5, 0.62, 0.3, 1, weight=1.0, coat='slate', open_=True, segs=4)
# Bronze bowl and fire, a door at the foot, the finial.
tube('bronze', [V((0, 0, 10.0 + q)) for q in (0, 0.1, 0.5, 0.66, 0.9, 1.12, 1.16, 1.02)], [0.6, 0.62, 0.22, 0.26, 0.66, 0.86, 0.78, 0.6], 16)
for k in range(11):
    a, q = k * 2.4, 0.5 * math.sqrt((k + 0.5) / 11)
    p = polar(a, q, 11.0)
    spike(FIRE, p, p + V((-math.sin(a) * 0.1, math.cos(a) * 0.1, 1.05 - q * 0.8)), 0.21, 5)
ball('lit #ffe07a', (0, 0, 11.15), 0.4, (1, 1, 0.9), 1)
tube('gold', [V((0, 0, 15.3 + q)) for q in (0, 0.12, 0.3, 0.42, 0.6, 0.8, 0.96, 1.5)], [0.34, 0.4, 0.2, 0.26, 0.32, 0.22, 0.08, 0.015], 12)
y = -taper(1.6)
box('door', (0, y - 0.02, 2.15), (1.3, 0.12, 2.5), w=0.01)
box('coal', (0, y - 0.09, 2.15), (0.025, 0.01, 2.5), w=0)
for s in (-1, 1):
    box('stone', (s * 0.78, y - 0.08, 2.2), (0.28, 0.4, 2.7), w=0.02)
    ball('gold', (s * 0.14, y - 0.11, 2.1), 0.07, (1, 0.6, 1), 1)
box('stone', (0, y - 0.1, 3.62), (2.1, 0.5, 0.3), w=0.02)
for i in range(3):
    box('stone', (0, -4.25 - i * 0.34 + 0.0, 0.62 - i * 0.24 - 0.2), (2.2 - 0.0, 0.36, 0.44), w=0.015)
box('dark', (0, y - 0.0, 4.35), (2.1, 0.12, 0.56), w=0.01)
for s in (-1, 1):
    box('gold', (0, y - 0.03, 4.35 + s * 0.31), (2.26, 0.16, 0.08), w=0.01)
    box('gold', (s * 1.09, y - 0.03, 4.35), (0.08, 0.16, 0.7), w=0.01)
glyph('SAFE SHORE', 0.27, [move((0, y - 0.08, 4.35)) @ UP], 2, 1.85)
for s in (-1, 1):
    lantern(s * 1.45, y - 0.42, 3.0, 0.2)
    tube('beam', [V((s * 1.45, y + 0.1, 3.5)), V((s * 1.45, y - 0.46, 3.5))], [0.03, 0.03], 5)
shape('beacon_front', weight=1.1)
turns = [turned(i * math.tau / 8) for i in range(8)]
solid(0, 0, 3.35, 0, 9.4)
solid(0, 0, 0.8, 0, 11.3, 0, 9.9)
floor(0, 0, 3.25, 0, 10.0)
for i in range(8):
    a = i * math.tau / 8
    solid(math.sin(a) * 3.05, -math.cos(a) * 3.05, 3.05 * T8, 0.12, 11.0, a, 9.8)
ramp(0, -4.6, 1.1, 0.55, 0.0, 0.9)
floor(0, 0, 4.05, 0, 0.45)
roofing(0, 0, 3.5, 0, 13.1, 2.4, 3.4, 0)
lamp(0, 0, 11.6, 30)
lamp(0, -4.2, 2.8, 9)
gather('beacon', [('beacon_side', m) for m in turns] + [('beacon_top', move((0, 0, 10.0)) @ m) for m in turns] + [('beacon_front', M())], far=0.16)

# The mill --------------------------------------------------------------------------------------------------------------------
# A wheel that the stream turns, about the x axis, and what it hangs in. The wheel is a piece of its own.
RW, WW = 2.5, 0.5
for s in (-1, 1):
    for r, q in ((RW, 0.07), (RW - 0.42, 0.05)):
        tube('wetwood', [V((s * WW, math.cos(k * math.tau / 24) * r, math.sin(k * math.tau / 24) * r)) for k in range(25)], [q] * 25, 5, 1.5, None, X)
    for k in range(8):
        a = k * math.tau / 8
        d = V((0, math.cos(a), math.sin(a)))
        tube('beam', [V((s * WW, 0, 0)) + d * 0.15, V((s * WW, 0, 0)) + d * RW], [0.055, 0.05], 5)
    tube('beam', [V((s * (WW + 0.08), 0, 0)), V((s * (WW - 0.08), 0, 0))], [0.24, 0.24], 10)
for k in range(16):
    a = k * math.tau / 16
    m = M.Rotation(a, 4, 'X')
    box('wetwood', (0, RW - 0.18, 0.04), (2 * WW + 0.12, 0.62, 0.05), w=0, m=m)
    box('wetwood', (0, RW - 0.44, 0.17), (2 * WW, 0.05, 0.3), w=0, m=m)
tube('beam', [V((-1.5, 0, 0)), V((1.0, 0, 0))], [0.12, 0.12], 8)
shape('millwheel', weight=0.9)
for s, x in ((-1, -1.35), (1, 0.95)):
    for q in (-1, 1):
        tube('beam', [V((x, q * 0.95, -3.4)), V((x, q * 0.08, 0.05))], [0.12, 0.1], 6)
    box('beam', (x, 0, 0.12), (0.26, 0.5, 0.3), w=0.02)
    box('beam', (x, 0, -1.7), (0.14, 1.3, 0.16), w=0.01)
solid(-1.35, 0, 0.2, 0.9, 0.3, 0, -3.4)
solid(0.95, 0, 0.2, 0.9, 0.3, 0, -3.4)
solid(0, 0, 0.6, 2.3, 2.2, 0, -3.4)
shape('millstand', far=0.25, weight=0.8)

# The lantern tree of the market: a red mast with three wheels of lanterns, and a flame of gold at the top.
for k in range(8):
    m = turned(k * math.tau / 8)
    block('stone', 0.0001, 1.25, math.pi / 8 - 0.002, -0.1, 0.2, m)
    block('white', 0.0001, 0.8, math.pi / 8 - 0.002, 0.2, 0.62, m)
tube('white', [V((0, 0, q)) for q in (0.62, 0.7, 0.84, 0.95)], [0.42, 0.5, 0.44, 0.26], 14)
tube('mast', [V((0, 0, 0.6)), V((0, 0, 4.0)), V((0, 0, 8.0))], [0.2, 0.17, 0.11], 12)
for z in (1.4, 2.6, 7.2):
    tube('gold', [V((0, 0, z)), V((0, 0, z + 0.12))], [0.215, 0.215], 12)
for j, (z, r, n) in enumerate(((3.5, 1.9, 8), (4.95, 1.42, 6), (6.3, 0.98, 6))):
    tube('mast', [polar(k * math.tau / 24, r, z) for k in range(25)], [0.05] * 25, 5, 1, None, Z)
    tube('gold', [V((0, 0, z - 0.14)), V((0, 0, z + 0.16))], [0.27, 0.27], 12)
    for k in range(n):
        a = (k + 0.5 * (j % 2)) * math.tau / n
        d = polar(a, 1)
        tube('mast', [V((0, 0, z + 0.42)), d * (r * 0.55) + Z * (z + 0.16), d * r + Z * z, d * (r + 0.2) + Z * (z + 0.16)], [0.045, 0.045, 0.04, 0.02], 5)
        ball('gold', d * (r + 0.21) + Z * (z + 0.2), 0.055, n=1)
        lantern(*(d * r + Z * (z - 0.62)), (0.25, 0.22, 0.19)[j])
for k in range(6):
    d = polar(k * math.tau / 6, 1)
    spike('gold', d * 0.1 + Z * 8.0, d * 0.34 + Z * 8.36, 0.09, 4)
ball('lit #ffd88a', (0, 0, 8.42), 0.2, (1, 1, 1.5), 2)
solid(0, 0, 0.8, 0, 0.64)
solid(0, 0, 0.24, 0, 8)
floor(0, 0, 1.22, 0, 0.2)
lamp(0, 0, 3.4, 16)
lamp(0, 0, 6.0, 14)
shape('lanterntree', far=0.25, weight=1.1)

# On the quay ---------------------------------------------------------------------------------------------------------------------
# A crane of timber with a crate on its hook.
tube('beam', [V((0, 0, 0)), V((0, 0, 4.6))], [0.2, 0.16], 8)
for a in range(4):
    d = polar(a * Q + Q / 2, 1.3)
    if a < 2:
        box('beam', (0, 0, 0.12), (2.6, 0.24, 0.24), w=0.02, m=turned(a * Q + Q / 2))
    tube('beam', [d + Z * 0.2, V((0, 0, 1.7))], [0.08, 0.07], 5)
tip = V((0, -3.6, 5.3))
tube('beam', [V((0, 1.5, 3.4)), V((0, 0, 4.0)), tip], [0.12, 0.13, 0.08], 6)
tube('beam', [V((0, 0, 2.4)), V((0, -1.7, 4.45))], [0.08, 0.07], 5)
tube('rope', [V((0, 0, 4.6)), tip], [0.02, 0.02], 4)
tube('rope', [tip, V((0, -3.6, 2.9))], [0.022, 0.022], 4)
tube('iron', [tip - X * 0.07, tip + X * 0.07], [0.15, 0.15], 10)
box('board', (0, -3.6, 2.2), (0.9, 0.7, 0.7), w=0.01)
for s in (-1, 1):
    box('beam', (s * 0.4, -3.6, 2.2), (0.09, 0.74, 0.74), w=0.01)
    tube('rope', [V((s * 0.38, -3.6, 2.56)), V((0, -3.6, 2.95))], [0.018, 0.018], 4)
tube('beam', [V((-0.5, 0.3, 1.2)), V((0.5, 0.3, 1.2))], [0.13, 0.13], 8)
for s in (-1, 1):
    for k in range(4):
        a = k * Q
        tube('beam', [V((s * 0.5, 0.3, 1.2)), V((s * 0.5, 0.3 + math.cos(a) * 0.42, 1.2 + math.sin(a) * 0.42))], [0.025, 0.02], 4)
box('stone', (0, 1.55, 3.2), (0.6, 0.5, 0.6), w=0.03)
solid(0, 0, 0.45, 0, 4)
shape('hoist', far=0.25, weight=0.9)
# Nets hung up to dry.
for x in (-2.0, 0, 2.0):
    bamboo(V((x, 0, 0)), V((x, 0, 2.5 + 0.1 * (x == 0))), 0.04)
bamboo(V((-2.2, 0, 2.42)), V((2.2, 0, 2.46)), 0.03)
sag = lambda x, v: V((x, 0.05 * math.sin(x * 5 + v * 3), 2.42 - v * (1.5 + 0.35 * math.sin((x + 2) * 1.57 * 0.5) ** 2) - 0.12 * abs(math.sin(x * 1.57)) * (1 - v)))
for i in range(15):
    x = -1.95 + i * 3.9 / 14
    tube('net', [sag(x, v) for v in (0, 0.33, 0.66, 1)], [0.011] * 4, 3)
for j in range(8):
    tube('net', [sag(-1.95 + i * 3.9 / 10, j / 7) for i in range(11)], [0.011] * 11, 3)
for i in range(9):
    ball('board', sag(-1.95 + i * 3.9 / 8, 1.0), 0.06, (1.4, 1, 1), 1)
solid(0, 0, 2.1, 0.12, 2.3)
shape('nets', far=0.3, weight=1.0)
# An anchor, coils of rope, traps for crabs, oars against a rack.
tube('iron', [V((-0.9, 0.0, 0.12)), V((-0.6, 0.1, 1.25))], [0.055, 0.045], 6)
tube('iron', [V((-1.36, -0.12, 0.5)), V((-1.2, -0.05, 0.16)), V((-0.9, 0.0, 0.08)), V((-0.6, 0.05, 0.16)), V((-0.44, 0.1, 0.5))], [0.02, 0.05, 0.06, 0.05, 0.02], 6)
tube('beam', [V((-0.95, 0.12, 1.02)), V((-0.32, 0.06, 1.18))], [0.05, 0.05], 5)
for i in range(6):
    r = 0.34 - 0.012 * (i % 2)
    tube('rope', [V((0.15 + math.cos(a * math.tau / 14) * r, -0.35 + math.sin(a * math.tau / 14) * r, 0.035 + i * 0.062)) for a in range(15)], [0.036] * 15, 5, 1, None, Z)
for i, (x, y, z) in enumerate(((0.95, 0.15, 0), (1.5, 0.0, 0), (1.22, 0.1, 0.46))):
    tube('straw', [V((x, y, z + q)) for q in (0, 0.0, 0.2, 0.4, 0.44)], [0.18, 0.26, 0.29, 0.2, 0.1], 10)
    for q in (0.08, 0.3):
        tube('beam', [V((x + math.cos(a * math.tau / 10) * 0.29, y + math.sin(a * math.tau / 10) * 0.29, z + q)) for a in range(11)], [0.014] * 11, 3, 1, None, Z)
for s in (-1, 1):
    tube('beam', [V((s * 0.9, 0.7, 0)), V((s * 0.9, 0.62, 1.5))], [0.05, 0.045], 5)
tube('beam', [V((-1.1, 0.62, 1.4)), V((1.1, 0.62, 1.4))], [0.04, 0.04], 5)
for i in range(4):
    oar(V((-0.6 + i * 0.36, 0.5, 0.05)), V((-0.52 + i * 0.36, 0.74, 1.75)))
solid(0, 0.35, 1.5, 0.5, 1.2)
shape('tackle', far=0.25, weight=1.0)

# The well of the village -----------------------------------------------------------------------------------------------------------
for k in range(8):
    m = turned(k * math.tau / 8)
    block('stone', 0.9, 2.35, math.pi / 8 - 0.004, -0.1, 0.17, m)
    block('paving', 0.86, 1.72, math.pi / 8 - 0.004, 0.16, 0.34, m)
    block('white', 0.72, 1.02, math.pi / 8 - 0.003, 0.3, 1.02, m)
    block('white', 0.68, 1.1, math.pi / 8 - 0.003, 1.02, 1.14, m, 0.012)
    plate('ash', m @ V((0, -1.026, 0.66)), 0.2, m.to_3x3() @ -Y, 8)
tube('teal', [V((0, 0, 0.5)), V((0, 0, 0.56))], [0.74, 0.74], 16)
for sx in (-1, 1):
    for sy in (-1, 1):
        column(sx * 1.35, sy * 1.35, 0.16, 2.64, 0.11, 'post', False, 'stone')
for a in range(4):
    m = turned(a * Q)
    box('beam', (0, -1.35, 2.68), (2.9, 0.18, 0.24), w=0.01, m=m)
    box('trim', (0, -1.45, 2.68), (2.2, 0.02, 0.12), w=0, m=m)
    for x in (-0.7, 0.7):
        dou(*(m @ V((x, -1.35, 2.78))), 0.5, a * Q + math.pi)
shape('well_foot', weight=1.0)
side_roof(4, 2.35, 0.12, 3.1, 1.35, 0.42, 0.26, 'trim', None, 4, 'slate', True)
shape('well_roof', weight=1.0)
tube('gold', [V((0, 0, 4.42 + q)) for q in (0, 0.08, 0.2, 0.28, 0.4, 0.55, 0.66, 0.95)], [0.2, 0.24, 0.12, 0.16, 0.2, 0.13, 0.05, 0.01], 10)
# Windlass, rope and bucket.
for s in (-1, 1):
    box('beam', (s * 1.18, 0, 1.2), (0.13, 0.2, 1.8), w=0.01)
tube('beam', [V((-1.32, 0, 1.9)), V((1.32, 0, 1.9))], [0.05, 0.05], 6)
tube('beam', [V((-0.6, 0, 1.9)), V((0.6, 0, 1.9))], [0.13, 0.13], 10)
for i in range(7):
    tube('rope', [V((-0.2 + i * 0.05, math.cos(a * math.tau / 9) * 0.145, 1.9 + math.sin(a * math.tau / 9) * 0.145)) for a in range(10)], [0.024] * 10, 4, 1, None, X)
tube('rope', [V((0.0, -0.14, 1.9)), V((0.0, -0.14, 1.42))], [0.018, 0.018], 4)
tube('board', [V((0, -0.14, 1.0 + q)) for q in (0, 0.0, 0.3, 0.3, 0.24)], [0.14, 0.16, 0.2, 0.175, 0.17], 11)
tube('iron', [V((0, -0.14, 1.0 + 0.07)), V((0, -0.14, 1.0 + 0.1))], [0.178, 0.18], 11)
tube('iron', [V((math.cos(a) * 0.19, -0.14, 1.29 + math.sin(a) * 0.16)) for a in [math.pi * k / 8 for k in range(9)]], [0.012] * 9, 4)
for k in range(4):
    a = k * Q + 0.4
    tube('beam', [V((1.36, 0, 1.9)), V((1.36, math.cos(a) * 0.4, 1.9 + math.sin(a) * 0.4))], [0.026, 0.022], 4)
box('dark', (0, -1.5, 2.36), (1.7, 0.06, 0.34), w=0.01)
box('gold', (0, -1.49, 2.36), (1.82, 0.04, 0.44), w=0.01)
glyph('SWEET WELL', 0.19, [move((0, -1.54, 2.36)) @ UP], 1, 1.5)
shape('well_works', weight=1.2)
solid(0, 0, 1.12, 0, 1.14)
for sx in (-1, 1):
    for sy in (-1, 1):
        solid(sx * 1.35, sy * 1.35, 0.17, 0, 2.6)
floor(0, 0, 2.3, 0, 0.17)
floor(0, 0, 1.75, 0, 0.34)
roofing(0, 0, 2.35, 2.35, 3.25, 1.3, 2.3, 2.3)
lamp(0, -1.4, 2.3, 6)
gather('well', [('well_foot', M()), ('well_works', M())] + [('well_roof', turned(a * Q)) for a in range(4)], far=0.18)

image = bpy.data.images.new('canal', SIZE, SIZE)
wood = dict(edge=0.65, tone=0.14)
slate = ('#2c3338', '#40494f', '#84908f', '#171c1f')
MATS = {
    'white': paint(image, 'white', '#bdbbb0', '#d9d6ca', '#f4f1e6', '#807f75', moss=0.12, cracks=0.25, edge=0.55, tone=0.12),
    'wall': paint(image, 'wall', '#c3bdae', '#ddd7c8', '#f3eee0', '#7f7c70', moss=0.08, cracks=0.3, edge=0.5, tone=0.14, grade=('Z', 2.6, 0.6, '#8e9078', 0.6)),
    'joint': paint(image, 'joint', '#4f4c44', '#625e54', '#7f7b6e', '#33312b', edge=0.2, tone=0.1),
    'ash': paint(image, 'ash', '#7c7f7c', '#9a9d98', '#c4c6bf', '#4d504e', edge=0.5, tone=0.12),
    'stone': paint(image, 'stone', '#827f73', '#a39f90', '#cfcbb9', '#48473e', moss=0.3, cracks=0.55, edge=0.75, tone=0.24),
    'wet': paint(image, 'wet', '#3f4a3c', '#586450', '#8b9678', '#232b23', moss=0.75, cracks=0.5, edge=0.6, tone=0.26),
    'paving': paint(image, 'paving', '#87837a', '#a29e92', '#c8c4b6', '#524f48', moss=0.14, cracks=0.5, edge=0.6, tone=0.26),
    'slate': paint(image, 'slate', *slate, moss=0.06, edge=0.7, tone=0.24, bands=(1, 2.6)),
    'slateside': paint(image, 'slateside', *slate, moss=0.06, edge=0.7, tone=0.24, bands=(0, 2.6)),
    'post': paint(image, 'post', '#5a3526', '#7a4a34', '#a56c4c', '#2c190f', stretch=(2.0, 2.0, 0.3), **wood),
    'beam': paint(image, 'beam', '#553524', '#724b34', '#9f7150', '#2b1a10', stretch=(0.8, 0.8, 0.8), **wood),
    'under': paint(image, 'under', '#5b3b28', '#775037', '#9d7250', '#33201a', stretch=(0.5, 0.5, 2), **wood),
    'board': paint(image, 'board', '#7a5a40', '#987353', '#c09a74', '#3f2c1e', stretch=(1.2, 0.4, 1.2), edge=0.6, tone=0.24),
    'plank': paint(image, 'plank', '#3f3029', '#574339', '#86695a', '#1f1713', stretch=(2, 0.35, 2), edge=0.7, tone=0.2),
    'plank2': paint(image, 'plank2', '#5a4a38', '#77634c', '#a68d6f', '#2d241a', stretch=(2, 0.35, 2), edge=0.7, tone=0.2),
    'wetwood': paint(image, 'wetwood', '#33291f', '#4a3c2d', '#77654c', '#18130d', moss=0.45, stretch=(0.5, 1.5, 1.5), edge=0.6, tone=0.2),
    'mat': paint(image, 'mat', '#6a5a3e', '#8a7650', '#bfa878', '#3a3020', stretch=(0.5, 3, 0.5), edge=0.5, tone=0.22),
    'door': paint(image, 'door', '#5f2f22', '#7d4130', '#a9654a', '#2d140d', stretch=(2.4, 2.4, 0.3), edge=0.7, tone=0.08),
    'blue': paint(image, 'blue', '#5d3d2a', '#7a5439', '#a97d58', '#2f1c12', **wood),
    'green': paint(image, 'green', '#6b4930', '#8a6142', '#b88b62', '#362216', **wood),
    'trim': paint(image, 'trim', '#8a6034', '#ae7f48', '#dcb277', '#4b3117', edge=0.8, tone=0.1),
    'gold': paint(image, 'gold', '#b9812a', '#e2ae48', '#fff0b4', '#6e4715', edge=0.9, tone=0.08, deep=0.2),
    'bronze': paint(image, 'bronze', '#4f6a56', '#86713f', '#c9a55c', '#2f3a2a', edge=0.9, tone=0.05),
    'iron': paint(image, 'iron', '#35393d', '#4f565c', '#87909a', '#1c1f22', edge=0.9, tone=0.1),
    'coal': paint(image, 'coal', '#1d1a1a', '#2d2828', '#5a4c46', '#0c0a0a', edge=0.5, tone=0.2),
    'dark': paint(image, 'dark', '#161f21', '#1f2a2c', '#38494b', '#0b1112', edge=0.4, tone=0.0),
    'glyph': paint(image, 'glyph', '#eec25e', '#f8d67e', '#fff4c4', '#a5742a', edge=0.5, tone=0.0),
    'mast': paint(image, 'mast', '#6d2018', '#8f2f22', '#c0533a', '#360e0a', stretch=(2, 2, 0.4), edge=0.6, tone=0.08),
    'red': paint(image, 'red', '#a02a20', '#c23b2c', '#e2684f', '#5f1812', edge=0.4, tone=0.04),
    'teal': paint(image, 'teal', '#2c6a72', '#3f8a8e', '#86c4bc', '#17383e', edge=0.5, tone=0.05),
    'jar': paint(image, 'jar', '#5e3a28', '#7e5238', '#b07d58', '#331d13', edge=0.7, tone=0.16),
    'rope': paint(image, 'rope', '#9a7d50', '#bd9e6c', '#e0c796', '#5a4426', edge=0.6, tone=0.05),
    'net': paint(image, 'net', '#6d6250', '#8f8069', '#bcae94', '#3f382c', edge=0.5, tone=0.05),
    'cane': paint(image, 'cane', '#93884e', '#b9ad6a', '#e2d99c', '#554d26', stretch=(2, 2, 0.4), edge=0.6, tone=0.16),
    'straw': paint(image, 'straw', '#a98642', '#cfab5e', '#f0d794', '#644a1e', stretch=(1.4, 1.4, 0.3), edge=0.6, tone=0.14),
    'leaf': paint(image, 'leaf', '#3f7030', '#5f9440', '#a9d06c', '#274a22', edge=0.6, tone=0.22),
    'persimmon': paint(image, 'persimmon', '#cc5a1c', '#ec7c2c', '#ffb46a', '#7c300c', edge=0.5, tone=0.16),
}
finish_set(MATS, OUT, SIZE)
