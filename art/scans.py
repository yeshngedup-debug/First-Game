"""Fits scanned models from Poly Haven (CC0: any use, no credit needed) into the game.

    blender -b --factory-startup --python art/scans.py -- wild|wares [name ...]

Every piece is thinned to what the game can afford twice over, for near and far, unwrapped anew, and the full scan is
painted onto the thin one, so the detail that was cut away still catches the light. All pieces of a set share one
sheet of two pictures, laid in src/assets/sheets:

  <set>-c.webp   colour, with crevices darkened a little; the see-through channel says how rough a spot is, see `code`
  <set>-d.webp   which way each spot faces, x y z of the model itself, so it does not matter how it was unwrapped

The shapes go to src/assets/<set>.glb as `name` and `name_far`. Downloads are kept in art/.cache and checked. To change
a set, edit SETS; browse at https://polyhaven.com/models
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
import numpy as np
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import store  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]
SET, ONLY = ARGS[0], ARGS[1:]
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, '.cache')
T0 = time.time()

# our name: (Poly Haven name, which of its shapes, cell on the sheet, triangles near and far, longest side in metres or None to
# leave it, turn, options). `tint` colours it, `grey` takes its own colour out first, `lit` makes spots brighter than that glow after
# dark, `mean` is how light it should be on the whole, `sink` is the share of its height below ground, `lay` tips it over in degrees about x.
SETS = {
    'wild': (4096, 2048, {
        'crag1': ('boulder_01', None, 1024, 3600, 260, 3.4, 0, dict(grey=0.75, mean=0.22, sink=0.1)),
        'crag2': ('namaqualand_boulder_02', None, 1024, 3600, 260, 3.6, 0, dict(grey=0.8, mean=0.22, sink=0.05)),
        'crag3': ('namaqualand_boulder_03', None, 512, 2200, 200, 2.9, 0, dict(grey=0.8, mean=0.22, sink=0.1)),
        'crag4': ('namaqualand_boulder_05', None, 512, 2000, 180, 3.0, 0, dict(grey=0.8, mean=0.22, sink=0.12)),
        'crag5': ('rock_07', None, 512, 2000, 180, 2.4, 0, dict(grey=0.75, mean=0.2, sink=0.12)),
        'crag6': ('rock_09', None, 512, 2000, 180, 2.4, 0, dict(grey=0.75, mean=0.2, sink=0.12)),
        'stump1': ('tree_stump_01', None, 512, 2400, 260, 2.6, 0, dict(sink=0.12)),
        'stump2': ('tree_stump_02', None, 512, 2400, 260, 2.4, 0, dict(sink=0.12)),
        'trunk1': ('dead_tree_trunk', None, 512, 2200, 200, 4.4, 0, dict(mean=0.13, sink=0.1)),
        'trunk2': ('dead_tree_trunk_02', None, 512, 2600, 220, 4.0, 0, dict(mean=0.15, sink=0.06)),
        'roots': ('root_cluster_01', None, 512, 3000, 260, 3.2, 0, dict(sink=0.12)),
        **{f'moss{i + 1}': ('rock_moss_set_01', i, 256, 620, 70, None, 0, dict(grey=0.5, mean=0.21, sink=0.16)) for i in range(6)},
        **{f'pebble{i + 1}': ('rock_moss_set_02', i, 256, 520, 60, None, 0, dict(grey=0.5, mean=0.21, sink=0.16)) for i in range(6)},
    }),
    'wares': (4096, 4096, {
        'barrel': ('wine_barrel_01', None, 512, 1800, 200, None, 0, {}),
        'bucket': ('wooden_bucket_02', None, 256, 1100, 120, None, 0, {}),
        'crate': ('wooden_crate_01', None, 512, 900, 90, None, 0, {}),
        'basket': ('wicker_basket_01', None, 512, 1800, 180, None, 0, {}),
        'hamper': ('wicker_basket_02', None, 512, 2000, 200, None, 0, {}),
        'vase1': ('ceramic_vase_01', None, 256, 900, 90, None, 0, dict(grey=1, tint=(0.52, 0.72, 0.62))),
        'vase2': ('ceramic_vase_02', None, 256, 900, 90, None, 0, dict(grey=1, tint=(0.34, 0.5, 0.62))),
        'vase3': ('ceramic_vase_04', None, 256, 900, 90, None, 0, dict(grey=1, tint=(0.62, 0.4, 0.26))),
        'vase4': ('antique_ceramic_vase_01', None, 512, 1500, 120, None, 0, {}),
        'urn1': ('brass_vase_01', None, 512, 1500, 120, None, 0, {}),
        'urn2': ('brass_vase_03', None, 512, 1600, 120, None, 0, {}),
        'horse': ('horse_statue_01', None, 512, 3200, 240, None, 0, dict(grey=1, tint=(0.5, 0.72, 0.6))),
        'lion': ('lion_head', None, 512, 3200, 240, None, 0, {}),
        'fire': ('stone_fire_pit', None, 512, 1800, 160, None, 0, {}),
        'lantern': ('wooden_lantern_01', None, 512, 1800, 140, None, 0, {}),
        'rack': ('katana_stand_01', None, 256, 900, 90, None, 0, {}),
        'sabre': ('antique_katana_01', None, 512, 1500, 120, None, 0, {}),
        'books': ('book_encyclopedia_set_01', None, 512, 900, 60, None, 0, {}),
        'armchair': ('chinese_armchair', None, 512, 2600, 220, None, 0, {}),
        'cabinet': ('chinese_cabinet', None, 1024, 3200, 260, None, 0, {}),
        'commode': ('chinese_commode', None, 1024, 2400, 200, None, 0, {}),
        'altar': ('chinese_console_table', None, 512, 2000, 180, None, 0, {}),
        'daybed': ('chinese_sofa', None, 1024, 3000, 240, None, 0, {}),
        'stool': ('chinese_stool', None, 512, 1400, 140, None, 0, {}),
        'table': ('chinese_tea_table', None, 1024, 2200, 200, None, 0, {}),
        'screen': ('chinese_screen_panels', None, 1024, 1200, 100, None, 0, {}),
        'palace_lamp': ('chinese_chandelier', None, 1024, 4200, 320, None, 0, dict(lit=0.62)),
        'tea': ('tea_set_01', None, 512, 2600, 200, None, 0, {}),
        'wheel': ('spinning_wheel_01', None, 512, 3000, 260, None, 0, {}),
    }),
}
WIDE, HIGH, PIECES = SETS[SET]
EDGE = 4


def say(what):
    print(f'SCAN {time.time() - T0:5.1f}s {what}', flush=True)


def get(url, path, md5=None):
    if os.path.exists(path):
        data = open(path, 'rb').read()
    else:
        data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=600).read()
    if md5 and hashlib.md5(data).hexdigest() != md5:
        raise SystemExit(f'{url} arrived damaged. Delete {path} and try again.')
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f:
            f.write(data)
    return data


def fetch(name):
    """Downloads a model and its files; returns the path of its .gltf."""
    home = os.path.join(CACHE, name)
    g = json.loads(get(f'https://api.polyhaven.com/files/{name}', os.path.join(home, 'files.json')))['gltf']['1k']['gltf']
    main = os.path.join(home, f'{name}.gltf')
    get(g['url'], main, g['md5'])
    for rel, f in g['include'].items():
        path = os.path.normpath(os.path.join(home, rel))
        if not path.startswith(home + os.sep):
            raise SystemExit(f'{name} lists a file outside its folder: {rel}')
        get(f['url'], path, f['md5'])
    return main


def reach(socket):
    """The picture that feeds a socket, however many steps back it stands, and which of its channels."""
    ch, seen = None, 0
    while socket.is_linked and seen < 12:
        link, seen = socket.links[0], seen + 1
        n = link.from_node
        if n.type == 'TEX_IMAGE':
            return n, ch
        if n.type in ('SEPARATE_COLOR', 'SEPRGB'):
            ch = link.from_socket.name
        socket = next((i for i in n.inputs if i.is_linked), None)
        if socket is None:
            return None, None
    return None, None


def show(mat, what, opt):
    """Makes a material give off one of its own qualities, to be caught by the bake: 'colour' or 'finish' (roughness, metal)."""
    nt = mat.node_tree
    b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    em = nt.nodes.new('ShaderNodeEmission')
    L = nt.links.new
    if what == 'colour':
        s = b.inputs['Base Color']
        if s.is_linked:
            L(s.links[0].from_socket, em.inputs[0])
        else:
            em.inputs[0].default_value = s.default_value
    else:
        c = nt.nodes.new('ShaderNodeCombineColor')
        for i, k in enumerate(('Roughness', 'Metallic')):
            s = b.inputs[k]
            if s.is_linked:
                L(s.links[0].from_socket, c.inputs[i])
            else:
                c.inputs[i].default_value = s.default_value
        L(c.outputs[0], em.inputs[0])
    old = out.inputs[0].links[0].from_socket if out.inputs[0].is_linked else None
    L(em.outputs[0], out.inputs[0])
    return lambda: (nt.links.new(old, out.inputs[0]) if old else None, nt.nodes.remove(em))


def pick(*obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[-1]


def thin(o, limit):
    o.data.calc_loop_triangles()
    n = len(o.data.loop_triangles)
    if n > limit:
        m = o.modifiers.new('thin', 'DECIMATE')
        m.ratio = limit / n
        pick(o)
        bpy.ops.object.modifier_apply(modifier='thin')


def patches(o):
    """Cuts a rugged shape along a few long seams: each face goes with the way its surroundings look, and crumbs join their neighbours."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    n = np.array([f.normal * max(f.calc_area(), 1e-9) for f in bm.faces])
    a, b = np.array([[e.link_faces[0].index, e.link_faces[1].index] for e in bm.edges if len(e.link_faces) == 2]).T
    for _ in range(24):
        m = n.copy()
        np.add.at(m, a, n[b])
        np.add.at(m, b, n[a])
        n = m / 3
    way = np.stack((n[:, 0], -n[:, 0], n[:, 1], -n[:, 1], n[:, 2], -n[:, 2]), 1).argmax(1)
    for _ in range(12):
        # Connected faces that look the same way get one number.
        mark = np.arange(len(way))
        same = way[a] == way[b]
        while True:
            low = np.minimum(mark[a[same]], mark[b[same]])
            old = mark.copy()
            np.minimum.at(mark, a[same], low)
            np.minimum.at(mark, b[same], low)
            mark = mark[mark]
            if (mark == old).all():
                break
        size = np.bincount(mark, minlength=len(way))
        crumb = size[mark] < max(8, len(way) * 0.03)
        if not crumb.any():
            break
        votes = np.zeros((len(way), 6))
        for p, q in ((a, b), (b, a)):
            use = (mark[p] != mark[q]) & crumb[p]
            np.add.at(votes, (mark[p[use]], way[q[use]]), size[mark[q[use]]] ** 0.5)
        fit = votes[mark].argmax(1)
        way = np.where(crumb & (votes[mark].sum(1) > 0), fit, way)
    for e in bm.edges:
        e.seam = bool(len(e.link_faces) != 2 or way[e.link_faces[0].index] != way[e.link_faces[1].index])
    bm.to_mesh(o.data)
    bm.free()


