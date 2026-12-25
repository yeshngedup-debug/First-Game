import * as THREE from 'three';
import { clamp, lerp, smooth, TAU } from '../core/math';
import type { AnimIn } from './humanoid';
import type { Rig } from './rig';
import { FALLS, RING, skirt, STRANDS } from './skeleton';

/** What the body is doing, for whatever hangs from it. */
export interface Sway {
  mode: AnimIn['mode'];
  /** Speed ahead, metres a second, and turning, radians a second. */
  speed: number;
  spin: number;
  /** Speed upwards, in the air. */
  vy: number;
  /** Height of the ground under the person's own origin, 0 unless in the air. */
  floor: number;
  /** True for a body that has just been set down somewhere: everything starts at rest. */
  fresh: boolean;
  /** Height of the ground above the person's own origin, at a place seen from the person. Level if left out. */
  ground?: (x: number, z: number) => number;
  /** How the person carries themselves, which says how their silk moves. */
  manner?: string;
}

/** Points on a chain: its three joints and its loose end. The first is fixed to the body. */
const N = FALLS + 1;
const LOCKS = STRANDS.length, CHAINS = RING + LOCKS, LOCK = RING;
/** How far the outer strands of hair may lie from the middle one. */
const PART = [0.035, 0.15];
/** Round places the legs take up, cloth thickness included: six down each leg. */
const KNOBS = 12;
const GIRTH = [0.088, 0.1, 0.094, 0.084, 0.068, 0.066];
/** How fast each piece of a chain swings, top to bottom, and how soon it settles. */
const QUICK = [0, 9, 7, 5.6], SETTLE = 0.6;
/** How the cloth gives way to a leg: from which angle on, how firmly, how closely it takes up the leg's speed, and its fastest swing. */
const CUSHION = 0.2, FIRM = 2000, TOUCH = 80, FASTEST = 12;
const LIGHT = [0, 46, 22, 13];
/** Half the angle between two chains of the robe. */
const HALF = Math.PI / RING;
/** How each person's silk moves: how quickly it falls back, how much the wind takes it, how broad its waves are and how fast they travel. */
interface Weave { quick: number; wind: number; wave: number; pace: number }
const SILK: Weave = { quick: 0.95, wind: 1, wave: 1, pace: 1 };
const WEAVES: Record<string, Weave> = {
  scholar: { quick: 0.82, wind: 1.12, wave: 1.3, pace: 0.92 },
  calm: SILK,
  bold: { quick: 1.2, wind: 0.8, wave: 0.65, pace: 1.1 },
  fell: { quick: 0.76, wind: 0.95, wave: 1.2, pace: 0.7 },
  // Thin silk: it answers every breath of air.
  grace: { quick: 0.8, wind: 1.2, wave: 1.3, pace: 0.9 },
  cool: { quick: 0.74, wind: 1.25, wave: 1.4, pace: 0.78 },
  lithe: { quick: 0.92, wind: 1.15, wave: 1.2, pace: 1.05 },
  free: { quick: 1.1, wind: 0.85, wave: 0.8, pace: 1 },
  wild: { quick: 1, wind: 1.05, wave: 1, pace: 1.1 },
};
/** How much of its length each part of a seated robe keeps, from the front round to the back: the rest lies in folds. */
const POOL = [0.56, 0.66, 0.6, 0.5, 0.44, 0.5, 0.6, 0.66];

const V = () => new THREE.Vector3();
/** For each of those: the angle a piece needs to pass it, and how far to the side it lies. */
const need = new Float32Array(KNOBS), beside = new Float32Array(KNOBS);
const [va, vb, vc, ux, uy, uz, hip, legs, slide, spread] = Array.from({ length: 10 }, V);
const [qh, qt, qc, qf, qs, qi, qw, qp, q1] = Array.from({ length: 9 }, () => new THREE.Quaternion());
const m4 = new THREE.Matrix4();
const DOWN = new THREE.Vector3(0, -1, 0);
/** The surface at a point: along the piece, then across it, as a turn from the world's axes. */
const facing = (out: THREE.Quaternion, along: THREE.Vector3, across: THREE.Vector3) => {
  uy.copy(along).normalize();
  ux.copy(across).addScaledVector(uy, -across.dot(uy));
  if (ux.lengthSq() < 1e-8) ux.set(1, 0, 0).addScaledVector(uy, -uy.x);
  ux.normalize();
  uz.crossVectors(ux, uy);
  return out.setFromRotationMatrix(m4.makeBasis(ux, uy, uz));
};
/** Closes in on a value, `k` times a second. */
const near = (dt: number, from: number, to: number, k: number) => to + (from - to) * Math.exp(-k * dt);
/** The larger of two, with the corner rounded over `k`. */
const over = (a: number, b: number, k: number) => {
  const h = Math.max(0, k - Math.abs(a - b));
  return Math.max(a, b) + (h * h) / (4 * k);
};

