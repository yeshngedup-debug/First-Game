import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math';
import type { Body } from '../data/content';
import { blob, Builder } from '../world/materials';
import { Rig, type BoneDef } from './rig';

export interface BeastAnim {
  speed: number;
  state: 'move' | 'windup' | 'strike' | 'hurt' | 'dead';
  /** 0..1 progress through windup or strike. */
  t: number;
  air?: boolean;
}
type Kind = 'quad' | 'bird' | 'biped';
interface Model {
  geo: THREE.BufferGeometry;
  bones: BoneDef[];
  kind: Kind;
  size: number;
}

const idx = (b: BoneDef[]) => Object.fromEntries(b.map((q, i) => [q[0], i])) as Record<string, number>;
/** Body of revolution along z: [radius, z] pairs. */
const hull = (pts: [number, number][], seg = 12) => new THREE.LatheGeometry([...pts].sort((a, b) => a[1] - b[1]).map(([r, z]) => new THREE.Vector2(r, z)), seg).rotateX(Math.PI / 2);

interface QuadOpts {
  h: number;
  len: number;
  body: [number, number][];
  sx: number;
  leg: number;
  c: string;
  c2: string;
  belly: string;
  legC: string;
  headR: number;
  snout: number;
  neckUp: number;
}
function quadBones(o: QuadOpts, tails: number): BoneDef[] {
  const L = o.len / 2;
  const b: BoneDef[] = [
    ['root', null, 0, o.h, 0],
    ['chest', 'root', 0, 0, L * 0.45],
    ['head', 'chest', 0, o.neckUp, L * 0.55 + o.headR * 0.5],
    ['jaw', 'head', 0, -o.headR * 0.3, o.headR * 0.3],
  ];
  for (const [n, x, z, p] of [['FL', 1, L * 0.22, 'chest'], ['FR', -1, L * 0.22, 'chest'], ['BL', 1, -L * 0.62, 'root'], ['BR', -1, -L * 0.62, 'root']] as const) {
    b.push([`u${n}`, p, x * o.sx, -o.h * 0.1, z], [`l${n}`, `u${n}`, 0, -o.h * 0.42, 0]);
  }
  for (let i = 0; i < tails; i++) b.push([`t${i}`, 'root', 0, o.h * 0.12, -L * 0.92], [`e${i}`, `t${i}`, 0, 0, -o.h * 0.55]);
  return b;
}

