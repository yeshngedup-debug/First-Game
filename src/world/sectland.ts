import * as THREE from 'three';
import { hash2, TAU } from '../core/math';
import { SWORDS } from '../entities/humanoid';
import { gate, SECT_PAL, Site, TEAL, type Lamp, type Platform, type Solid } from './architecture';
import { GATE, HEART, HOME, PLOTS, WALKS, type Ground } from './layout';
import { clothMat, drape } from './cloth';
import { Builder, crystal, propMat, qiMat } from './materials';
import type { Kit, Model } from './models';
import { Cells, seat } from './places';
import { basket, crate, crystals, dummy, handcart, jar, lion, weaponRack } from './props';
import type { Vent } from './puffs';
import type { Own, TreeKind } from './flora';
import type { Scrub } from './thicket';
import type { Landmark, World } from './world';

/** What stands on one plot, with everything that comes and goes with it. */
export interface Built {
  lv: number;
  /** Carries all that is seen of it. */
  root: THREE.Group;
  marks: Landmark[];
  solids: Solid[];
  plats: Platform[];
  lamps: Lamp[];
  vents: Vent[];
  /** Shapes made for this one alone, to be let go with it. */
  own: { dispose(): void }[];
}

/** Along the axis and round the rim of the court: kit, piece, x, z, turn, the hall's level it comes with, and its size. */
const COURT: ['sect' | 'court', string, number, number, number, number, number?][] = [
  ['sect', 'dais', HEART[0], HEART[1], 0, 0],
  ['sect', 'drumtower', -21, -17.5, 0, 3],
  ['sect', 'belltower', 21, -17.5, 0, 3],
  ['court', 'cauldron', 0, -19.4, 0, 2, 0.8],
  ['court', 'crane', 6.4, -10.6, -0.5, 2, 0.9],
  ['court', 'crane', -6.4, -10.6, 0.5, 2, 0.9],
  ...([[6.2, -14.4], [-6.2, -14.4], [6.2, -23], [-6.2, -23], [20.6, 8.4], [8, 22.6], [-10.6, 20], [-19, 8], [-18.6, -4.8], [25, -5]] as const).map(([x, z]): (typeof COURT)[number] => ['court', 'stonelamp', x, z, Math.atan2(-x, HEART[1] - z), 1]),
  // Beside the walk from the gate.
  ...[0.46, 0.68, 0.88].flatMap((t) => [-1, 1].map((s): (typeof COURT)[number] => ['court', 'stonelamp', 45 * t + s * 2.7, 4 + 37 * t - s * 3.3, 0, 0])),
];
/** The banners, in pairs with their arms turned outwards: x, z, turn, and the hall's level they come with. */
const FLAGS: [number, number, number, number][] = [[7.4, -18.6, 0, 1], [-7.4, -18.6, Math.PI, 1], [19.6, 14.2, 0.88, 2], [13.6, 21.2, 4.02, 2], [36.5, 28.3, 0.88, 3], [30.9, 35.2, 4.02, 3]];
/** Everything a ground can carry, the middle first. */
const PIECES = ['court', 'gate', ...Object.keys(PLOTS)];
/** How far a piece is raised in a sect that stands like this. The gate stands even over ruins. */
const level = (id: string, founded: boolean, levels: Record<string, number>) => (id === 'gate' ? 1 : !founded ? 0 : id === 'court' ? Math.max(1, levels.hall ?? 1) : (levels[id] ?? 0));
/** The cloth: how far from the pole it begins, its width and drop, and the height of the arm. */
export const CLOTH = { in: 0.24, w: 1.34, h: 5.2, y: 7.98 };

/** What grows in each bed of the spirit garden, inner row and outer: kind, which of its shapes, size, metres from one to the next. */
const BEDS: [r0: number, h: number, rows: [Scrub, number, number, number][]][] = [
  [3.3, 0.55, [['fern', 2, 0.8, 0.6], ['bloom', 0, 0.62, 0.62]]],
  [5.6, 1.1, [['lily', 0, 0.8, 0.62], ['bloom', 1, 0.7, 0.6]]],
  [7.9, 1.65, [['bloom', 2, 0.72, 0.62], ['bush', 2, 0.8, 1.15]]],
];

