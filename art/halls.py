"""Carpentry and masonry that the sky palace and the mountain sect share: halls, towers, galleries, stairs. Metres, z up, front towards -y.

Most of it is sculpted at a size the brushes suit and blown up by `S`. What a thing means to the game (walls, floors, lamps) is noted apart, by
the function called `..._notes`, for a group that stands `k` times as big as sculpted.
"""
import math
from types import SimpleNamespace

import bmesh
from mathutils import Matrix, Vector

from dragon import dragon, round_post
from kit import NOTES, ball, box, floor, gather, lamp, put, roofing, shape, solid, tube
from timber import Q, glyph, lay, plate, roof, scroll, sheet, side_roof, spike

V, M = Vector, Matrix
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
PANE, RED, PEARL = 'lit #ffcf87', 'lit #ff7a3a', 'lit #bfefff'
move = M.Translation
turned = lambda a: M.Rotation(a, 4, 'Z')
back = turned(math.pi)


def noted(f, *args, x=0.0, y=0.0, z=0.0, turn=0.0, **kw):
    """Takes the notes that `f` gives, for a part that stands elsewhere in its group."""
    old = {k: len(rows) for k, rows in NOTES.items()}
    f(*args, **kw)
    c, s = math.cos(turn), math.sin(turn)
    for kind, rows in NOTES.items():
        k = 2 if kind == 'lamps' else 1
        for r in rows[old.get(kind, 0):]:
            px, py = r[0], -r[k]
            r[0], r[k] = round(c * px - s * py + x, 3), round(-(s * px + c * py + y), 3)
            if kind == 'lamps':
                r[1] = round(r[1] + z, 3)
            else:
                r[4] = round(r[4] + turn, 4)
                for i in (5, 6) if kind == 'solids' else (5,):
                    r[i] = round(r[i] + z, 3)


# Timber ----------------------------------------------------------------------------------------------------------------
def dou(x, y, z, k=1.0, out=0.0):
    """A bracket set on a beam: a block, two tiers of arms, gilt tips. `out` is the way it reaches, 0 for +y."""
    m = move((x, y, z)) @ turned(out)
    box('blue', (0, 0, 0.07 * k), (0.28 * k, 0.28 * k, 0.14 * k), (1.35, 1.35), 0, m)
    for h, wide, far, coat in ((0.2, 0.4, 0.42, 'green'), (0.4, 0.56, 0.74, 'blue')):
        box(coat, (0, 0, h * k), (2 * wide * k, 0.12 * k, 0.12 * k), (1.08, 1), 0, m)
        box('green' if coat == 'blue' else 'blue', (0, far * 0.5 * k, h * k), (0.12 * k, far * k, 0.12 * k), (1, 1.06), 0, m)
        plate('trim', m @ V((0, far * k + 0.012, h * k)), 0.075 * k, (m.to_3x3() @ Y), 4)


def lintel(a, b, y, z, h, coat, deep=0.3, along=None, m=None):
    """A painted beam between two columns: a gilt field with a coloured heart, facing +y. `along` turns it to run down the side."""
    m = (m or M()) if along is None else move((along, 0, 0)) @ turned(-Q)
    c, w = (a + b) / 2, b - a
    if along is not None:
        c = -c
        y = 0
    box('beam', (c, y, z), (w, deep, h), w=0, m=m)
    box('trim', (c, y, z), (w - 0.5, deep + 0.05, h * 0.74), w=0, m=m)
    box(coat, (c, y, z), (w - 0.62, deep + 0.08, h * 0.56), w=0, m=m)
    if w > 1.4:
        for s in (-1, 1):
            box('trim', (c + s * (w * 0.5 - 0.62), y, z), (0.06, deep + 0.1, h * 0.5), w=0, m=m)
        plate('trim', m @ V((c, y + deep / 2 + 0.055, z)), h * 0.24, m.to_3x3() @ Y, 8)


def lattice(a, b, y, z0, h, leaves=4, low=0.3, m=None):
    """Doors between two columns: panelled below, paper and gilt lattice above. They show from both sides."""
    m = m or M()
    w, c = b - a, (a + b) / 2
    foot = h * low
    box(PANE, (c, y, z0 + (foot + h) / 2), (w, 0.03, h - foot), w=0, m=m)
    box('door', (c, y, z0 + foot / 2), (w, 0.1, foot), w=0, m=m)
    for z in (z0 + 0.05, z0 + foot, z0 + h - 0.05):
        box('door', (c, y, z), (w, 0.14, 0.1), w=0, m=m)
    for i in range(leaves + 1):
        box('door', (a + w * i / leaves, y, z0 + h / 2), (0.09, 0.15, h), w=0, m=m)
    for i in range(leaves):
        x = a + w * (i + 0.5) / leaves
        box('trim', (x, y, z0 + foot * 0.5), (w / leaves * 0.5, 0.13, foot * 0.42), w=0, m=m)
        for q in (-0.2, 0.2):
            box('trim', (x + q * w / leaves, y, z0 + (foot + h) / 2), (0.026, 0.07, h - foot), w=0, m=m)
    rows = max(3, round((h - foot) / 0.42))
    for i in range(1, rows):
        box('trim', (c, y, z0 + foot + (h - foot) * i / rows), (w, 0.07, 0.026), w=0, m=m)


