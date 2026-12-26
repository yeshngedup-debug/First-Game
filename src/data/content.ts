/** Everything a designer would tune: realms, items, skills, beasts, buildings, partners. */
import type { FigureId } from '../entities/figure';

export const STAGES = ['Early', 'Middle', 'Late', 'Peak'] as const;

export interface Realm {
  name: string;
  color: string;
  pill: string | null;
  unlock: string;
  bolts: number;
}
export const REALMS: Realm[] = [
  { name: 'Qi Condensation', color: '#9fe0c4', pill: 'foundationPill', unlock: 'Cloud Step: {jump} twice, then hold it to glide.', bolts: 0 },
  { name: 'Foundation Establishment', color: '#7fd0f0', pill: 'goldenPill', unlock: 'Flight. Press {fly}, and what you fight with will carry you.', bolts: 14 },
  { name: 'Golden Core', color: '#f3c55b', pill: 'nascentPill', unlock: '{art8}, and flight no longer drains spirit.', bolts: 20 },
  { name: 'Nascent Soul', color: '#d99cf0', pill: 'soulPill', unlock: 'Heaven-Toppling Palm.', bolts: 26 },
  { name: 'Soul Formation', color: '#a8ec7c', pill: 'voidPill', unlock: '{art16}, and you fly at twice your old speed.', bolts: 32 },
  { name: 'Void Refinement', color: '#a99cff', pill: 'unityPill', unlock: 'Void Step. {fly} no longer calls your weapon: it carries you through space itself, and your blows cut space.', bolts: 36 },
  { name: 'Body Integration', color: '#5fe0c0', pill: 'vastPill', unlock: 'Dharma Form: a golden body as tall as a gate tower.', bolts: 42 },
  { name: 'Great Ascension', color: '#ffb45c', pill: 'stormPill', unlock: 'Sword Domain. Inside it, time answers to you.', bolts: 49 },
  { name: 'Tribulation Transcendence', color: '#8fc4ff', pill: 'immortalPill', unlock: 'You have become the storm: thunder falls wherever your Void Step ends.', bolts: 64 },
  { name: 'True Immortal', color: '#fff3c9', pill: null, unlock: 'One Sword Opens Heaven. The ninefold sky is yours.', bolts: 81 },
];
/** From this realm on space is a thing that can be stepped through and cut. */
export const VOID = 5;
/** Metres one Void Step carries, by realm. */
export const STEP = [0, 0, 0, 0, 0, 80, 100, 125, 155, 190];
export const MAX_LEVEL = REALMS.length * 4 - 1;
/** How strong somebody is, in words. Past the last realm there are none left. */
export const rankOf = (level: number) => (level > MAX_LEVEL ? `${REALMS[REALMS.length - 1].name}, and beyond` : `${REALMS[level >> 2].name}, ${STAGES[level & 3]}`);

export const qiNeed = (level: number) => Math.round(60 * Math.pow(1.52, level));
export const hpFor = (level: number) => 110 * Math.pow(1.26, level);
export const atkFor = (level: number) => 12 * Math.pow(1.25, level);
export const spiritFor = (level: number) => 80 + level * 9;

export interface Item {
  name: string;
  color: string;
  icon: string;
  desc: string;
  pill?: boolean;
}
export const ITEMS: Record<string, Item> = {
  stone: { name: 'Spirit Stone', color: '#8fe3d0', icon: 'gem', desc: 'Crystallised qi. Currency of every sect.' },
  herb: { name: 'Spirit Herb', color: '#8ed081', icon: 'leaf', desc: 'Grows where qi pools. The base of most pills.' },
  bamboo: { name: 'Iron Bamboo', color: '#6fae6b', icon: 'bamboo', desc: 'Building timber from the Whispering Bamboo.' },
  ore: { name: 'Black Jade Ore', color: '#8c9bc0', icon: 'ore', desc: 'Dense ore for halls and swords.' },
  lotus: { name: 'Mirror Lotus', color: '#f2b4cf', icon: 'flower', desc: 'Blooms only on still water: Mirror Lake and the sky isles.' },
  core: { name: 'Beast Core', color: '#f0b260', icon: 'orb', desc: 'The condensed cultivation of a spirit beast.' },
  tusk: { name: 'Stonetusk', color: '#dcc9a4', icon: 'tusk', desc: 'From the boars of the Whispering Bamboo.' },
  foxfire: { name: 'Foxfire', color: '#ff9a5a', icon: 'flame', desc: 'Still burning. Taken from maple foxes.' },
  feather: { name: 'Storm Feather', color: '#a8c8ff', icon: 'feather', desc: 'Shed by cranes around the pillars and the sky isles.' },
  marrow: { name: 'Frost Marrow', color: '#bfe6ff', icon: 'snow', desc: 'From the apes of the Frostjade Range.' },
  ember: { name: 'Ember Heart', color: '#ff6a3c', icon: 'heart', desc: 'The slow furnace inside an ember tortoise.' },
  demon: { name: 'Demon Core', color: '#d0447a', icon: 'orb', desc: 'Dropped by invading demons. Handle briefly.' },
  yinpearl: { name: 'Yin Pearl', color: '#a8d6d0', icon: 'orb', desc: 'Cold as a well. Held in the mouths of hopping corpses and ghost brides.' },
  hellchain: { name: 'Hellforged Link', color: '#c08a5a', icon: 'ore', desc: 'From the chains of Ox-Head and Horse-Face. It pulls towards the ground a little harder than it should.' },
  riftshard: { name: 'Rift Shard', color: '#a99cff', icon: 'gem', desc: 'A splinter of broken space. Generals, asuras and their war bands carry them.' },
  skyjade: { name: 'Sky Jade', color: '#c9fff0', icon: 'gem', desc: 'Found only on the floating isles.' },
  soullily: { name: 'Soul Lily', color: '#d6e6ff', icon: 'flower', desc: 'The one white lily in a field of red. Cloudharbour pays well for it.' },
  peach: { name: 'Immortal Peach', color: '#ffb09a', icon: 'peach', desc: 'Restores all health and spirit, and a little qi. From the Jade Pools and the hidden valley.' },
  healPill: { name: 'Mending Pill', color: '#8ed081', icon: 'pill', pill: true, desc: 'Restores 45% of your health.' },
  qiPill: { name: 'Qi Gathering Pill', color: '#7fd0f0', icon: 'pill', pill: true, desc: 'Grants a quarter of the qi your stage needs.' },
  foundationPill: { name: 'Foundation Pill', color: '#7fd0f0', icon: 'pill', pill: true, desc: 'Needed to break into Foundation Establishment.' },
  goldenPill: { name: 'Golden Core Pill', color: '#f3c55b', icon: 'pill', pill: true, desc: 'Needed to form a Golden Core.' },
  nascentPill: { name: 'Nascent Soul Pill', color: '#d99cf0', icon: 'pill', pill: true, desc: 'Needed to birth a Nascent Soul.' },
  soulPill: { name: 'Soul Formation Pill', color: '#f08a70', icon: 'pill', pill: true, desc: 'Needed for Soul Formation.' },
  voidPill: { name: 'Void Pill', color: '#a99cff', icon: 'pill', pill: true, desc: 'Needed for Void Refinement. It is not quite in the bottle.' },
  unityPill: { name: 'Unity Pill', color: '#5fe0c0', icon: 'pill', pill: true, desc: 'Needed to make body and soul one, in Body Integration.' },
  vastPill: { name: 'Great Vehicle Pill', color: '#ffb45c', icon: 'pill', pill: true, desc: 'Needed for Great Ascension.' },
  stormPill: { name: 'Nine Thunders Pill', color: '#8fc4ff', icon: 'pill', pill: true, desc: 'Needed for Tribulation Transcendence. It hums.' },
  immortalPill: { name: 'Immortal Pill', color: '#fff3c9', icon: 'pill', pill: true, desc: 'Needed for the last tribulation, and the longest.' },
};
export type Cost = Record<string, number>;