/** Old trees and stones of the grounds, set where walks, halls and the way in leave room: kind, x, z, size. */
const TREES: [TreeKind | 'rock', number, number, number][] = [
  ['ginkgo', -27.2, 4.4, 1.3], ['rock', -24.2, 2, 0.5], ['rock', -30.4, 7.4, 0.36],
  ['pine', -26.7, -49.6, 1.3], ['pine', 33.2, -46.6, 1.2], ['pine', -26, -57.4, 1], ['pine', 20.4, -61, 1.1], ['pine', -27, -31.8, 0.85], ['rock', -24.4, -42.6, 0.6], ['rock', 25, -42.2, 0.5],
  ['bamboo', -55.4, -18.4, 1], ['bamboo', -53.4, -23.2, 1.1], ['bamboo', -57, -12.6, 0.9], ['bamboo', -49.8, -26.4, 1], ['pine', -59, 5, 1],
  ['blossom', 34.8, -40, 1], ['blossom', 51, -38.6, 0.95], ['blossom', 47.4, -20.6, 0.8], ['rock', 24.6, -36.6, 0.5], ['maple', 61, -15.4, 0.95], ['maple', 62, 5, 0.9],
  ['pine', 23.4, 34.6, 1.1], ['pine', 34.6, 21, 1.05], ['pine', 33.2, 44, 1.15], ['pine', 45.4, 28.8, 1.1], ['rock', 25.6, 36.8, 0.5], ['rock', 39.4, 16.2, 0.42], ['camphor', 58, 20.5, 0.9],
  ['blossom', -5.4, 52.4, 0.95], ['blossom', -37.8, 39.4, 1], ['pine', -33.6, 53.6, 1], ['pine', 25.6, 55, 1], ['rock', -8.4, 50, 0.45], ['rock', -35.2, 42, 0.5],
];
/** Ground outside the gate that the wild wood must leave open: x, z, reach. */
export const sectView = (g: Ground): [number, number, number][] => [10, 22, 34].map((d) => [g.x + GATE[0] + Math.sin(GATE[2]) * d, g.z + GATE[1] + Math.cos(GATE[2]) * d, 12]);
export const sectTrees = (g: Ground, at: (x: number, z: number) => number) => TREES.map(([kind, x, z, s]): Own => ({ kind, x: g.x + x, z: g.z + z, y: at(g.x + x, g.z + z) - 0.12, s }));

/** The crystal every sect gathers round. */
export function heartGeo() {
  const hb = new Builder();
  const jade = { c: '#0c8f88', c2: '#7dffe4', kind: 7 };
  hb.add(crystal(1), { ...jade, s: [0.62, 1.75, 0.62] });
  // Lesser points lean out from the root of the great one.
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + 0.3;
    const k = 0.55 + (i % 3) * 0.14;
    hb.add(crystal(i + 2), { ...jade, s: [0.27, k, 0.27], p: [Math.cos(a) * 0.5, -0.72 + k * 0.3, Math.sin(a) * 0.5], r: [Math.sin(a) * 0.5, i, -Math.cos(a) * 0.5] });
  }
  for (let i = 0; i < 6; i++) hb.add(crystal(i + 9), { ...jade, s: [0.09, 0.24, 0.09], p: [Math.cos((i * TAU) / 6) * 1.5, -0.3 + (i % 2) * 0.7, Math.sin((i * TAU) / 6) * 1.5], r: [0.2, i, 0.15] });
  return hb.build();
}
/** One shape and one shell serve every sect. */
let gem: THREE.BufferGeometry | undefined;
const dome = new THREE.SphereGeometry(9, 28, 14, 0, TAU, 0, Math.PI / 2);
/** A heart crystal that hangs in the air and turns, with the shell of light that shows how much it can still bear. */
export class HeartStone {
  group = new THREE.Group();
  lamp: Lamp;
  private stone: THREE.Mesh;
  private shell: THREE.Mesh;
  constructor(x: number, y: number, z: number) {
    this.stone = new THREE.Mesh((gem ??= heartGeo()), propMat);
    this.shell = new THREE.Mesh(dome, qiMat('#7ff0d8', { opacity: 0, edge: 3 }));
    this.shell.visible = false;
    this.shell.position.y = -3;
    this.group.add(this.stone, this.shell);
    this.group.position.set(x, y + 3.5, z);
    this.lamp = { x, y: y + 4.2, z, r: 19, c: TEAL };
  }
  /** Shows the shell with this much of its strength left, or puts it away. */
  guard(share: number | null) {
    this.shell.visible = share !== null;
    if (share !== null) (this.shell.material as THREE.ShaderMaterial).uniforms.uO.value = 0.25 + 0.75 * share;
  }
  turn(t: number) {
    this.stone.rotation.y = t * 0.5;
    this.stone.position.y = Math.sin(t * 1.3) * 0.18;
  }
}

