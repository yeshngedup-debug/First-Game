import * as THREE from 'three';
import type { Creature } from '../world/models';

/** The eight who can walk the path (four brothers, four sisters), the fallen immortal, the four companions, two disciples of the sect, and the people of the towns. */
const PEOPLE = ['cloud', 'night', 'blade', 'tiger', 'sister', 'ember', 'moon', 'falcon', 'demon', 'shen', 'lin', 'bai', 'yan', 'novice', 'maid', 'farmer', 'smith', 'trader', 'maiden', 'elder', 'merchant', 'child', 'corpse', 'bride'] as const;
export type FigureId = (typeof PEOPLE)[number];
/** Sculpted people made by art/hero.py, art/folk.py, art/heroes.py and art/townsfolk.py. Null until loaded, or for good if the file is unusable. */
/** Those who live in the towns. They are fetched after the title is up. */
export const TOWNSFOLK: FigureId[] = ['farmer', 'smith', 'trader', 'maiden', 'elder', 'merchant', 'child'];
export const FIGURES = Object.fromEntries(PEOPLE.map((k) => [k, null])) as Record<FigureId, Creature | null>;
/** Those built as women: they stand, walk and sit in their own way. */
export const WOMEN: ReadonlySet<FigureId> = new Set(['sister', 'ember', 'moon', 'falcon', 'shen', 'lin', 'maid', 'trader', 'bride']);

// Where things sit on the face, in millimetres from the middle of the sheet: x outwards, y up. The sculpted heads keep to the same points.
const EYE_X = 35;
const EYE_Y = -9;
const NOSE_TIP = -43;
const NOSE_BASE = -51;
const MOUTH = -73.5;
const UNDER_LIP = -88;
const CHIN = -105;
const THIRD_EYE = 36;
/** The sheet is a square this wide, and its middle lies this far under the zero of the measures above. */
const SHEET = 180;
const DROP = 20;
const PIXELS = 1024;

