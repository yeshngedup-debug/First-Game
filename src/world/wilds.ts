import * as THREE from 'three';
import { clamp, hash2, smooth, TAU } from '../core/math';
import { LIGHTS, type Lamp, type Platform, type Solid } from './architecture';
import { GROVE, groveDepth, groveMat } from './grove';
import type { Heightfield } from './heightfield';
import type { Kit } from './models';
import { Crowd, seat } from './places';
import type { Vent } from './puffs';
import type { Shapes } from './sheets';
import type { World } from './world';

/** The oldest tree of the Elderwood, which can be climbed. */
export const ELDEST = { x: -1702, z: 1420, k: 7.6 };
const WOOD = { x: -1650, z: 1520, r: 345 };
/** Where the lake was struck, and froze before the water could fall back. */
export const SPLASH = { x: -1690, z: -1480 };

/** The deck stands this high on the trunk, in the measure the tree was grown in, and the trunk has its middle here. */
const DECK = 3.76;
const MIDDLE = { x: -0.1445, z: -0.0633 };
/** The way up it: how much each bracket climbs, and how far round the trunk the next one grows. */
const RISE = 0.6;
const ROUND = 0.3;
/** The hatch in the deck: a fifth of the circle, from where the sculptor began to count, with boards beyond it. */
const HATCH = (12 / 60) * TAU;
const RIM = { inner: 3.4, hatch: 6.9, outer: 8.4 };
/** How far a cap reaches out and falls away, for a toadstool 2.2 wide: metres out, metres above the top of its stem. */
const DOME: [number, number][] = [[0, 0.98], [0.3, 0.96], [0.62, 0.86], [0.98, 0.68], [1.34, 0.42], [1.68, 0.1], [1.96, -0.26], [2.2, -0.78]];
/** The caps of each kind: across, in front, height of the stem, radius. */
const CAPS: Record<string, [number, number, number, number][]> = {
  toadstool1: [[0, 0, 3.6, 2.2]],
  toadstool2: [[-0.2, -0.1, 2.3, 1.9], [2.04, 0.9, 1.25, 0.85]],
};

interface Giant { x: number; y: number; z: number; k: number; turn: number; kind: 'elder1' | 'elder2' }
interface Stool { x: number; y: number; z: number; k: number; turn: number; kind: string }
export interface Cap { x: number; y: number; z: number; r: number; stool: number }

/** The shape of a trunk, felt out by looking inwards from outside: how far it reaches in a direction, at a height. */
class Trunk {
  private tris: number[][] = [];
  constructor(geo: THREE.BufferGeometry) {
    const { position: p, aTree: t } = geo.attributes;
    const ix = geo.index!;
    for (let i = 0; i < ix.count; i += 3) {
      const v = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)];
      if (v.some((k) => t.getW(k) > 0.5 || Math.hypot(p.getX(k), p.getZ(k)) > 1.8) || Math.min(...v.map((k) => p.getY(k))) > 6) continue;
      this.tris.push(v.flatMap((k) => [p.getX(k), p.getY(k), p.getZ(k)]));
    }
  }
  /** `a` is 0 towards +z and a quarter turn towards +x. The foot spreads into roots; higher up boughs are left out. */
  reach(a: number, y: number, cx = 0, cz = 0) {
    const [dx, dz] = [Math.sin(a), Math.cos(a)];
    const most = y < 0.6 ? 1.35 : 0.9;
    let far = 0;
    for (const t of this.tris) {
      const cut: [number, number][] = [];
      for (let i = 0; i < 3; i++) {
        const [p, q] = [i * 3, ((i + 1) % 3) * 3];
        const [ya, yb] = [t[p + 1] - y, t[q + 1] - y];
        if (ya > 0 === yb > 0) continue;
        const f = ya / (ya - yb);
        cut.push([t[p] + (t[q] - t[p]) * f - cx, t[p + 2] + (t[q + 2] - t[p + 2]) * f - cz]);
      }
      if (cut.length < 2) continue;
      const [[ax, az], [bx, bz]] = cut;
      const [sa, sb] = [ax * dz - az * dx, bx * dz - bz * dx];
      if (sa > 0 === sb > 0) continue;
      const f = sa / (sa - sb);
      const r = (ax + (bx - ax) * f) * dx + (az + (bz - az) * f) * dz;
      if (r > far && r < most) far = r;
    }
    return far;
  }
  /** The middle of the trunk at a height, and how thick it is there. */
  ring(y: number) {
    let [cx, cz, r] = [0, 0, 0.5];
    for (let go = 0; go < 4; go++) {
      const near: number[] = [];
      let [sx, sz] = [0, 0];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        const d = this.reach(a, y, cx, cz) || r;
        near.push(d);
        sx += Math.sin(a) * d;
        sz += Math.cos(a) * d;
      }
      r = near.sort((p, q) => p - q)[8];
      cx += (sx / 16) * 0.9;
      cz += (sz / 16) * 0.9;
    }
    return { cx, cz, r };
  }
}

