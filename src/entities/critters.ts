import * as THREE from 'three';
import { clamp, damp, lerp, reach as within, short, smooth } from '../core/math';
import type { BeastAnim } from './beasts';
import type { BoneDef, Rig } from './rig';

/** Movers for bodies that go neither on two legs nor on four paws: a crane, a serpent, a dragon, and whatever has eight legs. */
export const SOAR_BONES = ['root', 'chest', 'n1', 'n2', 'head', 'jaw', 'tail', 'pl0', 'pl1', 'pl2', ...['L', 'R'].flatMap((s) => ['w1', 'w2', 'w3', 'leg', 'shin', 'foot'].map((n) => n + s))];
export const COIL = 15;
export const SLITHER_BONES = ['root', 'n1', 'n2', 'n3', 'head', 'jaw', ...Array.from({ length: COIL }, (_, i) => `s${i}`)];
export const WYRM_BONES = [...SLITHER_BONES, 'mane', 'beard', ...['L', 'R'].flatMap((s) => ['u0', 'l0', 'p0', 'u1', 'l1', 'p1', 'b0', 'b1', 'b2'].map((n) => n + s))];
export const SKITTER_BONES = ['root', 'tail', ...['L', 'R'].flatMap((s) => [0, 1, 2, 3].flatMap((i) => [`a${i}${s}`, `b${i}${s}`, `c${i}${s}`]))];

const TAU = Math.PI * 2;
const { sin, cos, atan2, hypot, abs, max, min, PI } = Math;
const wrap = (a: number) => a - TAU * Math.round(a / TAU);
const arc = (t: number) => (t > 0 && t < 1 ? sin(t * PI) : 0);
const E = new THREE.Euler(0, 0, 0, 'YXZ');

/** What all of them keep track of: how they really move, and what mood they are in. */
abstract class Mover {
  protected t = Math.random() * 20;
  protected wind = 0;
  protected hit = 0;
  protected hurt = 0;
  protected dead = 0;
  protected last = new THREE.Vector3(NaN, 0, 0);
  protected yaw = 0;
  /** Speed ahead, how fast it turns and how fast it climbs, in its own lengths. */
  protected v = 0;
  protected turn = 0;
  protected rise = 0;
  protected jumped = true;
  constructor(protected rig: Rig) {}
  reset() {
    this.wind = this.hit = this.hurt = this.dead = this.v = this.turn = 0;
    this.last.x = NaN;
  }
  protected feel(dt: number, a: BeastAnim, back = 6) {
    const g = this.rig.group, s = g.scale.x || 1, h = max(dt, 1e-3);
    if (this.dead > 0.3 && a.state !== 'dead') this.reset();
    this.t += dt;
    const far = hypot(g.position.x - this.last.x, g.position.z - this.last.z) / h / s;
    this.jumped = !(far < 40);
    if (!this.jumped) {
      this.v = damp(this.v, far, 9, dt);
      this.turn = damp(this.turn, clamp(wrap(g.rotation.y - this.yaw) / h, -6, 6), 6, dt);
      this.rise = damp(this.rise, clamp((g.position.y - this.last.y) / h / s, -9, 6), 8, dt);
    } else this.v = a.speed / s;
    this.last.copy(g.position);
    this.yaw = g.rotation.y;
    this.wind = damp(this.wind, a.state === 'windup' ? smooth(0, 0.6, a.t) : 0, a.state === 'strike' ? 30 : 11, dt);
    this.hit = damp(this.hit, a.state === 'strike' ? 1 : 0, a.state === 'strike' ? 26 : back, dt);
    this.hurt = damp(this.hurt, a.state === 'hurt' ? 1 : 0, a.state === 'hurt' ? 24 : 8, dt);
    this.dead = a.state === 'dead' ? min(1, this.dead + dt / 0.7) : 0;
  }
  /** Height of the ground at a place seen from the body, above the point it stands on. */
  protected under(a: BeastAnim, x: number, z: number, most = 0.5) {
    if (!a.ground) return 0;
    const g = this.rig.group, s = g.scale.x || 1;
    const [c, n] = [cos(g.rotation.y) * s, sin(g.rotation.y) * s];
    return clamp((a.ground(g.position.x + x * c + z * n, g.position.z - x * n + z * c) - g.position.y) / s, -most, most);
  }
}

