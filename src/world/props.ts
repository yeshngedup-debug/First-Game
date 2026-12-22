import * as THREE from 'three';
import { hash2, TAU } from '../core/math';
import type { Site } from './architecture';
import { boulder, crystal } from './materials';

/** Small furnishings. Anything knee-high or taller also blocks the way. */
const WOOD = '#8a5e3e';
const IRON = '#3a3836';
const up = Math.PI / 2;

function lathe(s: Site, pts: [number, number][], seg: number, o: Parameters<Site['b']['add']>[1], to = s.f) {
  to.add(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), o);
}

export function barrel(s: Site, x: number, z: number, k = 1) {
  lathe(s, [[0.25, 0], [0.31, 0.2], [0.33, 0.42], [0.31, 0.64], [0.26, 0.84]], 14, { c: '#8a5e3e', c2: '#a37a4e', p: [x, 0, z], s: k }, s.b);
  for (let i = 0; i < 14; i++) s.f.box(0.012, 0.8, 0.012, { c: '#4d3226', p: [x + Math.sin((i * TAU) / 14) * 0.322 * k, 0.42 * k, z + Math.cos((i * TAU) / 14) * 0.322 * k], s: k });
  for (const y of [0.13, 0.7]) s.f.cyl(0.325, 0.32, 0.06, 14, { c: IRON, p: [x, y * k, z], s: k }, true);
  s.f.cyl(0.25, 0.25, 0.03, 14, { c: '#a37a4e', kind: 9.5, p: [x, 0.82 * k, z], s: k });
  s.solid(x, z, 0.36 * k, 0, 1);
}
export function crate(s: Site, x: number, z: number, r = 0, k = 0.7, y = 0) {
  s.b.box(k, k, k, { c: '#9a7048', kind: 9.5, p: [x, y + k / 2, z], r: [0, r, 0] });
  const c = Math.cos(r);
  const n = Math.sin(r);
  for (const a of [-1, 1]) for (const e of [-1, 1]) {
    s.f.box(0.07, k + 0.03, 0.07, { c: '#6a4632', kind: 9, p: [x + (a * c + e * n) * k * 0.48, y + k / 2, z + (e * c - a * n) * k * 0.48], r: [0, r, 0] });
    s.f.box(k, 0.07, 0.07, { c: '#6a4632', kind: 9, p: [x + e * n * k * 0.48, y + k / 2 + a * k * 0.46, z + e * c * k * 0.48], r: [0, r, 0] }).box(0.07, 0.07, k, { c: '#6a4632', kind: 9, p: [x + e * c * k * 0.48, y + k / 2 + a * k * 0.46, z - e * n * k * 0.48], r: [0, r, 0] });
  }
  if (!y) s.solid(x, z, k * 0.55, 0, k + 0.2);
}
export function jar(s: Site, x: number, z: number, k = 1, c = '#6a4a3a') {
  lathe(s, [[0.13, 0], [0.24, 0.16], [0.27, 0.34], [0.2, 0.52], [0.13, 0.58], [0.16, 0.63]], 14, { c, c2: '#b08a68', p: [x, 0, z], s: k }, s.b);
  s.f.cyl(0.165, 0.175, 0.06, 12, { c: '#a8372c', p: [x, 0.65 * k, z], s: k }).ball(0.12, 1, { c: '#c43a2c', p: [x, 0.67 * k, z], s: [k, k * 0.6, k] });
  s.f.box(0.17, 0.17, 0.01, { c: '#c9352a', p: [x, 0.36 * k, z + 0.268 * k], r: [-0.1, 0, up / 2], s: k });
  s.f.cyl(0.272, 0.268, 0.025, 14, { c: '#d9b066', p: [x, 0.24 * k, z], s: k }, true);
}
export function basket(s: Site, x: number, z: number, fill: string, fill2: string) {
  s.b.cyl(0.32, 0.22, 0.3, 12, { c: '#b08a58', c2: '#cfae78', p: [x, 0.15, z] });
  for (let i = 0; i < 4; i++) s.f.add(new THREE.TorusGeometry(0.235 + i * 0.026, 0.018, 4, 14), { c: i % 2 ? '#8f6c40' : '#d9bb86', p: [x, 0.05 + i * 0.08, z], r: [up, 0, 0] });
  for (let i = 0; i < 9; i++) s.f.ball(0.09, 0, { c: fill, c2: fill2, p: [x + Math.cos(i * 2.4) * 0.06 * Math.sqrt(i), 0.33 + (i < 3 ? 0.07 : 0), z + Math.sin(i * 2.4) * 0.06 * Math.sqrt(i)] });
}
export function sacks(s: Site, x: number, z: number) {
  for (const [dx, y, dz, r] of [[0, 0.24, 0, 0.2], [0.5, 0.24, 0.1, -0.4], [0.24, 0.62, 0.04, 0.9]]) {
    s.b.ball(0.3, 1, { c: '#a8916a', c2: '#d6c49c', p: [x + dx, y, z + dz], s: [1, 0.78, 0.8], r: [0, r, 0] });
    s.f.cyl(0.1, 0.05, 0.13, 7, { c: '#cbb88e', p: [x + dx, y + 0.27, z + dz] }).add(new THREE.TorusGeometry(0.055, 0.015, 4, 9), { c: '#6a4632', p: [x + dx, y + 0.22, z + dz], r: [up, 0, 0] });
  }
  s.solid(x + 0.25, z, 0.45, 0, 0.8);
}
export function woodpile(s: Site, x: number, z: number, r: number) {
  const c = Math.cos(r);
  const n = Math.sin(r);
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 6 - row; i++) {
      const u = (i - (5 - row) / 2) * 0.23;
      const q = 0.1 + hash2(i, row) * 0.02;
      s.b.cyl(q, q, 0.85, 7, { c: '#6a4a36', p: [x + u * c, 0.11 + row * 0.19, z - u * n], r: [up, 0, -r], s: 1 }, true);
      for (const e of [-1, 1]) s.f.add(new THREE.CircleGeometry(q, 8), { c: '#d6b07a', p: [x + u * c + e * n * 0.426, 0.11 + row * 0.19, z - u * n + e * c * 0.426], r: [0, r + (e < 0 ? Math.PI : 0), 0] }).add(new THREE.RingGeometry(q * 0.4, q * 0.52, 8), { c: '#a37a4e', p: [x + u * c + e * n * 0.43, 0.11 + row * 0.19, z - u * n + e * c * 0.43], r: [0, r + (e < 0 ? Math.PI : 0), 0] });
    }
  s.solid(x, z, 0.65, 0, 0.9);
}
/** Glazed pot with a small shaped pine or a flowering shrub. */
export function potPlant(s: Site, x: number, z: number, bloom = '') {
  lathe(s, [[0.16, 0], [0.24, 0.05], [0.28, 0.26], [0.32, 0.3], [0.29, 0.32]], 12, { c: '#2f5a6e', c2: '#6fa0a8', p: [x, 0, z] }, s.b);
  s.f.cyl(0.28, 0.28, 0.02, 12, { c: '#4a3626', p: [x, 0.3, z] });
  s.b.cyl(0.03, 0.05, 0.55, 6, { c: '#5c4636', p: [x + 0.04, 0.55, z], r: [0, 0, -0.2] });
  for (const [dx, y, dz, k] of [[0.12, 0.86, 0, 0.26], [-0.12, 0.68, 0.08, 0.2], [0.05, 0.72, -0.14, 0.19]]) {
    s.b.ball(k, 1, { c: '#2f6a44', c2: '#8fb85c', p: [x + dx, y, z + dz], s: [1, 0.55, 1] });
    for (let i = 0; i < 14; i++) s.f.add(new THREE.TetrahedronGeometry(0.055), { c: bloom && i % 2 ? bloom : '#4f8a4a', c2: bloom && i % 2 ? '#fff4f0' : '#a8cf6a', p: [x + dx + Math.cos(i * 2.4) * k * 0.95 * Math.sqrt((i + 1) / 14), y + k * 0.5 * Math.sqrt(1 - i / 15), z + dz + Math.sin(i * 2.4) * k * 0.95 * Math.sqrt((i + 1) / 14)], r: [i, i * 2, 0] });
  }
}
export function bench(s: Site, x: number, z: number, r: number) {
  s.b.box(1.5, 0.08, 0.38, { c: WOOD, kind: 9, p: [x, 0.44, z], r: [0, r, 0] });
  for (const q of [-1, 1]) for (const e of [-1, 1]) s.f.box(0.07, 0.44, 0.07, { c: '#6a4632', kind: 9, p: [x + q * 0.6 * Math.cos(r) + e * 0.13 * Math.sin(r), 0.22, z - q * 0.6 * Math.sin(r) + e * 0.13 * Math.cos(r)], r: [e * 0.12, r, 0] });
}
/** Dyed cloth drying on a pole. */
export function clothRack(s: Site, x: number, z: number, r: number) {
  const c = Math.cos(r);
  const n = Math.sin(r);
  for (const q of [-1, 1]) for (const e of [-1, 1]) s.b.cyl(0.035, 0.04, 2.1, 6, { c: '#8f9a5a', p: [x + q * 1.4 * c + e * 0.22 * n, 1, z - q * 1.4 * n + e * 0.22 * c], r: [-e * 0.22 * c, 0, e * 0.22 * n] });
  s.b.cyl(0.03, 0.03, 3.2, 6, { c: '#a8b066', p: [x, 1.98, z], r: [0, r, up] });
  ['#a8372c', '#e9dcc0', '#2f6a78', '#c98f3a'].forEach((col, i) => {
    const u = -1.05 + i * 0.7;
    const L = 1.15 + (i % 2) * 0.25;
    for (let k = 0; k < 4; k++) s.b.box(0.15, L, 0.03, { c: col, p: [x + (u + k * 0.145 - 0.22) * c + (k % 2) * 0.03 * n, 1.97 - L / 2, z - (u + k * 0.145 - 0.22) * n + (k % 2) * 0.03 * c], r: [0, r + (k % 2 ? 0.25 : -0.25), 0] });
    s.f.box(0.6, 0.05, 0.05, { c: '#d9b066', p: [x + u * c, 2.03 - L, z - u * n], r: [0, r, 0] });
  });
}
export function handcart(s: Site, x: number, z: number, r: number) {
  const at = (a: number, y: number, b: number): [number, number, number] => [x + a * Math.cos(r) + b * Math.sin(r), y, z - a * Math.sin(r) + b * Math.cos(r)];
  s.b.box(1.5, 0.08, 0.95, { c: WOOD, kind: 9.5, p: at(0, 0.62, 0), r: [0, r, 0] });
  for (const q of [-1, 1]) {
    s.b.box(1.5, 0.28, 0.05, { c: WOOD, kind: 9.5, p: at(0, 0.78, q * 0.46), r: [0, r, 0] }).box(1.5, 0.07, 0.07, { c: '#6a4632', kind: 9, p: at(1.35, 0.6, q * 0.38), r: [0, r, 0] });
    s.b.add(new THREE.TorusGeometry(0.46, 0.045, 5, 20), { c: '#5a3c2c', p: at(-0.15, 0.48, q * 0.57), r: [0, r, 0] });
    for (let i = 0; i < 4; i++) s.f.box(0.88, 0.05, 0.04, { c: '#7a5236', p: at(-0.15, 0.48, q * 0.57), r: [0, r, (i * Math.PI) / 4] });
    s.f.add(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 9).rotateX(up), { c: IRON, p: at(-0.15, 0.48, q * 0.58), r: [0, r, 0] });
  }
  for (let i = 0; i < 16; i++) s.f.ball(0.14, 0, { c: '#6f8f3a', c2: '#c3d47a', p: at(-0.55 + (i % 6) * 0.22, 0.76 + (i > 10 ? 0.15 : 0), ((i * 7) % 3) * 0.26 - 0.26) });
  s.solid(x, z, 0.8, 0.5, 1);
}
/** Stone lantern with a lit chamber. */
export function stoneLantern(s: Site, x: number, z: number) {
  s.b.cyl(0.3, 0.36, 0.2, 6, { c: '#a8a392', kind: 6, p: [x, 0.1, z] }).cyl(0.12, 0.17, 0.85, 8, { c: '#a8a392', kind: 6, p: [x, 0.6, z] }).cyl(0.34, 0.2, 0.18, 6, { c: '#b8b3a0', kind: 6, p: [x, 1.1, z] });
  s.b.cyl(0.19, 0.19, 0.34, 6, { c: '#ffc27a', c2: '#ffe2a8', kind: 2, p: [x, 1.36, z] }).add(new THREE.ConeGeometry(0.46, 0.32, 6), { c: '#8f8a7b', c2: '#c4bfae', kind: 6, p: [x, 1.68, z] });
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6;
    s.f.box(0.07, 0.36, 0.07, { c: '#a8a392', p: [x + Math.sin(a) * 0.21, 1.36, z + Math.cos(a) * 0.21], r: [0, a, 0] }).ball(0.055, 0, { c: '#a8a392', p: [x + Math.sin(a) * 0.44, 1.56, z + Math.cos(a) * 0.44] });
    s.f.ball(0.1, 0, { c: '#8f8a7b', c2: '#d6d0be', p: [x + Math.sin(a) * 0.29, 0.22, z + Math.cos(a) * 0.29], s: [1, 0.8, 0.5], r: [0, a, 0] });
  }
  s.f.ball(0.09, 1, { c: '#c4bfae', p: [x, 1.9, z], s: [1, 1.25, 1] });
  s.lamp(x, 1.36, z, 7.5);
  s.solid(x, z, 0.34, 0, 1.9);
}
/** Seated guardian lion on a carved block. */
export function lion(s: Site, x: number, z: number, r: number) {
  const c = Math.cos(r);
  const n = Math.sin(r);
  const at = (a: number, y: number, b: number): [number, number, number] => [x + a * c + b * n, y, z - a * n + b * c];
  const st = { c: '#8f8b80', c2: '#cdc8b8', kind: 6 };
  s.b.box(1.1, 0.8, 1.4, { c: '#a8a292', kind: 3, p: at(0, 0.4, 0), r: [0, r, 0] });
  s.f.box(1.24, 0.12, 1.54, { c: '#8f8a7b', c2: '#cfcab8', p: at(0, 0.84, 0), r: [0, r, 0] }).box(1.24, 0.12, 1.54, { c: '#8f8a7b', p: at(0, 0.06, 0), r: [0, r, 0] });
  s.b.ball(0.42, 2, { ...st, p: at(0, 1.22, -0.26), s: [0.95, 0.9, 1.05], r: [0, r, 0] }).ball(0.38, 2, { ...st, p: at(0, 1.55, 0.06), s: [0.95, 1.35, 0.85], r: [0.25, r, 0] });
  s.b.ball(0.37, 2, { ...st, p: at(0, 2.13, 0.2), s: [1, 0.92, 0.95], r: [0, r, 0] }).ball(0.22, 1, { ...st, p: at(0, 2.02, 0.5), s: [1.1, 0.75, 0.85], r: [0, r, 0] });
  for (const q of [-1, 1]) {
    s.b.cyl(0.12, 0.14, 0.75, 8, { ...st, p: at(q * 0.24, 1.24, 0.34) }).ball(0.16, 1, { ...st, p: at(q * 0.25, 0.97, 0.45), s: [1, 0.7, 1.3], r: [0, r, 0] }).ball(0.24, 1, { ...st, p: at(q * 0.36, 1.08, -0.1), s: [0.7, 0.9, 1.3], r: [0, r, 0] });
    s.f.ball(0.06, 1, { c: '#3a3832', p: at(q * 0.15, 2.2, 0.51) }).ball(0.1, 0, { ...st, p: at(q * 0.15, 2.3, 0.47), s: [1.2, 0.5, 0.8], r: [0, r, 0] }).add(new THREE.ConeGeometry(0.1, 0.2, 5), { ...st, p: at(q * 0.27, 2.42, 0.12), r: [0, r, -q * 0.5] });
    s.f.add(new THREE.ConeGeometry(0.025, 0.09, 4), { c: '#e6e1d2', p: at(q * 0.1, 1.9, 0.63), r: [Math.PI, 0, 0] });
    for (let k = 0; k < 3; k++) s.f.ball(0.04, 0, { ...st, p: at(q * 0.25 + (k - 1) * 0.09, 0.94, 0.64) });
  }
  s.f.box(0.28, 0.035, 0.12, { c: '#4a463e', p: at(0, 1.93, 0.62), r: [0, r, 0] }).ball(0.075, 0, { c: '#6f6b60', p: at(0, 2.1, 0.68), s: [1.4, 0.9, 0.8], r: [0, r, 0] });
  // Mane curls in rows round the head and down the back.
  for (let i = 0; i < 26; i++) {
    const a = ((i % 13) / 12 - 0.5) * 4.4;
    const back = i > 12 ? 1 : 0;
    s.f.ball(0.1, 0, { c: '#7f7b70', c2: '#c4bfae', kind: 6, p: at(Math.sin(a) * (0.38 - back * 0.03), 2.12 + Math.cos(a) * 0.36 - back * 0.08, 0.1 - back * 0.2) });
  }
  s.f.add(new THREE.TorusGeometry(0.3, 0.045, 5, 16), { c: '#a87c3e', c2: '#d9b066', kind: 11, p: at(0, 1.78, 0.14), r: [up - 0.3, 0, 0] }).ball(0.09, 1, { c: '#d9b066', kind: 11, p: at(0, 1.66, 0.42) });
  s.solid(x, z, 0.8, 0, 2.4);
}
/** Three-legged bronze cauldron, the heart of any alchemy yard. */
export function ding(s: Site, x: number, z: number, k = 1, lit = true) {
  const br = { c: '#6e6a44', c2: '#a8935a', kind: 11 };
  lathe(s, [[0.12, 0.62], [0.5, 0.7], [0.74, 0.95], [0.8, 1.25], [0.72, 1.52], [0.66, 1.62], [0.78, 1.7], [0.78, 1.77], [0.64, 1.77], [0.62, 1.6]], 22, { ...br, p: [x, 0, z], s: k }, s.b);
  s.b.cyl(0.62, 0.62, 0.04, 18, { c: lit ? '#ff8a3a' : '#5a4a3a', c2: lit ? '#ffc27a' : '#5a4a3a', kind: lit ? 5 : 0, p: [x, 1.62 * k, z], s: k });
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5;
    lathe(s, [[0.1, 0], [0.12, 0.04], [0.07, 0.3], [0.12, 0.7], [0.15, 0.82]], 9, { ...br, p: [x + Math.cos(a) * 0.55 * k, 0, z + Math.sin(a) * 0.55 * k], s: k }, s.b);
    s.f.ball(0.16, 1, { ...br, p: [x + Math.cos(a) * 0.66 * k, 0.86 * k, z + Math.sin(a) * 0.66 * k], s: [k, k, k] });
  }
  for (const q of [-1, 1]) s.b.add(new THREE.TorusGeometry(0.2, 0.05, 6, 14), { ...br, p: [x + q * 0.74 * k, 1.92 * k, z], s: [0.7 * k, 1.1 * k, k], r: [0, up, 0] });
  // Cast band of thunder scrolls between two raised rings, bosses around the belly.
  for (const [y, r] of [[1.08, 0.79], [1.4, 0.79]]) s.f.add(new THREE.TorusGeometry(r, 0.022, 4, 30), { c: '#d9b066', kind: 11, p: [x, y * k, z], r: [up, 0, 0], s: k });
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16;
    const px = x + Math.sin(a) * 0.805 * k;
    const pz = z + Math.cos(a) * 0.805 * k;
    s.f.box(0.17, 0.03, 0.03, { c: '#d9b066', kind: 11, p: [px, 1.32 * k, pz], r: [0, a, 0], s: k }).box(0.03, 0.17, 0.03, { c: '#d9b066', kind: 11, p: [px, 1.24 * k, pz], r: [0, a, 0], s: k });
    if (i % 2) s.f.ball(0.045, 0, { c: '#d9b066', kind: 11, p: [x + Math.sin(a) * 0.72 * k, 0.94 * k, z + Math.cos(a) * 0.72 * k], s: k });
  }
  if (lit) {
    for (let i = 0; i < 5; i++) s.f.cyl(0.05, 0.06, 0.7, 6, { c: '#4a2e22', p: [x + Math.cos(i * 1.25) * 0.2 * k, 0.12, z + Math.sin(i * 1.25) * 0.2 * k], r: [up - 0.2, 0, i * 1.25] });
    for (let i = 0; i < 4; i++) s.f.add(new THREE.ConeGeometry(0.1, 0.42, 5), { c: '#ff6a2a', c2: '#ffe08a', kind: 5, p: [x + Math.cos(i * 1.6) * 0.14 * k, 0.36, z + Math.sin(i * 1.6) * 0.14 * k], sway: 0.03 });
  }
  s.solid(x, z, 0.85 * k, 0, 2);
}
export function banner(s: Site, x: number, z: number, r: number, c = '#1f6a68') {
  s.b.cyl(0.05, 0.08, 5.2, 8, { c: WOOD, kind: 9, p: [x, 2.6, z] }).box(0.6, 0.3, 0.6, { c: '#a8a292', kind: 3, p: [x, 0.12, z] });
  const cx = Math.cos(r);
  const n = Math.sin(r);
  s.b.box(1.1, 0.07, 0.07, { c: WOOD, kind: 9, p: [x + 0.45 * cx, 4.85, z - 0.45 * n], r: [0, r, 0] });
  for (let i = 0; i < 6; i++) for (const e of [0, Math.PI]) s.b.add(new THREE.PlaneGeometry(0.86, 0.56), { c, c2: c, p: [x + 0.53 * cx, 4.53 - i * 0.55, z - 0.53 * n], r: [0, r + e, 0], sway: 0.012 * i });
  for (let i = 0; i < 6; i++) for (const q of [0.12, 0.94]) s.f.box(0.05, 0.56, 0.02, { c: '#d9b066', p: [x + q * cx, 4.53 - i * 0.55, z - q * n], r: [0, r, 0], sway: 0.012 * i });
  // A sword over cloud curls, the sect's mark.
  s.f.box(0.07, 1.3, 0.03, { c: '#f0e6cf', p: [x + 0.53 * cx, 3.7, z - 0.53 * n], r: [0, r, 0], sway: 0.018 }).box(0.34, 0.06, 0.035, { c: '#d9b066', p: [x + 0.53 * cx, 3.95, z - 0.53 * n], r: [0, r, 0], sway: 0.015 });
  for (let k = 0; k < 3; k++) s.f.add(new THREE.TorusGeometry(0.13, 0.02, 4, 12, 4.6), { c: '#f0e6cf', p: [x + (0.3 + k * 0.23) * cx, 2.65 + (k % 2) * 0.16, z - (0.3 + k * 0.23) * n], r: [0, r, k], sway: 0.04 });
  s.f.ball(0.09, 1, { c: '#d9b066', kind: 11, p: [x, 5.28, z] }).add(new THREE.ConeGeometry(0.05, 0.26, 6), { c: '#d9b066', kind: 11, p: [x, 5.48, z] });
  s.solid(x, z, 0.3, 0, 5);
}
export function weaponRack(s: Site, x: number, z: number, r: number, n = 5) {
  const at = (a: number, y: number, b: number): [number, number, number] => [x + a * Math.cos(r) + b * Math.sin(r), y, z - a * Math.sin(r) + b * Math.cos(r)];
  const w = n * 0.34 + 0.3;
  for (const q of [-1, 1]) s.b.box(0.1, 1.5, 0.1, { c: '#7a3426', kind: 9, p: at((q * w) / 2, 0.75, 0), r: [0, r, 0] }).box(0.12, 0.1, 0.7, { c: '#7a3426', kind: 9, p: at((q * w) / 2, 0.05, 0), r: [0, r, 0] });
  for (const y of [0.4, 1.3]) s.b.box(w + 0.2, 0.09, 0.12, { c: '#7a3426', kind: 9, p: at(0, y, 0), r: [0, r, 0] });
  for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) / 2) * 0.34;
    if (i % 3 === 2) {
      s.f.cyl(0.025, 0.025, 2.2, 6, { c: '#6a4632', p: at(u, 1.15, 0.1) }).add(new THREE.ConeGeometry(0.07, 0.36, 4), { c: '#9fb4b8', c2: '#f0f8f8', p: at(u, 2.42, 0.1), s: [1, 1, 0.4], r: [0, r, 0] }).ball(0.07, 0, { c: '#c0392b', p: at(u, 2.2, 0.1), s: [1, 1.3, 1] });
      continue;
    }
    s.f.box(0.07, 1.05, 0.02, { c: '#8fa4a8', c2: '#eaf4f4', p: at(u, 0.72, 0.1), r: [0, r, 0] }).box(0.012, 0.95, 0.026, { c: '#6f8488', p: at(u, 0.74, 0.1), r: [0, r, 0] });
    s.f.box(0.22, 0.045, 0.06, { c: '#d9b066', kind: 11, p: at(u, 1.26, 0.1), r: [0, r, 0] }).cyl(0.022, 0.024, 0.24, 6, { c: '#4a2c28', p: at(u, 1.4, 0.1) }).ball(0.04, 0, { c: '#d9b066', kind: 11, p: at(u, 1.54, 0.1) });
  }
  s.solid(x, z, w / 2, 0, 1.4);
}
export function dummy(s: Site, x: number, z: number, r: number) {
  s.b.cyl(0.08, 0.1, 1.7, 8, { c: WOOD, kind: 9, p: [x, 0.85, z] }).cyl(0.24, 0.2, 0.75, 10, { c: '#b8985a', c2: '#dcc288', p: [x, 1.2, z] }).ball(0.17, 1, { c: '#b8985a', c2: '#dcc288', p: [x, 1.8, z] }).cyl(0.045, 0.045, 1.25, 7, { c: WOOD, kind: 9, p: [x, 1.42, z], r: [0, r, up] });
  for (const y of [0.95, 1.2, 1.45]) s.f.add(new THREE.TorusGeometry(0.235, 0.022, 4, 14), { c: '#7a5236', p: [x, y, z], r: [up, 0, 0] });
  for (let i = 0; i < 12; i++) s.f.add(new THREE.ConeGeometry(0.03, 0.26, 3), { c: '#c9ab6a', c2: '#8f7440', p: [x + Math.sin(i * 0.52) * 0.2, 0.74, z + Math.cos(i * 0.52) * 0.2], r: [Math.PI, i, 0] });
  s.f.cyl(0.3, 0.3, 0.02, 3, { c: '#a8372c', p: [x + Math.sin(r) * 0.24, 1.25, z + Math.cos(r) * 0.24], r: [up, 0, 0], s: 0.4 });
  s.solid(x, z, 0.35, 0, 1.9);
}
/** One herb of a tended row; `kind` picks the species. */
export function herb(s: Site, x: number, y: number, z: number, kind: number, seed: number) {
  const g = s.f;
  const leaf = (n: number, len: number, wide: number, tilt: number, c: string, c2: string, h = 0) => {
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n + seed;
      g.add(new THREE.ConeGeometry(wide, len, 4).translate(0, len / 2, 0), { c, c2, p: [x, y + h, z], r: [Math.sin(a) * tilt, a, -Math.cos(a) * tilt], s: [1, 1, 1], sway: 0.02 });
    }
  };
  if (kind === 0) {
    leaf(7, 0.42, 0.045, 0.9, '#2f7a4a', '#a8e07a');
    leaf(4, 0.5, 0.04, 0.35, '#3f8a4c', '#c3ec8a');
  } else if (kind === 1) {
    leaf(6, 0.3, 0.07, 1.2, '#2a6a58', '#7fc7a0');
    g.cyl(0.014, 0.018, 0.55, 5, { c: '#58a860', p: [x, y + 0.27, z], sway: 0.02 });
    for (let i = 0; i < 6; i++) g.ball(0.055, 0, { c: '#6fe8d2', c2: '#eafff8', kind: 5, p: [x + Math.cos(i * 1.05 + seed) * 0.08, y + 0.56 + (i % 2) * 0.05, z + Math.sin(i * 1.05 + seed) * 0.08], s: [1, 0.6, 1], sway: 0.025 });
  } else {
    leaf(5, 0.34, 0.06, 0.8, '#4a7a3a', '#b8d47a');
    for (let i = 0; i < 3; i++) g.cyl(0.01, 0.012, 0.42, 4, { c: '#6f8f4a', p: [x + Math.cos(i * 2 + seed) * 0.07, y + 0.22, z + Math.sin(i * 2 + seed) * 0.07], sway: 0.02 }).ball(0.05, 0, { c: '#c0303a', c2: '#ff8a7a', p: [x + Math.cos(i * 2 + seed) * 0.09, y + 0.45, z + Math.sin(i * 2 + seed) * 0.09], sway: 0.025 });
  }
}
/** A spirit-stone cluster breaking out of its host rock. */
export function crystals(s: Site, x: number, z: number, k: number, seed: number) {
  s.b.add(boulder(2, seed), { c: '#6d6f68', c2: '#b0b2a4', kind: 6, p: [x, 0.12 * k, z], s: [k * 0.85, k * 0.5, k * 0.8], r: [0, seed, 0] });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + seed;
    const h = k * (i ? 0.5 + hash2(i, seed) * 0.5 : 1.35);
    const lean = i ? 0.45 : 0.06;
    (i < 3 ? s.b : s.f).add(crystal(seed + i), { c: '#0f8f86', c2: '#a8fff0', kind: 7, p: [x + (i ? Math.cos(a) * k * 0.4 : 0), h * 0.62, z + (i ? Math.sin(a) * k * 0.4 : 0)], s: [h * 0.26, h, h * 0.26], r: [Math.sin(a) * lean, i, -Math.cos(a) * lean] });
  }
}
export function obelisk(s: Site, x: number, z: number, h: number, r: number) {
  s.b.box(1.15, 0.4, 1.15, { c: '#8f979c', kind: 3, p: [x, 0.2, z], r: [0, r, 0] }).add(new THREE.CylinderGeometry(0.3, 0.5, h, 4), { c: '#5b6470', c2: '#9aa6ae', kind: 6, p: [x, h / 2 + 0.3, z], r: [0, r + Math.PI / 4, 0] });
  s.b.add(new THREE.ConeGeometry(0.42, 0.5, 4), { c: '#a87c3e', c2: '#e0b860', kind: 11, p: [x, h + 0.52, z], r: [0, r + Math.PI / 4, 0] });
  for (const e of [0.32, 0.86]) s.f.add(new THREE.CylinderGeometry(0.5 - e * 0.16, 0.52 - e * 0.16, 0.12, 4, 1, true), { c: '#a87c3e', c2: '#d9b066', kind: 11, p: [x, h * e + 0.3, z], r: [0, r + Math.PI / 4, 0] });
  // Runes burn on all four faces.
  for (let f = 0; f < 4; f++) {
    const a = r + f * up;
    for (let k = 0; k < 4; k++) {
      const t = 0.42 + k * 0.11;
      const d = (0.5 - 0.2 * t) * 0.707 + 0.012;
      const y = h * t + 0.3;
      s.f.box(0.2, 0.03, 0.02, { c: '#7fe0ff', kind: 5, p: [x + Math.sin(a) * d, y, z + Math.cos(a) * d], r: [0, a, k % 2 ? 0.5 : -0.3] }).box(0.03, 0.17, 0.02, { c: '#7fe0ff', kind: 5, p: [x + Math.sin(a) * d + Math.cos(a) * (k % 2 ? 0.05 : -0.05), y, z + Math.cos(a) * d - Math.sin(a) * (k % 2 ? 0.05 : -0.05)], r: [0, a, 0] });
    }
  }
  s.b.ball(0.13, 1, { c: '#7fe0ff', c2: '#eafcff', kind: 5, p: [x, h + 0.95, z] });
  s.solid(x, z, 0.6, 0, h);
}
