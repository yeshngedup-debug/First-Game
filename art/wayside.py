"""Builds what stands along the roads: stairs, signposts, milestones, shrines, cairns, gateways, plank walks and rest huts.

    blender -b --factory-startup --python art/wayside.py -- src/assets/wayside.glb

Fronts look towards -y, which the game sees as +z. Steps lie with their walking edge at z = 0 and run across x.
A pointer's board runs along x from its post, its name side towards -y. Metres.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, ball, box, finish_set, floor, gather, lamp, paint, put, shape, solid, tube
from timber import Q, disc, glyph, lay, roof, scroll, sheet, spike

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 512 if DRAFT else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
RED, FLAME, JADE = 'lit #ff7a3a', 'lit #ffcf87', 'lit #7ff0d8'
rng = random.Random(21)
LOOK = dict(colours=('beam', 'trim'), under='under')


def slab(kind, c, size, turn=0.0, tilt=0.0, w=0.045, sag=0.0, rough=0.02):
    """A worn block: knocked corners, no two edges quite straight, the middle trodden down by `sag`."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.x - e.verts[1].co.x) > 0.5], cuts=3)
    for v in bm.verts:
        v.co = V((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2])) + V([rng.uniform(-rough, rough) for _ in range(3)])
        if v.co.z > 0:
            v.co.z -= sag * (1 - (2 * v.co.x / size[0]) ** 2)
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.calc_face_angle(0) > 0.6], offset=w, segments=1, profile=0.6, affect='EDGES', clamp_overlap=True)
    bm.transform(Matrix.Translation(c) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'Y'))
    put(kind, bm)


def stone(kind, c, r, s, seed, flat=0.55):
    """A field stone with a few split faces."""
    q = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r)
    for _ in range(7):
        n = V((q.uniform(-1, 1), q.uniform(-1, 1), q.uniform(-1, 1))).normalized()
        d = r * q.uniform(0.62, 0.86)
        for v in bm.verts:
            over = v.co.dot(n) - d
            if over > 0:
                v.co -= n * over
    bm.transform(Matrix.Translation(c) @ Matrix.Rotation(q.uniform(0, 6), 4, 'Z') @ Matrix.Diagonal((*s, 1)))
    put(kind, bm)


# Stairs -----------------------------------------------------------------------------------------------------------
# The great stair: courses of dressed stone five metres broad, each a little different.
for k in range(3):
    cuts = [-2.5]
    while cuts[-1] < 1.5:
        cuts.append(cuts[-1] + rng.uniform(0.95, 1.6))
    cuts[-1] = 2.5
    for a, b in zip(cuts, cuts[1:]):
        slab('step', ((a + b) / 2, 0.45, -0.2 + rng.uniform(-0.018, 0.018)), (b - a - 0.025, 0.98 + rng.uniform(-0.03, 0.03), 0.4), rng.uniform(-0.012, 0.012), rng.uniform(-0.006, 0.006), sag=0.012)
    shape(f'step{k + 1}', far=0.3, weight=0.9)
# Mountain paths make do with whatever slab lay nearest.
for k in range(3):
    bm = bmesh.new()
    n = 9
    ring = []
    for i in range(n):
        a = i / n * math.tau
        e = rng.uniform(0.86, 1.08)
        ring.append(V((math.copysign(abs(math.cos(a)) ** 0.7, math.cos(a)) * 1.02 * e, 0.3 + math.copysign(abs(math.sin(a)) ** 0.7, math.sin(a)) * 0.42 * e, 0)))
    top = [bm.verts.new(p + Z * rng.uniform(-0.015, 0.015)) for p in ring]
    low = [bm.verts.new(p * 1.04 - Z * 0.34) for p in ring]
    bm.faces.new(top)
    bm.faces.new(low[::-1])
    for i in range(n):
        bm.faces.new((low[i], low[(i + 1) % n], top[(i + 1) % n], top[i]))
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if all(v.co.z > -0.1 for v in e.verts)], offset=0.04, segments=1, profile=0.6, affect='EDGES', clamp_overlap=True)
    put('rough', bm)
    if k == 1:
        stone('rough', (1.05, 0.25, -0.05), 0.2, (1, 0.8, 0.7), 4)
    shape(f'tread{k + 1}', weight=0.9)

