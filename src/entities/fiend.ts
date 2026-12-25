import * as THREE from 'three';
import { clamp, damp, lerp, reach as within, short, smooth } from '../core/math';
import type { BeastAnim } from './beasts';
import type { BoneDef, Rig } from './rig';

/** The bones a demon on two legs needs. The first is the root. */
export const FIEND_BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'jaw', ...['L', 'R'].flatMap((s) => ['uArm', 'fArm', 'hand', 'fing', 'thigh', 'shin', 'foot', 'toe'].map((n) => n + s))];

export const FLIT_BONES = ['root', 'chest', 'neck', 'head', 'jaw', 'tail', ...['L', 'R'].flatMap((s) => ['ear', 'w1', 'w2', 'w3', 'leg', 'foot'].map((n) => n + s))];

const TAU = Math.PI * 2;
const { sin, cos, atan2, hypot, abs, max, min, PI } = Math;
const wrap = (a: number) => a - TAU * Math.round(a / TAU);
/** From an angle to another by the share k, the shortest way round. */
const near = (a: number, b: number, k: number) => b + wrap(a - b) * (1 - k);
const arc = (t: number) => (t > 0 && t < 1 ? sin(t * PI) : 0);
/** Up and down again like an arc, but it leaves gently and arrives gently. */
const swell = (t: number) => (t > 0 && t < 1 ? 16 * t * t * (1 - t) * (1 - t) : 0);
/** Where a foot in the air is between its last step and its next: it leaves at the speed it was carried back, and moves back again as it lands. */
const swung = (u: number, duty: number) => -0.5 + u * u * (3 - 2 * u) - ((1 - duty) / duty) * u * (1 - u) * (1 - 2 * u);

/**
 * A way of holding oneself. Angles in turns of [x, y, z]: an arm swings forward and up as x falls, a left arm out to the side as z
 * grows; for the right arm y and z are mirrored, so that the same numbers do the same on either side. `up` raises the hips in shares of their height,
 * `go` moves them forward, `step` puts the left foot ahead of the right.
 */
interface Pose {
  up?: number;
  go?: number;
  step?: number;
  wide?: number;
  hips?: V3;
  spine?: V3;
  chest?: V3;
  neck?: V3;
  head?: V3;
  jaw?: number;
  /** Upper arm, elbow, hand. */
  L?: [V3, number, V3?];
  R?: [V3, number, V3?];
  L2?: [V3, number, V3?];
  R2?: [V3, number, V3?];
  L3?: [V3, number, V3?];
  R3?: [V3, number, V3?];
  /** Fingers: 0 as they were made, 1 closed, -1 spread. */
  fist?: number;
}
type V3 = [number, number, number];
interface Move {
  wind: Pose;
  hit: Pose;
  /** Turns about while it strikes, this many times. */
  spin?: number;
  /** Off the ground by this share of its height in the middle of the blow. */
  leap?: number;
  /** Runs through the blow. */
  run?: boolean;
  /** Its fists stay on the ground meanwhile. */
  low?: boolean;
  /** So heavy that it is on its way down before the blow lands: from this share of the wind-up on. */
  early?: number;
}
interface Style {
  /** Length of a stride against its legs, how high it steps, how it rolls from side to side, and how it bounces. */
  stride: number;
  step: number;
  roll: number;
  bounce: number;
  /** How far the knees stay bent. */
  crouch: number;
  /** How far the arms swing. */
  swing: number;
  /** Heaviness: how slowly it comes back from a blow. */
  heavy: number;
  /** At a run it bounds: the length of a stride, and the share of it a foot is on the ground. */
  bound?: [number, number];
  /** Goes on its knuckles, as great apes do. */
  knuckles?: boolean;
  rest: Pose;
  run?: Pose;
  moves: Record<string, Move>;
}

const SMASH: Move = {
  wind: { up: 0.02, step: 0.3, hips: [-0.06, 0, 0], spine: [-0.22, 0, 0], chest: [-0.34, 0, 0], neck: [0.16, 0, 0], head: [0.12, 0, 0], jaw: 0.4, L: [[-2.75, 0, -0.35], -0.55], R: [[-2.75, 0, -0.35], -0.55], fist: 1 },
  hit: { up: -0.24, go: 0.1, step: 0.42, hips: [0.3, 0, 0], spine: [0.42, 0, 0], chest: [0.4, 0, 0], neck: [-0.45, 0, 0], head: [-0.3, 0, 0], jaw: 0.6, L: [[-0.85, 0, -0.34], -0.12], R: [[-0.85, 0, -0.34], -0.12], fist: 1 },
};
const GORE: Move = {
  run: true,
  wind: { up: -0.17, go: -0.1, step: 0.5, hips: [0.3, 0, 0], spine: [0.28, 0, 0], chest: [0.24, 0, 0], neck: [0.15, 0, 0], head: [0.2, 0, 0], jaw: 0.25, L: [[0.55, 0, 0.15], -0.9], R: [[0.55, 0, 0.15], -0.9], fist: 1 },
  hit: { up: -0.1, go: 0.1, hips: [0.36, 0, 0], spine: [0.3, 0, 0], chest: [0.26, 0, 0], neck: [0.05, 0, 0], head: [-0.1, 0, 0], jaw: 0.5, L: [[0.7, 0, 0.3], -0.8], R: [[0.7, 0, 0.3], -0.8], fist: 1 },
};
/** One great swing from right to left with both hands behind it. */
const SWEEP: Move = {
  wind: { up: -0.1, step: 0.36, wide: 0.2, hips: [0.04, -0.4, 0], spine: [0.04, -0.5, 0], chest: [0.04, -0.6, 0.06], neck: [0, 0.6, 0], head: [0, 0.6, 0], jaw: 0.25, L: [[-1.0, 0.9, -0.55], -0.7], R: [[-0.5, -0.3, 0.75], -0.5, [0, -0.3, 0]] },
  hit: { up: -0.16, go: 0.06, step: -0.1, wide: 0.3, hips: [0.08, 0.45, 0], spine: [0.1, 0.55, 0], chest: [0.1, 0.7, -0.06], neck: [0, -0.5, 0], head: [0, -0.45, 0], jaw: 0.55, L: [[0.1, 0, 0.7], -0.5], R: [[-1.15, 0.7, 0.1], -0.1, [0.6, 0, 0]] },
};
/** The weapon comes down from above in one hand, the other thrown out for balance. */
const CHOP: Move = {
  wind: { up: 0.03, step: 0.34, hips: [-0.05, -0.2, 0], spine: [-0.18, -0.25, 0], chest: [-0.24, -0.25, 0], neck: [0.12, 0.3, 0], head: [0.1, 0.3, 0], jaw: 0.3, L: [[-1.35, 0, 0.1], -0.5], R: [[-2.7, 0, 0.0], -0.95, [0.2, 0, 0]] },
  hit: { up: -0.22, go: 0.12, step: -0.42, hips: [0.26, 0.15, 0], spine: [0.34, 0.2, 0], chest: [0.32, 0.22, 0], neck: [-0.4, -0.2, 0], head: [-0.25, -0.15, 0], jaw: 0.6, L: [[0.55, 0, 0.5], -0.4], R: [[-0.95, 0, -0.1], -0.05, [0.75, 0, 0]] },
};
/** The point goes first and the body follows. */
const LUNGE: Move = {
  run: true,
  wind: { up: -0.13, go: -0.12, step: 0.45, hips: [0.05, -0.5, 0], spine: [0.05, -0.45, 0], chest: [0.05, -0.4, 0], neck: [0, 0.6, 0], head: [0, 0.65, 0], L: [[-1.25, 0.3, 0.1], -0.35], R: [[0.65, 0, 0.35], -1.35, [0.75, 0, 0]] },
  hit: { up: -0.17, go: 0.12, hips: [0.22, 0.2, 0], spine: [0.18, 0.2, 0], chest: [0.16, 0.25, 0], neck: [-0.3, -0.25, 0], head: [-0.15, -0.3, 0], jaw: 0.5, L: [[0.7, 0, 0.4], -0.6], R: [[-1.2, 0, 0], -0.1, [1.35, 0, 0]] },
};

