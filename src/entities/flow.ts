import * as THREE from 'three';
import type { BeastAnim } from './beasts';

/** How long a body takes to get from what it was doing into something else. A blow is quick, and its weight slow to gather again. */
const INTO = { windup: 0.24, strike: 0.13, hurt: 0.1, dead: 0.24, move: 0.3 };
const AFTER_BLOW = 0.42;
/** Turning faster than this, all at once, is a jump and not a movement. The legs of a runner turn faster than anything else. */
const [WILD, RUNS] = [26, 62];

const [A, B, C] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
const [V, P] = [new THREE.Vector3(), new THREE.Vector3()];

/** What is left of a difference `x` that changes by `v`, after `t` of `d` seconds: it leaves and arrives without a jerk, and never swings past. */
function fade(x: number, v: number, t: number, d: number): number {
  if (x < 0 || (x === 0 && v < 0)) return -fade(-x, -v, t, d);
  if (v < 0) d = Math.min(d, (-5 * x) / v);
  if (t >= d || d <= 0) return 0;
  const a = Math.max(0, (-8 * v * d - 20 * x) / (d * d)), d2 = d * d, d3 = d2 * d;
  return ((((-(a * d2 + 6 * v * d + 12 * x) / (2 * d3 * d2)) * t + (3 * a * d2 + 16 * v * d + 30 * x) / (2 * d2 * d2)) * t - (3 * a * d2 + 12 * v * d + 20 * x) / (2 * d3)) * t + a / 2) * t * t + v * t + x;
}

/** The difference between two ways of standing: how far apart they are, and how fast that changes. */
class Gap {
  private far: Float32Array;
  private rate: Float32Array;
  constructor(n: number) {
    this.far = new Float32Array(n * 3);
    this.rate = new Float32Array(n * 3);
  }
  open(i: number, v: THREE.Vector3, speed: Float32Array, own: Float32Array | null) {
    v.toArray(this.far, i * 3);
    for (let j = i * 3; j < i * 3 + 3; j++) this.rate[j] = speed[j] - (own ? own[j] : 0);
  }
  read(i: number, t: number, d: number) {
    const o = i * 3, { far, rate } = this;
    return V.set(fade(far[o], rate[o], t, d), fade(far[o + 1], rate[o + 1], t, d), fade(far[o + 2], rate[o + 2], t, d));
  }
}

/** A turn as a line to turn about, as long as the angle. */
function log(q: THREE.Quaternion) {
  const s = q.w < 0 ? -1 : 1, n = Math.hypot(q.x, q.y, q.z);
  const k = n < 1e-6 ? 2 * s : (2 * s * Math.atan2(n, Math.abs(q.w))) / n;
  return V.set(q.x * k, q.y * k, q.z * k);
}
function exp(v: THREE.Vector3, out: THREE.Quaternion) {
  const l = v.length(), k = l < 1e-6 ? 0.5 : Math.sin(l / 2) / l;
  return out.set(v.x * k, v.y * k, v.z * k, Math.cos(l / 2));
}

/**
 * Carries a body from one movement into the next. Whatever moves it may change its mind from one frame to another: the difference to
 * where the body was, and the speed it had, are kept and die away by themselves, so that no limb ever jumps.
 */
export class Flow {
  private list: THREE.Bone[];
  /** As the mover wants it, and as it was last shown. */
  private want: Float32Array;
  private shown: Float32Array;
  private spin: Float32Array;
  private own: Float32Array;
  private turn: Gap;
  /** The few bones that also change their place. */
  private loose: THREE.Bone[];
  private at: Float32Array;
  private seen: Float32Array;
  private go: Float32Array;
  private ownGo: Float32Array;
  private slip: Gap;
  private t = 9;
  private d = 0;
  private key = '';
  private state = '';
  private fresh = true;
  private again = false;
  private top = 0;
  private last = 0;

  constructor(bones: Record<string, THREE.Bone>, leave?: RegExp) {
    const names = Object.keys(bones).filter((n) => !leave?.test(n));
    this.list = names.map((n) => bones[n]);
    this.loose = names.filter((n, i) => !i || /^uF[LR]$/.test(n)).map((n) => bones[n]);
    const [n, m] = [this.list.length, this.loose.length];
    [this.want, this.shown] = [new Float32Array(n * 4), new Float32Array(n * 4)];
    [this.spin, this.own] = [new Float32Array(n * 3), new Float32Array(n * 3)];
    [this.at, this.seen, this.go, this.ownGo] = [0, 1, 2, 3].map(() => new Float32Array(m * 3));
    this.turn = new Gap(n);
    this.slip = new Gap(m);
  }

