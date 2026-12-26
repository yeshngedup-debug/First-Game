import { RIFT, SECT, SHRINES, SIZE, TOWN, VILLAGE, type Ground } from '../world/layout.ts';
import type { Cost } from './content.ts';

/** Where sects may stand, what that costs and how strong they are. Both the game and the realm go by this. */

/** No two sects stand nearer to each other than this. */
export const APART = 260;
/** A sect on wild ground, before anything is levelled. On Cloudrest Terrace the old foundations still lie, and it takes only stones. */
const WILD: Cost = { stone: 120, bamboo: 16, ore: 6 };
const OLD: Cost = { stone: 60 };
/** Spirit stones for every metre the land has to be raised or cut on the whole. */
const DIG = 40;
/** Spirit stones to carry one level of one hall to another place. */
const CARRY = 25;

export const isCloudrest = (g: { x: number; z: number }) => g.x === SECT.x && g.z === SECT.z;
/** What it takes to settle somewhere. `halls` are the levels a sect brings along that stands elsewhere already. */
export function siteCost(at: Ground, rough: number, halls = 0): Cost {
  const c = { ...(isCloudrest(at) ? OLD : WILD) };
  c.stone += Math.round(Math.min(30, Math.max(0, rough)) * DIG) + halls * CARRY;
  return c;
}
/** Why no sect can stand here whatever the land is like, or null. `taken` are the grounds of the others. */
export function barred(x: number, z: number, taken: Iterable<Ground>): string | null {
  const far = (q: { x: number; z: number }) => Math.hypot(q.x - x, q.z - z);
  if (Math.max(Math.abs(x), Math.abs(z)) > SIZE / 2 - 140) return 'The world ends here';
  for (const g of taken) if (far(g) < APART) return isCloudrest(g) ? 'Too near to Cloudrest Terrace' : 'Too near to another sect';
  // The old terrace is kept free for whoever wants it.
  if (!isCloudrest({ x, z }) && far(SECT) < APART) return 'Too near to Cloudrest Terrace';
  if (isCloudrest({ x, z })) return null;
  if ([VILLAGE, TOWN].some((q) => far(q) < q.r + 150)) return 'Too near to a town';
  if (SHRINES.some((q) => !q.sky && far(q) < SECT.r + 22)) return 'A waystone stands here';
  return far(RIFT) < 190 ? 'The great rift is too near' : null;
}
/** How strong a sect is: what it has raised, what it is known for, the wars it has won, and its people. */
export const might = (q: { lv: Record<string, number>; renown: number; glory?: number }, levels: number[] = []) =>
  Math.round(q.renown + 12 * Object.values(q.lv).reduce((a, b) => a + b, 0) + 60 * (q.glory ?? 0) + levels.reduce((a, b) => a + 4 + b * 2, 0));

/** A sect as everybody in the world sees it. */
export interface Land {
  id: number;
  name: string;
  lv: Record<string, number>;
  broken: Record<string, boolean>;
  /** Null for a sect that has not found a place yet. */
  at: Ground | null;
  might: number;
  n: number;
  /** Wars won against a sect worth fighting. */
  glory: number;
  /** Holds the Sky Palace. */
  palace: boolean;
  /** Somebody of theirs is in the world. */
  up: boolean;
}
