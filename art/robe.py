"""Tailor's kit for people: heads, hair, hands and robes cut as sheets, painted, shaded and tied to the game's bones.

Every piece is a sheet: a rule that turns (across, along) into a place on the body. The same rule gives the light
mesh, its smooth normals, the fine mesh that casts the soft shadows, and the place of every painted dot.
Places are in the game's own metres: x to the figure's left, y up, z forward. Runs inside Blender.
"""
import math
import os
from types import SimpleNamespace

import bpy
import numpy as np

from kit import DRAFT, say

TAU = math.tau
SIZE = int(os.environ.get('PAGE', 1024 if DRAFT else 2048))
# Painted dots for every one asked for below.
SHARP = 1.72 * SIZE / 1536
PAD = 3
# The skeleton. The game drives it by name (src/entities/skeleton.ts), so names and joints must stay in step with it.
#
# Limbs run clav > uArm > fArm > hand and thigh > shin > foot > toe. Beside each joint sits a helper that turns half as
# far as the joint does (roll at the shoulder, elb, knee; twist halfway down the forearm), so that cloth and skin bend in
# two easy steps instead of one sharp one. Fingers are modelled closed round a hilt and open from there.
# The robe hangs from the hips on eight chains of three bones, sk<way><row>: way 0 is the front, 2 the left side, 4 the back.
RING = 8
FALLS = (.985, .70, .42)
GIRTH = ((.150, .116), (.200, .168), (.236, .206))
# How far to the side the outer strands of long hair lie, from the crown down.
STRAND = (.070, .085, .080)


def _bones(leg=.09, girth=GIRTH):
    out = [('hips', None, (0, .95, 0)), ('spine', 'hips', (0, 1.07, 0)), ('chest', 'spine', (0, 1.25, 0)),
           ('neck', 'chest', (0, 1.455, -.014)), ('head', 'neck', (0, 1.50, 0)),
           ('hair1', 'head', (0, 1.62, -.10)), ('hair2', 'hair1', (0, 1.36, -.16)), ('hair3', 'hair2', (0, 1.12, -.18))]
    # Two more strands beside the middle one, so that long hair parts and closes again.
    for s, q in (('L', 1), ('R', -1)):
        out += [(f'hair{s}1', 'head', (q * STRAND[0], 1.62, -.088)), (f'hair{s}2', f'hair{s}1', (q * STRAND[1], 1.36, -.148)), (f'hair{s}3', f'hair{s}2', (q * STRAND[2], 1.12, -.168))]
    for s, q in (('L', 1), ('R', -1)):
        out += [('clav' + s, 'chest', (q * .025, 1.425, -.010)), ('uArm' + s, 'clav' + s, (q * .172, 1.42, 0)), ('roll' + s, 'clav' + s, (q * .172, 1.42, 0)),
                # A cape goes where the arm points, half the way and then all of it, but does not turn over with it.
                ('half' + s, 'clav' + s, (q * .172, 1.42, 0)), ('cape' + s, 'clav' + s, (q * .172, 1.42, 0)),
                ('fArm' + s, 'uArm' + s, (q * .172, 1.15, 0)), ('elb' + s, 'uArm' + s, (q * .172, 1.15, 0)),
                ('hand' + s, 'fArm' + s, (q * .172, .90, 0)), ('twist' + s, 'fArm' + s, (q * .172, 1.02, 0)), ('sleeve' + s, 'fArm' + s, (q * .174, 1.02, -.01)),
                ('fing' + s, 'hand' + s, (q * .177, .830, .003)), ('tips' + s, 'fing' + s, (q * .163, .800, .003)), ('ends' + s, 'tips' + s, (q * .131, .802, .003)), ('thumb' + s, 'hand' + s, (q * .167, .870, .036))]
    for s, q in (('L', 1), ('R', -1)):
        out += [('thigh' + s, 'hips', (q * leg, .91, 0)), ('shin' + s, 'thigh' + s, (q * leg, .48, 0)), ('knee' + s, 'thigh' + s, (q * leg, .48, 0)),
                ('foot' + s, 'shin' + s, (q * leg, .07, 0)), ('toe' + s, 'foot' + s, (q * (leg + .002), .022, .112))]
    for d in range(RING):
        a = d * TAU / RING
        for n, (y, (rx, rz)) in enumerate(zip(FALLS, girth), 1):
            out.append((f'sk{d}{n}', f'sk{d}{n - 1}' if n > 1 else 'hips', (rx * math.sin(a), y, rz * math.cos(a))))
    return out


BONES = _bones()
# The way the blade points when it is sheathed on the back, from over the right shoulder down to the left hip.
SLUNG = np.array([math.sin(.62), -math.cos(.62), .06]) / math.sqrt(1.0036)
# The hilt lies here in the closed hand, this thick, and leans across the palm (.3 rad once the legs are stretched): the game puts the sword there.
HILT = (.1445, .820, .0160)
LEAN = math.tan(.3) / 1.065


# Numbers ----------------------------------------------------------------------
def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def arr(x, y, z):
    return np.stack(np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float), np.asarray(z, float)), -1)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def drawn_in(x, y):
    """How far narrow shoulders bring a place towards the middle, from the hands up to the collarbones."""
    return BUILD.shoulders * smooth(.04, .15, x) * smooth(.55, .74, y) * smooth(1.53, 1.46, y)


def tall(p):
    """Longer legs than the pieces are cut for: everything below the waist is stretched, the rest rides up. Here the whole body gets its size and the breadth of its shoulders."""
    x, y = p[..., 0], p[..., 1]
    if BUILD.shoulders:
        x = x - np.sign(x) * drawn_in(np.abs(x), y)
    return arr(x, np.where(y < .95, y * 1.065, y + .95 * .065), p[..., 2]) * BUILD.whole


def short(p):
    """Undoes `tall`."""
    p = p / BUILD.whole
    x, y = p[..., 0], p[..., 1]
    y = np.where(y < .95 * 1.065, y / 1.065, y - .95 * .065)
    if BUILD.shoulders:
        out = np.abs(x)
        for _ in range(12):
            out = np.abs(x) + drawn_in(out, y)
        x = np.sign(x) * out
    return arr(x, y, p[..., 2])


def firm(p, o):
    """The same for something straight and hard, which must not bend with the shoulders: it goes all of a piece where its end `o` goes."""
    return (p - np.asarray(o, float)) * BUILD.whole + tall(np.asarray(o, float))


def curve(pts):
    """A smooth line through points of any width, asked for by 0..1."""
    p = np.asarray(pts, float)
    n = len(p) - 1

    def at(t):
        t = np.clip(np.asarray(t, float), 0, 1) * n
        i = np.minimum(t.astype(int), n - 1)
        f = (t - i)[..., None]
        a, b, c, d = p[np.maximum(i - 1, 0)], p[i], p[i + 1], p[np.minimum(i + 2, n)]
        return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3)
    return at


def table(rows):
    """Smooth lookup: rows of (key, value, ...) with rising keys."""
    r = np.asarray(rows, float)
    k = r[:, 0]
    val = r[:, 1:]
    slope = np.gradient(val, k, axis=0)

    def at(x):
        x = np.clip(np.asarray(x, float), k[0], k[-1])
        i = np.clip(np.searchsorted(k, x, 'right') - 1, 0, len(k) - 2)
        h = (k[i + 1] - k[i])[..., None]
        f = (x - k[i])[..., None] / h
        out = (2 * f ** 3 - 3 * f ** 2 + 1) * val[i] + (f ** 3 - 2 * f ** 2 + f) * h * slope[i] + (3 * f ** 2 - 2 * f ** 3) * val[i + 1] + (f ** 3 - f ** 2) * h * slope[i + 1]
        return out[..., 0] if out.shape[-1] == 1 else out
    return at


class Measure:
    """A table that a look may cut anew for a build of its own."""
    def __init__(self, rows):
        self.set(rows)

    def set(self, rows):
        self.at = table(rows)

    def __call__(self, x):
        return self.at(x)


def noise(x, y, seed=0):
    """Soft blotches, one a unit."""
    x, y = np.asarray(x, float) + seed * 17.3, np.asarray(y, float) + seed * 7.7
    i, j = np.floor(x), np.floor(y)
    f, g = x - i, y - j
    f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g)
    h = lambda a, b: np.mod(np.sin(a * 127.1 + b * 311.7) * 43758.5453, 1)
    return (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - g) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * g


def around(f, a):
    """Makes a rule of the angle meet itself at the back."""
    w = smooth(math.pi - .8, math.pi, a)
    return f(a) * (1 - w) + f(a - TAU) * w


def drape(x, y, seed=0):
    """Hanging folds of silk: long rounded crests that wander and fade. About -.4 in the valleys to .6 on a crest; x counts folds."""
    x = x + .55 * (noise(x * .5, y * 2.6, seed + 11) - .5) * 2
    a = .5 - .5 * np.cos(TAU * noise(x, y * .8, seed))
    b = .5 - .5 * np.cos(TAU * noise(x * 2.1 + 5, y * 1.2 + .3 * x, seed + 3))
    return .86 * a ** 1.2 + .14 * b - .42


# Colour -----------------------------------------------------------------------
def rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]) if isinstance(h, str) else np.asarray(h, float)


def mix(a, b, t):
    return rgb(a) + (rgb(b) - rgb(a)) * np.clip(np.asarray(t, float), 0, 1)[..., None]


def line(d, w, soft=.0012):
    """1 on a line of half-width w, fading at its rim. `d` is the distance from its middle, in metres."""
    return 1 - smooth(w - soft / 2, w + soft / 2, np.abs(d))


def scroll(x, y, step, r):
    """A row of curling clouds along x, one every `step`, each of radius r."""
    k = np.floor(x / step + .5)
    q = np.where(np.mod(k, 2) > .5, -1., 1.)
    X, Y = (x - k * step) * q, y
    rr = np.hypot(X, Y) / r
    th = np.arctan2(Y, X) / TAU
    s = np.abs(np.mod(rr * 1.9 - th, 1) - .5) * 2
    curl = smooth(.50, .74, s) * (1 - smooth(.88, 1.02, rr)) * smooth(.05, .2, rr)
    tail = line(Y + r * .72 - .35 * r * np.cos(X / step * TAU), r * .13) * smooth(r * .8, r * 1.1, np.abs(X))
    return np.maximum(curl, tail)


# Sheets -----------------------------------------------------------------------
PARTS = []
ISLES = {}
# People seen in a crowd make do with this share of the squares along each side of a sheet.
THRIFT = SimpleNamespace(k=1.)
# What a sheet is made of, which the game's light wants to know: 0 for leather, wool and wood. `cloth` is what robes are.
MATTE, HAIR, METAL, GEM, SILK, SKIN = range(6)
STUFF = SimpleNamespace(cloth=SILK)
MADE = ((SKIN, ('skull', 'ear', 'palm', 'finger', 'thumb')), (HAIR, ('hair-', 'cap', 'bun', 'plait')), (GEM, ('gem', 'jade', 'stone', 'drop', 'charm', 'bead', 'eye')), (METAL, ('crown', 'pin', 'ring', 'buckle', 'clasp', 'link', 'moon', 'spire', 'comb', 'guard', 'lame')),
        (None, ('robe', 'gown', 'skirt', 'under', 'sleeve', 'mantle', 'collar', 'lapel', 'nape', 'sash', 'tails', 'ribbon', 'cord', 'band', 'bow', 'silk', 'linen', 'panel', 'puff', 'petal', 'knot', 'neckband')))


def stuff(name, paint):
    """What a sheet is made of: the paint may say so, or else its name does."""
    if hasattr(paint, 'made'):
        return paint.made
    if name == 'neck':
        return SKIN
    return next((STUFF.cloth if k is None else k for k, names in MADE if name.startswith(names) and name != 'hairline'), MATTE)


