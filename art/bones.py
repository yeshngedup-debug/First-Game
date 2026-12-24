"""Lays out the skeleton of the dragon that fell in the desert.

    blender -b --factory-startup --python art/bones.py -- src/assets/bones.glb

A skull with antlers, a spine of forty joints and fourteen pairs of ribs a rider could pass under, a hundred and
twenty metres from horn to tail, half sunk in the sand. The unique bones are modelled like clay and painted once;
the skeleton is made of copies. It lies along x with the skull at -x, the ground at z = 0.
"""
import math
import os
import random
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, ball, finish_set, gather, paint, shape, solid, tube
from timber import spike

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 512 if DRAFT else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
V = Vector
X, Z = V((1, 0, 0)), V((0, 0, 1))
rng = random.Random(3)
B = 'bone'

# Skull, snout towards -y, a tenth of its size ---------------------------------------------------
ball(B, (0, 1.0, 1.0), 0.62, (1.02, 1.1, 0.82), 3)
ball(B, (0, 0.35, 0.98), 0.5, (1.0, 1.2, 0.7), 3)
tube(B, [V((0, 0.5, 0.95)), V((0, -0.4, 0.86)), V((0, -1.2, 0.72)), V((0, -1.9, 0.62)), V((0, -2.15, 0.5))], [0.42, 0.4, 0.34, 0.34, 0.2], 12, 0.72, None, Z)
ball(B, (0, -1.92, 0.82), 0.24, (1.25, 1.1, 0.8), 2)
for s in (-1, 1):
    # Brow, cheek arch and the ridge between, leaving deep sockets.
    tube(B, [V((s * 0.2, -0.75, 1.02)), V((s * 0.52, -0.2, 1.25)), V((s * 0.7, 0.35, 1.32)), V((s * 0.62, 0.95, 1.22))], [0.1, 0.17, 0.18, 0.12], 8)
    tube(B, [V((s * 0.36, -1.1, 0.6)), V((s * 0.62, -0.35, 0.55)), V((s * 0.8, 0.4, 0.62)), V((s * 0.66, 1.1, 0.8))], [0.13, 0.13, 0.14, 0.13], 8)
    tube(B, [V((s * 0.74, 0.42, 0.62)), V((s * 0.7, 0.5, 1.0)), V((s * 0.66, 0.45, 1.3))], [0.1, 0.08, 0.1], 7)
    ball(B, (s * 0.2, -1.95, 0.72), 0.17, (1, 1.2, 0.9), 2)
    tube(B, [V((s * 0.12, -0.6, 1.08)), V((s * 0.16, -1.4, 0.98)), V((s * 0.13, -1.9, 0.95))], [0.07, 0.07, 0.05], 6)
    # Gum line for the teeth to stand in.
    tube(B, [V((s * 0.12, -2.2, 0.42)), V((s * 0.34, -1.85, 0.42)), V((s * 0.38, -1.1, 0.46)), V((s * 0.46, -0.3, 0.44))], [0.09, 0.1, 0.09, 0.07], 7)
    # Spines sweep back from the jaw.
    for i in range(4):
        a = V((s * (0.7 - i * 0.05), 0.95 + i * 0.12, 0.62 + i * 0.2))
        tube(B, [a, a + V((s * 0.32, 0.42, 0.02 + i * 0.05)), a + V((s * 0.46, 1.0 - i * 0.1, 0.02 + i * 0.16))], [0.13, 0.09, 0.012], 7)
    # Antlers: a beam curving back, with three tines.
    beam = [V((s * 0.3, 0.9, 1.4)), V((s * 0.5, 1.35, 1.85)), V((s * 0.82, 2.0, 2.2)), V((s * 1.15, 2.8, 2.36)), V((s * 1.3, 3.6, 2.8)), V((s * 1.2, 4.2, 3.45))]
    tube(B, beam, [0.21, 0.18, 0.155, 0.13, 0.09, 0.015], 9)
    for i, d, r in ((1, (0.05, -0.35, 0.85), 0.11), (2, (0.55, 0.15, 0.75), 0.1), (3, (0.62, 0.35, 0.5), 0.08)):
        p = beam[i]
        q = p + V((s * d[0], d[1], d[2]))
        tube(B, [p, p.lerp(q, 0.5) + V((s * 0.1, 0, -0.05)), q], [r, r * 0.8, 0.012], 7)
shape('skull', carve=2600, reach=0.05, melt=0.028, scale=4.3, weight=2.4, sharp=50)


def teeth(z, up, rows):
    for x, y, h, r in rows:
        for s in (-1, 1):
            a = V((s * x, y, z))
            tube('tooth', [a, a + V((s * 0.02, -0.02, up * h * 0.55)), a + V((-s * 0.02, 0.05, up * h))], [r, r * 0.72, 0.006], 6)


