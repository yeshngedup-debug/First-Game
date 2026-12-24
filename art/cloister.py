"""Builds the Hanging Cloister: halls that stand on beams let into a cliff, and the plank stairs between them.

    blender -b --factory-startup --python art/cloister.py -- src/assets/cloister.glb

After the Hanging Temple under Mount Heng: crossbeams of oak driven deep into the rock carry the floors, the thin red poles below only
steady them, and galleries a man wide lead from hall to hall. Everything stands with its back to the rock, at +y, and looks out towards -y;
its origin lies on the middle of the gallery, which runs along x. `cloister.ts` finds the way up the cliff and sets the pieces on it.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from halls import PANE, column, dou, lantern, lattice, lintel, move, turned
from kit import DRAFT, ball, box, finish_set, floor, gather, lamp, paint, put, roofing, shape, solid, tube
from timber import Q, glyph, lay, plate, roof, scroll, sheet, side_roof, spike

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = int(os.environ.get('PAGE', 1024 if DRAFT else 4096))
bpy.ops.wm.read_factory_settings(use_empty=True)
V, M = Vector, Matrix
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
rnd = random.Random(8)
# Half the width of the gallery.
G = 0.95


def boards(x0, x1, y0, y1, z, n, kind='board'):
    """Planks laid side by side along x, none quite like the next."""
    for i in range(n):
        x = x0 + (i + 0.5) * (x1 - x0) / n
        box(kind, (x, (y0 + y1) / 2 + rnd.uniform(-0.03, 0.03), z - 0.035 + rnd.uniform(-0.008, 0.008)), ((x1 - x0) / n - 0.022, y1 - y0 + rnd.uniform(-0.05, 0.05), 0.07), w=0.008)


def beam_in(x, z=0.0, out=G + 0.35, deep=3.6, k=0.12):
    """A crossbeam from the rock, its end grain painted, with a brace under it."""
    box('beam', (x, (deep - out) / 2, z - 0.2 - k), (2 * k, deep + out, 2 * k), w=0.02)
    plate('trim', V((x, -out - 0.012, z - 0.2 - k)), k * 0.62, -Y, 4)
    tube('beam', [V((x, -0.62, z - 0.44)), V((x, 1.7, z - 2.5))], [0.085, 0.085], 6)


def railing(a, b, posts, kind='post'):
    """A rail of three bars from `a` to `b`, given at floor height."""
    for t in posts:
        p = a.lerp(b, t)
        box(kind, p + Z * 0.5, (0.1, 0.1, 1.06), w=0.012)
        ball('trim', p + Z * 1.07, 0.07, n=1)
    for h, r in ((0.94, 0.045), (0.6, 0.032), (0.16, 0.04)):
        tube(kind, [a + Z * h, b + Z * h], [r, r], 5)
    n = max(2, round((b - a).length / 0.34))
    for i in range(1, n):
        p = a.lerp(b, i / n)
        box(kind, p + Z * 0.38, (0.035, 0.035, 0.44), w=0)


# The gallery, in lengths of three metres ---------------------------------------------------------------------------------
L = 3.0
boards(-L / 2, L / 2, -G, G + 0.35, 0, 10)
for y in (-0.72, 0.72):
    box('beam', (0, y, -0.14), (L, 0.14, 0.15), w=0)
for x in (-0.9, 0.9):
    beam_in(x)
railing(V((-L / 2, -G + 0.07, 0)), V((L / 2, -G + 0.07, 0)), (0, 0.5))
shape('walk', far=0.16, weight=1.3)
for name, s in (('steps', 1), ('stepsl', -1)):
    # Eight treads, rising towards `s`.
    n, H = 8, 1.2
    for i in range(n):
        x, z = s * (-L / 2 + (i + 0.5) * L / n), H * (i + 1) / n
        box('board', (x, 0.15 + rnd.uniform(-0.02, 0.02), z - 0.04), (L / n + 0.05, 2 * G + 0.32, 0.07), w=0.01)
        box('under', (x - s * (L / n / 2 - 0.02), 0.15, z - 0.14), (0.035, 2 * G + 0.2, 0.15), w=0)
    for y in (-G + 0.02, G + 0.2):
        tube('beam', [V((-s * (L / 2 + 0.04), y, -0.1)), V((s * (L / 2 + 0.04), y, H - 0.1))], [0.13, 0.13], 4, up=Y)
    beam_in(-s * 0.8, 0.2)
    beam_in(s * 0.9, 0.92)
    railing(V((-s * L / 2, -G + 0.07, 0.04)), V((s * L / 2, -G + 0.07, H + 0.04)), (0, 0.5))
    shape(name, far=0.16, weight=1.3)
# A landing where the way turns back on itself.
for name, s in (('landing', 1), ('landingl', -1)):
    # It is open towards `s`: one comes in along the outer half and goes on, up and back, along the inner one.
    boards(-1.9, 1.9, -2.1, 2.4, 0, 13)
    for y in (-1.85, 0, 1.8):
        box('beam', (0, y, -0.15), (3.8, 0.16, 0.17), w=0)
    for x in (-1.3, 0, 1.3):
        beam_in(x, out=2.35, deep=5.0)
    for q in (-1, 1):
        tube('post', [V((q * 1.55, -1.75, -0.25)), V((q * 1.45, 0.8, -5.2)), V((q * 1.4, 2.6, -8.4))], [0.09, 0.085, 0.08], 7)
    railing(V((-1.84, -2.02, 0)), V((1.84, -2.02, 0)), (0, 0.33, 0.67, 1))
    railing(V((-s * 1.84, -2.02, 0)), V((-s * 1.84, 2.1, 0)), (0.33, 0.67, 1))
    floor(0, 0.15, 1.95, 2.25, 0.02)
    solid(0, -2.02, 1.9, 0.08, 1.0)
    solid(-s * 1.84, 0.1, 0.08, 2.2, 1.0)
    solid(0, 2.65, 1.9, 0.25, 2.4)
    shape(name, far=0.16, weight=1.2)
# A lantern on an iron arm, to hang out from the rock.
tube('iron', [V((0, 1.7, 2.5)), V((0, 0.9, 2.62)), V((0, 0.35, 2.55))], [0.035, 0.03, 0.025], 5, up=Z)
scroll('iron', 0, 1.0, 2.44, 0.13, 1, Q, 0.02, 9)
lantern(0, 0.35, 2.02, 0.2)
lamp(0, 0.35, 2.02, 9)
shape('walklamp', weight=1.8)


# Halls ---------------------------------------------------------------------------------------------------------------------
TILE = ('tile', 'tileside')


def storey(name, W, D, H, bays, out, rise, inn=None, gable=False, doors=True, lift=0.62, z0=0.0, posts=0.13, weight=1.0, front=2.4):
    """A quarter of one floor of a hall and the roof over it, about the middle of the hall; `inn` is where the next floor's walls stand."""
    for x in bays:
        column(x, D, 0, H, posts, base='stone')
        if x < W - 0.1:
            box('post', (x, D - 0.16, H / 2), (0.16, 0.12, H), w=0)
    column(W, D * 0.1, 0, H, posts, base='stone')
    box('panel', (W - 0.04, D / 2, H / 2), (0.14, D, H), w=0)
    box('panel', (W / 2, D - 0.16, H - 0.36), (W, 0.12, 0.72), w=0)
    for a, b in zip([0] + bays, bays):
        if a or not doors:
            lattice(max(a, 0) + (0.1 if a else 0), b - 0.1, D - 0.14, 0.03, H - 0.75, 3 if b - a > 1.4 else 2, 0.32)
        lintel(a, b, D, H - 0.5, 0.24, 'blue' if a else 'green', 0.22)
        lintel(a, b, D, H - 0.16, 0.26, 'green' if a else 'blue', 0.24)
    for z, q in ((H - 0.5, 'green'), (H - 0.16, 'blue')):
        lintel(0, D, 0, z, 0.25, q, 0.22, along=W)
    n = max(2, round(W / 0.95))
    for i in range(n):
        dou(W * i / n, D, H - 0.03, 0.6)
    dou(W, 0, H - 0.03, 0.6, -Q)
    dou(W, D, H - 0.03, 0.64, -Q / 2)
    look = dict(step=0.25, colours=('green', 'trim'), beasts=(0.08, 0.18, 0.28), under='under', sweep=front, tiles=TILE)
    if inn:
        roof(0, W + out, inn[0] + 0.06, D + out, H + 0.27, rise, lift, False, run=D + out - inn[1], wall=(W, D), **look)
    else:
        roof(0, W + out, W - 0.55, D + out, H + 0.27, rise, lift, gable, wall=(W, D), **look)
    shape(name, 'xy', weight=weight)


