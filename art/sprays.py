"""Prints the leaves of the world: two sheets of sprays, modelled leaf by leaf and photographed from above.

    blender -b --factory-startup --python art/sprays.py -- src/assets/sheets [trees|herbs] [name ...]

Each sheet is 4 by 4 sprays and comes as two pictures: `-c` holds colour and outline, `-d` which way each spot leans
(red, green) and how open it lies (blue). A spray grows from the middle of its lower edge towards the top. With names
only those sprays are printed again, over the sheet that is there. Order: see TREES and HERBS at the end; the game
finds them by number (src/world/grove.ts).
"""
import math
import os
import random
import sys
import tempfile

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, say, srgb
from press import blend, bleed

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT, SHEET, ONLY = ARGS[0], ARGS[1], ARGS[2:]
CELL = 256 if DRAFT else 512
bpy.ops.wm.read_factory_settings(use_empty=True)
V = Vector
UP = V((0, 0, 1))
rng = random.Random(11)

# The studio: a camera above a square metre, and two inks that show colour or shape. ----------------------------
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 8 if DRAFT else 28
scene.cycles.use_denoising = False
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.resolution_x = scene.render.resolution_y = CELL
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 1
cam.location = (0, 0, 5)
scene.collection.objects.link(cam)
scene.camera = cam


def ink(name):
    m = bpy.data.materials.new(name)
    if m.node_tree is None:
        m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    glow, out = nt.nodes.new('ShaderNodeEmission'), nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(glow.outputs[0], out.inputs[0])
    return m, nt, glow.inputs[0]


tint, nt, to = ink('tint')
col = nt.nodes.new('ShaderNodeVertexColor')
col.layer_name = 'c'
nt.links.new(col.outputs[0], to)
form, nt, to = ink('form')
geo, part, half, hollow, both = (nt.nodes.new('ShaderNode' + k) for k in ('NewGeometry', 'SeparateXYZ', 'VectorMath', 'AmbientOcclusion', 'CombineColor'))
half.operation = 'MULTIPLY_ADD'
half.inputs[1].default_value = half.inputs[2].default_value = (0.5, 0.5, 0.5)
hollow.samples = 6
hollow.inputs['Distance'].default_value = 0.12
for a, b in ((geo.outputs['Normal'], half.inputs[0]), (half.outputs[0], part.inputs[0]), (part.outputs[0], both.inputs[0]), (part.outputs[1], both.inputs[1]), (hollow.outputs['AO'], both.inputs[2]), (both.outputs[0], to)):
    nt.links.new(a, b)


class Press:
    """Collects coloured faces for one spray."""

    def __init__(self):
        self.v, self.f, self.c = [], [], []

    def add(self, pts, faces, cols):
        n = len(self.v)
        self.v += [tuple(p) for p in pts]
        self.f += [tuple(n + i for i in f) for f in faces]
        self.c += cols

    def shoot(self):
        me = bpy.data.meshes.new('press')
        me.from_pydata(self.v, [], self.f)
        me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', [q for c in self.c for q in c])
        o = bpy.data.objects.new('press', me)
        scene.collection.objects.link(o)
        got = []
        for m, view in ((tint, 'Standard'), (form, 'Raw')):
            me.materials.clear()
            me.materials.append(m)
            scene.view_settings.view_transform = view
            with tempfile.TemporaryDirectory() as d:
                scene.render.filepath = os.path.join(d, 'p.png')
                bpy.ops.render.render(write_still=True)
                im = bpy.data.images.load(scene.render.filepath)
                im.colorspace_settings.name = 'Non-Color'
                got.append(np.array(im.pixels[:], dtype=np.float32).reshape(CELL, CELL, 4))
                bpy.data.images.remove(im)
        bpy.data.objects.remove(o)
        return [bleed(q) for q in got]


# Parts of plants. Each takes a place, the way it points (d) and the way its face looks (n). ---------------------
def rand(a, b):
    return rng.uniform(a, b)


def near(d, s=0.3):
    """A direction close to d."""
    return (d + V((rand(-s, s), rand(-s, s), rand(-s, s)))).normalized()


def frame(at, d, n):
    """Local axes: x along d, z as near to n as it goes."""
    d = d.normalized()
    s = n.cross(d)
    s = s.normalized() if s.length > 1e-5 else d.orthogonal().normalized()
    m = Matrix((d, s, d.cross(s))).transposed().to_4x4()
    m.translation = at
    return m


def stick(p, a, b, r, dark='#4c3330', pale='#80604f', thin=0.6):
    d = (b - a).normalized()
    s = d.cross(UP).normalized() * r
    u = UP * r
    p.add([a - s, a + u, a + s, b - s * thin, b + u * thin, b + s * thin], [(0, 1, 4, 3), (1, 2, 5, 4)], [srgb(dark), srgb(pale), srgb(dark)] * 2)


def stem(p, pts, r, dark, pale, thin=0.3):
    n = len(pts) - 1
    for i in range(n):
        k = 1 - (1 - thin) * i / n
        stick(p, pts[i], pts[i + 1], r * k, dark, pale, (1 - (1 - thin) * (i + 1) / n) / k)


def bend(a, d, L, n=6, droop=0.0, sway=0.0):
    """A path of n steps from a towards d, sinking or swaying as it goes."""
    out, d = [a], d.normalized()
    for i in range(n):
        d = (d + V((sway * math.sin(i * 1.7 + a.x * 9) / n, 0, -droop / n))).normalized()
        out.append(out[-1] + d * (L / n))
    return out


