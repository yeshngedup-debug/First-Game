"""Makes the restless dead: a hopping corpse in the robes it was buried in, and a bride who never reached the wedding.

    blender -b --factory-startup --python art/ghosts.py -- src/assets/hero-corpse.glb corpse

Looks: corpse, bride. Set DRAFT=1 for a quick, grainy version. Signs on the paper charm are drawn, not written: it bears no letters of any language.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from folk import *  # noqa: E402,F403
from folk import HY, PI, TAU, math, np  # noqa: E402
import robe  # noqa: E402


def long_nails(paint, long=.040, r=.0042, thumb_=True):
    """Nails grown on after death. They follow each finger on from where it ends."""
    hx, hy, hr = robe.HILT
    slim = (1 + robe.BUILD.hand) / 2
    for z, r0, l, up, loose in robe.FINGERS:
        z = z * slim
        at = []
        for way in (.440, .505, .545):
            w = .135 + (way - .135) * l
            a = w * TAU
            q = hr + .001 + loose * min(1, w * 3.2) + r0
            at.append(np.array([hx + math.cos(a) * q, hy - robe.LEAN * z - math.sin(a) * q, z * .90]))
        d = unit(at[2] - at[0])
        out = np.array([math.cos((.135 + .41 * l) * TAU), -math.sin((.135 + .41 * l) * TAU), 0])
        for q in (1, -1):
            tube('claw', [at[1] + out * r0 * .45, at[2] + out * r0 * .50 + d * .006, at[2] + d * long * .5 + out * r0 * .7, at[2] + d * long + out * r0 * .2], [(r * 1.15, r * .55), (r * 1.1, r * .5), (r * .8, r * .4), (.0004, .0003)], 6, 6, (20, 48), paint, w_finger_end, side=(0, 0, 1), mirror=q, ink=False)


def w_finger_end(p):
    left = p[..., 0] > 0
    return {'endsL': left * 1., 'endsR': ~left * 1.}


def horn_(pale, dark):
    return lambda c: mix(pale, dark, .85 * smooth(.25, .95, c.v) + .15 * (np.mod(c.u * 6, 1) > .6))


def charm_signs(wide, long, paper='#e9c65c', red='#b3261e'):
    """Yellow paper with a seal drawn on it in cinnabar: a sun, a bolt that runs down from it, a closed spiral and three strokes."""
    def fn(c):
        X, v = c.P[..., 0] / wide, c.v
        y = v * long / wide
        k = mix(paper, '#c9983a', .55 * noise(c.u * 6, v * 9, 3) + .35 * smooth(.86, 1, v))
        k = mix(k, '#8a5a1e', .5 * smooth(.62, .8, noise(c.u * 3 + 4, v * 5, 9)))
        r = np.hypot(X, y - .85)
        ink = np.maximum(line(r - .42, .06, .05), smooth(.16, .10, r))
        for i in range(8):
            a = i * TAU / 8
            ink = np.maximum(ink, line(X * math.cos(a) + (y - .85) * math.sin(a), .035, .04) * (r > .52) * (r < .70))
        t = np.mod((y - 1.7) / .46, 1)
        bolt = X - (np.abs(t - .5) * 4 - 1) * .34
        ink = np.maximum(ink, line(bolt, .075, .06) * (y > 1.7) * (y < 3.54))
        for q in (-1, 1):
            ink = np.maximum(ink, line(np.hypot(X - q * .55, np.mod(y - 1.7, .92) - .46) - .10, .045, .05) * (y > 1.7) * (y < 3.54))
        a, r = np.arctan2(X, y - 4.25), np.hypot(X, y - 4.25)
        ink = np.maximum(ink, line(np.mod(r / .20 - a / TAU, 1) - .5, .20, .16) * (r < .60))
        for i in range(3):
            ink = np.maximum(ink, line(y - 5.15 - i * .20, .045, .04) * (np.abs(X) < .55 - .13 * i))
        ink = np.maximum(ink, line(np.abs(X) - .84, .035, .03) * (v > .03) * (v < .96))
        dry = .72 + .28 * smooth(.25, .55, noise(c.u * 14, v * 60, 5))
        return mix(k, red, np.clip(ink, 0, 1) * dry)
    return fn


def corpse():
    """An official of a dead dynasty: a hat with a red fringe, a dark blue robe with his badge of rank, court beads, and a paper charm hung before his face to keep him still. It did not."""
    skin, shade = '#b4c0b2', '#647a70'
    navy, deep, ink, gold_, red, sky, ivory = '#1d2840', '#0d1422', '#090c14', '#a8844a', '#8e2824', '#64818c', '#b4ad98'
    earth, mould = '#5e513c', '#4c5a44'
    GILT, CORAL = metal('#b98d3e', '#f4dc9c', '#5c3d14'), metal('#b83a2c', '#ffc8b0', '#4c120c', GEM)
    crowd()
    face(jaw=.20, chin=.50, long=.45, cheek=1.0, hollow=1.0, brow=.55, nose=.98, lips=.8, taper=.4, wide=.97)
    body_skin(skin, shade, '#14161a')
    hands(skin, '#5f7168')
    long_nails(horn_('#a9a184', '#26231c'), .046)
    hairline(skin, shade, '#101114')
    inks = ('#17191d', '#30343a', '#6c7680')
    hair, top, crown = hair_paint(*inks, shine=.16, low=.62), hair_paint(*inks, shine=.28, seed=4, rim=.24), hair_paint(*inks, shine=.28, seed=2, fine=7, ring=True)
    cap(crown, rise=.008, front=.004)
    # One long plait down the back.
    spine = [(0, 1.60, -.108), (0, 1.52, -.122), (0, 1.42, -.150), (.004, 1.26, -.160), (.002, 1.08, -.150), (-.004, .90, -.160), (0, .74, -.172)]
    tube('plait', spine, [(.020, .016), (.021, .017), (.020, .016), (.018, .015), (.016, .013), (.013, .011), (.006, .005)], 10, 44, (90, 420), lambda c: mix(mix(inks[0], inks[1], .7 * (np.abs(np.sin(c.v * 44 + np.sin(c.u * TAU) * 1.3)) > .55)), inks[2], .25 * line(np.mod(c.u * 6 + c.v * 30, 1) - .5, .06, .08)), w_hair,
         bumps=lambda u, v: .20 * np.abs(np.sin(v * 44 + np.sin(u * TAU) * 1.3)))
    tassel((0, .745, -.172), red, long=.10, bead=GILT)
    # The hat: a turned-up brim of black velvet, a crown under a fringe of red silk, and the button of his rank.
    velvet = lambda c: mix(mix('#14161c', '#2c303c', .5 * noise(c.u * 40, c.v * 8, 3)), gold_, .75 * line(c.v - .93, .018, .015))
    tube('hatbrim', [(0, 1.683, -.006), (0, 1.690, -.007), (0, 1.720, -.009), (0, 1.752, -.011), (0, 1.760, -.012), (0, 1.752, -.012), (0, 1.728, -.011)],
         [(.098, .112), (.108, .121), (.124, .137), (.137, .150), (.135, .148), (.126, .138), (.108, .120)], 30, 10, (260, 70), velvet, on('head'))
    tube('hatcrown', [(0, 1.728, -.011), (0, 1.758, -.013), (0, 1.790, -.016), (0, 1.812, -.018), (0, 1.820, -.019)], [(.106, .118), (.098, .109), (.070, .078), (.030, .034), (.002, .002)], 26, 7, (180, 60), flat('#1a1c26'), on('head'))
    silk_ = lambda c: mix(mix(red, '#5e1412', .8 * (noise(c.u * 90, c.v * 2, 2) > .5)), '#e0705a', .4 * line(np.mod(c.u * 44, 1) - .5, .06, .08))
    tube('fringe', [(0, 1.824, -.019), (0, 1.814, -.018), (0, 1.792, -.016), (0, 1.764, -.013), (0, 1.748, -.012)], [(.004, .004), (.034, .038), (.076, .084), (.104, .115), (.112, .123)], 30, 8, (260, 90), silk_, on('head'), bumps=lambda u, v: .045 * np.sin(u * TAU * 23) * v)
    ball('pin-foot', (0, 1.830, -.019), (.016, .010, .016), 10, 6, (40, 24), GILT, on('head'))
    ball('pin-knob', (0, 1.850, -.019), (.0125, .0135, .0125), 10, 8, (36, 32), CORAL, on('head'))
    tube('pin-tip', [(0, 1.862, -.019), (0, 1.872, -.019), (0, 1.884, -.019)], [.005, .0045, .0004], 6, 3, (16, 16), GILT, on('head'))
    # The charm is tucked under the brim and hangs clear of the nose.
    w, pts = .031, [(0, 1.752, .139), (0, 1.735, .1465), (0, 1.700, .1470), (0, 1.640, .1430), (0, 1.580, .1370), (0, 1.530, .1370), (.003, 1.487, .1420)]
    tube('paper', pts, [(w, .0012)] * 6 + [(w * .96, .0010)], 6, 14, (110, 330), charm_signs(w, .27), on('head'))
    cut = clothes(.024)

    def buried(long, wide, motif=None, moths=.80):
        """Years underground: the dye gone in patches, mould in the folds, and earth soaked up from the hem."""
        def fn(c, k, *r):
            if motif:
                k = motif(c, k, *r)
            a = noise(c.u * wide * 7, c.v * long * 7, 31)
            b = noise(c.u * wide * 22, c.v * long * 22, 32)
            k = mix(k, '#46506a', .45 * smooth(.45, .75, a) * smooth(.3, .7, b))
            k = mix(k, mould, .60 * smooth(.60, .82, noise(c.u * wide * 5 + 3, c.v * long * 5, 33)) * smooth(.25, .6, b))
            up = smooth(.42, 1., c.v + .22 * (a - .5) + .10 * (b - .5))
            k = mix(k, earth, .72 * up)
            return mix(k, '#090a0c', .85 * smooth(moths, moths + .05, noise(c.u * wide * 12, c.v * long * 12, 34)))
        return fn
    torn = lambda n, h: lambda u: h * (np.abs(np.mod(np.clip(u, 0, 1) * n + .3 * np.sin(u * 23), 1) - .5) * 2 - .5) * (.25 + .75 * np.abs(np.sin(u * 41 + 1)))
    # Robes -----------------------------------------------------------
    plain_ = torso_paint(navy, skin, shade, 1.445, .030, '#33405c')
    trunk('robe', 1.00, 1.505, .010, (230, 120), lambda c: mix(buried(.5, 1.0)(SimpleNamespace(u=c.u, v=1 - c.v * .9, P=c.P), plain_(c)), plain_(c), (np.abs(c.P[..., 0]) < .05) * (c.P[..., 1] > 1.43) * (c.P[..., 2] > 0) * 1.), folds=.0012)
    neckline(strip(sky, deep, .0110, .0024), .0115, 1.445, .030)
    nape(rimmed(sky, deep), high=1.508, gap=.0150, name='nape-in')
    robe_ = buried(.895, 1.42, clouds('#4a6286', .88, .125, .034, .115, .75))

    def badge(c):
        """The square of rank: waves under a red sun, a crane in flight, all in a border of gold."""
        X, Y = c.u * 2 - 1, c.v * 2 - 1
        k = mix('#16244a', '#2a4478', .5 * smooth(-1, 1, Y))
        for i in range(4):
            y0 = -.55 - .11 * i
            crest = y0 + .10 * np.abs(np.sin((X + .25 * (i % 2)) * 7))
            k = mix(k, ('#7fb4c4', '#4f86a4', '#8fc4cc', '#3e6c90')[i], smooth(.02, -.02, Y - crest))
            k = mix(k, ivory, .8 * line(Y - crest, .02, .025))
        k = mix(k, '#c4382c', smooth(.03, -.03, np.hypot(X - .48, Y - .52) - .17))
        cl = scroll(X * .5 + .1, Y * .5 - .02, .42, .10)
        k = mix(k, '#c4b27c', .65 * cl * (Y > -.35) * (np.hypot(X + .05, Y) > .5))
        # Wings up, neck stretched out, legs trailing.
        wing = lambda sx: smooth(.04, -.04, np.abs(Y - .12 - .62 * np.clip(sx * X, 0, 1) ** .8 + .25 * np.clip(sx * X, 0, 1) ** 2) - .17 * (1 - np.clip(sx * X / .72, 0, 1)) ** .5) * (sx * X > -.02) * (sx * X < .72)
        bird = np.maximum(np.maximum(wing(1), wing(-1)), smooth(.03, -.03, np.hypot(X / .13, (Y + .02) / .28) * .2 - .2))
        neck_ = line(X + .10 * np.sin((Y - .2) * 5), .030, .02) * (Y > .2) * (Y < .62)
        bird = np.maximum(bird, np.maximum(neck_, line(np.abs(X) - .035, .012, .015) * (Y < -.2) * (Y > -.5)))
        k = mix(k, '#eeeae0', bird)
        k = mix(k, '#20242c', bird * smooth(.50, .62, np.abs(X)) * .9)
        k = mix(k, '#c4382c', smooth(.02, -.01, np.hypot(X + .085, Y - .62) - .045))
        e = np.maximum(np.abs(X), np.abs(Y))
        k = mix(k, gold_, smooth(.80, .84, e))
        return mix(k, deep, .9 * line(np.mod((X + Y) * 6, 1) - .5, .10, .08) * (e > .86) + .9 * line(e - .82, .012, .012))
    trunk('badge', 1.135, 1.335, .0195, (130, 130), badge, a0=-.66, a1=.66, nu=14, nv=11, folds=.0010)
    trunk('badge-back', 1.135, 1.335, .0195, (110, 110), badge, a0=PI - .66, a1=PI + .66, nu=12, nv=9, folds=.0010)
    # Court beads: a hundred and eight, or as many as fit.
    for i in range(37):
        a = -1.95 + 3.9 * i / 36
        x, y, z = torso(np.array(a), np.array(1.470 - .325 * max(0, math.cos(a)) ** 2.0), .034)
        big = i % 9 == 0
        ball('bead', (float(x), float(y), float(z) + .006 * math.cos(a)), .0155 if big else .0118, 7, 5, (24, 20), CORAL if big else metal('#4a3a2a', '#c8a878', '#1c120a', GEM), whole(w_torso, x, y, z), fine=2)
    legs('#1a2036')
    boots('#14161c', '#e4dcc8', deep, top=.36)
    sleeve('sleeve', [(.905, .050, .076), (1.02, .054, .074), (1.15, .053, .063), (1.30, .054, .066), (1.40, .055, .069), (1.445, .043, .057), (1.478, .016, .028)], (190, 180),
           panel(navy, deep, .60, .40, [(.016, .015, sky), (.034, .0016, gold_)], buried(.60, .40, clouds('#4a6286', .60, .105, .029, .150, .7)), sides=False), end=.905, bag=1.3, slope=.7, lining='#2a3a5a')
    for q in (1, -1):
        # Cuffs cut like a horse's hoof: they fall over the back of the hand.
        tube('trim-cuff', [(q * .173, .945, 0), (q * .173, .930, 0), (q * .174, .900, .001), (q * .176, .872, .002), (q * .176, .866, .002)], [(.044, .066), (.050, .072), (.044, .060), (.038, .049), (.034, .045)], 14, 5, (90, 40), lambda c: mix(mix(sky, '#4f7488', .5 * noise(c.u * 8, c.v * 3, 4)), gold_, .8 * line(c.v - .86, .05, .03)), w_cuff)
    skirt('under', -PI, PI, 1.00, .060, -.014, (300, 110), panel('#3a4256', '#1c2130', .94, 1.5, [(.010, .007, '#8a8468')], sides=False), 42, 12, pleats=(16, .006), lining='#141826', hem=torn(22, .11))
    skirt('coat', .035, TAU - .035, 1.00, .105, .008, (430, 230), panel(navy, deep, .895, 1.42, [(.052, .010, '#5f8890'), (.036, .010, '#3c5f72'), (.018, .012, ivory), (.004, .006, gold_)], robe_, start=.45), 48, 13, pleats=(7, .006), lining='#0e121c', hem=torn(17, .085))
    belt('sash', .985, 1.060, .0195, (260, 30), lambda c: mix(mix(ink, deep, .5), gold_, .9 * line(np.abs(c.v - .5) - .40, .04, .03)))
    ball('buckle', (0, 1.022, .134), (.024, .021, .010), 10, 8, (40, 36), GILT, on('hips'))
    ball('gem', (0, 1.022, .144), (.011, .010, .006), 8, 6, (24, 24), JADE, on('hips'))
    for x, l, c_ in ((-.115, .16, red), (.115, .13, '#6f8fa0')):
        tassel((x, .985, .112), c_, long=l)


def bride():
    """She was carried to her wedding in a red chair and arrived dead. Red gown, gold phoenixes, black hair to her knees, and a veil nobody ever lifted."""
    skin, shade = '#f0eff4', '#a9a5bd'
    red, wine, blood, black, gold_, pale = '#a81826', '#560a18', '#d6303a', '#160a10', '#d2a24e', '#f0d9b4'
    GILT, RUBY = metal('#c79a43', '#ffe9ac', '#5c3a14'), metal('#c21c2c', '#ffc4b8', '#4a0810', GEM)
    crowd()
    woman()
    face(jaw=-.36, chin=.24, long=.06, cheek=.45, hollow=-.10, brow=-.40, nose=.82, lips=1.15, taper=.10, wide=.95)
    body_skin(skin, shade, '#0e0a10')
    hands(skin, '#8d88a4')
    long_nails(horn_('#6a1420', '#12060a'), .058, .0046)
    hairline(skin, shade, '#0c080c')
    inks = ('#100c12', '#2a222e', '#5c5468')
    hair, top, crown = hair_paint(*inks, shine=.30, low=.62), hair_paint(*inks, shine=.50, seed=4, rim=.24), hair_paint(*inks, shine=.50, seed=2, fine=7, ring=True)
    cap(crown, knot=(0, .95, -.30), rise=.018, front=.012, side=.010, part=.80)
    gown = clothes(.024)
    back_hair(hair, gown, n=9, end=.62, wide=.034, seed=211, wave=.016, loose=6, root=.05)
    swept(hair, gown, n=3, wide=.0165, end=1.02, lane=.30, seed=212, cover=.40, root=.08)
    front_locks(hair, clothes(.030, bump=((1.285, .070, .030),)), low=.96, n=5, wave=1.7, seed=213, snug=.012, fan=1.2, wide=.0080)
    sweep(top, n=15, spread=1.10, bow=.12, seed=214, wide=.0150, nu=3)
    # A few wet strands lie across her face.
    strays(top, ((1, [over(.5, .90, .001), near(.42, .55, .010), near(.36, .20, .012), near(.30, -.20, .012), near(.34, -.60, .012)]), (-1, [over(.5, .90, .001), near(.50, .52, .010), near(.62, .10, .012), near(.60, -.35, .012), near(.52, -.80, .014)])), wide=.0016)
    # The phoenix coronet: a gilt band, five leaves of flame, two birds, and strings of beads that swing before her eyes.
    round_head('tiara', .52, .0120, (220, 22), lambda c: mix(GILT(c), wine, .9 * line(np.mod(c.u * 16, 1) - .5, .14, .08) * line(c.v - .5, .22, .1)), lift=(.012, .022), tilt=-.10)
    for i in range(-3, 4):
        s, k = math.sin(i * .34), math.cos(i * .34)
        h = .066 - .010 * abs(i)
        plate('leaf', [(s * .090, 1.708, k * .094 + .006), (s * .096 + .014 * k, 1.734, k * .100 + .006), (s * .103, 1.720 + h, k * .104 + .010), (s * .096 - .014 * k, 1.734, k * .100 + .006)], .005, (32, 40), GILT, on('head'), face=(s, 0, k))
        ball('gem', (s * .1015, 1.735, k * .1055 + .006), (.0060, .0085, .0060), 7, 5, (20, 20), RUBY, on('head'))
    wings((0, 1.770, .004), GILT, RUBY, 1.25, n=5)
    for q in (1, -1):
        for i, (x, z, l) in enumerate(((.020, .118, .046), (.046, .108, .058), (.068, .092, .070), (.088, .060, .105), (.096, .036, .135))):
            beads((q * x, 1.700 + .004 * i, z), l, int(l / .0082), .0029, RUBY if i % 2 else PEARL, GILT, sway=q * .002)
        pin(GILT, 1.766, -.050, .130, .0040) if q > 0 else None
        beads((q * .132, 1.764, -.050), .085, 9, .0032, GILT, RUBY)
    # The veil lies on the crown, open at the face, and falls down her back.
    def veil(u, v, inner=0.):
        a = .86 + (TAU - 1.72) * u
        s, c = np.sin(a), np.cos(a)
        back = smooth(.2, -.75, c)
        end = 1.36 - .74 * back
        t = v ** .85
        y = 1.800 + (end - 1.800) * t
        low = smooth(1.55, 1.40, y)
        rx = .112 * smooth(1.815, 1.735, y) ** .5 * (1 - low) + (.196 + .012 * back) * low
        rz = .126 * smooth(1.815, 1.735, y) ** .5 * (1 - low) + (.140 + .050 * back) * low
        wave_ = (.016 * np.sin(a * 11 + np.sin(a * 3) * 1.6) + .008 * np.sin(a * 23 + 1)) * smooth(1.66, 1.20, y)
        rx, rz = rx + .014 + wave_ - inner, rz + .014 + wave_ - inner
        return arr(s * rx, y, c * rz - .014 - .030 * back * smooth(1.45, .9, y))
    lace = lambda c: mix(mix(mix(red, wine, .55 * noise(c.u * 24, c.v * 3, 4) + .25 * smooth(.3, 1, c.v)), blood, .25 * line(np.mod(c.u * 22, 1) - .5, .12, .14)), gold_, np.clip(.95 * line(np.minimum(np.minimum(c.u, 1 - c.u) * 2.2, 1 - c.v) - .035, .008, .006) + .85 * smooth(.014, .009, np.hypot(np.mod(c.u * 60, 1) / 60 * 2.0 - .0167, np.minimum(1 - c.v, 1) - .075)), 0, 1))
    grid('mantle', veil, 46, 20, (420, 320), lace, w_hair, out='axis')
    grid('mantle-lining', lambda u, v: veil(u, v, .005), 34, 14, (48, 48), lambda c: mix('#3c0812', '#1a040a', .5 * c.v), w_hair, out='in', ink=False)
    # Gown ------------------------------------------------------------
    trunk('robe', 1.03, 1.505, .004, (230, 120), torso_paint(red, skin, shade, 1.385, .040, black), folds=.0013)
    neckline(strip(black, gold_, .0088, .0020), .0060, 1.385, .040)
    runner = lambda c, k: (lambda s: mix(mix(k, gold_, .80 * s[0]), pale, .85 * s[1]))(vine(c.v * .46, (c.u - .5) * .050, .070, .0050, .0150))
    lapels(('collar1', .62, .30, 1.230, .012, strip(black, '#4a2030', .012)),
           ('collar2', .80, .32, 1.172, .013, strip(pale, gold_, .013, .0018)),
           ('collar3', 1.02, .34, 1.112, .026, strip(wine, gold_, .026, .0022, runner)))
    nape(rimmed(black, gold_), high=1.508, gap=.0145, name='nape-in')
    nape(rimmed(wine, gold_), high=1.500, gap=.021)
    legs('#3a0a14')
    boots('#7a1420', '#2a060c', gold_, top=.30)

    def phoenix(k, X, Y, s):
        """A phoenix in gold thread, turning on itself: wings spread, five long tail feathers curling away. It fills -1 to 1 each way."""
        X, Y = X / s, Y / s
        gold = np.zeros(np.shape(X))
        body = smooth(.05, -.05, np.hypot((X + .02) / .15, (Y - .10) / .30) - 1)
        gold = np.maximum(gold, body)
        gold = np.maximum(gold, line(X - .02 - .14 * np.sin((Y - .32) * 5.2), .045, .03) * (Y > .32) * (Y < .74))
        gold = np.maximum(gold, smooth(.03, -.03, np.hypot(X + .10, Y - .76) - .075))
        for i in range(3):
            gold = np.maximum(gold, line(X + .10 - .05 * i - (Y - .82) * (.2 - .5 * i), .012, .018) * (Y > .80) * (Y < .98 - .03 * i))
        for q in (-1, 1):
            for i in range(7):
                a = -.30 + i * .19
                x, y = q * X * math.cos(a) + (Y - .14) * math.sin(a), -q * X * math.sin(a) + (Y - .14) * math.cos(a)
                l = .98 - .075 * abs(i - 3)
                gold = np.maximum(gold, smooth(.02, -.02, np.abs(y - .10 * np.sin(x * 2.6)) - .052 * np.sin(np.clip(x / l, 0, 1) * PI) ** .5) * (x > .06) * (x < l) * (.75 + .25 * (np.mod(x * 16, 1) > .3)))
        for i in range(5):
            t = np.clip((-Y - .10) / .86, 0, 1)
            # Plumes that open towards the end, each with an eye in it.
            f = lambda t: (i - 2) * .30 * t ** 1.3 + .17 * np.sin(t * 6.2 + (i - 2) * .9) * t
            mid, w_ = f(t), .012 + .075 * np.sin(np.clip((t - .25) / .75, 0, 1) * PI) ** .8
            low = .10 + .86 * (1 - .10 * abs(i - 2))
            barbs = .55 + .45 * (np.mod((np.abs(X - mid) * 1.4 + Y) * 15, 1) > .4)
            gold = np.maximum(gold, smooth(.02, -.01, np.abs(X - mid) - w_) * barbs * (Y < -.10) * (Y > -low))
            gold = np.where(np.hypot((X - f((low - .30) / .86)) / .045, (Y + low - .20) / .075) < 1, .15, gold)
        return mix(k, mix(gold_, pale, .5 * smooth(-.5, .8, Y)), .92 * gold)

    def royal(long, wide, birds, motif=None):
        def fn(c, k, *r):
            k = mix(k, wine, .35 * smooth(.35, .7, noise(c.u * 5, c.v * 4, 6)))
            if motif:
                k = motif(c, k, *r)
            for x, y, s in birds:
                k = phoenix(k, (c.u - .5) * wide - x, (1 - c.v) * long - y, s)
            return k
        return fn
    hemline = [(.020, .020, black), (.0445, .0026, gold_), (.052, .0014, gold_)]
    sleeve('sleeve', [(.850, .058, .128), (.96, .055, .104), (1.12, .047, .066), (1.28, .044, .053), (1.39, .045, .055), (1.445, .034, .045), (1.478, .008, .012)], (220, 230),
           laid_flat(.66, panel(red, wine, .66, .5, hemline, garden(.66, .90, gold_, pale, '#e8b04a', up=.100, step=.16, size=.046), sides=False, start=.3)), end=.850, bag=3.1, slope=1.7, lining='#1c060c', start=.090, folds=1.15)
    for q in (1, -1):
        tube('wrist', [(q * .173, 1.06, 0), (q * .173, .97, 0), (q * .173, .915, 0), (q * .173, .908, 0)], [(.031, .034), (.0255, .029), (.0235, .027), (.016, .020)], 10, 4, (40, 40), flat(black), w_cuff)
    ragged_ = lambda n, h: lambda u: h * (np.abs(np.mod(np.clip(u, 0, 1) * n, 1) - .5) * 2 - .5) * (.4 + .6 * np.abs(np.sin(u * 37)))
    # The hem is torn, and long enough to hide that her feet do not touch the ground.
    skirt('under', -PI, PI, 1.09, -.020, -.010, (400, 160), panel('#7a101e', '#26060e', 1.11, 1.5, [(.012, .010, black)], sides=False, start=.30), 54, 14, pleats=(30, .0066), lining='#160408', weigh=w_gown, fold=.018, hem=ragged_(30, .10), flare=1.06)
    skirt('coat', .56, TAU - .56, 1.09, .030, .015, (500, 330), panel(red, wine, 1.06, 1.42, hemline, royal(1.06, 1.42, ((0, .42, .25), (-.42, .36, .17), (.42, .36, .17)), scattered(1.06, 1.42, gold_, r=.008, every=.105, strength=.55, seed=9)), start=.35), 48, 14, pleats=(10, .007), lining='#2a060e', weigh=w_gown, flare=1.05)
    skirt('apron', -.32, .32, 1.09, .16, .016, (120, 260), laid_flat(.95, panel(black, wine, .95, .19, [(.006, .005, gold_), (.0150, .0014, pale)], royal(.95, .19, ((0, .20, .075), (0, .44, .070), (0, .66, .060))), start=.25)), 9, 13, lining=wine, weigh=w_gown)
    belt('sash', 1.044, 1.146, .0140, (300, 46), lambda c: mix(mix(black, gold_, line(np.abs(c.v - .5) - .42, .035, .02)), gold_, .85 * np.maximum(*vine((c.u - .5) * .74, (c.v - .5) * .110, .105, .016, .034))))
    belt('cord', 1.086, 1.102, .0200, (120, 12), lambda c: mix(blood, pale, .7 * (np.mod(c.u * 46 + c.v, 1) > .55)), nv=4)
    ball('buckle', (0, 1.094, .118), (.020, .020, .009), 10, 8, (40, 40), GILT, on('spine'))
    ball('gem-heart', (0, 1.094, .127), (.010, .010, .006), 8, 6, (24, 24), RUBY, on('spine'))
    bow((0, 1.098, -.112), .095, lambda c: mix(red, wine, .8 * line(np.minimum(c.u, 1 - c.u), .06, .05)), whole(w_torso, 0, 1.094, -.1), droop=.45, ahead=-1)
    for x, l, k in ((-.13, .10, 0), (.12, .18, 1)):
        skirt('sashtail', PI + x - .085, PI + x + .085, 1.092, l, .030 + k * .003, (36, 220), laid_flat(.98, panel(blood, wine, .98, .034, [(.003, .0013, gold_)], start=.4)), 3, 14, lining=wine, weigh=w_gown, hem=ragged_(2, .05))
    tassel((.108, 1.020, .092), red, long=.20)


if __name__ == '__main__':
    make({'corpse': (corpse, '#3a4a5c'), 'bride': (bride, '#4c3a52')})
