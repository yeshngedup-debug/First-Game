"""Sculpts and paints the village houses, then saves each as one GLB for the game.

    blender -b --factory-startup --python art/house.py -- src/assets/cottage.glb cottage
    blender -b --factory-startup --python art/house.py -- src/assets/farmhouse.glb farmhouse
    blender -b --factory-startup --python art/house.py -- src/assets/manor.glb manor

Metres, z up, front towards -y, floor at 0.52. The game adds what is lit at night: the paper behind the
lattices and the lanterns. Its measures are in `HOUSES` in src/world/architecture.ts and must match these.
Kinds ending in 2 are the front and back walls, which differ, so they are mirrored only left to right.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import DRAFT, PARTS, ball, box, finish, paint, put, tube
from timber import Q, X, Y, Z, glyph, roof, spike

OUT, KIND = sys.argv[sys.argv.index('--') + 1:][:2]
SIZE = 512 if DRAFT else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)

W, D = (11, 7) if KIND == 'manor' else (8, 6)
PH, FLOOR, H = 0.45, 0.52, 3.0
# Three bays on every front, so the door stands clear between its columns.
BAYS = 3
WIDE = 2.1 if KIND == 'manor' else 1.35
MOON = KIND == 'farmhouse'


def span(kind, x, y, z, w=0.0):
    """A block between two corners, given as (from, to) along each axis."""
    box(kind, [(a + b) / 2 for a, b in (x, y, z)], [b - a for a, b in (x, y, z)], w=w)


def wall_at(side, across, out):
    """Turns (across, outward, up) into a place on the front, back or side wall."""
    cols = {'front': (X, -Y), 'back': (X, Y), 'side': (Y, X)}[side]
    m = Matrix([(cols[0][i], cols[1][i], Z[i], 0) for i in range(3)] + [(0, 0, 0, 1)])
    return m @ Matrix.Translation((across, out, 0))


# Stone footing -------------------------------------------------------------------------
def footing():
    ex, ey = W / 2 + 1.1, D / 2 + 1.1
    nx, ny = round(ex / 1.25), round(ey / 1.3)
    for c, (z0, z1) in enumerate(((-0.95, -0.02), (-0.02, 0.36))):
        for i in range(nx + c):
            a, b = (max(0, (i - 0.5 * c) * ex / nx), min(ex, (i + 1 - 0.5 * c) * ex / nx))
            span('stone', (a + 0.008, b - 0.008), (ey - 0.4, ey + 0.02 * (i % 2)), (z0, z1), 0.028 * c)
        for i in range(ny + c):
            a, b = (max(0, (i - 0.5 * c) * ey / ny), min(ey, (i + 1 - 0.5 * c) * ey / ny))
            span('stone', (ex - 0.4, ex + 0.02 * (i % 2)), (a + 0.008, b - 0.008), (z0, z1), 0.028 * c)
    # Paving round the walls, its edge overhanging the blocks.
    ox, oy, ix, iy = ex + 0.15, ey + 0.15, W / 2 - 0.55, D / 2 - 0.55
    for i in range(nx + 1):
        span('paving', (i * ox / (nx + 1) + 0.006, (i + 1) * ox / (nx + 1) - 0.006), (iy + 0.75, oy), (0.36, FLOOR), 0.018)
    for i in range(nx):
        span('paving', (i * ox / nx + 0.006, (i + 1) * ox / nx - 0.006), (iy, iy + 0.74), (0.36, FLOOR - 0.004))
    for i in range(ny):
        span('paving', (ix, ox), (i * iy / ny + 0.006, (i + 1) * iy / ny - 0.006), (0.36, FLOOR - 0.002))
    # Two steps up to the door.
    r = min(W * 0.21, 2)
    for i, top in enumerate((0.3, 0.15)):
        y = -(D / 2 + 1.4 + i * 0.4)
        for a, b in ((0, 0.45), (0.45, 1)):
            span('paving2', (a * r + (0.005 if a else -0.4), b * r - 0.005), (y - 0.2, y + 0.22), (-0.7, top), 0.022)
    span('stone2', (r + 0.02, r + 0.3), (-(D / 2 + 1.72), -(D / 2 + 1.2)), (-0.7, 0.42), 0.04)
    span('stone2', (r + 0.02, r + 0.3), (-(D / 2 + 2.05), -(D / 2 + 1.73)), (-0.7, 0.22), 0.04)


# Timber frame --------------------------------------------------------------------------
def column(x, y, z, h, foot=True):
    if foot:
        tube('stone', [Vector((x, y, z + q)) for q in (-0.02, 0.09, 0.2)], [0.29, 0.31, 0.2], 9)
    tube('post', [Vector((x, y, z + (0.16 if foot else 0))), Vector((x, y, z + h - 0.1))], [0.172, 0.155], 9)
    for q, r in ((h - 0.72, 0.18),):
        tube('trim', [Vector((x, y, z + q + e)) for e in (-0.05, 0.05)], [r, r], 9)
    # A cushion block and two short arms carry the beam.
    box('beam', (x, y, z + h - 0.32), (0.34, 0.34, 0.14), (1.25, 1.25), 0)
    out = 1 if y >= 0 else -1
    if abs(y) > 0.1:
        box('beam', (x, y + out * 0.32, z + h - 0.16), (0.13, 0.66, 0.13), w=0)
        box('trim', (x, y + out * 0.62, z + h - 0.06), (0.2, 0.18, 0.12), (1.25, 1.25), 0)
    else:
        box('beam', (x + 0.32, y, z + h - 0.16), (0.66, 0.13, 0.13), w=0)
        box('trim', (x + 0.62, y, z + h - 0.06), (0.18, 0.2, 0.12), (1.25, 1.25), 0)


def frame(w, d, z, h, nx, foot=True):
    xs = [x for x in ((i / nx - 0.5) * w for i in range(nx + 1)) if x > 0]
    for x in xs:
        column(x, d / 2, z, h, foot)
    column(w / 2, 0, z, h, foot)
    for off, hh, dd in ((h - 0.08, 0.26, 0.22), (h - 0.55, 0.18, 0.13)):
        span('beam', (-1, w / 2 + 0.24), (d / 2 - dd / 2, d / 2 + dd / 2), (z + off - hh / 2, z + off + hh / 2), 0.018 if hh > 0.2 else 0)
        span('beam', (w / 2 - dd / 2, w / 2 + dd / 2), (-1, d / 2 + 0.24), (z + off - hh / 2, z + off + hh / 2), 0.018 if hh > 0.2 else 0)
    # Short struts between the beams, and carved corners below them.
    for a, b in zip([-xs[0]] + xs, xs):
        n = max(2, round((b - a) / 0.6))
        for i in range(1, n):
            x = a + (b - a) * i / n
            if x > -0.02:
                span('beam', (x - 0.03, x + 0.03), (d / 2 - 0.03, d / 2 + 0.03), (z + h - 0.47, z + h - 0.2))
    for x in xs:
        for s in (-1, 1):
            if x > w / 2 - 0.1 and s > 0:
                continue
            tube('trim', [Vector((x + s * 0.16, d / 2, z + h - 0.98)), Vector((x + s * 0.24, d / 2, z + h - 0.76)), Vector((x + s * 0.55, d / 2, z + h - 0.67))], [0.015, 0.075, 0.02], 4, 0.6)


# Walls -----------------------------------------------------------------------------------
def window(side, u, wall, z, w=1.35, h=1.32):
    """A framed lattice, set just proud of the paper the game puts behind it."""
    s = '' if side == 'side' else '2'
    m = wall_at(side, u, wall) @ Matrix.Translation((0, 0, z))
    if MOON and side != 'back':
        # Round moon window.
        n, r = 18, 0.72
        ring = lambda q, o: [Vector((math.cos(i * math.tau / n) * q, o, math.sin(i * math.tau / n) * q)) for i in range(n + 1)]
        tube('beam' + s, ring(r, 0.05), [0.085] * (n + 1), 4, 1, m)
        tube('trim' + s, ring(r - 0.09, 0.09), [0.022] * (n + 1), 4, 1, m)
        for i in range(-2, 3):
            q = i * 0.24
            c = math.sqrt(r * r - q * q)
            box('beam' + s, (q, 0.065, 0), (0.035, 0.03, 2 * c), w=0, m=m)
            box('beam' + s, (0, 0.065, q), (2 * c, 0.03, 0.035), w=0, m=m)
        tube('trim' + s, [Vector((math.cos(i * math.tau / 8) * 0.24, 0.09, math.sin(i * math.tau / 8) * 0.24)) for i in range(9)], [0.024] * 9, 4, 1, m)
        return
    for k in (-1, 1):
        box('beam' + s, (k * (w / 2 + 0.06), 0.06, 0), (0.13, 0.16, h + 0.26), w=0.012, m=m)
        box('beam' + s, (0, 0.06, k * (h / 2 + 0.06)), (w, 0.15, 0.13), w=0, m=m)
    box('trim' + s, (0, 0.1, -h / 2 - 0.16), (w + 0.42, 0.26, 0.07), w=0, m=m)
    for i in (-1, 1):
        box('beam' + s, (i * w * 0.3, 0.065, 0), (0.036, 0.03, h), w=0, m=m)
        box('beam' + s, (i * w * 0.16, 0.065, 0), (0.036, 0.03, h), w=0, m=m)
        box('beam' + s, (0, 0.065, i * h * 0.3), (w, 0.03, 0.036), w=0, m=m)
        box('beam' + s, (0, 0.065, i * h * 0.16), (w, 0.03, 0.036), w=0, m=m)
    for a in range(4):
        p, q = ((math.cos(b * Q) * 0.19, 0.092, math.sin(b * Q) * 0.19) for b in (a, a + 1))
        tube('trim' + s, [Vector(p), Vector(q)], [0.022, 0.022], 4, 1, m)


def planks(side, a, b, wall, z, h):
    """Boards along the foot of a wall, under a rail."""
    s = '' if side == 'side' else '2'
    m = wall_at(side, 0, wall)
    n = max(1, round((b - a) / 0.34))
    for i in range(n):
        u0, u1 = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
        box('board' + s, ((u0 + u1) / 2, 0.02 + 0.006 * (i % 3), z + h / 2), (u1 - u0 - 0.014, 0.05, h), w=0, m=m)
    box('beam' + s, ((a + b) / 2, 0.045, z + h + 0.04), (b - a, 0.12, 0.09), w=0.012, m=m)


def door(wall, z):
    """Double doors: lattice over a studded panel, ring handles, red couplets either side."""
    m = wall_at('front', 0, wall)
    dh = H * 0.76
    for k in (-1, 1):
        box('beam2', (k * 1.02, 0.08, z + dh / 2), (0.17, 0.22, dh + 0.14), w=0.015, m=m)
        x = k * 0.475
        for q in (-1, 1):
            box('door2', (x + q * 0.41, 0.08, z + dh / 2), (0.11, 0.09, dh), w=0.01, m=m)
        for v, t in ((0.03, 0.09), (0.44, 0.1), (0.53, 0.06), (0.965, 0.09)):
            box('door2', (x, 0.08, z + dh * v), (0.74, 0.09, t), w=0.01, m=m)
        box('door2', (x, 0.055, z + dh * 0.24), (0.74, 0.06, dh * 0.4), w=0, m=m)
        for i in range(3):
            for j in range(3):
                spike('trim2', m @ Vector((x + (i - 1) * 0.22, 0.08, z + dh * (0.24 + (j - 1) * 0.1))), m @ Vector((x + (i - 1) * 0.22, 0.125, z + dh * (0.24 + (j - 1) * 0.1))), 0.042, 5)
        for i in range(-1, 2):
            box('door2', (x + i * 0.18, 0.085, z + dh * 0.745), (0.03, 0.03, dh * 0.4), w=0, m=m)
            box('door2', (x, 0.085, z + dh * (0.745 + i * 0.1)), (0.74, 0.03, 0.03), w=0, m=m)
        ball('trim2', (k * 0.17, 0.125, z + dh * 0.44), 0.062, (1, 0.6, 1), 1, m)
        tube('trim2', [Vector((k * 0.17 + math.sin(i * math.tau / 10) * 0.075, 0.16, z + dh * 0.41 + math.cos(i * math.tau / 10) * 0.075)) for i in range(11)], [0.014] * 11, 4, 1, m)
        box('red2', (k * 1.34, 0.03, z + dh * 0.54), (0.32, 0.05, dh * 0.8), w=0.008, m=m)
    box('beam2', (0, 0.1, z + dh + 0.07), (2.36, 0.26, 0.19), w=0.02, m=m)
    box('paving2', (0, 0.12, z + 0.04), (2.1, 0.32, 0.1), w=0.015, m=m)
    left, right = {'cottage': ('HEALTH', 'WEALTH'), 'farmhouse': ('GRAIN', 'GRACE'), 'manor': ('SERENE', 'BRIGHT')}[KIND]
    for x, text in ((1.34, right), (-1.34, left)):
        n = len(text)
        for i, ch in enumerate(text):
            glyph(ch, 0.17, [Matrix.Translation((x, -wall - 0.062, z + dh * (0.54 + (n / 2 - 0.5 - i) * 0.72 / n))) @ Matrix.Rotation(Q, 4, 'X')], 1, 0.22)


def walls(w, d, z, h, nx, ground=True):
    iw, id_ = w / 2 - 0.35, d / 2 - 0.35
    span('wall', (iw - 0.2, iw), (-1, id_), (z, z + h))
    for side, y in (('front', -id_), ('back', id_)):
        span('wall2', (-1, iw), sorted((y, y - math.copysign(0.2, y))), (z, z + h))
    wz, wh = z + h * 0.54, h * 0.44
    skirt = h * 0.22
    planks('side', 0, id_, iw, z, skirt)
    planks('back', 0, iw, id_, z, skirt)
    planks('front', 1.5 if ground else 0, iw, id_, z, skirt)
    # Corner posts and studs stand proud of the plaster.
    span('beam', (iw - 0.1, iw + 0.07), (id_ - 0.1, id_ + 0.07), (z, z + h), 0.015)
    xs = [((i + 0.5) / nx - 0.5) * w for i in range(nx)]
    for i in range(1, nx):
        x = (i / nx - 0.5) * w
        if x > 0.1:
            for y in (-id_, id_):
                span('beam2', (x - 0.08, x + 0.08), sorted((y, y + math.copysign(0.07, y))), (z, z + h), 0.012)
    span('beam', (iw, iw + 0.07), (-0.08, 0.08), (z, z + h), 0.012)
    span('beam', (iw - 0.1, iw + 0.06), (-1, id_ + 0.06), (z + h * 0.8, z + h * 0.8 + 0.12), 0.01)
    for y in (-id_, id_):
        if y > 0 or not ground:
            span('beam2', (-1, iw), sorted((y, y + math.copysign(0.06, y))), (z + h * 0.8, z + h * 0.8 + 0.12), 0.01)
    for x in xs:
        if x < -0.01:
            continue
        if not ground or x > 1:
            window('front', x, id_, wz, WIDE if ground else 1.35, wh)
        window('back', x, id_, wz, WIDE if ground else 1.35, wh)
    window('side', d / 4, iw, wz, h=wh)


def sign(y, z, text):
    box('lacquer2', (0, -y, z), (1.96, 0.1, 0.56), w=0)
    for q in (-1, 1):
        box('trim2', (0, -y - 0.02, z + q * 0.3), (2.14, 0.15, 0.08), w=0.016)
        box('trim2', (q * 1.02, -y - 0.02, z), (0.08, 0.15, 0.6), w=0.016)
    glyph(text, 0.3, [Matrix.Translation((0, -y - 0.055, z)) @ Matrix.Rotation(Q, 4, 'X')], 1, 1.72)


footing()
frame(W, D, FLOOR, H, BAYS)
walls(W, D, FLOOR, H, BAYS)
door(D / 2 - 0.35, FLOOR)
EAVE = FLOOR + H + 0.02
LOOK = dict(step=0.36, colours=('beam', 'trim'), under='under')
if KIND == 'cottage':
    sign(D / 2 + 0.18, FLOOR + H * 0.89, 'PEACE')
    roof(0, 5.35, 3.55, 4.3, EAVE, 2.9, 0.65, False, brk=0.5, beasts=(0.05, 0.13), wall=(W / 2, D / 2), **LOOK)
elif KIND == 'farmhouse':
    sign(D / 2 + 0.18, FLOOR + H * 0.89, 'PLENTY')
    roof(0, 5.1, 5.1, 4.25, EAVE, 2.75, 0.22, False, brk=0, beasts=(), inset=1.08, span=D / 2, wall=(W / 2, D / 2), **LOOK)
else:
    sign(D / 2 + 0.18, FLOOR + H * 0.89, 'CLOUD REST')
    roof(0, 6.8, 4.9, 4.8, EAVE, 1.05, 0.55, False, run=1.9, beasts=(0.08, 0.3), wall=(W / 2, D / 2), **LOOK)
    # Upper storey behind a railed balcony.
    w, d, z, h = W * 0.72, D * 0.72, EAVE + 1.1, H * 0.78
    span('board', (-1, 4.86), (-1, 2.98), (z - 0.16, z), 0.02)
    frame(w, d, z, h, BAYS, False)
    walls(w, d, z, h, BAYS, False)
    rx, ry = 4.7, 2.86
    for hh, t in ((0.72, 0.09), (0.42, 0.055), (0.12, 0.055)):
        span('beam', (-1, rx + 0.1), (ry - t / 2, ry + t / 2), (z + hh - t / 2, z + hh + t / 2), 0.01 if hh > 0.7 else 0)
        span('beam', (rx - t / 2, rx + t / 2), (-1, ry + 0.1), (z + hh - t / 2, z + hh + t / 2), 0.01 if hh > 0.7 else 0)
    for i in range(6):
        x = rx * i / 5
        box('beam', (x, ry, z + 0.42), (0.11, 0.11, 0.84), w=0)
        ball('trim', (x, ry, z + 0.89), 0.07)
        if i < 5:
            for s in (-1, 1):
                tube('trim', [Vector((x + 0.08, ry, z + 0.27 - s * 0.12)), Vector((x + rx / 5 - 0.08, ry, z + 0.27 + s * 0.12))], [0.02, 0.02], 4)
    for i in range(3):
        y = ry * i / 3
        box('beam', (rx, y, z + 0.42), (0.11, 0.11, 0.84), w=0)
        ball('trim', (rx, y, z + 0.89), 0.07)
        for s in (-1, 1):
            tube('trim', [Vector((rx, y + 0.08, z + 0.27 - s * 0.12)), Vector((rx, y + ry / 3 - 0.08, z + 0.27 + s * 0.12))], [0.02, 0.02], 4)
    roof(0, w / 2 + 1.3, w / 2 - 0.45, d / 2 + 1.3, z + h + 0.02, 2.5, 0.65, False, brk=0.5, beasts=(0.05, 0.13), wall=(w / 2, d / 2), **LOOK)

# Paint --------------------------------------------------------------------------------------
image = bpy.data.images.new(KIND, SIZE, SIZE)
wood = dict(edge=0.6, tone=0.16)
MATS = {
    'stone': dict(dark='#7f7c70', mid='#a29c8a', light='#cdc8b6', grime='#46463c', moss=0.7, cracks=0.8, edge=0.7, tone=0.2),
    'paving': dict(dark='#8d897b', mid='#b2ad9c', light='#d6d1bf', grime='#56554a', moss=0.25, cracks=0.6, edge=0.7, tone=0.2),
    'post': dict(dark='#573422', mid='#6e4530', light='#946646', grime='#2c1a12', stretch=(2.2, 2.2, 0.22), **wood),
    'beam': dict(dark='#573422', mid='#6e4530', light='#9a6c4a', grime='#2c1a12', stretch=(0.5, 0.5, 2), **wood),
    'under': dict(dark='#4a2c1d', mid='#5f3b27', light='#7d5439', grime='#2c1a12', stretch=(0.5, 0.5, 2), **wood),
    'board': dict(dark='#5f3a27', mid='#7a4f38', light='#a0714f', grime='#2e1b13', stretch=(2.6, 2.6, 0.3), edge=0.6, tone=0.26),
    'door': dict(dark='#6e2c20', mid='#8a3f2c', light='#b5644a', grime='#32130d', stretch=(2.4, 2.4, 0.25), edge=0.7, tone=0.1),
    'trim': dict(dark='#94692e', mid='#b98a48', light='#e4bf7c', grime='#54381a', edge=0.8, tone=0.08),
    'wall': dict(dark='#d8c8a4', mid='#e8dabb', light='#f5ecd6', grime='#957f5c', cracks=0.35, edge=0.3, tone=0.0),
    'tile': dict(dark='#303b44', mid='#43515c', light='#7a8b93', grime='#1a2229', edge=0.6, tone=0.26, bands=(1, 3.0)),
    'tileside': dict(dark='#303b44', mid='#43515c', light='#7a8b93', grime='#1a2229', edge=0.6, tone=0.26, bands=(0, 3.0)),
    'red': dict(dark='#96241d', mid='#b83227', light='#d9594a', grime='#5a1410', edge=0.4, tone=0.0),
    'lacquer': dict(dark='#161f21', mid='#1f2a2c', light='#334345', grime='#0b1112', edge=0.4, tone=0.0),
    'glyph': dict(dark='#e8bd5c', mid='#f2cf7a', light='#fff0bc', grime='#9a6a26', edge=0.5, tone=0.0),
}
half = [k for k in PARTS if k.endswith('2')]
finish(KIND, {k: paint(image, k, **MATS[k.rstrip('2')]) for k in PARTS}, OUT, SIZE, 0.1, half, ('glyph',), [k for k in ('tile', 'tileside') if k in PARTS], far=0.24)
