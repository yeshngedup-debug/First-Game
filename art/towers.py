"""Raises the round-planned buildings: a frozen pagoda, an open pavilion, and the palace of the immortals.

    blender -b --factory-startup --python art/towers.py -- src/assets/pagoda.glb pagoda
    blender -b --factory-startup --python art/towers.py -- src/assets/pavilion.glb pavilion
    blender -b --factory-startup --python art/towers.py -- src/assets/palace.glb palace

Pagoda and pavilion are one side, sculpted once and set round in a ring; the palace is a quarter, mirrored both ways.
Metres, z up, front towards -y, ground at z = 0.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, ball, box, finish_set, floor, gather, lamp, paint, put, shape, solid, tube
from timber import Q, bracket, glyph, lay, plate, roof, scroll, sheet, side_roof, spike

OUT, KIND = sys.argv[sys.argv.index('--') + 1:][:2]
SIZE = 512 if DRAFT else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
PANE, RED = 'lit #ffcf87', 'lit #ff7a3a'
rng = random.Random(2)


if KIND == 'pagoda':
    N = 8
    T = math.tan(math.pi / N)
    # One side of one storey, at the size of the lowest: 5 m from the middle to the wall.
    R, H = 5.0, 3.5
    w = R * T
    box('wall', (0, -R + 0.1, H / 2), (2 * w, 0.2, H), w=0)
    c = V((w, -R, 0))
    tube('post', [c, c + Z * H], [0.2, 0.18], 8)
    tube('stone', [c, c + Z * 0.14, c + Z * 0.28], [0.32, 0.34, 0.2], 8)
    for z, h in ((0.12, 0.24), (H - 0.7, 0.2), (H - 0.14, 0.3)):
        box('beam', (0, -R - 0.02, z), (2 * w, 0.24, h), w=0)
    box(PANE, (0, -R - 0.02, 1.62), (1.7, 0.05, 1.7), w=0)
    for i in (-1, 0, 1):
        box('beam', (i * 0.42, -R - 0.07, 1.62), (0.06, 0.05, 1.7), w=0)
        box('beam', (0, -R - 0.07, 1.62 + i * 0.42), (1.7, 0.05, 0.06), w=0)
    for s in (-1, 1):
        box('beam', (s * 0.92, -R - 0.05, 1.62), (0.14, 0.18, 2.0), w=0)
        box('beam', (0, -R - 0.05, 1.62 + s * 0.92), (1.98, 0.18, 0.14), w=0)
        box('panel', (s * 1.45, -R - 0.01, 1.6), (0.78, 0.04, 2.2), w=0)
    for x in (-1.0, 0, 1.0):
        # Bracket sets under the eaves.
        for k, (e, o) in enumerate(((0.34, 0.2), (0.6, 0.56))):
            box('trim', (x, -R - o, H - 0.02 + k * 0.2), (2 * e, 0.15, 0.13), w=0)
    side_roof(N, R + 2.1, R - 0.75, H + 0.1, 1.75, 0.75, step=0.62, snow=rng)
    shape('storey', weight=1.0)
    # Gallery rail for the upper floors.
    g = R + 0.55
    for h, r in ((1.0, 0.07), (0.55, 0.045), (0.14, 0.05)):
        tube('beam', [V((-g * T, -g, h)), V((g * T, -g, h))], [r, r], 4)
    for i in range(5):
        x = g * T * (i / 2.5 - 1)
        box('beam', (x, -g, 0.55), (0.11, 0.11, 1.1), w=0)
        ball('trim', (x, -g, 1.14), 0.085, n=1)
    box('under', (0, -(R + 0.2), -0.06), (2 * (R + 0.7) * T, 1.0, 0.14), w=0)
    lay('snow', sheet('', [[V((u * (r * T), -r, 0.04 + 0.05 * rng.random())) for u in (-1, -0.4, 0.3, 1)] for r in (R + 0.68, R + 0.1)])[1], Z)
    shape('gallery', weight=1.0)
    # Terrace, one side of it, in two levels.
    for r, z0, z1 in ((9.6, -2.6, 0.7), (7.7, 0.6, 1.5)):
        bm = bmesh.new()
        a = [bm.verts.new((s * r * T, -r, z)) for z in (z0, z1) for s in (-1, 1)]
        bm.faces.new((a[0], a[1], a[3], a[2]))
        lay('stone', bm, -Y)
        inner = 7.7 if r > 8 else 4.6
        lay('snow', sheet('', [[V((u * q * T, -q, z1 + (0.02 if q > r - 0.4 else 0.1 * rng.random()))) for u in (-1, -0.5, 0, 0.5, 1)] for q in (r, r - 0.5, (r + inner) / 2, inner)])[1], Z)
        box('stone', (0, -r - 0.02, z1 - 0.12), (2 * r * T + 0.1, 0.28, 0.26), w=0.03)
        for i in range(3):
            x = r * T * ((i + 0.5) / 1.5 - 1)
            box('stone', (x, -r - 0.03, (max(z0, 0) + z1) / 2 - 0.1), (r * T * 0.52, 0.1, 0.36), w=0.03)
    shape('terrace', weight=0.8)
    # Door and steps on the front only.
    box('door', (0, -R - 0.12, 1.36), (1.9, 0.12, 2.7), w=0)
    for s in (-1, 1):
        box('door', (s * 0.48, -R - 0.2, 1.36), (0.86, 0.06, 2.5), w=0.02)
        for i in range(3):
            for k in range(3):
                ball('trim', (s * 0.48 + (i - 1) * 0.24, -R - 0.24, 0.6 + k * 0.28), 0.05, n=1)
        box('post', (s * 1.08, -R - 0.18, 1.45), (0.22, 0.3, 2.9), w=0.02)
    box('dark', (0, -R - 0.34, 3.12), (2.3, 0.12, 0.62), (1, 1.6), 0.02)
    glyph('SKYREACH', 0.36, [Matrix.Translation((0, -R - 0.42, 3.12)) @ Matrix.Rotation(Q, 4, 'X')], 1, 1.96)
    shape('door', weight=1.3)
    for i in range(7):
        box('stone', (0, -7.7 - 0.24 - i * 0.36, 1.32 - i * 0.2 - 0.6), (3.2, 0.4, 1.4), w=0.03)
    for s in (-1, 1):
        box('stone', (s * 1.85, -9.0, 0.55), (0.45, 3.0, 1.5), w=0.05)
        ball('stone', (s * 1.85, -10.2, 1.5), 0.36, n=2)
        ball('snow', (s * 1.85, -10.2, 1.68), 0.33, (1, 1, 0.7), 2)
    shape('steps', weight=0.9)
    # Finial: lotus, nine rings, a pearl.
    tube('trim', [V((0, 0, z)) for z in (0, 0.2, 0.45, 0.6, 0.8)], [0.9, 1.0, 0.6, 0.75, 0.3], 10)
    tube('trim', [V((0, 0, 0.7)), V((0, 0, 5.4))], [0.12, 0.06], 6)
    for i in range(7):
        r = 0.72 - i * 0.075
        tube('trim', [V((math.cos(k * math.tau / 12) * r, math.sin(k * math.tau / 12) * r, 1.3 + i * 0.44)) for k in range(13)], [0.075] * 13, 5)
    ball('lit #bfefff', (0, 0, 5.0), 0.34, n=2)
    spike('trim', V((0, 0, 5.2)), V((0, 0, 6.6)), 0.12, 6)
    for i in range(8):
        a = i / 8 * math.tau
        d = V((math.cos(a), math.sin(a), 0))
        spike('ice', d * 0.95 + Z * 0.3, d * 1.0 - Z * rng.uniform(0.3, 0.9), 0.1, 4)
    shape('finial', weight=1.2)

    turns = [Matrix.Rotation(i / N * math.tau, 4, 'Z') for i in range(N)]
    items = [('terrace', m) for m in turns] + [('steps', Matrix()), ('door', Matrix.Translation((0, 0, 1.5)))]
    z, k = 1.5, 1.0
    for f in range(7):
        up = Matrix.Translation((0, 0, z)) @ Matrix.Diagonal((k, k, 0.62 + 0.38 * k, 1))
        for m in turns:
            items.append(('storey', up @ m))
            if f:
                items.append(('gallery', up @ m))
        z += (H + 1.45) * (0.62 + 0.38 * k)
        k *= 0.88
    items.append(('finial', Matrix.Translation((0, 0, z - 0.15)) @ Matrix.Scale(1.05, 4)))
    floor(0, 0, 9.6, 0, 0.72)
    floor(0, 0, 7.7, 0, 1.52)
    for i in range(7):
        floor(0, -7.7 - 0.24 - i * 0.36, 1.6, 0.22, 1.36 - i * 0.2)
    solid(0, 0, 5.3, 0, z + 4, low=1)
    for s in (-1, 1):
        solid(s * 1.85, -9.0, 0.24, 1.5, 1.7)
    for i, r in ((0, 7.6), (1, 6.9), (3, 5.4)):
        lamp(0, -r, 1.5 + i * 4.6 + 2.4, 10)
    lamp(0, 0, z + 4.9, 16, 'cold')
    gather('pagoda', items, far=0.1)
    print('ART height', round(z + 6.6, 1))

elif KIND == 'pavilion':
    N = 6
    T = math.tan(math.pi / N)
    R, H = 3.3, 3.2
    w = R * T
    # One side: a post, a bench with a leaning rail, a carved lintel and the roof above. The front has no bench.
    c = V((w, -R, 0.62))
    tube('post', [c, c + Z * H], [0.17, 0.155], 9)
    tube('stone', [c - Z * 0.05, c + Z * 0.14, c + Z * 0.24], [0.3, 0.32, 0.19], 9)
    for q in (0.5, H - 0.62):
        tube('trim', [c + Z * q, c + Z * (q + 0.09)], [0.2, 0.2], 9)
    for z, h in ((H + 0.38, 0.2), (H + 0.62 - 0.02, 0.24)):
        box('beam', (0, -R, z), (2 * w, 0.18, h), w=0)
    # Painted panels between.
    for i, coat in enumerate(('blue', 'green', 'blue')):
        x = (i - 1) * w * 0.6
        box('trim', (x, -R, H + 0.5), (w * 0.56, 0.23, 0.17), w=0)
        box(coat, (x, -R, H + 0.5), (w * 0.5, 0.26, 0.12), w=0)
    for s in (-1, 1):
        for k, (dx, dz, r) in enumerate(((0.3, 0.12, 0.15), (0.62, 0.05, 0.1))):
            scroll('trim', s * (w - dx), -R, H + 0.18 - dz, r, s, thick=0.045, n=8)
    for x in (-0.95, 0, 0.95):
        for k, (e, o) in enumerate(((0.26, 0.12), (0.4, 0.32))):
            box('green' if k else 'blue', (x, -R - o, H + 0.8 + k * 0.14), (2 * e, 0.1, 0.1), w=0)
    side_roof(N, R + 1.5, 0.14, H + 1.0, 2.6, 0.75, step=0.36, segs=4)
    shape('side', weight=1.0)
    box('board', (0, -R + 0.22, 1.08), (2 * w - 0.34, 0.44, 0.07), w=0.015)
    for i in range(7):
        x = (i / 3 - 1) * (w - 0.25)
        tube('beam', [V((x, -R + 0.02, 1.1)), V((x, -R - 0.12, 1.36)), V((x, -R - 0.17, 1.66))], [0.024] * 3, 4)
    tube('beam', [V((-w + 0.12, -R - 0.17, 1.68)), V((w - 0.12, -R - 0.17, 1.68))], [0.045, 0.045], 5)
    for s in (-1, 1):
        box('beam', (s * (w - 0.5), -R + 0.22, 0.85), (0.09, 0.3, 0.44), w=0)
    shape('bench', weight=1.0)
    # Floor: a wedge of the plinth.
    r = R + 1.0
    bm = bmesh.new()
    a = [bm.verts.new((s * r * T, -r, z)) for z in (-1.6, 0.5) for s in (-1, 1)]
    bm.faces.new((a[0], a[1], a[3], a[2]))
    lay('stone', bm, -Y)
    box('stone', (0, -r + 0.12, 0.56), (2 * r * T, 0.42, 0.14), w=0.02)
    for q0, q1 in ((r - 0.1, 3.0), (2.97, 1.7), (1.67, 0.02)):
        m = 3 if q0 > 3 else 2 if q0 > 2 else 1
        for i in range(m):
            u0, u1 = i / m * 2 - 1, (i + 1) / m * 2 - 1
            bm = bmesh.new()
            bm.faces.new([bm.verts.new((u * q * T * 0.992, -q, 0.62)) for u, q in ((u0 + 0.012, q0), (u1 - 0.012, q0), (u1 - 0.012, q1), (u0 + 0.012, q1))])
            lay('paving', bm, Z)
    shape('base', weight=0.9)
    for i in range(3):
        box('stone', (0, -r - 0.18 - i * 0.36, 0.28 - i * 0.19 - 0.3), (2.3, 0.4, 0.9), w=0.03)
    box('dark', (0, -R - 0.2, H + 0.08), (1.7, 0.1, 0.5), w=0.02)
    glyph('TIDEWATCH', 0.26, [Matrix.Translation((0, -R - 0.26, H + 0.08)) @ Matrix.Rotation(Q, 4, 'X')], 1, 1.48)
    for s in (-1, 1):
        x, y, z = s * 1.35, -R - 0.55, H + 0.75
        tube('beam', [V((x, y, z)), V((x, y, z - 0.25))], [0.015, 0.015], 3)
        ball(RED, (x, y, z - 0.52), 0.27, (1, 1, 1.1), 1)
        tube('trim', [V((x, y, z - 0.24)), V((x, y, z - 0.3))], [0.12, 0.13], 7)
        tube('red', [V((x, y, z - 0.82)), V((x, y, z - 1.2))], [0.05, 0.015], 4)
    tube('trim', [V((0, 0, H + 3.5 + q)) for q in (0, 0.2, 0.45, 0.6, 0.85, 1.05, 1.5)], [0.34, 0.42, 0.2, 0.3, 0.32, 0.14, 0.02], 10)
    shape('crown', weight=1.1)
    turns = [Matrix.Rotation(i / N * math.tau, 4, 'Z') for i in range(N)]
    floor(0, 0, R + 0.95, 0, 0.62)
    for i in range(3):
        floor(0, -r - 0.18 - i * 0.36, 1.15, 0.22, 0.34 - i * 0.19)
    for i in range(N):
        a = (i + 0.5) / N * math.tau - Q
        solid(math.cos(a) * R / math.cos(math.pi / N), math.sin(a) * R / math.cos(math.pi / N), 0.2, 0, 4)
        if i:
            b = i / N * math.tau - Q
            solid(math.cos(b) * R, math.sin(b) * R, w - 0.2, 0.18, 1.7, b + Q, 0.6)
    for s in (-1, 1):
        lamp(s * 1.35, -R - 0.55, H + 0.2, 9.5)
    gather('pavilion', [('side', m) for m in turns] + [('base', m) for m in turns] + [('bench', m) for m in turns[1:]] + [('crown', Matrix())], far=0.14)

else:
    # The palace: a double-eaved hall of nine bays on three marble terraces.
    def terrace(x, y, z0, z1, gap):
        """A quarter of one terrace, with its balustrade left open for the stairs."""
        box('marble', (x / 2, y / 2, (z0 + z1) / 2), (x, y, z1 - z0), w=0)
        for d, r in ((0.02, 0.16), (z1 - z0 - 0.14, 0.12)):
            box('marble', (x / 2, y, z1 - d - 0.06), (x + 0.16, 0.24, r), w=0.02)
            box('marble', (x, y / 2, z1 - d - 0.06), (0.24, y + 0.16, r), w=0.02)
        posts = [(gap + i * (x - gap) / max(1, round((x - gap) / 2.1)), y) for i in range(max(1, round((x - gap) / 2.1)) + 1)]
        posts += [(x, y - i * y / max(1, round(y / 2.1))) for i in range(1, max(1, round(y / 2.1)) + 1)]
        for (ax, ay), (bx, by) in zip(posts, posts[1:]):
            a, b = V((ax, ay, z1)), V((bx, by, z1))
            m, L = (a + b) / 2, (b - a).length
            flat = abs(by - ay) < 0.1
            box('marble', m + Z * 0.42, (L - 0.2, 0.1, 0.52) if flat else (0.1, L - 0.2, 0.52), w=0)
            tube('marble', [a + Z * 0.86, b + Z * 0.86], [0.075, 0.075], 5)
        for px, py in posts:
            box('marble', (px, py, z1 + 0.5), (0.2, 0.2, 1.0), w=0)
            ball('marble', (px, py, z1 + 1.12), 0.14, (1, 1, 1.35), 1)

    terrace(16.0, 11.6, -1.8, 0.9, 2.6)
    terrace(14.2, 9.8, 0.8, 1.8, 2.5)
    terrace(12.4, 8.0, 1.7, 2.7, 2.4)
    F, H = 2.7, 4.6
    W, D = 10.4, 5.6
    bays = [1.25, 3.5, 5.8, 8.1, W]
    for x in bays:
        tube('post', [V((x, D, F)), V((x, D, F + H))], [0.3, 0.27], 10)
        tube('marble', [V((x, D, F)), V((x, D, F + 0.16)), V((x, D, F + 0.32))], [0.46, 0.5, 0.31], 10)
    for y in (0, 2.8):
        tube('post', [V((W, y, F)), V((W, y, F + H))], [0.3, 0.27], 10)
    # Walls set back behind the colonnade, doors of gilt lattice all along.
    iw, idp = W - 1.6, D - 1.7
    box('wall', (iw, idp / 2, F + H / 2), (0.24, idp, H), w=0)
    for a, b in zip([0] + bays, bays):
        a, b = max(a, 0), min(b, iw)
        if b - a < 0.3:
            continue
        m = (a + b) / 2
        box(PANE, (m, idp, F + 2.15), (b - a - 0.3, 0.05, 2.5), w=0)
        box('door', (m, idp + 0.02, F + 0.5), (b - a - 0.25, 0.14, 0.9), w=0.02)
        for i in range(1, 7):
            box('trim', (a + (b - a) * i / 7, idp + 0.06, F + 2.15), (0.05, 0.05, 2.5), w=0)
        for i in range(5):
            box('trim', (m, idp + 0.06, F + 1.15 + i * 0.5), (b - a - 0.3, 0.05, 0.05), w=0)
        box('post', (b, idp + 0.03, F + H / 2), (0.24, 0.26, H), w=0)
    for z, h, coat in ((F + H - 0.95, 0.42, 'blue'), (F + H - 0.42, 0.34, 'green')):
        box('beam', (W / 2, D, z), (W + 0.6, 0.3, h + 0.08), w=0)
        box('beam', (W, D / 2, z), (0.3, D + 0.6, h + 0.08), w=0)
        for a, b in zip([0] + bays, bays):
            box('trim', ((a + b) / 2, D, z), (b - a - 0.7, 0.36, h * 0.8), w=0)
            box(coat, ((a + b) / 2, D, z), (b - a - 0.84, 0.4, h * 0.6), w=0)
    for x in [0] + [(a + b) / 2 for a, b in zip(bays, bays[1:])] + bays:
        for k, (e, o) in enumerate(((0.32, 0.2), (0.5, 0.5), (0.66, 0.8))):
            box('green' if k % 2 else 'blue', (x, D + o, F + H - 0.12 + k * 0.2), (2 * e, 0.16, 0.14), w=0)
    look = dict(step=0.5, colours=('green', 'trim'), beasts=(0.05, 0.14, 0.23), under='under')
    roof(0, W + 2.6, W - 0.2, D + 2.6, F + H + 0.5, 1.9, 0.95, False, run=3.6, wall=(W, D), **look)
    # Upper storey.
    z, w2, d2, h2 = F + H + 2.2, 8.6, 3.9, 2.0
    box('wall', (w2 / 2, d2, z + h2 / 2 - 0.3), (w2, 0.2, h2 + 0.6), w=0)
    box('wall', (w2, d2 / 2, z + h2 / 2 - 0.3), (0.2, d2, h2 + 0.6), w=0)
    for x in (1.25, 3.5, 5.8, w2):
        box('post', (x, d2 + 0.03, z + h2 / 2), (0.3, 0.3, h2), w=0)
    for a, b in ((-1.25, 1.25), (1.25, 3.5), (3.5, 5.8), (5.8, w2)):
        box(PANE, ((max(a, 0) + b) / 2, d2 + 0.1, z + 0.85), (b - max(a, 0) - 0.4, 0.05, 1.0), w=0)
        for i in range(1, 6):
            box('trim', (max(a, 0) + (b - max(a, 0)) * i / 6, d2 + 0.14, z + 0.85), (0.05, 0.05, 1.0), w=0)
    box('beam', (w2 / 2, d2 + 0.04, z + h2 - 0.2), (w2 + 0.4, 0.3, 0.4), w=0)
    box('beam', (w2 + 0.04, d2 / 2, z + h2 - 0.2), (0.3, d2 + 0.4, 0.4), w=0)
    roof(0, w2 + 2.5, w2 - 1.6, d2 + 2.5, z + h2, 4.4, 1.15, False, brk=0.5, wall=(w2, d2), **look)
    for x in (3.5, 8.1):
        tube('beam', [V((x, D + 0.9, F + H + 0.2)), V((x, D + 0.9, F + H - 0.2))], [0.02, 0.02], 3)
        ball(RED, (x, D + 0.9, F + H - 0.62), 0.42, (1, 1, 1.1), 1)
        tube('red', [V((x, D + 0.9, F + H - 1.05)), V((x, D + 0.9, F + H - 1.65))], [0.08, 0.02], 4)
    shape('hall', 'xy', weight=1.0)
    # Stairs with a carved ramp of cloud down the middle, incense burners, and the sign.
    for i in range(14):
        z = 2.62 - i * 0.2
        for s in (-1, 1):
            box('marble', (s * 1.55, -8.0 - 0.17 - i * 0.34, z - 0.45), (1.5, 0.36, 1.0), w=0)
    ramp = Matrix.Translation((0, -10.4, 1.22)) @ Matrix.Rotation(0.53, 4, 'X')
    box('marble', (0, 0, 0), (1.6, 5.5, 0.3), w=0.04, m=ramp)
    for i in range(6):
        for s in (-1, 1):
            tube('jade', [ramp @ V((s * (0.36 + math.cos(k * 0.75 + i) * 0.26 * (1 - k * 0.09)), -2.2 + i * 0.88 + math.sin(k * 0.75 + i) * 0.26 * (1 - k * 0.09), 0.17)) for k in range(9)], [0.05] * 9, 4)
    for s in (-1, 1):
        box('marble', (s * 2.42, -10.4, 1.0), (0.3, 5.0, 1.0), w=0)
        tube('bronze', [V((s * 6.2, -9.2, z)) for z in (1.8, 1.95, 2.1, 2.6, 2.9, 3.0)], [0.3, 0.55, 0.62, 0.7, 0.55, 0.6], 12)
        for k in range(3):
            a = k / 3 * math.tau
            tube('bronze', [V((s * 6.2 + math.cos(a) * 0.45, -9.2 + math.sin(a) * 0.45, 2.2)), V((s * 6.2 + math.cos(a) * 0.6, -9.2 + math.sin(a) * 0.6, 1.8))], [0.12, 0.08], 5)
        ball(RED, (s * 6.2, -9.2, 3.0), 0.3, (1, 1, 0.5), 1)
    box('dark', (0, -D - 0.62, F + H + 0.05), (3.4, 0.14, 0.95), (1, 1.5), 0.03)
    for s in (-1, 1):
        box('trim', (0, -D - 0.66, F + H + 0.05 + s * 0.5), (3.6, 0.2, 0.1), w=0.02)
        box('trim', (s * 1.75, -D - 0.66, F + H + 0.05), (0.1, 0.2, 1.05), w=0.02)
    glyph('PENGLAI', 0.6, [Matrix.Translation((0, -D - 0.72, F + H + 0.05)) @ Matrix.Rotation(Q, 4, 'X')], 1, 2.95)
    shape('front', weight=1.0)
    for x, y, z in ((16.0, 11.6, 0.9), (14.2, 9.8, 1.8), (12.4, 8.0, 2.7)):
        floor(0, 0, x, y, z)
        for s in (-1, 1):
            solid(0, s * y, x, 0.12, z + 1, low=z) if s > 0 else [solid(q * (x + 2.6) / 2, -y, (x - 2.6) / 2, 0.12, z + 1, low=z) for q in (-1, 1)]
            solid(s * x, 0, 0.12, y, z + 1, low=z)
    for i in range(14):
        floor(0, -8.17 - i * 0.34, 2.3, 0.2, 2.67 - i * 0.2)
    solid(0, 0, W - 1.5, D - 1.6, 18, low=F)
    for x in bays:
        for s in (-1, 1):
            for q in (-1, 1):
                solid(s * x, q * D, 0.32, 0, F + H, low=F)
    for s in (-1, 1):
        solid(s * 6.2, -9.2, 0.7, 0, 3.2, low=1.8)
        lamp(s * 3.5, -D - 0.9, F + H - 0.6, 12)
        lamp(s * 8.1, -D - 0.9, F + H - 0.6, 12)
    gather('palace', [('hall', Matrix()), ('front', Matrix())], far=0.12)

image = bpy.data.images.new(KIND, SIZE, SIZE)
wood = dict(edge=0.65, tone=0.12)
teal = ('#1b4a4c', '#26666a', '#5aa694', '#0f2c30')
slate = ('#39465a', '#526179', '#93a7bb', '#1d2632')
gold = ('#8a6a1e', '#c29a34', '#f4dc86', '#4c3710')
tiles = {'pagoda': slate, 'pavilion': teal, 'palace': gold}[KIND]
wear = dict(moss=0.3) if KIND == 'pavilion' else {}
MATS = {
    'stone': paint(image, 'stone', '#8a8d86', '#acaa9c', '#d8d4c4', '#4b4f49', cracks=0.7, edge=0.7, tone=0.12, **wear),
    'paving': paint(image, 'paving', '#8f8b7d', '#b4af9e', '#d8d3c1', '#57554b', cracks=0.6, edge=0.6, tone=0.2),
    'marble': paint(image, 'marble', '#cfd6d2', '#eaeee8', '#ffffff', '#8fa09c', cracks=0.25, edge=0.6, tone=0.06),
    'post': paint(image, 'post', '#7a2419', '#97382a', '#bb5a40', '#3a1410', stretch=(2.0, 2.0, 0.3), **wood),
    'beam': paint(image, 'beam', *(('#4d3a3c', '#66504f', '#8f7873', '#241a1c') if KIND == 'pagoda' else ('#6e2219', '#8c3528', '#b4573f', '#36130f')), stretch=(0.4, 1.8, 1.8), **wood),
    'under': paint(image, 'under', '#4a2c22', '#5f3b2d', '#7d5439', '#2c1a12', stretch=(0.5, 0.5, 2), **wood),
    'board': paint(image, 'board', '#7a4a34', '#975f44', '#c08a66', '#3a2018', stretch=(0.5, 2, 2), **wood),
    'panel': paint(image, 'panel', '#6b2a28', '#83383a', '#a95a54', '#331314', **wood),
    'door': paint(image, 'door', '#7a2a20', '#96392c', '#c05e48', '#38130e', stretch=(2.4, 2.4, 0.3), edge=0.7, tone=0.05),
    'wall': paint(image, 'wall', '#cfc6b4', '#e6dcc6', '#f8f0dd', '#8b8070', cracks=0.3, edge=0.3, tone=0.0),
    'trim': paint(image, 'trim', '#b67f30', '#dba94c', '#ffe7a4', '#6a4219', edge=0.9, tone=0.06),
    'bronze': paint(image, 'bronze', '#4f6a56', '#86713f', '#c9a55c', '#2f3a2a', edge=0.9, tone=0.05),
    'tile': paint(image, 'tile', *tiles, edge=0.7, tone=0.22, bands=(1, 2.6)),
    'tileside': paint(image, 'tileside', *tiles, edge=0.7, tone=0.22, bands=(0, 2.6)),
    'snow': paint(image, 'snow', '#dbe7f0', '#f2f7fb', '#ffffff', '#9fb8cc', edge=0.3, tone=0.0),
    'ice': paint(image, 'ice', '#9cc4da', '#c6e2ee', '#f4fdff', '#6a98b4', edge=0.8, tone=0.1),
    'blue': paint(image, 'blue', '#234f70', '#2f668c', '#6ea6bd', '#142c3e', edge=0.8, tone=0.08),
    'green': paint(image, 'green', '#276a4e', '#35895f', '#84c79c', '#143a2c', edge=0.8, tone=0.08),
    'jade': paint(image, 'jade', '#6fb8a0', '#a4d8c2', '#e6fff4', '#3f7866', edge=0.8, tone=0.05),
    'red': paint(image, 'red', '#96241d', '#b83227', '#d9594a', '#5a1410', edge=0.4, tone=0.05),
    'dark': paint(image, 'dark', '#132226', '#1a2e33', '#2c474c', '#0a1214', edge=0.4, tone=0.0),
    'glyph': paint(image, 'glyph', '#e8bd5c', '#f2cf7a', '#fff0bc', '#9a6a26', edge=0.5, tone=0.0),
}
finish_set(MATS, OUT, SIZE)
