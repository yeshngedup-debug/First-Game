"""Builds the court of the Dragon King at the bottom of the sea, and the reef it grew out of.

    blender -b --factory-startup --python art/seacourt.py -- src/assets/seacourt.glb court
    blender -b --factory-startup --python art/seacourt.py -- src/assets/reef.glb reef

What the tales agree on is a crystal palace on the floor of the Eastern Sea, coral, pearls that shine by themselves, and the iron pillar
with gilded ends that Yu the Great left behind to keep the sea calm. Halls and stairs come from `halls.py`, like those of the other palaces,
under tiles as green as deep water. Metres, z up, fronts towards -y. `seaside.ts` places everything.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import halls
import kit
from dragon import dragon, round_post
from halls import flight, great_hall, great_items, great_notes, move, noted, rail, ring, side_hall, side_notes, side_signs, turned
from kit import DRAFT, ball, box, finish_set, floor, gather, lamp, paint, put, ramp, roofing, shape, solid, tube
from timber import Q, glyph, lay, plate, scroll, sheet, spike

OUT, KIND = sys.argv[sys.argv.index('--') + 1:][:2]
SIZE = int(os.environ.get('PAGE', 1024 if DRAFT else 2048 if KIND == 'reef' else 4096))
bpy.ops.wm.read_factory_settings(use_empty=True)
V, M = Vector, Matrix
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
rnd = random.Random(41)
fbm = lambda p, n=4: sum(noise.noise(p * 2.03 ** i) * 0.5 ** i for i in range(n))
PEARL = 'lit #c9f4ff'
# Light behind the windows is the light of pearls, by day and by night.
halls.PANE, halls.RED, halls.PEARL = 'lit #3a9fae', 'lit #a8f0f6', PEARL
# No timber down here: columns of coral, walls of shell, beams of green stone.
kit.MADE.update(post=16, panel=2, door=2, beam=2, under=2, blue=11, green=11, red=16, silk=11, dark=2, white=2, floor=2, paving=1, iron=7, bark=16)


def turn_to(d):
    """A turn that brings z onto `d`."""
    return d.to_track_quat('Z', 'Y').to_matrix().to_4x4()


# The reef ----------------------------------------------------------------------------------------------------------------
def bough(kind, p, d, r, long, left, fork=(2, 3), spread=0.7, rise=0.25, bend=0.25, sides=7, thin=0.74, short=0.8, tip=None, flat=None):
    """A branch of coral with all that grows from it. `flat` keeps it in the plane across that direction, as sea fans are."""
    pts, rad = [p], [r]
    n = 3
    for i in range(n):
        d = d + V([rnd.uniform(-1, 1) for _ in range(3)]) * bend + Z * rise * 0.4
        if flat is not None:
            d -= flat * d.dot(flat) * 0.92
        d.normalize()
        p = p + d * long / n
        pts.append(p)
        rad.append(r * (1 - (1 - thin) * (i + 1) / n))
    if not left:
        rad[-1] *= 0.72
    tube(kind, pts, rad, max(4, sides - (0 if left > 1 else 2)), up=Y if abs(d.y) < 0.9 else X)
    if not left:
        ball(tip or kind, p, rad[-1] * 1.12, n=1)
        return
    k = rnd.randint(*fork)
    a0 = rnd.uniform(0, math.tau)
    for i in range(k):
        side = d.cross(V((math.cos(a0 + i * math.tau / k), math.sin(a0 + i * math.tau / k), 0.3))).normalized()
        if flat is not None:
            side = d.cross(flat).normalized() * (1 if (i + left) % 2 else -1)
        q = (d + side * spread * rnd.uniform(0.7, 1.15) + Z * rise).normalized()
        bough(kind, p - d * r * 0.2, q, rad[-1] * rnd.uniform(0.86, 1.0), long * short * rnd.uniform(0.8, 1.15), left - 1, fork, spread, rise, bend, sides, thin, short, tip, flat)


def skin(kind, rows, close=True, tidy=True):
    """A sheet given as rings of points, closed into a tube of rings when `close`."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in row] for row in rows]
    n = len(rows[0])
    for a, b in zip(vs, vs[1:]):
        for k in range(n if close else n - 1):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    put(kind, bm, tidy=tidy)


def husk(kinds, slices, ends=True):
    """A thin closed body given as slices, each running out along one side and back along the other: `kinds` names the paint of both sides."""
    n, half = len(slices[0]), len(slices[0]) // 2
    keep = bmesh.new()
    vs = [[keep.verts.new(p) for p in row] for row in slices]
    tag = keep.faces.layers.int.new('side')
    for a, b in zip(vs, vs[1:]):
        for k in range(n):
            keep.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))[tag] = 0 if k < half else 1
    for row in (vs[0], vs[-1]):
        for k in range(half - 1):
            keep.faces.new((row[k], row[k + 1], row[n - 2 - k], row[n - 1 - k]))[tag] = 1
    bmesh.ops.recalc_face_normals(keep, faces=keep.faces)
    for side, kind in enumerate(kinds):
        bm = keep.copy()
        layer = bm.faces.layers.int['side']
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[layer] != side], context='FACES')
        put(kind, bm, tidy=False)
    keep.free()