/** The Elderwood's giants and fungi, the stair up the oldest trunk, and the wave that stands frozen in the northern lake. */
export class Wilds {
  readonly giants: Giant[] = [];
  readonly stools: Stool[] = [];
  readonly caps: Cap[] = [];
  /** Nothing else grows on these spots. */
  readonly clear: [number, number, number][] = [];
  readonly vents: Vent[] = [];
  /** The middle of the deck round the oldest trunk, and which way it was turned. */
  readonly deck = new THREE.Vector3();
  readonly heart: THREE.Vector3;
  /** The brackets of the stair, from the ground up: where one steps on each. */
  readonly stair: THREE.Vector3[] = [];
  private turn = 0;
  private count = 0;
  private bouncing: { stool: number; t: number }[] = [];
  private rows: { mats: THREE.Matrix4[]; crowds: Crowd[]; first: THREE.Matrix4[] }[] = [];

  constructor(private w: World) {
    this.plant(w.hf);
    // Known before the tree itself has arrived, for what is put on the deck.
    const [old] = this.giants;
    this.deck.set(old.x + MIDDLE.x * old.k, old.y + DECK * old.k, old.z + MIDDLE.z * old.k);
    this.count = Math.floor((this.deck.y - RISE * 0.8 - (w.hf.at(old.x + 8, old.z) + 0.35)) / RISE) + 1;
    // The stair begins on the side people come from, a little round to where the roots make room for it.
    this.turn = 0 - HATCH + ROUND * (this.count - 1);
    const ice = w.hf.waterAt(SPLASH.x, SPLASH.z)?.level ?? w.hf.at(SPLASH.x, SPLASH.z);
    this.heart = new THREE.Vector3(SPLASH.x, ice, SPLASH.z);
    this.clear.push([SPLASH.x, SPLASH.z, 74]);
    for (const q of this.stools) if (q.kind !== 'glowcaps') this.vents.push({ x: q.x, y: q.y + 1.5 * q.k, z: q.z, n: 9, wide: 4 * q.k, tall: 2, rise: 5, life: 9, size: [0.035, 0.07], c: '#7dffe0', a: 0.9, drift: 2.5, glow: 3 });
    this.vents.push(
      { x: SPLASH.x, y: ice + 6, z: SPLASH.z, n: 90, wide: 46, tall: 14, rise: 3, life: 11, size: [0.05, 0.04], c: '#e4f6ff', a: 0.9, drift: 5, glow: 1.6 },
      { x: SPLASH.x, y: ice + 0.8, z: SPLASH.z, n: 16, wide: 40, tall: 0.6, rise: 0.8, life: 14, size: [9, 16], c: '#e8f3fa', a: 0.16, drift: 6 },
    );
  }

