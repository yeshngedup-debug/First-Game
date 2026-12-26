import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../core/math';
import type { Body } from '../data/content';
import { blob, Builder, type PartOpts } from '../world/materials';
import { loadCreature, MODELS, type Creature } from '../world/models';
import { Duelist } from './duelist';
import { Fiend, Flit, FIEND_BONES, FLIT_BONES, STYLES } from './fiend';
import { SKITTER_BONES, Skitter, SLITHER_BONES, Slither, SOAR_BONES, Soar, Wyrm, WYRM_BONES } from './critters';
import { FIGURES } from './figure';
import { Flow } from './flow';
import { Humanoid } from './humanoid';
import { GAITS, Prowl, PROWL_BONES } from './prowl';
import { Rig, type BoneDef } from './rig';

export interface BeastAnim {
  speed: number;
  state: 'move' | 'windup' | 'strike' | 'hurt' | 'dead';
  /** 0..1 progress through windup or strike. */
  t: number;
  /** How high it has hopped, in shares of its size, and how hard it has just come down (0 to 1). */
  hop?: number;
  land?: number;
  /** It holds somebody. */
  grip?: boolean;
  /** How far its nose is in the grass, 0 to 1. */
  graze?: number;
  /** Which of its faces looks ahead, for one that has three. */
  face?: number;
  /** Which blow it is, for bodies that know more than one. */
  move?: string;
  air?: boolean;
  /** Height of the ground at a place in the world, for a beast that sets its paws on it. */
  ground?: (x: number, z: number) => number;
}
type Kind = 'quad' | 'bird' | 'biped' | 'fiend' | 'bat' | 'soar' | 'snake' | 'crawl' | 'sting' | 'wyrm';
interface Model {
  geo: THREE.BufferGeometry;
  bones: BoneDef[];
  kind: Kind;
  size: number;
  /** Sculpted beasts are painted. */
  map?: THREE.Texture;
  relief?: THREE.Texture;
  stuff?: THREE.Texture;
  tint?: string;
}

const idx = (b: BoneDef[]) => Object.fromEntries(b.map((q, i) => [q[0], i])) as Record<string, number>;
/** Body of revolution along z: [radius, z] pairs. */
const hull = (pts: [number, number][], seg = 12) => new THREE.LatheGeometry([...pts].sort((a, b) => a[1] - b[1]).map(([r, z]) => new THREE.Vector2(r, z)), seg).rotateX(Math.PI / 2);

type P3 = [number, number, number];
type Skin = (x: number, y: number, z: number) => [number, number, number, number];
type Paint = NonNullable<PartOpts['paint']>;

/** A smooth tube drawn through points, each with its own [width, depth]. Rounded at both ends. */
function loft(path: P3[], rad: [number, number][], seg = 10, sub = 2) {
  const at = (i: number) => {
    const j = clamp(i, 0, path.length - 1);
    return [...path[j], ...rad[j]];
  };
  const rings: number[][] = [];
  for (let i = 0; i < path.length - 1; i++)
    for (let k = 0; k < sub; k++) {
      const t = k / sub;
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      rings.push(b.map((q, n) => {
        const v = 0.5 * (2 * q + (c[n] - a[n]) * t + (2 * a[n] - 5 * q + 4 * c[n] - d[n]) * t * t + (3 * q - a[n] - 3 * c[n] + d[n]) * t * t * t);
        return n > 2 ? Math.max(0.002, v) : v;
      }));
    }
  rings.push(at(path.length - 1));
  const pos: number[] = [];
  const idx: number[] = [];
  const T = new THREE.Vector3();
  const X = new THREE.Vector3();
  const Y = new THREE.Vector3();
  const end = path[path.length - 1];
  const across = Math.abs(end[0] - path[0][0]) > 0.75 * Math.hypot(end[1] - path[0][1], end[2] - path[0][2]);
  const n = rings.length;
  const tip = (r: number[], s: number) => {
    const q = Math.min(r[3], r[4]) * 0.55 * s;
    pos.push(r[0] + T.x * q, r[1] + T.y * q, r[2] + T.z * q);
  };
  rings.forEach((r, i) => {
    const p = rings[Math.max(0, i - 1)];
    const q = rings[Math.min(n - 1, i + 1)];
    T.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
    X.set(across ? 0 : 1, 0, across ? 1 : 0);
    X.addScaledVector(T, -X.dot(T)).normalize();
    Y.crossVectors(T, X);
    if (!i) tip(r, -1);
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const c = Math.cos(a) * r[3];
      const s = Math.sin(a) * r[4];
      pos.push(r[0] + X.x * c + Y.x * s, r[1] + X.y * c + Y.y * s, r[2] + X.z * c + Y.z * s);
    }
    if (i === n - 1) tip(r, 1);
  });
  const v = (i: number, j: number) => 1 + i * seg + (j % seg);
  for (let j = 0; j < seg; j++) {
    idx.push(0, v(0, j + 1), v(0, j), 1 + n * seg, v(n - 1, j), v(n - 1, j + 1));
    for (let i = 0; i < n - 1; i++) idx.push(v(i, j), v(i, j + 1), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1), v(i + 1, j));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Points along z as [z, y, half width, half height]. */
const along = (r: [number, number, number, number][], seg = 14, sub = 2) => loft(r.map(([z, y]) => [0, y, z]), r.map(([, , w, h]) => [w, h]), seg, sub);
/** Three or more points with one round radius each: [x, y, z, r]. */
const horn = (r: [number, number, number, number][], seg = 6, sub = 2) => loft(r.map(([x, y, z]) => [x, y, z]), r.map((q) => [q[3], q[3]]), seg, sub);

/** A curved, pointed lock of hair rooted at a point: runs along dir, lifts towards up. */
function lock(b: Builder, at: P3, dir: P3, up: P3, l: number, w: number, o: Omit<PartOpts, 'c'>) {
  const Z = new THREE.Vector3(...dir).normalize().negate();
  const Y = new THREE.Vector3(...up);
  Y.addScaledVector(Z, -Y.dot(Z)).normalize();
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(Y, Z), Y, Z).setPosition(...at);
  const g = loft([[0, 0, 0], [0, l * 0.1, -l * 0.45], [0, l * 0.03, -l]], [[w, w * 0.42], [w * 0.78, w * 0.34], [w * 0.06, w * 0.06]], 4, 1).applyMatrix4(m);
  b.add(g, { c: '#fff', line: false, ...o });
}
/** A ring of locks round the body at z, lying back along it like a ruff. */
function ruff(b: Builder, n: number, z: number, y: number, rx: number, ry: number, l: number, w: number, flare: number, o: Omit<PartOpts, 'c'>, from = 0, to = Math.PI * 2, drop = 0) {
  const full = to - from > 6.2;
  for (let i = 0; i < n; i++) {
    const a = from + ((to - from) * (i + (full ? 0.5 : 0))) / (full ? n : Math.max(1, n - 1));
    const c = Math.cos(a);
    const s = Math.sin(a);
    const k = 0.85 + 0.3 * Math.abs(Math.sin(i * 7.3 + z * 31));
    lock(b, [c * rx * 0.92, y + s * ry * 0.92, z], [c * flare, s * flare - drop, -1], [c, s, 0], l * k, w, o);
  }
}
const col = (s: string) => new THREE.Color(s);
const out = new THREE.Color();
/** Coat colouring: darker along the spine, paler below, with the caller's own markings on top. */
function coat(back: string, side: string, belly: string, mark?: (c: THREE.Color, x: number, y: number, z: number, nx: number, ny: number, nz: number) => void): Paint {
  const [a, b, c] = [col(back), col(side), col(belly)];
  return (x, y, z, nx, ny, nz) => {
    out.copy(b).lerp(a, smooth(0.25, 0.9, ny)).lerp(c, smooth(-0.15, -0.7, ny));
    mark?.(out, x, y, z, nx, ny, nz);
    return out;
  };
}

function quadBones(h: number, L: number, sx: number, headR: number, neckUp: number, tails: number): BoneDef[] {
  const b: BoneDef[] = [
    ['root', null, 0, h, 0],
    ['chest', 'root', 0, 0, L * 0.45],
    ['head', 'chest', 0, neckUp, L * 0.55 + headR * 0.5],
    ['jaw', 'head', 0, -headR * 0.3, headR * 0.3],
  ];
  for (const [n, x, z, p] of [['FL', 1, L * 0.22, 'chest'], ['FR', -1, L * 0.22, 'chest'], ['BL', 1, -L * 0.62, 'root'], ['BR', -1, -L * 0.62, 'root']] as const) {
    b.push([`u${n}`, p, x * sx, -h * 0.1, z], [`l${n}`, `u${n}`, 0, -h * 0.42, 0]);
  }
  for (let i = 0; i < tails; i++) b.push([`t${i}`, 'root', 0, h * 0.12, -L * 0.92], [`e${i}`, `t${i}`, 0, 0, -h * 0.55]);
  return b;
}
/** Weights that run from hips to chest to head along the body. */
const spine = (B: Record<string, number>, L: number, n0: number, n1: number): Skin => (_x, _y, z) => {
  if (z > n0) {
    const w = smooth(n0, n1, z);
    return [B.chest, 1 - w, B.head, w];
  }
  const w = smooth(-0.05, L * 0.5, z);
  return [B.root, 1 - w, B.chest, w];
};
/** Four jointed legs. Each row is [y, forward offset, half width, half depth], from shoulder to ankle. */
function legs(b: Builder, B: Record<string, number>, h: number, L: number, sx: number, front: [number, number, number, number][], hind: [number, number, number, number][], o: Omit<PartOpts, 'c'>, foot: (x: number, z: number, bone: number, q: number) => void) {
  const knee = h * 0.48;
  for (const [n, q, z, r] of [['FL', 1, L * 0.67, front], ['FR', -1, L * 0.67, front], ['BL', 1, -L * 0.62, hind], ['BR', -1, -L * 0.62, hind]] as const) {
    const u = B[`u${n}`];
    const l = B[`l${n}`];
    const skin: Skin = (_x, y) => {
      const w = smooth(knee + 0.06, knee - 0.06, y);
      return [u, 1 - w, l, w];
    };
    b.add(loft(r.map(([y, dz], i) => [q * sx * (i ? 1 : 0.86), y, z + dz]), r.map(([, , w, d]) => [w, d]), 8, 2), { c: '#fff', skin, ...o });
    foot(q * sx, z + r[r.length - 1][1], l, q);
  }
}
function brush(b: Builder, B: Record<string, number>, i: number, ty: number, tz: number, l: number, fat: number, o: Omit<PartOpts, 'c'>) {
  const skin: Skin = (_x, _y, z) => {
    const w = smooth(tz - l * 0.4, tz - l * 1.1, z);
    return [B[`t${i}`], 1 - w, B[`e${i}`], w];
  };
  b.add(along([[tz + 0.06, ty, 0.35, 0.35], [tz - l * 0.3, ty, 0.62, 0.62], [tz - l * 0.8, ty, 1, 1], [tz - l * 1.3, ty, 0.9, 0.9], [tz - l * 1.75, ty, 0.12, 0.12]].map(([z, y, w, k]) => [z, y, w * fat, k * fat]), 8), { c: '#fff', skin, ...o });
  for (const [k, r] of [[0.6, 0.85], [1.15, 0.95]]) ruff(b, 5, tz - l * k, ty, r * fat, r * fat, l * 0.6, fat * 0.5, 0.22, { skin, ...o });
}

