"""Makes the four who walk the path beside the first heroes: one with bare fists, a dancer with fans, a flute player and an archer.

    blender -b --factory-startup --python art/heroes.py -- src/assets/hero-tiger.glb tiger

Looks: tiger (fighter in charcoal and tiger stripes), ember (phoenix red and gold), moon (silver hair, midnight blue), falcon (teal and
saffron, dressed for riding). Set DRAFT=1 for a quick, grainy version. The pieces come from art/folk.py, art/hero.py and art/robe.py.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from folk import *  # noqa: E402,F403
from hero import HY, PAD, PI, TAU, math, np  # noqa: E402


# Patterns ---------------------------------------------------------------------
def stripes(long, dark, girth=1.2, every=.052, strength=.92, seed=2):
    """The pelt of a tiger: bands that swell, taper and break off, a little uneven."""
    def fn(c, k, d):
        x = c.x if hasattr(c, 'x') else np.arctan2(c.P[..., 0], c.P[..., 2]) / TAU * girth
        y = c.y if hasattr(c, 'y') else (1 - c.v) * long
        w = y / every + .55 * np.sin(x * 21 + seed) + .35 * noise(x * 14, y * 9, seed)
        i = np.floor(w)
        t = np.mod(w, 1) - .5
        run = np.mod(x * 6.5 + np.sin(i * 12.9 + seed) * 3.1, 1)
        wide = .30 * np.sin(PI * run) ** .6
        return mix(k, dark, strength * smooth(.05, -.05, np.abs(t) - wide))
    return fn


def flames(long, inner, outer, girth=1.42, n=16, high=.20, strength=.95):
    """Tongues of fire that rise from the hem, a small one between every two great ones."""
    def fn(c, k, d):
        x = (c.x if hasattr(c, 'x') else np.arctan2(c.P[..., 0], c.P[..., 2]) / TAU * girth) / girth * n
        y = c.y if hasattr(c, 'y') else (1 - c.v) * long
        for size, at in ((1., 0.), (.62, .5)):
            i = np.floor(x + at)
            q = x + at - i - .5
            h = high * size * (.86 + .28 * np.mod(np.sin(i * 91.7) * 437.5, 1))
            t = np.clip(y / h, 0, 1.2)
            q = q - .16 * np.sin(t * 4.2) * t
            half = .46 * (1 - t) ** .75 * (t < 1)
            body = smooth(.05, -.03, np.abs(q) - half)
            core = smooth(.05, -.03, np.abs(q) - half * .52) * (t < .72)
            k = mix(mix(k, outer, strength * body), inner, strength * .85 * core)
        return k
    return fn


def eyes(long, wide, rim, ring_, heart, at=.115, r=.030):
    """The eye at the end of a phoenix's tail feather, with barbs that run up to it. For one narrow panel."""
    def fn(c, k, d):
        x = c.x if hasattr(c, 'x') else (c.u - .5) * wide
        y = c.y if hasattr(c, 'y') else (1 - c.v) * long
        barb = np.abs(np.mod((y + np.abs(x) * .9) / .0125, 1) - .5)
        k = mix(k, rim, .42 * line(barb, .10, .10) * smooth(.06, .16, y) * smooth(long * .75, long * .35, y))
        k = mix(k, rim, line(x, .0012, .0015) * (y > at))
        q = np.hypot(x, (y - at) * .74) / r
        for far, tone in ((1., rim), (.80, ring_), (.52, heart), (.22, rim)):
            k = mix(k, tone, smooth(far + .04, far - .04, q))
        return k
    return fn


def moons(long, silver, dark, up=.105, r=.020, step=.118, girth=1.42):
    """The moon as it waxes and wanes, one after another above the hem, on a line of small stars."""
    def fn(c, k, d):
        round_ = getattr(c, 'girth', girth)
        s = round_ / max(1, round(round_ / step))
        x = c.x if hasattr(c, 'x') else np.arctan2(c.P[..., 0], c.P[..., 2]) / TAU * girth
        y = (c.y if hasattr(c, 'y') else (1 - c.v) * long) - up
        i = np.floor(x / s + .5)
        X = x - i * s
        phase = np.mod(i, 8) / 8 * 2 - 1
        disc = smooth(1.05, .95, np.hypot(X, y) / r)
        shade = smooth(1.05, .95, np.hypot(X - r * 1.9 * phase, y) / r)
        k = mix(k, silver, disc * (1 - .93 * shade * (np.abs(phase) < .99)))
        k = mix(k, silver, .8 * line(np.hypot(X, y) - r * 1.0, .0007, .0009))
        for dy in (-.034, .034):
            k = mix(k, silver, .75 * line(y - dy, .0008, .0010))
        Y = np.mod(x / s, 1) - .5
        star = np.minimum(np.abs(Y * s) * 3.2 + np.abs(y), np.abs(Y * s) + np.abs(y) * 3.2)
        return mix(k, silver, .95 * smooth(.0085, .0055, star))
    return fn


def starry(long, wide, colour, n=1., seed=4):
    """Stars strewn over night-blue silk, small and smaller, thick at the hem and thin above."""
    def fn(c, k, d):
        x, y = (c.x, c.y) if hasattr(c, 'x') else (np.arctan2(c.P[..., 0], c.P[..., 2]) / TAU * wide, (1 - c.v) * long)
        for every, r, dim in ((.052 / n, .0021, .95), (.031 / n, .0012, .6)):
            i, j = np.floor(x / every), np.floor(y / every)
            h = lambda q: np.mod(np.sin(i * 127.1 + j * 311.7 + q * 74.7 + seed + every * 900) * 43758.5453, 1)
            X, Y = x - (i + .2 + .6 * h(1)) * every, y - (j + .2 + .6 * h(2)) * every
            q = np.minimum(np.abs(X) * 4 + np.abs(Y), np.abs(X) + np.abs(Y) * 4)
            k = mix(k, colour, dim * smooth(r * 2.3, r * .9, q) * (h(3) < .30 + .55 * smooth(.62, .05, y / long)))
        return k
    return fn


def snug(top=1.476, end=.92):
    """Radii of a sleeve that lies close on a man's arm."""
    return [r for r in ((end, .026, .030), (1.02, .036, .040), (1.13, .041, .045), (1.17, .042, .047), (1.28, .047, .054), (1.37, .050, .060), (1.42, .046, .058), (1.45, .036, .049), (top, .014, .026)) if r[0] >= end]