def porch(W, stilts, deep=4.4):
    """The floor of a hall, its gallery with the rail, the beams that carry it, and the thin poles under them."""
    boards(-W - 0.25, W + 0.25, -G, G + 0.1, 0, round((2 * W + 0.5) / 0.3))
    boards(-W, W, G + 0.1, deep, 0, round(2 * W / 0.42), 'under')
    for y in (-0.72, 0.72, deep - 0.5):
        box('beam', (0, y, -0.15), (2 * W + 0.5, 0.17, 0.18), w=0)
    n = round(2 * W / 1.5)
    for i in range(n + 1):
        beam_in(-W + 0.1 + (2 * W - 0.2) * i / n, deep=deep + 1.0, k=0.135)
    for x, h in stilts:
        for s in (-1, 1):
            z = -h - rnd.uniform(0, 1.2)
            tube('post', [V((s * x, -0.84, -0.4)), V((s * x * 0.99, 0.3, z * 0.35)), V((s * x * 0.97, deep - 1.15, z))], [0.1, 0.095, 0.085], 7)
            tube('stone', [V((s * x * 0.97, deep - 1.2, z - 0.3)), V((s * x * 0.97, deep - 1.2, z + 0.1))], [0.28, 0.2], 7)
        tube('post', [V((-x, 0.2, -h * 0.3)), V((x, 0.2, -h * 0.3))], [0.05, 0.05], 5)
    railing(V((-W - 0.25, -G + 0.07, 0)), V((W + 0.25, -G + 0.07, 0)), [i / round(W * 1.2) for i in range(round(W * 1.2) + 1)])


