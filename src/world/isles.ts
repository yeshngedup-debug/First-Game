import * as THREE from 'three';
import { angleDelta, clamp, hash2, lerp, noise2, smooth, TAU } from '../core/math';
import { ISLES, type Isle } from './layout';
import { boulder, Builder } from './materials';

/**
 * The lie of the floating isles: where each ends, how high its turf stands and what may grow there. Most are drawn from one rule;
 * the palace isle has a plan of its own, in metres round its middle (x east, z south, heights above the front court), which
 * art/skyplan.py shares: keep the two in step.
 */
export const PALACE = ISLES.find((q) => q.grand)!;

/** How far the rim lies out at an angle, for an isle of radius 1. The rock below is sculpted to it: see `edge` in art/crags.py. */
const EDGE = (a: number) => 0.92 + 0.05 * Math.sin(a * 3 + 1.1) + 0.035 * Math.sin(a * 5 + 4) + 0.02 * Math.sin(a * 9 + 2);
/** Each isle is turned its own way. */
export const isleTurn = (r: number) => r * 1.7;

/** The four courts of the palace: height, half width, back and front. */
export const COURTS: [number, number, number, number][] = [[0, 60, 116, 172], [18, 90, 68, 116], [42, 100, -42, 68], [72, 62, -128, -42]];
const HILL: [number, number][] = [[-215, 71], [-170, 73], [-128, 67], [-42, 37], [68, 13.5], [116, -0.3], [176, -0.3], [215, -3]];
const palaceEdge = (a: number) => (200 / Math.hypot(Math.cos(a) / 0.88, Math.sin(a))) * (1 + 0.035 * Math.sin(3 * a + 0.6) + 0.028 * Math.sin(5 * a + 2.2) + 0.016 * Math.sin(11 * a + 1));
function hillside(z: number) {
  for (let i = 1; i < HILL.length; i++) if (z <= HILL[i][0]) return lerp(HILL[i - 1][1], HILL[i][1], clamp((z - HILL[i - 1][0]) / (HILL[i][0] - HILL[i - 1][0])));
  return HILL[HILL.length - 1][1];
}
/** The hill as the sculptor left it, before water was let in. */
function bare(x: number, z: number) {
  const half = z > 116 || z < -42 ? 62 : z > 68 ? 92 : 102;
  const wild = z > -132 && z < 176 ? smooth(0, 26, Math.abs(x) - half) : 1;
  const y = hillside(z) + wild * (2.4 * Math.sin(x * 0.047 + 1.3) * Math.sin(z * 0.041 + 0.4) + 1.2 * Math.sin(x * 0.11 + z * 0.07));
  return y - 7 * smooth(0.9, 1, Math.hypot(x, z) / palaceEdge(Math.atan2(z, x))) ** 2;
}

/** A tarn on the flank of the palace hill, and the stream that carries it over the rim. */
export interface Tarn {
  x: number;
  z: number;
  r: number;
  level: number;
  deep: number;
  /** Where the stream leaves the tarn and where it goes over the edge, and the height of the water there. */
  from: [number, number];
  to: [number, number];
  lip: number;
}
const STREAM = 3.4;
export const TARNS: Tarn[] = ([[-126, 58, 15, -1, 0.12], [127, 60, 14, 1, 0.1]] as const).map(([x, z, r, dx, dz]) => {
  const l = Math.hypot(dx, dz);
  const [ux, uz] = [dx / l, dz / l];
  let d = r;
  while (Math.hypot(x + ux * d, z + uz * d) < palaceEdge(Math.atan2(z + uz * d, x + ux * d)) + 0.4) d += 0.25;
  const to: [number, number] = [x + ux * d, z + uz * d];
  const lip = bare(to[0] - ux * 0.5, to[1] - uz * 0.5) + 1;
  return { x, z, r, level: Math.max(lip + 1.6, bare(x, z) + 0.2), deep: 2.7, from: [x + ux * (r - 3), z + uz * (r - 3)], to, lip };
});
/** Where a spot lies along the stream of a tarn: share of the way, and metres off its middle. */
function along(t: Tarn, x: number, z: number): [number, number] {
  const [dx, dz] = [t.to[0] - t.from[0], t.to[1] - t.from[1]];
  const k = clamp(((x - t.from[0]) * dx + (z - t.from[1]) * dz) / (dx * dx + dz * dz), 0, 1.3);
  return [k, Math.hypot(x - t.from[0] - dx * k, z - t.from[1] - dz * k)];
}
/** Height of the running water: level at first, then faster and faster to the edge. */
export const running = (t: Tarn, k: number) => lerp(t.level - 0.04, t.lip, smooth(0.1, 1.05, k));
function palaceTurf(x: number, z: number) {
  let y = bare(x, z);
  for (const t of TARNS) {
    const d = Math.hypot(x - t.x, z - t.z);
    if (d > t.r + 52) continue;
    if (d < t.r + 15) y = lerp(t.level + 0.4, y, smooth(t.r + 0.5, t.r + 15, d));
    const [k, off] = along(t, x, z);
    const w = running(t, k);
    if (off < STREAM + 7) y = lerp(w + 0.3, y, smooth(STREAM, STREAM + 7, off));
    if (off < STREAM) y = Math.min(y, w + 0.3 - 1.05 * smooth(STREAM, STREAM * 0.3, off));
    if (d < t.r) y = Math.min(y, t.level + 0.4 - (t.deep + 0.4) * smooth(t.r, t.r * 0.5, d));
  }
  return y;
}
/** Metres a spot lies inside the nearest court of the palace; negative outside. */
export function paved(x: number, z: number) {
  let d = -1e9;
  for (const [, hw, a, b] of COURTS) d = Math.max(d, Math.min(hw - Math.abs(x), z - a, b - z));
  return d;
}
/** Metres off the paths that lead from the side stairs of the great court to the bridges. */
const trail = (x: number, z: number) => Math.hypot(Math.max(0, 108 - Math.abs(x), Math.abs(x) - 158), z + 37 + 1.6 * Math.sin(x * 0.13));

