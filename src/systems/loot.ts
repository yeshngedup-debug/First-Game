import * as THREE from 'three';
import { clamp, lerp, rnd, smooth, TAU } from '../core/math';
import { ITEMS, rarity, WORTH } from '../data/content';
import type { Game } from '../game';
import type { Crop, CropKind } from '../world/crops';
import { treasures } from '../world/spoils';
import { Gleam } from './gleam';

/** Seconds: how long a thing is in the air before it hangs still, and how long a wisp of qi winds upwards. */
const LEAP = 0.52, WIND = 0.6;
/** Between one thing and the next. */
const BEAT = 0.055;
/** So many of one kind are drawn at once, and so many things in all. Whatever is more goes straight into the bag. */
const EACH = 24, ALL = 80;
const JADE = '#7ff0d0', BLOOD = '#ff4a62';

interface Orb {
  id: string;
  n: number;
  /** Seconds since it came loose; below 0 it still waits inside. */
  t: number;
  from: THREE.Vector3;
  /** Where it hangs. For a wisp: where the body is that it leaves. */
  perch: THREE.Vector3;
  /** The ground below that. */
  floor: number;
  leap: number;
  /** When it sets off for the hero, and how long it takes. */
  go: number;
  fly: number;
  /** How high it is thrown, and how far round it comes. */
  arc: number;
  bend: number;
  /** Its own number between 0 and 1. */
  own: number;
  size: number;
  rank: number;
  wisp: boolean;
  dark: boolean;
  told: boolean;
  /** Out of a chest: it shines more. */
  prize: boolean;
  /** Where it was when it set off. */
  off?: THREE.Vector3;
}
/** The light out of a chest. */
interface Open {
  p: THREE.Vector3;
  t: number;
}
const A = new THREE.Vector3();
const B = new THREE.Vector3();
const C = new THREE.Vector3();
const E = new THREE.Vector3();
const O = new THREE.Object3D();
const TINT = new THREE.Color();

/**
 * What a fallen beast or an opened chest gives. Qi leaves the body in wisps. Things leap out, hang turning where they can be seen,
 * and then go to the hero one after another. Every place is told by the time alone, so nothing gets stuck, however fast the hero is.
 */
export class Loot {
  private orbs: Orb[] = [];
  private kinds = {} as Record<string, { layers: THREE.InstancedMesh[]; n: number }>;
  private gleam: Gleam;
  private opened: Open[] = [];
  /** How much later the next thing comes out than the first of this moment. */
  private lag = 0;
  private turn = rnd.range(0, TAU);
  private quiet = 0;
  private clock = 0;
  constructor(private g: Game, crops: Record<CropKind, Crop>) {
    for (const [id, parts] of Object.entries(treasures(crops))) {
      this.kinds[id] = {
        n: 0,
        layers: parts.map(({ mat, geo }) => {
          const m = new THREE.InstancedMesh(geo, mat, EACH);
          m.frustumCulled = m.visible = false;
          m.count = 0;
          g.scene.add(m);
          return m;
        }),
      };
    }
    this.gleam = new Gleam(g.scene);
  }