const RAISED = (x: number): V3 => [x, 0, 0];
export const STYLES: Record<string, Style> = {
  imp: {
    stride: 1.35, step: 0.34, roll: 0.16, bounce: 0.09, crouch: 0.12, swing: 0.5, heavy: 0, bound: [3.5, 0.22],
    rest: { hips: [0.08, 0, 0], neck: [-0.12, 0, 0], head: [-0.08, 0, 0], jaw: 0.12, L: [[-0.35, 0, -0.1], -0.75], R: [[-0.35, 0, -0.1], -0.75], fist: 0.1 },
    run: { up: -0.12, hips: [0.3, 0, 0], neck: [-0.2, 0, 0], head: [-0.15, 0, 0], jaw: 0.3, L: [[0.5, 0, 0.2], -0.8], R: [[0.5, 0, 0.2], -0.8] },
    moves: {
      bite: {
        leap: 0.42,
        wind: { up: -0.26, go: -0.1, step: 0.2, hips: [0.2, 0, 0], spine: [0.1, 0, 0], chest: [-0.15, 0, 0], neck: [-0.2, 0, 0], head: [-0.1, 0, 0], jaw: 0.1, L: [[-2.1, 0, 0.45], -1.2], R: [[-2.1, 0, 0.45], -1.2], fist: -0.8 },
        hit: { up: -0.05, go: 0.2, hips: [0.4, 0, 0], spine: [0.25, 0, 0], chest: [0.25, 0, 0], neck: [-0.4, 0, 0], head: [-0.3, 0, 0], jaw: 0.75, L: [[-0.95, 0, -0.35], -0.2], R: [[-0.95, 0, -0.35], -0.2], fist: 0.5 },
      },
    },
  },
  brute: {
    stride: 1.02, step: 0.16, roll: 0.17, bounce: 0.03, crouch: 0.05, swing: 0.34, heavy: 1,
    rest: { L: [[-0.1, 0, -0.18], -0.25], R: [[-0.1, 0, -0.18], -0.25], jaw: 0.06, fist: 0.35 },
    run: { hips: [0.14, 0, 0], neck: [-0.1, 0, 0], jaw: 0.2, L: [[-0.1, 0, 0], -0.6], R: [[-0.1, 0, 0], -0.6], fist: 0.8 },
    moves: { slam: SMASH, charge: GORE },
  },
  ape: {
    stride: 1.5, step: 0.2, roll: 0.1, bounce: 0.05, crouch: 0.08, swing: 0.2, heavy: 0.8, knuckles: true,
    rest: { up: -0.04, hips: [0.3, 0, 0], spine: [0.2, 0, 0], chest: [0.12, 0, 0], neck: [-0.3, 0, 0], head: [-0.2, 0, 0], jaw: 0.04, wide: 0.5, L: [[-0.35, 0, 0], -0.3], R: [[-0.35, 0, 0], -0.3], fist: 0.75 },
    run: { up: -0.1, hips: [0.46, 0, 0], spine: [0.22, 0, 0], chest: [0.12, 0, 0], neck: [-0.38, 0, 0], head: [-0.26, 0, 0], jaw: 0.25 },
    moves: {
      // It stands up to its full height and brings both fists down.
      slam: { early: 0.74, wind: { ...SMASH.wind, up: 0.06, hips: [-0.1, 0, 0], jaw: 0.75, wide: 0.6 }, hit: { ...SMASH.hit, up: -0.2, wide: 0.7, jaw: 0.7 } },
      charge: { low: true, run: true, wind: { up: -0.14, go: -0.12, hips: [0.45, 0, 0], spine: [0.25, 0, 0], chest: [0.15, 0, 0], neck: [-0.25, 0, 0], head: [-0.3, 0, 0], jaw: 0.6, wide: 0.7, fist: 0.8 }, hit: { up: -0.1, go: 0.1, hips: [0.55, 0, 0], spine: [0.22, 0, 0], chest: [0.12, 0, 0], neck: [-0.4, 0, 0], head: [-0.3, 0, 0], jaw: 0.8, wide: 0.4, fist: 0.8 } },
    },
  },
  golem: {
    stride: 0.98, step: 0.15, roll: 0.14, bounce: 0.025, crouch: 0.03, swing: 0.3, heavy: 1.2,
    rest: { L: [[-0.05, 0, -0.1], -0.2], R: [[-0.05, 0, -0.1], -0.2], fist: 0.5 },
    run: { hips: [0.16, 0, 0], neck: [-0.1, 0, 0], L: [[-0.1, 0, 0], -0.5], R: [[-0.1, 0, 0], -0.5], fist: 0.8 },
    moves: { slam: SMASH, charge: GORE, sweep: { wind: { ...SWEEP.wind, L: [[-0.7, -0.3, 0.9], -0.5], R: [[-0.5, -0.5, 1.15], -0.3], fist: 1 }, hit: { ...SWEEP.hit, L: [[0.4, 0, 0.6], -0.4], R: [[-1.3, 0.9, 0.2], -0.15], fist: 1 } } },
  },
  lord: {
    stride: 1.12, step: 0.15, roll: 0.06, bounce: 0.02, crouch: 0.03, swing: 0.16, heavy: 0.7,
    rest: { chest: [-0.06, 0, 0], step: 0.12, L: [[0.1, 0, -0.05], -0.45], R: [[0.0, 0, -0.05], -1.05, [-0.15, 0, 0]] },
    run: { hips: [0.16, 0, 0], neck: [-0.1, 0, 0], L: [[0.2, 0, 0.1], -0.8], R: [[0.35, 0, 0.12], -0.75, [0.4, 0, 0]] },
    moves: { slam: CHOP, charge: LUNGE, sweep: SWEEP },
  },
  ox: {
    stride: 1.05, step: 0.17, roll: 0.12, bounce: 0.03, crouch: 0.05, swing: 0.2, heavy: 1,
    rest: { step: 0.14, L: [[0.05, 0, -0.1], -0.35], R: [[-0.1, 0, -0.08], -1.1, [-0.05, 0, 0]] },
    run: { hips: [0.2, 0, 0], neck: [-0.05, 0, 0], L: [[0, 0, 0.05], -0.7], R: [[0.25, 0, 0.15], -0.8, [0.4, 0, 0]] },
    moves: { slam: CHOP, charge: GORE, sweep: SWEEP },
  },
  horse: {
    stride: 1.2, step: 0.2, roll: 0.07, bounce: 0.035, crouch: 0.03, swing: 0.24, heavy: 0.5,
    rest: { step: 0.1, L: [[0.05, 0, -0.05], -0.5], R: [[-0.15, 0, 0], -0.9, [0.35, 0, 0]] },
    run: { hips: [0.2, 0, 0], neck: [-0.12, 0, 0], L: [[0.2, 0, 0], -0.8], R: [[0.1, 0, 0.2], -0.9, [0.3, 0, 0]] },
    moves: {
      slam: CHOP,
      sweep: SWEEP,
      // Whirls the hook overhead, then lets it fly.
      hook: {
        wind: { up: -0.05, step: 0.4, hips: [-0.04, -0.4, 0], spine: [-0.1, -0.35, 0], chest: [-0.15, -0.35, 0], neck: [0.05, 0.5, 0], head: [0, 0.55, 0], jaw: 0.2, L: [[-1.35, 0.1, 0.05], -0.1], R: [[-2.45, 0, 0.35], -0.75, [0.3, 0, 0]] },
        hit: { up: -0.16, go: 0.1, step: -0.45, hips: [0.16, 0.35, 0], spine: [0.18, 0.3, 0], chest: [0.16, 0.35, 0], neck: [-0.2, -0.45, 0], head: [-0.1, -0.4, 0], jaw: 0.6, L: [[0.6, 0, 0.45], -0.4], R: [[-1.45, 0, -0.05], 0.1, [1.3, 0, 0]] },
      },
    },
  },
  asura: {
    stride: 1.05, step: 0.15, roll: 0.05, bounce: 0.02, crouch: 0.03, swing: 0.1, heavy: 0.6,
    rest: { chest: [-0.05, 0, 0], step: 0.15, wide: 0.1, L: [[-0.35, 0, 0.05], -0.75, [0.25, 0, 0]], R: [[-0.35, 0, 0.05], -0.75, [0.25, 0, 0]], L2: [[0, 0, 0], 0, [-0.9, 0, 0]], R2: [[0, 0, 0], 0, [-0.9, 0, 0]], L3: [[0, 0, 0], 0], R3: [[0, 0, 0], 0] },
    run: { hips: [0.18, 0, 0], neck: [-0.12, 0, 0], L: [[0.3, 0, 0.1], -0.6], R: [[0.3, 0, 0.1], -0.6], L2: [[0, 0.35, 0], 0, [-0.7, 0, 0]], R2: [[0, 0.35, 0], 0, [-0.7, 0, 0]] },
    moves: {
      slam: {
        wind: { ...CHOP.wind, L: [[-2.2, 0, 0.2], -0.8], L2: [[-0.35, 0.3, 0.3], 0.2, [-1.4, 0, 0]], R2: [[-0.35, 0.3, 0.3], 0.2, [-1.4, 0, 0]], L3: [[0.4, 0, 0.5], -0.3], R3: [[0.4, 0, 0.5], -0.3] },
        hit: { ...CHOP.hit, step: 0.4, L: [[-0.95, 0, -0.1], -0.05, [0.75, 0, 0]], L2: [[0.9, -0.5, -0.7], -0.2, [0.4, 0, 0]], R2: [[0.9, -0.5, -0.7], -0.2, [0.4, 0, 0]], L3: [[-0.5, 0, -0.1], -0.2], R3: [[-0.5, 0, -0.1], -0.2] },
      },
      charge: { ...LUNGE, hit: { ...LUNGE.hit, L2: [[0.5, -0.8, 0], 0, [0.5, 0, 0]], R2: [[0.5, -0.8, 0], 0, [0.5, 0, 0]] } },
      sweep: SWEEP,
      // Every arm straight out, turning like a wheel of blades.
      whirl: {
        spin: 3,
        wind: { up: -0.14, wide: 0.35, spine: [0.05, -0.4, 0], chest: [0.05, -0.6, 0], neck: [0, 0.4, 0], head: [0, 0.4, 0], jaw: 0.4, L: [[-0.3, 0, 0.9], -0.2, [0.3, 0, 0]], R: [[-0.3, 0, 0.9], -0.2, [0.3, 0, 0]], L2: [[0, 0.4, -0.2], 0.3, [-0.6, 0, 0]], R2: [[0, 0.4, -0.2], 0.3, [-0.6, 0, 0]], L3: [[0, 0, 0.6], -0.2], R3: [[0, 0, 0.6], -0.2] },
        hit: { up: -0.1, wide: 0.4, jaw: 0.7, L: [[-0.2, 0, 1.05], 0.1, [0.2, 0, 0]], R: [[-0.2, 0, 1.05], 0.1, [0.2, 0, 0]], L2: [[0, 0, -0.35], 0.9, [0.2, 0, 0]], R2: [[0, 0, -0.35], 0.9, [0.2, 0, 0]], L3: [[0, 0, 0.75], 0.2], R3: [[0, 0, 0.75], 0.2] },
      },
      // All six weapons lifted to the wheel of fire, then flung down.
      storm: {
        wind: { up: 0.05, spine: [-0.15, 0, 0], chest: [-0.25, 0, 0], neck: [0.1, 0, 0], jaw: 0.6, L: [[-2.6, 0, 0.45], -0.3], R: [[-2.6, 0, 0.45], -0.3], L2: [[-0.2, 0, 0.55], 0.1, RAISED(-1.5)], R2: [[-0.2, 0, 0.55], 0.1, RAISED(-1.5)], L3: [[-1.6, 0, 0.6], -0.4], R3: [[-1.6, 0, 0.6], -0.4] },
        hit: { up: -0.12, go: 0.05, spine: [0.2, 0, 0], chest: [0.25, 0, 0], neck: [-0.25, 0, 0], jaw: 0.8, L: [[-1.1, 0, 0.2], -0.1, [0.6, 0, 0]], R: [[-1.1, 0, 0.2], -0.1, [0.6, 0, 0]], L2: [[0.8, -0.4, -0.4], 0, [0.3, 0, 0]], R2: [[0.8, -0.4, -0.4], 0, [0.3, 0, 0]], L3: [[-0.7, 0, 0.2], 0], R3: [[-0.7, 0, 0.2], 0] },
      },
    },
  },
};

