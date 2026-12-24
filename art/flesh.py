"""Sculptor's kit for demons: soft shapes melted into one body, then painted dot by dot and tied to bones.

A `Clay` is a solid kept as a field of distances. Muscles, horns and teeth are added to it as chains, eggs and slabs that melt
into what is already there; folds and eye sockets are cut out of it. A `Sheet` is cloth: a rule that turns (across, along)
into a place. `finish` takes a light mesh off every part, lays them all out on one page, and works out for every dot of the
page where it lies on the fine sculpture: its colour, its small relief, how shiny it is, how much light reaches it.
Every shape names the bone that carries it, and the skin between two shapes follows both.

Places are in the game's own metres: x to the figure's left, y up, z forward. A clay that is `twin` is sculpted on its left
side only and mirrored. Runs inside Blender.
"""
import math
import os
import time
from types import SimpleNamespace

import bmesh
import bpy
import numpy as np
import openvdb as vdb

DRAFT = bool(os.environ.get('DRAFT'))
PAGE = int(os.environ.get('PAGE', 1024 if DRAFT else 2048))
TAU = math.tau
T0 = time.time()


def say(*a):
    print('ART', f'{time.time() - T0:5.1f}s', *a, flush=True)


def arr(*a):
    return np.array(a, dtype=np.float32)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t, dtype=np.float32)
    return np.asarray(a) + (np.asarray(b) - np.asarray(a)) * (t[..., None] if t.ndim else t)


def rgb(h):
    return arr(*(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))


# Noise. ------------------------------------------------------------------------------------------------
def _hash(i, seed):
    n = (i[..., 0] * 374761393 + i[..., 1] * 668265263 + i[..., 2] * 1440662683 + seed * 1274126177).astype(np.int64) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff).astype(np.float32) / 65535


def noise(p, seed=0):
    """Soft lumps between 0 and 1, about one to a unit."""
    i = np.floor(p).astype(np.int64)
    f = (p - i).astype(np.float32)
    f = f * f * (3 - 2 * f)
    out = 0.
    for k in range(8):
        o = np.array([k & 1, k >> 1 & 1, k >> 2 & 1])
        w = np.prod(np.where(o, f, 1 - f), axis=-1)
        out = out + w * _hash(i + o, seed)
    return out


def fbm(p, n=4, seed=0):
    s, a, w = 0., 1., 0.
    for k in range(n):
        s, w, a = s + a * noise(p * 2.03 ** k + k * 7.7, seed + k), w + a, a * .52
    return s / w


def cells(p, seed=0):
    """How far to the nearest and to the second nearest of scattered points, one to a unit cube."""
    i = np.floor(p).astype(np.int64)
    f = (p - i).astype(np.float32)
    a, b = np.full(p.shape[:-1], 9., np.float32), np.full(p.shape[:-1], 9., np.float32)
    side = np.where(f > .5, 1, -1)
    for k in range(8):
        o = np.where([k & 1, k >> 1 & 1, k >> 2 & 1], side, 0)
        j = i + o
        q = np.stack([_hash(j, seed + s) for s in (11, 23, 37)], -1) * .8 + .1 + o - f
        d = np.sqrt((q * q).sum(-1))
        b = np.where(d < a, a, np.minimum(b, d))
        a = np.minimum(a, d)
    return a, b


# Shapes: each tells how far a place is from its skin, and how far along it that place lies. -----------------
def curve(pts, n):
    """A smooth run through the given rows, n steps long."""
    p = np.asarray(pts, dtype=np.float64)
    if len(p) == 2:
        return p[0] + (p[1] - p[0]) * np.linspace(0, 1, n + 1)[:, None]
    p = np.vstack([p[0] * 2 - p[1], p, p[-1] * 2 - p[-2]])
    t = np.linspace(0, len(pts) - 1, n + 1)
    i = np.minimum(t.astype(int), len(pts) - 2)
    f = (t - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3)


class Chain:
    """A run of rings: muscles, horns, tails, locks of hair. `flat` below 1 squeezes it along `side`."""
    def __init__(self, pts, r, flat=1., side=(0, 0, 1), n=None, ridges=None):
        rows = np.array([[*p, q] for p, q in zip(pts, r)], dtype=np.float64)
        n = n or (1 if len(rows) == 2 else min(24, 5 * (len(rows) - 1)))
        c = curve(rows, n)
        self.p, self.r = c[:, :3].astype(np.float32), np.maximum(c[:, 3], .0004).astype(np.float32)
        self.flat, self.side, self.ridges = flat, unit(arr(*side)), ridges
        m = self.r.max() / min(1, max(flat, .3)) ** 0
        self.lo, self.hi = self.p.min(0) - m, self.p.max(0) + m

    def at(self, P):
        best, along = np.full(len(P), 1e3, np.float32), np.zeros(len(P), np.float32)
        n = len(self.p) - 1
        for i in range(n):
            a, b = self.p[i], self.p[i + 1]
            ab = b - a
            q = P - a
            t = np.clip(q @ ab / max(float(ab @ ab), 1e-12), 0, 1)
            q = q - t[:, None] * ab
            r = self.r[i] + (self.r[i + 1] - self.r[i]) * t
            if self.ridges:
                k, deep = self.ridges
                w = ((i + t) / n * k) % 1
                r = r * (1 - deep * (1 - np.sqrt(np.clip(1 - (2 * w - 1) ** 2, 0, 1))))
            if self.flat != 1:
                s = q @ self.side
                q = q + s[:, None] * self.side * (1 / self.flat - 1)
                l = np.sqrt((q * q).sum(-1)) + 1e-9
                g = q / l[:, None]
                g = g + (g @ self.side)[:, None] * self.side * (1 / self.flat - 1)
                d = (l - r) / np.sqrt((g * g).sum(-1))
            else:
                d = np.sqrt((q * q).sum(-1)) - r
            near = d < best
            best = np.where(near, d, best)
            along = np.where(near, (i + t) / n, along)
        return best, along

    def way(self, t):
        """Which way it runs, a share t along."""
        n = len(self.p) - 1
        i = np.minimum((t * n).astype(int), n - 1)
        return unit(self.p[i + 1] - self.p[i])