def altar(z=0.0, back=3.9):
    """What one finds inside: a lotus throne with a jade tablet, incense, two candles."""
    box('red', (0, back - 0.5, z + 0.45), (2.3, 0.8, 0.9), w=0.03)
    box('trim', (0, back - 0.93, z + 0.45), (2.0, 0.04, 0.6), w=0)
    box('red', (0, back - 0.95, z + 0.45), (1.86, 0.04, 0.48), w=0)
    tube('gold', [V((0, back - 0.4, z + 0.9)), V((0, back - 0.4, z + 1.0)), V((0, back - 0.4, z + 1.12))], [0.4, 0.3, 0.42], 12)
    for k in range(10):
        a = k * math.tau / 10
        o = V((math.cos(a), math.sin(a), 0))
        spike('gold', V((0, back - 0.4, z + 1.06)) + o * 0.34, V((0, back - 0.4, z + 1.26)) + o * 0.52, 0.09, 4)
    box('jade', (0, back - 0.4, z + 1.62), (0.52, 0.12, 0.95), (0.86, 1), 0.04)
    plate('gold', V((0, back - 0.47, z + 1.72)), 0.16, -Y, 10)
    tube('bronze', [V((0, back - 0.78, z + 0.9)), V((0, back - 0.78, z + 0.98)), V((0, back - 0.78, z + 1.12)), V((0, back - 0.78, z + 1.14))], [0.1, 0.17, 0.19, 0.15], 10)
    for s in (-1, 1):
        tube('bronze', [V((s * 0.8, back - 0.6, z + 0.9)), V((s * 0.8, back - 0.6, z + 1.16))], [0.07, 0.03], 7)
        ball('lit #ffb45c', (s * 0.8, back - 0.6, z + 1.26), 0.05, (1, 1, 1.8), 1)
        box('silk', (s * 0.82, back - 0.08, z + 1.8), (0.62, 0.03, 1.9), w=0)
        box('trim', (s * 0.82, back - 0.09, z + 2.78), (0.72, 0.06, 0.07), w=0)
        box('trim', (s * 0.82, back - 0.09, z + 0.84), (0.72, 0.06, 0.07), w=0)


