"""Builds the junk that sails the sea of clouds.

    blender -b --factory-startup --python art/skyship.py -- src/assets/skyship.glb

Thirty-odd metres, bow towards -y, its waterline at z = 0 with nothing under it but light: the stones set along the
keel hold it up. The deck amidships lies at z = 2.6. Hull, cabin and masts are made apart and put together at the end.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, ball, box, finish_set, floor, gather, lamp, paint, put, shape, solid, tube
from timber import Q, lay, roof, scroll, sheet, spike

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 512 if DRAFT else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
STONE, GLOW = 'lit #8ffbe6', 'lit #ffb45a'


def ease(a, b, t):
    t = min(1, max(0, (t - a) / (b - a)))
    return t * t * (3 - 2 * t)


# Hull ------------------------------------------------------------------------------------------
def line(t):
    """Half the beam, the keel's height and the deck edge's height, from bow (0) to stern (1)."""
    b = 4.1 * (0.1 + 0.9 * ease(-0.06, 0.42, t)) * (1 - 0.3 * ease(0.62, 1, t))
    k = -2.7 + 4.6 * (1 - ease(-0.02, 0.24, t)) ** 1.5 + 1.8 * ease(0.8, 1, t)
    s = 3.1 + 2.7 * (1 - ease(0, 0.34, t)) ** 1.7 + 2.2 * ease(0.58, 0.98, t)
    return b, k, s


def side(t, u):
    """A point on the hull, `u` running from the keel (0) to the deck edge (1)."""
    b, k, s = line(t)
    a = u * Q
    return V((b * math.sin(a) ** 0.72 * (1 + 0.05 * u), -16 + 31 * t - 1.6 * u * (1 - ease(0, 0.2, t)) + 0.9 * u * ease(0.9, 1, t), k + (s - k) * (1 - math.cos(a)) ** 0.86))


N, M = 34, 9
rows = [[side(i / N, j / M) for j in range(M + 1)] for i in range(N + 1)]
kind, bm, _ = sheet('hull', rows)
bm.normal_update()
bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f.normal.x < 0 and f.calc_center_median().x > 0.05 or f.normal.z > 0.6])
put('hull', bm, tidy=False)
# Bulwark standing up from the deck edge, its inner face, and the stern board.
up = lambda t, h, i=0.0: side(t, 1) + Z * h - X * i
for h0, h1, i, sign, coat in ((0, 0.95, 0, 1, 'band'), (0.95, -0.6, 0.16, -1, 'deck')):
    kind, bm, _ = sheet(coat, [[up(k / N, h0, i), up(k / N, h1, i)] for k in range(N + 1)])
    lay(coat, bm, X * sign)
bm = bmesh.new()
vs = [bm.verts.new(p) for p in [side(1, j / M) for j in range(M + 1)] + [up(1, 0.95), V((0, up(1, 0.95).y, up(1, 0.95).z))]]
bm.faces.new(vs)
lay('band', bm, Y)
# Rubbing strakes, keel and rail.
for u, r, coat in ((0.42, 0.13, 'trim'), (0.66, 0.15, 'timber'), (0.84, 0.13, 'trim'), (1.0, 0.17, 'trim')):
    tube(coat, [side(i / N, u) + X * 0.03 for i in range(N + 1)], [r] * (N + 1), 5, 1, None, Z)
tube('timber', [up(i / N, 0.95, 0.06) for i in range(N + 1)], [0.17] * (N + 1), 5, 0.7, None, Z)
tube('timber', [side(i / N, 0) - Z * 0.12 for i in range(N + 1)], [0.26] * (N + 1), 6)
# Deck.
z_deck = lambda t: line(t)[2] - 0.5
kind, bm, _ = sheet('deck', [[V((q * (side(t, 1).x - 0.1), side(t, 1).y, z_deck(t))) for q in (0, 0.5, 1)] for t in (i / N for i in range(N + 1))])
lay('deck', bm, Z)
# Stones that carry it, clasped along the keel, and a fin of cloud either side.
for i in range(9):
    t = 0.2 + i * 0.075
    p = side(t, 0.13)
    ball(STONE, p + V((0.12, 0, -0.1)), 0.34, (0.75, 1.3, 0.8), 1)
    tube('trim', [p + V((0.16, math.cos(k * math.tau / 8) * 0.5, math.sin(k * math.tau / 8) * 0.33 - 0.08)) for k in range(9)], [0.075] * 9, 4)
for t, L in ((0.36, 4.6), (0.46, 3.8), (0.56, 3.0)):
    p = side(t, 0.52)
    fin = [p, p + V((L * 0.5, 0.7, -0.35)), p + V((L * 0.86, 2.0, 0.0)), p + V((L, 3.6, 0.7))]
    tube('fin', fin, [0.62, 0.5, 0.3, 0.02], 7, 0.24, None, Z)
    scroll('trim', p.x + 0.5, p.y + 0.5, p.z + 0.3, 0.3, 1, 0, 0.07, 8)
# Eye on the bow: a junk must see where it goes.
e = side(0.1, 0.72)
ball('cream', e + X * 0.06, 0.42, (0.4, 1, 1), 2)
ball('dark', e + X * 0.2 - Y * 0.06, 0.22, (0.4, 1, 1), 2)
tube('trim', [e + V((0.12, math.cos(k * math.tau / 10) * 0.5, math.sin(k * math.tau / 10) * 0.5)) for k in range(11)], [0.07] * 11, 4)
# Ports along the side show lamplight; shields hang from the rail.
for i in range(6):
    p = side(0.34 + i * 0.075, 0.75)
    box(GLOW, p + X * 0.01, (0.1, 0.42, 0.42), w=0)
    for a, b in (((0, 0.27, 0), (0.16, 0.1, 0.62)), ((0, -0.27, 0), (0.16, 0.1, 0.62)), ((0, 0, 0.27), (0.16, 0.5, 0.1)), ((0, 0, -0.27), (0.16, 0.5, 0.1))):
        box('trim', p + V(a) + X * 0.03, b, w=0)
for i in range(7):
    q = up(0.3 + i * 0.062, 0.5)
    ball('cream' if i % 2 else 'red', q + X * 0.08, 0.36, (0.3, 1, 1), 1)
    ball('trim', q + X * 0.2, 0.11, (0.6, 1, 1), 1)
shape('hull', 'x', weight=1.0)

# Figurehead: a crane with its neck laid back. Rudder at the stern.
b = side(0, 1)
tube('trim', [V((0, b.y + 1.6, b.z + 0.2)), V((0, b.y + 0.2, b.z + 1.0)), V((0, b.y - 0.8, b.z + 2.2)), V((0, b.y - 0.6, b.z + 3.3)), V((0, b.y - 1.3, b.z + 3.8))], [0.55, 0.44, 0.32, 0.24, 0.2], 9)
ball('trim', (0, b.y - 1.4, b.z + 3.85), 0.34, (0.85, 1.2, 0.9), 2)
spike('dark', V((0, b.y - 1.65, b.z + 3.85)), V((0, b.y - 2.9, b.z + 3.55)), 0.15, 6)
ball('red', (0, b.y - 1.35, b.z + 4.12), 0.2, (0.8, 1.2, 0.6), 1)
for s in (-1, 1):
    for i in range(4):
        # Wings swept along the bow.
        tube('trim', [V((s * 0.35, b.y + 0.6 + i * 0.3, b.z + 0.7 - i * 0.35)), V((s * (1.0 + i * 0.12), b.y + 1.8 + i * 0.4, b.z + 1.0 - i * 0.35)), V((s * (1.7 + i * 0.1), b.y + 3.6 + i * 0.5, b.z + 1.1 - i * 0.55))], [0.24, 0.2, 0.02], 6, 0.5)
box('timber', (0, 15.4, 1.0), (0.3, 2.4, 5.4), (0.8, 0.72), 0.06)
for z in (-0.6, 1.0, 2.6):
    box('trim', (0, 15.1, z), (0.42, 2.0, 0.22), w=0.03)
shape('ends', weight=1.0)

# Masts and sails ---------------------------------------------------------------------------------------
def sail(tall, low, wide, coat, lean, crest):
    """A battened sail set across its mast, bellied out, with a painted sun or cloud."""
    tube('timber', [V((0, 0, -3.4)), V((0, 0, tall * 0.5)), V((0, 0, tall))], [0.3, 0.27, 0.13], 9)
    ball('trim', (0, 0, tall + 0.12), 0.24, n=1)
    n = 8

    def at(u, v, off=0.0):
        # v up the sail, u across it from the leading edge (0) to the trailing (1).
        w = wide * (1 - 0.34 * v ** 1.6) * (1 + 0.05 * math.sin(v * n * math.pi) ** 2 * (u > 0.5))
        x = -wide * 0.3 + (u * w) + lean * v
        z = low + (tall - low - 0.9) * v + 1.5 * v * u * (1 - 0.1 * v) - 0.35 * (1 - v) * u
        belly = -0.95 * math.sin(math.pi * min(1, u * 0.95 + 0.04)) * (0.6 + 0.4 * math.sin(math.pi * v)) - 0.1 * abs(math.sin(v * n * math.pi))
        return V((x, belly - 0.32 + off, z))
    for off, look in ((0.0, -Y), (0.05, Y)):
        kind, bm, _ = sheet(coat, [[at(u / 7, v / (n * 2), off) for u in range(8)] for v in range(n * 2 + 1)])
        lay(coat, bm, look)
    for i in range(n + 1):
        tube('timber', [at(u / 5, i / n, -0.03) for u in range(6)], [0.085 if i in (0, n) else 0.055] * 6, 4, 1, None, Z)
    for y in (-0.05, 0.1):
        c = at(0.52, 0.55, y)
        ring = [at(0.52 + math.cos(k * math.tau / 20) * 0.2, 0.55 + math.sin(k * math.tau / 20) * 0.2 * wide / (tall - low), y) for k in range(21)]
        tube(crest, ring, [0.075] * 21, 4, 0.5, None, Y)
        for k in range(3):
            tube(crest, [at(0.52 + math.cos(a * 0.75 + k * 2.09) * (0.15 - a * 0.017), 0.55 + math.sin(a * 0.75 + k * 2.09) * (0.15 - a * 0.017) * wide / (tall - low), y) for a in range(8)], [0.03 + 0.07 * math.sin(a / 7 * math.pi) for a in range(8)], 4, 0.5, None, Y)
    # Stays, and a pennant at the truck.
    for s in (-1, 1):
        for y in (-2.6, 2.8):
            tube('timber', [V((0, 0, tall * 0.93)), V((s * 3.3, y, -0.2))], [0.03, 0.03], 3)
    for off, look in ((0, -Y), (0.03, Y)):
        kind, bm, _ = sheet('red', [[V((k * 0.62, off - 0.25 * math.sin(k * 0.9), tall - 0.2 - e * (0.75 - k * 0.12) + 0.12 * math.sin(k * 1.3))) for e in (0, 1)] for k in range(6)])
        lay('red', bm, look)


sail(17.5, 2.2, 9.2, 'sail', 0.5, 'cream')
shape('main', weight=0.85)
sail(13.2, 1.6, 6.8, 'sail', 0.4, 'cream')
shape('fore', weight=0.85)
sail(11.0, 2.0, 5.0, 'pale', 0.3, 'red')
shape('mizzen', weight=0.85)

# Stern castle: a cabin with a gallery under a tiled roof ------------------------------------------------------
w, d, h = 2.55, 2.9, 2.5
box('wall', (w * 0.5, d - 0.08, h / 2), (w, 0.16, h), w=0)
box('wall', (w - 0.08, d * 0.5, h / 2), (0.16, d, h), w=0)
for x, y in ((w, d), (w, 0), (0.95, d)):
    box('timber', (x, y, h / 2), (0.22, 0.22, h), w=0)
for z in (0.72, h - 0.18):
    box('timber', (w / 2, d + 0.03, z), (w + 0.1, 0.14, 0.13), w=0)
    box('timber', (w + 0.03, d / 2, z), (0.14, d + 0.1, 0.13), w=0)
box(GLOW, (1.72, d + 0.02, 1.5), (1.2, 0.05, 1.2), w=0)
box(GLOW, (w + 0.02, 1.45, 1.5), (0.05, 2.2, 1.2), w=0)
for i in range(4):
    box('timber', (1.27 + i * 0.3, d + 0.06, 1.5), (0.045, 0.05, 1.2), w=0)
    box('timber', (w + 0.06, 0.55 + i * 0.6, 1.5), (0.05, 0.045, 1.2), w=0)
    box('timber', (1.72, d + 0.06, 1.05 + i * 0.3), (1.2, 0.05, 0.045), w=0)
    box('timber', (w + 0.06, 1.45, 1.05 + i * 0.3), (0.05, 2.2, 0.045), w=0)
box('red', (0.47, d + 0.03, 0.98), (0.88, 0.1, 1.9), w=0.02)
roof(0, w + 0.95, w - 0.55, d + 0.95, h, 1.5, 0.5, False, step=0.34, brk=0.5, colours=('timber', 'trim'), beasts=(0.08,), under='timber', wall=(w, d))
for s in (1,):
    ball('lit #ff8a4a', (w + 0.55, d + 0.6, h - 0.35), 0.24, (1, 1, 1.15), 1)
    tube('trim', [V((w + 0.55, d + 0.6, h - 0.62)), V((w + 0.55, d + 0.6, h - 0.95))], [0.05, 0.02], 5)
shape('cabin', 'xy', weight=1.1)

# Together --------------------------------------------------------------------------------------------------------
aft = 9.4
zc = z_deck((aft + 16) / 31)
for y0, y1 in ((-11, -8), (-8, -5), (-5, 6.2)):
    m = (y0 + y1) / 2
    floor(0, m, min(3.4, side((m + 16) / 31, 1).x - 0.4), (y1 - y0) / 2, z_deck((m + 16) / 31))
# The rail is left open to boots: it can be stepped over from a pier.
solid(0, aft + 0.4, 3.4, 3.4, zc + 3.6, low=2)
for y in (-1.2, -9.0, 6.6):
    solid(0, y, 0.35, 0, 12, low=2)
for s in (-1, 1):
    lamp(s * 3.1, aft - 3.5, zc + 2.1, 9)
lamp(0, 0, -2.4, 14, 'teal')
turn = lambda a: Matrix.Rotation(a, 4, 'Z')
gather('skyship', [('hull', Matrix()), ('ends', Matrix()), ('main', Matrix.Translation((0, -1.2, z_deck(0.48))) @ turn(0.42)), ('fore', Matrix.Translation((0, -9.0, z_deck(0.22))) @ turn(0.36)), ('mizzen', Matrix.Translation((0.0, 6.6, z_deck(0.73) + 0.2)) @ turn(0.5)), ('cabin', Matrix.Translation((0, aft + 1.0, zc)))], far=0.14)

image = bpy.data.images.new('skyship', SIZE, SIZE)
MATS = {
    'hull': paint(image, 'hull', '#5a3222', '#7a4a32', '#a87250', '#2a150d', edge=0.6, tone=0.0, bands=(2, 2.1), stretch=(0.5, 0.35, 2.4)),
    'band': paint(image, 'band', '#1f4d50', '#2c6a6c', '#6fb3a6', '#112c30', edge=0.7, tone=0.05),
    'timber': paint(image, 'timber', '#4a2a1c', '#653f2b', '#946444', '#24130c', edge=0.7, tone=0.1),
    'deck': paint(image, 'deck', '#8a6240', '#a97f56', '#cda677', '#4a301c', edge=0.4, tone=0.1, bands=(0, 3.2), stretch=(3, 0.4, 1)),
    'trim': paint(image, 'trim', '#a8752e', '#d5a249', '#ffe39a', '#603c18', edge=0.9, tone=0.05),
    'fin': paint(image, 'fin', '#3f8f8a', '#73c4b6', '#e0fbf0', '#1f4a50', edge=0.8, tone=0.1),
    'cream': paint(image, 'cream', '#dccba4', '#f0e4c4', '#fff8e4', '#8f7a52', edge=0.5, tone=0.05),
    'dark': paint(image, 'dark', '#1a2024', '#262f34', '#46545a', '#0c1012', edge=0.4, tone=0.0),
    'red': paint(image, 'red', '#8a201c', '#b03026', '#dd6450', '#4a0f0e', edge=0.6, tone=0.08),
    'sail': paint(image, 'sail', '#8e2a22', '#b03c2c', '#d2664a', '#571712', edge=0.3, tone=0.0, stretch=(0.6, 0.6, 1.4), deep=0.6),
    'pale': paint(image, 'pale', '#d9c49a', '#ecdcb6', '#fbf2da', '#93784c', edge=0.3, tone=0.0, stretch=(0.6, 0.6, 1.4), deep=0.6),
    'wall': paint(image, 'wall', '#d8c8a4', '#e8dabb', '#f5ecd6', '#957f5c', edge=0.3, tone=0.0),
    'tile': paint(image, 'tile', '#1b4a4c', '#26666a', '#5aa694', '#0f2c30', edge=0.7, tone=0.22, bands=(1, 3.2)),
    'tileside': paint(image, 'tileside', '#1b4a4c', '#26666a', '#5aa694', '#0f2c30', edge=0.7, tone=0.22, bands=(0, 3.2)),
}
MATS['beam'] = MATS['timber']
finish_set(MATS, OUT, SIZE)
