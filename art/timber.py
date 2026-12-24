"""Parts shared by the timber buildings in this folder: carved curls, bracket sets and tiled roofs."""
import math

import os

import bmesh
import bpy
from mathutils import Matrix, Vector

from kit import ball, box, put, tube

Q = math.pi / 2
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))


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


def bracket(x, z, k):
    box('blue', (x, 0, z + 0.07 * k), (0.28 * k, 0.28 * k, 0.14 * k), (1.35, 1.35), 0)
    for dz, wx, wy in ((0.2, 0.42, 0.44), (0.41, 0.58, 0.76)):
        h = z + dz * k
        box('green', (x, 0, h), (2 * wx * k, 0.12 * k, 0.11 * k), (1.08, 1), 0)
        box('green', (x, 0, h), (0.12 * k, 2 * wy * k, 0.11 * k), (1, 1.06), 0)
        for px, py in ((wx, 0), (-wx, 0), (0, wy)):
            box('blue', (x + px * 0.92 * k, py * 0.94 * k, h + 0.1 * k), (0.15 * k, 0.15 * k, 0.09 * k), (1.35, 1.35), 0)
        ball('gold', (x, wy * k + 0.01, h), 0.05 * k)


def roof(x0, xe, xr, ly, z0, h, lift, gable, step=0.25, brk=1.0, run=None, colours=('green', 'gold'), beasts=(0.06, 0.2, 0.34), inset=0.32, span=None, under='beam', wall=None, plain=False, sweep=1.7, tiles=('tile', 'tileside')):
    """One end of a tiled roof: eaves reach x = xe and y = ly, the ridge stops at xr, corners sweep up.

    `gable` closes the end at x0 where it meets a taller post. `step` is the space between rows of tiles.
    The slope at the end rises only to `brk` of the height, with an upright gable above it; 0 leaves the end
    open under a plain gable. With `run` the roof is a skirt that climbs that far in from the eaves to a wall.
    `colours` are those of the rafters and of the ridges. An upright gable stands `inset` in from the roof's
    edge and is at most `span` wide to each side. `under` is the material of the boards below the tiles.
    `wall` is the (x, y) of the beams that carry the roof: boards close the gap above them.
    `plain` leaves out rafters and drip tiles, for roofs seen many at a time. `sweep` is how far from a corner the eaves begin to rise.
    `tiles` are the paints of the long and the short slopes.
    """
    size = step / 0.25
    run = run or ly
    skirt = run < ly
    rafter, trim = colours

    def at(x, y, t):
        a, b = ease((x - xe + sweep) / sweep), y / ly
        return Vector((x, y, z0 + h * (0.45 * t + 0.55 * t * t) + lift * a ** 2.2 * b ** 2))

    front = lambda x, t: at(x, ly - run * t, t)
    side = lambda y, t: at(hip(t), y, t)
    hip = lambda t: xe - (xe - xr) * min(1, t / brk) if brk else xe
    ts = sorted({i / 5 for i in range(6)} | {brk})
    low = [t for t in ts if t <= brk]
    us = [1 - (1 - i / 7) ** 1.5 for i in range(8)]
    F = [[front(x0 + (hip(t) - x0) * u, t) for u in us] for t in ts]
    S = [[side((ly - run * t) * i / 4, t) for i in range(5)] for t in low]
    long, short = tiles
    lay(long, sheet('', F)[1], Z)
    if brk:
        lay(short, sheet('', S)[1], Z)
    drop = Vector((0, 0, -0.1))
    lay(under, sheet('', [[p + drop for p in r] for r in F])[1], -Z)
    if brk:
        lay(under, sheet('', [[p + drop for p in r] for r in S])[1], -Z)
    if wall:
        # Otherwise one looks in over the beam and out through the far end.
        wx, wy = wall
        rise = lambda t: h * (0.45 * t + 0.55 * t * t) - 0.06
        walls = [((0, wy - 0.07), (2 * wx, 0.04), rise((ly - wy) / run))]
        if brk:
            walls.append(((wx - 0.07, 0), (0.04, 2 * wy), rise(min(brk, (xe - wx) * brk / (xe - xr)))))
        for (px, py), (sx, sy), top in walls:
            box(under, (px, py, z0 + (top - 0.1) / 2), (sx, sy, top + 0.1), w=0)
    edge = Vector((0, 0, -0.055))
    tube('beam', [p + edge - Y * 0.03 for p in F[0]], [0.075] * 8, 4, 0.8)
    if brk:
        tube('beam', [p + edge - X * 0.03 for p in S[0]], [0.075] * 5, 4, 0.8, None, X)

    def row(kind, pts, across, out):
        """Round cover tiles down the slope, ending in a gilt disc."""
        bm = bmesh.new()
        rings = []
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            n = d.cross(across).normalized()
            n = n if n.z > 0 else -n
            rings.append([bm.verts.new(p + across * math.cos(a) * 0.072 * size + n * (math.sin(a) * 0.085 * size - 0.01)) for a in (0, math.pi / 3, 2 * math.pi / 3, math.pi)])
        for a, b in zip(rings, rings[1:]):
            for i in range(3):
                bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
        lay(kind, bm, Z)
        plate(trim, pts[0] + Z * 0.02 + out * 0.03, 0.095 * size, out, 7)

    def drip(p, across, out):
        bm = bmesh.new()
        vs = [bm.verts.new(p + out * 0.035 + q) for q in (across * -0.06 * size + Z * 0.0, across * 0.06 * size, Z * -0.12 * size)]
        bm.faces.new(vs)
        lay(long, bm, out)

    # A straight rafter under a hollow slope comes through it, if it runs too far up a steep one.
    deep = 0.8 / math.sqrt(h)
    x = x0 + step / 2
    while x < xe - 0.12:
        top = 1 if x <= xr or not brk else brk * (xe - x) / (xe - xr)
        n = (2 if plain else 4) if top > 0.6 else 1 if plain else 2
        row(long, [front(x, top * i / n) for i in range(n + 1)], X, Y)
        if x + step < xe - 0.12 and not plain:
            drip(front(x + step / 2, 0), X, Y)
        # Rafters show under the eaves, each with a gilt end.
        if top > 0.2 and not plain:
            a, b = front(x, 0.03) + drop * 1.35, front(x, min(top, 0.5, deep)) + drop * 1.35
            tube(rafter, [a, b], [0.045 * size] * 2, 4, 1, None, X)
            plate(trim, a + Y * 0.01, 0.06 * size, Y, 4)
        x += step
    y = step / 2
    while brk and y < ly - 0.12:
        top = min(brk, (ly - y) / run)
        n = 1 if plain and top <= 0.5 else 2 if plain or top <= 0.5 else 3
        row(short, [side(y, top * i / n) for i in range(n + 1)], Y, X)
        if plain:
            y += step
            continue
        drip(side(y + step / 2, 0) if y + step / 2 < ly else side(ly, 0), Y, X)
        a, b = side(y, 0.03) + drop * 1.35, side(y, min(top, 0.6, deep)) + drop * 1.35
        tube(rafter, [a, b], [0.045 * size] * 2, 4)
        y += step
    k = 1.0 if h > 1 else 0.72
    if not skirt:
        # Ridge: glazed courses under a gilt cap, rising a little to the ends.
        crown = lambda x: Vector((x, 0, z0 + h + 0.1 * ease((x - x0) / (xr - x0)) ** 2))
        line = [crown(x0 + (xr - x0) * i / 6) for i in range(7)]
        tube(long, [p + Z * 0.08 for p in line], [0.17] * 7, 8, 0.6)
        tube(trim, [p + Z * 0.27 for p in line], [0.055] * 7, 5, 1.7)
        tube(trim, [p + Z * 0.03 + Y * 0.11 for p in line], [0.035] * 7, 4)
        # Ridge dragon: jaws on the ridge, tail curling up and in.
        e = crown(xr)
        tail = []
        for i in range(12):
            t = i / 11
            a = -0.9 + t * 4.3
            tail.append(e + Vector((0.02 + math.cos(a) * 0.27 * (1 - 0.6 * t), 0, 0.52 + 0.1 * t + math.sin(a) * 0.36 * (1 - 0.55 * t))) * k)
        tube(trim, tail, [k * (0.17 * (1 - t / 11) ** 0.7 + 0.025) for t in range(12)], 6, 0.75)
        ball(trim, e + Vector((-0.05, 0, 0.17)) * k, 0.22 * k, (1.15, 0.8, 0.9))
        for q in (0.02, 0.13):
            spike(trim, e + Vector((-0.2, q, 0.24)) * k, e + Vector((-0.42, q * 1.6, 0.38)) * k, 0.05 * k, 5)
        for i in range(2, 8):
            out = (tail[i] - (e + Vector((0, 0, 0.55)) * k)).normalized()
            spike(trim, tail[i] + out * 0.06 * k, tail[i] + out * 0.26 * k, 0.06 * k)
    # Hip ridge, running off the corner in a rising curl.
    line = [front(hip(t), t) + Z * 0.07 for t in ([brk * q for q in (1, 0.8, 0.6, 0.4, 0.2, 0)] if brk else (1, 0.8, 0.6, 0.4, 0.2, 0))]
    if 0 < brk < 1:
        # The ridge runs on up the edge of the gable.
        up = [front(xr, brk + (1 - brk) * q) + Z * 0.07 for q in (1, 0.75, 0.5, 0.25, 0)]
        tube(trim, up, [0.085] * 5, 5, 1, None, X)
    c = line[-1]
    d = Vector((c.x - line[-2].x, c.y - line[-2].y, 0)).normalized()
    line += [c + d * 0.16 * k + Z * 0.12 * k, c + d * 0.27 * k + Z * 0.3 * k, c + d * 0.27 * k + Z * 0.48 * k, c + d * 0.17 * k + Z * 0.56 * k]
    tube(trim, line, [0.085] * 6 + [0.08 * k, 0.065 * k, 0.045 * k, 0.018], 5, 1, None, Vector((d.y, -d.x, 0)))
    for t in beasts:
        p = front(hip(t), t) + Z * 0.16
        spike(trim, p - Z * 0.03, p + Z * 0.22, 0.07, 5)
        ball(trim, p + Z * 0.19 + d * 0.03, 0.055)
        spike(trim, p + Z * 0.2, p + Z * 0.29 - d * 0.07, 0.025)
    if gable:
        # Where the side roofs meet the tall posts: a closed end under its own sloping ridge.
        bm = bmesh.new()
        vs = [bm.verts.new(front(x0, t) + drop * 0.4) for t in ts] + [bm.verts.new((x0, 0, z0 - 0.1))]
        bm.faces.new(vs)
        lay('beam', bm, -X)
        tube(trim, [front(x0 + 0.03, t) + Z * 0.05 for t in (1, 0.75, 0.5, 0.25, 0)] + [front(x0 + 0.03, 0) + Vector((0, 0.13, 0.16))], [0.08] * 5 + [0.03], 6, 1, None, X)
    if brk < 1:
        # Gable end: plaster set back under the roof's edge, with a timber frame and a hanging carved fish.
        x = xr - inset
        first = max(brk, (ly - span) / run if span else 0)
        rows = [first] + [t for t in ts if t > first]
        bm = bmesh.new()
        foot = z0 + h * (0.45 * brk + 0.55 * brk * brk) - 0.1
        vs = [bm.verts.new((x, 0, foot)), bm.verts.new((x, ly - run * first, foot))] + [bm.verts.new((x, ly - run * t, front(x, t).z - 0.1)) for t in rows]
        bm.faces.new(vs)
        # Its inner face closes the view up under the eaves and out through the far end.
        back = bm.copy()
        bmesh.ops.translate(back, verts=back.verts, vec=-X * 0.03)
        lay('wall', bm, X)
        lay(under, back, -X)
        # Barge boards follow the slope.
        if brk:
            # The end slope runs in under the gable.
            edge = [side((ly - run * brk) * i / 4, brk) for i in range(5)]
            lay(short, sheet('', [edge, [p - X * inset + Z * 0.04 for p in edge]])[1], Z)
        slope = [t for t in ts if t >= brk]
        for a, b in zip(slope, slope[1:]):
            for off, kind, r in ((0.02, 'beam', 0.12), (-0.28, 'beam', 0.07)):
                tube(kind, [front(xr, a) + X * off - Z * 0.13, front(xr, b) + X * off - Z * 0.13], [r, r], 4, 0.35, None, X)
        top = front(xr, 1)
        box('beam', (x + 0.03, 0, (top.z + foot) / 2), (0.1, 0.16, top.z - foot), w=0)
        for q in (0.3, 0.62):
            t = first + (1 - first) * q
            box('beam', (x + 0.03, 0, front(x, t).z - 0.2), (0.1, 2 * (ly - run * t), 0.13), w=0)
        for z, r in ((0.3, 0.13), (0.52, 0.1), (0.7, 0.05)):
            ball(trim, (xr + 0.05, 0, top.z - z), r, (0.35, 1, 1.1))
        spike(trim, Vector((xr + 0.05, 0, top.z - 0.7)), Vector((xr + 0.05, 0, top.z - 0.95)), 0.05)


