"""Sculpts, paints and rigs the monsters of the wild, one GLB each: tiger, serpent, spider, scorpion and golem.

    blender -b --factory-startup --python art/monsters.py -- tiger src/assets/tiger.glb

DRAFT=1 is quick and coarse, LOOK=sheet.jpg photographs the result, LORD=1 with the pieces that only leaders wear. The kit is
art/flesh.py and the coats, eyes and stones come from art/beasts.py. src/entities/prowl.ts moves the tiger,
src/entities/critters.ts the serpent, the spider and the scorpion, and src/entities/fiend.ts the golem.
"""
import math
import os
import random
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from anatomy import Figure
from beasts import UP, Crystal, Head, Rock, boned, eye, land, paw, pelt
from demons import OUT, WHO, hairs, horn_relief, horny, locks, mane
from flesh import AIRY, Chain, Clay, Egg, Slab, arr, cells, fbm, finish, mix, noise, paint, rgb, smooth, strands, unit

TAU = math.tau


# Cloud Tiger. ------------------------------------------------------------------------------------------------
def tiger():
    """The amber tiger of the hills; as `whitetiger` the guardian of the west, with steel growing from its back."""
    white_ = WHO == 'whitetiger'
    P = dict(low='#cfd6df', high='#ffffff', back='#aeb9c8', stripe='#12141c', edge='#ffd36a', wisp=('#a9b6c8', '#f1f5fa', '#ffffff', '#ffe2a0'), eye=('#ffd24a', '#c46a08'), leg='#e9eef4') if white_ else \
        dict(low='#c8701f', high='#ef9d45', back='#a34a14', stripe='#160d0a', edge='#ff8a2a', wisp=('#9a5a24', '#f0c98a', '#fff3d8', '#ffb45a'), eye=('#ffcf3f', '#8a5a08'), leg='#f3dcb8')
    J = dict(root=(0, .88, -.36), chest=(0, .90, .24), neck=(0, .96, .55), head=(0, 1.06, .79), jaw=(0, 1.00, .85), earL=(.110, 1.215, .75),
             uFL=(.150, .84, .42), lFL=(.182, .51, .33), pFL=(.182, .135, .37), uBL=(.135, .83, -.60), lBL=(.182, .53, -.46), pBL=(.178, .23, -.755), t0=(0, .90, -.82), t1=(0, .72, -1.12), t2=(0, .60, -1.42))
    leg = lambda p: smooth(.64, .46, p[:, 1])
    ways = lambda p: [((0, -.25, -1), 1 - leg(p)), ((0, -1, -.10), leg(p))]
    def local(p):
        c, s = math.cos(H.dip), math.sin(H.dip)
        q = (p - H.o) / H.S
        return np.abs(q[:, 0]), q[:, 1] * c + q[:, 2] * s, q[:, 2] * c - q[:, 1] * s
    def bars(phase, thick, soft=.16):
        return smooth(thick, thick + soft, .5 + .5 * np.sin(TAU * phase))
    def stripes(p):
        """Black bars: down the flanks, round the legs and the tail, and in arcs over the brow and the cheeks."""
        a, b = fbm(p * 3.6, 3, 21) - .5, fbm(p * 10, 2, 22) - .5
        side = smooth(.60, 1.02, p[:, 1])
        body = bars(p[:, 2] * 7.4 + 2.6 * a + .7 * b + .55 * np.abs(p[:, 0]) + .9 * np.abs(p[:, 1] - .86), .78 - .30 * side + .9 * (fbm(p * arr(5, 7, 5), 2, 31) - .5))
        limb = bars(p[:, 1] * 9.0 + 1.3 * a + .5 * b, .72 + .5 * (fbm(p * 6, 2, 33) - .5)) * smooth(.10, .22, p[:, 1])
        tail = bars(np.hypot(p[:, 2] + .8, p[:, 1] - .9) * 7.5 + .5 * a, .48)
        s = body * (1 - leg(p)) + limb * leg(p)
        s = np.where(p[:, 2] < -.86, np.maximum(tail, smooth(-1.56, -1.66, p[:, 2])), s)
        x, y, z = local(p)
        on = smooth(-.12, -.05, z) * smooth(-.16, -.10, y)
        brow = bars((y + 1.5 * x * x / .1 * .1 + .35 * x) * 24 + .8 * a, .56) * smooth(.070, .088, y) * smooth(.105, .085, x)
        cheek = bars((z * .85 - .55 * y + .20 * x) * 19 + .9 * a, .60) * smooth(.080, .100, x) * smooth(.075, .055, z) * smooth(.10, .06, y)
        rim = smooth(.036, .027, np.hypot(x - .060, (y - .040) * 1.30)) + smooth(.012, .004, np.abs(x - .040 + .2 * (z - .12))) * smooth(.095, .115, z) * smooth(.165, .15, z) * smooth(.0, .02, y) * .8
        return np.clip(s * (1 - on) + on * np.clip(brow + cheek + rim, 0, 1), 0, 1), on, x, y, z
    def coat(c):
        p = c.p
        n = fbm(p * 7, 3, 2)
        s, on, x, y, z = stripes(p)
        col = mix(rgb(P['low']), rgb(P['high']), smooth(.30, .62, n))
        col = mix(col, rgb(P['back']), smooth(.80, 1.06, p[:, 1]) * .55 * (1 - on))
        col = mix(col, rgb(P['leg']), smooth(.42, .12, p[:, 1]) * .8)
        white = smooth(.15, .6, -c.n[:, 1]) * (1 - leg(p))
        # White round the eyes and on the muzzle.
        ring = smooth(.060, .040, np.hypot(x - .060, (y - .055) * 1.1))
        col = mix(col, rgb('#fffaf0'), np.maximum(np.maximum(white, on * smooth(.05, .0, y) * smooth(.04, .10, z)), on * np.maximum(ring, smooth(.075, .100, x) * smooth(.03, -.02, y)) * (0 if white_ else 1)) * .9)
        dark = s * (1 - .75 * white * (1 - on))
        col = mix(col, rgb(P['stripe']), dark * .94)
        # The bars smoulder along their edges like cloud lit from behind.
        edge = np.clip(4 * dark * (1 - dark), 0, 1) * smooth(.50, .66, fbm(p * 2.6, 3, 41)) * (1 - on)
        # Three flames rise between the brows.
        f = lambda cx, w, lo, hi: smooth(w, w * .45, np.abs(x - cx) / np.clip(1 - ((y - lo) / (hi - lo)) ** 2 * .9, .05, 1)) * smooth(lo - .008, lo + .006, y) * smooth(hi, hi - .012, y)
        mark = on * np.maximum(f(.0, .0085, .070, .150), f(.0230, .0065, .078, .124)) * smooth(-.02, .02, z)
        mark = mark * (1 if white_ else 0)
        col = mix(col, rgb(P['edge']), np.maximum(edge * (.75 if white_ else .30), mark))
        return col, np.clip(edge * (.45 if white_ else .06) + mark * .9, 0, 1)
    pelt('fur', coat, ways, 210, 56, .85)
    @paint('earback', relief=lambda c, p: .0010 * fbm(p * 80, 3, 4))
    def earback(c):
        inner = smooth(.0, .5, c.n[:, 2] * .9 + c.n[:, 0] * .2)
        spot = smooth(.040, .028, np.abs(c.t - .55) * .14 + .02)
        col = mix(mix(rgb(P['stripe']), rgb('#f8f4ec'), spot * .9), rgb('#e6d6d2'), inner)
        return col * (.78 + .35 * fbm(c.p * 60, 3, 2))[:, None], .7, 0, 0
    @paint('cloud', relief=hairs)
    def cloud(c):
        s = strands(c, c.p, 200, .02)
        a, b, d, e = (rgb(x) for x in P['wisp'])
        col = mix(a, b, smooth(.0, .35, c.t))
        col = mix(col, d, smooth(.35, .75, s) * .8)
        tip = smooth(.62, 1., c.t + .15 * (s - .5))
        col = mix(col, e, tip * .8) * (.72 + .45 * s)[:, None]
        return mix(col, a * .55, smooth(.0, -.4, c.bent) * .5), .55, 0, tip * (.42 if white_ else .10)
    paint('ruff', relief=hairs)(mane('#aab4c2', '#eef2f7', '#ffffff') if white_ else mane('#c98c4c', '#fbeedb', '#ffffff'))
    @paint('steel', relief=lambda c, p: .0008 * fbm(p * 60, 3, 2))
    def steel(c):
        n = fbm(c.p * 22, 3, 4)
        col = mix(rgb('#3a424e'), rgb('#c3ccd8'), smooth(-.05, .40, c.bent) * .7 + .4 * smooth(.35, .7, n))
        g = smooth(.10, .55, c.bent) * smooth(.25, .8, c.t)
        return mix(col, rgb('#ffdc8a'), g * .9), .22 + .15 * n, .85, g * .55
    paint('pinknose', relief=lambda c, p: .0010 * fbm(p * 110, 2, 4))(lambda c: (mix(rgb('#4a2326'), rgb('#b56a6c'), smooth(-.1, .5, c.bent)), .3, 0, 0))
    paint('lip')(lambda c: (np.tile(rgb('#15100f'), (len(c.p), 1)), .4, 0, 0))
    AIRY.update(cloud=.80, ruff=.80, fur=.55)
    eye('eye', *P['eye'], (.36, .02, .93), .9 if white_ else .3, (.75, .95), .955)
    c = Clay('body', (0, 0, -1.80), (.40, 1.52, 1.24), .0050, faces=12000)
    H = Head(c, (0, 1.08, .86), .16, 1.32)
    egg = lambda p, r, b, k=.03, t=(0, 0, 0), kd='fur': c.add(Egg(p, r, t), b, kd, k)
    run = lambda pts, r, b, k=.014, kd='fur', flat=1., side=(0, 0, 1): c.add(Chain(pts, r, flat, side), b, kd, k)
    # Long and low, with the blades of the shoulders standing over the back.
    run([(0, .83, .48), (0, .815, .22), (0, .82, -.08), (0, .835, -.38), (0, .83, -.64), (0, .86, -.80)], (.225, .262, .232, .222, .205, .105), ['chest', 'chest', 'root', 'root', 'root', 'root'], .05, flat=.76, side=(1, 0, 0))
    egg((.075, 1.035, .27), (.052, .105, .145), 'chest', .04, (.25, 0, -.25))
    egg((0, .655, -.22), (.105, .075, .32), 'root', .07)
    run([(0, .90, .40), (0, .97, .60), (0, 1.05, .78)], (.205, .172, .130), ['chest', 'neck', 'head'], .05, flat=.92, side=(1, 0, 0))
    egg((.128, .83, .36), (.080, .215, .150), 'chest', .035, (.22, 0, 0))
    run([(.140, .96, .26), (.172, .74, .37), (.182, .58, .34)], (.070, .096, .066), ['chest', 'uFL', 'uFL'], .025)
    run([(.150, .80, .44), (.180, .62, .40), (.183, .50, .35)], (.062, .070, .052), ['chest', 'uFL', 'lFL'], .02)
    egg((.183, .525, .262), (.034, .050, .036), 'lFL', .02)
    run([(.182, .56, .325), (.186, .40, .340), (.184, .25, .352), (.182, .135, .370)], (.072, .067, .051, .049), ['uFL', 'lFL', 'lFL', 'pFL'], .018)
    run([(.185, .46, .30), (.182, .24, .32)], (.030, .018), 'lFL', .014)
    egg((.098, .815, -.60), (.108, .185, .190), 'root', .04, (-.2, 0, 0))
    run([(.128, .80, -.60), (.176, .64, -.52), (.184, .53, -.46)], (.146, .112, .066), ['root', 'uBL', 'uBL', 'lBL'], .025)
    run([(.135, .74, -.73), (.182, .59, -.67), (.183, .46, -.60)], (.082, .072, .032), ['root', 'uBL', 'uBL'], .02)
    run([(.183, .54, -.46), (.188, .42, -.575), (.180, .31, -.685), (.178, .23, -.755)], (.066, .064, .042, .041), ['uBL', 'lBL', 'lBL', 'pBL'], .018)
    run([(.179, .33, -.715), (.178, .245, -.795)], (.017, .026), ['lBL', 'pBL'], .012)
    run([(.178, .23, -.752), (.181, .11, -.700)], (.044, .042), 'pBL', .014)
    paw(c, .182, .385, .135, 'pFL', 1.92)
    paw(c, .181, -.690, .115, 'pBL', 1.78)
    run([(0, .885, -.76), (0, .82, -.97), (0, .70, -1.16), (0, .61, -1.36), (0, .60, -1.56), (0, .66, -1.70)], (.062, .050, .046, .045, .044, .012), ['t0', 't0', 't1', 't1', 't2', 't2'], .03)
    # A cat's head: a broad skull, deep cheeks and a short square muzzle.
    H.egg((0, .035, -.020), (.112, .098, .122), k=.03)
    H.run([(0, .078, .050), (0, .048, .130), (0, .018, .196)], (.058, .045, .038), k=.02)
    H.egg((.082, -.012, .038), (.050, .056, .068), k=.03)
    H.egg((.034, -.028, .180), (.046, .040, .050), k=.016)
    H.run([(.074, -.050, .010), (.056, -.090, .085), (.024, -.096, .172), (0, -.094, .190)], (.044, .036, .029, .028), ['head', 'jaw', 'jaw', 'jaw'], .018)
    H.egg((0, -.092, .150), (.044, .026, .056), 'jaw', .016)
    H.egg((0, -.060, .115), (.046, .020, .082), 'jaw', .006, 'mouth')
    H.run([(0, -.066, .09), (0, -.060, .15), (0, -.066, .196)], (.024, .022, .014), 'jaw', .004, 'tongue', .42, (0, 1, 0))
    H.run([(.078, -.052, .070), (.060, -.052, .140), (.034, -.056, .206), (0, -.046, .226)], (.0065, .008, .007, .006), k=.004, kind='lip')
    H.egg((0, .014, .222), (.030, .019, .019), k=.006, kind='pinknose')
    H.run([(0, .004, .232), (0, -.034, .230)], (.004, .003), k=.003, kind='lip')
    H.cut((.0135, .010, .240), (.0065, .0062, .012), (0, .4, 0), .004, 'lip')
    for x, y0, z, l, r, b in ((.034, -.046, .200, -.066, .0125, 'head'), (.028, -.082, .186, .048, .0105, 'jaw')):
        H.run([(x, y0, z), (x * 1.06, y0 + l * .55, z + .006), (x * .98, y0 + l, z - .004)], (r, r * .75, .0010), b, .002, 'tooth')
    for i in range(6):
        H.run([(.005 + i * .0042, -.050, .214 - i * .001), (.005 + i * .0042, -.062, .215)], (.0044, .0020), k=.001, kind='tooth')
        z = .165 - i * .016
        H.run([(.044 + i * .003, -.048, z), (.044 + i * .003, -.064, z)], (.0062, .0012), k=.001, kind='tooth')
        H.run([(.036 + i * .003, -.082, z - .006), (.036 + i * .003, -.066, z - .006)], (.0058, .0012), 'jaw', .001, 'tooth')
    H.run([(.018, .080, .092), (.050, .080, .100), (.086, .066, .066)], (.017, .021, .013), k=.014)
    H.cut((.063, .042, .112), (.024, .0155, .026), (0, .45, .25), .009)
    H.egg((.0570, .0405, .0960), (.0225,) * 3, k=0, kind='eye')
    H.run([(.036, .034, .122), (.059, .057, .118), (.086, .054, .086)], (.0055, .0078, .0045), k=.004, kind='lip')
    H.run([(.034, .030, .122), (.060, .0245, .114), (.086, .046, .084)], (.0045, .0062, .0036), k=.004, kind='lip')
    n_ = unit(arr(.30, .22, .92))
    e = [H(.070, .092, -.025), H(.096, .124, -.034), H(.108, .146, -.036)]
    c.add(Chain(e, [.046, .054, .036], .36, n_), 'earL', 'earback', .014)
    c.cut(Chain([q + n_ * .020 for q in e], [.028, .036, .020], .40, n_), .006)
    # The ruff on its cheeks, and a mane that trails off into cloud.
    q, ruff, cl = random.Random(12), [], []
    for i in range(70):
        t = q.random()
        a = H(.100 - .016 * t, .035 - .125 * t, -.005 - .050 * q.random())
        l = q.uniform(.065, .115)
        d = unit(arr(.60, -.35 - .55 * t, -.55))
        ruff.append(([a - d * .022, a + d * l * .55, a + d * l + arr(0, -.018, -.014)], q.uniform(.013, .018), 'head'))
    for i in range(210):
        t, a = .22 + .78 * q.random(), q.uniform(0, 2.75)
        o = arr(0, .86, .30) * (1 - t) + arr(0, 1.03, .72) * t
        d = unit(arr(math.sin(a), math.cos(a), -.10))
        b = land(c, o, d, .5)
        l = q.uniform(.12, .20) * (1.10 - .30 * t) * (1 if a < 1.7 else .8)
        w = arr(0, -.16, -1.0)
        cl.append(([b - d * .022, b + d * l * .16 + w * l * .42, b + d * l * .17 + w * l * .90, b + d * l * .34 + w * l * 1.25 + arr(0, l * .20, 0)], q.uniform(.014, .020), 'head' if t > .93 else 'neck' if t > .42 else 'chest'))
    # Wisps of it hang at the elbows and the hocks, and at the end of the tail.
    for at, b, n, l0, s in ((arr(.200, .53, .25), 'lFL', 13, .15, 1), (arr(.180, .30, -.79), 'pBL', 11, .13, 1)):
        for i in range(n):
            o = at + arr(q.uniform(-.022, .026), q.uniform(-.05, .05), q.uniform(-.01, .01))
            l = l0 * q.uniform(.7, 1.25)
            cl.append(([o + arr(0, 0, .02), o + arr(.02, .02, -.45) * l, o + arr(.05, .20, -.80) * l, o + arr(.04, .52, -1.05) * l], q.uniform(.012, .017), b))
    for i in range(34):
        t = q.random()
        a = q.uniform(0, math.pi)
        o = arr(0, .61, -1.44) * (1 - t) + arr(0, .66, -1.69) * t
        d = arr(math.sin(a), math.cos(a), 0)
        l = q.uniform(.10, .17)
        cl.append(([o + d * .02, o + d * l * .38 + arr(0, .05, -.45) * l, o + d * l * .42 + arr(0, .30, -.9) * l, o + d * l * .20 + arr(0, .70, -1.15) * l], q.uniform(.014, .020), 't2'))
    for i in range(46):
        z = q.uniform(-.56, .40)
        b = land(c, (0, .80, z), (q.uniform(0, .45), -1, 0), .4)
        l = q.uniform(.045, .075)
        ruff.append(([b + arr(0, .015, 0), b + arr(0, -l * .5, -l * .35), b + arr(0, -l * .9, -l * .95)], .0125, 'chest' if z > .02 else 'root'))
    locks(c, ruff, 'ruff', .005, .5)
    locks(c, cl, 'cloud', .005, .5)
    # A king among them wears the storm itself: a mane like driven cloud over the shoulders, and sabres for fangs.
    g = Clay('storm', (0, .36, -.62), (.66, 1.62, 1.16), .0046, faces=9500, room=1.)
    g.lord = not white_
    G = Head(g, (0, 1.08, .86), .16, 1.32)
    g.add(Chain([G(.036, -.040, .200), G(.044, -.110, .216), G(.040, -.190, .186), G(.034, -.235, .150)], [.019, .017, .011, .0012], n=16), 'head', 'tooth', .002)
    N = 176
    for i in range(N):
        t, a = ((i + .5) / N) ** .85, (i * 2.399) % 2.45
        o = arr(0, .85, .10) * (1 - t) + arr(0, 1.05, .72) * t
        d = unit(arr(math.sin(a), math.cos(a) * .95 + .10, -.06))
        b = land(c, o, d, .5)
        # Layer over layer, each lock lies back along the neck, lifts in the middle and runs out in a point.
        l = q.uniform(.25, .44) * (1.06 - .34 * t) * (1 if a < 1.8 else .74)
        lift = q.uniform(.12, .46) * (1.15 - .35 * a / 2.45)
        w = unit(arr(d[0] * .10, -.12 - .20 * smooth(.5, 2., a), -1))
        s = np.cross(w, d) * q.uniform(-.10, .10)
        path = [b - d * .03, b + d * l * lift * .55 + w * l * .22, b + d * l * lift * .95 + w * l * .50 + s * l * .5, b + d * l * lift * .92 + w * l * .78 + s * l, b + d * l * (lift * .80 + .10) + w * l * 1.02 + s * l * .7 + arr(0, .05, 0) * l]
        r = q.uniform(.013, .0225) * (1.05 - .22 * t)
        g.add(Chain(path, [r * .75, r, r * .86, r * .52, .0010], .60, np.cross(d, w), n=16), 'head' if t > .93 else 'neck' if t > .42 else 'chest', 'cloud', .0030)
    parts = [c, g]
    if white_:
        # Blades down the spine and over the shoulders, spurs at the elbows, and a fan of them where the tail ends.
        e = Clay('blades', (0, .28, -1.98), (.62, 1.72, .72), .0056, faces=3000, room=.8)
        parts.append(e)
        def edge(at, way, long, wide, bone, face=(1, 0, 0)):
            at, w = arr(*at), unit(arr(*way))
            f = unit(np.cross(np.cross(w, arr(*face)), w))
            s = np.cross(f, w)
            e.add(Chain([at - w * .04, at + w * long * .35, at + w * long * .75 - s * wide * .3, at + w * long - s * wide * .8], [wide, wide * 1.05, wide * .62, .0012], .20, tuple(f), n=12), bone, 'steel', .003)
        for i in range(11):
            t = i / 10
            z = .16 - 1.02 * t
            b = land(c, (0, .84, z), (0, 1, 0), .6)
            edge(b, (0, .92 - .25 * t, -.75), (.24 + .10 * math.sin(t * 5) ** 2) * (1.05 - .45 * t), .040 - .012 * t, 'chest' if z > -.05 else 'root')
        for i in range(5):
            t = i / 4
            b = land(c, (.05, .90, .30 - .12 * i), (.8 - .1 * i, .75, 0), .6)
            edge(b, (.62 - .10 * i, .60, -.72), .32 - .035 * i, .038 - .004 * i, 'chest', (.8, -.6, 0))
        for i in range(3):
            edge((.200, .56 - .055 * i, .262), (.28, .35 - .22 * i, -1), .20 - .03 * i, .024, 'lFL')
            edge((.183, .335 - .040 * i, -.735), (.22, .42 - .22 * i, -1), .17 - .025 * i, .021, 'pBL')
        for i in range(4):
            a = -.7 + i * .47
            edge((.012, .655, -1.66), (.12 * i, math.sin(a) + .25, -math.cos(a)), .26, .024, 't2')
    finish(WHO, OUT, boned(J, UP), parts, look=lambda p: 1.7 if p[2] > .80 and p[1] > .90 else 1)


