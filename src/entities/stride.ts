import * as THREE from 'three';
import { angleDelta, clamp, damp, lerp, smooth, TAU } from '../core/math';
import type { ActName, AnimIn } from './humanoid';
import { Drape } from './drape';
import { BLOWS, type Blow } from './blows';
import { GESTURES, type Gesture } from './gestures';
import { PARTS, put, SIZE, type Arm, type Key, type Part, type Pose } from './parts';
import type { Rig } from './rig';
import { CARRY, JOINED, MOVES, RIDE, STANCE } from './styles';

export type { Key } from './parts';

/** How somebody carries themselves when nothing is happening. */
export type Manner = 'scholar' | 'calm' | 'bold' | 'fell' | 'grace' | 'cool' | 'lithe' | 'free' | 'wild' | 'easy';
/** Those who set one foot before the other. */
const LIGHT_STEP: ReadonlySet<Manner> = new Set<Manner>(['grace', 'cool', 'lithe']);

/** Keyed poses joined by curves that never overshoot, so a held pose stays held. */
class Track {
  private rows: { c: number; t: number[]; v: number[]; m: number[] }[] = [];
  constructor(keys: Key[]) {
    for (const part of Object.keys(PARTS) as Part[]) {
      const ks = keys.filter((k) => k[part]);
      if (!ks.length) continue;
      const [o, n] = PARTS[part];
      for (let i = 0; i < n; i++) {
        const t = ks.map((k) => k.t), v = ks.map((k) => k[part]![i] ?? 0);
        const m = v.map(() => 0);
        // The harmonic mean of the slopes either side, level at every turning point.
        for (let j = 1; j < m.length - 1; j++) {
          const a = (v[j] - v[j - 1]) / (t[j] - t[j - 1]), b = (v[j + 1] - v[j]) / (t[j + 1] - t[j]);
          m[j] = a * b <= 0 ? 0 : Math.sign(a) * Math.min(Math.abs(2 * a * b / (a + b)), 3 * Math.abs(a), 3 * Math.abs(b));
        }
        this.rows.push({ c: o + i, t, v, m });
      }
    }
  }
  /** Writes the pose at time `x`, over the legs and hips only if `low`. */
  read(p: Pose, x: number, low = true) {
    for (const r of this.rows) {
      if (!low && (r.c < 6 || (r.c >= 15 && r.c < 27) || r.c === 49 || r.c === 50)) continue;
      const n = r.t.length;
      if (x <= r.t[0]) p[r.c] = r.v[0];
      else if (x >= r.t[n - 1]) p[r.c] = r.v[n - 1];
      else {
        let j = 1;
        while (r.t[j] < x) j++;
        const h = r.t[j] - r.t[j - 1], s = (x - r.t[j - 1]) / h, s2 = s * s, s3 = s2 * s;
        p[r.c] = (2 * s3 - 3 * s2 + 1) * r.v[j - 1] + (s3 - 2 * s2 + s) * h * r.m[j - 1] + (3 * s2 - 2 * s3) * r.v[j] + (s3 - s2) * h * r.m[j];
      }
    }
  }
}