type Pt = [number, number];
interface Features {
  /** Eye: half its length, how far the lid stands over the middle and the lower lid hangs under it, how far the outer corner climbs. */
  long: number;
  up: number;
  down: number;
  tilt: number;
  /** Iris: radius, then colour at the rim, in the body, and in the bright crescent at the bottom. */
  round: number;
  iris: [rim: string, body: string, glow: string];
  slit?: boolean;
  /** Lashes: weight of the line, how far it is swept out past the corner, and the colour washed over the outer lid. */
  lash: number;
  wing: number;
  wash: string;
  washed: number;
  /** Brow: height at the nose, at a third and two thirds of its length, and at the tip; how thick; how long past the eye. */
  brow: [nose: number, third: number, corner: number, tip: number];
  thick: number;
  reach: number;
  hair: string;
  /** Mouth: half its width, height of the upper and the lower lip, how far the corners rise, colour of the two and how strongly it shows. */
  mouth: number;
  lips: [number, number];
  smile: number;
  lip: [upper: string, lower: string];
  tint: number;
  /** Skin: tone of the soft shades, of the lights, and how much colour the cheeks have and how hollow they are. */
  shade: string;
  light: string;
  blush: number;
  gaunt: number;
  mark?: 'eye';
  /** A small painting in cinnabar or powder on the brow, and its colour. */
  flower?: [kind: 'lotus' | 'plum' | 'drop' | 'flame', colour: string];
  /** Single lashes that stand out at the outer end. */
  flutter?: number;
  /** How much of the modelling shade is left out, for a face as smooth as porcelain. */
  fair?: number;
  /** What the years have drawn on it, from 0 to 1. */
  years?: number;
  /** How dense a short beard is, from 0 to 1. */
  beard?: number;
  /** What has run from the eyes and dried there. */
  tears?: string;
}
const FACES: Record<FigureId, Features> = {
  // Serene: the lid hangs low over a calm grey-amber eye, brows are level with a soft arch, and the mouth begins to smile.
  cloud: { long: 18, up: 5.5, down: 6.5, tilt: 2.5, round: 7.9, iris: ['#28201a', '#6e5d4c', '#c8b592'], lash: 2.6, wing: 0.3, wash: '158,92,88', washed: 0.28, brow: [11.4, 14.8, 18.2, 16.8], thick: 5.8, reach: 23, hair: '#2d2729', mouth: 21.5, lips: [4.8, 7.3], smile: 1.2, lip: ['#ab5c60', '#d88a8c'], tint: 0.8, shade: '200,144,148', light: '255,250,246', blush: 0.05, gaunt: 0 },
  // Earnest and warm: open, dark brown eyes under thick straight brows, and a full lower lip.
  night: { long: 17.5, up: 7.7, down: 7.5, tilt: 1.2, round: 8.2, iris: ['#1a0f0c', '#4f2c1c', '#a8663a'], lash: 2.8, wing: 0.15, wash: '156,88,70', washed: 0.25, brow: [12.2, 15, 18.8, 19.2], thick: 7.6, reach: 23, hair: '#241c1c', mouth: 20.5, lips: [4.9, 7.9], smile: 0.6, lip: ['#a2524f', '#d27d7a'], tint: 0.8, shade: '194,134,128', light: '255,246,236', blush: 0.06, gaunt: 0 },
  // Cold and sharp: narrow, lifted, steel-blue eyes; brows low at the nose, steep, with a corner; a long thin mouth.
  blade: { long: 18.5, up: 4, down: 5, tilt: 4.5, round: 7.7, iris: ['#1a2230', '#5f7d99', '#bcd6e6'], lash: 2.3, wing: 0.45, wash: '134,90,98', washed: 0.32, brow: [8.4, 12.2, 21.4, 19.8], thick: 6.3, reach: 23.5, hair: '#23232a', mouth: 22, lips: [3.7, 5.8], smile: -0.8, lip: ['#985558', '#c27f80'], tint: 0.72, shade: '180,130,134', light: '255,250,248', blush: 0, gaunt: 0.4 },
  // Beautiful and dangerous: slit red eyes in fine wine-dark liner, long high arched brows, wine-dark lips paling outwards.
  demon: { long: 18.5, up: 5, down: 5.5, tilt: 6, round: 7.8, iris: ['#2b0308', '#a5121c', '#ff7a4a'], slit: true, lash: 2.5, wing: 0.85, wash: '132,22,46', washed: 0.55, brow: [10.2, 16.8, 23.8, 22.4], thick: 4.7, reach: 24, hair: '#2a171f', mouth: 19.5, lips: [5.3, 7.4], smile: 0.6, lip: ['#7c2036', '#a8465a'], tint: 0.88, shade: '146,118,172', light: '254,252,255', blush: 0.04, gaunt: 0.4, mark: 'eye' },
  // Bright and fearless: large, clear eyes of russet under lively brows, and lips the colour of her sash.
  sister: { fair: 0.45, long: 18, up: 9.2, down: 8, tilt: 3.4, round: 9.8, iris: ['#1f0f0c', '#74402c', '#e09a62'], lash: 3.1, wing: 0.62, wash: '196,74,78', washed: 0.36, brow: [11.2, 14.8, 18.2, 15], thick: 5.2, reach: 22, hair: '#2c2022', mouth: 16.8, lips: [5.1, 7.3], smile: 1.3, lip: ['#b42e40', '#e0606e'], tint: 0.96, shade: '218,146,142', light: '255,250,246', blush: 0.15, gaunt: 0, flower: ['plum', '#d23a48'], flutter: 5 },
  // A fighter with his fists: golden eyes, wide awake, under heavy brows with a kink; a broad mouth that likes a challenge.
  tiger: { long: 17.8, up: 6.6, down: 6.6, tilt: 3, round: 8.1, iris: ['#2c1604', '#b4761c', '#ffe08a'], lash: 2.6, wing: 0.25, wash: '160,84,54', washed: 0.28, brow: [9.6, 14.2, 21, 18.2], thick: 8, reach: 23.5, hair: '#2a1d18', mouth: 22.4, lips: [4.3, 7], smile: 1.6, lip: ['#9c5146', '#c67c6c'], tint: 0.76, shade: '184,122,98', light: '255,240,222', blush: 0.06, gaunt: 0.12, flower: ['flame', '#c8462c'] },
  // Fire in silk: long, swept-up eyes of amber in red and gold liner, high arched brows, lips of vermilion that know something.
  ember: { fair: 0.45, long: 19, up: 8.4, down: 7.4, tilt: 5, round: 9.5, iris: ['#300c04', '#b4481c', '#ffc46a'], lash: 3.2, wing: 0.95, wash: '214,62,40', washed: 0.5, brow: [10.4, 15.4, 20.4, 17], thick: 4.6, reach: 23, hair: '#2a1614', mouth: 17, lips: [5.5, 7.9], smile: 1.5, lip: ['#b01c22', '#e8483e'], tint: 1, shade: '214,140,130', light: '255,249,242', blush: 0.13, gaunt: 0, flower: ['flame', '#e04a24'], flutter: 6 },
  // Moonlight: pale violet eyes under silver lashes and brows, half lowered as if she listened to something far away.
  moon: { fair: 0.55, long: 18.4, up: 7.6, down: 7.8, tilt: 2.2, round: 9.8, iris: ['#1e1c44', '#7a78c8', '#dcdcff'], lash: 2.7, wing: 0.55, wash: '134,120,190', washed: 0.36, brow: [12, 14.8, 16.8, 13.8], thick: 4.3, reach: 21.8, hair: '#8f93aa', mouth: 15.8, lips: [4.8, 7], smile: 0.4, lip: ['#a8566e', '#d88a9c'], tint: 0.88, shade: '190,154,178', light: '253,252,255', blush: 0.12, gaunt: 0, flower: ['drop', '#7f8ae0'], flutter: 5 },
  // An archer's look: clear teal eyes, wide and steady, straight quick brows, and a mouth on the edge of a grin.
  falcon: { fair: 0.35, long: 17.6, up: 8.4, down: 7.2, tilt: 3.2, round: 9.4, iris: ['#0c2422', '#22887c', '#a4f4d4'], lash: 2.8, wing: 0.4, wash: '186,104,70', washed: 0.28, brow: [11, 14.4, 18.8, 16.6], thick: 5.7, reach: 22.4, hair: '#3a261c', mouth: 17.6, lips: [4.7, 7], smile: 1.4, lip: ['#a84a42', '#d87e6e'], tint: 0.86, shade: '206,138,114', light: '255,244,228', blush: 0.16, gaunt: 0, flutter: 3 },
  // Gentle: round, moist green eyes that smile first, soft low arched brows, a small full mouth.
  shen: { fair: 0.5, long: 17.8, up: 9.4, down: 8.2, tilt: 1.8, round: 10, iris: ['#17201a', '#44765a', '#b6e0a4'], lash: 2.8, wing: 0.42, wash: '204,112,102', washed: 0.32, brow: [12.6, 15.4, 17, 13.6], thick: 5, reach: 21.5, hair: '#3a2c28', mouth: 16, lips: [5, 7.4], smile: 1.8, lip: ['#b84e54', '#e4838a'], tint: 0.92, shade: '222,150,140', light: '255,250,244', blush: 0.18, gaunt: 0, flower: ['lotus', '#d8504e'], flutter: 4 },
  // Cold as her lake: long narrow eyes of ice blue lined in slate, thin level brows, pale lips that do not smile.
  lin: { fair: 0.4, long: 18.8, up: 7.8, down: 7, tilt: 4.2, round: 9.3, iris: ['#141c34', '#4c78c4', '#c4e4ff'], lash: 2.9, wing: 0.8, wash: '104,112,168', washed: 0.38, brow: [10.8, 14, 18, 16], thick: 4.6, reach: 22.5, hair: '#23263a', mouth: 16.4, lips: [4.5, 6.6], smile: -0.2, lip: ['#a8485e', '#d47e92'], tint: 0.88, shade: '184,146,164', light: '252,252,255', blush: 0.08, gaunt: 0.05, flower: ['drop', '#5a8ee0'], flutter: 5 },
  // Open and sun-browned: wide amber eyes with laughter in them, thick brows, a broad easy mouth.
  bai: { long: 17.6, up: 7.6, down: 7, tilt: 1.6, round: 8.3, iris: ['#2a1608', '#a06a24', '#ffd884'], lash: 2.4, wing: 0.1, wash: '170,96,64', washed: 0.22, brow: [12.4, 15.6, 19.4, 18.4], thick: 7, reach: 23, hair: '#3e2a1e', mouth: 22.5, lips: [4.4, 7], smile: 2, lip: ['#a4584a', '#cf8674'], tint: 0.72, shade: '190,126,100', light: '255,240,220', blush: 0.09, gaunt: 0 },
  // Haunted: heavy-lidded eyes of dull ember, dark round the rims; ragged low brows, a crooked mouth.
  yan: { long: 18.4, up: 5.2, down: 5.6, tilt: 4.8, round: 8, iris: ['#260408', '#b02c34', '#ff9a72'], lash: 2.8, wing: 0.6, wash: '122,40,56', washed: 0.5, brow: [8.8, 13.4, 21.6, 18.6], thick: 6.6, reach: 23.5, hair: '#34141a', mouth: 21, lips: [4, 6], smile: 0.4, lip: ['#8e424a', '#b86a70'], tint: 0.78, shade: '172,118,122', light: '255,246,240', blush: 0, gaunt: 0.7, flower: ['flame', '#c8343e'] },
  // A disciple, twenty and in earnest.
  novice: { long: 17.2, up: 7.2, down: 7, tilt: 1.6, round: 8.1, iris: ['#1a1210', '#54443c', '#a88c74'], lash: 2.4, wing: 0.1, wash: '158,92,80', washed: 0.22, brow: [11.8, 14.8, 18.4, 18], thick: 6.4, reach: 22.5, hair: '#28211f', mouth: 20, lips: [4.6, 7.2], smile: 0.6, lip: ['#a65852', '#d08480'], tint: 0.76, shade: '196,138,130', light: '255,248,240', blush: 0.08, gaunt: 0 },
  maid: { fair: 0.45, long: 17.6, up: 8.8, down: 7.8, tilt: 2.4, round: 9.6, iris: ['#1a1414', '#5c4a52', '#b8a0aa'], lash: 2.7, wing: 0.4, wash: '196,108,108', washed: 0.3, brow: [12, 15, 17.4, 14.4], thick: 4.9, reach: 21.8, hair: '#2a2226', mouth: 16.2, lips: [4.8, 7], smile: 1.1, lip: ['#b04e5a', '#dc8088'], tint: 0.88, shade: '214,148,146', light: '255,250,248', blush: 0.13, gaunt: 0, flutter: 3 },
  // The people of the towns. A man of the fields: small friendly eyes, thick level brows, a broad mouth.
  farmer: { long: 16.8, up: 6.4, down: 6.2, tilt: 0.2, round: 7.8, iris: ['#1a110c', '#4a3122', '#94704c'], lash: 2.1, wing: 0, wash: '140,80,56', washed: 0.22, brow: [12.2, 14.8, 17.4, 15.6], thick: 7.4, reach: 22.5, hair: '#251c19', mouth: 22.8, lips: [4.2, 6.6], smile: 3, lip: ['#9c5c4c', '#bf7f6c'], tint: 0.62, shade: '168,108,80', light: '255,232,204', blush: 0.12, gaunt: 0.3, years: 0.5 },
  smith: { long: 16.4, up: 6.2, down: 6, tilt: 0.8, round: 7.7, iris: ['#170f0b', '#43291c', '#8f6440'], lash: 2.2, wing: 0, wash: '136,76,54', washed: 0.24, brow: [10.6, 13.6, 17.8, 17.2], thick: 8.4, reach: 23, hair: '#211917', mouth: 22, lips: [4.2, 6.8], smile: 1.4, lip: ['#96584a', '#b97a68'], tint: 0.6, shade: '162,102,76', light: '255,230,200', blush: 0.1, gaunt: 0.15, years: 0.3, beard: 0.85 },
  maiden: { fair: 0.5, long: 17.8, up: 9.2, down: 8, tilt: 2, round: 9.9, iris: ['#1e1410', '#6a4632', '#cf9c68'], lash: 2.8, wing: 0.42, wash: '214,112,108', washed: 0.32, brow: [12.4, 15.4, 17.2, 13.8], thick: 4.6, reach: 21.4, hair: '#33282a', mouth: 16.2, lips: [5, 7.3], smile: 1.9, lip: ['#bc4a52', '#ea868a'], tint: 0.94, shade: '220,148,140', light: '255,250,245', blush: 0.2, gaunt: 0, flower: ['plum', '#cf4650'], flutter: 4 },
  trader: { fair: 0.4, long: 17.2, up: 8.2, down: 7.4, tilt: 1.8, round: 9.2, iris: ['#1c1210', '#5a3a2a', '#b08058'], lash: 2.6, wing: 0.3, wash: '196,104,92', washed: 0.28, brow: [12.2, 15, 17.2, 14], thick: 5, reach: 21.6, hair: '#2a2120', mouth: 17.6, lips: [4.9, 7.2], smile: 1.9, lip: ['#b04c4c', '#da8078'], tint: 0.86, shade: '212,146,130', light: '255,248,240', blush: 0.17, gaunt: 0, flutter: 2 },
  // Seventy summers: white brows that hang at the ends, and eyes nearly closed with smiling.
  elder: { long: 16.4, up: 5, down: 5.6, tilt: -1, round: 7.4, iris: ['#2a2422', '#6a5a4c', '#b8a68c'], lash: 1.7, wing: 0, wash: '150,92,76', washed: 0.25, brow: [11.8, 15, 17, 12.4], thick: 7.2, reach: 25, hair: '#cfc9c0', mouth: 21, lips: [3.4, 5.6], smile: 1.8, lip: ['#a3665c', '#c28c80'], tint: 0.55, shade: '176,118,94', light: '255,240,222', blush: 0.1, gaunt: 0.55, years: 1 },
  merchant: { long: 17, up: 5.4, down: 6, tilt: 2, round: 7.8, iris: ['#1a1412', '#4c3c34', '#a08a74'], lash: 2.2, wing: 0.1, wash: '150,88,78', washed: 0.24, brow: [11.4, 15.6, 19.4, 17], thick: 5.6, reach: 22.5, hair: '#241e1d', mouth: 20.5, lips: [4.4, 6.8], smile: 1.6, lip: ['#a25650', '#cc8078'], tint: 0.72, shade: '196,136,118', light: '255,246,234', blush: 0.1, gaunt: 0, years: 0.3 },
  child: { fair: 0.6, long: 17.4, up: 10.4, down: 8.8, tilt: 1, round: 10.6, iris: ['#1a100e', '#553526', '#b98a62'], lash: 2.6, wing: 0.1, wash: '214,128,116', washed: 0.22, brow: [14, 16.4, 17.4, 15], thick: 4.6, reach: 19, hair: '#3a2e2a', mouth: 14.6, lips: [4.4, 6.4], smile: 3.4, lip: ['#c05a58', '#e48c86'], tint: 0.82, shade: '228,162,150', light: '255,250,244', blush: 0.3, gaunt: 0, flutter: 2 },
  // The restless dead. Milky eyes sunk in their sockets, and grey lips drawn thin.
  corpse: { long: 17.6, up: 4.6, down: 5.2, tilt: 0.6, round: 6.4, iris: ['#5c6c66', '#b4c2b8', '#eef4ea'], lash: 2, wing: 0, wash: '34,42,52', washed: 0.8, brow: [10.2, 13.8, 18.6, 16.4], thick: 6.2, reach: 23, hair: '#1a1c20', mouth: 21.5, lips: [3.2, 5], smile: -1.4, lip: ['#443e4a', '#665f6a'], tint: 0.9, shade: '84,108,102', light: '226,238,224', blush: 0, gaunt: 1, years: 0.4 },
  // Powder-white, with blood-red eyes in dark liner, and what she wept still on her cheeks.
  bride: { fair: 0.3, long: 18.6, up: 8, down: 7.4, tilt: 3.8, round: 9.2, iris: ['#26000a', '#b80f20', '#ff8c6c'], lash: 3.3, wing: 0.95, wash: '96,10,34', washed: 0.72, brow: [9.4, 14.6, 19.2, 15.2], thick: 3.6, reach: 22.5, hair: '#140c12', mouth: 15.4, lips: [5.4, 7.6], smile: 0.2, lip: ['#7a0a1c', '#b8182c'], tint: 1, shade: '148,138,178', light: '255,253,255', blush: 0, gaunt: 0.3, flower: ['flame', '#b0142a'], tears: '122,8,22' },
};