# Horned Serpent. ---------------------------------------------------------------------------------------------
def serpent():
    SEG, N = .38, 15
    J = dict(root=(0, .17, 0), n1=(0, .17, .10), n2=(0, .17, .50), n3=(0, .17, .88), head=(0, .18, 1.22), jaw=(0, .155, 1.28), **{f's{i}': (0, .17, -.04 - i * SEG) for i in range(N)})
    up = dict(root=None, n1='root', n2='n1', n3='n2', head='n3', jaw='head', **{f's{i}': f's{i - 1}' if i else 'root' for i in range(N)})
    zs = np.array([1.26, .95, .60, .20, -.30, -1.2, -2.2, -3.2, -4.2, -5.0, -5.50, -5.80])
    rs = np.array([.100, .112, .132, .155, .175, .190, .180, .155, .118, .076, .040, .006])
    wide = lambda z: np.interp(-np.asarray(z), -zs, rs)
    # Rows of scales get shorter where the body gets thinner.
    steps = np.linspace(1.6, -5.9, 1500)
    count = np.concatenate([[0], np.cumsum(.005 / (.215 * np.maximum(wide(steps[1:]), .03)))])
    row = lambda z: np.interp(-z, -steps, count)
    def lattice(p):
        r = wide(p[:, 2])
        a = np.arctan2(p[:, 0], p[:, 1] - r) / TAU
        u, v = a * 26, row(p[:, 2])
        q1, q2 = (u + v) % 1, (u - v) % 1
        edge = np.minimum(np.minimum(q1, 1 - q1), np.minimum(q2, 1 - q2))
        return a, v, edge, np.abs(q1 - (1 - q2)), (q1 + 1 - q2) * .5
    def scaly(c, p):
        a, v, edge, keel, along = lattice(p)
        belly = smooth(.355, .375, np.abs(a))
        s = .0085 * smooth(.0, .20, edge) + .0025 * smooth(.16, .0, keel) - .0035 * along
        w = (v * .5) % 1
        return s * (1 - belly) + belly * (.0080 * smooth(.0, .22, w) * (1 - .4 * w)) + .0008 * fbm(p * 60, 2, 3)
    @paint('scale', relief=scaly)
    def scale(c):
        p = c.p
        a, v, edge, keel, along = lattice(p)
        n, m = fbm(p * 3.2, 3, 1), fbm(p * 26, 3, 6)
        back = smooth(.30, .06, np.abs(a))
        col = mix(rgb('#1f6a55'), rgb('#0d2f33'), back * .75 + .3 * (n - .5))
        # Diamonds along the back, rimmed with gold.
        d = np.abs(((v / 9) % 1) - .5) * 2 + np.abs(a) * 5.2
        col = mix(col, rgb('#081b22'), smooth(.78, .66, d) * .8)
        rim = smooth(.075, .02, np.abs(d - .82))
        col = mix(col, rgb('#c9a446'), rim * .85)
        col = mix(col, rgb('#62c79c'), smooth(.20, .02, keel) * .35 + smooth(.1, .5, c.bent) * .3)
        col = mix(col, col * .25, smooth(.14, .0, edge) * .9)
        # The pearl-lights on its flanks.
        s = np.hypot((((v / 9) + .5) % 1 - .5) * 9 * .5, (np.abs(a) - .215) * 13)
        g = smooth(.78, .30, s) * smooth(.02, .16, edge)
        col = mix(col, rgb('#8dffd2'), g)
        w = (v * .5) % 1
        under = mix(rgb('#a98543'), rgb('#f0dda6'), smooth(.05, .5, w)) * (.72 + .5 * m)[:, None]
        under = mix(under, rgb('#4a3414'), smooth(.12, .0, w) * .8)
        belly = smooth(.350, .372, np.abs(a))
        col = mix(col * (.80 + .4 * m)[:, None], under, belly)
        return col, .34 + .14 * m, .12 * (1 - belly), np.clip(g * .85, 0, 1)
    def plated(c, p):
        a, b = cells(p * 21, 3)
        return .0060 * smooth(.02, .26, b - a) + .0012 * fbm(p * 70, 3, 2)
    @paint('mask', relief=plated)
    def mask(c):
        p = c.p
        a, b = cells(p * 21, 3)
        n, m = fbm(p * 6, 3, 1), fbm(p * 40, 3, 6)
        low = smooth(.02, -.03, (p[:, 1] - H.o[1]) - .10 * (p[:, 2] - H.o[2]))
        col = mix(rgb('#0f3a3a'), rgb('#2f8a68'), smooth(.35, .68, n))
        col = mix(col, rgb('#7fd9ac'), smooth(.08, .5, c.bent) * .6)
        col = mix(col, mix(rgb('#8f7038'), rgb('#ecd9a0'), n), low * .9)
        col = mix(col, col * .25, smooth(.13, .0, b - a) * .85 + smooth(.0, -.4, c.bent) * .4)
        return col * (.8 + .4 * m)[:, None], .32 + .12 * m, .1, 0
    def finny(c, p):
        return .0030 * strands(c, p, 70, .02)
    @paint('fin', relief=finny)
    def fin(c):
        s = strands(c, c.p, 90, .02)
        col = mix(rgb('#0d3336'), rgb('#1f9c7c'), smooth(.05, .5, c.t))
        col = mix(col, rgb('#ffe08a'), smooth(.55, .95, c.t))
        return col * (.6 + .6 * s)[:, None], .4, 0, smooth(.6, 1, c.t) * .45
    paint('horn', relief=horn_relief)(horny('#4a3517', '#b8893a', '#fff0c0', .5))
    AIRY.update(fin=.6)
    eye('eye', '#ffd23a', '#c25a08', (.80, .20, .57), .95, (.30, 1.3), .94)
    c = Clay('body', (0, -.02, -5.95), (.30, .62, 1.72), .0072, faces=11800)
    H = Head(c, (0, .185, 1.30), .04, 1.22)
    pts = [(z, b) for z, b in [(1.26, 'head'), (1.05, 'n3'), (.88, 'n3'), (.69, 'n2'), (.50, 'n2'), (.30, 'n1'), (.10, 'n1')] + [(-.04 - i * SEG / 2, f's{i // 2}') for i in range(2 * N)] + [(-.04 - N * SEG, f's{N - 1}')]]
    for (a, b0), (b, b1) in zip(pts, pts[1:]):
        r0, r1 = float(wide(a)), float(wide(b))
        c.add(Chain([(0, r0 * .97, a), (0, r1 * .97, b)], [r0, r1], n=2), [b0, b0, b1] if b0 != b1 else b0, 'scale', .02 if a < 1.2 else .04)
    # A long flat skull with ridges over the eyes, a crest behind it, and jaws that open wide.
    H.egg((0, .020, -.010), (.108, .072, .135), k=.05, kind='mask')
    H.run([(0, .026, .06), (0, .014, .17), (0, .000, .265)], (.082, .066, .046), k=.03, kind='mask', flat=.80, side=(0, 1, 0))
    H.egg((.074, -.006, .020), (.050, .048, .095), k=.03, kind='mask')
    H.run([(.076, -.030, -.03), (.070, -.052, .08), (.046, -.054, .19), (0, -.048, .262)], (.036, .030, .024, .021), ['head', 'jaw', 'jaw', 'jaw'], .016, 'mask')
    H.egg((0, -.050, .11), (.060, .020, .135), 'jaw', .014, 'mask')
    H.egg((0, -.026, .13), (.062, .015, .125), 'jaw', .004, 'mouth')
    H.run([(.084, -.022, .05), (.066, -.022, .16), (.034, -.026, .255), (0, -.022, .292)], (.007, .009, .008, .007), k=.004, kind='mask')
    H.run([(.018, .066, .180), (.040, .078, .110), (.078, .078, .040), (.108, .070, -.050), (.126, .078, -.120)], (.012, .022, .026, .018, .002), k=.012, kind='mask')
    H.cut((.024, .030, .300), (.010, .008, .014), (0, .5, 0), .005, 'mouth')
    H.egg((.024, .040, .280), (.015, .010, .018), k=.008, kind='mask')
    H.cut((.082, .040, .085), (.022, .017, .030), (0, .9, .2), .010)
    H.egg((.0700, .0385, .080), (.0235,) * 3, k=0, kind='eye')
    H.run([(.062, .024, .118), (.090, .024, .088), (.098, .030, .050)], (.006, .0085, .005), k=.005, kind='mask')
    for x, z, l, r, b in ((.040, .232, -.085, .0125, 'head'), (.054, .180, -.040, .0085, 'head'), (.064, .130, -.032, .0075, 'head'), (.034, .236, .044, .0085, 'jaw'), (.050, .170, .030, .0070, 'jaw')):
        y = -.020 if b == 'head' else -.036
        H.run([(x, y, z), (x * 1.04, y + l * .55, z + .008), (x, y + l, z - .016)], (r, r * .72, .0008), b, .002, 'tooth')
    # Horns like a young dragon's, a beard of barbels, and fins that fan out behind the cheeks.
    c.add(Chain([H(.050, .070, -.040), H(.078, .135, -.105), H(.110, .180, -.200), H(.120, .240, -.300), H(.095, .310, -.370)], [.028, .026, .021, .014, .0014], n=22, ridges=(13, .12)), 'head', 'horn', .007)
    c.add(Chain([H(.098, .165, -.160), H(.150, .215, -.165), H(.175, .275, -.200)], [.016, .012, .0012], n=10), 'head', 'horn', .006)
    for i in range(6):
        t = i / 5
        o = H(.088 - .02 * t, .040 - .085 * t, -.075)
        d = unit(arr(.72, .62 - 1.2 * t, -.85))
        l = (.17, .215, .225, .20, .16, .11)[i]
        c.add(Chain([o - d * .03, o + d * l * .5, o + d * l + arr(0, .01, -.03)], [.020, .023, .0015], .28, np.cross(d, arr(0, 0, 1)), n=10), 'head', 'fin', .006)
    H.run([(.044, -.012, .285), (.085, .000, .330), (.120, -.030, .300), (.140, -.060, .230), (.150, -.050, .150)], (.0105, .0095, .0085, .0070, .0012), k=.004, kind='fin')
    for i in range(3):
        H.run([(.012 + i * .016, -.068, .215 - i * .05), (.016 + i * .018, -.120, .200 - i * .05), (.014 + i * .018, -.160 - .015 * (i == 1), .150 - i * .05)], (.010, .0085, .001), 'jaw', .004, 'fin')
    # A comb of fins from the skull to the tail.
    z, i = 1.10, 0
    while z > -5.55:
        r = float(wide(z))
        l = np.interp(-z, (-1.1, -.6, 1.5, 4.5, 5.5), (.10, .16, .135, .085, .05))
        b = ('n3' if z > .88 else 'n2' if z > .50 else 'n1' if z > .06 else f's{min(N - 1, max(0, int((-.04 - z) / SEG)))}')
        c.add(Chain([(0, r * 1.86, z + .03), (0, r * 1.95 + l * .55, z - l * .25), (0, r * 1.95 + l * (1 if i % 2 else .78), z - l * .85)], [l * .34, l * .27, .0016], .26, (1, 0, 0), n=8), b, 'fin', .006)
        z -= l * .80
        i += 1
    # The tail ends in a fan.
    for a in (-.75, -.25, .25, .75):
        c.add(Chain([(0, .03, -5.60), (.0, .05 + .16 * math.sin(a + .5), -5.74), (0, .06 + .30 * math.sin(a + .55), -5.60 - .30 * math.cos(a))], [.020, .024, .0015], .30, (1, 0, 0), n=8), f's{N - 1}', 'fin', .006)
    # One that will soon be a dragon: branching antlers, and a sail along the neck.
    g = Clay('dragon', (0, .10, -.90), (.62, 1.25, 1.75), .0066, faces=3600, room=.9)
    g.lord = True
    G = Head(g, (0, .185, 1.30), .04, 1.22)
    g.add(Chain([G(.044, .072, -.020), G(.100, .180, -.060), G(.190, .270, -.170), G(.250, .400, -.260), G(.235, .540, -.300)], [.033, .032, .027, .019, .0016], n=24, ridges=(15, .12)), 'head', 'horn', .007)
    for a, b, d, r in (((.140, .225, -.110), (.215, .245, -.030), (.262, .310, .015), .020), ((.215, .320, -.205), (.300, .360, -.200), (.355, .440, -.230), .018), ((.250, .420, -.268), (.200, .490, -.350), (.190, .560, -.430), .015)):
        g.add(Chain([G(*a), G(*b), G(*d)], [r, r * .75, .0014], n=12, ridges=(6, .10)), 'head', 'horn', .006)
    for i in range(13):
        z = .98 - i * .135
        r = float(wide(z))
        l = np.interp(i, (0, 3, 12), (.20, .36, .20))
        b = 'n3' if z > .88 else 'n2' if z > .50 else 'n1' if z > .06 else f's{max(0, int((-.04 - z) / SEG))}'
        g.add(Chain([(0, r * 1.7, z + .04), (0, r * 1.95 + l * .5, z - l * .14), (0, r * 1.95 + l, z - l * .55)], [.060, .052, .002], .20, (1, 0, 0), n=10), b, 'fin', .006)
        g.add(Chain([(r * .72, r * 1.55, z), (r * 1.15, r * 1.75 + l * .22, z - l * .25), (r * 1.55, r * 1.75 + l * .30, z - l * .65)], [.030, .024, .0015], .30, unit(arr(-.6, .8, 0)), n=8), b, 'fin', .006)
    finish('serpent', OUT, boned(J, up), [c, g], look=lambda p: 2.6 if p[2] > 1.15 else 1)


