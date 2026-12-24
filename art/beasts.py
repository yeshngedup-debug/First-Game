"""Sculpts, paints and rigs the spirit beasts, one GLB each: boar, fox, tortoise, crane and ape.

    blender -b --factory-startup --python art/beasts.py -- boar src/assets/boar.glb

DRAFT=1 is quick and coarse, LOOK=sheet.jpg photographs the result, LORD=1 with the pieces that only leaders wear. The kit is
art/flesh.py and much of the paint comes from art/demons.py. src/entities/prowl.ts moves the four-legged ones,
src/entities/critters.ts the crane and src/entities/fiend.ts the ape.
"""
import math
import os
import random
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from anatomy import Figure
from demons import LAVA, LAVA2, OUT, WHO, face, hairs, horn_relief, horny, locks, mane, pores
from flesh import AIRY, Chain, Clay, Egg, Sheet, Slab, arr, cells, fbm, finish, mix, noise, paint, rgb, smooth, strands, turned, unit

TAU = math.tau


# Coats. ------------------------------------------------------------------------------------------------------
def combed(p, ways, fine, long, seed=0):
    """Hair that lies the way it is combed: `ways` are (direction, how much of it lies that way at each place)."""
    s = 0.
    for i, (d, w) in enumerate(ways):
        d = unit(arr(*d))
        q = p - d * ((p @ d) * (1 - long))[:, None]
        s = s + w * (noise(q * fine, 5 + i + seed) * .6 + noise(q * fine * .41, 9 + i + seed) * .4)
    return s


def pelt(name, colour, ways, fine=210, tuft=52, deep=1., rough=.66):
    """A furry hide. `colour(c)` says what colour it is where, and may add a glow; `ways(p)` which way the hair lies."""
    def relief(c, p):
        w = ways(p)
        return deep * (.0034 * combed(p, w, tuft, .16, 3) + .0014 * combed(p, w, fine, .05))
    @paint(name, relief=relief)
    def rule(c):
        w = ways(c.p)
        s, t = combed(c.p, w, fine, .05), combed(c.p, w, tuft, .16, 3)
        q = colour(c)
        col, glow = q if isinstance(q, tuple) else (q, 0)
        col = col * (.52 + .42 * s + .50 * t)[:, None]
        col = mix(col, col * .42, smooth(.0, -.45, c.bent) * .75)
        col = mix(col, col * 1.22 + .025, smooth(.08, .5, c.bent) * .55)
        return col, rough + .16 * s, 0, glow


# Where the left eye of each kind sits, so that it can be painted round its own middle.
EYES = {}


def eye(name, iris, rim, gaze, glow=.35, slit=(1., 1.), size=.955):
    """An eye that looks along `gaze`, with a pupil squeezed by `slit`."""
    g = unit(arr(*gaze))
    up = unit(arr(0, 1, 0) - g * g[1])
    side = np.cross(up, g)
    @paint(name)
    def rule(c):
        n = c.p * np.where(c.p[:, :1] < 0, arr(-1, 1, 1), arr(1, 1, 1))
        n = unit(n - EYES[name])
        a, b, f = n @ side, n @ up, n @ g
        r = np.sqrt((a / slit[0]) ** 2 + (b / slit[1]) ** 2)
        ball = math.sqrt(1 - size * size)
        col = mix(rgb(iris), rgb(rim), smooth(ball * .9, ball * 2.4, np.sqrt(a * a + b * b)))
        pupil = smooth(ball * 1.05, ball * .8, r) * (f > 0)
        col = mix(col, rgb('#080607'), pupil)
        shine = smooth(.985, .995, n @ unit(g + up * .32 + side * .18))
        return mix(col, arr(1, 1, 1), shine), .12, 0, np.clip(glow * (1 - pupil) * smooth(-.1, .5, f), 0, 1)


paint('nose', relief=lambda c, p: .0011 * fbm(p * 130, 2, 4))(lambda c: (mix(rgb('#120d0d'), rgb('#3a2f30'), smooth(-.1, .5, c.bent)), .26, 0, 0))
paint('ivory', relief=lambda c, p: .0007 * strands(c, p, 220))(lambda c: (mix(mix(rgb('#6d5236'), rgb('#d8c69c'), smooth(.05, .40, c.t)), rgb('#fbf3dc'), smooth(.45, 1., c.t)) * (.80 + .26 * strands(c, c.p, 170))[:, None], .30, 0, 0))


def rock(dark, mid, high, moss=None, much=.6):
    def rule(c):
        p = c.p
        n, m = fbm(p * 9, 4, 1), fbm(p * 42, 3, 6)
        a, b = cells(p * 14, 4)
        col = mix(rgb(dark), rgb(mid), smooth(.30, .68, n))
        col = mix(col, rgb(high), smooth(.05, .5, c.bent) * .9)
        col = mix(col, rgb(dark) * .5, np.maximum(smooth(.0, -.4, c.bent) * .85, smooth(.05, .0, b - a) * .55))
        if moss:
            g = smooth(.25, .75, c.n[:, 1] + .7 * (n - .5)) * smooth(.36, .56, fbm(p * 13, 3, 17)) * much
            col = mix(col, mix(rgb(moss), rgb(moss) * 1.7, m), g)
        return col * (.74 + .5 * m)[:, None], .82 + .12 * m, 0, 0
    return rule


def chipped(c, p):
    a, b = cells(p * 14, 4)
    return -.0040 * smooth(.09, .0, b - a) + .0042 * fbm(p * 24, 4, 2)


paint('stone', relief=chipped)(rock('#25231f', '#6a645a', '#b9b1a0', '#4c5a26', .8))


class Crystal:
    """A six-sided spar that ends in a point."""
    def __init__(self, a, b, r, flat=.8, tip=.34, spin=0.):
        a, b = arr(*a), arr(*b)
        self.a, self.r, self.d = a, r, unit(b - a)
        self.long = float(np.linalg.norm(b - a))
        x = unit(np.cross(self.d, arr(.3, .1, .95)))
        y = np.cross(self.d, x)
        self.side = [(x * math.cos(q) + y * math.sin(q), r * (1 if i % 3 else flat)) for i, q in enumerate(spin + np.arange(6) * TAU / 6)]
        k = r / (self.long * tip)
        self.tip = [(unit(n + self.d * k), (r_ * 1.0, k)) for n, r_ in self.side]
        self.end = b
        self.lo, self.hi = np.minimum(a, b) - r * 1.2, np.maximum(a, b) + r * 1.2

    def at(self, P):
        q = P - self.a
        along = q @ self.d
        d = -along
        for n, r in self.side:
            d = np.maximum(d, q @ n - r)
        e = P - self.end
        for n, _ in self.tip:
            d = np.maximum(d, e @ n)
        return d, np.clip(along / self.long, 0, 1)

    def way(self, t):
        return np.broadcast_to(self.d, (len(t), 3))


class Rock:
    """A broken stone: whatever is left when a dozen planes have cut a lump. `flat` thins it along `way`."""
    def __init__(self, c, r, way=(0, 1, 0), flat=.55, seed=1):
        q = random.Random(seed)
        self.c, self.r, self.d = arr(*c), r, unit(arr(*way))
        self.cuts = [(self.d, r * flat), (-self.d, r * flat)]
        while len(self.cuts) < 15:
            n = unit(arr(q.gauss(0, 1), q.gauss(0, 1), q.gauss(0, 1)))
            self.cuts.append((n, r * (flat + (1 - flat) * (1 - abs(float(n @ self.d)))) * q.uniform(.72, .98)))
        self.lo, self.hi = self.c - r * 1.15, self.c + r * 1.15

    def at(self, P):
        q = P - self.c
        d = np.max([q @ n - r for n, r in self.cuts], axis=0)
        return d, np.clip(q @ self.d / self.r * .5 + .5, 0, 1)

    def way(self, t):
        return np.broadcast_to(self.d, (len(t), 3))


class Head:
    """Places on a head that leans down by `dip`."""
    def __init__(self, c, at, dip, S=1., kind='fur'):
        self.c, self.o, self.dip, self.S, self.kind = c, arr(*at), dip, S, kind

    def __call__(self, x, y, z):
        c, s = math.cos(self.dip), math.sin(self.dip)
        return self.o + arr(x, y * c - z * s, y * s + z * c) * self.S

    def run(self, pts, r, bone='head', k=.010, kind=None, flat=1., side=(0, 0, 1), n=None, ridges=None):
        self.c.add(Chain([self(*p) for p in pts], [q * self.S for q in r], flat, side, n, ridges), bone, kind or self.kind, k * self.S)

    def egg(self, p, r, bone='head', k=.012, kind=None, turn=(0, 0, 0)):
        kind = kind or self.kind
        if kind.startswith('eye'):
            EYES[kind] = self(*p)
        self.c.add(Egg(self(*p), [q * self.S for q in r], (self.dip + turn[0], turn[1], turn[2])), bone, kind, k * self.S)

    def cut(self, p, r, turn=(0, 0, 0), k=.006, kind=None):
        self.c.cut(Egg(self(*p), [q * self.S for q in r], (self.dip + turn[0], turn[1], turn[2])), k * self.S, kind)


def land(c, o, d, far=.9, off=0.):
    """Where the skin is met, looking in from far out along d towards o."""
    r = np.arange(far, 0, -.004, dtype=np.float32)
    P = arr(*o) + unit(arr(*d)) * r[:, None]
    i = np.nonzero(c.sample(P) < off)[0]
    return P[i[0]] if len(i) else P[-1]


def paw(c, x0, z0, y, b, s, kind='fur', nail='claw', long=1.):
    """A paw with four toes, `s` times as big as a fox's. The leg reaches it at height y."""
    c.add(Chain([(x0, y, z0 - .012 * s), (x0, .045 * s, z0 + .004 * s)], [.0225 * s, .027 * s]), b, kind, .010 * s)
    c.add(Egg((x0, .028 * s, z0 + .018 * s), (.036 * s, .026 * s, .042 * s)), b, kind, .010 * s)
    for i, x in enumerate((-.026, -.0095, .0095, .026)):
        l = (.050 if i in (1, 2) else .036) * s * long
        x = x * s
        c.add(Chain([(x0 + x * .85, .032 * s, z0 + .030 * s), (x0 + x, .032 * s, z0 + .043 * s + l * .4), (x0 + x * 1.08, .016 * s, z0 + .043 * s + l * .75)], [.0128 * s, .0134 * s, .0110 * s]), b, kind, .004 * s)
        if nail:
            c.add(Chain([(x0 + x * 1.08, .018 * s, z0 + .043 * s + l * .75), (x0 + x * 1.12, .014 * s, z0 + .056 * s + l * .8), (x0 + x * 1.14, .002, z0 + .067 * s + l * .8)], [.0058 * s, .0046 * s, .0006]), b, nail, .001)
    c.cut(Slab((x0, -.05, z0 + .03), (.16, .05, .20)), .002)