def blade(p, at, d, n, L, w, base, tip, rib=None, fold=0.35, droop=0.25, rows=((0.0, 0.12), (0.18, 0.75), (0.42, 1.0), (0.7, 0.72), (0.88, 0.36)), wave=0.0):
    """A leaf of any plain outline, folded along its middle and nodding at the tip. rows: (along, share of the width)."""
    m = frame(at, d, n)
    pts, cols = [], []
    ribc = srgb(rib) if rib else None
    for i, (t, q) in enumerate(rows):
        z = -droop * L * t * t
        c = blend(base, tip, t)
        ruff = wave * w * (1 if i % 2 else -1)
        for s in (-1, 0, 1):
            pts.append(m @ V((L * t, s * q * w, z + abs(s) * q * w * fold + (ruff if s else 0))))
            cols.append([a * (0.84 if s < 0 else 1) for a in c[:3]] + [1] if s or not ribc else ribc)
    pts.append(m @ V((L, 0, -droop * L)))
    cols.append(blend(base, tip, 1))
    k = len(rows)
    f = [(i * 3 + s, i * 3 + s + 1, i * 3 + s + 4, i * 3 + s + 3) for i in range(k - 1) for s in (0, 1)] + [(k * 3 - 3, k * 3 - 2, k * 3), (k * 3 - 2, k * 3 - 1, k * 3)]
    p.add(pts, f, cols)


def flower(p, at, n, r, heart, rim, petals=5, wide=0.4, notch=0.1, cup=(0.12, 0.5), core='#ffd35c', stamens=7):
    m = frame(at, n.orthogonal(), n) @ Matrix.Rotation(rand(0, math.tau), 4, 'Z')
    for i in range(petals):
        q = m @ Matrix.Rotation(i * math.tau / petals, 4, 'Z') @ Matrix.Rotation(-rand(*cup), 4, 'Y')
        rows = [(0.06, 0.12 * wide, 0), (0.4, 0.75 * wide, -0.03), (0.74, wide, 0.02), (0.98, 0.6 * wide, 0.09)]
        pts, cols = [], []
        for x, w, z in rows:
            for s in (-1, 0, 1):
                pts.append(q @ V(((x - (notch if s == 0 and x > 0.9 else 0)) * r, s * w * r, (z + abs(s) * 0.09) * r)))
                cols.append(blend(heart, rim, min(1, x * 1.15) ** 0.8))
        p.add(pts, [(j * 3 + s, j * 3 + 3 + s, j * 3 + 4 + s, j * 3 + 1 + s) for j in range(3) for s in (0, 1)], cols)
    for i in range(stamens):
        a = i * 2.4 + rng.random()
        e = m @ V((math.cos(a) * r * 0.3, math.sin(a) * r * 0.3, r * 0.3))
        s = r * 0.055
        p.add([e + V((-s, -s, 0)), e + V((s, -s, 0)), e + V((s, s, 0)), e + V((-s, s, 0))], [(0, 1, 2, 3)], [srgb(core)] * 4)


def bud(p, at, d, r, c):
    m = frame(at, d, UP)
    ring = [m @ V((r * 0.7, math.cos(a) * r * 0.55, math.sin(a) * r * 0.55)) for a in (i * math.tau / 6 for i in range(6))]
    p.add([m @ V((0, 0, 0)), *ring, m @ V((r * 1.6, 0, 0))], [(0, 1 + i, 1 + (i + 1) % 6) for i in range(6)] + [(7, 1 + (i + 1) % 6, 1 + i) for i in range(6)], [blend(c, '#5a2030', 0.5)] + [srgb(c)] * 6 + [blend(c, '#ffffff', 0.4)])


def lobed(p, at, d, n, r, vein, mid, tip, fingers):
    """A leaf of pointed fingers, bright along its veins, on a red stalk."""
    m = frame(at, d, n)
    pts, cols = [m @ V((0, 0, 0))], [srgb(vein)]
    for a, L in fingers:
        long = L > 0.45
        pts.append(m @ V((math.cos(a) * L * r, math.sin(a) * L * r, (-0.14 if long else 0.06) * r)))
        cols.append(srgb(tip) if long else srgb(mid))
    k = len(fingers)
    p.add(pts, [(0, i, i + 1) for i in range(1, k)], cols)
    s = r * 0.03
    p.add([m @ V((0, -s, 0)), m @ V((0, s, 0)), m @ V((-0.55 * r, s, -0.05 * r)), m @ V((-0.55 * r, -s, -0.05 * r))], [(0, 1, 2, 3)], [srgb('#8a2a1c')] * 4)


PALM = ((-2.35, 0.38), (-1.98, 0.24), (-1.55, 0.72), (-1.2, 0.32), (-0.78, 0.94), (-0.4, 0.36), (0, 1.0), (0.4, 0.36), (0.78, 0.94), (1.2, 0.32), (1.55, 0.72), (1.98, 0.24), (2.35, 0.38))


def fan(p, at, d, n, r, shade):
    """A ginkgo leaf: a fan on a stalk, split in the middle and frilled along its edge."""
    m = frame(at, d, n)
    root, mid, rim = blend('#a98a26', '#d0aa34', shade), blend('#cf9418', '#f2c843', shade), blend('#dc9e1c', '#ffec94', shade)
    pts, cols = [m @ V((0, 0, 0))], [root]
    for k in range(11):
        a = (k - 5) * 0.225
        L = r * (0.98 + 0.07 * (k % 2)) * (0.7 if k == 5 else 1)
        for q, c in ((0.5, mid), (1.0, rim)):
            pts.append(m @ V((math.cos(a) * L * q, math.sin(a) * L * q, (0.1 * (k % 2) - 0.12 * abs(k - 5) / 5) * r * q)))
            cols.append(c)
    p.add(pts, [(0, 1 + k * 2, 3 + k * 2) for k in range(10)] + [(1 + k * 2, 2 + k * 2, 4 + k * 2, 3 + k * 2) for k in range(10)], cols)
    s = r * 0.035
    p.add([m @ V((0.02 * r, -s, 0)), m @ V((0.02 * r, s, 0)), m @ V((-0.6 * r, s, -0.05 * r)), m @ V((-0.6 * r, -s, -0.05 * r))], [(0, 1, 2, 3)], [srgb('#a8842a')] * 4)


