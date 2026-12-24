import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, hash2, Rng, TAU } from '../core/math';
import type { TreeKind } from './flora';
import type { Biome, Heightfield } from './heightfield';
import { PADS, SECT, SHRINES, TOWN, VILLAGE, ZONES, type Road, HEART } from './layout';
import { Builder, inject, leafMat, patch } from './materials';
import type { Kit, Piece } from './models';
import { Crowd, seat, settle } from './places';
import { RESTS } from './roads';
import type { World } from './world';

/** A spot on a road: where, which way it runs there, and how fast it climbs. */
interface Spot {
  x: number;
  y: number;
  z: number;
  dx: number;
  dz: number;
  up: number;
}
/** A road that can be asked for any point by the metres walked along it. */
export class Walk {
  private far: number[] = [0];
  readonly long: number;
  constructor(readonly road: Road, readonly line: [number, number, number][], readonly wet: boolean[]) {
    for (let i = 1; i < line.length; i++) this.far.push(this.far[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][2] - line[i - 1][2]));
    this.long = this.far[line.length - 1];
  }
  private seg(s: number) {
    let [a, b] = [0, this.line.length - 2];
    while (a < b) {
      const m = (a + b + 1) >> 1;
      if (this.far[m] <= s) a = m;
      else b = m - 1;
    }
    return a;
  }
  at(s: number): Spot {
    const i = this.seg(clamp(s, 0, this.long));
    const [p, q] = [this.line[i], this.line[i + 1]];
    const l = this.far[i + 1] - this.far[i] || 1;
    const t = clamp((s - this.far[i]) / l);
    return { x: p[0] + (q[0] - p[0]) * t, y: p[1] + (q[1] - p[1]) * t, z: p[2] + (q[2] - p[2]) * t, dx: (q[0] - p[0]) / l, dz: (q[2] - p[2]) / l, up: (q[1] - p[1]) / l };
  }
  /** False where the road goes on planks. */
  dry(s: number) {
    return !this.wet[this.seg(clamp(s, 0, this.long))];
  }
  /** How sharply it turns, in radians over `r` metres to either side: positive to the right. */
  bend(s: number, r = 14) {
    const [a, b] = [this.at(s - r), this.at(s + r)];
    return Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz);
  }
}

export interface Sign {
  x: number;
  y: number;
  z: number;
  turn: number;
  arms: { name: string; dx: number; dz: number }[];
}
interface Put {
  x: number;
  y: number;
  z: number;
  turn: number;
  k: number;
}
/** Everything that stands by the roads, worked out from the land alone. */
export interface Plan {
  steps: (Put & { wide: number; tread: number; rough: boolean })[];
  signs: Sign[];
  gates: (Put & { into: string; out: string })[];
  huts: Put[];
  steles: Put[];
  houses: Put[];
  cairns: Put[];
  poles: Put[];
  lamps: (Put & { cold: boolean })[];
  planks: (Put & { wide: number; tilt: number })[];
  /** Trees and boulders that give a bend its reason. */
  shade: { x: number; y: number; z: number; s: number; kind: TreeKind | 'rock' }[];
  /** Ground the woods must leave free: x, z, reach. */
  clear: [number, number, number][];
}

const NAMES: Record<string, string> = Object.fromEntries(ZONES.map((q) => [q.id, q.name]));
const landName = (b: Biome) => NAMES[b] ?? 'Azure Plain';
const title = (s: string) => s[0].toUpperCase() + s.slice(1);
/** The tree each land would grow by the roadside. */
const SHADE: Partial<Record<Biome, TreeKind>> = { plain: 'blossom', bamboo: 'pine', maple: 'maple', karst: 'pine', frost: 'snowpine', sun: 'ginkgo', harbour: 'blossom', jade: 'blossom', peach: 'blossom', blade: 'pine', gorge: 'pine', elder: 'camphor', azure: 'pine', aurora: 'snowpine', heaven: 'snowpine', sea: 'willow' };
const TOWNS = [VILLAGE, SECT, TOWN];

