"""Sculpts what the companions carry: the physician's folding fan, open and shut, the beast friend's staff and the exile's spear.

    blender -b --factory-startup --python art/arms.py -- src/assets/arms.glb

Each stands upright: z runs towards its tip, its flat side faces y, and the hand closes a little above zero. Metres.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, ball, box, finish_set, paint, put, shape, tube

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 512 if DRAFT else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
V, PI = Vector, math.pi
# Sculpted six times over, so the brush strokes in kit.py suit them.
K = 6
rng = random.Random(5)


def bar(kind, pts, rad, sides=6, flat=1.0, up=V((0, 1, 0))):
    tube(kind, [V(p) * K for p in pts], [r * K for r in rad], sides, flat, None, up)


def slat(kind, c, size, turn=0.0, about=(0, 0, 0), w=0.0006, top=(1, 1)):
    """A flat stick, turned in its own plane round a point."""
    m = Matrix.Translation(V(about) * K) @ Matrix.Rotation(turn, 4, 'Y') @ Matrix.Translation(-V(about) * K)
    box(kind, V(c) * K, tuple(s * K for s in size), top, w * K, m)


def sheet(kind, rows, thick):
    """A thin sheet through rows of points, closed at the back `thick` further along y."""
    bm = bmesh.new()
    a = [[bm.verts.new(V(p) * K) for p in r] for r in rows]
    b = [[bm.verts.new((V(p) + V((0, thick, 0))) * K) for p in r] for r in rows]
    for g, turned in ((a, False), (b, True)):
        for r, s in zip(g, g[1:]):
            for i in range(len(r) - 1):
                f = (r[i], r[i + 1], s[i + 1], s[i])
                bm.faces.new(f[::-1] if turned else f)
    n = len(rows[0]) - 1
    for j in range(len(rows) - 1):
        for i in (0, n):
            bm.faces.new((a[j][i], a[j + 1][i], b[j + 1][i], b[j][i]))
    for i in range(n):
        for j in (0, len(rows) - 1):
            bm.faces.new((a[j][i], a[j][i + 1], b[j][i + 1], b[j][i]))
    put(kind, bm)


def turned(kind, path, sides=8):
    """Something round about the long axis."""
    bar(kind, [(0, 0, z) for z, _ in path], [r for _, r in path], sides)


def tuft(kind, z, rows, n, r, seed):
    """Hair or silk hanging round the long axis: a soft bell with single locks standing out of it."""
    bar(kind, [(0, 0, z - d) for d, _ in rows], [q for _, q in rows], 12)
    q, c = random.Random(seed), rows
    for i in range(n):
        a = i * math.tau / n + q.uniform(-.1, .1)
        d = V((math.cos(a), math.sin(a), 0))
        pts = [d * (w * q.uniform(.90, 1.10)) + V((0, 0, z - h * (1 + .16 * q.random() * (h > .05)))) for h, w in c]
        bar(kind, pts, [r * k for k in (.6, 1, 1, .8, .15)][:len(pts) - 1] + [r * .08], 4, 1, d.cross(V((0, 0, 1))))


# The fan ----------------------------------------------------------------------
RIBS, SPREAD, PIN = 17, 1.20, -.030
R0, R1 = .120, .288
STEP = 2 * SPREAD / (RIBS - 1)


def fold(a):
    """How far a pleat stands forward at an angle."""
    t = (a + SPREAD) / STEP
    return .0026 * (1 - 4 * abs(t - math.floor(t) - .5))


def on_leaf(a, r, off=0.0):
    return (math.sin(a) * r, -fold(a) + off, PIN + math.cos(a) * r)


def fan():
    n = (RIBS - 1) * 2
    sheet('leaf', [[on_leaf(-SPREAD + 2 * SPREAD * i / n, r, -.0006) for i in range(n + 1)] for r in (R0, R0 + .05, R1 - .05, R1)], .0012)
    # A gilt hem along both rims.
    for r, w in ((R1 - .0015, .0022), (R0 + .001, .0014)):
        sheet('gold', [[on_leaf(-SPREAD + 2 * SPREAD * i / n, r + q * w, -.0011) for i in range(n + 1)] for q in (-1, 1)], .0022)
    for i in range(RIBS):
        a = -SPREAD + STEP * i
        last = i in (0, RIBS - 1)
        y = (i - (RIBS - 1) / 2) * .0010
        long = (R1 + .004 if last else R0 + .016) + .012
        slat('guard' if last else 'rib', (0, y, PIN - .012 + long / 2), (.0150 if last else .0088, .0030 if last else .0009, long), a, (0, 0, PIN), top=(.72, 1))
        if last:
            slat('gold', (0, y, PIN + R1 - .004), (.0122, .0036, .012), a, (0, 0, PIN))
            slat('gold', (0, y, PIN + R0 - .012), (.0142, .0036, .005), a, (0, 0, PIN))
    # Bamboo in ink, and three plum blossoms, on both of its sides.
    for side in (-1, 1):
        lay = lambda a, r: V(on_leaf(a, r, side * .0010 if side < 0 else .0010))

        def blade(a, r, turn, long, wide, kind):
            """A slender leaf on the folds, from (a, r) in the direction `turn`."""
            d, s = V((math.sin(turn), math.cos(turn))), V((math.cos(turn), -math.sin(turn)))
            rows = []
            for t, w in ((0, .1), (.25, .9), (.55, 1), (.8, .55), (1, .04)):
                row = []
                for q in (-1, 0, 1):
                    p = V((a * r, r)) + d * long * t + s * q * w * wide
                    row.append(tuple(lay(p.x / p.y, p.y)))
                rows.append(row)
            sheet(kind, rows, .0003)
        for a0, r0, a1, r1 in ((-.95, .128, -.62, .262), (-.80, .128, -.30, .236)):
            m = 5
            for j in range(m):
                p, q = (V(lay(a0 + (a1 - a0) * t, r0 + (r1 - r0) * t)) for t in ((j + .06) / m, (j + .94) / m))
                bar('ink', [p, q], [.0016, .0013], 4, .4)
        for a, r, turn in ((-.60, .255, .25), (-.60, .252, 1.05), (-.63, .240, -.75), (-.70, .214, .95), (-.72, .206, -.95), (-.79, .186, 1.25), (-.30, .232, .45), (-.31, .230, 1.30), (-.35, .222, 2.05), (-.42, .204, .85), (-.44, .198, 1.75), (-.55, .172, 1.05)):
            blade(a, r, turn, .034, .0040, 'ink')
        for a, r, k in ((.42, .205, .0135), (.62, .236, .0110), (.70, .186, .0090), (.98, .222, .0075)):
            for j in range(5):
                blade(a, r, j * math.tau / 5 + r * 30, k, k * .40, 'petal')
            ball('gold', V(lay(a, r)) * K, k * .20 * K, (1, .4, 1), 1)
        for (a0, r0), (a1, r1) in (((1.12, .150), (.80, .192)), ((.80, .192), (.42, .205)), ((.80, .192), (.62, .236)), ((1.0, .166), (.98, .222))):
            bar('twig', [V(lay(a0 + (a1 - a0) * t, r0 + (r1 - r0) * t)) for t in (0, .35, .7, 1)], [.0016, .0013, .0010, .0006], 4, .4)
    bar('gold', [(0, -.013, PIN), (0, .013, PIN)], [.0044, .0044], 9, 1, V((1, 0, 0)))
    bob(PIN - .010)


def bob(z):
    """A jade bead and a silk tassel on a cord."""
    bar('cord', [(0, 0, z), (0, 0, z - .040)], [.0016, .0016], 5)
    ball('jade', V((0, 0, z - .046)) * K, .0085 * K, (1, 1, .9), 2)
    turned('gold', [(z - .054, .0035), (z - .056, .0062), (z - .066, .0062), (z - .068, .0040)])
    tuft('silk', z - .066, [(0, .0050), (.012, .0072), (.045, .0078), (.080, .0088)], 9, .0022, 3)


def shut():
    """Folded: the pleats lie between the two guards."""
    top = PIN + R1
    for y in (-.0105, .0105):
        slat('guard', (0, y, PIN - .012 + (R1 + .016) / 2), (.0160, .0034, R1 + .016), top=(.80, 1), w=.0010)
        slat('gold', (0, y * 1.02, top - .004), (.0140, .0040, .012))
        slat('gold', (0, y * 1.02, PIN + R0 - .012), (.0156, .0040, .005))
    slat('rib', (0, 0, PIN + R0 / 2 - .004), (.0110, .0170, R0 + .008), top=(.9, 1))
    for i in range(9):
        y = (i - 4) * .0021
        slat('leaf' if i % 2 else 'gold', (0, y, (top + PIN + R0) / 2), (.0152 if i % 2 else .0142, .0017, R1 - R0 - (.004 if i % 2 else .001)), w=.0004)
    bar('gold', [(0, -.0145, PIN), (0, .0145, PIN)], [.0046, .0046], 9, 1, V((1, 0, 0)))
    bob(PIN - .010)


# The staff --------------------------------------------------------------------
def staff():
    way = lambda z: V((.0058 * math.sin(z * 6.3 + .4) + .0030 * math.sin(z * 15 + 1), .0048 * math.sin(z * 5.1 + 2) + .0028 * math.sin(z * 13), z))
    zs = [-.76 + 1.78 * i / 40 for i in range(41)]
    knots = (-.52, -.27, .31, .52, .74)
    bar('wood', [way(z) for z in zs], [.0138 + .0045 * max(0, z - .2) + sum(.0042 * math.exp(-((z - k) / .018) ** 2) for k in knots) for z in zs], 10)
    # Stubs of old twigs.
    for i, k in enumerate(knots):
        d = V((math.cos(i * 2.4), math.sin(i * 2.4), .55))
        bar('wood', [way(k), way(k) + d * .018, way(k) + d * .028], [.0095, .0066, .0040], 7, 1, d.cross(V((0, 0, 1))).normalized())
    # Roots climb the upper half and close over a piece of amber like fingers.
    for j in range(4):
        a0 = j * PI / 2 + .3
        pts, rad = [], []
        for i in range(27):
            t = i / 26
            z = .42 + .84 * t
            a = a0 + 5.2 * min(1, t / .70) + .55 * max(0, t - .70) / .30
            up = max(0, (z - 1.00) / .26)
            r = .0185 + .036 * math.sin(PI * min(1, up) ** .85) ** .8 - .012 * max(0, up - .75) * 4 * .5
            c = way(min(z, 1.02))
            pts.append(V((c.x + math.cos(a) * r, c.y + math.sin(a) * r, z)))
            rad.append(.0030 + .0052 * math.sin(PI * min(1, .15 + t * .75)) if t < .97 else .0014)
        bar('root', pts, rad, 6, 1, V((.3, .4, .86)).normalized())
    ball('lit #ffb23e', V((way(1.02).x, way(1.02).y, 1.128)) * K, .0290 * K, (1, 1, 1.42), 2)
    turned('bronze', [(.985, .0225), (.988, .0262), (1.010, .0262), (1.013, .0225)], 12)
    # Leather where the hand holds, bound with cord.
    zs = [-.085 + .21 * i / 14 for i in range(15)]
    bar('leather', [way(z) for z in zs], [.0172 + .0007 * (i % 2) for i in range(15)], 10)
    for s in (1, -1):
        bar('cord', [way(z) + V((math.cos(s * z * 190), math.sin(s * z * 190), 0)) * .0184 for z in [-.08 + .20 * i / 60 for i in range(61)]], [.0016] * 61, 4, 1, V((.1, .2, .97)).normalized())
    for z in (-.090, .130):
        turned('bronze', [(z - .006, .0165), (z - .005, .0200), (z + .005, .0200), (z + .006, .0165)], 12)
    turned('bronze', [(-.70, .0165), (-.705, .0190), (-.775, .0170), (-.800, .0060)], 10)
    # Two hawk feathers and a fang swing from the bronze ring.
    for x, y, l, kind in ((.028, -.006, .100, 'plume'), (.022, .016, .080, 'plume')):
        bar('cord', [(x * .9, y * .9, .990), (x * 1.15, y * 1.15, .940)], [.0013, .0013], 4)
        ball('bead', V((x * 1.16, y * 1.16, .934)) * K, .0062 * K, (1, 1, 1), 1)
        base, d = V((x * 1.18, y * 1.18, .928)), V((.10, -.05, -1)).normalized()
        s = V((.35, .93, 0)).normalized()
        rows = [[tuple(base + d * l * t + s * q * w * .0125 - V((.012 * t * t, 0, 0))) for q in (-1, -.05, .05, 1)] for t, w in ((0, .1), (.12, .7), (.45, 1), (.75, .85), (.93, .45), (1, .05))]
        sheet(kind, rows, .0012)
        bar('quill', [base, base + d * l * .5, base + d * l], [.0013, .0010, .0004], 4)
    bar('cord', [(-.024, 0, .990), (-.029, 0, .950)], [.0013, .0013], 4)
    bar('bone', [(-.029, 0, .952), (-.031, -.002, .930), (-.030, -.006, .905), (-.026, -.010, .885)], [.0058, .0062, .0042, .0004], 7)


# The spear --------------------------------------------------------------------
def spear():
    zs = [-.82 + 1.99 * i / 16 for i in range(17)]
    bar('shaft', [(0, 0, z) for z in zs], [.0138 + .0010 * max(0, z) for z in zs], 10)
    turned('iron', [(-.800, .0150), (-.803, .0185), (-.845, .0180), (-.850, .0130), (-.925, .0010)], 10)
    for z in (-.30, .30, .62, .92):
        turned('iron', [(z - .010, .0150), (z - .009, .0178), (z - .003, .0178), (z, .0160), (z + .003, .0178), (z + .009, .0178), (z + .010, .0150)], 12)
    for s in (1, -1):
        bar('cord', [(math.cos(s * z * 170) * .0154, math.sin(s * z * 170) * .0154, z) for z in [-.13 + .30 * i / 82 for i in range(83)]], [.0021] * 83, 4, 1, V((.1, .2, .97)).normalized())
    # The socket, two hooks like fangs, and a leaf-shaped blade with an ember in its groove.
    turned('iron', [(1.150, .0165), (1.153, .0215), (1.175, .0215), (1.180, .0180), (1.225, .0170), (1.232, .0225), (1.250, .0225), (1.262, .0120)], 12)
    turned('gold', [(1.184, .0182), (1.186, .0202), (1.194, .0202), (1.196, .0182)], 12)
    for q in (1, -1):
        bar('iron', [(q * .014, 0, 1.243), (q * .040, 0, 1.246), (q * .064, 0, 1.268), (q * .072, 0, 1.308), (q * .060, 0, 1.352)], [.0105, .0120, .0115, .0085, .0004], 6, .42)
        bar('edge', [(q * .030, 0, 1.238), (q * .056, 0, 1.250), (q * .076, 0, 1.284), (q * .077, 0, 1.318)], [.0010, .0040, .0040, .0006], 4, .5)
    rows = [(1.250, .0120, .0100), (1.285, .0290, .0100), (1.330, .0415, .0092), (1.390, .0405, .0082), (1.470, .0310, .0070), (1.550, .0190, .0056), (1.620, .0085, .0036), (1.662, .0003, .0003)]
    for side in (-1, 1):
        for i, kind in ((0, 'groove'), (1, 'steel'), (2, 'edge')):
            bm = bmesh.new()
            for q in (1, -1):
                line = [[bm.verts.new(V((q * x * w, side * y * t, z)) * K) for x, y in ((0, .55), (.14, .55), (.20, 1), (.74, .52), (1, 0))][i if i == 0 else i + 1:][:2 if i else 3] for z, w, t in rows]
                for a, b in zip(line, line[1:]):
                    for j in range(len(a) - 1):
                        bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            bm.normal_update()
            bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f.normal.y * side < 0])
            put(kind, bm, None, tidy=False)
        box('lit #ff5638', V((0, side * .0052, 1.385)) * K, tuple(s * K for s in (.0052, .0030, .185)), (.4, 1), .0008 * K)
    tuft('mane', 1.158, [(0, .0190), (.022, .0330), (.080, .0400), (.150, .0360), (.200, .0200)], 22, .0062, 8)


for name, make, weight in (('fan', fan, 2.2), ('fanshut', shut, 1.6), ('staff', staff, 1.2), ('spear', spear, 1.3)):
    make()
    shape(name, weight=weight, scale=1 / K, sharp=44)

# Paint -------------------------------------------------------------------------
image = bpy.data.images.new('arms', SIZE, SIZE)
wood = dict(edge=0.7, tone=0.34)
MATS = {
    'leaf': paint(image, 'leaf', '#e2dcc4', '#f3eedb', '#fffdf2', '#b5ad8e', edge=0.3, tone=0.0),
    'rib': paint(image, 'rib', '#a88350', '#c9a46c', '#ecd09a', '#6c4e2a', stretch=(2, 2, 0.4), edge=0.5, tone=0.2),
    'guard': paint(image, 'guard', '#1f5c4c', '#2f7d66', '#7fc4a6', '#103028', stretch=(2, 2, 0.5), edge=0.9, tone=0.1),
    'gold': paint(image, 'gold', '#b0802f', '#dcae50', '#ffe9a8', '#654016', edge=0.9, tone=0.05),
    'ink': paint(image, 'ink', '#2a5c48', '#3d7a5e', '#6aa585', '#1a3a2e', edge=0.2, tone=0.1),
    'petal': paint(image, 'petal', '#de8f98', '#f2b6b8', '#ffe6e2', '#b0606c', edge=0.4, tone=0.0),
    'twig': paint(image, 'twig', '#4a3026', '#66463a', '#8c6858', '#2a1a14', edge=0.4, tone=0.1),
    'cord': paint(image, 'cord', '#7a2a30', '#a23c42', '#d8747a', '#401418', edge=0.7, tone=0.0),
    'jade': paint(image, 'jade', '#2f9478', '#49b896', '#b8f2dc', '#1a5244', edge=0.6, tone=0.1),
    'silk': paint(image, 'silk', '#2f8a6c', '#46ab88', '#9ae0c4', '#1a5040', stretch=(3, 3, 0.4), edge=0.6, tone=0.0),
    'wood': paint(image, 'wood', '#4e3522', '#735034', '#a57c54', '#281a10', stretch=(2.2, 2.2, 0.4), cracks=0.5, **wood),
    'root': paint(image, 'root', '#5f4229', '#8a6440', '#c09968', '#31210f', stretch=(1.8, 1.8, 0.7), **wood),
    'leather': paint(image, 'leather', '#4a2c1a', '#6d4429', '#9c6b44', '#26150c', edge=0.8, tone=0.1),
    'bronze': paint(image, 'bronze', '#7c5426', '#ab7c3c', '#ecc583', '#3c2712', edge=0.9, tone=0.1),
    'bead': paint(image, 'bead', '#b4552a', '#dc7c3c', '#ffc890', '#602a14', edge=0.6, tone=0.0),
    'plume': paint(image, 'plume', '#6a4a30', '#a07a54', '#f0e2c8', '#38241a', bands=(2, 5.5), edge=0.5, tone=0.2),
    'quill': paint(image, 'quill', '#d8c8a8', '#efe4cc', '#fffaf0', '#9a8764', edge=0.3, tone=0.0),
    'bone': paint(image, 'bone', '#cdbd9c', '#e9dfc6', '#fffaf0', '#8a7655', edge=0.6, tone=0.05),
    'shaft': paint(image, 'shaft', '#2a1418', '#43202a', '#7c4450', '#14090c', stretch=(2, 2, 0.4), edge=0.7, tone=0.1),
    'iron': paint(image, 'iron', '#35333c', '#55525e', '#a09cae', '#1a181e', edge=1.0, tone=0.1),
    'steel': paint(image, 'steel', '#7c7a88', '#a5a3b2', '#e4e2ee', '#403e4a', edge=0.5, tone=0.0, stretch=(1.6, 1.6, 0.35)),
    'edge': paint(image, 'edge', '#c4c2ce', '#dedce8', '#ffffff', '#86849a', edge=0.4, tone=0.0),
    'groove': paint(image, 'groove', '#3a2026', '#5a2e36', '#8c4a50', '#1c0e12', edge=0.4, tone=0.0),
    'mane': paint(image, 'mane', '#8a1c26', '#b42c36', '#e8686c', '#480c12', stretch=(3, 3, 0.35), edge=0.7, tone=0.0),
}
finish_set(MATS, OUT, SIZE, quality=90)