  /** Something gives up `n` of `id`. `wide`: how far out its body reaches. `dark`: its qi has to be cleansed on the way. */
  drop(at: THREE.Vector3, id: string, n: number, wide = 0.5, dark = false) {
    if (id === 'qi') {
      const k = clamp(Math.round(4 + wide * 3), 5, 14);
      for (let i = 0; i < k; i++) {
        const o = this.make(id, n / k, at);
        if (!o) continue;
        Object.assign(o, { t: -i * 0.028, go: WIND, own: i / k, arc: 1 + wide * 0.5, size: 0.35 + wide * 0.75, dark, fly: rnd.range(0.4, 0.55) });
        o.perch.copy(at);
      }
      return;
    }
    const { world } = this.g;
    for (const part of this.share(n)) {
      const o = this.make(id, part, at);
      if (!o) continue;
      // Each a little further round than the last, so that they never lie in one another.
      this.turn += 2.4;
      const r = 0.75 + wide * 0.8 + rnd.range(0, 0.7);
      let [x, z] = [at.x + Math.cos(this.turn) * r, at.z + Math.sin(this.turn) * r];
      let y = world.ground(x, z, at.y + 1);
      // Not into a hillside.
      if (y > at.y + 1.4) [x, z, y] = [at.x, at.z, world.ground(at.x, at.z, at.y + 1)];
      // What is won in the sky stays in the sky.
      const high = at.y - y > 7 + wide * 2;
      o.floor = high ? -1e9 : y;
      o.perch.set(x, high ? at.y - 0.4 : y + 0.74 + 0.12 * o.own, z);
      o.arc = 0.75 + wide * 0.25 + rnd.range(0, 0.4);
      o.t = -this.lag;
      o.go = LEAP + 0.5 + o.rank * 0.16;
      this.lag += BEAT;
    }
  }
  /** Out of an open chest, one by one into a fan above it, the best of them at the top. */
  spill(at: THREE.Vector3, list: [string, number][]) {
    const orbs: Orb[] = [];
    for (const [id, n] of list) for (const part of this.share(n)) {
      const o = this.make(id, part, at);
      if (o) orbs.push(o);
    }
    this.opened.push({ p: at.clone(), t: 0 });
    // The best goes to the middle, the rest to its left and right in turn.
    orbs.sort((a, b) => b.rank - a.rank || (WORTH[b.id] ?? 0) - (WORTH[a.id] ?? 0));
    const k = orbs.length, row: Orb[] = [];
    orbs.forEach((o, i) => (i % 2 ? row.push(o) : row.unshift(o)));
    // Across the picture, whichever way the hero stands.
    A.setFromMatrixColumn(this.g.cam.cam.matrixWorld, 0).setY(0).normalize();
    const step = Math.min(0.44, 2.4 / Math.max(1, k - 1));
    row.forEach((o, i) => {
      const a = (i - (k - 1) / 2) * step, r = 1.35 + k * 0.05;
      o.perch.copy(at).addScaledVector(A, Math.sin(a) * r).setY(at.y + 1.02 + Math.cos(a) * r * 0.82);
      o.floor = -1e9;
      o.prize = true;
      o.arc = 0.1;
      o.leap = 0.62;
      o.t = -0.2 - i * 0.07;
      o.go = 0.62 + 0.75;
    });
  }
  /** Whole things only, and never one lost. */
  private share(n: number) {
    n = Math.floor(n);
    const k = n <= 3 ? n : Math.min(7, 3 + Math.floor(Math.log2(n / 3)));
    return Array.from({ length: k }, (_, i) => Math.floor(n / k) + (i < n % k ? 1 : 0));
  }
  private make(id: string, n: number, at: THREE.Vector3): Orb | null {
    if (this.orbs.length >= ALL || (id !== 'qi' && this.orbs.filter((o) => o.id === id).length >= EACH)) {
      this.collect(id, n);
      return null;
    }
    const wisp = id === 'qi';
    const o: Orb = {
      id, n, t: 0, from: at.clone(), perch: new THREE.Vector3(), floor: -1e9, leap: LEAP, go: 1, fly: 0.45, arc: 0.8, bend: rnd.range(0.5, 1.1) * (rnd.chance(0.5) ? 1 : -1),
      own: rnd.next(), size: wisp ? 1 : 1.38 * (1 + 0.07 * Math.min(4, Math.log2(n))), rank: rarity(id), wisp, dark: false, told: false, prize: false,
    };
    this.orbs.push(o);
    return o;
  }
  private collect(id: string, n: number) {
    if (id === 'qi') this.g.state.gainQi(n);
    else this.g.state.add(id, n);
  }
  /** Everything on its way arrives now: the game is being left. */
  flush() {
    for (const o of this.orbs.splice(0)) this.collect(o.id, o.n);
  }