def grid(name, fn, nu, nv, px, paint, weigh, out='ring', fine=3, ink=True, light=1.0, ao=1.0, puff=None):
    """One sheet of nu by nv squares. Sheets with the same name share one painted patch.

    `out` says which side shows: away from its own middle ('ring'), from the body ('axis'), or the inner side ('in', 'inring').
    `ink` gives it an outline. `light` is how strongly folds are painted in, and `ao` how dark its hollows get.
    `puff` is (middle, share): how far its shading follows a plain ball round that place, which keeps faces clean.
    """
    if THRIFT.k < 1 and name != 'skull':
        nu, nv = (max(min(n, 3), round(n * THRIFT.k)) for n in (nu, nv))
    u, v = np.meshgrid(np.linspace(0, 1, 25), np.linspace(.02, .98, 25))
    p, n = fn(u, v), normals(fn, u, v, 1e-3, 1e-3)
    mid = p.mean(1, keepdims=True) if out in ('ring', 'inring') else p * (0, 1, 0)
    side = np.sign((n * (p - mid)).sum()) * (-1 if out in ('in', 'inring') else 1)
    if name not in ISLES:
        ISLES[name] = SimpleNamespace(px=tuple(int(q * SHARP) for q in px), paint=paint, fn=fn, light=light, ao=ao, first=len(PARTS), side=side, made=stuff(name, paint))
    PARTS.append(SimpleNamespace(name=name, fn=fn, nu=nu, nv=nv, weigh=weigh, side=side, fine=fine, ink=ink, puff=puff))


def normals(fn, u, v, du, dv):
    v0, v1 = np.clip(v - dv, 0, 1), np.clip(v + dv, 0, 1)
    n = np.cross(fn(u + du, v) - fn(u - du, v), fn(u, v1) - fn(u, v0))
    flat = np.linalg.norm(n, axis=-1) < 1e-10
    if flat.any():
        # At the tip of a closed piece the sheet has no width: look a little way in.
        w = np.where(v < .5, v + .04, v - .04)
        m = np.cross(fn(u + du, w) - fn(u - du, w), fn(u, w + .01) - fn(u, w - .01))
        n = np.where(flat[..., None], m, n)
    return unit(n)


def tube(name, pts, rad, nu, nv, px, paint, weigh, side=(1, 0, 0), mirror=1, bumps=None, **k):
    """A sheet rolled along a line. `rad` is (across, through) at each point; `side` is the direction called across."""
    c, r = curve(pts), curve([q if hasattr(q, '__len__') else (q, q) for q in rad])
    s0 = np.asarray(side, float)

    def fn(u, v):
        d = unit(c(np.minimum(v + .01, 1)) - c(np.maximum(v - .01, 0)))
        s = unit(s0 - d * (d @ s0)[..., None])
        o = np.cross(d, s)
        a = u * TAU
        w = np.maximum(r(v), 1e-5)
        if bumps is not None:
            w = w * (1 + bumps(u, v))[..., None]
        p = c(v) + s * (np.cos(a) * w[..., 0])[..., None] + o * (np.sin(a) * w[..., 1])[..., None]
        return p * (mirror, 1, 1)
    grid(name, fn, nu, nv, px, paint, weigh, **k)


def ball(name, c, r, nu, nv, px, paint, weigh, turn=0., **k):
    """An egg. `turn` leans it sideways."""
    c, r = np.asarray(c, float), np.asarray(r if hasattr(r, '__len__') else (r, r, r), float)
    cs, sn = math.cos(turn), math.sin(turn)

    def fn(u, v):
        a, t = u * TAU, np.clip(v, 0, 1) * math.pi
        p = arr(np.sin(t) * np.sin(a), -np.cos(t), np.sin(t) * np.cos(a)) * r
        return arr(p[..., 0] * cs - p[..., 1] * sn, p[..., 0] * sn + p[..., 1] * cs, p[..., 2]) + c
    grid(name, fn, nu, nv, px, paint, weigh, **k)


# Weights ----------------------------------------------------------------------
def on(*names):
    return lambda p: {n: np.full(p.shape[:-1], 1 / len(names)) for n in names}


def halves(t):
    """Splits a slide from one bone to the next into two steps, with the half-turned helper between them."""
    a, b = np.clip(t * 2, 0, 1), np.clip(t * 2 - 1, 0, 1)
    return 1 - a, a - b, b


def whole(rule, x, y, z):
    """Something hard, moved all of a piece by whatever moves this one place."""
    return lambda p: rule(np.broadcast_to(np.array([float(x), float(y), float(z)]), p.shape))


def w_torso(p):
    """The trunk. Its upper corners ride on the collarbones, and the throat on the neck."""
    y, x = p[..., 1], np.abs(p[..., 0])
    a, b = smooth(.98, 1.12, y), smooth(1.12, 1.30, y)
    n = smooth(1.462, 1.515, y) * smooth(.105, .070, x)
    c = smooth(.030, .140, x) * smooth(1.21, 1.40, y)
    left = p[..., 0] > 0
    chest = a * b * (1 - n)
    return {'hips': 1 - a, 'spine': a * (1 - b), 'chest': chest * (1 - c), 'neck': a * b * n, 'clavL': chest * c * left, 'clavR': chest * c * ~left}


def w_neck(p):
    y = p[..., 1]
    a, b = smooth(1.445, 1.495, y), smooth(1.495, 1.555, y)
    return {'chest': 1 - a, 'neck': a * (1 - b), 'head': b}


def armward(p):
    """How far out along the shoulder a place lies: 0 on the trunk, 1 where only the upper arm moves it."""
    return smooth(0, .165, 1.472 - p[..., 1] + .35 * (np.abs(p[..., 0]) - .10))


def w_arm(p):
    """From the trunk over the shoulder and down to the wrist."""
    y = p[..., 1]
    base, roll, arm = halves(armward(p))
    up, elb, low = halves(smooth(1.222, 1.084, y))
    t = smooth(1.085, .945, y)
    left = p[..., 0] > 0
    out = {k: v * base for k, v in w_torso(p).items()}
    for s, m in (('L', left), ('R', ~left)):
        out['roll' + s] = roll * m
        for n, k in (('uArm', up), ('elb', elb), ('fArm', low * (1 - t)), ('twist', low * t)):
            out[n + s] = arm * k * m
    return out


def w_sleeve(p):
    """An arm whose hanging pocket swings on a bone of its own, so that it falls whichever way the arm points."""
    out = w_arm(p)
    k = smooth(1.15, .96, p[..., 1]) * smooth(.060, -.095, p[..., 2])
    for s in 'LR':
        held = out['fArm' + s] + out['twist' + s]
        out['sleeve' + s] = held * k
        # Wide sleeves do not turn with the wrist.
        out['fArm' + s], out['twist' + s] = held * (1 - k), held * 0
    return out


def w_cuff(p):
    """Something bound round the forearm: it turns with the wrist as skin does."""
    t = smooth(1.085, .945, p[..., 1])
    left = p[..., 0] > 0
    return {'fArmL': (1 - t) * left, 'twistL': t * left, 'fArmR': (1 - t) * ~left, 'twistR': t * ~left}


def w_palm(p):
    t = smooth(.935, .885, p[..., 1])
    left = p[..., 0] > 0
    return {'twistL': (1 - t) * left, 'handL': t * left, 'twistR': (1 - t) * ~left, 'handR': t * ~left}


def w_finger(p):
    """Three joints a finger, as in life. Measured by the way round the hilt."""
    x, left = np.abs(p[..., 0]), p[..., 0] > 0
    way = np.arctan2(HILT[1] - LEAN * p[..., 2] - p[..., 1], x - HILT[0]) / TAU
    way = np.where(way < -.3, way + 1, way)
    root, tip, end = 1 - smooth(-.11, .03, way), smooth(.055, .180, way), smooth(.300, .420, way)
    out = {}
    for s, m in (('L', left), ('R', ~left)):
        out['hand' + s], out['fing' + s] = root * m, (1 - root) * (1 - tip) * m
        out['tips' + s], out['ends' + s] = (1 - root) * tip * (1 - end) * m, (1 - root) * tip * end * m
    return out


def w_thumb(p):
    k = smooth(.174, .152, np.abs(p[..., 0]))
    left = p[..., 0] > 0
    return {'handL': (1 - k) * left, 'thumbL': k * left, 'handR': (1 - k) * ~left, 'thumbR': k * ~left}


def w_leg(p):
    y = p[..., 1]
    h, a = smooth(.95, .84, y), smooth(.135, .055, y)
    thigh, knee, shin = halves(smooth(.575, .385, y))
    left = p[..., 0] > 0
    out = {'hips': 1 - h}
    for s, m in (('L', left), ('R', ~left)):
        for n, k in (('thigh', h * thigh), ('knee', knee), ('shin', shin * (1 - a)), ('foot', shin * a)):
            out[n + s] = k * m
    return out


def w_foot(p):
    t = smooth(.082, .140, p[..., 2])
    left = p[..., 0] > 0
    return {'footL': (1 - t) * left, 'toeL': t * left, 'footR': (1 - t) * ~left, 'toeR': t * ~left}


def w_skirt(p):
    """Hangs between the two nearest chains, and slides from bone to bone down them."""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    f = FLARE(y)
    t = np.mod(np.arctan2(x / f[..., 0], z / f[..., 1]) / TAU, 1) * RING
    i = np.floor(t).astype(int) % RING
    k = t - np.floor(t)
    top, two, three = smooth(1.03, .90, y), smooth(.83, .57, y), smooth(.55, .29, y)
    rows = (top * (1 - two), two * (1 - three), three)
    out = {'hips': 1 - top}
    for d in range(RING):
        g = np.where(i == d, 1 - k, 0) + np.where((i + 1) % RING == d, k, 0)
        for n, r in enumerate(rows, 1):
            out[f'sk{d}{n}'] = g * r
    return out


def w_gown(p):
    """A skirt worn high: above the hips it moves with the trunk."""
    out, held = w_skirt(p), w_torso(p)
    hips = out.pop('hips')
    for n, w in held.items():
        out[n] = out.get(n, 0) + hips * w
    return out


def w_hair(p):
    y = p[..., 1]
    a, b, c = smooth(1.64, 1.46, y), smooth(1.48, 1.25, y), smooth(1.25, 1.02, y)
    # Shared between the three strands by how far to the side it lies.
    k = np.clip(np.abs(p[..., 0]) / np.interp(y, (1.12, 1.36, 1.62), STRAND[::-1]), 0, 1)
    left = p[..., 0] > 0
    out = {'head': 1 - a}
    for s, m in (('', 1 - k), ('L', k * left), ('R', k * ~left)):
        out[f'hair{s}1'], out[f'hair{s}2'], out[f'hair{s}3'] = a * (1 - b) * m, b * (1 - c) * m, c * m
    return out


def w_lock(p):
    """Long locks in front: they leave with the head and rest on the chest."""
    a = smooth(1.52, 1.28, p[..., 1]) * .8
    return {'head': 1 - a, 'chest': a}


def w_mantle(p, hold=(.68, .54), rim=(.066, .160)):
    """A cape over the shoulders: beside the arm it goes where the arm does, before and behind it stays with the chest.

    `hold` is how firmly the chest keeps its front and its back, between the two distances `rim` before and behind the arm.
    """
    x, left = np.abs(p[..., 0]), p[..., 0] > 0
    # Hem before and behind the arm lies far from it, and would fly up like a wing if it turned all the way.
    t = np.clip((np.abs(p[..., 2]) - rim[0]) / (rim[1] - rim[0]), 0, 1) ** 1.1
    gate = smooth(.075, .200, x) * (1 - t) + smooth(.0, .245, x) * t
    base, roll, arm = halves(armward(p) * gate * (1 - np.where(p[..., 2] > 0, *hold) * t))
    out = {k: v * base for k, v in w_torso(p).items()}
    for s, m in (('L', left), ('R', ~left)):
        out['half' + s], out['cape' + s] = roll * m, arm * m
    return out


# The body ---------------------------------------------------------------------
HY = 1.64
# The build of a face, set once for each look: breadth of the jaw's corner, breadth of the chin, length of the lower face
# in centimetres, cheekbones, hollows beneath them, ridge of the brow, size of the nose, fullness of the lips, how straight
# the cheek runs to the chin, how far the chin comes forward in centimetres, and the breadth of the whole.
# Then the body, which `woman` sets: how far the bust stands out and how far the shoulders are drawn in, in metres; thickness of the neck
# and of its long muscles, of the limbs and of the hands; how far the legs stand from the middle; and the size of the whole person.
# `short` is the share by which everything below the eyes is drawn up, and `ear` the size of the ears.
BUILD = SimpleNamespace(jaw=0., chin=0., long=0., cheek=0., hollow=0., brow=0., nose=1., lips=1., taper=0., fore=0., wide=1.,
                        bust=0., shoulders=0., neck=1., cord=1., limb=1., hand=1., leg=.090, whole=1., short=0., ear=1.)


