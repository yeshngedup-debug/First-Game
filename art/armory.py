"""Sculpts the weapons of those who walk the path: eight kinds, three designs of each, and what some of them ride upon.

    blender -b --factory-startup --python art/armory.py -- src/assets/armory.glb [names...]

sword, sabre, spear, twin, fan, flute, bow, fist, each with 1, 2 or 3 behind it; fanshut1..3; arrow, moonboat and nimbus.
Each stands upright: z runs towards its tip, its flat side faces y, and the hand closes a little above zero. A single edge, and the
knuckles of a fist, are on the side of -x. Metres. Names after the file make only those, for a quick look. DRAFT=1 paints a small, grainy picture.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from forge import K, bar, bead, blade, bob, both, course, curls, double, dragon, eased, plume, scales, shard, sheet, single, slat, tuft, turned, wrap  # noqa: E402
from kit import DRAFT, finish_set, paint, shape  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT, ONLY = ARGS[0], ARGS[1:]
SIZE = 1024 if DRAFT else 2048
bpy.ops.wm.read_factory_settings(use_empty=True)
V, PI, TAU = Vector, math.pi, math.tau


def lerp(a, b, t):
    return a + (b - a) * t


def table(rows, t):
    for (a, x), (b, y) in zip(rows, rows[1:]):
        if t <= b:
            return lerp(x, y, (t - a) / (b - a)) if t > a else x
    return rows[-1][1]


def grip(z0, z1, r, cord, base='leather', flat=.86, every=.0135, thick=.0024):
    bar(base, [(0, 0, lerp(z0, z1, i / 4)) for i in range(5)], [r * k for k in (.92, 1.0, 1.06, 1.0, .94)], 10, flat)
    wrap(cord, z0 + .004, z1 - .004, r * 1.06, thick, every, flat)


def ring(kind, c, r, thick, n=16, sides=6, flat=1.0, face='y'):
    """A hoop round `c`; it faces along y, or lies flat if `face` is z."""
    pts = [V(c) + (V((math.cos(a), 0, math.sin(a))) if face == 'y' else V((math.cos(a), math.sin(a), 0))) * r for a in (i * TAU / n for i in range(n + 1))]
    bar(kind, pts, [thick] * (n + 1), sides, flat, V((0, 1, 0)) if face == 'y' else V((0, 0, 1)))


def gem(colour, c, r, long=1.0, cap='gold'):
    for q in (1, -1):
        p = (c[0], q * c[1], c[2])
        bead(cap, p, r * 1.30, (1, .45, long), 2)
        bead(f'lit {colour}', (p[0], p[1] + q * r * .42, p[2]), r * .92, (1, .55, long), 2)


def groove_light(colour, z0, z1, w, y, n=1):
    for q in (1, -1):
        slat(f'lit {colour}', (0, q * y, (z0 + z1) / 2), (w, .0016, z1 - z0), top=(.45, 1), w=.0004)


# Swords -----------------------------------------------------------------------
def straight(top, w, taper=.78, root=.135, tip=.115, n=8, open_=1.0, wave=0.0):
    """Rows of a straight blade from its root to the point."""
    rows = []
    for i in range(n + 1):
        t = i / n
        z = lerp(root, top - tip, t)
        k = lerp(1, taper, t)
        rows.append((0, z, 0, w * k * (1 + wave * math.sin(t * n * PI * .5)), lerp(1, .82, t), open_ if t < .92 else 0))
    for t, k in ((.30, .94), (.58, .74), (.82, .42), (1.0, .0)):
        rows.append((0, top - tip + tip * t, 0, w * taper * k, lerp(.80, .10, t), 0))
    return rows


def sword1():
    """Drifting Cloud: a plain, noble blade; a guard of rolling clouds in pale gold, white jade in the grip."""
    double(straight(1.115, .0315), .0082, .15)
    groove_light('#a8fff0', .185, .86, .0036, .0050)
    for q in (1, -1):
        curls('palegold', [(.0125 + .0030 * math.sin(i * .9), q * .0074, .200 + i * .0135) for i in range(17)], .0010, .0052, 4)
        curls('palegold', [(-.0125 - .0030 * math.sin(i * .9), q * .0074, .200 + i * .0135) for i in range(17)], .0010, .0052, 4)
    slat('palegold', (0, 0, .141), (.066, .0230, .024), w=.0030, top=(.94, .86))
    # Clouds roll outwards and curl in upon themselves.
    both('palegold', [(0, 0, .118), (.026, 0, .110), (.052, 0, .114), (.074, 0, .130), (.080, 0, .152), (.068, 0, .166), (.054, 0, .160), (.053, 0, .148), (.062, 0, .144)], [.0135, .0140, .0130, .0112, .0090, .0070, .0052, .0036, .0010], 9, .84)
    both('palegold', [(.016, 0, .104), (.036, 0, .092), (.054, 0, .094), (.062, 0, .106), (.055, 0, .113), (.048, 0, .108)], [.0090, .0088, .0074, .0054, .0036, .0008], 8, .86)
    both('palegold', [(.030, 0, .124), (.040, 0, .140), (.036, 0, .156), (.026, 0, .154), (.026, 0, .146)], [.0070, .0062, .0046, .0030, .0006], 7, .84)
    gem('#7dffe0', (0, .0125, .117), .0125, cap='palegold')
    grip(-.078, .092, .0152, 'cordwhite', 'whitejade')
    turned('palegold', [(.090, .0150), (.092, .0178), (.100, .0178), (.103, .0140)], 12)
    turned('palegold', [(-.076, .0150), (-.079, .0180), (-.086, .0180), (-.092, .0150), (-.104, .0215), (-.118, .0215), (-.130, .0140), (-.136, .0040)], 12)
    gem('#7dffe0', (0, .0185, -.111), .0070, cap='palegold')


def sword2():
    """Winter's Mirror: ice grown into a blade. The guard is a burst of crystals, the steel is pale as frost."""
    rows = []
    for x, z, a, w, k, g in straight(1.115, .0335, .74, n=12, open_=.8):
        rows.append((x, z, a, w, k * 1.05, g))
    double(rows, .0088, .20, ('frostedge', 'frost', 'ice', 'frost', 'frostedge'))
    groove_light('#bfeaff', .175, .92, .0050, .0060)
    # Facets of ice stand along the root of the blade.
    for q in (1, -1):
        for i, (z, l, lean) in enumerate(((.150, .100, .30), (.190, .080, .42), (.232, .060, .52), (.268, .042, .62))):
            shard('ice', (q * (.026 - .002 * i), 0, z), (q * (.026 - .002 * i + l * math.sin(lean)), 0, z + l * math.cos(lean)), .0088 - .0012 * i, .62)
        for i, (a, l, r) in enumerate(((.10, .112, .0128), (.52, .092, .0118), (-.30, .082, .0104), (.98, .066, .0098), (-.72, .052, .0084))):
            shard('ice' if i % 2 == 0 else 'frost', (q * .012, 0, .116), (q * (.012 + l * math.cos(a)), 0, .116 + l * math.sin(a)), r, .66)
        for y in (1, -1):
            shard('ice', (q * .010, y * .008, .112), (q * .046, y * .026, .140), .0078, .8)
    bead('silver', (0, 0, .116), .0225, (1, .84, 1.05))
    gem('#d8f4ff', (0, .0150, .117), .0118, 1.25, 'silver')
    grip(-.080, .092, .0148, 'cordblue', 'silver')
    turned('silver', [(.088, .0148), (.090, .0176), (.098, .0176), (.101, .0140)], 12)
    turned('silver', [(-.078, .0148), (-.081, .0176), (-.089, .0176), (-.093, .0130)], 12)
    shard('ice', (0, 0, -.088), (0, 0, -.158), .0150, .85)
    for i in range(5):
        a = i * TAU / 5
        shard('frost', (0, 0, -.092), (math.cos(a) * .024, math.sin(a) * .020, -.126), .0066, .9)


