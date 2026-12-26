import { clamp, lerp } from '../core/math';
import type { Cost } from './content';

export type PetKind = 'wolf' | 'fox' | 'tiger' | 'deer';
/** A spirit beast that somebody raises. */
export interface Pet {
  name: string;
  /** From 0, just hatched, to 100, grown. */
  grown: number;
  /** Second of play until which it has eaten enough. */
  full: number;
}
export interface PetDef {
  id: PetKind;
  kind: string;
  /** What it is called until somebody thinks of something better. */
  name: string;
  color: string;
  say: string;
  /** What it does in a fight, in one line. */
  way: string;
  /** Meals it likes: any one of them will do. */
  eats: Cost[];
  /** How high its back is when it is grown, in metres. */
  back: number;
  /** Seconds between two blows, how hard one is in shares of the hero's attack, how far it reaches past the enemy's skin, and how wide it lands. */
  cd: number;
  mult: number;
  reach: number;
  wide: number;
  /** How fast it carries somebody, against the others. */
  pace: number;
}
export const PETS: PetDef[] = [
  { id: 'wolf', kind: 'Moon wolf', name: 'Shade', color: '#a9c4ff', say: 'It chose you before you chose it, and will not discuss the matter.', way: 'Bites fast, and keeps on biting.', eats: [{ tusk: 2 }, { core: 2 }], back: 1.34, cd: 0.95, mult: 0.36, reach: 1.1, wide: 0, pace: 1.04 },
  { id: 'fox', kind: 'Maple fox', name: 'Cinder', color: '#ff9a5a', say: 'Clever enough to open your bag, and polite enough to close it again.', way: 'Throws foxfire from a safe distance.', eats: [{ lotus: 2 }, { core: 2 }], back: 1.26, cd: 1.7, mult: 0.62, reach: 11, wide: 0, pace: 1 },
  { id: 'tiger', kind: 'Mountain tiger', name: 'Amber', color: '#ffc46a', say: 'It sleeps on whatever you were about to use.', way: 'Strikes slowly and very hard, at everything in front of it.', eats: [{ core: 3 }, { tusk: 3 }], back: 1.36, cd: 2.2, mult: 0.92, reach: 1.5, wide: 2.4, pace: 1 },
  { id: 'deer', kind: 'Spirit deer', name: 'Dew', color: '#9ff0c0', say: 'Flowers grow where it has stood. It pretends not to notice.', way: 'Closes your wounds, and fights only if it has to.', eats: [{ herb: 4 }, { lotus: 2 }], back: 1.36, cd: 2.4, mult: 0.34, reach: 1.2, wide: 0, pace: 1.08 },
];
export const petOf = (id: string) => PETS.find((p) => p.id === id) ?? null;

/** A spirit egg finds its way to somebody on reaching each of these realms. */
export const EGGS = [1, 3, 5];
export const eggs = (realm: number) => EGGS.filter((r) => realm >= r).length;

export const GROWN = 100;
/** What a meal does for its growth, how long it lasts in seconds, and what a kill beside it is worth: a common beast, a master. */
export const MEAL = 10, SATED = 240, PREY = 0.5, PRIZE = 6;
/** Whoever has eaten well fights better. */
export const FED = 1.15;
/** From here on it is no longer a cub. */
export const YOUNG = 35;
export const AGES = ['Cub', 'Young', 'Grown'];
export const ageOf = (grown: number) => (grown >= GROWN ? 2 : grown >= YOUNG ? 1 : 0);
/** Its size and its strength, against a grown one. */
export const sizeOf = (grown: number) => lerp(0.4, 1, clamp(grown / GROWN));
export const mightOf = (grown: number) => lerp(0.35, 1, clamp(grown / GROWN));
/** What the deer closes at a time, as a share of all health, how often, and below which share it begins. */
export const BALM = 0.07, BALM_EVERY = 9, BALM_AT = 0.8;
/** Names are short, and plain. */
export const petName = (v: unknown, or: string) => (typeof v === 'string' && /^[\p{L}\p{N}][\p{L}\p{N} '’-]{0,15}$/u.test(v.trim()) ? v.trim() : or);