def face(**k):
    vars(BUILD).update(k)


def woman(bust=.024, shoulders=.022, whole=.94):
    """The build of a woman: narrow shoulders, a high slim waist, a slender neck and fine hands, a soft round hairline, and a gown that falls closer than a man's robe.

    Call it before anything is cut.
    """
    vars(BUILD).update(bust=bust, shoulders=shoulders, whole=whole, neck=.84, cord=.35, limb=.80, hand=.86, leg=.078, short=.13, ear=.76)
    TORSO.set([(.86, .172, .112, 0), (.95, .160, .107, 0), (1.05, .115, .080, .002), (1.10, .110, .078, .003), (1.17, .122, .084, .004), (1.27, .143, .090, .003), (1.36, .158, .092, -.002), (1.425, .150, .080, -.008), (1.468, .097, .060, -.012), (1.50, .0445, .0415, -.012), (1.535, .037, .036, -.010)])
    FLARE.set([(.03, .262, .246), (.14, .246, .230), (.32, .222, .204), (.52, .197, .177), (.74, .184, .148), (.90, .164, .125), (1.00, .134, .101), (1.07, .118, .088), (1.13, .115, .084), (1.18, .124, .088)])
    LINE.set([(0, .497), (.05, .497), (.14, .499), (.26, .501), (.40, .494), (.58, .462), (.82, .340), (1.02, .115), (1.17, -.04), (1.30, -.13), (1.41, -.06), (1.50, .08), (1.60, .20), (1.74, .10), (1.88, -.25), (2.06, -.55), (2.50, -.70), (3.15, -.74)])
    BONES[:] = _bones(.078, ((.139, .105), (.190, .153), (.209, .190)))


def spline(rows, flat=False):
    """Like `table`, but its bends run on without a break too: on skin the paint would show one as a fine line. `flat` ends level."""
    r = np.asarray(rows, float)
    k, val, n = r[:, 0], r[:, 1:], len(r)
    h = np.diff(k)
    d = np.diff(val, axis=0) / h[:, None]
    m, b = np.zeros((n, n)), np.zeros(val.shape)
    for i in range(1, n - 1):
        m[i, i - 1:i + 2] = h[i], 2 * (h[i - 1] + h[i]), h[i - 1]
        b[i] = 3 * (h[i] * d[i - 1] + h[i - 1] * d[i])
    m[0, :2], m[-1, -2:] = ((1, 0), (0, 1)) if flat else ((2, 1), (1, 2))
    if not flat:
        b[0], b[-1] = 3 * d[0], 3 * d[-1]
    slope = np.linalg.solve(m, b)

    def at(x):
        x = np.clip(np.asarray(x, float), k[0], k[-1])
        i = np.clip(np.searchsorted(k, x, 'right') - 1, 0, n - 2)
        w = h[i][..., None]
        f = (x - k[i])[..., None] / w
        return (2 * f ** 3 - 3 * f ** 2 + 1) * val[i] + (f ** 3 - 2 * f ** 2 + f) * w * slope[i] + (3 * f ** 2 - 2 * f ** 3) * val[i + 1] + (f ** 3 - f ** 2) * w * slope[i + 1]
    return at


# Rings round the head from the throat to the brow, by the way up in degrees: height in front, at the side and at the back;
# half the breadth; how far forward its widest place, its front and its back lie; and how far it is drawn in between ear and
# chin. The ring at 36 is the edge of the jaw, below it the head closes over the neck.
RINGS = spline([(0, -.098, -.098, -.098, .000, .008, .008, .008, .00), (18, -.1125, -.0900, -.087, .029, .005, .050, -.034, .30),
                (36, -.1178, -.0755, -.074, .0500, .002, .0800, -.058, .35), (48, -.1035, -.0620, -.063, .0565, .000, .0886, -.071, .18),
                (60, -.0775, -.0460, -.048, .0612, -.002, .0902, -.082, .03), (72, -.0480, -.0290, -.031, .0650, -.004, .0916, -.091, .02),
                (82, -.0220, -.0145, -.016, .0672, -.006, .0902, -.097, 0), (90, 0, 0, 0, .0688, -.006, .0912, -.0995, 0),
                (102, .0264, .0264, .0264, .0712, -.005, .0935, -.0985, 0), (115, .0537, .0537, .0537, .0692, -.002, .0905, -.0906, 0), (130, .0816, .0816, .0816, .0594, 0, .0775, -.0766, 0)])
# The nose from its base to its root: how far it stands out, and half its breadth.
NOSE = spline([(-.0585, 0, .0112), (-.0540, .0014, .0110), (-.0508, .0056, .0106), (-.0478, .0108, .0098), (-.0448, .0146, .0086), (-.0410, .0160, .0072), (-.0300, .0128, .0055), (-.0150, .0070, .0053), (-.0030, .0026, .0075), (.0120, 0, .0110)], True)


def head(a, t):
    """The skull and face. `a` is the way round from the nose, `t` runs from under the chin to the crown."""
    B = BUILD
    st, sn, cs = np.sin(t), np.sin(a), np.cos(a)
    sx, sy, sz = st * sn, -np.cos(t), st * cs
    # The crown and the back, which the hair is fitted to.
    old = arr(sx * .0750 * B.wide, sy * .127, np.where(sz > 0, .094 * (1 - (1 - np.clip(sz, 0, 1)) ** 1.38), sz * .100))
    r = RINGS(np.clip(np.degrees(t), 0, 130))
    yf, ys, yb, w, zc, zf, zb, q = (r[..., i] for i in range(8))
    low = smooth(-.02, -.11, yf)
    yf = yf - .010 * B.long * low
    y = ys + (yf - yb) / 2 * cs + ((yf + yb) / 2 - ys) * cs ** 2
    deep = np.degrees(np.abs(np.arctan2(sn, cs)))
    n = 2.0 + .65 * smooth(-.080, -.015, y) * smooth(-.15, .55, cs)
    k = (np.abs(sn) ** n + np.abs(cs) ** n) ** (-1 / n)
    x = sn * k * w * B.wide * (1 - (q + (.10 * B.taper - .10 * B.chin) * low) * np.exp(-((deep - 12) / 40) ** 2))
    z = np.where(cs > 0, zc + (zf - zc) * cs * k, zc - (zb - zc) * cs * k)
    # The corner of a man's jaw, below the ear.
    x = x * (1 + .055 * (B.jaw - .4) * smooth(-.035, -.07, y) + .050 * B.jaw * np.exp(-((deep - 86) / 26) ** 2 - ((y + .071) / .016) ** 2))
    m = smooth(.05, .40, cs) * smooth(18, 36, np.degrees(t))
    g = lambda x0, y0, wx, wy: np.exp(-((np.abs(x) - x0) / wx) ** 2 - ((y - y0) / wy) ** 2)
    # Cheekbones, high and soft, with a hollow below; the brow above a shallow socket.
    out = (.0022 + .0020 * B.cheek) * g(.053, -.029, .018, .015) - (.0012 + .0024 * B.hollow) * g(.045, -.065, .023, .022) + (.0010 + .0014 * B.brow) * g(.049, .016, .020, .010) - .0010 * g(.060, -.004, .013, .012) - .0008 * g(.028, -.0890 - .008 * B.long, .014, .010)
    nose = NOSE(y)
    # Its sides run out softly into the cheeks; the tip is a small ball between two little wings.
    side = np.abs(x) / nose[..., 1]
    ridge = .76 * np.exp(-side ** 2) + .24 * np.exp(-(side / 2.3) ** 2)
    # Lips: both fullest near the middle, the upper one parted by a shallow dent.
    lip = B.lips * np.exp(-np.abs(x / .0185) ** 2.8)
    z = z + m * (out - .0040 * g(.034, -.008, .020, .013) + B.nose * (nose[..., 0] * ridge + .0022 * g(0, -.0428, .0062, .0055) + .0032 * g(.0105, -.0475, .0044, .0046))
                 + lip * (.0026 * np.exp(-((y + .0685) / .0044) ** 2) * (1 - .20 * np.exp(-(x / .0032) ** 2)) + .0032 * np.exp(-((y + .0795) / .0056) ** 2) - .0012 * np.exp(-((y + .0735) / .0024) ** 2))
                 + (.0034 + .0012 * B.chin + .010 * B.fore) * g(0, -.106 - .010 * B.long, .015 + .004 * B.chin, .011) - .0008 * g(0, -.0910, .020, .007))
    x = x + np.sign(x) * m * out * 1.1
    new = arr(x, y, z)
    p = new + (old - new) * smooth(98, 126, np.degrees(t))[..., None]
    if B.short:
        # A shorter lower face: it begins just under the middle of the eyes.
        d = np.maximum(-.012 - p[..., 1], 0)
        p = arr(p[..., 0], p[..., 1] + B.short * d * d / (d + .012), p[..., 2])
    return p + (0, HY, 0)


def spread(density, end):
    """Steps from 0 to `end`, closer together where `density` is high."""
    x = np.linspace(0, end, 12001)
    d = np.cumsum(density(x))
    d = (d - d[0]) / (d[-1] - d[0])
    return lambda w: np.interp(w, d, x)


# Squares of the head, across and up: most of them go to the nose, the lips and the line of the jaw.
SKULL = (48, 44)
_round = spread(lambda a: 1 + 3.4 * np.exp(-(a / .20) ** 2) + 2.0 * np.exp(-(a / 1.0) ** 4), math.pi)
_up = spread(lambda t: .40 + .75 * np.exp(-((np.degrees(t) - 62) / 36) ** 4) + 1.5 * np.exp(-((np.degrees(t) - 71.5) / 3.5) ** 2) + 1.5 * np.exp(-((np.degrees(t) - 61.5) / 4) ** 2) + .4 * np.exp(-((np.degrees(t) - 40) / 9) ** 2), math.pi)


def front_loaded(u):
    """More squares where the face is."""
    w = np.abs(u - .5)
    return np.sign(u - .5) * np.where(w > .5, TAU - _round(np.clip(2 - 2 * w, 0, 1)), _round(np.clip(2 * w, 0, 1)))


def skin_sheet(u, v):
    return head(front_loaded(u), _up(np.clip(v, 0, 1)))


# Shading follows a plain ball this far, which keeps faces clean. Its middle lies low and far back, so that the lower face
# looks ahead and not down at the grass, whose green light would tint it.
PUFF = ((0, 1.600, -.045), .66)


def scalp(skin, shade, dark):
    """Skin, darker under the jaw, with the first fine hairs drawn on where the hair begins."""
    def fn(c):
        k = mix(skin, shade, smooth(1.550, 1.525, c.P[..., 1]) * smooth(-.35, -.90, c.N[..., 1]) * .65)
        if dark is None:
            return k
        a = np.arctan2(c.P[..., 0], c.P[..., 2] + .012)
        gap = LINE(np.abs(a)) - (c.P[..., 1] - HY) / .127
        return mix(k, dark, .9 * smooth(.13, .0, gap + .11 * (noise(a * 46, gap * 2, 8) - .35)))
    return fn


def body_skin(skin, shade, dark=None):
    # Darker under the jaw, where the light does not reach.
    grid('skull', skin_sheet, *SKULL, (220, 170), scalp(skin, shade, dark), on('head'), fine=2, light=.22, ao=.30, puff=PUFF)
    tube('neck', [(0, 1.44, -.012), (0, 1.47, -.013), (0, 1.50, -.0145), (0, 1.53, -.0115), (0, 1.56, -.004)], [(a * BUILD.neck, b * BUILD.neck) for a, b in ((.062, .052), (.0475, .0435), (.0402, .0372), (.0384, .0362), (.0392, .0400))], 20, 6, (96, 56), neck_paint(skin, shade), w_neck, bumps=throat, ink=False, light=.3, ao=.30)
    for q in (1, -1):
        grid('ear', lambda u, v, q=q: ear(u, v, q), 20, 7, (150, 90), ear_paint(skin, shade), on('head'), light=0, ao=.35, puff=((q * .045, 1.625, -.030), .55))