def column(x, y, z, h, r, kind='post', band=True, base='white'):
    tube(kind, [V((x, y, z)), V((x, y, z + h * 0.5)), V((x, y, z + h))], [r, r * 0.98, r * 0.88], 12)
    tube(base, [V((x, y, z)), V((x, y, z + r * 0.5)), V((x, y, z + r * 0.9)), V((x, y, z + r * 1.4))], [r * 1.75, r * 1.95, r * 1.7, r * 1.08], 12)
    if band:
        for q in (0.12, 0.8):
            tube('trim', [V((x, y, z + h * q)), V((x, y, z + h * q + r * 0.5))], [r * 1.07, r * 1.07], 12)


def lantern(x, y, z, r, tail=1.0):
    tube('beam', [V((x, y, z + r * 2.4)), V((x, y, z + r * 1.2))], [0.015, 0.015], 3)
    ball(RED, (x, y, z), r, (1, 1, 1.12), 2)
    for s in (-1, 1):
        tube('trim', [V((x, y, z + s * r * 1.02)), V((x, y, z + s * r * 1.22))], [r * 0.52, r * 0.42], 8)
    tube('red', [V((x, y, z - r * 1.2)), V((x, y, z - r * (1.2 + 1.5 * tail)))], [r * 0.2, r * 0.05], 5)


def ring(name, n, r, h, out, inn, rise, lift, step, windows, rail=0.0, weight=1.0, coat='azure', s=1.0, open_=False, segs=3, posts=True, skin='panel'):
    """One side of an `n`-sided storey: wall, windows, painted beams, brackets and its roof."""
    t = math.tan(math.pi / n)
    w = r * t
    if not open_:
        box(skin, (0, -r + 0.08, h / 2), (2 * w, 0.16, h), w=0)
        for i in range(windows):
            a, b = -w + 2 * w * i / windows, -w + 2 * w * (i + 1) / windows
            lattice(a + 0.2, b - 0.2, -r - 0.04, 0.1 + 0.05 * h, h * 0.62, 3 if b - a > 1.6 else 2, 0.26)
            if i:
                box('post', (a, -r - 0.02, h / 2), (0.2, 0.24, h), w=0)
    elif windows > 1:
        for i in range(1, windows):
            column(-w + 2 * w * i / windows, -r, 0, h, 0.17)
    if posts:
        column(w, -r, 0, h, 0.2)
    for z, k, q in ((h - 0.62, 0.32, 'green'), (h - 0.2, 0.34, 'blue')):
        for i in range(windows):
            lintel(-w + 2 * w * i / windows, -w + 2 * w * (i + 1) / windows, r, z, k, q, 0.26, None, back)
    m = max(2, round(2 * w / 0.95))
    for i in range(m):
        dou(-w + 2 * w * (i + 0.5) / m, -r, h - 0.03, 0.78, math.pi)
    if rail:
        g = r + rail
        for z, q in ((0.92, 0.06), (0.52, 0.04), (0.14, 0.05)):
            tube('beam', [V((-g * t, -g, z)), V((g * t, -g, z))], [q, q], 4)
        k = max(2, round(2 * g * t / 0.7))
        for i in range(k):
            x = -g * t + 2 * g * t * i / k
            box('beam', (x, -g, 0.5), (0.09, 0.09, 1.0), w=0)
            ball('trim', (x, -g, 1.04), 0.075, n=1)
        box('under', (0, -(r + rail / 2), -0.05), (2 * (g + 0.1) * t, rail + 0.3, 0.12), w=0)
    side_roof(n, out, inn, h + 0.42, rise, lift, step, 'trim', None, segs, coat, True)
    shape(name, weight=weight, scale=s)


# The great hall: eleven bays, a gallery all round it, the seat of its master inside. Half its width and depth, the height of its columns, the
# room within, its bays; then (half width, half depth, foot) of the upper storeys. `wide` is how a hall of two storeys stretches the topmost one.
GREAT = SimpleNamespace(W=12.4, D=5.7, H=4.5, iw=10.25, idp=3.95, bays=[1.65, 3.8, 5.95, 8.1, 10.25, 12.4], mid=(10.3, 3.93, 6.85), top=(8.0, 2.85, 10.42), wide=(1.2875, 1.379))


