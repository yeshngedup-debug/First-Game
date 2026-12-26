import type { ActName } from '../entities/humanoid';
import type { Arm } from '../entities/parts';
import { SKILLS, type Skill } from './content';

/**
 * One blow of a chain. `hits`: when it lands, once or several times. `roll`: how the edge is held, and `dir` which way it goes round.
 * `r`: how far it reaches. `way`: all round, along a line, down into the ground, everything before it, or something that is let fly.
 */
export interface Blow {
  act: ActName;
  dur: number;
  hits: number[];
  mult: number;
  roll: number;
  dir: 1 | -1;
  r: number;
  way?: 'round' | 'point' | 'slam' | 'cone' | 'shot';
  /** How many are let fly at once. */
  n?: number;
}
const b = (act: ActName, dur: number, hits: number | number[], mult: number, r: number, way?: Blow['way'], roll = 0, dir: 1 | -1 = 1, n = 1): Blow => ({ act, dur, hits: Array.isArray(hits) ? hits : [hits], mult, roll, dir, r, way, n });
/** What a held button does, for each kind of weapon: blows that lead into one another. */
export const CHAINS: Record<Arm, Blow[]> = {
  sword: [b('slash1', 0.38, 0.34, 1, 3, undefined, 0.25), b('slash2', 0.38, 0.34, 1.08, 3, undefined, -0.3, -1), b('slash4', 0.54, 0.44, 1.3, 3.5, 'round', 0.05), b('slash5', 0.46, 0.4, 1.55, 5.4, 'point'), b('slash3', 0.62, 0.5, 2.4, 3.8, 'slam', 1.35)],
  sabre: [b('slash1', 0.62, 0.42, 1.7, 3.7, undefined, 0.75), b('slash2', 0.58, 0.4, 1.6, 3.7, undefined, -0.7, -1), b('slash3', 0.74, 0.46, 2.2, 4.3, 'round', 0.08), b('slash4', 0.9, 0.56, 3.4, 4.6, 'slam', 1.4)],
  spear: [b('slash1', 0.36, 0.4, 1, 5.4, 'point'), b('slash2', 0.44, 0.42, 1.15, 4.3, undefined, 0.12), b('slash3', 0.4, 0.4, 1.2, 4.3, undefined, 1.25, -1), b('slash4', 0.6, 0.44, 1.6, 4.7, 'round', 0.1), b('slash5', 0.62, 0.48, 2.35, 7, 'point')],
  fist: [b('slash1', 0.26, 0.4, 0.8, 2.6, 'cone'), b('slash2', 0.26, 0.4, 0.8, 2.6, 'cone', 0, -1), b('slash3', 0.34, 0.42, 1.15, 2.7, undefined, 1.3), b('slash4', 0.46, 0.46, 1.45, 3.2, 'round', 0.12), b('slash5', 0.56, 0.5, 2.2, 3.8, 'cone')],
  twin: [b('slash1', 0.36, [0.3, 0.55], 0.56, 3, undefined, 0.55), b('slash2', 0.36, [0.3, 0.55], 0.56, 3, undefined, -0.5, -1), b('slash3', 0.38, 0.42, 1.3, 3.2, undefined, 1.1), b('slash4', 0.6, [0.3, 0.5, 0.7], 0.6, 3.5, 'round', 0.1), b('slash5', 0.56, 0.48, 2, 5, 'point')],
  fan: [b('slash1', 0.42, 0.4, 0.95, 4.5, undefined, 0.2), b('slash2', 0.42, 0.4, 0.95, 4.5, undefined, -0.2, -1), b('slash3', 0.56, 0.45, 1.5, 4.4, 'round', 0.1), b('slash4', 0.5, 0.44, 1.5, 6.5, 'cone'), b('slash5', 0.66, 0.52, 2.3, 4, 'slam', 1.3)],
  flute: [b('slash1', 0.44, 0.38, 0.95, 17, 'shot', 0.2), b('slash2', 0.44, 0.38, 0.95, 17, 'shot', -0.2, -1), b('slash3', 0.66, [0.35, 0.6], 0.85, 22, 'shot', 0, 1, 2), b('slash4', 0.7, 0.5, 2, 15, 'shot')],
  bow: [b('slash1', 0.5, 0.56, 1.05, 32, 'shot'), b('slash2', 0.5, 0.56, 1.05, 32, 'shot'), b('slash3', 0.62, 0.57, 0.72, 28, 'shot', 0, 1, 3), b('slash4', 0.85, 0.7, 2.3, 40, 'shot')],
};
/** Which of them answers a blow that has just been turned. */
export const ANSWER: Record<Arm, number> = { sword: 3, sabre: 3, spear: 4, fist: 4, twin: 4, fan: 3, flute: 3, bow: 3 };
/** Weapons that strike from where they stand: nobody using one steps up to the enemy for it. */
export const RANGED: ReadonlySet<Arm> = new Set<Arm>(['flute', 'bow']);