def cloven(c, x0, z0, y, zy, b, s, kind='fur'):
    """A split hoof under a slim pastern, `s` times as big as a boar's. The leg reaches it at (y, zy)."""
    c.add(Chain([(x0, y, zy), (x0, .115 * s, z0 - .012 * s), (x0, .070 * s, z0)], [.033 * s, .032 * s, .040 * s]), b, kind, .014 * s)
    for q in (-1, 1):
        c.add(Chain([(x0 + q * .021 * s, .080 * s, z0 + .008 * s), (x0 + q * .025 * s, .036 * s, z0 + .030 * s), (x0 + q * .027 * s, .002, z0 + .050 * s)], [.030 * s, .033 * s, .035 * s], .84, (1, 0, 0)), b, 'hoof', .002)
        c.add(Chain([(x0 + q * .024 * s, .120 * s, z0 - .040 * s), (x0 + q * .029 * s, .088 * s, z0 - .060 * s)], [.014 * s, .009 * s]), b, 'hoof', .004)
    c.cut(Slab((x0, -.05, z0 + .03), (.14, .05, .20)), .002)


UP = dict(root=None, chest='root', neck='chest', head='neck', jaw='head', earL='head', uFL='chest', lFL='uFL', pFL='lFL', uBL='root', lBL='uBL', pBL='lBL', t0='root', t1='t0', t2='t1')


def boned(J, up):
    out = []
    for n, p in J.items():
        out.append((n, up[n], p))
        if n[-1] == 'L':
            out.append((n[:-1] + 'R', up[n][:-1] + 'R' if up[n] and up[n][-1] == 'L' else up[n], (-p[0], p[1], p[2])))
    return out


# Stonetusk Boar. ---------------------------------------------------------------------------------------------
def boar():
    J = dict(root=(0, .84, -.24), chest=(0, .90, .20), neck=(0, .92, .52), head=(0, .90, .74), jaw=(0, .80, .84), earL=(.125, 1.08, .74),
             uFL=(.19, .78, .38), lFL=(.215, .47, .30), pFL=(.205, .17, .345), uBL=(.165, .78, -.50), lBL=(.205, .50, -.38), pBL=(.20, .25, -.61), t0=(0, .98, -.80), t1=(0, .90, -.89), t2=(0, .79, -.94))
    leg = lambda p: smooth(.62, .40, p[:, 1])
    fore = lambda p: smooth(.62, .82, p[:, 2]) * (1 - leg(p))
    ways = lambda p: [((0, -.30, -1), (1 - leg(p)) * (1 - fore(p))), ((0, -1, -.10), leg(p)), ((.25, .35, -1), fore(p))]
    def coat(c):
        p = c.p
        n = fbm(p * 7, 3, 2)
        back = smooth(.80, 1.12, p[:, 1] + .12 * (n - .5))
        col = mix(rgb('#5d4a3a'), rgb('#332821'), back * .8)
        col = mix(col, rgb('#8a6f55'), smooth(.52, .75, n) * (1 - back) * .55)
        col = mix(col, rgb('#1b1614'), smooth(.52, .30, p[:, 1]))
        # A grizzled face, dark round the eyes, pale along the jaw.
        f = smooth(.80, .98, p[:, 2])
        col = mix(col, mix(rgb('#6f5a48'), rgb('#a08a70'), n), f * .75)
        col = mix(col, rgb('#1d1715'), smooth(.13, .05, np.linalg.norm((p - H(.095, .07, .13)) * arr(1, 1, .8), axis=1)) * .8)
        return mix(col, rgb('#7d5a4c'), smooth(1.16, 1.26, p[:, 2]) * .7)
    pelt('fur', coat, ways)
    paint('bristle', relief=hairs)(mane('#0f0c0b', '#2d241f', '#8a7358'))
    paint('flank', relief=hairs)(mane('#33281f', '#59463a', '#8d7259'))
    AIRY.update(bristle=.5, beard=.6, flank=.66, fur=.42)
    paint('beard', relief=hairs)(mane('#2a211c', '#5d4b3c', '#b19a7c'))
    paint('snout', relief=lambda c, p: .0016 * fbm(p * 75, 3, 4))(lambda c: (mix(rgb('#3a2624'), rgb('#8d6258'), smooth(-.15, .45, c.bent)) * (.8 + .4 * fbm(c.p * 40, 3, 3))[:, None], .34, 0, 0))
    paint('hoof', relief=horn_relief)(horny('#3a2d26', '#1c1614', '#0f0c0c'))
    eye('eye', '#ffb02e', '#5a1c08', (.86, .12, .50), .55)
    c = Clay('body', (0, 0, -1.06), (.46, 1.62, 1.42), .0052, faces=11500)
    H = Head(c, (0, .885, .80), .50, 1.10)
    egg = lambda p, r, b, k=.03, t=(0, 0, 0), kd='fur': c.add(Egg(p, r, t), b, kd, k)
    run = lambda pts, r, b, k=.014, kd='fur', flat=1., side=(0, 0, 1): c.add(Chain(pts, r, flat, side), b, kd, k)
    # High and narrow: all its weight stands over the forelegs.
    run([(0, .86, .46), (0, .87, .18), (0, .83, -.14), (0, .82, -.46), (0, .83, -.66)], (.285, .335, .300, .285, .205), ['chest', 'chest', 'root', 'root', 'root'], .05, flat=.77, side=(1, 0, 0))
    egg((0, 1.10, .30), (.135, .185, .30), 'chest', .08)
    egg((0, 1.03, -.10), (.13, .13, .34), 'root', .08)
    run([(0, .94, .40), (0, .93, .62), (0, .90, .80)], (.275, .235, .175), ['chest', 'neck', 'head'], .05, flat=.86, side=(1, 0, 0))
    # Shoulder and foreleg.
    egg((.165, .86, .32), (.090, .235, .185), 'chest', .035, (.22, 0, 0))
    run([(.175, .98, .22), (.215, .76, .30), (.215, .56, .28)], (.085, .105, .062), ['chest', 'uFL', 'uFL'], .025)
    run([(.19, .82, .42), (.212, .62, .36), (.215, .47, .31)], (.075, .078, .055), ['chest', 'uFL', 'uFL', 'lFL'], .02)
    egg((.215, .485, .245), (.034, .050, .036), 'lFL', .015)
    run([(.215, .50, .30), (.216, .36, .315), (.205, .17, .345)], (.064, .052, .037), ['uFL', 'lFL', 'lFL', 'pFL'], .018)
    run([(.215, .42, .275), (.205, .22, .305)], (.026, .016), 'lFL', .012)
    # Haunch and hind leg.
    egg((.120, .84, -.52), (.125, .215, .205), 'root', .04, (-.2, 0, 0))
    run([(.140, .80, -.50), (.195, .61, -.41), (.206, .50, -.38)], (.150, .108, .062), ['root', 'uBL', 'uBL', 'lBL'], .025)
    run([(.150, .74, -.62), (.195, .58, -.53), (.203, .47, -.46)], (.080, .070, .030), ['root', 'uBL', 'uBL'], .018)
    run([(.205, .51, -.38), (.207, .38, -.49), (.20, .25, -.61)], (.062, .054, .038), ['uBL', 'lBL', 'lBL', 'pBL'], .018)
    run([(.20, .36, -.57), (.20, .25, -.645)], (.016, .022), ['lBL', 'pBL'], .012)
    for x0, y1, z1, z0, b in ((.205, .17, .345, .375, 'pFL'), (.20, .25, -.61, -.56, 'pBL')):
        run([(x0, y1, z1), (x0, .11, z0 - .010), (x0, .070, z0)], (.036, .033, .042), b, .014)
        for q in (-1, 1):
            c.add(Chain([(x0 + q * .021, .078, z0 + .008), (x0 + q * .026, .036, z0 + .032), (x0 + q * .029, .002, z0 + .052)], [.030, .033, .036], .84, (1, 0, 0)), b, 'hoof', .002)
            c.add(Chain([(x0 + q * .024, .115, z0 - .040), (x0 + q * .030, .080, z0 - .062)], [.015, .010]), b, 'hoof', .004)
        c.cut(Slab((x0, -.05, z0 + .03), (.12, .05, .16)), .002)
    # The head: a long wedge that ends in a flat disc of gristle.
    H.egg((0, .055, -.02), (.140, .125, .165), k=.05)
    H.run([(0, .045, .06), (0, .012, .21), (0, -.012, .35), (0, -.022, .455)], (.112, .088, .068, .062), k=.03)
    H.run([(.055, .070, .07), (.050, .042, .22), (.030, .022, .36)], (.030, .024, .018), k=.02)
    H.egg((.105, -.040, .030), (.055, .095, .100), k=.04)
    H.run([(.085, -.075, .02), (.066, -.112, .15), (.038, -.108, .30), (0, -.100, .385)], (.056, .050, .036, .030), ['head', 'jaw', 'jaw', 'jaw', 'jaw'], .020)
    H.run([(.060, -.035, .26), (.052, -.030, .36), (.030, -.040, .435)], (.028, .026, .018), k=.014)
    H.run([(.075, -.072, .16), (.052, -.070, .29), (.018, -.066, .385)], (.004, .006, .004), k=.002, kind='mouth')
    H.egg((0, -.018, .482), (.070, .062, .026), k=.010, kind='snout')
    H.run([(-.045, .034, .478), (0, .050, .474), (.045, .034, .478)], (.012, .017, .012), k=.008, kind='snout')
    H.cut((.026, -.016, .512), (.0135, .019, .026), k=.005, kind='mouth')
    for i in range(4):
        z = .30 + i * .036
        H.run([(0, .072 - i * .011, z), (.030, .060 - i * .011, z - .006), (.054, .030 - i * .008, z - .002)], (.0065, .0075, .003), k=.006)
    # Small angry eyes under a heavy brow.
    H.run([(.045, .118, .125), (.088, .112, .135), (.124, .088, .095)], (.017, .025, .016), k=.012)
    H.cut((.110, .072, .135), (.024, .017, .028), (0, .7, .2), .010)
    H.egg((.097, .069, .127), (.0235,) * 3, k=0, kind='eye')
    H.run([(.078, .080, .150), (.105, .094, .138), (.126, .078, .108)], (.006, .0080, .005), k=.005)
    H.run([(.078, .066, .150), (.104, .054, .138), (.122, .066, .108)], (.005, .0075, .004), k=.005)
    # Tusks: the lower pair as long as daggers, the upper ones short whetstones.
    H.egg((.066, -.060, .315), (.030, .028, .040), 'jaw', .014)
    c.add(Chain([H(.060, -.080, .305), H(.104, -.050, .360), H(.140, .020, .385), H(.142, .105, .350), H(.122, .165, .300)], [.024, .027, .024, .016, .0012], n=22, ridges=(9, .07)), 'jaw', 'ivory', .005)
    c.add(Chain([H(.060, -.030, .245), H(.096, -.026, .270), H(.118, .012, .275), H(.120, .058, .250)], [.019, .020, .014, .0012], n=14), 'head', 'ivory', .005)
    # Ears like torn leaves.
    n_ = unit(arr(.55, .10, .83))
    e = [H(.098, .150, -.055), H(.140, .215, -.075), H(.175, .285, -.060), H(.190, .345, -.020)]
    c.add(Chain(e, [.036, .056, .046, .003], .30, n_), 'earL', 'fur', .014)
    c.cut(Chain([q + n_ * .017 for q in e], [.018, .038, .028, .001], .34, n_), .006)
    # Shields of stone have grown over the shoulders and along the back.
    q = random.Random(4)
    for i, (x, y, z, s) in enumerate(((.10, 1.20, .42, .9), (.20, 1.08, .37, 1.25), (.13, 1.25, .24, 1.25), (.235, 1.00, .22, 1.3), (.20, 1.14, .10, 1.4), (.25, .88, .30, .85), (.25, .90, .06, .95), (.21, 1.05, -.10, 1.15), (.15, 1.15, -.06, .9), (.18, 1.03, -.28, .95), (.24, .90, -.14, .7), (.15, 1.04, -.44, .75), (.22, .92, -.34, .55), (.12, 1.05, -.58, .5))):
        d = unit(arr(x * 1.6, (y - .86) * 1.15, .10))
        at = land(c, (0, .86, z), d, .7)
        c.add(Rock(at + d * .004, .098 * s, unit(d + arr(0, .15, -.25)), .42, i + 3), 'chest' if z > .05 else 'root', 'stone', .012)
    for p, r, w in (((0, .125, .060), .072, (0, 1, .2)), ((.058, .140, .000), .055, (.5, 1, 0)), ((0, .100, .150), .046, (0, 1, .3))):
        c.add(Rock(H(*p), r * 1.1, w, .45, int(r * 1000)), 'head', 'stone', .010)
    # Bristles stand up from the brow to the rump, and a beard hangs under the jaw.
    rows = []
    for i in range(150):
        z = q.uniform(-.72, .80)
        x = abs(q.gauss(0, .032))
        top = land(c, (x, .80, z), (0, 1, 0), .8)
        s = np.interp(z, (-.72, -.3, .1, .45, .80), (.55, .75, 1.2, 1.25, .75)) * q.uniform(.75, 1.2)
        d = arr(x * 1.4 + q.uniform(-.02, .02), .115, -.080) * s
        rows.append(([top - arr(0, .02, 0), top + d * .55, top + d + arr(0, .0, -.055 * s)], .0135 * s ** .5, 'head' if z > .70 else 'neck' if z > .52 else 'chest' if z > .02 else 'root'))
    locks(c, rows, 'bristle', .003, .7)
    rows = []
    for i in range(46):
        t, x = q.random(), q.uniform(0, .075)
        a = H(x, -.105, .27 - .30 * t)
        a = land(c, (a[0], a[1] + .10, a[2]), (0, -1, 0), .3)
        l = q.uniform(.06, .11) * (.7 + .7 * t)
        rows.append(([a + arr(0, .014, 0), a + arr(x * .2, -l * .55, -l * .25), a + arr(x * .2, -l, -l * .62)], .012, 'jaw' if t < .72 else 'neck'))
    # Rough hair on the flanks, lock over lock.
    side = []
    for i in range(230):
        a, z = q.uniform(.95, 2.75), q.uniform(-.74, .70)
        d = arr(math.sin(a), -math.cos(a), 0)
        b = land(c, (0, .86, z), d, .7)
        if b[1] < .60:
            continue
        l = q.uniform(.075, .125)
        side.append(([b - d * .016, b + d * l * .13 + arr(0, -l * .18, -l * .55), b + d * l * .10 + arr(0, -l * .42, -l * 1.05)], q.uniform(.013, .019), 'neck' if z > .52 else 'chest' if z > .02 else 'root'))
    locks(c, side, 'flank', .005, .45)
    for i in range(70):
        a, z = q.uniform(.15, 1.15), q.uniform(-.55, .62)
        d = (math.sin(a), -math.cos(a), 0)
        b = land(c, (0, .80, z), d, .6)
        l = q.uniform(.07, .12)
        o = arr(*d)
        rows.append(([b - o * .015, b + o * l * .25 + arr(0, -l * .45, -l * .4), b + o * l * .2 + arr(0, -l * .85, -l * .8)], .0135, 'chest' if z > .02 else 'root'))
    locks(c, rows, 'beard', .004, .6)
    run([(0, .98, -.78), (0, .92, -.875), (0, .80, -.935)], (.034, .020, .013), ['root', 't0', 't1', 't2'], .015)
    locks(c, [([(x, .84, -.92), (x * 1.8, .75, -.955), (x * 1.4, .655, -.95 + x)], .014, 't2') for x in (.0, .012, .022)], 'bristle', .003)
    # A leader carries a hillside on its back, and tusks it has to look past.
    g = Clay('crag', (0, .30, -.90), (.66, 1.95, 1.62), .0060, faces=4200, room=.9)
    g.lord = True
    G = Head(g, (0, .885, .80), .50, 1.10)
    g.add(Chain([G(.070, -.085, .300), G(.150, -.060, .375), G(.225, .040, .420), G(.250, .180, .380), G(.215, .310, .280), G(.170, .375, .190)], [.030, .038, .036, .029, .017, .0015], n=26, ridges=(13, .09)), 'jaw', 'ivory', .004)
    g.add(Chain([G(.075, -.030, .230), G(.130, -.010, .250), G(.165, .060, .235), G(.160, .140, .190)], [.024, .026, .018, .0015], n=16, ridges=(6, .08)), 'head', 'ivory', .004)
    for i in range(30):
        z = np.interp(i, (0, 29), (.62, -.66)) + q.uniform(-.03, .03)
        x = (0, .10, .19)[i % 3] + q.uniform(-.015, .015)
        d = unit(arr(x * 2.2, 1, q.uniform(-.35, .05) - .15))
        at = land(c, (x * .4, .84, z), (x * 1.2, 1, 0), .8)
        s = np.interp(z, (-.66, -.2, .30, .62), (.55, .95, 1.35, .8)) * (1.15, .9, .65)[i % 3] * q.uniform(.8, 1.15)
        b = 'neck' if z > .52 else 'chest' if z > .02 else 'root'
        g.add(Rock(at + d * .02, .125 * s, d, .6, i + 40), b, 'stone', .012)
        if i % 3 == 0:
            g.add(Crystal(at - d * .05, at + d * .30 * s, .062 * s, .75, .5, q.uniform(0, 1)), b, 'stone', .012)
    finish('boar', OUT, boned(J, UP), [c, g], look=lambda p: 1.7 if p[2] > .84 else 1)