def great_hall(S, tiles=('tile', 'tileside'), sign='NINEFOLD SKY'):
    """Its shapes: `hall_low` up to the first roof, `hall_mid`, `hall_top`, `hall_front`, `hall_back`, `hall_heart` and `hall_crown`."""
    W, D, H, iw, idp, bays = GREAT.W, GREAT.D, GREAT.H, GREAT.iw, GREAT.idp, GREAT.bays
    look = dict(step=0.29, colours=('green', 'trim'), beasts=(0.04, 0.1, 0.16, 0.22, 0.28), under='under', sweep=5.0, tiles=tiles)
    box('floor', ((W + 0.5) / 2, (D + 0.5) / 2, -0.15), (W + 0.5, D + 0.5, 0.3), w=0)
    for x in bays:
        column(x, D, 0, H, 0.21)
    for y in (1.15, idp):
        column(W, y, 0, H, 0.21)
    for x in bays[:4]:
        column(x, 1.7, 0, H, 0.2, 'gold' if x < 4 else 'post', x > 4)
    # Side walls, solid and red, and the closed bays of the front and back.
    box('panel', (iw, idp / 2, H / 2 - 0.3), (0.2, idp, H - 0.6), w=0)
    for y in (0.7, 2.4):
        box('trim', (iw, y, H / 2 - 0.4), (0.26, 1.25, 2.4), w=0)
        box('panel', (iw, y, H / 2 - 0.4), (0.3, 1.12, 2.27), w=0)
    for a, b in zip(bays[1:4], bays[2:5]):
        lattice(a + 0.1, b - 0.1, idp, 0.04, 3.3, 4, 0.3)
    for x in bays[:5]:
        box('post', (x, idp, H / 2), (0.24, 0.26, H), w=0.02)
        box('trim', (x, idp, 0.2), (0.3, 0.32, 0.16), w=0)
    box('beam', (iw / 2, idp, 3.44), (iw, 0.24, 0.2), w=0)
    for a, b in zip([0] + bays[:4], bays[:5]):
        n = 2 if a else 1
        for i in range(n):
            u, v = a + 0.12 + (b - a - 0.24) * i / n, a + 0.12 + (b - a - 0.24) * (i + 1) / n
            box('trim', ((u + v) / 2, idp, 3.84), (v - u - 0.04, 0.12, 0.54), w=0)
            box('blue' if i % 2 else 'green', ((u + v) / 2, idp, 3.84), (v - u - 0.14, 0.16, 0.42), w=0)
    # Painted beams from column to column, bracket sets above them.
    for z, h, coats in ((H - 0.8, 0.4, ('blue', 'green')), (H - 0.28, 0.42, ('green', 'blue'))):
        for i, (a, b) in enumerate(zip([-bays[0]] + bays, bays)):
            lintel(max(a, 0) if a < 0 else a, b, D, z, h, coats[i % 2])
        for i, (a, b) in enumerate(zip([-1.15, 1.15, idp], [1.15, idp, D])):
            lintel(max(a, 0), b, 0, z, h, coats[i % 2], along=W)
    spots = sorted({round(q, 3) for a, b in zip([0] + bays, bays) for q in ([a, (a + b) / 2, b] if a else [0, 0.82, b])})
    for x in spots:
        dou(x, D, H - 0.06, 0.9)
    for y in (0, 1.15, 2.1, 3.05, idp, 4.83):
        dou(W, y, H - 0.06, 0.9, -Q)
    dou(W, D, H - 0.06, 1.0, -Q / 2)
    # Coffered ceiling, green and blue under a net of gilt beams.
    lay('green', sheet('', [[V((x, y, H - 0.1)) for x in (0, iw)] for y in (0, idp)])[1], -Z)
    for i in range(1, 15):
        box('blue', (iw * i / 15, idp / 2, H - 0.15), (0.12, idp, 0.12), w=0)
    for i in range(1, 6):
        box('blue', (iw / 2, idp * i / 6, H - 0.15), (iw, 0.12, 0.12), w=0)
    for i in range(15):
        for j in range(6):
            c = V((iw * (i + 0.5) / 15, idp * (j + 0.5) / 6, H - 0.13))
            if c.length > 1 and (c.x > 1.7 or c.y > 1.7):
                plate('trim', c, 0.16, -Z, 8)
    # The lowest roof runs in to the second storey, that one's to the third.
    roof(0, W + 2.35, iw + 0.1, D + 2.35, H + 0.42, 2.0, 0.95, False, run=4.1, wall=(W, D), **look)
    shape('hall_low', 'xy', weight=1.0, scale=S)
    (w2, d2, z2), (w3, d3, z3) = GREAT.mid, GREAT.top

    def storey(w, d, z, h, xs):
        """A low upper storey: painted wall, lattice windows, posts and brackets."""
        box('panel', (w / 2, d, z + h / 2 - 0.2), (w, 0.16, h + 0.4), w=0)
        box('panel', (w, d / 2, z + h / 2 - 0.2), (0.16, d, h + 0.4), w=0)
        for a, b in zip([-xs[0]] + xs, xs):
            lattice(max(a, 0) + (0.16 if a > 0 else 0), b - 0.16, d + 0.11, z + 0.12, h - 0.5, 3 if a > 0 else 2, 0.18)
            box('post', (b, d + 0.08, z + h / 2), (0.24, 0.24, h), w=0)
            lintel(max(a, 0), b, d + 0.06, z + h - 0.18, 0.32, 'blue')
        for y in (d * 0.33, d):
            box('post', (w + 0.08, y, z + h / 2), (0.24, 0.24, h), w=0)
        lattice(-d * 0.33 + 0.16, d * 0.33 - 0.16, 0, z + 0.12, h - 0.5, 2, 0.18, move((w + 0.11, 0, 0)) @ turned(-Q))
        lattice(-d + 0.2, -d * 0.33 - 0.16, 0, z + 0.12, h - 0.5, 3, 0.18, move((w + 0.11, 0, 0)) @ turned(-Q))
        lintel(0, d, 0, z + h - 0.18, 0.32, 'green', along=w + 0.06)
        n = round(w / 1.05)
        for i in range(n):
            dou(w * i / n, d, z + h - 0.04, 0.72)
        for i in range(max(2, round(d / 1.05))):
            dou(w, d * i / max(2, round(d / 1.05)), z + h - 0.04, 0.72, -Q)
        dou(w, d, z + h - 0.04, 0.8, -Q / 2)

    storey(w2, d2, z2, 1.6, bays[:4] + [w2])
    roof(0, w2 + 2.1, w3 + 0.1, d2 + 2.1, z2 + 1.9, 1.7, 0.9, False, run=3.15, wall=(w2, d2), **look)
    shape('hall_mid', 'xy', weight=1.0, scale=S)
    storey(w3, d3, z3, 1.5, bays[:3] + [w3])
    top = z3 + 1.8
    roof(0, w3 + 2.1, w3 - 2.3, d3 + 2.1, top, 4.5, 1.15, False, wall=(w3, d3), **look)
    shape('hall_top', 'xy', weight=1.0, scale=S)
    # Only at the front: open door leaves, dragons on the middle columns, silk and lanterns.
    for x, a in ((1.44, Q * 0.86), (1.94, Q * 1.14), (3.56, Q * 0.86)):
        lattice(0, 0.74, 0, 0.04, 3.3, 1, 0.3, move((x, -idp + 0.06, 0)) @ turned(a))
    p, u = round_post(0.27, 0.5, 3.75, 2.6, 56, 2.0, 0.03, 0.35)
    dragon('gold', [q + V((1.65, -D, 0)) for q in p], u, 0.115, sides=6, look=V((-0.35, -1, -0.1)), fine=1, spines=2)
    for x in (2.72, 4.88, 7.02, 9.18, 11.3):
        lantern(x, -D - 0.05, H - 1.62, 0.3)
    for x in (3.8, 5.95, 8.1, 10.25):
        for s in (-1, 1):
            lay('silk', sheet('', [[V((x + s * (0.24 + 0.62 * k / 4 * (1 - t) ** 1.6 + 0.1 * t), -D + 0.02 + 0.05 * math.sin(k * 2.2), H - 1.02 - 2.7 * t)) for k in range(5)] for t in (0, 0.3, 0.6, 1)])[1], -Y)
            tube('trim', [V((x + s * 0.24, -D, H - 3.0)), V((x + s * 0.4, -D - 0.04, H - 3.05))], [0.05, 0.05], 5)
    shape('hall_front', 'x', weight=1.1, scale=S)
    # Behind: the wall that closes the middle, and the throne on its dais before a gilded screen.
    box('panel', (1.9, idp, 1.7), (3.8, 0.16, 3.4), w=0)
    for x, w in ((0, 2.9), (2.72, 1.8)):
        box('trim', (x, idp + 0.06, 1.7), (w, 0.14, 2.9), w=0)
        box('panel', (x, idp + 0.08, 1.7), (w - 0.16, 0.14, 2.74), w=0)
    for i in range(4):
        q = 0.3 * i
        box('white', (1.6 - q / 2, 2.6 - q * 0.15, 0.1 + i * 0.2), (3.2 - q, 2.6 - q * 1.3, 0.2), w=0.02)
        box('trim', (1.6 - q / 2, 1.3 + q * 0.5 - 0.01, 0.17 + i * 0.2), (3.2 - q, 0.03, 0.05), w=0)
    for i in range(4):
        # The screen: seven leaves, the middle one tallest, clouds along the top.
        x, h = i * 0.62, 2.5 - i * 0.24
        box('gold', (x, 3.3 - 0.05 * i * i * 0.5, 0.8 + h / 2), (0.58, 0.08, h), w=0.02)
        box('silk', (x, 3.24 - 0.05 * i * i * 0.5, 0.8 + h * 0.52), (0.46, 0.06, h * 0.72), w=0)
        scroll('gold', x + 0.12, 3.24 - 0.025 * i * i, 0.8 + h + 0.1, 0.13, 1, thick=0.045, n=8)
    box('gold', (0, 2.62, 1.12), (1.5, 0.8, 0.5), w=0.05)
    box('silk', (0, 2.6, 1.39), (1.36, 0.72, 0.07), w=0.02)
    box('gold', (0, 2.98, 1.9), (1.4, 0.12, 1.15), (0.9, 1), 0.05)
    p = [V((0.18 + 0.62 * math.sin(t / 11 * 3.0), 2.9 - 0.06 * math.sin(t), 1.5 + t / 11 * 1.25)) for t in range(12)]
    dragon('gold', p, [-Y] * 12, 0.07, (0.4, 0.7), 5, V((-0.4, -1, 0.1)), 2, 1)
    tube('gold', [V((0.72, 2.95, 1.5)), V((0.76, 2.6, 1.72)), V((0.74, 2.3, 1.62)), V((0.7, 2.24, 1.4))], [0.07, 0.075, 0.08, 0.05], 6, up=X)
    for x, y in ((2.2, 1.9), (2.75, 2.9)):
        # Candle trees.
        tube('bronze', [V((x, y, 0.78)), V((x, y, 0.84)), V((x, y, 0.9)), V((x, y, 2.2))], [0.22, 0.2, 0.04, 0.03], 8)
        for k in range(5):
            a, r = k * 1.257, 0.26
            c = V((x + math.cos(a) * r, y + math.sin(a) * r, 1.95 + 0.12 * (k % 2)))
            tube('bronze', [V((x, y, 1.7)), V((x + math.cos(a) * r * 0.8, y + math.sin(a) * r * 0.8, 1.72)), c], [0.02, 0.02, 0.03], 4)
            ball('lit #ffb45c', c + Z * 0.08, 0.055, (1, 1, 1.7), 1)
    shape('hall_back', 'x', weight=1.3, scale=S)
    # The sign under the second roof, a pearl in the middle of the ceiling, and a lotus with a flame on the ridge.
    tilt = move((0, -d2 - 0.62, z2 + 0.82)) @ M.Rotation(-0.2, 4, 'X')
    box('dark', (0, 0, 0), (3.3, 0.12, 1.08), w=0.02, m=tilt)
    for s in (-1, 1):
        box('gold', (0, -0.02, s * 0.6), (3.7, 0.2, 0.16), w=0.03, m=tilt)
        box('gold', (s * 1.74, -0.02, 0), (0.18, 0.2, 1.3), w=0.03, m=tilt)
    glyph(sign, 0.56, [tilt @ move((0, -0.07, 0)) @ M.Rotation(Q, 4, 'X')], 2, 2.95)
    for r, z in ((1.62, H - 0.2), (1.2, H - 0.12), (0.8, H - 0.08)):
        tube('gold', [V((math.cos(k * math.tau / 24) * r, math.sin(k * math.tau / 24) * r, z)) for k in range(25)], [0.07] * 25, 6, up=Z)
    lay('gold', sheet('', [[V((math.cos(k * math.tau / 24) * r, math.sin(k * math.tau / 24) * r, H - 0.12)) for k in range(25)] for r in (0.02, 1.6)])[1], -Z)
    p = [V((math.cos(t / 27 * 5.4) * (0.95 - 0.2 * t / 27), math.sin(t / 27 * 5.4) * (0.95 - 0.2 * t / 27), H - 0.32 - 0.12 * t / 27)) for t in range(28)]
    dragon('gold', p, [-Z] * 28, 0.12, sides=6, look=V((-0.6, -0.5, -0.5)), fine=1, spines=2)
    ball(PEARL, (0, 0, H - 0.62), 0.24, n=2)
    shape('hall_heart', weight=1.6, scale=S)
    c = V((0, 0, 0))
    tube('gold', [c + Z * q for q in (0, 0.18, 0.4, 0.55, 0.75)], [0.5, 0.62, 0.34, 0.42, 0.16], 12)
    for k in range(8):
        a = k * math.tau / 8
        o = V((math.cos(a), math.sin(a), 0))
        spike('gold', c + o * 0.36 + Z * 0.42, c + o * 0.72 + Z * 0.86, 0.13, 5)
    ball(PEARL, c + Z * 1.05, 0.3, n=2)
    for k in range(3):
        a = k * math.tau / 3 + 0.4
        o = V((math.cos(a), math.sin(a), 0))
        tube('gold', [c + o * 0.3 + Z * 0.7, c + o * 0.5 + Z * 1.1, c + o * 0.26 + Z * 1.5, c + o * 0.06 + Z * 2.1], [0.05, 0.08, 0.06, 0.01], 5, up=o)
    shape('hall_crown', weight=1.6, scale=S)


