import * as THREE from 'three';
import { Rng } from '../core/math';
import { groveMat } from './grove';
import { boulder, Builder, propMat } from './materials';
import { pile, scanMat, type Shapes } from './sheets';

/** What grows and lies beneath the trees. */
export const SCRUB = ['fern', 'bush', 'stones', 'shroom', 'reed', 'log', 'bloom', 'lily'] as const;
export type Scrub = (typeof SCRUB)[number];
/** One shape of a kind, drawn close by and further off. */
export interface Under {
  near: THREE.BufferGeometry;
  far?: THREE.BufferGeometry;
  mat: THREE.Material;
  shadow?: boolean;
}

/** The squares of the herb sheet, in the order art/sprays.py prints them. */
const CELL = { fern: 0, grass: 1, turf: 2, seeds: 3, daisies: 4, cosmos: 5, iris: 6, rape: 7, spires: 8, lilies: 9, shrub: 10, azalea: 11, reeds: 12, plume: 13, rosette: 14, clover: 15 };
type Cell = keyof typeof CELL;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

interface Lay {
  /** How many lengths a spray is cut into, so it can arch. */
  rows?: number;
  /** Radians it bows over by its tip. */
  bow?: number;
  /** How open to the sky it lies at its foot and its tip. */
  open?: [number, number];
  /** How loosely it hangs in the wind. */
  loose?: number;
  /** Its two halves are folded up along the middle by this much. */
  fold?: number;
  /** Lit as part of a round shape with this middle, rather than as a flat leaf. */
  round?: THREE.Vector3;
}
/** Sprays from the herb sheet set round a root. */
export class Tuft {
  protected pos: number[] = [];
  protected nor: number[] = [];
  protected uv: number[] = [];
  protected tree: number[] = [];
  protected ix: number[] = [];

