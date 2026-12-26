import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, hash2, lerp, Rng, smooth, TAU } from '../core/math';
import { GROVE, groveDepth, groveMat } from './grove';
import { blob, boulder, Builder, crystal, GLSL_LAMP, GLSL_WIND, inject, patch, propMat, type PartOpts } from './materials';
import { pile, scanMat, type Shapes } from './sheets';
import { Tuft } from './thicket';

/** What the land offers. Everything has a part that stays behind and a part that is taken, and grows again. */
export type CropKind = 'herb' | 'bamboo' | 'ore' | 'lotus' | 'skyjade' | 'peach' | 'soullily' | 'chest';
/** What flies about when it is taken. */
export type Chip = 'petal' | 'white' | 'leaf' | 'stone' | 'gem' | 'jade';

export interface Layer {
  mat: THREE.Material;
  /** All of it in one shape, for drawing many at once; and lighter, for far off. */
  geo: THREE.BufferGeometry;
  far?: THREE.BufferGeometry;
  /** The parts it comes away in, each round the place it turns about. */
  pieces: { geo: THREE.BufferGeometry; at: THREE.Vector3 }[];
  depth?: THREE.Material;
  shadow?: boolean;
  /** `hover` rises and sinks while it turns, `orbit` goes round the other way, `float` rocks on the water, `lid` opens. */
  move?: 'hover' | 'orbit' | 'float' | 'lid';
  /** Where it grows from. */
  root: THREE.Vector3;
}
export interface Crop {
  rest: Layer[];
  ripe: Layer[];
}

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = v3(0, 1, 0);
const colours = new Map<string, THREE.Color>();
const hue = (c: string) => colours.get(c) ?? colours.set(c, new THREE.Color(c)).get(c)!;
const mixed = new THREE.Color();
const mix = (a: string, b: string, k: number) => mixed.copy(hue(a)).lerp(hue(b), clamp(k));

// Living stuff ----------------------------------------------------------------------------------------------------------------------
/** What a sheet is: `petal` opens and closes a little with every breath, `still` does not. */
const STUFF = { petal: 0, pad: 1, leaf: 2, stem: 3, glow: 4, fruit: 5, water: 6, root: 7, still: 8, moon: 9, plume: 10 } as const;
type Stuff = keyof typeof STUFF;

/** Petals, leaves, fruit and stalks: thin things that light comes through, with veins of their own. */
export const fleshMat = patch(
  new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.5 }),
  'flesh',
  (s) => {
    s.vertexShader = inject(s.vertexShader, 'common', `attribute vec4 aLeaf; varying vec4 vLeaf; varying vec3 vKW, vKN; varying float vBeat; uniform float uTime;\n${GLSL_WIND}`);
    s.vertexShader = inject(
      s.vertexShader,
      'begin_vertex',
      `mat4 kM = modelMatrix;
      #ifdef USE_INSTANCING
        kM = modelMatrix * instanceMatrix;
      #endif
      vLeaf = aLeaf; vKN = normalize(mat3(kM) * normal); vBeat = fract(dot(kM[3].xz, vec2(0.37, 0.61))) * 6.28;
      if (aLeaf.w < 0.5) transformed.xz *= 1.0 + (0.075 * sin(uTime * 0.7 + vBeat) + 0.02) * aLeaf.y;
      float kg = gust(kM[3].xz);
      vec2 kb = WIND * (kg * 0.8 + 0.3 * sin(uTime * 1.6 + vBeat + position.y * 1.5)) + 0.22 * vec2(sin(uTime * 2.7 + position.x * 9.0 + vBeat), cos(uTime * 2.3 + position.z * 9.0));
      transformed += transpose(mat3(kM)) * vec3(kb.x, -0.25 * dot(kb, kb), kb.y) * aLeaf.z / dot(kM[0].xyz, kM[0].xyz);
      vKW = (kM * vec4(transformed, 1.0)).xyz;`,
    );
    s.fragmentShader = `#define LEAF_THIN\nvec3 gThin = vec3(0.0);\n${s.fragmentShader}`;
    s.fragmentShader = inject(s.fragmentShader, 'common', `varying vec4 vLeaf; varying vec3 vKW, vKN; varying float vBeat; uniform float uTime, uNight; uniform sampler2D uDetail; float kRough = 0.5, kGlow = 0.0;${GLSL_LAMP}`);
    s.fragmentShader = inject(
      s.fragmentShader,
      'color_fragment',
      `float kd = 1.0 - smoothstep(5.0, 16.0, length(vViewPosition)), kx = abs(vLeaf.x);
      if (vLeaf.w > 9.5) {
        // Feather: a pale quill, barbs that sweep towards the tip, dark bands, and now and then a flicker of the storm.
        float quill = smoothstep(0.09, 0.03, kx), barb = abs(fract(vLeaf.y * 30.0 - kx * 5.0) - 0.5) * 2.0, band = smoothstep(0.5, 0.8, abs(fract(vLeaf.y * 4.0 - kx * 0.8) - 0.5) * 2.0);
        diffuseColor.rgb *= (0.8 + 0.3 * barb * kd) * (1.0 - 0.45 * band * smoothstep(0.1, 0.4, kx));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.94, 0.97, 1.0), quill * 0.85);
        gThin = vec3(0.6, 0.8, 1.1) * 0.5; kRough = 0.4;
        kGlow = 0.16 + 0.9 * smoothstep(0.93, 1.0, sin(uTime * 3.1 + vBeat + vLeaf.y * 2.0)) * smoothstep(0.3, 1.0, kx);
      } else if (vLeaf.w < 0.5 || vLeaf.w > 7.5) {
        // Petal: fine veins that fan out from its foot.
        float ve = abs(fract(vLeaf.x * (3.0 + 2.5 * vLeaf.y) + 0.5) - 0.5) * 2.0;
        diffuseColor.rgb *= mix(1.0, 0.9 + 0.12 * smoothstep(0.0, 0.5, ve), kd) * (0.84 + 0.2 * vLeaf.y);
        gThin = vec3(1.0, 0.86, 0.84) * 0.85; kRough = 0.46;
        kGlow = vLeaf.w > 8.5 ? 0.13 + 0.06 * sin(uTime * 1.5 + vBeat) + uNight * 0.34 : 0.1 + uNight * 0.12;
      } else if (vLeaf.w < 1.5) {
        // Lily pad: ribs from the middle to the rim, a waxen skin, and mottling.
        float ra = vLeaf.x * 9.0, rib = smoothstep(0.09, 0.02, abs(fract(ra) - 0.5) * (0.35 + vLeaf.y)) * smoothstep(1.0, 0.7, vLeaf.y);
        float mo = texture2D(uDetail, vKW.xz * 0.9).r;
        diffuseColor.rgb *= (0.7 + 0.5 * mo) * (1.0 + 0.42 * rib * kd);
        gThin = vec3(0.8, 1.0, 0.4) * 0.5; kRough = 0.26 + 0.25 * mo;
      } else if (vLeaf.w < 2.5) {
        // Broad leaf: a pale rib, and side veins that sweep towards the tip.
        float rib = smoothstep(0.1, 0.02, kx), sv = smoothstep(0.24, 0.05, abs(fract(vLeaf.y * 8.0 - kx * 1.7) - 0.5));
        diffuseColor.rgb *= (0.92 + 0.3 * rib * kd - 0.17 * sv * (1.0 - rib) * kd) * (0.86 + 0.3 * texture2D(uDetail, vLeaf.xy * vec2(0.2, 0.5) + vBeat).r);
        gThin = vec3(1.05, 1.15, 0.5) * 0.8; kRough = 0.4;
      } else if (vLeaf.w < 3.5) gThin = vec3(0.3);
      else if (vLeaf.w < 4.5) { kGlow = 1.15 + 0.35 * sin(uTime * 2.1 + vBeat); }
      else if (vLeaf.w < 5.5) {
        // Ripe fruit: down that catches the light at the edge, and a warmth of its own.
        float fz = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.2);
        diffuseColor.rgb = mix(diffuseColor.rgb * (0.88 + 0.24 * texture2D(uDetail, vLeaf.xy * vec2(0.4, 0.4)).r), vec3(1.0, 0.86, 0.78), fz * 0.5);
        gThin = vec3(0.35, 0.16, 0.1); kRough = 0.6; kGlow = 0.2 + 0.08 * sin(uTime * 1.4 + vBeat) + uNight * 0.12;
      } else if (vLeaf.w < 6.5) {
        // A palm's depth of still water, with the sky in it.
        vec3 kv = normalize(cameraPosition - vKW);
        float kf = 0.06 + 0.94 * pow(1.0 - clamp(kv.y, 0.0, 1.0), 4.0), kr = sin(vLeaf.y * 34.0 - uTime * 2.2) * 0.5 + 0.5;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(uHorizon, uZenith, 0.35), clamp(kf + 0.05 * kr, 0.0, 0.9)); kRough = 0.08; kGlow = 0.12;
      } else { diffuseColor.rgb *= 0.6 + 0.7 * texture2D(uDetail, vKW.xy * 1.7 + vKW.z).r; kRough = 0.85; }`,
    );
    s.fragmentShader = inject(s.fragmentShader, 'roughnessmap_fragment', 'roughnessFactor = kRough;');
    s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', 'totalEmissiveRadiance += diffuseColor.rgb * kGlow; if (uLampN > 0) totalEmissiveRadiance += diffuseColor.rgb * lampLight(vKW, normalize(vKN));');
  },
);

