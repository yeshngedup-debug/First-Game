import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../core/math';
import { Builder, crystal, patch, propMat } from '../world/materials';
import type { Model } from '../world/models';
import { Rig, type BoneDef } from './rig';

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
}

const BONES: BoneDef[] = [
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
  // Cord, a flat knot, a jade bead and silk.
  b.cyl(0.006, 0.006, 0.12, 4, { c: '#a82c34', p: [0, -0.4, 0] });
  for (const x of [-1, 0, 1]) b.add(new THREE.TorusGeometry(0.026, 0.006, 4, 4), { c: '#c23a42', p: [x * 0.026, -0.485 + Math.abs(x) * 0.004, 0], sway: 0.004 });
  b.ball(0.021, 1, { c: '#3fc0a0', c2: '#c9fff0', p: [0, -0.545, 0], sway: 0.006 }).cyl(0.02, 0.026, 0.05, 8, { c: '#d9b066', c2: '#f4d68a', p: [0, -0.585, 0], sway: 0.008 });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const r = 0.017 * Math.sqrt(i / 9);
    b.cyl(0.0055, 0.003, 0.34 - (i % 3) * 0.03, 3, { c: i % 2 ? '#c23a42' : '#a82c34', p: [Math.cos(a) * r, -0.77, Math.sin(a) * r], r: [Math.sin(a) * r * 2.5, 0, -Math.cos(a) * r * 2.5], sway: (_x, y) => 0.03 * clamp((-0.6 - y) / 0.35) });
  }
  const g = b.build();
  if (!ride) g.scale(1 / 2.35, 1 / 2.35, 1 / 2.35);
  return g;
}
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
function otherWeapon(kind: string) {
  const b = new Builder();
  if (kind === 'spear') {
    b.cyl(0.016, 0.018, 2.1, 6, { c: '#3a2228', p: [0, 0.25, 0] }).add(new THREE.ConeGeometry(0.05, 0.42, 4), { c: '#8a9298', c2: '#f2e6e8', p: [0, 1.5, 0], s: [1, 1, 0.3] });
    b.cyl(0.012, 0.012, 0.34, 4, { c: '#ff5a5a', kind: 5, p: [0, 1.46, 0], s: [1, 1, 1.4] }).ball(0.05, 0, { c: '#c8485a', p: [0, 1.26, 0], s: [1, 0.7, 1] });
  } else if (kind === 'staff') {
    b.cyl(0.022, 0.026, 1.8, 6, { c: '#6d4a2c', c2: '#94683e', p: [0, 0.2, 0] }).add(new THREE.TorusGeometry(0.1, 0.02, 5, 12), { c: '#d9b25a', p: [0, 1.18, 0] }).ball(0.04, 0, { c: '#ffd877', kind: 5, p: [0, 1.18, 0] });
  } else {
    // Folding fan.
    for (let i = 0; i < 9; i++) b.box(0.05, 0.34, 0.006, { c: i % 2 ? '#f4ead2' : '#bfe6d0', p: [Math.sin((i - 4) * 0.22) * 0.2, 0.05 + Math.cos((i - 4) * 0.22) * 0.2, i * 0.002], r: [0, 0, -(i - 4) * 0.22] });
    b.ball(0.02, 0, { c: '#d9a94e' });
  }
  return b.build();
}

const bodyCache = new Map<string, THREE.BufferGeometry>();
export type Mode = 'ground' | 'air' | 'glide' | 'fly' | 'sit' | 'dead';
export interface Act {
  name: 'slash1' | 'slash2' | 'slash3' | 'cast' | 'raise' | 'dodge' | 'hurt';
  /** 0..1 through the action. */
  t: number;
}
export interface AnimIn {
  mode: Mode;
  speed: number;
  vy?: number;
  bank?: number;
  pitch?: number;
  act?: Act | null;
}

export class Humanoid {
  rig: Rig;
  group: THREE.Group;
  weapon: THREE.Mesh;
  mount: THREE.Mesh;
  tip = new THREE.Object3D();
  private drawn = true;
  private ph = Math.random() * 6;
  private t = Math.random() * 10;
  private sway = 0;
  private kind: string;
  /** Glowing and swinging parts of the sculpted sword, in the hand and underfoot. */
  private trims: THREE.Mesh[] = [];