// Blows land where the game counts them: a third of the way through a cut, half way through the overhead blow.
const KEYS: Record<Exclude<ActName, Gesture | Blow>, Key[]> = {
  // Right to left, stepping in with the right foot.
  slash1: [
    { t: 0, palmL: [0.9, 0, 0], hips: [-0.02, -0.08, -0.06, 0.02, -0.5, 0.03], spine: [0.02, -0.26, 0], chest: [0, -0.32, 0.05], head: [0, 0.9, 0], handR: [0.34, 0.06, -0.12, 0.6], blade: [-0.45, 0.72, -0.5, 1], handL: [0.02, -0.18, 0.3, 0.3, -0.9], footL: [0.03, 0, 0.1, 0, 0.35, 0.2], footR: [0.02, 0.05, -0.12, 0.3, 0.3, 0.2] },
    { t: 0.17, hips: [-0.02, -0.1, -0.04, 0.03, -0.62, 0.04], spine: [0.03, -0.3, 0], chest: [0, -0.4, 0.06], head: [0, 1.12, 0], handR: [0.36, 0.1, -0.16, 0.7], blade: [-0.6, 0.6, -0.6, 1], handL: [-0.02, -0.12, 0.36, 0.3, -0.9], footR: [0.02, 0.12, 0.12, -0.1, 0.2, 0.2] },
    { t: 0.34, hips: [0, -0.16, 0.08, 0.1, 0.02, 0], spine: [0.08, 0.04, 0], chest: [0.05, 0.1, 0], head: [-0.12, -0.08, 0], handR: [0.04, -0.12, 0.49, 0.5], blade: [-0.3, 0.02, 0.95, 1], handL: [0.22, -0.2, 0.02, 0.6, -0.4], footR: [0.02, 0, 0.42, 0, 0.12, 0.15], footL: [0.05, 0.02, -0.28, 0.35, 0.5, 0.25] },
    { t: 0.48, hips: [0.03, -0.19, 0.12, 0.12, 0.38, -0.02], spine: [0.1, 0.2, 0], chest: [0.06, 0.34, -0.03], head: [-0.14, -0.72, 0], handR: [-0.3, -0.2, 0.34, 0.5], blade: [0.86, -0.12, 0.5, 1], handL: [0.36, -0.22, -0.16, 0.6, -0.3] },
    { t: 0.7, hips: [0.04, -0.19, 0.13, 0.12, 0.46, -0.02], spine: [0.1, 0.22, 0], chest: [0.05, 0.38, -0.04], head: [-0.14, -0.9, 0], handR: [-0.3, -0.25, 0.2, 0.5], blade: [0.86, -0.16, -0.36, 1], handL: [0.38, -0.24, -0.2, 0.6, -0.3], footL: [0.05, 0.05, -0.36, 0.6, 0.5, 0.25] },
    { t: 1, hips: [0.03, -0.13, 0.07, 0.06, 0.36, -0.01], spine: [0.05, 0.19, 0], chest: [0.01, 0.36, -0.03], head: [-0.06, -0.78, 0], handR: [-0.25, -0.27, 0.22, 0.6], blade: [0.8, -0.22, -0.56, 1], handL: [0.3, -0.3, -0.06, 0.5, -0.3], footR: [0.02, 0, 0.4, 0, 0.12, 0.15], footL: [0.05, 0.05, -0.35, 0.55, 0.5, 0.25] },
  ],
  // The blade comes back from the left, stepping through with the left foot.
  slash2: [
    { t: 0, palmL: [0.75, 0, 0], hips: [0.03, -0.15, 0.08, 0.08, 0.44, -0.02], spine: [0.06, 0.24, 0], chest: [0.02, 0.38, -0.04], head: [-0.1, -0.94, 0], handR: [-0.28, -0.12, 0.16, 0.7], blade: [0.75, 0.36, -0.52, 1], handL: [0.24, -0.22, 0.1, 0.5, -0.4], footR: [0.02, 0, 0.3, 0, 0.12, 0.15], footL: [0.05, 0.08, -0.26, 0.5, 0.4, 0.2] },
    { t: 0.17, hips: [0.03, -0.15, 0.06, 0.08, 0.52, -0.02], spine: [0.06, 0.28, 0], chest: [0, 0.42, -0.05], head: [-0.1, -1.05, 0], handR: [-0.27, -0.06, 0.14, 0.8], blade: [0.66, 0.5, -0.56, 1], handL: [0.12, -0.2, 0.2, 0.5, -0.6], footL: [0.04, 0.13, 0.08, -0.05, 0.2, 0.2] },
    { t: 0.34, hips: [0, -0.17, 0.12, 0.1, -0.02, 0], spine: [0.08, -0.04, 0], chest: [0.04, -0.06, 0], head: [-0.12, 0.08, 0], handR: [0.06, -0.06, 0.5, 0.5], blade: [0.34, 0.06, 0.94, 1], handL: [0.12, -0.26, 0.16, 0.5, -0.5], footL: [0.02, 0, 0.42, 0, 0.12, 0.15], footR: [0.05, 0.03, -0.3, 0.4, 0.5, 0.25] },
    { t: 0.48, hips: [-0.03, -0.19, 0.14, 0.1, -0.36, 0.02], spine: [0.08, -0.2, 0], chest: [0.02, -0.36, 0.04], head: [-0.12, 0.76, 0], handR: [0.36, 0.0, 0.3, 0.5], blade: [-0.86, 0.12, 0.48, 1], handL: [0.3, -0.22, -0.02, 0.5, -0.4] },
    { t: 0.7, hips: [-0.04, -0.19, 0.14, 0.09, -0.46, 0.02], spine: [0.07, -0.24, 0], chest: [0, -0.42, 0.05], head: [-0.1, 0.96, 0], handR: [0.44, 0.02, 0.06, 0.5], blade: [-0.84, 0.2, -0.36, 1], handL: [0.36, -0.2, -0.12, 0.5, -0.4], footR: [0.05, 0.06, -0.38, 0.65, 0.5, 0.25] },
    { t: 1, hips: [-0.03, -0.13, 0.08, 0.05, -0.38, 0.01], spine: [0.03, -0.2, 0], chest: [-0.03, -0.36, 0.04], head: [-0.05, 0.84, 0], handR: [0.37, 0.12, -0.05, 0.55], blade: [-0.5, 0.74, -0.45, 1], handL: [0.24, -0.26, 0.06, 0.5, -0.5], footL: [0.02, 0, 0.4, 0, 0.12, 0.15], footR: [0.05, 0.05, -0.36, 0.6, 0.5, 0.25] },
  ],
  // A leap with both hands on the hilt, and all the weight brought down behind the blade.
  slash3: [
    { t: 0, both: [0], palmL: [0.4, 0, 0], hips: [0, -0.2, 0, 0.14, -0.1, 0], spine: [0.1, -0.06, 0], chest: [0.05, -0.08, 0], head: [-0.2, 0.2, 0], handR: [0.04, -0.1, 0.26, 0.6], blade: [-0.3, 0.9, 0.2, 1], handL: [-0.02, -0.12, 0.28, 0.6], footL: [0.02, 0, 0.18, 0, 0.1, 0.2], footR: [0.02, 0.02, -0.2, 0.4, 0.3, 0.2] },
    { t: 0.2, both: [1] },
    { t: 0.24, hips: [0, 0.3, 0.02, -0.12, -0.06, 0], spine: [-0.16, 0, 0], chest: [-0.2, 0, 0], head: [0.24, 0.06, 0], handR: [-0.08, 0.4, 0.06, 0.7], blade: [0, 0.42, -0.9, 1], handL: [-0.12, 0.36, 0.12, 0.7], footL: [0, 0.52, 0.2, 0.5, 0, 0.1], footR: [0.02, 0.4, -0.3, 0.95, 0.1, 0.1] },
    { t: 0.36, hips: [0, 0.32, 0.06, -0.08, -0.03, 0], spine: [-0.16, 0, 0], chest: [-0.22, 0, 0], head: [0.24, 0.03, 0], handR: [-0.08, 0.42, 0.04, 0.7], blade: [0, 0.3, -0.95, 1], handL: [-0.12, 0.38, 0.1, 0.7], footL: [0, 0.5, 0.36, 0.2, 0, 0.1], footR: [0.02, 0.36, -0.34, 1, 0.1, 0.1] },
    { t: 0.5, hips: [0, -0.16, 0.1, 0.26, 0, 0], spine: [0.22, 0, 0], chest: [0.12, 0, 0], head: [-0.34, 0, 0], handR: [-0.1, -0.02, 0.48, 0.5], blade: [0, 0.3, 0.95, 1], handL: [-0.12, -0.06, 0.44, 0.5], footL: [0.02, 0, 0.5, 0, 0.1, 0.15], footR: [0.05, 0.03, -0.4, 0.5, 0.4, 0.25] },
    { t: 0.6, hips: [0, -0.3, 0.12, 0.34, 0, 0], spine: [0.26, 0, 0], chest: [0.16, 0, 0], head: [-0.46, 0, 0], handR: [-0.1, -0.28, 0.4, 0.5], blade: [0, -0.26, 0.96, 1], handL: [-0.12, -0.3, 0.36, 0.5], footR: [0.05, 0.07, -0.48, 0.8, 0.4, 0.25] },
    { t: 0.72, both: [1] },
    { t: 0.8, handR: [-0.08, -0.22, 0.4, 0.5], blade: [0, -0.08, 0.99, 1] },
    { t: 1, both: [0.4], hips: [0, -0.19, 0.08, 0.17, -0.08, 0], spine: [0.13, -0.04, 0], chest: [0.07, -0.05, 0], head: [-0.26, 0.12, 0], handR: [-0.05, -0.27, 0.34, 0.5], blade: [-0.05, 0.02, 0.98, 1], handL: [-0.06, -0.3, 0.3, 0.5], footL: [0.02, 0, 0.5, 0, 0.1, 0.15], footR: [0.05, 0.07, -0.46, 0.75, 0.4, 0.25] },
  ],
  // Gathers at the ribs, then the whole side drives the hand forward.
  cast: [
    { t: 0, palmL: [0.9, 0, 0], palmR: [0.3, 0, 0], hips: [0, -0.06, -0.04, 0, -0.4, 0], spine: [0, -0.16, 0], chest: [-0.04, -0.2, 0], head: [0, 0.7, 0], handR: [0.1, -0.3, -0.02, 0.4, -0.7], blade: [-0.1, 0.8, 0.5, 1], handL: [-0.02, -0.12, 0.36, 0.3, -1.1], footL: [0.02, 0, 0.2, 0, 0.15, 0.1], footR: [0.03, 0, -0.2, 0.05, 0.5, 0.2] },
    { t: 0.32, palmL: [0.5, 0, 0], palmR: [1, 0, 0], hips: [0, -0.12, 0.08, 0.08, 0.26, 0], spine: [0.06, 0.14, 0], chest: [0.02, 0.22, 0], head: [-0.08, -0.58, 0], handR: [-0.06, 0.02, 0.515, 0.2, -1.2], blade: [0.05, 0.5, 0.86, 1], handL: [0.1, -0.3, 0.02, 0.5, -0.5], footL: [0.02, 0, 0.32, 0, 0.12, 0.1], footR: [0.04, 0.03, -0.32, 0.4, 0.5, 0.2] },
    { t: 1, hips: [0, -0.11, 0.07, 0.07, 0.22, 0], spine: [0.05, 0.12, 0], chest: [0.02, 0.2, 0], head: [-0.07, -0.5, 0], handR: [-0.05, 0.01, 0.5, 0.2, -1.2], blade: [0.05, 0.56, 0.83, 1], handL: [0.1, -0.3, 0.02, 0.5, -0.5] },
  ],
  // Both arms sweep up from the sides, and the body rises after them.
  raise: [
    { t: 0, palmL: [0.8, 0, 0], palmR: [0.8, 0, 0], hips: [0, -0.1, 0, 0.06, 0, 0], spine: [0.1, 0, 0], chest: [0.06, 0, 0], head: [0.12, 0, 0], handR: [0.12, -0.44, 0.1, 0.5, -0.3], handL: [0.12, -0.44, 0.1, 0.5, -0.3], blade: [-0.2, -0.3, 0.9, 1], footL: [0.03, 0, 0.03, 0, 0.2, 0.2], footR: [0.03, 0, -0.03, 0, 0.2, 0.2] },
    { t: 0.2, handR: [0.42, -0.1, 0.12, 0.3, -0.2], handL: [0.42, -0.1, 0.12, 0.3, -0.2], blade: [-0.6, 0.6, 0.4, 1] },
    { t: 0.45, hips: [0, 0.03, 0, -0.05, 0, 0], spine: [-0.12, 0, 0], chest: [-0.16, 0, 0], head: [-0.16, 0, 0], handR: [0.13, 0.46, 0.1, 0.5, 0.35], handL: [0.13, 0.46, 0.1, 0.5, 0.35], blade: [0.05, 0.97, 0.2, 1], footL: [0.03, 0.03, 0.03, 0.3, 0.2, 0.1], footR: [0.03, 0.03, -0.03, 0.3, 0.2, 0.1] },
    { t: 1, hips: [0, 0.02, 0, -0.05, 0, 0], spine: [-0.11, 0, 0], chest: [-0.15, 0, 0], head: [-0.15, 0, 0], handR: [0.16, 0.44, 0.1, 0.5, 0.35], handL: [0.16, 0.44, 0.1, 0.5, 0.35], blade: [0.05, 0.97, 0.2, 1] },
  ],
  // Low and long, sleeves streaming behind.
  dodge: [
    { t: 0, hips: [0, -0.2, 0, 0.3, 0.1, 0], spine: [0.2, 0.05, 0], chest: [0.12, 0.05, 0], head: [-0.4, -0.15, 0], handR: [0.14, -0.4, -0.16, 0.4], handL: [0.14, -0.4, -0.16, 0.4], blade: [-0.2, -0.05, -0.97, 1], footL: [0, 0.1, 0.24, 0.1, 0, 0.1], footR: [0, 0.06, -0.4, 0.9, 0, 0.1] },
    { t: 0.35, hips: [0, -0.3, 0.02, 0.44, 0.22, 0], spine: [0.26, 0.1, 0], chest: [0.16, 0.12, 0], head: [-0.66, -0.4, 0], handR: [0.17, -0.3, -0.36, 0.4], handL: [0.2, -0.28, -0.36, 0.4], blade: [-0.25, 0.1, -0.96, 1], footL: [0, 0.03, 0.44, -0.1, 0, 0.1], footR: [0, 0.12, -0.56, 1.15, 0, 0.1] },
    { t: 0.75, hips: [0, -0.28, 0.02, 0.36, 0.18, 0], spine: [0.22, 0.08, 0], chest: [0.14, 0.1, 0], head: [-0.56, -0.34, 0], handR: [0.18, -0.32, -0.32, 0.4], handL: [0.2, -0.3, -0.32, 0.4], blade: [-0.25, 0, -0.97, 1], footL: [0, 0, 0.36, 0, 0, 0.1], footR: [0, 0.1, -0.5, 1.05, 0, 0.1] },
    { t: 1, hips: [0, -0.17, 0, 0.25, 0.08, 0], spine: [0.14, 0.04, 0], chest: [0.08, 0.05, 0], head: [-0.36, -0.15, 0], handR: [0.14, -0.42, -0.1, 0.4], handL: [0.14, -0.42, -0.1, 0.4], footL: [0, 0, 0.16, 0, 0, 0.1], footR: [0, 0.05, -0.3, 0.7, 0, 0.1] },
  ],
  // Struck in the chest: the head is thrown after it, then the back foot catches the weight.
  hurt: [
    { t: 0, hips: [0, -0.04, -0.02, -0.06, 0.1, 0], spine: [-0.1, 0.08, 0], chest: [-0.12, 0.1, 0.03], head: [0.3, -0.1, 0], handR: [0.2, -0.34, 0.18, 0.4, -0.3], handL: [0.2, -0.32, 0.2, 0.4, -0.3], footL: [0.02, 0, 0.08, 0, 0.1, 0.1], footR: [0.03, 0.06, -0.1, 0.2, 0.2, 0.1] },
    { t: 0.3, hips: [-0.02, -0.12, -0.1, -0.12, 0.2, 0.03], spine: [-0.16, 0.14, 0], chest: [-0.2, 0.16, 0.05], head: [-0.2, -0.3, 0.06], handR: [0.28, -0.22, 0.26, 0.5, -0.5], handL: [0.26, -0.18, 0.28, 0.5, -0.5], footR: [0.04, 0, -0.32, 0.1, 0.3, 0.15] },
    { t: 1, hips: [0, -0.08, -0.05, 0.02, 0.06, 0], spine: [0.04, 0.04, 0], chest: [0.04, 0.05, 0.02], head: [0.02, -0.12, 0], handR: [0.12, -0.4, 0.14, 0.4, -0.2], handL: [0.12, -0.4, 0.14, 0.4, -0.2], footL: [0.02, 0, 0.08, 0, 0.1, 0.1], footR: [0.04, 0, -0.26, 0.05, 0.3, 0.15] },
  ],
  // Crescent: coiled low over the left hip, then one long cut that climbs across the whole body.
  sweep: [
    { t: 0, palmL: [0.9, 0, 0], hips: [0.02, -0.18, -0.02, 0.12, 0.42, -0.02], spine: [0.1, 0.22, 0], chest: [0.06, 0.34, -0.04], head: [-0.16, -0.86, 0], handR: [-0.26, -0.34, 0.12, 0.6], blade: [0.72, -0.34, -0.6, 1], handL: [0.02, -0.26, 0.26, 0.5, -0.7], footL: [0.05, 0, -0.14, 0.05, 0.4, 0.25], footR: [0.02, 0.06, 0.06, 0.1, 0.12, 0.2] },
    { t: 0.24, hips: [0.02, -0.25, -0.04, 0.16, 0.54, -0.03], spine: [0.13, 0.28, 0], chest: [0.08, 0.42, -0.05], head: [-0.2, -1.05, 0], handR: [-0.27, -0.38, 0.06, 0.7], blade: [0.66, -0.4, -0.66, 1], handL: [-0.02, -0.24, 0.3, 0.5, -0.8], footR: [0.02, 0.1, 0.26, -0.1, 0.12, 0.2] },
    { t: 0.4, hips: [0, -0.14, 0.12, 0.05, 0.02, 0], spine: [0.02, 0, 0], chest: [-0.02, 0.02, 0], head: [-0.02, 0, 0], handR: [0.04, -0.02, 0.5, 0.5], blade: [0.12, 0.2, 0.97, 1], handL: [0.16, -0.24, 0.06, 0.5, -0.5], footR: [0.02, 0, 0.44, 0, 0.12, 0.15], footL: [0.05, 0.02, -0.3, 0.35, 0.5, 0.25] },
    { t: 0.54, hips: [-0.02, -0.05, 0.16, -0.06, -0.38, 0.03], spine: [-0.08, -0.22, 0], chest: [-0.12, -0.32, 0.06], head: [0.1, 0.78, 0], handR: [0.32, 0.36, 0.22, 0.5], blade: [-0.6, 0.72, 0.36, 1], handL: [0.36, -0.28, -0.18, 0.6, -0.3], footL: [0.05, 0.08, -0.34, 0.75, 0.5, 0.2] },
    { t: 0.74, hips: [-0.02, -0.06, 0.15, -0.05, -0.46, 0.03], spine: [-0.08, -0.26, 0], chest: [-0.13, -0.36, 0.06], head: [0.1, 0.9, 0], handR: [0.4, 0.38, 0.02, 0.5], blade: [-0.62, 0.62, -0.42, 1], handL: [0.4, -0.28, -0.22, 0.6, -0.3] },
    { t: 1, hips: [-0.02, -0.1, 0.1, 0, -0.44, 0.02], spine: [-0.02, -0.18, 0], chest: [-0.05, -0.26, 0.03], head: [0, 0.72, 0], handR: [0.38, 0.12, -0.04, 0.5], blade: [-0.6, 0.3, -0.7, 1], handL: [0.26, -0.28, 0, 0.6, -0.4], footR: [0.02, 0, 0.36, 0, 0.12, 0.15], footL: [0.05, 0.05, -0.3, 0.5, 0.5, 0.25] },
  ],
  // Rain: the blade is thrown up to open the sky, held there, then brought down to point the swords their way.
  summon: [
    { t: 0, palmL: [0.95, 0, 0], hips: [0, -0.12, -0.02, 0.06, -0.3, 0], spine: [0.08, -0.06, 0], chest: [0.05, -0.08, 0], head: [-0.06, 0.4, 0], handR: [0.1, -0.36, 0.18, 0.5], blade: [-0.1, 0.5, 0.85, 1], handL: [-0.05, -0.16, 0.3, 0.4, -1.1], footL: [0.02, 0, 0.16, 0, 0.1, 0.12], footR: [0.04, 0, -0.18, 0.05, 0.45, 0.15] },
    { t: 0.26, hips: [0, 0.02, 0.02, -0.06, -0.3, 0], spine: [-0.08, 0.04, 0], chest: [-0.14, 0.02, 0], head: [-0.22, 0.24, 0], handR: [0.06, 0.3, 0.36, 0.35], blade: [0.02, 1, 0.02, 1], handL: [-0.07, -0.08, 0.31, 0.4, -1.2], footR: [0.04, 0.02, -0.18, 0.25, 0.45, 0.15] },
    { t: 0.56, hips: [0, 0.03, 0.02, -0.07, -0.32, 0], spine: [-0.09, 0.04, 0], chest: [-0.16, 0.02, 0], head: [-0.26, 0.24, 0], handR: [0.07, 0.34, 0.34, 0.35], blade: [0, 1, -0.02, 1], handL: [-0.07, -0.07, 0.31, 0.4, -1.2], footR: [0.04, 0.03, -0.18, 0.3, 0.45, 0.15] },
    { t: 0.7, hips: [0, -0.14, 0.1, 0.12, -0.14, 0], spine: [0.1, 0.02, 0], chest: [0.06, 0.04, 0], head: [-0.2, 0.1, 0], handR: [0.02, -0.03, 0.5, 0.4], blade: [0, -0.05, 1, 1], handL: [0.28, -0.24, -0.06, 0.5, -0.4], footL: [0.02, 0, 0.36, 0, 0.1, 0.12], footR: [0.04, 0.03, -0.28, 0.4, 0.45, 0.15] },
    { t: 1, hips: [0, -0.12, 0.08, 0.08, -0.18, 0], spine: [0.07, 0.03, 0], chest: [0.02, 0.05, 0], head: [-0.13, 0.1, 0], handR: [0.03, -0.08, 0.47, 0.4], blade: [0, 0.04, 1, 1], handL: [0.24, -0.26, -0.02, 0.5, -0.4] },
  ],
  // Array: the blade upright before the face, two fingers along it; then both arms open and the swords open with them.
  seal: [
    { t: 0, palmL: [0.95, 0, 0], hips: [0, -0.06, 0, 0.04, -0.06, 0], spine: [0.05, 0, 0], chest: [0.04, 0, 0], head: [0.1, 0.05, 0], handR: [-0.06, -0.26, 0.28, 0.5], blade: [0.02, 0.96, 0.28, 1], handL: [-0.1, -0.2, 0.31, 0.5, -1.0], footL: [0.03, 0, 0.05, 0, 0.18, 0.18], footR: [0.03, 0, -0.06, 0, 0.3, 0.18] },
    { t: 0.34, hips: [0, -0.1, 0, 0.05, -0.04, 0], spine: [0.07, 0, 0], chest: [0.05, 0, 0], head: [0.14, 0.03, 0], handR: [-0.1, -0.2, 0.32, 0.55], blade: [0, 1, 0.06, 1], handL: [-0.1, -0.02, 0.34, 0.5, -1.2] },
    { t: 0.62, hips: [0, 0.02, 0.02, -0.05, 0, 0], spine: [-0.09, 0, 0], chest: [-0.15, 0, 0], head: [-0.06, 0, 0], handR: [0.48, -0.02, 0.12, 0.4], blade: [-0.86, 0.2, 0.46, 1], handL: [0.5, 0.0, 0.12, 0.35, -0.1], palmL: [0.95, 0.8, 0.1], footL: [0.05, 0, 0.07, 0, 0.22, 0.2], footR: [0.05, 0.02, -0.08, 0.2, 0.32, 0.2] },
    { t: 1, hips: [0, -0.02, 0.01, -0.02, -0.06, 0], spine: [-0.04, 0, 0], chest: [-0.08, 0, 0], head: [-0.02, 0.05, 0], handR: [0.42, -0.14, 0.14, 0.4], blade: [-0.72, 0, 0.7, 1], handL: [0.42, -0.14, 0.14, 0.35, -0.2], palmL: [0.85, 0.7, 0.1] },
  ],
  // Palm: the open hand climbs overhead and calls the great one, then the whole body presses it into the earth.
  press: [
    { t: 0, palmL: [0.9, 0, 0], hips: [0, -0.14, 0, 0.08, 0.2, 0], spine: [0.08, 0.06, 0], chest: [0.05, 0.08, 0], head: [-0.06, -0.3, 0], handL: [0.16, -0.36, 0.14, 0.6, -0.9], handR: [0.2, -0.34, -0.1, 0.5], blade: [-0.5, -0.3, -0.8, 1], footL: [0.04, 0, 0.14, 0, 0.16, 0.2], footR: [0.05, 0, -0.18, 0.05, 0.45, 0.2] },
    { t: 0.3, hips: [0, 0.03, 0.02, -0.08, 0.26, 0], spine: [-0.1, 0.06, 0], chest: [-0.18, 0.08, -0.04], head: [-0.24, -0.3, 0], handL: [0.1, 0.5, 0.06, 0.4, 0.3], handR: [0.3, -0.24, -0.2, 0.5], blade: [-0.6, -0.2, -0.76, 1], footR: [0.05, 0.03, -0.18, 0.3, 0.45, 0.2] },
    { t: 0.66, hips: [0, 0.045, 0.01, -0.1, 0.3, 0], spine: [-0.12, 0.08, 0], chest: [-0.2, 0.1, -0.05], head: [-0.26, -0.36, 0], handL: [0.12, 0.51, 0.0, 0.4, 0.45], handR: [0.32, -0.22, -0.22, 0.5], blade: [-0.6, -0.16, -0.76, 1] },
    { t: 0.82, hips: [0, -0.32, 0.08, 0.3, -0.16, 0], spine: [0.24, -0.06, 0], chest: [0.16, -0.08, 0.03], head: [-0.42, 0.24, 0], handL: [0.13, -0.2, 0.46, 0.7, -1.2], handR: [0.36, -0.1, -0.3, 0.5], blade: [-0.6, 0.3, -0.74, 1], footL: [0.05, 0, 0.42, 0, 0.12, 0.25], footR: [0.06, 0.05, -0.38, 0.6, 0.45, 0.3] },
    { t: 1, hips: [0, -0.29, 0.07, 0.25, -0.13, 0], spine: [0.2, -0.05, 0], chest: [0.12, -0.06, 0.02], head: [-0.34, 0.2, 0], handL: [0.13, -0.19, 0.45, 0.7, -1.15], handR: [0.36, -0.13, -0.28, 0.5], blade: [-0.6, 0.24, -0.76, 1] },
  ],
};
/** The same act with some keys changed: `f` is given every key's own copy. */
const redo = (keys: Key[], f: (k: Key) => void) => keys.map((k) => {
  const c = { ...k };
  for (const part of Object.keys(PARTS) as Part[]) if (c[part]) c[part] = c[part]!.slice();
  f(c);
  return c;
});
/** Turns the trunk only `x` as far, the eyes staying where they were. */
const trunk = (k: Key, x: number) => {
  let less = 0;
  for (const [part, i] of [['hips', 4], ['spine', 1], ['chest', 1]] as const) if (k[part]) {
    less += k[part]![i] * (1 - x);
    k[part]![i] *= x;
  }
  if (k.head) k.head[1] += less;
};
/** Lets the trunk go before the arms, and the arms before the blade. */
const lead = (keys: Key[]) => keys.flatMap((k) => {
  if (k.t < 0.3 || k.t > 0.6) return [k];
  const { t, hips, spine, chest, head, blade, bladeL, ...rest } = k;
  return [{ t: t - 0.045, hips }, { t: t - 0.03, spine }, { t: t - 0.015, chest, head }, { t, ...rest }, { t: t > 0.4 ? t + 0.03 : t, blade, bladeL }] as Key[];
}).sort((a, b) => a.t - b.t);
/** The leap comes down at an even pull, from the top of the jump until the knees have taken the weight. */
const fall = (keys: Key[]) => {
  const top = 0.3, low = -0.28, from = 0.3, to = 0.63;
  const at = (t: number) => {
    const x = clamp((t - from) / (to - from));
    return lerp(top, low, x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) ** 2);
  };
  const hips = new Track(keys.map(({ t, hips }) => ({ t, hips })));
  const p = new Float32Array(SIZE), rest = keys.map(({ hips: h, ...k }) => k as Key);
  const down = [from, 0.38, 0.44, 0.5, 0.56, to].map((t): Key => {
    hips.read(p, t);
    return { t, hips: [p[0], at(t), p[2], p[3], p[4], p[5]] };
  });
  return [...rest, ...keys.filter((k) => k.t < 0.1 || k.t > 0.9).map(({ t, hips: h }) => ({ t, hips: h })), ...down].sort((a, b) => a.t - b.t);
};
const tracks = (keys: Record<string, Key[]>) => Object.fromEntries(Object.entries(keys).map(([n, k]) => [n, new Track(k)])) as Record<ActName, Track>;
const ACTS = tracks({ ...KEYS, ...BLOWS, ...GESTURES });
// With real shoulders a blow needs less winding up, and the fists clear the hair.
const FINE = tracks({
  ...KEYS,
  ...BLOWS,
  ...GESTURES,
  rend: lead(BLOWS.rend),
  slash1: lead(redo(KEYS.slash1, (k) => {
    if (k.t < 0.3) trunk(k, 0.72);
    if (k.t === 0.17) k.t = 0.145;
    // The off hand goes straight from ahead to behind.
    if (k.t === 0.34) delete k.handL;
    // A real shoulder needs less room behind it.
    if (k.t < 0.16) k.handR![2] += 0.05;
  })),
  slash2: lead(redo(KEYS.slash2, (k) => {
    if (k.t < 0.3) trunk(k, 0.85);
    if (k.t === 0.17) k.t = 0.145;
  })),
  sweep: lead(KEYS.sweep),
  slash3: fall(redo(KEYS.slash3, (k) => {
    if (k.t === 0.24) k.handR = [-0.08, 0.43, 0.19, 0.7];
    if (k.t === 0.36) k.handR = [-0.08, 0.45, 0.16, 0.7];
    // The left hand stays on the hilt until the cut is over.
    if (k.t === 1) k.both = [1];
    k.t = k.t === 0.24 ? 0.27 : k.t === 0.36 ? 0.345 : k.t === 0.6 ? 0.63 : k.t;
  })),
  dodge: redo(KEYS.dodge, (k) => {
    if (k.blade) k.blade = [-0.7, k.blade[1] - 0.1, -0.66, 1];
    // Down past the hip on the way back.
    if (k.t === 0) k.handL = [0.3, -0.42, 0.08, 0.4];
  }).concat({ t: 0.13, handL: [0.42, -0.42, -0.04, 0.4] }).sort((a, b) => a.t - b.t),
});
/** The movements of every other weapon. */
const OWN = Object.fromEntries(Object.entries(MOVES).map(([arm, moves]) => [arm, tracks(Object.fromEntries(Object.entries(moves!).map(([n, k]) => [n, /slash|sweep|press/.test(n) && arm !== 'bow' && k.length < 9 ? lead(k) : k])))])) as Partial<Record<Arm, Partial<Record<ActName, Track>>>>;
// The knees go, then the hips, then the back meets the ground.
const FALLING: Key[] = [
  { t: 0, palmL: [0.6, 0, 0], palmR: [0.6, 0, 0], hips: [0, -0.06, -0.03, -0.08, 0.1, 0], spine: [-0.1, 0.06, 0], chest: [-0.14, 0.08, 0], head: [0.16, 0, 0], handL: [0.24, -0.3, 0.18, 0.5, -0.3], handR: [0.24, -0.3, 0.16, 0.5, -0.3], footL: [0.03, 0, 0.1, 0, 0.1, 0.2], footR: [0.03, 0, -0.08, 0, 0.2, 0.2], blade: [-0.4, -0.3, 0.7, 0] },
  { t: 0.34, hips: [0.02, -0.38, -0.12, -0.24, 0.16, 0.06], spine: [0.06, 0.06, 0.04], chest: [0.02, 0.1, 0.05], head: [0.3, 0, 0.1], handL: [0.3, -0.3, 0.12, 0.5, -0.3], handR: [0.3, -0.32, 0.06, 0.5, -0.3], footL: [0.06, 0, 0.2, 0, 0.2, 0.5], footR: [0.08, 0.02, 0.02, 0.1, 0.3, 0.5] },
  { t: 0.62, hips: [0.02, -0.76, -0.3, -0.8, 0.2, 0.06], spine: [0.12, 0.04, 0.03], chest: [0.1, 0.06, 0.04], head: [0.3, 0.06, 0.1], handL: [0.38, -0.2, 0.06, 0.4, 0], handR: [0.4, -0.12, 0.0, 0.4, 0], footL: [0.05, 0.02, 0.36, -0.5, 0.3, 0.3], footR: [0.06, 0.02, 0.2, -0.2, 0.3, 0.5] },
  { t: 0.86, hips: [0.02, -0.885, -0.42, -1.5, 0.2, 0.02], spine: [-0.02, 0.02, 0], chest: [-0.02, 0.04, 0], head: [-0.1, 0.1, 0.05], handL: [0.36, -0.32, -0.02, 0.3, 0], handR: [0.46, 0.08, -0.03, 0.3, 0], footL: [0.08, 0.0, 0.42, -1.1, 0.4, 0.2], footR: [0.06, 0, 0.34, -0.9, 0.6, 1.2] },
  { t: 1, hips: [0.02, -0.88, -0.42, -1.48, 0.2, 0.02], spine: [0, 0.02, 0], chest: [0, 0.04, 0], head: [-0.04, 0.34, 0.05], handL: [0.36, -0.33, -0.04, 0.3, 0], handR: [0.46, 0.06, -0.05, 0.3, 0], footL: [0.08, 0.0, 0.42, -1.15, 0.5, 0.2], footR: [0.07, 0, 0.33, -0.9, 0.8, 1.6] },
];
const FALL = new Track(FALLING);
/** Blows and arts that leave the feet wide apart. */
const AFTER = /raise|slash|sweep|summon|seal|press|bloom|call|rend|pray|plant|cleave|parry|guard/;
/** Arts that gather slowly before they let go. */
const SLOW = /^(raise|cast|summon|seal|press|bloom|call|pray|plant|cleave|rend)$/;
/** The same for sculpted bodies, which are thicker behind: they come to rest higher, the arms out to the sides. */
const REST = new Track(FALLING.map((k) => {
  const by = k.t > 0.8 ? 1 : k.t > 0.6 ? 0.5 : 0;
  if (!by) return k;
  const arm = (h: number[], low: number, out: number) => [h[0] + 0.03 * by, h[1], h[2] - low * by, h[3] + out * by, h[4]];
  const up = (f: number[], y: number) => [f[0], f[1] + y * by, ...f.slice(2)];
  return { ...k, hips: up(k.hips!, 0.052), handL: arm(k.handL!, 0.02, 1.6), handR: arm(k.handR!, 0.12, 1.7), footL: up(k.footL!, 0.02), footR: up(k.footR!, 0.045) };
}));

