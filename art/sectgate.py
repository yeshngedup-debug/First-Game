"""Sculpts and paints the gate of the player's sect, then saves it as one GLB for the game.

    blender -b --factory-startup --python art/sectgate.py -- src/assets/sectgate.glb

Metres, z up, front towards -y. Posts stand at x = 4 and 6.4 to match the collisions in architecture.ts.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, ball, box, finish, paint, put, tube

SIZE = int(os.environ.get('SIZE') or (512 if DRAFT else 1024))
OUT = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)

Q = math.pi / 2
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
MAIN, SIDE = 4.0, 6.4


def ease(v):
    return min(1.0, max(0.0, v))


def sheet(kind, rows, m=None):
    """A surface through a grid of points."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in r] for r in rows]
    for a, b in zip(vs, vs[1:]):
        for i in range(len(a) - 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    return kind, bm, m


def lay(kind, bm, up):
    """Adds an open surface with its outside facing `up`."""
    bm.normal_update()
    turned = [f for f in bm.faces if f.normal.dot(up) < 0]
    bmesh.ops.reverse_faces(bm, faces=turned)
    put(kind, bm, tidy=False)


def scroll(kind, x, y, z, r, s=1, turn=0.0, thick=0.035, n=9, tail=0.0):
    """A cloud curl lying against a wall: a spiral with an optional tail running off along x."""
    pts = [Vector((x - s * (tail * (1 - i / 3)), y, z - r + 0.02 * i)) for i in range(3)] if tail else []
    for i in range(n):
        t = i / (n - 1)
        a = -Q + turn + t * math.tau * 1.15
        q = r * (1 - 0.82 * t)
        pts.append(Vector((x + s * math.cos(a) * q, y, z + math.sin(a) * q)))
    k = len(pts) - 1
    tube(kind, pts, [thick * (0.45 + 0.55 * math.sin(math.pi * min(1, 0.25 + i / k))) for i in range(k + 1)], 4, 0.8)


def disc(kind, c, r, w, axis, sides=8):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r, radius2=r, depth=w)
    put(kind, bm, Matrix.Translation(c) @ Z.rotation_difference(axis).to_matrix().to_4x4())


def plate(kind, c, r, out, sides):
    """A flat face looking along `out`."""
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, segments=sides, radius=r)
    bm.transform(Matrix.Translation(c) @ Z.rotation_difference(out).to_matrix().to_4x4())
    lay(kind, bm, out)


def spike(kind, base, tip, r, sides=4):
    d = tip - base
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=sides, radius1=r, radius2=0, depth=d.length)
    put(kind, bm, Matrix.Translation((base + tip) / 2) @ Z.rotation_difference(d).to_matrix().to_4x4())


