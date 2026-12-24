"""Makes the people: three looks for the hero and the demon cultivator.

    blender -b --factory-startup --python art/hero.py -- src/assets/hero-cloud.glb cloud

Looks: cloud (white and sky blue), night (black and gold), blade (black and white swordsman), demon (silver and maroon).
Set DRAFT=1 for a quick, grainy version. The game paints the eyes and mouth itself, in src/entities/figure.ts.
Everybody else is made by art/folk.py, from the same pieces.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from robe import *  # noqa: E402,F403
from robe import HY, LINE, TAU, math, np  # noqa: E402

PI = math.pi
GOLD = metal('#c79c44', '#f8e6a8', '#74501e')
SILVER = metal('#aeb9c6', '#ffffff', '#5b6780')
JADE = metal('#3fae97', '#d6fff2', '#1b5f58', GEM)


# Paint ------------------------------------------------------------------------
def silk(c, k, wide, long, strength, step=.105):
    """Clouds woven into the cloth, seen only as a change of sheen."""
    y = c.v * long
    row = np.floor(y / step)
    m = scroll((c.u - .5) * wide + np.mod(row, 2) * step / 2, y - (row + .5) * step, step, step * .27)
    return k * (1 - strength * m)[..., None]


def panel(base, fade, long, wide, lines=(), motif=None, sides=True, hem=True, weave=.016, start=.45, woven=.05):
    """Cloth with a change of tone towards the hem and lines along its open rims.

    `lines` is rows of (distance from the rim, half-width, colour), in metres. `motif` paints last: (page, colour, distance) to colour.
    """
    def fn(c):
        k = mix(base, fade, smooth(start, 1, c.v))
        k = k * (1 + weave * (noise(c.u * wide * 240, c.v * long * 60, 4) - .5))[..., None]
        if woven:
            k = silk(c, k, wide, long, woven)
        d = np.full(c.u.shape, 9.)
        if sides:
            d = np.minimum(d, np.minimum(c.u, 1 - c.u) * wide)
        if hem:
            d = np.minimum(d, (1 - c.v) * long)
        for at, w, h in lines:
            k = mix(k, h, line(d - at, w, .003))
        return motif(c, k, d) if motif else k
    return fn


def strip(base, rim, wide, w=.0035, motif=None):
    """A lapel or ribbon with a line down each rim."""
    def fn(c):
        k = mix(base, rim, line(np.minimum(c.u, 1 - c.u) * wide * 2 - .0045, w, .002))
        return motif(c, k) if motif else k
    return fn


def clouds(colour, long, step=.085, r=.026, up=.075, strength=.85):
    """A row of clouds a little above the hem."""
    def fn(c, k, d):
        a = np.arctan2(c.P[..., 0], c.P[..., 2])
        return mix(k, colour, strength * scroll(a * .24, (1 - c.v) * long - up, step, r) * smooth(.012, .02, d))
    return fn


def throat(y, deep, half):
    """Half the width of the open throat at a height, in metres: straight down from beside the neck to its point."""
    return half * np.clip((np.asarray(y, float) - deep) / (1.480 - deep), 0, 1)


def torso_paint(cloth, skin, shade, deep=1.375, half=.041, inner='#f1eee8'):
    """The trunk: cloth, the inner shirt inside the collar, and smooth bare skin at the throat, which `neckline` borders."""
    def fn(c):
        a, x, y = np.abs(np.arctan2(c.P[..., 0], c.P[..., 2])), np.abs(c.P[..., 0]), c.P[..., 1]
        k = mix(cloth, inner, smooth(.03, -.03, a - .95 * (y - 1.20) / .30) * (y > 1.20))
        past = x - throat(y, deep, half)
        # The collarbones rise from the pit of the throat; the collar throws a thin shadow.
        bone = line(y - 1.447 - .35 * x, .0015, .012) * smooth(.004, .013, x) * .30 + .26 * np.exp(-(x / .006) ** 2 - ((y - 1.446) / .010) ** 2)
        bare = mix(skin, shade, np.maximum(bone, .50 * smooth(-.0065, .0005, past)))
        # Skin runs on beneath the band: the page is saved small, which would smear it into white cloth.
        return mix(k, bare, smooth(.0068, .0050, past) * (c.P[..., 2] > 0) * (y > deep - .006))
    return fn


# Pieces -----------------------------------------------------------------------
def carry(base, vine, fitting, belt_, rim, at=(-.215, 1.550, -.222)):
    """The sword's sheath on the back, lacquered and shod with metal, and the belt it hangs from. Call it once everything above the waist is on."""
    def lacquer(c):
        d = (c.P - np.array(at)) @ SLUNG
        k = mix(base, rgb(base) * .72, smooth(.2, 1.1, d))
        k = mix(k, vine, .75 * scroll(d, (np.mod(c.u * 2, 1) - .5) * .060, .052, .0125) * smooth(.20, .22, d) * smooth(1.03, 1.01, d))
        shod = np.max([smooth(.198, .195, d), smooth(1.040, 1.043, d)] + [line(d - q, .0125, .002) for q in (.375, .735)], axis=0)
        k = mix(k, fitting(c), shod)
        # Fine lines set the fittings off, and the mouth is dark.
        edge = np.max([line(d - q, .0013, .002) for q in (.166, .197, .3625, .3875, .7225, .7475, 1.041, 1.068)], axis=0)
        return mix(mix(k, rgb(base) * .25, .8 * edge), '#0c0e12', smooth(.06, .03, c.v))
    scabbard(at, (70, 300), lacquer)
    baldric((16, 260), strip(belt_, rim, .0105, .0016, lambda c, k: mix(k, rim, .55 * line(np.abs(np.mod(c.v * 72, 1) - .5) + np.abs(c.u - .5) * 1.1 - .28, .05, .05))))


# Collars already on: the middle line of each strip, in metres across and up, half its width, and how much it lifts what lies over it.
LAID = []


def lapels(*rows, off=.005, up=.0048):
    """Collars crossed left over right, from the innermost out. Each row: name, angle at the neck, angle and height of the lower end, half its
    width, paint, and its size on the page if it is a broad one.

    Every strip lifts over what lies there already. Its end is out of sight: the lower one of a pair stops under its fellow, and the upper one
    of an inner pair under the outermost collar.
    """
    t, flat = np.linspace(0, 1, 90), np.array([.14, 1.])
    ways = [curve([(top, 1.498), (top * .80, 1.44), (top * .52, 1.35), (top * .10, (1.35 + low) / 2 + .01), (-end, low)]) for _, top, end, low, *_ in rows]
    outer = ways[-1](t) * flat * (-1, 1)
    for i, (way, (name, _, _, _, wide, paint, *px)) in enumerate(zip(ways, rows)):
        a = way(t)
        mid = int(np.abs(a[:, 0]).argmin())
        far = np.linalg.norm((a * flat)[:, None] - outer[None], axis=-1).min(1) + (a[:, 0] > 0)
        for q, stop in ((-1, mid), (1, len(t) - 1 if i == len(ways) - 1 else int(far.argmin()))):
            under = tuple(LAID)

            def rise(b, y, under=under):
                p = np.stack([b * .14, y], -1)
                return off + sum((h * smooth(1 + .012 / w, .9, np.linalg.norm(p[..., None, :] - line_, axis=-1).min(-1) / w) for line_, w, h in under), 0. * y)
            path = way(np.linspace(0, t[stop], 9)) * (q, 1)
            band(name, path, wide, rise, px[0] if px else (34, 170), paint, n=22, across=3, ink=False)
            LAID.append((a[:stop + 1] * flat * (q, 1), wide, up))


def neckline(paint, off, deep=1.375, half=.041, width=.0078):
    """The innermost collar, left over right: the crisp edge between skin and shirt."""
    out = .0052
    way = [(float(throat(y, deep, half)) + out * min(1, .2 + (y - deep) / .03), y) for y in np.linspace(1.500, deep, 7)]
    for i, (q, path) in enumerate(((-1, way), (1, way + [(-.017, deep - .029), (-.037, deep - .062), (-.050, deep - .084)]))):
        c = curve(path)

        def fn(u, v, c=c, q=q, i=i):
            p, d = c(v), unit(c(np.minimum(v + .02, 1)) - c(np.maximum(v - .02, 0)))
            s = (u * 2 - 1) * width
            x, y = p[..., 0] + d[..., 1] * s, p[..., 1] - d[..., 0] * s
            a = np.arcsin(np.clip(x / (TORSO(y)[..., 0] + off), -.97, .97))
            return torso(q * a, y, off + i * .002 + .0032 * (1 - np.abs(u * 2 - 1) ** 5))
        grid('collar0', fn, 4, 14, (24, 110), paint, w_torso, out='axis', ink=False)
        p = c(np.linspace(0, 1, 60))
        a = np.arcsin(np.clip(p[:, 0] / (TORSO(p[:, 1])[:, 0] + off), -.97, .97))
        if not i:
            LAID.clear()
        LAID.append((np.stack([q * a * .14, p[:, 1]], -1), width, .0024))