type Spot = (u: number, v: number, out: THREE.Vector3) => void;
/** Curved sheets joined into one shape. Across runs from -1 to 1, along from 0 to 1. */
export class Flesh {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private leaf: number[] = [];
  private ix: number[] = [];
  /** Where the next parts stand. */
  base = new THREE.Matrix4();

  sheet(nu: number, nv: number, at: Spot, paint: (u: number, v: number) => THREE.Color, stuff: Stuff, loose: number | ((v: number) => number) = 0) {
    const o = this.pos.length / 3;
    const [p, a, b, n] = [v3(), v3(), v3(), v3()];
    const e = 0.004;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const [u, v] = [(i / nu) * 2 - 1, j / nv];
      at(u, v, p);
      at(u + e, v, a);
      at(u - e, v, n);
      a.sub(n);
      at(u, Math.min(1, v + e), b);
      at(u, Math.max(0, v - e), n);
      b.sub(n);
      n.crossVectors(a, b);
      if (n.lengthSq() < 1e-16) n.copy(p).setY(p.y + 0.01);
      p.applyMatrix4(this.base);
      n.transformDirection(this.base);
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(n.x, n.y, n.z);
      const c = paint(u, v);
      this.col.push(c.r, c.g, c.b);
      this.leaf.push(u, v, typeof loose === 'function' ? loose(v) : loose, STUFF[stuff]);
      if (i && j) {
        const q = o + j * (nu + 1) + i;
        this.ix.push(q - nu - 2, q - nu - 1, q, q - nu - 2, q, q - 1);
      }
    }
    return this;
  }
  /** Something round about an upright line: its width and height are given along the way from its foot. */
  turned(nu: number, nv: number, r: (v: number, a: number) => number, y: (v: number, a: number) => number, paint: (u: number, v: number) => THREE.Color, stuff: Stuff, loose: number | ((v: number) => number) = 0) {
    return this.sheet(nu, nv, (u, v, out) => {
      const a = -u * Math.PI, q = r(v, a);
      out.set(Math.cos(a) * q, y(v, a), Math.sin(a) * q);
    }, paint, stuff, loose);
  }
  /** A stalk along a line of points. */
  stalk(pts: THREE.Vector3[], r0: number, r1: number, c: string, c2: string, sides = 5, stuff: Stuff = 'stem', loose: number | ((v: number) => number) = 0) {
    const line = new THREE.CatmullRomCurve3(pts);
    const [side, up, d] = [v3(), v3(), v3()];
    return this.sheet(sides, Math.max(1, (pts.length - 1) * 3), (u, v, out) => {
      line.getPoint(v, out);
      line.getTangent(v, d);
      side.set(d.z, 0.001, -d.x).cross(d).normalize();
      if (side.lengthSq() < 0.5) side.set(1, 0, 0);
      up.crossVectors(d, side);
      const a = -u * Math.PI, q = lerp(r0, r1, v);
      out.addScaledVector(side, Math.cos(a) * q).addScaledVector(up, Math.sin(a) * q);
    }, (_, v) => mix(c, c2, v), stuff, loose);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(this.leaf, 4));
    g.setIndex(this.ix);
    return g;
  }
}

interface Blade {
  /** Which way it grows, how long it is and half how wide. */
  a: number;
  L: number;
  W: number;
  /** How steeply it rises at its foot and at its tip: 0 lies flat, 1.57 stands upright. */
  from: number;
  to: number;
  /** How far its edges are folded up. */
  cup?: number;
  r0?: number;
  y0?: number;
  /** Where it is widest, between foot and tip; below 1 that is nearer to the foot. */
  belly?: number;
  wave?: number;
}
/** A petal or a leaf that bends along its length. */
export function blade({ a, L, W, from, to, cup = 0, r0 = 0, y0 = 0, belly = 0.7, wave = 0 }: Blade): Spot {
  const N = 20;
  const line: [number, number][] = [[r0, y0]];
  for (let i = 0; i < N; i++) {
    const e = lerp(from, to, (i + 0.5) / N);
    line.push([line[i][0] + (Math.cos(e) * L) / N, line[i][1] + (Math.sin(e) * L) / N]);
  }
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return (u, v, out) => {
    const k = clamp(v) * N, i = Math.min(N - 1, Math.floor(k)), f = k - i;
    const e = lerp(from, to, v);
    const w = W * (Math.sin(Math.PI * Math.pow(clamp(v, 0, 1), belly)) ** 0.8 + 0.035);
    const up = cup * w * u * u + wave * W * Math.sin(v * 19 + a * 5) * u * u;
    const r = lerp(line[i][0], line[i + 1][0], f) - Math.sin(e) * up;
    out.set(c * r - s * u * w, lerp(line[i][1], line[i + 1][1], f) + Math.cos(e) * up, s * r + c * u * w);
  };
}

