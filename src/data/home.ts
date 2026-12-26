import type { Cost } from './content';

/** A cave of one's own, high over the edge of the world. Nobody else can find it. */
export const CAVE_LEVEL = 4;
export const CAVE_COST: Cost = { stone: 1500 };

export interface Piece {
  id: string;
  name: string;
  cost: number;
  note: string;
  /** What it is good for, where it is good for anything. */
  boon?: string;
  /** The shapes or colours it comes in. */
  styles: string[];
  /** Where it is put at first, in metres from the middle of the cave, and which way it looks. */
  at: [x: number, z: number, turn: number];
  /** How much room it needs, as the radius of a circle. */
  room: number;
}
export const PIECES: Piece[] = [
  { id: 'mat', name: 'Meditation mat', cost: 400, note: 'Woven from the rushes of Mirror Lake.', boon: 'Sitting down near it draws in 15% more qi', styles: ['Rush', 'Crimson', 'Moonlight'], at: [0, 2.6, 0], room: 0.8 },
  { id: 'table', name: 'Tea table', cost: 900, note: 'Two cups. One of them is always warm.', boon: 'Tea once a day: health, spirit, and a little affinity with whoever travels with you', styles: ['Rosewood', 'Bamboo', 'Black lacquer'], at: [-4.2, 1, 0.4], room: 1.1 },
  { id: 'lamp', name: 'Standing lamps', cost: 700, note: 'They light themselves when the sun has gone.', styles: ['Paper', 'Red silk', 'Jade'], at: [5.4, -3, 0], room: 0.5 },
  { id: 'screen', name: 'Folding screen', cost: 1400, note: 'Four panels. The picture is never quite where you left it.', styles: ['Cranes', 'Red maples', 'Night sea'], at: [-5.6, -3.4, 0.7], room: 1.3 },
  { id: 'shelf', name: 'Scholar’s shelf', cost: 2200, note: 'Scrolls, two jars, and a stone somebody gave you.', styles: ['Rosewood', 'Bamboo', 'Black lacquer'], at: [-2.4, -6.4, 0], room: 1.2 },
  { id: 'garden', name: 'Herb garden', cost: 3000, note: 'A bed of black earth between low stones.', boon: 'Six spirit herbs and a mirror lotus to pick every day', styles: ['Moss stones', 'White stones', 'Bronze rim'], at: [6.4, 1.8, 0.3], room: 1.5 },
  { id: 'pine', name: 'Old pine in a dish', cost: 3600, note: 'Four hundred years old and as tall as your chest. It would like to be left alone.', styles: ['Pine', 'Plum blossom', 'Maple'], at: [3.4, -6, 0], room: 0.9 },
  { id: 'burner', name: 'Bronze censer', cost: 5200, note: 'Three legs, two dragons, one long thread of smoke.', boon: 'Light it, and for an hour everything you defeat gives 12% more qi', styles: ['Bronze', 'Silver', 'Jade'], at: [2.4, -1.6, 0], room: 0.7 },
  { id: 'bed', name: 'Beast’s cushion', cost: 6500, note: 'Large, round, and already covered in hair.', boon: 'Your spirit beast grows 25% faster from every meal', styles: ['Crimson', 'Indigo', 'Moss'], at: [-6.4, 4, 0.8], room: 1.4 },
  { id: 'rack', name: 'Weapon rack', cost: 8000, note: 'Shows the finest things you have forged. They seem to like being looked at.', styles: ['Rosewood', 'Bamboo', 'Black lacquer'], at: [0.8, -7.2, 0], room: 1.5 },
  { id: 'spring', name: 'Warm spring', cost: 16000, note: 'It came up by itself, once it had been asked politely.', boon: 'Whoever stands in it is whole again in a few breaths', styles: ['Milky', 'Jade', 'Star water'], at: [5.6, -6, 0], room: 2 },
  { id: 'gate', name: 'Moon gate', cost: 24000, note: 'A ring of white stone at the edge of the cloud sea. The moon rises in the middle of it.', styles: ['White stone', 'Red lacquer', 'Jade'], at: [0, 12.5, 0], room: 2.6 },
];
export const pieceOf = (id: string) => PIECES.find((p) => p.id === id) ?? null;
/** Where a piece stands, which way it looks, and in which of its styles. */
export type Put = [x: number, z: number, turn: number, style: number];
/** How far from the middle furniture may stand. */
export const ROOM = 13.4;
export const putOf = (id: string): Put => [...pieceOf(id)!.at, 0];
export const putValid = (v: unknown): v is Put => Array.isArray(v) && v.length === 4 && v.every((n) => Number.isFinite(n)) && Math.hypot(v[0], v[1]) <= ROOM + 0.5 && Number.isInteger(v[3]) && v[3] >= 0 && v[3] < 3;
/** What the things in the cave are worth to whoever lives there. */
export const [MAT_QI, MAT_NEAR, SMOKE_QI, SMOKE_LASTS, CUSHION] = [1.15, 12, 1.12, 3600, 1.25];
