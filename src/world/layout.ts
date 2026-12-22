/** Hand-placed geography. +x is east, +z is south, metres. */
export const SIZE = 2048;
export const HALF = SIZE / 2;

export interface Zone {
  id: string;
  name: string;
  x: number;
  z: number;
  r: number;
}
export const ZONES: Zone[] = [
  { id: 'bamboo', name: 'Whispering Bamboo', x: -580, z: 110, r: 300 },
  { id: 'maple', name: 'Crimson Maple Hills', x: 510, z: 290, r: 330 },
  { id: 'karst', name: 'Thousand Pillar Vale', x: -590, z: -340, r: 320 },
  { id: 'frost', name: 'Frostjade Range', x: 0, z: -600, r: 400 },
  { id: 'ember', name: 'Emberwaste', x: 620, z: -330, r: 330 },
];
export const VILLAGE = { x: 60, z: 420, r: 64, h: 47 };
export const SECT = { x: -150, z: 90, r: 66, h: 118 };
export const LAKE = { x: -430, z: 520, r: 190, level: 35 };
export const VOLCANO = { x: 760, z: -470, r: 190, h: 150 };
export const RIFT = { x: 700, z: -250 };
/** Ground kept dead level. Roads cross it at its own height and only climb or drop once outside. */
export const FLATS = [VILLAGE, SECT, { ...RIFT, r: 34, h: 58 }];
/** Footings levelled for lone landmarks: [x, z, radius, blend, and optionally the spot whose height it takes]. */
export const PADS: [number, number, number, number, [number, number]?][] = [
  [-528, 72, 6.5, 9],
  [462, 224, 8, 10],
  [70, -460, 14, 20],
  [-606, -339, 12, 9],
  [-548, -318, 5.5, 7, [-556, -320]],
  [436, 262, 5, 7],
  [606, -150, 6, 9],
  [-246, 436, 3, 6],
];

/** [x, z, optional fixed height] */
export const ROADS: [number, number, number?][][] = [
  [[60, 420, 47], [30, 335], [-30, 262], [-52, 190], [-92, 142], [-122, 118, 116], [-150, 90, 118]],
  [[60, 420, 47], [-60, 425], [-170, 440], [-262, 452, 37.5]],
  [[-30, 262], [-170, 265], [-320, 215], [-440, 140], [-530, 95], [-690, 150]],
  [[60, 420, 47], [190, 395], [320, 330], [450, 250], [610, 330]],
  [[450, 250], [545, 120], [590, -30], [600, -170], [700, -250], [520, -430]],
  [[-150, 90, 118], [-120, 20], [-60, -90], [-20, -230], [10, -390], [40, -640]],
  [[-530, 95], [-600, -40], [-570, -200], [-560, -330]],
];

export interface Shrine {
  id: string;
  name: string;
  x: number;
  z: number;
}
export const SHRINES: Shrine[] = [
  { id: 'village', name: 'Jade Hollow', x: 34, z: 392 },
  { id: 'sect', name: 'Cloudrest Terrace', x: -118, z: 104 },
  { id: 'lake', name: 'Mirror Lake', x: -246, z: 436 },
  { id: 'bamboo', name: 'Whispering Bamboo', x: -505, z: 104 },
  { id: 'maple', name: 'Crimson Maple Hills', x: 436, z: 262 },
  { id: 'karst', name: 'Thousand Pillar Vale', x: -548, z: -318 },
  { id: 'frost', name: 'Frostjade Range', x: 14, z: -412 },
  { id: 'ember', name: 'Emberwaste', x: 606, z: -150 },
  { id: 'isle', name: 'Isle of First Light', x: 212, z: 118 },
];

export interface Isle {
  x: number;
  z: number;
  r: number;
  top: number;
  main?: boolean;
}
export const ISLES: Isle[] = [
  { x: 220, z: 130, r: 42, top: 235, main: true },
  { x: 140, z: 40, r: 20, top: 262 },
  { x: 300, z: 40, r: 26, top: 290 },
  { x: -380, z: -130, r: 30, top: 270 },
  { x: -300, z: -250, r: 18, top: 300 },
  { x: 330, z: -230, r: 34, top: 310 },
  { x: -170, z: 640, r: 24, top: 205 },
  { x: 700, z: 40, r: 28, top: 265 },
  { x: -780, z: -60, r: 26, top: 285 },
];

/** Building plots relative to the sect centre: [dx, dz, facing]. Facing 0 looks south, toward the gate. */
export const PLOTS: Record<string, [number, number, number]> = {
  hall: [-4, -42, 0],
  alchemy: [-44, -12, Math.PI / 2],
  pavilion: [36, -34, -Math.PI / 4],
  quarters: [-42, 20, Math.PI / 2],
  garden: [50, -6, -Math.PI / 2],
  vein: [-36, -44, Math.PI / 4],
  forge: [10, 48, Math.PI],
  ward: [-22, 44, Math.PI * 0.85],
};
/** The heart crystal demons come for, and the gate on the road, relative to the sect centre. */
export const HEART: [number, number] = [0, 4];
export const GATE: [number, number, number] = [45, 41, Math.PI * 0.28];

export interface Camp {
  kind: string;
  zone: string;
  n: number;
  lv: [number, number];
  camps: number;
}
export const CAMPS: Camp[] = [
  { kind: 'wolf', zone: 'plain', n: 3, lv: [0, 2], camps: 9 },
  { kind: 'boar', zone: 'bamboo', n: 2, lv: [2, 4], camps: 7 },
  { kind: 'wolf', zone: 'bamboo', n: 3, lv: [2, 4], camps: 3 },
  { kind: 'fox', zone: 'maple', n: 3, lv: [4, 7], camps: 9 },
  { kind: 'crane', zone: 'karst', n: 3, lv: [7, 10], camps: 7 },
  { kind: 'ape', zone: 'frost', n: 2, lv: [8, 12], camps: 9 },
  { kind: 'tortoise', zone: 'ember', n: 1, lv: [12, 16], camps: 7 },
  { kind: 'imp', zone: 'ember', n: 4, lv: [12, 16], camps: 6 },
];