  constructor(look: Look, weapon = 'sword', opts: { outline?: boolean } = {}) {
    const key = JSON.stringify(look);
    let geo = bodyCache.get(key);
    if (!geo) bodyCache.set(key, (geo = buildBody(look)));
    this.rig = new Rig(geo, BONES, { outline: opts.outline === false ? 0 : 0.0062, size: 1.8 });
    // Slightly large heads read better on a small screen.
    this.rig.bones.head.scale.setScalar(look.female ? 1.12 : 1.1);
    this.group = this.rig.group;
    const f = look.female;
    const patchGeo = reshape(new THREE.SphereGeometry(1, 18, 16, Math.PI / 2 - 0.95, 1.9, Math.PI * 0.3, Math.PI * 0.55), (x, y, z) => {
      const p = headShape(x, y, z, f, 1.012);
      return [p[0], p[1] - 1.5, p[2]];
    });
    const face = new THREE.Mesh(patchGeo, patch(new THREE.MeshLambertMaterial({ map: faceTexture(look), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), 'face'));
    this.rig.bones.head.add(face);
    this.kind = weapon;
    // Disciples carry plain swords, which are lighter to draw in a crowd.
    const fine = weapon === 'sword' && opts.outline !== false && !!SWORDS.hand && !!SWORDS.ride;
    this.weapon = fine ? new THREE.Mesh(SWORDS.hand!.geo, SWORDS.hand!.mat) : new THREE.Mesh(weapon === 'sword' ? plainSword(0) : otherWeapon(weapon), propMat);
    this.weapon.castShadow = true;
    this.mount = fine ? new THREE.Mesh(SWORDS.ride!.geo, SWORDS.ride!.mat) : new THREE.Mesh(this.weapon.geometry, propMat);
    if (!fine) this.mount.scale.set(4.2, 2.35, 3.2);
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
      this.setSword(0);
    }
    this.draw(false);
  }

  setSword(tier: number) {
    if (this.kind !== 'sword') return;
    if (this.trims.length) this.trims.forEach((m, i) => (m.geometry = shape(`trim${i}${Math.min(5, tier)}`, () => swordTrim(tier, i === 1))));
    else this.weapon.geometry = this.mount.geometry = plainSword(tier);
  }

  /** Weapon in hand, or carried on the back. */
  draw(on: boolean) {
    if (on === this.drawn) return;
    this.drawn = on;
    if (on) {
      this.rig.bones.handR.add(this.weapon);
      this.weapon.position.set(0, -0.045, 0);
      this.weapon.rotation.set(Math.PI / 2, 0, 0);
    } else {
      this.rig.bones.chest.add(this.weapon);
      if (this.kind === 'fan') {
        this.weapon.position.set(0.14, -0.28, 0.06);
        this.weapon.rotation.set(0, 0, 2.7);
      } else {
        const long = this.kind !== 'sword';
        this.weapon.position.set(long ? 0.1 : 0.2, long ? -0.1 : 0.26, -0.17);
        this.weapon.rotation.set(0.06, 0, long ? 0.3 : Math.PI - 0.62);
      }
    }
  }