def sword3():
    """Ninefold Sun: a golden blade whose edges burn like flame, rising from a disc of rays."""
    rows = []
    for i in range(29):
        t = i / 28
        z = lerp(.140, 1.02, t)
        rows.append((0, z, 0, lerp(.0350, .0262, t) * (1 + .115 * math.sin(t * 9 * PI)), lerp(1, .84, t), 1 if t < .93 else 0))
    rows += [(0, 1.050, 0, .0220, .72, 0), (0, 1.080, 0, .0135, .5, 0), (0, 1.118, 0, 0, .05, 0)]
    double(rows, .0088, .17, ('goldedge', 'goldsteel', 'groove', 'goldsteel', 'goldedge'))
    groove_light('#ffc24a', .200, .95, .0044, .0054)
    for q in (1, -1):
        for y in (1, -1):
            bar('redgold', [(q * .0125, y * .0080, .170), (q * .0150, y * .0084, .230), (q * .0115, y * .0080, .290), (q * .0145, y * .0076, .350), (q * .0105, y * .0072, .420)], [.0022, .0019, .0016, .0012, .0003], 4, .6)
    # The sun: a disc, and long and short rays about it.
    for y in (1, -1):
        bead('gold', (0, y * .004, .122), .0330, (1, .34, 1), 3)
        ring('redgold', (0, y * .0125, .122), .0250, .0026, 24)
        ring('gold', (0, y * .0140, .122), .0165, .0020, 20)
    gem('#ffb02e', (0, .0130, .122), .0118)
    for i in range(16):
        a = i * TAU / 16 + PI / 16
        if abs(math.cos(a)) < .22:
            continue
        l = .050 if i % 2 else .036
        d = V((math.cos(a), 0, math.sin(a)))
        s = V((-d.z, 0, d.x)) * .006 * (1 if i % 4 < 2 else -1)
        c = V((0, 0, .122))
        bar('gold' if i % 2 else 'redgold', [c + d * .026, c + d * (.026 + l * .5) + s, c + d * (.026 + l)], [.0076, .0056, .0004], 6, .55)
    slat('gold', (0, 0, .158), (.060, .0215, .018), w=.0028, top=(.90, .84))
    grip(-.080, .086, .0154, 'cordred', 'lacquerred')
    turned('gold', [(.082, .0150), (.084, .0184), (.092, .0184), (.095, .0150)], 12)
    turned('gold', [(-.078, .0154), (-.081, .0186), (-.088, .0186), (-.093, .0150), (-.100, .0120)], 12)
    for i in range(8):
        a = i * TAU / 8
        bar('gold', [(math.cos(a) * .006, math.sin(a) * .006, -.094), (math.cos(a) * .0200, math.sin(a) * .0200, -.112), (math.cos(a) * .0110, math.sin(a) * .0110, -.136), (0, 0, -.146)], [.0070, .0066, .0050, .0010], 6)
    bead('lit #ffb02e', (0, 0, -.116), .0130)


# Great sabres, for two hands ----------------------------------------------------
def hilt2(cord, base, cap):
    """A long grip for two hands."""
    grip(-.300, .084, .0165, cord, base, .88, .0165, .0028)
    for z in (-.302, -.110, .088):
        turned(cap, [(z - .008, .0160), (z - .006, .0196), (z + .006, .0196), (z + .008, .0160)], 12, flat=.9)


def sabre1():
    """Moon Cleaver: a slab of dark steel with a bright edge, five rings along its back, red silk at the pommel."""
    bend = lambda t: (.075 * t ** 2.2 - .012 * math.sin(PI * t), .125 + 1.055 * t)
    rows = []
    for t, x, z, a in course(bend, 14):
        if t > .93:
            continue
        rows.append((x, z, a, table([(0, .032), (.25, .036), (.7, .048), (1, .054)], t), table([(0, .036), (.25, .050), (.6, .074), (.86, .094), (1, .090)], t), lerp(1, .70, t)))
    # The end is cut off slantwise, hollow towards the back.
    x, z, a = rows[-1][:3]
    rows += [(x + .010, z + .040, a + .05, .040, .082, .60), (x + .018, z + .088, a + .10, .008, .064, .48), (x + .010, z + .130, a + .10, -.018, .042, .30), (x - .004, z + .168, a + .10, -.0239, .024, .05)]
    single(rows, .0125, ('blacksteel', 'blacksteel', 'edge'), 'blacksteel')
    # A dragon cloud inlaid in gold follows the back; rings hang through it.
    for q in (1, -1):
        path = []
        for t, x, z, a in course(bend, 22, .06, .84):
            off = .004 + .010 * math.sin(t * 34)
            path.append((x + math.cos(a) * off, q * .0128, z - math.sin(a) * off))
        curls('gold', path, .0020, .0125, 4, .7)
    for t, x, z, a in course(bend, 5, .26, .82)[:5]:
        s = table([(0, .032), (.25, .036), (.7, .048), (1, .054)], t)
        c = (x + math.cos(a) * (s + .008), 0, z - math.sin(a) * (s + .008))
        ring('gold', c, .0215, .0046, 16, 7)
        bead('bronze', (c[0] - math.cos(a) * .020, 0, c[2] + math.sin(a) * .020), .0085, (1, 2.0, 1), 1)
    slat('bronze', (-.002, 0, .136), (.086, .0310, .044), w=.0040, top=(.94, .86))
    for q in (1, -1):
        slat('gold', (-.002, q * .0150, .136), (.064, .0040, .024), w=.0012)
    # The guard: a thick disc like a drum, with a rim of studs.
    turned('bronze', [(.096, .030), (.098, .056), (.102, .060), (.110, .060), (.114, .056), (.116, .030)], 24)
    for i in range(12):
        a = i * TAU / 12
        bead('gold', (math.cos(a) * .058, math.sin(a) * .058, .106), .0062, (1, 1, 1), 1)
    hilt2('cordred', 'leather', 'bronze')
    ring('bronze', (0, 0, -.342), .0290, .0074, 20, 8)
    for x, seed in ((-.007, 3), (.008, 5)):
        bar('silkred', [(x, 0, -.366), (x * 2, .002, -.420), (x * 3.4, -.004, -.500), (x * 3.0, .003, -.590), (x * 4.6, 0, -.660)], [.0060, .0120, .0150, .0160, .0040], 6, .22)


def sabre2():
    """Ghost Gate: a jagged thing of black iron, split by violet light, held in the jaws of a horned mask."""
    bend = lambda t: (.090 * t ** 1.8, .150 + 1.030 * t)
    rows = []
    n = 26
    for i, (t, x, z, a) in enumerate(course(bend, n)):
        if t > .90:
            continue
        # The back is broken into fangs, the edge has three deep bays.
        fang = .026 * ((i % 4) / 3) if i > 3 else 0
        rows.append((x, z, a, .032 + .018 * t + fang * (.8 + t * .7), table([(0, .042), (.3, .062), (.7, .088), (1, .096)], t) * (1 - .16 * max(0, math.sin(t * 19)) ** 3), lerp(1, .68, t)))
    x, z, a = rows[-1][:3]
    rows += [(x + .020, z + .052, a + .08, .056, .066, .55), (x + .048, z + .108, a + .14, .026, .034, .38), (x + .078, z + .168, a + .2, .001, .001, .05)]
    single(rows, .0125, ('iron', 'blacksteel', 'violetedge'), 'iron')
    # Cracks that glow.
    for y in (1, -1):
        for t0, t1, off, amp in ((.04, .84, -.004, .012), (.30, .52, -.034, .016), (.58, .80, -.042, .014)):
            path = [(x + math.cos(a) * (off + amp * math.sin(i * 2.4)), y * .0112, z - math.sin(a) * (off + amp * math.sin(i * 2.4))) for i, (t, x, z, a) in enumerate(course(bend, 13, t0, t1))]
            bar('lit #a45cff', path, [.0005] + [.0030, .0024, .0034] * 4 + [.0004], 4, .6)
    # The mask: brow, eye holes that burn, and tusks about the root of the blade.
    slat('iron', (0, 0, .140), (.078, .0340, .060), w=.0070, top=(.84, .80))
    for q in (1, -1):
        for y in (1, -1):
            bead('lit #c58cff', (q * .0180, y * .0166, .150), .0078, (1.5, .5, .7), 1)
            bar('iron', [(q * .004, y * .0180, .152), (q * .020, y * .0205, .166), (q * .040, y * .0170, .172)], [.0046, .0056, .0020], 6)
            bar('bone', [(q * .014, y * .0160, .118), (q * .018, y * .0210, .098), (q * .012, y * .0190, .078)], [.0056, .0046, .0004], 6)
        bar('iron', [(q * .030, 0, .120), (q * .066, 0, .112), (q * .100, 0, .132), (q * .112, 0, .172), (q * .098, 0, .206)], [.0170, .0160, .0125, .0080, .0005], 8, .8)
        bar('iron', [(q * .030, 0, .110), (q * .058, 0, .086), (q * .066, 0, .056)], [.0110, .0080, .0004], 7, .8)
    turned('iron', [(.086, .0190), (.090, .0260), (.104, .0290), (.112, .0220)], 12)
    hilt2('cordblack', 'lacquerblack', 'iron')
    bar('iron', [(0, 0, -.306), (.004, 0, -.330), (.020, 0, -.352), (.046, 0, -.352)], [.0175, .0165, .0115, .0005], 8)
    bar('iron', [(0, 0, -.306), (-.004, 0, -.330), (-.020, 0, -.346), (-.038, 0, -.340)], [.0170, .0150, .0095, .0005], 8)
    gem('#a45cff', (0, .0150, -.326), .0072, cap='iron')