/** A great bird: slow strokes with long glides between them, neck stretched ahead and legs trailing. */
export class Soar extends Mover {
  private ph = Math.random();
  private rest = 0;
  private bank = 0;
  /** `beat` is how fast it strokes against a crane: the greater the wings, the slower. */
  constructor(rig: Rig, private beat = 1) {
    super(rig);
  }
  animate(dt: number, a: BeastAnim) {
    this.feel(dt, a);
    const r = this.rig;
    const { t, wind, hit, hurt, dead } = this;
    const live = 1 - smooth(0, 0.7, dead);
    this.bank = damp(this.bank, clamp(this.turn, -1.6, 1.6), 3, dt);
    // Three or four strokes, then it hangs on the wind.
    const lazy = smooth(0.1, 0.5, sin(t * 0.55)) * (1 - wind) * (1 - hit) * clamp(1.2 - max(0, this.rise) * 0.5) * clamp(this.v / 3);
    this.rest = damp(this.rest, max(lazy, clamp(-this.rise / 4)), 2.5, dt);
    const glide = this.rest * live;
    this.ph = (this.ph + dt * this.beat * (1.05 + 0.75 * wind + 0.35 * clamp(this.rise / 3)) * (1 - 0.72 * glide) * (1 - 0.7 * hit) * live) % 2;
    const w = TAU * this.ph;
    const flap = sin(w) + 0.16 * sin(2 * w + 0.7);
    const amp = lerp(0.52, 0.05, glide) * (1 - 0.8 * hit) * live;
    const up = max(0, cos(w)) * (1 - glide) * live;
    const limp = 1 - live;
    r.clear();
    const pitch = 0.02 + min(0.18, this.v * 0.018) * (1 - wind) - wind * 0.8 + hit * 0.42 - hurt * 0.35 + 0.03 * cos(w) * (1 - glide) - clamp(this.rise * 0.05, -0.35, 0.25) * live + limp * 0.05;
    r.set('root', pitch, 0, -this.bank * 0.3 + hurt * 0.4 + limp * 0.35);
    r.set('chest', wind * 0.12 - hit * 0.1);
    // The head stays where it is while the body rises and sinks under it.
    const n1 = 0.10 * sin(t * 0.7) * live - wind * 0.35 + hit * 0.75 - 0.05 * cos(w) + limp * 0.75 - hurt * 0.4;
    const n2 = 0.12 * clamp(this.v / 6) + wind * 0.55 + hit * 0.25 + 0.04 * sin(t * 0.9 + 1) - limp * 0.1;
    r.set('n1', n1, this.bank * 0.12);
    r.set('n2', n2, this.bank * 0.16 + sin(t * 0.43) * 0.12 * live);
    r.set('head', lerp(-(pitch + n1 + n2) * 0.92 - hit * 0.1, 0.2, limp), this.bank * 0.1 + sin(t * 0.43 + 0.5) * 0.14 * live, this.bank * 0.15);
    r.set('jaw', 0.02 + wind * 0.32 + hit * 0.4 + hurt * 0.4 + limp * 0.1);
    for (const [s, q] of [['L', 1], ['R', -1]] as const) {
      // Drawn back it rears with its wings thrown wide and high, then claps them forward.
      r.set('w1' + s, 0.10 * cos(w) * amp + wind * 0.25, q * (0.05 + 0.16 * up - wind * 0.15 - hit * 0.55 + limp * 0.35), q * (flap * amp + 0.10 + 0.05 * glide + wind * 0.55 - hit * 0.35 - limp * 0.22 - this.bank * 0.08 * q));
      r.set('w2' + s, 0, q * (0.20 * up - hit * 0.30 + limp * 0.3), q * (sin(w - 0.8) * amp * 0.5 - 0.10 - 0.04 * glide + wind * 0.12));
      r.set('w3' + s, 0.06 * cos(w - 0.6) * amp, q * (0.34 * up - hit * 0.2 + limp * 0.5), q * (sin(w - 1.45) * amp * 0.55 - 0.06 + glide * (0.10 + 0.03 * sin(t * 5 + q)) - limp * 0.1));
      r.set('leg' + s, 0.05 * sin(w * 0.5 + q) * live - wind * 0.95 + hit * 0.1 - pitch * 0.4 - limp * 0.05, 0, q * (0.04 + wind * 0.12));
      r.set('shin' + s, wind * 0.35 - 0.02 + limp * 0.1);
      r.set('foot' + s, 0.2 * wind);
    }
    r.set('tail', -pitch * 0.35 + 0.05 * sin(w - 0.5) + wind * 0.25);
    // The long plumes follow a beat late, like a ribbon.
    for (let i = 0; i < 3; i++) r.set(`pl${i}`, 0.10 * sin(w - 1.1 - i * 0.9) * (1 - 0.6 * glide) + 0.05 * sin(t * 1.9 - i) - pitch * 0.22, -this.bank * 0.10 * (i + 1) + 0.06 * sin(t * 1.3 - i * 0.8));
    r.liftT = (-sin(w - 0.35) * 0.10 * (1 - glide) + 0.04 * sin(t * 0.8)) * live - limp * 0.80;
    r.apply(dt, 1e4);
  }
}