# Posts --------------------------------------------------------------------------
def post(x, tall, r):
    box('stone', (x, 0, -0.1), (1.22, 1.86, 0.6), w=0.035)
    box('stone', (x, 0, 0.29), (1.1, 1.72, 0.2), (0.88, 0.92), 0)
    box('stone', (x, 0, 0.44), (0.94, 1.54, 0.2), w=0)
    box('stone', (x, 0, 0.6), (1.0, 1.6, 0.2), (1.16, 1.1), 0)
    box('stone', (x, 0, 0.72), (1.16, 1.78, 0.07), w=0.02)
    # A band of carved petals round the waist.
    for i in range(5):
        for sx in (-1, 1):
            ball('stone', (x + sx * 0.49, 0.09 + i * 0.17, 0.6), 0.1, (0.45, 0.8, 1.05))
    for i in range(6):
        ball('stone', (x - 0.42 + i * 0.168, 0.8, 0.6), 0.1, (0.8, 0.45, 1.05))
    # Drum stone: cushion, drum, studded rims and a coiled boss.
    box('stone', (x, 0.56, 0.8), (0.42, 0.66, 0.14), (0.9, 0.8), 0.03)
    c = Vector((x, 0.57, 1.24))
    disc('stone', c, 0.42, 0.28, X, 18)
    for s in (-1, 1):
        loop = [c + X * s * 0.14 + Y * math.cos(k * math.tau / 12) * 0.37 + Z * math.sin(k * math.tau / 12) * 0.37 for k in range(13)]
        tube('stone', loop, [0.035] * 13, 4, 1, None, X)
        pts = [c + X * s * 0.145 + (Y * math.cos(k * 0.72) + Z * math.sin(k * 0.72)) * 0.25 * (1 - k / 13) for k in range(12)]
        tube('stone', pts, [0.034] * 12, 4, 1, None, X)
    # The post itself, on a rounded foot, with gilt collars.
    path = [(0.72, r * 1.5), (0.8, r * 1.62), (0.9, r * 1.55), (0.98, r * 1.2)]
    tube('stone', [Vector((x, 0, z)) for z, _ in path], [q for _, q in path], 14)
    tube('post', [Vector((x, 0, 0.9)), Vector((x, 0, tall * 0.55)), Vector((x, 0, tall))], [r, r * 0.97, r * 0.9], 14)
    for z, h in ((1.06, 0.12), (1.72, 0.07), (tall - 1.72, 0.07)):
        tube('gold', [Vector((x, 0, z - h)), Vector((x, 0, z - h * 0.6)), Vector((x, 0, z + h * 0.6)), Vector((x, 0, z + h))], [r * 1.02, r * 1.13, r * 1.13, r * 1.02], 14)


post(MAIN, 6.5, 0.29)
post(SIDE, 4.62, 0.26)


# Painted beams --------------------------------------------------------------------
def panel(kind, x, z, w, h, y):
    """A painted field in a gilt frame, with clouds curling out from a flower."""
    box('gold', (x, y, z), (w, 0.05, h), w=0)
    box(kind, (x, y + 0.016, z), (w - 0.09, 0.05, h - 0.09), w=0.012)
    for a in range(4):
        p = Vector((x + math.cos(a * Q) * h * 0.2, y + 0.036, z + math.sin(a * Q) * h * 0.2))
        ball('cream', p, h * 0.13, (1.25, 0.35, 1.25))
    ball('gold', (x, y + 0.045, z), h * 0.12, (1, 0.6, 1))
    for s in (-1, 1):
        scroll('cream', x + s * w * 0.29, y + 0.042, z, h * 0.23, s, thick=0.018, n=8, tail=w * 0.12)


box('beam', (0, 0, 5.3), (2 * MAIN + 1.0, 0.42, 0.48), w=0.03)
for i, kind in enumerate(('green', 'blue', 'green')):
    panel(kind, i * 1.5, 5.3, 1.4, 0.36, 0.205)
box('beam', (0, 0, 6.3), (2 * MAIN + 1.0, 0.38, 0.32), w=0.025)
for i in range(1, 6):
    ball('gold', (1.55 + i * 0.42, 0.19, 6.3), 0.05, (1, 0.6, 1))
for z in (5.3, 6.3):
    # Gilt cloud heads where the beams pass through the posts.
    box('gold', (MAIN + 0.52, 0, z), (0.12, 0.46, 0.5 if z < 6 else 0.36), w=0.03)
# Openwork between the two beams.
box('beam', (0, 0, 5.56), (2 * MAIN, 0.2, 0.06), w=0)
for i in range(7):
    x = 1.96 + i * 0.29
    tube('gold', [Vector((x - 0.14, 0.03, 5.56)), Vector((x + 0.14, 0.03, 6.16))], [0.028, 0.028], 4)
    tube('gold', [Vector((x + 0.14, 0.03, 5.56)), Vector((x - 0.14, 0.03, 6.16))], [0.028, 0.028], 4)
    ball('green', (x, 0.05, 5.86), 0.075, (1, 0.5, 1))