def sabre3():
    """Golden Dragon: the crescent of its blade is breathed out by a dragon, and flames run along the back."""
    bend = lambda t: (.150 * t ** 1.9 - .030 * math.sin(PI * t), .210 + .960 * t)
    rows = []
    for t, x, z, a in course(bend, 16):
        rows.append((x, z, a, table([(0, .016), (.3, .028), (.75, .038), (.92, .024), (1, .0005)], t), table([(0, .022), (.3, .060), (.7, .108), (.9, .078), (1, .0005)], t), lerp(1, .5, t) * (1 if t < .97 else .1)))
    single(rows, .0115, ('goldsteel', 'steel', 'edge'), 'gold')
    for t, x, z, a in course(bend, 9, .20, .86):
        s = table([(0, .016), (.3, .028), (.75, .038), (.92, .024), (1, .0005)], t)
        p = V((x + math.cos(a) * (s - .004), 0, z - math.sin(a) * (s - .004)))
        d, e = V((math.sin(a), 0, math.cos(a))), V((math.cos(a), 0, -math.sin(a)))
        bar('gold', [p, p + e * .020 + d * .022, p + e * .028 + d * .056, p + e * .050 + d * .080], [.0125, .0120, .0072, .0004], 6, .5)
    for q in (1, -1):
        path = []
        for t, x, z, a in course(bend, 20, .12, .90):
            off = -.004 + .007 * math.sin(t * 30)
            path.append((x + math.cos(a) * off, q * .0104, z - math.sin(a) * off))
        curls('gold', path, .0015, .0090, 4, .7)
    dragon(.150, 1.32, 'gold', 'silkred', 'lit #ff6a3a', 'bone')
    turned('gold', [(.070, .0180), (.074, .0270), (.084, .0290), (.092, .0240), (.104, .0240)], 14)
    ring('redgold', (0, 0, .079), .0285, .0034, 20, face='z')
    hilt2('cordgold', 'lacquerred', 'gold')
    turned('gold', [(-.306, .0180), (-.314, .0240), (-.330, .0255), (-.346, .0210), (-.356, .0090)], 12)
    gem('#ff6a3a', (0, .0215, -.330), .0090)
    tuft('silkred', -.350, [(0, .0090), (.018, .0160), (.070, .0190), (.125, .0180), (.165, .0090)], 14, .0046, 11)


# Spears ------------------------------------------------------------------------
def shaft(kind, rings, r=.0135, top=1.150, foot='silver', cord='cordwhite', low=-.80):
    zs = [lerp(low, top, i / 16) for i in range(17)]
    bar(kind, [(0, 0, z) for z in zs], [r + .0010 * max(0, z) for z in zs], 10)
    turned(foot, [(low + .020, r * 1.06), (low + .016, r * 1.34), (low - .030, r * 1.34), (low - .036, r), (low - .110, .0008)], 10)
    for z in rings:
        turned(foot, [(z - .011, r * 1.05), (z - .010, r * 1.30), (z - .003, r * 1.30), (z, r * 1.14), (z + .003, r * 1.30), (z + .010, r * 1.30), (z + .011, r * 1.05)], 12)
    wrap(cord, -.150, .180, r * 1.12, .0024, .0165)


def leaf(z0, long, w, t=.0090, kinds=('edge', 'steel', 'groove', 'steel', 'edge'), swell=.30, groove=.16, open_=1.0):
    rows = []
    for k, s in ((0, .30), (.08, .55), (swell * .6, .90), (swell, 1.0), (.45, .93), (.62, .74), (.78, .50), (.90, .26), (1, 0)):
        rows.append((0, z0 + long * k, 0, w * s, lerp(1, .30, k) if k < 1 else .02, open_ if k < .6 else 0))
    double(rows, t, groove, kinds)


def spear1():
    """Dragon's Tongue: a long leaf of bright steel on navy lacquer, two hooks, and a mane of blue horsehair."""
    shaft('navy', (-.34, .34, .66, .94))
    curls('silver', [(math.cos(i * .9) * .0152, math.sin(i * .9) * .0152, .36 + i * .0122) for i in range(24)], .0013, .0045, 4, .8)
    turned('silver', [(1.120, .0150), (1.124, .0215), (1.142, .0230), (1.150, .0180), (1.190, .0165), (1.196, .0220), (1.214, .0220), (1.222, .0130)], 12)
    leaf(1.214, .540, .0500, .0105)
    groove_light('#6fd0ff', 1.266, 1.520, .0062, .0074)
    both('silver', [(.012, 0, 1.206), (.044, 0, 1.204), (.074, 0, 1.228), (.084, 0, 1.274), (.068, 0, 1.326)], [.0115, .0125, .0115, .0082, .0004], 7, .5)
    both('silver', [(.012, 0, 1.196), (.034, 0, 1.180), (.052, 0, 1.180), (.058, 0, 1.194), (.048, 0, 1.200)], [.0074, .0070, .0056, .0036, .0006], 6, .6)
    gem('#6fd0ff', (0, .0165, 1.205), .0080, cap='silver')
    tuft('silkblue', 1.128, [(0, .0190), (.022, .0340), (.080, .0410), (.150, .0370), (.205, .0190)], 24, .0060, 8)


def spear2():
    """Crescent Halberd: a spearhead with a moon on either side of it, red lacquer and gold."""
    shaft('lacquerred', (-.34, .34, .62, .90), .0145, foot='gold', cord='cordblack')
    turned('gold', [(1.110, .0160), (1.114, .0240), (1.136, .0250), (1.146, .0190), (1.200, .0180), (1.206, .0240), (1.226, .0240), (1.234, .0140)], 14)
    leaf(1.226, .480, .0430, .0105)
    groove_light('#ffca5a', 1.280, 1.490, .0060, .0074)
    # The moons: each a thin sickle, its edge outwards, held by two arms.
    for q in (1, -1):
        rows = []
        for i in range(17):
            t = i / 16
            a = lerp(-1.42, 1.42, t)
            r, w = .128, .0400 * math.sin(PI * (.04 + .92 * t)) ** .8
            c = V((q * (.024 + r * math.cos(a) - .010), 0, 1.300 + r * 1.22 * math.sin(a)))
            n = V((math.cos(a), 0, math.sin(a)))
            rows.append((c, n, w))
        for y in (1, -1):
            sheet('steel', [[tuple(c - n * w * .6 + V((0, y * .0030, 0))), tuple(c + n * w * .3 + V((0, y * .0036, 0)))] for c, n, w in rows], -y * .0034)
            sheet('edge', [[tuple(c + n * w * .3 + V((0, y * .0030, 0))), tuple(c + n * w * .95 + V((0, y * .0004, 0)))] for c, n, w in rows], -y * .0006)
        for z, e in ((1.252, 1.262), (1.350, 1.342)):
            bar('gold', [(q * .010, 0, z), (q * .055, 0, (z + e) / 2 + .004), (q * .112, 0, e)], [.0085, .0066, .0050], 7, .7)
        bar('gold', [(q * .020, 0, 1.216), (q * .044, 0, 1.206), (q * .056, 0, 1.220), (q * .046, 0, 1.230)], [.0078, .0066, .0046, .0006], 6, .7)
    gem('#ffca5a', (0, .0180, 1.216), .0090)
    tuft('silkred', 1.112, [(0, .0200), (.022, .0350), (.075, .0420), (.140, .0370), (.185, .0180)], 24, .0062, 9)


def spear3():
    """Azure Dragon: a serpent of jade and gold winds up the shaft and breathes out a blade of light."""
    shaft('blackjade', (-.36, .30), .0140, 1.10, foot='gold', cord='cordteal')
    fn = lambda t: (math.cos(t * 17 + 1.0) * (.0245 + .0050 * t), math.sin(t * 17 + 1.0) * (.0245 + .0050 * t), .30 + .78 * t)
    scales('jade', fn, 96, .0150, 'gold')
    for t, s in ((.42, 1), (.74, -1)):
        p = V(fn(t))
        o = V((p.x, p.y, 0)).normalized()
        for k in (-1, 0, 1):
            bar('gold', [p + o * .004, p + o * .022 + V((0, 0, .012 + k * .010)), p + o * .024 + V((0, 0, .026 + k * .018))], [.0052, .0036, .0003], 5)
    dragon(1.165, 1.40, 'jade', 'gold', 'lit #ffe07a', 'gold')
    leaf(1.180, .580, .0480, .0105, ('azure', 'azuresteel', 'groove', 'azuresteel', 'azure'), .34)
    groove_light('#5ff0ff', 1.270, 1.560, .0076, .0072)
    both('azure', [(.012, 0, 1.280), (.056, 0, 1.320), (.068, 0, 1.390), (.048, 0, 1.462)], [.0070, .0098, .0066, .0003], 6, .36)
    tuft('silkteal', 1.098, [(0, .0200), (.020, .0300), (.070, .0350), (.130, .0310), (.175, .0150)], 18, .0054, 10)


# Twin swords -------------------------------------------------------------------
def hilt1(cord, base, cap, z0=-.082, z1=.076, r=.0142):
    grip(z0, z1, r, cord, base)
    turned(cap, [(z1 - .002, r), (z1, r * 1.2), (z1 + .008, r * 1.2), (z1 + .011, r * .95)], 12)
    turned(cap, [(z0 + .002, r), (z0, r * 1.2), (z0 - .008, r * 1.2), (z0 - .013, r)], 12)


