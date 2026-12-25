import { clamp, lerp, smooth, TAU } from '../core/math';
import { BLOWS, EDGE as SWORD_EDGE, turnOf as swordTurn } from './blows';
import { fist, sabre, spear } from './heavy';
import { bow, fan, flute, twin } from './light';
import { flip, type Moves } from './moves';
import { put, type Arm, type Pose } from './parts';

/** The movements that belong to one weapon. What is not here is done as with the sword. */
export const MOVES: Partial<Record<Arm, Moves>> = { sabre, spear, fist, twin, fan, flute, bow: { ...bow, parry: flip(BLOWS.parry) } };

/** Which weapons are held one in each hand, and which can be taken in both. */
export const PAIRED: ReadonlySet<Arm> = new Set<Arm>(['twin', 'fan', 'fist']);
export const JOINED: ReadonlySet<Arm> = new Set<Arm>(['sword', 'sabre', 'spear', 'flute']);

/** Whole turns of the body: from when to when in a movement, and how many. */
const TURNS: Partial<Record<Arm, Record<string, [number, number, number]>>> = {
  sabre: { slash3: [0.18, 0.74, 1], summon: [0.12, 0.84, 3] },
  spear: { slash4: [0.16, 0.76, 1] },
  fist: { slash4: [0.16, 0.66, 1] },
  twin: { slash4: [0.14, 0.8, 2], bloom: [0.2, 0.74, 1] },
  fan: { slash3: [0.16, 0.74, 1], summon: [0.16, 0.78, 2], bloom: [0.08, 0.5, 1] },
  flute: { slash4: [0.18, 0.72, 1] },
  bow: { slash4: [0.16, 0.5, 1] },
};
/** How far round the whole body has turned, in radians, `t` of the way through a movement. */
export const turnOf = (arm: Arm, name: string | undefined, t: number) => {
  if (!name) return 0;
  const own = TURNS[arm]?.[name];
  if (own) return smooth(own[0], own[1], clamp(t)) * TAU * own[2];
  return MOVES[arm]?.[name] ? 0 : swordTurn(name, t);
};

const EDGES: Partial<Record<Arm, Record<string, [number, number]>>> = {
  sabre: { slash1: [0.24, 0.66], slash2: [0.22, 0.68], slash3: [0.16, 0.86], slash4: [0.32, 0.68], sweep: [0.3, 0.68], summon: [0.1, 0.88], seal: [0.32, 0.68], press: [0.58, 0.86], call: [0.5, 0.78] },
  spear: { slash1: [0.2, 0.5], slash2: [0.18, 0.66], slash3: [0.22, 0.6], slash4: [0.14, 0.84], slash5: [0.3, 0.58], sweep: [0.3, 0.58], summon: [0.24, 0.7], bloom: [0.1, 0.94], press: [0.22, 0.82], call: [0.08, 0.64] },
  fist: { slash1: [0.2, 0.5], slash2: [0.2, 0.5], slash3: [0.24, 0.6], slash4: [0.2, 0.6], slash5: [0.32, 0.6], sweep: [0.36, 0.62], summon: [0.08, 0.92], press: [0.06, 0.94], call: [0.52, 0.76] },
  twin: { slash1: [0.12, 0.84], slash2: [0.12, 0.84], slash3: [0.22, 0.66], slash4: [0.14, 0.86], slash5: [0.26, 0.62], sweep: [0.26, 0.5], summon: [0.26, 0.62], bloom: [0.2, 0.76], seal: [0.02, 0.94], press: [0.46, 0.74], call: [0.28, 0.56] },
  fan: { slash1: [0.18, 0.7], slash2: [0.18, 0.7], slash3: [0.16, 0.8], slash4: [0.28, 0.56], slash5: [0.4, 0.66], sweep: [0.26, 0.56], summon: [0.14, 0.84], bloom: [0.08, 0.6], seal: [0.12, 0.72], press: [0.48, 0.7], call: [0.44, 0.7] },
  flute: { slash1: [0.18, 0.64], slash2: [0.18, 0.64], slash4: [0.2, 0.84], press: [0.6, 0.82], call: [0.26, 0.56] },
  bow: {},
};
/** While a blow is cutting, light follows its edge: from when to when. */
export const edgeOf = (arm: Arm, name: string): [number, number] | undefined => EDGES[arm]?.[name] ?? (MOVES[arm]?.[name] ? undefined : SWORD_EDGE[name]);