# Signpost and its boards --------------------------------------------------------------------------------------------
slab('stone', (0, 0, 0.12), (0.62, 0.58, 0.4), 0.1, w=0.06)
stone('rough', (0.38, -0.2, 0.05), 0.17, (1, 1, 0.8), 7)
stone('rough', (-0.34, 0.24, 0.03), 0.14, (1, 1, 0.8), 8)
tube('post', [V((0, 0, 0.2)), V((0.01, 0, 1.6)), V((0, 0, 3.05))], [0.095, 0.085, 0.08], 8)
for q in (0.42, 2.86):
    tube('trim', [V((0, 0, q)), V((0, 0, q + 0.07))], [0.11, 0.11], 8)
# A little roof keeps the rain off.
for s in (-1, 1):
    lay('board', sheet('', [[V((x, s * y, 3.32 - y * 0.62 - 0.05 * (1 - abs(x) / 0.5))) for x in (-0.5, 0, 0.5)] for y in (0, 0.18, 0.36)])[1], Z + Y * s)
    lay('under', sheet('', [[V((x, s * y, 3.28 - y * 0.62)) for x in (-0.5, 0, 0.5)] for y in (0, 0.18, 0.36)])[1], -Z)
    spike('trim', V((s * 0.5, 0, 3.32)), V((s * 0.68, 0, 3.46)), 0.05, 5)
tube('beam', [V((-0.52, 0, 3.34)), V((0.52, 0, 3.34))], [0.05, 0.05], 6)
# A bell hangs from one side.
tube('rope', [V((0.42, 0, 3.24)), V((0.42, 0, 3.02))], [0.008, 0.008], 3)
tube('bronze', [V((0.42, 0, z)) for z in (3.03, 2.98, 2.9, 2.84)], [0.02, 0.055, 0.065, 0.085], 8)
solid(0, 0, 0.26, 0, 3)
shape('signpost', far=0.3, weight=1.5)
bm = bmesh.new()
edge = [V((-0.16, 0, -0.13)), V((1.42, 0, -0.145)), V((1.7, 0, 0.0)), V((1.42, 0, 0.145)), V((-0.16, 0, 0.13)), V((-0.21, 0, 0.0))]
a = [bm.verts.new(p + Y * -0.13) for p in edge]
b = [bm.verts.new(p + Y * -0.075) for p in edge]
bm.faces.new(a)
bm.faces.new(b[::-1])
for i in range(6):
    bm.faces.new((a[(i + 1) % 6], a[i], b[i], b[(i + 1) % 6]))
bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.012, segments=1, affect='EDGES', clamp_overlap=True)
put('plate', bm)
for x in (-0.05, 0.05):
    ball('bronze', (x, -0.135, 0.07 if x > 0 else -0.07), 0.018)
tube('rope', [V((-0.02, 0.1 * math.sin(a) - 0.01, 0.1 * math.cos(a) * 0.4)) for a in (0, 1.57, 3.14, 4.7, 6.28)], [0.014] * 5, 4)
shape('pointer', far=0.4, weight=1.7)

# Milestone: a tablet on the back of a tortoise ------------------------------------------------------------------------
slab('stone', (0, 0.05, 0.1), (1.5, 1.9, 0.3), w=0.06)
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=1)
for v in bm.verts:
    v.co = V((v.co.x * 0.56, v.co.y * 0.72, 0.28 + max(-0.02, v.co.z) * 0.42))
put('stone', bm)
for i in range(7):
    # Plates of the shell.
    a = i * math.tau / 6
    r = 0 if i == 6 else 0.36
    disc('stone', (math.cos(a) * r, math.sin(a) * r * 1.25, 0.67 if i == 6 else 0.545), 0.2, 0.06, V((math.cos(a) * r * 1.5, math.sin(a) * r, 1)).normalized(), 6)
