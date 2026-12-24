import * as THREE from 'three';
import { clamp, damp, lerp, reach as within, short, smooth } from '../core/math';
import type { BeastAnim } from './beasts';
import type { BoneDef, Rig } from './rig';

/** The bones a prowling beast needs. The first is the root. */
export const PROWL_BONES = ['root', 'chest', 'neck', 'head', 'jaw', 'earL', 'earR', ...['F', 'B'].flatMap((e) => ['L', 'R'].flatMap((s) => ['u', 'l', 'p'].map((n) => n + e + s))), 't0', 't1', 't2'];

const TAU = Math.PI * 2;
const { sin, cos, atan2, hypot, abs, max, min } = Math;
/** Shortest way round to an angle. */
const wrap = (a: number) => a - TAU * Math.round(a / TAU);
/** From an angle to another by the share k, the shortest way round. */
const near = (a: number, b: number, k: number) => b + wrap(a - b) * (1 - k);
/** 0 to 1 and back as t runs from 0 to 1. */
const arc = (t: number) => (t > 0 && t < 1 ? sin(t * Math.PI) : 0);

/** How one kind of animal differs from a wolf. Everything is told in wolves: a gait of size 0.5 has legs half as long. */
export interface Gait {
  /** Length of its legs against a wolf's. */
  size?: number;
  /** How it fights: springs, gores, throws fire, rears and stamps, or strikes with its paws. And how it does when it brings its weight down, if that is another way. */
  blow?: 'leap' | 'gore' | 'cast' | 'stamp' | 'cuff';
  slam?: 'stamp' | 'cuff';
  /** How far it may trot and gallop, how much its back bends, and how long its strides are. */
  trot?: number;
  gallop?: number;
  flex?: number;
  long?: number;
  /** How far the heels roll, and how high the feet are lifted. */
  roll?: number;
  high?: number;
  /** From wrist and hock to where the weight rests, forward. */
  toe?: [number, number];
  /** Half as thick as it is wide, for lying on its side; or how far it sinks when it dies on its belly. */
  lie?: number;
  sink?: number;
  /** Turns of the tail: at rest, for a trot, for a gallop, and with its blood up. */
  tail?: [number, number, number, number];
  /** How far neck and head go down to eat, and how far the whole animal leans down to help them. */
  graze?: [number, number, number?];
  /** It never walks or trots: it goes by bounds, small ones when it is in no hurry. */
  bound?: boolean;
  /** How far the ears lie back. */
  ears?: number;
}
export const GAITS: Record<string, Gait> = {
  boar: { size: 0.98, blow: 'gore', flex: 0.55, high: 0.8, toe: [0.05, 0.06], lie: 0.28, tail: [0.1, 0.5, 0.9, 0.8], graze: [0.35, 0.2], ears: 0.7 },
  fox: { size: 0.755, blow: 'cast', lie: 0.15, tail: [0, -0.1, -0.42, 0.22], graze: [0.7, 0.3] },
  tortoise: { size: 0.78, blow: 'stamp', gallop: 0, trot: 1, flex: 0, long: 1.12, roll: 0.35, high: 0.75, toe: [0.02, 0.02], sink: 0.64, tail: [0, 0.05, 0, 0.3], graze: [0.35, 0.1] },
  tiger: { size: 1.1, blow: 'leap', slam: 'cuff', high: 0.9, long: 1.1, lie: 0.24, tail: [0, 0.2, 0.42, 0.5], ears: 0.8 },
  deer: { size: 1.13, blow: 'gore', flex: 0.7, high: 1.15, toe: [0.04, 0.045], lie: 0.17, tail: [0, 0.2, 0.6, 0.6], graze: [0.95, 0.35, 0.1] },
  hare: { size: 0.3, blow: 'leap', bound: true, flex: 1.1, high: 0.7, lie: 0.24, tail: [0, 0.1, 0.2, 0.2], graze: [0.5, 0.25, 0.06], ears: 1 },
  panda: { size: 0.92, blow: 'cuff', flex: 0.5, high: 0.8, long: 0.85, lie: 0.36, tail: [0, 0, 0, 0], graze: [0.4, 0.2], ears: 0.3 },
  whitetiger: { size: 1.1, blow: 'leap', slam: 'cuff', high: 0.9, long: 1.1, lie: 0.24, tail: [0.1, 0.25, 0.42, 0.55], ears: 0.6 },
  qilin: { size: 1.62, blow: 'gore', flex: 0.6, high: 1.5, toe: [0.04, 0.045], lie: 0.2, tail: [0.12, 0.22, 0.3, 0.4], graze: [0.95, 0.35, 0.1], ears: 0.5 },
  guardian: { size: 0.78, blow: 'stamp', gallop: 0, trot: 1, flex: 0, long: 1.12, roll: 0.35, high: 0.75, toe: [0.02, 0.02], sink: 0.64, tail: [0, 0.05, 0, 0.3] },
  buffalo: { size: 1.45, blow: 'gore', flex: 0.3, high: 0.75, toe: [0.05, 0.05], lie: 0.38, tail: [0, 0.1, 0.4, 0.3], graze: [0.62, 0.3, 0.06], ears: 0.4 },
};

