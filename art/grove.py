"""Grows the trees of the world, branch by branch.

    blender -b --factory-startup --python art/grove.py -- src/assets/grove.glb [kind ...]

A tree starts as a trunk drawn by hand and a crown filled with points of light. Its branches grow towards the light
until every point is reached, as branches do; then wood gets as thick as the twigs it feeds, and sprays from
art/sprays.py are hung on the thinnest shoots. Each tree is saved three times: `kind`, `kind_mid` and `kind_far`.

Metres, z up while growing, y up in the file. Beside place, normal and uv each point carries four numbers as its
colour: how open to the sky it lies, how loosely it hangs in the wind, a number of its own, and 1 for leaf or 0 for
wood. The uv of a leaf points into the sheet of sprays; that of wood counts tiles of bark, a sixteenth at a time.
"""
import math
import os
import sys
import time

import numpy as np
from mathutils import Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import store  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT, ONLY = ARGS[0], ARGS[1:]
T0 = time.time()
CELLS = ('blossom1', 'blossom2', 'pine1', 'pine2', 'maple1', 'maple2', 'ginkgo1', 'ginkgo2', 'bamboo1', 'bamboo2', 'fir1', 'fir2', 'willow', 'ivy', 'camphor1', 'camphor2')
BARK = 1.1
TAU = math.tau


def say(*a):
    print(f'ART {time.time() - T0:5.1f}s', *a, flush=True)


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def spline(pts, step):
    """A smooth path through the points, cut into steps."""
    pts = np.array(pts, float)
    q = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    out = []
    for i in range(len(pts) - 1):
        a, b, c, d = q[i:i + 4]
        n = max(2, math.ceil(np.linalg.norm(c - b) / step))
        for t in np.arange(n) / n:
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [pts[-1]])


class Wood:
    """Points of a growing tree, each knowing the one below it."""

    def __init__(self, rng):
        self.p, self.up, self.rng = np.zeros((0, 3)), np.zeros(0, int), rng

    def line(self, pts, step):
        """Draws a limb by hand. All but the first spring from the nearest wood."""
        q = spline(pts, step)
        n = len(self.p)
        if n:
            at = int(np.argmin(np.linalg.norm(self.p - q[0], axis=1)))
            q = q[1:]
        else:
            at = -1
        self.p = np.vstack([self.p, q])
        self.up = np.concatenate([self.up, [at], np.arange(n, n + len(q) - 1)]).astype(int)

    def grow(self, light, step, kill, reach, pull, wander, rounds=170, limit=5200):
        """Branches reach for the light nearest to them and stop once they have it."""
        rng = self.rng
        dist, best = np.full(len(light), 1e9), np.zeros(len(light), int)
        for i in range(0, len(self.p), 400):
            d = np.linalg.norm(light[:, None] - self.p[None, i:i + 400], axis=2)
            j = d.argmin(1)
            m = d[np.arange(len(light)), j]
            best, dist = np.where(m < dist, i + j, best), np.minimum(dist, m)
        for _ in range(rounds):
            live = dist > kill
            light, dist, best = light[live], dist[live], best[live]
            use = dist < reach
            if not use.any() or len(self.p) > limit:
                break
            acc = np.zeros_like(self.p)
            np.add.at(acc, best[use], unit(light[use] - self.p[best[use]]))
            who = np.unique(best[use])
            d = unit(unit(acc[who]) + pull + rng.normal(size=(len(who), 3)) * wander)
            new = self.p[who] + d * step
            clear = np.array([np.linalg.norm(self.p - q, axis=1).min() > step * 0.45 for q in new])
            if not clear.any():
                # Light that cannot be reached is given up.
                dist[use] = 0
                continue
            new, who = new[clear], who[clear]
            n = len(self.p)
            self.p, self.up = np.vstack([self.p, new]), np.concatenate([self.up, who])
            d = np.linalg.norm(light[:, None] - new[None], axis=2)
            j = d.argmin(1)
            m = d[np.arange(len(light)), j]
            best, dist = np.where(m < dist, n + j, best), np.minimum(dist, m)

    def done(self, base, tip, times=3):
        """Smooths the kinks out, then works out how thick the wood is everywhere."""
        n = len(self.p)
        kids = [[] for _ in range(n)]
        for i in range(1, n):
            kids[self.up[i]].append(i)
        inner = np.array([i for i in range(1, n) if kids[i] and self.p[i][2] > 0.3])
        for _ in range(times):
            acc, cnt = np.zeros((n, 3)), np.zeros(n)
            np.add.at(acc, self.up[1:], self.p[1:])
            np.add.at(cnt, self.up[1:], 1)
            mid = (self.p[self.up[inner]] + acc[inner] / cnt[inner][:, None]) / 2
            self.p[inner] += (mid - self.p[inner]) * 0.5
        tips = sum(not k for k in kids)
        e = math.log(max(tips, 3)) / math.log(base / tip)
        r = np.zeros(n)
        for i in range(n - 1, -1, -1):
            r[i] = tip if not kids[i] else sum(r[k] ** e for k in kids[i]) ** (1 / e) * 1.004
        self.r = tip + (r - tip) * (base - tip) / (r[0] - tip)
        self.kids = kids
        # Limbs: each follows the thickest way up, and lesser ones start from it.
        self.limbs, todo = [], [(0, None)]
        while todo:
            i, low = todo.pop()
            run = [] if low is None else [low]
            while True:
                run.append(i)
                k = sorted(kids[i], key=lambda j: -self.r[j])
                todo += [(j, i) for j in k[1:]]
                if not k:
                    break
                i = k[0]
            self.limbs.append(run)