interface Leg {
  side: number;
  s: 'L' | 'R';
  hip: V3;
  /** From the ankle to the ball of the foot: down and forward. */
  ball: number[];
  thigh: [number, number];
  shin: [number, number];
  /** Where the ankle stands, and how high over the sole it is. */
  at: V3;
}
interface Strand {
  bone: string;
  /** Which bone of its chain, counted from the body. */
  i: number;
  kind: 'front' | 'back' | 'hair' | 'tail' | 'scarf';
  side: number;
  x: number;
  vx: number;
  z: number;
  vz: number;
}
const ARMS = [['L', 'R'], ['L2', 'R2'], ['L3', 'R3']] as const;

/** Moves a demon on two legs. Its feet are planned first and the legs bent to reach them; the rest is held between a few strong poses. */
export class Fiend {
  private legs: Leg[];
  private tall: number;
  private long: number;
  private prone: number;
  private pairs: number;
  private strands: Strand[] = [];
  private t = Math.random() * 20;
  private ph = Math.random();
  private last = new THREE.Vector3(NaN, 0, 0);
  private yaw = 0;
  private turn = 0;
  private vx = 0;
  private vz = 0;
  private wind = 0;
  private hit = 0;
  private hurt = 0;
  private dead = 0;
  private fall = Math.random() < 0.5 ? 1 : -1;
  private move: Move | null = null;
  private spun = 0;
  private face = 0;
  private hop = 0;
  private level = 0;
  private look = 0;
  private lookTo = 0;
  private lookAt = 0;
  private push = 0;
  /** How much it walks, how much of that is a run, and how long its strides are for a walk. */
  private held = [0, 0, 0];
  /** Which way it goes, seen from itself: to the side and ahead. */
  private way = [0, 1];
  private beat = 0;
  /** From the hips up to each shoulder, and down to the fist, as seen from the side. */
  private fore: { up: [number, number][]; l1: [number, number]; l2: [number, number]; fist: [number, number]; z: number };
  /** Told when a foot comes down hard. */
  onStep?: () => void;

