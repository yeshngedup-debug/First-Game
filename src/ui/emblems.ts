/**
 * Emblems for seals, tallies and titles, painted as brush strokes on a 1024 grid, y downwards.
 * A stroke is its greatest width, how the brush moves, and the points it passes through; a shape is an outline with the line a broad brush follows to fill it.
 */
type Way = 'press' | 'flick' | 'leaf' | 'ring';
type Stroke = [w: number, way: Way, pts: number[]] | [d: string, pts: number[], w: number];

const arc = (x: number, y: number, r: number, from: number, to: number, n = 14) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  }).flat();
const spot = (x: number, y: number, r: number): Stroke => [`M${x - r} ${y}a${r} ${r * 0.97} 0 1 0 ${r * 2} 0a${r} ${r * 1.02} 0 1 0 ${-r * 2} 0Z`, [x - r * 0.5, y, x + r * 0.5, y], r * 2.4];

const DRAWN: Record<string, Stroke[]> = {
  // The way: light and dark turning in one ring.
  dao: [
    [66, 'ring', arc(512, 512, 410, -80, 262, 24)],
    ['M512 162A350 350 0 0 1 512 862A175 175 0 0 1 512 512A175 175 0 0 0 512 162ZM460 687a52 52 0 1 0 104 0a52 52 0 1 0 -104 0Z', [512, 170, 700, 250, 780, 420, 740, 600, 620, 700, 440, 690], 420],
    spot(512, 337, 52),
  ],
  // A gourd that holds more than it should.
  bag: [
    [70, 'press', arc(512, 690, 240, -62, 242, 18)],
    [58, 'press', arc(512, 345, 138, 128, 412, 14)],
    [46, 'flick', [516, 214, 530, 150, 600, 84]],
    [54, 'press', [372, 484, 512, 498, 652, 478]],
    [40, 'flick', [626, 490, 742, 560, 724, 700, 770, 770]],
    [32, 'flick', [636, 480, 780, 496, 860, 610]],
    [40, 'leaf', [392, 620, 366, 710, 404, 812]],
  ],
  // The gate of a mountain sect: a tall bay between two lower ones, each under its own roof.
  sect: [
    [40, 'leaf', [392, 98, 512, 84, 632, 98]],
    [92, 'press', [238, 146, 322, 196, 512, 176, 702, 196, 786, 146]],
    [62, 'press', [386, 232, 382, 560, 376, 900]],
    [62, 'press', [638, 232, 642, 560, 648, 900]],
    [58, 'press', [392, 336, 512, 330, 632, 336]],
    [44, 'press', [398, 436, 512, 432, 626, 436]],
    [76, 'press', [32, 402, 104, 446, 220, 436, 350, 440]],
    [76, 'press', [992, 402, 920, 446, 804, 436, 674, 440]],
    [54, 'press', [140, 480, 138, 690, 132, 900]],
    [54, 'press', [884, 480, 886, 690, 892, 900]],
    [40, 'press', [150, 572, 256, 566, 368, 572]],
    [40, 'press', [656, 572, 768, 566, 874, 572]],
  ],
  // Two rings on one red thread.
  bonds: [
    [64, 'ring', arc(384, 440, 236, -40, 306, 18)],
    [64, 'ring', arc(640, 584, 236, 150, 496, 18)],
    [38, 'flick', [250, 640, 170, 740, 236, 850, 150, 950]],
    [38, 'flick', [776, 384, 850, 290, 790, 190, 870, 90]],
  ],
  // Peaks, a sun and a river.
  map: [
    [70, 'flick', [424, 168, 330, 390, 200, 570, 66, 716]],
    [86, 'flick', [424, 168, 500, 370, 600, 520, 716, 664]],
    [46, 'flick', [720, 392, 660, 490, 606, 540]],
    [70, 'flick', [720, 392, 806, 540, 964, 706]],
    [44, 'flick', [432, 300, 404, 420, 446, 540, 420, 640]],
    [32, 'flick', [724, 500, 704, 590, 736, 660]],
    [50, 'ring', [110, 850, 300, 806, 512, 866, 716, 814, 920, 862]],
    spot(812, 214, 66),
  ],
  // Beads on three wires.
  opts: [
    [42, 'press', [112, 266, 512, 256, 912, 264]],
    [42, 'press', [112, 518, 512, 508, 912, 516]],
    [42, 'press', [112, 770, 512, 760, 912, 768]],
    spot(344, 262, 92),
    spot(682, 512, 92),
    spot(454, 766, 92),
  ],
  // A banner raised.
  found: [
    [56, 'press', [330, 96, 326, 500, 320, 892]],
    ['M362 150C500 84 640 246 922 132L856 292L926 446C650 548 500 396 362 470Z', [362, 306, 560, 280, 720, 330, 920, 290], 440],
    [62, 'press', [130, 908, 330, 890, 560, 906]],
  ],
  // A coin.
  market: [
    [88, 'ring', arc(512, 512, 390, -110, 236, 24)],
    [56, 'press', [378, 384, 512, 376, 648, 382]],
    [56, 'press', [386, 384, 380, 512, 386, 644]],
    [56, 'press', [642, 384, 648, 512, 642, 644]],
    [56, 'press', [378, 644, 512, 650, 648, 642]],
  ],
  // The ten realms: breath, footing, core, the child within, the spirit abroad, the crack in space, three made one, the great wheel, the storm worn as a robe, and the sword through the clouds.
  void: [
    [58, 'ring', arc(512, 512, 408, -28, 118, 14)],
    [58, 'ring', arc(512, 512, 408, 152, 298, 14)],
    ['M842 120C700 300 640 420 560 560C480 690 350 800 180 906C290 740 350 640 430 500C520 350 660 220 842 120Z', [830, 132, 512, 520, 196, 890], 230],
    [34, 'flick', [600, 330, 540, 268, 552, 190, 500, 120]],
    [30, 'flick', [430, 520, 330, 498, 280, 420, 200, 408]],
    [34, 'flick', [470, 690, 540, 742, 536, 820, 600, 880]],
    [30, 'flick', [640, 440, 736, 480, 772, 566, 850, 590]],
  ],
  // Two swords that have met in a ring.
  duel: [
    [50, 'ring', arc(512, 512, 420, -60, 24, 12)],
    [50, 'ring', arc(512, 512, 420, 120, 204, 12)],
    [74, 'leaf', [812, 150, 620, 390, 440, 610, 330, 742]],
    [74, 'leaf', [212, 150, 404, 390, 584, 610, 694, 742]],
    [44, 'press', [236, 636, 310, 716, 420, 800]],
    [44, 'press', [788, 636, 714, 716, 604, 800]],
    [50, 'press', [322, 752, 270, 806, 214, 876]],
    [50, 'press', [702, 752, 754, 806, 810, 876]],
  ],
  // A brush that comes back to where it began, and goes on.
  again: [
    [76, 'ring', Array.from({ length: 34 }, (_, i) => { const a = -1.5 + i * 0.36, r = 430 - i * 11.4; return [512 + Math.cos(a) * r, 512 + Math.sin(a) * r]; }).flat()],
    spot(512, 520, 44),
  ],
  unity: [
    [52, 'ring', arc(512, 360, 226, 100, 440, 22)],
    [52, 'ring', arc(378, 610, 226, -20, 320, 22)],
    [52, 'ring', arc(646, 610, 226, 220, 560, 22)],
    spot(512, 524, 74),
  ],
  vast: [
    [56, 'ring', arc(512, 512, 232, -80, 262, 20)],
    spot(512, 512, 92),
    ...[0, 45, 90, 135, 180, 225, 270, 315].map((a): Stroke => {
      const [c, s] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)];
      return [a % 90 ? 50 : 74, 'flick', [512 + c * 290, 512 + s * 290, 512 + c * 380 - s * 16, 512 + s * 380 + c * 16, 512 + c * 480, 512 + s * 480]];
    }),
  ],
  storm: [
    ['M596 330L356 640L500 630L420 980L700 560L556 572L680 330Z', [600, 340, 500, 600, 440, 940], 210],
    [58, 'flick', [92, 420, 118, 262, 286, 232, 352, 320, 296, 392, 236, 352]],
    [58, 'flick', [300, 214, 396, 84, 590, 92, 656, 210]],
    [58, 'flick', [932, 440, 938, 288, 800, 206, 676, 262, 690, 356, 770, 352]],
    [36, 'flick', [180, 520, 170, 620, 104, 700]],
    [36, 'flick', [850, 540, 880, 640, 836, 740]],
  ],
  qi: [
    [66, 'press', [178, 872, 512, 932, 846, 872]],
    [84, 'flick', [512, 800, 416, 652, 606, 496, 436, 330, 548, 104]],
    [62, 'flick', [292, 764, 214, 650, 356, 532, 236, 404, 312, 262]],
    [62, 'flick', [732, 764, 654, 650, 796, 532, 676, 404, 752, 262]],
  ],
  base: [
    [92, 'press', [96, 872, 512, 860, 928, 872]],
    [84, 'press', [212, 706, 512, 696, 812, 706]],
    [78, 'press', [322, 548, 512, 540, 702, 548]],
    [104, 'flick', [516, 484, 420, 372, 566, 268, 498, 82]],
    [44, 'flick', [610, 476, 668, 392, 634, 312]],
  ],
  core: [
    [74, 'ring', arc(512, 512, 404, -60, 284, 24)],
    ['M512 344a168 166 0 1 0 2 0ZM430 470a96 96 0 0 1 90 -74a120 120 0 0 0 -90 74Z', [380, 512, 644, 512], 380],
    [44, 'flick', arc(512, 512, 276, 196, 276, 8)],
    [44, 'flick', arc(512, 512, 276, 16, 96, 8)],
  ],
  soul: [
    [46, 'ring', arc(512, 470, 400, 152, 392, 20)],
    spot(512, 322, 90),
    [80, 'press', [486, 446, 372, 520, 318, 650, 442, 738]],
    [80, 'press', [538, 446, 652, 520, 706, 650, 582, 738]],
    [84, 'flick', [176, 800, 372, 900, 610, 868, 776, 776]],
    [84, 'flick', [848, 800, 652, 900, 414, 868, 300, 812]],
  ],
  spirit: [
    [118, 'leaf', [372, 700, 500, 592, 606, 452, 640, 400]],
    [44, 'press', [612, 452, 672, 352, 612, 250, 700, 176]],
    [30, 'flick', [696, 178, 780, 176, 868, 214]],
    [128, 'flick', [540, 556, 376, 448, 252, 262, 74, 196]],
    [82, 'flick', [476, 612, 300, 548, 128, 410]],
    [116, 'flick', [590, 520, 716, 498, 846, 388, 976, 372]],
    [74, 'flick', [580, 580, 748, 606, 912, 540]],
    [42, 'flick', [410, 690, 330, 812, 236, 940]],
    [34, 'flick', [450, 672, 406, 812, 372, 956]],
  ],
  immortal: [
    ['M512 20L543 104L540 640L484 640L481 104Z', [512, 24, 512, 640], 110],
    ['M404 650Q452 628 512 640Q572 628 620 650Q596 706 548 694L512 716L476 694Q428 706 404 650Z', [408, 668, 512, 664, 616, 668], 130],
    [44, 'press', [512, 716, 512, 846]],
    spot(512, 872, 30),
    [30, 'flick', [514, 900, 566, 934, 528, 976, 580, 1016]],
    [54, 'flick', [70, 618, 150, 498, 282, 510, 330, 604, 236, 664, 190, 600]],
    [54, 'flick', [954, 452, 874, 332, 742, 344, 694, 438, 788, 498, 834, 434]],
    [38, 'flick', [92, 760, 210, 742, 344, 772]],
    [38, 'flick', [932, 610, 814, 592, 700, 622]],
  ],
  // Moon over still water.
  rest: [
    ['M602 96A340 340 0 1 0 846 604A290 290 0 0 1 602 96Z', [600, 110, 330, 300, 340, 560, 560, 710, 840, 610], 330],
    [48, 'ring', [130, 846, 330, 806, 540, 862, 720, 812, 900, 846]],
    [38, 'ring', [300, 950, 470, 922, 600, 956, 742, 930]],
  ],
  // A flame that has left its lamp.
  gone: [
    [92, 'flick', [540, 72, 446, 270, 284, 452, 270, 690, 452, 860, 672, 806, 752, 616, 664, 440, 590, 560]],
    [58, 'flick', [492, 452, 430, 610, 512, 716, 600, 650]],
    spot(782, 268, 32),
    spot(232, 300, 24),
    [36, 'flick', [420, 950, 540, 968, 700, 936]],
  ],
};

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bump = (t: number, at: number, wide: number) => Math.exp(-(((t - at) / wide) ** 2));
const LOAD: Record<Way, (t: number) => number> = {
  press: (t) => 0.72 + 0.3 * bump(t, 0.05, 0.1) + 0.26 * bump(t, 0.95, 0.08),
  flick: (t) => (0.86 + 0.18 * bump(t, 0.1, 0.12)) * (1 - t) ** 0.62 + 0.05,
  leaf: (t) => 0.1 + 0.9 * Math.sin(Math.PI * t ** 0.85) ** 0.75,
  ring: (t) => (0.62 + 0.38 * (1 - t) ** 1.4) * (1 - 0.82 * smooth(0.8, 1, t)),
};