/** How far out the turf of an isle ends, at an angle counted from +x towards +z. */
export const rimAt = (q: Isle, a: number) => (q.grand ? palaceEdge(a) : q.r * EDGE(-a - isleTurn(q.r)));
/** Height of the turf at a spot of the world, whether or not the isle reaches that far. */
export function turfAt(q: Isle, x: number, z: number) {
  if (q.grand) return q.top + palaceTurf(x - q.x, z - q.z);
  const d = Math.hypot(x - q.x, z - q.z);
  return q.top + 1.6 * (1 - (d / q.r) ** 2) + noise2(x * 0.12, z * 0.12) * 0.5;
}
/** Whether a spot lies over an isle, at least `inside` metres from its rim. */
export function overIsle(q: Isle, x: number, z: number, inside = 0.2) {
  const [dx, dz] = [x - q.x, z - q.z];
  const d = Math.hypot(dx, dz);
  return d < q.r * 1.1 && d < rimAt(q, Math.atan2(dz, dx)) - inside;
}
/** The isle whose top lies under someone at this height, if any. */
export const isleUnder = (x: number, y: number, z: number, slack = 4) => ISLES.find((q) => y > q.top - slack && overIsle(q, x, z));

/** Holds somebody on an isle, so many metres inside its rim: the air there will not let them through. True while they press against it. */
export function holdOn(q: Isle, at: { x: number; z: number }, vel?: { x: number; z: number }, inside = 2.6) {
  const [dx, dz] = [at.x - q.x, at.z - q.z], off = Math.hypot(dx, dz) || 1, rim = rimAt(q, Math.atan2(dz, dx)) - inside;
  if (off <= rim) return false;
  const [nx, nz] = [dx / off, dz / off], out = vel ? vel.x * nx + vel.z * nz : 0;
  at.x = q.x + nx * rim;
  at.z = q.z + nz * rim;
  if (!vel || out <= 0) return false;
  vel.x -= nx * out;
  vel.z -= nz * out;
  return true;
}

/** How deep the water of a tarn or its stream stands over a spot of the palace isle, and at what height; null where it is dry. */
export function tarnAt(x: number, z: number): { y: number; deep: number } | null {
  const [lx, lz] = [x - PALACE.x, z - PALACE.z];
  for (const t of TARNS) {
    const d = Math.hypot(lx - t.x, lz - t.z);
    if (d > t.r + 40) continue;
    const [k, off] = along(t, lx, lz);
    const w = d < t.r ? t.level : off < STREAM && k > 0 && k < 1 ? running(t, k) : null;
    if (w === null) continue;
    const deep = w - palaceTurf(lx, lz);
    if (deep > 0) return { y: PALACE.top + w, deep };
  }
  return null;
}

/** How thickly things grow on an isle, 0 to 1. */
export function lushAt(q: Isle, x: number, z: number) {
  if (!overIsle(q, x, z, 0.3)) return 0;
  const [lx, lz] = [x - q.x, z - q.z];
  // Where people fight, the grass is worn short.
  if (q.paved) return smooth(q.paved + 0.3, q.paved + 3, Math.hypot(lx, lz));
  if (q.arena) return 0.25 + 0.75 * smooth(15, 30, Math.hypot(lx, lz));
  if (!q.grand) return q.main && Math.hypot(lx, lz) < 6 ? 0.3 : 1;
  if (tarnAt(x, z)) return 0;
  return smooth(-0.6, -3, paved(lx, lz)) * smooth(1.6, 3.6, trail(lx, lz));
}

