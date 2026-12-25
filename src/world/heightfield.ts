import { clamp, hash2, inRows, lerp, noise2, Rng, smooth } from '../core/math';
import { BAYS, bench, CLIFF, FAR_LANDS, FLATS, FLOWS, HALF, type Ground, LAKE, LAVAS, LINKS, MESA, NINEFIRES, onSlope, PADDIES, PADS, PLOTS, poolsWide, RAVINES, reaches, RIM, RIMLAND, type Road, SECT, SIZE, SLOPE, TOWN, VILLAGE, VOLCANO, WALKS, type Water, WATERS, YARDS, zone, ZONES } from './layout';
import { rangesAt } from './ranges';
import { RESTS, ROADS } from './roads';
import { builtOver, QUAY, stream, under } from './towns';

export const N = SIZE / 2;
export const CELL = SIZE / N;
/** Soil changes slowly, so it is kept at half as many points each way. */
export const SOIL_N = N / 2;
/** In the order of ZONES, after the open plain. */
export const BIOMES = ['plain', 'bamboo', 'maple', 'karst', 'frost', 'ember', 'heaven', 'marsh', 'sun', 'sand', 'harbour', 'ghost', 'blade', 'jade', 'peach', 'roof', 'abyss', 'sea', 'azure', 'elder', 'gorge', 'aurora'] as const;
export type Biome = (typeof BIOMES)[number];
const at = (id: Biome) => BIOMES.indexOf(id);
const [FROST, EMBER, MARSH, SUN, SAND, GHOST, BLADE, JADE, ABYSS, AURORA] = (['frost', 'ember', 'marsh', 'sun', 'sand', 'ghost', 'blade', 'jade', 'abyss', 'aurora'] as const).map(at);

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const NEVER = 1e9;
interface Look {
  /** Two shades of what grows there. */
  grass: [string, string];
  rock: string;
  /** Trodden ground. */
  tread: string;
  /** How thickly grass grows, and the height above which snow lies. */
  lush: number;
  snow: number;
  /** How far its heights turn to dark pine and then to blue stone, as on a scroll. */
  scroll: number;
  /** What it is made of beside turf: leaf litter, dirt, sand, snow; ash, mud, pebbles. The last says how much its rock lies in layers rather than blocks. */
  soil: [number, number, number, number, number, number, number, number];
}
const LAND: Record<Biome, Look> = {
  plain: { grass: ['#7a9854', '#9bab62'], rock: '#8d8b7c', tread: '#b0976b', lush: 1, snow: 540, scroll: 1, soil: [0.1, 0, 0, 0, 0, 0, 0, 0] },
  bamboo: { grass: ['#587f45', '#7b9a4c'], rock: '#7d8474', tread: '#8f7d58', lush: 0.75, snow: 420, scroll: 0.8, soil: [0.8, 0, 0, 0, 0, 0, 0, 0] },
  maple: { grass: ['#b98a45', '#cf6f3a'], rock: '#97806b', tread: '#a5805a', lush: 1, snow: 420, scroll: 0.35, soil: [0.9, 0, 0, 0, 0, 0, 0, 0.2] },
  karst: { grass: ['#74985a', '#9caf68'], rock: '#9aa094', tread: '#a49a7e', lush: 1, snow: 400, scroll: 0.7, soil: [0.2, 0, 0, 0, 0, 0, 0.12, 0.3] },
  frost: { grass: ['#e9f0f4', '#cfe0ea'], rock: '#8497a8', tread: '#c3ccd0', lush: 0, snow: 150, scroll: 0, soil: [0, 0, 0, 1, 0, 0, 0, 0] },
  ember: { grass: ['#5b4a44', '#3d3331'], rock: '#4a3f3f', tread: '#6b5a50', lush: 0.12, snow: NEVER, scroll: 0, soil: [0, 0, 0, 0, 1, 0, 0, 0] },
  heaven: { grass: ['#e6edf3', '#c9d9e6'], rock: '#8193a8', tread: '#b9c4cb', lush: 0, snow: 140, scroll: 0, soil: [0, 0, 0, 0.7, 0, 0, 0.1, 0] },
  marsh: { grass: ['#4c5b46', '#5f5c44'], rock: '#434b49', tread: '#5a5140', lush: 0.55, snow: NEVER, scroll: 0.3, soil: [0.1, 0, 0, 0, 0, 0.85, 0, 0] },
  sun: { grass: ['#a3a04c', '#cdb052'], rock: '#a2845f', tread: '#c79c5c', lush: 1, snow: NEVER, scroll: 0.2, soil: [0.15, 0.25, 0, 0, 0, 0, 0, 0.6] },
  sand: { grass: ['#dcb67a', '#ecd09a'], rock: '#b0603e', tread: '#cfae7c', lush: 0, snow: NEVER, scroll: 0, soil: [0, 0, 1, 0, 0, 0, 0, 1] },
  harbour: { grass: ['#7d9c58', '#9bb066'], rock: '#8f9286', tread: '#a89b80', lush: 1, snow: 440, scroll: 1, soil: [0.12, 0, 0, 0, 0, 0, 0, 0] },
  ghost: { grass: ['#4b3a3b', '#592c2f'], rock: '#40373a', tread: '#6a5b5e', lush: 0.5, snow: NEVER, scroll: 0, soil: [0.1, 0, 0, 0, 0.5, 0.35, 0, 0] },
  blade: { grass: ['#77826c', '#8d9088'], rock: '#6c7579', tread: '#8b8b86', lush: 0.55, snow: 330, scroll: 0.6, soil: [0, 0.35, 0, 0, 0, 0, 0.35, 0] },
  jade: { grass: ['#8cab78', '#b2c794'], rock: '#c9c0a6', tread: '#cfc4a2', lush: 0.8, snow: 290, scroll: 0.5, soil: [0.1, 0, 0, 0, 0, 0, 0.15, 0.8] },
  peach: { grass: ['#84a857', '#aabf68'], rock: '#8a9484', tread: '#bba47a', lush: 1, snow: 300, scroll: 0.8, soil: [0.25, 0, 0, 0, 0, 0, 0, 0.2] },
  roof: { grass: ['#e8f0f6', '#c6d9e8'], rock: '#7f92a8', tread: '#c3ccd0', lush: 0, snow: 120, scroll: 0, soil: [0, 0, 0, 0.92, 0, 0, 0.08, 0] },
  abyss: { grass: ['#463b39', '#2c2626'], rock: '#36302f', tread: '#5f5049', lush: 0, snow: NEVER, scroll: 0, soil: [0, 0, 0, 0, 1, 0, 0, 0] },
  sea: { grass: ['#86a865', '#b4bd76'], rock: '#8a9088', tread: '#c9b488', lush: 1, snow: 440, scroll: 1, soil: [0, 0, 0.35, 0, 0, 0, 0.1, 0.2] },
  azure: { grass: ['#5f9474', '#86b07c'], rock: '#7f97a2', tread: '#a99d80', lush: 1, snow: 480, scroll: 1.25, soil: [0.25, 0, 0, 0, 0, 0, 0.08, 0.3] },
  elder: { grass: ['#3f6f42', '#5f8f4a'], rock: '#6c7466', tread: '#7f6f52', lush: 0.8, snow: 440, scroll: 1, soil: [0.85, 0, 0, 0, 0, 0, 0, 0] },
  gorge: { grass: ['#6f9a5c', '#93b268'], rock: '#8a8f86', tread: '#a59a7c', lush: 1, snow: 440, scroll: 1, soil: [0.15, 0, 0, 0, 0, 0, 0.25, 0.5] },
  aurora: { grass: ['#dfeaf2', '#b4d0e2'], rock: '#8fb0c6', tread: '#c0ccd4', lush: 0, snow: 40, scroll: 0, soil: [0, 0, 0, 1, 0, 0, 0, 0] },
};
/** The height above which snow lies. */
export const snowline = (b: Biome) => LAND[b].snow;
const each = BIOMES.map((b) => LAND[b]);
const GRASS = each.map((l) => hex(l.grass[0]));
const GRASS2 = each.map((l) => hex(l.grass[1]));
const ROCK = each.map((l) => hex(l.rock));
const TREAD = each.map((l) => hex(l.tread));
const LUSH = each.map((l) => l.lush);
const SNOWLINE = each.map((l) => l.snow);
const SCROLL = each.map((l) => l.scroll);
const SOIL = each.map((l) => l.soil);
/** What the banks are made of: sand, mud or pebbles. */
const SHORE: Record<string, 2 | 3 | 5 | 6> = { lake: 2, marsh: 5, sun: 6, moon: 2, canal: 6, spring: 6, ghost: 5, peach: 6, mill: 6, heron: 5, reed: 5, sea: 2, dew: 5, moss: 5, floe: 3, tarn: 3 };
const PATH = hex('#c3a878');
/** Earth trodden hard by many feet. */
const EARTH = hex('#8d7a5e');
const TUFA = hex('#e2d8bb');
const PINE = hex('#3f6a4e');
const AZURE = hex('#5c8790');
/** What the edge of each water is made of. */
const BANK: Record<string, RGB> = Object.fromEntries(Object.entries({ lake: '#cbbd8e', marsh: '#3b4238', sun: '#c78d4c', moon: '#e6cb96', canal: '#a79c7e', spring: '#a79c7e', ghost: '#2c2428', peach: '#b9ad84', mill: '#b9ad84', heron: '#b5b083', reed: '#b5b083', sea: '#e6d3a0', dew: '#4c5a40', moss: '#4c5a40', floe: '#dbe8f0', tarn: '#dbe8f0' }).map(([k, c]) => [k, hex(c)]));
/** The painted bands of the Rainbow Ridge. */
const BANDS: RGB[] = ['#a8452f', '#d0733f', '#e6bd74', '#d9cfae', '#8f9f92', '#c25a3a', '#e0a25a', '#8a3a2c'].map(hex);
const FIELDS: RGB[] = ['#8db7a6', '#92b84c', '#a9c25a', '#cdb95c', '#7fae9c'].map(hex);
/** What lies on the floor of the sea: pale sand, weed, and the reefs. */
const REEF: RGB[] = ['#d8c79c', '#5f8f7a', '#c9776a', '#d9a86a'].map(hex);

/** Math.hypot guards against overflow at ten times the price, and this file measures millions of distances. */
const len = (x: number, z: number) => Math.sqrt(x * x + z * z);
/** Smooth meeting of two distances, so one shore runs into another in soft curves. */
const join = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const SEA = WATERS.find((q) => q.id === 'sea')!;
/** Metres out to sea, before the coast is roughened; negative on land. */
function coast(x: number, z: number) {
  const [a, b] = [Math.abs(x), Math.abs(z)];
  // Squarer than a circle, so that the mountains in the corners stand on land.
  let e = join(Math.cbrt(a * a * a + b * b * b) - RIM, len(x - SEA.x, z - SEA.z) - SEA.r - 44, 160);
  for (const b of BAYS) e = -join(-e, len(x - b.x, z - b.z) - b.r, 50);
  return e;
}
/** Distance to a run of straight pieces, and how far along it the nearest point lies (0 to 1). */
function along(pts: [number, number][], x: number, z: number): [number, number] {
  let best = 1e9;
  let share = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const dx = pts[i + 1][0] - ax;
    const dz = pts[i + 1][1] - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    const d = len(x - ax - dx * t, z - az - dz * t);
    if (d < best) {
      best = d;
      share = (i + t) / (pts.length - 1);
    }
  }
  return [best, share];
}