const layer = (mat: THREE.Material, pieces: Layer['pieces'], o: Partial<Layer> = {}): Layer => {
  const all = pieces.map((p) => (p.at.lengthSq() ? p.geo.clone().translate(p.at.x, p.at.y, p.at.z) : p.geo));
  const geo = all.length > 1 ? mergeGeometries(all) : all[0];
  geo.computeBoundingSphere();
  for (const p of pieces) p.geo.computeBoundingSphere();
  return { mat, geo, pieces, root: v3(), ...o };
};
const whole = (mat: THREE.Material, geo: THREE.BufferGeometry, o: Partial<Layer> = {}) => layer(mat, [{ geo, at: v3() }], o);

// Herb ------------------------------------------------------------------------------------------------------------------------------
/** Broad ribbed leaves, and over them arching stalks hung with bells that shine like jade. The root comes out with it. */
function herb(): Crop {
  const leaves = (f: Flesh, n: number, first: number, L: number, from: number, to: number, W: number) => {
    for (let i = 0; i < n; i++) {
      const a = first + (i / n) * TAU + hash2(i, first * 9) * 0.35;
      const k = 0.88 + hash2(i + 3, n) * 0.26;
      f.sheet(6, 9, blade({ a, L: L * k, W, from: from + hash2(i, 5) * 0.15, to, cup: 0.32, r0: 0.02, belly: 0.62, wave: 0.12 }),
        (u, v) => mix('#1f6a45', '#7cc878', v * 0.8 + 0.1).lerp(hue('#dff3b4'), smooth(0.78, 1, Math.abs(u)) * 0.55), 'leaf', (v) => 0.03 * v * v);
    }
  };
  const low = new Flesh();
  leaves(low, 6, 0.4, 0.46, 0.62, -0.55, 0.082);
  // Loose earth round the root.
  low.turned(12, 3, (v, a) => 0.17 * (1 - v) * (1 + 0.2 * Math.sin(a * 3 + 1)), (v, a) => -0.03 + 0.055 * v * (1 + 0.4 * Math.sin(a * 5)), () => mix('#4a3626', '#6a4e36', 0.5), 'root');

  const f = new Flesh();
  leaves(f, 5, 1.1, 0.4, 1.2, 0.15, 0.066);
  for (let i = 0; i < 3; i++) {
    const a = 0.5 + i * 2.2, h = [0.8, 0.66, 0.56][i], out = [0.16, 0.24, 0.27][i];
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const pts = [v3(0, 0, 0), v3(c * out * 0.25, h * 0.45, s * out * 0.25), v3(c * out * 0.7, h * 0.86, s * out * 0.7), v3(c * out * 1.45, h * 0.98, s * out * 1.45), v3(c * out * 2, h * 0.88, s * out * 2)];
    const soft = (y: number) => 0.05 * (y / 0.8) ** 2;
    f.stalk(pts, 0.011, 0.005, '#2f8a58', '#a6e0a0', 5, 'stem', (v) => soft(h * v));
    const line = new THREE.CatmullRomCurve3(pts);
    const bells = 6 - i;
    for (let k = 0; k < bells; k++) {
      const p = line.getPoint(0.52 + (0.48 * k) / (bells - 1));
      const q = (k % 2 ? 1 : -1) * 0.022;
      const big = 0.036 - k * 0.0028;
      const loose = soft(p.y);
      f.base.makeTranslation(p.x - s * q, p.y - 0.012, p.z + c * q);
      // A bell with five lips that turn outwards, and a spark in it.
      f.turned(10, 6, (v) => big * (0.12 + 0.86 * Math.sin(Math.min(1, v * 1.25) * 1.5) + 0.42 * smooth(0.72, 1, v)), (v, b) => -big * 2.1 * v * (1 + 0.13 * Math.cos(b * 5) * v * v),
        (_, v) => mix('#8fe8b8', '#fbfff4', smooth(0.05, 0.75, v)), 'moon', loose);
      f.turned(4, 2, (v) => 0.0085 * Math.sin(v * Math.PI), (v) => -big * (1.5 + v * 0.75), () => mix('#d8ff9a', '#fff6b0', 0.5), 'glow', loose);
      f.base.identity();
    }
  }
  // The root: thick, forked like a pair of legs, with fine hairs.
  f.stalk([v3(0, 0.03, 0), v3(0.01, -0.07, 0), v3(0, -0.15, 0.01)], 0.034, 0.03, '#d8b67a', '#e9cf9a', 7, 'root');
  for (const [x, z] of [[0.05, 0.02], [-0.045, 0.01], [0.01, -0.05]]) f.stalk([v3(0, -0.14, 0.01), v3(x * 0.9, -0.2, z), v3(x * 1.2, -0.31, z * 1.4)], 0.022, 0.004, '#e2c48c', '#c9a668', 5, 'root');
  for (let i = 0; i < 6; i++) {
    const a = i * 1.1;
    f.stalk([v3(Math.cos(a) * 0.025, -0.06 - i * 0.015, Math.sin(a) * 0.025), v3(Math.cos(a) * 0.08, -0.1 - i * 0.015, Math.sin(a) * 0.08), v3(Math.cos(a + 0.4) * 0.12, -0.17 - i * 0.012, Math.sin(a + 0.4) * 0.12)], 0.004, 0.0015, '#d8ba80', '#b8955c', 3, 'root');
  }
  return { rest: [whole(fleshMat, low.build())], ripe: [whole(fleshMat, f.build())] };
}