export function planWayside(hf: Heightfield): Plan {
  const rng = new Rng(5150);
  const p: Plan = { steps: [], signs: [], gates: [], huts: [], steles: [], houses: [], cairns: [], poles: [], lamps: [], planks: [], shade: [], clear: [] };
  const walks = hf.lanes.map((l) => new Walk(l.road, l.line, l.wet));
  const taken: [number, number, number][] = [...SHRINES.filter((q) => !q.sky).map((q): [number, number, number] => [q.x, q.z, 5]), ...PADS.map((q): [number, number, number] => [q[0], q[1], q[2] + 2]), ...RESTS.map((q): [number, number, number] => [q[0], q[1], 5.5])];
  const free = (x: number, z: number, r: number) => taken.every((q) => Math.hypot(q[0] - x, q[1] - z) > q[2] + r);
  const take = (x: number, z: number, r: number, wood = r) => {
    taken.push([x, z, r]);
    p.clear.push([x, z, wood]);
  };
  /** A level, dry, empty spot `off` metres outside the verge, on the right (1) or the left (-1). */
  const beside = (w: Walk, s: number, side: number, off: number, r: number) => {
    const q = w.at(s);
    const d = w.road.w + off;
    const [x, z] = [q.x - q.dz * side * d, q.z + q.dx * side * d];
    // Another road may run where this one leaves room.
    if (hf.vergeAt(x, z) < off - 0.75 || hf.depthAt(x, z) > 0 || hf.slopeAt(x, z).ny < 0.86 || !free(x, z, r) || !w.dry(s)) return null;
    const pool = hf.poolAt(x, z);
    const y = hf.at(x, z);
    if (pool && y < pool.level + 0.35) return null;
    return { x, y, z, turn: Math.atan2(q.x - x, q.z - z), k: 1 };
  };
  const inTown = (x: number, z: number, slack: number) => TOWNS.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + slack);

  for (const [x, z, turn] of RESTS) {
    p.huts.push({ x, y: hf.at(x, z), z, turn: turn - Math.PI / 6, k: 1 });
    p.clear.push([x, z, 6]);
  }

  // Stairs wherever the way climbs too fast to walk with ease.
  for (const w of walks) {
    const trail = w.road.w < 1;
    const steep = trail ? 0.29 : 0.235;
    const runs: [number, number, number][] = [];
    for (let s = 0; s < w.long - 1; s += 1) {
      const { up } = w.at(s + 0.5);
      if (Math.abs(up) < steep || !w.dry(s)) continue;
      const last = runs[runs.length - 1];
      if (last && s - last[1] < 6 && Math.sign(up) === last[2]) last[1] = s + 1;
      else runs.push([s, s + 1, Math.sign(up)]);
    }
    for (const [s0, s1, sign] of runs) {
      if (s1 - s0 < 6) continue;
      // Counted from the foot, whichever way the road was drawn.
      const foot = sign > 0 ? s0 : s1;
      const at = (d: number) => w.at(foot + sign * d);
      const low = at(0).y;
      const high = at(s1 - s0).y;
      const n = Math.round((high - low) / (trail ? 0.27 : 0.235));
      if (n < 3) continue;
      const rise = (high - low) / n;
      let d = 0;
      for (let i = 0; i < n; i++) {
        const from = d;
        while (d < s1 - s0 && at(d).y < low + rise * (i + 1) - 1e-3) d += 0.04;
        const tread = Math.max(0.2, d - from);
        const q = at(from);
        // The front looks down the hill.
        const turn = Math.atan2(-q.dx * sign, -q.dz * sign);
        let wide = trail ? 1 : (w.road.w * 2 + 0.75) / 5;
        const y = low + rise * (i + 1) + 0.09;
        // Where the hill leans over the way, a narrower tread keeps its end out of the earth.
        const half = wide * (trail ? 1.05 : 2.5);
        for (const e of [-half, half]) for (const b of [0, sign * tread]) {
          const over = hf.at(q.x + q.dz * e + q.dx * b, q.z - q.dx * e + q.dz * b) - y;
          if (over > 0.34) wide = Math.min(wide, (half / (trail ? 1.05 : 2.5)) * Math.max(0.5, 0.34 / over));
        }
        // The bridges have treads of their own.
        if (hf.at(q.x, q.z) > low + rise * i - 0.9) p.steps.push({ x: q.x, y, z: q.z, turn: turn + (trail ? rng.range(-0.12, 0.12) : 0), k: trail ? rng.range(0.9, 1.12) : 1, wide, tread, rough: trail });
      }
      for (const q of [w.at(s0), w.at(s1)]) p.clear.push([q.x, q.z, w.road.w + 1.5]);
    }
  }

  // Planks where a road crosses standing water.
  for (const w of walks) {
    for (let i = 0; i < w.wet.length; i++) {
      if (!w.wet[i]) continue;
      let j = i;
      while (w.wet[j + 1]) j++;
      const line = w.line.slice(i, j + 2);
      const leg = new Walk(w.road, line, line.map(() => false));
      // Both ends run a little way up the bank.
      const n = Math.max(1, Math.round((leg.long + 2.4) / 3.9));
      for (let k = 0; k < n; k++) {
        const s = ((k + 0.5) / n) * (leg.long + 2.4) - 1.2;
        const q = leg.at(s);
        const [a, b] = [leg.at(s - 1.9), leg.at(s + 1.9)];
        const past = s < 0 ? s : s > leg.long ? s - leg.long : 0;
        p.planks.push({ x: q.x + q.dx * past, y: q.y + 0.06, z: q.z + q.dz * past, turn: Math.atan2(b.x - a.x, b.z - a.z), k: 1, wide: w.road.w > 1 ? 1.12 : 0.86, tilt: -Math.atan2(b.y - a.y, 3.8) });
      }
      i = j;
    }
  }

  // Where roads part, a post tells the way.
  const forks: { x: number; z: number; arms: Sign['arms'] }[] = [];
  walks.forEach((w, n) => {
    for (const end of [0, 1]) {
      const q = w.at(end ? w.long : 0);
      const arms: Sign['arms'] = [];
      const aim = (name: string, to: Spot) => {
        const l = Math.hypot(to.x - q.x, to.z - q.z) || 1;
        arms.push({ name: title(name), dx: (to.x - q.x) / l, dz: (to.z - q.z) / l });
      };
      aim(end ? w.road.a : w.road.b, w.at(end ? w.long - 14 : 14));
      walks.forEach((v, m) => {
        if (m === n) return;
        let best = 7;
        let on = -1;
        for (let t = 0; t <= v.long; t += 2.5) {
          const o = v.at(t);
          const d = Math.hypot(o.x - q.x, o.z - q.z);
          if (d < best) [best, on] = [d, t];
        }
        if (on < 0) return;
        if (on > 9) aim(v.road.a, v.at(on - 14));
        if (on < v.long - 9) aim(v.road.b, v.at(on + 14));
      });
      if (arms.length < 2) continue;
      const near = forks.find((f) => Math.hypot(f.x - q.x, f.z - q.z) < 26);
      if (near) near.arms.push(...arms);
      else forks.push({ x: q.x, z: q.z, arms });
    }
  });
  for (const f of forks) {
    const here = TOWNS.map((q, i) => (Math.hypot(q.x - f.x, q.z - f.z) < q.r + 6 ? ['Jade Hollow', 'Cloudrest Terrace', 'Cloudharbour'][i] : ''));
    // One board for each place.
    const arms = f.arms.filter((a, i) => !here.includes(a.name) && f.arms.findIndex((b) => b.name === a.name) === i);
    if (arms.length < 2) continue;
    let best: { x: number; z: number; k: number } | null = null;
    // The roads meet at the heart of the sect; their sign belongs at the edge of its court.
    const court = (x: number, z: number) => Math.hypot(x - SECT.x - HEART[0], z - SECT.z - HEART[1]) < 18.4;
    for (let i = 0; i < (court(f.x, f.z) ? 460 : 120); i++) {
      const a = (i * TAU) / 24;
      const r = 3 + Math.floor(i / 24) * 1.1;
      const [x, z] = [f.x + Math.cos(a) * r, f.z + Math.sin(a) * r];
      const v = hf.vergeAt(x, z);
      if (v < 0.75 || v > 3.2 || court(x, z) || hf.depthAt(x, z) > 0 || hf.slopeAt(x, z).ny < 0.85 || !free(x, z, 1.2)) continue;
      const k = v + r * 0.5;
      if (!best || k < best.k) best = { x, z, k };
    }
    if (!best) continue;
    p.signs.push({ x: best.x, y: hf.at(best.x, best.z), z: best.z, turn: rng.range(0, TAU), arms: arms.slice(0, 5) });
    take(best.x, best.z, 1.6, 4);
  }

  // Each land opens with a gate over the road that leads into it.
  for (const w of walks) {
    const at = (s: number) => {
      const q = w.at(s);
      return hf.biomeAt(q.x, q.z);
    };
    for (let s = 34; s < w.long - 34; s += 4) {
      const [from, to] = [at(s - 4), at(s)];
      if (from === to) continue;
      const settled = (a: number, b: Biome) => [10, 20, 30].every((d) => at(s + a * d) === b);
      if (!settled(1, to) || !settled(-1, from)) continue;
      // Level ground, off the stairs, near the border.
      for (const d of [0, 6, -6, 12, -12, 18, -18, 24, -24]) {
        const q = w.at(s + d);
        const level = [-6, -3, 0, 3, 6].every((e) => Math.abs(w.at(s + d + e).up) < 0.17 && w.dry(s + d + e));
        if (!level || Math.abs(w.bend(s + d, 8)) > 0.5 || inTown(q.x, q.z, 10) || !free(q.x, q.z, 7) || p.gates.some((g) => Math.hypot(g.x - q.x, g.z - q.z) < 90)) continue;
        // The side that faces whoever comes from the plain bears the name of the land.
        const inward = from === 'plain' || to !== 'plain';
        const sign = inward ? -1 : 1;
        p.gates.push({ x: q.x, y: q.y, z: q.z, turn: Math.atan2(q.dx * sign, q.dz * sign), k: w.road.w < 1 ? 0.86 : 1, into: landName(inward ? to : from), out: landName(inward ? from : to) });
        take(q.x, q.z, 5.5, 7);
        break;
      }
    }
  }

  // Shrines and shade on the inside of bends, so that every turn goes round something.
  const turns: { w: Walk; s: number; b: number }[] = [];
  for (const w of walks)
    for (let s = 24; s < w.long - 24; s += 3) {
      const b = Math.abs(w.bend(s));
      if (b > 0.75 && b >= Math.abs(w.bend(s - 3)) && b > Math.abs(w.bend(s + 3))) turns.push({ w, s, b });
    }
  turns.sort((a, b) => b.b - a.b);
  for (const t of turns) {
    const side = Math.sign(t.w.bend(t.s));
    const q = t.w.at(t.s);
    if (inTown(q.x, q.z, 4)) continue;
    const biome = hf.biomeAt(q.x, q.z);
    const kind = SHADE[biome];
    const lonely = p.houses.every((h) => Math.hypot(h.x - q.x, h.z - q.z) > 260);
    if (t.w.road.w > 1 && lonely && biome !== 'ghost' && biome !== 'ember' && biome !== 'blade' && biome !== 'abyss' && p.houses.length < 26) {
      const o = beside(t.w, t.s, side, 1.7, 2);
      if (o) {
        p.houses.push(o);
        take(o.x, o.z, 2.4, 3.4);
        // The god of the place keeps an old tree behind his house.
        const [bx, bz] = [o.x - Math.sin(o.turn) * 4.2, o.z - Math.cos(o.turn) * 4.2];
        if (kind && free(bx, bz, 1)) p.shade.push({ x: bx, y: hf.at(bx, bz) - 0.15, z: bz, s: rng.range(1.7, 2.1), kind });
        continue;
      }
    }
    const o = beside(t.w, t.s, side, rng.range(2.4, 3.6), 3.5);
    if (!o) continue;
    const tree = kind && hash2(Math.round(q.x), Math.round(q.z)) < 0.62;
    p.shade.push({ x: o.x, y: o.y - 0.15, z: o.z, s: tree ? rng.range(1.35, 1.9) : rng.range(1.4, 2.4), kind: tree ? kind : 'rock' });
    take(o.x, o.z, 3, 3.4);
  }

  for (const w of walks) {
    const wide = w.road.w > 1;
    // Milestones on the great roads.
    if (wide)
      for (let s = 190 + rng.range(-40, 40); s < w.long - 60; s += 400)
        for (let d = 0; d < 60; d += 6) {
          const o = beside(w, s + d, rng.chance(0.5) ? 1 : -1, 1.3, 2.2);
          if (!o || inTown(o.x, o.z, 10)) continue;
          p.steles.push(o);
          take(o.x, o.z, 2, 3);
          break;
        }
    // Heaps of stones, and poles with rags in the sand and the snow, keep people on the lesser ways.
    let side = 1;
    for (let s = 40; s < w.long - 20; s += wide ? 44 : 34) {
      const q = w.at(s);
      const biome = hf.biomeAt(q.x, q.z);
      const pole = biome === 'sand' || (['frost', 'heaven', 'aurora'].includes(biome) && hash2(Math.round(s), 4) < 0.6);
      if (!pole && (wide || !['frost', 'heaven', 'aurora', 'karst', 'blade', 'jade', 'gorge', 'azure', 'abyss'].includes(biome))) continue;
      side = -side;
      const o = beside(w, s, side, pole ? 1.3 : 1.5, 1.4);
      if (!o) continue;
      (pole ? p.poles : p.cairns).push({ ...o, k: rng.range(0.85, 1.2) });
      take(o.x, o.z, 1.2, 1.8);
    }
    // Lanterns on the last stretch before a place where people live, or where the dead go.
    if (wide)
      for (let s = 12; s < w.long - 8; s += 41) {
        const q = w.at(s);
        const biome = hf.biomeAt(q.x, q.z);
        const cold = biome === 'ghost';
        const lived = TOWNS.some((t) => Math.hypot(t.x - q.x, t.z - q.z) < t.r + 240) || SHRINES.some((t) => !t.sky && Math.hypot(t.x - q.x, t.z - q.z) < 90) || p.huts.some((t) => Math.hypot(t.x - q.x, t.z - q.z) < 60);
        if ((!lived && !cold) || biome === 'blade' || biome === 'sand') continue;
        const e = Math.round(s / 41) % 2 ? 1 : -1;
        for (const d of [0, 4, -4, 8]) {
          const o = beside(w, s + d, e, 0.95, 1.2) ?? beside(w, s + d, -e, 0.95, 1.2);
          if (!o || TOWNS.some((t) => Math.hypot(t.x - o.x, t.z - o.z) < t.r - 6) || p.lamps.some((l) => Math.hypot(l.x - o.x, l.z - o.z) < 26)) continue;
          p.lamps.push({ ...o, turn: o.turn - Math.PI / 2, cold });
          take(o.x, o.z, 1, 2);
          break;
        }
      }
  }
  return p;
}