/** What a thing is worth at the market, in spirit stones. Merchants pay less and ask more. */
export const WORTH: Record<string, number> = { herb: 4, bamboo: 5, ore: 9, tusk: 10, core: 11, lotus: 14, foxfire: 16, feather: 24, marrow: 32, soullily: 42, ember: 46, demon: 52, yinpearl: 60, hellchain: 85, riftshard: 170, peach: 90, skyjade: 140, healPill: 14, qiPill: 40 };
/** 0 common, 1 worth a look, 2 precious: how much is made of it when it falls to somebody. */
export const rarity = (id: string) => (ITEMS[id]?.pill || (WORTH[id] ?? 0) >= 60 ? 2 : (WORTH[id] ?? 0) >= 15 ? 1 : 0);
export const payFor = (id: string) => Math.max(1, Math.floor(WORTH[id] * 0.6));
export const askFor = (id: string) => Math.ceil(WORTH[id] * 1.9);
/** What the stalls may have. A handful is out each day. */
export const WARES = ['herb', 'bamboo', 'ore', 'tusk', 'core', 'lotus', 'foxfire', 'feather', 'marrow', 'ember', 'healPill', 'qiPill'];
/** Where the sky ships sail, by waystone, and the fare. */
export const PASSAGES: [string, number, string][] = [
  ['ghost', 40, 'A short sail west. The crew will not go ashore.'],
  ['sand', 60, 'East along the cliffs, to the dunes and the bones.'],
  ['sun', 90, 'Leave at night, arrive at sunrise. Bring a hat.'],
  ['penglai', 260, 'The isle of the immortals. Most captains have never found it. This one has, once.'],
];

export interface Recipe {
  id: string;
  make: number;
  cost: Cost;
  hall: number;
}
export const RECIPES: Recipe[] = [
  { id: 'healPill', make: 2, cost: { herb: 2 }, hall: 1 },
  { id: 'qiPill', make: 1, cost: { herb: 3, core: 1 }, hall: 1 },
  { id: 'foundationPill', make: 1, cost: { herb: 5, core: 4, tusk: 2 }, hall: 1 },
  { id: 'goldenPill', make: 1, cost: { foxfire: 5, lotus: 3, core: 8 }, hall: 2 },
  { id: 'nascentPill', make: 1, cost: { marrow: 6, feather: 4, lotus: 4 }, hall: 2 },
  { id: 'soulPill', make: 1, cost: { ember: 6, demon: 8, marrow: 4 }, hall: 3 },
  { id: 'voidPill', make: 1, cost: { demon: 16, yinpearl: 6, skyjade: 3 }, hall: 3 },
  { id: 'unityPill', make: 1, cost: { yinpearl: 14, hellchain: 6, marrow: 12 }, hall: 3 },
  { id: 'vastPill', make: 1, cost: { hellchain: 14, riftshard: 4, ember: 18 }, hall: 3 },
  { id: 'stormPill', make: 1, cost: { riftshard: 10, feather: 30, skyjade: 6 }, hall: 3 },
  { id: 'immortalPill', make: 1, cost: { riftshard: 20, demon: 60, skyjade: 9, peach: 3 }, hall: 3 },
];

export interface Skill {
  id: string;
  name: string;
  icon: string;
  cost: number;
  cd: number;
  level: number;
  desc: string;
}
/** In the order of their keys, which is the order they open in. */
export const SKILLS: Skill[] = [
  { id: 'crescent', name: 'Crescent Qi', icon: 'crescent', cost: 12, cd: 3, level: 0, desc: 'A wave of sword qi that passes through everything in its path.' },
  { id: 'rain', name: 'Thousand Sword Rain', icon: 'rain', cost: 26, cd: 9, level: 2, desc: 'Swords fall on the area around your target.' },
  { id: 'lotus', name: 'Frost Lotus', icon: 'frost', cost: 30, cd: 14, level: 5, desc: 'A lotus of ice opens under your enemies, holds them, and shatters.' },
  { id: 'array', name: 'Guardian Sword Array', icon: 'array', cost: 34, cd: 18, level: 8, desc: 'Swords orbit you for ten seconds, cutting whatever comes close.' },
  { id: 'palm', name: 'Heaven-Toppling Palm', icon: 'palm', cost: 48, cd: 24, level: 12, desc: 'A palm the size of a courtyard drops out of the sky.' },
  { id: 'thunder', name: 'Nine Heavens Thunder', icon: 'thunder', cost: 56, cd: 20, level: 16, desc: 'Nine bolts, one after another, each finding a new enemy and leaping to the next.' },
  { id: 'sever', name: 'Severing the Void', icon: 'sever', cost: 64, cd: 16, level: 20, desc: 'Cuts space open. Everything near is dragged to the wound before it closes.' },
  { id: 'dharma', name: 'Dharma Form', icon: 'dharma', cost: 90, cd: 60, level: 24, desc: 'For sixteen seconds a golden giant stands behind you and strikes whatever you strike.' },
  { id: 'domain', name: 'Sword Domain', icon: 'domain', cost: 110, cd: 48, level: 28, desc: 'Time slows for everyone but you, and swords rise out of the ground to finish it.' },
  { id: 'heaven', name: 'One Sword Opens Heaven', icon: 'heaven', cost: 160, cd: 70, level: 36, desc: 'One stroke, from one end of the sky to the other.' },
];

export type Body = 'wolf' | 'boar' | 'fox' | 'crane' | 'ape' | 'tortoise' | 'imp' | 'brute' | 'lord' | 'cultivator' | 'ox' | 'horse' | 'asura' | 'hound' | 'bat' | 'corpse' | 'bride' | 'tiger' | 'serpent' | 'spider' | 'scorpion' | 'golem' | 'deer' | 'hare' | 'panda' | 'buffalo' | 'dragon' | 'phoenix' | 'whitetiger' | 'guardian' | 'qilin' | 'duelist';
/**
 * How an attack lands: bite in front, charge along a line, slam around itself, a bolt, a sweep across everything before it, a hook that
 * drags its catch in, a leap that comes down on somebody, a dive out of the air, a whirl of blades, a storm of falling fire, and a call to the fallen.
 */
