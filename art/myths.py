"""Sculpts, paints and rigs the beasts of legend, one GLB each: dragon, phoenix, qilin and guardian (the dark tortoise with a snake).

    blender -b --factory-startup --python art/myths.py -- dragon src/assets/dragon.glb

DRAFT=1 is quick and coarse, LOOK=sheet.jpg photographs the result. The kit is art/flesh.py; feathers, hooves, eyes and shells
come from art/beasts.py. The great white tiger is the tiger of art/monsters.py in another coat. src/entities/critters.ts moves
the dragon and the phoenix, src/entities/prowl.ts the qilin and the tortoise.
"""
import math
import os
import random
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from beasts import CRANE_UP, EYES, UP, Carapace, Head, boned, cloven, combed, eye, land, lerp, pillars, plumage, trailing, vane
from demons import OUT, WHO, hairs, horn_relief, horny, locks, mane
from flesh import AIRY, Chain, Clay, Egg, Slab, arr, cells, fbm, finish, mix, noise, paint, rgb, smooth, strands, unit

TAU = math.tau


def flame(b, d, l, up, curl=.16, n=6):
    """The line of a lock that runs from b along d in a slow S and curls towards `up` at its end."""
    b, d, up = arr(*b), unit(arr(*d)), arr(*up)
    return [tuple(b + d * l * t + up * (l * curl * (1.5 * t ** 3 - .75 * math.sin(t * 3.3)))) for t in np.linspace(0, 1, n)]


# The head that dragons and their kin share. --------------------------------------------------------------------
def drake(H, long=1., teeth=1., nose=1.):
    """A long snout with a broad nose, brows like flames, bared fangs. `long` stretches the snout."""
    z_ = lambda z: z if z < .06 else .06 + (z - .06) * long
    def run(pts, r, bone='head', k=.012, kind=None, **o):
        H.run([(x, y, z_(z)) for x, y, z in pts], r, bone, k, kind, **o)
    def egg(p, r, bone='head', k=.014, kind=None, turn=(0, 0, 0)):
        H.egg((p[0], p[1], z_(p[2])), r, bone, k, kind, turn)
    def cut(p, r, turn=(0, 0, 0), k=.006, kind=None):
        H.cut((p[0], p[1], z_(p[2])), r, turn, k, kind)
    egg((0, .030, -.030), (.122, .104, .150), k=.05)
    run([(0, .050, .05), (0, .022, .20), (0, .002, .345)], (.098, .076, .064), k=.04, flat=.80, side=(0, 1, 0))
    egg((.084, -.004, .000), (.052, .062, .088), k=.03)
    # Nose: a broad pad with flaring wings, and folds across the bridge.
    egg((0, .034, .392), (.040, .036, .036), k=.020)
    egg((.044 * nose, .026, .384), (.036, .036, .042), k=.016)
    cut((.050 * nose, .022, .424), (.015, .014, .024), (0, .4, 0), .008, 'mouth')
    run([(.030, .048, .418), (.064, .058, .398), (.084, .036, .360), (.080, .006, .340)], (.007, .012, .011, .005), k=.007)
    for i, z in enumerate((.165, .215, .262, .305)):
        y = .100 - .012 * i
        run([(0, y + .012, z + .010), (.030, y + .006, z), (.060, y - .018, z - .014), (.076, y - .050, z - .010)], (.013, .013, .011, .004), k=.012)
    # The upper lip curls back over the fangs.
    run([(.0, -.036, .430), (.034, -.036, .424), (.066, -.036, .372), (.074, -.018, .290), (.080, -.030, .200), (.098, -.040, .090), (.122, -.020, .010), (.140, .020, -.040)],
        (.013, .015, .016, .015, .015, .016, .013, .003), k=.008, kind='lip', n=26)
    # Jaw.
    run([(.100, -.066, -.050), (.092, -.108, .060), (.066, -.124, .190), (.028, -.118, .320), (0, -.114, .352)], (.050, .040, .032, .028, .027), ['head', 'jaw', 'jaw', 'jaw', 'jaw', 'jaw'], .022)
    egg((0, -.112, .16), (.076, .024, .180), 'jaw', .018)
    run([(.094, -.082, .060), (.072, -.092, .190), (.040, -.088, .320), (0, -.084, .366)], (.011, .013, .013, .013), 'jaw', .006, 'lip')
    egg((0, -.052, .15), (.070, .030, .200), 'head', .004, 'mouth')
    egg((0, -.090, .16), (.062, .010, .175), 'jaw', .003, 'mouth')
    run([(0, -.076, .06), (0, -.066, .19), (0, -.052, .300), (0, -.058, .372)], (.030, .032, .027, .010), 'jaw', .004, 'tongue', flat=.42, side=(0, 1, 0))
    if teeth:
        for x, z, l, r, b in ((.046, .392, -.078, .0150, 'head'), (.070, .338, -.050, .0110, 'head'), (.073, .296, -.036, .0095, 'head'), (.077, .252, -.034, .0095, 'head'), (.080, .208, -.036, .0095, 'head'), (.088, .160, -.040, .0100, 'head'), (.096, .108, -.034, .0095, 'head'), (.016, .418, -.030, .0085, 'head'),
                              (.050, .336, .070, .0130, 'jaw'), (.066, .230, .034, .0090, 'jaw'), (.074, .180, .032, .0090, 'jaw'), (.082, .130, .030, .0090, 'jaw'), (.018, .362, .028, .0080, 'jaw')):
            y, l = (-.034 if b == 'head' else -.090), l * teeth
            run([(x, y, z), (x * 1.05, y + l * .55, z + .010), (x * 1.02, y + l, z - .012)], (r, r * .74, .0009), b, .002, 'tooth')
    # Deep eyes under brows that sweep up like fire.
    cut((.112, .068, .100), (.034, .026, .044), (0, .8, .15), .014)
    egg((.0920, .0640, .0920), (.0330,) * 3, k=0, kind='eye')
    run([(.072, .066, .140), (.106, .090, .116), (.126, .082, .070), (.128, .060, .040)], (.0065, .0110, .0100, .0040), k=.006)
    run([(.074, .056, .138), (.108, .038, .112), (.126, .044, .064)], (.0060, .0090, .0045), k=.006)
    run([(.026, .100, .176), (.058, .124, .150), (.098, .142, .090), (.140, .168, .010), (.176, .218, -.070), (.182, .270, -.120)], (.012, .025, .030, .024, .014, .0012), k=.012, kind='brow', n=24)
    run([(.096, .126, .086), (.146, .128, .030), (.194, .150, -.040), (.216, .196, -.100)], (.018, .020, .013, .0012), k=.010, kind='brow', n=18)
    # Bony frills behind the cheeks.
    for i in range(5):
        t = i / 4
        o = arr(.106 - .010 * t, .030 - .110 * t, -.030 - .020 * t)
        d = unit(arr(.62 - .10 * t, .30 - .85 * t, -.95))
        l = (.125, .160, .170, .150, .110)[i]
        H.run([tuple(o - d * .02), tuple(o + d * l * .45 + arr(.012, 0, 0)), tuple(o + d * l + arr(-.004, .020, 0))], (.026, .020, .0013), k=.010, kind='brow', n=12, ridges=(6, .10))
    return z_


def talon(c, w, fwd, up, bone, s=1., kind='hide', back=True):
    """A foot that grips: three toes ahead and one behind, each with a long claw."""
    w, f = arr(*w), unit(arr(*fwd))
    u = unit(arr(*up) - f * float(f @ arr(*up)))
    r = np.cross(u, f)
    c.add(Egg(tuple(w), (.052 * s,) * 3), bone, kind, .02 * s)
    for a in (-.62, 0, .62) + ((math.pi,) if back else ()):
        d = f * math.cos(a) + r * math.sin(a)
        l = .82 if abs(a) > 2 else 1.
        P = lambda x, y: tuple(w + d * x * s * l + u * y * s)
        c.add(Chain([P(.0, .006), P(.080, .030), P(.150, .006), P(.196, -.036)], [.036 * s, .031 * s, .027 * s, .023 * s]), bone, kind, .012 * s)
        for x, y in ((.080, .034), (.150, .010)):
            c.add(Egg(P(x, y), (.030 * s,) * 3), bone, kind, .010 * s)
        c.add(Chain([P(.186, -.026), P(.226, -.050), P(.244, -.100), P(.228, -.150)], [.022 * s, .019 * s, .012 * s, .0008 * s], n=10), bone, 'claw', .003 * s)