/** When the string is taken, and when it is let go. */
export const NOCK: Record<string, [number, number]> = {
  slash1: [0.17, 0.56], slash2: [0.19, 0.56], slash3: [0.19, 0.57], slash4: [0.44, 0.7], sweep: [0.15, 0.64], summon: [0.17, 0.47], bloom: [0.21, 0.55], seal: [0.17, 0.55], call: [0.33, 0.72], cast: [0.1, 0.36],
};

// Standing armed ------------------------------------------------------------------------------------
type Stance = (p: Pose, t: number, br: number) => void;
const square = (p: Pose, low: number, turn: number, b: number, wide = 0) => {
  put(p, 'hips', 0, -low + b, 0, 0.03, turn, 0);
  put(p, 'spine', 0.03, -turn * 0.18, 0);
  put(p, 'chest', 0.02, -turn * 0.14, 0);
  put(p, 'head', -0.04, -turn * 0.64, 0);
  put(p, 'footL', 0.02 + wide, 0, 0.19, 0, 0.05, 0.12 + wide);
  put(p, 'footR', 0.05 + wide, 0, -0.2, 0, 0.42, 0.1 + wide);
};
export const STANCE: Partial<Record<Arm, Stance>> = {
  // At ease with its weight across one shoulder.
  sabre(p, t, br) {
    const b = Math.sin(t * 1.7) * 0.006;
    square(p, 0.075, -0.5, b, 0.03);
    p[9] -= 0.05 + br * 0.012;
    put(p, 'handR', 0.03, -0.2 + b, 0.27, 0.45, 0, 0);
    put(p, 'blade', -0.1, 0.62, -0.78, 1);
    put(p, 'handL', 0.13, -0.42 + b, 0.1, 0.8, -0.3, 0);
    put(p, 'palmL', 0.25, 0, 0);
  },
  // Side on, the shaft level, the point asking a question.
  spear(p, t, br) {
    const b = Math.sin(t * 2.1) * 0.007;
    square(p, 0.13, -0.8, b, 0.02);
    p[17] += 0.07;
    p[23] -= 0.05;
    p[9] += br * 0.01;
    put(p, 'handR', 0.13, -0.32 + b, -0.02, 0.5, 0, 0);
    put(p, 'blade', 0.05, 0.05 + 0.02 * Math.sin(t * 1.3), 1, 1);
    put(p, 'handL', -0.02, -0.2, 0.34, 0.5, 0, 0);
    put(p, 'both', 1, 0.48);
  },
  // On springs: the hands never quite still.
  fist(p, t, br) {
    const b = Math.sin(t * 4.4) * 0.011, c = Math.sin(t * 2.2) * 0.018;
    square(p, 0.15, -0.5, b, 0.02);
    p[6] += 0.05;
    p[9] += br * 0.01;
    put(p, 'handL', -0.04, -0.05 + c, 0.38, 0.5, 0, 0);
    put(p, 'handR', 0.01, -0.16 - c, 0.22, 0.6, 0, 0);
    put(p, 'blade', 0.25, 0.96, 0.1, 1);
    put(p, 'bladeL', -0.25, 0.96, 0.1, 1);
  },
  // One blade before her, the other over her head, both looking at the same place.
  twin(p, t, br) {
    const b = Math.sin(t * 2.2) * 0.007;
    square(p, 0.11, 0.35, b);
    put(p, 'footL', 0.03, 0, -0.17, 0, 0.45, 0.12);
    put(p, 'footR', 0.0, 0.0, 0.2, 0, 0.05, 0.1);
    p[9] -= br * 0.01;
    put(p, 'handR', 0.03, -0.2 + b, 0.36, 0.5, 0, 0);
    put(p, 'blade', 0.12, 0.2, 0.97, 1);
    put(p, 'handL', 0.2, 0.3 + b, 0.02, 0.5, 0, 0);
    put(p, 'bladeL', -0.3, 0.22, 0.93, 1);
  },
  // One wing before the lips, one held low behind her.
  fan(p, t, br) {
    const b = Math.sin(t * 1.5) * 0.007, w = Math.sin(t * 2.6) * 0.06;
    square(p, 0.055, -0.42, b);
    p[9] -= 0.02 + br * 0.01;
    p[14] += 0.05;
    put(p, 'handR', 0.03, -0.1 + b, 0.34, 0.5, 0, 0);
    put(p, 'blade', 0.36 + w, 0.92, 0.1, 1);
    put(p, 'handL', 0.3, -0.3 + b, -0.1, 0.4, 0, 0);
    put(p, 'bladeL', 0.84, 0.5 + w, -0.2, 1);
  },
  // Hardly a stance at all: she might as well be waiting for rain.
  flute(p, t, br) {
    const b = Math.sin(t * 1.4) * 0.006;
    square(p, 0.03, -0.3, b, -0.01);
    put(p, 'footL', 0, 0, 0.1, 0, 0.12, 0.05);
    put(p, 'footR', 0.01, 0, -0.08, 0, 0.35, 0.05);
    p[9] -= 0.03 + br * 0.012;
    put(p, 'handR', 0.04, -0.28 + b, 0.27, 0.35, 0, 0);
    put(p, 'blade', 0.42, 0.72, 0.55, 1);
    put(p, 'handL', -0.11, -0.38 + b, -0.17, 0.8, 0.5, 0);
  },
  // The bow low, an arrow already in mind.
  bow(p, t, br) {
    const b = Math.sin(t * 1.8) * 0.007;
    square(p, 0.07, -0.55, b);
    p[9] += br * 0.01;
    put(p, 'handL', 0.24, -0.3 + b, 0.26, 0.4, 0, 0);
    put(p, 'bladeL', -0.3, 0.9, 0.32, 1);
    put(p, 'handR', 0, -0.27 + b, 0.3, 0.6, -0.4, 0);
    put(p, 'palmR', 0.45, 0.2, 0);
  },
};

