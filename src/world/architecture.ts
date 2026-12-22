import * as THREE from 'three';
import { fbm, hash2, noise2, TAU } from '../core/math';
import { boulder, Builder, LazyBuilder, propMat } from './materials';

export interface Solid {
  x: number;
  z: number;
  hw: number;
  /** 0 makes it a circle of radius hw. */
  hd: number;
  rot: number;
  y0: number;
  y1: number;
}
/** Something that throws light on its surroundings after dark. */
export interface Lamp {
  x: number;
  y: number;
  z: number;
  r: number;
  c: [number, number, number];
}
export const WARM: Lamp['c'] = [1.8, 0.88, 0.36];
export const TEAL: Lamp['c'] = [0.32, 1.02, 1.05];
export interface Platform {
  x: number;
  z: number;
  hw: number;
  hd: number;
  rot: number;
  y: number;
}
export interface Palette {
  roof: string;
  roof2: string;
  wall: string;
  wood: string;
  trim: string;
  stone: string;
}
export const VILLAGE_PAL: Palette = { roof: '#39454f', roof2: '#67767c', wall: '#e8dabb', wood: '#6e4530', trim: '#b98a48', stone: '#a29c8a' };
export const SECT_PAL: Palette = { roof: '#1f5152', roof2: '#4c9284', wall: '#f0e6cf', wood: '#8f3526', trim: '#d9a94e', stone: '#b4b0a2' };
export const RUIN_PAL: Palette = { roof: '#46505e', roof2: '#a9bac8', wall: '#b9bdc2', wood: '#4d3f42', trim: '#8f8a78', stone: '#97a0a8' };

/** Collects geometry, walls and walkable floors for one landmark. */
export class Site {
  b = new Builder();
  /** Small work drawn only up close: tile ends, brackets, carving, clutter. */
  f: Builder = new LazyBuilder();
  solids: Solid[] = [];
  plats: Platform[] = [];
  lamps: Lamp[] = [];
  private o = { x: 0, y: 0, z: 0, r: 0 };
  constructor(public ox: number, public oy: number, public oz: number) {
    // Both builders follow the same placement.
    this.f.base = this.b.base;
  }

  at(x: number, y: number, z: number, rot: number, fn: () => void, scale = 1) {
    const prev = this.b.base.clone();
    const po = this.o;
    this.o = { x, y, z, r: rot };
    this.b.base.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(scale, scale, scale));
    fn();
    this.b.base.copy(prev);
    this.o = po;
  }
  private w(lx: number, lz: number) {
    const c = Math.cos(this.o.r);
    const s = Math.sin(this.o.r);
    return { x: this.ox + this.o.x + lx * c + lz * s, z: this.oz + this.o.z - lx * s + lz * c };
  }
  lamp(x: number, y: number, z: number, r = 9.5, c = WARM) {
    const p = new THREE.Vector3(x, y, z).applyMatrix4(this.b.base);
    p.x += this.ox;
    p.y += this.oy;
    p.z += this.oz;
    // A pair hung close together counts as one wider light.
    const near = this.lamps.find((l) => l.c === c && Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z) < 6.5);
    if (near) {
      near.x = (near.x + p.x) / 2;
      near.y = (near.y + p.y) / 2;
      near.z = (near.z + p.z) / 2;
      near.r = Math.max(near.r, r) + 1.5;
    } else this.lamps.push({ x: p.x, y: p.y, z: p.z, r, c });
  }
  solid(lx: number, lz: number, hw: number, hd: number, h: number, y0 = 0) {
    this.solids.push({ ...this.w(lx, lz), hw, hd, rot: this.o.r, y0: this.oy + this.o.y + y0 - 1, y1: this.oy + this.o.y + y0 + h });
  }
  plat(lx: number, lz: number, hw: number, hd: number, y: number) {
    this.plats.push({ ...this.w(lx, lz), hw, hd, rot: this.o.r, y: this.oy + this.o.y + y });
  }
  fine() {
    return this.f.empty ? null : this.mesh(false, this.f);
  }
  mesh(shadow = true, from = this.b) {
    const m = new THREE.Mesh(from.build(), propMat);
    m.position.set(this.ox, this.oy, this.oz);
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.updateMatrixWorld();
    m.matrixAutoUpdate = false;
    return m;
  }
}

const TILE = 0.36;

/** A few brush strokes that read as a character. */
function glyph(b: Builder, x: number, y: number, z: number, s: number, seed: number, c: string, r = 0) {
  const n = 5 + (seed % 3);
  for (let i = 0; i < n; i++) {
    const flat = (i + seed) % 2 === 0;
    const u = (hash2(i, seed) - 0.5) * s * 0.5;
    const v = ((i + 0.5) / n - 0.5) * s * 0.9;
    const w = flat ? s * (0.5 + hash2(seed, i) * 0.4) : s * 0.11;
    const h = flat ? s * 0.11 : s * (0.35 + hash2(seed + 3, i) * 0.4);
    b.add(new THREE.PlaneGeometry(w, h), { c, p: [x + (flat ? 0 : u) * Math.cos(r), y + v * (flat ? 1 : 0.4), z - (flat ? 0 : u) * Math.sin(r)], r: [0, r, flat ? 0.06 : (hash2(i, seed + 9) - 0.5) * 0.7] });
  }
}

/** Interlocking bracket arms that carry the eaves. */
function bracket(s: Site, x: number, y: number, z: number, r: number, p: Palette) {
  const c = Math.cos(r);
  const n = Math.sin(r);
  const at = (lx: number, ly: number, lz: number): [number, number, number] => [x + lx * c + lz * n, y + ly, z - lx * n + lz * c];
  const g = s.f;
  g.box(0.3, 0.14, 0.3, { c: p.trim, p: at(0, 0, 0), r: [0, r, 0] });
  g.box(0.86, 0.11, 0.13, { c: p.wood, c2: p.trim, p: at(0, 0.13, 0.02), r: [0, r, 0] }).box(0.13, 0.11, 0.72, { c: p.wood, c2: p.trim, p: at(0, 0.13, 0.2), r: [0, r, 0] });
  for (const q of [-0.37, 0, 0.37]) g.box(0.15, 0.1, 0.17, { c: p.trim, p: at(q, 0.24, 0.02), r: [0, r, 0] });
  g.box(1.15, 0.1, 0.12, { c: p.wood, c2: p.trim, p: at(0, 0.33, 0.06), r: [0, r, 0] }).box(0.15, 0.1, 0.17, { c: p.trim, p: at(0, 0.24, 0.5), r: [0, r, 0] });
}