// Bamboo ----------------------------------------------------------------------------------------------------------------------------
/** The grove's own sprays, and canes with every joint thickened. */
class Canes extends Tuft {
  /** Between two heights along a line. `slant` tilts the cut at its foot or its top. */
  cane(way: (y: number) => THREE.Vector3, joints: number[], r: (y: number) => number, y0: number, y1: number, slant: [number, number], loose: (y: number) => number) {
    // Every joint: narrow above the last one, a hard lip, and in again.
    const rows: [number, number, number][] = [];
    const at = (y: number) => {
      let j = 0;
      while (j < joints.length - 1 && joints[j + 1] <= y) j++;
      return j + (y - joints[j]) / ((joints[j + 1] ?? joints[j] + 0.4) - joints[j]);
    };
    rows.push([y0, 1, at(y0)]);
    for (const [j, y] of joints.entries()) for (const [dy, k] of [[-0.022, 1], [-0.006, 1.17], [0.006, 1.1], [0.022, 0.95]]) if (y + dy > y0 + 0.02 && y + dy < y1 - 0.02) rows.push([y + dy, k, dy < 0 ? j - 0.001 + dy * 2 : j + 0.001 + dy * 2]);
    rows.push([y1, 1, at(y1)]);
    const first = this.pos.length / 3, n = 9;
    rows.forEach(([y, k, st], i) => {
      const p = way(y), q = r(y) * k;
      const tilt = i === 0 ? slant[0] : i === rows.length - 1 ? slant[1] : 0;
      for (let e = 0; e <= n; e++) {
        const a = (e / n) * TAU, [c, s] = [Math.cos(a), Math.sin(a)];
        this.pos.push(p.x + c * q, p.y + c * q * tilt, p.z + s * q);
        this.nor.push(c, 0, s);
        this.uv.push(e / n / 16, st / 16);
        this.tree.push(0.75, loose(y), 0.5, 0);
        if (i && e) {
          const o = first + i * (n + 1) + e;
          this.ix.push(o - n - 2, o, o - n - 1, o - n - 2, o - 1, o);
        }
      }
    });
    return this;
  }
}
let caneMat: THREE.Material | null = null;
const caneSkin = () => (caneMat ??= groveMat({ ...GROVE.bamboo, a: '#cdeed2', b: '#eefbd6', bark: '#3f8674', thin: '#bff2a0', gain: [1.16, 1.22, 1.14], limber: 5.5, glow: '#4fe0a8' }));
/** Three lengths of it, cut and ready to carry; the cord goes round the middle. */
export function canes() {
  const t = new Canes(), cuts = new Flesh();
  for (const [i, [x, z, h, r]] of ([[0.036, 0.02, 0.25, 0.036], [-0.036, 0.018, 0.22, 0.034], [0.002, -0.042, 0.235, 0.032]] as const).entries()) {
    const way = (y: number) => v3(x + y * (i - 1) * 0.09, y, z - y * 0.05 * (i % 2));
    t.cane(way, [-0.16 + i * 0.03, 0.02 + i * 0.02, 0.17 - i * 0.02], () => r, -h, h, [0, 0.35], () => 0);
    for (const e of [-1, 1]) cuts.sheet(10, 1, (u, v, o) => {
      const a = -u * Math.PI * e, k = r * (1 - v * 0.98), c = way(e * h);
      o.set(c.x + Math.cos(a) * k, c.y + (e > 0 ? Math.cos(a) * k * 0.35 : 0) - e * 0.004 * v, c.z + Math.sin(a) * k);
    }, (_, v) => mix('#efe3b4', '#7a6238', smooth(0.3, 0.5, v)), 'root');
  }
  return [{ mat: caneSkin(), geo: t.build() }, { mat: fleshMat as THREE.Material, geo: cuts.build() }];
}
/** Iron bamboo: three canes of dark jade with light running up through the joints. They are cut on the slant, and the stumps stay. */
function bamboo(): Crop {
  const mat = caneSkin();
  const stumps = new Canes(), cuts = new Flesh(), shoots = new Flesh();
  const pieces: Layer['pieces'] = [];
  const rng = new Rng(77);
  for (const [i, [x, z, h, thick, cut]] of ([[0.02, 0.05, 3.5, 0.064, 0.52], [-0.33, -0.12, 2.9, 0.056, 0.4], [0.27, -0.24, 2.45, 0.05, 0.62]] as const).entries()) {
    const a = Math.atan2(z, x) + 0.3, lean = 0.16 + i * 0.05;
    const joints = [0.03];
    while (joints[joints.length - 1] < h) joints.push(joints[joints.length - 1] + Math.min(0.42, 0.19 + joints.length * 0.045) * (0.95 + hash2(joints.length, i) * 0.1));
    const bow = (y: number) => lean * Math.max(0, y / h) ** 2.2 * h * 0.36;
    const way = (y: number) => v3(x + Math.cos(a) * bow(y), y, z + Math.sin(a) * bow(y));
    const r = (y: number) => thick * (1 - 0.72 * Math.max(0, y / h) ** 1.6);
    const loose = (y: number) => 0.3 * (y / h) ** 2;
    const slant = 0.55;
    stumps.cane(way, joints, r, -0.12, cut, [0, slant], () => 0);
    // The hollow inside, and the pale wood round it.
    const c = way(cut), q = r(cut);
    for (const [r0, r1, tone] of [[0, 0.66, '#5a4a2e'], [0.6, 1, '#efe3b4']] as const) cuts.sheet(12, 1, (u, v, o) => {
      const b = -u * Math.PI, k = q * lerp(r1, r0, v);
      o.set(c.x + Math.cos(b) * k, c.y + Math.cos(b) * k * slant - (r0 ? 0 : 0.012), c.z + Math.sin(b) * k);
    }, () => mix(tone, tone, 0), 'root');

    const t = new Canes();
    const foot = way(cut);
    const from = (y: number) => way(y).sub(foot);
    t.cane((y) => from(y + cut), joints.map((y) => y - cut), (y) => r(y + cut), 0, h - cut, [slant, 0], (y) => loose(y + cut));
    joints.forEach((y, j) => {
      const k = y / h;
      if (y < cut + 0.75 || k > 1.02) return;
      const n = k > 0.86 ? 4 : 2 + (j % 2);
      for (let s = 0; s < n; s++) {
        const b = j * 1.9 + s * 2.3 + i + rng.range(-0.3, 0.3);
        const d = v3(Math.cos(b), 0.5 - 0.75 * k + rng.range(-0.25, 0.3), Math.sin(b));
        const face = v3(rng.range(-0.6, 0.6), 0.9, rng.range(-0.6, 0.6));
        const L = rng.range(0.5, 0.72) * (0.85 + 0.3 * Math.sin(Math.PI * k)) * (h / 3.4);
        t.add(rng.chance(0.5) ? 8 : 9, from(Math.min(y, h - 0.01)), d, face, L, L * 0.95, { rows: 2, bow: 0.5, open: [0.5, 0.96], loose: 0.75 });
      }
    });
    pieces.push({ geo: t.build(), at: foot });
  }
  // New shoots in their brown sheaths.
  for (const [x, z, h] of [[0.2, 0.26, 0.3], [-0.12, -0.36, 0.2], [-0.4, 0.2, 0.15]]) {
    shoots.base.makeTranslation(x, -0.02, z);
    for (let k = 0; k < 6; k++) shoots.sheet(4, 5, blade({ a: k * 2.4, L: h * (0.62 + k * 0.09), W: 0.036 * (h / 0.3) ** 0.5, from: 1.42, to: 1.72, cup: 0.7, r0: 0.03 * (h / 0.3) ** 0.5, y0: k * h * 0.07, belly: 0.45 }), (u, v) => mix('#6a4a2c', '#b8a45c', v).lerp(hue('#5f8a4a'), smooth(0.7, 1, v) * 0.8 + 0.1 * u), 'leaf', 0);
  }
  shoots.base.identity();
  return {
    rest: [whole(mat, stumps.build(), { shadow: true }), whole(fleshMat, mergeGeometries([cuts.build(), shoots.build()]))],
    ripe: [layer(mat, pieces, { shadow: true, depth: groveDepth })],
  };
}