function canine(kind: 'wolf' | 'fox', boss: boolean): Model {
  const fox = kind === 'fox';
  const [h, L, sx, headR, neckUp] = fox ? [0.62, 0.55, 0.12, 0.155, 0.172] : [0.72, 0.65, 0.15, 0.17, 0.2];
  const tails = fox ? (boss ? 9 : 3) : 1;
  const bones = quadBones(h, L, sx, headR, neckUp, tails);
  const B = idx(bones);
  const b = new Builder();
  // The fox is the wolf's frame drawn lighter.
  const kz = fox ? 0.846 : 1;
  const ky = fox ? 0.861 : 1;
  const kr = fox ? 0.8 : 1;
  const R = (r: [number, number, number, number][], k = kr): [number, number, number, number][] => r.map(([z, y, w, d]) => [z * kz, y * ky, w * k, d * k]);
  const hz = 0.735 * kz;
  const hy = 0.92 * ky;
  const dark = col(fox ? '#4a201a' : '#333d48');
  const pale = col(fox ? '#fff3e2' : '#e4e8e6');
  const fur = coat(fox ? '#b8431c' : '#46525e', fox ? '#e3702f' : '#8492a0', fox ? '#fbeedb' : '#dfe3e1', (c, x, y, z, _nx, ny) => {
    // Pale throat and chest, dark stockings.
    c.lerp(pale, smooth(0.42 * kz, 0.6 * kz, z) * smooth(0.85 * ky, 0.62 * ky, y) * smooth(0.5, 0, ny) * 0.85);
    if (Math.abs(x) > 0.06) c.lerp(fox ? dark : pale, smooth(h * 0.62, h * 0.32, y) * (fox ? 0.95 : 0.6));
  });
  const face = coat(fox ? '#c24a1e' : '#4b5763', fox ? '#ea7c38' : '#8d9aa6', fox ? '#fff5e8' : '#eef0ee', (c, x, y, z, _nx, ny) => {
    // White cheeks and muzzle, a darker bridge.
    c.lerp(pale, smooth(0.035, 0.09, Math.abs(x)) * smooth(hy + 0.05, hy - 0.05, y) * 0.9);
    c.lerp(pale, smooth(hz + 0.12, hz + 0.22, z) * smooth(0.55, 0.1, ny) * 0.8);
  });
  const skin = spine(B, L, 0.48 * kz, 0.76 * kz);
  const coatO = { paint: fur, kind: 8, skin };
  b.add(along(R([[-0.61, 0.75, 0.05, 0.06], [-0.52, 0.745, 0.12, 0.155], [-0.34, 0.75, 0.15, 0.185], [-0.08, 0.745, 0.135, 0.155], [0.16, 0.71, 0.165, 0.22], [0.36, 0.71, 0.165, 0.235], [0.5, 0.79, 0.13, 0.185], [0.62, 0.875, 0.11, 0.14], [0.74, 0.925, 0.095, 0.11]])), { c: '#fff', ...coatO });
  b.add(along(R([[0.6, 0.93, 0.05, 0.06], [0.66, 0.945, 0.118, 0.115], [0.755, 0.945, 0.13, 0.118], [0.845, 0.918, 0.088, 0.086], [0.93, 0.893, 0.058, 0.06], [1.05, 0.882, 0.046, 0.046], [fox ? 1.13 : 1.1, 0.878, 0.03, 0.03]], fox ? 0.88 : 1), 12), { c: '#fff', paint: face, kind: 8, bone: B.head });
  b.add(along(R([[0.8, 0.852, 0.05, 0.026], [0.95, 0.838, 0.038, 0.022], [1.05, 0.836, 0.022, 0.014]]), 8, 1), { c: fox ? '#fbeedb' : '#c9cfcd', bone: B.jaw });
  const nz = (fox ? 1.145 : 1.115) * kz;
  b.ball(0.03, 0, { c: '#16110f', p: [0, 0.895 * ky, nz], s: [1.05, 0.8, 0.8], bone: B.head });
  for (const q of [-1, 1]) {
    // Slanted eyes rimmed in black.
    b.ball(0.034, 0, { c: '#14100f', p: [q * 0.083 * (fox ? 0.86 : 1), 0.958 * ky, 0.852 * kz], s: [0.55, 0.72, 1.05], r: [0.35, q * 0.5, 0], line: false, bone: B.head });
    b.ball(0.023, 0, { c: fox ? '#ffd45a' : '#8fe8ff', kind: 5, p: [q * 0.092 * (fox ? 0.86 : 1), 0.961 * ky, 0.858 * kz], s: [0.55, 0.7, 1.05], r: [0.35, q * 0.5, 0], line: false, bone: B.head });
    // Ears: a cupped shell with a pale inside.
    const eh = fox ? 0.24 : 0.17;
    const ear = (k: number, dz: number, c: string, c2: string) => b.add(new THREE.ConeGeometry(0.066 * k, eh * k, 6, 1).translate(0, eh * 0.5 * k, 0), { c, c2, p: [q * 0.075 * (fox ? 0.9 : 1), 1.035 * ky, 0.695 * kz + dz], r: [-0.16, -q * 0.3, -q * 0.24], s: [1, 1, 0.42], line: k === 1, bone: B.head });
    ear(1, 0, fox ? '#d4602a' : '#66737f', fox ? '#2a1512' : '#2f3943');
    ear(0.74, 0.016, fox ? '#ffe6cf' : '#b9c0c2', fox ? '#7a3a28' : '#69747e');
    for (let i = 0; i < 4; i++) lock(b, [q * 0.1 * kr, (0.92 - i * 0.03) * ky, (0.71 - i * 0.02) * kz], [q * 0.75, -0.45 - i * 0.12, -0.8], [q, 0.4, 0], 0.15 * kr, 0.036, { paint: fur, kind: 8, bone: B.head });
  }
  // Ruff, withers and breeches.
  const big = boss ? 1.35 : 1;
  for (const [z, y, rx, ry, l] of [[0.62, 0.87, 0.105, 0.135, 0.2], [0.51, 0.79, 0.135, 0.185, 0.23], [0.39, 0.72, 0.16, 0.23, 0.22]]) ruff(b, 11, z * kz, y * ky, rx * kr, ry * kr, l * kr * big, 0.052 * kr, 0.42, coatO, 0, Math.PI * 2, 0.25);
  for (let i = 0; i < 9; i++) ruff(b, 2, (0.32 - i * 0.095) * kz, (0.72 + (i > 3 ? 0.012 : 0)) * ky, 0.14 * kr, (i < 4 ? 0.215 : 0.17) * kr, 0.17 * kr * big, 0.042 * kr, 0.22, coatO, 1.35 - (i % 2) * 0.12, 1.79 + (i % 2) * 0.12);
  for (const q of [-1, 1]) for (let i = 0; i < 4; i++) lock(b, [q * sx * 1.15, (0.72 - i * 0.055) * ky, (-0.5 + i * 0.012) * kz], [q * 0.2, -0.8, -0.75], [q * 0.5, 0, -1], 0.14 * kr, 0.04 * kr, { paint: fur, kind: 8, bone: B[q > 0 ? 'uBL' : 'uBR'] });
  legs(b, B, h, L, sx,
    ([[0.77, -0.01, 0.055, 0.1], [0.64, 0, 0.07, 0.105], [0.5, -0.012, 0.052, 0.066], [0.36, 0, 0.04, 0.046], [0.21, 0.004, 0.031, 0.035], [0.08, 0, 0.034, 0.038]] as [number, number, number, number][]).map(([y, d, w, k]) => [y * ky, d, w * kr, k * kr]),
    ([[0.79, 0.02, 0.06, 0.13], [0.63, 0.035, 0.078, 0.135], [0.48, 0.012, 0.055, 0.082], [0.37, -0.045, 0.038, 0.05], [0.28, -0.085, 0.031, 0.038], [0.16, -0.05, 0.028, 0.033], [0.07, -0.035, 0.032, 0.036]] as [number, number, number, number][]).map(([y, d, w, k]) => [y * ky, d, w * kr, k * kr]),
    { paint: fur, kind: 8 },
    (x, z, bone) => {
      b.add(along([[z - 0.03, 0.045, 0.036, 0.034], [z + 0.03, 0.04, 0.047, 0.036], [z + 0.085, 0.028, 0.038, 0.024]], 8, 1).translate(x, 0, 0), { c: fox ? '#2b1512' : '#cfd5d4', kind: 8, bone });
      for (let i = -1; i <= 1; i++) b.add(new THREE.ConeGeometry(0.009, 0.036, 4), { c: '#1d1a1a', p: [x + i * 0.024, 0.02, z + 0.112], r: [1.9, 0, 0], line: false, bone });
    });
  const tz = -L * 0.92;
  const ty = h * 1.12;
  const l = h * 0.55;
  const tip = col(fox ? '#ffdf9a' : '#2f3a45');
  for (let i = 0; i < tails; i++) {
    const tail = coat(fox ? '#c24a1e' : '#46525e', fox ? '#ec7c34' : '#8492a0', fox ? '#f6a25c' : '#c9cfcf', (c, _x, _y, z) => c.lerp(tip, smooth(tz - l * (fox ? 1.35 : 0.95), tz - l * (fox ? 1.75 : 1.35), z)));
    brush(b, B, i, ty, tz, l * (fox ? 1.12 : 1), fox ? 0.125 : 0.1, { paint: tail, kind: 8 });
    // Foxfire burns at the tip of every tail.
    if (fox) b.add(along([[tz - l * 1.62, ty, 0.075, 0.075], [tz - l * 1.85, ty, 0.06, 0.06], [tz - l * 2.25, ty, 0.006, 0.006]], 7), { c: '#ffb45a', c2: '#fff0b0', kind: 5, bone: B[`e${i}`] });
  }
  return { geo: b.build(), bones, kind: 'quad', size: L * 2.2 };
}

