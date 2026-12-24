"""Makes the people round the hero: the heroine, the four companions and two disciples of the sect.

    blender -b --factory-startup --python art/folk.py -- src/assets/hero-shen.glb shen

Looks: sister (white and crimson, a sword on her back), shen (physician in cream and jade green), lin (swordswoman in ice blue),
bai (friend of beasts, leather and fur), yan (exile, black and dark red), novice and maid (disciples in white and teal).
Set DRAFT=1 for a quick, grainy version. The pieces come from art/hero.py and art/robe.py; the game paints the faces, in src/entities/figure.ts.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hero import *  # noqa: E402,F403
from hero import HY, PAD, PI, TAU, math, np  # noqa: E402

PEARL = metal('#e9e2dc', '#ffffff', '#b9a9a4', GEM)


# Patterns ---------------------------------------------------------------------
def bloom(X, Y, R, n=5, turn=0.):
    """A flower seen from above, `R` from its heart to the tips: how much of it covers a place, and how far out in it that place lies."""
    a, r = np.arctan2(X, Y) + turn, np.hypot(X, Y) / R
    k = np.abs(np.cos(a * n / 2))
    edge = .52 + .48 * k ** .62 - .07 * k ** 18
    return smooth(1.05, .93, r / edge), np.clip(r / edge, 0, 1), k


def vine(x, y, step, high, size):
    """A stem that winds along x, one turn every `step`, with a leaf at each bend and a bud between: how much of the stem and of the leaves covers a place."""
    w = TAU / step
    stem = line(y - high * np.sin(x * w), size * .045, size * .06)
    leaves = np.zeros(np.shape(x))
    for q in (0, 1):
        for turn, long, at in ((.85, 1., .25), (-.35, .72, .12)):
            i = np.floor(x / step - at - q / 2 + .5)
            s = 1 if q == 0 else -1
            x0 = (i + at + q / 2) * step
            X, Y = x - x0, (y - high * np.sin(x0 * w)) * s
            c, n = math.cos(turn), math.sin(turn)
            t, d = (X * c + Y * n) / (size * long), (Y * c - X * n) / (size * long)
            half = .20 * np.sin(PI * np.clip(t, 0, 1)) ** .75
            leaf = smooth(.03, -.03, np.abs(d) - half) * (t > 0) * (t < 1) * (1 - .55 * line(d, .012, .02))
            leaves = np.maximum(leaves, leaf)
    return stem, leaves


def laid_flat(long, paint):
    """Paints a sheet as if it lay flat on a table: patterns keep their size where the cloth is drawn out into a pocket."""
    def fn(c):
        step = lambda axis: np.linalg.norm(np.diff(c.P, axis=axis), axis=-1)
        across = np.pad(np.cumsum(step(1), 1), ((0, 0), (1, 0)))
        across = across / np.maximum(across[:, -1:], 1e-6)
        up = np.pad(np.cumsum(step(0)[::-1], 0)[::-1], ((0, 1), (0, 0)))
        girth = float(step(1)[-PAD - 2].sum())
        return paint(SimpleNamespace(u=across, v=np.clip(1 - up / long, 0, 1), P=c.P, N=c.N, x=(across - .5) * girth, y=up, girth=girth))
    return fn


def garden(long, girth, leafy, petal, heart, up=.085, step=.21, size=.052, flowers=1., strength=.95):
    """A border of flowers on a winding stem, a little above the hem. `girth` is how far a whole turn round the body is there."""
    def fn(c, k, d, step=step):
        round_ = getattr(c, 'girth', girth)
        step = round_ / max(1, round(round_ / step))
        x, y = (c.x, c.y - up) if hasattr(c, 'x') else (np.arctan2(c.P[..., 0], c.P[..., 2]) / TAU * girth, (1 - c.v) * long - up)
        free = strength * smooth(.012, .022, d)
        stem, leaves = vine(x, y, step, size * .34, size)
        k = mix(k, leafy, free * np.maximum(stem, leaves))
        for at, high, r, turn in ((0., .0, .62, .2), (.5, .16, .46, .9)):
            i = np.floor(x / step - at + .5)
            m, far, ridge = bloom(x - (i + at) * step, y - size * high, size * r * flowers, 5, turn)
            tone = mix(petal, heart, .85 * smooth(.62, .05, far) + .25 * smooth(.35, .0, ridge))
            k = mix(k, mix(tone, heart, smooth(.17, .10, far)), free * m)
        return k
    return fn


def scattered(long, wide, colour, r=.0095, every=.085, strength=.5, seed=3):
    """Small flowers strewn over the cloth, each a little out of line."""
    def fn(c, k, d):
        x, y = (c.u - .5) * wide / every, (1 - c.v) * long / every
        i, j = np.floor(x), np.floor(y)
        h = lambda q: np.mod(np.sin(i * 127.1 + j * 311.7 + q * 74.7 + seed) * 43758.5453, 1)
        m, far, _ = bloom((x - i - .5 - .45 * (h(1) - .5)) * every, (y - j - .5 - .45 * (h(2) - .5)) * every, r * (.7 + .5 * h(3)), 5, h(4) * 6)
        return mix(k, colour, strength * m * (.55 + .45 * far) * (h(5) > .25))
    return fn


def both(*motifs):
    """One pattern after another."""
    def fn(c, k, d):
        for m in motifs:
            k = m(c, k, d)
        return k
    return fn


def waves(line_, foam, rows=4, r=.050, up=.030, strength=.9):
    """Water as it is drawn on old silk: row over row of nested arcs above the hem, thinning out upwards."""
    def fn(c, k, d):
        x, y = np.arctan2(c.P[..., 0], c.P[..., 2]) / TAU * 1.5 if not hasattr(c, 'x') else c.x, getattr(c, 'y', None)
        y = (1 - c.v) * fn.long - up if y is None else y - up
        for j in range(rows - 1, -1, -1):
            X = np.mod(x + (j % 2) * r, 2 * r) - r
            q = np.hypot(X, y - j * r * .52) / r
            m = smooth(1.02, .97, q) * strength * (1 - .72 * j / rows)
            ring = np.maximum.reduce([line(q - at, .035, .05) for at in (.94, .66, .40)])
            k = mix(k, mix(foam, line_, ring), m * (.35 + .65 * ring))
        return k
    fn.long = 1.
    return fn


def hung(long, motif):
    """Tells a pattern how long the cloth is that it hangs on."""
    motif.long = long
    return motif


def branch(wood, petal, heart, twigs, blooms, girth=1.5, long=1.0):
    """A flowering branch climbing the cloth. `twigs` is rows of (points (x, y), breadth at its foot), `blooms` rows of (x, y, r); metres from the middle of the back and from the hem."""
    def fn(c, k, d):
        x, y = (c.x, c.y) if hasattr(c, 'x') else (np.arctan2(c.P[..., 0], -c.P[..., 2]) / TAU * girth, (1 - c.v) * long)
        for pts, w in twigs:
            n = len(pts) - 1
            for i in range(n):
                (x0, y0), (x1, y1) = pts[i], pts[i + 1]
                dx, dy = x1 - x0, y1 - y0
                t = np.clip(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy), 0, 1)
                far = np.hypot(x - x0 - t * dx, y - y0 - t * dy)
                wide = w * (1 - .8 * (i + t) / n)
                k = mix(k, mix(wood, '#2a1418', .5 * smooth(0, wide, x - x0 - t * dx)), .92 * smooth(wide + .0012, wide - .0006, far))
        for i, (bx, by, r) in enumerate(blooms):
            m, far, ridge = bloom(x - bx, y - by, r, 5, i * 1.3)
            k = mix(k, mix(mix(petal, heart, .8 * smooth(.6, .05, far) + .2 * smooth(.35, 0, ridge)), '#ffe3a0', smooth(.2, .12, far)), .97 * m)
        return k
    return fn


# Small things -----------------------------------------------------------------
def cloud_collar(px, paint, lobes=8, deep=.045, reach=(.196, .140), low=1.405, off=.014, a0=.20, lining=None, nu=70, nv=7, name='mantle'):
    """A collar cut into cloud-shaped petals that lie over the shoulders."""
    a1 = TAU - a0

    def fn(u, v, inner=0.):
        a = a0 + (a1 - a0) * u
        s, c = np.sin(a), np.cos(a)
        tip = np.abs(np.sin((a - a0) / (a1 - a0) * PI * lobes)) ** .75
        p0 = torso(a, np.full(np.shape(a), 1.476), off * .25)
        rx, rz = reach[0] + .30 * deep * tip, reach[1] + .42 * deep * tip
        k = (np.abs(s) ** 2.3 + np.abs(c) ** 2.3) ** (-1 / 2.3)
        p2 = arr(s * k * rx, low - deep * (tip - .5) - .030 * np.abs(s) ** 4 + .012 * np.abs(c), c * k * rz + .010 * BUILD.bust / .024 * np.clip(c, 0, 1))
        p1 = arr(s * k * (rx - .034), 1.470 - .020 * np.abs(s) ** 2, c * k * (rz - .010))
        t = v[..., None]
        return p0 * (1 - t) ** 2 + p1 * 2 * t * (1 - t) + p2 * t * t - arr(s, .5, c) * inner
    weigh = lambda p: w_mantle(p, (.80, .70), (.05, .14))
    grid(name, fn, nu, nv, px, paint, weigh, out='axis')
    ISLES[name].rid = None
    if lining:
        grid(name + '-lining', lambda u, v: fn(u, .5 + .5 * v, .004), nu // 2, 3, (48, 16), flat(lining), weigh, out='in', ink=False)


def lobed(base, rim, lobes, motif=None):
    """Paint for `cloud_collar`: a line that follows the edge of every petal."""
    def fn(c):
        k = mix(base, rim, np.maximum(line(c.v - .945, .050, .02), .8 * line(c.v - .83, .012, .02)))
        X = (np.mod(c.u * lobes, 1) - .5) * .13
        if motif is not None:
            k = mix(k, motif, .95 * scroll(X, (c.v - .60) * .10, 9., .021))
        return mix(k, rim, .7 * line(np.abs(X) - .066, .0010, .002) * smooth(.35, .5, c.v))
    return fn


def braid(pts, r, paint, weigh, beads_=None, n=None):
    """A thin plait along a line, and beads bound into it at the given shares of its length."""
    c = even(pts)
    long = float(np.linalg.norm(np.diff(c(np.linspace(0, 1, 60)), axis=0), axis=1).sum())
    n = n or int(long / (r * 1.7))
    for i in range(n):
        t = (i + .5) / n
        p, d = c(np.array(t)), unit(c(np.array(min(1, t + .02))) - c(np.array(max(0, t - .02))))
        s = unit(np.cross(d, (0, 0, 1.)))
        q = 1 if i % 2 else -1
        k = r * (1 - .35 * t)
        a = unit(d + s * q * .55)
        pebble('plait', p + s * q * k * .42, [np.cross(a, (0, 0, 1.)) * k * .72, a * k * 1.55, np.array([0, 0, 1.]) * k * .72], (18, 24), paint, weigh, 6, 4)
    for t, col in beads_ or ():
        p, d = c(np.array(t)), unit(c(np.array(min(1, t + .02))) - c(np.array(max(0, t - .02))))
        s = unit(np.cross(d, (0, 0, 1.)))
        pebble('ring', p, [s * r * 1.25, d * r * 1.35, np.array([0, 0, 1.]) * r * 1.25], (16, 16), col, weigh, 8, 5)


def feather(at, way, long, wide, dark, pale, weigh, face_=(0, 0, 1)):
    """A flight feather on its quill."""
    at, d = np.asarray(at, float), unit(np.asarray(way, float))
    f = unit(np.asarray(face_, float))
    f = unit(f - d * (f @ d))
    s = np.cross(d, f)

    def fn(u, v):
        q = u * 2 - 1
        w = wide * np.sin(PI * np.clip(v * .94 + .05, 0, 1)) ** .65 * np.where(q > 0, 1, .62) * (1 - .10 * (np.mod(v * 9, 1) < .10))
        return at + d * (v * long)[..., None] + s * (q * w)[..., None] + f * (.10 * long * v ** 2 - .10 * w * q * q)[..., None]
    grid('feather', fn, 4, 10, (40, 110), lambda c: mix(mix(pale, dark, np.maximum(smooth(.62, .82, c.v), .55 * line(np.mod(c.v * 5 + .25 * np.abs(c.u * 2 - 1), 1) - .5, .12, .1))), '#f7efe0', line(c.u - .5, .05, .03)), weigh, out='ring', ink=False, light=.4)


def chain(pts, r, n, paint, weigh):
    """Links of metal along a hanging line, every other one turned."""
    c = even(pts)
    for i in range(n):
        t = (i + .5) / n
        p, d = c(np.array(t)), unit(c(np.array(min(1, t + .02))) - c(np.array(max(0, t - .02))))
        s = unit(np.cross(d, (0, .3, 1.)))
        o = np.cross(d, s) if i % 2 else s
        tube('link', [p + d * r * 1.5 * math.cos(a) + o * r * math.sin(a) for a in np.linspace(0, TAU, 9)], [r * .30] * 9, 5, 8, (12, 24), paint, weigh, side=np.cross(d, o), ink=False)


def pouch(x, y, z, size, leather, stitch, turn=0.):
    """A leather bag on the belt, its flap buttoned down."""
    w = lambda p: w_skirt(np.broadcast_to(np.array([x, .92, z]), p.shape))
    cs, sn = math.cos(turn), math.sin(turn)

    def fn(u, v):
        a, t = u * TAU, np.clip(v, 0, 1) * PI
        k = np.sin(t) ** .55
        X, Y, Z = np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .7 * k * size, -np.cos(t) * size * 1.12, np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .7 * k * size * .52
        return arr(x + X * cs + Z * sn, y + Y, z - X * sn + Z * cs)
    grid('pouch', fn, 12, 9, (70, 60), lambda c: mix(mix(leather, rgb(leather) * .6, .5 * noise(c.u * 9, c.v * 7, 3)), stitch, line(c.v - .60 + .10 * np.cos((np.mod(c.u + .5, 1) - .5) * 9) * (np.abs(np.mod(c.u + .5, 1) - .5) < .25), .012, .012) * (np.mod(c.u * 60, 1) > .35)), w)
    pebble('button', (x + sn * size * .56, y + size * .02, z + cs * size * .56), np.eye(3) * size * .13, (12, 12), GOLD, w, 6, 4)



def pebble(name, at, axes, px, paint, weigh, nu=8, nv=5, **k):
    """An egg whose three half-axes point anywhere: across, along (its two ends), and through."""
    at, ax = np.asarray(at, float), np.asarray(axes, float)

    def fn(u, v):
        a, t = u * TAU, np.clip(v, 0, 1) * PI
        return arr(np.sin(t) * np.sin(a), -np.cos(t), np.sin(t) * np.cos(a)) @ ax + at
    grid(name, fn, nu, nv, px, paint, weigh, fine=2, ink=False, ao=.5, **k)


def blossom(at, r, look, petal, heart, n=5, turn=0., cup=.45, weigh=None, seed_=GOLD, nu=8, nv=5):
    """A silk flower with cupped petals that looks towards `look`."""
    weigh = weigh or on('head')
    at, f = np.asarray(at, float), unit(np.asarray(look, float))
    e = unit(np.cross((0, 1., 0) if abs(f[1]) < .9 else (1., 0, 0), f))
    g = np.cross(f, e)
    skin = lambda c: mix(mix(heart, petal, smooth(.05, .55, c.v)), '#ffffff', .5 * smooth(.6, 1, c.v))
    for i in range(n):
        a = TAU * i / n + turn
        d, s = e * math.cos(a) + g * math.sin(a), g * math.cos(a) - e * math.sin(a)
        out, thick = d * math.cos(cup) + f * math.sin(cup), f * math.cos(cup) - d * math.sin(cup)
        pebble('petal', at + out * r * .56, [s * r * .42, out * r * .50, thick * r * .10], (22, 28), skin, weigh, nu, nv)
    pebble('heart', at + f * r * .16, [e * r * .17, f * r * .15, g * r * .17], (14, 14), seed_, weigh, 7, 4)


def beads(at, long, n, r, paint, end=None, weigh=None, sway=0.):
    """A string of beads hanging from a hairpin or an ear, with a drop of `end` at its tip."""
    x, y, z = at
    weigh = weigh or on('head')
    for i in range(n):
        pebble('bead', (x + sway * i / n, y - long * (i + .5) / n, z), np.eye(3) * r, (10, 10), paint, weigh, 6, 4)
    tube('thread', [(x, y, z), (x + sway, y - long, z)], [r * .22, r * .22], 4, 1, (6, 6), flat('#c9a24a'), weigh, ink=False)
    if end is not None:
        pebble('drop', (x + sway, y - long - r * 2.0, z), np.diag([r * 1.35, r * 2.3, r * 1.0]), (16, 20), end, weigh, 8, 6)


def ringlet(paint, at, size, lean=.35, turn=0., back=.15, thick=(.0135, .0085), mirror=1, n=3, nv=20):
    """A loop of hair wound up from the knot, of a few strands laid side by side. `size` is half its breadth and half its height,
    `lean` tips it outwards, `turn` swings its outer side to the back, and `back` leans it backwards."""
    at = np.asarray(at, float)
    up = unit(np.array([math.sin(lean), math.cos(lean), -back]))
    side = unit(np.array([math.cos(turn), 0, -math.sin(turn)]))
    side = unit(side - up * (side @ up))
    face = np.cross(side, up)
    for i in range(n):
        q = (i / (n - 1) * 2 - 1) if n > 1 else 0.
        k = 1 - .13 * abs(q)
        pts = []
        for a in np.linspace(-PI * .5 - .35, PI * 1.5 + .35, 15):
            v = (math.sin(a) + 1) * size[1]
            w = math.cos(a) * size[0] * (.60 + .40 * float(smooth(0, 1.1, v / size[1])))
            pts.append(at + side * w * k + up * v * k + face * q * thick[0] * .82)
        tube('hair-loop', pts, [thick[1]] + [(thick[0] * .62, thick[1])] * 13 + [thick[1]], 8, nv, (60, 190), paint, on('head'), side=face, mirror=mirror, ink=False, light=.5)


def gourd(x, y, z, k, paint, cord):
    """A flask for medicine, tied to the sash by a cord."""
    w = lambda p: w_skirt(np.broadcast_to(np.array([x, .90, z]), p.shape))
    rows = [(0, .0040), (.010, .0050), (.018, .0105), (.034, .0175), (.050, .0150), (.060, .0098), (.072, .0165), (.094, .0265), (.116, .0240), (.130, .0120), (.134, .0008)]
    tube('gourd', [(x, y - d * k, z) for d, _ in rows], [r * k for _, r in rows], 14, 16, (90, 110), paint, w)
    ball('cork', (x, y + .004 * k, z), (.0052 * k, .0065 * k, .0052 * k), 7, 5, (14, 14), flat('#7a4a2c'), w)
    tube('cord', [(x, y + .075, z - .012), (x + .004, y + .040, z), (x, y + .006, z)], [.0018, .0018, .0018], 5, 4, (8, 24), flat(cord), w)
    tube('cord', [(x + .0105 * k * math.cos(a), y - .060 * k + .002 * math.sin(a * 3), z + .0105 * k * math.sin(a)) for a in np.linspace(0, TAU, 11)], [.0020] * 11, 5, 12, (8, 24), flat(cord), w)


def bow(at, size, paint, weigh, droop=.35, thick=.0032, ahead=1):
    """Two loops of ribbon tied at `at`, with a knot between them. It faces ahead, or back with -1."""
    x, y, z = at
    for q in (1, -1):
        pts = [(x, y, z), (x + q * size * .55, y + size * .30, z + .010 * ahead), (x + q * size, y + size * (.10 - droop * .4), z + .008 * ahead), (x + q * size * .85, y - size * droop, z + .003 * ahead), (x + q * size * .40, y - size * droop * .45, z + .004 * ahead), (x, y, z)]
        tube('bow', pts, [(size * .10, thick), (size * .20, thick), (size * .26, thick), (size * .23, thick), (size * .16, thick), (size * .08, thick)], 6, 12, (40, 90), paint, weigh, side=(0, 0, 1), ink=False)
    pebble('knot', (x, y - .002, z + .006 * ahead), np.diag([size * .13, size * .15, .008]), (18, 18), paint, weigh, 8, 5)


def plume(pts, wide, paint, weigh=None, thick=.0024, mirror=1, side=(0, 0, 1), name='plume', nv=8, px=(36, 80)):
    """A leaf of metal along a curve, broadest before its middle and drawn out to a point. `side` is the way its breadth lies."""
    n = len(pts) - 1
    size = [(wide * (.25 + .75 * math.sin(PI * (.10 + .90 * i / n)) ** .8) if i < n else .0004, thick * (1 - .7 * i / n) + .0003) for i in range(n + 1)]
    tube(name, pts, size, 6, nv, px, paint, weigh or on('head'), side=side, mirror=mirror, ink=False)


def wings(at, paint, gem, k=1., n=4, weigh=None):
    """A crown of two spread wings, and a bird's neck and head rising between them with a drop in its beak."""
    x, y, z = at
    for i in range(n):
        t = i / (n - 1)
        up, long = .22 + 1.0 * t, k * (.066 - .022 * t)
        d, s = np.array([math.cos(up), math.sin(up), -.30]), (-math.sin(up), math.cos(up), 0)
        b = np.array([x + k * (.006 + .001 * i), y + k * (.001 + .006 * i), z + .0012 * i])
        for q in (1, -1):
            plume([b, b + d * long * .40 - np.array(s) * k * .005, b + d * long * .78 - np.array(s) * k * .002, b + d * long + np.array(s) * k * .008], k * .0074, paint, weigh, mirror=q, side=s)
    tube('bird', [(x, y - k * .004, z + k * .004), (x, y + k * .010, z + k * .014), (x, y + k * .024, z + k * .010), (x, y + k * .036, z + k * .012)], [k * .0075, k * .0056, k * .0040, k * .0036], 8, 8, (30, 50), paint, weigh or on('head'), ink=False)
    pebble('skull-', (x, y + k * .040, z + k * .016), np.diag([k * .0044, k * .0050, k * .0062]), (20, 20), paint, weigh or on('head'), 8, 6)
    tube('beak', [(x, y + k * .0405, z + k * .021), (x, y + k * .0385, z + k * .0275), (x, y + k * .0350, z + k * .0300)], [k * .0026, k * .0016, k * .0003], 6, 4, (14, 16), paint, weigh or on('head'), ink=False)
    for i, up in enumerate((1.0, 1.35, 1.75)):
        d = np.array([0, math.sin(up), math.cos(up) - .5])
        plume([(x, y + k * .043, z + k * .012), np.array([x, y + k * .043, z + k * .010]) + d * k * .012, np.array([x, y + k * .043, z + k * .004]) + d * k * .025], k * .0026, paint, weigh, side=(1, 0, 0), nv=4, px=(16, 40))
    pebble('gem', (x, y + k * .004, z + k * .0165), np.diag([k * .0058, k * .0078, k * .0042]), (24, 24), gem, weigh or on('head'), 9, 6)


