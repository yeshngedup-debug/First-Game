import * as THREE from 'three';
import { clamp, hash2, Rng, smooth, TAU } from '../core/math';
import { BOSSES, GUARDIANS } from '../data/content';
import { courtAt } from './heightfield';
import { LIGHTS, type Lamp, type Platform, type Solid } from './architecture';
import { bench, BENCHES, BONES, bow, DRUM, HALF, ISLES, offSlope, PILLAR, poolsWide, SLOPE, FIRST_SHRINES, TOMB, TOWN, WATERS } from './layout';
import { Builder, cragMat, GLSL_FOG, hdr, propMat, treeMat, U } from './materials';
import type { Kit, Model, Notes, Piece } from './models';
import type { World } from './world';

/** Finds what stands near a spot without looking at everything in the world. */
export class Cells<T extends { x: number; z: number; hw: number; hd: number }> {
  private map = new Map<number, T[]>();
  private readonly size = 24;
  /** `slack` is how near a visitor may come before he must be told. */
  constructor(private slack: number) {}
  private key = (i: number, j: number) => i * 4096 + j;
  private cell = (v: number) => Math.floor((v + HALF * 2) / this.size);
  add(q: T) {
    const r = (q.hd ? Math.hypot(q.hw, q.hd) : q.hw) + this.slack;
    for (let i = this.cell(q.x - r); i <= this.cell(q.x + r); i++)
      for (let j = this.cell(q.z - r); j <= this.cell(q.z + r); j++) {
        const k = this.key(i, j);
        const list = this.map.get(k);
        if (list) list.push(q);
        else this.map.set(k, [q]);
      }
  }
  at(x: number, z: number): readonly T[] {
    return this.map.get(this.key(this.cell(x), this.cell(z))) ?? NONE;
  }
  within(x: number, z: number, r: number) {
    const out = new Set<T>();
    for (let i = this.cell(x - r); i <= this.cell(x + r); i++) for (let j = this.cell(z - r); j <= this.cell(z + r); j++) for (const q of this.map.get(this.key(i, j)) ?? NONE) out.add(q);
    return out;
  }
}
const NONE: never[] = [];

/** Notes of a model, turned into walls, floors and lights where it stands. */
export function settle(n: Notes, x: number, y: number, z: number, turn: number, k = 1) {
  const c = Math.cos(turn) * k;
  const s = Math.sin(turn) * k;
  const at = (lx: number, lz: number) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c });
  const solids: Solid[] = (n.solids ?? []).map(([lx, lz, hw, hd, rot, low, top]) => ({ ...at(lx, lz), hw: hw * k, hd: hd * k, rot: rot + turn, y0: y + low * k - (low <= 0 ? 1 : 0), y1: y + top * k, free: low !== 0 }));
  const plats: Platform[] = (n.plats ?? []).map(([lx, lz, hw, hd, rot, h, rise, rx, rz]) => ({ ...at(lx, lz), hw: hw * k, hd: hd * k, rot: rot + turn, y: y + h * k, ...(rise !== undefined && { rise: rise * k }), ...(rx !== undefined && { rx: rx * k, rz: rz * k }) }));
  const lamps: Lamp[] = (n.lamps ?? []).map(([lx, h, lz, r, col]) => ({ ...at(lx, lz), y: y + h * k, r: r * Math.max(1, k * 0.8), c: LIGHTS[col] ?? LIGHTS.warm }));
  return { solids, plats, lamps };
}