tube('stone', [V((0, -0.62, 0.4)), V((0, -0.86, 0.52)), V((0, -0.98, 0.66))], [0.17, 0.15, 0.13], 8)
ball('stone', (0, -1.06, 0.72), 0.17, (0.9, 1.25, 0.85), 2)
for s in (-1, 1):
    ball('dark', (s * 0.105, -1.16, 0.77), 0.028)
    spike('stone', V((s * 0.08, -1.0, 0.84)), V((s * 0.13, -0.8, 0.9)), 0.035, 5)
    for y in (-0.5, 0.52):
        ball('stone', (s * 0.52, y, 0.3), 0.17, (1, 1.25, 0.6), 1)
tube('stone', [V((0, 0.68, 0.36)), V((0.08, 0.86, 0.34)), V((0.2, 0.95, 0.36))], [0.1, 0.07, 0.03], 6)
# The tablet, its crown carved with two dragons in a knot.
slab('stone', (0, 0.06, 1.42), (0.82, 0.24, 1.42), w=0.035, rough=0.006)
bm = bmesh.new()
rim = [V((0.47 * math.cos(a), 0, 2.08 + 0.5 * math.sin(a))) for a in [math.pi * i / 10 for i in range(11)]]
f = [bm.verts.new(p + Y * -0.09) for p in rim]
g = [bm.verts.new(p + Y * 0.21) for p in rim]
bm.faces.new(f)
bm.faces.new(g[::-1])
for i in range(11):
    j = (i + 1) % 11
    bm.faces.new((f[j], f[i], g[i], g[j]))
put('stone', bm)
for s in (-1, 1):
    scroll('stone', s * 0.2, -0.11, 2.27, 0.17, s, 0.4, 0.04)
    scroll('stone', s * 0.22, -0.11, 2.02, 0.1, -s, 1.0, 0.028, 7)
ball('stone', (0, -0.12, 2.42), 0.07)
box('dark', (0, -0.062, 1.4), (0.62, 0.02, 1.16), w=0)
for i, line in enumerate(('SEEK', 'THE', 'DAO')):
    glyph(line, 0.2, [Matrix.Translation((0, -0.078, 1.76 - i * 0.36)) @ Matrix.Rotation(Q, 4, 'X')], 2, 0.5)
solid(0, 0, 0.55, 0.85, 1.0)
solid(0, 0.05, 0.45, 0.2, 2.6)
lamp(0, -0.5, 1.5, 5, 'teal')
shape('stele', far=0.22, weight=1.3)

# House of the earth god --------------------------------------------------------------------------------------------------
slab('stone', (0, 0, 0.1), (1.9, 1.7, 0.34), w=0.05)
slab('stone', (0, 0.12, 0.42), (1.36, 1.1, 0.34), w=0.04)
for x, y, sx, sy in ((-0.52, 0.12, 0.14, 0.92), (0.52, 0.12, 0.14, 0.92), (0, 0.54, 1.18, 0.12)):
    box('wall', (x, y, 1.02), (sx, sy, 0.9), w=0.012)
box('dark', (0, 0.46, 1.0), (0.9, 0.03, 0.84), w=0)
for s in (-1, 1):
    tube('red', [V((s * 0.5, -0.4, 0.58)), V((s * 0.5, -0.4, 1.46))], [0.055, 0.05], 7)
box('beam', (0, -0.4, 1.42), (1.2, 0.09, 0.12), w=0.01)
box('dark', (0, -0.46, 1.42), (0.56, 0.02, 0.17), w=0)
# The old man of the place, seated, with his staff.
tube('robe', [V((0, 0.28, 0.6 + z)) for z in (0, 0.12, 0.3, 0.42)], [0.2, 0.19, 0.13, 0.08], 9)
ball('skin', (0, 0.26, 1.12), 0.095, (1, 1, 1.12), 2)
spike('cloth', V((0, 0.17, 1.08)), V((0, 0.13, 0.84)), 0.065, 6)
ball('robe', (0, 0.28, 1.2), 0.1, (1, 1, 0.5), 1)
tube('post', [V((0.2, 0.18, 0.6)), V((0.21, 0.19, 1.1)), V((0.17, 0.17, 1.2))], [0.018, 0.018, 0.028], 5)
# Offerings and incense.
for i, (x, y) in enumerate(((-0.24, -0.2), (-0.13, -0.24), (-0.185, -0.15), (-0.19, -0.2))):
    ball('fruit', (x, y, 0.65 + (0.1 if i == 3 else 0)), 0.065)