  /** Somebody new wears this body. */
  reset() {
    this.fresh = true;
  }

  /** Before the mover: it finds the body as it left it. */
  before() {
    if (this.fresh) return;
    this.list.forEach((b, i) => b.quaternion.fromArray(this.want, i * 4));
    this.loose.forEach((b, i) => b.position.fromArray(this.at, i * 3));
  }

  /** After the mover. */
  after(dt: number, a: BeastAnim) {
    const key = a.state + (a.state === 'windup' || a.state === 'strike' ? a.move ?? '' : '');
    const n = this.list.length;
    this.last = dt;
    let far = 0;
    for (let i = 0; i < n; i++) {
      const q = this.list[i].quaternion;
      if (!this.fresh) {
        const v = log(A.copy(q).multiply(B.fromArray(this.want, i * 4).conjugate()));
        far = Math.max(far, v.length());
        v.multiplyScalar(1 / dt).clampLength(0, 40).toArray(this.own, i * 3);
      }
      q.toArray(this.want, i * 4);
    }
    this.loose.forEach((b, i) => {
      if (!this.fresh) V.copy(b.position).sub(P.fromArray(this.at, i * 3)).multiplyScalar(1 / dt).clampLength(0, 20).toArray(this.ownGo, i * 3);
      b.position.toArray(this.at, i * 3);
    });
    if (this.fresh) {
      this.shown.set(this.want);
      this.seen.set(this.at);
      this.spin.fill(0);
      this.go.fill(0);
      [this.fresh, this.again, this.t, this.d, this.key, this.state, this.top] = [false, false, 9, 0, key, a.state, 0];
      return;
    }
    far /= dt;
    const jump = far > (a.state === 'move' && a.speed > 2 ? RUNS : WILD) && far > this.top * 2.2 && this.t > 0.05;
    this.top = far;
    if (key !== this.key || jump) {
      if (key !== this.key) this.d = a.state === 'move' && this.state === 'strike' ? AFTER_BLOW : INTO[a.state];
      else this.d = Math.max(0.16, this.d - this.t);
      [this.key, this.state] = [key, a.state];
      // How fast the new movement goes by itself can only be told from its second frame.
      this.begin(false);
      this.again = true;
    } else if (this.again) {
      this.again = false;
      this.d -= this.t;
      this.begin(true);
    }
    this.t += dt;
    const busy = this.t < this.d;
    for (let i = 0; i < n; i++) {
      const q = this.list[i].quaternion;
      if (busy) q.premultiply(exp(this.turn.read(i, this.t, this.d), C));
      log(A.copy(q).multiply(B.fromArray(this.shown, i * 4).conjugate())).multiplyScalar(1 / dt).clampLength(0, 40).toArray(this.spin, i * 3);
      q.toArray(this.shown, i * 4);
    }
    this.loose.forEach((b, i) => {
      if (busy) b.position.add(this.slip.read(i, this.t, this.d));
      V.copy(b.position).sub(P.fromArray(this.seen, i * 3)).multiplyScalar(1 / dt).clampLength(0, 20).toArray(this.go, i * 3);
      b.position.toArray(this.seen, i * 3);
    });
  }

  private begin(known: boolean) {
    this.t = 0;
    for (let i = 0; i < this.list.length; i++) {
      // On the second frame the new movement has already gone on by itself; that much is not part of the difference.
      B.fromArray(this.want, i * 4);
      if (known) B.premultiply(exp(P.fromArray(this.own, i * 3).multiplyScalar(-this.last), C));
      this.turn.open(i, log(A.fromArray(this.shown, i * 4).multiply(B.conjugate())), this.spin, known ? this.own : null);
    }
    this.loose.forEach((_, i) => {
      V.fromArray(this.seen, i * 3).sub(P.fromArray(this.at, i * 3));
      if (known) V.addScaledVector(P.fromArray(this.ownGo, i * 3), this.last);
      this.slip.open(i, V, this.go, known ? this.ownGo : null);
    });
  }
}
