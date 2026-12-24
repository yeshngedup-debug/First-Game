"""Sculpts, paints and rigs the gentle animals, one GLB each: deer, hare, panda and buffalo.

    blender -b --factory-startup --python art/wildlife.py -- deer src/assets/deer.glb

DRAFT=1 is quick and coarse, LOOK=sheet.jpg photographs the result, LORD=1 with the antlers of a stag. The kit is art/flesh.py
and the coats, eyes and hooves come from art/beasts.py. src/entities/prowl.ts moves all of them.
"""
import math
import os
import random
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from beasts import UP, Head, boned, cloven, eye, land, paw, pelt
from demons import OUT, WHO, hairs, horn_relief, horny, locks, mane
from flesh import AIRY, Chain, Clay, Egg, arr, cells, fbm, finish, mix, noise, paint, rgb, smooth, strands, unit

TAU = math.tau
paint('hoof', relief=horn_relief)(horny('#3a2d26', '#1c1614', '#0f0c0c'))
paint('lid')(lambda c: (np.tile(rgb('#17100d'), (len(c.p), 1)), .4, 0, 0))


def on_head(H, p):
    """Where a place lies on the head: out to either side, up, and ahead."""
    c, s = math.cos(H.dip), math.sin(H.dip)
    q = (p - H.o) / H.S
    return np.abs(q[:, 0]), q[:, 1] * c + q[:, 2] * s, q[:, 2] * c - q[:, 1] * s


