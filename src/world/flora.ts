import * as THREE from 'three';
import { clamp, hash2, noise2, Rng, smooth, TAU } from '../core/math';
import { FarWoods } from './farwoods';
import { snowline, type Biome, type Heightfield } from './heightfield';
import { BONES, DRUM, HALF, ISLES, LAKE, onSlope, PADDIES, PADS, PILLAR, poolsWide, RIFT, SECT, FIRST_SHRINES, SIZE, SLOPE, TOMB, TOWN, VILLAGE, WATERS, type Isle, type Water } from './layout';
import { GROVE, groveDepth, groveMat } from './grove';
import { lushAt, overIsle, tarnAt, turfAt } from './isles';
import { blob, boulder, Builder, leafMat, propMat } from './materials';
import { Meadow } from './meadow';
import { scanMat, type Shapes } from './sheets';
import { CAP, SCRUB, thicket, type Scrub } from './thicket';

export type TreeKind = 'pine' | 'bamboo' | 'maple' | 'blossom' | 'snowpine' | 'ginkgo' | 'willow' | 'camphor';
type Kind = TreeKind | 'dead' | 'rock' | 'charred';
const KINDS: Kind[] = ['pine', 'bamboo', 'maple', 'blossom', 'snowpine', 'dead', 'rock', 'ginkgo', 'charred', 'willow', 'camphor'];
const SOLID: Record<Kind, number> = { pine: 0.5, bamboo: 0.7, maple: 0.5, blossom: 0.5, snowpine: 0.45, dead: 0.45, rock: 1.1, ginkgo: 0.45, charred: 0.45, willow: 0.5, camphor: 0.55 };
/** The shapes made for each kind by art/grove.py and art/scans.py; without them the game draws plainer ones itself. */
const FORMS: Partial<Record<Kind, string[]>> = { pine: ['pine', 'pine2'], bamboo: ['bamboo', 'bamboo2'], maple: ['maple', 'maple2'], blossom: ['blossom', 'blossom2'], snowpine: ['snowpine'], dead: ['withered'], ginkgo: ['ginkgo'], charred: ['withered'], willow: ['willow'], camphor: ['camphor', 'camphor2'], rock: ['crag1', 'crag2', 'crag3', 'crag4', 'crag5', 'crag6'] };
/** One shape of tree, drawn close by, at middling distance and far off. */
interface Stand {
  at: (THREE.InstancedMesh | null)[];
  n: number[];
}
/** Places people have cleared: no tree grows on them. */
const CLEAR = [VILLAGE, SECT, TOWN, { ...PILLAR, r: PILLAR.r + 8 }, { ...TOMB, r: TOMB.r + 14 }, { ...BONES, r: BONES.r - 6 }, DRUM];

function limb(b: Builder, pts: [number, number, number][], r0: number, r1: number, c: string, seg: number, sway = 0, kind = -1) {
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = new THREE.Vector3(...pts[i]);
    const d = new THREE.Vector3(...pts[i + 1]).sub(a);
    const len = d.length();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize()));
    const t0 = i / (pts.length - 1);
    const t1 = (i + 1) / (pts.length - 1);
    const mid = a.addScaledVector(d, 0.5);
    b.cyl(r0 + (r1 - r0) * t1, r0 + (r1 - r0) * t0, len * 1.06, seg, { c, kind: kind >= 0 ? kind : seg > 3 && r0 > 0.11 ? (c === '#2c2426' || c === '#4a3e3a' ? 14.5 : 14) : 0, p: [mid.x, mid.y, mid.z], r: [e.x, e.y, e.z], sway: (_x, y) => Math.max(0, y - 1) * sway }, true);
  }
}

/** Roots gripping the ground around a trunk. */
function roots(b: Builder, r: number, c: string, n = 5) {
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n + 0.4;
    const L = r * (2 + (i % 3) * 0.6);
    limb(b, [[Math.cos(a) * r * 0.45, 0.42, Math.sin(a) * r * 0.45], [Math.cos(a) * r * 1.3, 0.1, Math.sin(a) * r * 1.3], [Math.cos(a + 0.25) * (r + L), -0.75, Math.sin(a + 0.25) * (r + L)]], r * 0.5, r * 0.16, c, 4);
  }
}