def twin1():
    """Plum Swallows: slender and quick, a plum blossom for a guard and a swallow's tail at the point of balance."""
    double(straight(.850, .0225, .80, .110, .090), .0066, .17, ('edge', 'rosesteel', 'groove', 'rosesteel', 'edge'))
    groove_light('#ff9fb4', .150, .620, .0028, .0042)
    for q in (1, -1):
        curls('rosegold', [(.0085 * (1 if i % 2 else -1) * .3 + .0085, q * .0058, .142 + i * .013) for i in range(13)], .0008, .0042, 4)
    for y in (1, -1):
        for i in range(5):
            a = PI / 2 + i * TAU / 5
            bead('petal', (math.cos(a) * .0225, y * .0060, .096 + math.sin(a) * .0225), .0170, (1, .34, 1), 2)
            bar('rosegold', [(math.cos(a) * .006, y * .0125, .096 + math.sin(a) * .006), (math.cos(a) * .020, y * .0130, .096 + math.sin(a) * .020)], [.0009, .0007], 4)
            bead('gold', (math.cos(a) * .0205, y * .0132, .096 + math.sin(a) * .0205), .0021, (1, 1, 1), 1)
    gem('#ff7a98', (0, .0100, .096), .0064, cap='rosegold')
    both('rosegold', [(.020, 0, .090), (.046, 0, .086), (.066, 0, .100), (.076, 0, .126)], [.0075, .0066, .0046, .0004], 7, .6)
    both('rosegold', [(.024, 0, .100), (.044, 0, .106), (.056, 0, .126)], [.0056, .0042, .0004], 6, .6)
    hilt1('cordpink', 'whitejade', 'rosegold')
    turned('rosegold', [(-.094, .0130), (-.102, .0170), (-.114, .0160), (-.122, .0060)], 10)
    bob(-.120, 0, 'cordpink', 'petal', 'rosegold', 'silkpink', .090)


def twin2():
    """Butterfly Dance: broad, short, curved blades, each half of a wing, with a bow of brass before the knuckles."""
    bend = lambda t: (-.020 * math.sin(PI * t) + .046 * t ** 2, .098 + .560 * t)
    rows = []
    for t, x, z, a in course(bend, 14):
        rows.append((x, z, a, table([(0, .018), (.35, .026), (.72, .022), (.9, .010), (1, .0004)], t), table([(0, .022), (.4, .040), (.72, .056), (.88, .040), (1, .0004)], t), lerp(1, .5, t) if t < 1 else .05))
    single(rows, .0078, ('violetsteel', 'steel', 'edge'), 'violetsteel')
    # Veins of a wing, and eyes of light set in it.
    for y in (1, -1):
        for off, t0, t1 in ((.010, .06, .84), (-.010, .10, .90), (-.026, .30, .84)):
            path = [(x + math.cos(a) * (off * (1 + .3 * t)), y * .0070, z - math.sin(a) * off) for t, x, z, a in course(bend, 9, t0, t1)]
            bar('gold', path, [.0014] * 9 + [.0003], 4, .6)
        for t, off, r in ((.70, -.022, .0088), (.50, -.012, .0062), (.32, -.006, .0046)):
            (_, x, z, a), = course(bend, 1, t, t + .01)[:1]
            c = (x + math.cos(a) * off, y * .0066, z - math.sin(a) * off)
            bead('gold', c, r * 1.35, (1, .24, 1.15), 2)
            bead('lit #c9a0ff', (c[0], c[1] + y * .0014, c[2]), r, (1, .24, 1.15), 2)
    # Antennae of the butterfly make the guard, one of them bent down to shield the hand.
    bar('gold', [(-.010, 0, .092), (-.036, 0, .100), (-.058, 0, .084), (-.064, 0, .040), (-.060, 0, -.020), (-.046, 0, -.070), (-.018, 0, -.092)], [.0080, .0082, .0076, .0070, .0070, .0066, .0056], 8, .8)
    bar('gold', [(.010, 0, .092), (.034, 0, .098), (.054, 0, .118), (.050, 0, .138), (.036, 0, .138), (.036, 0, .128)], [.0078, .0070, .0054, .0040, .0026, .0006], 7, .8)
    bead('gold', (0, 0, .092), .0190, (1.05, .74, .8), 2)
    gem('#c9a0ff', (0, .0118, .092), .0072)
    hilt1('cordviolet', 'lacquerblack', 'gold')
    turned('gold', [(-.094, .0130), (-.102, .0165), (-.112, .0150), (-.118, .0050)], 10)


def twin3():
    """Crimson Cranes: curved like a wing, clear red as glass, with the feathers of a crane for a guard."""
    bend = lambda t: (.085 * t ** 2, .108 + .730 * t)
    rows = []
    for t, x, z, a in course(bend, 16):
        rows.append((x, z, a, table([(0, .012), (.4, .013), (.85, .010), (1, .0003)], t), table([(0, .016), (.4, .019), (.8, .020), (.93, .012), (1, .0003)], t), lerp(1, .55, t) if t < 1 else .05))
    single(rows, .0072, ('bloodglass', 'bloodglass', 'blooddge'), 'gold')
    for y in (1, -1):
        path = [(x + math.cos(a) * .003, y * .0064, z - math.sin(a) * .003) for t, x, z, a in course(bend, 12, .04, .86)]
        bar('lit #ff5a5a', path, [.0016] * 12 + [.0002], 4, .6)
    for i, (a, l, w) in enumerate(((.24, .118, .0130), (.62, .104, .0125), (1.02, .086, .0115), (1.45, .066, .0100))):
        for q in (1, -1):
            plume('snow' if i % 2 == 0 else 'crimson', (q * .008, -.0010 * (i + 1), .090), (q * math.cos(a - .2) , 0, math.sin(a - .2)), l * .82, w, -.018 * q, .0020 * (i + 1), 'gold')
    bead('gold', (0, 0, .092), .0175, (1.05, .8, .95), 2)
    gem('#ff4a4a', (0, .0120, .092), .0078)
    hilt1('cordwhite', 'lacquerred', 'gold')
    bar('gold', [(0, 0, -.092), (-.002, 0, -.108), (.010, 0, -.126), (.030, 0, -.128)], [.0135, .0115, .0075, .0004], 8)
    bar('snow', [(0, 0, -.096), (.004, .008, -.112), (.018, .012, -.132)], [.0070, .0056, .0004], 6, .5)


# Fans --------------------------------------------------------------------------
PIN = -.030


def open_fan(ribs, spread, r0, r1, leaf_, hem, rib, guard, point, fold=.0030):
    """Ribs with steel points and a pleated leaf between them. Returns how to lay something on the leaf."""
    step = 2 * spread / (ribs - 1)

    def lay(a, r, off=0.0):
        t = (a + spread) / step
        return (math.sin(a) * r, -fold * (1 - 4 * abs(t - math.floor(t) - .5)) + off, PIN + math.cos(a) * r)
    n = (ribs - 1) * 2
    edge = lambda a: r1 - .016 * (0 if round((a + spread) / step * 2) % 2 == 0 else 1)
    sheet(leaf_, [[lay(-spread + 2 * spread * i / n, lerp(r0, edge(-spread + 2 * spread * i / n), k), -.0007) for i in range(n + 1)] for k in (0, .34, .67, 1)], .0014)
    for f, w in ((1, .0030), (0, .0018)):
        sheet(hem, [[lay(-spread + 2 * spread * i / n, (edge(-spread + 2 * spread * i / n) if f else r0) + q * w, -.0013) for i in range(n + 1)] for q in (-1, 1)], .0026)
    for i in range(ribs):
        a, last = -spread + step * i, i in (0, ribs - 1)
        y = (i - (ribs - 1) / 2) * .0010
        slat(guard if last else rib, (0, y, PIN - .012 + (r1 + .010) / 2), (.0165 if last else .0092, .0034 if last else .0012, r1 + .010), a, (0, 0, PIN), top=(.60, 1))
        # The points reach out past the leaf.
        d, s = V((math.sin(a), 0, math.cos(a))), V((math.cos(a), 0, -math.sin(a)))
        c = V((0, y, PIN))
        l = .046 if last else .034
        for k in (1, -1):
            sheet(point, [[tuple(c + d * (r1 - .012) - s * .0052), tuple(c + d * (r1 - .012) + V((0, k * .0022, 0))), tuple(c + d * (r1 - .012) + s * .0052)], [tuple(c + d * (r1 + .008) - s * .0074), tuple(c + d * (r1 + .008) + V((0, k * .0026, 0))), tuple(c + d * (r1 + .008) + s * .0074)], [tuple(c + d * (r1 + l) - s * .0003), tuple(c + d * (r1 + l) + V((0, k * .0003, 0))), tuple(c + d * (r1 + l) + s * .0003)]], -k * .0004)
    bar(hem, [(0, -.014, PIN), (0, .014, PIN)], [.0050, .0050], 10, 1, V((1, 0, 0)))
    return lay