export type Move = 'bite' | 'charge' | 'slam' | 'bolt' | 'sweep' | 'hook' | 'leap' | 'dive' | 'whirl' | 'storm' | 'raise';
export interface Beast {
  name: string;
  body: Body;
  hp: number;
  atk: number;
  speed: number;
  reach: number;
  radius: number;
  windup: number;
  /** What it does most of the time. */
  move: Move;
  /** Other blows it knows, and how often it picks each of them. */
  mix?: [Move, number][];
  drops: [string, number, number, number][];
  flying?: boolean;
  demon?: boolean;
  scale?: number;
  /** Multiplies the colours of the body it shares with another beast. Above 1 it pales. */
  tint?: [number, number, number];
  /** Gives that body one colour in light and dark, and how strongly: fur can turn from red to white. */
  dye?: [string, number];
  /** Colour of its fires and its eyes, where they are not those of the body. */
  hue?: string;
  /** Bursts into fire a moment after it dies. */
  burst?: boolean;
  /** Colour of what it throws. */
  glow?: string;
  /** What it throws holds whoever it hits, for so many seconds. */
  snare?: number;
  /** Which blows it knows while it is whole, wounded, and close to its end, and what is said when it changes. */
  faces?: Move[][];
  turns?: string[];
  /** How much larger a master of its kind is, where that is not the usual. */
  grand?: number;
  /** What falls out of the sky when it calls a storm. Fire, unless something else is said. */
  storm?: 'fire' | 'thunder' | 'frost';
  /** Burns to ash when it is beaten, and rises out of it once. */
  ashes?: boolean;
  /** A cultivator like the hero: which of the eight they look like, what they wield, and the colour of their clothes. */
  who?: number;
  arms?: string;
  cloth?: [string, number];
}
/** How the eight kinds of cultivator fight in the ring, in the order of HEROES: brothers first. */
const DUELS: [arms: string, move: Move, faces: Move[][], glow: string, storm: Beast['storm']][] = [
  ['sword2', 'sweep', [['sweep', 'charge', 'bolt'], ['leap', 'sweep', 'charge'], ['whirl', 'charge', 'bolt', 'leap']], '#a8e4ff', 'frost'],
  ['sabre2', 'sweep', [['sweep', 'slam'], ['leap', 'slam', 'sweep'], ['whirl', 'slam', 'charge']], '#7ff0b4', 'fire'],
  ['spear2', 'charge', [['charge', 'sweep'], ['leap', 'charge', 'sweep'], ['whirl', 'charge', 'storm']], '#c8d4ff', 'thunder'],
  ['fist2', 'slam', [['slam', 'charge'], ['leap', 'slam', 'charge'], ['whirl', 'slam', 'charge']], '#7fe0a0', 'thunder'],
  ['twin2', 'sweep', [['sweep', 'charge'], ['whirl', 'charge', 'sweep'], ['whirl', 'leap', 'charge']], '#8fd4ff', 'frost'],
  ['fan2', 'sweep', [['sweep', 'bolt'], ['bolt', 'whirl', 'sweep'], ['storm', 'whirl', 'bolt']], '#4fe0b0', 'fire'],
  ['flute2', 'bolt', [['bolt', 'sweep'], ['bolt', 'storm', 'sweep'], ['storm', 'bolt', 'leap']], '#c89aff', 'frost'],
  ['bow2', 'bolt', [['bolt', 'leap'], ['bolt', 'storm', 'leap'], ['storm', 'bolt', 'leap']], '#cfd8ff', 'frost'],
];
export const BEASTS: Record<string, Beast> = {
  wolf: { name: 'Greywind Wolf', body: 'wolf', hp: 1, atk: 1, speed: 7.2, reach: 2.3, radius: 0.7, windup: 0.55, move: 'bite', drops: [['core', 0.6, 1, 1], ['stone', 0.7, 1, 3], ['herb', 0.2, 1, 1]] },
  boar: { name: 'Stonetusk Boar', body: 'boar', hp: 1.7, atk: 1.25, speed: 6, reach: 9, radius: 0.95, windup: 0.85, move: 'charge', drops: [['tusk', 0.75, 1, 2], ['core', 0.6, 1, 1], ['stone', 0.6, 2, 4]] },
  fox: { name: 'Maple Foxfire', body: 'fox', hp: 1.1, atk: 1.1, speed: 8, reach: 13, radius: 0.65, windup: 0.75, move: 'bolt', drops: [['foxfire', 0.7, 1, 2], ['core', 0.6, 1, 2], ['stone', 0.6, 3, 6]] },
  crane: { name: 'Stormwing Crane', body: 'crane', hp: 1.15, atk: 1.15, speed: 11, reach: 15, radius: 0.9, windup: 0.8, move: 'bolt', flying: true, drops: [['feather', 0.75, 1, 2], ['core', 0.6, 1, 2], ['stone', 0.6, 4, 8]] },
  ape: { name: 'Frostjade Ape', body: 'ape', hp: 2.3, atk: 1.45, speed: 5.8, reach: 4, radius: 1.15, windup: 0.95, move: 'slam', drops: [['marrow', 0.7, 1, 2], ['core', 0.7, 1, 3], ['stone', 0.7, 6, 12]] },
  tortoise: { name: 'Ember Tortoise', body: 'tortoise', hp: 3.2, atk: 1.5, speed: 3.6, reach: 5, radius: 1.6, windup: 1.1, move: 'slam', drops: [['ember', 0.75, 1, 2], ['ore', 0.6, 2, 4], ['stone', 0.8, 10, 18]] },
  imp: { name: 'Rift Imp', body: 'imp', hp: 0.75, atk: 0.9, speed: 7.4, reach: 2.1, radius: 0.55, windup: 0.5, move: 'bite', demon: true, drops: [['demon', 0.4, 1, 1], ['stone', 0.6, 2, 5]] },
  brute: { name: 'Demon Brute', body: 'brute', hp: 2.4, atk: 1.5, speed: 4.8, reach: 4, radius: 1.1, windup: 1, move: 'slam', demon: true, drops: [['demon', 0.9, 1, 2], ['stone', 0.8, 5, 12]] },
  cultivator: { name: 'Demon Cultivator', body: 'cultivator', hp: 1.6, atk: 1.1, speed: 5, reach: 14, radius: 0.6, windup: 0.95, move: 'bolt', demon: true, scale: 1.1, drops: [['demon', 0.85, 1, 3], ['yinpearl', 0.3, 1, 1], ['stone', 0.8, 8, 16]] },
  thunder: { name: 'Thunderfang Wolf', body: 'wolf', hp: 1.35, atk: 1.2, speed: 8.4, reach: 2.3, radius: 0.72, windup: 0.5, move: 'bite', scale: 1.12, tint: [0.62, 0.86, 1.5], drops: [['core', 0.8, 1, 3], ['feather', 0.3, 1, 1], ['stone', 0.8, 10, 18]] },
  dune: { name: 'Dune Tortoise', body: 'tortoise', hp: 3, atk: 1.35, speed: 3.4, reach: 5, radius: 1.6, windup: 1.15, move: 'slam', dye: ['#d9ac6a', 0.72], drops: [['ore', 0.8, 2, 4], ['core', 0.7, 1, 2], ['stone', 0.8, 8, 15]] },
  sunfox: { name: 'Sunfire Fox', body: 'fox', hp: 1.2, atk: 1.15, speed: 8.2, reach: 13, radius: 0.65, windup: 0.75, move: 'bolt', dye: ['#f0b53c', 0.72], glow: '#ffd24a', drops: [['foxfire', 0.8, 1, 3], ['core', 0.6, 1, 2], ['stone', 0.7, 7, 13]] },
  drowned: { name: 'Drowned Soul', body: 'imp', hp: 0.9, atk: 1, speed: 6, reach: 2.1, radius: 0.55, windup: 0.6, move: 'bite', tint: [0.55, 1.25, 1.2], drops: [['soullily', 0.22, 1, 1], ['core', 0.4, 1, 1], ['stone', 0.6, 5, 10]] },
  wraith: { name: 'Sword Wraith', body: 'cultivator', hp: 1.45, atk: 1.05, speed: 5.4, reach: 14, radius: 0.6, windup: 0.9, move: 'bolt', scale: 1.08, tint: [0.7, 1.15, 1.6], glow: '#8fd8ff', drops: [['ore', 0.8, 1, 3], ['core', 0.5, 1, 2], ['stone', 0.8, 9, 17]] },
  elder: { name: 'Pillar Ape', body: 'ape', hp: 2.6, atk: 1.5, speed: 6, reach: 4, radius: 1.15, windup: 0.92, move: 'slam', scale: 1.12, dye: ['#b3a3d6', 0.5], hue: '#b98cff', drops: [['marrow', 0.85, 1, 3], ['core', 0.8, 2, 4], ['stone', 0.9, 16, 30]] },
  // The far lands breed their own.
  mistwolf: { name: 'Mistfang Wolf', body: 'wolf', hp: 1.25, atk: 1.15, speed: 8, reach: 2.3, radius: 0.72, windup: 0.52, move: 'bite', scale: 1.12, tint: [0.86, 1.16, 1.16], drops: [['core', 0.8, 1, 3], ['herb', 0.4, 1, 2], ['stone', 0.8, 9, 16]] },
  mossboar: { name: 'Mossback Boar', body: 'boar', hp: 2.3, atk: 1.35, speed: 5.8, reach: 9.5, radius: 1.1, windup: 0.9, move: 'charge', scale: 1.3, dye: ['#74913f', 0.62], hue: '#c8ff5a', drops: [['tusk', 0.85, 1, 3], ['herb', 0.6, 2, 4], ['stone', 0.8, 10, 18]] },
  moonfox: { name: 'Moonlit Fox', body: 'fox', hp: 1.25, atk: 1.2, speed: 8.4, reach: 13, radius: 0.65, windup: 0.72, move: 'bolt', dye: ['#b4cdf6', 0.92], glow: '#a8d8ff', drops: [['foxfire', 0.85, 1, 3], ['core', 0.7, 1, 3], ['stone', 0.7, 10, 18]] },
  hoarwolf: { name: 'Hoarfrost Wolf', body: 'wolf', hp: 1.5, atk: 1.25, speed: 8.8, reach: 2.4, radius: 0.8, windup: 0.5, move: 'bite', scale: 1.24, tint: [1.02, 1.24, 1.52], drops: [['core', 0.85, 2, 4], ['marrow', 0.3, 1, 1], ['stone', 0.8, 13, 24]] },
  magma: { name: 'Magma Tortoise', body: 'tortoise', hp: 3.6, atk: 1.55, speed: 3.8, reach: 5.4, radius: 1.8, windup: 1.08, move: 'slam', scale: 1.2, dye: ['#9c3a28', 0.5], glow: '#ff7a2a', drops: [['ember', 0.9, 2, 4], ['ore', 0.8, 3, 6], ['stone', 0.9, 18, 34]] },
  skyape: { name: 'White Summit Ape', body: 'ape', hp: 2.8, atk: 1.55, speed: 6.2, reach: 4.3, radius: 1.25, windup: 0.9, move: 'slam', scale: 1.26, dye: ['#f4f8ff', 0.6], hue: '#7fd4ff', drops: [['marrow', 0.9, 2, 4], ['skyjade', 0.08, 1, 1], ['stone', 0.9, 20, 38]] },
  // Monsters of the wilds, each at home in more than one land.
  tiger: { name: 'Amber Tiger', body: 'tiger', hp: 1.9, atk: 1.35, speed: 8.6, reach: 2.9, radius: 0.95, windup: 0.6, move: 'bite', mix: [['leap', 0.4]], glow: '#ffd08a', drops: [['core', 0.8, 1, 3], ['tusk', 0.5, 1, 2], ['stone', 0.8, 6, 12]] },
  nighttiger: { name: 'Nightmist Tiger', body: 'tiger', hp: 2.1, atk: 1.4, speed: 8.8, reach: 2.9, radius: 0.95, windup: 0.58, move: 'bite', mix: [['leap', 0.45]], dye: ['#5b67a3', 0.96], hue: '#b79cff', glow: '#b79cff', drops: [['core', 0.8, 2, 4], ['tusk', 0.6, 1, 3], ['stone', 0.8, 10, 18]] },
  serpent: { name: 'Jade Horned Serpent', body: 'serpent', hp: 2.1, atk: 1.25, speed: 6.6, reach: 3.6, radius: 0.85, windup: 0.75, move: 'bite', mix: [['bolt', 0.4]], glow: '#8dffb0', drops: [['core', 0.8, 1, 3], ['herb', 0.6, 2, 4], ['stone', 0.8, 9, 17]] },
  tideserpent: { name: 'Tidecoil Serpent', body: 'serpent', hp: 2.2, atk: 1.25, speed: 6.8, reach: 3.6, radius: 0.85, windup: 0.75, move: 'bite', mix: [['bolt', 0.45]], dye: ['#2f8fd8', 0.8], hue: '#8fe4ff', glow: '#7fd8ff', drops: [['core', 0.8, 1, 3], ['yinpearl', 0.15, 1, 1], ['stone', 0.8, 9, 17]] },
  spider: { name: 'Moonsilk Spider', body: 'spider', hp: 1.5, atk: 1.15, speed: 7.4, reach: 2.7, radius: 0.95, windup: 0.6, move: 'bite', mix: [['bolt', 0.35], ['leap', 0.35]], glow: '#e4dcff', snare: 0.9, drops: [['core', 0.7, 1, 3], ['soullily', 0.15, 1, 1], ['stone', 0.8, 9, 16]] },
  gravespider: { name: 'Gravesilk Spider', body: 'spider', hp: 1.6, atk: 1.15, speed: 7.6, reach: 2.7, radius: 0.95, windup: 0.58, move: 'bite', mix: [['bolt', 0.35], ['leap', 0.35]], dye: ['#b9c2c4', 0.7], hue: '#ff5a5a', glow: '#f0f4ff', snare: 0.9, drops: [['core', 0.7, 1, 3], ['yinpearl', 0.2, 1, 1], ['stone', 0.8, 10, 18]] },
  scorpion: { name: 'Sunsting Scorpion', body: 'scorpion', hp: 1.8, atk: 1.3, speed: 6.4, reach: 3.2, radius: 1, windup: 0.75, move: 'bite', mix: [['sweep', 0.4]], glow: '#ffc65a', drops: [['ore', 0.7, 1, 3], ['core', 0.7, 1, 2], ['stone', 0.8, 8, 15]] },
  cinderscorpion: { name: 'Cinder Scorpion', body: 'scorpion', hp: 2.2, atk: 1.4, speed: 6.8, reach: 3.2, radius: 1, windup: 0.7, move: 'bite', mix: [['sweep', 0.4]], scale: 1.12, dye: ['#4a2a2c', 0.72], hue: '#ff5a1e', glow: '#ff6a2a', drops: [['ember', 0.8, 1, 3], ['ore', 0.6, 2, 4], ['stone', 0.9, 16, 30]] },
  golem: { name: 'Mountain Warden', body: 'golem', hp: 3.8, atk: 1.5, speed: 4, reach: 4.4, radius: 1.35, windup: 1.05, move: 'slam', mix: [['sweep', 0.35], ['charge', 0.2]], glow: '#9fe8d8', drops: [['ore', 0.95, 3, 6], ['skyjade', 0.05, 1, 1], ['stone', 1, 14, 26]] },
  rimegolem: { name: 'Rime Warden', body: 'golem', hp: 4, atk: 1.5, speed: 4, reach: 4.4, radius: 1.35, windup: 1.05, move: 'slam', mix: [['sweep', 0.35], ['charge', 0.2]], dye: ['#a9cbe8', 0.72], hue: '#7fd4ff', glow: '#a8dcff', drops: [['marrow', 0.7, 1, 3], ['ore', 0.8, 2, 5], ['stone', 1, 18, 32]] },
  cindergolem: { name: 'Cinder Warden', body: 'golem', hp: 4.2, atk: 1.55, speed: 4.2, reach: 4.4, radius: 1.35, windup: 1, move: 'slam', mix: [['sweep', 0.35], ['charge', 0.25]], dye: ['#4a3230', 0.72], hue: '#ff6a1e', glow: '#ff7a2a', drops: [['ember', 0.9, 2, 4], ['ore', 0.9, 3, 6], ['stone', 1, 22, 40]] },
  // The guardians of the four quarters. There is one of each.
  azuredragon: { name: 'Azure Dragon', body: 'dragon', hp: 6, atk: 1.7, speed: 8, reach: 3.7, radius: 0.85, windup: 0.92, move: 'bite', flying: true, grand: 2, storm: 'thunder', faces: [['bite', 'sweep', 'bolt'], ['charge', 'bolt', 'sweep'], ['storm', 'charge', 'bolt', 'bite']], turns: ['Clouds gather around the Azure Dragon', 'The Azure Dragon calls down the storm'], glow: '#6fc0ff', drops: [] },
  vermilion: { name: 'Vermilion Bird', body: 'phoenix', hp: 4.2, atk: 1.6, speed: 9.5, reach: 14, radius: 0.8, windup: 0.8, move: 'bolt', flying: true, grand: 1.9, storm: 'fire', ashes: true, faces: [['bolt', 'dive'], ['storm', 'dive', 'bolt']], turns: ['The air around the Vermilion Bird begins to burn'], glow: '#ff8a2a', drops: [] },
  whitetiger: { name: 'White Tiger', body: 'whitetiger', hp: 5.4, atk: 1.65, speed: 9.4, reach: 3.4, radius: 0.95, windup: 0.66, move: 'bite', grand: 1.85, faces: [['bite', 'leap', 'sweep'], ['leap', 'sweep', 'bolt'], ['leap', 'bolt', 'sweep']], turns: ['The White Tiger bares its claws', 'The White Tiger no longer stops for breath'], glow: '#ffe9b0', drops: [] },
  blacktortoise: { name: 'Black Tortoise', body: 'guardian', hp: 6.6, atk: 1.7, speed: 4, reach: 4.6, radius: 1.35, windup: 1.05, move: 'slam', grand: 2, storm: 'frost', snare: 0.6, faces: [['slam', 'sweep', 'bolt'], ['bolt', 'slam', 'sweep', 'charge'], ['storm', 'slam', 'bolt', 'sweep']], turns: ['Frost creeps out from under the Black Tortoise', 'The Black Tortoise lets the winter in'], glow: '#9fe0ff', drops: [] },
  hound: { name: 'Pit Hound', body: 'hound', hp: 0.7, atk: 0.85, speed: 9.2, reach: 2.4, radius: 0.75, windup: 0.46, move: 'bite', demon: true, burst: true, glow: '#ff7a2a', drops: [['demon', 0.4, 1, 1], ['ember', 0.25, 1, 1], ['stone', 0.6, 3, 7]] },
  bat: { name: 'Blood Bat', body: 'bat', hp: 0.6, atk: 0.85, speed: 9, reach: 11, radius: 0.7, windup: 0.62, move: 'dive', demon: true, flying: true, drops: [['demon', 0.35, 1, 1], ['yinpearl', 0.12, 1, 1], ['stone', 0.6, 3, 8]] },
  corpse: { name: 'Hopping Corpse', body: 'corpse', hp: 1.8, atk: 1.15, speed: 4.6, reach: 9, radius: 0.6, windup: 0.8, move: 'leap', demon: true, drops: [['yinpearl', 0.4, 1, 1], ['demon', 0.5, 1, 1], ['stone', 0.7, 6, 12]] },
  bride: { name: 'Ghost Bride', body: 'bride', hp: 1.7, atk: 1.05, speed: 5, reach: 15, radius: 0.6, windup: 0.9, move: 'bolt', mix: [['raise', 0.6]], demon: true, glow: '#ff4a78', drops: [['yinpearl', 0.8, 1, 2], ['soullily', 0.3, 1, 1], ['stone', 0.9, 12, 22]] },
  ox: { name: 'Ox-Head Gaoler', body: 'ox', hp: 4.4, atk: 1.6, speed: 5.4, reach: 4.6, radius: 1.15, windup: 0.95, move: 'sweep', mix: [['charge', 0.4]], demon: true, scale: 1.08, drops: [['hellchain', 0.7, 1, 2], ['demon', 0.9, 2, 3], ['stone', 1, 18, 32]] },
  horse: { name: 'Horse-Face Gaoler', body: 'horse', hp: 3.6, atk: 1.45, speed: 6.2, reach: 4.4, radius: 1, windup: 0.85, move: 'slam', mix: [['hook', 0.55]], demon: true, scale: 1.08, drops: [['hellchain', 0.7, 1, 2], ['demon', 0.9, 2, 3], ['stone', 1, 18, 32]] },
  asura: { name: 'Six-Armed Asura', body: 'asura', hp: 8, atk: 1.75, speed: 6, reach: 5.6, radius: 1.25, windup: 0.9, move: 'sweep', mix: [['slam', 0.5]], demon: true, grand: 1.42, faces: [['sweep', 'slam', 'charge'], ['whirl', 'bolt', 'sweep', 'charge'], ['storm', 'whirl', 'sweep', 'slam']], turns: ['The Asura turns its face of sorrow', 'The Asura turns its face of wrath'], glow: '#ff8a3a', drops: [['demon', 1, 4, 8], ['riftshard', 0.9, 1, 2], ['stone', 1, 60, 90]] },
  // Those of the upper heavens.
  porter: { name: 'Heaven’s Porter', body: 'golem', hp: 5.4, atk: 1.6, speed: 4.8, reach: 4.8, radius: 1.35, windup: 0.98, move: 'slam', grand: 2.1, storm: 'thunder', faces: [['slam', 'sweep', 'charge'], ['slam', 'bolt', 'charge', 'sweep'], ['storm', 'slam', 'charge', 'sweep']], turns: ['The Porter sets down the keys', 'The Porter forgets which side of the gate it was guarding'], dye: ['#e6cf96', 0.82], hue: '#ffd35a', glow: '#ffd35a', drops: [] },
  changxi: { name: 'Changxi', body: 'bride', hp: 4.6, atk: 1.55, speed: 6, reach: 16, radius: 0.6, windup: 0.82, move: 'bolt', grand: 1.3, storm: 'frost', snare: 0.6, faces: [['bolt', 'sweep'], ['storm', 'bolt', 'sweep'], ['storm', 'whirl', 'bolt']], turns: ['The stars in the grass begin to rise', 'There are twelve moons in the sky, and all of them are looking at you'], tint: [0.9, 1.35, 2.1], glow: '#b8d4ff', drops: [] },
  ascended: { name: 'The First to Arrive', body: 'duelist', who: 0, arms: 'sword3', cloth: ['#f6e6b8', 0.9], hp: 4.8, atk: 1.6, speed: 7.4, reach: 4.4, radius: 0.5, windup: 0.62, move: 'sweep', grand: 1.12, storm: 'thunder', faces: [['sweep', 'charge', 'bolt'], ['leap', 'charge', 'bolt', 'sweep'], ['storm', 'whirl', 'leap', 'charge']], turns: ['“Good. Then I need not hold back”', '“Nobody ever told me what comes after this”'], glow: '#ffd86a', drops: [] },
  // Those who step into the ring, one for each way of fighting. How they are called changes from bout to bout.
  ...Object.fromEntries(DUELS.map(([arms, move, faces, glow, storm], who): [string, Beast] => [`duel${who}`, { name: 'Challenger', body: 'duelist', who, arms, hp: 1, atk: 0.8, speed: 7, reach: 4, radius: 0.45, windup: 0.62, move, faces, glow, storm, grand: 1, drops: [] }])),
  // What lies under the Aurora Ice, one after another. Only one of them is ever awake.
  titanstone: { name: 'Buzhou', body: 'golem', hp: 1, atk: 1.1, speed: 4.4, reach: 4.8, radius: 1.35, windup: 1.15, move: 'slam', grand: 4.6, storm: 'frost', faces: [['slam', 'sweep', 'charge'], ['slam', 'bolt', 'charge'], ['storm', 'slam', 'sweep', 'bolt']], turns: ['Half a mountain comes off its shoulders', 'It remembers what it was holding up'], dye: ['#7f93a8', 0.6], hue: '#7fd4ff', glow: '#a8dcff', drops: [] },
  titanshell: { name: 'Ao Ling', body: 'guardian', hp: 1, atk: 1.1, speed: 3.8, reach: 4.6, radius: 1.35, windup: 1.2, move: 'slam', grand: 4.2, storm: 'frost', faces: [['slam', 'sweep', 'bolt'], ['bolt', 'slam', 'charge'], ['storm', 'slam', 'bolt', 'sweep']], turns: ['The ice under it begins to sing', 'It draws in its head, and the wind stops'], glow: '#bfe6ff', drops: [] },
  titanhorn: { name: 'Kui', body: 'ape', hp: 1, atk: 1.1, speed: 5, reach: 4.4, radius: 1.2, windup: 1.1, move: 'slam', grand: 4.4, storm: 'thunder', faces: [['slam', 'charge'], ['slam', 'bolt', 'charge'], ['storm', 'slam', 'charge']], turns: ['It beats its own ribs, and the sky answers', 'Every hair on it stands up'], dye: ['#3f5a7a', 0.6], hue: '#8fe4ff', glow: '#9fd0ff', drops: [] },
  lord: { name: 'Demon General', body: 'lord', hp: 8, atk: 1.8, speed: 5.4, reach: 5.5, radius: 1.3, windup: 0.95, move: 'slam', mix: [['sweep', 0.45]], demon: true, scale: 1.15, drops: [['demon', 1, 4, 7], ['hellchain', 0.7, 1, 2], ['riftshard', 0.5, 1, 1], ['stone', 1, 40, 70]] },
};

