"""Grows and paints a tree, then saves it as one GLB for the game.

    blender -b --factory-startup --python art/tree.py -- src/assets/blossom.glb blossom
    blender -b --factory-startup --python art/tree.py -- src/assets/pine.glb pine

and likewise for maple, bamboo, snowpine and ginkgo. `suntree` is Fusang, the mulberry of the ten suns: two trunks
leaning on one another, made at a tenth of its size. The game hangs the suns where `SUNS` puts them.

Metres, z up. The trunk is sculpted finely, then painted onto a light copy. The foliage is flat cards round dark
hearts: flowers and needles are modelled one by one, photographed from above and printed on the cards.
The painted picture is laid out as `treeMat` in src/world/materials.ts expects: bark top left, a dense patch
of foliage for the hearts bottom left, and two sprays for the cards on the right.
"""
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, final_material, paint, say, srgb
from press import Press, bleed, blend, open_studio

OUT, KIND = sys.argv[sys.argv.index('--') + 1:][:2]
SIZE = 512 if DRAFT else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
rng = random.Random(7)
V = Vector
Q90 = math.pi / 2
PINE, MAPLE, BAMBOO, SNOW, GINKGO, SUN = (KIND == k for k in ('pine', 'maple', 'bamboo', 'snowpine', 'ginkgo', 'suntree'))
if KIND not in ('blossom', 'pine', 'maple', 'bamboo', 'snowpine', 'ginkgo', 'suntree'):
    raise SystemExit(f'No such tree: {KIND}')
# How many faces the trunk keeps, and which clumps stay when seen from afar.
FACES, AFAR = 860, (0, 1, 2, 3, 4)

# Shape: limbs as (points, thickness at each point); clumps as (centre, half size, cards). ------------------
if PINE:
    LIMBS = [
        ([(0, 0, -0.6), (0.1, 0, 0.5), (0.52, 0.05, 1.7), (0.5, 0, 2.9), (-0.02, 0, 4.1), (-0.22, 0, 5.2), (0.3, 0, 6.4), (0.85, 0, 7.6)], [0.46, 0.36, 0.31, 0.28, 0.24, 0.19, 0.14, 0.06]),
        ([(0.1, 0, 3.9), (-0.8, -0.25, 3.95), (-1.6, -0.2, 4.45), (-2.5, -0.35, 4.6)], [0.17, 0.14, 0.1, 0.04]),
        ([(0.45, 0, 3.0), (1.2, 0.35, 3.1), (1.9, 0.25, 3.65), (2.7, 0.4, 3.8)], [0.17, 0.13, 0.09, 0.04]),
        ([(-0.1, 0, 5.5), (0.7, -0.35, 5.45), (1.3, -0.35, 5.8), (2.0, -0.5, 5.9)], [0.13, 0.1, 0.08, 0.03]),
        ([(-0.15, 0, 4.8), (-0.3, 0.7, 4.95), (0, 1.2, 5.3), (-0.1, 1.7, 5.4)], [0.12, 0.09, 0.06, 0.03]),
        ([(-0.1, 0, 4.5), (0.15, -0.7, 4.6), (0, -1.2, 5.05), (0.2, -1.7, 5.2)], [0.12, 0.09, 0.06, 0.03]),
        ([(-0.1, 0, 5.7), (-0.5, 0.1, 6), (-0.9, 0.1, 6.5)], [0.09, 0.07, 0.03]),
        ([(0.55, 0.05, 2.0), (0.9, -0.25, 2.25), (1.15, -0.3, 2.2)], [0.1, 0.07, 0.035]),
    ]
    CLUMPS = [
        ((-2.35, -0.3, 4.75), (1.35, 1.1, 0.36), 41), ((2.55, 0.35, 3.98), (1.25, 1.05, 0.34), 39), ((1.9, -0.5, 6.05), (1.3, 1.1, 0.37), 39),
        ((-0.1, 1.65, 5.55), (1.15, 1.0, 0.33), 34), ((0.2, -1.65, 5.35), (1.15, 1.0, 0.33), 34), ((-0.95, 0.1, 6.65), (1.2, 1.05, 0.36), 37), ((0.85, 0, 7.75), (1.55, 1.35, 0.5), 51),
    ]
    CARD, RIDGES, TWIST = 0.62, 15, 0.35
    AFAR = (0, 1, 2, 5, 6)
    BARK = dict(dark='#4a3226', mid='#6e4a36', light='#96694a', grime='#1c110c', moss=0.45, cracks=0.0, edge=0.5, tone=0.0, stretch=(4.5, 4.5, 0.5))
elif BAMBOO:
    # Seven canes from one root, tips arching over. Joints stand every 0.72 m. Clumps are hung on them below.
    LIMBS = []
    for i in range(7):
        a, q, tall, lean = i * 2.4, 0.22 + i * 0.14, 7.6 + (i * 37 % 5) * 0.75, 0.5 + i % 3 * 0.3
        x, y = math.cos(a), math.sin(a)
        LIMBS.append(([(x * q * k + x * lean * s, y * q * k + y * lean * s, z) for k, s, z in ((1, 0, -0.4), (1.05, 0.03, tall * 0.35), (1.15, 0.35, tall * 0.7), (1.3, 1.15, tall * 0.93), (1.4, 1.9, tall))], [0.105, 0.1, 0.075, 0.04, 0.012]))
    CLUMPS, CARD, RIDGES, TWIST = [], 0.78, 0, 0
    BARK = dict(dark='#5f8f3e', mid='#7fae4e', light='#b7cf74', grime='#36531f', edge=0.4, tone=0.3, stretch=(9, 9, 0.35), bands=(2, 1 / 0.72))
