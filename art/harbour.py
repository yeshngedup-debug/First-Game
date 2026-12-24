"""Builds the harbour town: a house on stilts, a covered bridge, a stretch of pier, a market stall and a lamp.

    blender -b --factory-startup --python art/harbour.py -- src/assets/harbour.glb

The bridge follows the wind-and-rain bridges of the Dong: stone piers, a timber gallery, and pavilions over each pier.
It runs along x with its deck at z = 2.1. The house stands over water or a bank with its front, and its gallery,
towards -y; its living floor lies at z = 2.7. The pier runs along y, deck at z = 0. Metres.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, MADE, ball, box, finish_set, floor, gather, lamp, paint, put, shape, solid, tube
from timber import Q, glyph, lay, roof, scroll, sheet, spike

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 512 if DRAFT else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
PANE, RED = 'lit #ffcf87', 'lit #ff7a3a'
rng = random.Random(9)
LOOK = dict(colours=('beam', 'trim'), under='under')


def lantern(x, y, z, k=1.0):
    """A red paper lantern on its cord."""
    tube('beam', [V((x, y, z)), V((x, y, z - 0.2 * k))], [0.014, 0.014], 3)
    tube('trim', [V((x, y, z - 0.18 * k)), V((x, y, z - 0.25 * k))], [0.11 * k, 0.12 * k], 7)
    ball(RED, (x, y, z - 0.47 * k), 0.26 * k, (1, 1, 0.92), 1)
    tube('trim', [V((x, y, z - 0.68 * k)), V((x, y, z - 0.74 * k))], [0.12 * k, 0.1 * k], 7)
    tube('red', [V((x, y, z - 0.74 * k)), V((x, y, z - 1.08 * k))], [0.045 * k, 0.015], 4)


def lattice(kind, c, w, h, out, bars=(3, 3)):
    """Lamplit paper behind a lattice. `out` is the way it faces: -Y, Y, X or -X."""
    c = V(c)
    a = Z.cross(out)
    size = lambda u, v, t: [abs(a[i]) * u + abs(out[i]) * t + (v if i == 2 else 0) for i in range(3)]
    box(PANE, c, size(w, h, 0.04), w=0)
    for s in (-1, 1):
        box(kind, c + a * s * (w / 2 + 0.04) + out * 0.04, size(0.1, h + 0.18, 0.12), w=0)
        box(kind, c + Z * s * (h / 2 + 0.04) + out * 0.04, size(w + 0.18, 0.1, 0.12), w=0)
    for i in range(1, bars[0] + 1):
        box(kind, c + a * w * (i / (bars[0] + 1) - 0.5) + out * 0.04, size(0.04, h, 0.04), w=0)
    for i in range(1, bars[1] + 1):
        box(kind, c + Z * h * (i / (bars[1] + 1) - 0.5) + out * 0.04, size(w, 0.04, 0.04), w=0)


def rail(a, b, z, posts):
    """A railing between two points on the plan."""
    a, b = V((*a, 0)), V((*b, 0))
    for h, r in ((0.92, 0.06), (0.5, 0.035), (0.14, 0.035)):
        tube('beam', [a + Z * (z + h), b + Z * (z + h)], [r, r], 4)
    for i in range(posts + 1):
        p = a.lerp(b, i / posts)
        box('beam', p + Z * (z + 0.5), (0.1, 0.1, 1.0), w=0)
        ball('trim', p + Z * (z + 1.04), 0.07, n=1)
        if i < posts:
            q = a.lerp(b, (i + 1) / posts)
            tube('trim', [p + Z * (z + 0.52), q + Z * (z + 0.88)], [0.02, 0.02], 3)
            tube('trim', [p + Z * (z + 0.88), q + Z * (z + 0.52)], [0.02, 0.02], 3)


# House on stilts ---------------------------------------------------------------------------------
# Sculpted at x > 0 and mirrored; front and back differ. Two storeys, the upper one jutting out over the lower.
W, D, F, H1, H2 = 4.1, 2.9, 2.7, 2.55, 2.35
for x in (1.37, W):
    for y in (-D - 1.0, -D, 0, D):
        tube('post', [V((x, y, -3.6)), V((x, y, 0)), V((x, y, F))], [0.19, 0.17, 0.16], 7)
        ball('stone', (x, y, -0.05), 0.33, (1, 1, 0.6), 1)
for y in (-D - 1.0, 0, D):
    tube('post', [V((-0.1, y, 0.75)), V((W + 0.25, y, 0.75))], [0.09, 0.09], 5)
for x in (1.37, W):
    tube('post', [V((x, -D - 1.15, 1.7)), V((x, D + 0.2, 1.7))], [0.09, 0.09], 5)
    tube('post', [V((x, -D - 1.0, 0.4)), V((x, 0, 2.5))], [0.07, 0.07], 5)
box('board', (W * 0.5 - 0.05, -0.55, F - 0.09), (W + 0.7, 2 * D + 1.9, 0.18), w=0.02)
z = F + H1
box('board', (W * 0.5 - 0.05, -0.3, z - 0.02), (W + 1.2, 2 * D + 1.7, 0.18), w=0.02)
for z0, h, w, d0, d1 in ((F, H1, W, -D, D), (z, H2, W + 0.35, -D - 0.55, D + 0.2)):
    box('wall', (w / 2, d0 + 0.08, z0 + h / 2), (w, 0.16, h), w=0)
    box('wall', (w / 2, d1 - 0.08, z0 + h / 2), (w, 0.16, h), w=0)
    box('wall', (w - 0.08, (d0 + d1) / 2, z0 + h / 2), (0.16, d1 - d0, h), w=0)
    for x in (1.37, w):
        for y in (d0, d1):
            box('post', (x, y, z0 + h / 2), (0.24, 0.24, h), w=0.02)
    box('post', (w, (d0 + d1) / 2, z0 + h / 2), (0.24, 0.24, h), w=0.02)
    for q in (0.12, h - 0.13):
        for y in (d0 - 0.02, d1 + 0.02):
            box('beam', (w / 2, y, z0 + q), (w + 0.2, 0.2, 0.2), w=0)
        box('beam', (w + 0.02, (d0 + d1) / 2, z0 + q), (0.2, d1 - d0 + 0.2, 0.2), w=0)
    lattice('beam', ((1.37 + w) / 2, d0 - 0.02, z0 + h * 0.54), 1.7, h * 0.48, -Y)
    lattice('beam', ((1.37 + w) / 2, d1 + 0.02, z0 + h * 0.54), 1.5, h * 0.44, Y)
    for y in (0.27, 0.75):
        lattice('beam', (w + 0.02, d0 + (d1 - d0) * y, z0 + h * 0.54), 1.4, h * 0.44, X)
    # Boards under the sills.
    for i in range(6):
        box('board', (1.6 + i * (w - 1.7) / 5, d0 - 0.03, z0 + h * 0.16), ((w - 1.7) / 5 - 0.03, 0.05, h * 0.2), w=0)
box('door', (0.47, -D - 0.04, F + 1.02), (0.9, 0.1, 2.04), w=0.02)
for i in range(3):
    box('beam', (0.2 + i * 0.27, -D - 0.1, F + 1.45), (0.04, 0.04, 0.9), w=0)
box('beam', (0.5, -D - 0.06, F + 2.12), (1.1, 0.2, 0.16), w=0)
lattice('beam', (0.0, -D - 0.57, z + H2 * 0.54), 2.0, H2 * 0.48, -Y, (5, 3))
rail((0.95, -D - 1.42), (W + 0.25, -D - 1.42), F, 3)
rail((W + 0.25, -D - 1.42), (W + 0.25, -D), F, 1)
lantern(W - 0.1, -D - 1.15, z - 0.45)
top = z + H2
lantern(W + 0.6, -D - 1.1, top - 0.15, 1.1)
shape('front', 'x', weight=1.0)
# Skirt roof between the storeys, main roof above: the same on both fronts.
roof(0, W + 1.25, W + 0.1, D + 1.35, z - 0.42, 0.55, 0.28, False, step=0.42, run=1.0, beasts=(), wall=None, **LOOK)
roof(0, W + 1.35, W - 0.9, D + 1.5, top, 2.35, 0.65, False, step=0.42, brk=0.5, beasts=(0.07,), wall=(W + 0.35, D + 0.2), **LOOK)
shape('eaves', 'xy', weight=1.0)
# What the people keep about: stairs, washing, nets, jars.
for i in range(9):
    box('board', (0, -D - 1.6 - i * 0.3, F - 0.16 - i * 0.3), (1.6, 0.34, 0.09), w=0)
for s in (-1, 1):
    tube('post', [V((s * 0.85, -D - 1.4, F + 0.05)), V((s * 0.85, -D - 4.3, F - 2.85))], [0.09, 0.09], 5)
    tube('beam', [V((s * 0.85, -D - 1.42, F + 0.95)), V((s * 0.85, -D - 4.2, F - 1.85))], [0.05, 0.05], 5)
    tube('beam', [V((s * 0.85, -D - 4.2, F - 1.85)), V((s * 0.85, -D - 4.2, F - 2.9))], [0.055, 0.055], 5)
box('dark', (0, -D - 0.62, z + 0.42), (2.3, 0.1, 0.5), w=0)
glyph('CLOUDWATCH INN', 0.28, [Matrix.Translation((0, -D - 0.68, z + 0.42)) @ Matrix.Rotation(Q, 4, 'X')], 1, 2.08)
MADE.update(red=10, teal=10)  # dyed awnings, not lacquer
for i, c in enumerate(('red', 'cloth', 'teal')):
    for off, look in ((0, -Y), (0.03, Y)):
        k, bm, _ = sheet(c, [[V((-3.6 + i * 0.85 + u * 0.66, -D - 1.55 + off + 0.07 * math.sin(u * 7 + v), F + 0.9 - v * (0.95 + 0.2 * (i % 2)))) for u in (0, 0.25, 0.5, 0.75, 1)] for v in (0, 0.5, 1)])
        lay(c, bm, look)
for x, y, r in ((-2.9, -1.2, 0.42), (-2.1, -1.7, 0.34), (2.6, 1.0, 0.46), (3.2, 0.2, 0.36)):
    tube('jar', [V((x, y, q * r * 1.9)) for q in (0, 0.3, 0.65, 0.95, 1.05)], [r * 0.6, r * 1.0, r * 0.95, r * 0.5, r * 0.58], 9)
shape('things', weight=1.0)
floor(0, -0.55, W + 0.3, D + 0.95, F)
for i in range(9):
    floor(0, -D - 1.6 - i * 0.3, 0.8, 0.19, F - 0.12 - i * 0.3)
solid(0, 0, W, D, top + 0.4, low=F + 0.2)
for x in (-W, -1.37, 1.37, W):
    for y in (-D - 1.0, D):
        solid(x, y, 0.24, 0, F)
for s in (-1, 1):
    solid(s * (W * 0.5 + 0.6), -D - 1.42, W * 0.5 - 0.35, 0.1, F + 1, low=F + 0.2)
    lamp(s * (W + 0.1), -D - 1.1, z - 0.8, 9)
gather('stilthouse', [('front', Matrix()), ('things', Matrix()), ('eaves', Matrix())], far=0.14)

# Covered bridge ---------------------------------------------------------------------------------------------
L, B, DK = 16.0, 2.25, 2.1
PIERS = 7.2
# Piers of dressed stone, sharp to the current.
for k in range(7):
    z0 = -5.0 + k * 0.86
    g = 1 - 0.035 * k
    box('stone', (PIERS, 0.62 * g, z0 + 0.42), (2.0 * g, 1.24 * g, 0.84), (0.985, 0.985), 0.05)
    bm = bmesh.new()
    n = 1.25 * g
    a = [bm.verts.new((PIERS + x, y, q)) for q in (z0, z0 + 0.84) for x, y in ((-1.0 * g, n), (1.0 * g, n), (0, n + 1.5 * g))]
    for f in ((0, 2, 5, 3), (2, 1, 4, 5), (3, 5, 4)):
        bm.faces.new([a[i] for i in f])
    put('stone', bm)
# Cantilevered logs, each layer reaching further.
for k in range(3):
    for y in (0.5, 1.5):
        tube('post', [V((PIERS - 1.6 - k * 0.8, y, DK - 0.98 + k * 0.3)), V((PIERS + 1.6 + k * 0.8, y, DK - 0.98 + k * 0.3))], [0.15, 0.15], 7)
for y in (0.6, 1.7):
    tube('post', [V((-0.2, y, DK - 0.16)), V((L, y, DK - 0.16))], [0.13, 0.13], 6)
n = 18
for i in range(n):
    x = L * (i + 0.5) / n
    box('board', (x, B * 0.5, DK - 0.05 + 0.012 * (i % 3)), (L / n - 0.03, B + 0.2, 0.1), w=0)
box('stone', (L + 0.9, B * 0.6, DK - 1.4), (2.4, B * 1.2 + 0.4, 3.0), w=0.05)
# Gallery: posts, benches with rails, and a long roof broken by pavilions.
post_x = [0.0, 2.2, 4.4, 6.0, 8.4, 10.6, 13.2, 15.7]
G = DK + 2.75
for x in post_x:
    if x:
        box('post', (x, B, DK + 1.38), (0.2, 0.2, 2.76), w=0.02)
    tube('beam', [V((x, -0.1, G - 0.12)), V((x, B + 0.75, G - 0.12))], [0.08, 0.08], 5)
for a, b in zip(post_x, post_x[1:]):
    tube('beam', [V((a, B, G - 0.1)), V((b, B, G - 0.1))], [0.1, 0.1], 5)
    box('board', ((a + b) / 2, B - 0.3, DK + 0.48), (b - a - 0.15, 0.42, 0.07), w=0)
    m = max(2, round((b - a) / 0.42))
    for i in range(1, m, 2):
        x = a + (b - a) * i / m
        tube('trim', [V((x, B, DK + 0.5)), V((x, B + 0.14, DK + 1.05))], [0.03, 0.03], 3)
    tube('beam', [V((a, B + 0.14, DK + 1.07)), V((b, B + 0.14, DK + 1.07))], [0.05, 0.05], 5)
    # Fretwork hangs under the eaves.
    for i in range(1, m, 3):
        box('trim', (a + (b - a) * i / m, B, G - 0.42), (0.03, 0.03, 0.42), w=0)
    for q in (0.27, 0.6):
        box('trim', ((a + b) / 2, B, G - q), (b - a, 0.03, 0.035), w=0)
LONG = dict(step=0.55, beasts=(), plain=True, **LOOK)
roof(3.9, 5.0, 5.0, B + 0.95, G, 1.35, 0.0, False, brk=0, inset=0.1, **LONG)
roof(9.6, 12.0, 12.0, B + 0.95, G, 1.35, 0.0, False, brk=0, inset=0.1, **LONG)
shape('gallery', 'xy', weight=0.85)


def pavilion(name, half, deep, tiers):
    """A square tower of roofs, standing on the gallery. The last is drawn up to a point."""
    z = G + 0.02
    a, b = half, deep
    for i in range(tiers):
        last = i == tiers - 1
        if last:
            roof(0, a + 0.75, 0.12, b + 0.75, z, 2.0, 0.6, False, step=0.55, brk=1.0, beasts=(), plain=True, wall=(a, b), **LOOK)
        else:
            roof(0, a + 0.75, a - 0.35, b + 0.75, z, 0.72, 0.42, False, step=0.55, run=1.1, beasts=(), plain=True, wall=(a, b), **LOOK)
        z += 1.25
        a, b = a - 0.62, b - 0.62
        if not last:
            box('wall', (a * 0.5, b, z - 0.35), (a, 0.1, 1.0), w=0)
            box('wall', (a, b * 0.5, z - 0.35), (0.1, b, 1.0), w=0)
            box(PANE, (a * 0.45, b + 0.05, z - 0.3), (a * 0.7, 0.03, 0.42), w=0)
            box(PANE, (a + 0.05, b * 0.45, z - 0.3), (0.03, b * 0.7, 0.42), w=0)
            box('post', (a, b, z - 0.35), (0.18, 0.18, 1.0), w=0)
            for k in range(3):
                box('beam', (a * 0.2 + k * a * 0.25, b + 0.075, z - 0.3), (0.035, 0.03, 0.42), w=0)
                box('beam', (a + 0.075, b * 0.2 + k * b * 0.25, z - 0.3), (0.03, 0.035, 0.42), w=0)
    tip = z - 1.25 + 2.0
    tube('trim', [V((0, 0, tip + q)) for q in (-0.05, 0.2, 0.42, 0.55, 0.8, 1.25)], [0.2, 0.26, 0.1, 0.17, 0.07, 0.01], 8)
    shape(name, 'xy', weight=0.85)


pavilion('great', 3.2, 2.5, 3)
pavilion('lesser', 2.5, 2.35, 2)
items = [('gallery', Matrix()), ('great', Matrix())] + [('lesser', Matrix.Translation((s * PIERS, 0, 0))) for s in (-1, 1)]
for s in (-1, 1):
    lantern(s * (L - 0.3), 0, G - 0.25, 1.15)
    for x in (3.3, 10.6):
        lantern(s * x, 0, G - 0.25)
    box('dark', (s * (L - 0.1), 0, G + 0.12), (0.1, 2.3, 0.56), w=0)
    glyph('WIND AND RAIN', 0.3, [Matrix.Translation((s * (L - 0.03), 0, G + 0.12)) @ Matrix.Rotation(s * Q, 4, 'Z') @ Matrix.Rotation(Q, 4, 'X')], 1, 2.04)
shape('signs', weight=1.2)
items.append(('signs', Matrix()))
floor(0, 0, L + 2.1, B + 0.05, DK + 0.02)
for s in (-1, 1):
    solid(0, s * (B + 0.02), L, 0.16, DK + 1.1, low=DK)
    lamp(s * 3.3, 0, G - 0.8, 9)
    lamp(s * 10.6, 0, G - 0.8, 9)
    solid(s * PIERS, 0, 1.0, 2.6, DK - 0.4, low=-5)
gather('windbridge', items, far=0.14)

# A stretch of pier, twelve metres --------------------------------------------------------------------------------
for i in range(30):
    y = -6 + 12 * (i + 0.5) / 30
    box('board', (rng.uniform(-0.05, 0.05), y, -0.06 + rng.uniform(-0.012, 0.012)), (4.4 + rng.uniform(-0.12, 0.12), 12 / 30 - 0.035, 0.12), w=0)
for x in (-1.7, 0, 1.7):
    tube('post', [V((x, -6, -0.26)), V((x, 6, -0.26))], [0.15, 0.15], 6)
for y in (-4.5, 0, 4.5):
    tube('post', [V((-2.4, y, -0.5)), V((2.4, y, -0.5))], [0.16, 0.16], 6)
    for s in (-1, 1):
        # Struts brace it back to the cliff.
        tube('post', [V((s * 2.05, y, 1.0 if y else 0.55)), V((s * 2.05, y, -3.4))], [0.19, 0.15], 8)
        tube('post', [V((s * 2.0, y, -3.0)), V((s * 1.7, y + 3.2, -0.4))], [0.1, 0.1], 5)
        tube('rope', [V((s * 2.05, y, 0.34)), V((s * 2.05, y, 0.5))], [0.24, 0.24], 8)
        tube('trim', [V((s * 2.05, y, (1.0 if y else 0.55))), V((s * 2.05, y, (1.12 if y else 0.67)))], [0.22, 0.16], 8)
for s in (-1, 1):
    pts = [V((s * 2.05, -4.5 + 9 * i / 12, 0.92 - 0.42 * math.sin(math.pi * (i / 6 % 1)))) for i in range(13)]
    tube('rope', pts, [0.045] * 13, 4)
    # Posts stop you; the rope between them does not, or nobody could go aboard.
    for y in (-4.5, 0, 4.5):
        solid(s * 2.05, y, 0.2, 0, 1.0)
floor(0, 0, 2.2, 6.05, 0)
shape('quay', far=0.25, weight=0.9)

# Market stall -------------------------------------------------------------------------------------------------------
for s in (-1, 1):
    for y, h in ((-0.75, 2.45), (0.85, 2.15)):
        tube('post', [V((s * 1.5, y, 0)), V((s * 1.5, y, h))], [0.06, 0.055], 6)
box('board', (0, 0, 0.86), (3.0, 1.15, 0.08), w=0.015)
box('board', (0, -0.52, 0.45), (2.9, 0.06, 0.76), w=0.01)
for s in (-1, 1):
    box('board', (s * 1.45, 0, 0.45), (0.06, 1.1, 0.76), w=0)
box('board', (0, 0.72, 1.45), (2.9, 0.34, 0.05), w=0)
n = 12
for off, look in ((0, Z), (-0.035, -Z)):
    for i in range(n):
        # Awning in stripes, sagging between its poles, with a scalloped hem.
        x0, x1 = -1.8 + 3.6 * i / n, -1.8 + 3.6 * (i + 1) / n
        sag = lambda x: -0.1 * math.sin((x + 1.8) / 3.6 * math.pi)
        coat = 'red' if i % 2 else 'cloth'
        k, bm, _ = sheet(coat, [[V((x, y, zz + sag(x) + off)) for x in (x0, x1)] for y, zz in ((1.05, 2.14), (0.1, 2.36), (-1.0, 2.5))] + [[V((x0 + 0.02, -1.06, 2.28 + sag(x0) + off)), V((x1 - 0.02, -1.06, 2.28 + sag(x1) + off))]])
        lay(coat, bm, look)
for i, (c, r) in enumerate((('fruit', 0.1), ('leaf', 0.13), ('gold', 0.09), ('jar', 0.0), ('teal', 0.0))):
    x = -1.15 + i * 0.58
    if r:
        box('post', (x, -0.12, 0.95), (0.52, 0.7, 0.12), (1.06, 1.06), 0)
        for k in range(12):
            ball(c, (x + (k % 3 - 1) * 0.15, -0.38 + (k // 3 % 4) * 0.17, 1.06 + 0.08 * (k in (4, 7))), r, (1, 1, 0.85), 1)
    else:
        for k in range(3):
            tube(c, [V((x + (k - 1) * 0.2, -0.1 + 0.16 * (k % 2), 0.9 + q * 0.42)) for q in (0, 0.35, 0.75, 1)], [0.07, 0.12, 0.05, 0.065], 7)
for i in range(6):
    tube('jar' if i % 2 else 'teal', [V((-1.2 + i * 0.48, 0.72, 1.48 + q * 0.3)) for q in (0, 0.4, 0.8, 1)], [0.09, 0.13, 0.06, 0.08], 7)
lantern(-1.5, -1.0, 2.42, 0.8)
lantern(1.5, -1.0, 2.42, 0.8)
solid(0, 0, 1.55, 0.65, 1.0)
lamp(0, -1.0, 2.0, 8)
shape('stall', far=0.25, weight=1.1)

# Street lamp ----------------------------------------------------------------------------------------------------------
box('stone', (0, 0, 0.06), (0.62, 0.62, 0.42), (0.86, 0.86), 0.04)
tube('post', [V((0, 0, 0.2)), V((0, 0, 3.15))], [0.09, 0.07], 8)
for q in (0.5, 2.5):
    tube('trim', [V((0, 0, q)), V((0, 0, q + 0.08))], [0.115, 0.115], 8)
tube('beam', [V((-0.35, 0, 3.02)), V((0.4, 0, 3.02)), V((0.95, 0, 3.12)), V((1.12, 0, 3.3))], [0.045, 0.06, 0.05, 0.015], 6)
tube('beam', [V((0.05, 0, 2.35)), V((0.3, 0, 2.7)), V((0.62, 0, 3.0))], [0.035, 0.045, 0.03], 5)
spike('trim', V((0, 0, 3.12)), V((0, 0, 3.5)), 0.1, 7)
lantern(0.78, 0, 3.05, 1.15)
solid(0, 0, 0.24, 0, 3)
lamp(0.78, 0, 2.5, 9.5)
shape('streetlamp', far=0.4, weight=1.4)

image = bpy.data.images.new('harbour', SIZE, SIZE)
wood = dict(edge=0.65, tone=0.18)
MATS = {
    'stone': paint(image, 'stone', '#77766c', '#9a9788', '#c8c4b2', '#3f4038', moss=0.4, cracks=0.8, edge=0.7, tone=0.22),
    'post': paint(image, 'post', '#4b3426', '#664836', '#8f6a4e', '#271912', stretch=(1.8, 1.8, 0.35), **wood),
    'beam': paint(image, 'beam', '#5a3424', '#734632', '#a06e4e', '#2c1a12', stretch=(0.6, 0.6, 1.8), **wood),
    'under': paint(image, 'under', '#4a2c1d', '#5f3b27', '#7d5439', '#2c1a12', stretch=(0.5, 0.5, 2), **wood),
    'board': paint(image, 'board', '#74563e', '#927053', '#ba9572', '#3b2a1d', stretch=(1.0, 1.0, 0.8), edge=0.6, tone=0.3),
    'door': paint(image, 'door', '#6e2c20', '#8a3f2c', '#b5644a', '#32130d', stretch=(2.4, 2.4, 0.25), edge=0.7, tone=0.1),
    'trim': paint(image, 'trim', '#94692e', '#b98a48', '#e4bf7c', '#54381a', edge=0.8, tone=0.08),
    'wall': paint(image, 'wall', '#d3c29c', '#e6d7b6', '#f5ecd6', '#8f7855', cracks=0.3, edge=0.3, tone=0.0),
    'tile': paint(image, 'tile', '#303b44', '#43515c', '#7a8b93', '#1a2229', edge=0.6, tone=0.26, bands=(1, 2.7)),
    'tileside': paint(image, 'tileside', '#303b44', '#43515c', '#7a8b93', '#1a2229', edge=0.6, tone=0.26, bands=(0, 2.7)),
    'dark': paint(image, 'dark', '#161f21', '#1f2a2c', '#334345', '#0b1112', edge=0.4, tone=0.0),
    'glyph': paint(image, 'glyph', '#e8bd5c', '#f2cf7a', '#fff0bc', '#9a6a26', edge=0.5, tone=0.0),
    'red': paint(image, 'red', '#96241d', '#b83227', '#d9594a', '#5a1410', edge=0.4, tone=0.06),
    'cloth': paint(image, 'cloth', '#dccba4', '#efe4c6', '#fff8e6', '#93805c', edge=0.4, tone=0.04),
    'teal': paint(image, 'teal', '#2c6a72', '#3f8a8e', '#86c4bc', '#17383e', edge=0.5, tone=0.08),
    'rope': paint(image, 'rope', '#9a7d50', '#bd9e6c', '#e0c796', '#5a4426', edge=0.6, tone=0.05),
    'jar': paint(image, 'jar', '#6a3f28', '#8a5638', '#b9835a', '#3a2014', edge=0.6, tone=0.16),
    'fruit': paint(image, 'fruit', '#c25a2a', '#e07f36', '#f8b46a', '#6e2c14', edge=0.5, tone=0.2),
    'leaf': paint(image, 'leaf', '#4f7a34', '#74a044', '#b4d070', '#2a441c', edge=0.5, tone=0.2),
    'gold': paint(image, 'gold', '#c99a2e', '#e8c04c', '#fbe596', '#6e5018', edge=0.5, tone=0.2),
}
finish_set(MATS, OUT, SIZE)
