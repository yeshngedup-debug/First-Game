import * as THREE from 'three';
import { hash2, TAU } from '../core/math';
import { GLOW, giantSword, lantern, roof, WARM, type Palette, type Site } from './architecture';
import { rimAt, turfAt } from './isles';
import { CAVE, EMPTY, LAST_GATE, ORCHARD, RING, type Isle } from './layout';
import { boulder } from './materials';

/** The places that came last: the three isles of the upper heavens, the ring off Cloudharbour, and a cave over the edge of the world. */
const SKY_PAL: Palette = { roof: '#1f3554', roof2: '#5f86b0', wall: '#e9e4d6', wood: '#d8d2c2', trim: '#d3a950', stone: '#c9c5b8' };
const PALE = '#ddd8ca', PALE2 = '#f4f0e4', GOLD = '#c99d45', GOLD2 = '#f0cf7a', JADE = '#5fae9a', NIGHT = '#27304e', DARK = '#6d6a66';
const spot = (q: Isle, a: number, r: number) => ({ x: q.x + Math.cos(a) * r, z: q.z + Math.sin(a) * r });

/** The five lamps at the rim of the orchard, out of sight of whoever counts in its middle. */
export const LAMPS = [0, 1, 2, 3, 4].map((i) => spot(ORCHARD, -Math.PI / 2 + ((i + 0.5) / 5) * TAU, 37));
/** The three stones that remember, round the Empty Court. */
export const STELES = [0.35, 2.75, 1.55].map((a) => spot(EMPTY, a, 41));
/** The seat nobody took, and the brush and paper at the edge of the ring. */
export const SEAT = { x: EMPTY.x, z: EMPTY.z - 34 };
export const TABLE = { x: RING.x + 6.5, z: RING.z + 19.5 };