tube('bronze', [V((0.2, -0.2, 0.59 + z)) for z in (0, 0.03, 0.1, 0.14, 0.12)], [0.07, 0.06, 0.11, 0.12, 0.09], 9)
for i in range(3):
    p = V((0.17 + i * 0.03, -0.2 + 0.02 * (i % 2), 0.7))
    tube('red', [p, p + V((0.012 * (i - 1), 0, 0.24))], [0.006, 0.006], 3)
    ball(RED, p + V((0.012 * (i - 1), 0, 0.245)), 0.014)
for s in (-1, 1):
    tube('red', [V((s * 0.36, -0.28, 0.59)), V((s * 0.36, -0.28, 0.76))], [0.028, 0.024], 7)
    spike(FLAME, V((s * 0.36, -0.28, 0.76)), V((s * 0.36, -0.28, 0.87)), 0.022, 6)
solid(0, 0.05, 0.75, 0.68, 1.5)
lamp(0, -0.35, 0.9, 7)
shape('hermit', weight=1.8)
# Built at twice the size and shrunk, so its tiles and horns suit a doll's house.
roof(0, 1.9, 1.24, 1.76, 2.9, 1.1, 0.42, False, step=0.3, brk=0.45, beasts=(), plain=True, inset=0.2, **LOOK)
shape('hermitroof', 'xy', weight=1.4)
gather('spirithouse', [('hermit', Matrix()), ('hermitroof', Matrix.Translation((0, 0.08, 0)) @ Matrix.Scale(0.5, 4))], far=0.25)

# Cairn, with ribbons tied to a stick ---------------------------------------------------------------------------------------
z = 0
for i, r in enumerate((0.62, 0.52, 0.45, 0.36, 0.3, 0.22, 0.15)):
    h = r * 0.62
    stone('rough', (rng.uniform(-0.05, 0.05), rng.uniform(-0.05, 0.05), z + h * 0.42), r, (1.1, 0.95, 0.55), 30 + i)
    z += h * 0.86
for i in range(8):
    a = i * 0.81 + 0.3
    stone('rough', (math.cos(a) * rng.uniform(0.7, 0.95), math.sin(a) * rng.uniform(0.7, 0.95), 0.06), rng.uniform(0.12, 0.22), (1, 1, 0.7), 50 + i)
tube('post', [V((0.12, 0.1, 0.5)), V((0.2, 0.14, 1.7)), V((0.24, 0.12, 2.3))], [0.03, 0.026, 0.02], 5)
for i, c in enumerate(('red', 'cloth', 'teal', 'gold', 'red')):
    p = V((0.235, 0.12, 2.22 - i * 0.15))
    a = 0.5 + i * 0.32
    rows = [[p + V((math.cos(a) * t * 0.62, math.sin(a) * t * 0.62, -0.32 * t * t - 0.05 * math.sin(t * 7 + i) + u * 0.075)) for u in (0, 1)] for t in (0, 0.25, 0.5, 0.75, 1)]
    for off in (0.0, 0.004):
        lay(c, sheet('', [[q + Y * off for q in r] for r in rows])[1], -Y if off == 0 else Y)
solid(0, 0, 0.62, 0, 1.6)
shape('cairn', far=0.3, weight=1.1)