/**
 * Robes and hair of a sculpted person, worked out in the person's own frame.
 *
 * Each chain of the robe swings like a weight on a string, outward and sideways. Before it may hang, it has to pass over
 * whatever part of a leg lies in its way, as a cloth pulled over it would: every piece is raised at least to the line that
 * just touches the leg. So legs never come through, and the cloth moves as smoothly as they do.
 * Hair hangs in three strings of points that rest on the back, each with a beat of its own, so that it parts and closes.
 */
export class Drape {
  /** Where every point is. */
  private readonly p = new Float32Array(CHAINS * N * 3);
  /** Shape at rest: skirts seen from the hips, hair from the head. */
  private readonly cut = new Float32Array(CHAINS * N * 3);
  private readonly len = new Float32Array(CHAINS * N);
  private readonly faces: THREE.Quaternion[] = [];
  private readonly bones: THREE.Bone[] = [];
  /** Outward, and round to the next chain, for each chain: at rest, then as the body stands now. */
  private readonly out = new Float32Array(RING * 3);
  private readonly side = new Float32Array(RING * 3);
  private readonly turned = new Float32Array(RING * 3);
  /** Angle of every piece out from straight down: at rest, now, its speed, and the least the legs allow. */
  private readonly rest = new Float32Array(RING * N);
  private readonly ang = new Float32Array(RING * N);
  private readonly angV = new Float32Array(RING * N);
  private readonly least = new Float32Array(RING);
  private readonly lowWas = new Float32Array(RING * N);
  /** The same to the side. */
  private readonly lat = new Float32Array(RING * N);
  private readonly latV = new Float32Array(RING * N);
  /** To the side again, but only to lie over a leg. */
  private readonly aim = new Float32Array(RING * N);
  /** How much of its length each hem keeps while it brushes the ground. */
  private readonly tuck = new Float32Array(RING).fill(1);
  /** How far each point is from the next chain at rest, and how much further now. */
  private readonly wide = new Float32Array(RING * N);
  private readonly gap = new Float32Array(RING * N);
  /** Leg places seen from the hips: left, ahead, up, and girth. */
  private readonly knob = new Float32Array(KNOBS * 4);
  private readonly shrink = new Float32Array(RING).fill(1);
  /** Hair: speeds, last places, the way it would hang, and the trunk it lies on. */
  private readonly hv = new Float32Array(LOCKS * N * 3);
  private readonly was = new Float32Array(LOCKS * N * 3);
  private readonly lockTo = new Float32Array(LOCKS * N * 3);
  private readonly root = new Float32Array(LOCKS * 3);
  private readonly root0 = new Float32Array(LOCKS * 3);
  private readonly back = new Float32Array(12);
  /** Which way each piece lay across, last time. */
  private readonly turn = new Float32Array(CHAINS * N * 3);
  private seat = 0;
  private lie = 0;
  private lieHead = 0;
  /** 1 for somebody who has fallen: the robe goes with the legs from the start. */
  private fallen = 0;
  /** 1 for somebody in the water: cloth and hair weigh next to nothing there, and everything they do is slow. */
  private wet = 0;
  /** How strongly water drags the robe out behind a swimmer. */
  private stream = 0;
  private trail = 0.3;
  private speed = 0;
  /** How much the legs are moving, from 0 for somebody standing still: cloth hangs close to legs at rest. */
  private stir = 1;
  private readonly knobWas = new Float32Array(KNOBS * 4);
  private pull = 0;
  private drop = 0;
  private wave = Math.random() * 9;
  private t = Math.random() * 20;
  /** Clock of the waves, quicker in the wind, and the light air that comes now and then. */
  private tide = Math.random() * 20;
  private breath = 0;
  /** Whose silk it is until told otherwise. */
  manner = 'calm';
  private weave = SILK;

