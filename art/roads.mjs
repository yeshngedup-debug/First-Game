// Finds the roads' way over the land and writes src/world/roads.ts:   node art/roads.mjs
// Run it again after moving a place or reshaping the ground.
//
// Each road is given its stops. Between them it looks for the easiest going, as feet would over the years: round the
// knolls and the rock columns, along a hillside rather than straight up it, back and forth where the climb is long, and
// along a road that is already there when one leads the same way.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const { rolldown } = await import(pathToFileURL(createRequire(join(root, 'package.json')).resolve('rolldown')).href);
const work = mkdtempSync(join(tmpdir(), 'roads-'));
writeFileSync(join(work, 'in.ts'), ['core/math', 'world/layout', 'world/ranges', 'world/roads', 'world/heightfield'].map((f) => `export * from ${JSON.stringify(join(root, 'src', f).replaceAll('\\', '/'))};`).join('\n'));
await (await rolldown({ input: join(work, 'in.ts'), platform: 'node' })).write({ file: join(work, 'out.mjs'), format: 'esm' });
const L = await import(pathToFileURL(join(work, 'out.mjs')).href);
rmSync(join(work, 'in.ts'));
const { Heightfield, HALF, FLATS, PADS, SHRINES, SLOPE, WATERS, PADDIES, onSlope, poolsWide, noise2, smooth, clamp } = L;

/** `=` between two stops: as drawn, without looking for a way. */
const AS = '=';
const [ROAD, PATH, TRAIL] = [
  { w: 2.1, steep: 0.19 },
  { w: 1.5, steep: 0.24 },
  { w: 0.85, steep: 0.34 },
];
// Ways out of the village and the town, between their houses.
const V = [60, 420, 47];
const north = [V, AS, [47.6, 383, 47], AS, [43, 366, 47], AS, [37, 347, 47]];
const west = [V, AS, [22, 421.5, 47], AS, [-3, 423.5, 47]];
const east = [V, AS, [100, 411.5, 47], AS, [125, 406, 47]];
const south = [V, AS, [71, 458, 47], AS, [80, 487, 47]];
const wharf = [[238, 1030], AS, [246, 1060, 47], AS, [241, 1090, 47], AS, [240, 1118, 47]];

/** The bed of the ravine that leads to the swords (RAVINES in layout.ts). */
const gully = [[-882, 422, 69], AS, [-898, 423, 70.4], AS, [-926, 419, 70.3], AS, [-956, 431, 69.5], AS, [-986, 455, 68.6], AS, [-1022, 466, 67.6], AS, [-1064, 464, 66.6], AS, [-1104, 482, 65.5], AS, [-1150, 505, 64.3]];

