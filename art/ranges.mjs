// Raises the mountain ranges and lets rain carve them:   node art/ranges.mjs [picture.png]
//   writes src/assets/ranges.bin, which src/world/heightfield.ts lays over the rolling plain.
//
// Ridge lines are drawn by hand in rings, range behind range, as on a scroll. Each lifts the land along it. Then water does what
// it does over an age of the world: it gathers, cuts valleys back into the slopes, and leaves spurs, long shoulders and a few
// sharp peaks between them. The method is the stream-power law, solved downstream first, with slopes that slump when too steep.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deflateSync, gzipSync } from 'node:zlib';

const root = resolve(import.meta.dirname, '..');
const { rolldown } = await import(pathToFileURL(createRequire(join(root, 'package.json')).resolve('rolldown')).href);
const work = mkdtempSync(join(tmpdir(), 'ranges-'));
writeFileSync(join(work, 'in.ts'), ['core/math', 'world/layout', 'world/roads', 'world/heightfield', 'world/ranges'].map((f) => `export * from ${JSON.stringify(join(root, 'src', f).replaceAll('\\', '/'))};`).join('\n'));
await (await rolldown({ input: join(work, 'in.ts'), platform: 'node' })).write({ file: join(work, 'out.mjs'), format: 'esm' });
const L = await import(pathToFileURL(join(work, 'out.mjs')).href);
const { HALF, SIZE, RIDGES, LINKS, ROADS, curve, ZONES, SHRINES, WATERS, FLOWS, PADS, LAKE, VILLAGE, SECT, TOWN, VOLCANO, NINEFIRES, RANGE_N: n, noise2, fbm, ridged, smooth, clamp, lerp, Rng, encodeRanges } = L;

/** Round these spots nothing is lifted: x, z, up to where the land stays as it was, and from where it may rise freely. */
const CALM = [
  [VILLAGE.x, VILLAGE.z, 120, 300], [SECT.x, SECT.z, 92, 190], [LAKE.x, LAKE.z, 200, 330], [TOWN.x, TOWN.z, 190, 340], [VOLCANO.x, VOLCANO.z, 170, 260], [NINEFIRES.x, NINEFIRES.z, 250, 390],
  ...Object.entries({ ghost: [170, 290], marsh: [190, 300], sand: [200, 310], sun: [190, 300], jade: [150, 260], peach: [120, 220], blade: [180, 290], heaven: [90, 240], roof: [170, 380], abyss: [230, 420], sea: [560, 720], azure: [120, 300], elder: [260, 430], gorge: [170, 330], aurora: [260, 430] })
    .map(([id, [a, b]]) => { const q = ZONES.find((z) => z.id === id); return [q.x, q.z, a, b]; }),
  ...PADS.map(([x, z, r]) => [x, z, r + 26, r + 120]),
  ...WATERS.filter((q) => !q.line && q.r < 60).map((q) => [q.x, q.z, q.r + 10, q.r + 110]),
  ...SHRINES.filter((q) => !q.sky).map((q) => [q.x, q.z, 40, 150]),
  [150, 772, 150, 260], [-806, 1152, 60, 170], [-690, 150, 40, 150], [610, 330, 40, 150], [40, -640, 40, 130], [520, -430, 40, 140], [700, -250, 60, 170], [-262, 448, 30, 120],
];

/**
 * Roads and rivers find their way between the mountains. Where a road has been laid already the mountains make room for it there;
 * so after moving a place, run art/roads.mjs, this, and art/roads.mjs once more.
 */
const LAID = ROADS.map((r) => curve(r.pts, 24));
const WAYS = [...LAID, ...LINKS.slice(0, 12), ...LINKS.slice(12).filter((l) => !LAID.some((r) => l.slice(1, -1).some((p) => r.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 260)))), ...WATERS.filter((q) => q.line).map((q) => q.line), ...FLOWS.map((q) => q.line)];

const G = SIZE / n;
const X = (i) => (i + 0.5) * G - HALF;
const all = n * n;
const rng = new Rng(31);
/** Math.hypot is ten times slower, and there are hundreds of millions of distances to measure. */
const len = (x, z) => Math.sqrt(x * x + z * z);

