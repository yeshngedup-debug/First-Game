import * as THREE from 'three';
import { clamp, smooth } from '../core/math';
import { LIGHTS, type Lamp, type Platform, type Solid } from './architecture';
import type { Heightfield } from './heightfield';
import { MESA } from './layout';
import type { Kit } from './models';
import { Crowd } from './places';
import type { World } from './world';

/** What a piece needs: half its length along the gallery, and how much room it takes between the gallery and the rock. */
const SIZES: Record<string, { half: number; deep: number }> = {
  gateway: { half: 0, deep: 1.6 },
  twohall: { half: 4.35, deep: 4.75 },
  threehall: { half: 6.85, deep: 5.05 },
  landing: { half: 1.9, deep: 2.9 },
  landingl: { half: 1.9, deep: 2.9 },
  bellhouse: { half: 2.15, deep: 1.5 },
};
/** The way up: round the pillar by degrees, 0 looking south and 90 east, and how steeply it climbs to each stop. */
const WAY: { piece: keyof typeof SIZES; a: number; grade: number }[] = [
  { piece: 'gateway', a: 299, grade: 0 },
  { piece: 'twohall', a: 232, grade: 0.37 },
  { piece: 'landing', a: 195, grade: 0.37 },
  { piece: 'threehall', a: 247, grade: 0.37 },
  { piece: 'twohall', a: 275, grade: 0.37 },
  { piece: 'landingl', a: 305, grade: 0.37 },
  { piece: 'bellhouse', a: 236, grade: 0.37 },
  { piece: 'landing', a: 226, grade: 0 },
];
/** How far two ways on one landing keep from its middle: in along the edge, out along the rock. */
const ASIDE = 1.15;
/** A length of gallery as it was carved. */
const LONG = 3;
const RISE = 1.2;
const RAD = Math.PI / 180;

interface Stop { piece: string; x: number; y: number; z: number; turn: number; r: number }
interface Step { piece: 'walk' | 'steps' | 'stepsl'; x: number; y: number; z: number; turn: number; long: number; rise: number; more: number; dx: number; dz: number; /** The stop it leads to. */ to: number }
/** No trees where the stairs climb, nor on the summit. */
export const CLOISTER_CLEAR: [number, number, number][] = [...Array.from({ length: 10 }, (_, i): [number, number, number] => [MESA.x + Math.sin((190 + i * 13) * RAD) * 51, MESA.z + Math.cos((190 + i * 13) * RAD) * 51, 10]), [MESA.x, MESA.z, 11]];

