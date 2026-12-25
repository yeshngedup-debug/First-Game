"""Tools for sculpting weapons and other slender things: bars, thin sheets, blades with their edges, tassels. Shared by arms.py and armory.py.

Everything stands upright: z runs towards the tip, the flat side faces y, and the hand closes a little above zero. Metres.
"""
import math
import random

import bmesh
from mathutils import Matrix, Vector

from kit import ball, box, put, tube

V, PI = Vector, math.pi
# Sculpted six times over, so the brush strokes in kit.py suit them.
K = 6


def bar(kind, pts, rad, sides=6, flat=1.0, up=V((0, 1, 0))):
    tube(kind, [V(p) * K for p in pts], [r * K for r in rad], sides, flat, None, up)


def both(kind, pts, rad, sides=6, flat=1.0, up=V((0, 1, 0))):
    """The same bar on the left and on the right."""
    for q in (1, -1):
        bar(kind, [(q * p[0], p[1], p[2]) for p in pts], rad, sides, flat, up)


def bead(kind, c, r, size=(1, 1, 1), fine=2):
    ball(kind, V(c) * K, r * K, size, fine)


def slat(kind, c, size, turn=0.0, about=(0, 0, 0), w=0.0006, top=(1, 1)):
    """A flat stick, turned in its own plane round a point."""
    m = Matrix.Translation(V(about) * K) @ Matrix.Rotation(turn, 4, 'Y') @ Matrix.Translation(-V(about) * K)
    box(kind, V(c) * K, tuple(s * K for s in size), top, w * K, m)


def sheet(kind, rows, thick):
    """A thin sheet through rows of points, closed at the back `thick` further along y."""
    bm = bmesh.new()
    a = [[bm.verts.new(V(p) * K) for p in r] for r in rows]
    b = [[bm.verts.new((V(p) + V((0, thick, 0))) * K) for p in r] for r in rows]
    for g, turned_ in ((a, False), (b, True)):
        for r, s in zip(g, g[1:]):
            for i in range(len(r) - 1):
                f = (r[i], r[i + 1], s[i + 1], s[i])
                bm.faces.new(f[::-1] if turned_ else f)
    n = len(rows[0]) - 1
    for j in range(len(rows) - 1):
        for i in (0, n):
            bm.faces.new((a[j][i], a[j + 1][i], b[j + 1][i], b[j][i]))
    for i in range(n):
        for j in (0, len(rows) - 1):
            bm.faces.new((a[j][i], a[j][i + 1], b[j][i + 1], b[j][i]))
    put(kind, bm)


def turned(kind, path, sides=8, at=(0, 0), flat=1.0):
    """Something round about the long axis."""
    bar(kind, [(at[0], at[1], z) for z, _ in path], [r for _, r in path], sides, flat)


def tuft(kind, z, rows, n, r, seed, at=(0, 0)):
    """Hair or silk hanging round the long axis: a soft bell with single locks standing out of it."""
    o = V((at[0], at[1], 0))
    bar(kind, [o + V((0, 0, z - d)) for d, _ in rows], [q for _, q in rows], 12)
    q, c = random.Random(seed), rows
    for i in range(n):
        a = i * math.tau / n + q.uniform(-.1, .1)
        d = V((math.cos(a), math.sin(a), 0))
        pts = [o + d * (w * q.uniform(.90, 1.10)) + V((0, 0, z - h * (1 + .16 * q.random() * (h > .05)))) for h, w in c]
        bar(kind, pts, [r * k for k in (.6, 1, 1, .8, .15)][:len(pts) - 1] + [r * .08], 4, 1, d.cross(V((0, 0, 1))))


def bob(z, x=0.0, cord='cord', jade='jade', cap='gold', silk='silk', long=.080):
    """A jade bead and a silk tassel on a cord."""
    bar(cord, [(x, 0, z), (x, 0, z - .040)], [.0016, .0016], 5)
    bead(jade, (x, 0, z - .046), .0085, (1, 1, .9))
    turned(cap, [(z - .054, .0035), (z - .056, .0062), (z - .066, .0062), (z - .068, .0040)], at=(x, 0))
    tuft(silk, z - .066, [(0, .0050), (.012, .0072), (long * .56, .0078), (long, .0088)], 9, .0022, 3, (x, 0))


def eased(pts, n=4):
    """More points between those given, on a soft curve through them all. Works for places and for plain numbers."""
    out = []
    for i in range(len(pts) - 1):
        a, b, c, d = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for k in range(n):
            t = k / n
            f = lambda a, b, c, d: .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
            out.append(tuple(f(*q) for q in zip(a, b, c, d)) if hasattr(b, '__len__') else f(a, b, c, d))
    return out + [pts[-1]]


