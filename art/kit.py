"""Shared sculpting and painting tools for the models in this folder. Runs inside Blender."""
import math
import os
import time

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

# DRAFT=1 paints a small, grainy version in a few seconds, for checking shapes.
DRAFT = bool(os.environ.get('DRAFT'))
T0 = time.time()


def say(what):
    print(f'ART {time.time() - T0:5.1f}s {what}', flush=True)


# Shapes -----------------------------------------------------------------------
PARTS = {}


def put(kind, bm, m=None, tidy=True):
    """Adds a finished piece to everything made of the same material. `tidy` turns its faces outward."""
    if m:
        bm.transform(m)
        if m.determinant() < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.normal_update()
    if tidy:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('t')
    bm.to_mesh(me)
    bm.free()
    PARTS.setdefault(kind, bmesh.new()).from_mesh(me)
    bpy.data.meshes.remove(me)


def chamfer(bm, w, edges=None, seg=1):
    bmesh.ops.bevel(bm, geom=list(edges or bm.edges), offset=w, segments=seg, profile=0.6, affect='EDGES', clamp_overlap=True)


def box(kind, c, size, top=(1, 1), w=0.02, m=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = top if v.co.z > 0 else (1, 1)
        v.co = Vector((v.co.x * size[0] * k[0], v.co.y * size[1] * k[1], v.co.z * size[2]))
    if w:
        chamfer(bm, w)
    bm.transform(Matrix.Translation(c))
    put(kind, bm, m)


def tube(kind, pts, rad, sides=6, flat=1.0, m=None, up=Vector((0, 1, 0))):
    """A bar swept along a path. `rad` gives its thickness at each point; `flat` squashes it along `up` (one, or one per point)."""
    bm = bmesh.new()
    if not isinstance(up, list) and abs((pts[-1] - pts[0]).normalized().dot(up)) > 0.98:
        # Straight along `up` a bar would have no width at all.
        up = Vector((0, 0, 1)) if abs(up.z) < 0.5 else Vector((1, 0, 0))
    ups = up if isinstance(up, list) else [up] * len(pts)
    rings = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        s = d.cross(ups[i]).normalized()
        rings.append([bm.verts.new(p + s * math.cos(k * math.tau / sides) * rad[i] + ups[i] * math.sin(k * math.tau / sides) * rad[i] * flat) for k in range(sides)])
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1][::-1])
    put(kind, bm, m)


def ball(kind, c, r, s=(1, 1, 1), n=1, m=None):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=n, radius=r)
    put(kind, bm, (m or Matrix()) @ Matrix.Translation(c) @ Matrix.Diagonal((*s, 1)))