/** Finds the way up the rock as it really stands: galleries that hug it, and halls wherever there is room for one. */
function plan(hf: Heightfield) {
  /** How far out the rock reaches at a height. */
  const rock = (a: number, y: number) => {
    const [s, c] = [Math.sin(a), Math.cos(a)];
    for (let r = 68; r > 16; r -= 0.25) if (hf.at(MESA.x + s * r, MESA.z + c * r) >= y) return r;
    return 16;
  };
  const place = (a: number, r: number) => [MESA.x + Math.sin(a) * r, MESA.z + Math.cos(a) * r] as const;
  const stops: Stop[] = [];
  const steps: Step[] = [];
  const legs: { nodes: { x: number; z: number }[]; y: number; rise: number; s: number }[] = [];
  /** Where one leg starts or ends, seen from the pillar: angle, distance out. */
  const end = (q: Stop, side: number, out: number) => {
    const { half } = SIZES[q.piece];
    const [s, c] = [Math.sin(q.turn), Math.cos(q.turn)];
    const [x, z] = [q.x - MESA.x + c * half * side + s * out, q.z - MESA.z - s * half * side + c * out];
    let a = Math.atan2(x, z);
    if (a < 0) a += Math.PI * 2;
    return { a, r: Math.hypot(x, z) };
  };
  const settle = (piece: string, about: number, y: number, fixed = false): Stop => {
    const { half, deep } = SIZES[piece];
    let [best, r, a] = [1e9, 0, about];
    // A hall is built where its long straight back finds rock from end to end, within a few steps of where it was meant to be.
    // Landings look a little further along the way that leaves them.
    const span = half > 3 || fixed ? half : 6;
    const roam = fixed || piece === 'bellhouse' || piece === 'gateway' ? 0 : 9;
    for (let go = -roam; go <= roam; go++) {
      let [near, far] = [1e9, 0];
      for (let k = -4; k <= 4; k++) {
        const off = (k / 4) * Math.atan(span / 45);
        const d = rock(about + go * RAD + off, y - 0.3) * Math.cos(off);
        [near, far] = [Math.min(near, d), Math.max(far, d)];
      }
      const cost = far - near + Math.abs(go) * 0.12;
      if (cost < best) [best, r, a] = [cost, far, about + go * RAD];
    }
    r += deep;
    const [x, z] = place(a, r);
    return { piece, x, y, z, turn: a, r };
  };
  const first = settle('gateway', WAY[0].a * RAD, hf.at(...place(WAY[0].a * RAD, 57)) + 0.7);
  first.y = hf.at(first.x, first.z) + 0.05;
  stops.push(first);
  for (let i = 1; i < WAY.length; i++) {
    const from = stops[i - 1];
    const { piece, a, grade } = WAY[i];
    const s = a > WAY[i - 1].a ? 1 : -1;
    // On a landing one arrives outside and leaves inside.
    const turns = (q: string) => q.startsWith('landing');
    // The first stair climbs out of a slope, so the ground may stand higher than its lowest treads.
    const foot = (d: number) => (i === 1 ? 1 - smooth(1, 8, d) : 0);
    const start = end(from, turns(from.piece) ? -SIDE(from.piece) : s, turns(from.piece) ? -ASIDE : 0);
    let y1 = from.y;
    let line: { x: number; z: number }[] = [];
    let to = from;
    // How long the way is decides how high it leads, and how high it leads where the rock is: twice round settles it.
    for (let go = 0; go < 4; go++) {
      to = settle(piece, a * RAD, y1, i === WAY.length - 1);
      const goal = end(to, turns(piece) ? -SIDE(piece) : -s, turns(piece) && i < WAY.length - 1 ? ASIDE : 0);
      const n = Math.max(6, Math.ceil(Math.abs(goal.a - start.a) * 90));
      const each = (Math.abs(goal.a - start.a) * 45) / n;
      const raw = Array.from({ length: n + 1 }, (_, k) => rock(start.a + ((goal.a - start.a) * k) / n, from.y + ((y1 - from.y) * k) / n - 0.3 + foot(k * each)) + 1.5);
      const wide = raw.map((_, k) => Math.max(...raw.slice(Math.max(0, k - 3), k + 4)));
      const soft = wide.map((_, k) => {
        const near = wide.slice(Math.max(0, k - 5), k + 6);
        return near.reduce((p, q) => p + q, 0) / near.length;
      });
      line = [];
      for (let k = 0; k <= n; k++) {
        const r = Math.max(soft[k], raw[k]);
        const [u, v] = [1 - smooth(0, turns(from.piece) ? 6 : 14, k * each), 1 - smooth(0, 14, (n - k) * each)];
        const [pu, pv] = [(start.r - r) * u, (goal.r - r) * v];
        const q = k === 0 ? start.r : k === n ? goal.r : Math.max(raw[k], r + (Math.abs(pu) > Math.abs(pv) ? pu : pv));
        const [x, z] = place(start.a + ((goal.a - start.a) * k) / n, q);
        line.push({ x, z });
      }
      const long = line.reduce((p, q, k) => p + (k ? Math.hypot(q.x - line[k - 1].x, q.z - line[k - 1].z) : 0), 0);
      y1 = from.y + long * grade;
    }
    to.y = y1;
    stops.push(to);
    // Cut into lengths, each as long as the next.
    const run = [0];
    for (let k = 1; k < line.length; k++) run.push(run[k - 1] + Math.hypot(line[k].x - line[k - 1].x, line[k].z - line[k - 1].z));
    const total = run[run.length - 1];
    const count = Math.max(1, Math.round(total / LONG));
    const rise = (y1 - from.y) / count;
    const nodes = Array.from({ length: count + 1 }, (_, k) => {
      const d = (k / count) * total;
      let j = 1;
      while (j < run.length - 1 && run[j] < d) j++;
      const t = clamp((d - run[j - 1]) / Math.max(1e-6, run[j] - run[j - 1]));
      return { x: line[j - 1].x + (line[j].x - line[j - 1].x) * t, z: line[j - 1].z + (line[j].z - line[j - 1].z) * t };
    });
    // Boards are straight and rocks are not: wherever one would come through the other the way gives, and then finds its curve again.
    for (let go = 0; go < 50; go++) {
      for (let k = 0; k < count; k++) {
        const [p, q] = [nodes[k], nodes[k + 1]];
        const long = Math.hypot(q.x - p.x, q.z - p.z);
        const [fx, fz] = [(-(q.z - p.z) / long) * s, ((q.x - p.x) / long) * s];
        const hit = [-0.12, 0.2, 0.5, 0.8, 1.12].some((t) => hf.at(p.x + (q.x - p.x) * t - fx * 1.32, p.z + (q.z - p.z) * t - fz * 1.32) > from.y + rise * (k + t) + 0.02 + foot((k + t) * LONG));
        if (hit) for (const i of [k, k + 1]) if (i && i < count) [nodes[i].x, nodes[i].z] = [nodes[i].x + fx * 0.14, nodes[i].z + fz * 0.14];
      }
      if (go < 40) {
        const old = nodes.map((q) => ({ ...q }));
        for (let k = 1; k < count; k++) [nodes[k].x, nodes[k].z] = [old[k].x * 0.7 + (old[k - 1].x + old[k + 1].x) * 0.15, old[k].z * 0.7 + (old[k - 1].z + old[k + 1].z) * 0.15];
      }
    }
    legs.push({ nodes, y: from.y, rise, s });
  }
  // Where the way turns back above itself, the flight below has to come out from under the one above.
  legs.forEach((low, i) => {
    const up = legs[i + 1];
    if (!up || up.s === low.s) return;
    const last = low.nodes.length - 1;
    for (let go = 0; go < 14; go++)
      for (let k = Math.max(1, last - 7); k < last; k++) {
        const q = low.nodes[k];
        let near = 1e9;
        up.nodes.slice(1).forEach((b, j) => {
          const a = up.nodes[j];
          if (up.y + up.rise * j - (low.y + low.rise * k) > 4.2) return;
          const [ex, ez] = [b.x - a.x, b.z - a.z];
          const t = clamp(((q.x - a.x) * ex + (q.z - a.z) * ez) / (ex * ex + ez * ez));
          near = Math.min(near, Math.hypot(q.x - a.x - ex * t, q.z - a.z - ez * t));
        });
        const d = Math.hypot(q.x - MESA.x, q.z - MESA.z);
        if (near < 2.35) [q.x, q.z] = [q.x + ((q.x - MESA.x) / d) * 0.2, q.z + ((q.z - MESA.z) / d) * 0.2];
      }
  });
  for (const [i, { nodes, y, rise, s }] of legs.entries()) {
    const count = nodes.length - 1;
    let was: number | null = null;
    for (let k = 0; k < count; k++) {
      const [p, q] = [nodes[k], nodes[k + 1]];
      const long = Math.hypot(q.x - p.x, q.z - p.z);
      const [dx, dz] = [(q.x - p.x) / long, (q.z - p.z) / long];
      const turn = Math.atan2(-dz * s, dx * s);
      const bend = was === null ? 0.12 : Math.abs(Math.atan2(Math.sin(turn - was), Math.cos(turn - was)));
      was = turn;
      steps.push({ piece: rise < 0.12 ? 'walk' : s > 0 ? 'steps' : 'stepsl', x: (p.x + q.x) / 2, y: y + rise * k, z: (p.z + q.z) / 2, turn, long, rise: rise < 0.12 ? 0 : rise, more: Math.min(0.9, 0.06 + 2 * bend), dx, dz, to: i + 1 });
    }
  }
  return { stops, steps };
}
/** Which side of a landing is closed. */
const SIDE = (piece: string) => (piece === 'landing' ? -1 : 1);