# Maple Foxfire. ----------------------------------------------------------------------------------------------
def fox():
    J = dict(root=(0, .60, -.12), chest=(0, .635, .14), neck=(0, .70, .33), head=(0, .815, .465), jaw=(0, .795, .50), earL=(.046, .895, .445),
             uFL=(.085, .60, .26), lFL=(.103, .36, .20), pFL=(.105, .095, .225), uBL=(.078, .585, -.30), lBL=(.106, .365, -.22), pBL=(.105, .155, -.41), t0=(0, .655, -.40), t1=(0, .78, -.70), t2=(0, 1.02, -.92))
    leg = lambda p: smooth(.50, .34, p[:, 1])
    ways = lambda p: [((0, -.22, -1), 1 - leg(p)), ((0, -1, -.08), leg(p))]
    def coat(c):
        p = c.p
        n = fbm(p * 10, 3, 2)
        h = (p - H.o) @ np.stack([arr(1, 0, 0), arr(0, math.cos(H.dip), math.sin(H.dip)), arr(0, -math.sin(H.dip), math.cos(H.dip))], 1)
        x, y, z = np.abs(h[:, 0]), h[:, 1], h[:, 2]
        on = smooth(-.075, -.045, z) * (p[:, 1] > .70)
        col = mix(rgb('#c8501a'), rgb('#e87a2c'), smooth(.40, .70, n))
        col = mix(col, rgb('#7a2410'), smooth(.66, .76, p[:, 1] + .05 * (n - .5)) * smooth(.40, .20, p[:, 2]) * .55)
        # White under the throat, the chest and the belly.
        white = np.maximum(smooth(.10, .55, -c.n[:, 1] + .25 * (n - .5)) * smooth(.40, .50, p[:, 1]), smooth(.15, .60, c.n[:, 2] + .3 * (n - .5)) * smooth(.24, .32, p[:, 2]) * smooth(.79, .72, p[:, 1]))
        # Its face: white cheeks and muzzle, a red bridge, dark lines from the eyes to the nose.
        cheek = on * np.maximum(smooth(.012, -.010, y - .30 * x - .02 * (n - .5)), 0)
        col = mix(col, rgb('#fbf1e4'), np.clip(np.maximum(white * (1 - on), cheek), 0, 1))
        tear = on * smooth(.011, .003, np.abs(x - np.interp(z, (.06, .19), (.036, .012)))) * smooth(.055, .075, z) * smooth(.17, .13, z) * smooth(-.02, -.005, y)
        col = mix(col, rgb('#3a0f0a'), tear * .85)
        # Black stockings.
        col = mix(col, rgb('#191214'), smooth(.36, .24, p[:, 1] + .05 * (n - .5)))
        # A flame between the brows, that glows.
        f = lambda cx, w, lo, hi: smooth(w, w * .45, np.abs(x - cx) / np.clip(1 - ((y - lo) / (hi - lo)) ** 2 * .9, .05, 1)) * smooth(lo - .006, lo + .004, y) * smooth(hi, hi - .008, y)
        mark = on * np.maximum(f(.0, .0055, .040, .088), f(.0135, .0042, .044, .074)) * (z > .0)
        return mix(col, rgb('#ff5a2a'), mark), mark * .75
    pelt('fur', coat, ways, 250, 70, .72)
    @paint('earback', relief=lambda c, p: .0008 * fbm(p * 90, 3, 4))
    def earback(c):
        inner = smooth(.0, .5, c.n[:, 2] * .9 + c.n[:, 0] * .3)
        col = mix(rgb('#1a1113'), rgb('#e9cdb4'), inner)
        col = mix(rgb('#b8481a'), col, smooth(.12, .38, c.t))
        return col * (.75 + .4 * fbm(c.p * 60, 3, 2))[:, None], .7, 0, 0
    def flame(c, t):
        """The tails: red fur that whitens towards the tip, where it takes fire."""
        s = strands(c, c.p, 200, .02)
        col = mix(rgb('#8c2a10'), rgb('#d55c1e'), smooth(.02, .30, t))
        col = mix(col, rgb('#f7a65a'), smooth(.40, .66, t + .16 * (s - .5)))
        col = mix(col, rgb('#fff0d6'), smooth(.60, .80, t + .16 * (s - .5)))
        hot = smooth(.76, .97, t + .10 * (s - .5))
        col = mix(col, rgb('#ff8a3c'), hot * .75)
        col = col * (.62 + .60 * s)[:, None]
        return mix(col, col * .5, smooth(.0, -.4, c.bent) * .65), .6, 0, hot * .72
    along = lambda p: np.clip(np.interp(p[:, 1] - .55 * p[:, 2], (.86, 1.20, 1.54, 1.93), (0, .33, .66, 1.)), 0, 1)
    paint('tail', relief=lambda c, p: .0030 * strands(c, p, 62, .08) + .0014 * strands(c, p, 200, .02))(lambda c: flame(c, along(c.p)))
    paint('ruff', relief=hairs)(mane('#cfa88a', '#f3e2d0', '#fffaf2'))
    paint('redruff', relief=hairs)(mane('#8c2f12', '#cf5a20', '#f79a4c'))
    AIRY.update(ruff=.80, redruff=.70, tail=.74, fur=.50)
    eye('eye', '#ffc23a', '#7a2a06', (.60, .10, .79), .55, (.42, 1.3), .93)
    c = Clay('body', (0, 0, -.62), (.30, 1.20, .84), .0036, faces=10500)
    H = Head(c, (0, .825, .490), .20, 1.14)
    egg = lambda p, r, b, k=.02, t=(0, 0, 0), kd='fur': c.add(Egg(p, r, t), b, kd, k)
    run = lambda pts, r, b, k=.010, kd='fur', flat=1., side=(0, 0, 1): c.add(Chain(pts, r, flat, side), b, kd, k)
    run([(0, .60, .28), (0, .595, .12), (0, .605, -.08), (0, .615, -.24), (0, .60, -.36)], (.115, .132, .112, .096, .092), ['chest', 'chest', 'root', 'root', 'root'], .04, flat=.86, side=(1, 0, 0))
    run([(0, .64, .24), (0, .72, .36), (0, .80, .455)], (.108, .092, .068), ['chest', 'neck', 'head'], .035)
    # Forelegs, slender and straight.
    egg((.080, .605, .23), (.046, .112, .082), 'chest', .022, (.30, 0, 0))
    run([(.080, .66, .20), (.098, .52, .245), (.104, .42, .215)], (.040, .046, .030), ['chest', 'uFL', 'uFL'], .014)
    run([(.085, .58, .25), (.103, .36, .20)], (.044, .031), ['uFL', 'uFL', 'lFL'], .016)
    run([(.103, .39, .205), (.108, .28, .222), (.106, .16, .220), (.105, .095, .225)], (.031, .028, .021, .0205), ['uFL', 'lFL', 'lFL', 'lFL', 'pFL'], .010)
    egg((.103, .360, .176), (.017, .024, .018), 'lFL', .010)
    # Hind legs.
    egg((.062, .600, -.31), (.066, .092, .098), 'root', .024)
    run([(.072, .585, -.31), (.104, .46, -.255), (.107, .365, -.22)], (.074, .060, .031), ['root', 'uBL', 'uBL', 'lBL'], .016)
    run([(.080, .555, -.37), (.108, .44, -.325), (.106, .345, -.27)], (.044, .042, .018), ['root', 'uBL', 'uBL'], .012)
    run([(.106, .372, -.22), (.109, .29, -.29), (.106, .205, -.37), (.105, .155, -.41)], (.032, .031, .020, .020), ['uBL', 'lBL', 'lBL', 'lBL', 'pBL'], .010)
    run([(.105, .225, -.365), (.105, .165, -.430)], (.009, .014), ['lBL', 'pBL'], .008)
    run([(.105, .155, -.408), (.107, .075, -.375)], (.021, .020), 'pBL', .010)
    for x0, z0, b, s in ((.105, .232, 'pFL', 1.), (.107, -.372, 'pBL', .95)):
        run([(x0, .095, z0), (x0, .045, z0 + .016)], (.022 * s, .027 * s), b, .010)
        egg((x0, .029, z0 + .030), (.036 * s, .026, .042 * s), b, .010)
        for i, x in enumerate((-.026, -.0095, .0095, .026)):
            l = (.050 if i in (1, 2) else .036) * s
            run([(x0 + x * .85, .032, z0 + .042), (x0 + x * 1.0, .032, z0 + .055 + l * .4), (x0 + x * 1.08, .015, z0 + .055 + l * .75)], (.0125, .0130, .0105), b, .004)
            run([(x0 + x * 1.08, .018, z0 + .055 + l * .75), (x0 + x * 1.12, .014, z0 + .070 + l * .8), (x0 + x * 1.14, .002, z0 + .082 + l * .8)], (.0060, .0046, .0006), b, .001, 'claw')
    # A fine-boned head: broad cheeks, a muzzle like a needle.
    H.egg((0, .020, -.012), (.074, .060, .078), k=.02)
    H.run([(0, .022, .035), (0, .004, .088), (0, -.012, .140), (0, -.018, .186)], (.046, .033, .0235, .0165), k=.016)
    H.run([(.028, -.006, .050), (.022, -.018, .110), (.010, -.024, .172)], (.026, .018, .0125), k=.010)
    H.egg((.046, -.014, .014), (.030, .036, .040), k=.02)
    H.run([(.046, -.030, .002), (.031, -.044, .055), (.016, -.045, .120), (0, -.043, .160)], (.020, .0155, .0115, .0095), ['head', 'jaw', 'jaw', 'jaw', 'jaw'], .010)
    H.egg((0, -.040, .080), (.018, .009, .060), 'jaw', .008, 'mouth')
    H.egg((0, -.010, .203), (.0125, .0105, .0105), k=.004, kind='nose')
    H.cut((.0055, -.012, .214), (.0030, .0030, .0050), k=.002, kind='mouth')
    H.run([(.010, .046, .052), (.030, .044, .062), (.054, .036, .040)], (.010, .0125, .008), k=.010)
    H.cut((.0400, .0185, .062), (.0145, .0092, .018), (0, .62, .42), .005)
    H.egg((.0340, .0180, .052), (.0135,) * 3, k=0, kind='eye')
    H.run([(.0210, .0140, .072), (.0360, .0275, .066), (.0560, .0290, .040)], (.0034, .0046, .0024), k=.003, kind='lid')
    H.run([(.0210, .0120, .072), (.0380, .0090, .066), (.0560, .0230, .040)], (.0028, .0036, .0020), k=.003, kind='lid')
    paint('lid')(lambda c: (np.tile(rgb('#241012'), (len(c.p), 1)), .5, 0, 0))
    for i in range(6):
        s = i / 5
        x, z = .0085 + .017 * s ** .7, .178 - .100 * s
        l = .022 if i == 1 else .0095
        H.run([(x, -.027, z), (x * 1.06, -.027 - l * .6, z + .002), (x * 1.02, -.027 - l, z - .001)], (.0040 if i == 1 else .0030, .0028, .0004), k=.0008, kind='tooth')
        H.run([(x * .9, -.040, z - .012), (x * .94, -.040 + l * .75, z - .010)], (.0032, .0005), 'jaw', .0008, 'tooth')
    n_ = unit(arr(.34, .16, .93))
    e = [H(.043, .048, -.020), H(.066, .100, -.030), H(.088, .152, -.034), H(.106, .206, -.034)]
    c.add(Chain(e, [.046, .050, .031, .0018], .26, n_), 'earL', 'earback', .010)
    c.cut(Chain([q + n_ * .014 for q in e], [.028, .036, .020, .0006], .30, n_), .003)
    # Cheek ruffs, a bib of long white fur, and feathering behind the legs.
    q, rows, red = random.Random(6), [], []
    for i in range(26):
        t = q.random()
        a = H(.062 - .012 * t, .012 - .060 * t, -.006 - .018 * t)
        l = q.uniform(.045, .075)
        d = arr(.62, -.30 - .35 * t, -.62)
        (rows if t > .30 else red).append(([a - d * .014, a + d * l * .55, a + d * l + arr(0, -.012, -.010)], .0105, 'head'))
    for i in range(120):
        t, a = q.random(), abs(q.gauss(0, .85))
        if a > 1.9:
            continue
        o = arr(0, .60, .24) * (1 - t) + arr(0, .775, .42) * t
        d = unit(arr(math.sin(a), -.15 - .25 * (1 - t), math.cos(a)))
        b = land(c, o, d, .3)
        l = q.uniform(.055, .095)
        (rows if a < 1.0 else red).append(([b - d * .014, b + d * l * .34 + arr(0, -l * .42, 0), b + d * l * .26 + arr(0, -l * 1.05, -.12 * l)], .0120, 'neck' if t > .45 else 'chest'))
    for i in range(34):
        z = q.uniform(-.24, .16)
        b = land(c, (0, .60, z), (q.uniform(0, .5), -1, 0), .3)
        l = q.uniform(.035, .055)
        rows.append(([b + arr(0, .012, 0), b + arr(0, -l * .5, -l * .3), b + arr(0, -l * .9, -l * .9)], .0100, 'chest' if z > .02 else 'root'))
    for i in range(26):
        t = q.random()
        b = arr(.082 + .024 * t, .575 - .17 * t, -.400 + .065 * t)
        l = q.uniform(.040, .060)
        red.append(([b + arr(0, .01, .02), b + arr(.004, -l * .5, -l * .45), b + arr(.004, -l, -l * .55)], .0110, 'root' if t < .4 else 'uBL'))
    for i in range(150):
        a, z = q.uniform(1.0, 2.9), q.uniform(-.40, .30)
        d = arr(math.sin(a), -math.cos(a), 0)
        b = land(c, (0, .61, z), d, .3)
        l = q.uniform(.045, .075)
        red.append(([b - d * .010, b + d * l * .12 + arr(0, -l * .14, -l * .55), b + d * l * .08 + arr(0, -l * .34, -l * 1.05)], q.uniform(.0085, .012), 'chest' if z > .02 else 'root'))
    locks(c, rows, 'ruff', .005, .50)
    locks(c, red, 'redruff', .004, .45)
    # One tail, and the others are its copies: three for every fox, nine for the one that has lived long enough.
    w = Clay('tail', (0, .52, -1.34), (.24, 1.56, -.32), .0042, faces=1150, room=.85)
    spine = np.array([(0, .645, -.36), (0, .70, -.52), (0, .79, -.70), (0, .92, -.85), (0, 1.08, -.95), (0, 1.25, -.98), (0, 1.42, -.94)])
    wide = np.array([.028, .050, .082, .104, .098, .064, .004])
    w.add(Chain([tuple(p) for p in spine], wide, n=24), ['t0', 't0', 't1', 't1', 't2', 't2', 't2'], 'tail', 0)
    for i in range(64):
        t = q.uniform(.08, .93)
        x = np.array([np.interp(t * 6, range(7), spine[:, j]) for j in range(3)])
        way = unit(np.array([np.interp(min(t + .1, 1) * 6, range(7), spine[:, j]) for j in range(3)]) - x)
        r = np.interp(t * 6, range(7), wide)
        side = unit(np.cross(way, arr(1, 0, 0)))
        a = q.uniform(-.5 * math.pi, .5 * math.pi)
        d = arr(1, 0, 0) * math.cos(a) + side * math.sin(a)
        l = q.uniform(.09, .15) * (.6 + r * 5)
        b = x + d * r * .86
        w.add(Chain([b - way * .03, b + way * l * .45 + d * l * .16, b + way * l + d * l * .13], [.016, .017, .0008], .55, d), 't0' if t < .2 else 't1' if t < .55 else 't2', 'tail', .005)
    hub, copies = arr(0, .645, -.36), []
    for i, (roll, pitch) in enumerate(((.66, .06), (-.66, .06), (.33, -.16), (-.33, -.16), (.98, .10), (-.98, .10), (1.30, .30), (-1.30, .30))):
        s = 'abcdefgh'[i]
        turn = turned((0, 0, -roll)) @ turned((pitch, 0, 0))
        copies.append((turn, hub, {f't{j}': f't{j}{s}' for j in range(3)}, i > 1))
        for j in range(3):
            J[f't{j}{s}'] = tuple(float(v) for v in turn @ (arr(*J[f't{j}']) - hub) + hub)
    w.copies = copies
    up = {**UP, **{f't{j}{s}': f't{j - 1}{s}' if j else 'root' for s in 'abcdefgh' for j in range(3)}}
    finish('fox', OUT, boned(J, up), [c, w], look=lambda p: 1.7 if p[2] > .40 and p[1] > .72 else 1)