# Jade-antlered Deer. -----------------------------------------------------------------------------------------
def deer():
    J = dict(root=(0, .90, -.27), chest=(0, .91, .15), neck=(0, .98, .35), head=(0, 1.265, .555), jaw=(0, 1.235, .595), earL=(.058, 1.35, .525),
             uFL=(.088, .84, .25), lFL=(.098, .57, .19), pFL=(.092, .15, .215), uBL=(.082, .86, -.38), lBL=(.104, .64, -.27), pBL=(.098, .42, -.50), t0=(0, .93, -.49), t1=(0, .88, -.54), t2=(0, .82, -.57))
    leg = lambda p: smooth(.66, .50, p[:, 1])
    ways = lambda p: [((0, -.28, -1), 1 - leg(p)), ((0, -1, -.05), leg(p))]
    # Rows of white spots, as if apple blossom had fallen on it.
    q = random.Random(9)
    spots = []
    for r, (y0, dy) in enumerate(((1.000, -.01), (.948, -.03), (.892, -.04), (.832, -.03))):
        for i in range(13 - r):
            z = .27 - (i + .5 * (r % 2)) * .060 + q.uniform(-.018, .018)
            if q.random() < (.04, .10, .16, .38)[r]:
                continue
            spots.append((y0 + dy * abs(z + .1) * 2 + q.uniform(-.016, .016), z, q.uniform(.0065, .0125) * (1 - .10 * r)))
    spots = np.array(spots)
    def coat(c):
        p = c.p
        n = fbm(p * 8, 3, 2)
        x, y, z = on_head(H, p)
        on = smooth(-.07, -.03, z) * smooth(1.165, 1.225, p[:, 1])
        up = smooth(.66, .96, p[:, 1])
        col = mix(rgb('#b98253'), rgb('#84502c'), up * .75 + .45 * (n - .5))
        col = mix(col, rgb('#6d3a1c'), smooth(.030, .012, np.abs(p[:, 0])) * smooth(.93, .98, p[:, 1]) * smooth(.45, .30, p[:, 2]) * .9)
        d = np.sqrt(((p[:, None, 1:] - spots[None, :, :2]) ** 2).sum(-1)) / spots[None, :, 2]
        dot = smooth(1.25, .85, d.min(1)) * (np.abs(p[:, 0]) > .03)
        col = mix(col, rgb('#fff6e6'), dot * .95)
        white = np.maximum(smooth(.10, .60, -c.n[:, 1] + .3 * (n - .5)) * smooth(.60, .72, p[:, 1]), smooth(-.47, -.52, p[:, 2]) * smooth(.74, .80, p[:, 1]))
        white = np.maximum(white * (1 - on), smooth(.35, .75, c.n[:, 2]) * smooth(.86, .96, p[:, 1]) * smooth(1.21, 1.10, p[:, 1]) * .7)
        col = mix(col, rgb('#f6ecdc'), white)
        col = mix(col, mix(rgb('#a9744a'), rgb('#7a4a2a'), n), leg(p) * .8)
        # The face: a dark bridge, pale rings round the eyes and a white chin.
        col = mix(col, rgb('#a87246'), on * .7)
        col = mix(col, rgb('#5f341b'), on * smooth(.022, .008, x) * smooth(.04, .10, z) * smooth(.0, .02, y) * .7)
        col = mix(col, rgb('#f3e2c8'), on * np.maximum(smooth(.032, .020, np.hypot(np.abs(z - .046), y - .014)) * smooth(.02, .04, x), smooth(-.012, -.030, y) * smooth(.02, .06, z)) * .9)
        # A mark like a new moon between the brows.
        g = on * smooth(.0135, .0110, np.hypot(x, y - .058)) * smooth(.0095, .0120, np.hypot(x, y - .063)) * smooth(-.01, .01, z)
        return mix(col, rgb('#b8ffe6'), g), g * .7
    pelt('fur', coat, ways, 260, 80, .55)
    @paint('earback', relief=lambda c, p: .0006 * fbm(p * 90, 3, 4))
    def earback(c):
        inner = smooth(.0, .5, c.n[:, 2] * .8 + c.n[:, 0] * .5)
        return mix(rgb('#8f5226'), rgb('#f0dcc6'), inner) * (.78 + .35 * fbm(c.p * 60, 3, 2))[:, None], .7, 0, 0
    paint('down', relief=hairs)(mane('#d9c4a6', '#fbf3e4', '#ffffff'))
    AIRY.update(down=.8, fur=.55)
    @paint('antler', relief=lambda c, p: .0016 * strands(c, p, 150, .05) + .0010 * fbm(p * 60, 3, 3))
    def antler(c):
        s = strands(c, c.p, 150, .05)
        h = smooth(1.43, 1.90, c.p[:, 1])
        col = mix(rgb('#5b3d25'), rgb('#c9a878'), smooth(.0, .5, h))
        col = mix(col, rgb('#8dffd6'), smooth(.55, 1., h))
        return col * (.66 + .55 * s)[:, None], .36, 0, smooth(.60, 1., h) * .55
    eye('eye', '#2a160c', '#120a06', (.90, .06, .42), .0, (1.4, 1.1), .95)
    c = Clay('body', (0, 0, -.72), (.26, 1.62, .86), .0042, faces=9500)
    H = Head(c, (0, 1.290, .580), .42, 1.18)
    egg = lambda p, r, b, k=.02, t=(0, 0, 0), kd='fur': c.add(Egg(p, r, t), b, kd, k)
    run = lambda pts, r, b, k=.010, kd='fur', flat=1., side=(0, 0, 1): c.add(Chain(pts, r, flat, side), b, kd, k)
    run([(0, .88, .30), (0, .855, .14), (0, .86, -.08), (0, .88, -.28), (0, .885, -.42)], (.120, .160, .150, .140, .105), ['chest', 'chest', 'root', 'root', 'root'], .04, flat=.80, side=(1, 0, 0))
    run([(0, .89, .22), (0, 1.00, .365), (0, 1.13, .470), (0, 1.262, .548)], (.142, .112, .088, .070), ['chest', 'neck', 'neck', 'head'], .035, flat=.86, side=(1, 0, 0))
    egg((.066, .84, .22), (.050, .140, .095), 'chest', .024, (.28, 0, 0))
    run([(.076, .93, .16), (.094, .74, .235), (.099, .62, .20)], (.044, .054, .036), ['chest', 'uFL', 'uFL'], .016)
    run([(.080, .82, .25), (.098, .57, .19)], (.046, .034), ['uFL', 'uFL', 'lFL'], .018)
    run([(.098, .60, .195), (.099, .48, .205), (.096, .385, .212)], (.035, .029, .021), ['uFL', 'lFL', 'lFL'], .010)
    egg((.096, .372, .214), (.0215, .030, .0235), 'lFL', .008)
    run([(.096, .36, .212), (.093, .25, .210), (.092, .15, .215)], (.0175, .0145, .0165), 'lFL', .006)
    egg((.066, .875, -.38), (.070, .125, .125), 'root', .026)
    run([(.074, .87, -.38), (.100, .75, -.315), (.104, .64, -.27)], (.094, .076, .040), ['root', 'uBL', 'uBL', 'lBL'], .018)
    run([(.076, .83, -.46), (.104, .70, -.43), (.104, .57, -.40)], (.054, .050, .022), ['root', 'uBL', 'lBL'], .014)
    run([(.104, .65, -.27), (.106, .56, -.355), (.100, .47, -.455), (.098, .42, -.50)], (.042, .038, .022, .021), ['uBL', 'lBL', 'lBL', 'lBL', 'pBL'], .012)
    run([(.099, .50, -.47), (.098, .425, -.522)], (.0095, .0135), ['lBL', 'pBL'], .007)
    run([(.098, .42, -.498), (.098, .28, -.485), (.097, .15, -.470)], (.0205, .0155, .0170), 'pBL', .007)
    cloven(c, .092, .235, .15, .215, 'pFL', .72)
    cloven(c, .097, -.450, .15, -.470, 'pBL', .72)
    # A narrow head with large eyes and larger ears.
    H.egg((0, .022, -.004), (.050, .046, .064), k=.02)
    H.run([(0, .020, .045), (0, .006, .110), (0, -.004, .165), (0, -.008, .190)], (.040, .030, .0235, .0205), k=.014)
    H.run([(.030, -.014, .010), (.022, -.028, .070), (.010, -.030, .140), (0, -.028, .172)], (.024, .018, .0140, .0125), ['head', 'jaw', 'jaw', 'jaw', 'jaw'], .012)
    H.egg((0, -.002, .200), (.0175, .0130, .0105), k=.006, kind='nose')
    H.cut((.0085, .001, .209), (.0036, .0042, .0060), k=.003, kind='lid')
    H.run([(.017, -.019, .130), (.011, -.020, .175), (0, -.018, .196)], (.0024, .0028, .0024), k=.002, kind='lid')
    H.run([(.024, .040, .026), (.040, .036, .044), (.046, .026, .062)], (.012, .011, .007), k=.010)
    H.cut((.0490, .0150, .046), (.0110, .0125, .0180), (0, .9, .1), .005)
    H.egg((.0390, .0145, .0440), (.0172,) * 3, k=0, kind='eye')
    H.run([(.034, .012, .066), (.049, .0265, .050), (.047, .022, .028)], (.0030, .0044, .0026), k=.003, kind='lid')
    H.run([(.034, .009, .066), (.049, .0025, .048), (.047, .010, .028)], (.0024, .0032, .0022), k=.003, kind='lid')
    n_ = unit(arr(.62, .10, .78))
    e = [H(.040, .046, -.020), H(.078, .068, -.036), H(.118, .092, -.044), H(.152, .114, -.040)]
    c.add(Chain(e, [.020, .032, .027, .0020], .30, n_), 'earL', 'earback', .010)
    c.cut(Chain([p + n_ * .011 for p in e], [.010, .021, .017, .0006], .36, n_), .004)
    # Buds where a stag has antlers.
    H.run([(.024, .060, -.008), (.028, .078, -.012)], (.013, .009), k=.006)
    rows = []
    # The tail, white as a flag underneath.
    run([(0, .94, -.47), (0, .90, -.525), (0, .83, -.560), (0, .77, -.570)], (.030, .034, .026, .004), ['root', 't0', 't1', 't2'], .012, flat=.7, side=(0, .3, 1))
    for i in range(26):
        t = q.random()
        b = arr(q.uniform(0, .022), .915 - .11 * t, -.505 - .045 * t)
        d = arr(b[0] * 8, -.25, -1)
        l = q.uniform(.035, .055)
        rows.append(([b, b + d * l * .4 + arr(0, -l * .4, 0), b + d * l * .45 + arr(0, -l, 0)], .0100, 't1' if t < .6 else 't2'))
    locks(c, rows, 'down', .004, .5)
    g = Clay('antlers', (0, 1.36, -.02), (.42, 2.08, .72), .0036, faces=2300, room=.55)
    g.lord = True
    beam = [H(.026, .066, -.010), H(.060, .160, -.070), H(.140, .260, -.130), H(.205, .370, -.110), H(.215, .480, -.030)]
    g.add(Chain(beam, [.0165, .0150, .0130, .0105, .0012], n=26), 'head', 'antler', .004)
    g.add(Egg(H(.027, .070, -.010), (.022, .012, .022)), 'head', 'antler', .004)
    for t, e, r in ((.10, [(.030, .030, .060), (.045, .085, .115)], .0115), (1.6, [(.030, .055, .055), (.030, .130, .090)], .0105), (2.6, [(.045, .045, -.020), (.105, .110, -.020)], .0095), (3.3, [(-.020, .060, -.050), (-.045, .130, -.070)], .0085)):
        a = np.array([np.interp(t, range(5), [p[j] for p in beam]) for j in range(3)])
        g.add(Chain([a, a + arr(*e[0]) * 1.1, a + arr(*e[1]) * 1.1], [r, r * .8, .0010], n=10), 'head', 'antler', .005)
    finish('deer', OUT, boned(J, UP), [c, g], look=lambda p: 1.8 if p[1] > 1.20 else 1)