def crescent(at, r, paint, wide=.0065, thick=.0026, open_=2.2, weigh=None, turn=0.):
    """A new moon lying on its back. `open_` is how much of the round is left out, in radians."""
    at = np.asarray(at, float)
    a = np.linspace(-PI / 2 - (PI - open_ / 2), -PI / 2 + (PI - open_ / 2), 13) + turn
    k = np.sin(np.linspace(0, PI, 13)) ** .8
    tube('moon', [at + np.array([math.cos(b) * r, math.sin(b) * r, 0]) for b in a], [(thick * q + .0003, wide * q + .0004) for q in k], 7, 16, (40, 120), paint, weigh or on('head'), side=(0, 0, 1), ink=False)


# Looks ------------------------------------------------------------------------
def shen():
    """A physician in cream and jade green: twin loops of hair with white blossoms, wide sleeves, and a gourd of medicine at the sash."""
    skin, shade = '#ffece5', '#ebb5a8'
    cream, milk, mint, jade, leaf, deep, gold = '#fcf7ec', '#eef4e8', '#cfe6d3', '#8fc7ab', '#58a283', '#2c6d5b', '#d9b465'
    woman()
    face(jaw=-.40, chin=.12, long=-.10, cheek=.15, hollow=-.65, brow=-.70, nose=.80, lips=1.25, taper=-.08, fore=.0, wide=.955)
    body_skin(skin, shade, '#1f1614')
    hands(skin, shade)
    hairline(skin, shade, '#1a1210')
    inks = ('#221b1a', '#40322e', '#867062')
    hair, top, crown = hair_paint(*inks, shine=.22, low=.60), hair_paint(*inks, shine=.46, seed=4, rim=.24), hair_paint(*inks, shine=.46, seed=2, fine=7, ring=True)
    # Hair ------------------------------------------------------------
    cap(crown, knot=(0, .90, -.43), rise=.020, front=.012, side=.012, part=.80)
    coat = clothes(.022)
    back_hair(hair, coat, n=11, end=.90, wide=.027, seed=43, wave=.013, loose=7, root=.05)
    swept(hair, coat, n=3, wide=.0150, end=1.22, lane=.30, seed=45, cover=.80, root=.08)
    sweep(top, n=21, spread=1.10, bow=.16, seed=44, wide=.0135, nu=3)
    front_locks(hair, clothes(.028, bump=((1.285, .070, .026),)), low=1.12, n=4, wave=1.15, seed=47, snug=.013, fan=1.1, wide=.0066)
    # Parted in the middle, it falls like a curtain past both temples.
    bangs(top, ((1, .05, .34, .92, -.46, .0090), (1, .04, .26, .78, -.18, .0072), (1, .10, .52, 1.06, -.66, .0086), (1, .03, .16, .54, .06, .0046),
                (-1, .05, .34, .92, -.52, .0090), (-1, .04, .25, .76, -.12, .0070), (-1, .10, .52, 1.06, -.60, .0086), (-1, .03, .15, .50, .10, .0044)), seed=48, air=.011)
    bun(crown, r=.036, y=1.786, z=-.060)
    for q in (1, -1):
        ringlet(crown, (.020, 1.792, -.060), (.030, .043), lean=.62, turn=.35, mirror=q)
    # Blossoms where the loops are tied, a jade comb between them, and strings of pearls at the temple.
    white, blush = '#fffaf6', '#f3b9b4'
    for at, r, look, turn in (((.070, 1.756, .010), .021, (.75, .45, .55), .2), ((.086, 1.734, -.016), .016, (1, .25, .15), .8), ((.052, 1.777, -.006), .014, (.45, .80, .35), .5),
                              ((-.072, 1.757, .004), .018, (-.75, .45, .50), .4), ((-.086, 1.738, -.020), .013, (-1, .3, .1), 1.1)):
        blossom(at, r, look, white, blush, turn=turn)
    for at, along in (((.098, 1.752, -.004), (.9, .35, .1)), ((.060, 1.730, .030), (.2, -.5, .8)), ((-.096, 1.752, -.012), (-.9, .35, .1))):
        d = unit(np.array(along))
        s = unit(np.cross(d, (0, 0, 1.)))
        pebble('sprig', at, [s * .0062, d * .0150, np.cross(s, d) * .0016], (20, 30), lambda c: mix(leaf, deep, line(np.mod(c.u * 2, 1) - .5, .05, .08)), on('head'), 8, 5)
    tube('comb', [(-.030, 1.794, -.036), (-.016, 1.808, -.031), (0, 1.813, -.029), (.016, 1.808, -.031), (.030, 1.794, -.036)], [(.0040, .0030), (.0085, .0036), (.0100, .0038), (.0085, .0036), (.0040, .0030)], 8, 8, (30, 60), JADE, on('head'), side=(0, 1, 0))
    for i, (x, l) in enumerate(((.092, .050), (.099, .066), (.106, .044))):
        beads((x, 1.728, -.012 - .006 * i), l, 6 + i % 2, .0031, PEARL, JADE)
    for q in (1, -1):
        beads((q * .0700, 1.600, -.010), .012, 2, .0028, GOLD, JADE)
    for q in (1, -1):
        ribbon('tails', settle([(q * .020, 1.790, -.095), near(PI - .16, .40, .036), near(PI - .22, .05, .040), (.036, 1.48, -.128), (.044, 1.36, -.142), (.050, 1.20, -.150), (.060, .98, -.150)], coat, .024), .0085, lambda c: mix(mint, leaf, smooth(.5, 1, c.v)), mirror=q)
    # Robes -----------------------------------------------------------
    trunk('robe', 1.03, 1.505, .004, (230, 120), torso_paint(jade, skin, shade, 1.362, .049, cream), folds=.0013)
    neckline(strip(cream, '#e4dcc8', .0078, .0018), .0055, 1.362, .049)
    lapels(('collar1', .62, .30, 1.215, .012, strip(cream, '#ded6c2', .012)),
           ('collar2', .80, .32, 1.160, .013, strip(mint, leaf, .013, .0018)),
           ('collar3', 1.02, .34, 1.115, .021, strip(leaf, gold, .021, .0018, lambda c, k: (lambda s: mix(mix(k, deep, .75 * s[0]), '#e9f3df', .85 * s[1]))(vine(c.v * .46, (c.u - .5) * .042, .062, .0042, .0125)))))
    nape(rimmed(cream, '#ded6c2'), high=1.508, gap=.0145, name='nape-in')
    nape(rimmed(leaf, gold), high=1.500, gap=.021)
    legs('#efe9dc')
    boots('#e9efe2', '#7d9a86', leaf, top=.30)
    border = garden(.60, .84, '#3f8a6d', white, blush, up=.082, step=.17, size=.046)
    sleeve('sleeve', [(.87, .056, .098), (.98, .055, .086), (1.13, .047, .059), (1.28, .044, .052), (1.39, .045, .055), (1.445, .034, .045), (1.478, .008, .012)], (220, 230),
           laid_flat(.62, panel(jade, milk, .62, .5, [(.010, .010, leaf), (.0235, .0013, gold), (.0275, .0013, gold)], border, sides=False, start=.25)),
           end=.87, bag=2.7, slope=1.45, lining='#f3f0e2', start=.094, folds=1.1)
    for q in (1, -1):
        tube('wrist', [(q * .173, 1.06, 0), (q * .173, .97, 0), (q * .173, .915, 0), (q * .173, .908, 0)], [(.031, .034), (.0255, .029), (.0235, .027), (.016, .020)], 10, 4, (48, 48), lambda c: mix(cream, gold, line(c.v - .80, .05, .04)), w_cuff)
    # The skirt: hundred fine pleats, white at the waist and green as young bamboo at the hem; over it the long open robe.
    skirt('under', -PI, PI, 1.09, .045, -.010, (400, 150), panel(cream, '#bfe0c8', 1.04, 1.5, [(.010, .007, jade), (.022, .0012, gold)], sides=False, start=.35), 54, 14, pleats=(34, .0062), lining='#b9cdb9', weigh=w_gown, fold=.016)
    skirt('coat', .60, TAU - .60, 1.09, .085, .015, (470, 260), panel(jade, leaf, 1.00, 1.45, [(.008, .007, deep), (.0185, .0013, gold), (.0225, .0013, gold)], both(garden(1.00, 1.56, '#2f7a61', white, blush, up=.115, step=.20, size=.062), scattered(1.0, 1.45, '#d8efdc', strength=.42)), start=.30), 48, 15, pleats=(11, .006), lining=mint, weigh=w_gown, fold=.022)
    belt('sash', 1.050, 1.142, .0125, (300, 42), lambda c: mix(mix(cream, gold, line(np.abs(c.v - .5) - .43, .030, .02)), leaf, .85 * np.maximum(*vine((c.u - .5) * .74, (c.v - .5) * .105, .105, .016, .034))))
    belt('cord', 1.088, 1.102, .0185, (120, 12), lambda c: mix(leaf, '#d5f0df', .7 * (np.mod(c.u * 46 + c.v, 1) > .55)), nv=4)
    bow((0, 1.094, .108), .046, lambda c: mix(mint, leaf, .8 * line(np.minimum(c.u, 1 - c.u), .06, .05)), whole(w_torso, 0, 1.094, .1))
    for x, l in ((-.10, .40), (.085, .30)):
        skirt('sashtail', x - .060, x + .060, 1.090, l, .026 + (x > 0) * .003, (34, 170), laid_flat(.78, panel(mint, leaf, .78, .026, [(.003, .0013, gold)], garden(.78, .30, deep, white, blush, up=.07, step=.05, size=.022), start=.5)), 2, 11, lining=milk, weigh=w_gown)
    gourd(.128, 1.010, .064, 1.05, lambda c: mix(mix('#c8842f', '#8a4d1c', smooth(.3, .9, noise(c.u * 5, c.v * 3, 6))), '#ffdf9c', .45 * np.exp(-((np.mod(c.u + .3, 1) - .5) / .09) ** 2)), '#b23a34')