elif SUN:
    # Two trunks wound round each other from one spread of roots, nine great boughs below and a leader above.
    LIMBS, CLUMPS, SUNS = [], [], []
    for s in (0, math.pi):
        pts, rad = [], []
        for i in range(11):
            t = i / 10
            a, q = s + t * 6.4, (0.62 + 0.3 * math.sin(min(1, t * 1.7) * math.pi)) * (1 - t * 0.6)
            pts.append((math.cos(a) * q, math.sin(a) * q, -0.6 + 9.2 * t))
            rad.append(0.5 * (1 - t) ** 0.7 + 0.17)
        LIMBS.append((pts, rad))
    LIMBS.append(([(0, 0, 7.6), (0.1, 0.05, 8.6), (-0.1, 0, 9.8), (0.05, 0, 11)], [0.3, 0.24, 0.16, 0.05]))
    for i in range(9):
        a = i * 2.39996 + 0.5
        z, L = 3.5 + (i * 5 % 9) * 0.44, 5.3 - (i * 5 % 9) * 0.27
        d, e = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
        bow = 0.45 if i % 2 else -0.4
        p = [d * 0.35 + V((0, 0, z)), d * L * 0.3 + e * bow * 0.5 + V((0, 0, z + 0.32)), d * L * 0.62 + e * bow + V((0, 0, z + 0.42)), d * L * 0.88 + e * bow * 0.6 + V((0, 0, z + 0.95)), d * L + V((0, 0, z + 1.5))]
        LIMBS.append(([tuple(q) for q in p], [0.44, 0.34, 0.25, 0.16, 0.05]))
        # A lesser bough forks off each great one.
        f = d * L * 0.5 - e * bow
        LIMBS.append(([tuple(d * L * 0.36 + e * bow * 0.6 + V((0, 0, z + 0.34))), tuple(f + V((0, 0, z + 0.8))), tuple(f * 1.24 - e * bow * 1.5 + V((0, 0, z + 1.45)))], [0.2, 0.14, 0.04]))
        CLUMPS += [(tuple(d * L * 0.99 + V((0, 0, z + 1.6))), (1.45, 1.35, 0.62), 40), (tuple(f * 1.26 - e * bow * 1.5 + V((0, 0, z + 1.6))), (1.2, 1.15, 0.52), 30), (tuple(d * L * 0.66 + e * bow * 1.3 + V((0, 0, z + 1.05))), (1.05, 1.0, 0.44), 24)]
        SUNS.append(tuple(d * L * 0.8 + e * bow * 1.1 + V((0, 0, z - 0.1))))
    CLUMPS += [((0, 0, 11.1), (1.7, 1.6, 0.85), 50), ((1.1, 0.7, 9.9), (1.4, 1.3, 0.6), 34), ((-1.2, 0.3, 9.7), (1.4, 1.3, 0.6), 34), ((0.2, -1.3, 9.5), (1.35, 1.25, 0.58), 32), ((0.3, 1.5, 9.1), (1.2, 1.1, 0.5), 26)]
    SUNS.append((0.0, 0.0, 12.3))
    # Roots grip the islet and run on down into the water.
    for i in range(11):
        a = i / 11 * math.tau + 0.2 * math.sin(i * 7)
        d, e, L = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0)), 2.6 + 1.1 * (i * 4 % 7) / 7
        w = 0.35 * math.sin(i * 5)
        LIMBS.append(([tuple(d * 0.35 + V((0, 0, 0.95))), tuple(d * 0.95 + V((0, 0, 0.34))), tuple(d * L * 0.55 + e * w + V((0, 0, 0.17))), tuple(d * L * 0.82 - e * w * 0.6 + V((0, 0, 0.0))), tuple(d * L + V((0, 0, -0.42)))], [0.42, 0.34, 0.23, 0.16, 0.07]))
    CARD, RIDGES, TWIST, FACES = 0.66, 17, 0.8, 5200
    AFAR = tuple(range(len(CLUMPS)))
    BARK = dict(dark='#5a3a24', mid='#80563a', light='#c39058', grime='#22130c', moss=0.0, cracks=0.0, edge=0.75, tone=0.0, stretch=(3.2, 3.2, 0.4), grade=(2, 0.2, 9, '#e8b868', 0.0))
elif SNOW:
    LIMBS = [([(0, 0, -0.6), (0.05, 0, 0.5), (0.02, 0.05, 2), (0.04, 0, 5), (0, 0, 8.3)], [0.44, 0.3, 0.2, 0.09, 0.03])]
    CLUMPS, CARD, RIDGES, TWIST, FACES = [], 0.6, 15, 0.2, 240
    BARK = dict(dark='#41332f', mid='#5f4c45', light='#86716a', grime='#1b1413', moss=0.0, edge=0.5, tone=0.0, stretch=(4.5, 4.5, 0.5))
else:
    LIMBS = [
        ([(0, 0, -0.6), (0.08, 0, 0.4), (0.28, 0.06, 1.3), (0.02, -0.08, 2.2), (-0.1, 0, 2.9), (0.12, 0.08, 3.9), (-0.08, 0, 4.9), (0.2, 0, 6)], [0.48, 0.36, 0.3, 0.29, 0.26, 0.17, 0.11, 0.04]),
        ([(-0.05, 0, 2.5), (-0.8, -0.3, 3.15), (-1.55, -0.35, 3.6), (-2.4, -0.55, 4.6)], [0.2, 0.16, 0.12, 0.04]),
        ([(-0.05, 0, 2.7), (0.75, 0.25, 3.3), (1.55, 0.35, 3.6), (2.3, 0.6, 4.7)], [0.2, 0.15, 0.11, 0.04]),
        ([(-0.05, 0, 3), (0.15, -0.8, 3.45), (0.55, -1.6, 4.4)], [0.15, 0.11, 0.04]),
        ([(-0.05, 0, 3.1), (-0.35, 0.8, 3.6), (-0.6, 1.6, 4.7)], [0.15, 0.11, 0.04]),
        ([(-1.1, -0.33, 3.35), (-1.25, 0.05, 4.2), (-1.2, 0.3, 5.3)], [0.1, 0.07, 0.03]),
        ([(1.1, 0.3, 3.45), (1.3, -0.2, 4.3), (1.4, -0.5, 5.3)], [0.1, 0.07, 0.03]),
        ([(0.24, 0.05, 1.5), (0.62, -0.2, 1.75), (0.8, -0.2, 2.1)], [0.1, 0.06, 0.03]),
    ]
    CLUMPS = [
        ((-2.3, -0.5, 4.75), (1.35, 1.2, 0.92), 51), ((2.2, 0.6, 4.85), (1.4, 1.25, 0.95), 54), ((0.1, 0, 6.15), (1.75, 1.6, 1.12), 71), ((0.6, -1.65, 4.6), (1.25, 1.1, 0.8), 41),
        ((-0.6, 1.65, 4.95), (1.3, 1.15, 0.85), 44), ((-1.25, 0.3, 5.7), (1.2, 1.1, 0.8), 37), ((1.4, -0.5, 5.7), (1.2, 1.1, 0.8), 37),
    ]
    CARD, RIDGES, TWIST = 0.6, 13, 0.9
    BARK = dict(dark='#3d2a27', mid='#5f4540', light='#8a6b60', grime='#1a100f', moss=0.4, cracks=0.0, edge=0.5, tone=0.0, stretch=(4, 4, 0.45))
    if MAPLE:
        # The same bones turned about and spread wider, under a flatter crown.
        LIMBS = [([(-x * 1.12, y * 1.1, z * 0.96) for x, y, z in p], q) for p, q in LIMBS]
        CLUMPS = [((-x * 1.12, y * 1.1, z * 0.96), (sx * 1.08, sy * 1.08, sz * 0.86), n) for (x, y, z), (sx, sy, sz), n in CLUMPS]
        BARK.update(dark='#43352c', mid='#66534a', light='#94806f', grime='#1d1510')
    if GINKGO:
        # Taller and narrower, its boughs reaching up.
        LIMBS = [([(y * 0.8, x * 0.8, z * 1.16) for x, y, z in p], q) for p, q in LIMBS]
        CLUMPS = [((y * 0.8, x * 0.8, z * 1.16), (sx * 0.9, sy * 0.9, sz * 1.08), n) for (x, y, z), (sx, sy, sz), n in CLUMPS] + [((0.1, 0, 8.4), (0.95, 0.9, 0.9), 30)]
        BARK.update(dark='#4c4238', mid='#74675a', light='#a89882', grime='#211b16')