/** Sweeping hip roof with raised corners. */
function roofGeo(w: number, d: number, h: number, lift: number, under: boolean) {
  const W = w / 2;
  const D = d / 2;
  const rx = Math.max(W - D, 0);
  const rz = Math.max(D - W, 0);
  const corners: [number, number][] = [[-W, D], [W, D], [W, -D], [-W, -D]];
  const S = 10;
  const T = 5;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let f = 0; f < 4; f++) {
    const A = corners[f];
    const B = corners[(f + 1) % 4];
    const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const o = pos.length / 3;
    for (let j = 0; j <= T; j++)
      for (let i = 0; i <= S; i++) {
        const s = i / S;
        const t = j / T;
        const ex = A[0] + (B[0] - A[0]) * s;
        const ez = A[1] + (B[1] - A[1]) * s;
        const ra = [Math.sign(A[0]) * rx, Math.sign(A[1]) * rz];
        const rb = [Math.sign(B[0]) * rx, Math.sign(B[1]) * rz];
        const qx = ra[0] + (rb[0] - ra[0]) * s;
        const qz = ra[1] + (rb[1] - ra[1]) * s;
        const c = Math.abs(s * 2 - 1);
        const out = 1 + 0.05 * Math.pow(c, 6) * (1 - t);
        pos.push((ex + (qx - ex) * t) * out, h * Math.pow(t, 1.5) + lift * Math.pow(c, 5) * (1 - t) * (1 - t) - (under ? 0.13 : 0), (ez + (qz - ez) * t) * out);
        // Tile rows run straight down the slope and are cut off by the hips.
        const px = ex + (qx - ex) * t - A[0];
        const pz = ez + (qz - ez) * t - A[1];
        uv.push((px * (B[0] - A[0]) + pz * (B[1] - A[1])) / len / TILE, (t * Math.hypot(Math.min(W, D), h)) / 0.34);
      }
    for (let j = 0; j < T; j++)
      for (let i = 0; i < S; i++) {
        const a = o + j * (S + 1) + i;
        const b = a + 1;
        const c = a + S + 1;
        const e = c + 1;
        if (under) idx.push(a, c, b, b, c, e);
        else idx.push(a, b, c, b, e, c);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function roof(s: Site, w: number, d: number, y: number, h: number, p: Palette, lift = 0.7) {
  s.b.add(roofGeo(w, d, h, lift, false), { c: p.roof, c2: p.roof2, kind: 1, p: [0, y, 0] });
  s.b.add(roofGeo(w, d, h, lift, true), { c: p.wood, c2: '#3b2620', p: [0, y, 0] });
  // Round tile ends along the eaves, with rafters showing beneath.
  for (let f = 0; f < 4; f++) {
    const alongX = f % 2 === 0;
    const half = (alongX ? w : d) / 2;
    const deep = (alongX ? d : w) / 2;
    const sg = f < 2 ? 1 : -1;
    const n = Math.floor((half * 2) / TILE);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) * TILE - half;
      const c5 = Math.pow(Math.abs(u / half), 5);
      const out = 1 + 0.05 * Math.pow(Math.abs(u / half), 6);
      const e = deep * out * sg;
      const ey = y + lift * c5;
      const cap = new THREE.CylinderGeometry(0.085, 0.085, 0.09, 7, 1).rotateX(Math.PI / 2);
      const ry = alongX ? (sg > 0 ? 0 : Math.PI) : (sg * Math.PI) / 2;
      s.f.add(cap, { c: p.roof2, c2: p.trim, p: alongX ? [u * out, ey - 0.03, e] : [e, ey - 0.03, u * out], r: [0, ry, 0] });
      if (i % 2 || Math.abs(u) > half - 0.5) continue;
      const L = Math.min(1.25, deep * 0.6);
      const tilt = Math.atan2(h * Math.pow(L / deep, 1.5), L);
      const m = (deep - L / 2 - 0.04) * sg;
      const my = ey * 0.5 + (y + h * Math.pow(L / deep, 1.5)) * 0.5 - 0.2 - lift * c5 * 0.25;
      s.f.box(alongX ? 0.09 : L, 0.1, alongX ? L : 0.09, { c: p.wood, c2: p.trim, p: alongX ? [u, my, m] : [m, my, u], r: alongX ? [sg * tilt, 0, 0] : [0, 0, -sg * tilt] });
    }
  }
  const W = w / 2;
  const D = d / 2;
  const rx = Math.max(W - D, 0);
  const rz = Math.max(D - W, 0);
  // Hip ridges curl up into horns at the corners.
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const n = 5;
    let prev: THREE.Vector3 | null = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const v = new THREE.Vector3(sx * (W + (rx - W) * t) * (1 + 0.05 * (1 - t)), y + h * Math.pow(t, 1.5) + lift * (1 - t) * (1 - t) + 0.05, sz * (D + (rz - D) * t) * (1 + 0.05 * (1 - t)));
      if (prev) {
        const dv = v.clone().sub(prev);
        const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dv.clone().normalize()));
        const m = prev.clone().addScaledVector(dv, 0.5);
        s.b.cyl(0.09, 0.11, dv.length() * 1.05, 5, { c: p.trim, p: [m.x, m.y, m.z], r: [e.x, e.y, e.z] }, true);
      }
      prev = v;
    }
    s.b.ball(0.15, 0, { c: p.trim, p: [sx * W * 1.055, y + lift + 0.1, sz * D * 1.055] });
    // A file of little guardian beasts on every hip, and a wind bell under the horn.
    const face = Math.atan2(sx, sz);
    for (let i = 0; i < 3; i++) {
      const t = 0.1 + i * 0.085;
      const v: [number, number, number] = [sx * (W + (rx - W) * t) * (1 + 0.05 * (1 - t)), y + h * Math.pow(t, 1.5) + lift * (1 - t) * (1 - t) + 0.12, sz * (D + (rz - D) * t) * (1 + 0.05 * (1 - t))];
      s.f.cyl(0.035, 0.085, 0.2, 5, { c: p.roof, c2: p.trim, p: [v[0], v[1] + 0.09, v[2]] }).ball(0.062, 0, { c: p.trim, p: [v[0] + Math.sin(face) * 0.04, v[1] + 0.22, v[2] + Math.cos(face) * 0.04], s: [1, 0.9, 1.25], r: [0, face, 0] });
    }
    const bx = sx * W * 1.03;
    const bz = sz * D * 1.03;
    s.f.cyl(0.008, 0.008, 0.3, 3, { c: '#4a3a2a', p: [bx, y + lift - 0.22, bz] }).cyl(0.035, 0.085, 0.16, 7, { c: '#a87c3e', c2: '#d9b066', kind: 11, p: [bx, y + lift - 0.44, bz] }).box(0.07, 0.1, 0.01, { c: '#c0392b', p: [bx, y + lift - 0.6, bz] });
  }
  const L = Math.max(rx, rz) * 2 + 0.7;
  s.b.box(rx >= rz ? L : 0.28, 0.32, rx >= rz ? 0.28 : L, { c: p.roof, c2: p.trim, p: [0, y + h + 0.08, 0] });
  if (rx + rz > 0.8) {
    // Ridge courses, a flaming pearl at the centre, and a scaly tail curling in at each end.
    const X = rx >= rz;
    for (const k of [0, 1]) s.f.box(X ? L + 0.04 : 0.34 - k * 0.08, 0.05, X ? 0.34 - k * 0.08 : L + 0.04, { c: p.roof2, p: [0, y + h + 0.02 + k * 0.2, 0] });
    const n = Math.floor(L / 0.3);
    for (let i = 0; i < n; i++) for (const q of [-1, 1]) {
      const u = (i + 0.5) * 0.3 - L / 2;
      s.f.box(X ? 0.1 : 0.03, 0.09, X ? 0.03 : 0.1, { c: p.trim, p: X ? [u, y + h + 0.12, q * 0.15] : [q * 0.15, y + h + 0.12, u] });
    }
    s.f.ball(0.13, 1, { c: p.trim, p: [0, y + h + 0.42, 0] }).add(new THREE.ConeGeometry(0.07, 0.3, 6), { c: p.trim, p: [0, y + h + 0.65, 0] });
    for (const q of [-1, 1]) s.f.add(new THREE.TorusGeometry(0.2, 0.055, 5, 10, 4.2), { c: p.roof2, c2: p.trim, p: X ? [q * (rx + 0.12), y + h + 0.42, 0] : [0, y + h + 0.42, q * (rz + 0.12)], r: [0, X ? (q > 0 ? 0 : Math.PI) : q * -1.571, 0.4] });
  }
  if (rx + rz > 0.8) for (const q of [-1, 1]) s.b.add(new THREE.ConeGeometry(0.17, 0.62, 5), { c: p.trim, p: [q * (rx + 0.25), y + h + 0.45, q * rz], r: [0, 0, -q * 0.35] });
  else s.b.add(new THREE.ConeGeometry(0.2, 1.1, 6), { c: p.trim, p: [0, y + h + 0.6, 0] }).ball(0.24, 0, { c: p.trim, p: [0, y + h + 0.3, 0] });
}