const V = new THREE.Vector3();
const F = new THREE.Vector3();
/** Many copies of one shape: finely drawn near by, lightly further off, and not at all behind the viewer or beyond `reach`. */
export class Crowd {
  private at: Float32Array;
  private near: THREE.InstancedMesh;
  private far: THREE.InstancedMesh | null = null;
  private lit: THREE.InstancedMesh | null = null;
  private last = new THREE.Vector4(1e9, 0, 0, 9);
  private size: number;
  constructor(world: World, piece: Pick<Piece, 'geo' | 'far' | 'lit'>, mat: THREE.Material, private mats: THREE.Matrix4[], private reach: number, private o: { near?: number; shadow?: boolean; colors?: THREE.Color[]; /** What casts the shadow, for shapes with leaves cut out of a picture. */ depth?: THREE.Material } = {}) {
    this.at = new Float32Array(mats.length * 4);
    mats.forEach((m, i) => {
      V.setFromMatrixPosition(m);
      this.at.set([V.x, V.y, V.z, m.getMaxScaleOnAxis()], i * 4);
    });
    const make = (geo: THREE.BufferGeometry, skin: THREE.Material, shadow: boolean) => {
      const m = new THREE.InstancedMesh(geo, skin, mats.length);
      m.frustumCulled = false;
      m.castShadow = shadow;
      m.receiveShadow = true;
      m.count = 0;
      if (o.depth) m.customDepthMaterial = o.depth;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (o.colors) m.setColorAt(0, o.colors[0]);
      world.group.add(m);
      return m;
    };
    this.near = make(piece.geo, mat, o.shadow ?? true);
    if (piece.far) this.far = make(piece.far, mat, false);
    if (piece.lit) this.lit = make(piece.lit, world.propMat, false);
    piece.geo.computeBoundingSphere();
    this.size = piece.geo.boundingSphere!.radius;
  }
  /** One of the copies has moved. */
  stale() {
    this.last.x = 1e9;
  }
  update(cam: THREE.PerspectiveCamera, fine: number) {
    cam.getWorldDirection(F);
    const yaw = Math.atan2(F.x, F.z);
    const p = cam.position;
    const l = this.last;
    if ((p.x - l.x) ** 2 + (p.y - l.y) ** 2 + (p.z - l.z) ** 2 < 16 && Math.abs(Math.sin((yaw - l.w) / 2)) < 0.05) return;
    l.set(p.x, p.y, p.z, yaw);
    const wide = Math.cos(Math.min(Math.PI, Math.atan(Math.tan((cam.fov * Math.PI) / 360) * Math.max(cam.aspect, 1)) + 0.45));
    const reach = this.o.near ?? fine;
    let n = 0;
    let f = 0;
    let t = 0;
    for (let i = 0; i < this.mats.length; i++) {
      const o = i * 4;
      V.set(this.at[o] - p.x, this.at[o + 1] - p.y, this.at[o + 2] - p.z);
      const r = this.size * this.at[o + 3];
      const d = V.length() - r;
      if (d > this.reach || (d > 12 && V.dot(F) / (d + r) < wide)) continue;
      const m = this.far && d > reach ? this.far : this.near;
      const k = m === this.near ? n++ : f++;
      m.setMatrixAt(k, this.mats[i]);
      if (this.o.colors) m.setColorAt(k, this.o.colors[i]);
      if (this.lit) this.lit.setMatrixAt(t++, this.mats[i]);
    }
    for (const [m, c] of [[this.near, n], [this.far, f], [this.lit, t]] as const) {
      if (!m) continue;
      m.count = c;
      m.visible = c > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
/** A matrix from a place, a turn, a size and a lean. */
export const seat = (x: number, y: number, z: number, turn: number, k: number | THREE.Vector3 = 1, tiltX = 0, tiltZ = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(tiltX, turn, tiltZ, 'YXZ')), typeof k === 'number' ? new THREE.Vector3(k, k, k) : k);
/** The turn that makes the front of a model at (x, z) look at a point. */
const facing = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);

/** Where the suns roost in the great mulberry, in tenths of a metre: printed by art/tree.py. */
const SUNS: [number, number, number][] = [
  [3.93, 3.3, -1.65], [-3.19, 5.6, -0.28], [1.86, 3.84, 3.59], [-0.04, 6.04, -2.99], [-3.25, 4.28, 2.04],
  [2.75, 6.48, -0.31], [-2.16, 4.72, -2.9], [0.55, 6.92, 2.5], [2.56, 5.16, -2.25], [0, 12.6, 0],
];
export const SUN_TREE = { ...WATERS.find((q) => q.id === 'sun')!, size: 10 };
/** Bronze masts in the marsh. The storm strikes one or another of them. */
export const MASTS: [number, number][] = [[775, -936], [842, -930], [838, -872], [745, -905], [880, -962], [716, -852], [905, -905], [780, -1010], [690, -930], [860, -1035], [950, -960]];
/** Things that can be used, for the systems that give them their meaning. */
export const SPOTS = {
  market: { x: TOWN.x + 36, z: TOWN.z + 2 },
  soup: { x: -586, z: 1098 },
  lifestone: { x: -536, z: 1094 },
  drum: { x: DRUM.x, z: DRUM.z },
  tomb: { x: TOMB.x, z: TOMB.z },
  /** Before the throne of the Dragon King. */
  tide: { x: courtAt(0, -28.6)[0], z: courtAt(0, -28.6)[1] },
};
/** The Jade Pools, each with its middle, its water level and its size. Filled once they are laid. */
export const POOLS: { x: number; y: number; z: number; r: number }[] = [];

/** Homes and shops of the harbour town: [kind, x, z, turn]. */
const HALF_PI = Math.PI / 2;
const STILTS: [number, number, number][] = [[229, 1060, HALF_PI], [229, 1077, HALF_PI], [229, 1146, HALF_PI], [229, 1163, HALF_PI], [175.5, 1068, HALF_PI], [175.5, 1085, HALF_PI], [175.5, 1140, HALF_PI], [175.5, 1157, HALF_PI]];
export const TOWN_HOMES: [string, number, number, number][] = [
  ['manor', 284, 1121, -HALF_PI], ['cottage', 279, 1093, -1.95], ['farmhouse', 274, 1152, -1.1], ['cottage', 258, 1165, -0.35], ['farmhouse', 264, 1064, -1.75],
  ['farmhouse', 152, 1086, HALF_PI], ['cottage', 150, 1112 + 24, HALF_PI], ['cottage', 162, 1166, 1.25],
];
/** The people of the hidden valley live in plain houses among their fields. */
export const VALLEY_HOMES: [string, number, number, number][] = [['farmhouse', -826, -936, -0.5], ['cottage', -806, -918, -1.1], ['cottage', -858, -946, 0.2], ['farmhouse', -886, -930, 0.9], ['cottage', -800, -884, -1.7]];

/** Lays the new places out. Each takes the sets it needs, and is left out if its file could not be read. */
export class Places {
  crowds: Crowd[] = [];
  private suns: THREE.InstancedMesh | null = null;
  private halos: THREE.InstancedMesh | null = null;
  private shards = new THREE.Group();
  constructor(private w: World) {}
  private g = (x: number, z: number) => this.w.hf.at(x, z);
  private stand(kit: Kit, name: string, x: number, z: number, turn = 0, o: Parameters<World['stand']>[6] & { y?: number; up?: number } = {}) {
    return this.w.stand(kit, name, x, (o.y ?? this.g(x, z)) + (o.up ?? 0), z, turn, o);
  }
  private crowd(kit: Kit, name: string, mats: THREE.Matrix4[], reach: number, o?: ConstructorParameters<typeof Crowd>[5]) {
    const p = kit.pieces.get(name);
    if (p && mats.length) this.crowds.push(new Crowd(this.w, p, kit.mat, mats, reach, o));
  }