  /** A spray growing from `at` towards `way`, its flat side turned to `face`. A number is a square of the sheet of trees. */
  add(cell: Cell | number, at: THREE.Vector3, way: THREE.Vector3, face: THREE.Vector3, long: number, wide: number, { rows = 1, bow = 0, open = [0.6, 1], loose = 0.6, fold = 0, round }: Lay = {}) {
    const c = typeof cell === 'number' ? cell : CELL[cell];
    const dir = way.clone().normalize();
    const side = face.clone().cross(dir).normalize();
    const p = at.clone();
    const chance = (this.pos.length * 0.618) % 1;
    const first = this.pos.length / 3;
    const flip = chance > 0.5 ? 1 : -1;
    const across = fold ? [-1, 0, 1] : [-1, 1];
    for (let r = 0; r <= rows; r++) {
      const t = r / rows;
      const up = side.clone().cross(dir).multiplyScalar(-1).normalize();
      if (up.dot(face) < 0) up.negate();
      for (const e of across) {
        const q = p.clone().addScaledVector(side, (e * wide) / 2).addScaledVector(up, Math.abs(e) * fold * wide * 0.5);
        const n = round ? q.clone().sub(round).normalize() : up.clone().addScaledVector(side, e * -fold);
        this.pos.push(q.x, q.y, q.z);
        this.nor.push(n.x, n.y, n.z);
        this.uv.push(((c % 4) + 0.5 + e * flip * 0.4925) / 4, (Math.floor(c / 4) + 0.994 - t * 0.985) / 4);
        this.tree.push(open[0] + (open[1] - open[0]) * t, loose * t * t, chance, 1);
      }
      p.addScaledVector(dir, long / rows);
      dir.applyAxisAngle(side, bow / rows);
    }
    const w = across.length;
    for (let r = 0; r < rows; r++) for (let k = 0; k < w - 1; k++) {
      const a = first + r * w + k;
      this.ix.push(a, a + 1, a + w + 1, a, a + w + 1, a + w);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.normalizeNormals();
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aTree', new THREE.Float32BufferAttribute(this.tree, 4));
    g.setIndex(this.ix);
    return g;
  }
}

/** Fronds rising in a ring and arching over. */
function fern(seed: number, n: number, size: number) {
  const rng = new Rng(seed);
  const t = new Tuft();
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + rng.range(-0.2, 0.2);
    const inner = i / n;
    const rise = 0.85 + inner * 0.5 + rng.range(-0.1, 0.1);
    const out = v3(Math.cos(a) * Math.cos(rise), Math.sin(rise), Math.sin(a) * Math.cos(rise));
    const face = v3(-Math.cos(a) * Math.sin(rise), Math.cos(rise), -Math.sin(a) * Math.sin(rise));
    const L = size * rng.range(0.8, 1.15) * (1 - inner * 0.25);
    t.add('fern', v3(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05), out, face, L, L * 0.36, { rows: 5, bow: 1.45 + rng.range(-0.2, 0.35), open: [0.2, 0.95], loose: 0.35, fold: 0.22 });
  }
  return t.build();
}
/** Leafy boughs filling a low dome. */
function shrub(cell: Cell, seed: number, n: number, wide: number, high: number) {
  const rng = new Rng(seed);
  const t = new Tuft();
  const mid = v3(0, high * 0.25, 0);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4;
    const up = 0.12 + 0.88 * ((i + 0.5) / n);
    const r = Math.sqrt(1 - up * up * 0.8);
    const deep = rng.range(0.3, 0.62);
    const at = v3(Math.cos(a) * r * wide * deep, up * high * deep * 0.8, Math.sin(a) * r * wide * deep);
    const way = v3(Math.cos(a) * r, up * 1.2 + 0.35, Math.sin(a) * r).add(v3(rng.range(-0.3, 0.3), rng.range(-0.2, 0.2), rng.range(-0.3, 0.3)));
    const face = v3(rng.range(-1, 1), rng.range(-0.3, 1), rng.range(-1, 1)).addScaledVector(v3(Math.cos(a), 0.4, Math.sin(a)), 0.7);
    const s = (wide + high) * 0.5 * rng.range(0.62, 0.86);
    t.add(cell, at, way, face, s, s, { open: [0.16 + up * 0.3, 0.7 + up * 0.3], loose: 0.4, round: mid });
  }
  return t.build();
}
/** Upright stems: each plant is two sprays crossed. */
function stems(cell: Cell, seed: number, n: number, spread: number, low: number, high: number, wide = 1, loose = 1) {
  const rng = new Rng(seed);
  const t = new Tuft();
  for (let i = 0; i < n; i++) {
    const a = i * 2.4;
    const r = spread * Math.sqrt(i / n);
    const at = v3(Math.cos(a) * r, -0.03, Math.sin(a) * r);
    const h = rng.range(low, high);
    const turn = rng.range(0, Math.PI);
    const lean = v3(Math.cos(a) * 0.12 * (r / spread) + rng.range(-0.06, 0.06), 1, Math.sin(a) * 0.12 * (r / spread) + rng.range(-0.06, 0.06));
    for (const q of [0, Math.PI / 2]) t.add(cell, at, lean, v3(Math.cos(turn + q), 0, Math.sin(turn + q)), h, h * wide, { rows: 2, open: [0.35, 1], loose, round: v3(at.x, at.y - h * 0.4, at.z) });
  }
  return t.build();
}
/** A family of red caps with pale gills, each on a ringed stalk. */
function shrooms() {
  const b = new Builder();
  const cap = [[0, 1], [0.32, 0.94], [0.66, 0.7], [0.92, 0.3], [1, 0.02], [0.96, -0.06], [0.86, -0.02]].map(([r, y]) => new THREE.Vector2(r, y));
  const gill = [[0.88, -0.02], [0.5, 0.06], [0.16, -0.02]].map(([r, y]) => new THREE.Vector2(r, y));
  const stalk = [[0.36, 0], [0.24, 0.12], [0.18, 0.5], [0.17, 0.78], [0.26, 0.76], [0.16, 0.82], [0.17, 1.04]].map(([r, y]) => new THREE.Vector2(r, y));
  for (let i = 0; i < 7; i++) {
    const h = 0.1 + ((i * 5) % 7) * 0.035;
    const a = i * 2.4;
    const [x, z] = [Math.cos(a) * 0.075 * i, Math.sin(a) * 0.075 * i];
    const r = 0.045 + h * 0.36;
    const tip: [number, number, number] = [Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16];
    b.add(new THREE.LatheGeometry(stalk, 9), { c: '#cbbf9f', c2: '#efe6cf', p: [x, -0.01, z], s: [h * 0.3, h, h * 0.3], r: tip });
    b.add(new THREE.LatheGeometry(cap, 14), { c: '#8c2a20', c2: '#d2603c', p: [x - Math.sin(tip[2]) * h, h * 0.94, z + Math.sin(tip[0]) * h], s: [r, r * 0.62, r], r: tip });
    b.add(new THREE.LatheGeometry(gill, 14), { c: '#c9b690', c2: '#e9dcba', p: [x - Math.sin(tip[2]) * h, h * 0.94, z + Math.sin(tip[0]) * h], s: [r, r * 0.62, r], r: tip });
    for (let k = 0; k < 6; k++) b.ball(0.12 * r, 0, { c: '#f4e8cf', p: [x - Math.sin(tip[2]) * h + Math.cos(k * 1.9 + i) * r * (0.3 + (k % 3) * 0.2), h * 0.94 + r * (0.6 - (k % 3) * 0.13), z + Math.sin(tip[0]) * h + Math.sin(k * 1.9 + i) * r * (0.3 + (k % 3) * 0.2)], s: [1, 0.5, 1] });
  }
  return b.build();
}