export interface HallOpts {
  w: number;
  d: number;
  floors?: number;
  pal: Palette;
  open?: boolean;
  fh?: number;
  plinth?: number;
}
/** Floor and steps that can be walked on, shared by built and sculpted houses. */
function stand(s: Site, w: number, d: number, ph: number) {
  s.plat(0, 0, w / 2 + 1.25, d / 2 + 1.25, ph + 0.07);
  const st = Math.max(2, Math.round(ph / 0.22));
  for (let i = 0; i < st; i++) s.plat(0, d / 2 + 1.4 + i * 0.4, Math.min(w * 0.21, 2), 0.22, (ph * (st - i)) / (st + 1));
}

/** Footprints of the houses sculpted by art/house.py. */
export const HOUSES = { cottage: [8, 6], farmhouse: [8, 6], manor: [11, 7] } as const;
export type HouseKind = keyof typeof HOUSES;
/** What a sculpted village house needs from the game: collisions, lanterns, and paper that glows behind its lattices. */
export function house(s: Site, kind: HouseKind, stretch: number) {
  const [w0, d] = HOUSES[kind];
  const w = w0 * stretch;
  stand(s, w, d, 0.45);
  s.solid(0, 0, w / 2 - 0.35, d / 2 - 0.35, 6.45);
  for (const q of [-1, 1]) lantern(s, q * (w / 2 - 0.5), 3.17, d / 2 + 0.75);
  const pane = (x: number, y: number, z: number, r: number, pw: number, ph: number, round = false) => {
    const o = { c: '#f5dfa6', kind: 2, p: [x, y, z] as [number, number, number], r: [0, r, 0] as [number, number, number] };
    if (round) s.b.add(new THREE.CylinderGeometry(0.7, 0.7, 0.03, 18).rotateX(Math.PI / 2), o);
    else s.b.box(pw, ph, 0.03, o);
  };
  const storey = (fw: number, fd: number, y: number, h: number, wide: number, door: boolean) => {
    const moon = kind === 'farmhouse';
    const [ex, ez] = [fw / 2 - 0.33, fd / 2 - 0.33];
    for (const q of [-1, 0, 1]) {
      if (q || !door) pane((q * fw) / 3, y, ez, 0, wide * stretch, h, moon);
      pane((q * fw) / 3, y, -ez, 0, wide * stretch, h);
    }
    for (const q of [-1, 1]) for (const e of [-1, 1]) pane(q * ex, y, (e * fd) / 4, Math.PI / 2, 1.35, h, moon);
  };
  storey(w, d, 2.14, 1.32, kind === 'manor' ? 2.1 : 1.35, true);
  for (const q of [-1, 1]) pane(q * 0.475 * stretch, 2.22, d / 2 - 0.3, 0, 0.74 * stretch, 0.96);
  if (kind === 'manor') storey(w * 0.72, d * 0.72, 5.904, 1.03, 1.35, false);
}