# Gateway into a land ----------------------------------------------------------------------------------------------------------
P, H = 2.75, 4.3
# Sculpted at x > 0, y > 0.
slab('stone', (P, 0, 0.16), (1.0, 1.7, 0.5), w=0.05, rough=0.006)
slab('stone', (P, 0, 0.56), (0.78, 1.3, 0.34), w=0.05, rough=0.006)
tube('red', [V((P, 0, 0.6)), V((P, 0, 2.6)), V((P, 0, H + 0.9))], [0.23, 0.215, 0.2], 12)
for q in (0.74, 3.7):
    tube('trim', [V((P, 0, q)), V((P, 0, q + 0.12))], [0.25, 0.25], 12)
# Drum stone against the post.
disc('stone', (P, 0.5, 1.08), 0.36, 0.24, X, 14)
disc('stone', (P, 0.5, 1.08), 0.22, 0.3, X, 10)
box('beam', (P * 0.5 + 0.35, 0, H - 0.28), (P + 0.75, 0.3, 0.4), w=0.02)
box('beam', (P * 0.5 + 0.35, 0, H + 0.72), (P + 0.75, 0.28, 0.3), w=0.02)
for i in range(3):
    box('green' if i % 2 else 'blue', (0.55 + i * 0.85, 0.16, H - 0.28), (0.66, 0.03, 0.24), w=0.008)
    ball('gold', (0.55 + i * 0.85, 0.18, H - 0.28), 0.07, (1.4, 0.3, 1))
box('dark', (0, 0, H + 0.22), (2.9, 0.16, 0.62), w=0)
box('trim', (0, 0, H - 0.1), (3.0, 0.24, 0.07), w=0)
box('trim', (0, 0, H + 0.54), (3.0, 0.24, 0.07), w=0)
box('trim', (1.47, 0, H + 0.22), (0.08, 0.24, 0.6), w=0)
for x in (1.85, 2.3):
    box('trim', (x, 0, H + 0.22), (0.05, 0.1, 0.62), w=0)
for k in range(3):
    # Carved brackets under the beam.
    box('trim', (P - 0.42 + k * 0.1, 0, H - 0.55 - k * 0.13), (0.72 - k * 0.22, 0.14, 0.12), w=0.01)
for x in (0.7, 1.7, P):
    box('blue', (x, 0, H + 0.92), (0.3, 0.32, 0.12), (1.3, 1.3), 0)
    box('green', (x, 0.18, H + 1.04), (0.14, 0.72, 0.12), (1, 1.1), 0)
    box('green', (x, 0, H + 1.04), (0.7, 0.14, 0.12), (1.1, 1), 0)
roof(0, P + 1.25, P + 0.45, 1.35, H + 1.06, 0.95, 0.5, False, step=0.32, brk=0.5, beasts=(0.1,), wall=(P + 0.2, 0.42), plain=True, **LOOK)
shape('gatehalf', 'xy', weight=0.9)
for s in (-1, 1):
    x = s * 1.62
    tube('beam', [V((x, 0, H - 0.48)), V((x, 0, H - 0.7))], [0.014, 0.014], 3)
    tube('trim', [V((x, 0, H - 0.68)), V((x, 0, H - 0.76))], [0.12, 0.13], 7)
    ball(RED, (x, 0, H - 1.0), 0.28, (1, 1, 0.95), 1)
    tube('trim', [V((x, 0, H - 1.22)), V((x, 0, H - 1.28))], [0.13, 0.1], 7)
    tube('red', [V((x, 0, H - 1.28)), V((x, 0, H - 1.7))], [0.045, 0.015], 4)
    solid(s * P, 0, 0.42, 0.72, 5)
    lamp(x, 0, H - 1.0, 11)
shape('gatelamps', weight=1.2)
gather('landgate', [('gatehalf', Matrix()), ('gatelamps', Matrix())], far=0.2)

# Plank walk over wet ground, four metres --------------------------------------------------------------------------------------------
for i in range(11):
    y = -2 + 4 * (i + 0.5) / 11
    slab('board', (rng.uniform(-0.06, 0.06), y, -0.05 + rng.uniform(-0.012, 0.012)), (2.7 + rng.uniform(-0.18, 0.18), 4 / 11 - 0.03, 0.1), rng.uniform(-0.02, 0.02), w=0.012, rough=0.008)