export interface Boss {
  id: string;
  kind: string;
  name: string;
  level: number;
  x: number;
  z: number;
  drops: [string, number][];
  /** What is said when it notices somebody, where that is not the usual. */
  wakes?: string;
  /** Height of the floating isle it keeps, for those in the upper heavens. */
  sky?: number;
}
export const BOSSES: Boss[] = [
  { id: 'tusk', kind: 'boar', name: 'Old Mountain-Breaker', level: 4, x: -690, z: 150, drops: [['tusk', 6], ['core', 5], ['stone', 60]] },
  { id: 'fox', kind: 'fox', name: 'Nine-Tail Hongye', level: 7, x: 610, z: 330, drops: [['foxfire', 8], ['core', 8], ['stone', 120]] },
  { id: 'ape', kind: 'ape', name: 'King of the White Peak', level: 11, x: 40, z: -640, drops: [['marrow', 9], ['core', 10], ['stone', 220]] },
  { id: 'tortoise', kind: 'tortoise', name: 'The Furnace That Walks', level: 15, x: 520, z: -430, drops: [['ember', 9], ['ore', 16], ['stone', 360]] },
  { id: 'lord', kind: 'lord', name: 'Rift Sovereign Moyan', level: 19, x: 700, z: -250, drops: [['demon', 24], ['skyjade', 4], ['stone', 900]] },
  { id: 'dune', kind: 'dune', name: 'The Dune That Breathes', level: 12, x: 1120, z: 610, drops: [['ore', 20], ['core', 10], ['stone', 300]] },
  { id: 'wraith', kind: 'wraith', name: 'Nameless, First Sword of the Tomb', level: 16, x: -1262, z: 548, drops: [['ore', 26], ['skyjade', 2], ['stone', 480]] },
  { id: 'asura', kind: 'asura', name: 'Luohou, King of the Asuras', level: 24, x: 1840, z: -1350, drops: [['riftshard', 9], ['hellchain', 8], ['skyjade', 8], ['stone', 6000]] },
  { id: 'elder', kind: 'elder', name: 'Old White Beam, Who Held the Sky', level: 21, x: -4, z: -1158, drops: [['marrow', 16], ['skyjade', 6], ['stone', 1200]] },
  { id: 'gorge', kind: 'crane', name: 'Ninth Daughter of the Falls', level: 15, x: -2028, z: 16, drops: [['feather', 16], ['core', 14], ['stone', 520]] },
  { id: 'elderwood', kind: 'mossboar', name: 'The Hill That Woke', level: 17, x: -1708, z: 1680, drops: [['tusk', 18], ['herb', 40], ['stone', 640]] },
  { id: 'azure', kind: 'moonfox', name: 'Lady Under the Pines', level: 18, x: 1710, z: 1570, drops: [['foxfire', 22], ['skyjade', 3], ['stone', 760]] },
  { id: 'hoar', kind: 'hoarwolf', name: 'White Night, Mother of Hoarfrost', level: 20, x: -1480, z: -1724, drops: [['marrow', 14], ['core', 24], ['stone', 1000]] },
  { id: 'magma', kind: 'magma', name: 'Grandfather of Nine Fires', level: 22, x: 1578, z: -1312, drops: [['ember', 26], ['ore', 40], ['skyjade', 5], ['stone', 1500]] },
  { id: 'tiger', kind: 'tiger', name: 'Storm-Treader, King of a Hundred Beasts', level: 10, x: -756, z: -554, drops: [['tusk', 10], ['core', 14], ['stone', 260]] },
  { id: 'warden', kind: 'golem', name: 'Grandfather Boulder', level: 13, x: -1336, z: -10, drops: [['ore', 24], ['skyjade', 2], ['stone', 420]] },
  { id: 'scorpion', kind: 'scorpion', name: 'She Who Swallowed the Noon', level: 14, x: 1290, z: 90, drops: [['ore', 18], ['ember', 6], ['stone', 440]] },
  { id: 'serpent', kind: 'serpent', name: 'Emerald Mother of the Marsh', level: 17, x: 800, z: -926, drops: [['core', 20], ['soullily', 4], ['stone', 680]] },
  { id: 'spider', kind: 'spider', name: 'The Weaver Beneath the Roots', level: 18, x: -1564, z: 1336, drops: [['soullily', 6], ['skyjade', 3], ['stone', 780]] },
  { id: 'summit', kind: 'skyape', name: 'He Who Counts the Stars', level: 23, x: 98, z: -2136, drops: [['marrow', 26], ['skyjade', 9], ['stone', 2000]] },
  { id: 'whitetiger', kind: 'whitetiger', name: 'White Tiger, Guardian of the West', level: 22, x: -2332, z: 372, drops: [['tusk', 24], ['ore', 40], ['skyjade', 6], ['stone', 2600]], wakes: 'Autumn wind lies flat in the grass' },
  { id: 'blacktortoise', kind: 'blacktortoise', name: 'Black Tortoise, Guardian of the North', level: 23, x: 316, z: -1852, drops: [['marrow', 24], ['yinpearl', 10], ['skyjade', 7], ['stone', 3200]], wakes: 'What you took for a hill lifts its head' },
  { id: 'vermilion', kind: 'vermilion', name: 'Vermilion Bird, Guardian of the South', level: 24, x: -444, z: 1960, drops: [['feather', 30], ['ember', 30], ['skyjade', 8], ['stone', 4000]], wakes: 'A second sun opens its wings' },
  { id: 'azuredragon', kind: 'azuredragon', name: 'Azure Dragon, Guardian of the East', level: 26, x: 1576, z: -444, drops: [['riftshard', 6], ['yinpearl', 14], ['skyjade', 10], ['stone', 6000]], wakes: 'The clouds have scales' },
];

