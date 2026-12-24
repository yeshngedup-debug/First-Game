"""Sculpts, paints and rigs the demons, one GLB each.

    blender -b --factory-startup --python art/demons.py -- brute src/assets/brute.glb

DRAFT=1 is quick and coarse, LOOK=sheet.jpg photographs the result. The bodies come from art/anatomy.py and the kit from
art/flesh.py; src/entities/fiend.ts moves them. Beasts of the pit have scorched hides that glow through their cracks,
the guardians of the underworld painted skin, white manes and gold.
"""
import math
import os
import random
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from anatomy import Figure, ease
from flesh import Chain, Clay, Dome, Egg, Sheet, Shell, Slab, arr, cells, fbm, finish, mix, noise, paint, rgb, say, smooth, strands, unit

WHO, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
TAU = math.tau
bpy.ops.wm.read_factory_settings(use_empty=True)


# Stuff. ----------------------------------------------------------------------------------------------------
LAVA, LAVA2 = rgb('#ff5a14'), rgb('#ffc45a')


def hide_relief(c, p):
    """Cracked like dried mud where the fire is near the skin, creased like an elephant's elsewhere."""
    a, b = cells(p * arr(38, 30, 38), 3)
    s, t = cells(p * 11, 8)
    raw = smooth(.44, .60, fbm(p * 3.1, 3, 14))
    fold = noise(p * arr(26, 95, 26) + 3 * fbm(p * 9, 2, 5)[:, None], 7)
    return -.0036 * raw * smooth(.16, .0, t - s) - .0010 * smooth(.20, .0, b - a) + .0030 * fbm(p * 26, 3, 2) + .0016 * (1 - raw) * fold


def pores(c, p):
    a, b = cells(p * 95, 5)
    return -.0004 * smooth(.30, .0, b - a) + .0011 * fbm(p * 38, 3, 4) + .0006 * noise(p * arr(60, 190, 60), 6)


def scorched(dark, mid, high, heat=1., where=lambda p: 1., burnt=None):
    """Burnt hide: black in the hollows, raw on the ridges, with fire showing through the deepest cracks."""
    def rule(c):
        p = c.p
        n, m = fbm(p * 7, 4, 1), fbm(p * 30, 3, 6)
        col = mix(rgb(dark), rgb(mid), smooth(.38, .70, n))
        col = mix(col, rgb(high), smooth(.05, .55, c.bent) * (.35 + .5 * m))
        col = mix(col, rgb(dark) * .5, smooth(.0, -.45, c.bent) * .8)
        if burnt:
            col = mix(col, rgb('#120d0e') * (1 + 1.2 * m)[:, None], burnt(p, n))
        s, t = cells(p * 11, 8)
        crack = smooth(.085, .0, t - s)
        hot = smooth(.50, .68, fbm(p * 3.1, 3, 14)) * where(p) * heat
        g = crack * hot
        halo = smooth(.30, .0, t - s) * hot * .5
        col = mix(col, LAVA * .8, halo * .55)
        col = mix(col, mix(LAVA, LAVA2, smooth(.5, 1, g)), smooth(.15, .6, g))
        return col * (.86 + .28 * m)[:, None], .62 - .16 * smooth(.1, .5, c.bent) + .12 * m, 0, np.clip(g * 1.1 + halo * .10, 0, 1)
    return rule


def painted(dark, mid, high, warm='#7a1f1c', burnt=None):
    """The skin of a temple guardian: one strong colour, lit on the muscles, dark and warm in the folds."""
    def rule(c):
        p = c.p
        n, m = fbm(p * 5, 4, 1), fbm(p * 38, 3, 6)
        col = mix(rgb(mid), rgb(high), smooth(.02, .55, c.bent) * .75 + .22 * smooth(.45, .75, n))
        col = mix(col, rgb(dark), smooth(.02, -.42, c.bent) * .85)
        col = mix(col, rgb(warm), .30 * smooth(.5, .72, fbm(p * 11, 3, 21)))
        # Veins, faint, under the skin.
        v = np.abs(fbm(p * arr(13, 7, 13), 3, 31) - .5)
        col = mix(col, rgb(dark), .35 * smooth(.022, .004, v))
        if burnt:
            col = mix(col, rgb(dark) * .55, burnt(p, n))
        return col * (.90 + .2 * m)[:, None], .50 - .10 * smooth(.0, .5, c.bent) + .16 * m, 0, 0
    return rule


def horny(root, mid, tip, glow=0.):
    def rule(c):
        s = strands(c, c.p, 190)
        col = mix(mix(rgb(root), rgb(mid), smooth(.0, .45, c.t)), rgb(tip), smooth(.45, 1., c.t))
        col = col * (.72 + .5 * s)[:, None]
        col = mix(col, rgb(root) * .55, smooth(.05, -.4, c.bent) * .7)
        return col, .42 + .2 * s, 0, glow * smooth(.8, 1, c.t)
    return rule


def horn_relief(c, p):
    return .0013 * strands(c, p, 210) + .0010 * noise(p * 60, 3)


paint('horn', relief=horn_relief)(horny('#1d1614', '#4c3a30', '#b59d7c'))
paint('blackhorn', relief=horn_relief)(horny('#2a1512', '#1b1415', '#0e0b0d'))
paint('claw', relief=horn_relief)(horny('#3b2a22', '#1c1513', '#100c0c'))
paint('hoof', relief=horn_relief)(horny('#2b211e', '#191415', '#100d0e'))
paint('tooth', relief=lambda c, p: .0004 * strands(c, p, 300))(lambda c: (mix(mix(rgb('#7d5a38'), rgb('#e2d2a8'), smooth(.0, .35, c.t)), rgb('#f6eedb'), smooth(.4, 1, c.t)) * (.85 + .2 * strands(c, c.p, 240))[:, None], .28, 0, 0))
paint('gum')(lambda c: (mix(rgb('#3a0f12'), rgb('#7d2a2a'), smooth(-.2, .4, c.bent)), .25, 0, 0))
paint('mouth')(lambda c: (np.tile(rgb('#22070a'), (len(c.p), 1)), .4, 0, 0))
paint('tongue')(lambda c: (mix(rgb('#6d1a24'), rgb('#b0404a'), smooth(0, .4, c.bent)), .2, 0, 0))


@paint('ember')
def ember(c):
    """Eyes like coals."""
    return mix(rgb('#ff6a1c'), rgb('#ffe28a'), smooth(-.2, .6, c.n[:, 2])), .3, 0, 1


@paint('red-eye')
def red_eye(c):
    return mix(rgb('#ff2a14'), rgb('#ffb070'), smooth(.2, 1., c.n[:, 2])), .3, 0, .9


def metal(dark, mid, high, wear='#3a2a1c', rough=.34):
    def rule(c):
        p = c.p
        n = fbm(p * 24, 4, 2)
        col = mix(rgb(mid), rgb(high), smooth(.05, .5, c.bent))
        col = mix(col, rgb(dark), smooth(.0, -.4, c.bent) * .9)
        grime = smooth(.52, .72, n) * smooth(.35, -.2, c.bent)
        col = mix(col, rgb(wear), grime * .75)
        return col * (.88 + .24 * n)[:, None], rough + .30 * grime + .10 * n, .92 - .6 * grime, 0
    return rule


def beaten(c, p):
    a, b = cells(p * 55, 9)
    return .0007 * a + .0008 * fbm(p * 60, 2, 3)


paint('gold', relief=beaten)(metal('#5e3a12', '#c08a34', '#ffe39a', '#3b2210', .30))
paint('iron', relief=beaten)(metal('#0f0e12', '#2f2e36', '#83848f', '#43261a', .40))
paint('steel', relief=lambda c, p: .0004 * noise(p * arr(300, 40, 300), 2))(metal('#3a3f4a', '#8f99a8', '#eef4ff', '#4b4038', .24))
paint('bronze', relief=beaten)(metal('#2b1c12', '#7d5630', '#d9ab6a', '#2c4a3c', .38))


def leather(dark, mid, high):
    def rule(c):
        n = fbm(c.p * 30, 4, 2)
        col = mix(rgb(mid), rgb(high), smooth(.05, .5, c.bent) * .8 + .2 * n)
        return mix(col, rgb(dark), smooth(.0, -.4, c.bent) * .9) * (.8 + .35 * n)[:, None], .55 + .2 * n, 0, 0
    return rule


def grain(c, p):
    a, b = cells(p * 120, 5)
    return -.0006 * smooth(.25, 0, b - a) + .0011 * fbm(p * 50, 3, 4)


paint('leather', relief=grain)(leather('#0f0a09', '#38241b', '#7a543a'))
paint('blackleather', relief=grain)(leather('#0a0809', '#231a1c', '#574448'))


def cloth(dark, mid, high, hem=None, band=.90, pattern=None, torn=0.):
    def rule(c):
        w = noise(np.stack([c.u * 260, c.v * 22, c.u * 0], -1), 3) * .5 + noise(np.stack([c.u * 22, c.v * 320, c.u * 0], -1), 4) * .5
        n = fbm(c.p * 6, 3, 9)
        col = mix(rgb(mid), rgb(high), .45 * smooth(.4, .8, n) + .25 * (1 - c.v))
        col = mix(col, rgb(dark), smooth(.45, 1.1, c.v + .3 * n - .1) * .65)
        m, r = np.zeros(len(c.p), np.float32), np.full(len(c.p), .82, np.float32)
        if hem:
            e = np.maximum(smooth(band, band + .012, c.v) * smooth(band + .055, band + .045, c.v), np.maximum(smooth(.055, .045, c.u) * smooth(.02, .03, c.u), smooth(.945, .955, c.u) * smooth(.98, .97, c.u)))
            col = mix(col, rgb(hem), e * .92)
            m, r = e * .7, r - e * .4
        if pattern:
            e = pattern(c)
            col = mix(col, rgb(hem), e * .85)
            m, r = np.maximum(m, e * .6), r - e * .35
        return col * (.80 + .4 * w)[:, None], r, m, 0
    return rule


def weave(c, p):
    return .0004 * noise(p * arr(420, 30, 30), 3) + .0004 * noise(p * arr(30, 420, 30), 4) + .0012 * fbm(p * 14, 2, 5)


paint('redcloth', relief=weave)(cloth('#2a0a0c', '#7c1c1e', '#a8342a', '#c79a4a'))
paint('blackcloth', relief=weave)(cloth('#0b090c', '#241f28', '#3c3340', '#9a3a28'))
paint('rags', relief=weave)(cloth('#120c0b', '#3a2a24', '#5b4434'))


def mane(dark, mid, high):
    def rule(c):
        s = strands(c, c.p, 230, .02)
        col = mix(rgb(dark), rgb(mid), smooth(.0, .30, c.t))
        col = mix(col, rgb(high), smooth(.35, .75, s) * smooth(.05, .5, c.t))
        return mix(col * (.72 + .5 * s)[:, None], rgb(dark), smooth(.0, -.4, c.bent) * .6), .48 + .2 * s, 0, 0
    return rule


hairs = lambda c, p: .0016 * strands(c, p, 230, .02)
paint('whitehair', relief=hairs)(mane('#6d6a72', '#cfcbc8', '#fffaf0'))
paint('blackhair', relief=hairs)(mane('#070608', '#1c181d', '#4b4048'))
paint('redhair', relief=hairs)(mane('#2a0806', '#9a2413', '#ff7a2a'))


# Parts that several of them have. ----------------------------------------------------------------------------
def horn(c, F, pts, r, kind='horn', ridges=(12, .16), bone='head', k=.006):
    c.add(Chain([F.H(*p) for p in pts], [q * F.S * F.head for q in r], n=26, ridges=ridges), bone, kind, k)


def face(c, F, kind='skin', eye='ember', mouth=1., muzzle=0., brow=1., nose=1., tusk=.06, fang=.028, jaw=1., ear=1., cheek=1., slant=1., wide=1., grin=.036, open_=1., tusk_at=.030):
    """A scowling face with its teeth bare. `muzzle` pushes the mouth forward, `tusk` grows out of the lower jaw."""
    H, k = F.H, F.S * F.head
    m, b = muzzle, brow
    def egg(p, r, bone='head', kd=kind, q=.012, t=(0, 0, 0)):
        c.add(Egg(H(*p), [x * k for x in r], (F.nod + t[0], F.yaw + t[1] * F.half, t[2] * F.half)), bone, kd, q * k)
    def run(pts, r, bone='head', kd=kind, q=.009, flat=1., side=(0, 0, 1)):
        c.add(Chain([H(*p) for p in pts], [x * k for x in r], flat, side), bone, kd, q * k)
    w = wide
    egg((0, .030, -.014), (.080 * w, .096, .100), q=.03)
    egg((0, -.045, .032 + m * .4), (.064 * w, .074, .064 + m * .4), q=.04)
    run([(.066 * w, -.012, -.022), (.066 * w * jaw, -.072, .010), (.036 * jaw, -.112, .060 + m), (0, -.118, .078 + m)], (.022, .027 * jaw, .026 * jaw, .026 * jaw), 'jaw', q=.02)
    egg((0, -.088, .024 + m * .5), (.056 * w * jaw ** .5, .040, .054 + m * .4), 'jaw', q=.03)
    run([(.026, -.018, .090 + m * .4), (.056 * w, -.006, .068), (.078 * w, .002, .018)], (.013 * cheek, .021 * cheek, .013), q=.012)
    # The brow comes down in the middle and flares outwards.
    run([(.003, .022, .106), (.026, .032 + .004 * slant, .108), (.056 * w, .050 + .010 * slant, .082), (.078 * w, .046 + .020 * slant, .040)], (.013 * b, .019 * b, .018 * b, .010 * b), q=.010)
    run([(.010, .040, .104), (.012, .066, .098), (.014, .084, .084)], (.007, .008, .004), q=.007)
    run([(.0, .030, .102), (0, .0, .116 + m * .3), (0, -.026, .126 * nose ** .3 + m * .7)], (.011, .013, .017 * nose), q=.010)
    egg((.019 * nose, -.031, .110 + m * .7), (.015 * nose, .012, .017), q=.008)
    c.cut(Egg(H(.0115 * nose, -.041, .121 + m * .75), (.0065 * k, .0055 * k, .010 * k), (.5, F.yaw, 0)), .004 * k, 'mouth')
    # Wrinkles run from the nose to the brow and round the mouth.
    for i in range(3):
        run([(.004, .012 - i * .013, .114 + m * .2 * i), (.016, .018 - i * .012, .108 + m * .2 * i), (.027, .012 - i * .010, .094 + m * .15 * i)], (.0035, .0050, .0025), q=.004)
    run([(.024, -.022, .106 + m * .6), (.045, -.046, .092 + m * .55), (.050, -.080, .072 + m * .5)], (.008, .012, .008), q=.008)
    run([(.046, -.040, .086 + m * .4), (.064 * w, -.052, .055), (.068 * w, -.070, .020)], (.007, .009, .005), q=.007)
    # Eyes deep under the brow.
    c.cut(Egg(H(.0355, .008, .106), (.021 * k, .0125 * k, .020 * k), (F.nod, F.yaw, .24 * slant * F.half)), .008 * k)
    c.add(Egg(H(.0345, .007, .080), (.0170 * k,) * 3), 'head', eye, 0)
    run([(.015, .001, .101), (.034, .0205, .1035), (.056, .017 + .006 * slant, .085)], (.0040, .0058, .0035), q=.004)
    run([(.015, -.001, .100), (.034, -.0095, .1005), (.056, .009 + .006 * slant, .085)], (.0035, .0050, .0030), q=.004)
    # Mouth: a dark slot with lips drawn back from the teeth.
    o, g = .013 * mouth * open_, grin
    # How far forward the lips lie, by how far out to the side: the front of the jaw is round.
    r_ = lambda x: .114 + m - (x / g) ** 2 * (.024 + g * .45)
    c.cut(Chain([H(-g, -.067, r_(g) - .004), H(-g * .5, -.066, r_(g * .5) - .004), H(0, -.066, r_(0) - .004), H(g * .5, -.066, r_(g * .5) - .004), H(g, -.067, r_(g) - .004)], [o * .55 * k, o * .95 * k, o * k, o * .95 * k, o * .55 * k], n=12), .004 * k, 'mouth')
    c.cut(Egg(H(0, -.066, .072 + m), (g * .92 * k, o * .95 * k, .034 * k), (F.nod, F.yaw, 0)), .004 * k, 'mouth')
    # Lips: drawn up over the fangs, pulled down at the corners.
    up, dn = -.066 + o + .003, -.066 - o - .004
    run([(0, up, r_(0) + .004), (g * .45, up + .002, r_(g * .45) + .004), (g * .85, up - .003, r_(g * .85) + .003), (g * 1.16, -.071, r_(g * 1.08) - .006)], (.0066, .0076, .0070, .0055), kd=kind, q=.006)
    run([(0, dn, r_(0) - .002), (g * .5, dn + .001, r_(g * .5) - .001), (g * .9, dn + .006, r_(g * .9) - .001), (g * 1.16, -.071, r_(g * 1.08) - .006)], (.0080, .0080, .0068, .0045), 'jaw', kd=kind, q=.006)
    egg((0, -.112, .090 + m), (.022 * jaw, .017, .016), 'jaw', q=.010)
    if mouth > .4:
        n = max(3, round(g / .0095))
        for i in range(n):
            x = (i + .5) * g * .96 / n
            s = .0058 * (1.1 if i % 2 else .95)
            z = r_(x) - .012
            c.add(Chain([H(x, up - .001, z), H(x, up - o * 1.15 - .004 * (i % 2), z + .003)], [s * k, s * .45 * k], .8, unit(arr(x / g, 0, 1))), 'head', 'tooth', .0005)
            c.add(Chain([H(x, dn + .002, z - .002), H(x, dn + o * 1.05 + .003 * (i % 2), z + .001)], [s * .95 * k, s * .42 * k], .8, unit(arr(x / g, 0, 1))), 'jaw', 'tooth', .0005)
        if fang:
            x = g * .80
            c.add(Chain([H(x, up, r_(x) - .008), H(x * 1.04, up - fang * .55, r_(x) + .001), H(x, up - fang, r_(x) - .003)], [.0082 * k, .0064 * k, .0008 * k], n=6), 'head', 'tooth', .001)
    if tusk:
        x, z = tusk_at, r_(min(tusk_at, g))
        c.add(Chain([H(x, dn, z - .012), H(x * 1.18, dn + .008 + tusk * .3, z + .012), H(x * 1.36, dn + tusk * .75, z + .016), H(x * 1.30, dn + tusk * 1.15, z + .004)], [.0125 * k, .0120 * k, .0082 * k, .0008 * k], n=12), 'jaw', 'tooth', .003)
    if ear:
        e = ear
        c.add(Chain([H(.074 * w, .0, -.004), H(.074 * w + .030 * e, .014 + .010 * e, -.022), H(.074 * w + .072 * e, .030 + .030 * e, -.050 * e)], [.018 * k, .024 * k, .0015 * k], .34, unit(arr(.45, -.1, .9))), 'head', kind, .010 * k)
        c.cut(Chain([H(.080 * w, .002, .010), H(.076 * w + .030 * e, .016 + .010 * e, -.008), H(.076 * w + .055 * e, .026 + .022 * e, -.028 * e)], [.008 * k, .0125 * k, .002 * k], .5, unit(arr(.45, -.1, .9))), .004 * k)


