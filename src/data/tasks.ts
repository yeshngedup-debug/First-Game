import { hash2 } from '../core/math';
import { CAMPS, SHRINES } from '../world/layout';
import { BEASTS, ITEMS, payFor, WORTH, type Cost } from './content';

/** A small job off the board of a sect. */
export interface Task {
  kind: 'hunt' | 'gather' | 'deliver';
  /** The beast, what grows, or the goods. */
  id: string;
  n: number;
  got: number;
  done: boolean;
  /** The waystone the goods are waited for at. */
  to?: string;
}
export const TASKS = 3;
/** What the sect is known for a little more, with each job done. */
export const TASK_FAME = 5;
/** Every seventh full day the elders open the better chest. */
export const GOOD_DAY = 7;

/** What can be picked, how much of it is asked for, and from which level on. */
const PICK: [id: string, n: number, from: number][] = [['herb', 8, 0], ['bamboo', 6, 0], ['ore', 6, 1], ['lotus', 4, 3], ['soullily', 3, 9]];
/** Goods somebody waits for, from which level on. */
const GOODS: [id: string, from: number][] = [['herb', 0], ['bamboo', 0], ['ore', 1], ['tusk', 3], ['core', 2], ['lotus', 4], ['foxfire', 6], ['feather', 9], ['marrow', 11], ['ember', 14], ['demon', 14], ['yinpearl', 18], ['hellchain', 22]];

/** The day somebody is living through, by the clock on their own wall. */
export const today = (now: number) => Math.floor((now / 60_000 - new Date(now).getTimezoneOffset()) / 1440);

/** The three jobs of a day: something to hunt, something to pick, something to carry. The same day and the same strength always bring the same ones. */
export function drawTasks(day: number, level: number, awake: string[]): Task[] {
  const roll = (k: number) => hash2(day * 7 + k, 911 + (level >> 2));
  const of = <T>(l: T[], k: number) => l[Math.floor(roll(k) * l.length) % l.length];
  let near = CAMPS.filter((c) => c.lv[0] <= level + 1 && c.lv[1] >= level - 3);
  // Whoever has outgrown them all hunts the strongest there are.
  if (!near.length) near = [...CAMPS].sort((a, b) => b.lv[1] - a.lv[1]).slice(0, 5);
  const prey = of([...new Set(near.map((c) => c.kind))], 1);
  const picks = PICK.filter((q) => level >= q[2]);
  const [plant, many] = of(picks.slice(-4), 2);
  // Never the thing that has to be picked today as well.
  const goods = GOODS.filter((q) => level >= q[1] && q[0] !== plant).slice(-5);
  const load = of(goods, 3)[0];
  const ways = awake.filter((id) => SHRINES.some((s) => s.id === id));
  // The village only when nothing else is awake.
  const far = ways.filter((id) => id !== 'village');
  return [
    { kind: 'hunt', id: prey, n: BEASTS[prey].hp >= 3.5 ? 2 : BEASTS[prey].hp >= 2 ? 3 : 5, got: 0, done: false },
    { kind: 'gather', id: plant, n: many, got: 0, done: false },
    { kind: 'deliver', id: load, n: WORTH[load] > 40 ? 2 : WORTH[load] > 15 ? 3 : 5, got: 0, done: false, to: of(far.length ? far : ['village'], 4) },
  ];
}

/** Stones for one job. Goods that are handed over are paid for on top. */
export const taskPay = (t: Task, level: number) => Math.round(25 * Math.pow(1.17, level)) + (t.kind === 'deliver' ? Math.round(payFor(t.id) * t.n * 1.5) : 0);
/** How much of a stage's qi one job is worth. */
export const TASK_QI = 0.08;
/** What the elders put in the chest when all three are done. */
export const dayChest = (level: number, days: number): Cost => {
  const good = days % GOOD_DAY === 0;
  return { healPill: 2, qiPill: good ? 3 : 1, ...(level >= 8 || good ? { skyjade: good ? 3 : 1 } : {}), ...(level >= 20 ? { riftshard: good ? 3 : 1 } : {}) };
};

const place = (id: string) => SHRINES.find((s) => s.id === id)?.name ?? 'Jade Hollow';

/** What it says on the slip of paper. */
export const taskName = (t: Task) => (t.kind === 'hunt' ? `Hunt ${t.n}: ${BEASTS[t.id].name}` : t.kind === 'gather' ? `Gather ${t.n}: ${ITEMS[t.id].name}` : `Bring ${t.n} to ${place(t.to!)}: ${ITEMS[t.id].name}`);
export const taskText = (t: Task) => (t.kind === 'hunt' ? 'The roads are not safe while these hunt beside them.'
  : t.kind === 'gather' ? `The stores are low. Whatever you pick today counts, and stays yours.`
    : `Somebody waits by the ${place(t.to!)} waystone. The goods are paid for on the spot.`);
export const taskValid = (v: unknown): v is Task => {
  const t = v as Task;
  return !!t && typeof t === 'object' && ((t.kind === 'hunt' && Object.hasOwn(BEASTS, t.id)) || ((t.kind === 'gather' || t.kind === 'deliver') && Object.hasOwn(ITEMS, t.id)))
    && Number.isFinite(t.n) && t.n > 0 && t.n < 100 && Number.isFinite(t.got) && (t.kind !== 'deliver' || SHRINES.some((s) => s.id === t.to));
};
