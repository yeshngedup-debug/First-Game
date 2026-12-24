"""Builds what stands in the Elderwood beside its giants, and the frozen splash in the Aurora Ice.

    blender -b --factory-startup --python art/wilds.py -- src/assets/wilds.glb

Toadstools as high as a house that throw off whoever lands on them, brackets of fungus that make a stair round a trunk, the deck they lead
to, and the crown a stone throws up when it falls into water, frozen as it stood. Metres, z up, fronts towards -y. The giants
themselves are grown by `grove.py`; `wilds.ts` places everything.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from halls import lantern
from kit import DRAFT, ball, box, finish_set, floor, lamp, paint, put, shape, tube
from timber import Q

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = int(os.environ.get('PAGE', 1024 if DRAFT else 2048))
bpy.ops.wm.read_factory_settings(use_empty=True)
V, M = Vector, Matrix
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
rnd = random.Random(77)
kit.MADE.update(cap=16, capling=16, stem=16, gill=16, shelf=16, shelfrim=16, ice=18, wave=18, frost=2, rope=10)
fbm = lambda p, n=4: sum(noise.noise(p * 2.03 ** i) * 0.5 ** i for i in range(n))
GLOW = 'lit #46d8bc'
EDGE = 'lit #8ff0dc'


def lathe(kind, rows, n, at=V(), bend=None, wob=0.0, arc=None, seed=0.0):
    """A turned body given as rings (radius, height); `wob` makes it uneven, `arc` cuts a slice out of it."""
    bm = bmesh.new()
    a0, a1 = arc or (0, math.tau)
    m = n if arc is None else n + 1
    vs = []
    for r, z in rows:
        ring = []
        for k in range(m):
            a = a0 + (a1 - a0) * k / n
            q = r * (1 + wob * fbm(V((math.cos(a) * 1.3 + seed, math.sin(a) * 1.3, z * 0.2)), 3))
            p = V((math.cos(a) * q, math.sin(a) * q, z + wob * 0.6 * r * noise.noise(V((math.cos(a) * 1.1, math.sin(a) * 1.1 + seed, 3.0)))))
            ring.append(bm.verts.new(at + (bend(p) if bend else p)))
        vs.append(ring)
    for a, b in zip(vs, vs[1:]):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % m], b[(k + 1) % m], b[k]))
    put(kind, bm, tidy=False)


def toadstool(at, h, r, lean, n, seed, spots=9, gills=26, cap='cap'):
    """A stem, its ring, a domed cap with warts, and gills that shine."""
    top = at + V((lean[0], lean[1], h))
    mid = at + V((lean[0] * 0.25, lean[1] * 0.25, h * 0.5))
    k = r / 2.2
    tube('stem', [at - Z * 0.4, at + Z * 0.1 * h, mid, top + Z * 0.25 * k], [0.44 * k + 0.03, 0.34 * k + 0.02, 0.26 * k + 0.02, 0.36 * k + 0.02], 14)
    lathe('stem', [(0.27 * k, 0.12 * k), (0.52 * k, -0.06 * k), (0.62 * k, -0.2 * k), (0.5 * k, -0.14 * k), (0.27 * k, 0.02 * k)], 20, at + V((lean[0] * 0.62, lean[1] * 0.62, h * 0.74)), wob=0.12, seed=seed)
    over = [(0.02, 0.98), (0.3, 0.96), (0.62, 0.86), (0.98, 0.68), (1.34, 0.42), (1.68, 0.1), (1.96, -0.26), (2.14, -0.58), (2.2, -0.78)]
    under = [(2.2, -0.78), (2.12, -0.86), (1.98, -0.76), (1.5, -0.38), (0.9, -0.02), (0.32, 0.16)]
    lathe(cap, [(a * k, b * k) for a, b in reversed(over)], n, top, wob=0.07, seed=seed)
    lathe('gill', [(a * k, b * k) for a, b in reversed(under)], n, top, wob=0.07, seed=seed)
    for i in range(gills):
        a = i / gills * math.tau
        o = V((math.cos(a), math.sin(a), 0))
        tube(GLOW, [top + o * k * 0.42 + Z * k * 0.06, top + o * k * 1.2 - Z * k * 0.28, top + o * k * 1.9 - Z * k * 0.8], [0.018 * k, 0.034 * k, 0.012 * k], 4, up=Z)
    for i in range(spots):
        a, t = i * 2.4 + seed, 0.25 + 0.68 * ((i + 0.5) / spots) ** 0.6
        q = t * 1.95
        z = 0.98 - 0.42 * q ** 2 * 0.72 - 0.02
        ball('wart', top + V((math.cos(a) * q * k, math.sin(a) * q * k, z * k)), (0.1 + 0.14 * rnd.random()) * k, (1, 1, 0.42), 2)


N = 28 if DRAFT else 48
toadstool(V((-0.3, -0.12, 0)), 3.6, 2.2, (0.3, 0.12), N, 0.0)
shape('toadstool1', far=0.16, weight=8)
toadstool(V(), 2.3, 1.9, (-0.2, 0.1), N, 5.0, spots=7)
toadstool(V((1.9, -0.8, 0)), 1.25, 0.85, (0.14, -0.1), 24, 7.0, spots=5, gills=16, cap='capling')
shape('toadstool2', far=0.16, weight=8)
# A family of small ones, for the feet of trees and the banks of ponds.
for i in range(9):
    a, q = i * 2.4, 0.16 + 0.13 * i
    s = 0.62 - 0.04 * i + 0.1 * rnd.random()
    toadstool(V((math.cos(a) * q, math.sin(a) * q, 0)), 0.85 * s + 0.12, 0.34 * s, (math.cos(a) * 0.1, math.sin(a) * 0.1), 14, i * 3.1, spots=0, gills=9, cap='capling')
shape('glowcaps', far=0.2, weight=6)


# A bracket of fungus: it grows out of the trunk at y = 0 towards -y, its top level with the ground plane.
def bracket(r, thick, n, seed, at=V()):
    arc = (-math.pi - 0.42, 0.42)
    lathe('shelf', [(r * t, 0.03 + 0.05 * math.sin(t * 9 + seed) * t + 0.05 * max(0, t - 0.8) * 5) for t in (1.0, 0.95, 0.86, 0.72, 0.55, 0.36, 0.05)], n, at, wob=0.1, arc=arc, seed=seed)
    lathe('gill', [(r * 0.05, -thick), (r * 0.4, -thick * 0.86), (r * 0.7, -thick * 0.56), (r * 0.9, -thick * 0.26), (r * 1.0, -0.06)], n, at, wob=0.1, arc=arc, seed=seed)
    pts = []
    for k in range(n + 1):
        a = arc[0] + (arc[1] - arc[0]) * k / n
        q = r * (1 + 0.1 * fbm(V((math.cos(a) * 1.3 + seed, math.sin(a) * 1.3, 0)), 3))
        pts.append(at + V((math.cos(a) * q, math.sin(a) * q, 0.0 + 0.06 * r * noise.noise(V((math.cos(a) * 1.1, math.sin(a) * 1.1 + seed, 3.0))))))
    tube('shelfrim', pts, [0.075] * len(pts), 6, up=Z)
    for i in range(1, 15):
        a = arc[0] + (arc[1] - arc[0]) * i / 15
        o = V((math.cos(a), math.sin(a), 0))
        tube(GLOW, [at + o * r * 0.34 - Z * thick * 0.9, at + o * r * 0.7 - Z * (thick * 0.58 + 0.015), at + o * r * 0.94 - Z * (thick * 0.2 + 0.03)], [0.014, 0.024, 0.01], 4, up=Z)


for i, (r, thick) in enumerate(((1.65, 0.62), (1.8, 0.5))):
    bracket(r, thick, 34, 2.0 + i * 4.4)
    bracket(0.62, 0.3, 14, 9.0 + i, V((1.5 - 3.0 * i, 0.12, -0.75)))
    shape(f'bracket{i + 1}', far=0.2, weight=9)

# The deck round the oldest trunk: planks laid like the rays of the sun, on beams and struts let into the bark.
IN, OUT_R = 3.4, 8.4
n = 60
HATCH, EDGE_R = 12 / 60 * math.tau, 6.9
for i in range(n):
    a = (i + 0.5) / n * math.tau
    wide = math.tau / n
    bm = bmesh.new()
    r0, r1 = EDGE_R if i < 12 else IN, OUT_R + rnd.uniform(-0.12, 0.12)
    z = rnd.uniform(-0.012, 0.012)
    g = 0.012
    vs = [bm.verts.new(V((math.cos(a + s * (wide / 2 - g / r * 1.2)) * r, math.sin(a + s * (wide / 2 - g / r * 1.2)) * r, z + h))) for h in (0, -0.09) for r, s in ((r0, -1), (r1, -1), (r1, 1), (r0, 1))]
    for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
        bm.faces.new([vs[k] for k in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    put('board', bm, tidy=False)
for r, from_ in ((4.6, 8), (6.4, 8), (7.05, 0), (8.0, 0)):
    ks = range(from_, 41 if r != 7.05 else 9)
    tube('beam', [V((math.cos(k / 40 * math.tau) * r, math.sin(k / 40 * math.tau) * r, -0.2)) for k in ks], [0.13] * len(ks), 5, up=Z)
for i in range(14):
    # Two beams frame the hatch; the rest stand like spokes.
    a = (0.0, HATCH)[i - 12] if i > 11 else (i + 0.5) / 12 * math.tau
    o = V((math.cos(a), math.sin(a), 0))
    tube('beam', [o * (6.9 if i < 2 else 2.6) - Z * 0.38, o * 8.3 - Z * 0.38], [0.16, 0.14], 6, up=Z)
    if 2 <= i < 10:
        tube('beam', [o * 2.9 - Z * 4.6, o * 5.0 - Z * 2.2, o * 7.3 - Z * 0.5], [0.18, 0.15, 0.13], 7, up=Z)
    # Ropes as thick as an arm carry the rim from above.
    if i < 12:
        tube('rope', [o * 8.15 - Z * 0.3, o * 5.6 + Z * 4.0, o * 2.6 + Z * 9.0], [0.05] * 3, 6)
R = OUT_R - 0.18
posts = [k for k in range(24) if not 4 <= k < 6]
for k in posts:
    a = k / 24 * math.tau
    p = V((math.cos(a) * R, math.sin(a) * R, 0))
    tube('post', [p - Z * 0.1, p + Z * 1.1], [0.075, 0.06], 7)
    ball('wart', p + Z * 1.13, 0.085, n=1)
    if k + 1 in posts or k == 23:
        b = (k + 1) / 24 * math.tau
        q = V((math.cos(b) * R, math.sin(b) * R, 0))
        for h, sag in ((0.98, 0.1), (0.55, 0.08)):
            tube('rope', [p + Z * h, (p + q) / 2 + Z * (h - sag), q + Z * h], [0.032] * 3, 5, up=Z)
for i in range(6):
    a = (i + 0.35) / 6 * math.tau
    p = V((math.cos(a) * (R - 0.05), math.sin(a) * (R - 0.05), 0))
    o = V((math.cos(a), math.sin(a), 0))
    tube('post', [p, p + Z * 2.3, p + Z * 2.62 - o * 0.4, p + Z * 2.55 - o * 0.75], [0.07, 0.06, 0.05, 0.04], 7, up=Z)
    c = p - o * 0.75
    lantern(c.x, c.y, 2.05, 0.19)
# Something to sit on, and a low table with a pot.
for s in (-1, 1):
    a = -Q + s * 0.3
    box('beam', V((math.cos(a) * 6.4, math.sin(a) * 6.4, 0.22)), (1.3, 0.42, 0.1), w=0.02, m=None)
    for e in (-1, 1):
        box('beam', V((math.cos(a) * 6.4 + e * 0.48, math.sin(a) * 6.4, 0.09)), (0.12, 0.34, 0.2), w=0.01)
tube('beam', [V((0, -5.6, 0)), V((0, -5.6, 0.34))], [0.3, 0.46], 14)
ball('wart', (0.02, -5.62, 0.44), 0.13, (1, 1, 0.8), 2)
shape('eyrie', far=0.12, weight=2.6)


# Ice ------------------------------------------------------------------------------------------------------------------------
def blade(h, wide, over, seed, at=V(), turn=0.0, n=26, m=14):
    """A blade of ice thrown up out of the lake: broad at the foot, drawn out thin and bent over at the top, ridged along its length."""
    rot = M.Rotation(turn, 4, 'Z')
    bm = bmesh.new()
    rows = []
    for i in range(n + 1):
        t = i / n
        # It rises steeply and falls over towards -y.
        y = -over * t ** 2.3
        z = h * (1 - (1 - t) ** 1.25) * (1 - 0.13 * t ** 3)
        w = wide * (1 - t) ** 0.72 * (0.86 + 0.14 * math.cos(t * 9 + seed)) + 0.02
        d = wide * 0.32 * (1 - t) ** 0.9 + 0.015
        dy, dz = -over * 2.3 * t ** 1.3, h * 1.25 * (1 - t) ** 0.25 * 0.95 + 0.4
        l = math.hypot(dy, dz)
        side, along = X, V((0, dz / l, -dy / l))
        ring = []
        for k in range(m):
            a = k / m * math.tau
            c, s = math.cos(a), math.sin(a)
            # Facets, not curves.
            ridge = 1 + 0.2 * ((k % 2) * 2 - 1) * (1 - t * 0.5) + 0.16 * noise.noise(V((c * 1.4 + seed, s * 1.4, t * 5)))
            ring.append(bm.verts.new(at + rot @ (V((0.12 * wide * math.sin(t * 5 + seed), y, z)) + side * c * w * 0.5 * ridge + along * s * d * ridge)))
        rows.append(ring)
    for a, b in zip(rows, rows[1:]):
        for k in range(m):
            bm.faces.new((a[k], a[(k + 1) % m], b[(k + 1) % m], b[k]))
    bm.faces.new(rows[-1])
    put('ice', bm, tidy=False)


def shardfoot(r, n, seed):
    for i in range(n):
        a = i * 2.39996 + seed
        q = r * (0.45 + 0.6 * math.sqrt((i + 0.5) / n))
        h = rnd.uniform(1.2, 4.6) * (1.2 - 0.5 * q / r)
        blade(h, h * 0.42, h * rnd.uniform(0.05, 0.4), i + seed, V((math.cos(a) * q, math.sin(a) * q * 0.7, -0.5)), a + Q + rnd.uniform(-0.6, 0.6), 7, 8)


# The splash: a sheet of water thrown up in a ring, torn into fingers with a bead at the tip of each, all of it ice. Two gaps lead in, before
# (-y) and behind. Sculpted at a quarter of its size, so that the brushes suit it.
F = 0.25
RING = 44.0


def rim(a):
    """How high the sheet stands at an angle, and how far it is open there."""
    gap = min(abs(math.remainder(a - g, math.tau)) for g in (-Q, Q))
    k = max(0.0, min(1.0, (gap - 0.12) / 0.26))
    k = k * k * (3 - 2 * k)
    p = V((math.cos(a), math.sin(a), 0))
    return (10.5 + 5.5 * noise.noise(p * 2.7) + 2.4 * noise.noise(p * 7.3)) * k, k


TIPS = []
for i in range(27):
    a = (i + 0.5 + rnd.uniform(-0.28, 0.28)) / 27 * math.tau
    h, k = rim(a)
    if k > 0.55:
        TIPS.append((a, rnd.uniform(7, 15) * (0.6 + 0.4 * k) * (1.25 if i % 4 == 0 else 1), rnd.uniform(0.45, 0.8)))
for i in range(44):
    a = i * 2.39996 + 0.7
    h, k = rim(a)
    if k > 0.4:
        TIPS.append((a, rnd.uniform(2.2, 5.4), rnd.uniform(0.3, 0.42)))


def sheet(a):
    h, k = rim(a)
    for b, tall, _ in TIPS:
        # The sheet climbs into every finger and hangs between them.
        h += (4.6 if tall > 6 else 1.6) * k * math.exp(-abs(math.remainder(a - b, math.tau) * RING / 2.5) ** 1.25)
    return h


def lean(a, z):
    """How far out the sheet has come at a height, with the flutes the water drew."""
    p = V((math.cos(a), math.sin(a), 0))
    up = max(0.0, z) / 16
    return RING + 8.5 * up ** 1.7 + 2.2 * max(0, 1 - max(0, z) / 3.5) ** 2 + (0.35 + 0.8 * up) * (noise.noise(p * 11 + Z * up) + 0.7 * noise.noise(p * 26 + Z * up * 0.6))


n, m = (240, 10) if DRAFT else (560, 18)
bm = bmesh.new()
rows = []
for i in range(n):
    a = i / n * math.tau
    o = V((math.cos(a), math.sin(a), 0))
    h = sheet(a)
    ring = []
    for side in (1, -1):
        for j in range(m + 1):
            t = j / m if side > 0 else 1 - j / m
            z = -2.4 + (h + 2.4) * t
            d = 0.52 + 1.4 * (1 - t) ** 1.3
            ring.append(bm.verts.new((o * (lean(a, z) + side * d / 2) + Z * z) * F))
    rows.append(ring)
for i in range(n):
    p, q = rows[i], rows[(i + 1) % n]
    for j in range(len(p)):
        k = (j + 1) % len(p)
        bm.faces.new((p[j], q[j], q[k], p[k]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
put('wave', bm, tidy=False)
DROPS = []
for i, (a, tall, wide) in enumerate(TIPS):
    o = V((math.cos(a), math.sin(a), 0))
    s = V((-math.sin(a), math.cos(a), 0)) * rnd.uniform(-0.16, 0.16)
    h = sheet(a)
    at = lambda z, out=0.0: o * (lean(a, z) + out) + Z * z
    p0, p1 = at(h * 0.45), at(h - 0.4)
    p2 = p1 + (o * 0.34 + Z * 0.94 + s) * tall * 0.42
    p3 = p2 + (o * 0.62 + Z * 0.74 + s * 1.6) * tall * 0.36
    p4 = p3 + (o * 0.86 + Z * 0.34 + s * 2) * tall * 0.2
    r = 0.34 + 0.08 * tall
    tube('wave', [p * F for p in (p0, p1, p2, p3, p4)], [r * 1.15 * F, r * F, r * 0.58 * F, r * 0.4 * F, r * 0.34 * F], 12)
    ball('wave', p4 * F, wide * 1.25 * F, n=3)
    if tall > 6 and i % 2 == 0:
        DROPS.append((p4, o * 0.9 + Z * 0.1 + s * 2, wide))
for i in range(60):
    a = i * 2.39996
    h, k = rim(a)
    if k > 0.3:
        ball('wave', (V((math.cos(a), math.sin(a), 0)) * (RING + rnd.uniform(-4.5, 5.5)) - Z * 0.4) * F, rnd.uniform(1.0, 2.6) * F, (1.3, 1.3, 0.5), 2)
shape('splash', carve=9000 if DRAFT else 34000, reach=0.04, melt=0.085, scale=4, weight=0.3, far=0.12, sharp=60)
# Beads that had just let go, each on the thread it was drawn from, and icicles along the hanging rim.
for p, way, wide in DROPS:
    q = p
    for k in range(rnd.choice((1, 2, 2, 3))):
        nxt = q + way.normalized() * rnd.uniform(1.5, 2.6) + Z * (0.5 - 0.65 * k)
        r = wide * (0.95 - 0.2 * k)
        tube('ice', [q, (q + nxt) / 2, nxt], [0.17, 0.07, 0.15], 6)
        ball('ice', nxt, r, (1, 1, 1.06), 3)
        q = nxt
for i in range(170):
    a = i * 2.39996 + 0.3
    h = sheet(a)
    if h < 7:
        continue
    z = h * rnd.uniform(0.62, 0.94)
    p = V((math.cos(a), math.sin(a), 0)) * (lean(a, z) + 0.2) + Z * z
    l = rnd.uniform(0.9, 3.4)
    tube('ice', [p + Z * 0.3, p - Z * l * 0.35, p - Z * l], [0.24, 0.15, 0.015], 6)
shape('splashdrops', weight=0.9)
# Lesser spikes for the shore and the tarns.
for i in range(6):
    a = i * 2.39996
    h = 7.5 - i * 1.0
    blade(h, h * 0.27, h * 0.16, 20.0 + i, V((math.cos(a) * 0.42 * i, math.sin(a) * 0.42 * i, -0.6)), a + Q, 9, 9)
ball('frost', (0, 0, -0.25), 2.1, (1.3, 1.2, 0.36), 2)
shape('icespike', far=0.2, weight=2.2)
# In the middle the jet that leaps up last, and the last drop of all: it still holds some light.
lathe('ice', [(5.2, -0.5), (4.0, 0.16), (2.7, 0.5), (1.7, 1.15), (1.06, 2.1), (0.78, 3.1), (0.6, 4.1), (0.36, 4.75), (0.15, 5.05)], 22 if DRAFT else 36, wob=0.07, seed=3.0)
for r, h, k in ((8.2, 0.42, 1.0), (12.5, 0.3, 1.2)):
    # Ripples that stood still.
    lathe('ice', [(r + 1.5 * k, -0.2), (r + 0.75 * k, h * 0.5), (r + 0.1, h), (r - 0.7 * k, h * 0.4), (r - 1.6 * k, -0.2)], 40 if DRAFT else 90, wob=0.03, seed=r)
ball('lit #7fd6ff', (0, 0, 5.85), 0.92, (1, 1, 1.05), 4)
ball('lit #c9f2ff', (0.1, 0, 7.35), 0.3, n=3)
tube('ice', [V((0, 0, 6.6)), V((0.05, 0, 7.1))], [0.12, 0.05], 6)
shape('iceheart', weight=1.6)

image = bpy.data.images.new('wilds', SIZE, SIZE)
wood = dict(edge=0.65, tone=0.14)
MATS = {
    # The red of lingzhi, the fungus of long life: dark lacquer in the middle, amber further out, a cream lip.
    'cap': paint(image, 'cap', '#8e2517', '#b5361f', '#ea8a52', '#4d120c', edge=0.35, tone=0.22, grade=[(3, 0.2, 1.2, '#5c140e', 0.75, 0.3), (3, 2.02, 1.5, '#e08a42', 0.8, 0.22), (3, 2.2, 2.0, '#fbe9c2', 0.95, 0.12)]),
    'capling': paint(image, 'capling', '#b5422a', '#d4643a', '#f6bd84', '#6b2012', edge=0.8, tone=0.2),
    'stem': paint(image, 'stem', '#a9a48f', '#cfc9b2', '#f2eedb', '#5e5a4a', stretch=(3, 3, 0.35), edge=0.5, tone=0.12),
    'gill': paint(image, 'gill', '#4f7f7c', '#79aea6', '#c2ead8', '#1f3c3e', edge=0.4, tone=0.1),
    'wart': paint(image, 'wart', '#d8d2bd', '#f0ebda', '#fffdf2', '#8f8a78', edge=0.5, tone=0.08),
    'shelf': paint(image, 'shelf', '#8c3a20', '#b4552c', '#e9a765', '#47180f', edge=0.4, tone=0.26, grade=[(3, 0.2, 1.0, '#4a1810', 0.8, 0.2), (3, 1.62, 1.15, '#eaa458', 0.85, 0.2)]),
    'shelfrim': paint(image, 'shelfrim', '#d9c8a0', '#efe2c0', '#fffbe6', '#94845c', edge=0.5, tone=0.06),
    'board': paint(image, 'board', '#7a5a40', '#987353', '#c09a74', '#3f2c1e', stretch=(0.7, 0.7, 2), edge=0.6, tone=0.24),
    'beam': paint(image, 'beam', '#5b4230', '#775740', '#a07c5c', '#2c1e14', stretch=(0.8, 0.8, 1.2), **wood),
    'post': paint(image, 'post', '#6a4c36', '#86624a', '#b08a66', '#33231a', stretch=(2.0, 2.0, 0.3), **wood),
    'rope': paint(image, 'rope', '#8a7550', '#ab9468', '#d0bb8c', '#4d3f28', edge=0.6, tone=0.05),
    'gold': paint(image, 'gold', '#b9812a', '#e6b24a', '#fff0b4', '#6e4715', edge=1.0, tone=0.04, deep=0.2),
    'trim': paint(image, 'trim', '#b9852f', '#deac4a', '#ffe6a2', '#6f4c1b', edge=0.9, tone=0.05),
    'red': paint(image, 'red', '#a02a20', '#c23b2c', '#e2684f', '#5f1812', edge=0.4, tone=0.05),
    'ice': paint(image, 'ice', '#7fb8d8', '#b4def0', '#f4fdff', '#2f6f9c', stretch=(1.2, 1.2, 0.25), edge=0.9, tone=0.2),
    'wave': paint(image, 'wave', '#7dc0e4', '#a9dcf4', '#eefcff', '#3f94c8', stretch=(1.6, 1.6, 0.3), edge=0.4, tone=0.0, grade=[(2, 0.0, 3.4, '#2f86b8', 0.72), (2, 7.0, 3.6, '#d8f3fd', 0.6)]),
    'frost': paint(image, 'frost', '#c4d8e8', '#e4eff8', '#ffffff', '#8aa8c4', edge=0.4, tone=0.1),
}
finish_set(MATS, OUT, SIZE)