def outside(c, a, y, off, start=.75, o=(0, 0)):
    """The place `off` metres outside the body, looking in from direction a (0 is the front) at height y."""
    r = np.arange(start, .02, -.004, dtype=np.float32)
    P = np.stack([o[0] + np.sin(a) * r, np.full_like(r, y), o[1] + np.cos(a) * r], -1)
    d = c.sample(P)
    # Where nothing is met, as between the legs, the innermost place will do.
    i = int(np.argmax(d < off)) if (d < off).any() else len(r) - 1
    return P[i]


def thorns(c, rows, r, long, bone, kind='horn', seed=1, sweep=(0, 0, -.4), k=.006, jitter=.25):
    """A field of spikes: rows of (place, which way it points, size)."""
    q = random.Random(seed)
    for at, way, s in rows:
        d = unit(arr(*way) + arr(*(q.uniform(-jitter, jitter) for _ in range(3))))
        s *= q.uniform(.75, 1.2)
        b = unit(d + arr(*sweep))
        p = arr(*at)
        c.add(Chain([p - d * r * s * .8, p + d * long * s * .45, p + (d * .55 + b * .5) * long * s], [r * s, r * s * .62, .0009], n=8, ridges=(4, .10)), bone, kind, k)


def skirt_bones(front, back, side=None):
    """The straps of a loincloth: two bones in front, two behind."""
    out = [('skF0', 'hips', front[0]), ('skF1', 'skF0', front[1]), ('skB0', 'hips', back[0]), ('skB1', 'skB0', back[1])]
    return out


def hang(name, top, low, wide, bones, kind, folds=3, deep=.018, seed=1, flare=1.25, nu=14, nv=16, bow=.03, tatter=0., curve_=.5, twin=False, flip=False, room=.7):
    """A strip of cloth that hangs from `top` to `low`, bowed round the body, with folds that deepen on the way down."""
    top, low = arr(*top), arr(*low)
    out = unit(arr(0, 0, 1) if top[2] > 0 else arr(0, 0, -1))
    def fn(u, v):
        x = (u - .5) * 2
        w = wide * (1 + (flare - 1) * v)
        p = top + (low - top) * v[..., None]
        wave = np.sin(x * folds * 2.4 + seed + v * 1.2) * deep * (.25 + .75 * v) + np.sin(x * folds * 5.1 + seed * 2.7) * deep * .35 * v
        tail = tatter * v ** 6 * (noise(np.stack([u * 7 + seed, u * 0, u * 0], -1), seed) - .35)
        return p + np.stack([x * w, tail - .02 * x * x * wide * v, (wave - curve_ * wide * x * x + bow * np.sin(v * 3.1)) * out[2]], -1)
    return Sheet(name, fn, nu, nv, bones, kind, .005, twin, room, flip)


# The Demon Brute: a mountain of burnt hide with bull's horns and a belly. ---------------------------------------
def brute():
    paint('skin', relief=hide_relief)(scorched('#1c1516', '#4a2c29', '#8d5a48', 1., lambda p: .35 + .65 * smooth(.9, 1.7, p[:, 1])))
    F = Figure(S=1.16, hunch=(.20, .26), wide=1.36, upper=.37, fore=.37, leg=.90, spread=.60, bend=.34, arms=1.62, chest=1.32, legs=1.42, neck=1.45, belly=.95, head=1.18, nod=-.02, jut=.085, stance=1.9, hands=1.62, crouch=.05)
    c = Clay('body', (0, 0, -.60), (1.36, 2.62, .74), .0062, faces=10500, room=1.)
    F.trunk(c).arm(c).hand(c, (.30, .42, .34), .12, .062).leg_(c).foot(c, 3, .062, size=1.35)
    face(c, F, muzzle=.016, brow=1.30, nose=1.45, tusk=.070, fang=.014, jaw=1.25, ear=.9, cheek=1.2, wide=1.16, grin=.060, open_=1.15, tusk_at=.047)
    H = F.H
    # Horns like a buffalo's: out, down a little, then up and in.
    horn(c, F, [(.050, .078, .010), (.110, .100, -.010), (.185, .110, -.010), (.232, .165, .015), (.222, .250, .045), (.180, .300, .070)], (.036, .041, .036, .028, .018, .0015), 'horn', (15, .20))
    horn(c, F, [(.030, .096, .045), (.040, .135, .048), (.046, .165, .030)], (.013, .009, .001), 'horn', (5, .12))
    horn(c, F, [(.064, .062, .058), (.086, .084, .066), (.104, .112, .058)], (.011, .008, .001), 'horn', (4, .12))
    for i in range(3):
        horn(c, F, [(.052 - i * .016, -.112 - i * .003, .030 + i * .024), (.058 - i * .018, -.140, .034 + i * .030), (.054 - i * .018, -.160 - i * .004, .050 + i * .032)], (.010, .007, .001), 'horn', (3, .1), 'jaw')
    A, S = F.limb('uArmL', 'fArmL'), F.S
    # Plates of slag over the shoulders, with spikes growing out of them.
    q = random.Random(5)
    for i in range(16):
        t, a = q.uniform(-.22, .34), q.uniform(-1.3, 1.5)
        at = A(t, .108 * F.arms * math.cos(a) ** .5 if abs(a) < 1.5 else .02, .088 * F.arms * math.sin(a))
        c.add(Egg(at, (.050, .044, .034), (q.uniform(-1, 1), q.uniform(-1, 1), q.uniform(-1, 1))), ['clavL', 'uArmL'] and 'uArmL', 'slag', .006)
    paint('slag', relief=hide_relief)(scorched('#141012', '#2f2220', '#6b4a3e', 1.5))
    thorns(c, [(A(-.20, .13, .02), (.5, 1, .1), 1.2), (A(-.02, .165, .055), (.9, .6, .4), 1.1), (A(-.02, .165, -.06), (.9, .6, -.4), 1.15), (A(.20, .165, .0), (1, .25, 0), 1.), (A(.24, .14, -.085), (.8, .1, -.6), .8), (A(-.20, .10, -.11), (.3, .8, -.7), 1.)], .034, .150, 'uArmL', 'horn', 3)
    G = F.limb('fArmL', 'handL')
    thorns(c, [(G(t, .070, -.030), (.8, .5, -.6), s) for t, s in ((.10, 1.1), (.32, 1.), (.54, .8), (.74, .6))], .024, .095, 'fArmL', 'horn', 4)
    for i, y in enumerate((1.70, 1.60, 1.49, 1.37, 1.24)):
        p = F.T(0, y, -.150 - .02 * (i in (1, 2)))
        c.add(Chain([p + arr(0, 0, .03), p + arr(0, .03, -.05), p + arr(0, -.01, -.115 + .012 * i)], [.036, .024, .001], n=8), ['chest', 'chest', 'chest', 'spine', 'spine'][i], 'horn', .008)
    # A belt of rope thick as an arm, an iron skull on it, and what is left of a hide.
    w = Clay('worn', (0, .70, -.52), (.60, 1.32, .66), .0062, faces=2600, room=.8)
    yb = 1.02 + F.up
    belt = lambda p: np.abs(p[:, 1] - (yb - .035 + .05 * smooth(.05, -.35, p[:, 2])) * S) - .052
    w.add(Shell(c, .012, .016, belt, (0, (yb - .16) * S, -.5), (.6, (yb + .12) * S, .62)), c, 'leather', 0)
    front = max(z for z in np.arange(0, .6, .004) if c.sample(arr(0, (yb - .035) * S, z)[None])[0] < 0)
    sk = lambda x, y, z: arr(x, (yb - .035) * S + y, front + .018 + z)
    w.add(Egg(sk(0, .018, .0), (.076, .080, .046)), 'hips', 'iron', .006)
    w.add(Egg(sk(0, -.050, .006), (.046, .044, .036)), 'hips', 'iron', .010)
    w.add(Chain([sk(.006, .012, .044), sk(.040, .026, .040), sk(.068, .036, .018)], [.012, .013, .006]), 'hips', 'iron', .006)
    w.cut(Egg(sk(.030, .002, .046), (.019, .015, .022)), .004, 'mouth')
    w.cut(Egg(sk(.0, -.024, .046), (.009, .013, .016)), .003, 'mouth')
    for x in (.007, .021, .034):
        w.add(Chain([sk(x, -.056, .040 - x * .3), sk(x, -.082, .038 - x * .3)], [.0068, .0040]), 'hips', 'tooth', 0)
    w.add(Chain([sk(.060, .050, .0), sk(.110, .072, .006), sk(.138, .124, .02)], [.020, .015, .001], ridges=(6, .15)), 'hips', 'horn', .004)
    for i in range(7):
        a = .55 + i * .36
        y = (yb - .035 + .05 * float(smooth(.05, -.35, arr(math.cos(a) * .3)))) * S
        w.add(Egg(outside(c, a, y, .030), (.020, .020, .020)), 'hips', 'iron', .002)
    # Rags front and back.
    top = (yb - .06) * S
    rag = lambda f, b, d: lambda u, v: {'hips': np.clip(1 - v * 2.2, 0, 1), f: np.clip(1 - np.abs(v - .45) * 2.2, 0, 1), b: np.clip((v - .45) * 2.2, 0, 1)}
    back = min(z for z in np.arange(-.6, 0, .004) if c.sample(arr(0, top, z)[None])[0] < 0)
    sheets = [
        hang('front', (0, top, front + .012), (0, top - .60, front - .02), .15, rag('skF0', 'skF1', 1), 'rags', 3, .022, 2, 1.2, tatter=.20, bow=.03, curve_=.35),
        hang('back', (0, top, back - .010), (0, top - .66, back - .03), .20, rag('skB0', 'skB1', -1), 'rags', 4, .024, 5, 1.2, tatter=.22, bow=.03, curve_=.35, flip=True),
    ]
    bones = F.bones(skirt_bones(((0, top, front), (0, top - .30, front)), ((0, top, back), (0, top - .33, back))))
    look = lambda p: 1.7 if p[1] > F.J['neck'][1] + .02 and p[2] > .1 and abs(p[0]) < .2 else 1
    finish('brute', OUT, bones, [c, w, *sheets], look=look)


# Things they wear and carry. ------------------------------------------------------------------------------------
def cuff(w, c, F, a, b, t0, t1, bone, kind='leather', rim=None, off=.008, thick=.008, near=.2):
    """A band round a limb from t0 to t1 of its length, with a raised rim at either end."""
    A, B = F.J[a], F.J[b]
    d, l = unit(B - A), float(np.linalg.norm(B - A))
    others = [(F.J[q], F.J[q.replace('uArm', 'fArm') if q[0] == 'u' else q.replace('fArm', 'hand')]) for q in F.J if 'Arm' in q and q.endswith('L') and q != a] if 'Arm' in a else []

    def away(p, A, B):
        t = np.clip((p - A) @ (B - A) / float((B - A) @ (B - A)), 0, 1)
        return np.linalg.norm(p - A - t[:, None] * (B - A), axis=1)

    def m(s0, s1):
        def where(p):
            r = np.linalg.norm((p - A) - ((p - A) @ d)[:, None] * d, axis=1)
            w = np.maximum(np.abs((p - A) @ d - (s0 + s1) / 2 * l) - (s1 - s0) / 2 * l, r - near * F.S)
            if 'Arm' in a:
                # Only what is on this arm: not the hip it hangs beside, nor the next arm of six.
                w = np.maximum(w, r - .42 * np.abs(p[:, 0]))
                for q in others:
                    if np.linalg.norm(q[0] - B) > .01 and np.linalg.norm(q[1] - A) > .01:
                        w = np.maximum(w, r - away(p, *q))
            return w
        return where
    lo, hi = np.minimum(A, B) - near * F.S, np.maximum(A, B) + near * F.S
    w.add(Shell(c, off, thick, m(t0, t1), lo, hi), bone, kind, 0)
    if rim:
        e = .014 * F.S / l
        for t in (t0, t1):
            w.add(Shell(c, off + thick * .6, thick * 1.35, m(t - e, t + e), lo, hi), bone, rim, .002)


def girdle(w, c, F, y, half, kind, bone='hips', off=.010, thick=.014, dip=.05, rim=None):
    """A belt that dips in front and rises behind."""
    S = F.S
    at = lambda p: (y + dip * smooth(.05, -.35, p[:, 2])) * S
    lo, hi = (0, (y - .2) * S, -.7), (.62 * S * max(1, F.belly + .6), (y + .2) * S, .7)
    w.add(Shell(c, off, thick, lambda p: np.abs(p[:, 1] - at(p)) - half, lo, hi), bone, kind, 0)
    if rim:
        for q in (-1, 1):
            w.add(Shell(c, off + thick * .5, thick * 1.2, lambda p, q=q: np.abs(p[:, 1] - at(p) - q * half) - .008, lo, hi), bone, rim, .002)