function boar(boss: boolean): Model {
  const [h, L, sx, headR] = [0.74, 0.75, 0.22, 0.27];
  const bones = quadBones(h, L, sx, headR, 0.02, 1);
  const B = idx(bones);
  const b = new Builder();
  const fur = coat('#33241e', '#6b4a38', '#4a372c', (c, x, y) => {
    if (Math.abs(x) > 0.1) c.lerp(col('#2a1e1a'), smooth(h * 0.6, h * 0.25, y) * 0.8);
  });
  const face = coat('#3d2b23', '#79543f', '#5a4335', (c, _x, _y, z) => c.lerp(col('#a07a68'), smooth(1.12, 1.3, z) * 0.75));
  const skin = spine(B, L, 0.6, 0.9);
  const o = { paint: fur, kind: 8, skin };
  b.add(along([[-0.81, 0.78, 0.09, 0.1], [-0.7, 0.77, 0.21, 0.25], [-0.45, 0.77, 0.285, 0.33], [-0.1, 0.8, 0.31, 0.36], [0.22, 0.86, 0.335, 0.42], [0.48, 0.86, 0.315, 0.4], [0.68, 0.8, 0.255, 0.31], [0.84, 0.77, 0.2, 0.24]], 16), { c: '#fff', ...o });
  b.add(along([[0.68, 0.79, 0.12, 0.14], [0.76, 0.8, 0.215, 0.225], [0.9, 0.785, 0.205, 0.21], [1.04, 0.73, 0.155, 0.16], [1.18, 0.68, 0.112, 0.112], [1.3, 0.655, 0.098, 0.092]], 14), { c: '#fff', paint: face, kind: 8, bone: B.head });
  // Snout disc and nostrils.
  b.cyl(0.108, 0.1, 0.06, 12, { c: '#b08674', c2: '#94695a', p: [0, 0.655, 1.33], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.92], bone: B.head });
  b.add(along([[0.9, 0.62, 0.11, 0.05], [1.08, 0.59, 0.085, 0.04], [1.24, 0.575, 0.05, 0.025]], 8, 1), { c: '#5a4335', kind: 8, bone: B.jaw });
  const tk = boss ? 1.7 : 1.15;
  for (const q of [-1, 1]) {
    b.ball(0.022, 0, { c: '#2a1714', p: [q * 0.04, 0.665, 1.362], s: [0.8, 1.2, 0.4], line: false, bone: B.head });
    b.ball(0.044, 0, { c: '#140d0b', p: [q * 0.158, 0.835, 1.005], s: [0.5, 0.75, 1], line: false, bone: B.head }).ball(0.028, 0, { c: '#ffb04a', kind: 5, p: [q * 0.172, 0.835, 1.012], s: [0.5, 0.75, 1], line: false, bone: B.head });
    // Heavy brow over each eye.
    b.add(loft([[q * 0.09, 0.9, 1.05], [q * 0.17, 0.885, 1.0], [q * 0.205, 0.85, 0.92]], [[0.02, 0.02], [0.034, 0.03], [0.015, 0.015]], 6), { c: '#33241e', bone: B.head });
    b.add(loft([[q * 0.15, 0.93, 0.8], [q * 0.24, 1.02, 0.79], [q * 0.31, 1.03, 0.82], [q * 0.35, 0.97, 0.87]], [[0.05, 0.02], [0.085, 0.022], [0.06, 0.018], [0.01, 0.008]], 7), { c: '#4a342a', c2: '#2b1d18', kind: 8, bone: B.head });
    const T = (x: number, y: number, z: number, r: number): [number, number, number, number] => [q * (0.1 + (x - 0.1) * tk), 0.62 + (y - 0.62) * tk, 1.14 + (z - 1.14) * tk, r * (0.6 + tk * 0.4)];
    b.add(horn([T(0.09, 0.62, 1.14, 0.034), T(0.17, 0.62, 1.2, 0.034), T(0.215, 0.7, 1.24, 0.026), T(0.21, 0.83, 1.22, 0.004)]), { c: '#b8a684', c2: '#fff6e0', bone: B.head });
    b.add(horn([T(0.09, 0.64, 1.02, 0.026), T(0.16, 0.65, 1.06, 0.024), T(0.185, 0.73, 1.07, 0.003)]), { c: '#b8a684', c2: '#fff6e0', bone: B.head });
  }
  const bristle: Paint = (_x, y) => out.copy(col('#1f1512')).lerp(col('#8a6446'), smooth(1.18, 1.5, y));
  for (let i = 0; i < 17; i++) {
    const z = 0.86 - i * 0.075;
    const top = z > 0.6 ? 0.98 + (0.86 - z) * 0.8 : z > 0.1 ? 1.22 : 1.12;
    for (const q of [-1, 1]) lock(b, [q * (0.035 + (i % 3) * 0.018), top, z], [q * 0.2, 0.75, -0.8], [0, 1, 0.3], (boss ? 0.36 : 0.27) * (1 - Math.abs(i - 6) * 0.035), 0.036, { paint: bristle, kind: 8, skin });
  }
  for (const [z, y, rx, ry] of [[0.66, 0.8, 0.25, 0.31], [0.5, 0.85, 0.305, 0.39]]) ruff(b, 9, z, y, rx, ry, 0.2, 0.06, 0.25, o, -2.6, -0.54, 0.35);
  // Mossy slabs of stone grown into the hide.
  for (let i = 0; i < 6; i++) {
    const a = [0.62, 2.45, 0.85, 2.2, 0.55, 2.55][i];
    const z = 0.36 - i * 0.17;
    b.add(blob(1, 0.45, i, true), { c: '#6d6c61', c2: i % 2 ? '#93a866' : '#aeada0', p: [Math.cos(a) * 0.3, (z > 0 ? 0.86 : 0.78) + Math.sin(a) * 0.36, z], r: [0, 0, a - Math.PI / 2], s: [0.13, 0.07 + (boss ? 0.09 : 0), 0.12], skin });
  }
  legs(b, B, h, L, sx,
    [[0.82, -0.02, 0.09, 0.17], [0.62, 0, 0.115, 0.15], [0.47, 0, 0.085, 0.1], [0.35, 0, 0.062, 0.07], [0.2, 0, 0.05, 0.055], [0.1, 0, 0.052, 0.058]],
    [[0.86, 0.02, 0.09, 0.2], [0.64, 0.03, 0.125, 0.18], [0.47, 0, 0.085, 0.11], [0.36, -0.04, 0.058, 0.07], [0.24, -0.065, 0.046, 0.055], [0.1, -0.03, 0.05, 0.056]],
    { paint: fur, kind: 8 },
    (x, z, bone, _q) => {
      for (const k of [-1, 1]) b.cyl(0.026, 0.036, 0.1, 6, { c: '#120c0b', c2: '#3a2b26', p: [x + k * 0.028, 0.05, z + 0.02], r: [-0.12, 0, 0], s: [1, 1, 1.7], bone });
    });
  const tz = -L * 0.92;
  b.add(horn([[0, h * 1.12, tz, 0.03], [0, h * 1.05, tz - 0.16, 0.02], [0.02, h * 0.95, tz - 0.3, 0.012]]), { c: '#4a342a', bone: B.t0 });
  for (let i = 0; i < 4; i++) lock(b, [0.02, h * 0.96, tz - 0.29], [Math.sin(i * 1.6) * 0.3, -0.9, -0.35 + Math.cos(i * 1.6) * 0.3], [0, 0, 1], 0.17, 0.026, { paint: bristle, kind: 8, bone: B.t0 });
  return { geo: b.build(), bones, kind: 'quad', size: L * 2.2 };
}

function tortoise(boss: boolean): Model {
  const [h, L, sx, headR] = [0.85, 1.15, 0.72, 0.3];
  const bones = quadBones(h, L, sx, headR, 0.06, 1);
  const B = idx(bones);
  const b = new Builder();
  const skin = spine(B, L, 0.95, 1.4);
  const hide = coat('#4a3a34', '#75604f', '#a08468');
  b.add(along([[-1.08, h, 0.25, 0.16], [-0.85, h, 0.6, 0.3], [-0.3, h, 0.82, 0.38], [0.25, h, 0.78, 0.38], [0.75, h, 0.52, 0.3], [1.0, h + 0.02, 0.24, 0.22], [1.3, h + 0.08, 0.19, 0.18]], 16), { c: '#fff', paint: hide, skin });
  const hz = L + headR * 0.5;
  const hy = h + 0.06;
  // A blunt, beaked head under a crest of basalt.
  b.add(along([[hz - 0.26, hy + 0.02, 0.17, 0.16], [hz - 0.05, hy + 0.05, 0.27, 0.23], [hz + 0.16, hy + 0.03, 0.24, 0.2], [hz + 0.36, hy - 0.03, 0.15, 0.14], [hz + 0.5, hy - 0.1, 0.05, 0.07]], 12), { c: '#fff', paint: coat('#52413a', '#84705c', '#b0957a'), bone: B.head });
  b.add(along([[hz + 0.02, hy - 0.16, 0.18, 0.06], [hz + 0.25, hy - 0.17, 0.14, 0.05], [hz + 0.42, hy - 0.16, 0.05, 0.03]], 8, 1), { c: '#8f7760', bone: B.jaw });
  for (const q of [-1, 1]) {
    b.ball(0.06, 0, { c: '#140d0b', p: [q * 0.205, hy + 0.1, hz + 0.17], s: [0.5, 0.8, 1], line: false, bone: B.head }).ball(0.04, 0, { c: '#ff9a3a', kind: 5, p: [q * 0.222, hy + 0.1, hz + 0.18], s: [0.5, 0.75, 1], line: false, bone: B.head });
    b.add(horn([[q * 0.13, hy + 0.2, hz + 0.02, 0.075], [q * 0.22, hy + 0.34, hz - 0.14, 0.055], [q * 0.25, hy + 0.4, hz - 0.36, 0.006]]), { c: '#2c2322', c2: '#ff8a3a', bone: B.head });
    for (let i = 0; i < 3; i++) b.add(blob(1, 0.4, i + q * 3, true), { c: '#3b302e', c2: '#74605a', p: [q * (0.13 + i * 0.03), hy + 0.2 - i * 0.03, hz + 0.18 - i * 0.12], s: [0.07, 0.045, 0.08], bone: B.head });
  }
  legs(b, B, h, L, sx,
    [[0.86, -0.05, 0.2, 0.3], [0.62, 0, 0.26, 0.3], [0.42, 0.02, 0.22, 0.25], [0.24, 0.02, 0.2, 0.22], [0.08, 0.03, 0.23, 0.26]],
    [[0.86, 0.05, 0.2, 0.3], [0.62, 0.02, 0.26, 0.3], [0.42, 0, 0.21, 0.24], [0.24, 0, 0.19, 0.21], [0.08, 0.02, 0.22, 0.25]],
    { paint: hide },
    (x, z, bone, q) => {
      for (let i = -1; i <= 1; i++) b.add(new THREE.ConeGeometry(0.055, 0.16, 5), { c: '#e0cda8', c2: '#8a7458', p: [x + i * 0.12, 0.06, z + 0.26 - Math.abs(i) * 0.04], r: [1.9, 0, 0], bone });
      for (let i = 0; i < 3; i++) b.add(blob(1, 0.4, i, true), { c: '#3b302e', c2: '#74605a', p: [x + q * 0.2, 0.62 - i * 0.16, z - 0.06 + i * 0.05], s: [0.07, 0.09, 0.1], bone });
    });
  // Shell: basalt plates with fire in the seams.
  b.add(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), { c: '#e8420c', c2: '#ff7a22', kind: 5, p: [0, h, -0.08], s: [0.99, 0.92, 1.19], bone: B.root });
  const plate = (x: number, z: number, r: number, lift: number, i: number) => {
    const d = Math.min(0.97, Math.hypot(x, z));
    const y = Math.sqrt(1 - d * d);
    const n = new THREE.Vector3(x, y, z).normalize();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n));
    const at: P3 = [x * 1.0, h + y * 0.93, z * 1.2 - 0.08];
    b.cyl(r * 0.66, r, 0.13, 6, { c: '#2a2121', c2: '#6d5a52', p: at, r: [e.x, e.y, e.z], bone: B.root });
    b.add(new THREE.ConeGeometry(r * 0.6, lift, 6), { c: '#4a3c38', c2: '#8f7a6e', p: [at[0] + n.x * lift * 0.5, at[1] + n.y * lift * 0.5, at[2] + n.z * lift * 0.5], r: [e.x, e.y + i, e.z], bone: B.root });
  };
  const up = boss ? 0.5 : 0.24;
  plate(0, 0, 0.42, up * 1.4, 0);
  for (let i = 0; i < 6; i++) plate(Math.cos((i * Math.PI) / 3) * 0.56, Math.sin((i * Math.PI) / 3) * 0.56, 0.385, up * 1.15, i);
  for (let i = 0; i < 12; i++) plate(Math.cos((i + 0.5) * (Math.PI / 6)) * 0.89, Math.sin((i + 0.5) * (Math.PI / 6)) * 0.89, 0.31, up * 0.8, i);
  b.add(new THREE.TorusGeometry(1.03, 0.1, 7, 24), { c: '#6d5850', p: [0, h, -0.08], r: [Math.PI / 2, 0, 0], s: [1, 1.2, 1], bone: B.root });
  b.add(horn([[0, h * 1.02, -L * 0.88, 0.16], [0, h * 0.94, -L * 0.88 - 0.3, 0.09], [0, h * 0.84, -L * 0.88 - 0.56, 0.01]]), { c: '#75604f', bone: B.t0 });
  return { geo: b.build(), bones, kind: 'quad', size: L * 2.2 };
}