/** Keys for people who do the same with both sides. */
const twin = (keys: (Key & { hand?: number[]; foot?: number[]; palm?: number[] })[]): Key[] =>
  keys.map(({ hand, foot, palm, ...k }) => ({ ...k, ...(hand && { handL: hand, handR: hand }), ...(foot && { footL: foot, footR: foot }), ...(palm && { palmL: palm, palmR: palm }) }));
/** One breaststroke: the arms sweep out and in while the head comes up, the heels are drawn in, and the legs drive the body on behind the reaching hands. */
const BREAST = new Track(twin([
  { t: 0, hips: [0, 0, 0, 1.4, 0, 0], spine: [-0.03, 0, 0], chest: [-0.1, 0, 0], head: [-0.52, 0, 0], hand: [-0.11, 0.5, 0.07, 0.1], foot: [-0.045, 0.71, -0.85, 2.78, 0, 0.03], palm: [0.95, 0.5, 0] },
  { t: 0.28, hips: [0, 0, 0, 1.4, 0, 0], spine: [-0.03, 0, 0], chest: [-0.1, 0, 0], head: [-0.54, 0, 0], hand: [-0.1, 0.5, 0.07, 0.1], foot: [-0.045, 0.71, -0.85, 2.78, 0, 0.03], palm: [0.95, 0.5, 0] },
  { t: 0.42, hips: [0, 0.01, 0, 1.33, 0, 0], chest: [-0.17, 0, 0], head: [-0.66, 0, 0], hand: [0.33, 0.35, 0.1, 0.5], foot: [-0.04, 0.72, -0.84, 2.75, 0, 0.05], palm: [0.95, 0.1, 0.25] },
  { t: 0.53, hips: [0, 0.035, 0, 1.22, 0, 0], spine: [-0.09, 0, 0], chest: [-0.27, 0, 0], head: [-0.78, 0, 0], hand: [0.34, 0.03, 0.27, 0.9], foot: [-0.01, 0.76, -0.74, 2.7, -0.1, 0.15], palm: [0.95, 0, 0.35] },
  { t: 0.63, hips: [0, 0.05, 0, 1.16, 0, 0], spine: [-0.13, 0, 0], chest: [-0.32, 0, 0], head: [-0.84, 0, 0], hand: [-0.03, -0.03, 0.32, 0.4], foot: [0.06, 0.82, -0.5, 2.5, -0.4, 0.6], palm: [0.9, 0.5, 0] },
  { t: 0.72, hips: [0, 0.04, 0, 1.22, 0, 0], spine: [-0.1, 0, 0], chest: [-0.24, 0, 0], head: [-0.72, 0, 0], hand: [-0.1, 0.25, 0.27, 0.2], foot: [0.13, 0.83, -0.4, 2.45, -1, 1.1], palm: [0.95, 0.5, 0] },
  { t: 0.82, hips: [0, 0.02, 0, 1.34, 0, 0], spine: [-0.05, 0, 0], chest: [-0.13, 0, 0], head: [-0.58, 0, 0], hand: [-0.11, 0.46, 0.13, 0.1], foot: [0.28, 0.76, -0.62, 2.5, -0.9, 0.55] },
  { t: 0.92, hips: [0, 0, 0, 1.42, 0, 0], foot: [0.03, 0.71, -0.83, 2.7, -0.1, 0.06] },
  { t: 1, hips: [0, 0, 0, 1.4, 0, 0], spine: [-0.03, 0, 0], chest: [-0.1, 0, 0], head: [-0.52, 0, 0], hand: [-0.11, 0.5, 0.07, 0.1], foot: [-0.045, 0.71, -0.85, 2.78, 0, 0.03], palm: [0.95, 0.5, 0] },
]));

/** How far a foot is on its way back at `k` of the blend: the one that goes first, or the other. */
const strideOf = (k: number, first: boolean) => (first ? smooth(0.04, 0.5, k) : smooth(0.42, 0.9, k));
/** Value at `x` in a table of [x, y] rows. */
const table = (rows: [number, number][], x: number) => {
  if (x <= rows[0][0]) return rows[0][1];
  for (let i = 1; i < rows.length; i++) if (x < rows[i][0]) return lerp(rows[i - 1][1], rows[i][1], (x - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]));
  return rows[rows.length - 1][1];
};
/** Seconds for two steps, and the share of that each foot spends on the ground, by speed. */
const BEAT: [number, number][] = [[0, 1.3], [1.5, 1.02], [3, 0.76], [6.6, 0.56], [11.5, 0.52], [18, 0.5]];
const HOLD: [number, number][] = [[0, 0.66], [1.5, 0.62], [2.6, 0.5], [3.6, 0.4], [6.6, 0.3], [11.5, 0.2]];
/** People in long robes take quicker, shorter steps, and hardly kick up their heels: the robe has to go round every stride. */
const BEAT_ROBE: [number, number][] = [[0, 1.3], [1.5, 1.0], [3, 0.72], [6.6, 0.5], [11.5, 0.44], [18, 0.42]];
const HOLD_ROBE: [number, number][] = [[0, 0.66], [1.5, 0.62], [2.6, 0.5], [3.6, 0.4], [6.6, 0.27], [11.5, 0.165]];
/** Ankle to the ball of the foot, and ankle to the ground. */
const BALL = 0.13, ANKLE = 0.075;

/** On sculpted feet the toes stay flat and the foot turns about their joint: how far ahead of the ankle that is, and how far below. */
const TOE = 0.105, SOLE = 0.048;

/**
 * Where an elbow points for a hand held out, up and ahead of the shoulder: first the way to the hand, then the elbow's.
 * Read between these, it changes slowly wherever a hand can go, so that an elbow never flips over.
 */
const ELBOWS = [
  [0, -1, 0.05, 0.22, 0, -1], [-0.25, -0.82, 0.5, 0.8, -0.35, -0.5], [-0.3, -0.8, -0.5, 0.62, -0.1, -0.68], [-0.08, 0, 1, 0.5, -0.88, 0],
  [-0.15, 0.97, 0.15, 0.85, 0.1, 0.5], [1, 0.05, 0.05, 0, -0.75, -0.66], [0.35, -0.65, -0.68, 0.3, 0.5, -0.8], [-0.8, -0.1, 0.55, 0.35, -0.9, 0.3],
  [0, 0.62, 0.78, 0.65, -0.7, 0.3], [0.75, 0.65, 0, 0.1, -0.6, -0.6], [0.5, -0.35, 0.8, 0.35, -0.75, -0.55], [0.9, 0, -0.45, 0.1, -0.5, -0.85],
].map((q) => {
  const u = new THREE.Vector3(q[0], q[1], q[2]).normalize(), p = new THREE.Vector3(q[3], q[4], q[5]);
  return [u, p.addScaledVector(u, -p.dot(u)).normalize()];
});

/** The way a sheathed blade points across the back, SLUNG in art/robe.py, and how far its end is from the hilt. */
const SHEATHED = new THREE.Vector3(Math.sin(0.62), -Math.cos(0.62), 0.06).normalize(), SCABBARD = 1.176;
/** The middle of a closed right fist, seen from its wrist: HILT in art/robe.py, once the legs are stretched. */
const FIST = new THREE.Vector3(0.0275, -0.0852, 0);
/** How far a hilt leans across the palm towards the fingers, where along the hilt the right hand holds it, and the left. */
const LEAN = 0.3, HAFT = 0.02, BELOW = -0.066;
/** A hilt in a fist, its edge in line with the arm. */
const HILT = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(new THREE.Vector3(0, Math.cos(LEAN), Math.sin(LEAN)), new THREE.Vector3(0, -Math.sin(LEAN), Math.cos(LEAN)), new THREE.Vector3(1, 0, 0)),
);
const UNHILT = HILT.clone().invert();
/** Puts a weapon that is held at its origin into the right fist of a sculpted person, or the left. */
export function grasp(weapon: THREE.Object3D, size = 1, left = false) {
  weapon.quaternion.copy(HILT);
  weapon.position.set(0, -HAFT, 0).applyQuaternion(HILT).add(FIST);
  if (left) weapon.position.x -= 2 * FIST.x;
  weapon.position.multiplyScalar(size);
}