def sister():
    """The heroine: white over crimson, a high tail of hair bound with red ribbon under a golden phoenix, a plum branch climbing the back of her robe, and a sword across her shoulders."""
    skin, shade = '#ffece4', '#ebb3a8'
    white, snow, rose, red, wine, gold = '#fbf6f1', '#fffdfa', '#efb3b6', '#c63a4e', '#8a2438', '#dcb35c'
    RUBY = metal('#c22a3c', '#ffd2c4', '#58101c')
    woman()
    face(jaw=-.36, chin=.16, long=-.02, cheek=.25, hollow=-.50, brow=-.55, nose=.82, lips=1.2, taper=-.02, wide=.955)
    body_skin(skin, shade, '#1a1214')
    hands(skin, shade)
    hairline(skin, shade, '#150e10')
    inks = ('#1c1619', '#372b30', '#7f6b72')
    hair, top, crown = hair_paint(*inks, shine=.24, low=.62), hair_paint(*inks, shine=.46, seed=4, rim=.24), hair_paint(*inks, shine=.46, seed=2, fine=7, ring=True)
    # Hair: all of it combed up into one high tail -----------------------
    cap(crown, knot=(0, .97, -.24), rise=.020, front=.014, side=.010, part=.45)
    sweep(top, n=21, spread=1.28, bow=.12, seed=51, wide=.0145, nu=3)
    sweep(top, n=15, spread=1.05, bow=.08, seed=52, name='hair-nape', start=-.03, back=True, nu=3, nv=8, wide=.0145)
    tube('bind', [(0, 1.784, -.036), (0, 1.798, -.042), (0, 1.826, -.054), (0, 1.834, -.058)], [(.029, .029), (.027, .027), (.025, .025), (.020, .020)], 14, 4, (80, 28), lambda c: mix(mix(red, wine, .6 * (np.mod(c.v * 4 + c.u, 1) > .75)), gold, line(np.abs(c.v - .5) - .38, .05, .04)), on('head'))
    tail(hair, n=15, thin=9, wide=.028, seed=56,
         spine=[(0, 1.822, -.050), (0, 1.874, -.072), (0, 1.898, -.112), (.002, 1.862, -.156), (.007, 1.755, -.176), (.007, 1.625, -.164), (-.004, 1.485, -.156), (-.012, 1.345, -.172), (-.008, 1.205, -.182), (.006, 1.065, -.172), (.016, .930, -.160), (.018, .830, -.154)],
         size=[(0, .016, .016), (.08, .034, .028), (.20, .056, .035), (.40, .072, .035), (.64, .070, .032), (.84, .052, .026), (1, .026, .014)])
    wings((0, 1.800, -.004), GOLD, RUBY, 1.05)
    for q in (1, -1):
        beads((q * .060, 1.806, -.010), .040, 5, .0028, GOLD, RUBY, sway=q * .004)
        beads((q * .0700, 1.602, -.010), .010, 2, .0027, GOLD, RUBY)
        # Red ribbons, a long pair and a short one, stream from the knot.
        ribbon('tails', [(q * .018, 1.815, -.066), (q * .040, 1.842, -.110), (q * .058, 1.790, -.158), (q * .066, 1.640, -.176), (q * .074, 1.460, -.176), (q * .080, 1.270, -.190), (q * .086, 1.080, -.196), (q * .096, .900, -.190)], .0100, lambda c: mix(mix(red, wine, .6 * smooth(.2, .8, noise(c.u, c.v * 9, 3))), gold, np.maximum(line(np.minimum(c.u % .5, .5 - c.u % .5), .035, .03), line(c.v - .975, .012, .006))), mirror=1, nv=16, px=(28, 220))
        ribbon('tails', [(q * .016, 1.812, -.060), (q * .052, 1.818, -.092), (q * .074, 1.750, -.124), (q * .080, 1.640, -.140), (q * .086, 1.500, -.146), (q * .096, 1.380, -.156)], .0080, flat(red), mirror=1, nv=11)
    coat = clothes(.028, bump=((1.285, .070, .026),))
    front_locks(hair, coat, low=1.17, n=4, wave=1.3, seed=57, snug=.014, fan=1.2, wide=.0062)
    # The parting lies to her left: most of the fringe sweeps over to the other side.
    bangs(top, ((-1, -.17, .08, .50, .02, .0066), (-1, -.15, .20, .74, -.26, .0086), (-1, -.10, .36, .98, -.58, .0088), (-1, -.16, -.03, .24, .17, .0040),
                (1, .24, .40, .84, -.24, .0082), (1, .27, .54, 1.02, -.60, .0088), (1, .21, .31, .60, .04, .0050)), seed=58, air=.013)
    strays(top, ((1, [over(.7, .90, .001), over(.9, .78, .008), near(1.08, .62, .026), near(1.2, .46, .028), near(1.26, .30, .024)]), (-1, [over(1.1, .88, .001), over(1.25, .74, .008), near(1.4, .56, .026), near(1.48, .40, .026)]),
                 (1, [near(PI - .2, -.60, .004), near(PI - .3, -.72, .012), near(PI - .42, -.84, .016)]), (-1, [near(PI - .1, -.62, .004), near(PI - .24, -.76, .013), near(PI - .30, -.88, .018)])))
    # Robes -----------------------------------------------------------
    trunk('robe', 1.03, 1.505, .004, (230, 120), torso_paint(white, skin, shade, 1.378, .044, snow), folds=.0013)
    neckline(strip(snow, '#e3d3cc', .0078, .0018), .0055, 1.378, .044)
    lapels(('collar1', .62, .30, 1.225, .012, strip(snow, '#e3d3cc', .012)),
           ('collar2', .80, .32, 1.170, .013, strip(rose, red, .013, .0018)),
           ('collar3', 1.02, .34, 1.115, .021, strip(red, gold, .021, .0018, lambda c, k: (lambda s: mix(mix(k, gold, .75 * s[0]), '#ffe2c0', .85 * s[1]))(vine(c.v * .46, (c.u - .5) * .042, .062, .0042, .0125)))))
    nape(rimmed(snow, '#e3d3cc'), high=1.508, gap=.0145, name='nape-in')
    nape(rimmed(red, gold), high=1.500, gap=.021)
    legs('#f1e6e2')
    boots('#f6efea', '#8d5a58', red, top=.36, wrap='#efb9bb')
    petals = scattered(.56, .60, '#e58a94', r=.010, every=.075, strength=.8, seed=5)
    sleeve('sleeve', [(.955, .054, .094), (1.04, .053, .083), (1.15, .047, .061), (1.28, .044, .053), (1.39, .045, .055), (1.445, .034, .045), (1.478, .008, .012)], (210, 200),
           laid_flat(.56, panel(white, '#f7d3d2', .56, .5, [(.011, .011, red), (.0255, .0013, gold), (.0295, .0013, gold)], petals, sides=False, start=.35)),
           end=.955, bag=2.5, slope=1.45, lining=red, start=.088, folds=1.1)
    for q in (1, -1):
        tube('bracer', [(q * .174, 1.085, 0), (q * .174, 1.076, 0), (q * .174, 1.02, 0), (q * .174, .950, 0), (q * .174, .916, 0), (q * .174, .909, 0)], [(.030, .034), (.0345, .0385), (.0325, .0365), (.0260, .0300), (.0255, .0300), (.015, .020)], 14, 8, (90, 80),
             lambda c: mix(mix(wine, red, .5 + .5 * np.sin(c.v * 40) * .4), gold, np.maximum(line(np.abs(c.v - .53) - .36, .030, .015), .9 * line(np.abs(np.mod(c.u * 4 + .5, 1) - .5) - np.abs(np.mod(c.v * 4, 1) - .5) * .9, .040, .03) * line(c.v - .53, .30, .02))), w_cuff)
    # The skirt: fine pleats that turn from white to rose, a red panel in front, and over it the long white robe with the plum branch.
    skirt('under', -PI, PI, 1.09, .050, -.010, (400, 150), panel(snow, '#e9a0a8', 1.04, 1.5, [(.012, .009, red), (.0255, .0013, gold)], sides=False, start=.28), 54, 14, pleats=(34, .0062), lining='#c27c86', weigh=w_gown, fold=.016)
    twigs = [([(-.34, .06), (-.24, .20), (-.13, .29), (-.02, .42), (.04, .56), (.12, .68)], .0090), ([(-.24, .20), (-.31, .33), (-.29, .46), (-.33, .56)], .0054), ([(-.13, .29), (.04, .31), (.15, .39), (.27, .41)], .0056), ([(-.02, .42), (-.11, .52), (-.12, .64)], .0044), ([(.04, .56), (.00, .68), (.02, .77)], .0034), ([(.15, .39), (.19, .50)], .0030)]
    blooms = [(-.24, .215, .030), (-.305, .36, .026), (-.285, .455, .018), (-.33, .55, .015), (-.10, .315, .026), (.045, .325, .031), (.155, .385, .024), (.265, .412, .020), (-.015, .44, .026), (-.115, .535, .023), (-.12, .64, .015), (.05, .575, .024), (.115, .675, .018), (.005, .69, .017), (.02, .775, .012), (.19, .50, .014), (-.17, .27, .015), (.09, .355, .014), (-.055, .475, .014)]
    skirt('coat', .62, TAU - .62, 1.09, .105, .015, (470, 270), panel(white, '#fbe4e1', .985, 1.42, [(.009, .008, red), (.0205, .0013, gold), (.0245, .0013, gold)], both(scattered(.985, 1.42, '#e58a94', r=.010, every=.110, strength=.75, seed=9), branch('#5a3038', '#d8475c', '#8a2438', twigs, blooms, 1.42, .985)), start=.5), 48, 15, pleats=(11, .006), lining=red, weigh=w_gown, fold=.022)
    skirt('apron', -.30, .30, 1.09, .36, .014, (100, 190), laid_flat(.76, panel(red, wine, .76, .17, [(.0045, .0035, gold), (.0115, .0010, '#f0cf92')], branch('#e9c27c', '#fff3ee', '#f0a9b0', [([(-.030, .050), (-.004, .125), (.018, .215), (-.004, .320), (.010, .400)], .0038), ([(-.004, .125), (-.036, .168)], .0024), ([(.018, .215), (.046, .250)], .0024), ([(-.004, .320), (-.030, .352)], .0020)], [(.000, .122, .030), (.024, .212, .022), (-.038, .172, .015), (.047, .254, .014), (-.006, .318, .016), (-.031, .355, .011), (.011, .404, .010)]), start=.3)), 8, 12, pleats=(9, .002), hem=lambda u: -.055 * (1 - np.abs(np.clip(u, 0, 1) * 2 - 1)), lining=rose, weigh=w_gown, fold=.012)
    belt('sash', 1.046, 1.144, .0135, (300, 46), lambda c: mix(mix(red, gold, line(np.abs(c.v - .5) - .43, .030, .02)), '#f3cf8e', .85 * np.maximum(*vine((c.u - .5) * .74, (c.v - .5) * .110, .105, .016, .034))))
    belt('cord', 1.086, 1.101, .0195, (120, 12), lambda c: mix(gold, '#fff0c8', .8 * (np.mod(c.u * 46 + c.v, 1) > .55)), nv=4)
    blossom((0, 1.094, .118), .021, (0, 0, 1), '#f1cf83', '#b98a34', cup=.20, weigh=whole(w_torso, 0, 1.094, .1), seed_=RUBY)
    silk_ = lambda c: mix(red, wine, .8 * line(np.minimum(c.u, 1 - c.u), .06, .05))
    bow((0, 1.098, -.112), .082, silk_, whole(w_torso, 0, 1.094, -.1), droop=.30, ahead=-1)
    for x, l, k in ((-.13, .20, 0), (.12, .30, 1)):
        skirt('sashtail', PI + x - .085, PI + x + .085, 1.092, l, .030 + k * .003, (36, 200), laid_flat(.88, panel(red, wine, .88, .034, [(.003, .0013, gold)], garden(.88, .34, '#e9c27c', '#fff0ea', '#efb3b6', up=.07, step=.05, size=.024), start=.4)), 3, 13, lining=rose, weigh=w_gown)
    carry('#8a2136', gold, GOLD, wine, gold, at=(-.205, 1.545, -.206))
    tassel((.112, 1.020, .092), red, long=.17)