function crane(): Model {
  const bones: BoneDef[] = [
    ['root', null, 0, 1, 0],
    ['neck', 'root', 0, 0.12, 0.36],
    ['head', 'neck', 0, 0.42, 0.26],
    ['wL1', 'root', 0.13, 0.08, 0.08],
    ['wL2', 'wL1', 0.72, 0, 0],
    ['wR1', 'root', -0.13, 0.08, 0.08],
    ['wR2', 'wR1', -0.72, 0, 0],
    ['tail', 'root', 0, 0, -0.42],
    ['legs', 'root', 0, -0.12, -0.12],
  ];
  const B = idx(bones);
  const b = new Builder();
  const white = coat('#ffffff', '#eef3fb', '#c3cfe2');
  b.add(along([[-0.52, 1.0, 0.03, 0.03], [-0.38, 1.0, 0.115, 0.1], [-0.1, 0.98, 0.195, 0.185], [0.16, 1.0, 0.17, 0.18], [0.33, 1.07, 0.1, 0.12], [0.42, 1.13, 0.06, 0.065]], 12), { c: '#fff', paint: white, bone: B.root });
  // The S of the neck, black from the throat down.
  const neck: Skin = (_x, y) => {
    if (y > 1.36) {
      const w = smooth(1.4, 1.54, y);
      return [B.neck, 1 - w, B.head, w];
    }
    const w = smooth(1.02, 1.18, y);
    return [B.root, 1 - w, B.neck, w];
  };
  b.add(loft([[0, 1.05, 0.28], [0, 1.13, 0.42], [0, 1.25, 0.5], [0, 1.38, 0.5], [0, 1.49, 0.535], [0, 1.555, 0.61]], [[0.1, 0.11], [0.066, 0.07], [0.05, 0.052], [0.045, 0.047], [0.047, 0.05], [0.05, 0.055]], 9), {
    c: '#fff', skin: neck, paint: (_x, y) => out.copy(col('#f4f7fd')).lerp(col('#1f2738'), smooth(1.1, 1.2, y) * smooth(1.55, 1.47, y)),
  });
  b.add(along([[0.56, 1.55, 0.04, 0.045], [0.62, 1.57, 0.075, 0.075], [0.7, 1.565, 0.062, 0.06], [0.77, 1.55, 0.03, 0.03]], 9), { c: '#dfe6f2', c2: '#ffffff', bone: B.head });
  b.add(along([[0.58, 1.615, 0.03, 0.02], [0.63, 1.632, 0.052, 0.03], [0.7, 1.618, 0.03, 0.014]], 8, 1), { c: '#e2362e', c2: '#ff6a50', bone: B.head });
  b.add(horn([[0, 1.552, 0.74, 0.028], [0, 1.545, 0.9, 0.016], [0, 1.53, 1.06, 0.003]]), { c: '#d99a3a', c2: '#f3cf7a', bone: B.head });
  /** One flat, round-tipped feather trailing back from a point. */
  const feather = (at: P3, yaw: number, l: number, w: number, c: string, c2: string, bone: number, droop = 0) =>
    b.add(loft([[0, 0, 0.04], [0, 0.012, -l * 0.4], [0, 0.004, -l * 0.82], [0, -0.004, -l]], [[w * 0.32, 0.007], [w * 0.5, 0.009], [w * 0.46, 0.007], [w * 0.14, 0.004]], 6, 1).rotateX(-droop).rotateY(yaw), { c: '#fff', paint: (_x, _y, z) => out.copy(col(c)).lerp(col(c2), smooth(at[2] - l * 0.15, at[2] - l * 0.85, z)), p: at, bone });
  for (const q of [-1, 1]) {
    b.ball(0.019, 0, { c: '#8fc7ff', kind: 5, p: [q * 0.063, 1.578, 0.69], bone: B.head });
    const w1 = q > 0 ? B.wL1 : B.wR1;
    const w2 = q > 0 ? B.wL2 : B.wR2;
    b.add(loft([[q * 0.06, 1.07, 0.1], [q * 0.4, 1.095, 0.17], [q * 0.85, 1.085, 0.11], [q * 1.2, 1.08, 0.08], [q * 1.46, 1.08, 0]], [[0.13, 0.06], [0.115, 0.048], [0.08, 0.036], [0.05, 0.024], [0.012, 0.01]], 8), {
      c: '#dbe5f4', c2: '#ffffff', skin: (x) => { const w = smooth(0.78, 0.92, Math.abs(x)); return [w1, 1 - w, w2, w]; },
    });
    // Coverts over secondaries over storm-lit primaries.
    for (let i = 0; i < 8; i++) feather([q * (0.14 + i * 0.095), 1.062, 0.02], -q * i * 0.02, 0.62 - i * 0.008, 0.15, '#f2f6ff', i % 2 ? '#a9c0e6' : '#bdd0ee', w1, 0.05);
    for (let i = 0; i < 8; i++) feather([q * (0.13 + i * 0.095), 1.098, 0.1], -q * i * 0.02, 0.34, 0.14, '#ffffff', '#dfe8f8', w1, 0.12);
    for (let i = 0; i < 10; i++) feather([q * (0.9 + i * 0.058), 1.064 + i * 0.0015, 0.06 - i * 0.006], -q * (0.1 + i * 0.125), 0.66 + Math.sin(i * 0.35) * 0.16, 0.125, i > 2 ? '#7fa6ea' : '#dfe9ff', i > 1 ? '#18213a' : '#7f9fd4', w2, 0.02);
    for (let i = 0; i < 6; i++) feather([q * (0.88 + i * 0.08), 1.09, 0.1 - i * 0.008], -q * (0.06 + i * 0.12), 0.3, 0.12, '#ffffff', '#cfdcf4', w2, 0.1);
    b.add(horn([[q * 0.06, 0.9, -0.16, 0.034], [q * 0.06, 0.78, -0.34, 0.014], [q * 0.06, 0.66, -0.62, 0.012], [q * 0.06, 0.64, -0.74, 0.004]], 5), { c: '#2c3448', bone: B.legs });
    for (let i = -1; i <= 1; i++) b.add(horn([[q * 0.06, 0.66, -0.64, 0.01], [q * 0.06 + i * 0.04, 0.63, -0.76, 0.003]], 4, 1), { c: '#2c3448', bone: B.legs });
  }
  for (let i = 0; i < 7; i++) feather([(i - 3) * 0.032, 1.01 + (3 - Math.abs(i - 3)) * 0.007, -0.4], (i - 3) * -0.17, 0.5, 0.11, '#e8effc', '#1d2740', B.tail);
  return { geo: b.build(), bones, kind: 'bird', size: 1.7 };
}