const V = () => new THREE.Vector3();
const [v1, v2, v3, pole, ax, ay, az, T, H] = [V(), V(), V(), V(), V(), V(), V(), V(), V()];
const [q1, q2, q3, qh, qc] = [0, 0, 0, 0, 0].map(() => new THREE.Quaternion());
// Kept apart for the arms of sculpted people.
const [u1, u2, u3, reachV, hilt, aim, aimL] = [V(), V(), V(), V(), V(), V(), V()];
const [g1, g2, g3, fore] = [0, 0, 0, 0].map(() => new THREE.Quaternion());
const still = new THREE.Quaternion();
const m4 = new THREE.Matrix4();
const eul = new THREE.Euler(0, 0, 0, 'YXZ');
const turn = (q: THREE.Quaternion, x: number, y: number, z: number) => q.setFromEuler(eul.set(x, y, z, 'YXZ'));
/** The part of `v` square to the unit vector `n`, made one long; false if there is none. */
const square = (v: THREE.Vector3, n: THREE.Vector3) => {
  v.addScaledVector(n, -v.dot(n));
  const l = v.length();
  if (l < 1e-4) return false;
  v.multiplyScalar(1 / l);
  return true;
};

/** `q` turned part of the way, by whichever way round `last` went: near half a turn, both are equally short. */
const part = (out: THREE.Quaternion, q: THREE.Quaternion, k: number, last: THREE.Quaternion, ease: number) => {
  g3.copy(q);
  if (g3.w < 0) g3.set(-g3.x, -g3.y, -g3.z, -g3.w);
  g3.slerpQuaternions(still, g3, k);
  last.slerp(g3, ease);
  out.copy(last);
};
/** How far `q` turns about the y axis. */
const twistOf = (q: THREE.Quaternion) => 2 * Math.atan2(q.w < 0 ? -q.y : q.y, Math.abs(q.w));
/** Leaves `x` alone up to `from`, then lets it come ever closer to `most`. */
const soft = (x: number, from: number, most: number) => (x <= from ? x : from + (most - from) * (1 - Math.exp((from - x) / (most - from))));

/** Something that hangs: it lags, overshoots a little and settles. */
class Hang {
  x = 0;
  private v = 0;
  constructor(private w: number, private z: number) {}
  set(x: number) {
    this.x = x;
    this.v = 0;
  }
  to(target: number, dt: number, most = Infinity) {
    const n = Math.max(1, Math.ceil(dt / 0.012));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (this.w * this.w * (target - this.x) - 2 * this.z * this.w * this.v) * h;
      this.x += this.v * h;
      if (this.x > most) {
        this.x = most;
        this.v = Math.min(this.v, 0);
      }
    }
    return this.x;
  }
}

/** Moves one person. Each frame a whole pose is composed, blended out of the last one, and solved onto the bones. */
export class Stride {
  /** Which feet carry weight right now. */
  down = { L: true, R: true };
  /** How much of the body each foot is carrying, or about to. */
  private readonly bear = [0, 0];
  /** Where a foot in the air will come down: ahead of the hip, and above the ground. */
  private readonly touch = [NaN, 0, NaN, 0];
  private p: Pose = new Float32Array(SIZE);
  private o: Pose = new Float32Array(SIZE);
  private off: Pose = new Float32Array(SIZE);
  /** The pose composed last, and how fast the body was moving when the present blend began. */
  private pp: Pose = new Float32Array(SIZE);
  private vo: Pose = new Float32Array(SIZE);
  private vb: Pose = new Float32Array(SIZE);
  private offT = 0;
  private offD = 1;
  /** Swimming: a stroke worked out beside the pose, how much of it shows, and how far the body has risen to cast. */
  private stroke: Pose = new Float32Array(SIZE);
  private prone = 0;
  private rise = 0;
  /** After a blow the feet step back one after the other: which goes first, how far each has to go, or null. */
  private back: { first: 0 | 1; far: [number, number] } | null = null;
  /** How far the scabbard is lifted off the back, and turned to clear the ground. */
  private sling = 0;
  private slant = 0;
  private key = '';
  private actT = 0;
  /** The cut just finished, and how long its last moment has been held. */
  private cut: ActName | null = null;
  private held = 0;
  private fresh = true;
  private ph = Math.random();
  private t = Math.random() * 20;
  private v = 0;
  private push = 0;
  private yaw = 0;
  private spin = 0;
  private fall = 0;
  private vy = 0;
  private land = 9;
  private landK = 0;
  private dead = 0;
  private lean = 0;
  private hy = 0;
  private dip = 0;
  private step = [0, 0];
  private pose: 1 | -1 = 1;
  private poseT = 5;
  private weight = 1;
  private rest: Record<string, THREE.Vector3> = {};
  private legs: [number, number];
  private arms: [number, number];
  /** Leg length against the one poses were written for. */
  private u: number;
  private seat = 0;
  /** Shoulders rise a little with each breath. */
  private sigh = 0;
  /** How far the shoulders are held down and back. */
  private proud = 1;
  private legsGo = new Hang(20, 1);
  private under?: AnimIn['ground'];
  /** Ground under a place seen from the person, above their own feet. */
  /** Where the eyes rest, to the side and down, and how much they do. */
  private regard = [0, 0];
  private heed = 0;
  private readonly level = (x: number, z: number) => {
    const G = this.rig.group, c = Math.cos(G.rotation.y), n = Math.sin(G.rotation.y);
    return clamp(this.under!(G.position.x + x * c + z * n, G.position.z - x * n + z * c) - G.position.y, -0.6, 0.6);
  };
  private bodyGo = new Hang(10, 1);
  private armGo = new Hang(9, 1);
  private wave = Math.random() * 9;
  private sf = new Hang(15, 0.5);
  private sb = new Hang(12, 0.42);
  private h1 = new Hang(10, 0.36);
  private h2 = new Hang(8, 0.3);
  private hs = new Hang(8, 0.3);
  /** A sculpted body: collarbones, helpers beside the joints, fingers and toes. */
  private fine: boolean;
  /** For each arm: which way the elbow points, and how the wrist is turned, bent and tipped. */
  private elbow = [V(), V()];
  private wrist = [[0, 0, 0], [0, 0, 0]];
  private rolls = [new THREE.Quaternion(), new THREE.Quaternion()];
  private cuffs = [new Hang(13, 0.42), new Hang(13, 0.42)];
  private wraps = [new Hang(12, 0.5), new Hang(12, 0.5)];
  /** How much of its length each wide sleeve keeps. */
  private slips = [1, 1];

  /** What they fight with, if that is one of the eight weapons of those who walk the path. */
  wield: Arm | null = null;
  /** Sculpted people wear robes and hair that move by themselves. */
  private drape?: Drape;

  constructor(private rig: Rig, private manner: Manner) {
    if (rig.bones.sk01) this.drape = new Drape(rig);
    this.fine = !!rig.bones.clavL;
    for (const n in rig.bones) this.rest[n] = rig.bones[n].position.clone();
    this.legs = [-this.rest.shinL.y, -this.rest.footL.y];
    this.arms = [-this.rest.fArmL.y, -this.rest.handL.y];
    this.u = (this.legs[0] + this.legs[1]) / 0.84;
    rig.onReset = () => (this.fresh = true);
  }

  /** The clock the body moves by. */
  get time() {
    return this.t;
  }
  /** Blends from wherever the body is now to whatever is composed next, over `d` seconds. */
  private ease(d: number) {
    this.offT = 0;
    this.offD = d;
  }

  animate(dt: number, a: AnimIn, armed: boolean) {
    dt = clamp(dt, 0.0001, 0.05);
    const p = this.p;
    const g = this.rig.group;
    this.t += dt;
    const t = this.t;

    if (this.fresh) {
      this.cut = null;
      this.v = a.speed;
      this.yaw = g.rotation.y;
      this.spin = this.push = this.lean = this.dead = this.dip = this.hy = 0;
      this.land = 9;
      this.step = [0, 0];
      this.key = '';
    }
    // How the body is speeding up and turning, to lean into.
    const v0 = this.v;
    this.v = damp(this.v, a.speed, 14, dt);
    this.push = damp(this.push, clamp((this.v - v0) / dt / 26, -1, 1), 9, dt);
    this.spin = damp(this.spin, clamp(angleDelta(this.yaw, g.rotation.y) / dt, -7, 7), 8, dt);
    this.yaw = g.rotation.y;
    this.land += dt;

    let act = a.act ?? null;
    if (this.fine) {
      // A cut is held for a moment before the body settles, unless something else is asked of it.
      if (act) [this.cut, this.held] = [act.name.startsWith('slash') ? act.name : null, 0];
      else if (this.cut && (a.mode !== 'ground' || a.speed > 0.6 || !armed || (this.held += dt) > 0.05)) this.cut = null;
      else if (this.cut) act = { name: this.cut, t: 1 };
    }
    const key = a.mode + (act ? act.name : '') + (armed ? '/' : '');
    const again = !!act && !act.loop && act.t < this.actT - 0.05;
    if (key !== this.key || again) {
      const was = this.key;
      if (a.mode === 'ground' && (was.startsWith('air') || was.startsWith('glide')) && this.vy < -1) {
        this.land = 0;
        this.landK = clamp(-this.vy / 15, 0.25, 1);
      }
      if (a.mode === 'dead' && !was.startsWith('dead')) this.dead = 0;
      this.key = key;
      // A cut leaves no time to drift into; settling afterwards has plenty.
      this.ease(act && act.name in GESTURES ? 0.42 : act ? (SLOW.test(act.name) ? 0.17 : this.fine && act.name === 'slash3' ? 0.13 : this.fine && act.name === 'slash1' ? 0.15 : this.fine && (act.name.startsWith('slash') || act.name === 'sweep') ? 0.11 : this.fine && act.name === 'dodge' ? 0.17 : this.fine && act.name === 'hurt' ? 0.12 : 0.075) : a.mode === 'sit' || a.mode === 'bench' ? 0.75 : was.startsWith('sit') || was.startsWith('bench') ? 0.5 : a.mode === 'fly' || was.startsWith('fly') ? 0.42 : a.mode === 'swim' || was.startsWith('swim') ? 0.36 : a.mode === 'dead' ? 0.12 : a.mode === 'air' ? 0.16 : this.fine && AFTER.test(was) ? 0.5 : 0.3);
      this.back = this.fine && !act && a.mode === 'ground' && a.speed < 0.6 && AFTER.test(was) ? { first: 0, far: [NaN, NaN] } : null;
      for (let i = 0; i < SIZE; i++) this.off[i] = NaN;
      if (this.fine) this.vb.set(this.vo);
    }
    this.actT = act ? act.t : 0;
    this.vy = a.vy ?? 0;

    p.fill(0);
    this.down.L = this.down.R = a.mode === 'ground';
    this.bear[0] = this.bear[1] = a.mode === 'ground' || a.mode === 'fly' ? 1 : 0;
    this.touch[0] = this.touch[2] = NaN;
    // Speed can change in an instant; bodies take a moment.
    if (a.mode === 'ground') this.ground(p, dt, this.v, armed);
    else if (a.mode === 'air') this.air(p, armed, a.whirl ?? 1);
    else if (a.mode === 'glide') this.glide(p, armed);
    else if (a.mode === 'fly') this.fly(p, a.speed);
    else if (a.mode === 'swim') this.swim(p, dt, a, armed, !!act);
    else if (a.mode === 'sit') this.sit(p);
    else if (a.mode === 'bench') this.bench(p, a.high ?? 0.48);
    else if (a.mode === 'ride') this.ride(p, a.speed);
    else {
      this.dead += dt;
      (this.fine ? REST : FALL).read(p, this.dead / 1.05);
    }
    if (act && a.mode !== 'dead' && a.mode !== 'sit') {
      const low = a.mode === 'ground' && (act.name.startsWith('slash') || act.name === 'dodge' || a.speed < (act.name === 'guard' ? 0.7 : 2.4));
      const turned = p[4];
      ((this.wield && OWN[this.wield]?.[act.name]) || (this.fine ? FINE : ACTS)[act.name]).read(p, act.t, low);
      // Two weapons in two hands do not share a hilt.
      if (this.wield && !JOINED.has(this.wield)) p[51] = 0;
      // Above the waist only: the trunk makes up for hips that face elsewhere.
      if (!low) p[7] -= turned * 0.8;
      if (a.mode === 'swim') p[12] -= this.prone * 0.7;
      if (low && !act.name.startsWith('slash') && act.name !== 'dodge' && this.manner === 'fell') p[1] += 0.02;
    }
    // Eyes on somebody: the head goes most of the way, and the shoulders a little.
    if (a.look) {
      this.regard[0] = damp(this.regard[0], clamp(a.look[0], -1.25, 1.25), 4.5, dt);
      this.regard[1] = damp(this.regard[1], clamp(a.look[1], -0.7, 0.5), 4.5, dt);
    } else this.regard[0] = this.regard[1] = 0;
    this.heed = this.fresh ? +!!a.look : damp(this.heed, +!!a.look, 3.5, dt);
    if (this.heed > 0.002) {
      const h = this.heed, [side, up] = this.regard;
      p[13] = lerp(p[13], side * 0.78, h);
      p[12] = lerp(p[12], p[12] * 0.4 + up, h);
      p[10] += side * 0.16 * h;
    }

    // Blend by letting the difference at the moment of change die away: feet and blades never trail their targets.
    if (this.fresh) this.off.fill(0);
    else if (Number.isNaN(this.off[0])) for (let i = 0; i < SIZE; i++) this.off[i] = this.o[i] - p[i];
    else if (this.fine && this.offT <= dt * 1.5 && this.offT > 0) for (let i = 0; i < SIZE; i++) {
      const by = clamp(p[i] - this.pp[i], -14 * dt, 14 * dt);
      this.vb[i] -= by / dt;
      this.off[i] += by;
    }
    if (this.fresh) this.vb.fill(0);
    this.offT += dt;
    const k = clamp(this.offT / this.offD);
    const w = 1 - k * k * k * (k * (6 * k - 15) + 10);
    // The speed it had dies away too, or every change would start with a jerk.
    const go = this.fine ? this.offD * k * (1 - k) ** 3 * (1 + 3 * k) : 0;
    const back = this.back;
    if (back && Number.isNaN(back.far[0])) {
      const far = [15, 21].map((i) => Math.hypot(this.off[i], this.off[i + 2])) as [number, number];
      // The foot further from its place goes first, while the other carries.
      back.far = far;
      back.first = far[1] > far[0] ? 1 : 0;
    }
    if (back && (k >= 1 || this.v > 0.6)) this.back = null;
    for (let i = 0; i < SIZE; i++) {
      const was = this.o[i];
      let v = this.vb[i] * go, left = w;
      // Whatever speed the trunk brings along may carry it home, but not past it and back again.
      if (this.fine && i < 15 && v * this.off[i] < 0) v = Math.sign(v) * Math.min(Math.abs(v), Math.abs(this.off[i]) * w * 0.9);
      if (back && i >= 15 && i < 27) {
        const f = i < 21 ? 0 : 1, s = strideOf(k, f === back.first);
        left = 1 - s;
        v = 0;
        // Picked up, carried across and set down.
        if (i === 16 || i === 22) v = Math.sin(Math.PI * s) * Math.min(0.085, back.far[f] * 0.24);
        else if (i === 18 || i === 24) v = Math.sin(Math.PI * Math.min(1, s * 1.3)) * Math.min(0.42, back.far[f] * 1.1);
      }
      this.o[i] = p[i] + this.off[i] * left + v;
      this.vo[i] = this.fresh ? 0 : clamp((this.o[i] - was) / dt, -14, 14);
      this.pp[i] = p[i];
    }
    if (go > 0 && a.mode === 'ground') for (const i of [16, 22]) this.o[i] = Math.max(this.o[i], Math.min(p[i], 0));
    // A foot in the air carries nothing.
    if (back) for (const i of [0, 1] as const) {
      const s = strideOf(k, i === back.first), up = back.far[i] > 0.06 && s > 0.02 && s < 0.98;
      if (up) this.bear[i] = 1 - Math.sin(Math.PI * s);
      if (up) this.down[i ? 'R' : 'L'] = false;
    }
    // Coming out of something else, the coming step only counts once the body has settled into walking.
    for (const i of [0, 1]) if (!Number.isNaN(this.touch[i * 2])) this.bear[i] *= 1 - w;

    this.sigh = a.mode === 'dead' ? 0 : 0.014 + 0.014 * Math.sin(t * (a.mode === 'sit' ? 1.15 : 1.3) - 0.4);
    this.proud = this.fresh ? +(a.mode !== 'dead') : damp(this.proud, a.mode === 'dead' ? 0 : act ? 0.4 : 1, 7, dt);
    this.solve(dt, a, armed);
    this.cloth(dt, a);
    this.fresh = false;
  }