/** Timber hall on a stone plinth, front facing +z. */
export function hall(s: Site, o: HallOpts) {
  const { w, d, pal } = o;
  const floors = o.floors ?? 1;
  const fh = o.fh ?? 3;
  const ph = o.plinth ?? 0.6;
  s.b.box(w + 2.2, ph + 1.4, d + 2.2, { c: pal.stone, kind: 3, p: [0, (ph - 1.4) / 2, 0], uv: 4 });
  s.b.box(w + 2.5, 0.14, d + 2.5, { c: '#c9c3b0', kind: 3, p: [0, ph, 0] });
  // Stepped moulding, and cheek stones either side of the stair.
  s.f.box(w + 2.36, 0.09, d + 2.36, { c: '#8f8a7b', c2: '#b9b3a2', p: [0, ph - 0.12, 0] });
  if (ph > 0.55) for (const q of [-1, 1]) s.f.box(0.26, ph * 0.9, Math.max(2, Math.round(ph / 0.22)) * 0.4 + 0.2, { c: '#a39d8c', kind: 3, p: [q * (Math.min(w * 0.21, 2) + 0.12), ph * 0.32, d / 2 + 1.25 + Math.max(2, Math.round(ph / 0.22)) * 0.2], r: [Math.atan2(ph, Math.max(2, Math.round(ph / 0.22)) * 0.4) * 0.5, 0, 0] });
  stand(s, w, d, ph);
  const st = Math.max(2, Math.round(ph / 0.22));
  for (let i = 0; i < st; i++) {
    const y = (ph * (st - i)) / (st + 1);
    s.b.box(Math.min(w * 0.42, 4), y + 0.7, 0.4, { c: '#bdb7a5', kind: 3, p: [0, (y - 0.7) / 2, d / 2 + 1.4 + i * 0.4] });
  }
  let y = ph + 0.07;
  let fw = w;
  let fd = d;
  for (let f = 0; f < floors; f++) {
    const h = f ? fh * 0.78 : fh;
    const nx = Math.max(2, Math.round(fw / 2.6));
    const nz = Math.max(2, Math.round(fd / 2.8));
    const col = (x: number, z: number) => {
      s.b.cyl(0.16, 0.18, h, 10, { c: pal.wood, kind: 9, p: [x, y + h / 2, z] }, true);
      if (!f) s.b.cyl(0.24, 0.31, 0.2, 10, { c: pal.stone, p: [x, y + 0.1, z] });
      s.b.box(0.42, 0.16, 0.42, { c: pal.trim, p: [x, y + h - 0.32, z] });
      s.f.cyl(0.2, 0.2, 0.1, 10, { c: pal.trim, p: [x, y + h - 0.62, z] }, true);
      if (!f) s.f.cyl(0.21, 0.21, 0.07, 10, { c: pal.trim, p: [x, y + 0.27, z] }, true);
      const side = Math.abs(Math.abs(z) - fd / 2) < 0.01;
      bracket(s, x, y + h - 0.22, z, side ? (z > 0 ? 0 : Math.PI) : (Math.sign(x) * Math.PI) / 2, pal);
    };
    for (let i = 0; i <= nx; i++) for (const q of [-1, 1]) col((i / nx - 0.5) * fw, (q * fd) / 2);
    for (let i = 1; i < nz; i++) for (const q of [-1, 1]) col((q * fw) / 2, (i / nz - 0.5) * fd);
    s.b.box(fw + 0.3, 0.26, 0.2, { c: pal.wood, kind: 9, p: [0, y + h - 0.08, fd / 2] }).box(fw + 0.3, 0.26, 0.2, { c: pal.wood, kind: 9, p: [0, y + h - 0.08, -fd / 2] });
    s.b.box(0.2, 0.26, fd + 0.3, { c: pal.wood, kind: 9, p: [fw / 2, y + h - 0.08, 0] }).box(0.2, 0.26, fd + 0.3, { c: pal.wood, kind: 9, p: [-fw / 2, y + h - 0.08, 0] });
    // A second, lower tie beam; in the sect it is painted in blue, green and gold.
    const rich = pal === SECT_PAL || pal.wood === SECT_PAL.wood;
    for (const [n, len, X] of [[nx, fw, true], [nz, fd, false]] as const)
      for (let i = 0; i < n; i++)
        for (const q of [-1, 1]) {
          const u = ((i + 0.5) / n - 0.5) * len;
          const W2 = len / n - 0.36;
          const e = q * ((X ? fd : fw) / 2);
          const put = (sw: number, sh: number, t: number, c: string, du = 0) => s.f.box(X ? sw : t, sh, X ? t : sw, { c, kind: rich ? 0 : 9, p: X ? [u + du, y + h - 0.56, e] : [e, y + h - 0.56, u + du] });
          put(W2, 0.2, 0.12, rich ? '#2b5d78' : pal.wood);
          if (!rich) continue;
          put(W2 * 0.94, 0.13, 0.14, '#d2a64c');
          put(W2 * 0.9, 0.09, 0.15, '#2f7a5c');
          put(W2 * 0.34, 0.12, 0.16, '#a8372c');
          put(W2 * 0.1, 0.07, 0.17, '#f0d58a');
          for (const k of [-1, 1]) put(0.06, 0.14, 0.16, '#e9dcc0', k * W2 * 0.3);
        }
    if (!o.open || f) {
      const iw = fw - 0.7;
      const id = fd - 0.7;
      s.b.box(iw, h - 0.1, id, { c: pal.wall, kind: 10, p: [0, y + h / 2, 0] });
      s.b.box(iw + 0.06, h * 0.22, id + 0.06, { c: pal.wood, kind: 9.5, grain: 1, p: [0, y + h * 0.11, 0] });
      s.b.box(iw + 0.14, 0.08, id + 0.14, { c: pal.wood, kind: 9, p: [0, y + h * 0.23, 0] });
      for (const a of [-1, 1]) for (const e of [-1, 1]) s.f.box(0.16, h, 0.16, { c: pal.wood, kind: 9, p: [(a * iw) / 2, y + h / 2, (e * id) / 2] });
      // Paper windows glow after dark, with a lattice in front.
      const win = (x: number, z: number, r: number) => {
        const ox = Math.sin(r);
        const oz = Math.cos(r);
        s.b.box(1.35, h * 0.44, 0.06, { c: '#f5dfa6', kind: 2, p: [x, y + h * 0.54, z], r: [0, r, 0] });
        for (let k = -2; k <= 2; k++) s.b.box(0.05, h * 0.46, 0.05, { c: pal.wood, p: [x + k * 0.32 * oz + ox * 0.05, y + h * 0.54, z - k * 0.32 * ox + oz * 0.05], r: [0, r, 0] });
        for (const k of [-0.5, 0, 0.5]) s.b.box(1.42, 0.05, 0.05, { c: pal.wood, p: [x + ox * 0.05, y + h * (0.54 + k * 0.44), z + oz * 0.05], r: [0, r, 0] });
        // Heavy frame, sill, and a finer lattice between the main bars.
        const wh = h * 0.44;
        const wy = y + h * 0.54;
        const on = (u: number, v: number, sw: number, sh: number, t: number, out: number, tilt = 0, c = pal.wood) => s.f.box(sw, sh, t, { c, kind: t > 0.08 ? 9 : 0, p: [x + u * oz + ox * out, wy + v, z - u * ox + oz * out], r: [0, r, tilt] });
        for (const k of [-1, 1]) {
          on(k * 0.74, 0, 0.12, wh + 0.2, 0.13, 0.06);
          on(0, (k * (wh + 0.1)) / 2, 1.6, 0.12, 0.13, 0.06);
          on(0, k * wh * 0.25, 1.34, 0.028, 0.04, 0.05);
          on(k * 0.48, 0, 0.028, wh, 0.04, 0.05);
          on(k * 0.16, 0, 0.028, wh, 0.04, 0.05);
        }
        for (const k of [-1, 1]) for (const e of [-1, 1]) on(k * 0.32, (e * wh) / 4, 0.2, 0.2, 0.05, 0.055, Math.PI / 4);
        on(0, -wh / 2 - 0.13, 1.75, 0.07, 0.26, 0.1, 0, pal.trim);
      };
      for (let i = 0; i < nx; i++) {
        const x = ((i + 0.5) / nx - 0.5) * fw;
        if (f || Math.abs(x) > 1) win(x, id / 2 + 0.02, 0);
        win(x, -id / 2 - 0.02, Math.PI);
      }
      for (let i = 0; i < nz; i++) {
        const z = ((i + 0.5) / nz - 0.5) * fd;
        win(iw / 2 + 0.02, z, Math.PI / 2);
        win(-iw / 2 - 0.02, z, -Math.PI / 2);
      }
      if (!f) {
        const dz = id / 2;
        const dh = h * 0.76;
        s.b.box(1.9, dh, 0.1, { c: '#8a3f2c', kind: 9.5, grain: 1, p: [0, y + dh / 2, dz + 0.05] });
        s.b.box(0.06, h * 0.72, 0.13, { c: '#3b2018', p: [0, y + h * 0.38, dz + 0.06] });
        for (const q of [-1, 1]) {
          s.b.box(0.16, dh + 0.14, 0.2, { c: pal.wood, kind: 9, p: [q * 1.02, y + dh / 2, dz + 0.08] });
          // Each leaf: papered lattice above, studded panel below, ring handle between.
          const lx = q * 0.48;
          s.f.box(0.72, dh * 0.42, 0.03, { c: '#f5dfa6', kind: 2, p: [lx, y + dh * 0.72, dz + 0.1] });
          for (let k = -2; k <= 2; k++) s.f.box(0.03, dh * 0.44, 0.04, { c: pal.wood, p: [lx + k * 0.17, y + dh * 0.72, dz + 0.12] });
          for (let k = -3; k <= 3; k++) s.f.box(0.76, 0.03, 0.04, { c: pal.wood, p: [lx, y + dh * (0.72 + k * 0.07), dz + 0.12] });
          s.f.box(0.74, dh * 0.34, 0.04, { c: '#6e2c20', c2: '#9a4a34', p: [lx, y + dh * 0.24, dz + 0.11] });
          for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) s.f.add(new THREE.OctahedronGeometry(0.045, 0), { c: pal.trim, p: [lx + (i - 1) * 0.22, y + dh * (0.24 + (j - 1) * 0.1), dz + 0.14] });
          s.f.ball(0.07, 1, { c: '#b98a48', kind: 11, p: [q * 0.17, y + dh * 0.45, dz + 0.13], s: [1, 1, 0.6] }).add(new THREE.TorusGeometry(0.08, 0.014, 5, 14), { c: '#d9b066', kind: 11, p: [q * 0.17, y + dh * 0.41, dz + 0.17] });
          // Red couplets beside the door.
          s.f.box(0.3, dh * 0.74, 0.03, { c: '#a82a22', c2: '#c43a2c', p: [q * 1.34, y + dh * 0.54, dz + 0.04] });
          for (let k = 0; k < 4; k++) glyph(s.f, q * 1.34, y + dh * (0.8 - k * 0.175), dz + 0.06, 0.2, k * 3 + (q > 0 ? 1 : 12) + Math.round(w), '#f0cf7a');
        }
        s.b.box(2.3, 0.18, 0.24, { c: pal.wood, kind: 9, p: [0, y + dh + 0.06, dz + 0.1] }).box(2.1, 0.1, 0.3, { c: '#a39d8c', p: [0, y + 0.05, dz + 0.12] });
        const by = y + h * 0.89;
        s.b.box(2, 0.6, 0.1, { c: '#1f2a2c', p: [0, by, fd / 2 + 0.16] });
        for (const q of [-1, 1]) s.b.box(2.12, 0.07, 0.15, { c: pal.trim, p: [0, by + q * 0.3, fd / 2 + 0.17] }).box(0.07, 0.6, 0.15, { c: pal.trim, p: [q * 1.03, by, fd / 2 + 0.17] });
        for (let k = 0; k < 3; k++) glyph(s.f, (k - 1) * 0.55, by, fd / 2 + 0.225, 0.38, k * 5 + Math.round(w * 3 + d), '#f0cf7a');
        s.solid(0, 0, iw / 2, id / 2, ph + h + 3);
      } else {
        // Balcony rail round every upper storey.
        for (const [len, off, X] of [[fw + 0.9, fd / 2 + 0.45, true], [fd + 0.9, fw / 2 + 0.45, false]] as const) {
          const n = Math.round(len / 0.9);
          for (const q of [-1, 1]) {
            for (const [ry, rh] of [[0.62, 0.08], [0.36, 0.05]]) s.f.box(X ? len : 0.08, rh, X ? 0.08 : len, { c: pal.wood, p: X ? [0, y + ry, q * off] : [q * off, y + ry, 0] });
            for (let i = 0; i <= n; i++) {
              const u = (i / n - 0.5) * len;
              s.f.box(0.09, 0.72, 0.09, { c: pal.wood, c2: pal.trim, p: X ? [u, y + 0.36, q * off] : [q * off, y + 0.36, u] });
              if (i < n) for (const k of [-1, 1]) s.f.box(X ? 0.5 : 0.03, 0.035, X ? 0.03 : 0.5, { c: pal.trim, p: X ? [u + len / n / 2, y + 0.18, q * off] : [q * off, y + 0.18, u + len / n / 2], r: X ? [0, 0, k * 0.5] : [k * 0.5, 0, 0] });
            }
          }
        }
      }
    }
    y += h;
    const last = f === floors - 1;
    roof(s, fw + 2.6, fd + 2.6, y, last ? Math.min(fw, fd) * 0.42 + 0.5 : 1.35, pal, 0.5 + fw * 0.05);
    if (!f) for (const q of [-1, 1]) lantern(s, q * (fw / 2 - 0.5), y - 0.35, fd / 2 + 0.75);
    y += last ? 0 : 1.05;
    fw *= 0.72;
    fd *= 0.72;
  }
}