/** [from, to, kind, stops]. The first ones laid draw the later ones to them. */
const PLAN = [
  // The great stair to the sect climbs straight up to its gate.
  ['Jade Hollow', 'Cloudrest Terrace', ROAD, [...north, [-38, 186, 88], AS, [-96, 138.5, 117.6], AS, [-105, 131, 118], AS, [-122, 116, 118], AS, [-150, 94, 118]]],
  ['Jade Hollow', 'Cloudharbour', ROAD, [...south, [30, 690], [72, 890], ...wharf]],
  ['Jade Hollow', 'Crimson Maple Hills', ROAD, [...east, [330, 372], [447, 246]]],
  ['Jade Hollow', 'Mirror Lake', PATH, [...west, [-130, 452], [-262, 452, 37.5]]],
  ['Jade Hollow', 'Whispering Bamboo', ROAD, [[-40, 268], [-190, 246], [-380, 178], [-497, 96]]],
  ['Crimson Maple Hills', 'Emberwaste', ROAD, [[447, 246], [536, 60], [592, -146], [690, -219, 58]]],
  // Out of the court to the east, and north between the bell tower and the pavilion.
  ['Cloudrest Terrace', 'Frostjade Range', PATH, [[-150, 94, 118], AS, [-136, 87.5, 118], AS, [-127, 81, 118], AS, [-121.6, 72.6, 118], AS, [-121.4, 56, 118], AS, [-122, 42, 118], AS, [-122, 32, 118], AS, [-121, 20], [-60, -110], [2, -404], [40, -640]]],
  ['Whispering Bamboo', 'Thousand Pillar Vale', PATH, [[-497, 96], [-566, -252]]],
  ['Whispering Bamboo', 'Tomb of Ten Thousand Swords', PATH, [[-497, 96], [-690, 150], [-868, 372], ...gully]],
  ['Whispering Bamboo', 'Jade Pool Terraces', PATH, [[-690, 150], [-860, 40], [-1078, -76, 59]]],
  ['Crimson Maple Hills', 'Dragonfall Sands', PATH, [[447, 246], [610, 330], [800, 500], [893, 646], AS, [950, 660, 55], AS, [995, 687, 55], AS, [1040, 710, 55]]],
  ['Emberwaste', 'Valley of Ten Suns', PATH, [[566, 12], [760, 60], [930, 10], [1040, 14], AS, [1080, 12, 46]]],
  ['Emberwaste', 'Thunder Marsh', PATH, [[690, -219, 58], AS, [668, -238, 58], [520, -430], [560, -640], [760, -850, 42.6], AS, [799, -897.5, 42.6]]],
  ['Cloudharbour', 'Yellow Springs', PATH, [[246, 1100, 47], AS, [228, 1111, 47], AS, [184, 1111, 47], AS, [140, 1111, 47], AS, [106, 1112], [-110, 1080], [-330, 960], [-540, 992, 42], AS, [-560, 1030, 41]]],
  ['Frostjade Range', 'Broken Pillar of Heaven', PATH, [[40, -640], [40, -1104, 146], AS, [40, -1140, 146]]],
  ['Thousand Pillar Vale', 'Peach Blossom Valley', TRAIL, [[-566, -252], [-664, -692, 58], AS, [-700, -748, 55], AS, [-742, -786, 52], AS, [-772, -822, 51], AS, [-846, -896, 50.5]]],
  // Byways that tie the outer lands together, and short ones to something worth seeing.
  ['Mirror Lake', 'Yellow Springs', TRAIL, [[-130, 452], [-216, 640], [-350, 830], [-540, 992, 42]]],
  ['Mirror Lake', 'Whispering Bamboo', TRAIL, [[-262, 452, 37.5], [-330, 300], [-497, 96]]],
  ['Jade Pool Terraces', 'Tomb of Ten Thousand Swords', TRAIL, [[-1078, -76, 59], [-1010, 190], [-872, 396]]],
  ['Frostjade Range', 'Thousand Pillar Vale', TRAIL, [[2, -404], [-566, -252]]],
  ['Emberwaste', 'Frostjade Range', TRAIL, [[520, -430], [280, -470], [40, -600]]],
  ['Thunder Marsh', 'Broken Pillar of Heaven', TRAIL, [[600, -720], [360, -800], [60, -960]]],
  ['Dragonfall Sands', 'Valley of Ten Suns', TRAIL, [[1040, 710, 55], [946, 330], [1040, 14]]],
  ['Cloudharbour', 'Dragonfall Sands', TRAIL, [[90, 900], [620, 770], [893, 646]]],
  ['Frostjade Range', 'the old pagoda', TRAIL, [[2, -404], [56, -446]]],
  ['Emberwaste', 'Heron Mere', TRAIL, [[536, 60], [372, -28]]],
  ['Jade Pool Terraces', 'the mother spring', TRAIL, [[-1078, -76, 59], [-1180, -218], [-1300, -176]]],
  ['Jade Hollow', 'the rice terraces', TRAIL, [[30, 690], [140, 700]]],
  // Over the first wall of mountains, one to each of the great lands, and in each on to its heart.
  ['Valley of Ten Suns', "Dragon King's Sea", ROAD, [[1040, 14], [1240, -150], [1390, -30], [1500, 20], [1540, 26, 40.6]]],
  ['Dragonfall Sands', 'Thousand Mile Mountains', PATH, [[1040, 710, 55], [1150, 800], [1260, 890], [1380, 950], [1480, 1040], [1560, 1176], [1640, 1300], [1700, 1450]]],
  ['Yellow Springs', 'Elderwood', PATH, [[-540, 992, 42], [-700, 960], [-860, 1000], [-1030, 1050], [-1130, 1180], [-1230, 1270], [-1428, 1404], [-1540, 1530], [-1650, 1520]]],
  ['Jade Pool Terraces', 'Skyfall Gorge', PATH, [[-1010, 190], [-1330, 60], [-1580, -200], [-1700, -150], [-1866, 60], [-1960, 130], [-2100, 90], [-2190, 88]]],
  ['Thousand Pillar Vale', 'Aurora Ice Fields', PATH, [[-664, -692, 58], [-590, -900], [-690, -1150], [-1010, -1180], [-1230, -1190], [-1428, -1280], [-1500, -1330]]],
  ['Thunder Marsh', 'Nine Fires Abyss', PATH, [[760, -850, 42.6], [930, -760], [1120, -1080], [1220, -1180], [1330, -1260], [1438, -1300], [1470, -1440]]],
  ['Broken Pillar of Heaven', 'Roof of the World', PATH, [[60, -960], [-60, -1230], [0, -1330], [-20, -1470], [30, -1620], [20, -1760], [28, -1874], [40, -1970]]],
  // Trails that go round behind, from land to land, for whoever has the time.
  ['Aurora Ice Fields', 'Skyfall Gorge', TRAIL, [[-1428, -1280], [-1720, -1080], [-1960, -750], [-2010, -420], [-1960, -170], [-1866, 60]]],
  ['Skyfall Gorge', 'Elderwood', TRAIL, [[-1866, 60], [-1740, 330], [-1900, 720], [-1790, 1000], [-1640, 1210], [-1428, 1404]]],
  ['Roof of the World', 'Nine Fires Abyss', TRAIL, [[28, -1874], [350, -1850], [700, -1790], [1000, -1690], [1250, -1500], [1438, -1300]]],
  ['Roof of the World', 'Aurora Ice Fields', TRAIL, [[28, -1874], [-350, -1890], [-750, -1840], [-1100, -1690], [-1330, -1500], [-1428, -1280]]],
  ["Dragon King's Sea", 'Nine Fires Abyss', TRAIL, [[1500, 20], [1500, -300], [1540, -650], [1540, -950], [1438, -1300]]],
  ["Dragon King's Sea", 'Thousand Mile Mountains', TRAIL, [[1500, 20], [1560, 330], [1600, 600], [1640, 800], [1600, 1000], [1560, 1176]]],
];