/** Those who stayed when the gods left. They keep the three isles over the Broken Pillar, and each of them that is beaten leaves its strength behind for good. */
export const HIGH_BOSSES: Boss[] = [
  { id: 'lastgate', kind: 'porter', name: 'The Porter of the Last Gate', level: 38, x: 250, z: -706, sky: 860, drops: [['skyjade', 10], ['riftshard', 6], ['stone', 30000]], wakes: 'It has not had to stand up for nine hundred years' },
  { id: 'stars', kind: 'changxi', name: 'Changxi, Who Counted the Moons', level: 40, x: 20, z: -866, sky: 985, drops: [['yinpearl', 16], ['skyjade', 12], ['stone', 45000]], wakes: 'She loses count, and looks up' },
  { id: 'first', kind: 'ascended', name: 'Gu Changsheng, the First to Arrive', level: 42, x: -260, z: -726, sky: 1120, drops: [['riftshard', 14], ['skyjade', 18], ['stone', 80000]], wakes: '“I had hoped somebody would come. I had hoped they would not”' },
];
export const ALL_BOSSES = [...BOSSES, ...HIGH_BOSSES];
/** What each of the three leaves to whoever has beaten them: attack and health together. */
export const LEGACY = 0.03;

/** The five holy beasts, where they are said to be, and the lasting gift of whoever has won them over. */
export interface Guardian {
  id: string;
  name: string;
  where: string;
  gift: string;
  yields: string;
  color: string;
}
export const GUARDIANS: Guardian[] = [
  { id: 'azuredragon', name: 'Azure Dragon', where: 'In the far east, where the plain meets the sea', gift: 'Spirit returns 40% faster', yields: 'The Azure Dragon bows its head', color: '#6fc0ff' },
  { id: 'vermilion', name: 'Vermilion Bird', where: 'In the far south, beyond Cloudharbour', gift: 'Once every five minutes, you rise again where you fall', yields: 'The Vermilion Bird folds its wings', color: '#ff8a4a' },
  { id: 'whitetiger', name: 'White Tiger', where: 'In the far west, on the heights above the gorge', gift: 'Attack 12% higher, and more critical strikes', yields: 'The White Tiger lowers its eyes', color: '#f3e6c0' },
  { id: 'blacktortoise', name: 'Black Tortoise', where: 'In the far north, among the snows of the high roof', gift: 'Health 15% higher, and every blow against you a tenth weaker', yields: 'The Black Tortoise lets you pass', color: '#8fc4c0' },
  { id: 'qilin', name: 'Golden Qilin', where: 'In the meadows south of Jade Hollow. Sit still, and it may come to you', gift: 'You draw in 10% more qi', yields: 'The Qilin bends its knee', color: '#ffd36a' },
];