def tuft(p, at, d, r, shade, n=60, c=('#1d4030', '#2f6240', '#3c7446', '#7aa656', '#64954e', '#b4cf74')):
    """Pine needles bursting from the end of a twig."""
    d = d.normalized()
    x = d.orthogonal().normalized()
    y = d.cross(x)
    for i in range(n):
        a, w = i * 2.39996, 0.2 + 1.1 * math.sqrt((i + 0.5) / n)
        e = (d * math.cos(w) + (x * math.cos(a) + y * math.sin(a)) * math.sin(w)).normalized()
        L = r * rand(0.75, 1.1)
        s = e.cross(UP if abs(e.z) < 0.9 else V((1, 0, 0))).normalized() * r * 0.028
        k = min(1, max(0, shade + rand(-0.22, 0.22)))
        b = at - d * r * 0.35 * rng.random()
        mid = blend(c[2], c[3], k)
        p.add([b - s, b + s, b + e * L * 0.7 + s * 0.8, b + e * L, b + e * L * 0.7 - s * 0.8], [(0, 1, 2, 3, 4)], [blend(c[0], c[1], k)] * 2 + [mid, blend(c[4], c[5], k), mid])


def needles(p, a, b, r, shade, dark=('#17413c', '#28594e'), pale=('#3c7463', '#7fae93')):
    """A flat fir twig, needles standing off both sides."""
    stick(p, a, b, 0.004)
    d = (b - a).normalized()
    s = d.cross(UP).normalized()
    n = max(6, round((b - a).length / 0.0085))
    for i in range(n):
        t = i / n
        for q in (-1, 1):
            e = (d * rand(0.55, 0.9) + s * q + V((0, 0, rand(-0.3, 0.3)))).normalized()
            L = r * (1 - 0.45 * t) * rand(0.8, 1.1)
            k = min(1, max(0, shade + rand(-0.25, 0.25)))
            o, w = a + (b - a) * t, d * 0.0034
            p.add([o - w, o + w, o + e * L + w * 0.3, o + e * L - w * 0.3], [(0, 1, 2, 3)], [blend(*dark, k)] * 2 + [blend(*pale, k)] * 2)


def snow(p, at, r, long, d):
    """Snow caught on a bough: a few soft heaps run together."""
    s = d.cross(UP).normalized()
    for i in range(5):
        t = (i - 2) / 2
        q = r * (0.72 - 0.3 * abs(t)) * rand(0.7, 1.15)
        c = at + d * t * r * long * 0.85 + s * rand(-0.35, 0.35) * r
        pts, cols = [c + V((0, 0, q * 0.55))], [srgb('#ffffff')]
        for k, (o, z) in enumerate(((0.6, 0.4), (1.0, 0.0))):
            for j in range(12):
                a = j * math.tau / 12
                w = o * q * (1 + 0.55 * noise.noise(c * 23 + V((math.cos(a), math.sin(a), 0)) * 1.9))
                pts.append(c + d * math.cos(a) * w * 1.2 + s * math.sin(a) * w + V((0, 0, z * q)))
                cols.append(srgb(('#fbfdff', '#c4d9ea')[k]))
        p.add(pts, [(0, 1 + j, 1 + (j + 1) % 12) for j in range(12)] + [(1 + j, 13 + j, 13 + (j + 1) % 12, 1 + (j + 1) % 12) for j in range(12)], cols)


# Boughs ---------------------------------------------------------------------------------------------------------
def boughlet(p, seed, spread=0.42, forks=5, dark='#43302b', pale='#7d6153', r=0.011, reach=0.88):
    """A twig and its forks filling the square. Gives the places leaves may grow: (place, direction, how far out)."""
    q = random.Random(seed)
    main = [V((0, -0.5, 0))]
    turn = q.choice((-1, 1))
    for i in range(6):
        main.append(main[-1] + V((0.035 * turn * math.sin(i * 1.9 + seed), reach / 6.4, q.uniform(-0.01, 0.02))))
    stem(p, main, r, dark, pale)
    spots = []
    for i in range(forks * 2):
        t = 0.14 + 0.72 * i / (forks * 2 - 1)
        s = 1 if (i + (seed & 1)) % 2 else -1
        k = min(int(t * 6), 5)
        a = main[k].lerp(main[k + 1], t * 6 - k)
        L = spread * (0.6 + 0.5 * math.sin(math.pi * min(1, t * 1.05)) - 0.22 * t) * q.uniform(0.85, 1.05)
        d = V((s * 0.95, 0.42 + 0.35 * t + q.uniform(-0.12, 0.12), q.uniform(-0.1, 0.18))).normalized()
        path = bend(a, d, L, 4)
        stem(p, path, r * 0.55, dark, pale)
        spots += [(path[j], (path[j] - path[j - 1]).normalized(), j / 4) for j in (1, 2, 3, 4)]
    spots += [(main[j], (main[j] - main[j - 1]).normalized(), 0.3 + j / 9) for j in range(2, 7)]
    return spots


def blossom(seed):
    p = Press()
    for at, d, t in boughlet(p, seed, 0.38, 6, '#3a2624', '#7a5850'):
        for i in range(5 if t > 0.4 else 3):
            e = at + V((rand(-0.055, 0.055), rand(-0.05, 0.05), rand(0.0, 0.05)))
            k = rng.random()
            flower(p, e, V((rand(-0.7, 0.7) + d.x * 0.4, rand(-0.6, 0.6) + d.y * 0.3, 1)), rand(0.036, 0.05), blend_hex('#d9587f', '#ef8fae', k), blend_hex('#f7bccd', '#fff6f7', k))
        if rng.random() < 0.55:
            bud(p, at + V((rand(-0.05, 0.05), rand(-0.05, 0.05), 0.03)), near(d, 0.8), 0.014, '#e2658c')
        if rng.random() < 0.28:
            blade(p, at, near(d, 0.6), UP, rand(0.07, 0.1), 0.018, '#8a5a3c', '#a9a052')
    return p