def wrap(kind, z0, z1, r, thick=.0018, every=.024, flat=1.0):
    """Cord wound crosswise about a grip."""
    n = max(12, round((z1 - z0) / every * 8))
    for s in (1, -1):
        pts = []
        for i in range(n + 1):
            z = z0 + (z1 - z0) * i / n
            a = s * (z - z0) / every * PI
            q = r(z) if callable(r) else r
            pts.append(V((math.cos(a) * q, math.sin(a) * q * flat, z)))
        bar(kind, pts, [thick] * (n + 1), 4, 1, V((.1, .2, .97)).normalized())


def course(fn, n, lo=0.0, hi=1.0):
    """Places along a line in the flat, x and z, each with the angle at which the line leans over there."""
    out = []
    for i in range(n + 1):
        t = lo + (hi - lo) * i / n
        a, b = fn(max(lo, t - 1e-3)), fn(min(hi, t + 1e-3))
        c = fn(t)
        out.append((t, c[0], c[1], math.atan2(b[0] - a[0], b[1] - a[1])))
    return out


def blade(rows, kinds, back=None):
    """A blade out of cross sections. A row is (x, z, lean, across, thick): places across the blade, and how far the steel stands out there
    on either side. `kinds` names the paint of each strip between two of those places; `back` that of a blunt edge."""
    def at(row, i, side):
        x, z, a, xs, ys = row
        return V((x + math.cos(a) * xs[i], side * ys[i], z - math.sin(a) * xs[i])) * K
    for side in (1, -1):
        for i, kind in enumerate(kinds):
            bm = bmesh.new()
            vs = [[bm.verts.new(at(r, j, side)) for j in (i, i + 1)] for r in rows]
            for a, b in zip(vs, vs[1:]):
                bm.faces.new((a[0], a[1], b[1], b[0]))
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            bm.normal_update()
            bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f.normal.y * side < 0])
            put(kind, bm, None, tidy=False)
    if back:
        for i, out in ((0, -1), (len(kinds), 1)):
            if all(r[4][i] < 1e-6 for r in rows):
                continue
            bm = bmesh.new()
            vs = [[bm.verts.new(at(r, i, s)) for s in (1, -1)] for r in rows]
            for a, b in zip(vs, vs[1:]):
                bm.faces.new((a[0], a[1], b[1], b[0]))
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            bm.normal_update()
            bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f.normal.x * out < 0])
            put(back, bm, None, tidy=False)


def double(rows, t=.0075, groove=.16, kinds=('edge', 'steel', 'groove', 'steel', 'edge')):
    """Cross sections of a blade that cuts on both sides. A row is (x, z, lean, half its width, how thick against the root, groove open 0..1)."""
    out = []
    for x, z, a, w, k, g in rows:
        q = groove * w
        out.append((x, z, a, (-w, -w * .70, -q * 1.4, q * 1.4, w * .70, w), (0, t * k * .60, t * k * (1 - .45 * g), t * k * (1 - .45 * g), t * k * .60, 0)))
    blade(out, kinds)


def single(rows, t=.0085, kinds=('steel', 'steel', 'edge'), back='steel'):
    """Cross sections of a blade with one edge, on the side of -x where the knuckles are. A row is (x, z, lean, to the back, to the edge, how thick)."""
    out = []
    for x, z, a, spine, edge, k in rows:
        w = spine + edge
        out.append((x, z, a, (spine, spine - w * .30, spine - w * .72, -edge), (t * k * .70, t * k, t * k * .55, 0)))
    blade(out, kinds, back)


def curls(kind, path, r=.0011, size=.007, every=4, flat=.6):
    """A vine along a path, given as points, with a curl every few of them, turn and turn about."""
    n = len(path)
    r *= 1.45
    bar(kind, path, [r * (1.1 - .6 * i / n) for i in range(n)], 4, flat)
    for j, i in enumerate(range(1, n - 1, every)):
        s = 1 if j % 2 else -1
        p, d = V(path[i]), (V(path[i + 1]) - V(path[i - 1])).normalized()
        e = V((d.z, 0, -d.x)) * s
        pts = []
        for k in range(8):
            a = -PI / 2 + k * .80
            q = size * (1 - k * .105)
            pts.append(p + e * (size + math.sin(a) * q) + d * (math.cos(a) * q))
        bar(kind, pts, [r * (1 - k * .10) for k in range(8)], 4, flat)


def plume(kind, base, way, long, wide, bend=0.0, thick=.0010, quill=None, eye=None, tip=1.0):
    """A feather in the flat of the weapon, from its root the given way, bent sideways towards its end."""
    way = V(way).normalized()
    side = V((way.z, 0, -way.x))
    rows = []
    for t, w in ((0, .10), (.12, .55), (.30, .88), (.55, 1.0), (.78, .86), (.92, .50 * tip), (1, .03)):
        c = V(base) + way * long * t + side * bend * t * t
        rows.append([tuple(c + side * wide * w * q) for q in (-1, -.06, .06, 1)])
    sheet(kind, rows, thick)
    if quill:
        pts = [V(base) + way * long * t + side * bend * t * t for t in (0, .35, .7, .98)]
        for y in (-.0004, thick + .0004):
            bar(quill, [p + V((0, y, 0)) for p in pts], [.0016, .0013, .0009, .0003], 4, .6)
    if eye:
        c = V(base) + way * long * .76 + side * bend * .58
        for y in (-.0006, thick + .0006):
            bead(eye[0], c + V((0, y, 0)), wide * .62, (1, .10, 1.2), 2)
            bead(eye[1], c + V((0, y * 1.6, 0)), wide * .34, (1, .16, 1.2), 2)


