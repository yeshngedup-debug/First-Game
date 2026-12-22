import * as THREE from 'three';
import { hash2, Rng, TAU } from '../core/math';
import type { Heightfield } from './heightfield';
import { HALF, LAKE, PADS, RIFT, SECT, SHRINES, SIZE, VILLAGE } from './layout';
import { blob, boulder, Builder, GLSL_LAMP, GLSL_PAVE, GLSL_TERRAIN, inject, leafMat, patch, propMat, treeMat, U } from './materials';
import type { Model } from './models';

/** Trees sculpted in Blender, with how each takes the light and the wind: see `treeMat`. A missing one is drawn by the game's own code instead. */
export type TreeKind = 'pine' | 'bamboo' | 'maple' | 'blossom' | 'snowpine';
export const TREES: Record<TreeKind, { shade: string; limber?: number; bare?: number }> = {
  blossom: { shade: '#d99ab4' },
  pine: { shade: '#7c9a92' },
  maple: { shade: '#b8747c' },
  bamboo: { shade: '#83a27c', limber: 0.15 },
  snowpine: { shade: '#8fa9bd', bare: 0.9 },
};
export type TreeModels = Partial<Record<TreeKind, Model | null>>;

type Kind = 'pine' | 'bamboo' | 'maple' | 'blossom' | 'snowpine' | 'dead' | 'rock';
const KINDS: Kind[] = ['pine', 'bamboo', 'maple', 'blossom', 'snowpine', 'dead', 'rock'];
const SOLID: Record<Kind, number> = { pine: 0.5, bamboo: 0.7, maple: 0.5, blossom: 0.5, snowpine: 0.55, dead: 0.4, rock: 1.1 };

function limb(b: Builder, pts: [number, number, number][], r0: number, r1: number, c: string, seg: number, sway = 0, kind = -1) {
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = new THREE.Vector3(...pts[i]);
    const d = new THREE.Vector3(...pts[i + 1]).sub(a);
    const len = d.length();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize()));
    const t0 = i / (pts.length - 1);
    const t1 = (i + 1) / (pts.length - 1);
    const mid = a.addScaledVector(d, 0.5);
    b.cyl(r0 + (r1 - r0) * t1, r0 + (r1 - r0) * t0, len * 1.06, seg, { c, kind: kind >= 0 ? kind : seg > 3 && r0 > 0.11 ? (c === '#2c2426' || c === '#4a3e3a' ? 14.5 : 14) : 0, p: [mid.x, mid.y, mid.z], r: [e.x, e.y, e.z], sway: (_x, y) => Math.max(0, y - 1) * sway }, true);
  }
}

/** Roots gripping the ground around a trunk. */
function roots(b: Builder, r: number, c: string, n = 5) {
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n + 0.4;
    const L = r * (2 + (i % 3) * 0.6);
    limb(b, [[Math.cos(a) * r * 0.45, 0.42, Math.sin(a) * r * 0.45], [Math.cos(a) * r * 1.3, 0.1, Math.sin(a) * r * 1.3], [Math.cos(a + 0.25) * (r + L), -0.75, Math.sin(a + 0.25) * (r + L)]], r * 0.5, r * 0.16, c, 4);
  }
}