def bend(pts, rad, n):
    """A smooth path through the points: (place, direction, thickness, share of the way)."""
    pts = [V(p) for p in pts]
    out = []
    for i in range(n + 1):
        s = i / n * (len(pts) - 1)
        k = min(int(s), len(pts) - 2)
        t = s - k
        a, b, c, d = (pts[min(max(k + j, 0), len(pts) - 1)] for j in (-1, 0, 1, 2))
        p = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
        out.append([p, None, rad[k] + (rad[k + 1] - rad[k]) * t, i / n])
    for i, q in enumerate(out):
        q[1] = (out[min(i + 1, n)][0] - out[max(i - 1, 0)][0]).normalized()
    return out


def limb(bm, pts, rad, n, sides, rough):
    rings = []
    x = V((1, 0, 0))
    for p, d, r, t in bend(pts, rad, n):
        x = (x - d * x.dot(d)).normalized()
        y = d.cross(x)
        ring = []
        for k in range(sides):
            a = k / sides * math.tau
            q = r
            if rough and BAMBOO:
                # A raised ring at every joint.
                q *= 1 + 0.22 * max(0, 1 - abs((p.z / 0.72 + 0.5) % 1 - 0.5) * 0.72 / 0.035)
            elif rough:
                # Ropes of wood winding up the limb, broken up by lumps and, at the foot, flaring into roots.
                w = a + p.z * TWIST + noise.noise(p * 0.9) * 1.5
                w += 0.5 * noise.noise(V((math.cos(a) * 1.5, math.sin(a) * 1.5, p.z * 2.6)))
                q *= 1.06 - 0.24 * (1 - abs(math.sin(w * RIDGES / 2))) ** 2.2 * min(1, r / 0.12) + 0.2 * noise.noise((p + (x * math.cos(a) + y * math.sin(a)) * r) * 3.2)
                q += 0.03 * r * noise.noise(V((math.cos(a) * 9, math.sin(a) * 9, p.z * 14)))
            if pts[0][2] < 0 and not BAMBOO:
                foot = max(0, 1 - max(p.z + 0.1, 0) / 0.95)
                q *= 1 + foot ** 2 * (0.35 + 0.75 * max(0, math.cos(a * 5 + 0.7)) ** 2)
            ring.append(bm.verts.new(p + (x * math.cos(a) + y * math.sin(a)) * q))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])


def mesh(name, bm):
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o


def applied(o, kind, **k):
    m = o.modifiers.new('m', kind)
    for a, v in k.items():
        setattr(m, a, v)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    q = bpy.data.objects.new(o.name, me)
    scene.collection.objects.link(q)
    return q


# Trunk --------------------------------------------------------------------------------------------------
bm = bmesh.new()
for pts, rad in LIMBS:
    limb(bm, pts, rad, 110 * (len(pts) - 1) if BAMBOO else 26 * (len(pts) - 1), 20 if BAMBOO else 56, True)
raw = mesh('raw', bm)
if BAMBOO:
    # Canes are plain enough to build light from the start.
    fine = raw
    bm = bmesh.new()
    for pts, rad in LIMBS:
        limb(bm, pts, rad, 8, 5, False)
    trunk = mesh('trunk', bm)
else:
    fine = applied(raw, 'REMESH', mode='VOXEL', voxel_size=(0.035 if DRAFT else 0.022) * (1.5 if SUN else 1), use_smooth_shade=True)
    bpy.data.objects.remove(raw)
    trunk = applied(fine, 'DECIMATE', ratio=min(1, FACES / (2 * len(fine.data.polygons))))
bm = bmesh.new()
bm.from_mesh(trunk.data)
bmesh.ops.triangulate(bm, faces=bm.faces)
# Nothing below the ground is ever seen, nor the cut ends inside the leaves.
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < -0.5], context='FACES')
bm.to_mesh(trunk.data)
bm.free()
trunk.data.polygons.foreach_set('use_smooth', [True] * len(trunk.data.polygons))
say(f'trunk: {len(fine.data.polygons)} faces sculpted, {len(trunk.data.polygons)} kept')

# From afar: a few plain limbs, painted from the same sculpture.
bm = bmesh.new()
for i, (pts, rad) in enumerate([q for k, q in enumerate(LIMBS) if k < 3 or k % 2 and k < 21] if SUN else LIMBS[:3]):
    limb(bm, pts, [r * (1.6 if BAMBOO else 1.15) for r in rad], (9 if i < 2 else 4) if SUN else 4 if i == 0 else 2, 6 if SUN and i < 2 else 4 if i == 0 or SUN else 3, False)
bmesh.ops.triangulate(bm, faces=bm.faces)
twig = mesh('twig', bm)
twig.data.polygons.foreach_set('use_smooth', [True] * len(twig.data.polygons))