# Paint ------------------------------------------------------------------------
def srgb(h):
    return [((int(h[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (1, 3, 5)] + [1]


def paint(image, name, dark, mid, light, grime, moss=0.0, cracks=0.0, edge=0.6, tone=0.3, stretch=None, bands=None, grade=None, alone=False, deep=0.32):
    """Hand-painted look: broad colour patches, dark hollows, light worn edges, cracks and moss.

    `stretch` scales the patches per axis, for wood grain. `bands` is (axis, how many a metre), for rows of tiles.
    `grade` is (axis, from, to, colour, strength): a tint that fades out between two heights. Axis 3 is the way out from the middle. Several
    may be given, one laid over the other. A sixth number says how far, in metres, such rings stray from a circle.
    With `alone` only the shape itself casts hollows, not what stands around it. `deep` is how wide a hollow still darkens.
    """
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    L = nt.links.new

    def node(kind, **k):
        n = nt.nodes.new(kind)
        for a, v in k.items():
            setattr(n, a, v)
        return n

    def feed(sock, v):
        if hasattr(v, 'links'):
            L(v, sock)
        else:
            sock.default_value = v

    def mix(f, a, b, mode='MIX'):
        n = node('ShaderNodeMix', data_type='RGBA', blend_type=mode)
        for i, v in ((0, f), (6, a), (7, b)):
            feed(n.inputs[i], v)
        return n.outputs[2]

    def ramp(v, a, b, lo=0.0, hi=1.0):
        n = node('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
        for i, q in enumerate((v, a, b, lo, hi)):
            feed(n.inputs[i], q)
        return n.outputs[0]

    def mul(a, b):
        n = node('ShaderNodeMath', operation='MULTIPLY')
        feed(n.inputs[0], a)
        feed(n.inputs[1], b)
        return n.outputs[0]

    geo = node('ShaderNodeNewGeometry')

    where = geo.outputs['Position']
    if stretch:
        n = node('ShaderNodeVectorMath', operation='MULTIPLY')
        L(where, n.inputs[0])
        n.inputs[1].default_value = stretch
        where = n.outputs[0]

    def noise(scale, detail=3.0, warp=0.0):
        n = node('ShaderNodeTexNoise')
        L(where, n.inputs['Vector'])
        n.inputs['Scale'].default_value = scale
        n.inputs['Detail'].default_value = detail
        n.inputs['Distortion'].default_value = warp
        return n.outputs[0]

    def ao(dist, inside=False):
        n = node('ShaderNodeAmbientOcclusion', samples=2, inside=inside, only_local=alone)
        n.inputs['Distance'].default_value = dist
        return n.outputs['AO']

    c = mix(ramp(noise(2.6, 4, 0.6), 0.36, 0.64), srgb(dark), srgb(mid))
    c = mix(mul(ramp(noise(7.5, 3, 0.8), 0.5, 0.66), 0.55), c, srgb(light))
    # Each block has its own tone.
    c = mix(1.0, c, mix(geo.outputs['Random Per Island'], [1 - tone] * 3 + [1], [1 + tone * 0.4] * 3 + [1]), 'MULTIPLY')
    if bands:
        xyz = node('ShaderNodeSeparateXYZ')
        L(geo.outputs['Position'], xyz.inputs[0])
        n = node('ShaderNodeMath', operation='FRACT')
        L(mul(xyz.outputs[bands[0]], bands[1]), n.inputs[0])
        c = mix(mul(ramp(n.outputs[0], 0.0, 0.5, 1, 0), 0.5), c, srgb(light))
        c = mix(mul(ramp(n.outputs[0], 0.8, 0.97), 0.85), c, srgb(grime))
    for g in grade if isinstance(grade, list) else [grade] if grade else []:
        xyz = node('ShaderNodeSeparateXYZ')
        L(geo.outputs['Position'], xyz.inputs[0])
        if g[0] == 3:
            # While they are painted the shapes stand 400 metres apart along x.
            w = node('ShaderNodeMath', operation='WRAP')
            for i, q in enumerate((xyz.outputs[0], 200.0, -200.0)):
                feed(w.inputs[i], q)
            r = node('ShaderNodeMath', operation='SQRT')
            s = node('ShaderNodeMath', operation='ADD')
            feed(s.inputs[0], mul(w.outputs[0], w.outputs[0]))
            feed(s.inputs[1], mul(xyz.outputs[1], xyz.outputs[1]))
            L(s.outputs[0], r.inputs[0])
            # No ring drawn with a compass: the colours run out in tongues.
            v = node('ShaderNodeMath', operation='ADD')
            feed(v.inputs[0], r.outputs[0])
            feed(v.inputs[1], ramp(noise(0.9, 5, 1.2), 0.3, 0.7, -(g[5] if len(g) > 5 else 1.3), g[5] if len(g) > 5 else 1.3))
            level = v.outputs[0]
        else:
            level = xyz.outputs[g[0]]
        c = mix(mul(ramp(level, g[1], g[2], 1, 0), g[4]), c, srgb(g[3]))
    if cracks:
        v = node('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE')
        w = node('ShaderNodeVectorMath', operation='MULTIPLY_ADD')
        wn = node('ShaderNodeTexNoise')
        L(geo.outputs['Position'], wn.inputs['Vector'])
        wn.inputs['Scale'].default_value = 5
        L(wn.outputs[1], w.inputs[0])
        w.inputs[1].default_value = (0.3, 0.3, 0.3)
        L(geo.outputs['Position'], w.inputs[2])
        L(w.outputs[0], v.inputs['Vector'])
        v.inputs['Scale'].default_value = 2.3
        line = mul(ramp(v.outputs[0], 0.0, 0.022, 1, 0), ramp(noise(1.9), 0.5, 0.6))
        c = mix(mul(line, cracks), c, srgb(grime))
    c = mix(mul(ramp(ao(deep * 0.11, True), 0.45, 0.95, 1, 0), mul(ramp(noise(9, 2), 0.3, 0.6, 0.35, 1), edge)), c, srgb(light))
    hollow = ramp(ao(deep), 0.25, 0.95, 1, 0)
    c = mix(mul(hollow, 0.72), c, srgb(grime))
    if moss:
        xyz = node('ShaderNodeSeparateXYZ')
        L(geo.outputs['Position'], xyz.inputs[0])
        low = ramp(xyz.outputs[2], 0.1, 1.5, 1, 0)
        m = mul(mul(low, ramp(noise(4.2, 4, 0.4), 0.5, 0.62)), ramp(ao(0.5), 0.45, 1.0, 1, 0.25))
        c = mix(mul(m, moss), c, mix(ramp(noise(16), 0.4, 0.6), srgb('#4f6a2c'), srgb('#86a04a')))
    em = node('ShaderNodeEmission')
    L(c, em.inputs[0])
    out = node('ShaderNodeOutputMaterial')
    L(em.outputs[0], out.inputs[0])
    tex = node('ShaderNodeTexImage', image=image)
    nt.nodes.active = tex
    return mat


def drop_hidden(me, around, keep=(), under=()):
    """Drops every face of `me` that nothing outside could ever see: block backs, buried ends, undersides.

    `around` lists everything that can hide it, as (mesh, x sign, y sign). Upward faces of the materials
    numbered in `keep` always stay, as does all of those in `under`: roofs show through narrow gaps.
    """
    verts, faces = [], []
    for q, sx, sy in around:
        n = len(verts)
        verts += [(v.co.x * sx, v.co.y * sy, v.co.z) for v in q.vertices]
        faces += [[n + i for i in p.vertices] for p in q.polygons]
    tree = BVHTree.FromPolygons(verts, faces)
    rays = []
    for i in range(160):
        z = 1 - 2 * (i + 0.5) / 160
        a = i * 2.39996
        rays.append(Vector((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z)))

    def seen(p):
        if p.material_index in keep and p.normal.z > 0.3:
            return True
        if p.material_index in under:
            return True
        for c in [p.center] + [p.center.lerp(me.vertices[i].co, k) for k in (0.85, 0.45) for i in p.vertices]:
            c = c + p.normal * 0.002
            for r in rays:
                # Anything heading into the ground meets the ground first.
                if r.dot(p.normal) > 0.03 and not (r.z < 0 and c.z < 0) and tree.ray_cast(c, r)[0] is None:
                    return True
        return False

    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    gone = [bm.faces[p.index] for p in me.polygons if p.center.z > -0.1 and not seen(p) or p.normal.z < -0.5 and p.center.z < 0]
    say(f'hidden faces dropped: {len(gone)} of {len(bm.faces)}')
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bm.to_mesh(me)
    bm.free()


def final_material(name, image):
    """One plain material carrying the painted texture."""
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    nt = mat.node_tree
    shader = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Roughness'].default_value = 1
    shader.inputs['Metallic'].default_value = 0
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = image
    nt.links.new(tex.outputs[0], shader.inputs['Base Color'])
    return mat


# What parts are made of, by the names of their kinds: the numbers the game looks up in MADE, see src/world/models.ts.
# A script whose names mean something else says so before it finishes: `MADE.update(teal=10)`. Kinds not listed are plain paint.
MADE = {k: n for n, kinds in {
    1: 'stone step rough ring relic petal', 2: 'marble paving', 3: 'post beam door panel lacquer red blue green teal cream drum band robe dark',
    4: 'board under deck hull timber wood plate grip', 5: 'gold gilt trim dragon glyph', 6: 'bronze', 7: 'steel bright edge groove iron',
    8: 'tile tileside', 9: 'wall', 10: 'cloth silk sail pale', 11: 'jade ice glass fin jar', 12: 'lime', 13: 'thatch straw', 14: 'snow', 15: 'rope cord',
    16: 'tooth bone horn skin', 17: 'rust coal',
}.items() for k in kinds.split()}
WOODEN = (3, 4)


def grain(me, kinds, scale=1.0):
    """
    Adds what the game needs to lay photographed surfaces over the paint: how many metres each corner lies across and along the grain,
    and what its face is made of. Timber is measured along its own length, everything else from the ground up. `kinds` names the materials.
    """
    import numpy as np
    n, m = len(me.vertices), len(me.polygons)
    co = np_coords(me).astype(np.float64) * scale
    get = lambda src, what, size, kind: (lambda a: (src.foreach_get(what, a), a.reshape(-1, size) if size > 1 else a)[1])(np.empty(len(src) * size, kind))
    e = get(me.edges, 'vertices', 2, np.int32)
    vert = get(me.loops, 'vertex_index', 1, np.int32)
    first, many = get(me.polygons, 'loop_start', 1, np.int32), get(me.polygons, 'loop_total', 1, np.int32)
    face_n = get(me.polygons, 'normal', 3, np.float32).astype(np.float64)
    area, stuff = get(me.polygons, 'area', 1, np.float32), get(me.polygons, 'material_index', 1, np.int32)
    made = np.array([MADE.get(k.rstrip('2'), 0) for k in kinds] or [0])[np.minimum(stuff, max(0, len(kinds) - 1))]
    # Parts are never welded to each other, so whatever hangs together is one part.
    mark = np.arange(n)
    while True:
        low, old = np.minimum(mark[e[:, 0]], mark[e[:, 1]]), mark.copy()
        np.minimum.at(mark, e[:, 0], low)
        np.minimum.at(mark, e[:, 1], low)
        mark = mark[mark]
        if (mark == old).all():
            break
    _, part = np.unique(mark, return_inverse=True)
    parts = part.max() + 1
    count = np.bincount(part, minlength=parts)[:, None]
    mid = np.stack([np.bincount(part, co[:, i], parts) for i in range(3)], 1) / count
    d = co - mid[part]
    cov = np.stack([np.bincount(part, d[:, i] * d[:, j], parts) for i in range(3) for j in range(3)], 1).reshape(-1, 3, 3) / count[:, :, None]
    size, axes = np.linalg.eigh(cov + np.eye(3) * 1e-12)
    # Columns: the shorter way across, the longer way across, along.
    home = part[vert[first]]
    wooden = np.isin(made, WOODEN)
    frame = np.where(wooden[:, None, None], axes[home], np.eye(3)[None])
    fn = np.einsum('fi,fik->fk', face_n, frame)
    # A round post has most of its skin turned to neither side.
    odd = np.bincount(home, area * (np.abs(fn).max(1) < 0.93), parts) / np.maximum(np.bincount(home, area, parts), 1e-9)
    round_ = wooden & (odd[home] > 0.3) & (np.sqrt(size[home, 0] / np.maximum(size[home, 1], 1e-12)) > 0.6) & (np.abs(fn[:, 2]) < 0.8)
    of = np.repeat(np.arange(m), many)
    order = np.concatenate([np.arange(a, a + b) for a, b in zip(first, many)]) if m else np.zeros(0, int)
    p = np.einsum('li,lik->lk', d[vert[order]] * wooden[of][:, None] + co[vert[order]] * ~wooden[of][:, None], frame[of])
    way = np.abs(fn).argmax(1)[of]
    u = np.where(way == 2, p[:, 0], np.where(way == 0, p[:, 1], p[:, 0]))
    v = np.where(way == 2, p[:, 1], p[:, 2])
    if round_.any():
        turn = np.arctan2(p[:, 1], p[:, 0])
        here = np.arctan2(fn[:, 1], fn[:, 0])[of]
        turn = here + (turn - here + math.pi) % (2 * math.pi) - math.pi
        r = np.sqrt((size[home, 0] + size[home, 1]))[of]
        u, v = np.where(round_[of], turn * r, u), np.where(round_[of], p[:, 2], v)
    # No two boards are cut from the same tree, no two blocks from the same bed.
    chance = np.modf(np.abs(np.sin((mid * (12.9898, 78.233, 37.719)).sum(1)) * 43758.5453))[0][home][of]
    loose = np.isin(made[of], (1, 2, 3, 4, 10, 11, 13))
    out = np.empty((len(vert), 2), np.float32)
    out[order] = np.stack((u + loose * chance * 17, v + loose * chance * 29), 1)
    me.uv_layers.new(name='grain', do_init=False).data.foreach_set('uv', out.ravel())
    out[order] = np.stack((made[of] / 32, chance), 1)
    me.uv_layers.new(name='made', do_init=False).data.foreach_set('uv', out.ravel())


def finish(name, mats, out, size, floor=0.0, half=(), whole=(), keep=(), far=0.0):
    """Joins the parts, paints them into one texture, mirrors them and saves the GLB.

    Parts are sculpted for x > 0, y > 0 and mirrored both ways. Materials in `half` are mirrored in x only,
    and those in `whole` not at all. The file holds each piece once and places it again for every mirrored copy. Downward faces below `floor` are dropped.
    `far` adds a second, simplified copy with that share of the faces, which the game shows at a distance.
    """
    scene = bpy.context.scene
    names = list(PARTS)
    joined = bmesh.new()
    for i, kind in enumerate(names):
        bm = PARTS[kind]
        for no in ((1, 0, 0), (0, 1, 0))[:0 if kind in whole else 1 if kind in half else 2]:
            bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], dist=1e-5, plane_co=(0, 0, 0), plane_no=no, clear_inner=True)
            j = no.index(1)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(abs(v.co[j]) < 1e-4 for v in f.verts)], context='FACES')
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.9 and f.calc_center_median().z < floor], context='FACES')
        for f in bm.faces:
            f.material_index = i
        me = bpy.data.meshes.new(kind)
        bm.to_mesh(me)
        joined.from_mesh(me)
    me = bpy.data.meshes.new(name)
    joined.to_mesh(me)
    for kind in names:
        me.materials.append(mats[kind])
    main = bpy.data.objects.new(name, me)
    scene.collection.objects.link(main)
    say('shapes made')

    def twins(src):
        """The mirrored copies of everything in `src`, as a mesh of their own."""
        every = bmesh.new()
        for sx, sy in ((-1, 1), (1, -1), (-1, -1)):
            bm = bmesh.new()
            bm.from_mesh(src)
            skip = whole if sy > 0 else (*whole, *half)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if names[f.material_index] in skip], context='FACES')
            bm.transform(Matrix.Diagonal((sx, sy, 1, 1)))
            if sx * sy < 0:
                bmesh.ops.reverse_faces(bm, faces=bm.faces)
            t = bpy.data.meshes.new('twin')
            bm.to_mesh(t)
            every.from_mesh(t)
        t = src.copy()
        every.to_mesh(t)
        return t

    drop_hidden(me, [(me, 1, 1), (twins(me), 1, 1)], [names.index(q) for q in keep], [i for i, q in enumerate(names) if q == 'under'])
    copies = {q: 1 if q in whole else 2 if q in half else 4 for q in names}
    count = dict.fromkeys(names, 0)
    for p in me.polygons:
        count[names[p.material_index]] += (len(p.vertices) - 2) * copies[names[p.material_index]]
    say(' '.join(f'{q}:{n}' for q, n in count.items()))
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(38))
    bpy.ops.object.select_all(action='DESELECT')
    main.select_set(True)
    bpy.context.view_layer.objects.active = main
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.003 * 1024 / size, area_weight=0.2)
    bpy.ops.object.mode_set(mode='OBJECT')

    # The mirrored copies stand by while painting, so hollows are shaded as they will be seen.
    twin = twins(me)
    ghost = bpy.data.objects.new('ghost', twin)
    scene.collection.objects.link(ghost)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 4 if DRAFT else 24
    # The processor does this in seconds; a graphics card would first spend minutes preparing itself.
    scene.cycles.device = 'CPU'
    say(f'painting {len(me.polygons)} faces')
    bpy.ops.object.bake(type='EMIT', margin=6, use_clear=True)
    say('painted')
    bpy.data.objects.remove(ghost)

    image = next(n.image for n in mats[names[0]].node_tree.nodes if n.type == 'TEX_IMAGE')
    final = final_material(name, image)
    grain(me, names)
    main.select_set(False)
    every = ((1, 1), (-1, 1), (1, -1), (-1, -1))
    for kinds, signs in (([q for q in names if q not in half and q not in whole], every), (half, every[:2]), (whole, every[:1])):
        if not kinds:
            continue
        part = me.copy()
        bm = bmesh.new()
        bm.from_mesh(part)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if names[f.material_index] not in kinds], context='FACES')
        for f in bm.faces:
            f.material_index = 0
        bm.to_mesh(part)
        part.materials.clear()
        part.materials.append(final)
        # Shading runs smoothly across the seams where the mirrored copies meet.
        normals = [n.vector.copy() for n in part.corner_normals]
        for axis in range(2 if len(signs) == 4 else 1):
            for n, loop in zip(normals, part.loops):
                if len(signs) > 1 and abs(part.vertices[loop.vertex_index].co[axis]) < 1e-4 and abs(n[axis]) < 0.6:
                    n[axis] = 0
        part.normals_split_custom_set([n.normalized() for n in normals])
        for sx, sy in signs:
            o = bpy.data.objects.new(name, part)
            o.scale = (sx, sy, 1)
            scene.collection.objects.link(o)
            o.select_set(True)
        if not far:
            continue
        o = bpy.data.objects.new('thin', part)
        scene.collection.objects.link(o)
        thin = o.modifiers.new('thin', 'DECIMATE')
        thin.ratio = far
        bpy.context.view_layer.update()
        light = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(o)
        say(f'light copy: {len(light.polygons) * len(signs)} triangles')
        for sx, sy in signs:
            o = bpy.data.objects.new(name + '_far', light)
            o.scale = (sx, sy, 1)
            scene.collection.objects.link(o)
            o.select_set(True)
    image.pack()
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=86, export_animations=False)
    squeeze(out)
    zs = [v.co.z for v in me.vertices]
    say('saved: %d triangles, bottom %.3f, top %.3f' % (sum(count.values()), min(zs), max(zs)))