def fan1():
    """Phoenix: vermilion silk on gilded steel, a bird of fire spread across it."""
    lay = open_fan(15, 1.28, .110, .318, 'leafred', 'gold', 'goldsteel', 'gold', 'edge')
    for side in (-1, 1):
        off = side * .0030
        at = lambda a, r: V(lay(a, r, off))
        # Body and neck in the middle, seven long plumes to either side, each ending in an eye.
        bar('sun', [at(0, .130), at(.02, .170), at(-.03, .206), at(.05, .236), at(.10, .240)], [.0035, .0100, .0075, .0042, .0008], 6, .3)
        bar('lit #ffe28a', [at(.050, .2365), at(.052, .2385)], [.0024, .0024], 5, .5)
        for q in (1, -1):
            for i, (a, r) in enumerate(((.34, .286), (.58, .272), (.80, .262), (1.02, .246), (1.16, .206))):
                path = [at(q * .04, .150), at(q * a * .45, .150 + (r - .150) * .62), at(q * a * .82, .150 + (r - .150) * .94), at(q * a, r)]
                bar('sun', path, [.0030, .0052, .0036, .0010], 5, .3)
                c = at(q * a, r - .004)
                bead('sun', c, .0100, (1, .16, 1), 2)
                bead('scarlet', c + V((0, side * .0010, 0)), .0064, (1, .16, 1), 2)
                bead('lit #ffd05a', c + V((0, side * .0018, 0)), .0034, (1, .22, 1), 1)
    bob(PIN - .010, 0, 'cordred', 'amber', 'gold', 'silkred')


def fan2():
    """Peacock: black iron ribs, a leaf of night, and the eyes of a peacock along its rim."""
    lay = open_fan(13, 1.22, .100, .290, 'leafnight', 'silver', 'iron', 'iron', 'violetedge', .0034)
    step = 2 * 1.22 / 12
    for i in range(12):
        a = -1.22 + step * (i + .5)
        d = V((math.sin(a), 0, math.cos(a)))
        for y in (-1, 1):
            base = V((0, y * (.0050 + .0006 * (i % 2)), PIN)) + d * .150
            plume('peacock', base, d, .196, .0215, 0, y * .0009, 'gold', ('gold', 'azure'))
            bead('lit #58f0d8', base + d * .149 + V((0, y * .0040, 0)), .0050, (1, .24, 1.15), 1)
    bob(PIN - .010, 0, 'cordteal', 'jade', 'silver', 'silkteal')


def fan3():
    """Sun Crow: no silk at all but three rows of feathers, white, gold and flame, fixed to a golden sun."""
    for row, (n, spread, r, long, wide, kind, y) in enumerate(((13, 1.30, .070, .290, .0290, 'flamefeather', 0), (12, 1.18, .060, .215, .0250, 'goldfeather', .0040), (11, 1.04, .048, .140, .0205, 'snow', .0076))):
        for i in range(n):
            a = -spread + 2 * spread * i / (n - 1)
            d = V((math.sin(a), 0, math.cos(a)))
            for s in (1, -1):
                if row == 0 and s < 0:
                    continue
                plume(kind, V((0, s * (y + .0009 * (i % 2)), PIN)) + d * r, d, long, wide, .012 * math.sin(a), .0011, 'gold' if row < 2 else None, ('scarlet', 'sun') if row == 0 else None)
    for i in range(13):
        a = -1.30 + 2.60 * i / 12
        slat('goldsteel', (0, (i - 6) * .0009, PIN + .060), (.0090, .0012, .150), a, (0, 0, PIN), top=(.6, 1))
    for y in (1, -1):
        bead('gold', (0, y * .0060, PIN + .052), .0300, (1.25, .32, .9), 3)
        ring('redgold', (0, y * .0150, PIN + .052), .0175, .0022, 20)
    gem('#ffa52e', (0, .0135, PIN + .052), .0112)
    bar('gold', [(0, -.016, PIN), (0, .016, PIN)], [.0056, .0056], 10, 1, V((1, 0, 0)))
    bob(PIN - .010, 0, 'cordgold', 'amber', 'gold', 'silkred')


def shut_fan(leaf_, rib, guard, point, cap, cord, silk, jade):
    top = PIN + .318
    for y in (-.0115, .0115):
        slat(guard, (0, y, PIN - .012 + .167), (.0170, .0038, .334), top=(.72, 1), w=.0010)
        bar(point, [(0, y, top - .004), (0, y * .9, top + .016), (0, y * .5, top + .040)], [.0064, .0058, .0003], 5, .5)
        for z in (PIN + .100, top - .012):
            slat(cap, (0, y * 1.03, z), (.0176, .0044, .007))
    slat(rib, (0, 0, PIN + .055), (.0115, .0190, .130), top=(.9, 1))
    for i in range(9):
        slat(leaf_ if i % 2 else cap, (0, (i - 4) * .0023, PIN + .212), (.0158 if i % 2 else .0146, .0019, .206 if i % 2 else .200), w=.0004)
    bar(cap, [(0, -.0150, PIN), (0, .0150, PIN)], [.0050, .0050], 10, 1, V((1, 0, 0)))
    bob(PIN - .010, 0, cord, jade, cap, silk)


# Flutes ------------------------------------------------------------------------
# The mouth hole is near the tip: held across the lips, the tip points to the player's left.
LOW, HIGH = -.250, .420


def holes(kind, rim=None):
    for z in (.300, *(.150 - i * .036 for i in range(6))):
        bead(kind, (0, -.0150, z), .0058 if z == .300 else .0044, (1, .30, 1.35), 1)
        if rim:
            ring(rim, (0, -.0146, z), .0066 if z == .300 else .0052, .0010, 12, 4)


def flute1():
    """Moonlit Jade: one piece of white and green jade, bound with silver."""
    bar('palejade', [(0, 0, lerp(LOW, HIGH, i / 10)) for i in range(11)], [.0148, .0150, .0150, .0151, .0152, .0152, .0152, .0151, .0150, .0150, .0148], 14)
    for z in (LOW + .012, -.110, .205, .345, HIGH - .012):
        turned('silver', [(z - .010, .0152), (z - .009, .0170), (z - .005, .0170), (z - .003, .0160), (z + .003, .0160), (z + .005, .0170), (z + .009, .0170), (z + .010, .0152)], 16)
    holes('dark', 'silver')
    curls('silver', [(math.cos(1.2 + .5 * math.sin(i * .5)) * .0153, math.sin(1.2 + .5 * math.sin(i * .5)) * .0153, .222 + i * .0105) for i in range(12)], .0009, .0045, 4, .8)
    ring('silver', (0, 0, LOW - .012), .0090, .0020, 12)
    bob(LOW - .020, 0, 'cordwhite', 'palejade', 'silver', 'silkwhite', .110)


def flute2():
    """Purple Bamboo: a stalk with its joints, gilded at the ends, with light behind every hole."""
    pts, rad = [], []
    joints = (LOW + .070, -.030, .222, .372)
    for i in range(45):
        z = lerp(LOW, HIGH, i / 44)
        pts.append((.0016 * math.sin(z * 9), .0012 * math.sin(z * 7 + 1), z))
        rad.append(.0150 + sum(.0036 * math.exp(-((z - j) / .006) ** 2) for j in joints))
    bar('bamboo', pts, rad, 12)
    for j in joints:
        turned('gold', [(j - .004, .0186), (j - .003, .0198), (j + .001, .0198), (j + .002, .0186)], 14)
    for z in (LOW + .006, HIGH - .006):
        turned('gold', [(z - .012, .0150), (z - .010, .0178), (z + .010, .0178), (z + .012, .0150)], 14)
    holes('lit #c58cff', 'gold')
    # A twig with leaves was left on.
    bar('bamboo', [(.012, 0, .222), (.030, 0, .244), (.040, 0, .276)], [.0040, .0030, .0010], 6)
    for a, l in ((.3, .070), (.9, .062), (-.2, .056)):
        plume('leafgreen', (.036, 0, .262), (math.sin(a), 0, math.cos(a)), l, .0070, .008, .0008)
    bob(LOW - .008, 0, 'cordviolet', 'jade', 'gold', 'silkviolet', .110)


def flute3():
    """Frozen Dragon: clear ice with a silver serpent wound about it, its head beside the player's lips."""
    bar('ice', [(0, 0, lerp(LOW, HIGH, i / 10)) for i in range(11)], [.0142] * 11, 8)
    fn = lambda t: (math.cos(t * 21) * .0195, math.sin(t * 21) * .0195, lerp(LOW + .01, .280, t))
    scales('silver', fn, 80, .0056, 'frost', 6)
    for i in range(6):
        a = i * TAU / 6
        shard('frost' if i % 2 else 'ice', (math.cos(a) * .008, math.sin(a) * .008, .336), (math.cos(a) * .034, math.sin(a) * .034, .400 - .016 * (i % 2)), .0082, .8)
    turned('silver', [(.302, .0144), (.304, .0166), (.318, .0166), (.320, .0144)], 14)
    holes('lit #bfeaff')
    shard('ice', (0, 0, LOW + .01), (0, 0, LOW - .060), .0150, .9)
    for i in range(4):
        a = i * TAU / 4 + .4
        shard('frost', (0, 0, LOW + .008), (math.cos(a) * .022, math.sin(a) * .022, LOW - .026), .0062, .9)
    bob(LOW - .050, 0, 'cordblue', 'ice', 'silver', 'silkwhite', .100)


# Bows --------------------------------------------------------------------------
# Held in the left hand, the arrow flies towards -x and the string hangs at +x, from one nock to the other: x .150, z .640 and back.
NOCK = (.150, .640)