/** The Hanging Cloister: three halls and a bell on beams let into a cliff, plank stairs between them, and a wind at the top that carries on. */
export class Cloister {
  readonly stops: Stop[];
  readonly steps: Step[];
  /** Under the bell. */
  readonly bell = new THREE.Vector3();
  /** The most level ground on top of the rock. */
  readonly summit: [number, number];
  private bronze: THREE.Object3D | null = null;
  private log: THREE.Object3D[] = [];
  private rung = 1e9;
  private struck = true;
  private onStrike: (() => void) | null = null;

  constructor(private w: World) {
    const { stops, steps } = plan(w.hf);
    this.stops = stops;
    this.steps = steps;
    let best = -1e9;
    this.summit = [MESA.x, MESA.z];
    for (let i = 0; i < 200; i++) {
      const [a, r] = [i * 2.39996, Math.sqrt(i / 200) * 15];
      const [x, z] = [MESA.x + Math.cos(a) * r, MESA.z + Math.sin(a) * r];
      const round = [0, 1, 2, 3, 4, 5].map((k) => w.hf.at(x + Math.cos(k * 1.047) * 4, z + Math.sin(k * 1.047) * 4));
      const good = w.hf.at(x, z) - 3 * (Math.max(...round) - Math.min(...round));
      if (good > best) [best, this.summit] = [good, [x, z]];
    }
    const b = stops[stops.length - 2];
    this.bell.set(b.x + Math.sin(b.turn) * 2.98, b.y, b.z + Math.cos(b.turn) * 2.98);
  }