def ring(c, at, r, thick, bone, kind, across=(1, 0, 0), up=(0, 1, 0), k=.0, a0=0., a1=TAU, n=20):
    a, b = unit(arr(*across)), unit(arr(*up))
    c.add(Chain([arr(*at) + a * r * math.sin(a0 + (a1 - a0) * i / n) + b * r * math.cos(a0 + (a1 - a0) * i / n) for i in range(n + 1)], [thick] * (n + 1), n=n), bone, kind, k)


def links(c, pts, size, bone, kind='iron', thick=.24):
    """A chain of links along a run of places, each turned a quarter from the last."""
    from flesh import curve
    p = curve(np.array(pts), 200)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    n = max(2, int(s[-1] / (size * 1.42)))
    for i in range(n):
        q = (i + .5) / n * s[-1]
        at = arr(*(np.interp(q, s, p[:, j]) for j in range(3)))
        d = unit(arr(*(np.interp(q + .01, s, p[:, j]) - np.interp(q - .01, s, p[:, j]) for j in range(3))))
        a = unit(np.cross(d, arr(.3, .2, .93)))
        a = a if i % 2 else np.cross(d, a)
        u = [at + d * math.cos(t) * size + a * math.sin(t) * size * .62 for t in (TAU * j / 10 for j in range(11))]
        c.add(Chain(u, [size * thick] * 11, n=10), bone if isinstance(bone, str) else bone(q / s[-1]), kind, 0)


def pauldron(w, F, kind='gold', rim='gold', layers=3, size=1., bone='uArmL', horns=False):
    """Plates that lap down over the shoulder like the scales of a lobster."""
    A, S, M = F.limb('uArmL', 'fArmL'), F.S, F.arms * size
    J0, d = F.J['uArmL'], unit(F.J['fArmL'] - F.J['uArmL'])
    o = unit(A(0, 1, 0) - A(0, 0, 0))
    for i in range(layers)[::-1]:
        c0 = A(-.04 + i * .17, .020 * M, 0)
        r = (.128 - .013 * i) * M * S
        cut0, cut1 = c0 + d * (.050 + .012 * i) * M * S, c0 - o * .012 * S
        where = lambda p, a=cut0, b=cut1: np.maximum((p - a) @ d, -((p - b) @ unit(o - d * .35)))
        w.add(Dome(Egg(c0, (r * 1.02, r * 1.05, r * 1.08)), .0085 * S, where), ['clavL', bone] if i == 0 else bone, kind, 0)
        lip = lambda p, a=cut0, b=cut1: np.maximum(np.abs((p - a) @ d + .004) - .010 * S, -((p - b) @ unit(o - d * .35)))
        w.add(Dome(Egg(c0, (r * 1.03, r * 1.06, r * 1.09)), .0125 * S, lip), bone, rim, .002)
        for j in range(-2, 3):
            a = j * .52
            q = c0 + (o * math.cos(a) + unit(arr(0, 0, 1)) * math.sin(a)) * r * 1.03 + d * .018 * S
            w.add(Egg(q, .0095 * S), bone, rim, .003)


def grip(F, side=-1):
    """Where a shaft lies in the closed hand, and which way it runs."""
    H, k = F.J['handL'], F.S * F.hands
    d = unit(H - F.J['fArmL'])
    fw = unit(arr(0, 0, 1) - d * d[2])
    o = np.cross(fw, d)
    o = o if o[0] > 0 else -o
    m = arr(side, 1, 1)
    return (H + (d * .098 - o * .030) * k) * m, fw * m, d * m, o * m


def weapon(name, a, b, room, faces, fine=.0052, share=.9):
    """An empty lump long enough for a shaft from a to b."""
    return Clay(name, np.minimum(a, b) - room, np.maximum(a, b) + room, fine, False, faces, share)


def flap(name, F, a, b, kind, bones, seed=1, nu=8, nv=14, room=.7, **k):
    return hang(name, a, b, k.pop('wide'), bones, kind, nu=nu, nv=nv, seed=seed, room=room, **k)


def swing(f, b, low=.45):
    return lambda u, v: {'hips': np.clip(1 - v / low, 0, 1), f: np.clip(1 - np.abs(v - low) / low, 0, 1) * (v < low) + np.clip(1 - (v - low) / (1 - low), 0, 1) * (v >= low), b: np.clip((v - low) / (1 - low), 0, 1)}


def ribbon(name, pts, wide, side, kind, bones, nu=4, nv=30, thick=.004, room=.8, curl=.0, twin=False, flip=False):
    """A sash that floats along a run of places."""
    from flesh import curve
    P = curve(np.array(pts, dtype=np.float64), 80).astype(np.float32)
    ss = np.linspace(0, 1, 81)
    side = np.array(side, dtype=np.float32)
    sd = side if side.ndim == 2 else np.stack([side, side])
    def fn(u, v):
        p = np.stack([np.interp(v, ss, P[:, j]) for j in range(3)], -1)
        s = unit(np.stack([np.interp(v, np.linspace(0, 1, len(sd)), sd[:, j]) for j in range(3)], -1))
        w = wide * (.55 + .45 * np.sin(np.clip(v * 3.4, 0, 1.57))) * (u - .5) * 2
        t = unit(np.stack([np.interp(np.clip(v + .02, 0, 1), ss, P[:, j]) - np.interp(np.clip(v - .02, 0, 1), ss, P[:, j]) for j in range(3)], -1))
        up = np.cross(t, s)
        return p + s * w[..., None] + up * (np.sin(v * 21) * curl + ((u - .5) ** 2) * wide * .7)[..., None]
    return Sheet(name, fn, nu, nv, bones, kind, thick, twin, room, flip)


def locks(c, rows, kind, k=.004, flat=.55, seed=1):
    """Hair in thick locks: (path, width, bone or bones)."""
    for i, (pts, wide, bone) in enumerate(rows):
        n = len(pts)
        r = [wide * q for q in np.interp(np.linspace(0, 1, n), (0, .25, .6, 1), (.75, 1, .8, .04))]
        a = np.asarray(pts[-1]) - np.asarray(pts[0])
        side = np.cross(unit(arr(*a)), arr(0, 1, .2)) if abs(unit(arr(*a))[1]) < .9 else arr(0, 0, 1)
        c.add(Chain(pts, r, flat, np.cross(unit(arr(*a)), side), n=max(8, 4 * (n - 1))), bone, kind, k)


SCALES = lambda nx, ny: lambda c: smooth(.40, .49, np.maximum(np.abs((c.u * nx + .5 * (np.floor(c.v * ny) % 2)) % 1 - .5), np.abs((c.v * ny) % 1 - .5) * .98))


def lamellar(c, p):
    """Rows of small plates laced together."""
    x, y = (c.u * 9 + .5 * (np.floor(c.v * 11) % 2)) % 1 - .5, (c.v * 11) % 1
    return .0014 * np.sqrt(np.clip(1 - (x * 2) ** 4, 0, 1)) * smooth(0, .25, y) * (1.2 - y)


# Rift Imp: skin and bone, all ears, claws and grin. ---------------------------------------------------------------
def imp():
    paint('skin', relief=lambda c, p: pores(c, p * 1.5) * .8 + .0016 * noise(p * arr(40, 170, 40) + 2 * fbm(p * 14, 2, 5)[:, None], 7))(scorched('#210d0c', '#6e2418', '#b9502e', .8, lambda p: smooth(.0, -.10, p[:, 2]) * smooth(.6, .9, p[:, 1]),
        lambda p, n: np.clip(np.maximum(smooth(.34, .10, p[:, 1] + .2 * n), smooth(.30, .52, np.abs(p[:, 0]) + .1 * n) * smooth(1.0, .85, p[:, 1])) + smooth(-.06, -.16, p[:, 2] + .1 * n) * smooth(.5, .8, p[:, 1]) * .8, 0, .9)))
    F = Figure(S=.62, hunch=(.52, .46), wide=.98, upper=.36, fore=.40, leg=.92, spread=.55, bend=.55, arms=.80, chest=.92, legs=.82, neck=.80, belly=.18, head=1.75, nod=-.06, jut=.13, stance=1.5, hands=1.75, crouch=.10)
    c = Clay('body', (0, 0, -.52), (.80, 1.50, .62), .0040, faces=8200)
    F.trunk(c, .013).arm(c, .010).hand(c, (.32, .45, .35), .15, .075).leg_(c, .011).foot(c, 3, .070, size=1.5)
    # Ribs and hip bones show.
    for i in range(6):
        y = 1.46 - i * .043
        c.add(Chain([F.T(.030, y - .010, .120 - i * .002), F.T(.105, y - .004, .108), F.T(.168, y + .022, .050), F.T(.176, y + .045, -.03)], [.0045, .0060, .0060, .004]), 'chest', 'skin', .007)
    face(c, F, muzzle=.012, brow=1.15, nose=.75, tusk=.030, fang=.030, jaw=.92, ear=0, cheek=1.25, wide=1.02, grin=.060, open_=1.35, tusk_at=.046, slant=1.6)
    H, k = F.H, F.S * F.head
    # Great bat's ears, torn at the edge.
    n = unit(arr(.35, -.15, .92))
    c.add(Chain([H(.074, .006, -.010), H(.128, .030, -.030), H(.190, .078, -.060), H(.258, .150, -.110)], [.024 * k, .046 * k, .036 * k, .0015 * k], .26, n), 'head', 'skin', .010 * k)
    c.cut(Chain([H(.080, .006, .004), H(.128, .028, -.014), H(.186, .074, -.044), H(.236, .125, -.082)], [.012 * k, .032 * k, .023 * k, .001 * k], .34, n), .004 * k)
    c.cut(Egg(H(.196, .036, -.068), (.013 * k, .017 * k, .03 * k)), .003 * k)
    horn(c, F, [(.036, .100, .030), (.050, .145, .020), (.066, .185, -.020), (.082, .200, -.075), (.090, .175, -.115)], (.019, .017, .013, .008, .001), 'horn', (13, .18))
    horn(c, F, [(.016, .098, .062), (.019, .124, .064), (.022, .142, .052)], (.0085, .006, .0008), 'horn', (4, .1))
    for i in range(7):
        y = 1.66 - i * .092
        p = F.T(0, y, -.130)
        c.add(Chain([p + arr(0, 0, .015), p + arr(0, .018, -.025), p + arr(0, .010, -.052 + abs(i - 2) * .005)], [.016, .010, .0008], n=6), 'chest' if y > 1.25 else 'spine', 'horn', .005)
    E = F.limb('fArmL', 'handL')
    thorns(c, [(E(-.02, .010, -.045), (.1, .3, -1), 1.2), (E(.25, .02, -.038), (.2, .1, -1), .7)], .012, .055, 'fArmL', 'horn', 4)
    # A whip of a tail with a barb.
    t0 = F.T(0, 1.02, -.12)
    tail = [t0 + arr(0, 0, .03), t0 + arr(0, -.05, -.07), t0 + arr(0, -.17, -.16), t0 + arr(0, -.30, -.27), t0 + arr(0, -.36, -.42), t0 + arr(0, -.33, -.56), t0 + arr(0, -.27, -.64)]
    c.add(Chain(tail, [.040, .031, .024, .018, .013, .010, .009], n=24), ['hips', 'tail0', 'tail0', 'tail1', 'tail1', 'tail2', 'tail2'], 'skin', .012)
    e = tail[-1]
    c.add(Chain([e + arr(0, -.01, .02), e + arr(0, .02, -.03), e + arr(0, .07, -.10)], [.010, .030, .001], .32, (1, 0, 0)), 'tail2', 'horn', .004)
    c.add(Chain([e + arr(.006, .015, -.03), e + arr(.034, .012, .0), e + arr(.050, .0, .024)], [.012, .010, .001], .5, (0, .5, -1)), 'tail2', 'horn', .004)
    # A scrap of cloth on a cord.
    w = Clay('worn', (0, .45, -.25), (.26, .80, .34), .0045, faces=700, room=.7)
    girdle(w, c, F, .985, .014, 'leather', off=.004, thick=.007, dip=.04)
    y = (.985 - .02) * F.S
    f, b = outside(c, 0, y, .012), outside(c, math.pi, y + .02, .012)
    sheets = [hang('front', f, f - arr(0, .24, .03), .062, swing('skF0', 'skF1'), 'rags', 2, .010, 3, 1.15, 8, 10, tatter=.10, curve_=.4), hang('back', b, b - arr(0, .22, .02), .070, swing('skB0', 'skB1'), 'rags', 2, .010, 6, 1.15, 8, 10, tatter=.10, curve_=.4, flip=True)]
    bones = F.bones([('tail0', 'hips', tail[0]), ('tail1', 'tail0', tail[2]), ('tail2', 'tail1', tail[4]), *skirt_bones((f, f - arr(0, .12, 0)), (b, b - arr(0, .11, 0)))])
    finish('imp', OUT, bones, [c, w, *sheets], look=lambda p: 1.8 if p[1] > F.J['neck'][1] + .02 and p[2] > F.HC[2] - .02 and abs(p[0]) < .13 else 1)


# Armour for the guardians and the gaolers. --------------------------------------------------------------------------
def war_skirt(F, c, y, kind, long=.56, plates='scale', wide=.13, side=.17):
    """A panel before and behind, and a plate of scales on either thigh."""
    S = F.S
    Y = y * S
    f, b, s = outside(c, 0, Y, .030), outside(c, math.pi, Y + .03 * S, .046), outside(c, 1.45, Y, .040, .33 * S)
    # Clear of whatever swells out below the belt.
    b[2] = min(b[2], *(outside(c, math.pi, Y - j * .06 * S, .026, .75, (x * S, 0))[2] for j in range(6) for x in (0, .06, .11)))
    f[2] = max(f[2], *(outside(c, 0, Y - j * .06 * S, .022, .75, (x * S, 0))[2] for j in range(7) for x in (0, .05)))
    s[0] = max(s[0], *(outside(c, 1.45, Y - j * .07 * S, .034, .34 * S)[0] for j in range(6)))
    leg = lambda u, v: {'hips': np.clip(1 - v * 1.3, .0, 1), 'thighL': np.clip(v * 1.3, 0, 1)}
    q = s
    def fn(u, v):
        a = 1.45 + (u - .5) * -1.75
        r = 1 + v * .30
        o = arr(0, 0, 0)
        x = np.sin(a) * (q[0] * r) + 0
        z = np.cos(a) * (q[0] * r * .86) + q[2] - math.cos(1.45) * q[0] * .86
        drop = v * long * .80 * S * (1 - .16 * (2 * u - 1) ** 2)
        return np.stack([x, np.full_like(x, Y + .01) - drop, z], -1)
    out = [
        hang('front', f, f - arr(0, long * S, -.03), wide * S, swing('skF0', 'skF1'), kind, 2, .010 * S, 2, 1.12, 10, 16, curve_=.25, bow=.03),
        hang('back', b, b - arr(0, long * 1.12 * S, .04), wide * 1.5 * S, swing('skB0', 'skB1'), kind, 3, .018 * S, 5, 1.25, 12, 16, curve_=.35, bow=.03, flip=True),
        Sheet('tasset', fn, 12, 14, leg, plates, .010, True, .8, True),
    ]
    return out, skirt_bones((f, f - arr(0, long * .45 * S, 0)), (b, b - arr(0, long * .5 * S, 0)))