  constructor(private rig: Rig, defs: BoneDef[], private style: Style) {
    const off = new Map(defs.map(([n, p, x, y, z]) => [n, { p, v: [x, y, z] as V3 }]));
    const place = (n: string): V3 => {
      const q = off.get(n)!;
      const o = q.p ? place(q.p) : [0, 0, 0];
      return [o[0] + q.v[0], o[1] + q.v[1], o[2] + q.v[2]];
    };
    this.tall = place('hips')[1];
    this.legs = (['L', 'R'] as const).map((s) => ({ s, side: s === 'L' ? 1 : -1, hip: off.get('thigh' + s)!.v, ball: [off.get('toe' + s)!.v[1], off.get('toe' + s)!.v[2]], thigh: [off.get('shin' + s)!.v[1], off.get('shin' + s)!.v[2]], shin: [off.get('foot' + s)!.v[1], off.get('foot' + s)!.v[2]], at: place('foot' + s) }));
    this.long = hypot(...this.legs[0].thigh) + hypot(...this.legs[0].shin);
    // Fallen on its face it lies as far over as its head allows, which rests on the ground and not in it.
    const [hy, hz] = [place('head')[1] - this.tall, place('head')[2] - place('hips')[2]];
    this.prone = clamp(Math.acos(clamp((this.tall * 0.17 - this.long * 0.143) / hypot(hy, hz), -1, 1)) - atan2(hz, hy), 0.9, 1.42);
    this.pairs = off.has('uArm2L') ? 3 : 1;
    const yz = (n: string): [number, number] => [off.get(n)?.v[1] ?? 0, off.get(n)?.v[2] ?? 0];
    const clav = off.get('uArmL')!.p === 'chest' ? [0, 0] : yz(off.get('uArmL')!.p!);
    this.fore = { up: [yz('spine'), yz('chest'), [clav[0] + yz('uArmL')[0], clav[1] + yz('uArmL')[1]]], l1: yz('fArmL'), l2: yz('handL'), fist: yz('fingL'), z: place('uArmL')[2] };
    for (const [n] of defs) {
      const m = /^(skF|skB|hair|tail|scarf)(\d)([LR]?)$/.exec(n);
      if (m) this.strands.push({ bone: n, i: +m[2], kind: m[1] === 'skF' ? 'front' : m[1] === 'skB' ? 'back' : (m[1] as 'hair'), side: m[3] === 'R' ? -1 : 1, x: 0, vx: 0, z: 0, vz: 0 });
    }
  }