export function lantern(s: Site, x: number, y: number, z: number, c = '#ff8a4a') {
  s.b.cyl(0.02, 0.02, 0.4, 3, { c: '#3b2620', p: [x, y, z] });
  s.b.add(new THREE.SphereGeometry(0.24, 12, 8), { c, c2: '#ffc27a', kind: 2, p: [x, y - 0.42, z], s: [1, 1.15, 1] });
  s.b.cyl(0.13, 0.13, 0.07, 8, { c: '#c79a4a', p: [x, y - 0.17, z] }).cyl(0.03, 0.05, 0.3, 5, { c: '#c0392b', p: [x, y - 0.86, z] });
  // Paper ribs, foot ring, and a knotted tassel.
  for (let i = 0; i < 4; i++) s.f.add(new THREE.TorusGeometry(0.243, 0.007, 3, 18), { c: '#a8442a', p: [x, y - 0.42, z], s: [1, 1.15, 1], r: [0, (i * Math.PI) / 4, 0] });
  s.f.cyl(0.11, 0.11, 0.05, 8, { c: '#c79a4a', p: [x, y - 0.68, z] }).ball(0.035, 0, { c: '#e9c46a', p: [x, y - 0.74, z] }).cyl(0.045, 0.045, 0.03, 6, { c: '#e9c46a', p: [x, y - 0.8, z] });
  s.lamp(x, y - 0.42, z);
}

export function lampPost(s: Site) {
  s.b.cyl(0.07, 0.1, 2.9, 8, { c: '#5a3c2c', kind: 9, p: [0, 1.4, 0] }).box(1, 0.09, 0.09, { c: '#5a3c2c', kind: 9, p: [0.3, 2.75, 0] }).box(0.5, 0.35, 0.5, { c: '#a8a294', kind: 3, p: [0, 0.1, 0] });
  // Carved brace, iron bands, a chamfered foot and a small roof over the light.
  s.f.box(0.06, 0.62, 0.05, { c: '#5a3c2c', kind: 9, p: [0.24, 2.48, 0], r: [0, 0, -0.8] }).cyl(0.13, 0.17, 0.1, 8, { c: '#8f8a7b', p: [0, 0.32, 0] });
  for (const y of [0.55, 2.2]) s.f.cyl(0.105, 0.105, 0.06, 8, { c: '#3a3836', p: [0, y, 0] }, true);
  s.f.add(new THREE.ConeGeometry(0.1, 0.18, 6), { c: '#b98a48', p: [0, 2.94, 0] }).add(new THREE.TorusGeometry(0.07, 0.02, 4, 10, 4.5), { c: '#5a3c2c', p: [0.83, 2.82, 0], r: [0, 0, -1.2] });
  s.f.add(new THREE.ConeGeometry(0.3, 0.14, 8), { c: '#39454f', c2: '#67767c', p: [0.65, 2.52, 0] });
  lantern(s, 0.65, 2.6, 0);
  s.solid(0, 0, 0.2, 0, 3);
}