# Sets ---------------------------------------------------------------------------------------
# Several shapes painted into one picture, each saved under its own name. A shape can bring notes for the game:
# what blocks the way, what can be stood on and what gives light. Notes are in finished metres, in Blender's axes.
SHAPES, GROUPS, NOTES = [], [], {}


def solid(x, y, hw, hd, top, turn=0.0, low=0.0):
    """A wall or post nobody walks through. `hd` 0 makes it round."""
    NOTES.setdefault('solids', []).append([round(q, 3) for q in (x, -y, hw, hd, turn, low, top)])


def floor(x, y, hw, hd, z, turn=0.0):
    """Something to stand on. `hd` 0 makes it round."""
    NOTES.setdefault('plats', []).append([round(q, 3) for q in (x, -y, hw, hd, turn, z)])


def roofing(x, y, hw, hd, z, rise, rx, ry, turn=0.0):
    """A roof to run over: its eaves, and how high it climbs in how many metres from the sides (rx) and from front and back (ry). `hd` 0 makes it round."""
    NOTES.setdefault('plats', []).append([round(q, 3) for q in (x, -y, hw, hd, turn, z, rise, rx, ry)])


def ramp(x, y, hw, hd, z0, z1, turn=0.0):
    """A slope to walk up, from `z0` at its front to `z1` at its back."""
    NOTES.setdefault('plats', []).append([round(q, 3) for q in (x, -y, hw, hd, turn, z0, z1 - z0)])


