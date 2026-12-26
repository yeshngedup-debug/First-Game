import { hash2, Rng } from '../core/math.ts';
import { HEROES } from './heroes.ts';
import type { Cost } from './content.ts';

/** Two things begin anew every Monday, at the same moment for everybody: the bouts in the ring, and what sleeps under the ice. */
const DAY = 86_400_000;
export const weekOf = (now: number) => Math.floor((now / DAY + 3) / 7);
/** Milliseconds until the next one begins. */
export const weekLeft = (now: number) => ((weekOf(now) + 1) * 7 - 3) * DAY - now;

// The Ring of Nine Swords ---------------------------------------------------------
/** Those who step into the ring, bout by bout. */
export interface Rival {
  name: string;
  style: string;
  /** Which of the eight cultivators they look like, and what they fight with. */
  kind: string;
  /** Stages above the challenger. */
  over: number;
}
const FAMILY = ['Su', 'Wei', 'Murong', 'Gu', 'Ye', 'Shangguan', 'Lu', 'Nangong', 'Pei', 'Xie', 'Ouyang', 'Qin', 'Jiang', 'Mo', 'Tang', 'Hua'];
const GIVEN = ['Yichen', 'Ruoxi', 'Tianhe', 'Lanyin', 'Feng', 'Baiyu', 'Chengying', 'Qingshan', 'Yuelan', 'Wuji', 'Hanxiang', 'Zhao', 'Liuyun', 'Suyin', 'Jinghong', 'Xuan'];
const FAME = ['of the Broken Bridge', 'who owes nobody', 'of the Ninth Rain', 'the Late', 'of Two Mountains', 'who never bows first', 'of the Empty Sleeve', 'the Patient', 'of the Red Door', 'who was here last year', 'of the Long Way Round', 'the Quiet'];
/** Bouts that make a full round. Whoever wins them all can go on, and every one after that is harder. */
export const BOUTS = 9;
export function rivalOf(week: number, n: number): Rival {
  const rng = new Rng(week * 977 + n * 131 + 5), pick = <T>(l: readonly T[]) => l[Math.floor(rng.next() * l.length)];
  const kind = Math.floor(hash2(week, 41) * 8 + n * 3) % 8;
  // Nobody in one week shares a family or a fame with anybody else among the first nine.
  const [family, fame] = [Math.floor(hash2(week, 43) * FAMILY.length), Math.floor(hash2(week, 47) * FAME.length)];
  return { name: `${FAMILY[(family + n * 7) % FAMILY.length]} ${pick(GIVEN)}`, style: FAME[(fame + n * 5) % FAME.length], kind: `duel${kind}`, over: n <= 3 ? n - 3 : n <= BOUTS ? Math.floor((n - 3) / 2) : 3 + (n - BOUTS) };
}
/** What a bout pays the first time it is won in a week. */
export const boutPay = (n: number, level: number): Cost => ({ stone: Math.round(30 * Math.pow(1.17, Math.min(level, 40)) * (n % 3 ? 1 : 2)), ...(n % 3 ? {} : { skyjade: 1 }), ...(n === BOUTS ? { peach: 1 } : {}) });
/** What the best of a week are given when it is over. */
export const RANKS: [from: number, title: string, pay: Cost][] = [
  [1, 'swordsaint', { skyjade: 12, riftshard: 6, peach: 3 }],
  [3, 'ninth', { skyjade: 7, riftshard: 3, peach: 2 }],
  [10, '', { skyjade: 3, peach: 1 }],
];
export const prizeOf = (rank: number) => RANKS.find(([n]) => rank <= n) ?? null;
/** The hero each of the eight styles belongs to. */
export const duelist = (i: number) => HEROES[i >> 2][i & 3];

// The colossus ---------------------------------------------------------------------
export interface Colossus {
  kind: string;
  name: string;
  line: string;
}
/** Under the Aurora Ice, one after another, week by week. */
export const COLOSSI: Colossus[] = [
  { kind: 'titanstone', name: 'Buzhou, the Mountain That Fell', line: 'It held up the north-west corner of the sky, once.' },
  { kind: 'titanshell', name: 'Ao Ling, the Shore That Swims', line: 'Four pillars were cut from its legs. It has grown new ones.' },
  { kind: 'titanhorn', name: 'Kui, the Drum of the North', line: 'Its hide makes thunder. It would like to keep it.' },
];
export const colossusOf = (week: number) => COLOSSI[week % COLOSSI.length];
/** Where it lies: open snow, far from the frozen wave, from every chest and from every pack. */
export const LAIR = { x: -1355, z: -1790 };
/** Its strength is counted in blows, each as hard as whoever deals it can strike. So the weak do as much as the strong. This much for the first who come, and this much more for everybody who has been in the realm lately. */
export const [HIDE, HIDE_EACH] = [1400, 1100];
export const poolOf = (souls: number) => HIDE + HIDE_EACH * Math.min(60, Math.max(1, souls));
/** Nobody can say more in one breath than this. */
export const MOST = 60;
/** From this many blows on somebody has had a hand in it. */
export const SHARE = 60;
export const colossusPay = (level: number, share: number): Cost => ({ stone: Math.round(160 * Math.pow(1.17, Math.min(level, 40)) * (1 + Math.min(1, share))), skyjade: 6 + Math.round(6 * Math.min(1, share)), riftshard: level >= 16 ? 4 : 1, peach: 2 });

// Titles ----------------------------------------------------------------------------
export interface Title { id: string; name: string; how: string }
export const TITLES: Title[] = [
  { id: 'jobs', name: 'Friend of the Board', how: 'Finish all three jobs on seven days' },
  { id: 'bells', name: 'Bell-Ringer', how: 'Clear floor 30 of the Frozen Pagoda' },
  { id: 'ring', name: 'Sword of the Ring', how: 'Win nine bouts in one week' },
  { id: 'colossus', name: 'Colossus-Feller', how: 'Help to bring down a colossus' },
  { id: 'ninth', name: 'One of the Nine Swords', how: 'End a week among the first three of the ring' },
  { id: 'swordsaint', name: 'Sword Saint', how: 'End a week as the first of the ring' },
  { id: 'keeper', name: 'Keeper of the Last Gate', how: 'Finish the story of the upper heavens' },
  { id: 'reborn', name: 'The Twice-Born', how: 'Begin a second life' },
];
export const titleOf = (id: string) => TITLES.find((t) => t.id === id) ?? null;