const stone = readFileSync(join(root, 'src/assets/ranges.bin'));
const ranges = await L.readRanges(stone.buffer.slice(stone.byteOffset, stone.byteOffset + stone.byteLength));
const land = new Heightfield([]);
await land.generate(() => {}, ranges, undefined, false);

// The land as a walker weighs it, one square every eight metres. ------------------
const G = 8;
const n = (2 * HALF) / G;
const X = (i) => (i + 0.5) * G - HALF;
const I = (v) => clamp(Math.floor((v + HALF) / G), 0, n - 1);
const H = new Float32Array(n * n);
const cost = new Float32Array(n * n);
const drawn = PLAN.flatMap((p) => p[3].filter((s) => s !== AS));
/** What no road may touch, and by how much it keeps clear. */
const keep = [
  ...FLATS.slice(0, 7).map((f) => [f.x, f.z, f.r + 3]),
  ...PADS.map((p) => [p[0], p[1], p[2] + 4]),
  ...SHRINES.filter((s) => !s.sky).map((s) => [s.x, s.z, 5.5]),
  ...land.pillars.map((p) => [p.x, p.z, p.r * 1.06 + 3]),
  [968, 694, 66], [-1150, 505, 66], [806, -906, 24], [-586, 1098, 12], [-536, 1094, 9],
];
const beside = (line, x, z) => {
  let d = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [[ax, az], [bx, bz]] = [line[i - 1], line[i]];
    const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1));
    d = Math.min(d, Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z));
  }
  return d;
};
function going(x, z) {
  const y = land.at(x, z);
  if (y < 27) return Infinity;
  // The brink of the cloud sea crumbles away under whoever walks along it.
  for (let a = 0; a < 8; a++) if (land.at(x + Math.cos(a * 0.7854) * 38, z + Math.sin(a * 0.7854) * 38) < 12 && !land.waterAt(x, z)) return Infinity;
  for (const [kx, kz, r] of keep) if (Math.abs(kx - x) < r && Math.hypot(kx - x, kz - z) < r) return Infinity;
  let c = 1;
  // The foot of a rock column can be cut into, but there is easier ground.
  for (const p of land.pillars) if (Math.abs(p.x - x) < 60 && Math.hypot(p.x - x, p.z - z) < p.r * 1.2 + 9) c += 1.1;
  for (const q of WATERS) {
    const d = q.line ? Infinity : Math.hypot(q.x - x, q.z - z);
    // A river eats into its banks.
    if (q.line && y < q.level + 16 && beside(q.line, x, z) < q.w + 9) return Infinity;
    if (q.line ? !land.poolAt(x, z) || land.poolAt(x, z).id !== q.id : d > q.r) continue;
    if (y > q.level + 1) continue;
    if (q.id !== 'marsh') return Infinity;
    // Black pools can be crossed on planks, but nobody would for choice.
    c += 1.6;
  }
  const [p, s] = onSlope(x, z);
  if (Math.abs(p) < SLOPE.half + 12 && Math.abs(s) < poolsWide(p) + 9) return Infinity;
  if (land.heatAt(x, z) > 0.03) return Infinity;
  if (PADDIES.some((f) => Math.hypot(f.x - x, f.z - z) < f.r - 14)) c += 0.7;
  // Thickets, stones and soft ground that a map does not show.
  c += 1.5 * smooth(0.02, 0.6, noise2(x * 0.0135 + 3, z * 0.0135 + 8)) + 0.5 * smooth(0, 0.7, noise2(x * 0.031, z * 0.031 + 5));
  return c;
}
/** Where the roads ran before. People keep to a way they know, and the mountains have made room for it. */
const worn = new Uint8Array(n * n);
if (!process.env.AFRESH)
  for (const r of L.ROADS)
    for (const [x, z] of L.curve(r.pts, 8))
      for (let j = I(z - 26); j <= I(z + 26); j++) for (let i = I(x - 26); i <= I(x + 26); i++) worn[j * n + i] = 1;