// What lifts the land ---------------------------------------------------------------
/** Points every few metres along a smooth line. */
const bend = (pts, step) => {
  const out = [];
  for (let s = 0; s < pts.length - 1; s++) {
    const [a, b, c, d] = [pts[Math.max(0, s - 1)], pts[s], pts[s + 1], pts[Math.min(pts.length - 1, s + 2)]];
    const k = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let q = 0; q < k; q++) {
      const t = q / k;
      out.push([0, 1, 2].map((i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t)));
    }
  }
  out.push(pts.at(-1));
  return out;
};
/** Raises or lowers every range at once. */
const TALL = +(process.env.TALL ?? 1.4);
const lift = new Float32Array(all);
const summits = [];
RIDGES.forEach(({ w, pts }, r) => {
  const line = bend(pts, 26);
  // A crest rises to summits and sinks to saddles.
  let run = 0;
  line.forEach((p, i) => {
    if (i) run += Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]);
    const swell = noise2(run * 0.0052 + r * 7.3, r * 3.1) * 0.6 + noise2(run * 0.0117 + r * 2.7, r + 40) * 0.4;
    const end = smooth(0, 0.16, Math.min(i, line.length - 1 - i) / line.length);
    p[3] = p[2] * (0.8 + 0.42 * swell + 0.3 * Math.max(0, swell) ** 2) * (0.45 + 0.55 * end);
  });
  // A few summits stand far above the rest, sharp as teeth.
  for (let i = Math.floor(rng.range(4, 9)); i < line.length - 4; i += Math.floor(rng.range(11, 22))) summits.push([line[i][0] + rng.range(-24, 24), line[i][1] + rng.range(-24, 24), line[i][2] * rng.range(0.3, 0.62), w * rng.range(0.34, 0.5)]);
  const most = w * 1.5;
  const [x0, x1] = [Math.min(...line.map((p) => p[0])) - most, Math.max(...line.map((p) => p[0])) + most];
  const [z0, z1] = [Math.min(...line.map((p) => p[1])) - most, Math.max(...line.map((p) => p[1])) + most];
  const I = (v) => clamp(Math.floor((v + HALF) / G), 0, n - 1);
  for (let j = I(z0); j <= I(z1); j++)
    for (let i = I(x0); i <= I(x1); i++) {
      // Spurs reach out unevenly to both sides.
      const x = X(i) + fbm(X(i) * 0.0042 + 5, X(j) * 0.0042, 3) * w * 0.62;
      const z = X(j) + fbm(X(i) * 0.0042, X(j) * 0.0042 + 60, 3) * w * 0.62;
      let best = 0;
      for (let s = 0; s < line.length - 1; s++) {
        const [a, b] = [line[s], line[s + 1]];
        const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
        const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1));
        const d = len(x - a[0] - dx * t, z - a[1] - dz * t) / w;
        if (d >= 1) continue;
        best = Math.max(best, lerp(a[3], b[3], t) * (1 - d) ** 1.15);
      }
      const k = j * n + i;
      // Where ranges meet they join instead of piling up.
      const [hi, lo] = best > lift[k] ? [best, lift[k]] : [lift[k], best];
      lift[k] = hi + lo * lo / (hi + 1) * 0.22;
    }
});
for (const [x, z, y, r] of summits)
  for (let j = clamp(Math.floor((z - r + HALF) / G), 0, n - 1); j <= clamp(Math.floor((z + r + HALF) / G), 0, n - 1); j++)
    for (let i = clamp(Math.floor((x - r + HALF) / G), 0, n - 1); i <= clamp(Math.floor((x + r + HALF) / G), 0, n - 1); i++) lift[j * n + i] += y * Math.max(0, 1 - len(X(i) - x, X(j) - z) / r) ** 1.25;
