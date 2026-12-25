import type { Key } from './parts';

/** Short ways to write down a movement: see PARTS in parts.ts for what the numbers are. */

/** Limbs of a key, in short: hands, what they hold, feet, palms, and the left hand joined to the hilt. */
export interface Limbs {
  R?: number[]; L?: number[]; e?: number[]; f?: number[]; A?: number[]; B?: number[]; pl?: number[]; pr?: number[]; j?: number[];
  /** The head, added to where it would look by itself: straight ahead, whatever the trunk does. */
  h?: number[];
}
/** A key: the hips, how the trunk bends, turns and tilts above them, and the limbs. */
export const k = (t: number, hip: number[], trunk: number[], { R, L, e, f, A, B, pl, pr, j, h = [0, 0, 0] }: Limbs = {}): Key => {
  const [bend, turn, tilt = 0] = trunk;
  const key: Key = {
    t, hips: hip,
    spine: [bend * 0.55, turn * 0.45, tilt * 0.45],
    chest: [bend * 0.45, turn * 0.55, tilt * 0.55],
    head: [-0.55 * (hip[3] + bend) + h[0], -0.93 * (hip[4] + turn) + (h[1] ?? 0), -0.6 * (hip[5] + tilt) + (h[2] ?? 0)],
  };
  if (R) key.handR = R;
  if (L) key.handL = L;
  if (e) key.blade = [e[0], e[1], e[2], e[3] ?? 1];
  if (f) key.bladeL = [f[0], f[1], f[2], f[3] ?? 1];
  if (A) key.footL = A;
  if (B) key.footR = B;
  if (pl) key.palmL = pl;
  if (pr) key.palmR = pr;
  if (j) key.both = j;
  return key;
};
/** The same on both sides. */
export const s = (t: number, hip: number[], trunk: number[], { R, e, A, ...rest }: Limbs = {}): Key =>
  k(t, hip, trunk, { ...rest, R, L: R, e, f: e && [-e[0], e[1], e[2], e[3] ?? 1], ...(A && { A, B: rest.B ?? A }) });
/** Everything the other way round. */
export const flip = (keys: Key[]): Key[] => keys.map((q) => {
  const m = (v: number[] | undefined, ...at: number[]) => v && v.map((x, i) => (at.includes(i) ? -x : x));
  const out: Record<string, unknown> = {
    t: q.t, hips: m(q.hips, 0, 4, 5), spine: m(q.spine, 1, 2), chest: m(q.chest, 1, 2), head: m(q.head, 1, 2),
    handL: q.handR, handR: q.handL, footL: q.footR, footR: q.footL, palmL: q.palmR, palmR: q.palmL, blade: m(q.bladeL, 0), bladeL: m(q.blade, 0),
  };
  for (const n in out) if (!out[n] && n !== 't') delete out[n];
  return out as Key;
});

export type Moves = Record<string, Key[]>;