def blend_hex(a, b, t):
    a, b = (tuple(int(q[i:i + 2], 16) for i in (1, 3, 5)) for q in (a, b))
    return '#%02x%02x%02x' % tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def pine(seed):
    p = Press()
    for at, d, t in boughlet(p, seed, 0.36, 5, '#5a3d2a', '#94694a', 0.012, 0.84):
        if t < 0.45:
            continue
        for _ in range(2 if t > 0.9 else 1):
            tuft(p, at + V((rand(-0.02, 0.02), rand(-0.02, 0.02), 0.02)), near(d + V((0, 0.2, 0.45)), 0.3), rand(0.105, 0.135), rng.random())
    return p


def maple(seed):
    p = Press()
    for at, d, t in boughlet(p, seed, 0.4, 6, '#4a2620', '#8a4c3a'):
        for i in range(5):
            k = rng.random()
            e = at + V((rand(-0.055, 0.055), rand(-0.05, 0.05), rand(-0.02, 0.05)))
            hot = k ** 1.5
            lobed(p, e, near(d + V((0, 0, -0.25)), 0.7), V((rand(-0.6, 0.6), rand(-0.5, 0.5), 1)), rand(0.056, 0.08), blend_hex('#c7331f', '#ffa045', hot), blend_hex('#7f1119', '#c43a1e', k), blend_hex('#a81a1c', '#ef7030', hot), PALM)
    return p


def ginkgo(seed):
    p = Press()
    for at, d, t in boughlet(p, seed, 0.39, 6, '#5a4c3c', '#93806a'):
        for i in range(4):
            a = rand(0, math.tau)
            fan(p, at + V((rand(-0.03, 0.03), rand(-0.03, 0.03), rand(-0.01, 0.05))), V((math.cos(a), math.sin(a) + 0.3, -0.15)), V((rand(-0.6, 0.6), rand(-0.6, 0.6), 1)), rand(0.052, 0.07), rng.random())
    return p


LANCE = ((0.0, 0.1), (0.12, 0.62), (0.32, 1.0), (0.6, 0.8), (0.84, 0.4))


def bamboo(seed):
    p = Press()
    # Few forks and long leaves: each blade should read against the sky, as in an ink painting.
    for at, d, t in boughlet(p, seed, 0.3, 3, '#5f7a36', '#9ab85a', 0.007, 0.66):
        if t < 0.7:
            continue
        for i in range(6):
            turn = (i - 2.5) * 0.42 + rand(-0.15, 0.15)
            k = rng.random()
            blade(p, at + V((0, 0, rand(-0.02, 0.05))), Matrix.Rotation(turn, 3, 'Z') @ near(d, 0.15), near(UP, 0.45), rand(0.22, 0.31), 0.0195, blend_hex('#3a6b2e', '#5f9038', k), blend_hex('#7fae46', '#c4db7c', k), '#a8c86a', 0.5, 0.18, LANCE)
    return p


def fir(seed):
    p = Press()
    white = seed % 2 == 0
    main = bend(V((0, -0.5, 0)), V((0, 1, 0)), 0.93, 6, sway=0.12)
    for a, b in zip(main, main[1:]):
        needles(p, a, b, 0.07, 0.4)
    for i in range(18):
        t = i / 17
        s = 1 if i % 2 else -1
        a = main[0].lerp(main[-1], 0.05 + 0.86 * t)
        L = 0.45 * (1 - 0.72 * t) * min(1, 0.7 + t * 2)
        d = V((s * 0.9, 0.62, rand(-0.1, 0.05))).normalized()
        needles(p, a, a + d * L, 0.062 * (1 - 0.3 * t), rng.random())
        for f in (0.35, 0.62):
            # Lesser twigs fork off each side twig.
            o = a + d * L * f
            for q in (-1, 1):
                needles(p, o, o + (Matrix.Rotation(q * 0.7, 3, 'Z') @ d) * L * 0.36, 0.045, rng.random())
        if white or i % 3 == 0:
            snow(p, a + d * L * rand(0.35, 0.65) + V((0, 0, 0.05)), L * 0.12 + 0.012, 2.4, V((d.x, d.y, 0)).normalized())
    for y in (-0.32, -0.12, 0.08, 0.25) if white else (-0.2, 0.15):
        snow(p, V((rand(-0.02, 0.02), y, 0.06)), rand(0.035, 0.05), 1.8, V((0, 1, 0)))
    return p


def willow(seed):
    """Five long strands. The game hangs them, so their tips are at the top of the picture."""
    p = Press()
    for i in range(6):
        x = -0.4 + i * 0.16 + rand(-0.03, 0.03)
        path = bend(V((x * 0.75, -0.5, rand(-0.05, 0.05))), V((x * 0.35, 1, 0)), rand(0.84, 0.97), 9, sway=rand(0.3, 0.8) * rng.choice((-1, 1)))
        stem(p, path, 0.0055, '#6b6a34', '#a3a355')
        for j in range(58):
            t = (j + rng.random()) / 58
            k = min(int(t * 9), 8)
            a = path[k].lerp(path[k + 1], t * 9 - k)
            d = (path[k + 1] - path[k]).normalized()
            s = 1 if j % 2 else -1
            q = rng.random()
            blade(p, a, d + V((s * rand(0.35, 0.8), 0, rand(-0.2, 0.3))), near(UP, 0.6), rand(0.085, 0.12) * (1 - 0.35 * t), 0.0095, blend_hex('#5d8436', '#87a848', q), blend_hex('#9dbb58', '#d3dd8c', q), '#c5d488', 0.4, 0.2, LANCE)
    return p


OVAL = ((0.0, 0.16), (0.16, 0.72), (0.4, 1.0), (0.66, 0.86), (0.87, 0.45))