  animate(dt: number, a: AnimIn) {
    const r = this.rig;
    this.t += dt;
    const t = this.t;
    r.clear();
    const act = a.act;
    let rate = 13;
    const amp = clamp(a.speed / 6.5);
    const run = clamp((a.speed - 7.5) / 3);
    this.ph += dt * (a.speed > 0.3 ? 3.2 + a.speed * 1.02 : 0);
    const s = Math.sin(this.ph);
    const c = Math.cos(this.ph);
    this.sway = damp(this.sway, a.speed, 4, dt);
    this.weapon.visible = a.mode !== 'fly' || this.kind !== 'sword';
    this.mount.visible = a.mode === 'fly' && this.kind === 'sword';
    if (a.mode === 'ground') {
      const br = Math.sin(t * 1.7);
      r.set('thighL', -s * 0.82 * amp - 0.12 * amp, 0, 0.03);
      r.set('thighR', s * 0.82 * amp - 0.12 * amp, 0, -0.03);
      r.set('shinL', amp * (0.28 + 1.15 * Math.max(0, c)), 0, 0);
      r.set('shinR', amp * (0.28 + 1.15 * Math.max(0, -c)), 0, 0);
      r.set('footL', amp * 0.25 * -c, 0, 0);
      r.set('footR', amp * 0.25 * c, 0, 0);
      r.set('hips', 0, s * 0.12 * amp, 0);
      r.set('spine', 0.05 + amp * 0.12 + run * 0.2, -s * 0.14 * amp, 0);
      r.set('chest', br * 0.018 * (1 - amp) + run * 0.08, -s * 0.12 * amp, 0);
      r.set('head', -amp * 0.12 - run * 0.24, s * 0.1 * amp, 0);
      // Sprinting trails the arms behind, the way every wuxia runner does.
      r.set('uArmL', lerp(s * 0.72 * amp, 1.0, run), 0, 0.14 + 0.05 * br * (1 - amp) + run * 0.12);
      r.set('uArmR', lerp(-s * 0.72 * amp, 1.0, run), 0, -0.14 - 0.05 * br * (1 - amp) - run * 0.12);
      r.set('fArmL', -0.22 - amp * 0.75 * (1 - run), 0, 0);
      r.set('fArmR', -0.22 - amp * 0.75 * (1 - run), 0, 0);
      r.liftT = -0.035 * amp + Math.abs(c) * 0.055 * amp;
    } else if (a.mode === 'air') {
      const up = clamp((a.vy ?? 0) / 8, -1, 1);
      r.set('thighL', -0.95 * (0.5 + up * 0.5) - 0.2, 0, 0);
      r.set('shinL', 1.3 * (0.5 + up * 0.5) + 0.2, 0, 0);
      r.set('thighR', 0.25, 0, 0);
      r.set('shinR', 0.55, 0, 0);
      r.set('uArmL', 0.35, 0, 0.75 - up * 0.3);
      r.set('uArmR', 0.35, 0, -0.75 + up * 0.3);
      r.set('fArmL', -0.35);
      r.set('fArmR', -0.35);
      r.set('spine', 0.1 + up * 0.1);
    } else if (a.mode === 'glide') {
      r.set('hips', 0.42);
      r.set('spine', 0.1);
      r.set('head', -0.42);
      r.set('uArmL', 0.25, 0, 1.35 + Math.sin(t * 2.2) * 0.07);
      r.set('uArmR', 0.25, 0, -1.35 - Math.sin(t * 2.2) * 0.07);
      r.set('fArmL', -0.1, 0, 0.15);
      r.set('fArmR', -0.1, 0, -0.15);
      r.set('thighL', 0.12);
      r.set('shinL', 0.25);
      r.set('thighR', -0.35);
      r.set('shinR', 0.7);
    } else if (a.mode === 'fly') {
      const k = clamp(a.speed / 30);
      r.set('hips', 0.06 + k * 0.14, -0.62, 0);
      r.set('spine', 0.05, 0.28, 0);
      r.set('chest', 0, 0.24, 0);
      r.set('head', -k * 0.18, 0.16, 0);
      r.set('thighL', -0.36, 0, 0.14);
      r.set('shinL', 0.42);
      r.set('footL', -0.08);
      r.set('thighR', 0.24, 0, -0.1);
      r.set('shinR', 0.24);
      r.set('footR', -0.42);
      r.set('uArmL', 0.62 + k * 0.2, 0, 0.32 + Math.sin(t * 3) * 0.03);
      r.set('fArmL', -0.2);
      r.set('uArmR', -0.95, 0.35, -0.1);
      r.set('fArmR', -1.55, 0, 0);
      r.liftT = -0.06 + Math.sin(t * 1.8) * 0.03;
    } else if (a.mode === 'sit') {
      rate = 7;
      const br = Math.sin(t * 1.1) * 0.02;
      r.set('hips', 0.02);
      r.set('thighL', -1.5, 0.82, 0);
      r.set('thighR', -1.5, -0.82, 0);
      r.set('shinL', 2.15, 0, -0.5);
      r.set('shinR', 2.15, 0, 0.5);
      r.set('spine', -0.03 + br);
      r.set('chest', br);
      r.set('uArmL', -0.42, 0, 0.32);
      r.set('uArmR', -0.42, 0, -0.32);
      r.set('fArmL', -0.95, 0, -0.1);
      r.set('fArmR', -0.95, 0, 0.1);
      r.set('head', 0.1 + br);
      r.liftT = -0.78 + br * 2;
    } else {
      rate = 6;
      r.set('hips', -1.45, 0, 0.1);
      r.set('uArmL', 0.2, 0, 0.9);
      r.set('uArmR', -0.3, 0, -0.7);
      r.set('thighR', -0.4);
      r.set('shinR', 0.7);
      r.liftT = -0.8;
    }
    if (act) {
      rate = 26;
      const e = act.t;
      if (act.name === 'slash1' || act.name === 'slash2') {
        const k = smooth(0.12, 0.5, e);
        const d = act.name === 'slash1' ? 1 : -1;
        r.set('uArmR', -1.45, lerp(-1.5, 1.05, k) * d + (d < 0 ? -0.2 : 0), 0);
        r.set('fArmR', -0.15);
        r.set('handR', 1.35);
        r.set('spine', 0.14, lerp(-0.4, 0.42, k) * d);
        r.set('chest', 0.05, lerp(-0.5, 0.5, k) * d);
        r.set('head', -0.08, lerp(0.7, -0.7, k) * d * 0.8);
        r.set('uArmL', 0.4, 0, 0.75);
        r.set('fArmL', -0.5);
        r.set('thighL', -0.65);
        r.set('shinL', 0.6);
        r.set('thighR', 0.5);
        r.set('shinR', 0.25);
        r.liftT = -0.1;
      } else if (act.name === 'slash3') {
        const k = smooth(0.25, 0.55, e);
        r.set('uArmR', lerp(-3.0, -0.55, k), 0.1, 0);
        r.set('uArmL', lerp(-2.7, -0.5, k), -0.1, 0.2);
        r.set('handR', lerp(0.4, 1.35, k));
        r.set('fArmR', -0.2);
        r.set('fArmL', -0.5);
        r.set('spine', lerp(-0.3, 0.55, k));
        r.set('chest', lerp(-0.2, 0.25, k));
        r.set('thighL', lerp(-0.9, -0.85, k));
        r.set('shinL', lerp(1.3, 0.8, k));
        r.set('thighR', 0.55);
        r.set('shinR', 0.4);
        r.liftT = lerp(0.35, -0.2, k);
      } else if (act.name === 'cast') {
        r.set('uArmR', -1.55, 0.12, 0);
        r.set('fArmR', -0.08);
        r.set('handR', 0.2);
        r.set('uArmL', -1.0, 0.7, 0.2);
        r.set('fArmL', -1.6);
        r.set('spine', 0.08, 0.25);
      } else if (act.name === 'raise') {
        const k = smooth(0.1, 0.4, e);
        r.set('uArmR', -2.9 * k, 0, -0.25);
        r.set('uArmL', -2.9 * k, 0, 0.25);
        r.set('fArmR', -0.15);
        r.set('fArmL', -0.15);
        r.set('spine', -0.18 * k);
        r.set('head', -0.3 * k);
      } else if (act.name === 'dodge') {
        r.set('hips', 0.55);
        r.set('spine', 0.35);
        r.set('uArmL', 1.1, 0, 0.35);
        r.set('uArmR', 1.1, 0, -0.35);
        r.set('thighL', -1.2);
        r.set('shinL', 1.2);
        r.set('thighR', 0.5);
        r.set('shinR', 0.5);
        r.set('head', -0.5);
        r.liftT = -0.12;
      } else {
        r.set('spine', -0.3, 0.2);
        r.set('head', -0.25);
        r.set('uArmL', -0.4, 0, 0.7);
        r.set('uArmR', -0.4, 0, -0.7);
      }
    }
    // Cloth follows the legs and the wind of movement.
    const fw = Math.min(r.get('thighL'), r.get('thighR'));
    const bw = Math.max(r.get('thighL'), r.get('thighR'));
    const wind = clamp(this.sway / 12);
    const flut = Math.sin(t * 9 + 1) * 0.05 * wind + Math.sin(t * 1.4) * 0.015;
    if (a.mode === 'sit') {
      r.set('skirtF', -1.42);
      r.set('skirtB', 0.95);
    } else if (a.mode === 'fly') {
      r.set('skirtF', -0.2 + flut);
      r.set('skirtB', 0.35 + wind * 0.5 + flut * 1.5);
    } else {
      r.set('skirtF', Math.min(0, fw * 0.72) + flut + (a.mode === 'air' ? 0.1 : 0));
      r.set('skirtB', Math.max(0.03, bw * 0.75 + wind * 0.32) + flut * 1.4);
    }
    const lean = r.get('hips') + r.get('spine') + r.get('chest') + r.get('head');
    r.set('hair1', 0.06 + wind * 0.75 - lean * 0.75 + flut, Math.sin(t * 1.3) * 0.04, Math.sin(t * 2.1) * 0.04);
    r.set('hair2', wind * 0.35 + flut * 2.4, 0, Math.sin(t * 2.1 - 0.8) * 0.06);
    r.apply(dt, rate);
    r.fx.uFlash.value = Math.max(0, r.fx.uFlash.value - dt * 5);
  }
}