def lamp(x, y, z, reach=9.5, colour='warm'):
    NOTES.setdefault('lamps', []).append([round(x, 3), round(z, 3), round(-y, 3), reach, colour])


def shape(name, mirror='', weight=1.0, far=0.0, carve=0, reach=0.06, scale=1.0, sharp=38, melt=0.0, look=None):
    """Closes everything put so far into a shape of its own, for `finish_set`.

    `mirror` is '' for a whole shape, 'x' for one sculpted at x > 0 only, 'xy' for one sculpted at x > 0, y > 0.
    `weight` is its share of the picture for its size: small things seen close want more. `far` adds a light copy with
    that share of the faces. With `carve` the parts are a fine sculpture: only that many faces are kept, and what the
    rest showed is painted on from up to `reach` away. `scale` blows the finished shape up, so that great things can be
    made at the size the brushes suit. `melt` runs all the parts together like clay, at that fineness, and they take the
    paint of the first kind. Parts whose kind is 'lit #rrggbb' are left unpainted and glow after dark.

    A shape called 'name~' (or 'name~2' and so on) stands in for 'name' where a group is seen from afar. With `look` it is a plain body
    on which the shape of that name is painted, as seen from up to `reach` in front of it.
    """
    SHAPES.append(dict(name=name, parts=dict(PARTS), mirror=mirror, weight=weight, far=far, carve=carve, reach=reach, scale=scale, sharp=sharp, melt=melt, look=look, notes=dict(NOTES)))
    PARTS.clear()
    NOTES.clear()


def gather(name, items, far=0.0):
    """A group of copies of finished shapes, as (shape, matrix), saved as one mesh. The shapes named are then not saved alone."""
    GROUPS.append((name, items, far, dict(NOTES)))
    NOTES.clear()


def parts_of(me, scale=1.0):
    """Parts are never welded to each other, so whatever hangs together is one part: which one each face belongs to, and every part's lowest and highest corner."""
    import numpy as np
    co = np_coords(me).astype(np.float64) * scale
    get = lambda src, what, size: (lambda a: (src.foreach_get(what, a), a.reshape(-1, size) if size > 1 else a)[1])(np.empty(len(src) * size, np.int32))
    e, vert, first = get(me.edges, 'vertices', 2), get(me.loops, 'vertex_index', 1), get(me.polygons, 'loop_start', 1)
    mark = np.arange(len(co))
    while True:
        low, old = np.minimum(mark[e[:, 0]], mark[e[:, 1]]), mark.copy()
        np.minimum.at(mark, e[:, 0], low)
        np.minimum.at(mark, e[:, 1], low)
        mark = mark[mark]
        if (mark == old).all():
            break
    _, part = np.unique(mark, return_inverse=True)
    lo, hi = np.full((part.max() + 1, 3), 1e9), np.full((part.max() + 1, 3), -1e9)
    np.minimum.at(lo, part, co)
    np.maximum.at(hi, part, co)
    return part[vert[first]], lo, hi