def _cord(a, y):
    """1 on the muscle that runs from behind the ear to the pit of the throat. `a` is the way round from the front."""
    return np.exp(-((np.abs(a) - .30 - 1.35 * smooth(1.462, 1.560, y)) / .30) ** 2)


def throat(u, v):
    a, y = np.mod(u + .75, 1) * TAU - math.pi, 1.44 + .12 * v
    return .055 * BUILD.cord * _cord(a, y) - .05 * BUILD.cord * np.exp(-(a / .22) ** 2) * smooth(1.50, 1.46, y) + .035 * np.exp(-(a / .30) ** 2 - ((y - 1.522) / .010) ** 2)


def neck_paint(skin, shade):
    """The jaw throws a soft shade on the throat, and the hollow before the long muscle is a little deeper."""
    def fn(c):
        a, y = np.arctan2(c.P[..., 0], c.P[..., 2] + .012), c.P[..., 1]
        return mix(skin, shade, np.clip((.10 + .38 * smooth(1.25, .35, np.abs(a))) * smooth(1.490, 1.540, y) + .08 * np.exp(-((np.abs(a) + .42 - .30 - 1.35 * smooth(1.462, 1.560, y)) / .24) ** 2) * smooth(1.45, 1.47, y), 0, 1))
    return fn


EAR = spline([(0, 1.0, -.0080), (.16, 1.05, .0060), (.30, 1.0, .0120), (.42, .88, .0118), (.56, .70, .0078), (.76, .42, .0048), (1, .0, .0044)])


def ear(u, v, q):
    """From the skull up over the rim and down into one shallow hollow."""
    a = u * TAU
    s, c = np.sin(a), np.cos(a)
    k = EAR(v)
    # Seen from the side: full at the top, a small lobe below; c runs forward, s upward.
    r = (np.abs(s) ** 2.2 + np.abs(c) ** 2.2) ** (-1 / 2.2)
    s, c = s * r, c * r
    half = .0145 * (1 + .24 * s) * BUILD.ear
    z = c * half * k[..., 0] - .0035 * s * k[..., 0]
    y = s * .0275 * k[..., 0] * BUILD.ear
    # The front edge lies against the cheek and has no rim but a small lid over the opening; the back stands clear of the head.
    rim = np.where(c > .35, smooth(1.05, .35, c), 1.)
    lid = .0040 * np.exp(-((np.mod(a + math.pi, TAU) - math.pi + .10) / .60) ** 2 - ((v - .52) / .20) ** 2)
    # In the very middle there is only one height.
    out = smooth(0, .45, k[..., 0])
    up = (k[..., 1] * (.70 + (.70 * rim - .40) * out) + lid * out) * .62 * BUILD.ear * (1 - (.60 * smooth(.35, 1, -s) + .25 * smooth(.6, 1, s)) * out)
    lean = .0035 * smooth(.012, -.018, z)
    return arr(q * (.0675 * BUILD.wide + .08 * y + up + lean), 1.6315 + y, -.012 + z - .10 * y)


def ear_paint(skin, shade):
    def fn(c):
        # A little blood in the rim, one fold behind it that ends above the lobe, a pale ridge, and a dark hollow nearer the cheek.
        a, r = c.u * TAU, EAR(c.v)[..., 0]
        ahead, up = r * np.cos(a), r * np.sin(a)
        blot = lambda x, y, rx, ry, turn=0.: np.exp(-(((ahead - x) * math.cos(turn) + (up - y) * math.sin(turn)) / rx) ** 2 - (((up - y) * math.cos(turn) - (ahead - x) * math.sin(turn)) / ry) ** 2)
        # Behind the rim runs a groove, from over the opening round the back and down to the lobe.
        round_ = np.mod(a, TAU)
        groove = np.exp(-((r - .74 + .05 * np.sin(a)) / .070) ** 2) * smooth(.55, 1.0, round_) * smooth(4.15, 3.5, round_)
        # Inside it a fold that parts in two at the top, round the shell of the ear; the opening is deepest behind its small lid.
        shell = smooth(1.12, .55, np.hypot((ahead - .20) / .34, (up + .16) / .40))
        dark = np.clip(.62 * groove + .60 * shell + .40 * blot(.42, -.10, .13, .17) + .42 * blot(.14, .50, .22, .10, .35), 0, .95)
        pale = .55 * blot(-.24, .02, .10, .34) + .40 * blot(.02, .34, .20, .07, .5) + .45 * blot(.66, -.12, .09, .13) + .40 * np.exp(-((r - .92) / .06) ** 2) * smooth(.5, 1.2, round_)
        blood = .16 * smooth(.78, .96, r) + .16 * smooth(-.55, -.85, up)
        return mix(mix(mix(skin, '#e58f88', blood), rgb(shade) * (.86, .78, .79), dark), '#fff6f1', np.clip(pale, 0, 1) * .55 * (1 - dark))
    return fn


def face_sheet():
    """Only the front of the face, a hair above the skin: the game draws the eyes, brows and lips on it.

    It takes the very squares of the skin beneath, so the two can never part or cross.
    """
    u, v = np.linspace(0, 1, SKULL[0] + 1), np.linspace(0, 1, SKULL[1] + 1)
    u, v = u[np.abs(front_loaded(u)) < 1.27], v[(np.degrees(_up(v)) > 36) & (np.degrees(_up(v)) < 125)]
    nu, nv = len(u) - 1, len(v) - 1
    u, v = np.meshgrid(u, v)
    p = skin_sheet(u, v)
    n = normals(skin_sheet, u, v, .35 / SKULL[0], .35 / SKULL[1])
    n = n * np.sign((n * (p - PUFF[0])).sum())
    q = tall(p + n * .0008)
    # The page is painted for a face of full length: whatever is drawn up takes its paint along.
    keep, BUILD.short = BUILD.short, 0.
    flat = tall(skin_sheet(u, v)) / BUILD.whole
    BUILD.short = keep
    n = unit(n * (1 - PUFF[1]) + unit(p - np.asarray(PUFF[0])) * PUFF[1])
    # Painted from straight ahead: 0.18 m square, centred just under the eyes. Towards its sides the sheet slides off the
    # painted part, so that every soft shade fades out before the sheet ends.
    x = flat[..., 0] + (np.sign(flat[..., 0]) * .0899 - flat[..., 0]) * smooth(.98, 1.24, np.abs(front_loaded(u)))
    uv = np.stack([x / .18 + .5, (flat[..., 1] - HY - .95 * .065 + .02) / .18 + .5], -1)
    return q, n, uv, nu, nv




FINGERS = ((.0285, .0070, .95, 0., .0), (.0105, .0073, 1.05, .0015, .0), (-.0075, .0069, 1.0, .0010, .0008), (-.0240, .0060, .80, -.0025, .0035))


def hands(skin, shade, glove=None):
    """Slender hands closed round a hilt, the thumb over the first finger. `glove` covers all but the fingers."""
    hx, hy, hr = HILT
    thin, slim = BUILD.hand, (1 + BUILD.hand) / 2
    # Down the hand: height, middle, how far out its back stands, how far in its palm, middle and half of its width.
    form = curve([(.950, .1720, .0155, .0155, .0000, .0215), (.926, .1720, .0155, .0155, .0000, .0208), (.906, .1722, .0155, .0152, .0002, .0212), (.888, .1728, .0156, .0148, .0010, .0246), (.868, .1735, .0152, .0138, .0020, .0295), (.853, .1732, .0143, .0124, .0023, .0324), (.841, .1726, .0128, .0113, .0023, .0328), (.830, .1710, .0094, .0088, .0020, .0306), (.820, .1690, .0025, .0030, .0020, .0225)])

    def palm(u, v):
        """The seam runs down the inside; halfway round is the back of the hand, and a quarter is the thumb's side."""
        f = form(v)
        a = u * TAU
        c, s = -np.cos(a), np.sin(a)
        k = (np.abs(c) ** 2.2 + np.abs(s) ** 2.2) ** (-1 / 2.2)
        z = f[..., 4] + s * k * f[..., 5] * slim
        x = f[..., 1] + c * k * np.where(c > 0, f[..., 2], f[..., 3]) * thin
        for at, r, _, up, _ in FINGERS:
            x = x + .0021 * np.exp(-((z - at) / .0060) ** 2 - ((f[..., 0] - .846 - up) / .0085) ** 2) * np.clip(c * 1.5, 0, 1)
        return arr(x, f[..., 0], z)

    def back(c):
        p = palm(c.u, c.v)
        y, z, out = p[..., 1], p[..., 2], smooth(.30, .40, c.u) * smooth(.70, .60, c.u)
        t = np.clip((.905 - y) / .058, 0, 1)
        cord = sum(np.exp(-((z - .001 - (at - .001) * (.30 + .70 * t)) / (.0020 + .0012 * t)) ** 2) for at, *_ in FINGERS)
        dip = np.clip(1 - sum(np.exp(-((z - at) / .0048) ** 2) for at, *_ in FINGERS), 0, 1)
        k = .20 * out * (1 - np.clip(cord, 0, 1)) * smooth(0, .25, t) * smooth(1.25, .8, t) + .55 * out * dip * smooth(.858, .838, y)
        # The heel of the thumb, and the hollow of the palm.
        k = k + .28 * (1 - out) * smooth(.890, .850, y)
        return mix(skin, shade, np.clip(k, 0, .7)) if glove is None else mix(glove, '#0d1016', np.clip(k, 0, .6) * .8)

    def nail(k, c, u, v, wide, long):
        d = (np.abs((c.u - u) / wide) ** 2.6 + np.abs((c.v - v) / long) ** 2.6) ** (1 / 2.6)
        k = mix(k, shade, .55 * smooth(1.32, 1.08, d))
        return mix(mix(k, mix(skin, '#fff4ee', .6), smooth(1.06, .94, d)), '#fffaf6', .5 * smooth(1.0, .9, d) * smooth(.62, .74, (c.v - v) / long))

    def flesh(c, joints, u):
        """A finger: darker down its sides, a fine crease across each joint."""
        k = mix(skin, shade, .42 * np.abs(np.cos(c.u * TAU)) ** 5)
        top = np.exp(-((c.u - u) / .17) ** 2)
        for j in joints:
            k = mix(k, shade, .42 * np.maximum(line(c.v - j, .0045, .009), .6 * line(c.v - j - .030, .003, .009)) * (.35 + .65 * top) + .10 * np.exp(-((c.v - j) / .05) ** 2))
        return k

    def finger(c):
        k = nail(flesh(c, (.375, .645), .75), c, .75, .862, .125, .082)
        if glove is not None:
            k = mix(mix(k, shade, .5 * line(c.v - .262, .014, .02)), mix(glove, '#0d1016', .5 * line(c.v - .245, .008, .01)), smooth(.256, .246, c.v))
        return k

    def thumb(c):
        k = nail(flesh(c, (.565,), .25), c, .25, .845, .135, .090)
        return k if glove is None else mix(k, mix(glove, '#0d1016', .5 * line(c.v - .43, .010, .01)), smooth(.45, .44, c.v))

    def coil(way, reach, r, z):
        """Places round the hilt: way 0 is against the palm, a quarter turn is below it, a half on the far side."""
        a = way * TAU
        return hx + math.cos(a) * (hr + .0004 + reach + r), hy - LEAN * z - math.sin(a) * (hr + .0004 + reach + r)
    for q in (1, -1):
        grid('palm', lambda u, v, q=q: palm(u, v) * (q, 1, 1), 14, 9, (72, 72), back, w_palm, ink=False, ao=.25, light=.5)
        for z, r, l, up, loose in FINGERS:
            z, r = z * slim, r * thin
            pts = [(.1742, .859 + up, z * .97), (.1762, .846 + up, z), (.1734, .8295 + up * .6, z)]
            # The bones between the joints are straight; the bends gather where they meet.
            for way, reach in ((.068, .0), (.140, .0020), (.215, .0002), (.290, .0002), (.365, .0020), (.440, .0004), (.505, .0012), (.545, .0024), (.562, .0032)):
                far = max(0, way - .135)
                w = min(way, .135) + far * l
                a, b = coil(w, reach + loose * min(1, w * 3.2), r, z)
                pts.append((a, b, z * (1 - .30 * far) + .0010 * far / .4))
            tube('finger', pts, [r * k for k in (1.02, 1.12, 1.05, .99, 1.09, .97, .94, 1.01, .90, .80, .55, .08)], 8, 11, (40, 80), finger, w_finger, side=(0, 0, 1), mirror=q, ink=False, ao=.25, light=.5)
        r = .0088 * thin
        pts = [(.1712, .903, .009 * slim), (.1698, .885, .021 * slim), (.1668, .869, .0335 * slim)]
        pts += [(*coil(w, reach, r, z * slim), z * slim) for w, reach, z in ((-.165, .0004, .0430), (-.255, .0004, .0428), (-.335, .0012, .0410), (-.405, .0018, .0380), (-.460, .0042, .0345), (-.490, .0062, .0325), (-.503, .0070, .0318))]
        tube('thumb', pts, [k * thin for k in (.0118, .0126, .0110, .0091, .0089, .0096, .0089, .0077, .0052, .0007)], 8, 10, (40, 72), thumb, w_thumb, side=(0, 0, 1), mirror=q, ink=False, ao=.25, light=.5)