def side_roof(n, out, inn, z0, h, lift, step=0.42, trim='trim', snow=None, segs=3, tile='tile', bell=True):
    """The roof over one of `n` sides, facing -y: eaves `out` from the middle and top `inn`, its corners swept up.
    Rows of tiles run up it, cut off by the hips; one hip, on the +x side, comes with it. `snow` is the chance to strew snow by."""
    tan = math.tan(math.pi / n)

    def at(u, t, off=0.0):
        r = out + (inn - out) * t
        return Vector((u * r * tan * (1 + 0.035 * abs(u) ** 5 * (1 - t)), -r - 0.05 * abs(u) ** 4 * (1 - t), z0 + h * (0.42 * t + 0.58 * t * t) + lift * abs(u) ** 3.2 * (1 - t) ** 2 + off))

    us = [-1, -0.72, -0.4, 0, 0.4, 0.72, 1]
    ts = [i / segs for i in range(segs + 1)]
    lay(tile, sheet('', [[at(u, t) for u in us] for t in ts])[1], Z)
    lay('under', sheet('', [[at(u, t, -0.13) for u in us] for t in ts])[1], -Z)
    tube('beam', [at(u, 0, -0.06) for u in us], [0.075] * len(us), 4, 1, None, Z)
    half = out * tan
    k = int(half / step)
    for i in range(-k, k + 1):
        x = i * step
        if abs(x) > half - 0.1:
            continue
        # Where this row meets the hip.
        top = 1 if abs(x) <= inn * tan else (out - abs(x) / tan) / (out - inn)
        pts = []
        for j in range(segs):
            t = top * j / (segs - 1)
            r = out + (inn - out) * t
            pts.append(at(x / (r * tan), t, 0.02))
        bm = bmesh.new()
        rings = [[bm.verts.new(p + X * math.cos(a) * 0.115 + Z * (math.sin(a) * 0.12)) for a in (0, math.pi / 2, math.pi)] for p in pts]
        for a, b in zip(rings, rings[1:]):
            for q in range(2):
                bm.faces.new((a[q], a[q + 1], b[q + 1], b[q]))
        lay(tile, bm, Z)
        plate(trim, pts[0] + Vector((0, -0.03, 0.03)), 0.13, -Y, 6)
    line = [at(1, t, 0.08) for t in (1, 0.66, 0.33, 0)]
    d = Vector((line[-1].x - line[-2].x, line[-1].y - line[-2].y, 0)).normalized()
    c = line[-1]
    line += [c + d * 0.24 + Z * 0.2, c + d * 0.34 + Z * 0.52, c + d * 0.2 + Z * 0.74]
    tube(trim, line, [0.12, 0.12, 0.12, 0.12, 0.1, 0.06, 0.012], 5, 1, None, Vector((d.y, -d.x, 0)))
    for t in (0.12, 0.3):
        p = at(1, t, 0.2)
        spike(trim, p, p + Z * 0.3, 0.09, 5)
    if bell:
        # A wind bell under the horn.
        tube(trim, [c + d * 0.1 - Z * 0.02, c + d * 0.1 - Z * 0.34], [0.012, 0.012], 3)
        tube('bronze', [c + d * 0.1 - Z * q for q in (0.32, 0.42, 0.66)], [0.05, 0.11, 0.16], 6)
    if snow:
        # Snow lies thick near the top and slides off the edge in slabs.
        rows = []
        for t in (0.05, 0.3, 0.65, 1):
            rows.append([at(u * 0.97, min(1, t + (0.1 * snow.random() if t < 0.1 else 0)), 0.17 + 0.09 * snow.random()) for u in (-1, -0.7, -0.35, 0, 0.35, 0.7, 1)])
        lay('snow', sheet('', rows)[1], Z)
        lay('snow', sheet('', [rows[0], [p - Z * 0.2 - Y * 0.05 for p in rows[0]]])[1], -Y)
        for i in range(6):
            u = snow.uniform(-0.95, 0.95)
            p = at(u, 0, -0.04)
            spike('ice', p, p - Z * snow.uniform(0.35, 1.1), snow.uniform(0.05, 0.1), 4)


def glyph(text, size, places, fine=2, wide=None, space=1.08):
    """Raised lettering, capitals `size` tall and drawn in to fit `wide`, at each matrix in `places` (its face looks along local z)."""
    path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'node_modules', '@fontsource', 'marcellus', 'files', 'marcellus-latin-400-normal.woff2')
    cu = bpy.data.curves.new('glyph', 'FONT')
    cu.body, cu.font, cu.size = text, bpy.data.fonts.load(path, check_existing=True), 0.64
    cu.align_x, cu.align_y, cu.space_character = 'CENTER', 'CENTER', space
    cu.extrude, cu.offset, cu.resolution_u = 0.014, 0.0075, fine
    o = bpy.data.objects.new('glyph', cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    xs, ys = [v.co.x for v in me.vertices], [v.co.y for v in me.vertices]
    k = size / (max(ys) - min(ys))
    if wide:
        k = min(k, wide / (max(xs) - min(xs)))
    me.transform(Matrix.Diagonal((k, k, 1, 1)) @ Matrix.Translation((-(min(xs) + max(xs)) / 2, -(min(ys) + max(ys)) / 2, 0)))
    for m in places:
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.5], context='FACES')
        put('glyph', bm, m, tidy=False)