function puff(n: number, seed: number, size: number, s: [number, number, number]) {
  const rng = new Rng(seed * 97 + n);
  const pos: number[] = [];
  const nor: number[] = [];
  // Corner coordinates, offset by 10 so the shader knows a spray of leaves from the core.
  const uv: number[] = [];
  const m = (s[0] + s[1] + s[2]) / 3;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const a = i * 2.39996 + seed;
    const r = Math.sqrt(1 - y * y);
    const d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const c = d.clone().multiply(new THREE.Vector3(...s)).multiplyScalar(rng.range(0.86, 1.1));
    const u = new THREE.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).cross(d).normalize();
    const v = d.clone().cross(u).addScaledVector(d, rng.range(-0.7, 0.7)).normalize();
    const q = size * m * rng.range(0.85, 1.4);
    const p = (e: number, f: number) => {
      uv.push(e + 10, f + (i % 7) * 4);
      pos.push(c.x + (u.x * e + v.x * f) * q, c.y + (u.y * e + v.y * f) * q, c.z + (u.z * e + v.z * f) * q);
    };
    p(-1, -1);
    p(1, -1);
    p(1, 1);
    p(-1, -1);
    p(1, 1);
    p(-1, 1);
    for (let k = 0; k < 6; k++) nor.push(d.x, d.y, d.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function treeGeo(kind: Kind, far: boolean): THREE.BufferGeometry {
  const b = new Builder();
  const det = far ? 0 : 1;
  const seg = far ? 3 : 8;
  // A dark core wrapped in loose leaf cards; the cards borrow the core's round normals so light stays soft.
  const leaf = (x: number, y: number, z: number, s: [number, number, number], c: string, c2: string, seed: number, sway = 0.08) => {
    b.add(blob(det, far ? 0.2 : 0.42, seed), { c, c2, kind: 4, p: [x, y, z], s: far ? [s[0] * 0.86, s[1] * 0.86, s[2] * 0.86] : [s[0] * 0.8, s[1] * 0.76, s[2] * 0.8], sway, r: [0, seed, 0] });
    b.add(puff(far ? 12 : 92, seed, far ? 0.5 : 0.23, s), { c, c2, kind: 4, p: [x, y, z], sway });
  };
  if (kind === 'pine') {
    // Leaning ink-painting pine with flat cloud pads.
    limb(b, far ? [[0, -0.5, 0], [0.8, 7, 0.1]] : [[0, -0.5, 0], [0.25, 2, 0.1], [-0.1, 4, 0.2], [0.7, 6, 0], [1, 7.6, -0.1]], 0.34, 0.1, '#5c4636', seg, 0.012);
    if (!far) {
      roots(b, 0.34, '#5c4636');
      limb(b, [[0, 4, 0.2], [-0.7, 4.3, 0.35], [-1.7, 4.95, 0.3]], 0.14, 0.05, '#5c4636', 5);
      limb(b, [[0.5, 5.4, 0], [1.3, 5.5, -0.4], [2.2, 6, -0.6]], 0.13, 0.05, '#5c4636', 5);
      limb(b, [[0.1, 4.8, 0.1], [0.2, 5.4, 0.6], [0.3, 6.4, 1.1]], 0.09, 0.04, '#5c4636', 4);
      limb(b, [[0, 4.6, 0.1], [0.1, 5, -0.6], [0.1, 5.5, -1.2]], 0.09, 0.04, '#5c4636', 4);
      // A dead stub and a knot where a bough was lost.
      limb(b, [[0.2, 2.4, 0.1], [0.75, 2.7, 0.35]], 0.08, 0.03, '#4c3a2e', 4);
      b.add(new THREE.TorusGeometry(0.13, 0.05, 5, 9), { c: '#4c3a2e', p: [-0.2, 2.9, 0.33], r: [0.1, -0.4, 0] });
    }
    leaf(-1.7, 5, 0.3, [1.6, 0.55, 1.35], '#2f5a40', '#6f9a56', 1);
    leaf(2.2, 6.1, -0.6, [1.7, 0.55, 1.3], '#2c553e', '#6f9a56', 2);
    leaf(0.8, 7.6, 0, [1.9, 0.75, 1.6], '#33604a', '#83aa5e', 3);
    if (!far) {
      leaf(0.3, 6.5, 1.1, [1.3, 0.42, 1.0], '#2f5a40', '#6f9a56', 4);
      leaf(0.1, 5.6, -1.2, [1.2, 0.42, 1.0], '#2c553e', '#648f50', 5);
    }
  } else if (kind === 'bamboo') {
    const n = far ? 3 : 6;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4;
      const r = 0.25 + i * 0.16;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const ht = 7.5 + ((i * 37) % 5) * 0.8;
      const lean = 0.5 + (i % 3) * 0.25;
      const tx = x + Math.cos(a) * lean;
      const tz = z + Math.sin(a) * lean;
      limb(b, far ? [[x, -0.4, z], [tx, ht, tz]] : [[x, -0.4, z], [x * 1.1, ht * 0.5, z * 1.1], [tx, ht, tz]], 0.1, 0.045, i % 2 ? '#7da25a' : '#94b266', far ? 3 : 6, 0.03, far ? 0 : 15);
      const L = far ? 2 : 5;
      for (let k = 0; k < L; k++) {
        const f = far ? 0.65 + k * 0.32 : 0.46 + k * 0.135;
        const la = a + k * 2.1;
        const lx = x + (tx - x) * f + Math.cos(la) * 0.55;
        const lz = z + (tz - z) * f + Math.sin(la) * 0.55;
        if (far) b.add(puff(8, i * 5 + k, 0.72, [1.1, 0.8, 1.1]), { c: '#55843f', c2: '#a2c468', kind: 4, p: [lx, ht * f, lz], sway: 0.18 * f });
        else
          for (let q = 0; q < 6; q++) {
            // Narrow drooping blades fanning from each node.
            const qa = la + (q - 2.5) * 0.62;
            b.add(new THREE.ConeGeometry(0.13, 1.25, 3), { c: q % 2 ? '#5a8a44' : '#6f9c4c', c2: '#b4d078', p: [lx + Math.cos(qa) * 0.5, ht * f + 0.05 - (q % 3) * 0.13, lz + Math.sin(qa) * 0.5], r: [0, -qa, -1.95 - (q % 3) * 0.16], s: [1, 1, 0.3], sway: 0.18 * f });
          }
      }
    }
  } else if (kind === 'maple' || kind === 'blossom' || kind === 'ginkgo') {
    const [c, c2, t] = kind === 'maple' ? ['#b8341f', '#ff9d3c', '#4c3a30'] : kind === 'ginkgo' ? ['#c98a1e', '#ffe27a', '#5f5044'] : ['#ee86a8', '#fff1f2', '#54403a'];
    limb(b, far ? [[0, -0.5, 0], [0.2, 4, 0]] : [[0, -0.5, 0], [0.15, 1.6, 0], [-0.1, 3, 0.2], [0.3, 4.6, 0.1]], 0.32, 0.12, t, seg, 0.012);
    if (!far) {
      roots(b, 0.32, t);
      limb(b, [[0, 2.7, 0.15], [-0.7, 3.2, 0.5], [-1.6, 4.3, 0.65]], 0.16, 0.06, t, 6);
      limb(b, [[0, 3, 0.1], [0.8, 3.4, -0.2], [1.6, 4.5, -0.6]], 0.16, 0.06, t, 6);
      limb(b, [[-0.05, 3.1, 0.2], [0.3, 3.7, 0.8], [0.6, 4.5, 1.4]], 0.11, 0.04, t, 5);
      limb(b, [[0, 3.2, 0.1], [-0.3, 3.9, -0.7], [-0.6, 4.8, -1.4]], 0.11, 0.04, t, 5);
      for (const [x, y, z, x2, y2, z2] of [[-0.9, 3.5, 0.5, -1.5, 3.7, 1.1], [1, 3.7, -0.3, 1.8, 3.8, 0.1], [0.3, 3.8, 0.8, -0.2, 4.2, 1.4]]) limb(b, [[x, y, z], [x2, y2, z2]], 0.05, 0.02, t, 4);
      b.add(new THREE.TorusGeometry(0.12, 0.045, 5, 9), { c: t, p: [0.1, 1.9, 0.27], r: [0.1, 0.1, 0] });
    }
    leaf(-1.6, 4.6, 0.7, [1.6, 1.15, 1.5], c, c2, 1, 0.1);
    leaf(1.7, 4.8, -0.6, [1.7, 1.2, 1.5], c, c2, 2, 0.1);
    leaf(0.2, 6, 0, [2.0, 1.35, 1.9], c, c2, 3, 0.12);
    if (!far) {
      leaf(0.6, 4.7, 1.4, [1.3, 0.9, 1.2], c, c2, 4, 0.1);
      leaf(-0.6, 5, -1.4, [1.4, 1.0, 1.2], c, c2, 5, 0.1);
    }
  } else if (kind === 'snowpine') {
    limb(b, [[0, -0.5, 0], [0, 3, 0]], 0.3, 0.2, '#4a3e3a', seg);
    if (!far) roots(b, 0.3, '#4a3e3a', 4);
    const L = far ? 2 : 6;
    for (let i = 0; i < L; i++) {
      const f = i / (L - 1);
      const R = 2.4 - f * 1.5;
      const cone = new THREE.ConeGeometry(R, far ? 4.2 : 2.2, far ? 6 : 20, far ? 1 : 3);
      const q = cone.attributes.position;
      if (!far)
        for (let v = 0; v < q.count; v++) {
          // Boughs: the skirt splits into drooping points.
          const x = q.getX(v);
          const z = q.getZ(v);
          const out = Math.hypot(x, z) / R;
          const k = v % 21 % 2 ? 0.76 : 1.12;
          q.setXYZ(v, x * (1 + (k - 1) * out), q.getY(v) - out * out * (k > 1 ? 0.42 : -0.12), z * (1 + (k - 1) * out));
        }
      if (!far) cone.computeVertexNormals();
      b.add(cone, { c: '#33605a', c2: '#eef6fa', kind: 4, p: [0, 2.6 + f * 4.6, 0], r: [0, i, 0], sway: 0.05 + f * 0.05 });
    }
  } else if (kind === 'dead' || kind === 'charred') {
    // Fire still breathes in the ones of the Emberwaste; those of the marsh were split by lightning, and it has not quite left.
    const [glow, glow2] = kind === 'dead' ? ['#ff5a20', '#ffb04a'] : ['#5a7cff', '#c9e4ff'];
    limb(b, [[0, -0.5, 0], [0.3, 2, 0.1], [-0.2, 3.8, 0]], 0.28, 0.07, '#2c2426', seg);
    limb(b, [[0.2, 2, 0.1], [1.4, 3.6, 0.4]], 0.12, 0.03, '#2c2426', 4);
    limb(b, [[0, 2.7, 0], [-1.3, 4.1, -0.5]], 0.1, 0.03, '#2c2426', 4);
    if (!far) {
      roots(b, 0.3, '#2c2426', 6);
      for (const [x, y, z, x2, y2, z2, r] of [[1, 3.1, 0.3, 1.9, 3.5, -0.2, 0.06], [1.4, 3.6, 0.4, 1.3, 4.5, 0.9, 0.05], [-0.8, 3.5, -0.3, -1.9, 3.7, 0.1, 0.05], [-1.3, 4.1, -0.5, -1.5, 5, -0.9, 0.04], [-0.2, 3.7, 0, 0.3, 4.9, 0.3, 0.07], [0.2, 1.6, 0.1, -0.7, 2.1, 0.7, 0.07]]) limb(b, [[x, y, z], [(x + x2) / 2, (y + y2) / 2 + 0.12, (z + z2) / 2], [x2, y2, z2]], r, 0.012, '#2c2426', 4);
      // Embers still breathing in a split up the trunk.
      for (let i = 0; i < 5; i++) b.box(0.05, 0.3, 0.05, { c: glow, c2: glow2, kind: 5, p: [0.12 + i * 0.045, 0.7 + i * 0.28, 0.29 - i * 0.012], r: [0, 0, (i % 2 ? 0.4 : -0.3) - 0.1] });
    } else b.ball(0.13, 0, { c: glow, kind: 5, p: [0.25, 1.7, 0.24] });
  } else {
    b.add(boulder(far ? 1 : 3, 3), { c: '#7c7c76', c2: '#b4b3a8', kind: 6, p: [0, 0.35, 0], s: [1.45, 1.08, 1.22] });
    if (!far) b.add(boulder(2, 8), { c: '#77776f', c2: '#acac9e', kind: 6, p: [1.15, 0.12, 0.55], s: [0.68, 0.56, 0.78], r: [0.2, 1, 0] });
    if (!far) {
      b.add(boulder(2, 12), { c: '#77776f', c2: '#acac9e', kind: 6, p: [-1.05, 0.1, -0.7], s: [0.5, 0.42, 0.55], r: [0, 2, 0.2] });
      for (let i = 0; i < 9; i++) b.add(boulder(1, i + 20), { c: '#77776f', c2: '#acac9e', kind: 6, p: [Math.cos(i * 2.4) * (1.5 + (i % 3) * 0.22), 0.06, Math.sin(i * 2.4) * (1.35 + (i % 4) * 0.18)], s: 0.11 + (i % 3) * 0.06, r: [i, i, 0] });
    }
  }
  return b.build();
}