# Moon Hare. --------------------------------------------------------------------------------------------------
def hare():
    J = dict(root=(0, .235, -.115), chest=(0, .215, .065), neck=(0, .255, .130), head=(0, .305, .178), jaw=(0, .285, .205), earL=(.022, .362, .152),
             uFL=(.040, .195, .110), lFL=(.050, .120, .078), pFL=(.046, .036, .098), uBL=(.058, .200, -.150), lBL=(.086, .140, -.030), pBL=(.080, .052, -.185), t0=(0, .225, -.235), t1=(0, .238, -.262), t2=(0, .252, -.285))
    leg = lambda p: smooth(.11, .07, p[:, 1])
    ways = lambda p: [((0, -.30, -1), 1 - leg(p)), ((0, -1, .2), leg(p))]
    def coat(c):
        p = c.p
        n = fbm(p * 18, 3, 2)
        x, y, z = on_head(H, p)
        on = smooth(-.06, -.03, z) * smooth(.255, .28, p[:, 1])
        col = mix(rgb('#dfe2ea'), rgb('#ffffff'), smooth(.30, .65, n))
        col = mix(col, rgb('#aeb9cf'), smooth(.24, .33, p[:, 1]) * (1 - on) * .55)
        col = mix(col, rgb('#f3c9c4'), on * smooth(.055, .075, z) * smooth(.016, .006, np.abs(y + .010)) * .5)
        # A full moon on the brow.
        g = on * smooth(.0105, .0080, np.hypot(x, y - .042)) * smooth(-.01, .01, z)
        return mix(col, rgb('#ffe9a8'), g), g * .8
    pelt('fur', coat, ways, 420, 130, .42)
    @paint('earback', relief=lambda c, p: .0004 * fbm(p * 150, 3, 4))
    def earback(c):
        inner = smooth(.1, .6, c.n[:, 2] * .8 + c.n[:, 0] * .5)
        col = mix(mix(rgb('#dfe2ea'), rgb('#5a6076'), smooth(.80, .97, c.t)), rgb('#f0b9b4'), inner * smooth(1., .8, c.t))
        return col * (.82 + .3 * fbm(c.p * 90, 3, 2))[:, None], .7, 0, 0
    paint('down', relief=hairs)(mane('#b9c0d0', '#f3f5fa', '#ffffff'))
    AIRY.update(down=.85, fur=.65)
    eye('eye', '#c22a3a', '#5a0a16', (.93, .10, .36), .30, (1., 1.), .955)
    paint('pinknose')(lambda c: (np.tile(rgb('#d98a88'), (len(c.p), 1)), .4, 0, 0))
    c = Clay('body', (0, 0, -.34), (.16, .60, .34), .0022, faces=4600)
    H = Head(c, (0, .322, .200), .16, 1.20)
    egg = lambda p, r, b, k=.010, t=(0, 0, 0), kd='fur': c.add(Egg(p, r, t), b, kd, k)
    run = lambda pts, r, b, k=.006, kd='fur', flat=1., side=(0, 0, 1): c.add(Chain(pts, r, flat, side), b, kd, k)
    # Crouched, with its back in an arch and its haunches folded.
    run([(0, .185, .110), (0, .185, .040), (0, .205, -.060), (0, .195, -.150), (0, .165, -.205)], (.062, .078, .092, .096, .070), ['chest', 'chest', 'root', 'root', 'root'], .02, flat=.86, side=(1, 0, 0))
    run([(0, .205, .100), (0, .262, .145), (0, .312, .180)], (.066, .054, .046), ['chest', 'neck', 'head'], .02)
    egg((.040, .180, .095), (.030, .052, .042), 'chest', .012)
    run([(.044, .185, .105), (.051, .120, .080)], (.028, .019), ['chest', 'uFL', 'lFL'], .008)
    run([(.051, .124, .080), (.049, .075, .092), (.046, .036, .098)], (.019, .0145, .0125), ['uFL', 'lFL', 'lFL', 'pFL'], .006)
    paw(c, .046, .102, .036, 'pFL', .42, nail='claw')
    egg((.066, .152, -.118), (.050, .086, .100), 'uBL', .012, (.35, 0, 0))
    run([(.066, .185, -.150), (.084, .140, -.040)], (.056, .034), ['root', 'uBL', 'lBL'], .014)
    run([(.086, .138, -.035), (.086, .095, -.110), (.080, .052, -.182)], (.030, .025, .015), ['uBL', 'lBL', 'lBL', 'pBL'], .008)
    run([(.080, .046, -.186), (.081, .024, -.130), (.082, .019, -.070)], (.0155, .0170, .0185), 'pBL', .008)
    paw(c, .082, -.080, .030, 'pBL', .52, nail='claw')
    H.egg((0, .010, -.004), (.039, .038, .043), k=.012)
    H.egg((.020, -.008, .022), (.022, .024, .028), k=.010)
    H.run([(0, .006, .026), (0, -.003, .052), (0, -.006, .070)], (.032, .0250, .0180), k=.012)
    H.egg((.0135, -.010, .060), (.0150, .0135, .0165), k=.006)
    H.run([(.020, -.018, .012), (.012, -.026, .050), (0, -.024, .070)], (.017, .0125, .0095), ['head', 'jaw', 'jaw', 'jaw'], .008)
    H.egg((0, .0010, .0835), (.0064, .0044, .0044), k=.002, kind='pinknose')
    H.run([(0, -.003, .0850), (0, -.012, .0820), (.0080, -.0175, .0770)], (.0012, .0012, .0008), k=.001, kind='lid')
    H.cut((.0350, .0150, .0270), (.0070, .0080, .0105), (0, .9, 0), .003)
    H.egg((.0280, .0145, .0265), (.0112,) * 3, k=0, kind='eye')
    H.run([(.0270, .013, .0410), (.0362, .0225, .0290), (.0350, .0170, .0140)], (.0017, .0025, .0014), k=.002, kind='lid')
    H.run([(.0270, .011, .0410), (.0364, .0062, .0280), (.0350, .0110, .0140)], (.0014, .0019, .0012), k=.002, kind='lid')
    n_ = unit(arr(.55, .12, .82))
    e = [H(.015, .042, -.018), H(.024, .092, -.034), H(.037, .150, -.052), H(.048, .200, -.062)]
    c.add(Chain(e, [.0120, .0195, .0190, .0020], .32, n_), 'earL', 'earback', .006)
    c.cut(Chain([p + n_ * .0072 for p in e], [.0050, .0125, .0118, .0005], .36, n_), .002)
    q, rows = random.Random(3), []
    for i in range(90):
        t, a = q.random() * .8, q.uniform(0, 2.3)
        o = arr(0, .185, .08) * (1 - t) + arr(0, .295, .165) * t
        d = unit(arr(math.sin(a), -.2, math.cos(a)))
        b = land(c, o, d, .15)
        l = q.uniform(.020, .032)
        rows.append(([b - d * .005, b + d * l * .30 + arr(0, -l * .45, -l * .3), b + d * l * .20 + arr(0, -l * .95, -l * .6)], q.uniform(.0050, .0068), 'neck' if t > .45 else 'chest'))
    for i in range(110):
        a, z = q.uniform(.9, 3.0), q.uniform(-.22, .06)
        d = arr(math.sin(a), -math.cos(a), 0)
        b = land(c, (0, .19, z), d, .15)
        l = q.uniform(.020, .030)
        rows.append(([b - d * .004, b + d * l * .15 + arr(0, -l * .2, -l * .55), b + d * l * .10 + arr(0, -l * .45, -l * 1.05)], q.uniform(.0046, .0062), 'chest' if z > .0 else 'root'))
    # A tail like a ball of snow.
    egg((0, .232, -.258), (.026, .028, .028), 't1', .006)
    for i in range(46):
        a, u = q.uniform(0, math.pi), q.uniform(-.8, 1)
        d = unit(arr(math.sin(a), u, -abs(math.cos(a)) - .1))
        b = arr(0, .232, -.258) + d * .020
        rows.append(([b, b + d * .016, b + d * .026 + arr(0, -.004, 0)], .0062, 't1'))
    locks(c, rows, 'down', .0022, .55)
    finish('hare', OUT, boned(J, UP), [c], look=lambda p: 1.7 if p[1] > .30 else 1)


