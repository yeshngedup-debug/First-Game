import type { Key } from './stride';

/** What people do who neither fight nor cast: greetings, talk, and the work of a town. Only sculpted people know these. */
export type Gesture = 'bow' | 'wave' | 'chat' | 'tell' | 'sort' | 'broom' | 'hoe' | 'stir' | 'drink' | 'hold' | 'carry' | 'basket' | 'punt' | 'rod' | 'prop' | 'sentry';
/** Seconds each of them takes. Those that are one pose can be held for as long as one likes. */
export const LASTS: Record<Gesture, number> = { bow: 2.4, wave: 2.2, chat: 2.8, tell: 3.2, sort: 2.6, broom: 1.8, hoe: 2.3, stir: 1.7, drink: 4.5, hold: 1, carry: 1, basket: 1, punt: 3.6, rod: 5, prop: 1, sentry: 1 };

const FEET = { footL: [0.02, 0, 0.12, 0, 0.18, 0.15], footR: [0.03, 0, -0.12, 0, 0.35, 0.15] };
/** Hands as they hang before the waist while somebody talks. */
const REST = { handR: [-0.05, -0.32, 0.2, 0.2, -0.35], handL: [-0.04, -0.34, 0.18, 0.2, -0.35], palmR: [0.45, 0.2, 0], palmL: [0.45, 0.2, 0] };