  /** Where the four guardians of the world are met: open ground, four pillars that dragons climb, and lamps that nobody has ever been seen to light. */
  lairs(k: Kit) {
    for (const b of BOSSES) {
      if (!GUARDIANS.some((q) => q.id === b.id)) continue;
      const put = (name: string, a: number, r: number, far: number, spread: number) => {
        // Not to the inch: on uneven ground each looks about for the most level spot.
        let best = { rough: 1e9, x: 0, y: 0, z: 0 };
        for (let i = 0; i < 45 && best.rough > 0.35; i++) {
          const [da, dr] = [[0, 0.13, -0.13, 0.26, -0.26, 0.4, -0.4, 0.52, -0.52][i % 9], [0, 1.5, -1.5, 3, -3][Math.floor(i / 9)]];
          const [x, z] = [b.x + Math.sin(a + da) * (r + dr), b.z + Math.cos(a + da) * (r + dr)];
          const hs = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => this.g(x + Math.cos(i * 0.785) * spread, z + Math.sin(i * 0.785) * spread));
          const y = Math.min(...hs), rough = Math.max(...hs) - y;
          if (rough < best.rough - 0.05) best = { rough, x, y, z };
        }
        this.stand(k, name, best.x, best.z, a + Math.PI, { y: best.y, far });
      };
      for (let i = 0; i < 4; i++) put('dragonpillar', (i + 0.5) * Math.PI / 2, 21, 1500, 2);
      for (let i = 0; i < 8; i++) put('stonelamp', (i + 0.5) * Math.PI / 4 + (i % 2 ? 0.16 : -0.16), 17.5, 360, 0.6);
    }
  }

