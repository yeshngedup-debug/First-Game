"""Makes the people of the towns: a farmer under a straw hat, a craftsman in a leather apron, a market woman, a young woman
in her good clothes, an elder, a merchant and a child.

    blender -b --factory-startup --python art/townsfolk.py -- src/assets/hero-farmer.glb farmer

Looks: farmer, smith, trader, maiden, elder, merchant, child. They wear no weapon. The cloth marked `dyed` is painted pale, and the game dips it
in a colour of its own for every person, so that one shape makes a whole street of people. Set DRAFT=1 for a quick, grainy version.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from folk import *  # noqa: E402,F403
from folk import HY, PI, TAU, math, np  # noqa: E402

# One more kind of stuff besides those in art/robe.py: pale cloth that takes a dye.
DYED = 6


def dyed(paint):
    def fn(c):
        return paint(c)
    fn.made = DYED
    return fn


def straw(c):
    """Plaited straw: fine rows round the hat, ribs from the crown down."""
    k = mix('#c9a45c', '#f0d592', .55 * (np.mod(c.v * 34, 1) > .5) + .35 * noise(c.u * 40, c.v * 9, 3))
    k = mix(k, '#8a6830', .75 * line(np.mod(c.u * 26, 1) - .5, .07, .06))
    return mix(k, '#7c5a28', .8 * smooth(.055, .02, c.v))


def hat(r=.235, high=.150, y=1.722, z=-.016):
    """A wide cone of straw with its lining, held by two cords under the chin."""
    at = [(0, y, z), (0, y + .008, z), (0, y + high * .45, z - .003), (0, y + high * .86, z - .006), (0, y + high, z - .007), (0, y + high + .003, z - .007)]
    tube('hat', at, [r * .985, r, r * .62, r * .20, r * .07, .001], 34, 9, (300, 150), straw, on('head'))
    tube('hatin', [(p[0], p[1] - .012, p[2]) for p in at[1:5]], [r * .975, r * .58, r * .16, .004], 34, 6, (150, 60), lambda c: straw(c) * .62, on('head'), out='inring', ink=False)
    for q in (1, -1):
        tube('strap', [(q * .098, y + .012, .010), (q * .084, 1.640, .022), (q * .060, 1.555, .034), (q * .022, 1.514, .052), (0, 1.507, .056)], [.0022] * 5, 5, 12, (10, 60), flat('#6d3a2c'), on('head'), ink=False)


def shoes(cloth, sole, trim, top=.20):
    """Cloth shoes; above them the shins are wound with bands."""
    boots(cloth, sole, trim, top=top)


def wound(base, dark):
    """Bands of cloth wound round a shin or a forearm."""
    return lambda c: mix(mix(base, dark, .75 * line(np.mod(c.v * 7 + c.u, 1) - .5, .10, .12)), dark, .3 * noise(c.u * 5, c.v * 5, 7))


def weave(base, thread, rows=(.34, .10)):
    """Homespun: a check of single threads, hardly darker than the cloth."""
    def fn(c, k, *rest):
        a, b = np.mod(c.u * 26, 1) - .5, np.mod(c.v * 26, 1) - .5
        return mix(k, thread, .22 * np.maximum(line(a, .07, .05), line(b, .07, .05)))
    return fn


def farmer():
    """A man of the fields: straw hat, a short jacket tied with rope, wide trousers bound at the shin."""
    skin, shade = '#dfae8b', '#a9714f'
    pale, dust, hemp, earth, rope_, dark = '#f1ece0', '#cfc6b2', '#a58c66', '#6d553b', '#c2a068', '#43321f'
    crowd()
    face(jaw=.55, chin=.55, long=.05, cheek=.45, hollow=.20, brow=.45, nose=1.02, lips=1.0, wide=1.0)
    body_skin(skin, shade, '#1b1410')
    hands(skin, shade)
    hairline(skin, shade, '#16100c')
    inks = ('#1f1815', '#3a2e28', '#6f6058')
    hair, crown, top = hair_paint(*inks, shine=.18, low=.62), hair_paint(*inks, shine=.34, seed=2, fine=7, ring=True), hair_paint(*inks, shine=.34, seed=4, rim=.24)
    cap(crown, rise=.012, front=.006, bind=.37)
    bun(crown, r=.026, y=1.776, z=-.060)
    bangs(top, ((1, .10, .42, .96, -.30, .0074), (-1, .06, .34, .88, -.20, .0070), (1, .02, .16, .46, .02, .0052)), seed=128, air=.010)
    hat()
    trunk('robe', 1.00, 1.505, .006, (210, 110), dyed(torso_paint(pale, skin, shade, 1.350, .050, '#fbf7ec')), folds=.0024)
    neckline(strip('#e9e0cc', dust, .0082, .0020), .0070, 1.350, .050, width=.0082)
    lapels(('collar2', .90, .34, 1.080, .020, dyed(strip('#d8cfbc', '#fbf6ea', .020, .0018))))
    # A towel round the neck, as everybody has who works in the sun.
    round_neck = [torso(np.array(a), np.array(y), off) for a, y, off in ((.46, 1.262, .020), (.48, 1.330, .021), (.56, 1.400, .021), (.80, 1.456, .020), (1.25, 1.487, .017), (1.95, 1.499, .016), (PI, 1.503, .017))]
    round_neck = [tuple(float(x) for x in p) for p in round_neck]
    round_neck += [(-x, y, z) for x, y, z in round_neck[-2::-1]]
    tube('towel', round_neck, [.0105, .0135, .0140, .0140, .0135, .0130, .0130, .0130, .0135, .0140, .0140, .0135, .0105], 12, 46, (70, 420), lambda c: mix(mix('#f1e9d8', '#c4b798', .8 * line(np.mod(c.u * 3 + c.v * 9, 1) - .5, .10, .16)), '#4f7f8c', .85 * line(np.minimum(c.v, 1 - c.v) - .055, .010, .006)), w_torso, side=(0, 1, 0), bumps=lambda u, v: .16 * np.sin(u * TAU * 3 + v * 56))
    legs('#3a2e22')
    trousers('#8b7a60', '#5f513d', top=.38, full=1.10)
    boots('#9c7c49', '#5d4526', '#d8bd84', top=.36, wrap='#d9cba8')
    sleeve('sleeve', [(1.075, .058, .070), (1.13, .060, .070), (1.21, .056, .064), (1.31, .054, .063), (1.40, .054, .067), (1.445, .042, .056), (1.478, .016, .028)], (170, 140), dyed(panel(pale, dust, .42, .4, [(.010, .009, '#d8cfbc')], weave(pale, dust), sides=False)), end=1.075, slope=.15, lining='#8d8268')
    for q in (1, -1):
        # Bare forearms, brown from the sun.
        tube('palm-arm', [(q * .173, 1.125, 0), (q * .173, 1.06, 0), (q * .173, .995, .001), (q * .1725, .950, .0005), (q * .172, .930, 0), (q * .172, .918, 0)], [(.036, .040), (.0375, .0415), (.0295, .0345), (.0200, .0262), (.0166, .0224), (.0140, .0195)], 14, 9, (50, 60), flat(skin), w_cuff, light=.4)
    skirt('coat', .30, TAU - .30, 1.00, .66, .004, (380, 110), dyed(panel(pale, dust, .34, 1.4, [(.009, .008, '#d8cfbc')], weave(pale, dust), start=.45)), 42, 7, pleats=(9, .007), hem=ragged(17, .010, 3), lining='#8d8268')
    skirt('apron', -.36, .36, 1.00, .60, .012, (100, 130), panel(hemp, earth, .40, .17, [(.006, .004, dark)], weave(hemp, earth), start=.3), 9, 7, pleats=(4, .003), hem=ragged(5, .012, 5), lining='#5b4730')
    belt('sash', 1.000, 1.062, .018, (260, 30), lambda c: mix(rope_, dark, .65 * line(np.mod(c.u * 60 + c.v * 2.4, 1) - .5, .16, .12)))
    ball('knot', (.052, 1.028, .128), (.020, .017, .013), 9, 6, (32, 24), lambda c: mix(rope_, dark, .6 * line(np.mod(c.v * 5 + c.u * 2, 1) - .5, .16, .12)), on('hips'))
    for k, (dx, l) in enumerate(((.050, .20), (.064, .15))):
        tube('thread', [(dx, 1.020, .134), (dx + .006, .960, .150), (dx + .008, 1.020 - l, .158)], [.0050, .0052, .0062], 6, 5, (16, 60), lambda c: mix(rope_, dark, .6 * line(np.mod(c.v * 14 + c.u, 1) - .5, .16, .12)), lambda p: w_skirt(np.broadcast_to(np.array([.05, .86, .14]), p.shape)), ink=False)
    pouch(-.160, .955, .070, .031, '#7a5a38', rope_, -1.0)


def trader():
    """A woman of the market: a kerchief knotted at the nape, narrow sleeves, and an apron with a bow behind."""
    skin, shade = '#f7d8c4', '#d59c86'
    pale, dust, linen, sand, dark, red = '#f3efe6', '#d3cbbb', '#efe7d4', '#c7b896', '#5a4636', '#b5483a'
    crowd()
    woman()
    face(jaw=-.22, chin=.18, long=-.02, cheek=.30, hollow=-.45, brow=-.50, nose=.84, lips=1.1, taper=-.02, wide=.98)
    body_skin(skin, shade, '#1a1311')
    hands(skin, shade)
    hairline(skin, shade, '#15100e')
    inks = ('#201917', '#3d302c', '#7f6c64')
    hair, top, crown = hair_paint(*inks, shine=.22, low=.62), hair_paint(*inks, shine=.42, seed=4, rim=.24), hair_paint(*inks, shine=.42, seed=2, fine=7, ring=True)
    cap(crown, knot=(0, .62, -.78), rise=.005, front=.008, side=.004, part=.80)
    bun(crown, r=.042, y=1.660, z=-.128)
    front_locks(hair, clothes(.024), low=1.36, n=2, wave=1.1, seed=137, snug=.010, fan=1.0, wide=.0060)
    bangs(top, ((1, .05, .28, .78, -.18, .0080), (1, .03, .14, .42, .06, .0052), (-1, .05, .27, .76, -.12, .0080), (-1, .03, .13, .40, .08, .0050)), seed=138, air=.010)

    def scarf(u, v):
        # From just behind the hairline over the crown, and down to the nape.
        a = (u - .5) * TAU
        b = np.abs(a)
        low = .70 - .16 * smooth(.2, 1.2, b) - .86 * smooth(1.0, 2.6, b)
        y = low + (.999 - low) * v
        p = head(a, np.arccos(-y))
        fold = .0022 * np.sin(b * 9 + v * 5) * smooth(0, .3, v) * smooth(1, .6, v)
        return p + unit(p - (0, HY, 0)) * (.0250 + .004 * smooth(.8, 2.4, b) - .006 * smooth(.06, 0, v) + fold)[..., None]
    grid('scarf', scarf, 40, 11, (300, 130), dyed(lambda c: mix(mix('#efe9dd', '#cfc6b4', .5 * noise(c.u * 12, c.v * 5, 4)), '#fdfaf2', np.maximum(line(c.v - .06, .022, .015), .8 * (np.hypot(np.mod(c.u * 22, 1) - .5, (np.mod(c.v * 8 + .5 * np.floor(c.u * 22), 1) - .5) * .8) < .16)))), on('head'), out='axis', puff=((0, 1.64, -.03), .5))
    ball('knot', (0, 1.590, -.116), (.020, .017, .014), 9, 6, (30, 24), dyed(flat('#e2dacb')), on('head'))
    for q in (1, -1):
        ribbon('scarftail', [(q * .006, 1.588, -.118), (q * .034, 1.560, -.134), (q * .052, 1.510, -.140), (q * .058, 1.455, -.138)], .0150, dyed(lambda c: mix('#efe9dd', '#cfc6b4', smooth(.5, 1, c.v))), weigh=on('head'), nv=6)
    trunk('robe', 1.03, 1.505, .004, (210, 110), dyed(torso_paint(pale, skin, shade, 1.400, .040, '#fffdf8')), folds=.0016)
    neckline(strip('#fffdf8', dust, .0076, .0018), .0055, 1.400, .040)
    lapels(('collar2', .96, .34, 1.110, .019, dyed(strip('#cfc6b4', '#fffaf0', .019, .0018))))
    nape(rimmed('#fffdf8', dust), high=1.504, gap=.016)
    legs('#d9cfbd')
    boots('#5b3f33', '#2c1d17', red, top=.26)
    sleeve('sleeve', [(.950, .044, .056), (1.02, .045, .054), (1.14, .044, .052), (1.28, .043, .051), (1.39, .045, .055), (1.445, .034, .045), (1.478, .008, .012)], (180, 170), dyed(panel(pale, dust, .52, .4, [(.012, .012, '#cfc6b4'), (.028, .0013, '#fffaf0')], weave(pale, dust), sides=False)), end=.950, slope=.25, lining='#8d8371')
    for q in (1, -1):
        tube('wrist', [(q * .173, 1.02, 0), (q * .173, .95, 0), (q * .173, .915, 0), (q * .173, .908, 0)], [(.030, .033), (.0255, .029), (.0235, .027), (.016, .020)], 10, 4, (40, 40), flat('#f6f0e4'), w_cuff)
    skirt('under', -PI, PI, 1.09, .055, -.008, (340, 130), dyed(panel('#e4dccd', '#b8ae9b', 1.03, 1.5, [(.012, .009, '#fffaf0')], sides=False, start=.35)), 48, 13, pleats=(20, .0066), lining='#7d7462', weigh=w_gown, fold=.016)
    skirt('apron', -.92, .92, 1.092, .340, .010, (300, 190), panel(linen, sand, .75, .40, [(.010, .009, red), (.030, .0016, dark)], both(scattered(.75, .40, red, r=.0062, every=.070, strength=.55, seed=9)), start=.5), 22, 10, pleats=(9, .004), lining='#a99b7d', weigh=w_gown, fold=.012)
    belt('sash', 1.062, 1.122, .0150, (240, 30), lambda c: mix(red, '#7c2a20', .6 * line(np.abs(c.v - .5) - .42, .05, .03)))
    bow((0, 1.090, -.106), .052, lambda c: mix(red, '#e58a72', .7 * line(np.minimum(c.u, 1 - c.u), .06, .05)), whole(w_torso, 0, 1.094, -.1), ahead=-1)
    pouch(.128, .985, .096, .027, '#8a5f3a', sand, .85)


def smith():
    """A man of the workshops: hair bound up in a cloth, sleeves rolled to the elbow, a long leather apron over wide trousers."""
    skin, shade = '#e4b491', '#ab7153'
    pale, dust, hide_, burnt, dark, iron = '#eee8dc', '#cbc1b0', '#7d5b43', '#4c3323', '#281b13', metal('#6d6a6a', '#d8d4cc', '#2a2727')
    crowd()
    face(jaw=.70, chin=.70, long=.0, cheek=.35, hollow=.0, brow=.60, nose=1.05, lips=1.0, wide=1.03)
    body_skin(skin, shade, '#1b1410')
    hands(skin, shade)
    hairline(skin, shade, '#16100c')
    inks = ('#1d1714', '#372f2a', '#6e635c')
    hair, crown, top = hair_paint(*inks, shine=.18, low=.62), hair_paint(*inks, shine=.34, seed=2, fine=7, ring=True), hair_paint(*inks, shine=.34, seed=4, rim=.24)
    cap(crown, rise=.013, front=.008, bind=.37)
    sweep(top, n=11, spread=.90, bow=.14, seed=184)
    front_locks(hair, clothes(.026), low=1.46, n=2, wave=.6, seed=187, snug=.008)
    short_beard(hair_paint('#1b1512', '#352c27', '#5f544d', shine=.42, seed=6, fine=5, rim=0), 185)
    moustache(top, .030, .012, .0050)
    # A cloth over the knot, tied round with a cord, and a band of it on the brow.
    ball('knot', (0, 1.786, -.060), (.042, .036, .042), 12, 8, (90, 50), dyed(lambda c: mix('#e9e2d4', '#c6bca8', .55 * noise(c.u * 7, c.v * 5, 3))), on('head'))
    tube('ring-', [(.036 * math.cos(a), 1.764 + .003 * math.sin(a), -.056 + .036 * math.sin(a)) for a in np.linspace(0, TAU, 15)], [.0050] * 15, 6, 16, (12, 60), flat(burnt), on('head'), side=(0, 1, 0), ink=False)
    headband('headband', .350, .0165, (260, 24), dyed(lambda c: mix(mix('#e4dccd', '#c2b7a3', .5 * noise(c.u * 30, c.v * 3, 5)), '#fbf6ea', .7 * line(np.abs(c.v - .5) - .40, .05, .04))), tilt=-.05)
    for q in (1, -1):
        ribbon('tails', [(q * .010, 1.690, -.118), (q * .030, 1.664, -.142), (q * .042, 1.610, -.150), (q * .046, 1.552, -.146)], .0125, dyed(lambda c: mix('#e4dccd', '#c2b7a3', smooth(.4, 1, c.v))), weigh=on('head'), nv=7)
    trunk('robe', 1.00, 1.505, .006, (210, 110), dyed(torso_paint(pale, skin, shade, 1.360, .050, '#fbf7ec')), folds=.0024)
    neckline(strip('#e6ddca', dust, .0082, .0020), .0070, 1.360, .050, width=.0082)
    lapels(('collar2', .90, .34, 1.080, .018, dyed(strip('#d3c9b7', '#fbf6ea', .018, .0018))))
    legs('#3a2e22')
    trousers('#6f6557', '#473e33', top=.40, full=1.12)
    boots('#5a3f2a', '#241812', '#a5764a', top=.40)
    # The sleeves end in a thick roll above the elbow; the forearms are bare down to leather cuffs.
    sleeve('sleeve', [(1.150, .056, .066), (1.20, .058, .066), (1.27, .055, .064), (1.34, .054, .065), (1.40, .054, .067), (1.445, .042, .056), (1.478, .016, .028)], (170, 120), dyed(panel(pale, dust, .34, .4, [], weave(pale, dust), sides=False)), end=1.150, slope=.10, lining='#8d8268')
    for q in (1, -1):
        tube('cuffroll', [(q * .173, 1.182, 0), (q * .173, 1.176, 0), (q * .173, 1.150, 0), (q * .173, 1.128, 0), (q * .173, 1.122, 0)], [(.050, .058), (.060, .069), (.062, .071), (.058, .067), (.046, .054)], 14, 5, (110, 34), dyed(lambda c: mix(mix('#e6dfd0', '#b9ae9a', .8 * line(np.mod(c.v * 3 + .15 * np.sin(c.u * 40), 1) - .5, .08, .14)), '#fbf6ea', .2 * noise(c.u * 9, c.v * 3, 4))), w_arm)
        tube('palm-arm', [(q * .173, 1.165, 0), (q * .173, 1.08, 0), (q * .173, .995, .001), (q * .1725, .950, .0005), (q * .172, .930, 0), (q * .172, .918, 0)], [(.038, .042), (.0390, .0430), (.0300, .0350), (.0200, .0262), (.0166, .0224), (.0140, .0195)], 14, 11, (50, 70), flat(skin), w_arm, light=.4)
        tube('bracer', [(q * .173, 1.030, 0), (q * .173, 1.026, 0), (q * .173, .975, .001), (q * .1725, .946, .0005), (q * .1725, .942, .0005)], [(.0345, .0390), (.0375, .0420), (.0315, .0365), (.0265, .0325), (.0235, .0295)], 14, 5, (80, 50), lambda c: mix(mix(hide_, burnt, .5 * noise(c.u * 9, c.v * 5, 8)), dark, .85 * np.maximum(line(np.abs(c.v - .5) - .33, .035, .03), .9 * line(np.mod(c.u + .25, 1) - .5, .012, .010))), w_cuff)
    skirt('coat', .24, TAU - .24, 1.00, .64, .004, (380, 110), dyed(panel(pale, dust, .36, 1.4, [(.009, .008, '#d3c9b7')], weave(pale, dust), start=.45)), 42, 7, pleats=(9, .007), hem=ragged(17, .008, 13), lining='#8d8268')
    # The apron: one hide from the breast to the shins, scorched at the hem, with a seam and a pocket.
    leather = lambda c: mix(mix(mix(hide_, '#9a7757', .45 * noise(c.u * 4, c.v * 5, 11)), burnt, .55 * noise(c.u * 11, c.v * 13, 12)), dark, .8 * line(np.minimum(np.minimum(c.u, 1 - c.u), 1 - c.v) - .055, .010, .010) * (np.mod((c.u + c.v) * 60, 1) > .35))
    trunk('bib', 1.02, 1.352, .021, (130, 150), leather, folds=.0004, nu=14, nv=9, a0=-.62, a1=.62)
    skirt('apron', -.82, .82, 1.035, .335, .020, (260, 260), lambda c: mix(leather(c), dark, .65 * smooth(.22, .0, c.v + .10 * noise(c.u * 9, 0, 14))), 18, 11, pleats=(5, .003), hem=ragged(7, .012, 15), lining='#3d2a1a')
    neck = [torso(np.array(a), np.array(y), off) for a, y, off in ((.54, 1.345, .023), (.58, 1.41, .021), (.84, 1.462, .019), (1.25, 1.490, .017), (1.95, 1.501, .016), (PI, 1.505, .017))]
    neck = [tuple(float(x) for x in p) for p in neck]
    neck += [(-x, y, z) for x, y, z in neck[-2::-1]]
    tube('strap', neck, [(.0095, .0030)] * len(neck), 6, 34, (24, 260), lambda c: mix(hide_, dark, .7 * line(np.abs(c.u - .5) - .36, .05, .05)), w_torso, side=(0, 1, 0))
    for q in (1, -1):
        x, y, z = torso(np.array(q * .55), np.array(1.334), .026)
        ball('stud', (float(x), float(y), float(z)), (.0085, .0085, .0050), 8, 5, (20, 20), iron, w_torso)
    belt('sash', 1.006, 1.050, .029, (260, 26), lambda c: mix(mix(burnt, dark, .5 * noise(c.u * 24, c.v * 3, 8)), '#8a5b36', .8 * line(np.abs(c.v - .5) - .36, .04, .03)))
    ball('buckle', (0, 1.028, .149), (.021, .019, .008), 10, 7, (32, 32), iron, on('hips'))
    pouch(-.168, .950, .074, .031, hide_, '#d9b27c', -1.0)
    # A pair of tongs through the belt.
    hang = lambda p: w_skirt(np.broadcast_to(np.array([.16, .90, .06]), p.shape))
    for s in (1, -1):
        tube('tongs', [(.158 + s * .012, 1.075, .072), (.160 + s * .009, .960, .084), (.160, .880, .090), (.160 - s * .010, .820, .094), (.160 - s * .002, .775, .097)], [.0050, .0050, .0065, .0055, .0040], 6, 8, (16, 90), iron, hang, ink=False)


def maiden():
    """A young woman in her good clothes: hair wound up in two loops with blossoms, a long open jacket over a pleated skirt."""
    skin, shade = '#ffe9df', '#e5ad9f'
    pale, dust, milk, sand, rose, wine, gold_, leaf = '#f7f3ea', '#d8cfc0', '#fdf8ee', '#e3d5bd', '#d9808a', '#a8444f', '#d9b465', '#7da27e'
    crowd()
    woman()
    face(jaw=-.38, chin=.14, long=-.06, cheek=.22, hollow=-.60, brow=-.62, nose=.82, lips=1.22, taper=-.06, wide=.965)
    body_skin(skin, shade, '#1c1513')
    hands(skin, shade)
    hairline(skin, shade, '#171110')
    inks = ('#1d1817', '#362c2b', '#766560')
    hair, top, crown = hair_paint(*inks, shine=.24, low=.62), hair_paint(*inks, shine=.46, seed=4, rim=.24), hair_paint(*inks, shine=.46, seed=2, fine=7, ring=True)
    cap(crown, knot=(0, .92, -.38), rise=.019, front=.012, side=.011, part=.80)
    coat = clothes(.022)
    back_hair(hair, coat, n=9, end=1.10, wide=.027, seed=193, loose=3, root=.05)
    swept(hair, coat, n=2, wide=.0155, end=1.26, lane=.30, seed=195, cover=.78, root=.08)
    sweep(top, n=17, spread=1.10, bow=.16, seed=194, wide=.0150, nu=3)
    front_locks(hair, clothes(.028, bump=((1.285, .070, .026),)), low=1.24, n=3, wave=1.1, seed=197, snug=.013, fan=1.1, wide=.0064)
    bangs(top, ((1, .05, .32, .88, -.40, .0086), (1, .04, .24, .72, -.14, .0070), (1, .03, .14, .48, .08, .0044), (-1, .05, .30, .84, -.32, .0084), (-1, .04, .22, .66, -.06, .0068), (-1, .03, .13, .44, .12, .0042)), seed=198, air=.011)
    # The knot leans to one side: a tall loop and a lower one, tied with a ribbon.
    bun(crown, r=.036, y=1.788, z=-.060)
    ringlet(crown, (.016, 1.794, -.062), (.036, .046), lean=.48, turn=.30, thick=(.0185, .0115))
    ringlet(crown, (-.020, 1.790, -.064), (.030, .031), lean=-.85, turn=.15, thick=(.0175, .0115))
    white, blush = '#fff6f2', '#f0a3a6'
    for at, r, look, turn in (((.076, 1.757, .016), .0195, (.75, .45, .55), .2), ((.094, 1.731, -.012), .0145, (1, .25, .15), .8), ((-.072, 1.765, .003), .0140, (-.75, .45, .45), .4)):
        blossom(at, r, look, white, blush, turn=turn)
    for at, along in (((.104, 1.750, .000), (.9, .35, .1)), ((.068, 1.731, .034), (.2, -.5, .8))):
        d = unit(np.array(along))
        s = unit(np.cross(d, (0, 0, 1.)))
        pebble('sprig', at, [s * .0060, d * .0145, np.cross(s, d) * .0016], (20, 30), lambda c: mix(leaf, '#3f6a4c', line(np.mod(c.u * 2, 1) - .5, .05, .08)), on('head'), 8, 5)
    # A gilt pin with a string of beads that swings as she walks.
    pin(GOLD, 1.800, -.058, .072, .0034)
    for x, l, n in ((-.080, .058, 6), (-.087, .044, 5)):
        beads((x, 1.796, -.052), l, n, .0030, PEARL, JADE)
    for q in (1, -1):
        beads((q * .0700, 1.601, -.010), .010, 2, .0028, GOLD, JADE)
        ribbon('tails', rest(settle([(q * .022, 1.782, -.094), near(PI - .20, .38, .034), near(PI - .28, .04, .038), (.044, 1.47, -.128), (.050, 1.34, -.142), (.056, 1.20, -.150)], coat, .026), .0125), .0080, lambda c: mix(rose, '#ffdcd8', smooth(.6, 1, c.v)), mirror=q)
    # Clothes ---------------------------------------------------------
    trunk('robe', 1.03, 1.505, .004, (220, 110), dyed(torso_paint(pale, skin, shade, 1.372, .048, '#fffdf8')), folds=.0013)
    neckline(strip('#fffdf8', dust, .0076, .0018), .0055, 1.372, .048)
    lapels(('collar1', .62, .30, 1.215, .012, strip(milk, sand, .012)),
           ('collar2', .98, .34, 1.112, .022, strip(wine, gold_, .022, .0018, lambda c, k: (lambda s: mix(mix(k, '#d8747d', .75 * s[0]), '#ffe9df', .85 * s[1]))(vine(c.v * .46, (c.u - .5) * .044, .060, .0044, .0130)))))
    nape(rimmed(milk, sand), high=1.508, gap=.0145, name='nape-in')
    nape(rimmed(wine, gold_), high=1.500, gap=.021)
    legs('#efe6d8')
    boots('#f0e6d6', '#8a6a5c', rose, top=.28)
    sleeve('sleeve', [(.890, .056, .096), (.99, .054, .083), (1.13, .047, .060), (1.28, .044, .052), (1.39, .045, .055), (1.445, .034, .045), (1.478, .008, .012)], (200, 190),
           dyed(laid_flat(.60, panel(pale, dust, .60, .5, [(.011, .011, '#c6baa6'), (.0265, .0014, '#fffdf8')], garden(.60, .80, '#b8ab95', '#fffdf8', '#e2d6c2', up=.080, step=.18, size=.044), sides=False, start=.25))), end=.890, bag=2.3, slope=1.35, lining='#efe4d2', start=.094, folds=1.05)
    for q in (1, -1):
        tube('wrist', [(q * .173, 1.06, 0), (q * .173, .97, 0), (q * .173, .915, 0), (q * .173, .908, 0)], [(.031, .034), (.0255, .029), (.0235, .027), (.016, .020)], 10, 4, (40, 40), flat(milk), w_cuff)
    skirt('under', -PI, PI, 1.09, .048, -.010, (380, 140), panel(milk, '#e9c9c0', 1.04, 1.5, [(.011, .008, rose), (.025, .0014, gold_)], sides=False, start=.30), 52, 13, pleats=(32, .0062), lining='#c9ab9f', weigh=w_gown, fold=.016)
    skirt('coat', .62, TAU - .62, 1.09, .150, .015, (420, 220), dyed(panel(pale, dust, .94, 1.42, [(.010, .009, '#c6baa6'), (.0235, .0014, '#fffdf8')], both(garden(.94, 1.50, '#b8ab95', '#fffdf8', '#e2d6c2', up=.110, step=.20, size=.058), scattered(.94, 1.42, '#fffdf8', strength=.42)), start=.35)), 46, 13, pleats=(10, .006), lining='#efe4d2', weigh=w_gown, fold=.022)
    belt('sash', 1.050, 1.142, .0130, (260, 40), lambda c: mix(mix(milk, gold_, line(np.abs(c.v - .5) - .43, .030, .02)), rose, .8 * np.maximum(*vine((c.u - .5) * .74, (c.v - .5) * .105, .105, .015, .034))))
    belt('cord', 1.088, 1.102, .0190, (120, 12), lambda c: mix(wine, '#f2b8b2', .7 * (np.mod(c.u * 46 + c.v, 1) > .55)), nv=4)
    bow((0, 1.094, .108), .042, lambda c: mix(rose, '#ffe2dc', .8 * line(np.minimum(c.u, 1 - c.u), .06, .05)), whole(w_torso, 0, 1.094, .1))
    for x, l in ((-.085, .42), (.070, .34)):
        skirt('sashtail', x - .055, x + .055, 1.090, l, .026 + (x > 0) * .003, (34, 170), panel('#f3c4bd', rose, .74, .026, [(.003, .0013, gold_)], start=.5), 2, 11, lining=milk, weigh=w_gown)
    tassel((.112, 1.020, .092), rose)


def whiskers(paint, rows, seed, wide=.0092, weigh=None, start=-.63):
    """A beard: locks from the chin and along the jaw that fall over the collar. `rows` is (angle from the chin, how low it reaches)."""
    for i, (a, low) in enumerate(rows):
        k, s = abs(a), 1 if a >= 0 else -1
        far = min(1, k / 1.0)
        # Rooted on the face itself, just under the lower lip, and higher up towards the ears.
        root = start + .20 * far
        chin = near(a * .97, root - .17, .0115)
        pts = [near(a, root, .0012), near(a, root - .07, .0065), chin, (s * .046 * min(1, k / .8), 1.482, max(.095 - .016 * k, float(chin[2]) - .004)), (s * .036 * min(1, k / .8), (1.482 + low) / 2, .119 - .012 * k), (s * .015 * min(1, k / .8), low, .121 - .008 * k)]
        lock('hair-beard', pts, wide * (.85 + .45 * rand(i, seed)), paint, weigh=weigh or on('head'), core=[np.array(p, float) - (0, 0, .05) for p in pts], nu=3, nv=13, root=.10, peak=.36, body=.74, thick=.42, px=(60, 170))


def short_beard(paint, seed, long=.024, wide=.0044, reach=1.24):
    """A beard kept short: one mass that lies round the jaw from ear to ear, and thin locks that break its edge."""
    def edge(k):
        return -.655 + .05 * smooth(.10, .30, k) + .34 * smooth(.42, 1, k), -.90 + .24 * k

    def fn(u, v):
        x = (u - .5) * 2
        k = np.abs(x)
        top, jaw = edge(k)
        top = top + .018 * np.sin(x * 61 + 2 * np.sin(x * 23))
        t = np.clip(v / .62, 0, 1)
        y = top + (jaw - top) * t
        p = head(x * reach, np.arccos(np.clip(-y, -1, 1)))
        off = .0004 + .0088 * np.sin(np.pi * .5 * np.clip(t * 1.25, 0, 1)) * (1 - .35 * k) + .0009 * np.sin(x * 47 + 1.3 * np.sin(x * 19)) * smooth(0, .5, t)
        p = p + unit(p - (0, HY, 0)) * off[..., None]
        # Below the jaw it hangs free, and draws in underneath.
        q = np.clip((v - .62) / .38, 0, 1)
        fall = long * (1 - .55 * k) * (1 + .22 * np.sin(x * 37 + 1.7 * np.sin(x * 13)))
        return p + arr(-x * .006 * q, -fall * np.sin(np.pi * .5 * q), .0030 * np.sin(np.pi * q) - .0135 * q ** 2.4)
    grid('beard', fn, 46, 13, (420, 150), paint, on('head'), light=.5, ink=False)
    for i in range(17):
        x = -1 + 2 * (i + .5) / 17 + .03 * (rand(i, seed) - .5)
        k = abs(x)
        top, jaw = edge(k)
        a, t = x * reach, .30 + .30 * rand(i, seed + 2)
        r, m, c = near(a, top + (jaw - top) * t, .0070 - .002 * k), near(a, top + (jaw - top) * (t + .35), .0108 - .003 * k), near(a, jaw - .03, .0098 - .003 * k)
        fall = long * (1.45 - .85 * k) * (.75 + .5 * rand(i, seed + 1))
        pts = [r, m, c, c + np.array([-x * .003, -fall * .55, .0010]), c + np.array([-x * .007, -fall, -.0030])]
        lock('hair-beard', pts, wide * (.8 + .5 * rand(i, seed + 3)), paint, weigh=on('head'), core=[np.array(p, float) - (0, 0, .04) for p in pts], nu=2, nv=10, root=.06, peak=.45, body=.72, thick=.45, px=(40, 130))


def moustache(paint, long=.050, droop=.036, wide=.0062):
    """Two locks from under the nose, over the corners of the mouth, and down past it."""
    for q in (1, -1):
        a, b, c = near(q * .05, -.372, .0030), near(q * .20, -.392, .0062), near(q * .36, -.455, .0082)
        pts = [a, b, c, c + np.array([q * long * .14, -droop * .60, .001]), c + np.array([q * long * .16, -droop * 1.55, .000])]
        lock('hair-lip', pts, wide, paint, weigh=on('head'), core=[p - np.array([0, 0, .04]) for p in pts], nu=2, nv=10, root=.20, peak=.38, body=.70, thick=.45, px=(30, 90))


def elder():
    """An old man of the village: white hair in a knot, a long white beard, a patched long robe, beads and a gourd."""
    skin, shade = '#ecc6a8', '#b98368'
    pale, dust, brown, umber, dark, rope_ = '#f0eade', '#cbc2ae', '#8c7354', '#5f4a34', '#3b2c1e', '#c0a06a'
    crowd()
    face(jaw=.20, chin=.20, long=.20, cheek=.75, hollow=.75, brow=.55, nose=1.06, lips=.85, taper=.15, wide=.985)
    body_skin(skin, shade, '#a79f95')
    hands(skin, shade)
    hairline(skin, shade, '#c9c4bb')
    inks = ('#b4afa8', '#e4e0d9', '#ffffff')
    hair, top, crown = hair_paint(*inks, shine=.20, low=.62), hair_paint(*inks, shine=.34, seed=4, rim=.24), hair_paint(*inks, shine=.34, seed=2, fine=7, ring=True)
    cap(crown, rise=.012, front=.006)
    bun(crown, r=.036)
    pin(metal('#7a5636', '#c49a68', '#3a2515', MATTE), 1.796, -.059, .078, .0046)
    tube('band-', [(0, 1.764, -.050), (0, 1.772, -.053), (0, 1.782, -.056)], [(.038, .038), (.039, .039), (.036, .036)], 12, 3, (60, 16), flat(brown), on('head'))
    coat = clothes(.026)
    back_hair(hair, coat, n=7, end=1.18, wide=.026, seed=143, loose=3, root=.08)
    front_locks(hair, clothes(.032), low=1.26, n=2, wave=.8, seed=147, snug=.010)
    sweep(top, n=9, spread=.90, bow=.14, seed=144)
    whiskers(top, [(q * a, low) for a, low in ((.02, 1.225), (.24, 1.255), (.48, 1.300), (.76, 1.360), (1.02, 1.430)) for q in ((1, -1) if a > .05 else (1,))], 145)
    whiskers(hair, [(q * a, low) for a, low in ((.12, 1.20), (.36, 1.27), (.62, 1.33)) for q in (1, -1)], 149, wide=.0050)
    moustache(top, .052, .040)
    trunk('robe', 1.00, 1.505, .004, (210, 110), dyed(torso_paint(pale, skin, shade, 1.400, .038, '#fbf8f0')), folds=.0022)
    neckline(strip('#fbf8f0', dust, .0080, .0020), .0060, 1.400, .038)
    lapels(('collar1', .62, .32, 1.200, .014, strip('#fbf8f0', dust, .014)),
           ('collar2', .92, .34, 1.080, .022, dyed(strip('#c4baa4', '#f7f1e2', .022, .0018))))
    legs('#cfc5b0')
    boots('#5c4a37', '#2b2117', '#a58a5f', top=.32)
    sleeve('sleeve', [(.91, .056, .092), (1.02, .056, .078), (1.15, .052, .062), (1.30, .052, .063), (1.40, .053, .066), (1.445, .042, .056), (1.478, .016, .028)], (180, 170), dyed(panel(pale, dust, .59, .42, [(.014, .013, '#c4baa4'), (.032, .0014, '#f7f1e2')], weave(pale, dust), sides=False)), end=.91, bag=1.35, lining='#8c816b')
    for q in (1, -1):
        tube('wrist', [(q * .173, 1.06, 0), (q * .173, .97, 0), (q * .173, .915, 0), (q * .173, .908, 0)], [(.036, .040), (.030, .034), (.028, .032), (.018, .023)], 10, 4, (40, 40), flat('#e9e2d2'), w_cuff)
    skirt('under', -PI, PI, 1.00, .075, -.014, (280, 100), panel('#a89a80', '#7b6d55', .92, 1.5, [(.008, .004, umber)], sides=False), 40, 11, pleats=(14, .007), lining='#5d5240')
    skirt('coat', .30, TAU - .30, 1.00, .120, .006, (380, 180), dyed(panel(pale, dust, .88, 1.4, [(.016, .015, '#c4baa4'), (.036, .0014, '#f7f1e2')], weave(pale, dust), start=.45)), 44, 12, pleats=(9, .009), lining='#8c816b')
    # Patches, sewn on by a careful hand.
    for a, y, w in ((-.72, .52, .10), (1.05, .36, .12)):
        skirt('patch', a - w, a + w, y, y - .13, .0145, (40, 40), lambda c: mix(mix(brown, umber, .5 * noise(c.u * 5, c.v * 5, 9)), '#e8dab8', .9 * (line(np.minimum(np.minimum(c.u, 1 - c.u), np.minimum(c.v, 1 - c.v)) - .09, .025, .02) * (np.mod((c.u + c.v) * 13, 1) > .45))), 4, 4, pleats=(9, .009), ink=False)
    belt('sash', .996, 1.066, .017, (240, 30), lambda c: mix(mix(brown, umber, .5 * noise(c.u * 24, c.v * 3, 8)), dark, .7 * line(np.abs(c.v - .5) - .43, .04, .03)))
    belt('cord', 1.022, 1.038, .024, (120, 12), lambda c: mix(rope_, dark, .6 * (np.mod(c.u * 46 + c.v, 1) > .55)), nv=4)
    # Wooden beads over the breast, and a gourd on the hip.
    for i in range(-9, 10):
        t = i / 9
        x, y, z = torso(np.array(t * .92), np.array(1.235 + .205 * abs(t) ** 1.7), .020)
        pebble('nut', (float(x), float(y), float(z)), np.diag([.0088, .0088, .0080]), (12, 12), lambda c: mix('#6b3f22', '#b9804c', smooth(.1, .9, c.v)), whole(w_torso, float(x), float(y), float(z)), 7, 5)
    gourd(.150, .905, .088, .92, metal('#c98f3f', '#ffdc92', '#74481a', MATTE), '#8c2f22')


def merchant():
    """A man of means: a black gauze cap with a jade set in it, a pointed beard, and a long coat of figured silk."""
    skin, shade = '#f3d2ba', '#cc957a'
    pale, dust, white, ink, gold_, wine = '#f2eee6', '#cfc8bb', '#fbf9f3', '#1f2428', '#d8ad5a', '#7c2c33'
    GOLD_ = metal('#c79a43', '#ffe9ac', '#6d4a18')
    crowd()
    face(jaw=.25, chin=.35, long=.05, cheek=.10, hollow=-.25, brow=.25, nose=1.02, lips=1.0, wide=1.03)
    body_skin(skin, shade, '#181311')
    hands(skin, shade)
    hairline(skin, shade, '#131010')
    inks = ('#1d1918', '#352e2c', '#6d6460')
    hair, top, crown = hair_paint(*inks, shine=.22, low=.62), hair_paint(*inks, shine=.40, seed=4, rim=.24), hair_paint(*inks, shine=.40, seed=2, fine=7, ring=True)
    cap(crown, rise=.010, front=.006, bind=.37)
    front_locks(hair, clothes(.026), low=1.42, n=2, wave=.5, seed=157, snug=.008)
    gauze = lambda c: mix(mix('#2a3036', ink, .6 * (np.mod(c.u * 60, 1) > .5) * (np.mod(c.v * 20, 1) > .5)), '#4b545c', .35 * smooth(.5, .1, np.abs(np.mod(c.u + .25, 1) - .5)))
    # A band round the brow, and over it a crown that rises behind in a second step.
    headband('hatband', .430, .0150, (260, 24), lambda c: mix(ink, gold_, .9 * line(np.abs(c.v - .5) - .42, .05, .03)), front=.0060, side=.0190)
    tube('hatlow', [(0, 1.698, -.008), (0, 1.712, -.009), (0, 1.740, -.012), (0, 1.774, -.018), (0, 1.792, -.022), (0, 1.795, -.023)], [(.084, .096), (.0935, .1055), (.0955, .1070), (.0885, .0985), (.070, .078), (.004, .004)], 28, 8, (200, 70), gauze, on('head'))
    tube('hathigh', [(0, 1.770, -.054), (0, 1.812, -.058), (0, 1.850, -.062), (0, 1.860, -.063), (0, 1.862, -.063)], [(.071, .055), (.069, .052), (.062, .046), (.046, .034), (.003, .003)], 24, 7, (160, 60), gauze, on('head'))
    pebble('gem', (0, 1.696, .0985), np.diag([.0100, .0125, .0050]), (28, 28), JADE, on('head'), 9, 7)
    for q in (1, -1):
        ribbon('hattail', [(q * .020, 1.735, -.112), (q * .032, 1.690, -.140), (q * .040, 1.600, -.150), (q * .044, 1.500, -.146)], .0140, gauze, weigh=on('head'), nv=8)
    whiskers(top, [(q * a, low) for a, low in ((.02, 1.440), (.20, 1.455)) for q in ((1, -1) if a > .05 else (1,))], 155, wide=.0070)
    moustache(top, .040, .016, .0046)
    trunk('robe', 1.00, 1.505, .006, (230, 120), dyed(torso_paint(pale, skin, shade, 1.420, .034, white)))
    neckline(strip(white, dust, .0082, .0020), .0070, 1.420, .034)
    figured = clouds('#fffdf6', .88, .13, .034, .100, .80)
    lapels(('collar1', .62, .32, 1.200, .014, strip(white, dust, .014)),
           ('collar2', .92, .34, 1.080, .025, strip(ink, gold_, .025, .0018, lambda c, k: mix(k, gold_, .65 * scroll(c.v * .46, (c.u - .5) * .050, .050, .0125)))))
    legs('#d9d2c4')
    boots('#22262b', '#f1ece0', gold_, top=.36)
    sleeve('sleeve', [(.90, .062, .118), (1.02, .060, .094), (1.15, .054, .066), (1.30, .053, .063), (1.40, .054, .067), (1.445, .043, .057), (1.478, .016, .028)], (190, 180), dyed(panel(pale, dust, .60, .46, [(.020, .019, '#8f8878'), (.044, .0016, '#fffdf6')], clouds('#fffdf6', .60, .11, .030, .150, .75), sides=False)), end=.90, bag=1.7, lining='#a79f8f')
    for q in (1, -1):
        tube('wrist', [(q * .173, 1.06, 0), (q * .173, .97, 0), (q * .173, .915, 0), (q * .173, .908, 0)], [(.036, .040), (.030, .034), (.028, .032), (.018, .023)], 10, 4, (40, 40), flat(white), w_cuff)
    skirt('under', -PI, PI, 1.00, .075, -.014, (280, 100), panel(white, dust, .92, 1.5, [(.009, .006, '#a79f8f')], sides=False), 40, 11, pleats=(16, .007), lining='#a79f8f')
    skirt('coat', .16, TAU - .16, 1.00, .110, .010, (400, 200), dyed(panel(pale, dust, .89, 1.4, [(.020, .019, '#8f8878'), (.046, .0018, '#fffdf6')], figured, start=.5)), 46, 12, pleats=(8, .008), lining='#a79f8f')
    belt('sash', .988, 1.086, .020, (260, 40), lambda c: mix(ink, gold_, .9 * line(np.abs(c.v - .5) - .42, .04, .03)))
    for i in range(-3, 4):
        x, y, z = torso(np.array(i * .30), np.array(1.036), .028)
        n = unit(np.array([float(x) / .15, 0, float(z) / .11]))
        plate('ring-plaque', [(float(x) - n[2] * .017, 1.018, float(z) + n[0] * .017), (float(x) + n[2] * .017, 1.018, float(z) - n[0] * .017), (float(x) + n[2] * .017, 1.056, float(z) - n[0] * .017), (float(x) - n[2] * .017, 1.056, float(z) + n[0] * .017)], .005, (30, 24), GOLD_, on('hips'), face=tuple(n))
    tassel((.118, .985, .112), wine)
    pouch(-.156, .955, .080, .033, wine, gold_, -1.0)


def child():
    """A child: two topknots with red cords, a short quilted jacket and round shoes. The game makes it small."""
    skin, shade = '#ffe3d4', '#e6ab98'
    pale, dust, white, red, gold_, slate = '#f5f0e6', '#d6cdbc', '#fffcf5', '#c43c30', '#e4b85c', '#56636e'
    crowd()
    face(jaw=-.55, chin=-.40, long=-.45, cheek=.10, hollow=-1.20, brow=-1.0, nose=.62, lips=1.1, taper=-.10, wide=1.045)
    body_skin(skin, shade, '#1a1411')
    hands(skin, shade)
    hairline(skin, shade, '#16100e')
    inks = ('#211a18', '#40342f', '#86746a')
    hair, top, crown = hair_paint(*inks, shine=.22, low=.62), hair_paint(*inks, shine=.42, seed=4, rim=.24), hair_paint(*inks, shine=.42, seed=2, fine=7, ring=True)
    cap(crown, knot=(0, .95, -.30), rise=.012, front=.010, side=.010, part=.85)
    # A straight fringe.
    bangs(top, [(q, .10 + .0 * i, .06 + .13 * i, .08 + .15 * i, .02 - .03 * i, .0088) for i in range(5) for q in (1, -1)], seed=168, air=.008)
    for q in (1, -1):
        ball('bun', (q * .066, 1.758, -.020), (.037, .036, .037), 12, 8, (90, 56), crown, on('head'))
        tube('ring-', [(q * (.066 + .034 * math.cos(a)) + q * .0, 1.734 + .010 * math.cos(a), -.020 + .034 * math.sin(a)) for a in np.linspace(0, TAU, 13)], [.0056] * 13, 6, 14, (12, 60), flat(red), on('head'), side=(0, 1, 0), ink=False)
        ribbon('tails', [(q * .088, 1.734, -.030), (q * .112, 1.700, -.040), (q * .118, 1.640, -.044), (q * .112, 1.590, -.042)], .0100, lambda c: mix(red, '#f08a70', smooth(.6, 1, c.v)), weigh=on('head'), nv=7)
        ball('bead', (q * .092, 1.738, -.012), (.0085, .0085, .0085), 8, 6, (20, 20), metal('#e4b85c', '#fff2bc', '#8a5f1c'), on('head'))
    quilt = lambda c, k, *r: mix(mix(k, '#c2b8a4', .55 * np.maximum(line(np.mod((c.u * 2.2 + c.v) * 6, 1) - .5, .05, .05), line(np.mod((c.u * 2.2 - c.v) * 6, 1) - .5, .05, .05))), gold_, .8 * (np.hypot(np.mod((c.u * 2.2 + c.v) * 6, 1) - .5, np.mod((c.u * 2.2 - c.v) * 6, 1) - .5) < .10))
    trunk('robe', .98, 1.505, .014, (220, 120), dyed(torso_paint(pale, skin, shade, 1.430, .030, white)), folds=.0012)
    neckline(strip(white, dust, .0086, .0020), .0150, 1.430, .030)
    lapels(('collar2', .90, .34, 1.060, .020, strip(red, gold_, .020, .0022)), off=.016)
    legs('#4c5964')
    trousers(slate, '#39444d', top=.24, full=1.12)
    boots(red, '#f6efe0', gold_, top=.20)
    sleeve('sleeve', [(.930, .052, .066), (1.02, .055, .068), (1.15, .055, .064), (1.30, .055, .066), (1.40, .056, .070), (1.445, .044, .058), (1.478, .016, .028)], (180, 170), dyed(panel(pale, dust, .55, .4, [(.014, .014, '#c2b8a4')], quilt, sides=False)), end=.930, slope=.2, lining='#8d8371')
    for q in (1, -1):
        tube('trim-cuff', [(q * .173, .952, 0), (q * .173, .944, 0), (q * .173, .930, 0), (q * .173, .924, 0)], [(.050, .064), (.056, .070), (.056, .070), (.048, .062)], 12, 4, (60, 16), flat(red), w_cuff)
        tube('wrist', [(q * .173, 1.00, 0), (q * .173, .95, 0), (q * .173, .915, 0), (q * .173, .908, 0)], [(.034, .038), (.029, .033), (.027, .031), (.018, .022)], 10, 4, (40, 40), flat(white), w_cuff)
    skirt('coat', .015, TAU - .015, 1.00, .70, .012, (380, 100), dyed(panel(pale, dust, .30, 1.4, [(.014, .014, '#c2b8a4')], quilt, start=.6)), 42, 6, pleats=(7, .005), lining='#8d8371')
    belt('sash', .985, 1.045, .022, (240, 30), lambda c: mix(red, gold_, .9 * line(np.abs(c.v - .5) - .40, .05, .03)))
    bow((.0, 1.016, .134), .038, lambda c: mix(red, '#f08a70', .7 * line(np.minimum(c.u, 1 - c.u), .06, .05)), whole(w_torso, 0, 1.016, .1))


if __name__ == '__main__':
    # Their shadows are nearly grey: warm ones would pass for skin, and keep the dye off the folds.
    make({'farmer': (farmer, '#838588'), 'smith': (smith, '#7d7f83'), 'trader': (trader, '#989a9f'), 'maiden': (maiden, '#a29e9a'), 'elder': (elder, '#83868b'), 'merchant': (merchant, '#83808a'), 'child': (child, '#94969b')})