def great_items(S, tiers=3, k=1.0):
    """The shapes of a great hall put together with two roofs or three, `k` times as big as they were made."""
    (_, _, z2), (_, _, z3) = GREAT.mid, GREAT.top
    items = [(n, M.Scale(k, 4)) for n in ('hall_low', 'hall_front', 'hall_back', 'hall_heart')]
    if tiers == 3:
        items += [('hall_mid', M.Scale(k, 4)), ('hall_top', M.Scale(k, 4))]
        ridge = z3 + 6.6
    else:
        a, b = GREAT.wide
        items.append(('hall_top', M.Scale(k, 4) @ move((0, 0, z2 * S)) @ M.Diagonal((a, b, 1, 1)) @ move((0, 0, -z3 * S))))
        ridge = z2 + 6.6
    return items + [('hall_crown', M.Scale(k, 4) @ move((0, 0, ridge * S)))]


def great_notes(k, tiers=3):
    W, D, H, iw, idp, bays = GREAT.W, GREAT.D, GREAT.H, GREAT.iw, GREAT.idp, GREAT.bays
    (w2, d2, z2), (w3, d3, z3) = GREAT.mid, GREAT.top
    floor(0, 0, (W + 0.5) * k, (D + 0.5) * k, 0.02)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for x in bays:
                solid(sx * x * k, sy * D * k, 0.6, 0, H * k)
            for y in (1.15, idp):
                solid(sx * W * k, sy * y * k, 0.6, 0, H * k)
            for x in bays[:4]:
                solid(sx * x * k, sy * 1.7 * k, 0.56, 0, H * k)
        solid(sx * iw * k, 0, 0.3, idp * k, H * k)
        solid(sx * (3.8 + iw) / 2 * k, -idp * k, (iw - 3.8) / 2 * k, 0.3, H * k)
        solid(sx * 1.65 * k, -idp * k, 0.4, 0.4, H * k)
        for y in (1.9, 2.9):
            solid(sx * (2.2 if y < 2 else 2.75) * k, y * k, 0.5, 0, 2.4 * k, low=0.7 * k)
        for x in (4.88, 9.18):
            lamp(sx * x * k, (-D - 0.05) * k, (H - 1.7) * k, 15)
        lamp(sx * 2.2 * k, 1.8 * k, 1.9 * k, 13, 'room')
    solid(0, idp * k, iw * k, 0.3, H * k)
    solid(0, 2.95 * k, 0.75 * k, 0.5 * k, 2.4 * k, low=0.7 * k)
    lamp(0, 0, (H - 0.9) * k, 16, 'cold')
    for i in range(4):
        q = 0.3 * i
        floor(0, (2.6 - q * 0.15) * k, (3.2 - q) * k, (1.3 - q * 0.65) * k, (0.2 + i * 0.2) * k)
    roofing(0, 0, (W + 2.35) * k, (D + 2.35) * k, (H + 0.55) * k, 2.0 * k, (W + 2.35 - iw - 0.1) * k, 4.1 * k)
    if tiers == 3:
        roofing(0, 0, (w2 + 2.1) * k, (d2 + 2.1) * k, (z2 + 2.02) * k, 1.7 * k, (w2 + 2.1 - w3 - 0.1) * k, 3.15 * k)
        roofing(0, 0, (w3 + 2.1) * k, (d3 + 2.1) * k, (z3 + 1.92) * k, 4.5 * k, 4.4 * k, (d3 + 2.1) * k)
    else:
        roofing(0, 0, (w3 + 2.1) * GREAT.wide[0] * k, (d3 + 2.1) * GREAT.wide[1] * k, (z2 + 1.92) * k, 4.5 * k, 4.4 * k, (d3 + 2.1) * GREAT.wide[1] * k)


