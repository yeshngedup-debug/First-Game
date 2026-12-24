"""Parts that the streets and the waterside share: tiled slopes and copings, cut stone, striped cloth, bamboo. Metres, z up, front towards -y."""
import math

import bmesh

from halls import M, V, X, Y, Z
from kit import box, chamfer, put, tube
from timber import lay, plate, sheet

polar = lambda a, r, z=0.0: V((math.cos(a) * r, math.sin(a) * r, z))


def cover(kind, pts, across, r=0.085):
    """A row of round tiles running down a slope."""
    bm = bmesh.new()
    rows = []
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        n = d.cross(across).normalized()
        n = n if n.z > 0 else -n
        rows.append([bm.verts.new(p + across * math.cos(a) * r + n * (math.sin(a) * r * 1.1 - 0.01)) for a in (0, math.pi / 3, 2 * math.pi / 3, math.pi)])
    for a, b in zip(rows, rows[1:]):
        for i in range(3):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    lay(kind, bm, Z)


def saddle(x0, x1, ly, z0, h, step=0.3, front=True, m=None):
    """One slope of a roof between two gables, from the eaves at y = ly up to the ridge at y = 0."""
    m = m or M()
    at = lambda x, t: m @ V((x, ly * (1 - t), z0 + h * (0.45 * t + 0.55 * t * t)))
    ts, xs = [i / 5 for i in range(6)], [x0 + (x1 - x0) * i / 4 for i in range(5)]
    ax, ay = m.to_3x3() @ X, m.to_3x3() @ Y
    lay('slate', sheet('', [[at(x, t) for x in xs] for t in ts])[1], Z)
    lay('under', sheet('', [[at(x, t) - Z * 0.1 for x in xs] for t in ts])[1], -Z)
    tube('beam', [at(x0, 0) - Z * 0.055, at(x1, 0) - Z * 0.055], [0.075, 0.075], 4)
    n = round((x1 - x0) / step)
    for i in range(n):
        x = x0 + (x1 - x0) * (i + 0.5) / n
        cover('slate', [at(x, t) for t in (0, 0.25, 0.5, 0.75, 1)], ax)
        plate('ash', at(x, 0) + ay * 0.03 + Z * 0.02, 0.1, ay, 7)
        e = at(x + (x1 - x0) / n / 2, 0) + ay * 0.03
        bm = bmesh.new()
        bm.faces.new([bm.verts.new(q) for q in (e - ax * 0.08, e + ax * 0.08, e - Z * 0.14)])
        lay('slate', bm, ay)
        tube('beam', [at(x, 0.03) - Z * 0.14, at(x, 0.5) - Z * 0.17], [0.045, 0.045], 4, 1, None, ax)


def coping(a, b, z, w=0.34, h=0.22, lift=0.2, ends=(1, 1), kind=None):
    """A little roof along the top of a wall from `a` to `b` on the plan. Its open ends turn up into a horse's head."""
    a, b = V((*a, 0)), V((*b, 0))
    L = (b - a).length
    d = (b - a) / L
    n = Z.cross(d)
    kind = kind or ('slate' if abs(d.x) > 0.7 else 'slateside')
    up = lambda t: lift * sum(e * max(0, 1 - q * L / 0.9) ** 2 for e, q in zip(ends, (t, 1 - t)))
    k = max(4, round(L / 0.4))
    ts = [i / k for i in range(k + 1)]
    at = lambda t, out, up_: a + d * L * t + n * out + Z * (z + up(t) + up_)
    for s in (-1, 1):
        lay(kind, sheet('', [[at(t, s * w, 0) for t in ts], [at(t, s * 0.03, h) for t in ts]])[1], Z)
        lay('under', sheet('', [[at(t, s * w, -0.04) for t in ts], [at(t, s * 0.1, -0.02) for t in ts]])[1], -Z)
        m = max(2, round(L / 0.3))
        for i in range(m):
            t = (i + 0.5) / m
            cover(kind, [at(t, s * w, 0), at(t, s * 0.04, h)], d, 0.075)
            plate('ash', at(t, s * (w + 0.02), 0.02), 0.085, n * s, 6)
    tube(kind, [at(t, 0, h + 0.04) for t in ts], [0.075] * len(ts), 6, 1.3)
    for e, t, way in ((ends[0], 0, -1), (ends[1], 1, 1)):
        if e:
            p = at(t, 0, h + 0.05)
            tube(kind, [p - d * way * 0.12, p + d * way * 0.14 + Z * 0.02, p + d * way * 0.3 + Z * 0.09, p + d * way * 0.4 + Z * 0.2], [0.1, 0.105, 0.085, 0.045], 6, 0.9, None, n)
            box('white', at(t, 0, -0.12) - d * way * 0.12, [abs(d[i]) * 0.3 + abs(n[i]) * 0.44 + (0.2 if i == 2 else 0) for i in range(3)], w=0)


def slab(kind, side, x0, x1):
    """A flat stone cut to the outline `side`, given as (y, z) from the foot round to the top."""
    bm = bmesh.new()
    a, b = ([bm.verts.new((x, *p)) for p in side] for x in (x0, x1))
    bm.faces.new(a[::-1])
    bm.faces.new(b)
    for i in range(len(side)):
        j = (i + 1) % len(side)
        bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    put(kind, bm)


def block(kind, r0, r1, half, z0, z1, m, w=0.02):
    """A block cut to the round, so that a ring of them closes."""
    bm = bmesh.new()
    t = math.tan(half)
    lo, hi = ([bm.verts.new((s * r * t, -r, z)) for s, r in ((-1, r1), (1, r1), (1, r0), (-1, r0))] for z in (z0, z1))
    bm.faces.new(lo[::-1])
    bm.faces.new(hi)
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    chamfer(bm, w)
    put(kind, bm, m)


def stripes(c1, c2, half, y0, z0, y1, z1, n=10, sag=0.1):
    """Striped cloth stretched from (y0, z0) down to (y1, z1), with tongues along its lower edge."""
    for i in range(n):
        x0, wide = -half + 2 * half * i / n, 2 * half / n
        at = lambda u, t: V((x0 + wide * u, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t - sag * math.sin(math.pi * t)))
        rows = [[at(u, t) for u in (0, 1)] for t in (0, 0.25, 0.5, 0.75, 1)]
        c = (c1, c2)[i % 2]
        lay(c, sheet('', rows)[1], Z)
        lay(c, sheet('', [[p - Z * 0.014 for p in r] for r in rows])[1], -Z)
        for s in (-1, 1):
            bm = bmesh.new()
            bm.faces.new([bm.verts.new(p + Y * 0.008 * s) for p in (at(0, 1), at(1, 1), at(1, 1) - Z * 0.15, at(0.5, 1) - Z * 0.27, at(0, 1) - Z * 0.15)])
            lay(c, bm, Y * s)


def bamboo(a, b, r, kind='cane', knots=0.42):
    """A cane with its knots."""
    n = max(1, round((b - a).length / knots))
    tube(kind, [a, b], [r, r * 0.92], 6)
    d = (b - a).normalized()
    for i in range(1, n):
        p = a.lerp(b, i / n)
        tube(kind, [p - d * 0.012, p + d * 0.012], [r * 1.16, r * 1.16], 6)