// Ore and jade ----------------------------------------------------------------------------------------------------------------------
/** A six-sided prism that stands at 0 and ends at 1 in a point a little off its middle. */
export function prism(seed: number) {
  const ring = (y: number, r: number, k: number) => Array.from({ length: 6 }, (_, i) => v3(Math.cos((i * Math.PI) / 3) * r * (0.84 + hash2(i, seed) * 0.3), y + (hash2(i + k, seed) - 0.5) * (k ? 0.1 : 0), Math.sin((i * Math.PI) / 3) * r * (0.84 + hash2(i, seed) * 0.3)));
  const rows = [ring(0, 0.82, 0), ring(0.46, 1, 0), ring(0.74, 0.96, 7)];
  const top = v3((hash2(1, seed) - 0.5) * 0.7, 1, (hash2(2, seed) - 0.5) * 0.7);
  const pos: number[] = [];
  const t = (...l: THREE.Vector3[]) => l.forEach((p) => pos.push(p.x, p.y, p.z));
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    for (let k = 0; k < 2; k++) {
      t(rows[k][i], rows[k + 1][j], rows[k][j]);
      t(rows[k][i], rows[k + 1][i], rows[k + 1][j]);
    }
    t(rows[2][i], top, rows[2][j]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
const turnTo = (way: THREE.Vector3, spin = 0) => new THREE.Quaternion().setFromUnitVectors(UP, way.clone().normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, spin));
/** Cut stone that never dissolves before the eye, unlike the great crystals of a sect. */
const GEM = 7.3;

/** Scanned stones by name, middle, turn and height. */
function stones(wild: Shapes | null, list: [string, number, number, number, number, number?][]) {
  if (wild && list.every(([n]) => wild.has(n))) {
    const set = (far: boolean) => pile(wild, list.map(([n, x, z, turn, h, sunk = 0.2]) => {
      const g = wild.get(n)!;
      g.computeBoundingBox();
      const b = g.boundingBox!, k = h / (b.max.y - b.min.y);
      return [n, x, z, turn, k, -b.min.y * k - h * sunk] as [string, number, number, number, number, number];
    }), far);
    return { geo: set(false), far: set(true), scan: true };
  }
  const b = new Builder();
  list.forEach(([, x, z, turn, h], i) => b.add(boulder(2, 4 + i), { c: '#5a5e6a', c2: '#8a90a0', kind: 6.3, p: [x, h * 0.3, z], r: [0, turn, 0], s: [h * 0.8, h * 0.6, h * 0.8] }));
  return { geo: b.build(), far: undefined, scan: false };
}

/** A split boulder with black jade growing out of it. Struck, the crystals jump from their beds and leave stubs. */
function ore(wild: Shapes | null): Crop {
  const host = stones(wild, [['crag4', 0, 0, 0.5, 0.86, 0.24], ['crag5', 0.62, 0.3, 2.2, 0.4, 0.25], ['pebble2', -0.62, 0.42, 1.2, 0.24], ['pebble5', 0.2, 0.72, 3, 0.16], ['pebble1', -0.5, -0.5, 4, 0.2]]);
  const skin = host.scan ? scanMat('wild', { land: false, cap: 0.28, grain: ['cliff', 1.1] }) : propMat;
  if (host.scan) (skin as THREE.MeshStandardMaterial).color.set('#8f96ac');
  const mesh = new THREE.Mesh(host.geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const ray = new THREE.Raycaster();
  const beds: { p: THREE.Vector3; way: THREE.Vector3; big: number }[] = [];
  // Clusters: one on the crown, the others where the flanks have split.
  for (const [a, up, big] of [[0.3, 1.35, 1], [1.5, 0.62, 0.8], [3.5, 0.5, 0.7], [5.1, 0.72, 0.85], [2.5, 0.85, 0.55]]) {
    const way = v3(Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up));
    ray.set(way.clone().multiplyScalar(3).add(v3(0, 0.28, 0)), way.clone().negate());
    const hit = ray.intersectObject(mesh)[0];
    const p = hit ? hit.point : way.clone().multiplyScalar(0.45);
    const n = hit?.face?.normal ?? way;
    beds.push({ p, way: way.clone().multiplyScalar(1.2).add(n.dot(way) > 0 ? n : v3()).add(v3(0, 0.35, 0)).normalize(), big });
  }
  const stubs = new Builder();
  const pieces = beds.map(({ p, way, big }, i) => {
    const b = new Builder();
    const rng = new Rng(31 + i * 7);
    const side = v3(1, 0, 0).cross(way).normalize(), over = way.clone().cross(side);
    const n = 4 + Math.round(big * 4);
    for (let k = 0; k < n; k++) {
      const a = k * 2.4, out = k ? 0.05 + 0.028 * Math.sqrt(k) * big * 2 : 0;
      const at = side.clone().multiplyScalar(Math.cos(a) * out).addScaledVector(over, Math.sin(a) * out);
      const d = way.clone().addScaledVector(at, k ? 3.6 : 0).normalize();
      const h = (k ? rng.range(0.14, 0.32) : 0.5) * big, r = (k ? rng.range(0.028, 0.05) : 0.075) * (0.6 + big * 0.4);
      const set = (to: Builder, y: number, o: PartOpts) => {
        to.base.compose(at.clone().addScaledVector(d, -0.07).add(to === stubs ? p : v3()), turnTo(d, k), v3(r, y, r));
        to.add(prism(i * 9 + k), o);
      };
      set(b, h + 0.07, { c: '#080b2a', c2: ['#5468e6', '#a3b2ff', '#7a62ea'][k % 3], kind: GEM });
      if (k < 4) set(stubs, 0.07 + 0.05 * rng.next(), { c: '#080b2a', c2: '#343f8c', kind: GEM });
    }
    return { geo: b.build(), at: p };
  });
  mesh.material.dispose();
  return {
    rest: [whole(skin, host.geo, { far: host.far, shadow: true }), whole(propMat, stubs.build())],
    ripe: [layer(propMat, pieces)],
  };
}

/** Jade that has never touched the ground: a shard hangs in the air over a ring of stones, and smaller ones go round it. */
function skyjade(wild: Shapes | null): Crop {
  const ring = Array.from({ length: 7 }, (_, i) => [`pebble${(i % 6) + 1}`, Math.cos(i * 0.9 + 0.2) * (0.42 + hash2(i, 3) * 0.08), Math.sin(i * 0.9 + 0.2) * (0.42 + hash2(i, 5) * 0.08), i * 1.7, 0.13 + hash2(i, 9) * 0.12, 0.3] as [string, number, number, number, number, number]);
  const host = stones(wild, ring);
  const paint = { c: '#138a7c', c2: '#c9fff0', kind: GEM };
  const stubs = new Builder(), core = new Builder(), moons = new Builder();
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.5, r = i % 2 ? 0.2 : 0.1;
    stubs.base.compose(v3(Math.cos(a) * r, -0.04, Math.sin(a) * r), turnTo(v3(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5), i), v3(0.04, 0.1 + 0.05 * (i % 3), 0.04));
    stubs.add(prism(50 + i), { c: '#0f6a62', c2: '#6fe0cc', kind: GEM });
  }
  core.add(crystal(3), { ...paint, s: [0.125, 0.4, 0.125] });
  for (const [x, y, z, h, t] of [[0.12, -0.12, 0.03, 0.2, 0.5], [-0.1, 0.02, 0.07, 0.24, -0.42], [0.01, -0.02, -0.13, 0.17, 0.3]]) core.add(crystal(h * 90), { ...paint, p: [x, y, z], r: [t * 0.4, h * 9, t], s: [h * 0.32, h, h * 0.32] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    moons.add(crystal(20 + i), { ...paint, p: [Math.cos(a) * 0.36, Math.sin(a * 2 + 0.4) * 0.09, Math.sin(a) * 0.36], r: [0.3 * Math.sin(a), a, 0.35], s: [0.03, 0.075 + 0.03 * (i % 2), 0.03] });
  }
  return {
    rest: [whole(host.scan ? scanMat('wild', { cap: 0.8, grain: ['cliff', 1.1] }) : propMat, host.geo, { far: host.far, shadow: true }), whole(propMat, stubs.build())],
    ripe: [layer(propMat, [{ geo: core.build(), at: v3(0, 0.78, 0) }], { move: 'hover', root: v3(0, 0.78, 0), shadow: true }), layer(propMat, [{ geo: moons.build(), at: v3(0, 0.74, 0) }], { move: 'orbit', root: v3(0, 0.74, 0) })],
  };
}

// Flowers ---------------------------------------------------------------------------------------------------------------------------
const blush = (deep: number) => (u: number, v: number) => mix('#fff6ee', '#f77fb2', smooth(0.12, 1.05, v) * deep + Math.abs(u) * 0.1 * v).lerp(hue('#e9f2c4'), smooth(0.16, 0, v) * 0.6);
/** Mirror lotus: three rings of petals round a golden crown, over pads with dew on them. The pads and a bud stay. */
function lotus(): Crop {
  const pads = new Flesh();
  for (const [x, z, R, t] of [[0.42, 0.2, 0.4, 0.4], [-0.4, 0.3, 0.34, 2.2], [-0.12, -0.5, 0.44, 4.1], [0.52, -0.4, 0.22, 5.4]]) {
    pads.base.makeRotationY(t).setPosition(x, 0.045, z);
    const rim = (v: number, a: number) => 0.012 + 0.045 * v ** 7 * (0.7 + 0.5 * Math.sin(a * 2 + t)) + 0.012 * v * Math.sin(a * 5 + t);
    pads.sheet(26, 5, (u, v, o) => {
      const a = -u * (Math.PI - 0.1), r = R * v * (1 + 0.035 * Math.sin(a * 3 + t) + 0.015 * Math.sin(a * 8));
      o.set(Math.cos(a) * r, rim(v, a), Math.sin(a) * r);
    }, (_, v) => mix('#2f7a4c', '#74b25c', v * 0.8).lerp(hue('#b0605a'), smooth(0.94, 1, v) * 0.5), 'pad', 0);
    // Dew.
    for (let k = 0; k < 4; k++) {
      const a = k * 2.1 + t, r = R * (0.2 + 0.16 * k), q = 0.009 + 0.006 * (k % 3);
      pads.base.makeRotationY(t).setPosition(x, 0.045, z);
      pads.base.multiply(new THREE.Matrix4().makeTranslation(Math.cos(a) * r, rim(r / R, a) + 0.001, Math.sin(a) * r));
      pads.turned(7, 3, (v) => q * Math.cos((v * Math.PI) / 2), (v) => q * 0.8 * Math.sin((v * Math.PI) / 2), () => mix('#cfeee6', '#ffffff', 0.5), 'water');
    }
  }
  pads.base.identity();
  // A bud on its stalk, half awake.
  pads.stalk([v3(0.14, -0.1, 0.42), v3(0.16, 0.14, 0.46), v3(0.13, 0.33, 0.5)], 0.013, 0.01, '#4f8a4e', '#9cc47a', 6, 'stem', (v) => 0.02 * v);
  pads.base.makeRotationX(0.16).setPosition(0.13, 0.32, 0.5);
  for (let k = 0; k < 6; k++) pads.sheet(5, 7, blade({ a: k * 1.05, L: 0.2, W: 0.058, from: 0.95, to: 2.25, cup: 0.75, r0: 0.012, belly: 0.8 }), (u, v) => blush(1)(u, 0.35 + v * 0.65), 'still', 0.02);

  const f = new Flesh();
  f.stalk([v3(0, -0.3, 0), v3(0.01, -0.05, 0), v3(0, 0.12, 0)], 0.016, 0.02, '#4f8a4e', '#a8cc84', 6);
  const y0 = 0.12;
  for (const [n, first, L, W, from, to, deep] of [[8, 0, 0.36, 0.1, 0.05, 0.92, 0.95], [8, 0.39, 0.34, 0.098, 0.5, 1.32, 0.85], [6, 0.1, 0.28, 0.086, 0.98, 1.85, 0.7]])
    for (let i = 0; i < n; i++) {
      const w = hash2(i, n * 3 + from) - 0.5;
      f.sheet(6, 9, blade({ a: first + (i / n) * TAU + w * 0.12, L: L * (1 + w * 0.12), W, from: from + w * 0.16, to: to + w * 0.2, cup: 0.62, r0: 0.035, y0, belly: 0.78 }), blush(deep), 'petal');
    }
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, r = 0.07 + 0.012 * (i % 3), h = 0.1 + 0.02 * (i % 4);
    f.stalk([v3(Math.cos(a) * 0.05, y0 + 0.02, Math.sin(a) * 0.05), v3(Math.cos(a) * r, y0 + h * 0.6, Math.sin(a) * r), v3(Math.cos(a) * (r + 0.02), y0 + h, Math.sin(a) * (r + 0.02))], 0.0022, 0.005, '#e8b03c', '#fff0a0', 3, i % 2 ? 'glow' : 'stem');
  }
  f.turned(14, 7, (v) => (v < 0.7 ? lerp(0.018, 0.062, (v / 0.7) ** 0.7) : 0.062 * (1 - (v - 0.7) / 0.3)), (v) => y0 + (v < 0.7 ? 0.1 * (v / 0.7) : 0.1 + 0.006 * Math.sin(((v - 0.7) / 0.3) * Math.PI)), (_, v) => mix('#b9c86a', '#e4e898', v), 'stem');
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = 0.016 * Math.sqrt(i) + 0.004;
    f.base.makeTranslation(Math.cos(a) * r, y0 + 0.103, Math.sin(a) * r);
    f.turned(5, 2, (v) => 0.0062 * Math.cos((v * Math.PI) / 2), (v) => 0.006 * Math.sin((v * Math.PI) / 2), () => mix('#6f8a3c', '#8fa850', 0.4), 'stem');
  }
  return { rest: [whole(fleshMat, pads.build(), { move: 'float' })], ripe: [whole(fleshMat, f.build(), { move: 'float' })] };
}
/** How far a pool of dew stands above the ground, so that no grass grows through it. */
export const DEW = 0.3;
/** Away from any lake a lotus stands in a little basin of dew, ringed with stones. */
export function basin(wild: Shapes | null): Layer[] {
  const n = 15;
  const ring = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU, r = 0.98 + hash2(i, 41) * 0.12;
    return [`pebble${(i % 6) + 1}`, Math.cos(a) * r, Math.sin(a) * r, i * 2.3, 0.5 + hash2(i, 17) * 0.16, 0.3] as [string, number, number, number, number, number];
  });
  const host = stones(wild, ring);
  host.geo.translate(0, -DEW, 0);
  host.far?.translate(0, -DEW, 0);
  const f = new Flesh();
  f.turned(30, 6, (v) => 1.02 * (1 - v), () => 0.02, (_, v) => mix('#3c8f8c', '#1b5a66', v), 'water');
  return [whole(host.scan ? scanMat('wild', { cap: 0.8, grain: ['cliff', 1.1] }) : propMat, host.geo, { far: host.far, shadow: true }), whole(fleshMat, f.build())];
}