# Ember Tortoise. ---------------------------------------------------------------------------------------------
class Carapace(Egg):
    """A dome of horny plates, each with its own peak, with a rim that flares."""
    plates = np.array([unit(arr(*p)) for p in (
        [(0, math.cos(a), math.sin(a)) for a in (-1.12, -.56, 0, .56, 1.12)]
        + [(s * math.cos(.62), math.sin(.62) * math.cos(a) + .12, math.sin(a) * .95) for a in (-1.02, -.34, .34, 1.02) for s in (1, -1)]
        + [(s * math.sin(a), .04, math.cos(a)) for a in np.arange(11) / 11 * math.pi + .14 for s in (1, -1)])])

    def split(self, P):
        """How far to the middle of the nearest plate and to that of the next, and which plate it is."""
        q = unit((P - self.c) / self.s)
        d = np.linalg.norm(q[:, None] - self.plates[None], axis=-1)
        o = np.partition(d, 1, axis=1)
        return o[:, 0], o[:, 1], d.argmin(1)

    def at(self, P):
        q = (P - self.c) / self.s
        # Flat underneath, and the rim turns outwards.
        q[:, 1] = np.where(q[:, 1] < 0, q[:, 1] * 2.3, q[:, 1])
        q[:, ::2] = q[:, ::2] / (1 + .085 * np.exp(-(q[:, 1] / .17) ** 2))[:, None]
        a = np.sqrt((q ** 2).sum(-1)) + 1e-9
        b = np.sqrt(((q / self.s) ** 2).sum(-1)) + 1e-9
        d = a * (a - 1) / b
        near = d < .35
        if near.any():
            x, y, k = self.split(P[near])
            top = np.where(k < 13, 1., .55)
            lift = top * (.060 * smooth(.015, .115, y - x) + .085 * np.clip(1 - x / .40, 0, 1) ** 1.6) + .0014 * np.sin(x * 95) * smooth(.05, .15, y - x)
            d[near] -= lift * (P[near][:, 1] > self.c[1] - .04)
        return d, np.clip(q[:, 1] * .5 + .5, 0, 1)