// Between the ranges the land is hills and dales, higher and lower by turns, outside the heartland.
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
  const [x, z] = [X(i), X(j)];
  const out = len(x, z);
  lift[j * n + i] += (18 + 118 * smooth(-0.12, 0.5, fbm(x * 0.0024 + 3, z * 0.0024 + 7, 3))) * smooth(880, 1280, out + fbm(x * 0.004, z * 0.004 + 30, 2) * 260);
}
/** Where people, waters and roads are, the land stays as it was. */
const calm = new Float32Array(all).fill(1);
/** Every straight piece of every way, so far-off ones can be passed over at a glance. */
const pieces = WAYS.flatMap((line) => line.slice(1).map((b, i) => [line[i], b]));
for (let j = 0; j < n; j++)
  for (let i = 0; i < n; i++) {
    const [x, z] = [X(i), X(j)];
    let k = 1;
    const ragged = noise2(x * 0.013, z * 0.013) * 22;
    // Valleys open into meadows here and draw together there.
    const vale = Math.max(0, noise2(x * 0.0046 + 8, z * 0.0046)) * 120;
    for (const [cx, cz, a, b] of CALM) {
      if (Math.abs(x - cx) > b + 24 || Math.abs(z - cz) > b + 24) continue;
      const d = len(x - cx, z - cz) + ragged;
      if (d < b) k = Math.min(k, smooth(a, b, d));
    }
    for (const [a, b] of pieces) {
      if (x < Math.min(a[0], b[0]) - 294 || x > Math.max(a[0], b[0]) + 294 || z < Math.min(a[1], b[1]) - 294 || z > Math.max(a[1], b[1]) + 294) continue;
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1));
      const d = len(x - a[0] - dx * t, z - a[1] - dz * t) + ragged - vale;
      // A road finds its pass; the pass need not be flat.
      if (d < 150) k = Math.min(k, 0.1 + 0.9 * smooth(18, 150, d));
    }
    // Out over the edge nothing is lifted.
    k *= smooth(HALF - 40, HALF - 260, Math.max(Math.abs(x), Math.abs(z)));
    calm[j * n + i] = k;
  }
for (let k = 0; k < all; k++) lift[k] *= calm[k] * TALL;

