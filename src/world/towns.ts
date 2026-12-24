import { TOWN, VILLAGE, WATERS } from './layout';

/**
 * The two towns, piece by piece: what stands where, which ground is paved and which is worn bare. Plain numbers only, because
 * the workers that make the land read them as well as the code that builds the houses.
 */
export type Put = [piece: string, x: number, z: number, turn: number];
/** Where a point of a piece stands in the world: metres to its right, to its front. */
export const spot = ([, x, z, t]: Put, u: number, v: number): [number, number] => [x + Math.cos(t) * u + Math.sin(t) * v, z - Math.sin(t) * u + Math.cos(t) * v];
const near = (o: { x: number; z: number }, list: Put[]): Put[] => list.map(([p, x, z, t]) => [p, o.x + x, o.z + z, t]);

/** The turns of the shops on either side of the street in the village: the street runs up to the gate at a slant. */
const [EAST, WEST] = [-1.257, 1.884];
const { PI } = Math;
/** Jade Hollow, in metres from its middle: a street of shops from the gate down to the well, an inn, an old tree, gardens. */
export const JADE = near(VILLAGE, [
  ['gate_jade', -17, -54, 0.3],
  ['shop_arms', -5, -40.3, EAST],
  ['shop_grain', -2.6, -33, EAST],
  ['shop_tea', -0.3, -25.8, EAST],
  ['shop_noodle', 2.1, -18.6, EAST],
  ['house1', -21.4, -38, WEST],
  ['shop_silk', -14.7, -19.6, WEST],
  ['shop_heal', -12.3, -12.4, WEST],
  ['inn_jade_', 17.5, -16.5, -0.35],
  ['house1', -26, -8, 0],
  ['house2', -20, 11, PI],
  ['court', -12, 42, PI],
  ['notice', 3, -10.4, -0.61],
  ['sedan', 8.8, -9.4, 0.9],
  ['stall_light', -9.2, -4.4, 0.97],
  ['stall_toys', -10.6, 6.2, 1.73],
  ['stall_fruit', 13.4, 3, -1.47],
  ['candy', 8.6, -5, 0],
  ['treering', 16, 13, -2.18],
  ['teatable', 9.8, 14.2, 0.3],
  ['umbrella1', 9.8, 14.2, 0],
  ['teatable', 12.2, 19.6, 0.9],
  ['umbrella2', 12.2, 19.6, 0],
  ['trays', 24.6, 22.4, 0.6],
  ['trayrack', 20.8, 26.6, 2.5],
  ['corn', 27.4, 18.6, -0.9],
  ['washing', 37.4, 9.4, 0.2],
  ['washing', -39.6, -16.4, 0.9],
  ['hay', 48.6, -3.4, 0.4],
  ['cart', 35.4, -1.4, -2.5],
  ['veg1', -22.4, 20.4, 0],
  ['veg3', -27.2, 20.4, 0],
  ['veg2', -22.4, 24.4, 0],
  ['veg1', -27.2, 24.4, PI],
  ['trays', -33.2, 16.8, 1.5],
]);
/** Fences: middles and turns of three-metre pieces, round the vegetable beds. */
export const FENCES = near(VILLAGE, [
  ...[-28.6, -25.6, -21.2].map((x): Put => ['fence', x, 17.9, 0]),
  ...[-28.6, -25.6, -22.6, -20.4].map((x): Put => ['fence', x, 27, 0]),
  ...[19.4, 22.4, 25.5].map((z): Put => ['fence', -30.1, z, PI / 2]),
  ...[19.4, 22.4, 25.5].map((z): Put => ['fence', -19.4, z, PI / 2]),
]);
/** What stood there before the streets were built and still does: kind, x, z, turn. */
export const OLD_HOMES: [string, number, number, number][] = [
  ['cottage', -32, -22, 0.9], ['farmhouse', -38, 8, 1.6], ['cottage', -31.5, 36.5, 2.3], ['farmhouse', 32, 32, -2.2], ['cottage', 42, 2, -1.5], ['farmhouse', 34, -28, -0.8],
];

