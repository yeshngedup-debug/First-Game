import * as THREE from 'three';
import { TAU } from '../core/math';
import { dressOf, dyeOf, fineryOf, type Slot } from '../data/dress';
import { Builder, propMat } from '../world/materials';
import type { Rig } from './rig';

/** What is put on over a body: hats, things across the back and at the belt, and colours for the cloth. */
type Make = (b: Builder, room: Room, dye: string) => void;
/** How much room there is round a part of a body, measured from its joint: from the least to the greatest x, y and z. */
type Room = THREE.Box3 & { brow?: { y: number; z: number; lean: number; wide: number } };

const GOLD = '#d9b066', PALE = '#ffe9b0', JADE = '#3fae96', JADE2 = '#b9f0dc', RED = '#a8242c';
const petal = () => new THREE.SphereGeometry(1, 8, 6);
const tassel = (b: Builder, x: number, y: number, z: number, long = 0.12, c = RED) => {
  b.cyl(0.004, 0.004, 0.06, 5, { c, p: [x, y - 0.03, z] }).ball(0.011, 1, { c: GOLD, p: [x, y - 0.065, z] }).cyl(0.009, 0.019, long, 8, { c, c2: '#e0605a', p: [x, y - 0.075 - long / 2, z] });
};
const PEOPLE: Record<string, Make> = {
  hat(b, r) {
    // Woven bamboo, a little pushed back.
    const y = r.max.y - 0.075;
    b.add(new THREE.ConeGeometry(0.35, 0.17, 36, 3, true), { c: '#b8924e', c2: '#e2cc94', kind: 9.5, p: [0, y, -0.02], r: [-0.1, 0, 0] });
    b.add(new THREE.ConeGeometry(0.345, 0.165, 36, 1, true), { c: '#7a5a30', c2: '#8f6f40', p: [0, y - 0.006, -0.02], r: [-0.1, 0, 0], s: [-1, 1, 1] });
    b.add(new THREE.TorusGeometry(0.35, 0.008, 5, 36), { c: '#8a6632', p: [0, y - 0.084, -0.012], r: [Math.PI / 2 - 0.1, 0, 0] });
    for (const k of [0.33, 0.66]) b.add(new THREE.TorusGeometry(0.35 * k, 0.004, 4, 30), { c: '#8a6632', p: [0, y + 0.085 - 0.17 * k + 0.003, -0.02 - 0.1 * (0.085 - 0.17 * k)], r: [Math.PI / 2 - 0.1, 0, 0] });
    b.ball(0.018, 1, { c: RED, p: [0, y + 0.088, -0.03] });
  },
  peony(b, r) {
    const [x, y, z] = [r.max.x * 0.86, r.min.y + (r.max.y - r.min.y) * 0.62, r.max.z * 0.32];
    for (const [n, d, s, c, c2] of [[7, 0.034, 0.034, '#e2687e', '#ffd0d6'], [6, 0.021, 0.027, '#d64c68', '#f7a6b2'], [4, 0.009, 0.018, '#b8304e', '#e67f92']] as const)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + n;
        b.add(petal(), { c, c2, p: [x + (0.036 - d) * 0.9, y + Math.sin(a) * d, z + Math.cos(a) * d], r: [a, 0, 0.5], s: [s * 0.42, s, s * 0.82] });
      }
    b.ball(0.009, 1, { c: '#ffd95a', p: [x + 0.04, y, z] });
    for (const s of [-1, 1]) b.add(petal(), { c: '#3f6f3c', c2: '#7fae5a', p: [x - 0.004, y - 0.03, z + s * 0.045], r: [s * 0.8, 0, 0], s: [0.006, 0.014, 0.036] });
  },
  circlet(b, r) {
    const [w, d, y] = [(r.max.x - r.min.x) / 2 * 0.86, (r.max.z - r.min.z) / 2 * 0.86, r.min.y + (r.max.y - r.min.y) * 0.64], cz = (r.max.z + r.min.z) / 2;
    b.add(new THREE.TorusGeometry(1, 0.05, 6, 48), { c: '#c9d2dc', c2: '#f4f8ff', p: [0, y, cz + 0.004], r: [Math.PI / 2 - 0.12, 0, 0], s: [w, d, 0.13] });
    b.add(new THREE.OctahedronGeometry(0.013), { c: JADE, c2: JADE2, kind: 7, p: [0, y - 0.016 + d * 0.12, cz + d + 0.004], s: [0.8, 1.5, 0.5] });
    for (const s of [-1, 1]) b.ball(0.006, 1, { c: '#f4f8ff', p: [s * 0.022, y + d * 0.12, cz + d] });
  },
  crown(b, r) {
    // It holds the knot of hair, with a pin right through.
    const y = r.max.y - 0.035, z = (r.max.z + r.min.z) / 2 - 0.015;
    b.add(new THREE.TorusGeometry(0.056, 0.011, 8, 30), { c: GOLD, c2: PALE, p: [0, y - 0.012, z], r: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.62, h = 0.078 - Math.abs(i - 2) * 0.013;
      b.add(new THREE.ConeGeometry(0.021, h * 1.25, 5), { c: JADE, c2: JADE2, kind: 7, p: [Math.sin(a) * 0.054, y + h * 0.52, z + Math.cos(a) * 0.054], r: [Math.cos(a) * 0.18, a, -Math.sin(a) * 0.18], s: [1, 1, 0.45] });
      b.ball(0.0075, 1, { c: GOLD, p: [Math.sin(a) * 0.064, y - 0.006, z + Math.cos(a) * 0.064] });
    }
    b.cyl(0.0055, 0.0055, 0.21, 6, { c: GOLD, p: [0, y + 0.012, z], r: [0, 0, Math.PI / 2] });
    for (const s of [-1, 1]) b.ball(0.012, 1, { c: JADE, c2: JADE2, p: [s * 0.108, y + 0.012, z] });
  },
  laurels(b, r) {
    const y = r.max.y - 0.05, z = (r.max.z + r.min.z) / 2 - 0.02;
    b.add(new THREE.TorusGeometry(0.07, 0.009, 7, 32), { c: GOLD, c2: PALE, p: [0, y, z], r: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 9; i++) {
      const a = (i - 4) * 0.27, h = 0.15 - Math.abs(i - 4) * 0.014, [sx, cx] = [Math.sin(a), Math.cos(a)];
      const at = (d: number): [number, number, number] => [sx * (0.055 + d), y + cx * (0.02 + d), z - 0.03];
      b.box(0.012, h, 0.003, { c: '#dfe8f2', c2: '#ffffff', p: at(h / 2 + 0.028), r: [0, 0, -a] }).add(new THREE.ConeGeometry(0.0085, 0.022, 4), { c: '#ffffff', p: at(h + 0.039), r: [0, 0, -a], s: [1, 1, 0.3] });
      b.box(0.034, 0.007, 0.009, { c: GOLD, p: at(0.026), r: [0, 0, -a] }).ball(0.0065, 1, { c: i === 4 ? RED : GOLD, p: at(0.006) });
    }
  },
  scroll(b, r) {
    const z = r.min.z - 0.035, y = r.min.y + (r.max.y - r.min.y) * 0.5;
    const turn = 0.95, [c, s] = [Math.cos(turn), Math.sin(turn)];
    const at = (d: number): [number, number, number] => [-s * d, y + c * d, z];
    b.cyl(0.043, 0.043, 0.46, 18, { c: '#5e3524', c2: '#7d4a30', kind: 9, p: at(0), r: [0, 0, turn] });
    for (const d of [-0.24, 0.24]) b.cyl(0.048, 0.048, 0.045, 18, { c: GOLD, c2: PALE, p: at(d), r: [0, 0, turn] }).ball(0.02, 1, { c: JADE, c2: JADE2, p: at(d * 1.13) });
    for (const d of [-0.1, 0.1]) b.add(new THREE.TorusGeometry(0.046, 0.005, 5, 18), { c: RED, p: at(d), r: [Math.PI / 2, turn, 0] });
    tassel(b, ...at(-0.27), 0.1);
  },
  umbrella(b, r) {
    const z = r.min.z - 0.03, y = r.min.y + (r.max.y - r.min.y) * 0.48;
    const turn = -0.72, [c, s] = [Math.cos(turn), Math.sin(turn)];
    const at = (d: number): [number, number, number] => [-s * d, y + c * d, z];
    b.cyl(0.05, 0.016, 0.58, 14, { c: '#c8402e', c2: '#e88a5a', p: at(-0.02), r: [0, 0, turn] });
    // Folded paper stands up in ribs.
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU, d = 0.036;
      b.cyl(0.0035, 0.002, 0.57, 4, { c: '#f0dcae', p: [at(-0.02)[0] + Math.cos(a) * d * c, at(-0.02)[1] + Math.cos(a) * d * s, z + Math.sin(a) * d], r: [0, 0, turn] });
    }
    b.cyl(0.011, 0.011, 0.95, 8, { c: '#8a6236', kind: 15, p: at(0.03), r: [0, 0, turn] }).add(new THREE.ConeGeometry(0.02, 0.05, 8), { c: '#3a2a20', p: at(0.52), r: [0, 0, turn] });
    b.cyl(0.056, 0.056, 0.02, 14, { c: '#f0dcae', p: at(0.24), r: [0, 0, turn] });
    tassel(b, ...at(-0.42), 0.09, '#e0b040');
  },
  halo(b, r) {
    const y = r.max.y + 0.2, z = r.min.z - 0.1;
    b.add(new THREE.TorusGeometry(0.33, 0.006, 6, 64), { c: '#ffd98a', c2: '#fff6d8', kind: 5, p: [0, y, z] });
    b.add(new THREE.TorusGeometry(0.285, 0.0025, 4, 64), { c: '#ffe9b8', kind: 5, p: [0, y, z] });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU, long = i % 3 ? 0.035 : 0.085;
      b.add(new THREE.OctahedronGeometry(1), { c: '#ffd98a', c2: '#fff6d8', kind: 5, p: [Math.sin(a) * (0.35 + long / 2), y + Math.cos(a) * (0.35 + long / 2), z], r: [0, 0, -a], s: [i % 3 ? 0.004 : 0.008, long / 2, 0.003] });
    }
  },
  scale(b, r) {
    const z = r.min.z - 0.035, y = r.min.y + (r.max.y - r.min.y) * 0.46;
    b.add(new THREE.CylinderGeometry(0.2, 0.15, 0.05, 6, 1), { c: '#3f5260', c2: '#7f98a8', kind: 3, p: [0, y, z], r: [Math.PI / 2, 0, 0], s: [1, 1, 1.2] });
    b.add(new THREE.CylinderGeometry(0.13, 0.17, 0.035, 6, 1), { c: '#54707f', c2: '#9fbccb', kind: 3, p: [0, y, z - 0.035], r: [Math.PI / 2, 0, 0], s: [1, 1, 1.2] });
    for (const [x, q, h, t] of [[-0.03, 0.04, 0.2, 0.35], [0.04, -0.03, 0.17, -0.5], [0.01, -0.09, 0.1, 0.9]]) b.box(0.007, h, 0.006, { c: '#8fe4ff', kind: 5, p: [x, y + q, z - 0.055], r: [0, 0, t] });
  },
  gourd(b, r) {
    const [x, y, z] = [r.max.x * 0.94, -0.03, r.max.z * 0.35];
    b.ball(0.046, 3, { c: '#a8662c', c2: '#d89a4a', p: [x, y - 0.12, z] }).ball(0.029, 2, { c: '#c4803a', c2: '#e6b264', p: [x, y - 0.058, z] }).cyl(0.008, 0.012, 0.03, 8, { c: '#6a4424', p: [x, y - 0.024, z] });
    b.add(new THREE.TorusGeometry(0.022, 0.005, 5, 16), { c: RED, p: [x, y - 0.083, z], r: [Math.PI / 2, 0, 0] });
    b.cyl(0.0035, 0.0035, 0.09, 4, { c: RED, p: [x - 0.012, y - 0.02, z], r: [0, 0, 0.3] });
    tassel(b, x + 0.03, y - 0.085, z + 0.01, 0.07);
  },
  bell(b, r) {
    const [x, y, z] = [r.max.x * 0.92, -0.02, r.max.z * 0.42];
    b.cyl(0.0035, 0.0035, 0.07, 4, { c: '#3f5f9a', p: [x, y - 0.02, z] });
    b.add(new THREE.LatheGeometry([[0.004, 0.062], [0.018, 0.058], [0.026, 0.042], [0.029, 0.014], [0.036, 0]].map(([a, q]) => new THREE.Vector2(a, q)).reverse(), 18), { c: '#aeb9c6', c2: '#f4f8ff', p: [x, y - 0.115, z] });
    b.ball(0.01, 1, { c: '#8f9aa8', p: [x, y - 0.117, z] });
    tassel(b, x, y - 0.115, z, 0.09, '#3f6fc4');
  },
  pendant(b, r) {
    const [x, y, z] = [r.max.x * 0.8, -0.03, r.max.z * 0.72];
    b.cyl(0.0035, 0.0035, 0.1, 4, { c: RED, p: [x, y - 0.03, z] });
    b.add(new THREE.TorusGeometry(0.022, 0.0095, 8, 26), { c: JADE, c2: JADE2, kind: 7, p: [x, y - 0.106, z], r: [0, 0.5, 0] });
    tassel(b, x, y - 0.13, z, 0.17);
  },
};
const BEASTS: Record<string, Make> = {
  collar(b, r) {
    const [w, d, y] = [(r.max.x - r.min.x) / 2, (r.max.z - r.min.z) / 2, (r.max.y + r.min.y) / 2];
    ring(b, r, 0.022, { c: RED, c2: '#d0564e' });
    b.ball(w * 0.24, 2, { c: GOLD, c2: PALE, p: [0, y - d * 0.62, r.max.z * 0.98] });
    b.box(w * 0.34, w * 0.04, w * 0.1, { c: '#5a3a1a', p: [0, y - d * 0.72, r.max.z * 0.98 + w * 0.2] });
  },
  wreath(b, r) {
    ring(b, r, 0.02, { c: '#3f6f3c', c2: '#6f9a4a' });
    const { at } = loop(r);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU, [x, y, z] = at(a, 1.03), c = [['#e2687e', '#ffd0d6'], ['#f4ead0', '#ffffff'], ['#e8a83a', '#ffe08a'], ['#8f7fd0', '#d8d0ff']][i % 4], s = 0.03 + (i % 3) * 0.008;
      for (let k = 0; k < 5; k++) b.add(petal(), { c: c[0], c2: c[1], p: [x + Math.sin(a) * 0.012 + Math.cos(k * 1.257) * s * 0.7 * Math.cos(a), y + Math.sin(k * 1.257) * s * 0.7, z + Math.cos(a) * 0.012 - Math.cos(k * 1.257) * s * 0.7 * Math.sin(a)], s: [s * 0.55, s * 0.55, s * 0.4] });
      b.ball(s * 0.32, 1, { c: '#ffd95a', p: [x + Math.sin(a) * 0.03, y, z + Math.cos(a) * 0.03] });
    }
  },
  cloth(b, r, dye) {
    // It lies over the back and hangs down on both sides.
    const c = dye || '#8f2430', [w, top] = [(r.max.x - r.min.x) / 2, r.max.y], long = (r.max.z - r.min.z) * 0.34, mid = (r.max.z + r.min.z) / 2;
    const shell = (k: number, half: number, from: number, to: number) => {
      const g = new THREE.CylinderGeometry(1, 1, 1, 26, 6, true, from, to - from).rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
      return { g, s: [w * k, w * k * 0.92, half * 2] as [number, number, number] };
    };
    const y = top - w * 0.94;
    for (const [k, half, col, col2, span] of [[1.07, long, c, c, 1.72], [1.055, long * 1.09, GOLD, PALE, 1.82]] as const) {
      const { g, s } = shell(k, half, Math.PI / 2 - span, Math.PI / 2 + span);
      b.add(g, { c: col, c2: col2, kind: k > 1.06 ? 12 : 0, p: [0, y, mid], s });
    }
    b.add(new THREE.TorusGeometry(1, 0.012, 4, 30, Math.PI), { c: GOLD, p: [0, y, mid], s: [w * 1.085, w * 1.0, w] });
  },
  brow(b, r) {
    // It lies flat on the forehead, wherever that is and however it slopes.
    const { y, z, lean, wide: s } = r.brow ?? { y: r.max.y * 0.9, z: r.max.z * 0.42, lean: -0.75, wide: r.max.x };
    const at = (x: number, up: number, off: number): [number, number, number] => [x, y + Math.cos(lean) * up - Math.sin(lean) * off, z + Math.sin(lean) * up + Math.cos(lean) * off];
    b.add(new THREE.OctahedronGeometry(1), { c: JADE, c2: JADE2, kind: 7, p: at(0, 0, s * 0.03), r: [lean, 0, 0], s: [s * 0.2, s * 0.36, s * 0.09] });
    b.add(new THREE.TorusGeometry(1, 0.12, 5, 4), { c: GOLD, c2: PALE, p: at(0, 0, s * 0.03), r: [lean, 0, 0], s: [s * 0.23, s * 0.41, s * 0.24] });
    for (const q of [-1, 1]) b.add(new THREE.OctahedronGeometry(1), { c: GOLD, c2: PALE, p: at(q * s * 0.34, s * 0.06, 0), r: [lean, q * 0.35, q * 0.9], s: [s * 0.05, s * 0.2, s * 0.05] });
  },
};
/** Once round a neck, as wide as it is just there. */
function loop(r: Room) {
  const [w, h] = [(r.max.x - r.min.x) / 2, (r.max.y - r.min.y) / 2], cy = (r.max.y + r.min.y) / 2, cz = (r.max.z + r.min.z) / 2, lean = 0.55;
  // It lies across the neck, higher behind than before.
  return { w, h, cy, cz, lean, at: (a: number, k = 1): [number, number, number] => [Math.sin(a) * w * k, cy - Math.cos(a) * w * k * Math.sin(lean), cz + Math.cos(a) * w * k * Math.cos(lean)] };
}
function ring(b: Builder, r: Room, thick: number, o: { c: string; c2: string }) {
  const { at } = loop(r), n = 40;
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: n }, (_, i) => new THREE.Vector3(...at((i / n) * TAU))), true);
  b.add(new THREE.TubeGeometry(curve, 60, thick, 7, true), o);
}