for s in (-1, 1):
    tube('post', [V((s * 1.0, -2.05, -0.2)), V((s * 1.0, 2.05, -0.2))], [0.1, 0.1], 6)
    for y in (-1.6, 1.5):
        tube('post', [V((s * 1.28, y, -2.2)), V((s * 1.3, y, 0.34))], [0.11, 0.09], 6)
        tube('rope', [V((s * 1.3, y, 0.02)), V((s * 1.3, y, 0.12))], [0.12, 0.12], 6)
shape('planks', far=0.3, weight=0.9)

# Rest hut: six posts, a thatched roof, benches round a stone table ---------------------------------------------------------------------
R, T = 2.15, 2.5
hexa = [V((math.cos(i * math.pi / 3 + math.pi / 6), math.sin(i * math.pi / 3 + math.pi / 6), 0)) for i in range(6)]
bm = bmesh.new()
low = [bm.verts.new(p * (R + 0.72) - Z * 0.5) for p in hexa]
top = [bm.verts.new(p * (R + 0.6) + Z * 0.22) for p in hexa]
bm.faces.new(top)
for i in range(6):
    bm.faces.new((low[i], low[(i + 1) % 6], top[(i + 1) % 6], top[i]))
bmesh.ops.bevel(bm, geom=[e for e in bm.edges if all(v.co.z > 0 for v in e.verts)], offset=0.05, segments=1, affect='EDGES')
put('stone', bm)
for i, p in enumerate(hexa):
    q = hexa[(i + 1) % 6]
    tube('post', [p * R + Z * 0.2, p * R + Z * T], [0.1, 0.085], 8)
    ball('stone', p * R + Z * 0.24, 0.17, (1, 1, 0.55), 1)
    tube('beam', [p * (R + 0.12) + Z * (T - 0.06), q * (R + 0.12) + Z * (T - 0.06)], [0.075, 0.075], 5)
    tube('beam', [p * R + Z * (T - 0.42), q * R + Z * (T - 0.42)], [0.045, 0.045], 5)
    tube('beam', [p * (R + 0.8) + Z * (T - 0.32), p * 0.1 + Z * (T + 1.05)], [0.06, 0.05], 5)
    if i != 4:
        # Open towards the road; benches between the other posts.
        a, b = p * (R - 0.02), q * (R - 0.02)
        k, bm, _ = sheet('', [[a.lerp(b, t) * e + Z * 0.66 for t in (0.06, 0.94)] for e in (0.83, 1.0)])
        lay('board', bm, Z)
        k, bm, _ = sheet('', [[a.lerp(b, t) * e + Z * h for t in (0.06, 0.94)] for e, h in ((0.83, 0.66), (0.83, 0.58), (1.0, 0.58))])
        lay('board', bm, -Z)
        for t in (0.2, 0.8):
            c = a.lerp(b, t) * 0.92
            box('post', c + Z * 0.4, (0.09, 0.09, 0.4), w=0)
        tube('beam', [a.lerp(b, 0.03) + Z * 1.06, b.lerp(a, 0.03) + Z * 1.06], [0.04, 0.04], 5)
        for t in (0.25, 0.5, 0.75):
            c = a.lerp(b, t)
            tube('beam', [c + Z * 0.64, c * 1.04 + Z * 1.06], [0.02, 0.02], 4)