# The Azure Dragon. ---------------------------------------------------------------------------------------------
def dragon():
    SEG, N, Y = .52, 15, 1.0
    J = dict(root=(0, Y, 0), n1=(0, Y, .25), n2=(0, Y, .80), n3=(0, Y, 1.32), head=(0, Y + .01, 1.84), jaw=(0, Y - .050, 1.93), mane=(0, Y + .10, 1.74), beard=(0, Y - .12, 2.12),
             b0L=(.075, Y + .02, 2.36), b1L=(.30, Y + .09, 2.30), b2L=(.44, Y + .01, 1.90),
             **{f's{i}': (0, Y, -.10 - i * SEG) for i in range(N)},
             u0L=(.150, Y - .05, .06), l0L=(.40, Y - .24, -.20), p0L=(.50, Y - .52, .06), u1L=(.135, Y - .05, -2.72), l1L=(.36, Y - .22, -2.44), p1L=(.46, Y - .54, -2.72))
    up = dict(root=None, n1='root', n2='n1', n3='n2', head='n3', jaw='head', mane='head', beard='jaw', b0L='head', b1L='b0L', b2L='b1L', u0L='root', l0L='u0L', p0L='l0L', u1L='s5', l1L='u1L', p1L='l1L', **{f's{i}': f's{i - 1}' if i else 'root' for i in range(N)})
    zs = np.array([1.95, 1.50, .90, .20, -.60, -2.0, -2.8, -4.0, -5.4, -6.6, -7.4, -7.95])
    rs = np.array([.140, .150, .172, .222, .228, .206, .204, .160, .112, .068, .036, .008])
    wide = lambda z: np.interp(-np.asarray(z), -zs, rs)
    steps = np.linspace(2.3, -8.1, 2000)
    count = np.concatenate([[0], np.cumsum((steps[0] - steps[1]) / (.215 * np.maximum(wide(steps[1:]), .03)))])
    row = lambda z: np.interp(-z, -steps, count)
    def lattice(p):
        a = np.arctan2(p[:, 0], p[:, 1] - Y) / TAU
        u, v = a * 26, row(p[:, 2])
        q1, q2 = (u + v) % 1, (u - v) % 1
        edge = np.minimum(np.minimum(q1, 1 - q1), np.minimum(q2, 1 - q2))
        return a, v, edge, np.abs(q1 - (1 - q2)), (q1 + 1 - q2) * .5
    def scaly(c, p):
        a, v, edge, keel, along = lattice(p)
        belly = smooth(.350, .372, np.abs(a))
        w = (v * .42) % 1
        return (.0120 * smooth(.0, .20, edge) + .0035 * smooth(.16, .0, keel) - .0050 * along) * (1 - belly) + belly * (.0125 * smooth(.0, .22, w) * (1 - .4 * w)) + .0010 * fbm(p * 45, 2, 3)
    @paint('scale', relief=scaly)
    def scale(c):
        p = c.p
        a, v, edge, keel, along = lattice(p)
        n, m = fbm(p * 2.2, 3, 1), fbm(p * 20, 3, 6)
        back = smooth(.31, .05, np.abs(a) + .10 * (n - .5))
        col = mix(rgb('#1797a6'), rgb('#0b2f6b'), back)
        col = mix(col, rgb('#46d3c4'), smooth(.22, .34, np.abs(a)) * .55)
        # Each scale is lighter towards its tip, with a thread of gold round it.
        col = mix(col, rgb('#8ff0e4'), smooth(.45, .95, along) * smooth(.02, .20, edge) * .45 + smooth(.16, .02, keel) * .18)
        col = mix(col, rgb('#d8b45a'), smooth(.16, .08, edge) * smooth(.0, .05, edge) * (.30 + .45 * smooth(.45, .7, fbm(p * 1.6, 2, 9))))
        col = mix(col, col * .18, smooth(.07, .0, edge) * .9)
        # Storm light that wakes in single scales down the flanks.
        cell = noise(np.stack([np.floor(a * 26 + v), np.floor(a * 26 - v), a * 0], -1) * 7.3, 12)
        g = smooth(.83, .92, cell + .30 * (fbm(p * arr(1, 1, 2.2), 2, 31) - .5)) * smooth(.05, .22, edge) * smooth(.06, .15, np.abs(a)) * smooth(.33, .26, np.abs(a))
        col = mix(col, rgb('#7fe9f2'), g * .7)
        w = (v * .42) % 1
        under = mix(rgb('#b08a44'), rgb('#fbeec4'), smooth(.05, .55, w)) * (.74 + .45 * m)[:, None]
        under = mix(under, rgb('#4d3516'), smooth(.12, .0, w) * .8)
        belly = smooth(.346, .368, np.abs(a))
        rim = smooth(.022, .008, np.abs(np.abs(a) - .350))
        col = mix(mix(col * (.80 + .42 * m)[:, None], under, belly), rgb('#e6c46a'), rim * .8)
        return col, .30 + .16 * m, .22 * (1 - belly), np.clip(g * .75, 0, 1)
    def plated(c, p):
        a, b = cells(p * 19, 3)
        return .0085 * smooth(.02, .26, b - a) + .0014 * fbm(p * 60, 3, 2)
    @paint('hide', relief=plated)
    def hide(c):
        p = c.p
        a, b = cells(p * 19, 3)
        n, m = fbm(p * 5, 3, 1), fbm(p * 36, 3, 6)
        col = mix(rgb('#0d3f7c'), rgb('#1fa0aa'), smooth(.32, .68, n))
        col = mix(col, rgb('#8df0e0'), smooth(.08, .5, c.bent) * .55 + smooth(.14, .34, b - a) * .22)
        low = smooth(.25, .80, -c.n[:, 1])
        col = mix(col, mix(rgb('#b8954f'), rgb('#f3e2b0'), n), low * .55)
        col = mix(col, col * .2, smooth(.11, .0, b - a) * .85 + smooth(.0, -.4, c.bent) * .45)
        return col * (.78 + .44 * m)[:, None], .30 + .14 * m, .18, 0
    paint('lip', relief=lambda c, p: .0012 * fbm(p * 60, 3, 2))(lambda c: (mix(rgb('#9c6a2c'), rgb('#f4d98c'), smooth(-.1, .45, c.bent) * .8 + .2 * fbm(c.p * 30, 3, 5)), .30, .35, 0))
    paint('brow', relief=horn_relief)(horny('#1c6f86', '#d9b455', '#fff3c4', .35))
    paint('horn', relief=lambda c, p: horn_relief(c, p) * 1.6)(horny('#6b4a1e', '#d8a94c', '#fff6d8', .30))
    paint('claw', relief=horn_relief)(horny('#6a5530', '#d9c48c', '#fffbe8'))
    AIRY.update(mane=.5, fin=.45)
    paint('mane', relief=hairs)(mane('#1d6d86', '#a9ece6', '#ffffff'))
    @paint('fin', relief=lambda c, p: .0040 * strands(c, p, 52, .02))
    def fin(c):
        s = strands(c, c.p, 70, .02)
        col = mix(rgb('#0c4a78'), rgb('#22b4b6'), smooth(.05, .5, c.t))
        col = mix(col, rgb('#ffe39a'), smooth(.50, .95, c.t))
        return col * (.62 + .6 * s)[:, None], .38, 0, smooth(.65, 1, c.t) * .35
    eye('eye', '#ffd84a', '#d1600a', (.72, .16, .68), .95, (.34, 1.25), .94)
    q = random.Random(4)
    c = Clay('body', (0, Y - 1.02, -8.45), (.98, Y + .72, 2.05), .0098, faces=11500)
    c.split = 1.1
    run = lambda pts, r, b, k=.03, kd='hide', flat=1., side=(0, 0, 1): c.add(Chain(pts, r, flat, side), b, kd, k)
    pts = [(z, b) for z, b in [(2.00, 'head'), (1.84, 'n3'), (1.58, 'n3'), (1.32, 'n2'), (1.06, 'n2'), (.80, 'n1'), (.52, 'n1'), (.25, 'root'), (.08, 'root')] + [(-.10 - i * SEG / 2, f's{i // 2}') for i in range(2 * N)] + [(-.10 - N * SEG, f's{N - 1}')]]
    for (a, b0), (b, b1) in zip(pts, pts[1:]):
        r0, r1 = float(wide(a)), float(wide(b))
        c.add(Chain([(0, Y, a), (0, Y, b)], [r0, r1], n=2), [b0, b0, b1] if b0 != b1 else b0, 'scale', .02)
    # Legs: strong shoulders, plumes at the elbows, feet like an eagle's.
    for hind in (0, 1):
        o = 's5' if hind else 'root'
        u, l, p = (f'{n}{hind}L' for n in 'ulp')
        A, B, C = (arr(*J[n]) for n in (u, l, p))
        run([tuple(A + arr(-.05, .02, 0)), tuple(A * .5 + B * .5 + arr(.020, .020, 0)), tuple(B)], (.128, .108, .066), [o, u, u, l], .06)
        run([tuple(A + arr(-.02, -.04, .10 if not hind else -.10)), tuple(B + arr(-.02, -.02, .03))], (.085, .050), [o, u, u], .04)
        run([tuple(B), tuple(B * .55 + C * .45 + arr(.012, .010, -.030 if not hind else .030)), tuple(C)], (.066, .062, .038), [u, l, l, p], .025)
        c.add(Egg(tuple(B), (.062, .062, .066)), l, 'hide', .02)
        f = (.18, -.38, .92) if not hind else (.14, -.30, .94)
        talon(c, tuple(C + arr(.004, -.040, .012)), f, (0, .92, .38), p, 1.12)
        for i in range(9):
            a = i * 2.4
            b = B * (1 - i / 26) + C * (i / 26) + arr(.030 * math.cos(a), .036 * math.sin(a), -.02)
            d = (.30 + .16 * math.cos(a), .22 + .30 * math.sin(a), -1)
            locks(c, [(flame(b, d, q.uniform(.30, .46), (.1, 1, 0), .20), .030, l)], 'mane', .010, .5)
        for i in range(4):
            t = .15 + i * .22
            b = B * (1 - t) + C * t + arr(.01, .0, -.035)
            c.add(Chain([tuple(b), tuple(b + arr(.012, .004, -.055)), tuple(b + arr(.014, .030, -.105))], [.026, .018, .001], .5, (1, 0, 0), n=8), l, 'fin', .008)
    # A crest of flames from the nape to the tail.
    z, i = 1.72, 0
    while z > -7.55:
        r = float(wide(z))
        l = float(np.interp(-z, (-1.7, -.8, 1.0, 5.0, 7.5), (.20, .25, .225, .150, .075))) * (1 if i % 2 else .80)
        b = 'n3' if z > 1.32 else 'n2' if z > .80 else 'n1' if z > .25 else 'root' if z > -.10 else f's{min(N - 1, int((-.10 - z) / SEG))}'
        c.add(Chain([(0, Y + r * .80, z + .05), (0, Y + r + l * .34, z + .010), (0, Y + r + l * .74, z - l * .34), (0, Y + r + l * .98, z - l * .95)], [l * .42, l * .35, l * .20, .0018], .24, (1, 0, 0), n=12), b, 'fin', .010)
        z -= l * .70
        i += 1
    # The tail bursts into flames of hair.
    for i in range(18):
        a = i * 2.399
        z0 = -7.15 - .040 * i
        r = float(wide(z0)) * .6
        l = q.uniform(.55, .85) * (1 if i < 12 else .8)
        locks(c, [(flame((abs(r * math.cos(a)), Y + r * math.sin(a), z0), (.30 * abs(math.cos(a)), .42 * math.sin(a), -1), l, (.05, .8 * (1 if math.sin(a) > -.3 else -1), 0), .22, 7), .050, f's{N - 1}')], 'mane', .012, .42)
    # Its head, on a finer grid.
    h = Clay('head', (0, Y - .62, .92), (.72, Y + 1.02, 2.72), .0058, faces=9500, room=1.6)
    H = Head(h, (0, Y + .045, 1.98), .05, 1.14, 'hide')
    drake(H)
    h.add(Chain([(0, Y, 1.62), (0, Y + .01, 1.80), (0, Y + .03, 1.96)], [.146, .144, .130]), ['n3', 'n3', 'head'], 'hide', .05)
    # Antlers like a stag's.
    beam = [H(.052, .108, -.060), H(.086, .200, -.130), H(.150, .285, -.260), H(.196, .400, -.390), H(.180, .540, -.480)]
    h.add(Chain(beam, [.034, .032, .028, .020, .0016], n=26, ridges=(17, .10)), 'head', 'horn', .010)
    for a, b, d, r in (((.100, .222, -.160), (.150, .290, -.110), (.176, .372, -.100), .021), ((.160, .305, -.285), (.232, .350, -.280), (.280, .435, -.300), .020), ((.194, .395, -.385), (.176, .440, -.480), (.150, .478, -.570), .016)):
        h.add(Chain([H(*a), H(*b), H(*d)], [r, r * .76, .0014], n=12, ridges=(6, .10)), 'head', 'horn', .008)
    # Ears.
    e = unit(arr(.5, .2, .85))
    pts = [H(.118, .080, -.060), H(.185, .105, -.130), H(.235, .125, -.215)]
    h.add(Chain(pts, [.024, .038, .0020], .34, e), 'head', 'hide', .010)
    h.cut(Chain([p + e * .012 for p in pts], [.012, .024, .0006], .4, e), .005)
    # The mane: three rows of flames that lie back over the neck, longest at the top.
    rows = []
    for ring, (z0, r0, l0, n_) in enumerate(((-.085, .118, .44, 9), (-.150, .126, .58, 9), (-.225, .126, .70, 8))):
        for i in range(n_):
            a = (i + .5 * (ring % 2)) / (n_ - .5) * 2.55 + .06
            b = H(r0 * math.sin(a), .030 + r0 * math.cos(a), z0)
            s = l0 * (1 - .32 * smooth(1.2, 2.6, arr(a))[0]) * q.uniform(.86, 1.12)
            d = (.55 * math.sin(a), .62 * math.cos(a) + .10, -1)
            rows.append((flame(tuple(b), d, s, (.35 * math.sin(a), 1.0 if a < 1.7 else -.7, 0), .30, 8), .056 - .004 * ring, ['head', 'mane', 'mane', 'mane'] if ring else 'mane'))
    locks(h, rows, 'mane', .014, .40)
    # Beard: along the jaw and under the chin.
    rows = []
    for i in range(9):
        t = i / 8
        b = H(.020 + .080 * (1 - (1 - t) ** 2), -.130 + .030 * t, .335 - .36 * t)
        rows.append((flame(tuple(b), (.18 + .30 * t, -.95 + .35 * t, -.55 - .6 * t), q.uniform(.17, .25) * (1.15 - .3 * t), (0, -.3, -1), .22), .023, 'beard' if t < .6 else 'jaw'))
    locks(h, rows, 'mane', .006, .5)
    # Two long whiskers that float beside it.
    h.add(Chain([H(.066, .012, .345), H(.140, .052, .372), H(.225, .090, .300), H(.315, .070, .110), H(.390, .000, -.130), H(.440, -.050, -.400), H(.470, -.010, -.640), H(.520, .060, -.820)], [.0185, .0165, .0150, .0130, .0110, .0085, .0060, .0010], n=40), ['head', 'b0L', 'b0L', 'b1L', 'b1L', 'b2L', 'b2L', 'b2L'], 'brow', .006)
    finish('dragon', OUT, boned(J, up), [c, h], look=lambda p: 1.25 if p[2] > 1.95 else 1)


