"""Sculpts and paints the gate of the player's sect, then saves it as one GLB for the game.

    blender -b --factory-startup --python art/sectgate.py -- src/assets/sectgate.glb

Metres, z up, front towards -y. Posts stand at x = 4 and 6.4 to match the collisions in architecture.ts.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, ball, box, finish, paint, put, tube
from timber import Q, X, Y, Z, bracket, disc, ease, glyph, roof, scroll, spike

SIZE = int(os.environ.get('SIZE') or (512 if DRAFT else 1024))
OUT = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)

MAIN, SIDE = 4.0, 6.4


# Posts --------------------------------------------------------------------------
def post(x, tall, r):
    box('stone', (x, 0, -0.1), (1.22, 1.86, 0.6), w=0.035)
    box('stone', (x, 0, 0.29), (1.1, 1.72, 0.2), (0.88, 0.92), 0)
    box('stone', (x, 0, 0.44), (0.94, 1.54, 0.2), w=0)
    box('stone', (x, 0, 0.6), (1.0, 1.6, 0.2), (1.16, 1.1), 0)
    box('stone', (x, 0, 0.72), (1.16, 1.78, 0.07), w=0.02)
    # A band of carved petals round the waist.
    for i in range(5):
        for sx in (-1, 1):
            ball('stone', (x + sx * 0.49, 0.09 + i * 0.17, 0.6), 0.1, (0.45, 0.8, 1.05))
    for i in range(6):
        ball('stone', (x - 0.42 + i * 0.168, 0.8, 0.6), 0.1, (0.8, 0.45, 1.05))
    # Drum stone: cushion, drum, studded rims and a coiled boss.
    box('stone', (x, 0.56, 0.8), (0.42, 0.66, 0.14), (0.9, 0.8), 0.03)
    c = Vector((x, 0.57, 1.24))
    disc('stone', c, 0.42, 0.28, X, 18)
    for s in (-1, 1):
        loop = [c + X * s * 0.14 + Y * math.cos(k * math.tau / 12) * 0.37 + Z * math.sin(k * math.tau / 12) * 0.37 for k in range(13)]
        tube('stone', loop, [0.035] * 13, 4, 1, None, X)
        pts = [c + X * s * 0.145 + (Y * math.cos(k * 0.72) + Z * math.sin(k * 0.72)) * 0.25 * (1 - k / 13) for k in range(12)]
        tube('stone', pts, [0.034] * 12, 4, 1, None, X)
    # The post itself, on a rounded foot, with gilt collars.
    path = [(0.72, r * 1.5), (0.8, r * 1.62), (0.9, r * 1.55), (0.98, r * 1.2)]
    tube('stone', [Vector((x, 0, z)) for z, _ in path], [q for _, q in path], 14)
    tube('post', [Vector((x, 0, 0.9)), Vector((x, 0, tall * 0.55)), Vector((x, 0, tall))], [r, r * 0.97, r * 0.9], 14)
    for z, h in ((1.06, 0.12), (1.72, 0.07), (tall - 1.72, 0.07)):
        tube('gold', [Vector((x, 0, z - h)), Vector((x, 0, z - h * 0.6)), Vector((x, 0, z + h * 0.6)), Vector((x, 0, z + h))], [r * 1.02, r * 1.13, r * 1.13, r * 1.02], 14)


post(MAIN, 6.5, 0.29)
post(SIDE, 4.62, 0.26)


# Painted beams --------------------------------------------------------------------
def panel(kind, x, z, w, h, y):
    """A painted field in a gilt frame, with clouds curling out from a flower."""
    box('gold', (x, y, z), (w, 0.05, h), w=0)
    box(kind, (x, y + 0.016, z), (w - 0.09, 0.05, h - 0.09), w=0.012)
    for a in range(4):
        p = Vector((x + math.cos(a * Q) * h * 0.2, y + 0.036, z + math.sin(a * Q) * h * 0.2))
        ball('cream', p, h * 0.13, (1.25, 0.35, 1.25))
    ball('gold', (x, y + 0.045, z), h * 0.12, (1, 0.6, 1))
    for s in (-1, 1):
        scroll('cream', x + s * w * 0.29, y + 0.042, z, h * 0.23, s, thick=0.018, n=8, tail=w * 0.12)


box('beam', (0, 0, 5.3), (2 * MAIN + 1.0, 0.42, 0.48), w=0.03)
for i, kind in enumerate(('green', 'blue', 'green')):
    panel(kind, i * 1.5, 5.3, 1.4, 0.36, 0.205)
box('beam', (0, 0, 6.3), (2 * MAIN + 1.0, 0.38, 0.32), w=0.025)
for i in range(1, 6):
    ball('gold', (1.55 + i * 0.42, 0.19, 6.3), 0.05, (1, 0.6, 1))
for z in (5.3, 6.3):
    # Gilt cloud heads where the beams pass through the posts.
    box('gold', (MAIN + 0.52, 0, z), (0.12, 0.46, 0.5 if z < 6 else 0.36), w=0.03)
# Openwork between the two beams.
box('beam', (0, 0, 5.56), (2 * MAIN, 0.2, 0.06), w=0)
for i in range(7):
    x = 1.96 + i * 0.29
    tube('gold', [Vector((x - 0.14, 0.03, 5.56)), Vector((x + 0.14, 0.03, 6.16))], [0.028, 0.028], 4)
    tube('gold', [Vector((x + 0.14, 0.03, 5.56)), Vector((x - 0.14, 0.03, 6.16))], [0.028, 0.028], 4)
    ball('green', (x, 0.05, 5.86), 0.075, (1, 0.5, 1))

# Carved brackets under the great beam.
for sx in (-1, 1):
    x = MAIN + sx * 0.26
    for k, (dx, dz, r) in enumerate(((0.2, 0.2, 0.17), (0.56, 0.14, 0.13), (0.86, 0.1, 0.09), (0.16, 0.56, 0.12), (0.1, 0.84, 0.08))):
        if sx > 0 and k in (1, 2):
            continue
        scroll('gold', x + sx * dx, 0.03, 5.06 - dz, r, -sx, turn=Q * (k % 2), thick=0.05, n=9)
    if sx < 0:
        tube('gold', [Vector((x, 0, 4.08)), Vector((x - 0.12, 0, 4.42)), Vector((x - 0.36, 0, 4.72)), Vector((x - 0.7, 0, 4.86)), Vector((x - 1.0, 0, 5.04))], [0.03, 0.045, 0.05, 0.045, 0.03], 6, 1.6)

# Side bays: two beams with a carved panel between.
mid = (MAIN + SIDE) / 2
box('beam', (mid, 0, 3.55), (SIDE - MAIN + 0.7, 0.34, 0.34), w=0.025)
box('beam', (mid, 0, 4.4), (SIDE - MAIN + 0.7, 0.34, 0.3), w=0.025)
panel('blue', mid, 3.55, 1.6, 0.27, 0.165)
panel('green', mid, 4.4, 1.6, 0.24, 0.165)
box('blue', (mid, 0, 3.97), (SIDE - MAIN - 0.4, 0.08, 0.56), w=0)
ball('gold', (mid, 0.05, 3.98), 0.15, (1, 0.4, 1), 2)
for s in (-1, 1):
    scroll('gold', mid + s * 0.36, 0.055, 4.0, 0.15, s, thick=0.032, tail=0.2)
    scroll('gold', mid + s * 0.72, 0.055, 3.93, 0.12, s, Q, thick=0.028)
    scroll('gold', mid + s * 0.72, 0.03, 3.33, 0.12, -s, thick=0.04, n=8)
box('gold', (SIDE + 0.36, 0, 3.55), (0.08, 0.38, 0.36), w=0.02)


# Bracket sets carry the eaves -------------------------------------------------------
for x in (0, 1.33, 2.67, MAIN):
    bracket(x, 6.46, 1.0)
for x in (4.75, 5.6, SIDE):
    bracket(x, 4.56, 0.8)


# Roofs ------------------------------------------------------------------------------
roof(0, 5.2, 3.95, 1.5, 6.78, 1.2, 0.6, False)
roof(4.24, 7.55, 6.55, 1.3, 4.82, 0.95, 0.5, True)
# Beams that carry the rafters.
tube('beam', [Vector((0, 0.74, 7.03)), Vector((4.55, 0.74, 7.03))], [0.08] * 2, 8)
tube('beam', [Vector((4.3, 0.62, 5.0)), Vector((6.95, 0.62, 5.0))], [0.065] * 2, 8)
# A flaming pearl crowns the ridge.
ball('blue', (0, 0, 8.5), 0.2, (1, 1, 1), 2)
tube('gold', [Vector((0, 0, z)) for z in (8.1, 8.2, 8.27, 8.34)], [0.3, 0.24, 0.13, 0.19], 10)
for a, r, z in ((0.0, 0.3, 8.55), (0.62, 0.3, 8.78), (1.2, 0.26, 8.95)):
    p = Vector((math.cos(a) * 0.23, 0, 8.5 + math.sin(a) * 0.23))
    tube('gold', [p, p + Vector((0.13, 0, 0.09)), p + Vector((0.13 - a * 0.05, 0, 0.3))], [0.07, 0.06, 0.008], 6, 0.7)

# Sign --------------------------------------------------------------------------------
box('lacquer', (0, 0.26, 5.93), (3.5, 0.1, 0.8), w=0)
for z in (5.5, 6.36):
    box('gold', (0, 0.28, z), (3.76, 0.15, 0.12), w=0.03)
box('gold', (1.82, 0.28, 5.93), (0.12, 0.15, 0.98), w=0.03)
for i in range(8):
    ball('cream', (0.1 + i * 0.23, 0.357, 6.36), 0.03, (1.5, 0.6, 1))
for z, t in ((6.38, 0.0), (5.48, math.pi)):
    scroll('gold', 1.9, 0.3, z, 0.13, -1, t, 0.05, 8)

# The name of the sect's sky, read from the right as on old gates.
for i, ch in enumerate('九霄仙門'):
    at = Matrix.Translation((1.23 - i * 0.82, -0.32, 5.93)) @ Matrix.Rotation(Q, 4, 'X')
    glyph(ch, 0.6, [at, Matrix.Rotation(math.pi, 4, 'Z') @ at])

# Dragons climb the tall posts, heads out over the road ------------------------------------
N = 50
body, ups, rad = [], [], []
for i in range(N):
    t = i / (N - 1)
    a = -Q - 0.35 - (1 - t) * math.tau * 2.2
    out = Vector((math.cos(a), math.sin(a), 0))
    away = 0.37 + 0.34 * ease((t - 0.93) / 0.07) ** 1.5
    body.append(Vector((MAIN, 0, 1.95 + 2.6 * t + 0.12 * ease((t - 0.93) / 0.07))) + out * away)
    ups.append(out)
    rad.append(0.022 + 0.103 * ease(t / 0.35) ** 0.8 - 0.025 * ease((t - 0.8) / 0.2))
tube('dragon', body, rad, 7, 0.9, None, ups)
for i in range(3, N - 2):
    p, d = body[i] + ups[i] * rad[i] * 0.8, (body[i + 1] - body[i]).normalized()
    spike('dragon', p, p + ups[i] * 0.11 - d * 0.06, 0.042, 3)
for i in (15, 20, 33, 38):
    d, s = (body[i + 1] - body[i]).normalized(), 1 if i % 2 else -1
    knee = body[i] + ups[i] * 0.08 + Z * s * 0.17 - d * 0.05
    foot = body[i] + Z * s * 0.25 + d * 0.16 + ups[i] * 0.02
    tube('dragon', [body[i], knee, foot], [0.06, 0.05, 0.035], 5, 1, None, ups[i])
    for e in (-0.6, 0, 0.6):
        spike('dragon', foot, foot + (d + Z * s * e + ups[i] * 0.3).normalized() * 0.12, 0.022, 3)
look = (body[-1] - body[-2] + Vector((-0.3, -1.6, -0.1)) * 0.2).normalized()
right = look.cross(Z).normalized()
top = right.cross(look)
H = Matrix([(right[i], look[i], top[i], body[-1][i] + look[i] * 0.08) for i in range(3)] + [(0, 0, 0, 1)])
ball('dragon', (0, 0, 0.03), 0.13, (0.95, 1.15, 0.9), 2, H)
box('dragon', (0, 0.19, 0.03), (0.17, 0.26, 0.1), (0.7, 0.9), 0.025, H)
box('dragon', (0, 0.15, -0.09), (0.13, 0.24, 0.045), w=0.012, m=H @ Matrix.Rotation(-0.25, 4, 'X'))
for s in (-1, 1):
    ball('dragon', (s * 0.055, 0.3, 0.075), 0.035, m=H)
    ball('dragon', (s * 0.085, 0.09, 0.1), 0.04, m=H)
    tube('dragon', [H @ Vector(p) for p in ((s * 0.05, 0, 0.12), (s * 0.1, -0.12, 0.23), (s * 0.13, -0.27, 0.27), (s * 0.11, -0.36, 0.36))], [0.03, 0.026, 0.018, 0.005], 5, 1, None, right)
    tube('dragon', [H @ Vector(p) for p in ((s * 0.07, 0.29, 0.04), (s * 0.19, 0.34, 0.0), (s * 0.25, 0.25, -0.12), (s * 0.31, 0.27, -0.24))], [0.014, 0.013, 0.01, 0.003], 4, 1, None, look)
    for q in range(4):
        spike('dragon', H @ Vector((s * 0.09, -0.04, 0.06 - q * 0.055)), H @ Vector((s * 0.21, -0.2 + q * 0.02, 0.09 - q * 0.09)), 0.04)

# Paint ---------------------------------------------------------------------------------
image = bpy.data.images.new('sectgate', SIZE, SIZE)
MATS = {
    'stone': paint(image, 'stone', '#8a8d80', '#b0ac9d', '#dedac8', '#454a40', 0.75, 0.9, 0.7, 0.16),
    'post': paint(image, 'post', '#7a2419', '#97382a', '#bb5a40', '#3a1410', edge=0.5, tone=0.05, stretch=(2.2, 2.2, 0.22)),
    'beam': paint(image, 'beam', '#7a2419', '#93382a', '#b85840', '#3a1410', edge=0.6, tone=0.1, stretch=(0.25, 2, 2)),
    'gold': paint(image, 'gold', '#b67f30', '#dba94c', '#ffe7a4', '#6a4219', edge=0.9, tone=0.06),
    'dragon': paint(image, 'dragon', '#c08a34', '#e6b754', '#fff0b4', '#7a4c1a', edge=1.0, tone=0.0),
    'glyph': paint(image, 'glyph', '#e8bd5c', '#f2cf7a', '#fff0bc', '#9a6a26', edge=0.5, tone=0.0),
    'tile': paint(image, 'tile', '#1b4a4c', '#26666a', '#5aa694', '#0f2c30', edge=0.7, tone=0.22, bands=(1, 4.4)),
    'tileside': paint(image, 'tileside', '#1b4a4c', '#26666a', '#5aa694', '#0f2c30', edge=0.7, tone=0.22, bands=(0, 4.4)),
    'blue': paint(image, 'blue', '#234f70', '#2f668c', '#6ea6bd', '#142c3e', edge=0.8, tone=0.08),
    'green': paint(image, 'green', '#276a4e', '#35895f', '#84c79c', '#143a2c', edge=0.8, tone=0.08),
    'cream': paint(image, 'cream', '#dccba4', '#f0e4c4', '#fff8e4', '#8f7a52', edge=0.5, tone=0.05),
    'lacquer': paint(image, 'lacquer', '#132226', '#1a2e33', '#2c474c', '#0a1214', edge=0.4, tone=0.0),
}
finish('sectgate', MATS, OUT, SIZE, 0.15, ('dragon',), ('glyph',), ('tile', 'tileside'), far=0.2)