/** How high the turf lies under a spot of an isle, from its top. */
const over = (q: Isle) => (x: number, z: number) => turfAt(q, q.x + x, q.z + z) - q.top;
/** A round floor of dressed stone, flat enough to fight on. */
function floor(s: Site, r: number, y: number, c = PALE, rim = GOLD) {
  s.b.cyl(r, r + 0.35, 2.6, 64, { c, c2: PALE2, kind: 3, uv: r * 1.4, p: [0, y - 1.3, 0] });
  for (const [q, w] of [[r - 0.35, 0.09], [r * 0.62, 0.06], [r * 0.3, 0.05]]) s.b.add(new THREE.TorusGeometry(q, w, 4, 90), { c: rim, c2: GOLD2, p: [0, y, 0], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.35] });
  s.plat(0, 0, r, 0, y);
}
/** Lines cut into the floor and filled with metal. */
function star(s: Site, r: number, y: number, points: number, step: number, c: string, kind = 11, w = 0.12) {
  for (let i = 0; i < points; i++) {
    const [a, b] = [(i / points) * TAU, (((i + step) % points) / points) * TAU];
    const [x0, z0, x1, z1] = [Math.cos(a) * r, Math.sin(a) * r, Math.cos(b) * r, Math.sin(b) * r];
    s.b.box(Math.hypot(x1 - x0, z1 - z0), 0.03, w, { c, kind, p: [(x0 + x1) / 2, y + 0.005, (z0 + z1) / 2], r: [0, -Math.atan2(z1 - z0, x1 - x0), 0] });
  }
}
/** A column with a carved foot and head. Broken ones end in the air, and the rest of them lies about. */
function column(s: Site, h: number, r = 0.62, broken = 0) {
  s.b.cyl(r * 1.55, r * 1.75, 0.5, 12, { c: PALE, kind: 3, p: [0, 0.2, 0] }).cyl(r * 0.9, r, broken || h, 18, { c: PALE, c2: PALE2, kind: 10, p: [0, 0.4 + (broken || h) / 2, 0] });
  s.f.add(new THREE.TorusGeometry(r * 1.12, r * 0.16, 6, 22), { c: PALE2, p: [0, 0.52, 0], r: [Math.PI / 2, 0, 0] });
  // A dragon of cloud goes once round it.
  const top = broken || h;
  for (let i = 0; i < 26; i++) {
    const k = i / 26, a = k * TAU * 1.6;
    s.f.ball(0.11 + 0.06 * Math.sin(i * 1.7), 0, { c: GOLD, c2: GOLD2, p: [Math.cos(a) * r * 0.97, 0.8 + k * (top - 1), Math.sin(a) * r * 0.97] });
  }
  if (broken) s.b.add(new THREE.ConeGeometry(r * 0.9, 0.7, 7), { c: PALE, kind: 6, p: [0.12, 0.4 + broken + 0.2, 0], r: [0.2, 0, 0.35] });
  else s.b.cyl(r * 1.5, r * 0.95, 0.5, 12, { c: GOLD, c2: GOLD2, p: [0, h + 0.6, 0] }).box(r * 3.2, 0.32, r * 3.2, { c: PALE, kind: 3, p: [0, h + 0.98, 0] });
  s.solid(0, 0, r * 1.2, 0, top);
}
function drum(s: Site, x: number, y: number, z: number, a: number, r = 0.58, l = 2.2) {
  s.b.add(new THREE.CylinderGeometry(r, r * 1.04, l, 16).rotateZ(Math.PI / 2), { c: PALE, c2: PALE2, kind: 10, p: [x, y + r * 0.72, z], r: [0, a, 0] });
}
/** A lamp of stone with a bronze cap. Its light is lit, or not, by whoever comes. */
export function skyLamp(s: Site, lit = true) {
  s.b.cyl(0.52, 0.66, 0.36, 8, { c: PALE, kind: 3, p: [0, 0.12, 0] }).cyl(0.16, 0.24, 1.5, 8, { c: PALE, c2: PALE2, kind: 10, p: [0, 1, 0] }).cyl(0.5, 0.2, 0.3, 8, { c: PALE, kind: 3, p: [0, 1.85, 0] });
  for (let i = 0; i < 6; i++) s.b.box(0.07, 0.75, 0.07, { c: GOLD, p: [Math.cos((i / 6) * TAU) * 0.4, 2.35, Math.sin((i / 6) * TAU) * 0.4] });
  s.b.add(new THREE.ConeGeometry(0.72, 0.55, 6), { c: '#3f6a64', c2: '#79a89a', kind: 11, p: [0, 2.98, 0] }).ball(0.1, 1, { c: GOLD2, p: [0, 3.32, 0] });
  if (lit) {
    s.b.add(new THREE.OctahedronGeometry(0.26), { c: '#cfeaff', c2: '#ffffff', kind: 5, p: [0, 2.35, 0], s: [1, 1.35, 1] });
    s.lamp(0, 2.4, 0, 10, GLOW);
  }
  s.solid(0, 0, 0.42, 0, 3);
}