def shard(kind, a, b, r, flat=.55, sides=6):
    """A crystal: thickest a third of the way along, and sharp."""
    a, b = V(a), V(b)
    bar(kind, [a, a.lerp(b, .30), a.lerp(b, .97), b], [r * .62, r, r * .10, r * .01], sides, flat)


def dragon(z, scale=1.0, skin='gold', mane='silk', eye='lit #ffd45e', horn='bone'):
    """A dragon's head that looks towards the tip, its jaws wide open for the blade. Its brow is on the side of the back, +x."""
    s = scale
    at = lambda x, y, h: (x * s, y * s, z + h * s)
    for y in (0,):
        bar(skin, [at(0, 0, -.055), at(.002, 0, -.030), at(.006, 0, 0), at(.012, 0, .026)], [.0190 * s, .0270 * s, .0300 * s, .0230 * s], 10, .84)
        # Upper jaw with a lifted nose, lower jaw with a chin.
        bar(skin, [at(.014, 0, .012), at(.024, 0, .046), at(.028, 0, .078), at(.036, 0, .098), at(.034, 0, .108)], [.0200 * s, .0155 * s, .0120 * s, .0110 * s, .0030 * s], 9, .95)
        bar(skin, [at(-.012, 0, .004), at(-.028, 0, .036), at(-.034, 0, .066), at(-.032, 0, .078)], [.0160 * s, .0110 * s, .0085 * s, .0020 * s], 8, 1.0)
    for q in (1, -1):
        bead(skin, at(.036, q * .008, .101), .0062 * s, (1, 1, 1), 1)
        # Brow, eye, cheek.
        bar(skin, [at(.026, q * .017, -.004), at(.033, q * .018, .018), at(.030, q * .014, .040)], [.0058 * s, .0070 * s, .0020 * s], 6)
        bead(eye, at(.0215, q * .0205, .018), .0052 * s, (1, .8, 1.25), 1)
        bar(horn, [at(.024, q * .013, -.012), at(.044, q * .020, -.040), at(.056, q * .025, -.080), at(.074, q * .024, -.108)], [.0070 * s, .0058 * s, .0040 * s, .0004 * s], 6)
        bar(horn, [at(.044, q * .020, -.040), at(.060, q * .029, -.044), at(.072, q * .032, -.060)], [.0040 * s, .0030 * s, .0004 * s], 5)
        # Teeth, whiskers and a mane that flies back.
        for x, h, l in ((.0140, .044, -.015), (.0200, .064, -.012), (.0250, .082, -.017)):
            bar(horn, [at(x, q * .0105, h), at(x + l, q * .0100, h + .004)], [.0030 * s, .0003 * s], 5)
        for x, h, l in ((-.0190, .040, .012), (-.0260, .062, .014)):
            bar(horn, [at(x, q * .0070, h), at(x + l, q * .0065, h + .003)], [.0026 * s, .0003 * s], 5)
        bar(skin, [at(.030, q * .010, .092), at(.048, q * .026, .098), at(.062, q * .034, .070), at(.076, q * .032, .046)], [.0026 * s, .0021 * s, .0015 * s, .0003 * s], 5)
        for i in range(6):
            a = -1.1 + i * .50
            o, l = V((math.cos(a) * .020, q * (.014 + .006 * math.sin(i)), -.024)), .060 + .018 * (i % 3)
            d = V((math.cos(a) * .55 + .12, q * .28, -1)).normalized()
            pts = [o, o + d * l * .5 + V((.006, 0, 0)), o + d * l + V((.016 * math.cos(a), 0, 0))]
            bar(mane, [at(*p) for p in pts], [.0052 * s, .0044 * s, .0004 * s], 5, .7)


def scales(kind, fn, n, r, fin=None, sides=8):
    """The body of a serpent along a path `fn(t)`, thin at the start; with `fin` a comb stands along its back, away from the middle axis."""
    pts = [V(fn(i / n)) for i in range(n + 1)]
    bar(kind, pts, [r * (.12 + .88 * min(1, (i / n) * 3.2) ** .7) for i in range(n + 1)], sides, 1, V((.2, .3, .93)).normalized())
    if fin:
        for i in range(3, n - 1, 2):
            p = pts[i]
            o = V((p.x, p.y, 0)).normalized()
            d = (pts[i + 1] - pts[i - 1]).normalized()
            k = r * (.12 + .88 * min(1, (i / n) * 3.2) ** .7)
            bar(fin, [p + o * k * .7 - d * k * .5, p + o * k * 1.9 - d * k * 1.1], [k * .46, k * .05], 4, .5, d.cross(o))