atlas = bpy.data.images.new(KIND, SIZE, SIZE, alpha=True)
fine.data.materials.append(paint(atlas, 'bark', **BARK, alone=True))


def pick(*obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[-1]


# Both trunks are painted into the top left, side by side.
for o, (u0, v0, du, dv) in ((trunk, (0, 0.25, 0.44, 0.75)), (twig, (0.445, 0.25, 0.05, 0.75))):
    pick(o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004, area_weight=0.2)
    bpy.ops.object.mode_set(mode='OBJECT')
    for q in o.data.uv_layers.active.data:
        q.uv = (u0 + 0.003 + q.uv[0] * (du - 0.006), v0 + 0.004 + q.uv[1] * (dv - 0.008))
    slot = bpy.data.materials.new('slot')
    if slot.node_tree is None:
        slot.use_nodes = True
    t = slot.node_tree.nodes.new('ShaderNodeTexImage')
    t.image = atlas
    slot.node_tree.nodes.active = t
    o.data.materials.clear()
    o.data.materials.append(slot)
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 4 if DRAFT else 20
for i, (o, reach) in enumerate(((trunk, 0.09), (twig, 0.3))):
    pick(fine, o)
    bpy.ops.object.bake(type='EMIT', margin=5, use_clear=i == 0, use_selected_to_active=True, cage_extrusion=reach, max_ray_distance=reach * 2.5)
say('bark painted')
bpy.data.objects.remove(fine)

# Foliage, modelled petal by petal and needle by needle, then photographed from above. --------------------
open_studio(0.45 if PINE else 0.62)


def facing(n, spin):
    n = n.normalized()
    return n.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Rotation(spin, 4, 'Z')


def flower(press, at, n, r, shade):
    m = Matrix.Translation(at) @ facing(n, rng.uniform(0, math.tau))
    heart, rim = blend('#e06a90', '#f08fae', shade), blend('#fbc9d7', '#fffafa', shade)
    for i in range(5):
        a = i * math.tau / 5
        q = m @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(-rng.uniform(0.12, 0.5), 4, 'Y')
        # Notched petal: narrow at the heart, broad and cupped towards the rim.
        rows = [(0.06, 0.05, 0), (0.4, 0.3, -0.03), (0.74, 0.4, 0.02), (0.98, 0.24, 0.09)]
        pts, cols = [], []
        for x, w, z in rows:
            for s in (-1, 0, 1):
                pts.append(q @ V(((x - (0.1 if s == 0 and x > 0.9 else 0)) * r, s * w * r, (z + abs(s) * 0.09) * r)))
                cols.append([p + (e - p) * min(1, x * 1.15) ** 0.8 for p, e in zip(heart, rim)])
        press.add(pts, [(j * 3 + s, j * 3 + 3 + s, j * 3 + 4 + s, j * 3 + 1 + s) for j in range(3) for s in (0, 1)], cols)
    for i in range(7):
        # Stamens, each with a grain of pollen.
        a = i * 0.9 + rng.random()
        e = m @ V((math.cos(a) * r * 0.32, math.sin(a) * r * 0.32, r * 0.3))
        s = r * 0.055
        press.add([e + V((-s, -s, 0)), e + V((s, -s, 0)), e + V((s, s, 0)), e + V((-s, s, 0))], [(0, 1, 2, 3)], [srgb('#ffd35c')] * 4)


def leaf(press, at, d, n, r, c):
    d, s = d.normalized(), d.cross(n).normalized()
    press.add([at, at + d * r * 0.5 + s * r * 0.2, at + d * r, at + d * r * 0.5 - s * r * 0.2, at + d * r * 0.5 - n * r * 0.06], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], [blend(c, '#2c3a18', 0.35)] + [srgb(c)] * 3 + [blend(c, '#2c3a18', 0.25)])


def stick(press, a, b, r):
    d = (b - a).normalized()
    s, u = d.cross(V((0, 0, 1))).normalized() * r, V((0, 0, r))
    press.add([a - s, a + u, a + s, b - s * 0.5, b + u * 0.5, b + s * 0.5], [(0, 1, 4, 3), (1, 2, 5, 4)], [srgb('#4c3330'), srgb('#80604f'), srgb('#4c3330')] * 2)


def tuft(press, at, d, r, shade, n=54):
    """Pine needles bursting from the end of a twig."""
    d = d.normalized()
    x = d.orthogonal().normalized()
    y = d.cross(x)
    for i in range(n):
        a, w = i * 2.39996, 0.25 + 1.15 * math.sqrt((i + 0.5) / n)
        e = (d * math.cos(w) + (x * math.cos(a) + y * math.sin(a)) * math.sin(w)).normalized()
        L = r * rng.uniform(0.75, 1.1)
        s = e.cross(V((0, 0, 1)) if abs(e.z) < 0.9 else V((1, 0, 0))).normalized() * r * 0.034
        k = min(1, max(0, shade + rng.uniform(-0.22, 0.22)))
        press.add([at - s, at + s, at + e * L * 0.7 + s * 0.8, at + e * L, at + e * L * 0.7 - s * 0.8], [(0, 1, 2, 3, 4)], [blend('#1f4a34', '#2f6a42', k)] * 2 + [blend('#3f7d48', '#7db05a', k), blend('#69a052', '#bcd878', k), blend('#3f7d48', '#7db05a', k)])
    press.add([at + V((math.cos(i * 1.257), math.sin(i * 1.257), 0)) * r * 0.075 + d * r * 0.1 for i in range(5)], [(0, 1, 2, 3, 4)], [srgb('#b98a56')] * 5)


def palm(press, at, n, r, shade):
    """A maple leaf: five pointed fingers, bright along the veins."""
    m = Matrix.Translation(at) @ facing(n, rng.uniform(0, math.tau))
    vein, mid, tip = blend('#d8402a', '#ff9a3c', shade ** 1.6), blend('#8c1420', '#cf3320', shade), blend('#b01e22', '#f2682c', shade ** 1.6)
    pts, cols = [m @ V((0, 0, 0))], [vein]
    for a, L in ((-2.1, 0.5), (-1.62, 0.3), (-1.08, 0.86), (-0.62, 0.42), (0, 1.0), (0.62, 0.42), (1.08, 0.86), (1.62, 0.3), (2.1, 0.5)):
        long = L > 0.45
        pts.append(m @ V((math.cos(a) * L * r, math.sin(a) * L * r, (-0.12 if long else 0.05) * r)))
        cols.append(tip if long else mid)
    press.add(pts, [(0, i, i + 1) for i in range(1, 9)], cols)
    s = r * 0.03
    press.add([m @ V((0, -s, 0)), m @ V((0, s, 0)), m @ V((-0.55 * r, s, -0.05 * r)), m @ V((-0.55 * r, -s, -0.05 * r))], [(0, 1, 2, 3)], [srgb('#8a2a1c')] * 4)