def camphor(seed):
    p = Press()
    for at, d, t in boughlet(p, seed, 0.38, 6, '#54402f', '#8c7156'):
        for i in range(6 if t > 0.7 else 4):
            a = rand(0, math.tau)
            k = rng.random()
            young = t > 0.9 and rng.random() < 0.3
            e = at + V((rand(-0.035, 0.035), rand(-0.035, 0.035), rand(-0.02, 0.06)))
            lo, hi = ('#7c9440', '#c8cf6e') if young else (blend_hex('#28532a', '#47762f', k), blend_hex('#5b8a38', '#9dbd58', k))
            blade(p, e, V((math.cos(a) + d.x, math.sin(a) + d.y, rand(-0.15, 0.4))), V((rand(-0.5, 0.5), rand(-0.5, 0.5), 1)), rand(0.085, 0.12), rand(0.021, 0.027), lo, hi, blend_hex(hi, '#e8f0b0', 0.4), 0.3, 0.22, OVAL)
    return p


def ivy(seed):
    """A strand that creeps or hangs: hand-shaped leaves on a wandering stem."""
    p = Press()
    for i in range(4):
        x = -0.33 + i * 0.22 + rand(-0.03, 0.03)
        path = bend(V((x * 0.7, -0.5, 0)), V((x * 0.5, 1, 0)), rand(0.75, 0.98), 9, sway=rand(0.6, 1.4) * rng.choice((-1, 1)))
        stem(p, path, 0.006, '#4a4a2c', '#7f7c48')
        for j in range(26):
            t = (j + rng.random()) / 26
            k = min(int(t * 9), 8)
            a = path[k].lerp(path[k + 1], t * 9 - k)
            q = rng.random()
            s = 1 if j % 2 else -1
            lobed(p, a + V((s * 0.03, 0, rand(0, 0.03))), V((s, rand(-0.2, 0.9), -0.1)), V((rand(-0.5, 0.5), rand(-0.5, 0.5), 1)), rand(0.035, 0.055) * (1.1 - 0.5 * t), blend_hex('#6f9a48', '#c2d98a', q), blend_hex('#2f5a30', '#4a7a38', q), blend_hex('#457238', '#7fa850', q), ((-2.2, 0.62), (-1.5, 0.5), (-1.1, 0.82), (-0.55, 0.6), (0, 1.0), (0.55, 0.6), (1.1, 0.82), (1.5, 0.5), (2.2, 0.62)))
    return p


# Herbs: standing plants seen from the side, their roots at the lower edge. ----------------------------------------
ROOT = V((0, -0.5, 0))


def fern(seed):
    p = Press()
    path = bend(ROOT, V((0.05, 1, 0)), 0.96, 12, sway=0.25)
    stem(p, path, 0.008, '#4d5a28', '#93a04e')
    for i in range(27):
        t = 0.08 + 0.92 * i / 27
        k = min(int(t * 12), 11)
        a = path[k].lerp(path[k + 1], t * 12 - k)
        d = (path[k + 1] - path[k]).normalized()
        L = 0.46 * math.sin(math.pi * min(1, 0.16 + t * 0.86)) ** 0.8 * (1 - 0.35 * t)
        for s in (-1, 1):
            o = (Matrix.Rotation(-s * (1.25 - 0.45 * t), 3, 'Z') @ d + V((0, 0, rand(-0.12, 0.12)))).normalized()
            q = rng.random()
            lo, hi = blend_hex('#2c5a2a', '#477c34', q), blend_hex('#6a9a40', '#a9cb66', q)
            # Each side leaf is itself a little feather of rounded lobes.
            stick(p, a, a + o * L * 0.96, 0.0026, '#4d5a28', '#93a04e', 0.4)
            m = max(3, round(L / 0.021))
            for j in range(m):
                f = (j + 0.5) / m
                r = 0.034 * (1 - 0.72 * f) * (0.55 + 0.45 * math.sin(math.pi * min(1, t * 1.3 + 0.2))) + 0.005
                c = a + o * L * f + V((0, 0, -0.1 * L * f * f))
                for z in (-1, 1):
                    blade(p, c, Matrix.Rotation(z * 1.0, 3, 'Z') @ o, near(UP, 0.25), r, 0.0088, lo, hi, None, 0.3, 0.15, ((0, 0.8), (0.55, 1.0), (0.85, 0.6)))
    return p


def grasses(count, tall, wide, spread, lo, hi, seeds=None, lean=0.5):
    p = Press()
    for i in range(count):
        x = rand(-spread, spread)
        k = rng.random()
        L = tall * rand(0.6, 1.0)
        a = rand(-lean, lean) + x * 1.1
        path = bend(V((x * 0.45, -0.5, rand(-0.08, 0.08))), V((math.sin(a) * 0.55, 1, rand(-0.2, 0.2))), L, 6)
        side = 1 if a > 0 else -1
        for j in range(1, 7):
            # Blades nod further the taller they stand.
            path[j] = path[j] + V((side * abs(a) * 0.42 * L * (j / 6) ** 2.4, -abs(a) * 0.2 * L * (j / 6) ** 3, 0))
        pts, cols = [], []
        for j, q in enumerate(path):
            t = j / 6
            w = wide * (0.7 + 0.6 * t if t < 0.4 else (1 - t) * 1.55) * rand(0.95, 1.05)
            d = (path[min(j + 1, 6)] - path[max(j - 1, 0)]).normalized()
            s = d.cross(UP).normalized()
            c = blend(blend_hex(lo[0], lo[1], k), blend_hex(hi[0], hi[1], k), t ** 0.8)
            for e, z in ((-1, 0.4), (0, 0), (1, 0.4)):
                pts.append(q + s * e * w + V((0, 0, z * w)))
                cols.append([v * (0.86 if e < 0 else 1) for v in c[:3]] + [1])
        p.add(pts, [(j * 3 + e, j * 3 + e + 1, j * 3 + e + 4, j * 3 + e + 3) for j in range(6) for e in (0, 1)], cols)
        if seeds and i % 4 == 0:
            tip = path[6]
            d = (path[6] - path[5]).normalized()
            for j in range(26):
                f = j / 26
                o = tip - d * 0.17 * (1 - f)
                s = 1 if j % 2 else -1
                blade(p, o, d + V((s * rand(0.4, 0.8), 0, rand(-0.3, 0.5))), near(UP, 0.5), 0.032 * (1.2 - f), 0.0045, seeds[0], seeds[1], droop=0.2, rows=((0, 0.3), (0.5, 1.0)))
    return p