interface Leg {
  n: string;
  front: boolean;
  /** 1 on the left, -1 on the right. */
  side: number;
  /** When its paw lands, as a share of the stride: walking, trotting, galloping. */
  beat: [number, number, number];
  /** How far out to the side the paw stands. */
  x: number;
  hip: [number, number];
  thigh: [number, number];
  shin: [number, number];
  /** From the ground under the toes up to the wrist or hock. */
  heel: [number, number];
  toe: number;
}

/**
 * Moves a four-legged hunter. Paws are planned first and the legs bent to reach them, so a paw on the
 * ground stays where it was put while the body travels over it. All angles here lie in the plane y, z.
 */
export class Prowl {
  private legs: Leg[];
  private root: [number, number];
  private chest: [number, number];
  private ph = Math.random();
  private t = Math.random() * 20;
  private last = new THREE.Vector3(NaN, 0, 0);
  private yaw = 0;
  private turn = 0;
  private vx = 0;
  private vz = 0;
  private wind = 0;
  private leap = 0;
  private bite = 0;
  private hurt = 0;
  private dead = 0;
  private look = 0;
  private lookTo = 0;
  private lookAt = 0;
  private flick = [0, 0];
  /** The lie of the land under it: steepness ahead, steepness to the side, and height below the hips. */
  private pitch = 0;
  private bank = 0;
  private level = 0;
  private fresh = true;
  private k: number;
  private eat = 0;
  private trot = 0;
  private gal = 0;
  private tails: string[];
  /** The snake that rides on the dark tortoise. */
  private snake: boolean;
  private snap = 0;

  constructor(private rig: Rig, defs: BoneDef[], private gait: Gait = {}) {
    const k = (this.k = gait.size ?? 1);
    const off = Object.fromEntries(defs.map(([n, , , y, z]) => [n, [y / k, z / k] as [number, number]]));
    this.snake = defs.some((d) => d[0] === 'snh');
    this.tails = defs.filter((d) => /^t0/.test(d[0])).map((d) => d[0].slice(2));
    const from = Object.fromEntries(defs.map(([n, p]) => [n, p]));
    const place = (n: string): [number, number] => {
      const p = from[n] ? place(from[n]!) : [0, 0];
      return [p[0] + off[n][0], p[1] + off[n][1]];
    };
    this.root = off.root;
    this.chest = off.chest;
    this.legs = ([['BR', 0, 0, 0], ['FR', 0.25, 0.5, 0.42], ['BL', 0.5, 0.5, 0.17], ['FL', 0.75, 1, 0.6]] as const).map(([n, a, b, c]) => {
      const wrist = place('p' + n);
      const front = n[0] === 'F';
      const toe = wrist[1] + (gait.toe?.[front ? 0 : 1] ?? (front ? 0.07 : 0.09));
      return { n, front, side: n[1] === 'L' ? 1 : -1, beat: [a, b, c], x: ['u', 'l', 'p'].reduce((s, q) => s + defs.find((d) => d[0] === q + n)![2] / k, 0), hip: off['u' + n], thigh: off['l' + n], shin: off['p' + n], heel: [wrist[0], wrist[1] - toe], toe };
    });
  }

