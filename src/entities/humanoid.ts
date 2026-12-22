import * as THREE from 'three';
import { clamp, damp, lerp, smooth } from '../core/math';
import { Builder, patch, propMat } from '../world/materials';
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
  // Torso.
  const waist = f ? 0.108 : 0.128;
  b.add(lathe([[0.132, 0.96], [waist, 1.05], [f ? 0.122 : 0.14, 1.16], [f ? 0.15 : 0.17, 1.27], [f ? 0.146 : 0.178, 1.37], [f ? 0.115 : 0.14, 1.45], [0.052, 1.505]], 16), {
    c: L.robe, c2: L.robe, s: [W * 1.03, 1, 0.76], skin: (x, y) => (y < 1.12 ? vert(0.98, 1.12, B.hips, B.spine)(x, y) : vert(1.14, 1.28, B.spine, B.chest)(x, y)),
  });
  // Crossed collar.
  b.box(0.085, 0.17, 0.02, { c: L.inner, p: [0, 1.395, f ? 0.074 : 0.084], r: [-0.3, 0, 0], bone: B.chest, line: false });
  for (const q of [-1, 1]) b.box(0.034, 0.29, 0.022, { c: L.trim, p: [q * 0.042, 1.355, f ? 0.107 : 0.122], r: [-0.2, 0, q * -0.36], bone: B.chest, line: false });
  b.cyl(0.045, 0.055, 0.12, 8, { c: skin, p: [0, 1.52, -0.004], bone: B.head }, true);
  // Belt and sash.
  b.cyl(waist + 0.03, waist + 0.04, 0.095, 16, { c: L.trim, p: [0, 1.025, 0], s: [W * 1.03, 1, 0.88], bone: B.hips }, true);
  b.ball(0.026, 0, { c: '#6fd6bd', p: [0, 1.03, waist * 0.88 + 0.03], bone: B.hips, line: false });
  for (const q of [-1, 1]) b.box(0.045, 0.44, 0.012, { c: L.trim, c2: L.trim, p: [0.05 + q * 0.026, 0.8, 0.166 + q * 0.004], r: [-0.11, 0, q * 0.05], bone: B.skirtF, line: false });
  // Robe skirts, open at both sides.
  const hem: [number, number][] = [[waist + 0.012, 1.05], [0.16, 0.92], [0.185, 0.74], [0.21, 0.5], [0.236, 0.26], [0.252, f ? 0.1 : 0.17]];
  const sk = (bone: number) => (_x: number, y: number): [number, number, number, number] => {
    const w = smooth(1.02, 0.72, y);
    return [B.hips, 1 - w, bone, w];
  };
  const half = Math.PI * 0.94;
  b.add(lathe(hem, 10, -half / 2, half), { c: L.robe, c2: L.robe, s: [W, 1, 0.86], skin: sk(B.skirtF) });
  b.add(lathe(hem, 10, Math.PI - half / 2, half), { c: L.robe, c2: L.robe, s: [W, 1, 0.86], skin: sk(B.skirtB) });
  const last = hem[5];
  const band: [number, number][] = [[last[0] - 0.008, last[1] + 0.055], [last[0] + 0.004, last[1]]];
  b.add(lathe(band, 10, -half / 2, half), { c: L.trim, s: [W * 1.01, 1, 0.87], skin: sk(B.skirtF) });
  b.add(lathe(band, 10, Math.PI - half / 2, half), { c: L.trim, s: [W * 1.01, 1, 0.87], skin: sk(B.skirtB) });
  // Limbs.
  for (const q of [1, -1]) {
    const S = q > 0 ? 'L' : 'R';
    const sx = q * 0.172;
    b.ball(0.062, 1, { c: L.robe, p: [sx * 0.9, 1.405, 0], s: [1.05, 0.95, 1.02], bone: B[`uArm${S}`] });
    b.cyl(0.057, 0.054, 0.27, 9, { c: L.robe, p: [sx, 1.285, 0], bone: B[`uArm${S}`] }, true);
    b.ball(0.053, 0, { c: L.robe, p: [sx, 1.15, 0], bone: B[`fArm${S}`] });
    // Wide sleeve hangs lower at the back.
    b.add(reshape(new THREE.CylinderGeometry(0.052, 0.104, 0.27, 10, 2, true), (x, y, z) => [x * 0.82, y - (y < 0 && z < 0 ? -z * 0.9 : 0), z * 1.25]), { c: L.robe, p: [sx, 1.02, -0.008], bone: B[`fArm${S}`] });
    b.add(reshape(new THREE.CylinderGeometry(0.1, 0.107, 0.035, 10, 1, true), (x, y, z) => [x * 0.84, y - (z < 0 ? -z * 0.9 : 0), z * 1.27]), { c: L.trim, p: [sx, 0.89, -0.008], bone: B[`fArm${S}`] });
    b.cyl(0.034, 0.03, 0.12, 6, { c: skin, p: [sx, 0.91, 0], bone: B[`fArm${S}`] }, true);
    b.ball(0.036, 0, { c: skin, p: [sx, 0.845, 0.006], s: [0.8, 1.35, 1], bone: B[`hand${S}`] });
    const lx = q * 0.09;
    b.cyl(0.082, 0.062, 0.45, 8, { c: L.inner, p: [lx, 0.7, 0], bone: B[`thigh${S}`] }, true);
    b.ball(0.063, 0, { c: L.inner, p: [lx, 0.48, 0], bone: B[`shin${S}`] });
    b.cyl(0.062, 0.052, 0.38, 8, { c: '#2c2a30', c2: '#3c3a42', p: [lx, 0.27, 0], bone: B[`shin${S}`] }, true);
    b.ball(0.055, 1, { c: '#26242a', p: [lx, 0.045, 0.045], s: [0.85, 0.75, 1.95], bone: B[`foot${S}`] });
    b.box(0.09, 0.022, 0.21, { c: '#e6ddc8', p: [lx, 0.011, 0.045], bone: B[`foot${S}`] });
  }
  // Head.
  b.add(reshape(new THREE.SphereGeometry(1, 20, 16), (x, y, z) => headShape(x, y, z, f)), { c: skin, bone: B.head });
  for (const q of [-1, 1]) b.ball(0.024, 0, { c: skin, p: [q * 0.106, 1.625, -0.004], s: [0.45, 1.2, 0.8], bone: B.head });
  b.add(new THREE.ConeGeometry(0.012, 0.034, 4), { c: skin, p: [0, 1.612, 0.117], r: [0.5, 0, 0], bone: B.head, line: false });
  // Hair cap: the face opening is tucked inside the skull.
  b.add(
    reshape(new THREE.SphereGeometry(1, 24, 18), (x, y, z) => {
      const open = z > 0.12 && y < 0.56 - Math.abs(x) * 0.34;
      const nape = y < -0.55;
      return headShape(x, y, z, f, open || nape ? 0.8 : 1.1 + (y > 0 ? 0.03 : 0));
    }),
    { c: L.hair, bone: B.head },
  );
  const strand = (x: number, y: number, z: number, len: number, w: number, rx: number, rz: number, bone = B.head) =>
    b.add(new THREE.ConeGeometry(w, len, 5), { c: L.hair, p: [x + Math.sin(rz) * len * 0.5, y - (Math.cos(rz) * len) / 2, z + Math.sin(rx) * len * -0.5], r: [Math.PI + rx, 0, -rz], s: [1, 1, 0.45], bone, line: false });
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
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.lineCap = 'round';
  for (const q of [-1, 1]) {
    g.save();
    g.translate(128 + q * 46, 108);
    g.scale(q * 1.24, 1.3);
    // Almond eye, outer corner lifted.
    const h = L.female ? 13 : 9;
    g.beginPath();
    g.moveTo(-20, 5);
    g.quadraticCurveTo(-4, -h - 4, 24, -6);
    g.quadraticCurveTo(8, h, -20, 5);
    g.fillStyle = '#fdfaf4';
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = L.eye;
    g.beginPath();
    g.ellipse(2, -1, 9.5, 11.5, 0, 0, 7);
    g.fill();
    g.fillStyle = '#15121a';
    g.beginPath();
    g.ellipse(2, -2, 5, 7, 0, 0, 7);
    g.fill();
    g.fillStyle = 'rgba(20,16,26,.35)';
    g.fillRect(-24, -20, 54, 13);
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(q > 0 ? 5 : -1, -5, 3, 0, 7);
    g.fill();
    g.restore();
    g.strokeStyle = '#1c161c';
    g.lineWidth = L.female ? 5 : 4;
    g.beginPath();
    g.moveTo(-20, 4);
    g.quadraticCurveTo(-4, -h - 5, 26, -8);
    g.stroke();
    if (L.female) {
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(22, -8);
      g.lineTo(31, -15);
      g.stroke();
    }
    g.strokeStyle = 'rgba(120,70,60,.45)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(-14, 7);
    g.quadraticCurveTo(6, h + 1, 20, -2);
    g.stroke();
    g.strokeStyle = L.hair;
    g.lineWidth = L.female ? 4.5 : 7;
    g.beginPath();
    g.moveTo(-19, -24);
    g.quadraticCurveTo(4, L.female ? -36 : -34, 29, -25);
    g.stroke();
    g.fillStyle = 'rgba(232,120,105,.16)';
    g.beginPath();
    g.ellipse(10, 34, 19, 11, 0, 0, 7);
    g.fill();
    g.restore();
  }
  g.strokeStyle = 'rgba(150,90,70,.55)';
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(123, 160);
  g.quadraticCurveTo(128, 164, 133, 160);
  g.stroke();
  g.fillStyle = L.female ? '#c65a58' : '#b9776a';
  g.beginPath();
  g.moveTo(112, 189);
  g.quadraticCurveTo(122, 183, 128, 187);
  g.quadraticCurveTo(134, 183, 144, 189);
  g.quadraticCurveTo(128, L.female ? 200 : 196, 112, 189);
  g.fill();
  g.strokeStyle = '#7c3a38';
  g.lineWidth = 1.8;
  g.beginPath();
  g.moveTo(111, 189);
  g.quadraticCurveTo(128, 192, 145, 188);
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