/** Lands where willows may stand by the water. */
const WATERY = new Set(['plain', 'harbour', 'peach', 'jade', 'karst', 'bamboo', 'maple', 'sea', 'azure', 'gorge', 'elder']);
/** Where trees give up, for lands whose snow says nothing about it. */
const TREELINE: Partial<Record<Biome, number>> = { frost: 285, heaven: 270, roof: 380, aurora: 190 };
const SNOWY = new Set(['frost', 'heaven', 'roof', 'aurora']);

export interface Tree {
  /** Its number within its square. */
  i: number;
  x: number;
  y: number;
  z: number;
  s: number;
  kind: number;
  /** Which shape of its kind. */
  form: number;
  r: number;
}
/** What grows in one square: trees, each with its matrix. */
interface Plot {
  trees: Tree[];
  mats: Float32Array;
}
/** Undergrowth of one square: where each plant stands, which of `under` it is, and its matrix. */
interface Bed {
  at: Float32Array;
  k: Uint8Array;
  mats: Float32Array;
}
const MOON = WATERS.find((q) => q.id === 'moon')!;
const GHOST = WATERS.find((q) => q.id === 'ghost')!;
const TC = 64;
const TN = SIZE / TC;
/** Squares along one side of a yard: the woods in the distance are drawn a yard at a time. */
const YARD = 8;
const YN = TN / YARD;
/** Squares round a visitor, nearest first. */
const ROUND = (() => {
  const out: [number, number, number][] = [];
  for (let j = -TN; j <= TN; j++) for (let i = -TN; i <= TN; i++) out.push([i, j, i * i + j * j]);
  return out.sort((a, b) => a[2] - b[2]);
})();

/** A tree or boulder set by hand. */
export interface Own {
  x: number;
  y: number;
  z: number;
  s: number;
  kind: TreeKind | 'rock';
}
/**
 * Everything that grows. The land is far too wide to plant at once, so each square is planted when it is first needed, or in a spare
 * moment before that. What grows in a square depends on nothing but the square, so it is the same whoever comes first.
 */
export class Flora {
  group = new THREE.Group();
  private plots: (Plot | undefined)[] = new Array(TN * TN);
  private beds: (Bed | undefined)[] = new Array(TN * TN);
  private stands: Stand[] = [];
  /** The first shape of each kind among `stands`, and how many there are. */
  private shapes: [number, number][] = [];
  private under: { near: THREE.InstancedMesh; far: THREE.InstancedMesh | null; n: number; m: number }[] = [];
  /** The shapes of the undergrowth, for whoever wants to plant some by hand. */
  scrub!: ReturnType<typeof thicket>;
  private first = {} as Record<Scrub, number>;
  private forms = {} as Record<Scrub, number>;
  private kept = new Map<number, [number, number, number][]>();
  private more: Own[][] = [];
  private lx = 1e9;
  private ly = 1e9;
  private lz = 0;
  private lyaw = 9;
  nearR = 80;
  /** How far trees are drawn as shapes. Beyond that they are pictures. */
  farR = 430;
  private meadow = new Meadow();
  readonly woods = new FarWoods();
  /** Squares still to plant in each yard before its woods can be shown from afar. */
  private left = new Uint8Array(YN * YN).fill(YARD * YARD);
  private from = [-1, -1, 0];