def pillars(c, low, kind='skin'):
    """The legs of a tortoise, set wide, with four blunt claws each."""
    egg = lambda p, r, b, k=.04, t=(0, 0, 0), kd=kind: c.add(Egg(low(p), r, t), b, kd, k)
    run = lambda pts, r, b, k=.03, kd=kind, flat=1., side=(0, 0, 1): c.add(Chain([low(p) for p in pts], r, flat, side), b, kd, k)
    run([(.44, .84, .66), (.70, .66, .68), (.81, .48, .67)], (.215, .200, .165), ['root', 'uFL', 'lFL'], .05)
    run([(.81, .50, .67), (.86, .32, .73), (.865, .16, .79)], (.165, .150, .150), ['uFL', 'lFL', 'pFL'], .04)
    run([(.40, .80, -.74), (.68, .64, -.70), (.80, .47, -.65)], (.235, .215, .170), ['root', 'uBL', 'lBL'], .05)
    run([(.80, .49, -.65), (.845, .33, -.74), (.845, .16, -.82)], (.168, .152, .150), ['uBL', 'lBL', 'pBL'], .04)
    for x0, z0, b in ((.868, .80, 'pFL'), (.848, -.80, 'pBL')):
        run([(x0, .15, z0), (x0, .065, z0 + .015)], (.150, .172), b, .03)
        c.cut(Slab((x0, -.08, z0), (.4, .08, .4)), .004)
        for i in range(4):
            a = -.72 + i * .48
            d = arr(math.sin(a), 0, math.cos(a))
            p = arr(x0, .062, z0 + .015) + d * .140
            egg(tuple(p), (.052, .054, .056), b, .025)
            run([tuple(p + d * .020 + arr(0, .012, 0)), tuple(p + d * .080 + arr(0, .010, 0)), tuple(p + d * .138 + arr(0, -.050, 0))], (.034, .028, .0015), b, .006, 'claw')


def tortoise():
    J = dict(root=(0, .84, -.30), chest=(0, .86, .42), neck=(0, .84, .98), head=(0, .97, 1.36), jaw=(0, .92, 1.42), earL=(.14, 1.12, 1.30),
             uFL=(.58, .80, .72), lFL=(.80, .50, .66), pFL=(.86, .20, .78), uBL=(.54, .78, -.76), lBL=(.80, .48, -.64), pBL=(.84, .22, -.82), t0=(0, .66, -1.16), t1=(0, .58, -1.36), t2=(0, .50, -1.54))
    # It was drawn standing tall; this is how low it really walks.
    D = .20
    low = lambda p: (p[0], p[1] * .75 if p[1] < .8 else p[1] - D, p[2])
    J = {n: low(p) for n, p in J.items()}
    up = {**UP, 'earL': 'head'}
    shell = Carapace((0, .92 - D, -.08), (.93, .80, 1.18))
    shell.lo, shell.hi = shell.lo - .18, shell.hi + .18
    def seam(p, x, y):
        return smooth(.075, .012, y - x) * (p[:, 1] > .84 - D)
    @paint('shell', relief=lambda c, p: .0046 * fbm(p * 21, 4, 3) - .0050 * smooth(.09, .0, (lambda a: a[1] - a[0])(cells(p * 10, 6))))
    def plates(c):
        p = c.p
        x, y, k = shell.split(p)
        p = p + arr(0, D, 0)
        n, m = fbm(p * 5, 4, 1), fbm(p * 34, 3, 6)
        rings = .5 + .5 * np.sin(x * 95 + 3 * n)
        col = mix(rgb('#1b1716'), rgb('#4a3d35'), smooth(.30, .70, n))
        col = mix(col, rgb('#7d6856'), rings * smooth(.05, .3, x) * (.02 + .10 * m))
        col = mix(col, rgb('#a88f76'), smooth(.05, .5, c.bent) * .75)
        col = mix(col, rgb('#0e0b0b'), smooth(.0, -.4, c.bent) * .85)
        # Molten rock shows between the plates and through the cracks in them.
        s, t = cells(p * 10, 6)
        g = seam(c.p, x, y) * (.35 + .65 * smooth(.32, .62, fbm(p * 4, 3, 14)))
        g = np.maximum(g, .8 * smooth(.055, .0, t - s) * smooth(.52, .68, fbm(p * 2.6, 3, 24)) * (p[:, 1] > .9))
        col = mix(col, LAVA * .7, smooth(.17, .02, y - x) * .45 * (p[:, 1] > .86))
        col = mix(col, mix(LAVA, LAVA2, smooth(.5, 1, g)), smooth(.15, .6, g))
        belly = smooth(.86, .80, p[:, 1])
        col = mix(col, mix(rgb('#5b4632'), rgb('#9a7d58'), n), belly * .8)
        return col * (.72 + .5 * m)[:, None], .70 + .14 * m, 0, np.clip(g * 1.05 * (1 - belly), 0, 1)
    def scales(c, p):
        a, b = cells(p * arr(20, 23, 20), 3)
        return .0085 * smooth(.02, .30, b - a) + .0018 * fbm(p * 60, 3, 2)
    @paint('skin', relief=scales)
    def hide(c):
        p = c.p
        a, b = cells(p * arr(20, 23, 20), 3)
        n, m = fbm(p * 6, 3, 1), fbm(p * 45, 3, 6)
        col = mix(rgb('#2a211e'), rgb('#5b4639'), smooth(.32, .68, n))
        col = mix(col, rgb('#927560'), smooth(.12, .5, b - a) * .45 + smooth(.05, .5, c.bent) * .4)
        hot = smooth(.46, .66, fbm(p * 3.4, 3, 14)) * (.35 + .65 * smooth(1.0, .30, p[:, 1]) + .5 * smooth(.95, .75, np.abs(p[:, 2])) * smooth(.55, .8, p[:, 1]))
        g = smooth(.10, .0, b - a) * np.clip(hot, 0, 1)
        col = mix(col, rgb('#100c0c'), smooth(.12, .0, b - a) * .8)
        col = mix(col, mix(LAVA, LAVA2, g), smooth(.12, .5, g))
        return col * (.76 + .45 * m)[:, None], .66 + .12 * m, 0, np.clip(g * .95, 0, 1)
    paint('basalt', relief=lambda c, p: .0040 * fbm(p * 26, 4, 3) + .0016 * strands(c, p, 90))(horny('#4a1c0e', '#241c1b', '#6b5a50'))
    paint('beak', relief=horn_relief)(horny('#4b3a2c', '#2a201b', '#15100f'))
    paint('claw', relief=horn_relief)(horny('#4a3a30', '#8a745c', '#cdb891'))
    eye('eye', '#ffb03a', '#c2330c', (.74, .16, .65), .9, (.38, 1.2), .93)
    c = Clay('body', (0, 0, -1.72), (1.20, 2.12, 1.90), .0088, faces=11500)
    H = Head(c, (0, 1.02 - D, 1.45), .10, 1.30)
    egg = lambda p, r, b, k=.04, t=(0, 0, 0), kd='skin': c.add(Egg(low(p), r, t), b, kd, k)
    run = lambda pts, r, b, k=.03, kd='skin', flat=1., side=(0, 0, 1): c.add(Chain([low(p) for p in pts], r, flat, side), b, kd, k)
    egg((0, .80, -.08), (.78, .24, 1.02), 'root', .05)
    pillars(c, low)
    # Shields of horn down the front of the forelegs.
    q = random.Random(9)
    for i in range(9):
        t = i / 8
        p = np.array([np.interp(t, (0, .5, 1), v) for v in ((.76, .84, .88), (.66, .44, .20), (.80, .83, .92))])
        s = 1.15 - .45 * t
        run([tuple(p + arr((i % 3 - 1) * .075, 0, -.02)), tuple(p + arr((i % 3 - 1) * .085, .010, .045 * s)), tuple(p + arr((i % 3 - 1) * .09, .055 * s, .085 * s))], (.050 * s, .036 * s, .002), 'uFL' if t < .3 else 'lFL', .012, 'basalt')
    # Neck and head: a hooked beak, a brow of horn.
    run([(0, .80, .74), (0, .83, .98), (0, .92, 1.20), (0, .985, 1.36)], (.250, .225, .190, .175), ['root', 'neck', 'neck', 'head'], .05)
    for i in range(5):
        z = .96 + i * .078
        run([(-.20, .74 + i * .036, z), (-.12, .69 + i * .040, z + .01), (0, .672 + i * .041, z + .015), (.12, .69 + i * .040, z + .01), (.20, .74 + i * .036, z)], (.012, .021, .024, .021, .012), 'neck', .018)
    H.egg((0, .030, -.020), (.165, .118, .185), k=.04, kind='skin')
    H.run([(0, .044, .06), (0, .030, .16), (0, .002, .225)], (.108, .088, .058), k=.03, kind='skin')
    H.run([(.076, .012, .08), (.066, -.002, .16), (.030, -.008, .235)], (.058, .048, .034), k=.02, kind='skin')
    H.run([(0, .050, .160), (0, .034, .238), (0, -.022, .275), (0, -.082, .262)], (.062, .052, .034, .003), k=.010, kind='beak')
    H.run([(.115, -.022, .04), (.088, -.030, .15), (.040, -.034, .232), (.0, -.040, .262)], (.018, .026, .026, .026), k=.008, kind='beak')
    H.run([(.115, -.062, -.03), (.092, -.090, .08), (.046, -.096, .18), (0, -.094, .222)], (.056, .046, .036, .032), ['head', 'jaw', 'jaw', 'jaw', 'jaw'], .018, 'skin')
    H.run([(.090, -.066, .08), (.046, -.070, .18), (0, -.062, .226)], (.016, .018, .020), 'jaw', .006, 'beak')
    H.egg((0, -.070, .08), (.070, .020, .110), 'jaw', .012, 'mouth')
    H.cut((.020, .050, .285), (.010, .010, .020), k=.004, kind='mouth')
    H.run([(.050, .098, .110), (.100, .104, .085), (.146, .082, .015), (.160, .064, -.060)], (.026, .040, .034, .018), k=.016, kind='basalt')
    H.cut((.128, .046, .090), (.032, .024, .040), (0, .75, .15), .012)
    H.egg((.106, .046, .078), (.034,) * 3, k=0, kind='eye')
    H.run([(.086, .044, .122), (.122, .068, .102), (.146, .052, .060)], (.010, .014, .008), k=.006, kind='skin')
    H.run([(.086, .034, .122), (.124, .018, .100), (.146, .038, .060)], (.009, .013, .008), k=.006, kind='skin')
    c.add(Chain([H(.105, .105, -.030), H(.165, .165, -.120), H(.195, .195, -.240), H(.180, .255, -.340)], [.046, .042, .028, .002], n=20, ridges=(10, .14)), 'head', 'basalt', .010)
    c.add(Chain([H(.150, .030, -.080), H(.215, .040, -.150), H(.255, .070, -.225)], [.032, .024, .0015], n=12, ridges=(5, .12)), 'head', 'basalt', .008)
    c.add(Chain([H(.130, -.055, -.050), H(.180, -.075, -.110), H(.210, -.065, -.170)], [.026, .018, .0015]), 'head', 'basalt', .008)
    c.add(Chain([H(0, .085, .185), H(0, .135, .195), H(0, .175, .165)], [.034, .022, .0015], n=10, ridges=(4, .12)), 'head', 'basalt', .008)
    # Tail with a ridge of knobs.
    run([(0, .74, -1.02), (0, .64, -1.20), (0, .56, -1.40), (0, .48, -1.62)], (.150, .105, .062, .010), ['root', 't0', 't1', 't2', 't2'], .04)
    for i in range(5):
        z, y, s = -1.20 - i * .085, .74 - i * .046, 1 - i * .14
        run([(0, y - .03, z), (0, y + .035 * s, z - .02), (0, y + .085 * s, z - .07 * s)], (.036 * s, .026 * s, .0015), 't0' if i < 2 else 't1' if i < 4 else 't2', .008, 'basalt')
    c.add(shell, 'root', 'shell', .020)
    # A peak on every plate along the back.
    for i, p in enumerate(shell.plates[:13]):
        if p[0] < -.01:
            continue
        at = land(c, tuple(shell.c), p * shell.s, 1.6)
        n = unit(p / shell.s)
        s = (1.0, 1.25, 1.35, 1.2, .9, .8, .8, .95, .95, .95, .95, .8, .8)[i] * (1 if i < 5 else .82)
        d = unit(n + arr(0, .5, -.25))
        c.add(Chain([at - n * .06, at + n * .06 * s, at + n * .11 * s + d * .06 * s, at + d * .235 * s], [.105 * s, .078 * s, .045 * s, .002], n=16, ridges=(5, .08)), 'root', 'basalt', .035)
    # The leader is a hill: crags on every plate round a crater, and a fire that never goes out.
    g = Clay('hill', (0, 1.05 - D, -1.42), (1.10, 2.72 - D, 1.20), .0098, faces=4600, room=.8)
    g.lord = True
    paint('crag', relief=chipped)(lambda c: molten(c))
    def molten(c):
        p = c.p
        n, m = fbm(p * 6, 4, 1), fbm(p * 38, 3, 6)
        s, t = cells(p * 7, 8)
        col = mix(rgb('#17120f'), rgb('#4b3d35'), smooth(.32, .70, n))
        col = mix(col, rgb('#97806c'), smooth(.05, .5, c.bent) * .85)
        g_ = smooth(.055, .0, t - s) * smooth(.40, .62, fbm(p * 2.8, 3, 14))
        well = smooth(.21, .16, np.hypot(p[:, 0], p[:, 2] + .10)) * smooth(1.80, 1.90, p[:, 1] + D)
        g_ = np.maximum(g_, well)
        col = mix(col, mix(LAVA, LAVA2, smooth(.5, 1, g_)), smooth(.15, .6, g_))
        return col * (.72 + .5 * m)[:, None], .8, 0, np.clip(g_ * 1.1, 0, 1)
    peak = arr(0, 1.72 - D, -.10)
    g.add(Chain([peak - arr(0, .20, 0), peak + arr(0, .12, 0), peak + arr(0, .32, 0)], [.46, .33, .22], n=10), 'root', 'crag', .05)
    g.cut(Chain([peak + arr(0, .20, 0), peak + arr(0, .52, 0)], [.13, .19]), .02)
    for i in range(26):
        a = i * 2.399
        r = .24 + .80 * (i / 26) ** .8
        x, z = abs(math.sin(a)) * r * .88, math.cos(a) * r * 1.05 - .10
        dome = 1.70 - D - .62 * (r / 1.0) ** 2.2
        s = q.uniform(.8, 1.2) * (1.35 - .55 * r)
        d = unit(arr(x * .55, 1, (z + .1) * .40))
        at = arr(x, dome, z)
        g.add(Crystal(at - d * .14, at + d * .54 * s, .115 * s, .8, .55, q.uniform(0, 1)), 'root', 'crag', .03)
    finish('tortoise', OUT, boned(J, up), [c, g], look=lambda p: 1.6 if p[2] > 1.18 else .92 if abs(p[2]) < 1.1 and p[1] > .7 else 1)