  private heart(out: THREE.Vector3) {
    const p = this.g.player;
    return out.copy(p.pos).setY(p.pos.y + (p.mode === 'sit' ? 0.7 : 1.12));
  }
  /** Before it sets off: where it is, `t` seconds after it came loose. */
  private rest(o: Orb, t: number, out: THREE.Vector3) {
    if (o.wisp) {
      // Winding upwards about the body, wide at first, then closer.
      const k = clamp(t / WIND), a = o.own * TAU + 4.2 * k ** 0.8, r = o.size * (0.25 + 0.95 * Math.sin(Math.PI * Math.min(1, k * 0.9 + 0.08)));
      return out.set(o.perch.x + Math.cos(a) * r, o.perch.y - 0.35 + (0.35 + 1.25 * o.arc * (0.75 + 0.5 * ((o.own * 7) % 1))) * k * (1.7 - 0.7 * k), o.perch.z + Math.sin(a) * r);
    }
    if (t <= 0) return out.copy(o.from);
    const k = Math.min(1, t / o.leap), e = 1 - (1 - k) ** 2.6;
    out.lerpVectors(o.from, o.perch, e);
    out.y += Math.sin(Math.PI * k) * o.arc;
    const s = t - o.leap;
    // It comes down faster than it stops: it dips, and springs back.
    if (s > 0) out.y += -((Math.PI * o.arc) / (o.leap * 13)) * Math.exp(-6.5 * s) * Math.sin(13 * s) + 0.035 * Math.min(1, s * 2) * Math.sin(s * 2.7);
    return out;
  }
  private where(o: Orb, t: number, out: THREE.Vector3) {
    if (t < o.go) return this.rest(o, t, out);
    const from = (o.off ??= this.rest(o, o.go, new THREE.Vector3()));
    const to = this.heart(E);
    const x = Math.min(1, (t - o.go) / o.fly);
    // It draws back a little first, and comes in fast.
    const k = o.wisp ? x ** 1.7 : x * x * (2 * x - 1);
    const d = Math.max(0.01, Math.hypot(to.x - from.x, to.z - from.z)), side = (o.bend * Math.min(1, d / 4)) / d;
    // By way of a point beside the straight line and above it.
    const [mx, my, mz] = [lerp(from.x, to.x, 0.45) - (to.z - from.z) * side, Math.max(from.y, to.y) + 0.55, lerp(from.z, to.z, 0.45) + (to.x - from.x) * side];
    const [a, b, c] = [(1 - k) * (1 - k), 2 * k * (1 - k), k * k];
    return out.set(a * from.x + b * mx + c * to.x, a * from.y + b * my + c * to.y, a * from.z + b * mz + c * to.z);
  }