/** Soul lily: florets whose petals roll back on themselves, among long bowed threads. White, and lit from inside. */
function soullily(): Crop {
  const low = new Flesh();
  for (let i = 0; i < 7; i++) low.sheet(3, 6, blade({ a: i * 2.4, L: 0.2 + 0.05 * (i % 3), W: 0.013, from: 1.25, to: 0.1, cup: 0.5, r0: 0.012, belly: 0.5 }), (_, v) => mix('#24443e', '#7fa69c', v), 'leaf', (v) => 0.015 * v);
  low.stalk([v3(0, -0.02, 0), v3(0, 0.05, 0)], 0.016, 0.013, '#4a6a62', '#a8c8bc', 6);
  const f = new Flesh();
  const top = v3(0.02, 0.78, 0);
  const soft = 0.045;
  f.stalk([v3(0, 0.03, 0), v3(-0.02, 0.4, 0.01), top], 0.013, 0.0095, '#4f7268', '#b8d4cc', 6, 'stem', (v) => soft * v * v);
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * TAU, tilt = 1.02 + 0.12 * (k % 2);
    const way = v3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt));
    const at = top.clone().addScaledVector(way, 0.045);
    f.stalk([top, at], 0.006, 0.007, '#a8c8c0', '#e4efff', 4, 'stem', soft);
    f.base.compose(at, turnTo(way, k), v3(1, 1, 1));
    for (let i = 0; i < 6; i++) {
      const b = (i / 6) * TAU;
      f.sheet(2, 9, blade({ a: b, L: 0.235, W: 0.0135, from: 1.3, to: -2.3, cup: 0.5, r0: 0.004, belly: 0.7, wave: 0.34 }), (u, v) => mix('#86a4ec', '#f2f5ff', smooth(0, 0.7, v) - 0.45 * Math.abs(u) * (1 - v)), 'moon', soft);
      const [c, s] = [Math.cos(b + 0.5), Math.sin(b + 0.5)];
      // The threads bow outwards and up again, towards the sky wherever the floret looks.
      f.stalk([v3(0, 0, 0), v3(c * 0.05, 0.11, s * 0.05), v3(c * 0.13, 0.19, s * 0.13), v3(c * 0.19, 0.29, s * 0.19)], 0.0022, 0.0013, '#c9daff', '#ffffff', 3, 'moon', soft);
      f.base.multiply(new THREE.Matrix4().makeTranslation(c * 0.19, 0.29, s * 0.19));
      f.turned(4, 2, (v) => 0.0055 * Math.sin(v * Math.PI), (v) => 0.016 * v - 0.008, () => mix('#bfe0ff', '#ffffff', 0.3), 'glow', soft);
      f.base.compose(at, turnTo(way, k), v3(1, 1, 1));
    }
  }
  return { rest: [whole(fleshMat, low.build())], ripe: [whole(fleshMat, f.build())] };
}