function puff(n: number, seed: number, size: number, s: [number, number, number]) {
  const rng = new Rng(seed * 97 + n);
  const pos: number[] = [];
  const nor: number[] = [];
  // Corner coordinates, offset by 10 so the shader knows a spray of leaves from the core.
  const uv: number[] = [];
  const m = (s[0] + s[1] + s[2]) / 3;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const a = i * 2.39996 + seed;
    const r = Math.sqrt(1 - y * y);
    const d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const c = d.clone().multiply(new THREE.Vector3(...s)).multiplyScalar(rng.range(0.86, 1.1));
    const u = new THREE.Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).cross(d).normalize();
    const v = d.clone().cross(u).addScaledVector(d, rng.range(-0.7, 0.7)).normalize();
    const q = size * m * rng.range(0.85, 1.4);
    const p = (e: number, f: number) => {
      uv.push(e + 10, f + (i % 7) * 4);
      pos.push(c.x + (u.x * e + v.x * f) * q, c.y + (u.y * e + v.y * f) * q, c.z + (u.z * e + v.z * f) * q);
    };
    p(-1, -1);
    p(1, -1);
    p(1, 1);
    p(-1, -1);
    p(1, 1);
    p(-1, 1);
    for (let k = 0; k < 6; k++) nor.push(d.x, d.y, d.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function treeGeo(kind: Kind, far: boolean): THREE.BufferGeometry {
  const b = new Builder();
  const det = far ? 0 : 1;
  const seg = far ? 3 : 8;
  // A dark core wrapped in loose leaf cards; the cards borrow the core's round normals so light stays soft.
  const leaf = (x: number, y: number, z: number, s: [number, number, number], c: string, c2: string, seed: number, sway = 0.08) => {
    b.add(blob(det, far ? 0.2 : 0.42, seed), { c, c2, kind: 4, p: [x, y, z], s: far ? [s[0] * 0.86, s[1] * 0.86, s[2] * 0.86] : [s[0] * 0.8, s[1] * 0.76, s[2] * 0.8], sway, r: [0, seed, 0] });
    b.add(puff(far ? 12 : 92, seed, far ? 0.5 : 0.23, s), { c, c2, kind: 4, p: [x, y, z], sway });
  };
  if (kind === 'pine') {
    // Leaning ink-painting pine with flat cloud pads.
    limb(b, far ? [[0, -0.5, 0], [0.8, 7, 0.1]] : [[0, -0.5, 0], [0.25, 2, 0.1], [-0.1, 4, 0.2], [0.7, 6, 0], [1, 7.6, -0.1]], 0.34, 0.1, '#5c4636', seg, 0.012);
    if (!far) {
      roots(b, 0.34, '#5c4636');
      limb(b, [[0, 4, 0.2], [-0.7, 4.3, 0.35], [-1.7, 4.95, 0.3]], 0.14, 0.05, '#5c4636', 5);
      limb(b, [[0.5, 5.4, 0], [1.3, 5.5, -0.4], [2.2, 6, -0.6]], 0.13, 0.05, '#5c4636', 5);
      limb(b, [[0.1, 4.8, 0.1], [0.2, 5.4, 0.6], [0.3, 6.4, 1.1]], 0.09, 0.04, '#5c4636', 4);
      limb(b, [[0, 4.6, 0.1], [0.1, 5, -0.6], [0.1, 5.5, -1.2]], 0.09, 0.04, '#5c4636', 4);
      // A dead stub and a knot where a bough was lost.
      limb(b, [[0.2, 2.4, 0.1], [0.75, 2.7, 0.35]], 0.08, 0.03, '#4c3a2e', 4);
      b.add(new THREE.TorusGeometry(0.13, 0.05, 5, 9), { c: '#4c3a2e', p: [-0.2, 2.9, 0.33], r: [0.1, -0.4, 0] });
    }
    leaf(-1.7, 5, 0.3, [1.6, 0.55, 1.35], '#2f5a40', '#6f9a56', 1);
    leaf(2.2, 6.1, -0.6, [1.7, 0.55, 1.3], '#2c553e', '#6f9a56', 2);
    leaf(0.8, 7.6, 0, [1.9, 0.75, 1.6], '#33604a', '#83aa5e', 3);
    if (!far) {
      leaf(0.3, 6.5, 1.1, [1.3, 0.42, 1.0], '#2f5a40', '#6f9a56', 4);
      leaf(0.1, 5.6, -1.2, [1.2, 0.42, 1.0], '#2c553e', '#648f50', 5);
    }
  } else if (kind === 'bamboo') {
    const n = far ? 3 : 6;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4;
      const r = 0.25 + i * 0.16;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const ht = 7.5 + ((i * 37) % 5) * 0.8;
      const lean = 0.5 + (i % 3) * 0.25;
      const tx = x + Math.cos(a) * lean;
      const tz = z + Math.sin(a) * lean;
      limb(b, far ? [[x, -0.4, z], [tx, ht, tz]] : [[x, -0.4, z], [x * 1.1, ht * 0.5, z * 1.1], [tx, ht, tz]], 0.1, 0.045, i % 2 ? '#7da25a' : '#94b266', far ? 3 : 6, 0.03, far ? 0 : 15);
      const L = far ? 2 : 5;
      for (let k = 0; k < L; k++) {
        const f = far ? 0.65 + k * 0.32 : 0.46 + k * 0.135;
        const la = a + k * 2.1;
        const lx = x + (tx - x) * f + Math.cos(la) * 0.55;
        const lz = z + (tz - z) * f + Math.sin(la) * 0.55;
        if (far) b.add(puff(8, i * 5 + k, 0.72, [1.1, 0.8, 1.1]), { c: '#55843f', c2: '#a2c468', kind: 4, p: [lx, ht * f, lz], sway: 0.18 * f });
        else
          for (let q = 0; q < 6; q++) {
            // Narrow drooping blades fanning from each node.
            const qa = la + (q - 2.5) * 0.62;
            b.add(new THREE.ConeGeometry(0.13, 1.25, 3), { c: q % 2 ? '#5a8a44' : '#6f9c4c', c2: '#b4d078', p: [lx + Math.cos(qa) * 0.5, ht * f + 0.05 - (q % 3) * 0.13, lz + Math.sin(qa) * 0.5], r: [0, -qa, -1.95 - (q % 3) * 0.16], s: [1, 1, 0.3], sway: 0.18 * f });
          }
      }
    }
  } else if (kind === 'maple' || kind === 'blossom') {
    const [c, c2, t] = kind === 'maple' ? ['#b8341f', '#ff9d3c', '#4c3a30'] : ['#ee86a8', '#fff1f2', '#54403a'];
    limb(b, far ? [[0, -0.5, 0], [0.2, 4, 0]] : [[0, -0.5, 0], [0.15, 1.6, 0], [-0.1, 3, 0.2], [0.3, 4.6, 0.1]], 0.32, 0.12, t, seg, 0.012);
    if (!far) {
      roots(b, 0.32, t);
      limb(b, [[0, 2.7, 0.15], [-0.7, 3.2, 0.5], [-1.6, 4.3, 0.65]], 0.16, 0.06, t, 6);
      limb(b, [[0, 3, 0.1], [0.8, 3.4, -0.2], [1.6, 4.5, -0.6]], 0.16, 0.06, t, 6);
      limb(b, [[-0.05, 3.1, 0.2], [0.3, 3.7, 0.8], [0.6, 4.5, 1.4]], 0.11, 0.04, t, 5);
      limb(b, [[0, 3.2, 0.1], [-0.3, 3.9, -0.7], [-0.6, 4.8, -1.4]], 0.11, 0.04, t, 5);
      for (const [x, y, z, x2, y2, z2] of [[-0.9, 3.5, 0.5, -1.5, 3.7, 1.1], [1, 3.7, -0.3, 1.8, 3.8, 0.1], [0.3, 3.8, 0.8, -0.2, 4.2, 1.4]]) limb(b, [[x, y, z], [x2, y2, z2]], 0.05, 0.02, t, 4);
      b.add(new THREE.TorusGeometry(0.12, 0.045, 5, 9), { c: t, p: [0.1, 1.9, 0.27], r: [0.1, 0.1, 0] });
    }
    leaf(-1.6, 4.6, 0.7, [1.6, 1.15, 1.5], c, c2, 1, 0.1);
    leaf(1.7, 4.8, -0.6, [1.7, 1.2, 1.5], c, c2, 2, 0.1);
    leaf(0.2, 6, 0, [2.0, 1.35, 1.9], c, c2, 3, 0.12);
    if (!far) {
      leaf(0.6, 4.7, 1.4, [1.3, 0.9, 1.2], c, c2, 4, 0.1);
      leaf(-0.6, 5, -1.4, [1.4, 1.0, 1.2], c, c2, 5, 0.1);
    }
  } else if (kind === 'snowpine') {
    limb(b, [[0, -0.5, 0], [0, 3, 0]], 0.3, 0.2, '#4a3e3a', seg);
    if (!far) roots(b, 0.3, '#4a3e3a', 4);
    const L = far ? 2 : 6;
    for (let i = 0; i < L; i++) {
      const f = i / (L - 1);
      const R = 2.4 - f * 1.5;
      const cone = new THREE.ConeGeometry(R, far ? 4.2 : 2.2, far ? 6 : 20, far ? 1 : 3);
      const q = cone.attributes.position;
      if (!far)
        for (let v = 0; v < q.count; v++) {
          // Boughs: the skirt splits into drooping points.
          const x = q.getX(v);
          const z = q.getZ(v);
          const out = Math.hypot(x, z) / R;
          const k = v % 21 % 2 ? 0.76 : 1.12;
          q.setXYZ(v, x * (1 + (k - 1) * out), q.getY(v) - out * out * (k > 1 ? 0.42 : -0.12), z * (1 + (k - 1) * out));
        }
      if (!far) cone.computeVertexNormals();
      b.add(cone, { c: '#33605a', c2: '#eef6fa', kind: 4, p: [0, 2.6 + f * 4.6, 0], r: [0, i, 0], sway: 0.05 + f * 0.05 });
    }
  } else if (kind === 'dead') {
    limb(b, [[0, -0.5, 0], [0.3, 2, 0.1], [-0.2, 3.8, 0]], 0.28, 0.07, '#2c2426', seg);
    limb(b, [[0.2, 2, 0.1], [1.4, 3.6, 0.4]], 0.12, 0.03, '#2c2426', 4);
    limb(b, [[0, 2.7, 0], [-1.3, 4.1, -0.5]], 0.1, 0.03, '#2c2426', 4);
    if (!far) {
      roots(b, 0.3, '#2c2426', 6);
      for (const [x, y, z, x2, y2, z2, r] of [[1, 3.1, 0.3, 1.9, 3.5, -0.2, 0.06], [1.4, 3.6, 0.4, 1.3, 4.5, 0.9, 0.05], [-0.8, 3.5, -0.3, -1.9, 3.7, 0.1, 0.05], [-1.3, 4.1, -0.5, -1.5, 5, -0.9, 0.04], [-0.2, 3.7, 0, 0.3, 4.9, 0.3, 0.07], [0.2, 1.6, 0.1, -0.7, 2.1, 0.7, 0.07]]) limb(b, [[x, y, z], [(x + x2) / 2, (y + y2) / 2 + 0.12, (z + z2) / 2], [x2, y2, z2]], r, 0.012, '#2c2426', 4);
      // Embers still breathing in a split up the trunk.
      for (let i = 0; i < 5; i++) b.box(0.05, 0.3, 0.05, { c: '#ff5a20', c2: '#ffb04a', kind: 5, p: [0.12 + i * 0.045, 0.7 + i * 0.28, 0.29 - i * 0.012], r: [0, 0, (i % 2 ? 0.4 : -0.3) - 0.1] });
    } else b.ball(0.13, 0, { c: '#ff7a30', kind: 5, p: [0.25, 1.7, 0.24] });
  } else {
    b.add(boulder(far ? 1 : 3, 3), { c: '#7c7c76', c2: '#b4b3a8', kind: 6, p: [0, 0.35, 0], s: [1.45, 1.08, 1.22] });
    if (!far) b.add(boulder(2, 8), { c: '#77776f', c2: '#acac9e', kind: 6, p: [1.15, 0.12, 0.55], s: [0.68, 0.56, 0.78], r: [0.2, 1, 0] });
    if (!far) {
      b.add(boulder(2, 12), { c: '#77776f', c2: '#acac9e', kind: 6, p: [-1.05, 0.1, -0.7], s: [0.5, 0.42, 0.55], r: [0, 2, 0.2] });
      for (let i = 0; i < 9; i++) b.add(boulder(1, i + 20), { c: '#77776f', c2: '#acac9e', kind: 6, p: [Math.cos(i * 2.4) * (1.5 + (i % 3) * 0.22), 0.06, Math.sin(i * 2.4) * (1.35 + (i % 4) * 0.18)], s: 0.11 + (i % 3) * 0.06, r: [i, i, 0] });
    }
  }
  return b.build();
}