  update(dt: number) {
    const { g, gleam } = this;
    this.clock += dt;
    this.lag = 0;
    this.quiet -= dt;
    let landed = 0, sounded = false;
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      const before = o.t;
      o.t += dt;
      if (!o.wisp && before <= 0 && o.t > 0 && !sounded) {
        sounded = true;
        g.audio.play('toss');
      }
      if (before < o.go && o.t >= o.go) {
        // The further the hero is by now, the longer it is on the way.
        o.off = this.rest(o, o.go, new THREE.Vector3());
        o.fly = clamp(o.fly - 0.1 + o.off.distanceTo(this.heart(A)) * 0.016, 0.34, 0.85);
      }
      if (!o.wisp && !o.told && o.t >= o.leap) {
        o.told = true;
        landed = Math.max(landed, 1 + o.rank);
        if (o.floor > -1e8) g.vfx.ring(A.set(o.perch.x, o.floor + 0.1, o.perch.z), ITEMS[o.id].color, 0.7 + o.rank * 0.35, 0.4);
        if (o.rank) g.vfx.burst(o.perch, ITEMS[o.id].color, { n: 5 + o.rank * 5, speed: 1.8, size: 0.12, life: 0.6, grav: -0.1 });
      }
      if (o.t < o.go + o.fly) continue;
      this.orbs.splice(i, 1);
      this.collect(o.id, o.n);
      this.heart(A);
      g.vfx.burst(A, o.wisp ? '#a9f5df' : ITEMS[o.id].color, { n: o.wisp ? 2 : 6, speed: 2.4, size: 0.18, life: 0.32 });
      if (o.rank > 1) g.vfx.ring(A, ITEMS[o.id].color, 1.1, 0.35);
      if (this.quiet > 0) continue;
      g.audio.play(o.wisp ? 'pickup' : 'gain');
      this.quiet = o.wisp ? 0.09 : 0.035;
    }
    if (landed > 2) g.audio.play('rare');
    for (const q of [...this.opened]) if ((q.t += dt) > 2.1) this.opened.splice(this.opened.indexOf(q), 1);
    if (this.orbs.length + this.opened.length || this.gleaming) this.draw();
    this.gleaming = this.orbs.length + this.opened.length > 0;
    gleam.end();
  }
  private gleaming = false;

  private draw() {
    const { gleam } = this;
    gleam.begin();
    for (const k of Object.values(this.kinds)) k.n = 0;
    for (const o of this.orbs) {
      if (o.t < 0) continue;
      this.where(o, o.t, B);
      const off = clamp((o.t - o.go) / o.fly);
      if (o.wisp) {
        const k = clamp(o.t / WIND), c = TINT.copy(gleam.hueOf(o.dark ? BLOOD : JADE));
        if (o.dark) c.lerp(gleam.hueOf(JADE), smooth(0.1, 0.9, k * 0.5 + off * 0.5));
        const a = smooth(0, 0.18, k) * (1 - 0.4 * off);
        gleam.light('spark', B, 0.17 * (1 - 0.35 * off), 0.17 * (1 - 0.35 * off), a, c, o.own);
        gleam.ribbon((i, out) => this.where(o, Math.max(0, o.t - i * 0.019), out), 0.05, a * 0.85, c);
        continue;
      }
      const c = gleam.hueOf(ITEMS[o.id].color);
      const up = clamp(o.t / o.leap), big = o.size * smooth(0, 0.35, up) * (1 - 0.72 * off ** 2.2);
      // It tumbles as it is thrown, stands up as it stops, and spins as it goes.
      const wild = (1 - up) ** 1.5;
      O.position.copy(B);
      O.rotation.set(wild * 5 * (o.own - 0.5) + 0.1, o.own * TAU + this.clock * 1.5 + off * off * 9 + wild * 4, wild * 7 * (((o.own * 5) % 1) - 0.5) + 0.12);
      O.scale.setScalar(Math.max(0.001, big));
      O.updateMatrix();
      const kind = this.kinds[o.id];
      if (kind.n < EACH) {
        for (const m of kind.layers) m.setMatrixAt(kind.n, O.matrix);
        kind.n++;
      }
      const calm = smooth(0.7, 1, up) * (1 - smooth(0, 0.35, off));
      gleam.light('halo', B, (0.5 + 0.1 * o.rank) * big, (0.5 + 0.1 * o.rank) * big, 0.46 + 0.13 * o.rank + (o.prize ? 0.17 : 0), c, o.own);
      if (o.floor > -1e8 && calm > 0) {
        A.set(B.x, o.floor + 0.09, B.z);
        gleam.light('pool', A, 0.5 + 0.12 * o.rank, 0, calm * (0.5 + 0.12 * o.rank), c, o.own);
        if (o.rank) gleam.light('shaft', A, 0.1 + 0.07 * o.rank, 1.1 + 1.25 * o.rank, calm * (0.12 + 0.24 * o.rank), c, o.own);
      }
      const pull = Math.max(off > 0 ? smooth(0, 0.25, off) : 0, o.t < o.leap + 0.2 ? 0.5 * smooth(0, 0.2, up) * (1 - smooth(o.leap, o.leap + 0.2, o.t)) : 0);
      gleam.ribbon((i, out) => this.where(o, Math.max(0, o.t - i * 0.013), out), 0.05 + 0.02 * o.rank, pull * 0.9, c);
    }
    for (const q of this.opened) {
      const a = smooth(0.05, 0.3, q.t) * (1 - smooth(1.1, 2.1, q.t)), c = gleam.hueOf('#ffd070');
      gleam.light('rays', q.p, 1.5, 3.5, a, c, q.p.x % 1);
      gleam.light('halo', q.p, 1.5, 1.1, a * 0.58, c);
    }
    for (const k of Object.values(this.kinds)) for (const m of k.layers) {
      m.count = k.n;
      m.visible = k.n > 0;
      if (k.n) m.instanceMatrix.needsUpdate = true;
    }
  }
}