const Q = new THREE.Quaternion();
const E = new THREE.Euler();
/** Turning about two axes at once: whole turns head over heels and about the upright, in `time` seconds. */
function spinClip(name: string, over: number, round: number, tilt: number, time: number) {
  const n = 16 * Math.max(Math.abs(over), Math.abs(round));
  const [t, rot]: number[][] = [[], []];
  const last = new THREE.Quaternion();
  for (let i = 0; i <= n; i++) {
    const k = (i / n) * TAU;
    Q.setFromEuler(E.set(tilt + k * over, k * round, 0, 'YXZ'));
    // The short way round between one key and the next.
    if (i && Q.dot(last) < 0) Q.set(-Q.x, -Q.y, -Q.z, -Q.w);
    last.copy(Q);
    t.push((i / n) * time);
    rot.push(Q.x, Q.y, Q.z, Q.w);
  }
  return new THREE.AnimationClip(name, time, [new THREE.QuaternionKeyframeTrack('.quaternion', t, rot)]);
}
/** Rising and sinking in the air, `far` metres each way. */
function hoverClip(name: string, y: number, far: number, time: number) {
  const n = 16;
  const at = Array.from({ length: n + 1 }, (_, i) => [0, y + Math.sin((i / n) * TAU) * far, 0]).flat();
  return new THREE.AnimationClip(name, time, [new THREE.VectorKeyframeTrack('.position', Array.from({ length: n + 1 }, (_, i) => (i / n) * time), at, THREE.InterpolateSmooth)]);
}
/** A hall comes up out of the ground: slowly, then with a will, and settles. */
function riseClip(high: number) {
  const t = [0, 0.5, 1.1, 1.7, 2.2, 2.5, 2.8];
  const y = [-1, -0.88, -0.5, -0.14, 0.012, -0.004, 0].map((k) => k * high);
  return new THREE.AnimationClip('AN_Hall_Rise', 2.8, [new THREE.VectorKeyframeTrack('.position', t, y.flatMap((v) => [0, v, 0]), THREE.InterpolateSmooth)]);
}