/** Every kind of undergrowth in all its shapes. Without the scans plain boulders stand in for them. */
export function thicket(wild: Shapes | null): Record<Scrub, Under[]> {
  const leafy = groveMat({ a: '#e6f2cf', b: '#fff6cc', bark: '#8a7660', thin: '#cfe67e' }, 'herbs');
  const petals = groveMat({ a: '#ffffff', b: '#fff8ea', bark: '#8a7660', thin: '#d8c890' }, 'herbs');
  const rock = scanMat('wild', { land: true, cap: 0.75, grain: ['cliff', 1.8] });
  const wood = scanMat('wild', { cap: 0.6, grain: ['bark', 0.9] });
  const plain: Under = { near: new Builder().add(boulder(2, 4), { c: '#7c7c76', c2: '#b4b3a8', kind: 6, s: 0.4 }).build(), mat: propMat };
  const heap = (list: [string, number, number, number, number][]): Under => ({ near: pile(wild!, list), far: pile(wild!, list, true), mat: rock, shadow: true });
  const lone = (name: string, k: number): Under => ({ near: pile(wild!, [[name, 0, 0, 0, k]]), far: pile(wild!, [[name, 0, 0, 0, k]], true), mat: wood, shadow: true });
  return {
    fern: [{ near: fern(3, 15, 1.15), mat: leafy }, { near: fern(8, 11, 0.85), mat: leafy }, { near: stems('rosette', 4, 4, 0.35, 0.42, 0.6, 1.2, 0.5), mat: leafy }],
    bush: [
      { near: shrub('shrub', 5, 30, 0.95, 1.05), mat: leafy, shadow: true },
      { near: shrub('shrub', 6, 22, 0.7, 0.72), mat: leafy, shadow: true },
      { near: shrub('azalea', 7, 26, 0.85, 0.85), mat: petals, shadow: true },
    ],
    stones: wild
      ? [
          heap([['moss1', 0, 0, 0.4, 0.34], ['pebble2', 0.75, 0.42, 1.9, 0.3], ['pebble5', -0.62, 0.55, 3, 0.2], ['pebble1', 0.36, -0.7, 5, 0.16]]),
          heap([['moss4', 0, 0, 2.2, 0.42], ['moss3', 0.85, -0.3, 0.7, 0.24], ['pebble3', -0.7, 0.35, 4, 0.22], ['pebble6', 0.3, 0.72, 1.1, 0.16]]),
          heap([['pebble4', 0, 0, 0.9, 0.3], ['pebble2', 0.5, 0.3, 2.9, 0.2], ['pebble6', -0.42, -0.24, 5, 0.18]]),
          heap([['moss6', 0, 0, 1.3, 0.55], ['moss2', -0.95, 0.5, 3.6, 0.27], ['pebble1', 0.95, 0.4, 0.4, 0.24]]),
        ]
      : [plain],
    shroom: [{ near: shrooms(), mat: propMat }],
    reed: [{ near: stems('reeds', 11, 6, 0.5, 1.3, 1.9, 0.95), mat: leafy }, { near: stems('plume', 12, 5, 0.42, 1.3, 1.8, 0.95), mat: leafy }],
    log: wild ? [lone('trunk1', 0.85), lone('trunk2', 0.9), lone('stump1', 0.75), lone('stump2', 0.8), lone('roots', 0.62)] : [plain],
    bloom: [{ near: stems('spires', 21, 7, 0.55, 0.65, 0.95), mat: petals }, { near: stems('iris', 22, 7, 0.5, 0.55, 0.8), mat: petals }, { near: stems('cosmos', 23, 7, 0.6, 0.6, 0.85), mat: petals }],
    lily: [{ near: stems('lilies', 31, 3, 0.3, 0.55, 0.78, 1, 0.7), mat: petals }],
  };
}
/** How many of each shape are drawn at once; the lilies stand in drifts. */
export const CAP: Record<Scrub, number> = { fern: 420, bush: 320, stones: 260, shroom: 260, reed: 320, log: 120, bloom: 260, lily: 1100 };