/** Rock hanging under the turf at a spot, as [bottom, top], or null beyond the rim. Only roughly as sculpted. */
export function rockAt(q: Isle, x: number, z: number): [number, number] | null {
  const [dx, dz] = [x - q.x, z - q.z];
  const d = Math.hypot(dx, dz);
  if (d > q.r * 1.1) return null;
  const e = rimAt(q, Math.atan2(dz, dx));
  const f = d / e;
  if (f > 0.97) return null;
  const top = turfAt(q, x, z) - 1.2;
  if (!q.grand) return [q.top - q.r * 1.05 * (1 - f) ** 0.9 - 2, top];
  const rim = turfAt(q, q.x + (dx / (d || 1)) * e, q.z + (dz / (d || 1)) * e) - q.top;
  const low = rim * f * f + 18 * (1 - f * f);
  const cliff = smooth(0.985, 0.9, f);
  return [q.top + low - 3 - (22 + 0.34 * Math.max(0, rim)) * cliff - 34 * Math.max(0, 1 - f ** 2.6) ** 0.7 - 60 * Math.max(0, 1 - f / 0.6), top];
}

const C = { deep: new THREE.Color('#74924a'), pale: new THREE.Color('#93a95a'), dry: new THREE.Color('#a9a661'), dirt: new THREE.Color('#a59878'), wet: new THREE.Color('#5a6a45') };
const mix = new THREE.Color();
const own = new THREE.Color();
/** Colour of the turf at a spot, in linear light. */
function tint(q: Isle, x: number, z: number, y: number) {
  const n = noise2(x * 0.035 + 7, z * 0.035) * 0.5 + 0.5;
  mix.copy(C.deep).lerp(C.pale, clamp(n * 0.8 + 0.25));
  if (q.tone) mix.lerp(own.set(q.tone), 0.62);
  if (q.grand) {
    const [lx, lz] = [x - q.x, z - q.z];
    mix.lerp(C.dry, smooth(0.45, 0.95, noise2(x * 0.017, z * 0.017 + 3) * 0.5 + 0.5) * 0.5);
    mix.lerp(C.dirt, smooth(3, 1.4, trail(lx, lz)) * 0.9);
    const w = tarnAt(x, z);
    if (w) mix.lerp(C.wet, smooth(0, 0.8, w.deep));
    void y;
  }
  return mix;
}

/** The net the turf is cut from: angles round the isle, and rings from its middle to its rim. Round the tarns of the palace its meshes are finer. */
function net(q: Isle, coarse: boolean): [number[], number[]] {
  const even = (n: number, to: number) => Array.from({ length: n + 1 }, (_, i) => (i / n) * to);
  if (!q.grand) return coarse ? [even(44, TAU), even(9, 1)] : [even(96, TAU), even(26, 1)];
  const k = coarse ? 2.6 : 1;
  const angles: number[] = [];
  for (let a = 0; a < TAU - 0.004; ) {
    angles.push(a);
    const near = Math.min(...TARNS.map((t) => Math.abs(angleDelta(Math.atan2(t.z, t.x), a))));
    a += k * lerp(0.0058, 0.021, smooth(0.2, 0.34, near));
  }
  const rings: number[] = [];
  for (let f = 0; f < 0.997; f += k * lerp(0.02, 0.0068, smooth(0.42, 0.6, f))) rings.push(f);
  return [[...angles, TAU], [...rings, 1]];
}

