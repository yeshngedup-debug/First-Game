"""Sculpts the rock of the palace isle: a mountain hanging in the sky, with caves of spirit crystal in its belly.

    blender -b --factory-startup --python art/skyisle.py -- src/assets/skyisle.glb

It carries no picture, like the rocks of art/crags.py: the game wraps it in the cliff from art/rockface.py. Metres, the
middle of the isle at the height of the front court. The rim follows art/skyplan.py; what grows on top is laid by the game.
"""
import json
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, say, squeeze
from skyplan import R, edge, ground

OUT = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
V = Vector
Z = V((0, 0, 1))
rng = random.Random(11)
keep = []


def split(p, tall=1.0, seed=0.0):
    """How far a point is pushed out by the way rock breaks: flat-faced blocks taller than wide, with joints between."""
    q = V((p.x, p.y, p.z / tall)) + V((seed, seed * 0.7, 0))
    q += V((noise.noise(q * 0.9), noise.noise(q * 0.9 + V((9, 0, 0))), noise.noise(q * 0.9 + V((0, 9, 0))))) * 0.35
    d, pts = noise.voronoi(q, distance_metric='DISTANCE', exponent=2.5)
    return noise.cell(pts[0] * 7.3) * 0.5 + 0.5 * min(1.0, (d[1] - d[0]) / 0.09)


# Roots of stone that hang from the isle: place, depth, girth. The deepest lies under the tower.
ROOTS = [(-10, 60, 104, 40), (52, -8, 74, 30), (-64, 6, 70, 28), (8, -58, 86, 32), (92, 62, 42, 22), (-104, 72, 40, 20), (-98, -62, 52, 23), (84, -84, 48, 22), (4, -128, 40, 19), (-30, 138, 44, 20), (58, 122, 42, 18), (122, 6, 34, 16), (-134, 4, 32, 16), (-60, -122, 32, 16), (30, 24, 92, 20), (-38, 34, 66, 17), (34, 84, 58, 17), (-60, 92, 46, 16), (-20, -96, 40, 15), (108, -34, 36, 14), (-34, -22, 78, 18)]
M, steps = (200, 90) if DRAFT else (440, 210)
bm = bmesh.new()
rings = []
for i in range(steps + 1):
    t = i / steps
    ring = []
    for k in range(M):
        a = k / M * math.tau
        d = V((math.cos(a), math.sin(a), 0))
        e = edge(-a)
        rim = ground(d.x * e, -d.y * e)
        if t < 0.045:
            q = t / 0.045
            p = d * e * (0.985 + 0.012 * math.sin(q * math.pi)) + Z * (rim + 0.4 - 3.5 * q)
        else:
            # A cliff all round below the turf, deepest at the back where the isle stands highest, then in under it.
            q = (t - 0.045) / 0.955
            cliff = min(1, q / 0.2)
            r = e * (1 - max(0, (q - 0.2) / 0.8) ** 0.82) * (1 - 0.07 * cliff)
            x, y = d.x * r, d.y * r
            bulk = 34 * (1 - (r / e) ** 2.6) ** 0.7
            hang = max(h * math.exp(-((x - px) ** 2 + (y - py) ** 2) / (w * w)) for px, py, h, w in ROOTS)
            low = rim * (r / e) ** 2 + 18 * (1 - (r / e) ** 2)
            p = V((x, y, low - 3 - (22 + 0.34 * max(0, rim)) * cliff - bulk - hang * min(1, max(0, q - 0.14) * 4)))
            o = V((d.x, d.y, -0.45)).normalized()
            k0 = min(1, q * 9) * min(1, r / 26)
            p += o * k0 * (17 * (split(p * 0.026, 3.6, 1.0) - 0.62) + 9 * (split(p * 0.066, 3.0, 4.0) - 0.55) + 3.4 * (split(p * 0.17, 2.0, 7.0) - 0.5) + 3 * noise.noise(V((p.x * 0.05, p.y * 0.05, p.z * 0.012))))
            # Beds of harder stone stand out as ledges.
            p += V((d.x, d.y, 0)) * k0 * cliff * 2.2 * max(0, math.sin(p.z * 0.33 + 2.5 * noise.noise(p * 0.02))) ** 3
        ring.append(bm.verts.new(p))
    rings.append(ring)