# Feathers. ---------------------------------------------------------------------------------------------------
def lerp(a, b, t):
    return a + (b - a) * t


def barbs(c):
    """One feather: a quill down the middle and barbs that sweep from it."""
    x = np.abs(c.u - .5) * 2
    return noise(np.stack([c.v * 95 - x * 9, c.u * 0, c.p[:, 0] * 3], -1), 3), smooth(.10, .02, x)


def vane(name, colour, glow=lambda c, x: 0., rough=.55):
    def relief(c, p):
        # Only the page knows how the barbs run; in space they are drawn from the same lines.
        x = np.abs(c.u - .5) * 2
        return .0010 * noise(np.stack([c.v * 95 - x * 9, c.u * 0, p[:, 0] * 3], -1), 3) + .0016 * smooth(.10, .02, x)
    @paint(name, relief=relief)
    def rule(c):
        b, quill = barbs(c)
        col = colour(c) * (.80 + .30 * b)[:, None]
        split = smooth(.80, .86, noise(np.stack([c.v * 17, np.sign(c.u - .5) * 3, c.p[:, 0] * 9], -1), 8)) * smooth(.3, .9, np.abs(c.u - .5) * 2)
        col = mix(col, col * .5, split * .6)
        return mix(col, colour(c) * .4 + .45, quill * .55), rough, 0, glow(c, quill)


def plumage(parts):
    """Gives back a tool that lays one feather after another and keeps them in `parts`."""
    def feather(at, way, long, wide, bones, kind, bend=.10, lie=(0, 1, 0), twist=0., tip=.30, twin=True, room=.55, nv=6, sweep=(0, 0, 0), shape=None):
        at, way, sweep = arr(*at), unit(arr(*way)), arr(*sweep)
        up_ = unit(arr(*lie) - way * float(way @ arr(*lie)))
        out = np.cross(up_, way)
        up_, out = up_ * math.cos(twist) + out * math.sin(twist), out * math.cos(twist) - up_ * math.sin(twist)
        def fn(u, v):
            x = (u - .5) * 2
            w = wide * (shape(v) if shape else np.minimum(1, .35 + v * 3.2) * np.sqrt(np.clip(1 - np.clip((v - (1 - tip)) / tip, 0, 1) ** 2.2, .0004, 1)))
            mid = at + way * (long * v)[..., None] - up_ * (bend * long * v * v)[..., None] + sweep * (v * v)[..., None]
            return (mid + out * (x * w)[..., None] - up_ * (x * x * w * .22)[..., None]).astype(np.float32)
        hold = bones if callable(bones) else (lambda u, v: {b: np.full_like(u, s) for b, s in bones.items()})
        parts.append(Sheet(f'f{len(parts)}', fn, 2, nv, hold, kind, .0026, twin, room, True))
        return parts[-1]
    return feather


def trailing(u, v):
    """How a long plume hangs on the bones of the train."""
    d = {'tail': np.clip(1 - v * 3, 0, 1) + 1e-4, 'pl0': np.clip(1 - np.abs(v - .33) * 3, 0, 1), 'pl1': np.clip(1 - np.abs(v - .62) * 3.2, 0, 1), 'pl2': np.clip((v - .62) * 3, 0, 1)}
    s = sum(d.values())
    return {a: b / s for a, b in d.items()}


# Stormwing Crane. ----------------------------------------------------------------------------------------------
CRANE_UP = dict(root=None, chest='root', n1='chest', n2='n1', head='n2', jaw='head', tail='root', w1L='chest', w2L='w1L', w3L='w2L', legL='root', shinL='legL', footL='shinL', pl0='tail', pl1='pl0', pl2='pl1')


