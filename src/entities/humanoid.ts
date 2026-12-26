import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../core/math';
import { Builder, crystal, patch, propMat, skinEdit, skinTone } from '../world/materials';
import type { Kit, Model } from '../world/models';
import { FIGURES, figureFace, WOMEN, type FigureId } from './figure';
import { Rig, type BoneDef } from './rig';
import type { Blow } from './blows';
import type { Gesture } from './gestures';
import { flightOf, Mount } from './mounts';
import { ARMS_OF, type Arm } from './parts';
import { grasp, Stride, type Manner } from './stride';
import { NOCK, PAIRED } from './styles';
import { isTool, loadGeo, toolGeo } from './tools';

export interface Look {
  female: boolean;
  robe: string;
  trim: string;
  inner: string;
  hair: string;
  eye: string;
  style: 'long' | 'knot' | 'tail' | 'wild';
  mark?: string;
  skin?: string;
  /** Wears this sculpted body when its file has loaded; the rest of the look is the stand-in. */
  figure?: FigureId;
}

export const BONES: BoneDef[] = [
  ['hips', null, 0, 0.95, 0],
  ['spine', 'hips', 0, 0.12, 0],
  ['chest', 'spine', 0, 0.18, 0],
  ['head', 'chest', 0, 0.25, 0],
  ['hair1', 'head', 0, 0.12, -0.1],
  ['hair2', 'hair1', 0, -0.3, 0],
  ['uArmL', 'chest', 0.172, 0.17, 0],
  ['fArmL', 'uArmL', 0, -0.27, 0],
  ['handL', 'fArmL', 0, -0.25, 0],
  ['uArmR', 'chest', -0.172, 0.17, 0],
  ['fArmR', 'uArmR', 0, -0.27, 0],
  ['handR', 'fArmR', 0, -0.25, 0],
  ['thighL', 'hips', 0.09, -0.04, 0],
  ['shinL', 'thighL', 0, -0.43, 0],
  ['footL', 'shinL', 0, -0.41, 0],
  ['thighR', 'hips', -0.09, -0.04, 0],
  ['shinR', 'thighR', 0, -0.43, 0],
  ['footR', 'shinR', 0, -0.41, 0],
  ['skirtF', 'hips', 0, 0.04, 0.05],
  ['skirtB', 'hips', 0, 0.04, -0.05],
];
const B = Object.fromEntries(BONES.map((b, i) => [b[0], i])) as Record<string, number>;

/** Sphere point to head surface: narrow jaw, slightly flat back. */
function headShape(x: number, y: number, z: number, f: boolean, k = 1): [number, number, number] {
  const jaw = y < 0 ? 1 - (f ? 0.5 : 0.42) * Math.pow(-y, 1.7) : 1;
  return [x * 0.107 * jaw * k, 1.64 + y * 0.137 * k, (z * 0.117 * (y < 0 ? 1 - 0.18 * y * y : 1) + (y < 0 ? 0.012 * -y : 0)) * k];
}
function reshape(g: THREE.BufferGeometry, fn: (x: number, y: number, z: number) => [number, number, number]) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...fn(p.getX(i), p.getY(i), p.getZ(i)));
  g.computeVertexNormals();
  return g;
}
// Lathe winding faces outward only when the profile climbs.
const lathe = (pts: [number, number][], seg: number, from = 0, len = Math.PI * 2) => new THREE.LatheGeometry([...pts].sort((a, b) => a[1] - b[1]).map(([r, y]) => new THREE.Vector2(r, y)), seg, from, len);

