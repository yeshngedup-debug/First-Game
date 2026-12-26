/** Hand-placed geography. +x is east, +z is south, metres. */
export const SIZE = 6144;
export const HALF = SIZE / 2;

export interface Zone {
  id: string;
  name: string;
  x: number;
  z: number;
  r: number;
}
/** The first five are the heartland; nine more ring it, and seven great lands lie beyond the first wall of mountains. */
export const ZONES: Zone[] = [
  { id: 'bamboo', name: 'Whispering Bamboo', x: -580, z: 110, r: 300 },
  { id: 'maple', name: 'Crimson Maple Hills', x: 510, z: 290, r: 330 },
  { id: 'karst', name: 'Thousand Pillar Vale', x: -590, z: -340, r: 320 },
  { id: 'frost', name: 'Frostjade Range', x: 0, z: -600, r: 400 },
  { id: 'ember', name: 'Emberwaste', x: 620, z: -330, r: 330 },
  { id: 'heaven', name: 'Broken Pillar of Heaven', x: 40, z: -1170, r: 250 },
  { id: 'marsh', name: 'Thunder Marsh', x: 800, z: -900, r: 250 },
  { id: 'sun', name: 'Valley of Ten Suns', x: 1170, z: 10, r: 250 },
  { id: 'sand', name: 'Dragonfall Sands', x: 1010, z: 680, r: 290 },
  { id: 'harbour', name: 'Cloudharbour', x: 210, z: 1110, r: 240 },
  { id: 'ghost', name: 'Yellow Springs', x: -560, z: 1060, r: 240 },
  { id: 'blade', name: 'Tomb of Ten Thousand Swords', x: -1130, z: 500, r: 240 },
  { id: 'jade', name: 'Jade Pool Terraces', x: -1190, z: -120, r: 230 },
  { id: 'peach', name: 'Peach Blossom Valley', x: -850, z: -900, r: 230 },
  { id: 'roof', name: 'Roof of the World', x: 20, z: -2070, r: 380 },
  { id: 'abyss', name: 'Nine Fires Abyss', x: 1650, z: -1520, r: 420 },
  { id: 'sea', name: "Dragon King's Sea", x: 2130, z: -40, r: 600 },
  { id: 'azure', name: 'Thousand Mile Mountains', x: 1740, z: 1440, r: 400 },
  { id: 'elder', name: 'Elderwood', x: -1650, z: 1520, r: 410 },
  { id: 'gorge', name: 'Skyfall Gorge', x: -2060, z: 130, r: 400 },
  { id: 'aurora', name: 'Aurora Ice Fields', x: -1690, z: -1480, r: 410 },
];
/** Where the first of the great lands beyond the mountains stands in ZONES. */
export const FAR_LANDS = 14;
export const zone = (id: string) => ZONES.find((q) => q.id === id)!;

export const VILLAGE = { x: 60, z: 420, r: 64, h: 47 };
export const SECT = { x: -150, z: 90, r: 66, h: 118 };
/** Where a sect stands: its middle, and how high its ground lies. */
export interface Ground {
  x: number;
  z: number;
  h: number;
}
/** The ground of the hero's own sect. Whoever has none looks to Cloudrest Terrace, where the old foundations are. */
export const HOME: Ground = { x: SECT.x, z: SECT.z, h: SECT.h };
/** How far a sect's ground reaches past its rim until it is wild land again. */
export const RIMLAND = 40;
export const LAKE = { x: -430, z: 520, r: 190, level: 35 };
export const VOLCANO = { x: 760, z: -470, r: 190, h: 150, pit: 46, deep: 2.4 };
/** The mountain of Nine Fires, with a lake of lava in its mouth. */
export const NINEFIRES = { x: 1712, z: -1650, r: 270, h: 350, pit: 62, deep: 3.2 };
export const RIFT = { x: 700, z: -250 };
export const TOWN = { x: 214, z: 1118, r: 84, h: 47 };
/** Towns in which nobody may raise a blade against another player. */
const HAVENS = [{ ...VILLAGE, name: 'Jade Hollow', r: 80 }, { ...TOWN, name: 'Cloudharbour', r: 112 }];
export const haven = (x: number, z: number) => HAVENS.find((q) => Math.hypot(x - q.x, z - q.z) < q.r);
export const PILLAR = { x: 40, z: -1176, r: 58, h: 146 };
export const TOMB = { x: -1150, z: 505, r: 66, h: 60 };
export const BONES = { x: 968, z: 694, r: 62, h: 55 };
export const DRUM = { x: 806, z: -906, r: 24, h: 42.6 };
/** The cliff at the head of Skyfall Gorge: where the high moor ends, how high it stands and what lies below. */
export const CLIFF = { x: -2254, z: 132, top: 238, foot: 70 };
/** The wall of stone the hanging monastery clings to, in the Thousand Mile Mountains. */
export const MESA = { x: 1732, z: 1398, r: 46, ht: 172 };

interface Flat {
  x: number;
  z: number;
  r: number;
  h: number;
  /** How far the level ground takes to meet the land around it. Small makes cliffs. */
  blend?: number;
}
/** Ground kept dead level. Roads cross it at its own height and only climb or drop once outside. */
export const FLATS: Flat[] = [VILLAGE, SECT, { ...RIFT, r: 34, h: 58 }, TOWN, { ...PILLAR, blend: 46 }, { ...TOMB, blend: 11 }, { ...BONES, blend: 30 }, { ...DRUM, blend: 16 },
  // Landings of the bridge over the River of Forgetting, and ground for what stands beyond it.
  { x: -560, z: 1033, r: 6, h: 40.95, blend: 10 }, { x: -560, z: 1079, r: 6, h: 40.95, blend: 10 }, { x: -536, z: 1094, r: 5, h: 41.4, blend: 8 }, { x: -586, z: 1098, r: 7, h: 41.4, blend: 9 },
  // Shelves in the snow for the hot springs, a hand's breadth over the water.
  { x: 68, z: -592, r: 14, h: 87.05, blend: 16 }, { x: -2, z: -1968, r: 14, h: 217.05, blend: 16 }, { x: -1644, z: -1134, r: 14, h: 64.15, blend: 16 },
  // The bank inside the crescent spring.
  { x: 1080, z: 728, r: 7, h: 51.2, blend: 6 },
  // Pearl Cove, on the shore of the Dragon King's Sea.
  { x: 1556, z: 26, r: 26, h: 40.6, blend: 26 }];