  reset() {
    this.wind = this.hit = this.hurt = this.dead = this.spun = this.hop = this.vx = this.vz = 0;
    this.last.x = NaN;
    this.fall = Math.random() < 0.5 ? 1 : -1;
  }

  /** How the body really moves over the ground, seen from itself. */
  private travel(dt: number, speed: number) {
    const g = this.rig.group;
    const s = g.scale.x || 1;
    let [x, z] = [0, 0];
    const [dx, dz] = [g.position.x - this.last.x, g.position.z - this.last.z];
    const far = hypot(dx, dz) / max(dt, 1e-3);
    if (far < 30 * s) {
      const [c, n] = [cos(g.rotation.y), sin(g.rotation.y)];
      x = (dx * c - dz * n) / dt / s;
      z = (dx * n + dz * c) / dt / s;
    }
    if (hypot(x, z) < 0.2 && speed > 0.4) [x, z] = [0, speed / Math.sqrt(s)];
    const spin = far < 30 * s ? clamp(wrap(g.rotation.y - this.yaw) / max(dt, 1e-3), -6, 6) : 0;
    this.last.copy(g.position);
    this.yaw = g.rotation.y;
    this.vx = damp(this.vx, x, 10, dt);
    const was = this.vz;
    this.vz = damp(this.vz, z, 10, dt);
    this.push = damp(this.push, (this.vz - was) / max(dt, 1e-3), 8, dt);
    this.turn = damp(this.turn, spin, 6, dt);
  }
  private under(a: BeastAnim, x: number, z: number) {
    if (!a.ground) return 0;
    const g = this.rig.group;
    const s = g.scale.x || 1;
    const [c, n] = [cos(g.rotation.y) * s, sin(g.rotation.y) * s];
    return clamp((a.ground(g.position.x + x * c + z * n, g.position.z - x * n + z * c) - g.position.y) / s, -0.4, 0.4);
  }