/** A piece as a mirror shows it. Scaled by minus one it would be drawn inside out. */
const mirrored = (q: Pick<Piece, 'geo' | 'far'>): Pick<Piece, 'geo' | 'far'> => {
  const flip = (from: THREE.BufferGeometry) => {
    const g = (from.index ? from.clone() : mergeVertices(from)).scale(-1, 1, 1);
    const a = g.index!.array;
    for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]];
    return g;
  };
  return { geo: flip(q.geo), far: q.far && flip(q.far) };
};

const M = new THREE.Matrix4();
/** Names written once each on one sheet, and flat boards cut from it. */
class Names {
  private pos: number[] = [];
  private uv: number[] = [];
  private nor: number[] = [];
  private rows = new Map<string, number>();
  constructor(names: Iterable<string>, private ink: string, private size: { w: number; h: number }) {
    for (const n of names) if (!this.rows.has(n)) this.rows.set(n, this.rows.size);
  }
  /** A board `w` by `h` metres round a middle, seen from the front of `m`. */
  board(name: string, m: THREE.Matrix4, w: number, h: number) {
    const row = this.rows.get(name) ?? 0;
    const n = this.rows.size;
    const v = new THREE.Vector3();
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      v.set((x * w) / 2, (y * h) / 2, 0).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      v.set(0, 0, 1).transformDirection(m);
      this.nor.push(v.x, v.y, v.z);
      this.uv.push((x + 1) / 2, 1 - (row + (1 - y) / 2) / n);
    }
  }
  mesh() {
    const { w, h } = this.size;
    const c = document.createElement('canvas');
    [c.width, c.height] = [w, h * this.rows.size];
    const g = c.getContext('2d')!;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = this.ink;
    for (const [name, row] of this.rows) {
      const px = h * 0.74;
      g.font = `${px}px Marcellus, serif`;
      const wide = g.measureText(name).width;
      if (wide > w * 0.94) g.font = `${(px * w * 0.94) / wide}px Marcellus, serif`;
      g.fillText(name, w / 2, (row + 0.53) * h);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const mat = patch(new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.2, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'names', (s) => {
      // Gone before the letters are too small to be more than noise.
      s.fragmentShader = inject(s.fragmentShader, 'map_fragment', 'diffuseColor.a *= 1.0 - smoothstep(60.0, 95.0, length(vFogDir));');
    });
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    m.renderOrder = 1;
    return m;
  }
}