def limbs(path, rad, kind, flat=1.7, sides=8):
    """One limb, and the same below."""
    path, rad = eased(path), eased(rad)
    for q in (1, -1):
        bar(kind, [(x, 0, q * z) for x, z in path], rad, sides, flat)


def rest(kind, cord):
    bar(kind, [(.004, 0, -.100), (-.006, 0, -.050), (-.004, 0, 0), (-.006, 0, .050), (.004, 0, .100)], [.0135, .0165, .0150, .0165, .0135], 10, 1.1)
    wrap(cord, -.044, .044, .0172, .0024, .0125)


def bow1():
    """Falcon: horn and dark wood bound with sinew and copper, feathers at the tips."""
    path = [(.004, .090), (-.012, .170), (-.010, .270), (.024, .390), (.084, .500), (.136, .580), (.148, .640), (.120, .690), (.090, .706)]
    limbs(path, [.0125, .0140, .0135, .0120, .0100, .0084, .0076, .0066, .0030], 'horn')
    limbs([(x - .0085, z) for x, z in path[1:7]], [.0060, .0096, .0092, .0082, .0070, .0030], 'wood', 1.6)
    rest('leather', 'cordwhite')
    for q in (1, -1):
        for x, z, r in ((.002, .100, .0165), (-.0145, .225, .0175), (.050, .448, .0150), (.139, .590, .0118)):
            turned('copper', [(q * (z - .007), r * .82), (q * (z - .006), r), (q * (z + .006), r), (q * (z + .007), r * .82)], 12, (x, 0), 1.35)
        gem('#4fe0c0', (-.012, .0190, q * .100), .0065, cap='copper')
        for a, l, k in ((.30, .100, 'hawk'), (.75, .082, 'tealfeather'), (-.10, .076, 'hawk')):
            plume(k, (.140, .002 * a, q * .606), (math.sin(a) * .9 + .2, 0, -q * math.cos(a)), l, .0100, .010, .0010, 'bone')


def bow2():
    """Crescent Moon: silver bent like the young moon, with stars along it that shine."""
    path = [(.004, .080), (-.022, .170), (-.022, .290), (.010, .420), (.070, .540), (.140, .632), (.186, .690)]
    limbs(path, [.0130, .0165, .0175, .0160, .0125, .0080, .0006], 'silver', 1.25)
    for q in (1, -1):
        # The dark of the moon behind the bright.
        bar('indigo', [(x + .017, 0, q * z) for x, z in path[1:6]], [.0040, .0092, .0098, .0076, .0010], 7, 1.1)
        for i, (x, z) in enumerate(((-.030, .150), (-.034, .230), (-.027, .310), (-.006, .390), (.026, .465), (.066, .535))):
            for y in (1, -1):
                bead('lit #cfe0ff', (x + .010, y * (.0190 - .0012 * i), q * z), .0060 - .0005 * i, (1, .5, 1), 1)
        # Clouds at the root.
        bar('silver', [(.000, 0, q * .096), (-.030, 0, q * .104), (-.044, 0, q * .126), (-.032, 0, q * .140), (-.024, 0, q * .130)], [.0100, .0090, .0066, .0040, .0006], 7)
        ring('silver', (.150, 0, q * .640), .0100, .0024, 12)
        bob(q * .640 - (.010 if q > 0 else .010), .160, 'cordblue', 'ice', 'silver', 'silkwhite', .060)
    rest('navy', 'cordwhite')
    gem('#cfe0ff', (-.010, .0195, 0), .0080, cap='silver')


def bow3():
    """Vermilion Bird: its limbs are two wings of gold, and a heart of fire sits above the grip."""
    path = [(.004, .086), (-.020, .160), (-.026, .260), (-.002, .380), (.056, .500), (.120, .590), (.150, .650), (.140, .715)]
    limbs(path, [.0135, .0160, .0150, .0130, .0108, .0088, .0070, .0006], 'gold', 1.3)
    for q in (1, -1):
        for i in range(9):
            t = i / 8
            x, z = table([(0, -.024), (.3, -.026), (.6, .014), (1, .110)], t), lerp(.150, .600, t)
            a = lerp(1.15, .30, t)
            l = lerp(.080, .150, math.sin(PI * (.15 + .7 * t)))
            for y in (1, -1):
                plume('flamefeather' if i % 2 else 'goldfeather', (x - .004, y * (.0050 + .0012 * (i % 2)), q * z), (-math.sin(a), 0, q * math.cos(a)), l, .0150, -.016 * q, y * .0012, 'gold')
        bar('scarlet', [(.010, 0, q * .100), (-.004, 0, q * .180), (-.004, 0, q * .280), (.022, 0, q * .390)], [.0030, .0080, .0072, .0006], 6, 1.2)
        ring('gold', (.150, 0, q * .640), .0092, .0026, 12)
    rest('lacquerred', 'cordgold')
    gem('#ff7a2e', (-.012, .0190, .072), .0115)
    gem('#ff7a2e', (-.012, .0185, -.072), .0085)


def arrow():
    """Its nock is at zero, and it flies towards the tip."""
    bar('wood', [(0, 0, 0), (0, 0, .72)], [.0036, .0034], 7)
    leaf(.715, .085, .0125, .0038, swell=.34, open_=0)
    turned('silver', [(.700, .0040), (.704, .0056), (.722, .0050)], 8)
    turned('silver', [(-.004, .0030), (.000, .0050), (.012, .0044)], 8)
    for i in range(3):
        a = i * TAU / 3
        d = V((math.cos(a), math.sin(a), 0))
        s = V((-d.y, d.x, 0)) * .0005
        rows = [[tuple(d * .003 + V((0, 0, z)) - s), tuple(d * (.003 + w) + V((0, 0, z + b)) - s)] for z, w, b in ((.022, .003, -.006), (.040, .015, -.012), (.120, .014, -.010), (.165, .001, 0))]
        sheet('snow' if i else 'tealfeather', rows, .0010)


# Gauntlets ---------------------------------------------------------------------
def fist(plate, trim, strap):
    """What every one of them has: a bar through the fist, a plate over the knuckles and one over the back of the hand."""
    bar(strap, [(.002, 0, -.052), (0, 0, 0), (.002, 0, .052)], [.0125, .0135, .0125], 9)
    for q in (1, -1):
        bar(trim, [(.004, 0, q * .054), (-.020, 0, q * .058), (-.044, 0, q * .052)], [.0088, .0088, .0076], 8, 1.2)
    # The plate curves over the knuckles, in four ridges.
    rows = []
    for i in range(9):
        z = lerp(-.056, .056, i / 8)
        k = 1 - (z / .062) ** 2
        rows.append([(-.030 - .010 * k, -.034, z), (-.050 - .012 * k, -.022, z), (-.060 - .014 * k, 0, z), (-.050 - .012 * k, .022, z), (-.030 - .010 * k, .034, z)])
    for r, s in ((rows, 0), ):
        sheet(plate, [[(x, y, z) for x, y, z in row] for row in r], .004)
    for i in range(4):
        z = -.036 + i * .024
        bar(trim, [(-.036, -.030, z), (-.062, -.016, z), (-.074, 0, z), (-.062, .018, z), (-.036, .034, z)], [.0030, .0066, .0086, .0066, .0030], 7)


def fist1():
    """Tiger Claws: three long claws of bright steel out of a bronze paw."""
    fist('bronze', 'gold', 'leather')
    for i, z in enumerate((-.034, 0, .034)):
        l = .190 if i == 1 else .168
        rows = []
        for t, x, zz, a in course(lambda t, z=z, l=l: (-.066 - l * t, z * (1 + .55 * t) + .016 * t * t), 9):
            rows.append((x, zz, a, *[(-w, -w * .3, w) for w in (table([(0, .0085), (.4, .0100), (.8, .0062), (1, .0002)], t), )], (0, .0042 * (1 - t * .8), .0024 * (1 - t))))
        blade(rows, ('edge', 'steel'), 'steel')
        bar('gold', [(-.060, 0, z), (-.084, 0, z * 1.05)], [.0105, .0075], 8)
    for q in (1, -1):
        bead('lit #ffd35a', (-.066, q * .0120, .015), .0052, (1, .8, 1), 1)
        bar('fur', [(-.018, q * .030, -.030), (-.010, q * .040, -.010), (-.008, q * .040, .016), (-.018, q * .030, .036)], [.0050, .0110, .0110, .0050], 8, .7)


def fist2():
    """Mountain Seals: blocks of dark iron, heavy as gateposts, with runes that hold the thunder in."""
    fist('iron', 'iron', 'leather')
    slat('iron', (-.076, 0, 0), (.060, .086, .126), w=.0100, top=(1, 1))
    slat('bronze', (-.058, 0, 0), (.014, .096, .136), w=.0040)
    slat('bronze', (-.104, 0, 0), (.010, .070, .108), w=.0030)
    for y in (-.020, .020):
        for z in (-.032, .032):
            bar('iron', [(-.106, y, z), (-.122, y, z), (-.134, y, z)], [.0140, .0120, .0010], 4)
    for q in (1, -1):
        path = [(-.066, 0, -.030), (-.092, 0, -.010), (-.070, 0, .002), (-.094, 0, .030)]
        bar('lit #ffd35a', [(x, q * .0436, z) for x, _, z in path], [.0032, .0040, .0040, .0008], 4, .5)
        for z in (-.046, .046):
            bead('bronze', (-.080, q * .0420, z), .0062, (1, .6, 1), 1)
        ring('bronze', (-.040, q * .0480, 0), .0120, .0024, 12)