/** Footings levelled for lone landmarks: [x, z, radius, blend, and optionally the spot whose height it takes]. */
export const PADS: [number, number, number, number, [number, number]?][] = [
  [-528, 72, 6.5, 9],
  [462, 224, 8, 10],
  [70, -460, 14, 20],
  [-606, -339, 12, 9],
  [-556, -262, 5.5, 7],
  [436, 262, 5, 7],
  [606, -150, 6, 9],
  [-246, 436, 3, 6],
  // Waystones of the far lands.
  [1572, 1196, 8, 18], [-1880, 60, 8, 18], [-1440, 1420, 8, 18], [-1440, -1288, 8, 18], [1450, -1310, 8, 18], [30, -1890, 9, 24],
  // Footings of the geysers.
  [422, -168, 9, 14], [449, -156, 8, 9], [402, -141, 6.5, 8], [512, -948, 11, 8], [538, -966, 6, 8], [1494, -1316, 11, 9], [1524, -1294, 9, 8], [1470, -1346, 7, 7],
  [-1752, -1194, 11.5, 9], [-1724, -1180, 7, 8], [-1776, -1218, 7, 8],
  // Where the Vermilion Bird waits.
  [-444, 1960, 23, 28],
  // Homes in the hidden valley.
  [-826, -936, 6.5, 7], [-806, -918, 6, 7], [-858, -946, 6, 7], [-886, -930, 6.5, 7], [-800, -884, 6, 7],
];