# The Vermilion Bird. -------------------------------------------------------------------------------------------
def phoenix():
    J = dict(root=(0, 1.00, -.16), chest=(0, 1.03, .12), n1=(0, 1.10, .38), n2=(0, 1.26, .58), head=(0, 1.42, .76), jaw=(0, 1.405, .80), tail=(0, 1.00, -.50),
             w1L=(.130, 1.10, .14), w2L=(.55, 1.18, -.02), w3L=(1.02, 1.21, .16), legL=(.075, .88, -.22), shinL=(.092, .76, -.42), footL=(.098, .60, -.62), pl0=(0, 1.0, -.62), pl1=(0, .97, -1.35), pl2=(0, .92, -2.15))
    n4 = lambda c: fbm(c.p * 4, 3, 2)
    CRIMSON, SCARLET, AMBER, GOLD, WHITE = (rgb(x) for x in ('#5c0710', '#d2200f', '#ff7a18', '#ffcf4a', '#fff4c8'))
    def fire(c, a, b, d):
        """Dark at the quill, then red, then gold at the very end."""
        v = c.v + .10 * (n4(c) - .5)
        return mix(mix(mix(CRIMSON, SCARLET, smooth(a * .2, a, v)), AMBER, smooth(a, b, v)), GOLD, smooth(b, d, v))
    edge = lambda c: np.abs(c.u - .5) * 2
    vane('primary', lambda c: mix(fire(c, .30, .62, .94), GOLD, smooth(.62, .95, edge(c)) * smooth(.2, .5, c.v) * .55), lambda c, x: np.clip(x * .7 + .55 * smooth(.62, .96, c.v) + .30 * smooth(.70, 1., edge(c)) * smooth(.25, .6, c.v), 0, 1))
    vane('secondary', lambda c: mix(mix(CRIMSON, SCARLET, smooth(.1, .5, c.v)), AMBER, smooth(.60, .92, c.v)), lambda c, x: np.clip(x * smooth(.3, .8, c.v) * .5 + .35 * smooth(.80, .97, c.v), 0, 1))
    vane('covert', lambda c: mix(mix(rgb('#3d0410'), rgb('#b3140f'), smooth(.05, .55, c.v)), GOLD, smooth(.74, .93, c.v) * .95), lambda c, x: .20 * smooth(.78, .97, c.v))
    vane('small', lambda c: mix(mix(rgb('#0b3a44'), rgb('#118c86'), smooth(.05, .5, c.v)), GOLD, smooth(.70, .92, c.v)), lambda c, x: .22 * smooth(.76, .97, c.v))
    def eyed(c):
        """The end of a train feather: gold, a ring of jade, a heart of deep blue."""
        d = np.hypot((c.v - .905) / .070, (c.u - .5) / .36)
        col = mix(fire(c, .30, .66, .86), GOLD, smooth(1.32, 1.05, d))
        col = mix(col, rgb('#0fae96'), smooth(.96, .80, d))
        col = mix(col, rgb('#152a78'), smooth(.56, .42, d))
        return mix(col, WHITE, smooth(.20, .10, d))
    vane('plume', eyed, lambda c, x: np.clip(x * .55 + .45 * smooth(.45, .8, c.v) * (1 - .5 * smooth(1.0, .8, np.hypot((c.v - .905) / .070, (c.u - .5) / .36))) + .35 * smooth(.75, 1., edge(c)) * smooth(.3, .6, c.v), 0, 1))
    vane('wisp', lambda c: fire(c, .12, .40, .75), lambda c, x: np.clip(.25 + .75 * smooth(.2, .9, c.v), 0, 1))
    lies = lambda p: [((0, -.35, -1), 1)]
    @paint('down', relief=lambda c, p: .0022 * combed(p, lies(p), 90, .12, 3) + .0008 * combed(p, lies(p), 260, .06))
    def down(c):
        p = c.p
        n, s = fbm(p * 7, 3, 2), combed(p, lies(p), 150, .08)
        col = mix(rgb('#7a0c10'), rgb('#dc2c10'), smooth(.28, .68, n))
        head = smooth(1.34, 1.42, p[:, 1])
        col = mix(col, rgb('#ff9a24'), head * .85)
        col = mix(col, WHITE, head * smooth(.052, .040, np.linalg.norm((p - arr(.040, 1.440, .815)) * arr(.6, 1.2, 1), axis=1)) * .8)
        return mix(col * (.62 + .60 * s)[:, None], col * .3, smooth(.0, -.4, c.bent) * .6), .6, 0, head * s * .12
    rim = lambda c: np.maximum(smooth(.62, .92, edge(c)) * smooth(.25, .5, c.v), smooth(.80, .95, c.v))
    vane('hackle', lambda c: mix(mix(rgb('#a81409'), rgb('#ff7d18'), smooth(.10, .75, c.v)), GOLD, rim(c)), lambda c, x: rim(c) * .30 + x * .12)
    vane('mantle', lambda c: mix(mix(rgb('#4a0610'), rgb('#c81a0e'), smooth(.10, .75, c.v)), rgb('#ffb63a'), rim(c) * .9), lambda c, x: rim(c) * .16)
    paint('bill', relief=horn_relief)(horny('#8a5a14', '#e8b23c', '#fff0b8'))
    paint('shank', relief=lambda c, p: .0016 * smooth(.0, .3, np.abs((c.t * 26) % 1 - .5)))(lambda c: (mix(rgb('#8c5a18'), rgb('#f1c04e'), smooth(.0, .5, c.bent) * .6 + .4 * fbm(c.p * 40, 2, 3)), .35, .3, 0))
    paint('claw', relief=horn_relief)(horny('#4a2a10', '#2a1710', '#120a08'))
    eye('eye', '#fff0a0', '#ff8a10', (.90, .08, .42), 1., (1, 1), .93)
    c = Clay('body', (0, .28, -1.0), (1.42, 1.66, 1.12), .0056, faces=6200, room=1.1)
    H = Head(c, (0, 1.430, .800), .12, 1.18)
    run = lambda pts, r, b, k=.02, kd='down', flat=1., side=(0, 0, 1): c.add(Chain(pts, r, flat, side), b, kd, k)
    run([(0, 1.06, .34), (0, 1.00, .16), (0, .975, -.08), (0, .985, -.32), (0, 1.00, -.54)], (.110, .182, .186, .135, .055), ['chest', 'chest', 'root', 'root', 'tail'], .04)
    run([(.052, .97, .27), (.070, .91, .08), (.048, .88, -.14)], (.092, .098, .074), ['chest', 'chest', 'root'], .04)
    run([(0, 1.055, .30), (0, 1.105, .43), (0, 1.20, .535), (0, 1.305, .610), (0, 1.385, .685), (0, 1.425, .775)], (.104, .080, .062, .053, .048, .050), ['chest', 'n1', 'n1', 'n2', 'n2', 'head'], .04)
    # A small proud head with a hooked bill.
    H.egg((0, .006, -.008), (.046, .046, .064), k=.016, kind='down')
    H.run([(0, .010, .036), (0, .010, .090), (0, -.004, .136), (0, -.036, .152)], (.0260, .0210, .0130, .0012), k=.008, kind='bill')
    H.run([(0, -.016, .034), (0, -.020, .078), (0, -.022, .112)], (.0165, .0125, .0016), 'jaw', .003, 'bill')
    H.cut((.0440, .0130, .018), (.0100, .0135, .0160), k=.006)
    H.egg((.0345, .0125, .017), (.0150,) * 3, k=0, kind='eye')
    H.run([(.0240, .0280, .042), (.0420, .0310, .020), (.0490, .0340, -.018), (.0450, .0480, -.054)], (.0040, .0066, .0050, .0008), k=.004, kind='bill')
    # Legs drawn up under it, with the feet of an eagle.
    run([(.070, .90, -.18), (.086, .82, -.32), (.092, .76, -.42)], (.085, .064, .032), ['root', 'legL', 'legL', 'shinL'], .03)
    run([(.092, .762, -.415), (.096, .68, -.52), (.098, .60, -.62)], (.0215, .0165, .0180), ['legL', 'shinL', 'shinL', 'footL'], .008, 'shank')
    talon(c, (.098, .588, -.635), (0, -.72, -.55), (0, .5, -.8), 'footL', .46, 'shank')
    # Wings.
    sh, el, wr, tip = arr(*J['w1L']), arr(*J['w2L']), arr(*J['w3L']), arr(1.36, 1.21, .06)
    run([tuple(sh + arr(-.05, -.03, 0)), tuple((sh + el) / 2 + arr(0, .012, .035)), tuple(el + arr(0, .004, .02))], (.100, .074, .056), ['chest', 'w1L', 'w1L', 'w2L'], .04, flat=.62, side=(0, 1, 0))
    run([tuple(el + arr(0, .004, .02)), tuple((el + wr) / 2 + arr(0, .012, .02)), tuple(wr)], (.056, .054, .042), ['w1L', 'w2L', 'w2L', 'w3L'], .02, flat=.55, side=(0, 1, 0))
    run([tuple(wr), tuple((wr + tip) / 2 + arr(0, .008, .012)), tuple(tip)], (.042, .032, .007), 'w3L', .012, flat=.5, side=(0, 1, 0))
    parts = [c]
    feather = plumage(parts)
    blade = lambda v: np.minimum(1, .40 + v * 2.2) * np.sqrt(np.clip(1 - np.clip((v - .45) / .55, 0, 1) ** 1.7, .0002, 1))
    for i in range(12):
        t = i / 11
        a = lerp(1.60, -.10, t ** .85)
        long = lerp(.80, 1.42, math.sin(min(1, t * 1.15) * 1.62) ** .9)
        feather(lerp(wr, tip, t) + arr(0, -.006 - .0024 * i, -.012), (math.cos(a), .02 + .05 * t, -math.sin(a)), long, .062, {'w3L': 1}, 'primary', .06, sweep=(0, .05 + .10 * t, -.22 * t - .04), shape=blade, nv=8, room=.62)
    for i in range(14):
        t = (i + .5) / 14
        on = lerp(wr, el, t * 1.75) if t * 1.75 < 1 else lerp(el, sh, (t * 1.75 - 1) / .75)
        s = float(smooth(.38, .72, arr(t))[0])
        a, k = lerp(1.60, 1.46, t), max(0, .35 - t * 2)
        feather(on + arr(0, -.004 + .0016 * i, -.02), (math.cos(a) * (1 - t * .8), .0, -math.sin(a)), lerp(.80, .60, t), .070, {'w3L': k + 1e-4, 'w2L': (1 - s) * (1 - k), 'w1L': s * (1 - k) + 1e-4}, 'secondary', .08, tip=.34, nv=6)
    for row, (long, wide, dy, dz, kind) in enumerate(((.46, .056, .017, -.004, 'covert'), (.29, .050, .033, .012, 'covert'), (.165, .042, .046, .028, 'small'))):
        for i in range(16):
            t = i / 15
            u = t * 2.3
            on, w = (lerp(tip, wr, u / .55), {'w3L': 1}) if u < .55 else (lerp(wr, el, (u - .55) / .85), {'w2L': 1}) if u < 1.4 else (lerp(el, sh, (u - 1.4) / .9), {'w1L': 1})
            a = float(np.interp(u, (0, .55, 1.0, 2.3), (.45, 1.28, 1.58, 1.56)))
            k = float(np.interp(t, (0, .2, 1), (.80, 1.05, .95)))
            feather(on + arr(0, dy, dz), (math.cos(a), .02, -math.sin(a)), long * k, wide, w, kind, .14, tip=.42, nv=4, room=.42)
        for i in range(10):
            t = (i + .5) / 10
            if row:
                break
            on, w = (lerp(wr, el, t * 1.8), 'w2L') if t * 1.8 < 1 else (lerp(el, sh, (t * 1.8 - 1) / .8), 'w1L')
            feather(on + arr(0, -.032, -.01), (0, -.03, -1), .44, .060, {w: 1}, 'covert', -.02, (0, -1, 0), tip=.40, nv=4, room=.34)
    # Small feathers that overlap like tiles, from the crown down the neck and over the back and the breast.
    way = [((0, 1.405, .745), 'head'), ((0, 1.350, .655), 'n2'), ((0, 1.270, .590), 'n2'), ((0, 1.185, .525), 'n1'), ((0, 1.110, .435), 'n1'), ((0, 1.055, .310), 'chest'), ((0, 1.010, .160), 'chest'), ((0, .985, .00), 'root'), ((0, .980, -.16), 'root'), ((0, .990, -.32), 'root')]
    at = np.array([w[0] for w in way])
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(at, axis=0), axis=1))])
    s, i = far[-1] - .02, 0
    axis = lambda s: arr(*(np.interp(s, far, at[:, j]) for j in range(3)))
    while s > .0:
        o = axis(s)
        d = unit(axis(min(s + .03, far[-1])) - axis(max(s - .03, 0)))
        l = float(np.interp(s, (0, .25, .55, .8, 1.3), (.058, .092, .150, .185, .200)))
        up_ = unit(arr(0, 1, 0) - d * d[1]) if abs(d[1]) < .95 else arr(0, 0, 1)
        n_ = 6 if s < .45 else 7
        for j in range(n_):
            a = (j + (.5 if i % 2 else .0)) / (n_ - .5) * math.pi
            r = unit(up_ * math.cos(a) + arr(1, 0, 0) * math.sin(a))
            p = land(c, tuple(o), tuple(r), .34)
            k = int(np.argmin(np.linalg.norm(at - p * arr(0, 1, 1), axis=1)))
            # It lies along the skin and only its tip stands off a little.
            e = land(c, tuple(axis(min(s + l * .8, far[-1]))), tuple(r), .34) + r * (.010 + .06 * l)
            if s + l * .8 > far[-1]:
                e = e + d * (s + l * .8 - far[-1])
            feather(tuple(p - r * .001), tuple(e - p), l, l * .36, {way[k][1]: 1}, 'hackle' if s < .52 else 'mantle', -.02, tuple(r), twin=p[0] > .012, tip=.5, nv=3, room=.42)
        s -= l * .52
        i += 1
    # A fan at the root of the tail, then the train: five long feathers with eyes at their ends, and wisps of flame between them.
    for i in range(6):
        a = i * .19
        feather((.012 + .014 * i, 1.016 - .004 * i, -.46), (math.sin(a), .03 - .02 * i, -math.cos(a)), .74 - .05 * i, .062, {'tail': 1}, 'primary', .06, shape=blade, nv=6, room=.55)
    peacock = lambda v: np.interp(v, (0, .12, .35, .78, .84, .905, .955, 1), (.35, .52, .40, .44, .82, 1.45, 1.10, .02))
    for x, l, y, d in ((.0, 2.95, 1.040, 0), (.038, 2.62, 1.034, .06), (.080, 2.25, 1.022, .13)):
        feather((x, y, -.44), (d, .05, -1), l, .090, trailing, 'plume', .05, twin=x > 0, shape=peacock, nv=40, room=.85, sweep=(x * 2.2, 0, 0))
    ribbon = lambda v: np.interp(v, (0, .2, .7, 1), (.5, 1, .8, .02))
    for x, l, y, d in ((.018, 2.35, 1.010, .10), (.060, 1.95, 1.004, .20), (.100, 1.55, .998, .32)):
        feather((x, y, -.46), (d, -.06, -1), l, .024, trailing, 'wisp', .12, (.35, 1, 0), shape=ribbon, nv=18, room=.7, sweep=(x * 3, 0, 0))
    # The crest: gold plumes that stand up and curl back.
    fan = lambda v: np.interp(v, (0, .55, .72, .86, .95, 1), (.35, .30, .75, 1.2, .9, .02))
    for i, (x, l) in enumerate(((0, .36), (.010, .32), (.018, .27))):
        b = H(x, .046 - .004 * i, .012 - .026 * i)
        feather(tuple(b), (.16 * i, .95 - .10 * i, -.70), l, .026, {'head': 1}, 'plume', .30, (0, .6, 1), twin=i > 0, shape=fan, nv=20, room=.8)
    for i in range(4):
        b = H(.030 + .004 * i, .020 - .014 * i, -.036)
        feather(tuple(b), (.42, .24 - .22 * i, -1), .22 - .02 * i, .014, {'head': 1}, 'wisp', -.10, (.3, 1, .2), shape=ribbon, nv=8, room=.7)
    finish('phoenix', OUT, boned(J, CRANE_UP), parts, look=lambda p: 1.9 if p[2] > .68 and p[1] > 1.3 else 1.)