def turned(turn):
    x, y, z = turn
    a = np.array([[1, 0, 0], [0, math.cos(x), -math.sin(x)], [0, math.sin(x), math.cos(x)]])
    b = np.array([[math.cos(y), 0, math.sin(y)], [0, 1, 0], [-math.sin(y), 0, math.cos(y)]])
    c = np.array([[math.cos(z), -math.sin(z), 0], [math.sin(z), math.cos(z), 0], [0, 0, 1]])
    return (b @ a @ c).astype(np.float32)


class Egg:
    def __init__(self, c, r, turn=(0, 0, 0)):
        self.c, self.s, self.m = arr(*c), arr(*(r if hasattr(r, '__len__') else (r, r, r))), turned(turn)
        e = np.abs(self.m) @ self.s
        self.lo, self.hi = self.c - e, self.c + e

    def at(self, P):
        q = (P - self.c) @ self.m
        a = np.sqrt(((q / self.s) ** 2).sum(-1)) + 1e-9
        b = np.sqrt(((q / self.s ** 2) ** 2).sum(-1)) + 1e-9
        return a * (a - 1) / b, np.clip(q[:, 1] / self.s[1] * .5 + .5, 0, 1)

    def way(self, t):
        return np.broadcast_to(self.m[:, 1], (len(t), 3))


class Slab:
    """A box with soft edges."""
    def __init__(self, c, half, turn=(0, 0, 0), soft=.01):
        self.c, self.h, self.m, self.k = arr(*c), arr(*half), turned(turn), soft
        e = np.abs(self.m) @ self.h
        self.lo, self.hi = self.c - e, self.c + e

    def at(self, P):
        q = (P - self.c) @ self.m
        e = np.abs(q) - self.h + self.k
        d = np.sqrt((np.maximum(e, 0) ** 2).sum(-1)) + np.minimum(e.max(-1), 0) - self.k
        return d, np.clip(q[:, 1] / self.h[1] * .5 + .5, 0, 1)

    def way(self, t):
        return np.broadcast_to(self.m[:, 1], (len(t), 3))


class Dome:
    """The rind of a solid shape, `thick` to each side, where `where` is below zero: plates, cups and helmets."""
    def __init__(self, solid, thick, where):
        self.solid, self.thick, self.where, self.lo, self.hi = solid, thick, where, solid.lo - thick, solid.hi + thick

    def at(self, P):
        d, t = self.solid.at(P)
        d, w, k = np.abs(d) - self.thick, self.where(P), self.thick
        h = np.maximum(k - np.abs(d - w), 0) / k
        return np.maximum(d, w) + h * h * k * .25, t

    def way(self, t):
        return self.solid.way(t)


class Shell:
    """Something worn: the skin of `body` moved out by `off`, `thick` to each side, where `where` is below zero."""
    def __init__(self, body, off, thick, where, lo, hi):
        self.body, self.off, self.thick, self.where, self.lo, self.hi = body, off, thick, where, arr(*lo), arr(*hi)

    def at(self, P):
        d = np.abs(self.body.sample(P) - self.off) - self.thick
        w = self.where(P)
        # A soft edge, so that leather and metal catch the light along their rims.
        k = self.thick
        h = np.maximum(k - np.abs(d - w), 0) / k
        return np.maximum(d, w) + h * h * k * .25, np.clip((P[:, 1] - self.lo[1]) / (self.hi[1] - self.lo[1]), 0, 1)

    def way(self, t):
        return np.broadcast_to(arr(0, 1, 0), (len(t), 3))