class Shape:
    """What `store` wants of a mesh: one row a corner, those that agree shared."""

    def __init__(self, name, o, cell, turn):
        self.name = name
        me = o.data
        me.calc_loop_triangles()
        at = np.empty(len(me.loop_triangles) * 3, np.int32)
        me.loop_triangles.foreach_get('loops', at)
        p = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', p)
        v = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get('vertex_index', v)
        n = np.empty(len(me.loops) * 3, np.float32)
        me.corner_normals.foreach_get('vector', n)
        uv = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers.active.data.foreach_get('uv', uv)
        x, y, w = cell
        uv = np.clip(uv.reshape(-1, 2)[at], 0, 1) * (w - 2 * EDGE) + EDGE
        # Pictures are read from the top, Blender counts from the bottom.
        uv = np.stack(((x + uv[:, 0]) / WIDE, (y + w - uv[:, 1]) / HIGH), 1)
        rows = np.concatenate((np.round(p.reshape(-1, 3)[v[at]], 5), np.round(n.reshape(-1, 3)[at], 2), np.round(uv, 6)), 1)
        rows, f = np.unique(rows, axis=0, return_inverse=True)
        self.p, self.n, self.uv = rows[:, :3], rows[:, 3:6], rows[:, 6:]
        self.f = f.reshape(-1, 3)
        self.c = np.zeros((len(rows), 4))

    def whole(self):
        return self.p, self.n, self.uv, self.c, self.f