def lion_plate(w, at, k, kind='gold', bone='hips', eye='red-eye'):
    """The face of a beast on a buckle: brows, nose, fangs with a ring between them."""
    p = lambda x, y, z: arr(*at) + arr(x, y, z) * k
    e = lambda q, r, kd=kind, s=.010, t=(0, 0, 0): w.add(Egg(p(*q), [x * k for x in r], t), bone, kd, s * k)
    r = lambda q, s, kd=kind, m=.006: w.add(Chain([p(*x) for x in q], [x * k for x in s]), bone, kd, m * k)
    e((0, 0, 0), (.080, .074, .030))
    e((0, -.004, .026), (.030, .036, .028))
    e((.017, -.016, .040), (.015, .012, .014))
    e((.032, .016, .028), (.014, .012, .012), eye, 0)
    r([(.004, .030, .034), (.030, .042, .034), (.062, .036, .018), (.078, .058, .004)], (.011, .013, .010, .002))
    for i in range(4):
        a = .5 + i * .42
        r([(math.sin(a) * .066, math.cos(a) * .062, .010), (math.sin(a) * .090, math.cos(a) * .086, .012), (math.sin(a + .25) * .104, math.cos(a + .25) * .100, .002)], (.013, .010, .002))
    r([(.0, -.036, .040), (.026, -.034, .034), (.048, -.022, .020)], (.008, .009, .005))
    r([(.024, -.036, .034), (.026, -.060, .036)], (.0062, .001), 'tooth', .001)
    for q in (1,):
        w.add(Chain([p(math.sin(t) * .034, -.058 - .030 + math.cos(t) * .034, .036) for t in np.linspace(0, math.pi, 9)], [.0065 * k] * 9, n=8), bone, kind, 0)


# Demon General: a temple guardian gone over to the enemy. -----------------------------------------------------------
def lord():
    paint('skin', relief=pores)(painted('#2c090c', '#7e1b18', '#bd4630'))
    paint('scale', relief=lamellar)(lambda c: (mix(mix(rgb('#6b4215'), rgb('#d9a547'), .55 + .45 * np.sin(c.v * 40)), rgb('#1f1012'), SCALES(9, 11)(c)) * (.85 + .3 * fbm(c.p * 30, 3))[:, None], .36 + .3 * SCALES(9, 11)(c), .9 - .8 * SCALES(9, 11)(c), 0))
    F = Figure(S=1.13, hunch=(.06, .10), wide=1.22, upper=.35, fore=.33, leg=1.05, spread=.62, bend=.35, arms=1.34, chest=1.20, legs=1.18, neck=1.28, belly=.10, head=1.06, nod=.02, jut=.03, stance=1.7, hands=1.36, crouch=.03)
    c = Clay('body', (0, 0, -.52), (1.12, 2.50, .62), .0056, faces=9800)
    F.trunk(c).arm(c).hand(c, claw=.040, grip=.02).leg_(c).foot(c, 4, .045, size=1.25)
    face(c, F, muzzle=.004, brow=1.30, nose=1.25, tusk=.040, fang=.022, jaw=1.12, ear=.85, cheek=1.15, wide=1.05, grin=.050, open_=.80, tusk_at=.036, slant=1.5)
    S, H, k = F.S, F.H, F.S * F.head
    horn(c, F, [(.044, .086, .036), (.074, .130, .044), (.116, .176, .020), (.138, .236, -.020), (.126, .300, -.034), (.098, .345, -.020)], (.027, .026, .022, .017, .011, .001), 'blackhorn', (17, .16))
    # A white mane that stands up like flame and runs down the back, brows and a beard.
    h = Clay('mane', (0, 1.25, -.62), (.52, 2.62, .52), .0048, faces=6200, room=1.1)
    q, rows = random.Random(3), []
    for i in range(62):
        a = q.uniform(-.1, 3.05)
        up = q.uniform(.15, 1.)
        s, z = math.sin(a), math.cos(a)
        at = H(.074 * s * up ** .3, .070 + .052 * (1 - .4 * up) , -.022 + .084 * z * (.9 if z > 0 else 1.05)) if z > -.2 else H(.070 * s, .10 - .13 * up, -.095)
        out = arr(s * .55, .85 - .55 * (z < 0) - .3 * up, z * .45 - .55)
        l = q.uniform(.17, .30) * S * (1.2 if z < 0 else 1)
        d = unit(out)
        p1 = at + d * l * .35 + arr(0, .02, 0)
        p2 = at + d * l * .70 + arr(s * .02, -.01, -.05)
        p3 = at + d * l * 1.02 + arr(s * .03, -.07 + .06 * q.random(), -.13)
        rows.append(([at - d * .01, p1, p2, p3], q.uniform(.020, .032) * S, ['head', 'head', 'hair0', 'hair0']))
    for i in range(24):
        x = q.uniform(0, .13)
        y0 = q.uniform(1.62, 1.80)
        a = H(x * .5, -.02 - x * .2, -.095)
        rows.append(([a, F.T(x, y0 - .10, -.17 - q.random() * .03), F.T(x * 1.25, y0 - .26, -.215 - q.random() * .03), F.T(x * 1.3 + q.uniform(-.02, .03), y0 - .46 - q.random() * .10, -.19)], q.uniform(.022, .034) * S, ['head', 'hair0', 'hair1', 'hair2']))
    for i in range(18):
        x = q.uniform(0, .046)
        y = -.112 + .02 * (x / .046) ** 2 + q.uniform(-.004, .01)
        rows.append(([H(x, y, .088 - x * .5), H(x * 1.2, y - .040, .100 - x * .4), H(x * 1.1, y - .095, .092 - x * .2), H(x * .7, y - .155 - q.random() * .05, .080)], q.uniform(.0095, .015) * S, 'jaw'))
    for i in range(5):
        rows.append(([H(.050 + i * .007, -.060 - i * .008, .070 - i * .016), H(.070 + i * .007, -.100 - i * .012, .064 - i * .02), H(.076 + i * .008, -.160 - i * .012, .040 - i * .02)], .014 * S, 'jaw'))
    for i in range(6):
        x = .010 + i * .012
        rows.append(([H(x, .036 + x * .24, .114 - x * x * 6), H(x + .012, .054 + x * .32, .118 - x * x * 7), H(x + .030, .072 + x * .55, .106 - x * x * 9)], .0072 * S, 'head'))
    locks(h, rows, 'whitehair')
    # Gold: shoulder plates, a collar, bracers, greaves, a belt with a beast's face.
    w = Clay('gold', (0, .0, -.46), (1.12, 2.22, .60), .0050, faces=8200, room=.95)
    pauldron(w, F, 'gold', 'bronze', 3, 1.06)
    A = F.limb('uArmL', 'fArmL')
    cuff(w, c, F, 'uArmL', 'fArmL', .66, .76, 'uArmL', 'gold', None, .006, .007)
    cuff(w, c, F, 'fArmL', 'handL', .34, .86, 'fArmL', 'blackleather', 'gold', .006, .007)
    G = F.limb('fArmL', 'handL')
    for i in range(3):
        w.add(Egg(G(.45 + i * .15, .046 * F.arms, .004), (.016 * S, .020 * S, .020 * S)), 'fArmL', 'gold', .004)
    cuff(w, c, F, 'shinL', 'footL', .16, .84, 'shinL', 'blackleather', 'gold', .006, .008)
    K = F.limb('shinL', 'footL')
    w.add(Chain([K(.02, 0, .066 * F.legs), K(.20, .004, .064 * F.legs), K(.55, 0, .052 * F.legs), K(.82, 0, .044 * F.legs)], [.030 * S, .036 * S, .028 * S, .012 * S], .45), 'shinL', 'gold', .006)
    w.add(Egg(K(-.01, 0, .074 * F.legs), (.046 * S, .052 * S, .026 * S)), 'shinL', 'gold', .010)
    yb = 1.055 + F.up
    girdle(w, c, F, yb, .052, 'blackleather', rim='gold', off=.010, thick=.011)
    girdle(w, c, F, yb + .088, .026, 'redcloth2', 'spine', off=.008, thick=.012)
    paint('redcloth2', relief=lambda c, p: .0030 * noise(p * arr(16, 120, 16), 3))(leather('#2a0a0c', '#8a1f1f', '#b23c2c'))
    p = outside(c, 0, (yb - .005) * S, .022)
    lion_plate(w, p, 1.28)
    # Strap across the chest is on both sides: a cross of leather with a mirror of gold where the straps meet.
    m = F.T(0, 1.40, .15)
    for side_ in (0,):
        a, b = F.T(.19, 1.60, .02), F.T(.17, 1.20, .05)
        n = lambda p, a=a, m=m: np.abs((p - m) @ unit(np.cross(unit(a - m), arr(0, 0, 1)))) - .020 * S
        for z0, z1 in ((a, m), (b, m)):
            line = unit(np.cross(unit(z0 - m), arr(0, 0, 1)))
            w.add(Shell(c, .007, .007, lambda p, line=line: np.maximum(np.maximum(np.abs((p - m) @ line) - .021 * S, .0 - p[:, 2] - .02), np.abs(p[:, 1] - 1.42 * S) - .24 * S), (0, 1.12 * S, -.05), (.32 * S, 1.70 * S, .40)), c, 'blackleather', 0)
    q0 = outside(c, 0, float(m[1]), .016)
    w.add(Egg(q0, (.062 * S, .062 * S, .018 * S)), 'chest', 'gold', .004)
    ring(w, q0 + arr(0, 0, .010), .052 * S, .009 * S, 'chest', 'gold', k=.003)
    w.add(Egg(q0 + arr(0, 0, .014), (.024 * S, .024 * S, .014 * S)), 'chest', 'red-gem', .002)
    paint('red-gem')(lambda c: (mix(rgb('#7a0a10'), rgb('#ff5a3a'), smooth(-.2, .6, c.n[:, 1])), .12, 0, .35))
    # Beads at the throat, each as big as a fist.
    for i in range(8):
        a = i * .40 + .18
        r0 = outside(c, a, F.T(0, 1.605 + .05 * (a / 3), 0)[1] + .02 * S, .020 * S, .40, (0, F.J['neck'][2] - .01))
        w.add(Egg(r0, (.027 * S,) * 3), 'chest', 'gold' if i % 3 == 0 else 'bead', .0)
    paint('bead')(lambda c: (mix(rgb('#1b0d0c'), rgb('#5a2a20'), smooth(-.2, .8, c.n[:, 1])), .22, 0, 0))
    skirt, sk = war_skirt(F, c, yb - .045, 'redcloth')
    # The glaive: a dragon's jaw that spits a blade as long as an arm.
    g0, fw, dn, o = grip(F)
    at = lambda z, y=0., x=0.: g0 + fw * z * S + arr(x, y, 0) * S
    v = weapon('glaive', at(-1.0), at(1.6), .15 * S, 4200)
    v.add(Chain([at(-.85), at(1.0)], [.0165 * S, .0165 * S]), 'handR', 'lacquer', 0)
    paint('lacquer')(leather('#12090a', '#3a1013', '#6a2420'))
    for z in (-.84, -.62, -.28, .28, .60, .86):
        v.add(Chain([at(z - .012), at(z + .012)], [.024 * S, .024 * S]), 'handR', 'gold', .002)
    v.add(Chain([at(-.86), at(-.92), at(-1.0)], [.026 * S, .018 * S, .001 * S]), 'handR', 'steel', 0)
    v.add(Egg(at(.97, .010), (.036 * S, .052 * S, .075 * S)), 'handR', 'gold', .012)
    v.add(Chain([at(.98, .04), at(.93, .085), at(.84, .10)], [.018 * S, .012 * S, .001 * S]), 'handR', 'gold', .006)
    v.add(Chain([at(.98, -.03), at(1.05, -.055), at(1.10, -.050)], [.018 * S, .014 * S, .003 * S]), 'handR', 'gold', .006)
    v.add(Chain([at(1.0, .034), at(1.07, .050), at(1.12, .040)], [.016 * S, .013 * S, .003 * S]), 'handR', 'gold', .006)
    for x in (-.026, .026):
        v.add(Egg(at(.985, .040, x), .010 * S), 'handR', 'red-eye', 0)
    v.add(Chain([at(1.02, -.004), at(1.16, .016), at(1.32, .010), at(1.46, .045), at(1.56, .120)], [.030 * S, .064 * S, .070 * S, .050 * S, .002 * S], .17, (1, 0, 0), 24), 'handR', 'steel', .004)
    v.add(Chain([at(1.20, .060), at(1.25, .105), at(1.21, .150)], [.024 * S, .016 * S, .001 * S], .24, (1, 0, 0)), 'handR', 'steel', .008)
    tassel = hang('tassel', at(.90, -.02), at(.90, -.30), .035, lambda u, v: {'handR': np.ones_like(u)}, 'redcloth', 2, .02, 3, 1.5, 4, 8, bow=.0, curve_=.1)
    bones = F.bones([('hair0', 'head', H(0, .05, -.12)), ('hair1', 'hair0', F.T(0, 1.62, -.17)), ('hair2', 'hair1', F.T(0, 1.42, -.21)), *sk])
    finish('lord', OUT, bones, [c, h, w, *skirt, v, tassel], look=lambda p: 1.75 if p[1] > F.J['neck'][1] + .04 and p[2] > F.HC[2] - .01 and abs(p[0]) < .16 else 1)


# The gaolers of the underworld. They share their armour: black iron, bronze rims and red sashes. ------------------------
def gaoler(F, c, w, extra=()):
    S = F.S
    pauldron(w, F, 'iron', 'bronze', 3, 1.04)
    cuff(w, c, F, 'uArmL', 'fArmL', .70, .80, 'uArmL', 'bronze', None, .006, .007)
    cuff(w, c, F, 'fArmL', 'handL', .30, .88, 'fArmL', 'iron', 'bronze', .007, .008)
    G = F.limb('fArmL', 'handL')
    for i in range(3):
        for z in (-.024, .024):
            w.add(Egg(G(.42 + i * .16, .044 * F.arms, z), .0105 * S), 'fArmL', 'bronze', .002)
    yb = 1.05 + F.up
    girdle(w, c, F, yb, .060, 'blackleather', rim='bronze', off=.010, thick=.012)
    lion_plate(w, outside(c, 0, (yb - .005) * S, .024), 1.30, 'bronze')
    # A breastplate hung on straps: a mirror of iron with a bronze rim.
    y = F.T(0, 1.40, 0)[1]
    q0 = outside(c, 0, float(y), .018)
    w.add(Shell(c, .010, .012, lambda p: np.linalg.norm((p - q0) * arr(1, 1, .55), axis=1) - .120 * S, (0, y - .2 * S, -.1), (.2 * S, y + .2 * S, .6)), 'chest', 'iron', 0)
    w.add(Shell(c, .018, .014, lambda p: np.abs(np.linalg.norm((p - q0) * arr(1, 1, .55), axis=1) - .114 * S) - .010, (0, y - .2 * S, -.1), (.2 * S, y + .2 * S, .6)), 'chest', 'bronze', .002)
    w.add(Egg(q0 + arr(0, 0, .010), (.040 * S, .040 * S, .020 * S)), 'chest', 'bronze', .008)
    w.add(Egg(q0 + arr(0, 0, .024), (.020 * S, .020 * S, .014 * S)), 'chest', 'red-gem', .001)
    for a, b in ((F.T(.075, 1.47, .1), F.T(.17, 1.64, -.02)), (F.T(.095, 1.34, .1), F.T(.19, 1.24, -.03))):
        line = unit(np.cross(unit(a - b), arr(0, 0, 1)))
        lo, hi = np.minimum(a, b), np.maximum(a, b)
        w.add(Shell(c, .008, .008, lambda p, line=line, a=a, lo=lo, hi=hi: np.maximum(np.abs((p - a) @ line) - .018 * S, np.maximum(lo[1] - .02 - p[:, 1], p[:, 1] - hi[1] - .06)), lo - .1, hi + arr(.1, .1, .25)), c, 'blackleather', 0)
    paint('red-gem')(lambda c: (mix(rgb('#7a0a10'), rgb('#ff5a3a'), smooth(-.2, .6, c.n[:, 1])), .12, 0, .35))
    paint('scale', relief=lamellar)(lambda c: (mix(mix(rgb('#1d1b20'), rgb('#6a6874'), .5 + .5 * np.sin(c.v * 40)), rgb('#4a1512'), SCALES(9, 11)(c)) * (.8 + .4 * fbm(c.p * 30, 3))[:, None], .45, .85 - .8 * SCALES(9, 11)(c), 0))
    return war_skirt(F, c, yb - .050, 'redcloth')


