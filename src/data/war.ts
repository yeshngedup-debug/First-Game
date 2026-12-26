import { HEART, PALACE_AT, type Ground } from '../world/layout.ts';

/** Wars between sects, and who may live in the Sky Palace. The game and the server both go by these. */
const MIN = 60_000;
/** Spirit stones laid down with a declaration of war. They go to whoever wins. */
export const STAKE = 100;
/** From the declaration to the first blow, how long the fighting lasts, and how long the two then leave each other in peace. */
export const [MUSTER, BATTLE, TRUCE] = [2 * MIN, 10 * MIN, 30 * MIN];
/** A sect this young is left alone. */
export const NEWBORN = 30 * MIN;
/** The part of the loser's chest that goes to the winner. */
export const SPOILS = 0.25;
/** How far the heart moves with everybody who falls: down with a defender, up with an attacker. */
export const TOLL = 0.04;
/** Attackers who are nowhere to be seen for so long have lost. */
export const ROUT = 60_000;
/** Without a member in the world for so long, a sect loses the Sky Palace. */
export const ABSENT = 3 * 24 * 60 * MIN;
/** Beating a sect with less than this part of one's own strength brings no glory. */
export const WORTHY = 0.5;
export const [RENOWN_WON, RENOWN_LOST] = [40, 20];
/** What one plain cut takes from a heart, and the most one person can take from it in a second. */
export const [CUT, RATE] = [10, 60];
/** From how far away a heart can be struck. */
export const NEAR = 34;
/** What a heart withstands: the ward makes it stronger, and so do disciples who stand guard. */
export const heartOf = (q: { lv: Record<string, number>; broken: Record<string, unknown>; jobs?: Record<string, number> }) =>
  Math.round(1500 * (1 + (q.broken.ward ? 0 : (q.lv.ward ?? 0)) * 0.35 + Math.min(10, q.jobs?.guard ?? 0) * 0.03));
/** The heart of the Sky Palace hangs over the great seal before its hall. */
export const SKYSEAT: Ground = { x: PALACE_AT.x, z: PALACE_AT.z + 50, h: PALACE_AT.top + 42 };
/** Where the heart hangs that a war is about. */
export const heartAt = (ground: Ground | null, palace: boolean): Ground | null => (palace ? SKYSEAT : ground && { x: ground.x + HEART[0], z: ground.z + HEART[1], h: ground.h });

/** A war as everybody in the world sees it. */
export interface Fray {
  id: number;
  /** Who attacks, and who defends. */
  a: number;
  b: number;
  s: 'muster' | 'battle';
  left: number;
  /** What is left of the defenders' heart, 0 to 1. */
  hp: number;
  palace: boolean;
  /** How many of the other side each has slain. */
  ka: number;
  kb: number;
}