def nape(paint, a0=.80, low=1.452, high=1.496, off=-.0050, gap=.012, name='nape', px=(150, 30), turn=0.):
    """The collar behind the neck: it leaves the shoulders, leans towards the neck, and its rim rolls over. `paint` runs up it with v."""
    w = BUILD.neck

    def fn(u, v):
        a = a0 + (TAU - 2 * a0) * u + turn
        t, roll = np.clip(v / .74, 0, 1), np.clip((v - .74) / .26, 0, 1)
        y = low + (high - low) * np.sin(t * PI / 2) + .0035 * np.sin(roll * PI) - .012 * roll ** 2
        g = gap * (1 - roll) + .0005
        ring = arr(np.sin(a) * (.0402 * w + g), y, np.cos(a) * (.0372 * w + g) - .0144)
        m = smooth(0, 1, t)[..., None]
        # It comes steeply out of the cloth: no rim stands off the shoulders, and the line where it does is clean.
        return torso(a, y, off + .0145 * np.sin(np.clip(t * 2.6, 0, 1) * PI / 2)) * (1 - m) + ring * m
    grid(name, fn, 26, 8, px, paint, w_torso, out='axis', ink=False)


def rimmed(base, rim, at=.62, w=.05):
    """Paint for `nape`: cloth with one line near the top."""
    return lambda c: mix(base, rim, line(c.v - at, w, .04))


def back_hair(paint, cloth, n=9, end=.98, wide=.030, spread=1.05, bind=None, top=.86, loose=5, seed=3, wave=.011, root=.06):
    """Hair falling from the knot down the back: a dark curtain, locks of many widths and lengths over it, and a few thin ones on top.

    `cloth` is what it lies on, `bind` the height of a headband that presses it to the head.
    """
    # Towards the ends the locks close into four points, each of its own length.
    points = ((-.080, .085), (-.030, .0), (.024, .050), (.074, .115))

    def path(b, off, tip, phase, out=0., close=1., w=0.):
        s, c = math.sin(b), math.cos(b)
        a = PI - b
        go = lambda y: wave * math.sin((1.60 - y) * 11 + phase) * min(1.1, (1.60 - y) / .5)
        to, short_ = min(points, key=lambda q: abs(q[0] - s * .105))
        tip += short_ * close

        def x(k, y):
            w = close * .62 * float(smooth(1.24, tip, y))
            return (s * k + go(y)) * (1 - w) + to * w
        hang = lambda k, y, z: (x(k, y), y, z - c * .020 - out)
        # From the knot down over the combed hair, pressed in where a band holds it.
        way = settle([over(PI - .5 * b, top, off - .002), over(PI - .85 * b, .64, off), near(a, bind, max(.004, .0045 + off)) if bind else over(a, .34, off), over(a, .06, off + .001), over(a, -.24, off + .002 + .004 * c),
                       hang(.092, 1.52, -.086), hang(.103, 1.42, -.100), hang(.108, 1.28, -.108), hang(.102, 1.15, -.112), hang(.088, tip, -.112)], cloth, .008 + out)
        return rest(way, off, w) if off > 0 else under(way)

    # Its hem runs in and out, so that it never shows as a straight cut between the locks.
    ways = [even(path(b, -.004, end + .125 + .085 * (i % 2) + .05 * abs(b), .8 * b, -.004, 0.)) for i, b in enumerate(np.linspace(-spread, spread, 9))]

    def curtain(u, v):
        i = np.clip(u, 0, 1) * 8
        j = np.minimum(i.astype(int), 7)
        rows = np.stack([w(v) for w in ways])
        f, at = (i - j)[..., None], np.indices(v.shape)
        return rows[j, at[0], at[1]] * (1 - f) + rows[j + 1, at[0], at[1]] * f
    grid('hair-fall', curtain, 16, 12, (150, 120), lambda c: paint(c) * .55, w_hair, out='axis', light=.4, ink=False)
    for i in range(n):
        b = (i / (n - 1) * 2 - 1) * spread + .10 * (rand(i, seed) - .5)
        w = wide * (.80 + .42 * rand(i, seed + 1)) * (1 - .22 * abs(b) / spread)
        lock('hair-back', path(b, .0012 + .0022 * (i % 2), end + .07 * rand(i, seed + 2) + .03 * abs(b), .9 * b + 1.2 * rand(i, seed + 3), .002 + .005 * (i % 2), w=w), w, paint, root=root, peak=.50, body=.86, thick=.17, nv=18, px=(100, 260))
    for i in range(loose):
        b = ((i + .5) / loose * 2 - 1) * spread * .95 + .2 * (rand(i, seed + 4) - .5)
        lock('hair-back', path(b, .0052, end - .03 + .12 * rand(i, seed + 5), 1.1 * b + 2.2 * rand(i, seed + 6), .010), wide * (.34 + .20 * rand(i, seed + 7)), paint, root=min(root, .25), peak=.45, body=.80, nu=3, nv=18)


def grown(paint, k=.24):
    """The same hair without its dark roots, for locks whose beginning lies in the open."""
    def fn(c):
        return paint(SimpleNamespace(u=c.u, v=k + (1 - k) * c.v, P=c.P, N=c.N))
    fn.made = HAIR
    return fn


def swept(paint, cloth, cover=0., wide=.0165, end=1.20, a0=.88, lane=.30, n=4, seed=5, root=.08):
    """Hair that grows at the temples, one lock under the other, laid back over the ears to join what hangs behind. `cover` lets it hide their upper half.

    The first starts at `a0` on the hairline, and all pass above the ear at the height `lane` or higher.
    """
    paint = grown(paint)
    for q in (1, -1):
        # From above the ear to the nape, so that no skin shows behind it: a slim lock close under its rim and a broader one beside that.
        lock('hair-side', rest(settle([near(1.62, .27, .004), near(1.79, .16, .0045), near(1.92, -.04, .005), near(1.97, -.28, .005), near(1.99, -.52, .006), (.054, 1.545, -.044), (.062, 1.49, -.066), (.072, 1.41, -.088)], cloth, .003), .0010, .0125), .0125, paint, mirror=q, root=min(root, .35), peak=.36, nv=16, thick=.10)
        lock('hair-side', rest(settle([near(1.62, .24, .006), near(1.84, .16, .013), near(2.02, -.12, .013), near(2.14, -.46, .013), (.066, 1.525, -.066), (.078, 1.44, -.086), (.084, 1.34 + .03 * q, -.10)], cloth, .005), .0018, .0175), .0175, paint, mirror=q, root=min(root + .06, .45), peak=.34, nv=16)
        for i in range(n):
            k = i / 3
            a = a0 + .100 * i
            y = float(LINE(np.array(a))) + .055
            high = max(lane, .44 - .06 * i) - .02 * i - .10 * cover
            tip = end + .10 * rand(i * 2 + q, seed)
            breadth = wide * (.80 + .45 * rand(i * 3 + q, seed + 1))
            lock('hair-side', rest(settle([near(a, y, .0015), over(a + .20 * (1.42 - a) / .5, y + .30 * (high - y), .001), over(a + .62 * (1.42 - a), y + .78 * (high - y), .002), over(1.42, high, .002 + .003 * (i % 2) + .009 * cover), over(1.75, .29 - .20 * cover - .02 * i, .003 + .003 * (i % 2) + .013 * cover), over(2.08, .06 - .10 * i * (1 - cover) - .16 * cover, .006 + .003 * (i % 2)),
                                  (.094 - .004 * k, 1.53, -.074 - .012 * k), (.100 - .003 * k, 1.42, -.090 - .010 * k), (.108 - .006 * k, 1.30, -.100 - .010 * k), (.098 - .008 * k + .010 * math.sin(i * 2.1 + q), tip, -.104 - .010 * k)], cloth, .006 + .002 * i), .0010 + .0014 * (i % 2), breadth, dive=.17),
                 breadth, paint, mirror=q, root=.55, peak=.36, nv=22)


def front_locks(paint, cloth, low=1.17, wide=.0072, n=5, snug=.013, out=0., wave=1., seed=7, a0=.86, y0=.42, fan=1.):
    """Hair framing the face: one clump at the temple that parts below the chin into slim strands of very different lengths, and a wisp on the cheek.

    It comes out from under the combed hair at `a0`, `y0`, stands `snug` off the head at the temple (less where a band holds it), and lies on `cloth`,
    which may be a pair: his left, his right.
    """
    for q in (1, -1):
        r = lambda i: rand(i * 2 + (q > 0), seed)
        lies_on = cloth[q < 0] if isinstance(cloth, tuple) else cloth
        # Longest first: the fullest strand falls lowest, and no two next to each other end together.
        for i, (at, more, w) in enumerate(((1, 0., 1.), (3, .070, .80), (0, .135, .72), (2, .215, .62), (4, .285, .50))[:n]):
            a = .035 * at
            x = float(near(1.12 + a, -.03, .013 + out)[0])
            end = low + more + .025 * r(i)
            # Below the chin they drift 5 to 9 mm apart.
            rest = .060 + .0075 * at * fan + .003 * r(i + 3)
            sway = lambda y, i=i: wave * float(smooth(1.60, 1.38, y)) * (.0085 * math.sin((1.6 - y) * 13 + 1.1 * i + 1.6 * r(20)) + .003 * math.sin((1.6 - y) * 27 + 6 * r(30 + i)))
            path = [over(a0 - .16 + a, y0 + .20, -.004), near(a0 - .02 + a, y0 + .03, snug * .85), near(a0 + .12 + a, .30, snug + .0014 * at), near(1.12 + a, -.03, .012 + out + .0014 * at), (x - .001, 1.565, .050 - .0065 * at)]
            for y in np.linspace(1.49, end, 3 + int((1.49 - end) / .075)):
                k = float(smooth(1.56, 1.40, y))
                path.append((x + (rest - x) * k + sway(y) - .006 * float(smooth(end + .10, end, y)), y, .062 - .006 * at + .05 * k))
            lock('hair-front', settle(path, lies_on, .008 + .0013 * at), wide * w * (.90 + .25 * r(i + 10)), paint, weigh=w_lock, mirror=q, nu=3, nv=19, root=.80, peak=.24, body=.70, thick=.28, px=(64, 280), ease=1.3, puff=IN_FRONT)
        lock('hair-front', [near(a0 - .02, y0 + .02, snug * .4), near(a0 + .06, .24, snug * .9), near(1.03, .0, .009), near(1.10, -.22, .008), near(1.07, -.44, .008), near(.99, -.64, .010), near(.94, -.80 - .10 * r(7), .013)], .0011, paint, weigh=on('head'), mirror=q, nu=2, nv=13, root=.7, peak=.25, thick=.1, puff=ON_TOP)