def lin():
    """The Sword of Mirror Lake: ice blue and silver, a tall crown with a moon in it, straight hair to the hips, a collar cut like clouds, and water along every hem."""
    skin, shade = '#fdeeea', '#deb4b6'
    white, ice, sky, blue, deep = '#f7fafe', '#dbe8f7', '#a6c5ea', '#5c82c6', '#2f4b8c'
    foam, thread = '#eef5fd', '#c4d2e6'
    SAPPHIRE = metal('#3f6fd0', '#dff0ff', '#1a2f6a')
    woman()
    face(jaw=-.32, chin=.12, long=.10, cheek=.35, hollow=-.35, brow=-.45, nose=.86, lips=1.05, taper=.05, wide=.95)
    body_skin(skin, shade, '#11131b')
    hands(skin, shade)
    hairline(skin, shade, '#0d0f17')
    inks = ('#181b23', '#2f3442', '#8591ab')
    hair, top, crown = hair_paint(*inks, shine=.24, low=.60), hair_paint(*inks, shine=.46, seed=4, rim=.24), hair_paint(*inks, shine=.46, seed=2, fine=7, ring=True)
    # Hair ------------------------------------------------------------
    cap(crown, knot=(0, .90, -.43), rise=.018, front=.012, side=.009, part=.75)
    cape = clothes(cape=(.206, .150, 1.400, .012))
    back_hair(hair, cape, n=13, end=.80, wide=.024, seed=63, wave=.004, loose=8, root=.05)
    swept(hair, cape, n=3, wide=.0145, end=1.14, lane=.30, seed=65, cover=.70, root=.08)
    sweep(top, n=21, spread=1.10, bow=.12, seed=64, wide=.0135, nu=3)
    front_locks(hair, clothes(.030, cape=(.200, .142, 1.400, .016), bump=((1.285, .070, .026),)), low=1.02, n=4, wave=.22, seed=67, snug=.012, fan=.7, wide=.0074)
    bangs(top, ((1, .04, .26, .74, -.10, .0072), (1, .05, .38, .92, -.42, .0086), (1, .08, .54, 1.04, -.72, .0090), (1, .02, .15, .44, .10, .0044),
                (-1, .04, .25, .72, -.06, .0070), (-1, .05, .37, .90, -.46, .0086), (-1, .08, .53, 1.03, -.66, .0090), (-1, .02, .14, .42, .12, .0042)), seed=68, air=.010)
    bun(crown, r=.038, y=1.788, z=-.062)
    # The crown: a ring round the knot, five spires before it with a moon in their midst, long pins, and chains at the temples.
    tube('ring-', [(0, 1.768, -.054), (0, 1.778, -.057), (0, 1.796, -.062), (0, 1.804, -.064)], [(.046, .046), (.043, .043), (.044, .044), (.040, .040)], 18, 4, (120, 26), lambda c: mix(SILVER(c), blue, .85 * line(np.mod(c.u * 12, 1) - .5, .10, .06) * line(c.v - .5, .20, .06)), on('head'))
    for i, h in ((0, .118), (1, .090), (2, .062)):
        for q in ((1,) if i == 0 else (1, -1)):
            a = i * .46
            b = np.array([math.sin(a) * .045, 1.788, -.060 + math.cos(a) * .045])
            tip = b + np.array([math.sin(a) * .020, h, -.030 + .006 * i])
            plume([b, b * .62 + tip * .38 + np.array([math.sin(a) * .006, 0, .010]), b * .25 + tip * .75 + np.array([0, 0, .004]), tip], .0125 - .0014 * i, SILVER, mirror=q, side=(math.cos(a), 0, -math.sin(a)), nv=10)
    crescent((0, 1.840, -.002), .026, SILVER, wide=.0085, thick=.0032)
    pebble('gem', (0, 1.840, -.002), np.diag([.0074, .0100, .0050]), (24, 24), SAPPHIRE, on('head'), 9, 6)
    pin(SILVER, 1.800, -.062, .104, .0036)
    for q in (1, -1):
        for i, (x, l) in enumerate(((.104, .058), (.094, .074), (.084, .050))):
            beads((q * x, 1.797, -.062 + .004 * i), l, 7, .0026, SILVER, SAPPHIRE)
        beads((q * .0700, 1.602, -.010), .020, 3, .0026, SILVER, SAPPHIRE)
        ribbon('tails', settle([(q * .022, 1.792, -.098), near(PI - .18, .40, .034), near(PI - .26, .05, .038), (.046, 1.48, -.146), (.054, 1.36, -.156), (.060, 1.20, -.162), (.070, .98, -.164), (.076, .84, -.164)], cape, .022), .0090, lambda c: mix(foam, sky, smooth(.4, 1, c.v)), mirror=q, nv=14, px=(26, 180))
    # Robes -----------------------------------------------------------
    trunk('robe', 1.03, 1.505, .004, (230, 120), torso_paint(ice, skin, shade, 1.392, .042, white), folds=.0012)
    neckline(strip(white, thread, .0078, .0018), .0055, 1.392, .042)
    lapels(('collar1', .60, .30, 1.235, .012, strip(white, thread, .012)),
           ('collar2', .78, .32, 1.180, .013, strip(sky, white, .013, .0018)),
           ('collar3', 1.00, .34, 1.115, .021, strip(blue, foam, .021, .0018, lambda c, k: mix(k, foam, .70 * scroll(c.v * .46, (c.u - .5) * .042, .046, .0110)))))
    nape(rimmed(white, thread), high=1.508, gap=.0145, name='nape-in')
    nape(rimmed(blue, foam), high=1.500, gap=.021)
    cloud_collar((480, 96), lobed('#e9f1fb', blue, 7, sky), lobes=7, deep=.036, reach=(.203, .142), low=1.384, a0=.50, off=.020, lining=sky)
    legs('#e8eef7')
    boots('#eef3fa', '#5c6c92', blue, top=.32)
    water = lambda long: hung(long, waves(blue, foam, rows=5, r=.042, up=.034))
    sleeve('sleeve', [(.86, .056, .100), (.98, .055, .088), (1.13, .047, .060), (1.28, .044, .052), (1.39, .044, .054), (1.445, .034, .045), (1.478, .008, .012)], (220, 230),
           laid_flat(.64, panel(white, sky, .64, .5, [(.008, .008, blue), (.0205, .0013, foam)], water(.64), sides=False, start=.35)),
           end=.86, bag=2.8, slope=1.5, lining='#c8dcf2', start=.088, folds=1.05)
    # A second, shorter pair over them, open like a bell.
    sleeve('cape', [(1.105, .066, .088), (1.17, .061, .077), (1.27, .053, .064), (1.37, .049, .060), (1.43, .042, .053), (1.462, .022, .034), (1.476, .010, .016)], (190, 110), panel(blue, deep, .37, .42, [(.0055, .0045, foam), (.0145, .0011, foam)], lambda c, k, d: mix(k, foam, .55 * scroll(c.u * .46, (1 - c.v) * .37 - .042, .058, .015)), sides=False, start=.1), end=1.105, bag=1.5, slope=.95, lining='#dbe8f7', nv=12, start=.088)
    for q in (1, -1):
        tube('wrist', [(q * .173, 1.06, 0), (q * .173, .97, 0), (q * .173, .915, 0), (q * .173, .908, 0)], [(.031, .034), (.0255, .029), (.0235, .027), (.016, .020)], 10, 4, (48, 48), lambda c: mix(white, SILVER(c), line(c.v - .72, .12, .04)), w_cuff)
    # Three skirts, each shorter than the one beneath: white, blue as deep water, and a veil of ice with a scalloped edge.
    skirt('under', -PI, PI, 1.09, .040, -.012, (400, 150), panel(white, sky, 1.05, 1.5, [(.010, .006, blue), (.021, .0012, foam)], sides=False, start=.35), 54, 14, pleats=(34, .0060), lining='#b3c8e2', weigh=w_gown, fold=.015)
    skirt('coat', .44, TAU - .44, 1.09, .095, .010, (470, 270), panel(sky, deep, .995, 1.45, [(.008, .007, foam), (.0185, .0013, thread)], both(water(.995), scattered(.995, 1.45, foam, r=.0055, every=.10, strength=.55, seed=8)), start=.12), 48, 15, pleats=(11, .006), lining='#8fb1df', weigh=w_gown, fold=.020)
    skirt('veil', .30, TAU - .30, 1.09, .52, .024, (420, 150), panel(white, '#c3d8f1', .57, 1.3, [(.0045, .0038, blue), (.0125, .0010, blue)], lambda c, k, d: mix(k, blue, .60 * scroll(np.arctan2(c.P[..., 0], c.P[..., 2]) * .21, (1 - c.v) * .57 - .060, .078, .021) * smooth(.012, .02, d)), start=.3), 46, 10, pleats=(13, .005), hem=lambda u: -.030 * np.abs(np.sin(np.clip(u, 0, 1) * PI * 11)) ** .6, lining=sky, weigh=w_gown, fold=.018)
    skirt('apron', -.20, .20, 1.09, .26, .018, (76, 200), panel(blue, deep, .84, .11, [(.004, .0032, foam)], water(.84), start=.2), 6, 12, pleats=(9, .001), lining=ice, weigh=w_gown, fold=.010)
    belt('sash', 1.046, 1.144, .0145, (300, 46), lambda c: mix(mix(deep, foam, line(np.abs(c.v - .5) - .43, .026, .02)), '#b9d0ef', .80 * scroll((c.u - .5) * .74, (c.v - .5) * .110, .060, .019)))
    belt('cord', 1.088, 1.101, .0205, (120, 12), lambda c: mix(SILVER(c), sky, .5 * (np.mod(c.u * 46 + c.v, 1) > .55)), nv=4)
    crescent((0, 1.096, .127), .022, SILVER, wide=.0070, thick=.0034, weigh=whole(w_torso, 0, 1.094, .1))
    pebble('gem', (0, 1.099, .126), np.diag([.0090, .0090, .0055]), (24, 24), SAPPHIRE, whole(w_torso, 0, 1.094, .1), 9, 6)
    for x, l in ((-.34, .30), (.36, .22)):
        skirt('sashtail', x - .055, x + .055, 1.090, l, .032, (34, 180), panel(ice, sky, .84, .024, [(.003, .0013, blue)], start=.4), 2, 12, lining=white, weigh=w_gown)
    carry('#2c4684', foam, SILVER, deep, foam, at=(-.205, 1.545, -.206))
    tassel((-.112, 1.020, .094), '#6f95d6', long=.18, bead=metal('#dfeaf6', '#ffffff', '#8fa3c4'))