/** Memorial gate. */
/** With `sculpted`, a model from Blender stands here and only its collisions and lit lanterns are added. */
export function gate(s: Site, w: number, pal: Palette, sculpted = false) {
  for (const x of [-w / 2, w / 2, -w / 2 - 2.4, w / 2 + 2.4]) s.solid(x, 0, 0.5, 0, 7);
  for (const q of [-1, 1]) lantern(s, q * w * 0.28, 5, 0.1);
  if (sculpted) return;
  for (const x of [-w / 2, w / 2, -w / 2 - 2.4, w / 2 + 2.4]) {
    const tall = Math.abs(x) <= w / 2 + 0.01 ? 6.6 : 4.6;
    s.b.cyl(0.26, 0.3, tall, 12, { c: pal.wood, kind: 9, p: [x, tall / 2, 0] }).box(1.1, 0.9, 1.5, { c: pal.stone, kind: 3, p: [x, 0.25, 0] });
    // Drum stones clasp the foot of each post.
    s.f.box(1.2, 0.12, 1.6, { c: '#8f8a7b', c2: '#c9c3b0', p: [x, 0.72, 0] });
    for (const q of [-1, 1]) {
      s.f.add(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 18).rotateZ(Math.PI / 2), { c: '#a8a292', c2: '#cfcab8', p: [x, 1.16, q * 0.52] });
      for (const e of [-1, 1]) s.f.add(new THREE.TorusGeometry(0.32, 0.03, 4, 18), { c: '#8f8a7b', p: [x + e * 0.12, 1.16, q * 0.52], r: [0, Math.PI / 2, 0] }).ball(0.12, 0, { c: '#cfcab8', p: [x + e * 0.12, 1.16, q * 0.52], s: [0.5, 1, 1] });
    }
    for (const y of [1.5, tall - 0.5]) s.f.cyl(0.32, 0.32, 0.12, 12, { c: pal.trim, p: [x, y, 0] }, true);
    bracket(s, x, tall - 0.42, 0.12, 0, pal);
    bracket(s, x, tall - 0.42, -0.12, Math.PI, pal);
  }
  s.b.box(w + 1, 0.45, 0.4, { c: pal.wood, kind: 9, p: [0, 5.3, 0] }).box(w + 1, 0.3, 0.35, { c: pal.trim, p: [0, 6.3, 0] }).box(w * 0.5, 0.95, 0.24, { c: '#17282c', p: [0, 5.85, 0] });
  for (const q of [-1, 1]) {
    s.b.box(2.6, 0.32, 0.3, { c: pal.wood, kind: 9, p: [q * (w / 2 + 1.2), 3.7, 0] });
    for (const e of [-1, 1]) s.b.box(w * 0.5 + 0.12, 0.08, 0.3, { c: pal.trim, p: [0, 5.85 + e * 0.46, 0] }).box(0.08, 0.95, 0.3, { c: pal.trim, p: [e * w * 0.25, 5.85, 0] });
    for (let k = 0; k < 4; k++) glyph(s.f, q * (k - 1.5) * w * 0.115, 5.85, q * 0.135, 0.62, k * 4 + 2, '#f0cf7a', q > 0 ? 0 : Math.PI);
    // Painted panels along the great beam, carved spandrels where it meets the posts.
    for (let k = 0; k < 5; k++) {
      const u = (k - 2) * w * 0.19;
      s.f.box(w * 0.165, 0.3, 0.03, { c: '#d2a64c', p: [u, 5.3, q * 0.21] }).box(w * 0.15, 0.23, 0.03, { c: k % 2 ? '#2b5d78' : '#2f7a5c', p: [u, 5.3, q * 0.222] }).ball(0.09, 0, { c: '#e9dcc0', p: [u, 5.3, q * 0.23], s: [1.6, 1, 0.3] });
    }
    for (let k = 0; k < 3; k++) s.f.box(0.9 - k * 0.26, 0.15, 0.16, { c: pal.trim, c2: pal.wood, p: [q * (w / 2 - 0.62 + k * 0.13), 4.99 - k * 0.15, 0] });
  }
  const x0 = s.b.base.clone();
  const sub = (x: number, y: number, rw: number) => {
    s.b.base.copy(x0).multiply(new THREE.Matrix4().makeTranslation(x, y, 0));
    roof(s, rw, 2.6, 0, 1.1, pal, 0.75);
    s.b.base.copy(x0);
  };
  sub(0, 6.6, w + 2.2);
  sub(-w / 2 - 1.7, 4.6, 3.4);
  sub(w / 2 + 1.7, 4.6, 3.4);
}

export function stall(s: Site, c: string) {
  const W = '#8a5e3e';
  s.b.box(2.6, 0.84, 1.1, { c: W, kind: 9.5, grain: 1, p: [0, 0.46, 0] }).box(2.8, 0.1, 1.3, { c: '#a37a4e', kind: 9.5, p: [0, 0.93, 0] });
  for (const x of [-1.3, 1.3]) for (const z of [-0.6, 0.9]) s.b.cyl(0.05, 0.06, 2.5, 7, { c: '#6a4632', kind: 9, p: [x, 1.25, z] });
  // Striped awning sagging a little between its poles, scalloped along the front.
  for (let i = 0; i < 8; i++) {
    const x = -1.4 + i * 0.4;
    const col = i % 2 ? '#efe4c8' : c;
    const sag = -0.07 * Math.sin(((i + 0.5) / 8) * Math.PI);
    s.b.box(0.4, 0.04, 2.1, { c: col, p: [x, 2.5 + sag, 0.15], r: [0.16, 0, 0] });
    s.f.add(new THREE.CircleGeometry(0.2, 8, Math.PI, Math.PI), { c: col, p: [x, 2.33 + sag, 1.2] }).add(new THREE.CircleGeometry(0.2, 8, Math.PI, Math.PI), { c: col, p: [x, 2.33 + sag, 1.195], r: [0, Math.PI, 0] }).box(0.4, 0.07, 0.02, { c: col, p: [x, 2.34 + sag, 1.19] });
  }
  for (const z of [-0.6, 0.9]) s.f.cyl(0.035, 0.035, 2.7, 6, { c: '#6a4632', p: [0, 2.42 - (z + 0.6) * 0.16, z], r: [0, 0, Math.PI / 2] });
  s.f.box(2.5, 0.06, 0.9, { c: '#7a5236', kind: 9.5, p: [0, 1.72, -0.62] });
  // Goods: heaped fruit in shallow trays, jars on the shelf, things hanging from the pole.
  const goods: [string, string][] = [['#d9703a', '#f2a85a'], ['#7d9a3c', '#b8cf6a'], ['#d8b23e', '#f4de86'], ['#b83a4a', '#e8788a'], ['#8a5a8e', '#c79ad0']];
  goods.forEach(([a, b], i) => {
    const x = -1.08 + i * 0.54;
    s.f.box(0.5, 0.1, 1.05, { c: '#b08a58', kind: 9, p: [x, 1.0, 0.02] }).box(0.44, 0.03, 0.98, { c: '#4a3424', p: [x, 1.05, 0.02] });
    for (let k = 0; k < 11; k++) s.f.ball(0.075, 0, { c: a, c2: b, p: [x + ((k % 3) - 1) * 0.135 + (k > 8 ? 0.07 : 0), 1.1 + (k > 8 ? 0.1 : 0), -0.32 + Math.floor(k / 3) * 0.24 - (k > 8 ? 0.42 : 0)] });
  });
  for (let i = 0; i < 6; i++) {
    const x = -1 + i * 0.4;
    const col = ['#5a7a86', '#9a5a3a', '#c9b48a'][i % 3];
    s.f.cyl(0.07, 0.1, 0.2, 8, { c: col, p: [x, 1.85, -0.62] }).cyl(0.045, 0.06, 0.06, 8, { c: '#3b2a22', p: [x, 1.98, -0.62] });
    if (i % 2) for (let k = 0; k < 3; k++) s.f.ball(0.055, 0, { c: '#c0432e', c2: '#ef8a4a', p: [x, 2.1 - k * 0.12, 0.72] });
    else s.f.cyl(0.01, 0.07, 0.32, 5, { c: '#6f8f4a', c2: '#a8a05a', p: [x, 2.06, 0.72] });
  }
  s.f.box(0.62, 0.95, 0.03, { c: '#efe4c8', p: [1.62, 1.75, 0.9] }).box(0.7, 0.05, 0.05, { c: '#6a4632', p: [1.62, 2.24, 0.9] });
  for (const k of [0, 1]) glyph(s.f, 1.62, 1.96 - k * 0.42, 0.925, 0.34, 7 + k + c.length + c.charCodeAt(2), '#2a2422');
  s.solid(0, 0.1, 1.4, 0.7, 1);
}