  /** Standing, walking, running and cloud-stepping, in one gait that changes with speed. */
  private ground(p: Pose, dt: number, speed: number, armed: boolean) {
    const t = this.t;
    // Longer legs cover more ground with the same stride.
    const v = Math.max(speed, 0.001) / this.u;
    const beat = table(this.fine ? BEAT_ROBE : BEAT, v);
    const most = lerp(0.94, 1.12, smooth(2, 7, v));
    const hold = Math.min(table(this.fine ? HOLD_ROBE : HOLD, v), most / (v * beat));
    this.ph = (this.ph + (dt * smooth(0.05, 0.4, speed)) / beat) % 1;
    let go = smooth(0.1, 1.1, speed), body = go;
    if (this.fine) {
      const near = (h: Hang) => {
        if (this.fresh) h.set(go);
        const x = clamp(h.to(go, dt));
        return x < 0.004 ? 0 : x > 0.996 ? 1 : x;
      };
      [go, body] = [near(this.legsGo), near(this.bodyGo)];
    }
    // Set off from one foot, with the other already passing it.
    if (go === 0) this.ph = this.pose > 0 ? 0.15 : 0.65;
    const run = smooth(2.4, 5, speed);
    const dash = smooth(8.5, 11.5, speed);
    // Trailing arms come forward in their own time when a runner stops.
    if (this.fresh) this.armGo.set(run);
    const arm = this.fine ? clamp(this.armGo.to(run, dt)) : run;
    const grace = LIGHT_STEP.has(this.manner) ? 1 : 0;

    // Standing: weight on one leg, now and then shifted to the other.
    this.poseT -= dt;
    if (this.poseT < 0) {
      this.pose = this.pose > 0 ? -1 : 1;
      this.poseT = 5 + Math.random() * 6;
    }
    this.weight = damp(this.weight, armed ? 0 : this.pose, 2.6, dt);
    const w = this.weight;
    const br = Math.sin(t * (this.fine ? 1.3 : 1.75));
    const slow = Math.sin(t * 0.43) * Math.sin(t * 0.171 + 1);
    const gaze = smooth(0.25, 0.7, Math.abs(slow)) * Math.sign(slow) * 0.42;
    this.stand(p, w, br, gaze, armed);
    if (go > 0 || body > 0) {
      for (const [i, foot] of [[0, 'footL'], [1, 'footR']] as const) {
        const c = (this.ph + i * 0.5) % 1;
        const S = v * beat * hold;
        const front = S * lerp(0.5, 0.41, run) + (this.fine ? 0.026 * run : 0);
        let z: number, y = 0, pitch: number;
        const strike = lerp(-0.3, -0.06, run) - dash * 0.02, off = lerp(0.72, this.fine ? 0.85 : 0.95, run) + dash * (this.fine ? 0.05 : 0.15);
        if (c < hold) {
          const k = c / hold;
          z = front - S * k;
          pitch = strike * (1 - smooth(0, 0.16, k)) + off * Math.pow(smooth(0.5, 1.02, k), 1.4);
          this.down[i ? 'R' : 'L'] = true;
        } else {
          const k = (c - hold) / (1 - hold), carry = -v * beat * (1 - hold) * lerp(0.6, 0.28, run);
          const k2 = k * k, k3 = k2 * k;
          z = (2 * k3 - 3 * k2 + 1) * (front - S) + (k3 - 2 * k2 + k) * carry + (3 * k2 - 2 * k3) * front + (k3 - k2) * carry;
          y = Math.sin(Math.PI * Math.pow(k, lerp(0.8, 0.72, run))) * lerp(0.05, this.fine ? 0.17 : 0.36, run) * lerp(1, 1.12, dash) * smooth(0, 1.2, v);
          pitch = lerp(off * (1 + 0.25 * Math.sin(Math.min(1, k * 2.4) * Math.PI)), strike, smooth(0.12, 0.86, k));
          this.down[i ? 'R' : 'L'] = false;
          // The body starts to come down before the foot does, so landing is never a jolt.
          this.bear[i] = lerp(1, smooth(0.2, 1, k), go);
          this.touch[i * 2] = front - 0.045 * (1 - Math.cos(strike)) + ANKLE * Math.sin(strike);
          this.touch[i * 2 + 1] = -0.045 * Math.sin(strike) - ANKLE * (1 - Math.cos(strike));
          if (this.fine) {
            this.touch[i * 2] = lerp(p[PARTS[foot][0] + 2], this.touch[i * 2], go);
            this.touch[i * 2 + 1] *= go;
          }
        }
        // Rolls over the ball of the foot, or back on the heel.
        const pivot = pitch > 0 ? (this.fine ? TOE : BALL) : -0.045, low = this.fine && pitch > 0 ? SOLE : ANKLE;
        const dz = pivot * (1 - Math.cos(pitch)) + low * Math.sin(pitch);
        const dy = pivot * Math.sin(pitch) - low * (1 - Math.cos(pitch));
        // Left behind as the heel lifts, the toes straighten again in the air.
        p[49 + i] = Math.max(0, pitch) * (c < hold ? 1 : 1 - smooth(0, 0.45, (c - hold) / (1 - hold))) * go;
        const o = PARTS[foot][0];
        const to = [lerp(-0.012, -0.04, run) - 0.02 * grace, y + dy, z + dz, pitch, lerp(0.12, 0.03, run), lerp(0.06, 0.02, run)];
        for (let j = 0; j < 6; j++) p[o + j] = lerp(p[o + j], to[j], go);
      }
      const L = Math.cos(this.ph * TAU);
      const mid = Math.cos((this.ph - hold / 2) * 2 * TAU);
      const side = Math.cos((this.ph - hold / 2) * TAU);
      const set = (part: Part, ...n: number[]) => n.forEach((x, j) => (p[PARTS[part][0] + j] = lerp(p[PARTS[part][0] + j], x, part === 'hips' ? go : body)));
      // Over the standing leg a walker is at the highest, a runner at the lowest.
      const line = this.fine ? run : 0;
      const bob = lerp(0.018 * mid, -(0.036 + 0.02 * dash) * mid * (1 - 0.32 * line), run);
      set('hips', side * lerp(0.026, 0.012, run) * (1 + 0.4 * grace), lerp(-0.022, -0.05, run) - 0.03 * dash + bob, 0, 0.03 + 0.09 * run + 0.1 * dash + (0.09 + 0.08 * dash) * line, -L * lerp(0.1, 0.2 - 0.08 * line, run), side * lerp(0.05, 0.03, run) * (1 + 0.6 * grace));
      set('spine', 0.02 + 0.09 * run + 0.12 * dash - (0.06 + 0.07 * dash) * line, L * lerp(0.08, 0.16 - 0.03 * line, run), -side * lerp(0.03, 0.02 + 0.012 * line, run));
      set('chest', 0.01 + 0.06 * run + 0.06 * dash + (0.012 + 0.02 * line) * mid - (0.06 + 0.05 * dash) * line, L * lerp(0.12, 0.24 - (0.04 + 0.05 * dash) * line, run), -side * lerp(0.025, 0.012 + 0.02 * line, run));
      set('head', -0.03 - 0.16 * run - 0.24 * dash - (0.02 + 0.024 * line) * mid, -L * lerp(0.09, 0.19 - 0.02 * line, run), side * 0.028 * line);
      const trail = this.fine ? arm : Math.max(dash, this.manner === 'fell' ? run : 0);
      for (const [part, f] of [['handL', -L], ['handR', L]] as const) {
        const k = (f + 1) / 2;
        const walk = [0.045 + 0.01 * grace, -0.5 + 0.02 * k, 0.05 + f * lerp(0.1, 0.19, smooth(0.5, 2, speed)), 0, -0.12 - 0.1 * k, 0];
        const swing = [lerp(0.1, -0.05, k), lerp(-0.37, -0.2, k), lerp(-0.17, 0.3, k), 0.35, -0.2, 0];
        // Sculpted arms trail, swinging from the shoulder a little after the leg, the wrist last; a dash draws them out straight.
        const late = Math.cos(this.ph * TAU - 0.55) * (part === 'handL' ? -1 : 1), free = 1 - 0.5 * dash;
        const back = this.fine ? [0.15 + 0.035 * late * free, -0.375 + 0.045 * f * free + 0.012 * mid, -0.235 - 0.075 * dash + 0.135 * f * free, 0.15 + 0.2 * late * free, 0.05 - 0.22 * late * free, 0.08 * late] : [0.16, -0.35 + 0.02 * f, -0.33 + 0.05 * f, 0.3, 0.25, 0];
        const to = walk.map((x, j) => lerp(lerp(x, swing[j], arm), back[j], trail));
        const own = armed && this.wield && CARRY[this.wield];
        if (own) {
          const c = own(part === 'handR', f, run);
          set(part, ...(c ? c[0] : to));
          if (c) set(part === 'handR' ? 'blade' : 'bladeL', ...c[1]);
          set('both', 0, 0);
        } else if (part === 'handR' && armed) {
          // The blade rides low and behind.
          const c = [0.15, -0.44 + 0.02 * f, -0.06 + 0.07 * f - 0.16 * run, 0.3, 0, 0];
          if (this.fine) {
            c[0] = 0.2;
            c[1] += 0.03;
          }
          set(part, ...c);
          if (this.fine) set('blade', -0.62, -0.46 + 0.04 * f, -0.64, 1);
          else set('blade', -0.22, -0.4 + 0.06 * run, -0.88, 1);
        } else set(part, ...to);
      }
      // Loose at a walk, half closed at a run.
      for (const part of ['palmL', 'palmR'] as const) set(part, 0.45, 0.1, -0.05);
    } else this.down.L = this.down.R = true;

    // Weight: into the push when starting, back on the heels when stopping, inward on a turn.
    p[3] += this.push * 0.2;
    p[12] -= this.push * 0.12;
    const bank = clamp(this.spin * clamp(speed / 7) * 0.055, -0.3, 0.3);
    p[5] += -bank * 0.7;
    p[8] += -bank * 0.5;
    p[14] += bank * 0.7;
    p[13] += clamp(this.spin * 0.07, -0.35, 0.35);
    // Landing: the knees take it, the trunk follows.
    if (this.land < 0.5) {
      const k = this.landK * smooth(0, this.fine ? 0.11 : 0.07, this.land) * (1 - smooth(0.09, 0.46, this.land));
      p[1] -= 0.27 * k;
      p[3] += 0.16 * k;
      p[6] += 0.2 * k;
      p[12] -= 0.16 * k;
      p[27] += 0.14 * k;
      p[33] += 0.14 * k;
    }
  }

  private stand(p: Pose, w: number, br: number, gaze: number, armed: boolean) {
    const t = this.t;
    const m = this.manner;
    put(p, 'palmL', 0.5, 0.1, -0.12);
    put(p, 'palmR', 0.5, 0.1, -0.12);
    const own = armed && this.wield && STANCE[this.wield];
    if (own) return own(p, t, br);
    if (armed) {
      // On guard: side on, knees soft, the off hand holding a sword seal.
      const b = Math.sin(t * 2.3) * 0.008;
      put(p, 'hips', 0, -0.085 + b, 0, 0.03, -0.55, 0);
      put(p, 'spine', 0.03, 0.1, 0);
      put(p, 'chest', 0.02 + br * 0.012, 0.08, 0);
      put(p, 'head', -0.04, 0.34, 0);
      put(p, 'footL', 0.02, 0, 0.19, 0, 0.05, 0.12);
      put(p, 'footR', 0.05, 0, -0.2, 0, this.fine ? 0.42 : 0.75, this.fine ? 0.1 : 0.25);
      if (m === 'bold') {
        put(p, 'handR', 0.2, -0.3, 0.04 + b, 0.5, 0, 0);
        put(p, 'blade', -0.2, -0.42, 0.88, 1);
        put(p, 'handL', 0.02, -0.2, 0.34, 0.4, -1, 0);
        put(p, 'palmL', 0.95, 0, 0);
      } else if (m === 'calm') {
        put(p, 'handR', 0.03, -0.26 + b, 0.28, 0.4, 0, 0);
        put(p, 'blade', 0.16, 0.72, 0.68, 1);
        put(p, 'handL', 0.1, -0.36, -0.2, 0.4, 0.2, 0);
      } else {
        put(p, 'handR', 0.1, -0.34 + b, 0.2, 0.4, 0, 0);
        put(p, 'blade', 0.12, 0.16, 0.98, 1);
        put(p, 'handL', -0.06, -0.14, 0.3, 0.4, -1.15, 0);
        put(p, 'palmL', 0.95, 0, 0);
      }
      return;
    }
    const L = smooth(-0.6, 0.6, w), R = 1 - L;
    const shift = 1 - Math.abs(w);
    put(p, 'hips', w * 0.032, -0.012 - 0.012 * shift, 0, 0, w * 0.06, w * 0.05);
    put(p, 'spine', 0.005, -w * 0.03, -w * 0.05);
    put(p, 'chest', -0.02 - br * 0.018, -w * 0.03, -w * 0.018);
    put(p, 'head', 0.02 + br * 0.008, gaze + w * 0.02, w * 0.025);
    // The free foot rests a little ahead and turned out; it is lifted across, not dragged.
    const near = LIGHT_STEP.has(m) ? -0.012 : 0.012, ahead = LIGHT_STEP.has(m) ? 0.055 : 0.085;
    put(p, 'footL', near, 0.05 * shift * shift * (this.pose < 0 ? 1 : 0), ahead * R - 0.015 * L, 0, 0.18 + 0.2 * R, 0.1 + 0.1 * R);
    put(p, 'footR', near, 0.05 * shift * shift * (this.pose > 0 ? 1 : 0), ahead * L - 0.015 * R, 0, 0.18 + 0.2 * L, 0.1 + 0.1 * L);
    const b = br * 0.006;
    if (this.fine) return this.poise(p, w, b, gaze);
    put(p, 'handL', 0.045, -0.505 + b, 0.035, 0, -0.14, 0);
    put(p, 'handR', 0.045, -0.505 + b, 0.035, 0, -0.14, 0);
    if (m === 'scholar') {
      // One hand behind the back, the other folded before the waist.
      put(p, 'handL', -0.13, -0.335 + b, -0.2, 0.55, 0.5, 0);
      put(p, 'handR', -0.1, -0.33 + b, 0.2, 0.2, -0.45, 0);
      p[9] -= 0.02;
    } else if (m === 'calm') {
      put(p, 'handL', -0.12, -0.35 + b, -0.2, 0.55, 0.5, 0);
      put(p, 'handR', -0.1, -0.36 + b, -0.21, 0.55, 0.5, 0);
      p[9] -= 0.03;
    } else if (m === 'bold') {
      put(p, 'handR', 0.1, -0.47 + b, 0.06, 0.4, -0.2, 0);
      put(p, 'handL', 0.12, -0.31 + b, 0.05, 1.3, -0.5, 0);
    } else if (m === 'fell') {
      put(p, 'handL', 0.15, -0.43 + b * 2, 0.13, 0.7, -0.5, 0);
      put(p, 'handR', 0.17, -0.41 - b * 2, 0.15, 0.7, -0.5, 0);
      p[6] += 0.05;
      p[9] += 0.07;
      p[12] += 0.02;
    } else if (m === 'grace') {
      put(p, 'handL', -0.13, -0.355 + b, 0.18, 0.15, -0.4, 0);
      put(p, 'handR', -0.13, -0.335 + b, 0.2, 0.15, -0.4, 0);
      p[14] += w * 0.03;
    }
  }