function quad(kind: 'wolf' | 'boar' | 'fox' | 'tortoise', boss: boolean): Model {
  const P: Record<string, QuadOpts> = {
    wolf: { h: 0.72, len: 1.3, sx: 0.15, leg: 0.075, c: '#5d6a76', c2: '#93a0a8', belly: '#d3d6d2', legC: '#707d88', headR: 0.17, snout: 0.2, neckUp: 0.2, body: [[0.01, -0.62], [0.15, -0.55], [0.19, -0.35], [0.165, -0.05], [0.22, 0.25], [0.21, 0.42], [0.12, 0.6], [0.01, 0.66]] },
    boar: { h: 0.74, len: 1.5, sx: 0.22, leg: 0.1, c: '#4a3830', c2: '#6f5645', belly: '#5c473a', legC: '#3b2d28', headR: 0.27, snout: 0.26, neckUp: 0.02, body: [[0.01, -0.74], [0.22, -0.66], [0.32, -0.4], [0.36, 0], [0.41, 0.32], [0.34, 0.6], [0.16, 0.76], [0.01, 0.8]] },
    fox: { h: 0.62, len: 1.1, sx: 0.12, leg: 0.055, c: '#c9552a', c2: '#f0904a', belly: '#fbeedb', legC: '#5a3028', headR: 0.155, snout: 0.17, neckUp: 0.21, body: [[0.01, -0.54], [0.13, -0.47], [0.155, -0.28], [0.13, 0], [0.165, 0.24], [0.16, 0.36], [0.09, 0.52], [0.01, 0.57]] },
    tortoise: { h: 0.85, len: 2.3, sx: 0.72, leg: 0.24, c: '#4a3c38', c2: '#6d5850', belly: '#8a6a50', legC: '#54453e', headR: 0.3, snout: 0.24, neckUp: 0.06, body: [[0.01, -1.05], [0.6, -0.9], [0.84, -0.4], [0.88, 0.2], [0.66, 0.75], [0.34, 1.05], [0.01, 1.15]] },
  };
  const o = P[kind];
  const tails = kind === 'fox' ? (boss ? 9 : 3) : 1;
  const bones = quadBones(o, tails);
  const B = idx(bones);
  const b = new Builder();
  const L = o.len / 2;
  const along = (_x: number, _y: number, z: number): [number, number, number, number] => {
    const w = smooth(-0.05, L * 0.5, z);
    return [B.root, 1 - w, B.chest, w];
  };
  b.add(hull(o.body, kind === 'tortoise' ? 14 : 12), { c: o.belly, c2: o.c2, p: [0, o.h, 0], s: [0.88, kind === 'tortoise' ? 0.5 : 1.06, 1], skin: along });
  if (kind !== 'tortoise') b.add(hull(o.body.map(([r, z]) => [r * 1.02, z]), 12), { c: o.c, c2: o.c2, p: [0, o.h + 0.035, 0], s: [0.9, 1.03, 1.01], skin: along });
  const hz = L * 0.45 + L * 0.55 + o.headR * 0.5;
  const hy = o.h + o.neckUp;
  const H = B.head;
  // Neck, head, snout.
  b.add(hull([[o.headR * 1.15, -0.28], [o.headR * 0.95, 0], [o.headR * 0.5, 0.16]], 9), { c: o.c, c2: o.c2, p: [0, hy - o.neckUp * 0.4, hz - 0.18], r: [-0.5 * Math.sign(o.neckUp - 0.05), 0, 0], skin: () => [B.chest, 0.5, H, 0.5] });
  b.ball(o.headR, 1, { c: o.c, c2: o.c2, p: [0, hy, hz], s: [0.92, 0.88, 1], bone: H });
  b.cyl(o.headR * 0.36, o.headR * 0.62, o.snout * 1.3, 8, { c: kind === 'boar' ? '#7d5f50' : o.belly, c2: kind === 'boar' ? '#8d6c5c' : o.c2, p: [0, hy - o.headR * 0.22, hz + o.headR * 0.78 + o.snout * 0.35], r: [Math.PI / 2 + 0.08, 0, 0], bone: H });
  b.ball(o.headR * (kind === 'boar' ? 0.36 : 0.17), 0, { c: '#1c1618', p: [0, hy - o.headR * 0.18, hz + o.headR * 0.78 + o.snout * 1.02], s: [1, 0.8, 0.4], bone: H });
  b.box(o.headR * 0.62, o.headR * 0.16, o.snout, { c: o.belly, p: [0, hy - o.headR * 0.62, hz + o.headR * 0.95], bone: B.jaw });
  const eye = { wolf: '#8fe8ff', boar: '#ffb04a', fox: '#ffe07a', tortoise: '#ff9a3a' }[kind];
  for (const q of [-1, 1]) {
    b.ball(o.headR * 0.15, 0, { c: eye, kind: 5, p: [q * o.headR * 0.55, hy + o.headR * 0.18, hz + o.headR * 0.68], s: [1, 0.62, 0.8], bone: H });
    if (kind === 'wolf' || kind === 'fox') {
      const e = kind === 'fox' ? 0.2 : 0.15;
      b.add(new THREE.ConeGeometry(o.headR * 0.42, e * 1.25, 4), { c: o.c, c2: kind === 'fox' ? '#3a1f1c' : '#3f4a54', p: [q * o.headR * 0.58, hy + o.headR * 0.9 + e * 0.3, hz - 0.03], r: [-0.12, 0, -q * 0.24], s: [1, 1, 0.5], bone: H });
      for (let i = 0; i < 2; i++) b.add(new THREE.ConeGeometry(o.headR * 0.2, 0.2, 4), { c: o.c2, c2: o.belly, p: [q * o.headR * 0.9, hy - 0.05 - i * 0.05, hz - 0.03 - i * 0.05], r: [0.3, 0, q * (2.2 + i * 0.2)], bone: H });
    } else if (kind === 'boar') {
      b.add(new THREE.ConeGeometry(0.09, 0.2, 4), { c: '#3b2d28', p: [q * 0.21, hy + 0.23, hz - 0.08], r: [0, 0, -q * 0.7], s: [1, 1, 0.5], bone: H });
      const tk = boss ? 1.7 : 1;
      b.add(new THREE.ConeGeometry(0.06 * tk, 0.34 * tk, 6), { c: '#a39c86', c2: '#f0e6cc', p: [q * 0.2, hy - 0.02, hz + 0.4], r: [0.5, 0, -q * 0.75], bone: H }).add(new THREE.ConeGeometry(0.045 * tk, 0.22 * tk, 6), { c: '#a39c86', c2: '#f0e6cc', p: [q * 0.17, hy - 0.08, hz + 0.28], r: [0.2, 0, -q * 1.1], bone: H });
    } else {
      b.add(new THREE.ConeGeometry(0.08, 0.35, 5), { c: '#2c2322', c2: '#ff8a3a', p: [q * 0.2, hy + 0.27, hz - 0.1], r: [-0.8, 0, -q * 0.4], bone: H });
    }
  }
  // Legs.
  for (const [n, x, z] of [['FL', 1, L * 0.67], ['FR', -1, L * 0.67], ['BL', 1, -L * 0.62], ['BR', -1, -L * 0.62]] as const) {
    const X = x * o.sx;
    const top = o.h * 0.9;
    b.ball(o.leg * 1.75, 0, { c: o.c, c2: o.c2, p: [X, top - 0.03, z], s: [0.75, 1.25, 1.1], bone: B[`u${n}`] });
    b.cyl(o.leg * 1.35, o.leg * 0.85, o.h * 0.46, 7, { c: o.legC, c2: o.c2, p: [X, top - o.h * 0.21, z], bone: B[`u${n}`] }, true);
    b.cyl(o.leg * 0.85, o.leg * 0.68, o.h * 0.46, 7, { c: o.legC, p: [X, o.h * 0.25, z], bone: B[`l${n}`] }, true);
    b.ball(o.leg * 1.05, 0, { c: kind === 'fox' ? '#2b1a1a' : kind === 'wolf' ? '#c9cfcf' : '#2b2422', p: [X, o.leg * 0.55, z + o.leg * 0.4], s: [1, 0.62, 1.35], bone: B[`l${n}`] });
  }
  if (kind === 'wolf') {
    for (let i = 0; i < 9; i++) b.add(new THREE.ConeGeometry(0.1, 0.32, 4), { c: '#4a5662', c2: '#aab6bc', p: [Math.sin(i * 2.4) * 0.1, o.h + 0.19 + (i % 3) * 0.02, 0.46 - i * 0.07], r: [-1.25, 0, Math.sin(i * 2.4) * 0.6], bone: i < 6 ? B.chest : B.root });
  } else if (kind === 'boar') {
    // Mossy slabs of stone grown into the hide.
    for (let i = 0; i < 7; i++) b.add(blob(1, 0.5, i, true), { c: '#77766a', c2: i % 2 ? '#94a26a' : '#a9a898', p: [Math.sin(i * 1.9) * 0.16, o.h + 0.33 - Math.abs(i - 3) * 0.02, 0.5 - i * 0.17], s: [0.17, 0.13 + (boss ? 0.12 : 0), 0.14], bone: i < 3 ? B.chest : B.root });
    for (let i = 0; i < 8; i++) b.add(new THREE.ConeGeometry(0.05, 0.26, 4), { c: '#2f2420', p: [Math.sin(i * 3) * 0.08, o.h + 0.4, 0.62 - i * 0.08], r: [-0.7, 0, Math.sin(i * 3) * 0.4], bone: B.chest });
  } else if (kind === 'tortoise') {
    b.add(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), { c: '#2a2222', c2: '#5b4a44', p: [0, o.h, -0.08], s: [1.02, 0.95, 1.22], bone: B.root });
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4;
      const r = Math.sqrt(i / 13) * 0.9;
      const y = Math.sqrt(Math.max(0, 1 - r * r));
      b.add(new THREE.ConeGeometry(0.24, 0.32 + (boss ? 0.3 : 0), 6), { c: '#3b302e', c2: '#74605a', p: [Math.cos(a) * r, o.h + y * 0.95, Math.sin(a) * r * 1.18 - 0.08], r: [Math.sin(a) * r, 0, -Math.cos(a) * r], bone: B.root });
      b.add(new THREE.TorusGeometry(0.25, 0.028, 4, 6), { c: '#ff7a2a', kind: 5, p: [Math.cos(a) * r * 1.01, o.h + y * 0.9, Math.sin(a) * r * 1.19 - 0.08], r: [Math.PI / 2 + Math.sin(a) * r, 0, -Math.cos(a) * r, ] as [number, number, number], bone: B.root });
    }
    b.add(new THREE.TorusGeometry(1.02, 0.09, 6, 20), { c: '#6d5850', p: [0, o.h, -0.08], r: [Math.PI / 2, 0, 0], s: [1, 1.2, 1], bone: B.root });
  }
  for (let i = 0; i < tails; i++) {
    const tz = -L * 0.92;
    const ty = o.h * 1.12;
    const l = o.h * 0.55;
    if (kind === 'fox') {
      b.add(hull([[0.02, 0], [0.075, -0.18], [0.12, -l], [0.115, -l - 0.2]], 7), { c: o.c, c2: o.c2, p: [0, ty, tz], skin: (_x, _y, z) => { const w = smooth(tz - l * 0.4, tz - l * 1.1, z); return [B[`t${i}`], 1 - w, B[`e${i}`], w]; } });
      b.add(hull([[0.115, 0], [0.08, -0.14], [0.005, -0.34]], 7), { c: '#ffb45a', c2: '#fff0b0', kind: 5, p: [0, ty, tz - l - 0.19], bone: B[`e${i}`] });
    } else if (kind === 'wolf') {
      b.add(hull([[0.04, 0], [0.09, -0.2], [0.1, -l], [0.01, -l - 0.32]], 7), { c: o.c, c2: o.c2, p: [0, ty, tz], skin: (_x, _y, z) => { const w = smooth(tz - l * 0.4, tz - l * 1.1, z); return [B[`t${i}`], 1 - w, B[`e${i}`], w]; } });
    } else b.add(hull([[kind === 'boar' ? 0.03 : 0.16, 0], [0.01, -0.45]], 6), { c: o.c, p: [0, ty - 0.1, tz], bone: B[`t${i}`] });
  }
  return { geo: b.build(), bones, kind: 'quad', size: o.len * 1.1 };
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
  b.add(hull([[0.01, -0.5], [0.12, -0.4], [0.21, -0.1], [0.19, 0.2], [0.09, 0.42], [0.05, 0.5]], 10), { c: '#c6d2e2', c2: '#ffffff', p: [0, 1, 0], bone: B.root });
  b.add(hull([[0.075, 0], [0.05, 0.25], [0.045, 0.52]], 7), { c: '#2c3448', c2: '#e8eefb', p: [0, 1.12, 0.34], r: [-1.02, 0, 0], bone: B.neck });
  b.ball(0.085, 1, { c: '#f3f6ff', p: [0, 1.56, 0.64], bone: B.head }).ball(0.055, 0, { c: '#d8433a', p: [0, 1.62, 0.63], bone: B.head });
  b.add(new THREE.ConeGeometry(0.032, 0.36, 5), { c: '#e0b45a', p: [0, 1.54, 0.87], r: [Math.PI / 2 + 0.05, 0, 0], bone: B.head });
  for (const q of [-1, 1]) {
    b.ball(0.02, 0, { c: '#8fc7ff', kind: 5, p: [q * 0.065, 1.575, 0.69], bone: B.head });
    const w1 = q > 0 ? B.wL1 : B.wR1;
    const w2 = q > 0 ? B.wL2 : B.wR2;
    b.box(0.8, 0.05, 0.34, { c: '#dfe8f5', c2: '#ffffff', p: [q * 0.5, 1.08, 0.08], bone: w1 });
    for (let i = 0; i < 5; i++) b.box(0.17, 0.018, 0.52, { c: '#b9cbe8', c2: '#f2f6ff', p: [q * (0.2 + i * 0.16), 1.07, -0.26], bone: w1 });
    b.box(0.5, 0.04, 0.24, { c: '#dfe8f5', p: [q * 1.08, 1.08, 0.1], bone: w2 });
    // Storm-lit primaries.
    for (let i = 0; i < 6; i++) b.box(0.13, 0.014, 0.72 - i * 0.03, { c: i > 2 ? '#26304a' : '#8fb4ee', c2: i > 2 ? '#5f8fe0' : '#dfe9ff', p: [q * (0.92 + i * 0.13), 1.07, -0.24 + i * 0.05], r: [0, -q * i * 0.17, 0], bone: w2 });
    b.cyl(0.014, 0.011, 0.72, 4, { c: '#2c3448', p: [q * 0.06, 0.62, -0.28], r: [0.5, 0, 0], bone: B.legs });
  }
  for (let i = 0; i < 5; i++) b.box(0.09, 0.015, 0.46, { c: '#26304a', c2: '#5f7fc0', p: [(i - 2) * 0.06, 1, -0.6], r: [0, (i - 2) * -0.18, 0], bone: B.tail });
  return { geo: b.build(), bones, kind: 'bird', size: 1.7 };
}