  /** Cloudharbour: a canal town whose ships sail the sky. */
  town(h: Kit, homes: Record<string, Model | null>) {
    const y = TOWN.h;
    for (const [x, z, r] of STILTS) this.stand(h, 'stilthouse', x, z, r, { y, far: 560 });
    this.stand(h, 'windbridge', 206, 1111, 0, { y: y - 1.95, far: 700, afloat: true });
    for (const [kind, x, z, r] of TOWN_HOMES) this.w.home(kind, homes[kind], x, y, z, r);
    for (const [x, z, r] of [[240, 1094, 0], [236, 1140, 1], [172, 1100, 3], [175, 1116.5, 1], [240.5, 1163, 2], [178, 1172, 0]]) this.stand(h, 'streetlamp', x, z, r, { y, far: 420 });
    // Two piers run out over the clouds from the harbour wall.
    for (const [x, z0, n] of [[250, 1171.5, 4], [172, 1175.5, 3]]) for (let i = 0; i < n; i++) this.stand(h, 'quay', x, z0 + 6 + i * 12, 0, { y: y + 0.05, far: 520, afloat: true });
  }
  /** One ship lies at the pier and one off the harbour. The others are always under way. */
  fleet(s: Kit) {
    const y = TOWN.h - 2.45;
    this.stand(s, 'skyship', 259.4, 1203, 0, { y, far: 1500, afloat: true });
    this.stand(s, 'skyship', 146, 1262, 2.5, { y: y - 7, far: 1500, notes: false });
    // A gangplank from the pier up to the rail.
    const plank = new THREE.Mesh(new Builder().box(4.6, 0.1, 1.3, { c: '#8a6a4c', kind: 9.5, grain: 0 }).build(), propMat);
    plank.position.set(254, TOWN.h + 0.82, 1203);
    plank.rotation.z = 0.36;
    plank.castShadow = plank.receiveShadow = true;
    this.w.group.add(plank);
    this.w.mark(plank, 300);
    this.w.heed({ solids: [], lamps: [], plats: Array.from({ length: 7 }, (_, i) => ({ x: 252.2 + i * 0.6, z: 1203, hw: 0.36, hd: 0.7, rot: 0, y: TOWN.h + 0.2 + i * 0.225 })) });
    this.w.life.sail(s);
  }

  /** The Jade Pools: rows of limestone basins, brim full, each spilling into the next. */
  pools(k: Kit) {
    const rng = new Rng(88);
    const mats: THREE.Matrix4[][] = [[], []];
    const water: THREE.Matrix4[] = [];
    const tint: THREE.Color[] = [];
    const spill: THREE.Matrix4[] = [];
    const [dx, dz] = SLOPE.dir;
    // From milky turquoise near the spring to amber and leaf green where the water has slowed.
    const hues = ['#58c9c6', '#7fd9cf', '#3fa9b8', '#9fe0c0', '#e2b85a', '#8fcf8f', '#54b6d0'];
    BENCHES.forEach((b, i) => {
      // Broad benches hold broad pools.
      const size = b.deep / 8.6;
      const w = poolsWide(b.at) - 3;
      let s = -w + rng.range(0, 4);
      while (s < w) {
        const r = size * rng.range(0.72, 1.12);
        s += 5.2 * r;
        const c = s;
        s += 5.2 * r;
        const p = b.at + b.deep * 0.36 - bow(c) + rng.range(-0.6, 0.6);
        if (p < -SLOPE.half - 4 || p > SLOPE.half + 6) continue;
        const [x, z] = offSlope(p, c);
        const y = bench(p, c) + 0.95 * r + rng.range(-0.15, 0.35);
        const v = rng.chance(0.5) ? 1 : 0;
        // Each looks straight down the fall of the hill.
        const lean = bow(c + 0.5) - bow(c - 0.5);
        const [fx, fz] = [dx - dz * lean, dz + dx * lean];
        const a = Math.atan2(fx, fz) + rng.range(-0.25, 0.25);
        const drop = b.y - (BENCHES[i + 1]?.y ?? SLOPE.foot);
        if (rng.chance(0.42)) spill.push(seat(x + Math.sin(a) * 6.05 * r, y - 0.05, z + Math.cos(a) * 6.05 * r, a, new THREE.Vector3(rng.range(1, 2.6) * r, drop + 0.8, 1), 0.16));
        mats[v].push(seat(x, y, z, a, new THREE.Vector3(r, r * 0.95, r)));
        water.push(seat(x, y - 0.13, z, a, new THREE.Vector3(6.5 * r, 1, 6.5 * r * (v ? 0.95 : 0.83))));
        tint.push(new THREE.Color(hues[Math.min(hues.length - 1, Math.floor((i / BENCHES.length) * 3 + rng.range(0, 4)))]).convertLinearToSRGB());
        POOLS.push({ x, y: y - 0.13, z, r: 6.1 * r });
        this.w.heed({ solids: [], lamps: [], plats: [{ x, z, hw: 6.9 * r, hd: 0, rot: 0, y: y - 0.42 }] });
      }
    });
    this.crowd(k, 'basin1', mats[0], 620, { near: 46 });
    this.crowd(k, 'basin2', mats[1], 620, { near: 46 });
    const disc = new THREE.CircleGeometry(1, 28).rotateX(-HALF_PI);
    this.crowds.push(new Crowd(this.w, { geo: disc }, poolMat, water, 620, { colors: tint, shadow: false }));
    // Films of water run down the drapery from one to the next.
    const film = new THREE.PlaneGeometry(1, 1, 1, 5).translate(0, -0.5, 0);
    this.crowds.push(new Crowd(this.w, { geo: film }, fallMat, spill, 420, { shadow: false }));
  }