for a, b in zip(rings, rings[1:]):
    for k in range(M):
        bm.faces.new((a[k], a[(k + 1) % M], b[(k + 1) % M], b[k]))


def finish(name, bm, faces, afar, reach, sharp=48):
    """Thins the sculpture, then writes into each point how sheltered (red) and how worn (green) it is."""
    fine = bpy.data.meshes.new('fine')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=reach * 0.02)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=reach * 0.004)
    bm.normal_update()
    mid = sum((v.co for v in bm.verts), V()) / len(bm.verts)
    if sum((f.calc_center_median() - mid).dot(f.normal) * f.calc_area() for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(fine)
    bm.free()
    o = bpy.data.objects.new('fine', fine)
    bpy.context.scene.collection.objects.link(o)
    tree = BVHTree.FromPolygons([v.co for v in fine.vertices], [p.vertices for p in fine.polygons])
    rays = []
    for i in range(36):
        z = 1 - (i + 0.5) / 36
        a = i * 2.39996
        rays.append(V((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z)))
    for tail, n in (('', faces), ('_far', afar)):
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
            ink.data[v.index].color = (0.25 + 0.75 * open_ ** 0.8, max(0, min(1, 0.35 + ridge * 1.6)), 0.0, 1)
        q = bpy.data.objects.new(name + tail, me)
        me.name = name + tail
        q['of'] = name + tail
        bpy.context.scene.collection.objects.link(q)
        keep.append(q)
    bpy.data.objects.remove(o)
    say(f'{name}: {len(fine.polygons)} faces sculpted, {len(keep[-2].data.polygons)} and {len(keep[-1].data.polygons)} kept')
    return tree


tree = finish('skyisle', bm, 26000, 3600, 9.0)

# Spirit crystals break out of the belly in clusters, lit from within day and night.
bm = bmesh.new()
glow = bm.loops.layers.float_color.new('Color')
tones = [[((c / 255 + 0.055) / 1.055) ** 2.4 for c in q] + [1] for q in ((127, 232, 255), (150, 255, 226), (170, 200, 255))]
placed = 0
for n in range(400):
    if placed >= (14 if DRAFT else 34):
        break
    a, r = rng.random() * math.tau, R * 0.8 * math.sqrt(rng.random())
    hit, no, *_ = tree.ray_cast(V((math.cos(a) * r, math.sin(a) * r, -260)), Z)
    if hit is None or no.z > -0.2:
        continue
    placed += 1
    tone = tones[placed % 3]
    for k in range(rng.randint(5, 9)):
        d = (no * (0.7 if no.z < 0 else -0.7) + V((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 0.3))) * 0.55).normalized()
        long, wide = rng.uniform(4, 13) * (1 if k else 1.4), rng.uniform(0.7, 1.6)
        foot = hit + V((rng.uniform(-3, 3), rng.uniform(-3, 3), 0))
        side = d.orthogonal().normalized()
        up = d.cross(side)
        ring = [[bm.verts.new(foot + d * (long * h) + (side * math.cos(q * math.tau / 6) + up * math.sin(q * math.tau / 6)) * wide * w) for q in range(6)] for h, w in ((-0.15, 0.75), (0.72, 1.0))]
        tip = bm.verts.new(foot + d * long)
        for q in range(6):
            faces = [bm.faces.new((ring[0][q], ring[0][(q + 1) % 6], ring[1][(q + 1) % 6], ring[1][q])), bm.faces.new((ring[1][q], ring[1][(q + 1) % 6], tip))]
            for f in faces:
                b = 0.55 + 0.45 * rng.random()
                for c in f.loops:
                    c[glow] = [v * b for v in tone[:3]] + [1]
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new('skyisle_lit')
bm.to_mesh(me)
o = bpy.data.objects.new('skyisle_lit', me)
o['of'] = 'skyisle_lit'
bpy.context.scene.collection.objects.link(o)
keep.append(o)
say(f'{placed} clusters of crystal, {len(me.polygons)} faces')
bpy.ops.object.select_all(action='DESELECT')
for o in keep:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_animations=False, export_extras=True, export_vertex_color='ACTIVE')
squeeze(OUT)
say(f'saved {os.path.getsize(OUT) // 1024} KB')