def hall_notes(W, deep, H, door):
    floor(0, (deep - G) / 2, W + 0.25, (deep + G) / 2, 0.02)
    solid(0, -G + 0.07, W + 0.25, 0.08, 1.0)
    solid(0, deep, W, 0.3, H)
    for s in (-1, 1):
        solid(s * (W - 0.04), G + 0.2 + (deep - G) / 2, 0.14, (deep - G) / 2, H)
        solid(s * (door + W) / 2, G + 0.34, (W - door) / 2, 0.14, H)


# The hall of the three teachings: five bays, three storeys, the greatest of them.
W, D, H = 6.6, 1.95, 3.0
back = G + 0.2 + D
porch(W, ((5.9, 11.5), (2.3, 13.0)), G + 0.2 + 2 * D)
altar(0, G - 0.15 + 2 * D)
box('panel', (0, G + 0.2 + 2 * D - 0.1, H / 2), (2 * W, 0.14, H), w=0)
for x in (-5.3, -2.7, 2.7, 5.3):
    lantern(x, -0.25, 2.05, 0.2)
# The board hangs clear of the eaves, tipped a little towards whoever comes along the gallery.
tip = move((0, G - 0.16, 2.46)) @ M.Rotation(0.12, 4, 'X')
box('dark', (0, 0, 0), (2.9, 0.09, 0.6), w=0.02, m=tip)
for s in (-1, 1):
    box('gold', (0, -0.03, s * 0.34), (3.1, 0.13, 0.09), w=0.02, m=tip)
    box('gold', (s * 1.5, -0.03, 0), (0.09, 0.13, 0.74), w=0.02, m=tip)
glyph('HALL OF CLOUDS', 0.34, [tip @ move((0, -0.05, 0)) @ M.Rotation(Q, 4, 'X')], 2, 2.6)
shape('three_floor', weight=1.2)
storey('three_low', W, D, H, [1.35, 4.0, 6.6], 1.15, 1.0, (5.3, 1.5))
storey('three_mid', 5.3, 1.5, 2.3, [1.35, 3.6, 5.3], 1.05, 0.95, (4.0, 1.1), doors=False)
storey('three_top', 4.0, 1.1, 2.1, [1.35, 4.0], 1.15, 2.0, doors=False, gable=True)
z2, z3 = H + 0.27 + 0.82, H + 0.27 + 0.82 + 2.3 + 0.27 + 0.76
hall_notes(W, G + 0.2 + 2 * D, H, 1.35)
solid(0, back, 5.3, 1.5, z3, 0, H)
solid(0, back, 4.0, 1.1, z3 + 2.1, 0, z2)
roofing(0, back, W + 1.15, D + 1.15, H + 0.4, 0.95, 2.4, 1.55)
roofing(0, back, 5.3 + 1.05, 1.5 + 1.05, z2 + 2.3 + 0.4, 0.9, 2.3, 1.4)
roofing(0, back, 4.0 + 1.15, 1.1 + 1.15, z3 + 2.1 + 0.4, 2.0, 1.6, 2.25)
lamp(0, G + 2.4, 2.2, 11, 'room')
for x in (-4.0, 4.0):
    lamp(x, -0.4, 2.05, 9)
gather('threehall', [('three_floor', M())] + [(n, move((0, back, z))) for n, z in (('three_low', 0), ('three_mid', z2), ('three_top', z3))], far=0.12)

# A smaller one: three bays, two storeys.
W, D, H = 4.1, 1.8, 2.8
back = G + 0.2 + D
porch(W, ((3.6, 9.0), (1.2, 10.5)), G + 0.2 + 2 * D)
altar(0, G - 0.15 + 2 * D)
box('panel', (0, G + 0.2 + 2 * D - 0.1, H / 2), (2 * W, 0.14, H), w=0)
for x in (-2.6, 2.6):
    lantern(x, -0.25, 1.95, 0.19)