// What wears it down ------------------------------------------------------------------
const h = new Float32Array(all);
const hard = new Float32Array(all);
for (let k = 0; k < all; k++) {
  const [x, z] = [X(k % n), X(Math.floor(k / n))];
  // Some rock is harder than the rest and stands out as walls and teeth.
  hard[k] = clamp(1 + fbm(x * 0.011, z * 0.011 + 90, 3) * 1.5, 0.45, 1.8);
  h[k] = lift[k] * (0.35 + 0.25 * ridged(x * 0.006, z * 0.006, 3)) + (lift[k] > 0.6 ? rng.next() * 1.5 : 0);
}
const K = +(process.env.K ?? 0.016);
const STEEP = +(process.env.STEEP ?? 1.72);
const RATE = 0.0101;
/** An age of rain on a grid of n by n squares, G metres each. Changes h. Lifted land never reaches the rim of the grid. */
function wear(n, G, h, lift, hard, turns) {
  const all = n * n;
  const EPS = 0.02;
  const TOP = 90000;
  const OFF = Int32Array.of(1, -1, n, -n, n + 1, n - 1, 1 - n, -1 - n);
  const GAP = Float64Array.of(G, G, G, G, G * Math.SQRT2, G * Math.SQRT2, G * Math.SQRT2, G * Math.SQRT2);
  const [head, next, to, order] = [new Int32Array(TOP), new Int32Array(all), new Int32Array(all), new Int32Array(all)];
  const [wet, far, area, limit] = [new Float32Array(all), new Float32Array(all), new Float32Array(all), new Float32Array(all)];
  const seen = new Uint8Array(all).fill(2);
  const live = Int32Array.from({ length: all }, (_, k) => k).filter((k) => lift[k] > 0.6);
  for (const k of live) seen[k] = 0;
  for (let k = 0; k < all; k++) if (seen[k] === 2) h[k] = 0;
  // Water leaves where the lifted land ends.
  const brink = live.filter((k) => seen[k + 1] === 2 || seen[k - 1] === 2 || seen[k + n] === 2 || seen[k - n] === 2);
  // How steep a slope may stand: hard rock steeper than soft, and the greatest ranges steepest of all.
  for (const k of live) limit[k] = lerp(0.82, 1.7, smooth(0.7, 1.7, hard[k])) * STEEP * (1 + 0.5 * smooth(330, 640, lift[k]));
  /** Finds which way every spot drains. Hollows fill until they spill. The lowest come first in `order`. */
  const drain = () => {
    head.fill(-1);
    for (let q = 0; q < live.length; q++) seen[live[q]] = 0;
    let count = 0;
    let low = TOP;
    for (let q = 0; q < brink.length; q++) {
      const k = brink[q];
      wet[k] = Math.max(h[k], EPS);
      seen[k] = 1;
      const b = Math.min(TOP - 1, (wet[k] / EPS) | 0);
      next[k] = head[b];
      head[b] = k;
      if (b < low) low = b;
    }
    for (let b = low; b < TOP; b++) {
      let k;
      while ((k = head[b]) >= 0) {
        head[b] = next[k];
        order[count++] = k;
        const y = wet[k];
        let [best, steep, gap] = [k, 0, G];
        for (let q = 0; q < 8; q++) {
          const m = k + OFF[q];
          if (seen[m] === 0) {
            seen[m] = 1;
            const w = Math.max(h[m], y + EPS * 1.01);
            wet[m] = w;
            const c = Math.min(TOP - 1, (w / EPS) | 0);
            next[m] = head[c];
            head[c] = m;
          } else {
            const s = (y - wet[m]) / GAP[q];
            if (s > steep) { best = m; steep = s; gap = GAP[q]; }
          }
        }
        to[k] = best;
        far[k] = gap;
      }
    }
    return count;
  };
  for (let t = 0; t < turns; t++) {
    const m = drain();
    for (let q = 0; q < m; q++) area[order[q]] = G * G;
    for (let q = m - 1; q >= 0; q--) { const k = order[q]; if (to[k] !== k) area[to[k]] += area[k]; }
    for (let q = 0; q < m; q++) {
      const k = order[q];
      h[k] += lift[k] * RATE;
      if (to[k] === k) continue;
      const f = ((K / hard[k]) * Math.sqrt(area[k])) / far[k];
      // What stands too steep above the way its water takes comes down at once.
      h[k] = Math.min((h[k] + f * h[to[k]]) / (1 + f), h[to[k]] + limit[k] * far[k]);
    }
    // Sideways it slumps by and by.
    for (let pass = 0; pass < 2; pass++) for (let q = 0; q < live.length; q++) {
      const k = live[q];
      for (let o = 0; o < 4; o++) {
        const over = h[k] - h[k + OFF[o]] - limit[k] * G * 1.1;
        if (over > 0) { h[k] -= over * 0.24; h[k + OFF[o]] += over * 0.24; }
      }
    }
  }
}
// The great valleys find their places on a grid half as fine, four times as quickly. The spurs and gullies come after.
const TURNS = +(process.env.TURNS ?? 170);
{
  const m = n / 2;
  const half = (a) => Float32Array.from({ length: m * m }, (_, k) => { const o = Math.floor(k / m) * 2 * n + (k % m) * 2; return (a[o] + a[o + 1] + a[o + n] + a[o + n + 1]) / 4; });
  const c = half(h);
  wear(m, G * 2, c, half(lift), half(hard), Math.round(TURNS * 0.72));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [x, z] = [clamp((i - 0.5) / 2, 0, m - 1.001), clamp((j - 0.5) / 2, 0, m - 1.001)];
    const [a, b, u, v] = [x | 0, z | 0, x % 1, z % 1];
    const y = lerp(lerp(c[b * m + a], c[b * m + a + 1], u), lerp(c[b * m + m + a], c[b * m + m + a + 1], u), v);
    h[j * n + i] = y + (lift[j * n + i] > 0.6 ? rng.next() * 1.5 : 0);
  }
  wear(n, G, h, lift, hard, Math.round(TURNS * 0.28));
  // The very highest are held back a little, so none dwarfs its neighbours.
  for (let k = 0; k < all; k++) if (h[k] > 640) h[k] = 640 + (h[k] - 640) * 0.62;
}
// How it turned out -------------------------------------------------------------------
let [top, mean] = [0, 0];
let [a, b] = [0, 0];
for (let k = 0; k < all; k++) { top = Math.max(top, h[k]); if (lift[k] > 60) { mean++; a += h[k]; b += lift[k]; } }
console.log('highest', top.toFixed(0), 'lifted cells', mean, 'height kept', (a / b).toFixed(2));
for (const { name, pts } of RIDGES) {
  const s = bend(pts, 26).map((p) => { let m = 0; for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) m = Math.max(m, h[clamp(Math.floor((p[1] + HALF) / G) + j, 0, n - 1) * n + clamp(Math.floor((p[0] + HALF) / G) + i, 0, n - 1)]); return m; });
  console.log(name.padEnd(26), 'drawn', Math.max(...pts.map((p) => p[2])), ' stands', Math.max(...s).toFixed(0), 'saddle', Math.min(...s.slice(4, -4)).toFixed(0));
}
const file = encodeRanges(h);
const packed = gzipSync(file, { level: 9 });
writeFileSync(process.env.OUT ?? join(root, 'src/assets/ranges.bin'), packed);
console.log('ranges.bin', (packed.length / 1024).toFixed(0), 'KB');
{
  const [bins, c] = [new Array(8).fill(0), [0]];
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; if (h[k] < 90) continue; bins[Math.min(7, Math.floor(Math.hypot(h[k + 1] - h[k - 1], h[k + n] - h[k - n]) / (2 * G) / 0.3))]++; c[0]++; }
  console.log('slopes of the high ground, share per 0.3:', bins.map((b) => ((b / c[0]) * 100).toFixed(0)).join(' '));
}
rmSync(work, { recursive: true });