/** Eyes open, eyes shut, or the hard look of somebody in a fight. */
export type Mood = 'open' | 'shut' | 'stern';

const step = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Points along a bezier curve. */
const bend = (a: Pt, b: Pt, c: Pt, d: Pt, n = 16): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, s = 1 - t;
    const [k0, k1, k2, k3] = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
    return [a[0] * k0 + b[0] * k1 + c[0] * k2 + d[0] * k3, a[1] * k0 + b[1] * k1 + c[1] * k2 + d[1] * k3];
  });
/** A stroke of the brush along a line, as wide at each place as `width` says; `over` is the share of it that lies above the line. */
const brush = (g: CanvasRenderingContext2D, line: Pt[], width: (t: number) => number, over = 0.5) => {
  const n = line.length - 1;
  const edge = (i: number, k: number) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(n, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const w = width(i / n) * k;
    g.lineTo(line[i][0] - ((b[1] - a[1]) / l) * w, line[i][1] + ((b[0] - a[0]) / l) * w);
  };
  g.beginPath();
  for (let i = 0; i <= n; i++) edge(i, over);
  for (let i = n; i >= 0; i--) edge(i, over - 1);
  g.fill();
};
/** The same stroke without any edge: painted off the sheet, so that only its blurred shadow falls on it. */
const haze = (g: CanvasRenderingContext2D, line: Pt[], wide: number, rgb: string, a: number, over = 0.5) => {
  const m = g.getTransform(), far = g.canvas.width * 2;
  g.save();
  g.setTransform(m.a, m.b, m.c, m.d, m.e - far, m.f);
  g.shadowOffsetX = far;
  g.shadowBlur = wide * 0.5 * Math.abs(m.d);
  g.shadowColor = `rgba(${rgb},${a})`;
  g.fillStyle = '#000';
  brush(g, line, (t) => wide * 0.72 * Math.sin(Math.PI * t) ** 0.8, over);
  g.restore();
};
const trace = (g: CanvasRenderingContext2D, line: Pt[]) => {
  g.beginPath();
  for (const [x, y] of line) g.lineTo(x, y);
  g.closePath();
};
const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