function biped(kind: 'ape' | 'imp' | 'brute' | 'lord'): Model {
  const ape = kind === 'ape';
  const S = { ape: 1.35, imp: 0.72, brute: 1.45, lord: 1.55 }[kind];
  const bulk = { ape: 1.25, imp: 0.85, brute: 1.35, lord: 1.12 }[kind];
  const armLen = { ape: 1.35, imp: 1.15, brute: 1.2, lord: 1 }[kind];
  const [c, c2, dark, eye] = {
    ape: ['#9db0c4', '#f1f6fa', '#3a4c66', '#6fd8ff'],
    imp: ['#6a2636', '#b54a54', '#2a141c', '#ffd24a'],
    brute: ['#43283a', '#86495e', '#221520', '#ff7a3a'],
    lord: ['#2c1a26', '#5e3444', '#120c12', '#ff3a4a'],
  }[kind];
  const hip = 0.62 * S;
  const sh = 0.27 * S * bulk;
  const bones: BoneDef[] = [
    ['root', null, 0, hip, 0],
    ['chest', 'root', 0, 0.3 * S, 0],
    ['head', 'chest', 0, 0.34 * S, 0.08 * S],
    ['uL', 'chest', sh, 0.2 * S, 0],
    ['fL', 'uL', 0, -0.3 * S * armLen, 0],
    ['uR', 'chest', -sh, 0.2 * S, 0],
    ['fR', 'uR', 0, -0.3 * S * armLen, 0],
    ['tL', 'root', 0.13 * S * bulk, 0, 0],
    ['sL', 'tL', 0, -0.3 * S, 0],
    ['tR', 'root', -0.13 * S * bulk, 0, 0],
    ['sR', 'tR', 0, -0.3 * S, 0],
  ];
  const B = idx(bones);
  const b = new Builder();
  const cy = hip + 0.3 * S;
  const kind2 = ape ? 8.5 : 0;
  const [cd, cl, ck] = [col(c), col(c2), col(dark)];
  // Lit from above, shaded underneath; the ape's chest is bare hide.
  const hide: Paint = (x, y, z, _nx, ny, nz) => {
    out.copy(cd).lerp(cl, smooth(-0.7, 0.75, ny) * 0.55 + smooth(hip, cy + 0.3 * S, y) * 0.45);
    if (ape) out.lerp(ck, smooth(0.45, 0.75, nz) * smooth(0.17 * S * bulk, 0.1 * S * bulk, Math.abs(x)) * smooth(hip, hip + 0.12 * S, y) * smooth(cy + 0.3 * S, cy + 0.2 * S, y));
    else if (z < 0) out.lerp(ck, smooth(0, -0.9, nz) * 0.35);
    return out;
  };
  const limbC: Paint = (_x, y, _z, _nx, ny) => out.copy(cd).lerp(cl, 0.35 + ny * 0.35).lerp(ck, ape ? 0 : smooth(cy, cy - 0.45 * S, y) * 0.8);
  const torso: Skin = (_x, y) => {
    const w = smooth(hip + 0.05, cy, y);
    return [B.root, 1 - w, B.chest, w];
  };
  const T = ([[-0.13, 0.1, 0.09, 0], [-0.03, 0.185, 0.145, 0], [0.12, 0.18, 0.135, 0.01], [0.28, 0.235, 0.17, 0.015], [0.42, 0.28, 0.18, 0], [0.53, 0.235, 0.145, -0.015], [0.61, 0.12, 0.1, 0.02], [0.67, 0.085, 0.085, 0.05]] as [number, number, number, number][]).map(([y, w, d, z]) => [0, hip + y * S, z * S, w * S * bulk, d * S * bulk]);
  b.add(loft(T.map((r) => [r[0], r[1], r[2]] as P3), T.map((r) => [r[3], r[4]]), 16), { c: '#fff', paint: hide, kind: kind2, skin: torso });
  // Chest and belly muscle.
  for (const q of [-1, 1]) {
    b.ball(0.12 * S * bulk, 1, { c: ape ? dark : c, c2: ape ? '#5a6f8c' : c2, p: [q * 0.105 * S * bulk, cy + 0.11 * S, 0.115 * S * bulk], s: [1, 0.82, 0.55], r: [0, q * 0.25, 0], line: false, bone: B.chest });
    if (!ape) for (let i = 0; i < 2; i++) b.ball(0.062 * S * bulk, 0, { c, c2, p: [q * 0.052 * S * bulk, cy - (0.05 + i * 0.1) * S, 0.118 * S * bulk], s: [1, 0.85, 0.5], line: false, skin: torso });
  }
  const hy = cy + 0.34 * S;
  const hz = 0.08 * S;
  // Skull, heavy brow, and a jaw thrust forward.
  b.add(loft([[0, hy - 0.06 * S, hz], [0, hy + 0.02 * S, hz + 0.005 * S], [0, hy + 0.1 * S, hz - 0.005 * S], [0, hy + 0.18 * S, hz - 0.02 * S], [0, hy + 0.215 * S, hz - 0.03 * S]], [[0.09, 0.1], [0.125, 0.135], [0.132, 0.145], [0.095, 0.105], [0.03, 0.03]].map(([x, z]) => [x * S, z * S]), 12), { c, c2, kind: kind2, bone: B.head });
  b.add(along([[hz + 0.02 * S, hy + 0.0 * S, 0.085 * S, 0.075 * S], [hz + 0.12 * S, hy - 0.005 * S, 0.092 * S, 0.066 * S], [hz + 0.185 * S, hy - 0.012 * S, 0.055 * S, 0.042 * S]], 10), { c: ape ? '#2f3f56' : dark, c2: ape ? '#5f7694' : c2, bone: B.head });
  b.add(loft([[-0.105 * S, hy + 0.105 * S, hz + 0.095 * S], [-0.05 * S, hy + 0.118 * S, hz + 0.14 * S], [0, hy + 0.1 * S, hz + 0.148 * S], [0.05 * S, hy + 0.118 * S, hz + 0.14 * S], [0.105 * S, hy + 0.105 * S, hz + 0.095 * S]], [[0.014, 0.014], [0.03, 0.026], [0.024, 0.022], [0.03, 0.026], [0.014, 0.014]].map(([x, y]) => [x * S, y * S]), 7), { c: ape ? '#31425a' : dark, c2: ape ? '#8a9db5' : c, bone: B.head });
  for (const q of [-1, 1]) {
    b.ball(0.034 * S, 0, { c: '#0c080a', p: [q * 0.054 * S, hy + 0.072 * S, hz + 0.124 * S], s: [1.2, 0.8, 0.5], line: false, bone: B.head });
    b.ball(0.022 * S, 0, { c: eye, kind: 5, p: [q * 0.054 * S, hy + 0.072 * S, hz + 0.139 * S], s: [1.3, 0.7, 0.5], r: [0, 0, q * 0.25], line: false, bone: B.head });
    b.add(horn([[q * 0.036 * S, hy - 0.04 * S, hz + 0.165 * S, 0.013 * S], [q * 0.042 * S, hy + (ape ? -0.015 : 0.0) * S, hz + 0.19 * S, 0.011 * S], [q * 0.04 * S, hy + (ape ? 0.01 : 0.045) * S, hz + 0.192 * S, 0.001 * S]], 5), { c: '#d8c8a4', c2: '#fff8e8', bone: B.head });
    if (!ape) {
      // Horns sweep out, back and up, glowing towards the tip.
      const hn = kind === 'lord' ? 1.5 : kind === 'brute' ? 1.1 : 0.72;
      const r0 = kind === 'imp' ? 0.034 : 0.044;
      const y0 = hy + 0.15 * S;
      b.add(horn([[q * 0.08 * S, y0 - 0.02 * S, hz, r0 * S], [q * (0.08 + 0.11 * hn) * S, y0 + 0.05 * hn * S, hz - 0.05 * S * hn, r0 * 0.86 * S], [q * (0.08 + 0.15 * hn) * S, y0 + 0.17 * hn * S, hz - 0.07 * S * hn, r0 * 0.58 * S], [q * (0.08 + 0.09 * hn) * S, y0 + 0.31 * hn * S, hz - 0.01 * S * hn, 0.003 * S]], 7), { c: '#160d12', c2: '#e2664e', bone: B.head });
      b.add(loft([[q * 0.11 * S, hy + 0.05 * S, hz - 0.01 * S], [q * 0.19 * S, hy + 0.09 * S, hz - 0.03 * S], [q * 0.29 * S, hy + 0.13 * S, hz - 0.07 * S]], [[0.03, 0.012], [0.032, 0.01], [0.003, 0.003]].map(([x, y]) => [x * S, y * S]), 6), { c, c2, bone: B.head });
    } else {
      b.ball(0.045 * S, 0, { c: dark, p: [q * 0.135 * S, hy + 0.05 * S, hz], s: [0.5, 1.1, 0.9], bone: B.head });
      for (let i = 0; i < 6; i++) lock(b, [q * (0.09 + i * 0.006) * S, hy + (0.15 - i * 0.045) * S, hz + 0.055 * S - i * 0.006 * S], [q * 0.8, 0.25 - i * 0.24, -0.45], [q * 0.5, 0.3, 1], 0.13 * S, 0.034 * S, { paint: hide, kind: 8.5, bone: B.head });
    }
    const n = q > 0 ? 'L' : 'R';
    const U = B[`u${n}`];
    const F = B[`f${n}`];
    const ax = q * sh;
    const ay = cy + 0.2 * S;
    const al = 0.3 * S * armLen;
    const k = S * bulk;
    const arm: Skin = (_x, y) => {
      const w = smooth(ay - al + 0.05 * S, ay - al - 0.05 * S, y);
      return [U, 1 - w, F, w];
    };
    b.add(loft([[ax - q * 0.05 * k, ay + 0.07 * S, 0], [ax, ay - 0.01 * S, 0], [ax + q * 0.012 * k, ay - al * 0.45, 0.005 * S], [ax, ay - al, -0.008 * S], [ax + q * 0.008 * k, ay - al * 1.32, 0], [ax, ay - al * 1.88, 0.012 * S]], [[0.075, 0.085], [0.112, 0.118], [0.092, 0.1], [0.066, 0.072], ape ? [0.102, 0.108] : [0.082, 0.088], [0.054, 0.058]].map(([x, z]) => [x * k, z * k]), 10), { c: '#fff', paint: ape ? hide : limbC, kind: kind2, skin: arm });
    // Palm, thumb and three curled fingers.
    const wy = ay - al * 1.96;
    b.ball(0.068 * k, 1, { c: dark, c2: ape ? '#566b88' : c, p: [ax, wy - 0.03 * S, 0.02 * S], s: [0.8, 1.05, 1.05], bone: F });
    for (let i = 0; i < 4; i++) {
      const fz = (i < 3 ? (i - 1) * 0.044 : 0.06) * k + 0.02 * S;
      const ox = (i < 3 ? 0.012 : -0.045) * q * k;
      b.add(horn([[ax + ox, wy - 0.06 * k, fz, 0.022 * k], [ax + ox + (i < 3 ? q * 0.014 * k : 0), wy - 0.13 * k, fz + 0.012 * k, 0.02 * k], [ax + ox - q * 0.02 * k, wy - 0.18 * k, fz + 0.012 * k, 0.012 * k]], 5), { c: dark, c2: ape ? '#4a5f7c' : c, bone: F });
      if (!ape) b.add(horn([[ax + ox - q * 0.018 * k, wy - 0.17 * k, fz + 0.012 * k, 0.013 * k], [ax + ox - q * 0.05 * k, wy - 0.25 * k, fz + 0.03 * k, 0.001 * k]], 4, 1), { c: '#fff2d8', c2: '#a08a70', bone: F });
    }
    const lx = q * 0.13 * k;
    const leg: Skin = (_x, y) => {
      const w = smooth(hip - 0.25 * S, hip - 0.35 * S, y);
      return [B[`t${n}`], 1 - w, B[`s${n}`], w];
    };
    b.add(loft([[lx * 0.85, hip + 0.03 * S, 0], [lx, hip - 0.1 * S, 0.012 * S], [lx, hip - 0.29 * S, 0.012 * S], [lx, hip - 0.4 * S, -0.012 * S], [lx, hip - 0.55 * S, 0]], [[0.095, 0.11], [0.112, 0.122], [0.074, 0.08], [0.08, 0.09], [0.054, 0.06]].map(([x, z]) => [x * k, z * k]), 9), { c: '#fff', paint: ape ? hide : limbC, kind: kind2, skin: leg });
    b.add(along([[-0.07, 0.05, 0.05, 0.05], [0.04, 0.05, 0.065, 0.05], [0.15, 0.032, 0.06, 0.03]].map(([z, y, w, h2]) => [z * S, y * S, w * k, h2 * S]), 8, 1).translate(lx, 0, 0), { c: dark, c2: ape ? '#4a5f7c' : c, bone: B[`s${n}`] });
    if (!ape) for (let i = -1; i <= 1; i++) b.add(new THREE.ConeGeometry(0.018 * S, 0.08 * S, 4), { c: '#fff2d8', c2: '#a08a70', p: [lx + i * 0.035 * k, 0.025 * S, 0.2 * S], r: [1.75, 0, 0], bone: B[`s${n}`] });
    if (ape) {
      // Shag hanging from the shoulders, forearms and thighs.
      for (let i = 0; i < 22; i++) {
        const a = i * 2.4;
        const t = i / 22;
        const r = (0.118 - t * 0.03) * k;
        const y = ay + 0.05 * S - t * al * 0.8;
        lock(b, [ax + Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a) * 0.5, -1, Math.sin(a) * 0.5], [Math.cos(a), 0.2, Math.sin(a)], 0.2 * S, 0.05 * S, { paint: hide, kind: 8.5, bone: U });
        if (i < 16) lock(b, [ax + Math.cos(a) * 0.09 * k, ay - al * (1.15 + t * 0.7), Math.sin(a) * 0.09 * k], [Math.cos(a) * 0.45, -1, Math.sin(a) * 0.45], [Math.cos(a), 0.2, Math.sin(a)], 0.16 * S, 0.04 * S, { paint: hide, kind: 8.5, bone: F });
        if (i < 12) lock(b, [lx + Math.cos(a) * 0.1 * k, hip - (0.05 + t * 0.3) * S, Math.sin(a) * 0.105 * k], [Math.cos(a) * 0.4, -1, Math.sin(a) * 0.4], [Math.cos(a), 0.2, Math.sin(a)], 0.16 * S, 0.045 * S, { paint: hide, kind: 8.5, bone: B[`t${n}`] });
      }
    }
  }
  if (ape) {
    // Mane down the back, and ice grown through it.
    for (let i = 0; i < 30; i++) {
      const row = Math.floor(i / 6);
      const a = Math.PI * (1.08 + ((i % 6) + (row % 2) * 0.5) * 0.15);
      const y = cy + (0.27 - row * 0.105) * S;
      lock(b, [Math.cos(a) * (0.25 - row * 0.02) * S * bulk, y, Math.sin(a) * 0.15 * S * bulk], [Math.cos(a) * 0.4, -1, Math.sin(a) * 0.55], [Math.cos(a), 0.2, Math.sin(a)], 0.24 * S, 0.062 * S, { paint: hide, kind: 8.5, skin: torso });
    }
    for (let i = 0; i < 9; i++) lock(b, [Math.sin(i * 2.1) * 0.05 * S, hy + (0.2 - i * 0.012) * S, hz - i * 0.014 * S], [Math.sin(i * 2.1) * 0.5, 0.5, -0.9], [0, 1, 0], 0.13 * S, 0.034 * S, { paint: hide, kind: 8.5, bone: B.head });
    for (let i = 0; i < 7; i++) {
      const x = (i - 3) * 0.085 * S;
      const l = (0.3 - Math.abs(i - 3) * 0.05) * S;
      b.add(new THREE.ConeGeometry(0.05 * S, l, 5).translate(0, l * 0.4, 0), { c: '#3f9fd0', c2: '#e8fbff', kind: 7, p: [x, cy + (0.24 - Math.abs(i - 3) * 0.015) * S, -0.16 * S * bulk], r: [-0.75, i, -(i - 3) * 0.2], bone: B.chest });
    }
  } else {
    // Glowing veins across the ribs, and scraps of armour.
    for (const q of [-1, 1]) for (let i = 0; i < 3; i++) b.add(horn([[q * 0.02 * S * bulk, cy + (0.07 - i * 0.075) * S, 0.178 * S * bulk, 0.004 * S], [q * (0.085 + i * 0.006) * S * bulk, cy + (0.045 - i * 0.075) * S, 0.17 * S * bulk, 0.009 * S], [q * 0.165 * S * bulk, cy + (0.085 - i * 0.075) * S, 0.118 * S * bulk, 0.003 * S]], 4), { c: eye, kind: 5, line: false, skin: torso });
    // Ragged kilt under a studded belt.
    b.add(new THREE.CylinderGeometry(0.19 * S * bulk, 0.2 * S * bulk, 0.075 * S, 14), { c: '#3a2422', c2: '#7a4a36', p: [0, hip + 0.0 * S, 0], s: [1.02, 1, 0.82], bone: B.root });
    b.ball(0.04 * S, 0, { c: '#c9a04a', p: [0, hip, 0.165 * S * bulk], s: [1, 1, 0.5], bone: B.root });
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + 0.2;
      const l = (0.24 + (i % 3) * 0.05) * S;
      b.add(loft([[0, 0, 0], [0, -l * 0.55, 0.02 * S], [0, -l, 0.035 * S]], [[0.062, 0.012], [0.066, 0.01], [0.012, 0.006]].map(([x, z]) => [x * S * bulk, z * S]), 6, 1).rotateY(a), { c: '#1d1216', c2: i % 2 ? '#6a2a2c' : '#53262a', p: [Math.sin(a) * 0.185 * S * bulk, hip - 0.01 * S, Math.cos(a) * 0.15 * S * bulk], bone: B.root });
    }
    if (kind !== 'imp')
      for (const q of [-1, 1]) {
        for (let i = 0; i < 3; i++) b.add(new THREE.SphereGeometry(0.165 * S, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), { c: '#1d1519', c2: '#8a5040', p: [q * (0.285 + i * 0.04) * S * bulk, cy + (0.23 - i * 0.075) * S, 0], r: [0, 0, -q * (0.45 + i * 0.28)], s: [1, 0.72, 1.12], bone: B[q > 0 ? 'uL' : 'uR'] });
        for (let i = 0; i < 2; i++) b.add(horn([[q * (0.3 + i * 0.09) * S * bulk, cy + (0.32 - i * 0.05) * S, 0, 0.032 * S], [q * (0.36 + i * 0.1) * S * bulk, cy + (0.42 - i * 0.06) * S, 0, 0.018 * S], [q * (0.37 + i * 0.13) * S * bulk, cy + (0.53 - i * 0.08) * S, 0, 0.002 * S]]), { c: '#2a1a1e', c2: '#d9684a', bone: B[q > 0 ? 'uL' : 'uR'] });
        b.cyl(0.085 * S * bulk, 0.07 * S * bulk, 0.13 * S, 9, { c: '#231619', c2: '#7a4438', p: [q * sh, cy + 0.2 * S - 0.3 * S * armLen * 1.5, 0.006 * S], s: [1.12, 1, 1.16], bone: B[q > 0 ? 'fL' : 'fR'] });
      }
  }
  if (kind === 'lord') {
    const al = 0.6 * S;
    const x = -sh;
    const y = cy + 0.2 * S - al;
    b.cyl(0.028 * S, 0.028 * S, 1.5 * S, 6, { c: '#1a1016', p: [x, y, 0.3 * S], r: [Math.PI / 2, 0, 0], bone: B.fR });
    for (let i = 0; i < 4; i++) b.add(new THREE.TorusGeometry(0.031 * S, 0.008 * S, 4, 8), { c: '#c9a04a', p: [x, y, (-0.1 + i * 0.26) * S], bone: B.fR });
    b.add(new THREE.CylinderGeometry(0.34 * S, 0.34 * S, 0.03 * S, 20, 1, false, 0, Math.PI * 1.1), { c: '#3a2a30', c2: '#c8c0c0', p: [x, y, 0.98 * S], r: [0, 0, Math.PI / 2], bone: B.fR });
    b.add(new THREE.TorusGeometry(0.33 * S, 0.018 * S, 4, 20, Math.PI * 1.1), { c: '#ff4a4a', kind: 5, p: [x, y, 0.98 * S], r: [0, Math.PI / 2, 0], bone: B.fR });
    // A torn war cloak.
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i - 3) * 0.3;
      const l = (1.0 + (i % 2) * 0.12) * S;
      b.add(loft([[0, 0, 0], [0, -l * 0.5, 0.1 * S], [0, -l * 0.9, 0.24 * S], [0, -l, 0.28 * S]], [[0.075, 0.014], [0.11, 0.012], [0.12, 0.01], [0.02, 0.006]].map(([w, d]) => [w * S, d * S]), 6).rotateY(a), { c: '#3a0c14', c2: '#b02838', p: [Math.sin(a) * 0.2 * S, cy + 0.26 * S, Math.cos(a) * 0.17 * S], bone: B.chest });
    }
    for (let i = 0; i < 5; i++) b.add(new THREE.ConeGeometry(0.026 * S, (0.24 - Math.abs(i - 2) * 0.05) * S, 5), { c: '#c9a04a', c2: '#ffe6a0', p: [(i - 2) * 0.052 * S, hy + 0.23 * S, hz + (0.04 - Math.abs(i - 2) * 0.015) * S], r: [0.1, 0, -(i - 2) * 0.16], bone: B.head });
  }
  return { geo: b.build(), bones, kind: 'biped', size: S * 1.6 };
}
const cache = new Map<string, Model>();
/** Uses a sculpted wolf from now on, in place of the one built here. */
export function useWolf(c: Creature | null) {
  if (!c) return;
  const size = 1.43;
  cache.set('wolf', { geo: c.geo, bones: c.bones, map: c.map, kind: 'quad', size });
  cache.set('wolf*', { geo: c.alpha, bones: c.bones, map: c.map, tint: '#a9b2c4', kind: 'quad', size });
}
/** Whose body stands in for a demon that could not be fetched. */
const STAND_IN: Partial<Record<Body, Body>> = { ox: 'brute', horse: 'brute', asura: 'lord', hound: 'wolf', bat: 'crane', corpse: 'imp', bride: 'imp', golem: 'brute', dragon: 'wolf', phoenix: 'crane', whitetiger: 'wolf', guardian: 'tortoise', qilin: 'wolf', tiger: 'wolf', serpent: 'wolf', spider: 'wolf', scorpion: 'wolf', deer: 'wolf', hare: 'fox', panda: 'boar', buffalo: 'boar' };
/** The sculpted bodies: how big each is, and how it moves. */
export const FIENDS: Record<string, { size: number; kind: Kind; needs: string[] }> = {
  imp: { size: 1.3, kind: 'fiend', needs: FIEND_BONES },
  brute: { size: 2.4, kind: 'fiend', needs: FIEND_BONES },
  lord: { size: 2.6, kind: 'fiend', needs: FIEND_BONES },
  ox: { size: 2.6, kind: 'fiend', needs: FIEND_BONES },
  horse: { size: 2.6, kind: 'fiend', needs: FIEND_BONES },
  asura: { size: 3.5, kind: 'fiend', needs: FIEND_BONES },
  hound: { size: 1.4, kind: 'quad', needs: PROWL_BONES },
  bat: { size: 1.9, kind: 'bat', needs: FLIT_BONES },
  boar: { size: 1.7, kind: 'quad', needs: PROWL_BONES },
  fox: { size: 1.5, kind: 'quad', needs: PROWL_BONES },
  tortoise: { size: 2.4, kind: 'quad', needs: PROWL_BONES },
  crane: { size: 2.6, kind: 'soar', needs: SOAR_BONES },
  ape: { size: 2.5, kind: 'fiend', needs: FIEND_BONES },
  tiger: { size: 2.4, kind: 'quad', needs: PROWL_BONES },
  serpent: { size: 4.6, kind: 'snake', needs: SLITHER_BONES },
  spider: { size: 2.2, kind: 'crawl', needs: SKITTER_BONES },
  scorpion: { size: 2.4, kind: 'sting', needs: SKITTER_BONES.filter((n) => n !== 'tail') },
  golem: { size: 3.2, kind: 'fiend', needs: FIEND_BONES },
  dragon: { size: 6, kind: 'wyrm', needs: WYRM_BONES },
  phoenix: { size: 3.6, kind: 'soar', needs: SOAR_BONES },
  whitetiger: { size: 2.4, kind: 'quad', needs: PROWL_BONES },
  guardian: { size: 2.8, kind: 'quad', needs: [...PROWL_BONES, 'sn0', 'sn1', 'sn2', 'sn3', 'snh', 'snj'] },
  qilin: { size: 2.6, kind: 'quad', needs: PROWL_BONES },
  deer: { size: 1.9, kind: 'quad', needs: PROWL_BONES },
  hare: { size: 0.7, kind: 'quad', needs: PROWL_BONES },
  panda: { size: 1.4, kind: 'quad', needs: PROWL_BONES },
  buffalo: { size: 2.3, kind: 'quad', needs: PROWL_BONES },
};
export function useFiend(body: string, c: Creature | null) {
  if (!c) return;
  const { size, kind } = FIENDS[body];
  const m: Model = { geo: c.geo, bones: c.bones, map: c.map, relief: c.relief, stuff: c.stuff, kind, size };
  cache.set(body, m);
  // Leaders wear more: tusks, crags, horns, or six tails besides the three.
  cache.set(body + '*', { ...m, geo: c.alpha });
}
/** Bodies that have been asked for, those that have come, and when each was last wanted, in seconds of play. */
const asked = new Map<string, Promise<void>>();
const here = new Set<string>();
const wanted = new Map<string, number>();
/** Their pictures, until the graphics card has them. */
const unseen: THREE.Texture[] = [];
let line: Promise<unknown> = Promise.resolve();
/** Whether a body can be worn. Wolves and people are always at hand. */
export const bodyHere = (b: string) => !(b in FIENDS) || here.has(b);
/** Fetches a body, one after another so that no two are unpacked in the same moment. A file that will not come leaves its stand-in. */
export function bringBody(b: string, now = 0): Promise<void> {
  if (!(b in FIENDS)) return Promise.resolve();
  wanted.set(b, Math.max(now, wanted.get(b) ?? 0));
  let p = asked.get(b);
  if (!p) {
    line = p = Promise.all([loadCreature(MODELS[`../assets/${b}.glb`], FIENDS[b].needs), line]).then(([c]) => {
      useFiend(b, c);
      if (c) for (const t of [c.map, c.relief, c.stuff]) if (t) unseen.push(t);
      here.add(b);
    });
    asked.set(b, p);
  }
  return p;
}
/** The next picture the card should be given, so that it does not have to take them all when the beast first shows. */
export const nextPicture = () => unseen.shift();
/** How many bodies are kept at hand, and for how long one that nobody has asked for is still among them. */
const [KEEP, LINGER] = [9, 40];
/** One body that may go: too many are here, nobody wears it, and it is the one that has been left alone the longest. */
export function idleBody(now: number, worn: (b: string) => boolean): string | null {
  if (here.size <= KEEP) return null;
  let [out, since] = [null as string | null, now - LINGER];
  for (const b of here) if ((wanted.get(b) ?? 0) < since && !worn(b)) [out, since] = [b, wanted.get(b) ?? 0];
  return out;
}
export function dropBody(b: string) {
  const [m, lead] = [cache.get(b), cache.get(b + '*')];
  for (const k of [b, b + '*']) cache.delete(k);
  asked.delete(b);
  here.delete(b);
  m?.geo.dispose();
  lead?.geo.dispose();
  for (const t of [m?.map, m?.relief, m?.stuff]) {
    t?.dispose();
    if (t && unseen.includes(t)) unseen.splice(unseen.indexOf(t), 1);
  }
}
function model(body: Exclude<Body, 'cultivator' | 'duelist'>, boss: boolean): Model {
  const key = body + (boss ? '*' : '');
  let m = cache.get(key);
  if (!m) {
    const b = STAND_IN[body] ?? body;
    m = b === 'wolf' || b === 'fox' ? canine(b, boss) : b === 'boar' ? boar(boss) : b === 'tortoise' ? tortoise(boss) : b === 'crane' ? crane() : biped(b as 'imp');
    // Until the real one is here this is only lent.
    if (bodyHere(body)) cache.set(key, m);
  }
  return m;
}