TORSO = Measure([(.86, .160, .118, 0), (.95, .152, .112, 0), (1.05, .122, .0935, .002), (1.15, .131, .100, .004), (1.27, .163, .114, .003), (1.36, .180, .114, -.002), (1.425, .168, .096, -.008), (1.468, .112, .074, -.012), (1.50, .058, .054, -.012), (1.535, .048, .048, -.010)])


def torso(a, y, off=0.):
    """A place on the trunk, seen from its middle at angle `a` from the front."""
    t = TORSO(y)
    s, c = np.sin(a), np.cos(a)
    k = (np.abs(s) ** 2.35 + np.abs(c) ** 2.35) ** (-1 / 2.35)
    x, z = s * k * (t[..., 0] + off), c * k * (t[..., 1] + off) + t[..., 2]
    if BUILD.bust:
        # Soft under cloth, which spans the hollow in the middle; full below and easing out above.
        b = lambda m, w: np.exp(-((x - m) / w) ** 2)
        z = z + BUILD.bust * (b(.060, .050) + b(-.060, .050) + .18 * b(0, .040)) * np.exp(-((y - 1.275) / np.where(np.asarray(y) > 1.275, .076, .050)) ** 2) * smooth(.02, .40, c)
    return arr(x, y, z)


def trunk(name, y0, y1, off, px, paint, folds=.0016, nu=36, nv=16, a0=-math.pi, a1=math.pi, **k):
    def fn(u, v):
        a, y = a0 + (a1 - a0) * u, y0 + (y1 - y0) * v
        # Cloth gathers at the belt and is drawn towards the arms.
        w = folds * 4.2 * (around(lambda b: drape(b * 3.6, y * 2.4 + np.abs(b) * .5, 21), a) * smooth(1.34, 1.06, y) + .3 * around(lambda b: drape(y * 11 - np.abs(b) * 1.8, b * .35, 22), a) * smooth(.45, 1.1, np.abs(a)) * smooth(1.16, 1.32, y) * smooth(1.47, 1.41, y))
        return torso(a, y, off + w)
    grid(name, fn, nu, nv, px, paint, w_torso, out='axis', **k)


def band(name, path, width, off, px, paint, n=16, across=2, weigh=w_torso, thick=.005, **k):
    """A strip lying on the trunk. `path` is rows of (angle, height); its rims sink into the cloth below. `off` may depend on the place."""
    c = curve(path)
    wd = curve([[w] for w in (width if hasattr(width, '__len__') else (width, width))])

    def fn(u, v):
        p = c(v)
        d = c(np.minimum(v + .02, 1)) - c(np.maximum(v - .02, 0))
        r = .14
        d = unit(np.stack([d[..., 0] * r, d[..., 1]], -1))
        s = (u * 2 - 1) * wd(v)[..., 0]
        a, y = p[..., 0] + d[..., 1] * s / r, p[..., 1] - d[..., 0] * s
        lift = (off(a, y) if callable(off) else off) + thick * (1 - np.abs(u * 2 - 1) ** 5)
        return torso(a, y, lift)
    grid(name, fn, across * 2, n, px, paint, weigh, out='axis', **k)


def belt(name, y0, y1, off, px, paint, nu=28, nv=5, weigh=None, bulge=.004, **k):
    """A closed band round the waist with rounded rims."""
    def fn(u, v):
        e = np.abs(v * 2 - 1)
        return torso((u - .5) * TAU, y0 + (y1 - y0) * (smooth(0, 1, v) + v) / 2, off + bulge * (1 - e ** 4) - .012 * smooth(.93, 1, e))
    grid(name, fn, nu, nv, px, paint, weigh or w_torso, out='axis', **k)


def scabbard(at, px, paint):
    """The sheath on the back. `at` is where the hilt of the sheathed sword lies: a bone there tells the game."""
    BONES.append(('sheath', 'chest', at))
    o, long = np.array(at, float), [(.156, .30), (.149, .92), (.150, 1.10), (.180, 1.12), (.188, 1.0), (.62, .95), (1.04, .87), (1.075, .97), (1.140, .92), (1.168, .55), (1.176, .02)]
    tube('scabbard', [o + SLUNG * d for d, _ in long], [(.0365 * k, .0158 * k) for _, k in long], 12, 20, px, paint, on('sheath'), side=np.cross(SLUNG, (0, 0, 1)))


def baldric(px, paint, wide=.0105, off=.0025):
    """The belt that carries the sheath: over the right shoulder, across the breast and round under the left arm, on whatever is worn there."""
    from mathutils.bvhtree import BVHTree
    at, tri, n, cape, over = [], [], 0, None, None
    for p in PARTS:
        if p.name in ('robe', 'wrap', 'mantle', 'sash', 'neckband') or p.name.startswith('collar'):
            u, v = np.meshgrid(np.linspace(0, 1, p.nu * 2 + 1), np.linspace(0, 1, p.nv * 2 + 1))
            i = np.arange(u.size).reshape(u.shape)
            a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
            at.append(p.fn(u, v).reshape(-1, 3))
            tri.append(np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]) + n)
            if p.name == 'mantle':
                cape, over = p, BVHTree.FromPolygons(at[-1].tolist(), (tri[-1] - n).tolist())
            n += u.size
    tree = BVHTree.FromPolygons(np.concatenate(at).tolist(), np.concatenate(tri).tolist())
    mid, e, f = np.array([.004, 1.312, -.008]), unit(np.array([-.112, .165, 0])), np.array([0, 0, 1.])
    m = np.cross(e, f)
    N = 144
    ring = np.linspace(0, TAU, N, endpoint=False)
    far, held = np.zeros((5, N)), np.zeros(N)
    for i, s in enumerate((-1, -.5, 0, .5, 1)):
        for j, a in enumerate(ring):
            d = e * math.cos(a) + f * math.sin(a)
            o = mid + m * s * wide
            hit = tree.ray_cast((o + d * .5).tolist(), (-d).tolist(), .5)[0]
            far[i, j] = np.linalg.norm(np.array(hit) - o) if hit else .1
            if cape and i == 2:
                top = over.ray_cast((o + d * .5).tolist(), (-d).tolist(), .5)[0]
                held[j] = float(top is not None and np.linalg.norm(np.array(top) - o) > far[i, j] - .012)
    # Pulled tight: it spans the hollows and never sinks in.
    for _ in range(2):
        far = np.maximum(far, (np.roll(far, 3, 1) + np.roll(far, -3, 1)) / 2)
    for _ in range(4):
        far = (np.roll(far, 1, 1) + 2 * far + np.roll(far, -1, 1)) / 4
        held = (np.roll(held, 2) + 2 * held + np.roll(held, -2)) / 4
    far = np.maximum(far, far.max(0) - .004)

    def fn(u, v):
        s, a = np.clip(u, 0, 1) * 4, np.mod(v, 1) * N
        i, j = np.minimum(s.astype(int), 3), a.astype(int) % N
        g, h, k = s - i, a - np.floor(a), (j + 1) % N
        r = (far[i, j] * (1 - g) + far[i + 1, j] * g) * (1 - h) + (far[i, k] * (1 - g) + far[i + 1, k] * g) * h
        r = r + off + .0030 * (1 - np.abs(u * 2 - 1) ** 5) - .004 * smooth(.9, 1, np.abs(u * 2 - 1))
        t = v * TAU
        return mid + m * ((u * 2 - 1) * wide)[..., None] + (e * np.cos(t)[..., None] + f * np.sin(t)[..., None]) * r[..., None]

    def weigh(p):
        t = np.mod(np.arctan2((p - mid) @ f, (p - mid) @ e) / TAU, 1) * N
        k = np.interp(t, np.arange(N + 1), np.append(held, held[0]))
        out = {n: w * (1 - k) for n, w in w_torso(p).items()}
        for n, w in (cape.weigh(p) if cape else {}).items():
            out[n] = out.get(n, 0) + w * k
        return out
    grid('baldric', fn, 4, 48, px, paint, weigh, out='axis', fine=2, ink=False, ao=.3)


# How far a skirt stands out at each height: (across, through).
FLARE = Measure([(.03, .292, .262), (.14, .276, .246), (.32, .250, .220), (.52, .222, .192), (.74, .192, .160), (.90, .170, .134), (1.00, .146, .112), (1.07, .134, .102)])