  /** Sculpted people at rest: tall and calm, each in their own way. */
  private poise(p: Pose, w: number, b: number, gaze: number) {
    const m = this.manner;
    p[6] = -0.005;
    p[9] -= 0.025;
    p[12] = 0.045;
    put(p, 'palmL', 0.42, 0.1, -0.06);
    put(p, 'palmR', 0.42, 0.1, -0.06);
    // One hand rests behind the back.
    put(p, 'handL', -0.11, -0.38 + b, -0.17, 0.8, 0.5, 0);
    if (m === 'scholar') {
      // Serene: the other lightly closed before the waist.
      p[13] -= gaze * 0.45;
      put(p, 'handR', -0.1, -0.33 + b, 0.2, 0.1, -0.3, 0);
      put(p, 'palmR', 0.3, 0, 0);
    } else if (m === 'calm') {
      // Alert: both behind the back, the eyes on everything.
      p[13] += gaze * 0.15;
      put(p, 'handL', -0.13, -0.335 + b, -0.2, 0.45, 0.5, 0);
      put(p, 'handR', -0.12, -0.36 + b, -0.21, 0.45, 0.5, 0);
    } else if (m === 'bold') {
      // Cold: half turned away, looking back over the shoulder.
      p[4] += 0.26;
      p[7] += 0.07;
      p[13] += -0.3 - gaze * 0.5;
      put(p, 'handR', 0.04, -0.505 + b, 0.03, 0, -0.1, 0);
      put(p, 'palmR', 0.3, 0.1, -0.05);
    } else if (m === 'grace') {
      // Gentle: hands laid one over the other before the sash, the head a little to one side.
      put(p, 'handL', -0.1, -0.325 + b, 0.19, 0.12, -0.35, 0);
      put(p, 'handR', -0.105, -0.305 + b, 0.215, 0.12, -0.35, 0);
      put(p, 'palmL', 0.5, 0.35, 0);
      put(p, 'palmR', 0.55, 0.35, 0);
      p[12] += 0.03;
      p[13] -= gaze * 0.3;
      p[14] += 0.05 + w * 0.025;
    } else if (m === 'cool') {
      // Aloof: one hand behind the back, the other long at the side; the chin a little up.
      p[4] -= 0.12;
      p[13] += 0.14 - gaze * 0.3;
      p[12] -= 0.05;
      put(p, 'handR', 0.05, -0.48 + b, 0.05, 0.05, -0.12, 0);
      put(p, 'palmR', 0.6, 0.2, -0.1);
    } else if (m === 'lithe') {
      // Ready for anything: a hand on the hip, the weight well over one leg.
      p[0] += w * 0.012;
      p[5] += w * 0.025;
      p[14] -= w * 0.03;
      put(p, 'handL', 0.045, -0.275 + b, 0.035, 1.25, -0.55, 0);
      put(p, 'palmL', 0.55, 0.5, 0.25);
      put(p, 'handR', 0.055, -0.48 + b, 0.055, 0.1, -0.14, 0);
      put(p, 'palmR', 0.5, 0.15, -0.08);
    } else if (m === 'free') {
      // At home anywhere: loose shoulders, a thumb in the belt.
      p[14] -= 0.05;
      put(p, 'handL', 0.01, -0.33 + b, 0.15, 0.85, -0.35, 0);
      put(p, 'palmL', 0.35, 0.2, 0);
      put(p, 'handR', 0.07, -0.495 + b, 0.05, 0.2, -0.16, 0);
      put(p, 'palmR', 0.55, 0.15, -0.08);
    } else if (m === 'wild') {
      // On edge: turned aside, the head low, one hand never quite still.
      p[4] -= 0.22;
      p[13] += 0.2 - gaze * 0.6;
      p[12] += 0.07;
      p[14] += 0.05;
      put(p, 'handL', 0.075, -0.3 + b, 0.05, 1.2, -0.5, 0);
      put(p, 'palmL', 0.3, 0.3, 0.1);
      put(p, 'handR', 0.09, -0.48 + b * 2, 0.07, 0.35, -0.2, 0);
      put(p, 'palmR', 0.45, 0.1, 0.05);
    } else {
      // Languid: the head to one side, one hand idly raised.
      p[8] += 0.025;
      p[13] -= 0.08;
      p[14] += 0.13;
      put(p, 'handL', 0.05, -0.5 + b, 0.02, 0, -0.1, 0);
      put(p, 'palmL', 0.5, 0.15, -0.08);
      put(p, 'handR', -0.03, -0.27 + b * 2, 0.26, 0.15, -0.5, 0);
      put(p, 'palmR', 0.55, -0.5, 0.05);
    }
  }

  private air(p: Pose, armed: boolean, whirl: number) {
    // Rising: one knee drawn up, the other leg long. Falling: both reach for the ground and the arms float.
    const up = smooth(-7, 5, this.vy);
    const f = 1 - up;
    put(p, 'hips', 0, 0, 0, 0.1 * up + 0.02, 0.1 * up, 0);
    put(p, 'spine', 0.06 * up, -0.05 * up, 0);
    put(p, 'chest', -0.06 + 0.1 * f, -0.05 * up, 0);
    put(p, 'head', -0.08 * up + 0.12 * f, 0, 0);
    put(p, 'footL', -0.02, lerp(0.14, 0.42, up), lerp(0.13, 0.1, up), lerp(0.25, 0.75, up), 0.04, 0.06);
    put(p, 'footR', -0.02, lerp(0.05, 0.1, up), lerp(-0.1, -0.3, up), lerp(0.45, 1.05, up), 0.06, 0.06);
    // Falling, the arms are borne up by the air one a little after the other, and the legs feel for the ground.
    for (const [part, late] of [['handL', 0], ['handR', 1.1]] as const) {
      const s = Math.sin(this.t * 5.2 - late) * lerp(0.035, 0.012, up);
      put(p, part, lerp(0.4, 0.2, up) + s * 0.4, lerp(0.07, -0.38, up) + s, lerp(0.04, -0.2, up) + s * 0.5, 0.4, 0.2, 0);
    }
    for (const part of ['palmL', 'palmR'] as const) put(p, part, lerp(0.75, 0.4, up), 0.3, 0);
    if (armed) put(p, 'blade', this.fine ? lerp(-0.45, -0.7, up) : -0.45, lerp(0.3, -0.25, up), lerp(0.4, this.fine ? -0.6 : -0.85, up), 1);
    const tread = Math.sin(this.t * 6.5) * 0.045 * f;
    p[17] += tread;
    p[23] -= tread;
    if (whirl >= 1) return;
    // A second leap goes once round: long and straight, one knee up, one arm to the sky and the other to the earth.
    const w = Math.pow(Math.sin(Math.PI * clamp(whirl)), 0.6), q = this.spun;
    q.set(p);
    put(q, 'hips', 0, 0.05, 0, -0.08, 0, 0.1);
    put(q, 'spine', -0.06, 0.08, -0.05);
    put(q, 'chest', -0.12, 0.14, -0.06);
    put(q, 'head', -0.06, 0.3, 0.05);
    put(q, 'footL', 0.02, 0.46, 0.12, 0.85, 0.1, 0.35);
    put(q, 'footR', -0.02, 0.02, -0.08, 1.15, 0.05, 0);
    put(q, 'handL', 0.3, 0.36, 0.1, 0.3, 0.1, 0);
    put(q, 'handR', 0.46, -0.14, -0.08, 0.3, 0.1, 0);
    put(q, 'palmL', 0.95, 0.4, 0.1);
    if (armed) put(q, 'blade', -0.94, -0.1, -0.3, 1);
    for (let i = 0; i < SIZE; i++) p[i] = lerp(p[i], q[i], w);
  }

  private glide(p: Pose, armed: boolean) {
    const s = Math.sin(this.t * 2.1), c = Math.sin(this.t * 2.1 - 1);
    put(p, 'hips', 0, 0.015 * s, 0, 0.62, 0, 0);
    put(p, 'spine', 0.02 + 0.02 * s, 0, 0);
    put(p, 'chest', -0.12, 0, 0);
    put(p, 'head', -0.5, 0, 0);
    put(p, 'footL', -0.03, 0.2 + 0.02 * c, -0.42, 1.25, 0.02, 0.05);
    put(p, 'footR', -0.03, 0.36 - 0.02 * c, -0.46, 1.45, 0.02, 0.05);
    put(p, 'handL', 0.47, 0.06 + 0.04 * s, 0.03, 0.2, 0.1, 0);
    put(p, 'handR', 0.47, 0.06 + 0.04 * s, 0.03, 0.2, 0.1, 0);
    for (const part of ['palmL', 'palmR'] as const) put(p, part, 0.8, 1.1, 0.1);
    if (armed) put(p, 'blade', -0.5, 0.05, -0.85, 1);
    p[5] = clamp(-this.spin * 0.12, -0.4, 0.4);
  }

  /**
   * In the water. Upright it is trod: the hands scull, the legs go round. Lying forward, a breaststroke;
   * and driven by qi the body goes like a fish's, one hand cutting the water ahead.
   */
  private swim(p: Pose, dt: number, a: AnimIn, armed: boolean, acting: boolean) {
    const t = this.t, q = a.swim ?? { lie: 0, ph: 0, quick: 0 };
    this.rise = this.fresh ? 0 : damp(this.rise, acting ? 1 : 0, 9, dt);
    const lie = (this.prone = clamp(q.lie) * (1 - 0.62 * this.rise)), quick = clamp(q.quick);
    const w = t * 3.3, c = t * 2.5;
    // Rising, the arms press down; sinking, they float up.
    const vy = clamp(this.vy / 3.5, -1, 1);
    put(p, 'hips', 0, 0.012 * Math.sin(t * 1.6), 0, 0.15, 0.06 * Math.sin(t * 0.8), 0.025 * Math.sin(t * 1.1));
    put(p, 'spine', 0.01, 0, 0);
    put(p, 'chest', -0.05 - 0.02 * Math.sin(t * 1.6), 0, 0);
    put(p, 'head', -0.1, 0.12 * Math.sin(t * 0.43), 0);
    for (const i of [0, 1] as const) {
      const x = w + i * Math.PI, y = c + i * 0.5;
      put(p, i ? 'footR' : 'footL', 0.08 + 0.05 * Math.cos(x), 0.12 + 0.08 * Math.sin(x), -0.05 + 0.17 * Math.cos(x), 0.7 + 0.35 * Math.sin(x), 0.1, 0.35);
      put(p, i ? 'handR' : 'handL', 0.33 + 0.08 * Math.cos(y), -0.17 + 0.03 * Math.sin(y * 2) - 0.17 * vy, 0.2 + 0.07 * Math.sin(y), 0.5, 0, 0);
      put(p, i ? 'palmR' : 'palmL', 0.9, 0.9 + 0.35 * Math.sin(y), 0.1);
    }
    if (armed) put(p, 'blade', -0.62, -0.3, -0.72, 1);
    if (lie > 0.002) {
      const s = this.stroke;
      s.set(p);
      if (quick < 0.998) BREAST.read(s, q.ph);
      if (quick > 0.002) {
        // One wave runs down the body, from the chest to the toes.
        const at = (late: number) => Math.sin(q.ph * TAU - late), roll = Math.sin(t * 1.3);
        const f = this.fish;
        f.set(s);
        put(f, 'hips', 0, 0.045 * at(0.9), 0, 1.44 + 0.13 * at(0.2), 0, 0.08 * roll);
        put(f, 'spine', -0.05 + 0.09 * at(-0.5), 0, 0.03 * roll);
        put(f, 'chest', -0.12 + 0.11 * at(-1.1), 0, 0);
        put(f, 'head', -0.5 - 0.1 * at(-0.8), 0, -0.08 * roll);
        put(f, 'footL', -0.05, 0.76 + 0.17 * at(1.9), -0.82 - 0.02 * at(1.9), 2.78 + 0.45 * at(2.6), 0, 0.03);
        put(f, 'footR', -0.05, 0.76 + 0.17 * at(2.1), -0.82 - 0.02 * at(2.1), 2.78 + 0.45 * at(2.8), 0, 0.03);
        // The free hand leads, two fingers out; a sword stays back along the thigh.
        const [ahead, back] = armed ? (['L', 'R'] as const) : (['R', 'L'] as const);
        put(f, `hand${ahead}`, -0.1, 0.5, 0.05 + 0.05 * at(-1.7), 0.1, 0, 0);
        put(f, `palm${ahead}`, 0.95, 0.4, 0);
        put(f, `hand${back}`, 0.09, -0.49, -0.05 + 0.04 * at(0.4), 0.2, 0, 0);
        put(f, `palm${back}`, 0.7, 0.2, 0);
        for (let i = 0; i < SIZE; i++) s[i] += (f[i] - s[i]) * quick;
      }
      if (armed) put(s, 'blade', -0.3, 0.12, -0.95, 1);
      for (let i = 0; i < SIZE; i++) p[i] += (s[i] - p[i]) * lie;
    }
  }
  private fish: Pose = new Float32Array(SIZE);
  private spun: Pose = new Float32Array(SIZE);