function buildBody(L: Look) {
  const b = new Builder();
  const f = L.female;
  const skin = L.skin ?? (f ? '#f6d9c2' : '#eccaae');
  const W = f ? 0.9 : 1.04;
  const vert = (y0: number, y1: number, lo: number, hi: number) => (_x: number, y: number): [number, number, number, number] => {
    const w = smooth(y0, y1, y);
    return [lo, 1 - w, hi, w];
  };
  const mix = (a: string, c: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(c), k).getHexString();
  const lum = (c: string) => { const q = new THREE.Color(c); return q.r * 0.3 + q.g * 0.59 + q.b * 0.11; };
  // Coat takes the darker of the two cloth colours, so every robe reads as two layers.
  const deep = lum(L.robe) > lum(L.trim) ? L.trim : mix(L.robe, L.inner.length && lum(L.inner) < lum(L.robe) ? L.inner : '#1c2430', 0.42);
  const coat = mix(deep, '#101820', 0.12);
  // Torso.
  const waist = f ? 0.108 : 0.128;
  const prof: [number, number][] = [[0.132, 0.96], [waist, 1.05], [f ? 0.122 : 0.14, 1.16], [f ? 0.15 : 0.166, 1.27], [f ? 0.15 : 0.176, 1.36], [f ? 0.128 : 0.152, 1.43], [0.09, 1.478], [0.05, 1.505]];
  const torsoSkin = (x: number, y: number) => (y < 1.12 ? vert(0.98, 1.12, B.hips, B.spine)(x, y) : vert(1.14, 1.28, B.spine, B.chest)(x, y));
  b.add(lathe(prof, 18), { c: L.robe, c2: L.robe, kind: 13, s: [W * 1.03, 1, 0.76], skin: torsoSkin });
  const rad = (y: number) => {
    let i = 0;
    while (i < prof.length - 2 && prof[i + 1][1] < y) i++;
    return lerp(prof[i][0], prof[i + 1][0], clamp((y - prof[i][1]) / (prof[i + 1][1] - prof[i][1])));
  };
  /** A strip of cloth lying on the torso: `fn` gives angle, height and half-width along it. */
  const ribbon = (n: number, off: number, c: string, kind: number, fn: (t: number) => [number, number, number]) => {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const [a, y, w] = fn(i / n);
      // Enough columns to follow the chest instead of cutting through it.
      for (const q of [-1, -0.5, 0, 0.5, 1]) {
        const r = rad(y) + off;
        const A = a + (q * w) / r;
        pos.push(Math.sin(A) * r * W * 1.03, y, Math.cos(A) * r * 0.76 + off * 0.3);
      }
      if (i < n)
        for (let k = i * 5; k < i * 5 + 4; k++) idx.push(k, k + 1, k + 5, k + 1, k + 6, k + 5, k, k + 5, k + 1, k + 1, k + 5, k + 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    // Both faces share vertices, so the outward normal is set by hand.
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.flatMap((_, i) => (i % 3 ? [] : [pos[i], 0.03, pos[i + 2] * 1.5])), 3));
    g.setIndex(idx);
    b.add(g, { c, kind, skin: torsoSkin, line: false });
  };
  // Under-robe in the opening, then the crossed collar, left over right.
  ribbon(12, 0.005, L.inner, 0, (t) => [0, lerp(1.24, 1.485, t), lerp(0.004, 0.062, t)]);
  const lapel = (q: number) => (t: number): [number, number, number] => [lerp(q * 0.95, q * -0.3, Math.pow(t, 1.25)), lerp(1.492, 1.09, t), 0.019];
  ribbon(12, 0.008, L.trim, 12, lapel(-1));
  ribbon(12, 0.013, L.trim, 12, lapel(1));
  b.add(lathe([[0.06, 1.47], [0.054, 1.5], [0.057, 1.525]], 14, 0.75, Math.PI * 2 - 1.5), { c: L.trim, s: [1.08, 1, 1.02], p: [0, 0, -0.006], bone: B.chest, line: false });
  b.cyl(0.04, 0.048, 0.12, 10, { c: skin, p: [0, 1.52, -0.004], bone: B.head }, true);
  // Belt and sash.
  b.cyl(waist + 0.024, waist + 0.032, 0.1, 18, { c: L.trim, kind: 12, p: [0, 1.03, 0], s: [W * 1.03, 1, 0.88], bone: B.hips }, true);
  for (const y of [0.988, 1.074]) b.cyl(waist + 0.031, waist + 0.033, 0.014, 18, { c: '#d9b25e', p: [0, y, 0], s: [W * 1.03, 1, 0.88], bone: B.hips, line: false }, true);
  b.ball(0.024, 1, { c: '#6fd6bd', c2: '#c9fff0', p: [0, 1.03, waist * 0.88 + 0.03], s: [1, 1.1, 0.6], bone: B.hips, line: false });
  // Belt plaque: a gold setting around the jade, with small studs along the sash.
  b.add(new THREE.TorusGeometry(0.03, 0.006, 5, 16), { c: '#e9c46a', p: [0, 1.03, waist * 0.88 + 0.034], s: [1, 1.1, 0.7], bone: B.hips, line: false });
  for (const q of [-1, 1]) for (const k of [1, 2]) b.ball(0.009, 0, { c: '#e9c46a', p: [Math.sin(q * k * 0.34) * (waist + 0.036) * W * 1.03, 1.03, Math.cos(q * k * 0.34) * (waist + 0.036) * 0.88], bone: B.hips, line: false });
  for (const q of [-1, 1]) b.box(0.036, 0.5, 0.01, { c: mix(L.trim, L.robe, 0.25), c2: L.trim, p: [q * 0.024, 0.77, 0.172 + q * 0.003], r: [-0.12, 0, q * 0.045], bone: B.skirtF, line: false });
  // Jade pendant and tassel at the hip.
  b.ball(0.02, 0, { c: '#7fd8be', p: [0.125, 0.86, 0.125], s: [1, 1.2, 0.5], bone: B.skirtF, line: false }).cyl(0.004, 0.012, 0.15, 5, { c: '#c8485a', p: [0.125, 0.765, 0.13], bone: B.skirtF, line: false });
  // Robe skirts, open at both sides, falling in soft pleats.
  const hem: [number, number][] = [[waist + 0.012, 1.05], [0.158, 0.92], [0.182, 0.74], [0.208, 0.5], [0.238, 0.26], [0.262, f ? 0.09 : 0.15]];
  const sk = (bone: number) => (_x: number, y: number): [number, number, number, number] => {
    const w = smooth(1.02, 0.72, y);
    return [B.hips, 1 - w, bone, w];
  };
  const half = Math.PI * 0.94;
  const pleat = (g: THREE.BufferGeometry, n: number, k = 0.085) =>
    reshape(g, (x, y, z) => {
      const w = smooth(1.0, 0.3, y);
      const s = 1 + (Math.sin(Math.atan2(x, z) * n) * k - 0.02) * w;
      return [x * s, y, z * s];
    });
  const last = hem[5];
  const band: [number, number][] = [[last[0] - 0.007, last[1] + 0.05], [last[0] + 0.004, last[1]]];
  const hemC = mix(L.robe, L.trim, 0.3);
  for (const [bone, mid] of [[B.skirtF, 0], [B.skirtB, Math.PI]] as const) {
    b.add(pleat(lathe(hem, 26, mid - half / 2, half), 13), { c: hemC, c2: L.robe, kind: 13, s: [W, 1, 0.86], skin: sk(bone) });
    b.add(pleat(lathe(band, 26, mid - half / 2, half), 13), { c: L.trim, kind: 12, s: [W * 1.01, 1, 0.87], skin: sk(bone) });
  }
  // Long open coat over the back.
  const tail: [number, number][] = hem.map(([r, y], i) => [r + 0.014 + i * 0.004, i === 5 ? 0.24 : y]);
  tail[4] = [0.242, 0.4];
  const wide = Math.PI * 0.98;
  b.add(pleat(lathe(tail, 22, Math.PI - wide / 2, wide), 9, 0.07), { c: mix(coat, L.robe, 0.12), c2: coat, kind: 13, s: [W, 1, 0.88], skin: sk(B.skirtB) });
  b.add(pleat(lathe([[tail[5][0] - 0.004, 0.275], [tail[5][0] + 0.004, 0.24]], 22, Math.PI - wide / 2, wide), 9, 0.07), { c: '#d9b25e', s: [W * 1.005, 1, 0.885], skin: sk(B.skirtB), line: false });
  const open = 0.98;
  b.add(lathe(prof.slice(1, 7).map(([r, y]) => [r + 0.011, y]), 16, open, Math.PI * 2 - open * 2), { c: coat, s: [W * 1.04, 1, 0.79], skin: torsoSkin });
  // Limbs.
  for (const q of [1, -1]) {
    const S = q > 0 ? 'L' : 'R';
    const sx = q * 0.172;
    const [ua, fa] = [B[`uArm${S}`], B[`fArm${S}`]];
    // One flowing sleeve from shoulder to cuff, bending with the elbow and draping at the back.
    const arm = (_x: number, y: number): [number, number, number, number] => {
      if (y > 1.3) {
        const w = smooth(1.45, 1.36, y);
        return [B.chest, 1 - w, ua, w];
      }
      const w = smooth(1.21, 1.09, y);
      return [ua, 1 - w, fa, w];
    };
    const drape = (g: THREE.BufferGeometry) => reshape(g, (x, y, z) => {
      const t = smooth(1.12, 0.88, y);
      const hi = smooth(1.36, 1.44, y);
      return [x * (1 - t * 0.2) - q * hi * 0.035, y - (z < 0 ? -z * 1.15 * t : 0), z * (1 + t * 0.32)];
    });
    b.add(drape(lathe([[0.012, 1.462], [0.04, 1.45], [0.058, 1.415], [0.063, 1.36], [0.059, 1.27], [0.057, 1.17], [0.064, 1.08], [0.084, 0.98], [0.112, 0.885]], 14)), { c: mix(L.robe, L.trim, 0.16), c2: L.robe, p: [sx, 0, 0], skin: arm });
    b.add(drape(lathe([[0.108, 0.915], [0.117, 0.88]], 14)), { c: L.trim, kind: 12, p: [sx, 0, 0], skin: arm });
    // Dark lining, so the open cuff has depth.
    b.add(drape(lathe([[0.02, 0.96], [0.108, 0.888]], 14)), { c: mix(L.trim, '#14181c', 0.62), p: [sx, 0, 0], bone: fa, line: false });
    b.cyl(0.032, 0.026, 0.16, 8, { c: skin, p: [sx, 0.905, 0], bone: fa }, true);
    // Hand: palm, fingers curled as one, thumb.
    b.ball(0.034, 1, { c: skin, p: [sx, 0.832, 0.004], s: [0.62, 1.05, 0.95], bone: B[`hand${S}`] });
    b.ball(0.026, 1, { c: skin, p: [sx - q * 0.004, 0.79, 0.01], s: [0.62, 1.25, 1.05], bone: B[`hand${S}`] });
    b.ball(0.012, 0, { c: skin, p: [sx - q * 0.012, 0.825, 0.036], s: [0.9, 2, 0.9], r: [-0.4, 0, 0], bone: B[`hand${S}`] });
    const lx = q * 0.09;
    b.cyl(0.082, 0.062, 0.45, 8, { c: L.inner, p: [lx, 0.7, 0], bone: B[`thigh${S}`] }, true);
    b.ball(0.063, 0, { c: L.inner, p: [lx, 0.48, 0], bone: B[`shin${S}`] });
    b.cyl(0.064, 0.05, 0.38, 10, { c: '#2c2a30', c2: '#3c3a42', p: [lx, 0.27, 0], bone: B[`shin${S}`] }, true);
    b.cyl(0.067, 0.066, 0.025, 10, { c: L.trim, p: [lx, 0.44, 0], bone: B[`shin${S}`], line: false }, true);
    b.ball(0.055, 1, { c: '#26242a', p: [lx, 0.045, 0.045], s: [0.85, 0.75, 1.95], bone: B[`foot${S}`] });
    b.box(0.09, 0.022, 0.21, { c: '#e6ddc8', p: [lx, 0.011, 0.045], bone: B[`foot${S}`] });
  }
  // Head.
  b.add(reshape(new THREE.SphereGeometry(1, 20, 16), (x, y, z) => headShape(x, y, z, f)), { c: skin, bone: B.head });
  for (const q of [-1, 1]) b.ball(0.024, 0, { c: skin, p: [q * 0.106, 1.625, -0.004], s: [0.45, 1.2, 0.8], bone: B.head });
  b.ball(0.0085, 1, { c: skin, p: [0, 1.603, 0.1135], s: [0.9, 1.1, 1.1], bone: B.head, line: false });
  // Hair cap: the face opening is tucked inside the skull.
  b.add(
    reshape(new THREE.SphereGeometry(1, 24, 18), (x, y, z) => {
      const open = z > 0.12 && y < 0.56 - Math.abs(x) * 0.34;
      const nape = y < -0.55;
      return headShape(x, y, z, f, open || nape ? 0.8 : 1.1 + (y > 0 ? 0.03 : 0));
    }),
    { c: L.hair, c2: mix(L.hair, '#8fa0b8', 0.16), bone: B.head },
  );
  const strand = (x: number, y: number, z: number, len: number, w: number, rx: number, rz: number, bone = B.head) =>
    b.add(
      // A lock of hair: rounded where it leaves the scalp, fine at the tip.
      reshape(new THREE.SphereGeometry(1, 7, 8), (a, u, c) => {
        const t = (u + 1) / 2;
        const k = w * (0.35 + 0.75 * t);
        return [a * k, u * len * 0.5, c * k];
      }), { c: L.hair, c2: mix(L.hair, '#8fa0b8', 0.1), p: [x + Math.sin(rz) * len * 0.5, y - (Math.cos(rz) * len) / 2, z + Math.sin(rx) * len * -0.5], r: [rx, 0, rz], s: [1, 1, 0.5], bone, line: false });
  for (const [x, l, rz] of f ? [[-0.075, 0.13, -0.25], [-0.045, 0.085, -0.1], [0.05, 0.09, 0.15], [0.08, 0.13, 0.25]] : [[-0.07, 0.1, -0.5], [-0.03, 0.12, -0.2], [0.04, 0.13, 0.35], [0.078, 0.1, 0.5]]) strand(x, 1.745, 0.095 - Math.abs(x) * 0.35, l, 0.026, -0.12, rz);
  for (const q of [-1, 1]) strand(q * 0.103, 1.67, 0.05, f ? 0.36 : 0.26, 0.02, 0.03, q * 0.05);
  const fall = (len: number, w: number, top: number, z: number, th = 0.42) =>
    b.add(
      reshape(new THREE.CylinderGeometry(1, 1, 1, 10, 7), (x, y, zz) => {
        const t = 0.5 - y;
        const r = w * (t < 0.15 ? 0.82 + t * 1.2 : 1) * (1 - Math.pow(t, 2.4) * 0.72);
        return [x * r, top - t * len, z + zz * r * th - Math.sin(t * 2.4) * 0.035];
      }),
      {
        c: L.hair, skin: (_x, y) => {
          const w = smooth(top - 0.1, top - 0.36, y);
          const h2 = smooth(top - 0.3, top - 0.62, y);
          return h2 > 0 ? [B.hair1, 1 - h2, B.hair2, h2] : [B.head, 1 - w, B.hair1, w];
        },
      },
    );
  // Silk ribbons tied into the hair stream with it.
  const tie = (x: number, y: number, z: number) => {
    for (const q of [-1, 1])
      b.add(
        reshape(new THREE.BoxGeometry(0.02, 0.56, 0.004, 1, 7, 1), (a, u, w) => {
          const t = 0.28 - u;
          return [x + q * (0.014 + t * 0.1) + a, y - t, z - Math.sin(t * 5) * 0.02 - t * 0.05 + w];
        }),
        { c: L.trim, line: false, skin: (_x, u) => (u > y - 0.26 ? [B.head, 1 - smooth(y - 0.02, y - 0.26, u), B.hair1, smooth(y - 0.02, y - 0.26, u)] : [B.hair1, 1 - smooth(y - 0.26, y - 0.5, u), B.hair2, smooth(y - 0.26, y - 0.5, u)]) },
      );
  };
  if (L.style === 'long') tie(0, 1.79, -0.125);
  else if (L.style === 'knot') tie(0, 1.785, -0.125);
  else if (L.style === 'tail') tie(0, 1.79, -0.2);
  if (L.style === 'long') {
    fall(f ? 0.92 : 0.75, 0.108, 1.72, -0.078);
    b.ball(0.045, 0, { c: L.hair, p: [0, 1.8, -0.05], bone: B.head }).cyl(0.008, 0.008, 0.2, 4, { c: '#dfe9ff', p: [0, 1.8, -0.05], r: [0, 0.4, 1.45], bone: B.head });
    b.ball(0.016, 0, { c: '#8fc7ff', kind: 5, p: [0.1, 1.812, -0.09], bone: B.head });
  } else if (L.style === 'knot') {
    fall(0.62, 0.095, 1.7, -0.082);
    b.ball(0.058, 1, { c: L.hair, p: [0, 1.82, -0.03], s: [1, 0.9, 1], bone: B.head }).cyl(0.036, 0.042, 0.035, 8, { c: '#d9a94e', p: [0, 1.785, -0.03], bone: B.head });
    b.cyl(0.007, 0.007, 0.22, 4, { c: '#d9a94e', p: [0, 1.82, -0.03], r: [0, 0, 1.45], bone: B.head });
  } else if (L.style === 'tail') {
    b.cyl(0.032, 0.036, 0.05, 7, { c: '#d9a94e', p: [0, 1.785, -0.085], r: [-0.9, 0, 0], bone: B.head });
    fall(0.74, 0.066, 1.8, -0.15, 0.8);
  } else {
    fall(0.68, 0.12, 1.72, -0.075, 0.5);
    for (let i = 0; i < 7; i++) {
      const a = -1.2 + i * 0.4;
      b.add(new THREE.ConeGeometry(0.035, 0.2, 4), { c: L.hair, p: [Math.sin(a) * 0.09, 1.75 - Math.abs(a) * 0.03, -0.09], r: [-2.2, a * 0.5, a * 0.4], bone: B.head });
    }
  }
  return b.build();
}