/** A body of water at one level. The ground around must stand higher than that. */
/** How deep a water can lie over the ground before that ground must belong to something else: beyond the lip of a fall, say. */
export const reaches = (q: Water) => (q.id === 'sea' ? 62 : 21);
export interface Water {
  id: string;
  /** Middle and reach. */
  x: number;
  z: number;
  r: number;
  level: number;
  /** Colour of the shallows and of the depths. */
  c: [string, string];
  /** Running water follows a line instead, `w` metres to each side. */
  line?: [number, number][];
  w?: number;
  /** Ponds are dug this deep; elsewhere the land already lies low enough. */
  dig?: number;
  /** Frozen over: it can be walked on, not swum in. */
  ice?: boolean;
  /** A hot spring to sit in: small, shallow, with low banks. */
  bath?: boolean;
}
const river = (id: string, level: number, w: number, line: [number, number][], c: [string, string]): Water => {
  const [xs, zs] = [line.map((p) => p[0]), line.map((p) => p[1])];
  const [x, z] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
  return { id, level, w, line, c, x, z, r: Math.max(...line.map((p) => Math.hypot(p[0] - x, p[1] - z))) + w + 8 };
};
export const WATERS: Water[] = [
  { id: 'lake', x: LAKE.x, z: LAKE.z, r: LAKE.r + 120, level: LAKE.level, c: ['#a1d4cb', '#408796'] },
  { id: 'marsh', x: 800, z: -900, r: 236, level: 40, c: ['#5f7f78', '#1c3a44'] },
  { id: 'sun', x: 1170, z: 10, r: 112, level: 43.5, c: ['#ffdf94', '#e39a3a'] },
  { id: 'moon', x: 1100, z: 742, r: 52, level: 50, c: ['#8fe0d6', '#1f7f96'] },
  river('canal', 44, 10, [[150, 958], [170, 1000], [196, 1050], [206, 1112], [204, 1150], [205, 1186]], ['#93c9b8', '#3a7a86']),
  river('ghost', 37.5, 13, [[-368, 1018], [-430, 1012], [-492, 1040], [-560, 1056], [-630, 1048], [-700, 1082], [-772, 1130], [-806, 1152]], ['#6a5a48', '#1d1a24']),
  river('peach', 48, 4.5, [[-960, -940], [-915, -905], [-878, -872], [-840, -868], [-812, -842]], ['#a9dccb', '#3f8a90']),
  { id: 'spring', x: 144, z: 944, r: 34, level: 44, c: ['#93c9b8', '#3a7a86'], dig: 4 },
  { id: 'heron', x: 330, z: -60, r: 44, level: 44.6, c: ['#a1d4cb', '#408796'], dig: 4 },
  { id: 'reed', x: 860, z: 200, r: 46, level: 41.6, c: ['#a1d4cb', '#408796'], dig: 4 },
  { id: 'mill', x: -868, z: -876, r: 22, level: 48, c: ['#a9dccb', '#3f8a90'], dig: 3 },
  // Beyond the first wall.
  { id: 'sea', x: 2130, z: -40, r: 612, level: 36, c: ['#74d6cc', '#0f5a80'] },
  { id: 'moor', x: -2402, z: 200, r: 34, level: 236, c: ['#a8dcd6', '#3a7f92'], dig: 5 },
  river('highmoor', 236, 8, [[-2398, 182], [-2380, 152], [-2350, 122], [-2304, 112], [-2262, 132]], ['#a8dcd6', '#3a7f92']),
  river('gorge', 58, 10, [[-2226, 132], [-2170, 116], [-2112, 142], [-2056, 206], [-1990, 220], [-1928, 178], [-1862, 176], [-1806, 214]], ['#8fd4c6', '#2f7a88']),
  { id: 'plunge', x: -2222, z: 134, r: 46, level: 58, c: ['#a8e4da', '#1f6f86'], dig: 13 },
  { id: 'stillwater', x: -1762, z: 238, r: 84, level: 58, c: ['#8fd4c6', '#24687c'], dig: 10 },
  { id: 'dew', x: -1580, z: 1462, r: 38, level: 55, c: ['#7fe0c0', '#1f6f66'], dig: 6 },
  { id: 'moss', x: -1752, z: 1604, r: 46, level: 54, c: ['#7fe0c0', '#1f6f66'], dig: 7 },
  river('azure', 60, 7, [[1566, 1262], [1606, 1318], [1652, 1392], [1640, 1468], [1700, 1532], [1786, 1546], [1846, 1512]], ['#8fd8d2', '#2a7a94']),
  { id: 'cranes', x: 1880, z: 1500, r: 50, level: 60, c: ['#8fd8d2', '#2a7a94'], dig: 8 },
  // Three gaps in the rim of the world, where the sea runs out over it.
  river('rim1', 36, 15, [[2636, -265], [2690, -290], [2748, -315]], ['#74d6cc', '#1f7a98']),
  river('rim2', 36, 17, [[2682, 18], [2740, 24], [2800, 30]], ['#74d6cc', '#1f7a98']),
  river('rim3', 36, 14, [[2590, 270], [2636, 302], [2690, 338]], ['#74d6cc', '#1f7a98']),
  // Hot springs in the snow: on the Frostjade Range, on the Roof of the World, and by the ice.
  { id: 'bath1', x: 68, z: -592, r: 9.2, level: 86.7, c: ['#c4f0e6', '#58b4ba'], dig: 0.8, bath: true },
  { id: 'bath2', x: -2, z: -1968, r: 9.2, level: 216.7, c: ['#c4f0e6', '#58b4ba'], dig: 0.8, bath: true },
  { id: 'bath3', x: -1644, z: -1134, r: 9.2, level: 63.8, c: ['#c4f0e6', '#58b4ba'], dig: 0.8, bath: true },
  { id: 'floe', x: -1690, z: -1480, r: 262, level: 53, c: ['#bfe6f2', '#2f7fa6'], ice: true },
  { id: 'tarn', x: 20, z: -2072, r: 84, level: 214, c: ['#c9ecf6', '#3a86b0'], dig: 9, ice: true },
];
/** Lava in the mouths and at the feet of the fire mountains. */
/** Water that the fire below throws into the air by turns. */
export interface Geyser {
  x: number;
  z: number;
  /** An old one stands on a cone of its own making; a young one lies in a coloured pan. */
  cone?: boolean;
  /** Size of its stone, as a share of the model's. */
  k: number;
  /** Metres the water stands at its highest. */
  high: number;
  /** Seconds from one eruption to the next, how long each lasts, and what sets it apart from the others. */
  every: number;
  blow: number;
  lag: number;
  /** Height of its foot, filled in once the land is made. */
  y?: number;
}
export const GEYSERS: Geyser[] = [
  // Where the maple hills give way to the Emberwaste.
  { x: 422, z: -168, cone: true, k: 1.25, high: 36, every: 34, blow: 8, lag: 0 }, { x: 449, z: -156, k: 0.85, high: 15, every: 13, blow: 3.6, lag: 5 }, { x: 402, z: -141, k: 0.65, high: 10, every: 9, blow: 2.8, lag: 2 },
  // The dry edge of the Thunder Marsh.
  { x: 512, z: -948, k: 1.15, high: 24, every: 21, blow: 5, lag: 8 }, { x: 538, z: -966, cone: true, k: 0.8, high: 18, every: 27, blow: 6, lag: 3 },
  // On the black plain before Nine Fires.
  { x: 1494, z: -1316, cone: true, k: 1.5, high: 48, every: 40, blow: 10, lag: 11 }, { x: 1524, z: -1294, k: 0.95, high: 17, every: 14, blow: 4, lag: 6 }, { x: 1470, z: -1346, k: 0.7, high: 11, every: 10, blow: 3, lag: 1 },
  // Out of the ice.
  { x: -1752, z: -1194, k: 1.2, high: 31, every: 25, blow: 6, lag: 4 }, { x: -1724, z: -1180, k: 0.7, high: 12, every: 11, blow: 3, lag: 9 }, { x: -1776, z: -1218, cone: true, k: 0.95, high: 22, every: 31, blow: 7, lag: 17 },
];
/** How high the water of a geyser stands at a moment, 0 to 1. The drops follow the same curve: see features.ts. */
export function gush(q: Geyser, t: number) {
  const b = (t + q.lag) % q.every;
  if (b > q.blow) return 0;
  const rise = Math.min(1, b / 0.35);
  const fall = Math.min(1, (q.blow - b) / (q.blow * 0.5));
  return rise * rise * (3 - 2 * rise) * fall * fall * (3 - 2 * fall) * (0.86 + 0.14 * Math.sin(b * 5));
}
export const LAVAS: { id: string; x: number; z: number; r: number; level: number }[] = [
  { id: 'ninefires', x: NINEFIRES.x, z: NINEFIRES.z, r: 48, level: 262 },
  { id: 'cauldron', x: 1534, z: -1402, r: 80, level: 46 },
  { id: 'emberwaste', x: VOLCANO.x, z: VOLCANO.z, r: 26, level: 128 },
  { id: 'anvil', x: 606, z: -392, r: 24, level: 56 },
];
/** Rivers of it: from which lake to which, half their width, and the way they take. They run downhill all the way. */
export const FLOWS: { from: string; to: string; w: number; line: [number, number][] }[] = [
  { from: 'ninefires', to: 'cauldron', w: 8.5, line: [[1690, -1626], [1662, -1590], [1624, -1552], [1604, -1502], [1574, -1464], [1552, -1430]] },
  { from: 'ninefires', to: 'cauldron', w: 6, line: [[1722, -1620], [1734, -1568], [1716, -1510], [1676, -1466], [1650, -1428], [1594, -1412]] },
  { from: 'ninefires', to: 'cauldron', w: 7, line: [[1742, -1648], [1800, -1640], [1862, -1604], [1896, -1540], [1880, -1466], [1822, -1410], [1746, -1376], [1676, -1340], [1592, -1378]] },
  { from: 'emberwaste', to: 'anvil', w: 4.6, line: [[744, -456], [718, -436], [690, -428], [664, -402], [616, -394]] },
];
/** Sheer cuts: the stroke that split the sword moor, and the crack that leads to the hidden valley. Heights run from first point to last. */
export const RAVINES: { pts: [number, number][]; w: number; wall: number; h: [number, number] }[] = [
  { pts: [[-898, 423], [-926, 419], [-956, 431], [-986, 455], [-1022, 466], [-1064, 464], [-1104, 482], [-1150, 505], [-1226, 526], [-1300, 574], [-1384, 588], [-1460, 626]], w: 9, wall: 6, h: [71, 56] },
  { pts: [[-664, -692], [-700, -748], [-742, -786], [-772, -822]], w: 3.6, wall: 6, h: [58, 51] },
];
/** Hills cut into rice fields: centre, reach, and the height of a step. */
export const PADDIES: { x: number; z: number; r: number; step: number; hill: number }[] = [
  { x: 150, z: 772, r: 165, step: 2.4, hill: 34 },
  { x: -900, z: -935, r: 128, step: 2.6, hill: 0 },
];
/** Bites the cloud sea takes out of the land: the great gulf before Cloudharbour, and the well the River of Forgetting falls into. */
export const BAYS: { x: number; z: number; r: number }[] = [
  { x: 262, z: 1462, r: 222 },
  { x: 290, z: 1810, r: 330 },
  { x: 330, z: 2240, r: 470 },
  { x: 380, z: 2760, r: 700 },
  { x: -908, z: 1212, r: 108 },
];
/** How far out the land reaches where nothing bites into it. */
export const RIM = 2700;

