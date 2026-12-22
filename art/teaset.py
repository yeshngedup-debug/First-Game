"""Builds the tea corner from free Poly Haven models (CC0: any use, no credit needed) as one light GLB.

blender -b --factory-startup --python art/teaset.py -- src/assets/teaset.glb

Each piece is downloaded once into art/.cache and checked, thinned to a phone's budget, set in place, and
painted into one shared texture with soft shading in the hollows, so it sits with the game's own look.
To build another group, change PIECES. Browse the models at https://polyhaven.com/models
"""
import hashlib
import json
import math
import os
import sys
import time
import urllib.request

import bmesh
import bpy
from mathutils import Matrix, Vector

OUT = sys.argv[sys.argv.index('--') + 1]
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache')
SIZE = 1024
# Poly Haven name, position in metres (y runs away from the viewer), turn in degrees, scale, most triangles.
PIECES = [
    ('chinese_tea_table', (0, 0, 0), 0, 1.15, 2000),
    ('chinese_stool', (-0.98, 0.05, 0), 82, 0.86, 1000),
    ('chinese_stool', (0.98, -0.08, 0), -97, 0.86, 1000),
    ('chinese_screen_panels', (0, 1.05, 0), 0, 1.35, 800),
    ('antique_ceramic_vase_01', (0.16, 0.14, 'top'), 20, 0.8, 900),
]
T0 = time.time()


def say(what):
    print(f'TEASET {time.time() - T0:5.1f}s {what}', flush=True)


def get(url, path=None, md5=None):
    if path and os.path.exists(path):
        data = open(path, 'rb').read()
    else:
        data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=60).read()
    if md5 and hashlib.md5(data).hexdigest() != md5:
        raise SystemExit(f'{url} arrived damaged. Delete {CACHE} and try again.')
    if path and not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f:
            f.write(data)
    return data


def fetch(name):
    """Downloads a model and its files; returns the path of its .gltf."""
    home = os.path.join(CACHE, name)
    listing = json.loads(get(f'https://api.polyhaven.com/files/{name}', os.path.join(home, 'files.json')))
    g = listing['gltf']['1k']['gltf']
    main = os.path.join(home, f'{name}.gltf')
    get(g['url'], main, g['md5'])
    for rel, f in g['include'].items():
        path = os.path.normpath(os.path.join(home, rel))
        if not path.startswith(home):
            raise SystemExit(f'{name} lists a file outside its folder: {rel}')
        get(f['url'], path, f['md5'])
    return main


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
top = 0.0
parts = []
for name, at, turn, scale, limit in PIECES:
    path = fetch(name)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.type != 'MESH':
            continue
        me = o.data
        me.transform(o.matrix_world)
        o.parent = None
        o.matrix_world = Matrix()
        me.calc_loop_triangles()
        n = len(me.loop_triangles)
        share = limit / len([q for q in new if q.type == 'MESH'])
        if n > share:
            m = o.modifiers.new('thin', 'DECIMATE')
            m.ratio = share / n
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier='thin')
        z = top if at[2] == 'top' else at[2]
        o.data.transform(Matrix.Translation((at[0], at[1], z)) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Scale(scale, 4))
        if name == 'chinese_tea_table':
            top = max(top, max(v.co.z for v in o.data.vertices))
        parts.append(o)
    say(f'{name} in place')

image = bpy.data.images.new('teaset', SIZE, SIZE)


def repaint(mat):
    """Keeps the piece's own colours, lifted and shaded the way the game paints its props."""
    nt = mat.node_tree
    src = next((n.image for n in nt.nodes if n.type == 'TEX_IMAGE' and n.image and 'diff' in n.image.name.lower()), None)
    nt.nodes.clear()
    L = nt.links.new
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = src
    uv = nt.nodes.new('ShaderNodeUVMap')
    uv.uv_map = 'own'
    L(uv.outputs[0], tex.inputs[0])
    hsv = nt.nodes.new('ShaderNodeHueSaturation')
    hsv.inputs['Saturation'].default_value = 1.2
    hsv.inputs['Value'].default_value = 1.55
    L(tex.outputs[0], hsv.inputs['Color'])
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.samples = 2
    ao.inputs['Distance'].default_value = 0.3
    shade = nt.nodes.new('ShaderNodeMapRange')
    for i, v in ((1, 0.2), (2, 0.95), (3, 0.42), (4, 1.0)):
        shade.inputs[i].default_value = v
    L(ao.outputs['AO'], shade.inputs[0])
    em = nt.nodes.new('ShaderNodeEmission')
    L(hsv.outputs[0], em.inputs[0])
    L(shade.outputs[0], em.inputs[1])
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    L(em.outputs[0], out.inputs[0])
    dst = nt.nodes.new('ShaderNodeTexImage')
    dst.image = image
    nt.nodes.active = dst


for mat in {s.material for o in parts for s in o.material_slots if s.material}:
    repaint(mat)
bpy.ops.object.select_all(action='DESELECT')
for o in parts:
    o.data.uv_layers[0].name = 'own'
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
main = bpy.context.view_layer.objects.active
me = main.data
me.uv_layers.new(name='all')
me.uv_layers.active = me.uv_layers['all']
me.uv_layers['all'].active_render = True
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.002)
bpy.ops.object.mode_set(mode='OBJECT')
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 24
bpy.ops.object.bake(type='EMIT', margin=4, use_clear=True)
say('painted')

final = bpy.data.materials.new('teaset')
if final.node_tree is None:
    final.use_nodes = True
nt = final.node_tree
shader = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
shader.inputs['Roughness'].default_value = 1
tex = nt.nodes.new('ShaderNodeTexImage')
tex.image = image
nt.links.new(tex.outputs[0], shader.inputs['Base Color'])
me.uv_layers.remove(me.uv_layers['own'])
me.materials.clear()
me.materials.append(final)
me.polygons.foreach_set('material_index', [0] * len(me.polygons))
image.pack()
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_image_format='JPEG', export_image_quality=86, export_animations=False, export_tangents=False)
me.calc_loop_triangles()
xs, ys, zs = zip(*(v.co for v in me.vertices))
say(f'saved: {len(me.loop_triangles)} triangles, x {min(xs):.2f}..{max(xs):.2f}, y {min(ys):.2f}..{max(ys):.2f}, z {min(zs):.2f}..{max(zs):.2f}, table top {top:.2f}')