# The men ----------------------------------------------------------------------
def ragged(n, h, seed=0):
    """A torn hem: teeth of uneven length."""
    return lambda u: h * (np.abs(np.mod(np.clip(u, 0, 1) * n, 1) - .5) * 2 - .5) * (.45 + 1.1 * noise(np.clip(u, 0, 1) * n * .5, 0 * u, seed))


def fur(sheet_, rows, long, wide, paint, down=1, seed=3, lift=.22):
    """Locks of fur laid on a sheet, each row lapping over the next one. `rows` is (how far along the sheet, how many); `down` -1 lets them point the other way."""
    for s in [p for p in PARTS if p.name == sheet_]:
        for r, (v, n) in enumerate(rows):
            for i in range(n):
                k = lambda j: rand(i * 3 + r * 41 + j, seed)
                u, w = np.array((i + .5 + .7 * (k(0) - .5)) / n), np.array(float(v))
                p = s.fn(u, w)
                d = unit(s.fn(u, w) - s.fn(u, w - .10 * down)) if .1 <= v or down < 0 else unit(s.fn(u, w + .10) - p)
                f = normals(s.fn, u, w, 1e-3, 1e-3) * s.side
                side = np.cross(d, f) * .7 * (k(1) - .5)
                l = long * (.65 + .7 * k(2))
                pts = [p - d * .010 - f * .002, p + (d * .42 + f * lift + side * .3) * l, p + (d * .76 + f * lift + side * .75) * l, p + (d + f * .04 + side) * l]
                lock('fur', pts, wide * (.70 + .6 * k(3)), paint, weigh=s.weigh, core=[q - f * .1 for q in pts], nu=2, nv=4, root=.75, peak=.30, body=.62, thick=.40, px=(30, 80))


def trousers(cloth, dark, top=.40, full=1.0):
    """Wide legs of cloth gathered into the boots."""
    k = BUILD.limb * full

    def bumps(u, v):
        return .06 * np.sin(u * TAU * 5 + v * 4) * smooth(.45, 1, v) + .035 * np.sin(u * TAU * 3 + v * 9)
    for q in (1, -1):
        tube('trouser', [(q * .072, .96, 0), (q * .088, .82, .004), (q * .096, .68, .006), (q * .098, .56, .004), (q * .096, .47, -.002), (q * .092, top + .015, -.004), (q * .090, top - .02, -.002)], [(a * k, b * k) for a, b in ((.062, .084), (.080, .090), (.082, .088), (.080, .086), (.078, .084), (.064, .068), (.052, .056))], 14, 14, (90, 110),
             lambda c: mix(cloth, dark, .55 * smooth(.35, .75, noise(c.u * 7, c.v * 5, 4)) + .4 * smooth(.85, 1, c.v)), w_leg, bumps=bumps)


def zigzag(long, at, high, step, thread, dark, girth=None):
    """A woven band of peaks, a line on each side of it, `at` metres above the hem."""
    def fn(c, k, d):
        x = c.x if hasattr(c, 'x') else np.arctan2(c.P[..., 0], c.P[..., 2]) / TAU * girth
        y = (c.y if hasattr(c, 'y') else (1 - c.v) * long) - at
        t = np.abs(np.mod(x / step, 1) - .5) * 2
        k = mix(k, dark, .8 * line(y, high * .80, .003))
        k = mix(k, thread, np.maximum.reduce([line(y - (t - .5) * high * .95, high * .13, .003), line(np.abs(y) - high * .74, high * .075, .002), line(np.hypot((np.mod(x / step + .5, 1) - .5) * step, y - high * .22), high * .12, .002), line(np.hypot((np.mod(x / step, 1) - .5) * step, y + high * .22), high * .12, .002)]))
        return k
    return fn