// Peach -----------------------------------------------------------------------------------------------------------------------------
const TALL = 4;
/** A dwarf tree in full blossom, and on it one ripe fruit among green ones. */
function peach(grown: Shapes | null): Crop {
  const own = grown?.get('blossom2') ?? grown?.get('blossom');
  const light = grown?.get('blossom2_mid') ?? grown?.get('blossom_mid');
  const spots: THREE.Vector3[] = [];
  let tree: Layer;
  if (own) {
    own.computeBoundingBox();
    const b = own.boundingBox!, k = TALL / b.max.y;
    const small = (g: THREE.BufferGeometry) => g.clone().scale(k, k, k);
    // Fruit hangs under the outer boughs: the lowest and furthest leaf in each direction.
    const [p, t] = [own.attributes.position, own.attributes.aTree];
    for (let i = 0; i < 6; i++) {
      const a = 0.35 + i * 1.05;
      let best = -1e9;
      const at = v3();
      for (let j = 0; j < p.count; j += 2) {
        if (t.getW(j) < 0.5) continue;
        const [x, y, z] = [p.getX(j) * k, p.getY(j) * k, p.getZ(j) * k];
        if (y < 1.7 || y > 2.35) continue;
        const score = Math.cos(a) * x + Math.sin(a) * z - Math.abs(-Math.sin(a) * x + Math.cos(a) * z) * 1.2 - Math.abs(y - 1.98) * 0.8;
        if (score > best) {
          best = score;
          at.set(x, y, z);
        }
      }
      spots.push(best > -1e8 ? at.multiply(v3(0.9, 1, 0.9)) : v3(Math.cos(a) * 0.85, 1.95, Math.sin(a) * 0.85));
    }
    tree = whole(groveMat({ ...GROVE.blossom, limber: 0.8 }), small(own), { far: light && small(light), shadow: true, depth: groveDepth });
  } else {
    const b = new Builder();
    const wood = { c: '#4a332c', c2: '#7a5a4c' };
    for (const [x, y, z, h, rx, rz] of [[0, 0.35, 0, 0.8, 0.1, 0.18], [-0.06, 0.92, 0.05, 0.62, -0.2, -0.42], [0.16, 0.98, -0.06, 0.6, 0.3, -0.7], [-0.2, 1.2, 0.1, 0.5, 0.5, 0.8]]) b.cyl(0.035, 0.065, h, 6, { ...wood, p: [x, y, z], r: [rx, 0, rz] });
    for (const [x, y, z, s] of [[-0.42, 1.52, 0.16, 0.44], [0.5, 1.5, -0.16, 0.46], [0.06, 1.8, -0.04, 0.52]]) b.add(blob(2, 0.4, x * 9), { c: '#e88aa6', c2: '#fff0f2', kind: 4, p: [x, y, z], s: [s, s * 0.62, s] });
    for (let i = 0; i < 6; i++) spots.push(v3(Math.cos(i) * 0.5, 1.25, Math.sin(i) * 0.5));
    tree = whole(propMat, b.build(), { shadow: true });
  }
  const loose = 0.02;
  /** Hangs from 0 downwards. */
  const fruit = (f: Flesh, R: number, ripe: boolean) => {
    f.stalk([v3(0, 0.09, 0), v3(0.008, 0.045, 0), v3(0, 0, 0)], 0.006, 0.008, '#5a4030', '#7a6a3c', 5, 'stem', loose);
    f.turned(20, 14, (v, a) => {
      // Round at the shoulders, running out to a point, with a furrow down one side.
      const s = Math.sin(Math.PI * Math.min(1, v * 0.94 + 0.03)) ** 0.62 * (1 - 0.3 * smooth(0.55, 1, v));
      return R * s * (1 - 0.13 * Math.exp(-((a / 0.34) ** 2)) * Math.sin(Math.PI * clamp(v))) * (v > 0.995 ? 0 : 1);
    }, (v) => R * (0.12 * Math.sin(Math.min(1, v * 6) * Math.PI) - 2.12 * v ** 0.96),
    (u, v) => (ripe ? mix('#ffe2a4', '#ff4f6c', smooth(0.12, 0.95, v) * 0.85 + 0.35 * Math.exp(-((u * 3.4) ** 2))) : mix('#8fae58', '#d9c878', v * 0.7)), ripe ? 'fruit' : 'stem', loose);
    const long = ripe ? 0.27 : 0.17;
    for (const [a, from] of ripe ? [[0.5, 0.5], [2.6, 0.2], [4.4, 0.7]] : [[0.5, 0.4], [3.4, 0.2]]) f.sheet(4, 7, blade({ a, L: long, W: long * 0.13, from, to: -0.9, cup: 0.5, r0: 0.006, y0: 0.05, belly: 0.85 }), (_, v) => mix('#3f7a38', '#a6cc5c', v), 'leaf', (v) => loose + 0.02 * v);
  };
  const green = new Flesh();
  for (const [i, p] of spots.slice(1).entries()) {
    green.base.makeRotationY(i * 1.9).setPosition(p.x, p.y - 0.05, p.z);
    fruit(green, 0.045 + 0.012 * (i % 3), false);
  }
  const f = new Flesh();
  fruit(f, 0.115, true);
  const at = spots[0].clone().add(v3(0, -0.06, 0));
  return { rest: [tree, whole(fleshMat, green.build())], ripe: [layer(fleshMat, [{ geo: f.build(), at }], { root: at.clone() })] };
}