def torque(w, c, F, kind='iron', spikes=True, y=1.60, r=.020):
    """A gaoler's collar, with teeth on it."""
    S = F.S
    c0 = F.T(0, y, -.01)
    for i in range(26):
        a, b = i / 25 * math.pi, (i + 1) / 25 * math.pi
        R = .112 * F.neck * S
        at = lambda a: c0 + arr(math.sin(a) * R, .075 * S * (a / math.pi) - .012 * S, math.cos(a) * R * 1.02)
        if i < 25:
            w.add(Chain([at(a), at(b)], [r * S, r * S]), 'neck', kind, .002)
        if spikes and i % 4 == 2:
            p = at(a)
            d = unit(p - arr(0, p[1] - .03, c0[2]))
            w.add(Chain([p, p + d * .070 * S], [.013 * S, .001]), 'neck', 'bronze', .002)


def ox():
    paint('skin', relief=lambda c, p: pores(c, p) * .7 + .0010 * strands(c, p, 260, .05))(painted('#0c1018', '#29364a', '#5d7088', '#2a2030', lambda p, n: .6 * smooth(.55, .25, p[:, 1] + .3 * n)))
    paint('nose', relief=pores)(leather('#0a0708', '#2d2023', '#6a4c4e'))
    F = Figure(S=1.18, hunch=(.12, .20), wide=1.30, upper=.36, fore=.34, leg=1.0, spread=.62, bend=.35, arms=1.48, chest=1.30, legs=1.26, neck=1.75, belly=.30, head=1.14, nod=.30, jut=.075, stance=1.8, hands=1.45, crouch=.04)
    c = Clay('body', (0, 0, -.56), (1.24, 2.56, .82), .0058, faces=9800)
    F.trunk(c).arm(c).hand(c, claw=.034, grip=.02).leg_(c).hoof(c, 1.34)
    S, H, k = F.S, F.H, F.S * F.head
    egg = lambda p, r, bone='head', kd='skin', q=.012, t=(0, 0, 0): c.add(Egg(H(*p), [x * k for x in r], (F.nod + t[0], t[1], t[2])), bone, kd, q * k)
    run = lambda pts, r, bone='head', kd='skin', q=.010, flat=1., side=(0, 0, 1): c.add(Chain([H(*p) for p in pts], [x * k for x in r], flat, side), bone, kd, q * k)
    egg((0, .022, -.010), (.092, .090, .100), q=.03)
    run([(0, .060, .050), (0, .010, .105), (0, -.040, .165), (0, -.070, .215)], (.070, .062, .054, .060), q=.03)
    egg((0, -.040, .010), (.074, .080, .080), q=.03)
    run([(.052, -.010, .050), (.070, -.045, .040), (.056, -.085, .050)], (.026, .034, .026), 'jaw', q=.02)
    run([(.056, -.085, -.005), (.050, -.108, .070), (.034, -.122, .150), (0, -.124, .200)], (.030, .030, .026, .030), ['head', 'jaw', 'jaw', 'jaw'], q=.02)
    egg((0, -.105, .110), (.044, .026, .090), 'jaw', q=.02)
    # A heavy brow with the eyes set to the sides under it.
    run([(.016, .076, .082), (.050, .070, .086), (.082, .056, .056), (.092, .040, .010)], (.014, .020, .018, .010))
    c.cut(Egg(H(.074, .036, .082), (.022 * k, .014 * k, .022 * k), (F.nod, .5, -.2)), .008 * k)
    c.add(Egg(H(.066, .035, .066), (.0185 * k,) * 3), 'head', 'ember', 0)
    run([(.050, .034, .096), (.074, .050, .086), (.090, .044, .052)], (.0045, .0065, .004), q=.004)
    run([(.050, .030, .096), (.076, .020, .084), (.092, .032, .052)], (.004, .0055, .0035), q=.004)
    for i in range(4):
        run([(.004, .028 - i * .016, .128 + i * .014), (.022, .030 - i * .015, .122 + i * .014), (.042, .022 - i * .014, .104 + i * .014)], (.004, .0058, .003), q=.004)
    # A wet nose with wide nostrils, lips drawn back.
    egg((0, -.062, .246), (.056, .040, .030), kd='nose', q=.014)
    run([(.018, -.040, .262), (.044, -.040, .256), (.056, -.060, .240), (.040, -.082, .250)], (.010, .013, .012, .009), kd='nose', q=.008)
    c.cut(Chain([H(.030, -.056, .285), H(.036, -.060, .245)], [.0165 * k, .011 * k], .7, (0, 1, 0)), .006 * k, 'mouth')
    c.cut(Chain([H(-.05, -.100, .215), H(0, -.098, .262), H(.05, -.100, .215), H(.066, -.096, .150), H(.064, -.086, .110)], [.0085 * k, .0095 * k, .0085 * k, .0075 * k, .003 * k], n=16), .005 * k, 'mouth')
    for i in range(8):
        x, z = .006 + i * .0105, .244 - (i * .0105 / .075) ** 2 * .075
        up = H(x * .86, -.086, z)
        c.add(Chain([up, H(x * .86, -.106, z + .002)], [.0068 * k, .0050 * k], .7), 'head', 'tooth', .0005)
        if i in (5, 6):
            c.add(Chain([H(x * .86, -.112, z), H(x * .95, -.085, z + .006), H(x * 1.0, -.062, z + .002)], [.0088 * k, .0070 * k, .001 * k], n=6), 'jaw', 'tooth', .001)
    # Ears under the horns, and horns wider than the shoulders.
    n = unit(arr(.1, .4, .9))
    c.add(Chain([H(.086, .038, -.022), H(.135, .040, -.034), H(.200, .010, -.046)], [.020 * k, .033 * k, .002 * k], .36, n), 'head', 'skin', .010 * k)
    c.cut(Chain([H(.100, .040, -.004), H(.140, .040, -.016), H(.180, .020, -.026)], [.008 * k, .019 * k, .002 * k], .45, n), .004 * k)
    horn(c, F, [(.052, .076, .000), (.120, .096, -.022), (.210, .100, -.020), (.290, .150, .030), (.310, .240, .090), (.268, .318, .130)], (.044, .046, .038, .030, .019, .0014), 'horn', (18, .15))
    # A forelock, a ridge of hair down the neck, a tail with a tuft.
    h = Clay('mane', (0, .55, -.75), (.32, 2.60, .52), .0052, faces=3600, room=1.)
    q, rows = random.Random(8), []
    for i in range(16):
        x = q.uniform(0, .05)
        rows.append(([H(x, .104, .010 + q.uniform(-.04, .03)), H(x * 1.3, .118, .066), H(x * 1.5, .080, .112), H(x * 1.4, .030 - q.random() * .03, .134)], q.uniform(.012, .018) * S, 'head'))
    for i in range(40):
        t = q.random()
        a = H(0, .10, -.06) * (1 - t) + F.T(0, 1.50, -.16) * t
        x = q.uniform(0, .05)
        rows.append(([a + arr(x, 0, .01), a + arr(x * 1.6, .055, -.055), a + arr(x * 2.4, .02, -.13), a + arr(x * 3, -.09 - q.random() * .06, -.165)], q.uniform(.020, .030) * S, ['head', 'neck', 'neck'] if t < .5 else 'chest'))
    for i in range(12):
        x = q.uniform(0, .030)
        rows.append(([H(x, -.140, .14 - x), H(x * 1.2, -.180, .145 - x), H(x * .9, -.225 - q.random() * .03, .13)], .012 * S, 'jaw'))
    t0 = F.T(0, 1.02, -.15)
    tail = [t0 + arr(0, 0, .04), t0 + arr(0, -.06, -.10), t0 + arr(0, -.24, -.17), t0 + arr(0, -.46, -.17), t0 + arr(0, -.64, -.14)]
    h.add(Chain(tail, [.040, .030, .022, .018, .018], n=16), ['hips', 'tail0', 'tail1', 'tail1', 'tail2'], 'blackhair', .01)
    for i in range(9):
        a = i * TAU / 9
        x = abs(math.sin(a)) * .03
        rows.append(([tail[-1] + arr(0, .06, 0), tail[-1] + arr(x, -.02, math.cos(a) * .05), tail[-1] + arr(x * 1.2, -.12, math.cos(a) * .045), tail[-1] + arr(x * .3, -.24, 0)], .024 * S, 'tail2'))
    locks(h, rows, 'blackhair')
    w = Clay('iron', (0, .3, -.52), (1.1, 2.12, .95), .0054, faces=8000, room=.95)
    skirt, sk = gaoler(F, c, w)
    torque(w, c, F, y=1.585, r=.024)
    ring(w, H(0, -.098, .268), .034 * k, .0068 * k, 'head', 'gold', up=(0, math.cos(.2), .2), n=18)
    for t in (.30, .62):
        p = [H(.120, .096, -.022), H(.210, .100, -.020), H(.290, .150, .030), H(.310, .240, .090)]
        from flesh import curve
        q1 = curve(np.array(p), 30)
        i = int(t * 28)
        w.add(Chain([q1[i], q1[i + 2]], [.0445 * k * (1 - t * .32), .0425 * k * (1 - t * .32)]), 'head', 'bronze', .001)
    K = F.limb('shinL', 'footL')
    cuff(w, c, F, 'shinL', 'footL', .10, .74, 'shinL', 'iron', 'bronze', .008, .009)
    # The halberd: a crescent axe, a spear head and a hook.
    g0, fw, dn, o = grip(F)
    at = lambda z, y=0., x=0.: g0 + fw * z * S + arr(x, y, 0) * S
    v = weapon('halberd', at(-.98), at(1.55), .36 * S, 5200, .0058)
    v.add(Chain([at(-.86), at(1.12)], [.0205 * S, .0205 * S]), 'handR', 'lacquer', 0)
    paint('lacquer')(leather('#0c0a0b', '#1f1a1c', '#4a3a36'))
    for z in (-.85, -.55, -.24, .24, .52, .80, 1.08):
        v.add(Chain([at(z - .016), at(z + .016)], [.030 * S, .030 * S]), 'handR', 'bronze', .002)
    v.add(Chain([at(-.86), at(-.96)], [.030 * S, .001]), 'handR', 'iron', 0)
    v.add(Chain([at(1.08), at(1.18), at(1.36), at(1.52)], [.024 * S, .040 * S, .034 * S, .001], .28, (1, 0, 0)), 'handR', 'steel', .006)
    v.add(Slab(at(.98), (.024 * S, .055 * S, .060 * S), soft=.012), 'handR', 'iron', .008)
    # The crescent: a disc with a bite taken out of it.
    mid = at(.98, .150)
    v.add(Dome(Egg(mid + arr(0, .02 * S, 0), (.034 * S, .215 * S, .215 * S)), .011 * S, lambda p, mid=mid: np.maximum(-np.linalg.norm((p - mid + arr(0, .125 * S, 0)) * arr(.0, 1, 1), axis=1) + .165 * S, (mid[1] - .10 * S) - p[:, 1])), 'handR', 'steel', 0)
    v.add(Chain([at(.98, .03), at(.98, .15)], [.030 * S, .040 * S], .5, (1, 0, 0)), 'handR', 'iron', .012)
    v.add(Chain([at(.98, -.03), at(1.0, -.11), at(.93, -.20)], [.030 * S, .022 * S, .001], .4, (1, 0, 0)), 'handR', 'steel', .008)
    tassel = hang('tassel', at(.86, -.02), at(.86, -.26), .032, lambda u, v: {'handR': np.ones_like(u)}, 'redcloth', 2, .02, 3, 1.5, 4, 8, bow=.0, curve_=.1)
    bones = F.bones([('tail0', 'hips', tail[0]), ('tail1', 'tail0', tail[2]), ('tail2', 'tail1', tail[3]), *sk])
    finish('ox', OUT, bones, [c, h, w, *skirt, v, tassel], look=lambda p: 1.6 if p[1] > F.J['neck'][1] - .05 and p[2] > F.HC[2] - .01 and abs(p[0]) < .16 else 1)