/** A serpent. Its body follows the way its head went, bend by bend, so that it slides along and never sideways. */
export class Slither extends Mover {
  private along = Math.random() * 9;
  private seg: number[];
  private reach: number[];
  private heads: number[] = Array(COIL).fill(0);
  private q = Array.from({ length: COIL + 1 }, () => new THREE.Quaternion());
  private tmp = new THREE.Quaternion();
  constructor(rig: Rig, defs: BoneDef[]) {
    super(rig);
    const off = Object.fromEntries(defs.map((d) => [d[0], hypot(d[2], d[3], d[4])]));
    this.seg = Array.from({ length: COIL }, (_, i) => (i + 1 < COIL ? off[`s${i + 1}`] : off[`s${i}`]));
    let s = 0;
    this.reach = this.seg.map((l) => (s += l) - l);
  }
  animate(dt: number, a: BeastAnim) {
    this.feel(dt, a, 7);
    const r = this.rig;
    const { t, wind, hit, hurt, dead } = this;
    const live = 1 - smooth(0, 0.8, dead);
    const go = smooth(0.15, 1.6, this.v) * live;
    this.along += this.v * dt;
    r.clear();
    // Bends run back along the body as fast as it goes forward; at rest it lies in a ring.
    const wave = 2.5;
    const bend = (s: number) => 0.62 * sin(TAU * ((s + this.along) / wave) * 1);
    const lead = bend(0) * go * 0.55;
    const coil = (1 - go) * live;
    let ring = 0;
    let [x, z] = [0, 0];
    this.q[0].setFromEuler(E.set(0, lead, 0));
    r.set('root', 0, lead, 0);
    let ground = this.under(a, 0, 0);
    for (let i = 0; i < COIL; i++) {
      const s = this.reach[i];
      const shrink = 1 / lerp(0.78, 0.40, i / COIL);
      ring += (i ? this.seg[i - 1] : 0.12) * shrink * smooth(0, 0.18, s);
      const slack = 0.5 * sin(s * 2.6 + 1) * (1 - live);
      const want = bend(s) * go * smooth(-0.2, 0.9, s + 0.3) + ring * coil + slack;
      // Coming to rest it draws its rings in slowly; on the move it keeps to its track.
      this.heads[i] = this.jumped ? want : damp(this.heads[i], want, lerp(4.5, 26, go), dt);
      const h = this.heads[i];
      x -= sin(h) * this.seg[i];
      z -= cos(h) * this.seg[i];
      // Where a ring lies over another it lies higher.
      const over = coil * smooth(TAU * 0.92, TAU * 1.12, ring) * 0.17;
      const next = this.under(a, x, z, 1.2) + over;
      const p = atan2(next - ground, this.seg[i]);
      ground = next;
      this.q[i + 1].setFromEuler(E.set(p, h, 0));
      E.setFromQuaternion(this.tmp.copy(this.q[i]).invert().multiply(this.q[i + 1]), 'YXZ');
      r.set(`s${i}`, E.x, E.y, E.z);
    }
    // The neck stands up like a cobra's, lower when it hurries; drawn back into an S, then thrown forward.
    const sway = sin(t * 0.9) * 0.12 * coil;
    const tall = lerp(1.15, 0.62, go) * live;
    const n = [-tall - wind * 0.38 + hit * 0.72 - hurt * 0.2, tall * 0.18 - wind * 0.25 + hit * 0.18 - hurt * 0.3, tall * 0.42 + wind * 0.62 - hit * 0.25 + hurt * 0.1];
    r.set('n1', n[0] + sin(t * 1.3) * 0.03 * live, -lead * 0.6 + sway + hurt * 0.35);
    r.set('n2', n[1], -lead * 0.3 + sway * 0.6);
    r.set('n3', n[2], sway * -0.4 + this.turn * 0.06);
    r.set('head', live * (-(n[0] + n[1] + n[2]) * 0.92 - wind * 0.15 + 0.03 * sin(t * 1.7)) - dead * 0.05, -sway - lead * 0.1 + this.turn * 0.05, sway * 0.4 + hurt * 0.3 + (1 - live) * 0.9);
    r.set('jaw', 0.03 + wind * 0.55 + hit * 0.75 + hurt * 0.3 + (1 - live) * 0.25);
    r.slideT = hit * 0.55 - wind * 0.25;
    r.apply(dt, 1e4);
  }
}