/** A place worth crossing the world for. Seeing one for the first time writes it into the map. */
export interface Wonder {
  id: string;
  name: string;
  x: number;
  z: number;
  r: number;
  /** The least height that counts, for what lies in the sky. */
  y?: number;
  /** The greatest height that counts, for what lies under water. */
  low?: number;
  /** What the map says until it is found. */
  hint: string;
  lore: string;
  gift: [string, number][];
}
export const WONDERS: Wonder[] = [
  { id: 'harbour', name: 'Cloudharbour', x: 214, z: 1118, r: 80, hint: 'South, where the road runs out of land.', lore: 'The ships here are moored to the sky. The tide is weather.', gift: [['stone', 60], ['healPill', 2]] },
  { id: 'titan', name: 'The Sword That Split the Vale', x: -606, z: -339, r: 46, hint: 'Among the pillars. You have seen its hilt already.', lore: 'A hundred metres of blade. Nobody agrees what it was swung at.', gift: [['stone', 80], ['ore', 8]] },
  { id: 'jade', name: 'The Jade Pools', x: -1160, z: -112, r: 62, hint: 'West of the bamboo, up a white hillside.', lore: 'The Queen Mother of the West bathed here. She left the water running.', gift: [['stone', 80], ['peach', 1]] },
  { id: 'pagoda', name: 'The Frozen Pagoda', x: 70, z: -460, r: 26, hint: 'North, on a shelf in the Frostjade Range.', lore: 'Seven storeys of bells, every one stopped in mid-note.', gift: [['stone', 100], ['marrow', 3]] },
  { id: 'light', name: 'The Isle of First Light', x: 220, z: 130, r: 34, y: 228, hint: 'Straight up from the plain. Bring a sword you can stand on.', lore: 'The sun reaches this meadow before anywhere else in the world but one.', gift: [['stone', 100], ['lotus', 3]] },
  { id: 'suntree', name: 'Fusang, the Tree of Ten Suns', x: 1170, z: 10, r: 96, hint: 'East, where the sun comes up.', lore: 'Ten suns roost here and take turns. Nine of them are awake and pretending not to be.', gift: [['stone', 140], ['foxfire', 6]] },
  { id: 'dragon', name: 'Dragonfall', x: 968, z: 694, r: 66, hint: 'South-east, past the painted ridges.', lore: 'It came down in one night, and the desert has been closing over it ever since.', gift: [['stone', 140], ['core', 8]] },
  { id: 'moon', name: 'The Moon Spring', x: 1092, z: 736, r: 30, hint: 'In the dunes. The crescent never fills.', lore: 'Sand has buried three kingdoms here and has never once touched the water.', gift: [['stone', 100], ['lotus', 4]] },
  { id: 'springs', name: 'The Bridge of Helplessness', x: -560, z: 1056, r: 26, hint: 'South-west, where the lilies are red.', lore: 'Everybody crosses it once. You are allowed to come back.', gift: [['stone', 160], ['soullily', 2]] },
  { id: 'tomb', name: 'The Tomb of Ten Thousand Swords', x: -1150, z: 505, r: 54, hint: 'West, along a cut too straight to be a valley.', lore: 'Every master who lost a last duel sent his sword here. They have had time to talk.', gift: [['stone', 180], ['ore', 14]] },
  { id: 'valley', name: 'Peach Blossom Valley', x: -850, z: -900, r: 74, hint: 'North-west. A fisherman found the way in once, and never again.', lore: 'They came in to hide from a war and asked you who won. It ended a thousand years ago.', gift: [['stone', 160], ['peach', 2]] },
  { id: 'drum', name: "The Thunder God's Drum", x: 806, z: -906, r: 24, hint: 'North-east, under the storm that does not move.', lore: 'He used to beat it with his fists. The marsh is where the skin wore through.', gift: [['stone', 220], ['feather', 6]] },
  { id: 'pillar', name: 'The Broken Pillar of Heaven', x: 40, z: -1176, r: 62, hint: 'The far north. It once reached.', lore: 'Eight of these held up the sky. A god lost a battle and ran his head into this one.', gift: [['stone', 260], ['skyjade', 1]] },
  { id: 'penglai', name: 'Penglai, Isle of Immortals', x: 1950, z: -340, r: 62, y: 242, hint: 'Out over the eastern clouds, past where maps stop.', lore: 'Three emperors sent fleets to look for it. The immortals watched them go by.', gift: [['stone', 320], ['skyjade', 3]] },
  { id: 'palace', name: 'The Palace of the Ninth Heaven', x: 560, z: -400, r: 170, y: 436, hint: 'Higher than Penglai. The winds over the plain climb towards it, isle by isle.', lore: 'The gods moved out one at a time. Nobody told the lamps, so every night they are lit.', gift: [['stone', 400], ['skyjade', 4]] },
  { id: 'starwatch', name: 'Starwatch', x: 302, z: -437, r: 40, y: 468, hint: 'Over a bridge from the sky palace, on the side where the stars go down.', lore: 'Whoever kept this globe marked every star that fell. One ring has never moved. It is waiting.', gift: [['stone', 220], ['skyjade', 1]] },
  { id: 'moonrise', name: 'The Moon Gate', x: 816, z: -437, r: 36, y: 468, hint: 'Over a bridge from the sky palace, on the side where the moon comes up.', lore: 'Look through it on a clear night and the moon looks back, a little surprised.', gift: [['stone', 220], ['lotus', 6]] },
  { id: 'geysers', name: 'The Breathing Ground', x: 422, z: -168, r: 46, hint: 'North-east, where the maples stop and the ground turns black. Stand back, then do not.', lore: 'The earth holds its breath here. It is not very good at it.', gift: [['stone', 90], ['ember', 3]] },
  { id: 'bath', name: 'The Snow Bath', x: 68, z: -592, r: 18, hint: 'High on the Frostjade Range. Look for steam where nothing should be warm.', lore: 'An immortal got in to rest his feet, three hundred years ago. Somebody still warms the towels.', gift: [['stone', 110], ['lotus', 2]] },
  { id: 'cove', name: "The Dragon King's Sea", x: 1580, z: 20, r: 60, hint: 'East, over the first wall of mountains, where the road smells of salt.', lore: 'He counts every ship that sinks, and sets a place for its crew.', gift: [['stone', 200], ['lotus', 5]] },
  { id: 'court', name: 'The Court of Tides', x: 2196, z: -70, r: 84, low: 16, hint: 'Out at sea, east of the cove, where the fish swim in circles. Then straight down.', lore: 'The Dragon King is out. The lamps are lit, the tea is cold, and there is a pearl on his seat with nobody watching it.', gift: [['stone', 380], ['lotus', 8], ['marrow', 4]] },
  { id: 'gorge', name: 'Skyfall', x: -2214, z: 132, r: 70, hint: 'Far west. Follow the sound of water that never lands.', lore: 'The river fell out of heaven one spring and liked the view on the way down.', gift: [['stone', 240], ['feather', 6]] },
  { id: 'ninefires', name: 'The Mouth of Nine Fires', x: 1712, z: -1650, r: 120, y: 300, hint: 'North-east, where the night sky is red.', lore: 'Nine suns were shot down. This is where the last one is still cooling.', gift: [['stone', 420], ['ember', 12]] },
  { id: 'roof', name: 'The Roof of the World', x: 20, z: -2070, r: 110, hint: 'North of the broken pillar, and up, and up again.', lore: 'Above this there are only birds, swords and opinions.', gift: [['stone', 360], ['marrow', 8]] },
  { id: 'aurora', name: 'The Aurora Ice', x: -1690, z: -1480, r: 190, hint: 'North-west, where the lake froze in one breath.', lore: 'Something very large turned over in its sleep down there. The ice kept the shape of it.', gift: [['stone', 340], ['marrow', 6]] },
  { id: 'elderwood', name: 'The Elderwood', x: -1650, z: 1520, r: 150, hint: 'South-west, behind the Yellow Springs, under leaves as old as names.', lore: 'The trees remember when this was a sea, and are in no hurry to have it back.', gift: [['stone', 260], ['herb', 20]] },
  { id: 'cloister', name: 'The Hanging Cloister', x: 1690, z: 1380, r: 26, y: 88, hint: 'South-east, where the painted mountains begin. Look up, about halfway.', lore: 'The builders were asked why not the top, or the bottom. They said the clouds stop here, and it seemed rude to make them climb.', gift: [['stone', 280], ['feather', 4]] },
  { id: 'azure', name: 'The Thousand Mile Mountains', x: 1740, z: 1440, r: 150, hint: 'South-east, past the desert, where painters go and do not come home.', lore: 'A boy of eighteen painted these once, all of them, on a single roll of silk.', gift: [['stone', 300], ['peach', 2]] },
];

