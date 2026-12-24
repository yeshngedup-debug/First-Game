"""Sculpts dragons for the buildings: one to wind along any path, and a head on its own for spouts and lintels."""
import math

from mathutils import Matrix, Vector

from kit import ball, tube
from timber import spike

Z = Vector((0, 0, 1))


def head(kind, at, look, up, r, fine=2, beard=True):
    """A horned head `r` metres across the brow, its neck at `at`, looking along `look`."""
    look = look.normalized()
    right = look.cross(up).normalized()
    top = right.cross(look)
    m = Matrix([(right[i] * r, look[i] * r, top[i] * r, at[i] + look[i] * r * 0.7) for i in range(3)] + [(0, 0, 0, 1)])
    p = lambda *q: m @ Vector(q)
    run = lambda pts, rad, sides=6, u=top, flat=1.0: tube(kind, [p(*q) for q in pts], [k * r for k in rad], sides, flat, None, u)
    ball(kind, (0, 0, 0.15), 1.0, (0.95, 1.1, 0.85), fine, m)
    run([(0, 0.3, 0.15), (0, 1.2, 0.12), (0, 2.1, 0.02), (0, 2.6, -0.02)], [0.8, 0.68, 0.56, 0.4], 9, right, 0.8)
    run([(0, 0.2, -0.5), (0, 1.1, -0.78), (0, 2.0, -0.92), (0, 2.3, -0.86)], [0.52, 0.42, 0.34, 0.2], 8, right, 0.7)
    ball(kind, (0, 2.45, 0.28), 0.42, (1.25, 0.9, 0.75), max(1, fine - 1), m)
    for s in (-1, 1):
        ball(kind, (s * 0.56, 0.75, 0.62), 0.34, (1, 1.1, 0.9), max(1, fine - 1), m)
        run([(s * 0.3, 1.25, 0.72), (s * 0.62, 0.8, 0.98), (s * 0.8, 0.1, 1.05)], [0.14, 0.24, 0.05], 5)
        run([(s * 0.36, -0.2, 0.8), (s * 0.6, -0.9, 1.6), (s * 0.95, -1.8, 2.0), (s * 1.15, -2.8, 2.7)], [0.26, 0.22, 0.17, 0.02], 6)
        run([(s * 0.76, -1.35, 1.8), (s * 1.0, -1.5, 2.5), (s * 1.05, -1.8, 2.9)], [0.15, 0.1, 0.01], 5)
        run([(s * 0.5, 2.4, 0.05), (s * 1.3, 2.7, -0.2), (s * 1.7, 2.0, -1.1), (s * 2.1, 2.3, -2.0)], [0.12, 0.1, 0.08, 0.01], 4)
        for q in range(5):
            run([(s * 0.7, -0.4, 0.5 - q * 0.32), (s * 1.3, -1.2, 0.6 - q * 0.42), (s * 1.6, -2.4 + q * 0.1, 0.9 - q * 0.6)], [0.3, 0.22, 0.02], 5)
        for q in range(4):
            spike(kind, p(s * 0.42, 1.0 + q * 0.42, -0.2), p(s * 0.44, 1.0 + q * 0.42, -0.55), 0.09 * r)
    if beard:
        run([(0, 1.7, -1.1), (0.05, 1.5, -1.7), (-0.05, 1.8, -2.2)], [0.26, 0.2, 0.02], 5)


def dragon(kind, path, ups, r, legs=(0.3, 0.42, 0.66, 0.78), sides=8, look=None, spines=1, fine=2, brow=1.05):
    """A dragon whose body follows `path`, tail first, `r` metres thick at its middle. `ups` points away from what it lies on."""
    n = len(path)
    rad = [r * (0.1 + 0.95 * min(1, i / (n - 1) / 0.3) ** 0.8 - 0.28 * max(0, (i / (n - 1) - 0.82) / 0.18)) for i in range(n)]
    tube(kind, path, rad, sides, 1.05, None, ups)
    for i in range(2, n - 3, spines):
        d = (path[i + 1] - path[i]).normalized()
        p = path[i] + ups[i] * rad[i] * 0.9
        spike(kind, p, p + ups[i] * rad[i] * 0.75 - d * rad[i] * 0.6, rad[i] * 0.42, 4)
    for j, t in enumerate(legs):
        i = int(t * (n - 1))
        d = (path[i + 1] - path[i]).normalized()
        o = ups[i]
        # Each pair of legs reaches out to both sides of the body.
        side = d.cross(o).normalized() * (1 if j % 2 else -1)
        knee = path[i] + o * r * 0.8 + side * r * 1.6 - d * r * 0.6
        foot = path[i] + side * r * 2.6 + d * r * 1.1 + o * r * 0.1
        tube(kind, [path[i], path[i].lerp(knee, 0.6) + o * r * 0.3, knee, foot], [r * 0.7, r * 0.62, r * 0.46, r * 0.34], 6, 1, None, o)
        for e in (-0.8, -0.25, 0.3, 0.85):
            c = foot + (d + side * e).normalized() * r * 0.7 + o * r * 0.24
            tube(kind, [foot, c, c + (d + side * e).normalized() * r * 0.45 - o * r * 0.3], [r * 0.26, r * 0.18, r * 0.02], 4, 1, None, o)
        for e in (0, 1):
            tube(kind, [knee, knee - d * r * (0.9 + 0.3 * e) + side * r * (0.4 - 0.3 * e), knee - d * r * (1.7 + 0.3 * e) + side * r * (0.8 - 0.5 * e)], [r * 0.3, r * 0.2, r * 0.02], 4, 0.6, None, o)
    d = (path[-1] - path[-3]).normalized()
    head(kind, path[-1], look or (d + ups[-1] * 1.1 + Z * 0.15), Z if abs((look or d).normalized().z) < 0.9 else ups[-1], r * brow, fine)


def round_post(r, z0, z1, turns, n=60, start=0.0, wave=0.0, reach=0.0):
    """A path that winds up round a post of radius `r`: its points and the way out at each. The end leans `reach` out from the post."""
    path, ups = [], []
    for i in range(n):
        t = i / (n - 1)
        a = start + t * math.tau * turns
        o = Vector((math.cos(a), math.sin(a), 0))
        path.append(o * (r + reach * max(0, (t - 0.9) / 0.1) ** 1.4) + Z * (z0 + (z1 - z0) * t + wave * math.sin(t * 30)))
        ups.append(o)
    return path, ups
