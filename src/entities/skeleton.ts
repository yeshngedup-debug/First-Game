/** Names of the bones of a sculpted person. They are made in art/robe.py, and must stay in step with it. */
const SIDES = ['L', 'R'] as const;
/** Joints that pose the body. */
const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', ...SIDES.flatMap((s) => ['clav', 'uArm', 'fArm', 'hand', 'thigh', 'shin', 'foot', 'toe'].map((n) => n + s))];
/** Helpers that turn part of the way with the joint beside them, and fingers. */
const HELPERS = SIDES.flatMap((s) => ['roll', 'half', 'cape', 'elb', 'twist', 'knee', 'fing', 'tips', 'ends', 'thumb', 'sleeve'].map((n) => n + s));
/** The robe hangs from the hips on this many chains, 0 at the front, then round by the left side, each of this many bones. */
export const RING = 8;
export const FALLS = 3;
export const skirt = (way: number, row: number) => `sk${way}${row}`;
const ROBE = Array.from({ length: RING }, (_, d) => Array.from({ length: FALLS }, (_, n) => skirt(d, n + 1))).flat();
/** Long hair hangs in three strands: the middle, then his left and his right. */
export const STRANDS = ['', 'L', 'R'].map((s) => [1, 2, 3].map((n) => `hair${s}${n}`));

/** Everything a sculpted person's file must hold for the game to move it. */
export const PERSON_BONES = [...JOINTS, ...HELPERS, ...STRANDS.flat(), ...ROBE];