/**
 * A dragon. It swims through the air: every bend runs back along the body as fast as the body goes forward, turns and climbs reach the tail
 * last, and when it has nowhere to go it hangs in a loose ring with its head held high.
 */
export class Wyrm extends Mover {
  private ph = Math.random() * 9;
  private seg: number[];
  private reach: number[] = [];
  /** Which way each length of it points in the world, and how steeply it climbs. */
  private way: number[] = Array(COIL).fill(0);
  private dip: number[] = Array(COIL).fill(0);
  private q = Array.from({ length: COIL + 1 }, () => new THREE.Quaternion());
  private tmp = new THREE.Quaternion();
  private cast = 0;
  private rake = 0;
  private tall: number;
  constructor(rig: Rig, defs: BoneDef[]) {
    super(rig);
    const off = Object.fromEntries(defs.map((d) => [d[0], hypot(d[2], d[3], d[4])]));
    this.tall = defs.find((d) => d[0] === 'root')![3];
    this.seg = Array.from({ length: COIL }, (_, i) => off[`s${Math.min(COIL - 1, i + 1)}`]);
    let s = 0;
    for (const l of this.seg) this.reach.push((s += l) - l);
  }
  animate(dt: number, a: BeastAnim) {
    this.feel(dt, a, 5);
    const r = this.rig;
    const { t, wind, hit, hurt, dead } = this;
    const live = 1 - smooth(0, 0.9, dead);
    const go = smooth(0.4, 2.6, this.v) * live;
    const coil = (1 - go) * live;
    const busy = a.state === 'windup' || a.state === 'strike';
    this.cast = damp(this.cast, busy && (a.move === 'storm' || a.move === 'bolt') ? 1 : 0, busy ? 9 : 4, dt);
    this.rake = damp(this.rake, busy && (a.move === 'sweep' || a.move === 'slam') ? 1 : 0, busy ? 12 : 5, dt);
    const { cast, rake } = this;
    const bite = max(0, 1 - cast - rake);
    const K = 1.18;
    this.ph = (this.ph + dt * (0.75 + min(this.v, 9) * 0.92)) % (TAU * 50);
    const ph = this.ph;
    const bend = (s: number) => lerp(0.16, 0.66, go) * sin(K * s - ph + 0.6);
    const lead = bend(0) * 0.42 * live;
    const climb = atan2(this.rise, max(this.v, 2.2)) * live;
    r.clear();
    const lean = 0.05 * sin(t * 0.8) * coil - climb * 0.7 - (wind * 0.16 + cast * 0.22) * live + hit * bite * 0.14;
    r.set('root', lean, lead, clamp(-this.turn * 0.16, -0.4, 0.4) * live + hurt * 0.3);
    const lift = (0.12 * sin(t * 0.85) + cast * 0.35 + rake * wind * 0.3) * live - (1 - live) * (this.tall - 0.24);
    // The wave the way it went, first for the whole and then length by length.
    const yaw = r.group.rotation.y;
    const quick = 1 - Math.exp(-lerp(1.6, max(2.5, (this.v / this.seg[0]) * 0.95), go) * dt);
    this.q[0].setFromEuler(E.set(lean, lead, 0, 'YXZ'));
    let [x, z] = [0, 0];
    let y = this.tall + lift;
    let from = yaw, down = climb, head = lead, turned = 0;
    for (let i = 0; i < COIL; i++) {
      const s = this.reach[i];
      const was = this.way[i];
      this.way[i] = this.jumped ? yaw : was + wrap(from - was) * quick;
      this.dip[i] = this.jumped ? 0 : this.dip[i] + (down - this.dip[i]) * quick;
      turned += wrap(this.way[i] - from);
      from = this.way[i];
      down = this.dip[i];
      const ramp = smooth(-0.3, 1.2, s);
      const ring = coil * (0.80 * s + 0.16 * sin(1.1 * s - t * 0.8));
      const slack = (1 - live) * (0.9 * sin(s * 0.9 + 0.5));
      const want = turned + bend(s) * ramp + ring + slack;
      // No joint is asked for more than its bones allow.
      head += clamp(want - head, -0.62, 0.62);
      let p = -down * 0.9 + (go * 0.40 * smooth(-0.2, 1.4, s) * sin(K * 0.83 * s - ph * 0.9 + 2) + coil * (0.20 * sin(1.45 * s - t * 0.7) - 0.52 * smooth(0, 0.9, s) * smooth(2.6, 1.4, s) + 0.34 * smooth(5.6, 7.4, s))) * ramp;
      // It never drags on the ground unless it is dead, and then it lies on it.
      const floor = this.under(a, x - sin(head) * this.seg[i], z - cos(head) * this.seg[i], 4) + 0.24;
      const free = y + sin(p) * this.seg[i];
      const next = lerp(floor, max(free, floor + 0.12), live);
      p = atan2(next - y, this.seg[i]);
      p = clamp(p, -1.1, 1.1);
      y += sin(p) * this.seg[i];
      x -= sin(head) * cos(p) * this.seg[i];
      z -= cos(head) * cos(p) * this.seg[i];
      this.q[i + 1].setFromEuler(E.set(p, head, 0, 'YXZ'));
      E.setFromQuaternion(this.tmp.copy(this.q[i]).invert().multiply(this.q[i + 1]), 'YXZ');
      r.set(`s${i}`, E.x, E.y, E.z);
    }
    // The neck: an S that opens when it hurries, folds before a bite and rears before it calls the storm.
    const sway = sin(t * 0.62);
    const up = lerp(0.62, 0.2, go);
    const n = [
      -up - wind * bite * 0.62 - cast * 0.42 - rake * wind * 0.3 + hit * bite * 0.58 + 0.05 * sin(t * 0.85 + 0.6) - hurt * 0.25,
      -up * 0.5 + wind * bite * 0.1 - cast * 0.2 + hit * bite * 0.2 + 0.05 * sin(t * 0.85) - hurt * 0.2,
      up * 0.75 + wind * bite * 0.7 + cast * 0.12 - hit * bite * 0.36,
    ].map((v) => v * live);
    const weave = [0.14 * sway * coil - lead * 0.5, 0.10 * sin(t * 0.62 - 0.7) * coil - lead * 0.35 + this.turn * 0.05, -0.12 * sway * coil + this.turn * 0.07];
    r.set('n1', n[0], weave[0]);
    r.set('n2', n[1], weave[1]);
    r.set('n3', n[2], weave[2]);
    // Its eyes stay on its prey; only for the storm it turns them to the sky.
    const sky = a.move === 'storm' ? 0.75 : 0.12;
    r.set('head', live * (-(lean + n[0] + n[1] + n[2]) * 0.94 - cast * sky + 0.05 * sin(t * 0.85 + 1.2)) + (1 - live) * 0.1, live * (-(weave[0] + weave[1] + weave[2]) * 0.9), (0.08 * sway * coil + hurt * 0.3) * live + (1 - live) * 0.7);
    r.set('jaw', 0.05 + 0.04 * sin(t * 1.3) * live + max(wind * 0.5, hit * lerp(0.35, 0.95, cast)) + hurt * 0.35 + (1 - live) * 0.3);
    // Mane, beard and whiskers stream behind and come to rest late.
    const flare = max(cast, wind * 0.6) * live;
    r.set('mane', 0.07 * sin(t * 1.7) + 0.05 * sin(t * 2.9 + 1) * go + flare * 0.3 - go * 0.12, 0.05 * sin(t * 1.3));
    r.set('beard', 0.10 * sin(t * 1.5 + 1) + go * 0.5 - flare * 0.2, 0.06 * sin(t * 1.9));
    for (const [e, q] of [['L', 1], ['R', -1]] as const) {
      const w = (i: number) => sin(t * 1.5 - i * 0.95 + q * 0.5);
      r.set('b0' + e, 0.16 * w(0) - flare * 0.25, q * (0.14 * w(0.6) + go * 0.35 - flare * 0.3));
      r.set('b1' + e, 0.22 * w(1) + go * 0.1, q * 0.20 * w(1.6));
      r.set('b2' + e, 0.30 * w(2), q * 0.28 * w(2.6));
      // Legs: they hang and flex, row a little on the way, and slash before a rake.
      const row = sin(ph * 0.9 + (q > 0 ? 0 : 2.4)), idle = sin(t * 0.9 + q * 1.3);
      const claw = rake * (wind * -1.7 + hit * 0.75) + bite * (wind * -0.5 + hit * -0.35);
      const side = rake * (q > 0 ? 1 : 0.72);
      r.set('u0' + e, live * (lerp(-0.05 + 0.10 * idle, 0.55 + 0.32 * row, go) + claw * (rake > 0.1 ? side : 1)) + (1 - live) * 0.5, q * live * (rake * (wind * 0.5 - hit * 0.7)), q * (0.06 * idle + rake * wind * 0.45));
      r.set('l0' + e, live * (lerp(0.05 + 0.08 * idle, 0.25 - 0.25 * row, go) - rake * wind * 0.5 + rake * hit * 0.25));
      r.set('p0' + e, live * (lerp(0.1 * idle, 0.45, go) - (wind * 0.5 - hit * 0.7) * max(rake, bite * 0.6)));
      const row2 = sin(ph * 0.9 - 1.9 + (q > 0 ? 0 : 2.4)), idle2 = sin(t * 0.9 - 1.1 + q * 1.3);
      r.set('u1' + e, live * lerp(0.05 + 0.12 * idle2, 0.7 + 0.30 * row2, go) + (1 - live) * 0.4, 0, q * 0.06 * idle2);
      r.set('l1' + e, live * lerp(0.06 * idle2, 0.15 - 0.25 * row2, go));
      r.set('p1' + e, live * lerp(0.1 * idle2, 0.5, go));
    }
    r.liftT = lift;
    r.slideT = live * (hit * bite * 1.25 - wind * bite * 0.55 + rake * (hit * 0.7 - wind * 0.3) - cast * wind * 0.3);
    r.apply(dt, 1e4);
  }
}