/** Two towers, a roof between them, and doors that have not been opened since the gods went through. */
export function lastGate(s: Site) {
  const y = over(LAST_GATE), top = 2.05;
  floor(s, 24, top);
  star(s, 23.2, top, 12, 5, GOLD);
  s.at(0, top, -26, 0, () => {
    const wall = (x: number, w: number, d: number, h: number) => s.b.add(new THREE.CylinderGeometry(0.62, 0.72, 1, 4, 1).rotateY(Math.PI / 4), { c: PALE, c2: PALE2, kind: 3, uv: 7, p: [x, h / 2 - 1.5, 0], s: [w, h + 3, d] });
    for (const q of [-1, 1]) {
      wall(q * 9.4, 7, 7.5, 17);
      s.solid(q * 9.4, 0, 3.4, 3.5, 17, -3);
      s.at(q * 9.4, top + 17, -26, 0, () => roof(s, 7.6, 8, 0, 3.1, SKY_PAL, 1));
      // Bands of bronze, and slits with nobody behind them any more.
      for (const h of [3.4, 13.6]) s.b.box(6.6 - h * 0.05, 0.5, 7.2 - h * 0.05, { c: '#3f6a64', c2: '#79a89a', kind: 11, p: [q * 9.4, h, 0] });
      for (const h of [6.6, 9.8]) for (const e of [-1, 1]) s.b.box(0.5, 1.7, 0.1, { c: '#ffe2a0', kind: 5, p: [q * 9.4 + e * 1.2, h, 3.18] });
      // Chains that held the leaves shut. They gave way from the inside.
      for (let i = 0; i < 13; i++) {
        const k = i / 12, hang = Math.sin(k * Math.PI) * 1.8;
        s.b.add(new THREE.TorusGeometry(0.42, 0.11, 5, 12), { c: '#7d6a4a', c2: '#c9ab6a', kind: 11, p: [q * (6.4 + k * 8.5), 12.8 - k * 11.6 - hang, 4 + k * 4], r: [i % 2 ? Math.PI / 2 : 0.3, 0.5, 0.9 * q] });
      }
    }
    for (const q of [-1, 1]) {
      s.b.box(5.9, 13.4, 0.7, { c: '#3b5f5e', c2: '#6f9c93', kind: 11, p: [q * 3, 6.7, 0] });
      for (let i = 0; i < 5; i++) for (let k = 0; k < 9; k++) s.f.ball(0.19, 1, { c: GOLD, c2: GOLD2, p: [q * (0.95 + i * 1.02), 1 + k * 1.42, 0.38], s: [1, 1, 0.7] });
      for (const e of [0.45, 5.5]) s.b.box(0.24, 13.4, 0.86, { c: GOLD, c2: GOLD2, p: [q * e, 6.7, 0] });
      s.b.ball(0.62, 2, { c: GOLD, c2: GOLD2, kind: 11, p: [q * 1.75, 5.2, 0.5], s: [1, 1, 0.6] }).add(new THREE.TorusGeometry(0.72, 0.11, 7, 24), { c: GOLD, c2: GOLD2, p: [q * 1.75, 4.5, 0.86], r: [0.18, 0, 0] });
    }
    // Light stands in the crack between the leaves.
    s.b.box(0.13, 13.2, 0.3, { c: '#fff2c8', c2: '#ffffff', kind: 5, p: [0, 6.7, 0.28] });
    s.b.box(15, 1.7, 5.4, { c: PALE, c2: PALE2, kind: 3, p: [0, 14.2, 0] }).box(7.4, 1.5, 0.3, { c: NIGHT, p: [0, 14.2, 2.8] });
    for (const q of [-1, 1]) s.b.box(7.8, 0.14, 0.4, { c: GOLD2, p: [0, 14.2 + q * 0.78, 2.82] });
    // Nine marks for nine skies. The last one is empty.
    for (let i = 0; i < 9; i++) s.b.add(new THREE.TorusGeometry(0.24, i < 8 ? 0.09 : 0.03, 5, 16), { c: GOLD2, kind: i < 8 ? 5 : 0, p: [(i - 4) * 0.76, 14.2, 3.0] });
    s.at(0, top + 15.1, -26, 0, () => roof(s, 15.4, 8.4, 0, 4.2, SKY_PAL, 1.5));
    s.solid(0, 0, 6.3, 0.6, 14, -3);
    for (const [k, w] of [[0, 14], [1, 12.6], [2, 11.2]]) {
      s.b.box(w, 0.24, 1.6, { c: PALE, c2: PALE2, kind: 3, p: [0, 0.12 + k * 0.24, 3 - k * 0.8] });
      s.plat(0, 3 - k * 0.8, w / 2, 0.8, 0.24 + k * 0.24);
    }
    s.lamp(0, 5, 3.5, 16, WARM);
  });
  // An avenue that led here, once. Half of it has fallen.
  [[-15, 14, 0], [15, 14, 0], [-20, 2, 4.2], [20, 2, 0], [-18, -10, 0], [18, -10, 2.6]].forEach(([x, z, broken], i) => {
    s.at(x, top, z, i, () => column(s, 9.5, 0.7, broken));
    if (broken) for (const k of [0, 1]) drum(s, x + (x < 0 ? 3.4 : -3.4) + k * 1.5, top, z + 2.2 + k * 1.7, 0.6 + k + i, 0.62, 2.2 - k * 0.6);
  });
  for (const [x, z] of [[-7, 21], [7, 21], [-9.5, -16], [9.5, -16]]) s.at(x, top, z, 0, () => skyLamp(s));
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.2, r = rimAt(LAST_GATE, a) - 3.5, [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (z > -20) s.b.add(boulder(1, i), { c: '#a8a498', c2: '#dcd8ca', kind: 6, p: [x, y(x, z), z], s: 0.7 + hash2(i, 3) * 1.3 });
  }
}