  /** Ground that sects have taken since: what must stay free, as x, z and reach, and the trees they planted there. */
  private grounds = new Map<string, { free: [number, number, number][]; own: Own[] }>();

  /** `clear` lists ground to leave free as x, z and reach; `more` are trees and boulders set by hand. */
  constructor(private hf: Heightfield, readonly grown: Shapes | null, readonly wild: Shapes | null, more: Own[] = [], clear: [number, number, number][] = []) {
    for (const q of clear) for (const dx of [-24, 0, 24]) for (const dz of [-24, 0, 24]) {
      const k = this.plotOf(q[0] + dx, q[1] + dz);
      this.kept.set(k, [...(this.kept.get(k) ?? []), q]);
    }
    for (const q of more) (this.more[Math.floor((q.z + HALF) / TC) * TN + Math.floor((q.x + HALF) / TC)] ??= []).push(q);
    KINDS.forEach((k) => {
      const from = k === 'rock' ? wild : grown;
      const forms = (from && FORMS[k]?.every((f) => from.has(f)) && FORMS[k]) || null;
      const n = forms?.length ?? 1;
      const skin = k === 'rock' ? (forms ? scanMat('wild', { land: true, cap: 0.8, grain: ['cliff', 2.4] }) : propMat) : forms ? groveMat(GROVE[k]) : leafMat;
      this.shapes.push([this.stands.length, n]);
      for (let f = 0; f < n; f++) {
        const mk = (geo: THREE.BufferGeometry | undefined, cap: number, shadow: boolean) => {
          const m = new THREE.InstancedMesh(geo, skin, cap);
          m.frustumCulled = false;
          m.castShadow = shadow;
          m.receiveShadow = true;
          if (forms && k !== 'rock') m.customDepthMaterial = groveDepth;
          m.count = 0;
          m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          this.group.add(m);
          return m;
        };
        const mid = from?.get(`${forms?.[f]}_mid`);
        const at = forms ? [mk(from!.get(forms[f]), 260, true), mid ? mk(mid, 1100, true) : null, mk(from!.get(`${forms[f]}_far`), 2600, false)] : [mk(treeGeo(k, false), 420, true), null, mk(treeGeo(k, true), 2600, false)];
        this.stands.push({ at, n: [0, 0, 0] });
      }
    });
    const kinds = (this.scrub = thicket(wild));
    for (const k of SCRUB) {
      this.first[k] = this.under.length;
      this.forms[k] = kinds[k].length;
      for (const u of kinds[k]) {
        const mk = (geo: THREE.BufferGeometry, near: boolean) => {
          const m = new THREE.InstancedMesh(geo, u.mat, CAP[k]);
          m.frustumCulled = false;
          m.receiveShadow = true;
          m.castShadow = near && !!u.shadow;
          if (geo.hasAttribute('aTree') && u.shadow && k === 'bush') m.customDepthMaterial = groveDepth;
          m.count = 0;
          m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          this.group.add(m);
          return m;
        };
        this.under.push({ near: mk(u.near, true), far: u.far ? mk(u.far, false) : null, n: 0, m: 0 });
      }
    }
    this.group.add(this.meadow.group, this.woods.group);
  }

  /** Every tree planted so far. */
  get trees() {
    return this.plots.flatMap((q) => q?.trees ?? []);
  }
  /** Takes the pictures that stand in for trees in the distance. */
  picture(renderer: THREE.WebGLRenderer) {
    if (!this.grown) return;
    const sitters = KINDS.flatMap((k, i) => (k === 'rock' || !FORMS[k]?.every((f) => this.grown!.has(f)) ? [] : FORMS[k]!.map((f, q) => ({ form: this.shapes[i][0] + q, geo: this.grown!.get(f)!, dress: GROVE[k] }))));
    this.woods.picture(renderer, sitters);
  }

  /** A sect clears its ground and plants trees of its own, or gives it back to the wild. The land must have its new shape already. */
  lay(x: number, z: number, r: number, free: [number, number, number][] | null, own: Own[] = []) {
    const id = `${x} ${z}`;
    if (free) this.grounds.set(id, { free, own });
    else this.grounds.delete(id);
    const cell = (v: number) => clamp(Math.floor((v + HALF) / TC), 0, TN - 1);
    const again: [number, number][] = [];
    for (let j = cell(z - r); j <= cell(z + r); j++)
      for (let i = cell(x - r); i <= cell(x + r); i++) {
        const k = j * TN + i;
        this.beds[k] = undefined;
        if (!this.plots[k]) continue;
        this.plots[k] = undefined;
        this.left[Math.floor(j / YARD) * YN + Math.floor(i / YARD)]++;
        again.push([i, j]);
      }
    for (const [i, j] of again) this.plot(i, j);
    this.invalidate();
  }
  private taken(x: number, z: number, r: number) {
    for (const g of this.grounds.values()) if (g.free.some((q) => (x - q[0]) ** 2 + (z - q[1]) ** 2 < (q[2] + r) ** 2)) return true;
    return false;
  }

  private plotOf = (x: number, z: number) => Math.floor((x + HALF) / 24) * 1000 + Math.floor((z + HALF) / 24);
  /** Whether something else stands within `r` metres. */
  private used(x: number, z: number, r: number) {
    const near = this.kept.get(this.plotOf(x, z));
    return !!near && near.some((q) => (q[0] - x) ** 2 + (q[1] - z) ** 2 < (q[2] + r) ** 2);
  }