interface Eighth {
  s: 'L' | 'R';
  side: number;
  i: number;
  hip: THREE.Vector3;
  /** The leg as it was sculpted: hip to knee, knee to foot, and the turn that takes its own frame into the body's. */
  l1: number;
  l2: number;
  f1: THREE.Quaternion;
  f2: THREE.Quaternion;
  home: THREE.Vector3;
  /** Where the foot stands in the world, where it is stepping from and to, and how far it is through the step. */
  at: THREE.Vector3;
  from: THREE.Vector3;
  to: THREE.Vector3;
  step: number;
  up: number;
}
const [P, Q, R, U, N, M4] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4()];
/** The turn whose second axis runs along `d` and whose first lies square to `d` and `n`. */
function frame(d: THREE.Vector3, n: THREE.Vector3, out: THREE.Quaternion) {
  const y = d.clone().normalize();
  const x = n.clone().addScaledVector(y, -n.dot(y)).normalize();
  return out.setFromRotationMatrix(M4.makeBasis(x, y, x.clone().cross(y)));
}
const [G1, G2, GI] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];

/** Eight legs. Every foot stays where it was set down until the body has left it behind; then it takes a step, never beside another that is in the air. */
export class Skitter extends Mover {
  private legs: Eighth[];
  private pitch = 0;
  private bank = 0;
  private level = 0;
  private tall: number;
  /** How far a leg reaches when it is stretched out, taken over all of them. */
  private span: number;
  private hop = 0;
  private stings: number;
  constructor(rig: Rig, defs: BoneDef[], private sting = false) {
    super(rig);
    const off = Object.fromEntries(defs.map((d) => [d[0], new THREE.Vector3(d[2], d[3], d[4])]));
    this.tall = off.root.y;
    this.stings = defs.filter((d) => /^t\d$/.test(d[0])).length;
    this.legs = (['L', 'R'] as const).flatMap((s) => [0, 1, 2, 3].map((i) => {
      const hip = off[`a${i}${s}`], a = off[`b${i}${s}`], b = off[`c${i}${s}`];
      const n = new THREE.Vector3().crossVectors(a, b).normalize();
      return { s, side: s === 'L' ? 1 : -1, i, hip, l1: a.length(), l2: b.length(), f1: frame(a, n, new THREE.Quaternion()).invert(), f2: frame(b, n, new THREE.Quaternion()).invert(), home: hip.clone().add(a).add(b).add(off.root).setY(0), at: new THREE.Vector3(NaN), from: new THREE.Vector3(), to: new THREE.Vector3(), step: 1, up: 0 };
    }));
    // Short legs in a hurry throw themselves forward a little further than they would reach standing.
    this.span = max(1.75, this.legs.reduce((q, l) => q + l.l1 + l.l2, 0) / 8);
  }
  /** From the body's own ground into the world. */
  private out(v: THREE.Vector3, into: THREE.Vector3) {
    const g = this.rig.group, s = g.scale.x || 1, c = cos(g.rotation.y) * s, n = sin(g.rotation.y) * s;
    return into.set(g.position.x + v.x * c + v.z * n, 0, g.position.z - v.x * n + v.z * c);
  }
  animate(dt: number, a: BeastAnim) {
    this.feel(dt, a, 6);
    const r = this.rig, g = r.group, s = g.scale.x || 1;
    const { t, wind, hit, hurt, dead } = this;
    const live = 1 - smooth(0, 0.6, dead);
    this.hop = damp(this.hop, min(1, (a.hop ?? 0) * 1.6), 20, dt);
    const leap = this.hop * live;
    // The body lies as the ground does.
    const [f, b, l, q] = [[0, 0.8], [0, -0.8], [0.8, 0], [-0.8, 0]].map(([x, z]) => this.under(a, x, z));
    const k = this.jumped ? 1e4 : 9;
    this.pitch = damp(this.pitch, atan2(f - b, 1.6), k, dt);
    this.bank = damp(this.bank, atan2(l - q, 1.6), k, dt);
    this.level = damp(this.level, (f + b + l + q) / 4, k, dt);
    r.clear();
    const go = smooth(0.1, 1.2, this.v);
    const breath = sin(t * 2.1);
    const lift = this.level + 0.012 * breath * (1 - go) + 0.02 * sin(t * 17) * go * live - wind * 0.09 + hit * 0.05 - hurt * 0.1 + (a.hop ?? 0) - (1 - live) * this.tall * (this.sting ? 0.42 : 0.56);
    const tilt = -this.pitch * live - wind * (this.sting ? 0.05 : 0.30) + hit * 0.16 - hurt * 0.14 - leap * 0.2;
    const roll = this.bank * live + hurt * 0.12 + (1 - live) * (this.sting ? 0.06 : 0.2);
    r.liftT = lift;
    r.slideT = -wind * 0.22 + hit * 0.38 - hurt * 0.15;
    r.set('root', tilt, sin(t * 0.6) * 0.05 * (1 - go) * live, roll);
    const body = GI.setFromEuler(E.set(tilt, sin(t * 0.6) * 0.05 * (1 - go) * live, roll));
    const inv = body.clone().invert();
    // Its hind part trails and pulses; a scorpion's sting hangs over its back and comes down over its head.
    if (this.sting) {
      for (let i = 0; i < this.stings; i++) {
        const lag = sin(t * 1.4 - i * 0.6) * 0.04;
        r.set(`t${i}`, (lag + wind * [-0.22, -0.16, -0.08, 0.05, 0.25][i] + hit * [0.55, 0.42, 0.30, 0.10, -0.55][i] + go * 0.03) * live + (1 - live) * [-0.85, -0.5, -0.35, -0.3, -0.2][i], (1 - live) * 0.12 * i + sin(t * 0.9 - i * 0.5) * 0.06 * live - this.turn * 0.03, 0);
      }
    }
    r.set('tail', (0.05 * breath + wind * (this.sting ? 0 : -0.35) + 0.05 * sin(t * 9) * go) * live + (1 - live) * 0.15, -this.turn * 0.06);
    r.set('head', 0.04 * sin(t * 1.1) * live + wind * 0.15, 0.1 * sin(t * 0.8) * (1 - go) * live);
    for (const [n, q2] of [['L', 1], ['R', -1]] as const) {
      // Fangs or claws.
      const chew = 0.08 * sin(t * 3.1 + q2) * live;
      r.set('fang' + n, -wind * 0.9 + hit * 0.4 + chew, 0, q2 * wind * 0.25);
      r.set('p1' + n, -wind * 0.45 + hit * 0.15 + chew * 0.4, q2 * (wind * 0.45 - hit * 0.6) + this.turn * 0.04, q2 * wind * 0.1);
      r.set('p2' + n, -wind * 0.15, q2 * (-wind * 0.5 + hit * 0.75));
      r.set('p3' + n, 0, q2 * (wind * 0.55 - hit * 0.35 + 0.12 * max(0, sin(t * 1.7 + q2 * 2)) * live));
      r.set('p4' + n, 0, -q2 * (wind * 0.45 - hit * 0.1 + 0.15 * max(0, sin(t * 1.7 + q2 * 2)) * live));
    }
    // Feet. The odd ones on one side go with the even ones on the other.
    const air = [0, 0];
    // In a hurry one lot may leave the ground a little before the other has landed.
    for (const e of this.legs) if (e.step < 0.6) air[(e.i + (e.side > 0 ? 0 : 1)) % 2]++;
    const vx = g.position.x - this.was.x, vz = g.position.z - this.was.z;
    const fast = hypot(vx, vz) / max(dt, 1e-3) / s;
    // A blow may throw it any way from one moment to the next; its feet take a little longer to make up their minds.
    const h = max(dt, 1e-3) * s;
    this.drift.set(this.jumped ? 0 : damp(this.drift.x, vx / h, 12, dt), 0, this.jumped ? 0 : damp(this.drift.z, vz / h, 12, dt));
    this.pace = this.drift.length();
    // The faster it goes the longer its steps are, rather than the more of them: how far a foot is set ahead, how far it is left behind, and how long it is in the air.
    const brisk = smooth(0.3, 5, this.pace);
    const [front, behind] = [lerp(0.1, this.span * 0.32, brisk), lerp(0.26, this.span * 0.22, brisk)];
    const quick = clamp((1.2 * (front + behind)) / max(0.1, this.pace), 0.15, 0.26);
    this.was.copy(g.position);
    for (const e of this.legs) {
      const team = (e.i + (e.side > 0 ? 0 : 1)) % 2;
      this.out(e.home, P);
      if (this.jumped || !(e.at.x === e.at.x)) {
        e.at.copy(P);
        e.step = 1;
      }
      // Aim ahead of where it will be needed.
      // The hind legs step further forward and the front ones less far, so that each works in the middle of its reach.
      const ahead = (front - (e.home.z - e.hip.z) * 0.24 * brisk) * smooth(0.2, 1, this.pace) * s;
      if (this.pace > 0.02) P.addScaledVector(this.drift, ahead / this.pace);
      const off = hypot(P.x - e.at.x, P.z - e.at.z) / s;
      if (e.step >= 1 && live > 0.9 && (off > (fast > 0.3 ? front + behind : 0.16)) && (!air[1 - team] || off > front + behind + 0.16)) {
        e.from.copy(e.at);
        e.step = 0;
        air[team]++;
      }
      if (e.step < 1) {
        e.step = min(1, e.step + dt / quick);
        e.to.copy(P);
        // Lifted gently and set down gently: neither the way nor the height begins with a start.
        const u = e.step * e.step * e.step * (e.step * (e.step * 6 - 15) + 10);
        e.at.lerpVectors(e.from, e.to, u);
        e.up = 16 * e.step * e.step * (1 - e.step) * (1 - e.step) * lerp(0.18, 0.3, brisk);
      } else e.up = 0;
      // Back into the body's own frame, where the leg is bent to reach it.
      const c = cos(g.rotation.y), n = sin(g.rotation.y);
      const [dx, dz] = [(e.at.x - g.position.x) / s, (e.at.z - g.position.z) / s];
      Q.set(dx * c - dz * n, 0, dx * n + dz * c);
      Q.y = this.under(a, Q.x, Q.z) + e.up;
      // In the air the legs gather under it; dead, they curl up.
      R.copy(e.home).multiplyScalar(0.62).setY(lift + this.tall - 0.42);
      Q.lerp(R, leap);
      R.set(e.home.x * 0.5, this.level + 0.10, e.home.z * 0.5 + r.slideT);
      Q.lerp(R, 1 - live);
      // The first pair is thrown up as a threat, then brought down.
      if (!this.sting && e.i === 0) {
        R.set(e.side * (0.42 + 0.05 * sin(t * 13 + e.side)), this.tall + 0.85, 1.15);
        Q.lerp(R, wind * live);
        R.set(e.side * 0.22, 0.12, 1.85);
        Q.lerp(R, hit * live);
      }
      P.copy(e.hip).applyQuaternion(body);
      P.y += this.tall + lift;
      P.z += r.slideT;
      Q.sub(P);
      // A foot never comes so close under its hip that the knee would have to turn over.
      const flat = hypot(Q.x, Q.z), least = Math.sqrt(max(0, (e.l2 - e.l1 * 0.6) ** 2 - Q.y * Q.y));
      const room = max(flat, -short(-flat, -least, 0.3 * e.l1)) / max(flat, 1e-3);
      [Q.x, Q.z] = [Q.x * room, Q.z * room];
      const d = max(within(Q.length(), (e.l1 + e.l2) * 0.997, 0.08), abs(e.l1 - e.l2) + 0.03);
      U.copy(Q).normalize();
      // The knee stands up and out, in the upright plane through hip and foot.
      N.set(e.side * 0.3, 1, 0);
      N.addScaledVector(U, -N.dot(U)).normalize();
      const open = (e.l1 * e.l1 + d * d - e.l2 * e.l2) / (2 * d);
      const h = Math.sqrt(max(0, e.l1 * e.l1 - open * open));
      P.copy(U).multiplyScalar(open).addScaledVector(N, h);
      Q.copy(U).multiplyScalar(d).sub(P);
      R.crossVectors(N, U);
      frame(P, R, G1).multiply(e.f1);
      frame(Q, R, G2).multiply(e.f2);
      E.setFromQuaternion(U4.copy(inv).multiply(G1), 'YXZ');
      r.set(`a${e.i}${e.s}`, E.x, E.y, E.z);
      E.setFromQuaternion(G1.invert().multiply(G2), 'YXZ');
      r.set(`b${e.i}${e.s}`, E.x, E.y, E.z);
    }
    r.apply(dt, 1e4);
  }
  private was = new THREE.Vector3();
  private pace = 0;
  private drift = new THREE.Vector3();
}
const U4 = new THREE.Quaternion();