# Carved brackets under the great beam.
for sx in (-1, 1):
    x = MAIN + sx * 0.26
    for k, (dx, dz, r) in enumerate(((0.2, 0.2, 0.17), (0.56, 0.14, 0.13), (0.86, 0.1, 0.09), (0.16, 0.56, 0.12), (0.1, 0.84, 0.08))):
        if sx > 0 and k in (1, 2):
            continue
        scroll('gold', x + sx * dx, 0.03, 5.06 - dz, r, -sx, turn=Q * (k % 2), thick=0.05, n=9)
    if sx < 0:
        tube('gold', [Vector((x, 0, 4.08)), Vector((x - 0.12, 0, 4.42)), Vector((x - 0.36, 0, 4.72)), Vector((x - 0.7, 0, 4.86)), Vector((x - 1.0, 0, 5.04))], [0.03, 0.045, 0.05, 0.045, 0.03], 6, 1.6)

# Side bays: two beams with a carved panel between.
mid = (MAIN + SIDE) / 2
box('beam', (mid, 0, 3.55), (SIDE - MAIN + 0.7, 0.34, 0.34), w=0.025)
box('beam', (mid, 0, 4.4), (SIDE - MAIN + 0.7, 0.34, 0.3), w=0.025)
panel('blue', mid, 3.55, 1.6, 0.27, 0.165)
panel('green', mid, 4.4, 1.6, 0.24, 0.165)
box('blue', (mid, 0, 3.97), (SIDE - MAIN - 0.4, 0.08, 0.56), w=0)
ball('gold', (mid, 0.05, 3.98), 0.15, (1, 0.4, 1), 2)
for s in (-1, 1):
    scroll('gold', mid + s * 0.36, 0.055, 4.0, 0.15, s, thick=0.032, tail=0.2)
    scroll('gold', mid + s * 0.72, 0.055, 3.93, 0.12, s, Q, thick=0.028)
    scroll('gold', mid + s * 0.72, 0.03, 3.33, 0.12, -s, thick=0.04, n=8)
box('gold', (SIDE + 0.36, 0, 3.55), (0.08, 0.38, 0.36), w=0.02)


# Bracket sets carry the eaves -------------------------------------------------------
def bracket(x, z, k):
    box('blue', (x, 0, z + 0.07 * k), (0.28 * k, 0.28 * k, 0.14 * k), (1.35, 1.35), 0)
    for dz, wx, wy in ((0.2, 0.42, 0.44), (0.41, 0.58, 0.76)):
        h = z + dz * k
        box('green', (x, 0, h), (2 * wx * k, 0.12 * k, 0.11 * k), (1.08, 1), 0)
        box('green', (x, 0, h), (0.12 * k, 2 * wy * k, 0.11 * k), (1, 1.06), 0)
        for px, py in ((wx, 0), (-wx, 0), (0, wy)):
            box('blue', (x + px * 0.92 * k, py * 0.94 * k, h + 0.1 * k), (0.15 * k, 0.15 * k, 0.09 * k), (1.35, 1.35), 0)
        ball('gold', (x, wy * k + 0.01, h), 0.05 * k)


for x in (0, 1.33, 2.67, MAIN):
    bracket(x, 6.46, 1.0)
for x in (4.75, 5.6, SIDE):
    bracket(x, 4.56, 0.8)