/** The slope of the Jade Pools. `a` turns it: the water runs towards that bearing. */
export const SLOPE = { x: -1190, z: -120, dir: [0.96, 0.28] as [number, number], half: 95, top: 150, foot: 60, wide: 44 };
const ease = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Half the breadth of the pools `p` metres below the middle of the slope: narrow at the spring, spreading as they fall. */
export const poolsWide = (p: number) => SLOPE.wide * (0.3 + 0.8 * ease(-SLOPE.half * 1.1, SLOPE.half * 0.5, p)) + Math.sin(p * 0.075) * 4;
/** Benches the pools sit on, broad and narrow by turns: where each begins, how deep it is, and its height. */
export const BENCHES = (() => {
  const wide = Array.from({ length: 26 }, (_, i) => {
    const q = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
    return 5 + 5.6 * (q - Math.floor(q));
  });
  const k = (2 * SLOPE.half) / wide.reduce((a, b) => a + b, 0);
  let at = -SLOPE.half;
  return wide.map((w) => {
    const b = { at, deep: w * k, y: SLOPE.top - ((at + SLOPE.half) / (2 * SLOPE.half)) * (SLOPE.top - SLOPE.foot) };
    at += w * k;
    return b;
  });
})();
/** The benches follow the curve of the hill: how much further down its fall a spot `s` metres off the middle line lies. */
export const bow = (s: number) => s * s * 0.0105 + 3.6 * Math.sin(s * 0.105 + 0.8);
/** Height of the terraces `p` metres down and `s` across. Each step is hidden behind a row's stone drapery. */
export const bench = (p: number, s: number) => {
  const u = p + bow(s);
  if (u <= -SLOPE.half) return SLOPE.top;
  const i = BENCHES.findIndex((b) => u < b.at + b.deep);
  if (i < 0) return SLOPE.foot;
  const b = BENCHES[i];
  const next = BENCHES[i + 1]?.y ?? SLOPE.foot;
  return b.y + (next - b.y) * ease(0.72, 1, (u - b.at) / b.deep);
};
/** And back again: a spot `p` metres down and `s` across. */
export const offSlope = (p: number, s: number): [number, number] => [SLOPE.x + p * SLOPE.dir[0] - s * SLOPE.dir[1], SLOPE.z + p * SLOPE.dir[1] + s * SLOPE.dir[0]];
/**
 * Crest lines of the great ranges: name, half breadth, and points with the height the crest rises above the plain. They stand in rings,
 * range behind range. art/ranges.mjs raises them and lets rain carve them.
 */
export const RIDGES: { name: string; w: number; pts: [number, number, number][] }[] = [
  // Round the heartland.
  { name: 'Cloudrest Peaks', w: 190, pts: [[-400, 30, 130], [-330, -60, 215], [-238, -118, 285], [-150, -150, 225], [-96, -210, 130]] },
  { name: 'Twin Dragon Ridge', w: 240, pts: [[-905, -20, 150], [-862, -150, 240], [-880, -300, 285], [-920, -440, 320], [-1010, -570, 370], [-1130, -680, 400]] },
  { name: 'Frostjade West', w: 270, pts: [[-440, -540, 230], [-330, -640, 330], [-215, -720, 400], [-140, -840, 360], [-130, -980, 300]] },
  { name: 'Frostjade East', w: 270, pts: [[210, -900, 290], [235, -780, 370], [290, -660, 390], [390, -570, 300], [420, -470, 190]] },
  { name: 'Emberwall', w: 230, pts: [[905, -110, 170], [985, -230, 260], [1040, -390, 320], [1050, -560, 330], [1120, -700, 360]] },
  { name: 'Redleaf Heights', w: 230, pts: [[450, 540, 150], [560, 610, 240], [645, 730, 290], [630, 870, 270], [560, 985, 210]] },
  { name: 'Mirror Hills', w: 200, pts: [[-560, 770, 160], [-690, 745, 235], [-810, 700, 270], [-880, 800, 280], [-900, 930, 230]] },
  { name: 'Northwatch', w: 240, pts: [[320, -960, 230], [450, -1030, 310], [560, -1150, 380], [545, -1300, 420]] },
  { name: 'Hidden Peaks', w: 240, pts: [[-340, -1010, 260], [-440, -1110, 340], [-560, -1190, 400], [-600, -1330, 430]] },
  // The first wall.
  { name: 'White Crane Range', w: 370, pts: [[-1500, -480, 330], [-1400, -720, 450], [-1260, -950, 510], [-1080, -1170, 530], [-850, -1330, 500], [-640, -1470, 450]] },
  { name: 'Northern Wall', w: 370, pts: [[430, -1470, 430], [700, -1390, 500], [950, -1260, 530], [1170, -1090, 500], [1330, -900, 430], [1440, -720, 340]] },
  { name: 'Sunrise Range', w: 350, pts: [[1520, 470, 300], [1530, 660, 410], [1450, 880, 480], [1300, 1080, 510], [1090, 1240, 480], [860, 1370, 400], [700, 1500, 300]] },
  { name: 'Red Lily Range', w: 350, pts: [[-260, 1440, 300], [-500, 1490, 400], [-790, 1450, 460], [-1060, 1320, 500], [-1290, 1110, 510], [-1440, 860, 460], [-1530, 620, 370]] },
  { name: 'Sword Saint Range', w: 300, pts: [[-1560, 330, 330], [-1600, 110, 410], [-1590, -120, 430], [-1540, -330, 370]] },
  // The outer wall, at the edge of the world.
  { name: 'Roof of the World', w: 520, pts: [[-760, -2290, 560], [-450, -2470, 720], [-90, -2560, 860], [260, -2530, 820], [600, -2380, 660], [900, -2230, 520]] },
  { name: 'Cinder Peaks', w: 480, pts: [[1130, -2240, 480], [1480, -2270, 580], [1850, -2110, 640], [2130, -1850, 620], [2330, -1530, 560], [2420, -1200, 470], [2540, -900, 360]] },
  { name: 'Far Azure Range', w: 480, pts: [[2560, 760, 380], [2540, 1040, 500], [2400, 1380, 600], [2180, 1700, 680], [1880, 1980, 690], [1540, 2170, 620], [1230, 2310, 500], [990, 2400, 380]] },
  { name: 'Azure Folds', w: 250, pts: [[1290, 1570, 330], [1480, 1690, 430], [1700, 1760, 480], [1910, 1680, 470], [2070, 1500, 450], [2170, 1280, 420], [2200, 1060, 350]] },
  { name: 'Jade Screen', w: 230, pts: [[1560, 1120, 300], [1720, 1080, 390], [1880, 960, 420], [2010, 800, 370], [2080, 650, 280]] },
  { name: 'Ancestor Range', w: 480, pts: [[-760, 2160, 420], [-1060, 2280, 540], [-1420, 2300, 620], [-1780, 2130, 640], [-2090, 1860, 620], [-2310, 1510, 580], [-2430, 1130, 500]] },
  { name: 'Skyfall Range', w: 460, pts: [[-2480, 760, 460], [-2580, 430, 580], [-2610, 60, 660], [-2570, -310, 640], [-2450, -660, 560]] },
  { name: 'Aurora Wall', w: 480, pts: [[-2380, -960, 500], [-2270, -1330, 600], [-2030, -1700, 660], [-1700, -1990, 680], [-1340, -2190, 640], [-1010, -2290, 560]] },
];
/** Position on that slope: metres down it from the middle, and across it. */
export const onSlope = (x: number, z: number): [number, number] => {
  const dx = x - SLOPE.x;
  const dz = z - SLOPE.z;
  return [dx * SLOPE.dir[0] + dz * SLOPE.dir[1], -dx * SLOPE.dir[1] + dz * SLOPE.dir[0]];
};