  /** Ten thousand swords, or as many as can be drawn: thick in the hollow, straying out over the moor. */
  tomb(k: Kit) {
    const rng = new Rng(7001);
    const mats: Record<string, THREE.Matrix4[]> = {};
    const { hf } = this.w;
    const plant = (x: number, z: number, big = 1) => {
      if (hf.vergeAt(x, z) < 0.8 || FIRST_SHRINES.some((q) => Math.hypot(q.x - x, q.z - z) < 4) || Math.hypot(x - TOMB.x, z - TOMB.z) < 5) return;
      if (hf.slopeAt(x, z).ny < 0.8) return;
      const kind = `sword${rng.chance(0.03) ? 7 : 1 + Math.floor(rng.next() * 5.999)}`;
      (mats[kind] ??= []).push(seat(x, hf.at(x, z), z, rng.range(0, TAU), big * rng.range(0.85, 1.5), rng.range(-0.28, 0.28), rng.range(-0.28, 0.28)));
    };
    for (let i = 0; i < 620; i++) {
      const a = i * 2.39996;
      const r = 6 + 61 * Math.sqrt(i / 620);
      plant(TOMB.x + Math.cos(a) * r + rng.range(-1.6, 1.6), TOMB.z + Math.sin(a) * r + rng.range(-1.6, 1.6), rng.chance(0.08) ? 1.7 : 1);
    }
    for (let i = 0; i < 130; i++) {
      const t = rng.next();
      plant(-960 - t * 126 + rng.range(-4, 4), 430.7 + t * 49 + rng.range(-7.5, 7.5));
    }
    for (let i = 0; i < 240; i++) {
      const a = rng.range(0, TAU);
      const r = rng.range(84, 190);
      plant(TOMB.x + Math.cos(a) * r, TOMB.z + Math.sin(a) * r, 1.15);
    }
    for (const [name, m] of Object.entries(mats)) this.crowd(k, name, m, 210, { near: 26 });
    // The swords of giants stand in a ring round the rest.
    const giants: [string, number, number][] = [['sword1', 9, 0.1], ['sword2', 8, -0.16], ['sword5', 5.4, 0.12], ['sword4', 9, -0.1], ['sword3', 11, 0.18], ['sword6', 6.4, -0.12], ['sword1', 8, 0.15], ['sword2', 7, 0.08]];
    giants.forEach(([name, size, lean], i) => {
      const a = (i / giants.length) * TAU + 0.95;
      const [x, z] = [TOMB.x + Math.cos(a) * 54, TOMB.z + Math.sin(a) * 54];
      this.stand(k, name, x, z, -a + (i % 2 ? 0.6 : -0.4), { scale: size, tilt: lean, far: 760 });
      this.w.heed(settle({ solids: [[0, 0, 0.32, 0, 0, 0, 3]] }, x, this.g(x, z), z, 0, size));
    });
    // The one everybody comes for.
    this.stand(k, 'sword7', TOMB.x, TOMB.z, 0.4, { scale: 3.4, tilt: 0.06, far: 420, up: 0.4 });
    this.w.heed(settle({ solids: [[0, 0, 0.5, 0, 0, 0, 6]], lamps: [[0, 3, 0, 15, 'cold']] }, TOMB.x, TOMB.h, TOMB.z, 0));
  }
  /** The sword that split the Thousand Pillar Vale. */
  titan(k: Kit) {
    this.stand(k, 'titan', -606, -339, 0.5, { tilt: 0.13, far: 2200, up: -1 });
  }

  /** Yellow Springs: three bridges, the stone of three lives, and a pavilion where the soup is served. */
  springs(b: Kit, pavilion: Kit | null) {
    this.stand(b, 'bridge', -560, 1056, 0, { y: 40.7, far: 700, afloat: true });
    const s = SPOTS.lifestone;
    this.stand(b, 'lifestone', s.x, s.z, facing(s.x, s.z, -560, 1084), { far: 420 });
    const q = SPOTS.soup;
    if (pavilion) this.stand(pavilion, 'pavilion', q.x, q.z, facing(q.x, q.z, -560, 1084), { far: 520, up: -0.1 });
    const mats: THREE.Matrix4[] = [];
    const p = b.pieces.get('soullamp');
    for (const [x, z] of [[-552, 1026], [-568, 1026], [-552, 1088], [-568, 1088], [-600, 1036], [-520, 1028], [-618, 1070], [-506, 1062], [-650, 1072], [-548, 1112], [-600, 1118], [-470, 1052], [-690, 1062], [-572, 1140]]) {
      const y = this.g(x, z);
      mats.push(seat(x, y, z, x));
      if (p) this.w.heed(settle(p.notes, x, y, z, x));
    }
    this.crowd(b, 'soullamp', mats, 460, { near: 40 });
  }