  animate(dt: number, a: BeastAnim) {
    const r = this.rig;
    const st = this.style;
    if (this.dead > 0.3 && a.state !== 'dead') this.reset();
    this.t += dt;
    const t = this.t;
    this.travel(dt, a.state === 'dead' ? 0 : a.speed);
    if (a.state === 'windup' || a.state === 'strike') {
      const m = st.moves[a.move ?? ''] ?? Object.values(st.moves)[0];
      if (m !== this.move) this.move = m;
    }
    const mv = this.move ?? Object.values(st.moves)[0];
    // Draws back slowly at first, then holds; the blow itself is over in a blink and its weight is slow to gather again.
    const early = mv.early && a.state === 'windup' ? smooth(mv.early, 1, a.t) : 0;
    this.wind = damp(this.wind, a.state === 'windup' ? smooth(0, 0.7, a.t) * (1 - early) : 0, a.state === 'strike' ? (mv.early ? 18 : 34) : lerp(10, 18, early), dt);
    this.hit = damp(this.hit, a.state === 'strike' ? 1 : early, a.state === 'strike' || early ? (mv.early ? 18 : 26) : lerp(8, 4.5, st.heavy), dt);
    this.hurt = damp(this.hurt, a.state === 'hurt' ? 1 : 0, a.state === 'hurt' ? 26 : 7, dt);
    this.dead = a.state === 'dead' ? min(1, this.dead + dt / 0.75) : 0;
    this.hop = damp(this.hop, a.state === 'strike' ? arc(a.t * 0.85 + 0.12) * (mv.leap ?? 0) : 0, 24, dt);
    if (mv.spin && a.state === 'strike') this.spun = a.t * TAU * mv.spin;
    else if (this.spun) this.spun = this.spun > PI * 2 * (mv.spin ?? 1) - 0.4 ? 0 : this.spun;
    this.face = damp(this.face, [0, 1.62, -1.62][a.face ?? 0], 5, dt);
    const { wind, hit, hurt, dead } = this;
    const live = 1 - smooth(0, 0.35, dead);

    // How it goes: a walk that swings over its feet, or a run that leaves the ground.
    const L = this.long;
    const v = hypot(this.vx, this.vz) * live;
    // Whoever is struck down in the middle of a stride keeps it until the ground takes it away.
    if (a.state !== 'dead') {
      // Its first step begins with one foot under it and the other just passing, wherever it stopped the last time.
      if (this.held[0] < 0.02) this.ph = 0.55;
      this.held = [damp(this.held[0], smooth(0.08, 0.7, v), 13, dt), damp(this.held[1], smooth(L * 2.0, L * 3.6, v), 7, dt), min(1, v / (L * 2))];
    }
    const [tread, run, quick] = this.held;
    const go = tread * live;
    const stride = st.stride * L * lerp(1.05 + 0.42 * quick, st.bound?.[0] ?? 2.3, run);
    const duty = lerp(0.6, st.bound?.[1] ?? 0.38, run);
    this.ph = (this.ph + (dt * v) / stride) % 1;
    const ph = this.ph;
    const w = hypot(this.vx, this.vz);
    // It may turn on somebody all at once; its feet come round to the new way over a step or so.
    if (a.state !== 'dead') {
      const [x, z] = w > 0.05 ? [this.vx / w, this.vz / w] : [0, 1];
      this.way = [damp(this.way[0], x, 11, dt), damp(this.way[1], z, 11, dt)];
    }
    const [fx, fz] = this.way;
    const s1 = sin(TAU * ph);
    const breath = sin(t * 1.7);
    // Three ways to stand, melted together: at rest, on the run, and whatever blow is in the air.
    const calm = (1 - max(wind, hit)) * live;
    const P = (f: (p: Pose) => number | undefined): number => {
      const rest = f(st.rest) ?? 0;
      let q = lerp(rest, (st.run && f(st.run)) ?? rest, max(run, go * 0.25) * (st.run ? 1 : 0));
      q = lerp(q, f(mv.wind) ?? q, wind);
      return lerp(q, f(mv.hit) ?? q, hit) * live;
    };
    const P3 = (k: 'hips' | 'spine' | 'chest' | 'neck' | 'head', i: number) => P((p) => p[k]?.[i] ?? (p === mv.wind || p === mv.hit ? 0 : undefined));

    r.clear();
    // Falls to its knees, then over.
    const kneel = smooth(0, 0.42, dead) * (1 - smooth(0.4, 0.95, dead));
    const sunk = smooth(0, 0.42, dead);
    const down = smooth(0.38, 1, dead) ** 1.6;
    const lift0 = P((p) => p.up) * this.tall;
    // At a run it is lowest in the middle of a step and highest between two.
    const bob = -(cos(TAU * (ph + (0.25 - duty / 2) * run)) ** 2) * st.bounce * this.tall * go * lerp(0.6, 1.4, run) + st.bounce * this.tall * 0.4 * go;
    let lift = -st.crouch * this.tall * live + lift0 + bob + breath * 0.004 * calm - hurt * 0.05 * this.tall + this.hop * this.tall;
    const slide = (P((p) => p.go) - hurt * 0.12 + this.hop * 0.2) * this.tall;
    lift = lerp(lift, -this.tall * 0.42, sunk);
    lift = lerp(lift, -this.tall + (this.fall > 0 ? 0.26 : 0.3) * L * 0.55, down);
    const roll = s1 * st.roll * go;
    const lean = -clamp(this.push * 0.012, -0.2, 0.2);
    const pitch = lerp(P3('hips', 0) + hurt * -0.12 - lean * 0.6, this.fall > 0 ? this.prone : -1.42, down) + kneel * 0.12;
    const yaw = P3('hips', 1) + s1 * 0.1 * go - this.turn * 0.04;
    r.set('hips', pitch, yaw + this.spun * live, roll * 0.5 + P3('hips', 2) + hurt * 0.08 - this.turn * min(v, 5) * 0.008);
    // The shoulders turn against the hips.
    r.set('spine', P3('spine', 0) - hurt * 0.2 + breath * 0.012 * calm + kneel * 0.3 - down * 0.05 * this.fall, P3('spine', 1) - s1 * 0.1 * go, P3('spine', 2) - roll * 0.55);
    r.set('chest', P3('chest', 0) - hurt * 0.28 - breath * 0.018 * calm + kneel * 0.3, P3('chest', 1) - s1 * 0.12 * go + hurt * 0.25, P3('chest', 2) - roll * 0.35);

    this.lookAt -= dt;
    if (this.lookAt < 0) {
      this.lookAt = 1.3 + Math.random() * 3;
      this.lookTo = Math.random() < 0.4 ? 0 : (Math.random() - 0.5) * 1.2;
    }
    this.look = damp(this.look, this.lookTo * calm * (1 - go), 4, dt);
    r.set('neck', P3('neck', 0) - pitch * 0.3 * live + hurt * 0.3 + kneel * 0.4 + breath * 0.012, P3('neck', 1) + this.look * 0.4 + this.turn * 0.05 + this.face * 0.2, P3('neck', 2) - this.look * 0.05);
    r.set('head', P3('head', 0) - pitch * 0.45 * live + hurt * 0.3 + kneel * 0.35 + down * 0.2, P3('head', 1) + this.look * 0.55 + this.turn * 0.05 - hurt * 0.3 + this.face * 0.8, -this.look * 0.12 + hurt * 0.2 + roll * 0.4);
    r.set('jaw', 0.03 + max(0, P((p) => p.jaw)) * (1 + 0.1 * sin(t * 37) * max(wind, hit)) + hurt * 0.35 + dead * 0.3 + 0.02 * breath);

    // Arms: from the pose, with a swing against the legs, and a breath of life when nothing happens.
    for (let i = 0; i < this.pairs; i++) {
      for (const [k, s, q] of [[ARMS[i][0], 'L', 1], [ARMS[i][1], 'R', -1]] as const) {
        const n = i ? String(i + 1) : '';
        const arm = (f: (p: [V3, number, V3?]) => number | undefined) => P((p) => (p[k] ? f(p[k]!) : undefined));
        const drift = this.pairs > 1 ? sin(t * 0.9 + i * 2.1 + q * 0.8) * 0.09 * calm : 0;
        const sw = s1 * q * st.swing * go * (1 - max(wind, hit)) * (i === 1 ? 0.2 : 1);
        const limp = down * live + down;
        r.set(`uArm${n}${s}`, arm((p) => p[0][0]) + sw + drift + breath * 0.02 * calm + hurt * 0.35 + kneel * 0.2 - limp * 0.35 * this.fall, q * (arm((p) => p[0][1]) + drift * 0.5), q * (arm((p) => p[0][2]) + hurt * 0.35 + limp * 0.5 + breath * 0.012 * calm));
        r.set(`fArm${n}${s}`, arm((p) => p[1]) - max(0, sw) * 0.7 - hurt * 0.3 + drift);
        r.set(`hand${n}${s}`, arm((p) => p[2]?.[0]) + drift * 0.6, q * arm((p) => p[2]?.[1]), q * arm((p) => p[2]?.[2]));
        const fist = P((p) => p.fist) + sin(t * 1.3 + q) * 0.06 * calm;
        // The palms face the thighs, so fingers close about the line from back to front.
        if (st.rest.fist !== undefined) r.set(`fing${n}${s}`, 0, 0, -q * fist * 1.1);
      }
    }

    // Feet. ----------------------------------------------------------------------------------------------
    const spread = P((p) => p.wide);
    const ahead = P((p) => p.step) * L * (1 - tread * (1 - max(wind, hit)));
    const air = this.hop * this.tall;
    const drop = this.legs.map((l) => this.under(a, l.at[0], l.at[2]));
    this.level = damp(this.level, min(...drop) * live, 12, dt);
    lift += this.level;
    r.liftT = lift;
    r.slideT = slide;
    // A runner comes down on the ball of its foot, a walker on its heel.
    const dip = lerp(0.28, 0.06, run);
    this.legs.forEach((l, i) => {
      const beat = i * 0.5 + 0.25;
      const p = (((ph - beat) % 1) + 1) % 1;
      let along: number;
      let high = 0;
      let heel = 0;
      if (p < duty) {
        const u = p / duty;
        along = 0.5 - u;
        heel = 0.55 * smooth(lerp(0.62, 0.3, run), 1, u) - dip * (1 - smooth(0, lerp(0.16, 0.4, run), u));
      } else {
        const u = (p - duty) / (1 - duty);
        along = swung(u, duty);
        high = swell(u ** 0.85);
        heel = lerp(0.55, -dip, smooth(0, 0.9, u)) + run * 0.6 * swell(u ** 0.8);
      }
      if (go > 0.6 && p < duty && this.beat === (i ? 1 : -1)) {
        this.beat = i ? -1 : 1;
        this.onStep?.();
      }
      const reach = stride * duty * tread;
      const far = along * reach;
      // The heel lifts off about the ball of the foot, which stays where it stands.
      const up = max(0, heel) * tread;
      const [by, bz] = l.ball;
      let z = l.at[2] + far * fz + bz - by * sin(up) - bz * cos(up) + ahead * l.side * 0.5 * live + air * -0.35;
      const x = far * fx + l.side * spread * L * 0.18;
      let y = l.at[1] + drop[i] * live + high * st.step * L * tread * lerp(1, st.bound ? 1.15 : 1.7, run) + by - by * cos(up) + bz * sin(up) + air * (0.75 + 0.2 * l.side);
      heel = heel * tread + (ahead * l.side < 0 ? min(0.5, -ahead * l.side * 0.7) : 0) + air * 0.8;
      // Its feet stay on the ground when it goes down: behind it when it falls on its face, before it when it falls on its back.
      z = lerp(z, slide + (this.fall > 0 ? lerp(-0.5, -0.88, down) : lerp(0.2, 0.62, down) + 0.1 * l.side) * L, sunk);
      y = lerp(y, l.at[1] + 0.035, sunk);
      // Bent in the plane that runs from front to back.
      const [hy, hz] = [l.hip[1], l.hip[2]];
      const H = [this.tall + lift + hy * cos(pitch * live) - hz * sin(pitch * live), slide + hy * sin(pitch * live) + hz * cos(pitch * live)];
      const [l1, l2] = [hypot(...l.thigh), hypot(...l.shin)];
      // A foot folds up under the hip but never into it, or the leg would whip round as it passes.
      const dy = lerp(y - H[0], short(y - H[0], -0.42 * (l1 + l2), 0.12 * (l1 + l2)), tread * smooth(0, 0.5, high) * clamp(1 - this.hop) * (1 - sunk));
      const dz = z - H[1];
      const d = max(within(hypot(dy, dz), (l1 + l2) * 0.9985, lerp(0.04, 0.1, run)), abs(l1 - l2) + 0.02);
      const open = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
      const aim = atan2(dz, dy);
      const f1 = aim - open;
      const knee = [cos(f1) * l1, sin(f1) * l1];
      const f2 = atan2(sin(aim) * d - knee[1], cos(aim) * d - knee[0]);
      const K1 = wrap(f1 - atan2(l.thigh[1], l.thigh[0]));
      const K2 = wrap(f2 - atan2(l.shin[1], l.shin[0]));
      const out = clamp(x / d, -0.5, 0.5);
      const flat = down * (this.fall > 0 ? 1 : 1);
      r.set('thigh' + l.s, lerp(wrap(K1 - pitch), this.fall > 0 ? 1.45 - this.prone + 0.1 * l.side : -0.35 - 0.2 * l.side, flat), -yaw * 0.6 * live, out * live + l.side * 0.12 * down);
      r.set('shin' + l.s, lerp(wrap(K2 - K1), this.fall > 0 ? 0.25 : 0.6 + 0.3 * l.side, flat));
      r.set('foot' + l.s, lerp(wrap(-K2 + heel), this.fall > 0 ? 0.7 : -K2, max(this.fall > 0 ? sunk : 0, flat)), 0, -out * 0.6 * live);
      r.set('toe' + l.s, -max(0, heel) * 0.8 * live);
    });
    if (this.beat === 0) this.beat = 1;

    // Knuckles: planted like the feet, each a little before the foot on the other side.
    if (st.knuckles) {
      const o = this.fore;
      const by = ([y, z]: [number, number] | number[], k: number) => [y * cos(k) - z * sin(k), y * sin(k) + z * cos(k)];
      let [y0, z0, turn] = [this.tall + lift, slide, r.get('hips')];
      o.up.forEach((q, i) => {
        const [dy, dz] = by(q, turn);
        y0 += dy;
        z0 += dz;
        turn += i === 0 ? r.get('spine') : i === 1 ? r.get('chest') : 0;
      });
      const [l1, l2] = [hypot(...o.l1), hypot(...o.l2)];
      const w = live * (1 - hurt * 0.7) * (1 - (mv.low ? 0 : max(wind, hit)));
      const high0 = -o.fist[0] + 0.05;
      this.legs.forEach((l, i) => {
        const p = (((ph - i * 0.5 - 0.62) % 1) + 1) % 1;
        let along: number, high = 0;
        if (p < duty) along = 0.5 - p / duty;
        else {
          const u = (p - duty) / (1 - duty);
          along = swung(u, duty);
          high = swell(u ** 0.85);
        }
        const far = along * stride * duty * tread;
        const zt = o.z + this.long * 0.42 + run * 0.12 + far * fz + l.side * 0.07 * (1 - go);
        const yt = high0 + this.under(a, l.at[0] * 1.9, zt) * live + high * st.step * L * go;
        const [dy, dz] = [yt - y0, zt - z0];
        const d = max(within(hypot(dy, dz), (l1 + l2) * 0.998, 0.08), abs(l1 - l2) + 0.03);
        const open = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
        const aim = atan2(dz, dy);
        const f1 = aim + open;
        const e = [cos(f1) * l1, sin(f1) * l1];
        const f2 = atan2(sin(aim) * d - e[1], cos(aim) * d - e[0]);
        const K1 = wrap(f1 - atan2(o.l1[1], o.l1[0]));
        const K2 = wrap(f2 - atan2(o.l2[1], o.l2[0]));
        const [u, f, h] = ['uArm' + l.s, 'fArm' + l.s, 'hand' + l.s];
        r.set(u, lerp(r.get(u), wrap(K1 - turn), w), r.get(u, 1) * (1 - w), r.get(u, 2) * (1 - w));
        r.set(f, lerp(r.get(f), wrap(K2 - K1), w));
        r.set(h, lerp(r.get(h), wrap(-K2) - high * 0.5 * go, w), r.get(h, 1) * (1 - w), r.get(h, 2) * (1 - w));
      });
    }

    // Cloth, hair and tails trail behind whatever carries them.
    const fwd = clamp(this.vz, -6, 9);
    const knees = min(r.get('thighL'), r.get('thighR'));
    const heels = max(r.get('thighL'), r.get('thighR'));
    for (const q of this.strands) {
      const wave = sin(t * 1.4 - q.i * 0.9 + q.side) * 0.05;
      let [x, z] = [wave, sin(t * 1.1 - q.i * 0.7 + q.side * 2) * 0.03];
      const first = q.i === 0 ? 1 : 0.55;
      if (q.kind === 'front') x += clamp(knees * 0.75 * first, -1.3, 0.1) - pitch * first * live + max(0, -fwd) * -0.05;
      else if (q.kind === 'back') x += (max(0, heels * 0.6) + fwd * 0.05) * first - pitch * first * live + this.hop * 0.8;
      else if (q.kind === 'hair') x += (0.06 * fwd - this.hop * 1.2 - pitch * 0.25) * first + hit * 0.25;
      else if (q.kind === 'tail') [x, z] = [x + 0.03 * fwd + this.hop * -0.6 + wind * 0.25, z * 4 + s1 * 0.16 * go - this.turn * 0.06];
      else [x, z] = [x + 0.09 * fwd * first + this.hop * 0.5, z * 2 - this.turn * 0.05];
      z -= this.turn * 0.05 * (q.i + 1) + roll * 0.4;
      // A weight on a spring, so that it swings past and comes back.
      const k = [70, 46, 34][q.i] ?? 30;
      const h = min(dt, 0.034);
      q.vx += ((x - q.x) * k - q.vx * 7.5) * h - this.push * 0.0011 * (q.kind === 'front' ? 0.4 : 1);
      q.vz += ((z - q.z) * k - q.vz * 6.5) * h;
      q.x = clamp(q.x + q.vx * h, -1.5, 1.6);
      q.z = clamp(q.z + q.vz * h, -0.9, 0.9);
      r.set(q.bone, q.x * live, 0, q.z * live);
    }
    r.apply(dt, 1e4);
  }
}

