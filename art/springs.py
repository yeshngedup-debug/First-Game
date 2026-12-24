"""Builds what stands about hot water: the cone of an old geyser, the many-coloured pan of a young one, and a bath house in the snow.

    blender -b --factory-startup --python art/springs.py -- src/assets/springs.glb

A geyser builds itself: every eruption leaves a skin of white stone, so an old one stands on a stepped cone of its own making
(Castle Geyser), while one that rises in an open pool lies in a wide pan ringed with the colours of what lives in warm water.
Metres, z up, fronts towards -y. `features.ts` places them and does the rest: water, steam and the eruptions themselves.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from halls import lantern, move, turned
from kit import DRAFT, ball, box, finish_set, floor, lamp, paint, put, roofing, shape, solid, tube
from yard import bamboo, saddle

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = int(os.environ.get('PAGE', 1024 if DRAFT else 2048))
bpy.ops.wm.read_factory_settings(use_empty=True)
V, M = Vector, Matrix
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
rnd = random.Random(12)
fbm = lambda p, n=4: sum(noise.noise(p * 2.03 ** i) * 0.5 ** i for i in range(n))


def round_ground(radii, height, n):
    """Ground given as a height for every way out and round, closed underneath."""
    bm = bmesh.new()
    rings = []
    for r in radii:
        ring = []
        for k in range(n):
            a = k / n * math.tau
            q, z = height(r, a)
            ring.append(bm.verts.new((math.cos(a) * q, math.sin(a) * q, z)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(n):
            bm.faces.new((a[k], b[k], b[(k + 1) % n], a[(k + 1) % n]))
    bm.faces.new(rings[0])
    put('sinter', bm, tidy=False)


FINE = 200 if DRAFT else 420
steps = lambda n, a, b: [a + (b - a) * i / n for i in range(n + 1)]


def stair(t, n, sharp=5.0):
    """A slope from 0 to 1 broken into steps with rounded lips."""
    u = t * n
    f = u - math.floor(u)
    return (math.floor(u) + 1 / (1 + math.exp(-(f - 0.5) * sharp * 2))) / n


# The cone: 3.4 m high, its mouth a metre across, stepped and knobbled ------------------------------------------------------------
def cone(r, a):
    d = V((math.cos(a), math.sin(a), 0))
    w = noise.noise(d * 1.1 + V((3, 0, 0)))
    if r < 1.0:
        # Down the throat.
        t = r / 1.0
        q = 0.34 + 0.4 * t ** 1.6 + 0.07 * noise.noise(d * 3)
        return q, 3.3 - 1.7 * (1 - t) ** 1.2 + 0.14 * w
    t = min(1, (r - 1.0) / 6.2)
    q = 0.74 + 0.07 * noise.noise(d * 3) + (r - 1.0) * (1 + 0.16 * w)
    fall = (1 - t) ** 2.1
    # Water runs down one side more than the other and lays broad treads there.
    lay = 0.5 + 0.5 * noise.noise(d * 0.8 + V((0, 7, 0)))
    z = 3.36 * (fall * (0.55 - 0.4 * lay) + (0.45 + 0.4 * lay) * (1 - stair(1 - fall + 0.05 * noise.noise(d * 4), 6, 5 + 5 * lay)))
    p = V((d.x * q, d.y * q, z))
    # Beads of stone, thick about the mouth.
    bead = 1 - noise.voronoi(p * 2.2)[0][0] + 0.45 * (1 - noise.voronoi(p * 5.5)[0][0])
    z += (0.2 * bead + 0.16 * fbm(p * 1.4)) * (1 - t) ** 0.5
    lip = math.exp(-((r - 1.25) / 0.3) ** 2)
    z += lip * (0.18 + 0.3 * noise.noise(d * 2.3 + V((5, 0, 0))))
    q += 0.2 * bead * (1 - t) + 0.1 * fbm(p * 1.9)
    return q, z - 0.9 * max(0, t - 0.6 + 0.3 * noise.noise(d * 5)) ** 1.5 - 0.02


round_ground(steps(9, 0.05, 0.95) + steps(FINE // 3, 1.0, 7.3), cone, FINE)
# Two little mouths on its flank, which only ever steam.
for a, r in ((2.4, 3.3), (4.1, 2.6)):
    c = V((math.cos(a) * r, math.sin(a) * r, 3.36 * (1 - (r - 0.74) / 6.2) ** 2.1 - 0.12))
    bm = bmesh.new()
    n = 40
    rows = []
    for q, z in ((0.1, 0.05), (0.13, 0.3), (0.2, 0.36), (0.3, 0.27), (0.42, 0.06), (0.6, -0.3)):
        rows.append([bm.verts.new(c + V((math.cos(k / n * math.tau) * q * (1 + 0.16 * noise.noise(V((k * 0.4, a, 0)))), math.sin(k / n * math.tau) * q, z + 0.04 * noise.noise(V((k * 0.7, z * 5, a)))))) for k in range(n)])
    for p, q in zip(rows, rows[1:]):
        for k in range(n):
            bm.faces.new((p[k], p[(k + 1) % n], q[(k + 1) % n], q[k]))
    bm.faces.new(rows[0])
    put('sinter', bm)
roofing(0, 0, 5.6, 0, -0.15, 1.35, 3.1, 3.1)
roofing(0, 0, 2.6, 0, 1.05, 2.25, 1.8, 1.8)
shape('cone', far=0.1, weight=1.1, carve=7600, reach=0.3, sharp=60)


# The pan: an apron nine metres out, a pool of nearly three in the middle, low scalloped rims one behind another ------------------------
def pan(r, a):
    d = V((math.cos(a), math.sin(a), 0))
    w = noise.noise(d * 1.2 + V((0, 0, 4)))
    q = r * (1 + 0.12 * w * min(1, r / 4))
    p = V((d.x * q, d.y * q, 0))
    if r < 2.9:
        # The bowl, and the pipe at the bottom of it.
        t = r / 2.9
        z = -0.12 - 2.3 * (1 - t ** 1.5) * (0.4 + 0.6 * (1 - t)) + 0.05 * fbm(p * 1.8)
        return q, min(z, 0.05)
    t = min(1, (r - 2.9) / 6.6)
    # Rims stand a hand high and lean outwards, each cut into bays.
    f = t * 6.5 + 0.9 * fbm(p * 0.42, 3) + 0.12 * abs(math.sin(a * 23 + w * 9))
    u = f - math.floor(f)
    z = 0.26 * (1 - t) ** 1.2 + (0.075 * (u ** 5) - 0.02 * u) * (1 - t * 0.6)
    lip = math.exp(-((r - 3.05) / 0.16) ** 2)
    z += lip * (0.1 + 0.05 * noise.noise(d * 6))
    z += 0.02 * fbm(p * 3.2)
    # Its edge runs out in tongues under the earth.
    return q, z - 4.2 * max(0, t - 0.62 + 0.34 * noise.noise(d * 2.4 + V((9, 0, 0))) + 0.16 * noise.noise(d * 9)) ** 1.6


round_ground(steps(20, 0.15, 2.8) + steps(FINE // 2, 2.86, 9.6), pan, FINE)
shape('pan', far=0.12, weight=1.0, carve=5200, reach=0.12, sharp=75)

# The bath house -----------------------------------------------------------------------------------------------------------------
# Its front, towards -y, stands in the water; the floor lies at z = 0.42 over the ground, the water at -0.35.
W, D, F = 2.9, 1.75, 0.42
for i in range(13):
    x = -W + (i + 0.5) * 2 * W / 13
    box('board', (x, 0, F - 0.04), (2 * W / 13 - 0.022, 2 * D + rnd.uniform(-0.05, 0.05), 0.075), w=0.008)
for y in (-D + 0.25, 0, D - 0.25):
    box('beam', (0, y, F - 0.17), (2 * W + 0.1, 0.16, 0.19), w=0.015)
for sx in (-1, 1):
    for y in (-D + 0.25, 0, D - 0.25):
        tube('post', [V((sx * (W - 0.3), y, -1.6)), V((sx * (W - 0.3), y, F - 0.2))], [0.11, 0.1], 8)
# Steps down into the water.
for i in range(3):
    box('board', (0.9, -D - 0.2 - i * 0.3, F - 0.28 - i * 0.26), (1.5, 0.34, 0.07), w=0.01)
for s in (-0.78, 0.78):
    bm = bmesh.new()
    box('beam', (0.9 + s, -D - 0.5, F - 0.5), (0.07, 0.12, 1.3), w=0.01, m=move((0, 0, 0)))
# Four posts, and beams under a roof of slates with snow on it.
H = 2.55
for sx in (-1, 1):
    for sy in (-1, 1):
        x, y = sx * (W - 0.35), sy * (D - 0.3)
        tube('post', [V((x, y, F - 0.05)), V((x, y, F + H))], [0.095, 0.085], 10)
        tube('stone', [V((x, y, F - 0.02)), V((x, y, F + 0.09))], [0.16, 0.13], 10)
        # Braces up to the beams.
        for d in (V((-sx, 0, 0)), V((0, -sy, 0))):
            tube('beam', [V((x, y, F + H - 0.62)), V((x, y, F + H - 0.1)) + d * 0.5], [0.04, 0.04], 5)
for sy in (-1, 1):
    tube('beam', [V((-W + 0.05, sy * (D - 0.3), F + H)), V((W - 0.05, sy * (D - 0.3), F + H))], [0.1, 0.1], 6)
for sx in (-1, 1):
    tube('beam', [V((sx * (W - 0.35), -D, F + H + 0.12)), V((sx * (W - 0.35), D, F + H + 0.12))], [0.09, 0.09], 6)
    tube('post', [V((sx * (W - 0.35), 0, F + H + 0.1)), V((sx * (W - 0.35), 0, F + H + 1.02))], [0.07, 0.06], 6)
EAVE, RISE = D + 0.62, 1.25
base = F + H - 0.06
for turn in (0, math.pi):
    saddle(-W - 0.25, W + 0.25, -EAVE, base, RISE, m=turned(turn))
tube('slate', [V((x, 0, base + RISE + 0.05 + 0.1 * (abs(x) / W) ** 3)) for x in steps(8, -W - 0.32, W + 0.32)], [0.12] * 9, 7, 1.2)
# Snow lies on it as thick as a mattress, and has slid towards the eaves.
for turn in (0, math.pi):
    m = turned(turn)
    bm = bmesh.new()
    nx, ny = (40, 18)
    tops, lows = [], []
    for j in range(ny + 1):
        t = j / ny
        for rows, up in ((tops, 1), (lows, 0)):
            row = []
            for i in range(nx + 1):
                x = -W - 0.27 + (2 * W + 0.54) * i / nx
                y, z = -EAVE * (1 - t) - 0.05 * (1 - t), base + RISE * (0.45 * t + 0.55 * t * t)
                e = min(1, 7 * t + 0.25) * min(1, (nx / 2 - abs(i - nx / 2)) / 2.5 + 0.25)
                thick = (0.17 + 0.09 * noise.noise(V((x * 0.7, t * 2.4, turn))) + 0.07 * (1 - t)) * e ** 0.5
                sag = 0.07 * (1 - t) ** 6 * (0.5 + noise.noise(V((x * 1.6, 3, turn))))
                row.append(bm.verts.new(V((x, y - (sag * 1.5 if up else 0), z + 0.055 + (thick if up else -0.02) - sag))))
            rows.append(row)
    for rows, flip in ((tops, 0), (lows, 1)):
        for a, b in zip(rows, rows[1:]):
            for i in range(nx):
                f = (a[i], a[i + 1], b[i + 1], b[i])
                bm.faces.new(f[::-1] if flip else f)
    rim = lambda rows: rows[0] + [r[-1] for r in rows[1:]] + rows[-1][-2::-1] + [r[0] for r in rows[-2:0:-1]]
    a, b = rim(tops), rim(lows)
    for i in range(len(a)):
        j = (i + 1) % len(a)
        bm.faces.new((a[i], b[i], b[j], a[j]))
    put('snow', bm, m)
# Icicles along the front.
for i in range(34):
    x = rnd.uniform(-W - 0.1, W + 0.1)
    l = rnd.uniform(0.08, 0.34)
    tube('ice', [V((x, -EAVE - 0.03, base - 0.1)), V((x, -EAVE - 0.03, base - 0.1 - l))], [0.018, 0.003], 4)
# A screen of split bamboo at the back and one side, bound to its rails.
for i in range(46):
    x = -W + 0.42 + (2 * W - 0.84) * i / 45
    tube('cane', [V((x, D - 0.3, F + 0.02)), V((x, D - 0.3, F + 1.62 + rnd.uniform(-0.03, 0.03)))], [0.05, 0.047], 5, 0.7)
for z in (0.28, 0.95, 1.5):
    for s in (-1, 1):
        tube('cane', [V((-W + 0.38, D - 0.3 + s * 0.055, F + z)), V((W - 0.38, D - 0.3 + s * 0.055, F + z))], [0.022, 0.022], 5)
    for i in range(12):
        x = -W + 0.6 + (2 * W - 1.2) * i / 11
        box('rope', (x, D - 0.3, F + z), (0.03, 0.17, 0.06), w=0)
# Water comes by a cane from the rock and falls into the bath.
post = V((-1.9, -D + 0.1, F))
bamboo(V((-1.9, D + 0.5, F + 1.05)), V((-1.9, -D - 0.55, F + 0.78)), 0.062)
for y in (D - 0.06, -D + 0.1):
    z = F + 0.78 + 0.27 * (y + D + 0.55) / (2 * D + 1.05)
    tube('post', [V((-2.0, y, F - 0.1)), V((-1.93, y, z + 0.16))], [0.035, 0.03], 6)
    tube('post', [V((-1.8, y, F - 0.1)), V((-1.87, y, z + 0.16))], [0.035, 0.03], 6)
    box('rope', (-1.9, y, z - 0.03), (0.16, 0.1, 0.05), w=0)


def pail(x, y, z, r, h, tilt=0.0):
    m = move((x, y, z)) @ M.Rotation(tilt, 4, 'X')
    bm = bmesh.new()
    n, rows = 16, []
    for q, u in ((0.86, 0), (1, h), (0.9, h), (0.78, 0.04)):
        rows.append([bm.verts.new((math.cos(k / n * math.tau) * r * q, math.sin(k / n * math.tau) * r * q, u)) for k in range(n)])
    for a, b in zip(rows, rows[1:]):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(rows[0][::-1])
    bm.faces.new(rows[-1])
    put('board', bm, m)
    for u in (0.2, 0.78):
        tube('trim', [m @ V((0, 0, h * u)), m @ V((0, 0, h * u + 0.02))], [r * (0.89 + 0.14 * u)] * 2, 16)
    tube('board', [m @ V((math.cos(a) * r * 0.95, 0, h + math.sin(a) * r * 1.1)) for a in steps(6, 0, math.pi)], [0.014] * 7, 4)


pail(-2.35, 0.95, F, 0.17, 0.2)
pail(-1.95, 1.12, F, 0.15, 0.19)
pail(-2.16, 0.98, F + 0.2, 0.15, 0.18, 0.06)
# A bench with folded cloths and a robe left over the rail.
box('beam', (1.55, D - 0.72, F + 0.4), (1.5, 0.42, 0.06), w=0.012)
for s in (-0.62, 0.62):
    box('beam', (1.55 + s, D - 0.72, F + 0.19), (0.07, 0.36, 0.38), w=0.01)
for i, k in enumerate(('cloth', 'teal', 'cloth', 'plum')):
    box(k, (1.1, D - 0.72, F + 0.465 + i * 0.062), (0.44 - i * 0.015, 0.32, 0.058), w=0.024)
box('cloth', (1.72, D - 0.72, F + 0.455), (0.38, 0.3, 0.05), w=0.02)
for i in range(3):
    tube('cloth', [V((1.62 + i * 0.09, D - 0.9, F + 0.52)), V((1.62 + i * 0.09, D - 0.56, F + 0.52))], [0.042, 0.042], 8)
rows = []
for j in range(9):
    t = j / 8
    rows.append([V((-0.55 + 1.05 * i / 14, D - 0.41 - 0.03 * math.sin(i * 1.3) * t - 0.03, F + 1.52 - 1.12 * t)) for i in range(15)])
bm = bmesh.new()
for up in (0, 1):
    vs = [[bm.verts.new(p - Y * 0.02 * up) for p in r] for r in rows]
    for a, b in zip(vs, vs[1:]):
        for i in range(14):
            f = (a[i], a[i + 1], b[i + 1], b[i])
            bm.faces.new(f if up else f[::-1])
put('plum', bm, tidy=False)
# Two lanterns under the beams, one at the head of the steps.
for x in (-1.25, 1.55):
    lantern(x, -D + 0.32, F + H - 0.55, 0.2)
lamp(0.2, -D + 0.2, F + H - 0.7, 10)
for y in (D - 0.3,):
    solid(0, y, W - 0.3, 0.1, F + 1.7)
for sx in (-1, 1):
    for sy in (-1, 1):
        solid(sx * (W - 0.35), sy * (D - 0.3), 0.12, 0, F + H)
solid(1.55, D - 0.72, 0.75, 0.22, F + 0.45)
floor(0, 0, W, D, F)
floor(0.9, -D - 0.35, 0.8, 0.35, F - 0.3)
shape('bathhouse', far=0.2, weight=1.3)

# A tray with a jug and two cups, afloat --------------------------------------------------------------------------------------------
tube('board', [V((0, 0, -0.02)), V((0, 0, 0.03))], [0.27, 0.27], 20)
tube('trim', [V((0, 0, 0.03)), V((0, 0, 0.055))], [0.275, 0.275], 20)
tube('board', [V((0, 0, 0.03)), V((0, 0, 0.057))], [0.25, 0.25], 20)
tube('celadon', [V((-0.06, 0.03, z)) for z in (0.055, 0.09, 0.15, 0.2, 0.24, 0.27)], [0.045, 0.07, 0.075, 0.045, 0.026, 0.036], 14)
for x, y in ((0.1, 0.08), (0.09, -0.1)):
    tube('celadon', [V((x, y, z)) for z in (0.055, 0.07, 0.105)], [0.018, 0.03, 0.038], 12)
shape('tray', weight=2.2)

image = bpy.data.images.new('springs', SIZE, SIZE)
wood = dict(edge=0.7, tone=0.16)
MATS = {
    'sinter': paint(image, 'sinter', '#c9c5bb', '#e2dfd5', '#ffffff', '#877c68', edge=0.8, tone=0.0, alone=True, deep=0.5,
                    grade=[(3, 4.3, 3.0, '#e0cb98', 0.45), (3, 5.6, 4.2, '#bd8a58', 0.6), (3, 7.2, 5.8, '#8f6446', 0.5), (3, 8.8, 7.0, '#8a8472', 0.7)]),
    'board': paint(image, 'board', '#7a5a40', '#987353', '#c09a74', '#3f2c1e', stretch=(2, 0.5, 2), edge=0.6, tone=0.24),
    'beam': paint(image, 'beam', '#4c2f22', '#67432f', '#92674a', '#28170f', stretch=(0.5, 1.6, 1.6), **wood),
    'under': paint(image, 'under', '#5b3b28', '#775037', '#9d7250', '#33201a', stretch=(0.5, 0.5, 2), **wood),
    'post': paint(image, 'post', '#4a2f20', '#66432e', '#8f6446', '#26170e', stretch=(2.0, 2.0, 0.3), **wood),
    'slate': paint(image, 'slate', '#3a4650', '#54636c', '#8c9ca2', '#20282e', edge=0.7, tone=0.24, bands=(1, 2.6)),
    'ash': paint(image, 'ash', '#565d60', '#747c7e', '#a4aaa8', '#33383a', edge=0.5, tone=0.12),
    'stone': paint(image, 'stone', '#87857a', '#a8a596', '#d2cfbf', '#4b4a42', cracks=0.4, edge=0.75, tone=0.18),
    'snow': paint(image, 'snow', '#d3e0ec', '#eaf2f8', '#ffffff', '#a9bfd4', edge=0.3, tone=0.0, deep=0.5),
    'ice': paint(image, 'ice', '#b4d4e4', '#d4ecf4', '#ffffff', '#86aec4', edge=0.4, tone=0.0),
    'cane': paint(image, 'cane', '#93884e', '#b9ad6a', '#e2d99c', '#554d26', stretch=(2, 2, 0.4), edge=0.6, tone=0.2),
    'rope': paint(image, 'rope', '#5a4632', '#78603f', '#a58a60', '#33261a', edge=0.6, tone=0.05),
    'trim': paint(image, 'trim', '#8a6034', '#ae7f48', '#dcb277', '#4b3117', edge=0.8, tone=0.1),
    'cloth': paint(image, 'cloth', '#dcd2bc', '#f0e9d8', '#fffdf4', '#9a8c6c', edge=0.4, tone=0.05),
    'teal': paint(image, 'teal', '#2c6a72', '#3f8a8e', '#86c4bc', '#17383e', edge=0.5, tone=0.03),
    'plum': paint(image, 'plum', '#6d3a4c', '#8f5268', '#c0879a', '#3b1c28', edge=0.4, tone=0.025),
    'red': paint(image, 'red', '#a02a20', '#c23b2c', '#e2684f', '#5f1812', edge=0.4, tone=0.025),
    'celadon': paint(image, 'celadon', '#86b0a0', '#a9cfbd', '#dff4e6', '#4c7264', edge=0.6, tone=0.04),
}
finish_set(MATS, OUT, SIZE)
