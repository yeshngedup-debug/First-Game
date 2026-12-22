"""Sculpts, paints and rigs the Greywind Wolf, then saves it as one GLB for the game.

    blender -b --factory-startup --python art/wolf.py -- src/assets/wolf.glb

Shapes are written in the game's own axes: metres, x to the side, y up, nose towards +z. The body is sculpted
finely, with hundreds of strands of hair laid over its mane and tail, then painted onto a light copy of one half
and mirrored. Flat tufts, lit like the coat beneath them, break up its edges. The bones are the ones that `Prowl` in src/entities/prowl.ts moves.

Meshes in the file: `wolf`, and `mane`, the spirit-tipped locks that only the pack leader wears.
Paint much greener than it is red glows in the game: the tips of the leader's mane.
"""
import math
import os
import random
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import press
from kit import DRAFT, final_material, say, srgb
from press import open_studio

OUT = sys.argv[sys.argv.index('--') + 1]
SIZE = 512 if DRAFT else 1024
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
rng = random.Random(4)
V = Vector
TAU = math.tau

INK, BACK, SIDE, PALE, CREAM, LEG = '#261f1b', '#8f867c', '#b0a79b', '#bdb4a7', '#ddd4c5', '#d0c7b8'
UMBER, RUST = '#463a31', '#7b6652'
MANE = '#6f655a'
TEAL, AMBER = '#10c9b0', '#e2d33c'

# The head's own frame: its centre, and how far the nose dips. A wolf carries it level with its back or lower.
HY, HZ, DIP, SNOUT, HS = .85, .69, .20, .60, 1.06


def H(x, y, z):
    """From the head's frame to the wolf's. The muzzle is drawn a little long and shortened here."""
    z = z if z < .1 else .1 + (z - .1) * SNOUT
    return (x * HS, HY + (y * math.cos(DIP) - z * math.sin(DIP)) * HS, HZ + (y * math.sin(DIP) + z * math.cos(DIP)) * HS)


def inside_head(x, y, z):
    """The way back: how far to the side, how high and how far forward in the head's frame."""
    a, b = (y - HY) / HS, (z - HZ) / HS
    q = b * math.cos(DIP) - a * math.sin(DIP)
    return np.abs(x) / HS, a * math.cos(DIP) + b * math.sin(DIP), np.where(q < .1, q, .1 + (q - .1) / SNOUT)


# Joints: name, parent, place at rest. ------------------------------------------------------------------
BONES = [
    ('root', None, (0, .76, -.12)), ('chest', 'root', (0, .78, .14)), ('neck', 'chest', (0, .83, .38)), ('head', 'neck', (0, .84, .60)), ('jaw', 'head', H(0, -.055, .10)),
    *((f'ear{S}', 'head', H(.092 * q, .078, -.035)) for S, q in (('L', 1), ('R', -1))),
    *((f'{n}F{S}', p + ('' if n == 'u' else 'F' + S), (x * q, y, z)) for S, q in (('L', 1), ('R', -1)) for n, p, x, y, z in (('u', 'chest', .110, .72, .28), ('l', 'u', .122, .53, .235), ('p', 'l', .122, .19, .285))),
    *((f'{n}B{S}', p + ('' if n == 'u' else 'B' + S), (x * q, y, z)) for S, q in (('L', 1), ('R', -1)) for n, p, x, y, z in (('u', 'root', .10, .76, -.35), ('l', 'u', .12, .54, -.26), ('p', 'l', .125, .30, -.495))),
    ('t0', 'root', (0, .80, -.49)), ('t1', 't0', (0, .70, -.65)), ('t2', 't1', (0, .52, -.755)),
]
TAIL = [(0, .81, -.44), (0, .80, -.55), (0, .70, -.66), (0, .55, -.745), (0, .39, -.80), (0, .25, -.83)]