/** Whatever an enemy wears: a body on a rig that can be moved. */
export interface EnemyModel {
  body: Body;
  rig: Rig;
  animate(dt: number, a: BeastAnim): void;
  /** Who wants to know when one of its feet comes down hard. */
  tread?(f?: () => void): void;
}
/** A fallen cultivator fights with the same body and gestures as the hero, empty-handed. */
class Fallen implements EnemyModel {
  body: Body = 'cultivator';
  private human = new Humanoid({ female: false, robe: '#a9abbd', trim: '#6b2733', inner: '#26252e', hair: '#141118', eye: '#ff3b30', style: 'long', mark: '#a81f2c', skin: '#dcd9e4', figure: 'demon' }, 'none');
  rig = this.human.rig;
  animate(dt: number, a: BeastAnim) {
    const act = a.state === 'windup' ? 'raise' : a.state === 'strike' ? 'cast' : a.state === 'hurt' ? 'hurt' : null;
    this.human.animate(dt, { mode: a.state === 'dead' ? 'dead' : 'ground', speed: a.speed, act: act && { name: act, t: a.t }, ground: a.ground });
  }
}
const [aim, turned] = [new THREE.Quaternion(), new THREE.Euler()];
/** Sculpted like the people, but the dead have ways of their own: whatever is not said here they do as people do. */
abstract class Ghost implements EnemyModel {
  protected t = Math.random() * 9;
  protected wind = 0;
  protected hit = 0;
  protected hurt = 0;
  protected dead = 0;
  protected go = 0;
  private flow: Flow;
  rig: Rig;
  constructor(public body: Body, protected human: Humanoid) {
    this.rig = human.rig;
    // Clothes and hair have a will of their own already.
    this.flow = new Flow(this.rig.bones, /^(sk\d|hair|scarf)/);
    const ready = this.rig.onReset;
    this.rig.onReset = () => {
      ready?.();
      this.flow.reset();
      this.wind = this.hit = this.hurt = this.dead = this.go = 0;
    };
  }
  animate(dt: number, a: BeastAnim) {
    this.t += dt;
    this.flow.before();
    this.human.animate(dt, { mode: a.state === 'dead' ? 'dead' : 'ground', speed: 0, act: a.state === 'hurt' ? { name: 'hurt', t: a.t } : null, ground: a.ground });
    this.wind = damp(this.wind, a.state === 'windup' ? smooth(0, 0.6, a.t) : 0, a.state === 'strike' ? 30 : 11, dt);
    this.hit = damp(this.hit, a.state === 'strike' ? 1 : 0, a.state === 'strike' ? 24 : 6, dt);
    this.hurt = damp(this.hurt, a.state === 'hurt' ? 1 : 0, 14, dt);
    this.dead = damp(this.dead, a.state === 'dead' ? 1 : 0, 9, dt);
    this.go = damp(this.go, clamp(a.speed / 4), 6, dt);
    this.pose(a, 1 - this.dead, this.rig.bones);
    this.flow.after(dt, a);
  }
  protected abstract pose(a: BeastAnim, live: number, b: Record<string, THREE.Bone>): void;
  /** Turns a bone towards an angle by the share k. */
  protected to(b: THREE.Bone, k: number, x: number, y = 0, z = 0) {
    b.quaternion.slerp(aim.setFromEuler(turned.set(x, y, z, b.rotation.order)), k);
  }
  protected fingers(s: 'L' | 'R', k: number, curl: number) {
    const { bones: b } = this.rig, q = s === 'L' ? 1 : -1;
    // They were made closed about a hilt; turned outwards they open.
    this.to(b['fing' + s], k, 0, 0, q * (0.35 - curl * 0.4));
    this.to(b['tips' + s], k, 0, 0, q * (1.15 - curl * 0.8));
    this.to(b['ends' + s], k, 0, 0, q * (0.95 - curl * 0.7));
    this.to(b['thumb' + s], k, 0.1, q * -0.3, q * 0.4);
  }
  protected trail(k: number, sway: number) {
    const b = this.rig.bones;
    for (const n in b) {
      const m = /^sk(\d)(\d)$/.exec(n);
      if (m) b[n].rotation.x += k * (m[2] === '1' ? 1 : 0.45) + Math.sin(this.t * 1.7 + +m[1] * 1.3 - +m[2]) * sway;
      else if (/^hair[LR]?[123]$/.test(n)) b[n].rotation.x += k * 0.5 + Math.sin(this.t * 1.3 - +n.slice(-1) + (n[4] === 'L' ? 1 : 0)) * sway;
    }
  }
}
/** Stiff as a board, arms held out, it goes by leaps. */
class Hopper extends Ghost {
  /** How far the knees have given after a leap. They take a moment to do it, however hard it came down. */
  private sag = 0;
  animate(dt: number, a: BeastAnim) {
    const land = a.land ?? 0;
    this.sag = damp(this.sag, land, land > this.sag ? 26 : 90, dt);
    super.animate(dt, a);
  }
  constructor() {
    super('corpse', new Humanoid({ female: false, robe: '#22386a', trim: '#7fa5b8', inner: '#33405c', hair: '#17191d', eye: '#b4c2b8', style: 'long', skin: '#b4c0b2', figure: 'corpse' }, 'none'));
  }
  protected pose(a: BeastAnim, live: number, b: Record<string, THREE.Bone>) {
    const { t, wind, hit, hurt } = this;
    const hop = a.hop ?? 0, land = this.sag;
    const twitch = Math.sin(t * 31) * Math.max(0, Math.sin(t * 1.9) - 0.93) * 2;
    // The knees hardly give, only when it comes down or gathers itself.
    const give = (land * 0.5 + wind * 0.5) * live, up = clamp(hop * 3) * live;
    b.hips.position.y += hop - (1 - Math.cos(give)) * 0.86 * live;
    b.hips.rotation.x += (0.05 + wind * 0.16 - up * 0.1 + hit * 0.12) * live;
    b.chest.rotation.x += (-wind * 0.2 + hit * 0.22 + land * 0.12 - hurt * 0.2) * live;
    b.head.rotation.x += (wind * 0.1 - land * 0.14 + twitch * 0.2) * live;
    b.head.rotation.z += (0.09 + twitch) * live;
    for (const [s, q] of [['L', 1], ['R', -1]] as const) {
      this.to(b['uArm' + s], live, -1.42 - wind * 0.45 + hit * 0.12 + land * 0.12 - hop * 0.15 + Math.sin(t * 1.1 + q) * 0.02, q * (a.grip ? 0.32 : 0.04) * -1, q * (0.03 + wind * 0.12 - (a.grip ? 0.2 : 0)));
      this.to(b['fArm' + s], live, -0.06 - wind * 0.25 - (a.grip ? 0.55 : 0), 0, 0);
      this.to(b['hand' + s], live, 0.16 + wind * 0.5 - hit * 0.4 + twitch * 0.5, 0, 0);
      this.fingers(s, live, a.grip ? 0.8 : 0.12 + wind * 0.3);
      this.to(b['thigh' + s], live, -give - up * 0.12, 0, 0);
      this.to(b['shin' + s], live, give * 2 + up * 0.34, 0, 0);
      this.to(b['knee' + s], live, give + up * 0.17, 0, 0);
      this.to(b['foot' + s], live, -give + up * 0.5, 0, 0);
    }
    this.trail((up * -0.12 + land * 0.1) * live, 0.012 * live);
  }
}
/** Her feet do not reach the ground, and her clothes hang in a wind nobody else can feel. */
class Mourner extends Ghost {
  constructor() {
    super('bride', new Humanoid({ female: true, robe: '#a81826', trim: '#160a10', inner: '#160a10', hair: '#100c12', eye: '#b80f20', style: 'long', skin: '#f0eff4', figure: 'bride' }, 'none'));
  }
  protected pose(a: BeastAnim, live: number, b: Record<string, THREE.Bone>) {
    const { t, wind, hit, hurt, go } = this;
    const call = a.move === 'raise' ? 1 : 0, cry = wind * (1 - call), call_ = Math.max(wind, hit) * call, cast = hit * (1 - call);
    b.hips.position.y += (0.26 + Math.sin(t * 1.35) * 0.055 + call_ * 0.4) * live;
    b.hips.rotation.x += (0.06 + go * 0.3 - cry * 0.22 + cast * 0.24 - call_ * 0.18) * live;
    b.hips.rotation.z += Math.sin(t * 0.8) * 0.04 * live;
    b.chest.rotation.x += (-cry * 0.25 + cast * 0.25 - call_ * 0.25 - hurt * 0.25 - go * 0.1) * live;
    // Her head hangs to one side until she has chosen somebody.
    const calm = 1 - Math.max(wind, hit);
    b.head.rotation.x += (0.14 * calm - go * 0.16 - call_ * 0.35 + cry * 0.12) * live;
    b.head.rotation.z += (0.2 * calm * (0.8 + 0.2 * Math.sin(t * 0.7)) + Math.sin(t * 23) * 0.03 * cry) * live;
    for (const [s, q] of [['L', 1], ['R', -1]] as const) {
      const lag = Math.sin(t * 1.1 + q * 0.9);
      const reach = q > 0 ? go : go * 0.45;
      let [x, y, z, f, h] = [-0.12 + lag * 0.05 - reach * 1.15, 0, 0.2 + 0.05 * lag, -0.42 + reach * 0.25, 0.55 - reach * 0.4];
      const mix = (k: number, v: number[]) => ([x, y, z, f, h] = [x, y, z, f, h].map((c, i) => c + (v[i] - c) * k));
      mix(cry, [-0.75, 0, 1.15, -0.9, -0.5]);
      mix(cast, [-1.5, -0.12, 0.05, -0.05, -0.35]);
      mix(call_, [-2.2 + lag * 0.06, 0, 0.75, -0.35, -0.8]);
      this.to(b['uArm' + s], live, x, q * y, q * z);
      this.to(b['fArm' + s], live, f, 0, 0);
      this.to(b['hand' + s], live, h, 0, 0);
      this.fingers(s, live, 0.25 + cry * 0.4 - cast * 0.3);
      this.to(b['thigh' + s], live, 0.1 + go * 0.2 + q * 0.05 * lag, 0, 0);
      this.to(b['shin' + s], live, 0.28 + go * 0.3, 0, 0);
      this.to(b['knee' + s], live, 0.14 + go * 0.15, 0, 0);
      this.to(b['foot' + s], live, 0.85, 0, 0);
    }
    this.trail((0.05 + go * 0.4 - cast * 0.15 + call_ * 0.05) * live, 0.06 * live);
  }
}
export function enemyModel(body: Body, boss: boolean, who = 0, arms = ''): EnemyModel {
  if (body === 'cultivator') return new Fallen();
  if (body === 'duelist') return new Duelist(who, arms);
  if (body === 'corpse' && FIGURES.corpse) return new Hopper();
  if (body === 'bride' && FIGURES.bride) return new Mourner();
  return new BeastModel(body, boss);
}