class Air:
    """How thick the foliage stands, to tell what lies open and which way is out."""

    def __init__(self, pts, weight, cell=0.3):
        self.lo, self.cell = pts.min(0) - 1.5, cell
        size = np.ceil((pts.max(0) + 1.5 - self.lo) / cell).astype(int) + 1
        g = np.zeros(size)
        i = np.floor((pts - self.lo) / cell).astype(int)
        np.add.at(g, tuple(i.T), weight)
        self.fine = self.blur(g, 1)
        self.wide = self.blur(g, 3)
        a = np.arange(40) * 2.39996
        z = 1 - 2 * (np.arange(40) + 0.5) / 40
        s = np.sqrt(1 - z * z)
        self.ways = np.stack([np.cos(a) * s, np.sin(a) * s, z], 1)
        self.share = np.clip(0.3 + 0.7 * z, 0.05, 1)

    @staticmethod
    def blur(g, times):
        for _ in range(times):
            for ax in range(3):
                g = (np.roll(g, 1, ax) + g * 2 + np.roll(g, -1, ax)) / 4
        return g

    def at(self, g, p):
        i = np.clip(np.floor((p - self.lo) / self.cell).astype(int), 0, np.array(g.shape) - 1)
        return g[i[..., 0], i[..., 1], i[..., 2]]

    def open(self, p, thick):
        """Share of the sky seen from p, brighter above than below."""
        run = np.arange(1, 13) * 0.32
        got = np.zeros(len(p))
        for w, s in zip(self.ways, self.share):
            got += s * np.exp(-thick * self.at(self.fine, p[:, None] + w * run[None, :, None]).sum(1))
        return got / self.share.sum()

    def out(self, p):
        """The way in which the leaves thin out soonest."""
        h = self.cell
        g = np.stack([self.at(self.wide, p + e) - self.at(self.wide, p - e) for e in np.eye(3) * h * 1.5], 1)
        return unit(-g + 1e-6)


class Mesh:
    def __init__(self, name):
        self.name, self.p, self.n, self.uv, self.c, self.f = name, [], [], [], [], []
        self.count = 0

    def add(self, p, n, uv, c, f):
        self.p.append(np.asarray(p, float)); self.n.append(np.asarray(n, float)); self.uv.append(np.asarray(uv, float)); self.c.append(np.asarray(c, float))
        self.f.append(np.asarray(f, int) + self.count)
        self.count += len(p)

    def whole(self):
        return [np.concatenate(q) for q in (self.p, self.n, self.uv, self.c, self.f)]