/** Undergrowth, drawn only around the camera. */
const SCRUB = ['fern', 'bush', 'stones', 'shroom', 'reed', 'log', 'bloom'] as const;
type Scrub = (typeof SCRUB)[number];
function scrubGeo(kind: Scrub) {
  const b = new Builder();
  if (kind === 'fern') {
    for (let i = 0; i < 9; i++) {
      // Each frond arches over, with leaflets shortening toward the tip.
      const a = i * 2.4;
      const L = 0.65 + (i % 3) * 0.14;
      const c = Math.cos(a);
      const n = Math.sin(a);
      for (let k = 1; k < 11; k++) {
        const t = k / 11;
        const r = L * t;
        const y = 0.12 + Math.sin(t * 2.3) * 0.42;
        for (const q of [-1, 1]) b.add(new THREE.ConeGeometry(0.022, 0.2 * (1.1 - t), 3).translate(0, 0.1 * (1.1 - t), 0), { c: '#3f7a3a', c2: '#9fcf62', p: [c * r, y, n * r], r: [0, -a, q * -1.35], s: [1, 1, 1], sway: 0.05 * t });
      }
    }
  } else if (kind === 'bush') {
    for (const [x, y, z, s] of [[0, 0.42, 0, 0.55], [0.5, 0.3, 0.2, 0.4], [-0.42, 0.32, -0.22, 0.42], [0.05, 0.28, 0.46, 0.36]]) {
      b.add(blob(1, 0.42, x * 9 + 2), { c: '#1c3d24', c2: '#3f6a34', kind: 4, p: [x, y, z], s: [s * 0.68, s * 0.55, s * 0.68], sway: 0.03 });
      b.add(puff(48, x * 7 + 3, 0.27, [s * 0.92, s * 0.74, s * 0.92]), { c: '#33683c', c2: '#94bd5e', kind: 4, p: [x, y, z], sway: 0.04 });
    }
    for (let i = 0; i < 9; i++) b.ball(0.04, 0, { c: '#b8323c', c2: '#ff8a7a', p: [Math.cos(i * 2.4) * (0.3 + (i % 3) * 0.16), 0.5 + ((i * 7) % 5) * 0.06, Math.sin(i * 2.4) * (0.3 + (i % 3) * 0.16)], sway: 0.04 });
  } else if (kind === 'stones') {
    for (let i = 0; i < 8; i++) {
      const s = i < 2 ? 0.34 - i * 0.08 : 0.08 + ((i * 5) % 4) * 0.035;
      b.add(boulder(i < 2 ? 2 : 1, i + 4), { c: '#7c7c76', c2: '#b4b3a8', kind: 6, p: [Math.cos(i * 2.4) * i * 0.13, s * 0.35, Math.sin(i * 2.4) * i * 0.13], s: [s, s * 0.75, s], r: [0, i, 0] });
    }
  } else if (kind === 'shroom') {
    for (let i = 0; i < 6; i++) {
      const h = 0.14 + ((i * 5) % 4) * 0.07;
      const x = Math.cos(i * 2.4) * 0.1 * i * 0.6;
      const z = Math.sin(i * 2.4) * 0.1 * i * 0.6;
      const r = 0.07 + h * 0.28;
      b.cyl(0.022, 0.034, h, 6, { c: '#d8cbae', c2: '#f4ecd8', p: [x, h / 2, z] }).add(new THREE.SphereGeometry(r, 10, 5, 0, TAU, 0, Math.PI / 2), { c: '#a83a2c', c2: '#e0684a', p: [x, h, z], s: [1, 0.75, 1] }).add(new THREE.CircleGeometry(r, 10), { c: '#e6d8bc', p: [x, h + 0.002, z], r: [Math.PI / 2, 0, 0] });
      for (let k = 0; k < 4; k++) b.ball(0.014, 0, { c: '#fff4e0', p: [x + Math.cos(k * 1.6 + i) * r * 0.55, h + r * 0.6, z + Math.sin(k * 1.6 + i) * r * 0.55] });
    }
  } else if (kind === 'reed') {
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      const r = 0.06 + i * 0.045;
      const h = 1.1 + ((i * 7) % 5) * 0.2;
      b.add(new THREE.ConeGeometry(0.035, h, 3).translate(0, h / 2, 0), { c: '#5a7a3c', c2: '#b8c46a', p: [Math.cos(a) * r, -0.1, Math.sin(a) * r], r: [Math.sin(a) * 0.16, a, -Math.cos(a) * 0.16], s: [1, 1, 0.4], sway: (_x, y) => Math.max(0, y) * 0.07 });
      if (i % 4 === 0) b.cyl(0.009, 0.012, h * 1.1, 4, { c: '#7a8a4a', p: [Math.cos(a) * r, h * 0.5, Math.sin(a) * r], sway: 0.06 }).cyl(0.035, 0.035, 0.24, 7, { c: '#6a3f26', c2: '#8a5a36', p: [Math.cos(a) * r, h * 1.08, Math.sin(a) * r], sway: 0.1 });
    }
  } else if (kind === 'log') {
    limb(b, [[-1.3, 0.2, 0], [0, 0.23, 0.06], [1.35, 0.19, -0.05]], 0.26, 0.21, '#5f4a3a', 10);
    for (const q of [-1, 1]) b.add(new THREE.CircleGeometry(q < 0 ? 0.26 : 0.21, 10), { c: '#c9a878', p: [q * 1.36, q < 0 ? 0.2 : 0.19, q < 0 ? 0 : -0.05], r: [0, (q * Math.PI) / 2, 0] }).add(new THREE.RingGeometry(0.08, 0.11, 10), { c: '#8f6c48', p: [q * 1.365, q < 0 ? 0.2 : 0.19, q < 0 ? 0 : -0.05], r: [0, (q * Math.PI) / 2, 0] });
    limb(b, [[0.5, 0.3, 0.05], [0.75, 0.68, 0.22]], 0.08, 0.04, '#5f4a3a', 5);
    for (let i = 0; i < 5; i++) b.add(blob(1, 0.5, i), { c: '#4f7a34', c2: '#9fc45c', kind: 4, p: [-1 + i * 0.44, 0.4, (i % 2) * 0.1 - 0.04], s: [0.26, 0.09, 0.17] });
    for (let i = 0; i < 4; i++) b.add(new THREE.SphereGeometry(0.1, 8, 4, 0, TAU, 0, Math.PI / 2), { c: '#b8753a', c2: '#ecc489', p: [-0.7 + i * 0.3, 0.2 + (i % 2) * 0.1, 0.27], s: [1, 0.35, 0.8] });
  } else {
    // A stand of wild lilies.
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4;
      const x = Math.cos(a) * 0.12 * i;
      const z = Math.sin(a) * 0.12 * i;
      const h = 0.45 + (i % 3) * 0.13;
      b.cyl(0.01, 0.014, h, 4, { c: '#5f8a3e', p: [x, h / 2, z], sway: 0.04 });
      for (let k = 0; k < 3; k++) b.add(new THREE.ConeGeometry(0.03, 0.34, 3).translate(0, 0.17, 0), { c: '#4a7a36', c2: '#9fcf62', p: [x, 0, z], r: [Math.sin(k * 2.1 + i) * 0.6, k, -Math.cos(k * 2.1 + i) * 0.6], sway: 0.02 });
      for (let k = 0; k < 6; k++) b.add(new THREE.ConeGeometry(0.035, 0.17, 4).translate(0, 0.085, 0), { c: ['#e0567a', '#e8b23a', '#8a7ae0'][i % 3], c2: '#fff2ea', p: [x, h, z], r: [Math.sin(k * 1.05) * 1, 0, -Math.cos(k * 1.05) * 1], s: [1, 1, 0.5], sway: 0.05 });
      b.ball(0.025, 0, { c: '#ffd86a', p: [x, h + 0.03, z], sway: 0.05 });
    }
  }
  return b.build();
}