class Clay:
    """One lump of clay. Later shapes melt into earlier ones over `k` metres."""
    kind_of = 'clay'

    def __init__(self, name, lo, hi, fine=.006, twin=True, faces=9000, room=1.):
        self.name, self.twin, self.faces, self.room, self.split = name, twin, faces, room, 0
        self.v = fine * (1.9 if DRAFT else 1)
        self.lo = arr(-4 * self.v if twin else lo[0], lo[1], lo[2])
        self.n = np.ceil((arr(*hi) - self.lo) / self.v).astype(int) + 1
        self.d = np.full(self.n, .2, np.float32)
        self.who = np.full(self.n, -1, np.int16)
        self.made = []

    def _reach(self, s, k):
        a = np.clip(np.floor((s.lo - k - self.v * 5 - self.lo) / self.v).astype(int), 0, self.n)
        b = np.clip(np.ceil((s.hi + k + self.v * 5 - self.lo) / self.v).astype(int) + 1, 0, self.n)
        if (b <= a).any():
            return None, None
        cut = tuple(slice(i, j) for i, j in zip(a, b))
        g = np.stack(np.meshgrid(*(np.arange(i, j, dtype=np.float32) for i, j in zip(a, b)), indexing='ij'), -1).reshape(-1, 3) * self.v + self.lo
        if self.twin:
            g[:, 0] = np.abs(g[:, 0])
        return cut, g

    def add(self, shape, bone, kind='skin', k=.015, ties=True):
        """`bone` is a name, or a list of them that takes over from one another along the shape."""
        cut, g = self._reach(shape, k)
        self.made.append(SimpleNamespace(shape=shape, bone=bone, kind=kind, ties=ties))
        if cut is None:
            return self
        d, _ = shape.at(g)
        d = d.reshape(self.d[cut].shape)
        old = self.d[cut]
        new = np.minimum(d, old)
        if k > 0:
            h = np.maximum(k - np.abs(d - old), 0) / k
            new = new - h * h * k * .25
        self.who[cut] = np.where(d < old, len(self.made) - 1, self.who[cut])
        self.d[cut] = new
        return self

    def cut(self, shape, k=.01, kind=None):
        cut, g = self._reach(shape, k)
        self.made.append(SimpleNamespace(shape=shape, bone=None, kind=kind, ties=False))
        if cut is None:
            return self
        d = -shape.at(g)[0].reshape(self.d[cut].shape)
        old = self.d[cut]
        h = np.maximum(k - np.abs(d - old), 0) / k if k > 0 else 0
        if kind:
            self.who[cut] = np.where(d > old, len(self.made) - 1, self.who[cut])
        self.d[cut] = np.maximum(d, old) + h * h * k * .25
        return self

    def sample(self, P):
        q = np.array(P, dtype=np.float32)
        if self.twin:
            q[:, 0] = np.abs(q[:, 0])
        q = (q - self.lo) / self.v
        c = np.clip(q, 0, self.n - 1.001)
        out = np.sqrt(((q - c) ** 2).sum(-1)) * self.v
        i = c.astype(np.int32)
        f = c - i
        flat = self.d.ravel()
        sx, sy = self.n[1] * self.n[2], self.n[2]
        o = i[:, 0] * sx + i[:, 1] * sy + i[:, 2]
        s = 0.
        for k in range(8):
            a, b, e = k & 1, k >> 1 & 1, k >> 2 & 1
            w = (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if e else 1 - f[:, 2])
            s = s + w * flat[o + a * sx + b * sy + e]
        return s + out

    def slope(self, P, e=None):
        e = e or self.v * .9
        return unit(np.stack([self.sample(P + arr(*(e if i == j else 0 for i in range(3)))) - self.sample(P - arr(*(e if i == j else 0 for i in range(3)))) for j in range(3)], -1))

    def owner(self, P):
        q = np.array(P, dtype=np.float32)
        if self.twin:
            q[:, 0] = np.abs(q[:, 0])
        i = np.clip(np.floor((q - self.lo) / self.v).astype(int), 0, self.n - 2)
        near = np.stack([self.who[i[:, 0] + (k & 1), i[:, 1] + (k >> 1 & 1), i[:, 2] + (k >> 2 & 1)] for k in range(8)])
        # Where shapes meet, the place belongs to the one whose skin it lies on: a border as fine as the page, not as the grid.
        out, torn = near[0].copy(), (near != near[0]).any(0)
        best = np.full(len(q), 9., np.float32)
        for j in np.unique(near[:, torn]) if torn.any() else ():
            if j < 0:
                continue
            at = np.nonzero(torn & (near == j).any(0))[0]
            d = np.abs(self.made[j].shape.at(q[at])[0])
            win = d < best[at]
            out[at[win]], best[at[win]] = j, d[win]
        return np.maximum(out, 0)

    def weigh(self, P, names, soft=.022):
        """How much each bone holds of each place."""
        P = np.array(P, dtype=np.float32)
        ds, ws = [], []
        for m in self.made:
            if not m.ties or m.bone is None:
                continue
            d, t = m.shape.at(P)
            w = np.zeros((len(P), len(names)), np.float32)
            if isinstance(m.bone, Clay):
                w = m.bone.weigh(P, names, soft)
            elif isinstance(m.bone, str):
                w[:, names.index(m.bone)] = 1
            else:
                x = t * (len(m.bone) - 1)
                for j, b in enumerate(m.bone):
                    w[:, names.index(b)] += np.clip(1 - np.abs(x - j), 0, 1)
            ds.append(d)
            ws.append(w)
        ds = np.stack(ds)
        k = np.exp(-np.clip((ds - ds.min(0)) / soft, 0, 40))
        w = np.einsum('ij,ijk->jk', k, np.stack(ws))
        return w / w.sum(-1, keepdims=True)

    def light(self):
        g = vdb.FloatGrid()
        g.copyFromArray(self.d)
        p, t, q = g.convertToPolygons(isovalue=0, adaptivity=0)
        p = p * self.v + self.lo
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([world(c) for c in p], [], [tuple(f) for f in np.vstack([q])] + [tuple(f) for f in t])
        o = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(o)
        bm = bmesh.new()
        bm.from_mesh(me)
        if self.twin:
            bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], dist=1e-5, plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True)
        # Crumbs that float free are left out.
        bmesh.ops.triangulate(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        full = len(me.polygons)
        want = self.faces * (.4 if DRAFT else 1)
        pick(o)
        m = o.modifiers.new('m', 'DECIMATE')
        m.ratio = min(1, want / max(full, 1))
        bpy.ops.object.modifier_apply(modifier=m.name)
        if self.twin:
            for v in me.vertices:
                if v.co.x < .0015:
                    v.co.x = 0
        # Which way is out, by the field itself.
        me.update()
        c = game(np.array([f.center for f in me.polygons]))
        n = game(np.array([f.normal for f in me.polygons]))
        if (np.einsum('ij,ij->i', self.slope(c), n)).mean() < 0:
            me.flip_normals()
        say(f'{self.name}: {full} faces sculpted, {len(me.polygons)} kept')
        return o


class Sheet:
    """Cloth, straps and wings: `fn(u, v)` gives places for u across and v along, both from 0 to 1."""
    kind_of = 'sheet'

    def __init__(self, name, fn, nu, nv, bones, kind='cloth', thick=.004, twin=False, room=1., flip=False):
        """`bones(u, v)` gives a dict of name: share."""
        self.name, self.fn, self.nu, self.nv, self.bones, self.kind, self.thick, self.twin, self.room, self.flip = name, fn, nu, nv, bones, kind, thick, twin, room, flip

    def slope(self, u, v, e=.004):
        a = self.fn(np.minimum(u + e, 1), v) - self.fn(np.maximum(u - e, 0), v)
        b = self.fn(u, np.minimum(v + e, 1)) - self.fn(u, np.maximum(v - e, 0))
        return unit(np.cross(a, b)) * (-1 if self.flip else 1)


def world(p):
    return (float(p[0]), -float(p[2]), float(p[1]))


def game(p):
    p = np.asarray(p, dtype=np.float32)
    return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)


