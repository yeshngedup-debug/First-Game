/**
 * A pose, as a flat list of numbers. Everything is seen from the person: y up, z ahead, and for hands and feet x is outward.
 * hips: offset, then pitch, turn, roll. Trunk and head: pitch, turn, roll.
 * feet: offset of the ankle from standing, then pitch (toes down), turn out, knee out.
 * hands: place of the wrist seen from the shoulder, in the chest's frame, then elbow out, pitch, roll.
 * blade: which way it points, seen from the whole person with x to their left, and how firmly the wrist follows it.
 * bladeL: the same for what the left hand holds.
 * For sculpted people only: palms: how far the hand is open, how far the palm is turned down or back, and how far it is bent back.
 * toes: how far they stay behind when the heel lifts. both: the left hand on the hilt below the right, and how much further along towards the point.
 */
export const PARTS = { hips: [0, 6], spine: [6, 3], chest: [9, 3], head: [12, 3], footL: [15, 6], footR: [21, 6], handL: [27, 6], handR: [33, 6], blade: [39, 4], palmL: [43, 3], palmR: [46, 3], toes: [49, 2], both: [51, 2], bladeL: [53, 4] } as const;
export type Part = keyof typeof PARTS;
export const SIZE = 57;
export type Pose = Float32Array;
export type Key = { t: number } & Partial<Record<Part, number[]>>;

export const put = (p: Pose, part: Part, ...v: number[]) => {
  const o = PARTS[part][0];
  for (let i = 0; i < v.length; i++) p[o + i] = v[i];
};

/** What those who walk the path fight with. Each kind has a way of fighting, of guarding and of flying that is all its own. */
export type Arm = 'sword' | 'sabre' | 'spear' | 'fist' | 'twin' | 'fan' | 'flute' | 'bow';
export const ARMS_OF: readonly Arm[] = ['sword', 'sabre', 'spear', 'fist', 'twin', 'fan', 'flute', 'bow'];