shape('two_floor', weight=1.2)
storey('two_low', W, D, H, [1.25, 4.1], 1.05, 0.95, (3.0, 1.3))
storey('two_top', 3.0, 1.3, 2.1, [1.1, 3.0], 1.05, 1.9, doors=False, gable=True)
z2 = H + 0.27 + 0.78
hall_notes(W, G + 0.2 + 2 * D, H, 1.25)
solid(0, back, 3.0, 1.3, z2 + 2.1, 0, H)
roofing(0, back, W + 1.05, D + 1.05, H + 0.4, 0.9, 2.1, 1.5)
roofing(0, back, 3.0 + 1.05, 1.3 + 1.05, z2 + 2.1 + 0.4, 1.9, 1.6, 2.3)
lamp(0, G + 2.2, 2.0, 10, 'room')
lamp(0, -0.4, 1.95, 9)
gather('twohall', [('two_floor', M())] + [(n, move((0, back, z))) for n, z in (('two_low', 0), ('two_top', z2))], far=0.13)

# The bell house, hung out over nothing: a square floor beyond the gallery with a bronze bell under a peaked roof.
R, H = 2.15, 3.1
cy = -G - R + 0.12
boards(-R, R, cy - R, G + 0.35, 0, 15)
for y in (cy - R + 0.2, cy, cy + R - 0.1, 0.72):
    box('beam', (0, y, -0.15), (2 * R + 0.2, 0.18, 0.19), w=0)
for x in (-1.75, -0.6, 0.6, 1.75):
    beam_in(x, out=G + 2 * R + 0.2, deep=4.2, k=0.14)
for s in (-1, 1):
    tube('post', [V((s * 1.85, cy - R + 0.25, -0.3)), V((s * 1.75, -1.0, -6.4)), V((s * 1.7, 1.3, -11.5))], [0.1, 0.095, 0.085], 7)
    tube('post', [V((s * 1.8, cy, -0.3)), V((s * 1.7, 0.9, -7.2))], [0.08, 0.075], 6)
railing(V((-R + 0.07, cy - R + 0.07, 0)), V((R - 0.07, cy - R + 0.07, 0)), (0, 0.33, 0.67, 1))
for s in (-1, 1):
    railing(V((s * (R - 0.07), cy - R + 0.07, 0)), V((s * (R - 0.07), cy + R - 0.2, 0)), (0.5, 1))
box('beam', V((0, cy, 2.95)), (2 * R - 0.5, 0.2, 0.22), w=0.02)
shape('bell_floor', weight=1.3)
# The bell hangs from its own middle, 2.86 m over the floor, and the log that strikes it from its ropes: `cloister.ts` swings both.
c = V((0, 0, -2.86))
bell = [(0.0, 2.62), (0.16, 2.6), (0.34, 2.48), (0.43, 2.2), (0.47, 1.7), (0.53, 1.3), (0.64, 1.06), (0.66, 1.0), (0.58, 1.0), (0.5, 1.2), (0.42, 2.0), (0.0, 2.3)]
bm = bmesh.new()
n = 28
rows = [[bm.verts.new(c + V((math.cos(k / n * math.tau) * r, math.sin(k / n * math.tau) * r, z))) for k in range(n)] for r, z in bell[1:-1]]
for a, b in zip(rows, rows[1:]):
    for k in range(n):
        bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
bm.faces.new(rows[0])
bm.faces.new(rows[-1])
put('bronze', bm)
for z, r in ((2.24, 0.45), (1.66, 0.5), (1.24, 0.575)):
    tube('bronze', [c + V((math.cos(k / n * math.tau) * r, math.sin(k / n * math.tau) * r, z)) for k in range(n + 1)], [0.022] * (n + 1), 4, up=Z)
for i in range(3):
    for k in range(12):
        a = k * math.tau / 12
        ball('bronze', c + V((math.cos(a) * 0.47, math.sin(a) * 0.47, 1.78 + i * 0.15)), 0.035, n=1)