def skirt(name, a0, a1, y0, y1, off, px, paint, nu, nv, pleats=(0, 0.), hem=None, lining=None, flare=1.0, weigh=w_skirt, fold=.024, seed=5, **k):
    """A hanging panel from angle a0 to a1 (0 is the front). `pleats` is (how many round the whole body, how deep)."""
    def fn(u, v, inner=0.):
        a = a0 + (a1 - a0) * u
        bottom = y1 + (hem(u) if hem else 0)
        y = y0 + (bottom - y0) * v
        f = FLARE(y)
        wave = .8 * pleats[1] * np.sin(a * pleats[0] + np.sin(a * 3) * .7) * smooth(1.0, .35, y)
        # Folds start tight at the belt and open towards the hem.
        loose = fold * around(lambda b: drape(b * 3.1, y * .95, seed), a) * (.25 + .75 * smooth(.98, .30, y))
        o = off + wave + loose - inner
        return arr(np.sin(a) * (f[..., 0] * flare + o), y, np.cos(a) * (f[..., 1] * flare + o))
    grid(name, fn, nu, nv, px, paint, weigh, out='axis', **k)
    if lining is not None:
        grid(name + '-lining', lambda u, v: fn(u, v, .005), max(4, nu // 2), max(3, nv // 2), (32, 48), lambda c: mix(lining, '#10141c', .35 * smooth(.9, .2, c.v)), weigh, out='in', ink=False)


def sleeve(name, width, px, paint, end=.90, bag=1., slope=1.1, lining='#28303c', nu=24, nv=22, sides=(1, -1), start=.105, folds=1., inside=.10, under=None):
    """An arm of cloth. `width` is rows of (height, across, through), lowest first; `bag` stretches the back of the cuff into a hanging pocket. `under` starts it at that height, inside a sleeve worn over it."""
    w = table(width)
    top = width[-1][0]
    v0 = 0 if under is None else (under - top) / (end - top)
    xs = table([(.80, .174), (1.15, .174), (1.32, .168), (1.40, .155), (1.445, .131), (1.478, start)])

    def fn(u, v, inner=0., q=1):
        y = top + (end - top) * v
        r = w(y) - np.asarray(inner)[..., None]
        a = u * TAU
        s, c = np.cos(a), np.sin(a)
        t = smooth(1.12, end, y)
        back = np.clip(-c, 0, 1)
        z = c * r[..., 1] * (1 + (bag - 1) * back * t)
        x = s * r[..., 0] * (1 - .10 * t)
        b = a - math.pi
        hang = around(lambda e: drape(e * 1.45 + y * 1.5, y * 1.4, 31), b)
        crush = around(lambda e: drape(y * 15 + np.sin(e + .6) * .9, e * .45, 32), b)
        f = folds * (.0150 * hang * smooth(1.42, 1.12, y) * (1 - .55 * np.exp(-((y - 1.165) / .05) ** 2)) + .0075 * crush * np.exp(-((y - 1.165) / .050) ** 2) + .0017 * crush * np.exp(-((y - 1.36) / .05) ** 2))
        # Its upper rim dips into the shoulder, so that nobody looks down into it.
        dip = smooth(.055, 0, v) if under is None else 0
        return arr(q * (xs(y) - .010 * dip + x * (1 + f / .06)), y - .020 * dip - np.clip(-z, 0, 1) * slope * t, z * (1 + f / .06) - .004)
    for q in sides:
        # No ink: the two sides of a cuff lie too close together, and the line shows through.
        grid(name, lambda u, v, q=q: fn(u, v0 + (1 - v0) * v, 0, q), nu, nv, px, paint, w_sleeve if bag > 2 else w_arm, ink=False)
        if lining:
            y0 = (end + inside - top) / (end - top)
            grid(name + '-lining', lambda u, v, q=q: fn(u, y0 + (1 - y0) * v, .004 + .05 * smooth(.35, 0, v), q), nu // 2, 4, (32, 24), lambda c: mix(lining, mix(lining, '#0c1016', .55), .8 * smooth(1, 0, c.v)), w_sleeve if bag > 2 else w_arm, out='inring', ink=False)


def legs(cloth):
    x, w = BUILD.leg / .090, BUILD.limb
    for q in (1, -1):
        tube('leg', [(q * a * x, y, z) for a, y, z in ((.070, .96, 0), (.086, .80, .004), (.090, .655, .004), (.090, .565, .004), (.090, .485, .004), (.090, .405, .001), (.090, .315, -.004))], [(a * w, b * w) for a, b in ((.058, .080), (.070, .080), (.065, .072), (.062, .067), (.058, .062), (.053, .058), (.036, .040))], 12, 16, (48, 64), flat(cloth), w_leg)


def boots(leather, sole, trim, top=.40, wrap=None):
    def shaft(c):
        y = c.P[..., 1]
        k = mix(leather, rgb(leather) * 1.35 + .03, .35 * noise(c.u * 5, y * 40))
        if wrap is not None:
            k = mix(k, wrap, line(np.mod(y * 22, 1) - .5, .10, .06) * (y > .12) * (y < top - .05))
        return mix(k, trim, line(y - (top - .018), .012))
    slim, x = (1 + BUILD.limb) / 2, BUILD.leg
    # The foot is a row of rings from heel to toe, flat below.
    ring = table([(-.075, .004, .030), (-.066, .026, .058), (-.030, .035, .098), (.010, .036, .100), (.050, .038, .072), (.095, .044, .056), (.140, .042, .048), (.172, .028, .040), (.186, .003, .030)])

    def foot(u, v, q):
        z = -.075 + .261 * v
        r = ring(z)
        a = u * TAU
        w, h = r[..., 0], r[..., 1]
        y, x = np.sin(a), np.cos(a)
        return arr(q * (BUILD.leg + .006 * smooth(0, .15, z)) + np.sign(x) * np.abs(x) ** .82 * w * slim * (1 - .25 * np.clip(y, 0, 1) * smooth(.05, -.02, z)), np.where(y > 0, .022 + y * (h - .022), .022 + y * .022) + .012 * smooth(.12, .186, z), z)

    def upper(c):
        y, z = c.P[..., 1], c.P[..., 2]
        k = mix(leather, rgb(leather) * 1.4 + .03, .4 * smooth(.02, .09, y) * smooth(.0, .12, z))
        k = mix(k, trim, line(np.abs(c.u - .25) - (.05 + .03 * c.v), .012, .012) * smooth(.04, .06, y) * smooth(.45, .55, c.v))
        return mix(k, sole, smooth(.026, .021, y - .012 * smooth(.12, .186, z)))
    for q in (1, -1):
        tube('shaft', [(q * x, .055, -.010), (q * x, .12, -.012), (q * x, .24, -.008), (q * x, top - .03, -.002), (q * x, top, 0), (q * x, top - .004, 0)], [(a * slim, b * slim) for a, b in ((.036, .042), (.040, .046), (.052, .058), (.062, .066), (.066, .070), (.050, .054))], 12, 8, (64, 80), shaft, w_leg)
        grid('foot', lambda u, v, q=q: foot(u, v, q), 12, 9, (64, 64), upper, w_foot)


# Hair -------------------------------------------------------------------------
def rand(i, seed=0):
    """A steady random share for the i-th of something."""
    return float(np.mod(math.sin(i * 12.9898 + seed * 78.233 + 1.3) * 43758.5453, 1))


def hair_paint(dark, mid, sheen, shine=.32, seed=1, fine=1., wide=.20, low=None, rim=.45, ring=False):
    """Dark roots, soft strands and one broad cloudy band of light along the lock; its edges are darker than the rest.

    `shine` is where the band sits and `wide` its breadth; `low` adds a fainter one further down. `rim` darkens the edges,
    which sets one lock off from the next. `ring` is for hair that runs all the way round, so that its two ends meet.
    """
    def strands(u, v):
        x = u * fine + .035 * (noise(v * 2.1, u * 2.3, seed) - .5)
        return smooth(.18, .82, .50 * noise(x * 8, v * .9, seed) + .28 * noise(x * 24, v * 1.3, seed + 3) + .22 * noise(x * 60, v * 2., seed + 6))

    def fn(c):
        s = strands(c.u, c.v)
        sway = noise(c.u * fine * 4.5, .3, seed + 9)
        if ring:
            w = smooth(.90, 1, c.u)
            s = s * (1 - w) + strands(c.u - 1, c.v) * w
            sway = sway * (1 - w) + noise((c.u - 1) * fine * 4.5, .3, seed + 9) * w
        band = np.exp(-((c.v - shine - .14 * (sway - .5)) / wide) ** 2)
        k = mix(dark, mid, smooth(-.02, .30, c.v) * (.35 + .65 * s))
        k = mix(k, sheen, band * (.38 + .40 * s))
        if low is not None:
            k = mix(k, sheen, np.exp(-((c.v - low - .18 * (sway - .5)) / .18) ** 2) * (.12 + .34 * s))
        return k if ring else k * (1 - rim * smooth(.45, 1, np.abs(c.u * 2 - 1)))[..., None]
    fn.made = HAIR
    return fn


# Where the hair begins, by the way round from the nose: -1 is under the chin and 1 the crown. A shallow, soft peak in the middle.
LINE = Measure([(0, .468), (.05, .471), (.14, .489), (.26, .511), (.40, .518), (.58, .490), (.82, .370), (1.02, .130), (1.17, -.04), (1.30, -.13), (1.41, -.06), (1.50, .08), (1.60, .20), (1.74, .10), (1.88, -.25), (2.06, -.55), (2.50, -.70), (3.15, -.74)])
# How the hair of the look in hand is combed back: where its knot sits, and how far it stands off the head. Set by `cap`.
COMBED = SimpleNamespace(knot=None, lift=None)
# Light falls on hair as on one smooth body and not on each lock by itself: a middle to look away from, and how far it does.
# Only a little, or locks seen from the side would turn pale. What hangs behind is lit as it lies.
ON_TOP, IN_FRONT = ((0, 1.66, -.02), .35), ((0, 1.34, -.06), .25)


def near(a, y, off=0.):
    """A place over the head: `a` the way round from the nose, `y` from -1 at the chin to 1 at the crown, `off` metres clear of the skin."""
    p = head(np.array(float(a)), np.array(math.acos(-y)))
    return p + unit(p - (0, HY, 0)) * off


def over(a, y, off=.003):
    """The same, but clear of the hair that is combed back beneath it."""
    k, r = COMBED.knot, math.sqrt(1 - y * y)
    d = np.array([r * math.sin(a), y, r * math.cos(a)])
    w = math.acos(float(np.clip(d @ k, -1, 1)))
    s = unit(d - k * (d @ k))
    # On from the knot through this place, down to where the hair begins.
    t = np.linspace(w, 2.6, 160)
    e = np.cos(t)[:, None] * k + np.sin(t)[:, None] * s
    end = t[np.argmax(e[:, 1] < LINE(np.abs(np.arctan2(e[:, 0], e[:, 2]))) + .05)]
    return near(a, y, float(COMBED.lift(np.array(1 - w / max(end, w)), np.array(abs(a)), np.array(y))) + off)


def stands(p):
    """How far from the middle of the head the combed hair really stands towards a place, waves and all: the most and the least close by, and 0 where there is none."""
    d = unit(np.atleast_2d(p) - (0, HY, 0))
    k = d @ COMBED.way.T
    close = k > math.cos(.050)
    return np.where(close, COMBED.far, 0).max(1), np.where(close, COMBED.far, 9).min(1) * close.any(1)


def rest(pts, off=.0015, width=0., n=44, dive=0.):
    """Lays a path on the combed hair: wherever it would dip into it, or a lock `width` to either side would, it is lifted out.

    With `dive` it comes up from under the hair within that share of its length, in one clean place.
    """
    p = even(pts)(np.linspace(0, 1, n))
    o = unit(p - (0, HY, 0))
    s = unit(np.cross(np.gradient(p, axis=0), o))
    need = np.zeros(n)
    for e in (-.75, 0, .75):
        q = p + s * e * width
        far = stands(q)[0]
        need = np.maximum(need, np.where(far > 0, far + off - np.linalg.norm(q - (0, HY, 0), axis=1), 0))
    up = need
    for _ in range(5):
        up = np.maximum(need, (np.r_[up[:1], up[:-1]] + 2 * up + np.r_[up[1:], up[-1:]]) / 4)
    p = p + o * up[:, None]
    if dive:
        far, t = stands(p)[0], np.linspace(0, 1, n)
        # From there on it lies exactly as high as it should, neither buried nor in the air.
        high = far + off - .0095 * np.clip(1 - t / dive, 0, 1) - np.linalg.norm(p - (0, HY, 0), axis=1)
        p = p + o * (np.where(far > 0, high, 0) * smooth(dive * 1.7, dive, t))[:, None]
    return list(p)


def under(pts, deep=.004, n=44):
    """The same for what must stay out of sight beneath the combed hair."""
    p = even(pts)(np.linspace(0, 1, n))
    o = p - (0, HY, 0)
    r = np.linalg.norm(o, axis=1)
    near_ = stands(p)[1]
    need = np.where(near_ > 0, np.maximum(0, r - near_ + deep), 0)
    down = need
    for _ in range(5):
        down = np.maximum(need, (np.r_[down[:1], down[:-1]] + 2 * down + np.r_[down[1:], down[-1:]]) / 4)
    return list(p - o / r[:, None] * down[:, None])


def clothes(off=.022, cape=None, bump=()):
    """How far the clothes stand out at each height, so that hair can lie on them: rows of (across, through, middle).

    `cape` is (across, through, lowest edge, off the neck) of a mantle; `bump` is rows of (height, half its breadth, how much more).
    """
    y = np.linspace(.90, 1.56, 80)
    t = TORSO(np.minimum(y, 1.535))
    more = off + sum((b * np.exp(-((y - h) / w) ** 2) for h, w, b in bump), 0 * y)
    rx, rz, mid = t[:, 0] + more, t[:, 1] + more, t[:, 2]
    if cape:
        ax, az, low, up = cape
        q = np.linspace(1, 0, 40)
        top = TORSO(np.array(1.482))
        cy = 1.482 * (1 - q) ** 2 + 1.476 * 2 * q * (1 - q) + (low + .010) * q * q
        cx, cz = (r0 * (1 - q) ** 2 + (r1 - g) * 2 * q * (1 - q) + r1 * q * q for r0, r1, g in ((top[0] + up, ax + .010, .030), (top[1] + up, az + .010, .010)))
        # Below its rim whatever lies on it hangs almost straight down.
        fall = np.maximum(0, low - y)
        rx, rz = np.maximum(rx, np.interp(y, cy, cx, right=0) - .10 * fall), np.maximum(rz, np.interp(y, cy, cz, right=0) - .18 * fall)
    return lambda h: np.stack([np.interp(h, y, r) for r in (rx, rz, mid)], -1)


def settle(pts, cloth, clear=.006, n=26):
    """Lays a path on the clothes: wherever it would dip into them it is lifted out, and the line stays smooth."""
    p = even(pts)(np.linspace(0, 1, n))
    q = 1 if p[-1][2] > 0 else -1
    r = cloth(p[:, 1])
    k = np.minimum(.985, np.abs(p[:, 0]) / (r[:, 0] + clear)) ** 2.35
    least = np.where(p[:, 1] < 1.535, r[:, 2] * q + (r[:, 1] + clear) * (1 - k) ** (1 / 2.35), -1)
    z = np.maximum(p[:, 2] * q, least)
    for _ in range(10):
        z[1:-1] = np.maximum(least[1:-1], (z[:-2] + 2 * z[1:-1] + z[2:]) / 4)
    for _ in range(3):
        z[1:-1] = (z[:-2] + 2 * z[1:-1] + z[2:]) / 4
    p[:, 2] = z * q
    return list(p)


def comb(a, y, off=.004, bow=0., end=.96, n=9):
    """A path over the head from a spot on the hairline up to the knot, lying on the hair beneath. `bow` curves it outwards on its way."""
    k = COMBED.knot
    r = math.sqrt(max(0, 1 - y * y))
    h = np.array([r * math.sin(a), y, r * math.cos(a)])
    w = math.acos(float(np.clip(h @ k, -1, 1)))
    s = unit(np.cross(h, k))
    s = s * (1 if s[0] * (a or 1) > 0 else -1)
    out = []
    for t in np.linspace(0, end, n):
        d = unit((h * math.sin((1 - t) * w) + k * math.sin(t * w)) / math.sin(w) + s * bow * math.sin(t * math.pi))
        b = math.atan2(d[0], d[2])
        p = head(np.array(b), np.array(math.acos(float(np.clip(-d[1], -1, 1)))))
        out.append(p + d * (float(COMBED.lift(np.array(t), np.array(abs(b)), np.array(d[1]))) + .001 + off * math.sin(min(1., t * 2.4) * math.pi / 2)))
    return out


def hairline(skin, shade, dark, reach=1.62):
    """The edge of the hair on the brow: fine uneven hairs growing out of the skin, denser and denser until the cap takes over."""
    bare, haze = scalp(skin, shade, None), scalp(skin, shade, dark)
    high = .110
    # It reaches further down beside the ear, over the first dark of the scalp.
    low = lambda b: .170 + .05 * smooth(.95, 1.25, b)

    def fn(u, v):
        a = (u * 2 - 1) * reach
        b = np.abs(a)
        p = head(a, np.arccos(-(LINE(b) - low(b) + (low(b) + high) * v)))
        # Between the skin and the sheet the game draws the face on; its lower rim dips into the skin, so that no line shows.
        return p + unit(p - (0, HY, 0)) * (.00025 - .0014 * smooth(.15, 0, v))[..., None]

    def paint(c):
        a = (c.u * 2 - 1) * reach
        b = np.abs(a)
        beside = smooth(.90, 1.15, b)
        slope = (LINE(b + .02) - LINE(np.maximum(b - .02, 0))) / .04 * .127 / .080 * smooth(1.40, 1.25, b)
        # How far it is to the line, in metres: on the skin it is above 0.
        g = (low(b) - (low(b) + high) * c.v) * .127 / np.sqrt(1 + slope ** 2) + .0050 * (noise(a * 5.5, .4, 5) - .5) + .0030 * (noise(a * 17, .7, 6) - .5)
        cover = smooth(.0026 + .0020 * beside, -.0085 + .0075 * beside, g) ** 1.3
        for n, (step, far) in enumerate(((.0011, .0040), (.0015, .0070), (.0023, .0110))):
            # They lean away from the middle as they grow.
            x = (a * .080 + (1.1 + .5 * n) * np.tanh(a * 1.8) * g) / step
            i = np.floor(x)
            h, q = (np.mod(np.sin(i * w + n * 31.7) * 43758.5453, 1) for w in (127.1, 269.5))
            root = far * h ** 1.8
            w = .28 * smooth(root, root - .010, g)
            hit = (1 - beside * (n < 2)) * smooth(w + .28, w - .06, np.abs(x - i - .5 + (q - .5) * .4)) * smooth(root + .0004, root - .0045, g)
            cover = np.maximum(cover, hit * (.62 - .14 * n))
        # A breath of shade under the hair.
        return mix(mix(bare(c), haze(c), beside) * (1 - .10 * smooth(.012, 0, g))[..., None], rgb(dark) * .78, cover)
    grid('hairline', fn, 44, 6, (440, 64), paint, on('head'), light=.22, ao=0, ink=False, puff=globals().get('PUFF', ((0, 1.625, -.015), .62)))


def cap(paint, knot=(0, .86, -.50), rise=.017, front=.010, name='cap', combs=11, side=.006, bind=None, part=.45):
    """Hair combed from the hairline to a knot on the crown: it stands up off the brow before it goes back, and is full at the temples.

    `bind` is the height of a headband that presses it down.
    """
    k = COMBED.knot = unit(np.asarray(knot, float))

    def lift(v, b, y):
        # A shallow parting runs back from the peak.
        h = rise * smooth(-.02, .34, v) + front * smooth(0, .22, v) * smooth(1.05, .30, v) * smooth(1.25, .50, b) * (1 - part * np.exp(-(b / .11) ** 2)) + side * smooth(0, .3, v) * smooth(.9, .4, v) * smooth(.55, .95, b) * smooth(1.9, 1.4, b)
        return .0011 + (h if bind is None else h * (1 - .72 * np.exp(-((y - bind) / .14) ** 2) * smooth(.50, .85, b)))
    COMBED.lift = lift

    def fn(u, v):
        a = (u - .5) * TAU
        b = np.abs(np.mod(a + math.pi, TAU) - math.pi)
        # On the brow and before the ear the hairline sheet makes the edge, and the cap starts a little further in.
        y0 = LINE(b) + .055 * smooth(1.62, 1.50, b)
        r = np.sqrt(np.maximum(0, 1 - y0 * y0))
        h = arr(r * np.sin(a), y0, r * np.cos(a))
        w = np.clip(np.arccos(np.clip((h * k).sum(-1), -1, 1)), .05, 3.0)
        # Rows lie closer together where it leaves the brow.
        s = np.clip(v, 0, .999) ** 1.25
        d = unit((h * np.sin((1 - s) * w)[..., None] + k * np.sin(s * w)[..., None]) / np.sin(w)[..., None])
        p = head(np.arctan2(d[..., 0], d[..., 2]), np.arccos(np.clip(-d[..., 1], -1, 1)))
        waves = .0018 * np.sin(a * combs + 1.5 * np.sin(a * 5)) * smooth(0, .2, s) * smooth(1, .7, s)
        return p + d * (lift(s, b, d[..., 1]) + waves)[..., None]
    grid(name, fn, 52, 14, (420, 110), paint, on('head'), light=.6, puff=ON_TOP)
    at = fn(*np.meshgrid(np.linspace(0, 1, 200), np.linspace(0, 1, 60))).reshape(-1, 3) - (0, HY, 0)
    COMBED.far, COMBED.way = np.linalg.norm(at, axis=1), unit(at)


def even(pts):
    """A smooth line through points, walked at an even pace from 0 to 1."""
    c = curve(pts)
    q = np.linspace(0, 1, 161)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c(q), axis=0), axis=1))])
    return lambda t: c(np.interp(np.clip(t, 0, 1), s / s[-1], q))


