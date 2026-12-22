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


def paint(image, name, dark, mid, light, grime, moss=0.0, cracks=0.0, edge=0.6, tone=0.3, stretch=None, bands=None, grade=None, alone=False):
    """Hand-painted look: broad colour patches, dark hollows, light worn edges, cracks and moss.

    `stretch` scales the patches per axis, for wood grain. `bands` is (axis, how many a metre), for rows of tiles.
    `grade` is (axis, from, to, colour, strength): a tint that fades out between two heights.
    With `alone` only the shape itself casts hollows, not what stands around it.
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
    if grade:
        xyz = node('ShaderNodeSeparateXYZ')
        L(geo.outputs['Position'], xyz.inputs[0])
        c = mix(mul(ramp(xyz.outputs[grade[0]], grade[1], grade[2], 1, 0), grade[4]), c, srgb(grade[3]))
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
    c = mix(mul(ramp(ao(0.035, True), 0.45, 0.95, 1, 0), mul(ramp(noise(9, 2), 0.3, 0.6, 0.35, 1), edge)), c, srgb(light))
    hollow = ramp(ao(0.32), 0.25, 0.95, 1, 0)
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
    zs = [v.co.z for v in me.vertices]
    say('saved: %d triangles, bottom %.3f, top %.3f' % (sum(count.values()), min(zs), max(zs)))