def clam():
    """A giant clam, open, with folds along its lips and a pearl as big as a head."""
    n, m = (48, 14) if DRAFT else (110, 26)
    for top in (0, 1):
        hinge = V((0, 0.72, 0))
        m4 = move((0, 0, 0.74)) @ (move(hinge) @ M.Rotation(-0.95, 4, 'X') @ M.Scale(-1, 4, Z) @ move(-hinge) if top else M())
        slices = []
        for k in range(n + 1):
            row = []
            for inner in (0, 1):
                for i in range(1, m + 1) if not inner else range(m, 0, -1):
                    t = i / m
                    a = (k / n - 0.5) * math.pi * 1.06
                    fold = math.cos(a * 5.0)
                    # Seen from above: a wide fan from the hinge, its rim thrown into five deep waves.
                    r = t * (1.55 + 0.12 * fold * t ** 2) * (0.82 + 0.18 * math.cos(a))
                    x, y = math.sin(a) * r * 1.2, 0.72 - math.cos(a) * r
                    deep = 0.62 * (1 - (2 * t - 1) ** 2) ** 0.6 * (0.5 + 0.5 * math.cos(a) ** 2) if t < 0.5 else 0.62 * (0.5 + 0.5 * math.cos(a) ** 2) * (1 - (2 * t - 1) ** 2 * 0.75)
                    ridge = 0.13 * fold * t ** 1.4 + 0.012 * math.sin(t * 60) * (1 - inner)
                    z = -deep + ridge * (1 if inner else 1) + (0.05 if inner else 0)
                    row.append(m4 @ V((x, y, z)))
            slices.append(row)
        husk(('shell', 'nacre'), slices)
        # Its mantle: a fat rippled lip just inside the rim.
        pts, rad = [], []
        for k in range(61):
            a = (k / 60 - 0.5) * math.pi * 0.98
            fold = math.cos(a * 5.0)
            r = 1.38 * (0.82 + 0.18 * math.cos(a)) + 0.1 * fold
            p = V((math.sin(a) * r * 1.18, 0.72 - math.cos(a) * r, -0.33 * (0.5 + 0.5 * math.cos(a) ** 2) + 0.115 * fold + 0.13))
            pts.append((move((0, 0, 0.74)) @ (move(V((0, 0.72, 0))) @ M.Rotation(-0.95, 4, 'X') @ M.Scale(-1, 4, Z) @ move(V((0, -0.72, 0))) if top else M())) @ p)
            rad.append(0.12 + 0.03 * math.sin(k * 2.1))
        tube('mantle', pts, rad, 7, 0.8, up=Z)
        for k in range(3, 58, 3):
            ball('glint', pts[k] + (Z if not top else -Z) * 0.08, 0.035, n=1)
    tube('shell', [V((-0.62, 0.74, 0.76)), V((-0.3, 0.82, 0.74)), V((0.3, 0.82, 0.74)), V((0.62, 0.74, 0.76))], [0.07, 0.15, 0.15, 0.07], 8)
    ball('mantle', (0, 0.1, 0.42), 0.6, (1.25, 0.9, 0.42), 3)
    ball(PEARL, (0, -0.02, 0.82), 0.3, n=3)


def shellfan(kind, c, r, ribs=11, m=None, n=9, thick=0.16):
    """A scallop standing upright, its hinge at `c`, facing -y."""
    m = m or M()
    cols = ribs * (6 if n < 8 else 10)
    slices = []
    for k in range(cols + 1):
        row = []
        for face in (0, 1):
            for i in range(1, n + 1) if not face else range(n, 0, -1):
                t = (i / n) ** 0.8
                a = (k / cols - 0.5) * math.pi * 0.92
                wave = math.cos(k / cols * ribs * math.tau)
                q = r * t * (1 + 0.035 * wave * t)
                out = -(0.2 * r * math.sin(t * math.pi * 0.62)) - 0.05 * r * wave * t ** 0.7
                row.append(m @ (V(c) + V((math.sin(a) * q, out + face * thick * r * 0.35, math.cos(a) * q))))
        slices.append(row)
    husk((kind, kind), slices)