def meadow_flowers(kinds, count=11, height=(0.45, 0.88)):
    """Slender stems with small leaves, each ending in a flower."""
    p = Press()
    for i in range(count):
        x = -0.34 + 0.68 * (i + 0.5) / count + rand(-0.03, 0.03)
        L = rand(*height)
        path = bend(V((x * 0.35, -0.5, rand(-0.06, 0.06))), V((x * 0.75, 1, 0)), L, 7, sway=rand(-0.4, 0.4))
        stem(p, path, 0.005, '#4c7034', '#8fae58')
        for j in range(5):
            k = 1 + j % 5
            s = 1 if j % 2 else -1
            blade(p, path[k], V((s, rand(0.5, 1.2), rand(-0.1, 0.3))), near(UP, 0.4), rand(0.07, 0.13), 0.009, '#41702f', '#8db352', '#b5cc7c', 0.4, 0.3, LANCE)
        kinds[i % len(kinds)](p, path[-1], (path[-1] - path[-2]).normalized())
    for i in range(16):
        a = rand(-1.1, 1.1)
        blade(p, V((rand(-0.1, 0.1), -0.5, rand(-0.05, 0.05))), V((math.sin(a), math.cos(a), 0)), near(UP, 0.5), rand(0.16, 0.34), 0.011, '#38642c', '#86ad4c', None, 0.4, 0.3, LANCE)
    return p


def daisy(heart, rim, core, petals, r, wide):
    return lambda p, at, d: flower(p, at + V((0, 0, 0.03)), V((d.x * 0.8 + rand(-0.4, 0.4), rand(-0.1, 0.55), 1)), r * rand(0.85, 1.1), heart, rim, petals, wide, 0.03, (0.05, 0.25), core, 12)


def iris(p, at, d):
    for i in range(6):
        a = i * math.tau / 6
        up = i % 2
        blade(p, at, V((math.cos(a) * 0.8, (1.0 if up else 0.15) + math.sin(a) * 0.4, 0.35)), V((0, 0.2, 1)), 0.08 if up else 0.088, 0.026, '#8a78dc' if not up else '#6f5ac8', '#5a48b8' if up else '#9d90ee', '#f0d860' if not up else None, 0.2, 0.1 if up else 0.55, OVAL, 0.1)


def spikelet(lo, hi):
    """A spire of many small florets."""
    def f(p, at, d):
        for j in range(30):
            t = j / 30
            o = at - d * 0.24 * (1 - t)
            a = j * 2.4
            flower(p, o + V((math.cos(a), 0, math.sin(a))) * 0.022 * (1.25 - t), V((math.cos(a), 0.35, abs(math.sin(a)) + 0.35)), 0.02 * (1.25 - 0.7 * t), lo, hi, 5, 0.5, 0, (0.1, 0.4), '#fff0b0', 1)
    return f


def rape(p, at, d):
    for j in range(22):
        a, t = j * 2.4, j / 22
        o = at + V((math.cos(a) * 0.055 * (1 - 0.5 * t), -0.11 + 0.15 * t, math.sin(a) * 0.04))
        flower(p, o, V((math.cos(a) * 0.7, 0.4, 0.8)), 0.0195, '#d8a818', '#ffe04a', 4, 0.5, 0, (0.1, 0.3), '#a8801c', 1)


def lily(p, at, d):
    """The red spider lily: curling petals and long upturned threads."""
    for i in range(7):
        a = -0.4 + i * (math.pi + 0.8) / 6
        o = V((math.cos(a), math.sin(a) * 0.7, rand(-0.3, 0.5)))
        for j in range(2):
            e = (o + V((rand(-0.25, 0.25), rand(-0.2, 0.2), 0))).normalized()
            blade(p, at, e, near(UP, 0.4), rand(0.09, 0.115), 0.0085, '#9c0a18', '#ee2a2c', '#ff6a50', 0.3, 0.35, LANCE, 0.25)
        path = [at + o.normalized() * 0.15 * t + V((0, 0.09 * t * t, 0)) for t in (0, 0.35, 0.7, 1.0)]
        stem(p, path, 0.0022, '#c01420', '#ff5a48', 0.6)
        bud(p, path[-1], V((0, 1, 0)), 0.005, '#ffd070')


def lilies(seed):
    p = Press()
    for x, L in ((-0.2, 0.72), (0.02, 0.84), (0.2, 0.62)):
        path = bend(V((x * 0.4, -0.5, 0)), V((x * 0.8, 1, 0)), L, 6)
        stem(p, path, 0.0075, '#46552c', '#8a7a48', 0.7)
        lily(p, path[-1], V((0, 1, 0)))
    return p


def shrub(seed, bloom=None):
    p = Press()
    for at, d, t in boughlet(p, seed, 0.44, 6, '#4a3a2a', '#86705a', 0.009):
        for i in range(6):
            a, k = rand(0, math.tau), rng.random()
            blade(p, at + V((rand(-0.03, 0.03), rand(-0.03, 0.03), rand(-0.02, 0.04))), V((math.cos(a) + d.x, math.sin(a) + d.y, 0.1)), V((rand(-0.6, 0.6), rand(-0.6, 0.6), 1)), rand(0.05, 0.072), rand(0.014, 0.019), blend_hex('#2a5228', '#416f30', k), blend_hex('#5f8a3c', '#9ab85a', k), None, 0.3, 0.2, OVAL)
        if bloom and t > 0.45 and rng.random() < 0.75:
            for _ in range(2):
                k = rng.random()
                flower(p, at + V((rand(-0.045, 0.045), rand(-0.045, 0.045), 0.06)), V((rand(-0.6, 0.6), rand(-0.6, 0.6), 1)), rand(0.036, 0.048), blend_hex(bloom[0], bloom[1], k), blend_hex(bloom[1], bloom[2], k), 5, 0.42, 0.04, (0.2, 0.55), '#ffe9a8', 5)
    return p


