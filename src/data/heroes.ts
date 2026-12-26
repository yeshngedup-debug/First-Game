import type { FigureId } from '../entities/figure';
import type { Arm } from '../entities/parts';

/** Somebody one can be: how they look, what they were taught to fight with, and the one thing nobody else can do. */
export interface Hero {
  id: FigureId;
  name: string;
  title: string;
  /** The weapon they grew up with. In their own hands it hits harder. */
  arm: Arm;
  line: string;
  gift: string;
  say: string;
}
const MEN: Hero[] = [
  { id: 'cloud', name: 'Cloud', title: 'The Wandering Sword', arm: 'sword', line: 'Light feet, a long blade, and an answer for everything.', gift: 'Drifting Cloud', say: 'The first blow after a dodge is always a critical one.' },
  { id: 'night', name: 'Night', title: 'The Wild Sabre', arm: 'sabre', line: 'Slow to start and very hard to stop.', gift: 'Black Heart', say: 'Below 40% health, attack is 30% higher.' },
  { id: 'blade', name: 'Storm', title: 'The Dragon Spear', arm: 'spear', line: 'Nobody comes closer than the length of his spear.', gift: 'Following Wind', say: 'Runs 12% faster, and dodges again 30% sooner.' },
  { id: 'tiger', name: 'Tiger', title: 'The Iron Fist', arm: 'fist', line: 'Fights where he can see the whites of their eyes.', gift: 'Iron Bones', say: 'Health is 12% higher, and every blow hurts 10% less.' },
];
const WOMEN: Hero[] = [
  { id: 'sister', name: 'Plum', title: 'The Twin Swallows', arm: 'twin', line: 'Two blades, and no pause between them.', gift: 'Plum Grace', say: 'Critical strikes come 10% more often.' },
  { id: 'ember', name: 'Ember', title: 'The Phoenix Dancer', arm: 'fan', line: 'Dances, and whatever stands near her burns.', gift: 'Phoenix Blood', say: 'Every enemy that falls gives back 5% of her health.' },
  { id: 'moon', name: 'Moon', title: 'The Frost Flute', arm: 'flute', line: 'Plays, and the world slows down to listen.', gift: 'Still Water', say: 'Spirit returns 35% faster.' },
  { id: 'falcon', name: 'Falcon', title: 'The Star Archer', arm: 'bow', line: 'Has already let go before anybody sees her.', gift: 'Far Sight', say: 'Attack is 18% higher against anybody more than 9 metres away.' },
];
/** Four brothers and four sisters, in the order of the numbers they are saved by. */
export const HEROES: [Hero[], Hero[]] = [MEN, WOMEN];
export const heroOf = (female: boolean, look: number) => HEROES[Number(female)][look] ?? HEROES[Number(female)][0];
/** How much harder a weapon hits in the hands that grew up with it. */
export const KINSHIP = 1.12;