class BeastModel implements EnemyModel {
  rig: Rig;
  private kind: Kind;
  private ph = Math.random() * 6;
  private t = Math.random() * 9;
  private tails: number;
  private mover?: { animate(dt: number, a: BeastAnim): void; onStep?: () => void };
  private flow?: Flow;
  tread(f?: () => void) {
    if (this.mover) this.mover.onStep = f;
  }
  constructor(public body: Exclude<Body, 'cultivator' | 'duelist'>, boss = false) {
    const m = model(body, boss);
    this.kind = m.kind;
    this.tails = m.bones.filter((b) => b[0][0] === 't' && /\d/.test(b[0])).length;
    this.rig = new Rig(m.geo, m.bones, { outline: m.map ? 0.006 : 0.01, size: m.size, map: m.map, tint: m.tint, relief: m.relief, stuff: m.stuff });
    if (m.kind === 'fiend') this.mover = new Fiend(this.rig, m.bones, STYLES[body]);
    else if (m.kind === 'bat') this.mover = new Flit(this.rig);
    else if (m.kind === 'soar') this.mover = new Soar(this.rig, body === 'phoenix' ? 0.62 : 1);
    else if (m.kind === 'wyrm') this.mover = new Wyrm(this.rig, m.bones);
    else if (m.kind === 'snake') this.mover = new Slither(this.rig, m.bones);
    else if (m.kind === 'crawl' || m.kind === 'sting') this.mover = new Skitter(this.rig, m.bones, m.kind === 'sting');
    else if (m.map) this.mover = new Prowl(this.rig, m.bones, GAITS[body]);
    if (this.mover) {
      this.flow = new Flow(this.rig.bones);
      const ready = this.rig.onReset;
      this.rig.onReset = () => (ready?.(), this.flow?.reset());
    }
  }

