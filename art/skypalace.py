"""Raises the palace of the ninth heaven, on the greatest of the floating isles.

    blender -b --factory-startup --python art/skypalace.py -- src/assets/skyhalls.glb halls
    blender -b --factory-startup --python art/skypalace.py -- src/assets/skycourt.glb court

`halls` is all that is timber: the great hall, open to walk into, the tower behind it, wing towers, side halls and galleries.
`court` is all that is stone: the terraces with their stairs, the gate, the bridges, dragon pillars and bronzes.
After the Hall of Supreme Harmony for its rank, the Tang palace of Daming for its wings and high terraces, and the
Temple of Heaven for the round tower with its blue roofs. Metres, z up, front towards -y.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dragon import dragon, head, round_post
from halls import (PANE, PEARL, RED, M, V, X, Y, Z, column, dou, flight, galleries, great_hall, great_items, great_notes, lantern, lattice, lintel, move, rail,
                   ring, side_hall, side_notes, side_signs, turned, wedge)
from kit import DRAFT, MADE, ball, box, finish_set, floor, gather, lamp, paint, put, ramp, roofing, shape, solid, tube
from timber import Q, glyph, lay, plate, roof, scroll, sheet, spike

OUT, KIND = sys.argv[sys.argv.index('--') + 1:][:2]
SIZE = (4096 if KIND == 'court' else 2048) // (2 if DRAFT else 1)
bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(5)
MADE.update(azure=8, azureside=8, sea=8, seaside=8, drum=3, white=2, floor=2, inlay=11)

if KIND == 'halls':
    # The great hall under three roofs, with the throne inside.
    great_hall(2.6)
    great_notes(2.6)
    gather('greathall', great_items(2.6), far=0.1)

    # The tower of the ninth heaven: three round halls, one on the other, and six slender storeys above. One side of each.
    S = 2.4
    ring('drum1', 12, 7.9, 4.6, 10.3, 5.95, 2.4, 0.5, 0.31, 2, weight=0.9, segs=4, s=S)
    ring('drum2', 12, 5.85, 2.6, 7.95, 4.35, 2.1, 0.45, 0.31, 2, 0.75, weight=0.9, skin='wall', s=S)
    ring('drum3', 12, 4.25, 2.4, 6.15, 2.85, 1.95, 0.42, 0.3, 1, 0.65, weight=0.9, skin='wall', s=S)
    ring('slim', 8, 2.75, 2.45, 4.25, 2.3, 1.3, 0.75, 0.3, 1, 0.55, weight=1.1, skin='wall', s=S)
    # Its great door, facing the stairs.
    r = 7.9
    box('post', (0, -r - 0.16, 1.9), (3.9, 0.36, 3.8), w=0.03)
    box('gold', (0, -r - 0.3, 1.75), (3.1, 0.12, 3.5), w=0.02)
    for s in (-1, 1):
        box('door', (s * 0.73, -r - 0.38, 1.7), (1.38, 0.1, 3.3), w=0.02)
        for i in range(5):
            for k in range(7):
                ball('gold', (s * 0.73 + (i - 2) * 0.25, -r - 0.43, 0.36 + k * 0.45), 0.055, n=1)
        ball('gold', (s * 0.24, -r - 0.44, 1.72), 0.13, (1, 0.6, 1), 1)
        tube('gold', [V((s * 0.24 + math.sin(k * 0.785) * 0.13, -r - 0.52, 1.62 - math.cos(k * 0.785) * 0.13)) for k in range(9)], [0.02] * 9, 4)
        scroll('gold', s * 1.35, -r - 0.38, 3.55, 0.24, -s, thick=0.07, n=9, tail=0.6)
        lantern(s * 2.35, -r - 0.9, 3.0, 0.28)
    box('dark', (0, -r - 0.75, 4.05), (3.5, 0.14, 0.86), w=0.02)
    for s in (-1, 1):
        box('gold', (0, -r - 0.77, 4.05 + s * 0.48), (3.8, 0.2, 0.13), w=0.03)
        box('gold', (s * 1.82, -r - 0.77, 4.05), (0.14, 0.2, 1.06), w=0.03)
    glyph('NINTH HEAVEN', 0.46, [move((0, -r - 0.83, 4.05)) @ M.Rotation(Q, 4, 'X')], 2, 3.1)
    shape('tower_door', weight=1.4, scale=S)
    # Its crown: lotus, gourd, seven rings, moon and pearl.
    tube('gold', [V((0, 0, z)) for z in (0, 0.14, 0.4, 0.55, 0.75, 0.95, 1.15, 1.3)], [0.95, 1.05, 0.62, 0.74, 0.9, 0.7, 0.3, 0.12], 16)
    for k in range(12):
        a = k * math.tau / 12
        o = V((math.cos(a), math.sin(a), 0))
        spike('gold', o * 0.78 + Z * 0.3, o * 1.25 + Z * 0.75, 0.2, 5)
    tube('gold', [V((0, 0, 1.2)), V((0, 0, 4.4))], [0.1, 0.05], 6)
    for i in range(7):
        q = 0.66 - i * 0.065
        tube('gold', [V((math.cos(k * math.tau / 16) * q, math.sin(k * math.tau / 16) * q, 1.55 + i * 0.32)) for k in range(17)], [0.065] * 17, 5, up=Z)
    ball(PEARL, (0, 0, 4.25), 0.36, n=2)
    for k in range(4):
        o = V((math.cos(k * Q), math.sin(k * Q), 0))
        tube('gold', [V((0, 0, 3.8)) + o * 0.1, V((0, 0, 4.1)) + o * 0.46, V((0, 0, 4.55)) + o * 0.34, V((0, 0, 5.4))], [0.05, 0.075, 0.06, 0.01], 5, up=o)
    shape('crown', weight=1.4, scale=S)
    items = [('tower_door', M())]
    z = 0.0
    for name, h, rise in (('drum1', 4.6, 2.4), ('drum2', 2.6, 2.1), ('drum3', 2.4, 1.95)):
        items += [(name, move((0, 0, z * S)) @ turned(i * math.tau / 12)) for i in range(12)]
        r, out, inn = dict(drum1=(7.9, 10.3, 5.95), drum2=(5.85, 7.95, 4.35), drum3=(4.25, 6.15, 2.85))[name]
        solid(0, 0, r * S * 1.01, 0, (z + h) * S, low=z * S - 0.5)
        roofing(0, 0, out * 1.02 * S, 0, (z + h + 0.55) * S, rise * S, (out - inn) * S, 0)
        z += h + 0.42 + rise - 0.22
    k = 1.0
    for i in range(6):
        items += [('slim', move((0, 0, z * S)) @ M.Scale(k, 4) @ turned((j + 0.5) * math.tau / 8)) for j in range(8)]
        solid(0, 0, 2.8 * k * S, 0, (z + 2.45 * k) * S, low=z * S - 0.5)
        roofing(0, 0, 4.25 * k * 1.02 * S, 0, (z + 3.0 * k) * S, 1.3 * k * S, 1.95 * k * S, 0)
        if i % 2 == 0:
            lamp(0, -3.6 * k * S, (z + 1.4 * k) * S, 16)
        z += (2.45 + 0.42 + 1.3 - 0.2) * k
        k *= 0.93
    items.append(('crown', move((0, 0, z * S - 0.3))))
    lamp(0, 0, (z + 4.25) * S, 30, 'cold')
    for a in (-0.5, 0.5):
        lamp(math.sin(a) * 9.4 * S, -math.cos(a) * 9.4 * S, 3.4 * S, 15)
    gather('skytower', items, far=0.07)
    print('ART tower top', round((z + 5.3) * S, 1))

    # Wing towers: square, open below, two lit storeys above.
    S = 1.7
    ring('wing1', 4, 4.0, 3.7, 5.9, 3.1, 1.25, 1.0, 0.31, 3, weight=0.9, coat='tile', s=S, open_=True)
    ring('wing2', 4, 3.0, 2.1, 4.75, 2.2, 1.05, 0.9, 0.31, 3, 0.5, weight=0.9, coat='tile', s=S)
    ring('wing3', 4, 2.1, 1.9, 3.85, 0.1, 2.9, 0.85, 0.31, 2, 0.45, weight=0.9, coat='tile', s=S, segs=5)
    lay('floor', sheet('', [[V((x, y, 0)) for x in (-4.5, 4.5)] for y in (-4.5, 4.5)])[1], Z)
    lay('green', sheet('', [[V((x, y, 3.66)) for x in (-4, 4)] for y in (-4, 4)])[1], -Z)
    for i in range(-3, 4):
        box('blue', (i * 1.1, 0, 3.6), (0.14, 8, 0.12), w=0)
        box('blue', (0, i * 1.1, 3.6), (8, 0.14, 0.12), w=0)
    tube('gold', [V((0, 0, 11.75 + q)) for q in (0, 0.18, 0.42, 0.6, 0.85, 1.05, 1.6)], [0.42, 0.52, 0.24, 0.36, 0.38, 0.16, 0.02], 12)
    ball(PEARL, (0, 0, 13.25), 0.2, n=2)
    lantern(0, 0, 2.7, 0.42)
    shape('wing_heart', weight=1.0, scale=S)
    items, z = [('wing_heart', M())], 0.0
    for name, r, h, out, inn, rise in (('wing1', 4.0, 3.7, 5.9, 3.1, 1.25), ('wing2', 3.0, 2.1, 4.75, 2.2, 1.05), ('wing3', 2.1, 1.9, 3.85, 0.1, 2.9)):
        items += [(name, move((0, 0, z * S)) @ turned(i * Q)) for i in range(4)]
        if z:
            solid(0, 0, r * S, r * S, (z + h) * S, low=z * S - 0.5)
        roofing(0, 0, out * S, out * S, (z + h + 0.55) * S, rise * S, (out - inn) * S, (out - inn) * S)
        z += h + 0.42 + rise - 0.15
    for sx in (-1, 1):
        for sy in (-1, 1):
            solid(sx * 4 * S, sy * 4 * S, 0.42, 0, 3.7 * S)
            solid(sx * 4 / 3 * S, sy * 4 * S, 0.36, 0, 3.7 * S)
            solid(sx * 4 * S, sy * 4 / 3 * S, 0.36, 0, 3.7 * S)
    floor(0, 0, 4.5 * S, 4.5 * S, 0.02)
    lamp(0, 0, 2.6 * S, 14)
    gather('wing', items, far=0.1)
    print('ART wing top', round(z * S, 1))

    # Side halls, single-roofed, on a stone plinth, and galleries between them.
    side_hall(1.6)
    side_notes(1.6)
    gather('sidehall', [('side_quarter', M()), ('side_front', M())], far=0.12)
    side_signs(1.6, 'SCRIPTURES', 'ELIXIRS', 'STAR CHARTS', 'SPIRIT FORGE')
    galleries(4, 8)

else:
    # Stone ---------------------------------------------------------------------------------------------------------
    from skyplan import COURTS, ground

    # Retaining walls: courses ten metres wide and six high, set one on the other. They face -y.
    def course(cloud):
        lay('stone', sheet('', [[V((x, 0, z)) for x in (-5, 0, 5)] for z in (0, 3, 6)])[1], -Y)
        box('stone', (-5, -0.2, 3), (1.5, 0.5, 6), w=0.06)
        for z in (0.35, 5.65):
            box('white', (-5, -0.26, z), (1.7, 0.64, 0.3), w=0.04)
        for z in (0.95, 5.05):
            box('white', (0, -0.05, z), (7.6, 0.2, 0.26), w=0)
        for x in (-3.7, 3.7):
            box('white', (x, -0.05, 3), (0.26, 0.2, 4.3), w=0)
        if cloud:
            for s in (-1, 1):
                scroll('white', s * 0.6, -0.06, 3.35, 0.95, s, thick=0.17, n=9, tail=1.1)
                scroll('white', s * 2.2, -0.06, 2.6, 0.62, -s, thick=0.13, n=8, tail=0.7)
            ball('gold', (0, -0.05, 3.1), 0.42, (1, 0.5, 1), 1)

    def panel(z1=6.0):
        """What is left of a course from afar: its face, with the rest painted on."""
        lay('stone', sheet('', [[V((x, -0.12, z)) for x in (-5, 5)] for z in (0, z1)])[1], -Y)

    course(False)
    shape('course1', weight=0.45)
    panel()
    shape('course1~', weight=0.28, look='course1', reach=1.2)
    course(True)
    shape('course2', weight=0.5)
    panel()
    shape('course2~', weight=0.28, look='course2', reach=1.2)
    # Rooms look out of the rock: a pair of arched windows, each under its own little roof.
    course(False)
    for x in (-1.85, 1.85):
        arch = [V((x - 0.8, 0, 1.55)), V((x - 0.8, 0, 3.1))] + [V((x - math.cos(k * math.pi / 8) * 0.8, 0, 3.1 + math.sin(k * math.pi / 8) * 0.8)) for k in range(1, 8)] + [V((x + 0.8, 0, 3.1)), V((x + 0.8, 0, 1.55))]
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(p - Y * 0.06) for p in arch])
        lay(PANE, bm, -Y)
        tube('white', [p - Y * 0.14 for p in arch], [0.17] * len(arch), 4, 1, None, Y)
        for q in (-0.27, 0.27):
            box('beam', (x + q, -0.12, 2.6), (0.07, 0.08, 2.1), w=0)
        for z in (2.05, 2.6, 3.15):
            box('beam', (x, -0.12, z), (1.6, 0.08, 0.07), w=0)
        box('white', (x, -0.34, 1.42), (2.2, 0.62, 0.22), w=0.03)
        for q in (-0.7, 0.7):
            box('white', (x + q, -0.24, 1.18), (0.2, 0.4, 0.3), w=0)
        lay('tile', sheet('', [[V((x + u, y, z)) for u in (-1.35, 0, 1.35)] for y, z in ((-1.25, 4.24), (-0.7, 4.42), (0, 4.82))])[1], Z)
        lay('under', sheet('', [[V((x + u, y, z)) for u in (-1.35, 1.35)] for y, z in ((-1.25, 4.16), (0, 4.6))])[1], -Z)
        for k in range(6):
            u = x - 1.2 + k * 0.48
            tube('tile', [V((u, -1.27, 4.3)), V((u, -0.02, 4.87))], [0.1] * 2, 4, up=X)
        for s in (-1, 1):
            tube('trim', [V((x + s * 1.36, 0, 4.9)), V((x + s * 1.38, -0.75, 4.5)), V((x + s * 1.44, -1.3, 4.36)), V((x + s * 1.52, -1.52, 4.62))], [0.08, 0.08, 0.08, 0.02], 5, up=X)
            tube('green', [V((x + s * 0.95, -0.02, 3.75)), V((x + s * 0.95, -0.85, 4.16))], [0.07, 0.07], 4, up=X)
    shape('course3', weight=0.6)
    panel()
    shape('course3~', weight=0.34, look='course3', reach=2.0)
    # The top course carries a cornice with dragon spouts, and the balustrade.
    course(False)
    for z, d, h in ((5.0, 0.55, 0.3), (5.36, 0.9, 0.34), (5.8, 1.3, 0.42)):
        box('white', (0, -d / 2 + 0.2, z), (10, d + 0.4, h), w=0.04)
    for x in (-5, 0):
        p = [V((x, -1.0, 5.5)), V((x, -1.6, 5.55)), V((x, -2.0, 5.42)), V((x, -2.25, 5.28))]
        tube('white', p, [0.24, 0.27, 0.22, 0.12], 7)
        for s in (-1, 1):
            tube('white', [V((x + s * 0.12, -1.55, 5.72)), V((x + s * 0.2, -1.3, 5.95)), V((x + s * 0.28, -0.98, 6.02))], [0.07, 0.055, 0.01], 4)
            ball('white', (x + s * 0.14, -1.72, 5.68), 0.08, n=1)
    rail(V((-5, -0.7, 6.0)), V((5, -0.7, 6.0)), last=False)
    shape('coping', weight=0.55)
    panel(4.9)
    lay('white', sheet('', [[V((x, y, z)) for x in (-5, 5)] for y, z in ((-0.12, 4.9), (-0.95, 5.55), (-1.1, 5.62), (-1.1, 6.02))])[1], -Y)
    shape('coping~', weight=0.28, look='coping', reach=1.6)
    lay('white', sheet('', [[V((x, y, z)) for x in (-5, 5)] for y, z in ((-1.1, 6.02), (0.2, 6.02))])[1], Z)
    for s in (-1, 1):
        lay('white', sheet('', [[V((x, -0.7 + s * 0.12, z)) for x in (-5, 5)] for z in (6.0, 7.05)])[1], Y * s)
    lay('white', sheet('', [[V((x, y, 7.05)) for x in (-5, 5)] for y in (-0.82, -0.58)])[1], Z)
    shape('coping~2', weight=0.12)
    # A pier for the corners, a course high, and the lamp house that tops it.
    box('stone', (0, 0, 3), (3.4, 3.4, 6), w=0.1)
    for z in (0.35, 5.65):
        box('white', (0, 0, z), (3.7, 3.7, 0.3), w=0.05)
    for a in range(4):
        m = turned(a * Q)
        box('white', (0, -1.72, 3), (2.2, 0.14, 4.0), w=0, m=m)
        box('stone', (0, -1.76, 3), (1.8, 0.14, 3.6), w=0, m=m)
    shape('pier', weight=0.5)
    for a in range(4):
        lay('stone', sheet('', [[turned(a * Q) @ V((x, -1.86, z)) for x in (-1.86, 1.86)] for z in (0, 6)])[1], turned(a * Q).to_3x3() @ -Y)
    shape('pier~', weight=0.28, look='pier', reach=0.6)
    for z, q, h in ((0.15, 4.1, 0.34), (0.5, 3.4, 0.4), (0.9, 2.2, 0.5)):
        box('white', (0, 0, z), (q, q, h), w=0.05)
    box(PANE, (0, 0, 1.95), (1.35, 1.35, 1.5), w=0)
    for a in range(4):
        m = turned(a * Q)
        box('white', (0.75, -0.75, 1.95), (0.3, 0.3, 1.7), w=0.03, m=m)
        for q in (-0.33, 0, 0.33):
            box('white', (q, -0.71, 1.95), (0.07, 0.08, 1.5), w=0, m=m)
        box('white', (0, -0.71, 1.95), (1.3, 0.08, 0.07), w=0, m=m)
    box('white', (0, 0, 2.86), (2.0, 2.0, 0.2), w=0.03)
    for a in range(4):
        bm = bmesh.new()
        rows = [[(-1.55, -1.55, 3.12), (0, -1.45, 2.94), (1.55, -1.55, 3.12)], [(-0.6, -0.6, 3.5), (0, -0.6, 3.46), (0.6, -0.6, 3.5)], [(-0.1, -0.1, 4.2), (0, -0.1, 4.2), (0.1, -0.1, 4.2)]]
        q = sheet('', [[turned(a * Q) @ V(p) for p in r] for r in rows])[1]
        lay('tile', q, Z)
        q = sheet('', [[turned(a * Q) @ (V(p) - Z * 0.08) for p in r] for r in rows[:2]])[1]
        lay('white', q, -Z)
    tube('gold', [V((0, 0, 4.15 + q)) for q in (0, 0.12, 0.26, 0.4, 0.75)], [0.2, 0.26, 0.12, 0.17, 0.01], 8)
    shape('lamphouse', weight=0.9)

    # The pavement comes in fields of ten metres: flagstones in broken bond, each a little apart from the next, and a carved walk of white stone.
    for name, seed in (('field1', 0), ('field2', 1), ('field3', 2)):
        lay('floor', sheet('', [[V((x, y, -0.03)) for x in (-5, 5)] for y in (-5, 5)])[1], Z)
        for j in range(5):
            cut = [-5 + 2.5 * k + (1.25 if (j + seed) % 2 else 0) for k in range(5)]
            cut = sorted({-5, 5, *[min(5, q) for q in cut]})
            for a, b in zip(cut, cut[1:]):
                big = (j * 7 + round(a * 3) + seed * 5) % 9 == 0
                lay('white' if big else 'paving', sheet('', [[V((x, y, 0)) for x in (a + 0.035, b - 0.035)] for y in (-5 + 2 * j + 0.035, -3 + 2 * j - 0.035)])[1], Z)
        shape(name, weight=0.95)
        lay('paving', sheet('', [[V((x, y, 0)) for x in (-5, 5)] for y in (-5, 5)])[1], Z)
        shape(name + '~', weight=0.3, look=name, reach=0.4)
    lay('floor', sheet('', [[V((x, y, 0.0)) for x in (-4.5, 4.5)] for y in (-5, 5)])[1], Z)
    for s in (-1, 1):
        lay('inlay', sheet('', [[V((s * 4.2 + p, y, 0.02)) for p in (-0.24, 0.24)] for y in (-5, 5)])[1], Z)
        for y in (-2.5, 2.5):
            lay('white', sheet('', [[V((s * 1.95 + p, y + q, 0.02)) for p in (-1.92, 1.92)] for q in (-2.46, 2.46)])[1], Z)
    for y in (-2.5, 2.5):
        plate('inlay', V((0, y, 0.03)), 1.5, Z, 24)
        plate('white', V((0, y, 0.035)), 1.32, Z, 24)
        for k in range(8):
            a = k * math.tau / 8
            tube('jade', [V((math.cos(a) * 0.3, y + math.sin(a) * 0.3, 0.04)), V((math.cos(a) * 0.75, y + math.sin(a) * 0.75, 0.06)), V((math.cos(a) * 1.15, y + math.sin(a) * 1.15, 0.04))], [0.05, 0.2, 0.02], 5, 0.3, None, Z)
        ball('gold', (0, y, 0.04), 0.2, (1, 1, 0.3), 1)
        for s in (-1, 1):
            m_ = move((s * 2.75, y, 0.03)) @ M.Rotation(-Q, 4, 'X')
            tube('white', [m_ @ V((math.cos(k * 0.7) * 0.8 * (1 - k * 0.1), 0, math.sin(k * 0.7) * 0.8 * (1 - k * 0.1))) for k in range(10)], [0.09] * 10, 4, 0.5, None, Z)
    shape('walk', weight=0.95)
    lay('white', sheet('', [[V((x, y, 0.02)) for x in (-4.5, 4.5)] for y in (-5, 5)])[1], Z)
    shape('walk~', weight=0.3, look='walk', reach=0.4)

    # The courts: floors, stairs, and what belongs to one court only.
    def court(i, holes=(), wheel=None):
        """The pavement of a court, leaving out what lies in `holes` (x0, x1, y0, y1); the walk down its middle gives way to the `wheel` (y0, y1)."""
        h, w, back, front = COURTS[i]
        y0, y1 = -front, -back
        xs = sorted({-w, w, *[q for o in holes for q in o[:2]], *[-w + 10 * k for k in range(1, round(w / 5))]})
        ys = sorted({y0, y1, *[q for o in holes for q in o[2:]], *[y0 + 10 * k for k in range(1, int((y1 - y0) / 10) + 1)]})
        for a, b in zip(xs, xs[1:]):
            for c, d in zip(ys, ys[1:]):
                x, y = (a + b) / 2, (c + d) / 2
                if d - c < 0.01 or b - a < 0.01 or y > y1 or any(o[0] < x < o[1] and o[2] < y < o[3] for o in holes):
                    continue
                n = round(x * 0.31 + y * 0.77)
                whole = abs(b - a - 10) < 0.1 and abs(d - c - 10) < 0.1
                yield f'field{n % 3 + 1}', move((x, y, h)) @ (turned((n % 2) * 2 * Q) if whole else M.Diagonal(((b - a) / 10, (d - c) / 10, 1, 1)))
        for c, d in zip(ys, ys[1:]):
            y = (c + d) / 2
            if y < y1 and d - c > 0.01 and not any(o[0] < 0 < o[1] and o[2] < y < o[3] for o in holes) and not (wheel and wheel[0] < y < wheel[1]):
                yield 'walk', move((0, y, h + 0.012)) @ M.Diagonal((1, (d - c) / 10, 1, 1))

    def floors(i, holes=()):
        """What can be stood on: the court as strips round its holes."""
        h, w, back, front = COURTS[i]
        y0, y1 = -front, -back
        cuts = sorted({y0, y1, *[min(max(q, y0), y1) for o in holes for q in o[2:]]})
        for c, d in zip(cuts, cuts[1:]):
            y = (c + d) / 2
            gaps = sorted((o[0], o[1]) for o in holes if o[2] < y < o[3])
            x = -w
            for a, b in gaps + [(w, w)]:
                if a - x > 0.01:
                    floor((x + a) / 2, y, (a - x) / 2, (d - c) / 2 + 0.01, h)
                x = max(x, b)

    def wall(items, x0, y0, x1, y1, top, gaps=(), bare=(), step=None):
        """
        A retaining wall from corner to corner, its front on the right hand going that way, as deep as the ground asks. Nothing stands in
        `gaps` and there is no balustrade in `bare`, both counted along it. `step` is the height and half width of the court at its foot.
        """
        a, b = V((x0, y0, 0)), V((x1, y1, 0))
        n = round((b - a).length / 10)
        d = (b - a) / n
        turn = math.atan2(d.y, d.x)
        out = V((d.y, -d.x, 0)).normalized()
        for i in range(n):
            c = a + d * (i + 0.5)
            if any(g0 < (c - a).length < g1 for g0, g1 in gaps):
                continue
            low = min(ground(p.x, -p.y) for p in (c, c + d * 0.5 + out, c - d * 0.5 + out))
            if step and abs(c.x) + d.length / 2 < step[1] + 0.5:
                low = max(low, step[0])
            deep = max(1, math.ceil((top - low - 0.35) / 6))
            m = turned(turn) @ M.Diagonal((d.length / 10, 1, 1, 1))
            rim = not any(g0 < (c - a).length < g1 for g0, g1 in bare)
            for k in range(deep):
                name = ('coping' if rim else 'course1') if k == 0 else 'course3' if (i + k) % 2 and top - 6 * (k + 1) >= low - 1 else 'course2' if (i + 2 * k) % 3 == 0 else 'course1'
                items.append((name, move((c.x, c.y, top - 6 * (k + 1))) @ m))
            mid = c - out * 0.7
            solid(mid.x, mid.y, d.length / 2 + 0.1, 0.75, top - 0.3, turn, top - 6 * deep)
            if rim:
                q = c + out * 0.7
                solid(q.x, q.y, d.length / 2, 0.15, top + 1.0, turn, top - 0.3)

    def pier(items, x, y, top, deep, lampy=True):
        for k in range(deep):
            items.append(('pier', move((x, y, top - 6 * (k + 1)))))
        items.append(('lamphouse', move((x, y, top))))
        solid(x, y, 1.75, 1.75, top + 1, 0, top - 6 * deep)
        solid(x, y, 0.95, 0.95, top + 3.4, 0, top)
        if lampy:
            lamp(x, y, top + 2, 13)

    # The great stair from the first court to the second, with a carved ramp of cloud and dragon between its flights.
    ya, yb, up = -132.0, -103.0, 18.0
    for s in (-1, 1):
        flight(s * 6.4, ya, yb, 0, up, 6.6, 45)
        for x in (2.75, 10.1):
            wedge('white', s * x - 0.35, s * x + 0.35, ya - 1.2, yb, -0.5, -0.5, 0, 0)
            bm = bmesh.new()
            c = [bm.verts.new((s * x + q, y, z)) for y, z in ((ya - 1.2, -0.5), (ya - 1.2, 0.35), (ya, 0.35), (yb, up + 0.1), (yb, -0.5)) for q in (-0.36, 0.36)]
            for f in ((0, 1, 3, 2), (2, 3, 5, 4), (4, 5, 7, 6), (0, 2, 4, 6, 8), (1, 9, 7, 5, 3)):
                bm.faces.new([c[k] for k in f])
            put('white', bm)
            rail(V((s * x, ya, 0.3)), V((s * x, yb, up + 0.05)), 2.6)
        head('white', V((s * 10.1, ya - 0.8, 0.9)), V((0, -1, 0.12)), Z, 0.42, 1)
    ramp_m = move((0, (ya + yb) / 2, up / 2 - 0.05)) @ M.Rotation(math.atan2(up, yb - ya), 4, 'X')
    slope = math.hypot(up, yb - ya)
    box('white', (0, 0, -0.1), (4.9, slope, 0.5), w=0.05, m=ramp_m)
    p = [ramp_m @ V((1.35 * math.sin(t * 0.62), -slope / 2 + 3 + (slope - 7) * t / 40, 0.42)) for t in range(41)]
    dragon('gold', p, [ramp_m.to_3x3() @ Z] * 41, 0.42, sides=8, look=ramp_m.to_3x3() @ V((0, 1, 0.35)), fine=2)
    for i in range(9):
        for s in (-1, 1):
            c = ramp_m @ V((s * 1.75, -slope / 2 + 2 + i * 3.7, 0.18))
            pts = [ramp_m @ V((s * (1.62 + math.cos(k * 0.75 + i) * 0.55 * (1 - k * 0.09)), -slope / 2 + 2 + i * 3.7 + math.sin(k * 0.75 + i) * 0.55 * (1 - k * 0.09), 0.2)) for k in range(9)]
            tube('inlay', pts, [0.11] * 9, 4, up=ramp_m.to_3x3() @ Z)
    shape('stairs_a', weight=0.6)

    def double(name, y, x0, x1, z0, z1, wide=6.5):
        """Twin stairs that climb a wall to both sides, one half: from x0 at height z0 to x1 at z1, against the wall at `y`."""
        n = round((z1 - z0) / 0.4)
        for i in range(n):
            a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
            h, g = z0 + (z1 - z0) * (i + 1) / n, z0 + (z1 - z0) * i / n
            lay('paving', sheet('', [[V((p, q, h)) for p in (a - 0.04, b)] for q in (y - wide, y)])[1], Z)
            lay('white', sheet('', [[V((a, q, r)) for q in (y - wide, y)] for r in (g, h)])[1], -X)
        front = y - wide
        k = round((x1 - x0) / 5)
        for i in range(k):
            a, b = x0 + (x1 - x0) * i / k, x0 + (x1 - x0) * (i + 1) / k
            za, zb = z0 + (z1 - z0) * i / k, z0 + (z1 - z0) * (i + 1) / k
            wedge('stone', a, b, front - 0.02, front + 0.7, z0 - 0.5, z0 - 0.5, za + 0.05, zb + 0.05)
            box('stone', (b, front - 0.16, (z0 + zb) / 2 - 0.4), (0.9, 0.4, zb - z0 + 0.6), w=0.04)
            if za - z0 > 4:
                for zz in range(int((za - z0 - 1.5) // 4)):
                    scroll('white', (a + b) / 2, front - 0.06, z0 + 2.4 + zz * 4, 0.8, 1 if (i + zz) % 2 else -1, thick=0.15, n=10, tail=0.9)
        wedge('white', x0 - 0.6, x1, front - 0.3, front + 0.4, z0 - 0.5, z1 - 1.2, z0 + 0.3, z1 + 0.42)
        rail(V((x0, front + 0.05, z0 + 0.3)), V((x1, front + 0.05, z1 + 0.05)), 2.6)
        # The landing at the head of the stairs.
        box('stone', (x1 + 3.5, y - wide / 2, (z0 + z1) / 2 - 0.5), (7, wide, z1 - z0 + 0.9), w=0.05)
        box('white', (x1 + 3.5, y - wide / 2, z1 - 0.25), (7.3, wide + 0.3, 0.4), w=0.05)
        lay('paving', sheet('', [[V((p, q, z1 + 0.01)) for p in (x1 - 0.02, x1 + 7)] for q in (y - wide, y)])[1], Z)
        rail(V((x1, front + 0.05, z1)), V((x1 + 6.9, front + 0.05, z1)), 2.4)
        rail(V((x1 + 6.9, front + 0.05, z1)), V((x1 + 6.9, y - 0.4, z1)), 2.4, last=False)
        head('white', V((x0 - 0.5, front + 0.05, z0 + 0.95)), V((-1, 0, 0.12)), Z, 0.4, 1)
        shape(name, 'x', weight=0.5)

    def double_notes(y, x0, x1, z0, z1, wide=6.5):
        for s in (-1, 1):
            ramp(s * (x0 + x1) / 2, y - wide / 2, wide / 2, (x1 - x0) / 2 + 0.05, z0, z1, -s * Q)
            floor(s * (x1 + 3.5), y - wide / 2, 3.5, wide / 2, z1 + 0.01)
            k = round((x1 - x0) / 5)
            for i in range(k):
                a, b = x0 + (x1 - x0) * i / k, x0 + (x1 - x0) * (i + 1) / k
                zb = z0 + (z1 - z0) * (i + 1) / k
                solid(s * (a + b) / 2, y - wide + 0.1, (b - a) / 2, 0.3, zb + 1.0, 0, z0 - 0.5)
            solid(s * (x1 + 3.5), y - wide + 0.1, 3.5, 0.3, z1 + 1.0, 0, z0 - 0.5)
            solid(s * (x1 + 6.8), y - wide / 2, 0.3, wide / 2, z1 + 1.0, 0, z0 - 0.5)

    double('stairs_b', -68.0, 12.0, 52.0, 18.0, 42.0)
    double('stairs_c', 42.0, 8.0, 54.0, 42.0, 72.0)
    # Between the twin stairs a dragon as big as a house leans out of the wall and pours the spring of the palace into its basin.
    y = -68.0
    for z0, z1, r in ((18, 33, 9.0),):
        box('white', (0, y - 0.5, 27), (15, 1.4, 18.6), w=0.1)
        box('azure', (0, y - 1.0, 27), (12.6, 0.7, 16.4), w=0.1)
        box('white', (0, y - 1.4, 36.6), (16.4, 2.6, 0.9), w=0.08)
        box('white', (0, y - 1.7, 37.4), (17.4, 3.4, 0.7), w=0.08)
    knots = [V(q) for q in ((5.6, -0.1, 20.4), (4.6, -0.3, 22.4), (5.0, -0.4, 25.2), (4.3, -0.5, 28.2), (1.6, -0.5, 29.0), (-1.6, -0.45, 27.0), (-4.4, -0.5, 27.6), (-4.8, -0.6, 31.0), (-2.6, -0.7, 33.4), (0.4, -0.9, 33.9), (2.0, -1.5, 32.6), (1.0, -2.6, 31.0))]
    p = []
    for i in range(len(knots) - 1):
        # A smooth line through the knots.
        a, b, c, d = knots[max(0, i - 1)], knots[i], knots[i + 1], knots[min(len(knots) - 1, i + 2)]
        for k in range(6):
            t = k / 6
            p.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) + V((0, y - 1.3, 0)))
    p.append(knots[-1] + V((0, y - 1.3, 0)))
    dragon('white', p, [-Y] * len(p), 0.95, (0.2, 0.36, 0.56, 0.72), 10, V((-0.12, -1, -0.16)), 1, 2, 1.15)
    for s in (-1, 1):
        scroll('white', s * 4.6, y - 1.4, 20.4, 1.5, s, thick=0.34, n=11, tail=1.2)
        scroll('white', s * 2.4, y - 1.4, 19.9, 1.1, -s, thick=0.28, n=10, tail=1.0)
        scroll('white', s * 4.9, y - 1.4, 35.0, 0.8, s, thick=0.2, n=9, tail=0.8)
    n = 40
    for r0, r1, z in ((9.0, 8.1, 19.1),):
        pts = [(math.cos(math.pi + k * math.pi / n), math.sin(math.pi + k * math.pi / n)) for k in range(n + 1)]
        c0 = V((0, y - 1.2, 0))
        for (ra, za), (rb, zb) in zip(((r0 + 0.5, 17.6), (r0 + 0.2, 18.5), (r0 + 0.35, 18.7), (r0 + 0.35, z), (r1, z), (r1, 17.9)), ((r0 + 0.2, 18.5), (r0 + 0.35, 18.7), (r0 + 0.35, z), (r1, z), (r1, 17.9), (0.1, 17.8))):
            bm = sheet('', [[c0 + V((p[0] * q, p[1] * q, h)) for p in pts] for q, h in ((ra, za), (rb, zb))])[1]
            bm.normal_update()
            put('white' if rb > 1 else 'inlay', bm, tidy=False)
    shape('fountain', weight=0.6)

    # The three marble terraces under the great hall: x > 0. Front and back differ, so only the halves mirror.
    tiers = ((47.0, 29.0, 2.6), (43.0, 25.0, 5.2), (39.0, 21.0, 7.8))
    for k, (w, d, z) in enumerate(tiers):
        lo = z - 2.6
        for y in (-d, d):
            box('white', (w / 2, y, lo + 1.3), (w, 0.3, 2.6), w=0)
            box('white', (w / 2 + 0.1, y, lo + 0.25), (w + 0.4, 0.8, 0.5), w=0.04)
            box('white', (w / 2 + 0.1, y, z - 0.16), (w + 0.4, 0.9, 0.32), w=0.04)
            for i in range(round(w / 5)):
                x = w - 2.5 - i * 5
                if x < 9 and y < 0:
                    continue
                box('stone', (x, y + math.copysign(0.13, y), lo + 1.4), (3.9, 0.2, 1.3), w=0)
                scroll('white', x, y + math.copysign(0.25, y), lo + 1.45, 0.42, 1, thick=0.09, n=9, tail=0.8)
        box('white', (w, 0, lo + 1.3), (0.3, 2 * d, 2.6), w=0)
        box('white', (w, 0, lo + 0.25), (0.8, 2 * d + 0.6, 0.5), w=0.04)
        box('white', (w, 0, z - 0.16), (0.9, 2 * d + 0.6, 0.32), w=0.04)
        inn = tiers[k + 1] if k < 2 else (0, 0, 0)
        a = inn[1]
        for x0, x1, y0, y1 in ((0, w, -d, -a), (0, w, a, d), (inn[0], w, -a, a)) if k < 2 else ((0, w, -d, d),):
            m = max(1, round((x1 - x0) / 8))
            for i in range(m):
                p, q = x0 + (x1 - x0) * i / m, x0 + (x1 - x0) * (i + 1) / m
                lay('paving', sheet('', [[V((u, v, z + 0.005)) for u in (p, q)] for v in (y0, y1)])[1], Z)
        e = 0.1
        rail(V((9.6, -d + e, z)), V((w - e, -d + e, z)))
        rail(V((w - e, -d + e, z)), V((w - e, -3.4, z)) if k == 2 else V((w - e, d - e, z)))
        if k == 2:
            rail(V((w - e, 3.4, z)), V((w - e, d - e, z)))
        rail(V((w - e, d - e, z)), V((5.3, d - e, z)))
    ya, yb = -35.0, -21.0
    for x, wide in ((5.6, 5.0),):
        flight(x, ya, yb, 0, 7.8, wide, 20)
    for x in (2.75, 8.5):
        bm = bmesh.new()
        c = [bm.verts.new((x + q, y, z)) for y, z in ((ya - 1.0, -0.2), (ya - 1.0, 0.35), (ya, 0.35), (yb, 7.9), (yb, -0.2)) for q in (-0.32, 0.32)]
        for f in ((0, 1, 3, 2), (2, 3, 5, 4), (4, 5, 7, 6), (0, 2, 4, 6, 8), (1, 9, 7, 5, 3)):
            bm.faces.new([c[k] for k in f])
        put('white', bm)
        rail(V((x, ya, 0.3)), V((x, yb, 7.85)), 2.4)
    # Behind, a narrower stair goes down to the foot of the tower's court.
    flight(2.3, 33.0, 21.0, 0, 7.8, 4.7, 20)
    bm = bmesh.new()
    c = [bm.verts.new((4.9 + q, y, z)) for y, z in ((34.0, -0.2), (34.0, 0.35), (33.0, 0.35), (21.0, 7.9), (21.0, -0.2)) for q in (-0.32, 0.32)]
    for f in ((0, 1, 3, 2), (2, 3, 5, 4), (4, 5, 7, 6), (0, 2, 4, 6, 8), (1, 9, 7, 5, 3)):
        bm.faces.new([c[k] for k in f])
    put('white', bm)
    rail(V((4.9, 33.0, 0.3)), V((4.9, 21.0, 7.85)), 2.4)
    tilt = move((0, (ya + yb) / 2, 3.85)) @ M.Rotation(math.atan2(7.8, yb - ya), 4, 'X')
    long = math.hypot(7.8, yb - ya)
    box('white', (1.25, 0, 0), (2.5, long, 0.4), w=0, m=tilt)
    for i in range(6):
        pts = [tilt @ V((1.3 + math.cos(k * 0.75 + i) * 0.72 * (1 - k * 0.09), -long / 2 + 1.4 + i * 2.6 + math.sin(k * 0.75 + i) * 0.72 * (1 - k * 0.09), 0.24)) for k in range(9)]
        tube('gold', pts, [0.13] * 9, 5, up=tilt.to_3x3() @ Z)
    shape('hallbase', 'x', weight=0.6)

    # A high base for each wing of the great hall, and the arch that carries a gallery over to it.
    for a in range(4):
        m = turned(a * Q)
        lay('stone', sheet('', [[m @ V((x * (1.1 - 0.013 * z), -10.4 + 0.115 * z, z)) for x in (-9.5, 0, 9.5)] for z in (0, 7.8)])[1], m.to_3x3() @ -Y)
        for z, q in ((0.3, 10.6), (7.55, 9.75)):
            box('white', (0, -q, z), (2 * q + 0.4, 0.6, 0.5), w=0.05, m=m)
        for x in (-5, 5):
            box('white', (x, -9.95, 3.9), (3.4, 0.24, 4.2), w=0.03, m=m)
            box('stone', (x, -10.02, 3.9), (2.8, 0.24, 3.6), w=0.03, m=m)
    lay('paving', sheet('', [[V((x, y, 7.81)) for x in (-9.6, 0, 9.6)] for y in (-9.6, 0, 9.6)])[1], Z)
    for a, b in (((-9.4, -9.4), (9.4, -9.4)), ((9.4, -9.4), (9.4, 9.4)), ((9.4, 9.4), (-9.4, 9.4)), ((-9.4, 9.4), (-9.4, 3.4)), ((-9.4, -3.4), (-9.4, -9.4))):
        rail(V((*a, 7.8)), V((*b, 7.8)), last=False)
    shape('wingbase', weight=0.5)
    # Its top runs along x from -12 to 12 at the height of the terrace, a wide round arch below.
    n = 18
    for s in (-1, 1):
        bm = bmesh.new()
        ring = [(-12.2, 0)] + [(math.cos(math.pi - k * math.pi / n) * 7.4, max(0, math.sin(k * math.pi / n)) * 5.6) for k in range(n + 1)] + [(12.2, 0)]
        low = [bm.verts.new((x, s * 3.3, z)) for x, z in ring]
        high = [bm.verts.new((x, s * 3.3, 7.8)) for x, z in ring]
        for i in range(len(ring) - 1):
            bm.faces.new((low[i], low[i + 1], high[i + 1], high[i]))
        lay('stone', bm, Y * s)
        tube('white', [V((x, s * 3.36, z)) for x, z in ring[1:-1]], [0.3] * (n + 1), 5, up=Y)
        box('white', (0, s * 3.4, 7.55), (24.4, 0.5, 0.5), w=0.05)
        rail(V((-12, s * 3.2, 7.8)), V((12, s * 3.2, 7.8)), last=False)
    lay('stone', sheet('', [[V((math.cos(math.pi - k * math.pi / n) * 7.4, y, math.sin(k * math.pi / n) * 5.6)) for k in range(n + 1)] for y in (-3.3, 3.3)])[1], -Z)
    lay('paving', sheet('', [[V((x, y, 7.81)) for x in (-12.2, 0, 12.2)] for y in (-3.3, 3.3)])[1], Z)
    shape('flyover', weight=0.6)

    # Three round terraces under the tower, a slice of fifteen degrees, and their stairs.
    N = 24
    t = math.tan(math.pi / N)
    rings = ((30.0, 27.0, 2.2), (27.0, 24.0, 4.4), (24.0, 17.0, 6.6))
    for r, inn, z in rings:
        w = r * t
        box('white', (0, -r + 0.1, z - 1.1), (2 * w, 0.3, 2.2), w=0)
        box('white', (0, -r + 0.05, z - 1.95), (2 * w + 0.1, 0.8, 0.5), w=0.04)
        box('white', (0, -r + 0.05, z - 0.16), (2 * w + 0.1, 0.9, 0.32), w=0.04)
        box('inlay', (0, -r - 0.06, z - 1.05), (2 * w - 1.6, 0.16, 0.9), w=0)
        scroll('gold', 0.2, -r - 0.18, z - 1.02, 0.34, 1, thick=0.075, n=9, tail=0.9)
        lay('paving', sheet('', [[V((s * q * t, -q, z + 0.005)) for s in (-1, 1)] for q in (r, inn)])[1], Z)
    shape('round', weight=0.7)
    for r, inn, z in rings:
        rail(V((-(r - 0.2) * t, -r + 0.2, z)), V(((r - 0.2) * t, -r + 0.2, z)), 2.6, last=False)
    shape('round_rail', weight=0.9)
    ya, yb = -36.6, -24.0
    for s in (-1, 1):
        flight(s * 2.9, ya, yb, 0, 6.6, 3.4, 17)
        for x in (0.95, 4.85):
            bm = bmesh.new()
            c = [bm.verts.new((s * x + q, y, z)) for y, z in ((ya - 1.0, -0.2), (ya - 1.0, 0.35), (ya, 0.35), (yb, 6.7), (yb, -0.2)) for q in (-0.28, 0.28)]
            for f in ((0, 1, 3, 2), (2, 3, 5, 4), (4, 5, 7, 6), (0, 2, 4, 6, 8), (1, 9, 7, 5, 3)):
                bm.faces.new([c[k] for k in f])
            put('white', bm)
            if x > 2:
                rail(V((s * x, ya, 0.3)), V((s * x, yb, 6.65)), 2.4)
    tilt = move((0, (ya + yb) / 2, 3.3)) @ M.Rotation(math.atan2(6.6, yb - ya), 4, 'X')
    box('inlay', (0, 0, 0), (1.5, math.hypot(6.6, yb - ya), 0.4), w=0, m=tilt)
    shape('round_stairs', weight=0.8)

    # Heaven's gate: three ways through white jade pillars under four golden roofs. Sculpted at half size, a quarter of it.
    S = 2.2
    for x, h in ((2.3, 6.3), (5.6, 4.7)):
        for z, q, k in ((0.2, 1.5, 0.4), (0.52, 1.25, 0.26), (0.78, 1.36, 0.26)):
            box('white', (x, 0, z), (q, q, k), w=0.05)
        box('white', (x, 0, 0.9 + (h - 0.9) / 2), (0.78, 0.78, h - 0.9), w=0.09)
        for z in (1.15, h - 0.45):
            box('trim', (x, 0, z), (0.86, 0.86, 0.12), w=0.02)
    for (a, b), z, tall in (((0, 2.3), 5.5, 1), ((2.3, 5.6), 3.95, 0)):
        for dz, h, q in ((0, 0.42, 'blue'), (0.62, 0.36, 'green')):
            box('beam', ((a + b) / 2, 0, z + dz), (b - a, 0.42, h), w=0)
            n = 2 if a else 1
            for i in range(n):
                u, v = a + (b - a) * i / n + 0.12, a + (b - a) * (i + 1) / n - 0.12
                u = 0 if not a else u
                box('trim', ((u + v) / 2, 0, z + dz), (v - u, 0.48, h * 0.74), w=0)
                box(q, ((u + v) / 2, 0, z + dz), (v - u - 0.12, 0.52, h * 0.54), w=0)
        box('jade', ((a + b) / 2, 0, z + 0.31), (b - a, 0.14, 0.22), w=0)
        for k, (dx, r) in enumerate(((0.55, 0.26), (1.0, 0.16))):
            scroll('trim', b - 0.05 - dx, 0.1, z - 0.28 - 0.08 * k, r, 1, thick=0.075, n=9)
            if a:
                scroll('trim', a + 0.05 + dx, 0.1, z - 0.28 - 0.08 * k, r, -1, thick=0.075, n=9)
        m = 4 if a else 3
        for i in range(m):
            dou(a + (b - a) * (i + (0.5 if a else 0)) / m, 0.12, z + 0.8, 0.8)
    look = dict(step=0.27, colours=('green', 'trim'), under='under', sweep=2.2)
    roof(0, 3.55, 2.35, 1.45, 6.72, 1.35, 0.62, False, beasts=(0.12, 0.3), wall=(2.6, 0.3), **look)
    roof(2.75, 7.05, 5.9, 1.3, 5.16, 1.1, 0.58, True, beasts=(0.14, 0.34), wall=(5.8, 0.3), **look)
    shape('gate_quarter', 'xy', weight=1.0, scale=S)
    # Dragons wind up the inner pillars and look at each other over the way.
    p, u = round_post(0.62, 0.95, 5.0, 2.1, 52, 1.2, 0.05, 0.5)
    dragon('gold', [q + V((2.3, 0, 0)) for q in p], u, 0.2, sides=7, look=V((-0.7, -0.8, 0.0)), fine=1, spines=2)
    for y in (-1.7, 1.7):
        # Lions of white jade on their stands.
        x = 3.95
        box('white', (x, y, 0.3), (1.0, 1.3, 0.6), w=0.05)
        box('inlay', (x, y, 0.3), (0.8, 1.34, 0.36), w=0)
        d = -1 if y < 0 else 1
        ball('white', (x, y - d * 0.18, 0.98), 0.4, (0.85, 1.05, 1.0), 2)
        ball('white', (x, y + d * 0.16, 1.2), 0.36, (0.95, 0.8, 1.1), 2)
        ball('white', (x, y + d * 0.34, 1.72), 0.36, (1, 0.95, 0.95), 2)
        ball('white', (x, y + d * 0.62, 1.62), 0.2, (1.15, 0.8, 0.8), 1)
        for q in (-1, 1):
            tube('white', [V((x + q * 0.24, y + d * 0.3, 1.2)), V((x + q * 0.25, y + d * 0.42, 0.9)), V((x + q * 0.25, y + d * 0.46, 0.62))], [0.15, 0.12, 0.14], 7, up=X)
            ball('white', (x + q * 0.3, y - d * 0.3, 0.78), 0.24, (0.8, 1.3, 0.8), 1)
            spike('white', V((x + q * 0.2, y + d * 0.3, 1.98)), V((x + q * 0.32, y + d * 0.28, 2.24)), 0.1, 5)
            for k in range(4):
                a = 0.5 + k * 0.62
                ball('white', (x + q * math.sin(a) * 0.36, y + d * (0.24 - 0.04 * k), 1.72 + math.cos(a) * 0.34), 0.13, n=1)
        ball('gold', (x - 0.25, y + d * 0.62, 0.74), 0.15, n=2)
        tube('white', [V((x, y - d * 0.6, 0.8)), V((x, y - d * 0.82, 1.2)), V((x, y - d * 0.7, 1.6)), V((x, y - d * 0.5, 1.75))], [0.1, 0.16, 0.18, 0.03], 7, up=X)
    shape('gate_front', 'x', weight=1.1, scale=S)
    for y in (-1, 1):
        m = move((0, y * 0.55, 6.86 - 1.62)) @ turned(0 if y < 0 else math.pi)
        box('dark', (0, 0, 0), (3.0, 0.14, 0.92), w=0.02, m=m)
        for s in (-1, 1):
            box('gold', (0, -0.02, s * 0.5), (3.3, 0.2, 0.13), w=0.03, m=m)
            box('gold', (s * 1.56, -0.02, 0), (0.15, 0.2, 1.1), w=0.03, m=m)
        glyph("HEAVEN'S GATE", 0.48, [m @ move((0, -0.08, 0)) @ M.Rotation(Q, 4, 'X')], 2, 2.66)
    c = V((0, 0, 8.3))
    tube('gold', [c + Z * q for q in (0, 0.16, 0.34, 0.46, 0.62)], [0.34, 0.44, 0.24, 0.3, 0.1], 10)
    ball(PEARL, c + Z * 0.88, 0.24, n=2)
    for k in range(3):
        a = k * math.tau / 3 + 0.5
        o = V((math.cos(a), math.sin(a), 0))
        tube('gold', [c + o * 0.2 + Z * 0.55, c + o * 0.4 + Z * 0.95, c + o * 0.18 + Z * 1.3, c + o * 0.03 + Z * 1.75], [0.04, 0.06, 0.045, 0.01], 5, up=o)
    shape('gate_sign', weight=1.5, scale=S)
    for s in (-1, 1):
        for x, h in ((2.3, 6.3), (5.6, 4.7)):
            solid(s * x * S, 0, 0.62 * S, 0.62 * S, h * S)
        for y in (-1.7, 1.7):
            solid(s * 3.95 * S, y * S, 0.52 * S, 0.68 * S, 2.1 * S)
        lamp(s * 2.3 * S, -1.6 * S, 3.6 * S, 14)
    roofing(0, 0, 3.55 * S, 1.45 * S, 6.84 * S, 1.35 * S, 1.2 * S, 1.45 * S)
    for s in (-1, 1):
        roofing(s * 4.9 * S, 0, 2.15 * S, 1.3 * S, 5.28 * S, 1.1 * S, 0.01, 1.3 * S)
    gather('gate', [('gate_quarter', M()), ('gate_front', M()), ('gate_sign', M())], far=0.14)

    # A pillar of heaven: white jade, a gilt dragon round it, cloud wings and a pearl on top.
    for z, r, h in ((0.25, 2.5, 0.5), (0.75, 2.1, 0.5), (1.2, 1.75, 0.4)):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=r, radius2=r * 0.96, depth=h)
        put('white', bm, move((0, 0, z)) @ turned(Q / 4))
    tube('white', [V((0, 0, 1.4 + q)) for q in (0, 0.3, 0.7, 1.0)], [1.45, 1.6, 1.25, 0.98], 16)
    tube('white', [V((0, 0, 2.2)), V((0, 0, 9)), V((0, 0, 15.4))], [0.98, 0.94, 0.86], 16)
    p, u = round_post(1.14, 2.6, 13.2, 2.4, 64, 0.4, 0.12, 0.9)
    dragon('gold', p, u, 0.42, sides=8, fine=2, spines=1)
    for s in (-1, 1):
        for k, (x, z, r) in enumerate(((1.5, 14.1, 0.55), (2.45, 14.5, 0.42), (2.2, 13.6, 0.34))):
            scroll('white', s * x, 0, z, r, s, thick=0.24, n=10, tail=0.9)
    tube('white', [V((0, 0, 15.3 + q)) for q in (0, 0.25, 0.5, 0.7)], [0.95, 1.45, 1.6, 1.3], 16)
    for k in range(10):
        a = k * math.tau / 10
        o = V((math.cos(a), math.sin(a), 0))
        spike('gold', V((0, 0, 15.9)) + o * 0.9, V((0, 0, 16.7)) + o * 1.6, 0.3, 5)
    ball(PEARL, (0, 0, 16.9), 0.72, n=3)
    solid(0, 0, 2.3, 0, 16)
    lamp(0, 0, 16.9, 18, 'cold')
    shape('dragonpillar', weight=1.0, far=0.16)

    # Bronzes: a great cauldron, a crane, and a lamp of stone.
    tube('bronze', [V((0, 0, z)) for z in (1.0, 1.15, 1.6, 2.2, 2.5, 2.62)], [0.5, 1.05, 1.42, 1.36, 1.15, 1.32], 20)
    for k in range(3):
        a = k / 3 * math.tau + Q
        o = V((math.cos(a), math.sin(a), 0))
        tube('bronze', [o * 1.0 + Z * 1.5, o * 1.35 + Z * 1.1, o * 1.2 + Z * 0.5, o * 1.34 + Z * 0.05], [0.3, 0.3, 0.18, 0.24], 8, up=o)
        head('bronze', o * 1.2 + Z * 1.62, o, Z, 0.16, 1, False)
    for s in (-1, 1):
        tube('bronze', [V((s * 1.1, 0, 2.5)), V((s * 1.55, 0, 2.9)), V((s * 1.5, 0, 3.4)), V((s * 1.1, 0, 3.45)), V((s * 1.02, 0, 2.6))], [0.12] * 5, 6)
    for k in range(3):
        z = 2.8 + k * 0.62
        r = 0.95 - k * 0.24
        tube('bronze', [V((0, 0, z - 0.22)), V((0, 0, z + 0.1)), V((0, 0, z + 0.16)), V((0, 0, z + 0.4))], [r * 0.74, r * 0.74, r * 1.14, r * 0.4], 10)
    ball('gold', (0, 0, 4.75), 0.2, (1, 1, 1.3), 2)
    box(RED, (0, 0, 2.66), (0.9, 0.9, 0.06), w=0)
    for z, r in ((0.12, 1.9), (0.02, 2.2)):
        tube('white', [V((0, 0, z - 0.14)), V((0, 0, z))], [r, r], 24)
    solid(0, 0, 1.5, 0, 3.4)
    shape('cauldron', weight=1.0, far=0.2)
    for z, q, h in ((0.2, 1.3, 0.4), (0.5, 1.05, 0.24)):
        box('white', (0, 0, z), (q, q, h), w=0.04)
    ball('bronze', (0, 0.05, 1.95), 0.44, (0.72, 1.35, 0.82), 3)
    tube('bronze', [V((0, -0.42, 2.1)), V((0, -0.72, 2.4)), V((0, -0.62, 2.8)), V((0, -0.5, 3.1)), V((0, -0.66, 3.34)), V((0, -0.8, 3.36))], [0.2, 0.13, 0.095, 0.09, 0.12, 0.08], 8, up=X)
    spike('bronze', V((0, -0.8, 3.36)), V((0, -1.3, 3.28)), 0.055, 5)
    ball('red', (0, -0.66, 3.44), 0.075, (1, 1.3, 0.7), 1)
    for s in (-1, 1):
        for k in range(5):
            tube('bronze', [V((s * 0.26, -0.15 + k * 0.06, 2.12 - k * 0.07)), V((s * 0.36, 0.4 + k * 0.05, 2.02 - k * 0.09)), V((s * 0.2, 0.95 - k * 0.03, 1.86 - k * 0.1))], [0.09, 0.11, 0.02], 5, 0.4, None, X)
        tube('bronze', [V((s * 0.15, 0.05, 1.65)), V((s * 0.15, 0.1, 1.15)), V((s * 0.15, 0.02, 0.62))], [0.075, 0.045, 0.05], 6, up=X)
        for a in (-0.6, 0, 0.6):
            tube('bronze', [V((s * 0.15, 0.02, 0.64)), V((s * 0.15 + 0.2 * math.sin(a), -0.24 * math.cos(a), 0.63))], [0.035, 0.015], 4)
    for a in (-0.3, 0, 0.3):
        tube('bronze', [V((a * 0.5, 0.55, 2.0)), V((a * 1.2, 1.1, 1.75))], [0.12, 0.03], 5, 0.5)
    solid(0, 0, 0.66, 0.66, 3)
    shape('crane', weight=1.0, far=0.25)
    for z, r in ((0.12, 0.6), (0.34, 0.46)):
        tube('white', [V((0, 0, z - 0.12)), V((0, 0, z)), V((0, 0, z + 0.1))], [r, r, r * 0.9], 8)
    tube('white', [V((0, 0, 0.4)), V((0, 0, 0.62)), V((0, 0, 1.3)), V((0, 0, 1.5)), V((0, 0, 1.6))], [0.36, 0.16, 0.15, 0.36, 0.42], 8)
    box(PANE, (0, 0, 1.92), (0.46, 0.46, 0.52), w=0)
    for a in range(4):
        box('white', (0.25, 0.25, 1.92), (0.12, 0.12, 0.62), w=0, m=turned(a * Q))
    tube('white', [V((0, 0, 2.22)), V((0, 0, 2.32)), V((0, 0, 2.5)), V((0, 0, 2.62))], [0.44, 0.7, 0.3, 0.12], 8)
    ball('gold', (0, 0, 2.74), 0.11, (1, 1, 1.3), 1)
    solid(0, 0, 0.42, 0, 2.4)
    lamp(0, 0, 1.95, 8.5)
    shape('stonelamp', weight=0.9, far=0.3)

    # A bridge of one arch from isle to isle, 72 m long along y, seven metres higher in the middle.
    L, W, n = 72.0, 4.4, 36
    rise = lambda y: 7.0 * math.sin(math.pi * (y / L + 0.5))
    under = lambda y: rise(y) - 1.2 - 5.2 * abs(2 * y / L) ** 2.6
    ys = [-L / 2 + L * i / n for i in range(n + 1)]
    for a, b in zip(ys, ys[1:]):
        lay('paving', sheet('', [[V((x, y, rise(y))) for x in (0, W)] for y in (a, b)])[1], Z)
        lay('white', sheet('', [[V((x, y, rise(y) + 0.02)) for x in (0, 1.2)] for y in (a, b)])[1], Z)
        lay('stone', sheet('', [[V((x, y, under(y))) for x in (0, W)] for y in (a, b)])[1], -Z)
        lay('stone', sheet('', [[V((W, y, z)) for z in (under(y), rise(y))] for y in (a, b)])[1], X)
    for z0, r in ((lambda y: rise(y) - 0.2, 0.26), (lambda y: under(y) + 0.1, 0.22)):
        tube('white', [V((W, y, z0(y))) for y in ys[::2]], [r] * len(ys[::2]), 5, up=X)
    for i in range(9):
        y = -L / 2 + 2 + i * 3.2
        for s in (-1, 1):
            z = (rise(y * s) + under(y * s)) / 2
            r = min(1.0, (rise(y) - under(y)) * 0.24)
            m = move((W + 0.06, s * y, z)) @ turned(-Q)
            pts = [m @ V((math.cos(-Q + t / 9 * 7.2) * r * (1 - 0.82 * t / 9) * s, 0, math.sin(-Q + t / 9 * 7.2) * r * (1 - 0.82 * t / 9))) for t in range(10)]
            tube('gold' if i % 2 else 'white', pts, [r * 0.16] * 10, 4, up=X)
    for a, b in zip(ys[::3], ys[3::3]):
        rail(V((W - 0.2, a, rise(a))), V((W - 0.2, b, rise(b))), 3.0, last=b > L / 2 - 1)
    for s in (-1, 1):
        head('white', V((W - 0.2, s * (L / 2 - 0.3), 1.0)), V((0.05, s, 0.1)), Z, 0.5, 2)
    for a, b in zip(ys[::3], ys[3::3]):
        ramp(0, (a + b) / 2, W, (b - a) / 2 + 0.06, rise(a), rise(b))
        for s in (-1, 1):
            solid(s * (W - 0.1), (a + b) / 2, 0.25, (b - a) / 2, max(rise(a), rise(b)) + 1.0, 0, min(under(a), under(b)))
    shape('bridge', 'x', weight=0.6, far=0.2)

    # The moon gate: a great ring of jade on a round dais, for the isle in the east.
    for r, z in ((11.0, 0.35), (9.6, 0.7), (8.2, 1.05)):
        tube('white', [V((0, 0, z - 0.6)), V((0, 0, z - 0.02)), V((0, 0, z))], [r, r, r - 0.05], 40)
        floor(0, 0, r, 0, z)
    ring_at = lambda a, r: V((math.sin(a) * r, 0, 9.4 - math.cos(a) * r))
    tube('jade', [ring_at(k * math.tau / 56, 8.0) for k in range(57)], [0.62] * 57, 9, up=Y)
    for s in (-1, 1):
        for r in (7.45, 8.55):
            tube('gold', [ring_at(k * math.tau / 56, r) + V((0, s * 0.42, 0)) for k in range(57)], [0.1] * 57, 5, up=Y)
    for k in range(12):
        a = k * math.tau / 12 + 0.26
        tube('gold', [ring_at(a - 0.05, 8.0), ring_at(a + 0.05, 8.0)], [0.74, 0.74], 10, up=Y)
    for s in (-1, 1):
        for x, z, r in ((3.0, 2.3, 1.2), (5.3, 2.6, 1.6), (7.7, 2.0, 1.1), (6.7, 4.3, 0.8)):
            scroll('white', s * x, 0, z, r, s, thick=0.42, n=11, tail=1.6)
        solid(s * 6.0, 0, 2.6, 0.7, 4.4)
    solid(0, 0, 3.6, 0.7, 1.9)
    lamp(0, 0, 9.4, 26, 'cold')
    shape('moongate', weight=0.5, far=0.2)

    # The star globe: rings of bronze about a pearl, on four dragons. The rings are apart, for the game to turn.
    for r, z in ((7.6, 0.4), (6.2, 0.8)):
        tube('white', [V((0, 0, z - 0.7)), V((0, 0, z - 0.02)), V((0, 0, z))], [r, r, r - 0.05], 36)
        floor(0, 0, r, 0, z)
    for k in range(4):
        a = k * Q + Q / 2
        o = V((math.cos(a), math.sin(a), 0))
        p = [o * q + Z * z for q, z in ((5.3, 1.0), (4.7, 1.1), (4.1, 1.5), (3.9, 2.4), (4.3, 3.4), (4.9, 4.2), (4.9, 5.2), (4.5, 6.0))]
        dragon('gold', [p[int(t)].lerp(p[min(7, int(t) + 1)], t - int(t)) for t in [i * 7 / 22 for i in range(23)]], [o] * 23, 0.4, (0.35, 0.6), 7, -o + Z * 0.5, 1, 1)
        solid(o.x * 4.4, o.y * 4.4, 0.7, 0, 4)
    tube('bronze', [V((math.cos(k * math.tau / 40) * 5.3, math.sin(k * math.tau / 40) * 5.3, 6.4)) for k in range(41)], [0.24] * 41, 7, up=Z)
    for k in range(24):
        a = k * math.tau / 24
        ball('gold', (math.cos(a) * 5.3, math.sin(a) * 5.3, 6.68), 0.12 if k % 6 else 0.22, n=1)
    lamp(0, 0, 6.4, 22, 'cold')
    shape('globe_stand', weight=0.6, far=0.25)
    for name, r, w in (('globe_ring1', 4.85, 0.2), ('globe_ring2', 4.3, 0.17), ('globe_ring3', 3.75, 0.15)):
        # Made about the middle of the globe, in the plane of x and z.
        pts = [V((math.cos(k * math.tau / 40) * r, 0, math.sin(k * math.tau / 40) * r)) for k in range(41)]
        tube('bronze', pts, [w] * 41, 6, 1.6, None, Y)
        for k in range(12):
            a = k * math.tau / 12
            ball('gold', (math.cos(a) * r, 0, math.sin(a) * r), w * 1.5, (1, 1.3, 1), 1)
        if name == 'globe_ring3':
            tube('gold', [V((0, 0, -r)), V((0, 0, r))], [0.07, 0.07], 6)
            ball(PEARL, (0, 0, 0), 1.15, n=3)
            for k in range(8):
                a, b = k * 2.399, k * 0.7 - 2.4
                c = V((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b))) * 2.3
                ball('lit #fff2c8', c, 0.16, n=1)
        shape(name, weight=1.0)

    # A round planter for the trees of the courts.
    for (ra, za), (rb, zb) in zip(((2.9, -0.3), (2.9, 0.3), (3.05, 0.34), (3.05, 0.62), (2.55, 0.62)), ((2.9, 0.3), (3.05, 0.34), (3.05, 0.62), (2.55, 0.62), (2.55, 0.4))):
        bm = sheet('', [[V((math.cos(k * math.tau / 20) * q, math.sin(k * math.tau / 20) * q, h)) for k in range(21)] for q, h in ((ra, za), (rb, zb))])[1]
        put('white', bm)
    lay('soil', sheet('', [[V((math.cos(k * math.tau / 20) * q, math.sin(k * math.tau / 20) * q, 0.42 + (0.3 if q < 1 else 0))) for k in range(21)] for q in (0.05, 2.6)])[1], Z)
    solid(0, 0, 3.0, 0, 0.62)
    floor(0, 0, 2.95, 0, 0.62)
    shape('planter', weight=0.8, far=0.3)

    # The floors, each with its edges, and in the great court a wheel of the eight signs laid in jade and gold.
    for a, b in (((-60, -172), (-7, -172)), ((7, -172), (60, -172)), ((60, -172), (60, -116)), ((-60, -116), (-60, -172))):
        rail(V((*a, 0)), V((*b, 0)), 3.0)
        p, q = V((*a, -0.4)), V((*b, -0.4))
        tube('white', [p, q], [0.62, 0.62], 4, 0.9, None, Z)
    shape('floor0', weight=0.35)
    for s in (-1, 1):
        lay('stone', sheet('', [[V((s * 10.5, y, z)) for y in (-116.4, -109, -102.9)] for z in (0, 9, 18)])[1], -X * s)
        box('white', (s * 10.7, -109.5, 17.86), (0.6, 13.4, 0.36), w=0.04)
        rail(V((s * 10.75, -114, 18)), V((s * 10.75, -103, 18)), 2.7)
    shape('floor1', weight=0.35)
    c = V((0, -53, 42.03))
    turn_ = lambda a, r: c + V((math.cos(a) * r, math.sin(a) * r, 0))
    for r0, r1, kind, h in ((12.6, 12.0, 'gold', 0.03), (9.4, 9.0, 'gold', 0.03), (5.2, 4.9, 'gold', 0.03), (12.0, 9.4, 'floor', 0.012), (9.0, 5.2, 'inlay', 0.012), (4.9, 0.05, 'white', 0.014)):
        lay(kind, sheet('', [[turn_(k * math.tau / 48, r) + Z * h for k in range(49)] for r in (r0, r1)])[1], Z)
    for k, lines in enumerate((7, 3, 5, 1, 0, 4, 2, 6)):
        # The eight signs: three bars each, whole or broken.
        a = k * Q / 2
        o, d = V((math.cos(a), math.sin(a), 0)), V((-math.sin(a), math.cos(a), 0))
        for j in range(3):
            mid = c + o * (6.0 + j * 1.05)
            for u, v in ((-1.5, 1.5),) if lines >> j & 1 else ((-1.5, -0.25), (0.25, 1.5)):
                lay('gold', sheet('', [[mid + d * p + o * q + Z * 0.05 for p in (u, v)] for q in (-0.28, 0.28)])[1], Z)
    for s, kind in ((1, 'dark'), (-1, 'jade')):
        # Dark and bright, each with a seed of the other.
        out = [turn_(Q + s * k * math.pi / 20, 4.2) for k in range(21)]
        back_ = [c + V((0, -2.1, 0)) + V((math.cos(-Q + t * math.pi) * 2.1, math.sin(-Q + t * math.pi) * 2.1, 0)) for t in [i / 10 for i in range(11)]] + [c + V((0, 2.1, 0)) + V((-math.cos(-Q + t * math.pi) * 2.1, math.sin(-Q + t * math.pi) * 2.1, 0)) for t in [i / 10 for i in range(11)]]
        bm = bmesh.new()
        ring_ = [bm.verts.new(p + Z * (0.03 + 0.002 * s)) for p in out + back_[1:-1]]
        bmesh.ops.triangle_fill(bm, edges=[bm.edges.new((ring_[i], ring_[(i + 1) % len(ring_)])) for i in range(len(ring_))], use_beauty=True)
        lay(kind, bm, Z)
        plate('jade' if s > 0 else 'dark', c + V((0, s * 2.1, 0.07)), 0.55, Z, 16)
    shape('floor2', weight=0.4)
    n = 19
    for i in range(n):
        a, b = 12.0 * (1 - i / n), 12.0 * (1 - (i + 1) / n)
        h, g = 7.8 * (i + 1) / n, 7.8 * i / n
        lay('paving', sheet('', [[V((100.4 + p, q, 34.2 + h)) for p in (a, b - 0.04)] for q in (34, 40)])[1], Z)
        lay('white', sheet('', [[V((100.4 + a, q, 34.2 + r)) for q in (34, 40)] for r in (g, h)])[1], X)
    for y in (34, 40):
        wedge('stone', 100.2, 113.4, y - 0.35, y + 0.35, 30, 30, 42.3, 34.4)
        rail(V((112.6, y, 34.6)), V((100.6, y, 42.0)), 2.4)
    shape('stairs_d', 'x', weight=0.7)

    # The courts put together. Heights are above the front court, the isle's own zero.
    items = [*court(0), ('floor0', M()), ('stairs_a', M())]
    floors(0)
    for x in (-6.4, 6.4):
        ramp(x, -117.5, 3.3, 14.55, 0, 18)
    ramp(0, -117.5, 2.6, 14.55, 0.3, 18.3)
    for s in (-1, 1):
        for i in range(5):
            y0, z0 = -133.2 + i * 6.04, 18 * i / 5
            solid(s * 10.1, y0 + 3.02, 0.36, 3.02, z0 + 4.6, 0, -0.5)
        solid(s * 33.5, -172, 26.5, 0.2, 1.1)
        solid(s * 60, -144, 0.2, 28, 1.1)
    gather('court0', items, far=0.12)
    items = [*court(1, [(-10.5, 10.5, -116.0, -103.0)]), ('floor1', M()), ('stairs_b', M()), ('fountain', M())]
    floors(1, [(-10.5, 10.5, -116.0, -103.0)])
    wall(items, -90, -116, 90, -116, 18, gaps=[(80, 100)], step=(0, 60))
    wall(items, 90, -116, 90, -68, 18)
    wall(items, -90, -68, -90, -116, 18)
    for s in (-1, 1):
        pier(items, s * 12.3, -116.5, 18, 3)
        pier(items, s * 90, -116, 18, 4)
        solid(s * 10.75, -109.5, 0.25, 6.6, 19, 0, -0.5)
    double_notes(-68, 12, 52, 18, 42)
    solid(0, -69.5, 8.4, 1.6, 38, 0, 18)
    for k in range(9):
        a = math.pi + (k + 0.5) * math.pi / 9
        solid(math.cos(a) * 8.8, -69.2 + math.sin(a) * 8.8, 1.62, 0.5, 19.1, a + Q, 18)
    lamp(0, -76, 22, 16, 'cold')
    gather('court1', items, far=0.07)
    items = [*court(2, wheel=(-66, -40)), ('floor2', M()), ('stairs_c', M()), ('stairs_d', M())]
    floors(2)
    wall(items, -100, -68, 100, -68, 42, bare=[(40, 50), (150, 160)], step=(18, 90))
    wall(items, 100, -68, 100, 42, 42, bare=[(100, 110)])
    wall(items, -100, 42, -100, -68, 42, bare=[(0, 10)])
    for s in (-1, 1):
        ramp(s * 106.4, 37, 3.0, 6.05, 34.2, 42, s * Q)
        for y in (34, 40):
            solid(s * 106.6, y, 6.4, 0.3, 40, 0, 30)
    wall(items, 100, 42, 62, 42, 42)
    wall(items, -62, 42, -100, 42, 42)
    for s in (-1, 1):
        for x, y, n in ((100, -68, 5), (100, 42, 2), (50.4, -68.6, 4), (60.9, -68.6, 4)):
            pier(items, s * x, y, 42, n)
    double_notes(42, 8, 54, 42, 72)
    gather('court2', items, far=0.07)
    items = [*court(3)]
    floors(3)
    wall(items, -62, 42, 62, 42, 72, bare=[(0, 10), (114, 124)], step=(42, 100))
    wall(items, 62, 42, 62, 128, 72)
    wall(items, 62, 128, -62, 128, 72)
    wall(items, -62, 128, -62, 42, 72)
    for s in (-1, 1):
        for x, y, n in ((62.6, 41.4, 6), (62, 128, 2), (51.4, 41.4, 5)):
            pier(items, s * x, y, 72, n)
    gather('court3', items, far=0.07)

    def cheeks(x, y0, y1, z0, z1, n=5):
        """What keeps people out of the body of a stair: a wall along each side of it, as high as its rail."""
        for s in (-1, 1):
            for i in range(n):
                a, b = y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n
                solid(s * x, (a + b) / 2, 0.3, abs(b - a) / 2, z0 + (z1 - z0) * (i + 1) / n + 0.9, 0, z0 - 0.5)

    cheeks(8.6, -35, -21, 0, 7.8)
    cheeks(4.9, 33, 21, 0, 7.8)
    for w, d, z in tiers:
        floor(0, 0, w, d, z)
        for s in (-1, 1):
            solid(s * (8.6 + w) / 2, -d, (w - 8.6) / 2, 0.35, z + 1.0, 0, z - 2.6)
            if z > 7:
                for q in (-1, 1):
                    solid(s * w, q * (3.4 + d) / 2, 0.35, (d - 3.4) / 2, z + 1.0, 0, z - 2.6)
                solid(s * w, 0, 0.35, 3.6, z - 0.5, 0, z - 2.6)
            else:
                solid(s * w, 0, 0.35, d, z + 1.0, 0, z - 2.6)
            solid(s * (4.9 + w) / 2, d, (w - 4.9) / 2, 0.35, z + 1.0, 0, z - 2.6)
    ramp(0, -28, 8.7, 7.05, 0, 7.8)
    ramp(0, 27, 4.6, 6.05, 0, 7.8, 2 * Q)
    gather('base_hall', [('hallbase', M())], far=0.12)
    floor(0, 0, 9.7, 9.7, 7.8)
    solid(0, -9.9, 10, 0.5, 8.8)
    solid(0, 9.9, 10, 0.5, 8.8)
    solid(9.9, 0, 0.5, 10, 8.8)
    solid(-9.9, 0, 0.5, 10, 7.3)
    for s in (-1, 1):
        solid(-9.9, s * 6.7, 0.5, 3.3, 8.8)
    gather('base_wing', [('wingbase', M())], far=0.14)
    floor(0, 0, 12.3, 3.3, 7.8)
    for s in (-1, 1):
        solid(s * 9.9, 0, 2.4, 3.3, 7.3)
        solid(0, s * 3.2, 12.2, 0.2, 8.8, 0, 7.0)
    gather('base_fly', [('flyover', M())], far=0.16)
    items = [('round', turned(i * math.tau / N)) for i in range(N)] + [('round_rail', turned(i * math.tau / N)) for i in range(2, N - 1)] + [('round_stairs', M())]
    for r, inn, z in rings:
        floor(0, 0, r, 0, z)
        for i in range(2, N - 1):
            a = i * math.tau / N
            solid(math.sin(a) * r, -math.cos(a) * r, r * t, 0.3, z + 1.0, a, z - 2.2)
        # Beside the stairs there is a wall but no rail.
        for s in (-1, 1):
            solid(math.sin(s * math.tau / N) * r, -math.cos(math.tau / N) * r, r * t, 0.3, z - 0.1, s * math.tau / N, z - 2.2)
    cheeks(4.85, ya, yb, 0, 6.6)
    ramp(0, (ya + yb) / 2, 4.9, (yb - ya) / 2 + 0.05, 0, 6.6)
    gather('base_tower', items, far=0.1)

image = bpy.data.images.new(KIND, SIZE, SIZE)
wood = dict(edge=0.65, tone=0.1)
gold = ('#bd8628', '#d99f38', '#ffe08c', '#6a4413')
azure = ('#1d4a7c', '#2b67a0', '#7db4d8', '#10294a')
sea = ('#1b5a58', '#2a7a70', '#79c2a8', '#0f3333')
MATS = {
    'white': paint(image, 'white', '#d9dedb', '#eff2ee', '#ffffff', '#93a29f', cracks=0.12, edge=0.6, tone=0.05),
    'floor': paint(image, 'floor', '#8a8a8c', '#a6a7a6', '#cfd2cd', '#56595a', cracks=0.0, edge=0.4, tone=0.1),
    'soil': paint(image, 'soil', '#5d6b34', '#7c8f43', '#a9bd62', '#3b3a22', edge=0.3, tone=0.1),
    'stone': paint(image, 'stone', '#aaa08c', '#c9bfa8', '#ece2cb', '#645d50', cracks=0.5, edge=0.7, tone=0.14),
    'paving': paint(image, 'paving', '#b3b0a2', '#cdc9ba', '#ebe6d6', '#6f6d62', cracks=0.4, edge=0.6, tone=0.16),
    'post': paint(image, 'post', '#8f2a1d', '#ad3d2b', '#cf6a4a', '#451710', stretch=(2.0, 2.0, 0.3), **wood),
    'beam': paint(image, 'beam', '#7a261b', '#98382a', '#bd5c42', '#3a140f', stretch=(0.4, 1.8, 1.8), **wood),
    'wall': paint(image, 'wall', '#cfc6b4', '#e6dcc6', '#f8f0dd', '#8b8070', cracks=0.2, edge=0.3, tone=0.0),
    'board': paint(image, 'board', '#7a4a34', '#975f44', '#c08a66', '#3a2018', stretch=(0.5, 2, 2), **wood),
    'panel': paint(image, 'panel', '#962f22', '#b04130', '#cc6448', '#4c1912', stretch=(0.8, 0.8, 0.8), edge=0.4, tone=0.03),
    'door': paint(image, 'door', '#84291c', '#a13a29', '#c96b4a', '#3d140d', stretch=(2.4, 2.4, 0.3), edge=0.7, tone=0.05),
    'under': paint(image, 'under', '#7a4530', '#955a3c', '#bb8052', '#43231a', stretch=(0.5, 0.5, 2), **wood),
    'trim': paint(image, 'trim', '#c08a32', '#e4b24e', '#ffeaa8', '#77501c', edge=0.9, tone=0.05),
    'gold': paint(image, 'gold', '#b9812a', '#e6b24a', '#fff0b4', '#6e4715', edge=1.0, tone=0.04, deep=0.2),
    'bronze': paint(image, 'bronze', '#4f6a56', '#86713f', '#c9a55c', '#2f3a2a', edge=0.9, tone=0.05),
    'tile': paint(image, 'tile', *gold, edge=0.7, tone=0.2, bands=(1, 2.6)),
    'tileside': paint(image, 'tileside', *gold, edge=0.7, tone=0.2, bands=(0, 2.6)),
    'azure': paint(image, 'azure', *azure, edge=0.8, tone=0.2, bands=(1, 2.6)),
    'azureside': paint(image, 'azureside', *azure, edge=0.8, tone=0.2, bands=(0, 2.6)),
    'sea': paint(image, 'sea', *sea, edge=0.8, tone=0.2, bands=(1, 2.6)),
    'seaside': paint(image, 'seaside', *sea, edge=0.8, tone=0.2, bands=(0, 2.6)),
    'blue': paint(image, 'blue', '#1f4f86', '#2d6cac', '#78b2dc', '#122c4c', edge=0.8, tone=0.08),
    'green': paint(image, 'green', '#1f6e55', '#2e8f6b', '#86d0a8', '#12402f', edge=0.8, tone=0.08),
    'jade': paint(image, 'jade', '#6fbfa6', '#a4dfc8', '#eafff6', '#3f7f6c', edge=0.8, tone=0.05),
    'inlay': paint(image, 'inlay', '#4f9f98', '#7cc8bc', '#d6fff4', '#2c5f5c', edge=0.8, tone=0.05),
    'red': paint(image, 'red', '#a02a20', '#c23b2c', '#e2684f', '#5f1812', edge=0.4, tone=0.05),
    'silk': paint(image, 'silk', '#c9a252', '#e6c578', '#fff2c4', '#86621f', edge=0.4, tone=0.04, bands=(2, 1.4)),
    'dark': paint(image, 'dark', '#122a44', '#1a3a5c', '#33608a', '#0a1626', edge=0.4, tone=0.0),
    'glyph': paint(image, 'glyph', '#eec25e', '#f8d67e', '#fff4c4', '#a5742a', edge=0.5, tone=0.0),
}
finish_set({k: m for k, m in MATS.items()}, OUT, SIZE)