# Bamboo Panda. -----------------------------------------------------------------------------------------------
def panda():
    J = dict(root=(0, .74, -.36), chest=(0, .76, .20), neck=(0, .80, .46), head=(0, .84, .66), jaw=(0, .77, .72), earL=(.150, 1.02, .62),
             uFL=(.210, .66, .32), lFL=(.245, .39, .24), pFL=(.235, .115, .30), uBL=(.190, .64, -.50), lBL=(.235, .39, -.36), pBL=(.230, .115, -.53), t0=(0, .74, -.72), t1=(0, .72, -.77), t2=(0, .68, -.80))
    limb = lambda p: smooth(.52, .36, p[:, 1])
    ways = lambda p: [((0, -.55, -1), 1 - limb(p)), ((0, -1, -.1), limb(p))]
    def coat(c):
        p = c.p
        n = fbm(p * 8, 3, 2)
        x, y, z = on_head(H, p)
        on = smooth(-.12, -.06, z)
        w = p + .05 * (fbm(p * 5, 3, 9) - .5)[:, None]
        # Black runs over the shoulders like a shawl and down all four legs.
        shawl = smooth(.09, .14, w[:, 2] - .10 * smooth(.6, 1.0, w[:, 1])) * smooth(.47, .42, w[:, 2] + .06 * smooth(.7, 1., w[:, 1]))
        hind = smooth(.50, .43, w[:, 1] + .10 * smooth(-.30, -.50, w[:, 2])) * (w[:, 2] < .1)
        fore = smooth(.60, .52, w[:, 1]) * (w[:, 2] > .0)
        black = np.clip(np.maximum.reduce([shawl, hind, fore]), 0, 1) * (1 - on)
        patch = on * smooth(1.10, .88, np.hypot((x - .078 - .25 * (.040 - y)) / .040, (y - .028) / .052)) * smooth(.03, .06, z)
        col = mix(rgb('#d6cbb8'), rgb('#fbf7ee'), smooth(.28, .62, n))
        col = mix(col, rgb('#b39f82'), smooth(.52, .36, p[:, 1]) * .5)
        return mix(col, mix(rgb('#0c0c0f'), rgb('#26252b'), n), np.maximum(black, patch) * .97)
    pelt('fur', coat, ways, 210, 54, 1.0)
    def tuft(c):
        """Locks take the colour of the fur they grow from."""
        s = strands(c, c.p, 220, .02)
        col = coat(c) * (.70 + .52 * s)[:, None]
        return mix(col, col * .45, smooth(.0, -.4, c.bent) * .6), .62, 0, 0
    paint('tuft', relief=hairs)(tuft)
    paint('ear', relief=hairs)(mane('#08080a', '#1b1a1f', '#38363e'))
    AIRY.update(tuft=.75, ear=.6, fur=.55)
    eye('eye', '#3a2012', '#140b07', (.42, .02, .90), .0, (1.2, 1.2), .955)
    c = Clay('body', (0, 0, -.98), (.50, 1.24, 1.14), .0056, faces=8200)
    H = Head(c, (0, .845, .74), .20, 1.12)
    egg = lambda p, r, b, k=.04, t=(0, 0, 0), kd='fur': c.add(Egg(p, r, t), b, kd, k)
    run = lambda pts, r, b, k=.02, kd='fur', flat=1., side=(0, 0, 1): c.add(Chain(pts, r, flat, side), b, kd, k)
    # A barrel on four short pillars.
    run([(0, .72, .40), (0, .70, .16), (0, .68, -.14), (0, .68, -.40), (0, .69, -.56)], (.270, .325, .350, .330, .235), ['chest', 'chest', 'root', 'root', 'root'], .06, flat=.90, side=(1, 0, 0))
    egg((0, .93, .22), (.15, .14, .24), 'chest', .09)
    run([(0, .78, .32), (0, .82, .52), (0, .84, .68)], (.280, .235, .190), ['chest', 'neck', 'head'], .05)
    egg((.165, .66, .30), (.120, .235, .175), 'chest', .05, (.15, 0, 0))
    run([(.180, .74, .28), (.235, .52, .30), (.245, .39, .25)], (.125, .130, .105), ['chest', 'uFL', 'uFL', 'lFL'], .035)
    run([(.245, .41, .25), (.245, .27, .28), (.235, .115, .30)], (.108, .098, .088), ['uFL', 'lFL', 'lFL', 'pFL'], .025)
    egg((.150, .66, -.52), (.150, .240, .220), 'root', .05)
    run([(.175, .64, -.50), (.225, .48, -.41), (.236, .39, -.37)], (.160, .140, .112), ['root', 'uBL', 'uBL', 'lBL'], .04)
    run([(.236, .41, -.37), (.238, .26, -.46), (.230, .115, -.53)], (.114, .100, .086), ['uBL', 'lBL', 'lBL', 'pBL'], .025)
    for x0, z0, b in ((.235, .325, 'pFL'), (.230, -.485, 'pBL')):
        egg((x0, .060, z0), (.092, .062, .110), b, .03)
        for i, x in enumerate((-.060, -.030, .0, .030, .060)):
            l = (.075, .092, .096, .090, .070)[i]
            run([(x0 + x, .048, z0 + .055), (x0 + x * 1.08, .040, z0 + .075 + l * .4)], (.030, .026), b, .010)
            run([(x0 + x * 1.08, .042, z0 + .080 + l * .4), (x0 + x * 1.10, .036, z0 + .092 + l * .7), (x0 + x * 1.10, .008, z0 + .100 + l * .95)], (.0100, .0085, .0010), b, .002, 'claw')
        c.cut(Egg((x0, -.12, z0), (.4, .122, .4)), .004)
    # A round head with full cheeks and a short muzzle.
    H.egg((0, .030, -.030), (.158, .140, .140), k=.04)
    H.egg((.092, -.040, .010), (.074, .080, .090), k=.04)
    H.run([(0, .030, .080), (0, -.002, .150), (0, -.018, .196)], (.082, .062, .050), k=.03)
    H.run([(.080, -.070, .020), (.046, -.090, .110), (0, -.086, .170)], (.056, .042, .034), ['head', 'jaw', 'jaw', 'jaw'], .025)
    H.egg((0, .010, .236), (.032, .021, .020), k=.008, kind='nose')
    H.cut((.014, .006, .254), (.0060, .0060, .010), k=.004, kind='lid')
    H.run([(0, -.008, .240), (0, -.036, .232), (.028, -.052, .206), (.052, -.052, .160)], (.0042, .0042, .0046, .0030), k=.003, kind='lid')
    H.cut((.082, .036, .112), (.017, .015, .022), (0, .5, .3), .008)
    H.egg((.0755, .0350, .1000), (.0185,) * 3, k=0, kind='eye')
    H.run([(.058, .034, .122), (.078, .051, .116), (.098, .044, .092)], (.0040, .0056, .0030), k=.004, kind='lid')
    H.run([(.058, .030, .122), (.078, .0205, .114), (.098, .036, .092)], (.0034, .0044, .0026), k=.004, kind='lid')
    n_ = unit(arr(.25, .10, .95))
    e = [H(.105, .110, -.045), H(.134, .152, -.050), H(.146, .176, -.050)]
    c.add(Chain(e, [.050, .058, .040], .48, n_), 'earL', 'ear', .012)
    c.cut(Chain([p + n_ * .030 for p in e], [.026, .034, .020], .5, n_), .010)
    # Long loose fur everywhere.
    q, rows = random.Random(4), []
    for i in range(330):
        a, z = q.uniform(.25, 3.05), q.uniform(-.66, .52)
        d = arr(math.sin(a), -math.cos(a), 0)
        b = land(c, (0, .72, z), d, .5)
        l = q.uniform(.060, .100)
        rows.append(([b - d * .016, b + d * l * .08 + arr(0, -l * .35, -l * .50), b + d * l * .02 + arr(0, -l * .75, -l * .95)], q.uniform(.016, .023), 'neck' if z > .45 else 'chest' if z > .02 else 'root'))
    for i in range(70):
        a = q.uniform(.4, 2.7)
        t = q.random()
        d = arr(math.sin(a), math.cos(a), -.1)
        b = land(c, tuple(H(0, .0, -.06 + .05 * t)), unit(d), .4)
        l = q.uniform(.050, .080)
        rows.append(([b - d * .012, b + d * l * .30 + arr(0, -l * .1, -l * .5), b + d * l * .30 + arr(0, -l * .4, -l * .95)], q.uniform(.012, .017), 'head'))
    for A, B, bone, n, r in (((.245, .42, .26), (.237, .13, .30), 'lFL', 44, .3), ((.238, .42, -.38), (.232, .13, -.52), 'lBL', 44, .3)):
        A, B = arr(*A), arr(*B)
        for i in range(n):
            t, a = q.random(), q.uniform(0, TAU)
            d = arr(math.cos(a), 0, math.sin(a))
            b = land(c, A + (B - A) * t, d, r)
            l = q.uniform(.045, .075)
            rows.append(([b - d * .010, b + d * l * .22 + arr(0, -l * .5, 0), b + d * l * .15 + arr(0, -l * 1.0, 0)], q.uniform(.012, .016), bone))
    egg((0, .72, -.775), (.050, .060, .040), 't1', .03)
    locks(c, rows, 'tuft', .005, .5)
    finish('panda', OUT, boned(J, UP), [c], look=lambda p: 1.5 if p[2] > .70 and p[1] > .60 else 1)