  /** How the body really moves over the ground, seen from the beast: sideways and forward, in its own lengths. */
  private travel(dt: number, speed: number) {
    const g = this.rig.group;
    const s = (g.scale.x || 1) * this.k;
    let [x, z] = [0, 0];
    this.fresh = false;
    const [dx, dz] = [g.position.x - this.last.x, g.position.z - this.last.z];
    const far = hypot(dx, dz) / max(dt, 1e-3);
    if (far < 24 * s) {
      const [c, n] = [cos(g.rotation.y), sin(g.rotation.y)];
      x = (dx * c - dz * n) / dt / s;
      z = (dx * n + dz * c) / dt / s;
    }
    else this.fresh = true;
    // Before it has a path to measure, take the speed it is told.
    if (hypot(x, z) < 0.2 && speed > 0.4) [x, z] = [0, speed / Math.sqrt(s)];
    const spin = far < 24 * s ? clamp(wrap(g.rotation.y - this.yaw) / max(dt, 1e-3), -6, 6) : 0;
    this.last.copy(g.position);
    this.yaw = g.rotation.y;
    this.vx = damp(this.vx, x, 12, dt);
    this.vz = damp(this.vz, z, 12, dt);
    this.turn = damp(this.turn, spin, 6, dt);
  }

  /** Height of the ground at a place seen from the beast, above the point it stands on. */
  private under(a: BeastAnim, x: number, z: number) {
    if (!a.ground) return 0;
    const g = this.rig.group;
    const s = (g.scale.x || 1) * this.k;
    const [c, n] = [cos(g.rotation.y) * s, sin(g.rotation.y) * s];
    return clamp((a.ground(g.position.x + x * c + z * n, g.position.z - x * n + z * c) - g.position.y) / s, -0.45, 0.45);
  }

  /** Leans the body to suit the slope. The paws find the ground for themselves. */
  private settle(dt: number, a: BeastAnim) {
    const [f, b, l, r] = [[0, 0.33], [0, -0.43], [0.3, -0.05], [-0.3, -0.05]].map(([x, z]) => this.under(a, x, z));
    const k = this.fresh ? 1e4 : 11;
    this.pitch = damp(this.pitch, atan2(f - b, 0.76), k, dt);
    this.bank = damp(this.bank, atan2(l - r, 0.6), k, dt);
    this.level = damp(this.level, b + (f - b) * 0.41, k, dt);
  }