  constructor(private rig: Rig) {
    const B = rig.bones;
    const { cut, len, out, side, rest } = this;
    const from = (b: THREE.Object3D, top: THREE.Object3D) => {
      va.set(0, 0, 0);
      for (let o: THREE.Object3D | null = b; o && o !== top; o = o.parent) va.add(o.position);
      return va;
    };
    for (let c = 0; c < CHAINS; c++) {
      for (let n = 0; n < FALLS; n++) {
        const b = B[c < RING ? skirt(c, n + 1) : STRANDS[c - LOCK][n]];
        this.bones.push(b);
        from(b, c < RING ? B.hips : B.head).toArray(cut, (c * N + n) * 3);
      }
      const o = (c * N + 2) * 3;
      // The hem lies a little further out, a hand above the ground.
      if (c < RING) {
        cut[o + 3] = cut[o] * 1.19;
        cut[o + 4] = 0.128 - B.hips.position.y;
        cut[o + 5] = cut[o + 2] * 1.21;
      } else {
        cut[o + 3] = cut[o];
        cut[o + 4] = cut[o + 1] - 0.24;
        cut[o + 5] = cut[o + 2] - 0.012;
      }
    }
    // Slender people have slender legs: how far apart they stand tells.
    const slim = Math.min(1, B.thighL.position.x / 0.09);
    for (let i = 0; i < 12; i++) this.knob[i * 4 + 3] = GIRTH[i % 6] * slim;
    for (let d = 0; d < RING; d++) {
      const a = (d / RING) * TAU;
      out[d * 3] = Math.sin(a);
      out[d * 3 + 2] = Math.cos(a);
      side[d * 3] = Math.cos(a);
      side[d * 3 + 2] = -Math.sin(a);
    }
    for (let d = 0; d < RING; d++)
      for (let n = 1; n < N; n++) {
        const i = (d * N + n) * 3, j = (((d + 1) % RING) * N + n) * 3;
        this.wide[d * N + n] = Math.hypot(cut[i] - cut[j], cut[i + 1] - cut[j + 1], cut[i + 2] - cut[j + 2]);
      }
    this.turned.set(side);
    for (let c = 0; c < CHAINS; c++)
      for (let n = 1; n < N; n++) {
        const i = (c * N + n) * 3;
        va.set(cut[i] - cut[i - 3], cut[i + 1] - cut[i - 2], cut[i + 2] - cut[i - 1]);
        len[c * N + n] = va.length();
        if (c < RING) rest[c * N + n] = Math.atan2(va.x * out[c * 3] + va.z * out[c * 3 + 2], -va.y);
        if (c < RING) this.across(cut, c, n, vb);
        else vb.set(1, 0, 0);
        this.faces.push(facing(new THREE.Quaternion(), va, vb).invert());
      }
  }

  /** The way across chain `c` along its piece ending at `n`: partly from the chains on either side, partly the plain way round, which is steady where chains come close together. */
  private across(p: Float32Array, c: number, n: number, to: THREE.Vector3) {
    const i = (((c + 1) % RING) * N + n) * 3, j = (((c + RING - 1) % RING) * N + n) * 3, o = c * 3;
    to.set(p[i] - p[j] + p[i - 3] - p[j - 3], p[i + 1] - p[j + 1] + p[i - 2] - p[j - 2], p[i + 2] - p[j + 2] + p[i - 1] - p[j - 1]);
    const l = to.length() + 0.12;
    return to.set(to.x / l + this.turned[o] * 0.7, to.y / l + this.turned[o + 1] * 0.7, to.z / l + this.turned[o + 2] * 0.7);
  }

  /** Call once a frame, when hips, trunk, head and legs have their places. Sets the skirt and hair bones. */
  update(dt: number, s: Sway) {
    const sit = s.mode === 'sit';
    const swim = s.mode === 'swim';
    const loose = s.mode === 'air' || s.mode === 'glide' || s.mode === 'fly' || swim;
    const e = s.fresh ? 99 : dt;
    this.t += dt;
    const W = (this.weave = WEAVES[s.manner ?? this.manner] ?? SILK);
    this.wet = near(e, this.wet, +swim, swim ? 4 : 2.5);
    this.stream = near(e, this.stream, this.wet * this.lie * clamp(s.speed / 5), 5);
    this.tide = (this.tide + dt * W.pace * (1.5 + 0.22 * Math.min(12, s.speed)) * (1 - 0.3 * this.wet + 0.7 * this.stream)) % (TAU * 100);
    this.breath = 0.006 + 0.03 * Math.max(0, Math.sin(this.t * 0.45)) ** 3;
    this.seat = near(e, this.seat, +sit, 4.5);
    this.fallen = near(e, this.fallen, +(s.mode === 'dead'), 9);
    this.trail = near(e, this.trail, sit ? 0 : s.mode === 'dead' ? 1 : loose ? 0.8 : 0.3, 6);
    this.drop = near(e, this.drop, swim ? clamp(-s.vy / 5, -0.5, 0.8) * (1 - this.lie) : loose ? clamp(-s.vy / 9, -0.35, 1.2) : 0, 9);
    this.pull = s.fresh ? 0 : near(e, this.pull, clamp((s.speed - this.speed) / dt, -16, 16), 20);
    this.speed = s.speed;
    this.body(dt, s.fresh);
    if (s.fresh) {
      this.angV.fill(0);
      this.lat.fill(0);
      this.aim.fill(0);
      this.latV.fill(0);
      this.ang.set(this.rest);
      for (let i = 0; i < 30; i++) this.hang(0.03, s, !loose);
      this.root0.set(this.root);
      this.lay();
      for (let i = 0; i < 40; i++) this.flow(1 / 60, 1, s, !loose);
      this.hv.fill(0);
    } else {
      const n = Math.max(1, Math.ceil(dt / 0.018 - 0.01));
      for (let i = 0; i < n; i++) this.hang(dt / n, s, !loose);
      const m = clamp(Math.ceil(dt * 90 - 0.01), 1, 5);
      for (let i = 1; i <= m; i++) this.flow(dt / m, i / m, s, !loose);
    }
    if (loose) this.tuck.fill(1);
    this.root0.set(this.root);
    this.point(s.fresh ? 0 : dt);
    const r = this.rig.ripple;
    if (r) {
      const wind = clamp(s.speed / 12);
      const blow = sit || s.mode === 'dead' ? 0 : s.mode === 'ground' ? wind : Math.max(swim ? 0.7 : 0.45, wind);
      this.wave = (this.wave + dt * W.pace * (1.2 + 3.6 * blow) * (1 - 0.35 * this.wet)) % (TAU * 100);
      r.uWave.value.set((0.003 + 0.03 * blow * W.wave) * (1 - this.seat), this.wave, 0.016 * this.seat);
      r.uHem.value.z = Math.min(1, 1.15 * Math.max(this.seat, this.fallen));
    }
  }