// Chest -----------------------------------------------------------------------------------------------------------------------------
/** Boards bound in bronze round a jade eye. The lid swings back on its hinges and stays open. */
function chest(): Crop {
  const gold = { c: '#a87c3e', c2: '#ecc46a', kind: 11 };
  const wood = { c: '#8f4a34', kind: 9.5, grain: 0 as const };
  const silk = { c: '#5a1420', c2: '#a83a44' };
  const b = new Builder(), lid = new Builder();
  const T = 0.045;
  b.box(1, 0.06, 0.66, { ...wood, p: [0, 0.09, 0] });
  for (const e of [-1, 1]) {
    b.box(1, 0.46, T, { ...wood, p: [0, 0.31, e * (0.33 - T / 2)] }).box(T, 0.46, 0.66 - T * 2, { ...wood, p: [e * (0.5 - T / 2), 0.31, 0] });
    // Red silk inside.
    b.box(1 - T * 2, 0.4, 0.008, { ...silk, p: [0, 0.32, e * (0.33 - T - 0.004)] }).box(0.008, 0.4, 0.66 - T * 2, { ...silk, p: [e * (0.5 - T - 0.004), 0.32, 0] });
    b.box(1.06, 0.07, T + 0.03, { ...gold, p: [0, 0.505, e * (0.36 - T / 2 - 0.015)] }).box(T + 0.03, 0.07, 0.72, { ...gold, p: [e * (0.53 - T / 2 - 0.015), 0.505, 0] });
  }
  b.box(1 - T * 2, 0.012, 0.66 - T * 2, { c: '#6a1a26', p: [0, 0.126, 0] }).box(1.06, 0.07, 0.72, { ...gold, p: [0, 0.08, 0] });
  // A few coins that rolled into the corners.
  for (let i = 0; i < 9; i++) b.cyl(0.026, 0.026, 0.007, 10, { ...gold, p: [-0.38 + 0.24 * hash2(i, 2) + (i % 2) * 0.5, 0.137 + 0.006 * (i % 3), -0.2 + 0.4 * hash2(i, 7)], r: [0.2 * (i % 3), i, 0.15] });
  for (const x of [-0.46, 0, 0.46]) {
    for (const e of [-1, 1]) {
      b.box(0.09, 0.46, 0.03, { ...gold, p: [x, 0.3, e * 0.335] });
      for (const y of [0.2, 0.42]) b.ball(0.024, 0, { c: '#ffe6a8', p: [x, y, e * 0.355] });
    }
  }
  for (const q of [-1, 1]) {
    b.add(new THREE.TorusGeometry(0.09, 0.018, 5, 12), { ...gold, p: [q * 0.545, 0.36, 0], r: [0, Math.PI / 2, 0] });
    for (const e of [-1, 1]) b.ball(0.08, 0, { ...gold, p: [q * 0.46, 0.04, e * 0.31], s: [1, 0.8, 1.2] });
    // Hinges.
    b.cyl(0.026, 0.026, 0.13, 8, { ...gold, p: [q * 0.3, 0.54, -0.35], r: [0, 0, Math.PI / 2] });
  }
  const hinge = v3(0, 0.54, -0.35);
  lid.base.makeTranslation(-hinge.x, -hinge.y, -hinge.z);
  const half = (r: number, w: number, open: boolean) => new THREE.CylinderGeometry(r, r, w, 18, 1, open, 0, Math.PI).rotateZ(Math.PI / 2);
  lid.add(half(0.34, 1, false), { c: '#8f4a34', kind: 9, p: [0, 0.545, 0], s: [1, 1, 0.98] }).add(half(0.3, 0.92, true).scale(-1, 1, 1), { ...silk, p: [0, 0.545, 0] });
  for (const e of [-1, 1]) {
    lid.box(1.06, 0.05, 0.05, { ...gold, p: [0, 0.565, e * 0.335] }).box(0.05, 0.05, 0.72, { ...gold, p: [e * 0.505, 0.565, 0] });
    lid.add(new THREE.CircleGeometry(0.3, 14, 0, Math.PI), { ...silk, p: [e * 0.458, 0.545, 0], r: [0, -e * Math.PI / 2, 0] });
  }
  for (const x of [-0.46, 0, 0.46]) {
    lid.add(half(0.36, 0.09, true), { ...gold, p: [x, 0.545, 0] });
    for (let k = 1; k < 6; k++) lid.ball(0.024, 0, { c: '#ffe6a8', p: [x, 0.545 + Math.sin((k * Math.PI) / 6) * 0.362, Math.cos((k * Math.PI) / 6) * 0.362] });
  }
  // Clouded lock plate round a jade eye.
  lid.cyl(0.15, 0.15, 0.04, 14, { ...gold, p: [0, 0.55, 0.385], r: [Math.PI / 2, 0, 0] }).ball(0.075, 1, { c: '#3fd0b0', c2: '#c9fff0', kind: 5, p: [0, 0.55, 0.4], s: [1, 1, 0.6] }).box(0.05, 0.13, 0.05, { ...gold, p: [0, 0.42, 0.38] });
  return { rest: [whole(propMat, b.build(), { shadow: true })], ripe: [layer(propMat, [{ geo: lid.build(), at: hinge }], { move: 'lid', root: hinge.clone(), shadow: true })] };
}

export function growCrops(grown: Shapes | null, wild: Shapes | null): Record<CropKind, Crop> {
  return { herb: herb(), bamboo: bamboo(), ore: ore(wild), lotus: lotus(), skyjade: skyjade(wild), peach: peach(grown), soullily: soullily(), chest: chest() };
}
/** What flies about: petals and leaves flutter, stones and splinters fall. */
export function chipShapes(): Record<Chip, { geo: THREE.BufferGeometry; mat: THREE.Material; heavy: boolean }> {
  const sheet = (L: number, W: number, a: string, b: string, stuff: Stuff) => {
    const f = new Flesh();
    f.sheet(3, 4, blade({ a: 0, L, W, from: 0.35, to: -0.35, cup: 0.5, r0: -L / 2, belly: 0.8 }), (_, v) => mix(a, b, v), stuff);
    return { geo: f.build(), mat: fleshMat, heavy: false };
  };
  const bit = (geo: THREE.BufferGeometry, o: PartOpts) => ({ geo: new Builder().add(geo, o).build(), mat: propMat, heavy: true });
  return {
    petal: sheet(0.11, 0.038, '#fff0f0', '#f78fbb', 'still'),
    white: sheet(0.13, 0.012, '#b8d0ff', '#ffffff', 'moon'),
    leaf: sheet(0.15, 0.014, '#4f9a5c', '#b4e08a', 'leaf'),
    stone: bit(boulder(1, 5), { c: '#4c505c', c2: '#8a90a4', kind: 6.3, s: [0.07, 0.05, 0.06] }),
    gem: bit(prism(4), { c: '#1a2470', c2: '#8f9fff', kind: GEM, s: [0.024, 0.11, 0.024] }),
    jade: bit(crystal(6), { c: '#138a7c', c2: '#c9fff0', kind: GEM, s: [0.02, 0.06, 0.02] }),
  };
}