teeth(0.42, -1, [(0.12, -2.2, 0.34, 0.06), (0.25, -2.05, 0.6, 0.085), (0.35, -1.75, 0.3, 0.06), (0.37, -1.5, 0.38, 0.065), (0.38, -1.25, 0.3, 0.06), (0.4, -1.0, 0.33, 0.06), (0.42, -0.75, 0.25, 0.055), (0.44, -0.5, 0.2, 0.05)])
for s in (-1, 1):
    # Darkness in the sockets and nostrils.
    ball('dark', (s * 0.42, 0.08, 0.92), 0.33, (0.8, 1.1, 0.85), 2)
    ball('dark', (s * 0.2, -2.06, 0.74), 0.09, (1, 1.2, 0.8), 1)
shape('fangs', scale=4.3, weight=1.4)

# Lower jaw, dropped open.
for s in (-1, 1):
    tube(B, [V((s * 0.62, 1.0, 0.0)), V((s * 0.58, 0.4, -0.12)), V((s * 0.42, -0.8, -0.12)), V((s * 0.28, -1.7, -0.06)), V((s * 0.04, -2.1, -0.02))], [0.15, 0.17, 0.14, 0.13, 0.13], 9, 1.25, None, Z)
    tube(B, [V((s * 0.6, 0.8, 0.0)), V((s * 0.62, 1.0, 0.35)), V((s * 0.6, 1.02, 0.55))], [0.14, 0.12, 0.1], 7)
ball(B, (0, -2.02, -0.04), 0.2, (1.1, 1, 0.8), 2)
shape('jaw', carve=620, reach=0.05, melt=0.028, scale=4.3, weight=1.8, sharp=50)
teeth(0.05, 1, [(0.1, -2.12, 0.3, 0.055), (0.22, -1.95, 0.52, 0.075), (0.3, -1.6, 0.28, 0.055), (0.34, -1.3, 0.32, 0.06), (0.38, -1.0, 0.26, 0.055), (0.42, -0.7, 0.22, 0.05)])
shape('lowerfangs', scale=4.3, weight=1.4)

# One joint of the spine: body, blade above, wings to the sides. The spine runs along y.
tube(B, [V((0, -0.5, 0)), V((0, -0.42, 0)), V((0, 0, 0)), V((0, 0.42, 0)), V((0, 0.5, 0))], [0.36, 0.44, 0.33, 0.44, 0.36], 12)
tube(B, [V((0, 0.05, 0.25)), V((0, 0.2, 0.75)), V((0, 0.55, 1.25))], [0.24, 0.17, 0.03], 8, 0.5, None, X)
for s in (-1, 1):
    tube(B, [V((s * 0.2, 0, 0.12)), V((s * 0.62, 0.1, 0.22)), V((s * 0.95, 0.28, 0.12))], [0.19, 0.12, 0.04], 7)
    ball(B, (s * 0.24, -0.34, 0.24), 0.14, (1, 1.2, 1), 2)
shape('joint', carve=230, reach=0.06, melt=0.032, scale=2.7, weight=3.4, sharp=55)

# A rib of unit size, from the spine at the top round to the ground. Its size is given where it is used.
arc = [(math.sin(t) * (1 + 0.05 * math.sin(t * 2)), math.cos(t)) for t in (0.02 + i * 0.165 for i in range(12))]
tube(B, [V((x * 5, 0.25 * math.sin(i * 0.4), z * 5)) for i, (x, z) in enumerate(arc)], [0.3, 0.36, 0.33, 0.3, 0.29, 0.28, 0.27, 0.26, 0.25, 0.24, 0.23, 0.2], 10, 1.5, None, V((0, 1, 0)))
shape('rib', carve=230, reach=0.06, melt=0.05, scale=0.2, weight=11.0, sharp=60)
# One that has snapped.
tube(B, [V((x * 5, 0, z * 5)) for x, z in arc[:6]], [0.3, 0.36, 0.33, 0.3, 0.27, 0.16], 10, 1.5, None, V((0, 1, 0)))
for i in range(4):
    a = V((arc[5][0] * 5, 0, arc[5][1] * 5))
    spike(B, a + V((rng.uniform(-0.1, 0.1), rng.uniform(-0.15, 0.15), 0.1)), a + V((0.16 + rng.uniform(-0.1, 0.15), rng.uniform(-0.2, 0.2), -0.5 - rng.uniform(0, 0.4))), 0.14, 6)
shape('stub', carve=170, reach=0.06, melt=0.05, scale=0.2, weight=11.0, sharp=60)

# A forefoot, talons sunk in the sand.
tube(B, [V((0, 1.9, 0.95)), V((0, 0.9, 0.8)), V((0, 0.3, 0.45))], [0.2, 0.15, 0.24], 9)
tube(B, [V((0.24, 1.9, 0.9)), V((0.2, 0.9, 0.72)), V((0.12, 0.3, 0.42))], [0.13, 0.1, 0.14], 8)
for i, a in enumerate((-0.75, -0.25, 0.25, 0.75)):
    d = V((math.sin(a), -math.cos(a), 0))
    tube(B, [V((0, 0.25, 0.42)) + d * 0.1, d * 0.7 + V((0, 0.1, 0.62)), d * 1.2 + V((0, 0.1, 0.4))], [0.17, 0.12, 0.14], 8)
    tube(B, [d * 1.2 + V((0, 0.1, 0.4)), d * 1.55 + V((0, 0.1, 0.34)), d * 1.85 + V((0, 0.1, -0.1))], [0.15, 0.11, 0.01], 7)