def lock(name, pts, width, paint, weigh=w_hair, thick=.18, nu=4, nv=13, px=(80, 230), mirror=1, root=.40, peak=.40, tip=.015, body=.68, arc=.90, roll=0., core=None, ease=1., **k):
    """One lock of hair: an arched ribbon that lies round the head and body, fullest at `peak` and drawn out to a thin tip.

    `width` is half its breadth, and `body` the share of it left halfway to the tip. It faces away from the middle of the body,
    or from the line `core`; `roll` turns it about its own length. `ease` above 1 sets its rows closer together near the root.
    """
    c, mid = even(pts), None if core is None else even(core)
    w = table([(0, root), (peak * .45, root + (1 - root) * .70), (peak, 1), (peak + (1 - peak) * .52, body), (peak + (1 - peak) * .82, body * .46), (1, tip)])

    def fn(u, v):
        v = np.clip(v, 0, 1) ** ease
        p = c(v)
        d = unit(c(np.minimum(v + .012, 1)) - c(np.maximum(v - .012, 0)))
        o = p - (arr(0, np.minimum(p[..., 1], HY), -.015) if mid is None else mid(v))
        o = unit(o - d * (o * d).sum(-1)[..., None])
        s = np.cross(d, o)
        o, s = o * math.cos(roll) + s * math.sin(roll), s * math.cos(roll) - o * math.sin(roll)
        a, q = (u * 2 - 1) * arc, np.maximum(w(v), .004) * width
        return (p + s * (np.sin(a) / math.sin(arc) * q)[..., None] + o * ((np.cos(a) - math.cos(arc)) / (1 - math.cos(arc)) * q * thick)[..., None]) * (mirror, 1, 1)
    grid(name, fn, nu, nv, px, paint, weigh, fine=2, light=.45, ink=False, **k)


# Metal and small things -------------------------------------------------------
def metal(base, light, dark, made=METAL):
    def fn(c):
        return mix(mix(dark, base, smooth(-.7, .35, c.N[..., 1] * .6 + c.N[..., 2] * .5)), light, smooth(.45, .95, c.N[..., 1] * .7 + c.N[..., 2] * .5 + .25 * noise(c.u * 6, c.v * 6)))
    fn.made = made
    return fn


def flat(h):
    return lambda c: rgb(h) * np.ones(c.u.shape)[..., None]


def plate(name, pts, thick, px, paint, weigh, face=(0, 0, 1), **k):
    """A thin kite of four corners, swollen in the middle."""
    ring = np.asarray([*pts, pts[0]], float)
    mid, n = ring[:4].mean(0), np.asarray(face, float)

    def fn(u, v):
        # Round the rim and in to the middle, front then back.
        t = np.mod(u, 1) * 4
        i = np.minimum(t.astype(int), 3)
        f = (t - i)[..., None]
        rim = ring[i] * (1 - f) + ring[i + 1] * f
        w = np.abs(v * 2 - 1)
        return mid + (rim - mid) * (1 - w)[..., None] + n * (np.sign(v - .5) * thick * w)[..., None]
    grid(name, fn, 4, 4, px, paint, weigh, fine=1, **k)


# Finish -----------------------------------------------------------------------
def pack():
    """Finds every patch its place on the page; if there are too many, all of them get a little smaller."""
    for _ in range(14):
        full = lay_out()
        if not full:
            return
        for q in ISLES.values():
            q.px = tuple(max(6, int(n * .96)) for n in q.px)
    raise SystemExit(f'Error: the page is full at {full}')


def lay_out():
    """Lays the patches out on one page, largest first, each as low as it will go. Returns the first that does not fit."""
    # Every empty box on the page; they may overlap.
    free, high = [(0, 0, SIZE, SIZE)], 0
    for name, q in sorted(ISLES.items(), key=lambda i: (-max(i[1].px), -min(i[1].px))):
        w, h = q.px[0] + PAD * 2, q.px[1] + PAD * 2
        fits = [(b[1] + h, b[0], b) for b in free if b[2] - b[0] >= w and b[3] - b[1] >= h]
        if not fits:
            return name
        x, y = min(fits)[2][:2]
        q.at, high = (x + PAD, y + PAD), max(high, y + h)
        rest = []
        for a, b, c, d in free:
            if x >= c or x + w <= a or y >= d or y + h <= b:
                rest.append((a, b, c, d))
            else:
                rest += [r for r in ((a, b, x, d), (x + w, b, c, d), (a, b, c, y), (a, y + h, c, d)) if r[2] - r[0] > PAD * 2 and r[3] - r[1] > PAD * 2]
        rest = list(dict.fromkeys(rest))
        free = [r for r in rest if not any(o != r and o[0] <= r[0] and o[1] <= r[1] and o[2] >= r[2] and o[3] >= r[3] for o in rest)]
    say(f'{len(PARTS)} sheets, {len(ISLES)} patches, page filled to {high / SIZE:.0%}')