for (let j = 0; j < n; j++)
  for (let i = 0; i < n; i++) {
    const [x, z] = [X(i), X(j)];
    let s = 0;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) s += land.at(x + a * 4, z + b * 4);
    H[j * n + i] = s / 25;
    cost[j * n + i] = going(x, z) * (worn[j * n + i] ? 0.62 : 1);
  }
// Room to breathe beside whatever is in the way.
const tight = cost.slice();
for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) if (cost[j * n + i] < 1e9 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => cost[(j + b) * n + i + a] > 1e9)) tight[j * n + i] += 1.2;

// Looking for a way ---------------------------------------------------------------
const DIRS = [[1, 0], [2, 1], [1, 1], [1, 2], [0, 1], [-1, 2], [-1, 1], [-2, 1], [-1, 0], [-2, -1], [-1, -1], [-1, -2], [0, -1], [1, -2], [1, -1], [2, -1]];
const LEN = DIRS.map(([a, b]) => Math.hypot(a, b) * G);
const TURN = [0, 1.5, 8, 24, 46];
const bend = (a, b) => { const d = Math.abs(a - b) & 15; return d > 8 ? 16 - d : d; };
/** 1 on a road already laid, 2 beside one. */
const old = new Uint8Array(n * n);
const dist = new Float32Array(n * n * 16);
const from = new Int32Array(n * n * 16);

function heap() {
  const key = [], val = [];
  return {
    get size() { return key.length; },
    push(k, v) {
      let i = key.length;
      key.push(k); val.push(v);
      while (i) { const p = (i - 1) >> 1; if (key[p] <= k) break; key[i] = key[p]; val[i] = val[p]; i = p; }
      key[i] = k; val[i] = v;
    },
    pop() {
      const top = val[0], k = key.pop(), v = val.pop();
      if (key.length) {
        let i = 0;
        for (;;) {
          let c = i * 2 + 1;
          if (c >= key.length) break;
          if (c + 1 < key.length && key[c + 1] < key[c]) c++;
          if (key[c] >= k) break;
          key[i] = key[c]; val[i] = val[c]; i = c;
        }
        key[i] = k; val[i] = v;
      }
      return top;
    },
  };
}
/** From one spot to another, setting out along `dir` if there is one. Gives the points passed and the last direction. */
function seek([ax, az], [bx, bz], steep, dir) {
  const [s, g] = [I(az) * n + I(ax), I(bz) * n + I(bx)];
  const [gi, gj] = [g % n, Math.floor(g / n)];
  const [si, sj] = [s % n, Math.floor(s / n)];
  const reach = Math.hypot(gi - si, gj - sj) * 1.9 + 34;
  const left = (i, j) => Math.hypot(gi - i, gj - j);
  dist.fill(Infinity);
  const q = heap();
  for (let d = 0; d < 16; d++) if (dir === undefined || bend(d, dir) <= 3) { dist[s * 16 + d] = 0; from[s * 16 + d] = -1; q.push(0, s * 16 + d); }
  while (q.size) {
    const u = q.pop();
    const c = u >> 4;
    const d = u & 15;
    const [i, j] = [c % n, Math.floor(c / n)];
    if (c === g) {
      const out = [];
      for (let v = u; v >= 0; v = from[v]) out.push([X((v >> 4) % n), X(Math.floor((v >> 4) / n))]);
      return [out.reverse(), d];
    }
    const at = dist[u];
    if (at === Infinity) continue;
    for (let e = 0; e < 16; e++) {
      const t = bend(d, e);
      if (t > 4) continue;
      const [a, b] = DIRS[e];
      const [x, y] = [i + a, j + b];
      if (x < 2 || y < 2 || x > n - 3 || y > n - 3 || left(x, y) + Math.hypot(x - si, y - sj) > reach) continue;
      const v = y * n + x;
      // The squares cut on the way.
      const mids = a === 2 || a === -2 ? [j * n + i + a / 2, y * n + i + a / 2] : b === 2 || b === -2 ? [(j + b / 2) * n + i, (j + b / 2) * n + x] : [];
      const near = Math.max(tight[v], ...mids.map((m) => tight[m]));
      const on = old[v] === 1 && old[c] === 1;
      if (near > 1e9 && !on && v !== g && c !== s) continue;
      let k;
      if (on) k = 0.5;
      else {
        const rise = Math.abs(H[v] - H[c]) / LEN[e];
        if (rise > steep * 1.12) continue;
        // Ground falling away to one side has to be cut into.
        const m = j * n + i;
        const lean = Math.abs((H[m + 1] - H[m - 1]) * -b + (H[m + n] - H[m - n]) * a) / (2 * LEN[e]);
        k = Math.min(near, 9) * (1 + (rise / 0.085) ** 2 * 0.5 + (lean / 0.3) ** 2 * 0.5) + (old[v] === 2 ? 0.7 : 0);
      }
      const w = at + LEN[e] * k + TURN[t];
      const o = v * 16 + e;
      if (w >= dist[o]) continue;
      dist[o] = w;
      from[o] = u;
      q.push(w + left(x, y) * G * 0.5, o);
    }
  }
  return null;
}