/** Where the trees of the orchard stand, as x, z and size. */
export const STAR_TREES: [number, number, number][] = Array.from({ length: 13 }, (_, i) => {
  const a = (i / 13) * TAU + hash2(i, 5) * 0.2, r = 27 + (i % 2) * 6 + hash2(i, 9) * 2;
  return [Math.cos(a) * r, Math.sin(a) * r, 0.95 + hash2(i, 2) * 0.4];
});
/** Trees that bore stars, and the dial on which somebody still counts the moons. */
export function starOrchard(s: Site) {
  const y = over(ORCHARD), top = 2.05;
  floor(s, 19, top, '#8f98b4', '#c9d4ee');
  star(s, 17.6, top, 9, 4, '#dfe8ff', 5, 0.07);
  // Twelve moons round the dial, from new to full and back.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU - Math.PI / 2, [x, z] = [Math.cos(a) * 15, Math.sin(a) * 15];
    const lit = 1 - Math.abs(i - 6) / 6;
    s.b.cyl(1.05, 1.15, 0.16, 28, { c: NIGHT, kind: 3, p: [x, top + 0.04, z] });
    if (lit > 0) s.b.add(new THREE.CircleGeometry(0.88, 30), { c: '#e9f2ff', c2: '#ffffff', kind: 5, p: [x + (1 - lit) * 0.42, top + 0.135, z], r: [-Math.PI / 2, 0, 0], s: [0.25 + lit * 0.75, 1, 1] });
  }
  // Fruit. Some of it has dropped, and glows on in the grass.
  STAR_TREES.forEach(([x, z, k], i) => {
    for (let n = 0; n < 15; n++) {
      const a = hash2(i, n) * TAU, r = Math.sqrt(hash2(n, i + 40)) * 3.3 * k, h = (3.6 + hash2(i + n, 7) * 3.4) * k, big = 0.12 + hash2(n, i) * 0.14;
      const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
      const at = y(px, pz) + (n > 11 ? 0.2 : h);
      s.b.add(new THREE.OctahedronGeometry(big), { c: n % 3 ? '#cfe4ff' : '#ffe9b0', c2: '#ffffff', kind: 5, p: [px, at, pz], s: [1, 1.35, 1], r: [0, a, n > 11 ? 0.9 : 0] });
      if (n <= 11) s.f.cyl(0.008, 0.008, 0.7, 3, { c: '#dfe8ff', p: [px, at + 0.5, pz] });
    }
    if (i % 2) s.lamp(x, y(x, z) + 4 * k, z, 12, GLOW);
  });
  for (const { x, z } of LAMPS) {
    const [lx, lz] = [x - ORCHARD.x, z - ORCHARD.z];
    s.at(lx, y(lx, lz), lz, 0, () => {
      s.b.cyl(1.5, 1.7, 0.4, 10, { c: PALE, kind: 3, p: [0, 0, 0] });
      s.plat(0, 0, 1.1, 1.1, 0.2);
      s.at(lx, y(lx, lz) + 0.15, lz, 0, () => skyLamp(s, false));
    });
  }
  // Baskets that nobody came for.
  for (const [x, z] of [[-22, 6], [21, -9], [4, 23]]) {
    const h = y(x, z);
    s.b.cyl(0.55, 0.4, 0.6, 14, { c: '#8a6b42', c2: '#c4a066', kind: 9.5, p: [x, h + 0.3, z] });
    for (let n = 0; n < 7; n++) s.b.add(new THREE.OctahedronGeometry(0.15), { c: '#ffe9b0', c2: '#ffffff', kind: 5, p: [x + Math.cos(n * 2.4) * 0.3, h + 0.64, z + Math.sin(n * 2.4) * 0.3], r: [n, n * 2, 0] });
  }
}