/** Beats a pair of leather wings. */
export class Flit {
  private t = Math.random() * 9;
  private ph = Math.random();
  private wind = 0;
  private hit = 0;
  private hurt = 0;
  private dead = 0;
  private last = new THREE.Vector3(NaN, 0, 0);
  private v = 0;
  private yaw = 0;
  private bank = 0;
  private rise = 0;
  constructor(private rig: Rig) {}
  reset() {
    this.wind = this.hit = this.hurt = this.dead = 0;
    this.last.x = NaN;
  }
  animate(dt: number, a: BeastAnim) {
    const r = this.rig;
    const g = r.group;
    if (this.dead > 0.3 && a.state !== 'dead') this.reset();
    this.t += dt;
    const far = hypot(g.position.x - this.last.x, g.position.z - this.last.z) / max(dt, 1e-3);
    if (far < 60) {
      this.v = damp(this.v, far, 8, dt);
      this.bank = damp(this.bank, clamp(wrap(g.rotation.y - this.yaw) / max(dt, 1e-3), -4, 4), 6, dt);
      this.rise = damp(this.rise, clamp((g.position.y - this.last.y) / max(dt, 1e-3), -9, 6), 8, dt);
    }
    this.last.copy(g.position);
    this.yaw = g.rotation.y;
    this.wind = damp(this.wind, a.state === 'windup' ? smooth(0, 0.6, a.t) : 0, 12, dt);
    this.hit = damp(this.hit, a.state === 'strike' ? 1 : 0, a.state === 'strike' ? 24 : 5, dt);
    this.hurt = damp(this.hurt, a.state === 'hurt' ? 1 : 0, 20, dt);
    this.dead = a.state === 'dead' ? min(1, this.dead + dt / 0.5) : 0;
    const { wind, hit, hurt, dead, t } = this;
    const live = 1 - dead;
    const glide = clamp(-this.rise / 5) * 0.7;
    const fold = max(hit, dead * 0.8);
    this.ph = (this.ph + dt * (2.1 + 1.6 * wind + 0.9 * clamp(this.rise / 3) - 1.1 * glide) * (1 - 0.8 * hit) * live) % 1;
    const w = TAU * this.ph;
    // Down hard and wide, up quick and half closed; each joint a little behind the last.
    const flap = sin(w) + 0.22 * sin(2 * w + 0.6);
    const amp = lerp(0.72, 0.12, glide) * (1 - 0.85 * fold) * (1 + 0.25 * wind);
    const up = max(0, cos(w));
    r.clear();
    r.set('root', 0.25 + min(0.5, this.v * 0.055) * (1 - wind) - wind * 0.55 + hit * 0.95 - hurt * 0.4 + dead * 0.5, 0, -this.bank * 0.22 + hurt * 0.5 + dead * 1.8);
    r.set('chest', -0.05 - wind * 0.15 + hit * 0.1 + 0.05 * cos(w));
    r.set('neck', -0.2 - min(0.35, this.v * 0.03) + wind * 0.45 - hit * 0.35);
    r.set('head', -0.1 + wind * 0.25 - hit * 0.3 + 0.04 * sin(t * 2.3), 0.12 * sin(t * 0.8) * (1 - wind), this.bank * 0.15);
    r.set('jaw', 0.08 + wind * 0.25 + hit * 0.55 + hurt * 0.5 + 0.06 * max(0, sin(t * 9)) * wind);
    for (const [s, q] of [['L', 1], ['R', -1]] as const) {
      r.set('ear' + s, -0.15 * wind + 0.5 * hit, 0, q * (0.06 * sin(t * 3 + q) - 0.25 * hit));
      r.set('w1' + s, 0.18 * cos(w) * amp, q * (0.1 + 0.18 * up * live + 0.75 * fold), q * (flap * amp + 0.12 - 0.15 * fold - dead * 0.7));
      r.set('w2' + s, 0, q * (0.22 * up * live - 0.35 * fold), q * (sin(w - 0.75) * amp * 0.55 - 0.1 - 0.2 * dead));
      r.set('w3' + s, 0, q * (0.32 * up * live + 1.05 * fold), q * (sin(w - 1.35) * amp * 0.62 - 0.35 * dead));
      r.set('leg' + s, 0.55 + 0.1 * sin(w + q) + min(0.5, this.v * 0.05) - hit * 1.5 - wind * 0.4, 0, q * 0.08);
      r.set('foot' + s, 0.3 - hit * 0.6);
    }
    r.set('tail', 0.3 + 0.15 * sin(w));
    r.liftT = -sin(w - 0.3) * 0.09 * (1 - glide) * live;
    r.apply(dt, 30);
  }
}