// Laying them ---------------------------------------------------------------------
const roads = [];
const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
/** The nearest spot on the roads laid so far. */
function onto(p, max) {
  let best = null;
  for (const r of roads)
    for (let i = 1; i < r.fine.length; i++) {
      const [a, b] = [r.fine[i - 1], r.fine[i]];
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1));
      const q = [a[0] + dx * t, a[1] + dz * t];
      const d = gap(p, q);
      if (d < max && (!best || d < best.d)) best = { q, d, r };
    }
  return best;
}
const every = (pts, step) => {
  // Points at an even pace. Pinned ones stay where they are.
  const out = [pts[0]];
  let run = [pts[0]];
  const flush = () => {
    const far = run.slice(1).reduce((s, p, i) => s + gap(p, run[i]), 0);
    const k = Math.max(1, Math.round(far / step));
    let [i, done] = [1, 0];
    for (let q = 1; q < k; q++) {
      const want = (far * q) / k;
      while (done + gap(run[i], run[i - 1]) < want) done += gap(run[i], run[i++ - 1]);
      const t = (want - done) / (gap(run[i], run[i - 1]) || 1);
      out.push([run[i - 1][0] + (run[i][0] - run[i - 1][0]) * t, run[i - 1][1] + (run[i][1] - run[i - 1][1]) * t]);
    }
    out.push(run.at(-1));
  };
  for (const p of pts.slice(1)) {
    run.push(p);
    if (p.pin) { flush(); run = [p]; }
  }
  if (run.length > 1) flush();
  return out;
};
const ease = (pts, turns) => {
  const home = pts.map((p) => [p[0], p[1]]);
  for (let t = 0; t < turns; t++)
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i];
      if (p.pin) continue;
      const x = p[0] * 0.5 + (pts[i - 1][0] + pts[i + 1][0]) * 0.25;
      const z = p[1] * 0.5 + (pts[i - 1][1] + pts[i + 1][1]) * 0.25;
      if (Math.hypot(x - home[i][0], z - home[i][1]) < 9 && (going(x, z) < 1e9 || going(p[0], p[1]) > 1e9)) [p[0], p[1]] = [x, z];
    }
  return pts;
};
/** Nobody walks a ruled line, not even over a meadow. */
const sway = (pts, much, turn = 0) => {
  const far = [0];
  for (let i = 1; i < pts.length; i++) far.push(far[i - 1] + gap(pts[i], pts[i - 1]));
  const pins = pts.flatMap((p, i) => (p.pin || !i || i === pts.length - 1 ? [far[i]] : []));
  const seed = pts[0][0] * 0.37 + pts[0][1] * 0.11 + turn * 5.3;
  return pts.map((p, i) => {
    if (p.pin || !i || i === pts.length - 1) return p;
    const [a, b] = [pts[i - 1], pts[i + 1]];
    const l = gap(a, b) || 1;
    const by = much * smooth(4, 46, Math.min(...pins.map((q) => Math.abs(q - far[i])))) * (noise2(far[i] * 0.021 + seed, seed) * 1.15 + noise2(far[i] * 0.041, seed + 9) * 0.42) + much * 2.6 * smooth(30, 130, Math.min(...pins.map((q) => Math.abs(q - far[i])))) * noise2(far[i] * 0.0088 + seed * 1.7, seed + 31);
    const q = [p[0] - ((b[1] - a[1]) / l) * by, p[1] + ((b[0] - a[0]) / l) * by];
    return going(...q) < 1e9 ? q : p;
  });
};
/** The longest stretch that keeps to one heading, as someone walking it would say: "dead straight". */
const ruled = (pts) => {
  const f = L.curve(pts, 5);
  let [most, run, way] = [0, 0, null];
  for (let i = 1; i < f.length; i++) {
    const [d, to] = [gap(f[i], f[i - 1]), Math.atan2(f[i][0] - f[i - 1][0], f[i][1] - f[i - 1][1])];
    if (way !== null && Math.abs(Math.atan2(Math.sin(to - way), Math.cos(to - way))) < 0.052) run += d;
    else [way, run] = [to, d];
    most = Math.max(most, run);
  }
  return most;
};
/** Where a road comes back to within a few steps of itself, it goes straight on instead. Two legs that close cannot lie at two heights. */
const unloop = (pts, close) => {
  const far = [0];
  for (let i = 1; i < pts.length; i++) far.push(far[i - 1] + gap(pts[i], pts[i - 1]));
  for (let i = 0; i < pts.length; i++) {
    const stop = pts.findIndex((p, j) => j > i && p.pin);
    for (let j = stop < 0 ? pts.length - 1 : stop; j > i + 1 && far[j] - far[i] > close * 2.6; j--) {
      if (gap(pts[i], pts[j]) > close) continue;
      const off = far[j] - far[i];
      pts.splice(i + 1, j - i - 1);
      far.splice(i + 1, j - i - 1);
      for (let k = i + 1; k < far.length; k++) far[k] -= off - gap(pts[i], pts[i + 1]);
      break;
    }
  }
  return pts;
};
const pin = (p) => Object.assign([p[0], p[1], ...(p[2] === undefined ? [] : [p[2]])], { pin: true });