  /** The thunder god's marsh: his drum, and masts to draw the lightning. */
  marsh(k: Kit) {
    this.stand(k, 'drum', DRUM.x, DRUM.z, facing(DRUM.x, DRUM.z, 760, -850), { far: 760, up: 0.1 });
    for (const [x, z] of MASTS) this.stand(k, 'mast', x, z, x, { y: Math.max(this.g(x, z), 39.2), far: 760, afloat: this.g(x, z) < 39.2 });
  }
  /** A dragon came down in the desert and never rose again. */
  dragonfall(k: Kit, pavilion: Kit | null) {
    this.stand(k, 'dragon', BONES.x, BONES.z, 0.12, { y: BONES.h, up: -0.2, far: 1100 });
    if (pavilion) this.stand(pavilion, 'pavilion', 1080, 728, facing(1080, 728, 1100, 744), { far: 620, up: -0.1 });
  }

  /** Fusang, the mulberry of the ten suns, a hundred and twenty metres tall. */
  sunTree(m: Model) {
    const { x, z, size: k } = SUN_TREE;
    const y = this.g(x, z) + 0.5;
    const tree = new THREE.Mesh(m.geo, treeMat(m.mat.map, { shade: '#c08a48', limber: 0.004, grand: true }));
    tree.name = 'suntree';
    tree.position.set(x, y, z);
    tree.scale.setScalar(k);
    tree.castShadow = tree.receiveShadow = true;
    this.w.group.add(tree);
    this.w.mark(tree, 4000);
    this.w.heed(settle({ solids: [[0, 0, 0.98, 0, 0, -0.5, 1.2], [0, 0, 0.92, 0, 0, 1.2, 4.6]] }, x, y, z, 0, k));
    // Broad places in the crown, for whoever can fly to them.
    const nests = [[3.9, 5.05, -1.95], [-3.4, 5.85, 2.3], [2.05, 5.3, 3.95], [-2.35, 6.2, -3.05]];
    this.w.heed({ solids: [], plats: nests.map(([a, h, b]) => ({ x: x + a * k, z: z + b * k, hw: 8, hd: 0, rot: 0, y: y + h * k + 3.2 })), lamps: SUNS.map(([a, h, b]) => ({ x: x + a * k, y: y + h * k, z: z + b * k, r: 46, c: LIGHTS.sun })) });
    this.suns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(3.3, 3), sunMat, SUNS.length);
    this.halos = new THREE.InstancedMesh(new THREE.PlaneGeometry(34, 34), haloMat, SUNS.length);
    this.halos.renderOrder = 4;
    for (const s of [this.suns, this.halos]) {
      s.frustumCulled = false;
      SUNS.forEach(([a, h, b], i) => s.setMatrixAt(i, M.makeTranslation(x + a * k, y + h * k, z + b * k)));
      this.w.group.add(s);
    }
  }

  /** One of the pillars that held up the sky, the dragon that guarded it, and what hangs where the rest used to be. */
  heaven(k: Kit) {
    const mat = cragMat({ c: '#7d8c9f', top: '#eef4f9', cut: '#cdd0ca', moss: 0, grand: true });
    this.stand(k, 'pillar', PILLAR.x, PILLAR.z, 0.6, { y: PILLAR.h, far: 4000, mat, fine: 420 });
    this.stand(k, 'coil', PILLAR.x, PILLAR.z, 0.6, { y: PILLAR.h, far: 4000, fine: 420, mat: cragMat({ c: '#d8dbd2', top: '#f3f7fa', cut: '#d9dcd3', moss: 0, cap: 0.5, grand: true }) });
    this.shards.position.set(PILLAR.x, PILLAR.h, PILLAR.z);
    const rng = new Rng(12);
    for (let i = 0; i < 17; i++) {
      const p = k.pieces.get(i % 2 ? 'shard1' : 'shard2');
      if (!p) continue;
      const a = i * 2.39996;
      const m = new THREE.Mesh(p.far && i > 8 ? p.far : p.geo, mat);
      const r = 8 + i * 1.7;
      m.position.set(Math.cos(a) * r, 142 + i * 4.6 + rng.range(-4, 4), Math.sin(a) * r);
      m.rotation.set(rng.range(-0.6, 0.6), rng.range(0, 6), rng.range(-0.6, 0.6));
      m.scale.setScalar(rng.range(2.6, 8.4) * (1 - i * 0.022));
      this.shards.add(m);
    }
    this.w.group.add(this.shards);
  }
  /** The way into the valley nobody finds twice. */
  hiddenGate(k: Kit) {
    const [x, z] = [-721, -767];
    this.stand(k, 'arch', x, z, Math.atan2(-42, -38), { y: this.g(x, z), up: -0.4, far: 520, mat: cragMat({ c: '#8b9180', top: '#86a856' }) });
  }
  /** The palace of the immortals, on an isle far out over the eastern clouds. */
  penglai(k: Kit) {
    const q = ISLES[9];
    this.stand(k, 'palace', q.x + 4, q.z - 14, 0.35, { y: q.top + 0.7, far: 1700 });
  }

  update(dt: number, cam: THREE.PerspectiveCamera, fine: number, hour: number) {
    for (const c of this.crowds) c.update(cam, fine);
    const t = U.uTime.value;
    if (this.suns && this.halos) {
      // By day one of the ten is away, crossing the sky; the rest doze.
      const day = 1 - U.uNight.value;
      const out = Math.floor(hour * 60) % SUNS.length;
      const away = Math.hypot(cam.position.x - SUN_TREE.x, cam.position.z - SUN_TREE.z);
      this.halos.visible = this.suns.visible = away < 2600;
      if (this.suns.visible) {
        const { x, z, size: k } = SUN_TREE;
        const y = this.g(x, z) + 0.5;
        SUNS.forEach(([a, h, b], i) => {
          const s = (i === out ? 1 - day : 1) * (1 + 0.05 * Math.sin(t * 1.3 + i * 2));
          V.set(x + a * k, y + h * k + Math.sin(t * 0.6 + i) * 0.5, z + b * k);
          this.suns!.setMatrixAt(i, M.makeScale(s, s, s).setPosition(V));
          M.compose(V, cam.quaternion, F.setScalar(s * (0.55 + 0.6 * U.uNight.value)));
          this.halos!.setMatrixAt(i, M);
        });
        this.suns.instanceMatrix.needsUpdate = this.halos.instanceMatrix.needsUpdate = true;
      }
    }
    this.shards.rotation.y = t * 0.012;
    this.shards.visible = Math.hypot(cam.position.x - PILLAR.x, cam.position.z - PILLAR.z) < 2800;
    this.shards.children.forEach((m, i) => {
      m.rotation.y += dt * (0.03 + 0.01 * (i % 4));
      m.position.y += Math.sin(t * 0.35 + i * 1.7) * dt * 0.35;
    });
  }
}
/** How strongly each land's own weather is felt at a spot, 0 to 1. */
export const within = (q: { x: number; z: number; r: number }, x: number, z: number) => smooth(q.r + 40, q.r - 70, Math.hypot(x - q.x, z - q.z));