def fan(press, at, n, r, shade):
    """A ginkgo leaf: a fan on a stalk, split in the middle and frilled along its edge."""
    m = Matrix.Translation(at) @ facing(n, rng.uniform(0, math.tau))
    root, mid, rim = blend('#b9962a', '#d8b23a', shade), blend('#d99c1c', '#f6cf4a', shade), blend('#e6a81e', '#fff09a', shade)
    pts, cols = [m @ V((-0.35 * r, 0, 0))], [root]
    for k in range(11):
        a = (k - 5) * 0.225
        L = r * (0.98 + 0.07 * (k % 2)) * (0.72 if k == 5 else 1)
        for q, c in ((0.5, mid), (1.0, rim)):
            pts.append(m @ V((-0.35 * r + math.cos(a) * L * q, math.sin(a) * L * q, (0.1 * (k % 2) - 0.12 * abs(k - 5) / 5) * r * q)))
            cols.append(c)
    f = [(0, 1 + k * 2, 3 + k * 2) for k in range(10)] + [(1 + k * 2, 2 + k * 2, 4 + k * 2, 3 + k * 2) for k in range(10)]
    press.add(pts, f, cols)
    s = r * 0.035
    press.add([m @ V((-0.33 * r, -s, 0)), m @ V((-0.33 * r, s, 0)), m @ V((-r, s, -0.05 * r)), m @ V((-r, -s, -0.05 * r))], [(0, 1, 2, 3)], [srgb('#a8842a')] * 4)


def mulberry(press, at, n, r, shade):
    """A leaf of the sun tree: a toothed heart of beaten gold, bright along the veins."""
    m = Matrix.Translation(at) @ facing(n, rng.uniform(0, math.tau))
    vein, mid, rim = blend('#ffd76a', '#fff6c4', shade), blend('#b8741a', '#eeb23a', shade), blend('#d8912a', '#ffd968', shade)
    pts, cols = [m @ V((-0.5 * r, 0, 0)), m @ V((0.72 * r, 0, -0.06 * r))], [vein, rim]
    out = [(-0.72, 0.2), (-0.78, 0.44), (-0.5, 0.66), (-0.12, 0.62), (0.2, 0.46), (0.48, 0.26)]
    for s in (-1, 1):
        for i, (x, y) in enumerate(out):
            q = 1.06 if i % 2 else 0.95
            pts.append(m @ V((x * r * q, s * y * r * q, 0.09 * r)))
            cols.append(rim if i % 2 else mid)
    f = []
    for b in (2, 8):
        f += [(0, b + i, b + i + 1) for i in range(5)] + [(0, b + 5, 1)]
    press.add(pts, f, cols)
    s = r * 0.03
    press.add([m @ V((-0.5 * r, -s, 0.03 * r)), m @ V((-0.5 * r, s, 0.03 * r)), m @ V((0.66 * r, 0, 0.0))], [(0, 1, 2)], [vein] * 3)


def blade(press, at, d, L, shade):
    """A bamboo leaf: long, pointed and folded along its middle."""
    d = d.normalized()
    s = d.cross(V((0, 0, 1))).normalized() * L * 0.1
    up = V((0, 0, L * 0.05))
    dark, pale = blend('#3d7431', '#679a3c', shade), blend('#7eb046', '#c3dc78', shade)
    a, b, c = at + d * L * 0.3, at + d * L * 0.62 - up * 0.3, at + d * L - up * 1.5
    press.add([at, a + s - up, a + up * 0.4, b + s * 0.75 - up, b, c], [(0, 1, 2), (1, 3, 4, 2), (3, 5, 4)], [dark] * 5 + [pale])
    press.add([at, a - s - up, a + up * 0.4, b - s * 0.75 - up, b, c], [(0, 2, 1), (1, 2, 4, 3), (3, 4, 5)], [blend('#5d9240', '#8fbd52', shade)] * 2 + [pale] * 4)


def fir(press, a, b, r, shade):
    """A flat fir twig, needles standing off both sides."""
    stick(press, a, b, 0.006)
    d = (b - a).normalized()
    s = d.cross(V((0, 0, 1))).normalized()
    n = max(6, round((b - a).length / 0.011))
    for i in range(n):
        t = i / n
        for q in (-1, 1):
            e = (d * rng.uniform(0.55, 0.9) + s * q + V((0, 0, rng.uniform(-0.3, 0.3)))).normalized()
            L = r * (1 - 0.45 * t) * rng.uniform(0.8, 1.1)
            k = min(1, max(0, shade + rng.uniform(-0.25, 0.25)))
            p, w = a + (b - a) * t, d * 0.0042
            press.add([p - w, p + w, p + e * L + w * 0.3, p + e * L - w * 0.3], [(0, 1, 2, 3)], [blend('#17413c', '#28594e', k)] * 2 + [blend('#3c7463', '#7fae93', k)] * 2)
    press.add([b, b + d * r * 0.8 + s * 0.006, b + d * r * 0.8 - s * 0.006], [(0, 1, 2)], [blend('#3c7463', '#7fae93', shade)] * 3)


def snow(press, at, r, long=1.0, d=V((0, 1, 0))):
    """Snow caught on a bough: a few soft heaps of different sizes run together."""
    s = d.cross(V((0, 0, 1))).normalized()
    for i in range(5):
        t = (i - 2) / 2
        q = r * (0.72 - 0.3 * abs(t)) * rng.uniform(0.7, 1.15)
        heap(press, at + d * t * r * long * 0.85 + s * rng.uniform(-0.35, 0.35) * r + V((0, 0, rng.uniform(-0.01, 0.01))), q, rng.uniform(1.0, 1.4), d)