# Roofs ------------------------------------------------------------------------------
def roof(x0, xe, xr, ly, z0, h, lift, gable):
    """One end of a tiled roof: eaves reach x = xe and y = ly, the ridge stops at xr, corners sweep up."""
    def at(x, y, t):
        a, b = ease((x - xe + 1.7) / 1.7), y / ly
        return Vector((x, y, z0 + h * (0.45 * t + 0.55 * t * t) + lift * a ** 2.2 * b ** 2))

    front = lambda x, t: at(x, ly * (1 - t), t)
    side = lambda y, t: at(xe - (xe - xr) * t, y, t)
    hip = lambda t: xe - (xe - xr) * t
    ts = [i / 5 for i in range(6)]
    us = [1 - (1 - i / 7) ** 1.5 for i in range(8)]
    F = [[front(x0 + (hip(t) - x0) * u, t) for u in us] for t in ts]
    S = [[side(ly * (1 - t) * i / 4, t) for i in range(5)] for t in ts]
    lay('tile', sheet('', F)[1], Z)
    lay('tileside', sheet('', S)[1], Z)
    drop = Vector((0, 0, -0.1))
    lay('beam', sheet('', [[p + drop for p in r] for r in F])[1], -Z)
    lay('beam', sheet('', [[p + drop for p in r] for r in S])[1], -Z)
    edge = Vector((0, 0, -0.055))
    tube('beam', [p + edge - Y * 0.03 for p in F[0]], [0.075] * 8, 4, 0.8)
    tube('beam', [p + edge - X * 0.03 for p in S[0]], [0.075] * 5, 4, 0.8, None, X)

    def row(kind, pts, across, out):
        """Round cover tiles down the slope, ending in a gilt disc."""
        bm = bmesh.new()
        rings = []
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            n = d.cross(across).normalized()
            n = n if n.z > 0 else -n
            rings.append([bm.verts.new(p + across * math.cos(a) * 0.072 + n * (math.sin(a) * 0.085 - 0.01)) for a in (0, math.pi / 3, 2 * math.pi / 3, math.pi)])
        for a, b in zip(rings, rings[1:]):
            for i in range(3):
                bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
        lay(kind, bm, Z)
        plate('gold', pts[0] + Z * 0.02 + out * 0.03, 0.095, out, 7)

    def drip(p, across, out):
        bm = bmesh.new()
        vs = [bm.verts.new(p + out * 0.035 + q) for q in (across * -0.06 + Z * 0.0, across * 0.06, Z * -0.12)]
        bm.faces.new(vs)
        lay('tile', bm, out)

    step = 0.25
    x = x0 + step / 2
    while x < xe - 0.12:
        top = min(1, (xe - x) / (xe - xr))
        n = 4 if top > 0.6 else 2
        row('tile', [front(x, top * i / n) for i in range(n + 1)], X, Y)
        if x + step < xe - 0.12:
            drip(front(x + step / 2, 0), X, Y)
        # Rafters show under the eaves, each with a gilt end.
        if top > 0.2:
            a, b = front(x, 0.03) + drop * 1.35, front(x, min(top, 0.5)) + drop * 1.35
            tube('green', [a, b], [0.045, 0.045], 4, 1, None, X)
            plate('gold', a + Y * 0.01, 0.06, Y, 4)
        x += step
    y = step / 2
    while y < ly - 0.12:
        top = 1 - y / ly
        n = 3 if top > 0.5 else 2
        row('tileside', [side(y, top * i / n) for i in range(n + 1)], Y, X)
        drip(side(y + step / 2, 0) if y + step / 2 < ly else side(ly, 0), Y, X)
        a, b = side(y, 0.03) + drop * 1.35, side(y, min(top, 0.6)) + drop * 1.35
        tube('green', [a, b], [0.045, 0.045], 4)
        y += step
    # Ridge: glazed courses under a gilt cap, rising a little to the ends.
    crown = lambda x: Vector((x, 0, z0 + h + 0.1 * ease((x - x0) / (xr - x0)) ** 2))
    line = [crown(x0 + (xr - x0) * i / 6) for i in range(7)]
    tube('tile', [p + Z * 0.08 for p in line], [0.17] * 7, 8, 0.6)
    tube('gold', [p + Z * 0.27 for p in line], [0.055] * 7, 5, 1.7)
    tube('gold', [p + Z * 0.03 + Y * 0.11 for p in line], [0.035] * 7, 4)
    # Ridge dragon: jaws on the ridge, tail curling up and in.
    k = 1.0 if h > 1 else 0.72
    e = crown(xr)
    tail = []
    for i in range(12):
        t = i / 11
        a = -0.9 + t * 4.3
        tail.append(e + Vector((0.02 + math.cos(a) * 0.27 * (1 - 0.6 * t), 0, 0.52 + 0.1 * t + math.sin(a) * 0.36 * (1 - 0.55 * t))) * k)
    tube('gold', tail, [k * (0.17 * (1 - t / 11) ** 0.7 + 0.025) for t in range(12)], 6, 0.75)
    ball('gold', e + Vector((-0.05, 0, 0.17)) * k, 0.22 * k, (1.15, 0.8, 0.9))
    for q in (0.02, 0.13):
        spike('gold', e + Vector((-0.2, q, 0.24)) * k, e + Vector((-0.42, q * 1.6, 0.38)) * k, 0.05 * k, 5)
    for i in range(2, 8):
        out = (tail[i] - (e + Vector((0, 0, 0.55)) * k)).normalized()
        spike('gold', tail[i] + out * 0.06 * k, tail[i] + out * 0.26 * k, 0.06 * k)
    # Hip ridge, running off the corner in a rising curl.
    line = [front(hip(t), t) + Z * 0.07 for t in (1, 0.8, 0.6, 0.4, 0.2, 0)]
    c = line[-1]
    d = Vector((c.x - line[-2].x, c.y - line[-2].y, 0)).normalized()
    line += [c + d * 0.16 * k + Z * 0.12 * k, c + d * 0.27 * k + Z * 0.3 * k, c + d * 0.27 * k + Z * 0.48 * k, c + d * 0.17 * k + Z * 0.56 * k]
    tube('gold', line, [0.085] * 6 + [0.08 * k, 0.065 * k, 0.045 * k, 0.018], 5, 1, None, Vector((d.y, -d.x, 0)))
    for t in (0.06, 0.2, 0.34):
        p = front(hip(t), t) + Z * 0.16
        spike('gold', p - Z * 0.03, p + Z * 0.22, 0.07, 5)
        ball('gold', p + Z * 0.19 + d * 0.03, 0.055)
        spike('gold', p + Z * 0.2, p + Z * 0.29 - d * 0.07, 0.025)
    if gable:
        # Where the side roofs meet the tall posts: a closed end under its own sloping ridge.
        bm = bmesh.new()
        vs = [bm.verts.new(front(x0, t) + drop * 0.4) for t in ts] + [bm.verts.new((x0, 0, z0 - 0.1))]
        bm.faces.new(vs)
        lay('beam', bm, -X)
        tube('gold', [front(x0 + 0.03, t) + Z * 0.05 for t in (1, 0.75, 0.5, 0.25, 0)] + [front(x0 + 0.03, 0) + Vector((0, 0.13, 0.16))], [0.08] * 5 + [0.03], 6, 1, None, X)


