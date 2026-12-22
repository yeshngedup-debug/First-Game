"""Prints small things onto cards: model them, photograph them from above, and paint the photograph.

The trees use it for flowers and needles; the wolf only borrows the ink. Runs inside Blender.
"""
import os
import tempfile

import bpy
import numpy as np

from kit import DRAFT, srgb

studio = ink = None


def open_studio(dark=0.45):
    """Sets up the camera and ink. Call it once, after the script has cleared Blender; `dark` is how dark hollows print."""
    global studio, ink
    studio = bpy.data.scenes.new('studio')
    studio.render.engine = 'CYCLES'
    studio.cycles.device = 'CPU'
    studio.cycles.samples = 12 if DRAFT else 48
    studio.cycles.use_denoising = False
    studio.render.film_transparent = True
    studio.view_settings.view_transform = 'Standard'
    studio.render.image_settings.file_format = 'PNG'
    studio.render.image_settings.color_mode = 'RGBA'
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 1
    cam.location = (0, 0, 5)
    studio.collection.objects.link(cam)
    studio.camera = cam
    ink = bpy.data.materials.new('ink')
    if ink.node_tree is None:
        ink.use_nodes = True
    nt = ink.node_tree
    nt.nodes.clear()
    col = nt.nodes.new('ShaderNodeVertexColor')
    col.layer_name = 'c'
    hollow = nt.nodes.new('ShaderNodeAmbientOcclusion')
    hollow.samples = 4
    hollow.inputs['Distance'].default_value = 0.09
    fit = nt.nodes.new('ShaderNodeMapRange')
    fit.inputs[1].default_value, fit.inputs[2].default_value, fit.inputs[3].default_value = 0.15, 0.85, dark
    tone = nt.nodes.new('ShaderNodeVectorMath')
    tone.operation = 'SCALE'
    glow = nt.nodes.new('ShaderNodeEmission')
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    for a, b in ((hollow.outputs['AO'], fit.inputs[0]), (col.outputs[0], tone.inputs[0]), (fit.outputs[0], tone.inputs['Scale']), (tone.outputs[0], glow.inputs[0]), (glow.outputs[0], out.inputs[0])):
        nt.links.new(a, b)


class Press:
    """Collects coloured triangles for one photograph."""

    def __init__(self):
        self.v, self.f, self.c = [], [], []

    def add(self, pts, faces, cols):
        n = len(self.v)
        self.v += [tuple(p) for p in pts]
        self.f += [tuple(n + i for i in f) for f in faces]
        self.c += cols

    def shoot(self, size, backing=None):
        if backing:
            self.add([(-1, -1, -0.3), (1, -1, -0.3), (1, 1, -0.3), (-1, 1, -0.3)], [(0, 1, 2, 3)], [srgb(backing)] * 4)
        me = bpy.data.meshes.new('press')
        me.from_pydata(self.v, [], self.f)
        me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', [q for c in self.c for q in c])
        me.materials.append(ink)
        o = bpy.data.objects.new('press', me)
        studio.collection.objects.link(o)
        studio.render.resolution_x = studio.render.resolution_y = size
        with tempfile.TemporaryDirectory() as d:
            studio.render.filepath = os.path.join(d, 'p.png')
            bpy.ops.render.render(write_still=True, scene=studio.name)
            im = bpy.data.images.load(studio.render.filepath)
            px = np.array(im.pixels[:], dtype=np.float32).reshape(size, size, 4)
            bpy.data.images.remove(im)
        bpy.data.objects.remove(o)
        return px


def blend(a, b, t):
    return [p + (q - p) * t for p, q in zip(srgb(a), srgb(b))]


def bleed(px):
    """Carries colour out past the edges, so shrunken copies of the picture gain no dark rims."""
    rgb, a = px[..., :3].copy(), px[..., 3]
    have = a > 0.35
    rgb[~have] = 0
    fill = have.astype(np.float32)
    for _ in range(40):
        s, w = np.zeros_like(rgb), np.zeros_like(fill)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            s += np.roll(rgb * fill[..., None], (dy, dx), (0, 1))
            w += np.roll(fill, (dy, dx), (0, 1))
        new = (fill == 0) & (w > 0)
        rgb[new] = s[new] / w[new][:, None]
        fill[new] = 1
    rgb[fill == 0] = px[..., :3][have].mean(0)
    # Fully clear pixels would lose their colour when the file is packed, so none is quite clear.
    return np.dstack([rgb, np.maximum(a, 0.02)])