export function swordGeo(tier: number) {
  const b = new Builder();
  const glow = ['#dfeef0', '#9fe8ff', '#ffd877', '#e0a8ff', '#ffb09a', '#fffbe0'][Math.min(5, tier)];
  b.cyl(0.026, 0.03, 0.82, 4, { c: '#9fb4b8', c2: '#eef6f6', p: [0, 0.55, 0], s: [1, 1, 0.24] });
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

  constructor(look: Look, weapon = 'sword', opts: { outline?: boolean } = {}) {
    const key = JSON.stringify(look);
    let geo = bodyCache.get(key);
    if (!geo) bodyCache.set(key, (geo = buildBody(look)));
    this.rig = new Rig(geo, BONES, { outline: opts.outline === false ? 0 : 0.0075, size: 1.8 });
    this.group = this.rig.group;
    const f = look.female;
    const patchGeo = reshape(new THREE.SphereGeometry(1, 18, 16, Math.PI / 2 - 0.95, 1.9, Math.PI * 0.3, Math.PI * 0.55), (x, y, z) => {
      const p = headShape(x, y, z, f, 1.012);
      return [p[0], p[1] - 1.5, p[2]];
    });
    const face = new THREE.Mesh(patchGeo, patch(new THREE.MeshLambertMaterial({ map: faceTexture(look), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), 'face'));
    this.rig.bones.head.add(face);
    this.kind = weapon;
    this.weapon = new THREE.Mesh(weapon === 'sword' ? swordGeo(0) : otherWeapon(weapon), propMat);
    this.weapon.castShadow = true;
    this.mount = new THREE.Mesh(this.weapon.geometry, propMat);
    this.mount.scale.set(4.2, 2.35, 3.2);
    this.mount.rotation.set(Math.PI / 2, 0, 0);
    this.mount.position.set(0, -0.05, -1.05);
    this.mount.visible = false;
    this.mount.castShadow = true;
    this.group.add(this.mount);
    this.tip.position.set(0, 1.05, 0);
    this.weapon.add(this.tip);
    this.draw(false);
  }

  setSword(tier: number) {
    if (this.kind !== 'sword') return;
    const g = swordGeo(tier);
    this.weapon.geometry = g;
    this.mount.geometry = g;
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