roof(0, 5.2, 3.95, 1.5, 6.78, 1.2, 0.6, False)
roof(4.24, 7.55, 6.55, 1.3, 4.82, 0.95, 0.5, True)
# Beams that carry the rafters.
tube('beam', [Vector((0, 0.74, 7.03)), Vector((4.55, 0.74, 7.03))], [0.08] * 2, 8)
tube('beam', [Vector((4.3, 0.62, 5.0)), Vector((6.95, 0.62, 5.0))], [0.065] * 2, 8)
# A flaming pearl crowns the ridge.
ball('blue', (0, 0, 8.5), 0.2, (1, 1, 1), 2)
tube('gold', [Vector((0, 0, z)) for z in (8.1, 8.2, 8.27, 8.34)], [0.3, 0.24, 0.13, 0.19], 10)
for a, r, z in ((0.0, 0.3, 8.55), (0.62, 0.3, 8.78), (1.2, 0.26, 8.95)):
    p = Vector((math.cos(a) * 0.23, 0, 8.5 + math.sin(a) * 0.23))
    tube('gold', [p, p + Vector((0.13, 0, 0.09)), p + Vector((0.13 - a * 0.05, 0, 0.3))], [0.07, 0.06, 0.008], 6, 0.7)

# Sign --------------------------------------------------------------------------------
box('lacquer', (0, 0.26, 5.93), (3.5, 0.1, 0.8), w=0)
for z in (5.5, 6.36):
    box('gold', (0, 0.28, z), (3.76, 0.15, 0.12), w=0.03)