def bai():
    """A friend of beasts from the bamboo hills: a hide coat with fur on the shoulders over raw linen, plaits with amber, hawk feathers, and boots for rough ground."""
    skin, shade = '#f0ccb0', '#c48e70'
    linen, sand, hide, bark, dark, amber, thread = '#efe6d3', '#cdb78f', '#8d7053', '#624a35', '#35271c', '#d9953c', '#ead7ab'
    moss, fern = '#5d7350', '#3a4d38'
    BRONZE, AMBER = metal('#a87838', '#f6dba2', '#523418'), metal('#d9852c', '#ffe6a8', '#7c3c10')
    TOOTH = lambda c: mix('#d8c6a2', '#fff9ec', smooth(.0, .7, c.v))
    face(jaw=.55, chin=.70, long=.0, cheek=.35, hollow=.05, brow=.55, nose=.97, lips=1.0, taper=.1, wide=.995)
    body_skin(skin, shade, '#21150e')
    hands(skin, shade)
    hairline(skin, shade, '#1c120c')
    inks = ('#281b14', '#4a3424', '#8d6d4a')
    hair, top, crown = hair_paint(*inks, shine=.26, low=.62), hair_paint(*inks, shine=.46, seed=4, rim=.30), hair_paint(*inks, shine=.46, seed=2, fine=7, ring=True)
    # Hair: a thick, wayward tail, plaits at the temples, a leather band ---
    cap(crown, knot=(0, .96, -.28), rise=.017, front=.012, side=.007, part=.3, bind=.37)
    sweep(top, n=27, spread=1.28, bow=.20, seed=71, wide=.0118, nu=3)
    sweep(top, n=13, spread=1.05, bow=.12, seed=72, name='hair-nape', start=-.03, back=True, nu=3, nv=8, wide=.0140)
    tube('bind', [(0, 1.780, -.038), (0, 1.794, -.044), (0, 1.822, -.057), (0, 1.831, -.061)], [(.032, .032), (.030, .030), (.028, .028), (.022, .022)], 12, 4, (80, 28), lambda c: mix(mix(bark, dark, .7 * line(np.mod(c.v * 4, 1) - .5, .16, .1)), BRONZE(c), line(np.abs(c.v - .5) - .36, .07, .04)), on('head'))
    tail(hair, n=15, thin=11, wide=.030, seed=76, spine=[(0, 1.818, -.052), (0, 1.862, -.078), (0, 1.874, -.118), (.004, 1.826, -.156), (.012, 1.715, -.172), (.012, 1.595, -.160), (-.004, 1.470, -.158), (-.016, 1.345, -.174), (-.010, 1.225, -.180), (.006, 1.115, -.170)],
         size=[(0, .018, .018), (.10, .044, .036), (.24, .066, .044), (.44, .078, .044), (.68, .072, .040), (.88, .046, .028), (1, .020, .012)])
    front_locks(hair, clothes(.040, cape=(.238, .160, 1.37, .030)), low=1.33, n=4, wave=1.7, seed=77, snug=.015, fan=1.3, a0=.90, y0=.40)
    bangs(top, ((1, .08, .40, .98, -.44, .0094), (1, .06, .30, .74, -.08, .0080), (1, .12, .55, 1.10, -.18, .0090), (1, .03, .17, .40, .06, .0052),
                (-1, .02, .22, .66, -.02, .0078), (-1, .06, .38, .90, -.30, .0092), (-1, .10, .54, 1.08, -.56, .0092), (-1, -.05, .06, .30, .14, .0046)), seed=78, air=.018)
    strays(top, ((1, [over(.6, .92, .001), over(.8, .80, .012), near(1.0, .66, .036), near(1.14, .52, .040)]), (-1, [over(1.0, .90, .001), over(1.2, .76, .012), near(1.36, .60, .036), near(1.46, .46, .040)]), (-1, [over(.3, .94, .001), over(.5, .86, .014), near(.7, .76, .036), near(.86, .66, .044)])), wide=.0022)
    headband('headband', .335, .0100, (300, 18), lambda c: mix(mix(bark, dark, line(np.abs(c.v - .5) - .42, .06, .03)), thread, .9 * line((np.mod(c.u * 40, 1) - .5) * .5 - (c.v - .5) * np.sign(np.mod(c.u * 20, 1) - .5), .10, .06) * (np.abs(c.v - .5) < .34)), tilt=-.05)
    lies = clothes(.044, cape=(.240, .164, 1.37, .032))
    for q, n, low in ((1, 2, 1.20), (-1, 1, 1.27)):
        for i in range(n):
            path = settle([near(.98 + .14 * i, .30, .020), near(1.12 + .10 * i, .0, .016), (.075 + .010 * i, 1.565, .050 - .012 * i), (.076 + .012 * i, 1.49, .070), (.080 + .012 * i, 1.40, .105), (.082 + .013 * i, low + .10 * i, .118)], lies, .010)
            braid([np.array(p) * (q, 1, 1) for p in path], .0050, top, w_lock, beads_=((.52, AMBER), (.70 + .06 * i, BRONZE), (.96, AMBER)))
    for at, way, l, pale in (((.026, 1.812, -.050), (.62, .62, -.48), .165, '#ead9b8'), ((.030, 1.804, -.056), (.86, .30, -.42), .135, '#c99a5e')):
        feather(at, way, l, .0165, '#3f2b1c', pale, on('head'), face_=(.2, .3, 1))
    pebble('fang', (.0715, 1.578, -.010), np.diag([.0034, .0150, .0034]), (14, 26), TOOTH, on('head'), 7, 6)
    # Clothes ---------------------------------------------------------
    trunk('robe', 1.00, 1.505, .006, (230, 120), torso_paint(hide, skin, shade, 1.330, .056, linen))
    neckline(strip(linen, sand, .0082, .0020), .0076, 1.330, .056, width=.0082)
    lapels(('collar1', .66, .30, 1.205, .015, strip(linen, sand, .015)),
           ('collar2', .92, .34, 1.075, .024, lambda c: mix(mix(fern, thread, line(np.minimum(c.u, 1 - c.u) - .10, .045, .03)), amber, .9 * line((np.mod(c.v * 15, 1) - .5) * .9 - (c.u - .5) * np.sign(np.mod(c.v * 7.5, 1) - .5), .10, .06) * (np.abs(c.u - .5) < .30)), (40, 170)))
    # Fangs on a cord, on the bare chest.
    for i in range(-3, 4):
        x, y, z = torso(np.array(i * .17), np.array(1.392 + .010 * i * i / 3), .008)
        pebble('fang', (float(x), float(y) - .012, float(z)), [np.array([.0040, 0, 0]), np.array([0, .0150 - .0015 * abs(i), .002]), np.array([0, 0, .0040])], (14, 26), TOOTH, whole(w_torso, x, y, z), 7, 6)
    tube('thread', [tuple(torso(np.array(a), np.array(1.402 + .080 * (abs(a) / .95) ** 1.4), .0075)) for a in np.linspace(-.95, .95, 15)], [.0018] * 15, 5, 24, (10, 60), flat(dark), w_torso, ink=False)
    legs(dark)
    trousers('#6b4d33', '#3f2b1b', top=.40, full=1.06)
    boots('#5d3f28', '#2a1b11', thread, top=.44, wrap=sand)
    sleeve('sleeve', [(1.055, .060, .068), (1.12, .062, .072), (1.21, .057, .066), (1.31, .055, .064), (1.40, .054, .067), (1.445, .042, .056), (1.478, .016, .028)], (180, 150), panel(linen, '#e0cfa9', .44, .4, [(.006, .0035, sand)], zigzag(.44, .235, .022, .030, amber, bark, .40), sides=False), end=1.055, bag=1.15, slope=.35, lining=sand, nv=14)
    for q in (1, -1):
        tube('bracer', [(q * .174, 1.088, 0), (q * .174, 1.078, 0), (q * .174, 1.01, 0), (q * .174, .945, .001), (q * .174, .908, .002), (q * .174, .900, .002)], [(.043, .047), (.046, .051), (.041, .046), (.032, .037), (.031, .036), (.019, .024)], 14, 8, (100, 90),
             lambda c: mix(mix(bark, dark, .55 * noise(c.u * 8, c.v * 6, 5)), thread, np.maximum(line(np.abs(c.v - .52) - .37, .018, .015), .9 * line(np.abs(np.mod(c.u + .25, 1) - .5) * 6 - np.abs(np.mod(c.v * 5, 1) - .5) * .9, .10, .06) * line(c.v - .52, .32, .02))), w_cuff)
        tube('band', [(q * .174, 1.000, 0), (q * .174, .990, 0), (q * .174, .974, 0), (q * .174, .964, 0)], [(.0405, .0455), (.0425, .0475), (.0405, .0455), (.0375, .0425)], 14, 4, (70, 16), BRONZE, w_cuff)
    pelt = lambda c: mix(mix('#a48f70', '#e3d7bf', smooth(-.05, .55, c.v)), '#f7f0df', .8 * smooth(.45, 1, c.v))
    # The hide coat: knee-long, split in front, a woven band above its torn hem; under it a linen shirt.
    skirt('under', -PI, PI, 1.00, .47, -.010, (320, 90), panel(linen, '#dcc79c', .53, 1.3, [(.007, .004, sand)], sides=False), 42, 9, pleats=(17, .006), hem=ragged(17, .030, 3), lining='#a88f66')
    skirt('coat', .42, TAU - .42, 1.00, .36, .008, (440, 160), panel(hide, bark, .64, 1.25, [(.007, .006, dark), (.018, .0016, thread)], zigzag(.64, .072, .040, .062, thread, dark, 1.35)), 46, 11, pleats=(9, .008), hem=ragged(21, .026, 5), lining='#5a3c26')
    skirt('apron', -.30, .26, 1.00, .29, .016, (110, 170), laid_flat(.71, panel(moss, fern, .71, .16, [(.005, .0040, thread)], both(zigzag(.71, .110, .034, .050, amber, dark), zigzag(.71, .195, .024, .036, thread, fern)))), 9, 12, pleats=(5, .003), hem=lambda u: -.045 * (1 - np.abs(np.clip(u, 0, 1) * 2 - 1)), lining=dark)
    # A pelt over the shoulders.
    mantle('mantle', (260, 56), lambda c: mix('#8f744f', '#c9b08a', noise(c.u * 30, c.v * 5, 3)), .50, reach=(.226, .150), low=1.405, point=.045, off=.020, lining='#6d5638', hold=(.72, .40), rim=(.05, .16))
    fur('mantle', [(.99, 84), (.84, 74), (.68, 64), (.52, 54), (.36, 42)], .062, .0088, pelt, seed=21, lift=.26)
    # Belts, bags and a wolf's tail ------------------------------------
    belt('sash', .985, 1.104, .018, (260, 42), lambda c: mix(mix(bark, dark, .6 * noise(c.u * 20, c.v * 3, 8)), thread, np.maximum(line(np.abs(c.v - .5) - .40, .022, .02), .85 * line(np.abs(np.mod(c.u * 24, 1) - .5) - np.abs(c.v - .5) * .9, .05, .04) * line(c.v - .5, .28, .02))))
    belt('belt2', 1.028, 1.054, .025, (200, 14), lambda c: mix(amber, bark, .85 * (np.mod(c.u * 60 + c.v * 1.0, 1) > .5)), nv=4)
    ball('buckle', (0, 1.044, .134), (.028, .028, .010), 14, 8, (48, 48), BRONZE, on('hips'))
    ball('stone', (0, 1.044, .144), (.0125, .0125, .008), 9, 6, (24, 24), AMBER, on('hips'))
    pouch(.150, .948, .098, .036, bark, thread, .85)
    pouch(-.160, .960, .078, .029, '#8a5f3a', thread, -1.0)
    w = lambda p: w_skirt(np.broadcast_to(np.array([-.095, .86, .13]), p.shape))
    line_ = even([(-.100, 1.000, .122), (-.104, .930, .150), (-.108, .840, .166), (-.106, .740, .172), (-.100, .655, .170)])
    for i in range(64):
        t = .02 + .86 * i / 63
        p, d, a = line_(np.array(t)), unit(line_(np.array(t + .05)) - line_(np.array(t))), i * 2.4
        f = np.cross(d, (1., 0, 0)) * math.sin(a) + np.array([1., 0, 0]) * math.cos(a)
        l = .085 * (.5 + .9 * math.sin(PI * min(1, t * 1.05)))
        pts = [p, p + (d * .5 + f * .26) * l, p + (d * .85 + f * .26) * l, p + (d * 1.12 + f * .10) * l]
        lock('fur', pts, .0092, pelt, weigh=w, core=[q - f * .1 for q in pts], nu=2, nv=4, root=.6, peak=.4, thick=.4, px=(30, 80))
    tassel((.108, .985, .116), amber, long=.13, bead=AMBER)