// A picture to judge it by --------------------------------------------------------------
if (process.argv[2]) {
  const px = Buffer.alloc(all * 3);
  const mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i;
    const gx = (h[j * n + Math.min(n - 1, i + 1)] - h[j * n + Math.max(0, i - 1)]) / (2 * G);
    const gz = (h[Math.min(n - 1, j + 1) * n + i] - h[Math.max(0, j - 1) * n + i]) / (2 * G);
    const l = Math.hypot(gx, gz, 1);
    const lit = clamp((-gx * -0.6 + -gz * -0.6 + 0.62) / l, 0, 1);
    const y = h[k];
    let c = mix([206, 196, 148], [92, 140, 96], smooth(2, 60, y));
    c = mix(c, [58, 116, 110], smooth(90, 260, y));
    c = mix(c, [70, 104, 140], smooth(260, 460, y));
    c = mix(c, [240, 244, 246], smooth(480, 640, y));
    c = c.map((v) => v * (0.35 + 0.9 * lit));
    px[k * 3] = clamp(c[0], 0, 255); px[k * 3 + 1] = clamp(c[1], 0, 255); px[k * 3 + 2] = clamp(c[2], 0, 255);
  }
  const dot = (x, z, col, r = 1) => { const [i, j] = [Math.round((x + HALF) / G), Math.round((z + HALF) / G)]; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (i + a >= 0 && j + b >= 0 && i + a < n && j + b < n) px.set(col, ((j + b) * n + i + a) * 3); };
  for (const q of ZONES) for (let a = 0; a < 6.28; a += 9 / q.r) dot(q.x + Math.cos(a) * q.r, q.z + Math.sin(a) * q.r, [200, 40, 40], 0);
  for (const line of LINKS) for (const p of bend(line.map(([x, z]) => [x, z, 0]), 9)) dot(p[0], p[1], [250, 236, 180], 0);
  for (const q of SHRINES) dot(q.x, q.z, [255, 80, 200], 1);
  const crcT = new Uint32Array(256).map((_, c) => { for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const chunk = (type, data) => { const o = Buffer.alloc(12 + data.length); o.writeUInt32BE(data.length, 0); o.write(type, 4); data.copy(o, 8); let c = 0xffffffff; for (let i = 4; i < 8 + data.length; i++) c = crcT[(c ^ o[i]) & 255] ^ (c >>> 8); o.writeUInt32BE((c ^ 0xffffffff) >>> 0, 8 + data.length); return o; };
  const raw = Buffer.alloc((n * 3 + 1) * n);
  for (let j = 0; j < n; j++) px.copy(raw, j * (n * 3 + 1) + 1, j * n * 3, (j + 1) * n * 3);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 2;
  writeFileSync(process.argv[2], Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
