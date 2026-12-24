"""Sculpts rock: a floating isle, the peaks out in the sea of clouds, an arch over a hidden way, boulders, and the
broken pillar of heaven with the stone dragon that still winds round it.

    blender -b --factory-startup --python art/crags.py -- src/assets/crags.glb

These carry no picture. The game wraps them in the chiselled cliff from art/rockface.py; what is saved here is their
shape, and in the colour of each point how deep it lies (red), how worn its edge is (green) and whether it is carved
work rather than rough stone (blue). The isle is of unit radius with its rim at z = 0, peaks and boulders of unit
height, the arch and the pillar in metres.
"""
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, NOTES, PARTS, ball, floor, say, solid, squeeze, tube
from timber import spike

OUT = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
keep = []


def split(p, tall=1.0, seed=0.0):
    """How far a point is pushed out by the way rock breaks: flat-faced blocks taller than wide, with joints between."""
    q = V((p.x, p.y, p.z / tall)) + V((seed, seed * 0.7, 0))
    q += V((noise.noise(q * 0.9), noise.noise(q * 0.9 + V((9, 0, 0))), noise.noise(q * 0.9 + V((0, 9, 0))))) * 0.35
    d, pts = noise.voronoi(q, distance_metric='DISTANCE', exponent=2.5)
    block = noise.cell(pts[0] * 7.3)
    joint = min(1.0, (d[1] - d[0]) / 0.09)
    return block * 0.5 + 0.5 * joint


def finish(name, bm, faces, afar, carved=None, sharp=48, reach=0.3, wound=False):
    """Thins a fine sculpture down, then writes into each point how sheltered and how worn it is.

    `wound` is for skins made ring by ring: all their faces already turn the same way, and only which way is in question.
    """
    fine = bpy.data.meshes.new('fine')
    # Rings that close to a point pile hundreds of points on one spot, and would spoil the thinning.
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=reach * 0.02)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=reach * 0.004)
    if wound:
        bm.normal_update()
        mid = sum((v.co for v in bm.verts), V()) / len(bm.verts)
        if sum((f.calc_center_median() - mid).dot(f.normal) * f.calc_area() for f in bm.faces) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
    else:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(fine)
    bm.free()
    fine.polygons.foreach_set('use_smooth', [True] * len(fine.polygons))
    o = bpy.data.objects.new('fine', fine)
    bpy.context.scene.collection.objects.link(o)
    tree = BVHTree.FromPolygons([v.co for v in fine.vertices], [p.vertices for p in fine.polygons])
    rays = []
    for i in range(44):
        z = 1 - (i + 0.5) / 44
        a = i * 2.39996
        rays.append(V((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z)))
    for tail, n in (('', faces), ('_far', afar)):
        if not n:
            continue
        m = o.modifiers.new('thin', 'DECIMATE')
        m.ratio = min(1, n / (2 * len(fine.polygons)))
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        o.modifiers.clear()
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.set_sharp_from_angle(angle=math.radians(sharp))
        ink = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        near = [[] for _ in me.vertices]
        for e in me.edges:
            a, b = e.vertices
            near[a].append(b)
            near[b].append(a)
        for v in me.vertices:
            to = v.normal.to_track_quat('Z', 'X').to_matrix()
            p = v.co + v.normal * reach * 0.03
            open_ = sum(1 for r in rays if tree.ray_cast(p, to @ r, reach * 3)[0] is None) / len(rays)
            ridge = sum((v.co - me.vertices[k].co).normalized().dot(v.normal) for k in near[v.index]) / max(1, len(near[v.index]))
            ink.data[v.index].color = (0.25 + 0.75 * open_ ** 0.8, max(0, min(1, 0.35 + ridge * 1.6)), carved(v.co) if carved else 0.0, 1)
        q = bpy.data.objects.new(name + tail, me)
        me.name = name + tail
        q['of'] = name + tail
        if NOTES and not tail:
            q['notes'] = json.dumps(dict(NOTES), separators=(',', ':'))
        bpy.context.scene.collection.objects.link(q)
        keep.append(q)
    NOTES.clear()
    bpy.data.objects.remove(o)
    say(f'{name}: {len(fine.polygons)} faces sculpted, {len(keep[-2 if afar else -1].data.polygons)} kept')


def shell(rows, close=True):
    """A closed skin through rings of points."""
    bm = bmesh.new()
    rings = [[bm.verts.new(p) for p in r] for r in rows]
    n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    if close:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    return bm


M = 60 if DRAFT else 150