const faceCache = new Map<string, THREE.CanvasTexture>();
function faceTexture(L: Look) {
  const id = `${L.female}${L.eye}${L.mark}${L.hair}`;
  const hit = faceCache.get(id);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.scale(2, 2);
  g.lineCap = 'round';
  const soft = (x: number, y: number, r: number, c: string, sy = 1) => {
    g.save();
    g.translate(x, y);
    g.scale(1, sy);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
    gr.addColorStop(0, c);
    gr.addColorStop(1, c.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = gr;
    g.fillRect(-r, -r, r * 2, r * 2);
    g.restore();
  };
  const F = L.female;
  const iris = new THREE.Color(L.eye);
  const tone = (k: number) => '#' + iris.clone().multiplyScalar(k).getHexString();
  for (const q of [-1, 1]) {
    soft(128 + q * 62, 146, 27, F ? 'rgba(240,120,110,0.34)' : 'rgba(226,120,96,0.16)', 0.62);
    g.save();
    g.translate(128 + q * 47, 112);
    g.scale(q * 1.16, 1.22);
    // Lid shadow sinks the eye into the face.
    soft(2, -9, 30, 'rgba(150,84,72,0.26)', 0.6);
    const h = F ? 19 : 14;
    const eye = () => {
      g.beginPath();
      g.moveTo(-20, 6);
      g.bezierCurveTo(-14, -h + 1, 8, -h - 4, 24, -5);
      g.bezierCurveTo(20, 9, 4, 14, -9, 12);
      g.quadraticCurveTo(-17, 11, -20, 6);
    };
    eye();
    g.fillStyle = '#fbf6f0';
    g.fill();
    g.save();
    g.clip();
    const ig = g.createLinearGradient(0, -14, 0, 13);
    ig.addColorStop(0, tone(0.28));
    ig.addColorStop(0.5, tone(0.9));
    ig.addColorStop(1, tone(1.9));
    g.fillStyle = ig;
    g.beginPath();
    g.ellipse(2, -1, F ? 11.5 : 10, F ? 14.5 : 12.5, 0, 0, 7);
    g.fill();
    g.strokeStyle = tone(0.2);
    g.lineWidth = 1.4;
    g.stroke();
    g.fillStyle = '#120f16';
    g.beginPath();
    g.ellipse(2, -1.5, 4.6, 6.4, 0, 0, 7);
    g.fill();
    // Shade cast by the upper lid.
    const sg = g.createLinearGradient(0, -h, 0, 1);
    sg.addColorStop(0, 'rgba(30,18,30,.6)');
    sg.addColorStop(1, 'rgba(30,18,30,0)');
    g.fillStyle = sg;
    g.fillRect(-26, -24, 60, 26);
    g.fillStyle = '#fff';
    g.beginPath();
    g.ellipse(2 + q * 4, -6.5, 3.5, 4, 0, 0, 7);
    g.fill();
    g.globalAlpha = 0.75;
    g.beginPath();
    g.arc(2 - q * 4, 6, 1.8, 0, 7);
    g.fill();
    g.restore();
    // Upper lashes: a tapering stroke, not a uniform line.
    g.fillStyle = '#1d1419';
    g.beginPath();
    g.moveTo(-21, 7);
    g.bezierCurveTo(-15, -h, 8, -h - 5, F ? 31 : 27, F ? -11 : -7);
    g.bezierCurveTo(12, -h + 2, -10, -h + 4, -21, 7);
    g.fill();
    g.strokeStyle = 'rgba(120,64,54,.5)';
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(-9, 13);
    g.quadraticCurveTo(10, 14.5, 21, 1);
    g.stroke();
    g.beginPath();
    g.moveTo(-14, -h + 3);
    g.quadraticCurveTo(4, -h - 9, 24, -h + 1);
    g.stroke();
    // Brow, thick at the nose and fine at the temple.
    g.fillStyle = L.hair;
    g.globalAlpha = 0.86;
    const w = F ? 3.2 : 5.4;
    g.beginPath();
    g.moveTo(-20, -h - 11);
    g.quadraticCurveTo(4, -h - (F ? 21 : 19), 31, -h - (F ? 11 : 13));
    g.quadraticCurveTo(4, -h - (F ? 21 : 19) + w * 1.7, -20, -h - 11 + w);
    g.fill();
    g.globalAlpha = 1;
    g.restore();
  }
  // Nose and mouth are only hinted at.
  soft(128, 163, 9, 'rgba(176,96,74,0.4)', 0.5);
  soft(128, 206, 15, 'rgba(176,96,74,0.2)', 0.4);
  g.fillStyle = F ? 'rgba(206,84,86,.92)' : 'rgba(184,104,90,.72)';
  const mw = F ? 12 : 14;
  g.beginPath();
  g.moveTo(128 - mw, 189);
  g.quadraticCurveTo(123, 184.5, 128, 186.5);
  g.quadraticCurveTo(133, 184.5, 128 + mw, 189);
  g.quadraticCurveTo(128, F ? 199 : 195, 128 - mw, 189);
  g.fill();
  g.strokeStyle = 'rgba(112,44,44,.85)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(128 - mw - 1.5, 188);
  g.quadraticCurveTo(128, 192.5, 128 + mw + 1.5, 188);
  g.stroke();
  if (L.mark) {
    g.fillStyle = L.mark;
    g.beginPath();
    g.moveTo(128, 38);
    g.quadraticCurveTo(136, 52, 128, 66);
    g.quadraticCurveTo(120, 52, 128, 38);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  faceCache.set(id, t);
  return t;
}

/** The hero's sculpted sword: broad to ride, slender in the hand. Empty until loaded, or if the file is unusable. */
export const SWORDS: { ride: Model | null; hand: Model | null } = { ride: null, hand: null };
/** The fan (open and shut), the staff and the spear of the companions, sculpted by art/arms.py. Null until loaded. */
export const ARMS: { kit: Kit | null } = { kit: null };
/** The eight kinds of weapon of those who walk the path, three of each, sculpted by art/armory.py. Null until loaded. */
export const ARMORY: { kit: Kit | null } = { kit: null };
/** A weapon by its name, as 'sabre2': its kind and which of the three it is. */
export const armOf = (name: string): [Arm, number] | null => {
  const n = +name.slice(-1), kind = name.slice(0, -1) as Arm;
  return n >= 1 && n <= 3 && ARMS_OF.includes(kind) ? [kind, n] : null;
};
/** Along each weapon: from where to where light follows it when it moves. */
const REACH: Record<Arm, [number, number]> = { sword: [0.22, 1.08], sabre: [0.45, 1.34], spear: [1, 1.76], fist: [-0.06, 0.1], twin: [0.2, 0.94], fan: [0.16, 0.42], flute: [-0.05, 0.42], bow: [-0.6, 0.6] };
/** Where the string is tied to a bow, and where a hand draws it from. */
const [NOCK_X, NOCK_Y] = [0.15, 0.64];
const swordGlow = (tier: number) => ['#dfeef0', '#9fe8ff', '#ffd877', '#e0a8ff', '#ffb09a', '#fffbe0'][Math.min(5, tier)];
/** What glows or swings on a sculpted sword: light in the groove, seven stars, the jade and the tassel. */
function swordTrim(tier: number, ride: boolean) {
  const b = new Builder();
  const c = swordGlow(tier);
  const [w, t, k] = ride ? [0.034, 0.0142, 1] : [0.02, 0.0112, 0.62];
  for (const q of [-1, 1]) {
    b.box(w * 0.55, 0.78, 0.002, { c, kind: 5, p: [0, 0.9, q * t] });
    for (let i = 0; i < 7; i++) b.add(crystal(4), { c, c2: '#ffffff', kind: 5, p: [0, 1.38 + i * 0.12, q * t], s: [w * 0.42, w * 0.7, 0.006] });
    b.ball(0.042 * k, 2, { c: '#12a596', c2: '#a8fff0', kind: 7, p: [0, 0.27 - 0.005 * k, q * 0.05 * k], s: [1, 1, 0.55] });
  }
  if (ride) silk(b);
  const g = b.build();
  if (!ride) g.scale(1 / 2.35, 1 / 2.35, 1 / 2.35);
  return g;
}
/** A tassel tied to the pommel: cord, a flat knot, a jade bead and silk. */
function silk(b: Builder) {
  b.cyl(0.006, 0.006, 0.12, 4, { c: '#a82c34', p: [0, -0.4, 0] });
  for (const x of [-1, 0, 1]) b.add(new THREE.TorusGeometry(0.026, 0.006, 4, 4), { c: '#c23a42', p: [x * 0.026, -0.485 + Math.abs(x) * 0.004, 0], sway: 0.004 });
  b.ball(0.021, 1, { c: '#3fc0a0', c2: '#c9fff0', p: [0, -0.545, 0], sway: 0.006 }).cyl(0.02, 0.026, 0.05, 8, { c: '#d9b066', c2: '#f4d68a', p: [0, -0.585, 0], sway: 0.008 });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const r = 0.017 * Math.sqrt(i / 9);
    b.cyl(0.0055, 0.003, 0.34 - (i % 3) * 0.03, 3, { c: i % 2 ? '#c23a42' : '#a82c34', p: [Math.cos(a) * r, -0.77, Math.sin(a) * r], r: [Math.sin(a) * r * 2.5, 0, -Math.cos(a) * r * 2.5], sway: (_x, y) => 0.03 * clamp((-0.6 - y) / 0.35) });
  }
}
/** The same on its own, hanging down from the origin: in the hand and on the back it swings freely. */
const TIE = 0.34 / 2.35;
const looseSilk = () => {
  const b = new Builder();
  silk(b);
  return b.build().scale(1 / 2.35, 1 / 2.35, 1 / 2.35).translate(0, TIE, 0);
};
/** How a sword lies in the sheath on a sculpted back: SLUNG in art/robe.py, its flat to the back. */
const SLUNG = (() => {
  const y = new THREE.Vector3(Math.sin(0.62), -Math.cos(0.62), 0.06).normalize(), x = new THREE.Vector3().crossVectors(y, new THREE.Vector3(0, 0, 1)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
})();
const [bobAt, bobTo, pull] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const [bobQ, bobQ2] = [new THREE.Quaternion(), new THREE.Quaternion()];
const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const STRING = new THREE.MeshBasicMaterial({ color: '#f4efe2' });
const shapes = new Map<string, THREE.BufferGeometry>();
const shape = (id: string, make: () => THREE.BufferGeometry) => shapes.get(id) ?? (shapes.set(id, make()), shapes.get(id)!);
export const plainSword = (tier: number) => shape(`plain${Math.min(5, tier)}`, () => swordGeo(tier));
/** A bare sword for flying effects, with nothing on it that swings. */
export const bareSword = () => new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(SWORDS.hand?.geo ?? plainSword(1), SWORDS.hand?.mat ?? propMat);

function swordGeo(tier: number) {
  const b = new Builder();
  const glow = swordGlow(tier);
  b.cyl(0.026, 0.03, 0.82, 4, { c: '#9fb4b8', c2: '#eef6f6', p: [0, 0.55, 0], s: [1, 1, 0.24] });
  // Engraved marks up the blade, a cloud-winged guard set with jade, and a corded grip.
  for (const q of [-1, 1]) {
    for (let i = 0; i < 5; i++) b.box(0.016, 0.006, 0.002, { c: glow, kind: 5, p: [0, 0.24 + i * 0.075, q * 0.0085], r: [0, 0, i % 2 ? 0.6 : -0.6] });
    b.add(new THREE.TorusGeometry(0.03, 0.009, 5, 12, 4.4), { c: '#d9b066', c2: '#f4d68a', p: [q * 0.076, 0.155, 0], r: [0, q > 0 ? 0 : Math.PI, 0.6] });
    b.ball(0.017, 1, { c: '#3fc0a0', c2: '#c9fff0', p: [0, 0.128, q * 0.026], s: [1, 1, 0.5] });
  }
  for (let i = 0; i < 8; i++) b.add(new THREE.TorusGeometry(0.0165, 0.003, 4, 8), { c: '#c9a25a', p: [0, -0.06 + i * 0.022, 0], r: [Math.PI / 2 + (i % 2 ? 0.3 : -0.3), 0, 0] });
  b.add(new THREE.TorusGeometry(0.02, 0.005, 4, 10), { c: '#ecc46a', p: [0, -0.115, 0] });
  for (const q of [-1, 0, 1]) b.cyl(0.003, 0.004, 0.16, 4, { c: '#c23a42', p: [q * 0.007, -0.27, 0], r: [0, 0, q * 0.05], sway: 0.012 });
  b.add(new THREE.ConeGeometry(0.0262, 0.12, 4), { c: '#eef6f6', p: [0, 1.02, 0], s: [1, 1, 0.24] });
  b.cyl(0.008, 0.009, 0.78, 4, { c: glow, kind: 5, p: [0, 0.54, 0], s: [1, 1, 0.95] });
  b.box(0.17, 0.028, 0.05, { c: '#b98a3a', c2: '#ecc46a', p: [0, 0.125, 0] });
  for (const q of [-1, 1]) b.ball(0.022, 0, { c: '#ecc46a', p: [q * 0.088, 0.135, 0] });
  b.cyl(0.015, 0.016, 0.2, 6, { c: '#4a2c28', p: [0, 0.02, 0] }).ball(0.026, 0, { c: '#ecc46a', p: [0, -0.09, 0] });
  b.box(0.012, 0.1, 0.012, { c: '#a82c34', p: [0, -0.15, 0], sway: 0.01 });
  return b.build();
}
/** Something of about the right length, for whoever has not got the sculpted ones. */
const plainArm = (kind: Arm) => (kind === 'spear' || kind === 'fan' ? otherWeapon(kind) : plainSword(kind === 'fist' ? 1 : 0));
function otherWeapon(kind: string) {
  if (isTool(kind)) return shape(kind, () => toolGeo(kind));
  const b = new Builder();
  if (kind === 'spear') {
    b.cyl(0.016, 0.018, 2.1, 6, { c: '#3a2228', p: [0, 0.25, 0] }).add(new THREE.ConeGeometry(0.05, 0.42, 4), { c: '#8a9298', c2: '#f2e6e8', p: [0, 1.5, 0], s: [1, 1, 0.3] });
    b.cyl(0.012, 0.012, 0.34, 4, { c: '#ff5a5a', kind: 5, p: [0, 1.46, 0], s: [1, 1, 1.4] }).ball(0.05, 0, { c: '#c8485a', p: [0, 1.26, 0], s: [1, 0.7, 1] });
  } else if (kind === 'staff') {
    b.cyl(0.022, 0.026, 1.8, 6, { c: '#6d4a2c', c2: '#94683e', p: [0, 0.2, 0] }).add(new THREE.TorusGeometry(0.1, 0.02, 5, 12), { c: '#d9b25a', p: [0, 1.18, 0] }).ball(0.04, 0, { c: '#ffd877', kind: 5, p: [0, 1.18, 0] });
  } else if (kind !== 'none') {
    // Folding fan.
    for (let i = 0; i < 9; i++) b.box(0.05, 0.34, 0.006, { c: i % 2 ? '#f4ead2' : '#bfe6d0', p: [Math.sin((i - 4) * 0.22) * 0.2, 0.05 + Math.cos((i - 4) * 0.22) * 0.2, i * 0.002], r: [0, 0, -(i - 4) * 0.22] });
    b.ball(0.02, 0, { c: '#d9a94e' });
  }
  return b.build();
}

/** Draws a painted face a few millimetres nearer than it is, so that lips and nose beneath never come through it. */
const nearer = (s: { vertexShader: string }) => {
  s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q = mvPosition; q.xyz *= 1.0 - 0.007 / length(q.xyz); gl_Position = projectionMatrix * q; }');
};
const FACE_RAMP = 'saturate( dot( geometryNormal, directLight.direction ) )';
const MANNERS: Record<FigureId, Manner> = { cloud: 'scholar', night: 'calm', blade: 'bold', tiger: 'free', demon: 'fell', sister: 'lithe', ember: 'grace', moon: 'cool', falcon: 'lithe', shen: 'grace', lin: 'cool', bai: 'free', yan: 'wild', novice: 'calm', maid: 'grace', farmer: 'easy', smith: 'easy', trader: 'grace', maiden: 'grace', elder: 'scholar', merchant: 'scholar', child: 'easy', corpse: 'calm', bride: 'cool' };
const bodyCache = new Map<string, THREE.BufferGeometry>();
export type Mode = 'ground' | 'air' | 'glide' | 'fly' | 'sit' | 'bench' | 'ride' | 'dead' | 'swim';
/** The last four belong to the first sword arts: the crescent, the rain, the array and the palm. The greater ones are in blows.ts. */
export type ActName = 'slash1' | 'slash2' | 'slash3' | 'cast' | 'raise' | 'dodge' | 'hurt' | 'sweep' | 'summon' | 'seal' | 'press' | Blow | Gesture;
export interface Act {
  name: ActName;
  /** 0..1 through the action. */
  t: number;
  /** Goes on without a break from its end to its beginning. */
  loop?: boolean;
}
export interface AnimIn {
  mode: Mode;
  /** In the water: how far the body lies forward, where in the stroke it is (0 to 1), and how much of that is the quick one. */
  swim?: { lie: number; ph: number; quick: number };
  speed: number;
  vy?: number;
  bank?: number;
  pitch?: number;
  /** In the air: 0 to 1 through a second leap, for which the body goes once round. */
  whirl?: number;
  act?: Act | null;
  /** Height of the ground at a place in the world, for feet to rest on. */
  ground?: (x: number, z: number) => number;
  /** Something they look at: how far to the left, and how far down, in radians. */
  look?: [side: number, down: number] | null;
  /** On a bench: how high it is. */
  high?: number;
}

export class Humanoid {
  rig: Rig;
  group: THREE.Group;
  weapon!: THREE.Mesh;
  mount!: THREE.Object3D;
  tip = new THREE.Object3D();
  /** Where the edge begins, and the same two places on what the left hand holds. */
  base = new THREE.Object3D();
  tip2 = new THREE.Object3D();
  base2 = new THREE.Object3D();
  drawn = true;
  /** Which of the eight kinds of weapon it is, and which of its three shapes; or null for everybody who does not walk the path. */
  arm: Arm | null = null;
  design = 0;
  /** What the left hand holds. */
  off: THREE.Mesh | null = null;
  /** The two halves of a bow's string, and the arrow on it. */
  private string: THREE.Mesh[] = [];
  private arrow: THREE.Mesh | null = null;
  private pull = 0;
  private twang = 0;
  private t = Math.random() * 10;
  private stride: Stride;
  private kind: string;
  /** Glowing and swinging parts of the sculpted sword, in the hand and underfoot. */
  private trims: THREE.Mesh[] = [];
  /** The tassel of that sword, where its weight is, and how fast it swings. */
  private tassel: THREE.Mesh | null = null;
  private bob = new THREE.Vector3(NaN);
  private bobV = new THREE.Vector3();
  /** Where the cord is tied, and how fast that place moves as far as the tassel has felt it. */
  private knot = new THREE.Vector3();
  private knotV = new THREE.Vector3();
  /** Sculpted people blink, close their eyes to meditate, and frown in a fight. */
  private lids: { mat: THREE.MeshLambertMaterial; open: THREE.Texture; shut: THREE.Texture; stern: THREE.Texture; next: number; cross: boolean } | null = null;
  private sculpted = false;
  /** Size of the hands, and so of whatever they hold, against those of a grown man. */
  private size = 1;
  /** Seconds since death, and the sword the hand let go of: how it falls, and how it turns to lie flat. */
  private gone = 0;
  private loose: { t: number; fall: number; from: THREE.Quaternion; to: THREE.Quaternion } | null = null;

  /** People at peace do not frown at their work. */
  private mild: boolean;
  /** What is carried without being held, how high it rides, and how fast it is bouncing. */
  private load: { mesh: THREE.Mesh; yoke: boolean; y: number; v: number } | null = null;

  constructor(look: Look, weapon = 'sword', opts: { outline?: boolean; mild?: boolean } = {}) {
    this.mild = !!opts.mild;
    const fig = look.figure && FIGURES[look.figure];
    this.sculpted = !!fig;
    const skin = look.figure === 'demon' || look.figure === 'corpse' || look.figure === 'bride' ? 'fallen' : 'living';
    if (fig) {
      this.rig = new Rig(fig.geo, fig.bones, { outline: opts.outline === false ? 0 : 0.0034, size: 1.9, map: fig.map, glow: false, ink: fig.ink, skin });
      this.rig.bones.head.scale.setScalar(WOMEN.has(look.figure!) ? 1.04 : 1.07);
      this.size = -this.rig.bones.handL.position.y / 0.25;
      if (fig.face) {
        const [open, shut, stern] = (['open', 'shut', 'stern'] as const).map((m) => figureFace(look.figure!, m));
        const mat = patch(new THREE.MeshLambertMaterial({ map: open, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), 'face-skin', (s) => { nearer(s); skinEdit(s, FACE_RAMP, true); }, skinTone(skin));
        const face = new THREE.Mesh(fig.face, mat);
        face.receiveShadow = true;
        this.rig.bones.head.add(face);
        this.rig.veil = face;
        this.lids = { mat, open, shut, stern, next: 2, cross: false };
      }
    } else this.rig = Humanoid.plain(look, opts.outline !== false);
    this.group = this.rig.group;
    this.stride = new Stride(this.rig, look.figure ? MANNERS[look.figure] : look.female ? 'grace' : 'easy');

    this.kind = weapon;
    const own = armOf(weapon);
    if (own) {
      this.setArm(weapon);
      return;
    }
    // Disciples carry plain swords, which are lighter to draw in a crowd.
    const fine = weapon === 'sword' && opts.outline !== false && !!SWORDS.hand && !!SWORDS.ride;
    const arm = weapon === 'sword' ? undefined : ARMS.kit?.pieces.get(weapon);
    this.weapon = fine ? new THREE.Mesh(SWORDS.hand!.geo, SWORDS.hand!.mat) : arm ? new THREE.Mesh(arm.geo, ARMS.kit!.mat) : new THREE.Mesh(weapon === 'sword' ? plainSword(0) : otherWeapon(weapon), propMat);
    if (arm?.lit) this.weapon.add(new THREE.Mesh(arm.lit, propMat));
    this.weapon.castShadow = true;
    this.mount = fine ? new THREE.Mesh(SWORDS.ride!.geo, SWORDS.ride!.mat) : new THREE.Mesh(this.weapon.geometry, propMat);
    if (!fine) this.mount.scale.set(4.2, 2.35, 3.2);
    this.weapon.scale.setScalar(this.size);
    this.mount.rotation.set(Math.PI / 2, 0, 0);
    this.mount.position.set(0, -0.05, -1.05);
    this.mount.visible = false;
    this.mount.castShadow = true;
    this.group.add(this.mount);
    this.tip.position.set(0, 1.05, 0);
    this.weapon.add(this.tip);
    if (fine) {
      this.trims = [new THREE.Mesh(undefined, propMat), new THREE.Mesh(undefined, propMat)];
      this.weapon.add(this.trims[0]);
      this.mount.add(this.trims[1]);
      this.tassel = new THREE.Mesh(shape('silk', looseSilk), propMat);
      this.tassel.position.y = -TIE;
      this.weapon.add(this.tassel);
      this.setSword(0);
    }
    this.draw(false);
  }

  /** Puts one of the twenty-four weapons into these hands, in place of whatever they held. */
  setArm(name: string) {
    const [arm, design] = armOf(name) ?? ['sword', 1];
    if (this.arm === arm && this.design === design) return;
    const { bones } = this.rig;
    for (const o of [this.weapon, this.off, this.mount, ...((this.mount as Mount | undefined)?.wings ?? [])]) o?.removeFromParent();
    [this.arm, this.design, this.kind] = [arm, design, arm];
    this.trims = [];
    this.tassel = null;
    this.off = this.arrow = this.loose = null;
    this.string = [];
    const kit = ARMORY.kit, piece = `${arm}${design}`;
    const make = () => {
      const p = kit?.pieces.get(piece);
      const m = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(p?.geo ?? plainArm(arm), p ? kit!.mat : propMat);
      if (p?.lit) m.add(new THREE.Mesh(p.lit, propMat));
      m.castShadow = true;
      return m;
    };
    this.weapon = make();
    const [from, to] = REACH[arm];
    this.base.position.set(0, from, 0);
    this.tip.position.set(0, to, 0);
    this.weapon.add(this.base, this.tip);
    if (PAIRED.has(arm)) {
      this.off = make();
      this.base2.position.set(0, from, 0);
      this.tip2.position.set(0, to, 0);
      this.off.add(this.base2, this.tip2);
    }
    if (arm === 'bow') {
      const line = shape('string', () => new THREE.CylinderGeometry(0.0022, 0.0022, 1, 4, 1, true).translate(0, 0.5, 0));
      this.string = [0, 1].map(() => new THREE.Mesh(line, STRING));
      const a = kit?.pieces.get('arrow');
      this.arrow = new THREE.Mesh(a?.geo ?? shape('shaft', () => new THREE.CylinderGeometry(0.006, 0.006, 0.8, 5).translate(0, 0.4, 0)), a ? kit!.mat : propMat);
      if (a?.lit) this.arrow.add(new THREE.Mesh(a.lit, propMat));
      this.arrow.visible = false;
      this.weapon.add(...this.string, this.arrow);
      this.bend(0, 0);
    }
    const mount = new Mount(arm, kit, piece, () => new THREE.Mesh(plainArm(arm), propMat));
    for (const w of mount.wings) {
      w.visible = false;
      bones.chest.add(w);
    }
    mount.visible = false;
    this.mount = mount;
    this.group.add(mount);
    this.stride.wield = arm;
    // Only a sword goes into the sheath that was made with the body.
    bones.sheath?.scale.setScalar(arm === 'sword' ? 1 : 1e-3);
    const on = this.drawn;
    this.drawn = !on;
    this.draw(on);
  }
  /** Where the string is drawn to, seen from the grip: back along x, and up. */
  private bend(x: number, y: number) {
    const at = NOCK_X + x;
    this.string.forEach((m, i) => {
      const from = i ? -NOCK_Y : NOCK_Y;
      m.position.set(NOCK_X, from, 0);
      bobTo.set(at - NOCK_X, y - from, 0);
      m.scale.y = bobTo.length();
      m.quaternion.setFromUnitVectors(UP, bobTo.normalize());
    });
    if (!this.arrow) return;
    this.arrow.position.set(at, y, 0);
    this.arrow.quaternion.setFromUnitVectors(UP, bobTo.set(-at, 0.02 - y, 0).normalize());
  }
  /** The string follows the hand that draws it, and sings when it is let go. */
  private bowstring(dt: number, a: AnimIn) {
    const n = a.act && NOCK[a.act.name], t = a.act?.t ?? 0;
    const on = !!n && this.drawn && t > n[0] && t < n[1];
    if (!on && this.arrow!.visible) this.twang = 1;
    this.arrow!.visible = on;
    this.twang = Math.max(0, this.twang - dt * 5);
    if (!on) {
      this.pull = damp(this.pull, 0, 60, dt);
      return this.bend(this.pull + 0.035 * this.twang * Math.sin(this.t * 90), 0);
    }
    this.group.updateWorldMatrix(true, false);
    const hand = this.rig.bones.handR;
    hand.updateWorldMatrix(true, false);
    this.weapon.updateWorldMatrix(true, false);
    this.weapon.worldToLocal(hand.localToWorld(bobAt.set(0.0275, -0.0852, 0).multiplyScalar(this.size)));
    this.pull = clamp(bobAt.x - NOCK_X, 0, 0.52) * smooth(n[0], n[0] + 0.05, t);
    this.bend(this.pull, clamp(bobAt.y, -0.1, 0.1) * smooth(0, 0.3, this.pull));
  }

  /** Hangs a pole with two baskets over the right shoulder, or one basket on the left arm. */
  bear(kind: 'yoke' | 'basket', hue: number) {
    const mesh = new THREE.Mesh(loadGeo(kind, hue), propMat);
    mesh.castShadow = true;
    this.group.add(mesh);
    this.load = { mesh, yoke: kind === 'yoke', y: NaN, v: 0 };
  }
  private lug(dt: number) {
    const { mesh, yoke } = this.load!, l = this.load!, B = this.rig.bones;
    const at = (bone: THREE.Bone, x: number, y: number, z: number, out: THREE.Vector3) => this.group.worldToLocal(out.set(x, y, z).applyMatrix4(bone.matrixWorld));
    this.group.updateWorldMatrix(true, false);
    if (yoke) {
      B.chest.updateWorldMatrix(true, false);
      at(B.chest, -0.118, 0.232, -0.005, mesh.position);
      // The ends lag behind the shoulder, and so the whole load dips and rises with the step.
      const y = mesh.position.y;
      if (Number.isNaN(l.y)) l.y = y;
      const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
      for (let i = 0; i < n; i++) {
        l.v += ((y - l.y) * 95 - l.v * 2.6) * h;
        l.y += l.v * h;
      }
      mesh.scale.y = 1 + clamp((y - l.y) * 1.5, -0.13, 0.13);
      mesh.rotation.set(0.02, 0.1, 0);
    } else {
      B.handL.updateWorldMatrix(true, false);
      at(B.fArmL, 0, 0, 0, bobAt);
      at(B.handL, 0, 0, 0, bobTo);
      mesh.position.lerpVectors(bobAt, bobTo, 0.42);
      mesh.position.y -= 0.178;
      mesh.rotation.set(Math.sin(this.t * 5.2) * 0.05 * Math.min(1, this.pace), Math.atan2(bobTo.x - bobAt.x, bobTo.z - bobAt.z), 0);
    }
  }
  private pace = 0;

  /** The body and face built here in code, for everyone without a sculpted one. */
  private static plain(look: Look, outline: boolean) {
    const key = JSON.stringify(look);
    let geo = bodyCache.get(key);
    if (!geo) bodyCache.set(key, (geo = buildBody(look)));
    const rig = new Rig(geo, BONES, { outline: outline ? 0.0062 : 0, size: 1.8 });
    // Slightly large heads read better on a small screen.
    rig.bones.head.scale.setScalar(look.female ? 1.12 : 1.1);
    const f = look.female;
    const patchGeo = reshape(new THREE.SphereGeometry(1, 18, 16, Math.PI / 2 - 0.95, 1.9, Math.PI * 0.3, Math.PI * 0.55), (x, y, z) => {
      const p = headShape(x, y, z, f, 1.012);
      return [p[0], p[1] - 1.5, p[2]];
    });
    const face = new THREE.Mesh(patchGeo, patch(new THREE.MeshLambertMaterial({ map: faceTexture(look), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), 'face', nearer));
    rig.bones.head.add(face);
    return rig;
  }

  setSword(tier: number) {
    if (this.kind !== 'sword' || this.arm) return;
    if (this.trims.length) this.trims.forEach((m, i) => (m.geometry = shape(`trim${i}${Math.min(5, tier)}`, () => swordTrim(tier, i === 1))));
    else this.weapon.geometry = (this.mount as THREE.Mesh).geometry = plainSword(tier);
  }

  /** Weapon in hand, or carried on the back. */
  draw(on: boolean) {
    if (on === this.drawn && !this.loose) return;
    this.drawn = on;
    this.loose = null;
    this.weapon.scale.setScalar(this.size);
    if (this.arm) return this.stow(on, this.arm);
    const [open, shut] = this.kind === 'fan' ? [ARMS.kit?.pieces.get('fan'), ARMS.kit?.pieces.get('fanshut')] : [];
    if (open && shut) this.weapon.geometry = on ? open.geo : shut.geo;
    if (on) {
      this.rig.bones.handR.add(this.weapon);
      if (this.sculpted) grasp(this.weapon, this.size);
      else {
        this.weapon.position.set(0, -0.045, 0);
        this.weapon.rotation.set(Math.PI / 2, 0, 0);
      }
    } else if (this.kind === 'sword' && this.rig.bones.sheath) {
      this.rig.bones.sheath.add(this.weapon);
      this.weapon.position.set(0, 0, 0);
      this.weapon.quaternion.copy(SLUNG);
    } else {
      this.rig.bones.chest.add(this.weapon);
      if (this.kind === 'fan' && this.sculpted) {
        // Closed, and tucked into the sash: its tassel hangs over the skirt.
        this.rig.bones.hips.add(this.weapon);
        this.weapon.position.set(-0.068, 0.085, 0.108);
        this.weapon.rotation.set(-0.1, 0, 0.3);
      } else if (this.kind === 'fan') {
        this.weapon.position.set(0.14, -0.28, 0.06);
        this.weapon.rotation.set(0, 0, 2.7);
      } else {
        const long = this.kind !== 'sword';
        // Clear of a sculpted figure's long hair.
        this.weapon.position.set(long ? 0.1 : 0.2, long ? -0.1 : 0.26, this.sculpted ? -0.225 : -0.17);
        this.weapon.rotation.set(0.06, 0, long ? 0.3 : Math.PI - 0.62);
      }
    }
  }

  /** The same for the eight weapons of the path: each has its place on the body. */
  private stow(on: boolean, arm: Arm) {
    const { bones } = this.rig, { weapon, off, size } = this, chest = bones.chest;
    off?.scale.setScalar(size);
    if (arm === 'fan') {
      const kit = ARMORY.kit, open = kit?.pieces.get(`fan${this.design}`), shut = kit?.pieces.get(`fanshut${this.design}`);
      if (open && shut) for (const m of [weapon, off!]) {
        m.geometry = on ? open.geo : shut.geo;
        for (const c of m.children) if (c instanceof THREE.Mesh) c.visible = on;
      }
    }
    if (on) {
      const hold = (m: THREE.Object3D, left: boolean) => {
        (left ? bones.handL : bones.handR).add(m);
        if (this.sculpted) return grasp(m, size, left);
        m.position.set(0, -0.045, 0);
        m.rotation.set(Math.PI / 2, 0, 0);
      };
      hold(weapon, arm === 'bow');
      if (off) hold(off, true);
      return;
    }
    const back = this.sculpted ? -0.2 : -0.17;
    if (arm === 'sword' && bones.sheath) {
      bones.sheath.add(weapon);
      weapon.position.set(0, 0, 0);
      weapon.quaternion.copy(SLUNG);
    } else if (arm === 'fist' || arm === 'fan') {
      // At the belt, one on either side.
      for (const [m, s] of [[weapon, -1], [off!, 1]] as const) {
        bones.hips.add(m);
        if (arm === 'fan') {
          m.position.set(s * 0.1, 0.06, 0.118);
          m.rotation.set(-0.1, 0, s * -0.4);
        } else {
          m.position.set(s * 0.19, -0.03, 0.02);
          m.rotation.set(0, s > 0 ? Math.PI : 0, s * -0.12 - Math.PI / 2 * s * 0);
          m.scale.setScalar(size * 0.92);
        }
      }
    } else if (arm === 'flute') {
      // Through the sash behind, its tassel out at one side.
      bones.hips.add(weapon);
      weapon.position.set(0.1, 0.1, -0.15);
      weapon.rotation.set(0, 0, 1.28);
    } else {
      chest.add(weapon);
      if (arm === 'spear') {
        weapon.position.set(0.17, -0.42, back - 0.015);
        weapon.rotation.set(0.04, 0, 0.42);
      } else if (arm === 'bow') {
        weapon.position.set(0.02, 0, back - 0.05);
        weapon.rotation.set(0, Math.PI, 0.5);
      } else {
        weapon.position.set(-0.2, 0.27, back);
        weapon.quaternion.copy(SLUNG);
        if (off) {
          chest.add(off);
          off.position.set(0.2, 0.27, back - 0.03);
          off.quaternion.set(SLUNG.x, -SLUNG.y, -SLUNG.z, SLUNG.w);
        }
      }
    }
  }

  /** The dead hand opens: what it held drops out of it and comes to lie flat on the ground. */
  private letGo(dt: number) {
    const w = this.weapon;
    if (!this.loose) {
      this.group.updateMatrixWorld(true);
      this.group.attach(w);
      const from = w.quaternion.clone(), long = bobAt.set(0, 1, 0).applyQuaternion(from).setY(0);
      // Away from the body, so that it does not end up under the legs.
      long.x -= 0.55;
      long.normalize();
      const flat = bobTo.set(0, pull.set(0, 0, 1).applyQuaternion(from).y < 0 ? -1 : 1, 0);
      this.loose = { t: 0, fall: 0, from, to: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(pull.crossVectors(long, flat), long, flat)) };
    }
    const l = this.loose, floor = 0.028;
    l.t += dt;
    l.fall -= 9.8 * dt;
    w.position.y += l.fall * dt;
    if (w.position.y < floor) {
      w.position.y = floor;
      l.fall = l.fall < -0.6 ? l.fall * -0.24 : 0;
    }
    const k = Math.min(1, l.t / 0.3);
    w.quaternion.slerpQuaternions(l.from, l.to, k * k * (3 - 2 * k));
  }

  animate(dt: number, a: AnimIn) {
    const r = this.rig;
    this.t += dt;
    this.gone = a.mode === 'dead' ? this.gone + dt : 0;
    if (this.loose && a.mode !== 'dead') this.draw(this.drawn);
    const t = this.t;
    if (this.arm) {
      // Aloft, most stand on what they fight with; the others keep it in their hands.
      const fly = a.mode === 'fly', busy = /flute|bow|fist/.test(this.arm);
      if (fly && busy && !this.drawn) this.draw(true);
      this.weapon.visible = !fly || busy;
      if (this.off) this.off.visible = this.weapon.visible;
      const m = this.mount as Mount;
      m.visible = fly;
      for (const w of m.wings) w.visible = fly;
    } else {
      this.weapon.visible = this.kind !== 'none' && (a.mode !== 'fly' || this.kind !== 'sword');
      this.mount.visible = a.mode === 'fly' && this.kind === 'sword';
    }
    if (this.lids) {
      const l = this.lids;
      const cross = !this.mild && ((this.drawn && this.kind !== 'none') || !!a.act);
      // The look changes behind a blink.
      if (cross !== l.cross) {
        l.cross = cross;
        l.next = Math.min(l.next, t);
      }
      if (t > l.next + 0.13) l.next = t + 1.8 + Math.random() * 3.6;
      l.mat.map = a.mode === 'sit' || a.mode === 'dead' || t > l.next ? l.shut : cross ? l.stern : l.open;
    }
    this.stride.animate(dt, a, this.drawn && this.kind !== 'none' && !this.loose);
    if (this.mount.visible && this.arm) (this.mount as Mount).animate(this.stride.time, flightOf(a.speed));
    if (this.arm === 'bow') this.bowstring(dt, a);
    if (this.drawn && this.kind !== 'none' && this.arm !== 'fist' && this.gone > 0.62) this.letGo(dt);
    if (this.tassel && this.weapon.visible) this.swing(dt, this.tassel);
    this.pace = a.speed;
    if (this.load) this.lug(dt);
    r.fx.uFlash.value = Math.max(0, r.fx.uFlash.value - dt * 5);
  }

  /** A weight on a cord: it hangs plumb from the pommel, trails in the wind, and swings on after every movement. */
  private swing(dt: number, silk: THREE.Mesh) {
    const { bob, bobV, knot, knotV, weapon } = this, long = 0.22;
    weapon.updateWorldMatrix(true, false);
    bobAt.copy(silk.position).applyMatrix4(weapon.matrixWorld);
    if (!(knot.distanceToSquared(bobAt) < 1) || Number.isNaN(bob.x)) {
      knot.copy(bobAt);
      bob.copy(bobAt).addScaledVector(DOWN, long);
      bobV.set(0, 0, 0);
      knotV.set(0, 0, 0);
    }
    // Worked out as seen from the knot, so that a dash cannot whip it over the top: silk gives long before that.
    bob.sub(knot);
    const n = Math.max(1, Math.ceil(dt / 0.012));
    const h = Math.max(1e-3, dt / n);
    bobTo.subVectors(bobAt, knot).multiplyScalar(1 / Math.max(dt, 1e-3)).clampLength(0, 40);
    knot.copy(bobAt);
    for (let i = 0; i < n; i++) {
      pull.subVectors(bobTo, knotV).multiplyScalar(1 / h).clampLength(0, 22);
      knotV.addScaledVector(pull, h);
      bobV.addScaledVector(pull, -h).addScaledVector(knotV, -1.05 * h);
      bobV.y -= 9.8 * h;
      bobV.multiplyScalar(Math.exp(-3.4 * h));
      pull.copy(bob).addScaledVector(bobV, h).setLength(long);
      // Never much above level with the knot.
      if (pull.y > long * 0.2) pull.setY(long * 0.2).setLength(long);
      pull.y = Math.max(pull.y, this.group.position.y + 0.02 - knot.y);
      bobV.subVectors(pull, bob).multiplyScalar(1 / h).clampLength(0, 6);
      bob.copy(pull);
    }
    bob.add(knot);
    weapon.matrixWorld.decompose(bobTo, bobQ, bobAt);
    silk.getWorldPosition(bobAt);
    silk.quaternion.setFromUnitVectors(DOWN, bobTo.subVectors(bob, bobAt).normalize().applyQuaternion(bobQ2.copy(bobQ).invert()));
  }
}