# Water Buffalo. ----------------------------------------------------------------------------------------------
def buffalo():
    J = dict(root=(0, 1.14, -.50), chest=(0, 1.16, .26), neck=(0, 1.16, .66), head=(0, 1.16, .98), jaw=(0, 1.08, 1.06), earL=(.190, 1.21, .96),
             uFL=(.200, 1.00, .48), lFL=(.235, .66, .39), pFL=(.225, .20, .44), uBL=(.180, 1.02, -.76), lBL=(.225, .72, -.61), pBL=(.220, .44, -.90), t0=(0, 1.18, -1.04), t1=(0, .90, -1.13), t2=(0, .60, -1.13))
    def creased(c, p):
        fold = noise(p * arr(9, 34, 9) + 2.4 * fbm(p * 5, 2, 5)[:, None], 7)
        neck = smooth(.42, .62, p[:, 2]) * smooth(1.0, .84, p[:, 2])
        return .0032 * fbm(p * 24, 3, 2) + .0020 * fold + .0062 * neck * np.sin(p[:, 2] * 62 + 2.5 * fbm(p * 4, 2, 3)) + .0010 * noise(p * arr(90, 200, 60), 6)
    @paint('hide', relief=creased)
    def hide(c):
        p = c.p
        n, m = fbm(p * 5, 4, 1), fbm(p * 38, 3, 6)
        x, y, z = on_head(H, p)
        col = mix(rgb('#34343a'), rgb('#5f5c5e'), smooth(.30, .70, n))
        col = mix(col, rgb('#8b8482'), smooth(.08, .5, c.bent) * .55)
        col = mix(col, rgb('#1b1b1f'), smooth(.0, -.4, c.bent) * .8)
        # Pale crescents under the throat, and mud up to the knees and over the flanks.
        neck = smooth(.02, .008, np.abs(p[:, 2] - .78 + .35 * (1.0 - p[:, 1]))) * smooth(1.10, 1.0, p[:, 1])
        col = mix(col, rgb('#b8b0a6'), neck * .6)
        mud = np.maximum(smooth(.62, .30, p[:, 1] + .30 * (n - .5)), smooth(.56, .70, fbm(p * 2.4, 3, 14)) * smooth(1.20, .95, p[:, 1]) * .7) * (z < .02)
        col = mix(col, mix(rgb('#5a452f'), rgb('#96785a'), m), mud * .8)
        col = mix(col, rgb('#2a2628'), smooth(.26, .33, z) * smooth(.95, 1.02, p[:, 2]) * .7)
        return col * (.74 + .5 * m)[:, None], np.where(z > .30, .34, .56) + .2 * mud, 0, 0
    paint('crescent', relief=lambda c, p: horn_relief(c, p) + .0014 * np.sin(c.t * 150) * smooth(.75, .3, c.t))(horny('#5b5046', '#37302c', '#141113'))
    paint('hair', relief=hairs)(mane('#17161a', '#3f3a3c', '#7d706a'))
    AIRY.update(hair=.65)
    eye('eye', '#3a1f12', '#140b07', (.90, .10, .42), .0, (1.5, 1.), .95)
    c = Clay('body', (0, 0, -1.26), (.52, 1.62, 1.56), .0070, faces=9500)
    H = Head(c, (0, 1.17, 1.06), .52, 1.16, 'hide')
    egg = lambda p, r, b, k=.04, t=(0, 0, 0), kd='hide': c.add(Egg(p, r, t), b, kd, k)
    run = lambda pts, r, b, k=.02, kd='hide', flat=1., side=(0, 0, 1): c.add(Chain(pts, r, flat, side), b, kd, k)
    run([(0, 1.05, .54), (0, 1.00, .22), (0, .97, -.16), (0, 1.00, -.54), (0, 1.05, -.88)], (.300, .375, .395, .365, .240), ['chest', 'chest', 'root', 'root', 'root'], .06, flat=.86, side=(1, 0, 0))
    egg((0, 1.33, .30), (.105, .105, .30), 'chest', .09)
    egg((.105, 1.27, -.66), (.090, .080, .14), 'root', .07)
    egg((0, 1.31, -.30), (.050, .060, .50), 'root', .07)
    run([(0, 1.08, .44), (0, 1.12, .74), (0, 1.16, 1.00)], (.300, .230, .170), ['chest', 'neck', 'head'], .05, flat=.76, side=(1, 0, 0))
    run([(0, .84, .52), (0, .92, .76), (0, 1.02, .96)], (.080, .060, .040), ['chest', 'neck', 'head'], .05, flat=.45, side=(1, 0, 0))
    egg((.170, .98, .44), (.105, .280, .200), 'chest', .05, (.22, 0, 0))
    run([(.180, 1.10, .34), (.230, .84, .45), (.236, .68, .40)], (.105, .118, .078), ['chest', 'uFL', 'uFL'], .03)
    run([(.190, .96, .52), (.234, .66, .40)], (.090, .066), ['uFL', 'uFL', 'lFL'], .03)
    run([(.235, .70, .39), (.236, .54, .405), (.230, .43, .42)], (.080, .066, .054), ['uFL', 'lFL', 'lFL'], .02)
    egg((.230, .415, .43), (.058, .070, .062), 'lFL', .02)
    run([(.230, .40, .42), (.227, .29, .43), (.225, .20, .44)], (.048, .043, .047), 'lFL', .014)
    egg((.150, 1.02, -.78), (.135, .270, .250), 'root', .05, (-.15, 0, 0))
    run([(.170, 1.00, -.76), (.220, .82, -.66), (.226, .72, -.61)], (.190, .150, .090), ['root', 'uBL', 'uBL', 'lBL'], .035)
    run([(.180, .94, -.92), (.222, .74, -.86), (.224, .58, -.80)], (.100, .090, .044), ['root', 'uBL', 'lBL'], .025)
    run([(.225, .73, -.61), (.226, .60, -.72), (.220, .44, -.90)], (.090, .076, .052), ['uBL', 'lBL', 'lBL', 'pBL'], .025)
    run([(.222, .54, -.86), (.220, .45, -.945)], (.024, .032), ['lBL', 'pBL'], .016)
    run([(.220, .44, -.895), (.220, .30, -.865), (.220, .20, -.840)], (.052, .044, .047), 'pBL', .014)
    cloven(c, .225, .470, .20, .44, 'pFL', 1.62, 'hide')
    cloven(c, .220, -.810, .20, -.84, 'pBL', 1.55, 'hide')
    # A long heavy head carried low, with a wide wet muzzle.
    H.egg((0, .040, -.010), (.128, .115, .135), k=.04)
    H.run([(0, .050, .080), (0, .020, .210), (0, .000, .320), (0, -.008, .370)], (.104, .084, .070, .066), k=.03)
    H.run([(.076, -.040, .010), (.058, -.074, .130), (.030, -.076, .270), (0, -.066, .345)], (.062, .050, .040, .038), ['head', 'jaw', 'jaw', 'jaw', 'jaw'], .025)
    H.egg((0, -.002, .385), (.082, .056, .040), k=.02)
    H.cut((.042, .010, .418), (.017, .013, .022), (0, .4, .4), .008, 'lid')
    H.run([(.020, .012, .420), (.044, .030, .408), (.064, .012, .396)], (.007, .010, .006), k=.008)
    H.run([(.070, -.044, .250), (.056, -.046, .340), (0, -.046, .402)], (.0050, .0062, .0056), k=.004, kind='lid')
    H.run([(.050, .108, .040), (.096, .090, .075), (.116, .060, .110)], (.028, .030, .016), k=.02)
    H.cut((.112, .046, .092), (.020, .019, .030), (0, .9, .1), .010)
    H.egg((.0950, .0445, .0880), (.0260,) * 3, k=0, kind='eye')
    H.run([(.090, .040, .122), (.116, .062, .096), (.114, .054, .060)], (.0060, .0090, .0050), k=.006, kind='lid')
    H.run([(.090, .034, .122), (.117, .0220, .092), (.114, .034, .060)], (.0052, .0070, .0046), k=.006, kind='lid')
    # Horns that sweep out, back and in again: a crescent as wide as a cart.
    e = [H(.110, .020, -.055), H(.180, .000, -.070), H(.240, -.024, -.072), H(.280, -.050, -.060)]
    n_ = unit(arr(.15, .25, .95))
    run([tuple(p) for p in e], (.030, .054, .046, .004), 'earL', .012, 'hide', .30, n_)
    c.cut(Chain([p + n_ * .016 for p in e], [.014, .034, .028, .001], .36, n_), .006)
    g = Clay('horns', (0, 1.05, .10), (.92, 1.72, 1.30), .0064, faces=1500, room=.8)
    g.add(Chain([H(.060, .120, -.010), H(.180, .140, -.060), H(.360, .130, -.170), H(.500, .150, -.330), H(.520, .200, -.500), H(.420, .240, -.640)], [.056, .058, .052, .042, .027, .002], .72, (0, 1, .5), n=40, ridges=(26, .05)), 'head', 'crescent', .006)
    q, rows = random.Random(2), []
    for i in range(26):
        x = q.uniform(0, .07)
        a = H(x, .140, .010 + q.uniform(-.03, .03))
        rows.append(([a - arr(0, .02, 0), a + arr(x * .3, .010, .050), a + arr(x * .5, -.055, .095)], q.uniform(.012, .016), 'head'))
    for i in range(60):
        z = .90 - abs(q.gauss(0, .34))
        b = land(c, (q.uniform(0, .02), 1.05, z), (0, 1, 0), .6)
        l = q.uniform(.035, .060)
        rows.append(([b - arr(0, .012, 0), b + arr(q.uniform(-.02, .03), l * .5, -l * .5), b + arr(q.uniform(-.02, .04), l * .45, -l * 1.2)], .0120, 'neck' if z > .56 else 'chest' if z > 0 else 'root'))
    run([(0, 1.18, -1.00), (0, 1.06, -1.095), (0, .90, -1.125), (0, .74, -1.130), (0, .58, -1.125)], (.048, .032, .024, .021, .018), ['root', 't0', 't1', 't1', 't2'], .02)
    for i in range(18):
        a = q.uniform(0, math.pi)
        d = arr(math.sin(a), 0, math.cos(a)) * .016
        rows.append(([arr(0, .62, -1.126) + d, arr(0, .50, -1.128) + d * 2.4, arr(0, .36 + q.uniform(-.03, .04), -1.12) + d * 1.6], .0140, 't2'))
    locks(c, rows, 'hair', .004, .6)
    finish('buffalo', OUT, boned(J, UP), [c, g], look=lambda p: 1.5 if p[2] > .98 and p[1] > .7 else 1)


ALL = dict(deer=deer, hare=hare, panda=panda, buffalo=buffalo)
if __name__ == '__main__':
    ALL[WHO]()