# Floating isles -----------------------------------------------------------------------------------
# The rim follows EDGE, which the game also uses to know where the ground ends: keep it in step with ISLE_EDGE in
# src/world/architecture.ts.
def edge(a):
    return 0.92 + 0.05 * math.sin(a * 3 + 1.1) + 0.035 * math.sin(a * 5 + 4.0) + 0.02 * math.sin(a * 9 + 2.0)


for name, seed, depth, points in (
    ('isle1', 1.0, 0.5, ((0.05, -0.05, 0.62, 0.3), (0.42, 0.3, 0.42, 0.2), (-0.46, 0.2, 0.5, 0.21), (-0.1, -0.52, 0.4, 0.18), (0.4, -0.38, 0.3, 0.16), (0.02, 0.5, 0.26, 0.15), (-0.55, -0.32, 0.22, 0.14))),
    ('isle2', 6.0, 0.4, ((-0.22, 0.1, 0.56, 0.26), (0.36, -0.12, 0.62, 0.24), (0.05, 0.5, 0.34, 0.17), (-0.4, -0.42, 0.4, 0.17), (0.58, 0.34, 0.24, 0.13), (-0.6, 0.3, 0.2, 0.13)))):
    rows = []
    steps = 34 if DRAFT else 84
    for i in range(steps + 1):
        t = i / steps
        row = []
        for k in range(M):
            a = k / M * math.tau
            d = V((math.cos(a), math.sin(a), 0))
            if t < 0.1:
                # The turf's rim: a rounded lip a little proud of the rock.
                q = t / 0.1
                p = d * edge(a) * (0.985 + 0.03 * math.sin(q * math.pi)) + Z * (-0.012 - 0.05 * q)
            else:
                # From the rim down a short cliff, then in under the isle to its several hanging points.
                q = (t - 0.1) / 0.9
                r = edge(a) * (1 - max(0, (q - 0.12) / 0.88) ** 0.9) * (1 - 0.05 * min(1, q / 0.12))
                x, y = d.x * r, d.y * r
                bulk = depth * (1 - (r / edge(a)) ** 2.4) ** 0.75
                hang = max(h * math.exp(-((x - px) ** 2 + (y - py) ** 2) / (w * w)) for px, py, h, w in points)
                p = V((x, y, -0.062 - 0.16 * min(1, q / 0.12) - bulk * 0.62 - hang * min(1, q * 4)))
                k0 = min(1, q * 7) * min(1, r * 6)
                o = V((d.x, d.y, -0.5)).normalized()
                p += o * k0 * (0.15 * (split(V((p.x, p.y, p.z)) * 3.6, 2.3, seed) - 0.6) + 0.055 * (split(p * 10, 1.6, seed + 3) - 0.5) + 0.02 * noise.noise(p * 9))
            row.append(p)
        rows.append(row)
    finish(name, shell(rows, False), 2000, 300, reach=0.16, wound=True)

# Peaks in the cloud sea, and boulders ---------------------------------------------------------------------
for name, seed, wide, bend in (('peak1', 2.0, 0.23, 0.05), ('peak2', 5.0, 0.3, -0.03), ('peak3', 8.0, 0.17, 0.08)):
    rows = []
    steps = 40 if DRAFT else 90
    for i in range(steps + 1):
        t = i / steps
        row = []
        # Sheer sides, ledges, a shoulder, and a crown broken off at a slant.
        r = wide * (1.18 - 0.42 * t - 0.12 * math.sin(t * 9 + seed)) * math.sqrt(max(0, 1 - max(0, (t - 0.86) / 0.14) ** 2.4))
        for k in range(M):
            a = k / M * math.tau
            d = V((math.cos(a), math.sin(a), 0))
            p = d * r * (1 + 0.2 * noise.noise(d * 1.2 + V((seed, 0, t * 1.6)))) + Z * t + X * bend * t * t
            p += d * wide * (0.42 * (split(V((p.x, p.y, p.z)) * 7, 3.4, seed) - 0.55) + 0.12 * (split(p * 17, 2.2, seed) - 0.5)) * min(1, (1 - t) * 9)
            row.append(p)
        rows.append(row)
    finish(name, shell(rows), 900, 170, reach=0.09, wound=True)
for name, seed, flat in (('boulder1', 3.0, 0.8), ('boulder2', 9.0, 0.62)):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4 if DRAFT else 6, radius=1)
    for v in bm.verts:
        d = v.co.copy()
        p = V((d.x, d.y * 0.86, d.z * flat))
        p *= 0.78 + 0.3 * split(d * 1.5, 1.0, seed) + 0.1 * (split(d * 4, 1.0, seed) - 0.5) + 0.12 * noise.noise(d * 1.3 + V((seed, 0, 0)))
        v.co = p * 0.62 + Z * 0.3
    finish(name, bm, 420, 90, reach=0.2)