/** Which bone carries what: the first of these that a body has. */
const ON: Record<'people' | 'beast', Record<Slot, string[]>> = { people: { head: ['head'], back: ['chest'], waist: ['hips'] }, beast: { head: ['head'], back: ['spine', 'chest', 'body', 'hips'], waist: ['neck', 'neck1', 'chest'] } };
const rooms = new Map<string, Room>();
/** How far a body reaches round a joint, by all that is fastened mainly to it. */
function room(rig: Rig, bone: string): Room {
  const geo = rig.mesh.geometry, key = `${geo.uuid} ${bone}`, known = rooms.get(key);
  if (known) return known;
  const out: Room = new THREE.Box3(), sk = rig.mesh.skeleton, n = sk.bones.findIndex((b) => b.name === bone), at = new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[n].clone().invert());
  const [p, si, sw] = [geo.attributes.position, geo.attributes.skinIndex, geo.attributes.skinWeight], v = new THREE.Vector3();
  const xs: number[][] = [[], [], []], all: number[][] = [];
  for (let i = 0; i < p.count; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === n) w += sw.getComponent(i, k);
    if (w < 0.6) continue;
    v.fromBufferAttribute(p, i).sub(at);
    v.toArray().forEach((q, k) => xs[k].push(q));
    all.push(v.toArray());
  }
  // A single hair or horn does not make a head larger.
  const cut = (l: number[], q: number) => l.sort((a, b) => a - b)[Math.floor((l.length - 1) * q)] ?? 0;
  out.min.set(cut(xs[0], 0.015), cut(xs[1], 0.015), cut(xs[2], 0.015));
  out.max.set(cut(xs[0], 0.985), cut(xs[1], 0.985), cut(xs[2], 0.985));
  out.brow = brow(all, out);
  rooms.set(key, out);
  return out;
}
/** Where the forehead is: the highest line along the middle of a head, so ears and antlers do not count. */
function brow(all: number[][], r: Room): Room['brow'] {
  const long = r.max.z - r.min.z, wide = Math.min((r.max.x - r.min.x) / 2, long * 0.32);
  const top = (z: number) => all.reduce((h, p) => (Math.abs(p[0]) < wide * 0.3 && Math.abs(p[2] - z) < long * 0.06 ? Math.max(h, p[1]) : h), -Infinity);
  const z = r.min.z + long * 0.56, [behind, here, before] = [top(z - long * 0.1), top(z), top(z + long * 0.1)];
  if (![behind, here, before].every(Number.isFinite)) return undefined;
  return { y: here, z, lean: -Math.PI / 2 + Math.atan2(behind - before, long * 0.2), wide };
}
const shapes = new Map<string, THREE.BufferGeometry>();