/** A pole with rags and a bell, to be found again when the wind has moved everything else. */
function poleGeo() {
  const b = new Builder();
  b.cyl(0.035, 0.055, 2.9, 7, { c: '#5a4636', c2: '#8a7258', p: [0, 1.25, 0], r: [0.04, 0, 0.03] });
  b.cyl(0.02, 0.02, 0.9, 5, { c: '#6a5442', p: [0.3, 2.42, 0], r: [0, 0, Math.PI / 2 - 0.08] });
  const rag = (x: number, y: number, w: number, h: number, c: string, c2: string) => {
    const g = new THREE.PlaneGeometry(w, h, 4, 5).translate(w / 2, -h / 2, 0);
    const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const [u, v] = [q.getX(i) / w, -q.getY(i) / h];
      // Frayed at the free end, hanging in a fold.
      q.setXYZ(i, q.getX(i), q.getY(i) * (0.82 + 0.18 * Math.cos(u * 9)) - u * u * h * 0.12, Math.sin(u * 5 + v * 2) * 0.05);
    }
    g.computeVertexNormals();
    b.add(g, { c, c2, p: [x, y, 0], sway: (px) => Math.max(0, px - x) * 0.3 });
  };
  rag(0.03, 2.5, 0.72, 0.5, '#8a1f1c', '#d2452f');
  rag(0.03, 1.95, 0.5, 0.34, '#c7a24a', '#efd58a');
  rag(0.02, 1.58, 0.4, 0.3, '#2c6f78', '#7fc4bf');
  b.cyl(0.03, 0.07, 0.12, 9, { c: '#9a7434', c2: '#e2bd6a', p: [0.68, 2.24, 0], sway: 0.02 });
  return b.build();
}