  animate(dt: number, a: BeastAnim) {
    const r = this.rig;
    if (this.mover && this.flow) {
      this.flow.before();
      this.mover.animate(dt, a);
      this.flow.after(dt, a);
      r.fx.uFlash.value = Math.max(0, r.fx.uFlash.value - dt * 6);
      return;
    }
    this.t += dt;
    const t = this.t;
    r.clear();
    let rate = 14;
    const amp = clamp(a.speed / 5);
    const big = this.body === 'tortoise' ? 0.45 : 1;
    this.ph += dt * (a.speed > 0.2 ? 4 + a.speed * 1.15 * big : 0);
    const s = Math.sin(this.ph);
    const c = Math.cos(this.ph);
    const wind = a.state === 'windup' ? smooth(0, 0.6, a.t) : 0;
    const hit = a.state === 'strike' ? Math.sin(clamp(a.t * 1.2) * Math.PI) : 0;
    if (a.state === 'strike') rate = 28;
    if (this.kind === 'quad') {
      const gal = clamp((a.speed - 4) / 3) * big;
      const leg = (n: string, p: number) => {
        const q = Math.sin(this.ph + p);
        r.set(`u${n}`, -q * 0.75 * amp * big - wind * 0.35 + (n[0] === 'F' ? -hit * 0.9 : hit * 0.5), 0, 0);
        r.set(`l${n}`, amp * big * (0.15 + 0.85 * Math.max(0, Math.cos(this.ph + p))) + wind * 0.7, 0, 0);
      };
      leg('FL', 0);
      leg('FR', lerp(Math.PI, 0.5, gal));
      leg('BL', Math.PI);
      leg('BR', lerp(0, Math.PI + 0.5, gal));
      r.set('root', (s * 0.12 * gal + wind * 0.12 - hit * 0.12) * 1, 0, 0);
      r.set('chest', -s * 0.12 * gal + wind * 0.1, Math.sin(t * 0.7) * 0.06 * (1 - amp), 0);
      r.set('head', Math.sin(t * 1.3) * 0.05 + wind * 0.35 - hit * 0.5, Math.sin(t * 0.6) * 0.3 * (1 - amp) * (1 - wind), 0);
      r.set('jaw', wind * 0.35 + hit * 0.3);
      r.liftT = Math.abs(c) * 0.06 * amp * big - wind * 0.1 * big;
      r.slideT = -wind * 0.25 + hit * 0.45;
      for (let i = 0; i < this.tails; i++) {
        const f = this.tails > 1 ? (i / (this.tails - 1)) * 2 - 1 : 0;
        const up = this.body === 'fox' ? 0.55 + (1 - Math.abs(f)) * 0.35 + wind * 0.5 : 0.15 + amp * -0.2;
        r.set(`t${i}`, up + Math.sin(t * 2 + i) * 0.08, f * 0.95 + Math.sin(t * 1.6 + i * 0.7) * 0.14, 0);
        r.set(`e${i}`, (this.body === 'fox' ? 0.45 : -0.25) + Math.sin(t * 2.4 + i) * 0.12, f * 0.3 + Math.sin(t * 2 + i) * 0.18, 0);
      }
    } else if (this.kind === 'bird') {
      const fl = Math.sin(t * (wind ? 13 : 5.5));
      const f2 = Math.sin(t * (wind ? 13 : 5.5) - 0.9);
      r.set('wL1', 0, 0, 0.12 + fl * 0.52 + wind * 0.4);
      r.set('wR1', 0, 0, -0.12 - fl * 0.52 - wind * 0.4);
      r.set('wL2', 0, 0, f2 * 0.42);
      r.set('wR2', 0, 0, -f2 * 0.42);
      r.set('root', 0.08 + amp * 0.12 - wind * 0.5 + hit * 0.5);
      r.set('neck', 0.35 * amp + wind * -0.4 + hit * 0.7);
      r.set('head', -0.2 * amp + 0.1);
      r.set('legs', 0.5 + amp * 0.5);
      r.set('tail', Math.sin(t * 2) * 0.08);
      r.liftT = 0.6 - fl * 0.12;
    } else {
      const ape = this.body === 'ape' ? 1 : this.body === 'lord' ? 0 : 0.55;
      r.set('root', 0.1 + ape * 0.22, s * 0.1 * amp, 0);
      r.set('chest', 0.05 + ape * 0.2 + Math.sin(t * 1.6) * 0.03 - wind * 0.55 + hit * 0.75, -s * 0.15 * amp, 0);
      r.set('head', -0.1 - ape * 0.4 + wind * 0.2, Math.sin(t * 0.7) * 0.2 * (1 - amp), 0);
      r.set('tL', -s * 0.7 * amp - ape * 0.3, 0, 0.06);
      r.set('tR', s * 0.7 * amp - ape * 0.3, 0, -0.06);
      r.set('sL', amp * (0.25 + 0.9 * Math.max(0, c)) + ape * 0.3);
      r.set('sR', amp * (0.25 + 0.9 * Math.max(0, -c)) + ape * 0.3);
      const armUp = -2.7 * wind - 1.0 * hit;
      r.set('uR', s * -0.6 * amp - ape * 0.35 + armUp, 0, -0.22 - ape * 0.12);
      r.set('uL', s * 0.6 * amp - ape * 0.35 + (this.body === 'imp' || this.body === 'lord' ? armUp * 0.3 : armUp), 0, 0.22 + ape * 0.12);
      r.set('fR', -0.3 - ape * 0.2 - wind * 0.4);
      r.set('fL', -0.3 - ape * 0.2 - wind * 0.4);
      r.liftT = Math.abs(c) * 0.06 * amp - hit * 0.12 - ape * 0.05;
      r.slideT = hit * 0.3;
    }
    if (a.state === 'hurt') {
      rate = 24;
      r.add(this.kind === 'quad' ? 'head' : 'chest', -0.5, 0.35, 0);
      r.slideT -= 0.18;
    } else if (a.state === 'dead') {
      rate = 7;
      r.set(this.kind === 'quad' ? 'root' : 'root', this.kind === 'biped' ? -1.4 : 0.1, 0, this.kind === 'biped' ? 0 : 1.45);
      r.liftT = -(this.kind === 'biped' ? 0.45 : 0.4) * (this.body === 'tortoise' ? 0.2 : 1);
    }
    r.apply(dt, rate);
    r.fx.uFlash.value = Math.max(0, r.fx.uFlash.value - dt * 6);
  }
}