def smooth(a, b, x):
    t = np.clip((np.asarray(x, dtype=float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def game(co):
    """Blender's axes to the game's."""
    return V((co.x, co.z, -co.y))


def world(p):
    """Game axes to Blender's."""
    return (p[0], -p[2], p[1])


# Shapes -----------------------------------------------------------------------------------------------
clay = bmesh.new()


def skin_rings(bm, rings, flip=False):
    vs = [[bm.verts.new(world(p)) for p in r] for r in rings]
    n = len(vs[0])
    for a, b in zip(vs, vs[1:]):
        for j in range(n):
            f = (a[j], a[(j + 1) % n], b[(j + 1) % n], b[j])
            bm.faces.new(f if flip else f[::-1])
    for r, s in ((vs[0], 0), (vs[-1], 1)):
        c = bm.verts.new(sum((v.co for v in r), V()) / n)
        for j in range(n):
            f = (r[j], r[(j + 1) % n], c)
            bm.faces.new(f if bool(s) == flip else f[::-1])


def loft(bm, path, rad, seg=20, sub=5):
    """A smooth tube through points, each with its own half width and half depth."""
    P = [V(p) for p in path]
    at = lambda q, i: q[max(0, min(len(q) - 1, i))]
    rings = []
    line, wide = [], []
    for i in range(len(P) - 1):
        for k in range(sub + (i == len(P) - 2)):
            t = k / sub
            f = lambda a, b, c, d: 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
            line.append(f(at(P, i - 1), P[i], P[i + 1], at(P, i + 2)))
            wide.append([max(0.003, f(at(rad, i - 1)[n], rad[i][n], rad[i + 1][n], at(rad, i + 2)[n])) for n in (0, 1)])
    for i, (c, (w, d)) in enumerate(zip(line, wide)):
        T = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        X = (V((1, 0, 0)) - T * T.x).normalized()
        Y = T.cross(X)
        rings.append([c + X * (math.cos(j * TAU / seg) * w) + Y * (math.sin(j * TAU / seg) * d) for j in range(seg)])
    skin_rings(bm, rings)


def along(bm, rows, **k):
    loft(bm, [(0, y, z) for z, y, _, _ in rows], [(w, h) for _, _, w, h in rows], **k)


def ball(bm, p, s, turn=(0, 0, 0), detail=3):
    m = Matrix.Rotation(turn[1], 4, 'Y') @ Matrix.Rotation(turn[0], 4, 'X') @ Matrix.Rotation(turn[2], 4, 'Z')
    q = bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1)['verts']
    for v in q:
        c = m @ V((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
        v.co = world((c.x + p[0], c.y + p[1], c.z + p[2]))
    bmesh.ops.reverse_faces(bm, faces=list({f for v in q for f in v.link_faces}))


def thing(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return o


def pick(*obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[-1]


def applied(o, kind, **k):
    pick(o)
    m = o.modifiers.new('m', kind)
    for a, b in k.items():
        setattr(m, a, b)
    bpy.ops.object.modifier_apply(modifier=m.name)
    return o


def half(o):
    """Keeps the side with x > 0."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], dist=1e-5, plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True)
    bm.to_mesh(o.data)
    bm.free()
    return o


def rounded(o, voxel, steps):
    applied(o, 'REMESH', mode='VOXEL', voxel_size=voxel)
    return half(applied(o, 'SMOOTH', factor=0.5, iterations=steps))


def light_copy(o, faces):
    q = o.copy()
    q.data = o.data.copy()
    scene.collection.objects.link(q)
    applied(q, 'DECIMATE', ratio=min(1, faces / 2 / len(q.data.polygons)))
    for v in q.data.vertices:
        if v.co.x < 0.004:
            v.co.x = 0
    return q

# The head, as rings from the nape to the nose. Each is one side from crown to chin: (x, y) in the head's frame.
# The brow dips only slightly into a narrow bridge: a deep step there is what makes a dog.
RINGS = [
    (-.15, [(0, .075), (.05, .07), (.088, .03), (.092, -.03), (.07, -.08), (.035, -.10), (0, -.10)]),
    (-.06, [(0, .108), (.065, .104), (.122, .05), (.13, -.02), (.105, -.08), (.055, -.108), (0, -.112)]),
    (.03, [(0, .110), (.055, .107), (.118, .060), (.130, -.012), (.108, -.074), (.056, -.1), (0, -.103)]),
    (.09, [(0, .093), (.046, .094), (.094, .054), (.106, -.010), (.090, -.066), (.054, -.09), (0, -.09)]),
    (.145, [(0, .060), (.034, .061), (.060, .036), (.080, -.014), (.076, -.064), (.054, -.100), (0, -.094)]),
    (.21, [(0, .052), (.028, .050), (.046, .028), (.062, -.016), (.060, -.046), (.046, -.061), (0, -.054)]),
    (.28, [(0, .045), (.025, .042), (.040, .018), (.053, -.016), (.052, -.044), (.040, -.060), (0, -.052)]),
    (.34, [(0, .034), (.019, .030), (.029, .008), (.037, -.018), (.037, -.047), (.027, -.064), (0, -.056)]),
    (.375, [(0, .016), (.018, .012), (.027, -.005), (.031, -.022), (.028, -.039), (.017, -.049), (0, -.050)]),
]
TOES = (-1.5, -.5, .5, 1.5)
# Columns of the rings that stay as edges: the bridge, the cheek plane and the lip.
KEEN = {1: .8, 2: .65, 5: .7}


def head(bm):
    """Fills the rings in, then rounds them off without losing the planes of the face."""
    cage = bmesh.new()
    rows = []
    for z, r in RINGS:
        loop = r + [(-x, y) for x, y in r[-2:0:-1]]
        rows.append([H(x, y, z) for x, y in loop])
    skin_rings(cage, rows)
    o = thing('head', cage)
    n = len(rows[0])
    keen = o.data.attributes.new('crease_edge', 'FLOAT', 'EDGE').data
    for e in o.data.edges:
        a, b = e.vertices
        if abs(a - b) == n and max(a, b) < n * len(rows):
            keen[e.index].value = KEEN.get(min(a % n, n - a % n), 0)
    applied(o, 'SUBSURF', levels=3)
    bm.from_mesh(o.data)
    bpy.data.objects.remove(o)


# High withers over a low head, a deep chest, and lean hips behind.
along(clay, [(-.52, .80, .05, .06), (-.46, .80, .10, .11), (-.36, .81, .122, .135), (-.22, .835, .102, .098), (-.05, .81, .128, .148), (.10, .80, .150, .198), (.24, .81, .160, .228), (.36, .815, .170, .232), (.47, .815, .165, .212), (.57, .82, .138, .175), (.65, .83, .11, .125)])
head(clay)
ball(clay, H(0, .008, .366), (.025, .018, .021))
ball(clay, (0, .97, .22), (.10, .115, .22))
loft(clay, TAIL, [(.05, .055), (.060, .066), (.082, .088), (.085, .09), (.060, .062), (.012, .012)])
for q in (-1, 1):
    # A low brow, and the cheekbone under the eye.
    loft(clay, [H(.022 * q, .052, .190), H(.052 * q, .062, .152), H(.084 * q, .066, .100), H(.102 * q, .062, .050), H(.108 * q, .050, .010)], [(.006, .006), (.014, .011), (.019, .0135), (.013, .011), (.006, .006)], seg=12)
    ball(clay, H(.082 * q, -.03, .07), (.034, .03, .06), (0, -.35 * q, 0))
    ball(clay, H(.088 * q, -.035, -.045), (.072, .088, .085))
    # Shoulder blade, upper arm, haunch and thigh.
    ball(clay, (.100 * q, .77, .22), (.070, .17, .105), (.35, 0, 0))
    ball(clay, (.122 * q, .64, .265), (.062, .13, .092), (-.35, 0, 0))
    ball(clay, (.082 * q, .77, -.36), (.070, .135, .135), (.2, 0, 0))
    ball(clay, (.066 * q, .745, -.215), (.056, .095, .13))
    ball(clay, (.105 * q, .64, -.315), (.066, .16, .13), (.45, 0, 0))
    x = .122 * q
    loft(clay, [(x * .8, .74, .27), (x * .92, .63, .265), (x, .53, .235), (x, .42, .25), (x, .30, .27), (x, .19, .285), (x, .11, .295), (x, .045, .325)],
         [(.060, .12), (.077, .118), (.069, .098), (.052, .068), (.036, .043), (.044, .052), (.035, .039), (.047, .053)])
    x = .125 * q
    loft(clay, [(x * .7, .78, -.35), (x * .86, .66, -.31), (x * .96, .54, -.275), (x, .44, -.355), (x, .36, -.44), (x, .295, -.488), (x, .20, -.478), (x, .11, -.465), (x, .045, -.435)],
         [(.060, .14), (.074, .147), (.066, .102), (.050, .070), (.035, .046), (.041, .054), (.034, .038), (.037, .040), (.046, .050)])
    for x, z, k in ((.122 * q, .335, 1), (.125 * q, -.425, .92)):
        # Big paws with long, spread toes.
        ball(clay, (x, .044, z + .005), (.056 * k, .046, .070))
        for w in TOES:
            # Each toe is a knuckle and a pad, with a gap on either side.
            ball(clay, (x + w * .032 * k, .036, z + (.066 if abs(w) < 1 else .044)), (.0165, .033, .038), (.35, w * .16, 0))
            ball(clay, (x + w * .0335 * k, .0215, z + (.100 if abs(w) < 1 else .074)), (.0168, .0225, .028))
    # Ears: tall, pointed and upright. A crescent in section, so the front is a real hollow.
    rings = []
    for i in range(9):
        t = i / 8
        w, d = .046 * (1 - t ** 1.9) ** .8 * (.86 + .34 * math.sin(math.pi * t ** .7)) + .003, .044 * (1 - t) + .008
        ring = [(w * math.cos(a), -d * math.sin(a) - .3 * d) for a in np.linspace(0, math.pi, 9)] + [(w * .97 * math.cos(a), -d * .52 * math.sin(a) - .3 * d + .004) for a in np.linspace(math.pi, 0, 9)[1:-1]]
        m = Matrix.Translation(H(.092 * q, .078, -.035)) @ Matrix.Rotation(-q * .30, 4, 'Z') @ Matrix.Rotation(q * .42, 4, 'Y') @ Matrix.Rotation(-.22, 4, 'X')
        rings.append([m @ V((u * q, t * .172 - .02, v)) for u, v in ring])
    skin_rings(clay, rings, flip=q < 0)

def near(p, line):
    """Distance from points to a line of points, and how far along the nearest place is."""
    best, where = np.full(len(p), 9.0), np.zeros(len(p))
    L = np.array(line)
    for i, (a, b) in enumerate(zip(L, L[1:])):
        d = b - a
        t = np.clip(((p - a) @ d) / (d @ d), 0, 1)
        r = np.linalg.norm(p - a - t[:, None] * d, axis=1)
        where = np.where(r < best, (i + t) / (len(L) - 1), where)
        best = np.minimum(best, r)
    return best, where


jaw = bmesh.new()
along(jaw, [(*H(0, y, z)[2:0:-1], a * HS, b * HS) for z, y, a, b in ((.035, -.088, .040, .020), (.085, -.098, .052, .023), (.15, -.096, .050, .024), (.225, -.086, .042, .023), (.30, -.076, .034, .022), (.345, -.067, .022, .015))])
FOLDS = [[(.026, .020, .325), (.040, .026, .275), (.052, .028, .225), (.062, .022, .180)], [(.038, -.008, .315), (.050, -.001, .265), (.062, -.001, .215), (.074, -.010, .165)], [(.045, -.026, .295), (.057, -.024, .250), (.068, -.027, .205), (.080, -.040, .160)]]
fine, fine_jaw = rounded(thing('fine', clay), 0.007 if DRAFT else 0.0038, 4), rounded(thing('fine_jaw', jaw), 0.005 if DRAFT else 0.003, 2)
for v in fine.data.vertices:
    lx, ly, lz = inside_head(v.co.x, v.co.z, -v.co.y)
    d = ((lx - .080) / .030) ** 2 + ((ly - .029 - (.130 - lz) * .28) / .015) ** 2 + ((lz - .130) / .042) ** 2
    if d < 9:
        k = .011 * math.exp(-d)
        v.co += V((-.86 * k, .50 * k, 0))
snout = [v for v in fine.data.vertices if -v.co.y > HZ + .08 and v.co.z > .6]
at = np.stack(inside_head(*np.array([(v.co.x, v.co.z, -v.co.y) for v in snout]).T), 1)
push = np.zeros(len(at))
for line in FOLDS:
    d, t = near(at, line)
    push += (np.exp(-((d - .011) / .006) ** 2) * .0045 - np.exp(-(d / .0045) ** 2) * .0070) * np.sin(np.pi * np.clip(t, 0, 1)) ** .6
for v, n, k in zip(snout, [v.normal.copy() for v in snout], push):
    v.co += n * float(k)
fine.data.update()
body, chin = light_copy(fine, 2150), light_copy(fine_jaw, 90)
say(f'body: {len(fine.data.polygons)} faces sculpted, {len(body.data.polygons)} kept a side')

# Fur: solid, pointed locks -----------------------------------------------------------------------------


def skin_tree():
    """Both halves of the light body, for finding the nearest place on its skin."""
    whole = body.copy()
    whole.data = body.data.copy()
    scene.collection.objects.link(whole)
    applied(whole, 'MIRROR', use_axis=(True, False, False), use_mirror_merge=True, merge_threshold=.0015)
    found = BVHTree.FromObject(whole, bpy.context.evaluated_depsgraph_get())
    bpy.data.objects.remove(whole)
    return found


KINDS = ('ink', 'back', 'side', 'pale', 'cream', 'spirit')


def weigh(p):
    """How strongly each bone holds a point of the body."""
    x, y, z = p
    if z < -.58 or (z < -.44 and y > .70):
        a = float(smooth(-.44, -.54, z))
        b, c = float(smooth(.72, .62, y)), float(smooth(.56, .44, y))
        return {'root': 1 - a, 't0': a * (1 - b), 't1': a * b * (1 - c), 't2': a * b * c}
    f = z + (y - .80) * .4
    c = float(smooth(-.14, .16, z))
    n, h = float(smooth(.28, .44, f)), float(smooth(.52, .63, f))
    w = {'root': 1 - c, 'chest': c * (1 - n), 'neck': c * n * (1 - h), 'head': c * n * h}
    S = 'L' if x > 0 else 'R'
    # Below the chest there is nothing but legs, so they hold their inner side too.
    out = 1 if y < .44 else float(smooth(.015, .075, abs(x)))
    if z > 0:
        leg, up, knee, foot = 'F' + S, out * float(smooth(.76, .57, y) * smooth(.05, .14, z) * (1 if y < .5 else smooth(.44, .35, z))), .53, .19
    else:
        leg, up, knee, foot = 'B' + S, out * float(smooth(.84, .62, y) * smooth(-.12, -.24, z)), .53, .30
    axis = np.interp(y, [.05, .19, .30, .53, .7], [.31, .285, .27, .235, .27]) if z > 0 else np.interp(y, [.05, .295, .36, .54, .7], [-.44, -.488, -.44, -.275, -.32])
    up *= 1 if z < 0 or y > .64 or y < .44 else float(smooth(.17, .10, math.hypot(abs(x) - (.122 if z > 0 else .125), z - axis)))
    low, end = float(smooth(knee + .06, knee - .06, y)), float(smooth(foot + .035, foot - .035, y))
    w = {k: v * (1 - up) for k, v in w.items()}
    w['u' + leg], w['l' + leg], w['p' + leg] = up * (1 - low), up * low * (1 - end), up * low * end
    return w


class Locks:
    def __init__(self):
        self.bm, self.w = bmesh.new(), []
        self.uv = self.bm.loops.layers.uv.new('UVMap')

    def lock(self, at, d, l, w, kind, lift=.25, hook=.12, thick=.42, by=None, within=None, cling=0.0, off=.011):
        """Roots a lock at the skin nearest to a point. It runs along `d`, lifts off, and its tip hooks up again.
        With `cling` it follows the curve of the body instead of standing straight off it."""
        hit, no, _, _ = tree.find_nearest(V(world(at)))
        a, no = game(hit), game(no)
        # Nothing grows on the ears, and the brush keeps to the tail.
        if (abs(a.x) > .04 and a.y > H(0, .112, 0)[1] and a.z > .58) or (within and not within(a)):
            return
        d, l, w = V(d).normalized(), l * 1.22 * rng.uniform(.8, 1.2), w * rng.uniform(.56, .80)
        if d.dot(no) < -.85:
            d = V((d.x, -1, 0))
        d = (d - no * d.dot(no)).normalized()
        x = d.cross(no).normalized()
        held = {by: 1} if by else weigh(a)
        sway = rng.uniform(-.34, .34)
        slot = KINDS.index(kind)
        u0, v0 = .75 + (slot % 2) / 8, 1 - (slot // 2 + 1) * 7 / 32
        put = lambda u, t: (u0 + (.06 + .88 * u) / 8, v0 + (.03 + .94 * t) * 7 / 32)
        path = {0: a}
        if cling:
            q, n = a, no
            for i in range(1, 21):
                e = (d - n * d.dot(n)).normalized()
                hit, n2, _, _ = tree.find_nearest(V(world(q + (e + x * sway * i / 20) * l / 20)))
                q, n = game(hit), game(n2)
                path[i / 20] = q + n * off
        lay = lambda c, t: c.lerp(c - (a + d * l * t) + path[min(path, key=lambda k: abs(k - t))], cling)
        ends = []
        for t, k in ((0, .5 if not cling else .08), (.34, 1), (.72, .62)):
            c = a - no * w * (.42 if t == 0 else .3 * (1 - t) * (1 - cling)) - d * w * .3 * (1 - t) + d * l * t + no * l * (lift * t + hook * (t ** 3)) + V((0, -l * .06 * t, 0)) + x * l * sway * t * t
            c = lay(c, t) - (no * .026 if cling and t == 0 else V())
            ends.append([(self.bm.verts.new(world(q)), put(u, t)) for q, u in ((c - x * w * k * .5, 0), (c + no * w * k * thick * (.35 if t == 0 else 1), .5), (c + x * w * k * .5, 1))])
        tip = (self.bm.verts.new(world(lay(a + d * l + no * l * (lift + hook) + V((0, -l * .06, 0)) + x * l * sway, 1))), put(.5, 1))
        self.w += [held] * 10
        faces = [(ends[0][2], ends[0][1], ends[0][0])]
        for i in range(3):
            j = (i + 1) % 3
            for r, s in zip(ends, ends[1:]):
                faces.append((r[i], r[j], s[j], s[i]))
            faces.append((ends[-1][i], ends[-1][j], tip))
        for f in faces:
            g = self.bm.faces.new([v for v, _ in f])
            g.smooth = True
            for loop, (_, uv) in zip(g.loops, f):
                loop[self.uv].uv = uv

    def clump(self, at, d, l, w, kind, **k):
        """A flat tuft of hair on each side: a broad lock with a shorter one over it."""
        k = {'lift': .02, 'hook': .03, 'thick': .2, 'cling': 1.0, **k}
        self.pair(at, d, l, w, kind, **k)
        self.pair((at[0], at[1] + w * .35, at[2] + .02), (d[0], d[1] + .12, d[2]), l * .72, w * .62, kind, **{**k, 'lift': k['lift'] + .03})

    def pair(self, at, d, *a, **k):
        for q in (-1, 1):
            self.lock((at[0] * q, *at[1:]), (d[0] * q, *d[1:]), *a, **k)

    def done(self, name):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        return thing(name, self.bm)


def collar(locks, z, y, rx, ry, n, l, w, kinds, lift, first=0.0, back=-1.0, **k):
    """A ring of locks round the neck, from the throat up to the nape. `kinds` runs the same way."""
    for i in range(n):
        t = (i + first) / (n - 1 + first)
        a = -math.pi / 2 + .12 + t * (math.pi - .3)
        s = 1 + .16 * math.sin(i * 5.1 + z * 40)
        locks.pair((math.cos(a) * rx, y + math.sin(a) * ry, z), (math.cos(a) * .35, -.75 + .55 * t, back), l * s, w, kinds[min(int(t * len(kinds)), len(kinds) - 1)], lift, **k)


# Hair: hundreds of overlapping strands, sculpted finely and printed onto the smooth mane below them.
def lie(p):
    """Which way the hair runs at a point."""
    if p.z < -.5 and (p.z < -.56 or p.y > .7):
        k = min(range(len(TAIL)), key=lambda i: (V(TAIL[i]) - p).length)
        a, b = TAIL[min(k, len(TAIL) - 2)], TAIL[min(k, len(TAIL) - 2) + 1]
        return (V(b) - V(a)).normalized()
    if inside_head(p.x, p.y, p.z)[2] > -.05:
        return V((p.x * 1.2, -.25, -1)).normalized()
    leg = float(smooth(.62, .46, p.y))
    drop = float(smooth(1.02, .74, p.y))
    front = float(smooth(.40, .56, p.z)) * float(smooth(.86, .72, p.y))
    return V((p.x * .5 * (1 - leg), -.12 - .85 * drop - .5 * front, (-1 + .45 * front) * (1 - leg * .85))).normalized()


def hem(y):
    """Where the mane ends, going back: far along the spine, but only to the front of the shoulder below."""
    return np.interp(y, [.48, .56, .64, .72, .80, .88, .96, 1.04], [.44, .37, .29, .20, .10, .00, -.08, -.14])


def coat_at(p):
    """How long and wide the strands are at a point, or nothing where the hair is short."""
    lx, ly, lz = (float(q) for q in inside_head(p.x, p.y, p.z))
    if p.z < -.5 and (p.z < -.56 or p.y > .7):
        return .26, .050, .022
    if p.z > .52 and lx > .045 and ly > .085 and lz > -.17:
        return None
    if lz > -.05 and p.y > .70:
        if ly > .055:
            return (.075, .024, .003) if lz < .06 else None
        return (.10, .028, .008) if lz < .035 else None
    if p.y < .50:
        return None
    deep = p.z - float(hem(p.y))
    if deep > 0:
        # The last of it lies flat: a raised tip would print a dark spot on the coat below.
        return min(.36, .15 + deep * .9), .078, .006 + .024 * float(smooth(.14, .30, deep))
    # Shorter and thinner hair past the hem carries the mane into the coat, and a crest of it runs on down the spine.
    if deep > -.13 and rng.random() < 1 + deep / .13:
        return .125 + deep * .4, .034, .004
    if abs(p.x) < .05 and p.y > .84 and -.46 < p.z:
        return .13, .036, .005
    return None


def fuzz_at(p):
    """The same for the short fur of the face, the hips and the legs."""
    lx, ly, lz = (float(q) for q in inside_head(p.x, p.y, p.z))
    if lz > -.05 and p.y > .66:
        bare = lz > .27 or ly > .10 or ly < -.07 or (lz > .09 and abs(ly - .026) < .020 and lx > .045)
        return None if bare else (.045, .0105, .0012)
    if p.z < -.5 and (p.z < -.56 or p.y > .7):
        return None
    if p.y < .64 and abs(p.x) > .04:
        return (.058, .015, .0012) if p.y > .15 else (.032, .011, .0010) if p.y > .055 else None
    return (.085, .021, .003) if p.z < hem(p.y) + .02 else None


class Hair:
    def __init__(self):
        self.skin = BVHTree.FromObject(fine, bpy.context.evaluated_depsgraph_get())
        self.v, self.f, self.k, self.n = [], [], [], []

    def strand(self, at, l, w, lift, tone, high, soft=1.0):
        """`soft` below 1 evens out its light and shade, for short fur."""
        hit, no, _, _ = self.skin.find_nearest(V(world(at)))
        p, no = game(hit), game(no)
        sway, steps, sides = (.75 * math.sin(p.z * 13 + p.y * 9) + rng.uniform(-.3, .3)) * soft, 11 if soft == 1 else 5, 8 if soft == 1 else 6
        base, root = len(self.v), (.40 + .4 * float(smooth(.06, -.10, at.z - hem(at.y))) if at.z > -.5 else .5) if soft == 1 else .92
        for i in range(steps + 1):
            t = i / steps
            d = lie(p)
            d = (d - no * d.dot(no)).normalized()
            x = d.cross(no).normalized()
            wide = w * .5 * min(1, .22 + 2.6 * t) * (1 - t ** 2.4) ** .8 + .0006
            c = p + no * (high + lift * t ** 1.6 - w * .30 * (1 - t) ** 3)
            for j in range(sides):
                a = j * TAU / sides
                self.v.append(world(c + x * math.cos(a) * wide + no * math.sin(a) * wide * .42))
                self.n.append(tuple(no))
                self.k.append(tone * (root + (1 + .42 * soft - root) * math.sin(math.pi * min(1, t * .9) ** 1.1) - .10 * t ** 4) * (1 + (.18 * math.sin(a) - .30 * (j % 2)) * soft))
            hit, n2, _, _ = self.skin.find_nearest(V(world(p + (d + x * sway * math.cos(t * 5)) * l / steps)))
            lx, ly, lz = inside_head(*game(hit))
            if lx > .045 and ly > .088 and -.17 < lz < .06:
                hit = V(world(p))
            p, no = game(hit), (no * .5 + game(n2) * .5).normalized()
        for i in range(steps):
            for j in range(sides):
                a, b = base + i * sides + j, base + i * sides + (j + 1) % sides
                self.f.append((a, b, b + sides, a + sides))
        self.f += [tuple(base + j for j in range(sides))[::-1], tuple(base + steps * sides + j for j in range(sides))]


hair = Hair()
spots, areas = [], []
for f in body.data.polygons:
    spots.append([game(body.data.vertices[i].co) for i in f.vertices])
    areas.append(f.area)
for gap, size, high, tries in ((.040, 1, .004, 9000), (.034, .60, .011, 9000), (.028, .34, .017, 9000)):
    # Broad strands first, then finer ones over them.
    taken = []
    for tri in rng.choices(spots, areas, k=tries):
        a, b = sorted((rng.random(), rng.random()))
        p = tri[0] * a + tri[1] * (b - a) + tri[2] * (1 - b)
        if any((p - q).length_squared < gap * gap for q in taken):
            continue
        how = coat_at(p)
        if how:
            taken.append(p)
            l, w, lift = how
            tone = rng.choice((.62, .84, .98, 1.06, 1.16, 1.40))
            # Only the mane itself is streaked. Over the pale coat the same streaks would look like blots.
            tone = tone if p.z > hem(p.y) + .02 and p.z > -.5 and p.y > .62 else 1 + (tone - 1) * .4
            hair.strand(p, l * size ** .6 * rng.uniform(.8, 1.2), w * size * rng.uniform(.8, 1.2), lift, tone, high + rng.uniform(0, .003))
# Short fur, kept even and close.
taken = {}
for tri in rng.choices(spots, areas, k=52000):
    a, b = sorted((rng.random(), rng.random()))
    p = tri[0] * a + tri[1] * (b - a) + tri[2] * (1 - b)
    how = fuzz_at(p)
    if not how:
        continue
    l, w, lift = how
    gap = w * .72
    cell = tuple(int(math.floor(q / .016)) for q in p)
    if any((p - q).length_squared < gap * gap for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1) for q in taken.get((cell[0] + i, cell[1] + j, cell[2] + k), ())):
        continue
    taken.setdefault(cell, []).append(p)
    hair.strand(p, l * rng.uniform(.75, 1.25), w * rng.uniform(.8, 1.2), lift, rng.uniform(.93, 1.07), rng.uniform(0, .0012), .34)
strands = bpy.data.meshes.new('strands')
strands.from_pydata(hair.v, [], hair.f)
strands = bpy.data.objects.new('strands', strands)
scene.collection.objects.link(strands)
bm = bmesh.new()
bm.from_mesh(strands.data)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(strands.data)
bm.free()
say(f'hair: {sum(len(f) == 8 for f in hair.f) // 2} long strands, {sum(len(f) == 6 for f in hair.f) // 2} short')

# The light copy swells to lie on top of the strands, so the mane has their lumps in its outline.
top = BVHTree.FromObject(strands, bpy.context.evaluated_depsgraph_get())
body.data.update()
swell = []
for v in body.data.vertices:
    n = v.normal
    lx, ly, lz = inside_head(*game(v.co))
    if lx > .045 and ly > .088 and -.17 < lz < .06:
        swell.append(None)
        continue
    hit, _, _, d = top.ray_cast(v.co + n * .05, -n, .06)
    swell.append(v.co + n * max(0, .05 - d) * .75 if hit is not None else None)
for v, c in zip(body.data.vertices, swell):
    if c is not None:
        v.co = (0 if v.co.x < .001 else c.x, c.y, c.z)

body.data.update()
tree = skin_tree()
fur = Locks()
# Real tufts only where they show against the sky or the ground: spine, cheeks, the mane's hem, elbows, thighs and tail.
for z, l in ((.56, .14), (.50, .16), (.44, .17), (.38, .18), (.32, .18), (.26, .18), (.20, .17), (.14, .16), (.08, .15), (.02, .14), (-.05, .12), (-.12, .11), (-.20, .10), (-.28, .09), (-.36, .09)):
    fur.lock((rng.uniform(-.02, .02), 1.2, z), (0, .02, -1), l * 1.05, .062, 'back' if z > -.1 else 'side', .06, hook=.03, thick=.22, cling=.8)
for z, l in ((.43, .15), (.33, .16), (.23, .16), (.13, .14), (.04, .12)):
    fur.pair((.065, 1.2, z), (.05, -.12, -1), l * 1.1, .058, 'back', .05, hook=.03, thick=.2, cling=.85)
for i in range(6):
    y = 1.0 - i * .044
    fur.pair((.3, y, float(hem(y)) + (.13, .08, .105)[i % 3]), (.02, -.18 - .075 * i, -1), .19, .074, 'back' if i < 8 else 'side', .012, hook=.02, thick=.16, cling=1.0)
for x, y, z, l, k in ((.06, .62, .48, .10, 'pale'), (.09, .62, .43, .10, 'pale')):
    fur.pair((x, y, z), (.05, -.6, -.9), l * 1.05, .060, k, .03, hook=.02, thick=.18, cling=.95)
for y, l, k in ((.045, .10, 'side'), (-.005, .13, 'side'), (-.055, .14, 'back'), (-.10, .12, 'back')):
    fur.clump(H(.2, y, -.055), (.30, y * 3 - .3, -.95), l * 1.15, .052, k, by='head', cling=.92)
    fur.pair(H(.2, y - .025, -.02), (.25, y * 3 - .5, -.95), l * .9, .046, k, .02, hook=.02, thick=.2, by='head', cling=1.0)
# Fur gathers round the foot of each ear.
for x, z in ((.066, .020), (.098, .032)):
    fur.pair(H(x, .098, z), ((x - .09) * 6, .35, -1), .062, .034, 'side', .10, hook=.05, thick=.2, by='head', cling=.5)
for t, l, w, kinds in ((.24, .14, .060, ('side', 'side', 'back')), (.38, .16, .062, ('side', 'back', 'back')), (.52, .17, .064, ('back', 'back', 'pale')), (.66, .18, .064, ('pale', 'pale', 'ink')), (.78, .17, .062, ('pale', 'ink', 'ink')), (.89, .15, .056, ('ink', 'ink', 'ink'))):
    k = t * (len(TAIL) - 1)
    j = min(int(k), len(TAIL) - 2)
    a, b = V(TAIL[j]), V(TAIL[j + 1])
    c, go = a.lerp(b, k - j), (b - a).normalized()
    up = V((1, 0, 0)).cross(go).normalized()
    up = up if up.z < 0 else -up
    soft = dict(lift=.03, hook=.03, thick=.22, cling=.75, within=lambda p: p.z < -.57 or p.y > .72)
    fur.lock(c + up * .2, go, l, w, kinds[0], **soft)
    fur.pair(c + V((.2, 0, 0)) + up * .05, go, l, w, kinds[1], **soft)
    fur.pair(c + V((.12, 0, 0)) - up * .16, go, l, w * .9, kinds[2], **soft)

mane = Locks()
for row, (z, y, rx, ry, l) in enumerate(((.28, .80, .15, .21, .22), (.36, .80, .15, .21, .24), (.44, .82, .14, .19, .24), (.51, .85, .125, .16, .21), (.57, .87, .11, .13, .17))):
    # A coat of black hair over the mane. Rings further forward lie over the ones behind.
    kinds = [('spirit', 'ink', 'ink')[(i + row) % 3] if i > 1 else 'ink' for i in range(12)]
    collar(mane, z, y, rx, ry, 12, l, .098, kinds, .02 + .012 * row, .5 * (row % 2), hook=.05, thick=.24, cling=.92, off=.016)
for i in range(13):
    mane.lock(((i % 3 - 1) * .022, 1.2, .54 - i * .060), (0, .1, -1), .24 - i * .009, .090, 'spirit' if i % 2 else 'ink', .10, hook=.07, thick=.26, cling=.7, off=.012)
fur_w, mane_w = fur.w, mane.w
fur, mane = fur.done('fur'), mane.done('mane')
say(f'fur: {len(fur_w) // 10} locks, and {len(mane_w) // 10} for the leader')


# Coat -------------------------------------------------------------------------------------------------
def vnoise(p):
    """Smooth noise from 0 to 1 for a whole list of points."""
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * (3 - 2 * f)
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                h = ((i[:, 0] + a) * 73856093) ^ ((i[:, 1] + b) * 19349663) ^ ((i[:, 2] + c) * 83492791)
                h = (h ^ (h >> 13)) * 1274126177 & 0x7fffffff
                r = ((h ^ (h >> 16)) & 0xffff) / 65535
                out = out + r * (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
    return out

def grain(p):
    """Which way the hair lies."""
    x, y, z = p.T
    leg = smooth(.62, .46, y)
    f = np.stack([np.zeros_like(x), np.full_like(x, -.3), -np.ones_like(x)], 1)
    f = f * (1 - leg)[:, None] + np.array([0, -1, -.12]) * leg[:, None]
    return f / np.linalg.norm(f, axis=1)[:, None]


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[:, None]

def tufts(p, seed=0):
    """Light and shade of painted strands: long, uneven, each lit along its middle and towards its tip."""
    x, y, z = p.T
    ax = np.abs(x)
    n1, n2 = vnoise(p * 17 + seed) - .5, vnoise(p * 23 + 40 + seed) - .5
    _, ly, lz = inside_head(x, y, z)
    fore = z > 0
    mid = np.where(fore, np.interp(y, [.05, .19, .30, .53, .7], [.31, .285, .27, .235, .27]), np.interp(y, [.05, .295, .36, .54, .7], [-.44, -.488, -.44, -.275, -.32]))
    leg, face = smooth(.60, .50, y) * (z > -.56), smooth(-.12, -.04, lz)
    total = np.zeros(len(p))
    for along, across, L, W, k in (
        (-z - .3 * y, np.arctan2(y - .77, ax) * .16, .15, .020, (1 - leg) * (1 - face) * .6),
        (-y, np.arctan2(ax - np.where(fore, .122, .125), z - mid) * .045, .13, .013, leg * smooth(.05, .14, y) * .6),
        (-lz - .15 * ly, np.arctan2(ly, ax) * .09, .085, .0085, face * smooth(.30, .08, lz) * .6),
    ):
        # Every strand starts at its own place, so no rows show.
        u = across / W + n2 * 1.6 + n1 * .8
        c = np.floor(u)
        t = along / L + n1 * .5 + np.modf(np.abs(np.sin(c * 12.9898) * 43758.5453))[0]
        t = t - np.floor(t)
        side = np.abs(u - c - .5) * 2
        fade = smooth(0, .12, t) * smooth(1, .93, t)
        total += k * fade * ((1 - side) * (.10 + .16 * t) - smooth(.72, 1, side) * (.10 + .16 * t))
    return total * (1 - smooth(.085, .10, ly) * smooth(-.12, -.10, lz))


def coat(o, tint, extra=None, normals=None):
    """Paints every point of a sculpt."""
    me = o.data
    n = len(me.vertices)
    raw, nor = np.empty(n * 3), np.empty(n * 3)
    me.vertices.foreach_get('co', raw)
    me.vertex_normals.foreach_get('vector', nor)
    p, m = (np.stack([q[0::3], q[2::3], -q[1::3]], 1) for q in (raw, nor))
    if normals is not None:
        m = np.array(normals)
    f = grain(p)
    # Broad, soft brush strokes along the lie of the hair.
    q = p - f * ((p * f).sum(1) * .93)[:, None]
    hair = np.clip((vnoise(q * 46) * .6 + vnoise(q * 95 + 9) * .4 - .5) * 1.5 + .5, 0, 1)
    c = tint(p, m, hair)
    if o is strands:
        c = c * ((1 + (vnoise(q * 190 + 5) - .5) * .6))[:, None]
    c = c * (1 + (hair - .5) * .4 * smooth(HZ + .2, HZ + .1, p[:, 2]))[:, None]
    if o is fine:
        c = c * (1 + tufts(p) * .8)[:, None]
    if extra is not None:
        c = c * np.array(extra)[:, None]
    # Light from above, painted in.
    c = c * (.86 + .2 * smooth(-.6, .9, m[:, 1]))[:, None]
    col = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
    col.data.foreach_set('color', np.hstack([np.clip(c, 0, 1), np.ones((n, 1))]).ravel())


C = {k: np.array(srgb(v)[:3]) for k, v in dict(back=BACK, side=SIDE, pale=PALE, cream=CREAM, ink=INK, leg=LEG, teal=TEAL, umber=UMBER, mane=MANE, rust=RUST, gum='#451a1c', nose='#121519').items()}


def wolf_tint(p, m, hair):
    x, y, z = p.T
    ax = np.abs(x)
    rag = (hair - .5) * .11
    lx, ly, lz = inside_head(x, y, z)
    face = smooth(-.08, .0, lz) * smooth(-.15, -.12, ly)
    # Pale taupe behind; a mane that sinks from grey to deep umber below; long cream legs.
    c = mix(np.tile(C['side'], (len(p), 1)), C['mane'], smooth(-.09, .04, z - hem(y) + rag * .7))
    c = mix(c, C['umber'], smooth(.84, .62, y + rag) * smooth(-.03, .06, z - hem(y) + rag * .4) * .85)
    c = mix(c, C['rust'], smooth(.74, .60, y + rag) * smooth(.02, -.06, z - hem(y)) * smooth(-.24, -.12, z) * .55)
    c = mix(c, C['rust'], smooth(.77, .69, y + rag) * smooth(-.36, -.24, z) * smooth(.04, -.06, z) * .8)
    leg = smooth(.62, .48, y + rag)
    c = mix(c, C['leg'], leg)
    c = mix(c, C['rust'], leg * np.maximum(smooth(-.05, -.75, m[:, 2]), smooth(-.2, -.8, m[:, 0] * np.sign(x)) * .7) * smooth(.06, .16, y) * smooth(.2, .55, hair) * .9)
    c = mix(c, C['side'], smooth(.36, .56, y + rag) * leg * .7)
    c = mix(c, C['cream'], smooth(.14, .06, y) * .45)
    # Dark gaps between the toes, and a stain of earth round the claws.
    fore = z > 0
    ahead, off = z - np.where(fore, .335, -.425), (ax - np.where(fore, .122, .125)) / np.where(fore, .0325, .030)
    c = mix(c, C['umber'], smooth(.10, .07, y) * smooth(.040, .062, ahead) * np.exp(-((off - np.clip(np.round(off), -1, 1)) / .13) ** 2) * .9)
    c = mix(c, C['rust'], smooth(.07, .03, y) * smooth(.085, .115, ahead) * .5)
    tail = np.maximum(smooth(-.46, -.54, z) * smooth(.70, .74, y), smooth(-.58, -.60, z))
    c = mix(c, C['side'], tail)
    c = mix(c, C['umber'], tail * smooth(.72, .50, y + rag) * .8)
    c = mix(c, C['ink'], tail * smooth(.48, .36, y + rag * .5))
    # Face: grey crown and bridge fading, not cut, into pale cheeks and muzzle.
    c = mix(c, C['side'], face)
    c = mix(c, C['back'], face * smooth(.05, .09, ly + rag * .25) * .75)
    low = np.interp(lz, [-.05, .05, .12, .18, .28, .38], [-.045, -.03, -.012, .008, .014, .010])
    c = mix(c, C['cream'], face * smooth(.020, -.020, ly + rag * .25 - low) * .95)
    c = mix(c, C['back'], face * smooth(.026, .006, lx + rag * .08) * smooth(.10, .16, lz) * smooth(.01, .03, ly) * .7)
    for at, size, k in (((.050, .078, .115), (.024, .016, .026), .55), ((.082, .000, .115), (.026, .014, .03), .6)):
        # Pale fur above and below each eye.
        d = np.linalg.norm((np.stack([lx, ly, lz], 1) - np.array(at)) / np.array(size), axis=1)
        c = mix(c, C['pale'], face * smooth(1.5, .5, d) * k)
    # A dark mask runs from the inner corner of the eye out under the ear, with a stroke over the brow.
    at = np.stack([lx, ly, lz], 1)
    d, t = near(at, [(.058, .006, .200), (.072, .022, .158), (.082, .031, .125), (.104, .042, .070), (.122, .040, .0)])
    c = mix(c, C['umber'], face * smooth(1.25, .35, d / (.010 + .012 * np.sin(np.pi * np.clip(t, 0, 1))) + (hair - .5) * .5) * .88)
    d, t = near(at, [(.020, .060, .185), (.050, .074, .150), (.088, .078, .095), (.110, .070, .03)])
    c = mix(c, C['umber'], face * smooth(1.3, .3, d / .0085 + (hair - .5) * .7) * .55)
    # The sides of the muzzle darken under the bridge, and the cheeks run back into the mane.
    c = mix(c, C['back'], face * smooth(.020, .036, lx) * smooth(.004, .022, ly - (.34 - lz) * .05) * smooth(.16, .20, lz) * .6)
    c = mix(c, C['mane'], face * smooth(.05, -.03, lz + rag * .5) * .8)
    c = mix(c, C['umber'], smooth(-.03, -.085, ly + rag * .5) * smooth(.12, .02, lz) * smooth(-.10, -.04, lz) * .75)
    # Folds of the snarl, from the nose back towards the eye.
    for line in FOLDS:
        d, t = near(np.stack([lx, ly, lz], 1), line)
        c = mix(c, C['umber'], smooth(1.3, .3, d / (.001 + .0060 * np.sin(np.pi * np.clip(t, 0, 1)))) * .9)
    ear = smooth(.092, .110, ly) * smooth(.055, .015, lz) * smooth(-.115, -.095, lz) * smooth(.045, .06, lx)
    c = mix(c, C['back'], ear)
    c = mix(c, C['ink'], ear * smooth(.165, .205, ly))
    # The hollow: a pale lining with a dark rim, dark again towards the tip.
    off, up = np.abs(lx - .092 - (ly - .078) * .30), np.clip((ly - .085) / .135, 0, 1)
    hollow = ear * smooth(.1, .35, m[:, 2])
    wide = .032 * (1 - up ** 2) * (.86 + .3 * np.sin(np.pi * up ** .7)) + .001
    c = mix(c, C['ink'], hollow * .85)
    c = mix(c, C['pale'], hollow * smooth(1, .6, off / wide) * smooth(.80, .35, up) * .95)
    # Mouth and nose.
    c = mix(c, C['gum'], smooth(.165, .19, lz) * smooth(-.4, -.75, m[:, 1]) * smooth(-.040, -.046, ly) * smooth(.046, .038, lx) * smooth(.335, .30, lz))
    c = mix(c, C['ink'], smooth(.150, .165, lz) * smooth(.0125, .006, np.abs(ly - np.interp(lz, [.15, .175, .21, .28, .34, .37], [-.098, -.080, -.060, -.058, -.058, -.042]))))
    d = np.linalg.norm((at - np.array((.076, -.086, .150))) / np.array((.03, .022, .030)), axis=1)
    c = mix(c, C['ink'], smooth(1.2, .5, d + (hair - .5) * .4) * .95)
    c = mix(c, C['nose'], smooth(.364, .369, lz + (ly - .01) * .45) * smooth(-.024, -.016, ly))
    return c


def jaw_tint(p, m, hair):
    _, _, lz = inside_head(*p.T)
    c = mix(np.tile(C['cream'], (len(p), 1)), C['back'], smooth(.27, .15, lz + (hair - .5) * .08))
    c = mix(c, C['umber'], np.maximum(smooth(.16, .07, lz + (hair - .5) * .08) * .85, smooth(-.45, -.95, m[:, 1]) * .5))
    c = mix(c, C['ink'], smooth(-.30, .10, m[:, 1]))
    return mix(c, C['gum'], smooth(.6, .85, m[:, 1]))


coat(fine, wolf_tint)
coat(strands, wolf_tint, hair.k, hair.n)
coat(fine_jaw, jaw_tint)


def region(co):
    y, z = co.z, -co.y
    if z > .60 and y > .70:
        return 'head'
    if z < -.58 or (z < -.47 and y > .72):
        return 'tail'
    if y < .5 and (z < -.15 or z > .15):
        return 'hind' if z < 0 else 'fore'
    return 'fore torso' if z > .02 else 'hind torso'


open_studio(0.42)
atlas = bpy.data.images.new('wolf', SIZE, SIZE, alpha=True)
for o in (fine, fine_jaw, strands):
    o.data.materials.append(press.ink)
for o, (u0, v0, du, dv) in ((body, (0, .1, .74, .9)), (chin, (0, 0, .3, .095))):
    # Cut into parts first, so they pack tightly. The head gets more room than its size would earn.
    bm = bmesh.new()
    bm.from_mesh(o.data)
    part = {f: region(f.calc_center_median()) if o is body else 0 for f in bm.faces}
    bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len({part[f] for f in e.link_faces}) > 1])
    bm.to_mesh(o.data)
    bm.free()
    pick(o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.003, area_weight=0.2)
    bpy.ops.object.mode_set(mode='OBJECT')
    uvs = o.data.uv_layers.active.data
    for f in o.data.polygons:
        if o is body and region(f.center) == 'head':
            for i in f.loop_indices:
                uvs[i].uv = uvs[i].uv * 1.7
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, margin=0.004)
    bpy.ops.object.mode_set(mode='OBJECT')
    for q in o.data.uv_layers.active.data:
        q.uv = (u0 + .003 + q.uv[0] * (du - .006), v0 + .003 + q.uv[1] * (dv - .006))
    slot = bpy.data.materials.new('slot')
    if slot.node_tree is None:
        slot.use_nodes = True
    t = slot.node_tree.nodes.new('ShaderNodeTexImage')
    t.image = atlas
    slot.node_tree.nodes.active = t
    o.data.materials.append(slot)
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 4 if DRAFT else 24

# The tufts stay out of it: where one dips into the skin it would leave a dark blot.
mane.hide_render = fur.hide_render = True
for i, (o, src, reach) in enumerate(((body, (fine, strands), .024), (chin, (fine_jaw,), .008))):
    pick(*src, o)
    bpy.ops.object.bake(type='EMIT', margin=6, use_clear=i == 0, use_selected_to_active=True, cage_extrusion=reach, max_ray_distance=reach * 3.4)

mane.hide_render = fur.hide_render = False
say('coat painted')
page = np.array(atlas.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)
say(f'missed by the paint: {(page[..., 3] < .35).mean():.0%} of the page, most of it empty')
# Where the paint missed the skin it would print black, so colour is carried in from round about.
page[..., :3] = press.bleed(page)[..., :3]
page[..., 3] = 1
srgb_byte = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def strip(slot, stops):
    """One lock laid flat, root at the bottom: a clean run of colour, a lit ridge and a few brushed strands."""
    w, h = SIZE // 8, SIZE * 7 // 32
    t, u = np.meshgrid(np.linspace(0, 1, h), np.linspace(0, 1, w), indexing='ij')
    at = [k for k, _ in stops]
    cs = np.array([srgb_byte(c) for _, c in stops])
    strand = vnoise(np.stack([u.ravel() * 9 + slot * 9, t.ravel() * 1.3, np.full(t.size, slot * 3.7)], 1)).reshape(t.shape)
    fine_lines = vnoise(np.stack([u.ravel() * 34 + slot * 5, t.ravel() * 2.2, np.full(t.size, slot * 1.9)], 1)).reshape(t.shape)
    strand = strand * .35 + fine_lines * .65
    k = np.clip(t + (strand - .5) * .22, 0, 1)
    rgb = np.stack([np.interp(k, at, cs[:, i]) for i in range(3)], -1)
    rgb *= (.90 + .16 * np.exp(-((u - .5) / .16) ** 2) * (slot == 5) + (strand - .5) * (.8 if slot == 5 else .45))[..., None]
    x, y = SIZE * 3 // 4 + slot % 2 * w, SIZE - (slot // 2 + 1) * h
    page[y:y + h, x:x + w, :3] = np.clip(rgb, 0, 1)


for i, stops in enumerate((
    [(0, '#1a1411'), (.5, INK), (1, '#40352d')],
    [(0, '#665c51'), (.5, MANE), (1, '#83796d')],
    [(0, '#a79e92'), (.4, SIDE), (1, '#a0968a')],
    [(0, '#5f5449'), (.5, '#5a4e43'), (1, '#4a3e34')],
    [(0, '#a89c8a'), (.4, CREAM), (1, '#f3ecdf')],
    [(0, '#12171d'), (.52, INK), (.70, '#1b5f63'), (.84, TEAL), (1, '#8ff7e6')],
)):
    strip(i, stops)


def dab(slot, colours):
    """A small plain patch at the foot of the page: colours run from left to right."""
    n = SIZE // 16
    x, y = SIZE * 3 // 4 + slot % 4 * n, slot // 4 * n
    ramp = np.linspace(0, len(colours) - 1, n)
    cs = np.array([srgb_byte(c) for c in colours])
    page[y:y + n, x:x + n, :3] = np.stack([np.interp(ramp, range(len(colours)), cs[:, i]) for i in range(3)], -1)[None]


dab(0, ['#f0e7a0', '#d2b93a', '#94821f', '#3a3210'])
dab(1, ['#cfc6ab', '#fffdf2'])
dab(2, ['#2a2725', '#6d6862'])
dab(3, ['#0a0b0d', '#0a0b0d'])
dab(4, ['#7a2a33', '#a8484f'])
spot = lambda slot, t=.5, s=.5: (.75 + (slot % 4 + .12 + .76 * t) / 16, (slot // 4 + .12 + .76 * s) / 16)
atlas.pixels.foreach_set(page.ravel())
atlas.update()

def mirrored(o):
    applied(o, 'MIRROR', use_axis=(True, False, False), use_mirror_merge=True, merge_threshold=.0015)
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    return o


mirrored(body)
mirrored(chin)
bits, bone_of = bmesh.new(), []
bits_uv = bits.loops.layers.uv.new('UVMap')


def bit(make, slot, bone, tone=lambda c: .5):
    """Adds a small plain part held by one bone."""
    n, m = len(bits.verts), len(bits.faces)
    make()
    bits.verts.ensure_lookup_table()
    bits.faces.ensure_lookup_table()
    bone_of.extend([bone] * (len(bits.verts) - n))
    for f in bits.faces[m:]:
        f.smooth = True
        for l in f.loops:
            l[bits_uv].uv = spot(slot, max(0, min(1, tone(l.vert.co))))


def spike(p, d, r, l, seg=5):
    d = V(d).normalized()
    a = d.orthogonal().normalized()
    b = d.cross(a)
    ring = [bits.verts.new(world(V(p) + (a * math.cos(i * TAU / seg) + b * math.sin(i * TAU / seg)) * r)) for i in range(seg)]
    end = bits.verts.new(world(V(p) + d * l))
    for i in range(seg):
        bits.faces.new((ring[(i + 1) % seg], ring[i], end)[::-1])


def fang(p, d, r, l, seg=6):
    """A long tooth that bends back to a fine point."""
    d = V(d).normalized()
    a = V((1, 0, 0))
    b = d.cross(a).normalized()
    back = V((0, 0, -1))
    rings = [[bits.verts.new(world(V(p) + d * l * t + back * l * .22 * t * t + (a * math.cos(i * TAU / seg) + b * math.sin(i * TAU / seg)) * r * k)) for i in range(seg)] for t, k in ((0, 1), (.45, .78), (.78, .40))]
    tip = bits.verts.new(world(V(p) + d * l + back * l * .22))
    fs = [bits.faces.new((m[i], m[(i + 1) % seg], n[(i + 1) % seg], n[i])) for m, n in zip(rings, rings[1:]) for i in range(seg)]
    fs += [bits.faces.new((rings[-1][i], rings[-1][(i + 1) % seg], tip)) for i in range(seg)]
    bmesh.ops.recalc_face_normals(bits, faces=fs)


for q in (-1, 1):
    # Small amber eyes, slanted, each with a round pupil. They lie just off the skin.
    e, look, _, _ = tree.find_nearest(V(world(H(.079 * q, .0285, .130))))
    e, look = game(e), game(look)
    out = V((.60 * q, .44, -.72))
    out = (out - look * out.dot(look)).normalized()
    top = look.cross(out)
    top = top if top.y > 0 else -top

    def patch(pts, off, rise):
        def lay(p, k):
            at, no, _, _ = tree.find_nearest(V(world(p)))
            return bits.verts.new(at + no * k)
        c = lay(e + out * .001 + top * .0005, off + rise)
        ring = [lay(e + out * a + top * b, off) for a, b in pts]
        for i in range(len(ring)):
            f = bits.faces.new((ring[i], ring[(i + 1) % len(ring)], c))
            f.normal_update()
            if f.normal.dot(V(world(look))) < 0:
                f.normal_flip()
    # A dark lid all round, drawn out towards the nose and the cheek, then the eye on top of it.
    bit(lambda: patch([(-.031, -.0092), (-.022, -.0036), (-.011, .0042), (.002, .0066), (.014, .0068), (.028, .0056), (.019, -.0030), (.012, -.0050), (.001, -.0076), (-.014, -.0083)], .0012, .0014), 3, 'head')
    bit(lambda: patch([(-.022, -.0058), (-.011, .0016), (.002, .0038), (.013, .0040), (.021, .0034), (.013, -.0034), (.001, -.0060), (-.013, -.0066)], .0025, .0025), 0, 'head', lambda co: min(1, (co - V(world(e))).length / .024))
    bit(lambda: patch([(math.cos(i * TAU / 7) * .0040 + .001, math.sin(i * TAU / 7) * .0046 - .0008) for i in range(7)], .0056, .0004), 3, 'head')
    # Fangs above and below, then smaller teeth.
    bit(lambda: fang(H(q * .0290, -.050, .310), (q * .13, -1, .10), .0092, .062), 1, 'head')
    for z, x, l, r in ((.335, .017, .022, .0055), (.27, .040, .028, .0070), (.24, .043, .030, .0074), (.21, .046, .030, .0074), (.18, .049, .026, .007)):
        bit(lambda: spike(H(q * x, -.052, z), (q * .06, -1, 0), r, l), 1, 'head')
    for z, x, l, r in ((.338, .020, .036, .0075), (.27, .030, .020, .006), (.24, .034, .022, .0065), (.21, .038, .022, .0065)):
        bit(lambda: spike(H(q * x, -.062, z), (q * .12, 1, .15), r, l), 1, 'jaw')
    for x, z, leg, k in ((.122, .335, 'F', 1), (.125, -.425, 'B', .92)):
        for w in TOES:
            bit(lambda: spike((x * q + w * .0335 * k, .029, z + (.116 if abs(w) < 1 else .090)), (w * .04, -.50, 1), .0112, .056, 5), 2, f'p{leg}{"L" if q > 0 else "R"}')
bit(lambda: ball(bits, H(0, -.076, .22), (.030, .006, .09), (DIP, 0, 0), detail=1), 4, 'jaw')

rig = bpy.data.objects.new('rig', bpy.data.armatures.new('rig'))
scene.collection.objects.link(rig)
pick(rig)
bpy.ops.object.mode_set(mode='EDIT')
for name, parent, at in BONES:
    b = rig.data.edit_bones.new(name)
    b.head = world(at)
    b.tail = V(world(at)) + V((0, 0, .05))
    if parent:
        b.parent = rig.data.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
mat = final_material('wolf', atlas)
def hold(o, weights):
    """Ties a mesh to the bones: one table of weights for each point."""
    o.data.materials.clear()
    o.data.materials.append(mat)
    g = {n: o.vertex_groups.new(name=n) for n, _, _ in BONES}
    for v, w in zip(o.data.vertices, weights):
        for k, s in w.items():
            if s > .004:
                g[k].add([v.index], s, 'REPLACE')
    o.parent = rig
    o.modifiers.new('rig', 'ARMATURE').object = rig

hold(body, [weigh(game(v.co)) for v in body.data.vertices])
hold(chin, [{'jaw': 1}] * len(chin.data.vertices))
small = thing('bits', bits)
hold(small, [{b: 1} for b in bone_of])
hold(fur, fur_w)
hold(mane, mane_w)
pick(chin, small, fur, body)
bpy.ops.object.join()
body.name = body.data.name = 'wolf'
uvs, lit = body.data.uv_layers.active.data, {}
for l in body.data.loops:
    u, v = uvs[l.index].uv
    if u > .75 and v > .35:
        lit[l.vertex_index] = tree.find_nearest(body.data.vertices[l.vertex_index].co)[1]
body.data.normals_split_custom_set_from_vertices([lit.get(v.index, v.normal) for v in body.data.vertices])
for o in (fine, fine_jaw, strands):
    bpy.data.objects.remove(o)
tris = {o.name: sum(len(f.vertices) - 2 for f in o.data.polygons) for o in (body, mane)}
zs = [v.co.z for v in body.data.vertices]
pick(body, mane, rig)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=88, export_animations=False, export_skins=True, export_yup=True)
say(f'saved: {tris} triangles, bottom {min(zs):.3f}, top {max(zs):.3f}')