const sunMat = new THREE.ShaderMaterial({
  uniforms: { uTime: U.uTime, uDetail: U.uDetail },
  vertexShader: 'varying vec3 vN,vP,vV; void main(){ mat4 m = modelMatrix*instanceMatrix; vec4 w = m*vec4(position,1.0); vN = normalize(mat3(m)*normal); vP = position; vV = normalize(cameraPosition-w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }',
  fragmentShader: hdr(`uniform float uTime; uniform sampler2D uDetail; varying vec3 vN,vP,vV; void main(){
    float f = max(dot(normalize(vN),normalize(vV)),0.0);
    float b = texture2D(uDetail, vP.xy*0.09+uTime*0.012).g*0.6 + texture2D(uDetail, vP.zy*0.21-uTime*0.02).r*0.4;
    // The crow that carries it shows as a shadow, wings half open.
    vec2 q = vP.xy*vec2(1.0,1.1)/3.3; q.x = abs(q.x);
    float wing = smoothstep(0.07,0.0,abs(q.y-0.12-0.5*q.x+0.75*q.x*q.x)-0.16*(1.0-q.x*1.35))*step(q.x,0.72);
    float body = smoothstep(0.06,0.0,length(q*vec2(1.7,0.72))-0.22);
    float legs = smoothstep(0.03,0.0,abs(q.x-0.1*step(0.04,q.x))-0.018)*step(-0.62,q.y)*step(q.y,-0.2);
    float crow = clamp(max(max(wing,body),legs),0.0,1.0)*step(0.0,vP.z)*0.5;
    vec3 c = mix(vec3(1.0,0.42,0.08), vec3(1.0,0.9,0.52), smoothstep(0.25,0.75,b+f*0.35));
    gl_FragColor = vec4(mix(c*(0.85+0.5*f), vec3(0.5,0.13,0.03), crow), 1.0); }`, 3.2),
});
const haloMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: { uTime: U.uTime },
  vertexShader: 'varying vec2 vU; void main(){ vU = uv*2.0-1.0; gl_Position = projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.0); }',
  fragmentShader: hdr('uniform float uTime; varying vec2 vU; void main(){ float r = length(vU); float a = atan(vU.y,vU.x); float ray = 0.75+0.25*sin(a*9.0+uTime*0.3)*sin(a*5.0-uTime*0.2); float g = pow(max(0.0,1.0-r),2.6)*ray; gl_FragColor = vec4(vec3(1.0,0.62,0.2)*g*0.9, g*0.4); }', 2),
});
/** Falling water, thinning to mist at the foot. */
export const fallMat = new THREE.ShaderMaterial({
  uniforms: { uTime: U.uTime, uDetail: U.uDetail, uNight: U.uNight },
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  vertexShader: `varying vec2 vU; varying float vS; void main(){ vU=uv; vec3 p=position; vS=0.0;
    #ifdef USE_INSTANCING
      vS=instanceMatrix[3].x; vec4 w=instanceMatrix*vec4(p,1.0);
    #else
      p.x*=1.0+(1.0-uv.y)*1.4; vec4 w=vec4(p,1.0);
    #endif
    gl_Position=projectionMatrix*modelViewMatrix*w; }`,
  fragmentShader: hdr(`uniform sampler2D uDetail; uniform float uTime,uNight; varying vec2 vU; varying float vS; void main(){
    float n=texture2D(uDetail,vec2(vU.x*0.5+vS,vU.y*0.7+uTime*0.22)).r; float m=texture2D(uDetail,vec2(vU.x*0.9+0.4+vS,vU.y*1.6+uTime*0.36)).r;
    float e=smoothstep(0.0,0.25,vU.x)*smoothstep(1.0,0.75,vU.x);
    gl_FragColor=vec4(mix(vec3(0.72,0.88,0.92),vec3(1.0),m)*(1.0-uNight*0.6), e*pow(vU.y,0.8)*smoothstep(0.25,0.6,n)*0.85); }`),
});
/** The masters of the land keep the ground about them open: x, z and how wide. */
export const LAIR_CLEAR = BOSSES.map((b): [number, number, number] => [b.x, b.z, GUARDIANS.some((q) => q.id === b.id) ? 23.5 : 11]);

