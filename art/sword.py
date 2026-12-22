"""Sculpts and paints the hero's spirit sword, then saves it as one GLB for the game.

    blender -b --factory-startup --python art/sword.py -- src/assets/flysword.glb ride
    blender -b --factory-startup --python art/sword.py -- src/assets/sword.glb hand

`ride` is the broad blade the hero stands on; `hand` is the same sword, slender and lighter to draw.
Measures are those of the ridden sword: metres, z towards the tip, flat of the blade facing y.
The game adds the parts that glow or swing: the light in the groove, the seven stars, the jade and the tassel.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, ball, box, finish, paint, put, tube

OUT, KIND = sys.argv[sys.argv.index('--') + 1:][:2]
RIDE = KIND == 'ride'
SIZE = 512 if DRAFT or not RIDE else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)

# Half the blade's width, half its thickness, and the size of the guard.
W, T, K = (0.135, 0.026, 1.0) if RIDE else (0.074, 0.02, 0.62)
Q = math.pi / 2
Y = Vector((0, 1, 0))
# Sculpted six times over, so the brush strokes in kit.py suit it.
M = Matrix.Scale(6, 4) @ Matrix.Translation((0, 0, 0.5))
SIDES = 10 if RIDE else 7


def spike(kind, a, b, r, flat=1.0):
    tube(kind, [a, b], [r, r * 0.06], 4, flat, M)


# Blade ------------------------------------------------------------------------------
# Height, width, thickness, and how open the groove down the middle is.
ROWS = [(0.34, 1.0, 1.0, 1), (0.8, 0.98, 0.98, 1), (1.3, 0.95, 0.94, 1), (1.8, 0.91, 0.88, 1), (2.14, 0.875, 0.82, 1), (2.22, 0.86, 0.8, 0), (2.32, 0.81, 0.75, 0), (2.41, 0.71, 0.67, 0), (2.49, 0.55, 0.56, 0), (2.56, 0.32, 0.4, 0), (2.62, 0.0, 0.0, 0)]
groove = W * 0.15
lines = []
for z, w, t, g in ROWS:
    if g:
        xs = [(0, 0.5 * T * t), (groove, 0.5 * T * t), (groove * 1.45, T * t), (W * w * 0.7, 0.66 * T * t), (W * w, 0)]
    else:
        xs = [(0, T * t), (groove * w, T * t * 0.99), (groove * 1.45 * w, T * t * 0.97), (W * w * 0.7, 0.66 * T * t), (W * w, 0)]
    lines.append([Vector((x, y, z)) for x, y in xs])
for i, kind in enumerate(('groove', 'groove', 'steel', 'edge')):
    bm = bmesh.new()
    vs = [[bm.verts.new(r[j]) for j in (i, i + 1)] for r in lines]
    for a, b in zip(vs, vs[1:]):
        bm.faces.new((a[0], a[1], b[1], b[0]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.normal_update()
    bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f.normal.y < 0])
    put(kind, bm, M, tidy=False)

# A gilt vine climbs the flat of the blade.
if RIDE:
    def flat_at(x):
        k = (x - groove * 1.45) / (W * 0.7 - groove * 1.45)
        return T * (1 - 0.34 * k) + 0.0005

    mid, sway = W * 0.45, W * 0.12
    vine = []
    for i in range(27):
        x = mid + sway * math.sin(i * 0.72)
        vine.append(Vector((x, flat_at(x) * 0.98, 0.5 + i * 0.03)))
    tube('gold', vine, [0.0042 - 0.0024 * i / 26 for i in range(27)], 4, 0.6, M)
    for i in range(2, 25, 4):
        s = 1 if math.sin(i * 0.72) < 0 else -1
        p = vine[i]
        curl = []
        for k in range(7):
            a = -Q + k * 0.85
            q = 0.017 * (1 - k * 0.11)
            curl.append(Vector((p.x + s * (0.004 + math.cos(a) * q), p.y, p.z + 0.02 + math.sin(a) * q)))
        tube('gold', curl, [0.0038 - 0.0004 * k for k in range(7)], 4, 0.6, M)

# Collar, clasping the root of the blade: a shaped shoe, a rim, and a flame licking up the groove.
box('gold', (0, 0, 0.348), (W * 2.06, T * 2.7, 0.075), (1.02, 0.92), 0.008, M)
box('gold', (0, 0, 0.392), (W * 2.16, T * 2.75, 0.02), w=0.006, m=M)
for x, h in ((0, 1.05), (W * 0.5, 0.62), (W * 0.86, 0.4)) if RIDE else ((0, 1.0),):
    r = W * (0.2 if x else 0.26)
    path = [Vector((x, T * 0.75, 0.395)), Vector((x * 0.98, T * 0.8, 0.395 + W * h * 0.45)), Vector((x * 0.93, T * 0.72, 0.395 + W * h))]
    tube('gold', path, [r, r * 0.8, r * 0.04], 6, 0.28, M)
if RIDE:
    for s in (0, 1):
        pts = [Vector((0.028 + s * 0.042 + math.cos(-Q + k * 0.85) * 0.016 * (1 - k * 0.1), T * 1.36, 0.349 + math.sin(-Q + k * 0.85) * 0.016 * (1 - k * 0.1))) for k in range(7)]
        tube('gold', pts, [0.006 - 0.0006 * k for k in range(7)], 4, 0.8, M)


# Guard: cloud wings sweeping up from a jade boss ----------------------------------------
def g(x, z, y=0.0):
    return Vector((x * K, y * K, 0.27 + (z - 0.27) * K))


wing = [(0.0, 0.262), (0.09, 0.25), (0.17, 0.255), (0.24, 0.285), (0.295, 0.34), (0.31, 0.4), (0.285, 0.445), (0.242, 0.448), (0.22, 0.415), (0.236, 0.385), (0.258, 0.388)]
thick = [0.05, 0.046, 0.042, 0.037, 0.031, 0.026, 0.021, 0.017, 0.013, 0.01, 0.006]
if not RIDE:
    wing, thick = wing[::2], thick[::2]
tube('gold', [g(*p) for p in wing], [t * K for t in thick], 8 if RIDE else 5, 0.72, M)
# Feathers trail back from the wing, each curving outward.
for x, z, r in ((0.1, 0.238, 0.026), (0.155, 0.238, 0.027), (0.21, 0.257, 0.026), (0.26, 0.292, 0.023), (0.295, 0.34, 0.019))[::1 if RIDE else 2]:
    out = 0.35 + x * 2.2
    path = [g(x, z), g(x + 0.03 * out, z - 0.045), g(x + 0.085 * out, z - 0.085), g(x + 0.15 * out, z - 0.105)]
    tube('gold', path, [r * K, r * K * 1.05, r * K * 0.7, 0.001], 6 if RIDE else 4, 0.42, M)
ball('gold', g(0, 0.265), 0.085 * K, (1.15, 0.72, 1), 2 if RIDE else 1, M)
n = 14 if RIDE else 8
ring = [g(math.cos(i * math.tau / n) * 0.045, 0.265 + math.sin(i * math.tau / n) * 0.045, 0.054) for i in range(n + 1)]
tube('gold', ring, [0.011 * K] * (n + 1), 5 if RIDE else 3, 1, M)
if RIDE:
    # Lower curls lie over the wings.
    for x, z, r, s in ((0.125, 0.275, 0.03, 1), (0.205, 0.3, 0.024, 1)):
        pts = [g(x + s * math.cos(-Q + k * 0.8) * r * (1 - k * 0.1), z + math.sin(-Q + k * 0.8) * r * (1 - k * 0.1), 0.033) for k in range(8)]
        tube('gold', pts, [0.0095 - 0.0009 * k for k in range(8)], 4, 0.8, M)

# Grip, wound with cord -------------------------------------------------------------------
grip = [(0.2, 0.036), (0.13, 0.042), (0.02, 0.045), (-0.1, 0.041), (-0.17, 0.037)]
tube('grip', [Vector((0, 0, z)) for z, _ in grip], [r for _, r in grip], 12 if RIDE else 8, 0.84, M)


def girth(z):
    for (z1, r1), (z0, r0) in zip(grip, grip[1:]):
        if z >= z0:
            return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    return grip[-1][1]


turns, per = (9, 3) if RIDE else (6, 2)
cord, out = [], []
for i in range(turns * per + 1):
    k = i / per
    a = Q * abs(k % 2 - 1)
    z = 0.185 - 0.34 * i / (turns * per)
    r = girth(z) + 0.001
    cord.append(Vector((math.cos(a) * r, math.sin(a) * r * 0.84, z)))
    out.append(Vector((math.cos(a), math.sin(a), 0)))
tube('cord', cord, [0.0075] * len(cord), 4 if RIDE else 3, 0.8, M, out)


def turned(kind, path, sides):
    tube(kind, [Vector((0, 0, z)) for z, _ in path], [r for _, r in path], sides, 0.86, M)


turned('gold', [(0.222, 0.04), (0.215, 0.05), (0.196, 0.05), (0.189, 0.04)], SIDES + 2)
turned('gold', [(-0.16, 0.04), (-0.168, 0.052), (-0.186, 0.052), (-0.2, 0.044), (-0.222, 0.062), (-0.256, 0.064), (-0.285, 0.042), (-0.302, 0.014)], SIDES + 2)
if RIDE:
    # Lotus petals cup the pommel.
    for i in range(4):
        a = i * Q / 3
        d = Vector((math.cos(a), math.sin(a) * 0.86, 0))
        tube('gold', [d * 0.05 + Vector((0, 0, -0.288)), d * 0.068 + Vector((0, 0, -0.255)), d * 0.07 + Vector((0, 0, -0.215))], [0.016, 0.024, 0.003], 5, 0.4, M, d.normalized())
n = 10 if RIDE else 6
tube('gold', [Vector((math.cos(i * math.tau / n) * 0.024, 0, -0.32 + math.sin(i * math.tau / n) * 0.024)) for i in range(n + 1)], [0.007] * (n + 1), 5 if RIDE else 3, 1, M)

# Paint -----------------------------------------------------------------------------------
image = bpy.data.images.new(KIND, SIZE, SIZE)
grain = (1.6, 1.6, 0.35)
jade = (2, 4.6, 13.0, '#49b3a4')
MATS = {
    'steel': paint(image, 'steel', '#8fa9b0', '#b4c9cd', '#e6f1f1', '#48636b', edge=0.5, tone=0.0, stretch=grain, grade=(*jade, 0.5)),
    'edge': paint(image, 'edge', '#d2e2e4', '#eaf4f3', '#ffffff', '#8fb0b4', edge=0.4, tone=0.0, stretch=grain, grade=(*jade, 0.22)),
    'groove': paint(image, 'groove', '#4a7078', '#5f8b90', '#8fb8b8', '#24434a', edge=0.4, tone=0.0, stretch=grain, grade=(*jade, 0.5)),
    'gold': paint(image, 'gold', '#b87e2e', '#e0ae50', '#ffeaa8', '#6a3f18', edge=0.9, tone=0.04),
    'grip': paint(image, 'grip', '#4a2c1c', '#6e4530', '#8a5c40', '#26140e', edge=0.3, tone=0.0),
    'cord': paint(image, 'cord', '#8c5a34', '#b07a48', '#dcae74', '#4a2a18', edge=0.7, tone=0.0),
}
finish(KIND, MATS, OUT, SIZE)
