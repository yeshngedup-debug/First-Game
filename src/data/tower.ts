import { Rng } from '../core/math';
import { BEASTS, type Cost } from './content';

/** The Frozen Pagoda: every bell that is rung calls somebody down to the court above the clouds. */
export interface Storey {
  name: string;
  foes: string[];
  /** Who answers the fifth bell of the storey, and who the tenth. */
  masters: [[kind: string, name: string], [kind: string, name: string]];
}
/** Seven storeys of ten floors each. Whoever climbs past the last finds the first again, and it has not forgotten. */
export const STOREYS: Storey[] = [
  { name: 'The Storey of Teeth', foes: ['wolf', 'boar', 'fox'], masters: [['boar', 'He Who Rang the First Bell'], ['tiger', 'The Doorkeeper in Amber']] },
  { name: 'The Storey of Wings', foes: ['crane', 'sunfox', 'nighttiger'], masters: [['crane', 'White Letter'], ['ape', 'The Bell-Eater']] },
  { name: 'The Storey of Stone', foes: ['ape', 'scorpion', 'dune', 'golem'], masters: [['golem', 'The Stair That Stood Up'], ['tortoise', 'Nine Hundred Winters']] },
  { name: 'The Storey of Silk', foes: ['spider', 'serpent', 'mistwolf', 'gravespider'], masters: [['spider', 'She Who Mends the Ropes'], ['serpent', 'The Rope Itself']] },
  { name: 'The Storey of the Drowned', foes: ['drowned', 'corpse', 'bride', 'bat'], masters: [['horse', 'The Usher'], ['ox', 'The Gatekeeper Below']] },
  { name: 'The Storey of Embers', foes: ['imp', 'hound', 'cultivator', 'brute'], masters: [['brute', 'Cinder Uncle'], ['lord', 'The General Without a War']] },
  { name: 'The Storey of Heaven', foes: ['thunder', 'wraith', 'elder', 'hoarwolf'], masters: [['wraith', 'The One Who Climbed Before You'], ['asura', 'The Bell With Six Arms']] },
];
export const FLOORS = 10;
/** A run can begin after any floor that a master has kept, once it has been cleared. */
export const REST_EVERY = 5;
/** Ten blessings at most, one for each storey that has been climbed. */
export const BLESSINGS = 10;
export const BLESSING = 0.02;

export const storeyOf = (n: number) => STOREYS[Math.floor((n - 1) / FLOORS) % STOREYS.length];
export const isMaster = (n: number) => n % REST_EVERY === 0;
/** How strong those are who wait on a floor. The first forty climb a stage at a time; after that the air is thinner. */
export const floorLevel = (n: number) => (n <= 40 ? n - 1 : 39 + Math.ceil((n - 40) / 3));
export const masterOf = (n: number) => storeyOf(n).masters[n % FLOORS ? 0 : 1];
/** Where a run may begin: the first floor, and behind every master who has been beaten. */
export const startsFor = (best: number) => Array.from({ length: Math.floor(best / REST_EVERY) + 1 }, (_, i) => i * REST_EVERY + 1);
export const blessings = (best: number) => Math.min(BLESSINGS, Math.floor(best / FLOORS));

/** Who comes when the bell of a floor is rung. The same floor always calls the same ones, and more of them for a team. */
export function hostOf(n: number, climbers = 1): string[] {
  const rng = new Rng(4099 + n * 131);
  const { foes } = storeyOf(n), step = (n - 1) % FLOORS;
  // The later ones of a storey only come once it is half climbed.
  const open = foes.slice(0, step < 2 ? 2 : step < 5 ? 3 : 4);
  let left = (isMaster(n) ? 1.6 : 3.4 + step * 0.3 + Math.min(2, n / 40)) * (1 + 0.5 * (climbers - 1));
  const out: string[] = [];
  while (left > 0.4 && out.length < 6 + 2 * climbers) {
    const k = open[Math.floor(rng.next() * open.length)];
    out.push(k);
    left -= Math.max(0.7, BEASTS[k].hp);
  }
  return out;
}
/** Kinds a floor needs, so that their bodies are at hand in time. */
export const kindsOf = (n: number) => [...new Set([...storeyOf(n).foes, masterOf(n)[0]])];

/** What a floor pays, the first time somebody clears it. */
export const floorPay = (n: number): Cost => {
  const lv = floorLevel(n), base = Math.round(18 * Math.pow(1.17, Math.min(lv, 45)));
  if (!isMaster(n)) return { stone: base };
  return { stone: base * 4, qiPill: 1, healPill: 2, ...(n >= 10 ? { skyjade: 1 + Math.floor(n / 25) } : {}), ...(n >= 25 ? { riftshard: 1 + Math.floor(n / 40) } : {}), ...(n % FLOORS ? {} : { peach: 1 }) };
};