def fist3():
    """Vajra: the thunderbolt of the guardians, its five prongs closing before the fist and behind it."""
    fist('gold', 'gold', 'lacquerred')
    for s, x0, l in ((-1, -.060, .150), ):
        c = (x0, 0)
        bar('gold', [(x0, 0, 0), (x0 - .016, 0, 0), (x0 - .030, 0, 0)], [.0240, .0290, .0200], 12, 1, V((0, 0, 1)))
        bar('gold', [(x0 - .024, 0, 0), (x0 - .080, 0, 0), (x0 - l, 0, 0)], [.0080, .0100, .0004], 8, 1, V((0, 0, 1)))
        for i in range(4):
            a = i * TAU / 4 + PI / 4
            d = V((0, math.cos(a), math.sin(a)))
            pts = [V((x0 - .022, 0, 0)) + d * .012, V((x0 - .044, 0, 0)) + d * .036, V((x0 - .080, 0, 0)) + d * .040, V((x0 - .116, 0, 0)) + d * .022, V((x0 - .140, 0, 0)) + d * .003]
            bar('gold', pts, [.0070, .0082, .0074, .0056, .0006], 7, 1, V((0, 0, 1)))
            bar('redgold', [pts[1] + d * .002, pts[1] + d * .016 + V((.012, 0, 0)), pts[1] + d * .018 + V((.030, 0, 0))], [.0056, .0040, .0003], 6, 1, V((0, 0, 1)))
        bead('lit #ffe27a', (x0 - .070, 0, 0), .0165, (1.5, 1, 1), 2)
    for q in (1, -1):
        gem('#ff6a4a', (-.040, .0370, q * .026), .0070)


# What they ride ------------------------------------------------------------------
def moonboat():
    """The young moon, lying on its back: a seat of silver and light for somebody who plays the flute. Its horns are along z; +x is up."""
    # Laid down like the others: z ahead, and the hollow of the crescent towards +y in the end; the game turns it.
    n = 30
    out, inn = [], []
    for i in range(n + 1):
        a = lerp(-1.36, 1.36, i / n)
        w = .150 * math.cos(a / 1.36 * PI / 2) ** .75
        c = V((-math.cos(a) * .62 + .62, 0, math.sin(a) * .80))
        d = V((-math.cos(a), 0, math.sin(a) * .8)).normalized()
        out.append((c, d, w))
    bar('moonstone', [c - d * w * .35 for c, d, w in out], [max(.0008, w * .62) for _, _, w in out], 14, .62)
    for y in (1, -1):
        bar('silver', [c - d * w * .30 + V((0, y * w * .40, 0)) for c, d, w in out[2:-2]], [max(.0010, w * .085) for _, _, w in out[2:-2]], 6)
        for i in range(4, n - 3, 3):
            c, d, w = out[i]
            bead('lit #dfe6ff', c - d * w * .62 + V((0, y * w * .27, 0)), .010 + .006 * (i % 2), (1, .5, 1), 1)
    for q, i in ((1, n - 1), (-1, 1)):
        c = out[i][0]
        bar('cordblue', [c, c + V((-.055, 0, 0))], [.0020, .0020], 5)
        bead('lit #dfe6ff', c + V((-.068, 0, 0)), .0160, (1.3, .8, .8), 2)
    curls('silver', [(.0125 + .004 * math.sin(i), .050, -.24 + i * .024) for i in range(21)], .0030, .0160, 4)
    curls('silver', [(.0125 + .004 * math.sin(i), -.050, -.24 + i * .024) for i in range(21)], .0030, .0160, 4)


def nimbus():
    """A thundercloud to stand on: rolls of vapour, gilded below. Its top is flat enough for two feet; +x is up."""
    import random
    q = random.Random(4)
    def roll(c, r, turn, kind='cloud', s=1):
        pts, rad = [], []
        for k in range(12):
            a = turn + s * k * .62
            u = r * (1 - k * .075)
            pts.append((c[0] + math.sin(a) * u * .52, c[1] + (q.random() - .5) * .01, c[2] + math.cos(a) * u * .52))
            rad.append(r * (.42 - k * .026))
        bar(kind, pts, rad, 10, 1.5)
    for y, z, r, t, s in ((0, .30, .30, 2.4, 1), (0, -.34, .28, .8, -1), (.22, .02, .27, 1.9, 1), (-.22, .02, .27, 1.3, -1), (.18, .44, .19, 2.2, 1), (-.18, .44, .19, 2.2, 1), (.16, -.46, .18, .9, -1), (-.16, -.46, .18, .9, -1), (0, .66, .15, 2.6, 1), (0, -.70, .15, .6, -1), (.36, .20, .15, 2.0, 1), (-.36, .20, .15, 2.0, 1), (.34, -.20, .15, 1.0, -1), (-.34, -.20, .15, 1.0, -1)):
        roll((-.115 - r * .22, y, z), r, t, 'cloud', s)
    for y, z, r in ((.10, .20, .18), (-.12, -.16, .19), (.04, -.04, .22), (-.06, .34, .15), (.06, -.38, .15)):
        bead('cloud', (-.13, y, z), r, (.42, 1, 1.2), 3)
    for z0, y0, s in ((.10, .10, 1), (-.22, -.12, -1), (.40, -.08, 1), (-.48, .10, -1)):
        bar('lit #ffd35a', [(-.215, y0, z0), (-.262, y0 + .02 * s, z0 - .05), (-.250, y0 - .01 * s, z0 - .09), (-.318, y0 + .01 * s, z0 - .13)], [.0040, .0095, .0080, .0008], 5)


SHUTS = {
    'fanshut1': ('leafred', 'goldsteel', 'gold', 'edge', 'gold', 'cordred', 'silkred', 'amber'),
    'fanshut2': ('leafnight', 'iron', 'iron', 'violetedge', 'silver', 'cordteal', 'silkteal', 'jade'),
    'fanshut3': ('snow', 'goldsteel', 'gold', 'flamefeather', 'redgold', 'cordgold', 'silkred', 'amber'),
}
ALL = {
    **{f.__name__: (f, w) for f, w in (
        (sword1, 1.5), (sword2, 1.5), (sword3, 1.5), (sabre1, 1.2), (sabre2, 1.2), (sabre3, 1.2), (spear1, 1.1), (spear2, 1.1), (spear3, 1.15),
        (twin1, 1.6), (twin2, 1.6), (twin3, 1.6), (fan1, 1.7), (fan2, 1.6), (fan3, 1.5), (flute1, 1.7), (flute2, 1.7), (flute3, 1.6),
        (bow1, 1.2), (bow2, 1.2), (bow3, 1.2), (arrow, 1.2), (fist1, 1.7), (fist2, 1.6), (fist3, 1.7), (moonboat, .55), (nimbus, .40))},
    **{k: ((lambda v=v: shut_fan(*v)), 1.2) for k, v in SHUTS.items()},
}
for name, (make, weight) in ALL.items():
    if ONLY and name not in ONLY:
        continue
    make()
    # The cloud is run together like clay, so that its rolls are soft.
    shape(name, weight=weight, scale=1 / K, sharp=40, **(dict(melt=.085, carve=2600, reach=.20) if name == 'nimbus' else {}))

# Paint -------------------------------------------------------------------------
image = bpy.data.images.new('armory', SIZE, SIZE)
long_ = (1.6, 1.6, .35)
silk_ = dict(stretch=(3, 3, .35), edge=.6, tone=0.0)


def metal(name, dark, mid, light, grime, **k):
    return paint(image, name, dark, mid, light, grime, **{'edge': 1.0, 'tone': .04, **k})


def cord(name, dark, mid, light, grime):
    return paint(image, name, dark, mid, light, grime, edge=.7, tone=0.0)