# The side hall: seven bays under one roof, on a plinth of stone.
SIDE = SimpleNamespace(W=9.0, D=3.7, H=3.3, idp=2.45, bays=[1.6, 4.07, 6.53, 9.0])


def side_hall(S, tiles=('sea', 'seaside')):
    """Its shapes: `side_quarter` and `side_front`, which has the stairs."""
    W, D, H, idp, bays = SIDE.W, SIDE.D, SIDE.H, SIDE.idp, SIDE.bays
    box('stone', ((W + 1.1) / 2, (D + 1.0) / 2, -0.4), (W + 1.1, D + 1.0, 0.78), w=0)
    box('white', ((W + 1.2) / 2, D + 1.02, -0.09), (W + 1.2, 0.2, 0.18), w=0)
    box('white', (W + 1.12, (D + 1.0) / 2, -0.09), (0.2, D + 1.0, 0.18), w=0)
    lay('floor', sheet('', [[V((x, y, 0.005)) for x in (0, W + 1)] for y in (0, D + 0.9)])[1], Z)
    for x in bays:
        column(x, D, 0, H, 0.17)
    column(W, 1.2, 0, H, 0.17)
    box('panel', (W - 0.05, idp / 2, H / 2), (0.18, idp, H), w=0)
    box('panel', (W / 2, idp - 0.02, H - 0.45), (W, 0.16, 0.9), w=0)
    for a, b in zip([-1.6] + bays, bays):
        lattice(max(a, 0) + (0.12 if a > 0 else 0), b - 0.12, idp, 0.03, 2.4, 4 if a > 0 else 2, 0.32)
        box('post', (b, idp, H / 2), (0.2, 0.22, H), w=0)
        lintel(max(a, 0), b, D, H - 0.6, 0.3, 'blue' if a < 0 else 'green')
        lintel(max(a, 0), b, D, H - 0.2, 0.32, 'green' if a < 0 else 'blue')
    for z, q in ((H - 0.6, 'green'), (H - 0.2, 'blue')):
        lintel(0, 1.2, 0, z, 0.3, q, along=W)
        lintel(1.2, D, 0, z, 0.3, q, along=W)
    for i in range(9):
        dou(W * i / 9, D, H - 0.03, 0.74)
    for y in (0, 1.2, 2.45):
        dou(W, y, H - 0.03, 0.74, -Q)
    dou(W, D, H - 0.03, 0.8, -Q / 2)
    roof(0, W + 1.75, W - 0.7, D + 1.85, H + 0.35, 3.3, 0.8, False, brk=0.5, wall=(W, D), step=0.31, colours=('green', 'trim'), beasts=(0.06, 0.15, 0.24), under='under', sweep=3.2, tiles=tiles)
    shape('side_quarter', 'xy', weight=0.9, scale=S)
    for i in range(5):
        box('white', (0.9, -D - 1.05 - i * 0.3, -0.16 - i * 0.155 - 0.4), (1.8, 0.34, 0.8), w=0)
    box('white', (1.95, -D - 1.65, -0.3), (0.3, 1.7, 0.7), w=0.03)
    for x in (2.83, 5.3, 7.76):
        lantern(x, -D - 0.05, H - 1.25, 0.24)
    shape('side_front', 'x', weight=1.0, scale=S)


