/** Everything a designer would tune: realms, items, skills, beasts, buildings, partners. */

export const STAGES = ['Early', 'Middle', 'Late', 'Peak'] as const;

export interface Realm {
  name: string;
  color: string;
  pill: string | null;
  unlock: string;
  bolts: number;
}
export const REALMS: Realm[] = [
  { name: 'Qi Condensation', color: '#9fe0c4', pill: 'foundationPill', unlock: 'Cloud Step: jump twice, then hold jump to glide.', bolts: 0 },
  { name: 'Foundation Establishment', color: '#7fd0f0', pill: 'goldenPill', unlock: 'Sword Flight. Tap the sword button and ride.', bolts: 14 },
  { name: 'Golden Core', color: '#f3c55b', pill: 'nascentPill', unlock: 'Guardian Sword Array, and flight no longer drains spirit.', bolts: 20 },
  { name: 'Nascent Soul', color: '#d99cf0', pill: 'soulPill', unlock: 'Heaven-Toppling Palm.', bolts: 26 },
  { name: 'Soul Formation', color: '#f08a70', pill: 'immortalPill', unlock: 'Your sword flies at twice its old speed.', bolts: 32 },
  { name: 'Immortal Ascension', color: '#fff3c9', pill: null, unlock: 'The ninefold sky is open to you.', bolts: 40 },
];
export const MAX_LEVEL = REALMS.length * 4 - 1;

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
  skyjade: { name: 'Sky Jade', color: '#c9fff0', icon: 'gem', desc: 'Found only on the floating isles.' },
  healPill: { name: 'Mending Pill', color: '#8ed081', icon: 'pill', pill: true, desc: 'Restores 45% of your health.' },
  qiPill: { name: 'Qi Gathering Pill', color: '#7fd0f0', icon: 'pill', pill: true, desc: 'Grants a quarter of the qi your stage needs.' },
  foundationPill: { name: 'Foundation Pill', color: '#7fd0f0', icon: 'pill', pill: true, desc: 'Needed to break into Foundation Establishment.' },
  goldenPill: { name: 'Golden Core Pill', color: '#f3c55b', icon: 'pill', pill: true, desc: 'Needed to form a Golden Core.' },
  nascentPill: { name: 'Nascent Soul Pill', color: '#d99cf0', icon: 'pill', pill: true, desc: 'Needed to birth a Nascent Soul.' },
  soulPill: { name: 'Soul Formation Pill', color: '#f08a70', icon: 'pill', pill: true, desc: 'Needed for Soul Formation.' },
  immortalPill: { name: 'Immortal Pill', color: '#fff3c9', icon: 'pill', pill: true, desc: 'Needed for the last tribulation.' },
};
export type Cost = Record<string, number>;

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
  { id: 'immortalPill', make: 1, cost: { demon: 20, skyjade: 5, ember: 8 }, hall: 3 },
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
export const SKILLS: Skill[] = [
  { id: 'crescent', name: 'Crescent Qi', icon: 'crescent', cost: 12, cd: 3, level: 0, desc: 'A wave of sword qi that passes through everything in its path.' },
  { id: 'rain', name: 'Thousand Sword Rain', icon: 'rain', cost: 26, cd: 9, level: 2, desc: 'Swords fall on the area around your target.' },
  { id: 'array', name: 'Guardian Sword Array', icon: 'array', cost: 34, cd: 18, level: 8, desc: 'Swords orbit you for ten seconds, cutting whatever comes close.' },
  { id: 'palm', name: 'Heaven-Toppling Palm', icon: 'palm', cost: 48, cd: 24, level: 12, desc: 'A palm the size of a courtyard drops out of the sky.' },
];