if KIND == 'reef':
    # Staghorn: a thicket of antlers, white at every tip.
    for i in range(9):
        a = i * 2.4
        o = V((math.cos(a), math.sin(a), 0))
        bough('stag', o * 0.1 * math.sqrt(i), (o * 0.75 + Z * 0.8).normalized(), 0.085, 0.62, 3 if not DRAFT else 2, (2, 3), 0.62, 0.3, 0.2, 6, 0.8, 0.8, 'tip')
    ball('stag', (0, 0, 0.0), 0.42, (1.2, 1.2, 0.5), 2)
    shape('staghorn', far=0.16, weight=1.0)
    # The red tree of the tales, twice as tall as a man and worth a kingdom.
    for i in range(3):
        a = i * 2.1 + 0.4
        o = V((math.cos(a), math.sin(a), 0))
        bough('blood', o * 0.12, (o * 0.34 + Z).normalized(), 0.3 - 0.04 * i, 1.7 - 0.2 * i, 5 if not DRAFT else 3, (2, 2), 0.62, 0.16, 0.22, 9, 0.8, 0.82, 'bloodtip')
    ball('blood', (0, 0, 0.05), 0.62, (1.25, 1.15, 0.5), 3)
    shape('redtree', far=0.14, weight=1.0)
    # Sea fan: a net of twigs in one plane.
    for s in (-1, 0, 1):
        bough('fan', V((s * 0.05, 0, 0)), V((s * 0.7, 0, 1)).normalized(), 0.06, 0.5, 6 if not DRAFT else 4, (2, 2), 0.62, 0.12, 0.16, 5, 0.8, 0.84, None, Y)
    ball('fan', (0, 0, 0), 0.2, (1.5, 1.1, 0.5), 2)
    shape('seafan', far=0.16, weight=0.9)
    # Table coral: plates on a foot, one over the other, all of them stubble on top.
    for x, y, z, r, tilt in ((0, 0, 1.05, 1.5, 0.08), (0.75, 0.35, 0.62, 0.95, -0.14), (-0.7, -0.3, 0.45, 0.8, 0.16)):
        nn, mm = (64, 10) if DRAFT else (190, 44)
        mat = move((x, y, z)) @ M.Rotation(tilt, 4, 'X')
        rows = []
        for up in (1, 0):
            for i in range(mm + 1) if up else range(mm - 1, -1, -1):
                t = max(0.02, i / mm)
                row = []
                for k in range(nn):
                    a = k / nn * math.tau
                    q = r * t * (1 + 0.16 * noise.noise(V((math.cos(a) * 1.4, math.sin(a) * 1.4, x * 7))) + 0.05 * noise.noise(V((math.cos(a) * 6, math.sin(a) * 6, 3))) * t)
                    p = V((math.cos(a) * q, math.sin(a) * q, 0))
                    if up:
                        h = 0.13 * t * t + 0.06 * (1 - noise.voronoi(V((p.x * 9, p.y * 9, 0)))[0][0] * 1.6) * min(1, t * 3) + 0.02
                    else:
                        h = 0.13 * t * t - 0.05 - 0.36 * (1 - t) ** 2 - 0.02 * abs(math.sin(a * 21 + 3 * t))
                    if i == mm:
                        h = 0.13 * t * t + 0.0
                    row.append(mat @ (p + Z * h))
                rows.append(row)
        skin('table', rows)
        tube('table', [V((x * 0.35, y * 0.35, -0.1)), V((x * 0.7, y * 0.7, z * 0.5)), V((x, y, z - 0.12))], [0.34 * r, 0.2 * r, 0.34 * r], 10)
    shape('tablecoral', far=0.14, weight=1.0, carve=4200, reach=0.12, sharp=60)
    # Brain coral: domes with winding furrows.
    for x, y, r in ((0, 0, 1.0), (1.15, 0.3, 0.6), (-0.45, -1.0, 0.45)):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=5 if DRAFT else 7, radius=1)
        for v in bm.verts:
            d = v.co.normalized()
            p = d * r * 3.4 + V((x * 5, y * 3, 0))
            w = p + V((noise.noise(p * 0.8), noise.noise(p * 0.8 + V((7, 0, 0))), noise.noise(p * 0.8 + V((0, 9, 0))))) * 1.1
            f = noise.noise(w * 1.5)
            v.co = V((x, y, 0)) + V((d.x, d.y, d.z * 0.82)) * r * (1 + 0.06 * fbm(d * 2 + V((x, y, 0))) + (0.06 / r ** 0.5) * (min(1, abs(f) * 5.5) - 0.5))
        for f in bm.faces:
            f.smooth = True
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.25 * r], context='VERTS')
        put('brain', bm, tidy=False)
    shape('braincoral', far=0.12, weight=1.0, carve=3600, reach=0.12, sharp=70)
    # Tube sponges, open at the top.
    for i, (x, y, h, r) in enumerate(((0, 0, 1.7, 0.2), (0.34, 0.12, 1.25, 0.17), (-0.32, 0.16, 1.4, 0.18), (0.1, -0.34, 1.0, 0.16), (-0.26, -0.26, 0.75, 0.14), (0.42, -0.26, 0.6, 0.13), (-0.55, -0.05, 0.5, 0.12))):
        lean = V((x * 0.5, y * 0.5, 0))
        n = 18
        prof = [(0.55, -0.1), (0.72, 0.12), (0.86, 0.4), (0.95, 0.7), (1.08, 0.92), (1.12, 0.99), (1.0, 1.01), (0.78, 0.96), (0.66, 0.8), (0.55, 0.5)]
        skin('sponge2' if i % 3 == 1 else 'sponge', [[V((x, y, 0)) + lean * max(0, z) * h + V((math.cos(k / n * math.tau), math.sin(k / n * math.tau), 0)) * r * q * (1 + 0.09 * noise.noise(V((k * 0.9, z * 5, i)))) + Z * h * z for k in range(n)] for q, z in prof])
    shape('tubesponge', far=0.2, weight=1.0)
    # An anemone: a hundred soft fingers.
    ball('anem', (0, 0, 0.06), 0.4, (1, 1, 0.55), 2)
    for i in range(46 if DRAFT else 96):
        t = (i + 0.5) / (46 if DRAFT else 96)
        a, r = i * 2.39996, 0.4 * math.sqrt(t)
        o = V((math.cos(a), math.sin(a), 0))
        b = o * r + Z * (0.24 * math.sqrt(max(0, 1 - t)) + 0.06)
        l = 0.34 + 0.2 * rnd.random()
        w = V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * 0.12
        p2 = b + (o * (0.25 + 1.0 * t) + Z * (1.1 - 0.5 * t)).normalized() * l * 0.55 + w * 0.5
        p3 = p2 + (o * (0.5 + 0.7 * t) + Z * 0.75).normalized() * l * 0.5 + w
        tube('anem', [b, p2, p3], [0.03, 0.027, 0.022], 5)
        ball('anemtip', p3, 0.036, n=1)
    shape('anemone', far=0.2, weight=0.9)
    # A conch as long as a man, half sunk.
    path, rad = [], []
    turns, n = 5.2, 90 if DRAFT else 170
    for i in range(n + 1):
        t = i / n
        a = t * turns * math.tau
        k = math.exp(-2.6 * (1 - t))
        path.append(V((math.cos(a) * 0.5 * k, math.sin(a) * 0.5 * k, 1.75 * (1 - k) + 0.1)))
        rad.append(max(0.01, 0.44 * k * (1 + 0.3 * max(0, (t - 0.93) / 0.07) ** 2)))
    lying = move((0, 0.4, 0.44)) @ M.Rotation(1.35, 4, 'X') @ turned(0.7)
    tube('conch', [lying @ p for p in path], rad, 14, 1.0, up=(lying.to_3x3() @ Z))
    for i in range(int(n * 0.45), n, max(1, n // 42)):
        t = i / n
        a = t * turns * math.tau
        o = V((math.cos(a), math.sin(a), 0.35)).normalized()
        spike('conch', lying @ (path[i] + o * rad[i] * 0.9), lying @ (path[i] + o * rad[i] * 1.5), rad[i] * 0.2, 5)
    # Its mouth, lined with mother-of-pearl.
    d = (path[-1] - path[-2]).normalized()
    for r, k in ((0.5, 0.012), (0.4, 0.03)):
        tube('nacre' if r < 0.5 else 'conch', [lying @ (path[-1] + d * (k - 0.03)), lying @ (path[-1] + d * k)], [r, r], 16, up=(lying.to_3x3() @ Z))
    shape('conch', far=0.16, weight=1.0)
    clam()
    solid(0, 0.05, 1.3, 0, 1.1)
    lamp(0, 0, 1.0, 17, 'pearl')
    shape('clam', far=0.14, weight=1.2, carve=6200, reach=0.1, sharp=60)
    # A lamp of the avenue: coral grown round a stone foot, holding a pearl.
    for z, r, h in ((0.1, 0.62, 0.2), (0.3, 0.46, 0.2)):
        tube('stone', [V((0, 0, z - h / 2)), V((0, 0, z + h / 2 - 0.03)), V((0, 0, z + h / 2))], [r, r, r - 0.04], 8)
    tube('blood', [V((0, 0, 0.35)), V((0.05, 0.03, 0.9)), V((-0.04, 0, 1.5)), V((0, 0, 2.1))], [0.17, 0.12, 0.1, 0.13], 9)
    for i in range(5):
        a = i * math.tau / 5
        o = V((math.cos(a), math.sin(a), 0))
        tube('blood', [V((0, 0, 2.0)), V((0, 0, 2.18)) + o * 0.24, V((0, 0, 2.5)) + o * 0.36, V((0, 0, 2.86)) + o * 0.27, V((0, 0, 3.04)) + o * 0.3], [0.08, 0.075, 0.06, 0.04, 0.025], 6, up=o)
        ball('bloodtip', V((0, 0, 3.05)) + o * 0.3, 0.035, n=1)
        q = V((0, 0, 0.7 + 0.24 * i))
        tube('blood', [q, q + o * 0.2 + Z * 0.12, q + o * 0.26 + Z * 0.32], [0.05, 0.04, 0.02], 5)
    ball(PEARL, (0, 0, 2.55), 0.27, n=3)
    solid(0, 0, 0.45, 0, 2.9)
    lamp(0, 0, 2.55, 21, 'pearl')
    shape('pearllamp', far=0.18, weight=1.3)
    # What is left of older courts: a fallen column and a standing stump, long since the reef's.
    for name, long in (('oldcolumn', 0), ('stump', 1)):
        n, h = 20, (6.2 if long == 0 else 2.7)
        rows = []
        for i in range(33):
            z = h * i / 32
            rows.append([V((math.cos(k / n * math.tau), math.sin(k / n * math.tau), 0)) * (0.62 - 0.03 * z / h * 2) * (1 + 0.05 * math.cos(k / n * math.tau * 10)) * (1 + 0.07 * fbm(V((math.cos(k / n * math.tau) * 1.5, math.sin(k / n * math.tau) * 1.5, z * 0.8 + long * 9)))) + Z * (z + (0.45 * noise.noise(V((k * 0.35, long * 5, 0))) if i == 32 else 0)) for k in range(n)])
        m4 = M() if long else move((-3.1, 0, 0.36)) @ M.Rotation(Q, 4, 'Y')
        bm = bmesh.new()
        vs = [[bm.verts.new(m4 @ p) for p in row] for row in rows]
        for a, b in zip(vs, vs[1:]):
            for k in range(n):
                bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
        bm.faces.new(vs[0])
        bm.faces.new(vs[-1])
        put('stone', bm)
        if long:
            for z, r in ((0.12, 0.98), (0.36, 0.84)):
                tube('stone', [V((0, 0, z - 0.14)), V((0, 0, z + 0.08)), V((0, 0, z + 0.12))], [r, r, r - 0.07], 16)
        for i in range(5):
            z = h * (0.15 + 0.17 * i)
            a = rnd.uniform(0, math.tau) if long else rnd.uniform(2.3, 4.0)
            o = V((math.cos(a), math.sin(a), 0))
            bough('stag' if i % 2 else 'fan', m4 @ (o * 0.56 + Z * z), (m4.to_3x3() @ (o + Z * 0.3)).normalized(), 0.045, 0.24, 2, (2, 3), 0.7, 0.3, 0.2, 5, 0.8, 0.8, 'tip' if i % 2 else None)
        if long:
            solid(0, 0, 0.7, 0, h)
        else:
            solid(0, 0, 3.1, 0.55, 0.95)
        shape(name, far=0.16, weight=1.0)
    image = bpy.data.images.new(KIND, SIZE, SIZE)
    MATS = {
        'stag': paint(image, 'stag', '#b8542a', '#dd7a3e', '#ffb87a', '#6b2a18', edge=0.7, tone=0.12, grade=(2, 0.7, 2.1, '#ffe0b4', 0.5)),
        'tip': paint(image, 'tip', '#f3dcc4', '#fff0dc', '#ffffff', '#c79a78', edge=0.4, tone=0.03),
        'blood': paint(image, 'blood', '#9c1f20', '#c93430', '#f4705c', '#560f14', edge=0.75, tone=0.1, grade=(2, 2.0, 6.5, '#ff7a62', 0.4)),
        'bloodtip': paint(image, 'bloodtip', '#ff9c86', '#ffc0ac', '#ffe6da', '#c8513f', edge=0.4, tone=0.03),
        'fan': paint(image, 'fan', '#6a2f86', '#9a4fb4', '#d99cf0', '#3a1550', edge=0.6, tone=0.14, grade=(2, 1.2, 3.2, '#f0a6dc', 0.5)),
        'table': paint(image, 'table', '#7c6a34', '#a8924c', '#e8d694', '#3f3418', edge=0.95, tone=0.16, grade=(3, 0.9, 1.6, '#cfe0a8', 0.45)),
        'brain': paint(image, 'brain', '#4d6b2c', '#8aa544', '#dcea94', '#24350f', edge=1.0, tone=0.14, deep=0.12),
        'sponge': paint(image, 'sponge', '#a8791c', '#e0ae34', '#ffe08a', '#5f400c', edge=0.6, tone=0.12),
        'sponge2': paint(image, 'sponge2', '#5b3f9a', '#8565c6', '#c6b0f4', '#2f1e58', edge=0.6, tone=0.12),
        'anem': paint(image, 'anem', '#2f8f7a', '#5cc4a4', '#b4f4da', '#17493f', edge=0.4, tone=0.1, grade=(2, 0.3, 0.8, '#d8ffe8', 0.45)),
        'anemtip': paint(image, 'anemtip', '#e46a9a', '#ff9cc0', '#ffd8e6', '#94345a', edge=0.4, tone=0.03),
        'shell': paint(image, 'shell', '#a89a86', '#d2c4ac', '#fbf2dc', '#5c5244', cracks=0.1, edge=0.9, tone=0.16),
        'nacre': paint(image, 'nacre', '#c9d4e2', '#ece8f2', '#ffffff', '#9a8fae', edge=0.5, tone=0.14),
        'mantle': paint(image, 'mantle', '#1f4fae', '#2f86d2', '#86e0ea', '#152a6a', edge=0.4, tone=0.3, bands=(0, 5.0)),
        'glint': paint(image, 'glint', '#7ff0e0', '#b8fff2', '#ffffff', '#3fae9e', edge=0.3, tone=0.0),
        'conch': paint(image, 'conch', '#c08a5e', '#e2b488', '#fff0d2', '#7a4a30', edge=0.7, tone=0.14, bands=(2, 1.6)),
        'stone': paint(image, 'stone', '#6d7f74', '#93a596', '#cfdcc8', '#3a4a42', moss=0.35, cracks=0.4, edge=0.75, tone=0.16),
    }
    finish_set(MATS, OUT, SIZE)
    sys.exit()


# The court ---------------------------------------------------------------------------------------------------------------
def growth(p, d, k=1.0, left=3, kind='post'):
    """A sprig of living coral on the masonry."""
    bough(kind, V(p), V(d).normalized(), 0.1 * k, 0.6 * k, left if not DRAFT else 2, (2, 3), 0.65, 0.25, 0.22, 6, 0.8, 0.8, 'tip')


def pearls():
    """Whatever burned in these halls on land is a pearl down here."""
    for r in kit.NOTES.get('lamps', []):
        r[4] = 'pearl'


# The hall of the Dragon King: the great hall of the other courts, glazed and grown over.
GLAZE = ('tile', 'tileside')
K = 1.6
great_hall(K, GLAZE, 'CRYSTAL PALACE')
great_notes(K)
pearls()
for s in (-1, 1):
    lamp(s * 9.0, -13.5, 6.5, 26, 'pearl')
    lamp(s * 27.0, -13.0, 6.5, 24, 'pearl')
gather('seahall', great_items(K), far=0.1)
side_hall(1.45, GLAZE)
side_notes(1.45)
pearls()
lamp(0, -9.5, 3.4, 22, 'pearl')
gather('seaside', [('side_quarter', M()), ('side_front', M())], far=0.12)
side_signs(1.45, 'TREASURES', 'TIDES')

# Two terraces under the hall. Half of them, front stairs in the middle; a scallop set in every bay of the wall.
T, TIERS = 1.7, ((29.0, 17.5), (24.4, 13.0))
for k, (w, d) in enumerate(TIERS):
    z = k * T
    box('stone', (w / 2, 0, z + T / 2 - 0.35), (w, 2 * d, T + 0.4), w=0)
    box('white', (w / 2, 0, z + 0.16), (w + 0.36, 2 * d + 0.36, 0.32), w=0)
    box('white', (w / 2, 0, z + T - 0.13), (w + 0.3, 2 * d + 0.3, 0.2), w=0)
    lay('floor', sheet('', [[V((x, y, z + T - 0.02)) for x in (0, w + 0.1)] for y in (-d - 0.1, d + 0.1)])[1], Z)
    for a, b in ((V((4.7, -d, z + T)), V((w, -d, z + T))), (V((w, -d, z + T)), V((w, d, z + T))), (V((0, d, z + T)), V((w, d, z + T)))):
        rail(a, b, 2.7, last=a.y == -d and a.x > 4)
    for i in range(int((w - 7) / 3.4) + 1):
        shellfan('nacre', (6.6 + i * 3.4, -d - 0.04, z + 0.36), 0.95, 7, n=5)
    for i in range(int((d - 2) / 3.4) + 1):
        for s in (-1, 1):
            shellfan('nacre', (0, 0, 0), 0.95, 7, m=move((w + 0.04, s * (1.7 + i * 3.4), z + 0.36)) @ turned(Q), n=5)
    flight(2.0, -d - 3.4, -d, z, z + T, 4.0, 9)
    # The cheeks of the stairs run out in waves.
    tube('white', [V((4.36, -d - 3.9, z + 0.3)), V((4.36, -d - 3.4, z + 0.5)), V((4.36, -d - 0.1, z + T + 0.42))], [0.36, 0.34, 0.34], 8)
    scroll('white', 4.36, -d - 4.0, z + 0.5, 0.46, 1, Q, 0.2, 10)
    ramp(0, -d - 1.7, 4.1, 1.75, z, z + T)
    floor(0, 0, w, d, z + T)
    for s in (-1, 1):
        solid(s * 4.4, -d - 1.8, 0.3, 1.9, z + T * 0.8, 0, z - 0.2)
        solid(s * (4.7 + w) / 2, -d, (w - 4.7) / 2, 0.25, z + T + 1.0, 0, z - 0.3)
        solid(s * w, 0, 0.25, d, z + T + 1.0, 0, z - 0.3)
    solid(0, d, w, 0.25, z + T + 1.0, 0, z - 0.3)
# The reef has begun to climb it.
for x, y, z, k in ((28.4, -17.0, 1.7, 2.2), (28.6, 16.8, 1.7, 2.0), (24.0, -12.6, 3.4, 1.8), (24.0, 12.7, 3.4, 1.9), (16.2, -17.9, 0, 1.2), (29.6, -6, 0, 1.5), (29.5, 6.5, 0, 1.3), (11, 17.9, 0, 1.6)):
    growth((x, y, z), (0.2, -0.25 if y < 0 else 0.25, 1), k)
shape('seabase', 'x', far=0.12, weight=0.55)

# A tower of five storeys, each a little smaller than the one it stands on.
S6 = 1.4
ring('keep', 6, 4.3, 3.1, 6.3, 3.3, 1.7, 0.75, 0.3, 2, 0.8, weight=0.9, coat='tile', s=S6)
for z, r in ((0.35, 6.4), (0.95, 5.7)):
    tube('white', [V((0, 0, z - 0.75)), V((0, 0, z - 0.06)), V((0, 0, z))], [r, r, r - 0.08], 6, up=X)
for s in (-1, 1):
    growth((s * 5.2, -3.4, 0.4), (s * 0.4, -0.3, 1), 1.7)
shape('foot', weight=0.7, scale=S6)
tube('gold', [V((0, 0, z)) for z in (0, 0.14, 0.4, 0.55, 0.75, 0.95, 1.15, 1.3)], [0.95, 1.05, 0.62, 0.74, 0.9, 0.7, 0.3, 0.12], 16)
for k in range(5):
    a = k * math.tau / 5
    o = V((math.cos(a), math.sin(a), 0))
    tube('post', [Z * 1.0 + o * 0.3, Z * 1.7 + o * 0.72, Z * 2.5 + o * 0.78, Z * 3.2 + o * 0.5], [0.13, 0.12, 0.09, 0.03], 6, up=o)
ball(PEARL, (0, 0, 2.2), 0.56, n=3)
shape('towerpearl', weight=1.2, scale=S6)
items, z, k = [('foot', M())], 0.95, 1.0
for i in range(5):
    items += [('keep', move((0, 0, z * S6)) @ M.Scale(k, 4) @ turned((j + 0.5) * math.tau / 6)) for j in range(6)]
    solid(0, 0, 4.4 * k * S6, 0, (z + 3.1 * k) * S6, low=z * S6 - 1.0)
    roofing(0, 0, 6.1 * k * S6, 0, (z + 3.6 * k) * S6, 1.7 * k * S6, 2.9 * k * S6, 0)
    if i % 2 == 0:
        lamp(0, -5.4 * k * S6, (z + 1.6 * k) * S6, 16, 'pearl')
    z += (3.1 + 0.42 + 1.7 - 0.2) * k
    k *= 0.83
items.append(('towerpearl', move((0, 0, z * S6 - 0.4)) @ M.Scale(0.8, 4)))
lamp(0, 0, (z + 1.7) * S6, 26, 'pearl')
gather('seatower', items, far=0.08)

# The gate: two trunks of red coral with a dragon round each, and a scallop as wide as a house over the way.
for s in (1,):
    c = V((5.2, 0, 0))
    tube('stone', [c - Z * 0.3, c + Z * 0.5, c + Z * 0.6], [1.7, 1.7, 1.55], 8)
    tube('white', [c + Z * 0.6, c + Z * 1.0, c + Z * 1.1], [1.36, 1.36, 1.2], 8)
    pts = [c + V((0.16 * math.sin(i * 1.3), 0.12 * math.cos(i * 1.7), 1.0 + i * 0.9)) for i in range(10)]
    tube('post', pts, [0.86, 0.72, 0.66, 0.62, 0.6, 0.6, 0.6, 0.58, 0.5, 0.4], 14)
    # The crown: four boughs as thick as the trunk is where they leave it.
    for a in (0.3, 1.9, 3.4, 5.0):
        bough('post', pts[-1] - Z * 0.3, V((math.cos(a) * 0.55, math.sin(a) * 0.4, 1)).normalized(), 0.3, 1.0, 4 if not DRAFT else 3, (2, 2), 0.6, 0.2, 0.2, 9, 0.78, 0.8, 'tip')
    for i, (h, out, k) in enumerate(((5.6, (1, -0.2, 0.7), 2.3), (7.2, (1, 0.35, 0.8), 2.5), (3.4, (0.9, 0.5, 0.7), 1.4))):
        growth(c + V(out).normalized() * 0.4 + Z * h, out, k, 4)
    p, u = round_post(0.86, 1.5, 6.4, 2.2, 60, 1.0, 0.05, 0.7)
    dragon('gold', [q + c for q in p], u, 0.25, sides=8, look=V((-0.75, -0.8, 0.05)), fine=2 if not DRAFT else 1, spines=2)
    # Its beam, bent like a carp's back.
    arch = [V((x, 0, 7.0 + 0.9 * math.cos(x / 5.2 * Q))) for x in [5.0 * i / 8 for i in range(9)]]
    tube('green', arch, [0.42] * 9, 8, 0.8, up=Y)
    tube('trim', [p + V((0, 0, 0.44)) for p in arch], [0.1] * 9, 6, up=Y)
    tube('trim', [p + V((0, 0, -0.42)) for p in arch], [0.1] * 9, 6, up=Y)
    for i in range(3):
        x, r = 2.9 + i * 0.72, 0.3 - 0.05 * i
        scroll('trim', x, 0, 7.0 + 0.9 * math.cos(x / 5.2 * Q) - 0.44 - r, r, 1 if i % 2 else -1, thick=0.09, n=9)
shape('gate_side', 'x', weight=1.0, scale=1.4)
shellfan('nacre', (0, 0.1, 7.7), 4.3, 13, n=14, thick=0.05)
tube('nacre', [V((-1.5, 0, 7.9)), V((0, -0.1, 7.75)), V((1.5, 0, 7.9))], [0.34, 0.5, 0.34], 10, up=Y)
ball(PEARL, (0, -1.0, 9.4), 0.72, n=3)
for a in (-0.9, -0.3, 0.3, 0.9):
    tube('gold', [V((math.sin(a) * 0.5, -0.4, 8.3)), V((math.sin(a) * 1.1, -0.95, 8.8)), V((math.sin(a) * 1.2, -1.15, 9.5))], [0.12, 0.1, 0.03], 6, up=Y)
sign = move((0, -0.62, 6.86))
box('dark', (0, 0, 0), (4.6, 0.16, 1.06), w=0.02, m=sign)
for s in (-1, 1):
    box('gold', (0, -0.02, s * 0.58), (4.95, 0.24, 0.15), w=0.03, m=sign)
    box('gold', (s * 2.38, -0.02, 0), (0.17, 0.24, 1.28), w=0.03, m=sign)
glyph('COURT OF TIDES', 0.56, [sign @ move((0, -0.09, 0)) @ M.Rotation(Q, 4, 'X')], 2, 4.2)
shape('gate_shell', weight=1.1, scale=1.4)
for s in (-1, 1):
    solid(s * 5.2 * 1.4, 0, 1.75 * 1.4, 0, 0.8, 0, -0.5)
    solid(s * 5.2 * 1.4, 0, 1.0 * 1.4, 0, 13.5)
    solid(s * 2.4 * 1.4, 0, 2.6 * 1.4, 0.5, 11.4, 0, 8.6)
lamp(0, -2.4, 13.0, 34, 'pearl')
gather('shellgate', [('gate_side', M()), ('gate_shell', M())], far=0.12)

# The pillar that calms the sea: black iron bound with gold at both ends, chained so that it never leaves.
H, R = 25.0, 1.3
for z, r in ((0.35, 4.6), (0.95, 3.8), (1.5, 3.0)):
    tube('stone' if r > 4 else 'white', [V((0, 0, z - 0.75)), V((0, 0, z - 0.07)), V((0, 0, z))], [r, r, r - 0.09], 8)
for k in range(8):
    # Waves of gold break against its foot.
    m = turned((k + 0.5) * math.tau / 8)
    for x, z, r in ((-0.5, 1.95, 0.42), (0.34, 1.8, 0.3), (0.86, 1.68, 0.2)):
        c = m @ V((x, -2.1, z))
        d = m.to_3x3() @ X
        tube('gold', [c + d * math.cos(a) * r * (1 - a / 9) + Z * math.sin(a) * r * (1 - a / 9) for a in [j * 0.62 for j in range(12)]], [0.1 * (1 - j / 16) for j in range(12)], 5, up=(m.to_3x3() @ Y))
n = 28
tube('iron', [Z * z for z in (1.4, 3.0, H * 0.35, H * 0.65, H - 2.2, H)], [R, R, R * 0.98, R * 0.96, R * 0.94, R * 0.94], n)
for z0, z1, r in ((1.5, 1.9, 1.2), (3.6, 4.0, 1.12), (H - 3.4, H - 3.0, 1.08), (H - 0.5, H, 1.12)):
    tube('gold', [Z * z0, Z * (z0 + 0.08), Z * (z1 - 0.08), Z * z1], [R * r * 0.94, R * r, R * r, R * r * 0.94], n)
for z0, z1 in ((1.9, 3.6), (H - 3.0, H - 0.5)):
    tube('gold', [Z * z0, Z * z1], [R * 1.05, R * 1.05], n)
    for i in range(12):
        a = i * math.tau / 12
        c = V((math.cos(a) * R * 1.07, math.sin(a) * R * 1.07, (z0 + z1) / 2))
        plate('trim', c, 0.3, V((math.cos(a), math.sin(a), 0)), 6)
ball(PEARL, (0, 0, H + 0.55), 0.95, n=3)
tube('gold', [Z * (H - 0.05), Z * (H + 0.16), Z * (H + 0.4)], [1.2, 1.05, 0.8], 16)
p, u = round_post(R * 1.22, 5.2, 18.6, 3.1, 110, 0.7, 0.05, 0.9)
dragon('gold', p, u, 0.44, legs=(0.22, 0.34, 0.6, 0.72), sides=9, look=V((-0.35, -1, 0.1)), fine=2 if not DRAFT else 1, spines=2)
plaque = move((0, -R - 0.34, 2.75))
box('dark', (0, 0, 0), (2.5, 0.16, 0.92), w=0.02, m=plaque)
for s in (-1, 1):
    box('gold', (0, -0.02, s * 0.5), (2.72, 0.22, 0.11), w=0.02, m=plaque)
    box('gold', (s * 1.3, -0.02, 0), (0.12, 0.22, 1.1), w=0.02, m=plaque)
glyph('IT KEEPS THE', 0.27, [plaque @ move((0, -0.09, 0.2)) @ M.Rotation(Q, 4, 'X')], 2, 2.2)
glyph('SEA CALM', 0.32, [plaque @ move((0, -0.09, -0.2)) @ M.Rotation(Q, 4, 'X')], 2, 2.2)
for k in range(4):
    # Chains, their links as long as an arm.
    a = Q / 2 + k * Q
    o, side = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
    top, end = o * R + Z * 19.6, o * 15.5 + Z * 0.7
    m = 26
    way = lambda t: top.lerp(end, t) - Z * 3.2 * math.sin(t * math.pi)
    for i in range(m):
        t = (i + 0.5) / m
        c, d = way(t), (way(t + 0.02) - way(t - 0.02)).normalized()
        e = side if i % 2 else d.cross(side).normalized()
        tube('iron', [c + d * math.sin(b) * 0.47 + e * math.cos(b) * 0.21 for b in [j / 9 * math.tau for j in range(10)]], [0.075] * 10, 4, up=d.cross(e).normalized())
    tube('gold', [o * (R - 0.1) + Z * 19.7, o * (R + 0.35) + Z * 19.6], [0.3, 0.22], 8)
    tube('stone', [end - Z * 1.3, end - Z * 0.1, end], [0.95, 0.85, 0.7], 6)
    solid(end.x, end.y, 0.85, 0, 0.8)
solid(0, 0, 4.7, 0, 0.35, 0, -0.5)
solid(0, 0, 3.9, 0, 0.95, 0, -0.5)
floor(0, 0, 4.7, 0, 0.35)
floor(0, 0, 3.9, 0, 0.95)
floor(0, 0, 3.0, 0, 1.5)
solid(0, 0, R * 1.3, 0, H)
lamp(0, 0, H + 0.55, 52, 'pearl')
lamp(0, -3.6, 6.0, 26, 'pearl')
shape('seapillar', far=0.14, weight=0.9)

# The floor of the court: slabs, sunken and askew the further out they lie.
A, B0, B1 = 14.4, -21.6, 21.6
cell = 2.4
for i in range(int(2 * A / cell)):
    for j in range(int((B1 - B0) / cell)):
        x, y = -A + (i + 0.5) * cell, B0 + (j + 0.5) * cell
        edge = max(abs(x) / A, abs(y) / B1)
        loose = max(0, edge - 0.62) / 0.38
        if rnd.random() < loose ** 2 * 0.62:
            continue
        c = V((x, y, 0.02 - loose * rnd.uniform(0, 0.16)))
        m = move(c) @ M.Rotation(rnd.uniform(-1, 1) * 0.05 * loose, 4, 'X') @ M.Rotation(rnd.uniform(-1, 1) * 0.05 * loose, 4, 'Y') @ turned(rnd.uniform(-1, 1) * 0.05 * loose)
        box('inlay' if abs(x) < cell and (i + j) % 2 else 'paving', (0, 0, 0), (cell - 0.07, cell - 0.07, 0.3), w=0.03, m=m)
floor(0, 0, A - cell, B1 - cell, 0.17)
shape('seafloor', far=0.2, weight=0.4)

image = bpy.data.images.new(KIND, SIZE, SIZE)
deep = ('#0d5560', '#1b8790', '#8ce8dc', '#08303a')
MATS = {
    'white': paint(image, 'white', '#b4c4c0', '#dce8e2', '#ffffff', '#5f8580', cracks=0.12, edge=0.6, tone=0.08),
    'floor': paint(image, 'floor', '#6f8f90', '#92b2ae', '#cfe6dc', '#3f5d60', edge=0.4, tone=0.12),
    'stone': paint(image, 'stone', '#5f7f78', '#83a59a', '#cfe4d4', '#2e4a46', moss=0.3, cracks=0.4, edge=0.7, tone=0.16),
    'paving': paint(image, 'paving', '#6f8d88', '#96b2a8', '#d6e8da', '#38524e', moss=0.25, cracks=0.4, edge=0.7, tone=0.18),
    'inlay': paint(image, 'inlay', '#2f7f86', '#4fa9a8', '#b8f0e2', '#1a474c', edge=0.8, tone=0.08),
    'post': paint(image, 'post', '#a02a28', '#cc4438', '#ff8f74', '#561416', edge=0.75, tone=0.12),
    'tip': paint(image, 'tip', '#ffa890', '#ffcab8', '#fff0e8', '#cc5c48', edge=0.4, tone=0.03),
    'beam': paint(image, 'beam', '#1d5a66', '#2f7c86', '#7cc4c4', '#0f3640', edge=0.6, tone=0.08),
    'board': paint(image, 'board', '#2f6f78', '#4b949a', '#a4dcd8', '#17424a', edge=0.6, tone=0.08),
    'panel': paint(image, 'panel', '#7fa8b0', '#a9cfd0', '#eefcf6', '#47707c', edge=0.5, tone=0.14),
    'wall': paint(image, 'wall', '#8fb0b4', '#b8d6d4', '#f2fcf6', '#54787e', edge=0.4, tone=0.12),
    'door': paint(image, 'door', '#176070', '#2a8592', '#86d6d4', '#0c3a46', edge=0.7, tone=0.06),
    'under': paint(image, 'under', '#23626c', '#37838a', '#86c8c4', '#123c44', edge=0.5, tone=0.08),
    'trim': paint(image, 'trim', '#b08a40', '#dcb65c', '#fff0b8', '#5f5a30', edge=0.9, tone=0.05),
    'gold': paint(image, 'gold', '#b08434', '#e2b450', '#fff2bc', '#5c5a34', edge=1.0, tone=0.04, deep=0.2),
    'bronze': paint(image, 'bronze', '#3f7a68', '#5f9a82', '#b4dcb8', '#234a40', edge=0.9, tone=0.05),
    'iron': paint(image, 'iron', '#23282e', '#363e46', '#7c8a94', '#121519', edge=0.8, tone=0.1),
    'tile': paint(image, 'tile', *deep, edge=0.8, tone=0.22, bands=(1, 2.6)),
    'tileside': paint(image, 'tileside', *deep, edge=0.8, tone=0.22, bands=(0, 2.6)),
    'blue': paint(image, 'blue', '#22508e', '#3474b8', '#8cc4ea', '#122e52', edge=0.8, tone=0.08),
    'green': paint(image, 'green', '#1c7462', '#2f9a80', '#96e2c4', '#104438', edge=0.8, tone=0.08),
    'jade': paint(image, 'jade', '#6fbfa6', '#a4dfc8', '#eafff6', '#3f7f6c', edge=0.8, tone=0.05),
    'nacre': paint(image, 'nacre', '#c4cfe4', '#ece6f2', '#ffffff', '#8f8ab0', edge=0.6, tone=0.16),
    'red': paint(image, 'red', '#a02a20', '#c23b2c', '#e2684f', '#5f1812', edge=0.4, tone=0.05),
    'silk': paint(image, 'silk', '#5fa8b4', '#8fd0d2', '#dcfaf2', '#2f6470', edge=0.4, tone=0.04, bands=(2, 1.4)),
    'dark': paint(image, 'dark', '#0c3a44', '#134e58', '#2f8088', '#06222a', edge=0.4, tone=0.0),
    'glyph': paint(image, 'glyph', '#eec25e', '#f8d67e', '#fff4c4', '#a5742a', edge=0.5, tone=0.0),
}
finish_set(MATS, OUT, SIZE)