/** The sect's colours: a crest of peaks above a sea of cloud, and its name below, a word to a line. */
function paintFlag(c: HTMLCanvasElement, name: string) {
  const g = c.getContext('2d')!;
  const [w, h] = [c.width, c.height];
  const silk = g.createLinearGradient(0, 0, 0, h);
  silk.addColorStop(0, '#12645a');
  silk.addColorStop(0.55, '#0c4c4a');
  silk.addColorStop(1, '#083538');
  g.fillStyle = silk;
  g.fillRect(0, 0, w, h);
  // Clouds woven into the silk, a shade lighter.
  g.strokeStyle = 'rgba(150, 220, 200, 0.1)';
  g.lineWidth = w * 0.012;
  for (let j = 0; j < 14; j++) for (let i = 0; i < 4; i++) {
    const [x, y] = [(i + (j % 2) * 0.5) * w * 0.32, (j + 0.5) * h * 0.076];
    g.beginPath();
    for (let k = 0; k <= 30; k++) {
      const a = k * 0.3;
      const r = w * 0.012 * k * 0.28;
      g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    g.lineTo(x + w * 0.16, y + w * 0.05);
    g.stroke();
  }
  const gold = g.createLinearGradient(0, 0, w, h);
  gold.addColorStop(0, '#f3d892');
  gold.addColorStop(0.5, '#d9ab52');
  gold.addColorStop(1, '#f0d28a');
  g.strokeStyle = g.fillStyle = gold;
  for (const [q, t] of [[0.045, 0.034], [0.095, 0.012]] as const) {
    g.lineWidth = w * t;
    g.strokeRect(w * q, w * q, w * (1 - q * 2), h - w * q + 40);
  }
  const [cx, cy, r] = [w / 2, w * 0.56, w * 0.31];
  g.lineWidth = w * 0.022;
  g.beginPath();
  g.arc(cx, cy, r, 0, TAU);
  g.stroke();
  g.save();
  g.beginPath();
  g.arc(cx, cy, r * 0.93, 0, TAU);
  g.clip();
  for (const [x, top, half] of [[-0.42, 0.02, 0.5], [0.46, -0.08, 0.5], [0, -0.62, 0.56]]) {
    g.beginPath();
    g.moveTo(cx + (x - half) * r, cy + r * 0.62);
    g.lineTo(cx + (x - half * 0.28) * r, cy + (top + 0.3) * r);
    g.lineTo(cx + x * r, cy + top * r);
    g.lineTo(cx + (x + half * 0.34) * r, cy + (top + 0.38) * r);
    g.lineTo(cx + (x + half) * r, cy + r * 0.62);
    g.fillStyle = '#0c4c4a';
    g.fill();
    g.stroke();
  }
  for (const [x, y, k] of [[-0.62, 0.5, 0.3], [-0.1, 0.42, 0.34], [0.5, 0.5, 0.32]]) {
    g.beginPath();
    g.arc(cx + x * r, cy + y * r, k * r, Math.PI * 0.9, Math.PI * 2.6);
    g.fillStyle = '#0c4c4a';
    g.fill();
    g.stroke();
  }
  g.restore();
  g.fillStyle = gold;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const words = name.toUpperCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const sizes = words.map((t) => {
    g.font = '100px Marcellus, serif';
    return Math.min(w * 0.27, (w * 0.74 * 100) / g.measureText(t).width);
  });
  const tall = sizes.reduce((a, b) => a + b * 1.5, 0);
  const fit = Math.min(1, (h * 0.52) / tall);
  let y = w * 1.12 + (h * 0.52 - tall * fit) * 0.28;
  words.forEach((t, i) => {
    const px = sizes[i] * fit;
    g.font = `${px}px Marcellus, serif`;
    g.fillText(t, w / 2, y + px * 0.75);
    y += px * 1.5;
  });
}

/** The colours of a sect: silk with its crest and its name. */
export class Colours {
  private flag = document.createElement('canvas');
  private silk = new THREE.CanvasTexture(this.flag);
  readonly cloth: THREE.Material;
  readonly drape: THREE.BufferGeometry;
  name = '';
  constructor(name: string) {
    [this.flag.width, this.flag.height] = [288, 1118];
    this.silk.colorSpace = THREE.SRGBColorSpace;
    this.silk.anisotropy = 8;
    this.cloth = clothMat(this.silk, CLOTH);
    this.drape = drape(CLOTH, 0.75);
    this.style(name);
  }
  style(name: string) {
    if (name === this.name) return;
    this.name = name;
    const draw = () => {
      paintFlag(this.flag, this.name);
      this.silk.needsUpdate = true;
    };
    draw();
    void document.fonts.load('64px Marcellus').then(draw, () => {});
  }
  dispose() {
    this.silk.dispose();
    this.cloth.dispose();
    this.drape.dispose();
  }
}

const SINK = -0.365;
/** How near its ground somebody has to be for the halls of a sect to stand, and how far off they are taken down again. */
const [RAISE, RAZE] = [1500, 1900];
/** Everything that stands on the ground of one sect. What is there follows the state of the sect. */
export class Sectland {
  readonly built = new Map<string, Built>();
  walls = new Cells<Solid>(3);
  floors = new Cells<Platform>(0.5);
  private now: { founded: boolean; levels: Record<string, number>; broken: string } | null = null;
  private colours = new Colours('Cloudrest Sect');
  /** What this sect should have standing, whether or not anybody is near enough to see it. */
  private want: { founded: boolean; levels: Record<string, number>; broken: Record<string, unknown> } | null = null;
  heart: HeartStone;

  constructor(private w: World, readonly at: Ground, private kit: Kit | null, private portal: Model | null, private court: Kit | null = null) {
    this.heart = new HeartStone(at.x + HEART[0], at.h, at.z + HEART[1]);
    this.heart.group.visible = false;
    w.group.add(this.heart.group);
  }

  /** What the sect calls itself. */
  get title() {
    return this.colours.name;
  }
  /** Whether anything stands here at all. */
  get up() {
    return this.built.size > 0;
  }
  /** What the sect has raised. It is put up in one go if somebody is near, otherwise hall by hall once somebody comes. */
  show(founded: boolean, levels: Record<string, number>, broken: Record<string, unknown>) {
    this.want = { founded, levels: { ...levels }, broken: { ...broken } };
    this.heart.group.visible = founded;
    if (this.up) this.set(founded, levels, broken);
  }
  /** Raises or takes down the halls as somebody comes and goes. */
  tend(eye: THREE.Vector3) {
    if (!this.want) return;
    const d = Math.hypot(eye.x - this.at.x, eye.z - this.at.z);
    if (this.up ? d > RAZE : d > RAISE) {
      if (this.up) this.raze();
      return;
    }
    const { founded, levels, broken } = this.want;
    // A hall a frame, the middle first.
    if (this.missing(founded, levels)) this.set(founded, levels, broken, false, 1);
  }
  private missing(founded: boolean, levels: Record<string, number>) {
    return PIECES.some((id) => this.built.get(id)?.lv !== level(id, founded, levels));
  }
  /** Takes everything down, but keeps in mind what stood here. */
  private raze() {
    for (const id of [...this.built.keys()]) this.clear(id);
    this.now = null;
    this.walls = new Cells<Solid>(3);
    this.floors = new Cells<Platform>(0.5);
    this.w.puffs.set(this.id, []);
  }
  /** The sect has gone from here for good. */
  leave() {
    this.raze();
    this.want = null;
    this.heart.group.removeFromParent();
    this.colours.dispose();
  }
  private get id() {
    return `sect ${this.at.x} ${this.at.z}`;
  }

  /** The name the banners carry. */
  style(name: string) {
    this.colours.style(name);
  }

  /** Lamps, cranes and the great cauldron come with the palace's own kit, later than the halls. */
  furnish(court: Kit) {
    this.court = court;
    const { now } = this;
    if (!now) return;
    // The alchemists' two cauldrons come from there as well.
    this.clear('court');
    this.clear('alchemy');
    this.set(now.founded, now.levels, now.broken ? Object.fromEntries(now.broken.split(' ').map((k) => [k, true])) : {});
  }

  /** Stands what the sect has raised, and gives the plots that changed. With `show` a new hall rises out of the ground before one's eyes. */
  set(founded: boolean, levels: Record<string, number>, broken: Record<string, unknown> = {}, show = false, most = 99) {
    this.want = { founded, levels: { ...levels }, broken: { ...broken } };
    this.heart.group.visible = founded;
    const changed: string[] = [];
    let other = false;
    for (const id of PIECES) {
      const lv = level(id, founded, levels);
      if (this.built.get(id)?.lv === lv) continue;
      if (!most--) break;
      this.clear(id);
      const b = this.raise(id, lv);
      this.built.set(id, b);
      other = true;
      if (id === 'court' || id === 'gate') continue;
      changed.push(id);
      if (show && lv) {
        const high = Math.max(...b.marks.map((m) => m.ball!.center.y + m.ball!.radius)) - this.at.h;
        this.w.life.play(riseClip(high), b.root, true);
      }
    }
    const hurt = Object.keys(broken).filter((k) => broken[k]).sort().join(' ');
    if (other || hurt !== this.now?.broken) {
      this.walls = new Cells<Solid>(3);
      this.floors = new Cells<Platform>(0.5);
      for (const b of this.built.values()) {
        for (const s of b.solids) this.walls.add(s);
        for (const p of b.plats) this.floors.add(p);
      }
      // A hall that demons have torn at smoulders until it is mended.
      const fires = hurt ? hurt.split(' ').flatMap((id): Vent[] => {
        const at = (x: number, z: number) => this.spot(id, x, z);
        const [a, b] = [at(1.6, 1.2), at(-1.8, -0.6)];
        const c = { size: [0.8, 3.4] as [number, number], life: 7, rise: 13, wide: 0.9, drift: 6 };
        return [{ ...a, ...c, y: this.at.h + 3.4, n: 22, c: '#2b2828', a: 0.62 }, { ...b, ...c, y: this.at.h + 2.2, n: 14, c: '#3a3432', a: 0.5 }, { ...a, y: this.at.h + 2.6, n: 26, wide: 1.8, rise: 5, life: 2.4, size: [0.09, 0.03], c: '#ff8a3a', a: 0.9, glow: 6, drift: 2 }];
      }) : [];
      this.w.puffs.set(this.id, [...[...this.built.values()].flatMap((b) => b.vents), ...fires]);
    }
    this.now = { founded, levels: { ...levels }, broken: hurt };
    return changed;
  }

  /** A spot in the world from one measured from a plot's middle, its front towards +z. */
  spot(id: string, x: number, z: number) {
    const [px, pz, r] = PLOTS[id] ?? [0, 0, 0];
    const [c, s] = [Math.cos(r), Math.sin(r)];
    return { x: this.at.x + px + x * c + z * s, z: this.at.z + pz - x * s + z * c };
  }

  private clear(id: string) {
    const b = this.built.get(id);
    if (!b) return;
    this.w.forget(b.marks);
    this.w.life.still(b.root);
    b.root.removeFromParent();
    for (const o of b.own) o.dispose();
    this.built.delete(id);
  }

  private raise(id: string, lv: number): Built {
    const b: Built = { lv, root: new THREE.Group(), marks: [], solids: [], plats: [], lamps: [], vents: [], own: [] };
    b.root.name = `${id}${lv}`;
    this.w.group.add(b.root);
    const turn = PLOTS[id]?.[2] ?? 0;
    const put = (kit: Kit | null, name: string, x = 0, z = 0, r = 0, o: { far?: number; fine?: number; scale?: number } = {}) => {
      if (!kit) return;
      const p = this.spot(id, x, z);
      const q = this.w.raise(kit, name, p.x, this.at.h, p.z, turn + r, { far: 700, ...o, into: b.root });
      if (!q) return console.warn('The sect has no', name);
      b.marks.push(...q.marks);
      b.solids.push(...q.solids);
      b.plats.push(...q.plats);
      b.lamps.push(...q.lamps);
    };
    const { kit } = this;
    if (id === 'gate') this.portals(b);
    else if (id === 'court') this.grounds(b, lv, put);
    else if (!lv) {
      // What an older sect left behind, each lying a little differently.
      const k = Object.keys(PLOTS).indexOf(id);
      if (id === 'hall') put(kit, 'ruinhall', 0, 0, 0, { far: 420 });
      else put(kit, 'ruin', 0, 0, (k % 4) * 1.57 + 0.12, { far: 420 });
    } else {
      put(kit, `${id}${lv}`, 0, 0, 0, id === 'hall' ? { far: 1900, fine: 150 } : { far: 900, fine: 95 });
      this.dress(b, id, lv, put);
    }
    this.w.watch(b.marks);
    for (const m of b.marks) {
      if (m.ball) continue;
      const geo = m.shapes?.[0] ?? m.mesh.geometry;
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      m.mesh.updateWorldMatrix(true, false);
      m.ball = geo.boundingSphere!.clone().applyMatrix4(m.mesh.matrixWorld);
    }
    return b;
  }

  /** The gate on the road, with a lion to either side. It outlives every sect. */
  private portals(b: Built) {
    const s = new Site(this.at.x, this.at.h, this.at.z);
    s.at(GATE[0], 0, GATE[1], GATE[2], () => {
      gate(s, 8, SECT_PAL, !!this.portal);
      for (const q of [-1, 1]) lion(s, q * 8.6, 2.2, 0);
    });
    for (const [from, far] of [[s.b, 900], [s.f, 90]] as const) {
      if (from.empty) continue;
      const m = s.mesh(from === s.b, from);
      b.root.add(m);
      b.own.push(m.geometry);
      b.marks.push({ mesh: m, far });
    }
    if (this.portal) {
      const m = new THREE.Mesh(this.portal.geo, this.portal.mat);
      m.name = 'sectgate';
      m.position.set(this.at.x + GATE[0], this.at.h + SINK, this.at.z + GATE[1]);
      m.rotation.y = GATE[2];
      m.castShadow = m.receiveShadow = true;
      b.root.add(m);
      b.marks.push({ mesh: m, far: 700, shapes: this.portal.far && [this.portal.geo, this.portal.far] });
    }
    b.solids.push(...s.solids);
    b.plats.push(...s.plats);
    b.lamps.push(...s.lamps);
  }

  /** The middle of it all: the heart's dais, the towers, lamps, and the sect's colours on their poles. */
  private grounds(b: Built, lv: number, put: (kit: Kit | null, name: string, x: number, z: number, r: number, o?: { far?: number; fine?: number; scale?: number }) => void) {
    for (const [from, name, x, z, r, at, scale] of COURT) if (lv >= at) put(from === 'sect' ? this.kit : this.court, name, x, z, r, { far: name.endsWith('tower') ? 1300 : 480, scale, fine: name.endsWith('tower') ? 110 : undefined });
    if (!this.kit) return;
    for (const [x, z, turn, at] of FLAGS) {
      if (lv < at) continue;
      put(this.kit, 'bannerpost', x, z, turn, { far: 480 });
      const m = new THREE.Mesh(this.colours.drape, this.colours.cloth);
      m.position.set(this.at.x + x, this.at.h + CLOTH.y, this.at.z + z);
      m.rotation.y = turn;
      m.castShadow = m.receiveShadow = true;
      b.root.add(m);
      b.marks.push({ mesh: m, far: 420 });
    }
    if (lv >= 2 && this.court) b.vents.push({ x: this.at.x, y: this.at.h + 2.9, z: this.at.z - 19.4, n: 16, wide: 0.5, rise: 7, life: 8, size: [0.35, 1.7], c: '#d9d3c8', a: 0.24, drift: 4 });
  }

  /** What a hall brings with it besides its walls. Measured from the plot's middle, its front towards +z. */
  private dress(b: Built, id: string, lv: number, put: (kit: Kit | null, name: string, x: number, z: number, r: number, o?: { far?: number; fine?: number; scale?: number }) => void) {
    const [px, pz, turn] = PLOTS[id];
    const up = (x: number, y: number, z: number) => ({ ...this.spot(id, x, z), y: this.at.h + y });
    /** Small things made in code, close to the ground and drawn only near by. */
    const clutter = (fn: (s: Site) => void, far = 150) => {
      const s = new Site(this.at.x, this.at.h, this.at.z);
      s.at(px, 0, pz, turn, () => fn(s));
      for (const [from, reach] of [[s.b, far], [s.f, Math.min(far, 80)]] as const) {
        if (from.empty) continue;
        const m = s.mesh(from === s.b, from);
        b.root.add(m);
        b.own.push(m.geometry);
        b.marks.push({ mesh: m, far: reach });
      }
      b.solids.push(...s.solids);
      b.plats.push(...s.plats);
      b.lamps.push(...s.lamps);
    };
    /** Something that hangs in the air and is moved by clips. */
    const afloat = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, reach: number) => {
      const hub = new THREE.Group();
      const p = up(x, y, z);
      hub.position.set(p.x, p.y, p.z);
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      hub.add(m);
      b.root.add(hub);
      b.marks.push({ mesh: m, far: reach, ball: new THREE.Sphere(hub.position.clone(), 6) });
      return m;
    };
    const { life } = this.w;
    if (id === 'alchemy') {
      b.vents.push({ ...up(0, [0, 11.2, 14.2, 17.2][lv], 0), n: 12, wide: 0.15, rise: 8, life: 9, size: [0.25, 2.1], c: '#cfe9dc', a: 0.3, drift: 5 });
      if (lv > 1) for (const s of [-1, 1]) {
        put(this.court, 'cauldron', s * 4.6, 8.6, 0, { far: 420, scale: 0.6 });
        if (this.court) b.vents.push({ ...up(s * 4.6, 2.2, 8.6), n: 9, wide: 0.3, rise: 4.5, life: 6, size: [0.25, 1.1], c: '#d6e6cf', a: 0.26, drift: 2 });
      }
      clutter((s) => {
        for (let i = 0; i < 5; i++) jar(s, -7.6 + (i % 2) * 0.62, 3.4 + Math.floor(i / 2) * 0.68, 0.9 + (i % 3) * 0.2, ['#4a5a5a', '#6a4a3a', '#5a4a6a'][i % 3]);
        basket(s, 7.2, 4.4, '#3f8a4c', '#a8e07a');
        basket(s, 7.6, 3.6, '#c0303a', '#ff8a7a');
      });
    } else if (id === 'quarters') {
      if (lv > 1) put(this.kit, 'teatable', 3.4, 4.6, 0.3, { far: 160 });
      // The yard next door: poles to leap over, straw men, and a rack of blades.
      const yard = (x: number, z: number) => [-(z - pz), x - px] as const;
      put(this.kit, 'pegs', ...yard(-26.4, 30.6), -Math.PI / 2, { far: 300 });
      clutter((s) => {
        for (let i = 0; i < Math.min(4, lv + 1); i++) {
          const [x, z] = yard(-21.6 + i * 1.7, 32.4 + (i % 2) * 0.5);
          dummy(s, x, z, 0);
        }
        const [x, z] = yard(-22.6, 25.2);
        weaponRack(s, x, z, -Math.PI / 2, 6);
      }, 220);
    } else if (id === 'garden') {
      this.plant(b, lv);
      b.vents.push({ ...up(0, 1.4, -3.6), n: 10 + lv * 8, wide: 3 + lv * 2, tall: 0.8, rise: 2.4, life: 7, size: [0.055, 0.02], c: '#d6ffb8', a: 0.9, glow: 2.6, burst: 0.6 });
      clutter((s) => {
        basket(s, 2.9, 1.7, '#3f8a4c', '#a8e07a');
        basket(s, -2.7, 2.1, '#7a4a9a', '#e0b8ff');
      });
    } else if (id === 'vein') {
      clutter((s) => {
        crystals(s, 0, 0, 1.5 + lv * 0.42, 1);
        const n = 4 + lv;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + 0.4;
          const r = 1.1 + lv * 0.24 + hash2(i, lv) * 0.3;
          crystals(s, Math.cos(a) * r, Math.sin(a) * r, 0.62 + hash2(i, 9) * 0.35 + lv * 0.08, i + 2);
        }
        handcart(s, 5.4, 4.6, 0.5);
        crate(s, -4.9, 4.4, 0.4);
        crate(s, -5.7, 4.0, 1.1, 0.55);
      }, 520);
      b.vents.push({ ...up(0, 1.2, 0), n: 16 + lv * 6, wide: 2.4, tall: 0.6, rise: 4.6, life: 6, size: [0.075, 0.03], c: '#8ff5df', a: 0.95, glow: 4, burst: 0.8 });
    } else if (id === 'forge') {
      const smoke = (x: number, y: number, z: number, k: number): Vent => ({ ...up(x, y, z), n: 18, wide: 0.22, rise: 12 * k, life: 9, size: [0.45 * k, 2.9 * k], c: '#d6d0c8', a: 0.34, drift: 7 });
      b.vents.push(smoke(-2.7, 9.7, -1.7, 0.8), { ...up(-2.7, 1.5, 0.2), n: 10, wide: 0.5, rise: 1.6, life: 1.6, size: [0.05, 0.015], c: '#ffae5a', a: 1, glow: 6, burst: 0.8 });
      if (lv > 1) b.vents.push(smoke(-9.6, 6, -0.6, 1), { ...up(-9.6, 5.9, -0.6), n: 26, wide: 0.4, rise: 5.5, life: 2.6, size: [0.075, 0.02], c: '#ffb060', a: 1, glow: 6, drift: 1.6, burst: 0.7 });
      const blade = SWORDS.hand;
      if (lv > 2 && blade) {
        // Point down over its stone, turning, as if it were thinking.
        const m = afloat(blade.geo, blade.mat, 9.4, 0, 0.4, 420);
        m.scale.setScalar(3.4);
        const hub = m.parent!;
        const mid = new THREE.Group();
        hub.add(mid);
        mid.add(m);
        m.rotation.x = Math.PI;
        life.play(spinClip('AN_Sword_Turn', 0, 1, 0, 16), mid);
        life.play(hoverClip('AN_Sword_Hover', 5.3, 0.22, 7), m);
        b.vents.push({ ...up(9.4, 1.4, 0.4), n: 14, wide: 1.3, rise: 4.4, life: 5, size: [0.06, 0.02], c: '#9fc4ff', a: 1, glow: 4, burst: -0.6 });
      }
    } else if (id === 'ward') {
      const y = [0, 4.7, 5.7, 6.9][lv];
      for (let i = 1; i <= lv; i++) {
        const p = this.kit?.pieces.get(`wardring${i}`);
        if (!p) continue;
        const m = afloat(p.geo, this.kit!.mat, 0, y, 0, 620);
        if (p.lit) m.add(new THREE.Mesh(p.lit, propMat));
        life.play([spinClip('AN_Ward_Ring1', 3, 1, 0.3, 26), spinClip('AN_Ward_Ring2', -2, 1, 1.1, 30), spinClip('AN_Ward_Ring3', 1, -1, 1.9, 34)][i - 1], m);
      }
      const core = new Builder().add(crystal(4), { c: '#1b5fae', c2: '#a8e4ff', kind: 7, s: [0.42, 1.25, 0.42] }).build();
      const m = afloat(core, propMat, 0, y, 0, 620);
      b.own.push(core);
      life.play(spinClip('AN_Ward_Core', 0, 1, 0, 9), m);
      b.lamps.push({ ...up(0, y, 0), r: 15, c: [0.4, 0.75, 1.6] });
      b.vents.push({ ...up(0, 0.6, 0), n: 12 + lv * 6, wide: 4.6, rise: y + 2.5, life: 6.5, size: [0.07, 0.025], c: '#9fe6ff', a: 1, glow: 4, burst: -1.6 });
    }
  }

  /** Spirit herbs in rows along the raised beds. */
  private plant(b: Built, lv: number) {
    const kinds = this.w.flora.scrub;
    const [, , turn] = PLOTS.garden;
    for (const [r0, h, rows] of BEDS.slice(0, lv)) rows.forEach(([kind, form, size, gap], row) => {
      const shape = kinds[kind][form] ?? kinds[kind][0];
      const r = r0 + 0.46 + row * 0.7;
      const n = Math.floor((r * 2.86) / gap);
      const m = new THREE.InstancedMesh(shape.near, shape.mat, n);
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n - 0.5) * 2.86;
        const q = r + (hash2(i, r0 * 10 + row) - 0.5) * 0.16;
        const p = this.spot('garden', -Math.sin(a) * q, -Math.cos(a) * q);
        m.setMatrixAt(i, seat(p.x, this.at.h + h - 0.02, p.z, turn + hash2(i, 3 + row) * TAU, size * (0.85 + hash2(i, 7 + r0) * 0.35)));
      }
      m.receiveShadow = true;
      m.computeBoundingSphere();
      b.root.add(m);
      b.own.push(m);
      b.marks.push({ mesh: m, far: 130, ball: m.boundingSphere!.clone() });
    });
  }
}