export interface Building {
  id: string;
  name: string;
  desc: string;
  icon: string;
  cost: Cost;
  effect: (lv: number) => string;
}
export const BUILDINGS: Building[] = [
  { id: 'hall', name: 'Sect Hall', icon: 'hall', desc: 'The heart of the sect. Caps the level of every other building.', cost: { stone: 40, bamboo: 4 }, effect: (l) => `Buildings up to level ${l}` },
  { id: 'alchemy', name: 'Alchemy Hall', icon: 'cauldron', desc: 'Brew pills here, breakthrough pills included.', cost: { stone: 30, herb: 6 }, effect: (l) => `Recipes of grade ${l}` },
  { id: 'pavilion', name: 'Meditation Pavilion', icon: 'lotus', desc: 'Meditate anywhere on the sect grounds for faster qi.', cost: { stone: 40, bamboo: 8 }, effect: (l) => `+${l * 60}% qi while meditating at the sect` },
  { id: 'quarters', name: 'Disciple Quarters', icon: 'people', desc: 'New disciples arrive as your renown grows.', cost: { stone: 50, bamboo: 12 }, effect: (l) => `Room for ${l * 6} disciples` },
  { id: 'garden', name: 'Spirit Garden', icon: 'leaf', desc: 'Grows herbs, even while you are away.', cost: { stone: 45, herb: 8 }, effect: (l) => `${l * 2} herbs a minute` },
  { id: 'vein', name: 'Spirit Vein Shrine', icon: 'gem', desc: 'Draws spirit stones out of the mountain.', cost: { stone: 70, ore: 8 }, effect: (l) => `${l * 6} stones a minute` },
  { id: 'forge', name: 'Sword Forge', icon: 'anvil', desc: 'Tempers your weapon, and forges those that masters carry.', cost: { stone: 80, ore: 12 }, effect: (l) => `Weapon up to rank ${l * 4}${l < 3 ? '' : ', and treasures'}` },
  { id: 'ward', name: 'Warding Array', icon: 'shield', desc: 'Strengthens the sect heart and burns demons that reach it.', cost: { stone: 90, ore: 10, core: 6 }, effect: (l) => `+${l * 50}% heart strength` },
];
export const MAX_BUILDING = 3;
/** What the next level of a building costs, or its repair. The realm reckons with this as well as the game. */
export const raiseCost = (id: string, lv: number, broken = false): Cost => {
  const { cost } = BUILDINGS.find((q) => q.id === id)!;
  if (broken) return { stone: Math.round(cost.stone * 0.4 * Math.max(1, lv)) };
  const k = [1, 3.2, 8][lv] ?? 1;
  return Object.fromEntries(Object.entries(cost).map(([i, n]) => [i, Math.round(n * k)]));
};
export const JOBS = [
  { id: 'gather', name: 'Gather', desc: 'herbs and bamboo' },
  { id: 'mine', name: 'Mine', desc: 'ore and stones' },
  { id: 'train', name: 'Train', desc: 'qi for you' },
  { id: 'guard', name: 'Guard', desc: 'fight in invasions' },
] as const;