/**
 * Paints a face in millimetres. `away` turns it, from 0 to 1, into the face it has to be across a field, some sixty pixels
 * high: fewer and stronger lines, and wider, brighter eyes with clear skin between them and the brow.
 */
function paint(g: CanvasRenderingContext2D, plain: Features, mood: Mood, away: number) {
  const far = away > 0, shut = mood === 'shut', stern = mood === 'stern';
  // Long, large eyes, as in the painted films these people come from.
  const face: Features = { ...plain, long: plain.long * 1.09, up: plain.up * 1.14 + 0.4, down: plain.down * 1.08, round: plain.round * 1.1, brow: plain.brow.map((y) => y + 1.3) as Features['brow'] };
  if (stern) {
    // Brows drawn down and together, lids tightened, the mouth firm.
    const [a, b, c, d] = face.brow;
    Object.assign(face, { brow: [a - 4.2, b - 2.9, c - 0.4, d + 0.9], up: face.up * 0.84, down: face.down * 0.86, smile: face.smile - 1.5, lips: [face.lips[0] * 0.9, face.lips[1] * 0.92], mouth: face.mouth * 0.96, gaunt: face.gaunt + 0.35 });
  }
  const F: Features = far ? { ...face, up: face.up + 1.5 * away, down: face.down + 0.9 * away, washed: face.washed * (1 - 0.6 * away), tint: Math.min(1, face.tint * (1 + 0.2 * away)), brow: face.brow.map((y) => y + 3 * away) as Features['brow'] } : face;
  const { shade, light } = F;
  /** Strength of the shades that model the bones. */
  const K = 1 - (F.fair ?? 0);
  const soft = (x: number, y: number, rx: number, ry: number, rgb: string, a: number, turn = 0) => {
    if (a < 0.02) return;
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.scale(rx, ry);
    const s = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    // Falls away like a bell, so that no patch shows an edge.
    for (const [at, k] of [[0, 1], [0.25, 0.82], [0.5, 0.42], [0.75, 0.11], [1, 0]]) s.addColorStop(at, `rgba(${rgb},${a * k})`);
    g.fillStyle = s;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  // The same faces every time, but no two brow hairs alike.
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // Only a breath of light and shade. The head itself carries the rest.
  soft(0, 26, 24, 15, light, 0.2);
  soft(0, CHIN, 9, 5.5, light, 0.2);
  for (const q of [-1, 1]) {
    soft(q * 37, -27, 15, 6.5, light, 0.36);
    // The planes of the face: temples, the hollow under the cheekbone, and the side of the jaw.
    soft(q * 68, 10, 15, 34, shade, 0.42 * K);
    soft(q * 57, -62, 14, 24, shade, 0.34 * K, q * -0.3);
    soft(q * 30, -101, 17, 8, shade, 0.2 * K, q * 0.35);
    soft(q * 42, -33, 20, 12, '232,124,116', F.blush);
    soft(q * 45, -60, 11, 27, shade, 0.26 * F.gaunt, q * -0.42);
    // The eye lies back beneath the brow, deepest beside the nose.
    soft(q * 14.5, 1, 8.5, 13, shade, 0.46 * K);
    soft(q * 36, 4, 22, 7.5, shade, 0.34 * K);
    if (stern) {
      // The frown: a crease beside the root of the nose, and shade gathered in the corner of the eye.
      soft(q * 9, 8, 7, 9, shade, 0.55);
      if (!far) {
        g.fillStyle = 'rgba(120,66,60,.5)';
        brush(g, bend([q * 4.6, 4], [q * 5.2, 8], [q * 5, 12], [q * 3.8, 16], 8), (t) => 0.75 * Math.sin(Math.PI * t));
      }
    }
  }

  // Nose: the light runs down the bridge and one side falls into shade.
  soft(-0.6, -25, 4.6, 20, light, 0.42);
  soft(-0.6, NOSE_TIP + 1, 4.6, 4.4, light, 0.36);
  const side = (q: number) => bend([q * 17, 12], [q * 10.5, -6], [q * 9, -26], [q * 12.4, -56]);
  haze(g, side(1), 14, shade, 0.5 * K);
  haze(g, side(-1), 11, shade, 0.26 * K);
  soft(0, NOSE_BASE - 2.6, 10, 3.6, shade, 0.42);
  soft(0, -61, 2.8, 5, shade, 0.08);
  g.fillStyle = `rgba(${F.mark ? '62,34,66' : '112,52,48'},${far ? 0.4 : 0.72})`;
  for (const q of [-1, 1]) {
    soft(q * 11.6, NOSE_BASE + 4, 4, 6.5, shade, q > 0 ? 0.24 : 0.14);
    brush(g, bend([q * 4.4, NOSE_BASE - 0.4], [q * 5.4, NOSE_BASE + 0.6], [q * 7.4, NOSE_BASE + 0.8], [q * 8.8, NOSE_BASE - 0.2], 8), (t) => 1.15 * Math.sin(Math.PI * t) ** 0.8);
  }

  for (const q of [-1, 1]) {
    g.save();
    // From here x runs outwards from the nose.
    g.translate(q * EYE_X, EYE_Y);
    g.scale(q, 1);
    eye(q);
    brow();
    g.restore();
  }
  if (F.beard) beard(F.beard);
  mouth();
  if (F.years) lines(F.years);
  if (F.mark === 'eye') mark();
  if (F.flower) flower(...F.flower);
  if (F.tears && mood !== 'shut') weep(F.tears);

  function eye(q: number) {
    const { long: W, up, down, tilt } = F;
    const inner: Pt = [-W, -4], outer: Pt = [W, tilt], peak: Pt = [-3, up], low: Pt = [4, -down];
    // The upper lid rises quickly from the nose, falls slowly, and flattens again before the corner: an S lying on its side.
    const upper = [...bend(inner, [-W + 3.4, -1.6], [peak[0] - 8.2, up], peak), ...bend(peak, [peak[0] + 8.6, up], [W - 7.6, tilt + (up - tilt) * 0.2], outer).slice(1)];
    const lower = [...bend(outer, [W - 4, tilt - 3.4], [low[0] + 7.6, -down], low), ...bend(low, [low[0] - 9.5, -down], [-W + 5, -5.4], inner).slice(1)];
    const sweep: Pt = [W + 2.4 + 2.8 * F.wing, tilt + 1.1 + 2.4 * F.wing];
    const line = [...upper, ...bend(outer, [W + 1.6, tilt - 0.1], [sweep[0] - 1.8, sweep[1] - 1.7], sweep, 8).slice(1)];
    const dark = F.mark ? '#1c070c' : '#1a1013';

    // The lid lies in the shade of the brow, smokiest towards the outer corner and a little of it under the eye.
    if (!shut) {
      haze(g, line, 11, F.wash, F.washed, 0.95);
      haze(g, line.slice(13), 13, F.wash, F.washed, 0.8);
      haze(g, [...line.slice(26, 33).reverse(), ...lower.slice(1, 24)], 8, F.wash, F.washed * 0.9, 0.12);
    }
    if (F.mark) {
      g.fillStyle = `rgba(${F.wash},.78)`;
      if (!shut) brush(g, line.slice(6), (t) => 4.6 * Math.sin(Math.PI * Math.min(1, t * 0.72)) ** 1.2 * (1 - step(0.82, 1, t)), 1);
    }

    if (far) soft(1, up + 4.4, 18, 3.4, light, 0.7 * away);

    if (shut) {
      const closed = [...bend([-W + 0.6, -4.6], [-W * 0.45, -9.4], [W * 0.4, -10], [W, tilt - 4.4], 24), ...bend([W, tilt - 4.4], [W + 1.6, tilt - 3.6], [W + 3 + 2 * F.wing, tilt - 2.6], [W + 4.4 + 3 * F.wing, tilt - 0.6 + F.wing], 6).slice(1)];
      // The lid is a ball under thin skin: light in the middle, shaded towards the lashes and under the brow.
      haze(g, closed, 13, F.wash, F.washed * (F.mark ? 1.5 : 0.7), 1);
      haze(g, closed.slice(10), 15, F.wash, F.washed, 1);
      soft(-1.5, -2.2, 12, 5, light, 0.34);
      soft(1, -10.4, 15, 2.6, shade, 0.4);
      g.fillStyle = dark;
      brush(g, closed, (t) => F.lash * (far ? 1.3 : 1) * (0.2 + 0.8 * step(0, 0.6, t)) * (1 - step(0.72, 1, t)), 0.35);
      // The lashes rest on the cheek.
      if (!far)
        for (let n = 0; n < 8; n++) {
          const [x, y] = closed[Math.round(11 + n * 1.9)];
          const k = n / 7;
          brush(g, bend([x, y], [x + 0.5 + k * 0.8, y - 1.4], [x + 1.4 + k * 1.6, y - 2.4], [x + 2.5 + k * 2.4, y - 2.9 - Math.sin(k * 2.6) * 0.9], 5), (t) => 0.72 * (1 - t));
        }
      g.fillStyle = `rgba(${F.mark ? '70,20,44' : '128,70,64'},.5)`;
      if (!far) brush(g, bend([-W + 6, 1.2], [-6, 0.4], [6, 0.2], [W + 1, tilt + 0.4]), (t) => 0.8 * Math.sin(Math.PI * t));
      return;
    }

    g.save();
    trace(g, [...upper, ...lower]);
    g.clip();
    // The white is never white: shaded by the lid, warm at the nose.
    const w = g.createLinearGradient(0, up, 0, -down);
    w.addColorStop(0, far ? '#e6dfe2' : F.mark ? '#c4b0b8' : '#c4babd');
    w.addColorStop(0.55, far ? '#ffffff' : F.mark ? '#e4d4d6' : '#e8dedc');
    w.addColorStop(1, F.mark ? '#ead9da' : '#efe7e5');
    g.fillStyle = w;
    g.fillRect(-W - 2, -down - 2, W * 2 + 4, up + down + 4);
    soft(-W + 1, -4, 4.6, 3.8, '206,112,108', 0.85 * (1 - away));
    soft(W, tilt - 1, 8, 6, '128,92,104', 0.5 * (1 - away));
    iris(q);
    // The lid and its lashes throw a shadow on the ball of the eye.
    for (const [k, a] of far ? [[2, 0.26]] : [1, 1.6, 2.2, 2.8, 3.4, 4, 4.6, 5.2].map((w) => [w, 0.1])) {
      g.fillStyle = `rgba(34,18,32,${a})`;
      brush(g, upper, (t) => k * (0.55 + 0.45 * Math.sin(Math.PI * t)), 0);
    }
    glints(q);
    g.restore();

    // The wet edge of the lower lid, then its lashes: only a breath of a line, and only on the outer side.
    if (!far) {
      g.fillStyle = 'rgba(246,206,200,.55)';
      brush(g, lower.slice(3, -3), (t) => 0.8 * Math.sin(Math.PI * t), 1);
    }
    g.fillStyle = `rgba(${F.mark ? '96,14,30' : '70,34,34'},${far ? 0.6 : 0.8})`;
    brush(g, lower.slice(0, 19), (t) => 0.95 * (1 - t) ** 0.8, 0.9);
    soft(2, -down - 2.6, 15, 2.4, shade, 0.3);

    // Upper lashes: a hair at the nose, a full brush stroke at the outer end, and out to a point.
    g.fillStyle = dark;
    const heavy = F.lash * (1 + 0.6 * away);
    brush(g, line, (t) => heavy * (0.2 + 0.8 * step(0.02, 0.66, t)) * (1 - step(0.76, 1, t) ** 1.2), 0.72);
    if (far) return;
    for (let n = 0; n < (F.flutter ?? 0); n++) {
      // Longest at the corner, each curling up at its tip.
      const k = n / (F.flutter ?? 1), [x, y] = line[Math.round(30 - k * 15)], l = 4.6 - 2.6 * k;
      brush(g, bend([x, y - 0.3], [x + l * 0.42, y + 0.2], [x + l * 0.8, y + l * 0.34], [x + l * (0.98 - 0.16 * k), y + l * (0.74 + 0.2 * k)], 6), (t) => 1.05 * (1 - t) ** 0.9 + 0.05, 0.5);
    }
    // The fold of the lid.
    const fold = upper.slice(6).map(([x, y], n, all): Pt => [x + 1.4 * (n / all.length), y + 2.5 + 1.7 * (n / all.length)]);
    g.fillStyle = `rgba(${F.mark ? '84,18,40' : '140,86,76'},.75)`;
    brush(g, fold, (t) => 0.78 * Math.sin(Math.PI * (0.06 + 0.94 * t)) ** 0.7);
  }

  function iris(q: number) {
    const R = F.round * (1 + 0.12 * away);
    const [rim, body, glow] = F.iris;
    g.save();
    g.translate(0.4, 0.1);
    const d = g.createRadialGradient(0, 0, 0, 0, 0, R);
    d.addColorStop(0, rim);
    d.addColorStop(0.36, rim);
    d.addColorStop(0.62, body);
    d.addColorStop(0.78, body);
    d.addColorStop(0.92, rim);
    d.addColorStop(0.965, rim);
    d.addColorStop(1, rgba(rim, 0));
    g.fillStyle = d;
    g.beginPath();
    g.arc(0, 0, R, 0, 7);
    g.fill();
    g.beginPath();
    g.arc(0, 0, R * 0.92, 0, 7);
    g.clip();
    const rgb = rgba(glow, 1).slice(5, -3);
    // Light falls in from above and gathers at the bottom.
    soft(0, -R * 0.56, R * 0.9, R * 0.62, rgb, 0.5);
    if (!far)
      for (let n = 0; n < 56; n++) {
        const a = (n / 56) * Math.PI * 2 + rnd() * 0.08;
        const deep = 0.5 - 0.5 * Math.sin(a);
        g.fillStyle = n % 3 ? rgba(glow, 0.06 + 0.26 * deep) : rgba(rim, 0.28);
        const [i, o] = [0.34 + rnd() * 0.12, 0.68 + rnd() * 0.24];
        brush(g, [[Math.cos(a) * R * i, Math.sin(a) * R * i], [Math.cos(a) * R * (i + o) * 0.5, Math.sin(a) * R * (i + o) * 0.5], [Math.cos(a) * R * o, Math.sin(a) * R * o]], (t) => 0.1 + 0.42 * Math.sin(Math.PI * t));
      }
    soft(0, -R * 0.52, R * 0.5, R * 0.2, '255,255,250', 0.26);
    const top = g.createLinearGradient(0, R, 0, -R * 0.1);
    top.addColorStop(0, rgba(rim, 0.95));
    top.addColorStop(0.5, rgba(rim, 0.8));
    top.addColorStop(1, rgba(rim, 0));
    g.fillStyle = top;
    g.fillRect(-R, -R * 0.1, R * 2, R * 1.1);
    g.fillStyle = F.slit ? '#120206' : '#0a070b';
    if (F.slit) brush(g, [[0, -R * 0.78], [0, -R * 0.4], [0, 0], [0, R * 0.4], [0, R * 0.8]], (t) => R * 0.3 * Math.sin(Math.PI * t));
    else {
      g.globalAlpha = 0.45;
      g.beginPath();
      g.arc(0, R * 0.04, R * 0.42, 0, 7);
      g.fill();
      g.globalAlpha = 1;
      g.beginPath();
      g.arc(0, R * 0.04, R * 0.36, 0, 7);
      g.fill();
    }
    g.restore();
  }

  function glints(q: number) {
    // The light comes from one side, so it sits on the same side in both eyes.
    const R = F.round;
    soft(0.4 - q * R * 0.34, R * 0.3, R * 0.42, R * 0.42, '255,255,255', 0.5);
    g.fillStyle = '#fff';
    g.beginPath();
    g.ellipse(0.4 - q * R * 0.34, R * 0.3, R * 0.145, R * 0.175, q * 0.3, 0, 7);
    g.fill();
    g.globalAlpha = 0.85;
    g.beginPath();
    g.arc(0.4 + q * R * 0.42, -R * 0.42, R * 0.065, 0, 7);
    g.fill();
    g.globalAlpha = 1;
  }

  /** A sword brow: hair by hair, standing up at the nose, laid flat along the bone, and drawn out to a point. */
  function brow() {
    const [a, b, c, d] = F.brow;
    const x0 = -21.6, len = F.reach - x0;
    const line = bend([x0, a], [x0 + len * 0.36, b], [x0 + len * 0.7, c], [F.reach, d], 40);
    const thick = F.thick * (1 + 0.28 * away);
    const width = (t: number) => thick * (0.34 + 0.66 * step(-0.05, 0.24, t)) * (1 - step(0.46, 1.04, t)) ** 0.85 + 0.12;
    const s = g.createLinearGradient(x0, 0, F.reach, 0);
    s.addColorStop(0, rgba(F.hair, far ? 0.6 : 0.2));
    s.addColorStop(0.16, rgba(F.hair, far ? 1 : 0.68));
    s.addColorStop(0.4, rgba(F.hair, far ? 1 : 0.84));
    s.addColorStop(1, rgba(F.hair, far ? 1 : 0.85));
    haze(g, line, F.thick * 0.62, rgba(F.hair, 1).slice(5, -3), 0.6);
    g.fillStyle = s;
    brush(g, line, (t) => width(t) * 0.82);
    if (far) return;
    for (let n = 0; n < 260; n++) {
      const t = rnd() ** 0.92 * 0.97;
      const i = Math.min(39, Math.floor(t * 40));
      const [p, r] = [line[i], line[i + 1]];
      const f = t * 40 - i;
      const along = Math.atan2(r[1] - p[1], r[0] - p[0]);
      const v = rnd() * 2 - 1;
      const w = width(t) * 0.5 * v;
      const x = p[0] + (r[0] - p[0]) * f - Math.sin(along) * w, y = p[1] + (r[1] - p[1]) * f + Math.cos(along) * w;
      // Hairs of the lower edge climb and those of the upper edge lie down, so they meet in the middle.
      const lift = along + 1.05 * (1 - step(0, 0.3, t)) * (0.75 - v * 0.25) + 0.16 - v * 0.26 * (1 - t);
      const l = (4.4 + rnd() * 2.2) * (1 - 0.35 * t) * (0.72 + 0.28 * step(0, 0.25, t));
      g.fillStyle = rgba(F.hair, (0.34 + rnd() * 0.5) * (0.6 + 0.4 * step(0, 0.2, t)));
      const m = lift * 0.45 + along * 0.55;
      brush(g, [[x, y], [x + Math.cos(lift) * l * 0.35, y + Math.sin(lift) * l * 0.35], [x + Math.cos(lift) * l * 0.35 + Math.cos(m) * l * 0.65, y + Math.sin(lift) * l * 0.35 + Math.sin(m) * l * 0.65]], (k) => 0.44 * (1 - k) + 0.05);
    }
  }

  function mouth() {
    const { mouth: W, lips: [hi, lo], smile, tint } = F;
    const y = MOUTH;
    const half = (q: number): [Pt[], Pt[]] => [
      [...bend([q * W, y + smile], [q * W * 0.62, y + 1.6 + smile * 0.5], [q * 8.6, y + hi], [q * 4.2, y + hi], 14), ...bend([q * 4.2, y + hi], [q * 2.4, y + hi], [q * 1.4, y + hi - 1.1], [0, y + hi - 1.2], 6)],
      bend([q * W, y + smile], [q * W * 0.72, y - lo * 0.42], [q * W * 0.44, y - lo], [0, y - lo], 16),
    ];
    const [L, R] = [half(-1), half(1)];
    const shape = [...L[0], ...R[0].reverse(), ...R[1], ...L[1].reverse()];
    // The upper lip lies in its own shade, the lower one is full and takes the light; both melt into the skin at the edges.
    const [top, low] = F.lip;
    const s = g.createLinearGradient(0, y + hi, 0, y - lo);
    const m = hi / (hi + lo);
    s.addColorStop(0, rgba(top, tint * 0.5));
    s.addColorStop(m * 0.45, rgba(top, tint * 0.86));
    s.addColorStop(m, rgba(top, tint));
    s.addColorStop(m + 0.12, rgba(top, tint * 0.9));
    s.addColorStop(m + (1 - m) * 0.4, rgba(low, tint * 0.95));
    s.addColorStop(m + (1 - m) * 0.75, rgba(low, tint * 0.85));
    s.addColorStop(1, rgba(low, tint * 0.35));
    soft(0, y - lo - 1.4, W * 0.7, 3.2, shade, 0.4);
    // Colour gathers in the middle and thins out towards the corners.
    g.fillStyle = s;
    trace(g, shape);
    g.globalAlpha = 0.72;
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = rgba(low, tint * 0.2);
    g.lineWidth = 1.4;
    g.stroke();
    g.save();
    g.clip();
    for (const [tone, from, to] of [[top, y, hi], [low, y - lo, lo]] as const) {
      const across = g.createLinearGradient(-W, 0, W, 0);
      for (const [at, k] of [[0, 0], [0.12, 0], [0.4, 1], [0.6, 1], [0.88, 0], [1, 0]]) across.addColorStop(at, rgba(tone, k * tint * 0.55));
      g.fillStyle = across;
      g.fillRect(-W, from, W * 2, to);
    }
    g.restore();
    if (!far) {
      soft(-2, y - lo * 0.52, 7.5, 1.6, light, 0.5);
      soft(0, y + hi + 1, 5.5, 1.2, light, 0.45);
    }
    // The line between them is thin and crisp, dips a little in the middle, and is darkest at the corners.
    g.fillStyle = `rgba(${F.mark ? '36,6,18' : '100,44,40'},${far ? 0.8 : 0.95})`;
    const seam = (q: number) => bend([q * (W + 0.5), y + smile * 1.2], [q * W * 0.62, y + 0.1 + smile * 0.3], [q * 5, y + 0.9], [0, y - 0.4], 12);
    brush(g, [...seam(-1), ...seam(1).reverse().slice(1)], (t) => (far ? 1.2 : 0.6 + 0.35 * Math.sin(Math.PI * t) ** 2) * Math.min(1, t * 9, (1 - t) * 9));
    soft(0, UNDER_LIP, 11, 3, shade, 0.3);
    for (const q of [-1, 1]) soft(q * (W + 0.3), y + smile * 1.2, 3, 2, F.mark ? '60,20,50' : '120,56,52', 0.38);
  }

  /** What the years draw: creases from the nose past the mouth, folds under the eyes and at their corners, and lines over the brow. */
  /** A short beard: a shadow round the jaw, the chin and over the lip, and in it the single hairs. */
  function beard(k: number) {
    const n = parseInt(F.hair.slice(1), 16), dark = `${n >> 16},${(n >> 8) & 255},${n & 255}`;
    const half = bend([66, -40], [61, -84], [36, -108], [0, -110], 30);
    const jaw = [...half, ...half.slice(0, -1).reverse().map(([x, y]): Pt => [-x, y])];
    haze(g, jaw, 34, dark, 0.5 * k);
    haze(g, jaw, 20, dark, 0.62 * k);
    soft(0, -96, 11, 8, dark, 0.62 * k);
    const lip = [-1, 1].map((q) => bend([q * 1.5, -60.5], [q * 9, -59], [q * 20, -62], [q * 28, -73], 20));
    const corner = [-1, 1].map((q) => bend([q * 27, -70], [q * 31, -80], [q * 29, -92], [q * 22, -104], 20));
    for (const line of lip) haze(g, line, 8, dark, 0.8 * k);
    for (const line of corner) haze(g, line, 11, dark, 0.66 * k);
    if (far) return;
    // Hairs lie downwards and away from the middle.
    const hair = (line: Pt[], wide: number, count: number, long: number) => {
      for (let i = 0; i < count; i++) {
        const [x, y] = line[Math.floor(rnd() * line.length)], a = rnd() * Math.PI * 2, r = wide * Math.sqrt(rnd());
        const [px, py] = [x + Math.cos(a) * r, y + Math.sin(a) * r], l = long * (0.6 + 0.8 * rnd()), t = Math.max(-0.9, Math.min(0.9, px / 70)) + (rnd() - 0.5) * 0.5;
        g.fillStyle = rgba(F.hair, (0.35 + 0.4 * rnd()) * k);
        brush(g, bend([px, py], [px + Math.sin(t) * l * 0.4, py - l * 0.4], [px + Math.sin(t) * l * 0.7, py - l * 0.75], [px + Math.sin(t) * l * 0.8, py - l], 5), (s) => 0.62 * (1 - s) + 0.08);
      }
    };
    hair(jaw.filter(([, y]) => y < -58), 9, 520, 5);
    for (const line of lip) hair(line, 2.6, 90, 4.6);
    for (const line of corner) hair(line, 4.5, 90, 5);
    hair([[0, -95]], 6, 60, 4.5);
  }

  function lines(k: number) {
    const deep = shade.split(',').map((v) => Math.round(+v * 0.62)).join(',');
    for (const q of [-1, 1]) {
      const fold = bend([q * 15, -48], [q * 22.5, -54], [q * 28, -64], [q * 28.5, -78], 14);
      haze(g, fold, 6, deep, 0.5 * k, 0.75);
      haze(g, bend([q * 20, -21.5], [q * 29, -26.5], [q * 41, -26], [q * 50, -19], 14), 5, deep, 0.42 * k, 0.6);
      if (far) continue;
      g.fillStyle = `rgba(${deep},${0.5 * k})`;
      brush(g, fold, (t) => 0.85 * Math.sin(Math.PI * t ** 0.7));
      for (let n = 0; n < 3; n++) brush(g, bend([q * (57 + n * 0.5), -4.5 - n * 4.4], [q * 60, -4 - n * 5], [q * 63, -3.4 - n * 5.8], [q * 66.5, -1.6 - n * 7], 8), (t) => 0.6 * Math.sin(Math.PI * t));
    }
    if (far) return;
    for (let n = 0; n < 3; n++) {
      const y = 25 + n * 8.5, w = 33 - n * 3;
      haze(g, bend([-w, y - 1.5], [-w * 0.4, y + 2.2], [w * 0.4, y + 2.2], [w, y - 1.5], 24), 3.4, deep, 0.3 * k);
      g.fillStyle = `rgba(${deep},${0.26 * k})`;
      brush(g, bend([-w, y - 1.5], [-w * 0.4, y + 2.2], [w * 0.4, y + 2.2], [w, y - 1.5], 24), (t) => 0.7 * Math.sin(Math.PI * t) ** 0.6);
    }
  }

  /** A little painting on the brow, over the root of the nose. */
  /** Two dark runs down either cheek, thin at the lid and gathered to a drop where they stopped. */
  function weep(rgb: string) {
    for (const q of [1, -1])
      for (const [x, to, w, a] of [[-5, -46, 1.5, 0.85], [4, -34, 1, 0.65]] as const) {
        const y = EYE_Y - F.down + 0.5;
        const run = bend([q * (EYE_X + x), y], [q * (EYE_X + x + 1.6), y - 14], [q * (EYE_X + x - 1.4), y - 26], [q * (EYE_X + x + 0.4), y + to], 20);
        haze(g, run, w * 4, rgb, 0.4 * a);
        g.fillStyle = `rgba(${rgb},${a})`;
        brush(g, run, (t) => w * (0.75 + 0.5 * t ** 6));
      }
  }
  function flower(kind: 'lotus' | 'plum' | 'drop' | 'flame', colour: string) {
    const y0 = THIRD_EYE - 9;
    // A petal growing from a place, `turn` to the side of upright.
    const petal = (x: number, y: number, w: number, h: number, turn: number, swell = 0.5) => {
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(w, h * (swell - 0.3), w * 0.92, h * (swell + 0.2), 0, h);
      g.bezierCurveTo(-w * 0.92, h * (swell + 0.2), -w, h * (swell - 0.3), 0, 0);
      g.fill();
      g.restore();
    };
    const dot = (x: number, y: number, r: number) => {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    };
    const big = far ? 1.25 : 1;
    soft(0, y0 + 5, 9, 10, rgba(colour, 1).slice(5, -3), 0.16);
    g.fillStyle = rgba(colour, 0.92);
    g.save();
    g.translate(0, y0 - 2);
    g.scale(big * 1.35, big * 1.35);
    if (kind === 'lotus') {
      petal(0, 0.4, 2.3, 11, 0);
      for (const q of [-1, 1]) petal(q * 0.9, 0.1, 1.7, 8, q * -0.72);
      for (const q of [-1, 1]) brush(g, bend([q * 1.6, -0.9], [q * 4.4, -0.6], [q * 6, 1.2], [q * 6.6, 3.4], 8), (t) => 1.1 * Math.sin(Math.PI * t ** 0.7) + 0.05);
      dot(0, -2.6, 0.95);
    } else if (kind === 'plum') {
      for (let n = 0; n < 5; n++) petal(0, 4.6, 3, 5.4, (n / 5) * Math.PI * 2, 0.62);
      g.fillStyle = 'rgba(255,226,170,.95)';
      dot(0, 4.6, 1.15);
    } else if (kind === 'drop') {
      petal(0, -2, 2.5, 13.5, 0, 0.36);
      for (const q of [-1, 1]) brush(g, bend([q * 2.4, -2.4], [q * 4.8, 0.4], [q * 4.6, 5], [q * 2.9, 8.4], 10), (t) => 0.85 * Math.sin(Math.PI * t));
      g.fillStyle = 'rgba(240,250,255,.85)';
      dot(-0.7, 1.4, 0.75);
    } else {
      // Three tongues of fire.
      brush(g, bend([0, -3], [-2.6, 2], [2.4, 6], [0.4, 13], 14), (t) => 3.6 * Math.sin(Math.PI * t ** 0.62) + 0.1);
      for (const q of [-1, 1]) brush(g, bend([q * 1.6, -1.6], [q * 4.8, 1.4], [q * 2.6, 4.6], [q * 4.4, 8.6], 12), (t) => 1.7 * Math.sin(Math.PI * t ** 0.66) + 0.05);
    }
    g.restore();
  }

  /** A third eye, painted shut, and a tear of cinnabar down each cheek. */
  function mark() {
    soft(0, THIRD_EYE, 7, 17, '176,24,40', 0.24);
    g.fillStyle = '#a5182a';
    brush(g, [[0, THIRD_EYE - 14.5], [0, THIRD_EYE - 7], [0, THIRD_EYE], [0, THIRD_EYE + 7], [0, THIRD_EYE + 14.5]].flatMap((p, i, all) => (i ? bend(all[i - 1] as Pt, all[i - 1] as Pt, p as Pt, p as Pt, 5).slice(1) : [p as Pt])), (t) => 4.6 * Math.sin(Math.PI * t) ** 1.7 + 0.1);
    g.fillStyle = '#2a0711';
    brush(g, bend([0, THIRD_EYE - 8.5], [0, THIRD_EYE - 3], [0, THIRD_EYE + 3], [0, THIRD_EYE + 8.5], 12), (t) => 1.5 * Math.sin(Math.PI * t));
    if (!far) {
      g.fillStyle = 'rgba(255,170,140,.8)';
      brush(g, bend([-1.5, THIRD_EYE - 3], [-1.9, THIRD_EYE], [-1.8, THIRD_EYE + 3], [-1.2, THIRD_EYE + 6], 8), (t) => 0.35 * Math.sin(Math.PI * t));
      g.fillStyle = 'rgba(165,24,42,.9)';
      for (const q of [-1, 1]) brush(g, bend([q * 4.2, THIRD_EYE - 7], [q * 5.6, THIRD_EYE - 2], [q * 5.4, THIRD_EYE + 3], [q * 3.4, THIRD_EYE + 9], 10), (t) => 0.7 * Math.sin(Math.PI * t));
    }
    const from = EYE_Y - (shut ? 9.6 : 5.4);
    for (const q of [-1, 1]) {
      const s = g.createLinearGradient(0, from, 0, -31);
      s.addColorStop(0, 'rgba(170,18,34,.85)');
      s.addColorStop(1, 'rgba(170,18,34,.5)');
      g.fillStyle = s;
      brush(g, bend([q * 44, from], [q * 45, from - 5], [q * 44.6, -26], [q * 42.6, -31], 14), (t) => (far ? 1.9 : 1.25) * Math.sin(Math.PI * t ** 0.62) + 0.05);
    }
  }
}

const cache = new Map<string, THREE.CanvasTexture>();
/**
 * The face of a sculpted figure, seen from straight ahead on a square of 180 mm.
 * Everything is drawn in millimetres from the middle of the head, y up; the eyes sit at (35, -9).
 */
export function figureFace(id: FigureId, mood: Mood): THREE.CanvasTexture {
  const key = `${id}-${mood}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const sheet = (size: number) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    // Painted once and then only read: kept out of the graphics card, which takes long to get ready for so little.
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.imageSmoothingQuality = 'high';
    return [c, g] as const;
  };
  const face = (size: number, away: number) => {
    const [c, g] = sheet(size);
    g.translate(size / 2, size / 2);
    g.scale(size / SHEET, -size / SHEET);
    g.translate(0, DROP);
    g.lineCap = g.lineJoin = 'round';
    paint(g, FACES[id], mood, away);
    return c;
  };
  // The smaller pictures are made here: the card would mix the clear parts of the sheet in as black, and draw a dirty edge round the eyes.
  const small = (from: HTMLCanvasElement) => {
    const [c, g] = sheet(from.width / 2);
    g.drawImage(from, 0, 0, c.width, c.width);
    return c;
  };
  const near = face(PIXELS, 0);
  const set = [near, small(near)];
  set.push(small(set[1]), face(PIXELS / 8, 0.5), small(face(PIXELS / 8, 1)));
  while (set[set.length - 1].width > 1) set.push(small(set[set.length - 1]));
  const tex = new THREE.CanvasTexture(near);
  tex.mipmaps = set as unknown as typeof tex.mipmaps;
  tex.generateMipmaps = false;
  // The model's own page runs from the top down.
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}