  /** A spot by one of the stops, so many metres across and in front of the middle of its gallery. */
  at(stop: number, across: number, front: number): [number, number, number] {
    const q = this.stops[stop];
    const [s, c] = [Math.sin(q.turn), Math.cos(q.turn)];
    return [q.x + c * across + s * front, q.y + 0.03, q.z - s * across + c * front];
  }

  raise(k: Kit, pavilion: Kit | null) {
    const { w } = this;
    const next = this.steps[0];
    // The gate stands before the first stair, its sign to whoever comes up, wherever both its feet find level ground.
    const foot = [next.x - (next.dx * next.long) / 2, next.z - (next.dz * next.long) / 2];
    let [low, gx, gy, gz, facing] = [1e9, 0, 0, 0, 0];
    for (let back = 1.6; back < 11; back += 0.4)
      for (let side = -5; side <= 5; side += 0.5) {
        const [x, z] = [foot[0] - next.dx * back + next.dz * side, foot[1] - next.dz * back - next.dx * side];
        const turn = Math.atan2(x - foot[0], z - foot[1]);
        const feet = [-1, 1].flatMap((s) => [-0.6, 0.6].map((f) => w.hf.at(x + s * 1.75 * Math.cos(turn) + f * Math.sin(turn), z - s * 1.75 * Math.sin(turn) + f * Math.cos(turn))));
        const cost = 2 * (Math.max(...feet) - Math.min(...feet)) + 0.12 * back + 0.05 * Math.abs(side) + (w.hf.roadAt(x, z) < 3.6 ? 9 : 0);
        if (cost < low) [low, gx, gy, gz, facing] = [cost, x, Math.min(...feet), z, turn];
      }
    w.stand(k, 'gateway', gx, gy + 0.05, gz, facing, { far: 420, fine: 60 });
    for (const q of this.stops.slice(1)) w.stand(k, q.piece, q.x, q.y, q.z, q.turn, { far: 1500, fine: 130, afloat: true });
    const lie: Record<string, THREE.Matrix4[]> = { walk: [], steps: [], stepsl: [], walklamp: [] };
    const [T, S, Q, UP] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0)];
    const solids: Solid[] = [];
    const plats: Platform[] = [];
    const lamps: Lamp[] = [];
    this.steps.forEach((q, i) => {
      const [fx, fz] = [Math.sin(q.turn), Math.cos(q.turn)];
      const long = q.long + q.more;
      // Boards that overlap at a bend must not lie at one height.
      lie[q.piece].push(new THREE.Matrix4().compose(T.set(q.x, q.y + (i % 2) * 0.012, q.z), Q.setFromAxisAngle(UP, q.turn), S.set(long / LONG, q.rise ? q.rise / RISE : 1, 1)));
      const over = (q.rise * q.more) / 2 / q.long;
      plats.push({ x: q.x - fx * 0.175, z: q.z - fz * 0.175, hw: 1.13, hd: long / 2, rot: Math.atan2(-q.dx, -q.dz), y: q.y + 0.02 - over, ...(q.rise && { rise: q.rise + over * 2 }) });
      solids.push({ x: q.x + fx * 0.88, z: q.z + fz * 0.88, hw: long / 2, hd: 0.08, rot: q.turn, y0: q.y - 0.2, y1: q.y + q.rise + 0.95, free: true });
      // Where the rock is within reach it is a wall; beside another flight there is none.
      if (w.hf.at(q.x - fx * 2.4, q.z - fz * 2.4) > q.y) {
        solids.push({ x: q.x - fx * 1.6, z: q.z - fz * 1.6, hw: q.long / 2 + 0.1, hd: 0.22, rot: q.turn, y0: q.y - 0.2, y1: q.y + q.rise + 2.2, free: true });
        if (i % 5 === 2) {
          const y = q.y + q.rise / 2;
          lie.walklamp.push(new THREE.Matrix4().compose(T.set(q.x, y, q.z), Q, S.setScalar(1)));
          lamps.push({ x: q.x - fx * 0.35, y: y + 2.02, z: q.z - fz * 0.35, r: 9, c: LIGHTS.warm });
        }
      }
    });
    w.heed({ solids, plats, lamps });
    for (const [name, mats] of Object.entries(lie)) {
      const p = k.pieces.get(name);
      if (p && mats.length) w.places.crowds.push(new Crowd(w, p, k.mat, mats, 620, { near: 60 }));
    }
    const b = this.stops[this.stops.length - 2];
    const hang = (name: string, across: number, up: number) => {
      const [x, z] = [this.bell.x + Math.cos(b.turn) * across, this.bell.z - Math.sin(b.turn) * across];
      const m = w.stand(k, name, x, b.y + up, z, b.turn, { far: 320, fine: 60, notes: false });
      if (m) m.userData.home = [x, b.y + up, z, across];
      return m;
    };
    this.bronze = hang('cloudbell', 0, 2.86);
    this.log = [hang('striker', -1.29, 1.45), hang('bellrope', -1.59, 2.45), hang('bellrope', -0.99, 2.45)].filter((m): m is NonNullable<typeof m> => !!m);
    const [x, z] = this.summit;
    if (pavilion) w.stand(pavilion, 'pavilion', x, w.hf.at(x, z) - 0.15, z, 226 * RAD, { far: 900 });
  }

  /** Draws the log back and lets it go; `then` when it meets the bell. */
  ring(then: () => void) {
    this.rung = 0;
    this.struck = false;
    this.onStrike = then;
  }

  update(dt: number) {
    if (this.rung > 14) return;
    this.rung += dt;
    const t = this.rung;
    // Back for half a second, forward faster and faster, then to rest in ever smaller swings.
    const HIT = 0.95;
    if (t >= HIT && !this.struck) {
      this.struck = true;
      this.onStrike?.();
    }
    const out = t < 0.6 ? -0.46 * smooth(0, 0.6, t) : t < HIT ? -0.46 + 0.64 * ((t - 0.6) / (HIT - 0.6)) ** 2 : 0.18 * Math.exp(-(t - HIT) * 0.7) * Math.cos((t - HIT) * 3.1) * Math.min(1, 0.4 + (t - HIT));
    const turn = this.stops[this.stops.length - 2].turn;
    const [ax, az] = [Math.cos(turn), -Math.sin(turn)];
    const lean = Math.asin(clamp(out, -0.9, 0.9));
    this.log.forEach((m, i) => {
      const [x, y, z] = m.userData.home;
      // The ropes turn about the beam; the log stays level between them.
      if (i) m.rotation.z = lean;
      else m.position.set(x + ax * out, y + 1 - Math.cos(lean), z + az * out);
      m.updateMatrix();
      m.updateMatrixWorld(true);
    });
    if (this.bronze) {
      this.bronze.rotation.z = t < HIT ? 0 : 0.055 * Math.exp(-(t - HIT) * 0.32) * Math.sin((t - HIT) * 2.6);
      this.bronze.updateMatrix();
      this.bronze.updateMatrixWorld(true);
    }
  }
}