# The Qilin. -----------------------------------------------------------------------------------------------------
def qilin():
    J = dict(root=(0, 1.31, -.42), chest=(0, 1.33, .26), neck=(0, 1.44, .54), head=(0, 1.88, .84), jaw=(0, 1.82, .92), earL=(.125, 1.99, .76),
             uFL=(.155, 1.20, .38), lFL=(.170, .82, .28), pFL=(.160, .24, .325), uBL=(.145, 1.22, -.60), lBL=(.180, .90, -.43), pBL=(.170, .60, -.76), t0=(0, 1.40, -.82), t1=(0, 1.52, -1.10), t2=(0, 1.48, -1.44))
    Y = 1.30
    leg = lambda p: smooth(1.02, .84, p[:, 1])
    neck = lambda p: smooth(1.46, 1.62, p[:, 1] + .25 * (p[:, 2] - .5)) * smooth(.30, .44, p[:, 2])
    def lattice(p):
        """Rows of scales run round the trunk, and up the neck as it rises."""
        z = p[:, 2]
        t = smooth(.25, .60, z) * smooth(1.30, 1.60, p[:, 1])
        a = np.arctan2(p[:, 0], (p[:, 1] - Y) * (1 - t) + ((p[:, 1] - 1.62) * .56 - (z - .70) * .83) * t) / TAU
        v = (-z * (1 - t) - (p[:, 1] * .80 + z * .56 - 1.18) * t) / .056
        u = a * 30
        q1, q2 = (u + v) % 1, (u - v) % 1
        edge = np.minimum(np.minimum(q1, 1 - q1), np.minimum(q2, 1 - q2))
        return a, v, edge, (q1 + 1 - q2) * .5
    def scaly(c, p):
        a, v, edge, along = lattice(p)
        s, t = cells(p * 21, 3)
        w = (v * .55) % 1
        belly = smooth(.375, .395, np.abs(a))
        body = (.0095 * smooth(.0, .20, edge) - .0040 * along) * (1 - belly) + belly * .0095 * smooth(.0, .22, w) * (1 - .4 * w)
        return body * (1 - leg(p)) + leg(p) * .0060 * smooth(.02, .28, t - s) + .0009 * fbm(p * 50, 2, 3)
    @paint('scale', relief=scaly)
    def scale(c):
        p = c.p
        a, v, edge, along = lattice(p)
        s, t = cells(p * 21, 3)
        n, m = fbm(p * 3, 3, 1), fbm(p * 24, 3, 6)
        l = leg(p)
        back = smooth(.30, .04, np.abs(a) + .10 * (n - .5))
        col = mix(rgb('#f2cf7c'), rgb('#c07a1c'), back * .85)
        col = mix(col, rgb('#fff3c4'), smooth(.45, .95, along) * smooth(.02, .20, edge) * .60)
        col = mix(col, rgb('#1f8f86'), smooth(.12, .03, edge) * .80 * smooth(.42, .60, fbm(p * 1.9, 2, 9)))
        col = mix(col, col * .22, smooth(.07, .0, edge) * .85)
        limb = mix(mix(rgb('#d9a040'), rgb('#f7e0a0'), n), rgb('#2aa294'), smooth(.55, .20, p[:, 1]) * .65)
        limb = mix(limb, limb * .28, smooth(.12, .0, t - s) * .8)
        w = (v * .55) % 1
        under = mix(mix(rgb('#c9a468'), rgb('#fff8e2'), smooth(.05, .55, w)), rgb('#6b4a22'), smooth(.12, .0, w) * .7)
        belly = smooth(.370, .392, np.abs(a)) * (1 - l)
        col = mix(mix(col, limb, l), under, belly) * (.80 + .40 * m)[:, None]
        # Clouds of light drift under the scales.
        g = smooth(.60, .74, fbm(p * arr(3, 3, 1.6), 3, 44)) * smooth(.03, .18, edge) * (1 - l) * (1 - belly)
        return mix(col, rgb('#fff0b0'), g * .5), .30 + .14 * m, .30 * (1 - belly), np.clip(g * .22, 0, 1)
    def plated(c, p):
        a, b = cells(p * 24, 3)
        return .0062 * smooth(.02, .26, b - a) + .0012 * fbm(p * 60, 3, 2)
    @paint('hide', relief=plated)
    def hide(c):
        p = c.p
        a, b = cells(p * 24, 3)
        n, m = fbm(p * 6, 3, 1), fbm(p * 40, 3, 6)
        col = mix(rgb('#c98a2a'), rgb('#f6d98c'), smooth(.30, .66, n))
        col = mix(col, rgb('#fff6d4'), smooth(.08, .5, c.bent) * .6)
        col = mix(col, rgb('#1f8f86'), smooth(.0, -.35, c.bent) * .7)
        col = mix(col, col * .30, smooth(.10, .0, b - a) * .7)
        return col * (.80 + .40 * m)[:, None], .30 + .12 * m, .28, 0
    paint('lip', relief=lambda c, p: .0010 * fbm(p * 60, 3, 2))(lambda c: (mix(rgb('#8e2f1c'), rgb('#e8825a'), smooth(-.1, .45, c.bent)), .35, 0, 0))
    paint('brow', relief=horn_relief)(horny('#0f6f68', '#36c2a8', '#e8fff2', .45))
    paint('horn', relief=lambda c, p: horn_relief(c, p) * 1.4)(horny('#1c7a70', '#5fd8bf', '#f2fff6', .75))
    paint('hoof', relief=horn_relief)(horny('#0f4f4a', '#1f8f82', '#7fe6cf'))
    paint('claw', relief=horn_relief)(horny('#0f4f4a', '#1f8f82', '#7fe6cf'))
    @paint('mane', relief=hairs)
    def fire(c):
        """Hair like flame: deep red where it grows, white gold where it ends."""
        s = strands(c, c.p, 200, .02)
        t = np.clip(c.t + .16 * (s - .5), 0, 1)
        col = mix(mix(mix(rgb('#7a1420'), rgb('#e8502a'), smooth(.0, .30, t)), rgb('#ffb443'), smooth(.28, .62, t)), rgb('#fff3c0'), smooth(.60, .95, t))
        return mix(col * (.68 + .55 * s)[:, None], col * .3, smooth(.0, -.4, c.bent) * .55), .5, 0, np.clip(.10 + .55 * smooth(.35, .95, t), 0, 1)
    AIRY.update(mane=.6)
    eye('eye', '#7dffe0', '#12806c', (.76, .14, .63), .85, (.62, 1.05), .94)
    q = random.Random(11)
    c = Clay('body', (0, 0, -1.10), (.40, 1.92, 1.02), .0064, faces=9500, room=1.)
    egg = lambda p, r, b, k=.03, t=(0, 0, 0), kd='scale': c.add(Egg(p, r, t), b, kd, k)
    run = lambda pts, r, b, k=.014, kd='scale', flat=1., side=(0, 0, 1): c.add(Chain(pts, r, flat, side), b, kd, k)
    run([(0, 1.30, .46), (0, 1.24, .22), (0, 1.25, -.12), (0, 1.29, -.44), (0, 1.30, -.68)], (.205, .272, .246, .230, .165), ['chest', 'chest', 'root', 'root', 'root'], .06, flat=.86, side=(1, 0, 0))
    run([(0, 1.30, .34), (0, 1.46, .55), (0, 1.66, .70), (0, 1.86, .82)], (.215, .172, .138, .122), ['chest', 'neck', 'neck', 'head'], .05, flat=.88, side=(1, 0, 0))
    egg((.105, 1.21, .34), (.078, .205, .140), 'chest', .035, (.28, 0, 0))
    run([(.118, 1.34, .25), (.150, 1.06, .355), (.168, .90, .30)], (.066, .084, .058), ['chest', 'uFL', 'uFL'], .025)
    run([(.130, 1.18, .38), (.168, .83, .285)], (.074, .056), ['uFL', 'uFL', 'lFL'], .025)
    run([(.170, .86, .29), (.171, .69, .31), (.167, .555, .320)], (.066, .057, .042), ['uFL', 'lFL', 'lFL'], .015)
    egg((.167, .535, .324), (.044, .054, .046), 'lFL', .012)
    run([(.167, .52, .320), (.162, .36, .318), (.160, .24, .325)], (.0385, .0330, .0360), 'lFL', .010)
    egg((.100, 1.26, -.56), (.105, .185, .185), 'root', .04)
    run([(.112, 1.25, -.57), (.165, 1.07, -.49), (.180, .91, -.43)], (.142, .114, .064), ['root', 'uBL', 'uBL', 'lBL'], .028)
    run([(.118, 1.18, -.68), (.174, 1.00, -.65), (.180, .82, -.60)], (.082, .074, .036), ['root', 'uBL', 'lBL'], .02)
    run([(.180, .93, -.43), (.184, .80, -.555), (.174, .67, -.70), (.170, .60, -.76)], (.074, .068, .046, .044), ['uBL', 'lBL', 'lBL', 'lBL', 'pBL'], .018)
    run([(.172, .71, -.72), (.170, .605, -.795)], (.016, .024), ['lBL', 'pBL'], .010)
    run([(.170, .60, -.758), (.169, .42, -.735), (.168, .24, -.715)], (.0430, .0350, .0375), 'pBL', .010)
    cloven(c, .160, .355, .24, .325, 'pFL', 1.32, 'scale')
    cloven(c, .168, -.690, .24, -.715, 'pBL', 1.32, 'scale')
    # Small flames down the spine.
    spine = [land(c, (0, 1.28, .34 - i * .060), (0, 1, 0), .5) for i in range(19)]
    for i, b in enumerate(spine):
        l = (.20 - .004 * i) * (1 if i % 2 else .82)
        c.add(Chain([tuple(b - arr(0, .03, -.02)), tuple(b + arr(0, l * .34, .01)), tuple(b + arr(0, l * .72, -l * .30)), tuple(b + arr(0, l * .95, -l * .95))], [.050, .044, .026, .0015], .30, (1, 0, 0), n=12), 'chest' if b[2] > -.05 else 'root', 'mane', .008)
    # Flames that lick back from the shoulders and the hips, and round the hooves.
    rows = []
    for at, d0, b, n, l0 in (((.215, 1.32, .26), (.45, .55, -1), 'chest', 9, .34), ((.200, 1.22, -.52), (.42, .60, -1), 'root', 7, .27), ((.172, .78, .24), (.20, .25, -1), 'lFL', 6, .20), ((.180, .80, -.66), (.20, .40, -1), 'lBL', 6, .20),
                              ((.165, .235, .285), (.22, .55, -1), 'pFL', 8, .17), ((.170, .235, -.755), (.22, .55, -1), 'pBL', 8, .17)):
        for i in range(n):
            t = i / (n - 1) - .5
            o = arr(*at) + arr(-.02 * abs(t), -.20 * t * (l0 / .3), .03 * abs(t))
            d = unit(arr(*d0) + arr(.25 * q.uniform(-1, 1), -.9 * t, 0))
            rows.append((flame(tuple(o - d * .03), d, l0 * q.uniform(.75, 1.15) * (1 - .5 * abs(t)), (0, 1, 0), .30), .026 * (l0 / .27) ** .6, b))
    locks(c, rows, 'mane', .008, .42)
    # A tail that rises like a torch.
    run([(0, 1.36, -.74), (0, 1.43, -.92), (0, 1.52, -1.08)], (.070, .050, .040), ['root', 't0', 't1'], .03)
    e = Clay('tail', (0, 1.02, -2.02), (.42, 2.02, -.86), .0072, faces=2200, room=.9)
    rows = []
    for i in range(26):
        t = i / 25
        a = i * 2.399
        o = arr(0, 1.45, -.95) * (1 - t) + arr(0, 1.53, -1.22) * t
        d = unit(arr(.42 * abs(math.sin(a)), .55 * math.cos(a) + .28, -1))
        rows.append((flame(tuple(o + arr(.016 * abs(math.sin(a)), .016 * math.cos(a), 0)), d, q.uniform(.44, .64) * (1.1 - .3 * t), (0, 1, .25), .32, 7), .046, ['t1', 't1', 't2', 't2']))
    locks(e, rows, 'mane', .012, .42)
    h = Clay('head', (0, 1.20, -.36), (.66, 2.52, 1.50), .0056, faces=8500, room=1.5)
    H = Head(h, (0, 1.90, .92), .20, .98, 'hide')
    drake(H, .66, .55, .95)
    h.add(Chain([(0, 1.66, .70), (0, 1.78, .78), (0, 1.88, .86)], [.140, .132, .124]), ['neck', 'neck', 'head'], 'hide', .05)
    beam = [H(.050, .108, -.050), H(.080, .200, -.110), H(.140, .300, -.215), H(.180, .430, -.290), H(.160, .570, -.300)]
    h.add(Chain(beam, [.030, .028, .025, .017, .0014], n=26, ridges=(17, .09)), 'head', 'horn', .009)
    for a, b, d, r in (((.095, .226, -.138), (.150, .290, -.070), (.172, .375, -.045), .019), ((.150, .325, -.235), (.218, .372, -.215), (.255, .460, -.220), .017)):
        h.add(Chain([H(*a), H(*b), H(*d)], [r, r * .76, .0013], n=12, ridges=(6, .10)), 'head', 'horn', .007)
    f = unit(arr(.55, .15, .82))
    pts = [H(.112, .078, -.050), H(.190, .100, -.110), H(.255, .110, -.180)]
    h.add(Chain(pts, [.022, .036, .0018], .34, f), 'earL', 'hide', .010)
    h.cut(Chain([p + f * .012 for p in pts], [.011, .023, .0006], .4, f), .005)
    rows = []
    for ring in range(8):
        k = ring / 7
        o = arr(*H(0, .03, -.09)) * (1 - k) + arr(0, 1.40, .36) * k
        r0 = .110 + .035 * k
        n = 7 if ring < 4 else 6
        for i in range(n):
            a = (i + .5 * (ring % 2)) / (n - .5) * (2.5 - .7 * k) + .05
            b = o + arr(math.sin(a), math.cos(a) * .62, -math.cos(a) * .62) * r0
            l = (.58 - .12 * k) * (1 - .34 * float(smooth(1.1, 2.5, arr(a))[0])) * q.uniform(.80, 1.15)
            d = (.42 * math.sin(a), .55 * math.cos(a) - .42, -1)
            rows.append((flame(tuple(b), d, l, (.45 * math.sin(a), 1.0, -.25), .36, 9), .060, 'head' if ring < 3 else 'neck' if ring < 7 else 'chest'))
    # Short flames on the crown and the nape, where the long ones have not begun yet.
    for i in range(12):
        a, k = (i % 4) / 3.2 * 1.5 + .04, i // 4
        b = H(.100 * math.sin(a), .040 + .085 * math.cos(a), .010 - .055 * k)
        rows.append((flame(tuple(b), (.45 * math.sin(a), .80 * math.cos(a) + .15, -1), q.uniform(.24, .34), (.2 * math.sin(a), 1, 0), .24, 7), .042, 'head'))
    locks(h, rows, 'mane', .016, .36)
    rows = [(flame(tuple(H(.012 + .070 * (i / 7) ** .8, -.128 + .025 * i / 7, .235 - .032 * i)), (.15 + .3 * i / 7, -.95 + .3 * i / 7, -.55), q.uniform(.13, .20), (0, -.3, -1), .24), .018, 'jaw') for i in range(8)]
    locks(h, rows, 'mane', .005, .5)
    for i in range(2):
        h.add(Chain([H(.064, .010, .262), H(.130, .040 - .02 * i, .280), H(.200, .070 - .06 * i, .200), H(.260, .050 - .10 * i, .040), H(.300, .080 - .16 * i, -.120)][: 5], [.0125, .0110, .0090, .0060, .0010], n=24), 'head', 'mane', .005)
    finish('qilin', OUT, boned(J, UP), [c, e, h], look=lambda p: 1.2 if p[2] > .98 else 1)


