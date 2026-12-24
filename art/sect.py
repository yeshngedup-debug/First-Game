"""Raises the mountain sect, building by building and level by level.

    blender -b --factory-startup --python art/sect.py -- src/assets/sect.glb

Every building has a piece for each of its levels, `hall1` to `hall3`, `alchemy1` to `alchemy3` and so on. `ruin` and `ruinhall` are the old
foundations where nothing stands yet, `dais` is the lotus under the heart crystal. After Wudang's Purple Cloud Temple: one axis, a red hall
under two roofs of green glaze on terraces of pale stone, lesser houses to either side. Metres, z up, front towards -y, the ground at z = 0.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dragon import dragon, head
from halls import (GREAT, PANE, PEARL, Q, RED, SIDE, M, V, X, Y, Z, column, dou, flight, great_hall, great_items, great_notes, lantern, lattice, lintel, move, noted, rail,
                   ring, side_hall, side_notes, turned)
from kit import DRAFT, MADE, NOTES, ball, box, finish_set, floor, gather, lamp, paint, put, ramp, roofing, shape, solid, tube
from timber import glyph, lay, plate, roof, scroll, sheet, spike

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 4096 // (2 if DRAFT else 1)
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(8)
MADE.update(sea=8, seaside=8, slate=8, slateside=8, white=2, floor=2, inlay=11, moss=9, brick=1)
SEA, SLATE = ('sea', 'seaside'), ('slate', 'slateside')
# Fire burns by day too; paper and lanterns are lit at dusk.
FIRE, RUNE = 'lit #ff481c', 'lit #7fe0ff'
around = lambda n, a0=0.0: [a0 + i * math.tau / n for i in range(n)]
polar = lambda a, r, z=0.0: V((math.cos(a) * r, math.sin(a) * r, z))


def prism(kind, pts, x0, x1):
    """An upright slab with the outline `pts` in y and z, from x0 to x1."""
    bm = bmesh.new()
    a, b = ([bm.verts.new((x, *p)) for p in pts] for x in (x0, x1))
    bm.faces.new(a)
    bm.faces.new(b)
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        bm.faces.new((a[i], a[j], b[j], b[i]))
    put(kind, bm)


def torus(kind, c, r, w, n=32, sides=5, up=Z, a0=0.0, a1=math.tau, flat=1.0):
    """A ring about `up`, or a part of one."""
    m = Z.rotation_difference(up).to_matrix()
    tube(kind, [V(c) + m @ polar(a0 + (a1 - a0) * k / n, r) for k in range(n + 1)], [w] * (n + 1), sides, flat, None, V(up))


def round_wall(kind, r0, z0, r1, z1, n, up):
    """The face between two level circles."""
    lay(kind, sheet('', [[polar(k * math.tau / n, r, z) for k in range(n + 1)] for r, z in ((r0, z0), (r1, z1))])[1], up) if abs(z1 - z0) < 1e-6 else put(kind, sheet('', [[polar(k * math.tau / n, r, z) for k in range(n + 1)] for r, z in ((r0, z0), (r1, z1))])[1])


# Terraces --------------------------------------------------------------------------------------------------------------
# A terrace is laid of pieces: its edge comes 2.5 m at a time, one terrace high, with the rail on top. They face -y.
T, U = 1.3, 2.5
lay('stone', sheet('', [[V((x, 0, z)) for x in (-U / 2, U / 2)] for z in (0, T)])[1], -Y)
box('white', (0, -0.08, 0.13), (U, 0.3, 0.26), w=0)
box('white', (0, -0.1, T - 0.11), (U, 0.36, 0.22), w=0)
box('white', (-U / 2, -0.03, T / 2), (0.34, 0.16, T), w=0)
for s in (-1, 1):
    scroll('white', s * 0.42, -0.03, 0.66, 0.24, s, thick=0.055, n=8, tail=0.42)
rail(V((-U / 2, 0.06, T)), V((U / 2, 0.06, T)), U, last=False)
shape('edge', weight=0.9)
# A corner: the last post of the rail, and a dragon that spouts the rain.
rail(V((0, 0.06, T)), V((0.02, 0.06, T)), 9, last=False)
head('white', V((-0.06, -0.06, T - 0.28)), V((-1, -1, 0.1)), Z, 0.17, 1, False)
shape('corner', weight=1.2)
rail(V((0, 0, 0)), V((0.02, 0, 0)), 9, last=False)
shape('post', weight=1.2)
lay('paving', sheet('', [[V((x, y, 0)) for x in (-2.5, 0, 2.5)] for y in (-2.5, 0, 2.5)])[1], Z)
shape('flag', weight=0.6)


def cheek(x, wide, y0, y1, z0, z1, posts=True):
    """The wall along the side of a stair that falls from (y0, z0) to (y1, z1), with its rail."""
    prism('stone', [(y0, z1 - 0.1), (y1 - 0.5, z1 - 0.1), (y1 - 0.5, z1 + 0.12), (y0, z0 + 0.12)], x - wide / 2, x + wide / 2)
    if posts:
        rail(V((x, y1 - 0.34, z1 + 0.1)), V((x, y0 + 0.02, z0 + 0.1)), 1.5, last=False)


# The great stair, one terrace high: two flights, and between them the way of the dragon, which nobody walks.
for s in (-1, 1):
    flight(s * 2.85, -U, 0, 0, T, 3.1, 8)
    cheek(s * 4.72, 0.5, 0, -U, T, 0)
prism('white', [(0, 0), (-U - 0.1, 0), (-U - 0.1, 0.1), (0, T + 0.1)], -1.3, 1.3)
slope = V((0, U, T)).normalized()
lift = V((0, -T, U)).normalized()
for s in (-1, 1):
    tube('white', [V((s * 1.2, -U - 0.05, 0.14)), V((s * 1.2, 0, T + 0.14))], [0.09, 0.09], 5)
p = [V((0.62 * math.sin(t / 25 * 9.4) * (1 - 0.35 * t / 25), -U + 0.16 + 1.9 * t / 25, 0.17 + (0.16 + 1.9 * t / 25) * T / U)) for t in range(26)]
dragon('white', p, [lift] * 26, 0.105, (0.3, 0.45, 0.66, 0.8), 6, slope + lift * 0.08, 2, 1)
shape('stair', weight=1.1)
flight(0, -U, 0, 0, T, 1.9, 8)
for s in (-1, 1):
    cheek(s * 1.1, 0.34, 0, -U, T, 0)
shape('stairlet', 'x', weight=1.0)


def terrace(tiers, stairs, lets=()):
    """The pieces of terraces one on the other, given as (half width, half depth) from the lowest, with stairs at the front and small ones at `lets`."""
    items = []
    for k, (w, d) in enumerate(tiers):
        z = k * T
        up = move((0, 0, z))
        nx, ny = round(2 * w / U), round(2 * d / U)
        for i in range(nx):
            x = -w + (i + 0.5) * U
            if not (stairs and abs(x) < 5) and not any(abs(abs(x) - q) < 1 for q in lets):
                items.append(('edge', up @ move((x, -d, 0))))
            items.append(('edge', up @ move((x, d, 0)) @ turned(2 * Q)))
        for i in range(ny):
            y = -d + (i + 0.5) * U
            items += [('edge', up @ move((w, y, 0)) @ turned(Q)), ('edge', up @ move((-w, y, 0)) @ turned(-Q))]
        items += [('corner', up @ move((sx * w, sy * d, 0)) @ turned(a)) for sx, sy, a in ((-1, -1, 0), (1, -1, Q), (1, 1, 2 * Q), (-1, 1, -Q))]
        inner = tiers[k + 1] if k + 1 < len(tiers) else None
        for i in range(math.ceil(w / 2.5)):
            for j in range(math.ceil(d / 2.5)):
                x, y = -w + 2.5 + i * 5, -d + 2.5 + j * 5
                if not (inner and abs(x) + 2.5 <= inner[0] and abs(y) + 2.5 <= inner[1]):
                    items.append(('flag', up @ move((min(x, w - 2.5), min(y, d - 2.5), T + 0.004 * ((i + j) % 2)))))
        if stairs:
            items.append(('stair', up @ move((0, -d, 0))))
        items += [('stairlet', up @ move((s * q, -d, 0))) for q in lets for s in (-1, 1)]
    return items


def terrace_notes(tiers, stairs, lets=()):
    for k, (w, d) in enumerate(tiers):
        z = k * T
        floor(0, 0, w, d, z + T)
        for s in (-1, 1):
            solid(s * w, 0, 0.2, d, z + T + 1.0, 0, z - 0.1)
            # Along the front, from gap to gap.
            cuts = sorted([0.0 if not stairs else 4.95] + [c for q in lets for c in (q - 1.25, q + 1.25)] + [w])
            for a, b in zip(cuts[::2], cuts[1::2]):
                solid(s * (a + b) / 2, -d, (b - a) / 2, 0.2, z + T + 1.0, 0, z - 0.1)
            for x, hw in ([(4.72, 0.26)] if stairs else []) + [(q + e, 0.2) for q in lets for e in (-1.1, 1.1)]:
                for i in range(2):
                    solid(s * x, -d - U * (i + 0.5) / 2, hw, U / 4, z + T * (1 - i / 2) + 0.95, 0, z - 0.1)
        solid(0, d, w, 0.2, z + T + 1.0, 0, z - 0.1)
        if stairs:
            ramp(0, -d - U / 2, 4.6, U / 2 + 0.04, z, z + T)
        for q in lets:
            for s in (-1, 1):
                ramp(s * q, -d - U / 2, 1.0, U / 2 + 0.04, z, z + T)


# The sect hall ---------------------------------------------------------------------------------------------------------
# First a hall of seven bays on a plinth; then the great hall on a terrace; then the same, larger, with a third roof and a second terrace.
S1, S3 = 1.15, 1.25
side_hall(S1, SEA)
for s in (-1, 1):
    box('gold', (0, -SIDE.D - 0.34, SIDE.H - 0.05 + s * 0.4), (2.76, 0.16, 0.1), w=0.02)
    box('gold', (s * 1.3, -SIDE.D - 0.34, SIDE.H - 0.05), (0.1, 0.16, 0.86), w=0.02)
box('dark', (0, -SIDE.D - 0.32, SIDE.H - 0.05), (2.5, 0.1, 0.72), w=0.02)
glyph('CLOUDREST', 0.38, [move((0, -SIDE.D - 0.38, SIDE.H - 0.05)) @ M.Rotation(Q, 4, 'X')], 2, 2.2)
shape('hallsign', weight=1.5, scale=S1)
up = 0.78 * S1
noted(side_notes, S1, z=up)
gather('hall1', [(n, move((0, 0, up))) for n in ('side_quarter', 'side_front', 'hallsign')], far=0.14)
great_hall(S3, SEA, 'CLOUDREST HALL')
K2 = 0.82
TWO, THREE = [(17.5, 11.25)], [(22.5, 15.0), (20.0, 12.5)]
noted(great_notes, S3 * K2, 2, z=T)
terrace_notes(TWO, True)
gather('hall2', terrace(TWO, True) + [(n, move((0, 0, T)) @ m) for n, m in great_items(S3, 2, K2)], far=0.1)
noted(great_notes, S3, 3, z=2 * T)
terrace_notes(THREE, True, (13.75,))
gather('hall3', terrace(THREE, True, (13.75,)) + [(n, move((0, 0, 2 * T)) @ m) for n, m in great_items(S3, 3)], far=0.09)

# Bell and drum ---------------------------------------------------------------------------------------------------------
# A battered block of stone with a gateway through it each way, and on it an open storey under two roofs. One side of each part.
B0, B1, BH = 3.35, 2.95, 4.0
wall = lambda u, t: V((u * (B0 + (B1 - B0) * t), -(B0 + (B1 - B0) * t), BH * t))
lay('stone', sheet('', [[wall(u, t) for u in (-1, -0.5, 0, 0.5, 1)] for t in (0, 0.33, 0.66, 1)])[1], -Y)
box('white', (0, -B0 - 0.05, 0.2), (2 * B0 + 0.4, 0.34, 0.4), w=0)
box('white', (0, -B1 - 0.14, BH - 0.14), (2 * B1 + 0.6, 0.5, 0.28), w=0)
for s in (-1, 1):
    for i in range(6):
        t = (i + 0.5) / 6
        c = wall(s * 0.985, t)
        box('white', (c.x - s * (0.22 if i % 2 else 0.1), c.y - 0.02, c.z), (0.66 if i % 2 else 0.42, 0.16, BH / 6 - 0.05), w=0)
arch = [V((s, z)) for s, z in ((-0.95, 0.4), (-0.95, 1.75))] + [V((-math.cos(a) * 0.95, 1.75 + math.sin(a) * 0.95)) for a in [k * math.pi / 8 for k in range(1, 8)]] + [V((0.95, 1.75)), V((0.95, 0.4))]
face = lambda q, out: V((q.x, -(B0 + (B1 - B0) * q.y / BH) - out, q.y))
bm = bmesh.new()
bm.faces.new([bm.verts.new(face(q, 0.03)) for q in arch])
lay('dark', bm, -Y)
tube('white', [face(q, 0.06) for q in arch], [0.15] * len(arch), 5, 1, None, Y)
for x in (-0.46, 0.46):
    box('door', (x, -B0 + 0.07, 1.36), (0.86, 0.1, 1.9), w=0)
    for i in range(3):
        for k in range(4):
            ball('gold', (x + (i - 1) * 0.24, -B0 - 0.0, 0.7 + k * 0.42), 0.045, n=1)
rail(V((-B1 - 0.05, -B1 - 0.12, BH)), V((B1 + 0.05, -B1 - 0.12, BH)), 1.5, last=False)
shape('keep', weight=0.8)
ring('belfry', 4, 2.3, 3.0, 3.75, 1.75, 1.0, 0.8, 0.28, 1, weight=1.0, coat='sea', open_=True)
ring('lantern', 4, 1.55, 1.25, 2.95, 0.1, 2.3, 0.75, 0.28, 1, 0.4, weight=1.0, coat='sea', segs=5)
FB = BH + 3.0 + 0.42 + 1.0 - 0.14
FT = FB + 1.25 + 0.42 + 2.3
lay('board', sheet('', [[V((x, y, BH + 0.02)) for x in (-2.9, 2.9)] for y in (-2.9, 2.9)])[1], Z)
lay('green', sheet('', [[V((x, y, BH + 2.95)) for x in (-2.3, 2.3)] for y in (-2.3, 2.3)])[1], -Z)
for i in range(-1, 2):
    box('blue', (i * 1.15, 0, BH + 2.88), (0.14, 4.6, 0.14), w=0)
    box('blue', (0, i * 1.15, BH + 2.88), (4.6, 0.14, 0.14), w=0)
tube('gold', [V((0, 0, FT + q)) for q in (-0.1, 0.12, 0.34, 0.5, 0.72, 0.9, 1.35)], [0.34, 0.42, 0.2, 0.3, 0.32, 0.13, 0.02], 10)
shape('tower_mid', weight=0.9)
# The bell: bronze, with bosses in rows, hung from a loop of two dragons.
z0 = BH + 0.62
tube('bronze', [V((0, 0, z0 + z)) for z in (0, 0.05, 0.12, 0.5, 1.1, 1.55, 1.78, 1.86)], [0.98, 0.99, 0.93, 0.84, 0.77, 0.7, 0.5, 0.12], 24)
for z, r in ((0.16, 0.93), (0.62, 0.84), (1.5, 0.73)):
    torus('gold', (0, 0, z0 + z), r, 0.035, 24, 4)
for k in range(4):
    for j in range(3):
        for i in range(3):
            a = k * Q + (i - 1) * 0.28
            ball('gold', polar(a, 0.79 - j * 0.03, z0 + 0.82 + j * 0.24), 0.06, n=1)
torus('bronze', (0, 0, z0 + 2.0), 0.17, 0.05, 12, 6, Y)
box('post', (0, 0, BH + 2.72), (4.4, 0.3, 0.3), w=0.02)
tube('post', [V((-1.9, 0, z0 + 0.45)), V((-1.05, 0, z0 + 0.45))], [0.12, 0.12], 8)
for x in (-1.7, -1.25):
    tube('beam', [V((x, 0, z0 + 0.5)), V((x, 0, BH + 2.7))], [0.02, 0.02], 4)
shape('bell', weight=1.0)
# The drum on its stand, studded, painted with the turning of dark and bright.
z0 = BH + 1.62
tube('red', [V((0, y, z0)) for y in (-0.72, -0.5, 0, 0.5, 0.72)], [0.88, 1.02, 1.08, 1.02, 0.88], 22, 1, None, Z)
for s in (-1, 1):
    plate('wall', V((0, s * 0.73, z0)), 0.88, V((0, s, 0)), 22)
    torus('gold', (0, s * 0.72, z0), 0.88, 0.05, 24, 5, Y)
    torus('dark', (0, s * 0.735, z0), 0.4, 0.02, 20, 4, Y)
    plate('dark', V((0, s * 0.745, z0 + 0.19)), 0.17, V((0, s, 0)), 12)
    plate('red', V((0, s * 0.745, z0 - 0.19)), 0.17, V((0, s, 0)), 12)
    for k in range(22):
        o = polar(k * math.tau / 22, 0.94)
        ball('gold', (o.x, s * 0.6, z0 + o.y), 0.045, n=1)
for s in (-1, 1):
    tube('post', [V((s * 1.25, 0, BH + 0.05)), V((s * 1.2, 0, z0 + 0.2)), V((s * 1.28, 0, z0 + 1.0))], [0.1, 0.1, 0.07], 6)
    ball('gold', (s * 1.3, 0, z0 + 1.06), 0.1, n=1)
    box('post', (s * 1.25, 0, BH + 0.1), (0.22, 1.5, 0.2), w=0.02)
    box('post', (0, s * 0.5, BH + 0.42), (2.5, 0.14, 0.2), w=0.02)
shape('drum', weight=1.0)
for name, heart in (('belltower', 'bell'), ('drumtower', 'drum')):
    solid(0, 0, B0 - 0.1, B0 - 0.1, BH + 0.9)
    floor(0, 0, B1, B1, BH + 0.02)
    roofing(0, 0, 3.75, 3.75, BH + 3.55, 1.0, 2.0, 2.0)
    roofing(0, 0, 2.95, 2.95, FB + 1.8, 2.3, 2.85, 2.85)
    lamp(0, 0, BH + 2.2, 11)
    gather(name, [(n, move((0, 0, z)) @ turned(i * Q)) for n, z in (('keep', 0), ('belfry', BH), ('lantern', FB)) for i in range(4)] + [('tower_mid', M()), (heart, M())], far=0.12)


# Round platforms -------------------------------------------------------------------------------------------------------
def stage(name, n, r, h, rim='white', gap=0.0):
    """One side of a platform with `n` sides, `r` to the middle of each: `name`, and `name_rail` for the balustrade along it."""
    t = math.tan(math.pi / n)
    lay('stone', sheet('', [[V((u * (r + 0.1 - 0.1 * z / h) * t, -r - 0.1 + 0.1 * z / h, z)) for u in (-1, 0, 1)] for z in (0, h)])[1], -Y)
    box(rim, (0, -r - 0.12, 0.11), (2 * (r + 0.16) * t, 0.26, 0.22), w=0)
    box(rim, (0, -r - 0.08, h - 0.1), (2 * (r + 0.14) * t, 0.36, 0.2), w=0)
    for s in (-1, 1):
        scroll('white', s * 0.5, -r - 0.09, h * 0.52, h * 0.19, s, thick=0.05, n=8, tail=0.5)
    lay('paving', sheet('', [[V((u * q * t, -q, h + 0.005)) for u in (-1, 1)] for q in (r, r * 0.55, 0.02)])[1], Z)
    shape(name, weight=0.8)
    a, b = V((-(r - 0.08) * t, -r + 0.08, h)), V(((r - 0.08) * t, -r + 0.08, h))
    rail(a, b, 1.7, last=False)
    shape(name + '_rail', weight=0.9)


def stage_notes(n, r, h, gaps=(0,)):
    floor(0, 0, r / math.cos(math.pi / n) * 0.985, 0, h)
    for i in range(n):
        a = i * math.tau / n
        solid(math.sin(a) * r, -math.cos(a) * r, r * math.tan(math.pi / n), 0.22, h * 0.55 if i in gaps else h + 1.0, a)


def steps(name, r, h, w, n):
    """Stairs up to such a platform: from the ground at y = -r - run, with a low wall to each side."""
    run = n * 0.34
    flight(0, -r - run, -r, 0, h, w, n)
    for s in (-1, 1):
        prism('white', [(-r, -0.1), (-r - run - 0.3, -0.1), (-r - run - 0.3, 0.2), (-r, h + 0.2)], s * (w / 2 + 0.16) - 0.16, s * (w / 2 + 0.16) + 0.16)
        ball('white', (s * (w / 2 + 0.16), -r - run - 0.12, 0.38), 0.24, n=2)
    shape(name, weight=0.9)


def steps_notes(r, h, w, n):
    ramp(0, -r - n * 0.17, w / 2 + 0.05, n * 0.17 + 0.05, 0, h)


# The alchemy hall ------------------------------------------------------------------------------------------------------
# Eight sides, one storey more with each level, and a gilded gourd on top. Where a storey is the last its roof closes to a point.
AR, AH = 6.3, 1.05
stage('alc_base', 8, AR, AH)
steps('alc_steps', AR + 0.05, AH, 3.6, 6)
ALC = [(4.4, 3.5, 6.35, 3.3, 1.55, 3.7, 2), (3.2, 2.1, 4.95, 2.15, 1.35, 3.0, 1), (2.05, 1.9, 3.7, 0.1, 2.4, 2.4, 1)]
for i, (r, h, out, inn, rise, tall, win) in enumerate(ALC):
    if i < 2:
        ring(f'alc{i + 1}', 8, r, h, out, inn, rise, 0.62, 0.29, win, 0.6 if i else 0, weight=0.95, coat='sea', segs=4)
    ring(f'alc{i + 1}p', 8, r, h, out, 0.1, tall, 0.62, 0.29, win, 0.6 if i else 0, weight=0.95, coat='sea', segs=6)
r = ALC[0][0]
box('post', (0, -r - 0.1, 1.42), (2.7, 0.3, 2.84), w=0.02)
for s in (-1, 1):
    box('door', (s * 0.6, -r - 0.26, 1.3), (1.12, 0.08, 2.5), w=0.02)
    box('trim', (s * 0.6, -r - 0.31, 0.62), (0.8, 0.04, 0.7), w=0)
    for i in range(5):
        box('trim', (s * 0.6 + (i - 2) * 0.2, -r - 0.31, 1.78), (0.025, 0.04, 1.3), w=0)
    for i in range(7):
        box('trim', (s * 0.6, -r - 0.31, 1.2 + i * 0.2), (0.86, 0.04, 0.025), w=0)
    ball('gold', (s * 0.16, -r - 0.34, 1.25), 0.07, n=1)
    lantern(s * 1.72, -r - 0.62, 2.35, 0.24)
box('dark', (0, -r - 0.42, 3.06), (2.3, 0.1, 0.62), w=0.02)
for s in (-1, 1):
    box('gold', (0, -r - 0.44, 3.06 + s * 0.35), (2.5, 0.14, 0.09), w=0.02)
    box('gold', (s * 1.2, -r - 0.44, 3.06), (0.09, 0.14, 0.74), w=0.02)
glyph('ELIXIRS', 0.32, [move((0, -r - 0.48, 3.06)) @ M.Rotation(Q, 4, 'X')], 2, 2.0)
shape('alc_door', weight=1.3)
# The gourd every elixir master carries, as tall as its owner, on a lotus.
tube('gold', [V((0, 0, z)) for z in (-0.25, 0, 0.16, 0.3, 0.5, 0.85, 1.15, 1.32, 1.5, 1.75, 1.95, 2.08, 2.3)], [0.3, 0.5, 0.36, 0.3, 0.56, 0.66, 0.52, 0.28, 0.36, 0.42, 0.3, 0.1, 0.05], 14)
torus('red', (0, 0, 1.32), 0.3, 0.05, 14, 5)
for a in around(8):
    spike('gold', polar(a, 0.34, 0.02), polar(a, 0.7, 0.36), 0.13, 5)
ball('lit #8dffc4', (0, 0, 2.42), 0.13, n=2)
shape('gourd', weight=1.3)


def tiers(kinds, plan, n, z0, notes=True, thick=0.22):
    """Storeys set one on the other: every one but the last with its open skirt of roof, the last with the pointed one. Gives the pieces and the height of the tip."""
    items, z = [], z0
    for i, name in enumerate(kinds):
        r, h, out, inn, rise, tall, _ = plan[i]
        last = i == len(kinds) - 1
        items += [(name, move((0, 0, z)) @ turned(k * math.tau / n)) for k in range(n)]
        if notes:
            roofing(0, 0, out * 1.03, 0, z + h + 0.55, tall if last else rise, out - (0.1 if last else inn), 0)
        z += h + 0.42 + (tall if last else rise - thick)
    return items, z


for lv in (1, 2, 3):
    noted(stage_notes, 8, AR, AH)
    noted(steps_notes, AR, AH, 3.6, 6)
    items, tip = tiers([f'alc{i + 1}' for i in range(lv - 1)] + [f'alc{lv}p'], ALC, 8, AH)
    solid(0, 0, 4.55, 0, tip - 1)
    for s in (-1, 1):
        lamp(s * 1.72, -5.0, AH + 2.3, 10)
    gather(f'alchemy{lv}', [('alc_base', turned(i * Q / 2)) for i in range(8)] + [('alc_base_rail', turned(i * Q / 2)) for i in range(1, 8)] + [('alc_steps', M()), ('post', move((-(AR - 0.08) * math.tan(Q / 4), -AR + 0.08, AH))), ('alc_door', move((0, 0, AH))), ('gourd', move((0, 0, tip - 0.1)))] + items, far=0.12)

# The meditation pavilion -----------------------------------------------------------------------------------------------
# Six sides, open to the wind, on a lotus of white stone.
PR, PH = 5.2, 1.0
stage('pav_base', 6, PR, PH)
steps('pav_steps', PR + 0.05, PH, 3.2, 6)
PAV = [(3.7, 3.4, 5.6, 2.45, 1.5, 3.4, 1), (2.35, 2.3, 4.05, 1.35, 1.25, 2.7, 1), (1.3, 1.9, 2.95, 0.1, 2.2, 2.2, 1)]
for i, (r, h, out, inn, rise, tall, win) in enumerate(PAV):
    if i < 2:
        ring(f'pav{i + 1}', 6, r, h, out, inn, rise, 0.85, 0.28, win, 0.55 if i else 0, weight=1.0, coat='sea', open_=True, segs=4)
    ring(f'pav{i + 1}p', 6, r, h, out, 0.1, tall, 0.85, 0.28, win, 0.55 if i else 0, weight=1.0, coat='sea', open_=True, segs=6)
# A seat runs between the columns, with a rail to lean on.
r, t = 3.7, math.tan(math.pi / 6)
for z, y, d, q in ((0.46, 0.2, 0.5, 0.07), (0.23, 0.05, 0.08, 0.4)):
    box('board', (0, -r + y, z), (2 * r * t - 0.4, d, q), w=0)
for i in range(9):
    x = (i - 4) * 0.42
    tube('beam', [V((x, -r - 0.04, 0.5)), V((x, -r - 0.18, 0.72)), V((x, -r - 0.24, 0.98))], [0.022] * 3, 4)
tube('beam', [V((-r * t + 0.15, -r - 0.24, 1.0)), V((r * t - 0.15, -r - 0.24, 1.0))], [0.045, 0.045], 5)
shape('pav_seat', weight=1.0)
# What hangs and stands inside: a lotus to sit on, a table for the lute, veils, a ceiling of clouds.
for ring_, (n, r, h, tilt) in enumerate(((14, 1.0, 0.34, 0.7), (14, 0.86, 0.44, 0.4))):
    for a in around(n, ring_ * 0.22):
        o, up_ = polar(a, 1), Z
        tube('jade' if ring_ else 'white', [o * (r * 0.62) + Z * 0.02, o * (r * 0.95) + Z * h * 0.4, o * (r * (1.05 + 0.12 * tilt)) + Z * h * 0.85, o * (r * (1.0 + 0.2 * tilt)) + Z * h * 1.15], [0.12, 0.2, 0.15, 0.01], 6, 0.35, None, o)
tube('silk', [V((0, 0, z)) for z in (0.02, 0.3, 0.36, 0.4)], [0.74, 0.74, 0.66, 0.1], 18)
torus('gold', (0, 0, 0.33), 0.72, 0.035, 20, 5)
lay('board', sheet('', [[polar(k * math.tau / 6 + Q / 3 * 0, q, 0.012) for k in range(7)] for q in (0.05, 4.15)])[1], Z)
for s in (-1, 1):
    tube('bronze', [V((s * 1.7, 1.1, z)) for z in (0, 0.1, 0.5, 0.62, 0.72)], [0.2, 0.12, 0.06, 0.18, 0.22], 10)
    ball('lit #ffb45c', (s * 1.7, 1.1, 0.8), 0.07, (1, 1, 1.6), 1)
shape('pav_heart', weight=1.4)
lay('green', sheet('', [[polar(k * math.tau / 6, q, 3.3) for k in range(7)] for q in (0.05, 4.1)])[1], -Z)
for k in range(3):
    a = k * math.pi / 3
    tube('blue', [polar(a, 4.1, 3.24), polar(a + math.pi, 4.1, 3.24)], [0.08, 0.08], 4)
torus('gold', (0, 0, 3.22), 1.3, 0.06, 24, 5)
torus('gold', (0, 0, 3.22), 2.3, 0.05, 24, 5)
lantern(0, 0, 2.35, 0.34)
shape('pav_ceiling', weight=0.8)
lay('board', sheet('', [[polar(k * math.tau / 6, q, 0.0) for k in range(7)] for q in (0.05, 3.3)])[1], Z)
lay('green', sheet('', [[polar(k * math.tau / 6, q, -0.12) for k in range(7)] for q in (0.05, 2.6)])[1], -Z)
shape('pav_floor', weight=0.5)
tube('gold', [V((0, 0, q)) for q in (-0.15, 0.05, 0.22, 0.4, 0.62, 0.8, 1.3)], [0.3, 0.42, 0.2, 0.3, 0.32, 0.12, 0.02], 12)
ball(PEARL, (0, 0, 0.98), 0.17, n=2)
shape('finial', weight=1.2)
for lv in (1, 2, 3):
    noted(stage_notes, 6, PR, PH)
    noted(steps_notes, PR, PH, 3.2, 6)
    items, tip = tiers([f'pav{i + 1}' for i in range(lv - 1)] + [f'pav{lv}p'], PAV, 6, PH, thick=0.16)
    z = PH
    for i in range(lv - 1):
        z += PAV[i][1] + 0.42 + PAV[i][4] - 0.16
        items.append(('pav_floor', move((0, 0, z)) @ M.Scale(1 if i == 0 else 0.62, 4)))
    for i in range(6):
        a = (i + 0.5) * math.tau / 6
        solid(math.sin(a) * 4.27, -math.cos(a) * 4.27, 0.24, 0, PH + 3.4)
        if i not in (0, 3):
            solid(math.sin(i * math.tau / 6) * 3.7, -math.cos(i * math.tau / 6) * 3.7, 1.9, 0.25, PH + 1.0, i * math.tau / 6, 0.5)
    floor(0, 0, 0.8, 0, PH + 0.4)
    lamp(0, 0, PH + 2.3, 11)
    gather(f'pavilion{lv}', [('pav_base', turned(i * math.tau / 6)) for i in range(6)] + [('pav_base_rail', turned(i * math.tau / 6)) for i in range(1, 6)]
           + [('pav_seat', move((0, 0, PH)) @ turned(i * math.tau / 6)) for i in (1, 2, 4, 5)]
           + [('pav_steps', M()), ('post', move((-(PR - 0.08) * math.tan(math.pi / 6), -PR + 0.08, PH))), ('pav_heart', move((0, 0, PH))), ('pav_ceiling', move((0, 0, PH))), ('finial', move((0, 0, tip - 0.05)))] + items, far=0.13)

# The disciples' quarters -----------------------------------------------------------------------------------------------
def lodge(name, W, D, idp, H, bays, H2, rise, plinth=0.55):
    """A quarter of a plain house under dark tiles, with a gallery all round its upper floor if it has one. Gives the height of its eaves."""
    box('stone', ((W + 0.8) / 2, (D + 0.7) / 2, -plinth / 2), (W + 0.8, D + 0.7, plinth), w=0)
    box('white', ((W + 0.85) / 2, D + 0.72, -0.07), (W + 0.85, 0.16, 0.14), w=0)
    box('white', (W + 0.82, (D + 0.7) / 2, -0.07), (0.16, D + 0.7, 0.14), w=0)
    lay('floor', sheet('', [[V((x, y, 0.005)) for x in (0, W + 0.75)] for y in (0, D + 0.65)])[1], Z)
    top = H + (H2 + 0.14 if H2 else 0)
    for x in bays:
        column(x, D, 0, top, 0.14)
    for z0, h, skin in ((0, H, 'wall'),) + (((H + 0.14, H2, 'wall'),) if H2 else ()):
        box(skin, (W - 0.02, idp / 2, z0 + h / 2), (0.16, idp, h), w=0)
        box(skin, (W / 2, idp - 0.02, z0 + h - 0.28), (W, 0.14, 0.56), w=0)
        box('beam', (W + 0.0, idp / 2, z0 + h * 0.5), (0.2, idp, 0.12), w=0)
        for a, b in zip([-bays[0]] + bays, bays):
            lattice(max(a, 0) + (0.1 if a > 0 else 0), b - 0.1, idp, z0 + 0.03, h - 0.62, 4 if a > 0 else 2, 0.34)
            box('post', (b, idp, z0 + h / 2), (0.18, 0.2, h), w=0)
            lintel(max(a, 0), b, D, z0 + h - 0.16, 0.26, 'green' if a < 0 else 'blue', 0.2)
        lintel(0, D, 0, z0 + h - 0.16, 0.26, 'blue', 0.2, along=W)
    if H2:
        box('board', ((W + 0.32) / 2, (idp + D + 0.32) / 2, H + 0.05), (W + 0.32, D + 0.32 - idp, 0.12), w=0)
        box('beam', ((W + 0.4) / 2, D + 0.36, H + 0.04), (W + 0.4, 0.1, 0.24), w=0)
        box('beam', (W + 0.36, (D + 0.4) / 2, H + 0.04), (0.1, D + 0.4, 0.24), w=0)
        for z, q in ((0.95, 0.055), (0.62, 0.035), (0.16, 0.04)):
            tube('beam', [V((0, D + 0.24, H + 0.1 + z)), V((W + 0.24, D + 0.24, H + 0.1 + z)), V((W + 0.24, 0, H + 0.1 + z))], [q] * 3, 4, 1, None, Z)
        n = round(W / 0.32)
        for i in range(n + 1):
            box('beam', (W * i / n, D + 0.24, H + 0.48), (0.04, 0.04, 0.72), w=0)
        for i in range(round(D / 0.32)):
            box('beam', (W + 0.24, 0.16 + i * 0.32, H + 0.48), (0.04, 0.04, 0.72), w=0)
    for i in range(round(W / 1.0)):
        dou(W * i / round(W / 1.0), D, top - 0.03, 0.62)
    for i in range(round(D / 1.0)):
        dou(W, D * i / round(D / 1.0), top - 0.03, 0.62, -Q)
    dou(W, D, top - 0.03, 0.68, -Q / 2)
    roof(0, W + 1.45, W - 0.75, D + 1.45, top + 0.3, rise, 0.65, False, brk=0.5, wall=(W, D), step=0.29, colours=('beam', 'trim'), beasts=(0.07, 0.18), under='under', sweep=2.6, tiles=SLATE)
    shape(name, 'xy', weight=1.0)
    return top + 0.3


def lodge_notes(W, D, idp, bays, eaves, rise, plinth=0.55, gallery=0.0):
    floor(0, 0, W + 0.78, D + 0.7, 0.02)
    ramp(0, -D - 0.7 - 0.5, 1.2, 0.55, -plinth, 0.02)
    solid(0, 0, W, idp, eaves + 0.4, 0, -plinth)
    for s in (-1, 1):
        for x in bays:
            for q in (-1, 1):
                solid(s * x, q * D, 0.24, 0, eaves, 0, -plinth)
    if gallery:
        floor(0, 0, W + 0.36, D + 0.36, gallery)
    roofing(0, 0, W + 1.45, D + 1.45, eaves + 0.1, rise, 4.4, D + 1.45)
    lamp(0, -D - 0.2, 2.1, 9)


DORM, CELL = (7.4, 3.2, 2.05, 3.1, [1.35, 3.95, 7.4], 2.45, 2.9), (4.2, 2.35, 1.55, 2.75, [1.4, 4.2], 0, 2.2)
dorm_eaves, cell_eaves = lodge('dorm', *DORM), lodge('cell', *CELL)
for n, D, x in (('dorm_step', 3.2, 2.65), ('cell_step', 2.35, 2.8)):
    for i in range(3):
        box('white', (0, -D - 0.88 - i * 0.32, -0.1 - i * 0.18 - 0.2), (2.2, 0.36, 0.4), w=0)
    for s in (-1, 1):
        lantern(s * x, -D - 0.02, 2.0, 0.21)
    shape(n, weight=1.0)
# The wall with the moon gate: white plaster under a little roof, with an opening one steps through.
MG = 1.32
out = [V((-7, 0.0)), V((-7, 2.75))] + [V((x, 2.75)) for x in (-3.5, 0, 3.5)] + [V((7, 2.75)), V((7, 0))]
hole = [V((math.sin(a) * MG, 1.18 - math.cos(a) * MG)) for a in [0.46 + k * (math.tau - 0.92) / 22 for k in range(23)]]
for s in (-1, 1):
    # Each half between the wall's edge and the round opening.
    for q in (-1, 1):
        half = [p for p in hole if p.x * q >= -1e-6]
        half.sort(key=lambda p: p.y)
        rows = [[V((p.x, s * 0.16, max(0, p.y))) for p in half], [V((q * 3.4, s * 0.16, max(0, 2.75 * i / (len(half) - 1)))) for i in range(len(half))], [V((q * 7, s * 0.16, 2.75 * i / (len(half) - 1))) for i in range(len(half))]]
        lay('wall', sheet('', rows)[1], Y * s)
    lay('wall', sheet('', [[V((x, s * 0.16, z)) for x in (-0.5, 0.5)] for z in (hole[11].y - 0.02, 2.75)])[1], Y * s)
    box('stone', (s * 4.05, 0, 0.16), (5.9, 0.46, 0.32), w=0)
    tube('stone', [V((p.x * 1.05, s * 0.18, 1.18 + (p.y - 1.18) * 1.05)) for p in hole], [0.13] * len(hole), 5, 1, None, Y)
    for x in (2.6, 5.4):
        # Windows of tracery on either side.
        for q in (-1, 1):
            plate('dark', V((q * x, s * 0.17, 1.55)), 0.46, Y * s, 6)
            torus('stone', (q * x, s * 0.18, 1.55), 0.47, 0.05, 6, 4, Y)
            for k in range(3):
                a = k * math.pi / 3
                tube('stone', [V((q * x + math.cos(a) * 0.44, s * 0.18, 1.55 + math.sin(a) * 0.44)), V((q * x - math.cos(a) * 0.44, s * 0.18, 1.55 - math.sin(a) * 0.44))], [0.025, 0.025], 4)
    lay('slate', sheet('', [[V((x, s * y, z)) for x in (-7.1, 7.1)] for y, z in ((0.52, 2.78), (0.02, 3.16))])[1], Z)
    lay('under', sheet('', [[V((x, s * y, z)) for x in (-7.1, 7.1)] for y, z in ((0.52, 2.7), (0.1, 2.74))])[1], -Z)
    for i in range(48):
        x = -7.0 + i * 14.0 / 47
        tube('slate', [V((x, s * 0.54, 2.81)), V((x, s * 0.04, 3.2))], [0.075, 0.075], 5, 0.8, None, X)
        plate('trim', V((x, s * 0.56, 2.81)), 0.08, Y * s, 6)
tube('slate', [V((-7.15, 0, 3.24)), V((7.15, 0, 3.24))], [0.13, 0.13], 7)
for s in (-1, 1):
    box('wall', (s * 7, 0, 1.38), (0.36, 0.5, 2.76), w=0)
    tube('trim', [V((s * 7.1, 0, 3.24)), V((s * 7.3, 0, 3.42)), V((s * 7.28, 0, 3.62))], [0.1, 0.06, 0.01], 5)
shape('moonwall', weight=0.9)
# A stone table with four seats, for tea after practice.
tube('stone', [V((0, 0, z)) for z in (0, 0.08, 0.2, 0.6, 0.68)], [0.4, 0.34, 0.2, 0.22, 0.4], 12)
tube('white', [V((0, 0, z)) for z in (0.68, 0.7, 0.78, 0.8)], [0.66, 0.7, 0.7, 0.66], 18)
for a in around(4, 0.5):
    tube('white', [polar(a, 1.15, z) for z in (0, 0.06, 0.24, 0.4, 0.46)], [0.2, 0.23, 0.26, 0.23, 0.19], 10)
shape('teatable', weight=1.0, far=0.4)
for lv in (1, 2, 3):
    # The house stands at the back of its court; the wings look across it.
    noted(lodge_notes, *DORM[:3], DORM[4], dorm_eaves, DORM[6], gallery=DORM[3] + 0.12, y=4.6, z=0.55)
    items = [(n, move((0, 4.6, 0.55))) for n in ('dorm', 'dorm_step')]
    for s in (-1, 1)[:lv - 1]:
        noted(lodge_notes, *CELL[:3], CELL[4], cell_eaves, CELL[6], x=s * 9.4, y=-4.2, z=0.55, turn=-s * Q)
        items += [(n, move((s * 9.4, -4.2, 0.55)) @ turned(-s * Q)) for n in ('cell', 'cell_step')]
    if lv == 3:
        items.append(('moonwall', move((0, -9.4, 0))))
        for s in (-1, 1):
            solid(s * 4.05, -9.4, 2.95, 0.2, 3.1)
    gather(f'quarters{lv}', items, far=0.13)

# The sword forge -------------------------------------------------------------------------------------------------------
# A smithy open to the front, its walls of brick, the chimney through its roof.
W, D, H = 5.4, 3.3, 3.7
for x in (1.9, W):
    column(x, -D, 0, H, 0.17)
    column(x, D, 0, H, 0.17)
column(W, 0, 0, H, 0.17)
box('brick', (W / 2, D - 0.05, 1.7), (W, 0.34, 3.4), w=0)
box('brick', (W - 0.02, D / 2 + 0.2, 0.75), (0.34, D - 0.4, 1.5), w=0)
box('stone', ((W + 0.9) / 2, 0, -0.19), (W + 0.9, 2 * D + 1.6, 0.4), w=0)
lay('floor', sheet('', [[V((x, y, 0.015)) for x in (0, W + 0.85)] for y in (-D - 0.75, 0, D + 0.75)])[1], Z)
for z, h, c in ((H - 0.2, 0.32, 'green'), (H - 0.6, 0.28, 'blue')):
    for a, b in ((0, 1.9), (1.9, W)):
        lintel(a, b, D, z, h, c, 0.24)
        lintel(-b, -a, D, z, h, c, 0.24, None, turned(2 * Q))
    lintel(0, D, 0, z, h, c, 0.24, along=W)
    lintel(-D, 0, 0, z, h, c, 0.24, along=W)
shape('smith_frame', 'x', weight=1.0)
for i in range(6):
    dou(W * i / 6, D, H - 0.03, 0.66)
for i in range(3):
    dou(W, D * i / 3, H - 0.03, 0.66, -Q)
dou(W, D, H - 0.03, 0.72, -Q / 2)
roof(0, W + 1.5, W - 1.1, D + 1.5, H + 0.32, 3.0, 0.7, False, brk=0.5, wall=(W, D), step=0.29, colours=('beam', 'trim'), beasts=(0.07, 0.18), under='under', sweep=2.8, tiles=SLATE)
shape('smith_roof', 'xy', weight=1.0)
# The furnace, a dragon's mouth full of fire, its hood and chimney.
c = V((-2.7, 1.7, 0))
box('brick', c + Z * 0.8, (2.7, 2.3, 1.6), (0.94, 0.94), w=0.05)
box('white', c + Z * 1.66, (2.8, 2.4, 0.16), w=0.03)
box('brick', c + Z * 2.55, (2.3, 1.9, 1.7), (0.46, 0.5), w=0.04)
box('brick', c + Z * 6.0, (1.05, 0.95, 5.4), (0.92, 0.92), w=0.03)
for z in (3.6, 7.3, 8.5):
    box('white', c + Z * z, (1.24, 1.14, 0.16), w=0.02)
box('brick', c + Z * 8.85, (0.8, 0.7, 0.6), w=0.02)
mouth = c + V((0, -1.17, 0))
box(FIRE, mouth + V((0, 0.05, 0.86)), (1.2, 0.12, 0.74), w=0)
box('coal', mouth + V((0, -0.06, 0.46)), (1.34, 0.4, 0.14), w=0.02)
for i in range(16):
    ball('coal' if i % 3 else FIRE, mouth + V((rng.uniform(-0.55, 0.55), rng.uniform(-0.2, 0.02), 0.56 + rng.uniform(0, 0.12))), rng.uniform(0.06, 0.11), n=1)
torus('bronze', mouth + V((0, -0.03, 0.9)), 0.74, 0.1, 20, 6, Y)
for s in (-1, 1):
    ball('bronze', mouth + V((s * 0.5, -0.1, 1.62)), 0.13, n=2)
    tube('bronze', [mouth + V((s * q, -0.1, z)) for q, z in ((0.62, 1.6), (0.9, 1.75), (1.02, 2.05))], [0.09, 0.07, 0.01], 6)
for i in range(7):
    a = math.pi * (0.12 + 0.76 * i / 6)
    spike('white', mouth + V((math.cos(a) * 0.66, -0.06, 0.9 + math.sin(a) * 0.66)), mouth + V((math.cos(a) * 0.46, -0.1, 0.9 + math.sin(a) * 0.46)), 0.06, 4)
# Box bellows, worked by a rod; anvil on its stump; the long trough; a grindstone.
box('board', (-0.75, 2.1, 0.45), (0.8, 1.7, 0.9), w=0.02)
for y in (1.4, 2.1, 2.8):
    box('beam', (-0.75, y, 0.45), (0.86, 0.08, 0.96), w=0)
tube('beam', [V((-0.75, 1.25, 0.5)), V((-0.75, 0.7, 0.5))], [0.035, 0.035], 5)
tube('beam', [V((-1.0, 0.7, 0.5)), V((-0.5, 0.7, 0.5))], [0.045, 0.045], 5)
a = V((-1.5, -0.9, 0))
tube('board', [a + Z * z for z in (0, 0.3, 0.56)], [0.44, 0.38, 0.4], 12)
torus('iron', a + Z * 0.42, 0.4, 0.035, 14, 4)
box('iron', a + Z * 0.64, (0.42, 0.34, 0.18), (0.7, 0.8), 0.02)
box('iron', a + Z * 0.86, (0.86, 0.32, 0.22), (1.04, 1.06), 0.03)
tube('iron', [a + V((-0.42, 0, 0.88)), a + V((-0.68, 0, 0.9)), a + V((-0.9, 0, 0.95))], [0.14, 0.1, 0.015], 8)
box(FIRE, a + V((0.1, -0.02, 0.985)), (0.72, 0.075, 0.03), w=0)
box('iron', a + V((0.28, 0.2, 1.05)), (0.13, 0.28, 0.13), w=0.015)
tube('board', [a + V((0.28, 0.2, 1.05)), a + V((0.86, 0.36, 1.02))], [0.026, 0.03], 5)
box('board', (1.0, 2.2, 0.36), (2.3, 0.8, 0.72), w=0.03)
box('dark', (1.0, 2.2, 0.7), (2.12, 0.62, 0.06), w=0)
for x in (0.1, 1.9):
    box('iron', (x, 2.2, 0.36), (0.07, 0.84, 0.74), w=0)
tube('stone', [V((3.4, -0.3 + q, 0.72)) for q in (-0.12, -0.1, 0.1, 0.12)], [0.46, 0.5, 0.5, 0.46], 20, 1, None, Z)
for s in (-1, 1):
    box('board', (3.4, -0.3 + s * 0.24, 0.42), (0.12, 0.1, 0.84), w=0)
    box('board', (3.4, -0.3 + s * 0.24, 0.06), (0.8, 0.12, 0.12), w=0)
shape('smith_work', weight=1.2)


def sword(kind, m, long=1.15, tassel=False):
    """A plain straight sword, its point down at the foot of `m`."""
    box(kind, (0, 0, long * 0.46), (0.055, 0.014, long * 0.86), (1.15, 1.3), 0, m)
    spike(kind, m @ V((0, 0, long * 0.06)), m @ V((0, 0, -0.04)), 0.034, 4)
    box('gold', (0, 0, long * 0.9), (0.19, 0.045, 0.045), (1, 1), 0.008, m)
    tube('dark', [m @ V((0, 0, long * 0.9)), m @ V((0, 0, long * 1.12))], [0.02, 0.022], 6)
    ball('gold', (0, 0, long * 1.15), 0.034, (1, 1, 0.8), 1, m)
    if tassel:
        tube('red', [m @ V((0, 0, long * 1.15)), m @ V((0.05, -0.05, long * 1.0)), m @ V((0.06, -0.06, long * 0.74))], [0.008, 0.026, 0.012], 4)


# A rack along the back wall, and one that stands outside, with nine blades each.
for x0, y in ((3.3, 2.95),):
    for z in (0.5, 1.45):
        box('post', (x0, y, z), (3.2, 0.12, 0.1), w=0.01)
    for s in (-1, 1):
        box('post', (x0 + s * 1.6, y, 0.9), (0.12, 0.16, 1.8), w=0.02)
        ball('gold', (x0 + s * 1.6, y, 1.85), 0.08, n=1)
    for i in range(9):
        sword('steel', move((x0 - 1.32 + i * 0.33, y - 0.1, 0.45)) @ M.Rotation(-0.06, 4, 'X'), 1.15, i % 3 == 1)
shape('smith_rack', weight=1.3)
# The great kiln, a bottle of brick bound with bronze, where spirit iron is smelted.
tube('brick', [V((0, 0, z)) for z in (0, 0.3, 1.2, 2.3, 3.2, 3.9, 4.6, 5.6, 5.9)], [1.9, 1.95, 1.98, 1.75, 1.3, 0.86, 0.66, 0.62, 0.74], 20)
for z, r in ((0.35, 1.97), (1.7, 1.93), (3.1, 1.4), (4.5, 0.74)):
    torus('bronze', (0, 0, z), r, 0.07, 24, 5)
tube(FIRE, [V((0, 0, 5.7)), V((0, 0, 5.88))], [0.5, 0.52], 12)
tube('white', [V((0, 0, z)) for z in (-0.2, 0.18, 0.24)], [2.6, 2.6, 2.4], 24)
torus('bronze', (0, -1.86, 1.0), 0.62, 0.1, 18, 6, Y)
plate(FIRE, V((0, -1.93, 1.0)), 0.56, -Y, 16)
for a in around(5, 0.4):
    if abs(a - 1.5 * math.pi) > 0.5:
        plate(FIRE, polar(a, 1.985, 1.2), 0.1, polar(a, 1), 8)
box('stone', (0, -2.5, 0.28), (1.2, 0.9, 0.2), w=0.02)
box(FIRE, (0, -2.4, 0.4), (0.26, 0.9, 0.05), w=0)
shape('kiln', weight=0.9, far=0.2)
# The stone the founder's sword stands over: a lotus with nine blades set round it.
for r0, r1, z0, z1 in ((2.1, 2.05, 0, 0.3), (1.6, 1.55, 0.3, 0.62)):
    tube('white', [V((0, 0, z0)), V((0, 0, z1 - 0.03)), V((0, 0, z1))], [r0, r1, r1 - 0.05], 28)
for a in around(16):
    o = polar(a, 1)
    tube('white', [o * 0.95 + Z * 0.6, o * 1.28 + Z * 0.76, o * 1.36 + Z * 1.0, o * 1.3 + Z * 1.14], [0.14, 0.22, 0.15, 0.01], 6, 0.4, None, o)
tube('inlay', [V((0, 0, z)) for z in (0.6, 0.78, 0.84)], [0.95, 0.9, 0.7], 20)
torus(RUNE, (0, 0, 0.86), 0.62, 0.03, 24, 4)
torus('gold', (0, 0, 0.32), 1.82, 0.04, 30, 4)
for i, a in enumerate(around(9, 0.17)):
    o = polar(a, 1.84)
    sword('steel', move(o + Z * 0.24) @ turned(a + Q) @ M.Rotation(0.12, 4, 'X'), 1.2)
shape('swordstone', weight=1.0)


def smith_notes():
    floor(0, 0, W + 0.9, D + 0.8, 0.02)
    for s in (-1, 1):
        for x, y in ((1.9, -D), (1.9, D), (W, -D), (W, 0)):
            solid(s * x, y, 0.26, 0, H, 0, -0.4)
        solid(s * W, D / 2 + 0.2, 0.25, D / 2 - 0.2, 1.6, 0, -0.4)
    solid(0, D, W, 0.3, H, 0, -0.4)
    solid(-2.7, 1.7, 1.4, 1.2, H)
    solid(-0.75, 2.1, 0.45, 0.9, 0.95)
    solid(-1.5, -0.9, 0.5, 0, 1.0)
    solid(1.0, 2.2, 1.2, 0.45, 0.75)
    solid(3.4, -0.3, 0.35, 0.4, 1.1)
    roofing(0, 0, W + 1.5, D + 1.5, H + 0.42, 3.0, 4.6, D + 1.5)
    lamp(-2.7, 0.1, 1.0, 13, 'fire')
    lamp(1.5, -1.5, 2.6, 9)


for lv in (1, 2, 3):
    noted(smith_notes, z=0.38)
    items = [('smith_frame', move((0, 0, 0.38))), ('smith_roof', move((0, 0, 0.38))), ('smith_work', move((0, 0, 0.38))), ('smith_rack', move((0, 0, 0.38)))]
    if lv > 1:
        items.append(('kiln', move((-9.6, 0.6, 0.0))))
        solid(-9.6, 0.6, 2.0, 0, 6)
        lamp(-9.6, -1.8, 1.2, 11, 'fire')
    if lv > 2:
        items.append(('swordstone', move((9.4, -0.4, 0.0))))
        solid(9.4, -0.4, 1.4, 0, 1.0)
        floor(9.4, -0.4, 2.05, 0, 0.3)
        lamp(9.4, -0.4, 3.4, 13, 'spark')
    gather(f'forge{lv}', items, far=0.13)

# The spirit garden -----------------------------------------------------------------------------------------------------
# Beds in half rings, each a step higher than the one before it, round a spring. `bed1` to `bed3` are one eighth of a half ring each.
BEDS = [(3.3, 4.9, 0.55), (5.6, 7.2, 1.1), (7.9, 9.5, 1.65)]
for k, (r0, r1, h) in enumerate(BEDS):
    a0, a1 = -math.pi / 16, math.pi / 16
    arc = lambda r, z, n=3: [V((math.sin(a0 + (a1 - a0) * i / n) * r, math.cos(a0 + (a1 - a0) * i / n) * r, z)) for i in range(n + 1)]
    lay('stone', sheet('', [arc(r0, -0.1), arc(r0 + 0.03, h)])[1], -Y)
    lay('stone', sheet('', [arc(r1, -0.1), arc(r1 - 0.03, h)])[1], Y)
    for r in (r0 + 0.1, r1 - 0.1):
        tube('white', arc(r, h + 0.03), [0.15] * 4, 5, 0.7, None, Z)
    lay('soil', sheet('', [arc(r0 + 0.12, h - 0.06), [p + Z * 0.05 * (i % 2) for i, p in enumerate(arc((r0 + r1) / 2, h))], arc(r1 - 0.12, h - 0.06)])[1], Z)
    if k < 2:
        # The path between this bed and the next, on the level of the bed below.
        lay('paving', sheet('', [arc(r1 - 0.02, h - 0.5), arc(BEDS[k + 1][0] + 0.03, h - 0.5)])[1], Z)
    shape(f'bed{k + 1}', weight=0.9)
    box('stone', (0, (r0 + r1) / 2, h / 2 - 0.02), (0.3, r1 - r0 + 0.12, h + 0.2), w=0.02)
    box('white', (0, (r0 + r1) / 2, h + 0.12), (0.42, r1 - r0 + 0.3, 0.14), w=0.03)
    ball('white', (0, r0 - 0.02, h + 0.3), 0.17, n=2)
    shape(f'bedend{k + 1}', weight=0.9)
# The spring: a basin of jade with a spout, and stepping stones round it.
for (ra, za), (rb, zb) in zip(((1.5, -0.1), (1.42, 0.1), (1.5, 0.4), (1.52, 0.5), (1.32, 0.52)), ((1.42, 0.1), (1.5, 0.4), (1.52, 0.5), (1.32, 0.52), (1.3, 0.3))):
    lay('white', sheet('', [[polar(k * math.tau / 26, r, z) for k in range(27)] for r, z in ((ra, za), (rb, zb))])[1], Z) if rb < 1.4 and zb > 0.5 else put('white', sheet('', [[polar(k * math.tau / 26, r, z) for k in range(27)] for r, z in ((ra, za), (rb, zb))])[1])
round_wall('inlay', 1.31, 0.42, 0.02, 0.42, 26, Z)
torus('gold', (0, 0, 0.5), 1.46, 0.035, 28, 4)
for a in around(18):
    o = polar(a, 1)
    tube('white', [o * 1.36 + Z * 0.0, o * 1.6 + Z * 0.14, o * 1.66 + Z * 0.34, o * 1.6 + Z * 0.46], [0.12, 0.2, 0.14, 0.01], 6, 0.4, None, o)
tube('jade', [V((0, 0, z)) for z in (0.3, 0.6, 0.9, 1.1)], [0.36, 0.2, 0.16, 0.3], 12)
ball('jade', (0, 0, 1.28), 0.26, n=2)
shape('spring', weight=1.0)
for i, a in enumerate([-2.5, -2.05, -1.57, -1.1, -0.64]):
    for j in range(2):
        q = polar(a + 0.1 * j, 2.15 + j * 0.85, 0.02)
        tube('paving', [q - Z * 0.12, q + Z * 0.02, q + Z * 0.05], [0.42 - 0.05 * j, 0.42 - 0.05 * j, 0.38 - 0.05 * j], 8, 1, None, V((math.cos(i * 2.1), math.sin(i * 2.1), 0)))
shape('spring_steps', weight=0.9)
# An arbour of bamboo at each end of the beds, with gourds that ripen in its shade.
for sx in (-1, 1):
    for sy in (-1, 1):
        tube('straw', [V((sx * 1.5, sy * 1.0, -0.1)), V((sx * 1.46, sy * 0.97, 2.6))], [0.07, 0.06], 7)
for y in (-1.2, -0.72, -0.24, 0.24, 0.72, 1.2):
    tube('straw', [V((-1.9, y, 2.66)), V((1.9, y, 2.66))], [0.035, 0.035], 5)
for x in (-1.45, -0.5, 0.5, 1.45):
    tube('straw', [V((x, -1.4, 2.6)), V((x, 1.4, 2.6))], [0.045, 0.045], 5)
for i in range(70):
    # Leaves lie over it in a thatch of green.
    x, y = rng.uniform(-1.9, 1.9), rng.uniform(-1.35, 1.35)
    a, k = rng.uniform(0, 6.3), rng.uniform(0.2, 0.34)
    z = 2.72 + rng.uniform(0, 0.12)
    o, s_ = polar(a, 1), polar(a + Q, 1)
    bm = bmesh.new()
    vs = [bm.verts.new(V((x, y, z)) + q) for q in (o * -k, s_ * k * 0.62 + Z * 0.03 - o * k * 0.2, o * k - Z * 0.08, s_ * -k * 0.62 + Z * 0.03 - o * k * 0.2)]
    bm.faces.new(vs)
    lay('leaf', bm, Z)
    if i % 2:
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(V((x, y, z - 0.12)) + q) for q in (o * -k, s_ * k * 0.62, o * k - Z * 0.1, s_ * -k * 0.62)])
        lay('leaf', bm, -Z)
for i in range(9):
    x, y, L = rng.uniform(-1.5, 1.5), rng.uniform(-1.0, 1.0), rng.uniform(0.25, 0.6)
    c = V((x, y, 2.6 - L))
    tube('leaf', [V((x, y, 2.62)), c + Z * 0.2], [0.012, 0.016], 3)
    tube('gourd', [c + Z * q for q in (0.2, 0.14, 0.06, 0.0, -0.1, -0.2, -0.24)], [0.03, 0.08, 0.09, 0.055, 0.13, 0.1, 0.01], 8)
shape('arbour', weight=0.9, far=0.3)
for lv in (1, 2, 3):
    items = [('spring', M()), ('spring_steps', M())]
    solid(0, 0, 1.6, 0, 1.2)
    for k in range(lv):
        r0, r1, h = BEDS[k]
        items += [(f'bed{k + 1}', turned((i - 3.5) * math.pi / 8)) for i in range(8)] + [(f'bedend{k + 1}', turned(s * Q)) for s in (-1, 1)]
        for i in range(8):
            a = (i - 3.5) * math.pi / 8
            r = (r0 + r1) / 2
            floor(-math.sin(a) * r, math.cos(a) * r, r1 * math.pi / 16, (r1 - r0) / 2, h, a)
            if k < lv - 1:
                floor(-math.sin(a) * (r1 + 0.35), math.cos(a) * (r1 + 0.35), r1 * math.pi / 16 + 0.1, 0.36, h - 0.5, a)
    for s in (-1, 1)[:lv]:
        x = BEDS[lv - 1][1] - 1.6
        items.append(('arbour', move((s * x, -1.75, 0))))
        for sx in (-1.5, 1.5):
            for sy in (-1, 1):
                solid(s * x + sx, -1.75 + sy, 0.1, 0, 2.6)
    gather(f'garden{lv}', items, far=0.2)

# The spirit vein -------------------------------------------------------------------------------------------------------
# A ring of kerb stones round the crystals, and tall steles with a line of living script, chained to each other.
for i in range(3):
    a = (i - 1) * 0.2
    q = V((math.sin(a) * 3.6, -math.cos(a) * 3.6, 0.14))
    box('stone', (0, 0, 0), (0.7, 0.62, 0.46), (0.9, 0.86), 0.05, move(q) @ turned(a) @ M.Rotation(rng.uniform(-0.06, 0.06), 4, 'X'))
shape('kerb', weight=0.8)
for z, r in ((0.12, 0.8), (0.36, 0.66)):
    tube('stone', [V((0, 0, z - 0.2)), V((0, 0, z + 0.02)), V((0, 0, z + 0.1))], [r, r, r * 0.9], 6)
tube('night', [V((0, 0, z)) for z in (0.4, 0.5, 2.9, 3.1)], [0.4, 0.42, 0.34, 0.3], 6)
for z, r in ((0.6, 0.435), (0.72, 0.43), (2.66, 0.365), (2.78, 0.36)):
    tube('gold', [V((0, 0, z - 0.025)), V((0, 0, z + 0.025))], [r, r], 6)
tube('gold', [V((0, 0, z)) for z in (3.04, 3.12, 3.3, 3.34)], [0.42, 0.52, 0.4, 0.1], 6)
ball(RUNE, (0, 0, 3.62), 0.2, (1, 1, 1.5), 2)
for a in around(4, Q / 2):
    tube('gold', [polar(a, 0.26, 3.3), polar(a, 0.34, 3.62), polar(a, 0.1, 4.0)], [0.035, 0.035, 0.01], 4, 1, None, polar(a, 1))
for k in range(5):
    # Signs on the face that looks inwards.
    z, w_ = 0.85 + k * 0.42, (0.2, 0.13, 0.22, 0.1, 0.18)[k]
    for y in (-0.36 + z * 0.018,):
        box(RUNE, (0, y - 0.0, z), (w_, 0.03, 0.03), w=0)
        box(RUNE, ((-1) ** k * 0.05, y, z + 0.12), (0.03, 0.03, 0.18), w=0)
        box(RUNE, (0, y, z + 0.22), (0.24 - w_ * 0.5, 0.03, 0.03), w=0)
shape('stele', weight=1.0)
for i in range(9):
    # A chain that sags between two of them, for steles 3.1 m apart.
    t = (i + 0.5) / 9
    c = V(((t - 0.5) * 2.7, 0, 2.62 - math.sin(t * math.pi) * 0.42))
    torus('bronze', c, 0.12, 0.03, 10, 4, Y if i % 2 else Z, flat=1.0)
shape('chain', weight=0.8)
for lv in (1, 2, 3):
    n = 5 + lv
    r = 3.1 / (2 * math.sin(math.pi / n)) * (1 if lv > 1 else 1.05)
    items = [('kerb', M.Scale(r / 3.6 * 0.8, 4) @ turned(i * math.tau / 11)) for i in range(11)]
    for i, a in enumerate(around(n)):
        # The way in, at the front, stays open.
        q = a + Q / 1 * 0 + math.pi / n
        items.append(('stele', move((math.sin(q) * r, -math.cos(q) * r, 0)) @ turned(q + math.pi)))
        solid(math.sin(q) * r, -math.cos(q) * r, 0.5, 0, 3.2)
        m = q + math.pi / n
        if i < n - 1:
            items.append(('chain', move((math.sin(m) * r * math.cos(math.pi / n), -math.cos(m) * r * math.cos(math.pi / n), 0)) @ turned(m)))
    lamp(0, 0, 2.2, 13, 'teal')
    solid(0, 0, 1.5 + 0.25 * lv, 0, 4)
    gather(f'vein{lv}', items, far=0.25)

# The warding array -----------------------------------------------------------------------------------------------------
# A disc of dark stone with the eight signs let into it in light, eight obelisks, and rings of bronze for the game to turn in the air.
for r0, r1, z0, z1, kind in ((6.3, 6.2, -0.2, 0.18, 'stone'), (5.5, 5.4, 0.18, 0.36, 'white')):
    tube(kind, [V((0, 0, z0)), V((0, 0, z1 - 0.03)), V((0, 0, z1))], [r0, r0, r1], 40)
for r0, r1, kind, z in ((5.2, 3.6, 'dark', 0.372), (3.6, 1.9, 'inlay', 0.372), (1.9, 0.02, 'dark', 0.372)):
    round_wall(kind, r0, z, r1, z, 40, Z)
for r in (5.2, 3.6, 1.9):
    torus('gold', (0, 0, 0.375), r, 0.05, 48, 4)
for r in (4.9, 3.85, 0.8):
    torus(RUNE, (0, 0, 0.38), r, 0.025, 48, 4)
for k, lines in enumerate((7, 3, 5, 1, 0, 4, 2, 6)):
    a = k * Q / 2
    m = turned(a)
    for j in range(3):
        for u, v in ((-0.62, 0.62),) if lines >> j & 1 else ((-0.62, -0.1), (0.1, 0.62)):
            box(RUNE, (4.1 + j * 0.24, (u + v) / 2, 0.375), (0.12, v - u, 0.04), w=0, m=m)
    tube(RUNE, [m @ V((0.85, 0, 0.38)), m @ V((3.5, 0, 0.38))], [0.02, 0.02], 4)
shape('warddisc', weight=0.7)
box('white', (0, 0, 0.2), (0.86, 0.86, 0.4), (0.9, 0.9), 0.03)
box('night', (0, 0, 1.75), (0.56, 0.56, 2.7), (0.68, 0.68), 0.03)
box('gold', (0, 0, 3.14), (0.5, 0.5, 0.14), w=0.02)
spike('gold', V((0, 0, 3.2)), V((0, 0, 3.75)), 0.24, 4)
for z in (0.62, 2.7):
    box('gold', (0, 0, z), (0.6 - z * 0.05, 0.6 - z * 0.05, 0.07), w=0)
for a in range(4):
    for j in range(4):
        z = 1.0 + j * 0.42
        box(RUNE, (0, -0.268 + (z - 1) * 0.034, z), (0.17 if j % 2 else 0.09, 0.03, 0.045), w=0, m=turned(a * Q))
        box(RUNE, (0, -0.268 + (z - 0.86) * 0.034, z + 0.14), (0.045, 0.03, 0.2), w=0, m=turned(a * Q))
shape('obelisk', weight=1.0)
for name, r, w_, n in (('wardring1', 2.7, 0.16, 8), ('wardring2', 3.7, 0.18, 12), ('wardring3', 4.8, 0.2, 16)):
    # Made lying flat about its middle.
    torus('bronze', (0, 0, 0), r, w_, 48, 6, flat=1.6)
    torus('gold', (0, 0, 0), r + w_ * 1.05, 0.03, 48, 4)
    for a in around(n):
        m = turned(a)
        box('dark', (r, 0, 0), (0.12, 0.42, 0.7), w=0.02, m=m)
        box(RUNE, (r + 0.07, 0, 0), (0.02, 0.24, 0.04), w=0, m=m)
        box(RUNE, (r + 0.07, 0, 0), (0.02, 0.04, 0.44), w=0, m=m)
        box(RUNE, (r + 0.07, 0, 0.16), (0.02, 0.16, 0.04), w=0, m=m)
    shape(name, weight=0.9)
for lv in (1, 2, 3):
    n = 4 + 2 * lv if lv < 3 else 12
    n = {1: 4, 2: 6, 3: 8}[lv]
    items = [('warddisc', M())]
    floor(0, 0, 6.2, 0, 0.18)
    floor(0, 0, 5.4, 0, 0.375)
    for a in around(n, math.pi / n - Q):
        items.append(('obelisk', move(polar(a, 5.0, 0.36)) @ turned(a + Q) @ M.Scale(0.9 + 0.12 * lv, 4)))
        q = polar(a, 5.0)
        solid(q.x, q.y, 0.42, 0.42, 3.6, a + Q)
    lamp(0, 0, 2.0, 13, 'teal')
    gather(f'ward{lv}', items, far=0.25)

# The court -------------------------------------------------------------------------------------------------------------
# Under the heart crystal: three round steps, a ring of marble petals as long as a man, and a lotus in the middle.
for k, (r, z) in enumerate(((8.2, 0.2), (6.9, 0.42), (5.4, 0.64))):
    tube('white', [V((0, 0, z - 0.4)), V((0, 0, z - 0.04)), V((0, 0, z - 0.03))], [r, r, r - 0.04], 56)
    inn = (6.9, 5.4, 0.02)[k]
    round_wall('paving' if k < 2 else 'inlay', r - 0.02, z, inn, z, 56, Z)
torus('gold', (0, 0, 0.64), 5.2, 0.05, 56, 4)
torus('gold', (0, 0, 0.64), 3.5, 0.05, 48, 4)
torus('gold', (0, 0, 0.21), 8.0, 0.04, 56, 4)
for r0, r1, kind in ((5.12, 3.58, 'floor'), (3.42, 2.0, 'white')):
    round_wall(kind, r0, 0.646, r1, 0.646, 48, Z)
for k, lines in enumerate((7, 3, 5, 1, 0, 4, 2, 6)):
    m = turned(k * Q / 2 + Q / 4)
    for j in range(3):
        for u, v in ((-0.7, 0.7),) if lines >> j & 1 else ((-0.7, -0.12), (0.12, 0.7)):
            box('gold', (3.95 + j * 0.36, (u + v) / 2, 0.65), (0.17, v - u, 0.03), w=0, m=m)
for row, (r, h) in enumerate(((7.4, 0.98), (7.66, 0.66))):
    for i in range(64):
        # The rim is a double ring of petals, open where the four ways come in.
        a = (i + 0.25 + 0.5 * row) * math.tau / 64
        o = polar(a, 1)
        if min(a % Q, Q - a % Q) < 0.25 + 0.03 * row:
            continue
        tube('white', [o * (r + e) + Z * (0.12 + h * z) for e, z in ((-0.05, 0), (0.07, 0.22), (0.13, 0.5), (0.12, 0.74), (0.14, 0.9), (0.2, 1))], [0.2, 0.34, 0.36, 0.25, 0.12, 0.012], 7, 0.24, None, [(Z * 0.4 - o).normalized(), -o, -o, -o, (Z * -0.3 - o).normalized(), (Z * -0.6 - o).normalized()])
for i in range(4):
    for s in (-1, 1):
        # A stone bud to each side of every way in.
        o = polar(i * Q + s * 0.27, 7.6)
        tube('white', [o + Z * z for z in (0.18, 0.3, 0.5, 0.62, 0.84, 1.02, 1.22)], [0.26, 0.28, 0.16, 0.22, 0.24, 0.16, 0.01], 10)
        torus('gold', o + Z * 0.54, 0.18, 0.025, 12, 4)
shape('dais_floor', weight=0.6)
tube('white', [V((0, 0, z)) for z in (0.6, 0.9, 1.0, 1.12)], [1.85, 1.6, 1.3, 1.2], 30)
torus('gold', (0, 0, 0.92), 1.6, 0.045, 30, 4)
tube('jade', [V((0, 0, z)) for z in (1.0, 1.5, 1.66, 1.7)], [0.8, 1.0, 0.98, 0.8], 24)
for a in around(24):
    o = polar(a, 0.72)
    ball('gold', o + Z * 1.72, 0.045, n=1)
for ring_, (n, r, h, z, k) in enumerate(((12, 1.55, 0.6, 0.98, 1.0), (12, 1.25, 0.95, 1.1, 0.95), (10, 1.0, 1.2, 1.2, 0.8))):
    for a in around(n, ring_ * 0.26):
        o = polar(a, 1)
        tube('petal', [o * (r * 0.55) + Z * z, o * (r * 0.98) + Z * (z + h * 0.22), o * (r * 1.12) + Z * (z + h * 0.62), o * (r * 1.02) + Z * (z + h * 0.95), o * (r * 0.98) + Z * (z + h * 1.08)], [0.18 * k, 0.33 * k, 0.32 * k, 0.15 * k, 0.012], 7, 0.26, None, [Z, (Z - o * 0.6).normalized(), -o, -o, -o])
shape('dais_lotus', weight=1.2)
# Where one can stand, noted last, so that it goes with the whole and not with one of its shapes.
for r, z in ((8.2, 0.2), (6.9, 0.42), (5.4, 0.64)):
    floor(0, 0, r, 0, z)
solid(0, 0, 1.75, 0, 3)
lamp(0, 0, 1.6, 10, 'teal')
gather('dais', [('dais_floor', M()), ('dais_lotus', M())], far=0.2)
# The poles of plum blossom: disciples leap from one to the next with bowls of water on their shoulders.
PEGS = [(0, 0, 1.1), (1.15, 0.5, 1.5), (-1.0, 0.7, 1.4), (0.25, 1.4, 1.9), (1.7, 1.7, 2.3), (-0.9, 2.0, 2.2), (-2.1, 1.7, 1.8), (0.7, 2.7, 2.7), (-0.6, 3.2, 3.1), (2.2, 3.0, 3.4), (-2.0, 3.2, 2.6)]
for x, y, h in PEGS:
    tube('board', [V((x, y, -0.2)), V((x + 0.02, y, h * 0.6)), V((x, y, h))], [0.17, 0.16, 0.17], 10)
    plate('paving', V((x, y, h + 0.005)), 0.17, Z, 10)
    tube('red', [V((x, y, h - 0.32)), V((x, y, h - 0.1))], [0.18, 0.18], 10)
    floor(x, y, 0.32, 0, h)
    solid(x, y, 0.17, 0, h - 0.25)
shape('pegs', weight=1.0, far=0.4)
# A banner's post: foot of stone, lacquered pole, a gilt dragon's head that holds the cloth.
box('stone', (0, 0, 0.2), (1.1, 1.1, 0.4), (0.86, 0.86), 0.04)
tube('white', [V((0, 0, z)) for z in (0.38, 0.5, 0.7, 0.8)], [0.42, 0.44, 0.24, 0.2], 12)
tube('post', [V((0, 0, 0.7)), V((0, 0, 5)), V((0, 0, 9.2))], [0.12, 0.105, 0.08], 10)
for z in (1.0, 4.6, 8.4):
    tube('gold', [V((0, 0, z)), V((0, 0, z + 0.16))], [0.13, 0.13], 10)
tube('gold', [V((0, 0, 9.1 + q)) for q in (0, 0.12, 0.3, 0.42, 0.6, 1.1)], [0.1, 0.2, 0.1, 0.17, 0.1, 0.005], 10)
tube('post', [V((-0.1, 0, 8.05)), V((1.7, 0, 8.05))], [0.055, 0.05], 7)
head('gold', V((1.62, 0, 8.05)), V((1, 0, 0.1)), Z, 0.12, 1, False)
tube('gold', [V((0.1, 0, 7.4)), V((0.5, 0, 7.72)), V((0.92, 0, 8.0))], [0.03, 0.045, 0.03], 5)
solid(0, 0, 0.5, 0, 9)
shape('bannerpost', weight=1.0, far=0.3)

# Where nothing stands yet: what an older sect left ------------------------------------------------------------------------
for i in range(5):
    for j in range(4):
        # Paving of an old floor, sunk and shifted; some of it is gone.
        if rng.random() < 0.16 and (i, j) != (2, 1):
            continue
        z = rng.uniform(-0.08, 0.06)
        m = move((-3.2 + i * 1.6 + rng.uniform(-0.05, 0.05), -2.4 + j * 1.6 + rng.uniform(-0.05, 0.05), 0.12 + z)) @ turned(rng.uniform(-0.05, 0.05)) @ M.Rotation(rng.uniform(-0.05, 0.05), 4, 'X') @ M.Rotation(rng.uniform(-0.05, 0.05), 4, 'Y')
        box('stone', (0, 0, 0), (1.52, 1.52, 0.36), (0.97, 0.97), 0.03, m)
for i in range(9):
    a = rng.uniform(0, 6.3)
    ball('moss', polar(a, rng.uniform(1, 3.8), 0.26), rng.uniform(0.25, 0.5), (1, 1, 0.16), 2)
shape('oldfloor', weight=0.8)
for name, h, lean in (('stump1', 0.9, 0.02), ('stump2', 2.5, -0.03), ('stump3', 1.6, 0.05)):
    box('stone', (0, 0, 0.16), (1.0, 1.0, 0.36), (0.94, 0.94), 0.04)
    tube('stone', [V((0, 0, 0.32)), V((0, 0, 0.44)), V((0, 0, 0.56))], [0.46, 0.5, 0.38], 14)
    # Broken off at a slant.
    bm = bmesh.new()
    n, rows = 14, []
    for k in range(5):
        z = 0.5 + (h - 0.5) * k / 4
        rows.append([bm.verts.new((math.cos(a) * 0.33 + lean * z, math.sin(a) * 0.33, z if k < 4 else z + 0.24 * math.sin(a + 1) + rng.uniform(-0.1, 0.1))) for a in around(n)])
    for a_, b_ in zip(rows, rows[1:]):
        for i in range(n):
            bm.faces.new((a_[i], a_[(i + 1) % n], b_[(i + 1) % n], b_[i]))
    bm.faces.new(rows[-1])
    put('stone', bm)
    ball('moss', (0.1, 0.05, h + 0.02), 0.26, (1, 1, 0.35), 2)
    shape(name, weight=0.9)
for x0, x1, k in ((-1.5, 0.3, 0.0), (0.5, 1.7, 0.09)):
    tube('stone', [V((x0, k, 0.26)), V((x1, k * 2, 0.28))], [0.34, 0.33], 14)
    for x in (x0, x1):
        plate('stone', V((x, k if x == x0 else k * 2, 0.27)), 0.335, V((1 if x == x1 else -1, 0, 0)), 14)
box('stone', (2.4, 0.3, 0.16), (0.8, 0.7, 0.44), (0.9, 0.94), 0.05, turned(0.4))
ball('moss', (-0.6, 0.1, 0.55), 0.4, (1.4, 0.7, 0.2), 2)
shape('fallen', weight=0.9)
for x, y, n in ((-3.4, 2.6, 1), (3.4, 2.7, 2), (-3.5, -2.4, 3)):
    solid(x, y, 0.45, 0, (0.9, 2.5, 1.6)[n - 1])
floor(0, 0, 4.0, 3.2, 0.3)
gather('ruin', [('oldfloor', M()), ('stump1', move((-3.4, 2.6, 0.1))), ('stump2', move((3.4, 2.7, 0.1))), ('stump3', move((-3.5, -2.4, 0.1)) @ turned(2)), ('fallen', move((2.6, -1.9, 0.18)) @ turned(0.5))], far=0.3)
items = [('oldfloor', move((x, y, 0)) @ turned(a)) for x, y, a in ((-8.2, 3.3, 0), (0, 3.3, 2 * Q), (8.2, 3.3, 0), (-8.2, -3.3, 2 * Q), (0, -3.3, 0), (8.2, -3.3, 2 * Q))]
for i, x in enumerate((-11, -6.6, -2.2, 2.2, 6.6, 11)):
    for j, y in enumerate((-5.6, 0.4, 5.8)):
        k = (i * 5 + j * 3) % 7
        if k in (2, 5):
            continue
        items.append((f'stump{1 + k % 3}', move((x, y, 0.1)) @ turned(k * 1.3)))
        solid(x, y, 0.45, 0, (0.9, 2.5, 1.6)[k % 3])
items += [('fallen', move((-4.4, -2.9, 0.18)) @ turned(0.3)), ('fallen', move((8.6, 2.6, 0.18)) @ turned(2.2)), ('fallen', move((0.6, 8.0, -0.05)) @ turned(1.2))]
floor(0, 0, 12.2, 6.5, 0.3)
gather('ruinhall', items, far=0.3)

image = bpy.data.images.new('sect', SIZE, SIZE)
wood = dict(edge=0.65, tone=0.1)
sea, slate = ('#1b5a58', '#2a7a70', '#79c2a8', '#0f3333'), ('#2f3a45', '#45535f', '#8094a0', '#1a2129')
MATS = {
    'white': paint(image, 'white', '#cfd2ca', '#e9e9df', '#fdfcf4', '#8b978f', moss=0.12, cracks=0.2, edge=0.6, tone=0.08),
    'petal': paint(image, 'petal', '#cfd8d0', '#eef0e8', '#ffffff', '#7fae9e', edge=0.8, tone=0.08, grade=('Z', 1.0, 1.9, '#8fc9b6', 0.8)),
    'floor': paint(image, 'floor', '#8a8a8c', '#a6a7a6', '#cfd2cd', '#56595a', cracks=0.1, edge=0.4, tone=0.1),
    'soil': paint(image, 'soil', '#43301f', '#5b432d', '#7f6345', '#2a1d13', edge=0.4, tone=0.2),
    'moss': paint(image, 'moss', '#4b6330', '#6b8743', '#9db866', '#2f3f1e', edge=0.4, tone=0.2),
    'leaf': paint(image, 'leaf', '#3a6a2e', '#5a8f3f', '#a3cb62', '#234420', edge=0.7, tone=0.25),
    'gourd': paint(image, 'gourd', '#a3853a', '#cdb05a', '#f0dc94', '#6a5626', edge=0.6, tone=0.1),
    'stone': paint(image, 'stone', '#98907d', '#b9b09b', '#dfd6c0', '#575143', moss=0.25, cracks=0.55, edge=0.75, tone=0.16),
    'paving': paint(image, 'paving', '#a9a593', '#c3beac', '#e4dfcd', '#6a6758', moss=0.1, cracks=0.45, edge=0.6, tone=0.16),
    'brick': paint(image, 'brick', '#6c665c', '#867e71', '#aca290', '#3d3932', cracks=0.7, edge=0.7, tone=0.2),
    'post': paint(image, 'post', '#8f2a1d', '#ad3d2b', '#cf6a4a', '#451710', stretch=(2.0, 2.0, 0.3), **wood),
    'beam': paint(image, 'beam', '#7a261b', '#98382a', '#bd5c42', '#3a140f', stretch=(0.4, 1.8, 1.8), **wood),
    'wall': paint(image, 'wall', '#cfc6b4', '#e6dcc6', '#f8f0dd', '#8b8070', cracks=0.2, edge=0.3, tone=0.0),
    'board': paint(image, 'board', '#7a4a34', '#975f44', '#c08a66', '#3a2018', stretch=(0.5, 2, 2), **wood),
    'panel': paint(image, 'panel', '#962f22', '#b04130', '#cc6448', '#4c1912', stretch=(0.8, 0.8, 0.8), edge=0.4, tone=0.03),
    'door': paint(image, 'door', '#84291c', '#a13a29', '#c96b4a', '#3d140d', stretch=(2.4, 2.4, 0.3), edge=0.7, tone=0.05),
    'under': paint(image, 'under', '#7a4530', '#955a3c', '#bb8052', '#43231a', stretch=(0.5, 0.5, 2), **wood),
    'trim': paint(image, 'trim', '#c08a32', '#e4b24e', '#ffeaa8', '#77501c', edge=0.9, tone=0.05),
    'gold': paint(image, 'gold', '#b9812a', '#e6b24a', '#fff0b4', '#6e4715', edge=1.0, tone=0.04, deep=0.2),
    'bronze': paint(image, 'bronze', '#4f6a56', '#86713f', '#c9a55c', '#2f3a2a', edge=0.9, tone=0.05),
    'iron': paint(image, 'iron', '#3a3f45', '#565d65', '#8f98a1', '#1f2226', edge=0.9, tone=0.1),
    'steel': paint(image, 'steel', '#8f9ba4', '#bcc7ce', '#f2f7fa', '#56616a', edge=1.0, tone=0.05),
    'coal': paint(image, 'coal', '#1d1a1a', '#2d2828', '#5a4c46', '#0c0a0a', edge=0.5, tone=0.2),
    'straw': paint(image, 'straw', '#8f8a3f', '#b3ab58', '#dcd48a', '#565324', stretch=(1, 1, 0.3), edge=0.5, tone=0.1),
    'sea': paint(image, 'sea', *sea, edge=0.8, tone=0.2, bands=(1, 2.6)),
    'seaside': paint(image, 'seaside', *sea, edge=0.8, tone=0.2, bands=(0, 2.6)),
    'slate': paint(image, 'slate', *slate, edge=0.8, tone=0.2, bands=(1, 2.6)),
    'slateside': paint(image, 'slateside', *slate, edge=0.8, tone=0.2, bands=(0, 2.6)),
    'blue': paint(image, 'blue', '#1f4f86', '#2d6cac', '#78b2dc', '#122c4c', edge=0.8, tone=0.08),
    'green': paint(image, 'green', '#1f6e55', '#2e8f6b', '#86d0a8', '#12402f', edge=0.8, tone=0.08),
    'jade': paint(image, 'jade', '#6fbfa6', '#a4dfc8', '#eafff6', '#3f7f6c', edge=0.8, tone=0.05),
    'inlay': paint(image, 'inlay', '#3f8a84', '#66b3a8', '#c4f4e8', '#23504d', edge=0.8, tone=0.08),
    'red': paint(image, 'red', '#a02a20', '#c23b2c', '#e2684f', '#5f1812', edge=0.4, tone=0.05),
    'silk': paint(image, 'silk', '#c9a252', '#e6c578', '#fff2c4', '#86621f', edge=0.4, tone=0.04, bands=(2, 1.4)),
    'dark': paint(image, 'dark', '#122a44', '#1a3a5c', '#33608a', '#0a1626', edge=0.4, tone=0.0),
    'night': paint(image, 'night', '#232b2f', '#36424a', '#7b8f93', '#12171a', moss=0.06, cracks=0.3, edge=0.9, tone=0.22),
    'glyph': paint(image, 'glyph', '#eec25e', '#f8d67e', '#fff4c4', '#a5742a', edge=0.5, tone=0.0),
}
finish_set(MATS, OUT, SIZE)