# Moonsilk Spider. --------------------------------------------------------------------------------------------
def eight(hips, knees, feet):
    """Bones for eight legs: hip, knee and the point it stands on."""
    J, up = {}, {}
    for i, (h, k, f) in enumerate(zip(hips, knees, feet)):
        J[f'a{i}L'], J[f'b{i}L'], J[f'c{i}L'] = h, k, f
        up[f'a{i}L'], up[f'b{i}L'], up[f'c{i}L'] = 'root', f'a{i}L', f'b{i}L'
    return J, up


def spider():
    ang = [math.radians(q) for q in (50, 17, -18, -52)]
    hips = [(.205 + .02 * (i in (1, 2)), .70, z) for i, z in enumerate((.27, .10, -.07, -.22))]
    size = (1.10, .98, .96, 1.12)
    out = lambda i, l, y: (hips[i][0] + math.cos(ang[i]) * l * size[i], y, hips[i][2] + math.sin(ang[i]) * l * size[i])
    knees = [out(i, .56, 1.24 + .05 * (i in (0, 3))) for i in range(4)]
    feet = [out(i, 1.32, 0.) for i in range(4)]
    J, up = eight(hips, knees, feet)
    J = dict(root=(0, .76, 0), tail=(0, .80, -.32), fangL=(.075, .74, .43), **J)
    up.update(root=None, tail='root', fangL='root')
    A0, AR = arr(0, 1.02, -.88), arr(.47, .43, .60)
    def velvet(c, p):
        return .0030 * noise(p * arr(120, 120, 120), 3) + .0034 * fbm(p * 16, 3, 2)
    def web(p):
        """The lights on its back: a moon with rays, drawn as if in silk."""
        q = unit((p - A0) / AR - arr(0, 0, -.10))
        th = np.arctan2(np.abs(q[:, 0]), q[:, 2])
        r = np.arccos(np.clip(q[:, 1], -1, 1)) / 1.72
        x, z = r * np.sin(th), r * np.cos(th) - .10
        top = 1.
        moon = smooth(.028, .008, np.abs(r - .30)) + smooth(.17, .15, np.hypot(x, z + .13)) * smooth(.12, .145, np.hypot(x, z + .03))
        ray = smooth(.050, .012, np.abs(((th / math.pi * 7) % 1) - .5) * r) * smooth(.36, .42, r) * smooth(.98, .80, r)
        k = (r - .36) / .155
        sag = .20 * (np.abs(((th / math.pi * 7) % 1) - .5) * 2) ** 2
        ring = smooth(.085, .020, np.abs(((k + sag) % 1) - .5)) * smooth(.36, .42, r) * smooth(.98, .85, r)
        return np.clip(moon + ray * .9 + ring * .8, 0, 1) * top
    @paint('hide', relief=velvet)
    def hide(c):
        p = c.p
        n, m = fbm(p * 5, 3, 1), fbm(p * 60, 3, 6)
        col = mix(rgb('#15111d'), rgb('#3b2f52'), smooth(.32, .70, n))
        col = mix(col, rgb('#7a67a0'), smooth(.05, .5, c.bent) * .55 + .25 * m * smooth(.4, .7, n))
        col = mix(col, rgb('#07060b'), smooth(.0, -.4, c.bent) * .8)
        back = p[:, 2] < -.34
        g = web(p) * back
        col = mix(col, rgb('#e6dcff'), g)
        spots = smooth(.10, .03, cells(p * 5.5, 9)[0]) * back * smooth(.2, -.4, (p[:, 1] - A0[1]) / AR[1]) * .8
        col = mix(col, rgb('#b59aff'), spots)
        return col * (.75 + .5 * m)[:, None], .58 + .2 * m, 0, np.clip(g * .85 + spots * .6, 0, 1)
    def shin(c):
        """How far down a leg a place lies: 0 at the hip, 1 at the knee, 2 at the foot."""
        p = c.p * np.where(c.p[:, :1] < 0, arr(-1, 1, 1), arr(1, 1, 1))
        best, at = np.full(len(p), 9., np.float32), np.zeros(len(p), np.float32)
        for i in range(4):
            for j, (a, b) in enumerate(((hips[i], knees[i]), (knees[i], feet[i]))):
                a, b = arr(*a), arr(*b)
                t = np.clip((p - a) @ (b - a) / float((b - a) @ (b - a)), 0, 1)
                d = np.linalg.norm(p - a - t[:, None] * (b - a), axis=1)
                at = np.where(d < best, j + t, at)
                best = np.minimum(d, best)
        return at
    @paint('limb', relief=lambda c, p: .0022 * noise(p * 110, 3) + .0016 * fbm(p * 40, 3, 2))
    def limb(c):
        s, m = shin(c), fbm(c.p * 55, 3, 6)
        col = mix(rgb('#17131f'), rgb('#332a45'), m)
        band = np.maximum.reduce([smooth(.09, .04, np.abs(s - q)) for q in (.55, 1.0, 1.36, 1.66)])
        col = mix(col, rgb('#cfc2ea'), band * .85)
        col = mix(col, rgb('#8b78b5'), smooth(.05, .5, c.bent) * .4)
        return col * (.68 + .55 * m)[:, None], .5 + .2 * m, 0, smooth(1.86, 1.98, s) * .5
    paint('fuzz', relief=hairs)(mane('#1d1728', '#5a4a78', '#d9ccf5'))
    paint('fang', relief=horn_relief)(horny('#1a0f1e', '#3a1440', '#d46bff', .85))
    @paint('silk')
    def silk(c):
        col = mix(rgb('#7f63c8'), rgb('#f4eeff'), smooth(.1, .9, c.t))
        return col, .18, 0, .25 + .5 * smooth(.3, 1, c.t)
    AIRY.update(fuzz=.7)
    for name, g in (('eye', (.25, .10, .96)), ('eye2', (.75, .10, .65)), ('eye3', (.92, .30, .20)), ('eye4', (.20, .55, .80))):
        eye(name, '#ff9adf', '#8a1fc2', g, 1., (.55, .55), .95)
    c = Clay('body', (0, 0, -1.62), (1.30, 1.62, 1.55), .0072, faces=12500)
    H = Head(c, (0, .83, .30), .0, 1.)
    egg = lambda p, r, b, k=.03, t=(0, 0, 0), kd='hide': c.add(Egg(p, r, t), b, kd, k)
    egg((0, .79, .02), (.250, .150, .330), 'root', .05)
    egg((0, .85, .28), (.170, .150, .190), 'root', .06, (-.15, 0, 0))
    egg((0, .70, .02), (.180, .070, .260), 'root', .05)
    c.cut(Chain([(0, .945, .02), (0, .925, -.14)], [.020, .030]), .04)
    for i in range(3):
        c.cut(Chain([(.05, .955, .03 - i * .07), (.15, .93, .10 - i * .11), (.25, .84, .14 - i * .14)], [.008, .013, .008]), .025)
    # Waist and abdomen, taller than the rest of it.
    c.add(Chain([(0, .80, -.26), (0, .83, -.38), (0, .92, -.50)], [.085, .070, .13]), ['root', 'tail', 'tail'], 'hide', .04)
    c.add(Egg(A0, AR, (-.16, 0, 0)), 'tail', 'hide', .05)
    egg((0, 1.10, -.70), (.34, .30, .34), 'tail', .12)
    egg((0, .78, -1.36), (.12, .11, .14), 'tail', .08)
    for x, y in ((.05, .74), (.045, .82)):
        c.add(Chain([(x, y, -1.42), (x * 1.3, y - .02, -1.53), (x * 1.2, y + .01, -1.60)], [.036, .026, .008]), 'tail', 'fuzz', .012)
    # Eight eyes in two rows, the middle pair as big as fists.
    for name, p, r in (('eye', (.056, .075, .150), .046), ('eye2', (.128, .070, .098), .032), ('eye3', (.146, .112, .020), .027), ('eye4', (.050, .148, .104), .024)):
        H.egg(p, (r * 1.25,) * 3, 'root', .018, 'hide')
        o = arr(*p)
        H.cut(tuple(o + unit(arr(*dict(eye=(.25, .10, .96), eye2=(.75, .10, .65), eye3=(.92, .30, .20), eye4=(.20, .55, .80))[name])) * r * .95), (r * .92,) * 3, k=.006)
        H.egg(p, (r,) * 3, 'root', 0, name)
    # Fangs as long as knives under two furry stumps.
    c.add(Chain([(.075, .78, .40), (.092, .66, .52), (.090, .53, .55)], [.066, .074, .046]), 'fangL', 'hide', .02)
    c.add(Chain([(.090, .55, .555), (.094, .42, .545), (.070, .32, .480), (.045, .265, .410)], [.034, .028, .017, .0014], n=14), 'fangL', 'fang', .006)
    c.add(Chain([(.15, .74, .36), (.23, .78, .52), (.25, .62, .66), (.23, .50, .68)], [.040, .036, .036, .022]), 'root', 'limb', .015)
    # Legs: a thick thigh that rises, a knee, a shin and a slim foot.
    q, hair = random.Random(5), []
    for i in range(4):
        a, b, f = arr(*hips[i]), arr(*knees[i]), arr(*feet[i])
        o = unit(arr(math.cos(ang[i]), 0, math.sin(ang[i])))
        an, bn = f'a{i}L', f'b{i}L'
        c.add(Egg(a - o * .03, (.075, .070, .070)), 'root', 'hide', .03)
        c.add(Chain([a - o * .02, a + (b - a) * .30 + arr(0, .02, 0), a + (b - a) * .72 + o * .01, b], [.056, .076, .058, .044], n=9), ['root', an, an, an], 'limb', .014)
        c.add(Egg(b, (.052, .050, .052)), [bn], 'limb', .012)
        ank = b + (f - b) * .62 + o * .085
        c.add(Chain([b, b + (f - b) * .22 + o * .055, ank, f + arr(0, .10, 0) + o * .035, f], [.042, .056, .031, .021, .005], n=16), [an, bn, bn, bn, bn], 'limb', .010)
        c.add(Egg(ank, (.034,) * 3), bn, 'limb', .008)
        for q0 in (-1, 1):
            c.add(Chain([f + arr(0, .035, 0), f + o * .045 + arr(q0 * .02, .022, 0), f + o * .070 + arr(q0 * .02, -.004, 0)], [.011, .008, .001]), bn, 'fang', .003)
        # Bristles stand away from the legs, longest on the shins.
        for (u, v, bone, n, l0) in ((a, b, an, 26, .085), (b, ank, bn, 30, .105), (ank, f, bn, 10, .055)):
            w = unit(v - u)
            s0 = unit(np.cross(w, arr(0, 1, .01)))
            s1 = np.cross(s0, w)
            for _ in range(n):
                t, g = q.uniform(.08, .95), q.uniform(0, TAU)
                d = s0 * math.cos(g) + s1 * math.sin(g)
                p = land(c, u + (v - u) * t, d, .16)
                l = l0 * q.uniform(.6, 1.2)
                hair.append(([p - d * .012, p + d * l * .45 + w * l * .35, p + d * l * .62 + w * l * .9], q.uniform(.0085, .012), bone))
    for i in range(170):
        a, u = q.uniform(0, math.pi), q.uniform(-1, .75)
        d = unit(arr(math.sin(a), u, math.cos(a)))
        if d[2] > .75:
            continue
        p = land(c, A0, d, .9)
        l = q.uniform(.08, .15)
        hair.append(([p - d * .02, p + d * l * .5 + arr(0, -.05, -.45) * l, p + d * l * .75 + arr(0, -.10, -1.0) * l], q.uniform(.011, .016), 'tail'))
    for i in range(70):
        a, u = q.uniform(0, math.pi), q.uniform(-.2, 1)
        d = unit(arr(math.sin(a), u, math.cos(a)))
        p = land(c, (0, .80, .06), d, .6)
        if p[2] > .40 and p[1] < 1.0:
            continue
        l = q.uniform(.05, .09)
        hair.append(([p - d * .015, p + d * l * .5 + arr(0, 0, -.4) * l, p + d * l * .7 + arr(0, 0, -.9) * l], q.uniform(.009, .013), 'root'))
    locks(c, hair, 'fuzz', .003, .7)
    # Spars of hardened silk grow from the abdomen.
    for a, z, s in ((.50, -.52, .8), (.95, -.70, 1.), (.55, -1.02, 1.1), (1.05, -1.12, .9), (.30, -1.34, .8)):
        d = unit(arr(math.sin(a), math.cos(a), -.30))
        p = land(c, (0, 1.0, z), d, .8)
        c.add(Crystal(p - d * .05, p + d * .16 * s, .032 * s, .8, .5, a), 'tail', 'silk', .010)
    # A matron carries a crown of them, tall as a man.
    g = Clay('matron', (0, .70, -1.80), (.98, 2.20, .62), .0070, faces=3000, room=.8)
    g.lord = True
    for i, (a, z, s) in enumerate(((.0, -.62, 1.5), (.32, -.78, 1.9), (.0, -.98, 2.2), (.42, -1.08, 1.6), (.78, -.86, 1.35), (.10, -1.30, 1.4), (1.15, -.66, 1.0), (.85, -1.26, 1.1))):
        d = unit(arr(math.sin(a), math.cos(a), -.22 - .2 * (z < -1)))
        p = land(c, (0, 1.0, z), d, .8)
        g.add(Crystal(p - d * .06, p + d * .30 * s, .044 * s ** .6, .8, .5, a + i), 'tail', 'silk', .008)
    for a, l in ((-.0, .30), (.42, .26), (.85, .19)):
        o = H(math.sin(a) * .12, .13, .04 - .06 * a)
        d = unit(arr(math.sin(a) * .9, 1, -.10))
        g.add(Chain([o - d * .03, o + d * l * .5, o + d * l + arr(0, 0, -.03)], [.024, .018, .0014], n=10), 'root', 'fang', .006)
    finish('spider', OUT, boned(J, up), [c, g], look=lambda p: 1.5 if p[2] > .30 and abs(p[0]) < .3 and p[1] > .5 else 1)