// Moving armed --------------------------------------------------------------------------------------
/** Where one hand carries its weapon on the move: the hand, which way the weapon points, and whether the other hand is on it. Null: the arm swings free. */
type Carry = (right: boolean, f: number, run: number) => [hand: number[], way: number[]] | null;
const mirror = (right: boolean, w: number[]) => (right ? w : [-w[0], w[1], w[2], 1]);
export const CARRY: Partial<Record<Arm, Carry>> = {
  sabre: (right, f, run) => (right ? [[0.03, -0.19 + 0.02 * f, 0.26, 0.45, 0, 0], [-0.12, 0.58 - 0.12 * run, -0.8, 1]] : null),
  spear: (right, f, run) => (right ? [[0.16, -0.4 + 0.02 * f, 0.02 - 0.1 * run + 0.04 * f, 0.35, 0, 0], [-0.16, lerp(0.3, 0.12, run), -0.96, 1]] : null),
  fist: (right, f, run) => {
    // Up and pumping, like somebody who means to arrive.
    const k = ((right ? f : f) + 1) / 2;
    return [[0.02, lerp(-0.3, -0.12, k), lerp(-0.1 * run, 0.34, k), 0.7, 0, 0], mirror(right, [0.3, 0.94, 0.1, 1])];
  },
  twin: (right, f, run) => [[0.24, -0.4 + 0.02 * f, -0.08 - 0.16 * run + 0.05 * f, 0.4, 0, 0], mirror(right, [-0.5, -0.24 + 0.05 * f, -0.84, 1])],
  fan: (right, f, run) => [[0.3, -0.32 + 0.03 * f, -0.04 - 0.18 * run + 0.05 * f, 0.35, 0, 0], mirror(right, [-0.72, 0.4, -0.56, 1])],
  flute: (right, f, run) => (right ? [[0.1, -0.36 + 0.02 * f, 0.1 - 0.2 * run + 0.05 * f, 0.4, 0, 0], [-0.24, 0.42, -0.87, 1]] : null),
  bow: (right, f, run) => (right ? null : [[0.16, -0.4 + 0.02 * f, 0.06 - 0.12 * run + 0.05 * f, 0.4, 0, 0], [0.12, 0.5, 0.86, 1]]),
};