export type Source = 'blade' | 'palm' | 'hand' | 'heart';
export interface Form { act: ActName; dur: number; at: number; from: Source; stage: number; up: number }
/** How each art is made: the movement, how long it takes, when it is let go, where the qi gathers, and how far the eye steps back and looks up to see it. */
export const FORMS: Record<string, Form> = {
  crescent: { act: 'sweep', dur: 0.62, at: 0.43, from: 'blade', stage: 0.6, up: 0.2 },
  rain: { act: 'summon', dur: 1.15, at: 0.69, from: 'blade', stage: 3, up: 2.6 },
  lotus: { act: 'bloom', dur: 0.95, at: 0.48, from: 'palm', stage: 1.6, up: 0.5 },
  array: { act: 'seal', dur: 0.85, at: 0.55, from: 'heart', stage: 1.4, up: 0 },
  palm: { act: 'press', dur: 1.3, at: 0.8, from: 'palm', stage: 5.5, up: 3.8 },
  thunder: { act: 'call', dur: 1.2, at: 0.56, from: 'blade', stage: 3, up: 2.4 },
  sever: { act: 'rend', dur: 1.05, at: 0.5, from: 'blade', stage: 2.4, up: 0.6 },
  dharma: { act: 'pray', dur: 1.6, at: 0.56, from: 'heart', stage: 1.5, up: 1.6 },
  domain: { act: 'plant', dur: 1.25, at: 0.49, from: 'blade', stage: 3.4, up: 1 },
  heaven: { act: 'cleave', dur: 2, at: 0.69, from: 'blade', stage: 5.5, up: 4 },
};
type ArtRow = [id: string, name: string, icon: string, desc: string, dur: number, at: number, from: Source, stage?: number, up?: number, cd?: number];
/** Every kind of weapon has six arts of its own. They are opened, paid for and moved in the same way, slot by slot. */
const ACTS: ActName[] = ['sweep', 'summon', 'bloom', 'seal', 'press', 'call'];
const own = (rows: ArtRow[]): Skill[] =>
  rows.map(([id, name, icon, desc, dur, at, from, stage = 1.6, up = 0.4, cd], i) => {
    FORMS[id] = { act: ACTS[i], dur, at, from, stage, up };
    const like = SKILLS[i];
    return { id, name, icon, desc, cost: like.cost, cd: cd ?? like.cd, level: like.level };
  });