  /** Reads the body: which way the robe falls, where the legs and the back are, and where the hair hangs from. */
  private body(dt: number, fresh: boolean) {
    const B = this.rig.bones, { knob, cut } = this;
    qh.copy(B.hips.quaternion);
    hip.copy(B.hips.position);
    // Places down each leg, first in the person's frame.
    vb.set(0, 0, 0);
    for (let i = 0; i < 2; i++) {
      const at = i * 6;
      const thigh = i ? B.thighR : B.thighL, shin = i ? B.shinR : B.shinL, foot = i ? B.footR : B.footL;
      va.copy(thigh.position).applyQuaternion(qh).add(hip);
      qt.copy(qh).multiply(thigh.quaternion);
      ux.copy(shin.position).applyQuaternion(qt);
      vc.copy(va).addScaledVector(ux, 0.55);
      vc.toArray(knob, at * 4);
      vc.copy(va.add(ux));
      vc.toArray(knob, (at + 1) * 4);
      qt.multiply(shin.quaternion);
      ux.copy(foot.position).applyQuaternion(qt);
      vc.copy(va).addScaledVector(ux, 0.5);
      vc.toArray(knob, (at + 2) * 4);
      vc.copy(va.add(ux));
      vc.toArray(knob, (at + 3) * 4);
      vb.addScaledVector(va, 0.5);
      qt.multiply(foot.quaternion);
      vc.set(0, -0.02, -0.04).applyQuaternion(qt).add(va);
      vc.toArray(knob, (at + 4) * 4);
      vc.set(0, -0.025, 0.125).applyQuaternion(qt).add(va);
      vc.toArray(knob, (at + 5) * 4);
    }
    // The robe falls plumb, or a little the way the legs trail; it goes with the hips only when the whole body lies down.
    const up = 1 - 2 * (qh.x * qh.x + qh.z * qh.z);
    this.lie = smooth(0.72, 0.25, up);
    vb.sub(hip).normalize();
    legs.set(vb.x, 0, vb.z + 0.05).normalize();
    va.copy(DOWN).lerp(vb, this.trail).normalize();
    qs.setFromUnitVectors(DOWN, va).multiply(q1.set(0, qh.y, 0, qh.w).normalize()).slerp(qh, this.lie);
    qi.copy(qs).invert();
    // Then round and out from the middle of the hips.
    for (let i = 0; i < 12; i++) {
      va.fromArray(knob, i * 4).sub(hip).applyQuaternion(qi);
      knob[i * 4] = va.x;
      knob[i * 4 + 1] = va.z;
      knob[i * 4 + 2] = va.y;
    }
    let quick = 0;
    for (let i = 0; i < 48; i++) if (i % 4 < 3) quick = Math.max(quick, Math.abs(knob[i] - this.knobWas[i]));
    this.knobWas.set(knob);
    const stir = smooth(0.12, 0.9, quick / Math.max(dt, 1e-3));
    this.stir = fresh ? 0.4 : stir > this.stir ? near(dt, this.stir, stir, 24) : near(dt, this.stir, stir, 1.6);
    for (let d = 0; d < RING; d++) {
      va.fromArray(this.side, d * 3).applyQuaternion(qs).toArray(this.turned, d * 3);
      this.shrink[d] = 1 - (1 - POOL[d]) * this.seat;
    }

    // Up the trunk to the head.
    va.copy(B.spine.position).applyQuaternion(qh).add(hip);
    qc.copy(qh).multiply(B.spine.quaternion);
    va.add(vb.copy(B.chest.position).applyQuaternion(qc));
    qc.multiply(B.chest.quaternion);
    va.toArray(this.back, 0);
    ux.set(1, 0, 0).applyQuaternion(qc).toArray(this.back, 3);
    uy.set(0, 1, 0).applyQuaternion(qc).toArray(this.back, 6);
    uz.set(0, 0, 1).applyQuaternion(qc).toArray(this.back, 9);
    va.add(vb.copy(B.neck.position).applyQuaternion(qc));
    qf.copy(qc).multiply(B.neck.quaternion);
    va.add(vb.copy(B.head.position).applyQuaternion(qf));
    qf.multiply(B.head.quaternion);
    const big = B.head.scale.x;
    for (let c = 0; c < LOCKS; c++) vb.fromArray(cut, (LOCK + c) * N * 3).multiplyScalar(big).applyQuaternion(qf).add(va).toArray(this.root, c * 3);
    // In a fall it starts to spread before the head is down.
    const flat = Math.max(smooth(0.6, 0.2, uy.y), this.fallen * smooth(0.97, 0.6, uy.y));
    this.lieHead = fresh ? flat : clamp(flat, this.lieHead - dt * 4, this.lieHead + dt * 4);
    // Hair falls plumb down the back, or lies spread on the ground beside the head.
    qw.set(0, qf.y, 0, qf.w).normalize().slerp(q1.set(0, qc.y, 0, qc.w).normalize(), 0.6);
    for (let c = 0; c < LOCKS; c++) for (let n = 1; n < N; n++) {
      const i = ((LOCK + c) * N + n) * 3;
      va.set(cut[i] - cut[i - 3], cut[i + 1] - cut[i - 2], cut[i + 2] - cut[i - 1]).multiplyScalar(big).applyQuaternion(qw);
      vb.copy(uy).multiplyScalar(0.55).addScaledVector(ux, 0.6 + 0.25 * n);
      vb.y = 0;
      vb.normalize();
      if (n === 2) spread.set(-vb.z, 0, vb.x);
      vb.multiplyScalar(this.len[(LOCK + c) * N + n] * big);
      va.lerp(vb, this.lieHead * (1 - this.wet));
      if (this.wet > 0.001) {
        // Under water it stands off from the head, and streams behind whoever lies along it.
        const l = this.len[(LOCK + c) * N + n] * big, off = [0, 0.3, -0.3][c];
        vb.set(off * 0.7, 0.05 + 0.1 * n, -0.9 + 0.12 * n).lerp(uz.set(off, 0.16, -1), this.lieHead).normalize().multiplyScalar(l);
        va.lerp(vb, this.wet * (0.42 + 0.58 * this.lieHead)).setLength(l);
      }
      va.toArray(this.lockTo, (c * N + n) * 3);
    }
  }