def sweep(paint, n=13, spread=1.0, off=.004, wide=.020, bow=.10, seed=4, start=.05, name='hair-top', back=False, nu=4, nv=13):
    """Locks of many widths combed back from the brow over the cap, each with a little curve of its own. `back` combs them up from the nape instead."""
    for i in range(n):
        b = i / (n - 1) * 2 - 1
        a = (b + .5 / n * (rand(i, seed) - .5)) * spread
        a = PI - a if back else a
        y = float(LINE(np.array(abs((a + PI) % TAU - PI)))) + start + .03 * rand(i, seed + 1)
        path = comb(a, y, off + .004 * rand(i, seed + 2), bow * (.5 + .9 * rand(i, seed + 3)) * (1 - .4 * abs(b)))
        lock(name, path, wide * (.55 + .75 * rand(i, seed + 4)), paint, weigh=on('head'), root=.30, peak=.45, tip=.25, thick=.26, nu=nu, nv=nv, px=(80, 170), puff=ON_TOP)


def bangs(paint, rows, seed=8, air=.020, peak=.42):
    """Loose hair from the parting that lifts off the brow and falls past it, its tips curling in.

    Rows are (side, where it parts, where it crosses the hairline, where it ends, how high it ends, half its breadth).
    """
    for i, (q, a0, a1, a2, y2, w) in enumerate(rows):
        # Those nearer the middle lie over the others, so that none runs through its neighbour.
        lies = .0021 * sum(r[0] == q and r[2] > a1 for r in rows)
        y1, up = float(LINE(np.array(a1))) - .02, air + lies
        k = (a2 - a1) * .05
        lock('hair-bang', [over(a0, .90, .003 + lies * .6), over(a0 + (a1 - a0) * .42, .79, .005 + lies), near(a1, y1, up), near(a1 + (a2 - a1) * .56, y1 + (y2 - y1) * .40, up * .95), near(a1 + (a2 - a1) * .90 + k, y1 + (y2 - y1) * .74, .013 + up * .18 + lies * .5), near(a2, y2, .011 + lies * .6 + .002 * rand(i, seed + 1))],
             w, paint, weigh=on('head'), mirror=q, nu=4 if w > .005 else 2, nv=13, root=.36, peak=peak, px=(80, 190), puff=ON_TOP)


def strays(paint, paths, wide=.0011, root=.8):
    """A few single hairs that have come loose, or with more breadth whole points that stand off the head."""
    for q, pts in paths:
        lock('hair-stray', pts, wide, paint, weigh=on('head'), mirror=q, nu=2 if wide < .004 else 3, nv=9, root=root, peak=.3, tip=.2 if root > .5 else .02, thick=.1 if wide < .004 else .25, px=(12, 100) if wide < .004 else (50, 150), puff=ON_TOP)


def headband(name, y, half, px, paint, front=.0025, side=.0185, tilt=0., nu=48, **k):
    """A band that runs round the head in one clean line, on the skin of the brow and close over the hair at the sides and back."""
    def fn(u, v):
        a = (u - .5) * TAU
        p = head(a, np.arccos(-(y - tilt * (1 - np.cos(a)) / 2)) + (v - .5) * 2 * half / .127)
        off = front + (side - front) * smooth(.55, 1.40, np.abs(a)) + .0018 * (1 - (v * 2 - 1) ** 4)
        return p + unit(p - (0, HY, 0)) * off[..., None]
    grid(name, fn, nu, 3, px, paint, on('head'), out='axis', **k)


def bun(paint, r=.040, y=1.792, z=-.058):
    ball('bun', (0, y, z), (r, r * .92, r), 14, 8, (120, 64), paint, on('head'))


def tail(paint, spine, size, n=10, wide=.026, seed=6, thin=4):
    """A high ponytail: a dark core along `spine` with locks of many lengths laid round it. `size` is rows of (0..1 along it, half-width, half-depth)."""
    c, r = even(spine), table(size)
    t = np.linspace(0, 1, 9)
    tube('hair-core', list(c(t * .72)), [(q[0] * .72, q[1] * .72) for q in r(t * .72)][:-1] + [(.002, .002)], 8, 12, (90, 200), lambda k: paint(k) * .6, w_hair, ink=False)
    # A second core fills the arch, where one would see between the locks.
    tube('hair-core', list(c(np.linspace(0, .34, 8))), [(q[0] * .80, q[1] * .80) for q in r(np.linspace(0, .34, 8))][:-1] + [(.004, .004)], 12, 12, (90, 200), lambda k: paint(k) * .6, w_hair, ink=False)
    for i in range(n + thin):
        fine = i >= n
        a = TAU * ((i + .5 * fine) / (thin if fine else n) + .06 * rand(i, seed))
        far = .72 + .28 * rand(i, seed + 1)
        pts, mid = [], []
        for s in np.linspace(0, 1, 9):
            p, w = c(np.array(s * far)), r(np.array(s * far))
            d = unit(c(np.array(min(1, s * far + .02))) - c(np.array(max(0, s * far - .02))))
            up = np.cross(d, (1., 0, 0))
            b = a + .5 * math.sin(s * 3 + 6 * rand(i, seed + 2)) * s
            k = 1.10 if fine else .92
            pts.append(p + np.array([1., 0, 0]) * math.cos(b) * w[0] * k + up * math.sin(b) * w[1] * k)
            mid.append(p)
        lock('hair-tail', pts, wide * (.22 if fine else .75 + .5 * rand(i, seed + 3)), paint, core=mid, nu=2 if fine else 3, nv=20, root=.30, peak=.40, body=.84, thick=.28, px=(100, 280), ease=1.4)


def pin(paint, y, z, long=.10, r=.0042):
    tube('pin', [(-long, y, z), (0, y + .002, z), (long, y, z)], [r * .7, r, r * .7], 6, 2, (32, 12), paint, on('head'), side=(0, 1, 0))
    for q in (1, -1):
        ball('pinhead', (q * long, y, z), (.010, .008, .008), 7, 5, (16, 16), paint, on('head'))


def round_head(name, sy, half, px, paint, lift=(.0025, .0205), nv=3, tilt=0., **k):
    """A band round the brow, over the hair at the sides."""
    def fn(u, v):
        a = (u - .5) * TAU
        t = np.arccos(-(sy - tilt * (1 - np.cos(a)) / 2)) + (v - .5) * 2 * half / .127
        p = head(a, t)
        d = unit(p - (0, HY, 0))
        off = lift[0] + (lift[1] - lift[0]) * smooth(.75, 1.15, np.abs(a)) + .0018 * (1 - (v * 2 - 1) ** 4)
        return p + d * off[..., None]
    grid(name, fn, 40, nv, px, paint, on('head'), out='axis', **k)


def ribbon(name, pts, wide, paint, weigh=w_hair, px=(24, 128), nv=10, side=(1, 0, 0), thick=.0022, mirror=1):
    tube(name, pts, [(wide, thick)] * (len(pts) - 1) + [(wide * .9, thick * .5)], 4, nv, px, paint, weigh, side=side, mirror=mirror)


def tassel(at, colour, long=.17, bead=JADE):
    x, y, z = at
    # All of a piece: it hangs where its cord is tied.
    w = lambda p: w_skirt(np.broadcast_to(np.array([x, .90, z]), p.shape))
    tube('cord', [(x, y, z), (x, y - .03, z)], [.0022, .0022], 5, 1, (8, 8), flat(colour), w)
    ball('jade', (x, y - .047, z), (.017, .020, .007), 10, 7, (32, 32), bead, w)
    tube('silk', [(x, y - .066, z), (x, y - .08, z), (x, y - .06 - long * .6, z), (x, y - .06 - long, z)], [.004, .0095, .0095, .013], 7, 4, (32, 64), lambda c: mix(colour, rgb(colour) * .55, .6 * (noise(c.u * 22, c.v, 2) > .5)), w)