export type Body = 'wolf' | 'boar' | 'fox' | 'crane' | 'ape' | 'tortoise' | 'imp' | 'brute' | 'lord';
export interface Beast {
  name: string;
  body: Body;
  hp: number;
  atk: number;
  speed: number;
  reach: number;
  radius: number;
  windup: number;
  /** How the attack lands: bite in front, charge along a line, slam around itself, or a bolt. */
  move: 'bite' | 'charge' | 'slam' | 'bolt';
  drops: [string, number, number, number][];
  flying?: boolean;
  demon?: boolean;
  scale?: number;
}
export const BEASTS: Record<string, Beast> = {
  wolf: { name: 'Greywind Wolf', body: 'wolf', hp: 1, atk: 1, speed: 7.2, reach: 2.3, radius: 0.7, windup: 0.55, move: 'bite', drops: [['core', 0.6, 1, 1], ['stone', 0.7, 1, 3], ['herb', 0.2, 1, 1]] },
  boar: { name: 'Stonetusk Boar', body: 'boar', hp: 1.7, atk: 1.25, speed: 6, reach: 9, radius: 0.95, windup: 0.85, move: 'charge', drops: [['tusk', 0.75, 1, 2], ['core', 0.6, 1, 1], ['stone', 0.6, 2, 4]] },
  fox: { name: 'Maple Foxfire', body: 'fox', hp: 1.1, atk: 1.1, speed: 8, reach: 13, radius: 0.65, windup: 0.75, move: 'bolt', drops: [['foxfire', 0.7, 1, 2], ['core', 0.6, 1, 2], ['stone', 0.6, 3, 6]] },
  crane: { name: 'Stormwing Crane', body: 'crane', hp: 1.15, atk: 1.15, speed: 11, reach: 15, radius: 0.9, windup: 0.8, move: 'bolt', flying: true, drops: [['feather', 0.75, 1, 2], ['core', 0.6, 1, 2], ['stone', 0.6, 4, 8]] },
  ape: { name: 'Frostjade Ape', body: 'ape', hp: 2.3, atk: 1.45, speed: 5.8, reach: 4, radius: 1.15, windup: 0.95, move: 'slam', drops: [['marrow', 0.7, 1, 2], ['core', 0.7, 1, 3], ['stone', 0.7, 6, 12]] },
  tortoise: { name: 'Ember Tortoise', body: 'tortoise', hp: 3.2, atk: 1.5, speed: 3.6, reach: 5, radius: 1.6, windup: 1.1, move: 'slam', drops: [['ember', 0.75, 1, 2], ['ore', 0.6, 2, 4], ['stone', 0.8, 10, 18]] },
  imp: { name: 'Rift Imp', body: 'imp', hp: 0.75, atk: 0.9, speed: 7.4, reach: 2.1, radius: 0.55, windup: 0.5, move: 'bite', demon: true, drops: [['demon', 0.4, 1, 1], ['stone', 0.6, 2, 5]] },
  brute: { name: 'Demon Brute', body: 'brute', hp: 2.4, atk: 1.5, speed: 4.8, reach: 4, radius: 1.1, windup: 1, move: 'slam', demon: true, drops: [['demon', 0.9, 1, 2], ['stone', 0.8, 5, 12]] },
  lord: { name: 'Demon General', body: 'lord', hp: 8, atk: 1.8, speed: 5.4, reach: 5.5, radius: 1.3, windup: 0.95, move: 'slam', demon: true, scale: 1.15, drops: [['demon', 1, 4, 7], ['stone', 1, 40, 70]] },
};

export interface Boss {
  id: string;
  kind: string;
  name: string;
  level: number;
  x: number;
  z: number;
  drops: [string, number][];
}
export const BOSSES: Boss[] = [
  { id: 'tusk', kind: 'boar', name: 'Old Mountain-Breaker', level: 4, x: -690, z: 150, drops: [['tusk', 6], ['core', 5], ['stone', 60]] },
  { id: 'fox', kind: 'fox', name: 'Nine-Tail Hongye', level: 7, x: 610, z: 330, drops: [['foxfire', 8], ['core', 8], ['stone', 120]] },
  { id: 'ape', kind: 'ape', name: 'King of the White Peak', level: 11, x: 40, z: -640, drops: [['marrow', 9], ['core', 10], ['stone', 220]] },
  { id: 'tortoise', kind: 'tortoise', name: 'The Furnace That Walks', level: 15, x: 520, z: -430, drops: [['ember', 9], ['ore', 16], ['stone', 360]] },
  { id: 'lord', kind: 'lord', name: 'Rift Sovereign Moyan', level: 19, x: 700, z: -250, drops: [['demon', 24], ['skyjade', 4], ['stone', 900]] },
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
  { id: 'forge', name: 'Sword Forge', icon: 'anvil', desc: 'Reforge your sword to raise its power.', cost: { stone: 80, ore: 12 }, effect: (l) => `Sword up to rank ${l * 4}` },
  { id: 'ward', name: 'Warding Array', icon: 'shield', desc: 'Strengthens the sect heart and burns demons that reach it.', cost: { stone: 90, ore: 10, core: 6 }, effect: (l) => `+${l * 50}% heart strength` },
];
export const MAX_BUILDING = 3;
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
  look: { female: boolean; robe: string; trim: string; inner: string; hair: string; eye: string; style: 'long' | 'knot' | 'tail' | 'wild'; mark?: string };
  weapon: 'sword' | 'spear' | 'staff' | 'fan';
  color: string;
  likes: string[];
  bonus: string;
  request: { item: string; n: number; ask: string; thanks: string };
  lines: { first: string; low: string[]; mid: string[]; high: string[]; bonded: string[]; accept: string };
}
export const PARTNERS: PartnerDef[] = [
  {
    id: 'shen', name: 'Shen Rou', title: 'Wandering physician', x: 84, z: 402,
    look: { female: true, robe: '#5fa08a', trim: '#f0e2bd', inner: '#f7f2e4', hair: '#2a2220', eye: '#4f8a63', style: 'knot', mark: '#d8605a' },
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
    look: { female: true, robe: '#5a78b8', trim: '#dfe9ff', inner: '#eef2fb', hair: '#1c2130', eye: '#5a86d8', style: 'long', mark: '#7fb0ff' },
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
    look: { female: false, robe: '#8a6a44', trim: '#e6d3a4', inner: '#f2e8d2', hair: '#4a3324', eye: '#b0803a', style: 'tail' },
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
    look: { female: false, robe: '#3a2a38', trim: '#c8485a', inner: '#7a2a38', hair: '#5a1c28', eye: '#d8485a', style: 'wild', mark: '#d8485a' },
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