const SIX: Record<Arm, Skill[]> = {
  sword: SKILLS.slice(0, 6),
  sabre: own([
    ['moonsplit', 'Moon Cleaver', 'crescent', 'A standing wave that runs along the ground and splits whatever is in its way.', 0.85, 0.46, 'blade', 1, 0.3, 4],
    ['whirl', 'Black Tiger Whirl', 'whirl', 'Three turns with the sabre at arm’s length. Nothing near is left out.', 1.25, 0.16, 'blade', 2, 0.6],
    ['shroud', 'Iron Shroud', 'shield', 'For eight seconds every blow hurts 40% less.', 0.8, 0.5, 'heart'],
    ['nightfall', 'Nightfall Leap', 'leap', 'Leaps to the enemy and lands on the edge.', 1.1, 0.56, 'blade', 2.4, 1.2, 14],
    ['ghosts', 'Hundred Ghosts', 'ghost', 'Drags everybody near towards the blade, and then the blade towards them.', 1.4, 0.75, 'blade', 3, 1],
    ['eclipse', 'Eclipse', 'eclipse', 'The moon goes dark and comes down as an edge forty paces long.', 1.7, 0.66, 'blade', 5, 3.4],
  ]),
  spear: own([
    ['fang', 'Dragon’s Fang', 'fang', 'One thrust that goes on for twelve metres.', 0.62, 0.48, 'blade', 0.8, 0.2],
    ['rising', 'Rising Dragon', 'rising', 'Hooks the enemy up into a pillar of wind.', 0.95, 0.45, 'blade', 2, 1.6],
    ['hundred', 'Hundred Spears', 'hundred', 'So many thrusts that nobody has ever counted them.', 1.15, 0.19, 'blade', 1.2, 0.3],
    ['banner', 'War Banner', 'banner', 'Plants the spear. For ten seconds you and your team strike 25% harder.', 0.9, 0.5, 'heart', 2, 1],
    ['charge', 'Dragon Charge', 'charge', 'Eighteen metres in one step, straight through everything.', 0.9, 0.25, 'blade', 1.4, 0.3, 16],
    ['azure', 'Azure Dragon', 'dragon', 'A dragon made of light leaves the point of the spear and eats its way ahead.', 1.5, 0.6, 'blade', 4.5, 2.4],
  ]),
  fist: own([
    ['clap', 'Thunderclap Fist', 'fist', 'Strikes the air so hard that it strikes back.', 0.7, 0.5, 'hand', 0.8, 0.2],
    ['steps', 'Thunder Step', 'bolt', 'Three blows on three enemies, with only lightning in between.', 0.9, 0.24, 'heart', 2, 0.6, 8],
    ['bell', 'Vajra Bell', 'bell', 'For six seconds a golden bell takes 70% of every blow.', 0.9, 0.5, 'heart', 1.6, 0.4, 16],
    ['stomp', 'Mountain Stomp', 'mountain', 'The ground stands up in rings.', 0.9, 0.56, 'heart', 2.4, 0.8, 14],
    ['fists', 'Hundred Fists', 'fists', 'Eight blows in the time of one, and then the one.', 1.5, 0.1, 'hand', 1.4, 0.3, 20],
    ['descent', 'White Tiger Descends', 'tiger', 'Up, and down again with a tiger of light on your back.', 1.3, 0.68, 'heart', 4, 2.6],
  ]),
  twin: own([
    ['swallows', 'Twin Swallows', 'swallows', 'Both blades fly out in a curve and come home.', 0.6, 0.42, 'blade', 1, 0.3, 4],
    ['plumstep', 'Plum Step', 'petal', 'Through them, and nothing left behind but petals.', 0.5, 0.26, 'heart', 1.2, 0.2, 7],
    ['petals', 'Falling Petals', 'flower', 'Petals fall for six seconds. Each has an edge.', 1, 0.5, 'palm', 2.4, 1],
    ['cuts', 'Thousand Cuts', 'cuts', 'For a moment you are on every side of them at once.', 1.3, 0.08, 'blade', 2, 0.5],
    ['cross', 'Crane Cross', 'crane', 'Two waves crossed, and a crane between them.', 1, 0.58, 'blade', 3, 1, 18],
    ['shadows', 'Nine Shadows', 'shadows', 'Nine of you, and every one of them is armed.', 1.4, 0.5, 'heart', 3.4, 1.2],
  ]),
  fan: own([
    ['feathers', 'Phoenix Feathers', 'feather', 'Seven burning feathers that look for somebody.', 0.7, 0.44, 'blade', 1, 0.4, 4],
    ['ring', 'Ring of Embers', 'ring', 'Two turns, and the fire keeps on turning outwards.', 1.05, 0.46, 'blade', 2.2, 0.6],
    ['tornado', 'Fire Tornado', 'tornado', 'A whirl of flame that walks through the enemy for five seconds and holds them.', 1, 0.44, 'palm', 3, 1.6],
    ['skyfire', 'Burning Sky', 'meteor', 'Twelve stars that had been up there long enough.', 1.05, 0.5, 'blade', 3.6, 2.6],
    ['nirvana', 'Nirvana', 'nirvana', 'Burns down and gets up again: a third of your health returns, and everybody near pays for it.', 1.4, 0.62, 'heart', 2.4, 1, 26],
    ['phoenix', 'Vermilion Flight', 'phoenix', 'A phoenix opens its wings and goes straight ahead.', 1.4, 0.6, 'heart', 4.6, 2.4],
  ]),
  flute: own([
    ['moonrings', 'Cold Moon', 'moon', 'Two notes that go out in rings and slow whoever they meet.', 0.8, 0.35, 'blade', 1.4, 0.4, 5],
    ['chains', 'Frost Chains', 'chains', 'Binds up to six enemies where they stand.', 0.9, 0.5, 'palm', 2.2, 0.8, 11],
    ['melody', 'Snow Melody', 'note', 'For eight seconds it snows around you. You and your team heal in it, and enemies slow down.', 1.2, 0.5, 'blade', 2.4, 0.8, 22],
    ['echo', 'Echo of the Zither', 'zither', 'Leaves a note standing in the air. For nine seconds it plays on by itself.', 0.9, 0.55, 'palm', 2, 0.8],
    ['moonfall', 'Moonfall', 'eclipse', 'Brings the moon down.', 1.5, 0.76, 'blade', 5.5, 3.8],
    ['river', 'Frozen River', 'frost', 'A river that was never there freezes over, all at once, with teeth.', 1.2, 0.5, 'blade', 3.6, 1.2],
  ]),
  bow: own([
    ['pierce', 'Piercing Star', 'arrow', 'One arrow, and it does not stop for anybody.', 0.9, 0.64, 'hand', 1, 0.2, 4],
    ['retreat', 'Falcon’s Retreat', 'retreat', 'Leaps back out of reach, and leaves three arrows where you stood.', 0.7, 0.47, 'hand', 1.2, 0.3, 7],
    ['snare', 'Vine Snare', 'vine', 'Vines out of the ground hold everybody they find.', 0.9, 0.55, 'hand', 2, 0.6],
    ['starrain', 'Star Rain', 'rain', 'Shoots at the sky. The sky shoots back at somebody else.', 1, 0.55, 'hand', 3.4, 2.6],
    ['hunter', 'Falcon Spirit', 'bird', 'A falcon of light hunts for you for ten seconds.', 1.1, 0.56, 'palm', 2, 1.2],
    ['suns', 'Nine Suns', 'suns', 'Nine arrows for nine suns. There is only one left up there.', 1.8, 0.72, 'hand', 4.6, 2.6],
  ]),
};
const ALL = Object.fromEntries(Object.entries(SIX).map(([arm, six]) => [arm, [...six, ...SKILLS.slice(6)]])) as Record<Arm, Skill[]>;
/** The ten arts of whoever carries such a weapon: six of its own, and the four greater ones everybody comes to. */
export const artsOf = (arm: Arm) => ALL[arm];