box('gold', (1.82, 0.28, 5.93), (0.12, 0.15, 0.98), w=0.03)
for i in range(8):
    ball('cream', (0.1 + i * 0.23, 0.357, 6.36), 0.03, (1.5, 0.6, 1))
for z, t in ((6.38, 0.0), (5.48, math.pi)):
    scroll('gold', 1.9, 0.3, z, 0.13, -1, t, 0.05, 8)

# The name of the sect's sky, read from the right as on old gates.
font = bpy.data.fonts.load(os.path.join(bpy.utils.resource_path('LOCAL'), 'datafiles', 'fonts', 'Noto Sans CJK Regular.woff2'))
for i, ch in enumerate('九霄仙門'):
    cu = bpy.data.curves.new('glyph', 'FONT')
    cu.body, cu.font, cu.size = ch, font, 0.64
    cu.align_x, cu.align_y = 'CENTER', 'CENTER'
    cu.extrude, cu.offset, cu.resolution_u = 0.014, 0.003, 2
    o = bpy.data.objects.new('glyph', cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    xs, ys = [v.co.x for v in me.vertices], [v.co.y for v in me.vertices]
    k = 0.6 / (max(ys) - min(ys))
    me.transform(Matrix.Diagonal((k, k, 1, 1)) @ Matrix.Translation((-(min(xs) + max(xs)) / 2, -(min(ys) + max(ys)) / 2, 0)))
    bpy.data.objects.remove(o)
    for turn in (0, math.pi):
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.5], context='FACES')
        put('glyph', bm, Matrix.Rotation(turn, 4, 'Z') @ Matrix.Translation((1.23 - i * 0.82, -0.32, 5.93)) @ Matrix.Rotation(Q, 4, 'X'), tidy=False)

# Dragons climb the tall posts, heads out over the road ------------------------------------
N = 50
body, ups, rad = [], [], []
for i in range(N):
    t = i / (N - 1)
    a = -Q - 0.35 - (1 - t) * math.tau * 2.2
    out = Vector((math.cos(a), math.sin(a), 0))
    away = 0.37 + 0.34 * ease((t - 0.93) / 0.07) ** 1.5
    body.append(Vector((MAIN, 0, 1.95 + 2.6 * t + 0.12 * ease((t - 0.93) / 0.07))) + out * away)
    ups.append(out)
    rad.append(0.022 + 0.103 * ease(t / 0.35) ** 0.8 - 0.025 * ease((t - 0.8) / 0.2))
tube('dragon', body, rad, 7, 0.9, None, ups)
for i in range(3, N - 2):
    p, d = body[i] + ups[i] * rad[i] * 0.8, (body[i + 1] - body[i]).normalized()
    spike('dragon', p, p + ups[i] * 0.11 - d * 0.06, 0.042, 3)
for i in (15, 20, 33, 38):
    d, s = (body[i + 1] - body[i]).normalized(), 1 if i % 2 else -1
    knee = body[i] + ups[i] * 0.08 + Z * s * 0.17 - d * 0.05
    foot = body[i] + Z * s * 0.25 + d * 0.16 + ups[i] * 0.02
    tube('dragon', [body[i], knee, foot], [0.06, 0.05, 0.035], 5, 1, None, ups[i])
    for e in (-0.6, 0, 0.6):
        spike('dragon', foot, foot + (d + Z * s * e + ups[i] * 0.3).normalized() * 0.12, 0.022, 3)