/** Cloudharbour: a street from the gate to the market, an inn beside it, quays along the canal, a beacon over the clouds. */
const E = -PI / 2;
const W = PI / 2;
export const MARKET = { x: TOWN.x + 36, z: TOWN.z + 2 };
export const CLOUD: Put[] = [
  ['gate_cloud', 241.7, 1049, 0.374],
  ['shop_silk', 253, 1058.6, E],
  ['shop_noodle', 253, 1066.2, E],
  ['shop_arms', 253, 1073.8, E],
  ['shop_heal', 252.4, 1097.6, E],
  ['shop_grain', 230.6, 1096.4, W],
  ['shop_tea', 231, 1129.6, W],
  ['inn_cloud_', 259, 1142.4, -2.777],
  ['house1', 167.4, 1125, PI],
  ['house2', 165.6, 1097.2, 0],
  ['house1', 151, 1121.6, PI],
  // The miller's, with its back to the wheel.
  ['house2', 180.6, 1046.6, -1.092],
  ['notice', 236.2, 1107.4, 2.2],
  ['sedan', 267.4, 1130.6, -2.3],
  ['umbrella3', 243.6, 1131.4, 0],
  ['teatable', 243.6, 1131.4, 0.4],
  ['umbrella1', 238.8, 1137.6, 0],
  ['teatable', 238.8, 1137.6, 1.1],
  ['cart', 238.2, 1086.4, 0.3],
  ['cart', 179.4, 1132.4, 1.9],
  ['washing', 158.6, 1144, 0.3],
  ['washing', 284.4, 1097, 1.2],
];
/** Stalls round the market: which, and how far round. */
export const STALLS: Put[] = ['stall_fruit', 'stall_fish', 'stall_light', 'stall_fish', 'stall_toys', 'stall_fruit'].map((p, i) => {
  const a = i * (PI / 3) + 0.5;
  const [x, z] = [MARKET.x + Math.cos(a) * 9.6, MARKET.z + Math.sin(a) * 9.6];
  return [p, x, z, Math.atan2(MARKET.x - x, MARKET.z - z)];
});
/** Things of the harbour, from the other set. */
export const HARBOUR: Put[] = [
  ['lanterntree', MARKET.x, MARKET.z, 0],
  ['beacon', 270, 1166.4, -2.5],
  ['hoist', 244.4, 1168.8, 0.5],
  ['hoist', 224.6, 1124.4, E],
  ['nets', 180.4, 1163.6, 0.2],
  ['nets', 225, 1172, -0.3],
  ['tackle', 255.6, 1168.6, 0.5],
  ['tackle', 180.8, 1121.4, W],
];

// The canal ------------------------------------------------------------------------------------------------------------
export const CANAL = WATERS.find((q) => q.id === 'canal')!;
/** Metres from the middle of the canal to the face of the quay, and to the back of its pavement. */
export const QUAY = { face: 9, back: 16.6, from: 1036, to: 1172, piece: 8 };
/** The middle of the canal at a given z, and the way it runs there. */
export function stream(z: number): { x: number; dx: number; dz: number } {
  const l = CANAL.line!;
  let i = 0;
  while (i < l.length - 2 && z > l[i + 1][1]) i++;
  const [a, b] = [l[i], l[i + 1]];
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const d = Math.hypot(dx, dz);
  return { x: a[0] + (dx * (z - a[1])) / dz, dx: dx / d, dz: dz / d };
}
export const MOON_BRIDGE = { x: stream(1151.5).x, z: 1151.5 };
/** Both quays, eight metres to a piece: which piece, and where. They leave the covered bridge its place. */
export const QUAYS: Put[] = ([-1, 1] as const).flatMap((side) => {
  const out: Put[] = [];
  const edge = (z: number) => {
    const s = stream(z);
    return [s.x + side * QUAY.face * s.dz, z - side * QUAY.face * s.dx] as const;
  };
  for (const [from, to] of [[side < 0 ? QUAY.from : 1052, 1104.4], [1117.6, QUAY.to]] as const) {
    const n = Math.round((to - from) / QUAY.piece);
    for (let i = 0; i < n; i++) {
      const [za, zb] = [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n];
      const [a, b] = [edge(za), edge(zb)];
      const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      // The front looks out over the water. Stairs and landings take turns with plain wall, but not under the bridge.
      const turn = Math.atan2(-side * (b[1] - a[1]), side * (b[0] - a[0]));
      const under = Math.abs(z - MOON_BRIDGE.z) < 7;
      const kind = under ? 'bank' : (i + (side > 0 ? 1 : 0)) % 4 === 2 ? 'watersteps' : (i + (side > 0 ? 1 : 0)) % 4 === 0 ? 'landing' : 'bank';
      out.push([kind, x, z, turn]);
      if (i === 0 || i === n - 1) {
        const e = i ? b : a;
        out.push(['bankend', e[0], e[1], turn]);
      }
    }
  }
  return out;
});
/** Boats at the quays: which, how far down the canal, metres from its middle, turn. */
export const BOATS: Put[] = ([['sampan', 1061, 6.9, 0.05], ['barge', 1079, -6.8, 0.1], ['sampan', 1097, 7, 3.2], ['barge', 1124.5, 6.8, 3.1], ['sampan', 1133, -6.9, 0], ['sampan', 1165, 6.8, 0.1], ['barge', 1167, -6.6, 3.2]] as const).map(([p, z, off, t]) => {
  const s = stream(z);
  return [p, s.x + off * s.dz, z - off * s.dx, Math.atan2(s.dx, s.dz) + t];
});