def mantle(name, px, paint, a0, reach=(.232, .164), low=1.335, point=.05, off=.022, lining=None, nu=42, nv=8, a1=None, hold=(.68, .54), rim=(.066, .160), rid=None):
    """A short cape over the shoulders, open in front and drawn down to points. With `a1` it covers only the angles between. For `rid` see `tuck`."""
    a1 = TAU - a0 if a1 is None else a1
    def fn(u, v, inner=0.):
        a = a0 + (a1 - a0) * u
        s, c = np.sin(a), np.cos(a)
        p0 = torso(a, np.full(np.shape(a), 1.482), off * .2)
        near = smooth(.85, 0, np.minimum(a - a0, a1 - a))
        sag = .016 * around(lambda b: drape(b * 2.6, v * .3, 41), a - PI) * v
        rx, rz = reach[0] + sag, reach[1] + sag
        k = (np.abs(s) ** 2.3 + np.abs(c) ** 2.3) ** (-1 / 2.3)
        p2 = arr(s * k * rx, low - point * near + .010 * np.abs(c), c * k * rz)
        p1 = arr(s * k * (rx - .030), 1.476 - .024 * np.abs(s) ** 2, c * k * (rz - .010))
        t = v[..., None]
        p = p0 * (1 - t) ** 2 + p1 * 2 * t * (1 - t) + p2 * t * t
        return p - arr(s, .5, c) * inner
    weigh = lambda p: w_mantle(p, hold, rim)
    grid(name, fn, nu, nv, px, paint, weigh, out='axis')
    ISLES[name].rid = rid
    if lining:
        # Not up at the neck, where a raised arm folds the cape and the lining would come out through it.
        grid(name + '-lining', lambda u, v: fn(u, .34 + .66 * v, .0055), nu, nv // 2, (48, 24), lambda c: mix(lining, '#1a2130', .14 * smooth(1, 0, c.v)), weigh, out='in', ink=False)


# Looks ------------------------------------------------------------------------
def cloud():
    """White and sky blue, a cloud-patterned headband, half the hair tied up. Jade for the accents."""
    skin, shade = '#feedee', '#e6b9b4'
    white, pale, sky, blue, jade = '#f7f9fb', '#d3e5f2', '#a3c8e4', '#5f93c4', '#2f9d90'
    face(jaw=.45, chin=.55, long=.10, cheek=.20, hollow=.10, brow=.35, nose=1.)
    body_skin(skin, shade, '#14151b')
    hands(skin, shade)
    hairline(skin, shade, '#10131c')
    inks = ('#22252e', '#3d4250', '#6a7387')
    hair, top, crown = hair_paint(*inks, shine=.24, low=.62), hair_paint(*inks, shine=.46, seed=4), hair_paint(*inks, shine=.46, seed=2, fine=7, ring=True)
    cap(crown, rise=.018, front=.010, bind=.36)
    bun(crown, r=.038)
    tube('crown', [(0, 1.772, -.052), (0, 1.785, -.056), (0, 1.812, -.062), (0, 1.822, -.064)], [(.046, .046), (.043, .043), (.046, .046), (.040, .040)], 14, 4, (96, 32), lambda c: mix(SILVER(c), blue, .8 * line(np.mod(c.u * 7, 1) - .5, .10, .06) * line(c.v - .5, .18, .06)), on('head'))
    pin(SILVER, 1.803, -.060, .088)
    cape = clothes(cape=(.232, .164, 1.335, .022))
    back_hair(hair, cape, end=.98, bind=.37)
    # A little further out than it lies at rest: the cape lifts when he moves an arm.
    front_locks(hair, clothes(.030, cape=(.236, .160, 1.335, .031)), low=1.09, snug=.0070)
    swept(hair, cape, n=0)
    sweep(top, n=13, spread=.84, bow=.16)
    # In the same measure as the hair it presses down, a finger's breadth above the brows.
    headband('headband', .325, .0118, (300, 18), lambda c: mix(mix(white, blue, line(np.abs(c.v - .5) - .40, .045, .03)), sky, scroll((c.u - .5) * .56, (c.v - .5) * .024, .032, .0088)), tilt=-.05)
    for q in (1, -1):
        ribbon('tails', settle([near(PI - .05, .38, .018), near(PI - .12, .12, .027), near(PI - .20, -.20, .034), (.030, 1.50, -.124), (.036, 1.40, -.140), (.040, 1.28, -.150), (.046, 1.10, -.150)], cape, .022), .0100, lambda c: mix(white, sky, smooth(.55, 1, c.v)), mirror=q)
    trunk('robe', 1.00, 1.505, .004, (230, 120), torso_paint(white, skin, shade))
    neckline(strip(white, pale, .0078, .0020), .0055)
    lapels(('collar1', .60, .34, 1.215, .013, strip(white, pale, .013)),
           ('collar2', .77, .34, 1.150, .014, strip(sky, white, .014, .002)),
           ('collar3', .97, .34, 1.075, .020, strip(pale, blue, .020, .0024, lambda c, k: mix(k, blue, .55 * scroll(c.v * .46, (c.u - .5) * .040, .046, .0105)))))
    nape(rimmed(white, pale), high=1.508, gap=.0145, name='nape-in')
    nape(rimmed(pale, blue), high=1.500, gap=.021)
    mantle('mantle', (300, 64), panel(white, white, .19, .9, [(.007, .0045, sky), (.0165, .0013, blue)], start=.2), .46, point=.034, off=.030, reach=(.238, .172), hold=(.60, .15), rim=(.03, .16), rid=.012, lining=sky)
    carry('#e4edf4', blue, SILVER, blue, white)
    legs('#dfe8f0')
    boots('#e9eef4', '#54627c', blue, top=.36)
    cuff = panel(white, pale, .60, .4, [(.012, .012, sky), (.027, .0014, blue), (.004, .0014, blue)], lambda c, k, d: mix(k, blue, .5 * scroll(c.u * .52, (1 - c.v) * .60 - .058, .065, .018)), sides=False, start=.55)
    sleeve('sleeve', [(.90, .058, .080), (1.00, .060, .074), (1.15, .053, .060), (1.30, .053, .063), (1.40, .053, .066), (1.445, .042, .056), (1.478, .016, .028)], (190, 210), cuff, bag=2.5, slope=1.35, lining='#7fa6c8')
    for q in (1, -1):
        tube('wrist', [(q * .173, 1.06, 0), (q * .173, .97, 0), (q * .173, .915, 0), (q * .173, .908, 0)], [(.036, .040), (.030, .034), (.028, .032), (.018, .023)], 10, 4, (48, 48), lambda c: mix(white, sky, line(c.v - .80, .07, .04)), w_cuff)
    skirt('under', -PI, PI, 1.00, .075, -.014, (330, 110), panel(white, '#c3dbee', .92, 1.5, [(.012, .006, sky)], sides=False), 44, 12, pleats=(22, .007), lining='#9db9d2')
    skirt('coat', .50, TAU - .50, 1.00, .135, .004, (440, 200), panel(white, '#bcd8ee', .87, 1.4, [(.010, .009, sky), (.0215, .0014, blue), (.0275, .0014, jade)], clouds('#7fb0d8', .87, .11, .034, .105), start=.5), 46, 13, pleats=(11, .008), lining=sky)
    skirt('apron', -.40, .40, 1.00, .22, .010, (110, 190), panel(pale, sky, .78, .17, [(.006, .005, white), (.0135, .0013, blue)], clouds(white, .78, .058, .019, .055, .95), start=.2), 10, 13, pleats=(9, .003), lining=sky)
    belt('sash', .990, 1.116, .017, (300, 42), lambda c: mix(mix(sky, blue, .75 * line(np.abs(c.v - .5) - .42, .05, .03)), white, .8 * scroll((c.u - .5) * .86, (c.v - .5) * .125, .064, .020)))
    belt('cord', 1.043, 1.061, .024, (120, 12), lambda c: mix(jade, '#bff0e2', .7 * (np.mod(c.u * 46 + c.v, 1) > .55)), nv=4)
    ball('buckle', (0, 1.052, .129), (.022, .020, .010), 12, 8, (40, 40), JADE, on('hips'))
    for x, l in ((-.050, .46), (.050, .40)):
        skirt('sashtail', x - .055, x + .055, 1.03, l, .032 + (x > 0) * .004, (28, 150), panel(sky, white, .55, .024, [(.003, .0014, blue)], start=.4), 2, 9, lining=pale)
    tassel((.118, .985, .112), jade)


def night():
    """Plain black with gold piping, pointed shoulders, narrow sleeves over white cuffs and dark bracers."""
    skin, shade = '#fce6df', '#dcaa9e'
    black, soft, grey, gold, white = '#25262d', '#34363f', '#474a55', '#cfa650', '#f1eee6'
    ruby = metal('#b8433a', '#ffc9a8', '#5c1a1c')
    face(jaw=.20, chin=1.10, long=-.40, cheek=.10, hollow=-.45, brow=.20, nose=.92, wide=1.01)
    body_skin(skin, shade, '#17141a')
    hands(skin, shade)
    hairline(skin, shade, '#120e10')
    inks = ('#272123', '#41373a', '#70605f')
    hair, top, crown = hair_paint(*inks, shine=.24, low=.64), hair_paint(*inks, shine=.46, seed=4), hair_paint(*inks, shine=.46, seed=2, fine=7, ring=True)
    cap(crown, knot=(0, .93, -.36), rise=.018, front=.015, side=.010, part=.70)
    bun(crown, r=.030, y=1.792, z=-.044)
    tube('crown', [(0, 1.774, -.040), (0, 1.784, -.042), (0, 1.798, -.046), (0, 1.803, -.046)], [(.037, .037), (.034, .034), (.035, .035), (.030, .030)], 12, 4, (64, 24), GOLD, on('head'))
    pin(GOLD, 1.793, -.045, .070)
    # Not so long and less even than the others': tips of many lengths that swing outwards.
    coat = clothes(.024)
    back_hair(hair, coat, n=11, end=1.09, wide=.025, seed=13, wave=.019, loose=8)
    front_locks(hair, clothes(.032), low=1.31, n=4, wave=1.5, seed=17, snug=.017, fan=1.3)
    swept(hair, coat, n=3, wide=.0150, end=1.26, lane=.34, seed=15)
    sweep(top, n=13, spread=1.05, bow=.20, seed=14)
    # Parted in the middle: it lifts off the brow and falls past the temples, a little untidily.
    bangs(top, ((1, .06, .36, .98, -.62, .0095), (1, .05, .30, .84, -.28, .0075), (1, .10, .52, 1.10, -.35, .0095), (1, .04, .20, .60, .02, .0052),
                (-1, .06, .34, .96, -.48, .0095), (-1, .05, .26, .76, -.16, .0070), (-1, .10, .50, 1.08, -.72, .0095), (-1, .03, .15, .46, .08, .0042)), seed=18)
    strays(top, ((1, [over(.7, .90, .001), over(.9, .78, .010), near(1.08, .62, .034), near(1.2, .46, .036), near(1.26, .32, .031)]), (-1, [over(1.1, .88, .001), over(1.25, .74, .010), near(1.4, .56, .035), near(1.48, .40, .035)])))
    trunk('robe', 1.00, 1.505, .006, (230, 120), torso_paint(black, skin, shade, 1.385, .041))
    neckline(strip(white, '#c9c2b4', .0078, .0020), .0076, 1.385, .041)
    lapels(('collar1', .60, .20, 1.265, .013, strip(white, '#c9c2b4', .013)),
           ('collar2', .84, .34, 1.075, .021, strip(soft, gold, .021, .0016, lambda c, k: mix(k, gold, .30 * scroll(c.v * .46, (c.u - .5) * .042, .05, .011)))))

    nape(rimmed(white, '#c9c2b4'), high=1.508, gap=.0145, name='nape-in')
    nape(rimmed(soft, gold), high=1.500, gap=.021)

    def wing(q):
        # A stiff point standing off the shoulder.
        path = curve([(.090, 1.470), (.140, 1.468), (.190, 1.452), (.226, 1.462), (.243, 1.505)])
        size = curve([(.054, .012), (.060, .014), (.054, .012), (.032, .008), (.0005, .0005)])

        def fn(u, v):
            a, y, r = u * TAU, path(v), size(v)
            return arr(q * (y[..., 0] - np.sin(a) * r[..., 1] * smooth(.4, 1, v)), y[..., 1] + np.sin(a) * r[..., 1], np.cos(a) * r[..., 0] - .006)
        return fn
    for q in (1, -1):
        grid('wing', wing(q), 12, 7, (96, 64), lambda c: mix(soft, gold, line(np.abs(np.mod(c.u * 2, 1) - .5) - .47, .035, .02) * smooth(.15, .3, c.v)), w_mantle)
    carry('#17181d', gold, GOLD, soft, gold, (-.215, 1.550, -.206))
    legs('#1d1e24')
    boots('#1f2026', '#0f1013', gold, top=.42)
    arm = panel(black, black, .44, .4, [(.0045, .0024, gold), (.0125, .0010, gold)], lambda c, k, d: mix(k, soft, .5 * smooth(.35, .7, noise(c.u * 6, c.v * 9, 3))), sides=False)
    sleeve('sleeve', [(1.045, .068, .084), (1.12, .061, .074), (1.22, .055, .066), (1.32, .053, .063), (1.40, .053, .066), (1.445, .042, .056), (1.478, .016, .028)], (170, 150), arm, end=1.045, bag=1.25, slope=.7, lining='#17181d', nv=13)
    for q in (1, -1):
        s = w_arm
        tube('puff', [(q * .174, 1.10, -.002), (q * .174, 1.055, -.004), (q * .174, 1.025, -.003), (q * .174, 1.008, -.001), (q * .174, 1.004, 0)], [(.046, .050), (.053, .060), (.053, .058), (.042, .046), (.034, .038)], 14, 6, (90, 40), lambda c: mix(white, '#b9b4aa', .7 * smooth(.45, .7, noise(c.u * 16, c.v * 3, 5))), s, bumps=lambda u, v: .05 * np.sin(u * TAU * 9 + v * 5))
        tube('bracer', [(q * .174, 1.020, 0), (q * .174, .995, 0), (q * .174, .930, .001), (q * .174, .902, .002), (q * .174, .897, .002)], [(.036, .040), (.037, .042), (.029, .034), (.028, .033), (.018, .023)], 12, 6, (80, 70), lambda c: mix(mix(grey, black, .5), gold, np.maximum(line(np.abs(c.v - .52) - .40, .028, .02), line(np.abs(np.mod(c.u * 3 + .5, 1) - .5) - np.abs(np.mod(c.v * 3, 1) - .5) * .8, .035, .03) * line(c.v - .52, .32, .02))), s)
    skirt('under', -PI, PI, 1.00, .15, -.010, (320, 100), panel(grey, soft, .85, 1.5, [(.006, .003, gold)], sides=False), 48, 11, pleats=(26, .006), lining='#15161a')
    # Long gores, piped with gold, overlapping like a closed fan.
    for i, (a, b) in enumerate([(.03, .62), (.52, 1.22), (1.10, 1.95), (1.85, 2.62), (2.52, 3.76)]):
        back = i == 4
        for q in ((1,) if back else (1, -1)):
            lo, hi = (a, b) if q > 0 else (-b, -a)
            skirt('goreback' if back else 'gore', lo, hi, 1.01, .155 - .012 * (i % 2), .006 + .007 * (i % 2) + .002 * (q > 0), (150, 180) if back else (96, 210), panel(black, soft, .86, .32 if back else .20, [(.0040, .0020, gold)], start=.6), 14 if back else 8, 10, pleats=(13, .003), hem=lambda u: -.016 * np.sin(np.clip(u, 0, 1) * PI), lining='#1a1b20')
    belt('sash', .985, 1.122, .017, (300, 47), lambda c: mix(mix(soft, black, .5), gold, np.maximum(line(np.abs(c.v - .5) - .40, .022, .02), .55 * scroll((c.u - .5) * .86, (c.v - .5) * .13, .072, .019) * smooth(.05, .09, np.abs(c.u - .5)))))
    # A golden lotus on the belt.
    for i in range(-3, 4):
        s, k = math.sin(i * .52), math.cos(i * .52)
        l = .050 - .005 * abs(i)
        plate('petal', [(s * .010, 1.026 + k * .010, .136), (s * l * .55 + k * .010, 1.030 + k * l * .55, .140), (s * l, 1.030 + k * l, .137), (s * l * .55 - k * .010, 1.030 + k * l * .55, .140)], .006, (32, 32), GOLD, on('hips'))
    ball('buckle', (0, 1.034, .142), (.012, .014, .008), 9, 6, (24, 24), ruby, on('hips'))
    tassel((-.112, .985, .112), '#c9a24a', bead=ruby)


def blade():
    """A fitted dark top under one-shouldered white, armoured forearms, and a skirt cut differently on each side."""
    skin, shade = '#f9eaec', '#d4aca8'
    coal, steel, white, mist, black = '#3b4350', '#66717f', '#f0eff3', '#bdbacb', '#1b1b23'
    face(jaw=.95, chin=1.00, long=.30, cheek=.80, hollow=.35, brow=1., nose=1.05, lips=.8, wide=.97)
    body_skin(skin, shade, '#121620')
    hands(skin, shade, glove='#2a2f39')
    hairline(skin, shade, '#0d1119')
    inks = ('#20242d', '#3a404c', '#677182')
    hair, top, crown = hair_paint(*inks, shine=.26, low=.64), hair_paint(*inks, shine=.48, seed=4), hair_paint(*inks, shine=.48, seed=2, fine=7, ring=True)
    cap(crown, knot=(0, .97, -.24), rise=.016, front=.012, part=.2)
    sweep(top, n=15, spread=1.30, bow=.10, nu=3)
    sweep(top, n=11, spread=1.0, bow=.08, seed=24, name='hair-nape', start=-.03, back=True, nu=3, nv=8)
    # High ponytail, bound in white, with a tall pin.
    tube('crown', [(0, 1.782, -.034), (0, 1.800, -.042), (0, 1.830, -.056), (0, 1.840, -.060)], [(.030, .030), (.026, .026), (.025, .025), (.021, .021)], 12, 4, (64, 32), lambda c: mix(white, black, line(np.mod(c.v * 3, 1) - .5, .12, .08)), on('head'))
    plate('spire', [(0, 1.80, -.022), (.014, 1.87, -.030), (0, 1.965, -.040), (-.014, 1.87, -.030)], .008, (24, 48), SILVER, on('head'))
    tail(hair, n=12, thin=6, spine=[(0, 1.822, -.050), (0, 1.866, -.070), (0, 1.888, -.104), (.002, 1.858, -.142), (.005, 1.765, -.163), (.004, 1.640, -.154), (-.003, 1.510, -.150), (-.008, 1.380, -.168), (-.006, 1.250, -.174), (.002, 1.120, -.166), (.010, .985, -.156)],
         size=[(0, .017, .017), (.09, .032, .025), (.22, .050, .029), (.42, .064, .029), (.68, .058, .027), (.86, .042, .022), (1, .026, .014)])
    # Slim locks hang past the cheekbones, and a sharp layered fringe falls across the brow.
    front_locks(hair, (clothes(.032), clothes(.032, cape=(.236, .152, 1.372, .026))), low=1.29, n=5, wave=.45, seed=37, snug=.018, fan=.8)
    bangs(top, ((1, .10, .56, 1.02, -.66, .0095), (1, .08, .44, .84, -.26, .0085), (1, .06, .33, .60, .02, .0075), (1, .04, .20, .36, .10, .0058), (1, .02, .08, .13, .18, .0038),
                (-1, .10, .54, 1.00, -.80, .0095), (-1, .08, .42, .80, -.38, .0085), (-1, .06, .30, .52, -.02, .0072), (-1, .03, .15, .25, .12, .0050)), seed=38, peak=.50)

    def fitted(c):
        a, y = np.arctan2(c.P[..., 0], c.P[..., 2]), c.P[..., 1]
        # Seams that follow the muscles.
        b = np.abs(a)
        seam = np.maximum(line(b - .85 - .25 * np.sin((y - 1.1) * 9), .022, .02), line(y - 1.315 + .020 * np.cos(b * 2.2), .0022, .003) * (b < 1.0))
        return mix(mix(coal, steel, .45 * smooth(.6, .1, b) * smooth(1.2, 1.4, y)), '#20252e', .7 * seam)
    trunk('robe', 1.00, 1.505, .003, (230, 120), fitted, folds=.0006)
    tube('neckband', [(0, 1.468, -.012), (0, 1.490, -.012), (0, 1.522, -.011), (0, 1.530, -.010)], [(.082, .068), (.060, .057), (.0525, .0525), (.047, .047)], 16, 4, (90, 28), lambda c: mix(coal, steel, line(c.v - .82, .07, .04)), w_torso)

    def wrap(u, v):
        # Over the right shoulder and under the left arm.
        a = (u - .5) * TAU
        y = 1.075 + (.277 + .112 * np.cos(a + 1.45) + .026 * np.exp(-((a + 1.45) / 1.05) ** 2)) * v
        return torso(a, y, .012 + .003 * np.sin(a * 7 + y * 40) * smooth(1.32, 1.15, y) + .004 * smooth(.8, 1, v) - .012 * smooth(.985, 1, v))
    grid('wrap', wrap, 36, 13, (270, 96), lambda c: mix(mix(white, mist, .75 * smooth(.38, .62, noise(c.u * 9 + c.v * 2, c.v * 3 - c.u * 3, 7))), black, line(c.v - .90, .022, .015)), w_torso, out='axis')
    band('strap', [(.50, 1.285), (.56, 1.36), (.66, 1.43), (.86, 1.478), (1.6, 1.488), (2.35, 1.470), (2.55, 1.40), (2.6, 1.30)], .0095, .010, (18, 150), strip(white, mist, .0095, .0012), n=20, across=1)
    belt('under1', 1.150, 1.176, .017, (200, 14), lambda c: mix(coal, steel, line(np.mod(c.u * 18, 1) - .5, .08, .06)), bulge=.003)
    # One white sleeve, strapped above the elbow.
    sleeve('cape', [(1.165, .064, .078), (1.23, .062, .076), (1.30, .060, .074), (1.38, .061, .077), (1.425, .057, .075), (1.452, .044, .064), (1.474, .018, .036)], (150, 110), panel(white, mist, .32, .4, [(.006, .0045, black)], lambda c, k, d: mix(k, black, line(np.abs((1 - c.v) * .32 - .060) - .007, .0022, .002)), sides=False, start=.1), end=1.165, bag=1.1, slope=.45, lining='#8b889c', nv=10, sides=(-1,), start=.090)
    mantle('mantle', (150, 60), panel(white, mist, .17, .42, [(.0055, .0038, black), (.0145, .0010, black)], start=.35), PI + .76, a1=TAU - .60, reach=(.232, .152), low=1.384, point=.010, off=.020, lining='#8b889c', nu=22, nv=8, hold=(.92, .92), rim=(.074, .124))
    snug = [(.92, .024, .028), (1.02, .036, .040), (1.13, .041, .045), (1.17, .042, .047), (1.28, .047, .054), (1.37, .050, .060), (1.42, .046, .058), (1.45, .036, .049), (1.476, .014, .026)]
    weave = lambda c: mix(mix(coal, steel, .4 * smooth(.35, .7, noise(c.u * 5, c.v * 6, 2))), '#20252e', .7 * line(np.abs(np.mod(c.u + .25, 1) - .5) - .16, .012, .012))
    sleeve('arm', snug, (110, 130), weave, end=.92, slope=.0, lining=None, nu=12, nv=14, folds=.5, sides=(1,))
    sleeve('arm', snug, (110, 130), weave, end=.92, slope=.0, lining=None, nu=12, nv=10, folds=.5, sides=(-1,), under=1.31)
    for q in (1, -1):
        s = w_arm
        plated = lambda p: w_cuff(np.broadcast_to(np.array([p[..., 0].flat[0], 1.05, 0]), p.shape))
        tube('bracer', [(q * .174, 1.118, 0), (q * .174, 1.108, 0), (q * .174, 1.02, 0), (q * .174, .945, 0), (q * .174, .930, 0), (q * .174, .926, 0)], [(.044, .048), (.051, .055), (.045, .049), (.033, .037), (.033, .037), (.020, .025)], 12, 8, (110, 90), lambda c: mix(mix(white, mist, smooth(.2, .9, c.v)), black, np.maximum(line(np.abs(c.v - .5) - .22, .030, .015), line(np.mod(c.u * 2, 1) - .5, .06, .02))), s)
        # A plate standing off the outside of the forearm.
        plate('guard', [(q * .222, .955, .0), (q * .232, 1.05, .036), (q * .252, 1.150, .0), (q * .232, 1.05, -.036)], .010, (48, 48), lambda c: mix(white, steel, line(np.abs(c.v - .5) - .12, .05, .03)), plated, face=(q, 0, 0))
    carry('#262b35', steel, SILVER, black, white)
    legs('#2c313b')
    boots('#30353f', '#eceaf0', white, top=.38, wrap='#e4e2ea')
    marble = lambda c, k, d: mix(k, '#8d8aa0', .8 * line(noise(c.u * 9 + c.v * 3, c.v * 5 - c.u * 4, 9) - .5, .035, .05))
    skirt('under', -PI, PI, 1.00, .165, -.010, (320, 130), panel('#d3d1dd', mist, .84, 1.5, [(.007, .004, white)], marble, sides=False), 40, 12, pleats=(10, .005), lining='#6c6a7c')
    skirt('night', -2.75, -.62, 1.00, .075, .006, (230, 170), panel(black, '#2a2b38', .92, .66, [(.007, .006, white)], start=.7), 36, 12, pleats=(24, .008), lining='#101016')

    def chevrons(c, k, d):
        y = (1 - c.v) * .82
        for at in (.17, .275):
            k = mix(k, black, line(y - at - .030 * np.abs(c.u - .62), .021, .003))
            k = mix(k, white, line(y - at - .045 * np.abs(c.u - .62) * 2, .0028, .002) * (np.abs(c.u - .62) < .30))
        return k
    skirt('white', -.86, .06, 1.00, .215, .017, (120, 220), panel(white, white, .82, .24, [(.004, .003, mist)], chevrons), 12, 11, pleats=(5, .003), hem=lambda u: -.055 * (1 - np.clip(u, 0, 1)), lining=mist)
    skirt('side', .82, 2.95, 1.00, .20, .006, (190, 150), panel(white, mist, .80, .55, [(.006, .005, black)], start=.3), 22, 9, pleats=(9, .006), hem=lambda u: -.05 * np.clip(u, 0, 1), lining=mist)
    skirt('longstrap', .40, .53, 1.01, .19, .022, (30, 210), lambda c: mix(mix(white, mist, line(np.minimum(c.u, 1 - c.u), .10, .05)), black, np.maximum(line(np.abs(c.v - .42) - .018, .006, .003), line(np.mod(c.v * 34, 1) - .5, .2, .1) * smooth(.84, .86, c.v))), 2, 11, lining=mist)
    belt('sash', .985, 1.108, .019, (260, 42), lambda c: mix(mix(coal, black, .4), white, line(np.abs(c.v - .5) - .42, .035, .02)))
    belt('belt2', 1.032, 1.060, .025, (200, 14), lambda c: mix(white, mist, line(np.mod(c.u * 22, 1) - .5, .08, .06)), nv=4)
    plate('clasp', [(-.030, 1.046, .136), (0, 1.072, .139), (.030, 1.046, .136), (0, 1.020, .139)], .008, (32, 32), SILVER, on('hips'))


def demon():
    """A fallen immortal: a towering crown, horns on the shoulders, beads, and a silver robe crowded with masks."""
    skin, shade = '#f2effa', '#b7a8ca'
    silver, dusk, wine, deep, copper, char, ember = '#c5c8d6', '#8b8ea6', '#6b2733', '#3a1620', '#a5633f', '#26252e', '#e2552e'
    night = '#5d5a78'
    COPPER, RUBY = metal(copper, '#f2c08a', '#4e2519'), metal('#c22a34', '#ffd0b8', '#4a0d14')
    BONE = lambda c: mix(mix('#5a2a26', '#e9e2dc', smooth(.05, .55, c.v)), '#ffffff', .5 * smooth(.75, 1, c.v))
    face(jaw=.10, chin=.45, long=.45, cheek=1., hollow=.90, brow=.60, nose=1.02, taper=.7, fore=.20, wide=.97)
    body_skin(skin, shade, '#121017')
    hands(skin, '#5e5878')
    hairline(skin, shade, '#150d16')
    inks = ('#2a2430', '#443a4a', '#736579')
    hair, crown = hair_paint(*inks, shine=.24, low=.64), hair_paint(*inks, shine=.46, seed=2, fine=7, ring=True)
    cap(crown, knot=(0, .97, -.24), rise=.015, front=.004, part=0., bind=.50)
    cape = clothes(cape=(.240, .158, 1.375, .018))
    back_hair(hair, cape, end=.92, wide=.033, bind=.50, seed=23, wave=.017, loose=7)
    front_locks(hair, clothes(cape=(.240, .150, 1.375, .018), bump=((1.30, .06, .050),)), low=1.10, wide=.0082, snug=.009, out=.003, wave=1.9, seed=27, fan=1.2)
    swept(hair, cape, a0=.94, lane=.33, n=3, wide=.0150, seed=25)
    # A few strands have slipped from under the tiara: they fall past the temples and along the edge of the cheeks, and one fine hair beside the nose. Both eyes stay free.
    for q, pts, w in ((1, [near(.12, .46, .006), near(.19, .32, .013), near(.18, .10, .013), near(.17, -.10, .013), near(.22, -.26, .010)], .0015), (1, [near(.34, .46, .006), near(.66, .32, .018), near(.95, .06, .015), near(1.03, -.30, .013), near(.96, -.62, .013), near(.84, -.84, .017)], .0046), (1, [near(.52, .46, .006), near(.84, .30, .020), near(1.06, .02, .017), near(1.10, -.26, .015), near(1.04, -.48, .015)], .0030),
                      (-1, [near(.32, .46, .006), near(.62, .32, .018), near(.93, .06, .015), near(1.00, -.26, .013), near(.93, -.54, .013), near(.82, -.76, .017)], .0054)):
        lock('hair-bang', pts, w, hair, weigh=on('head'), mirror=q, nu=3, nv=12, root=.5, peak=.30, puff=ON_TOP)
    # Crown: a coppery tiara, then a tall squared tower with flames up its face.
    size = curve([(.066, .070), (.060, .062), (.062, .058), (.070, .062), (.074, .066), (.066, .058)])

    def tower(u, v):
        a = (u - .5) * TAU
        s, c = np.sin(a), np.cos(a)
        k = (np.abs(s) ** 5 + np.abs(c) ** 5) ** -.2 * (1 - smooth(.985, 1, v))
        r = size(v)
        return arr(s * k * r[..., 0], 1.752 + .335 * v + .012 * np.cos(a * 4) * smooth(.9, .97, v), -.022 + c * k * r[..., 1] - .030 * v)

    def flames(c):
        a = np.mod(c.u * 4 + .5, 1) - .5
        w = .30 * (1 - c.v) + .05 + .06 * np.sin(c.v * 17)
        k = mix(silver, dusk, .6 * smooth(.25, .45, np.abs(a)))
        k = mix(k, wine, line(a, w * .8, .04) * (c.v > .08) * (c.v < .93))
        k = mix(k, '#e8e4ee', line(a, w * .28, .04) * (c.v > .12) * (c.v < .86))
        return mix(k, copper, line(np.abs(c.v - .5) - .455, .02, .01))
    grid('tower', tower, 20, 10, (170, 150), flames, on('head'))
    for y, r in ((1.85, .064), (1.95, .069), (2.045, .075)):
        for q in (1, -1):
            tube('spike', [(q * (r - .010), y, -.035), (q * (r + .018), y + .002, -.036), (q * (r + .036), y + .016, -.037)], [.0085, .0060, .0004], 6, 3, (24, 24), BONE, on('head'))
    round_head('tiara', .50, .0155, (220, 26), lambda c: mix(COPPER(c), wine, line(np.mod(c.u * 14, 1) - .5, .16, .08) * line(c.v - .5, .22, .1)), lift=(.012, .022), tilt=-.10)
    for i in range(-3, 4):
        s, k = math.sin(i * .36), math.cos(i * .36)
        h = .062 - .011 * abs(i)
        plate('leaf', [(s * .090, 1.712, k * .092 + .006), (s * .096 + .013 * k, 1.735, k * .098 + .006), (s * .102, 1.722 + h, k * .102 + .010), (s * .096 - .013 * k, 1.735, k * .098 + .006)], .006, (32, 40), COPPER, on('head'), face=(s, 0, k))
    ball('eye', (0, 1.742, .112), (.008, .013, .006), 8, 6, (24, 24), RUBY, on('head'))
    pin(COPPER, 1.760, -.030, .150, .0055)
    for q in (1, -1):
        for i in range(2):
            x = .128 + i * .024
            plate('gem', [(q * x, 1.742, -.030), (q * (x + .012), 1.760, -.030), (q * x, 1.778, -.030), (q * (x - .012), 1.760, -.030)], .008, (24, 24), metal(wine, '#e08a80', deep), on('head'))
    trunk('robe', 1.00, 1.505, .006, (230, 120), torso_paint(silver, skin, shade, 1.415, .038, '#3b3846'))
    neckline(strip(char, dusk, .0078, .0020), .0076, 1.415, .038)
    lapels(('collar1', .62, .30, 1.26, .015, strip(char, dusk, .015)),
           ('collar2', .92, .30, 1.075, .030, strip(wine, copper, .030, .0030, lambda c, k: mix(k, deep, .7 * scroll(c.v * .46, (c.u - .5) * .06, .06, .017))), (44, 170)))
    mantle('mantle', (260, 56), lambda c: mix(mix(wine, deep, .6 * smooth(.3, .7, noise(c.u * 30, c.v * 4, 3))), copper, np.maximum(line(c.v - .93, .05, .02), line(np.abs(np.mod(c.u * 22, 1) - .5) - c.v * .45, .05, .04) * smooth(.4, .5, c.v))), .62, reach=(.240, .158), low=1.375, point=.03, off=.018, lining=deep)
    # Dark beads the size of plums, hung low in front.
    for i in range(21):
        a = -2.05 + 4.1 * i / 20
        x, y, z = torso(np.array(a), np.array(1.475 - .205 * max(0, math.cos(a)) ** 1.6), .038)
        ball('bead', (float(x), float(y), float(z) + .012 * math.cos(a * PI / 4.1)), .0205, 8, 6, (28, 24), metal('#2c3350', '#b6c4ee', '#0c0f1c'), whole(w_torso, x, y, z), fine=2)
    # Bone and hanging plates keep their shape: they ride on the collarbones alone.
    both = lambda p: {'clavL': (p[..., 0] > 0) * 1., 'clavR': (p[..., 0] <= 0) * 1.}
    for q in (1, -1):
        tube('horn', [(q * .130, 1.462, .000), (q * .200, 1.478, .004), (q * .262, 1.500, .006), (q * .300, 1.560, .004), (q * .300, 1.625, -.004), (q * .284, 1.672, -.010)], [(.034, .036), (.036, .038), (.029, .030), (.021, .022), (.012, .012), (.0006, .0006)], 9, 11, (64, 90), BONE, both, side=(0, 1, 0), bumps=lambda u, v: .06 * np.sin(v * 60) * smooth(.8, .3, v))
        for i in range(5):
            y, k, x = 1.455 - i * .102, 1 - .05 * i, .282 + .006 * i
            hung = lambda p, h=1 - .16 * i, s='clavL' if q > 0 else 'clavR': {s: np.full(p.shape[:-1], h), 'chest': np.full(p.shape[:-1], 1 - h)}
            low, high = y + .046 * k - .010, y + .102 - .046 * (k + .05) + .010
            sway = lambda p, s='clavL' if q > 0 else 'clavR': (lambda h: {s: h, 'chest': 1 - h})(np.clip(1 - .16 * (1.455 + .050 - p[..., 1]) / .102, 0, 1))
            tube('thread', [(q * x, high, .004), (q * (x - .003), low, .004)], [.0026, .0026], 5, 2, (8, 8), flat(copper), sway)
            if i:
                ball('knot', (q * (x - .002), (low + high) / 2, .004), .0088, 7, 5, (20, 20), RUBY, whole(sway, q * x, (low + high) / 2, .004))
            plate('charm', [(q * x, y - .046 * k, .004), (q * (x + .027 * k), y, .004), (q * x, y + .046 * k, .004), (q * (x - .027 * k), y, .004)], .009, (44, 44), lambda c: mix(mix('#f4f6fb', dusk, .5 * smooth(.2, .45, np.abs(c.v - .5))), '#ffffff', line(c.v - .5, .06, .05)), hung)
    legs('#1d1b23')
    boots('#2a2028', '#120e13', copper, top=.36)

    def swirls(c, k, d):
        n = noise(c.u * 5 + 1.5 * noise(c.u * 3, c.v * 4, 2), c.v * 7, 5)
        return mix(mix(k, dusk, .55 * smooth(.36, .66, n)), '#e6e8f2', .28 * line(n - .40, .03, .10))
    sleeve('sleeve', [(.90, .062, .088), (1.00, .063, .080), (1.15, .054, .062), (1.30, .054, .064), (1.40, .054, .067), (1.445, .042, .056), (1.478, .016, .028)], (180, 190), panel(silver, night, .60, .4, [(.012, .011, wine), (.026, .0016, copper)], swirls, sides=False, start=.25), bag=2.7, slope=1.5, lining=deep)

    def visage(k, X, Y):
        """An embroidered ghost mask as worn in temple plays: horned, scowling and fanged, in a wreath of fire. It fills -1 to 1 each way."""
        r, a, x = np.hypot(X, Y), np.arctan2(X, Y), np.abs(X)
        # Tongues of fire that all lean one way.
        tongue = .92 + .34 * np.mod(a / TAU * 13 + .35 * np.sin(r * 5), 1) ** 1.6
        k = mix(k, wine, .92 * smooth(.05, -.05, r - tongue))
        k = mix(k, deep, .75 * smooth(.05, -.10, r - tongue + .20))
        k = mix(k, copper, .85 * line(r - tongue + .10, .022, .035) * (r > .5))
        # Horns.
        up = np.clip((Y - .46) / .68, 0, 1)
        horn = smooth(.03, -.03, np.abs(x - .27 - .40 * np.sin(up * 2.3)) - .125 * (1 - up) ** .75) * (Y > .44) * (Y < 1.14)
        k = mix(k, mix('#d9cdbf', copper, .7 * line(np.mod(up * 6, 1) - .5, .12, .1)), horn)
        # The face: broad cheekbones and a narrow chin.
        wide = .60 * np.sqrt(np.clip(1 - ((Y - .06) / .84) ** 2, 0, 1)) * (1 - .30 * np.clip(-Y - .1, 0, 1) ** .8) + .05 * np.exp(-((Y + .06) / .14) ** 2)
        f = smooth(.035, -.035, x - wide)
        k = mix(k, '#2a0f16', smooth(.09, .02, x - wide - .02) * (np.abs(Y - .06) < .86) * .8)
        hollow = .75 * smooth(wide - .22, wide, x) + .55 * np.exp(-((x - .27) / .20) ** 2 - ((Y - .16) / .13) ** 2) + .45 * np.exp(-((x - .33) / .12) ** 2 - ((Y + .34) / .16) ** 2)
        skin_ = mix('#dcd4d2', '#7d7690', np.clip(hollow, 0, .9))
        # Brows like flames, slanted eyes with an ember in each, a flared nose, and a curl on each cheek.
        t = np.clip((x - .05) / .50, 0, 1)
        brow = smooth(.02, -.02, np.abs(Y - .17 - .36 * t ** 1.3) - .085 * np.sin(np.clip(t, 0, 1) * PI) ** .6) * (x > .05) * (x < .55)
        skin_ = mix(skin_, wine, brow)
        lean = Y - .045 - .42 * (x - .27)
        eye = smooth(.12, -.12, np.hypot((x - .27) / .185, lean / .070) - 1)
        skin_ = mix(skin_, '#190a0f', smooth(.25, -.05, np.hypot((x - .27) / .20, lean / .085) - 1))
        skin_ = mix(skin_, '#f0a24a', eye * smooth(.075, .045, np.hypot(x - .25, lean)))
        nose = np.maximum(line(x - .055 - .10 * np.clip((.05 - Y) / .3, 0, 1) ** 2, .018, .03) * (Y < .12) * (Y > -.24), smooth(.1, -.1, np.hypot((x - .085) / .055, (Y + .235) / .030) - 1))
        curl = scroll(x - .37, Y + .16, 9., .105)
        skin_ = mix(skin_, wine, np.clip(.80 * nose + .75 * curl, 0, 1))
        # A wide mouth drawn up at the corners, with a row of teeth and two long fangs.
        gape = Y + .52 - .75 * x ** 2
        open_ = .115 * np.clip(1 - (x / .43) ** 2.4, 0, 1)
        skin_ = mix(skin_, wine, smooth(.045, .02, np.abs(gape) - open_) * (x < .47))
        skin_ = mix(skin_, '#1a070c', smooth(.02, -.01, np.abs(gape) - open_) * (x < .43))
        teeth = smooth(.02, -.01, np.abs(gape) - open_ * .78) * (np.abs(np.mod(X * 8, 1) - .5) < .41) * (np.abs(gape) > .012) * (x < .37)
        skin_ = mix(skin_, '#e9e0d2', .9 * teeth)
        fang = smooth(.02, -.01, np.abs(x - .25) - .055 * np.clip((gape + .24) / .30, 0, 1)) * (gape > -.24) * (gape < .06)
        skin_ = mix(skin_, '#fbf4e6', fang)
        k = mix(k, skin_, np.maximum(f, fang * (x < .33)))
        return mix(k, ember, smooth(.1, -.1, np.hypot(X / .055, (Y - .52) / .115) - 1))

    def masked(long, wide, rows, s):
        def fn(c, k, d):
            k = swirls(c, k, d)
            for at in rows:
                k = visage(k, (c.u - .5) * wide / s, ((1 - c.v) * long - at) / s)
            return k
        return fn
    jag = lambda n, h: lambda u: h * (np.abs(np.mod(np.clip(u, 0, 1) * n, 1) - .5) * 2 - .5)
    rim = [(.006, .006, wine), (.0145, .0016, copper)]
    skirt('under', -PI, PI, 1.00, .075, -.012, (320, 110), panel(deep, '#1c0d14', .92, 1.5, [(.016, .020, '#8a2a22'), (.003, .007, ember)], sides=False), 52, 11, pleats=(26, .007), hem=jag(26, .05), lining='#120a0e')
    skirt('front', -.52, .52, 1.00, .15, .010, (170, 330), panel(silver, night, .85, .26, rim, masked(.85, .26, (.22, .54), .098)), 12, 11, pleats=(5, .003), lining=wine)
    for lo, hi in ((.60, 1.62), (-1.62, -.60)):
        skirt('flank', lo, hi, 1.00, .17, .004, (170, 310), panel(silver, night, .83, .26, rim, masked(.83, .26, (.30,), .100)), 12, 10, pleats=(7, .005), lining=wine)
    skirt('back', 1.70, TAU - 1.70, 1.00, .15, .004, (330, 300), panel(silver, night, .85, .72, rim, masked(.85, .72, (.36,), .185)), 24, 10, pleats=(9, .007), lining=wine)
    # Long dark strips, burning at the ends.
    for a, l in ((.42, .09), (.68, .06), (1.28, .10), (1.72, .06), (2.45, .08)):
        for q in (1, -1):
            skirt('strip', q * a - .085, q * a + .085, 1.02, l, .020, (34, 210), panel(char, deep, .93, .042, [(.018, .022, '#7a2420'), (.004, .008, ember)], sides=False, start=.55), 3, 10, hem=jag(2, .035), lining=deep)
    belt('sash', .990, 1.104, .019, (240, 44), lambda c: mix(COPPER(c), deep, np.maximum(line(np.abs(c.v - .5) - .27, .03, .02), line(np.hypot((np.mod(c.u * 20, 1) - .5) * .8, c.v - .5), .16, .06) * .8)))
    ball('buckle', (0, 1.047, .135), (.026, .030, .012), 10, 8, (40, 40), COPPER, on('hips'))
    ball('stone', (0, 1.047, .145), (.011, .015, .008), 8, 6, (24, 24), RUBY, on('hips'))


def make(looks):
    """Makes the one asked for. `looks` is name to (how it is cut, the colour of its shadows)."""
    out, look = sys.argv[sys.argv.index('--') + 1:][:2]
    cut, shadow = looks[look]
    cut()
    finish(look, os.path.abspath(out), shadow)


if __name__ == '__main__':
    make({'cloud': (cloud, '#7f93b8'), 'night': (night, '#5a5866'), 'blade': (blade, '#6c7290'), 'demon': (demon, '#5c4a66')})