look = (body[-1] - body[-2] + Vector((-0.3, -1.6, -0.1)) * 0.2).normalized()
right = look.cross(Z).normalized()
top = right.cross(look)
H = Matrix([(right[i], look[i], top[i], body[-1][i] + look[i] * 0.08) for i in range(3)] + [(0, 0, 0, 1)])
ball('dragon', (0, 0, 0.03), 0.13, (0.95, 1.15, 0.9), 2, H)
box('dragon', (0, 0.19, 0.03), (0.17, 0.26, 0.1), (0.7, 0.9), 0.025, H)
box('dragon', (0, 0.15, -0.09), (0.13, 0.24, 0.045), w=0.012, m=H @ Matrix.Rotation(-0.25, 4, 'X'))
for s in (-1, 1):
    ball('dragon', (s * 0.055, 0.3, 0.075), 0.035, m=H)
    ball('dragon', (s * 0.085, 0.09, 0.1), 0.04, m=H)
    tube('dragon', [H @ Vector(p) for p in ((s * 0.05, 0, 0.12), (s * 0.1, -0.12, 0.23), (s * 0.13, -0.27, 0.27), (s * 0.11, -0.36, 0.36))], [0.03, 0.026, 0.018, 0.005], 5, 1, None, right)
    tube('dragon', [H @ Vector(p) for p in ((s * 0.07, 0.29, 0.04), (s * 0.19, 0.34, 0.0), (s * 0.25, 0.25, -0.12), (s * 0.31, 0.27, -0.24))], [0.014, 0.013, 0.01, 0.003], 4, 1, None, look)
    for q in range(4):
        spike('dragon', H @ Vector((s * 0.09, -0.04, 0.06 - q * 0.055)), H @ Vector((s * 0.21, -0.2 + q * 0.02, 0.09 - q * 0.09)), 0.04)

# Paint ---------------------------------------------------------------------------------
image = bpy.data.images.new('sectgate', SIZE, SIZE)
MATS = {
    'stone': paint(image, 'stone', '#8a8d80', '#b0ac9d', '#dedac8', '#454a40', 0.75, 0.9, 0.7, 0.16),
    'post': paint(image, 'post', '#7a2419', '#97382a', '#bb5a40', '#3a1410', edge=0.5, tone=0.05, stretch=(2.2, 2.2, 0.22)),
    'beam': paint(image, 'beam', '#7a2419', '#93382a', '#b85840', '#3a1410', edge=0.6, tone=0.1, stretch=(0.25, 2, 2)),
    'gold': paint(image, 'gold', '#b67f30', '#dba94c', '#ffe7a4', '#6a4219', edge=0.9, tone=0.06),
    'dragon': paint(image, 'dragon', '#c08a34', '#e6b754', '#fff0b4', '#7a4c1a', edge=1.0, tone=0.0),
    'glyph': paint(image, 'glyph', '#e8bd5c', '#f2cf7a', '#fff0bc', '#9a6a26', edge=0.5, tone=0.0),
    'tile': paint(image, 'tile', '#1b4a4c', '#26666a', '#5aa694', '#0f2c30', edge=0.7, tone=0.22, bands=(1, 4.4)),
    'tileside': paint(image, 'tileside', '#1b4a4c', '#26666a', '#5aa694', '#0f2c30', edge=0.7, tone=0.22, bands=(0, 4.4)),
    'blue': paint(image, 'blue', '#234f70', '#2f668c', '#6ea6bd', '#142c3e', edge=0.8, tone=0.08),
    'green': paint(image, 'green', '#276a4e', '#35895f', '#84c79c', '#143a2c', edge=0.8, tone=0.08),
    'cream': paint(image, 'cream', '#dccba4', '#f0e4c4', '#fff8e4', '#8f7a52', edge=0.5, tone=0.05),
    'lacquer': paint(image, 'lacquer', '#132226', '#1a2e33', '#2c474c', '#0a1214', edge=0.4, tone=0.0),
}
finish('sectgate', MATS, OUT, SIZE, 0.15, ('dragon',), ('glyph',), ('tile', 'tileside'))