/** Those marked `loop` in LOOPS end as they begin. For the numbers see PARTS in stride.ts. */
export const GESTURES: Record<Gesture, Key[]> = {
  // Fist laid in palm before the chest, and the back bent over it.
  bow: [
    { t: 0, handR: [0.02, -0.4, 0.16, 0.2, -0.2], handL: [0.02, -0.4, 0.16, 0.2, -0.2], palmR: [0.3, 0, 0], palmL: [0.5, 0, 0], hips: [0, -0.01, 0, 0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0.03, 0, 0], footL: [0, 0, 0.02, 0, 0.18, 0.1], footR: [0, 0, 0, 0, 0.18, 0.1] },
    { t: 0.26, handR: [-0.15, -0.12, 0.33, 0.75, -0.45], handL: [-0.16, -0.11, 0.36, 0.75, -0.95], palmR: [0.04, 0, 0], palmL: [0.95, 0, 0], spine: [0.02, 0, 0], chest: [0.02, 0, 0], head: [0.05, 0, 0] },
    { t: 0.48, handR: [-0.15, -0.15, 0.36, 0.75, -0.45], handL: [-0.16, -0.14, 0.39, 0.75, -0.95], hips: [0, -0.02, -0.05, 0.16, 0, 0], spine: [0.22, 0, 0], chest: [0.16, 0, 0], head: [0.16, 0, 0] },
    { t: 0.66, handR: [-0.15, -0.15, 0.36, 0.75, -0.45], handL: [-0.16, -0.14, 0.39, 0.75, -0.95], hips: [0, -0.02, -0.05, 0.16, 0, 0], spine: [0.22, 0, 0], chest: [0.16, 0, 0], head: [0.14, 0, 0], palmR: [0.04, 0, 0], palmL: [0.95, 0, 0] },
    { t: 0.84, handR: [-0.13, -0.16, 0.3, 0.6, -0.4], handL: [-0.14, -0.16, 0.32, 0.6, -0.8], spine: [0.02, 0, 0], chest: [0.01, 0, 0], head: [0, 0, 0] },
    { t: 1, handR: [0.03, -0.42, 0.13, 0.15, -0.2], handL: [0.03, -0.42, 0.13, 0.15, -0.2], palmR: [0.4, 0.1, 0], palmL: [0.45, 0.1, 0], hips: [0, -0.01, 0, 0, 0, 0], spine: [0, 0, 0], chest: [-0.01, 0, 0], head: [0.02, 0, 0] },
  ],
  // The whole arm goes up, and the hand swings from the elbow.
  wave: [
    { t: 0, handR: [0.06, -0.38, 0.14, 0.2, -0.2], palmR: [0.5, 0, 0], chest: [0, 0, 0], spine: [0, 0, 0], head: [0, 0, 0] },
    { t: 0.2, handR: [0.16, 0.24, 0.2, 0.5, -0.1], palmR: [1, 0.1, 0], chest: [-0.04, 0.05, 0.05], spine: [-0.02, 0.03, 0.03], head: [-0.05, -0.04, -0.06] },
    { t: 0.33, handR: [0.3, 0.2, 0.14, 0.5, -0.1] },
    { t: 0.46, handR: [0.12, 0.25, 0.18, 0.5, -0.1] },
    { t: 0.59, handR: [0.3, 0.2, 0.14, 0.5, -0.1] },
    { t: 0.72, handR: [0.13, 0.24, 0.18, 0.5, -0.1], palmR: [1, 0.1, 0], chest: [-0.04, 0.05, 0.05], spine: [-0.02, 0.03, 0.03], head: [-0.05, -0.04, -0.06] },
    { t: 1, handR: [0.06, -0.4, 0.12, 0.2, -0.2], palmR: [0.5, 0, 0], chest: [0, 0, 0], spine: [0, 0, 0], head: [0, 0, 0] },
  ],
  // Making a point: one hand opens towards the listener.
  chat: [
    { t: 0, ...REST, chest: [0, 0, 0], head: [0.03, 0, 0] },
    { t: 0.22, handR: [0.05, -0.17, 0.33, 0.25, -0.35], palmR: [0.85, -0.7, 0.1], chest: [-0.02, 0.06, 0], head: [-0.03, 0.03, 0.05] },
    { t: 0.36, handR: [0.13, -0.2, 0.36, 0.25, -0.3], palmR: [0.95, -0.9, 0.1], head: [0.08, 0.02, 0.05] },
    { t: 0.5, handR: [0.04, -0.2, 0.36, 0.25, -0.35], head: [-0.01, 0, 0.02] },
    { t: 0.66, handR: [0.1, -0.24, 0.35, 0.25, -0.3], palmR: [0.9, -0.8, 0.1], chest: [0.01, 0.05, 0], head: [0.08, 0, -0.03] },
    { t: 1, ...REST, chest: [0, 0, 0], head: [0.03, 0, 0] },
  ],
  // Both hands show how big it was.
  tell: [
    { t: 0, ...REST, chest: [0, 0, 0], head: [0.03, 0, 0] },
    { t: 0.24, handR: [-0.06, -0.14, 0.38, 0.3, -0.4], handL: [-0.06, -0.14, 0.38, 0.3, -0.4], palmR: [0.9, -0.2, 0], palmL: [0.9, -0.2, 0], chest: [0.02, 0, 0], head: [0.05, 0, 0] },
    { t: 0.46, handR: [0.24, -0.06, 0.34, 0.4, -0.3], handL: [0.24, -0.06, 0.34, 0.4, -0.3], palmR: [0.95, -0.3, 0], palmL: [0.95, -0.3, 0], chest: [-0.07, 0, 0], head: [-0.08, 0, 0.04] },
    { t: 0.62, handR: [0.27, -0.08, 0.32, 0.4, -0.3], handL: [0.27, -0.08, 0.32, 0.4, -0.3], chest: [-0.06, 0.04, 0], head: [-0.02, -0.06, 0.05] },
    { t: 1, ...REST, chest: [0, 0, 0], head: [0.03, 0, 0] },
  ],
  // Setting out wares on a counter, one hand after the other.
  sort: [
    { t: 0, handR: [0.0, -0.36, 0.38, 0.25, -0.1], handL: [0.12, -0.36, 0.34, 0.25, -0.1], palmR: [0.35, 0.5, 0], palmL: [0.45, 0.5, 0], hips: [0, -0.02, -0.02, 0.08, 0.04, 0], spine: [0.08, 0.03, 0], chest: [0.05, 0.03, 0], head: [0.3, 0.05, 0], ...FEET },
    { t: 0.25, handR: [0.07, -0.29, 0.37, 0.25, -0.1], handL: [0.02, -0.37, 0.4, 0.25, -0.1], palmR: [0.3, 0.5, 0], palmL: [0.3, 0.5, 0], chest: [0.05, -0.02, 0], head: [0.3, -0.08, 0] },
    { t: 0.5, handR: [0.14, -0.36, 0.33, 0.25, -0.1], handL: [-0.02, -0.3, 0.38, 0.25, -0.1], palmR: [0.55, 0.5, 0], spine: [0.08, -0.04, 0], chest: [0.05, -0.05, 0], head: [0.28, -0.12, 0] },
    { t: 0.75, handR: [0.05, -0.37, 0.4, 0.25, -0.1], handL: [0.06, -0.33, 0.37, 0.25, -0.1], palmL: [0.55, 0.5, 0], head: [0.3, -0.02, 0] },
    { t: 1, handR: [0.0, -0.36, 0.38, 0.25, -0.1], handL: [0.12, -0.36, 0.34, 0.25, -0.1], palmR: [0.35, 0.5, 0], palmL: [0.45, 0.5, 0], hips: [0, -0.02, -0.02, 0.08, 0.04, 0], spine: [0.08, 0.03, 0], chest: [0.05, 0.03, 0], head: [0.3, 0.05, 0], ...FEET },
  ],
  // Long strokes of the broom from one side to the other; the step follows the stroke.
  broom: [
    { t: 0, both: [1, 0.44], handR: [-0.02, -0.16, 0.3, 0.6, -0.2], blade: [0.42, -0.84, 0.42, 1], handL: [0.02, -0.4, 0.3, 0.3], hips: [0.02, -0.05, 0, 0.1, 0.16, 0], spine: [0.1, 0.1, 0], chest: [0.08, 0.12, 0], head: [0.2, -0.12, 0], ...FEET },
    { t: 0.42, both: [1, 0.44], handR: [0.04, -0.2, 0.28, 0.6, -0.2], blade: [-0.42, -0.84, 0.46, 1], hips: [-0.02, -0.07, 0, 0.12, -0.16, 0], spine: [0.12, -0.12, 0], chest: [0.08, -0.14, 0], head: [0.2, 0.16, 0] },
    { t: 0.56, handR: [0.03, -0.15, 0.28, 0.6, -0.2], blade: [-0.44, -0.8, 0.46, 1] },
    { t: 0.8, handR: [0.0, -0.1, 0.3, 0.6, -0.2], blade: [0.1, -0.76, 0.62, 1], head: [0.2, 0, 0] },
    { t: 1, both: [1, 0.44], handR: [-0.02, -0.16, 0.3, 0.6, -0.2], blade: [0.42, -0.84, 0.42, 1], handL: [0.02, -0.4, 0.3, 0.3], hips: [0.02, -0.05, 0, 0.1, 0.16, 0], spine: [0.1, 0.1, 0], chest: [0.08, 0.12, 0], head: [0.2, -0.12, 0], ...FEET },
  ],
  // The hoe goes up over the shoulder, falls by its own weight, and is drawn back through the soil.
  hoe: [
    { t: 0, both: [1, 0.4], handR: [-0.02, -0.3, 0.28, 0.5], blade: [0.03, -0.56, 0.83, 1], handL: [0, -0.4, 0.36, 0.3], hips: [0, -0.09, -0.04, 0.2, -0.12, 0], spine: [0.16, 0, 0], chest: [0.12, 0, 0], head: [0.12, 0.08, 0], footL: [0.03, 0, 0.26, 0, 0.12, 0.2], footR: [0.05, 0.01, -0.24, 0.12, 0.4, 0.2] },
    { t: 0.3, handR: [-0.03, 0.12, 0.26, 0.6], blade: [0.03, 0.72, 0.62, 1], hips: [0, -0.02, -0.06, 0.02, -0.16, 0], spine: [0.0, 0, 0], chest: [-0.06, 0, 0], head: [0.1, 0.1, 0], footR: [0.05, 0, -0.24, 0, 0.4, 0.2] },
    { t: 0.44, both: [1, 0.4], handR: [-0.03, 0.18, 0.2, 0.6], blade: [0.02, 0.93, 0.28, 1], hips: [0, -0.01, -0.06, 0.0, -0.16, 0], spine: [-0.03, 0, 0], chest: [-0.09, 0, 0], head: [0.12, 0.1, 0] },
    { t: 0.62, handR: [-0.05, -0.26, 0.42, 0.5], blade: [0.02, -0.4, 0.92, 1], hips: [0, -0.12, 0.05, 0.26, -0.06, 0], spine: [0.2, 0, 0], chest: [0.14, 0, 0], head: [0.06, 0.04, 0], footR: [0.05, 0.03, -0.24, 0.3, 0.4, 0.2] },
    { t: 0.7, handR: [-0.05, -0.29, 0.42, 0.5], blade: [0.02, -0.46, 0.89, 1] },
    { t: 1, both: [1, 0.4], handR: [-0.02, -0.3, 0.28, 0.5], blade: [0.03, -0.56, 0.83, 1], handL: [0, -0.4, 0.36, 0.3], hips: [0, -0.09, -0.04, 0.2, -0.12, 0], spine: [0.16, 0, 0], chest: [0.12, 0, 0], head: [0.12, 0.08, 0], footL: [0.03, 0, 0.26, 0, 0.12, 0.2], footR: [0.05, 0.01, -0.24, 0.12, 0.4, 0.2] },
  ],
  // A ladle going round in a deep pot, the other hand on the rim.
  stir: [
    { t: 0, handR: [-0.02, -0.17, 0.4, 0.8, 0], blade: [0.08, -0.93, 0.34, 1], handL: [0.08, -0.36, 0.3, 0.3, -0.2], palmL: [0.4, 0.4, 0], hips: [0, -0.02, 0, 0.05, 0, 0], spine: [0.06, 0, 0], chest: [0.04, 0.03, 0], head: [0.26, -0.03, 0], ...FEET },
    { t: 0.25, handR: [0.07, -0.18, 0.34, 0.8, 0], blade: [-0.06, -0.94, 0.3, 1], chest: [0.04, -0.03, 0] },
    { t: 0.5, handR: [-0.01, -0.18, 0.28, 0.8, 0], blade: [-0.02, -0.92, 0.38, 1], chest: [0.05, -0.02, 0], head: [0.28, 0.03, 0] },
    { t: 0.75, handR: [-0.09, -0.17, 0.34, 0.8, 0], blade: [0.12, -0.92, 0.36, 1], chest: [0.04, 0.05, 0] },
    { t: 1, handR: [-0.02, -0.17, 0.4, 0.8, 0], blade: [0.08, -0.93, 0.34, 1], handL: [0.08, -0.36, 0.3, 0.3, -0.2], palmL: [0.4, 0.4, 0], hips: [0, -0.02, 0, 0.05, 0, 0], spine: [0.06, 0, 0], chest: [0.04, 0.03, 0], head: [0.26, -0.03, 0], ...FEET },
  ],
  // A sip of tea: the cup is lifted, tipped, and set down again on the knee of the other hand.
  drink: [
    { t: 0, handR: [-0.08, -0.32, 0.27, 0.3, 0], blade: [0, 1, 0.05, 1], head: [0.1, 0, 0], chest: [0, 0, 0] },
    { t: 0.3, handR: [-0.08, -0.3, 0.28, 0.3, 0], blade: [0, 1, 0.05, 1], head: [0.06, 0, 0] },
    { t: 0.46, handR: [-0.125, 0.0, 0.25, 0.8, 0], blade: [0, 0.97, -0.24, 1], head: [0.02, -0.02, 0], chest: [-0.01, 0, 0] },
    { t: 0.56, handR: [-0.13, 0.035, 0.235, 0.85, 0], blade: [0, 0.74, -0.67, 1], head: [-0.13, -0.02, 0], chest: [-0.03, 0, 0] },
    { t: 0.68, handR: [-0.13, 0.035, 0.235, 0.85, 0], blade: [0, 0.7, -0.71, 1], head: [-0.15, -0.02, 0], chest: [-0.03, 0, 0] },
    { t: 0.84, handR: [-0.1, -0.2, 0.28, 0.5, 0], blade: [0, 1, 0, 1], head: [0.05, 0, 0] },
    { t: 1, handR: [-0.08, -0.32, 0.27, 0.3, 0], blade: [0, 1, 0.05, 1], head: [0.1, 0, 0], chest: [0, 0, 0] },
  ],
  // A parasol over the shoulder. The legs do as they like.
  hold: [{ t: 0, handR: [-0.03, -0.2, 0.22, 0.35, 0], blade: [-0.16, 0.95, -0.27, 1], handL: [-0.02, -0.36, 0.16, 0.25, -0.3] }],
  // One hand steadies the pole that lies across the shoulder.
  carry: [{ t: 0, handR: [-0.02, 0.0, 0.34, 0.55, -0.3], palmR: [0.2, 0, 0], chest: [0.02, -0.04, -0.03], head: [0.04, 0.02, 0.05] }],
  // The left arm crooked through the handle of a basket. The right one swings.
  basket: [{ t: 0, handL: [-0.05, -0.235, 0.27, 0.12, -0.3], palmL: [0.25, 0, 0], chest: [0, 0.02, 0.02] }],
  // Something long stood on the ground before one, to lean on while talking.
  prop: [{ t: 0, handR: [-0.03, -0.1, 0.3, 0.35, 0], blade: [0.06, -0.985, 0.16, 1], handL: [0, -0.38, 0.14, 0.2, -0.25], palmL: [0.5, 0.1, 0], chest: [0.02, -0.03, 0], head: [0.02, 0, 0] }],
  // On guard: the spear upright beside one, its foot on the ground.
  sentry: [{ t: 0, handR: [0.13, -0.16, 0.2, 0.4, 0], blade: [0.03, 0.998, 0.03, 1], handL: [0.06, -0.47, 0.03, 0.2, -0.2], palmL: [0.35, 0, 0], chest: [-0.02, 0, 0], head: [0, 0, 0], footL: [0.05, 0, 0.02, 0, 0.25, 0.1], footR: [0.05, 0, -0.01, 0, 0.25, 0.1] }],
  // The long pole is set down on the bed of the canal, and the boat walked away from it.
  punt: [
    { t: 0, both: [1, 0.5], handR: [-0.02, 0.12, 0.34, 0.5], blade: [0.25, -0.9, 0.42, 1], handL: [0, -0.3, 0.36, 0.3], hips: [0, -0.03, 0, 0.02, -0.2, 0], spine: [0.02, -0.04, 0], chest: [-0.02, -0.05, 0], head: [0, 0.2, 0], footL: [0.04, 0, 0.22, 0, 0.15, 0.2], footR: [0.05, 0, -0.22, 0, 0.5, 0.2] },
    { t: 0.36, both: [1, 0.5], handR: [0.02, -0.16, 0.2, 0.5], blade: [0.25, -0.95, -0.1, 1], hips: [0, -0.1, 0.05, 0.2, -0.06, 0], spine: [0.16, 0, 0], chest: [0.1, 0, 0], head: [-0.06, 0.05, 0] },
    { t: 0.56, handR: [0.05, -0.28, 0.06, 0.5], blade: [0.25, -0.86, -0.48, 1], hips: [0, -0.12, 0.09, 0.24, 0.02, 0], spine: [0.18, 0.02, 0], chest: [0.12, 0.02, 0], head: [-0.14, 0, 0] },
    { t: 0.8, handR: [0.02, 0.0, 0.24, 0.5], blade: [0.25, -0.94, 0.1, 1], hips: [0, -0.04, 0.02, 0.06, -0.12, 0], spine: [0.04, -0.02, 0], chest: [0, -0.02, 0], head: [-0.02, 0.12, 0] },
    { t: 1, both: [1, 0.5], handR: [-0.02, 0.12, 0.34, 0.5], blade: [0.25, -0.9, 0.42, 1], handL: [0, -0.3, 0.36, 0.3], hips: [0, -0.03, 0, 0.02, -0.2, 0], spine: [0.02, -0.04, 0], chest: [-0.02, -0.05, 0], head: [0, 0.2, 0], footL: [0.04, 0, 0.22, 0, 0.15, 0.2], footR: [0.05, 0, -0.22, 0, 0.5, 0.2] },
  ],
  // Waiting for a bite.
  rod: [
    { t: 0, handR: [-0.04, -0.31, 0.27, 0.3, 0], blade: [0.03, 0.36, 0.93, 1], head: [0.12, 0, 0] },
    { t: 0.5, handR: [-0.04, -0.3, 0.27, 0.3, 0], blade: [0.05, 0.39, 0.92, 1], head: [0.08, 0.06, 0] },
    { t: 1, handR: [-0.04, -0.31, 0.27, 0.3, 0], blade: [0.03, 0.36, 0.93, 1], head: [0.12, 0, 0] },
  ],
};