  /** Standing on the sword: side on, one foot before the other, riding it with the knees. */
  private fly(p: Pose, speed: number) {
    const t = this.t;
    const k = clamp(speed / 30);
    const s = Math.sin(t * 1.7), s2 = Math.sin(t * 2.9 + 1);
    const bank = clamp(this.spin * 0.13, -0.36, 0.36);
    const own = this.wield && RIDE[this.wield];
    if (own) {
      [this.bear[0], this.bear[1]] = own(p, t, k, bank, this.spin);
      return;
    }
    put(p, 'hips', 0.012 * s2, -0.05 - 0.05 * k + 0.012 * s, 0, 0.06 + 0.2 * k, -0.62, -bank * 0.6);
    put(p, 'spine', 0.03, 0.2, -bank * 0.3 + 0.015 * s2);
    put(p, 'chest', -0.03, 0.2, -0.01 * s2);
    put(p, 'head', -0.06 - 0.16 * k, 0.24 + clamp(this.spin * 0.1, -0.3, 0.3), bank * 0.5);
    put(p, 'footL', -0.085, 0, 0.24, 0, 0.25, 0.12);
    put(p, 'footR', -0.085, 0, -0.2, 0, 0.95, 0.3);
    // One hand behind the back, the other forming a sword seal at the chest; at speed it streams behind.
    put(p, 'handL', lerp(-0.12, 0.15, smooth(0.35, 0.8, k)), -0.33, -0.21 - 0.09 * smooth(0.35, 0.8, k), 0.5, 0.35, 0);
    put(p, 'handR', -0.09, -0.13 + 0.01 * s, 0.27, 0.35, -1.25, 0);
    put(p, 'palmL', 0.4, 0, -0.1);
    put(p, 'palmR', 0.95, 0, 0);
  }

  /** The lotus seat, hands joined below the navel. */
  private sit(p: Pose) {
    const b = Math.sin(this.t * 1.15);
    put(p, 'hips', 0, -0.815, -0.06, -0.02, 0, 0);
    put(p, 'spine', 0.02 - b * 0.008, 0, 0);
    put(p, 'chest', -0.03 - b * 0.022, 0, 0);
    put(p, 'head', 0.1 + b * 0.012, 0, 0);
    if (this.fine) {
      put(p, 'chest', -0.05 - b * 0.02, 0, 0);
      put(p, 'head', 0.09 + b * 0.01, 0, 0);
      put(p, 'footL', -0.17, 0.06, 0.16, 0.3, -1.1, 3.2);
      put(p, 'footR', -0.13, 0.105, 0.2, 0.3, -1.1, 3.2);
    } else {
      put(p, 'footL', -0.17, 0.0, 0.16, 0.5, -1.1, 3.2);
      put(p, 'footR', -0.13, 0.045, 0.2, 0.5, -1.1, 3.2);
    }
    put(p, 'handL', -0.12, -0.385 + b * 0.004, 0.19, 0.55, -0.35, 0);
    put(p, 'handR', -0.12, -0.375 + b * 0.004, 0.205, 0.55, -0.35, 0);
    // Palms up, one hand resting in the other.
    put(p, 'palmL', 0.7, -1.3, -0.1);
    put(p, 'palmR', 0.7, -1.3, -0.1);
    // Or a hand laid on either knee.
    if (this.fine && this.manner !== 'scholar') for (const [hand, palm] of [['handL', 'palmL'], ['handR', 'palmR']] as const) {
      put(p, hand, 0.13, -0.325 + b * 0.003, 0.27, 0.1, -0.95, 0);
      put(p, palm, 0.72, 0, 0);
    }
  }

  /** On a stool or a bench `high` metres up: feet on the ground ahead, hands on the thighs. */
  private bench(p: Pose, high: number) {
    const b = Math.sin(this.t * 1.2), slow = Math.sin(this.t * 0.37) * Math.sin(this.t * 0.151 + 2);
    put(p, 'hips', 0, (high + 0.085 - this.rest.hips.y) / this.u, -0.02, -0.04, 0, 0);
    put(p, 'spine', 0.05, 0.02 * slow, 0);
    put(p, 'chest', 0.01 - b * 0.018, 0.04 * slow, 0);
    put(p, 'head', 0.05 + b * 0.008, 0.3 * slow, 0);
    put(p, 'footL', 0.02, 0, 0.4, 0, 0.16, 0.24);
    put(p, 'footR', 0.03, 0, 0.33, 0, 0.22, 0.28);
    put(p, 'handL', -0.01, -0.35 + b * 0.003, 0.25, 0.25, -0.5, 0);
    put(p, 'handR', -0.02, -0.35 + b * 0.003, 0.23, 0.25, -0.5, 0);
    put(p, 'palmL', 0.6, 0.25, 0);
    put(p, 'palmR', 0.6, 0.25, 0);
  }

  /** Astride a beast: knees to its sides, hands on the scruff of its neck, and lower over it the faster it goes. */
  private ride(p: Pose, speed: number) {
    const b = Math.sin(this.t * 1.2), k = smooth(4, 19, speed), slow = Math.sin(this.t * 0.41) * (1 - k);
    put(p, 'hips', 0, 0, 0, 0.04 + 0.2 * k, 0, 0);
    put(p, 'spine', 0.03 + 0.12 * k, 0.03 * slow, 0);
    put(p, 'chest', -0.04 - b * 0.016 + 0.05 * k, 0.05 * slow, 0);
    put(p, 'head', 0.03 - 0.3 * k + b * 0.008, 0.22 * slow - clamp(this.spin * 0.08, -0.25, 0.25), 0);
    put(p, 'footL', 0.17, 0.33, 0.1 - 0.12 * k, 0.12 + 0.2 * k, 0.3, 0.95);
    put(p, 'footR', 0.17, 0.33, 0.1 - 0.12 * k, 0.12 + 0.2 * k, 0.3, 0.95);
    put(p, 'handL', -0.1, -0.38 + 0.06 * k, 0.33 + 0.08 * k, 0.2, -0.45, 0);
    put(p, 'handR', -0.1, -0.4 + 0.06 * k, 0.31 + 0.08 * k, 0.2, -0.45, 0);
    put(p, 'palmL', 0.35, 0.3, 0);
    put(p, 'palmR', 0.35, 0.3, 0);
  }

  /** Puts the pose on the bones: trunk by angle, limbs by where their ends must be. */
  private solve(dt: number, a: AnimIn, armed: boolean) {
    const o = this.o, B = this.rig.bones, u = this.u;
    const G = this.rig.group;
    const walk = a.mode === 'ground';
    // Ground under each foot, seen from the person.
    if (walk && a.ground) {
      const c = Math.cos(G.rotation.y), n = Math.sin(G.rotation.y);
      for (const i of [0, 1]) {
        const at = i ? 21 : 15, x = (i ? -1 : 1) * (this.rest.thighL.x + o[at]), z = o[at + 2];
        const h = clamp(a.ground(G.position.x + x * c + z * n, G.position.z - x * n + z * c) - G.position.y, -0.32, 0.32);
        this.step[i] = this.fresh ? h : damp(this.step[i], h, 22, dt);
      }
    } else for (const i of [0, 1]) this.step[i] = damp(this.step[i], 0, 10, dt);

    const hip = this.rest.hips;
    turn(qh, o[3], o[4], o[5]);
    H.set(hip.x + o[0], hip.y + o[1] * u, hip.z + o[2] * u);
    const reach = (this.legs[0] + this.legs[1]) * 0.997;
    // Sink until every foot that carries weight reaches the ground.
    let dip = 0;
    if (walk || a.mode === 'fly')
      for (const i of [0, 1]) {
        if (!this.bear[i]) continue;
        const s = i ? -1 : 1, at = i ? 21 : 15;
        v1.copy(i ? this.rest.thighR : this.rest.thighL).applyQuaternion(qh).add(H);
        const ahead = this.touch[i * 2], soon = !Number.isNaN(ahead);
        const x = s * (this.rest.thighL.x + o[at]) - v1.x, z = (soon ? ahead : o[at + 2]) * u - v1.z;
        const y = this.ankle() + (soon ? this.touch[i * 2 + 1] : o[at + 1]) * u + this.step[i];
        dip = Math.max(dip, this.bear[i] * (v1.y - (y + Math.sqrt(Math.max(0.05, reach * reach - x * x - z * z)))));
      }
    this.dip = this.fresh || dip > this.dip ? dip : damp(this.dip, dip, 16, dt);
    H.y -= Math.min(this.dip, 0.42);
    B.hips.position.copy(H);
    B.hips.quaternion.copy(qh);
    turn(B.spine.quaternion, o[6], o[7], o[8]);
    turn(B.chest.quaternion, o[9], o[10], o[11]);
    turn(B.head.quaternion, o[12], o[13], o[14]);
    if (B.neck) {
      B.neck.quaternion.slerpQuaternions(still, B.head.quaternion, 0.42);
      B.head.quaternion.premultiply(q1.copy(B.neck.quaternion).invert());
    }
    qc.copy(qh).multiply(B.spine.quaternion).multiply(B.chest.quaternion);
    this.lean = o[3] + o[6] + o[9] + o[12];

    q1.copy(qh).invert();
    for (const i of [0, 1]) {
      const s = i ? -1 : 1, S = i ? 'R' : 'L', at = i ? 21 : 15;
      const root = this.rest['thigh' + S];
      T.set(s * (this.rest.thighL.x + o[at]), this.ankle() + o[at + 1] * u + this.step[i], o[at + 2] * u).sub(H).applyQuaternion(q1).sub(root);
      pole.set(s * (o[at + 5] + Math.sin(o[at + 4]) * 0.5), 0.12, 1);
      this.limb(B['thigh' + S], B['shin' + S], this.legs, reach, 1);
      // The sole keeps its own angle to the world, whatever the leg does.
      q2.copy(qh).multiply(B['thigh' + S].quaternion).multiply(B['shin' + S].quaternion).invert();
      B['foot' + S].quaternion.copy(q2).multiply(turn(q3, o[at + 3], s * o[at + 4], 0));
      if (this.fine) {
        B['knee' + S].quaternion.slerpQuaternions(still, B['shin' + S].quaternion, 0.5);
        turn(B['toe' + S].quaternion, -clamp(o[49 + i], -0.1, 1.1), 0, 0);
      }
    }
    if (B.sheath) this.shoulder(dt, a.mode);
    if (this.fine) return this.reach(dt, armed);
    const far = (this.arms[0] + this.arms[1]) * 0.995;
    for (const i of [0, 1]) {
      const s = i ? -1 : 1, S = i ? 'R' : 'L', at = i ? 33 : 27;
      T.set(s * o[at], o[at + 1], o[at + 2]);
      pole.set(s * (0.3 + o[at + 3]), -0.45, -1);
      this.limb(B['uArm' + S], B['fArm' + S], this.arms, far, -1);
      const hand = B['hand' + S];
      turn(hand.quaternion, o[at + 4], 0, s * o[at + 5]);
      const way = i ? 39 : 53, firm = armed ? clamp(o[way + 3]) : 0;
      if (firm > 0) {
        // Aim the blade, but bend the wrist no further than a wrist bends.
        q2.copy(qc).multiply(B['uArm' + S].quaternion).multiply(B['fArm' + S].quaternion).invert();
        az.set(o[way], o[way + 1], o[way + 2]).normalize().applyQuaternion(q2);
        const e = Math.asin(clamp(az.y, -1, 1)), lim = 1.12;
        if (Math.abs(e) > lim) {
          const flat = Math.hypot(az.x, az.z) || 1e-4, c = Math.cos(lim) / flat;
          az.set(flat < 2e-4 ? 0 : az.x * c, Math.sin(lim) * Math.sign(e), flat < 2e-4 ? Math.cos(lim) : az.z * c);
        }
        ay.set(0, 1, 0);
        square(ay, az);
        ax.crossVectors(ay, az);
        q3.setFromRotationMatrix(m4.makeBasis(ax, ay, az));
        hand.quaternion.slerp(q3, firm);
      }
    }
  }

  /** The scabbard rides on the back; for somebody sitting or lying down it rises off it and turns, to stay clear of the ground and the robe. */
  private shoulder(dt: number, mode: AnimIn['mode']) {
    const B = this.rig.bones, b = B.sheath, rest = this.rest.sheath;
    const sit = mode === 'sit', lies = mode === 'dead' && this.dead > 0.3;
    const e = this.fresh ? 99 : dt;
    this.sling = damp(this.sling, sit ? 1 : 0, 4.2, e);
    // Where the hilt is, seen from the person.
    v1.copy(this.rest.chest).applyQuaternion(B.spine.quaternion).add(this.rest.spine).applyQuaternion(qh).add(H);
    v2.copy(rest).applyQuaternion(qc).add(v1);
    const hover = this.sling * (0.2 + 0.012 * Math.sin(this.t * 1.15));
    v3.set(0, hover, -0.075 * this.sling);
    const clear = lies ? 0.03 : lerp(0.02, 0.15, this.sling);
    if (lies) v3.y += Math.max(0, 0.03 - v2.y);
    // The way it points, and how much less steeply it must to end above the ground.
    u1.copy(SHEATHED).applyQuaternion(qc);
    const least = Math.asin(clamp((clear - v2.y - v3.y) / SCABBARD, -1, 1)), now = Math.asin(clamp(u1.y, -1, 1));
    this.slant = damp(this.slant, sit || lies ? Math.max(0, least - now) : 0, lies ? 16 : 5, e);
    b.position.copy(rest);
    b.quaternion.identity();
    if (this.slant < 1e-3 && this.sling < 1e-3 && !lies) return;
    u2.set(u1.z, 0, -u1.x);
    if (u2.lengthSq() < 1e-6) u2.set(0, 0, 1);
    u2.normalize();
    g1.setFromAxisAngle(u2, -this.slant);
    g2.copy(qc).invert();
    b.quaternion.copy(g2).multiply(g1).multiply(qc);
    b.position.add(v3.applyQuaternion(g2));
  }