/** How high a road will lie: as the ground, smoothed, and no steeper than it may be. The same rule as in heightfield.ts. */
function grade(fine, most) {
  const step = fine.map((p, i) => (i ? gap(p, fine[i - 1]) : 0));
  const c = fine.map(([x, z]) => I(z) * n + I(x));
  const y = c.map((k) => H[k]);
  // Where it meets a road that is there it takes that road's height.
  const set = fine.map((p, i) => {
    const f = FLATS.find((q) => Math.hypot(p[0] - q.x, p[1] - q.z) < q.r + 2);
    if (f || p[2] !== undefined) y[i] = f ? f.h : p[2];
    return !!f || p[2] !== undefined || old[c[i]] === 1;
  });
  const own = y.slice();
  for (let turn = 0; turn < 70; turn++) for (let i = 1; i < y.length - 1; i++) if (!set[i]) y[i] = ((y[i - 1] + y[i + 1]) * 20 + own[i]) / 41;
  for (let i = 0, last = -1, run = 0; i < y.length; i++) {
    run += step[i];
    if (!set[i]) continue;
    if (last >= 0 && run > 0) most = Math.max(most, (Math.abs(y[i] - y[last]) / run) * 1.02);
    [last, run] = [i, 0];
  }
  const [hi, lo] = [y.slice(), y.slice()];
  for (let i = 1; i < y.length; i++) [hi[i], lo[i]] = [Math.min(hi[i], hi[i - 1] + step[i] * most), Math.max(lo[i], lo[i - 1] - step[i] * most)];
  for (let i = y.length - 2; i >= 0; i--) [hi[i], lo[i]] = [Math.min(hi[i], hi[i + 1] + step[i + 1] * most), Math.max(lo[i], lo[i + 1] - step[i + 1] * most)];
  return y.map((_, i) => (hi[i] + lo[i]) / 2);
}
function lay(a, b, kind, pts) {
  const fine = L.curve(pts, 4);
  roads.push({ a, b, ...kind, pts, fine });
  // The land gives way to it, so that whatever comes later finds it where it really lies.
  const y = grade(fine, kind.steep);
  const bed = new Map();
  fine.forEach(([x, z], k) => {
    for (let j = I(z - 24); j <= I(z + 24); j++)
      for (let i = I(x - 24); i <= I(x + 24); i++) {
        const d = Math.hypot(X(i) - x, X(j) - z);
        if (d > 24) continue;
        const c = j * n + i;
        const v = 1 / (d * d + 2) ** 3;
        const s = bed.get(c) ?? [0, 0, 1e9];
        bed.set(c, [s[0] + v * y[k], s[1] + v, Math.min(s[2], d)]);
      }
  });
  for (const [c, [s, w, d]] of bed) if (!old[c] || old[c] === 2) H[c] += (s / w - H[c]) * smooth(24, 5, d);
  for (const [x, z] of fine)
    for (let j = I(z - 34); j <= I(z + 34); j++)
      for (let i = I(x - 34); i <= I(x + 34); i++) {
        const d = Math.hypot(X(i) - x, X(j) - z);
        if (d < 6.2) old[j * n + i] = 1;
        else if (d < 34 && !old[j * n + i]) old[j * n + i] = 2;
      }
}
/** A stop with no height is only a hint. The road passes the best ground near it, or a road that is there already. */
function near(stop) {
  if (stop[2] !== undefined || stop.settled) return stop;
  const key = stop.join();
  if (settled.has(key)) return settled.get(key);
  let best = null;
  const R = 44;
  for (let j = I(stop[1] - R); j <= I(stop[1] + R); j++)
    for (let i = I(stop[0] - R); i <= I(stop[0] + R); i++) {
      const c = j * n + i;
      const d = Math.hypot(X(i) - stop[0], X(j) - stop[1]);
      if (d > R || cost[c] > 1e9) continue;
      const fall = Math.hypot(H[c + 1] - H[c - 1], H[c + n] - H[c - n]) / (2 * G);
      const v = old[c] === 1 ? d / R : 2 + tight[c] * (1 + (fall / 0.1) ** 2) + (d / R) ** 2 * 2;
      if (!best || v < best.v) best = { v, p: [X(i), X(j)] };
    }
  if (!best) throw new Error(`nowhere to stand near ${stop}`);
  settled.set(key, best.p);
  return best.p;
}
const settled = new Map();
for (const [a, b, kind, plan] of PLAN) {
  // Drawn stretches begin and end exactly where they say.
  const stops = plan.map((s, i) => (s === AS || plan[i - 1] === AS || plan[i + 1] === AS ? s : near(s)));
  let way = [pin(stops[0])];
  let dir;
  let last = stops[0];
  for (let i = 1; i < stops.length; i++) {
    if (stops[i] === AS) {
      const to = stops[++i];
      way.push(pin(to));
      dir = Math.round(((Math.atan2(to[1] - last[1], to[0] - last[0]) / Math.PI) * 8 + 16) % 16) % 16;
      last = to;
      continue;
    }
    // Where the ground allows nothing gentler, a steeper climb will do.
    let got = null;
    for (const more of [1, 1.3, 1.7, 2.2, 3, 4.2]) {
      got = seek(last, stops[i], kind.steep * more, dir);
      if (got && more > 1) console.log(`${a} - ${b}: ${(kind.steep * more).toFixed(2)} steep before ${stops[i]}`);
      if (got) break;
    }
    if (!got) {
      // What was reached, and what stood in the way.
      const [x0, x1] = [Math.min(last[0], stops[i][0]) - 160, Math.max(last[0], stops[i][0]) + 160];
      const [z0, z1] = [Math.min(last[1], stops[i][1]) - 60, Math.max(last[1], stops[i][1]) + 60];
      for (let j = I(z0); j <= I(z1); j++) console.log(Array.from({ length: I(x1) - I(x0) + 1 }, (_, k) => { const c = j * n + I(x0) + k; return c === I(last[1]) * n + I(last[0]) ? 'A' : c === I(stops[i][1]) * n + I(stops[i][0]) ? 'B' : old[c] === 1 ? '=' : cost[c] > 1e9 ? '#' : dist.subarray(c * 16, c * 16 + 16).some((v) => v < 1e9) ? '.' : ' '; }).join(''));
      throw new Error(`no way from ${last} to ${stops[i]} (${a} - ${b})`);
    }
    way.push(...got[0].slice(1, -1), stops[i][2] === undefined ? [stops[i][0], stops[i][1]] : pin(stops[i]));
    [, dir] = got;
    last = stops[i];
  }
  way.at(-1).pin = true;
  way = ease(every(unloop(ease(every(way, 7), 16), 17), 7), 10);
  // Only what is new is laid. It leaves the older road, and joins it again, at a slant.
  const met = way.map((p) => onto(p, 8.5));
  for (let i = 0; i < way.length; i++) {
    if (met[i]) continue;
    let e = i;
    while (e + 1 < way.length && !met[e + 1]) e++;
    const long = way.slice(i, e + 1).reduce((s, p, k, l) => s + (k ? gap(p, l[k - 1]) : 0), 0);
    // A turn off the road that only leads back to where it left is not worth the walk.
    const ends = i && e < way.length - 1 ? gap(way[i], way[e]) : Infinity;
    if (long > 26 && !(long > 90 && ends < long / 5)) {
      const piece = way.slice(i, e + 1);
      if (i) piece.unshift(pin((met[Math.max(0, i - 3)] ?? met[i - 1]).q));
      if (e < way.length - 1) piece.push(pin((met[Math.min(way.length - 1, e + 3)] ?? met[e + 1]).q));
      ease(piece, 6);
      // Swayed harder until no part of it could have been drawn with a ruler.
      let best = null;
      for (let turn = 0; turn < 9 && !(best?.straight < 78); turn++) {
        const own = piece.map((p) => Object.assign([...p], { pin: p.pin }));
        const pts = ease(every(ease(sway(own, (kind === ROAD ? 9 : 11) * (1 + 0.18 * turn), turn), 5), 12), 1).map((p) => [+p[0].toFixed(1), +p[1].toFixed(1), ...(p[2] === undefined ? [] : [p[2]])]);
        const straight = ruled(pts) + (unloop(L.curve(pts, 5), 12).length < L.curve(pts, 5).length ? 500 : 0);
        if (!best || straight < best.straight) best = { straight, pts };
      }
      lay(a, b, kind, best.pts);
    }
    i = e;
  }
}