def slim(end=.92):
    """The same for a woman's."""
    return [r for r in ((end, .023, .026), (1.02, .030, .033), (1.13, .035, .038), (1.17, .036, .040), (1.28, .040, .046), (1.37, .042, .051), (1.42, .039, .048), (1.45, .030, .040), (1.476, .010, .016)) if r[0] >= end]


def prayer_beads(n, r, paint, a0=1.02, drop=.150, top=1.470, big=None):
    """A long string of wooden beads round the neck, lying on the chest."""
    for i in range(n):
        t = i / (n - 1) * 2 - 1
        a = a0 * np.sign(t) * abs(t) ** .80
        y = top - drop * (1 - abs(t) ** 2.2) - .010
        p = torso(np.array(a), np.array(y), .020)
        k = r * (1.45 if big and i == n // 2 else 1)
        pebble('bead', tuple(float(q) for q in p), np.eye(3) * k, (18, 18), big if big and i == n // 2 else paint, whole(w_torso, *[float(q) for q in p]), 8, 6)


# Looks ------------------------------------------------------------------------
def tiger():
    """A fighter from the western passes, who needs no weapon: a charcoal vest over rolled linen, a tiger's pelt round the hips, bronze on the forearms and a string of heavy beads."""
    skin, shade = '#f3cfb2', '#c98f72'
    coal, storm, night_, linen, sand = '#2c2826', '#4b4541', '#1b1816', '#ece3d2', '#c9b592'
    pelt, cream, black, red, wine = '#d98a35', '#f3e2bd', '#1d1512', '#b8372c', '#6d1d1a'
    BRONZE, IRONWOOD = metal('#b27c34', '#ffe3a0', '#54340f'), metal('#6a2a20', '#d98a6a', '#2c0f0b', GEM)
    TOPAZ = metal('#e59a24', '#fff0b0', '#7a430c')
    face(jaw=.85, chin=1.05, long=.10, cheek=.45, hollow=.20, brow=.85, nose=1.03, lips=.95, taper=.15, wide=1.0)
    vars(BUILD).update(neck=1.10, limb=1.06, hand=1.06)
    body_skin(skin, shade, '#1b1311')
    hands(skin, shade, glove='#34291f')
    hairline(skin, shade, '#15100f')
    inks = ('#211b1c', '#3d3332', '#80695a')
    hair, top, crown = hair_paint(*inks, shine=.26, low=.62), hair_paint(*inks, shine=.46, seed=4, rim=.30), hair_paint(*inks, shine=.46, seed=2, fine=7, ring=True)
    # Hair: tied up high and out of the way, short enough to fight in ---------
    cap(crown, knot=(0, .97, -.24), rise=.018, front=.013, side=.007, part=.5, bind=.40)
    sweep(top, n=25, spread=1.28, bow=.18, seed=121, wide=.0122, nu=3)
    sweep(top, n=13, spread=1.05, bow=.12, seed=122, name='hair-nape', start=-.03, back=True, nu=3, nv=8, wide=.0140)
    tube('bind', [(0, 1.782, -.036), (0, 1.797, -.042), (0, 1.826, -.055), (0, 1.836, -.060)], [(.031, .031), (.029, .029), (.027, .027), (.021, .021)], 12, 4, (80, 28), lambda c: mix(mix(red, wine, .7 * line(np.mod(c.v * 5, 1) - .5, .14, .1)), BRONZE(c), line(np.abs(c.v - .5) - .38, .07, .04)), on('head'))
    tail(hair, n=15, thin=13, wide=.030, seed=126, spine=[(0, 1.822, -.052), (0, 1.874, -.076), (0, 1.892, -.118), (.002, 1.846, -.162), (.006, 1.748, -.184), (.004, 1.640, -.176), (-.004, 1.535, -.170), (-.008, 1.445, -.180)],
         size=[(0, .018, .018), (.12, .046, .038), (.30, .070, .046), (.52, .078, .046), (.76, .062, .036), (.92, .034, .022), (1, .014, .009)])
    for q in (1, -1):
        ribbon('tails', [(q * .016, 1.812, -.066), (q * .040, 1.822, -.120), (q * .060, 1.752, -.172), (q * .070, 1.630, -.192), (q * .080, 1.480, -.196), (q * .088, 1.330 + .04 * q, -.204)], .0098, lambda c: mix(mix(red, wine, .6 * smooth(.2, .8, noise(c.u, c.v * 9, 3))), BRONZE(c), line(c.v - .965, .014, .006)), mirror=1, nv=14, px=(28, 180))
    front_locks(hair, clothes(.036), low=1.42, n=3, wave=1.3, seed=127, snug=.016, fan=1.2)
    bangs(top, ((1, .06, .40, .98, -.54, .0096), (1, .05, .28, .72, -.10, .0082), (1, .11, .55, 1.08, -.30, .0090), (1, .02, .15, .38, .06, .0050),
                (-1, .06, .38, .92, -.36, .0094), (-1, .03, .22, .60, .02, .0076), (-1, .11, .54, 1.06, -.60, .0092), (-1, -.04, .06, .26, .14, .0044)), seed=128, air=.019)
    strays(top, [(q, [over(a, .88, .001), over(a + .08, .76, .013), near(a + .18, .60, .040 + .010 * k), near(a + .28, .42, .052 + .012 * k)]) for q, a, k in ((1, .85, 0), (1, 1.45, 1), (1, 2.35, .4), (-1, 1.05, 1), (-1, 1.65, .2), (-1, 2.55, 1))], wide=.0056, root=.12)
    headband('headband', .335, .0125, (300, 22), lambda c: mix(mix(red, wine, .5 * noise(c.u * 30, c.v * 3, 4)), BRONZE(c), np.maximum(line(np.abs(c.v - .5) - .42, .05, .03), line(np.abs(np.mod(c.u + .5, 1) - .5) - 0, .032, .006))), tilt=-.05)
    pebble('stud', (0, 1.712, .114), np.diag([.0125, .0095, .0050]), (30, 24), TOPAZ, on('head'), 9, 6)
    # Clothes ---------------------------------------------------------
    trunk('robe', 1.00, 1.505, .006, (230, 120), torso_paint(coal, skin, shade, 1.345, .052, linen))
    neckline(strip(linen, sand, .0082, .0020), .0076, 1.345, .052, width=.0082)
    lapels(('collar1', .66, .30, 1.220, .015, strip(linen, sand, .015)),
           ('collar2', .98, .34, 1.080, .029, strip(red, BRONZE_FLAT, .029, .0026, lambda c, k: mix(k, '#f0c06a', .65 * scroll(c.v * .46, (c.u - .5) * .058, .060, .0150))), (44, 170)))
    prayer_beads(27, .0098, lambda c: IRONWOOD(c), a0=1.10, drop=.205, big=TOPAZ)
    legs(night_)
    trousers('#3b3633', '#211d1b', top=.40, full=1.08)
    boots('#33271f', '#15100d', '#c08a3e', top=.44, wrap='#c9b592')
    seams = lambda c: mix(mix(linen, sand, .55 * smooth(.35, .7, noise(c.u * 5, c.v * 6, 2))), '#a08a68', .6 * line(np.abs(np.mod(c.u + .25, 1) - .5) - .16, .012, .012))
    sleeve('arm', snug(end=1.02), (110, 110), seams, end=1.02, slope=.0, lining=None, nu=12, nv=11, folds=.7)
    # A short sleeve of the vest, broad and stiff, piped with bronze.
    sleeve('sleeve', [(1.262, .078, .090), (1.31, .068, .080), (1.38, .060, .073), (1.44, .046, .060), (1.478, .016, .028)], (170, 90), panel(coal, storm, .22, .42, [(.0070, .0030, BRONZE_FLAT), (.0170, .0012, red)], sides=False, start=.2), end=1.262, bag=1.10, slope=.55, lining=red, nv=9)
    for q in (1, -1):
        puff = lambda c: mix(linen, '#b49f7c', .7 * smooth(.45, .7, noise(c.u * 16, c.v * 3, 5)))
        tube('puff', [(q * .174, 1.150, -.002), (q * .174, 1.125, -.004), (q * .174, 1.098, -.003), (q * .174, 1.082, -.001), (q * .174, 1.078, 0)], [(.045, .050), (.053, .060), (.053, .058), (.044, .049), (.036, .041)], 14, 6, (90, 40), puff, w_arm, bumps=lambda u, v: .05 * np.sin(u * TAU * 8 + v * 5))
        claw = lambda c: mix(mix(BRONZE(c), '#3a2410', .75 * np.maximum(line(np.abs(np.mod(c.u * 3 + .5, 1) - .5) - .20 - .10 * np.sin(c.v * 7), .035, .03) * line(c.v - .5, .30, .03), line(np.abs(c.v - .5) - .33, .014, .012))), '#2c2018', smooth(.97, 1, c.v))
        tube('bracer', [(q * .174, 1.094, 0), (q * .174, 1.084, 0), (q * .174, 1.030, 0), (q * .174, .960, .001), (q * .174, .918, .002), (q * .174, .902, .002), (q * .174, .896, .002)], [(.047, .051), (.0525, .0575), (.048, .053), (.037, .042), (.036, .041), (.038, .043), (.022, .026)], 16, 9, (130, 110), claw, w_cuff)
        # Ridges like claws along the outside.
        for z in (-.024, 0, .024):
            plated = lambda p, q=q: w_cuff(np.broadcast_to(np.array([q * .174, 1.00, 0]), p.shape))
            tube('claw', [(q * (.174 + .036), .930, z * .7), (q * (.174 + .055), .990, z), (q * (.174 + .066), 1.055, z * 1.05), (q * (.174 + .064), 1.110, z * 1.1)], [(.0040, .0045), (.0070, .0060), (.0060, .0055), (.0006, .0006)], 7, 7, (24, 50), BRONZE, plated)
    # Split skirts to the knee, and the pelt over them.
    skirt('under', -PI, PI, 1.00, .47, -.010, (320, 90), panel(storm, coal, .53, 1.3, [(.007, .0036, BRONZE_FLAT)], sides=False), 42, 9, pleats=(15, .007), lining=night_)
    fell = panel(pelt, '#b9651f', .48, 1.25, [(.010, .010, cream)], stripes(.48, black), sides=False, start=.5)
    skirt('coat', .50, TAU - .92, 1.00, .52, .010, (440, 150), fell, 46, 10, pleats=(8, .008), hem=ragged(19, .030, 5), lining='#7a4a22')
    skirt('apron', -.30, .30, 1.00, .30, .016, (110, 170), laid_flat(.70, panel(red, wine, .70, .17, [(.0060, .0034, BRONZE_FLAT)], lambda c, k, d: mix(k, '#f0c06a', .80 * scroll(c.x, c.y - .085, .075, .024)))), 9, 12, pleats=(5, .003), hem=lambda u: -.050 * (1 - np.abs(np.clip(u, 0, 1) * 2 - 1)), lining=wine)
    rim_ = lambda c: mix(mix(cream, '#c79a5a', smooth(.7, .0, c.v)), '#fffaf0', .7 * smooth(.45, 1, c.v))
    fur('coat', [(.985, 54), (.955, 50)], .040, .0070, rim_, seed=23, lift=.18)
    belt('sash', .985, 1.120, .018, (280, 48), lambda c: mix(mix(red, wine, .75 * smooth(.35, .7, noise(c.u * 26, c.v * 5, 3))), '#4a1210', .7 * line(np.mod(c.v * 5 + .3 * np.sin(c.u * 40), 1) - .5, .05, .1)))
    belt('belt2', 1.020, 1.080, .026, (260, 28), lambda c: mix(mix('#3a2a1e', '#1a120d', line(np.abs(c.v - .5) - .42, .05, .04)), BRONZE(c), line(np.hypot((np.mod(c.u * 20, 1) - .5) * 1.0, (c.v - .5) * .9), .22, .06)), nv=4)
    ball('buckle', (0, 1.050, .138), (.040, .034, .012), 16, 9, (70, 60), lambda c: mix(BRONZE(c), '#3a2410', .6 * line(np.hypot(c.P[..., 0], c.P[..., 1] - 1.050) - .024, .0014, .002)), on('hips'))
    ball('stone', (0, 1.050, .150), (.0135, .0135, .008), 10, 7, (28, 28), TOPAZ, on('hips'))
    skirt('sashtail', .74, .92, 1.03, .50, .036, (36, 170), panel(red, wine, .53, .036, [(.004, .0016, BRONZE_FLAT)], start=.3), 3, 10, hem=ragged(2, .04, 3), lining=wine)


BRONZE_FLAT = '#d29a48'


def ember():
    """A dancer of the southern flame: scarlet and gold, a phoenix over her brow, fitted sleeves under short wings of silk, and a skirt cut like a bird's tail."""
    skin, shade = '#ffeadd', '#ecb097'
    scarlet, flame, sun, cream, wine, gold = '#cf3322', '#ef7a30', '#ffc55e', '#fff4e4', '#7c1518', '#e2ae4c'
    GARNET = metal('#d8391f', '#ffd9b0', '#6a100c')
    woman()
    face(jaw=-.34, chin=.14, long=.04, cheek=.30, hollow=-.45, brow=-.50, nose=.84, lips=1.25, taper=.0, wide=.95)
    body_skin(skin, shade, '#21110e')
    hands(skin, shade)
    hairline(skin, shade, '#1c0e0c')
    inks = ('#26130f', '#51281d', '#b4714c')
    hair, top, crown = hair_paint(*inks, shine=.26, low=.60), hair_paint(*inks, shine=.48, seed=4, rim=.24), hair_paint(*inks, shine=.48, seed=2, fine=7, ring=True)
    # Hair: coiled high, the rest in long waves ------------------------------
    cap(crown, knot=(0, .93, -.36), rise=.020, front=.013, side=.011, part=.62)
    coat = clothes(.026)
    back_hair(hair, coat, n=13, end=.86, wide=.028, seed=143, wave=.020, loose=9, root=.05)
    swept(hair, coat, n=3, wide=.0155, end=1.18, lane=.31, seed=145, cover=.75, root=.08)
    sweep(top, n=21, spread=1.12, bow=.17, seed=144, wide=.0138, nu=3)
    front_locks(hair, clothes(.030, cape=(.206, .148, 1.396, .018), bump=((1.285, .070, .026),)), low=1.10, n=4, wave=1.5, seed=147, snug=.013, fan=1.2, wide=.0068)
    bangs(top, ((1, .06, .30, .86, -.50, .0088), (1, .05, .22, .66, -.14, .0074), (1, .11, .50, 1.05, -.66, .0088), (1, .03, .14, .44, .08, .0044),
                (-1, .06, .42, .98, -.36, .0092), (-1, .05, .32, .82, -.08, .0076), (-1, .11, .55, 1.08, -.62, .0088)), seed=148, air=.013)
    bun(crown, r=.036, y=1.790, z=-.052)
    for q in (1, -1):
        ringlet(crown, (.010, 1.800, -.060), (.026, .040), lean=.34, turn=.55, back=.30, mirror=q)
    wings((0, 1.792, -.006), GOLD, GARNET, 1.45, n=5)
    # Three tail feathers stream back from the crown on either side.
    for q in (1, -1):
        for up, out, l in ((.95, .55, .170), (.62, .85, .150), (.25, 1.0, .125)):
            feather((q * .030, 1.800, -.050), (q * out, up, -.62), l, .0125, '#b3211a', '#ffb54c', on('head'), face_=(q * .2, .3, 1))
        beads((q * .078, 1.778, .006), .052, 6, .0029, GOLD, GARNET, sway=q * .004)
        beads((q * .0700, 1.602, -.010), .016, 3, .0027, GOLD, GARNET)
        ribbon('tails', settle([(q * .020, 1.788, -.092), near(PI - .20, .38, .036), near(PI - .28, .02, .040), (.046, 1.46, -.134), (.056, 1.30, -.146), (.064, 1.10, -.150), (.074, .92, -.150)], coat, .025), .0088, lambda c: mix(mix(scarlet, sun, smooth(.55, 1, c.v)), gold, line(np.minimum(c.u % .5, .5 - c.u % .5), .035, .03)), mirror=q, nv=15, px=(28, 200))
    # Robes -----------------------------------------------------------
    trunk('robe', 1.03, 1.505, .004, (230, 120), torso_paint('#8e2019', skin, shade, 1.392, .042, cream), folds=.0013)
    neckline(strip(cream, '#ead2b4', .0078, .0018), .0055, 1.392, .042)
    lapels(('collar1', .62, .30, 1.232, .012, strip(cream, '#ead2b4', .012)),
           ('collar2', .80, .32, 1.176, .013, strip(sun, flame, .013, .0018)),
           ('collar3', 1.02, .34, 1.115, .023, strip(scarlet, gold, .023, .0020, lambda c, k: mix(k, sun, .85 * scroll(c.v * .46, (c.u - .5) * .046, .052, .0120)))))
    nape(rimmed(cream, '#ead2b4'), high=1.508, gap=.0145, name='nape-in')
    nape(rimmed(scarlet, gold), high=1.500, gap=.021)
    cloud_collar((480, 96), lobed(scarlet, gold, 9, sun), lobes=9, deep=.040, reach=(.204, .144), low=1.392, a0=.52, off=.020, lining=wine)
    legs('#f6e2cf')
    boots('#c23a28', '#5a1412', gold, top=.34, wrap='#f3c27a')
    cloth = lambda c: mix(mix(scarlet, wine, .5 * smooth(.35, .7, noise(c.u * 5, c.v * 7, 2))), gold, .8 * line(np.abs(np.mod(c.u + .25, 1) - .5) - .16, .010, .008))
    sleeve('arm', slim(end=.93), (110, 130), cloth, end=.93, slope=.0, lining=None, nu=12, nv=13, folds=.5)
    # Wings of silk from the shoulder to the elbow, their edge cut into feathers.
    sleeve('cape', [(1.120, .072, .100), (1.18, .064, .084), (1.27, .054, .066), (1.37, .049, .060), (1.43, .042, .053), (1.462, .022, .034), (1.476, .010, .016)], (210, 120), panel(flame, scarlet, .36, .46, [(.0075, .0065, gold), (.0185, .0013, cream)], lambda c, k, d: mix(k, sun, .80 * line(np.abs(np.mod(c.u * 9, 1) - .5) * 1.1 + ((1 - c.v) * .36 - .030) * 7 - .30, .10, .05) * ((1 - c.v) * .36 < .11)), sides=False, start=.1), end=1.120, bag=1.7, slope=1.15, lining=sun, nv=12, start=.088)
    for q in (1, -1):
        tube('bracer', [(q * .174, 1.066, 0), (q * .174, 1.058, 0), (q * .174, 1.00, 0), (q * .174, .946, 0), (q * .174, .914, 0), (q * .174, .907, 0)], [(.028, .031), (.0315, .0355), (.0290, .0330), (.0250, .0290), (.0250, .0295), (.015, .019)], 14, 8, (100, 90),
             lambda c: mix(mix(GOLD(c), wine, .85 * line(np.abs(np.mod(c.u * 5, 1) - .5) - .5 * (1 - np.mod(c.v * 3, 1)), .10, .06) * line(c.v - .53, .36, .02)), '#fff0c0', .5 * line(np.abs(c.v - .53) - .40, .018, .012)), w_cuff)
    # The skirt: pleats that burn from cream to orange, and seven tail feathers over them, long behind and short before.
    skirt('under', -PI, PI, 1.09, .050, -.010, (420, 160), panel(cream, flame, 1.04, 1.5, [(.012, .010, scarlet), (.0265, .0013, gold)], flames(1.04, sun, scarlet, 1.5, 22, .17, .72), sides=False, start=.30), 54, 14, pleats=(34, .0062), lining='#c9713a', weigh=w_gown, fold=.016)
    for i, (a, w, low) in enumerate(((2.20, .40, .190), (1.52, .40, .300), (.86, .36, .420))):
        for q in (1, -1):
            lo, hi = sorted((q * (a - w), q * (a + w)))
            skirt('feather-skirt', lo, hi, 1.09, low, .010 + .0035 * (2 - i) + .0012 * (q > 0), (170, 230), laid_flat(1.09 - low, panel(scarlet, wine if i == 0 else flame, 1.09 - low, .22, [(.0065, .0055, gold)], eyes(1.09 - low, .30, gold, '#fff0cf', wine, at=.135, r=.040), start=.45)), 14, 13, pleats=(5, .004), hem=lambda u: -.105 * np.sin(PI * np.clip(u, 0, 1)) ** .8, lining=sun, weigh=w_gown, fold=.018)
    skirt('train', PI - .52, PI + .52, 1.09, .150, .026, (210, 250), laid_flat(.94, panel(scarlet, wine, .94, .30, [(.0070, .0060, gold)], eyes(.94, .36, gold, '#fff0cf', wine, at=.150, r=.050), start=.45)), 17, 14, pleats=(5, .004), hem=lambda u: -.080 * np.sin(PI * np.clip(u, 0, 1)) ** .8, lining=sun, weigh=w_gown, fold=.020)
    belt('sash', 1.044, 1.148, .0140, (300, 48), lambda c: mix(mix(wine, gold, line(np.abs(c.v - .5) - .42, .036, .02)), sun, .90 * scroll((c.u - .5) * .74, (c.v - .5) * .110, .062, .020)))
    belt('cord', 1.086, 1.102, .0200, (120, 12), lambda c: mix(gold, '#fff0c8', .8 * (np.mod(c.u * 46 + c.v, 1) > .55)), nv=4)
    wings((0, 1.090, .122), GOLD, GARNET, .74, n=4, weigh=whole(w_torso, 0, 1.094, .1))
    silk_ = lambda c: mix(flame, scarlet, .8 * line(np.minimum(c.u, 1 - c.u), .10, .08))
    for x, l in ((-.10, .34), (.105, .26)):
        skirt('sashtail', x - .060, x + .060, 1.080, l, .040 + (x > 0) * .003, (36, 190), laid_flat(.80, panel(sun, scarlet, .80, .026, [(.003, .0014, gold)], start=.1)), 2, 12, lining=cream, weigh=w_gown)
    bow((0, 1.098, -.114), .086, silk_, whole(w_torso, 0, 1.094, -.1), droop=.34, ahead=-1)


def moon():
    """She who plays to the moon: hair like silver, a robe of midnight silk with the moon waxing and waning along its hem, wide sleeves full of stars."""
    skin, shade = '#fbeef0', '#cfaebd'
    night_, indigo, dusk, lilac, pale, silver_ = '#1d2340', '#343f6c', '#6873aa', '#b4bcec', '#eef0fc', '#dfe5f6'
    MOONSTONE = metal('#a9b8f0', '#ffffff', '#4a5596')
    woman()
    face(jaw=-.38, chin=.12, long=.06, cheek=.22, hollow=-.45, brow=-.55, nose=.82, lips=1.1, taper=.02, wide=.95)
    body_skin(skin, shade, '#6f7690')
    hands(skin, shade)
    hairline(skin, shade, '#767d99')
    inks = ('#8b93b0', '#c3cae0', '#ffffff')
    hair, top, crown = hair_paint(*inks, shine=.30, low=.62), hair_paint(*inks, shine=.42, seed=4, rim=.30), hair_paint(*inks, shine=.42, seed=2, fine=7, ring=True)
    # Hair ------------------------------------------------------------
    cap(crown, knot=(0, .91, -.41), rise=.019, front=.012, side=.010, part=.60)
    coat = clothes(.024)
    back_hair(hair, coat, n=14, end=.70, wide=.026, seed=163, wave=.006, loose=8, root=.05)
    swept(hair, coat, n=3, wide=.0148, end=1.10, lane=.30, seed=165, cover=.70, root=.08)
    sweep(top, n=21, spread=1.10, bow=.13, seed=164, wide=.0135, nu=3)
    front_locks(hair, clothes(.028, bump=((1.285, .070, .026),)), low=1.00, n=4, wave=.5, seed=167, snug=.012, fan=.9, wide=.0072)
    bangs(top, ((1, .05, .32, .86, -.30, .0082), (1, .06, .44, .98, -.60, .0090), (1, .03, .20, .60, -.02, .0064), (1, .01, .10, .32, .10, .0042),
                (-1, .05, .30, .84, -.36, .0082), (-1, .06, .43, .97, -.56, .0090), (-1, .03, .19, .58, .02, .0064)), seed=168, air=.011)
    bun(crown, r=.034, y=1.786, z=-.060)
    # The new moon stands behind the knot, stars hang from it.
    crescent((0, 1.836, -.066), .056, SILVER, wide=.0060, thick=.0034, open_=1.7)
    pebble('star', (0, 1.822, -.030), np.diag([.0080, .0110, .0050]), (24, 26), MOONSTONE, on('head'), 9, 6)
    tube('ring-', [(0, 1.766, -.052), (0, 1.776, -.055), (0, 1.792, -.060), (0, 1.800, -.062)], [(.042, .042), (.039, .039), (.040, .040), (.036, .036)], 18, 4, (120, 26), lambda c: mix(SILVER(c), indigo, .8 * line(np.mod(c.u * 10, 1) - .5, .12, .06) * line(c.v - .5, .20, .06)), on('head'))
    for q in (1, -1):
        plume([(q * .034, 1.782, -.040), (q * .062, 1.792, -.034), (q * .088, 1.786, -.036), (q * .106, 1.770, -.042)], .0055, SILVER, side=(0, 1, 0))
        for i, (x, l) in enumerate(((.092, .052), (.104, .074))):
            beads((q * x, 1.774 - .006 * i, -.040), l, 6 + 2 * i, .0026, PEARL, MOONSTONE)
        beads((q * .0700, 1.602, -.010), .020, 3, .0025, SILVER, MOONSTONE)
        ribbon('tails', settle([(q * .018, 1.782, -.094), near(PI - .16, .40, .034), near(PI - .22, .05, .038), (.034, 1.48, -.126), (.040, 1.34, -.140), (.046, 1.14, -.146), (.054, .90, -.148)], coat, .023), .0080, lambda c: mix(lilac, indigo, smooth(.3, 1, c.v)), mirror=q)
    # Robes -----------------------------------------------------------
    trunk('robe', 1.03, 1.505, .004, (230, 120), torso_paint(indigo, skin, shade, 1.398, .040, pale), folds=.0013)
    neckline(strip(pale, '#c5cbe4', .0078, .0018), .0055, 1.398, .040)
    lapels(('collar1', .62, .30, 1.236, .012, strip(pale, '#c5cbe4', .012)),
           ('collar2', .80, .32, 1.180, .013, strip(lilac, dusk, .013, .0018)),
           ('collar3', 1.03, .34, 1.115, .023, strip(night_, silver_, .023, .0020, lambda c, k: mix(k, silver_, .80 * scroll(c.v * .46, (c.u - .5) * .046, .066, .0118)))))
    nape(rimmed(pale, '#c5cbe4'), high=1.508, gap=.0145, name='nape-in')
    nape(rimmed(night_, silver_), high=1.500, gap=.021)
    legs('#e4e6f4')
    boots('#dfe3f4', '#4d5688', indigo, top=.30)
    sky = both(starry(.68, .84, silver_, 1.1), moons(.68, silver_, night_, up=.090, r=.0165, step=.105))
    sleeve('sleeve', [(.84, .056, .106), (.98, .055, .090), (1.13, .047, .060), (1.28, .044, .052), (1.39, .044, .054), (1.445, .034, .045), (1.478, .008, .012)], (240, 250),
           laid_flat(.66, panel(indigo, night_, .66, .5, [(.008, .0075, silver_), (.0215, .0013, lilac)], sky, sides=False, start=.05)),
           end=.84, bag=2.9, slope=1.55, lining=lilac, start=.088, folds=1.05)
    for q in (1, -1):
        tube('wrist', [(q * .173, 1.06, 0), (q * .173, .97, 0), (q * .173, .915, 0), (q * .173, .908, 0)], [(.031, .034), (.0255, .029), (.0235, .027), (.016, .020)], 10, 4, (48, 48), lambda c: mix(pale, SILVER(c), line(c.v - .72, .12, .04)), w_cuff)
    skirt('under', -PI, PI, 1.09, .040, -.010, (420, 150), panel(pale, '#a9b2e4', 1.05, 1.5, [(.010, .0075, dusk), (.0225, .0012, silver_)], sides=False, start=.35), 54, 14, pleats=(34, .0062), lining='#8a92c4', weigh=w_gown, fold=.016)
    skirt('veil', .30, TAU - .30, 1.09, .235, .006, (420, 210), panel(lilac, dusk, .855, 1.45, [(.006, .005, silver_)], sides=False, start=.2), 48, 13, pleats=(20, .0050), hem=lambda u: -.030 * np.abs(np.sin(np.clip(u, 0, 1) * PI * 10)), lining=pale, weigh=w_gown, fold=.018)
    skirt('coat', .66, TAU - .66, 1.09, .080, .016, (480, 280), panel(indigo, night_, 1.01, 1.45, [(.009, .008, silver_), (.0215, .0013, lilac)], both(starry(1.01, 1.45, silver_), moons(1.01, silver_, night_, up=.125, r=.0235, step=.150, girth=1.45)), start=.05), 48, 15, pleats=(11, .006), lining=lilac, weigh=w_gown, fold=.022)
    belt('sash', 1.046, 1.144, .0135, (300, 46), lambda c: mix(mix(pale, SILVER(c), line(np.abs(c.v - .5) - .42, .036, .02)), dusk, .85 * scroll((c.u - .5) * .74, (c.v - .5) * .105, .066, .018)))
    belt('cord', 1.086, 1.101, .0195, (120, 12), lambda c: mix(indigo, silver_, .8 * (np.mod(c.u * 46 + c.v, 1) > .55)), nv=4)
    crescent((0, 1.094, .124), .020, SILVER, wide=.0036, thick=.0030, open_=2.0, weigh=whole(w_torso, 0, 1.094, .1))
    pebble('drop', (0, 1.094, .124), np.diag([.0055, .0075, .0040]), (18, 20), MOONSTONE, whole(w_torso, 0, 1.094, .1), 8, 6)
    for i, (x, l) in enumerate(((-.075, .150), (-.060, .185), (.066, .165))):
        beads((x, 1.074, .116), l, 10 + 2 * i, .0030, PEARL, MOONSTONE, weigh=lambda p, x=x: w_skirt(np.broadcast_to(np.array([x, .95, .12]), p.shape)))
    for x, l in ((-.12, .30), (.10, .22)):
        skirt('sashtail', x - .058, x + .058, 1.085, l, .029 + (x > 0) * .003, (36, 190), laid_flat(.86, panel(pale, dusk, .86, .026, [(.003, .0014, silver_)], starry(.86, .05, silver_, 1.6), start=.4)), 2, 12, lining=lilac, weigh=w_gown)


def falcon():
    """An archer of the high grasslands: a teal riding robe split over cream trousers, saffron at every edge, leather on shoulder and forearm, one long plait, and arrows at her back."""
    skin, shade = '#fbdcc6', '#dba183'
    teal, deep, lagoon, saffron, cream, sand = '#1f7a7c', '#123f48', '#58b3aa', '#eca538', '#f7eeda', '#d6c09a'
    hide, bark, dark, thread = '#8a5a36', '#5a3820', '#2c1b12', '#f1dcae'
    COPPER_, TURQ = metal('#c07238', '#ffdcb0', '#5c2c10'), metal('#2fae9e', '#d8fff2', '#0e5a52')
    woman(bust=.022, shoulders=.018)
    face(jaw=-.25, chin=.20, long=.02, cheek=.32, hollow=-.40, brow=-.40, nose=.86, lips=1.1, taper=.02, wide=.965)
    body_skin(skin, shade, '#22150f')
    hands(skin, shade)
    hairline(skin, shade, '#1d120c')
    inks = ('#2a1a13', '#52341f', '#a87848')
    hair, top, crown = hair_paint(*inks, shine=.24, low=.62), hair_paint(*inks, shine=.46, seed=4, rim=.24), hair_paint(*inks, shine=.46, seed=2, fine=7, ring=True)
    # Hair: combed back into one long plait, two thin ones before the ears ----
    cap(crown, knot=(0, .70, -.80), rise=.016, front=.012, side=.010, part=.40)
    sweep(top, n=21, spread=1.22, bow=.14, seed=184, wide=.0140, nu=3)
    sweep(top, n=13, spread=1.0, bow=.08, seed=185, name='hair-nape', start=-.03, back=True, nu=3, nv=8, wide=.0145)
    coat = clothes(.030)
    tube('bind', [(0, 1.708, -.108), (0, 1.700, -.120), (0, 1.684, -.136), (0, 1.676, -.141)], [(.030, .026), (.029, .025), (.028, .024), (.026, .022)], 14, 4, (80, 28), lambda c: mix(COPPER_(c), TURQ(c), line(np.mod(c.u * 6, 1) - .5, .16, .06) * line(c.v - .5, .20, .06)), on('head'))
    plait = settle([(0, 1.690, -.130), (.004, 1.620, -.146), (.014, 1.520, -.148), (.026, 1.420, -.150), (.034, 1.320, -.156), (.036, 1.210, -.158), (.030, 1.100, -.156), (.024, 1.000, -.154), (.022, .930, -.152)], coat, .030)
    braid(plait, .0265, hair, w_hair, beads_=((.30, COPPER_), (.62, TURQ), (.94, COPPER_)), n=24)
    end_ = np.asarray(plait[-1], float)
    for i in range(7):
        a = i * TAU / 7
        o = np.array([math.cos(a) * .008, 0, math.sin(a) * .006])
        lock('hair-tail', [end_ + o, end_ + o * 1.7 + (0, -.035, 0), end_ + o * 1.4 + (0, -.075, .002), end_ + o * .4 + (0, -.118 - .010 * (i % 3), .002)], .0095, hair, weigh=w_hair, nu=3, nv=6, root=.7, peak=.35)
    front_locks(hair, clothes(.030, bump=((1.285, .066, .026),)), low=1.36, n=3, wave=1.1, seed=187, snug=.013, fan=1.1, wide=.0060)
    bangs(top, ((1, .05, .30, .84, -.40, .0086), (1, .04, .22, .62, -.10, .0070), (1, .10, .50, 1.04, -.62, .0086), (1, .02, .12, .36, .08, .0044),
                (-1, .05, .31, .86, -.44, .0086), (-1, .04, .21, .60, -.06, .0070), (-1, .10, .51, 1.05, -.58, .0086), (-1, .02, .11, .34, .10, .0044)), seed=188, air=.014)
    for q in (1, -1):
        path = settle([near(1.02, .30, .018), near(1.16, .0, .014), (.072, 1.565, .046), (.074, 1.49, .066), (.078, 1.40, .100), (.080, 1.27, .112)], clothes(.034), .010)
        braid([np.array(p) * (q, 1, 1) for p in path], .0046, top, w_lock, beads_=((.62, TURQ), (.96, COPPER_)))
    headband('headband', .345, .0088, (300, 18), lambda c: mix(mix(deep, saffron, line(np.abs(c.v - .5) - .40, .07, .03)), TURQ(c), line(np.hypot((np.mod(c.u * 24, 1) - .5) * .8, c.v - .5), .15, .06)), tilt=-.05)
    pebble('stud', (0, 1.7145, .1120), np.diag([.0085, .0120, .0045]), (26, 30), TURQ, on('head'), 9, 6)
    for at, way, l, pale_ in (((.062, 1.722, -.060), (.50, .66, -.60), .150, '#efe0c0'), ((.066, 1.712, -.066), (.72, .34, -.62), .120, '#58b3aa')):
        feather(at, way, l, .0150, '#5a3820', pale_, on('head'), face_=(.6, .2, .8))
    for q in (1, -1):
        beads((q * .0700, 1.602, -.010), .014, 2, .0030, COPPER_, TURQ)
    # Clothes ---------------------------------------------------------
    trunk('robe', 1.03, 1.505, .004, (230, 120), torso_paint(teal, skin, shade, 1.400, .038, cream), folds=.0013)
    neckline(strip(cream, sand, .0078, .0018), .0055, 1.400, .038)
    lapels(('collar1', .62, .30, 1.236, .012, strip(cream, sand, .012)),
           ('collar2', 1.02, .34, 1.115, .026, strip(saffron, bark, .026, .0018, lambda c, k: mix(k, deep, .90 * line((np.mod(c.v * 15, 1) - .5) * .9 - (c.u - .5) * np.sign(np.mod(c.v * 7.5, 1) - .5), .10, .06) * (np.abs(c.u - .5) < .30))), (40, 170)))
    nape(rimmed(cream, sand), high=1.508, gap=.0145, name='nape-in')
    nape(rimmed(saffron, bark), high=1.500, gap=.021)
    legs(cream)
    trousers('#efe3c8', '#c6ad82', top=.42, full=1.10)
    boots('#7a4e2e', '#2c1b12', saffron, top=.47, wrap='#3a2517')
    weave = lambda c: mix(mix(teal, deep, .45 * smooth(.35, .7, noise(c.u * 5, c.v * 6, 2))), saffron, line(np.abs(np.mod(c.u + .25, 1) - .5) - .16, .009, .008))
    sleeve('arm', slim(end=.93), (110, 130), weave, end=.93, slope=.0, lining=None, nu=12, nv=13, folds=.7)
    sleeve('sleeve', [(1.235, .056, .066), (1.29, .051, .061), (1.37, .048, .059), (1.43, .041, .052), (1.462, .022, .034), (1.476, .010, .016)], (160, 80), panel(teal, deep, .24, .40, [(.0075, .0065, saffron), (.0180, .0013, cream)], zigzag(.24, .046, .018, .026, cream, deep, .38), sides=False, start=.2), end=1.235, bag=1.12, slope=.45, lining=saffron, nv=9, start=.088)
    # The bow arm: a long guard of stitched hide. The other: a short one.
    for q, top_ in ((1, 1.105), (-1, 1.030)):
        laced = lambda c: mix(mix(mix(hide, bark, .55 * noise(c.u * 8, c.v * 6, 5)), thread, np.maximum(line(np.abs(c.v - .52) - .40, .014, .012), .9 * line(np.abs(np.mod(c.u + .25, 1) - .5) * 6 - np.abs(np.mod(c.v * 6, 1) - .5) * .9, .10, .06) * line(c.v - .52, .36, .02))), COPPER_(c), line(np.hypot((np.mod(c.u * 4 + .5, 1) - .5) * .9, (np.abs(c.v - .52) - .40) * 1.6), .06, .03))
        tube('bracer', [(q * .174, top_, 0), (q * .174, top_ - .010, 0), (q * .174, 1.00 if q > 0 else .985, 0), (q * .174, .945, 0), (q * .174, .914, 0), (q * .174, .907, 0)], [(.034, .037), (.0370, .0410), (.0320, .0360), (.0265, .0305), (.0260, .0305), (.015, .019)], 14, 9, (100, 100), laced, w_cuff)
    # A plate of leather over the shoulder that holds the bow.
    mantle('mantle', (170, 70), lambda c: mix(mix(mix(hide, bark, .5 * noise(c.u * 9, c.v * 5, 6)), COPPER_(c), np.maximum(line(c.v - .955, .030, .02), .9 * line(np.hypot((np.mod(c.u * 12, 1) - .5) * .9, (c.v - .82) * 1.4), .16, .06))), dark, .7 * line(c.v - .60, .012, .012)), .62, a1=PI - .62, reach=(.222, .140), low=1.392, point=.022, off=.020, lining=bark, nu=22, nv=8, hold=(.86, .80), rim=(.07, .13))
    band('strap', [(.62, 1.448), (.30, 1.400), (-.05, 1.330), (-.45, 1.255), (-.90, 1.190), (-1.4, 1.150), (-2.0, 1.150), (-2.5, 1.200), (-2.9, 1.290), (-3.25, 1.380), (-3.7, 1.445)], .0105, .018, (22, 260), lambda c: mix(mix(bark, dark, line(np.abs(c.u - .5) - .42, .06, .04)), COPPER_(c), line(np.hypot((np.mod(c.v * 22, 1) - .5) * 1.3, c.u - .5), .15, .08)), n=30, across=1)
    # Skirts: a linen shirt, and the riding robe split before and behind.
    skirt('under', -PI, PI, 1.09, .55, -.008, (330, 90), panel(cream, sand, .54, 1.3, [(.007, .004, saffron)], sides=False), 44, 9, pleats=(17, .006), lining='#b79f74', weigh=w_gown, fold=.014)
    for q in (1, -1):
        for i, (a, b, low) in enumerate(((.16, 1.36, .40), (1.24, 3.00, .34))):
            lo, hi = (a, b) if q > 0 else (-b, -a)
            skirt('gore' if i == 0 else 'goreback', lo, hi, 1.09, low, .012 + .006 * i + .0015 * (q > 0), (210, 200), panel(teal, deep, 1.09 - low, .55, [(.0075, .0065, saffron), (.0180, .0013, cream)], both(zigzag(1.09 - low, .062, .034, .052, saffron, deep, 1.35), scattered(1.09 - low, .55, lagoon, r=.0070, every=.080, strength=.55, seed=7)), start=.30), 20, 12, pleats=(6, .006), hem=lambda u: -.030 * np.sin(PI * np.clip(u, 0, 1)), lining=saffron, weigh=w_gown, fold=.018)
    belt('sash', 1.040, 1.150, .0150, (280, 48), lambda c: mix(mix(saffron, bark, .30 * noise(c.u * 24, c.v * 5, 3)), '#b06a1c', .6 * line(np.mod(c.v * 5 + .3 * np.sin(c.u * 40), 1) - .5, .05, .1)))
    belt('belt2', 1.076, 1.114, .0215, (240, 22), lambda c: mix(mix(bark, dark, line(np.abs(c.v - .5) - .42, .05, .04)), COPPER_(c), line(np.hypot((np.mod(c.u * 18, 1) - .5) * .9, c.v - .5), .20, .06)), nv=4)
    ball('buckle', (0, 1.095, .116), (.024, .022, .009), 14, 8, (48, 48), COPPER_, whole(w_torso, 0, 1.094, .1))
    ball('stone', (0, 1.095, .124), (.0100, .0100, .007), 9, 6, (24, 24), TURQ, whole(w_torso, 0, 1.094, .1))
    pouch(.118, .985, .092, .028, hide, thread, .85)
    skirt('sashtail', -.62, -.46, 1.07, .56, .030, (34, 150), panel(saffron, '#b06a1c', .51, .034, [(.003, .0014, cream)], start=.3), 3, 10, lining=sand, weigh=w_gown)
    # The quiver: low on the right hip, leaning back, its arrows fletched in white and teal.
    at, way = np.array([-.168, 1.050, -.075]), unit(np.array([-.30, 1., -.42]))
    mouth, foot = at + way * .070, at - way * .330
    side = unit(np.cross(way, (0, 0, 1.)))
    hips = lambda p: w_skirt(np.broadcast_to(np.array([-.14, .98, -.07]), p.shape))
    tube('quiver', [foot, foot + way * .010, foot + way * .16, mouth - way * .020, mouth, mouth - way * .004], [(.020, .017), (.033, .027), (.037, .030), (.042, .034), (.043, .035), (.034, .027)], 14, 10, (110, 200),
         lambda c: mix(mix(mix(hide, bark, .6 * noise(c.u * 6, c.v * 9, 8)), COPPER_(c), np.max([line(c.v - q, .022, .01) for q in (.05, .86)], axis=0)), thread, .85 * line(np.abs(np.mod(c.u * 6, 1) - .5) * .5 - np.abs(np.mod(c.v * 9, 1) - .5), .05, .04) * line(c.v - .45, .30, .02)), hips, side=side)
    for i in range(7):
        a = i * TAU / 6
        o = (side * math.cos(a) * .018 + np.cross(way, side) * math.sin(a) * .013) if i < 6 else side * 0
        up = way + o * 1.6
        base, long_ = mouth + o - way * .02, .150 + .018 * (i % 3)
        tube('shaft', [base, base + up * long_], [.0026, .0024], 5, 2, (10, 40), flat('#c9a066'), hips, ink=False)
        for k in range(3):
            b = k * TAU / 3 + i
            f = side * math.cos(b) + np.cross(way, side) * math.sin(b)
            plate('fletch', [base + up * (long_ - .055), base + up * (long_ - .044) + f * .012, base + up * (long_ - .004) + f * .012, base + up * long_], .0012, (16, 30), flat('#f4efe2' if (i + k) % 3 else '#2f8f8c'), hips, face=tuple(np.cross(up, f)))


if __name__ == '__main__':
    make({'tiger': (tiger, '#7a6660'), 'ember': (ember, '#b98a7c'), 'moon': (moon, '#7c86b4'), 'falcon': (falcon, '#7d8a86')})