tube('iron', [c + V((-0.16, 0, 2.58)), c + V((-0.1, 0, 2.86)), c + V((0.1, 0, 2.86)), c + V((0.16, 0, 2.58))], [0.05] * 4, 5, up=Y)
shape('cloudbell', weight=1.4, far=0.2)
tube('post', [V((-0.43, 0, 0)), V((-0.36, 0, 0)), V((0.36, 0, 0)), V((0.43, 0, 0))], [0.1, 0.12, 0.12, 0.1], 10)
for x in (-0.3, 0.3):
    tube('gold', [V((x - 0.03, 0, 0)), V((x + 0.03, 0, 0))], [0.135, 0.135], 10)
shape('striker', weight=1.6)
tube('rope', [V((0, 0, 0)), V((0, 0, -1.0))], [0.018, 0.018], 5)
shape('bellrope', weight=0.5)
t = R - 0.22
column(t, -t, 0, H, 0.12, base='stone')
for z, h, q in ((H - 0.5, 0.24, 'green'), (H - 0.16, 0.26, 'blue')):
    lintel(-t, t, t, z, h, q, 0.2, None, turned(math.pi))
for x in (-1.2, 0, 1.2):
    dou(x, -t, H - 0.03, 0.58, math.pi)
for s in (-1, 1):
    scroll('trim', s * (t - 0.27), -t, H - 0.8, 0.16, s, thick=0.045, n=8)
side_roof(4, 3.15, 0.12, H + 0.26, 2.1, 0.75, 0.25, 'trim', None, 4, 'tile', True)
shape('bell_side', weight=1.0)
tube('gold', [V((0, 0, z)) for z in (0, 0.1, 0.24, 0.34, 0.5, 0.64, 0.82)], [0.26, 0.32, 0.16, 0.22, 0.26, 0.14, 0.02], 12)
shape('bell_crown', weight=1.6)
floor(0, (cy - R + G + 0.35) / 2, R, (G + 0.35 - cy + R) / 2, 0.02)
solid(0, cy - R + 0.07, R, 0.08, 1.0)
for s in (-1, 1):
    solid(s * (R - 0.07), cy, 0.08, R, 1.0)
solid(0, cy, 0.62, 0, 2.6, 0, 0.9)
lamp(0, cy, 2.75, 10)
gather('bellhouse', [('bell_floor', M())] + [('bell_side', move((0, cy, 0)) @ turned(k * Q)) for k in range(4)] + [('bell_crown', move((0, cy, H + 0.26 + 2.0)))], far=0.14)

# The gate at the foot of the stairs.
W, D, H = 1.75, 0.5, 2.9
for s in (-1, 1):
    box('stone', (s * W, 0, 0.12), (0.62, 1.5, 0.5), (0.85, 0.9), 0.05)
    column(s * W, 0, 0.3, H, 0.13, base='stone')
    for q in (-1, 1):
        tube('beam', [V((s * W, q * 0.62, 0.3)), V((s * W, q * 0.1, 1.5))], [0.06, 0.055], 6)
    scroll('trim', s * (W - 0.26), 0, H - 0.8, 0.15, s, thick=0.045, n=8)
    lantern(s * (W + 0.62), 0, 1.95, 0.17)
    box('beam', (s * (W + 0.35), 0, 2.36), (0.7, 0.09, 0.1), w=0.01)
    tube('iron', [V((s * (W + 0.62), 0, 2.34)), V((s * (W + 0.62), 0, 2.2))], [0.012, 0.012], 4)
lintel(-W, W, -0.02, H - 0.5, 0.24, 'green', 0.22)
lintel(-W, W, -0.02, H - 0.14, 0.26, 'blue', 0.24)
box('dark', (0, -0.18, H - 0.32), (2.5, 0.08, 0.5), w=0.02)
for s in (-1, 1):
    box('gold', (0, -0.2, H - 0.32 + s * 0.28), (2.66, 0.12, 0.08), w=0.02)
    box('gold', (s * 1.29, -0.2, H - 0.32), (0.08, 0.12, 0.62), w=0.02)
