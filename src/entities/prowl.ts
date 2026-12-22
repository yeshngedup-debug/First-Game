import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../core/math';
import type { BeastAnim } from './beasts';
import type { BoneDef, Rig } from './rig';

/** The bones a prowling beast needs. The first is the root. */
export const PROWL_BONES = ['root', 'chest', 'neck', 'head', 'jaw', 'earL', 'earR', ...['F', 'B'].flatMap((e) => ['L', 'R'].flatMap((s) => ['u', 'l', 'p'].map((n) => n + e + s))), 't0', 't1', 't2'];

const TAU = Math.PI * 2;
const { sin, cos, atan2, hypot, abs, max, min } = Math;
/** Shortest way round to an angle. */
const wrap = (a: number) => a - TAU * Math.round(a / TAU);
/** 0 to 1 and back as t runs from 0 to 1. */
const arc = (t: number) => (t > 0 && t < 1 ? sin(t * Math.PI) : 0);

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

  constructor(private rig: Rig, defs: BoneDef[]) {
    const off = Object.fromEntries(defs.map(([n, , , y, z]) => [n, [y, z] as [number, number]]));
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
      const toe = wrist[1] + (front ? 0.07 : 0.09);
      return { n, front, side: n[1] === 'L' ? 1 : -1, beat: [a, b, c], x: ['u', 'l', 'p'].reduce((s, k) => s + defs.find((d) => d[0] === k + n)![2], 0), hip: off['u' + n], thigh: off['l' + n], shin: off['p' + n], heel: [wrist[0], wrist[1] - toe], toe };
    });
  }

  /** How the body really moves over the ground, seen from the beast: sideways and forward, in its own lengths. */
  private travel(dt: number, speed: number) {
    const g = this.rig.group;
    const s = g.scale.x || 1;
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
    const s = g.scale.x || 1;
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
    this.bite = damp(this.bite, a.state === 'windup' ? 0.42 * smooth(0.1, 0.7, a.t) : a.state === 'strike' ? (a.t < 0.42 ? 1 : 0) : 0, a.state === 'strike' ? 38 : 12, dt);
    this.hurt = damp(this.hurt, a.state === 'hurt' ? 1 : 0, a.state === 'hurt' ? 28 : 8, dt);
    this.dead = damp(this.dead, a.state === 'dead' ? 1 : 0, 6.5, dt);
    const { wind, leap, hurt, dead } = this;

    // Gait: a four-beat walk, then a trot on diagonals, then a gallop.
    const v = hypot(this.vx, this.vz) * (1 - dead);
    const go = smooth(0.05, 0.8, v);
    const trot = smooth(1.3, 2.5, v);
    const gal = smooth(4.2, 5.8, v);
    const stride = lerp(min((0.42 + 0.1 * v) / lerp(0.62, 0.5, trot), 1.7), 3.3, gal);
    this.ph = (this.ph + (dt * v) / stride) % 1;
    const ph = this.ph;
    const [fx, fz] = v > 0.05 ? [this.vx / v, this.vz / v] : [0, 1];

    // The back: gathered with all paws under it, then stretched out as the hind legs drive.
    const flex = gal * cos(TAU * (ph - 0.95));
    const rock = -gal * 0.09 * cos(TAU * (ph - 0.16));
    const step = cos(TAU * 2 * (ph - 0.12)) * go;
    const breath = sin(t * 1.9);
    const sway = sin(TAU * ph) * go * (1 - gal);
    const lift = step * lerp(0.008, 0.02, trot) * (1 - gal) + gal * 0.035 * cos(TAU * 2 * (ph - 0.42)) + breath * 0.004 * (1 - go) - lerp(lerp(0.03, 0.055, trot), 0.05, gal) * go + this.level - abs(this.bank) * 0.13 - abs(this.pitch) * 0.13 - wind * 0.17 + leap * 0.05 - hurt * 0.06;
    const slide = -wind * 0.2 + leap * 0.62 - hurt * 0.16;
    const A0 = rock - flex * 0.23 + wind * 0.05 - leap * 0.13 - hurt * 0.08 - this.pitch;
    const bend = flex * 0.44 + wind * 0.1 + leap * 0.06;
    const A1 = A0 + bend;
    const curl = clamp(this.turn * 0.07, -0.24, 0.24);

    r.clear();
    // Falls onto its side as the legs give way.
    const lie = smooth(0.15, 1, dead);
    r.liftT = lerp(lift, this.level - (this.root[0] - 0.19), lie);
    r.slideT = slide * (1 - dead);
    r.set('root', lerp(A0, -this.pitch, dead), sway * 0.05 - curl * 0.6, sway * 0.035 - this.turn * min(v, 5) * 0.006 + hurt * 0.1 + this.bank * lie + lie * 1.42);
    r.set('chest', bend * (1 - dead), -sway * 0.09 + curl * 1.1, -sway * 0.06);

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
    const N = lerp(-A1 * 0.65 + nod + 0.05 * go + wind * 0.2 + leap * 0.1 - hurt * 0.3 + breath * 0.015 * calm, 0.25, dead);
    r.set('neck', N, this.look * 0.45 + curl + hurt * 0.35, sway * 0.03);
    r.set('head', lerp(-(A1 + N) * 0.8 - nod * 0.6 + wind * 0.06 - this.bite * (0.1 + leap * 0.12), 0.2, dead), this.look * 0.5 + curl * 0.7 + hurt * 0.3, -this.look * 0.15 + hurt * 0.2);
    r.set('jaw', 0.1 + max(wind * (0.02 * sin(t * 41)), 0) + this.bite * 0.78 + gal * (0.03 + 0.03 * sin(TAU * ph)) + hurt * 0.25 + dead * 0.18);
    const pinned = max(wind, leap, hurt, gal * 0.6);
    [1, -1].forEach((q, i) => {
      this.flick[i] = max(0, this.flick[i] - dt * 3.2);
      r.set(q > 0 ? 'earL' : 'earR', -0.7 * pinned, q * (0.3 * pinned + 0.55 * arc(this.flick[i]) * calm), q * -0.25 * pinned);
    });

    // The tail hangs at rest and streams out behind at speed, each part a beat late.
    const up = trot * 0.32 + gal * 0.5 + wind * 0.45 + leap * 0.5;
    for (let i = 0; i < 3; i++) {
      const wag = go > 0.5 ? sin(TAU * (ph - 0.12 * i)) * 0.09 : sin(t * 1.1 - i * 0.7) * 0.07;
      const bounce = gal * 0.16 * cos(TAU * (ph - 0.1 - 0.14 * i));
      r.set(`t${i}`, lerp([up, up * 0.35, up * 0.2][i] + bounce + step * 0.03 * trot, [0.5, -0.1, -0.1][i], dead), wag * (1 + i * 0.4) - this.turn * 0.05 * (i + 1) * (1 - dead), 0);
    }

    // Where the hips are now, so that the legs can be fitted between them and the paws.
    const R: [number, number] = [this.root[0] + lift, this.root[1] + slide];
    const at = (o: [number, number], [y, z]: [number, number], k: number): [number, number] => [o[0] + y * cos(k) - z * sin(k), o[1] + y * sin(k) + z * cos(k)];
    const C = at(R, this.chest, A0);
    const tilt = smooth(0, 0.7, v);
    for (const l of this.legs) {
      // Less of the stride is spent on the ground the faster it goes, and less in front than behind.
      const down = lerp(lerp(0.62, 0.46, trot), l.front ? 0.19 : 0.25, gal);
      const reach = stride * down;
      const beat = lerp(lerp(l.beat[0], l.beat[1], trot), l.beat[2], gal);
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
      const rise = high * tilt * lerp(lerp(0.075, 0.12, trot), l.front ? 0.26 : 0.44, gal) + (l.front ? leap * 0.26 : leap * 0.04);
      roll = roll * tilt + (l.front ? leap * 0.5 : leap * 0.45) - this.pitch * 0.6;
      // Standing still, no two paws are level. The stride is centred a little behind the shoulder and ahead of the hip.
      const toe = l.toe + far * fz + (l.front ? wind * 0.05 + leap * 0.5 : leap * -0.02) + (l.front ? gal * 0.03 : gal * -0.02) + l.side * (l.front ? 0.045 : -0.06) * (1 - tilt) * (1 - max(wind, leap));
      const W: [number, number] = at([rise + this.under(a, l.x + far * fx, toe), toe], l.heel, roll);
      const H = at(l.front ? C : R, l.hip, l.front ? A1 : A0);
      if (l.front) {
        // The shoulder blade swings along with the leg, which is how a wolf reaches so far.
        const s = clamp((W[1] - H[1]) * 0.4, -0.11, 0.11) * (1 - dead);
        H[1] += s;
        r.bones['u' + l.n].position.set(r.bones['u' + l.n].position.x, l.hip[0] + s * sin(A1), l.hip[1] + s * cos(A1));
      }
      const [y, z] = [W[0] - H[0], W[1] - H[1]];
      const l1 = hypot(...l.thigh);
      const l2 = hypot(...l.shin);
      const d = clamp(hypot(y, z), abs(l1 - l2) + 0.02, (l1 + l2) * 0.998);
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
      r.set('u' + l.n, lerp(wrap(K1 - base), (l.front ? -0.35 : 0.3) + limp, dead), 0, wide * (1 - dead) + (l.side < 0 ? (l.front ? 0.16 : 0.34) : 0) * lie);
      r.set('l' + l.n, lerp(wrap(K2 - K1), l.front ? 0.5 : 0.35, dead));
      r.set('p' + l.n, lerp(wrap(roll - K2), l.front ? 0.5 : -0.2, dead), 0, -wide * 0.7 * (1 - dead));
    }
    // Everything above is already smooth, and any lag here would let the paws slip.
    r.apply(dt, 1e4);
  }
}