def yan():
    """An exile who lives by the rift: black over dried-blood red, wild dark-red hair, one iron shoulder, half a cloak, and linen wound round his forearms."""
    skin, shade = '#f4e2dc', '#bf9296'
    pitch, plum, wine, blood, ash, ember = '#241b27', '#3d2c40', '#601d2b', '#c43a49', '#c9bfbd', '#ee6a44'
    IRON, BRASS = metal('#4b4754', '#c3bfd2', '#1b1921'), metal('#9a6a42', '#efc794', '#46281a')
    CARNELIAN = metal('#c42f36', '#ffc7a8', '#5a0f16')
    face(jaw=.35, chin=.55, long=.25, cheek=.75, hollow=.65, brow=.75, nose=1.0, lips=.95, taper=.30, fore=.10, wide=.975)
    body_skin(skin, shade, '#1c0d10')
    hands(skin, shade)
    hairline(skin, shade, '#19090d')
    inks = ('#260e14', '#4c1a23', '#93434a')
    hair, top, crown = hair_paint(*inks, shine=.24, low=.62), hair_paint(*inks, shine=.46, seed=4, rim=.30), hair_paint(*inks, shine=.46, seed=2, fine=7, ring=True)
    # Hair: never combed for long ---------------------------------------
    cap(crown, knot=(0, .91, -.41), rise=.020, front=.012, side=.010, part=.25)
    coat = clothes(.030)
    back_hair(hair, coat, n=13, end=1.02, wide=.028, seed=83, wave=.024, loose=11, root=.06)
    swept(hair, coat, n=4, wide=.0165, end=1.18, lane=.32, seed=85, cover=.35, root=.08)
    sweep(top, n=27, spread=1.14, bow=.28, seed=84, wide=.0120, nu=3, off=.006)
    front_locks(hair, clothes(.036, cape=(.236, .156, 1.34, .024)), low=1.24, n=5, wave=1.9, seed=87, snug=.018, fan=1.4)
    bangs(top, ((1, .06, .34, .90, -.50, .0092), (1, .04, .24, .60, -.04, .0078), (1, .10, .50, 1.06, -.70, .0094), (1, .01, .12, .28, .02, .0050),
                (-1, .06, .36, .96, -.66, .0096), (-1, .03, .20, .52, -.20, .0074), (-1, .10, .52, 1.08, -.36, .0094), (-1, -.03, .07, .20, .12, .0044)), seed=88, air=.020)
    # Points that stand off the crown and the back of the head.
    strays(top, [(q, [over(a, .88, .001), over(a + .10, .74, .014), near(a + .22, .56, .044 + .012 * k), near(a + .34, .34, .062 + .014 * k)]) for q, a, k in ((1, .95, 0), (1, 1.55, 1), (1, 2.15, .4), (1, 2.75, 1), (-1, 1.15, 1), (-1, 1.75, .2), (-1, 2.35, 1), (-1, 2.95, .5))], wide=.0068, root=.12)
    bun(crown, r=.030, y=1.786, z=-.056)
    tube('crown', [(0, 1.764, -.050), (0, 1.776, -.053), (0, 1.798, -.060), (0, 1.804, -.062)], [(.038, .038), (.035, .035), (.036, .036), (.031, .031)], 12, 4, (90, 28), lambda c: mix(IRON(c), CARNELIAN(c), line(np.mod(c.u * 6, 1) - .5, .12, .06) * line(c.v - .5, .22, .08)), on('head'))
    pin(IRON, 1.790, -.057, .084, .0040)
    for q in (1, -1):
        ribbon('tails', settle([(q * .020, 1.790, -.090), near(PI - .22, .36, .040), near(PI - .32, .0, .044), (.056, 1.46, -.140), (.068, 1.32, -.156), (.080, 1.14 + .07 * q, -.160)], coat, .026), .0080, flat(blood), mirror=q)
    pebble('ring-', (.0705, 1.592, -.010), np.diag([.0022, .0070, .0070]), (14, 14), IRON, on('head'), 7, 5)
    # Clothes ---------------------------------------------------------
    trunk('robe', 1.00, 1.505, .006, (230, 120), torso_paint(pitch, skin, shade, 1.318, .052, wine))
    neckline(strip(blood, wine, .0082, .0020), .0076, 1.318, .052, width=.0082)
    lapels(('collar1', .66, .28, 1.215, .015, strip(wine, blood, .015)),
           ('collar2', .94, .32, 1.075, .025, strip(plum, ember, .025, .0016, lambda c, k: mix(k, blood, .60 * scroll(c.v * .46, (c.u - .5) * .050, .056, .0140))), (40, 170)))
    legs('#1b151d')
    trousers('#2c212f', '#171019', top=.40, full=1.0)
    boots('#241c25', '#0e0b0f', '#8d8798', top=.44, wrap='#5b5362')
    snug = [(1.02, .036, .040), (1.13, .041, .045), (1.17, .042, .047), (1.28, .047, .054), (1.37, .050, .060), (1.42, .046, .058), (1.45, .036, .049), (1.476, .014, .026)]
    sleeve('arm', snug, (110, 110), lambda c: mix(mix(wine, plum, .5 * smooth(.35, .7, noise(c.u * 5, c.v * 6, 2))), '#1c1018', .7 * line(np.abs(np.mod(c.u + .25, 1) - .5) - .16, .012, .012)), end=1.02, slope=.0, lining=None, nu=12, nv=11, folds=.5)
    sleeve('sleeve', [(1.160, .074, .088), (1.22, .066, .078), (1.30, .059, .070), (1.39, .055, .069), (1.445, .043, .057), (1.478, .016, .028)], (180, 120), panel(pitch, plum, .32, .44, [(.0055, .0030, ember), (.014, .0010, blood)], sides=False, start=.2), end=1.160, bag=1.45, slope=.65, lining=wine, nv=11)
    # Linen wound round the forearms, its loose ends flying.
    for q in (1, -1):
        wound = lambda c: mix(mix(ash, '#8d8084', .75 * line(np.mod(c.v * 7 + c.u, 1) - .5, .10, .12)), '#a8545a', .55 * smooth(.62, .80, noise(c.u * 4 + (.3 if c.P[..., 0].mean() > 0 else 2), c.v * 4, 9)))
        tube('linen', [(q * .174, 1.105, 0), (q * .174, 1.095, 0), (q * .174, 1.02, 0), (q * .174, .945, .001), (q * .174, .900, .002), (q * .174, .893, .002)], [(.038, .042), (.043, .048), (.040, .045), (.031, .036), (.030, .035), (.019, .024)], 16, 14, (100, 110), wound, w_cuff, bumps=lambda u, v: .045 * np.abs(np.mod(v * 7 + u, 1) - .5))
        ribbon('band-', [(q * .206, .985, -.012), (q * .216, .945, -.030), (q * .218, .895, -.046), (q * .212, .840, -.060)], .0090, wound, weigh=w_cuff, nv=7, px=(24, 70))
    # Half a cloak hangs from the right shoulder, torn at its rim.
    mantle('mantle', (230, 110), lambda c: mix(mix(mix(pitch, wine, .55 * smooth(.2, 1, c.v)), plum, .4 * noise(c.u * 9, c.v * 4, 6)), ember, line(c.v - .965, .010, .008)), PI - .55, a1=TAU - .42, reach=(.246, .176), low=1.235, point=.040, off=.024, lining=blood, nu=30, nv=10, hold=(.62, .30), rim=(.05, .17))
    band('strap', [(.62, 1.130), (.40, 1.20), (.10, 1.30), (-.30, 1.40), (-.72, 1.465), (-1.2, 1.488), (-1.9, 1.470), (-2.45, 1.40), (-2.75, 1.28), (-3.05, 1.14)], .0125, .020, (24, 260), lambda c: mix(mix('#2b2029', '#120d12', line(np.abs(c.u - .5) - .42, .06, .04)), IRON(c), line(np.hypot((np.mod(c.v * 20, 1) - .5) * 1.3, c.u - .5), .16, .08)), n=30, across=1)
    ball('clasp', tuple(torso(np.array(-.62), np.array(1.452), .032)), (.0200, .0200, .0090), 12, 7, (40, 40), lambda c: mix(IRON(c), CARNELIAN(c), smooth(.30, .22, np.hypot(np.mod(c.u + .5, 1) - .5, 0) * 0 + np.abs(c.v - 1) * 0 + np.hypot(c.P[..., 0] - c.P[..., 0].mean(), c.P[..., 1] - c.P[..., 1].mean()) / .045)), whole(w_torso, *torso(np.array(-.62), np.array(1.452), .03)))
    # Three plates of iron over the left one.
    def lame(i):
        t0, t1, r = ((-.62, .74, .094), (.56, 1.20, .092), (1.02, 1.64, .087))[i]

        def fn(u, v):
            f, t = (u * 2 - 1) * (1.18 - .10 * i), t0 + (t1 - t0) * v
            k = r * (1 + .10 * smooth(.72, 1, v)) * (1 - .10 * np.abs(u * 2 - 1) ** 6)
            return arr(.150 + np.sin(t) * k * np.cos(f * .55), 1.405 + np.cos(t) * k * np.cos(f * .80) * .96, np.sin(f) * k * 1.02 - .004)
        return fn
    steel = lambda c: mix(mix(IRON(c), '#2a2631', .5 * smooth(.45, .75, noise(c.u * 7, c.v * 3, 4))), BRASS(c), np.maximum(line(c.v - .955, .040, .02), line(np.hypot((np.mod(c.u * 6, 1) - .5) * .9, (c.v - .82) * .8), .10, .05)))
    for i in (2, 1, 0):
        grid('lame', lame(i), 14, 6, (120, 60), steel, on('halfL'), out='axis')
        grid('lame-lining', lambda u, v, f=lame(i): f(u, v) - arr(.004, .004, 0), 8, 3, (30, 16), flat('#17141b'), on('halfL'), out='in', ink=False)
    tube('spine', [(.150, 1.500, -.052), (.150, 1.506, -.020), (.150, 1.508, .012), (.150, 1.500, .046)], [(.0050, .0065), (.0085, .0120), (.0085, .0120), (.0050, .0065)], 8, 7, (30, 60), IRON, on('halfL'))
    for z, h in ((-.030, .040), (-.002, .052), (.026, .040)):
        tube('spike', [(.152, 1.506, z), (.160, 1.506 + h * .55, z), (.172, 1.506 + h, z - .003)], [.0088, .0056, .0004], 7, 4, (24, 34), IRON, on('halfL'))
    # A long coat in torn gores over dark-red pleats.
    skirt('under', -PI, PI, 1.00, .30, -.010, (330, 110), panel(wine, '#3a111c', .70, 1.4, [(.005, .0030, blood)], sides=False), 44, 11, pleats=(20, .007), hem=ragged(20, .040, 4), lining='#250b12')
    cinders = scattered(.95, .60, ember, r=.0038, every=.060, strength=.8, seed=6)
    for i, (a, b) in enumerate([(.16, 1.02), (.92, 1.92), (1.82, 2.62), (2.50, 3.78)]):
        back = i == 3
        for q in ((1,) if back else (1, -1)):
            lo, hi = (a, b) if q > 0 else (-b, -a)
            skirt('goreback' if back else 'gore', lo, hi, 1.01, .150 - .030 * (i % 2), .008 + .008 * (i % 2) + .002 * (q > 0), (190, 220) if back else (130, 220), panel(pitch, wine, .86, .42 if back else .28, [(.0036, .0022, ember), (.012, .0010, blood)], cinders, start=.45), 16 if back else 11, 12, pleats=(11, .005), hem=ragged(7 if back else 5, .060, 7 + i), lining=blood)
    belt('sash', .985, 1.110, .018, (280, 44), lambda c: mix(mix(blood, wine, .75 * smooth(.35, .7, noise(c.u * 26, c.v * 5, 3))), '#2a0f16', .7 * line(np.mod(c.v * 5 + .3 * np.sin(c.u * 40), 1) - .5, .05, .1)))
    belt('belt2', 1.024, 1.066, .025, (240, 20), lambda c: mix(mix('#2b2029', '#120d12', line(np.abs(c.v - .5) - .40, .05, .04)), IRON(c), line(np.maximum(np.abs(np.mod(c.u * 18, 1) - .5) * .9, np.abs(c.v - .5)), .24, .06)), nv=4)
    ball('buckle', (0, 1.045, .136), (.030, .026, .010), 14, 8, (48, 48), IRON, on('hips'))
    ball('stone', (0, 1.045, .146), (.0110, .0140, .008), 9, 6, (24, 24), CARNELIAN, on('hips'))
    hang = lambda p: w_skirt(np.broadcast_to(np.array([-.12, .90, .12]), p.shape))
    chain([(-.050, 1.030, .140), (-.080, .965, .158), (-.120, .950, .150), (-.150, .985, .118), (-.158, 1.030, .098)], .0068, 17, IRON, hang)
    for x, l, k in ((.46, .52, 0), (.62, .40, 1)):
        skirt('sashtail', x - .085, x + .085, 1.03, l, .034 + k * .004, (36, 170), panel(blood, wine, .62, .036, [(.003, .0012, ember)], start=.3), 3, 10, hem=ragged(2, .05, k + 2), lining=wine)