export interface PartnerDef {
  id: string;
  name: string;
  title: string;
  x: number;
  z: number;
  look: { female: boolean; robe: string; trim: string; inner: string; hair: string; eye: string; style: 'long' | 'knot' | 'tail' | 'wild'; mark?: string; figure: FigureId };
  weapon: 'sword' | 'spear' | 'staff' | 'fan';
  color: string;
  likes: string[];
  bonus: string;
  request: { item: string; n: number; ask: string; thanks: string };
  lines: { first: string; low: string[]; mid: string[]; high: string[]; bonded: string[]; accept: string };
}
export const PARTNERS: PartnerDef[] = [
  {
    id: 'shen', name: 'Shen Rou', title: 'Wandering physician', x: 60.4, z: 412.6,
    look: { female: true, robe: '#5fa08a', trim: '#f0e2bd', inner: '#f7f2e4', hair: '#2a2220', eye: '#4f8a63', style: 'knot', mark: '#d8605a', figure: 'shen' },
    weapon: 'fan', color: '#9ff0c0', likes: ['herb', 'lotus'], bonus: '+15% health. Heals you in battle.',
    request: { item: 'herb', n: 6, ask: 'Half the village has marsh fever and my basket is empty. Could you bring me six spirit herbs?', thanks: 'Six, and all with the roots on. You were paying attention. Nobody pays attention.' },
    lines: {
      first: 'Hold still. You have qi leaking out of your left sleeve. ...There. Shen Rou, physician. You are welcome.',
      low: ['Drink water. Cultivators always forget water.', 'If you must fight wolves, fight them one at a time.'],
      mid: ['I set aside the good tea. It would be a waste to drink it alone.', 'I kept a list of your injuries. It has become a very long list. I read it when I miss you.'],
      high: ['I have treated three sect masters and one emperor. You are the only patient I worry about.', 'Stay until the kettle boils. Then stay a little longer.'],
      bonded: ['Two pulses, one rhythm. I checked. Twice.', 'Come home in one piece. That is a medical instruction.'],
      accept: 'Yes. I had the pendant cord braided weeks ago, in case you were slow to ask. You were.',
    },
  },
  {
    id: 'lin', name: 'Lin Yue', title: 'Sword of Mirror Lake', x: -262, z: 448,
    look: { female: true, robe: '#5a78b8', trim: '#dfe9ff', inner: '#eef2fb', hair: '#1c2130', eye: '#5a86d8', style: 'long', mark: '#7fb0ff', figure: 'lin' },
    weapon: 'sword', color: '#a9ccff', likes: ['lotus', 'marrow'], bonus: '+12% critical chance. Fast, precise cuts.',
    request: { item: 'lotus', n: 3, ask: 'My master is buried on the far shore. She liked lotus. I would like three, picked by someone other than me. I am tired of crying in a boat.', thanks: 'She would have called your footwork terrible, and then taught you anyway. Thank you.' },
    lines: {
      first: 'You walk loudly. The lake heard you before I did. I am Lin Yue. Draw, or sit. Either is fine.',
      low: ['Your grip is too tight. The sword is not trying to escape.', 'Quiet, please. The heron is about to strike.'],
      mid: ['I caught myself listening for your footsteps. They are still too loud.', 'I practised the fourth form four hundred times today. You would have been bored. I would have liked it.'],
      high: ['The moon on the water breaks when I touch it. You do not.', 'I have never asked anyone to stay. I am not sure how the sentence goes.'],
      bonded: ['Your left side is mine to guard. Do not argue.', 'Two swords, one moon. It sounds better than I expected.'],
      accept: 'I had a speech. It is gone. Yes. The answer was always going to be yes.',
    },
  },
  {
    id: 'bai', name: 'Bai Zhen', title: 'Friend of beasts', x: -520, z: 82,
    look: { female: false, robe: '#8a6a44', trim: '#e6d3a4', inner: '#f2e8d2', hair: '#4a3324', eye: '#b0803a', style: 'tail', figure: 'bai' },
    weapon: 'staff', color: '#f0cf80', likes: ['core', 'tusk'], bonus: '+30% beast materials. Staggers enemies.',
    request: { item: 'tusk', n: 5, ask: 'The boars shed their cracked tusks and it hurts them if nobody clears the old ones. Bring me five. Mind the ones still attached to boars.', thanks: 'Five! The matriarch will let me sleep near the herd again. She says you smell acceptable.' },
    lines: {
      first: 'Shh, shh. Not you, the bamboo rat. Hello! Bai Zhen. If something bites you, it is probably my fault.',
      low: ['Wolves do not hate you. They just think you are slow.', 'I named that boar Radish. Please do not fight Radish.'],
      mid: ['The foxes brought me two peaches today. I think one is meant for you.', 'I talk to animals because they listen. You listen too. It is unsettling. I like it.'],
      high: ['I have slept under a different tree every night for nine years. Lately I keep choosing trees near you.', 'Radish approves of you. Radish approves of nobody.'],
      bonded: ['Home is wherever you, me and eleven animals fit.', 'You snore like a bear cub. That is a compliment.'],
      accept: 'Wait, let me put the ferret down. Yes. Yes! The ferret says yes too.',
    },
  },
  {
    id: 'yan', name: 'Yan Luo', title: 'Exile of the rift', x: 452, z: 238,
    look: { female: false, robe: '#3a2a38', trim: '#c8485a', inner: '#7a2a38', hair: '#5a1c28', eye: '#d8485a', style: 'wild', mark: '#d8485a', figure: 'yan' },
    weapon: 'spear', color: '#ff8a8a', likes: ['foxfire', 'demon'], bonus: '+15% attack. Hits hard and wide.',
    request: { item: 'foxfire', n: 5, ask: 'The rift left a cold in my bones that no hearth touches. Foxfire might. Five flames. I will not ask twice, mostly because asking once was awful.', thanks: 'Warm. I had forgotten the word for it. ...Do not look at me like that. Fine. Look.' },
    lines: {
      first: 'That is close enough. I was born on the wrong side of the rift, and people here throw things. Yan Luo. You have not thrown anything yet.',
      low: ['Demons fear patience. They have none.', 'I count exits. This hill has nine.'],
      mid: ['You came back. I had a wager with myself. I am pleased to have lost.', 'When I fight beside you, I stop counting exits.'],
      high: ['I was made to break the world open. I would rather keep this corner of it.', 'If the rift calls me back, say my name. Loudly. I will hear you.'],
      bonded: ['They will come for your sect. They will find me at the gate.', 'You are the first thing I ever chose.'],
      accept: 'You understand what I am. And you are still standing there. ...Then yes. Until the sky falls, and after.',
    },
  },
];
export const PENDANT: Cost = { stone: 30, lotus: 2 };
export const AFF_COMPANION = 35;
export const AFF_BOND = 80;

export const SECT_NAMES = ['Azure Cloud Sect', 'Ninefold Sword Sect', 'Quiet Mountain Sect', 'Moonlit Crane Sect', 'Falling Star Sect', 'Jade Lantern Sect'];