  animate(dt: number, a: BeastAnim) {
    const r = this.rig;
    if (this.dead > 0.3 && a.state !== 'dead') this.dead = this.hurt = this.wind = this.leap = this.vx = this.vz = 0;
    this.t += dt;
    const t = this.t;
    this.travel(dt, a.state === 'dead' ? 0 : a.speed);
    this.settle(dt, a);

    // Moods, eased so that one runs into the next.
    this.wind = damp(this.wind, a.state === 'windup' ? smooth(0, 0.55, a.t) : 0, a.state === 'strike' ? 26 : 13, dt);
    this.leap = damp(this.leap, a.state === 'strike' ? arc(a.t * 0.9 + 0.12) : 0, 30, dt);
    this.eat = damp(this.eat, a.state === 'move' && a.speed < 0.6 ? a.graze ?? 0 : 0, 2.6, dt);
    this.bite = damp(this.bite, a.state === 'windup' ? 0.42 * smooth(0.1, 0.7, a.t) : a.state === 'strike' ? (a.t < 0.42 ? 1 : 0) : 0, a.state === 'strike' ? 38 : 12, dt);
    this.hurt = damp(this.hurt, a.state === 'hurt' ? 1 : 0, a.state === 'hurt' ? 28 : 8, dt);
    this.dead = damp(this.dead, a.state === 'dead' ? 1 : 0, 6.5, dt);
    const { hurt, dead } = this;
    const { gait, k: K } = this;
    const blow = (a.move === 'slam' || a.move === 'sweep' || a.move === 'bolt' ? gait.slam : undefined) ?? gait.blow ?? 'leap';
    // How high a leap has carried it.
    const hop = (a.hop ?? 0) / K;
    // What a wolf puts into its spring the others put into a thrust of the head, a flick of the tails or a blow of the forefeet.
    const wind = this.wind * (blow === 'leap' ? 1 : blow === 'gore' ? 0.5 : blow === 'cast' ? 0.6 : 0.2);
    const leap = this.leap * (blow === 'leap' ? 1 : blow === 'gore' ? 0.12 : blow === 'cast' ? 0.32 : 0.1);
    const rear = blow === 'stamp' ? 0.38 * this.wind : blow === 'cuff' ? 0.62 * this.wind : 0;
    const drop = blow === 'stamp' || blow === 'cuff' ? this.leap : 0;
    const gore = blow === 'gore' ? this.wind : 0;
    const toss = blow === 'gore' && a.state === 'strike' ? smooth(0.5, 0.95, a.t) : 0;

    // Gait: a four-beat walk, then a trot on diagonals, then a gallop.
    const v = hypot(this.vx, this.vz) * (1 - dead);
    const go = smooth(0.05, 0.8, v);
    // It falls from one into the other over a stride, not between two steps.
    const slow = this.fresh ? 1e4 : 5;
    const trot = (this.trot = damp(this.trot, gait.bound ? go : smooth(1.3, 2.5, v) * (gait.trot ?? 1), gait.bound ? 1e4 : slow, dt));
    const gal = (this.gal = damp(this.gal, gait.bound ? go * smooth(-3, 4, v) : smooth(4.2, 5.8, v) * (gait.gallop ?? 1), gait.bound ? 1e4 : slow, dt));
    const stride = gait.bound ? max(1.1, v / lerp(1.8, 3.5, smooth(3, 24, v))) : lerp(min((0.42 + 0.1 * v) / lerp(0.62, 0.5, trot), 1.7), 3.3, gal) * (gait.long ?? 1);
    this.ph = (this.ph + (dt * v) / stride) % 1;
    const ph = this.ph;
    const [fx, fz] = v > 0.05 ? [this.vx / v, this.vz / v] : [0, 1];

    // The back: gathered with all paws under it, then stretched out as the hind legs drive.
    const flex = gal * cos(TAU * (ph - 0.95)) * (gait.flex ?? 1);
    const rock = -gal * 0.09 * cos(TAU * (ph - 0.16));
    const step = cos(TAU * 2 * (ph - 0.12)) * go;
    const breath = sin(t * 1.9);
    const sway = sin(TAU * ph) * go * (1 - gal);
    const lift = step * lerp(0.008, 0.02, trot) * (1 - gal) + gal * 0.035 * cos(TAU * 2 * (ph - 0.42)) + breath * 0.004 * (1 - go) - lerp(lerp(0.03, 0.055, trot), 0.05, gal) * go + this.level - abs(this.bank) * 0.13 - abs(this.pitch) * 0.13 - wind * 0.17 + leap * 0.05 - hurt * 0.06 + rear * 0.12 - drop * 0.07 + hop
      + (gait.bound ? go * min(0.5, 0.18 + 0.02 * v) * (sin(Math.PI * clamp((ph - 0.08) / 0.38)) + 0.3 * sin(Math.PI * clamp((ph - 0.62) / 0.36))) : 0);
    const slide = -wind * 0.2 + leap * 0.62 - hurt * 0.16 - rear * 0.2 + drop * 0.12;
    const A0 = rock - flex * 0.23 + wind * 0.05 - leap * 0.13 - hurt * 0.08 - this.pitch - rear + drop * 0.12 + this.eat * (gait.graze?.[2] ?? 0);
    const supple = min(1, (gait.flex ?? 1) * 2);
    const bend = (flex * 0.44 + wind * 0.1 + leap * 0.06 - (blow === 'cuff' ? rear * 0.35 : 0)) * supple;
    const A1 = A0 + bend;
    const curl = clamp(this.turn * 0.07, -0.24, 0.24);

    r.clear();
    // Falls onto its side as the legs give way.
    const lie = smooth(0.15, 1, dead);
    const flop = gait.sink ? 0 : 1;
    r.liftT = lerp(lift, this.level - (gait.sink ?? this.root[0] - (gait.lie ?? 0.19)), lie) * K;
    r.slideT = slide * (1 - dead) * K;
    r.set('root', lerp(A0, -this.pitch, dead), sway * 0.05 - curl * 0.6, sway * 0.035 - this.turn * min(v, 5) * 0.006 + hurt * 0.1 + this.bank * lie + lie * lerp(0.1, 1.42, flop));
    r.set('chest', bend * (1 - dead), (-sway * 0.09 + curl * 1.1) * supple, -sway * 0.06 * supple);

    // Glances about while it waits, then locks on to its prey.
    this.lookAt -= dt;
    if (this.lookAt < 0) {
      this.lookAt = 1.4 + Math.random() * 2.8;
      this.lookTo = Math.random() < 0.35 ? 0 : (Math.random() - 0.5) * 1.1;
      this.flick[Math.random() < 0.5 ? 0 : 1] = 1;
    }
    const calm = (1 - go) * (1 - wind) * (1 - leap) * (1 - dead);
    this.look = damp(this.look, this.lookTo * calm, 4, dt);
    const nod = step * lerp(0.035, 0.02, trot) * (1 - gal);
    // Eating, it works its way along the ground and chews.
    const eat = this.eat * (1 - go * 0.5), munch = eat * sin(t * 7.3) * 0.5 + 0.5 * eat;
    const N = lerp(-A1 * 0.65 + nod + 0.05 * go + wind * 0.2 + leap * 0.1 - hurt * 0.3 + breath * 0.015 * calm + gore * 0.34 - toss * 0.62 - (blow === 'cast' ? this.wind * 0.3 : 0) + eat * ((gait.graze?.[0] ?? 0.7) + 0.05 * sin(t * 0.7)), 0.25, dead);
    r.set('neck', N, this.look * (0.45 + 0.3 * eat) + curl + hurt * 0.35, sway * 0.03);
    r.set('head', lerp(-(A1 + N) * lerp(0.8, 0.25, max(eat, gore, toss)) - nod * 0.6 + wind * 0.06 - this.bite * (0.1 + leap * 0.12) + gore * 0.2 - toss * 0.5 + eat * (gait.graze?.[1] ?? 0.3), 0.2, dead), this.look * 0.5 * (1 - eat) + curl * 0.7 + hurt * 0.3, -this.look * 0.15 + hurt * 0.2 + toss * 0.25);
    r.set('jaw', 0.1 + max(wind * (0.02 * sin(t * 41)), 0) + this.bite * 0.78 + gal * (0.03 + 0.03 * sin(TAU * ph)) + hurt * 0.25 + dead * 0.18 + munch * 0.09);
    const pinned = max(this.wind, this.leap, hurt, gal * 0.6) * (gait.ears ?? 1);
    [1, -1].forEach((q, i) => {
      this.flick[i] = max(0, this.flick[i] - dt * 3.2);
      r.set(q > 0 ? 'earL' : 'earR', -0.7 * pinned, q * (0.3 * pinned + 0.55 * arc(this.flick[i]) * calm), q * -0.25 * pinned);
    });

    // The tail hangs at rest and streams out behind at speed, each part a beat late.
    const T = gait.tail;
    const up = T ? lerp(lerp(T[0], T[1], trot), T[2], gal) + T[3] * max(this.wind, this.leap) : trot * 0.32 + gal * 0.5 + wind * 0.45 + leap * 0.5;
    this.tails.forEach((s, j) => {
      // Where there are many, each has a mind of its own, and they fan out when it is roused.
      const many = this.tails.length > 1 ? 1 : 0, own = j * 2.4;
      const fan = many * ((j % 2 ? 1 : -1) * (j ? 0.10 + 0.03 * j : 0)) * (this.wind * 1.4 - gal * 1.1 - trot * 0.3) * (1 - dead);
      for (let i = 0; i < 3; i++) {
        const wag = lerp(sin(TAU * (ph - 0.12 * i)) * 0.09, sin(t * (1.1 + 0.12 * (j % 4)) - i * 0.7 + own) * lerp(0.07, 0.11, many), many ? 1 : 1 - smooth(0.2, 0.9, go));
        const bounce = gal * 0.16 * cos(TAU * (ph - 0.1 - 0.14 * i)) + many * sin(t * 1.35 - i * 0.9 + own) * 0.07;
        r.set(`t${i}${s}`, lerp([up, up * 0.35, up * 0.2][i] + bounce + step * 0.03 * trot, [many ? -0.45 : 0.5, -0.1, -0.1][i], dead), wag * (1 + i * 0.4) - this.turn * 0.05 * (i + 1) * (1 - dead), -fan * (i ? 0.5 : 1));
      }
    });

    // The snake sways to a time of its own, draws back while the tortoise gathers itself, and strikes when it does.
    if (this.snake) {
      this.snap = damp(this.snap, a.state === 'strike' ? 1 : 0, a.state === 'strike' ? 30 : 5, dt);
      const [w, s, l] = [this.wind * (1 - this.snap), this.snap, 1 - dead];
      const sw = (i: number) => sin(t * 0.85 - i * 0.8);
      r.set('sn0', l * (0.07 * sw(0) - A0 * 0.8 - w * 0.42 + s * 0.42 - hurt * 0.2) + dead * 0.9, l * (0.20 * sin(t * 0.47) + this.look * 0.3), l * 0.13 * sw(0.6));
      r.set('sn1', l * (0.09 * sw(1) - w * 0.30 + s * 0.40) + dead * 0.6, l * 0.10 * sw(1.4), l * 0.10 * sw(1.8));
      r.set('sn2', l * (0.10 * sw(2) + w * 0.42 + s * 0.18) + dead * 0.2, l * 0.12 * sw(2.4));
      r.set('sn3', l * (0.08 * sw(3) + w * 0.40 - s * 0.40), l * 0.12 * sw(3.2));
      r.set('snh', l * (-0.10 * sw(3.4) - w * 0.10 - s * 0.55) - dead * 0.4, l * (-0.14 * sw(3.2) + this.look * 0.4));
      r.set('snj', 0.03 + 0.04 * max(0, sin(t * 3.1)) + w * 0.55 + s * 0.75 + dead * 0.2);
    }

    // Where the hips are now, so that the legs can be fitted between them and the paws.
    const R: [number, number] = [this.root[0] + lift, this.root[1] + slide];
    const at = (o: [number, number], [y, z]: [number, number], k: number): [number, number] => [o[0] + y * cos(k) - z * sin(k), o[1] + y * sin(k) + z * cos(k)];
    const C = at(R, this.chest, A0);
    // In the air no paw keeps step any more: the forelegs reach out and the hind legs trail.
    const air = smooth(0, 0.14, hop);
    const tilt = smooth(0, 0.7, v) * (1 - air);
    for (const l of this.legs) {
      // Less of the stride is spent on the ground the faster it goes, and less in front than behind.
      const down = gait.bound ? min(0.34, 0.62 / stride) : lerp(lerp(0.62, 0.46, trot), l.front ? 0.19 : 0.25, gal);
      const reach = stride * down;
      const beat = gait.bound ? (l.front ? 0.45 : 0) + (l.side > 0 ? 0.05 : 0) : lerp(lerp(l.beat[0], l.beat[1], trot), l.beat[2], gal);
      const p = (((ph - beat) % 1) + 1) % 1;
      let along: number;
      let high = 0;
      let roll: number;
      if (p < down) {
        const u = p / down;
        along = 0.5 - u;
        roll = 0.42 * smooth(0.62, 1, u);
      } else {
        // Leaves the ground at the speed it was carried back, and is already moving back when it lands.
        const u = (p - down) / (1 - down);
        const k = (1 - down) / down;
        along = -0.5 + u * u * (3 - 2 * u) - k * (u * (1 - u) * (1 - 2 * u));
        // At a gallop the hind paws fold up at once behind the hips, and are low again before they pass the belly.
        high = Math.pow(sin(Math.PI * Math.pow(u, l.front ? 0.85 : 0.85 - 0.3 * gal)), 1.2 + (l.front ? 0 : gal * 0.5));
        roll = lerp(0.42, -0.08, smooth(0, 0.95, u)) + (l.front ? 0.6 : 0.6 + 0.6 * gal) * arc(Math.pow(u, 0.75));
      }
      const far = along * reach * tilt;
      // An angry boar paws the ground.
      const paw = l.n === 'FL' ? gore * (1 - tilt) : 0;
      const rise = high * tilt * lerp(lerp(0.075, 0.12, trot), l.front ? 0.26 : 0.44, gal) * (gait.high ?? 1) + (l.front ? leap * 0.26 + rear * (blow === 'cuff' ? 1.05 + 0.25 * l.side : 0.8) + paw * max(0, sin(t * 8.5)) * 0.12 : leap * 0.04) + hop + air * (l.front ? 0.16 : 0.05);
      roll = (roll * tilt + (l.front ? leap * 0.5 + rear * 0.8 : leap * 0.45)) * (gait.roll ?? 1) - this.pitch * 0.6;
      // Standing still, no two paws are level. The stride is centred a little behind the shoulder and ahead of the hip.
      const toe = l.toe + far * fz + (l.front ? wind * 0.05 + leap * 0.5 + (blow === 'cuff' ? rear * 0.25 + drop * 0.45 : drop * 0.08) + paw * cos(t * 8.5) * 0.14 : leap * -0.02) + (l.front ? gal * 0.03 + air * 0.26 : gal * -0.02 - air * 0.3) + l.side * (l.front ? 0.045 : -0.06) * (1 - tilt) * (1 - max(wind, leap));
      const W: [number, number] = at([rise + this.under(a, l.x + far * fx, toe), toe], l.heel, roll);
      const H = at(l.front ? C : R, l.hip, l.front ? A1 : A0);
      if (l.front) {
        // The shoulder blade swings along with the leg, which is how a wolf reaches so far.
        const s = clamp((W[1] - H[1]) * 0.4, -0.11, 0.11) * (1 - dead);
        H[1] += s;
        r.bones['u' + l.n].position.set(r.bones['u' + l.n].position.x, (l.hip[0] + s * sin(A1)) * K, (l.hip[1] + s * cos(A1)) * K);
      }
      const l1 = hypot(...l.thigh);
      const l2 = hypot(...l.shin);
      // A paw folds up under the hip but never into it, or the leg would whip round as it passes.
      const fold = W[0] - H[0];
      const y = lerp(fold, short(fold, -0.38 * (l1 + l2), 0.12 * (l1 + l2)), tilt * smooth(0, 0.3, high) * (1 - max(this.wind, this.leap)));
      const z = W[1] - H[1];
      const d = max(within(hypot(y, z), (l1 + l2) * 0.998, 0.05), abs(l1 - l2) + 0.02);
      const open = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
      // Elbows point back, knees point forward.
      const aim = atan2(z, y);
      const f1 = aim + (l.front ? open : -open);
      const knee: [number, number] = [cos(f1) * l1, sin(f1) * l1];
      const f2 = atan2(sin(aim) * d - knee[1], cos(aim) * d - knee[0]);
      const K1 = wrap(f1 - atan2(l.thigh[1], l.thigh[0]));
      const K2 = wrap(f2 - atan2(l.shin[1], l.shin[0]));
      const base = l.front ? A1 : A0;
      // Paws swing out for a side step and fall almost in one line at a trot.
      const wide = clamp((far * fx) / 0.62, -0.5, 0.5) - l.side * 0.075 * trot * (1 - leap);
      // Fallen, it lies on its right side: those legs rest on the ground, not in it.
      const limp = l.side > 0 ? 0.12 : -0.05;
      r.set('u' + l.n, near(K1 - base, (l.front ? -0.35 : 0.3) + limp, dead), 0, wide * (1 - dead) + (l.side < 0 ? (l.front ? 0.16 : 0.34) : 0) * lie);
      r.set('l' + l.n, near(K2 - K1, l.front ? 0.5 : 0.35, dead));
      r.set('p' + l.n, near(roll - K2, l.front ? 0.5 : -0.2, dead), 0, -wide * 0.7 * (1 - dead));
    }
    // Everything above is already smooth, and any lag here would let the paws slip.
    r.apply(dt, 1e4);
  }
}