# An arch of living rock over the way into the valley -----------------------------------------------------------
# It spans x from -13 to 13 and runs 16 m along y. The way through is 5 m wide and 5.5 m high.
bm = bmesh.new()
n, m = (70, 46) if DRAFT else (150, 90)
rings = []
for i in range(m + 1):
    y = -9 + 18 * i / m
    mouth = 1 + 0.25 * abs(y / 9) ** 3
    ring = []
    for k in range(n):
        a = k / n * math.tau
        c, s = math.cos(a), math.sin(a)
        # A tube of rock: round the hole on one side, out to the mountain on the other.
        if k < n // 2:
            b = k / (n // 2) * math.pi
            p = V((math.cos(b) * 2.7 * mouth, y, -1.5 + math.sin(b) ** 0.7 * 7.0 * mouth))
            grit = 0.32
        else:
            b = math.pi - (k - n // 2) / (n - n // 2) * math.pi
            taper = 1 - 0.3 * (y / 9) ** 2
            p = V((math.cos(b) * 13.5, y * 1.0, -1.5 + math.sin(b) ** 0.6 * 17 * taper))
            grit = 1.0
        o = V((p.x, 0, p.z - 2)).normalized() * (1 if k >= n // 2 else -1)
        p += o * grit * (3.2 * (split(p * 0.2, 1.7, 4.0) - 0.6) + 1.0 * (split(p * 0.55, 1.4, 7.0) - 0.5) + 0.5 * noise.noise(p * 0.4))
        p.y += grit * 1.5 * noise.noise(p * 0.22 + V((0, 5, 0)))
        ring.append(bm.verts.new(p))
    rings.append(ring)
for a, b in zip(rings, rings[1:]):
    for k in range(n):
        bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
for ring, turn in ((rings[0], 1), (rings[-1], -1)):
    # Close the two faces between the hole and the outside.
    h = n // 2
    for k in range(h - 1):
        q = (ring[k], ring[k + 1], ring[n - 2 - k], ring[n - 1 - k])
        if len(set(q)) == 4:
            bm.faces.new(q[::turn])
bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > 2.4], cuts=3, use_grid_fill=True)
for v in bm.verts:
    if abs(v.co.y) > 7.2:
        v.co.y += (1 if v.co.y > 0 else -1) * (1.4 * (split(v.co * 0.24, 1.6, 2.0) - 0.5))
for s in (-1, 1):
    solid(s * 7.6, 0, 4.7, 8.4, 9, low=-2)
finish('arch', bm, 2600, 420, reach=2.2)

# The broken pillar of heaven ---------------------------------------------------------------------------------------
# One of eight that held up the sky, until a beaten god ran his head against it. 128 m to the break.
R, TALL = 21.0, 128.0
steps = 90 if DRAFT else 230
wide = 110 if DRAFT else 230


def crown(a):
    """Height of the ragged break, tilted to the south-east where the sky fell."""
    return TALL + 10 * math.cos(a - 2.2) + 13 * (noise.noise(V((math.cos(a) * 1.6, math.sin(a) * 1.6, 3))) + 0.6 * split(V((math.cos(a) * 2.2, math.sin(a) * 2.2, 0)), 1, 5.0) - 0.3)


def girth(z):
    # A drum foot, a long shaft drawn in a little, bands of carving.
    r = R * (1.0 - 0.1 * min(1, z / TALL))
    if z < 9:
        r += 7.5 * max(0, 1 - z / 9) ** 0.5 + (1.4 if z % 3 < 2.3 else 0)
    for b in (15, 48, 84):
        if abs(z - b) < 3.4:
            r += 1.5 if abs(z - b) < 2.6 else 2.3
    return r


def carving(p):
    """1 on worked stone, 0 where it has broken away to the rock inside."""
    return max(0.0, min(1.0, (noise.noise(p * 0.045 + V((3, 1, 0))) + 0.42 - max(0, (p.z - 92) / 60)) * 6))


rows = []
for i in range(steps + 1):
    row = []
    for k in range(wide):
        a = k / wide * math.tau
        d = V((math.cos(a), math.sin(a), 0))
        z = -6 + (crown(a) + 6) * (i / steps)
        p = d * girth(max(0, z)) + Z * z
        w = carving(p)
        # Fluting on the worked face; torn rock where it has gone.
        flute = 0.9 * abs(math.sin(a * 16)) ** 0.6 if 19 < z < 118 and not any(abs(z - b) < 3.6 for b in (48, 84)) else 0
        cloud = 0.0
        for b in (15, 48, 84):
            if abs(z - b) < 2.4:
                cloud = 0.6 * max(0, math.sin(a * 24 + math.sin(z * 1.8) * 1.2)) * math.cos((z - b) / 2.4 * 1.5)
        rough = 5.2 * (split(p * 0.085, 2.6, 1.0) - 0.75) + 1.5 * (split(p * 0.24, 1.8, 2.0) - 0.5)
        p += d * (w * (flute + cloud - 0.5) + (1 - w) * (rough - 1.6))
        row.append(p)
    rows.append(row)
# The top: a broken bowl.
for q in (0.8, 0.55, 0.28, 0.06):
    row = []
    for k in range(wide):
        a = k / wide * math.tau
        d = V((math.cos(a), math.sin(a), 0))
        p = d * girth(TALL) * q
        # Level enough in the middle to land on.
        z = crown(a) * q ** 3 + (TALL - 8) * (1 - q ** 3) + 5 * q * (split(p * 0.14, 1, 8.0) - 0.6)
        row.append(p + Z * z)
    rows.append(row)
bm = shell(rows)
for i in range(12):
    a = i / 12 * math.tau
    solid(math.cos(a) * 14, math.sin(a) * 14, 8.4, 0, 112, low=-4)
floor(0, 0, 10, 0, TALL - 7.6)
finish('pillar', bm, 7000, 900, carving, reach=6.0, wound=True)

# The dragon carved round it, in the round, twice about the shaft from foot to break.
PARTS.clear()
N = 150
path, ups, rad = [], [], []
for i in range(N):
    t = i / (N - 1)
    a = 2.2 - (1 - t) * math.tau * 2.15
    o = V((math.cos(a), math.sin(a), 0))
    lift = 2.0 + 7.5 * max(0, (t - 0.93) / 0.07) ** 1.4
    path.append(o * (girth(12 + 96 * t) + lift) + Z * (12 + 96 * t + 3.0 * math.sin(t * 34) + 6 * max(0, (t - 0.93) / 0.07)))
    ups.append(o)
    rad.append(0.35 + 3.3 * min(1, t / 0.3) ** 0.8 - 0.9 * max(0, (t - 0.82) / 0.18))
tube('dragon', path, rad, 14, 1.05, None, ups)
for i in range(4, N - 4, 1):
    d = (path[i + 1] - path[i]).normalized()
    p = path[i] + ups[i] * rad[i] * 0.9
    spike('dragon', p, p + ups[i] * rad[i] * 0.75 - d * rad[i] * 0.6, rad[i] * 0.42, 5)
for i in (44, 60, 96, 112):
    d, s = (path[i + 1] - path[i]).normalized(), 1 if i % 8 == 4 else -1
    knee = path[i] + ups[i] * 2.4 + Z * s * 5.2 - d * 2.0
    foot = path[i] + Z * s * 8.2 + d * 3.6 + ups[i] * 0.4
    tube('dragon', [path[i], path[i].lerp(knee, 0.6) + ups[i], knee, foot], [2.4, 2.1, 1.5, 1.1], 9, 1, None, ups[i])
    for e in (-0.8, -0.25, 0.3, 0.85):
        c = foot + (d + Z * s * e).normalized() * 2.3 + ups[i] * 0.8
        tube('dragon', [foot, c, c + (d + Z * s * e).normalized() * 1.5 - ups[i] * 1.0], [0.85, 0.6, 0.06], 6, 1, None, ups[i])
    for e in (0, 1, 2):
        # Flames stream back from each elbow.
        tube('dragon', [knee, knee - d * (3 + e) + Z * s * (1.2 - e), knee - d * (5.6 + e) + Z * s * (2.6 - e * 1.6)], [1.0, 0.7, 0.05], 6, 0.6, None, ups[i])
look = (path[-1] - path[-3]).normalized()
look = (look + ups[-1] * 1.1 + Z * 0.15).normalized()
right = look.cross(Z).normalized()
top = right.cross(look)
H = Matrix([(right[i] * 3.1, look[i] * 3.1, top[i] * 3.1, path[-1][i] + look[i] * 2.2) for i in range(3)] + [(0, 0, 0, 1)])
at = lambda *p: H @ V(p)
sweep = lambda pts, r, sides=9, up=top, flat=1.0: tube('dragon', [at(*p) for p in pts], [q * 3.1 for q in r], sides, flat, None, up)
ball('dragon', (0, 0, 0.15), 1.0, (0.95, 1.1, 0.85), 3, H)
sweep([(0, 0.3, 0.15), (0, 1.2, 0.12), (0, 2.1, 0.02), (0, 2.6, -0.02)], [0.8, 0.68, 0.56, 0.4], 12, right, 0.8)
sweep([(0, 0.2, -0.5), (0, 1.1, -0.72), (0, 2.0, -0.78), (0, 2.3, -0.7)], [0.52, 0.42, 0.34, 0.2], 10, right, 0.7)
ball('dragon', (0, 2.45, 0.28), 0.42, (1.25, 0.9, 0.75), 2, H)
for s in (-1, 1):
    ball('dragon', (s * 0.24, 2.7, 0.36), 0.2, m=H, n=2)
    ball('dragon', (s * 0.56, 0.75, 0.62), 0.34, (1, 1.1, 0.9), 2, H)
    sweep([(s * 0.3, 1.25, 0.72), (s * 0.62, 0.8, 0.98), (s * 0.8, 0.1, 1.05)], [0.14, 0.24, 0.05])
    sweep([(s * 0.36, -0.2, 0.8), (s * 0.6, -0.9, 1.6), (s * 0.95, -1.8, 2.0), (s * 1.15, -2.8, 2.7)], [0.26, 0.22, 0.17, 0.02])
    sweep([(s * 0.76, -1.35, 1.8), (s * 1.0, -1.5, 2.5), (s * 1.05, -1.8, 2.9)], [0.15, 0.1, 0.01], 7)
    sweep([(s * 0.5, 2.4, 0.05), (s * 1.3, 2.7, -0.2), (s * 1.7, 2.0, -1.1), (s * 2.1, 2.3, -2.0)], [0.12, 0.1, 0.08, 0.01], 6)
    for q in range(5):
        # Mane.
        sweep([(s * 0.7, -0.4, 0.5 - q * 0.32), (s * 1.3, -1.2, 0.6 - q * 0.42), (s * 1.6, -2.4 + q * 0.1, 0.9 - q * 0.6)], [0.3, 0.22, 0.02], 7)
    for q in range(4):
        spike('dragon', at(s * 0.42, 1.0 + q * 0.42, -0.2), at(s * 0.44, 1.0 + q * 0.42, -0.55), 0.3)
sweep([(0, 1.7, -1.0), (0.05, 1.5, -1.6), (-0.05, 1.8, -2.1)], [0.26, 0.2, 0.02], 7)
bm = PARTS.pop('dragon')
me = bpy.data.meshes.new('clay')
bm.to_mesh(me)
clay = bpy.data.objects.new('clay', me)
bpy.context.scene.collection.objects.link(clay)
m = clay.modifiers.new('melt', 'REMESH')
m.mode, m.voxel_size = 'VOXEL', 0.75 if DRAFT else 0.42
m = clay.modifiers.new('soft', 'SMOOTH')
m.factor, m.iterations = 0.5, 3
bpy.context.view_layer.update()
bm = bmesh.new()
bm.from_mesh(bpy.data.meshes.new_from_object(clay.evaluated_get(bpy.context.evaluated_depsgraph_get())))
bpy.data.objects.remove(clay)
finish('coil', bm, 8200, 1100, lambda p: 1.0, reach=3.0, sharp=55)

# Shards that never fell, for the game to hang above the break.
for name, seed in (('shard1', 4.0), ('shard2', 11.0)):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4 if DRAFT else 6, radius=1)
    for v in bm.verts:
        d = v.co.copy()
        p = V((d.x, d.y * 0.7, d.z * 1.15))
        p *= 0.7 + 0.42 * split(d * 1.7, 1.6, seed) + 0.14 * (split(d * 4.5, 1.3, seed) - 0.5)
        # One face keeps its fluting.
        if p.y < -0.42:
            p.y = -0.42 - 0.05 * abs(math.sin(p.x * 9))
        v.co = p
    finish(name, bm, 520, 110, lambda p: 1.0 if p.y < -0.36 else 0.0, reach=0.3)

bpy.ops.object.select_all(action='DESELECT')
for o in keep:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_animations=False, export_extras=True, export_vertex_color='ACTIVE')
squeeze(OUT)
say(f'saved {os.path.getsize(OUT) // 1024} KB')