def thin(p, r, slack):
    """Leaves out the rings a limb can do without."""
    keep = {0, len(p) - 1}
    todo = [(0, len(p) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2:
            continue
        d = p[b] - p[a]
        L = np.linalg.norm(d)
        q = p[a + 1:b] - p[a]
        t = np.clip(q @ d / max(L * L, 1e-9), 0, 1)
        off = np.linalg.norm(q - t[:, None] * d, axis=1) + np.abs(r[a + 1:b] - (r[a] + (r[b] - r[a]) * t))
        k = int(off.argmax())
        if off[k] > slack * max(r[a + 1 + k], 0.012) or L > 1.6 and slack < 1:
            keep.add(a + 1 + k)
            todo += [(a, a + 1 + k), (a + 1 + k, b)]
    return sorted(keep)


def tube(mesh, p, r, sides, foot=None, twist=0.0, loose=(0, 0), tile=BARK):
    """Bark round a limb. `foot` is (how far the roots flare, how many) for a trunk."""
    n = len(p)
    d = unit(np.gradient(p, axis=0))
    x = unit(np.cross(d[0], (0.3, 1, 0.1)))
    turns = max(1, round(TAU * r[: max(1, n // 2)].mean() / tile))
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    a = np.arange(sides + 1) / sides * TAU
    P, N, U, C = [], [], [], []
    for i in range(n):
        x = unit(x - d[i] * (x @ d[i]))
        y = np.cross(d[i], x)
        q = np.full(sides + 1, r[i])
        if foot:
            z = max(p[i][2], -0.3)
            f = max(0.0, 1 - (z + 0.05) / 1.15)
            q = q * (1 + f ** 2 * (0.3 + foot[0] * np.maximum(0, np.cos(a * foot[1] + 0.7)) ** 2))
        if twist:
            # Old wood is roped and lumpy.
            w = a + p[i][2] * twist
            q = q * (1 + 0.07 * np.sin(w * 3) + 0.045 * np.sin(w * 5 + 1.3) + 0.09 * noise.noise(Vector(p[i]) * 1.3))
        o = np.cos(a)[:, None] * x + np.sin(a)[:, None] * y
        P.append(p[i] + o * q[:, None])
        N.append(o)
        U.append(np.stack([a / TAU * turns / 16, np.full(sides + 1, (run[i] / tile) / 16)], 1))
        k = i / max(n - 1, 1)
        C.append(np.tile([1, loose[0] + (loose[1] - loose[0]) * k, 0.5, 0], (sides + 1, 1)))
    f = []
    for i in range(n - 1):
        for k in range(sides):
            q = i * (sides + 1) + k
            f += [(q, q + 1, q + sides + 2), (q, q + sides + 2, q + sides + 1)]
    mesh.add(np.vstack(P), np.vstack(N), np.vstack(U), np.vstack(C), f)


def corner(cell, x, t):
    """Place in the sheet of a point x across and t up a spray, as the game reads pictures: from the top left."""
    i = CELLS.index(cell)
    return (i % 4 + 0.5 + (x - 0.5) * 0.985) / 4, (i // 4 + 1 - 0.006 - t * 0.985) / 4


def card(mesh, at, d, face, L, W, cell, flip, loose, chance, rows=1, fold=0.0, droop=0.0):
    """One spray. It starts at `at`, runs along d and looks towards `face`; `fold` lets its sides hang like a roof."""
    d = unit(d)
    s = unit(np.cross(face, d))
    n = np.cross(d, s)
    cols = (-1, 0, 1) if fold else (-1, 1)
    P, U, C = [], [], []
    for i in range(rows + 1):
        t = i / rows
        mid = at + d * L * t - np.array((0, 0, 1)) * droop * L * t * t
        for e in cols:
            P.append(mid + s * e * W / 2 - n * abs(e) * fold * W / 2)
            U.append(corner(cell, 0.5 + e * (-0.5 if flip else 0.5), t))
            C.append([1, loose * (0.55 + 0.45 * t), chance, 1])
    k = len(cols)
    f = []
    for i in range(rows):
        for j in range(k - 1):
            q = i * k + j
            f += [(q, q + 1, q + k + 1), (q, q + k + 1, q + k)]
    P = np.array(P)
    mesh.add(P, np.tile(n, (len(P), 1)), U, C, f)


def strand(mesh, at, side, L, W, cell, flip, chance, near):
    """A trailing shoot: it arches out from the bough, then hangs, pieced together from sprays end to end."""
    step = 0.42 if near else 0.9
    d, o = unit(side + (0, 0, 0.45)), at.copy()
    path = [o.copy()]
    for _ in range(max(2, round(L / step))):
        d = unit(d + np.array((0, 0, -1)) * (0.62 if near else 1.25))
        o = o + d * step
        path.append(o.copy())
    each = max(2, round(1.7 / step))
    for a in range(0, len(path) - 1, each):
        run = path[a:a + each + 1]
        if len(run) < 2:
            break
        P, N, U, C = [], [], [], []
        for i, p in enumerate(run):
            t = i / each
            way = unit(run[min(i + 1, len(run) - 1)] - run[max(i - 1, 0)])
            turn = chance * TAU + a
            s = unit(np.cross(way, side) + np.array((math.cos(turn), math.sin(turn), 0)) * 0.45)
            for e in (-1, 1):
                P.append(p + s * e * W / 2)
                N.append(np.cross(way, s))
                U.append(corner(cell, 0.5 + e * (-0.5 if flip else 0.5), t))
                C.append([1, min(1, 0.35 + 0.65 * (a + i) / 6), chance, 1])
        f = [q for i in range(len(run) - 1) for q in ((i * 2, i * 2 + 1, i * 2 + 3), (i * 2, i * 2 + 3, i * 2 + 2))]
        mesh.add(P, N, U, C, f)


def dress(mesh, air, mean=0.56, own=0.3, up=0.12, round_=None):
    """Gives leaves the roundness of the mass they belong to, and everything its share of the sky.

    The first mesh seen settles how dense the air is, so that leaves lie `mean` open on the whole.
    """
    p, n, uv, c, f = mesh.whole()
    leaf = c[:, 3] > 0.5
    if not hasattr(air, 'thick'):
        lo, hi, some = 0.01, 4.0, p[leaf][:: max(1, leaf.sum() // 900)] if leaf.any() else p[:0]
        for _ in range(11 if len(some) else 0):
            mid = math.sqrt(lo * hi)
            q = air.open(some, mid)
            lo, hi = (mid, hi) if np.clip(q / max(np.quantile(q, 0.95), 1e-3), 0, 1).mean() > mean else (lo, mid)
        air.thick = math.sqrt(lo * hi) if len(some) else 0.05
    c[:, 0] = np.clip(air.open(p, air.thick), 0, 1)
    if leaf.any():
        o = air.out(p[leaf])
        if round_ is not None:
            o = unit(o + unit(p[leaf] - round_) * 0.6)
        q = n[leaf]
        q = q * np.where((q * o).sum(1) < 0, -1, 1)[:, None]
        n[leaf] = unit(o * (1 - own) + q * own + np.array((0, 0, up)))
        lit = c[leaf, 0]
        c[leaf, 0] = np.clip(lit / max(np.quantile(lit, 0.95), 1e-3), 0.03, 1)
    # Wood in deep shade still shows its grain, so none is quite dark.
    c[~leaf, 0] = np.clip(0.25 + 0.95 * c[~leaf, 0], 0, 1)
    mesh.p, mesh.n, mesh.uv, mesh.c, mesh.f = [p], [n], [uv], [c], [f]


def spread(p, n, rng):
    """n of the points, as far from each other as they get."""
    n = min(n, len(p))
    got = [int(rng.integers(len(p)))]
    d = np.linalg.norm(p - p[got[0]], axis=1)
    while len(got) < n:
        k = int(d.argmax())
        got.append(k)
        d = np.minimum(d, np.linalg.norm(p - p[k], axis=1))
    return got


def light_in(blobs, dense, rng, shell=4.2, floor=0.0):
    """Points of light inside the lumps of a crown, thicker towards their skin."""
    out = []
    for c, s in blobs:
        s = np.array(s, float)
        n = max(6, int(dense * 4.19 * s.prod()))
        q = unit(rng.normal(size=(n, 3))) * rng.random((n, 1)) ** (1 / shell) * s + c
        out.append(q[q[:, 2] > floor])
    return np.vstack(out)


# Trees that branch ----------------------------------------------------------------------------------------------
def dome(rng, n, wide, low, high, size, flat=0.8, top=True):
    """Lumps of leaves arranged over a dome."""
    out = []
    for i in range(n):
        a = i * 2.39996 + rng.uniform(-0.3, 0.3)
        t = (i + 0.5) / n
        q = wide * math.sqrt(t) * rng.uniform(0.86, 1.08)
        z = low + (high - low) * (1 - t) ** 0.7 + rng.uniform(-0.3, 0.3)
        s = size * rng.uniform(0.82, 1.18)
        out.append(((math.cos(a) * q, math.sin(a) * q, z), (s, s, s * flat)))
    return out


def camphor(rng):
    a = rng.uniform(0, TAU)
    limbs = [[(0, 0, -0.7), (0.06, 0.02, 0.6), (0.2, 0.05, 1.5), (0.14, 0.1, 2.5), (0.3, 0.2, 4.0), (0.1, 0.1, 5.4)]]
    for i in range(5):
        b = a + i * 2.4
        x, y, z = math.cos(b), math.sin(b), 1.75 + i * 0.27
        limbs.append([(0.18, 0.08, z), (x * 0.9, y * 0.9, z + 0.75), (x * 1.9, y * 1.9, z + 1.15 + 0.2 * (i % 2)), (x * 2.7, y * 2.7, z + 1.9)])
    return dict(limbs=limbs, crown=dome(rng, 13, 3.3, 4.0, 7.0, 1.32, 0.74), base=0.43, cells=('camphor1', 'camphor2'), cards=900, size=1.12, flat=0.35, lift=0.35, dense=13)


def pine(rng, lean=False):
    if lean:
        # The kind that leans out over a drop to welcome guests.
        limbs = [[(0, 0, -0.7), (0.12, 0, 0.5), (0.62, 0.1, 1.6), (0.95, 0.05, 2.8), (0.8, 0.0, 4.0), (1.15, 0, 5.0), (1.7, 0.1, 5.9)],
                 [(0.85, 0.05, 2.5), (1.9, 0.3, 2.75), (2.9, 0.15, 3.3), (4.3, 0.35, 3.35)], [(0.9, 0, 3.3), (0.1, -0.5, 3.6), (-0.9, -0.4, 4.1), (-1.7, -0.6, 4.2)],
                 [(0.85, 0, 4.1), (1.0, 0.9, 4.35), (0.7, 1.9, 4.7)], [(1.0, 0, 4.6), (1.7, -0.9, 4.8), (2.3, -1.6, 5.1)]]
        pads = [((4.4, 0.35, 3.6), (1.45, 1.15, 0.26)), ((3.0, 0.2, 3.65), (1.2, 1.1, 0.22)), ((-1.75, -0.6, 4.45), (1.35, 1.15, 0.26)), ((0.65, 2.0, 4.95), (1.2, 1.05, 0.24)), ((2.4, -1.7, 5.35), (1.2, 1.1, 0.24)), ((1.75, 0.1, 6.15), (1.75, 1.5, 0.34)), ((0.4, -0.4, 5.35), (1.1, 1.0, 0.22))]
    else:
        limbs = [[(0, 0, -0.7), (0.1, 0, 0.5), (0.5, 0.05, 1.7), (0.46, 0, 2.9), (-0.06, 0, 4.1), (-0.2, 0, 5.2), (0.32, 0, 6.4), (0.7, 0, 7.4)],
                 [(0.1, 0, 3.9), (-0.8, -0.25, 3.95), (-1.6, -0.2, 4.4), (-2.6, -0.4, 4.45)], [(0.46, 0, 2.9), (1.2, 0.35, 3.05), (1.9, 0.25, 3.6), (2.9, 0.45, 3.65)],
                 [(-0.12, 0, 5.4), (0.7, -0.35, 5.4), (1.3, -0.35, 5.75), (2.1, -0.55, 5.8)], [(-0.15, 0, 4.8), (-0.3, 0.7, 4.95), (0, 1.3, 5.2), (-0.1, 2.0, 5.25)],
                 [(-0.1, 0, 4.4), (0.15, -0.7, 4.5), (0, -1.3, 4.9), (0.25, -2.0, 4.95)], [(-0.1, 0, 5.7), (-0.6, 0.15, 6), (-1.2, 0.2, 6.3)]]
        pads = [((-2.5, -0.35, 4.75), (1.5, 1.2, 0.26)), ((2.8, 0.42, 3.95), (1.4, 1.15, 0.25)), ((2.0, -0.55, 6.1), (1.3, 1.15, 0.25)), ((-0.1, 1.95, 5.55), (1.3, 1.1, 0.24)), ((0.2, -1.95, 5.25), (1.3, 1.1, 0.24)), ((-1.2, 0.2, 6.6), (1.25, 1.1, 0.25)), ((0.7, 0, 7.75), (1.65, 1.5, 0.36))]
    return dict(limbs=limbs, crown=pads, base=0.35, cells=('pine1', 'pine2'), cards=700, size=0.86, flat=0.86, lift=0.3, dense=62, twist=0.5, roots=6)


def blossom(rng, wide=1.0):
    a = rng.uniform(0, TAU)
    limbs = [[(0, 0, -0.7), (0.08, 0, 0.45), (0.3, 0.06, 1.3), (0.05, -0.05, 2.1), (-0.1, 0.05, 3.1), (0.12, 0, 4.2), (0, 0, 5.2)]]
    for i in range(5):
        b = a + i * 2.4
        x, y, z, L = math.cos(b), math.sin(b), 1.45 + i * 0.3, (3.1 - i * 0.18) * wide
        limbs.append([(0.12, 0, z), (x * L * 0.3 - y * 0.2, y * L * 0.3 + x * 0.2, z + 0.75), (x * L * 0.62 + y * 0.25, y * L * 0.62 - x * 0.25, z + 1.35), (x * L, y * L, z + 2.0)])
    return dict(limbs=limbs, crown=dome(rng, 12, 3.1 * wide, 3.7, 5.9, 1.2, 0.66), base=0.36, cells=('blossom1', 'blossom2'), cards=880, size=1.0, flat=0.25, lift=0.45, dense=15, twist=0.9, roots=6)


def maple(rng):
    a = rng.uniform(0, TAU)
    limbs = [[(0, 0, -0.7), (0.05, 0, 0.35), (-0.2, 0.1, 1.2), (-0.45, 0.25, 2.3), (-0.3, 0.3, 3.6), (-0.45, 0.2, 4.7)], [(0, 0, 0.3), (0.42, -0.2, 1.1), (0.85, -0.3, 2.0), (0.85, -0.6, 3.1), (1.1, -0.6, 4.1)]]
    crown = []
    for i in range(12):
        b = a + i * 2.39996
        q, z = 3.3 * math.sqrt((i + 0.6) / 12), 5.6 - 2.75 * ((i + 0.6) / 12) ** 1.3
        crown.append(((math.cos(b) * q + 0.2, math.sin(b) * q, z), (1.35, 1.35, 0.34)))
    for i in range(4):
        b = a + i * 1.7
        limbs.append([(-0.3 if i % 2 else 0.8, 0, 1.9 + i * 0.3), (math.cos(b) * 1.5, math.sin(b) * 1.5, 2.6 + i * 0.35), (math.cos(b) * 2.7, math.sin(b) * 2.7, 3.0 + i * 0.4)])
    return dict(limbs=limbs, crown=crown, base=0.34, cells=('maple1', 'maple2'), cards=880, size=1.0, flat=0.66, lift=0.12, dense=26, twist=0.6, roots=6)


def ginkgo(rng):
    a = rng.uniform(0, TAU)
    limbs = [[(0, 0, -0.7), (0.05, 0, 0.6), (-0.06, 0.04, 2.0), (0.08, 0, 4.0), (0, 0.05, 6.2), (0.05, 0, 8.4)]]
    for i in range(9):
        b, z, L = a + i * 2.4, 2.1 + i * 0.6, 2.35 - abs(i - 2.5) * 0.17
        x, y = math.cos(b), math.sin(b)
        limbs.append([(0, 0, z), (x * L * 0.4, y * L * 0.4, z + 0.55), (x * L * 0.75, y * L * 0.75, z + 1.25), (x * L * 0.95, y * L * 0.95, z + 2.0)])
    crown = []
    for i in range(15):
        t = (i + 0.5) / 15
        b, q = a + i * 2.39996, 2.25 * math.sin(math.pi * min(1, 0.22 + t * 0.78)) ** 0.8
        crown.append(((math.cos(b) * q * 0.85, math.sin(b) * q * 0.85, 3.3 + 5.9 * t), (1.05, 1.05, 0.95)))
    return dict(limbs=limbs, crown=crown, base=0.34, cells=('ginkgo1', 'ginkgo2'), cards=900, size=0.96, flat=0.15, lift=0.7, dense=13, twist=0.25, roots=6)


def willow(rng):
    a = rng.uniform(0, TAU)
    limbs = [[(0, 0, -0.7), (0.1, 0, 0.5), (0.36, 0.05, 1.5), (0.3, 0.1, 2.6), (0.1, 0.05, 3.8), (0.25, 0, 5.2)]]
    for i in range(6):
        b, z = a + i * 2.4, 2.1 + i * 0.32
        x, y, L = math.cos(b), math.sin(b), 2.9 - 0.16 * i
        limbs.append([(0.28, 0.08, z), (x * L * 0.35, y * L * 0.35, z + 1.3), (x * L * 0.72, y * L * 0.72, z + 2.1), (x * L, y * L, z + 2.2)])
    return dict(limbs=limbs, crown=dome(rng, 11, 3.0, 4.9, 6.5, 1.0, 0.5), base=0.4, cells=('willow',), cards=300, size=1.0, hang=True, flat=0, lift=0, dense=15, twist=0.5, roots=6, mean=0.62)


def withered(rng):
    a = rng.uniform(0, TAU)
    limbs = [[(0, 0, -0.7), (0.1, 0, 0.5), (0.42, 0.1, 1.5), (0.1, -0.1, 2.5), (-0.35, 0, 3.4), (-0.15, 0.15, 4.4), (-0.6, 0, 5.3)]]
    for i in range(5):
        b, z = a + i * 2.4, 1.7 + i * 0.5
        x, y, L = math.cos(b), math.sin(b), 2.3 - 0.2 * i
        limbs.append([(0.1, 0, z), (x * L * 0.4 - y * 0.3, y * L * 0.4 + x * 0.3, z + 0.35), (x * L * 0.7 + y * 0.35, y * L * 0.7 - x * 0.35, z + 1.0), (x * L, y * L, z + 1.0)])
    return dict(limbs=limbs, crown=dome(rng, 9, 2.7, 3.4, 5.4, 1.0, 0.7), base=0.33, cells=(), cards=0, size=0, flat=0, lift=0, dense=2.6, wander=0.42, twist=1.1, roots=7)


def elder(rng, spread_=1.0):
    """A giant of the Elderwood, drawn at a seventh of its size: a bare column for forty metres, then boughs as thick as other trees."""
    a = rng.uniform(0, TAU)
    lean = rng.uniform(-0.25, 0.25, 2)
    limbs = [[(0, 0, -0.9), (0.02, 0, 0.6), (lean[0] * 0.5, lean[1] * 0.4, 2.4), (lean[0], lean[1], 4.6), (lean[0] * 0.6, lean[1] * 1.2, 7.0), (lean[0] * 1.3, lean[1], 9.2), (lean[0], lean[1] * 0.6, 11.0)]]
    for i in range(8):
        b = a + i * 2.39996
        x, y, z = math.cos(b), math.sin(b), 5.5 + i * 0.55
        long = (4.6 - i * 0.3) * spread_
        limbs.append([(lean[0] * 0.8, lean[1], z), (x * long * 0.3, y * long * 0.3, z + 0.55), (x * long * 0.66, y * long * 0.66, z + 0.8 + 0.3 * (i % 2)), (x * long, y * long, z + 1.5)])
    crown = dome(rng, 26, 4.9 * spread_, 6.7, 11.9, 1.25, 0.6)
    # Lesser tufts on the way up, as old trees have them.
    for i in range(4):
        b = a + 1 + i * 1.9
        limbs.append([(0, 0, 3.6 + i * 0.5), (math.cos(b) * 0.9, math.sin(b) * 0.9, 3.95 + i * 0.5), (math.cos(b) * 1.6, math.sin(b) * 1.6, 4.05 + i * 0.5)])
        crown.append(((math.cos(b) * 1.7, math.sin(b) * 1.7, 4.2 + i * 0.5), (0.6, 0.6, 0.3)))
    return dict(limbs=limbs, crown=crown, base=0.6, cells=('camphor1', 'camphor2'), cards=3300, size=0.72, flat=0.4, lift=0.3, dense=9, twist=0.45, roots=11, tile=0.3, sides=44, foot=(1.25, 7), rings=16, limit=9000)


BRANCHING = {'elder1': elder, 'elder2': lambda r: elder(r, 0.84), 'camphor': camphor, 'camphor2': camphor, 'pine': pine, 'pine2': lambda r: pine(r, True), 'blossom': blossom, 'blossom2': lambda r: blossom(r, 1.18), 'maple': maple, 'maple2': maple, 'ginkgo': ginkgo, 'willow': willow, 'withered': withered}


def branching(name, seed):
    rng = np.random.default_rng(seed)
    q = BRANCHING[name](rng)
    w = Wood(rng)
    step = 0.21
    for pts in q['limbs']:
        w.line(pts, step)
    bones = len(w.p)
    w.grow(light_in(q['crown'], q['dense'], rng), step, 0.4, 2.6, np.array((0, 0, 0.12)), q.get('wander', 0.16), limit=q.get('limit', 5200))
    w.done(q['base'], 0.0105)
    p, r = w.p, w.r
    way = np.zeros_like(p)
    way[1:] = unit(p[1:] - p[w.up[1:]])
    # Shoots thin enough to carry leaves. The very tips count double.
    ends = np.array([not k for k in w.kids])
    shoots = np.nonzero((r < 0.034) & (np.arange(len(p)) >= bones * (0 if q['cards'] else 1)))[0]
    heart = p[shoots].mean(0) - (0, 0, 1.2)
    out = []
    pick = shoots[rng.permutation(len(shoots))]
    want = np.concatenate([pick[ends[pick]], pick, pick[ends[pick]], pick])[:q['cards']] if q['cards'] else pick[:0]
    full = np.array([np.concatenate([p[i], way[i], [rng.uniform(0.84, 1.18), rng.random(), rng.random(), k]]) for k, i in enumerate(want)]) if len(want) else np.zeros((0, 10))
    levels = [('', len(full), 1.0), ('_mid', round(len(full) * 0.3), 1.72), ('_far', round(len(full) * (0.2 if q.get('hang') else 0.068)), 1.7 if q.get('hang') else 3.0)]
    air = Air(np.vstack([full[:, :3] + full[:, 3:6] * 0.3 if len(full) else p[shoots], p[r > 0.05]]), np.concatenate([np.full(len(full) or len(shoots), 1.0 if len(full) else 0.35), np.full((r > 0.05).sum(), 0.4)]))
    for tail, n, grow in levels:
        m = Mesh(name + tail)
        near, far = tail == '', tail == '_far'
        # Wood.
        for run in w.limbs:
            i = np.array(run)
            q0 = p[i]
            q1 = r[i].copy()
            if len(i) > 1 and i[0] != 0:
                q1[0] = min(q1[0], q1[1] * 1.3)
            if len(i) < 2 or q1[0] < (0.0112 if near and not q['cards'] else 0.016 if near else 0.05 if not far else 0.11):
                continue
            keep = thin(q0, q1, 0.5 if near else 1.4 if not far else 3.5)
            trunk = i[0] == 0
            sides = int(np.clip(round(4.4 + q1[0] / 0.032), 5, q.get('sides', 16) if trunk else 16)) if near else int(np.clip(round(3 + q1[0] / 0.09), 3, 8)) if not far else 4 if trunk else 3
            if trunk and near:
                keep = sorted({*keep, *range(0, min(q.get('rings', 9), len(i)))})
                if 'sides' in q:
                    sides = q['sides']
                    keep = sorted({*keep, *range(0, len(i), 2)})
            top = q0[:, 2].max()
            hang = [min(1, max(0, (z - 1.5) / 6)) ** 2 * 0.35 for z in (q0[keep[0]][2], q0[keep[-1]][2])]
            tube(m, q0[keep], q1[keep] * (1.25 if far else 1), sides, q.get('foot', (0.85, 5)) if trunk and not far else None, q.get('twist', 0) if trunk and near else 0, (hang[0], hang[1] + (0.2 if q1[0] < 0.05 else 0)), tile=q.get('tile', BARK))
        if near and q.get('roots'):
            for k in range(q['roots']):
                a = k * TAU / q['roots'] + rng.uniform(-0.25, 0.25)
                b, L = q['base'], q['base'] * rng.uniform(3.2, 5)
                d, s = np.array((math.cos(a), math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0))
                pts = spline([d * b * 0.35 + (0, 0, 0.5), d * b * 1.15 + (0, 0, 0.14), d * L * 0.6 + s * rng.uniform(-0.2, 0.2) + (0, 0, 0.03), d * L + s * rng.uniform(-0.3, 0.3) + (0, 0, -0.22)], 0.24)
                tube(m, pts, np.linspace(b * 0.42, b * 0.1, len(pts)), 6 if 'sides' not in q else 9, tile=q.get('tile', BARK))
        # Leaves.
        chosen = full if near else full[spread(full[:, :3], n, rng)] if len(full) else full
        for row in chosen:
            at, d, k, a, b = row[:3], row[3:6], row[6] * grow * q['size'], row[7], row[8]
            cell = q['cells'][int(row[9]) % len(q['cells'])]
            away = unit(at - heart)
            if q.get('hang'):
                # Strands arch out and fall, some almost to the ground.
                side = unit(away * (1, 1, 0) + np.array((math.cos(a * TAU), math.sin(a * TAU), 0)) * 0.6)
                L = min(at[2] - 0.35 - b * 1.5, 1.2 + 3.4 * a ** 1.4)
                if L > 0.7:
                    strand(m, at, side, L, (0.62 if near else 0.95 if not far else 1.5) * (0.8 + 0.4 * b), cell, a > 0.5, b, near)
                continue
            flat = q['flat']
            d1 = unit(d * 0.7 + away * 0.55 + np.array((0, 0, q['lift'])) + (np.array((a, b, row[7] * 7 % 1)) - 0.5) * 0.9)
            if flat > 0.8:
                d1 = unit(d1 * (1, 1, 0.45))
            roll = rng.normal(size=3)
            face = unit(np.array((0, 0, 1)) * flat + away * (1 - flat) * 0.6 + roll * (0.32 if flat > 0.8 else 0.55))
            card(m, at - d1 * k * 0.12, d1, face, k, k * 0.98, cell, a > 0.5, 0.75 + 0.25 * b, b, fold=0.3 if near else 0)
        dress(m, air, q.get('mean', 0.56), round_=heart)
        out.append(m)
    top = p[:, 2].max()
    say(f'{name}: {len(p)} points of wood, {ends.sum()} tips, {len(full)} sprays, {top:.1f} m')
    return out


# Trees that do not ----------------------------------------------------------------------------------------------
def bamboo(name, seed):
    rng = np.random.default_rng(seed)
    canes = []
    for i in range(8):
        a, q = i * 2.4 + rng.uniform(-0.2, 0.2), 0.16 + 0.17 * i * rng.uniform(0.8, 1.2)
        tall, lean = rng.uniform(8.4, 11.6) * (0.8 if i > 5 else 1), rng.uniform(0.5, 1.5)
        x, y = math.cos(a), math.sin(a)
        pts = spline([(x * q, y * q, -0.5), (x * (q + lean * 0.05), y * (q + lean * 0.05), tall * 0.35), (x * (q + lean * 0.4), y * (q + lean * 0.4), tall * 0.7), (x * (q + lean * 1.25), y * (q + lean * 1.25), tall * 0.93), (x * (q + lean * 2.0), y * (q + lean * 2.0), tall * 0.98)], 0.42)
        t = np.linspace(0, 1, len(pts))
        canes.append((pts, 0.056 * (1 - 0.25 * (i % 3) * 0.5) * (1 - t ** 1.7 * 0.86), a))
    leaves = []
    for pts, rad, a in canes:
        for j in range(round(len(pts) * 0.36), len(pts)):
            t = j / (len(pts) - 1)
            for s in range(1 if t < 0.45 else 3 if t < 0.97 else 4):
                b = a * 3 + j * 1.9 + s * 2.2 + rng.uniform(-0.5, 0.5)
                d = np.array((math.cos(b), math.sin(b), 0.35 - 0.8 * t + rng.uniform(-0.45, 0.35)))
                leaves.append([*pts[j], *d, rng.uniform(0.85, 1.2) * (0.8 + 0.3 * math.sin(math.pi * t)), rng.random(), rng.random()])
    leaves = np.array(leaves)
    air = Air(leaves[:, :3] + unit(leaves[:, 3:6]) * 0.4, np.full(len(leaves), 1.6))
    out = []
    for tail, n, grow in (('', len(leaves), 1.0), ('_mid', len(leaves) // 3, 1.65), ('_far', len(leaves) // 9, 2.6)):
        m = Mesh(name + tail)
        near, far = tail == '', tail == '_far'
        for i, (pts, rad, a) in enumerate(canes):
            if far and i % 2:
                continue
            k = range(len(pts)) if near else [0, len(pts) // 3, len(pts) * 2 // 3, len(pts) - 1] if not far else [0, len(pts) * 2 // 3]
            tube(m, pts[list(k)], rad[list(k)] * (1 if near else 1.15 if not far else 2.4), 7 if near else 3, loose=(0, 0.6), tile=0.42)
        for x in leaves if near else leaves[spread(leaves[:, :3], n, rng)]:
            d = unit(x[3:6])
            # Turned every way, so that some are seen from the side as thin strokes.
            face = unit(np.array((0, 0, 0.5)) + rng.normal(size=3) * 0.75)
            card(m, x[:3], d, face, x[6] * grow, x[6] * grow * 0.95, 'bamboo1' if x[7] > 0.5 else 'bamboo2', x[8] > 0.5, 0.95, x[8], rows=2 if near else 1, droop=0.42)
        dress(m, air, 0.66)
        out.append(m)
    say(f'{name}: {len(canes)} canes, {len(leaves)} sprays')
    return out


def fir(name, seed):
    rng = np.random.default_rng(seed)
    tall = 9.4
    pts = spline([(0, 0, -0.7), (0.05, 0, 0.5), (0.02, 0.05, 2), (0.05, 0, 5), (0, 0, tall)], 0.3)
    rad = np.interp(pts[:, 2], [-0.7, 0.4, 3, tall], [0.36, 0.26, 0.17, 0.02])
    boughs = []
    z, i = 1.25, 0
    while z < tall - 0.55:
        t = (z - 1.25) / (tall - 1.8)
        n = 9 if t < 0.35 else 7 if t < 0.7 else 5
        for k in range(n):
            a = k / n * TAU + i * 0.9 + rng.uniform(-0.16, 0.16)
            boughs.append((a, z + rng.uniform(-0.1, 0.1), 2.75 * (1 - t) ** 0.82 * rng.uniform(0.85, 1.12) + 0.22, rng.random(), t))
        z += 0.47 - 0.14 * t
        i += 1
    where = np.array([(math.cos(a) * L * f, math.sin(a) * L * f, z - 0.25 * L * f) for a, z, L, _, _ in boughs for f in (0.35, 0.65, 0.95)])
    air = Air(where, np.full(len(where), 1.7))
    out = []
    for tail in ('', '_mid', '_far'):
        m = Mesh(name + tail)
        near, far = tail == '', tail == '_far'
        keep = [0, 1, 2, 3, 4, *range(6, len(pts), 4), len(pts) - 1] if near else [0, 3, len(pts) // 2, len(pts) - 1] if not far else [0, len(pts) - 1]
        tube(m, pts[keep], rad[keep], 10 if near else 5 if not far else 3, (0.6, 5) if near else None)
        for j, (a, z, L, b, t) in enumerate(boughs if near else boughs[::2] if not far else boughs[::7]):
            o, s = np.array((math.cos(a), math.sin(a), 0)), np.array((-math.sin(a), math.cos(a), 0))
            grow = 1 if near else 1.25 if not far else 1.4
            cell = 'fir2' if b < 0.35 + 0.5 * t else 'fir1'
            drop = 0.32 - 0.5 * t + b * 0.16
            # Boughs sag from the trunk and lift again at the tip.
            rows = 3 if near else 2 if not far else 1
            wide = L * (0.86 if near else 1.05 if not far else 1.7) * (1 + 0.25 * t)
            P, U, C = [], [], []
            for r in range(rows + 1):
                f = r / rows
                mid = o * (0.05 + L * grow * f) + np.array((0, 0, z + L * (-drop * f + 0.17 * f ** 3)))
                for e in (-1, 0, 1) if near else (-1, 1):
                    P.append(mid + s * e * wide / 2 - np.array((0, 0, 1)) * abs(e) * wide * 0.13)
                    U.append(corner(cell, 0.5 + 0.5 * e * (1 if b > 0.5 else -1), f))
                    C.append([1, 0.25 + 0.5 * f, b, 1])
            k = 3 if near else 2
            F = [q for r in range(rows) for c in range(k - 1) for q in ((r * k + c, r * k + c + 1, r * k + c + k + 1), (r * k + c, r * k + c + k + 1, r * k + c + k))]
            m.add(P, np.tile(unit(o * 0.6 + (0, 0, 0.8)), (len(P), 1)), U, C, F)
            if near:
                for e in (-1, 1):
                    q = o * L * 0.32 + np.array((0, 0, z - drop * L * 0.32))
                    card(m, q, unit(o * 0.72 + s * e * 0.7 + (0, 0, -0.18 - 0.2 * b)), unit(np.array((0, 0, 1)) + s * e * 0.3 + rng.normal(size=3) * 0.15), L * 0.62, L * 0.56, cell, e > 0, 0.6, b, fold=0.22)
        # The spire.
        for a in (0.3, 0.3 + math.pi / 2) if not far else (0.3,):
            s = np.array((math.cos(a), math.sin(a), 0))
            card(m, np.array((0, 0, tall - 1.15)), np.array((0, 0, 1)), s, 1.5, 0.95, 'fir1', False, 0.7, 0.5)
        dress(m, air, 0.6, own=0.45, up=0.25)
        out.append(m)
    say(f'{name}: {len(boughs)} boughs')
    return out


SEEDS = {'camphor': 3, 'camphor2': 8, 'pine': 5, 'pine2': 6, 'blossom': 7, 'blossom2': 12, 'maple': 9, 'maple2': 14, 'ginkgo': 10, 'willow': 11, 'withered': 13, 'bamboo': 21, 'bamboo2': 22, 'snowpine': 23}
# The giants have a file of their own: `-- src/assets/elder.glb elder1 elder2`.
GIANTS = {'elder1': 31, 'elder2': 37}
made = []
for kind, seed in [*SEEDS.items(), *((k, s) for k, s in GIANTS.items() if k in ONLY)]:
    if not ONLY or kind in ONLY:
        made += (bamboo if kind.startswith('bamboo') else fir if kind == 'snowpine' else branching)(kind, seed)
store(OUT, made, 'art/grove.py')