  /** The arms of a sculpted person: collarbone, elbow, wrist and fingers, each doing its share. */
  private reach(dt: number, armed: boolean) {
    const o = this.o, B = this.rig.bones;
    const both = armed ? clamp(o[51]) : 0;
    const long = this.arms[0] + this.arms[1];
    const quick = this.fresh ? 1 : 1 - Math.exp(-30 * dt);
    // The right hand first: the left may have to follow it.
    for (const i of [1, 0]) {
      const s = i ? -1 : 1, S = i ? 'R' : 'L', at = i ? 33 : 27, palm = i ? 46 : 43;
      const clav = B['clav' + S], uArm = B['uArm' + S], fArm = B['fArm' + S], hand = B['hand' + S];
      const root = this.rest['clav' + S], tip = this.rest['uArm' + S];
      reachV.set(s * o[at], o[at + 1], o[at + 2]);
      reachV.x += s * 0.26 * (1 - smooth(0.12, 0.29, reachV.length()));
      const join = i ? 0 : both;
      for (let pass = join > 0.001 ? 2 : 1; pass > 0; pass--) {
        if (join > 0.001) {
          // Wrapped round the hilt below the other fist, the forearm coming straight in from the elbow.
          v3.copy(root).add(tip);
          u1.copy(v3).addScaledVector(this.elbow[0], 0.2).sub(hilt);
          square(u1, aim) || u1.set(0, 1, 0);
          g2.setFromRotationMatrix(m4.makeBasis(u1, aim, u2.crossVectors(u1, aim))).multiply(UNHILT);
          u1.set(-FIST.x, FIST.y, FIST.z).applyQuaternion(g2);
          u1.subVectors(hilt, u1).sub(v3);
          reachV.set(s * o[at], o[at + 1], o[at + 2]);
          reachV.x += s * 0.26 * (1 - smooth(0.12, 0.29, reachV.length()));
          reachV.lerp(u1, join);
        }
        // The shoulder goes a little of the way: up with a raised arm, ahead with a reaching one.
        const d = Math.max(reachV.length(), 0.05), r = d / long;
        const out = (s * reachV.x) / d, up = reachV.y / d, on = reachV.z / d;
        const lift = 0.5 * smooth(-0.75, 1, up) * smooth(0.2, 0.75, r) + this.sigh - 0.05 * this.proud;
        const fore1 = (on * 0.3 - Math.min(0, out) * 0.12) * smooth(0.25, 1, r) - 0.09 * this.proud;
        turn(clav.quaternion, 0, -s * fore1, s * lift);
        u1.copy(tip).applyQuaternion(clav.quaternion).sub(tip);
        T.copy(reachV).sub(u1).applyQuaternion(g1.copy(clav.quaternion).invert());
        T.setLength(soft(T.length(), long * 0.93, long * 0.995));
        // Which way the elbow hangs.
        u2.copy(reachV).multiplyScalar(1 / d);
        pole.set(0, 0, 0);
        for (const [to, e] of ELBOWS) {
          const w = Math.exp(5 * (s * u2.x * to.x + u2.y * to.y + u2.z * to.z - 1));
          pole.x += w * s * e.x;
          pole.y += w * e.y;
          pole.z += w * e.z;
        }
        square(pole, u2);
        pole.x += s * o[at + 3] * 0.45;
        square(pole, u2);
        u3.copy(pole);
        // What the hand holds, and which way that has to point. A left hand on the other's hilt only follows.
        const way = i ? 39 : 53, firm = armed ? clamp(o[way + 3]) * (1 - join) : 0, line = i ? aim : aimL;
        let yaw = 0, held = 0, swung = 0;
        if (firm > 0) line.set(o[way], o[way + 1], o[way + 2]).normalize().applyQuaternion(g2.copy(qc).invert());
        // A forearm turns about a quarter each way; for more, the whole arm turns over from the shoulder.
        for (let k = firm > 0 ? 3 : 1; k > 0; k--) {
          if (k === 1) {
            // Never round in one go.
            const E = this.elbow[i];
            if (this.fresh || E.lengthSq() < 0.5) E.copy(u3);
            else {
              square(E, u2) || E.copy(u3);
              const a = Math.atan2(v3.crossVectors(E, u3).dot(u2), E.dot(u3));
              E.applyAxisAngle(u2, clamp(a * (1 - Math.exp(-26 * dt)), -11 * dt, 11 * dt)).normalize();
            }
            u3.copy(E);
          }
          pole.copy(u3).applyQuaternion(g1);
          this.limb(uArm, fArm, this.arms, long * 0.996, -1);
          fore.copy(clav.quaternion).multiply(uArm.quaternion).multiply(fArm.quaternion);
          if (!firm) break;
          v1.copy(line).applyQuaternion(g2.copy(fore).invert());
          const flat = Math.hypot(v1.x, v1.z);
          held = 1 - smooth(0.3, 0.85, flat);
          yaw = Math.atan2(v1.x, v1.z + 0.55 * held);
          const last = this.wrist[i][0];
          if (!this.fresh && Math.abs(yaw - last) > Math.PI && Math.abs(yaw) > 2.4) yaw += yaw < last ? TAU : -TAU;
          if (k > 1) {
            const to = clamp(swung + (yaw - clamp(yaw, -1.2, 1.2)) * (1 - held) * firm, -0.75, 0.75);
            u3.applyAxisAngle(u2, swung - to);
            swung = to;
          }
        }
        // Loosely held: tipped a little, and past that turned over and bent back, as a wrist does.
        const p = o[at + 4], tip1 = clamp(p, -0.3, 0.6), more = tip1 - p > 0 ? tip1 - p : 0;
        const want = [-s * (1.2 * smooth(0, 0.6, more) + o[palm + 1]), s * (more + o[palm + 2]) + s * o[at + 5], tip1];
        if (firm > 0) {
          const e = Math.asin(clamp(v1.y, -1, 1));
          want[0] = lerp(want[0], clamp(yaw, -1.5, 1.5), firm);
          want[1] = lerp(want[1], 0, firm);
          want[2] = lerp(want[2], clamp(-e - LEAN, -0.5, 0.72), firm);
        }
        const W = this.wrist[i];
        // Never faster than a wrist can go.
        if (pass === 1) for (let j = 0; j < 3; j++) {
          const by = (want[j] - W[j]) * (firm > 0 ? (this.fresh ? 1 : 1 - Math.exp(-42 * dt)) : quick);
          W[j] += this.fresh ? by : clamp(by, -24 * dt, 24 * dt);
        }
        turn(hand.quaternion, 0, W[0], 0).multiply(turn(q3, 0, 0, W[1])).multiply(turn(q2, W[2], 0, 0));
        if (join > 0.001) {
          // Seen from the forearm as it now lies.
          v3.copy(root).add(tip);
          u1.copy(v3).addScaledVector(this.elbow[0], 0.2).sub(hilt);
          square(u1, aim) || u1.set(0, 1, 0);
          g2.setFromRotationMatrix(m4.makeBasis(u1, aim, u2.crossVectors(u1, aim))).multiply(UNHILT);
          hand.quaternion.slerp(g2.premultiply(g3.copy(fore).invert()), join);
        }
      }
      if (i && both > 0.001) {
        // Where on the hilt the left hand goes, and how the hilt lies, seen from the chest.
        g2.copy(fore).multiply(hand.quaternion);
        aim.set(0, 1, 0).applyQuaternion(HILT).applyQuaternion(g2);
        hilt.copy(this.rest['hand' + S]).applyQuaternion(fArm.quaternion).add(this.rest['fArm' + S]).applyQuaternion(uArm.quaternion).add(tip).applyQuaternion(clav.quaternion).add(root);
        hilt.add(u1.copy(FIST).applyQuaternion(g2)).addScaledVector(aim, BELOW - HAFT + o[52]);
      }
      // Helpers turn half as far as the joints they lie beside.
      part(B['roll' + S].quaternion, uArm.quaternion, 0.5, this.rolls[i], this.fresh ? 1 : 1 - Math.exp(-34 * dt));
      // A cape goes where the arm points, less far back and never above the shoulder, but does not turn over with it.
      v1.set(0, -1, 0).applyQuaternion(uArm.quaternion);
      v1.set(s * Math.max(0.03, s * v1.x), Math.min(0.45, v1.y), v1.z * (v1.z < 0 ? 0.62 : 0.85)).normalize();
      B['cape' + S].quaternion.rotateTowards(g1.setFromUnitVectors(v2.set(0, -1, 0), v1), this.fresh ? 9 : 15 * dt);
      B['half' + S].quaternion.slerpQuaternions(still, B['cape' + S].quaternion, 0.5);
      B['elb' + S].quaternion.slerpQuaternions(still, fArm.quaternion, 0.5);
      turn(B['twist' + S].quaternion, 0, twistOf(hand.quaternion) * 0.5, 0);
      // Fingers are modelled closed and open from there; round a hilt they stay closed.
      const open = clamp(o[palm]) * (1 - (armed ? clamp(o[i ? 42 : 56]) : 0)) * (1 - join);
      const bow = Math.sin(Math.min(1, open * 1.25) * Math.PI);
      turn(B['fing' + S].quaternion, 0, -s * 0.24 * bow, -s * 0.34 * bow);
      turn(B['tips' + S].quaternion, 0, 0, s * 1.35 * open);
      turn(B['ends' + S].quaternion, 0, 0, s * 1.1 * open);
      turn(B['thumb' + S].quaternion, -0.3 * open, 0, s * 0.55 * open);
    }
  }
  private ankle() {
    return this.rest.hips.y + this.rest.thighL.y + this.rest.shinL.y + this.rest.footL.y;
  }

  /** Two bones reaching for `T` from their root, the joint pushed toward `pole`. `s` is +1 for a knee, -1 for an elbow. */
  private limb(top: THREE.Bone, low: THREE.Bone, len: [number, number], reach: number, s: 1 | -1) {
    const [a, b] = len;
    const d = clamp(T.length(), Math.abs(a - b) + 0.12, reach);
    v1.copy(T).normalize();
    if (!square(pole, v1)) square(pole.set(0, 0, 1), v1) || pole.set(1, 0, 0);
    const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
    // Along the upper bone, pointing back at its root.
    ay.copy(v1).multiplyScalar(-c).addScaledVector(pole, -Math.sqrt(1 - c * c));
    az.copy(pole).multiplyScalar(s);
    square(az, ay);
    ax.crossVectors(ay, az);
    top.quaternion.setFromRotationMatrix(m4.makeBasis(ax, ay, az));
    const bend = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
    turn(low.quaternion, s * bend, 0, 0);
  }

  /** Skirts and hair: pulled by legs, wind and the body's own movement, never through the legs. */
  private cloth(dt: number, a: AnimIn) {
    const B = this.rig.bones;
    const t = this.t;
    const fwd = (b: THREE.Bone) => {
      v2.set(0, -1, 0).applyQuaternion(b.quaternion);
      return Math.atan2(v2.z, Math.max(0.12, -v2.y));
    };
    const wind = clamp(this.v / 12);
    if (this.drape) {
      this.under = a.ground;
      this.drape.update(dt, { mode: a.mode, speed: this.v, spin: this.spin, vy: this.vy, floor: 0, fresh: this.fresh, manner: this.manner, ground: a.ground && this.level });
      this.sleeves(dt, wind, a.mode);
      return;
    }
    const l = fwd(B.thighL), r = fwd(B.thighR);
    const gust = Math.sin(t * 8.3 + 1) * 0.05 * wind + Math.sin(t * 13.1) * 0.02 * wind + Math.sin(t * 1.4) * 0.012;
    const rise = this.fresh ? 0 : clamp((B.hips.position.y - this.hy) / dt, -3, 3);
    this.hy = B.hips.position.y;
    this.fall = damp(this.fall, a.mode === 'air' ? clamp(-this.vy / 10, -0.6, 1) : a.mode === 'glide' ? 0.5 : 0, 7, dt);
    const tilt = this.o[3];
    // Full robes need room for the knee; a narrow front panel only has to lie on it.
    const full = this.rig.ripple ? 1 : 0.68;
    let f = -Math.max(0, l, r) * 0.84 * full - tilt * 0.35 + gust * 0.6 + rise * 0.05 - this.fall * 0.3;
    let b = Math.max(0.03, -Math.min(0, l, r) * 0.62 + wind * 0.24 - tilt * 0.3) + gust * 1.4 - rise * 0.07 + this.fall * 0.45;
    let most = -Math.max(0, l, r) * 0.74 * full;
    if (a.mode === 'sit') [f, b, most] = [-1.16, 0.95, 0];
    else if (a.mode === 'fly') [f, b] = [Math.min(f, -0.1) + gust, 0.3 + wind * 0.55 + gust * 1.6];
    else if (a.mode === 'dead') [f, b, most] = [0.16 * smooth(0.5, 0.9, this.dead) - Math.max(0, l, r) * 0.55, -0.24 * smooth(0.5, 0.9, this.dead), 0.3];
    else if (a.mode === 'glide') b = 0.3 + gust * 2;
    else if (a.mode === 'swim') [f, b] = [Math.min(f, -0.12) + gust, 0.24 + gust * 2 + Math.sin(t * 2.2) * 0.08];
    const lean = this.lean;
    const h1 = 0.05 + wind * 0.72 - lean * 0.72 + gust + this.fall * 0.7 - rise * 0.09;
    const h2 = wind * 0.34 + gust * 2.2 + this.fall * 0.4 - rise * 0.12;
    const hs = -this.spin * 0.07 + Math.sin(t * 1.3) * 0.03 - this.o[14] - this.o[5];
    if (this.fresh) {
      this.sf.set(f);
      this.sb.set(b);
      this.h1.set(h1);
      this.h2.set(h2);
      this.hs.set(hs);
    }
    turn(B.skirtF.quaternion, this.sf.to(f, dt, most), 0, 0);
    turn(B.skirtB.quaternion, Math.max(a.mode === 'dead' ? -0.3 : -0.05, this.sb.to(b, dt)), 0, 0);
    this.sleeves(dt, wind, a.mode);
    // Seated, the front spreads over the knees and gathers there.
    this.seat = this.fresh ? +(a.mode === 'sit') : damp(this.seat, +(a.mode === 'sit'), 5, dt);
    B.skirtF.scale.set(1 + 0.55 * this.seat, 1 - 0.5 * this.seat, 1);
    if (this.rig.ripple) {
      const blow = a.mode === 'sit' || a.mode === 'dead' ? 0 : a.mode === 'ground' ? wind : Math.max(0.45, wind);
      this.wave = (this.wave - dt * (1.6 + 13 * blow)) % (TAU * 100);
      this.rig.ripple.uWave.value.set((0.006 + 0.034 * blow) * (1 - this.seat), this.wave, this.seat);
    }
    // Hair lies on the back, not in it.
    const x = Math.max(a.mode === 'dead' ? -0.2 : 0.02 - Math.max(0, lean) * 0.5, this.h1.to(h1, dt));
    const z = clamp(this.hs.to(hs, dt), -0.6, 0.6);
    turn(B.hair1.quaternion, x, -this.o[13] * 0.35, z);
    turn(B.hair2.quaternion, Math.max(-0.12, this.h2.to(h2, dt)), 0, z * 0.7);
  }
  /** Wide sleeves fall straight down, wherever the arm points, and slip back from a raised hand. */
  private sleeves(dt: number, wind: number, mode: AnimIn['mode']) {
    const B = this.rig.bones;
    for (const i of [0, 1]) {
      const S = i ? 'R' : 'L', cuff = B['sleeve' + S];
      if (!cuff) continue;
      q1.copy(qc);
      if (this.fine) q1.multiply(B['clav' + S].quaternion);
      q1.multiply(B['uArm' + S].quaternion).multiply(B['fArm' + S].quaternion).invert();
      // Under water it is the stream that takes them, not their weight.
      if (mode === 'swim') v1.set(0, -0.35 + 0.65 * this.prone, -0.5 - 0.5 * this.prone).applyQuaternion(q1);
      else v1.set(0, -1, -wind * 0.5).applyQuaternion(q1);
      // Round the arm first, until the pocket is on the lower side; right on top it stays, for either way would be as far.
      const lies = mode === 'dead';
      let round = -1.2 * clamp(v1.x, -1, 1);
      // On the ground the pocket lies beside the arm.
      if (lies) round = Math.atan2(-Math.sign(v1.x || 1) * v1.z, Math.abs(v1.x) + 1e-4) * 0.8;
      if (this.fresh) this.wraps[i].set(round);
      round = this.wraps[i].to(round, dt);
      const c = Math.cos(round), n = Math.sin(round), z = v1.z * c + v1.x * n;
      // Then about the forearm's own hinge, from where the pocket hangs when the arm is down.
      const flat = Math.hypot(v1.y, z);
      let to = flat > 0.15 ? clamp(Math.atan2(-z, -v1.y), -0.6, 2.7) : 0.4;
      if (flat > 0.15 && Math.atan2(-z, -v1.y) < -1.8) to = 2.7;
      to = lies ? 0.15 : clamp(to * 0.72 * smooth(0.15, 0.5, flat), -0.25, 1.75);
      if (this.fresh) this.cuffs[i].set(to);
      turn(cuff.quaternion, this.cuffs[i].to(to, dt), round, 0);
      const slip = lies ? 0.72 : mode === 'sit' ? 0.8 : 1 - 0.45 * clamp(Math.max(0, v1.y) * 0.8 + Math.max(0, z));
      this.slips[i] = this.fresh ? slip : damp(this.slips[i], slip, 10, dt);
      cuff.scale.set(lerp(1, this.slips[i], 0.4), this.slips[i], this.slips[i]);
    }
  }
}