# The sect ---------------------------------------------------------------------
def crowd():
    """People seen many at a time are cut from coarser sheets."""
    THRIFT.k = .74


def novice():
    """A disciple: white and teal, the hair tied up under a plain ring, a sword on the back."""
    skin, shade = '#fae3d6', '#d9a898'
    white, mist, teal, deep, slate = '#eff4f0', '#c9ddd8', '#4a8f94', '#2a5f68', '#48606a'
    crowd()
    face(jaw=.30, chin=.60, long=-.05, cheek=.15, hollow=-.10, brow=.20, nose=.95, wide=1.0)
    body_skin(skin, shade, '#181416')
    hands(skin, shade)
    hairline(skin, shade, '#131012')
    inks = ('#1f1a1c', '#3a3335', '#786c6c')
    hair, top, crown = hair_paint(*inks, shine=.24, low=.62), hair_paint(*inks, shine=.46, seed=4, rim=.28), hair_paint(*inks, shine=.46, seed=2, fine=7, ring=True)
    cap(crown, rise=.018, front=.010, bind=.37)
    bun(crown, r=.034)
    tube('crown', [(0, 1.772, -.052), (0, 1.784, -.056), (0, 1.804, -.062), (0, 1.810, -.063)], [(.041, .041), (.038, .038), (.039, .039), (.034, .034)], 14, 4, (64, 24), lambda c: mix(SILVER(c), teal, .8 * line(c.v - .5, .16, .06)), on('head'))
    pin(SILVER, 1.796, -.059, .070, .0036)
    coat = clothes(.024)
    back_hair(hair, coat, n=9, end=1.02, bind=.37, seed=93, loose=3, root=.08)
    swept(hair, coat, n=2, wide=.0165, end=1.24, lane=.32, seed=95, cover=.30, root=.08)
    front_locks(hair, clothes(.030), low=1.22, n=3, seed=97, snug=.0080)
    sweep(top, n=11, spread=.90, bow=.16, seed=94)
    headband('headband', .330, .0105, (260, 16), lambda c: mix(teal, white, line(np.abs(c.v - .5) - .40, .06, .04)), tilt=-.05)
    trunk('robe', 1.00, 1.505, .004, (210, 110), torso_paint(white, skin, shade, 1.392, .040, '#fbfcfa'))
    neckline(strip('#fbfcfa', mist, .0078, .0020), .0055, 1.392, .040)
    lapels(('collar1', .62, .32, 1.200, .014, strip('#fbfcfa', mist, .014)),
           ('collar2', .92, .34, 1.080, .022, strip(teal, white, .022, .0018, lambda c, k: mix(k, mist, .55 * scroll(c.v * .46, (c.u - .5) * .044, .050, .0115)))))
    legs('#dbe6e2')
    boots('#3b4d55', '#1d282d', teal, top=.36)
    sleeve('sleeve', [(.92, .055, .078), (1.02, .056, .070), (1.15, .051, .058), (1.30, .052, .062), (1.40, .053, .066), (1.445, .042, .056), (1.478, .016, .028)], (170, 170), panel(white, mist, .58, .4, [(.011, .011, teal), (.0265, .0014, deep)], sides=False), end=.92, bag=2.2, slope=1.15, lining='#9fbcba')
    for q in (1, -1):
        tube('wrist', [(q * .173, 1.06, 0), (q * .173, .97, 0), (q * .173, .915, 0), (q * .173, .908, 0)], [(.036, .040), (.030, .034), (.028, .032), (.018, .023)], 10, 4, (40, 40), flat(slate), w_cuff)
    skirt('under', -PI, PI, 1.00, .085, -.014, (280, 100), panel(slate, '#35494f', .92, 1.5, [(.008, .004, teal)], sides=False), 40, 11, pleats=(18, .007), lining='#2c3d43')
    skirt('coat', .46, TAU - .46, 1.00, .145, .004, (380, 180), panel(white, mist, .86, 1.4, [(.010, .009, teal), (.0225, .0014, deep)], clouds(teal, .86, .11, .030, .092, .75), start=.45), 44, 12, pleats=(11, .008), lining='#a9c6c2')
    skirt('apron', -.34, .34, 1.00, .26, .010, (90, 160), panel(teal, deep, .74, .15, [(.005, .004, white)], clouds(mist, .74, .060, .018, .055, .85), start=.2), 9, 11, pleats=(9, .003), lining=mist)
    belt('sash', .990, 1.106, .017, (240, 40), lambda c: mix(mix(deep, teal, line(np.abs(c.v - .5) - .42, .05, .03)), mist, .75 * scroll((c.u - .5) * .86, (c.v - .5) * .125, .064, .019)))
    belt('cord', 1.040, 1.057, .024, (120, 12), lambda c: mix(white, teal, .8 * (np.mod(c.u * 46 + c.v, 1) > .55)), nv=4)
    ball('buckle', (0, 1.048, .129), (.018, .018, .009), 10, 7, (32, 32), JADE, on('hips'))
    carry('#33464e', teal, SILVER, deep, white)
    tassel((.114, .985, .112), teal)


def maid():
    """A disciple: teal over white, two small knots of hair with ribbons, a sword on the back."""
    skin, shade = '#ffeae0', '#e6b1a4'
    white, mist, teal, deep, slate = '#f5f8f4', '#cfe3dd', '#58a0a2', '#2c666e', '#4c6670'
    crowd()
    woman()
    face(jaw=-.36, chin=.16, long=-.08, cheek=.20, hollow=-.60, brow=-.65, nose=.80, lips=1.2, taper=-.05, wide=.965)
    body_skin(skin, shade, '#1a1514')
    hands(skin, shade)
    hairline(skin, shade, '#151110')
    inks = ('#211b1c', '#3e3537', '#85777a')
    hair, top, crown = hair_paint(*inks, shine=.24, low=.62), hair_paint(*inks, shine=.46, seed=4, rim=.24), hair_paint(*inks, shine=.46, seed=2, fine=7, ring=True)
    cap(crown, knot=(0, .90, -.43), rise=.019, front=.012, side=.011, part=.75)
    coat = clothes(.022)
    back_hair(hair, coat, n=9, end=1.00, wide=.028, seed=103, loose=3, root=.05)
    swept(hair, coat, n=2, wide=.0160, end=1.20, lane=.30, seed=105, cover=.75, root=.08)
    sweep(top, n=15, spread=1.10, bow=.16, seed=104, wide=.0165, nu=3)
    front_locks(hair, clothes(.028, bump=((1.285, .070, .026),)), low=1.20, n=3, wave=1.0, seed=107, snug=.013, fan=1.1, wide=.0066)
    bangs(top, ((1, .04, .26, .74, -.16, .0080), (1, .05, .40, .94, -.46, .0088), (1, .02, .12, .38, .08, .0046), (-1, .04, .25, .72, -.10, .0078), (-1, .05, .39, .92, -.50, .0088), (-1, .02, .11, .34, .12, .0044)), seed=108, air=.011)
    for q in (1, -1):
        ball('bun', (q * .046, 1.768, -.052), (.030, .029, .030), 12, 8, (90, 56), crown, on('head'))
        tube('ring-', [(q * (.046 + .030 * math.cos(a)), 1.752 + .0070 * math.cos(a), -.052 + .030 * math.sin(a)) for a in np.linspace(0, TAU, 13)], [.0040] * 13, 6, 14, (12, 60), flat(teal), on('head'), side=(0, 1, 0), ink=False)
        blossom((q * .062, 1.752, -.020), .0135, (q * .5, .4, .8), '#fbfffc', '#9fd6cc', turn=.3 * q)
        ribbon('tails', rest(settle([(q * .050, 1.752, -.082), near(PI - .42, .36, .030), near(PI - .50, .02, .034), (.074, 1.47, -.126), (.080, 1.34, -.140), (.086, 1.18, -.146)], coat, .027), .0125), .0085, lambda c: mix(teal, white, smooth(.7, 1, c.v)), mirror=q)
        beads((q * .0700, 1.602, -.010), .008, 1, .0030, JADE, None)
    trunk('robe', 1.03, 1.505, .004, (210, 110), torso_paint(mist, skin, shade, 1.385, .044, white), folds=.0013)
    neckline(strip(white, '#d5e2dc', .0078, .0018), .0055, 1.385, .044)
    lapels(('collar1', .62, .30, 1.220, .012, strip(white, '#d5e2dc', .012)),
           ('collar2', .98, .34, 1.115, .022, strip(teal, white, .022, .0018, lambda c, k: mix(k, mist, .60 * scroll(c.v * .46, (c.u - .5) * .044, .050, .0115)))))
    nape(rimmed(white, '#d5e2dc'), high=1.508, gap=.0145, name='nape-in')
    nape(rimmed(teal, white), high=1.500, gap=.021)
    legs('#e6eeea')
    boots('#e8efe9', '#5a7378', teal, top=.30)
    sleeve('sleeve', [(.90, .054, .088), (1.00, .053, .078), (1.14, .046, .059), (1.28, .044, .052), (1.39, .045, .055), (1.445, .034, .045), (1.478, .008, .012)], (190, 180), laid_flat(.58, panel(mist, white, .58, .5, [(.010, .010, teal), (.0245, .0013, deep)], sides=False, start=.25)), end=.90, bag=2.4, slope=1.25, lining='#b9d6d0', start=.088)
    for q in (1, -1):
        tube('wrist', [(q * .173, 1.06, 0), (q * .173, .97, 0), (q * .173, .915, 0), (q * .173, .908, 0)], [(.031, .034), (.0255, .029), (.0235, .027), (.016, .020)], 10, 4, (40, 40), flat(white), w_cuff)
    skirt('under', -PI, PI, 1.09, .050, -.010, (340, 130), panel(white, '#a9d0cc', 1.04, 1.5, [(.010, .007, teal)], sides=False, start=.35), 50, 13, pleats=(26, .0064), lining='#8fb3b0', weigh=w_gown, fold=.016)
    skirt('coat', .56, TAU - .56, 1.09, .110, .015, (400, 210), panel(teal, deep, .98, 1.42, [(.008, .007, white), (.0185, .0013, mist)], clouds(mist, .98, .11, .030, .092, .75), start=.35), 44, 13, pleats=(11, .006), lining=mist, weigh=w_gown, fold=.022)
    belt('sash', 1.048, 1.142, .0130, (240, 40), lambda c: mix(mix(white, teal, line(np.abs(c.v - .5) - .43, .035, .02)), teal, .75 * scroll((c.u - .5) * .74, (c.v - .5) * .105, .060, .017)))
    belt('cord', 1.088, 1.102, .0190, (120, 12), lambda c: mix(deep, mist, .7 * (np.mod(c.u * 46 + c.v, 1) > .55)), nv=4)
    bow((0, 1.094, .108), .040, lambda c: mix(teal, white, .8 * line(np.minimum(c.u, 1 - c.u), .06, .05)), whole(w_torso, 0, 1.094, .1))
    carry('#33464e', teal, SILVER, deep, white, at=(-.205, 1.545, -.206))
    tassel((.112, 1.020, .092), teal)


if __name__ == '__main__':
    make({'sister': (sister, '#c0a09e'), 'shen': (shen, '#7c9a94'), 'lin': (lin, '#93a6cc'), 'bai': (bai, '#8a6f58'), 'yan': (yan, '#5e4650'), 'novice': (novice, '#8aa3a4'), 'maid': (maid, '#8fa9a6')})