def build(fine):
    """Points, triangles, page places and normals of every sheet, at the light or the fine setting."""
    out = []
    for p in PARTS:
        k = p.fine if fine else 1
        nu, nv = p.nu * k, p.nv * k
        u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))
        at = p.fn(u, v)
        no = normals(p.fn, u, v, .35 / nu, .35 / nv) * p.side
        i = np.arange((nu + 1) * (nv + 1)).reshape(nv + 1, nu + 1)
        a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
        tri = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)])
        if p.side < 0:
            tri = tri[:, ::-1]
        if p.puff:
            no = unit(no * (1 - p.puff[1]) + unit(at - np.asarray(p.puff[0])) * p.puff[1])
        q = (firm(at, next(b[2] for b in BONES if b[0] == 'sheath')) if p.name == 'scabbard' else tall(at)).reshape(-1, 3)
        size = np.linalg.norm(np.cross(q[tri[:, 1]] - q[tri[:, 0]], q[tri[:, 2]] - q[tri[:, 0]]), axis=1)
        tri = tri[size > 1e-8]
        s = ISLES[p.name]
        uv = np.stack([(s.at[0] + .5 + u * (s.px[0] - 1)) / SIZE, (s.at[1] + .5 + v * (s.px[1] - 1)) / SIZE], -1).reshape(-1, 2)
        out.append(SimpleNamespace(p=p, at=q, tri=tri, uv=uv, no=no.reshape(-1, 3)))
    return out


def world(p):
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)


def mesh(name, bits, custom=True):
    at = np.concatenate([b.at for b in bits])
    n = np.cumsum([0] + [len(b.at) for b in bits])
    tri = np.concatenate([b.tri + k for b, k in zip(bits, n)])
    uv, no = np.concatenate([b.uv for b in bits]), np.concatenate([b.no for b in bits])
    me = bpy.data.meshes.new(name)
    me.from_pydata(world(at).tolist(), [], tri.tolist())
    me.uv_layers.new(name='uv').data.foreach_set('uv', uv[tri.ravel()].ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(tri))
    if custom:
        me.normals_split_custom_set_from_vertices(world(no).tolist())
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def apart(bits):
    """Lifts the arms and the loose hair away from the body, so that neither leaves its shadow painted on the cloth beneath."""
    for b in bits:
        at = b.at.copy()
        held = b.p.weigh(short(at))
        get = lambda *n: sum((np.asarray(held.get(k, 0), dtype=float) for k in n), np.zeros(len(at)))
        q = np.where(at[:, 0] > 0, 1, -1)
        a = .75 * q * np.clip(get(*(n + s for s in 'LR' for n in ('roll', 'uArm', 'half', 'cape', 'elb', 'fArm', 'twist', 'hand', 'fing', 'tips', 'ends', 'thumb', 'sleeve'))), 0, 1)
        x, y = at[:, 0] - q * .172, at[:, 1] - 1.48
        b.at = np.stack([q * .172 + x * np.cos(a) - y * np.sin(a), 1.48 + x * np.sin(a) + y * np.cos(a), at[:, 2] - .14 * np.clip(get(*(f'hair{s}{n}' for s in ('', 'L', 'R') for n in (1, 2, 3))), 0, 1) * np.sign(.05 - at[:, 2])], 1)
        if b.p.name.startswith('mantle') or b.p.name in ('horn', 'bead'):
            # Clear of the shoulders, which would otherwise rise through it and leave blots. What lies on it rises with it.
            b.at = b.at + (0, .065, 0)
        if b.p.name in ('scabbard', 'baldric'):
            # They would leave a hard dark stripe on the robe.
            b.at = b.at + (b.no * .09 if b.p.name == 'baldric' else np.array([0, 0, -.12]))
        if b.p.name in ('charm', 'thread', 'knot'):
            # The lifted sleeves would pass through these.
            b.at = b.at + np.stack([.30 * q, 0 * q, 0 * q], 1)
    return bits


def tuck(bits):
    """Leaves out cloth that lies wholly beneath the shoulder cape, short of its rim, so that it can never come through when an arm moves.

    A cape made with `rid` hides more: up to that far from its edge, and the wall of the robe under the arm as well.
    """
    cape = [b for b in bits if b.p.name == 'mantle']
    if not cape:
        return bits
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons(np.concatenate([b.at for b in cape]).tolist(), (np.concatenate([b.tri + i * len(cape[0].at) for i, b in enumerate(cape)])).tolist())
    q = np.linspace(0, 1, 160)
    f, rid = ISLES['mantle'].fn, getattr(ISLES['mantle'], 'rid', None)
    rim = rid or .038
    edge = tall(np.concatenate([f(q, q * 0 + 1), f(q * 0, q), f(q * 0 + 1, q)]))
    gone = 0
    for b in bits:
        if b.p.name not in ('robe', 'sleeve') and not b.p.name.startswith('collar'):
            continue
        under = np.zeros(len(b.at), bool)
        band = b.p.name.startswith('collar')
        for i in np.nonzero(b.at[:, 1] > tall(np.array([0, 1.27, 0]))[1])[0]:
            p, n = b.at[i], b.no[i]
            hit = tree.ray_cast((p - n * .012).tolist(), n.tolist(), .085)[0]
            if hit is None and rid and not band:
                # That wall faces the sleeve, not the cape, and would stand out in front when the arm swings back.
                o = np.array([p[0], 0, p[2]])
                hit = tree.ray_cast((p - o * .05).tolist(), (o / max(1e-6, np.linalg.norm(o))).tolist(), .12)[0]
            if band:
                # Collars never move against the cape: whatever lies under it can go. By the neck they lie over it.
                under[i] = hit is not None and np.linalg.norm(edge - np.array(hit), axis=1).min() > .003
            else:
                under[i] = hit is not None and np.linalg.norm(edge - np.array(hit), axis=1).min() > rim
        keep = ~under[b.tri].all(1)
        gone += (~keep).sum()
        b.tri = b.tri[keep]
    say(f'{gone} triangles tucked away under the cape')
    return bits


def hollows():
    """How much open sky each dot on the page sees, measured on the fine sheets."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 12 if DRAFT else 36
    scene.world = scene.world or bpy.data.worlds.new('w')
    scene.world.light_settings.distance = .075
    bits = apart(build(True))
    first = {q.first for q in ISLES.values()}
    own = mesh('own', [b for i, b in enumerate(bits) if i in first], False)
    rest = [b for i, b in enumerate(bits) if i not in first]
    other = mesh('other', rest, False) if rest else None
    im = bpy.data.images.new('ao', SIZE, SIZE, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    m = bpy.data.materials.new('ao')
    if m.node_tree is None:
        m.use_nodes = True
    t = m.node_tree.nodes.new('ShaderNodeTexImage')
    t.image = im
    m.node_tree.nodes.active = t
    own.data.materials.append(m)
    bpy.ops.object.select_all(action='DESELECT')
    own.select_set(True)
    bpy.context.view_layer.objects.active = own
    bpy.ops.object.bake(type='AO', margin=PAD + 1)
    px = np.array(im.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)[..., 0]
    for o in (own, other):
        if o:
            bpy.data.objects.remove(o)
    # Few rays leave grain: soften it a little.
    for _ in range(3 if DRAFT else 1):
        px = (px * 2 + np.roll(px, 1, 0) + np.roll(px, -1, 0) + np.roll(px, 1, 1) + np.roll(px, -1, 1)) / 6
    return px


def colour(ao, shadow):
    """Paints the page: each patch's own colours, then folds, soft light from above and tinted hollows."""
    page = np.zeros((SIZE, SIZE, 3)) + .2
    for s in ISLES.values():
        w, h = s.px
        x, y = np.arange(-PAD, w + PAD), np.arange(-PAD, h + PAD)
        u, v = np.meshgrid(np.clip(x / (w - 1), 0, 1), np.clip(y / (h - 1), 0, 1))
        du, dv = 1 / (w - 1), 1 / (h - 1)
        P = s.fn(u, v)
        N = normals(s.fn, u, v, du, dv) * s.side
        # How the sheet bends there, both ways: hollows catch shadow, ridges catch light.
        a, b = s.fn(u + du, v), s.fn(u - du, v)
        m = np.clip(v, dv, 1 - dv)
        c, d, e = s.fn(u, m + dv), s.fn(u, m - dv), s.fn(u, m)
        cu = ((a + b - 2 * P) * N).sum(-1) / np.maximum(((a - b) ** 2).sum(-1) / 4, 1e-7)
        cv = ((c + d - 2 * e) * N).sum(-1) / np.maximum(((c - d) ** 2).sum(-1) / 4, 1e-7)
        fold = np.tanh((np.clip(cu, -90, 90) + np.clip(cv, -90, 90)) / 55)
        k = np.clip(s.paint(SimpleNamespace(u=u, v=v, P=P, N=N)), 0, 1)
        sky = .90 + .10 * N[..., 1] + .05 * N[..., 2]
        tone = sky * (1 - .26 * s.light * np.clip(fold, 0, 1) + .08 * s.light * np.clip(-fold, 0, 1))
        X, Y = slice(s.at[0] - PAD, s.at[0] + w + PAD), slice(s.at[1] - PAD, s.at[1] + h + PAD)
        o = np.clip((ao[Y, X] - .25) / .62, 0, 1)
        dark = 1 - (1 - rgb(shadow)) * ((1 - o) * s.ao * (.35 + .65 * min(1, s.light)))[..., None]
        page[Y, X] = np.clip(k * tone[..., None] * dark, 0, 1)
    return page


def finish(name, path, shadow='#6d7a96'):
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    pack()
    ao = hollows()
    say('soft shadows measured')
    page = colour(ao, shadow)
    say('painted')
    im = bpy.data.images.new(name, SIZE, SIZE)
    im.pixels.foreach_set(np.dstack([page, np.ones((SIZE, SIZE))]).astype(np.float32).ravel())
    im.pack()
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    t = mat.node_tree.nodes.new('ShaderNodeTexImage')
    t.image = im
    b = mat.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 1
    mat.node_tree.links.new(t.outputs[0], b.inputs['Base Color'])
    rig = bpy.data.objects.new('rig', bpy.data.armatures.new('rig'))
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for n, up, at in BONES:
        e = rig.data.edit_bones.new(n)
        at = tall(np.array(at, float)).tolist()
        e.head = (at[0], -at[2], at[1])
        e.tail = (at[0], -at[2], at[1] + .05)
        if up:
            e.parent = rig.data.edit_bones[up]
    bpy.ops.object.mode_set(mode='OBJECT')
    bits = tuck(build(False))
    # Whole numbers added to the place on the page change nothing in the picture, and tell the game what the sheet is made of.
    for q in bits:
        q.uv = q.uv + (ISLES[q.p.name].made, 0)
    made = [rig]
    for label in ('body', 'plain', 'lining'):
        some = [q for q in bits if label == ('lining' if q.p.name.endswith('-lining') else 'body' if q.p.ink else 'plain')]
        o = mesh(label, some)
        o.data.materials.append(mat)
        groups = {n: o.vertex_groups.new(name=n) for n, _, _ in BONES}
        base = 0
        for q in some:
            w = q.p.weigh(short(q.at))
            total = sum(w.values())
            for n, s in w.items():
                s = s / total
                for i in np.nonzero(s > .004)[0]:
                    groups[n].add([int(base + i)], float(s[i]), 'REPLACE')
            base += len(q.at)
        o.parent = rig
        o.modifiers.new('rig', 'ARMATURE').object = rig
        made.append(o)
        say(f'{label}: {len(o.data.polygons)} triangles')
    p, n, uv, nu, nv = face_sheet()
    i = np.arange((nu + 1) * (nv + 1)).reshape(nv + 1, nu + 1)
    a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
    made.append(mesh('face', [SimpleNamespace(at=p.reshape(-1, 3), tri=np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]), uv=uv.reshape(-1, 2), no=n.reshape(-1, 3))]))
    bpy.ops.object.select_all(action='DESELECT')
    for o in made:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=86, export_animations=False, export_skins=True, export_yup=True)
    ys = np.concatenate([q.at[:, 1] for q in bits])
    say(f'saved {name}: from {ys.min():.3f} to {ys.max():.3f} m')