glyph('HANGING CLOISTER', 0.25, [move((0, -0.225, H - 0.32)) @ M.Rotation(Q, 4, 'X')], 2, 2.3)
shape('gate_posts', weight=1.6)
roof(0, W + 0.75, W + 0.2, D + 0.75, H + 0.12, 0.85, 0.4, True, wall=(W, D), step=0.25, colours=('green', 'trim'), beasts=(0.12, 0.26), under='under', sweep=1.3, tiles=TILE)
shape('gate_roof', 'xy', weight=1.2)
for s in (-1, 1):
    solid(s * W, 0, 0.3, 0.7, H)
    lamp(s * (W + 0.62), 0, 1.95, 9)
gather('gateway', [('gate_posts', M()), ('gate_roof', M())], far=0.14)

image = bpy.data.images.new('cloister', SIZE, SIZE)
wood = dict(edge=0.65, tone=0.12)
teal = ('#22584e', '#33806c', '#8cc8a4', '#12332e')
MATS = {
    'board': paint(image, 'board', '#7a5a40', '#987353', '#c09a74', '#3f2c1e', stretch=(2, 0.5, 2), edge=0.6, tone=0.24),
    'under': paint(image, 'under', '#6b4632', '#86593e', '#ad7c56', '#38241a', stretch=(2, 0.5, 2), **wood),
    'beam': paint(image, 'beam', '#5f2c20', '#7c3d2c', '#a8634a', '#2f1610', stretch=(0.5, 1.6, 1.6), **wood),
    'post': paint(image, 'post', '#94291c', '#b43d2b', '#d8694a', '#481710', stretch=(2.0, 2.0, 0.3), **wood),
    'panel': paint(image, 'panel', '#9a3024', '#b54332', '#d06a4c', '#4c1912', stretch=(0.8, 0.8, 0.8), edge=0.4, tone=0.03),
    'door': paint(image, 'door', '#7a2a1c', '#963c2a', '#c26c4c', '#38140d', stretch=(2.4, 2.4, 0.3), edge=0.7, tone=0.05),
    'trim': paint(image, 'trim', '#b9852f', '#deac4a', '#ffe6a2', '#6f4c1b', edge=0.9, tone=0.05),
    'gold': paint(image, 'gold', '#b9812a', '#e6b24a', '#fff0b4', '#6e4715', edge=1.0, tone=0.04, deep=0.2),
    'bronze': paint(image, 'bronze', '#4a5f4c', '#7c6f42', '#c9a866', '#28332a', edge=0.9, tone=0.1),
    'iron': paint(image, 'iron', '#2a2c30', '#3f4247', '#7f858c', '#15161a', edge=0.8, tone=0.06),
    'tile': paint(image, 'tile', *teal, edge=0.75, tone=0.22, bands=(1, 2.9)),
    'tileside': paint(image, 'tileside', *teal, edge=0.75, tone=0.22, bands=(0, 2.9)),
    'blue': paint(image, 'blue', '#1f4f86', '#2d6cac', '#78b2dc', '#122c4c', edge=0.8, tone=0.08),
    'green': paint(image, 'green', '#1f6e55', '#2e8f6b', '#86d0a8', '#12402f', edge=0.8, tone=0.08),
    'stone': paint(image, 'stone', '#87857a', '#a8a596', '#d2cfbf', '#4b4a42', cracks=0.4, edge=0.75, tone=0.18),
    'jade': paint(image, 'jade', '#6fbfa6', '#a4dfc8', '#eafff6', '#3f7f6c', edge=0.8, tone=0.05),
    'red': paint(image, 'red', '#a02a20', '#c23b2c', '#e2684f', '#5f1812', edge=0.4, tone=0.05),
    'silk': paint(image, 'silk', '#c9a252', '#e6c578', '#fff2c4', '#86621f', edge=0.4, tone=0.04, bands=(2, 1.4)),
    'rope': paint(image, 'rope', '#5a4632', '#78603f', '#a58a60', '#33261a', edge=0.6, tone=0.05),
    'dark': paint(image, 'dark', '#122a44', '#1a3a5c', '#33608a', '#0a1626', edge=0.4, tone=0.0),
    'glyph': paint(image, 'glyph', '#eec25e', '#f8d67e', '#fff4c4', '#a5742a', edge=0.5, tone=0.0),
}
finish_set(MATS, OUT, SIZE)