// How they turned out ---------------------------------------------------------------
let all = 0;
for (const r of roads) {
  const f = r.fine;
  const long = f.slice(1).reduce((s, p, i) => s + gap(p, f[i]), 0);
  all += long;
  console.log(`${r.a} - ${r.b}`.padEnd(52), `${Math.round(long)} m`.padStart(7), ` ${(long / gap(f[0], f.at(-1))).toFixed(2)} times the straight way, longest straight ${Math.round(ruled(r.pts))} m`);
}
console.log(roads.length, 'pieces,', (all / 1000).toFixed(1), 'km');

// Places to rest: level, a few steps off the road, and looking out over the land. ------------
const laid = new Heightfield(roads.map(({ fine, ...r }) => r));
await laid.generate(() => {}, ranges);
// How steep they came out, and how deep they are cut or banked.
for (const { road, line } of laid.lanes) {
  let [steep, deep, at, where] = [0, 0, null, null];
  for (let i = 3; i < line.length; i++) {
    const far = Math.hypot(line[i][0] - line[i - 3][0], line[i][2] - line[i - 3][2]) || 1;
    const s = Math.abs(line[i][1] - line[i - 3][1]) / far;
    if (s > steep) [steep, where] = [s, line[i]];
    const d = line[i][1] - land.at(line[i][0], line[i][2]);
    if (Math.abs(d) > Math.abs(deep)) [deep, at] = [d, line[i]];
  }
  if (steep > 0.36 || Math.abs(deep) > 9) console.log('look at', `${road.a} - ${road.b}`.padEnd(48), 'steepest', steep.toFixed(2), 'at', where.map((v) => v.toFixed(0)).join().padEnd(14), deep > 0 ? 'bank' : 'cut', Math.abs(deep).toFixed(0), 'm at', at.map((v) => v.toFixed(0)).join());
}
const seats = [];
for (const { road, line } of laid.lanes)
  for (let i = 4; i < line.length - 4; i += 2)
    for (const side of [-1, 1]) {
      const [a, p, b] = [line[i - 1], line[i], line[i + 1]];
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      const out = (road.w + 6.6) * side;
      const [x, z] = [p[0] - ((b[2] - a[2]) / l) * out, p[2] + ((b[0] - a[0]) / l) * out];
      const y = laid.at(x, z);
      if (Math.abs(y - p[1]) > 1.1 || laid.vergeAt(x, z) < 4.6 || !(going(x, z) < 1e9) || laid.depthAt(x, z) > 0) continue;
      if ([...FLATS.slice(0, 7), ...SHRINES.filter((s) => !s.sky)].some((f) => Math.hypot(f.x - x, f.z - z) < (f.r ?? 0) + 95) || PADS.some((f) => Math.hypot(f[0] - x, f[1] - z) < 60)) continue;
      if (land.pillars.some((q) => Math.hypot(q.x - x, q.z - z) < q.r * 1.4 + 8)) continue;
      if (['ember', 'marsh', 'sand', 'ghost', 'blade', 'abyss'].includes(laid.biomeAt(x, z))) continue;
      let [rough, view] = [0, 0];
      for (let k = 0; k < 16; k++) {
        const [c, s] = [Math.cos((k * Math.PI) / 8), Math.sin((k * Math.PI) / 8)];
        rough = Math.max(rough, Math.abs(laid.at(x + c * 5.5, z + s * 5.5) - y));
        for (const r of [60, 130, 220]) view += clamp(y - laid.at(x + c * r, z + s * r), -20, 30) / 48;
      }
      if (rough > 1.5) continue;
      seats.push({ x, z, turn: Math.atan2(p[0] - x, p[2] - z), score: view - rough * 2.5 });
    }
const rests = [];
for (const s of seats.sort((p, q) => q.score - p.score)) if (rests.length < 34 && rests.every((q) => Math.hypot(q.x - s.x, q.z - s.z) > 360)) rests.push(s);
console.log('rests at', rests.map((r) => `${Math.round(r.x)},${Math.round(r.z)}`).join('  '));
rmSync(work, { recursive: true });
const quote = (s) => (s.includes("'") ? JSON.stringify(s) : `'${s}'`);
writeFileSync(join(root, 'src/world/roads.ts'), `import type { Road } from './layout';

/** Made by art/roads.mjs, which finds the easiest way over the land between the places. Change the plan there, not the points here. */
export const ROADS: Road[] = [
${roads.map((r) => `  { a: ${quote(r.a)}, b: ${quote(r.b)}, w: ${r.w}, steep: ${r.steep}, pts: ${JSON.stringify(r.pts)} },`).join('\n')}
];
/** Pavilions by the wayside, for the view: x, z, and the turn that faces the road. */
export const RESTS: [number, number, number][] = ${JSON.stringify(rests.map((r) => [+r.x.toFixed(1), +r.z.toFixed(1), +r.turn.toFixed(2)]))};
`);