# Sunsting Scorpion. ------------------------------------------------------------------------------------------
def scorpion():
    ang = [math.radians(q) for q in (44, 12, -20, -50)]
    hips = [(.215, .33, z) for z in (.26, .11, -.04, -.19)]
    size = (.90, .98, 1.06, 1.18)
    out = lambda i, l, y: (hips[i][0] + math.cos(ang[i]) * l * size[i], y, hips[i][2] + math.sin(ang[i]) * l * size[i])
    knees = [out(i, .40, .60) for i in range(4)]
    feet = [out(i, .86, 0.) for i in range(4)]
    J, up = eight(hips, knees, feet)
    J = dict(root=(0, .36, 0), p1L=(.17, .34, .46), p2L=(.46, .42, .60), p3L=(.50, .40, .96), p4L=(.445, .40, 1.20),
             t0=(0, .40, -.74), t1=(0, .56, -1.06), t2=(0, .88, -1.24), t3=(0, 1.23, -1.20), t4=(0, 1.50, -.96), **J)
    up.update(root=None, p1L='root', p2L='p1L', p3L='p2L', p4L='p3L', t0='root', t1='t0', t2='t1', t3='t2', t4='t3')
    def shell(dark, mid, high):
        def rule(c):
            p = c.p
            n, m = fbm(p * 6, 4, 1), fbm(p * 46, 3, 6)
            a, b = cells(p * 24, 4)
            col = mix(rgb(dark), rgb(mid), smooth(.28, .68, n))
            col = mix(col, rgb(high), smooth(.04, .42, c.bent) * .9 + .18 * smooth(.25, .5, b - a))
            col = mix(col, rgb(dark) * .4, smooth(.0, -.35, c.bent) * .85)
            # Gold runs in the seams like poured metal.
            v = smooth(.030, .0, np.abs(fbm(p * 5.5, 3, 12) - .5))
            col = mix(col, rgb('#ffb63c'), v * .85)
            return col * (.74 + .5 * m)[:, None], .30 + .22 * m, .22, v * .30
        return rule
    grain = lambda c, p: .0030 * smooth(.02, .3, (lambda a: a[1] - a[0])(cells(p * 24, 4))) + .0022 * fbm(p * 34, 3, 2)
    paint('shell', relief=grain)(shell('#1c0f0c', '#5c2a18', '#c9753a'))
    paint('limb', relief=lambda c, p: .0020 * fbm(p * 44, 3, 2))(shell('#2a1710', '#8a4c22', '#e6a75c'))
    paint('claw', relief=horn_relief)(horny('#3a1c10', '#1c0f0c', '#0b0707'))
    @paint('venom', relief=lambda c, p: .0020 * fbm(p * 30, 3, 2))
    def venom(c):
        n = fbm(c.p * 16, 3, 3)
        v = smooth(.05, .0, np.abs(fbm(c.p * 8, 3, 12) - .5))
        col = mix(rgb('#0c5a58'), rgb('#5ff5cf'), smooth(.3, .7, n))
        col = mix(col, rgb('#e8fff4'), smooth(.1, .5, c.bent) * .5 + v * .4)
        return col, .14, 0, .45 + .4 * n
    paint('fuzz', relief=hairs)(mane('#3a1f12', '#8a5a2c', '#f0c88a'))
    eye('eye', '#5ff5cf', '#0a6a66', (.35, .85, .40), 1., (.5, .5), .95)
    eye('eye2', '#5ff5cf', '#0a6a66', (.85, .30, .42), 1., (.5, .5), .95)
    c = Clay('body', (0, 0, -1.48), (1.22, 1.78, 1.62), .0072, faces=12500)
    H = Head(c, (0, .40, .30), 0, 1.)
    egg = lambda p, r, b, k=.02, t=(0, 0, 0), kd='shell': c.add(Egg(p, r, t), b, kd, k)
    # A shield in front, then seven plates that overlap like tiles, each with a ridge of studs.
    egg((0, .355, .26), (.270, .105, .270), 'root', .02)
    egg((0, .40, .20), (.215, .105, .230), 'root', .04)
    c.cut(Chain([(0, .515, .46), (0, .515, .20), (0, .49, .02)], [.010, .016, .012]), .03)
    c.cut(Chain([(.04, .50, .12), (.14, .47, .16), (.24, .40, .12)], [.006, .012, .008]), .02)
    egg((0, .30, .02), (.20, .085, .42), 'root', .04, kd='limb')
    for i in range(7):
        z = .02 - i * .115
        w = (.262, .282, .290, .284, .266, .236, .196)[i]
        egg((0, .372 + .010 * math.sin(i / 6 * math.pi), z), (w, .118 - .004 * i, .092), 'root', .010, (.26, 0, 0))
        egg((0, .30, z), (w * .84, .075, .075), 'root', .016, kd='limb')
        for x in (.0, .085, .165):
            y = land(c, (x * w / .28, .34, z - .05), (0, 1, 0), .4)
            c.add(Chain([y - arr(0, .01, 0), y + arr(0, .018, -.022)], [.017, .003]), 'root', 'shell', .008)
    # Eyes on the shield, and the little shears of its mouth.
    egg((.034, .515, .335), (.030, .022, .034), 'root', .012)
    H.egg((.034, .118, .040), (.0205,) * 3, 'root', 0, 'eye')
    for i, (x, z) in enumerate(((.196, .150), (.172, .186), (.142, .212))):
        H.egg((x, .010, z), (.0135,) * 3, 'root', .0, 'eye2')
    c.add(Chain([(.05, .36, .46), (.062, .36, .56), (.052, .345, .63), (.026, .335, .67)], [.046, .044, .026, .003]), 'root', 'limb', .012)
    c.add(Chain([(.082, .345, .55), (.074, .33, .62), (.040, .322, .665)], [.020, .014, .002]), 'root', 'claw', .006)
    # Arms and shears.
    seg = lambda pts, r, b, k=.012, kd='shell', flat=1., side=(0, 1, 0), n=None: c.add(Chain(pts, r, flat, side, n), b, kd, k)
    seg([(.15, .33, .42), (.27, .37, .52), (.42, .42, .585)], (.056, .066, .058), ['root', 'p1L', 'p1L'], kd='limb')
    egg((.455, .42, .60), (.072, .068, .070), 'p2L', .012)
    seg([(.47, .42, .62), (.515, .425, .74), (.510, .41, .88)], (.066, .088, .060), 'p2L')
    for t in (.25, .55, .85):
        z = .62 + .26 * t
        p = land(c, (.505, .42, z), (.8, .6, 0), .2)
        c.add(Chain([p - arr(.01, .01, 0), p + arr(.030, .028, .010)], [.018, .002]), 'p2L', 'claw', .006)
    egg((.505, .405, .93), (.060, .058, .055), 'p3L', .012)
    egg((.520, .405, 1.075), (.122, .092, .165), 'p3L', .02, (0, -.06, 0))
    seg([(.58, .44, .98), (.625, .45, 1.10), (.600, .435, 1.22)], (.030, .040, .026), 'p3L', .012)
    seg([(.560, .405, 1.18), (.612, .405, 1.32), (.590, .400, 1.45), (.515, .395, 1.545)], (.066, .052, .036, .003), 'p3L', .014, 'claw', .82, n=18)
    seg([(.445, .405, 1.16), (.418, .405, 1.29), (.436, .400, 1.42), (.492, .395, 1.520)], (.054, .044, .031, .003), 'p4L', .008, 'claw', .82, n=18)
    for i in range(6):
        z = 1.23 + i * .043
        x = np.interp(z, (1.18, 1.32, 1.45, 1.545), (.560, .612, .590, .515)) - np.interp(z, (1.18, 1.32, 1.45, 1.545), (.050, .042, .029, .002))
        c.add(Egg((x, .403, z), (.012, .012, .013)), 'p3L', 'claw', .005)
        x = np.interp(z, (1.16, 1.29, 1.42, 1.52), (.445, .418, .436, .492)) + np.interp(z, (1.16, 1.29, 1.42, 1.52), (.042, .036, .025, .002))
        c.add(Egg((x, .403, z + .015), (.011, .011, .012)), 'p4L', 'claw', .005)
    # Legs that end in hooks.
    q, hair = random.Random(5), []
    for i in range(4):
        a, b, f = arr(*hips[i]), arr(*knees[i]), arr(*feet[i])
        o = unit(arr(math.cos(ang[i]), 0, math.sin(ang[i])))
        an, bn = f'a{i}L', f'b{i}L'
        side = unit(np.cross(o, arr(0, 1, 0)))
        seg([a - o * .04, a + (b - a) * .35, a + (b - a) * .8, b], (.044, .056, .046, .036), ['root', an, an, an], .012, 'limb', .72, side)
        egg(b, (.040, .040, .040), bn, .010, kd='limb')
        ank = b + (f - b) * .58 + o * .060
        seg([b, b + (f - b) * .25 + o * .040, ank], (.034, .044, .026), [an, bn, bn], .010, 'limb', .72, side)
        seg([ank, f + arr(0, .07, 0) + o * .030, f], (.024, .019, .002), bn, .008, 'claw')
        c.add(Chain([ank, ank + o * .05 + arr(0, -.02, 0)], [.014, .002]), bn, 'claw', .004)
        for (u, v, bone, n) in ((a, b, an, 8), (b, ank, bn, 11)):
            w = unit(v - u)
            for _ in range(n):
                t, g = q.uniform(.15, .95), q.uniform(-.9, .9)
                d = unit(np.cross(w, side) * (-1 if np.cross(w, side)[1] < 0 else 1) * math.cos(g) + side * math.sin(g))
                p = land(c, u + (v - u) * t, d, .14)
                l = q.uniform(.035, .06)
                hair.append(([p - d * .01, p + d * l * .5 + w * l * .3, p + d * l * .8 + w * l * .7], .0085, bone))
    locks(c, hair, 'fuzz', .003, .8)
    # The tail: five knuckles, each keeled, and a bulb of poison with a hook.
    line = [arr(0, .40, -.72), arr(0, .56, -1.06), arr(0, .88, -1.24), arr(0, 1.23, -1.20), arr(0, 1.50, -.96)]
    for i in range(4):
        a, b = line[i], line[i + 1]
        w = unit(b - a)
        back = unit(np.cross(w, arr(1, 0, 0)))
        back = back if back @ unit((a + b) / 2 - arr(0, .9, -.75)) > 0 else -back
        r = (.112, .105, .098, .092)[i]
        seg([a + w * .015, a + (b - a) * .45, a + (b - a) * .80, b - w * .01], (r * .74, r, r * 1.04, r * .72), f't{i}', .008, 'shell', n=9)
        egg(tuple(a), (r * .60,) * 3, f't{i}', .006, kd='limb')
        for x in (.40, .85):
            for t in (.30, .52, .74, .94):
                d = unit(back * math.cos(x) + arr(1, 0, 0) * math.sin(x))
                p = land(c, a + (b - a) * t, d, .25)
                l = .030 + .022 * t
                c.add(Chain([p - d * .014, p + d * l + w * l * .55], [.017, .002]), f't{i}', 'claw', .008)
    egg((0, 1.50, -.94), (.066, .066, .066), 't4', .008, kd='limb')
    egg((0, 1.545, -.80), (.112, .118, .150), 't4', .016, (.10, 0, 0), 'venom')
    for a in (-.9, 0, .9, 2.2, -2.2):
        d = arr(math.sin(a), math.cos(a), 0)
        seg([arr(0, 1.53, -.94) + d * .055, arr(0, 1.545, -.82) + d * .118, arr(0, 1.545, -.70) + d * .085], (.012, .017, .008), 't4', .008, 'shell')
    seg([(0, 1.55, -.67), (0, 1.555, -.56), (0, 1.50, -.45), (0, 1.40, -.395)], (.060, .044, .026, .0016), 't4', .012, 'claw', n=16)
    # The old ones of the dunes: a crest of blades down the back, and suns of gold on the shears.
    g = Clay('sunlord', (0, .20, -1.75), (1.05, 1.95, 1.70), .0072, faces=3600, room=.8)
    g.lord = True
    paint('gold', relief=lambda c, p: .0014 * fbm(p * 46, 3, 3))(lambda c: (mix(rgb('#6e4410'), rgb('#ffd267'), smooth(-.25, .4, c.bent) * .7 + .3 * fbm(c.p * 30, 3, 4)), .28, .85, 0))
    for i in range(8):
        z = .22 - i * .125
        for x, s in ((.0, 1.), (.15, .72)):
            p = land(c, (x, .34, z), (x * 1.4, 1, 0), .4)
            l = s * (.15, .20, .24, .26, .25, .22, .19, .15)[i]
            g.add(Chain([p - arr(0, .02, 0), p + arr(x * .35, l * .6, -l * .25), p + arr(x * .6, l, -l * .75)], [.036 * s ** .5, .030 * s ** .5, .002], .40, (1, 0, 0), n=10), 'root', 'claw' if x else 'gold', .008)
    for i in range(4):
        a, b = line[i], line[i + 1]
        w = unit(b - a)
        back = unit(np.cross(w, arr(1, 0, 0)))
        back = back if back @ unit((a + b) / 2 - arr(0, .9, -.75)) > 0 else -back
        p = land(c, a + (b - a) * .6, back, .25)
        g.add(Chain([p - back * .02, p + back * .10 + w * .02, p + back * .17 + w * .10], [.034, .026, .002], .42, (1, 0, 0), n=8), f't{i}', 'gold', .008)
    for a in range(9):
        t = a / 9 * TAU
        p0 = arr(.530, .485, 1.075)
        d = arr(math.cos(t), 0, math.sin(t))
        g.add(Chain([p0 + d * .035, p0 + d * .062 + arr(0, .010, 0), p0 + d * .098 + arr(0, -.012, 0)], [.014, .013, .002]), 'p3L', 'gold', .006)
    g.add(Egg((.530, .490, 1.075), (.040, .020, .040)), 'p3L', 'gold', .006)
    finish('scorpion', OUT, boned(J, up), [c, g], look=lambda p: 1.3 if p[1] > 1.35 or (p[2] > .25 and abs(p[0]) < .3) else 1)