/** Nine places for nine who never came, and one a little higher that nobody took. */
export function emptyCourt(s: Site) {
  const y = over(EMPTY), top = 2.05;
  floor(s, 27, top, '#e4dfd2');
  star(s, 26, top, 16, 7, GOLD);
  s.b.add(new THREE.TorusGeometry(6, 0.16, 5, 60), { c: JADE, c2: '#b9f0dc', kind: 7, p: [0, top, 0], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.3] });
  s.at(0, top, -34, 0, () => {
    // Steps of white stone up to the seat.
    for (let k = 0; k < 5; k++) {
      const w = 9.5 - k * 1.05, d = 7.4 - k * 0.95;
      s.b.box(w * 2, 0.45, d * 2, { c: PALE, c2: PALE2, kind: 3, uv: 6, p: [0, k * 0.36 - 0.02, 0] });
      s.plat(0, 0, w, d, k * 0.36 + 0.2);
    }
    s.at(0, top + 1.64, -34, 0, () => {
      s.b.box(2.7, 0.75, 1.7, { c: JADE, c2: '#a9dcc8', kind: 7, p: [0, 0.4, 0] }).box(3, 0.16, 1.9, { c: GOLD, c2: GOLD2, p: [0, 0.82, 0] }).box(2.1, 0.12, 1.4, { c: '#8f2f34', c2: '#c0585a', kind: 12, p: [0, 0.94, 0.05] });
      s.b.box(3, 2.9, 0.34, { c: JADE, c2: '#c4ecdc', kind: 7, p: [0, 2.3, -0.82] });
      for (const q of [-1, 1]) {
        s.b.box(0.3, 0.72, 1.6, { c: GOLD, c2: GOLD2, p: [q * 1.42, 1.25, 0] }).ball(0.26, 2, { c: GOLD, c2: GOLD2, kind: 11, p: [q * 1.42, 1.66, 0.74] }).box(0.3, 3.7, 0.5, { c: GOLD, c2: GOLD2, p: [q * 1.55, 2, -0.82] }).ball(0.24, 2, { c: '#e9f2ff', kind: 5, p: [q * 1.55, 4.05, -0.82] });
      }
      // Behind the seat stands a sun that has been waiting.
      s.b.add(new THREE.TorusGeometry(2.5, 0.13, 8, 72), { c: GOLD, c2: GOLD2, p: [0, 3.7, -1.05] }).add(new THREE.TorusGeometry(2.05, 0.05, 6, 60), { c: '#ffe9b0', kind: 5, p: [0, 3.7, -1.05] });
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU;
        s.b.add(new THREE.ConeGeometry(0.13, i % 2 ? 0.6 : 1.1, 5), { c: GOLD, c2: GOLD2, p: [Math.sin(a) * (2.95 + (i % 2 ? 0 : 0.2)), 3.7 + Math.cos(a) * (2.95 + (i % 2 ? 0 : 0.2)), -1.05], r: [0, 0, -a], s: [1, 1, 0.4] });
      }
      s.solid(0, -0.6, 1.8, 0.5, 4);
      s.lamp(0, 3, 1.5, 15, WARM);
    });
  });
  // Nine cushions of stone in a half circle, all of them looking at the seat.
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.08 + (i / 8) * 0.84), r = 22.5, [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    s.at(x, top, z, -a - Math.PI / 2, () => {
      s.b.cyl(0.95, 1.05, 0.5, 20, { c: PALE, c2: PALE2, kind: 3, p: [0, 0.24, 0] }).cyl(0.78, 0.84, 0.14, 20, { c: '#5a6a94', c2: '#93a4cc', kind: 12, p: [0, 0.56, 0] }).add(new THREE.TorusGeometry(0.8, 0.05, 5, 24), { c: GOLD, c2: GOLD2, p: [0, 0.52, 0], r: [Math.PI / 2, 0, 0] });
      s.solid(0, 0, 0.8, 0, 0.5);
    });
  }
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU;
    if (Math.sin(a) < -0.85) continue;
    const [x, z] = [Math.cos(a) * 32, Math.sin(a) * 32], broken = [0, 0, 5.5, 0, 0, 3.2, 0, 0][i];
    s.at(x, y(x, z), z, i, () => column(s, 12, 0.8, broken));
    if (broken) for (let k = 0; k < 3; k++) drum(s, x + 2.6 + k * 2, y(x + 2.6 + k * 2, z + 2.4), z + 2.4 + k * 0.7, 0.4 + k * 0.8, 0.72, 2 - k * 0.3);
  }
  STELES.forEach(({ x, z }, i) => {
    const [lx, lz] = [x - EMPTY.x, z - EMPTY.z];
    s.at(lx, y(lx, lz), lz, Math.atan2(-lx, -lz), () => {
      // A tortoise carries what is written, as it always does.
      s.b.ball(1, 3, { c: '#8a877c', c2: '#bdb9aa', kind: 6, p: [0, 0.35, 0], s: [1.15, 0.6, 1.5] }).ball(0.4, 2, { c: '#8a877c', c2: '#bdb9aa', kind: 6, p: [0, 0.55, 1.6], s: [0.9, 0.8, 1.2] });
      for (const [q, e] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) s.b.ball(0.3, 1, { c: '#8a877c', kind: 6, p: [q * 0.95, 0.12, e * 0.95], s: [1, 0.6, 1.3] });
      s.b.box(1.6, 3.5, 0.36, { c: '#4b5058', c2: '#7d838c', kind: 10, p: [0, 2.6, 0] }).add(new THREE.CylinderGeometry(0.8, 0.8, 0.36, 24, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), { c: '#4b5058', c2: '#7d838c', kind: 10, p: [0, 4.35, 0] });
      for (let c = 0; c < 5; c++) for (let k = 0; k < 9; k++) if (hash2(c * 9 + k, i) > 0.12) s.f.box(0.12 + hash2(c, k + i) * 0.06, 0.05 + hash2(k, c) * 0.12, 0.02, { c: '#cfeaff', kind: 5, p: [-0.56 + c * 0.28, 1.35 + k * 0.32, 0.19] });
      s.lamp(0, 2.4, 0.8, 7, GLOW);
      s.solid(0, 0, 0.95, 0.5, 4);
    });
  });
  for (const [x, z] of [[-8, 25.4], [8, 25.4], [-13, -25], [13, -25]]) s.at(x, z < 0 ? top - 0.6 : top - 0.5, z, 0, () => skyLamp(s));
}