// Flying --------------------------------------------------------------------------------------------
/** What a body does on what carries it. `k`: how fast, 0 to 1. `bank`: leaning into a turn. `at`: seconds. Gives how much of the weight each foot bears. */
type Ride = (p: Pose, at: number, k: number, bank: number, spin: number) => [number, number];
export const RIDE: Partial<Record<Arm, Ride>> = {
  // Low and wide, the weight thrown about as on a wave.
  sabre(p, t, k, bank, spin) {
    const s = Math.sin(t * 1.9), c = Math.sin(t * 2.7 + 1);
    put(p, 'hips', 0.02 * c, -0.2 - 0.1 * k + 0.018 * s, -0.02, 0.1 + 0.16 * k, -1.12, -bank * 0.9);
    put(p, 'spine', 0.08, 0.16, -bank * 0.4 + 0.02 * c);
    put(p, 'chest', 0.02, 0.24, -0.02 * c);
    put(p, 'head', -0.1 - 0.12 * k, 0.66 + clamp(spin * 0.1, -0.3, 0.3), bank * 0.6);
    put(p, 'footL', -0.085, 0, 0.44, 0, -0.95, 0.5);
    put(p, 'footR', -0.085, 0, -0.4, 0, 1.15, 0.5);
    put(p, 'handL', 0.44, -0.02 + 0.05 * s + 0.2 * bank, 0.12, 0.3, 0, 0);
    put(p, 'handR', 0.42, -0.08 - 0.05 * s - 0.2 * bank, -0.04, 0.3, 0, 0);
    put(p, 'palmL', 0.75, 0.6, 0.1);
    put(p, 'palmR', 0.75, 0.6, 0.1);
    return [1, 1];
  },
  // On one foot upon the shaft, as a heron stands in a stream; at speed the other leg flies out behind.
  spear(p, t, k, bank, spin) {
    const s = Math.sin(t * 1.5), q = smooth(0.25, 0.8, k);
    put(p, 'hips', 0.004 * s, -0.012 + 0.008 * s, 0, 0.02 + 0.34 * q, -0.12, -bank * 0.5);
    put(p, 'spine', -0.02, 0.05, 0.02 * s - bank * 0.3);
    put(p, 'chest', -0.08 - 0.06 * q, 0.05, 0);
    put(p, 'head', -0.02 - 0.24 * q, 0.02 + clamp(spin * 0.1, -0.3, 0.3), bank * 0.5);
    put(p, 'footR', -0.09, 0, 0, 0.05, 0.06, 0.05);
    put(p, 'footL', lerp(-0.07, -0.04, q), lerp(0.43, 0.5, q) + 0.01 * s, lerp(0.1, -0.52, q), lerp(0.9, 1.7, q), 0.1, lerp(0.45, 0.05, q));
    put(p, 'handR', lerp(-0.12, 0.42, q), lerp(-0.35, -0.02, q), lerp(-0.18, -0.06, q), 0.4, 0.3, 0);
    put(p, 'handL', lerp(-0.07, 0.42, q), lerp(-0.12, 0.02, q) + 0.01 * s, lerp(0.3, 0.02, q), 0.4, -1.15 * (1 - q), 0);
    put(p, 'palmL', 0.95, 0.2 * q, 0);
    put(p, 'palmR', 0.6, 0.2, 0);
    return [0, 1];
  },
  // A blade under each foot, and she skates.
  twin(p, t, k, bank) {
    const w = t * 1.9, a = 0.06 + 0.15 * smooth(0.1, 0.7, k), s = Math.sin(w), c = Math.cos(w);
    put(p, 'hips', 0.045 * s, -0.09 - 0.07 * k + 0.012 * Math.sin(w * 2), 0, 0.12 + 0.3 * k, 0.1 * s, -bank * 0.7 - 0.05 * s);
    put(p, 'spine', 0.05, -0.08 * s, -bank * 0.3);
    put(p, 'chest', 0, -0.1 * s, 0.03 * s);
    put(p, 'head', -0.1 - 0.22 * k, 0.08 * s, bank * 0.5);
    put(p, 'footL', 0.045, 0.02 * Math.max(0, -s), a * c, 0, 0.12, 0.12);
    put(p, 'footR', 0.045, 0.02 * Math.max(0, s), -a * c, 0, 0.12, 0.12);
    put(p, 'handL', 0.32, -0.26 + 0.05 * s, lerp(0.06, -0.26, k) - 0.1 * c * k, 0.3, 0, 0);
    put(p, 'handR', 0.32, -0.26 - 0.05 * s, lerp(0.06, -0.26, k) + 0.1 * c * k, 0.3, 0, 0);
    put(p, 'palmL', 0.75, 0.7, 0.1);
    put(p, 'palmR', 0.75, 0.7, 0.1);
    return [1, 1];
  },
  // Borne on two wings of fire: upright in the air, stretched out at speed.
  fan(p, t, k, bank) {
    const s = Math.sin(t * lerp(3.4, 2.2, k)), q = smooth(0.15, 0.75, k);
    put(p, 'hips', 0, 0.02 + 0.03 * s, 0, 0.05 + 0.85 * q, 0, -bank * 0.6);
    put(p, 'spine', -0.02 - 0.06 * q, 0, -bank * 0.2);
    put(p, 'chest', -0.1 - 0.1 * q, 0, 0);
    put(p, 'head', -0.02 - 0.5 * q, 0, bank * 0.4);
    put(p, 'footL', -0.045, lerp(0.06, 0.24, q) + 0.01 * s, lerp(0.03, -0.62, q), lerp(0.85, 1.7, q), 0.05, 0.03);
    put(p, 'footR', -0.045, lerp(0.14, 0.32, q) - 0.01 * s, lerp(-0.12, -0.66, q), lerp(1.05, 1.85, q), 0.05, 0.08);
    put(p, 'handL', lerp(0.3, 0.36, q), lerp(-0.28, -0.3, q) + 0.04 * s, lerp(0.12, -0.02, q), 0.3, 0, 0);
    put(p, 'handR', lerp(0.3, 0.36, q), lerp(-0.28, -0.3, q) + 0.04 * s, lerp(0.12, -0.02, q), 0.3, 0, 0);
    put(p, 'palmL', 0.85, 0.7, 0.15);
    put(p, 'palmR', 0.85, 0.7, 0.15);
    return [0, 0];
  },
  // Seated in the curve of the moon, one foot swinging, and playing all the while.
  flute(p, t, k, bank) {
    const s = Math.sin(t * 0.9), c = Math.sin(t * 1.35);
    put(p, 'hips', 0, -0.36 + 0.008 * s, -0.04, -0.06 + 0.1 * k, 0.0, 0.03 * s - bank * 0.3);
    put(p, 'spine', 0.02, -0.06, 0.02 * c);
    put(p, 'chest', 0, -0.08 + 0.04 * s, 0.03 * c);
    put(p, 'head', 0.1, -0.12 + 0.06 * s, 0.07 + 0.04 * c);
    put(p, 'footL', -0.06, 0.16 + 0.012 * c, 0.42 + 0.03 * c, 0.5, -0.1, 0.1);
    put(p, 'footR', -0.14, 0.33, 0.44, 0.3, -0.2, 0.35);
    put(p, 'handR', 0.02, -0.02, 0.26, 0.9, 0, 0);
    put(p, 'blade', 0.94, 0.2, -0.06, 1);
    put(p, 'handL', -0.04, 0.02, 0.3, 0.8, 0, 0);
    put(p, 'both', 1, 0.23 + 0.006 * Math.sin(t * 5));
    return [0, 0];
  },
  // On one knee upon her own arrow, looking along it.
  bow(p, t, k, bank, spin) {
    const s = Math.sin(t * 1.6);
    put(p, 'hips', 0, -0.44 + 0.008 * s, -0.06, 0.12 + 0.24 * k, -0.35, -bank * 0.6);
    put(p, 'spine', 0.08, 0.1, -bank * 0.3);
    put(p, 'chest', 0.02, 0.12, 0);
    put(p, 'head', -0.12 - 0.2 * k, 0.14 + clamp(spin * 0.1, -0.3, 0.3), bank * 0.5);
    put(p, 'footL', -0.08, 0, 0.32, 0, 0.1, 0.15);
    put(p, 'footR', -0.08, 0.1, -0.4, 1.35, 0.1, 0.03);
    put(p, 'handL', 0.34, -0.24 + 0.01 * s, -0.04 - 0.1 * k, 0.3, 0, 0);
    put(p, 'bladeL', 0.1, 0.55, 0.83, 1);
    put(p, 'handR', 0, -0.3, 0.3, 0.5, -0.4, 0);
    put(p, 'palmR', 0.5, 0.3, 0);
    return [1, 0];
  },
  // Arms folded, feet apart, on a cloud that does as it is told.
  fist(p, t, k, bank) {
    const s = Math.sin(t * 1.6);
    put(p, 'hips', 0, -0.05 + 0.012 * s, 0, 0.02 + 0.12 * k, -0.14, -bank * 0.6);
    put(p, 'spine', -0.02, 0.05, -bank * 0.3);
    put(p, 'chest', -0.06, 0.04, 0);
    put(p, 'head', 0.02 - 0.1 * k, 0.05, bank * 0.5);
    put(p, 'footL', 0.07, 0, 0.1, 0, 0.22, 0.2);
    put(p, 'footR', 0.09, 0, -0.1, 0, 0.35, 0.2);
    put(p, 'handL', -0.17, -0.18 + 0.004 * s, 0.24, 0.75, 0, 0);
    put(p, 'handR', -0.15, -0.23 + 0.004 * s, 0.19, 0.75, 0, 0);
    put(p, 'blade', 0.55, 0.8, 0.2, 0.7);
    put(p, 'bladeL', -0.55, 0.8, 0.2, 0.7);
    return [1, 1];
  },
};