def fill_gaps(image):
    """Spreads the paint into the empty paper between the pieces, so that nothing dark creeps in when the picture is seen small."""
    import numpy as np
    w, h = image.size
    px = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    has = (px[:, :, :3].max(2) > 0.004).astype(np.float32)
    levels = [(px[:, :, :3] * has[:, :, None], has)]
    while levels[-1][1].shape[0] > 1:
        c, k = levels[-1]
        add = lambda a: a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]
        c, k = add(c), add(k)
        n = np.maximum(k, 1e-6)
        full = np.minimum(k, 1)
        levels.append((c / n[:, :, None] * full[:, :, None], full))
    c = levels[-1][0]
    for fine, k in reversed(levels[:-1]):
        up = c.repeat(2, 0).repeat(2, 1)
        c = fine + up * (1 - k)[:, :, None]
    px[:, :, :3] = c
    px[:, :, 3] = 1
    image.pixels.foreach_set(px.ravel())
    image.update()


def thin_out(me, share, small=0.28):
    """
    A light copy of a finished mesh, for far off. Parts are never welded to each other, so each can be judged for itself: those too slight to
    be seen are left out, plain sheets and boxes stay as they are, and only what is round or rich loses faces, down to `share` of the whole.
    """
    import numpy as np
    home, lo, hi = parts_of(me)
    size = np.sort(hi - lo, 1)
    many = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_total', many)
    tris = np.bincount(home, many - 2, len(lo))
    while True:
        slight = size[:, 1] < small
        plain = ~slight & (tris <= 16)
        rich = ~slight & ~plain
        budget = max(0.12, min(1, (share * tris.sum() - tris[plain].sum()) / max(1, tris[rich].sum())))
        # Too much left: then a little more is too slight to be seen.
        if small > 1.2 or tris[plain].sum() + budget * tris[rich].sum() < share * 1.15 * tris.sum():
            break
        small *= 1.2
    out = bmesh.new()
    for keep, ratio in ((plain, 1), (rich, budget)):
        if not keep.any():
            continue
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.nonzero(~keep[home])[0]], context='FACES')
        t = bpy.data.meshes.new('t')
        bm.to_mesh(t)
        bm.free()
        if ratio < 1:
            t.materials.append(None)
            q = bpy.data.objects.new('thin', t)
            bpy.context.scene.collection.objects.link(q)
            thin = q.modifiers.new('thin', 'DECIMATE')
            thin.ratio = ratio
            bpy.context.view_layer.update()
            t = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            bpy.data.objects.remove(q)
        out.from_mesh(t)
        bpy.data.meshes.remove(t)
    done = bpy.data.meshes.new('light')
    out.to_mesh(done)
    out.free()
    return done


def signs(mirror):
    return [(sx, sy) for sx, sy in ((1, 1), (-1, 1), (1, -1), (-1, -1)) if (sx > 0 or 'x' in mirror) and (sy > 0 or 'y' in mirror)]


