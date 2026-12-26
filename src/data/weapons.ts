import type { Arm } from '../entities/parts';
import type { Cost } from './content';

/** What all weapons of a kind have in common. */
export interface School {
  name: string;
  /** How one fights with it, and how one flies on it. */
  way: string;
  ride: string;
  icon: string;
}
export const SCHOOLS: Record<Arm, School> = {
  sword: { name: 'Sword', way: 'Quick cuts and a long lunge. It has an answer to everything.', ride: 'Rides standing on the blade.', icon: 'sword' },
  sabre: { name: 'Sabre', way: 'Few blows, wide and heavy. The last one breaks the ground.', ride: 'Surfs on the broad of it, low and wide.', icon: 'sabre' },
  spear: { name: 'Spear', way: 'Thrusts from further off than anybody can answer.', ride: 'Balances on the shaft on one foot.', icon: 'spear' },
  fist: { name: 'Gauntlets', way: 'The fastest of all, and at arm’s length.', ride: 'Stands with folded arms on a cloud of thunder.', icon: 'fist' },
  twin: { name: 'Twin swords', way: 'Two cuts to every blow, spinning through a crowd.', ride: 'Skates, one blade under each foot.', icon: 'twin' },
  fan: { name: 'War fans', way: 'Sweeps of fire that reach everybody in front.', ride: 'Flies on two wings of fire.', icon: 'fan' },
  flute: { name: 'Flute', way: 'Waves of sound from afar. Whoever hears them slows down.', ride: 'Sits in the crescent of the moon and plays.', icon: 'flute' },
  bow: { name: 'Bow', way: 'Arrows of starlight. Best with a lot of ground in between.', ride: 'Kneels on an arrow as long as a boat.', icon: 'bow' },
};
export const KINDS = Object.keys(SCHOOLS) as Arm[];

export interface Weapon {
  id: string;
  arm: Arm;
  tier: 1 | 2 | 3;
  name: string;
  note: string;
  /** The colour of its light. Without one it shines in that of its bearer's realm. */
  hue: string;
  /** From which level on it can be forged, how high the forge of the sect has to be, and what it takes. */
  level: number;
  hall: number;
  cost: Cost;
  atk: number;
  crit: number;
}
type Row = [name: string, note: string, hue: string];
const LIST: Record<Arm, [Row, Row, Row]> = {
  sword: [
    ['Drifting Cloud', 'Plain steel and a cloud for a guard. Many have begun with less.', ''],
    ['Winter’s Mirror', 'So clear that it shows whoever is about to be cut.', '#a8e4ff'],
    ['Ninefold Sun', 'Nine suns were beaten into it, one after another.', '#ffd05c'],
  ],
  sabre: [
    ['Moon Cleaver', 'Broad as a door, with an edge at only one end of the argument.', '#ffb454'],
    ['Ghost Gate', 'The rings on its back sound a little before it falls.', '#7ff0b4'],
    ['Golden Dragon', 'The dragon on the guard has never been seen to blink.', '#ffcf4a'],
  ],
  spear: [
    ['Dragon’s Tongue', 'The first thing anybody ever learns about a spear is how long it is.', '#6fc4ff'],
    ['Crescent Halberd', 'A point for those in front, and a moon for those beside.', '#c8d4ff'],
    ['Azure Dragon', 'It leans towards the sea when nobody holds it.', '#4fe0e8'],
  ],
  fist: [
    ['Tiger Claws', 'Four claws to a hand. No tiger was asked.', '#ffb03a'],
    ['Mountain Seals', 'Whoever is struck by them can read the seal for life.', '#7fe0a0'],
    ['Vajra', 'Thunder, cast in gold and made to fit.', '#ffe07a'],
  ],
  twin: [
    ['Plum Swallows', 'A pair. They have never been sold apart.', '#ff9ab4'],
    ['Butterfly Dance', 'Short, curved, and gone again before it is over.', '#8fd4ff'],
    ['Crimson Cranes', 'Red for the one hand, and red for the other.', '#ff5a5a'],
  ],
  fan: [
    ['Phoenix', 'Closed it is a rod of iron. Open it is worse.', '#ff8a3a'],
    ['Peacock', 'A hundred eyes, and all of them look at you.', '#4fe0b0'],
    ['Sun Crow', 'Carries a little of the fire that went out with the nine suns.', '#ffc83a'],
  ],
  flute: [
    ['Moonlit Jade', 'Cold to the lips. The first note is always the hardest.', '#b8ccff'],
    ['Purple Bamboo', 'Cut in the ghost forest, where the wind had already practised.', '#c89aff'],
    ['Frozen Dragon', 'It breathes in by itself.', '#8ff0ff'],
  ],
  bow: [
    ['Falcon', 'Horn, sinew, and somebody’s patience.', '#7df0c0'],
    ['Crescent Moon', 'Strung with light. It makes no sound at all.', '#cfd8ff'],
    ['Vermilion Bird', 'Its arrows know the way to the sun, and take it.', '#ff7a4a'],
  ],
};
/** What each kind is made of, besides stone and ore: first what a master piece needs, then what a treasure does. */
const STUFF: Record<Arm, [Cost, Cost]> = {
  sword: [{ core: 12, feather: 6 }, { ember: 14, riftshard: 3 }],
  sabre: [{ core: 12, tusk: 16 }, { hellchain: 9, riftshard: 3 }],
  spear: [{ bamboo: 30, feather: 9 }, { feather: 26, riftshard: 4 }],
  fist: [{ tusk: 22, marrow: 4 }, { hellchain: 8, marrow: 16 }],
  twin: [{ core: 10, lotus: 9 }, { yinpearl: 9, riftshard: 3 }],
  fan: [{ foxfire: 14, bamboo: 16 }, { ember: 18, feather: 20 }],
  flute: [{ bamboo: 26, marrow: 5 }, { yinpearl: 10, marrow: 14 }],
  bow: [{ bamboo: 22, feather: 10 }, { feather: 28, ember: 10 }],
};
export const WEAPONS: Weapon[] = KINDS.flatMap((arm) =>
  LIST[arm].map(([name, note, hue], i): Weapon => ({
    id: `${arm}${i + 1}`, arm, tier: (i + 1) as 1 | 2 | 3, name, note, hue,
    level: [0, 8, 20][i], hall: [0, 1, 3][i],
    cost: i ? { stone: [0, 900, 5200][i], ore: [0, 34, 80][i], ...STUFF[arm][i - 1], ...(i > 1 && { skyjade: 3 }) } : { stone: 160, ore: 12 },
    atk: [1, 1.1, 1.22][i], crit: [0, 0.03, 0.06][i],
  })));
const byId = new Map(WEAPONS.map((w) => [w.id, w]));
export const weaponOf = (id: string) => byId.get(id) ?? WEAPONS[0];
export const isWeapon = (id: unknown): id is string => typeof id === 'string' && byId.has(id);