/** A road as art/roads.mjs laid it: the places it joins, half its width, how steeply it may climb, and the line it follows with a height where one is fixed. */
export interface Road {
  a: string;
  b: string;
  w: number;
  steep: number;
  pts: [number, number, number?][];
}
/** Roughly which way the lands are joined: no rock column stands across these lines. Where the roads really run is in roads.ts. */
export const LINKS: [number, number][][] = [
  [[60, 420], [30, 335], [-30, 262], [-52, 190], [-92, 142], [-122, 118], [-150, 90]],
  [[60, 420], [-60, 425], [-170, 440], [-262, 452]],
  [[-30, 262], [-170, 265], [-320, 215], [-440, 140], [-530, 95], [-690, 150]],
  [[60, 420], [190, 395], [320, 330], [450, 250], [610, 330]],
  [[450, 250], [545, 120], [590, -30], [600, -170], [700, -250], [520, -430]],
  [[-150, 90], [-120, 20], [-60, -90], [-20, -230], [10, -390], [40, -640]],
  [[-530, 95], [-600, -40], [-570, -200], [-560, -330]],
  // The outer lands.
  [[60, 420], [92, 540], [40, 660], [36, 790], [110, 900], [240, 980], [246, 1060], [240, 1118]],
  [[246, 1100], [228, 1111], [184, 1111], [140, 1111], [80, 1110], [-80, 1090], [-250, 1030], [-400, 960], [-540, 992], [-560, 1030]],
  [[-170, 440], [-206, 590], [-260, 740], [-400, 870], [-500, 950], [-540, 992]],
  [[610, 330], [740, 430], [860, 560], [950, 660], [1040, 710]],
  [[590, -30], [760, 40], [920, 30], [1040, 14], [1080, 12]],
  [[520, -430], [560, -600], [660, -740], [760, -850], [799, -897.5]],
  [[40, -640], [10, -800], [70, -930], [40, -1070], [40, -1140]],
  [[-690, 150], [-800, 290], [-900, 400], [-948, 426], [-1060, 470], [-1150, 505]],
  [[-690, 150], [-830, 80], [-980, 0], [-1078, -76]],
  [[-560, -330], [-590, -480], [-640, -620], [-664, -692], [-700, -748], [-742, -786], [-772, -822], [-846, -896]],
  // Over the first wall.
  [[1080, 12], [1240, -70], [1390, -30], [1500, 20], [1556, 26]],
  [[799, -897], [890, -970], [1010, -1020], [1120, -1080], [1220, -1180], [1330, -1260], [1450, -1310]],
  [[40, -1070], [-40, -1130], [-60, -1230], [0, -1330], [-20, -1470], [30, -1620], [20, -1760], [30, -1890]],
  [[-846, -896], [-930, -960], [-1010, -1040], [-1110, -1110], [-1230, -1190], [-1360, -1260], [-1440, -1288]],
  [[-1078, -76], [-1200, -270], [-1330, -270], [-1450, -230], [-1580, -230], [-1700, -150], [-1800, -20], [-1880, 60]],
  [[-540, 992], [-700, 960], [-860, 1010], [-1000, 1080], [-1120, 1180], [-1230, 1270], [-1350, 1350], [-1440, 1420]],
  [[1040, 710], [1150, 800], [1260, 890], [1380, 950], [1480, 1040], [1540, 1130], [1570, 1190]],
  // And round behind it.
  [[-1440, -1288], [-1750, -1060], [-1960, -750], [-2010, -420], [-1960, -170], [-1880, 60]],
  [[-1880, 60], [-1900, 400], [-1900, 720], [-1790, 1000], [-1640, 1210], [-1440, 1420]],
  [[30, -1890], [350, -1850], [700, -1790], [1000, -1690], [1250, -1500], [1450, -1310]],
  [[30, -1890], [-350, -1890], [-750, -1840], [-1100, -1690], [-1330, -1500], [-1440, -1288]],
  [[1556, 26], [1520, -300], [1560, -650], [1540, -950], [1450, -1310]],
  [[1556, 26], [1640, 330], [1690, 560], [1650, 800], [1600, 1000], [1570, 1190]],
];