def horse():
    paint('skin', relief=lambda c, p: pores(c, p) * .7 + .0010 * strands(c, p, 260, .05))(painted('#221c28', '#6b6272', '#aaa0ae', '#4a2c3c', lambda p, n: .7 * smooth(.62, .25, p[:, 1] + .3 * n)))
    paint('nose', relief=pores)(leather('#1a1418', '#4a3f49', '#857682'))
    F = Figure(S=1.19, hunch=(.10, .16), wide=1.16, upper=.36, fore=.35, leg=1.06, spread=.60, bend=.38, arms=1.24, chest=1.14, legs=1.10, neck=1.45, belly=.0, head=1.12, nod=.42, jut=.085, stance=1.6, hands=1.42, crouch=.04)
    c = Clay('body', (0, 0, -.56), (1.12, 2.70, .86), .0058, faces=9800)
    F.trunk(c).arm(c).hand(c, claw=.044, grip=.02).leg_(c).hoof(c, 1.26)
    S, H, k = F.S, F.H, F.S * F.head
    egg = lambda p, r, bone='head', kd='skin', q=.012, t=(0, 0, 0): c.add(Egg(H(*p), [x * k for x in r], (F.nod + t[0], t[1], t[2])), bone, kd, q * k)
    run = lambda pts, r, bone='head', kd='skin', q=.010, flat=1., side=(0, 0, 1): c.add(Chain([H(*p) for p in pts], [x * k for x in r], flat, side), bone, kd, q * k)
    egg((0, .040, -.005), (.070, .082, .092), q=.03)
    run([(0, .050, .050), (0, .022, .125), (0, -.014, .205), (0, -.046, .262)], (.060, .051, .044, .050), q=.03)
    # The great flat cheek of a horse, and the long jaw under it.
    egg((.040, -.022, .030), (.034, .080, .080), q=.03)
    run([(.050, -.060, -.005), (.044, -.088, .060), (.031, -.090, .150), (.022, -.098, .222), (0, -.102, .250)], (.032, .032, .027, .026, .030), ['head', 'jaw', 'jaw', 'jaw', 'jaw'], q=.02)
    egg((0, -.080, .090), (.036, .030, .100), 'jaw', q=.02)
    run([(.052, .032, .075), (.060, -.004, .130), (.040, -.030, .200)], (.010, .011, .006), q=.012)
    run([(.018, .086, .070), (.048, .080, .072), (.070, .060, .046)], (.012, .017, .010))
    c.cut(Egg(H(.066, .052, .072), (.020 * k, .013 * k, .022 * k), (F.nod, .6, -.15)), .008 * k)
    c.add(Egg(H(.056, .051, .060), (.0175 * k,) * 3), 'head', 'ember', 0)
    run([(.046, .050, .092), (.066, .066, .078), (.076, .056, .044)], (.0045, .0062, .0035), q=.004)
    run([(.046, .046, .092), (.068, .037, .076), (.078, .046, .044)], (.004, .0052, .0035), q=.004)
    for i in range(3):
        run([(.004, .006 - i * .020, .172 + i * .030), (.020, .004 - i * .020, .168 + i * .030), (.036, -.012 - i * .018, .156 + i * .028)], (.003, .0045, .002), q=.004)
    egg((0, -.040, .280), (.037, .042, .034), kd='nose', q=.022)
    # A loose upper lip that hangs over the teeth, and slit nostrils on either side.
    egg((0, -.068, .290), (.030, .024, .026), kd='nose', q=.014)
    run([(.022, -.016, .286), (.041, -.022, .282), (.049, -.046, .266), (.040, -.062, .270)], (.007, .0105, .0105, .007), kd='nose', q=.008)
    c.cut(Chain([H(.050, -.026, .298), H(.052, -.044, .286), H(.040, -.054, .276)], [.0085 * k, .0105 * k, .0050 * k], .8, (0, 1, 0)), .005 * k, 'mouth')
    # Lips drawn right back: a horse has no business with teeth like these.
    c.cut(Chain([H(-.045, -.086, .245), H(0, -.086, .302), H(.045, -.086, .245), H(.050, -.076, .180), H(.052, -.064, .125)], [.0085 * k, .0095 * k, .0085 * k, .0070 * k, .003 * k], n=16), .005 * k, 'mouth')
    for i in range(10):
        s = i / 9
        x, z = .005 + .046 * min(1, s * 1.7) ** .8, .288 - .150 * s ** 1.25
        c.add(Chain([H(x * .9, -.072, z), H(x * .9, -.090, z + .002)], [.0062 * k, .0040 * k], .7), 'head', 'tooth', .0005)
        c.add(Chain([H(x * .86, -.102, z - .004), H(x * .86, -.085, z - .002)], [.0060 * k, .0036 * k], .7), 'jaw', 'tooth', .0005)
    n = unit(arr(.35, .0, .95))
    c.add(Chain([H(.040, .104, -.020), H(.056, .150, -.020), H(.056, .215, -.010)], [.017 * k, .026 * k, .0015 * k], .5, n), 'head', 'skin', .010 * k)
    c.cut(Chain([H(.046, .118, .002), H(.060, .152, -.002), H(.058, .196, .002)], [.007 * k, .014 * k, .001 * k], .6, n), .004 * k)
    # Two short horns say that this is no horse.
    horn(c, F, [(.020, .112, .040), (.030, .160, .036), (.040, .205, .006), (.044, .226, -.040)], (.016, .0145, .010, .001), 'blackhorn', (10, .16))
    h = Clay('mane', (0, .55, -.80), (.36, 2.68, .56), .0052, faces=5200, room=1.)
    q, rows = random.Random(11), []
    for i in range(14):
        x = q.uniform(0, .032)
        rows.append(([H(x, .118, .000 + q.uniform(-.03, .03)), H(x * 1.4, .136, .060), H(x * 1.8, .096, .118), H(x * 2.0, .030 - q.random() * .03, .150)], q.uniform(.011, .016) * S, 'head'))
    for i in range(62):
        t = q.random()
        a = H(0, .118, -.055) * (1 - t) + F.T(0, 1.42, -.15) * t
        x = q.uniform(0, .045)
        l = q.uniform(.8, 1.35)
        rows.append(([a + arr(x * .5, 0, .012), a + arr(x * 1.2 + .01, .058, -.060), a + arr(x * 2.4 + .02, .0, -.150 * l), a + arr(x * 3.4 + .02, -.20 * l, -.200 * l)], q.uniform(.020, .030) * S, ['head', 'hair0', 'hair0', 'hair1'] if t < .5 else ['chest', 'hair1', 'hair1', 'hair2']))
    t0 = F.T(0, 1.03, -.13)
    tail = [t0 + arr(0, .01, .04), t0 + arr(0, .02, -.09), t0 + arr(0, -.16, -.20), t0 + arr(0, -.44, -.22), t0 + arr(0, -.74, -.17)]
    for i in range(18):
        x, z = q.uniform(0, .05), q.uniform(-.03, .03)
        rows.append(([tail[0], tail[1] + arr(x * .5, z, 0), tail[2] + arr(x, z, z), tail[3] + arr(x * 1.2, z, z), tail[4] + arr(x * .8, -q.random() * .15, z)], q.uniform(.020, .030) * S, ['hips', 'tail0', 'tail1', 'tail2', 'tail2']))
    locks(h, rows, 'blackhair')
    w = Clay('iron', (0, .3, -.52), (1.06, 2.30, .92), .0054, faces=8000, room=.95)
    skirt, sk = gaoler(F, c, w)
    torque(w, c, F, y=1.575, r=.022)
    cuff(w, c, F, 'shinL', 'footL', .10, .74, 'shinL', 'iron', 'bronze', .008, .009)
    # A plate of bronze down the face, and a bridle.
    w.add(Chain([H(0, .112, .072), H(0, .066, .108), H(0, .026, .168), H(0, -.002, .222)], [.026 * k, .034 * k, .027 * k, .008 * k], .30, unit(arr(0, 1, .55))), 'head', 'bronze', .003)
    w.add(Egg(H(0, .080, .108), (.013 * k, .013 * k, .010 * k)), 'head', 'red-gem', .001)
    # A hook on a chain. The chain is wound about the arm; the hook hangs from the fist.
    g0, fw, dn, o = grip(F)
    at = lambda z, y=0., x=0.: g0 + fw * z * S + arr(x, y, 0) * S
    v = weapon('hook', at(-.20), at(.74), .36 * S, 7600, .0050)
    v.add(Chain([at(-.13), at(.24)], [.0195 * S, .0175 * S]), 'handR', 'blackleather', 0)
    for z in (-.13, .10, .24):
        v.add(Chain([at(z - .014), at(z + .014)], [.029 * S, .029 * S]), 'handR', 'bronze', .002)
    v.add(Chain([at(.24), at(.40, .02), at(.54, .015), at(.64, -.06), at(.62, -.17), at(.50, -.20), at(.42, -.13)], [.020 * S, .030 * S, .036 * S, .038 * S, .030 * S, .018 * S, .001], .42, (1, 0, 0), 30), 'handR', 'steel', .004)
    v.add(Chain([at(.56, .02), at(.64, .07), at(.72, .10)], [.020 * S, .014 * S, .001], .42, (1, 0, 0)), 'handR', 'steel', .006)
    m = arr(-1, 1, 1)
    G = lambda t, x, z: F.limb('fArmL', 'handL')(t, x, z) * m
    coil = [G(.16 + .62 * i / 40, math.cos(i * .78) * .080 * F.arms, math.sin(i * .78) * .080 * F.arms) for i in range(41)]
    links(v, coil, .021 * S, 'fArmR')
    drop = [at(-.14), at(-.20, -.10), at(-.10, -.24), at(.10, -.26), at(.18, -.12), at(.20, -.03)]
    links(v, drop, .021 * S, 'handR')
    bones = F.bones([('hair0', 'head', H(0, .11, -.05)), ('hair1', 'hair0', F.T(0, 1.60, -.17)), ('hair2', 'hair1', F.T(0, 1.42, -.22)), ('tail0', 'hips', tail[0]), ('tail1', 'tail0', tail[2]), ('tail2', 'tail1', tail[3]), *sk])
    finish('horse', OUT, bones, [c, h, w, *skirt, v], look=lambda p: 1.6 if p[1] > F.J['neck'][1] - .05 and p[2] > F.HC[2] - .01 and abs(p[0]) < .16 else 1)


# Six-armed Asura: three faces, six weapons, and a wheel of fire at the back. -------------------------------------------
@paint('fire')
def fire(c):
    return mix(mix(rgb('#ff3a0c'), rgb('#ff8a1e'), smooth(.1, .5, c.t)), rgb('#ffe07a'), smooth(.55, 1, 1 - c.t) * .5 + .2 * smooth(.3, .8, c.bent)), .5, 0, .55 + .3 * (1 - c.t)