function biped(kind: 'ape' | 'imp' | 'brute' | 'lord'): Model {
  const S = { ape: 1.35, imp: 0.72, brute: 1.45, lord: 1.55 }[kind];
  const bulk = { ape: 1.25, imp: 0.85, brute: 1.35, lord: 1.12 }[kind];
  const armLen = { ape: 1.35, imp: 1.15, brute: 1.2, lord: 1 }[kind];
  const col = {
    ape: ['#aebccc', '#f4f8fb', '#3f5068', '#6fd8ff'],
    imp: ['#5a2434', '#a04050', '#2a141c', '#ffd24a'],
    brute: ['#43283a', '#7c4458', '#221520', '#ff7a3a'],
    lord: ['#2c1a26', '#56303e', '#120c12', '#ff3a4a'],
  }[kind];
  const [c, c2, dark, eye] = col;
  const hip = 0.62 * S;
  const bones: BoneDef[] = [
    ['root', null, 0, hip, 0],
    ['chest', 'root', 0, 0.3 * S, 0],
    ['head', 'chest', 0, 0.34 * S, 0.08 * S],
    ['uL', 'chest', 0.27 * S * bulk, 0.2 * S, 0],
    ['fL', 'uL', 0, -0.3 * S * armLen, 0],
    ['uR', 'chest', -0.27 * S * bulk, 0.2 * S, 0],
    ['fR', 'uR', 0, -0.3 * S * armLen, 0],
    ['tL', 'root', 0.13 * S * bulk, 0, 0],
    ['sL', 'tL', 0, -0.3 * S, 0],
    ['tR', 'root', -0.13 * S * bulk, 0, 0],
    ['sR', 'tR', 0, -0.3 * S, 0],
  ];
  const B = idx(bones);
  const b = new Builder();
  const cy = hip + 0.3 * S;
  b.add(new THREE.LatheGeometry([[0.01, -0.12], [0.17, -0.08], [0.18, 0.05], [0.2, 0.2], [0.27, 0.42], [0.22, 0.58], [0.08, 0.66], [0.01, 0.67]].map(([r, y]) => new THREE.Vector2(r * S * bulk, y * S)), 12), {
    c, c2, p: [0, hip, 0], s: [1, 1, 0.76], skin: (_x, y) => { const w = smooth(hip + 0.05, cy, y); return [B.root, 1 - w, B.chest, w]; },
  });
  b.ball(0.17 * S * bulk, 1, { c: kind === 'ape' ? dark : c2, p: [0, cy + 0.1 * S, 0.12 * S * bulk], s: [1.05, 1.1, 0.6], bone: B.chest });
  const hy = cy + 0.34 * S;
  const hz = 0.08 * S;
  b.ball(0.15 * S, 1, { c, c2, p: [0, hy + 0.06 * S, hz], s: [0.95, 1, 1], bone: B.head });
  b.ball(0.1 * S, 1, { c: kind === 'ape' ? dark : c2, p: [0, hy, hz + 0.09 * S], s: [1, 0.85, 0.8], bone: B.head });
  for (const q of [-1, 1]) {
    b.ball(0.026 * S, 0, { c: eye, kind: 5, p: [q * 0.058 * S, hy + 0.085 * S, hz + 0.133 * S], s: [1.3, 0.7, 0.6], bone: B.head });
    b.add(new THREE.ConeGeometry(0.014 * S, 0.06 * S, 4), { c: '#f3ead6', p: [q * 0.04 * S, hy - 0.025 * S, hz + 0.165 * S], r: [kind === 'ape' ? Math.PI : 0, 0, 0], bone: B.head });
    if (kind !== 'ape') {
      const hn = kind === 'lord' ? 0.42 : kind === 'brute' ? 0.3 : 0.2;
      b.add(new THREE.ConeGeometry(0.04 * S, hn * S, 6), { c: '#1a1016', c2: '#c8584a', p: [q * 0.12 * S, hy + 0.17 * S + hn * 0.28 * S, hz - 0.03 * S], r: [-0.25, 0, -q * 0.55], bone: B.head });
      b.add(new THREE.ConeGeometry(0.03 * S, 0.17 * S, 4), { c, p: [q * 0.17 * S, hy + 0.07 * S, hz - 0.02 * S], r: [0, 0, -q * 1.4], bone: B.head });
    }
    const n = q > 0 ? 'L' : 'R';
    const ax = q * 0.27 * S * bulk;
    const ay = cy + 0.2 * S;
    const al = 0.3 * S * armLen;
    b.ball(0.115 * S * bulk, 1, { c, c2, p: [ax, ay, 0], bone: B[`u${n}`] });
    b.cyl(0.085 * S * bulk, 0.07 * S * bulk, al, 8, { c, c2, p: [ax, ay - al / 2, 0], bone: B[`u${n}`] }, true);
    b.cyl(0.075 * S * bulk, 0.09 * S * bulk, al, 8, { c: kind === 'ape' ? c2 : dark, c2: c, p: [ax, ay - al * 1.5, 0], bone: B[`f${n}`] }, true);
    b.ball(0.095 * S * bulk, 0, { c: dark, p: [ax, ay - al * 2.05, 0.02], bone: B[`f${n}`] });
    if (kind !== 'ape') for (let i = 0; i < 3; i++) b.add(new THREE.ConeGeometry(0.02 * S, 0.13 * S, 4), { c: '#e8d8c0', p: [ax + (i - 1) * 0.05 * S, ay - al * 2.2, 0.08 * S], r: [2.5, 0, 0], bone: B[`f${n}`] });
    const lx = q * 0.13 * S * bulk;
    b.cyl(0.1 * S * bulk, 0.075 * S * bulk, 0.33 * S, 8, { c, c2, p: [lx, hip - 0.15 * S, 0], bone: B[`t${n}`] }, true);
    b.cyl(0.075 * S * bulk, 0.065 * S * bulk, 0.3 * S, 8, { c: dark, c2: c, p: [lx, hip - 0.45 * S, 0], bone: B[`s${n}`] }, true);
    b.ball(0.085 * S * bulk, 0, { c: dark, p: [lx, 0.04 * S, 0.05 * S], s: [1, 0.6, 1.6], bone: B[`s${n}`] });
  }
  if (kind === 'ape') {
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4;
      const y = i / 22;
      b.add(new THREE.ConeGeometry(0.09 * S, 0.3 * S, 4), { c: '#cfdbe6', c2: '#ffffff', p: [Math.cos(a) * 0.24 * S * bulk, cy + (0.05 + y * 0.3) * S, Math.min(0.05, Math.sin(a) * 0.18 - 0.05) * S * bulk], r: [Math.sin(a) * -2.2, 0, Math.cos(a) * -2.4], bone: B.chest });
    }
    for (let i = 0; i < 5; i++) b.add(new THREE.ConeGeometry(0.05 * S, 0.24 * S, 5), { c: '#5fb8e0', c2: '#e8fbff', kind: 5, p: [(i - 2) * 0.09 * S, cy + (0.36 - Math.abs(i - 2) * 0.04) * S, -0.17 * S], r: [-0.7, 0, -(i - 2) * 0.3], bone: B.chest });
  } else {
    // Glowing veins and scraps of armour.
    for (let i = 0; i < 4; i++) b.box(0.018 * S, 0.16 * S, 0.02 * S, { c: eye, kind: 5, p: [(i - 1.5) * 0.08 * S, cy + 0.08 * S, 0.21 * S * bulk * (1 - Math.abs(i - 1.5) * 0.1)], r: [0, 0, (i - 1.5) * 0.4], bone: B.chest });
    b.cyl(0.19 * S * bulk, 0.26 * S * bulk, 0.3 * S, 9, { c: '#2a1a1e', c2: '#5a3034', p: [0, hip - 0.08 * S, 0], s: [1, 1, 0.8], bone: B.root }, true);
    if (kind !== 'imp')
      for (const q of [-1, 1]) for (let i = 0; i < 2; i++) b.add(new THREE.SphereGeometry(0.17 * S, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), { c: '#1d1519', c2: '#7a4438', p: [q * (0.29 + i * 0.05) * S * bulk, cy + (0.24 - i * 0.08) * S, 0], r: [0, 0, -q * (0.5 + i * 0.3)], s: [1, 0.8, 1.1], bone: B[q > 0 ? 'uL' : 'uR'] });
  }
  if (kind === 'lord') {
    const al = 0.6 * S;
    const x = -0.27 * S * bulk;
    const y = cy + 0.2 * S - al;
    b.cyl(0.028 * S, 0.028 * S, 1.5 * S, 6, { c: '#1a1016', p: [x, y, 0.3 * S], r: [Math.PI / 2, 0, 0], bone: B.fR });
    b.add(new THREE.CylinderGeometry(0.34 * S, 0.34 * S, 0.03 * S, 16, 1, false, 0, Math.PI * 1.1), { c: '#3a2a30', c2: '#c8c0c0', p: [x, y, 0.98 * S], r: [0, 0, Math.PI / 2], bone: B.fR });
    b.add(new THREE.TorusGeometry(0.33 * S, 0.018 * S, 4, 16, Math.PI * 1.1), { c: '#ff4a4a', kind: 5, p: [x, y, 0.98 * S], r: [0, Math.PI / 2, 0], bone: B.fR });
    b.add(new THREE.CylinderGeometry(0.2 * S, 0.55 * S, 1.05 * S, 9, 3, true, Math.PI * 0.62, Math.PI * 0.76), { c: '#4a1018', c2: '#a82434', p: [0, cy - 0.28 * S, -0.06 * S], bone: B.chest });
    for (let i = 0; i < 5; i++) b.add(new THREE.ConeGeometry(0.03 * S, 0.2 * S, 4), { c: '#c9a04a', p: [(i - 2) * 0.055 * S, hy + 0.23 * S, hz], r: [0, 0, -(i - 2) * 0.2], bone: B.head });
  }
  return { geo: b.build(), bones, kind: 'biped', size: S * 1.6 };
}

const cache = new Map<string, Model>();
function model(body: Body, boss: boolean): Model {
  const key = body + (boss ? '*' : '');
  let m = cache.get(key);
  if (!m) {
    m = body === 'wolf' || body === 'boar' || body === 'fox' || body === 'tortoise' ? quad(body, boss) : body === 'crane' ? crane() : biped(body);
    cache.set(key, m);
  }
  return m;
}

export class BeastModel {
  rig: Rig;
  private kind: Kind;
  private ph = Math.random() * 6;
  private t = Math.random() * 9;
  private tails: number;
  constructor(public body: Body, boss = false) {
    const m = model(body, boss);
    this.kind = m.kind;
    this.tails = m.bones.filter((b) => b[0][0] === 't' && /\d/.test(b[0])).length;
    this.rig = new Rig(m.geo, m.bones, { outline: 0.01, size: m.size });
  }

  animate(dt: number, a: BeastAnim) {
    const r = this.rig;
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