  /** What stands on a mountainside, if anything: woods in folds and on shoulders, thickest along the crests, thinning towards the snow. */
  private uphill(biome: Biome, x: number, z: number, y: number, ny: number, p: number): Kind | null {
    if (biome === 'sand' || biome === 'ghost') return ny > 0.6 && p > 0.988 ? 'rock' : null;
    if (biome === 'ember' || biome === 'abyss') return ny > 0.6 ? (p < 0.03 ? 'dead' : p > 0.975 ? 'rock' : null) : null;
    const line = TREELINE[biome] ?? snowline(biome);
    if (p > 0.72 || y > line + 45 || ny < 0.36) return ny > 0.62 && p > 0.99 ? 'rock' : null;
    const { hf } = this;
    const crest = y - (hf.at(x + 26, z) + hf.at(x - 26, z) + hf.at(x, z + 26) + hf.at(x, z - 26)) / 4;
    const wood = noise2(x * 0.0125 + 11, z * 0.0125 + 3) + 0.5 * noise2(x * 0.041, z * 0.041 + 7);
    const share = clamp((line + 45 - y) / 90) * clamp((ny - 0.36) / 0.13) * clamp(0.06 + 0.8 * clamp(wood + 0.34) + 0.5 * smooth(1.5, 9, crest));
    if (p > share * 0.72) return null;
    const q = p / (share * 0.72);
    if (y > line - 75 || SNOWY.has(biome)) return 'snowpine';
    if (biome === 'bamboo' && y < 170 && q < 0.7) return 'bamboo';
    if (biome === 'maple' && y < 250 && q < 0.6) return 'maple';
    if (biome === 'elder') return q < 0.6 ? 'camphor' : 'pine';
    return y < 190 && q < 0.35 ? 'camphor' : 'pine';
  }
  /** What stands at a spot, if anything. `p` is a number drawn for it, between 0 and 1. */
  private choose(biome: Biome, x: number, z: number, y: number, ny: number, p: number, pool: Water | null): Kind | null {
    const vd = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
    const sd = Math.hypot(x - SECT.x, z - SECT.z);
    const home = Math.min(vd - VILLAGE.r, sd - SECT.r) < 45;
    // Willows trail over still water.
    if (pool && y < pool.level + 3.4 && WATERY.has(biome) && ny > 0.72) return p < (biome === 'sea' ? 0.05 : 0.2) ? 'willow' : null;
    if (ny < 0.72 || (y > 128 && !home && biome !== 'karst')) return this.uphill(biome, x, z, y, ny, p);
    // Trees gather in groves rather than spreading evenly.
    const grove = hash2(Math.floor(x / 42), Math.floor(z / 42));
    // Broad-leaved woods fill the hollows; pines keep to the ridges.
    const broad = noise2(x * 0.011 + 5, z * 0.011 + 40) + (ny - 0.9) * 2 > -0.12;
    const rice = PADDIES.some((q) => Math.hypot(q.x - x, q.z - z) < q.r - 12);
    switch (biome) {
      case 'bamboo':
        return p < 0.5 * (0.4 + grove) ? 'bamboo' : p > 0.98 ? 'rock' : null;
      case 'maple':
        return p < 0.34 * (0.3 + grove) ? 'maple' : p > 0.98 ? 'rock' : null;
      case 'karst':
        return p < 0.22 * (0.3 + grove) ? 'pine' : p > 0.97 ? 'rock' : null;
      case 'frost':
      case 'heaven':
        return p < 0.2 * (0.3 + grove) ? 'snowpine' : p > 0.975 ? 'rock' : null;
      case 'roof':
      case 'aurora':
        return p < 0.1 * (0.1 + grove) ? 'snowpine' : p > 0.982 ? 'rock' : null;
      case 'marsh':
        return p < 0.14 * (0.25 + grove) ? 'charred' : p > 0.985 ? 'rock' : null;
      case 'sun':
        return p < 0.27 * (0.2 + grove) ? 'ginkgo' : p > 0.985 ? 'rock' : null;
      case 'sand':
        return Math.hypot(x - MOON.x, z - MOON.z) < 86 ? (p < 0.25 ? 'ginkgo' : null) : p > 0.992 ? 'rock' : null;
      case 'ghost':
        return p < 0.05 * (0.3 + grove) ? 'charred' : p > 0.982 ? 'rock' : null;
      case 'blade':
        return p < 0.06 * grove ? 'pine' : p < 0.085 * grove ? 'charred' : p > 0.965 ? 'rock' : null;
      case 'ember':
        return p < 0.055 ? 'dead' : p > 0.95 ? 'rock' : null;
      case 'abyss':
        return p < 0.03 * (0.4 + grove) ? 'dead' : p > 0.955 ? 'rock' : null;
      case 'elder':
        // The young of the old wood stand in groups between the giants, with open ground to see them by.
        return p < 0.42 * Math.max(0.06, grove * 1.25 - 0.3) ? (hash2(Math.floor(x * 3), Math.floor(z * 3)) < 0.8 ? 'camphor' : 'pine') : p > 0.988 ? 'rock' : null;
      case 'azure':
        return p < 0.36 * (0.2 + grove) ? (grove > 0.78 ? 'bamboo' : grove > 0.66 ? 'blossom' : broad ? 'camphor' : 'pine') : p > 0.98 ? 'rock' : null;
      case 'sea':
        return p < 0.26 * (0.1 + grove) ? (grove > 0.7 ? 'blossom' : broad ? 'camphor' : 'pine') : p > 0.984 ? 'rock' : null;
      case 'gorge':
        return p < 0.3 * (0.2 + grove) ? (grove > 0.72 ? 'maple' : broad ? 'camphor' : 'pine') : p > 0.978 ? 'rock' : null;
      case 'jade':
      case 'peach': {
        // Peach trees crowd the pools and the hidden fields; pines keep the heights.
        const [d, s] = onSlope(x, z);
        const lime = biome === 'jade' && Math.abs(d) < SLOPE.half + 24 ? Math.abs(s) - poolsWide(d) : 999;
        const low = biome === 'peach' && y < 68;
        if (lime < 32 || low) return p < (PADDIES.some((q) => Math.hypot(q.x - x, q.z - z) < q.r * 0.8) ? 0.08 : 0.36) * (0.35 + grove) ? 'blossom' : null;
        return p < 0.24 * (0.3 + grove) ? 'pine' : p > 0.98 ? 'rock' : null;
      }
      case 'harbour':
        if (rice) return p < 0.01 ? 'pine' : null;
        return p < 0.28 * grove ? (grove > 0.72 ? 'bamboo' : grove > 0.5 ? 'blossom' : broad ? 'camphor' : 'pine') : p > 0.988 ? 'rock' : null;
    }
    if (rice) return p < 0.01 ? 'pine' : null;
    if (home) return p < 0.14 ? 'blossom' : p < 0.21 ? 'camphor' : p < 0.25 ? 'pine' : null;
    if (x * x + z * z > 578000) {
      // The wider plains: deep woods and open meadows, each wood of its own kind.
      const wood = noise2(x * 0.0043 + 31, z * 0.0043);
      const sort = noise2(x * 0.0027 + 70, z * 0.0027 + 9);
      return p < 0.006 + 0.5 * smooth(-0.12, 0.3, wood + noise2(x * 0.021, z * 0.021 + 5) * 0.45) ? (sort > 0.34 ? 'maple' : sort < -0.38 ? 'bamboo' : grove > 0.86 ? 'blossom' : broad ? 'camphor' : 'pine') : p > 0.988 ? 'rock' : null;
    }
    // Copses with open meadow between them, and here and there a tree on its own.
    const copse = noise2(x * 0.0125 + 17, z * 0.0125 + 60) + noise2(x * 0.037, z * 0.037 + 8) * 0.4;
    return p < 0.012 + 0.42 * smooth(0.12, 0.46, copse) ? (grove > 0.84 ? 'blossom' : broad ? 'camphor' : 'pine') : p > 0.988 ? 'rock' : null;
  }