/** Round, bare, and nine blades high: where Cloudharbour settles who is the best this week. */
export function swordRing(s: Site) {
  const y = over(RING), top = 2.0;
  floor(s, 15.5, top, '#c4b79c', '#8f2f28');
  star(s, 14.6, top, 9, 2, '#8f3a2c', 0, 0.1);
  s.b.add(new THREE.CircleGeometry(3.2, 40), { c: '#8f3a2c', kind: 0, p: [0, top + 0.012, 0], r: [-Math.PI / 2, 0, 0] }).add(new THREE.RingGeometry(2.6, 2.9, 40), { c: GOLD2, p: [0, top + 0.02, 0], r: [-Math.PI / 2, 0, 0] });
  // Nine swords, for the nine who have to be beaten. Every one of them was somebody's.
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.5) / 9) * TAU + Math.PI / 2, r = 22.5, [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    s.at(x, y(x, z) - 0.6, z, -a + Math.PI / 2, () => giantSword(s, 8 + (i % 3) * 1.6));
  }
  // Posts and a red rope. It has never held anybody.
  const posts = 18;
  for (let i = 0; i < posts; i++) {
    const a = (i / posts) * TAU + TAU / posts / 2, b = a + TAU / posts, r = 16.4;
    const at = (q: number, h: number): [number, number, number] => [Math.cos(q) * r, h, Math.sin(q) * r];
    const [x, , z] = at(a, 0);
    const gap = (q: number) => Math.abs(((q + Math.PI * 3 - Math.PI / 2) % TAU) - Math.PI) < 0.3;
    s.b.cyl(0.1, 0.12, 2, 8, { c: '#5a2c22', kind: 9, p: [x, y(x, z) + 1.1, z] }).ball(0.15, 1, { c: GOLD, c2: GOLD2, p: [x, y(x, z) + 2.14, z] });
    if (gap((a + b) / 2)) continue;
    for (const h of [1.05, 1.7]) {
      const [p, q] = [at(a, y(x, z) + h), at(b, y(Math.cos(b) * r, Math.sin(b) * r) + h)];
      const sag = 0.16, mid: [number, number, number] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - sag, (p[2] + q[2]) / 2];
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...p), new THREE.Vector3(...mid), new THREE.Vector3(...q));
      s.b.add(new THREE.TubeGeometry(curve, 8, 0.045, 5), { c: '#b02c26', c2: '#e0675a' });
    }
  }
  // Banners between the blades, and lanterns for the evening bouts.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + Math.PI / 2, r = 24.5, [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (!i) continue;
    s.at(x, y(x, z), z, -a - Math.PI / 2, () => {
      s.b.cyl(0.07, 0.09, 6.4, 8, { c: '#4a2c22', kind: 9, p: [0, 3.2, 0] }).box(1.3, 0.07, 0.07, { c: '#4a2c22', p: [0.55, 6, 0] }).box(1.05, 3.9, 0.03, { c: i % 2 ? '#a5282a' : '#2b3a5e', c2: i % 2 ? '#d85a4a' : '#5a74a8', kind: 13, p: [0.62, 4, 0] });
      for (const q of [-1, 1]) s.f.add(new THREE.RingGeometry(0.24, 0.31, 24), { c: GOLD2, p: [0.62, 4.6, q * 0.022], r: [0, q > 0 ? 0 : Math.PI, 0] }).box(0.06, 1.5, 0.01, { c: GOLD2, p: [0.62, 3.4, q * 0.022] });
      if (i % 2) lantern(s, -0.3, 5.6, 0.2);
      s.solid(0, 0, 0.14, 0, 6);
    });
  }
  // The table where names are written down, and the gong.
  const [tx, tz] = [TABLE.x - RING.x, TABLE.z - RING.z];
  s.at(tx, y(tx, tz), tz, -0.35, () => {
    s.b.box(2.1, 0.1, 0.9, { c: '#7a3f2c', c2: '#a8644a', kind: 9.5, p: [0, 0.88, 0] });
    for (const [q, e] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) s.b.box(0.1, 0.86, 0.1, { c: '#5a2c22', kind: 9, p: [q * 0.94, 0.43, e * 0.36] });
    s.f.box(0.7, 0.012, 0.5, { c: '#f2ead2', p: [-0.35, 0.94, 0.04], r: [0, 0.1, 0] }).cyl(0.1, 0.12, 0.06, 12, { c: '#23211f', p: [0.4, 0.96, -0.1] }).cyl(0.012, 0.012, 0.34, 6, { c: '#8a5a32', p: [0.62, 1.02, 0.05], r: [0, 0, 1.2] });
    for (const q of [-1, 1]) s.b.cyl(0.07, 0.08, 2.7, 8, { c: '#5a2c22', kind: 9, p: [2.3 + q * 0.85, 1.35, 0] });
    s.b.box(2.1, 0.14, 0.16, { c: '#5a2c22', kind: 9, p: [2.3, 2.62, 0] }).add(new THREE.CylinderGeometry(0.66, 0.66, 0.1, 32).rotateX(Math.PI / 2), { c: '#9a6f2e', c2: '#e2b660', kind: 11, p: [2.3, 1.62, 0] }).ball(0.16, 2, { c: GOLD2, p: [2.3, 1.62, 0.05], s: [1, 1, 0.5] });
    s.solid(0, 0, 1.05, 0.45, 1);
    s.solid(2.3, 0, 1, 0.2, 2.6);
  });
  for (const [x, z] of [[-5, 26], [5, 26]]) s.at(x, y(x, z), z, 0, () => lantern(s, 0, 3.2, 0));
}