def asura():
    paint('skin', relief=pores)(painted('#060a22', '#182a66', '#4568be', '#34205a'))
    paint('blue-cloth', relief=weave)(cloth('#0a0f24', '#1c2a5e', '#34509a', '#d8ab58'))
    F = Figure(S=1.36, hunch=(.02, .06), wide=1.20, upper=.34, fore=.32, leg=1.08, spread=.72, bend=.42, arms=1.18, chest=1.16, legs=1.10, neck=1.30, belly=.0, head=1.06, nod=.0, jut=.02, stance=1.7, hands=1.34, crouch=.03)
    J, S = F.J, F.S
    # Two more pairs of arms: one flung up, one held low.
    J['uArm2L'] = F.T(.205, 1.605, -.055)
    J['fArm2L'] = J['uArm2L'] + unit(arr(.90, .34, -.04)) * .33 * S
    J['hand2L'] = J['fArm2L'] + unit(arr(.30, .92, .22)) * .31 * S
    J['uArm3L'] = F.T(.185, 1.435, -.045)
    J['fArm3L'] = J['uArm3L'] + unit(arr(.66, -.74, -.10)) * .32 * S
    J['hand3L'] = J['fArm3L'] + unit(arr(.42, -.46, .78)) * .31 * S
    c = Clay('body', (0, 0, -.62), (1.40, 3.05, .92), .0068, faces=13500)
    F.trunk(c)
    c.add(Chain([F.T(.10, 1.56, -.08), F.T(.205, 1.605, -.06)], [.085 * S, .080 * S]), 'chest', 'skin', .04)
    c.add(Chain([F.T(.10, 1.42, -.05), F.T(.185, 1.435, -.045)], [.085 * S, .074 * S]), 'chest', 'skin', .04)
    F.arm(c).hand(c, claw=.036, grip=.02)
    for i in ('2', '3'):
        F.arm(c, a=f'uArm{i}L', b=f'fArm{i}L', h=f'hand{i}L', roll='chest', size=.92)
        F.hand(c, claw=.036, grip=.02, b=f'fArm{i}L', h=f'hand{i}L', f=f'fing{i}L', t=f'thumb{i}L', size=.95)
    F.leg_(c).foot(c, 5, .034, size=1.2)
    look = dict(kind='skin', eye='ember', muzzle=.0, brow=1.20, nose=1.10, ear=0, cheek=1.05, wide=1.0, grin=.042, tusk_at=.030, slant=1.4)
    face(c, F, **look, tusk=.030, fang=.020, open_=.75, jaw=1.05)
    for half in (1, -1):
        F.yaw, F.half, F.shift = 1.45, half, arr(.028, .0, -.018)
        face(c, F, **look, tusk=.036, fang=.026, open_=1.25, jaw=1.0)
    F.yaw, F.half, F.shift = 0., 1, arr(0, 0, 0)
    H, k = F.H, S * F.head
    # A third eye, upright in the middle of the brow.
    c.cut(Egg(H(0, .062, .110), (.0070 * k, .017 * k, .012 * k)), .005 * k)
    c.add(Egg(H(0, .062, .092), (.0085 * k, .0145 * k, .0100 * k)), 'head', 'ember', 0)
    # Hair drawn up through the crown and blown out like fire.
    h = Clay('hair', (0, 2.2, -.75), (.55, 3.35, .45), .0056, faces=5200, room=.95)
    q, rows = random.Random(4), []
    for i in range(26):
        a = i / 26 * math.pi
        s, z = math.sin(a), math.cos(a)
        rows.append(([H(.082 * s, .055, .082 * z - .012), H(.074 * s, .100, .070 * z - .012), H(.040 * s, .135, .036 * z - .02), H(.012 * s, .160, .010 * z - .02)], .020 * S, 'head'))
    for i in range(46):
        a, l = q.uniform(0, math.pi), q.uniform(.7, 1.25)
        s, z = math.sin(a), math.cos(a)
        rows.append(([H(.016 * s, .150, .014 * z - .02), H(.050 * s, .205, .040 * z - .035), H(.100 * s * l, .275 * l ** .5, .070 * z - .075), H(.110 * s * l + .012, .330 * l, .050 * z - .150 * l), H(.085 * s * l, .345 * l + .02, -.215 * l)], q.uniform(.017, .028) * S, ['head', 'hair0', 'hair0', 'hair1', 'hair1']))
    for i in range(16):
        x = q.uniform(.0, .06)
        rows.append(([H(x, -.02, -.10), F.T(x * 1.2, 1.58, -.165), F.T(x * 1.6, 1.42, -.19), F.T(x * 1.3, 1.24 - q.random() * .1, -.165)], q.uniform(.020, .028) * S, ['head', 'chest', 'chest']))
    locks(h, rows, 'redhair')
    # Gold.
    w = Clay('gold', (0, .0, -.70), (1.38, 3.0, .86), .0062, faces=12000, room=.95)
    ring(w, H(0, .150, -.02), .026 * k, .0085 * k, 'head', 'gold', up=(0, 0, 1), n=16)
    for i in range(26):
        a, b = i / 25 * math.pi, (i + 1) / 25 * math.pi
        at = lambda a: H(.092 * math.sin(a), .070 + .012 * math.cos(a * 4), .098 * math.cos(a) - .010)
        if i < 25:
            w.add(Chain([at(a), at(b)], [.0088 * k, .0088 * k]), 'head', 'gold', .001)
    for a, s in ((0, 1.25), (.62, .95), (1.45, 1.15), (2.2, .9), (2.95, .95)):
        p = H(.094 * math.sin(a), .078, .100 * math.cos(a) - .010)
        d = unit(arr(math.sin(a) * .5, 1, math.cos(a) * .5))
        w.add(Chain([p, p + d * .032 * s * k, p + d * .066 * s * k, p + d * .092 * s * k], [.012 * k, .019 * s * k, .012 * k, .0008], .5, (math.sin(a), 0, math.cos(a))), 'head', 'gold', .003)
        w.add(Egg(p + d * .026 * k + unit(arr(math.sin(a), 0, math.cos(a))) * .009 * k, (.0085 * s * k,) * 3), 'head', 'red-gem', .0)
    paint('red-gem')(lambda c: (mix(rgb('#7a0a10'), rgb('#ff5a3a'), smooth(-.2, .6, c.n[:, 1])), .12, 0, .5))
    for i, (a, b, h_) in enumerate((('uArmL', 'fArmL', 'handL'), ('uArm2L', 'fArm2L', 'hand2L'), ('uArm3L', 'fArm3L', 'hand3L'))):
        cuff(w, c, F, a, b, .60, .72, a, 'gold', None, .006, .008, .13)
        A = F.limb(a, b)
        w.add(Egg(A(.62, .062 * F.arms, 0), (.022 * S, .034 * S, .026 * S)), a, 'gold', .006)
        w.add(Egg(A(.63, .078 * F.arms, 0), (.010 * S,) * 3), a, 'red-gem', .001)
        cuff(w, c, F, b, h_, .56, .90, b, 'gold', 'bronze', .006, .008, .12)
    # A collar in three rows, with drops.
    for r_, (y, sc) in enumerate(((1.600, 1.0), (1.565, 1.32), (1.525, 1.62))):
        line = np.array([outside(c, a, float(F.T(0, y + .06 * (a / math.pi) ** 1.5, 0)[1]), .012 * S, .20 * S * sc, (0, float(J['neck'][2] - .01))) for a in np.linspace(0, math.pi * .80, 60)])
        run_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
        n = int(run_[-1] / (.037 * S))
        for i in range(n):
            p = arr(*(np.interp((i + .5) / n * run_[-1], run_, line[:, j]) for j in range(3)))
            w.add(Egg(p, (.0205 * S,) * 3), 'chest', 'gold' if (i + r_) % 4 else 'red-gem', .003)
    for i in range(5):
        p = outside(c, i * .30, float(F.T(0, 1.470 - .02 * (i == 0), 0)[1]), .012 * S, .30 * S)
        w.add(Chain([p + arr(0, .030 * S, 0), p, p - arr(0, .034 * S, 0)], [.006 * S, .018 * S, .002 * S], .6), 'chest', 'gold', .003)
    yb = 1.05 + F.up
    girdle(w, c, F, yb, .056, 'blackleather', rim='gold', off=.010, thick=.012)
    girdle(w, c, F, yb + .078, .028, 'sash', 'spine', off=.008, thick=.014)
    paint('sash', relief=lambda c, p: .0030 * noise(p * arr(16, 120, 16), 3))(leather('#2a0a0c', '#8a1f1f', '#c0452c'))
    lion_plate(w, outside(c, 0, (yb - .005) * S, .024), 1.45)
    cuff(w, c, F, 'shinL', 'footL', .74, .90, 'shinL', 'gold', None, .006, .009)
    cuff(w, c, F, 'shinL', 'footL', .06, .16, 'shinL', 'gold', None, .006, .009)
    skirt, sk = war_skirt(F, c, yb - .045, 'blue-cloth', .66, 'scale')
    paint('scale', relief=lamellar)(lambda c: (mix(mix(rgb('#6b4215'), rgb('#d9a547'), .55 + .45 * np.sin(c.v * 40)), rgb('#101632'), SCALES(9, 11)(c)) * (.85 + .3 * fbm(c.p * 30, 3))[:, None], .36 + .3 * SCALES(9, 11)(c), .9 - .8 * SCALES(9, 11)(c), 0))
    # The wheel of fire.
    e = Clay('halo', (0, 1.55, -.78), (.95, 3.42, -.20), .0068, faces=4200, room=.7)
    o0 = arr(0, float(H(0, .02, 0)[1]) - .05, float(J['chest'][2]) - .34)
    for i in range(30):
        a, b = i / 30 * math.pi, (i + 1) / 30 * math.pi
        for R, t in ((.52, .020), (.45, .010)):
            e.add(Chain([o0 + arr(math.sin(x) * R, math.cos(x) * R, 0) for x in (a, b)], [t, t]), 'chest', 'gold', .002)
    for i in range(17):
        a = (i + .25) / 17 * math.pi
        s = (1.25 if i % 2 == 0 else .8) * (1.15 - .35 * a / math.pi)
        d, t = arr(math.sin(a), math.cos(a), 0), arr(math.cos(a), -math.sin(a), 0)
        p = o0 + d * .52
        e.add(Chain([p - d * .02, p + d * .10 * s + t * .030 * s, p + d * .20 * s - t * .012 * s, p + d * .32 * s + t * .045 * s], [.040, .046 * s, .028 * s, .001], .42, (0, 0, 1)), 'chest', 'fire', .012)
    for i in range(6):
        a = (i + .5) / 6 * math.pi
        d = arr(math.sin(a), math.cos(a), 0)
        e.add(Chain([o0 + d * .12, o0 + d * .46], [.011, .011]), 'chest', 'gold', .004)
        e.add(Egg(o0 + d * .30, (.024, .024, .014)), 'chest', 'gold', .006)
    # A heavenly sash that floats behind the shoulders and over the lowest arms.
    a2, a3 = J['uArm2L'], J['uArm3L']
    path = [F.T(.0, 1.60, -.28), F.T(.16, 1.80, -.30), a2 + arr(.20, .20, -.16), a2 + arr(.44, -.10, -.22), a3 + arr(.34, -.16, -.20), a3 + arr(.50, -.52, -.12), a3 + arr(.42, -.95, -.26), a3 + arr(.62, -1.30, -.20)]
    scarf = ribbon('scarf', path, .085, [(0, .3, 1), (.3, .6, .7), (.7, .4, .5), (.2, .3, 1), (.5, 0, .8), (.4, .1, .9)], 'redcloth', lambda u, v: {'chest': np.clip(1 - (v - .55) * 3, 0, 1), 'scarf0L': np.clip(1 - np.abs(v - .80) * 4.5, 0, 1), 'scarf1L': np.clip((v - .80) * 5, 0, 1), }, 4, 40, .004, .7, .02, True)
    # Six weapons.
    def held(b, h_, side):
        keep = J['handL'], J['fArmL']
        J['handL'], J['fArmL'] = J[h_], J[b]
        g = grip(F, side)
        J['handL'], J['fArmL'] = keep
        return g
    parts = []
    def arm_with(name, b, h_, side, up, reach=(-.3, 1.2), room=.12, faces=1500):
        """A weapon in one of the hands, `up` says how its shaft leans out of the plane of the fist."""
        g0, fw, dn, o = held(b, h_, side)
        way = unit(fw)
        v = weapon(name, g0 + way * reach[0] * S, g0 + way * reach[1] * S, room * S, faces, .0058, .85)
        parts.append(v)
        bone = h_[:-1] + ('L' if side > 0 else 'R')
        u = unit(arr(0, 1, 0) - way * way[1]) if abs(way[1]) < .9 else arr(0, 0, 1)
        x = np.cross(way, u)
        at = lambda z, y=0., t=0.: g0 + way * z * S + u * y * S + x * t * S
        return v, bone, at, x, u
    def hilt(v, b, at, l=.10, guard=.07, x=None):
        v.add(Chain([at(-l), at(l)], [.0165 * S, .0165 * S]), b, 'blackleather', 0)
        v.add(Egg(at(-l - .02), (.028 * S,) * 3), b, 'gold', .003)
        v.add(Chain([at(l + .01, -guard), at(l + .02, 0), at(l + .01, guard)], [.012 * S, .022 * S, .012 * S]), b, 'gold', .004)
    v, b, at, x, u = arm_with('sword', 'fArm2L', 'hand2L', -1, 0, (-.2, 1.12))
    hilt(v, b, at)
    v.add(Chain([at(.10), at(.45), at(.90), at(1.08)], [.038 * S, .034 * S, .028 * S, .001], .20, x), b, 'steel', .002)
    v, b, at, x, u = arm_with('wheel', 'fArm2L', 'hand2L', 1, 0, (-.36, .36), .36, 2200)
    v.add(Chain([at(-.16), at(.16)], [.016 * S, .016 * S]), b, 'blackleather', 0)
    ring(v, at(0), .20 * S, .017 * S, b, 'gold', at(1) - at(0), u, n=28)
    for i in range(12):
        a = i / 12 * TAU
        d, t = unit(at(1) - at(0)) * math.sin(a) + u * math.cos(a), unit(at(1) - at(0)) * math.cos(a) - u * math.sin(a)
        p = at(0) + d * .205 * S
        v.add(Chain([p, p + d * .055 * S + t * .012 * S, p + d * .105 * S + t * .045 * S], [.030 * S, .021 * S, .001], .28, x), b, 'steel', .004)
    v, b, at, x, u = arm_with('sabre', 'fArmL', 'handL', -1, 0, (-.2, 1.10), .22, 1600)
    hilt(v, b, at)
    v.add(Chain([at(.10), at(.40, -.020), at(.75, -.01), at(1.00, .08), at(1.08, .17)], [.036 * S, .046 * S, .064 * S, .044 * S, .001], .17, x), b, 'steel', .002)
    ring(v, at(-.16), .034 * S, .007 * S, b, 'gold', at(1) - at(0), u, n=12)
    v, b, at, x, u = arm_with('trident', 'fArmL', 'handL', 1, 0, (-1.0, 1.0), .16, 2200)
    v.add(Chain([at(-.90), at(.62)], [.0165 * S, .0165 * S]), b, 'lacquer', 0)
    paint('lacquer')(leather('#12090a', '#4a1216', '#7c2a24'))
    for z in (-.90, -.5, .25, .60):
        v.add(Chain([at(z - .012), at(z + .012)], [.025 * S, .025 * S]), b, 'gold', .002)
    v.add(Chain([at(.60), at(.76), at(.98)], [.020 * S, .026 * S, .001], .4, x), b, 'steel', .004)
    for q_ in (1, -1):
        v.add(Chain([at(.62, 0), at(.68, .075 * q_), at(.78, .105 * q_), at(.92, .080 * q_)], [.018 * S, .018 * S, .020 * S, .001], .5, x), b, 'steel', .008)
    v, b, at, x, u = arm_with('vajra', 'fArm3L', 'hand3L', -1, 0, (-.30, .58), .14, 1800)
    v.add(Chain([at(-.12), at(.20)], [.0165 * S, .0165 * S]), b, 'blackleather', 0)
    for z in (-.13, .20):
        v.add(Egg(at(z), (.030 * S,) * 3), b, 'gold', .003)
    for i in range(6):
        a = i / 6 * TAU
        y, t = math.cos(a), math.sin(a)
        v.add(Chain([at(.21, y * .02, t * .02), at(.29, y * .075, t * .075), at(.38, y * .070, t * .070), at(.50, y * .012, t * .012)], [.014 * S, .018 * S, .015 * S, .006 * S]), b, 'gold', .003)
    v.add(Chain([at(.20), at(.42), at(.57)], [.014 * S, .015 * S, .001]), b, 'gold', .003)
    v, b, at, x, u = arm_with('axe', 'fArm3L', 'hand3L', 1, 0, (-.32, .66), .26, 1700)
    v.add(Chain([at(-.26), at(.56)], [.0175 * S, .0175 * S]), b, 'lacquer', 0)
    v.add(Egg(at(-.27), (.026 * S,) * 3), b, 'gold', .003)
    mid = at(.46, .06)
    v.add(Dome(Egg(mid, (.165 * S,) * 3), .165 * S, lambda p, mid=mid, x=x, u=u, S=S: np.maximum(np.abs((p - mid) @ x) - .020 * S * (1 - .75 * smooth(.02, .15, ((p - mid) @ u) / S)), np.maximum(np.linalg.norm(p - mid, axis=1) - .165 * S, .115 * S - np.linalg.norm((p - mid) + 0 * u - u * 0 - unit(np.cross(x, u)) * np.sign((p - mid) @ unit(np.cross(x, u)))[:, None] * .205 * S, axis=1)))), b, 'steel', .0)
    v.add(Slab(at(.46), (.026 * S, .034 * S, .045 * S), soft=.008), b, 'gold', .004)
    extra = [('hair0', 'head', H(0, .15, -.02)), ('hair1', 'hair0', H(0, .27, -.10))]
    for s_, m in (('L', arr(1, 1, 1)), ('R', arr(-1, 1, 1))):
        for i in ('2', '3'):
            for n, up in ((f'uArm{i}', 'chest'), (f'fArm{i}', f'uArm{i}' + s_), (f'hand{i}', f'fArm{i}' + s_), (f'fing{i}', f'hand{i}' + s_), (f'thumb{i}', f'hand{i}' + s_)):
                extra.append((n + s_, up, J[n + 'L'] * m))
        extra += [('scarf0' + s_, 'chest', path[4] * m), ('scarf1' + s_, 'scarf0' + s_, path[6] * m)]
    finish('asura', OUT, F.bones([*extra, *sk]), [c, h, w, e, *skirt, scarf, *parts], look=lambda p: 1.6 if p[1] > J['neck'][1] + .05 and abs(p[0]) < .18 and p[2] > J['neck'][2] - .15 else 1)


# Pit Hound: a hunting dog flayed by fire, on the bones that `Prowl` moves. --------------------------------------------
def hound():
    paint('skin', relief=hide_relief)(scorched('#170f10', '#4a1d18', '#a34a30', 1.25, lambda p: (.25 + .75 * smooth(.45, .8, p[:, 1])) * smooth(.015, .085, np.abs(p[:, 0]) + .5 * smooth(.3, -.1, p[:, 2])), lambda p, n: .85 * smooth(.42, .12, p[:, 1] + .2 * n)))
    legs = {}
    J = dict(root=(0, .80, -.14), chest=(0, .84, .17), neck=(0, .92, .44), head=(0, 1.00, .66), jaw=(0, .975, .70), earL=(.06, 1.07, .64),
             uFL=(.135, .80, .36), lFL=(.170, .47, .28), pFL=(.175, .12, .31), uBL=(.120, .78, -.42), lBL=(.165, .48, -.31), pBL=(.165, .20, -.56), t0=(0, .84, -.52), t1=(0, .76, -.76), t2=(0, .66, -.98))
    c = Clay('body', (0, 0, -1.24), (.44, 1.42, 1.16), .0046, faces=9800)
    egg = lambda p, r, b, k=.03, t=(0, 0, 0), kd='skin': c.add(Egg(p, r, t), b, kd, k)
    run = lambda pts, r, b, k=.012, kd='skin', flat=1., side=(0, 0, 1): c.add(Chain(pts, r, flat, side), b, kd, k)
    # Deep in the chest, thin in the loins.
    run([(0, .80, .40), (0, .78, .18), (0, .80, -.08), (0, .82, -.30), (0, .80, -.48)], (.165, .200, .160, .120, .125), ['chest', 'chest', 'root', 'root', 'root'], .05)
    egg((0, .70, .24), (.130, .150, .21), 'chest', .05)
    for i in range(7):
        z = .34 - i * .072
        run([(.030, .955, z + .02), (.130, .90, z), (.180 - .008 * i, .78, z - .015), (.120, .63 + .012 * i, z + .02)], (.010, .015, .015, .009), 'chest' if i < 5 else 'root', .012)
    run([(.045, .955, .34), (.050, .955, .05), (.050, .935, -.40)], (.045, .042, .040), ['chest', 'chest', 'root', 'root'], .02)
    run([(0, .84, .34), (0, .92, .50), (0, .985, .64)], (.145, .115, .085), ['chest', 'neck', 'head'], .04)
    for y, x in ((.0, .075), (-.05, .055), (.05, .065)):
        run([(.10, .80 + y * .6, .38), (x + .02, .90 + y, .50), (x, .97 + y * .7, .62)], (.030, .034, .024), ['chest', 'neck', 'neck'], .012)
    # Shoulders and forelegs.
    egg((.125, .82, .30), (.070, .150, .115), 'chest', .02, (.35, 0, 0))
    run([(.125, .90, .26), (.160, .76, .33), (.175, .64, .32)], (.055, .066, .036), ['chest', 'uFL', 'uFL'], .014)
    run([(.120, .84, .20), (.170, .66, .24), (.175, .50, .26)], (.050, .068, .034), ['chest', 'uFL', 'uFL'], .014)
    run([(.135, .80, .36), (.170, .47, .28)], (.060, .046), ['uFL', 'uFL', 'lFL'], .02)
    run([(.172, .50, .285), (.190, .40, .30), (.180, .22, .30), (.175, .12, .31)], (.044, .048, .030, .028), ['uFL', 'lFL', 'lFL', 'lFL', 'pFL'], .014)
    run([(.150, .48, .26), (.152, .38, .270), (.165, .20, .285)], (.030, .034, .016), 'lFL', .010)
    egg((.172, .47, .240), (.026, .034, .026), 'lFL', .012)
    # Hindquarters.
    egg((.095, .80, -.44), (.095, .120, .130), 'root', .03)
    run([(.110, .78, -.44), (.165, .62, -.36), (.168, .48, -.31)], (.098, .086, .044), ['root', 'uBL', 'uBL', 'lBL'], .02)
    run([(.120, .74, -.52), (.170, .58, -.46), (.165, .46, -.38)], (.062, .062, .026), ['root', 'uBL', 'uBL'], .014)
    run([(.165, .49, -.31), (.172, .38, -.40), (.166, .27, -.51), (.165, .20, -.56)], (.046, .048, .028, .028), ['uBL', 'lBL', 'lBL', 'lBL', 'pBL'], .014)
    run([(.165, .30, -.50), (.165, .215, -.585)], (.013, .020), ['lBL', 'pBL'], .010)
    run([(.165, .20, -.555), (.168, .10, -.510)], (.030, .030), 'pBL', .012)
    # Paws like hands.
    for x0, z0, b, s in ((.175, .31, 'pFL', 1.), (.168, -.51, 'pBL', .92)):
        run([(x0, .12, z0), (x0, .055, z0 + .03)], (.034 * s, .042 * s), b, .012)
        egg((x0, .040, z0 + .050), (.056 * s, .036, .058 * s), b, .014)
        for i, x in enumerate((-.045, -.016, .016, .045)):
            l = (.080 if i in (1, 2) else .060) * s
            run([(x0 + x * .8, .050, z0 + .070), (x0 + x * 1.1, .058, z0 + .085 + l * .4), (x0 + x * 1.25, .024, z0 + .085 + l * .8)], (.020, .019, .016), b, .007)
            run([(x0 + x * 1.22, .030, z0 + .080 + l * .8), (x0 + x * 1.32, .030, z0 + .105 + l * .8), (x0 + x * 1.4, .004, z0 + .135 + l * .8)], (.0125, .0105, .0008), b, .002, 'claw')
    # A tail of bare bones.
    n = 13
    tail = np.array([np.interp(np.linspace(0, 1, n), (0, .34, .68, 1), v) for v in ((0, 0, 0, 0), (.84, .77, .66, .62), (-.50, -.74, -.98, -1.18))]).T
    run([tuple(p) for p in tail[::3]], (.052, .034, .024, .017, .004), ['root', 't0', 't1', 't2', 't2'], .02)
    for i in range(1, n - 1):
        b = ('t0', 't1', 't2')[min(2, int((i - .5) / n * 3.2))]
        s = 1.1 - i / n
        egg(tuple(tail[i]), (.046 * s, .040 * s, .022), b, .008)
        run([tuple(tail[i]), tuple(tail[i] + arr(0, .050 * s + .012, -.022)), tuple(tail[i] + arr(0, .085 * s + .012, -.060))], (.017 * s, .012 * s, .0008), b, .003, 'horn')
    run([tuple(tail[-2]), tuple(tail[-1]), tuple(tail[-1] + arr(0, .05, -.10))], (.020, .024, .001), 't2', .004, 'horn', .5, (1, 0, 0))
    # The head: a long skull with the lips burnt away.
    HO, dip = arr(*J['head']) + arr(0, .010, .030), .16
    H = lambda x, y, z: HO + arr(x, y * math.cos(dip) - z * math.sin(dip), y * math.sin(dip) + z * math.cos(dip))
    hr = lambda pts, r, b='head', k=.010, kd='skin', flat=1., side=(0, 0, 1): c.add(Chain([H(*p) for p in pts], r, flat, side), b, kd, k)
    c.add(Egg(H(0, .015, -.010), (.088, .078, .100), (dip, 0, 0)), 'head', 'skin', .03)
    hr([(0, .035, .050), (0, .012, .140), (0, .000, .235), (0, -.006, .292)], (.060, .046, .038, .034), k=.02)
    hr([(.030, .000, .080), (.044, -.012, .150), (.034, -.012, .240), (.012, -.012, .295)], (.034, .026, .022, .020), k=.012)
    hr([(.062, -.010, .010), (.058, -.052, .060), (.042, -.080, .150), (.024, -.092, .235), (0, -.094, .262)], (.036, .030, .022, .020, .020), ['head', 'jaw', 'jaw', 'jaw', 'jaw'], .014)
    c.add(Egg(H(0, -.080, .120), (.036, .018, .090), (dip, 0, 0)), 'jaw', 'mouth', .012)
    # Bony brow, burning eyes, ridges along the snout.
    hr([(.012, .058, .072), (.040, .058, .078), (.070, .046, .050), (.088, .040, .000)], (.013, .017, .014, .008), k=.008)
    c.cut(Egg(H(.052, .026, .082), (.020, .013, .024), (dip, .45, .25)), .008)
    c.add(Egg(H(.044, .025, .066), (.0165,) * 3), 'head', 'ember', 0)
    hr([(.034, .026, .094), (.052, .040, .082), (.068, .034, .054)], (.004, .0055, .003), k=.004)
    hr([(.034, .021, .094), (.054, .012, .082), (.070, .024, .054)], (.0035, .005, .003), k=.004)
    for i in range(6):
        z = .110 + i * .028
        hr([(.0, .060 - i * .0065, z), (.018, .050 - i * .006, z - .004), (.034, .026 - i * .004, z + .004)], (.005, .0055, .002), k=.004)
    hr([(0, .060, .100), (0, .082, .128), (0, .078, .165)], (.012, .010, .0008), kd='horn', k=.003)
    c.cut(Egg(H(.013, .008, .318), (.008, .007, .014), (dip, 0, 0)), .004, 'mouth')
    for i in range(9):
        s = i / 8
        x, z = .014 + .030 * s ** .7, .300 - .185 * s
        l = (.046 if i == 1 else .026 - .010 * s) * 1.1
        hr([(x, -.018, z), (x * 1.08, -.018 - l * .6, z + .004), (x * 1.04, -.018 - l, z - .003)], (.0072 if i == 1 else .0060, .0045, .0006), kd='tooth', k=.001)
        l = (.046 if i == 0 else .024 - .008 * s) * 1.1
        hr([(x * .92, -.084 + .010 * s, z - .022), (x * .98, -.084 + l * .6, z - .018), (x * .95, -.084 + l, z - .022)], (.0070 if i == 0 else .0058, .0042, .0006), 'jaw', kd='tooth', k=.001)
    # Horns swept back, torn ears, thorns down the spine and at the elbows.
    c.add(Chain([H(.046, .070, .020), H(.075, .120, -.030), H(.098, .155, -.110), H(.104, .195, -.190), H(.090, .250, -.240)], [.024, .023, .018, .011, .001], n=20, ridges=(13, .16)), 'head', 'blackhorn', .006)
    c.add(Chain([H(.074, .034, .010), H(.108, .024, -.030), H(.128, .004, -.080)], [.016, .013, .001], ridges=(5, .12)), 'head', 'blackhorn', .005)
    c.add(Chain([H(.074, .050, -.030), H(.120, .078, -.070), H(.165, .092, -.135)], [.018, .026, .001], .36, unit(arr(.3, .6, .7))), 'earL', 'skin', .010)
    for i in range(12):
        z = .50 - i * .085
        y = np.interp(z, (-.45, 0, .34, .5), (.925, .965, 1.005, 1.02))
        s = 1.25 - abs(i - 3) * .085
        c.add(Chain([(0, y - .02, z), (0, y + .060 * s, z - .025), (0, y + .125 * s, z - .100 * s)], [.022 * s, .016 * s, .0008], n=8, ridges=(4, .1)), 'neck' if i < 1 else 'chest' if i < 5 else 'root', 'horn', .006)
        if i % 2 == 0 and 0 < i < 9:
            c.add(Chain([(.070, y - .035, z), (.095, y + .020 * s, z - .025), (.115, y + .055 * s, z - .080 * s)], [.016 * s, .011 * s, .0008], n=8), 'chest' if i < 5 else 'root', 'horn', .005)
    c.add(Chain([(.172, .48, .235), (.180, .53, .180), (.186, .56, .120)], [.018, .013, .0008]), 'lFL', 'horn', .005)
    c.add(Chain([(.165, .235, -.590), (.170, .29, -.635), (.172, .33, -.690)], [.016, .012, .0008]), 'pBL', 'horn', .005)
    up = dict(root=None, chest='root', neck='chest', head='neck', jaw='head', earL='head', uFL='chest', lFL='uFL', pFL='lFL', uBL='root', lBL='uBL', pBL='lBL', t0='root', t1='t0', t2='t1')
    bones = []
    for n_, p in J.items():
        bones.append((n_, up[n_], p))
        if n_[-1] == 'L':
            bones.append((n_[:-1] + 'R', up[n_][:-1] + 'R' if up[n_] and up[n_][-1] == 'L' else up[n_], (-p[0], p[1], p[2])))
    finish('hound', OUT, bones, [c], look=lambda p: 1.6 if p[2] > .62 else 1)