/** Sets up what `planWayside` found places for. */
export function placeWayside(world: World, plan: Plan, kit: Kit | null, lamps: { street: Kit | null; soul: Kit | null }) {
  const { places } = world;
  const rng = new Rng(616);
  const crowd = (k: Kit | null, name: string, mats: THREE.Matrix4[], reach: number, near?: number, turned = false) => {
    const q = k?.pieces.get(name);
    if (k && q && mats.length) places.crowds.push(new Crowd(world, turned ? mirrored(q) : q, k.mat, mats, reach, { near }));
  };
  /** Walls, floors and lights that come with a piece, wherever it stands. */
  const set = (k: Kit | null, name: string, list: Put[], reach: number, near?: number) => {
    const q = k?.pieces.get(name);
    if (!q) return;
    for (const o of list) world.heed(settle(q.notes, o.x, o.y, o.z, o.turn, o.k));
    crowd(k, name, list.map((o) => seat(o.x, o.y, o.z, o.turn, o.k)), reach, near);
  };
  // Stairs: every step is a floor of its own, so that feet find each one.
  const stairs: Record<string, THREE.Matrix4[]> = {};
  for (const s of plan.steps) {
    // Mirrored now and then, the same three look like many.
    const name = `${s.rough ? 'tread' : 'step'}${1 + Math.floor(rng.next() * 2.999)}${!s.rough && rng.chance(0.5) ? '~' : ''}`;
    (stairs[name] ??= []).push(seat(s.x, s.y, s.z, s.turn, new THREE.Vector3(s.wide * s.k, 1, s.rough ? s.k : Math.max(1, s.tread + 0.3))));
    const [fx, fz] = [Math.sin(s.turn), Math.cos(s.turn)];
    world.heed({ solids: [], lamps: [], plats: [{ x: s.x - (fx * s.tread) / 2, z: s.z - (fz * s.tread) / 2, hw: (s.rough ? 1.05 : 2.5) * s.wide, hd: s.tread / 2 + 0.04, rot: s.turn, y: s.y }] });
  }
  for (const [name, mats] of Object.entries(stairs)) crowd(kit, name.replace('~', ''), mats, name.startsWith('step') ? 460 : 170, 34, name.endsWith('~'));
  for (const s of plan.planks) world.heed({ solids: [], lamps: [], plats: [{ x: s.x, z: s.z, hw: 1.3 * s.wide, hd: 2.08, rot: s.turn, y: s.y }] });
  crowd(kit, 'planks', plan.planks.map((s) => seat(s.x, s.y, s.z, s.turn, new THREE.Vector3(s.wide, 1, 1.02), s.tilt)), 420, 40);

  // Signposts, each with a board for every way out.
  const post = kit?.pieces.get('signpost');
  const words = new Names(plan.signs.flatMap((s) => s.arms.map((a) => a.name)), '#fff1cc', { w: 768, h: 108 });
  const plaque = new Names(plan.gates.flatMap((g) => [g.into, g.out]), '#e9c476', { w: 1024, h: 200 });
  const boards: THREE.Matrix4[] = [];
  for (const s of plan.signs) {
    if (post) world.heed(settle(post.notes, s.x, s.y, s.z, s.turn));
    s.arms.forEach((a, i) => {
      // The board runs along its own +x, towards the place it names.
      const m = seat(s.x, s.y + 2.66 - i * 0.43, s.z, Math.atan2(-a.dz, a.dx), 1.2, 0, (hash2(i, Math.round(s.x)) - 0.5) * 0.06);
      boards.push(m);
      words.board(a.name, m.clone().multiply(M.makeTranslation(0.74, 0, 0.136)), 1.42, 0.2);
      words.board(a.name, m.clone().multiply(M.makeRotationY(Math.PI).setPosition(0.74, 0, 0.069)), 1.42, 0.2);
    });
  }
  crowd(kit, 'signpost', plan.signs.map((s) => seat(s.x, s.y, s.z, s.turn)), 260, 30);
  crowd(kit, 'pointer', boards, 200, 30);
  for (const g of plan.gates) for (const [name, turn] of [[g.into, 0], [g.out, Math.PI]] as const) plaque.board(name, seat(g.x, g.y, g.z, g.turn + turn, g.k).multiply(M.makeTranslation(0, 4.52, 0.095)), 2.72, 0.53);
  set(kit, 'landgate', plan.gates, 620, 60);
  if (kit)
    void document.fonts.load('48px Marcellus').catch(() => 0).then(() => {
      for (const n of [words, plaque]) world.group.add(n.mesh());
    });

  set(kit, 'resthut', plan.huts, 620, 60);
  set(kit, 'stele', plan.steles, 260, 30);
  set(kit, 'spirithouse', plan.houses, 240, 30);
  set(kit, 'cairn', plan.cairns, 220, 26);
  if (plan.poles.length) places.crowds.push(new Crowd(world, { geo: poleGeo() }, leafMat, plan.poles.map((o) => seat(o.x, o.y, o.z, o.turn + rng.range(-0.6, 0.6), o.k)), 260));
  set(lamps.street, 'streetlamp', plan.lamps.filter((l) => !l.cold), 420, 40);
  set(lamps.soul, 'soullamp', plan.lamps.filter((l) => l.cold), 420, 40);
}