def heap(press, at, r, long, d):
    s = d.cross(V((0, 0, 1))).normalized()
    pts, cols = [at + V((0, 0, r * 0.55))], [srgb('#ffffff')]
    for k, (q, z) in enumerate(((0.6, 0.4), (1.0, 0.0))):
        for i in range(12):
            a = i * math.tau / 12
            w = q * r * (1 + 0.55 * noise.noise(at * 23 + V((math.cos(a), math.sin(a), 0)) * 1.9))
            pts.append(at + d * math.cos(a) * w * long + s * math.sin(a) * w + V((0, 0, z * r)))
            cols.append(srgb(('#fbfdff', '#bcd3e6')[k]))
    press.add(pts, [(0, 1 + i, 1 + (i + 1) % 12) for i in range(12)] + [(1 + i, 13 + i, 13 + (i + 1) % 12, 1 + (i + 1) % 12) for i in range(12)], cols)


def spray_bamboo(which):
    p = Press()
    if which == 0:
        for i in range(74):
            a = i * 2.39996
            q = 0.28 * math.sqrt((i + 0.5) / 74)
            at = V((math.cos(a) * q, math.sin(a) * q, 0.1 - q * 0.3 + rng.uniform(-0.03, 0.03)))
            b = a + rng.uniform(-0.7, 0.7) + (rng.uniform(-2, 2) if i < 22 else 0)
            blade(p, at, V((math.cos(b), math.sin(b), -0.2)), rng.uniform(0.17, 0.225), rng.random())
        return p.shoot(SIZE // 2)
    main = [V((0, -0.5, 0)), V((0.03, -0.2, 0)), V((-0.01, 0.08, 0)), V((0.02, 0.26, 0))]
    for a, b in zip(main, main[1:]):
        stick(p, a, b, 0.008)
    for y, x, s in ((-0.3, 0.2, -0.18), (-0.24, -0.2, -0.1), (-0.12, 0.27, 0.02), (-0.06, -0.27, 0.08), (0.05, 0.2, 0.17), (0.1, -0.18, 0.22), (0.2, 0.02, 0.27), (-0.1, 0.02, 0.02), (0, 0.08, 0.1), (-0.05, -0.09, 0.02)):
        e = V((x, s, 0.02))
        stick(p, V((0.01, y, 0)), e, 0.005)
        for i in range(6):
            turn = (i - 2.5) * 0.42 + rng.uniform(-0.15, 0.15)
            d = Matrix.Rotation(turn, 3, 'Z') @ V((x * 0.9, 0.24, -0.05))
            blade(p, e + V((0, 0, rng.uniform(-0.02, 0.04))), d, rng.uniform(0.17, 0.215), rng.random())
    return p.shoot(SIZE // 2)


def spray_snow(which):
    p = Press()
    if which == 0:
        for i in range(9):
            a = i * math.tau / 9 + rng.uniform(-0.12, 0.12)
            d = V((math.cos(a), math.sin(a), -0.15))
            fir(p, d * 0.03, d * rng.uniform(0.34, 0.41), 0.085, rng.random())
            if i % 2:
                snow(p, d * rng.uniform(0.2, 0.28) + V((0, 0, 0.05)), 0.05, 1.7, V((math.cos(a), math.sin(a), 0)))
        snow(p, V((0, 0, 0.05)), 0.13)
        return p.shoot(SIZE // 2)
    fir(p, V((0, -0.5, 0)), V((0, 0.4, 0)), 0.1, 0.4)
    for i in range(16):
        t = i / 15
        q = 1 if i % 2 else -1
        y = -0.4 + 0.72 * t
        L = 0.4 * (1 - 0.72 * t) * min(1, 0.62 + t * 2)
        d = V((q * 0.9, 0.62, -0.08)).normalized()
        a, b = V((0, y, 0)), V((0, y, 0)) + d * L
        fir(p, a, b, 0.085 * (1 - 0.3 * t), rng.random())
        if i % 2 == 0:
            snow(p, a + (b - a) * rng.uniform(0.35, 0.6) + V((0, 0, 0.05)), L * 0.12 + 0.012, 2.2, V((d.x, d.y, 0)).normalized())
    for y, r in ((-0.3, 0.035), (-0.1, 0.05), (0.09, 0.04), (0.25, 0.032)):
        snow(p, V((rng.uniform(-0.02, 0.02), y, 0.06)), r, 1.7)
    return p.shoot(SIZE // 2)


def spray(which):
    """0 is a round cluster seen from above, 1 a twig reaching up from the middle of the lower edge."""
    if BAMBOO or SNOW:
        return (spray_bamboo if BAMBOO else spray_snow)(which)
    p = Press()
    bloom, grow = (palm, 1.42) if MAPLE else (fan, 1.3) if GINKGO else (mulberry, 1.3) if SUN else (flower, 1)
    leafy_ = MAPLE or GINKGO or SUN
    if which == 0:
        n = 13 if PINE else 64 if leafy_ else 34
        for i in range(n):
            q = math.sqrt((i + 0.4) / n)
            a = i * 2.39996 + rng.uniform(-0.25, 0.25)
            at = V((math.cos(a), math.sin(a), 0)) * q * (0.29 if PINE else 0.375) + V((0, 0, 0.12 * (1 - q * q)))
            if PINE:
                tuft(p, at, V((at.x * 1.6, at.y * 1.6, 0.55)), 0.19, 0.35 + 0.65 * rng.random())
            else:
                bloom(p, at + V((0, 0, rng.uniform(-0.03, 0.03))), V((at.x * 1.5 + rng.uniform(-0.3, 0.3), at.y * 1.5 + rng.uniform(-0.3, 0.3), 1)), rng.uniform(0.075, 0.105) * grow * (0.88 if leafy_ else 1), rng.random())
        if not PINE and not leafy_:
            for i in range(7):
                a = i * 0.9 + rng.uniform(-0.2, 0.2)
                d = V((math.cos(a), math.sin(a), 0.1))
                leaf(p, d * 0.33 - V((0, 0, 0.06)), d, V((0, 0, 1)), 0.13, rng.choice(('#8f9a48', '#a8743f', '#9fae55')))
    else:
        main = [V((0, -0.5, 0)), V((0.04, -0.25, 0)), V((-0.02, 0, 0)), V((0.03, 0.26, 0))]
        for a, b in zip(main, main[1:]):
            stick(p, a, b, 0.013)
        for y, x, s in ((-0.22, 0.26, -0.02), (-0.16, -0.27, 0.05), (-0.02, 0.3, 0.17), (0.04, -0.27, 0.24), (0.2, 0.17, 0.35), (0.26, -0.11, 0.38), (0.26, 0.03, 0.42), (0.0, 0.0, 0.1), (0.05, 0.1, 0.24), (0.05, -0.1, 0.12)):
            e = V((x, s, 0.03))
            stick(p, V((0.01, y, 0)), e, 0.008)
            if PINE:
                tuft(p, e * 0.86, V((x, s + 0.18, 0.2)), 0.17, rng.random())
            else:
                for _ in range(4):
                    bloom(p, e * 0.92 + V((rng.uniform(-0.09, 0.09), rng.uniform(-0.08, 0.06), rng.uniform(0, 0.05))), V((x * 2 + rng.uniform(-0.6, 0.6), rng.uniform(-0.2, 0.8), 1)), rng.uniform(0.065, 0.09) * grow, rng.random())
                if not leafy_:
                    leaf(p, e * 0.8, V((x + rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.3), 0)), V((0, 0, 1)), 0.12, rng.choice(('#8f9a48', '#a8743f')))
    return p.shoot(SIZE // 2)


def dense():
    """Solid foliage with no gaps, for the hearts of the clumps."""
    p = Press()
    if SNOW:
        for i in range(70):
            at = V((rng.uniform(-0.55, 0.55), rng.uniform(-0.55, 0.55), rng.uniform(-0.12, 0)))
            a = rng.uniform(-2.6, -0.5)
            fir(p, at, at + V((math.cos(a), math.sin(a), 0)) * 0.3, 0.09, rng.random() * 0.6)
            if i % 5 < 2:
                snow(p, at + V((0, 0, 0.08)), rng.uniform(0.04, 0.075), 1.6, V((math.cos(a), math.sin(a), 0)))
        return p.shoot(SIZE // 4, '#1b403a')
    for i in range(130 if PINE else 520):
        at = V((rng.uniform(-0.55, 0.55), rng.uniform(-0.55, 0.55), rng.uniform(-0.12, 0)))
        if PINE:
            tuft(p, at, V((rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6), 0.7)), 0.15, rng.random() * 0.6, 40)
        else:
            (palm if MAPLE else fan if GINKGO else mulberry if SUN else flower)(p, at, V((rng.uniform(-0.7, 0.7), rng.uniform(-0.7, 0.7), 1)), rng.uniform(0.06, 0.08) * (1.4 if MAPLE or GINKGO or SUN else 1), rng.random() * 0.7)
    return p.shoot(SIZE // 4, '#1f4230' if PINE else '#8f1f1e' if MAPLE else '#a8781c' if GINKGO else '#8a5418' if SUN else '#eba3ba')


page = np.array(atlas.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)
page[..., 3] = 1
H, Q = SIZE // 2, SIZE // 4
page[H:, H:] = bleed(spray(0))
page[:H, H:] = bleed(spray(1))
if not BAMBOO:
    page[:Q, :Q] = page[:Q, Q:H] = dense()
page[..., 3][:, :H] = 1
atlas.pixels.foreach_set(page.ravel())
atlas.update()
say('foliage printed')


# Canopy ------------------------------------------------------------------------------------------------
def canopy(o, clumps, share, size, hearts):
    """Adds the clumps to a trunk. Cards borrow the roundness of their clump, so light falls softly across it."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    uv = bm.loops.layers.uv.active
    normals = {}
    for (c, s, n) in clumps:
        c, s = V(c), V(s)
        core = bmesh.new()
        bmesh.ops.create_icosphere(core, subdivisions=hearts, radius=1)
        base = {}
        if BAMBOO:
            # Bamboo is airy all through, with no heart.
            core.clear()
        for v in core.verts:
            d = v.co.normalized()
            lump = 0.8 + 0.22 * noise.noise(d * 1.7 + c)
            q = bm.verts.new(c + V((d.x * s.x, d.y * s.y, d.z * s.z)) * lump * (1.0 if hearts != 1 else 0.56 if MAPLE or GINKGO or SUN else 0.78))
            normals[q] = d
            base[v] = q
        for f in core.faces:
            g = bm.faces.new([base[v] for v in f.verts])
            # Seen along whichever axis the face looks down, so the print is never smeared.
            ax = max(range(3), key=lambda i: abs(f.normal[i]))
            for l, v in zip(g.loops, f.verts):
                l[uv].uv = [0.125 + 0.115 * v.co.normalized()[i] for i in range(3) if i != ax]
        core.free()
        n = max(4, round(n * share))
        for i in range(n):
            z = 1 - 2 * (i + 0.5) / n
            # Most sit on top, but some hang below for whoever looks up.
            z = 0.1 + z * 0.9 if PINE else z
            a = i * 2.39996 + c.x * 3
            r = math.sqrt(max(0, 1 - z * z))
            d = V((math.cos(a) * r, math.sin(a) * r, z)).normalized()
            at = c + V((d.x * s.x, d.y * s.y, d.z * s.z)) * rng.uniform(0.84, 1.0)
            k = size * rng.uniform(0.85, 1.25)
            # Round the rim twigs reach outward; elsewhere clusters lie on the surface, loosely tilted.
            rim = abs(z) < (0.5 if PINE else 0.45) and i % 2 == 0
            if BAMBOO and i % 4:
                # Twigs spring from the joint and nod outwards.
                w = V((d.x, d.y, 0)).normalized() + V((0, 0, rng.uniform(-0.55, 0.3)))
                w.normalize()
                u = w.cross(V((rng.uniform(-0.7, 0.7), rng.uniform(-0.7, 0.7), 1))).normalized()
                at = c + w * k * 0.95
                rim = True
            elif rim:
                w = V((d.x, d.y, 0.25 + rng.uniform(-0.2, 0.35))).normalized()
                u = w.cross(V((rng.uniform(-0.5, 0.5), rng.uniform(-0.5, 0.5), 1))).normalized()
                at = at - w * k * 0.25
            else:
                lean = (d if not PINE else V((d.x * 0.6, d.y * 0.6, max(d.z, 0.55) if d.z > -0.3 else d.z))) + V([rng.uniform(-0.35, 0.35) for _ in range(3)])
                u = lean.cross(V((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))).normalized()
                w = lean.normalized().cross(u).normalized()
            vs = []
            for e, f in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                q = bm.verts.new(at + (u * e + w * f) * k)
                normals[q] = (d + (u * e + w * f) * 0.25).normalized()
                vs.append(q)
            face = bm.faces.new(vs)
            flip = rng.random() < 0.5
            for l, (e, f) in zip(face.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
                e = 1 - e if flip else e
                l[uv].uv = (0.502 + 0.496 * e, (0.002 if rim else 0.502) + 0.496 * f)
    return dress(o, bm, normals)


def dress(o, bm, normals):
    """Hands the finished shape back to the trunk's object, foliage keeping the normals given for it."""
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.verts.index_update()
    own = {v.index: n for v, n in normals.items()}
    bm.to_mesh(o.data)
    bm.free()
    me = o.data
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    now = [n.vector.copy() for n in me.corner_normals]
    me.normals_split_custom_set([own.get(l.vertex_index, now[i]) for i, l in enumerate(me.loops)])
    me.materials.clear()
    me.materials.append(leafy)
    return len(me.polygons)


def boughs(o, tiers, cones, sides, rows):
    """A fir: whorls of drooping boughs round a stack of dark cones, with a spire on top."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    uv = bm.loops.layers.uv.active
    normals = {}

    def face(vs, uvs):
        f = bm.faces.new(vs)
        for l, q in zip(f.loops, uvs):
            l[uv].uv = q
        f.normal_update()
        # Snow lies on the side that looks up: the game shows bare needles on the other.
        if f.normal.dot(sum((normals[v] for v in vs), V())) < 0:
            f.normal_flip()

    for z, rad, h in cones:
        ring = []
        for k in range(sides * 2):
            a = k / sides * math.pi
            q = rad * (1 if k % 2 else 0.74)
            v = bm.verts.new((math.cos(a) * q, math.sin(a) * q, z - (0.16 if k % 2 else 0) * rad))
            normals[v] = V((math.cos(a), math.sin(a), 0.7)).normalized()
            ring.append(v)
        top = bm.verts.new((0, 0, z + h))
        normals[top] = V((0, 0, 1))
        for k in range(sides * 2):
            face([ring[k], ring[(k + 1) % len(ring)], top], [(0.01 if k % 2 else 0.13, 0.01), (0.13 if k % 2 else 0.24, 0.01), (0.125, 0.24)])
    for i, (z, rad, n) in enumerate(tiers):
        for j in range(n):
            a = j / n * math.tau + i * 1.1 + rng.uniform(-0.1, 0.1)
            out, side = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
            L = rad * rng.uniform(0.9, 1.12)
            drop, tilt = rng.uniform(0.3, 0.46), rng.uniform(-0.22, 0.22)
            row = []
            for t in rows:
                p = V((0, 0, z)) + out * (0.06 + L * t) + V((0, 0, L * (-drop * t + 0.2 * t ** 3)))
                pair = []
                for e in (-1, 1):
                    # Each bough sags to its sides like a roof.
                    v = bm.verts.new(p + side * e * L * 0.47 + V((0, 0, L * (tilt * e * 0.5 - 0.1))))
                    normals[v] = (out * 0.7 + V((0, 0, 0.75)) + side * e * 0.3).normalized()
                    pair.append(v)
                row.append(pair)
            for (t0, r0), (t1, r1) in zip(zip(rows, row), zip(rows[1:], row[1:])):
                v0, v1 = 0.002 + 0.496 * t0, 0.002 + 0.496 * t1
                face([r0[0], r0[1], r1[1], r1[0]], [(0.502, v0), (0.998, v0), (0.998, v1), (0.502, v1)])
    crown = tiers[-1][0]
    for a in (0.3, 0.3 + Q90):
        s = V((math.cos(a), math.sin(a), 0)) * 0.42
        vs = [bm.verts.new(V((0, 0, crown + z)) + s * e) for z, e in ((-0.1, -1), (-0.1, 1), (1.15, 1), (1.15, -1))]
        for v in vs:
            normals[v] = (V((v.co.x, v.co.y, 0)) + V((0, 0, 0.6))).normalized()
        face(vs, [(0.502, 0.002), (0.998, 0.002), (0.998, 0.498), (0.502, 0.498)])
    return dress(o, bm, normals)


leafy = final_material(KIND, atlas)
if BAMBOO:
    for i, (pts, rad) in enumerate(LIMBS):
        path = bend(pts, rad, 40)
        for t in (0.4, 0.52, 0.64, 0.75, 0.86, 0.96):
            CLUMPS.append((tuple(path[round(t * 40)][0]), (0.42, 0.42, 0.3), 9 if t < 0.8 else 7))
    AFAR = [i * 6 + j for i in range(3) for j in (1, 3, 5)]
if SNOW:
    N = 15
    whorl = [(1.7 + i * 0.44, 2.6 * (1 - i / 17) ** 0.95, round(11 - i * 0.42)) for i in range(N)]
    near = boughs(trunk, whorl, [(z - rad * 0.25, rad * 0.5, 2.6) for z, rad, _ in whorl[::3]], 7, (0, 0.5, 1))
    far = boughs(twig, [(z, rad * 1.1, 5) for z, rad, _ in whorl[1::4]], [(z - rad * 0.3, rad * 0.84, 3.0) for z, rad, _ in whorl[::4]], 4, (0, 1))
else:
    near = canopy(trunk, CLUMPS, 1, CARD * 0.62, 1)
    # Afar, one plump heart and a few large cards for each of the main clumps.
    big = [CLUMPS[i] for i in AFAR]
    far = canopy(twig, [(c, tuple(q * 1.12 for q in s), n) for c, s, n in big], 0.14, CARD * 1.15, 0)
trunk.name, twig.name = KIND, KIND + '_far'
pick(trunk, twig)
atlas.pack()
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=82, export_animations=False)
zs = [v.co.z for v in trunk.data.vertices]
if SUN:
    print('ART SUNS ' + ' '.join('%.2f,%.2f,%.2f' % (x, z, -y) for x, y, z in SUNS), flush=True)
say(f'saved: {near} triangles near, {far} afar, bottom {min(zs):.2f}, top {max(zs):.2f}')