# Blood Bat. ----------------------------------------------------------------------------------------------------------
def bat():
    paint('skin', relief=lambda c, p: pores(c, p * 1.4) * .7)(painted('#14060a', '#431019', '#8f342f', burnt=lambda p, n: .8 * smooth(.30, .16, p[:, 2] + .1 * n) * smooth(1.2, 1.35, p[:, 1]) * (np.abs(p[:, 0]) < .2)))
    paint('fur', relief=hairs)(mane('#12060a', '#3c1218', '#7e2f2c'))
    @paint('wing', relief=lambda c, p: .0016 * noise(np.stack([c.u * 60, c.v * 9, c.u * 0], -1), 3) + .0012 * fbm(p * 30, 2, 3))
    def wing(c):
        v = np.abs(fbm(np.stack([c.u * 11, c.v * 5, c.u * 0], -1), 3, 8) - .5)
        col = mix(rgb('#3a0c12'), rgb('#a8332c'), smooth(.15, .85, c.v) * .7 + .3 * fbm(c.p * 8, 3, 2))
        col = mix(col, rgb('#1c0508'), smooth(.030, .004, v) * .7)
        return mix(col, rgb('#14060a'), smooth(.93, 1., c.v) * .8), .55, 0, 0
    class Head:
        S, head, nod, yaw, half = 1., 1.30, .10, 0., 1
        HC = arr(0, 1.20, .235)
        def H(self, x, y, z):
            c_, s_ = math.cos(self.nod), math.sin(self.nod)
            return self.HC + arr(x * self.half, y * c_ - z * s_, y * s_ + z * c_) * self.head
    F = Head()
    J = dict(root=(0, .86, -.06), chest=(0, 1.03, .04), neck=(0, 1.13, .13), head=(0, 1.17, .19), jaw=(0, 1.16, .22), earL=(.09, 1.28, .20), w1L=(.10, 1.10, .04), w2L=(.40, 1.22, -.06), w3L=(.74, 1.36, .04), legL=(.055, .78, -.10), footL=(.075, .62, -.16), tail=(0, .74, -.14))
    c = Clay('body', (0, .38, -.48), (1.62, 1.86, .56), .0046, faces=8200)
    run = lambda pts, r, b, k=.012, kd='skin', flat=1., side=(0, 0, 1): c.add(Chain(pts, r, flat, side), b, kd, k)
    run([(0, .76, -.13), (0, .88, -.06), (0, 1.02, .03), (0, 1.12, .10)], (.080, .115, .135, .100), ['root', 'root', 'chest', 'neck'], .03, 'fur')
    run([(.030, 1.09, .115), (.075, 1.08, .100), (.110, 1.10, .055)], (.050, .055, .035), 'chest', .014, 'fur')
    # A ruff of fur, thick round the throat.
    q, rows = random.Random(2), []
    for i in range(70):
        a, t = q.uniform(0, math.pi), q.random()
        base = arr(0, 1.13, .12) * (1 - t) + arr(0, .84, -.08) * t
        d = unit(arr(math.sin(a), .1, math.cos(a)))
        r = np.interp(t, (0, .4, 1), (.095, .130, .095))
        p = base + d * r
        l = q.uniform(.055, .090) * (1.25 - .5 * t)
        rows.append(([p - d * .015, p + d * l * .30 - arr(0, l * .45, 0), p + d * l * .30 - arr(0, l * 1.15, .1 * l)], q.uniform(.013, .020), 'neck' if t < .2 else 'chest' if t < .6 else 'root'))
    locks(c, rows, 'fur', .004)
    face(c, F, muzzle=.018, brow=1.05, nose=.0001, tusk=.0, fang=.044, jaw=.86, ear=0, cheek=1.0, wide=1.0, grin=.046, open_=1.35, slant=1.5, kind='skin')
    H, k = F.H, F.head
    # A leaf of a nose, turned up.
    c.add(Chain([H(0, -.036, .130), H(0, -.010, .140), H(0, .026, .126)], [.022 * k, .018 * k, .002 * k], .55, unit(arr(0, .3, 1))), 'head', 'skin', .006 * k)
    c.add(Egg(H(.013, -.030, .134), (.012 * k, .012 * k, .010 * k)), 'head', 'skin', .005 * k)
    c.cut(Egg(H(.0095, -.030, .150), (.0052 * k, .0066 * k, .012 * k)), .003 * k, 'mouth')
    n = unit(arr(.30, .05, .95))
    c.add(Chain([H(.050, .070, -.010), H(.082, .130, -.020), H(.110, .215, -.035), H(.126, .310, -.070)], [.028 * k, .042 * k, .034 * k, .0015 * k], .30, n), 'earL', 'skin', .010 * k)
    c.cut(Chain([H(.056, .080, .008), H(.084, .132, .000), H(.108, .208, -.014), H(.122, .280, -.040)], [.012 * k, .030 * k, .022 * k, .001 * k], .36, n), .004 * k)
    # Legs and hooked feet.
    run([(.055, .80, -.10), (.075, .62, -.16)], (.036, .020), ['root', 'legL', 'footL'], .02)
    run([(.075, .63, -.16), (.078, .555, -.13)], (.018, .017), 'footL', .01)
    for i, x in enumerate((-.028, -.009, .010, .030)):
        run([(.078 + x * .4, .555, -.13), (.078 + x, .515, -.095), (.078 + x * 1.2, .470, -.085)], (.012, .010, .008), 'footL', .005)
        run([(.078 + x * 1.2, .475, -.085), (.078 + x * 1.3, .445, -.078), (.078 + x * 1.3, .420, -.100)], (.0075, .006, .0006), 'footL', .001, 'claw')
    # The arm of the wing, its thumb claw, and four fingers that spread the skin.
    sh, el, wr = arr(*J['w1L']), arr(*J['w2L']), arr(*J['w3L'])
    tips = [arr(1.56, 1.52, -.02), arr(1.36, .98, -.26), arr(1.00, .74, -.36), arr(.62, .68, -.36)]
    run([tuple(sh), tuple(el)], (.044, .026), ['chest', 'w1L', 'w1L', 'w2L'], .02)
    run([tuple(sh + arr(.03, .02, .01)), tuple((sh + el) / 2 + arr(0, .028, .012)), tuple(el)], (.026, .034, .014), ['w1L', 'w1L'], .012)
    run([tuple(el), tuple(el * .6 + wr * .4), tuple(wr)], (.025, .026, .016), ['w1L', 'w2L', 'w2L', 'w3L'], .012)
    run([tuple(wr), tuple(wr + arr(-.01, .05, .045)), tuple(wr + arr(-.02, .10, .075))], (.013, .011, .009), 'w3L', .006)
    run([tuple(wr + arr(-.02, .095, .070)), tuple(wr + arr(-.02, .135, .100)), tuple(wr + arr(-.02, .130, .145))], (.0095, .0075, .0007), 'w3L', .002, 'claw')
    for i, t in enumerate(tips):
        m = (wr + t) / 2 + arr(.0, .045 if i else .06, .012)
        run([tuple(wr), tuple(m), tuple(t)], (.0135, .0100, .0035), 'w3L' if i < 3 else ['w3L', 'w3L', 'w2L'], .004)
        c.add(Egg(m, (.0125,) * 3), 'w3L', 'skin', .004)
    # The skin between: from the arm and the first finger down to the tips, drawn in between them.
    hip = arr(.06, .74, -.16)
    lead = np.array([sh + arr(-.03, .0, 0), sh, el, wr, (wr + tips[0]) / 2 + arr(0, .06, .012), tips[0]])
    ls = np.array([0, .06, .30, .56, .80, 1.])
    trail = np.array([hip, tips[3], tips[2], tips[1], tips[0]])
    ts = np.array([0, .40, .60, .80, 1.])
    def skin(u, v):
        L = np.stack([np.interp(u, ls, lead[:, j]) for j in range(3)], -1)
        T = np.stack([np.interp(u, ts, trail[:, j]) for j in range(3)], -1)
        x = np.interp(u, ts, np.arange(5.)) % 1
        pull = np.sin(x * math.pi) * np.where(u >= .9999, 0, 1)
        T = T + (L - T) * (.20 * pull)[:, None]
        P = L + (T - L) * v[:, None]
        # The wind fills it.
        belly = np.sin(v * math.pi) * (.045 + .035 * pull)
        return (P + np.stack([belly * 0, belly * .55, -belly], -1)).astype(np.float32)
    held = lambda u, v: {'chest': np.clip(1 - u / .10, 0, 1) * (1 - .6 * v), 'root': np.clip(1 - u / .16, 0, 1) * .6 * v + .001, 'w1L': np.clip(np.minimum(u / .10, (.42 - u) / .20), 0, 1), 'w2L': np.clip(np.minimum((u - .20) / .18, (.70 - u) / .16), 0, 1), 'w3L': np.clip((u - .52) / .16, 0, 1)}
    norm = lambda u, v: (lambda d: {a: b / sum(d.values()) for a, b in d.items()})(held(u, v))
    membrane = Sheet('skin', skin, 34, 16, norm, 'wing', .004, True, .75, True)
    up = dict(root=None, chest='root', neck='chest', head='neck', jaw='head', earL='head', w1L='chest', w2L='w1L', w3L='w2L', legL='root', footL='legL', tail='root')
    bones = []
    for n_, p in J.items():
        bones.append((n_, up[n_], p))
        if n_[-1] == 'L':
            bones.append((n_[:-1] + 'R', up[n_][:-1] + 'R' if up[n_] and up[n_][-1] == 'L' else up[n_], (-p[0], p[1], p[2])))
    finish('bat', OUT, bones, [c, membrane], look=lambda p: 1.7 if p[1] > 1.12 and p[2] > .22 and abs(p[0]) < .13 else 1)


ALL = dict(brute=brute, imp=imp, lord=lord, ox=ox, horse=horse, asura=asura, hound=hound, bat=bat)
if __name__ == '__main__':
    ALL[WHO]()