def crane():
    J = dict(root=(0, 1.00, -.16), chest=(0, 1.03, .12), n1=(0, 1.09, .40), n2=(0, 1.26, .64), head=(0, 1.40, .86), jaw=(0, 1.392, .90), tail=(0, 1.00, -.50),
             w1L=(.115, 1.09, .14), w2L=(.52, 1.17, -.02), w3L=(.98, 1.20, .15), legL=(.065, .90, -.30), shinL=(.080, .84, -.62), footL=(.080, .80, -1.06), pl0=(0, 1.0, -.58), pl1=(0, .97, -1.05), pl2=(0, .92, -1.55))
    n4 = lambda c: fbm(c.p * 5, 3, 2)
    vane('primary', lambda c: mix(mix(rgb('#e8edf6'), rgb('#3b5fa6'), smooth(.16, .50, c.v + .1 * (n4(c) - .5))), rgb('#0f1c44'), smooth(.55, .95, c.v)), lambda c, x: np.clip(x * smooth(.25, .6, c.v) * .85 + .22 * smooth(.86, 1., c.v), 0, 1))
    vane('secondary', lambda c: mix(rgb('#23283c'), rgb('#0c0e18'), smooth(.2, .8, c.v)), lambda c, x: x * smooth(.5, .9, c.v) * .35)
    vane('covert', lambda c: mix(rgb('#c3ccdb'), rgb('#fbfcff'), smooth(.1, .7, c.v)))
    vane('plume', lambda c: mix(mix(rgb('#f4f7ff'), rgb('#7fb4ee'), smooth(.35, .75, c.v)), rgb('#2850b4'), smooth(.78, .98, c.v)), lambda c, x: np.clip(x * .6 * smooth(.2, .6, c.v) + .55 * smooth(.80, .95, c.v), 0, 1))
    def down_relief(c, p):
        a, b = cells(p * arr(42, 42, 24), 3)
        return .0032 * smooth(.0, .5, b - a) + .0012 * combed(p, [((0, -.1, -1), 1)], 170, .06)
    @paint('down', relief=down_relief)
    def down(c):
        p = c.p
        n = fbm(p * 8, 3, 2)
        a, b = cells(p * arr(42, 42, 24), 3)
        col = mix(rgb('#dfe4ee'), rgb('#fdfdff'), smooth(.3, .7, n)) * (.84 + .18 * smooth(.0, .45, b - a))[:, None]
        # A black throat, a white nape, a crown like a drop of blood.
        neck = smooth(.46, .56, p[:, 2] + .06 * (n - .5))
        nape = smooth(.30, .85, c.n[:, 1] - .15 * c.n[:, 2]) * smooth(.98, .82, p[:, 2])
        col = mix(col, rgb('#14151c') * (1 + 1.1 * n)[:, None], neck * (1 - nape * .0))
        cheek = smooth(.050, .036, np.linalg.norm((p - arr(.028, 1.415, .845)) * arr(.6, 1, .55), axis=1))
        col = mix(col, rgb('#f4f5fa'), cheek)
        crown = smooth(1.432, 1.440, p[:, 1] - .05 * (p[:, 2] - .92)) * smooth(.835, .855, p[:, 2]) * smooth(1.0, .985, p[:, 2])
        col = mix(col, rgb('#d3181f'), crown)
        return mix(col, col * .5, smooth(.0, -.4, c.bent) * .5), .62, 0, crown * .28
    paint('bill', relief=horn_relief)(horny('#4b5560', '#8b8f7c', '#d6d3b4'))
    paint('shank', relief=lambda c, p: .0010 * smooth(.0, .3, np.abs((c.t * 60) % 1 - .5)))(lambda c: (mix(rgb('#14151a'), rgb('#4a5060'), smooth(.0, .5, c.bent) * .7 + .2 * fbm(c.p * 50, 2, 3)), .5, 0, 0))
    eye('eye', '#7fd0ff', '#1c3a7a', (.95, .05, .30), .8, (1, 1), .94)
    c = Clay('body', (0, .60, -1.36), (1.32, 1.56, 1.34), .0046, faces=6600)
    H = Head(c, (0, 1.408, .895), .10)
    run = lambda pts, r, b, k=.014, kd='down', flat=1., side=(0, 0, 1): c.add(Chain(pts, r, flat, side), b, kd, k)
    run([(0, 1.05, .36), (0, 1.01, .16), (0, .985, -.08), (0, .99, -.32), (0, 1.00, -.54)], (.085, .150, .162, .112, .040), ['chest', 'chest', 'root', 'root', 'tail'], .03)
    run([(.045, .98, .26), (.060, .93, .08), (.040, .90, -.14)], (.075, .080, .060), ['chest', 'chest', 'root'], .03)
    # A long neck in a slow curve, thickest where it leaves the breast.
    run([(0, 1.055, .32), (0, 1.095, .46), (0, 1.19, .575), (0, 1.29, .665), (0, 1.365, .755), (0, 1.402, .86)], (.078, .056, .042, .036, .034, .036), ['chest', 'n1', 'n1', 'n2', 'n2', 'head'], .03)
    H.egg((0, .006, -.006), (.036, .038, .062), k=.012, kind='down')
    H.run([(0, .004, .038), (0, -.002, .12), (0, -.012, .22), (0, -.022, .315)], (.0215, .0150, .0095, .0016), k=.008, kind='bill')
    H.run([(0, -.014, .036), (0, -.019, .12), (0, -.024, .21), (0, -.026, .296)], (.0145, .0105, .0070, .0014), 'jaw', .003, 'bill')
    H.egg((.0285, .010, .012), (.0092,) * 3, k=0, kind='eye')
    H.run([(.0230, .0195, .026), (.0330, .0200, .010), (.0300, .0170, -.008)], (.0030, .0040, .0026), k=.004, kind='down')
    # Legs trail behind it, as thin as reeds.
    run([(.060, .92, -.28), (.072, .87, -.47), (.080, .84, -.62)], (.052, .032, .0155), ['root', 'legL', 'legL', 'shinL'], .02)
    run([(.080, .842, -.615), (.081, .82, -.84), (.080, .80, -1.06)], (.0145, .0105, .0115), ['legL', 'shinL', 'shinL', 'footL'], .006, 'shank')
    c.add(Egg((.080, .840, -.620), (.017, .019, .020)), 'shinL', 'shank', .006)
    for x, l in ((-.045, .13), (0, .155), (.045, .13)):
        run([(.080, .800, -1.06), (.080 + x * .5, .788, -1.06 - l * .55), (.080 + x * 1.1, .770, -1.06 - l)], (.0095, .0078, .0060), 'footL', .003, 'shank')
        run([(.080 + x * 1.1, .770, -1.06 - l), (.080 + x * 1.25, .752, -1.095 - l)], (.0058, .0006), 'footL', .001, 'claw')
    run([(.080, .800, -1.05), (.080, .765, -1.040)], (.0075, .004), 'footL', .003, 'shank')
    # The arm of the wing under its small feathers.
    sh, el, wr, tip = arr(*J['w1L']), arr(*J['w2L']), arr(*J['w3L']), arr(1.30, 1.20, .07)
    run([tuple(sh + arr(-.04, -.02, 0)), tuple((sh + el) / 2 + arr(0, .012, .035)), tuple(el + arr(0, .004, .02))], (.080, .060, .046), ['chest', 'w1L', 'w1L', 'w2L'], .03, flat=.62, side=(0, 1, 0))
    run([tuple(el + arr(0, .004, .02)), tuple((el + wr) / 2 + arr(0, .012, .02)), tuple(wr)], (.046, .046, .036), ['w1L', 'w2L', 'w2L', 'w3L'], .02, flat=.55, side=(0, 1, 0))
    run([tuple(wr), tuple((wr + tip) / 2 + arr(0, .008, .012)), tuple(tip)], (.036, .028, .006), 'w3L', .012, flat=.5, side=(0, 1, 0))
    run([tuple(wr + arr(-.02, 0, .02)), tuple(wr + arr(.07, .012, .065))], (.018, .003), 'w3L', .006, flat=.6, side=(0, 1, 0))
    # Feathers, one by one. Each lies a little over the next.
    parts = [c]
    feather = plumage(parts)
    for i in range(10):
        t = i / 9
        a = lerp(1.62, .10, t ** .9)
        feather(lerp(wr, tip, t) + arr(0, -.006 - .0022 * i, -.012), (math.cos(a), .02, -math.sin(a)), lerp(.62, .94, math.sin(t * 2.2) ** .8 if t < 1 else .81), .050, {'w3L': 1}, 'primary', .07, tip=.42, sweep=(0, .02, -.10 * t))
    for i in range(13):
        t = (i + .5) / 13
        on = lerp(wr, el, t * 1.75) if t * 1.75 < 1 else lerp(el, sh, (t * 1.75 - 1) / .75)
        s = float(smooth(.38, .72, arr(t))[0])
        a = lerp(1.62, 1.50, t)
        feather(on + arr(0, -.004 + .0016 * i, -.02), (math.cos(a) * (1 - t * .8), .0, -math.sin(a)), lerp(.60, .47, t), .058, {'w3L': max(0, .35 - t * 2) + 1e-4, 'w2L': (1 - s) * (1 - max(0, .35 - t * 2)), 'w1L': s * (1 - max(0, .35 - t * 2)) + 1e-4}, 'secondary', .10, tip=.24)
    for row, (long, wide, dy, dz) in enumerate(((.30, .046, .016, -.006), (.17, .040, .030, .012))):
        for i in range(15):
            t = i / 14
            u = t * 2.3
            on, w = (lerp(tip, wr, u / .55), {'w3L': 1}) if u < .55 else (lerp(wr, el, (u - .55) / .85), {'w2L': 1}) if u < 1.4 else (lerp(el, sh, (u - 1.4) / .9), {'w1L': 1})
            a = float(np.interp(u, (0, .55, 1.0, 2.3), (.55, 1.30, 1.58, 1.56)))
            k = float(np.interp(t, (0, .2, 1), (.75, 1, .95)))
            feather(on + arr(0, dy, dz), (math.cos(a), .02, -math.sin(a)), long * k, wide, w, 'covert', .16, tip=.40, nv=4, room=.45)
        for i in range(9):
            t = (i + .5) / 9
            if row:
                break
            on, w = (lerp(wr, el, t * 1.8), 'w2L') if t * 1.8 < 1 else (lerp(el, sh, (t * 1.8 - 1) / .8), 'w1L')
            feather(on + arr(0, -.026, -.01), (0, -.03, -1), .30, .050, {w: 1}, 'covert', -.02, (0, -1, 0), tip=.40, nv=4, room=.35)
    # Tail: a white fan, and long plumes that every one of them trails.
    for i in range(5):
        a = i * .20
        feather((.010 + .010 * i, 1.008 - .003 * i, -.46), (math.sin(a), -.03, -math.cos(a)), .42 - .02 * i, .046, {'tail': 1}, 'covert', .06, tip=.34)
    feather((.030, 1.016, -.44), (.10, .02, -1), 1.05, .034, trailing, 'plume', .10, tip=.22, nv=12, room=.7)
    # The leader: a train like a phoenix's and a crest of lightning.
    for i, (x, l, y) in enumerate(((.012, 1.95, 1.026), (.055, 1.72, 1.020), (.095, 1.45, 1.012))):
        feather((x, y, -.42), (x * 2.2, .06, -1), l, .052 - .006 * i, trailing, 'plume', .07, tip=.16, nv=16, room=.8).lord = True
    for i in range(4):
        b = H(.006 + .006 * i, .036 - .004 * i, .020 - .026 * i)
        feather(tuple(b), (.10 + .10 * i, .75 - .10 * i, -1), .30 - .035 * i, .013, {'head': 1}, 'plume', -.22, (0, 1, .4), tip=.3, nv=8, room=.6).lord = True
    finish('crane', OUT, boned(J, CRANE_UP), parts, look=lambda p: 1.9 if p[2] > .78 else 1.)