# Mountain Warden. --------------------------------------------------------------------------------------------
def golem():
    F = Figure(S=1.30, hunch=(.16, .20), wide=1.55, upper=.45, fore=.50, leg=.78, spread=.44, bend=.16, arms=1.4, chest=1.3, legs=1.3, neck=1., head=1.1, nod=.05, jut=.05, stance=2.1, hands=1.5)
    J = F.J
    A, B, G, K = F.limb('uArmL', 'fArmL'), F.limb('fArmL', 'handL'), F.limb('thighL', 'shinL'), F.limb('shinL', 'footL')
    d = unit(J['handL'] - J['fArmL'])
    J['fingL'], J['thumbL'] = J['handL'] + d * .16, J['handL'] + d * .05 + arr(-.05, 0, .10)
    core = arr(0, float(J['chest'][1]) - .02, float(J['chest'][2]) + .37)
    def glyph(p):
        """Rings and spokes cut round the heart of it, and channels that run out from there."""
        x, y = p[:, 0] - core[0], p[:, 1] - core[1]
        r, t = np.hypot(x, y), np.arctan2(y, x)
        g = smooth(.014, .004, np.abs(r - .200)) + smooth(.012, .004, np.abs(r - .245))
        g = g + smooth(.05, .02, np.abs((t / TAU * 12) % 1 - .5) * r) * smooth(.190, .205, r) * smooth(.255, .240, r)
        return np.clip(g, 0, 1) * smooth(core[2] - .32, core[2] - .20, p[:, 2])
    def veins(p):
        a, b = cells(p * 2.7 + .35 * fbm(p * 5, 2, 23)[:, None], 7)
        n = fbm(p * 1.7, 3, 19)
        return smooth(.010 + .050 * smooth(.45, .75, n), .004, b - a) * smooth(.46, .60, n)
    def base(c):
        p = c.p
        n, m = fbm(p * 6, 4, 1), fbm(p * 42, 3, 6)
        col = mix(rgb('#34332f'), rgb('#7d776d'), smooth(.28, .70, n))
        col = mix(col, rgb('#cfc7b4'), smooth(.04, .42, c.bent) * .9)
        col = mix(col, rgb('#171614'), smooth(.0, -.4, c.bent) * .85)
        # Lichen in pale coins, and moss where rain can lie.
        a, b = cells(p * 8, 31)
        col = mix(col, rgb('#a9a27c'), smooth(.26, .18, a) * smooth(.56, .66, fbm(p * 2.3, 2, 37)) * .55)
        g = smooth(.25, .75, c.n[:, 1] + .7 * (n - .5)) * smooth(.36, .56, fbm(p * 8, 3, 17)) * .95
        col = mix(col, mix(rgb('#3d5219'), rgb('#7c9634'), m), g)
        return col * (.72 + .55 * m)[:, None], .84 + .1 * m, 0, 0
    def cut(c, p):
        pits = smooth(.62, .74, fbm(p * 30, 3, 8))
        return .0090 * fbm(p * 11, 4, 2) - .0035 * pits - .012 * glyph(p) - .010 * veins(p) + .0024 * fbm(p * 60, 3, 5)
    @paint('stone', relief=cut)
    def stone(c):
        col, rough, _, _ = base(c)
        # Layers of the mountain it broke away from.
        s = noise(c.p * arr(1.2, 17, 1.2) + 2 * fbm(c.p * 2, 2, 5)[:, None], 9)
        col = mix(col, col * arr(1.22, 1.08, .88), smooth(.05, .4, s) * .7)
        g = np.clip(glyph(c.p) + veins(c.p), 0, 1)
        col = mix(col, mix(rgb('#1f8f6a'), rgb('#b9ffd9'), g), smooth(.1, .5, g))
        return col, rough, 0, g * .85
    @paint('heart')
    def heart(c):
        n = fbm(c.p * 15, 3, 3)
        return mix(rgb('#27b684'), rgb('#eafff3'), smooth(.25, .75, n)), .12, 0, .6 + .4 * n
    paint('moss', relief=lambda c, p: .0060 * fbm(p * 55, 3, 3) + .0050 * noise(p * 120, 4))(lambda c: (mix(rgb('#2a3a10'), rgb('#7f9a34'), smooth(.3, .75, fbm(c.p * 26, 3, 5)) * .8 + .3 * smooth(.0, .4, c.bent)) * (.7 + .5 * noise(c.p * 90, 2))[:, None], .95, 0, 0))
    paint('sod', relief=hairs)(mane('#26340f', '#5f7a24', '#b9cc62'))
    AIRY.update(moss=.5, sod=.65, stone=.25)
    c = Clay('body', (0, 0, -.95), (1.40, 2.60, 1.05), .0082, faces=12500)
    q = random.Random(17)
    def lump(p, r, bone, way=(0, 1, 0), flat=.7, k=.010, seed=None):
        c.add(Rock(p, r, way, flat, seed or q.randrange(1000)), bone, 'stone', k)
    T = F.T
    # Trunk: a slab of cliff over a stack of boulders.
    c.add(Chain([T(0, 1.04, 0), T(0, 1.22, -.01), T(0, 1.42, -.03)], [.19, .22, .30]), ['hips', 'spine', 'chest'], 'stone', .02)
    lump(T(0, 1.02, -.01), .33, 'hips', (0, 1, .1), .72, seed=3)
    lump(T(.10, 1.17, .05), .26, 'spine', (.3, 1, .2), .70, seed=5)
    lump(T(.06, 1.17, -.14), .25, 'spine', (.1, 1, -.4), .72, seed=8)
    lump(T(.0, 1.43, .02), .47, 'chest', (.0, .25, 1), .66, seed=12)
    lump(T(.13, 1.50, -.06), .40, 'chest', (.5, .9, -.1), .78, seed=14)
    lump(T(.10, 1.40, .15), .29, 'chest', (.35, .1, 1), .62, seed=21)
    lump(T(.10, 1.42, -.22), .30, 'chest', (.25, .1, -1), .66, seed=25)
    # Shoulders like outcrops.
    S0 = A(0, 0, 0)
    lump(S0 + arr(.02, .10, -.02), .34, 'clavL', (.45, 1, .05), .74, seed=31)
    lump(S0 + arr(.13, -.02, .04), .27, 'uArmL', (1, .35, .1), .72, seed=33)
    lump(A(.52, .0, .0), .185, 'uArmL', (.2, .1, 1), .82, seed=37)
    lump(A(.80, .01, .0), .155, 'uArmL', (.9, .1, .3), .85, seed=41)
    # Forearms heavier than the thighs, and fists like millstones.
    c.add(Chain([A(.3, 0, 0), A(1, 0, 0), B(.4, 0, 0), B(1.05, 0, 0)], [.10, .10, .12, .11]), ['uArmL', 'fArmL', 'fArmL', 'handL'], 'stone', .015)
    lump(B(.18, .01, .0), .205, 'fArmL', (.8, .2, .3), .82, seed=43)
    lump(B(.55, .03, .0), .250, 'fArmL', (1, 0, .2), .78, seed=47)
    lump(B(.84, .01, .0), .205, 'fArmL', (.4, 1, .1), .80, seed=53)
    at = lambda x, y, z: J['handL'] + d * x + unit(arr(1, .35, 0)) * y + arr(0, 0, 1) * z
    lump(at(.06, 0, 0), .185, 'handL', (1, .3, .1), .74, seed=59)
    for i, z in enumerate((.105, .0, -.105)):
        lump(at(.19, .01, z), .078, 'fingL', (0, 0, 1), .76, .006, 61 + i)
        lump(at(.275, -.035, z), .068, 'fingL', (0, 0, 1), .78, .006, 71 + i)
    lump(at(.09, -.06, .145), .075, 'thumbL', (1, 0, 0), .8, .006, 83)
    lump(at(.17, -.09, .150), .060, 'thumbL', (1, 0, 0), .8, .006, 87)
    # Legs like the piers of a bridge.
    c.add(Chain([J['thighL'], J['shinL'], J['footL']], [.13, .12, .12]), ['thighL', 'shinL', 'footL'], 'stone', .015)
    lump(G(.10, .02, .0), .235, 'thighL', (1, .3, .1), .80, seed=91)
    lump(G(.58, .03, .02), .215, 'thighL', (.3, .2, 1), .84, seed=93)
    lump(G(1.0, .0, .06), .150, 'shinL', (0, .2, 1), .70, seed=97)
    lump(K(.45, .02, -.01), .215, 'shinL', (.7, .1, .6), .84, seed=101)
    lump(K(.86, .01, .0), .205, 'shinL', (0, 1, .1), .75, seed=103)
    f = J['footL']
    lump(f + arr(.01, -.03, .06), .235, 'footL', (0, 1, 0), .55, seed=107)
    for i, x in enumerate((-.10, .02, .13)):
        lump(arr(f[0] + x, .062, f[2] + .255 - .02 * (i == 2)), .092, 'toeL', (0, 1, .15), .72, .006, 110 + i)
    c.cut(Slab((.4, -.08, 0), (.9, .08, 1.)), .006)
    # A small head sunk between the shoulders: a brow like a ledge and two lights under it.
    H, k = F.H, F.S * F.head
    c.add(Chain([J['neck'] - arr(0, .08, 0), H(0, -.02, 0)], [.17, .13]), ['chest', 'head'], 'stone', .02)
    lump(H(0, .035, -.02), .185, 'head', (0, 1, .15), .80, seed=121)
    lump(H(0, .070, .070), .150, 'head', (0, 1, -.35), .46, seed=125)
    lump(H(.055, -.030, .070), .085, 'head', (1, 0, .6), .70, seed=127)
    lump(H(0, -.085, .060), .125, 'jaw', (0, 1, .1), .62, seed=131)
    lump(H(.050, -.105, .035), .095, 'jaw', (1, 0, .3), .70, seed=133)
    c.cut(Chain([H(.012, .010, .150), H(.052, .018, .140), H(.092, .030, .105)], [.012 * k, .020 * k, .010 * k]), .008)
    c.add(Egg(H(.052, .014, .118), [.030 * k, .017 * k, .024 * k]), 'head', 'heart', .0)
    # Its heart shows in the breast, held in a ring of stone teeth.
    c.cut(Egg(core + arr(0, 0, .05), (.165, .165, .16)), .02)
    c.add(Crystal(core + arr(0, -.13, -.02), core + arr(0, .15, .0), .078, .8, .4, .3), 'chest', 'heart', .0)
    c.add(Crystal(core + arr(.075, -.10, -.03), core + arr(.095, .07, .0), .044, .8, .4, .8), 'chest', 'heart', .0)
    # Moss and grass have settled wherever rain can.
    rows = []
    for i in range(500):
        x, z = q.uniform(0, .95), q.uniform(-.45, .32)
        p = land(c, (x, 1.2, z), (0, 1, 0), 1.5)
        if p[1] < float(J['chest'][1]) + .18 or fbm(p[None] * 3.2, 2, 8)[0] < .47:
            continue
        bone = 'head' if p[1] > H(0, .02, 0)[1] and x < .16 else 'uArmL' if x > S0[0] + .10 else 'clavL' if x > .34 else 'chest'
        if i % 3 == 0:
            c.add(Egg(p - arr(0, .012, 0), (q.uniform(.05, .10), .026, q.uniform(.05, .09))), bone, 'moss', .02)
        elif len(rows) < 120:
            l = q.uniform(.07, .15)
            e = arr(q.uniform(-.5, .5), 1, q.uniform(-.6, .4))
            rows.append(([p - arr(0, .015, 0), p + e * l * .55, p + e * l + arr(e[0] * .3, -.25, e[2] * .3) * l], q.uniform(.010, .014), bone))
    locks(c, rows, 'sod', .003, .5)
    # An elder has stood so long that a pine has taken root on one shoulder and a cairn on the other.
    g = Clay('elder', (-1.30, 1.10, -1.05), (1.30, 3.60, .80), .0100, twin=False, faces=4800, room=.9)
    g.lord = True
    paint('bark', relief=lambda c, p: .0060 * strands(c, p, 60, .15) + .0030 * fbm(p * 40, 3, 3))(horny('#1d1511', '#4a372a', '#80664c'))
    @paint('needle', relief=lambda c, p: .0100 * noise(p * 60, 3) + .0060 * noise(p * 120, 5))
    def needle(c):
        n = noise(c.p * 70, 4) * .5 + .5
        col = mix(rgb('#0f2a1c'), rgb('#3f7a3c'), n)
        return mix(col, rgb('#a9d06a'), smooth(.1, .6, c.n[:, 1]) * n * .7), .85, 0, 0
    AIRY.update(needle=.45)
    o = S0 + arr(.02, .34, -.04)
    trunk = [o - arr(0, .12, 0), o + arr(.05, .16, -.02), o + arr(.00, .38, -.08), o + arr(.12, .60, -.04), o + arr(.10, .80, .02)]
    g.add(Chain(trunk, [.060, .048, .040, .030, .016], n=18), 'clavL', 'bark', .01)
    for t, e, r in ((.36, (.30, .05, .06), .20), (.52, (-.24, .06, -.10), .21), (.72, (.24, .06, -.06), .19), (.88, (-.12, .08, .12), .18), (1., (.02, .06, .0), .20)):
        a = np.array([np.interp(t * 4, range(5), [p[j] for p in trunk]) for j in range(3)])
        b = a + arr(*e)
        g.add(Chain([a, (a + b) / 2 + arr(0, .02, 0), b], [.022, .018, .012]), 'clavL', 'bark', .008)
        for i in range(5):
            h = i / 5 * TAU
            g.add(Egg(b + arr(math.cos(h) * r * .52, q.uniform(0, .045), math.sin(h) * r * .52), (r * .52, .052, r * .52)), 'clavL', 'needle', .015)
        g.add(Egg(b + arr(0, .045, 0), (r * .60, .070, r * .60)), 'clavL', 'needle', .02)
    m = S0 * arr(-1, 1, 1) + arr(-.02, .30, -.02)
    for i, r in enumerate((.19, .15, .115, .08)):
        g.add(Rock(m + arr(q.uniform(-.02, .02), 0, q.uniform(-.02, .02)), r, (q.uniform(-.1, .1), 1, 0), .58, 140 + i), 'clavR', 'stone', .006)
        m = m + arr(0, r * 1.02, 0)
    for x in (-1, 1):
        g.add(Chain([H(.06 * x, .10, -.01), H(.125 * x, .17, -.03), H(.165 * x, .26, -.01), H(.150 * x, .35, .04)], [.050 * k, .044 * k, .032 * k, .003 * k], n=14), 'head', 'stone', .012)
    finish('golem', OUT, F.bones(), [c, g], look=lambda p: 1.5 if p[1] > J['neck'][1] and abs(p[0]) < .2 and p[2] > .05 else 1)


ALL = dict(tiger=tiger, whitetiger=tiger, serpent=serpent, spider=spider, scorpion=scorpion, golem=golem)
if __name__ == '__main__':
    ALL[WHO]()