shape('claw', carve=620, reach=0.05, melt=0.032, scale=3.0, weight=1.7, sharp=50)


# The skeleton ---------------------------------------------------------------------------------------
def spine(s):
    """Where the backbone runs: a slow bend on the plan, high over the ribs, sinking to the tail."""
    x, y = -46 + 108 * s, 13 * math.sin(s * 5.0 - 0.5) * (0.35 + 0.65 * min(1, s * 3))
    keys = [(0, 3.4), (0.08, 6.4), (0.2, 11.4), (0.34, 12.6), (0.48, 10.8), (0.6, 6.2), (0.72, 2.4), (0.84, 0.7), (1, -0.1)]
    k = next(i for i in range(len(keys) - 1) if keys[i + 1][0] >= s - 1e-9)
    (a, p), (b, q) = keys[k], keys[k + 1]
    t = (s - a) / (b - a)
    return V((x, y, p + (q - p) * t * t * (3 - 2 * t)))


def frame(s):
    p, d = spine(s), (spine(min(1, s + 0.01)) - spine(max(0, s - 0.01))).normalized()
    # Joints look down the line of the back: their y runs towards the tail.
    x = d.cross(Z).normalized()
    u = x.cross(d)
    return p, Matrix([(x[i], d[i], u[i], 0) for i in range(3)] + [(0, 0, 0, 1)])


items = []
N = 45
for i in range(N):
    s = (i / (N - 1)) ** 0.93
    p, m = frame(s)
    k = 0.95 + 0.5 * math.sin(min(1, s * 1.9) * math.pi) if s < 0.52 else max(0.24, 1.45 - (s - 0.4) * 2.05)
    if i in (35, 40):
        continue
    items.append(('joint', Matrix.Translation(p) @ m @ Matrix.Rotation(rng.uniform(-0.07, 0.07), 4, 'Y') @ Matrix.Scale(k, 4)))
    if p.z < 3.2:
        solid(p.x, p.y, 1.3 * k, 0, p.z + 2.2 * k)
for i in range(14):
    s = 0.13 + i * 0.031
    p, _ = frame(s)
    d = (spine(s + 0.01) - spine(s - 0.01))
    turn = math.atan2(d.y, d.x) + math.pi / 2
    wide = 5.2 + 3.0 * math.sin(math.pi * (i + 1.5) / 16)
    for side in (-1, 1):
        broken = (i, side) in ((3, 1), (9, -1), (12, 1))
        lean = Matrix.Rotation(rng.uniform(-0.05, 0.05), 4, 'X')
        m = Matrix.Translation((p.x, p.y, 0)) @ Matrix.Rotation(turn, 4, 'Z') @ lean @ Matrix.Diagonal((side * wide, 6.6, p.z - 0.25, 1))
        items.append(('stub' if broken else 'rib', m))
        if not broken:
            q = Matrix.Rotation(turn, 3, 'Z') @ V((side * wide, 0, 0))
            solid(p.x + q.x, p.y + q.y, 0.5, 0, min(9, p.z * 0.75))
head = Matrix.Translation((-50.5, 4.6, 1.5)) @ Matrix.Rotation(-math.pi / 2 - 0.2, 4, 'Z') @ Matrix.Rotation(0.1, 4, 'X')
items += [('skull', head), ('fangs', head)]
under = head @ Matrix.Translation((0, 0.6, 0.55)) @ Matrix.Rotation(0.2, 4, 'X')
items += [('jaw', under), ('lowerfangs', under)]
solid(-51.5, 4.6, 7.4, 2.6, 7.6, -0.2)
for (x, y), a, side in (((-31, -9), 2.6, 1), ((-27, 12.5), 0.4, -1), ((17, 9), 1.0, 1)):
    items.append(('claw', Matrix.Translation((x, y, -0.35)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Diagonal((side, 1, 1, 1))))
    solid(x, y, 2.0, 0, 2.6)
gather('dragon', items, far=0.2)

image = bpy.data.images.new('bones', SIZE, SIZE)
MATS = {
    B: paint(image, B, '#c9b48c', '#e6d8b8', '#fff8e6', '#7a5f3c', cracks=0.5, edge=0.8, tone=0.0, stretch=(1.3, 1.3, 0.8), grade=(2, -0.6, 0.5, '#b99a66', 0.35), alone=True, deep=0.4),
    'tooth': paint(image, 'tooth', '#d8c59c', '#f0e6cc', '#fffdf2', '#8f7448', edge=0.7, tone=0.05, alone=True),
    'dark': paint(image, 'dark', '#1f1712', '#2b2019', '#3a2c22', '#120d0a', edge=0.0, tone=0.0, alone=True),
}
finish_set(MATS, OUT, SIZE)