export interface Shrine {
  id: string;
  name: string;
  x: number;
  z: number;
  /** Height of the floating isle it stands on, for those in the sky. */
  sky?: number;
  /** It came to a world that was already full: nothing that was set out before has to make room for it. */
  late?: boolean;
}
export const SHRINES: Shrine[] = [
  { id: 'village', name: 'Jade Hollow', x: 34, z: 392 },
  { id: 'sect', name: 'Cloudrest Terrace', x: -118, z: 104 },
  { id: 'lake', name: 'Mirror Lake', x: -246, z: 436 },
  { id: 'bamboo', name: 'Whispering Bamboo', x: -505, z: 104 },
  { id: 'maple', name: 'Crimson Maple Hills', x: 436, z: 262 },
  { id: 'karst', name: 'Thousand Pillar Vale', x: -556, z: -262 },
  { id: 'frost', name: 'Frostjade Range', x: 14, z: -412 },
  { id: 'ember', name: 'Emberwaste', x: 606, z: -150 },
  { id: 'isle', name: 'Isle of First Light', x: 212, z: 118, sky: 235 },
  { id: 'harbour', name: 'Cloudharbour', x: 262, z: 1086 },
  { id: 'jade', name: 'Jade Pool Terraces', x: -1068, z: -84 },
  { id: 'sand', name: 'Dragonfall Sands', x: 1060, z: 716 },
  { id: 'sun', name: 'Valley of Ten Suns', x: 1052, z: 24 },
  { id: 'ghost', name: 'Yellow Springs', x: -528, z: 1002 },
  { id: 'blade', name: 'Tomb of Ten Thousand Swords', x: -1106, z: 494 },
  { id: 'marsh', name: 'Thunder Marsh', x: 786, z: -884 },
  { id: 'peach', name: 'Peach Blossom Valley', x: -832, z: -906 },
  { id: 'heaven', name: 'Broken Pillar of Heaven', x: 58, z: -1124 },
  { id: 'penglai', name: 'Penglai', x: 1936, z: -352, sky: 250 },
  { id: 'palace', name: 'Palace of the Ninth Heaven', x: 541, z: -252, sky: 440 },
  { id: 'sea', name: "Dragon King's Sea", x: 1548, z: 38 },
  { id: 'azure', name: 'Thousand Mile Mountains', x: 1572, z: 1196 },
  { id: 'gorge', name: 'Skyfall Gorge', x: -1880, z: 60 },
  { id: 'elder', name: 'Elderwood', x: -1440, z: 1420 },
  { id: 'aurora', name: 'Aurora Ice Fields', x: -1440, z: -1288 },
  { id: 'abyss', name: 'Nine Fires Abyss', x: 1450, z: -1310 },
  { id: 'roof', name: 'Roof of the World', x: 30, z: -1890 },
  { id: 'ring', name: 'Ring of Nine Swords', x: 430, z: 1004, sky: 300, late: true },
  { id: 'upper', name: 'The Last Gate', x: 262, z: -676, sky: 860, late: true },
];
/** Those that everything else was set out around. */
export const FIRST_SHRINES = SHRINES.filter((q) => !q.late);

export interface Isle {
  x: number;
  z: number;
  r: number;
  top: number;
  main?: boolean;
  name?: string;
  /** The palace isle, whose shape follows a plan of its own: see isles.ts. */
  grand?: boolean;
  /** Bare ground to fight on: nothing grows in its middle, and nothing is hidden there. */
  arena?: boolean;
  /** How far a floor of stone reaches from its middle. */
  paved?: number;
  /** The colour its turf leans to, for the isles that have an air of their own. */
  tone?: string;
}
/** The Sky Palace, over the great rift. */
export const PALACE_AT = { x: 560, z: -400, r: 200, top: 440 };
/** The Frozen Pagoda, and the court in the sky that its bells carry people up to. */
export const PAGODA = { x: 70, z: -460 };
export const COURT: Isle = { ...PAGODA, r: 36, top: 560, main: true, name: 'The Court of Bells', arena: true };
/** Above everything: the way that was closed when the gods left. */
export const LAST_GATE: Isle = { x: 250, z: -700, r: 40, top: 860, main: true, name: 'The Last Gate', arena: true, paved: 24, tone: '#b9b48e' };
export const ORCHARD: Isle = { x: 20, z: -860, r: 46, top: 985, main: true, name: 'Orchard of Fallen Stars', arena: true, paved: 19, tone: '#4a5f8c' };
export const EMPTY: Isle = { x: -260, z: -720, r: 52, top: 1120, main: true, name: 'The Empty Court', arena: true, paved: 27, tone: '#c4b98a' };
/** Off Cloudharbour, where people have fought before an audience for nine hundred years. */
export const RING: Isle = { x: 430, z: 980, r: 34, top: 300, main: true, name: 'Ring of Nine Swords', arena: true, paved: 16.6 };
/** Over the edge of the world. Whoever lives there is alone. */
export const CAVE: Isle = { x: -2480, z: -2380, r: 30, top: 640, main: true, name: 'Your cave', arena: true, paved: 17.5 };
export const ISLES: Isle[] = [
  { x: 220, z: 130, r: 42, top: 235, main: true, name: 'Isle of First Light' },
  { x: 140, z: 40, r: 20, top: 262 },
  { x: 300, z: 40, r: 26, top: 290 },
  { x: -380, z: -130, r: 30, top: 270 },
  { x: -300, z: -250, r: 18, top: 300 },
  { x: 330, z: -230, r: 34, top: 310 },
  { x: -170, z: 640, r: 24, top: 205 },
  { x: 700, z: 40, r: 28, top: 265 },
  { x: -780, z: -60, r: 26, top: 285 },
  // Penglai of the eastern sea, with its two lesser sisters.
  { x: 1950, z: -340, r: 66, top: 250, main: true, name: 'Penglai' },
  { x: 1836, z: -440, r: 24, top: 282 },
  { x: 2032, z: -230, r: 28, top: 224 },
  // Stepping stones over the outer lands.
  { x: 410, z: 720, r: 26, top: 244 },
  { x: -330, z: 1210, r: 24, top: 214 },
  { x: -880, z: 250, r: 26, top: 252 },
  { x: -1010, z: -520, r: 30, top: 326 },
  { x: -330, z: -980, r: 24, top: 338 },
  { x: 420, z: -930, r: 28, top: 288 },
  { x: 960, z: 330, r: 24, top: 246 },
  // The palace of heaven keeps watch over the demon rift, with an isle of the stars and one of the moon at its sides.
  { ...PALACE_AT, main: true, grand: true, name: 'Palace of the Ninth Heaven' },
  { x: 302, z: -437, r: 46, top: 473, main: true, name: 'Starwatch' },
  { x: 816, z: -437, r: 42, top: 473, main: true, name: 'Moonrise' },
  // The steps that lead up to it from the Isle of First Light.
  { x: 365, z: -55, r: 20, top: 330 },
  { x: 430, z: -130, r: 24, top: 368 },
  { x: 500, z: -70, r: 20, top: 404 },
  { x: 560, z: -130, r: 32, top: 439.4, name: "Heaven's Threshold" },
  // Splinters that hang about it.
  { x: 412, z: -222, r: 15, top: 424 },
  { x: 742, z: -240, r: 18, top: 466 },
  { x: 566, z: -660, r: 28, top: 548 },
  // Over the Dragon King's Sea.
  { x: 2280, z: 70, r: 32, top: 226 },
  { x: 2090, z: 230, r: 26, top: 262 },
  { x: 1770, z: -110, r: 24, top: 212 },
  // Over the abyss, the roof of the world, the far mountains, the old wood, the gorge and the ice.
  { x: 1560, z: -1690, r: 26, top: 470 },
  { x: 1810, z: -1400, r: 30, top: 330 },
  { x: 150, z: -2000, r: 30, top: 420 },
  { x: -120, z: -2150, r: 26, top: 480 },
  { x: 1650, z: 1320, r: 26, top: 330 },
  { x: 1870, z: 1360, r: 34, top: 310 },
  { x: 1800, z: 1590, r: 24, top: 380 },
  { x: -1600, z: 1470, r: 30, top: 262 },
  { x: -1770, z: 1550, r: 24, top: 300 },
  { x: -2110, z: 30, r: 30, top: 340 },
  { x: -1960, z: 280, r: 26, top: 300 },
  { x: -1610, z: -1410, r: 30, top: 262 },
  { x: -1790, z: -1570, r: 26, top: 310 },
  // The court of the Frozen Pagoda, and those that came after it. At the end, so that no other isle changes its number.
  COURT,
  LAST_GATE,
  ORCHARD,
  EMPTY,
  RING,
  CAVE,
];
/** Winds that rise and carry whoever steps into them, without a sword to stand on: x, z, reach, and the heights they blow between. */
export const UPDRAFTS: { x: number; z: number; r: number; from: number; to: number }[] = [
  // From the plain to the Isle of First Light, and on from isle to isle to the threshold of the palace.
  { x: 196, z: 173, r: 7, from: 50, to: 250 },
  { x: 253, z: 93, r: 7, from: 214, to: 312 },
  { x: 323, z: 11, r: 6.5, from: 270, to: 351 },
  { x: 386, z: -79, r: 6.5, from: 310, to: 389 },
  { x: 451, z: -112, r: 6.5, from: 348, to: 425 },
  { x: 519, z: -89, r: 6.5, from: 384, to: 459 },
  // Up the great cliffs: at the fall of Skyfall Gorge, from the ice to the tarn, and out of the burning abyss.
  { x: -2208, z: 88, r: 8, from: 56, to: 260 },
  { x: -1636, z: -1376, r: 7, from: 50, to: 280 },
  { x: 1836, z: -1360, r: 8, from: 54, to: 349 },
  // From the last landing of the Hanging Cloister to the top of its rock.
  { x: 1695.7, z: 1362.9, r: 6.5, from: 155, to: 264 },
];