def reeds(seed):
    p = grasses(30, 0.98, 0.0115, 0.34, ('#4f6d33', '#6f8a3e'), ('#98ad54', '#d0cf82'), None, 0.42)
    for x, L in ((-0.15, 0.8), (0.03, 0.92), (0.17, 0.74)):
        path = bend(V((x * 0.4, -0.5, 0.03)), V((x * 0.7, 1, 0)), L, 6)
        stem(p, path, 0.005, '#6a7a3c', '#a3b060', 0.8)
        a = path[-1]
        d = (path[-1] - path[-2]).normalized()
        s = V((1, 0, 0))
        for lo, hi, r, dark, pale in ((0.0, 0.15, 0.017, '#4a2a18', '#8f5c36'), (0.15, 0.2, 0.004, '#a08a50', '#d0bc80')):
            pts = [a - d * 0.13 + d * (lo + (hi - lo) * f) + s * e * r * w + V((0, 0, z * r * w)) for f, w in ((0, 0.6), (0.1, 1), (0.9, 1), (1, 0.6)) for e, z in ((-1, 0), (-0.5, 0.8), (0.5, 0.8), (1, 0))]
            p.add(pts, [(j * 4 + e, j * 4 + e + 1, j * 4 + e + 5, j * 4 + e + 4) for j in range(3) for e in range(3)], [srgb(dark), srgb(pale), blend(dark, pale, 0.6), srgb(dark)] * 4)
    return p


def plume(seed):
    """Silver grass: tall stalks with feathery heads bowed by the wind."""
    p = grasses(26, 0.72, 0.009, 0.3, ('#6d7a3e', '#8f9450'), ('#b8b468', '#e2d39a'), None, 0.6)
    for i in range(7):
        x = -0.26 + i * 0.085
        path = bend(V((x * 0.4, -0.5, rand(-0.03, 0.05))), V((x * 0.7, 1, 0)), rand(0.66, 0.82), 6)
        stem(p, path, 0.0045, '#8a8048', '#c8b880', 0.7)
        d = (path[-1] - path[-2]).normalized()
        for j in range(120):
            t = j / 120
            o = path[-1] + d * 0.2 * t + V((0.07 * t * t, 0, 0))
            e = (d * rand(0.6, 1.2) + V((rand(-0.55, 0.75), 0, rand(-0.4, 0.4)))).normalized()
            L = 0.07 * (1 - 0.6 * t) * rand(0.7, 1.1)
            s = e.cross(UP).normalized() * 0.0014
            p.add([o - s, o + s, o + e * L], [(0, 1, 2)], [srgb('#c2ab84'), srgb('#c2ab84'), srgb('#fff6e4')])
    return p


def rosette(seed):
    """Broad ground leaves seen from the side, as hostas and young taro grow."""
    p = Press()
    for i in range(15):
        a = -1.25 + 2.5 * i / 14 + rand(-0.08, 0.08)
        path = bend(V((rand(-0.04, 0.04), -0.5, rand(-0.1, 0.1))), V((math.sin(a), math.cos(a) + 0.35, 0)), rand(0.24, 0.42), 4)
        stem(p, path, 0.008, '#4d7a34', '#9cbf62', 0.7)
        k = rng.random()
        blade(p, path[-1], V((math.sin(a) * 1.2, math.cos(a) * 0.7 + 0.1, 0.25)), V((-math.sin(a) * 0.3, 0.35, 1)), rand(0.26, 0.36), rand(0.075, 0.1), blend_hex('#2d6130', '#457a38', k), blend_hex('#6d9c46', '#a3c868', k), '#c2dc92', 0.28, 0.3, ((0, 0.25), (0.12, 0.85), (0.32, 1.0), (0.6, 0.78), (0.84, 0.36)), 0.07)
    return p


def clover(seed):
    """Low ground cover from the side: many small round leaves, a few white heads."""
    p = Press()
    for i in range(150):
        x = rand(-0.44, 0.44)
        h = rand(0.08, 0.5) * (1 - 0.55 * (abs(x) / 0.44) ** 2)
        a = V((x * 0.75, -0.5, rand(-0.12, 0.12)))
        b = V((x, -0.5 + h, a.z + 0.05))
        stick(p, a, b, 0.0028, '#4a7434', '#86a854')
        k = rng.random()
        for j in range(3):
            q = j * math.tau / 3 + k * 6
            blade(p, b, V((math.cos(q), math.sin(q) * 0.75, 0.25)), V((0, 0.35, 1)), 0.044, 0.02, blend_hex('#2f6430', '#4b8438', k), blend_hex('#6fa048', '#9fc866', k), '#c6e09a', 0.15, 0.1, ((0, 0.2), (0.3, 0.8), (0.65, 1.0), (0.9, 0.7)))
        if i % 15 == 0:
            for j in range(26):
                q = j * 2.4
                e = V((math.cos(q), abs(math.sin(q)), math.sin(j) + 0.3)).normalized()
                blade(p, b + V((0, 0.05, 0.06)), e, UP, 0.03, 0.005, '#e8d8dc', '#ffffff', droop=0, rows=((0, 0.5), (0.6, 1.0)))
    return p