def pick(*obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[-1]


# Paint. --------------------------------------------------------------------------------------------------
PAINT = {}
# How much light still reaches the bottom of a hollow, by kind: hair and feathers let it through.
AIRY = {}


def paint(*kinds, relief=None):
    """Says how a kind of stuff looks. The rule gets the dots `c` and gives colour, roughness, metal and glow."""
    def keep(fn):
        for k in kinds:
            PAINT[k] = (fn, relief)
        return fn
    return keep


def strands(c, p, fine=260, long=.05):
    """Lines that run along a shape: hair, horn, sinew."""
    q = p - c.way * (np.einsum('ij,ij->i', p, c.way) * (1 - long))[:, None]
    return noise(q * fine, 5) * .6 + noise(q * fine * .37, 9) * .4


def _page(tris, uvs, n):
    """For every dot of the page: which triangle lies there and where in it."""
    tri = np.full((n, n), -1, np.int32)
    bar = np.zeros((n, n, 3), np.float32)
    far = np.full((n, n), 9., np.float32)
    uv = uvs * n - .5
    a, b, c = uv[:, 0], uv[:, 1], uv[:, 2]
    det = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
    lo, hi = np.floor(uv.min(1) - 1.5).astype(int), np.ceil(uv.max(1) + 1.5).astype(int)
    lo, hi = np.maximum(lo, 0), np.minimum(hi, n - 1)
    for i in range(len(uv)):
        if abs(det[i]) < 1e-9:
            continue
        x0, y0, x1, y1 = lo[i, 0], lo[i, 1], hi[i, 0] + 1, hi[i, 1] + 1
        x, y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
        w1 = ((x - a[i, 0]) * (c[i, 1] - a[i, 1]) - (c[i, 0] - a[i, 0]) * (y - a[i, 1])) / det[i]
        w2 = ((b[i, 0] - a[i, 0]) * (y - a[i, 1]) - (x - a[i, 0]) * (b[i, 1] - a[i, 1])) / det[i]
        w0 = 1 - w1 - w2
        # Outside by how many dots, roughly.
        e = np.sqrt(np.maximum(np.linalg.norm(b[i] - a[i]), np.linalg.norm(c[i] - a[i])) ** 2)
        out = np.maximum(0, -np.minimum(np.minimum(w0, w1), w2)) * e
        f = far[y0:y1, x0:x1]
        ok = (out < 1.6) & (out < f)
        if ok.any():
            f[ok] = out[ok]
            tri[y0:y1, x0:x1][ok] = i
            bar[y0:y1, x0:x1][ok] = np.stack([w0, w1, w2], -1)[ok]
    return tri, bar


def _spread(img, known, steps=10):
    """Carries colour out into the empty paper, so that no seam shows."""
    img, known = img.copy(), known.copy()
    for _ in range(steps):
        s, w = np.zeros_like(img), np.zeros(known.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            k = np.roll(known, (dy, dx), (0, 1))
            s += np.roll(img, (dy, dx), (0, 1)) * k[..., None]
            w += k
        new = ~known & (w > 0)
        img[new] = s[new] / w[new][:, None]
        known |= new
    if (~known).any():
        img[~known] = img[known].mean(0)
    return img


def finish(name, path, bones, parts, extras=(), look=None):
    """Joins the parts, paints them and saves the file. `bones` are (name, parent, place)."""
    names = [b[0] for b in bones]
    clays = [q for q in parts if q.kind_of == 'clay']
    pieces, meta = [], []
    for part in parts:
        if part.kind_of == 'clay':
            o = part.light()
            pick(o)
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.002, area_weight=.3)
            bpy.ops.object.mode_set(mode='OBJECT')
        else:
            nu, nv = part.nu, part.nv
            u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))
            u, v = u.ravel(), v.ravel()
            P = part.fn(u, v).astype(np.float32)
            me = bpy.data.meshes.new(part.name)
            q = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]
            if part.flip:
                q = [f[::-1] for f in q]
            me.from_pydata([world(p) for p in P], [], q)
            o = bpy.data.objects.new(part.name, me)
            bpy.context.scene.collection.objects.link(o)
            uvl = me.uv_layers.new(name='UVMap').data
            for l in me.loops:
                uvl[l.index].uv = (u[l.vertex_index], v[l.vertex_index])
            for key, val in (('su', u), ('sv', v)):
                a = me.attributes.new(key, 'FLOAT', 'POINT')
                a.data.foreach_set('value', val.astype(np.float32))
        me = o.data
        while len(me.uv_layers) > 1:
            me.uv_layers.remove(me.uv_layers[-1])
        me.uv_layers[0].name = 'UVMap'
        # Room on the page by size, and more for what is looked at most.
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        area = sum(f.calc_area() for f in bm.faces)
        lay = bm.loops.layers.uv.active
        flat = sum(abs((f.loops[1][lay].uv - f.loops[0][lay].uv).cross(f.loops[2][lay].uv - f.loops[0][lay].uv)) / 2 for f in bm.faces)
        k = math.sqrt(area / max(flat, 1e-9) * part.room)
        for f in bm.faces:
            f.smooth = True
            for l in f.loops:
                l[lay].uv = l[lay].uv * k
        # Something very long is laid out in lengths, or its one long strip would keep everything else small.
        if getattr(part, 'split', 0):
            for f in bm.faces:
                n = math.floor(-f.calc_center_median().y / part.split) * 60
                for l in f.loops:
                    l[lay].uv.x += n
        bm.to_mesh(me)
        bm.free()
        a = me.attributes.new('part', 'INT', 'FACE')
        a.data.foreach_set('value', np.full(len(me.polygons), len(meta), np.int32))
        pieces.append(o)
        meta.append(part)
    pick(*pieces)
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    me = o.data
    # The face is worth more dots than the soles of the feet.
    if look:
        uv = me.uv_layers[0].data
        for f in me.polygons:
            k = look(game(np.array(f.center)))
            if k != 1:
                for i in f.loop_indices:
                    uv[i].uv = uv[i].uv * k
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, margin=.0028, shape_method='AABB')
    bpy.ops.object.mode_set(mode='OBJECT')
    me.calc_loop_triangles()
    nv, nt = len(me.vertices), len(me.loop_triangles)
    co = np.empty(nv * 3, np.float32)
    me.vertices.foreach_get('co', co)
    P = game(co.reshape(-1, 3))
    tv, tl = np.empty(nt * 3, np.int32), np.empty(nt * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', tv)
    me.loop_triangles.foreach_get('loops', tl)
    tv, tl = tv.reshape(-1, 3), tl.reshape(-1, 3)
    luv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers[0].data.foreach_get('uv', luv)
    luv = luv.reshape(-1, 2)
    fp = np.empty(len(me.polygons), np.int32)
    me.attributes['part'].data.foreach_get('value', fp)
    tf = np.empty(nt, np.int32)
    me.loop_triangles.foreach_get('polygon_index', tf)
    tpart = fp[tf]
    vpart = np.zeros(nv, np.int32)
    vpart[tv.ravel()] = np.repeat(tpart, 3)
    su, sv = np.zeros(nv, np.float32), np.zeros(nv, np.float32)
    if 'su' in me.attributes:
        me.attributes['su'].data.foreach_get('value', su)
        me.attributes['sv'].data.foreach_get('value', sv)
    # Normals of the light mesh are those of the sculpture, so both agree at every corner.
    N, W = np.zeros((nv, 3), np.float32), np.zeros((nv, len(names)), np.float32)
    for i, part in enumerate(meta):
        at = vpart == i
        if part.kind_of == 'clay':
            N[at] = part.slope(P[at], part.v * 1.4)
            if part.twin:
                mid = at & (P[:, 0] < 1e-4)
                N[mid, 0] = 0
            W[at] = part.weigh(P[at], names)
        else:
            N[at] = part.slope(su[at], sv[at])
            for b, w in part.bones(su[at], sv[at]).items():
                W[at, names.index(b)] = w
    N = unit(N)
    tuv = luv[tl]
    tri, bar = _page(tv, tuv, PAGE)
    on = tri >= 0
    ti, b = tri[on], bar[on]
    say(f'page laid out: {on.mean():.0%} used, {nt} triangles')
    pl = np.einsum('ij,ijk->ik', b, P[tv[ti]])
    nl = unit(np.einsum('ij,ijk->ik', b, N[tv[ti]]))
    part_of = tpart[ti]
    n = len(ti)
    p, nn = pl.copy(), nl.copy()
    who, along, way, kinds = np.zeros(n, np.int32), np.zeros(n, np.float32), np.tile(arr(0, 1, 0), (n, 1)), np.empty(n, object)
    U, Vv = np.einsum('ij,ij->i', b, su[tv[ti]]), np.einsum('ij,ij->i', b, sv[tv[ti]])
    for i, part in enumerate(meta):
        at = np.nonzero(part_of == i)[0]
        if not len(at):
            continue
        if part.kind_of == 'clay':
            q = p[at]
            for _ in range(3):
                g = part.slope(q)
                step = np.clip(part.sample(q), -.012, .012)
                q = q - g * step[:, None]
            p[at], nn[at] = q, part.slope(q)
            w = part.owner(q - nn[at] * part.v * .3)
            who[at] = w
            for j in np.unique(w):
                m = part.made[j]
                s = at[w == j]
                _, t = m.shape.at(p[s])
                along[s] = t
                way[s] = m.shape.way(t)
                kinds[s] = m.kind
        else:
            nn[at] = part.slope(U[at], Vv[at])
            p[at] = part.fn(np.clip(U[at], 0, 1), np.clip(Vv[at], 0, 1))
            e = .01
            way[at] = unit(part.fn(np.clip(U[at], 0, 1), np.clip(Vv[at] + e, 0, 1)) - part.fn(np.clip(U[at], 0, 1), np.clip(Vv[at] - e, 0, 1)))
            along[at] = Vv[at]
            kinds[at] = part.kind
    say('dots placed')
    scene_d = lambda q: np.min([c.sample(q) for c in clays], axis=0)
    # Light that reaches each place: how much room there is above it, near and far.
    occ, tot = 0., 0.
    for h, w in ((.008, .7), (.02, .9), (.045, 1.), (.09, 1.), (.18, .9), (.34, .6)):
        bend = unit(nn + arr(0, .28, 0) * (h > .03))
        occ = occ + w * np.clip((h - scene_d(p + bend * h)) / h, 0, 1)
        tot += w
    ao = np.clip(1 - occ / tot * 1.25, 0, 1)
    say('shade worked out')
    # Edges stand out and hollows sink: how the skin bends, over a small and a larger span.
    bent = np.zeros(n, np.float32)
    for i, part in enumerate(meta):
        at = part_of == i
        if part.kind_of == 'clay' and at.any():
            q, m = p[at], nn[at]
            for e, w in ((part.v * 1.5, .5), (part.v * 4, .5)):
                s = sum(part.sample(q + arr(*(e * g if a == j else 0 for a in range(3)))) for j in range(3) for g in (1, -1))
                bent[at] += w * np.clip(s / e / 1.2, -1.2, 1.2)
    col, rough, metal, glow = np.zeros((n, 3), np.float32), np.full(n, .7, np.float32), np.zeros(n, np.float32), np.zeros(n, np.float32)
    small = nn.copy()
    for k in sorted(set(kinds.tolist())):
        at = np.nonzero(kinds == k)[0]
        rule, relief = PAINT[k]
        c = SimpleNamespace(p=p[at], n=nn[at], t=along[at], way=way[at], ao=ao[at], bent=bent[at], u=U[at], v=Vv[at], who=who[at], kind=k, side=np.sign(p[at][:, 0]))
        if relief:
            e = .0011
            a = unit(np.cross(c.n, arr(.31, .52, .79)))
            bb = np.cross(c.n, a)
            h0, h1, h2 = relief(c, c.p), relief(c, c.p + a * e), relief(c, c.p + bb * e)
            c.h = h0
            small[at] = unit(c.n - a * np.clip((h1 - h0) / e, -1.4, 1.4)[:, None] - bb * np.clip((h2 - h0) / e, -1.4, 1.4)[:, None])
        else:
            c.h = np.zeros(len(at), np.float32)
        q = rule(c)
        col[at], rough[at], metal[at], glow[at] = q[0], *(np.broadcast_to(np.asarray(x, np.float32), (len(at),)) for x in q[1:4])
    low = np.full(n, .34, np.float32)
    for k, v in AIRY.items():
        low[kinds == k] = v
    col = np.clip(col, 0, 1) * (low + (1 - low) * ao ** 1.1)[:, None]
    say('painted')
    # The small relief, told in the way the game reads it: along the page's own two directions on the light mesh.
    e1, e2 = P[tv[:, 1]] - P[tv[:, 0]], P[tv[:, 2]] - P[tv[:, 0]]
    g = tuv * arr(1, -1) + arr(0, 1)
    d1, d2 = g[:, 1] - g[:, 0], g[:, 2] - g[:, 0]
    q0, q1 = e1[ti], e2[ti]
    q1p, q0p = np.cross(q1, nl), np.cross(nl, q0)
    s1, s2 = d1[ti], d2[ti]
    face = np.sign(np.einsum('ij,ij->i', np.cross(q0, q1), nl))[:, None]
    T = (q1p * s1[:, :1] + q0p * s2[:, :1]) * face
    B = (q1p * s1[:, 1:] + q0p * s2[:, 1:]) * face
    big = np.sqrt(np.maximum((T * T).sum(-1), (B * B).sum(-1)))[:, None] + 1e-20
    M = np.stack([T / big, B / big, nl], -1)
    M = M + np.eye(3) * 1e-6
    t3 = unit(np.linalg.solve(M.astype(np.float64), small.astype(np.float64)[..., None])[..., 0].astype(np.float32))
    t3 = np.where(t3[:, 2:] < .08, arr(0, 0, 1), t3)
    made = {}
    for key, val, data in (('colour', np.c_[col], False), ('relief', t3 * .5 + .5, True), ('stuff', np.stack([glow, rough, metal], -1), True)):
        img = np.zeros((PAGE, PAGE, 3), np.float32)
        img[on] = val
        img = _spread(img, on)
        im = bpy.data.images.new(f'{name}-{key}', PAGE, PAGE, alpha=False, is_data=data)
        im.pixels.foreach_set(np.dstack([np.clip(img, 0, 1), np.ones((PAGE, PAGE), np.float32)]).astype(np.float32).ravel())
        im.update()
        if key == 'stuff' and os.environ.get('HALF'):
            im.scale(PAGE // 2, PAGE // 2)
        im.pack()
        made[key] = im
    # The other half, the backs of the cloth, and the bones. ---------------------------------------------
    swap = [names.index(q[:-1] + {'L': 'R', 'R': 'L'}[q[-1]]) if q[-1] in 'LR' and q[:-1] + {'L': 'R', 'R': 'L'}[q[-1]] in names else i for i, q in enumerate(names)]
    outP, outN, outW, outF, outUV, outQ = [P], [N], [W], [tv], [tuv], [tpart]
    count = nv
    for i, part in enumerate(meta):
        tr = tv[tpart == i]
        uvp = tuv[tpart == i]
        ids = np.nonzero(vpart == i)[0]
        back = np.zeros(nv, np.int32)
        if part.kind_of == 'sheet':
            # Cloth has two sides.
            back[ids] = np.arange(len(ids)) + count
            count += len(ids)
            outP.append(P[ids] - N[ids] * part.thick)
            outN.append(-N[ids])
            outW.append(W[ids])
            outF.append(back[tr][:, ::-1])
            outUV.append(uvp[:, ::-1])
            outQ.append(np.full(len(tr), i))
        if part.twin:
            m = arr(-1, 1, 1)
            for (pp, nn2, sgn) in ((P[ids], N[ids], 1),) + (((P[ids] - N[ids] * part.thick, -N[ids], -1),) if part.kind_of == 'sheet' else ()):
                back[ids] = np.arange(len(ids)) + count
                count += len(ids)
                outP.append(pp * m)
                outN.append(nn2 * m)
                outW.append(W[ids][:, swap])
                outF.append(back[tr][:, ::-1] if sgn > 0 else back[tr])
                outUV.append(uvp[:, ::-1] if sgn > 0 else uvp)
                outQ.append(np.full(len(tr), i))
    P2, N2, W2, F2, UV2, Q2 = (np.concatenate(q) for q in (outP, outN, outW, outF, outUV, outQ))
    # Copies: the same piece again, turned about a place and carried by bones of its own. They share its part of the page.
    lord = np.array([getattr(part, 'lord', False) for part in meta])[Q2]
    outP, outN, outW, outF, outUV, outL = [P2], [N2], [W2], [F2], [UV2], [lord]
    for i, part in enumerate(meta):
        for turn, about, other, only in getattr(part, 'copies', ()):
            tr = F2[Q2 == i]
            ids = np.unique(tr)
            back = np.zeros(len(P2), np.int32)
            back[ids] = np.arange(len(ids)) + sum(map(len, outP))
            w = W2[ids].copy()
            for a, b in other.items():
                w[:, names.index(b)] += w[:, names.index(a)]
                w[:, names.index(a)] = 0
            outP.append((P2[ids] - about) @ turn.T + about)
            outN.append(N2[ids] @ turn.T)
            outW.append(w)
            outF.append(back[tr])
            outUV.append(UV2[Q2 == i])
            outL.append(np.full(len(tr), only))
    P2, N2, W2, F2, UV2, lord = (np.concatenate(q) for q in (outP, outN, outW, outF, outUV, outL))
    keep = W2.argsort(1)[:, -4:]
    top = np.zeros_like(W2)
    np.put_along_axis(top, keep, np.take_along_axis(W2, keep, 1), 1)
    W2 = top / top.sum(1, keepdims=True)
    # What only leaders have goes into a mesh of its own, called crown.
    def mesh(called, F, UV):
        ids, F = np.unique(F, return_inverse=True)
        F = F.reshape(-1, 3)
        me = bpy.data.meshes.new(called)
        me.from_pydata([world(q) for q in P2[ids]], [], [tuple(int(k) for k in f) for f in F])
        ob = bpy.data.objects.new(called, me)
        bpy.context.scene.collection.objects.link(ob)
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', UV.reshape(-1).astype(np.float32))
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.normals_split_custom_set_from_vertices([world(q) for q in N2[ids]])
        for j, q in enumerate(names):
            g = ob.vertex_groups.new(name=q)
            w = W2[ids, j]
            for i in np.nonzero(w > .004)[0]:
                g.add([int(i)], float(w[i]), 'REPLACE')
        return ob
    obs = [mesh(name, F2[~lord], UV2[~lord])] + ([mesh('crown', F2[lord], UV2[lord])] if lord.any() else [])
    ob = obs[0]
    rig = bpy.data.objects.new('rig', bpy.data.armatures.new('rig'))
    bpy.context.scene.collection.objects.link(rig)
    pick(rig)
    bpy.ops.object.mode_set(mode='EDIT')
    for q, parent, at in bones:
        eb = rig.data.edit_bones.new(q)
        eb.head = world(at)
        eb.tail = (eb.head[0], eb.head[1], eb.head[2] + .05)
        if parent:
            eb.parent = rig.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for q in obs:
        q.parent = rig
        q.modifiers.new('rig', 'ARMATURE').object = rig
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    nt = mat.node_tree
    sh = next(q for q in nt.nodes if q.type == 'BSDF_PRINCIPLED')
    tex = {}
    for key, im in made.items():
        tex[key] = nt.nodes.new('ShaderNodeTexImage')
        tex[key].image = im
        if key != 'colour':
            im.colorspace_settings.name = 'Non-Color'
    nt.links.new(tex['colour'].outputs[0], sh.inputs['Base Color'])
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(tex['stuff'].outputs[0], sep.inputs[0])
    nt.links.new(sep.outputs[1], sh.inputs['Roughness'])
    nt.links.new(sep.outputs[2], sh.inputs['Metallic'])
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(tex['relief'].outputs[0], nm.inputs['Color'])
    nt.links.new(nm.outputs[0], sh.inputs['Normal'])
    for q in obs:
        q.data.materials.append(mat)
    bpy.data.objects.remove(o)
    pick(*obs, rig)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=90, export_animations=False, export_skins=True, export_yup=True, export_tangents=False)
    say(f'saved {path}: {len(F2)} triangles, {len(names)} bones, {os.path.getsize(path) // 1024} KB, from {P2[:, 1].min():.3f} to {P2[:, 1].max():.3f} m high, {P2[:, 0].max() * 2:.2f} m wide')
    if os.environ.get('LOOK'):
        if not os.environ.get('LORD'):
            for q in obs[1:]:
                q.hide_render = True
        photograph(ob, sh, nt, tex, sep, os.environ['LOOK'], P2 if os.environ.get('LORD') else P2[np.unique(F2[~lord])])


def photograph(ob, sh, nt, tex, sep, path, P):
    """Four sides and the face on one sheet, for judging the work without the game."""
    s = bpy.context.scene
    # The relief is told for the game's own way of reading it, whose second direction runs the other way from Blender's.
    glow = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(tex['colour'].outputs[0], sh.inputs['Emission Color'])
    mul = nt.nodes.new('ShaderNodeMath')
    mul.operation = 'MULTIPLY'
    mul.inputs[1].default_value = 3.2
    nt.links.new(sep.outputs[0], mul.inputs[0])
    nt.links.new(mul.outputs[0], sh.inputs['Emission Strength'])
    curves = nt.nodes.new('ShaderNodeSeparateColor')
    back = nt.nodes.new('ShaderNodeCombineColor')
    inv = nt.nodes.new('ShaderNodeMath')
    inv.operation = 'SUBTRACT'
    inv.inputs[0].default_value = 1
    nm = next(q for q in nt.nodes if q.type == 'NORMAL_MAP')
    nt.links.new(tex['relief'].outputs[0], curves.inputs[0])
    nt.links.new(curves.outputs[0], back.inputs[0])
    nt.links.new(curves.outputs[1], inv.inputs[1])
    nt.links.new(inv.outputs[0], back.inputs[1])
    nt.links.new(curves.outputs[2], back.inputs[2])
    nt.links.new(back.outputs[0], nm.inputs['Color'])
    w = bpy.data.worlds.new('w')
    s.world = w
    if w.node_tree is None:
        w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.30, .36, .46, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .9
    for turn, power, colour in (((.85, .15, .7), 4.2, (1, .93, .82)), ((1.1, 0, -2.4), 2.2, (.6, .75, 1))):
        l = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
        l.data.energy, l.data.color, l.data.angle, l.rotation_euler = power, colour, .15, turn
        s.collection.objects.link(l)
    lo, hi = P.min(0), P.max(0)
    mid, tall = (lo + hi) / 2, hi[1] - lo[1]
    wide = max(hi[0] - lo[0], hi[2] - lo[2])
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    s.collection.objects.link(cam)
    s.camera = cam
    cam.data.type = 'ORTHO'
    s.render.engine = 'CYCLES'
    s.cycles.device, s.cycles.samples, s.cycles.use_denoising = 'CPU', 14, True
    s.view_settings.view_transform = 'AgX'
    from mathutils import Vector
    shots = []
    face = os.environ.get('FACE')
    fh = [float(q) for q in face.split(',')] if face else [hi[1] - tall * .13, tall * .3, .25]
    # Each view is as close as it can be: how wide the figure is as seen from there.
    seen = lambda a, e: max(np.ptp(P[:, 0] * math.cos(a) - P[:, 2] * math.sin(a)), np.ptp(P[:, 1] * math.cos(e) - (P[:, 2] * math.cos(a) + P[:, 0] * math.sin(a)) * math.sin(e))) * 1.05
    views = [(a, mid[1], seen(a, e), mid[2], e) for a, e in ((0, .1), (.75, .32), (1.571, .1), (2.5, .5))] + [(.55, fh[0], fh[1], fh[2] if len(fh) > 2 else 0, .1)]
    X, Y = (460, 620) if tall > wide * .9 else (620, 460)
    X = Y = 560
    for i, (a, h, size, zc, e) in enumerate(views):
        d = Vector((math.sin(a) * 8 * math.cos(e), -math.cos(a) * 8 * math.cos(e), 8 * math.sin(e)))
        t = Vector((0, -zc, h))
        cam.location = t + d
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        cam.data.ortho_scale = size
        s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = X, Y, 100
        s.render.image_settings.file_format = 'PNG'
        s.render.filepath = f'{path}.{i}.png'
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(s.render.filepath)
        shots.append(np.array(im.pixels[:], np.float32).reshape(Y, X, 4))
        os.remove(s.render.filepath)
    sheet = np.concatenate(shots, 1)
    im = bpy.data.images.new('sheet', sheet.shape[1], sheet.shape[0])
    im.pixels.foreach_set(sheet.ravel())
    im.filepath_raw = path
    im.file_format = 'JPEG'
    im.save()
    say('photographed')