def side_notes(k):
    W, D, H, idp, bays = SIDE.W, SIDE.D, SIDE.H, SIDE.idp, SIDE.bays
    for i in range(5):
        floor(0, (-D - 1.05 - i * 0.3) * k, 1.8 * k, 0.17 * k, (0.02 - i * 0.155) * k)
    floor(0, 0, (W + 1.1) * k, (D + 1.05) * k, 0.02)
    solid(0, 0, W * k, idp * k, H * k)
    for s in (-1, 1):
        for x in bays:
            for q in (-1, 1):
                solid(s * x * k, q * D * k, 0.32, 0, H * k)
        lamp(s * 5.3 * k, (-D - 0.05) * k, 2 * k, 11)
    roofing(0, 0, (W + 1.75) * k, (D + 1.85) * k, (H + 0.45) * k, 3.3 * k, 4.6 * k, (D + 1.85) * k)


def side_signs(S, *texts):
    """Boards with a name on them, to hang over the door of a side hall."""
    D, H = SIDE.D, SIDE.H
    for text in texts:
        box('dark', (0, -D - 0.32, H - 0.05), (2.5, 0.1, 0.72), w=0.02)
        for s in (-1, 1):
            box('gold', (0, -D - 0.34, H - 0.05 + s * 0.4), (2.76, 0.16, 0.1), w=0.02)
            box('gold', (s * 1.3, -D - 0.34, H - 0.05), (0.1, 0.16, 0.86), w=0.02)
        glyph(text, 0.38, [move((0, -D - 0.38, H - 0.05)) @ M.Rotation(Q, 4, 'X')], 2, 2.2)
        shape('sign_' + text.split()[0].lower(), weight=1.4, scale=S)