def finish_set(mats, out, size, quality=84, slight=0.24):
    """
    Paints every shape into one picture and saves them as separate, named meshes in one GLB. Mirrored halves share their paint, and so do
    all parts less than `slight` metres across.
    """
    import json
    scene = bpy.context.scene
    link = scene.collection.objects.link
    lows, highs, ghosts, glows = [], [], [], []

    def build(parts, which, name):
        """One mesh from the parts of some kinds, each kind with its paint."""
        bm = bmesh.new()
        me = bpy.data.meshes.new(name)
        for i, kind in enumerate(which):
            for f in parts[kind].faces:
                f.material_index = i
            t = bpy.data.meshes.new('t')
            parts[kind].to_mesh(t)
            bm.from_mesh(t)
            bpy.data.meshes.remove(t)
            me.materials.append(mats[kind] if kind in mats else None)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        bm.to_mesh(me)
        bm.free()
        return me

    for n, s in enumerate(SHAPES):
        parts, away = s['parts'], Matrix.Translation((n * 400.0, 0, 0))
        for kind, bm in parts.items():
            for axis, no in enumerate(((1, 0, 0), (0, 1, 0))):
                if 'xy'[axis] in s['mirror']:
                    bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], dist=1e-5, plane_co=(0, 0, 0), plane_no=no, clear_inner=True)
                    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(abs(v.co[axis]) < 1e-4 for v in f.verts)], context='FACES')
        painted = sorted(k for k in parts if not k.startswith('lit'))
        me = build(parts, painted, s['name'])
        lit = sorted(k for k in parts if k.startswith('lit'))
        glows.append((build(parts, lit, 'lit'), lit) if lit else None)
        high = None
        if s['look']:
            # The shape it stands in for, painted as it is, and laid over it for a moment.
            high = bpy.data.objects.new('look', lows[[q['name'] for q in SHAPES].index(s['look'])].data)
            high.matrix_world = away
            link(high)
        if s['melt']:
            clay = bpy.data.objects.new('clay', me)
            link(clay)
            m = clay.modifiers.new('melt', 'REMESH')
            m.mode, m.voxel_size, m.use_smooth_shade = 'VOXEL', s['melt'] * (1.7 if DRAFT else 1), True
            m = clay.modifiers.new('soft', 'SMOOTH')
            m.factor, m.iterations = 0.5, 4
            bpy.context.view_layer.update()
            coat = me.materials[0]
            me = bpy.data.meshes.new_from_object(clay.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            bpy.data.objects.remove(clay)
            me.materials.clear()
            me.materials.append(coat)
            me.polygons.foreach_set('material_index', [0] * len(me.polygons))
        if s['carve']:
            me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
            high = bpy.data.objects.new('high', me)
            link(high)
            thin = high.modifiers.new('thin', 'DECIMATE')
            thin.ratio = min(1, s['carve'] / (2 * len(me.polygons)))
            bpy.context.view_layer.update()
            me = bpy.data.meshes.new_from_object(high.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            high.modifiers.clear()
            high.matrix_world = away
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.set_sharp_from_angle(angle=math.radians(s['sharp']))
        low = bpy.data.objects.new(s['name'], me)
        low.matrix_world = away
        link(low)
        lows.append(low)
        highs.append(high)
        # The other halves stand by while painting, so hollows are shaded as they will be seen.
        ghosts.append([])
        for sx, sy in signs(s['mirror'])[1:]:
            g = bpy.data.objects.new('ghost', me)
            g.matrix_world = away @ Matrix.Diagonal((sx, sy, 1, 1))
            link(g)
            ghosts[-1].append(g)
    say(f'{len(lows)} shapes, {sum(len(o.data.polygons) for o in lows)} faces')

    # Small parts share their paint: a few patches of each kind, on which they are laid as they come. What is left has the paper to itself.
    import numpy as np
    PATCHES, WIDE = 6, 0.7
    tiny, shared = [], {}
    for low, s in zip(lows, SHAPES):
        home, lo, hi = parts_of(low.data)
        few = (np.sort(hi - lo, 1)[:, 1] * s['weight'] < slight)[home] & (not s['look']) & (not s['carve'])
        kind = np.zeros(len(home), np.int32)
        low.data.polygons.foreach_get('material_index', kind)
        names = sorted(k for k in s['parts'] if not k.startswith('lit'))
        for i in np.unique(kind[few]):
            shared.setdefault(names[i], len(shared))
        tiny.append((few, home, lo, hi, np.array([shared.get(k, -1) for k in names] or [-1])[np.minimum(kind, max(0, len(names) - 1))]))
    say(f'{sum(int(t[0].sum()) for t in tiny)} faces share the paint of {len(shared)} kinds')
    if shared:
        me = bpy.data.meshes.new('patches')
        verts = [(i * 3.0 + x, k * 3.0 + y, 0) for i in shared.values() for k in range(PATCHES) for x, y in ((0, 0), (WIDE, 0), (WIDE, WIDE), (0, WIDE))]
        me.from_pydata(verts, [], [(q, q + 1, q + 2, q + 3) for q in range(0, len(verts), 4)])
        for k in shared:
            me.materials.append(mats[k])
        me.polygons.foreach_set('material_index', [i for i in shared.values() for _ in range(PATCHES)])
        o = bpy.data.objects.new('patches', me)
        o.matrix_world = Matrix.Translation((-400.0, 0, 0))
        link(o)
        lows.append(o)
        highs.append(None)
        ghosts.append([])
        tiny.append(None)
    works = SHAPES + ([dict(name='patches', weight=1.0, look=None, reach=0)] if shared else [])

    # Each shape is blown up or shrunk by its weight while it is unfolded, so that it gets its share of the paper.
    homes = [np_coords(o.data) for o in lows]
    for o, s, co, t in zip(lows, works, homes, tiny):
        o.data.vertices.foreach_set('co', (co * s['weight']).ravel())
        on = np.ones(len(o.data.polygons), bool) if t is None else ~t[0]
        o.data.vertices.foreach_set('select', [False] * len(o.data.vertices))
        o.data.edges.foreach_set('select', [False] * len(o.data.edges))
        o.data.polygons.foreach_set('select', on)
        if not o.data.uv_layers:
            o.data.uv_layers.new(name='UVMap')
        # Off the paper, so that nothing is painted where they lie.
        o.data.uv_layers[0].uv.foreach_set('vector', np.full(len(o.data.loops) * 2, -9.0, np.float32))
    bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in lows:
        o.select_set(True)
    bpy.context.view_layer.objects.active = lows[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=6 / size, area_weight=0.2)
    bpy.ops.object.mode_set(mode='OBJECT')
    for o, co in zip(lows, homes):
        o.data.vertices.foreach_set('co', co.ravel())
        o.data.update()

    if 'ISLES' in os.environ:
        from bpy_extras.mesh_utils import mesh_linked_uv_islands
        rows = []
        for o, s, t in zip(lows, works, tiny):
            isles = mesh_linked_uv_islands(o.data)
            on = [i for i in isles if o.data.uv_layers[0].uv[o.data.polygons[i[0]].loop_start].vector[0] > -1]
            rows.append((len(on), s['name'], sum(o.data.polygons[f].area for i in on for f in i) * s['weight'] ** 2, len(o.data.polygons)))
        for r in sorted(rows, reverse=True)[:24]:
            say(f'{r[0]} pieces of {r[3]} faces, {r[2]:.0f} m2 on paper: {r[1]}')
        raise SystemExit

    scene.render.engine = 'CYCLES'
    # The processor does this in seconds; a graphics card would first spend minutes preparing itself.
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 4 if DRAFT else 20
    image = next(n.image for m in mats.values() for n in m.node_tree.nodes if n.type == 'TEX_IMAGE')
    final = final_material('paint', image)
    final.node_tree.nodes.active = next(n for n in final.node_tree.nodes if n.type == 'TEX_IMAGE')
    everyone = lows + [h for h in highs if h] + [g for q in ghosts for g in q]
    for o in everyone:
        o.hide_render = True
    clear = True
    for n, (low, high, s) in sorted(enumerate(zip(lows, highs, works)), key=lambda q: bool(q[1][2]['look'])):
        cast = [low] + ([high] if high else []) + ghosts[n]
        for o in cast:
            o.hide_render = False
        bpy.ops.object.select_all(action='DESELECT')
        low.select_set(True)
        bpy.context.view_layer.objects.active = low
        if high:
            low.data.materials.clear()
            low.data.materials.append(final)
            high.select_set(True)
            bpy.ops.object.bake(type='EMIT', margin=3, use_clear=clear, use_selected_to_active=True, cage_extrusion=s['reach'], max_ray_distance=s['reach'] * 2.5)
        else:
            bpy.ops.object.bake(type='EMIT', margin=3, use_clear=clear)
        clear = False
        for o in cast:
            o.hide_render = True
    for o in [h for h in highs if h] + [g for q in ghosts for g in q]:
        bpy.data.objects.remove(o)
    fill_gaps(image)
    if shared:
        # Now the small parts are laid on their patches.
        sheet_, uv = lows.pop(), np.empty(len(shared) * PATCHES * 8, np.float32)
        sheet_.data.uv_layers[0].uv.foreach_get('vector', uv)
        uv = uv.reshape(-1, 4, 2)
        for low, (few, home, lo, hi, kind) in zip(lows, tiny):
            if not few.any():
                continue
            me = low.data
            first, many = np.empty(len(me.polygons), np.int32), np.empty(len(me.polygons), np.int32)
            me.polygons.foreach_get('loop_start', first)
            me.polygons.foreach_get('loop_total', many)
            vert, no = np.empty(len(me.loops), np.int32), np.empty(len(me.polygons) * 3, np.float32)
            me.loops.foreach_get('vertex_index', vert)
            me.polygons.foreach_get('normal', no)
            face = np.repeat(np.arange(len(first)), many)
            loop = np.concatenate([np.arange(a, a + b) for a, b in zip(first, many)])
            keep_ = few[face]
            face, loop = face[keep_], loop[keep_]
            part = home[face]
            p = (np_coords(me)[vert[loop]] - (lo + hi)[part] / 2) / np.maximum((hi - lo).max(1), WIDE)[part][:, None]
            axis = np.abs(no.reshape(-1, 3)).argmax(1)[face]
            a = np.where(axis == 0, p[:, 1], p[:, 0]) * 0.86 + 0.5
            b = np.where(axis == 2, p[:, 1], p[:, 2]) * 0.86 + 0.5
            q = uv[kind[face] * PATCHES + (part * 7 + part // 5) % PATCHES]
            at = q[:, 0] + (q[:, 1] - q[:, 0]) * a[:, None] + (q[:, 3] - q[:, 0]) * b[:, None]
            all_ = np.empty(len(me.loops) * 2, np.float32)
            me.uv_layers[0].uv.foreach_get('vector', all_)
            all_ = all_.reshape(-1, 2)
            all_[loop] = at
            me.uv_layers[0].uv.foreach_set('vector', all_.ravel())
        bpy.data.objects.remove(sheet_)
    say('painted')

    def seam(me, mirror):
        """Shading runs smoothly across the seams where mirrored halves meet."""
        normals = [c.vector.copy() for c in me.corner_normals]
        for axis in range(2):
            if 'xy'[axis] in mirror:
                for c, loop in zip(normals, me.loops):
                    if abs(me.vertices[loop.vertex_index].co[axis]) < 1e-4 and abs(c[axis]) < 0.6:
                        c[axis] = 0
        me.normals_split_custom_set([c.normalized() for c in normals])

    def tris(me):
        return sum(len(p.vertices) - 2 for p in me.polygons)

    keep = []

    def save(name, copies, far, notes, plain=(), rest=None):
        """
        Saves a shape as one or more copies of finished meshes, each (mesh, matrix). Every mesh is in the file once, however often it is used.
        The light version is made of the meshes that stand in as they are, `plain`, and of the `rest`, which are thinned out.
        """
        for i, (me, m) in enumerate(copies):
            o = bpy.data.objects.new(name, me)
            link(o)
            o.matrix_world = m
            # The game puts together everything that is `of` one name.
            o['of'] = name
            if notes and i == 0:
                o['notes'] = json.dumps(notes, separators=(',', ':'))
            keep.append(o)
        light = 0
        if far:
            def lump(copies):
                bm = bmesh.new()
                for me, m in copies:
                    t = me.copy()
                    t.transform(m)
                    if m.determinant() < 0:
                        t.flip_normals()
                    bm.from_mesh(t)
                    bpy.data.meshes.remove(t)
                q = bpy.data.meshes.new('lump')
                bm.to_mesh(q)
                bm.free()
                return q
            rest = copies if rest is None else rest
            lm = thin_out(lump(rest), far) if rest else bpy.data.meshes.new('light')
            if plain:
                bm = bmesh.new()
                bm.from_mesh(lump(plain))
                bm.from_mesh(lm)
                bm.to_mesh(lm)
                bm.free()
            lm.materials.clear()
            lm.materials.append(final)
            lm.polygons.foreach_set('material_index', [0] * len(lm.polygons))
            lm.polygons.foreach_set('use_smooth', [True] * len(lm.polygons))
            lm.set_sharp_from_angle(angle=math.radians(50))
            q = bpy.data.objects.new(name + '_far', lm)
            q['of'] = name + '_far'
            link(q)
            keep.append(q)
            light = tris(lm)
        zs = [(m @ Vector(c)).z for me, m in copies for c in (min(me.vertices, key=lambda v: v.co.z).co, max(me.vertices, key=lambda v: v.co.z).co)]
        say(f'{name}: {sum(tris(me) for me, _ in copies)} triangles, {light} afar, from {min(zs):.2f} to {max(zs):.2f}')

    done = {}
    for low, s, glow in zip(lows, SHAPES, glows):
        me = low.data
        me.name = s['name']
        seam(me, s['mirror'])
        grain(me, sorted(k for k in s['parts'] if not k.startswith('lit')), s['scale'])
        me.polygons.foreach_set('material_index', [0] * len(me.polygons))
        me.materials.clear()
        me.materials.append(final)
        halves = [Matrix.Diagonal((sx * s['scale'], sy * s['scale'], s['scale'], 1)) for sx, sy in signs(s['mirror'])]
        done[s['name']] = [(me, m) for m in halves]
        if glow:
            gm, kinds = glow
            gm.name = s['name'] + '_lit'
            gm.polygons.foreach_set('use_smooth', [True] * len(gm.polygons))
            gm.set_sharp_from_angle(angle=math.radians(50))
            ink = gm.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
            for p in gm.polygons:
                for i in p.loop_indices:
                    ink.data[i].color = srgb(kinds[p.material_index].split()[-1])
            gm.materials.clear()
            done[s['name'] + '_lit'] = [(gm, m) for m in halves]
        bpy.data.objects.remove(low)
    used = {k for _, items, *_ in GROUPS for k, _ in items}
    for name, items, far, notes in GROUPS:
        for tail in ('', '_lit'):
            copies = [(me, m @ q) for k, m in items for me, q in done.get(k + tail, [])]
            if copies:
                doubles = {k: [d for d in done if d.split('~')[0] == k and '~' in d] for k, _ in items}
                plain = [(me, m @ q) for k, m in items for d in doubles[k] for me, q in done[d]]
                save(name + tail, copies, 0 if tail else far, None if tail else notes, plain, [(me, m @ q) for k, m in items if not doubles[k] for me, q in done.get(k, [])])
    for s in SHAPES:
        if s['name'] in used or '~' in s['name']:
            continue
        save(s['name'], done[s['name']], s['far'], s['notes'])
        if s['name'] + '_lit' in done:
            save(s['name'] + '_lit', done[s['name'] + '_lit'], 0, None)
    bpy.ops.object.select_all(action='DESELECT')
    for o in keep:
        o.select_set(True)
    image.pack()
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=quality, export_animations=False, export_extras=True)
    squeeze(out)
    say(f'saved {os.path.getsize(out) // 1024} KB')


def np_coords(me):
    import numpy as np
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    return co.reshape(-1, 3)


def store(path, meshes, maker):
    """
    Writes a GLB of small whole numbers: any glTF reader undoes the packing (KHR_mesh_quantization). Each mesh has a `name`, and its
    `whole()` gives points, normals, places on the picture, four numbers a point and triangles, with z up.
    """
    import json
    import struct
    import numpy as np
    blob, views, acc, out, nodes = bytearray(), [], [], [], []

    def view(b, stride=0, target=34962):
        while len(blob) % 4:
            blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(b), 'target': target, **({'byteStride': stride} if stride else {})})
        blob.extend(b)
        return len(views) - 1

    def put(a, kind, code, shape, **k):
        n = a.shape[0]
        row = np.zeros((n, -(-a.shape[1] * np.dtype(kind).itemsize // 4) * 4), np.uint8)
        b = a.astype(kind).tobytes()
        row[:, :len(b) // n] = np.frombuffer(b, np.uint8).reshape(n, -1)
        acc.append({'bufferView': view(row.tobytes(), row.shape[1]), 'componentType': code, 'count': n, 'type': shape, **k})
        return len(acc) - 1

    for m in meshes:
        p, n, uv, c, f = m.whole()
        # Points nobody uses are left out, and y points up from here on.
        p, n = p[:, [0, 2, 1]] * (1, 1, -1), (n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9))[:, [0, 2, 1]] * (1, 1, -1)
        lo = p.min(0)
        step = (p.max(0) - lo).max() / 65535
        i = np.round((p - lo) / step)
        at = {
            'POSITION': put(i, np.uint16, 5123, 'VEC3', min=[int(v) for v in i.min(0)], max=[int(v) for v in i.max(0)]),
            'NORMAL': put(np.round(n * 127), np.int8, 5120, 'VEC3', normalized=True),
            'TEXCOORD_0': put(np.round(np.clip(uv, 0, 1) * 65535), np.uint16, 5123, 'VEC2', normalized=True),
            'COLOR_0': put(np.round(np.clip(c, 0, 1) * 255), np.uint8, 5121, 'VEC4', normalized=True),
        }
        big = len(p) > 65535
        ix = f.astype(np.uint32 if big else np.uint16)
        acc.append({'bufferView': view(ix.tobytes(), 0, 34963), 'componentType': 5125 if big else 5123, 'count': ix.size, 'type': 'SCALAR'})
        out.append({'name': m.name, 'primitives': [{'attributes': at, 'indices': len(acc) - 1}]})
        nodes.append({'name': m.name, 'mesh': len(out) - 1, 'translation': [float(v) for v in lo], 'scale': [float(step)] * 3})
        say(f'  {m.name}: {len(f)} triangles, {len(p)} points, {p[:, 1].min():.2f} to {p[:, 1].max():.2f} m high')
    while len(blob) % 4:
        blob.append(0)
    doc = {'asset': {'version': '2.0', 'generator': maker}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': out, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    head = json.dumps(doc, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    with open(path, 'wb') as o:
        o.write(struct.pack('<III', 0x46546C67, 2, 28 + len(head) + len(blob)) + struct.pack('<II', len(head), 0x4E4F534A) + head + struct.pack('<II', len(blob), 0x004E4942) + blob)
    say(f'saved {path}: {os.path.getsize(path) / 1e6:.2f} MB')


def squeeze(path):
    """Packs the points of a saved GLB into small whole numbers, which halves the file. Any glTF reader undoes it (KHR_mesh_quantization)."""
    import json
    import struct
    import numpy as np
    raw = open(path, 'rb').read()
    n = struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:20 + n])
    blob = raw[28 + n:]
    views, acc = doc['bufferViews'], doc['accessors']
    out, made = bytearray(), []

    def add(data, stride=0, target=None):
        while len(out) % 4:
            out.append(0)
        made.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data), **({'byteStride': stride} if stride else {}), **({'target': target} if target else {})})
        out.extend(data)
        return len(made) - 1

    def read(i, width):
        a, v = acc[i], views[acc[i]['bufferView']]
        kind = {5126: np.float32, 5123: np.uint16, 5121: np.uint8, 5125: np.uint32}[a['componentType']]
        at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(blob, kind, a['count'] * width, at).reshape(-1, width)

    def pad(q, stride):
        """Rows padded out to whole words."""
        flat = np.zeros((len(q), stride), np.uint8)
        b = q.tobytes()
        flat[:, :len(b) // len(q)] = np.frombuffer(b, np.uint8).reshape(len(q), -1)
        return flat.tobytes()

    # Meshes may share a list, so each reads the originals and gets lists of its own.
    fresh = []

    def swap(k, **new):
        q = {a: v for a, v in acc[k].items() if a not in ('byteOffset', 'min', 'max')}
        fresh.append({**q, **new})
        return len(fresh) - 1

    for mesh_i, mesh in enumerate(doc['meshes']):
        spots = [read(p['attributes']['POSITION'], 3) for p in mesh['primitives']]
        lo = np.min([q.min(0) for q in spots], 0)
        step = max(float((np.max([q.max(0) for q in spots], 0) - lo).max()), 1e-6) / 65535
        for p, q in zip(mesh['primitives'], spots):
            old, new = p['attributes'], {}
            i = np.round((q - lo) / step).astype(np.uint16)
            new['POSITION'] = swap(old['POSITION'], bufferView=add(pad(i, 8), 8, 34962), componentType=5123, min=[int(v) for v in i.min(0)], max=[int(v) for v in i.max(0)])
            if 'TEXCOORD_1' in old:
                # Metres along the grain, counted in 256ths.
                i = np.round(np.clip(read(old['TEXCOORD_1'], 2) * 256, -32767, 32767)).astype(np.int16)
                new['TEXCOORD_1'] = swap(old['TEXCOORD_1'], bufferView=add(pad(i, 4), 4, 34962), componentType=5122)
            for name, kind, code, top in (('NORMAL', np.int8, 5120, 127), ('TEXCOORD_0', np.uint16, 5123, 65535), ('TEXCOORD_2', np.uint8, 5121, 255), ('COLOR_0', np.uint8, 5121, 255)):
                if name not in old:
                    continue
                k = old[name]
                q = read(k, {'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[acc[k]['type']]).astype(np.float32) / {5126: 1, 5123: 65535, 5121: 255}[acc[k]['componentType']]
                i = np.round(np.clip(q, -1 if top == 127 else 0, 1) * top).astype(kind)
                new[name] = swap(k, bufferView=add(pad(i, 4), 4, 34962), componentType=code, normalized=True)
            k = p['indices']
            i = read(k, 1)
            p['attributes'], p['indices'] = new, swap(k, bufferView=add(i.tobytes(), 0, 34963))
        for node in doc['nodes']:
            if node.get('mesh') == mesh_i:
                # First out of small numbers into metres, then wherever this copy stands.
                x, y, z, w = node.pop('rotation', (0, 0, 0, 1))
                turn = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
                turn = turn @ np.diag(node.pop('scale', (1, 1, 1)))
                move = np.array(node.pop('translation', (0, 0, 0))) + turn @ lo
                m = np.eye(4)
                m[:3, :3], m[:3, 3] = turn * step, move
                node['matrix'] = [float(v) for v in m.T.ravel()]
    for im in doc.get('images', []):
        v = views[im['bufferView']]
        im['bufferView'] = add(blob[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])
    doc['accessors'] = fresh
    for key in ('extensionsUsed', 'extensionsRequired'):
        doc[key] = sorted({*doc.get(key, []), 'KHR_mesh_quantization'})
    while len(out) % 4:
        out.append(0)
    doc['bufferViews'], doc['buffers'] = made, [{'byteLength': len(out)}]
    head = json.dumps(doc, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(out)) + struct.pack('<I4s', len(head), b'JSON') + head + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))