/** Water in the limestone basins: clear at the lip, coloured in the middle, always trembling a little from the spill above. */
const poolMat = new THREE.ShaderMaterial({
  uniforms: U as unknown as Record<string, THREE.IUniform>,
  transparent: true,
  vertexShader: 'varying vec3 vW,vC; varying vec2 vL; void main(){ vL = position.xz; vC = instanceColor; vec4 w = modelMatrix*instanceMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
  fragmentShader: `${GLSL_FOG}
    uniform sampler2D uDetail; uniform float uTime,uNight; varying vec3 vW,vC; varying vec2 vL;
    void main(){
      float r = length(vL);
      float a = texture2D(uDetail, vW.xz*0.09+uTime*vec2(0.012,0.02)).r, b = texture2D(uDetail, vW.xz*0.17-uTime*vec2(0.015,0.008)).r;
      vec3 n = normalize(vec3((a-0.5)*0.3,1.0,(b-0.5)*0.3));
      vec3 dir = vW-cameraPosition; vec3 v = normalize(-dir);
      float fr = 0.06+0.94*pow(1.0-max(dot(n,v),0.0),4.0);
      vec3 q = reflect(-v,n);
      float day = 1.0-uNight*0.72;
      vec3 deep = mix(vC*0.62, mix(vC,vec3(0.96,0.95,0.86),0.55), smoothstep(0.35,0.98,r))*day;
      // Light nets on the pale floor.
      deep += vec3(0.16)*smoothstep(0.62,0.8,a*0.55+b*0.6)*day*(1.0-r*0.5);
      vec3 c = mix(deep, mix(uHorizon,uZenith,smoothstep(0.0,0.55,q.y)), fr*0.8);
      c += uGlow*pow(max(dot(q,uSunDir),0.0),160.0)*1.3;
      gl_FragColor = vec4(applyFog(toLin(c),dir), mix(0.9,0.5,smoothstep(0.8,1.0,r)));
    }`,
});
export const poolAt = (x: number, y: number, z: number) => (Math.abs(x - SLOPE.x) < 130 && Math.abs(z - SLOPE.z) < 130 ? POOLS.find((q) => Math.hypot(q.x - x, q.z - z) < q.r && Math.abs(y - q.y) < 1.2) : undefined);
export const chance = (seed: number, n: number) => clamp(hash2(seed, n));