// The ground --------------------------------------------------------------------------------------------------------------
/** Half the ground each piece takes up, and how far the middle of that lies in front of its own. */
const FOOT: Record<string, [number, number, number]> = {
  shop_tea: [3.9, 4.4, 0.6], shop_silk: [3.9, 4.4, 0.6], shop_heal: [3.9, 4.4, 0.6], shop_grain: [3.9, 5, 1], shop_arms: [3.9, 4.4, 0.6], shop_noodle: [3.9, 5, 1],
  inn_jade_: [7.7, 6.2, 0.6], inn_cloud_: [7.7, 6.2, 0.6], house1: [5.2, 4.6, 0.4], house2: [4.2, 3.6, 0.4], court: [10.6, 9.2, -0.6],
  treering: [3.4, 3.4, 0], teatable: [1.7, 1.7, 0], veg1: [2.4, 1.9, 0], veg2: [2.4, 1.9, 0], veg3: [2.4, 1.9, 0], trays: [2.1, 1.3, 0], hay: [2.4, 1.8, 0],
  stall_fruit: [2, 1.6, 0.2], stall_fish: [2, 1.6, 0.2], stall_light: [1.8, 1.6, 0.2], stall_toys: [1.8, 1.6, 0.2], beacon: [4.6, 5, 0.6], notice: [1.6, 0.8, 0.4],
};
/** Ground with nothing growing on it: middle, half width and depth, turn. */
export const BARE = [...JADE, ...CLOUD, ...STALLS, ...HARBOUR].flatMap(([p, x, z, t]) => {
  const f = FOOT[p];
  return f ? [{ x: x + Math.sin(t) * f[2], z: z + Math.cos(t) * f[2], hw: f[0], hd: f[1], c: Math.cos(t), s: Math.sin(t) }] : [];
});
const V = (x0: number, z0: number, x1: number, z1: number, w: number): Lane => [VILLAGE.x + x0, VILLAGE.z + z0, VILLAGE.x + x1, VILLAGE.z + z1, w];
/** Paved lanes: from, to, half their width. */
export type Lane = [number, number, number, number, number];
export const LANES: Lane[] = [
  V(1, 1, -4, -12, 3.4), V(-4, -12, -10, -29, 3.5), V(-10, -29, -17, -54, 3.3), V(-17, -54, -19.4, -62, 2.8), V(-10.6, -28, -24, -28.4, 3.6),
  V(7, 0, 14.6, -9.6, 2.8), V(-1, 9, -5.4, 20, 1.3), V(-5.4, 20, -12, 33.4, 1.3), V(-4, 3, -25.4, -1.2, 1.3), V(10, 9, 13.6, 10.6, 2.2),
  [240, 1044, 242.4, 1050.6, 2.8], [242.4, 1050.6, 246.2, 1060, 3.1], [246.2, 1060, 242.8, 1080, 3.1], [242.8, 1080, 240.8, 1092, 3.1], [240.8, 1092, 241.6, 1110, 3.3],
  [222, 1111, 240, 1113, 2.7], [253, 1131, 256.6, 1136.6, 2.8], [249, 1131, 246.4, 1150, 2.2], [246.4, 1150, 250, 1171, 2.2], [245.4, 1152, 236, 1155, 1.7], [236, 1155, 219, 1151.6, 1.7],
  [190, 1111, 172, 1111, 1.7], [242.6, 1086, 261, 1086.4, 1.9],
];
/** Strips where nothing grows and nothing is paved by the ground itself: the quays bring their own stones. */
const STRIPS: Lane[] = [
  [stream(QUAY.from).x, QUAY.from, 196, 1050, 17.4], [196, 1050, 206, 1112, 17.4], [206, 1112, 204, 1150, 17.4], [204, 1150, stream(QUAY.to).x, QUAY.to + 1, 17.4],
];
const inside = ([x0, z0, x1, z1, w]: Lane, x: number, z: number) => {
  const [bx, bz, px, pz] = [x1 - x0, z1 - z0, x - x0, z - z0];
  const t = Math.min(1, Math.max(0, (px * bx + pz * bz) / (bx * bx + bz * bz)));
  return w - Math.hypot(px - bx * t, pz - bz * t);
};
/** Metres within the nearest house, stall or quay, negative outside. Anything beyond four metres is the same. */
export function under(x: number, z: number) {
  let best = -4;
  for (const q of BARE) {
    const [dx, dz] = [x - q.x, z - q.z];
    if (dx * dx + dz * dz > 300) continue;
    const d = Math.min(q.hw - Math.abs(dx * q.c - dz * q.s), q.hd - Math.abs(dx * q.s + dz * q.c));
    if (d > best) best = d;
  }
  for (const l of STRIPS) best = Math.max(best, inside(l, x, z));
  return best;
}
/** The same for all ground that is built over, paved or dug. */
export function builtOver(x: number, z: number) {
  let best = under(x, z);
  for (const l of LANES) best = Math.max(best, inside(l, x, z));
  return best;
}