/** The outline a brush leaves on its way through `p`, and the way it went. */
function sweep(w: number, way: Way, p: number[], seed: number): [string, string, number] {
  const n = p.length / 2;
  const at = (i: number) => {
    const k = Math.min(n - 1, Math.max(0, i));
    return [p[k * 2], p[k * 2 + 1]];
  };
  const line: number[][] = [];
  const each = Math.max(3, Math.ceil(34 / (n - 1)));
  for (let i = 0; i < n - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < each; k++) {
      const t = k / each;
      line.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
    }
  }
  line.push(at(n - 1));
  const m = line.length - 1;
  const rough = (i: number, side: number) => 1 + 0.07 * Math.sin(i * 1.7 + seed * 2.3 + side * 4) + 0.045 * Math.sin(i * 3.9 + seed + side * 9);
  const left: number[][] = [];
  const right: number[][] = [];
  for (let i = 0; i <= m; i++) {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(m, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [tx, ty] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const h = (w / 2) * LOAD[way](i / m);
    // The brush lands and leaves at a slant, so the ends are never square.
    const lean = way === 'leaf' ? 0 : h * 0.55 * (smooth(0.12, 0, i / m) - (way === 'press' ? smooth(0.9, 1, i / m) : 0));
    left.push([line[i][0] + ty * h * rough(i, 0) - tx * lean, line[i][1] - tx * h * rough(i, 0) - ty * lean]);
    right.push([line[i][0] - ty * h * rough(i, 1) + tx * lean * 0.4, line[i][1] + tx * h * rough(i, 1) + ty * lean * 0.4]);
  }
  const edge = [...left, ...right.reverse()];
  const mid = edge.map((q, i) => {
    const r = edge[(i + 1) % edge.length];
    return [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2];
  });
  const f = (v: number) => Math.round(v);
  const last = mid[mid.length - 1];
  return [`M${f(last[0])} ${f(last[1])}${edge.map((q, i) => `Q${f(q[0])} ${f(q[1])} ${f(mid[i][0])} ${f(mid[i][1])}`).join('')}Z`, line.map((q) => `${f(q[0])} ${f(q[1])}`).join(' '), w * 1.9];
}

const made: Record<string, [string, string, number][]> = {};
/** The strokes of an emblem in the order they are painted: outline, the line the brush follows, and how broad it must be to fill the outline. */
export const emblem = (id: string) => (made[id] ??= (DRAWN[id] ?? []).map((s, i) => (typeof s[0] === 'string' ? [s[0], (s[1] as number[]).join(' '), s[2] as number] : sweep(s[0], s[1] as Way, s[2] as number[], i + id.length))));