/** Building plots relative to the sect centre: [dx, dz, facing]. Facing 0 looks south, toward the gate. */
export const PLOTS: Record<string, [number, number, number]> = {
  hall: [0, -42, 0],
  alchemy: [-44, -12, Math.PI / 2],
  pavilion: [41, -31, -Math.PI / 4],
  quarters: [-42, 20, Math.PI / 2],
  garden: [50, -6, -Math.PI / 2],
  vein: [-36, -44, Math.PI / 4],
  forge: [10, 48, Math.PI],
  ward: [-22, 44, Math.PI * 0.85],
};
/** The heart crystal demons come for, and the gate on the road, relative to the sect centre. */
export const HEART: [number, number] = [0, 4];
export const GATE: [number, number, number] = [45, 41, Math.PI * 0.28];
/** The paved walks from the court to the doors of the halls, in metres from the sect's middle. The vein's branches off on the way to the alchemists, the pavilion's from the road. */
export const WALKS: Record<string, [number, number][]> = {
  alchemy: [[-14, 0], [-20, -1.5], [-26, -6.5], [-31, -10.6], [-36.5, -12]],
  vein: [[-26, -6.5], [-29.6, -14], [-29.4, -26], [-32.6, -40.4]],
  quarters: [[-14, 9], [-19, 13.5], [-25, 18.6], [-31, 20.2], [-41.6, 20]],
  ward: [[-6, 19], [-8, 26], [-13.5, 32], [-18.8, 38]],
  forge: [[3, 20], [5.5, 28], [9.4, 35], [10, 43.4]],
  garden: [[15, 0], [23, -1], [31, -3.6], [39, -3.4], [46.6, -6]],
  pavilion: [[28.4, -17.4], [31.4, -22.4], [36.4, -26.4]],
};
/** Ground worn bare round the halls: half its width and depth, how far its middle lies to the front of the plot's, and how much earth shows. */
export const YARDS: Record<string, [number, number, number, number]> = {
  hall: [10, 6.5, 0.5, 0.2],
  alchemy: [6.8, 7.6, 0.8, 0.35],
  pavilion: [5.2, 5.4, 0.4, 0.2],
  quarters: [10.6, 9.6, 0, 0.6],
  garden: [9.8, 6.4, -3.6, 0.5],
  vein: [4.6, 4.8, 0.2, 0.3],
  forge: [12.4, 5.6, 0.3, 0.75],
  ward: [6.2, 6.4, 0, 0.25],
};