export interface Tree {
  i: number;
  x: number;
  y: number;
  z: number;
  s: number;
  kind: number;
  r: number;
}
const TC = 64;
const TN = SIZE / TC;

export class Flora {
  group = new THREE.Group();
  trees: Tree[] = [];
  private cells: Tree[][] = Array.from({ length: TN * TN }, () => []);
  private mats: Float32Array;
  private near: THREE.InstancedMesh[] = [];
  private far: THREE.InstancedMesh[] = [];
  private scrubs: { x: number; z: number; k: number; i: number }[][] = Array.from({ length: TN * TN }, () => []);
  private scrubMats!: Float32Array;
  private under: THREE.InstancedMesh[] = [];
  private lx = 1e9;
  private lz = 0;
  private lyaw = 9;
  nearR = 80;
  farR = 720;
  grass: THREE.Mesh;

  constructor(hf: Heightfield, models: TreeModels = {}) {
    const rng = new Rng(977);
    const step = 9;
    for (let gz = -HALF + 40; gz < HALF - 40; gz += step)
      for (let gx = -HALF + 40; gx < HALF - 40; gx += step) {
        const x = gx + rng.range(-4.2, 4.2);
        const z = gz + rng.range(-4.2, 4.2);
        const p = rng.next();
        const s = rng.range(0.9, 1.55);
        const y = hf.at(x, z);
        if (y < 20) continue;
        const { ny } = hf.slopeAt(x, z);
        const biome = hf.biomeAt(x, z);
        if (hf.roadAt(x, z) < 6.5 || Math.hypot(x - RIFT.x, z - RIFT.z) < 48) continue;
        const vd = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
        const sd = Math.hypot(x - SECT.x, z - SECT.z);
        if (vd < VILLAGE.r + 2 || sd < SECT.r + 3) continue;
        if (SHRINES.some((q) => Math.hypot(q.x - x, q.z - z) < 9)) continue;
        if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 90 && y < LAKE.level + 1) continue;
        // Trees gather in groves rather than spreading evenly.
        const grove = hash2(Math.floor(x / 42), Math.floor(z / 42));
        let kind: Kind | null = null;
        if (ny < 0.72) kind = p < 0.12 && ny > 0.5 && biome !== 'ember' ? (biome === 'frost' ? 'snowpine' : 'pine') : null;
        else if (y > 165) kind = p < 0.1 ? 'snowpine' : p > 0.985 ? 'rock' : null;
        else if (biome === 'bamboo') kind = p < 0.62 * (0.4 + grove) ? 'bamboo' : p > 0.98 ? 'rock' : null;
        else if (biome === 'maple') kind = p < 0.42 * (0.3 + grove) ? 'maple' : p > 0.98 ? 'rock' : null;
        else if (biome === 'karst') kind = p < 0.24 * (0.3 + grove) ? 'pine' : p > 0.97 ? 'rock' : null;
        else if (biome === 'frost') kind = p < 0.24 * (0.3 + grove) ? 'snowpine' : p > 0.975 ? 'rock' : null;
        else if (biome === 'ember') kind = p < 0.07 ? 'dead' : p > 0.95 ? 'rock' : null;
        else if (Math.min(vd - VILLAGE.r, sd - SECT.r) < 45) kind = p < 0.24 ? 'blossom' : p < 0.32 ? 'pine' : null;
        else kind = p < 0.42 * grove * grove ? (grove > 0.86 ? 'blossom' : 'pine') : p > 0.988 ? 'rock' : null;
        if (!kind) continue;
        const t: Tree = { x, y: y - 0.1, z, s: kind === 'rock' ? s * rng.range(0.6, 1.7) : s, kind: KINDS.indexOf(kind), r: SOLID[kind] * s, i: this.trees.length };
        this.trees.push(t);
        this.cells[Math.floor((z + HALF) / TC) * TN + Math.floor((x + HALF) / TC)].push(t);
      }
    this.mats = new Float32Array(this.trees.length * 16);
    const o = new THREE.Object3D();
    this.trees.forEach((t, i) => {
      o.position.set(t.x, t.y, t.z);
      o.rotation.set(0, hash2(i, 5) * TAU, 0);
      o.scale.setScalar(t.s);
      o.updateMatrix();
      o.matrix.toArray(this.mats, i * 16);
    });
    KINDS.forEach((k, i) => {
      const total = this.trees.reduce((n, t) => n + (t.kind === i ? 1 : 0), 0);
      const model = k in TREES ? models[k as TreeKind] : null;
      const skin = model?.far ? treeMat(model.mat.map, TREES[k as TreeKind]) : k === 'rock' ? propMat : leafMat;
      const mk = (far: boolean, cap: number) => {
        const m = new THREE.InstancedMesh((model?.far && (far ? model.far : model.geo)) || treeGeo(k, far), skin, Math.max(1, cap));
        m.frustumCulled = false;
        m.castShadow = !far;
        m.receiveShadow = !far;
        m.count = 0;
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(m);
        return m;
      };
      this.near.push(mk(false, Math.min(total, 420)));
      this.far.push(mk(true, total));
    });
    this.plantScrub(hf);
    this.grass = this.makeGrass(9000);
    this.group.add(this.grass);
  }

  /** Ferns, shrubs, fallen logs, stones and reeds. Own random stream, so trees and treasure stay where they were. */
  private plantScrub(hf: Heightfield) {
    const rng = new Rng(4099);
    const all: number[] = [];
    const o = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const n = new THREE.Vector3();
    const q = new THREE.Quaternion();
    let count = 0;
    for (let gz = -HALF + 60; gz < HALF - 60; gz += 6)
      for (let gx = -HALF + 60; gx < HALF - 60; gx += 6) {
        const x = gx + rng.range(-2.9, 2.9);
        const z = gz + rng.range(-2.9, 2.9);
        const p = rng.next();
        const s = rng.range(0.75, 1.35);
        const spin = rng.range(0, TAU);
        const patch = hash2(Math.floor(x / 24) + 7, Math.floor(z / 24));
        if (p > 0.28 + patch * 0.5) continue;
        const y = hf.at(x, z);
        if (y < LAKE.level - 0.5) continue;
        const sl = hf.slopeAt(x, z);
        if (sl.ny < 0.82 || hf.roadAt(x, z) < 4.6) continue;
        if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.r - 6 || Math.hypot(x - SECT.x, z - SECT.z) < SECT.r - 2 || Math.hypot(x - RIFT.x, z - RIFT.z) < 40) continue;
        if (SHRINES.some((a) => Math.hypot(a.x - x, a.z - z) < 5) || PADS.some((a) => Math.hypot(a[0] - x, a[1] - z) < a[2] + 1)) continue;
        const biome = hf.biomeAt(x, z);
        const lake = Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 90;
        const pick = (hash2(Math.round(x * 3), Math.round(z * 3)) + patch) % 1;
        let k: Scrub;
        if (lake && y < LAKE.level + 0.5) k = 'reed';
        else if (biome === 'ember' || y > 165) k = 'stones';
        else if (biome === 'frost') k = 'stones';
        else if (biome === 'bamboo') k = pick < 0.6 ? 'fern' : pick < 0.74 ? 'shroom' : pick < 0.86 ? 'stones' : pick < 0.93 ? 'log' : 'bush';
        else if (biome === 'karst') k = pick < 0.35 ? 'fern' : pick < 0.7 ? 'stones' : pick < 0.94 ? 'bush' : 'log';
        else k = pick < 0.24 ? 'bush' : pick < 0.44 ? 'fern' : pick < 0.68 ? 'bloom' : pick < 0.86 ? 'stones' : pick < 0.94 ? 'shroom' : 'log';
        o.position.set(x, y - 0.04, z);
        o.quaternion.setFromAxisAngle(up, spin);
        if (k === 'log' || k === 'stones') o.quaternion.premultiply(q.setFromUnitVectors(up, n.set(sl.nx, sl.ny, sl.nz)));
        o.scale.setScalar(s * (k === 'fern' ? 1.15 : k === 'bloom' ? 1.3 : 1));
        o.updateMatrix();
        all.push(...o.matrix.elements);
        this.scrubs[Math.floor((z + HALF) / TC) * TN + Math.floor((x + HALF) / TC)].push({ x, z, k: SCRUB.indexOf(k), i: count++ });
      }
    this.scrubMats = new Float32Array(all);
    for (const k of SCRUB) {
      const m = new THREE.InstancedMesh(scrubGeo(k), k === 'stones' ? propMat : leafMat, 260);
      m.frustumCulled = false;
      m.receiveShadow = true;
      m.count = 0;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(m);
      this.under.push(m);
    }
  }

  setGrass(count: number) {
    (this.grass.geometry as THREE.InstancedBufferGeometry).instanceCount = count;
    this.grass.visible = count > 0;
  }

  private makeGrass(max: number) {
    const g = new THREE.InstancedBufferGeometry();
    const pos: number[] = [];
    const nor: number[] = [];
    for (let i = 0; i < 7; i++) {
      const a = i * 2.39;
      const r = 0.04 + i * 0.05;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const w = 0.036;
      const ht = 0.44 + ((i * 5) % 7) * 0.065;
      const lx = Math.cos(a) * 0.22;
      const lz = Math.sin(a) * 0.22;
      pos.push(x - Math.sin(a) * w, 0, z + Math.cos(a) * w, x + Math.sin(a) * w, 0, z - Math.cos(a) * w, x + lx, ht, z + lz);
      for (let k = 0; k < 3; k++) nor.push(0, 1, 0);
    }
    // A four-petalled bloom on every tuft, folded away in most of them. normal.x marks petals, normal.z their tips.
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + 0.4;
      const p = (e: number, r: number, y: number) => pos.push(Math.cos(a + e) * r, y, Math.sin(a + e) * r);
      p(0, 0, 0.66);
      p(0.5, 0.05, 0.69);
      p(-0.5, 0.05, 0.69);
      nor.push(1, 1, 0, 1, 1, 1, 1, 1, 1);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    const off = new Float32Array(max * 4);
    const rng = new Rng(5);
    for (let i = 0; i < max * 4; i++) off[i] = rng.next();
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
    g.instanceCount = max;
    const mat = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'grass', (s) => {
      s.vertexShader = inject(s.vertexShader, 'common', `${GLSL_TERRAIN}\nattribute vec4 aOff; uniform sampler2D uGround,uGData; uniform vec3 uPlayer,uGrassC; uniform float uTime,uNight; varying vec3 vGC,vGL;${GLSL_LAMP}${GLSL_PAVE}`);
      s.vertexShader = inject(
        s.vertexShader,
        'begin_vertex',
        `float GS = 84.0;
        vec2 base = (aOff.xy - 0.5) * GS;
        vec2 w = base + floor((uGrassC.xz - base) / GS + 0.5) * GS;
        vec2 guv = (w + ${HALF.toFixed(1)}) / ${SIZE.toFixed(1)};
        vec4 gi = texture2D(uGData, guv);
        float ed = length(w - uGrassC.xz) / (GS * 0.5);
        float keep = step(aOff.w * 0.85 + 0.12, gi.b) * smoothstep(1.0, 0.72, ed) * step(paved(w) + aOff.z * 0.5, 0.15);
        float sc = keep * (0.65 + 0.75 * aOff.w) * (0.22 + 0.78 * smoothstep(1.6, 6.0, length(w - cameraPosition.xz)));
        float ca = cos(aOff.z * 6.283), sa = sin(aOff.z * 6.283);
        float petal = step(0.5, normal.x);
        sc *= mix(1.0, step(0.93, aOff.w), petal);
        vec3 q = position * vec3(1.35, 1.0, 1.35) * sc;
        q.xz = mat2(ca, -sa, sa, ca) * q.xz;
        float tip = position.y;
        float wv = sin(uTime * 1.7 + w.x * 0.22 + w.y * 0.17) + 0.5 * sin(uTime * 3.1 + w.x * 0.7);
        q.x += wv * 0.13 * tip * sc; q.z += wv * 0.07 * tip * sc;
        vec2 away = w - uPlayer.xz; float pd = length(away);
        q.xz += away / max(pd, 0.1) * smoothstep(1.3, 0.2, pd) * tip * 0.6 * step(abs(uPlayer.y - terrainH(w)), 1.5);
        transformed = vec3(w.x, terrainH(w) - 0.03, w.y) + q;
        vec3 gcol = texture2D(uGround, guv).rgb;
        vec3 fl = aOff.z < 0.33 ? vec3(0.95,0.85,0.9) : aOff.z < 0.66 ? vec3(0.95,0.7,0.2) : vec3(0.5,0.55,0.9);
        vGC = mix(gcol * mix(0.62, 1.7, smoothstep(0.0, 0.8, tip)) * mix(vec3(0.9,1.02,0.9), vec3(1.08,1.04,0.82), aOff.x * aOff.z * 1.6), mix(vec3(1.0,0.8,0.25), fl * 1.25, normal.z), petal);
        vGL = uNight > 0.02 ? vGC * lampLight(transformed, vec3(0.0, 1.0, 0.0)) * uNight : vec3(0.0);`,
      );
      s.fragmentShader = inject(s.fragmentShader, 'common', 'varying vec3 vGC, vGL;');
      s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', 'totalEmissiveRadiance += vGL;');
      s.fragmentShader = inject(s.fragmentShader, 'color_fragment', 'diffuseColor.rgb = vGC;');
      s.fragmentShader = inject(s.fragmentShader, 'normal_fragment_begin', 'normal = normalize((viewMatrix * vec4(0.0,1.0,0.0,0.0)).xyz);');
    });
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    m.receiveShadow = true;
    return m;
  }

  /** Refill the instance buffers around the camera when it has moved or turned enough. */
  update(cam: THREE.Vector3, yaw: number, halfFov: number, focus: THREE.Vector3) {
    U.uGrassC.value.set(focus.x + Math.sin(yaw) * 24, 0, focus.z + Math.cos(yaw) * 24);
    const turn = Math.abs(Math.atan2(Math.sin(yaw - this.lyaw), Math.cos(yaw - this.lyaw)));
    if (Math.hypot(cam.x - this.lx, cam.z - this.lz) < 7 && turn < 0.16) return;
    this.lx = cam.x;
    this.lz = cam.z;
    this.lyaw = yaw;
    const { mats } = this;
    const nc = KINDS.map(() => 0);
    const fc = KINDS.map(() => 0);
    const cosLim = Math.cos(Math.min(Math.PI, halfFov + 0.24));
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    for (let cj = 0; cj < TN; cj++)
      for (let ci = 0; ci < TN; ci++) {
        const cell = this.cells[cj * TN + ci];
        if (!cell.length) continue;
        const dx = ci * TC - HALF + 32 - cam.x;
        const dz = cj * TC - HALF + 32 - cam.z;
        const d = Math.hypot(dx, dz);
        if (d > this.farR + 45) continue;
        if (d > 110 && (dx * fx + dz * fz) / d < cosLim - 45 / d) continue;
        for (const t of cell) {
          const td = Math.hypot(t.x - cam.x, t.z - cam.z);
          if (td > this.farR) continue;
          // Thin out the horizon.
          const i = t.i;
          if (td > 380 && i % 2) continue;
          const isNear = td < this.nearR && nc[t.kind] < this.near[t.kind].instanceMatrix.count;
          const m = isNear ? this.near[t.kind] : this.far[t.kind];
          const cnt = isNear ? nc : fc;
          const out = m.instanceMatrix.array as Float32Array;
          const o = cnt[t.kind]++ * 16;
          for (let q = 0, s = i * 16; q < 16; q++) out[o + q] = mats[s + q];
        }
      }
    const flush = (m: THREE.InstancedMesh, n: number) => {
      m.count = n;
      m.visible = n > 0;
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.addUpdateRange(0, n * 16);
      m.instanceMatrix.needsUpdate = true;
    };
    // Undergrowth reaches as far as the grass does.
    const uc = SCRUB.map(() => 0);
    const R = Math.min(58, this.nearR * 0.8);
    const c0 = Math.max(0, Math.floor((cam.x - R + HALF) / TC));
    const c1 = Math.min(TN - 1, Math.floor((cam.x + R + HALF) / TC));
    const r0 = Math.max(0, Math.floor((cam.z - R + HALF) / TC));
    const r1 = Math.min(TN - 1, Math.floor((cam.z + R + HALF) / TC));
    for (let j = r0; j <= r1; j++)
      for (let i = c0; i <= c1; i++)
        for (const t of this.scrubs[j * TN + i]) {
          const dx = t.x - cam.x;
          const dz = t.z - cam.z;
          const d = Math.hypot(dx, dz);
          if (d > R || (d > 14 && (dx * fx + dz * fz) / d < cosLim - 3 / d)) continue;
          const m = this.under[t.k];
          if (uc[t.k] >= m.instanceMatrix.count) continue;
          (m.instanceMatrix.array as Float32Array).set(this.scrubMats.subarray(t.i * 16, t.i * 16 + 16), uc[t.k]++ * 16);
        }
    this.under.forEach((m, i) => flush(m, uc[i]));
    KINDS.forEach((_, i) => {
      flush(this.near[i], nc[i]);
      flush(this.far[i], fc[i]);
    });
  }
  invalidate() {
    this.lx = 1e9;
  }

  /** Push a circle out of nearby trunks. */
  collide(p: THREE.Vector3, r: number) {
    const ci = Math.floor((p.x + HALF) / TC);
    const cj = Math.floor((p.z + HALF) / TC);
    for (let j = cj - 1; j <= cj + 1; j++)
      for (let i = ci - 1; i <= ci + 1; i++) {
        if (i < 0 || j < 0 || i >= TN || j >= TN) continue;
        for (const t of this.cells[j * TN + i]) {
          const dx = p.x - t.x;
          const dz = p.z - t.z;
          const R = r + t.r;
          const d2 = dx * dx + dz * dz;
          if (d2 > R * R || d2 < 1e-6 || p.y > t.y + (KINDS[t.kind] === 'rock' ? 1.2 * t.s : 4)) continue;
          const d = Math.sqrt(d2);
          p.x = t.x + (dx / d) * R;
          p.z = t.z + (dz / d) * R;
        }
      }
  }
}