def galleries(*runs):
    """Covered walks, by the number of five-metre bays in a row."""
    L, y0, H = 5.0, 1.75, 3.5
    column(0, y0, 0, H, 0.15)
    for z, h, q in ((H - 0.16, 0.26, 'green'), (H - 0.52, 0.18, 'blue')):
        lintel(0, L, y0, z, h, q, 0.2)
    box('beam', (0, y0 / 2, H - 0.16), (0.2, y0, 0.24), w=0)
    for i in range(1, 12):
        # Hanging lattice under the beam and a railing below.
        x = L * i / 12
        box('trim', (x, y0, H - 0.79), (0.035, 0.05, 0.34 if i % 2 else 0.2), w=0)
        box('beam', (x, y0, 0.5), (0.05, 0.06, 0.62), w=0)
    box('trim', (L / 2, y0, H - 0.72), (L, 0.05, 0.035), w=0)
    for z, r in ((0.84, 0.055), (0.2, 0.04)):
        tube('beam', [V((0, y0, z)), V((L, y0, z))], [r, r], 5)
    box('board', (L / 2, y0 - 0.28, 0.46), (L, 0.46, 0.07), w=0)
    for i in range(3):
        dou(L * i / 3, y0, H - 0.05, 0.56)
    e, r0 = y0 + 1.05, H + 0.32
    slope = lambda x, t: V((x, e * (1 - t), r0 + 1.55 * (0.5 * t + 0.5 * t * t)))
    lay('sea', sheet('', [[slope(x, t) for x in (0, L)] for t in (0, 0.33, 0.66, 1)])[1], Z)
    lay('under', sheet('', [[slope(x, t) - Z * 0.09 for x in (0, L)] for t in (0, 0.33, 0.66, 1)])[1], -Z)
    tube('beam', [slope(0, 0) - Z * 0.04, slope(L, 0) - Z * 0.04], [0.06, 0.06], 4)
    for i in range(10):
        x = L * (i + 0.5) / 10
        pts = [slope(x, t) for t in (0, 0.33, 0.66, 1)]
        bm = bmesh.new()
        rows = [[bm.verts.new(p + X * math.cos(a) * 0.1 + Z * math.sin(a) * 0.11) for a in (0, Q, 2 * Q)] for p in pts]
        for a, b in zip(rows, rows[1:]):
            for q in range(2):
                bm.faces.new((a[q], a[q + 1], b[q + 1], b[q]))
        lay('sea', bm, Z)
        plate('trim', pts[0] + V((0, 0.02, 0.03)), 0.115, Y, 6)
        tube('green', [slope(x, 0.03) - Z * 0.13, slope(x, 0.5) - Z * 0.17], [0.045, 0.045], 4, up=X)
    tube('sea', [V((0, 0, r0 + 1.62)), V((L, 0, r0 + 1.62))], [0.16, 0.16], 8, 0.8)
    tube('trim', [V((0, 0, r0 + 1.8)), V((L, 0, r0 + 1.8))], [0.05, 0.05], 5, 1.6)
    shape('bay', 'y', weight=0.9)
    ball(RED, (0, 0, H - 0.95), 0.26, (1, 1, 1.12), 2)
    tube('beam', [V((0, 0, H - 0.2)), V((0, 0, H - 0.7))], [0.015, 0.015], 3)
    for s in (-1, 1):
        tube('trim', [V((0, 0, H - 0.95 + s * 0.27)), V((0, 0, H - 0.95 + s * 0.32))], [0.14, 0.11], 8)
    shape('bay_lamp', weight=1.0)
    column(0, y0, 0, H, 0.15)
    box('beam', (0, y0 / 2, H - 0.16), (0.2, y0, 0.24), w=0)
    lay('wall', sheet('', [[slope(0.01, t) - Z * 0.06 for t in (0, 0.33, 0.66, 1)], [V((0.01, e * (1 - t), r0 - 0.1)) for t in (0, 0.33, 0.66, 1)]])[1], X)
    tube('trim', [slope(0, t) + Z * 0.05 for t in (1, 0.66, 0.33, 0)] + [slope(0, 0) + V((0, 0.2, 0.18))], [0.07] * 4 + [0.02], 5, up=X)
    shape('bay_end', 'y', weight=0.9)
    for n in runs:
        items = [('bay', move(((i - n / 2) * L, 0, 0))) for i in range(n)]
        items += [('bay_lamp', move(((i - n / 2 + 0.5) * L, 0, 0))) for i in range(0, n, 2)]
        items += [('bay_end', move((n / 2 * L, 0, 0))), ('bay_end', move((-n / 2 * L, 0, 0)) @ turned(math.pi))]
        for s in (-1, 1):
            solid(0, s * y0, n / 2 * L, 0.12, 0.9)
            for i in range(n + 1):
                solid((i - n / 2) * L, s * y0, 0.16, 0, H)
        roofing(0, 0, n / 2 * L, e, r0 + 0.1, 1.6, 0.01, e)
        for i in range(0, n, 4):
            lamp((i - n / 2 + 0.5) * L, 0, H - 0.95, 9)
        gather(f'gallery{n}', items, far=0.14)