  /** The trees of one square, planted if nobody has been here yet. */
  private plot(ci: number, cj: number): Plot {
    const id = cj * TN + ci;
    const old = this.plots[id];
    if (old) return old;
    const { hf } = this;
    const rng = new Rng(977 + id * 7919);
    const trees: Tree[] = [];
    const put = (x: number, y: number, z: number, s: number, kind: Kind, q: number) => {
      const k = KINDS.indexOf(kind);
      const [first, n] = this.shapes[k];
      trees.push({ x, y, z, s, kind: k, form: first + (q % n), r: SOLID[kind] * s, i: trees.length });
    };
    const step = 8;
    for (let b = 0; b < TC / step; b++)
      for (let a = 0; a < TC / step; a++) {
        const x = ci * TC - HALF + (a + 0.5) * step + rng.range(-3.8, 3.8);
        const z = cj * TC - HALF + (b + 0.5) * step + rng.range(-3.8, 3.8);
        const p = rng.next();
        const s = rng.range(0.9, 1.55);
        const y = hf.at(x, z);
        if (y < 20 || Math.abs(x) > HALF - 30 || Math.abs(z) > HALF - 30) continue;
        const biome = hf.biomeAt(x, z);
        const pool = hf.poolAt(x, z);
        if (hf.vergeAt(x, z) < 2.6 || hf.heatAt(x, z) > 0.03 || (pool && y < pool.level + (biome === 'marsh' ? 0.4 : pool.id === 'sea' ? 2.2 : 1)) || this.used(x, z, 1.5) || Math.hypot(x - RIFT.x, z - RIFT.z) < 48) continue;
        // Nor in the middle of the Jade Pools.
        if (biome === 'jade') {
          const [d, s] = onSlope(x, z);
          if (Math.abs(d) < SLOPE.half + 16 && Math.abs(s) < poolsWide(d) + 7) continue;
        }
        if (this.taken(x, z, 3) || CLEAR.some((q) => (x - q.x) ** 2 + (z - q.z) ** 2 < (q.r + 3) ** 2) || FIRST_SHRINES.some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < 81)) continue;
        const kind = this.choose(biome, x, z, y, hf.slopeAt(x, z).ny, p, pool);
        if (kind) put(x, y - 0.1, z, kind === 'rock' ? s * rng.range(0.6, 1.7) : s, kind, Math.floor(hash2(Math.round(x * 5), Math.round(z * 5)) * 997));
      }
    // Trees set by hand, such as those on the floating isles.
    for (const q of this.more[id] ?? []) put(q.x, q.y, q.z, q.s, q.kind, trees.length);
    for (const g of this.grounds.values()) for (const q of g.own) if (Math.floor((q.x + HALF) / TC) === ci && Math.floor((q.z + HALF) / TC) === cj) put(q.x, q.y, q.z, q.s, q.kind, trees.length);
    const mats = new Float32Array(trees.length * 16);
    trees.forEach((t, i) => {
      // Taller or squatter, so that two of a shape side by side do not look alike.
      const [spin, tall] = [hash2(id, i) * TAU, KINDS[t.kind] === 'rock' ? 1 : 0.9 + 0.22 * hash2(i, id + 9)];
      const [c, s] = [Math.cos(spin) * t.s, Math.sin(spin) * t.s];
      mats.set([c, 0, -s, 0, 0, t.s * tall, 0, 0, s, 0, c, 0, t.x, t.y, t.z, 1], i * 16);
    });
    const made = (this.plots[id] = { trees, mats });
    const [yi, yj] = [Math.floor(ci / YARD), Math.floor(cj / YARD)];
    if (!--this.left[yj * YN + yi]) this.raiseYard(yi, yj);
    return made;
  }
  /** Hands the trees of a whole yard to the woods in the distance. */
  private raiseYard(yi: number, yj: number) {
    const spots: number[] = [];
    for (let j = yj * YARD; j < (yj + 1) * YARD; j++)
      for (let i = yi * YARD; i < (yi + 1) * YARD; i++) {
        const { trees, mats } = this.plots[j * TN + i]!;
        for (const t of trees) if (KINDS[t.kind] !== 'rock') spots.push(t.x, t.y, t.z, t.s, t.form, mats[t.i * 16 + 5] / t.s, hash2(Math.round(t.x), Math.round(t.z)));
      }
    this.woods.add(`${yi} ${yj}`, spots);
  }
  /** Plants the nearest bare squares for about `ms` milliseconds. False once nothing within `reach` metres is left. */
  grow(x: number, z: number, ms: number, reach = 1e9) {
    const [ci, cj] = [clamp(Math.floor((x + HALF) / TC), 0, TN - 1), clamp(Math.floor((z + HALF) / TC), 0, TN - 1)];
    if (this.from[0] !== ci || this.from[1] !== cj) this.from = [ci, cj, 0];
    const end = performance.now() + ms;
    for (let n = 0; this.from[2] < ROUND.length; this.from[2]++) {
      const [i, j, d] = ROUND[this.from[2]];
      if (d * TC * TC > reach * reach) return false;
      const [a, b] = [ci + i, cj + j];
      if (a < 0 || b < 0 || a >= TN || b >= TN || this.plots[b * TN + a]) continue;
      if (n++ && performance.now() > end) return true;
      this.plot(a, b);
    }
    return false;
  }

  /** Ferns, shrubs, fallen logs, stones and reeds of one square. */
  private bed(ci: number, cj: number): Bed {
    const id = cj * TN + ci;
    const old = this.beds[id];
    if (old) return old;
    const { hf } = this;
    const rng = new Rng(4099 + id * 6151);
    const at: number[] = [];
    const ks: number[] = [];
    const all: number[] = [];
    const add = (x: number, z: number, k: number) => {
      o.updateMatrix();
      at.push(x, z);
      ks.push(k);
      for (const v of o.matrix.elements) all.push(v);
    };
    const step = TC / 11;
    for (let b = 0; b < 11; b++)
      for (let a = 0; a < 11; a++) {
        const x = ci * TC - HALF + (a + 0.5) * step + rng.range(-2.8, 2.8);
        const z = cj * TC - HALF + (b + 0.5) * step + rng.range(-2.8, 2.8);
        const p = rng.next();
        const s = rng.range(0.75, 1.35);
        const spin = rng.range(0, TAU);
        const patch = hash2(Math.floor(x / 24) + 7, Math.floor(z / 24));
        if (p > 0.28 + patch * 0.5) continue;
        const y = hf.at(x, z);
        const pool = hf.poolAt(x, z);
        if (y < (pool ? pool.level : LAKE.level) - 0.5 || (pool?.ice && y < pool.level)) continue;
        const sl = hf.slopeAt(x, z);
        if (sl.ny < 0.82 || hf.vergeAt(x, z) < 0.7 || hf.heatAt(x, z) > 0.03 || this.used(x, z, 0)) continue;
        if (this.taken(x, z, -5) || CLEAR.some((q) => Math.hypot(x - q.x, z - q.z) < q.r - 5) || Math.hypot(x - RIFT.x, z - RIFT.z) < 40) continue;
        if (FIRST_SHRINES.some((a) => Math.hypot(a.x - x, a.z - z) < 5) || PADS.some((a) => Math.hypot(a[0] - x, a[1] - z) < a[2] + 1)) continue;
        const biome = hf.biomeAt(x, z);
        const pick = (hash2(Math.round(x * 3), Math.round(z * 3)) + patch) % 1;
        let k: Scrub;
        if (pool && y < pool.level + 0.5) {
          if (biome === 'sun' || biome === 'ghost' || biome === 'sand' || pool.id === 'sea' || pool.id.startsWith('rim')) continue;
          k = 'reed';
        } else if (STONY.has(biome) || y > (TREELINE[biome] ?? snowline(biome)) - 60) {
          if (biome === 'sand' && p > 0.06) continue;
          k = 'stones';
        } else if (biome === 'ghost') continue;
        else if (biome === 'marsh') k = pick < 0.4 ? 'reed' : pick < 0.62 ? 'shroom' : pick < 0.85 ? 'stones' : 'log';
        else if (biome === 'jade' && hf.grassAt(x, z) < 0.3) continue;
        else if (biome === 'bamboo') k = pick < 0.6 ? 'fern' : pick < 0.74 ? 'shroom' : pick < 0.86 ? 'stones' : pick < 0.93 ? 'log' : 'bush';
        else if (biome === 'elder') k = pick < 0.52 ? 'fern' : pick < 0.8 ? 'shroom' : pick < 0.88 ? 'log' : pick < 0.95 ? 'bush' : 'stones';
        else if (biome === 'karst' || biome === 'gorge') k = pick < 0.35 ? 'fern' : pick < 0.7 ? 'stones' : pick < 0.94 ? 'bush' : 'log';
        else k = pick < 0.24 ? 'bush' : pick < 0.44 ? 'fern' : pick < 0.68 ? 'bloom' : pick < 0.86 ? 'stones' : pick < 0.94 ? 'shroom' : 'log';
        o.position.set(x, y - 0.04, z);
        o.quaternion.setFromAxisAngle(UP, spin);
        if (k === 'log' || k === 'stones') o.quaternion.premultiply(turn.setFromUnitVectors(UP, lie.set(sl.nx, sl.ny, sl.nz)));
        o.scale.setScalar(s);
        // Flowers keep to one kind a glade; everything else is mixed.
        const forms = this.forms[k];
        add(x, z, this.first[k] + (Math.floor((k === 'bloom' ? hash2(Math.floor(x / 48) + 3, Math.floor(z / 48)) : hash2(ks.length + id, 21)) * forms) % forms));
      }
    // Lilies follow the crimson earth of the Yellow Springs, thickest along the river.
    const [x0, z0] = [ci * TC - HALF, cj * TC - HALF];
    if (Math.abs(x0 + TC / 2 - GHOST.x) < 294 && Math.abs(z0 + TC / 2 - GHOST.z) < 294)
      for (let u = 0; u < TC; u += 2.3)
        for (let v = 0; v < TC; v += 2.3) {
          const [px, pz] = [x0 + u + rng.range(-1.1, 1.1), z0 + v + rng.range(-1.1, 1.1)];
          const pick = rng.next();
          if (hf.biomeAt(px, pz) !== 'ghost' || hf.vergeAt(px, pz) < 0.7 || this.used(px, pz, 0)) continue;
          const y = hf.at(px, pz);
          if (y < GHOST.level + 0.35 || y > 62 || hf.slopeAt(px, pz).ny < 0.85) continue;
          const near = clamp(1.25 - Math.abs(y - 40) * 0.13) * (0.5 + 0.8 * noise2(px * 0.045, pz * 0.045));
          if (pick > near) continue;
          o.position.set(px, y - 0.04, pz);
          o.quaternion.setFromAxisAngle(UP, pick * 40);
          o.scale.setScalar(rng.range(0.95, 1.5));
          add(px, pz, this.first.lily);
        }
    return (this.beds[id] = { at: new Float32Array(at), k: new Uint8Array(ks), mats: new Float32Array(all) });
  }

  private isleBeds = new Map<Isle, Bed>();
  /** The same for a floating isle: ferns and shrubs, flowers in drifts, reeds at its tarns. */
  private isleBed(q: Isle): Bed {
    const old = this.isleBeds.get(q);
    if (old) return old;
    const rng = new Rng(7001 + ISLES.indexOf(q) * 977);
    const at: number[] = [];
    const ks: number[] = [];
    const all: number[] = [];
    const step = q.grand ? 5.6 : 4.2;
    const n = Math.ceil((q.r * 1.1) / step);
    for (let j = -n; j <= n; j++)
      for (let i = -n; i <= n; i++) {
        const [x, z] = [q.x + i * step + rng.range(-2, 2), q.z + j * step + rng.range(-2, 2)];
        const [p, s, spin] = [rng.next(), rng.range(0.75, 1.3), rng.range(0, TAU)];
        const patch = hash2(Math.floor(x / 20) + 7, Math.floor(z / 20));
        if (p > 0.3 + patch * 0.5 || !overIsle(q, x, z, 1.2)) continue;
        if (q.arena && Math.hypot(x - q.x, z - q.z) < q.r * 0.74) continue;
        const wet = q.grand && !tarnAt(x, z) && [0, 1, 2, 3].some((k) => tarnAt(x + Math.cos(k * 1.571) * 2.4, z + Math.sin(k * 1.571) * 2.4));
        if (!wet && lushAt(q, x, z) < 0.9) continue;
        const pick = (hash2(Math.round(x * 3), Math.round(z * 3)) + patch) % 1;
        const k: Scrub = wet ? 'reed' : pick < 0.3 ? 'fern' : pick < 0.56 ? 'bush' : pick < 0.94 ? 'bloom' : 'shroom';
        const forms = this.forms[k];
        o.position.set(x, turfAt(q, x, z) - 0.05, z);
        o.quaternion.setFromAxisAngle(UP, spin);
        o.scale.setScalar(s);
        o.updateMatrix();
        at.push(x, z);
        ks.push(this.first[k] + (Math.floor((k === 'bloom' ? hash2(Math.floor(x / 36) + 3, Math.floor(z / 36)) : hash2(ks.length, 23)) * forms) % forms));
        for (const v of o.matrix.elements) all.push(v);
      }
    const bed = { at: new Float32Array(at), k: new Uint8Array(ks), mats: new Float32Array(all) };
    this.isleBeds.set(q, bed);
    return bed;
  }

  /** How thick the grass stands, from 0 to 3. */
  setGrass(level: number) {
    this.meadow.set(level);
  }

  /** Refill the instance buffers around the camera when it has moved or turned enough. */
  update(cam: THREE.Vector3, yaw: number, halfFov: number) {
    this.meadow.update(cam, yaw);
    this.woods.from(this.farR);
    const turn = Math.abs(Math.atan2(Math.sin(yaw - this.lyaw), Math.cos(yaw - this.lyaw)));
    if (Math.hypot(cam.x - this.lx, cam.y - this.ly, cam.z - this.lz) < 7 && turn < 0.16) return;
    this.lx = cam.x;
    this.ly = cam.y;
    this.lz = cam.z;
    this.lyaw = yaw;
    for (const s of this.stands) s.n.fill(0);
    // Every leaf is drawn up to `closeR`; from `midR` on a tree is a handful of large sprays.
    const closeR = this.nearR * 0.6;
    const midR = this.nearR * 2;
    const cosLim = Math.cos(Math.min(Math.PI, halfFov + 0.24));
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const cell = (v: number) => Math.floor((v + HALF) / TC);
    for (let cj = Math.max(0, cell(cam.z - this.farR)); cj <= Math.min(TN - 1, cell(cam.z + this.farR)); cj++)
      for (let ci = Math.max(0, cell(cam.x - this.farR)); ci <= Math.min(TN - 1, cell(cam.x + this.farR)); ci++) {
        const dx = ci * TC - HALF + 32 - cam.x;
        const dz = cj * TC - HALF + 32 - cam.z;
        const d = Math.hypot(dx, dz);
        if (d > this.farR + 45) continue;
        if (d > 110 && (dx * fx + dz * fz) / d < cosLim - 45 / d) continue;
        const { trees, mats } = this.plot(ci, cj);
        for (const t of trees) {
          const [ex, ey, ez] = [t.x - cam.x, t.y - cam.y, t.z - cam.z];
          // Measured as in farwoods.ts, where the pictures take over.
          const td = Math.sqrt(ex * ex + ey * ey + ez * ez);
          if (td > this.farR) continue;
          const { at, n } = this.stands[t.form];
          let lod = at[1] ? (td < closeR ? 0 : td < midR ? 1 : 2) : td < this.nearR ? 0 : 2;
          while (lod < 2 && (!at[lod] || n[lod] >= at[lod]!.instanceMatrix.count)) lod++;
          const m = at[lod]!;
          if (n[lod] >= m.instanceMatrix.count) continue;
          const out = m.instanceMatrix.array as Float32Array;
          const o = n[lod]++ * 16;
          for (let q = 0, s = t.i * 16; q < 16; q++) out[o + q] = mats[s + q];
        }
      }
    const flush = (m: THREE.InstancedMesh, n: number) => {
      m.count = n;
      m.visible = n > 0;
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.addUpdateRange(0, n * 16);
      m.instanceMatrix.needsUpdate = true;
    };
    // Undergrowth reaches a little further than the grass does.
    for (const u of this.under) u.n = u.m = 0;
    const R = this.nearR * 1.3;
    const lay = ({ at, k, mats }: Bed) => {
      for (let q = 0; q < k.length; q++) {
        const dx = at[q * 2] - cam.x;
        const dz = at[q * 2 + 1] - cam.z;
        const d = Math.hypot(dx, dz, mats[q * 16 + 13] - cam.y);
        if (d > R || (d > 14 && (dx * fx + dz * fz) / d < cosLim - 3 / d)) continue;
        const u = this.under[k[q]];
        const near = !u.far || d < this.nearR * 0.4;
        const m = near ? u.near : u.far!;
        if ((near ? u.n : u.m) >= m.instanceMatrix.count) continue;
        (m.instanceMatrix.array as Float32Array).set(mats.subarray(q * 16, q * 16 + 16), (near ? u.n++ : u.m++) * 16);
      }
    };
    for (const q of ISLES) if (Math.hypot(cam.x - q.x, cam.z - q.z) < q.r + R && cam.y > q.top - R && cam.y < q.top + R + (q.grand ? 80 : 0)) lay(this.isleBed(q));
    for (let j = Math.max(0, cell(cam.z - R)); j <= Math.min(TN - 1, cell(cam.z + R)); j++)
      for (let i = Math.max(0, cell(cam.x - R)); i <= Math.min(TN - 1, cell(cam.x + R)); i++) lay(this.bed(i, j));
    for (const u of this.under) {
      flush(u.near, u.n);
      if (u.far) flush(u.far, u.m);
    }
    for (const s of this.stands) s.at.forEach((m, i) => m && flush(m, s.n[i]));
  }
  invalidate() {
    this.lx = 1e9;
  }

  /** How deep a spot lies in the shade of the trees about it, 0 to 1. `light` points towards the sun. */
  shade(x: number, y: number, z: number, light: THREE.Vector3) {
    const ci = Math.floor((x + HALF) / TC), cj = Math.floor((z + HALF) / TC);
    let k = 0;
    for (let j = cj - 1; j <= cj + 1; j++)
      for (let i = ci - 1; i <= ci + 1; i++) {
        if (i < 0 || j < 0 || i >= TN || j >= TN) continue;
        for (const t of this.plot(i, j).trees) {
          if (KINDS[t.kind] === 'rock' || KINDS[t.kind] === 'dead' || KINDS[t.kind] === 'charred') continue;
          // The crown hangs some five metres up, and its shade falls away from the sun.
          const up = Math.min(14, (t.y + 5 * t.s - y) / Math.max(0.25, light.y));
          k += smooth(4.2 * t.s, 1.8 * t.s, Math.hypot(x + light.x * up - t.x, z + light.z * up - t.z));
        }
      }
    return Math.min(1, k);
  }

  /** Push a circle out of nearby trunks. */
  collide(p: THREE.Vector3, r: number) {
    const ci = Math.floor((p.x + HALF) / TC);
    const cj = Math.floor((p.z + HALF) / TC);
    for (let j = cj - 1; j <= cj + 1; j++)
      for (let i = ci - 1; i <= ci + 1; i++) {
        if (i < 0 || j < 0 || i >= TN || j >= TN) continue;
        for (const t of this.plot(i, j).trees) {
          const dx = p.x - t.x;
          const dz = p.z - t.z;
          const R = r + t.r;
          const d2 = dx * dx + dz * dz;
          if (d2 > R * R || d2 < 1e-6 || p.y > t.y + (KINDS[t.kind] === 'rock' ? 1.2 * t.s : 4) || p.y < t.y - 6) continue;
          const d = Math.sqrt(d2);
          p.x = t.x + (dx / d) * R;
          p.z = t.z + (dz / d) * R;
        }
      }
  }
}
const STONY = new Set(['ember', 'frost', 'heaven', 'blade', 'sand', 'roof', 'abyss', 'aurora']);
const UP = new THREE.Vector3(0, 1, 0);
const o = new THREE.Object3D();
const lie = new THREE.Vector3();
const turn = new THREE.Quaternion();