MATS = {
    'steel': metal('steel', '#8b97a4', '#b3bfca', '#f1f7fc', '#46505c', edge=.5, stretch=long_),
    'edge': metal('edge', '#cfd9e0', '#ecf3f7', '#ffffff', '#8d9aa6', edge=.4),
    'groove': paint(image, 'groove', '#31454e', '#496470', '#86a6b2', '#18242a', edge=.4, tone=0.0),
    'rosesteel': metal('rosesteel', '#b08a94', '#d6b2ba', '#fff0f2', '#62424c', edge=.5, stretch=long_),
    'violetsteel': metal('violetsteel', '#54467c', '#7a68a8', '#c9b8f0', '#2a2144', edge=.6, stretch=long_),
    'violetedge': metal('violetedge', '#a08cd0', '#cdbcf4', '#ffffff', '#5a4a86', edge=.5),
    'goldsteel': metal('goldsteel', '#b48a3a', '#deb862', '#fff2c0', '#6a4818', edge=.5, stretch=long_),
    'goldedge': metal('goldedge', '#ecc46a', '#ffe8a6', '#ffffff', '#a87a2a', edge=.4),
    'azuresteel': metal('azuresteel', '#2c8aa8', '#56c0d8', '#d4fbff', '#134454', edge=.6, stretch=long_),
    'azure': metal('azure', '#7ee0ee', '#b4f6fb', '#ffffff', '#2f8aa0', edge=.5),
    'blacksteel': metal('blacksteel', '#262a32', '#3c424d', '#8a95a6', '#101216', edge=.9, stretch=long_),
    'iron': metal('iron', '#2c2b33', '#46444f', '#9a96a8', '#121116', edge=1.0),
    'frost': metal('frost', '#a6c4da', '#cfe6f4', '#ffffff', '#5c7f9c', edge=.6, stretch=long_),
    'frostedge': metal('frostedge', '#d8effa', '#f2fbff', '#ffffff', '#92b8d0', edge=.4),
    'ice': metal('ice', '#6fb4dc', '#a6dcf6', '#f4fdff', '#3476a4', edge=1.0),
    'bloodglass': metal('bloodglass', '#8c1420', '#c42a34', '#ff9a90', '#44060e', edge=.7, stretch=long_),
    'blooddge': metal('blooddge', '#f07a74', '#ffb0a6', '#ffffff', '#a02a30', edge=.4),
    'gold': metal('gold', '#b07e2c', '#e0b04e', '#fff0b4', '#613f12'),
    'palegold': metal('palegold', '#bf9c5c', '#e6cb90', '#fffbe2', '#705528'),
    'rosegold': metal('rosegold', '#c07c5e', '#eaae92', '#fff0e2', '#6e3a2a'),
    'redgold': metal('redgold', '#a84a22', '#d87638', '#ffd29a', '#54200c'),
    'silver': metal('silver', '#93a0b2', '#c2cddb', '#ffffff', '#4a5668'),
    'bronze': metal('bronze', '#7c5426', '#ab7c3c', '#f0cb8a', '#38240e'),
    'copper': metal('copper', '#9c5228', '#cc7c44', '#ffd2a4', '#4c2410'),
    'whitejade': paint(image, 'whitejade', '#cdd8cc', '#e9f0e6', '#ffffff', '#93a596', edge=.5, tone=.06),
    'palejade': paint(image, 'palejade', '#9ccab4', '#cdebdc', '#fbfffc', '#5e9880', stretch=(1.2, 1.2, .5), edge=.4, tone=.12),
    'jade': paint(image, 'jade', '#1f8a70', '#3cb896', '#b4f6de', '#0f4a3c', edge=.8, tone=.10),
    'blackjade': paint(image, 'blackjade', '#13282a', '#1f3f41', '#5c9490', '#081415', stretch=(2, 2, .4), edge=.7, tone=.10),
    'amber': paint(image, 'amber', '#c4701c', '#f0a43a', '#fff0b0', '#6e3608', edge=.6, tone=.0),
    'moonstone': paint(image, 'moonstone', '#a9b6e2', '#dbe3fb', '#ffffff', '#6a78b4', edge=.5, tone=.10),
    'leather': paint(image, 'leather', '#432818', '#654027', '#9c6e48', '#22130a', edge=.8, tone=.1),
    'lacquerred': paint(image, 'lacquerred', '#7a1418', '#a8242a', '#ee7c70', '#3c080c', stretch=(2, 2, .4), edge=.8, tone=.06),
    'lacquerblack': paint(image, 'lacquerblack', '#1b1820', '#2c2833', '#6e6680', '#0a090d', stretch=(2, 2, .4), edge=.8, tone=.06),
    'navy': paint(image, 'navy', '#16264a', '#223a68', '#5e82c0', '#0a1226', stretch=(2, 2, .4), edge=.8, tone=.08),
    'indigo': paint(image, 'indigo', '#232a5c', '#36408a', '#7c88d0', '#101432', edge=.7, tone=.06),
    'wood': paint(image, 'wood', '#4e3020', '#744a30', '#ae7e54', '#26150c', stretch=(2.2, 2.2, .4), edge=.8, tone=.2),
    'horn': paint(image, 'horn', '#a8804e', '#d2ac74', '#fff0cc', '#5a3c1e', stretch=(1.6, 1.6, .4), edge=.7, tone=.25),
    'bone': paint(image, 'bone', '#cdbd9c', '#e9dfc6', '#fffaf0', '#8a7655', edge=.6, tone=.05),
    'bamboo': paint(image, 'bamboo', '#4a2a54', '#6e4478', '#b48cc0', '#241230', stretch=(2, 2, .35), edge=.7, tone=.2),
    'fur': paint(image, 'fur', '#b86c22', '#e09a42', '#ffe2a8', '#3a1c0a', stretch=(3, 3, .8), edge=.5, tone=.3),
    'dark': paint(image, 'dark', '#141a18', '#1e2825', '#34423e', '#080b0a', edge=.1, tone=0.0),
    'petal': paint(image, 'petal', '#e07c92', '#f8aeb8', '#fff0ee', '#a84860', edge=.6, tone=.0),
    'leafred': paint(image, 'leafred', '#a01c1a', '#cc3626', '#ff9a5e', '#5c0c10', edge=.4, tone=.06),
    'leafnight': paint(image, 'leafnight', '#141a34', '#222c52', '#5a6ea8', '#080a18', edge=.4, tone=.08),
    'leafgreen': paint(image, 'leafgreen', '#3c7a3c', '#62a454', '#b8e09a', '#1c401e', edge=.5, tone=.1),
    'sun': paint(image, 'sun', '#f0a834', '#ffcf5e', '#fff4c0', '#b46c18', edge=.5, tone=.0),
    'scarlet': paint(image, 'scarlet', '#b81e1c', '#e03a2a', '#ff9a70', '#600c10', edge=.5, tone=.0),
    'crimson': paint(image, 'crimson', '#98182a', '#c42e3e', '#ff9490', '#500a16', bands=(2, 5.5), edge=.5, tone=.1),
    'snow': paint(image, 'snow', '#d8dce0', '#f4f5f4', '#ffffff', '#9aa4b0', bands=(2, 6.5), edge=.4, tone=.05),
    'peacock': paint(image, 'peacock', '#0e5c64', '#1f9488', '#a4f0b8', '#072a34', bands=(2, 7.5), edge=.5, tone=.25),
    'hawk': paint(image, 'hawk', '#6a4a30', '#a07a54', '#f0e2c8', '#38241a', bands=(2, 5.5), edge=.5, tone=.2),
    'tealfeather': paint(image, 'tealfeather', '#1c7a74', '#38b0a0', '#c4fbe4', '#0c3c3a', bands=(2, 6), edge=.5, tone=.15),
    'goldfeather': paint(image, 'goldfeather', '#d08c22', '#f6bc44', '#fff2b4', '#8a4e0c', bands=(2, 7), edge=.5, tone=.15),
    'flamefeather': paint(image, 'flamefeather', '#c23a16', '#ee6a24', '#ffd070', '#6c1408', bands=(2, 5), edge=.5, tone=.22),
    'cloud': paint(image, 'cloud', '#dcc994', '#f4e8c4', '#ffffff', '#b8955c', edge=.35, tone=.10),
    'cordwhite': cord('cordwhite', '#cfd0c8', '#ecebe2', '#ffffff', '#8c8d84'),
    'cordblue': cord('cordblue', '#4a6ea8', '#7098d0', '#c4defa', '#243a62'),
    'cordred': cord('cordred', '#8a2026', '#b8343a', '#f07c78', '#460c12'),
    'cordblack': cord('cordblack', '#232028', '#38343f', '#78707f', '#0c0b0f'),
    'cordgold': cord('cordgold', '#b0843a', '#dab060', '#fff0bc', '#5c3f16'),
    'cordteal': cord('cordteal', '#1c6a6a', '#2f9490', '#90e4d8', '#0c3436'),
    'cordpink': cord('cordpink', '#c0566c', '#e4849a', '#ffd4da', '#6c2438'),
    'cordviolet': cord('cordviolet', '#5a3c8a', '#8260b8', '#ccb4f0', '#2a1a48'),
    'cord': cord('cord', '#7a2a30', '#a23c42', '#d8747a', '#401418'),
    'silk': paint(image, 'silk', '#9c1e26', '#c83238', '#ff8c84', '#500a10', **silk_),
    'silkred': paint(image, 'silkred', '#9c1e26', '#c83238', '#ff8c84', '#500a10', **silk_),
    'silkblue': paint(image, 'silkblue', '#20549c', '#3a80cc', '#a4d6ff', '#0c2850', **silk_),
    'silkteal': paint(image, 'silkteal', '#177a78', '#2cac9e', '#a4f4e0', '#083c40', **silk_),
    'silkpink': paint(image, 'silkpink', '#cc5c74', '#f08ea0', '#ffdce0', '#7c2840', **silk_),
    'silkwhite': paint(image, 'silkwhite', '#b8c2dc', '#e2e8f6', '#ffffff', '#7884a8', **silk_),
    'silkviolet': paint(image, 'silkviolet', '#5e3c98', '#8c64cc', '#d8bcff', '#2c1850', **silk_),
}
finish_set(MATS, OUT, SIZE, quality=88)
