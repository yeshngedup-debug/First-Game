import * as THREE from 'three';
import { fbm, noise2, TAU } from '../core/math';
import { Builder, blob, propMat } from './materials';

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
  solids: Solid[] = [];
  plats: Platform[] = [];
  private o = { x: 0, y: 0, z: 0, r: 0 };
  constructor(public ox: number, public oy: number, public oz: number) {}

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
  solid(lx: number, lz: number, hw: number, hd: number, h: number, y0 = 0) {
    this.solids.push({ ...this.w(lx, lz), hw, hd, rot: this.o.r, y0: this.oy + this.o.y + y0 - 1, y1: this.oy + this.o.y + y0 + h });
  }
  plat(lx: number, lz: number, hw: number, hd: number, y: number) {
    this.plats.push({ ...this.w(lx, lz), hw, hd, rot: this.o.r, y: this.oy + this.o.y + y });
  }
  mesh(shadow = true) {
    const m = new THREE.Mesh(this.b.build(), propMat);
    m.position.set(this.ox, this.oy, this.oz);
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.updateMatrixWorld();
    m.matrixAutoUpdate = false;
    return m;
  }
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
        uv.push((s * len) / 0.42, t * 7);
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
  }
  const L = Math.max(rx, rz) * 2 + 0.7;
  s.b.box(rx >= rz ? L : 0.28, 0.32, rx >= rz ? 0.28 : L, { c: p.roof, c2: p.trim, p: [0, y + h + 0.08, 0] });
  if (rx + rz > 0.4) for (const q of [-1, 1]) s.b.add(new THREE.ConeGeometry(0.17, 0.62, 5), { c: p.trim, p: [q * (rx + 0.25), y + h + 0.45, q * rz], r: [0, 0, -q * 0.35] });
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
/** Timber hall on a stone plinth, front facing +z. */
export function hall(s: Site, o: HallOpts) {
  const { w, d, pal } = o;
  const floors = o.floors ?? 1;
  const fh = o.fh ?? 3;
  const ph = o.plinth ?? 0.6;
  s.b.box(w + 2.2, ph + 1.4, d + 2.2, { c: pal.stone, kind: 3, p: [0, (ph - 1.4) / 2, 0], uv: 4 });
  s.b.box(w + 2.5, 0.14, d + 2.5, { c: '#c9c3b0', p: [0, ph, 0] });
  s.plat(0, 0, w / 2 + 1.25, d / 2 + 1.25, ph + 0.07);
  const st = Math.max(2, Math.round(ph / 0.22));
  for (let i = 0; i < st; i++) {
    const y = (ph * (st - i)) / (st + 1);
    s.b.box(Math.min(w * 0.42, 4), y + 0.7, 0.4, { c: '#bdb7a5', p: [0, (y - 0.7) / 2, d / 2 + 1.4 + i * 0.4] });
    s.plat(0, d / 2 + 1.4 + i * 0.4, Math.min(w * 0.21, 2), 0.22, y);
  }
  let y = ph + 0.07;
  let fw = w;
  let fd = d;
  for (let f = 0; f < floors; f++) {
    const h = f ? fh * 0.78 : fh;
    const nx = Math.max(2, Math.round(fw / 2.6));
    const nz = Math.max(2, Math.round(fd / 2.8));
    const col = (x: number, z: number) => {
      s.b.cyl(0.16, 0.18, h, 7, { c: pal.wood, p: [x, y + h / 2, z] }, true);
      if (!f) s.b.cyl(0.24, 0.3, 0.2, 7, { c: pal.stone, p: [x, y + 0.1, z] });
      s.b.box(0.6, 0.18, 0.6, { c: pal.trim, p: [x, y + h - 0.25, z] });
    };
    for (let i = 0; i <= nx; i++) for (const q of [-1, 1]) col((i / nx - 0.5) * fw, (q * fd) / 2);
    for (let i = 1; i < nz; i++) for (const q of [-1, 1]) col((q * fw) / 2, (i / nz - 0.5) * fd);
    s.b.box(fw + 0.3, 0.26, 0.2, { c: pal.wood, p: [0, y + h - 0.08, fd / 2] }).box(fw + 0.3, 0.26, 0.2, { c: pal.wood, p: [0, y + h - 0.08, -fd / 2] });
    s.b.box(0.2, 0.26, fd + 0.3, { c: pal.wood, p: [fw / 2, y + h - 0.08, 0] }).box(0.2, 0.26, fd + 0.3, { c: pal.wood, p: [-fw / 2, y + h - 0.08, 0] });
    if (!o.open || f) {
      const iw = fw - 0.7;
      const id = fd - 0.7;
      s.b.box(iw, h - 0.1, id, { c: pal.wall, c2: '#d9c9a4', p: [0, y + h / 2, 0] });
      s.b.box(iw + 0.06, h * 0.22, id + 0.06, { c: pal.wood, p: [0, y + h * 0.11, 0] });
      // Paper windows glow after dark, with a lattice in front.
      const win = (x: number, z: number, r: number) => {
        const ox = Math.sin(r);
        const oz = Math.cos(r);
        s.b.box(1.35, h * 0.44, 0.06, { c: '#f5dfa6', kind: 2, p: [x, y + h * 0.54, z], r: [0, r, 0] });
        for (let k = -2; k <= 2; k++) s.b.box(0.05, h * 0.46, 0.05, { c: pal.wood, p: [x + k * 0.32 * oz + ox * 0.05, y + h * 0.54, z - k * 0.32 * ox + oz * 0.05], r: [0, r, 0] });
        for (const k of [-0.5, 0, 0.5]) s.b.box(1.42, 0.05, 0.05, { c: pal.wood, p: [x + ox * 0.05, y + h * (0.54 + k * 0.44), z + oz * 0.05], r: [0, r, 0] });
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
        s.b.box(1.9, h * 0.76, 0.1, { c: pal.wood, c2: '#a9543a', p: [0, y + h * 0.38, id / 2 + 0.05] });
        s.b.box(0.06, h * 0.72, 0.13, { c: '#3b2018', p: [0, y + h * 0.38, id / 2 + 0.06] });
        for (const q of [-1, 1]) s.b.ball(0.08, 0, { c: pal.trim, p: [q * 0.2, y + h * 0.4, id / 2 + 0.14] });
        s.b.box(2, 0.6, 0.1, { c: '#1f2a2c', p: [0, y + h * 0.89, fd / 2 + 0.16] }).box(1.5, 0.12, 0.13, { c: pal.trim, p: [0, y + h * 0.89, fd / 2 + 0.17] });
        s.solid(0, 0, iw / 2, id / 2, ph + h + 3);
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
  s.b.add(new THREE.SphereGeometry(0.24, 8, 6), { c, c2: '#ffc27a', kind: 2, p: [x, y - 0.42, z], s: [1, 1.15, 1] });
  s.b.cyl(0.13, 0.13, 0.07, 6, { c: '#c79a4a', p: [x, y - 0.17, z] }).cyl(0.03, 0.05, 0.3, 4, { c: '#c0392b', p: [x, y - 0.82, z] });
}

export function lampPost(s: Site) {
  s.b.cyl(0.07, 0.1, 2.9, 6, { c: '#4d3226', p: [0, 1.4, 0] }).box(1, 0.09, 0.09, { c: '#4d3226', p: [0.3, 2.75, 0] }).box(0.5, 0.35, 0.5, { c: '#9b968a', p: [0, 0.1, 0] });
  lantern(s, 0.65, 2.6, 0);
  s.solid(0, 0, 0.2, 0, 3);
}

/** Memorial gate. */
export function gate(s: Site, w: number, pal: Palette) {
  for (const x of [-w / 2, w / 2, -w / 2 - 2.4, w / 2 + 2.4]) {
    const tall = Math.abs(x) <= w / 2 + 0.01 ? 6.6 : 4.6;
    s.b.cyl(0.26, 0.3, tall, 8, { c: pal.wood, p: [x, tall / 2, 0] }).box(1.1, 0.9, 1.5, { c: pal.stone, kind: 3, uv: 2, p: [x, 0.25, 0] });
    s.solid(x, 0, 0.5, 0, 7);
  }
  s.b.box(w + 1, 0.45, 0.4, { c: pal.wood, p: [0, 5.3, 0] }).box(w + 1, 0.3, 0.35, { c: pal.trim, p: [0, 6.3, 0] }).box(w * 0.5, 0.95, 0.24, { c: '#17282c', p: [0, 5.85, 0.18] }).box(w * 0.4, 0.2, 0.28, { c: pal.trim, p: [0, 5.85, 0.2] });
  const x0 = s.b.base.clone();
  const sub = (x: number, y: number, rw: number) => {
    s.b.base.copy(x0).multiply(new THREE.Matrix4().makeTranslation(x, y, 0));
    roof(s, rw, 2.6, 0, 1.1, pal, 0.75);
    s.b.base.copy(x0);
  };
  sub(0, 6.6, w + 2.2);
  sub(-w / 2 - 1.7, 4.6, 3.4);
  sub(w / 2 + 1.7, 4.6, 3.4);
  lantern(s, -w * 0.28, 5, 0.1);
  lantern(s, w * 0.28, 5, 0.1);
}

export function stall(s: Site, c: string) {
  s.b.box(2.6, 0.9, 1.1, { c: '#7a5236', p: [0, 0.45, 0] }).box(2.8, 0.1, 1.3, { c: '#a37a4e', p: [0, 0.93, 0] });
  for (const x of [-1.3, 1.3]) for (const z of [-0.6, 0.9]) s.b.cyl(0.05, 0.05, 2.5, 5, { c: '#5a3a2a', p: [x, 1.25, z] });
  for (let i = 0; i < 6; i++) s.b.box(0.5, 0.06, 2.1, { c: i % 2 ? '#efe4c8' : c, p: [-1.25 + i * 0.5, 2.5, 0.15], r: [0.16, 0, 0] });
  const goods = ['#d9703a', '#8fae4a', '#e0c04a', '#c9485a', '#e9dcc0'];
  for (let i = 0; i < 9; i++) s.b.ball(0.13, 0, { c: goods[i % 5], p: [-1.1 + (i % 5) * 0.53, 1.08, i > 4 ? 0.3 : -0.2] });
  s.solid(0, 0.1, 1.4, 0.7, 1);
}

export function well(s: Site) {
  s.b.cyl(1, 1.1, 0.9, 12, { c: '#9a9484', kind: 3, uv: 6, p: [0, 0.45, 0] }, true).cyl(0.85, 0.85, 0.1, 12, { c: '#2a5a64', p: [0, 0.55, 0] });
  for (const x of [-0.95, 0.95]) s.b.cyl(0.08, 0.08, 2.4, 5, { c: '#5a3a2a', p: [x, 1.2, 0] });
  const b = s.b.base.clone();
  s.b.base.multiply(new THREE.Matrix4().makeTranslation(0, 2.35, 0));
  roof(s, 3, 2.2, 0, 0.8, VILLAGE_PAL, 0.3);
  s.b.base.copy(b);
  s.solid(0, 0, 1.1, 0, 1);
}

/** Waystone: carved stele around a floating bead. */
export function shrine(s: Site) {
  s.b.cyl(1.7, 1.95, 0.4, 8, { c: '#a8a392', kind: 3, uv: 5, p: [0, 0.1, 0] }).cyl(1.2, 1.35, 0.35, 8, { c: '#b8b3a0', p: [0, 0.42, 0] });
  s.plat(0, 0, 1.4, 1.4, 0.55);
  for (const q of [-1, 1]) {
    s.solid(q * 0.95, 0, 0.26, 0.36, 3.4);
    s.b.box(0.34, 3, 0.55, { c: '#7f8a88', c2: '#a9b3a8', p: [q * 0.95, 1.9, 0], r: [0, 0, q * 0.1] });
    s.b.add(new THREE.TorusGeometry(0.55, 0.12, 5, 8, 1.9), { c: '#a9b3a8', p: [q * 0.62, 3.35, 0], r: [0, 0, q > 0 ? -0.1 : 1.35] });
    s.b.box(0.06, 1.7, 0.06, { c: '#8fe3d0', kind: 5, p: [q * 0.93, 1.9, 0.29], r: [0, 0, q * 0.1] });
  }
}

export function giantSword(s: Site, h: number) {
  const b = s.b.base.clone();
  s.b.base.multiply(new THREE.Matrix4().makeRotationZ(0.16));
  const w = h * 0.07;
  s.b.cyl(w * 0.72, w * 0.55, h * 0.72, 4, { c: '#5c6a68', c2: '#a8b8b2', p: [0, h * 0.34, 0], s: [1, 1, 0.26] });
  s.b.cyl(w * 0.1, w * 0.1, h * 0.6, 4, { c: '#7fe0d0', kind: 5, p: [0, h * 0.36, 0], s: [1, 1, 1.9] });
  s.b.box(w * 3.6, h * 0.035, w * 0.9, { c: '#8a6a3a', c2: '#c9a45a', p: [0, h * 0.71, 0] });
  for (const q of [-1, 1]) s.b.add(new THREE.ConeGeometry(h * 0.02, h * 0.07, 5), { c: '#c9a45a', p: [q * w * 1.8, h * 0.74, 0], r: [0, 0, -q * 0.5] });
  s.b.cyl(w * 0.24, w * 0.24, h * 0.2, 8, { c: '#4a3a34', p: [0, h * 0.82, 0] }).ball(w * 0.42, 1, { c: '#c9a45a', p: [0, h * 0.94, 0] });
  s.b.base.copy(b);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    s.b.add(blob(1, 0.6, i, true), { c: '#77776c', c2: '#a7a893', p: [Math.cos(a) * w * 1.6, 0.4, Math.sin(a) * w * 1.6], s: 1.4 + (i % 3) * 0.8 });
  }
  s.solid(0, 0, w * 0.7, 0, h);
}

/** Flat boat-shaped rock hanging in the sky. */
export const isleEdge = (r: number, a: number) => r * (0.86 + 0.16 * noise2(Math.cos(a) * 1.7 + r, Math.sin(a) * 1.7 - r));
export const isleTop = (r: number, d: number, x: number, z: number) => 1.6 * (1 - (d / r) ** 2) + noise2(x * 0.12, z * 0.12) * 0.5;
export function isleGeo(r: number, cx: number, cz: number) {
  const b = new Builder();
  const A = 30;
  const R = 6;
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
    return top ? g : g;
  };
  b.add(mk(true), { c: '#7f9c4c', c2: '#a9b862' });
  b.add(mk(false), { c: '#59585a', c2: '#a39b86' });
  return b.build();
}