# Stone -----------------------------------------------------------------------------------------------------------------
def rail(a, b, step=2.5, kind='white', last=True):
    """A marble balustrade from `a` to `b`, which may lie at different heights."""
    n = max(1, round((b - a).length / step))
    flat = V((b.x - a.x, b.y - a.y, 0)).normalized()
    across = V((-flat.y, flat.x, 0))
    for i in range(n + (1 if last else 0)):
        p = a.lerp(b, i / n)
        box(kind, p + Z * 0.55, (0.26, 0.26, 1.1), w=0)
        box(kind, p + Z * 1.13, (0.34, 0.34, 0.08), w=0)
        tube(kind, [p + Z * 1.16, p + Z * 1.32, p + Z * 1.52], [0.1, 0.16, 0.02], 5)
    for i in range(n):
        p, q = a.lerp(b, i / n), a.lerp(b, (i + 1) / n)
        for z0, z1, t in ((0.12, 0.62, 0.07), (0.86, 1.0, 0.1)):
            bm = bmesh.new()
            c = [bm.verts.new(e + across * s * t + Z * h) for e in (p, q) for s in (-1, 1) for h in (z0, z1)]
            for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (1, 5, 7, 3), (0, 2, 6, 4)):
                bm.faces.new([c[k] for k in f])
            put(kind, bm)
        m = p.lerp(q, 0.5)
        box(kind, m + Z * 0.74, (0.2, 0.2, 0.26), w=0)

def flight(x, y0, y1, z0, z1, w, n):
    """Steps `w` wide, from (y0, z0) up to (y1, z1), running back along +y."""
    way = 1 if y1 > y0 else -1
    for i in range(n):
        y, z = y0 + (y1 - y0) * i / n, z0 + (z1 - z0) * (i + 1) / n
        d, h = (y1 - y0) / n, (z1 - z0) / n
        bm = bmesh.new()
        c = [bm.verts.new((x + s * w / 2, q[0], q[1])) for q in ((y, z - h), (y, z), (y + d, z)) for s in (-1, 1)]
        bm.faces.new((c[0], c[1], c[3], c[2]))
        lay('white', bm, -Y * way)
        bm = bmesh.new()
        c = [bm.verts.new((x + s * w / 2, q, z)) for q in (y - 0.04 * way, y + d) for s in (-1, 1)]
        bm.faces.new((c[0], c[1], c[3], c[2]))
        lay('paving', bm, Z)

def wedge(kind, x0, x1, y0, y1, low0, low1, z0, z1):
    """A block under a slope that runs along x from height z0 to z1."""
    bm = bmesh.new()
    c = [bm.verts.new((x, y, z)) for x, lo, hi in ((x0, low0, z0), (x1, low1, z1)) for y in (y0, y1) for z in (lo, hi)]
    for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (1, 5, 7, 3), (0, 2, 6, 4)):
        bm.faces.new([c[k] for k in f])
    put(kind, bm)