# Thatch in three thick coats, the ends of the straw ragged at each edge.
for lay_no, (r0, z0, r1, z1) in enumerate(((R + 1.0, T - 0.24, 1.25, T + 0.82), (1.75, T + 0.52, 0.62, T + 1.42), (0.98, T + 1.16, 0.05, T + 2.02))):
    n = 30
    rows = []
    for t in (0, 0.34, 0.68, 1):
        r = r0 + (r1 - r0) * t
        ring = []
        for i in range(n + 1):
            a = i / n * math.tau
            # Hexagonal at the eaves, rounder towards the top.
            k = (a - math.pi / 6) % (math.pi / 3) - math.pi / 6
            w = r * (math.cos(math.pi / 6) / math.cos(k)) * 1.08 * (1 - t * 0.5) + r * t * 0.5
            jag = (0.05 if i % 2 else -0.03) * (t == 0) * (0 if i in (0, n) else 1)
            ring.append(V((math.cos(a) * w, math.sin(a) * w, z0 + (z1 - z0) * (0.72 * t + 0.28 * t * t) + jag - 0.06 * (t == 0) * math.cos(k * 6))))
        rows.append(ring)
    lay('thatch', sheet('', rows)[1], Z)
    lay('straw', sheet('', [rows[0], [p * 0.95 - Z * 0.16 for p in rows[0]]])[1], -Z)
    lay('straw', sheet('', [[p * 0.95 - Z * 0.16 for p in rows[0]], [V((p.x * 0.55, p.y * 0.55, z0 + (z1 - z0) * 0.42)) for p in rows[0]]])[1], -Z)
tube('rope', [V((0, 0, T + 1.86)), V((0, 0, T + 2.0))], [0.13, 0.11], 8)
tube('straw', [V((0, 0, T + 1.95)), V((0, 0, T + 2.14)), V((0, 0, T + 2.42))], [0.1, 0.13, 0.03], 8)
tube('stone', [V((0, 0, 0.2)), V((0, 0, 0.34)), V((0, 0, 0.82))], [0.26, 0.17, 0.2], 9)
tube('stone', [V((0, 0, 0.82)), V((0, 0, 0.93))], [0.56, 0.54], 14)
# Somebody left a pot of tea.
tube('jar', [V((0.12, 0.08, 0.93 + q)) for q in (0, 0.06, 0.13, 0.17)], [0.07, 0.1, 0.08, 0.04], 9)
tube('jar', [V((0.21, 0.08, 0.99)), V((0.29, 0.08, 1.07))], [0.018, 0.012], 5)
for x, y in ((-0.2, -0.12), (-0.08, 0.26)):
    tube('jar', [V((x, y, 0.93)), V((x, y, 0.99))], [0.03, 0.045], 7)
tube('beam', [V((0, 0, T + 0.3)), V((0, 0, T - 0.16))], [0.012, 0.012], 3)
tube('trim', [V((0, 0, T - 0.14)), V((0, 0, T - 0.21))], [0.1, 0.11], 7)
ball(RED, (0, 0, T - 0.42), 0.23, (1, 1, 0.95), 1)
tube('trim', [V((0, 0, T - 0.62)), V((0, 0, T - 0.68))], [0.11, 0.08], 7)
floor(0, 0, R + 0.5, 0, 0.22)
solid(0, 0, 0.5, 0, 1.0)
for i, p in enumerate(hexa):
    solid(p.x * R, p.y * R, 0.16, 0, 3)
    if i != 4:
        m = (hexa[i] + hexa[(i + 1) % 6]) / 2 * (R - 0.1)
        solid(m.x, m.y, 0.86, 0.14, 1.05, math.atan2(m.x, -m.y))
lamp(0, 0, T - 0.42, 10)
shape('resthut', far=0.2, weight=1.0)