export interface Camp {
  kind: string;
  zone: string;
  n: number;
  lv: [number, number];
  camps: number;
  /** Others of another kind who camp with them. */
  mob?: string[];
  /** Spread round the whole island between these distances from its middle, instead of within one land. */
  ring?: [number, number];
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
  { kind: 'cultivator', zone: 'ember', n: 2, lv: [13, 17], camps: 4 },
  // The wider plains, wilder the further out.
  { kind: 'wolf', zone: 'plain', n: 4, lv: [4, 9], camps: 8, ring: [600, 1080] },
  { kind: 'boar', zone: 'plain', n: 2, lv: [5, 10], camps: 7, ring: [600, 1080] },
  { kind: 'fox', zone: 'plain', n: 3, lv: [6, 11], camps: 5, ring: [650, 1080] },
  { kind: 'crane', zone: 'plain', n: 2, lv: [9, 13], camps: 4, ring: [750, 1100] },
  // The outer lands.
  { kind: 'boar', zone: 'harbour', n: 2, lv: [3, 5], camps: 3 },
  { kind: 'crane', zone: 'jade', n: 2, lv: [6, 9], camps: 4 },
  { kind: 'dune', zone: 'sand', n: 1, lv: [8, 12], camps: 6 },
  { kind: 'sunfox', zone: 'sun', n: 3, lv: [9, 13], camps: 6 },
  { kind: 'drowned', zone: 'ghost', n: 4, lv: [10, 14], camps: 8 },
  { kind: 'wraith', zone: 'blade', n: 2, lv: [12, 16], camps: 7 },
  { kind: 'thunder', zone: 'marsh', n: 3, lv: [14, 18], camps: 7 },
  { kind: 'elder', zone: 'heaven', n: 2, lv: [17, 21], camps: 6 },
  // Between the mountains beyond them.
  { kind: 'wolf', zone: 'plain', n: 4, lv: [9, 14], camps: 12, ring: [1150, 2500] },
  { kind: 'boar', zone: 'plain', n: 3, lv: [10, 15], camps: 10, ring: [1150, 2500] },
  { kind: 'fox', zone: 'plain', n: 3, lv: [10, 15], camps: 9, ring: [1150, 2500] },
  { kind: 'thunder', zone: 'plain', n: 3, lv: [13, 17], camps: 6, ring: [1500, 2500] },
  // The great lands.
  { kind: 'crane', zone: 'sea', n: 3, lv: [9, 12], camps: 5, ring: [615, 690] },
  { kind: 'mistwolf', zone: 'gorge', n: 4, lv: [12, 15], camps: 8 },
  { kind: 'crane', zone: 'gorge', n: 3, lv: [13, 16], camps: 5 },
  { kind: 'mossboar', zone: 'elder', n: 2, lv: [13, 17], camps: 8 },
  { kind: 'moonfox', zone: 'elder', n: 3, lv: [14, 18], camps: 7 },
  { kind: 'crane', zone: 'azure', n: 3, lv: [14, 18], camps: 7 },
  { kind: 'moonfox', zone: 'azure', n: 3, lv: [15, 18], camps: 5 },
  { kind: 'hoarwolf', zone: 'aurora', n: 4, lv: [16, 20], camps: 9 },
  { kind: 'wraith', zone: 'aurora', n: 2, lv: [17, 20], camps: 4 },
  { kind: 'magma', zone: 'abyss', n: 1, lv: [18, 22], camps: 8 },
  { kind: 'imp', zone: 'abyss', n: 5, lv: [18, 22], camps: 6 },
  { kind: 'cultivator', zone: 'abyss', n: 3, lv: [19, 22], camps: 6 },
  { kind: 'skyape', zone: 'roof', n: 2, lv: [19, 23], camps: 8 },
  { kind: 'wraith', zone: 'roof', n: 2, lv: [19, 22], camps: 4 },
  // What came through the rift, and what it woke. Listed last, so that nobody else's camp moves.
  { kind: 'hound', zone: 'ember', n: 3, lv: [11, 15], camps: 4, mob: ['imp'] },
  { kind: 'brute', zone: 'ember', n: 1, lv: [13, 17], camps: 3, mob: ['imp', 'imp', 'hound'] },
  { kind: 'corpse', zone: 'ghost', n: 3, lv: [10, 14], camps: 5, mob: ['bride'] },
  { kind: 'ox', zone: 'ghost', n: 1, lv: [15, 18], camps: 1, mob: ['horse'] },
  { kind: 'corpse', zone: 'blade', n: 2, lv: [13, 16], camps: 3, mob: ['bride'] },
  { kind: 'bat', zone: 'blade', n: 3, lv: [12, 15], camps: 3 },
  { kind: 'bat', zone: 'gorge', n: 4, lv: [12, 15], camps: 5 },
  { kind: 'hound', zone: 'abyss', n: 5, lv: [18, 22], camps: 5 },
  { kind: 'bat', zone: 'abyss', n: 4, lv: [19, 22], camps: 4 },
  { kind: 'ox', zone: 'abyss', n: 1, lv: [21, 25], camps: 4, mob: ['horse', 'hound', 'hound'] },
  { kind: 'lord', zone: 'abyss', n: 1, lv: [24, 28], camps: 2, mob: ['brute', 'brute', 'cultivator'] },
  // War bands on the outermost plains, for those the sky has already struck five times.
  { kind: 'lord', zone: 'plain', n: 1, lv: [24, 38], camps: 6, mob: ['hound', 'hound', 'hound', 'cultivator'], ring: [2350, 2950] },
  { kind: 'ox', zone: 'plain', n: 1, lv: [26, 36], camps: 5, mob: ['horse', 'bat', 'bat', 'bat'], ring: [2350, 2950] },
  { kind: 'corpse', zone: 'plain', n: 5, lv: [24, 34], camps: 5, mob: ['bride'], ring: [2350, 2950] },
  // The monsters of the wilds, who hunt between everybody else.
  { kind: 'tiger', zone: 'maple', n: 1, lv: [6, 8], camps: 3 },
  { kind: 'tiger', zone: 'azure', n: 2, lv: [14, 18], camps: 4 },
  { kind: 'tiger', zone: 'plain', n: 1, lv: [8, 14], camps: 7, ring: [800, 2300] },
  { kind: 'nighttiger', zone: 'karst', n: 1, lv: [6, 8], camps: 3 },
  { kind: 'nighttiger', zone: 'elder', n: 2, lv: [14, 18], camps: 4 },
  { kind: 'serpent', zone: 'jade', n: 1, lv: [7, 10], camps: 3 },
  { kind: 'serpent', zone: 'marsh', n: 2, lv: [15, 18], camps: 4 },
  { kind: 'tideserpent', zone: 'gorge', n: 2, lv: [13, 16], camps: 4 },
  { kind: 'tideserpent', zone: 'sea', n: 1, lv: [10, 13], camps: 4, ring: [615, 690] },
  { kind: 'spider', zone: 'bamboo', n: 1, lv: [4, 6], camps: 3 },
  { kind: 'spider', zone: 'elder', n: 3, lv: [14, 18], camps: 5 },
  { kind: 'spider', zone: 'marsh', n: 2, lv: [15, 18], camps: 3 },
  { kind: 'gravespider', zone: 'blade', n: 2, lv: [13, 16], camps: 4 },
  { kind: 'gravespider', zone: 'ghost', n: 2, lv: [12, 15], camps: 2 },
  { kind: 'scorpion', zone: 'sand', n: 2, lv: [8, 12], camps: 5 },
  { kind: 'scorpion', zone: 'sun', n: 2, lv: [10, 13], camps: 3 },
  { kind: 'cinderscorpion', zone: 'abyss', n: 2, lv: [18, 22], camps: 4 },
  { kind: 'golem', zone: 'karst', n: 1, lv: [9, 11], camps: 3 },
  { kind: 'golem', zone: 'heaven', n: 1, lv: [18, 21], camps: 3 },
  { kind: 'golem', zone: 'plain', n: 1, lv: [11, 16], camps: 6, ring: [900, 2400] },
  { kind: 'rimegolem', zone: 'frost', n: 1, lv: [10, 12], camps: 3 },
  { kind: 'rimegolem', zone: 'aurora', n: 1, lv: [17, 20], camps: 4 },
  { kind: 'rimegolem', zone: 'roof', n: 1, lv: [20, 23], camps: 3 },
  { kind: 'cindergolem', zone: 'abyss', n: 1, lv: [19, 22], camps: 4 },
];