/** How wide the cave is, how high its roof, and how much of it stands open towards the south. */
export const DEN = { r: 14.6, h: 9.4, open: 0.95, top: 1.95 };
/** Half a dome of rock with its open side to the sea of clouds. */
export function skyCave(s: Site) {
  const y = over(CAVE), { r, h, open, top } = DEN;
  floor(s, r - 0.2, top, '#9b9384', '#6f6a5e');
  const seg = 72, rings = 22, thick = 3.4;
  /** A point of the shell: `u` round from one jamb to the other, `v` from the floor to the crown. */
  const at = (u: number, v: number, out: number): [number, number, number] => {
    const a = Math.PI / 2 + open + u * (TAU - open * 2), up = v * Math.PI * 0.5;
    const rough = (hash2(Math.round(u * 34), Math.round(v * 9)) - 0.5) * (out ? 2.6 : 0.85) + Math.sin(u * 23) * 0.35;
    const R = r + rough + out * thick, H = h + rough * 0.7 + out * 2.8;
    return [Math.cos(a) * Math.cos(up) * R, top - 0.7 + Math.sin(up) * H, Math.sin(a) * Math.cos(up) * R];
  };
  const shell = (out: number) => {
    const pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) pos.push(...at(i / seg, j / rings, out));
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const k = j * (seg + 1) + i, [a, b, c, d] = [k, k + 1, k + seg + 1, k + seg + 2];
      idx.push(...(out ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const flat = g.toNonIndexed();
    flat.computeVertexNormals();
    return flat;
  };
  s.b.add(shell(0), { c: '#7d7568', c2: '#a89e8b', kind: 6 }).add(shell(1), { c: '#6f695e', c2: '#9aa07a', kind: 6 });
  // The mouth: its jambs and its brow, from the inner skin to the outer.
  for (const u of [0, 1]) {
    const pos: number[] = [], idx: number[] = [];
    for (let j = 0; j <= rings; j++) pos.push(...at(u, j / rings, 0), ...at(u, j / rings, 1));
    for (let j = 0; j < rings; j++) { const k = j * 2; idx.push(...(u ? [k, k + 1, k + 2, k + 1, k + 3, k + 2] : [k, k + 2, k + 1, k + 1, k + 2, k + 3])); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    s.b.add(g, { c: '#7d7568', c2: '#a89e8b', kind: 6 });
  }
  // Walls that hold, in pieces round the back.
  const n = 26;
  for (let i = 0; i < n; i++) {
    const a = Math.PI / 2 + open + ((i + 0.5) / n) * (TAU - open * 2), R = r + 1;
    s.at(Math.cos(a) * R, top, Math.sin(a) * R, -a + Math.PI / 2, () => s.solid(0, 0, (R * (TAU - open * 2)) / n / 2 + 0.2, 1, h, -1));
  }
  // Crystals grow where the wall meets the floor, and give enough light to read by.
  for (let i = 0; i < 11; i++) {
    const a = Math.PI / 2 + open + 0.25 + (i / 10) * (TAU - open * 2 - 0.5), R = r - 1.1, [x, z] = [Math.cos(a) * R, Math.sin(a) * R];
    for (let k = 0; k < 4; k++) s.b.add(new THREE.OctahedronGeometry(0.3), { c: '#5fb8c4', c2: '#d4fbff', kind: k ? 7 : 5, p: [x + (hash2(i, k) - 0.5) * 0.9, top + 0.25 + hash2(k, i) * 0.35, z + (hash2(k, i + 3) - 0.5) * 0.9], s: [0.55, 1.5 + hash2(i, k + 8) * 1.6, 0.55], r: [(hash2(i, k) - 0.5) * 0.9, 0, (hash2(k, i) - 0.5) * 0.9] });
    if (i % 3 === 1) s.lamp(x * 0.93, top + 1.1, z * 0.93, 9, GLOW);
  }
  s.lamp(0, top + 5.4, -3, 17, WARM);
  // Roots of the pine above hang through the roof, with a lamp among them.
  for (let i = 0; i < 9; i++) s.b.cyl(0.05, 0.015, 1.2 + hash2(i, 1) * 1.7, 5, { c: '#6a4f38', kind: 14, p: [Math.cos(i * 2.4) * 1.5, top + h - 1.6, -3 + Math.sin(i * 2.4) * 1.5], r: [(hash2(i, 2) - 0.5) * 0.5, 0, (hash2(i, 3) - 0.5) * 0.5] });
  lantern(s, 0, top + 6.2, -3);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, q = rimAt(CAVE, a) - 3 - hash2(i, 5) * 3, [x, z] = [Math.cos(a) * q, Math.sin(a) * q];
    if (Math.hypot(x, z) > r + thick + 1) s.b.add(boulder(2, i), { c: '#857d6e', c2: '#b8b094', kind: 6, p: [x, y(x, z), z], s: 0.8 + hash2(i, 7) * 1.4 });
  }
}