export function well(s: Site) {
  s.b.cyl(1, 1.1, 0.9, 16, { c: '#a8a292', kind: 3, uv: 6, p: [0, 0.45, 0] }, true).cyl(0.85, 0.85, 0.1, 16, { c: '#2a5a64', p: [0, 0.55, 0] }).cyl(0.86, 0.86, 0.6, 16, { c: '#5a564c', p: [0, 0.62, 0] }, true);
  s.b.add(new THREE.TorusGeometry(0.97, 0.12, 6, 20), { c: '#8f8a7b', c2: '#cfcab8', p: [0, 0.92, 0], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.8] });
  for (const x of [-0.95, 0.95]) {
    s.b.cyl(0.08, 0.09, 2.4, 8, { c: '#6a4632', kind: 9, p: [x, 1.2, 0] });
    for (const q of [-1, 1]) s.f.box(0.06, 0.5, 0.06, { c: '#6a4632', kind: 9, p: [x, 2.06, q * 0.18], r: [q * 0.75, 0, 0] });
  }
  // Windlass wound with rope, a bucket hanging over the water and another on the rim.
  s.f.cyl(0.1, 0.1, 1.9, 9, { c: '#7a5236', kind: 9, p: [0, 1.75, 0], r: [0, 0, Math.PI / 2] });
  for (let i = 0; i < 7; i++) s.f.add(new THREE.TorusGeometry(0.115, 0.022, 4, 12), { c: '#c9ab74', p: [-0.16 + i * 0.05, 1.75, 0], r: [0, Math.PI / 2, 0] });
  s.f.cyl(0.018, 0.018, 0.62, 5, { c: '#c9ab74', p: [0.02, 1.42, 0.11] }).box(0.05, 0.34, 0.05, { c: '#5a3c2c', p: [1.1, 1.62, 0] }).box(0.2, 0.05, 0.05, { c: '#5a3c2c', p: [1.2, 1.46, 0] });
  for (const [x, y, z] of [[0.02, 1.0, 0.11], [0.62, 1.12, 0.72]]) {
    s.f.cyl(0.19, 0.15, 0.28, 12, { c: '#8a5e3e', kind: 9.5, grain: 1, p: [x, y, z] }, true).cyl(0.17, 0.17, 0.02, 12, { c: '#2a5a64', p: [x, y + 0.06, z] });
    for (const q of [-0.08, 0.09]) s.f.cyl(0.185 + q * 0.12, 0.183 + q * 0.12, 0.025, 12, { c: '#3a3836', p: [x, y + q, z] }, true);
    s.f.add(new THREE.TorusGeometry(0.17, 0.012, 4, 12, Math.PI), { c: '#3a3836', p: [x, y + 0.13, z] });
  }
  const b = s.b.base.clone();
  s.b.base.multiply(new THREE.Matrix4().makeTranslation(0, 2.35, 0));
  roof(s, 3, 2.2, 0, 0.8, VILLAGE_PAL, 0.3);
  s.b.base.copy(b);
  s.solid(0, 0, 1.1, 0, 1);
}

/** Waystone: carved stele around a floating bead. A sculpted model, when there is one, takes the place of the stonework. */
export function shrine(s: Site, sculpted = false) {
  s.lamp(0, 2.3, 0, 10, TEAL);
  s.plat(0, 0, 1.4, 1.4, 0.55);
  for (const q of [-1, 1]) s.solid(q * 0.95, 0, 0.26, 0.36, 3.4);
  // An inlaid ring under the bead.
  s.b.add(new THREE.TorusGeometry(0.92, 0.035, 4, 28), { c: '#8fe3d0', kind: 5, p: [0, 0.6, 0], r: [Math.PI / 2, 0, 0] });
  if (sculpted) {
    // A lit jade in each gilt setting of the pillars, following their lean (see art/waystone.py).
    for (const q of [-1, 1])
      for (const h of [0.95, 1.55, 2.15])
        for (const e of [-1, 1]) {
          const x = e * (0.147 - (h - 0.33) * 0.01);
          s.b.add(new THREE.OctahedronGeometry(0.085), { c: '#4fd8c0', c2: '#c8fff2', kind: 5, p: [q * (1.1 + x - 0.0879 * h), 0.56 + h + 0.0879 * x, 0], s: [0.3, 1.9, 1], r: [0, 0, q * 0.088] });
        }
    return;
  }
  s.b.cyl(1.7, 1.95, 0.4, 8, { c: '#a8a392', kind: 3, uv: 5, p: [0, 0.1, 0] }).cyl(1.2, 1.35, 0.35, 8, { c: '#b8b3a0', kind: 6, p: [0, 0.42, 0] });
  // Trigram bars on each side of the base, and a lotus skirt round the upper step.
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * TAU) / 8;
    for (let k = 0; k < 3; k++) {
      const split = (i >> k) & 1;
      for (const e of split ? [-1, 1] : [0]) s.f.box(split ? 0.2 : 0.48, 0.045, 0.04, { c: '#6f6a5c', p: [Math.sin(a) * 1.72 + Math.cos(a) * e * 0.14, 0.02 + k * 0.09, Math.cos(a) * 1.72 - Math.sin(a) * e * 0.14], r: [0, a, 0] });
    }
  }
  for (let i = 0; i < 20; i++) {
    const a = (i * TAU) / 20;
    s.f.ball(0.17, 0, { c: '#8f8a7b', c2: '#dcd6c4', p: [Math.sin(a) * 1.34, 0.36, Math.cos(a) * 1.34], s: [0.9, 1.1, 0.45], r: [0, a, 0] });
  }
  for (const q of [-1, 1]) {
    for (let k = 0; k < 4; k++) s.f.box(0.2, 0.06, 0.03, { c: '#8fe3d0', kind: 5, p: [q * (0.97 - k * 0.035), 1.35 + k * 0.38, -0.29], r: [0, 0, q * 0.1 + (k % 2 ? 0.5 : -0.5)] });
    s.f.box(0.5, 0.2, 0.72, { c: '#8f8a7b', c2: '#c4bfae', p: [q * 1.09, 0.66, 0] }).add(new THREE.ConeGeometry(0.12, 0.34, 6), { c: '#b98a48', kind: 11, p: [q * 0.79, 3.62, 0], r: [0, 0, q * 0.1] });
  }
  // Bronze bands on the step and the pillars.
  s.b.add(new THREE.TorusGeometry(1.24, 0.05, 5, 8), { c: '#b98a48', p: [0, 0.58, 0], r: [Math.PI / 2, 0, Math.PI / 8] });
  for (const q of [-1, 1]) for (const y of [0.95, 2.95]) s.b.box(0.42, 0.13, 0.63, { c: '#a87c3e', c2: '#d9b066', p: [q * (0.95 - (y - 1.9) * 0.1), y, 0], r: [0, 0, q * 0.1] });
  for (const q of [-1, 1]) {
    s.b.box(0.34, 3, 0.55, { c: '#8a9592', c2: '#b9c3b8', kind: 6, p: [q * 0.95, 1.9, 0], r: [0, 0, q * 0.1] });
    s.b.add(new THREE.TorusGeometry(0.55, 0.12, 5, 8, 1.9), { c: '#a9b3a8', p: [q * 0.62, 3.35, 0], r: [0, 0, q > 0 ? -0.1 : 1.35] });
    s.b.box(0.06, 1.7, 0.06, { c: '#8fe3d0', kind: 5, p: [q * 0.93, 1.9, 0.29], r: [0, 0, q * 0.1] });
  }
}