def litter(kind):
    """Fallen leaves or petals lying on the ground, seen from above."""
    def make(seed):
        p = Press()
        for i in range(120 if kind == 'petal' else 62):
            a, q = i * 2.39996, 0.45 * math.sqrt((i + 0.5) / (120 if kind == 'petal' else 62))
            at = V((math.cos(a) * q + rand(-0.04, 0.04), math.sin(a) * q + rand(-0.04, 0.04), rand(0, 0.05)))
            d, n, k = V((rand(-1, 1), rand(-1, 1), 0)), V((rand(-0.35, 0.35), rand(-0.35, 0.35), 1)), rng.random()
            if kind == 'petal':
                blade(p, at, d, n, 0.036, 0.015, blend_hex('#e88aa8', '#f7bccd', k), blend_hex('#fbd5df', '#fffafa', k), None, 0.4, 0.05, ((0, 0.3), (0.4, 0.9), (0.75, 1.0), (0.95, 0.6)))
            elif i % 3:
                blade(p, at, d, n, rand(0.075, 0.11), 0.024, blend_hex('#6a4a24', '#a06a2c', k), blend_hex('#9a6a30', '#d8a850', k), '#d8b878', 0.35, 0.1, OVAL)
            else:
                lobed(p, at, d, n, rand(0.05, 0.07), blend_hex('#b8421f', '#f0a045', k), blend_hex('#7f2a16', '#b8501e', k), blend_hex('#9c3018', '#e08030', k), PALM)
        return p
    return make


TREES = {
    'blossom1': lambda: blossom(1), 'blossom2': lambda: blossom(2), 'pine1': lambda: pine(3), 'pine2': lambda: pine(4),
    'maple1': lambda: maple(5), 'maple2': lambda: maple(6), 'ginkgo1': lambda: ginkgo(7), 'ginkgo2': lambda: ginkgo(8),
    'bamboo1': lambda: bamboo(9), 'bamboo2': lambda: bamboo(10), 'fir1': lambda: fir(11), 'fir2': lambda: fir(12),
    'willow': lambda: willow(13), 'ivy': lambda: ivy(14), 'camphor1': lambda: camphor(15), 'camphor2': lambda: camphor(16),
}
HERBS = {
    'fern': lambda: fern(1), 'grass': lambda: grasses(46, 0.96, 0.0125, 0.4, ('#3a5f2a', '#567c32'), ('#8aa94a', '#c3cc78')), 'turf': lambda: grasses(90, 0.56, 0.0115, 0.46, ('#39602b', '#557d33'), ('#83a848', '#b6c96e'), None, 0.7), 'seeds': lambda: grasses(38, 0.95, 0.0085, 0.36, ('#5c7434', '#7d8c40'), ('#b0b05a', '#dccd8a'), ('#a88c4c', '#ead9a0')),
    'daisies': lambda: meadow_flowers([daisy('#f4e6b0', '#ffffff', '#f0b428', 13, 0.052, 0.17), daisy('#ffd0dc', '#fff4f7', '#f0b428', 13, 0.045, 0.17)]), 'cosmos': lambda: meadow_flowers([daisy('#c43c84', '#f290bc', '#f4c040', 8, 0.066, 0.36), daisy('#e87aa8', '#ffe0ec', '#f4c040', 8, 0.06, 0.36)], 9), 'iris': lambda: meadow_flowers([iris], 7, (0.55, 0.8)), 'rape': lambda: meadow_flowers([rape], 10, (0.6, 0.92)),
    'spires': lambda: meadow_flowers([spikelet('#5a4ac0', '#a99cf0'), spikelet('#7a58c8', '#d0b4f4')], 9, (0.6, 0.95)), 'lilies': lambda: lilies(1), 'shrub': lambda: shrub(2), 'azalea': lambda: shrub(3, ('#a8185c', '#e04a8c', '#ffa8c8')),
    'reeds': lambda: reeds(1), 'plume': lambda: plume(1), 'rosette': lambda: rosette(1), 'clover': lambda: clover(1),
}
FALLEN = {'petals': litter('petal'), 'leaves': litter('leaf')}

names = TREES if SHEET == 'trees' else HERBS
os.makedirs(OUT, exist_ok=True)
S = CELL * 4
kept = [np.zeros((S, S, 4), np.float32) for _ in range(2)]
if ONLY:
    for k, q in enumerate('cd'):
        im = bpy.data.images.load(os.path.abspath(f'{OUT}/{SHEET}-{q}.webp'))
        im.colorspace_settings.name = 'Non-Color'
        kept[k] = np.array(im.pixels[:], dtype=np.float32).reshape(S, S, 4)
for i, (name, make) in enumerate(names.items()):
    if ONLY and name not in ONLY:
        continue
    rng.seed(i * 101 + 7)
    c, d = make().shoot()
    # A clear rim keeps neighbours from bleeding into each other as the sheet shrinks.
    m = CELL // 128
    for q in (c, d):
        q[:, :m, 3] = q[:, -m:, 3] = q[-m:, :, 3] = 0.02
    y, x = (3 - i // 4) * CELL, i % 4 * CELL
    kept[0][y:y + CELL, x:x + CELL] = c
    d[..., 3] = 1
    kept[1][y:y + CELL, x:x + CELL] = d
    say(f'{name}: {(c[..., 3] > 0.5).mean() * 100:.0f}% covered')
scene.view_settings.view_transform = 'Raw'
for k, (q, px) in enumerate(zip('cd', kept)):
    im = bpy.data.images.new(q, S, S, alpha=True)
    im.colorspace_settings.name = 'Non-Color'
    im.alpha_mode = 'STRAIGHT'
    im.pixels.foreach_set(np.clip(px, 0, 1).ravel())
    im.filepath_raw = os.path.abspath(f'{OUT}/{SHEET}-{q}.webp')
    im.file_format = 'WEBP'
    im.save(quality=88 if k == 0 else 84)
    say(f'{SHEET}-{q}: {os.path.getsize(im.filepath_raw) / 1e6:.2f} MB')