const box = (x: number, y0: number, y1: number, z0: number, z1: number) => new THREE.Box3(new THREE.Vector3(-x, y0, z0), new THREE.Vector3(x, y1, z1));
/** As much room as most bodies leave, for something that nobody is wearing. */
const USUAL: Record<'people' | 'beast', Record<Slot, Room>> = {
  people: { head: box(0.1, 0, 0.27, -0.12, 0.11), back: box(0.18, -0.1, 0.24, -0.12, 0.12), waist: box(0.16, -0.12, 0.1, -0.13, 0.13) },
  beast: { head: box(0.13, -0.12, 0.14, -0.1, 0.32), back: box(0.24, -0.4, 0.22, -0.55, 0.55), waist: box(0.17, -0.17, 0.17, -0.1, 0.24) },
};
/** One thing by itself, for its picture. */
export function sample(id: string, beast: boolean) {
  const key = `${id} alone`, known = shapes.get(key);
  if (known) return known;
  const b = new Builder();
  (beast ? BEASTS : PEOPLE)[id]?.(b, USUAL[beast ? 'beast' : 'people'][fineryOf(id)!.slot], '');
  const geo = b.build();
  shapes.set(key, geo);
  return geo;
}

/** The clothes of one body. */
export class Garb {
  private code = '';
  constructor(private rig: Rig, private beast = false) {}
  /** Puts on what the word says, and takes off everything else. */
  wear(code: string) {
    if (code === this.code) return;
    this.code = code;
    const { worn } = this.rig;
    for (const m of worn.splice(0)) m.removeFromParent();
    const d = dressOf(code, this.beast), dye = dyeOf(d.dye);
    this.tint(dye?.color ?? '#ffffff', dye ? (this.beast ? 0.5 : 0.92) : 0);
    for (const slot of ['head', 'back', 'waist'] as const) {
      const id = d[slot], make = (this.beast ? BEASTS : PEOPLE)[id];
      const bone = ON[this.beast ? 'beast' : 'people'][slot].find((n) => this.rig.bones[n]);
      if (!make || !bone) continue;
      const key = `${this.rig.mesh.geometry.uuid} ${id} ${id === 'cloth' ? (dye?.color ?? '') : ''}`;
      let geo = shapes.get(key);
      if (!geo) {
        const b = new Builder();
        make(b, room(this.rig, bone), dye?.color ?? '');
        shapes.set(key, (geo = b.build()));
      }
      const m = new THREE.Mesh(geo, propMat);
      m.castShadow = true;
      m.name = `garb-${id}`;
      this.rig.bones[bone].add(m);
      worn.push(m);
    }
  }
  /** A colour for all the cloth, and how strongly. */
  tint(color: string, k: number) {
    const c = new THREE.Color(color);
    (this.rig.dye ?? this.rig.fx.uCloth).value.set(c.r, c.g, c.b, k);
  }
}