/** What somebody does at a post. */
export type Work = 'guard' | 'tend' | 'draw' | 'drill' | 'sit' | 'smith' | 'ward' | 'talk';
/** A place where somebody is busy: where he stands, which way he faces, and the walk that leads there from the court. */
export interface Post {
  x: number;
  z: number;
  turn: number;
  work: Work;
  way: [number, number][];
}
/** Which posts each kind of disciple goes to: the hall it belongs to, the level that opens it, place and facing measured from the plot, and the work. */
const POSTS: Record<string, [string, number, number, number, number, Work][]> = {
  guard: [['gate', 0, -5.6, 3.4, 0, 'guard'], ['gate', 0, 5.6, 3.4, 0, 'guard'], ['court', 0, 6, -25.6, 0, 'guard'], ['court', 0, -6, -25.6, 0, 'guard'], ['ward', 1, 2.6, 7.2, 2.8, 'ward'], ['court', 0, 13, 12, -1, 'guard']],
  gather: [['garden', 1, 1.9, -2, 2.4, 'tend'], ['garden', 1, -2.1, -1.6, -2.2, 'tend'], ['garden', 2, 0.4, -5.3, 3.1, 'tend'], ['garden', 2, -4.2, -3.2, -2.2, 'tend'], ['alchemy', 1, -5.8, 7.4, -2.4, 'tend'], ['garden', 3, 5.8, -4.8, 2.4, 'tend']],
  mine: [['vein', 1, 0.6, 2.9, 3.2, 'draw'], ['vein', 1, -2.4, 1.8, 2.2, 'draw'], ['forge', 1, -1.4, 0.1, -2.4, 'smith'], ['vein', 2, 2.7, 1.2, -2, 'draw'], ['forge', 1, 1.9, 0.6, 2.9, 'smith']],
  train: [['court', 0, -11.4, 9.5, 0.9, 'drill'], ['court', 0, -9.4, 13.2, 0.9, 'drill'], ['pavilion', 1, 0, 0, 0, 'sit'], ['court', 0, -13.2, 5.6, 0.9, 'drill'], ['quarters', 1, -10.6, 21.8, -1.5, 'drill'], ['court', 0, 11.6, -1, -1.2, 'sit'], ['quarters', 2, 2.1, 5.4, 2.1, 'talk']],
};
/** Every post there is work at for a job, in a sect raised this far. */
export function posts(job: string, levels: Record<string, number>): Post[] {
  const lead: Record<string, [number, number][]> = {
    ...WALKS,
    vein: [...WALKS.alchemy.slice(0, 3), ...WALKS.vein.slice(1)],
    pavilion: [[14, -2.5], [23, -9], [28.4, -17.4], ...WALKS.pavilion],
    gate: [[13, 14.7], [24, 23.7], [35, 32.8]],
  };
  const plots: Record<string, [number, number, number]> = { ...PLOTS, gate: GATE, court: [0, 0, 0] };
  return (POSTS[job] ?? []).filter(([id, lv]) => (levels[id] ?? 0) >= lv).map(([id, , x, z, turn, work]) => {
    const [px, pz, r] = plots[id];
    const [c, s] = [Math.cos(r), Math.sin(r)];
    return { x: HOME.x + px + x * c + z * s, z: HOME.z + pz - x * s + z * c, turn: turn + r, work, way: (lead[id] ?? []).map(([a, b]): [number, number] => [HOME.x + a, HOME.z + b]) };
  });
}
