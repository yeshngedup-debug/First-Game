"""Builds the streets of the village and the harbour town: shops, houses, the inn, gates, walls, and what people keep outdoors.

    blender -b --factory-startup --python art/street.py -- src/assets/street.glb

White walls under dark tiles, with gables that climb past the roof in steps, as in the old villages of Huizhou; the drying racks are those
of Huangling. The shops share one shell and differ in what they sell. Metres, z up, front towards -y, the ground at z = 0.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from halls import PANE, Q, M, V, X, Y, Z, column, dou, lantern, lattice, move, noted, turned
from kit import DRAFT, MADE, ball, box, chamfer, finish_set, floor, gather, lamp, paint, put, ramp, roofing, shape, solid, tube
from timber import glyph, lay, plate, roof, scroll, sheet, spike
from yard import bamboo, block, coping, cover, polar, saddle, slab, stripes

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 4096 // (2 if DRAFT else 1)
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(21)
MADE.update(slate=8, slateside=8, white=2, stone=3, silk=10, cloth=10, teal=10, ochre=10, plum=10, red=10)
SLATE = ('slate', 'slateside')
FIRE = 'lit #d4490c'
LOOK = dict(step=0.3, colours=('beam', 'trim'), under='under', tiles=SLATE)
UP = M.Rotation(Q, 4, 'X')


# Tiles and white walls ------------------------------------------------------------------------------------------------
def ridge(x0, x1, z):
    """The ridge between two gables: a course of tiles set on edge, and a flower of tiles in the middle."""
    tube('slate', [V((x0, 0, z + 0.06)), V((x1, 0, z + 0.06))], [0.17, 0.17], 8, 0.7)
    for i in range(round((x1 - x0) / 0.11)):
        box('slateside', (x0 + 0.055 + i * 0.11, 0, z + 0.27), (0.05, 0.13, 0.2), (1, 1), 0, None)
    tube('ash', [V((x0, 0, z + 0.4)), V((x1, 0, z + 0.4))], [0.06, 0.06], 5, 1.4)


def horse_head(x, steps, t=0.32, foot=0.0):
    """A gable that climbs past the roof in steps, the half at y > 0. `steps` gives (reach along y, height) from the lowest up."""
    low = foot
    for i, (w, h) in enumerate(steps):
        inner = steps[i + 1][0] if i + 1 < len(steps) else 0
        box('wall', (x, w / 2, (low + h) / 2), (t, w, h - low), w=0)
        # A band of grey wash under each little roof.
        for s in (-1, 1):
            box('ash', (x + s * t / 2, (w + inner) / 2, h - 0.27), (0.02, w - inner - 0.02, 0.26), w=0)
        box('white', (x, (w + inner) / 2, h - 0.06), (t + 0.14, w - inner, 0.12), w=0)
        coping((x, inner - (0.0 if inner else 0.3)), (x, w + 0.12), h, 0.36, 0.22, 0.24, (0, 1))
        low = h
    box('stone', (x, steps[0][0] / 2, 0.3), (t + 0.1, steps[0][0] + 0.04, 0.6), w=0.02)


def in_gable(x, y, z, w, h, hood=True):
    """A window in the gable that stands at `x`, looking out along +x."""
    window(0, 0, z, w, h, 1, hood, move((x + 0.15, y, 0)) @ turned(-Q))


def steps_for(D, ly, z0, h, cut=(0.36, 0.72), over=0.42):
    """Steps of a gable that keep `over` above a roof whose eaves reach `ly`."""
    at = lambda y: z0 + h * (lambda t: 0.45 * t + 0.55 * t * t)(1 - max(0, y) / ly)
    ys = [D * cut[1], D * cut[0], 0]
    return [(w, at(y) + over) for w, y in zip([D + 0.45] + ys[:2], ys)]


def window(x, y, z, w, h, out, hood=True, m=None):
    """A small window in a white wall: stone frame, dark lattice, a tiled brow. `out` is 1 for a wall that faces +y and -1 for -y."""
    m = m or M()
    box(PANE, (x, y + out * 0.0, z), (w, 0.05, h), w=0, m=m)
    for s in (-1, 1):
        box('stone', (x + s * (w / 2 + 0.05), y + out * 0.03, z), (0.12, 0.16, h + 0.24), w=0, m=m)
        box('stone', (x, y + out * 0.04, z + s * (h / 2 + 0.06)), (w + 0.3, 0.2, 0.13), w=0, m=m)
    for i in range(1, 4):
        box('beam', (x - w / 2 + w * i / 4, y + out * 0.04, z), (0.035, 0.05, h), w=0, m=m)
        box('beam', (x, y + out * 0.045, z - h / 2 + h * i / 4), (w, 0.05, 0.035), w=0, m=m)
    if hood:
        a, b = m @ V((x - w / 2 - 0.3, y + out * 0.17, 0)), m @ V((x + w / 2 + 0.3, y + out * 0.17, 0))
        coping((a.x, a.y), (b.x, b.y), z + h / 2 + 0.22, 0.24, 0.15, 0.1)


# The row house ----------------------------------------------------------------------------------------------------------
# One shell for every shop: a quarter of it, then its open front, then its back. Half width and depth, floor, lower and upper storey.
W, D, F, H1, H2 = 3.55, 3.3, 0.26, 3.05, 2.5
EV = F + H1 + 0.16 + H2
LY = D + 1.05
RISE = 2.05
box('stone', ((W + 0.1) / 2, (D + 0.55) / 2, F / 2 - 0.1), (W + 0.1, D + 0.55, F + 0.2), w=0)
lay('floor', sheet('', [[V((x, y, F + 0.004)) for x in (0, W)] for y in (0, D + 0.52)])[1], Z)
horse_head(W, steps_for(D, LY, EV, RISE))
saddle(0, W - 0.14, LY, EV, RISE)
ridge(0, W - 0.14, EV + RISE)
box('under', (W / 2, 0, F + H1 + 0.02), (W, 2.6, 0.06), w=0)
box('wall', (W / 2, 0.02, EV + 0.5), (W, 0.12, 1.4), w=0)
in_gable(W, 1.5, F + H1 + 1.62, 0.6, 0.78)
in_gable(W, 1.5, F + 1.9, 0.5, 0.5)
shape('row_shell', 'xy', weight=0.95)
WX = [1.25, W - 0.3]


def balcony(y0, y1, z, w, posts=0.62, m=None):
    """A gallery floor from y0 out to y1 (at y < 0) with its railing, the half at x > 0."""
    box('board', (w / 2, (y0 + y1) / 2, z - 0.06), (w, abs(y1 - y0), 0.13), w=0, m=m)
    box('beam', (w / 2, y1, z - 0.1), (w, 0.12, 0.24), w=0, m=m)
    y = y1 + 0.08
    for h, r in ((0.92, 0.055), (0.74, 0.03), (0.16, 0.04)):
        tube('beam', [V((0, y, z + h)), V((w, y, z + h))], [r, r], 4, 1, m)
    n = max(2, round(w / posts))
    for i in range(n + 1):
        x = w * i / n
        box('beam', (x, y, z + 0.48), (0.08, 0.08, 0.96), w=0, m=m)
        if i < n:
            # Fretwork: a square turned on its corner in every field.
            c, r = x + w / n / 2, min(w / n / 2 - 0.05, 0.26)
            for sx, sy in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
                tube('trim', [V((c + sx * r, y, z + 0.45)), V((c, y, z + 0.45 + sy * 0.27))], [0.022, 0.022], 4, 1, m)


def flowerpot(x, y, z, r, kind, bloom):
    tube(kind, [V((x, y, z + q * r)) for q in (0, 0.2, 1.1, 1.3, 1.3)], [r * 0.6, r * 0.7, r, r * 1.1, r * 0.9], 9)
    for i in range(9):
        a, k = i * 2.4, 0.35 + 0.1 * (i % 4)
        tip = V((x + math.cos(a) * r * 1.5 * k * 1.6, y + math.sin(a) * r * 1.5 * k * 1.6, z + r * (2.0 + 0.5 * (i % 3))))
        ball('leaf', tip, r * 0.52, (1, 1, 0.8), 1)
        if i % 2:
            ball(bloom, tip + V((math.cos(a) * r * 0.4, math.sin(a) * r * 0.4, r * 0.3)), r * 0.26, n=1)


# The front: posts, an open shop, a gallery over the street and a wall of lattice behind it.
for x in WX:
    column(x, -D, F, H1, 0.13, 'post', False, 'stone')
    # Curved brackets carry the gallery.
    tube('trim', [V((x, -D - 0.1, F + H1 - 0.85)), V((x, -D - 0.3, F + H1 - 0.42)), V((x, -D - 0.68, F + H1 - 0.1))], [0.05, 0.075, 0.055], 6, 1.4, None, X)
    scroll('trim', x, -D - 0.32, F + H1 - 0.3, 0.12, 1, thick=0.035, n=8)
box('beam', (W / 2, -D, F + H1 - 0.16), (W, 0.22, 0.3), w=0)
box('trim', (W / 2, -D - 0.115, F + H1 - 0.16), (W - 0.3, 0.03, 0.14), w=0)
for a, b in ((0, WX[0]), (WX[0], WX[1])):
    # Fretwork under the beam.
    for z in (F + H1 - 0.4, F + H1 - 0.62):
        box('trim', ((a + b) / 2, -D, z), (b - a, 0.04, 0.035), w=0)
    for i in range(1, 8):
        x = a + (b - a) * i / 8
        box('trim', (x, -D, F + H1 - 0.51 + 0.05 * (i % 2)), (0.03, 0.04, 0.3 - 0.1 * (i % 2)), w=0)
Z2 = F + H1 + 0.16
balcony(-D + 0.1, -D - 0.72, Z2, W - 0.16)
for a, b in ((0, WX[0]), (WX[0], WX[1])):
    lattice(a + (0.07 if a else 0), b - 0.07, -D, Z2 + 0.02, H2 - 0.42, 2, 0.3)
    box('post', (b, -D, Z2 + H2 / 2), (0.16, 0.18, H2), w=0)
box('beam', (W / 2, -D, EV - 0.16), (W, 0.2, 0.3), w=0)
for i in range(4):
    dou(W * i / 4, -D + 0.05, EV - 0.04, 0.6, math.pi)
box('wall', (W / 2, 1.42, F + H1 / 2), (W, 0.12, H1), w=0)
box('stone', (0.9, -D - 0.75, 0.05), (1.8, 0.45, 0.26), w=0.02)
flowerpot(2.55, -D - 0.62, Z2 + 0.98, 0.13, 'jar', 'bloom')
flowerpot(0.62, -D - 0.62, Z2 + 0.98, 0.11, 'teal', 'chrys')
for x in WX:
    lantern(x, -D - 0.5, F + H1 - 0.62, 0.2)
shape('row_front', 'x', weight=1.0)
# The back: white, with a door and high windows.
box('wall', (W / 2, D - 0.02, (F + EV) / 2), (W, 0.2, EV - F + 0.5), w=0)
box('door', (0.45, D + 0.08, F + 1.05), (0.9, 0.08, 2.1), w=0.01)
for z in (F + 0.5, F + 1.5):
    box('trim', (0.45, D + 0.12, z), (0.7, 0.03, 0.05), w=0)
box('stone', (0.98, D + 0.08, F + 1.1), (0.18, 0.14, 2.36), w=0)
box('stone', (0.5, D + 0.09, F + 2.22), (1.24, 0.18, 0.2), w=0)
window(2.25, D + 0.08, F + 1.95, 0.62, 0.7, 1)
window(1.2, D + 0.08, Z2 + 1.35, 0.7, 0.85, 1)
window(2.7, D + 0.08, Z2 + 1.35, 0.7, 0.85, 1)
box('ash', (W / 2, D + 0.09, EV - 0.2), (W - 0.3, 0.02, 0.24), w=0)
shape('row_back', 'x', weight=0.8)


def row_notes():
    floor(0, 0, W, D + 0.54, F)
    ramp(0, -D - 0.82, 1.8, 0.32, 0.0, F)
    for s in (-1, 1):
        solid(s * W, 0, 0.17, D + 0.46, EV + 1.2)
        for x in WX:
            solid(s * x, -D, 0.17, 0, F + H1)
        solid(s * 2.25, -D + 0.42, 0.98, 0.36, F + 1.05)
        lamp(s * WX[0], -D - 0.5, F + H1 - 0.8, 8)
    solid(0, D, W, 0.12, EV)
    solid(0, 1.3, W, 0.4, F + H1)
    floor(0, -1.4, W, 2.75, Z2)
    roofing(0, 0, W, LY, EV + 0.05, RISE, 0.01, LY)
    lamp(0, -1.2, F + 2.2, 9, 'room')


# The low shop: one storey under a wide roof, with striped cloth stretched out over the street. The street's roofline steps up and down with it.
EL = F + H1 + 0.62
box('stone', ((W + 0.1) / 2, (D + 0.55) / 2, F / 2 - 0.1), (W + 0.1, D + 0.55, F + 0.2), w=0)
lay('floor', sheet('', [[V((x, y, F + 0.004)) for x in (0, W)] for y in (0, D + 0.52)])[1], Z)
horse_head(W, steps_for(D, LY, EL, RISE))
saddle(0, W - 0.14, LY, EL, RISE)
ridge(0, W - 0.14, EL + RISE)
for y in (0.9, 2.2):
    tube('beam', [V((0, y, F + H1 + 0.1)), V((W, y, F + H1 + 0.1))], [0.1, 0.1], 6)
shape('hut_shell', 'xy', weight=0.95)
for x in WX:
    column(x, -D, F, H1 + 0.1, 0.13, 'post', False, 'stone')
    lantern(x, -D - 0.5, F + H1 - 0.8, 0.2)
box('beam', (W / 2, -D, F + H1 - 0.1), (W, 0.22, 0.32), w=0)
box('trim', (W / 2, -D - 0.115, F + H1 - 0.1), (W - 0.3, 0.03, 0.14), w=0)
box('panel', (W / 2, -D + 0.02, F + H1 + 0.32), (W, 0.1, 0.54), w=0)
for i in range(4):
    dou(W * i / 4, -D + 0.05, EL - 0.04, 0.6, math.pi)
for a, b in ((0, WX[0]), (WX[0], WX[1])):
    for i in range(1, 8):
        x = a + (b - a) * i / 8
        box('trim', (x, -D, F + H1 - 0.42 + 0.05 * (i % 2)), (0.03, 0.04, 0.34 - 0.1 * (i % 2)), w=0)
    box('trim', ((a + b) / 2, -D, F + H1 - 0.56), (b - a, 0.04, 0.035), w=0)
box('wall', (W / 2, 1.42, (F + EL + 1.1) / 2), (W, 0.12, EL + 1.1 - F), w=0)
box('stone', (0.9, -D - 0.75, 0.05), (1.8, 0.45, 0.26), w=0.02)
shape('hut_front', 'x', weight=1.0)
box('wall', (W / 2, D - 0.02, (F + EL) / 2 + 0.1), (W, 0.2, EL - F + 0.3), w=0)
box('door', (0.45, D + 0.08, F + 1.05), (0.9, 0.08, 2.1), w=0.01)
for z in (F + 0.5, F + 1.5):
    box('trim', (0.45, D + 0.12, z), (0.7, 0.03, 0.05), w=0)
box('stone', (0.98, D + 0.08, F + 1.1), (0.18, 0.14, 2.36), w=0)
box('stone', (0.5, D + 0.09, F + 2.22), (1.24, 0.18, 0.2), w=0)
window(2.25, D + 0.08, F + 1.95, 0.62, 0.7, 1)
box('ash', (W / 2, D + 0.09, EL - 0.2), (W - 0.3, 0.02, 0.24), w=0)
shape('hut_back', 'x', weight=0.8)


def hut_notes():
    floor(0, 0, W, D + 0.54, F)
    ramp(0, -D - 0.82, 1.8, 0.32, 0.0, F)
    for s in (-1, 1):
        solid(s * W, 0, 0.17, D + 0.46, EL + 1.2)
        for x in WX:
            solid(s * x, -D, 0.17, 0, F + H1)
        solid(s * 2.25, -D + 0.42, 0.98, 0.36, F + 1.05)
        lamp(s * WX[0], -D - 0.5, F + H1 - 0.95, 8)
    solid(0, D, W, 0.12, EL)
    solid(0, 1.3, W, 0.4, F + H1)
    roofing(0, 0, W, LY, EL + 0.05, RISE, 0.01, LY)
    lamp(0, -1.2, F + 2.2, 9, 'room')


def awning(c1, c2, half=2.9):
    y1, z1 = -D - 1.75, F + 2.36
    stripes(c1, c2, half, -D - 0.12, F + H1 - 0.02, y1, z1)
    for s in (-1, 1):
        tube('cane', [V((s * half, y1, 0)), V((s * half, y1, z1 + 0.12))], [0.036, 0.032], 6)
    tube('cane', [V((-half - 0.12, y1, z1 + 0.02)), V((half + 0.12, y1, z1 + 0.02))], [0.03, 0.03], 6)


LOWSIGN = dict(y=-LY - 0.12, z=EL - 0.44)

# What each shop sells ------------------------------------------------------------------------------------------------------
def hanging(m, border):
    """A landscape on a hanging scroll. `m` puts it on its wall, the picture towards -y."""
    box(border, (0, 0, 0), (0.64, 0.012, 1.3), w=0, m=m)
    box('paper', (0, -0.008, -0.02), (0.5, 0.012, 0.92), w=0, m=m)
    for z, r in ((-0.66, 0.026), (0.65, 0.014)):
        tube('dark', [m @ V((x, 0, z)) for x in (-0.37, 0.37)], [r, r], 6)
    tube('rope', [m @ V(p) for p in ((-0.2, 0, 0.65), (0, 0.004, 0.78), (0.2, 0, 0.65))], [0.006] * 3, 3)
    out = m.to_3x3() @ -Y
    for i, (kind, low, high, rough) in enumerate((('ash', -0.12, 0.34, 5.3), ('teal', -0.3, 0.2, 7.1), ('slate', -0.44, 0.02, 9.7))):
        xs = [-0.24 + 0.48 * k / 12 for k in range(13)]
        top = [low + (high - low) * (0.42 + 0.58 * abs(math.sin(rough * (x + 0.31 * i) + 0.9)) * (1 - abs(x) * 1.7) + 0.05 * math.sin(x * 61 + i)) for x in xs]
        rows = [[m @ V((x, -0.016 - 0.002 * i, z)) for x, z in zip(xs, line)] for line in (top, [low - 0.1 * (i < 2) for _ in xs])]
        lay(kind, sheet('', rows)[1], out)
    box('red', (0.18, -0.018, 0.36), (0.045, 0.006, 0.06), w=0, m=m)


def lining(back=False):
    """Boards round the room as high as a counter, and a picture on either side."""
    y0, y1, x1 = -D + 0.22, 1.34, W - 0.18
    for s in (-1, 1):
        box('panel', (s * x1, (y0 + y1) / 2, F + 0.5), (0.03, y1 - y0, 0.98), w=0)
        box('trim', (s * (x1 - 0.02), (y0 + y1) / 2, F + 1.02), (0.07, y1 - y0, 0.07), w=0.01)
        for i in range(7):
            box('trim', (s * (x1 - 0.015), y0 + 0.03 + (y1 - y0 - 0.06) * i / 6, F + 0.5), (0.05, 0.06, 0.98), w=0)
        hanging(move((s * (x1 + 0.01), -0.5, F + 1.86)) @ turned(-s * Q), 'teal' if s > 0 else 'ochre')
    if back:
        box('panel', (0, y1, F + 0.5), (2 * x1, 0.03, 0.98), w=0)
        box('trim', (0, y1 - 0.02, F + 1.02), (2 * x1, 0.07, 0.07), w=0.01)
        for i in range(12):
            box('trim', (-x1 + 0.03 + (2 * x1 - 0.06) * i / 11, y1 - 0.015, F + 0.5), (0.06, 0.05, 0.98), w=0)


def counter(kind='door'):
    lining()
    for s in (-1, 1):
        box(kind, (s * 2.25, -D + 0.42, F + 0.46), (1.9, 0.6, 0.92), w=0)
        for i in range(3):
            box('trim', (s * 2.25 + (i - 1) * 0.6, -D + 0.11, F + 0.46), (0.5, 0.03, 0.66), w=0)
            box(kind, (s * 2.25 + (i - 1) * 0.6, -D + 0.1, F + 0.46), (0.42, 0.03, 0.58), w=0)
        box('board', (s * 2.25, -D + 0.42, F + 0.95), (2.0, 0.74, 0.07), w=0.01)


def shelves(rows=4, cols=8, y=1.2):
    """A wall of shelves at the back, and the middle of every field, row by row."""
    out = []
    x0, x1, z0, z1 = -W + 0.35, W - 0.35, F + 0.35, F + H1 - 0.35
    for i in range(cols + 1):
        box('post', (x0 + (x1 - x0) * i / cols, y, (z0 + z1) / 2), (0.06, 0.42, z1 - z0 + 0.1), w=0)
    for j in range(rows + 1):
        z = z0 + (z1 - z0) * j / rows
        box('board', (0, y, z), (x1 - x0, 0.44, 0.05), w=0)
        if j < rows:
            out += [(x0 + (x1 - x0) * (i + 0.5) / cols, y - 0.04, z + 0.03, (z1 - z0) / rows - 0.06) for i in range(cols)]
    return out


def jar(kind, x, y, z, r, h=1.9, lid=None):
    tube(kind, [V((x, y, z + q * r * h)) for q in (0, 0.1, 0.3, 0.52, 0.74, 0.88, 0.94, 1)], [r * 0.6, r * 0.74, r * 0.94, r, r * 0.86, r * 0.62, r * 0.5, r * 0.6], 14 if r > 0.16 else 11)
    if lid:
        ball(lid, (x, y, z + r * h), r * 0.62, (1, 1, 0.5), 1)


def sack(x, y, z, r, fill, lean=0.0):
    """An open sack of coarse cloth, slumped under its load, with its rim rolled down."""
    k, a0 = 12, rng.uniform(0, 6)
    rows = []
    for q, w in ((0, 0.86), (0.12, 1.06), (0.55, 1.12), (0.95, 0.98), (1.18, 0.86), (1.3, 0.98), (1.24, 1.06), (1.16, 1.0)):
        rows.append([V((x + lean * q + math.cos(a) * r * w * (1 + 0.07 * math.sin(3 * a + a0 + q)), y + math.sin(a) * r * w * (1 + 0.07 * math.cos(2 * a + a0)), z + r * q * (1 + 0.05 * math.sin(2 * a + a0)))) for a in [i * math.tau / k for i in range(k)]])
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in row] for row in rows]
    for a, b in zip(vs, vs[1:]):
        for i in range(k):
            bm.faces.new((a[i], a[(i + 1) % k], b[(i + 1) % k], b[i]))
    put('rope', bm)
    ball(fill, (x + lean * r * 1.2, y, z + r * 1.1), r * 0.88, (1, 1, 0.42), 2)


def shopsign(text, wide=3.5, y=-D - 0.88, z=Z2 + 0.27):
    """The name of a shop on a dark board, hung before the gallery and leaning towards whoever comes along the street."""
    t = move((0, y, z)) @ M.Rotation(0.12, 4, 'X')
    box('dark', (0, 0, 0), (wide, 0.08, 0.6), w=0.015, m=t)
    for s in (-1, 1):
        box('gold', (0, -0.02, s * 0.33), (wide + 0.16, 0.13, 0.08), w=0.015, m=t)
        box('gold', (s * (wide / 2 + 0.04), -0.02, 0), (0.08, 0.13, 0.72), w=0.015, m=t)
    glyph(text, 0.32, [t @ move((0, -0.05, 0)) @ UP], 2, wide - 0.3)


def hangsign(kind, paintit, x=-W + 0.55, y=-D - 1.02):
    """A board across the street at the corner post, read from both sides."""
    c = V((x, y, F + H1 - 0.55))
    tube('beam', [V((x, y + 0.42, F + H1 - 0.12)), V((x, y - 0.4, F + H1 - 0.12))], [0.03, 0.03], 5)
    for q in (-0.24, 0.24):
        tube('iron', [c + V((0, q, 0.28)), c + V((0, q, 0.45))], [0.012, 0.012], 3)
    box(kind, c, (0.06, 0.62, 0.56), w=0.02)
    paintit(c)


row = lambda extra: [('row_shell', M()), ('row_front', M()), ('row_back', M()), (extra, M())]
hut = lambda extra: [('hut_shell', M()), ('hut_front', M()), ('hut_back', M()), (extra, M())]

# Tea and wine: canisters, wine jars with red paper on their lids, bricks of tea.
counter()
for i, (x, y, z, h) in enumerate(shelves()):
    if i % 8 in (2, 5):
        for k in (-1, 0, 1):
            box(('ochre', 'red', 'cloth')[(i + k) % 3], (x + k * 0.21, y, z + 0.1), (0.17, 0.24, 0.2), w=0.005)
            box('paper', (x + k * 0.21, y - 0.125, z + 0.1), (0.1, 0.01, 0.12), w=0)
    else:
        for k in (-1, 1):
            jar(('teal', 'jar', 'white')[i % 3], x + k * 0.17, y, z, 0.13, 2.4 if i % 2 else 2.0, 'red')
for i in range(3):
    jar('jar', -2.85 + i * 0.5, -D - 0.44 + 0.1 * (i % 2), F, 0.23, 2.1, 'red')
jar('jar', -2.62, -D - 0.36, F + 0.46, 0.2, 2.0, 'red')
for i in range(5):
    jar('teal', 1.6 + i * 0.3, -D + 0.42, F + 0.98, 0.1, 1.5 if i % 2 else 1.1, None)
tube('teal', [V((2.98, -D + 0.45, F + 0.98 + q)) for q in (0, 0.06, 0.16, 0.22)], [0.1, 0.16, 0.13, 0.05], 10)
shopsign('TEA & WINE')
hangsign('dark', lambda c: [jar('gold', c.x + s * 0.045, c.y, c.z - 0.2, 0.15, 2.4) for s in (-1, 1)])
shape('in_tea', weight=1.0)
row_notes()
gather('shop_tea', row('in_tea'), far=0.13)

# Silk: bolts on the shelves, lengths of cloth over rods in the open front.
counter()
DYES = ('red', 'teal', 'ochre', 'plum', 'silk', 'cloth')
for i, (x, y, z, h) in enumerate(shelves(5, 6)):
    for k in range(5):
        tube(DYES[(i * 5 + k * 2) % 6], [V((x - 0.42 + k * 0.21, y - 0.2, z + 0.1)), V((x - 0.42 + k * 0.21, y + 0.18, z + 0.1))], [0.1, 0.1], 12)
for s in (-1, 1):
    for i in range(3):
        # A gap for whoever sells it.
        if s > 0 and i == 1:
            continue
        c = DYES[(i + (3 if s > 0 else 0)) % 6]
        x0 = s * (1.45 + i * 0.6)
        rows = [[V((x0 + (u - 0.5) * 0.5, -D - 0.06 - 0.05 * math.sin(u * 9 + i), F + 2.35 - v * (0.62 + 0.1 * i if s > 0 else 1.35 + 0.15 * (i % 2)))) for u in (0, 0.2, 0.4, 0.6, 0.8, 1)] for v in (0, 0.33, 0.66, 1)]
        lay(c, sheet('', rows)[1], -Y)
        lay(c, sheet('', [[p + Y * 0.012 for p in r] for r in rows])[1], Y)
    tube('beam', [V((s * 1.25, -D - 0.06, F + 2.36)), V((s * (W - 0.2), -D - 0.06, F + 2.36))], [0.025, 0.025], 5)
    for i in range(5):
        tube(DYES[(i + 1) % 6], [V((s * 1.5 + s * i * 0.36, -D + 0.18, F + 1.08)), V((s * 1.5 + s * i * 0.36, -D + 0.66, F + 1.08))], [0.09, 0.09], 12)
shopsign('SILK HOUSE')
hangsign('plum', lambda c: [ball('gold', c + V((s * 0.03, 0, 0)), 0.17, (0.25, 1, 1), 2) for s in (-1, 1)])
shape('in_silk', weight=1.0)
row_notes()
gather('shop_silk', row('in_silk'), far=0.13)

# Healer: a wall of little drawers, gourds and dried roots hanging, a mortar on the counter.
counter()
for i, (x, y, z, h) in enumerate(shelves(3, 5)):
    if i < 10:
        for a in range(4):
            for b in range(3):
                c = V((x - 0.45 + a * 0.3, y - 0.2, z + h * (b + 0.5) / 3))
                box('door', c, (0.27, 0.05, h / 3 - 0.03), w=0)
                ball('gold', c - Y * 0.04, 0.025, n=1)
    else:
        for k in range(3):
            jar(('white', 'teal', 'jar')[(i + k) % 3], x - 0.38 + k * 0.38, y, z, 0.14, 2.6, 'ochre')
for i in range(9):
    x = -2.9 + i * 0.72
    if abs(x) > 1.1:
        z = F + 2.28 - 0.12 * (i % 2)
        tube('rope', [V((x, -D + 0.15, F + H1 - 0.3)), V((x, -D + 0.15, z))], [0.01, 0.01], 3)
        ball('chrys' if i % 3 else 'leaf', (x, -D + 0.15, z - 0.1), 0.09, n=2)
        ball('chrys' if i % 3 else 'leaf', (x, -D + 0.15, z - 0.26), 0.13, n=2)
tube('stone', [V((2.0, -D + 0.42, F + 0.98 + q)) for q in (0, 0.05, 0.22, 0.24, 0.12)], [0.1, 0.12, 0.2, 0.17, 0.08], 11)
tube('board', [V((2.02, -D + 0.4, F + 1.12)), V((2.14, -D + 0.3, F + 1.42))], [0.035, 0.045], 6)
for i in range(4):
    box('paper', (-1.7 - i * 0.32, -D + 0.4, F + 1.02), (0.24, 0.2, 0.07), w=0.01)
    box('red', (-1.7 - i * 0.32, -D + 0.4, F + 1.06), (0.05, 0.21, 0.015), w=0)
shopsign('HEALING HERBS')
hangsign('cloth', lambda c: [(ball('gold', c + V((s * 0.03, 0, 0.08)), 0.1, (0.4, 1, 1), 2), ball('gold', c + V((s * 0.03, 0, -0.1)), 0.15, (0.4, 1, 1), 2)) for s in (-1, 1)])
shape('in_heal', weight=1.0)
row_notes()
gather('shop_heal', row('in_heal'), far=0.13)

# Grain and greens: open sacks, baskets out on the step, strings of garlic and chillies.
counter('board')
FILLS = ('white', 'chrys', 'chilli', 'leaf', 'ochre', 'jar')
for i, (x, y, z, h) in enumerate(shelves(3, 6)):
    if i < 6:
        sack(x, y - 0.02, z, 0.3, FILLS[i % 6])
    else:
        tube('straw', [V((x, y - 0.02, z + q)) for q in (0, 0.02, 0.24, 0.26)], [0.24, 0.28, 0.36, 0.31], 10)
        ball(FILLS[(i * 2 + 1) % 6], (x, y - 0.02, z + 0.22), 0.3, (1, 1, 0.5), 2)
for i, (x, y) in enumerate(((-3.0, -D - 0.38), (-2.35, -D - 0.44), (-1.7, -D - 0.38), (1.75, -D - 0.42), (2.4, -D - 0.38), (3.05, -D - 0.42))):
    sack(x, y, F, 0.27, FILLS[(i * 5 + 1) % 6], 0.04 * (-1) ** i)
for s in (-1, 1):
    for i in range(4):
        x = s * (1.55 + i * 0.5)
        fill = ('chilli', 'white', 'chrys', 'chilli')[i]
        for k in range(9):
            a = k * 2.4
            ball(fill, (x + math.cos(a) * 0.06, -D + 0.02 + math.sin(a) * 0.06, F + 2.42 - k * 0.075), 0.055, (1, 1, 1.4), 1)
    for k in range(3):
        sack(s * (1.55 + k * 0.66), -D + 0.42, F + 0.98, 0.17, FILLS[(k * 2 + (s > 0)) % 6])
shopsign('GRAIN & GREENS', **LOWSIGN)
hangsign('board', lambda c: [ball('gold', c + V((s * 0.03, (k - 1.5) * 0.12, 0.1 - 0.09 * abs(k - 1.5))), 0.07, (0.5, 1, 1.9), 1) for k in range(4) for s in (-1, 1)], -W + 0.3)
awning('teal', 'cloth')
shape('in_grain', weight=1.0)
hut_notes()
gather('shop_grain', hut('in_grain'), far=0.13)

# Swords and charms: blades on the wall, a rack of spears by the door, yellow slips of paper.
counter()
for i, (x, y, z, h) in enumerate(shelves(2, 4)):
    box('red', (x, y + 0.16, z + h / 2), (1.4, 0.03, h - 0.06), w=0)
    for k in range(3):
        zz = z + h * (0.24 + 0.26 * k)
        c = V((x, y - 0.02, zz))
        tube(('dark', 'teal', 'plum')[(i + k) % 3], [c - X * 0.52, c + X * 0.3], [0.032, 0.036], 6, 0.6)
        tube('gold', [c + X * 0.3, c + X * 0.35], [0.075, 0.075], 7)
        tube('dark', [c + X * 0.35, c + X * 0.56], [0.026, 0.026], 6)
        ball('gold', c + X * 0.58, 0.045, n=1)
for i in range(5):
    x = 1.55 + i * 0.36
    tube('beam', [V((x, -D - 0.5, F)), V((x, -D - 0.24, F + 2.05))], [0.022, 0.022], 5)
    spike('steel', V((x, -D - 0.24, F + 2.05)), V((x, -D - 0.19, F + 2.42)), 0.06, 4)
    ball('red', (x, -D - 0.25, F + 2.0), 0.06, (1, 1, 1.5), 1)
tube('beam', [V((1.4, -D - 0.33, F + 1.35)), V((3.2, -D - 0.33, F + 1.35))], [0.035, 0.035], 5)
for i in range(7):
    box('chrys', (-3.05 + i * 0.29, -D + 0.02, F + 2.1 - 0.05 * (i % 2)), (0.13, 0.012, 0.42), w=0)
    scroll('red', -3.05 + i * 0.29, -D + 0.01, F + 2.16 - 0.05 * (i % 2), 0.045, 1, thick=0.012, n=6)
for i in range(3):
    c = V((-1.75 - i * 0.5, -D + 0.42, F + 1.02))
    tube('dark', [c - Y * 0.24, c + Y * 0.24], [0.03, 0.03], 6)
    tube('gold', [c + Y * 0.02, c + Y * 0.06], [0.06, 0.06], 7)
shopsign('SWORDS & CHARMS')
hangsign('dark', lambda c: [(tube('steel', [c + V((s * 0.05, 0, 0.18)), c + V((s * 0.05, 0, -0.24))], [0.035, 0.01], 4, 0.4), box('gold', c + V((s * 0.05, 0, 0.12)), (0.03, 0.2, 0.04), w=0)) for s in (-1, 1)])
shape('in_arms', weight=1.0)
row_notes()
gather('shop_arms', row('in_arms'), far=0.13)

# Noodles and buns: a brick stove with an open pot and a tower of steamers, and two tables within.
lining(True)
box('brick', (2.25, -D + 0.5, F + 0.42), (1.9, 0.84, 0.84), w=0.02)
box('board', (2.25, -D + 0.5, F + 0.87), (2.0, 0.94, 0.07), w=0.01)
for i, x in enumerate((1.75, 2.72)):
    box('coal', (x, -D + 0.07, F + 0.3), (0.44, 0.04, 0.34), w=0)
    box(FIRE, (x, -D + 0.05, F + 0.22), (0.32, 0.02, 0.14), w=0)
    tube('iron', [V((x, -D + 0.5, F + 0.9 + q)) for q in (0, 0.03, 0.13, 0.14)], [0.24, 0.32, 0.37, 0.31], 14)
# The broth, and noodles turning in it.
plate('ochre', V((1.75, -D + 0.5, F + 1.0)), 0.325, Z, 16)
for i in range(16):
    a, r0 = i * 2.4, 0.05 + 0.23 * math.sqrt(i / 16)
    tube('white', [V((1.75 + math.cos(a + q * 0.55) * (r0 + 0.02 * math.sin(q * 2)), -D + 0.5 + math.sin(a + q * 0.55) * (r0 + 0.02 * math.sin(q * 2)), F + 1.004 + 0.008 * math.sin(q * 1.9 + i))) for q in range(6)], [0.009] * 6, 4)
for i in range(5):
    a = i * 1.3 + 0.4
    ball('leaf', (1.75 + math.cos(a) * 0.2, -D + 0.5 + math.sin(a) * 0.2, F + 1.008), 0.028, (1, 0.7, 0.25), 1)
for j in range(5):
    x = 2.72
    tube('cane', [V((x, -D + 0.5, F + 1.04 + j * 0.135 + q)) for q in (0, 0.0, 0.12, 0.12)], [0.24, 0.31, 0.31, 0.24], 18)
    for q0, q1 in ((0.0, 0.022), (0.09, 0.12)):
        tube('board', [V((x, -D + 0.5, F + 1.04 + j * 0.135 + q)) for q in (q0, q0, q1, q1)], [0.3, 0.322, 0.322, 0.3], 18)
for k in range(7):
    a = k * math.tau / 6
    ball('white', (2.72 + (math.cos(a) * 0.17 if k < 6 else 0), -D + 0.5 + (math.sin(a) * 0.17 if k < 6 else 0), F + 1.76), 0.085, (1, 1, 0.75), 2)
# Bowls ready to be filled.
for i in range(3):
    for j in range(3 - i):
        p = V((1.42 + j * 0.0, -D + 0.12 + 0.0 * i, F + 0.91 + (i * 3 + j) * 0.028))
        tube('white', [p + Z * q for q in (0, 0.02, 0.075, 0.08, 0.05)], [0.045, 0.055, 0.105, 0.095, 0.05], 10)


def table(x, y, z, k=1.0, bowls=3, kind='door'):
    """A square table with a bench on every side."""
    h = 0.78 * k
    box(kind, (x, y, z + h), (0.98 * k, 0.98 * k, 0.07), w=0.01)
    box(kind, (x, y, z + h - 0.09), (0.84 * k, 0.84 * k, 0.1), w=0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(kind, (x + sx * 0.4 * k, y + sy * 0.4 * k, z + h / 2 - 0.03), (0.08, 0.08, h - 0.06), w=0)
    for a in range(4):
        m = move((x, y, z)) @ turned(a * Q)
        box(kind, (0, -0.86 * k, 0.45 * k), (0.92 * k, 0.24, 0.055), w=0.01, m=m)
        for s in (-1, 1):
            box(kind, (s * 0.36 * k, -0.86 * k, 0.21 * k), (0.06, 0.2, 0.42 * k), w=0, m=m)
    for i in range(bowls):
        a = i * math.tau / bowls + 0.5
        p = V((x + math.cos(a) * 0.3 * k, y + math.sin(a) * 0.3 * k, z + h + 0.03))
        tube('white', [p + Z * q for q in (0, 0.02, 0.08, 0.085, 0.05)], [0.04, 0.05, 0.1, 0.09, 0.05], 9)
    tube('teal', [V((x, y, z + h + 0.03 + q)) for q in (0, 0.05, 0.13, 0.18)], [0.07, 0.11, 0.09, 0.03], 9)


for x in (-2.2, -0.4):
    table(x, -0.7, F, 0.9)
for i in range(4):
    box('chrys', (-3.0 + i * 0.5, 1.34, F + 2.05), (0.34, 0.02, 0.6), w=0)
    box('red', (-3.0 + i * 0.5, 1.33, F + 2.05), (0.05, 0.02, 0.46), w=0)
shopsign('NOODLES & BUNS', **LOWSIGN)
awning('red', 'cloth')
hangsign('red', lambda c: [(ball('white', c + V((s * 0.02, 0, 0.04)), 0.16, (0.4, 1, 0.75), 2), ball('gold', c + V((s * 0.08, 0, 0.1)), 0.035, n=1)) for s in (-1, 1)], -W + 0.3)
shape('in_noodle', weight=1.0)
hut_notes()
solid(-2.2, -0.7, 0.48, 0.48, F + 0.8)
solid(-0.4, -0.7, 0.48, 0.48, F + 0.8)
gather('shop_noodle', hut('in_noodle'), far=0.13)

# The inn ---------------------------------------------------------------------------------------------------------------------
# Three storeys of dark timber, each within the roof of the one below, with a gallery round the second. Half widths, depths, floors, heights.
P, IW, ID, IH = 0.36, 6.4, 4.3, 3.5
W2, D2, F2, H2_ = 5.5, 3.4, 5.2, 2.6
W3, D3, F3, H3 = 2.75, 2.1, 9.05, 2.2
BAYS = [1.7, 4.05, 6.4]


def beams(w, d, z, coat='beam'):
    """Tie beams under the eaves, the quarter at x, y > 0, with brackets on them."""
    for h, t in ((-0.16, 0.3), (-0.56, 0.18)):
        box(coat, (w / 2, d, z + h), (w + 0.2, 0.22, t), w=0)
        box(coat, (w, d / 2, z + h), (0.22, d + 0.2, t), w=0)
    box('trim', (w / 2, d + 0.115, z - 0.16), (w - 0.3, 0.02, 0.13), w=0)
    box('trim', (w + 0.115, d / 2, z - 0.16), (0.02, d - 0.3, 0.13), w=0)
    for i in range(round(w / 0.95)):
        dou(w * i / round(w / 0.95), d, z - 0.03, 0.62)
    for i in range(round(d / 0.95)):
        dou(w, d * i / round(d / 0.95), z - 0.03, 0.62, -Q)
    dou(w, d, z - 0.03, 0.68, -Q / 2)


def walls(w, d, z, h, xs, ys, low=0.3):
    """Lattice between posts on two sides of a storey."""
    for a, b in zip([0] + xs, xs):
        lattice(a + (0.08 if a else 0), b - 0.08, d, z + 0.03, h - 0.62, 3 if b - a > 1.6 else 2, low)
        box('post', (b, d, z + h / 2), (0.18, 0.2, h), w=0)
    for a, b in zip([0] + ys, ys):
        lattice(-b + 0.08, -a - (0.08 if a else 0), 0, z + 0.03, h - 0.62, 2, low, move((w, 0, 0)) @ turned(-Q))
        box('post', (w, b, z + h / 2), (0.2, 0.18, h), w=0)


box('stone', ((IW + 0.95) / 2, (ID + 0.95) / 2, 0.08), (IW + 0.95, ID + 0.95, 0.56), w=0)
box('white', ((IW + 1.0) / 2, ID + 0.97, P - 0.07), (IW + 1.0, 0.14, 0.14), w=0)
box('white', (IW + 0.97, (ID + 1.0) / 2, P - 0.07), (0.14, ID + 1.0, 0.14), w=0)
lay('floor', sheet('', [[V((x, y, P + 0.004)) for x in (0, IW + 0.92)] for y in (0, ID + 0.92)])[1], Z)
# Planks inside, stone out under the eaves.
for i in range(9):
    box('board', (IW / 2 - 0.05, 0.155 + i * 0.305, P + 0.006), (IW - 0.1, 0.29, 0.03), (1, 1), 0)
for x in BAYS:
    column(x, ID, P, IH, 0.16, 'post', False, 'stone')
column(IW, 1.45, P, IH, 0.16, 'post', False, 'stone')
for a, b in zip(BAYS, BAYS[1:]):
    lattice(a + 0.1, b - 0.1, 2.75, P + 0.03, IH - 0.72, 3, 0.3)
    box('post', (a, 2.75, P + IH / 2), (0.2, 0.22, IH), w=0)
box('wall', (IW - 0.1, 1.38, P + IH / 2), (0.18, 2.75, IH), w=0)
box('beam', (IW / 2, 2.75, P + IH - 0.6), (IW, 0.2, 0.22), w=0)
eye = lambda a, r=0.66: V((IW + 0.02, 1.42 + math.cos(a) * r, P + 1.75 + math.sin(a) * r))
plate(PANE, eye(0, 0), 0.66, X, 18)
tube('stone', [eye(k * math.tau / 18, 0.7) for k in range(19)], [0.075] * 19, 5, 1, None, X)
for k in range(4):
    a = k * Q / 2 + Q / 4
    tube('beam', [eye(a), eye(a + math.pi)], [0.028, 0.028], 4, 1, None, X)
    tube('beam', [eye(a * 2, 0.34), eye(a * 2 + Q, 0.34)], [0.024, 0.024], 4, 1, None, X)
box('stone', (IW + 0.01, 1.42, P + 0.3), (0.14, 2.7, 0.6), w=0)
box('ash', (IW + 0.002, 1.42, P + IH - 0.86), (0.02, 2.6, 0.3), w=0)
box('wall', (IW / 2, 2.75, P + IH - 0.26), (IW, 0.12, 0.5), w=0)
lay('board', sheet('', [[V((x, y, P + IH - 0.04)) for x in (0, IW)] for y in (0, ID)])[1], -Z)
for i in range(1, 9):
    box('beam', (IW * i / 8.5, ID / 2, P + IH - 0.1), (0.1, ID, 0.12), w=0)
beams(IW, ID, P + IH)
# Benches between the outer posts.
for a, b in zip(BAYS, BAYS[1:]):
    box('board', ((a + b) / 2, ID - 0.12, P + 0.46), (b - a - 0.3, 0.34, 0.06), w=0)
    for z, r in ((0.9, 0.05), (0.66, 0.03)):
        tube('beam', [V((a, ID + 0.08, P + z)), V((b, ID + 0.08, P + z))], [r, r], 4)
    for i in range(1, 7):
        tube('trim', [V((a + (b - a) * i / 7, ID, P + 0.48)), V((a + (b - a) * i / 7, ID + 0.08, P + 0.88))], [0.022, 0.022], 4)
roof(0, IW + 1.4, W2 + 0.05, ID + 1.4, P + IH + 0.3, 1.05, 0.55, False, run=ID + 1.4 - D2 - 0.05, wall=(IW, ID), beasts=(0.08, 0.2), sweep=2.3, **LOOK)
shape('inn_low', 'xy', weight=0.95)
# The second storey and its gallery.
box('board', ((W2 + 0.85) / 2, (D2 + 0.85) / 2, F2 - 0.07), (W2 + 0.85, D2 + 0.85, 0.14), w=0)
for h, r in ((0.95, 0.055), (0.76, 0.03), (0.16, 0.04)):
    tube('beam', [V((0, D2 + 0.78, F2 + h)), V((W2 + 0.78, D2 + 0.78, F2 + h)), V((W2 + 0.78, 0, F2 + h))], [r] * 3, 4, 1, None, Z)
for i in range(11):
    x = (W2 + 0.78) * i / 10
    box('beam', (x, D2 + 0.78, F2 + 0.5), (0.08, 0.08, 1.0), w=0)
    if i < 10:
        tube('trim', [V((x, D2 + 0.78, F2 + 0.2)), V((x + (W2 + 0.78) / 10, D2 + 0.78, F2 + 0.74))], [0.022, 0.022], 4)
        tube('trim', [V((x, D2 + 0.78, F2 + 0.74)), V((x + (W2 + 0.78) / 10, D2 + 0.78, F2 + 0.2))], [0.022, 0.022], 4)
for i in range(6):
    y = (D2 + 0.78) * i / 6
    box('beam', (W2 + 0.78, y, F2 + 0.5), (0.08, 0.08, 1.0), w=0)
    tube('trim', [V((W2 + 0.78, y, F2 + 0.2)), V((W2 + 0.78, y + (D2 + 0.78) / 6, F2 + 0.74))], [0.022, 0.022], 4)
    tube('trim', [V((W2 + 0.78, y, F2 + 0.74)), V((W2 + 0.78, y + (D2 + 0.78) / 6, F2 + 0.2))], [0.022, 0.022], 4)
walls(W2, D2, F2, H2_, [1.7, 3.6, W2], [1.5, D2])
beams(W2, D2, F2 + H2_)
roof(0, W2 + 1.5, W3 + 0.05, D2 + 1.5, F2 + H2_ + 0.28, 0.98, 0.55, False, run=D2 + 1.5 - D3 - 0.05, wall=(W2, D2), beasts=(0.1, 0.24), sweep=2.2, **LOOK)
shape('inn_mid', 'xy', weight=0.9)
# The look-out on top.
box('board', ((W3 + 0.3) / 2, (D3 + 0.3) / 2, F3 - 0.06), (W3 + 0.3, D3 + 0.3, 0.14), w=0)
walls(W3, D3, F3, H3, [0.95, W3], [D3], 0.34)
beams(W3, D3, F3 + H3)
roof(0, W3 + 1.4, W3 - 0.75, D3 + 1.4, F3 + H3 + 0.28, 2.3, 0.75, False, brk=0.5, wall=(W3, D3), beasts=(0.08, 0.2, 0.32), sweep=2.0, **LOOK)
shape('inn_top', 'xy', weight=0.9)
# Only at the front: steps, lanterns, open door leaves, tables and the innkeeper's counter in the light.
for i in range(3):
    box('white', (1.1, -ID - 1.1 - i * 0.32, P - 0.06 - i * 0.12 - 0.2), (2.2, 0.34, 0.4), w=0)
for x in BAYS:
    lantern(x, -ID - 0.55, P + IH - 0.86, 0.29)
lantern(W2 + 0.7, -D2 - 0.75, F2 + H2_ - 0.75, 0.27)
lattice(0, 0.8, 0, P + 0.03, IH - 0.72, 1, 0.3, move((1.62, -2.72, 0)) @ turned(Q * 0.9))
table(3.05, -3.62 + 0.05, P, 0.86, 4)
table(3.2, -0.6, P, 0.9, 3)
shape('inn_front', 'x', weight=1.0)
box('door', (0, 1.7, P + 0.55), (3.2, 0.6, 1.1), w=0.01)
box('board', (0, 1.7, P + 1.12), (3.4, 0.74, 0.07), w=0.01)
for i in range(9):
    jar(('jar', 'teal', 'white')[i % 3], -1.35 + i * 0.34, 1.7, P + 1.15, 0.13, 2.2, 'red' if i % 2 else None)
box('panel', (0, 2.7, P + 1.5), (3.6, 0.12, 3.0), w=0)
for i in range(7):
    for j in range(3):
        jar(('jar', 'jar', 'teal')[(i + j) % 3], -1.5 + i * 0.5, 2.45, P + 1.4 + j * 0.62, 0.15, 2.4, 'red')
for j in range(3):
    box('board', (0, 2.45, P + 1.38 + j * 0.62), (3.6, 0.4, 0.05), w=0)
# Boards close the middle of the back.
box('door', (0, 2.86, P + 1.4), (3.2, 0.1, 2.8), w=0)
shape('inn_heart', weight=0.9)


def bigsign(name, text, y, z, wide, tall, size, lean=0.12):
    t = move((0, y, z)) @ M.Rotation(lean, 4, 'X')
    box('dark', (0, 0, 0), (wide, 0.1, tall), w=0.02, m=t)
    for s in (-1, 1):
        box('gold', (0, -0.03, s * (tall / 2 + 0.05)), (wide + 0.3, 0.17, 0.13), w=0.02, m=t)
        box('gold', (s * (wide / 2 + 0.06), -0.03, 0), (0.13, 0.17, tall + 0.22), w=0.02, m=t)
        scroll('gold', s * (wide / 2 + 0.2), y - 0.05, z + tall / 2 + 0.05, 0.13, s, thick=0.04, n=8)
    glyph(text, size, [t @ move((0, -0.06, 0)) @ UP], 2, wide - 0.35)
    shape(name, weight=1.2)


bigsign('inn_jade', 'JADE HOLLOW INN', -D2 - 1.0, F2 - 0.2, 4.6, 0.72, 0.42)
bigsign('inn_cloud', 'HARBOUR LIGHTS INN', -D2 - 1.0, F2 - 0.2, 4.6, 0.72, 0.42)
for name in ('jade', 'cloud'):
    floor(0, 0, IW + 0.95, ID + 0.95, P)
    ramp(0, -ID - 1.42, 2.2, 0.55, -0.02, P)
    for s in (-1, 1):
        for q in (-1, 1):
            for x in BAYS:
                solid(s * x, q * ID, 0.21, 0, P + IH)
            solid(s * IW, q * 1.45, 0.21, 0, P + IH)
        solid(s * (IW - 0.1), 0, 0.14, 2.8, P + IH)
        for q in (-1, 1):
            solid(s * 4.05, q * 2.75, 2.35, 0.14, P + IH)
        solid(s * 3.05, -3.57, 0.42, 0.42, P + 0.8)
        solid(s * 3.2, -0.6, 0.44, 0.44, P + 0.8)
        lamp(s * 4.05, -ID - 0.5, P + IH - 1.0, 11)
    solid(0, 2.78, 1.75, 0.16, P + IH)
    solid(0, 1.7, 1.72, 0.36, P + 1.2)
    lamp(0, 0.2, P + 2.4, 12, 'room')
    lamp(0, -D2 - 1.2, F2 + 1.7, 11)
    floor(0, 0, W2 + 0.85, D2 + 0.85, F2)
    solid(0, 0, W2, D2, F2 + H2_ + 0.3, 0, F2)
    roofing(0, 0, IW + 1.4, ID + 1.4, P + IH + 0.42, 1.0, 1.4, ID + 1.35 - D2)
    roofing(0, 0, W2 + 1.5, D2 + 1.5, F2 + H2_ + 0.4, 0.95, W2 + 1.5 - W3, D2 + 1.45 - D3)
    roofing(0, 0, W3 + 1.4, D3 + 1.4, F3 + H3 + 0.4, 2.2, 3.0, D3 + 1.4)
    gather('inn_' + name + '_', [(n, M()) for n in ('inn_low', 'inn_mid', 'inn_top', 'inn_front', 'inn_heart', 'inn_' + name)], far=0.13)

# White houses ----------------------------------------------------------------------------------------------------------------
def white_house(name, W, D, F, H, rise, over, door, ups, downs, storeys):
    """A house with stepped gables in three shapes: shell (a quarter), front and back (halves). Gives the height of its eaves."""
    ev, ly = F + H, D + over
    box('stone', ((W + 0.12) / 2, (D + 0.12) / 2, F / 2 - 0.12), (W + 0.12, D + 0.12, F + 0.24), w=0)
    horse_head(W, steps_for(D, ly, ev, rise))
    saddle(0, W - 0.14, ly, ev, rise)
    ridge(0, W - 0.14, ev + rise)
    box('wall', (W / 2, D - 0.08, (F + ev) / 2 + 0.1), (W, 0.2, H + 0.2), w=0)
    box('stone', (W / 2, D - 0.05, F + 0.22), (W, 0.24, 0.6), w=0)
    for i in range(round(W / 0.8)):
        dou(W * i / round(W / 0.8), D - 0.06, ev - 0.05, 0.42)
    # Ink borders under the eaves, with a row of little scrolls.
    box('ash', (W / 2, D + 0.025, ev - 0.24), (W - 0.36, 0.02, 0.34), w=0)
    box('white', (W / 2, D + 0.035, ev - 0.24), (W - 0.42, 0.02, 0.24), w=0)
    for i in range(round(W / 0.4)):
        scroll('ash', 0.2 + (W - 0.4) * (i + 0.5) / round(W / 0.4), D + 0.045, ev - 0.24, 0.075, 1 if i % 2 else -1, thick=0.016, n=6)
    if storeys > 1:
        in_gable(W, D * 0.45, ev - 1.35, 0.66, 0.86)
        in_gable(W, D * 0.45, F + 1.75, 0.55, 0.55)
    else:
        in_gable(W, D * 0.42, F + 1.75, 0.6, 0.6)
    shape(name + '_shell', 'xy', weight=0.9)
    w, h = door
    for i in range(2):
        box('stone', (w / 2 + 0.3, -D - 0.22 - i * 0.3, F - 0.1 - i * F / 2), (w + 0.6, 0.32, F * 0.55), w=0.01)
    box('door', (w / 2, -D - 0.05, F + h / 2), (w, 0.1, h), w=0)
    box('coal', (0, -D - 0.105, F + h / 2), (0.02, 0.01, h), w=0)
    for i in range(4):
        for j in range(5):
            ball('gold', (w * (0.2 + i * 0.22), -D - 0.105, F + 0.3 + j * h / 5.4), 0.028, n=1)
    tube('gold', [V((0.12 + 0.07 * math.sin(k * 0.9), -D - 0.14, F + h * 0.5 - 0.07 * math.cos(k * 0.9))) for k in range(8)], [0.014] * 8, 4)
    box('stone', (w + 0.12, -D - 0.08, F + h / 2 + 0.05), (0.24, 0.3, h + 0.1), w=0.02)
    box('stone', ((w + 0.24) / 2, -D - 0.09, F + h + 0.13), (w + 0.3, 0.34, 0.26), w=0.02)
    box('ash', ((w + 0.1) / 2, -D - 0.05, F + h + 0.52), (w + 0.1, 0.14, 0.5), w=0)
    box('white', ((w - 0.08) / 2, -D - 0.09, F + h + 0.52), (w - 0.08, 0.1, 0.36), w=0)
    scroll('stone', 0.3, -D - 0.15, F + h + 0.52, 0.12, 1, thick=0.03, n=8, tail=0.2)
    coping((0, -D - 0.2), (w + 0.55, -D - 0.2), F + h + 0.84, 0.5, 0.32, 0.26, (0, 1))
    # Red paper on the door posts, and a lantern to each side.
    box('red', (w + 0.13, -D - 0.24, F + h * 0.58), (0.15, 0.015, h * 0.62), w=0)
    for k in range(5):
        ball('gold', (w + 0.13, -D - 0.25, F + h * 0.34 + k * h * 0.12), 0.034, (1, 0.3, 1), 1)
    lantern(w + 0.62, -D - 0.36, F + h * 0.86, 0.2)
    tube('beam', [V((w + 0.62, -D, F + h * 0.86 + 0.48)), V((w + 0.62, -D - 0.42, F + h * 0.86 + 0.5))], [0.028, 0.028], 5)
    for x, z in downs:
        window(x, -D + 0.02, z, 0.66, 0.66, -1)
    for x, z in ups:
        window(x, -D + 0.02, z, 0.78, 0.9, -1)
    shape(name + '_front', 'x', weight=1.0)
    window(W * 0.36, D - 0.02, F + 1.6, 0.6, 0.6, 1)
    if storeys > 1:
        window(W * 0.3, D - 0.02, ev - 1.35, 0.7, 0.8, 1)
        window(W * 0.72, D - 0.02, ev - 1.35, 0.7, 0.8, 1)
    shape(name + '_back', 'x', weight=0.7)
    return ev


def white_notes(W, D, F, ev, rise, over, door):
    solid(0, 0, W + 0.1, D + 0.1, ev + 0.9)
    ramp(0, -D - 0.36, door[0] + 0.6, 0.32, 0.0, F)
    roofing(0, 0, W, D + over, ev + 0.05, rise, 0.01, D + over)
    lamp(0, -D - 0.9, F + door[1] * 0.8, 8)


BIG = dict(W=4.8, D=3.6, F=0.42, H=5.35, rise=2.05, over=0.72, door=(0.95, 2.35))
LOW = dict(W=3.8, D=2.6, F=0.34, H=2.95, rise=1.6, over=0.7, door=(0.8, 2.1))
big_eaves = white_house('big', **BIG, ups=((0, 4.62), (2.0, 4.62), (3.7, 4.62)), downs=((3.0, 2.1),), storeys=2)
low_eaves = white_house('low', **LOW, ups=(), downs=((2.35, 1.85),), storeys=1)
big = lambda m=M(): [(n, m) for n in ('big_shell', 'big_front', 'big_back')]
low = lambda m=M(): [(n, m) for n in ('low_shell', 'low_front', 'low_back')]
pick = lambda q: (q['W'], q['D'], q['F'], q['F'] + q['H'], q['rise'], q['over'], q['door'])
white_notes(*pick(BIG))
gather('house1', big(), far=0.14)
white_notes(*pick(LOW))
gather('house2', low(), far=0.14)

# Garden walls ----------------------------------------------------------------------------------------------------------------
WH = 2.25


def wall_bit(x0, x1, win=()):
    box('wall', ((x0 + x1) / 2, 0, WH / 2), (x1 - x0, 0.26, WH), w=0)
    box('stone', ((x0 + x1) / 2, 0, 0.2), (x1 - x0 + 0.06, 0.36, 0.42), w=0)
    for s in (-1, 1):
        box('ash', ((x0 + x1) / 2, s * 0.135, WH - 0.2), (x1 - x0, 0.015, 0.16), w=0)
        for c in win:
            plate('coal', V((c, s * 0.137, 1.3)), 0.44, Y * s, 6)
            for k in range(6):
                a, b = polar(k * math.tau / 6, 0.45), polar((k + 1) * math.tau / 6, 0.45)
                tube('stone', [V((c + a.x, s * 0.15, 1.3 + a.y)), V((c + b.x, s * 0.15, 1.3 + b.y))], [0.05, 0.05], 5)
                tube('stone', [V((c, s * 0.145, 1.3)), V((c + a.x, s * 0.145, 1.3 + a.y))], [0.022, 0.022], 4)
                tube('stone', [V((c + a.x * 0.5, s * 0.145, 1.3 + a.y * 0.5)), V((c + b.x * 0.5, s * 0.145, 1.3 + b.y * 0.5))], [0.022, 0.022], 4)
    coping((x0, 0), (x1, 0), WH, 0.32, 0.22, 0.0, (0, 0))


wall_bit(-2.05, 2.05, (0,))
shape('wall_win', weight=0.8)
wall_bit(-2.05, 2.05)
shape('wall_plain', weight=0.7)
box('wall', (0, 0, WH / 2 + 0.2), (0.42, 0.42, WH + 0.4), w=0)
box('stone', (0, 0, 0.24), (0.52, 0.52, 0.5), w=0.02)
for s in (-1, 1):
    coping((-0.05 if s > 0 else -0.36, 0), (0.36 if s > 0 else 0.05, 0), WH + 0.4, 0.36, 0.26, 0.16, (s < 0, s > 0))
shape('wall_post', weight=0.8)
# A wall with a round gate to step through.
R = 1.3
hole = [V((math.sin(a) * R, 1.16 - math.cos(a) * R)) for a in [0.48 + k * (math.tau - 0.96) / 22 for k in range(23)]]
for s in (-1, 1):
    for q in (-1, 1):
        half = sorted((p for p in hole if p.x * q >= -1e-6), key=lambda p: p.y)
        n = len(half)
        rows = [[V((p.x, s * 0.15, max(0, p.y))) for p in half], [V((q * 2.4, s * 0.15, 2.75 * i / (n - 1))) for i in range(n)]]
        lay('wall', sheet('', rows)[1], Y * s)
    lay('wall', sheet('', [[V((x, s * 0.15, z)) for x in (-0.5, 0.5)] for z in (hole[11].y - 0.02, 2.75)])[1], Y * s)
    tube('stone', [V((p.x * 1.05, s * 0.16, 1.16 + (p.y - 1.16) * 1.05)) for p in hole], [0.12] * len(hole), 5, 1, None, Y)
for q in (-1, 1):
    box('wall', (q * 2.39, 0, 1.37), (0.04, 0.3, 2.74), w=0)
coping((-2.5, 0), (2.5, 0), 2.75, 0.4, 0.28, 0.24)
box('dark', (0, -0.2, 2.62), (1.5, 0.07, 0.34), w=0.01)
glyph('PEACE', 0.2, [move((0, -0.24, 2.62)) @ UP], 1, 1.2)
shape('wall_moon', weight=0.9)


def wall_notes(x=0.0, y=0.0, turn=0.0, half=2.05, high=WH + 0.2):
    solid(x, y, half, 0.18, high, turn)


wall_notes()
gather('wall', [('wall_win', M())], far=0.2)
wall_notes()
gather('wallplain', [('wall_plain', M())], far=0.2)
solid(0, 0, 0.26, 0.26, WH + 0.6)
gather('wallpost', [('wall_post', M())], far=0.25)
for q in (-1, 1):
    solid(q * 1.86, 0, 0.62, 0.2, 2.9)
gather('moongate', [('wall_moon', M())], far=0.2)

# The elder's house: a hall at the back, a wing on either side, and a wall with a round gate in front.
items = [(n, move((0, 5.4, 0))) for n in ('big_shell', 'big_front', 'big_back')]
noted(white_notes, *pick(BIG), y=5.4)
for s in (-1, 1):
    m = move((s * 6.9, -1.4, 0)) @ turned(-s * Q)
    items += low(m)
    noted(white_notes, *pick(LOW), x=s * 6.9, y=-1.4, turn=-s * Q)
    for i in range(2):
        items.append(('wall_win' if i else 'wall_plain', move((s * (4.35 + i * 4.0) - s * 0.0, -7.2, 0))))
        wall_notes(s * (4.35 + i * 4.0), -7.2)
    items.append(('wall_post', move((s * 10.45, -7.2, 0))))
    solid(s * 10.45, -7.2, 0.26, 0.26, WH + 0.6)
    items.append(('wall_plain', move((s * 10.45, -5.2 - 0.05, 0)) @ turned(Q)))
    wall_notes(s * 10.45, -5.25, Q)
    items.append(('wall_plain', move((s * 6.9, 5.4, 0))))
    wall_notes(s * 6.9, 5.4)
items.append(('wall_moon', move((0, -7.2, 0))))
for q in (-1, 1):
    solid(q * 1.86, -7.2, 0.62, 0.2, 2.9)
box('paving', (0, -2.4, -0.02), (8.6, 9.2, 0.16), w=0.02)
box('stone', (0, -2.4, -0.05), (9.0, 9.6, 0.16), w=0.02)
for s in (-1, 1):
    tube('jar', [V((s * 2.6, 0.2, 0.05 + q)) for q in (0, 0.06, 0.4, 0.62, 0.7, 0.7)], [0.36, 0.42, 0.56, 0.5, 0.56, 0.44], 14)
    for k in range(5):
        a = k * 1.3
        plate('leaf', V((s * 2.6 + math.cos(a) * 0.22, 0.2 + math.sin(a) * 0.22, 0.73 + 0.012 * k)), 0.16, Z, 9)
    ball('bloom', (s * 2.6 + 0.05, 0.2, 0.86), 0.11, (1, 1, 0.8), 1)
    for k in range(3):
        flowerpot(s * (1.7 + k * 0.62), 1.05, 0.05, 0.19, ('teal', 'jar', 'white')[k], ('bloom', 'chrys', 'chilli')[k])
    solid(s * 2.6, 0.2, 0.58, 0, 0.8)
shape('court_floor', weight=0.8)
floor(0, -2.4, 4.4, 4.7, 0.06)
gather('court', items + [('court_floor', M())], far=0.14)

# The gate at the head of the street ---------------------------------------------------------------------------------------------
# Four stone posts in a row, three little roofs, the name of the place between them.
GX, GH = [2.7, 5.0], [6.1, 4.7]


for x, h in zip(GX, GH):
    box('stone', (x, 0, h / 2), (0.46, 0.46, h), w=0.03)
    box('stone', (x, 0, 0.28), (0.86, 1.7, 0.56), (0.9, 0.92), 0.04)
    # Drum stones prop every post, before and behind.
    slab('stone', [(0.2, 0.5), (0.95, 0.5)] + [(0.62 + math.cos(a) * 0.42, 0.98 + math.sin(a) * 0.42) for a in [-0.75 + k * 2.6 / 11 for k in range(12)]] + [(0.42, 1.62), (0.2, 1.9)], x - 0.15, x + 0.15)
    for s in (-1, 1):
        plate('ash', V((x + s * 0.153, 0.62, 0.98)), 0.3, X * s, 14)
        plate('stone', V((x + s * 0.158, 0.62, 0.98)), 0.13, X * s, 9)
    for z in (1.9, h - 0.75):
        box('trim', (x, 0, z), (0.52, 0.52, 0.09), w=0.01)
for x0, x1, z in ((0, GX[0], 4.0), (0, GX[0], 5.35), (GX[0], GX[1], 3.1), (GX[0], GX[1], 4.05)):
    box('post', ((x0 + x1) / 2, 0, z), (x1 - x0, 0.32, 0.36), w=0.02)
    box('trim', ((x0 + x1) / 2, 0, z), (x1 - x0 - 0.5, 0.36, 0.2), w=0)
    box('teal', ((x0 + x1) / 2, 0, z), (x1 - x0 - 0.58, 0.39, 0.13), w=0)
for x0, x1, z0, z1 in ((GX[0], GX[1], 3.28, 3.87),):
    box('panel', ((x0 + x1) / 2, 0, (z0 + z1) / 2), (x1 - x0 - 0.46, 0.12, z1 - z0), w=0)
    for i in range(3):
        scroll('gold', x0 + 0.6 + i * 0.55, 0.075, (z0 + z1) / 2, 0.17, 1 if i % 2 else -1, thick=0.03, n=8)
box('panel', (GX[0] / 2, 0, 4.68), (GX[0], 0.1, 1.0), w=0)
for x in (0.0, 0.9, 1.8, 2.7):
    dou(x, 0.08, 5.52, 0.72)
for x in (3.3, 4.15, 5.0):
    dou(x, 0.08, 4.22, 0.62)
G = dict(step=0.3, colours=('beam', 'gold'), under='under', tiles=SLATE)
roof(0, GX[0] + 1.0, GX[0] + 0.25, 1.35, 5.95, 1.05, 0.7, False, brk=1.0, beasts=(0.12, 0.3), wall=(GX[0], 0.2), sweep=1.8, **G)
roof(GX[0] + 0.22, GX[1] + 0.95, GX[1] + 0.2, 1.15, 4.6, 0.85, 0.6, True, brk=1.0, beasts=(0.14,), wall=None, sweep=1.6, **G)
lantern(1.35, 0, 3.2, 0.3)
lantern(3.85, 0, 2.42, 0.24)
shape('arch', 'xy', weight=1.1)
for name, text in (('jade', 'JADE HOLLOW'), ('cloud', 'CLOUDHARBOUR')):
    for m in (M(), turned(math.pi)):
        box('dark', (0, -0.1, 4.68), (4.0, 0.1, 0.84), w=0.02, m=m)
        for s in (-1, 1):
            box('gold', (0, -0.13, 4.68 + s * 0.46), (4.3, 0.18, 0.12), w=0.02, m=m)
            box('gold', (s * 2.06, -0.13, 4.68), (0.12, 0.18, 1.0), w=0.02, m=m)
        glyph(text, 0.5, [m @ move((0, -0.16, 4.68)) @ UP], 3, 3.7)
    shape('arch_' + name, weight=1.4)
    for s in (-1, 1):
        for x, h in zip(GX, GH):
            solid(s * x, 0, 0.44, 0.88, h)
        lamp(s * 1.35, 0, 3.1, 10)
    gather('gate_' + name, [('arch', M()), ('arch_' + name, M())], far=0.18)

# Outdoors --------------------------------------------------------------------------------------------------------------------
# A fence of split bamboo, three metres.
for x in (-1.45, 0, 1.45):
    bamboo(V((x, 0, -0.2)), V((x, 0, 1.12)), 0.042)
for z in (0.32, 0.86):
    bamboo(V((-1.55, 0.03, z)), V((1.55, 0.03, z + 0.02)), 0.028)
for i in range(13):
    x = -1.42 + i * 0.237
    bamboo(V((x, -0.02, 0.02)), V((x + rng.uniform(-0.05, 0.05), -0.02, 0.92 + rng.uniform(-0.08, 0.14))), 0.02)
for x in (-1.45, 0, 1.45):
    for z in (0.33, 0.87):
        tube('rope', [V((x - 0.05, 0.02, z - 0.05)), V((x + 0.05, 0.05, z + 0.05))], [0.05, 0.05], 5)
solid(0, 0, 1.5, 0.08, 1.0)
shape('fence', far=0.3, weight=1.0)


def tray(c, r, fill, m=None):
    """A round bamboo tray, heaped with something that dries in the sun."""
    m = (m or M()) @ move(c)
    tube('straw', [V((0, 0, q)) for q in (0, 0.0, 0.07, 0.075, 0.03)], [r * 0.5, r * 0.94, r * 1.04, r * 0.97, r * 0.9], 16, 1, m)
    bm = bmesh.new()
    rings = [[bm.verts.new(m @ V((math.cos(a) * r * q, math.sin(a) * r * q, 0.04 + 0.075 * (1 - q * q) + rng.uniform(0, 0.028)))) for a in [k * math.tau / 14 for k in range(14)]] for q in (0.93, 0.7, 0.45, 0.2)]
    for a, b in zip(rings, rings[1:]):
        for k in range(14):
            bm.faces.new((a[k], a[(k + 1) % 14], b[(k + 1) % 14], b[k]))
    bm.faces.new(rings[-1])
    lay(fill, bm, Z)
    for k in range(16):
        a, q = k * 2.4, r * 0.82 * math.sqrt((k + 0.5) / 16)
        p = m @ V((math.cos(a) * q, math.sin(a) * q, 0.075 + 0.07 * (1 - (q / r) ** 2)))
        if fill == 'chilli':
            w = polar(a * 3.1, 0.07)
            tube(fill, [p - w, p + Z * 0.02, p + w * 0.9], [0.008, 0.02, 0.012], 4)
        else:
            ball(fill, p, 0.05 if fill == 'persimmon' else 0.034, (1, 1, 0.8), 1)


CROPS = ('chilli', 'chrys', 'persimmon', 'sprout', 'leaf', 'chilli', 'chrys', 'persimmon')
# Six trays on a low frame.
for x in (-1.6, 0, 1.6):
    for y in (-0.55, 0.55):
        bamboo(V((x, y, -0.1)), V((x, y, 0.74)), 0.035)
for y in (-0.55, 0.55):
    bamboo(V((-1.75, y, 0.72)), V((1.75, y, 0.72)), 0.034)
for i in range(6):
    bamboo(V((-1.6 + i * 0.64, -0.75, 0.77)), V((-1.6 + i * 0.64, 0.75, 0.77)), 0.022)
for i in range(6):
    tray((-1.1 + (i % 3) * 1.1, -0.52 + (i // 3) * 1.04, 0.79), 0.5, CROPS[i])
solid(0, 0, 1.7, 0.85, 0.95)
shape('trays', far=0.16, weight=1.0)
# A stand with three shelves, leaning back to the sun.
for x in (-1.25, 1.25):
    bamboo(V((x, -0.45, -0.1)), V((x, 0.18, 2.1)), 0.04)
    bamboo(V((x, 0.75, -0.1)), V((x, 0.16, 2.05)), 0.035)
for j in range(3):
    y, z = -0.33 + j * 0.19, 0.5 + j * 0.62
    m = move((0, y, z)) @ M.Rotation(0.42, 4, 'X')
    for q in (-0.36, 0.36):
        bamboo(m @ V((-1.4, q, -0.03)), m @ V((1.4, q, -0.03)), 0.026)
    for i in range(3 - (j == 2)):
        tray((-0.88 + i * 0.88 + (0.44 if j == 2 else 0), 0, 0), 0.41, CROPS[(j * 3 + i * 2 + 2) % 8], m)
solid(0, 0.15, 1.35, 0.6, 1.9)
shape('trayrack', far=0.16, weight=1.0)
# Corn, chillies and garlic hung up in bunches.
for x in (-1.5, 1.5):
    bamboo(V((x, -0.4, -0.1)), V((x, 0, 2.5)), 0.045)
    bamboo(V((x, 0.4, -0.1)), V((x, 0, 2.5)), 0.045)
for z in (2.42, 1.45):
    bamboo(V((-1.75, 0, z)), V((1.75, 0, z)), 0.04)
for j, z in enumerate((2.36, 1.4)):
    for i in range(8):
        x = -1.3 + i * 0.37
        fill = ('chrys', 'chilli', 'chrys', 'white', 'chrys', 'persimmon', 'chilli', 'chrys')[(i + j * 3) % 8]
        for k in range(8):
            a = k * 2.4
            c = V((x + math.cos(a) * 0.075, math.sin(a) * 0.075, z - 0.12 - k * 0.075))
            ball(fill, c, 0.052, (1, 1, 1.7 if fill in ('chrys', 'chilli') else 1), 1)
        tube('rope', [V((x, 0, z + 0.06)), V((x, 0, z - 0.7))], [0.012, 0.012], 3)
solid(0, 0, 1.55, 0.3, 2.4)
shape('corn', far=0.18, weight=0.9)


def leaf(p, way, long, wide, kind='leaf', rise=0.6, bend=0.7):
    """A leaf that rises from `p` and bows over, seen from both sides."""
    side = Z.cross(way).normalized()
    at = lambda t: p + way * long * t + Z * long * (rise * t - bend * t * t)
    rows = [[at(t) - side * wide * w, at(t) + Z * -0.12 * wide, at(t) + side * wide * w] for t, w in ((0, 0.12), (0.35, 0.46), (0.7, 0.4), (1, 0.03))]
    lay(kind, sheet('', rows)[1], Z)
    lay(kind, sheet('', [[q - Z * 0.006 for q in r] for r in rows])[1], -Z)


def bed(w, d, rows):
    """Earth heaped into ridges."""
    box('soil', (0, 0, 0.0), (w, d, 0.16), (0.98, 0.98), 0.02)
    r = d / rows * 0.37
    for j in range(rows):
        y = -d / 2 + d * (j + 0.5) / rows
        tube('soil', [V((-w / 2 + 0.1 + (w - 0.2) * i / 6, y + rng.uniform(-0.03, 0.03), 0.05 + rng.uniform(0, 0.03))) for i in range(7)], [r * rng.uniform(0.9, 1.05) for i in range(7)], 8, 0.42, None, Z)
    return 0.06 + r * 0.4


top = bed(4.4, 3.4, 4)
for j in range(4):
    for i in range(7):
        p = V((-1.92 + i * 0.64 + rng.uniform(-0.05, 0.05), -1.275 + j * 0.85, top))
        k = rng.uniform(0.95, 1.3)
        for q in range(7):
            leaf(p, polar(q * math.tau / 7 + i, 1).normalized(), 0.27 * k, 0.17 * k, 'leaf', 0.9, 0.75)
        ball('sprout', p + Z * 0.1 * k, 0.11 * k, (1, 1, 0.9), 2)
shape('veg1', far=0.2, weight=0.8)
top = bed(4.4, 3.4, 3)
for j in range(3):
    y = -1.13 + j * 1.13
    for i in range(6):
        x = -1.9 + i * 0.76
        for s in (-1, 1):
            bamboo(V((x, y + s * 0.3, 0.05)), V((x + 0.04, y - s * 0.05, 1.75)), 0.016, 'cane', 9)
        for k in range(9):
            t = rng.uniform(0.15, 1)
            s = 1 if k % 2 else -1
            p = V((x, y + s * 0.3 * (1 - t), top + 1.4 * t))
            leaf(p, polar(rng.uniform(0, 6.28), 1), 0.24, 0.17, 'leaf' if k % 3 else 'sprout', 0.2, 0.7)
            if k % 4 == 0:
                tube('sprout', [p, p - Z * 0.24], [0.012, 0.008], 4)
    bamboo(V((-2.05, y, 1.68)), V((2.05, y, 1.68)), 0.018, 'cane', 9)
solid(0, 0, 2.1, 1.6, 1.7)
shape('veg2', far=0.2, weight=0.8)
top = bed(4.4, 3.4, 2)
for i in range(8):
    p = V((-1.8 + i * 0.52, (-0.85, 0.85)[i % 2] + rng.uniform(-0.15, 0.15), top - 0.05))
    r = rng.uniform(0.2, 0.33)
    for k in range(7):
        a = k * math.tau / 7
        ball('persimmon', p + V((math.cos(a) * r * 0.42, math.sin(a) * r * 0.42, r * 0.62)), r * 0.68, (1, 1, 0.98), 2)
    tube('leaf', [p + Z * r * 1.15, p + V((0.03, 0, r * 1.7))], [0.035, 0.022], 5)
for i in range(46):
    y = rng.uniform(-1.5, 1.5)
    p = V((rng.uniform(-2.0, 2.0), y, 0.1 + (top - 0.1) * max(0, 1 - (abs(abs(y) - 0.85) / 0.62) ** 2) + rng.uniform(0, 0.06)))
    leaf(p, polar(rng.uniform(0, 6.28), 1), 0.36, 0.3, 'leaf' if i % 4 else 'sprout', 0.5, 0.6)
shape('veg3', far=0.2, weight=0.8)

# A stack of rice straw round its pole, and sheaves beside it.
tube('straw', [V((0, 0, z)) for z in (0, 0.3, 1.1, 1.8, 2.4, 2.9)], [1.05, 1.16, 1.2, 1.0, 0.55, 0.1], 14)
HAY = ((0.02, 1.36, 1.2), (0.42, 1.44, 1.22), (0.84, 1.44, 1.18), (1.26, 1.36, 1.02), (1.66, 1.16, 0.8), (2.04, 0.9, 0.52), (2.4, 0.6, 0.06))
for j, (z, r0, r1) in enumerate(HAY):
    n, high = 30 - j * 3, 0.62 if j < 6 else 0.66
    rows = [[], [], []]
    for k in range(n + 1):
        a = (k % n) * math.tau / n + j * 0.37
        q = rng.uniform(-0.04, 0.05) if k < n else 0
        long = (0.17 if k % 2 else -0.02) if k < n else -0.02
        rows[0].append(polar(a, r0 + 0.05 + (0.04 if k % 2 else -0.03), z - long + 0.0))
        rows[1].append(polar(a, (r0 + r1) / 2 + 0.05 + (0.025 if k % 2 else -0.02), z + high * 0.5))
        rows[2].append(polar(a, r1, z + high))
    lay('straw', sheet('', rows)[1], Z)
tube('beam', [V((0, 0, 2.7)), V((0.04, 0, 3.5))], [0.05, 0.035], 6)
for i, (x, y) in enumerate(((1.75, -0.5), (1.9, 0.25), (1.55, -1.15))):
    tube('straw', [V((x, y, z)) for z in (0, 0.45, 0.62, 1.05)], [0.3, 0.13, 0.12, 0.34], 9)
    tube('rope', [V((x, y, 0.5)), V((x, y, 0.58))], [0.14, 0.14], 8)
solid(0, 0, 1.3, 0, 2.6)
shape('hay', far=0.25, weight=0.8)

# The seat round the old tree, with incense burning before it.
for i in range(12):
    if i != 0:
        block('stone', 2.36, 3.14, math.pi / 12 - 0.002, -0.05, 0.47, turned(i * math.tau / 12))
        block('paving', 2.3, 3.22, math.pi / 12 - 0.003, 0.46, 0.54, turned(i * math.tau / 12), 0.012)
        solid(math.sin(i * math.tau / 12) * 2.75, -math.cos(i * math.tau / 12) * 2.75, 0.72, 0.44, 0.52, i * math.tau / 12)
tube('soil', [V((0, 0, q)) for q in (0, 0.2, 0.32)], [2.4, 2.35, 0.9], 24)
box('stone', (0, -2.9, 0.42), (1.1, 0.56, 0.84), w=0.03)
box('paving', (0, -2.9, 0.87), (1.24, 0.68, 0.09), w=0.02)
tube('bronze', [V((0, -2.9, 0.92 + q)) for q in (0, 0.05, 0.12, 0.26, 0.28, 0.2)], [0.1, 0.1, 0.2, 0.24, 0.2, 0.18], 14)
for s in (-1, 1):
    ball('bronze', (s * 0.26, -2.9, 1.17), 0.045, n=1)
    tube('white', [V((s * 0.42, -2.92, 0.92)), V((s * 0.42, -2.92, 1.1))], [0.035, 0.033], 7)
    ball('lit #ffb45c', (s * 0.42, -2.92, 1.14), 0.028, (1, 1, 1.7), 1)
for k in range(5):
    p = V((-0.08 + k * 0.04, -2.9 + 0.03 * (k % 2), 1.12))
    tube('red', [p, p + Z * 0.24], [0.006, 0.006], 3)
    ball(FIRE, p + Z * 0.25, 0.012, n=1)
solid(0, -2.9, 0.62, 0.34, 1.0)
lamp(0, -2.9, 1.3, 4)
shape('treering', far=0.3, weight=1.0)

# The notice board.
for s in (-1, 1):
    box('post', (s * 1.25, 0, 1.15), (0.14, 0.14, 2.3), w=0.01)
    box('stone', (s * 1.25, 0, 0.12), (0.34, 0.34, 0.3), w=0.02)
box('board', (0, 0, 1.3), (2.4, 0.07, 1.25), w=0)
for z in (0.64, 1.96):
    box('post', (0, 0, z), (2.5, 0.13, 0.12), w=0.01)
for i, (x, z, w, h, c) in enumerate(((-0.82, 1.42, 0.5, 0.72, 'paper'), (-0.2, 1.5, 0.46, 0.58, 'cloth'), (0.36, 1.36, 0.5, 0.8, 'paper'), (0.9, 1.52, 0.4, 0.5, 'chrys'), (-0.25, 0.94, 0.4, 0.3, 'paper'), (0.92, 0.98, 0.36, 0.34, 'cloth'))):
    m = move((x, -0.05, z)) @ M.Rotation(rng.uniform(-0.07, 0.07), 4, 'Y')
    box(c, (0, 0, 0), (w, 0.012, h), w=0, m=m)
    for k in range(int(h / 0.1) - 2):
        box('coal', (rng.uniform(-0.03, 0.0), -0.008, h / 2 - 0.2 - k * 0.09), (w * rng.uniform(0.5, 0.78), 0.004, 0.022), w=0, m=m)
    box('red', (0, -0.008, h / 2 - 0.09), (w * 0.4, 0.004, 0.06), w=0, m=m)
box('dark', (0, -0.09, 2.13), (1.3, 0.06, 0.26), w=0.01)
glyph('NOTICES', 0.16, [move((0, -0.125, 2.13)) @ UP], 1, 1.1)
coping((-1.6, 0), (1.6, 0), 2.32, 0.5, 0.36, 0.22)
solid(0, 0, 1.35, 0.14, 2.2)
shape('notice', far=0.2, weight=1.1)

# Umbrellas of oiled paper, wide enough for a table.
for n, (c, c2) in enumerate((('red', 'cloth'), ('ochre', 'red'), ('teal', 'cloth'))):
    k = 18
    apex, rim = 2.92, 2.3
    prof = ((0.03, apex), (0.42, apex - 0.1), (0.9, apex - 0.28), (1.3, apex - 0.47), (1.62, rim))
    for (r0, z0), (r1, z1), coat in zip(prof, prof[1:], (c, c, c2, c)):
        ring_ = lambda r, z, i: V((math.cos(i * math.tau / k) * r, math.sin(i * math.tau / k) * r, z))
        rows = [[ring_(r, z, i) for i in range(k + 1)] for r, z in ((r0, z0), (r1, z1))]
        lay(coat, sheet('', rows)[1], Z)
        lay(coat, sheet('', [[p - Z * 0.015 for p in r] for r in rows])[1], -Z)
    for i in range(k):
        a = i * math.tau / k
        tube('cane', [polar(a, 0.05, apex - 0.05), polar(a, 0.9, apex - 0.31), polar(a, 1.6, rim - 0.02)], [0.013, 0.013, 0.009], 3)
        if i % 2:
            tube('cane', [polar(a, 0.04, apex - 0.75), polar(a, 0.72, apex - 0.24)], [0.011, 0.011], 3)
    bamboo(V((0, 0, 0)), V((0, 0, apex + 0.14)), 0.035)
    box('stone', (0, 0, 0.08), (0.44, 0.44, 0.2), w=0.03)
    solid(0, 0, 0.16, 0, 2.2)
    shape(f'umbrella{n + 1}', far=0.25, weight=0.9)

table(0, 0, 0, 1.0, 4)
solid(0, 0, 0.5, 0.5, 0.8)
shape('teatable', far=0.2, weight=1.1)

# Market stalls: a counter under striped cloth, and what is sold on it.
def stall(c1, c2, skirt):
    for s in (-1, 1):
        bamboo(V((s * 1.3, -0.95, 0)), V((s * 1.3, -0.95, 2.3)), 0.035)
        bamboo(V((s * 1.3, 0.8, 0)), V((s * 1.3, 0.8, 2.78)), 0.038)
        bamboo(V((s * 1.3, -1.35, 2.2)), V((s * 1.3, 0.95, 2.8)), 0.026, 'cane', 0.6)
    bamboo(V((-1.45, -1.3, 2.24)), V((1.45, -1.3, 2.24)), 0.024, 'cane', 0.6)
    bamboo(V((-1.45, 0.8, 2.8)), V((1.45, 0.8, 2.8)), 0.026, 'cane', 0.6)
    stripes(c1, c2, 1.5, 0.95, 2.86, -1.42, 2.26, 8, 0.07)
    box('board', (0, -0.42, 0.84), (2.5, 1.0, 0.06), w=0.01)
    for x in (-1.1, 1.1):
        for y in (-0.82, 0.0):
            box('beam', (x, y, 0.41), (0.09, 0.09, 0.82), w=0)
    folds = [[V((-1.25 + 2.5 * i / 20, -0.93 - 0.03 * (i % 2), z)) for i in range(21)] for z in (0.83, 0.12)]
    lay(skirt, sheet('', folds)[1], -Y)
    box('board', (0, 0.62, 0.5), (1.9, 0.3, 0.06), w=0.01)
    solid(0, -0.42, 1.3, 0.55, 1.0)


def crate(x, y, z, fill, r=0.075, w=0.56, d=0.42, lean=0.3):
    """A shallow crate tilted towards the buyer, heaped with fruit."""
    m = move((x, y, z)) @ M.Rotation(lean, 4, 'X')
    box('board', (0, 0, 0.02), (w, d, 0.03), w=0, m=m)
    for s in (-1, 1):
        box('board', (s * w / 2, 0, 0.07), (0.03, d, 0.13), w=0, m=m)
        box('board', (0, s * d / 2, 0.07), (w, 0.03, 0.13), w=0, m=m)
    nx, ny = int((w - 0.04) / (r * 1.9)), int((d - 0.04) / (r * 1.9))
    for i in range(nx):
        for j in range(ny):
            q = r * rng.uniform(0.88, 1.06)
            c = V((-w / 2 + w * (i + 0.5) / nx + rng.uniform(-0.01, 0.01), -d / 2 + d * (j + 0.5) / ny + rng.uniform(-0.01, 0.01), 0.1 + r * 0.4 + 0.02 * ((i + j) % 2)))
            ball(fill, c, q, (1, 1, 0.9), 3, m)
            t = rng.uniform(0, 6.3)
            tube('beam', [m @ (c + Z * q * 0.8), m @ (c + V((math.cos(t) * 0.012, math.sin(t) * 0.012, q * 1.18)))], [0.007, 0.005], 3)


stall('persimmon', 'cloth', 'teal')
for i, f in enumerate(('persimmon', 'chilli', 'sprout', 'chrys')):
    crate(-0.92 + i * 0.61, -0.62, 0.92, f)
    crate(-0.92 + i * 0.61, -0.18, 1.08, ('sprout', 'chrys', 'persimmon', 'chilli')[i])
for i, (x, y) in enumerate(((-1.75, -0.7), (-1.72, -0.05), (1.75, -0.6))):
    tube('straw', [V((x, y, q)) for q in (0, 0.0, 0.34, 0.36)], [0.2, 0.25, 0.34, 0.29], 11)
    for k in range(9):
        a, q = k * 2.4, 0.22 * math.sqrt((k + 0.5) / 9)
        ball(('sprout', 'persimmon', 'chrys')[i], (x + math.cos(a) * q, y + math.sin(a) * q, 0.36 + 0.05 * (1 - q / 0.22)), 0.095, n=3)
shape('stall_fruit', far=0.14, weight=1.0)


def fish(p, way, long, kind, up=Z):
    """A fish laid out for sale."""
    s = up.cross(way).normalized()
    tube(kind, [p + way * long * t for t in (0, 0.12, 0.35, 0.62, 0.84)], [long * q for q in (0.03, 0.085, 0.125, 0.08, 0.025)], 7, 0.62, None, up)
    for q in (-1, 1):
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(p + way * long * a + s * long * b * q + up * 0.004 * q) for a, b in ((0.82, 0.0), (1.0, 0.13), (0.95, 0.0))])
        lay(kind, bm, up)


stall('teal', 'cloth', 'ochre')
for i in range(4):
    x = -0.93 + i * 0.62
    tube('board', [V((x, -0.45, 0.87 + q)) for q in (0, 0.0, 0.12, 0.12, 0.05)], [0.24, 0.27, 0.3, 0.27, 0.25], 14)
    for k in range(4):
        fish(V((x - 0.24, -0.6 + k * 0.1, 0.97 + 0.015 * (k % 2))), V((1, 0.12 * (-1) ** k, 0.04)).normalized(), 0.46, ('steel', 'persimmon', 'steel', 'ochre')[(i + k // 2) % 4])
for i in range(9):
    p = V((-1.15 + i * 0.29, -1.24, 2.12))
    tube('rope', [p + Z * 0.1, p], [0.008, 0.008], 3)
    fish(p, V((0.05, 0, -1)), 0.42, 'ochre' if i % 3 else 'steel', Y)
for x in (-1.75, 1.78):
    tube('board', [V((x, -0.4, q)) for q in (0, 0.0, 0.46, 0.46, 0.38)], [0.28, 0.32, 0.38, 0.34, 0.33], 14)
    tube('teal', [V((x, -0.4, 0.36)), V((x, -0.4, 0.4))], [0.33, 0.33], 14)
    for q in (0, 1):
        fish(V((x - 0.2, -0.5 + q * 0.16, 0.415)), V((1, 0.3 - q * 0.5, 0)).normalized(), 0.4, ('persimmon', 'white')[q])
shape('stall_fish', far=0.14, weight=1.0)
# Lanterns of every shape, lit at dusk.
stall('plum', 'silk', 'red')
GLOW = ('lit #ffb45c', 'lit #ff481c', 'lit #ffd88a', 'lit #ff8a3c')
for j, (y, z) in enumerate(((-1.24, 1.92), (-0.9, 2.12), (0.2, 2.3))):
    for i in range(5 + j % 2):
        x = -1.1 + i * 2.2 / (4 + j % 2)
        c, r = GLOW[(i + j * 2) % 4], 0.13 if j < 2 else 0.17
        tube('beam', [V((x, y, z + r * 1.62)), V((x, y, z + r))], [0.01, 0.01], 3)
        if (i + j) % 3 == 0:
            tube(c, [V((x, y, z - r * 1.5)), V((x, y, z + r * 1.4))], [r * 0.72, r * 0.72], 6)
        else:
            ball(c, (x, y, z), r, (1, 1, 1.15 if (i + j) % 3 == 1 else 0.8), 2)
        for s in (-1, 1):
            q = 1.5 if (i + j) % 3 == 0 else 1.1 if (i + j) % 3 == 1 else 0.78
            tube('gold', [V((x, y, z + s * r * q)), V((x, y, z + s * r * (q + 0.16)))], [r * 0.6, r * 0.5], 7)
        tube('red', [V((x, y, z - r * 1.6)), V((x, y, z - r * 2.7))], [r * 0.16, r * 0.05], 4)
for i in range(5):
    x = -0.95 + i * 0.47
    # Lotus lights to set on the water.
    for k in range(8):
        a = k * math.tau / 8
        spike('bloom', V((x + math.cos(a) * 0.05, -0.6 + math.sin(a) * 0.05, 0.9)), V((x + math.cos(a) * 0.19, -0.6 + math.sin(a) * 0.19, 1.02)), 0.055, 4)
    ball('lit #ffd88a', (x, -0.6, 0.98), 0.05, (1, 1, 1.3), 1)
    ball(GLOW[i % 4], (x, -0.12, 1.02), 0.15, (1, 1, 0.85), 2)
lamp(0, -0.9, 1.9, 9)
shape('stall_light', far=0.16, weight=1.0)
# Toys: paper fans, kites, painted masks and windmills on sticks.
stall('ochre', 'cloth', 'plum')
for i in range(6):
    x = -1.05 + i * 0.42
    c = ('cloth', 'teal', 'bloom', 'ochre', 'cloth', 'plum')[i]
    m = move((x, -0.35, 1.18)) @ M.Rotation(-0.3, 4, 'X')
    tube('cane', [m @ V((0, 0, -0.32)), m @ V((0, 0, -0.1))], [0.014, 0.014], 4)
    for s in (-1, 1):
        plate(c, m @ V((0, 0.006 * s, 0.05)), 0.17, (m.to_3x3() @ Y) * s, 16)
    tube('trim', [m @ V((math.sin(k * math.tau / 16) * 0.172, 0, 0.05 + math.cos(k * math.tau / 16) * 0.172)) for k in range(17)], [0.012] * 17, 4)
    ball('red', m @ V((0.03, -0.01, 0.07)), 0.045, (1, 0.2, 1), 1)
for i, (x, z, c, c2) in enumerate(((-1.0, 1.72, 'red', 'gold'), (0.0, 1.8, 'teal', 'cloth'), (1.0, 1.72, 'ochre', 'red'))):
    # A swallow kite with a split tail. The middle one hangs behind the seller.
    y = 0.74 if i == 1 else -1.3
    z += 0.5 if i == 1 else 0
    for s in (-1, 1):
        for q in (-1, 1):
            bm = bmesh.new()
            bm.faces.new([bm.verts.new(V((x + s * a, y + 0.004 * q, z + b))) for a, b in ((0, 0.16), (0.34, 0.2), (0.4, 0.06), (0.1, 0.0), (0.0, -0.02))])
            lay(c, bm, Y * q)
            bm = bmesh.new()
            bm.faces.new([bm.verts.new(V((x + s * a, y + 0.004 * q, z + b))) for a, b in ((0.0, -0.02), (0.1, 0.0), (0.24, -0.36), (0.1, -0.3))])
            lay(c2, bm, Y * q)
    ball(c2, (x, y - 0.01, z + 0.12), 0.06, (1, 0.3, 1.2), 2)
for i in range(4):
    x = -0.9 + i * 0.6
    ball(('white', 'red', 'gold', 'teal')[i], (x, -0.72, 0.95), 0.13, (0.8, 0.5, 1), 2)
    for s in (-1, 1):
        ball('coal', (x + s * 0.045, -0.785, 0.98), 0.02, (1.4, 0.5, 0.7), 1)
    ball('chilli' if i != 1 else 'gold', (x, -0.785, 0.9), 0.02, (1.6, 0.5, 0.6), 1)
for i, (x, top) in enumerate(((-1.16, 1.86), (-0.92, 1.56), (-0.66, 1.74), (-0.44, 1.38), (0.42, 1.4), (0.64, 1.78), (0.9, 1.54), (1.14, 1.84))):
    # They leave the seller's face free.
    tube('cane', [V((x, 0.1, 0.86)), V((x + 0.04, 0.12, top))], [0.01, 0.01], 3)
    for k in range(4):
        a = k * Q + i
        d, n = V((math.cos(a), 0, math.sin(a))), V((-math.sin(a), 0, math.cos(a)))
        c = V((x + 0.04, 0.08, top))
        for q in (-1, 1):
            bm = bmesh.new()
            bm.faces.new([bm.verts.new(c + Y * 0.004 * q + v) for v in (V((0, 0, 0)), d * 0.15, d * 0.1 + n * 0.09)])
            lay(('red', 'chrys', 'teal', 'bloom')[(k + i) % 4], bm, Y * q)
shape('stall_toys', far=0.16, weight=1.0)
# A pole of candied haws, carried from fair to fair.
bamboo(V((0, 0, 0)), V((0, 0, 1.75)), 0.028)
tube('straw', [V((0, 0, z)) for z in (1.2, 1.24, 1.8, 1.86)], [0.1, 0.15, 0.16, 0.09], 11)
for i in range(20):
    a, z = i * 2.4, 1.28 + (i % 10) * 0.055
    w = (polar(a, 0.8) + Z * 0.62).normalized()
    p = polar(a, 0.13, z)
    tube('cane', [p, p + w * 0.46], [0.006, 0.006], 3)
    for k in range(5):
        ball('chilli', p + w * (0.13 + k * 0.07), 0.037, n=1)
solid(0, 0, 0.14, 0, 1.8)
shape('candy', far=0.2, weight=1.1)

# A sedan chair, set down on its feet.
for sx in (-1, 1):
    for sy in (-1, 1):
        box('door', (sx * 0.46, sy * 0.52, 1.0), (0.08, 0.08, 1.9), w=0.01)
    bamboo(V((sx * 0.56, -2.3, 0.82)), V((sx * 0.56, 2.3, 0.82)), 0.045)
box('door', (0, 0, 0.3), (0.98, 1.1, 0.42), w=0.01)
box('trim', (0, -0.56, 0.3), (0.8, 0.02, 0.28), w=0)
for s in (-1, 1):
    box('plum', (s * 0.46, 0, 1.2), (0.03, 0.98, 1.36), w=0)
    box('trim', (s * 0.48, 0, 1.36), (0.02, 0.6, 0.5), w=0)
    box('cloth', (s * 0.485, 0, 1.36), (0.02, 0.5, 0.4), w=0)
box('plum', (0, 0.52, 1.2), (0.86, 0.03, 1.36), w=0)
for i in range(6):
    x = -0.36 + i * 0.145
    lay('plum' if i % 2 else 'red', sheet('', [[V((x + u * 0.145, -0.53 - 0.035 * math.sin(u * math.pi), z)) for u in (0, 0.5, 1)] for z in (0.55, 1.82)])[1], -Y)
for q, (r, z) in enumerate(((0.8, 1.93), (0.55, 2.12), (0.12, 2.42))):
    if q:
        r0, z0 = ((0.8, 1.93), (0.55, 2.12), (0.12, 2.42))[q - 1]
        for a in range(4):
            m = turned(a * Q)
            lay('plum', sheet('', [[m @ V((s * r0, -r0, z0)) for s in (-1, 1)], [m @ V((s * r, -r, z)) for s in (-1, 1)]])[1], Z)
            tube('gold', [m @ V((r0, -r0, z0 + 0.01)), m @ V((r, -r, z + 0.01))], [0.03, 0.025], 5)
for a in range(4):
    m = turned(a * Q)
    tube('gold', [m @ V((-0.8, -0.8, 1.93)), m @ V((0.8, -0.8, 1.93))], [0.03, 0.03], 5)
    for i in range(9):
        ball('silk', m @ V((-0.72 + i * 0.18, -0.8, 1.85)), 0.03, (1, 1, 2), 1)
tube('gold', [V((0, 0, 2.4 + q)) for q in (0, 0.06, 0.14, 0.2, 0.32)], [0.12, 0.16, 0.06, 0.09, 0.01], 9)
solid(0, 0, 0.62, 0.66, 2.2)
shape('sedan', far=0.25, weight=1.1)

# A cart with its load, resting on its shafts.
tilt = M.Rotation(0.1, 4, 'X')
for s in (-1, 1):
    bamboo(tilt @ V((s * 0.42, -2.5, 0.62)), tilt @ V((s * 0.42, 1.1, 0.62)), 0.045, 'beam', 9)
    c = V((s * 0.72, 0.3, 0.58))
    tube('beam', [c + V((0, math.cos(k * math.tau / 20) * 0.52, math.sin(k * math.tau / 20) * 0.52)) for k in range(21)], [0.055] * 21, 5, 1.2, None, X)
    tube('iron', [c + V((0, math.cos(k * math.tau / 20) * 0.565, math.sin(k * math.tau / 20) * 0.565)) for k in range(21)], [0.022] * 21, 4, 2.2, None, X)
    for k in range(10):
        a = k * math.tau / 10
        tube('beam', [c, c + V((0, math.cos(a) * 0.5, math.sin(a) * 0.5))], [0.028, 0.022], 4)
    tube('beam', [c - X * 0.1, c + X * 0.1], [0.1, 0.1], 8)
tube('iron', [V((-0.8, 0.3, 0.58)), V((0.8, 0.3, 0.58))], [0.035, 0.035], 5)
box('board', (0, 0.0, 0.68), (1.05, 2.0, 0.07), w=0.01, m=tilt)
for s in (-1, 1):
    box('board', (s * 0.52, 0.0, 0.86), (0.05, 2.0, 0.34), w=0.01, m=tilt)
box('board', (0, 1.0, 0.86), (1.05, 0.05, 0.34), w=0.01, m=tilt)
for i, (x, y, f) in enumerate(((-0.24, 0.6, 'chrys'), (0.25, 0.55, 'leaf'), (-0.22, 0.02, 'chilli'), (0.26, -0.05, 'white'))):
    sack(x, y, 0.74, 0.23, f)
for i in range(6):
    ball('persimmon', (-0.3 + (i % 3) * 0.28, -0.66 + (i // 3) * 0.26 - 0.05, 0.86 + 0.02 * i), 0.13, (1, 1, 0.8), 3)
bamboo(V((-0.36, -1.9, 0.0)), V((-0.4, -1.75, 0.5)), 0.03, 'beam', 9)
solid(0, 0.1, 0.8, 1.15, 1.2)
shape('cart', far=0.2, weight=0.9)

# The week's washing on a pole.
for x in (-1.7, 1.7):
    bamboo(V((x, 0, -0.2)), V((x, 0, 2.0)), 0.036)
    bamboo(V((x, -0.02, 1.7)), V((x + 0.14, -0.02, 2.12)), 0.02, 'cane', 9)
bamboo(V((-1.95, 0, 1.96)), V((1.95, 0, 1.98)), 0.028)
for i, (x, c, w, h) in enumerate(((-1.25, 'teal', 0.62, 1.05), (-0.42, 'cloth', 0.5, 0.8), (0.3, 'ochre', 0.6, 1.1), (1.12, 'plum', 0.56, 0.95))):
    fold = lambda u, v: 0.03 * math.sin(u * 11 + i) * (0.3 + v)
    body = [[V((x + (u - 0.5) * w * (0.86 + 0.25 * v), fold(u, v), 1.96 - v * h)) for u in (0, 0.2, 0.4, 0.6, 0.8, 1)] for v in (0, 0.3, 0.65, 1)]
    arms = [[V((x + (u - 0.5) * w * 2.1, fold(u, 0) + 0.004, 1.95 - v)) for u in (0, 0.25, 0.5, 0.75, 1)] for v in (0, 0.3)]
    for rows in ((body, arms) if i != 1 else (body,)):
        lay(c, sheet('', rows)[1], -Y)
        lay(c, sheet('', [[p + Y * 0.014 for p in r] for r in rows])[1], Y)
shape('washing', far=0.3, weight=0.8)

# A pole of bamboo with an arm at the top, for a banner to hang from.
box('stone', (0, 0, 0.1), (0.4, 0.4, 0.3), w=0.03)
bamboo(V((0, 0, 0.1)), V((0.03, 0, 4.3)), 0.045)
bamboo(V((-0.16, 0, 4.02)), V((0.86, 0, 4.06)), 0.024, 'cane', 0.3)
ball('gold', (0.03, 0, 4.36), 0.07, n=1)
tube('red', [V((0.03, 0, 3.86)), V((0.03, 0, 3.96))], [0.06, 0.06], 7)
solid(0, 0, 0.18, 0, 3)
shape('flagpole', far=0.4, weight=1.0)

image = bpy.data.images.new('street', SIZE, SIZE)
wood = dict(edge=0.65, tone=0.14)
slate = ('#2c3338', '#40494f', '#84908f', '#171c1f')
MATS = {
    'white': paint(image, 'white', '#cfcfc6', '#e8e6dc', '#fbf9f0', '#8d9088', moss=0.1, cracks=0.2, edge=0.5, tone=0.1),
    'wall': paint(image, 'wall', '#dcd8cd', '#f5f2e9', '#fffdf6', '#94938a', cracks=0.2, edge=0.3, tone=0.045, grade=('Z', 1.3, 0.1, '#b0ae9d', 0.5)),
    'ash': paint(image, 'ash', '#565d60', '#747c7e', '#a4aaa8', '#33383a', edge=0.5, tone=0.12),
    'stone': paint(image, 'stone', '#87857a', '#a8a596', '#d2cfbf', '#4b4a42', moss=0.3, cracks=0.55, edge=0.75, tone=0.18),
    'paving': paint(image, 'paving', '#98958a', '#b5b1a2', '#d9d5c5', '#5d5b51', moss=0.2, cracks=0.5, edge=0.6, tone=0.2),
    'floor': paint(image, 'floor', '#84817a', '#a09c92', '#c7c3b6', '#54524c', cracks=0.3, edge=0.4, tone=0.16),
    'brick': paint(image, 'brick', '#6f5a4c', '#8c7362', '#b39a86', '#3d3029', cracks=0.7, edge=0.7, tone=0.2),
    'slate': paint(image, 'slate', *slate, moss=0.06, edge=0.7, tone=0.24, bands=(1, 2.6)),
    'slateside': paint(image, 'slateside', *slate, moss=0.06, edge=0.7, tone=0.24, bands=(0, 2.6)),
    'post': paint(image, 'post', '#4e3222', '#6b4731', '#95694a', '#28180f', stretch=(2.0, 2.0, 0.3), **wood),
    'beam': paint(image, 'beam', '#553524', '#724b34', '#9f7150', '#2b1a10', stretch=(0.5, 1.6, 1.6), **wood),
    'under': paint(image, 'under', '#5b3b28', '#775037', '#9d7250', '#33201a', stretch=(0.5, 0.5, 2), **wood),
    'board': paint(image, 'board', '#7a5a40', '#987353', '#c09a74', '#3f2c1e', stretch=(0.5, 2, 2), edge=0.6, tone=0.24),
    'door': paint(image, 'door', '#5f2f22', '#7d4130', '#a9654a', '#2d140d', stretch=(2.4, 2.4, 0.3), edge=0.7, tone=0.08),
    'panel': paint(image, 'panel', '#7c2f24', '#974031', '#bd6349', '#3f160f', stretch=(0.8, 0.8, 0.8), edge=0.4, tone=0.05),
    'blue': paint(image, 'blue', '#5d3d2a', '#7a5439', '#a97d58', '#2f1c12', **wood),
    'green': paint(image, 'green', '#6b4930', '#8a6142', '#b88b62', '#362216', **wood),
    'trim': paint(image, 'trim', '#8a6034', '#ae7f48', '#dcb277', '#4b3117', edge=0.8, tone=0.1),
    'gold': paint(image, 'gold', '#b9812a', '#e2ae48', '#fff0b4', '#6e4715', edge=0.9, tone=0.08, deep=0.2),
    'bronze': paint(image, 'bronze', '#4f6a56', '#86713f', '#c9a55c', '#2f3a2a', edge=0.9, tone=0.05),
    'iron': paint(image, 'iron', '#35393d', '#4f565c', '#87909a', '#1c1f22', edge=0.9, tone=0.1),
    'steel': paint(image, 'steel', '#8f9ba4', '#bcc7ce', '#f2f7fa', '#56616a', edge=1.0, tone=0.05),
    'coal': paint(image, 'coal', '#1d1a1a', '#2d2828', '#5a4c46', '#0c0a0a', edge=0.5, tone=0.2),
    'dark': paint(image, 'dark', '#161f21', '#1f2a2c', '#38494b', '#0b1112', edge=0.4, tone=0.0),
    'glyph': paint(image, 'glyph', '#eec25e', '#f8d67e', '#fff4c4', '#a5742a', edge=0.5, tone=0.0),
    'red': paint(image, 'red', '#a02a20', '#c23b2c', '#e2684f', '#5f1812', edge=0.4, tone=0.025),
    'cloth': paint(image, 'cloth', '#d6c7a4', '#ebdfc4', '#fdf6e4', '#93825e', edge=0.4, tone=0.06),
    'teal': paint(image, 'teal', '#2c6a72', '#3f8a8e', '#86c4bc', '#17383e', edge=0.5, tone=0.03),
    'ochre': paint(image, 'ochre', '#b9762a', '#d9963e', '#f6c67a', '#6b4115', edge=0.4, tone=0.025),
    'plum': paint(image, 'plum', '#5d3358', '#7a4672', '#ab7aa0', '#331a30', edge=0.4, tone=0.025),
    'silk': paint(image, 'silk', '#c9a252', '#e6c578', '#fff2c4', '#86621f', edge=0.4, tone=0.04),
    'paper': paint(image, 'paper', '#d9cdae', '#efe6cd', '#fffaea', '#a08f66', edge=0.3, tone=0.05),
    'jar': paint(image, 'jar', '#5e3a28', '#7e5238', '#b07d58', '#331d13', edge=0.7, tone=0.16),
    'rope': paint(image, 'rope', '#9a7d50', '#bd9e6c', '#e0c796', '#5a4426', edge=0.6, tone=0.05),
    'cane': paint(image, 'cane', '#93884e', '#b9ad6a', '#e2d99c', '#554d26', stretch=(2, 2, 0.4), edge=0.6, tone=0.16),
    'straw': paint(image, 'straw', '#a98642', '#cfab5e', '#f0d794', '#644a1e', stretch=(1.4, 1.4, 0.3), edge=0.6, tone=0.14),
    'soil': paint(image, 'soil', '#43301f', '#5b432d', '#7f6345', '#2a1d13', edge=0.4, tone=0.2),
    'leaf': paint(image, 'leaf', '#3f7030', '#5f9440', '#a9d06c', '#274a22', edge=0.6, tone=0.22),
    'sprout': paint(image, 'sprout', '#7fa648', '#a8cc66', '#dff0a4', '#4c6a28', edge=0.6, tone=0.14),
    'bloom': paint(image, 'bloom', '#d96f8f', '#f2a0b4', '#ffdfe6', '#96405c', edge=0.5, tone=0.14),
    'chrys': paint(image, 'chrys', '#d9a62c', '#f3cc4a', '#fff0a0', '#8f6414', edge=0.5, tone=0.12),
    'chilli': paint(image, 'chilli', '#a81f16', '#d13422', '#f47a4e', '#5c0f0b', edge=0.5, tone=0.2),
    'persimmon': paint(image, 'persimmon', '#cc5a1c', '#ec7c2c', '#ffb46a', '#7c300c', edge=0.5, tone=0.16),
}
finish_set(MATS, OUT, SIZE)