image = bpy.data.images.new('wayside', SIZE, SIZE)
wood = dict(edge=0.65, tone=0.18)
MATS = {
    'step': paint(image, 'step', '#807d71', '#a29f91', '#cdc8b8', '#46463c', moss=0.0, cracks=0.7, edge=0.85, tone=0.3),
    'stone': paint(image, 'stone', '#77766c', '#9a9788', '#c8c4b2', '#3f4038', moss=0.7, cracks=0.8, edge=0.8, tone=0.2),
    'rough': paint(image, 'rough', '#6c6c62', '#8f8c7e', '#bab5a4', '#3a3b33', moss=0.6, cracks=0.8, edge=0.8, tone=0.36),
    'post': paint(image, 'post', '#4b3426', '#664836', '#8f6a4e', '#271912', stretch=(1.8, 1.8, 0.35), **wood),
    'beam': paint(image, 'beam', '#5a3424', '#734632', '#a06e4e', '#2c1a12', stretch=(0.6, 0.6, 1.8), **wood),
    'under': paint(image, 'under', '#4a2c1d', '#5f3b27', '#7d5439', '#2c1a12', stretch=(0.5, 0.5, 2), **wood),
    'board': paint(image, 'board', '#6a5340', '#86684e', '#ad8a68', '#35271c', stretch=(0.6, 1.6, 1.6), edge=0.7, tone=0.34),
    'plate': paint(image, 'plate', '#a07a50', '#bd966a', '#dcb98a', '#5a3f26', stretch=(0.35, 1.6, 2.4), edge=0.8, tone=0.06),
    'trim': paint(image, 'trim', '#94692e', '#b98a48', '#e4bf7c', '#54381a', edge=0.8, tone=0.08),
    'gold': paint(image, 'gold', '#c99a2e', '#e8c04c', '#fbe596', '#6e5018', edge=0.5, tone=0.2),
    'bronze': paint(image, 'bronze', '#54604e', '#7c7a52', '#c0a868', '#2a2c22', edge=0.8, tone=0.1),
    'wall': paint(image, 'wall', '#c9b88f', '#dfd0ae', '#f2e8d0', '#7f6b4c', cracks=0.5, edge=0.4, tone=0.0),
    'tile': paint(image, 'tile', '#2f4a4a', '#44675f', '#86ab98', '#182724', edge=0.6, tone=0.26, bands=(1, 3.2)),
    'tileside': paint(image, 'tileside', '#2f4a4a', '#44675f', '#86ab98', '#182724', edge=0.6, tone=0.26, bands=(0, 3.2)),
    'dark': paint(image, 'dark', '#161f21', '#1f2a2c', '#334345', '#0b1112', edge=0.4, tone=0.0),
    'glyph': paint(image, 'glyph', '#e8bd5c', '#f2cf7a', '#fff0bc', '#9a6a26', edge=0.5, tone=0.0),
    'red': paint(image, 'red', '#8a241c', '#a83226', '#cf5a48', '#4a120e', edge=0.6, tone=0.06),
    'blue': paint(image, 'blue', '#24506c', '#356c8c', '#7eb0c4', '#142c3c', edge=0.7, tone=0.05),
    'green': paint(image, 'green', '#265c48', '#38785c', '#80b698', '#143226', edge=0.7, tone=0.05),
    'cloth': paint(image, 'cloth', '#dccba4', '#efe4c6', '#fff8e6', '#93805c', edge=0.4, tone=0.04),
    'teal': paint(image, 'teal', '#2c6a72', '#3f8a8e', '#86c4bc', '#17383e', edge=0.5, tone=0.08),
    'robe': paint(image, 'robe', '#8a5a26', '#b07c36', '#dcb068', '#4a2e12', edge=0.6, tone=0.0),
    'skin': paint(image, 'skin', '#c48a62', '#dba67c', '#f2caa2', '#7a4c30', edge=0.5, tone=0.0),
    'rope': paint(image, 'rope', '#9a7d50', '#bd9e6c', '#e0c796', '#5a4426', edge=0.6, tone=0.05),
    'thatch': paint(image, 'thatch', '#7a6238', '#a08450', '#cdb27a', '#46361c', stretch=(2.6, 2.6, 0.5), edge=0.6, tone=0.0, moss=0.0),
    'straw': paint(image, 'straw', '#6a5430', '#8c7044', '#b8986a', '#3a2c18', stretch=(2.6, 2.6, 0.5), edge=0.6, tone=0.0),
    'jar': paint(image, 'jar', '#6a3f28', '#8a5638', '#b9835a', '#3a2014', edge=0.6, tone=0.16),
    'fruit': paint(image, 'fruit', '#c25a2a', '#e07f36', '#f8b46a', '#6e2c14', edge=0.5, tone=0.2),
}
finish_set(MATS, OUT, SIZE)