def bake(kind, high, low, size, **k):
    im = bpy.data.images.new('to', size, size, alpha=False, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    mat = bpy.data.materials.new('to')
    if mat.node_tree is None:
        mat.use_nodes = True
    t = mat.node_tree.nodes.new('ShaderNodeTexImage')
    t.image = im
    mat.node_tree.nodes.active = t
    low.data.materials.clear()
    low.data.materials.append(mat)
    pick(high, low)
    bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=k.pop('out'), margin=6, margin_type='EXTEND', use_clear=True, **k)
    a = np.empty(size * size * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    bpy.data.materials.remove(mat)
    return a.reshape(size, size, 4)[::-1, :, :3]


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c < 0.0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-6), 1 / 2.4) - 0.055)


def code(rough, metal, glow):
    """One number for how a spot takes the light: up to 0.42 plain and ever rougher, from 0.55 to 0.94 the same for metal, 1 for lamps."""
    return np.where(glow > 0.5, 1.0, np.where(metal > 0.5, 0.55 + 0.39 * rough, 0.42 * rough))


def places():
    """Finds each piece a square of its own, the largest first."""
    grid = np.zeros((HIGH // 256, WIDE // 256), bool)
    out = {}
    for name, q in sorted(PIECES.items(), key=lambda i: -i[1][2]):
        n = q[2] // 256
        spot = next(((x, y) for y in range(0, grid.shape[0] - n + 1, n) for x in range(0, grid.shape[1] - n + 1, n) if not grid[y:y + n, x:x + n].any()), None)
        if spot is None:
            raise SystemExit(f'no room left on the sheet for {name}')
        grid[spot[1]:spot[1] + n, spot[0]:spot[0] + n] = True
        out[name] = (spot[0] * 256, spot[1] * 256, q[2])
    return out


def sheet(kind):
    path = os.path.join(ROOT, 'src/assets/sheets', f'{SET}-{kind}.webp')
    if ONLY and os.path.exists(path):
        im = bpy.data.images.load(path, check_existing=False)
        im.colorspace_settings.name = 'Non-Color'
        im.alpha_mode = 'CHANNEL_PACKED'
        a = np.empty(WIDE * HIGH * 4, np.float32)
        im.pixels.foreach_get(a)
        bpy.data.images.remove(im)
        return a.reshape(HIGH, WIDE, 4)[::-1].copy()
    a = np.full((HIGH, WIDE, 4), 0.5, np.float32)
    return a


def write(a, kind, q):
    im = bpy.data.images.new('sheet', WIDE, HIGH, alpha=True)
    im.colorspace_settings.name = 'Non-Color'
    im.alpha_mode = 'CHANNEL_PACKED'
    im.pixels.foreach_set(a[::-1].astype(np.float32).ravel())
    sc = bpy.context.scene.render.image_settings
    sc.file_format, sc.color_mode, sc.quality = 'WEBP', 'RGBA' if kind == 'c' else 'RGB', q
    path = os.path.join(ROOT, 'src/assets/sheets', f'{SET}-{kind}.webp')
    im.file_format = 'WEBP'
    im.save(filepath=path, quality=q)
    bpy.data.images.remove(im)
    say(f'{path}: {os.path.getsize(path) / 1e6:.2f} MB')


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.view_settings.view_transform = 'Standard'
cells = places()
colour, facing = sheet('c'), sheet('d')
shapes = []
for name, (slug, which, size, near, far, span, turn, opt) in PIECES.items():
    if ONLY and name not in ONLY:
        continue
    bpy.ops.import_scene.gltf(filepath=fetch(slug))
    obs = sorted((o for o in scene.objects if o.type == 'MESH'), key=lambda o: o.name)
    if which is not None:
        obs = [obs[which]]
    for o in obs:
        o.shape_key_clear()
        o.data = o.data.copy()
        o.data.transform(o.matrix_world)
        o.parent = None
        o.matrix_world = Matrix()
    pick(*obs)
    if len(obs) > 1:
        bpy.ops.object.join()
    high = bpy.context.view_layer.objects.active
    for o in [o for o in scene.objects if o is not high]:
        bpy.data.objects.remove(o)
    high.data.transform(Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Rotation(math.radians(opt.get('lay', 0)), 4, 'X'))
    co = np.array([v.co for v in high.data.vertices])
    lo, hi = co.min(0), co.max(0)
    k = span / max(hi - lo) if span else 1
    high.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2] - (hi[2] - lo[2]) * opt.get('sink', 0))))
    big = max(hi - lo) * k
    low = high.copy()
    low.data = high.data.copy()
    scene.collection.objects.link(low)
    # Corners that were cut apart for the scan's own picture are joined again before anything is thinned.
    pick(low)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=big * 1e-5)
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.mode_set(mode='OBJECT')
    thin(low, near)
    while low.data.uv_layers:
        low.data.uv_layers.remove(low.data.uv_layers[0])
    low.data.uv_layers.new(name='sheet')
    if SET == 'wild':
        patches(low)
    pick(low)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    if SET == 'wild':
        bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', margin=6 / size)
        bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.average_islands_scale()
        bpy.ops.uv.pack_islands(margin=8 / size, rotate=True)
    else:
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=6 / size, area_weight=0.6)
    bpy.ops.object.mode_set(mode='OBJECT')
    pick(low)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(48))
    out = big * 0.012
    scene.cycles.samples = 1
    mats = [m for m in {s.material for s in high.material_slots} if m]
    undo = [show(m, 'colour', opt) for m in mats]
    c = bake('EMIT', high, low, size, out=out)
    for u in undo:
        u()
    undo = [show(m, 'finish', opt) for m in mats]
    fin = bake('EMIT', high, low, size, out=out)
    for u in undo:
        u()
    d = bake('NORMAL', high, low, size, out=out, normal_space='OBJECT', normal_r='POS_X', normal_g='POS_Z', normal_b='NEG_Y')
    scene.cycles.samples = 12
    ao = bake('AO', high, low, size, out=out)[:, :, :1]
    lum = c @ np.array((0.2126, 0.7152, 0.0722), np.float32)
    glow = np.zeros_like(lum)
    if 'lit' in opt:
        glow = (srgb(lum) > opt['lit']).astype(np.float32)
    if 'grey' in opt:
        c = c + (lum[:, :, None] - c) * opt['grey']
    if 'mean' in opt:
        c = c * opt['mean'] / max(1e-3, float(lum[lum > 1e-4].mean()))
    c = c * np.array(opt.get('tint', (1, 1, 1)), np.float32) * (0.45 + 0.55 * np.clip(ao * 1.15, 0, 1))
    x, y, w = cells[name]
    colour[y:y + w, x:x + w, :3] = srgb(c)
    colour[y:y + w, x:x + w, 3] = code(np.round(np.clip(fin[:, :, 0], 0.03, 1) * 24) / 24, fin[:, :, 1], glow)
    facing[y:y + w, x:x + w, :3] = np.clip(d, 0, 1)
    shapes.append(Shape(name, low, cells[name], turn))
    thin(low, far)
    shapes.append(Shape(f'{name}_far', low, cells[name], turn))
    say(f'{name}: {big:.2f} m, mean colour {srgb(c.reshape(-1, 3).mean(0)).round(2)}, rough {fin[:, :, 0].mean():.2f}, metal {fin[:, :, 1].mean():.2f}')
    for o in list(scene.objects):
        bpy.data.objects.remove(o)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
os.makedirs(os.path.join(ROOT, 'src/assets/sheets'), exist_ok=True)
write(colour, 'c', 88)
write(facing, 'd', 90)
if not ONLY:
    store(os.path.join(ROOT, 'src/assets', f'{SET}.glb'), shapes, 'art/scans.py')