/** Points every `step` metres or so along a smooth line through `pts`. Heights carry over between two points that both have one. */
export function curve(pts: Road['pts'], step: number): Road['pts'] {
  const out: Road['pts'] = [];
  for (let s = 0; s < pts.length - 1; s++) {
    const [p0, p1, p2, p3] = [pts[Math.max(0, s - 1)], pts[s], pts[s + 1], pts[Math.min(pts.length - 1, s + 2)]];
    const n = Math.max(1, Math.round(len(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let q = 0; q < n; q++) {
      const t = q / n;
      const at = (i: 0 | 1) => 0.5 * (2 * p1[i] + (p2[i] - p0[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t * t + (3 * p1[i] - p0[i] - 3 * p2[i] + p3[i]) * t * t * t);
      out.push([at(0), at(1), p1[2] !== undefined && p2[2] !== undefined ? lerp(p1[2], p2[2], t) : q ? undefined : p1[2]]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export interface Pillar {
  x: number;
  z: number;
  r: number;
  ht: number;
}

// The land is made in strips of rows, so that many hands can share the work. ------------------------------------------

/** A strip of raw land, rows j0 up to j1. */
export interface Raw {
  j0: number;
  j1: number;
  h: Float32Array;
  /** The land whose reach is strongest here, plus one, and how strong it is. */
  zone: Uint8Array;
  zoneW: Uint8Array;
  biome: Uint8Array;
  /** Metres out to sea, every eighth metre, from row j0 to j1 with both ends. */
  coast: Float32Array;
}
/** What the painter has to know about a strip. Heights come with `SIDE` rows more on either side. */
export interface Bare extends Omit<Raw, 'coast'> {
  /** Quarter metres to the middle of the nearest road, and that road's half width as `path` keeps it. */
  way: Uint8Array;
  wide: Uint8Array;
  pool: Uint8Array;
  heat: Uint8Array;
  /** Where sects stand, and the columns to paint if not all of them. */
  grounds: [number, number][];
  cols?: [number, number];
}
/** A piece of the land that has changed since it was made, for the graphics card: its first column and row, and how many there are of each. */
export interface Patch {
  i: number;
  j: number;
  w: number;
  d: number;
  h: Float32Array;
  path: Uint8Array;
  color: Uint8Array;
  data: Uint8Array;
  soilA: Uint8Array;
  soilB: Uint8Array;
}
export interface Painted {
  j0: number;
  j1: number;
  color: Uint8Array;
  data: Uint8Array;
  soilA: Uint8Array;
  soilB: Uint8Array;
}
export type Job = { raise: [number, number] } | { paint: Bare };
/** Does pieces of work in any order and hands each back as it is finished. */
export interface Crew {
  run(ranges: Float32Array, jobs: (() => Job)[], done: (r: Raw | Painted, share: number) => void): Promise<void>;
}
export const work = (job: Job, ranges: Float32Array) => ('raise' in job ? raise(job.raise[0], job.raise[1], ranges) : paint(job.paint, ranges));
/** Rows to a strip. */
const STRIP = 96;
const strips = Array.from({ length: N / STRIP }, (_, i): [number, number] => [i * STRIP, (i + 1) * STRIP]);
const pause = () => new Promise<void>((r) => setTimeout(r, 0));
const alone: Crew = {
  async run(ranges, jobs, done) {
    for (const [i, job] of jobs.entries()) {
      done(work(job(), ranges), (i + 1) / jobs.length);
      if (i % 4 === 3) await pause();
    }
  },
};

/** The coast is smooth, so it is measured every eight metres and drawn between. */
const COAST = N / 4 + 1;
const coastRow = (j: number, out: Float32Array, o: number) => {
  for (let i = 0; i < COAST; i++) out[o + i] = coast(i * CELL * 4 - HALF, j * CELL * 4 - HALF);
};
/** Which lands can reach each block of 64 metres. */
const BLOCKS = N / 32;
const reach = () =>
  Array.from({ length: BLOCKS * BLOCKS }, (_, q) => {
    const x = ((q % BLOCKS) + 0.5) * 64 - HALF;
    const z = (Math.floor(q / BLOCKS) + 0.5) * 64 - HALF;
    return ZONES.map((_z, k) => k).filter((k) => len(x - ZONES[k].x, z - ZONES[k].z) < ZONES[k].r + (k < FAR_LANDS ? 196 : 270));
  });
let near: number[][] | undefined;

/** One noise for each use of it, so that each keeps to its own rows. */
const noises = () => ({
  warp: inRows(3), bend: inRows(2), roll: inRows(4), grain: inRows(2), knoll: inRows(2), bam: inRows(3), map: inRows(3), fro: inRows(5, 'ridged'), emb: inRows(4, 'ridged'), sect: inRows(4, 'ridged'),
  peaks: inRows(5, 'ridged'), marsh: inRows(3), sun: inRows(2), dune: inRows(2), sand: inRows(2), rainbow: inRows(4, 'ridged'), town: inRows(3), ghost: inRows(3), black: inRows(4, 'ridged'),
  moor: inRows(4, 'ridged'), jade: inRows(3), crag: inRows(4, 'ridged'), peach: inRows(3), wall: inRows(4, 'ridged'), teeth: inRows(3, 'ridged'), ledge: inRows(2), coastline: inRows(3), reef: inRows(3, 'ridged'),
});
type Noises = ReturnType<typeof noises>;
const GORGE = WATERS.find((q) => q.id === 'gorge')!;
/** Islands in the Dragon King's Sea: where, how broad, how high above the sea floor they stand. */
export const ISLETS: [number, number, number, number][] = [[1892, -206, 46, 54], [1968, 178, 40, 50], [2318, -270, 54, 72], [2404, 118, 42, 58], [1812, 92, 22, 44], [2080, -330, 26, 47], [2222, 268, 30, 49], [2052, 46, 16, 41]];
/** Where the drowned palace stands on the sea floor. */
export const SUNKEN = { x: 2196, z: -70, r: 78, h: -3 };
/** Its gate looks west. */
export const COURT_TURN = -Math.PI / 2;
/** A place in the court, given across and in front of its middle, as a place in the world. */
export const courtAt = (x: number, z: number): [number, number] => [SUNKEN.x + x * Math.cos(COURT_TURN) + z * Math.sin(COURT_TURN), SUNKEN.z - x * Math.sin(COURT_TURN) + z * Math.cos(COURT_TURN)];
/** What is built over there: middle, half width and half depth. Neither weed nor coral grows on it. */
export const COURT_KEEP: [number, number, number, number][] = [[0, -24.5, 29.6, 20], [0, 16, 14.6, 22], [-33, 10, 8.4, 15], [33, 10, 8.4, 15], [-42, -30, 9.2, 9.2], [42, -30, 9.2, 9.2], [0, 46, 13, 5], [0, 64, 7.5, 18]];

/** The bare shape of the land, before columns, roads and rivers. */
function raise(j0: number, j1: number, ranges: Float32Array): Raw {
  const rows = j1 - j0;
  const line = new Float32Array(COAST * ((rows >> 2) + 1));
  const out: Raw = { j0, j1, h: new Float32Array(rows * N), zone: new Uint8Array(rows * N), zoneW: new Uint8Array(rows * N), biome: new Uint8Array(rows * N), coast: line };
  const { h } = out;
  const n = noises();
  const range = rangesAt(ranges);
  near ??= reach();
  const c0 = j0 >> 2;
  for (let j = 0; j <= rows >> 2; j++) coastRow(c0 + j, line, j * COAST);
  const w = new Float32Array(ZONES.length);
  for (let j = j0; j < j1; j++) {
    const z = j * CELL - HALF;
    const cj = ((j >> 2) - c0) * COAST;
    const cv = (j & 3) / 4;
    for (let i = 0; i < N; i++) {
      const x = i * CELL - HALF;
      const k = (j - j0) * N + i;
      const a = cj + (i >> 2);
      const cu = (i & 3) / 4;
      const far = (line[a] * (1 - cu) + line[a + 1] * cu) * (1 - cv) + (line[a + COAST] * (1 - cu) + line[a + COAST + 1] * cu) * cv;
      const R = range(x, z);
      // Open sky needs no shaping.
      if (far > 105 && R < 0.5) {
        h[k] = -70;
        continue;
      }
      const from = len(x, z);
      const warp = n.warp(x * 0.006, z * 0.006) * 110;
      // Lands reach out here and draw back there, or each would be a round spot on the map.
      const bend = n.bend(x * 0.0023 + 9, z * 0.0023);
      let best = 0;
      let bestW = 0;
      w.fill(0);
      const lands = near[(j >> 5) * BLOCKS + (i >> 5)];
      for (const q of lands) {
        const { x: qx, z: qz, r } = ZONES[q];
        const d = len(x - qx, z - qz);
        // The outer lands keep their character right up to the edge of the sky.
        w[q] = q < 5 ? smooth(r + 30, r - 110, d + warp - Math.max(0, bend) * 110) : q < FAR_LANDS ? smooth(r + 62, r - 62, d + warp * 0.8 - Math.max(0, bend) * r * 0.55) : smooth(r + 100, r - 90, d + warp * 1.15 - bend * r * 0.6 - smooth(-130, -40, far) * 80);
        if (w[q] > bestW) {
          bestW = w[q];
          best = q + 1;
        }
      }
      const [bam, map, kar, fro, emb] = w;
      const roll = n.roll(x * 0.0042 + 3, z * 0.0042);
      // The land heaves more the further it lies from the heart of the world.
      let y = 50 + roll * (24 + 20 * smooth(1050, 1500, from)) + n.grain(x * 0.021, z * 0.021) * 3;
      // Knolls for the roads to wind between.
      y += smooth(0.02, 0.52, n.knoll(x * 0.0108 + 11, z * 0.0108 + 5)) * 9 * (1 - Math.max(bam, map, fro, emb, kar * 0.4));
      // The whole north stands on a shelf, up under the Roof of the World.
      if (z < -1440) y += 152 * smooth(-1450, -1850, z + warp * 0.4) * smooth(940, 520, Math.abs(x - 20) + warp * 0.5) * smooth(-2660, -2360, z);
      if (R > 0.5) y += R + crags(n, x, z, R, roll);
      if (bam > 0) y += bam * (8 + n.bam(x * 0.012, z * 0.012) * 16);
      if (map > 0) y += map * (14 + Math.abs(n.map(x * 0.008, z * 0.008)) * 62);
      if (fro > 0.001) {
        // Turned and bent, or the crests would run along the grid.
        const [u, v] = [x * 0.8 - z * 0.6 + warp * 0.55, x * 0.6 + z * 0.8 - roll * 46];
        y += fro * (24 + Math.pow(n.fro(u * 0.0048, v * 0.0048), 1.5) * 150);
      }
      if (emb > 0.001) y += emb * (n.emb(x * 0.007 + 9, z * 0.007) * 62 - 10);
      y += kar * 4;
      for (const q of lands) if (q > 4 && w[q] > 0.001) y = outer(n, q, w[q], x, z, y, warp);
      // The sect mountain.
      if (from < 900) {
        const sd = len(x - SECT.x, (z - SECT.z + 40) * 0.9);
        if (sd < 700) y += Math.exp(-((sd / 150) ** 2)) * (66 + n.sect(x * 0.012, z * 0.012) * 55 * smooth(50, 140, sd));
      }
      // Fire mountains with a crater each.
      for (const m of [VOLCANO, NINEFIRES]) {
        const [mx, mz] = [x - m.x, z - m.z];
        if (Math.abs(mx) > m.r + 12 || Math.abs(mz) > m.r + 12) continue;
        // Gullies run down from the rim, and the rim itself is chipped.
        const vd = len(mx, mz) + noise2(x * 0.03, z * 0.03) * 8;
        if (vd >= m.r) continue;
        const c = 1 - vd / m.r;
        const gully = m === NINEFIRES ? n.teeth(Math.atan2(mz, mx) * 3.2, vd * 0.006) * 26 * smooth(0, 0.3, c) * smooth(m.pit, m.pit + 60, vd) : 0;
        y += m.h * Math.pow(c, 1.5) - Math.max(0, m.pit - vd) * m.deep - gully;
      }
      h[k] = y;
      out.zone[k] = best;
      out.zoneW[k] = bestW * 255;
      out.biome[k] = bestW > 0.42 ? best : 0;
    }
  }
  return out;
}

/** What the ranges' own grid is too coarse to hold: ribs and teeth of rock, and ledges where harder beds stand out. */
function crags(n: Noises, x: number, z: number, R: number, roll: number) {
  const k = smooth(14, 170, R);
  if (k < 0.01) return 0;
  const teeth = n.teeth(x * 0.0165 + roll * 1.4, z * 0.0165 - roll);
  let y = (teeth - 0.42) * 44 * k * (0.55 + 0.45 * smooth(120, 420, R));
  const bed = n.ledge(x * 0.0062, z * 0.0062);
  // Only here and there: evenly stepped slopes look cut by hand.
  const s = (R + y + bed * 60) / 27;
  const f = s - Math.floor(s);
  y += (smooth(0.2, 0.8, f) - f) * 27 * 0.4 * k * smooth(0.12, 0.5, bed);
  return y;
}

/** The shape of the outer lands: what each makes of the rolling plain, by how far inside it the spot lies. */
function outer(n: Noises, k: number, w: number, x: number, z: number, y: number, warp: number) {
  const q = ZONES[k];
  const dx = x - q.x;
  const dz = z - q.z;
  const d = len(dx, dz);
  const t = smooth(0.08, 0.72, w);
  // Turned and bent, or the crests would run along the grid.
  const u = x * 0.8 - z * 0.6 + warp * 0.4;
  const v = x * 0.6 + z * 0.8 - warp * 0.4;
  switch (q.id) {
    case 'heaven':
      // A crown of peaks round the foot of the pillar.
      return y + w * (26 + Math.pow(n.peaks(u * 0.0052 + 4, v * 0.0052), 1.6) * 200 * smooth(50, 140, d));
    case 'marsh':
      // Hummocks and black pools, never more than a man's height apart.
      return lerp(y, 40.3 + n.marsh(x * 0.019, z * 0.019) * 6.4, t);
    case 'sun': {
      // A bowl round the hot lake, open to the sunrise, with an islet for the tree.
      const rim = smooth(98, 225, d) * 32 * (1 - 0.82 * smooth(-30, 150, dx) * smooth(170, 60, Math.abs(dz)));
      const bed = lerp(38, 45.6, smooth(74, 100, d)) + smooth(48, 30, d) * 8.6;
      return lerp(y, bed + rim + n.sun(x * 0.02, z * 0.02) * 3 * smooth(92, 130, d), t);
    }
    case 'sand': {
      // Dunes with a long windward back and a sharp fall; painted ridges where the hills end.
      const run = (dx * 0.78 + dz * 0.62) * 0.0135 + n.dune(x * 0.0045, z * 0.0045) * 1.7;
      const s = run - Math.floor(run);
      const crest = s < 0.7 ? smooth(0, 0.7, s) : 1 - smooth(0.7, 1, s);
      const dune = 53 + crest * (9 + noise2(x * 0.011 - z * 0.013, z * 0.009 + 7) * 6) + n.sand(x * 0.03, z * 0.03) * 1.2;
      const ridge = smooth(-40, -150, dx * 0.62 + dz * 0.78 + noise2(x * 0.01, z * 0.01) * 40);
      return lerp(y, dune, t) + w * ridge * Math.pow(n.rainbow(u * 0.0085 + 2, v * 0.0085), 1.3) * 92;
    }
    case 'harbour':
      return lerp(y, 48.5 + n.town(x * 0.007, z * 0.007) * 15, t * 0.85);
    case 'ghost': {
      // A sunken field ringed by black hills.
      const ring = smooth(118, 178, d) * smooth(256, 196, d);
      return lerp(y, 40.8 + n.ghost(x * 0.017, z * 0.017) * 4.6, t) + ring * (14 + n.black(u * 0.0135, v * 0.0135) * 52);
    }
    case 'blade':
      return y + w * (30 + n.moor(u * 0.006 + 2, v * 0.006) * 30);
    case 'jade': {
      // One long mountainside. Where the pools go it is an even ramp, so each basin sits true.
      const [p, s] = onSlope(x, z);
      const side = 56 + 104 * smooth(120, -115, p) + smooth(-70, -170, p) * n.crag(u * 0.011, v * 0.011) * 66 + n.jade(x * 0.02, z * 0.02) * 9;
      const wide = poolsWide(p);
      const fan = smooth(wide + 24, wide, Math.abs(s)) * smooth(-SLOPE.half - 34, -SLOPE.half - 12, p) * smooth(SLOPE.half + 40, SLOPE.half + 4, p + s * s * 0.012);
      return lerp(y, lerp(side, bench(p, s), fan), t);
    }
    case 'peach': {
      // A level floor inside a wall of peaks.
      const ring = smooth(104, 160, d) * smooth(262, 196, d);
      return lerp(y, 51 + n.peach(x * 0.012, z * 0.012) * 7, t) + ring * (62 + n.wall(u * 0.0088, v * 0.0088) * 118);
    }
    case 'roof': {
      // A white plain near the sky, with old moraines round a frozen tarn.
      const ring = smooth(140, 230, d) * smooth(460, 300, d);
      return lerp(y, 217.4 + n.jade(x * 0.009, z * 0.009) * 9 + ring * Math.pow(n.peaks(u * 0.0062 + 8, v * 0.0062), 1.5) * 74, t);
    }
    case 'abyss': {
      // Burnt plates of rock with cracks between, sinking to the cauldron.
      const low = smooth(230, 90, len(x - LAVAS[1].x, z - LAVAS[1].z) + warp * 0.3);
      return lerp(y, lerp(58 + n.emb(x * 0.0082 + 3, z * 0.0082) * 34, 48.4, low), t);
    }
    case 'sea': {
      // Beaches, a shelf, then the deep. Reefs and islets break it; the palace lies on level sand.
      const e = d + n.coastline(x * 0.0052 + 20, z * 0.0052) * 118;
      let bed = e < 430 ? lerp(-7, 7, smooth(70, 430, e)) : lerp(7, 43.5, Math.pow(clamp((e - 430) / 170), 0.8));
      bed += Math.pow(n.reef(u * 0.011, v * 0.011), 2.2) * 21 * smooth(500, 400, e) + n.sand(x * 0.03, z * 0.03) * 1.4 * smooth(560, 500, e);
      bed = lerp(bed, SUNKEN.h, smooth(SUNKEN.r + 60, SUNKEN.r, len(x - SUNKEN.x, z - SUNKEN.z)));
      for (const [ix, iz, r, top] of ISLETS) {
        const id = len(x - ix, z - iz);
        if (id > r * 2.4) continue;
        const edge = id / r + n.coastline(x * 0.03, z * 0.03) * 0.42;
        bed = Math.max(bed, lerp(-8, top, smooth(2.2, 0.72, edge)) + smooth(0.8, 0.1, edge) * n.jade(x * 0.045, z * 0.045) * 9);
      }
      return lerp(y, bed, t);
    }
    case 'azure':
      return lerp(y, 65 + n.jade(x * 0.0105, z * 0.0105) * 17, t);
    case 'elder': {
      // Old ground, all roots and hollows.
      const hump = Math.pow(n.moor(u * 0.012, v * 0.012), 1.4) * 17;
      return lerp(y, 55.5 + n.jade(x * 0.013, z * 0.013) * 12 + hump, t);
    }
    case 'gorge': {
      // The high moor breaks off in one great cliff. Below it the river has cut a canyon that opens on still water.
      const dr = along(GORGE.line!, x, z)[0] + n.jade(x * 0.021, z * 0.021) * 26;
      const open = smooth(-1800, -1930, x);
      const wall = (12 + 40 * open) * smooth(26, 58, dr) + 16 * open * smooth(74, 120, dr);
      const floor = 60 + wall + n.ghost(x * 0.014, z * 0.014) * 7 * smooth(20, 60, dr);
      const lip = x - CLIFF.x + n.crag(x * 0.012, z * 0.012) * 44 * smooth(16, 70, Math.abs(z - CLIFF.z)) + n.bam(x * 0.0036 + 5, z * 0.0036) * 190 * smooth(46, 190, Math.abs(z - CLIFF.z)) - 12;
      const high = CLIFF.top + 1 + n.town(x * 0.011, z * 0.011) * 9 * smooth(10, 50, Math.abs(z - CLIFF.z));
      return Math.max(lerp(y, lerp(floor, high, smooth(13, -3, lip)), t), 0);
    }
    case 'aurora': {
      // A frozen sea among white hills.
      const e = d + n.coastline(x * 0.0072, z * 0.0072) * 104;
      return lerp(y, lerp(44, 59 + Math.pow(n.peaks(u * 0.0058, v * 0.0058 + 5), 1.4) * 66 * smooth(190, 372, e), smooth(116, 270, e)), t);
    }
  }
  return y;
}

// Colour, soil and light --------------------------------------------------------------------------------------------

/** Rows of height a strip needs from its neighbours. */
const SIDE = 8;
let creased: { of: Float32Array; map: Float32Array } | undefined;
/** Where the great valleys fold, 0 to 1: how far a spot lies below the ranges round it. Kept as coarsely as the ranges are. */
function creases(r: Float32Array) {
  if (creased?.of === r) return creased.map;
  const n = Math.sqrt(r.length);
  const R = 5;
  const [tmp, map] = [new Float32Array(n * n), new Float32Array(n * n)];
  for (const [src, dst, step, row] of [[r, tmp, 1, n], [tmp, map, n, 1]] as [Float32Array, Float32Array, number, number][])
    for (let a = 0; a < n; a++) {
      let s = src[a * row] * R;
      for (let b = 0; b <= R; b++) s += src[a * row + b * step];
      for (let b = 0; b < n; b++) {
        dst[a * row + b * step] = s / (2 * R + 1);
        s += src[a * row + Math.min(n - 1, b + R + 1) * step] - src[a * row + Math.max(0, b - R) * step];
      }
    }
  for (let k = 0; k < n * n; k++) map[k] = clamp((map[k] - r[k]) / 26);
  creased = { of: r, map };
  return map;
}

/** Colour of a rice field and how strongly it shows, or null outside the terraces. */
function field(x: number, z: number, y: number, n2: number): [RGB, number] | null {
  for (const f of PADDIES) {
    const dx = x - f.x;
    const dz = z - f.z;
    if (dx * dx + dz * dz > f.r * f.r) continue;
    const s = y / f.step;
    const step = Math.floor(s + 0.02);
    const lip = smooth(0.06, 0.2, s + 0.02 - step);
    // Each strip is split between neighbours by low walls running down the hill.
    const strip = hash2(step * 7 + 3, Math.floor((dx * 0.75 + dz * 0.66 + step * 11 + noise2(x * 0.03, z * 0.03) * 9) / 27) + 50);
    return [lip > 0.5 ? [104, 122, 58] : FIELDS[Math.floor(strip * 5)], smooth(f.r, f.r - 30, len(dx, dz) + n2 * 6) * 0.85];
  }
  return null;
}

function paint(b: Bare, ranges: Float32Array): Painted {
  const { j0, j1, h, zone: zones, zoneW, biome, way, wide: wides, pool, heat, grounds } = b;
  const [c0, c1] = b.cols ?? [0, N];
  const rows = j1 - j0;
  const color = new Uint8Array(rows * N * 4);
  const data = new Uint8Array(rows * N * 4);
  const soilA = new Uint8Array((rows / 2) * SOIL_N * 4);
  const soilB = new Uint8Array((rows / 2) * SOIL_N * 4);
  new Uint32Array(color.buffer).fill(0x007c8b8d);
  new Uint32Array(data.buffer).fill(0xff008080);
  const n = { tone: inRows(3), fine: inRows(1), crack: inRows(3), coral: inRows(2), sheen: inRows(2) };
  const folds = creases(ranges);
  const F = Math.sqrt(folds.length);
  // Blurred heights give cheap valley shading.
  const R = 7;
  const tall = rows + SIDE * 2;
  const tmp = new Float32Array(tall * N);
  const blur = new Float32Array(rows * N);
  for (let j = 0; j < tall; j++) {
    const o = j * N;
    let s = 0;
    for (let i = -R; i <= R; i++) s += h[o + clamp(i, 0, N - 1)];
    for (let i = 0; i < N; i++) {
      tmp[o + i] = s / (2 * R + 1);
      s += h[o + Math.min(N - 1, i + R + 1)] - h[o + Math.max(0, i - R)];
    }
  }
  const sum = new Float64Array(N);
  for (let j = SIDE - R; j <= SIDE + R; j++) for (let i = 0; i < N; i++) sum[i] += tmp[j * N + i];
  for (let j = 0; j < rows; j++) {
    const [add, off] = [Math.min(tall - 1, j + SIDE + R + 1) * N, (j + SIDE - R) * N];
    for (let i = 0; i < N; i++) {
      blur[j * N + i] = sum[i] / (2 * R + 1);
      sum[i] += tmp[add + i] - tmp[off + i];
    }
  }
  const soil = new Float32Array(8);
  /** Covers what lies here with `t` parts of one kind. */
  let noted = false;
  const lay = (kind: number, t: number) => {
    if (t <= 0 || !noted) return;
    for (let q = 0; q < 7; q++) soil[q] *= 1 - t;
    if (kind >= 0) soil[kind] += t;
  };
  const rgb: RGB = [0, 0, 0];
  const mix = (c: RGB, t: number) => {
    if (t <= 0) return;
    rgb[0] += (c[0] - rgb[0]) * t;
    rgb[1] += (c[1] - rgb[1]) * t;
    rgb[2] += (c[2] - rgb[2]) * t;
  };
  for (let j = 0; j < rows; j++) {
    const z = (j0 + j) * CELL - HALF;
    const fz = clamp((z + HALF) / (SIZE / F) - 0.5, 0, F - 1.001);
    const fj = (fz | 0) * F;
    for (let i = c0; i < c1; i++) {
      const k = j * N + i;
      const o = k * 4;
      const hk = k + SIDE * N;
      const y = h[hk];
      if (y < -60) continue;
      const x = i * CELL - HALF;
      let nx = (h[hk - (i ? 1 : 0)] - h[hk + (i < N - 1 ? 1 : 0)]) / (2 * CELL);
      let nz = (h[hk - N] - h[hk + N]) / (2 * CELL);
      const l3 = Math.sqrt(nx * nx + 1 + nz * nz);
      nx /= l3;
      nz /= l3;
      const ny = 1 / l3;
      const b = biome[k];
      const n1 = n.tone(x * 0.03, z * 0.03);
      const n2 = n.fine(x * 0.19, z * 0.19) * 2;
      // Regions bleed into one another across a ragged border.
      const zn = zones[k];
      const zt = smooth(0.24, 0.62, zoneW[k] / 255 + n2 * 0.07 + n1 * 0.12);
      const gm = clamp(0.5 + n1 * 1.5 + n2 * 0.16);
      rgb[0] = GRASS[0][0];
      rgb[1] = GRASS[0][1];
      rgb[2] = GRASS[0][2];
      mix(GRASS2[0], gm);
      if (zt > 0) for (let q = 0; q < 3; q++) rgb[q] = lerp(rgb[q], lerp(GRASS[zn][q], GRASS2[zn][q], gm), zt);
      // The folds of the great valleys lie in shade, and hold the deepest green.
      const fx = clamp((x + HALF) / (SIZE / F) - 0.5, 0, F - 1.001);
      const fi = fj + (fx | 0);
      const [fu, fv] = [fx % 1, fz % 1];
      const fold = (folds[fi] * (1 - fu) + folds[fi + 1] * fu) * (1 - fv) + (folds[fi + F] * (1 - fu) + folds[fi + F + 1] * fu) * fv;
      // Up on the heights turf gives way to pine, and far off the crests stand blue, as a painter lays them in.
      const scroll = lerp(SCROLL[0], SCROLL[zn], zt);
      const up = y + n1 * 44;
      mix(PINE, scroll * clamp(smooth(82, 190, up) * 0.62 + fold * 0.3 * smooth(60, 90, y)));
      mix(AZURE, scroll * smooth(210, 430, up) * 0.55);
      // Litter and stones lie in drifts, thick here and thin there.
      noted = !(i & 1) && !(j & 1);
      if (noted) {
        const drift = clamp(0.62 + n1 * 1.7 + n2 * 0.3, 0.2, 1.25);
        const mine = SOIL[zn];
        for (let q = 0; q < 8; q++) soil[q] = lerp(SOIL[0][q], mine[q], zt) * (q === 7 || mine[q] === 1 ? 1 : drift);
      }
      let bare = 0;
      if (zn === JADE && zt > 0) {
        // Lime has run down over everything round the pools.
        const [p, s] = onSlope(x, z);
        bare = smooth(poolsWide(p) + 9, poolsWide(p) - 5, Math.abs(s) + n1 * 26) * smooth(-SLOPE.half - 14, -SLOPE.half + 4, p + n1 * 20) * smooth(SLOPE.half + 18, SLOPE.half - 8, p + s * s * 0.014 + n1 * 30);
        mix(TUFA, bare * 0.92);
        lay(6, bare * 0.45);
      } else if (zn === GHOST) mix([112, 30, 38], smooth(0.02, 0.4, n1 + n2 * 0.12) * zt * 0.4);
      else if (zn === SUN) mix([226, 150, 62], smooth(150, 84, len(x - ZONES[7].x, z - ZONES[7].z)) * 0.4);
      // Blue glacier ice shows where the wind has swept the snow away.
      else if (zn === AURORA) mix([124, 186, 214], zt * smooth(0.12, 0.42, n.sheen(x * 0.012, z * 0.02)) * smooth(66, 50, y) * 0.75);
      const plot = field(x, z, y, n2);
      if (plot) mix(plot[0], plot[1]);
      // Snow settles on every high shelf, not just the frozen lands.
      const line = lerp(SNOWLINE[0], SNOWLINE[zn], zt > 0.5 ? 1 : 0);
      const snow = smooth(line, line + (line > 200 ? 95 : 45), y + n1 * 60 + (ny - 0.7) * (line > 200 ? 40 : 60));
      mix(GRASS[FROST], snow);
      lay(3, snow);
      // On the great ranges forest clings to slopes that would be bare stone lower down.
      const lofty = scroll * smooth(66, 125, y);
      const steep = smooth(0.8 - 0.21 * lofty, 0.64 - 0.25 * lofty, ny + n2 * 0.05);
      if (b === SAND) {
        // Rock laid down in coloured sheets, tilted and worn through.
        const s = (y + x * 0.09 + n1 * 5) / 5.2;
        const band = BANDS[((Math.floor(s) % 8) + 8) % 8];
        mix(band, Math.max(steep, smooth(70, 80, y)) * (0.75 + 0.25 * smooth(0.1, 0.3, s - Math.floor(s))));
      } else {
        // Washed over as on a blue-green scroll: malachite below, azurite above, the sheerest faces left nearly bare.
        mix(ROCK[b], steep * (1 - bare));
        const wash = smooth(100, 360, up);
        mix([lerp(100, 84, wash), lerp(131, 122, wash), lerp(108, 141, wash)], steep * scroll * smooth(58, 120, y) * 0.66);
        mix([198, 206, 196], smooth(0.44, 0.27, ny) * scroll * smooth(0.05, 0.45, n1 + n2 * 0.2) * 0.26);
      }
      const pw = pool[k] ? WATERS[pool[k] - 1] : null;
      const shore = pw ? smooth(pw.level + 2.6, pw.level + 0.5, y + n2 * 0.5) : 0;
      if (pw) {
        mix(BANK[pw.id] ?? BANK.canal, shore);
        lay(SHORE[pw.id] ?? 6, shore);
        if (pw.id === 'sea' && y < pw.level) {
          // Pale sand, meadows of weed, and reefs in every colour.
          const deep = smooth(pw.level - 1, pw.level - 7, y);
          mix(REEF[1], deep * smooth(0.02, 0.42, n1 + n2 * 0.1) * 0.8);
          const coral = n.coral(x * 0.06, z * 0.06) + (1 - ny) * 1.1;
          mix(REEF[2], deep * smooth(0.22, 0.5, coral) * 0.75);
          mix(REEF[3], deep * smooth(0.22, 0.5, n.coral(x * 0.06 + 40, z * 0.06 + 9) + (1 - ny) * 0.8) * 0.7);
        }
      }
      const wide = wides[k] / 63.75;
      const road = way[k] / 4;
      const vd = Math.min(len(x - VILLAGE.x, z - VILLAGE.z) - 20, len(x - TOWN.x, z - TOWN.z) - 52) + n1 * 14;
      mix(PATH, smooth(8, -8, vd) * 0.66 * (1 - steep) * (1 - shore * 0.6));
      lay(1, smooth(8, -8, vd) * 0.8 * (1 - shore));
      // Round the halls of the sect the turf is worn through.
      let yard: [number, number] | null = null;
      for (const [gx, gz] of grounds) if (len(x - gx, z - gz) < 72) yard = yards(x - gx, z - gz, n1 + n2 * 0.6);
      if (yard) {
        mix(EARTH, yard[0] * yard[1]);
        lay(1, yard[0] * yard[1]);
      }
      // Nothing grows under houses, in the lanes of the towns or between the stones of the quays.
      if (vd < 78) {
        const out = smooth(-1.7, 0.5, builtOver(x, z) + n2 * 0.5);
        mix(EARTH, out * 0.8);
        lay(1, out);
      }
      // A road is never narrower than the grid can show; near by, the ground's own shader draws its true edge.
      const path = wide && road < 12 ? smooth(Math.max(wide, 1.5) + 1.6, Math.max(wide, 1.5) - 0.4, road + n2 * 0.5) : 0;
      if (path > 0) {
        const [p, q] = [TREAD[0], TREAD[zn]];
        mix([lerp(p[0], q[0], zt), lerp(p[1], q[1], zt), lerp(p[2], q[2], zt)], path * 0.94);
      }
      if (b === BLADE) {
        const k2 = smooth(82, 60, len(x - FLATS[5].x, z - FLATS[5].z));
        mix([112, 116, 120], k2 * 0.7);
        lay(6, k2 * 0.7);
      }
      let lava = 0;
      if (b === EMBER || b === ABYSS) {
        const crack = 1 - Math.abs(n.crack(x * 0.028 + 60, z * 0.028)) * (b === ABYSS ? 11 : 13);
        lava = clamp(crack) * (b === ABYSS ? smooth(84, 58, y) : smooth(74, 52, y)) * (1 - path) * smooth(0.6, 0.85, ny);
      }
      const hot = heat[k] / 255;
      if (hot > 0) {
        // Crust and cinders beside the lava, veined where the heat comes through.
        mix(ROCK[ABYSS], hot * 0.85);
        lay(4, hot);
        lava = Math.max(lava, smooth(0.45, 0.95, hot + n2 * 0.16) * clamp(1.15 - Math.abs(n.crack(x * 0.07 + 9, z * 0.07)) * 9));
      }
      // What lies under water is darker for being wet; the lake's own shader does its share.
      const wet = pw && pw.id !== 'lake' && pw.id !== 'sea' ? 1 - 0.4 * smooth(pw.level + 0.7, pw.level - 0.2, y) : 1;
      const v = (1 + (hash2(i, j0 + j) - 0.5) * 0.05) * wet * (1 - fold * 0.2 * scroll);
      color[o] = clamp(rgb[0] * v, 0, 255);
      color[o + 1] = clamp(rgb[1] * v, 0, 255);
      color[o + 2] = clamp(rgb[2] * v, 0, 255);
      color[o + 3] = lava * 255;
      if (noted) {
        const s = ((j >> 1) * SOIL_N + (i >> 1)) * 4;
        for (let q = 0; q < 4; q++) {
          soilA[s + q] = clamp(soil[q]) * 255;
          soilB[s + q] = clamp(soil[q + 4]) * 255;
        }
      }
      data[o] = (nx * 0.5 + 0.5) * 255;
      data[o + 1] = (nz * 0.5 + 0.5) * 255;
      let grass = smooth(0.76, 0.86, ny) * (1 - smooth(8, -8, vd)) * (wide ? smooth(wide - 0.1, wide + 1.3, road) : 1) * (1 - shore) * (1 - snow) * LUSH[b] * (1 - bare) * (plot ? 0.35 : 1) * (1 - hot);
      if (yard) grass *= 1 - yard[0];
      // The map has two metres to a square: what is to be bare within a house must be bare for a step outside it.
      if (vd < 78) grass *= 1 - smooth(-2.1, -0.5, under(x, z) + n2 * 0.3);
      if (y < (pw ? pw.level : LAKE.level) + 0.8) grass = 0;
      data[o + 2] = clamp(grass) * 255;
      data[o + 3] = clamp((1 - (blur[k] - y) * 0.032) * (1 - fold * 0.3), 0.36, 1) * 255;
    }
  }
  return { j0, j1, color, data, soilA, soilB };
}

/** How bare the ground is at a spot of the sect, and how much earth shows there. */
function yards(x: number, z: number, n: number): [number, number] {
  let [bare, earth] = [0, 0];
  for (const id in YARDS) {
    const [px, pz, r] = PLOTS[id];
    const [hw, hd, to, k] = YARDS[id];
    const [c, s] = [Math.cos(r), Math.sin(r)];
    const [dx, dz] = [x - px, z - pz];
    const out = Math.max(Math.abs(dx * c - dz * s) - hw, Math.abs(dx * s + dz * c - to) - hd);
    const b = smooth(2.2, -1.4, out + n * 4);
    if (b > bare) [bare, earth] = [b, k];
  }
  return [bare, earth];
}

/** Cells along one side of a tile of road notes. */
const TILE = 64;
const TILES = N / TILE;

/** The whole continent as one height grid. The CPU and the terrain shader read the same numbers. */
export class Heightfield {
  h = new Float32Array(N * N);
  /** Ground colour (sRGB) and the glow of lava in alpha. Let go once the graphics card has it. */
  color = new Uint8Array(0);
  /** normal.x, normal.z, grass density, ambient occlusion. */
  data = new Uint8Array(0);
  /** How much of each kind of soil lies here, in the order of Look.soil. Whatever is left over is turf. */
  soilA = new Uint8Array(0);
  soilB = new Uint8Array(0);
  biome = new Uint8Array(N * N);
  /** The stone columns, for the sculpted rock that clothes them. */
  pillars: Pillar[] = [];
  /** Rivers of lava as they lie on the land: points [x, y, z] of their surface, and half their width. */
  flows: { w: number; line: [number, number, number][] }[] = [];
  /** Which of WATERS lies over a spot, plus one. */
  private pool = new Uint8Array(N * N);
  /** How near lava is: 255 on it, fading a few metres off. */
  private heat = new Uint8Array(N * N);
  /** Distance to the middle of the nearest road in quarter metres. */
  private way = new Uint8Array(N * N).fill(255);
  /** For the ground to draw its roads by: which way the middle of the nearest one lies (x and z), how far off it is, and half its width. */
  path = new Uint8Array(N * N * 4);
  /** Every road as it lies on the land, with points [x, y, z] a few metres apart. `wet` marks the pieces between them that go on planks. */
  lanes: { road: Road; line: [number, number, number][]; wet: boolean[] }[] = [];
  // Needed only while the land is being made.
  private zone = new Uint8Array(N * N);
  private zoneW = new Uint8Array(N * N);
  /**
   * Notes for the roads, kept in tiles and only where there are any. Four numbers to a cell: metres to the middle of the nearest road, metres
   * outside its verge, and a height weighed from every stretch near by with the sum of the weights.
   */
  private notes: (Float32Array | undefined)[] = new Array(TILES * TILES);
  /** What the painter wants to know of the mountains, and the land as it was under every sect that has settled since. */
  private ranges: Float32Array = new Float32Array(0);
  private laid = new Map<string, { h: Float32Array; path: Uint8Array; way: Uint8Array }>();
  private edge = new Float32Array(COAST * COAST);

  /** Without a `plan` the land has the roads it should; art/roads.mjs asks for bare land to lay them on. */
  constructor(private plan: Road[] = ROADS, private rests = plan === ROADS ? RESTS : [], private walks = plan === ROADS ? Object.values(WALKS).map((q): Road => ({ a: '', b: '', w: 1.15, steep: 0.2, pts: q.map(([x, z]) => [SECT.x + x, SECT.z + z]) })) : []) {}

  /** `ranges` are the carved mountains. Without `paint` only the shape is made, for tools that need no colours. */
  async generate(progress: (p: number) => void, ranges: Float32Array, crew: Crew = alone, paint = true) {
    const share = async (jobs: (() => Job)[], done: (r: Raw | Painted, share: number) => void) => {
      try {
        await crew.run(ranges, jobs, done);
      } catch (e) {
        if (crew === alone) throw e;
        // Help that fails is no reason for the world not to be made.
        console.warn('The land is made by one hand:', e);
        crew = alone;
        await alone.run(ranges, jobs, done);
      }
    };
    await share(strips.map((s) => () => ({ raise: s })), (r, k) => {
      if (!('h' in r)) return;
      const o = r.j0 * N;
      this.h.set(r.h, o);
      this.zone.set(r.zone, o);
      this.zoneW.set(r.zoneW, o);
      this.biome.set(r.biome, o);
      this.edge.set(r.coast, (r.j0 >> 2) * COAST);
      progress(k * 0.45);
    });
    this.columns();
    this.fields();
    this.settle();
    await pause();
    this.roads();
    this.grade();
    this.cut();
    this.lava();
    this.shore();
    this.pads();
    this.relay();
    this.fill();
    progress(0.6);
    await pause();
    if (paint) {
      this.color = new Uint8Array(N * N * 4);
      this.data = new Uint8Array(N * N * 4);
      this.soilA = new Uint8Array(SOIL_N * SOIL_N * 4);
      this.soilB = new Uint8Array(SOIL_N * SOIL_N * 4);
      await share(strips.map(([j0, j1]) => () => ({ paint: this.strip(j0, j1) })), (r, k) => {
        if (!('color' in r)) return;
        this.color.set(r.color, r.j0 * N * 4);
        this.data.set(r.data, r.j0 * N * 4);
        this.soilA.set(r.soilA, (r.j0 / 2) * SOIL_N * 4);
        this.soilB.set(r.soilB, (r.j0 / 2) * SOIL_N * 4);
        progress(0.6 + k * 0.4);
      });
    }
    this.ranges = ranges;
    this.notes = [];
    this.edge = new Float32Array(0);
    progress(1);
  }
  /** Everything the painter needs to know about rows j0 up to j1. */
  private strip(j0: number, j1: number): Bare {
    const rows = j1 - j0;
    const h = new Float32Array((rows + SIDE * 2) * N);
    for (let j = 0; j < rows + SIDE * 2; j++) {
      const from = clamp(j0 - SIDE + j, 0, N - 1) * N;
      h.set(this.h.subarray(from, from + N), j * N);
    }
    const wide = new Uint8Array(rows * N);
    for (let k = 0, o = j0 * N * 4 + 3; k < wide.length; k++, o += 4) wide[k] = this.path[o];
    const cut = (a: Uint8Array) => a.slice(j0 * N, j1 * N);
    return { j0, j1, h, wide, zone: cut(this.zone), zoneW: cut(this.zoneW), biome: cut(this.biome), way: cut(this.way), pool: cut(this.pool), heat: cut(this.heat), grounds: [[SECT.x, SECT.z], ...[...this.laid.keys()].map((k): [number, number] => [Number(k.split(' ')[0]), Number(k.split(' ')[1])])] };
  }

  /**
   * Levels the ground for a sect, with its walks and its trodden yards, or gives it back to the wild as it was. What has to go to the
   * graphics card comes back. No two sects stand nearer to each other than `RIMLAND` allows, so no two pieces overlap.
   */
  lay(g: Ground, on = true): Patch | null {
    const id = `${g.x} ${g.z}`;
    const was = this.laid.get(id);
    if (on === !!was) return null;
    const R = SECT.r + RIMLAND;
    // The painter looks a few cells past what it paints, and soil is kept for every second cell.
    const cells = Math.ceil((R + 18) / CELL);
    const [ci, cj] = [Math.round((g.x + HALF) / CELL), Math.round((g.z + HALF) / CELL)];
    const even = (v: number) => clamp(v & ~1, 0, N);
    const [i, j, i1, j1] = [even(ci - cells), even(cj - cells), even(ci + cells + 1), even(cj + cells + 1)];
    const [w, d] = [i1 - i, j1 - j];
    /** Takes a window out of a grid with `n` numbers to a cell, or puts one back. */
    const take = <T extends Float32Array | Uint8Array>(from: T, n = 1, across = N, [a, b, wide, deep]: [number, number, number, number] = [i, j, w, d]) => {
      const out = new (from.constructor as new (l: number) => T)(wide * deep * n);
      for (let q = 0; q < deep; q++) out.set(from.subarray(((b + q) * across + a) * n, ((b + q) * across + a + wide) * n), q * wide * n);
      return out;
    };
    const put = (to: Float32Array | Uint8Array, from: Float32Array | Uint8Array, n = 1) => {
      for (let q = 0; q < d; q++) to.set(from.subarray(q * w * n, (q + 1) * w * n), ((j + q) * N + i) * n);
    };
    if (was) {
      put(this.h, was.h);
      put(this.path, was.path, 4);
      put(this.way, was.way);
      this.laid.delete(id);
    } else {
      this.laid.set(id, { h: take(this.h), path: take(this.path, 4), way: take(this.way) });
      this.round(g.x, g.z, R, (k, x, z) => (this.h[k] = lerp(this.h[k], g.h, smooth(R, SECT.r + 2, len(x - g.x, z - g.z)))));
      this.walk(g);
    }
    const { color, data, soilA, soilB } = paint({ ...this.strip(j, j1), cols: [i, i1] }, this.ranges);
    const mine = take(data, 4, N, [i, 0, w, d]);
    put(this.data, mine, 4);
    const half: [number, number, number, number] = [i / 2, 0, w / 2, d / 2];
    return { i, j, w, d, h: take(this.h), path: take(this.path, 4), color: take(color, 4, N, [i, 0, w, d]), data: mine, soilA: take(soilA, 4, SOIL_N, half), soilB: take(soilB, 4, SOIL_N, half) };
  }
  /** Notes the walks between the halls of a sect, for the ground and the grass to draw them by. */
  private walk(g: Ground) {
    const { path, way } = this;
    const wide = 1.15;
    for (const pts of Object.values(WALKS)) {
      const line = curve(pts.map(([x, z]): Road['pts'][number] => [g.x + x, g.z + z]), 1.5);
      for (let s = 0; s < line.length - 1; s++) {
        const [ax, az] = line[s];
        const [dx, dz] = [line[s + 1][0] - ax, line[s + 1][1] - az];
        const ll = dx * dx + dz * dz || 1;
        this.round(ax + dx / 2, az + dz / 2, 16, (k, x, z) => {
          const t = clamp(((x - ax) * dx + (z - az) * dz) / ll);
          const [ox, oz] = [ax + dx * t - x, az + dz * t - z];
          const d = len(ox, oz);
          const o = k * 4;
          if (d > 16 || d - wide >= way[k] / 4 - path[o + 3] / 63.75) return;
          const far = d > 8 ? 8 / d : 1;
          way[k] = d * 4;
          path[o] = ((ox * far) / 8 + 1) * 127.5 + 0.5;
          path[o + 1] = ((oz * far) / 8 + 1) * 127.5 + 0.5;
          path[o + 2] = Math.min(255, d * 31.875);
          path[o + 3] = wide * 63.75;
        });
      }
    }
  }
  /** Whether a sect has levelled the ground somewhere. */
  isLaid(g: Ground) {
    return this.laid.has(`${g.x} ${g.z}`);
  }

  /** Runs `f` over every cell within `R` metres of a point. */
  private round(px: number, pz: number, R: number, f: (k: number, x: number, z: number) => void) {
    const i0 = Math.max(0, Math.ceil((px - R + HALF) / CELL));
    const i1 = Math.min(N - 1, Math.floor((px + R + HALF) / CELL));
    const j1 = Math.min(N - 1, Math.floor((pz + R + HALF) / CELL));
    for (let j = Math.max(0, Math.ceil((pz - R + HALF) / CELL)); j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * N + i, i * CELL - HALF, j * CELL - HALF);
  }

  /** Sheer stone columns, the signature silhouette of the west and of the far azure south. */
  private columns() {
    const rng = new Rng(4242);
    const spots = this.pillars;
    const roadside = (x: number, z: number, r: number) => LINKS.some((q) => along(q, x, z)[0] < r + 16);
    const tryAdd = (x: number, z: number, r: number, ht: number) => {
      if (len(x - SECT.x, z - SECT.z) < 125 + r || len(x - VILLAGE.x, z - VILLAGE.z) < 125 + r) return;
      if (len(x - LAKE.x, z - LAKE.z) < LAKE.r - 20 && r > 22) return;
      for (const s of spots) if (len(s.x - x, s.z - z) < (s.r + r) * 0.82) return;
      spots.push({ x, z, r, ht });
    };
    const kz = zone('karst');
    for (let i = 0; i < 190; i++) {
      const a = rng.range(0, 6.283);
      const d = Math.sqrt(rng.next()) * (kz.r - 10);
      const [x, z, r, ht] = [kz.x + Math.cos(a) * d, kz.z + Math.sin(a) * d, rng.range(12, 34), 55 + rng.next() ** 1.5 * 175];
      // On the shoulders of the great ranges the mountain itself is column enough.
      if (this.at(x, z) < 116) tryAdd(x, z, r, ht);
    }
    for (const [x, z, r, ht] of [[-60, 560, 24, 78], [250, 500, 28, 96], [-300, 330, 20, 70], [-330, 40, 26, 105], [130, 210, 19, 72], [-520, 640, 26, 74], [-610, 520, 30, 92]]) tryAdd(x, z, r, ht);
    // Black needles in the marsh, and a few to frame the harbour, the moor and the pools.
    for (const [x, z, r, ht] of [[690, -1000, 13, 62], [905, -1010, 16, 84], [930, -830, 12, 58], [700, -800, 11, 46], [842, -1062, 14, 70], [60, 1040, 22, 88], [372, 1150, 24, 104], [340, 1010, 17, 62], [-1010, 610, 20, 70], [-1270, 420, 22, 84], [-1120, 60, 20, 96], [-1140, -290, 24, 118], [-1060, -210, 15, 66]]) tryAdd(x, z, r, ht);
    // The Thousand Mile Mountains: first the wall the monastery hangs on, then a forest of stone in groves, with lanes of green between.
    const az = zone('azure');
    const [brook, mere, gate] = [WATERS.find((q) => q.id === 'azure')!, WATERS.find((q) => q.id === 'cranes')!, [1572, 1196]];
    tryAdd(MESA.x, MESA.z, MESA.r, MESA.ht);
    for (let i = 0; i < 420; i++) {
      const a = rng.range(0, 6.283);
      const d = Math.sqrt(rng.next()) * (az.r + 10);
      const [x, z, r, ht] = [az.x + Math.cos(a) * d, az.z + Math.sin(a) * d, rng.range(10, 27), 78 + rng.next() ** 1.25 * 150];
      if (noise2(x * 0.0125 + 4, z * 0.0125) < -0.12 || this.at(x, z) > 130 || roadside(x, z, r)) continue;
      if (along(brook.line!, x, z)[0] < r + brook.w! + 7 || len(x - mere.x, z - mere.z) < mere.r + r + 8 || len(x - gate[0], z - gate[1]) < r + 42 || len(x - MESA.x + 44, z - MESA.z) < r + 40) continue;
      tryAdd(x, z, r, ht);
    }
    for (const p of spots) {
      this.round(p.x, p.z, p.r * 1.7, (k, x, z) => {
        const d = (len(x - p.x, z - p.z) / p.r) * (1 + noise2(x * 0.07 + p.x, z * 0.07) * 0.24);
        const body = smooth(1.12, 0.68, d);
        const top = 1 - d * d * 0.16 + noise2(x * 0.11, z * 0.11) * 0.05;
        const skirt = smooth(1.7, 0.9, d) * 0.13;
        this.h[k] += p.ht * Math.max(body * top, skirt);
      });
    }
  }

  /** Rice terraces: level strips of water and grain that follow the hill. */
  private fields() {
    for (const f of PADDIES)
      this.round(f.x, f.z, f.r, (k, x, z) => {
        const d = len(x - f.x, z - f.z) + noise2(x * 0.02, z * 0.02) * 16;
        const y = this.h[k] + f.hill * smooth(f.r, f.r * 0.1, d);
        const s = y / f.step;
        const flat = Math.floor(s) + smooth(0.72, 1, s - Math.floor(s));
        this.h[k] = lerp(this.h[k], lerp(y, flat * f.step, smooth(f.r, f.r - 34, d)), smooth(f.r + 2, f.r - 10, d));
      });
  }

  /** The lake, then ground levelled for people. */
  private settle() {
    const { h } = this;
    const ripple = inRows(3);
    this.round(LAKE.x, LAKE.z, LAKE.r + 120, (k, x, z) => {
      const ld = len(x - LAKE.x, z - LAKE.z) + ripple(x * 0.012, z * 0.012) * 46;
      h[k] = lerp(h[k], LAKE.level + 3, smooth(LAKE.r + 90, LAKE.r + 8, ld));
      h[k] = lerp(h[k], LAKE.level - 13, smooth(LAKE.r + 10, LAKE.r - 70, ld));
    });
    for (const f of FLATS) {
      const b = f.blend ?? 34;
      this.round(f.x, f.z, f.r + b, (k, x, z) => (h[k] = lerp(h[k], f.h, smooth(f.r + b, f.r, len(x - f.x, z - f.z)))));
    }
  }

  /** The tile of road notes over a cell, made if it is not there yet. */
  private note(i: number, j: number) {
    const q = (j >> 6) * TILES + (i >> 6);
    let t = this.notes[q];
    if (!t) {
      t = this.notes[q] = new Float32Array(TILE * TILE * 4);
      for (let o = 0; o < t.length; o += 4) t[o] = t[o + 1] = 1e9;
    }
    return t;
  }
  /** Metres outside the verge of the nearest road. */
  private verge(k: number) {
    const [i, j] = [k % N, (k / N) | 0];
    const t = this.notes[(j >> 6) * TILES + (i >> 6)];
    return t ? t[((j & 63) * TILE + (i & 63)) * 4 + 1] : 1e9;
  }
  /** Eases the ground up or down to the roads: a gentle verge where they lie level with it, a bank where they cut through. */
  private grade() {
    const { h, way } = this;
    this.notes.forEach((t, q) => {
      if (!t) return;
      const [i0, j0] = [(q % TILES) * TILE, Math.floor(q / TILES) * TILE];
      for (let c = 0; c < TILE * TILE; c++) {
        const o = c * 4;
        const k = (j0 + (c >> 6)) * N + i0 + (c & 63);
        way[k] = Math.min(255, t[o] * 4);
        if (t[o + 1] > 20 || !t[o + 3]) continue;
        const to = t[o + 2] / t[o + 3];
        const wide = 1.2 + clamp(Math.abs(to - h[k]) * 2.2, 2.5, 18);
        h[k] = lerp(h[k], to, smooth(wide, 1.2, t[o + 1]));
      }
    });
  }

  /** Rivers, the two ravines, and the crescent spring among the dunes. */
  private cut() {
    const { h } = this;
    const span = (pts: [number, number][], R: number, f: (k: number, d: number, t: number) => void) => {
      const xs = pts.map((p) => p[0]);
      const zs = pts.map((p) => p[1]);
      const [x0, x1, z0, z1] = [Math.min(...xs) - R, Math.max(...xs) + R, Math.min(...zs) - R, Math.max(...zs) + R];
      this.round((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2, (k, x, z) => {
        if (x < x0 || x > x1 || z < z0 || z > z1) return;
        const [d, t] = along(pts, x + noise2(x * 0.05, z * 0.05) * 1.6, z + noise2(x * 0.05 + 9, z * 0.05) * 1.6);
        if (d < R) f(k, d, t);
      });
    };
    // Every bank before any bed, so no water spills over low ground and no pond dams the stream beside it.
    for (const bed of [false, true])
      for (const q of WATERS) {
        const dig = (k: number, d: number, w: number, deep: number, soft: number) => {
          const bank = q.level + (q.bath ? 0.33 : 1.3);
          // Where a river goes over a cliff it stays as steep as it is: only ground close to its own height is banked up.
          if (bed) h[k] = Math.min(h[k], lerp(h[k], q.level - deep, smooth(w + 4, w - soft, d)));
          else if (h[k] < bank && (h[k] > bank - 16 || q.level < 100)) h[k] = lerp(h[k], bank, smooth(w + 26, w + 6, d));
        };
        if (q.line) span(q.line, q.w! + 26, (k, d) => dig(k, d, q.w!, 3.4, Math.min(7, q.w! * 0.6)));
        // A pond gives way to the road beside it.
        else if (q.dig) this.round(q.x, q.z, q.r + 20, (k, x, z) => dig(k, len(x - q.x, z - q.z) + noise2(x * 0.045, z * 0.045) * q.r * (q.bath ? 0.1 : 0.2) + (bed ? smooth(7, 1, this.verge(k)) * 40 : 0), q.r - (q.bath ? 4.6 : 8), q.dig!, q.bath ? 1 : 12));
      }
    // Before the walls of the quays, and in the bays of their stairs, no earth shows above the water.
    const quays = [[-1, QUAY.from, 1104.4], [1, 1052, 1104.4], [-1, 1117.6, QUAY.to + 1.8], [1, 1117.6, QUAY.to]];
    this.round(stream(1104).x, 1104, 80, (k, x, z) => {
      if (z < QUAY.from || z > QUAY.to + 2) return;
      const s = stream(z), d = (x - s.x) * s.dz;
      for (const [side, from, to] of quays) if (d * side > 0 && d * side < 14.5 && z > from + 1 && z < to) h[k] = Math.min(h[k], lerp(lerp(42.2, 44.1, smooth(8.4, 9.8, d * side)), 46.8, smooth(12.2, 14.5, d * side)));
    });
    for (const r of RAVINES)
      span(r.pts, r.w + r.wall, (k, d, t) => {
        const floor = lerp(r.h[0], r.h[1], t);
        if (h[k] > floor) h[k] = lerp(h[k], floor, smooth(r.w + r.wall, r.w, d));
      });
    const m = WATERS.find((q) => q.id === 'moon')!;
    this.round(m.x, m.z, m.r + 34, (k, x, z) => {
      const d = len(x - m.x, z - m.z);
      h[k] = lerp(h[k], m.level + 1.4, smooth(m.r + 34, m.r - 6, d));
      // One round bite out of another leaves the new moon.
      const horn = smooth(38, 28, d) * smooth(22, 32, len(x - m.x + 19, z - m.z + 13)) * smooth(1, 7, this.verge(k));
      h[k] = lerp(h[k], m.level - 3.2, horn);
    });
  }

  /** Lakes and rivers of lava. A river leaves its lake at the brim and never runs uphill: it cuts through what stands in its way. */
  private lava() {
    const { h, heat } = this;
    for (const q of LAVAS) {
      // The mouths of the fire mountains are bowls already.
      const crater = [VOLCANO, NINEFIRES].some((m) => m.x === q.x && m.z === q.z);
      this.round(q.x, q.z, q.r + 26, (k, x, z) => {
        const d = len(x - q.x, z - q.z) + noise2(x * 0.05, z * 0.05) * q.r * 0.16;
        if (!crater) {
          if (h[k] < q.level + 1.1) h[k] = lerp(h[k], q.level + 1.1, smooth(q.r + 22, q.r + 3, d));
          h[k] = Math.min(h[k], lerp(h[k], q.level - 2.6, smooth(q.r + 1, q.r - 9, d)));
        }
        heat[k] = Math.max(heat[k], 255 * smooth(q.r + 14, q.r, d) * smooth(q.level + 11, q.level + 1.5, h[k]));
      });
    }
    for (const f of FLOWS) {
      const level = (id: string) => LAVAS.find((q) => q.id === id)!.level;
      const pts = curve(f.line, 4);
      let last = level(f.from);
      const line = pts.map(([x, z], i): [number, number, number] => {
        const step = i ? len(x - pts[i - 1][0], z - pts[i - 1][1]) : 0;
        last = Math.max(level(f.to), Math.min(last - step * 0.02, this.at(x, z) - 0.6));
        return [x, last, z];
      });
      // Edges of a fall are worn round.
      for (let turn = 0; turn < 3; turn++) for (let i = 1; i < line.length - 1; i++) line[i][1] = Math.min(line[i - 1][1], (line[i - 1][1] + line[i][1] * 2 + line[i + 1][1]) / 4);
      this.flows.push({ w: f.w, line });
      const near = new Map<number, [number, number]>();
      const R = f.w + 26;
      line.forEach(([ax, ay, az], i) => {
        const next = line[i + 1];
        if (!next) return;
        const [dx, dz] = [next[0] - ax, next[2] - az];
        const ll = dx * dx + dz * dz || 1;
        this.round(ax + dx / 2, az + dz / 2, R + 3, (k, x, z) => {
          const t = clamp(((x - ax) * dx + (z - az) * dz) / ll);
          const d = len(x - ax - dx * t, z - az - dz * t);
          if (d > R) return;
          const was = near.get(k);
          if (!was || d < was[0]) near.set(k, [d, lerp(ay, next[1], t)]);
        });
      });
      for (const [k, [d, y]] of near) {
        const out = d - f.w;
        // Through a rise it runs in a cut with steep walls; over low ground it has built its own banks.
        if (out > 0) h[k] = Math.min(h[k], Math.max(y + 1 + out * 1.25, lerp(h[k], y + 1 + out * 1.25, smooth(26, 14, out))));
        if (h[k] < y + 0.9) h[k] = lerp(h[k], y + 0.9, smooth(9, 1.5, out));
        h[k] = lerp(h[k], y - 1.6, smooth(0.6, -2.4, out));
        heat[k] = Math.max(heat[k], 255 * smooth(9, 0.5, out));
      }
    }
  }

  /** Where the land ends and the sky begins. Mountains out there sink to their knees in the clouds, and their heads still stand. */
  private shore() {
    const { h } = this;
    const ragged = inRows(4);
    const line = this.edge;
    for (let b = 0; b < COAST - 1; b++)
      for (let a = 0; a < COAST - 1; a++) {
        const q = b * COAST + a;
        const [p00, p10, p01, p11] = [line[q], line[q + 1], line[q + COAST], line[q + COAST + 1]];
        if (p00 < -105 && p10 < -105 && p01 < -105 && p11 < -105) continue;
        for (let v = 0; v < 4; v++)
          for (let u = 0; u < 4; u++) {
            const [i, j] = [a * 4 + u, b * 4 + v];
            const k = j * N + i;
            const far = lerp(lerp(p00, p10, u / 4), lerp(p01, p11, u / 4), v / 4);
            const s = smooth(-40, 40, far + ragged((i * CELL - HALF) * 0.005 + 40, (j * CELL - HALF) * 0.005) * 130);
            h[k] = lerp(Math.min(h[k], 60), -70, s) + Math.max(0, h[k] - 60);
          }
      }
  }

  /** Level a footing under each lone landmark so nothing hangs in the air or sinks into a slope. */
  private pads() {
    for (const [px, pz, r, blend, from] of [...PADS, ...this.rests.map(([x, z]): (typeof PADS)[number] => [x, z, 4.4, 5, [x, z]])]) {
      let top = 0;
      if (from) top = this.at(from[0], from[1]);
      else {
        for (let a = 0; a < 12; a++) top += this.at(px + Math.cos(a * 0.5236) * r * 0.6, pz + Math.sin(a * 0.5236) * r * 0.6);
        top /= 12;
      }
      const R = r + blend;
      // One cell of slack keeps the whole footprint on the flat.
      this.round(px, pz, R, (k, x, z) => (this.h[k] = lerp(this.h[k], top, smooth(R, r + 1, len(x - px, z - pz)))));
    }
  }
  /** Digging and levelling came after the roads: they now lie as the finished ground does. */
  private relay() {
    for (const { line, wet } of this.lanes)
      line.forEach((p, i) => {
        if (wet[i] || wet[i - 1]) return;
        const y = this.at(p[0], p[2]);
        // Over running water, or a river of lava, a bridge carries it.
        if (y < p[1] - 0.6 && (this.lavaAt(p[0], p[2]) !== null || WATERS.some((q) => q.line && y < q.level + 0.9 && along(q.line, p[0], p[2])[0] < q.w! + 8))) return;
        p[1] = y;
      });
  }
  private fill() {
    WATERS.forEach((q, i) => this.round(q.x, q.z, q.r, (k, x, z) => {
      if (q.line ? along(q.line, x, z)[0] < q.w! + 7 : len(x - q.x, z - q.z) < q.r) this.pool[k] = i + 1;
    }));
  }

  /** Lays each road on the land. It follows the ground, smoothed, and climbs no faster than it may. */
  private roads() {
    const { path } = this;
    // No road anywhere near: the middle of the scale, as far off as can be told.
    new Uint32Array(path.buffer).fill(0x00ff8080);
    const R = 24;
    for (const r of [...this.plan, ...this.walks]) {
      const small = this.walks.includes(r);
      const line = curve(r.pts, small ? 1.5 : 5);
      const n = line.length;
      const gap = line.map((p, i) => (i ? len(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0));
      const y = new Float64Array(n);
      const set = new Uint8Array(n);
      // Over the pools of the marsh it goes on planks. Elsewhere a wet spot gets a bank under it.
      const deck = new Float64Array(n);
      line.forEach(([x, z], i) => {
        const q = WATERS[1];
        if (this.biome[this.idx(x, z)] === MARSH && len(x - q.x, z - q.z) < q.r && this.at(x, z) < q.level + 0.1) deck[i] = q.level + 0.62;
      });
      for (let i = 0; i < n; i++) {
        if (!deck[i]) continue;
        let j = i;
        // A step or two of mud between pools is not worth climbing down for.
        while (deck[j + 1] || (deck[j + 2] && j + 2 < n) || (deck[j + 3] && j + 3 < n)) deck[++j] ||= deck[i];
        // Nor is one lone puddle worth a bridge.
        if (j - i < 2) deck.fill(0, i, j + 1);
        i = j;
      }
      line.forEach(([x, z, given], i) => {
        if (deck[i]) {
          y[i] = deck[i];
          set[i] = 1;
          return;
        }
        const f = FLATS.find((q) => len(x - q.x, z - q.z) < q.r + 2);
        const k = this.idx(x, z);
        const t = this.notes[(((k / N) | 0) >> 6) * TILES + ((k % N) >> 6)];
        const o = ((((k / N) | 0) & 63) * TILE + ((k % N) & 63)) * 4;
        const met = t && t[o] < 2.5 && t[o + 3] > 0 ? t[o + 2] / t[o + 3] : undefined;
        if (f || given !== undefined || met !== undefined) {
          // Level through the settlements, and level with a road it joins or crosses.
          y[i] = f ? f.h : (given ?? met!);
          set[i] = 1;
          return;
        }
        y[i] = (this.at(x, z) * 2 + this.at(x + 4, z) + this.at(x - 4, z) + this.at(x, z + 4) + this.at(x, z - 4)) / 6;
        // Dry feet on wet ground.
        for (const q of WATERS) if (y[i] < q.level + 1.1 && (q.line ? along(q.line, x, z)[0] < q.w! : len(x - q.x, z - q.z) < q.r)) y[i] = q.level + 1.1;
      });
      const own = y.slice();
      for (let turn = 0; turn < 70; turn++) for (let i = 1; i < n - 1; i++) if (!set[i]) y[i] = ((y[i - 1] + y[i + 1]) * 20 + own[i]) / 41;
      // As steep as it must be to join what is fixed, otherwise no steeper than it may.
      let most = r.steep;
      for (let i = 0, last = -1, run = 0; i < n; i++) {
        run += gap[i];
        if (!set[i]) continue;
        if (last >= 0 && run > 0) most = Math.max(most, (Math.abs(y[i] - y[last]) / run) * 1.02);
        last = i;
        run = 0;
      }
      const [over, under] = [y.slice(), y.slice()];
      for (const s of [over, under]) {
        const sign = s === over ? 1 : -1;
        // First inside what the fixed points allow, then the steepness everywhere.
        for (const only of [true, false]) {
          const [lo, hi] = [y.slice(), y.slice()];
          if (only) for (let i = 0; i < n; i++) if (!set[i]) [lo[i], hi[i]] = [-1e9, 1e9];
          for (let i = 1; i < n; i++) [lo[i], hi[i]] = [Math.max(lo[i], lo[i - 1] - gap[i] * most), Math.min(hi[i], hi[i - 1] + gap[i] * most)];
          for (let i = n - 2; i >= 0; i--) [lo[i], hi[i]] = [Math.max(lo[i], lo[i + 1] - gap[i + 1] * most), Math.min(hi[i], hi[i + 1] + gap[i + 1] * most)];
          for (let i = 0; i < n; i++) if (only) y[i] = clamp(y[i], lo[i], hi[i]);
          else s[i] = sign > 0 ? hi[i] : lo[i];
        }
      }
      for (let i = 0; i < n; i++) y[i] = (over[i] + under[i]) / 2;
      const wet = line.map((_, i) => i < n - 1 && deck[i] > 0 && deck[i + 1] > 0);
      if (!small) this.lanes.push({ road: r, line: line.map((p, i) => [p[0], y[i], p[1]]), wet });
      for (let s = 0; s < n - 1; s++) {
        const [ax, az] = line[s];
        const [bx, bz] = line[s + 1];
        const dx = bx - ax;
        const dz = bz - az;
        const ll = dx * dx + dz * dz || 1;
        const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R + HALF) / CELL));
        const i1 = Math.min(N - 1, Math.ceil((Math.max(ax, bx) + R + HALF) / CELL));
        const j0 = Math.max(0, Math.floor((Math.min(az, bz) - R + HALF) / CELL));
        const j1 = Math.min(N - 1, Math.ceil((Math.max(az, bz) + R + HALF) / CELL));
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            const x = i * CELL - HALF;
            const z = j * CELL - HALF;
            const t = clamp(((x - ax) * dx + (z - az) * dz) / ll);
            const ox = ax + dx * t - x;
            const oz = az + dz * t - z;
            const dd = ox * ox + oz * oz;
            if (dd > R * R) continue;
            const d = Math.sqrt(dd);
            const note = this.note(i, j);
            const c = ((j & 63) * TILE + (i & 63)) * 4;
            if (d < note[c]) note[c] = d;
            // The pools lie as they were under the planks.
            if (wet[s]) continue;
            // Near by one stretch counts for all; between two legs of a bend the ground is shared.
            const v = 1 / (dd + 2) ** 3;
            note[c + 2] += v * lerp(y[s], y[s + 1], t);
            note[c + 3] += v;
            if (d - r.w >= note[c + 1]) continue;
            note[c + 1] = d - r.w;
            const o = (j * N + i) * 4;
            const far = d > 8 ? 8 / d : 1;
            path[o] = ((ox * far) / 8 + 1) * 127.5 + 0.5;
            path[o + 1] = ((oz * far) / 8 + 1) * 127.5 + 0.5;
            path[o + 2] = Math.min(255, d * 31.875);
            path[o + 3] = r.w * 63.75;
          }
      }
    }
  }

  /** Height at a point, using the same triangle split as the mesh. */
  at(x: number, z: number) {
    const gx = clamp((x + HALF) / CELL, 0, N - 1.001);
    const gz = clamp((z + HALF) / CELL, 0, N - 1.001);
    const i = gx | 0;
    const j = gz | 0;
    const fx = gx - i;
    const fz = gz - j;
    const k = j * N + i;
    const { h } = this;
    const a = h[k];
    const b = h[k + 1];
    const c = h[k + N];
    const d = h[k + N + 1];
    // Diagonal runs from b to c.
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }

  private idx(x: number, z: number) {
    return clamp(Math.round((z + HALF) / CELL), 0, N - 1) * N + clamp(Math.round((x + HALF) / CELL), 0, N - 1);
  }
  biomeAt(x: number, z: number): Biome {
    return BIOMES[this.biome[this.idx(x, z)]];
  }
  /** The water that would cover a spot if its ground lay low enough. */
  poolAt(x: number, z: number): Water | null {
    const q = this.pool[this.idx(x, z)];
    return q ? WATERS[q - 1] : null;
  }
  /** The water that stands over a spot, or null on dry land. */
  waterAt(x: number, z: number): Water | null {
    const q = this.poolAt(x, z);
    if (!q) return null;
    const d = q.level - this.at(x, z);
    return d > 0 && d < reaches(q) ? q : null;
  }
  /** Which way a river runs at a spot, and how fast in metres a second. */
  flowAt(x: number, z: number): [number, number] {
    const q = this.poolAt(x, z);
    if (!q?.line) return [0, 0];
    let [best, dx, dz] = [1e9, 0, 0];
    for (let i = 0; i < q.line.length - 1; i++) {
      const [a, b] = [q.line[i], q.line[i + 1]];
      const [ux, uz] = [b[0] - a[0], b[1] - a[1]];
      const t = clamp(((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1));
      const d = len(x - a[0] - ux * t, z - a[1] - uz * t);
      if (d < best) [best, dx, dz] = [d, ux, uz];
    }
    const l = len(dx, dz) || 1;
    const v = 1.7 * clamp(1.3 - best / q.w!);
    return [(dx / l) * v, (dz / l) * v];
  }
  /** Depth of the water over a spot, or 0 on dry land. */
  depthAt(x: number, z: number) {
    const q = this.poolAt(x, z);
    return q ? Math.max(0, q.level - this.at(x, z)) : 0;
  }
  /** How near lava is, from 0 a few metres off to 1 on its brink. */
  heatAt(x: number, z: number) {
    return this.heat[this.idx(x, z)] / 255;
  }
  /** Height of the lava over a spot, or null where there is none. */
  lavaAt(x: number, z: number): number | null {
    if (this.heatAt(x, z) < 0.6) return null;
    let top: number | null = null;
    for (const q of LAVAS) if (len(x - q.x, z - q.z) < q.r + 4) top = q.level;
    for (const { w, line } of this.flows)
      for (let i = 0; i < line.length - 1; i++) {
        const [a, b] = [line[i], line[i + 1]];
        if (Math.abs(x - a[0]) > w + 6 || Math.abs(z - a[2]) > w + 6) continue;
        const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
        const t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1));
        if (len(x - a[0] - dx * t, z - a[2] - dz * t) < w) top = Math.max(top ?? -1e9, lerp(a[1], b[1], t));
      }
    return top !== null && top > this.at(x, z) ? top : null;
  }
  grassAt(x: number, z: number) {
    return this.data[this.idx(x, z) * 4 + 2] / 255;
  }
  /** Metres to the middle of the nearest road, up to 24. */
  roadAt(x: number, z: number) {
    return this.way[this.idx(x, z)] / 4;
  }
  /** Metres to its verge, which for a trail lies much nearer the middle than for a road. */
  vergeAt(x: number, z: number) {
    const k = this.idx(x, z);
    return this.way[k] / 4 - this.path[k * 4 + 3] / 63.75;
  }
  slopeAt(x: number, z: number) {
    const k = this.idx(x, z) * 4;
    const nx = this.data[k] / 127.5 - 1;
    const nz = this.data[k + 1] / 127.5 - 1;
    return { nx, nz, ny: Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz)) };
  }
}