# The Black Tortoise. ---------------------------------------------------------------------------------------------
def guardian():
    D = .20
    low = lambda p: (p[0], p[1] * .75 if p[1] < .8 else p[1] - D, p[2])
    J = dict(root=(0, .84, -.30), chest=(0, .86, .42),
             uFL=(.58, .80, .72), lFL=(.80, .50, .66), pFL=(.86, .20, .78), uBL=(.54, .78, -.76), lBL=(.80, .48, -.64), pBL=(.84, .22, -.82), t0=(0, .66, -1.16), t1=(0, .58, -1.36), t2=(0, .50, -1.54))
    J = {n: low(p) for n, p in J.items()}
    J.update(neck=(0, .66, .94), head=(0, 1.13, 1.40), jaw=(0, 1.07, 1.48), earL=(.13, 1.24, 1.32), sn0=(0, 1.60, -.40), sn1=(0, 1.86, -.56), sn2=(0, 2.16, -.40), sn3=(0, 2.30, -.08), snh=(0, 2.31, .14), snj=(0, 2.285, .20))
    up = {**UP, 'sn0': 'root', 'sn1': 'sn0', 'sn2': 'sn1', 'sn3': 'sn2', 'snh': 'sn3', 'snj': 'snh'}
    order = ['root', 'chest', 'neck', 'head', 'jaw', 'earL', 'uFL', 'lFL', 'pFL', 'uBL', 'lBL', 'pBL', 't0', 't1', 't2', 'sn0', 'sn1', 'sn2', 'sn3', 'snh', 'snj']
    shell = Carapace((0, .92 - D, -.08), (.95, .82, 1.20))
    shell.lo, shell.hi = shell.lo - .18, shell.hi + .18
    ICE, JADE, GILT = rgb('#8fe9ff'), rgb('#1d6b66'), rgb('#e3b752')
    @paint('shell', relief=lambda c, p: .0036 * fbm(p * 24, 4, 3))
    def plates(c):
        p = c.p
        x, y, k = shell.split(p)
        n, m = fbm(p * 5, 4, 1), fbm(p * 34, 3, 6)
        rings = .5 + .5 * np.sin(x * 90 + 2.5 * n)
        col = mix(rgb('#080d12'), rgb('#1c2c36'), smooth(.30, .70, n))
        col = mix(col, JADE, rings * smooth(.05, .3, x) * (.12 + .25 * m))
        col = mix(col, rgb('#6f98a0'), smooth(.08, .5, c.bent) * .55)
        # Gold is laid into the seams, and on every plate a ring of old signs glimmers.
        seam = smooth(.050, .015, y - x) * (p[:, 1] > .84 - D)
        col = mix(col, GILT * (.6 + .6 * m)[:, None], seam)
        q_ = (p - shell.c) / shell.s
        ring = smooth(.018, .006, np.abs(x - .155)) + smooth(.012, .004, np.abs(x - .105)) * (np.sin(np.arctan2(q_[:, 0] - shell.plates[k][:, 0], q_[:, 2] - shell.plates[k][:, 2]) * 8) > .1)
        g = np.clip(ring, 0, 1) * (k < 13)
        col = mix(col, ICE, g * .9)
        belly = smooth(.86, .80, p[:, 1] + D)
        col = mix(col, mix(rgb('#3c4a44'), rgb('#9fb3a0'), n), belly * .8)
        return col * (.74 + .5 * m)[:, None], .30 + .2 * m, .15 + .7 * seam, np.clip(g * .85 * (1 - belly), 0, 1)
    def bumps(c, p):
        a, b = cells(p * arr(20, 23, 20), 3)
        return .0085 * smooth(.02, .30, b - a) + .0014 * fbm(p * 60, 3, 2)
    def dark(c):
        p = c.p
        a, b = cells(p * arr(20, 23, 20), 3)
        n, m = fbm(p * 6, 3, 1), fbm(p * 45, 3, 6)
        col = mix(rgb('#0c1519'), rgb('#27444a'), smooth(.32, .68, n))
        col = mix(col, rgb('#7fb0ae'), smooth(.14, .5, b - a) * .35 + smooth(.05, .5, c.bent) * .42)
        col = mix(col, rgb('#b9b07a'), smooth(.3, .85, -c.n[:, 1]) * smooth(.45, .60, p[:, 1]) * .5)
        col = mix(col, rgb('#04080a'), smooth(.12, .0, b - a) * .8)
        g = smooth(.09, .0, b - a) * smooth(.60, .74, fbm(p * 3.0, 3, 14))
        return mix(col * (.76 + .45 * m)[:, None], ICE, g * .8), .42 + .12 * m, .05, np.clip(g * .5, 0, 1)
    paint('skin', relief=bumps)(dark)
    paint('hide', relief=bumps)(dark)
    paint('lip', relief=lambda c, p: .0012 * fbm(p * 60, 3, 2))(lambda c: (mix(rgb('#4c4a34'), rgb('#cdbd86'), smooth(-.1, .45, c.bent)), .36, .1, 0))
    paint('brow', relief=horn_relief)(horny('#16343a', '#5f8f92', '#e4f7f2', .30))
    paint('horn', relief=lambda c, p: horn_relief(c, p) * 1.5)(horny('#20292c', '#7d8f8c', '#f0f6ee', .25))
    paint('claw', relief=horn_relief)(horny('#2a3436', '#8d9a92', '#e8ecd8'))
    paint('mane', relief=hairs)(mane('#3f5a5c', '#c4d6d2', '#ffffff'))
    AIRY.update(mane=.55)
    eye('eye', '#8ff4ff', '#1b7fa0', (.76, .12, .63), .95, (.45, 1.2), .93)
    q = random.Random(5)
    c = Clay('body', (0, 0, -1.72), (1.24, 1.92, 1.42), .0092, faces=9500)
    run = lambda pts, r, b, k=.03, kd='skin', flat=1., side=(0, 0, 1): c.add(Chain(pts, r, flat, side), b, kd, k)
    c.add(Egg(low((0, .80, -.08)), (.80, .24, 1.04)), 'root', 'skin', .05)
    pillars(c, low)
    for i in range(9):
        t = i / 8
        p = np.array([np.interp(t, (0, .5, 1), v) for v in ((.76, .84, .88), (.66, .44, .20), (.80, .83, .92))])
        s = 1.15 - .45 * t
        P = lambda *d: low(tuple(p + arr(*d)))
        run([P((i % 3 - 1) * .075, 0, -.02), P((i % 3 - 1) * .085, .010, .045 * s), P((i % 3 - 1) * .09, .055 * s, .085 * s)], (.050 * s, .036 * s, .002), 'uFL' if t < .3 else 'lFL', .012, 'brow')
    run([(0, .60, .70), (0, .66, .96), (0, .82, 1.18), (0, 1.00, 1.32)], (.260, .235, .200, .170), ['root', 'neck', 'neck', 'neck'], .05)
    for i in range(7):
        t = i / 6
        z, y = .98 + .30 * t, .50 + .36 * t * t + .06 * t
        run([(-.19, y + .16, z - .06), (-.12, y + .05, z + .02), (0, y, z + .055), (.12, y + .05, z + .02), (.19, y + .16, z - .06)], (.012, .022, .026, .022, .012), 'neck', .018, 'lip')
    run([(0, .56, -1.02), (0, .48, -1.20), (0, .41, -1.40), (0, .36, -1.62)], (.150, .105, .066, .012), ['root', 't0', 't1', 't2', 't2'], .04)
    for i in range(8):
        a = i * 2.4
        z = -1.42 - .02 * i
        locks(c, [(flame((abs(.03 * math.cos(a)), .40 + .03 * math.sin(a), z), (.3 * abs(math.cos(a)), .35 * math.sin(a) + .25, -1), q.uniform(.24, .34), (0, 1, 0), .28), .032, 't2')], 'mane', .010, .45)
    c.add(shell, 'root', 'shell', .020)
    # Low crowns of horn on the plates that the snake leaves bare.
    for i, p in enumerate(shell.plates[:13]):
        if p[0] < -.01:
            continue
        at = land(c, tuple(shell.c), p * shell.s, 1.6)
        n = unit(p / shell.s)
        s = (.9, .9, .7, .8, .8, .7, .7, .85, .85, .85, .85, .7, .7)[i]
        c.add(Chain([at - n * .07, at + n * .022 * s, at + n * .060 * s], [.150 * s, .085 * s, .010], n=8), 'root', 'shell', .070)
    # An old, wise head on a long neck, horned and bearded.
    h = Clay('head', (0, .50, .84), (.62, 1.78, 2.02), .0062, faces=6800, room=1.45)
    H = Head(h, (0, 1.17, 1.48), .16, 1.12, 'hide')
    drake(H, .60, .55, 1.05)
    h.add(Chain([(0, .94, 1.26), (0, 1.06, 1.36), (0, 1.15, 1.44)], [.178, .160, .140]), ['neck', 'neck', 'head'], 'hide', .05)
    h.add(Chain([H(.060, .110, -.040), H(.090, .175, -.110), H(.140, .215, -.230), H(.175, .290, -.340), H(.165, .370, -.390)], [.036, .033, .027, .017, .0014], n=24, ridges=(14, .12)), 'head', 'horn', .010)
    h.add(Chain([H(.112, .200, -.165), H(.170, .235, -.150), H(.205, .295, -.165)], [.019, .014, .0012], n=10, ridges=(5, .10)), 'head', 'horn', .007)
    f = unit(arr(.55, .15, .82))
    h.add(Chain([H(.112, .060, -.050), H(.180, .070, -.120), H(.235, .060, -.200)], [.024, .034, .0018], .36, f), 'earL', 'hide', .010)
    rows = []
    for ring in range(3):
        for i in range(8):
            a = (i + .5 * (ring % 2)) / 7.5 * 2.5 + .05
            b = H(.122 * math.sin(a), .025 + .115 * math.cos(a), -.085 - .06 * ring)
            rows.append((flame(tuple(b), (.5 * math.sin(a), .45 * math.cos(a) - .10, -1), (.24 + .05 * ring) * q.uniform(.85, 1.12), (.3 * math.sin(a), .7 if a < 1.6 else -.6, 0), .28, 7), .036, 'head' if ring < 2 else 'neck'))
    for i in range(10):
        t = i / 9
        rows.append((flame(tuple(H(.012 + .080 * t ** .8, -.128 + .025 * t, .215 - .25 * t)), (.12 + .28 * t, -1, -.35 - .4 * t), q.uniform(.24, .36) * (1.1 - .45 * t), (0, 0, -1), .22, 7), .024, 'jaw'))
    locks(h, rows, 'mane', .008, .5)
    for s_ in (0, 1):
        h.add(Chain([H(.066, .010, .240), H(.140, .030, .260 - .03 * s_), H(.200, -.040 - .05 * s_, .210), H(.225, -.170 - .06 * s_, .150), H(.215, -.310 - .05 * s_, .150)], [.0130, .0115, .0095, .0065, .0010], n=24), 'head', 'mane', .005)
    # The snake of white jade. It lies once and a half round the shell, then rises over it and looks where the tortoise looks.
    s = Clay('snake', (-1.30, .55, -1.52), (1.30, 2.62, 1.42), .0092, twin=False, faces=5600, room=1.15)
    path, rad = [], []
    turn = 25
    for i in range(turn):
        t = i / (turn - 1)
        a = 2.9 + t * TAU * 1.36
        y = .80 + .50 * t ** 1.25
        d = arr(math.sin(a), 0, math.cos(a))
        r = float(np.interp(t, (0, .12, .5, 1), (.012, .050, .092, .108)))
        p = land(c, (0, y, -.08), tuple(d), 1.7)
        path.append(p + d * r * .55 + arr(0, r * .5, 0))
        rad.append(r)
    end = path[-1]
    path += [arr(end[0] * .40, 1.50, -.46), arr(0, 1.62, -.47), arr(0, 1.86, -.56), arr(0, 2.08, -.47), arr(0, 2.22, -.26), arr(0, 2.29, -.06), arr(0, 2.31, .14)]
    rad += [.110, .108, .100, .090, .080, .072, .070]
    names = ['root'] * (turn + 1) + ['sn0', 'sn1', 'sn2', 'sn2', 'sn3', 'snh']
    # How far along the body a place is, and how far round it.
    line = Chain([tuple(p) for p in path], rad, n=150)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line.p, axis=0), axis=1))])
    def round_(p):
        best, k = np.full(len(p), 9., np.float32), np.zeros(len(p), int)
        for i in range(0, len(line.p)):
            e = ((p - line.p[i]) ** 2).sum(1)
            k = np.where(e < best, i, k)
            best = np.minimum(e, best)
        w = unit(line.p[np.minimum(k + 1, len(L) - 1)] - line.p[np.maximum(k - 1, 0)])
        o = p - line.p[k]
        along = L[k] + (o * w).sum(1)
        side = unit(np.cross(np.broadcast_to(arr(0, 1, 0), w.shape), w))
        over = np.cross(w, side)
        return along, np.arctan2((o * side).sum(1), (o * over).sum(1)) / TAU
    def lattice(p):
        l, a = round_(p)
        u, v = a * 20, l / .042
        q1, q2 = (u + v) % 1, (u - v) % 1
        return a, v, np.minimum(np.minimum(q1, 1 - q1), np.minimum(q2, 1 - q2)), (q1 + 1 - q2) * .5
    @paint('snake', relief=lambda c, p: (lambda a, v, e, l: .0062 * smooth(.0, .20, e) - .0026 * l)(*lattice(p)))
    def snake(c):
        a, v, e, l = lattice(c.p)
        n, m = fbm(c.p * 5, 3, 1), fbm(c.p * 30, 3, 6)
        col = mix(rgb('#a9d8c6'), rgb('#f3fff8'), smooth(.25, .7, n))
        d = np.abs(((v / 8) % 1) - .5) * 2 + np.abs(a) * 4.6
        col = mix(col, rgb('#1c7f6c'), smooth(.86, .72, d) * .85)
        col = mix(col, GILT, smooth(.09, .03, np.abs(d - .90)) * .9)
        col = mix(col, col * .32, smooth(.10, .0, e) * .8)
        return col * (.82 + .36 * m)[:, None], .24 + .1 * m, .08, 0
    paint('crest', relief=lambda c, p: .0024 * strands(c, p, 80, .02))(lambda c: (mix(rgb('#1c7f6c'), rgb('#ffd98a'), smooth(.3, .95, c.t)) * (.65 + .5 * strands(c, c.p, 90, .02))[:, None], .4, 0, smooth(.6, 1, c.t) * .35))
    eye('eyes', '#ffd23a', '#c25a08', (.80, .20, .57), .95, (.30, 1.3), .94)
    bones_ = []
    for i, (p, r) in enumerate(zip(path[:-1], rad)):
        s.add(Chain([tuple(p), tuple(path[i + 1])], [r, rad[i + 1]], n=2) if i < turn else Chain([tuple(p), tuple(path[i + 1])], [r, rad[i + 1]], n=3), [names[i], names[i], names[i + 1]] if names[i] != names[i + 1] else names[i], 'snake', .03 if i < turn - 1 else .05)
    for x in (1, -1):
        N = Head(s, (0, 2.325, .20), .10, 1.02, 'snake')
        side = lambda pts: [(p_[0] * x, p_[1], p_[2]) for p_ in pts]
        if x > 0:
            N.egg((0, .014, -.005), (.092, .058, .110), 'snh', .04)
            N.run([(0, .018, .05), (0, .008, .14), (0, -.002, .215)], (.066, .052, .036), 'snh', .025, flat=.80, side=(0, 1, 0))
            N.run([(0, -.040, .02), (0, -.048, .12), (0, -.040, .205)], (.052, .040, .024), ['snh', 'snj', 'snj', 'snj'], .012, flat=.55, side=(0, 1, 0))
            N.egg((0, -.022, .12), (.048, .010, .092), 'snj', .003, 'mouth')
            N.run([(0, -.026, .18), (0, -.030, .27), (0, -.022, .33)], (.008, .006, .003), 'snj', .002, 'tongue')
        N.run(side([(.024, -.014, .190), (.025, -.040, .196), (.023, -.066, .180)]), (.0095, .0068, .0007), 'snh', .002, 'tooth')
        N.run(side([(.014, .050, .145), (.034, .062, .085), (.064, .060, .025), (.100, .062, -.070)]), (.010, .018, .020, .002), 'snh', .010)
        N.run(side([(.040, .050, -.050), (.062, .110, -.120), (.055, .180, -.210)]), (.020, .015, .0012), 'snh', .006, 'crest')
        s.add(Egg(N(.057 * x, .030, .070), (.0205,) * 3), 'snh', 'eyes', 0)
    EYES['eyes'] = N(.057, .030, .070)
    for i in range(9):
        t = i / 8
        o = arr(0, float(np.interp(t, (0, .5, 1), (2.36, 2.16, 1.90))), float(np.interp(t, (0, .5, 1), (.02, -.44, -.62))))
        d = unit(arr(0, float(np.interp(t, (0, .5, 1), (1, .75, .2))), float(np.interp(t, (0, .5, 1), (-.45, -.8, -1)))))
        w = unit(arr(0, float(np.interp(t, (0, .5, 1), (-.1, -.8, -1))), float(np.interp(t, (0, .5, 1), (-1, -.5, -.1)))))
        s.add(Chain([tuple(o), tuple(o + d * .075 + w * .02), tuple(o + d * .125 + w * .085)], [.040, .030, .0014], .28, (1, 0, 0), n=10), 'snh' if t < .1 else 'sn3' if t < .3 else 'sn2' if t < .7 else 'sn1', 'crest', .006)
    finish('guardian', OUT, boned({n: J[n] for n in order}, up), [c, h, s], look=lambda p: 1.25 if p[2] > 1.40 else 1)


ALL = dict(dragon=dragon, phoenix=phoenix, qilin=qilin, guardian=guardian)
if __name__ == '__main__':
    ALL[WHO]()