  /** Seeks a place for every giant, and for the toadstools that keep them company. */
  private plant(hf: Heightfield) {
    /** The lowest ground in a circle, so that nothing hangs over a hollow. */
    const low = (x: number, z: number, r: number) => Math.min(...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => hf.at(x + Math.cos((i * TAU) / 8) * r, z + Math.sin((i * TAU) / 8) * r)), hf.at(x, z));
    const { giants, stools, clear } = this;
    giants.push({ ...ELDEST, y: low(ELDEST.x, ELDEST.z, 6) - 0.2, turn: 0, kind: 'elder1' });
    for (let i = 1; i < 700 && giants.length < 27; i++) {
      const [a, r] = [i * 2.39996, WOOD.r * Math.sqrt(hash2(i, 3))];
      const [x, z] = [WOOD.x + Math.cos(a) * r, WOOD.z + Math.sin(a) * r];
      if (hf.biomeAt(x, z) !== 'elder' || hf.roadAt(x, z) < 15 || hf.slopeAt(x, z).ny < 0.86) continue;
      if ([0, 1, 2, 3, 4, 5].some((q) => hf.depthAt(x + Math.cos(q * 1.047) * 11, z + Math.sin(q * 1.047) * 11) > 0)) continue;
      // The oldest keeps the others at arm's length. The great boar sleeps in a hollow of its own.
      if (giants.some((q, n) => Math.hypot(q.x - x, q.z - z) < (n ? 58 : 74)) || Math.hypot(x + 1708, z - 1680) < 30 || Math.hypot(x + 1440, z - 1420) < 30) continue;
      giants.push({ x, y: low(x, z, 5) - 0.2, z, k: 5.6 + 1.7 * hash2(i, 7), turn: hash2(i, 11) * TAU, kind: hash2(i, 5) < 0.5 ? 'elder1' : 'elder2' });
    }
    for (const q of giants) clear.push([q.x, q.z, q.k * 1.9]);
    const free = (x: number, z: number, r: number) =>
      hf.roadAt(x, z) > r + 3 && hf.depthAt(x, z) <= 0 && hf.slopeAt(x, z).ny > 0.9 && stools.every((q) => q.kind === 'glowcaps' || Math.hypot(q.x - x, q.z - z) > r + 2.4 * q.k) && giants.every((q) => Math.hypot(q.x - x, q.z - z) > r + q.k * 1.15);
    const put = (kind: string, x: number, z: number, k: number, turn: number) => {
      const y = low(x, z, 0.5 * k);
      stools.push({ kind, x, y, z, k, turn });
      if (kind === 'glowcaps') return;
      clear.push([x, z, 2.6 * k + 0.6]);
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      for (const [cx, cz, h, r] of CAPS[kind]) this.caps.push({ x: x + (cx * c + cz * s) * k, y: y + h * k, z: z + (cz * c - cx * s) * k, r: r * k, stool: stools.length - 1 });
    };
    giants.forEach((q, i) => {
      if (i > 15) return;
      // One low enough to jump on, one it throws you up to, and small fry at their feet.
      for (let go = 0; go < 40; go++) {
        const a = hash2(i, go) * TAU;
        const [x, z] = [q.x + Math.sin(a) * (q.k * 1.35 + 5), q.z + Math.cos(a) * (q.k * 1.35 + 5)];
        const small = 0.95 + 0.3 * hash2(i, 21);
        if (!free(x, z, 2.6 * small)) continue;
        const b = a + (hash2(i, go + 50) < 0.5 ? 1 : -1) * 0.9;
        // By the oldest tree stands one as high as a house, and from there one can reach the deck.
        const big = i ? 1 + 0.5 * hash2(i, 23) : 2.3;
        const [bx, bz] = [x + Math.sin(b) * (3.6 + 2.6 * big), z + Math.cos(b) * (3.6 + 2.6 * big)];
        if (!free(bx, bz, 2.4 * big)) continue;
        put('toadstool2', x, z, small, a + 2);
        put('toadstool1', bx, bz, big, hash2(i, 25) * TAU);
        break;
      }
      for (let n = 0; n < 4; n++) {
        const a = hash2(i, 60 + n) * TAU;
        const [x, z] = [q.x + Math.sin(a) * q.k * (1.0 + 0.7 * hash2(i, 70 + n)), q.z + Math.cos(a) * q.k * (1.0 + 0.7 * hash2(i, 70 + n))];
        if (free(x, z, -1.5 - q.k * 0.4)) put('glowcaps', x, z, 0.8 + 1.1 * hash2(i, 80 + n), a);
      }
    });
  }

  raise(k: Kit, shapes: Shapes | null) {
    if (shapes) this.wood(k, shapes);
    this.fungi(k);
    this.splash(k);
  }

  private wood(k: Kit, shapes: Shapes) {
    const { w } = this;
    const mat = groveMat({ ...GROVE.camphor, a: '#d6ecc4', b: '#f6f0b8', bark: '#8f836c', limber: 0.45, moss: 24 });
    const solids: Solid[] = [];
    const plats: Platform[] = [];
    for (const kind of ['elder1', 'elder2'] as const) {
      const [geo, far] = [shapes.get(kind), shapes.get(`${kind}_mid`)];
      const mine = this.giants.filter((q) => q.kind === kind);
      if (!geo || !far) continue;
      const trunk = new Trunk(geo);
      const rings = [0.7, 1.5, 2.3, 3.1, 3.76, 4.4].map((y) => ({ y, ...trunk.ring(y) }));
      const roots = Array.from({ length: 18 }, (_, i) => ({ a: (i / 18) * TAU, r: trunk.reach((i / 18) * TAU, 0.13) }));
      for (const q of mine) {
        if (q === this.giants[0]) this.climb(k, trunk, q, plats, solids);
        const [c, s] = [Math.cos(q.turn), Math.sin(q.turn)];
        const spot = (x: number, z: number) => [q.x + (x * c + z * s) * q.k, q.z + (z * c - x * s) * q.k] as const;
        rings.forEach((o, i) => {
          const [x, z] = spot(o.cx, o.cz);
          const [y0, y1] = [i ? (rings[i - 1].y + o.y) / 2 : -0.2, i < 5 ? (o.y + rings[i + 1].y) / 2 : 5];
          solids.push({ x, z, hw: (o.r - 0.02) * q.k, hd: 0, rot: 0, y0: q.y + y0 * q.k, y1: q.y + y1 * q.k, free: true });
        });
        // The roots: low walls that run out from the foot.
        for (const o of roots)
          for (let r = o.r * q.k - 0.55; r > 0.62 * q.k; r -= 1) {
            const [x, z] = spot((Math.sin(o.a) * r) / q.k, (Math.cos(o.a) * r) / q.k);
            const g = w.hf.at(x, z);
            solids.push({ x, z, hw: 0.5, hd: 0, rot: 0, y0: g - 1, y1: g + 1.2 });
          }
      }
      const mats = mine.map((q) => seat(q.x, q.y, q.z, q.turn, q.k));
      w.places.crowds.push(new Crowd(w, { geo, far }, mat, mats, 2700, { near: 60, depth: groveDepth }));
    }
    w.heed({ solids, plats, lamps: [] });
  }

  /** Brackets of fungus wind up the oldest trunk to a hatch in the deck. */
  private climb(k: Kit, trunk: Trunk, q: Giant, plats: Platform[], solids: Solid[]) {
    const { w } = this;
    const y0 = this.deck.y;
    const lie: Record<string, THREE.Matrix4[]> = { bracket1: [], bracket2: [] };
    let a = HATCH - 0.2 + this.turn + Math.PI / 2;
    for (let i = 0; i < this.count; i++) {
      const y = y0 - RISE * (i + 0.85);
      const h = (y - q.y) / q.k;
      const o = trunk.ring(Math.max(h, 0.62));
      // Over a root it stands out as far as the root does, and its neighbours follow.
      const r = Math.max(...[-0.12, -0.06, 0, 0.06, 0.12].map((d) => trunk.reach(a + d, h, o.cx, o.cz)), o.r * 0.9) * q.k;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      const [x, z] = [q.x + o.cx * q.k + s * (r - 0.3), q.z + o.cz * q.k + c * (r - 0.3)];
      lie[i % 2 ? 'bracket1' : 'bracket2'].push(seat(x, y, z, a, 1 + 0.12 * hash2(i, 2)));
      const foot = new THREE.Vector3(x + s * 0.78, y + 0.08, z + c * 0.78);
      plats.push({ x: foot.x, z: foot.z, hw: 1.32, hd: 0, rot: 0, y: foot.y });
      this.stair.unshift(foot);
      // Out on the roots the circle is wider, and the brackets keep their distance.
      a -= Math.min(ROUND, 1.5 / (r + 0.48));
    }
    for (const [name, mats] of Object.entries(lie)) {
      const p = k.pieces.get(name);
      if (p) w.places.crowds.push(new Crowd(w, p, k.mat, mats, 520, { near: 55 }));
    }
    w.stand(k, 'eyrie', this.deck.x, y0, this.deck.z, this.turn, { far: 900, fine: 110, afloat: true });
    const N = 36;
    for (let i = 0; i < N; i++) {
      const b = ((i + 0.5) / N) * TAU;
      const a = b + this.turn + Math.PI / 2;
      for (const [r0, r1] of b < HATCH ? [[RIM.hatch, RIM.outer]] : [[RIM.inner, 6], [6, RIM.outer]])
        plats.push({ x: this.deck.x + Math.sin(a) * ((r0 + r1) / 2), z: this.deck.z + Math.cos(a) * ((r0 + r1) / 2), hw: r1 * Math.tan(Math.PI / N) + 0.02, hd: (r1 - r0) / 2 + 0.02, rot: a, y: y0 + 0.01 });
    }
    // The rail, with a gap for those who leave by the air.
    for (let i = 0; i < 24; i++) {
      if (i > 2 && i < 6) continue;
      const a = ((i + 0.5) / 24) * TAU + this.turn + Math.PI / 2;
      const R = RIM.outer - 0.18;
      solids.push({ x: this.deck.x + Math.sin(a) * R, z: this.deck.z + Math.cos(a) * R, hw: R * Math.tan(Math.PI / 24), hd: 0.08, rot: a, y0: y0 - 0.3, y1: y0 + 1, free: true });
    }
  }
  /** A spot on the deck: how far round from the hatch, 0 to 1, and how far from the trunk's middle. */
  onDeck(round: number, r: number): [number, number, number] {
    const a = round * TAU + this.turn + Math.PI / 2;
    return [this.deck.x + Math.sin(a) * r, this.deck.y + 0.02, this.deck.z + Math.cos(a) * r];
  }

  private fungi(k: Kit) {
    const { w } = this;
    const solids: Solid[] = [];
    const lamps: Lamp[] = [];
    for (const kind of ['toadstool1', 'toadstool2', 'glowcaps']) {
      const p = k.pieces.get(kind);
      const mine = this.stools.filter((q) => q.kind === kind);
      if (!p || !mine.length) continue;
      const mats = mine.map((q) => seat(q.x, q.y - 0.05, q.z, q.turn, q.k));
      const colors = mine.map((_, i) => new THREE.Color().setHSL(0.06 + 0.1 * hash2(i, 9), 0.5 * hash2(i, 13), 0.86 + 0.14 * hash2(i, 17)));
      const crowd = new Crowd(w, p, k.mat, mats, kind === 'glowcaps' ? 260 : 700, { near: kind === 'glowcaps' ? 34 : 70, colors });
      w.places.crowds.push(crowd);
      this.rows.push({ mats, crowds: [crowd], first: mats.map((m) => m.clone()) });
      mine.forEach((q, i) => {
        q.kind === kind && Object.assign(q, { row: this.rows.length - 1, at: i });
        if (kind === 'glowcaps') return void (i % 2 || lamps.push({ x: q.x, y: q.y + 0.6, z: q.z, r: 7, c: LIGHTS.teal }));
        const [c, s] = [Math.cos(q.turn), Math.sin(q.turn)];
        for (const [cx, cz, h, r] of CAPS[kind]) {
          const [x, z] = [q.x + (cx * c + cz * s) * q.k, q.z + (cz * c - cx * s) * q.k];
          const g = w.hf.at(x, z);
          solids.push({ x, z, hw: r * 0.17 * q.k, hd: 0, rot: 0, y0: g - 1, y1: q.y + (h - 0.5) * q.k });
        }
        lamps.push({ x: q.x, y: q.y + 2.2 * q.k, z: q.z, r: 11 * q.k, c: LIGHTS.teal });
      });
    }
    w.heed({ solids, plats: [], lamps });
  }

  /** The crown a stone the size of a hill threw up out of the lake, ice before it could fall back. */
  private splash(k: Kit) {
    const { w, heart } = this;
    const solids: Solid[] = [];
    // Its two gaps look towards the road and away from it.
    const turn = Math.atan2(250, 192);
    w.stand(k, 'splash', heart.x, heart.y, heart.z, turn, { far: 2600, fine: 170 });
    w.stand(k, 'splashdrops', heart.x, heart.y, heart.z, turn, { far: 420 });
    w.stand(k, 'iceheart', heart.x, heart.y, heart.z, 0.4, { far: 700 });
    const N = 60;
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N) * TAU;
      const gap = Math.min(...[0, Math.PI].map((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g)))));
      if (gap < 0.17) continue;
      const R = 45;
      solids.push({ x: heart.x + Math.sin(a + turn) * R, z: heart.z + Math.cos(a + turn) * R, hw: R * Math.tan(Math.PI / N) + 0.1, hd: 1.4, rot: a + turn, y0: heart.y - 1, y1: heart.y + 11 * smooth(0.12, 0.38, gap), free: true });
    }
    solids.push({ x: heart.x, z: heart.z, hw: 1.7, hd: 0, rot: 0, y0: heart.y - 1, y1: heart.y + 7, free: true });
    const spikes: THREE.Matrix4[] = [];
    for (let i = 0; i < 46; i++) {
      const [a, r] = [i * 2.39996, 66 + 10 * Math.sqrt(i * 4) * (0.8 + 0.4 * hash2(i, 31))];
      const [x, z] = [heart.x + Math.sin(a) * r, heart.z + Math.cos(a) * r];
      if (w.hf.roadAt(x, z) < 7 || w.hf.biomeAt(x, z) !== 'aurora' || w.hf.slopeAt(x, z).ny < 0.8) continue;
      const s = 0.7 + 1.1 * hash2(i, 33);
      const water = w.hf.waterAt(x, z);
      const y = water?.ice ? Math.max(water.level, w.hf.at(x, z)) : w.hf.at(x, z);
      spikes.push(seat(x, y, z, hash2(i, 35) * TAU, s));
      solids.push({ x, z, hw: 0.95 * s, hd: 0, rot: 0, y0: w.hf.at(x, z) - 1, y1: y + 3 * s });
    }
    const p = k.pieces.get('icespike');
    if (p) w.places.crowds.push(new Crowd(w, p, k.mat, spikes, 800, { near: 70 }));
    w.heed({ solids, plats: [], lamps: [{ x: heart.x, y: heart.y + 5.8, z: heart.z, r: 62, c: LIGHTS.pearl }] });
  }

  /** The cap somebody comes down on, if any, and how fast it throws them up again. */
  bounceAt(p: THREE.Vector3, fall: number, dt: number): { cap: Cap; v: number } | null {
    if (fall > -1) return null;
    for (const cap of this.caps) {
      const d = Math.hypot(p.x - cap.x, p.z - cap.z);
      if (d > cap.r * 0.97) continue;
      const k = cap.r / 2.2;
      const q = d / k;
      let i = 1;
      while (i < DOME.length - 1 && DOME[i][0] < q) i++;
      const [a, b] = [DOME[i - 1], DOME[i]];
      const top = cap.y + (a[1] + (b[1] - a[1]) * clamp((q - a[0]) / (b[0] - a[0]))) * k;
      if (p.y > top + 0.12 || p.y < top - 0.3 + fall * dt * 1.6) continue;
      p.y = top;
      // The wider the cap, the higher it throws: from six metres to twenty.
      return { cap, v: Math.sqrt(54 * (3 + 3.3 * cap.r)) };
    }
    return null;
  }
  /** Sets a toadstool trembling. */
  shake(cap: Cap) {
    this.bouncing = this.bouncing.filter((b) => b.stool !== cap.stool);
    this.bouncing.push({ stool: cap.stool, t: 0 });
  }

  update(dt: number) {
    for (const b of this.bouncing) {
      b.t += dt;
      const { row, at } = this.stools[b.stool] as Stool & { row: number; at: number };
      const own = this.rows[row];
      const dip = b.t > 1.5 ? 0 : 0.3 * Math.exp(-3.6 * b.t) * Math.cos(b.t * 15) * smooth(0, 0.04, b.t);
      const m = own.mats[at].copy(own.first[at]);
      m.scale(S.set(1 + dip * 0.4, 1 - dip, 1 + dip * 0.4));
      for (const c of own.crowds) c.stale();
    }
    this.bouncing = this.bouncing.filter((b) => b.t <= 1.5);
  }
}
const S = new THREE.Vector3();