export function giantSword(s: Site, h: number) {
  const b = s.b.base.clone();
  s.b.base.multiply(new THREE.Matrix4().makeRotationZ(0.16));
  const w = h * 0.07;
  s.b.cyl(w * 0.72, w * 0.55, h * 0.72, 4, { c: '#5c6a68', c2: '#a8b8b2', kind: 6, p: [0, h * 0.34, 0], s: [1, 1, 0.26] });
  s.b.cyl(w * 0.1, w * 0.1, h * 0.6, 4, { c: '#7fe0d0', kind: 5, p: [0, h * 0.36, 0], s: [1, 1, 1.9] });
  s.b.box(w * 3.6, h * 0.035, w * 0.9, { c: '#8a6a3a', c2: '#c9a45a', kind: 11, p: [0, h * 0.71, 0] });
  // Runes down the blade, a beast-mask guard, wire binding on the grip, and moss where it meets the rock.
  for (const q of [-1, 1]) {
    for (let k = 0; k < 9; k++) glyph(s.b, 0, h * (0.14 + k * 0.058), q * w * 0.2, w * 0.42, k * 3 + 1, '#a8fff0', q > 0 ? 0 : Math.PI);
    s.b.ball(w * 0.5, 1, { c: '#a87c3e', c2: '#e0b860', kind: 11, p: [0, h * 0.71, q * w * 0.36], s: [1.1, 0.8, 0.5] });
    for (const e of [-1, 1]) s.b.ball(w * 0.1, 0, { c: '#a8fff0', kind: 5, p: [e * w * 0.22, h * 0.718, q * w * 0.58] });
  }
  for (let k = 0; k < 10; k++) s.b.add(new THREE.TorusGeometry(w * 0.25, w * 0.035, 4, 12), { c: '#c9a45a', p: [0, h * (0.74 + k * 0.018), 0], r: [Math.PI / 2 + (k % 2 ? 0.2 : -0.2), 0, 0] });
  for (const q of [-1, 1]) s.b.add(new THREE.ConeGeometry(h * 0.02, h * 0.07, 5), { c: '#c9a45a', p: [q * w * 1.8, h * 0.74, 0], r: [0, 0, -q * 0.5] });
  s.b.cyl(w * 0.24, w * 0.24, h * 0.2, 8, { c: '#4a3a34', p: [0, h * 0.82, 0] }).ball(w * 0.42, 1, { c: '#c9a45a', p: [0, h * 0.94, 0] });
  s.b.base.copy(b);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    s.b.add(boulder(2, i), { c: '#77776c', c2: '#b4b5a0', kind: 6, p: [Math.cos(a) * w * 1.6, 0.4, Math.sin(a) * w * 1.6], s: 1.4 + (i % 3) * 0.8 });
  }
  s.solid(0, 0, w * 0.7, 0, h);
}

/** Flat boat-shaped rock hanging in the sky. */
export const isleEdge = (r: number, a: number) => r * (0.86 + 0.16 * noise2(Math.cos(a) * 1.7 + r, Math.sin(a) * 1.7 - r));
export const isleTop = (r: number, d: number, x: number, z: number) => 1.6 * (1 - (d / r) ** 2) + noise2(x * 0.12, z * 0.12) * 0.5;
export function isleGeo(r: number, cx: number, cz: number) {
  const b = new Builder();
  const A = 44;
  const R = 8;
  const mk = (top: boolean) => {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= R; j++)
      for (let i = 0; i <= A; i++) {
        const a = (i / A) * TAU;
        const f = j / R;
        const e = isleEdge(r, a) * f;
        const x = Math.cos(a) * e;
        const z = Math.sin(a) * e;
        const rough = fbm(x * 0.14 + cx, z * 0.14 + cz, 3);
        const y = top ? isleTop(r, e, cx + x, cz + z) - (j === R ? 0.8 : 0) : j === R ? -0.8 : -(r * 1.05) * Math.pow(1 - f, 1.1) * (1 + rough * 0.7) - 1.4;
        pos.push(x, y, z);
      }
    for (let j = 0; j < R; j++)
      for (let i = 0; i < A; i++) {
        const q = j * (A + 1) + i;
        if (top) idx.push(q, q + 1, q + A + 1, q + 1, q + A + 2, q + A + 1);
        else idx.push(q, q + A + 1, q + 1, q + 1, q + A + 1, q + A + 2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // The first and last columns are the same edge: share one normal so no seam shows.
    const nr = g.attributes.normal;
    for (let j = 0; j <= R; j++) {
      const p = j * (A + 1);
      const v = new THREE.Vector3().fromBufferAttribute(nr, p).add(new THREE.Vector3().fromBufferAttribute(nr, p + A)).normalize();
      nr.setXYZ(p, v.x, v.y, v.z);
      nr.setXYZ(p + A, v.x, v.y, v.z);
    }
    return g;
  };
  b.add(mk(true), { c: '#7f9c4c', c2: '#a9b862' });
  b.add(mk(false), { c: '#6b665f', c2: '#b5aa90', kind: 6 });
  // Broken spurs of rock below, roots trailing over the rim.
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + r;
    const f = 0.25 + 0.5 * hash2(i, Math.round(r));
    const e = isleEdge(r, a) * f;
    b.add(boulder(2, i), { c: '#5f5b56', c2: '#a89f8a', kind: 6, p: [Math.cos(a) * e, -r * 0.92 * Math.pow(1 - f, 1.1) - 1.6, Math.sin(a) * e], s: [r * 0.1, r * (0.3 + 0.16 * hash2(i, 3)), r * 0.1], r: [0.2, i, 0.1] });
  }
  const vines = Math.round(r * 1.6);
  for (let i = 0; i < vines; i++) {
    const a = (i / vines) * TAU + hash2(i, 4) * 0.2;
    const e = isleEdge(r, a);
    const L = 1.2 + hash2(i, Math.round(cx)) * r * 0.14;
    b.cyl(0.07, 0.02, L, 4, { c: '#4d6a34', c2: '#7f9c4c', p: [Math.cos(a) * (e + 0.03), -0.9 - L / 2, Math.sin(a) * (e + 0.03)], r: [Math.sin(a) * -0.08, 0, Math.cos(a) * 0.08] }, true);
    if (i % 2) b.add(boulder(1, i % 12), { c: '#6b665f', c2: '#b5aa90', kind: 6, p: [Math.cos(a) * e * 0.97, -0.6, Math.sin(a) * e * 0.97], s: [0.9 + hash2(i, 8), 0.7, 0.9 + hash2(i, 9)] });
  }
  return b.build();
}