  /** Swings the robe on by `h` seconds and lays it over the legs, one row of pieces after another. */
  private hang(h: number, s: Sway, ground: boolean) {
    const { p, cut, len, out, side, rest, ang, angV, lowWas, lat, latV, aim, least, wide, gap, knob, seat, lie, shrink, tuck } = this;
    const { wet } = this, flat = lie * (1 - wet);
    const calm = 1 - Math.max(seat, flat);
    const W = this.weave, breath = this.breath * calm;
    const air = (s.speed / (1 + s.speed / 22) + (s.mode === 'fly' ? 1.5 : 0)) * calm * W.wind;
    const spin = clamp(s.spin, -7, 7), whirl = spin * spin * 0.011 * calm;
    // Air streaming past and weight thrown forward or back, in the frame the robe hangs in; then the pull of the ground.
    va.set(0, 0, -air * 0.056 - this.pull * 0.017 * calm).applyQuaternion(qi);
    const wx = va.x, wz = va.z;
    va.set(0, -1, 0).applyQuaternion(qi);
    // Somebody who falls has the robe sink onto the legs at once, not only when they lie flat.
    const sink = Math.max(lie, this.fallen) * (1 - 0.9 * wet);
    const gx = va.x * sink, gz = va.z * sink;
    for (let d = 0; d < RING; d++) {
      const i = d * N * 3;
      va.fromArray(cut, i).applyQuaternion(qh).add(hip).toArray(p, i);
    }
    for (let n = 1; n < N; n++) {
      const depth = 0.5 + 0.32 * n;
      // There is only so much cloth: where a stride draws it out before and behind, it closes in at the sides.
      let taut = 0;
      for (let d = 0; d < RING; d++) taut += gap[d * N + n];
      taut = clamp(taut / RING - 0.01, 0, 0.2) * calm;
      for (let d = 0; d < RING; d++) {
        const i = (d * N + n) * 3, o = d * 3;
        // The least angle that clears the legs, from the point this piece hangs from.
        va.fromArray(p, i - 3).sub(hip).applyQuaternion(qi);
        const r = va.x * out[o] + va.z * out[o + 2], e = va.x * side[o] + va.z * side[o + 2], y = va.y;
        let far = 0;
        for (let m = n; m < N; m++) far += len[d * N + m] * shrink[d];
        const free = rest[d * N + n] - 0.9;
        va.fromArray(out, o).applyQuaternion(qs);
        const hold = 1 - smooth(-0.1, -0.5, va.y) * flat;
        // Every chain goes just outside the legs as seen in its own direction, so that all of them together fit closely round both.
        let low = Math.max(-1.2, free);
        const was = ang[d * N + n - 1], sp = Math.sin(was), cp = Math.cos(was);
        for (let k = 0; k < KNOBS; k++) {
          const j = k * 4, kx = knob[j], kz = knob[j + 1];
          const R = knob[j + 3] + (n === 1 ? 0.026 : 0.018 * seat), v = kx * side[o] + kz * side[o + 2] - e, X = kx * out[o] + kz * out[o + 2];
          let x = X - r;
          const z = knob[j + 2] - y;
          if (n > 1 && calm > 0 && X > 0) {
            // Between two chains the cloth runs straight across, nearer to the body than either: a foot there needs both further out.
            const off = Math.abs(v - Math.sin(lat[d * N + n] + aim[d * N + n]) * len[d * N + n]), ph = Math.atan2(off, X), rho = Math.hypot(off, X);
            x += Math.max(0, (rho * Math.cos(HALF - Math.min(ph, HALF)) + R) / Math.cos(HALF) - X - R) * smooth(HALF * 2.2, HALF * 1.9, ph) * calm;
          }
          const D = Math.hypot(x, z) || 1e-4, near = (n === FALLS ? smooth(far + 0.6, far * 0.95, D) : smooth(far + 0.2, far * (k % 6 > 3 ? 0.76 : 0.5), D)) * (n === 1 ? Math.max(seat, smooth(0.1, 0.22, D)) : 1) * hold;
          need[k] = free;
          beside[k] = v / Math.hypot(D, v);
          if (near <= 0) continue;
          // The line that just touches it, rounded off where the cloth lies right against it.
          let t = Math.min(1.6 + 0.2 * seat, Math.atan2(x, -z) + Math.atan2(R, Math.sqrt(Math.max(0, D * D - R * R) + 0.05 * R * R)));
          // Once the piece above has reached past it, the cloth rolls over it and drops.
          if (n > 1) t = lerp(-over(-t, 2 * Math.atan(Math.max(0, 0.12 + 0.05 * seat - x * sp + z * cp) / (0.2 - 0.08 * seat)) - was - (n === FALLS ? 0.22 : 0.1), 0.15), t, n === FALLS ? 0 : seat);
          need[k] = free + (t - free) * near;
          low = over(low, need[k], 0.12);
        }
        // Where a leg holds it out, it is drawn round to lie over that leg.
        let sum = 1e-4, way = 0;
        for (let k = 0; k < KNOBS; k++) {
          const u = Math.max(0, need[k] - low + 0.35);
          sum += u * u;
          way += u * u * beside[k];
        }
        const q = d * N + n;
        least[d] = low;
        aim[q] = near(h, aim[q], clamp(way / sum, -0.8, 0.8) * smooth(-0.35, 0.05, low - ang[q]), 18);
      }
      for (let d = 0; d < RING; d++) {
        const q = d * N + n, i = q * 3, o = d * 3;
        // A neighbour that is lifted takes this one some of the way.
        const lifted = Math.max(least[(d + 1) % RING], least[(d + RING - 1) % RING]) - 0.85;
        const low = Math.max(least[d], lifted);
        // Long waves run from the waist down to the hem, twice round the robe.
        const ph = d * 1.571, flow = Math.sin(this.tide - n * 1.15 + ph) + Math.sin(this.tide * 1.63 - n * 1.4 - ph * 0.5) * 0.35;
        const fr = wx * out[o] + wz * out[o + 2], ft = wx * side[o] + wz * side[o + 2];
        const to = rest[q] + fr * depth + (whirl + this.drop * 0.34) * depth + flow * (air * 0.012 * W.wave + breath + 0.075 * wet + 0.05 * this.stream) * depth + (wet * 0.3 * (1 - lie) - this.stream * 0.17) * depth + (gx * out[o] + gz * out[o + 2]) * 0.95 + (n === FALLS ? seat * 0.52 : 0) - taut * 3 * depth;
        // Drawn to the side where the cloth is stretched wider.
        const even = clamp(gap[q] - gap[((d + RING - 1) % RING) * N + n], -0.4, 0.4) * 0.9;
        const aside = even + ft * depth * 0.8 - spin * 0.06 * depth * calm + Math.sin(this.tide * 0.8 - n * 0.9 + ph) * (air * 0.008 * W.wave + 0.06 * wet) + (gx * side[o] + gz * side[o + 2]) * 0.5;
        // Thrown up high it comes down sooner; the last of the way it floats.
        const w = QUICK[n] * W.quick * (1 + 1.4 * clamp(ang[q] - to, 0, 1.2)) * (1 - 0.5 * wet), z = 2 * w * (SETTLE + seat * 0.6 + lie * 0.4);
        // A cushion of air over the legs takes up their speed before they touch the cloth.
        const deep = Math.max(0, low + CUSHION * (1 - 0.6 * seat) * (0.18 + 0.82 * this.stir) - ang[q]), touch = smooth(0, CUSHION, deep) * TOUCH, speed = clamp((low - lowWas[q]) / h, -FASTEST, FASTEST);
        lowWas[q] = low;
        angV[q] = (angV[q] + (w * w * (to - ang[q]) + deep * FIRM + touch * speed) * h) / (1 + (z + touch) * h);
        latV[q] = (latV[q] + w * w * (aside - lat[q]) * h) / (1 + z * h);
        const had = ang[q];
        let a = over(had + angV[q] * h, low - 0.045, 0.15);
        if (a > 1.85) a = 1.85;
        ang[q] = a;
        if (a > had + angV[q] * h) angV[q] = Math.min((a - had) / h, FASTEST);
        lat[q] = clamp(lat[q] + latV[q] * h, -0.9, 0.9);

        // The piece at rest, swung outward and then to the side.
        const x = cut[i] - cut[i - 3], y = cut[i + 1] - cut[i - 2], z0 = cut[i + 2] - cut[i - 1];
        const r = x * out[o] + z0 * out[o + 2], e = x * side[o] + z0 * side[o + 2];
        const c = Math.cos(a - rest[q]), b = Math.sin(a - rest[q]);
        const L = len[q], aside1 = clamp(lat[q] + aim[q], -1.1, 1.1), cl = Math.cos(aside1), sl = Math.sin(aside1) * L;
        const r1 = (r * c - y * b) * cl, y1 = (y * c + r * b) * cl, e1 = e * cl + sl;
        va.set(r1 * out[o] + e1 * side[o], y1, r1 * out[o + 2] + e1 * side[o + 2]).applyQuaternion(qs);
        const l = shrink[d];
        if (ground) {
          // Which way it slides there: away from the body, or along the legs of one who lies down.
          vb.fromArray(out, o).applyQuaternion(qs);
          slide.set(vb.x, 0, vb.z).multiplyScalar(1 - this.fallen).addScaledVector(legs, this.fallen);
          vb.multiplyScalar(this.fallen * 0.35);
          slide.x += vb.x;
          slide.z += vb.z;
          slide.normalize();
          // It slides outward along the ground rather than into it.
          const g = (s.ground && calm < 0.9 ? s.ground(p[i - 3], p[i - 1]) : 0) + (0.036 + 0.02 * lie) + 0.03 * Math.max(0, 1 - n);
          const least = (g - p[i - 2]) / l, firm = Math.max(1 - calm, this.fallen);
          if (va.y < least) {
            const press = smooth(0, 0.45 * L, least - va.y), back = Math.min(0, va.x * slide.x + va.z * slide.z) * press;
            const X = va.x + slide.x * (0.4 * L * press - back), Z = va.z + slide.z * (0.4 * L * press - back);
            const yy = clamp(least, -L, L * 0.5), flat = Math.hypot(X, Z) || 1e-5;
            // A hem that only brushes the ground is taken in a little instead of kicking out.
            const on = smooth(0, 0.5 * L, least - va.y) * (n === FALLS ? firm : 1), k = lerp(1, Math.sqrt(Math.max(0, L * L - yy * yy)) / flat, on);
            va.lerp(vb.set(X * k, yy, Z * k), n === FALLS ? on : 1);
          }
          if (n === FALLS) tuck[d] = va.y < least - 1e-4 ? clamp(least / va.y, 0.45, 1) : 1;
        }
        p[i] = p[i - 3] + va.x * l;
        p[i + 1] = p[i - 2] + va.y * l;
        p[i + 2] = p[i - 1] + va.z * l;
      }
      for (let d = 0; d < RING; d++) {
        const i = (d * N + n) * 3, j = (((d + 1) % RING) * N + n) * 3;
        gap[d * N + n] = Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1], p[i + 2] - p[j + 2]) - wide[d * N + n];
      }
    }
  }

  /** Sets the hair down the way it hangs. */
  private lay() {
    const { p, root } = this;
    this.hv.fill(0);
    for (let c = 0; c < LOCKS; c++) for (let n = 0; n < N; n++) {
      const i = ((LOCK + c) * N + n) * 3;
      for (let k = 0; k < 3; k++) p[i + k] = n ? p[i + k - 3] + this.lockTo[(c * N + n) * 3 + k] : root[c * 3 + k];
    }
  }

  /** Moves the hair on by `h` seconds, to `f` of the way from the last frame to this one. */
  private flow(h: number, f: number, s: Sway, ground: boolean) {
    const { p, back: b } = this;
    for (let c = 0; c < LOCKS; c++) this.strand(c, h, f, s, ground);
    // The outer strands keep to their own side of the middle one, and near it.
    const m = LOCK * N;
    for (let c = 1; c < LOCKS; c++) for (let n = 1; n < N; n++) {
      const i = ((LOCK + c) * N + n) * 3, j = (m + n) * 3, side = c === 1 ? 1 : -1;
      const x = ((p[i] - p[j]) * b[3] + (p[i + 1] - p[j + 1]) * b[4] + (p[i + 2] - p[j + 2]) * b[5]) * side;
      const by = (clamp(x, PART[0], PART[1]) - x) * side * 0.6 * (1 - this.lieHead);
      for (let k = 0; k < 3; k++) p[i + k] += b[3 + k] * by;
    }
  }

  private strand(c: number, h: number, f: number, s: Sway, ground: boolean) {
    const { p, hv, was, root, root0, lockTo, len, back: b } = this;
    const { wet } = this;
    const at = c * N * 3, o = LOCK * N * 3 + at, on = 1 - this.lieHead * (1 - wet);
    // Each keeps its own time, and the outer ones are lighter.
    const late = [0, 1.9, 3.7][c], free = c ? 0.72 : 1;
    for (let i = 0; i < N * 3; i++) was[at + i] = p[o + i];
    for (let k = 0; k < 3; k++) p[o + k] = root0[c * 3 + k] + (root[c * 3 + k] - root0[c * 3 + k]) * f;
    const W = this.weave, soft = W.quick * W.quick * (1 - 0.62 * wet), sinks = this.lieHead * (1 - wet);
    const air = ((s.speed / (1 + s.speed / 22)) * 1.45 * W.wind + (s.mode === 'fly' ? 2 : 0)) * on;
    const damp = Math.exp(-4 * h), big = this.rig.bones.head.scale.x;
    for (let n = 1; n < N; n++) {
      const j = at + n * 3, i = o + n * 3, depth = n / FALLS;
      // One long wave from the crown to the tips, half a length behind at each joint.
      const flap = Math.sin(this.tide * 1.1 - n * 1.5 - late) * W.wave, stir = (air * 0.42 + this.breath * 12 + 1.7 * wet) * depth * on;
      hv[j] = (hv[j] + (-s.spin * p[i + 2] * 4.5 + flap * stir) * h) * damp;
      hv[j + 1] = (hv[j + 1] + (-9.8 * sinks + this.drop * 4 + Math.sin(this.tide * 1.45 - n * 1.7 - late * 1.3) * W.wave * (air * 0.3 + 1.5 * wet) * depth) * h) * damp;
      hv[j + 2] = (hv[j + 2] + (s.spin * p[i] * 4.5 - air * (1 - 0.6 * wet) * (0.72 + 0.4 * depth) * (1 + flap * 0.24) - this.pull * 0.12 * depth) * h) * damp;
      const l = LIGHT[n] * soft * free * h * h, q = l / (1 + l);
      for (let k = 0; k < 3; k++) {
        p[i + k] += hv[j + k] * h;
        p[i + k] += (p[i + k - 3] + lockTo[j + k] - p[i + k]) * q;
        hv[j + k] = clamp((p[i + k] - was[j + k]) / h, -6, 6);
      }
      if (on > 0) {
        // It lies on the back, not in it: broad across the shoulders, and it slips off their edge.
        const x = p[i] - b[0], y = p[i + 1] - b[1], z = p[i + 2] - b[2];
        const X = x * b[3] + y * b[4] + z * b[5], Y = x * b[6] + y * b[7] + z * b[8], Z = x * b[9] + y * b[10] + z * b[11];
        const deep = (0.152 * smooth(0.27, 0.16, Y) * smooth(0.3, 0.17, Math.abs(X)) + Z) * on;
        if (Z < 0.12 && deep > 0) for (let k = 0; k < 3; k++) p[i + k] -= b[9 + k] * deep;
      }
      const g = (ground && s.ground && this.lieHead > 0.1 ? s.ground(p[i], p[i + 2]) : 0) + 0.045;
      if (ground && p[i + 1] < g) p[i + 1] = g;
      const L = len[(LOCK + c) * N + n] * big;
      va.set(p[i] - p[i - 3], p[i + 1] - p[i - 2], p[i + 2] - p[i - 1]).normalize();
      vb.fromArray(lockTo, j).multiplyScalar(1 / L);
      // It never stands straight out.
      const lean = va.dot(vb), most = 0.72 - 0.2 * depth;
      if (lean < most) {
        va.addScaledVector(vb, -lean);
        va.multiplyScalar(Math.sqrt(1 - most * most) / (va.length() || 1)).addScaledVector(vb, most);
      }
      p[i] = p[i - 3] + va.x * L;
      p[i + 1] = p[i - 2] + va.y * L;
      p[i + 2] = p[i - 1] + va.z * L;
    }
  }

  /** Points every bone along its piece, turned the way the cloth faces there. */
  private point(dt: number) {
    const { p, bones, faces, turn } = this;
    for (let c = 0; c < CHAINS; c++) {
      qp.copy(c < RING ? qh : qf);
      for (let n = 1; n < N; n++) {
        const at = c * FALLS + n - 1, i = (c * N + n) * 3;
        va.set(p[i] - p[i - 3], p[i + 1] - p[i - 2], p[i + 2] - p[i - 1]);
        if (c < RING) this.across(p, c, n, vb);
        else {
          // Lying down, the outside of the hair faces up.
          vb.set(1, 0, 0).applyQuaternion(qw).lerp(spread, this.lieHead);
        }
        // It turns over gradually from the way it lay before.
        if (dt) vb.normalize().multiplyScalar(1 - Math.exp(-dt * (c < RING ? 28 : 14))).add(vc.fromArray(turn, i));
        facing(q1, va, vb).multiply(faces[at]);
        ux.toArray(turn, i);
        bones[at].quaternion.copy(qp.invert()).multiply(q1);
        qp.copy(q1);
      }
      if (c < RING) {
        bones[c * FALLS].scale.setScalar(this.shrink[c]);
        bones[c * FALLS + FALLS - 1].scale.setScalar(this.tuck[c]);
      }
    }
  }
}