/** What grows over the sculpted rock: turf in a fine or a coarse net, with a lip that hangs over the edge, and creepers trailing down. */
export function turfGeo(q: Isle, coarse = false) {
  const b = new Builder();
  const [angles, rings] = net(q, coarse);
  const [A, R] = [angles.length - 1, rings.length - 1];
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= R + 1; j++)
    for (let i = 0; i <= A; i++) {
      const a = angles[i];
      const e = rimAt(q, a);
      const f = rings[Math.min(R, j)];
      // The last ring folds over the edge like a mat of roots.
      const d = j > R ? e + 0.35 : e * f;
      const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
      pos.push(x, turfAt(q, q.x + Math.cos(a) * Math.min(d, e), q.z + Math.sin(a) * Math.min(d, e)) - q.top - (j > R ? 1.5 : j === R ? 0.25 : 0), z);
    }
  const hidden = (k: number) => q.grand && paved(pos[k * 3], pos[k * 3 + 2]) > 5;
  for (let j = 0; j <= R; j++)
    for (let i = 0; i < A; i++) {
      const k = j * (A + 1) + i;
      const [p, s, t, u] = [k, k + 1, k + A + 1, k + A + 2];
      // Nothing is laid where a court covers it.
      if (hidden(p) && hidden(s) && hidden(t) && hidden(u)) continue;
      if (j) idx.push(p, s, t);
      idx.push(s, u, t);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // The first and last columns are the same edge: share one normal so no seam shows.
  const nr = g.attributes.normal;
  const [u, v] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let j = 0; j <= R + 1; j++) {
    const p = j * (A + 1);
    u.fromBufferAttribute(nr, p).add(v.fromBufferAttribute(nr, p + A)).normalize();
    nr.setXYZ(p, u.x, u.y, u.z);
    nr.setXYZ(p + A, u.x, u.y, u.z);
  }
  b.add(g, { c: '#fff', kind: 16, paint: (x, y, z) => tint(q, q.x + x, q.z + z, y) });
  if (coarse) return b.build();
  const vines = Math.round(q.r * (q.grand ? 1.1 : 1.6));
  for (let i = 0; i < vines; i++) {
    const a = (i / vines) * TAU + hash2(i, 4) * 0.2;
    const e = rimAt(q, a);
    const y = turfAt(q, q.x + Math.cos(a) * e, q.z + Math.sin(a) * e) - q.top;
    const L = (1.2 + hash2(i, Math.round(q.x)) * Math.min(q.r, 60) * 0.14) * (q.grand ? 1.6 : 1);
    b.cyl(q.grand ? 0.13 : 0.07, 0.02, L, 4, { c: '#4d6a34', c2: '#7f9c4c', p: [Math.cos(a) * (e + 0.2), y - 0.6 - L / 2, Math.sin(a) * (e + 0.2)], r: [Math.sin(a) * -0.08, 0, Math.cos(a) * 0.08] }, true);
    if (i % 2) b.add(boulder(1, i % 12), { c: '#6b665f', c2: '#b5aa90', kind: 6, p: [Math.cos(a) * e * 0.98, y - 0.2, Math.sin(a) * e * 0.98], s: [0.9 + hash2(i, 8) * (q.grand ? 2 : 1), q.grand ? 1.3 : 0.7, 0.9 + hash2(i, 9) * (q.grand ? 2 : 1)], r: [0, i, 0] });
  }
  return b.build();
}

/**
 * A small map of one isle for the grass to stand on: height over its top, the way the ground leans and how thickly things grow,
 * and the colour of the turf. It is drawn a few rows at a time, so that coming near an isle never makes the picture stumble.
 */
export class Turf {
  /** North-west corner of the map in the world, one over its width, and the height of the isle's top. */
  readonly at: THREE.Vector4;
  lie: THREE.DataTexture | null = null;
  hue: THREE.DataTexture | null = null;
  private n: number;
  private wide: number;
  private row = 0;
  private h: Float32Array;
  private c: Float32Array;

  constructor(readonly q: Isle) {
    this.n = q.grand ? 384 : 128;
    this.wide = q.r * 2.24;
    this.h = new Float32Array(this.n * this.n);
    this.c = new Float32Array(this.n * this.n * 4);
    this.at = new THREE.Vector4(q.x - this.wide / 2, q.z - this.wide / 2, 1 / this.wide, q.top);
  }

  /** Works on it for about `ms` milliseconds. True once it is done. */
  grow(ms: number) {
    if (this.lie) return true;
    const { q, n, wide, h, c } = this;
    const at = (i: number) => (i / (n - 1) - 0.5) * wide;
    const end = performance.now() + ms;
    while (this.row < n) {
      const j = this.row++;
      const z = q.z + at(j);
      for (let i = 0; i < n; i++) {
        const x = q.x + at(i);
        const k = j * n + i;
        const y = turfAt(q, x, z) - q.top;
        h[k] = y;
        const hue = tint(q, x, z, y);
        c[k * 4] = hue.r;
        c[k * 4 + 1] = hue.g;
        c[k * 4 + 2] = hue.b;
        c[k * 4 + 3] = lushAt(q, x, z);
      }
      if (performance.now() > end) return false;
    }
    const lie = new Float32Array(n * n * 4);
    const step = (wide / (n - 1)) * 2;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const dx = (h[j * n + Math.min(n - 1, i + 1)] - h[j * n + Math.max(0, i - 1)]) / step;
        const dz = (h[Math.min(n - 1, j + 1) * n + i] - h[Math.max(0, j - 1) * n + i]) / step;
        const l = Math.hypot(dx, 1, dz);
        const k = (j * n + i) * 4;
        lie[k] = h[j * n + i];
        lie[k + 1] = -dx / l;
        lie[k + 2] = -dz / l;
        lie[k + 3] = c[k + 3] * smooth(0.5, 0.66, 1 / l);
      }
    const texture = (px: Float32Array) => {
      const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat, THREE.FloatType);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      return t;
    };
    this.lie = texture(lie);
    this.hue = texture(c);
    return true;
  }
  drop() {
    this.lie?.dispose();
    this.hue?.dispose();
  }
}