# Frostjade Ape. --------------------------------------------------------------------------------------------------
def ape():
    F = Figure(S=1.20, hunch=(.30, .34), wide=1.40, upper=.47, fore=.47, leg=.80, spread=.36, bend=.10, arms=1.50, chest=1.32, legs=1.22, neck=1.35, belly=.55, head=1.16, nod=.02, jut=.085, stance=2.0, hands=1.50, crouch=.06)
    S = F.S
    chest, head = F.J['chest'], F.HC
    arm = lambda p: smooth(.30, .42, p[:, 0] - .35 * np.clip(p[:, 1] - chest[1], 0, 1))
    ways = lambda p: [((.05, -1, -.15), 1 - arm(p)), (tuple(F.J['handL'] - F.J['uArmL']), arm(p))]
    def coat(c):
        p = c.p
        n = fbm(p * 6, 3, 2)
        col = mix(rgb('#b9c2cf'), rgb('#eef3f8'), smooth(.32, .66, n))
        col = mix(col, rgb('#8a9bb4'), smooth(.75, .25, p[:, 1]) * .55)
        # Slate skin on the breast and the belly, rimmed with short hair.
        f = np.hypot(p[:, 0] / .235, (p[:, 1] - (chest[1] - .02)) / .30)
        bare = smooth(1.05, .80, f + .35 * (n - .5)) * smooth(.15, .45, c.n[:, 2])
        return mix(col, mix(rgb('#3f4b60'), rgb('#7486a0'), smooth(-.05, .4, c.bent) * .8 + .2 * n), bare)
    pelt('fur', coat, ways, 190, 46, 1.)
    def leathery(c, p):
        return pores(c, p) * 1.3 + .0016 * noise(p * arr(40, 130, 40), 6)
    @paint('hide', relief=leathery)
    def hide(c):
        n = fbm(c.p * 14, 3, 2)
        col = mix(rgb('#3a465a'), rgb('#6f829d'), smooth(.0, .5, c.bent) * .75 + .3 * n)
        col = mix(col, rgb('#1c2331'), smooth(.0, -.35, c.bent) * .85)
        return col * (.85 + .3 * n)[:, None], .46 + .14 * n, 0, 0
    paint('shag', relief=hairs)(mane('#8b98ab', '#d3dce7', '#ffffff'))
    AIRY.update(shag=.80, fur=.60)
    paint('claw', relief=horn_relief)(horny('#2a3140', '#171b25', '#0c0e14'))
    @paint('jade', relief=lambda c, p: .0012 * fbm(p * 40, 3, 3))
    def jade(c):
        n = fbm(c.p * 13, 3, 4)
        v = smooth(.035, .0, np.abs(fbm(c.p * 9, 3, 12) - .5))
        col = mix(rgb('#2f9aa0'), rgb('#c8fff6'), smooth(.15, .95, c.t) * .8 + .25 * smooth(.0, .5, c.bent))
        col = mix(col, rgb('#eafffb'), v * .5 + smooth(.2, .6, c.bent) * .4)
        return col * (.8 + .35 * n)[:, None], .16 + .12 * n, 0, np.clip(.36 + .60 * smooth(.35, 1., c.t) * n * 1.5 + .25 * v, 0, .95)
    eye('eye', '#a8fbff', '#1b7f96', (.10, .0, 1.), .95, (1, 1), .97)
    c = Clay('body', (0, 0, -.72), (1.10, 2.30, .92), .0062, faces=11800)
    F.trunk(c, kind='fur').arm(c, kind='fur').hand(c, (.85, 1.05, .75), .07, .030, kind='hide').leg_(c, kind='fur').foot(c, 5, .026, kind='hide', size=1.32)
    face(c, F, kind='hide', eye='eye', muzzle=.044, brow=1.55, nose=1.05, tusk=.0, fang=.030, jaw=1.22, ear=.0, cheek=1.15, wide=1.10, grin=.052, open_=1.15, slant=.9)
    H, k = F.H, F.S * F.head
    EYES['eye'] = H(.0345, .007, .080)
    # Fur, lock by lock: a mane round the face, a cape over the shoulders, sleeves and trousers.
    q, rows = random.Random(8), []
    for i in range(110):
        a = q.uniform(0, math.pi)
        r = q.random()
        up_, x = math.cos(a), math.sin(a)
        b = H(.084 * x * 1.08, .014 + .112 * up_, .026 - .085 * r)
        d = unit(arr(x * .8, up_ * .75, -.12 - .5 * r))
        l = q.uniform(.085, .15) * (1 + .75 * smooth(.2, -.9, arr(up_))[0])
        rows.append(([b - d * .03, b + d * l * .5 + arr(0, -.10 * l, 0), b + d * l * .85 + arr(0, -.55 * l, -.18 * l)], q.uniform(.017, .025), 'head'))
    for i in range(110):
        a, u = q.uniform(0, math.pi / 2), q.uniform(-.75, 1)
        d = unit(arr(math.sin(a) * .95, u, -math.cos(a)))
        b = land(c, tuple(H(0, .02, -.02)), d, .5)
        l = q.uniform(.10, .16)
        rows.append(([b - d * .03, b + d * l * .32 + arr(0, -.42 * l, -.05 * l), b + d * l * .26 + arr(0, -1.05 * l, -.10 * l)], q.uniform(.019, .027), 'head' if u > -.35 else 'neck'))
    neck_ = F.J['neck']
    for i in range(190):
        t, a = q.random() ** .8, q.uniform(0, math.pi)
        o = arr(0, neck_[1] + .02, neck_[2] - .02) * (1 - t) + arr(0, F.J['spine'][1] - .06, F.J['spine'][2]) * t
        d = unit(arr(math.sin(a), .55 * (1 - t), -math.cos(a) * 1.0))
        if d[2] > .35 and t > .12:
            continue
        b = land(c, o, d, .8)
        if b[0] > .42:
            continue
        l = q.uniform(.13, .21)
        rows.append(([b - d * .025, b + d * l * .34 + arr(0, -l * .45, 0), b + d * l * .24 + arr(0, -l * 1.1, -.1 * l)], q.uniform(.020, .030), 'neck' if t < .08 else 'chest' if t < .62 else 'spine'))
    for a_, b_, bones, n, r0, r1, t0, t1, l0 in (('uArmL', 'fArmL', ['clavL', 'uArmL'], 74, .30, .30, -.15, 1.0, .15), ('fArmL', 'handL', ['fArmL'], 92, .3, .3, .0, .90, .17), ('thighL', 'shinL', ['thighL'], 70, .35, .3, .12, 1.0, .12), ('shinL', 'footL', ['shinL'], 60, .3, .3, .0, .90, .11)):
        A, B = F.J[a_], F.J[b_]
        L = F.limb(a_, b_)
        w = unit(B - A)
        for i in range(n):
            t, a = q.uniform(t0, t1), q.uniform(0, TAU)
            o = A + (B - A) * t
            d = unit(L(t, math.cos(a), math.sin(a)) - o)
            if d[0] < -.45:
                continue
            b = land(c, o, d, r0)
            l = q.uniform(.8, 1.25) * l0
            end = arr(0, -.35, 0)
            rows.append(([b - d * .02, b + d * l * .30 + w * l * .5, b + d * l * .30 + w * l * 1.0 + end * l * .4], q.uniform(.017, .025), bones[min(len(bones) - 1, int(t > .12))]))
    rows = [r for r in rows if r[0][0][0] > -.02]
    locks(c, rows, 'shag', .005, .55)
    # Jade has grown out of the shoulders and the spine like icicles turned upwards.
    g = Clay('jade', (0, .60, -1.10), (.98, 2.75, .62), .0058, faces=2300, room=.7)
    spars = [(-.10, 1.35, -.35, 1.), (-.02, 1.05, -.05, 1.25), (.10, 1.15, .28, .85), (.16, .8, -.30, .9), (.26, .75, .05, .75)]
    A = F.limb('uArmL', 'fArmL')
    for t, a, z, s in spars:
        o = A(t, 0, 0)
        d = unit(arr(math.cos(a), math.sin(a), z))
        b = land(c, o, d, .4)
        g.add(Crystal(b - d * .07, b + d * .23 * s, .040 * s, .75, .45, q.uniform(0, 1)), 'uArmL' if t > .0 else 'clavL', 'jade', .004)
    for i in range(7):
        t = i / 6
        o = arr(0, neck_[1], neck_[2]) * (1 - t) + arr(0, F.J['spine'][1], F.J['spine'][2]) * t
        for x in ((.0,) if i % 2 else (.075,)):
            d = unit(arr(x * 4, .75 - .5 * t, -1))
            b = land(c, o + arr(x, 0, 0), d, .8)
            s = (.8, 1.15, 1.25, 1.2, 1., .8, .6)[i]
            g.add(Crystal(b - d * .07, b + d * .25 * s, .042 * s, .75, .45, q.uniform(0, 1)), 'chest' if t < .62 else 'spine', 'jade', .004)
    G = F.limb('fArmL', 'handL')
    for t, a, s in ((.18, -.5, .85), (.36, .2, .75), (.55, -.3, .6)):
        o = G(t, 0, 0)
        d = unit(G(t, math.cos(a), math.sin(a)) - o + arr(0, .25, 0))
        b = land(c, o, d, .3)
        g.add(Crystal(b - d * .06, b + d * .17 * s, .032 * s, .75, .45, q.uniform(0, 1)), 'fArmL', 'jade', .004)
    # The king wears horns of ice and a whole mountain ridge.
    m = Clay('king', (0, .80, -1.30), (1.20, 3.00, .80), .0070, faces=3400, room=.8)
    m.lord = True
    m.add(Chain([H(.070, .080, -.010), H(.150, .120, -.020), H(.225, .190, .010), H(.245, .310, .060), H(.205, .420, .110)], [.040 * k, .044 * k, .037 * k, .025 * k, .002 * k], n=26, ridges=(12, .15)), 'head', 'jade', .006)
    m.add(Chain([H(.040, .108, .040), H(.062, .165, .050), H(.066, .225, .030)], [.020 * k, .015 * k, .0015 * k], n=12, ridges=(5, .12)), 'head', 'jade', .005)
    for t, a, z, s in ((-.16, 1.5, -.55, 1.25), (-.06, 1.2, -.15, 1.7), (.02, .95, .20, 1.35), (.12, .75, -.12, 1.45), (.24, .55, .22, 1.), (.22, .5, -.45, 1.1)):
        o = A(t, 0, 0)
        d = unit(arr(math.cos(a), math.sin(a), z))
        b = land(c, o, d, .4)
        m.add(Crystal(b - d * .09, b + d * .34 * s, .062 * s, .75, .42, q.uniform(0, 1)), 'uArmL' if t > .0 else 'clavL', 'jade', .005)
    for i in range(10):
        t = i / 9
        o = arr(0, neck_[1], neck_[2]) * (1 - t) + arr(0, F.J['spine'][1], F.J['spine'][2]) * t
        x = (.0, .13, .06)[i % 3]
        d = unit(arr(x * 3.4, .95 - .6 * t, -1))
        b = land(c, o + arr(x, 0, 0), d, .8)
        s = np.interp(t, (0, .35, 1), (1.1, 1.7, .8))
        m.add(Crystal(b - d * .09, b + d * .34 * s, .058 * s, .75, .42, q.uniform(0, 1)), 'chest' if t < .62 else 'spine', 'jade', .005)
    finish('ape', OUT, F.bones(), [c, g, m], look=lambda p: 1.8 if p[1] > neck_[1] and p[2] > .10 and abs(p[0]) < .22 else 1)


ALL = dict(boar=boar, fox=fox, tortoise=tortoise, crane=crane, ape=ape)
if __name__ == '__main__':
    ALL[WHO]()
