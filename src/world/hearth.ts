import * as THREE from 'three';
import { hash2, TAU } from '../core/math';
import { boulder, Builder } from './materials';

/** What a cave can be furnished with. Each thing stands on the floor and looks towards +z, in one of three styles. */
type Make = (b: Builder, style: number) => void;
type Mix = { c: string; c2: string; kind: number };

const GOLD = '#c99d45', GOLD2 = '#f0cf7a', JADE = '#4fa28c', JADE2 = '#b9f0dc', RED = '#a02a2a', RED2 = '#d85a4a';
/** Rosewood, bamboo, black lacquer. */
const WOOD: Mix[] = [{ c: '#6b2f22', c2: '#8f4a34', kind: 9 }, { c: '#8fa050', c2: '#c6c97e', kind: 15 }, { c: '#15161c', c2: '#2b2d38', kind: 0 }];
const EDGE = ['#8f5a34', '#6f7a3a', GOLD];
/** A flat shape with a front and a back, for pictures. */
const card = (pts: [number, number][]) => new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))));
const leaf = () => new THREE.SphereGeometry(1, 7, 5);

const MAKE: Record<string, Make> = {
  mat(b, s) {
    const [c, c2, rim] = [['#b9a566', '#ded09a', '#6f7a3a'], ['#8c2028', '#c04a48', GOLD], ['#c9d6e8', '#f4f8ff', '#7f93c4']][s];
    b.cyl(0.74, 0.8, 0.1, 40, { c, c2, kind: s ? 12 : 9.5, p: [0, 0.05, 0] }).cyl(0.52, 0.62, 0.1, 36, { c: s ? c : '#cbb978', c2, kind: s ? 12 : 9.5, p: [0, 0.14, 0] });
    b.add(new THREE.TorusGeometry(0.77, 0.035, 7, 48), { c: rim, p: [0, 0.07, 0], r: [Math.PI / 2, 0, 0] }).add(new THREE.TorusGeometry(0.53, 0.026, 6, 40), { c: rim, p: [0, 0.18, 0], r: [Math.PI / 2, 0, 0] });
    if (s === 2) b.add(new THREE.TorusGeometry(0.24, 0.02, 5, 32, Math.PI * 1.4), { c: '#ffffff', kind: 5, p: [0, 0.195, 0], r: [-Math.PI / 2, 0, 0.6] });
    else for (let i = 0; i < 8; i++) b.add(leaf(), { c: rim, p: [Math.cos((i / 8) * TAU) * 0.27, 0.195, Math.sin((i / 8) * TAU) * 0.27], r: [0, -(i / 8) * TAU, 0], s: [0.12, 0.008, 0.045] });
  },
  table(b, s) {
    const w = WOOD[s];
    b.box(1.6, 0.07, 0.86, { ...w, kind: s === 1 ? 9.5 : w.kind, p: [0, 0.42, 0] }).box(1.68, 0.03, 0.94, { c: EDGE[s], p: [0, 0.385, 0] });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      b.box(0.08, 0.36, 0.08, { ...w, p: [x * 0.7, 0.19, z * 0.34] }).box(0.14, 0.05, 0.12, { c: EDGE[s], p: [x * 0.72, 0.025, z * 0.36] });
      b.add(new THREE.TorusGeometry(0.1, 0.018, 5, 10, Math.PI / 2), { c: EDGE[s], p: [x * 0.66 - x * 0.1, 0.27, z * 0.34], r: [0, x > 0 ? 0 : Math.PI, 0] });
    }
    // A tray, a pot, two cups, and one twig of something in a small vase.
    b.box(0.72, 0.03, 0.44, { c: '#3a2620', c2: '#5a3a2e', kind: 9, p: [0.05, 0.47, 0] });
    const pot = s === 1 ? ['#5a3324', '#8a5438'] : s ? ['#e8ecee', '#ffffff'] : ['#9fc0a8', '#d8eadb'];
    b.ball(0.095, 3, { c: pot[0], c2: pot[1], p: [-0.12, 0.56, 0], s: [1.15, 0.86, 1.15] }).cyl(0.045, 0.055, 0.02, 16, { c: pot[0], p: [-0.12, 0.64, 0] }).ball(0.017, 1, { c: EDGE[s], p: [-0.12, 0.665, 0] });
    b.cyl(0.011, 0.022, 0.12, 8, { c: pot[1], p: [-0.01, 0.585, 0], r: [0, 0, -0.95] }).add(new THREE.TorusGeometry(0.05, 0.01, 6, 14, Math.PI * 1.2), { c: pot[0], p: [-0.23, 0.565, 0], r: [0, 0, Math.PI * 0.42] });
    for (const [x, z] of [[0.17, 0.12], [0.26, -0.1]]) b.add(new THREE.LatheGeometry([[0.018, 0], [0.034, 0.006], [0.043, 0.045], [0.038, 0.045], [0.03, 0.012], [0, 0.01]].map(([a, h]) => new THREE.Vector2(a, h)), 18), { c: pot[0], c2: pot[1], p: [x, 0.487, z] }).cyl(0.034, 0.034, 0.004, 14, { c: '#8a9a3a', p: [x, 0.519, z] });
    b.cyl(0.018, 0.045, 0.16, 12, { c: '#35507a', c2: '#7f9ac8', p: [0.62, 0.53, -0.24] });
    for (let i = 0; i < 6; i++) b.add(leaf(), { c: '#e27a92', c2: '#ffd8e0', p: [0.62 + Math.sin(i * 2.4) * 0.035 + i * 0.008, 0.66 + i * 0.03, -0.24 + Math.cos(i * 2.4) * 0.03], s: 0.017 });
    b.cyl(0.004, 0.006, 0.26, 4, { c: '#4a3226', p: [0.635, 0.7, -0.24], r: [0, 0, -0.16] });
    // A cushion on each side.
    for (const z of [-1, 1]) b.cyl(0.36, 0.4, 0.13, 28, { c: s === 1 ? '#5f7a4a' : s ? '#2f3f6a' : RED, c2: s === 1 ? '#9fb87a' : s ? '#6a7fb8' : RED2, kind: 12, p: [0, 0.07, z * 0.92] }).add(new THREE.TorusGeometry(0.385, 0.02, 5, 32), { c: GOLD, p: [0, 0.08, z * 0.92], r: [Math.PI / 2, 0, 0] });
  },
  lamp(b, s) {
    for (const [x, z, h] of [[-0.42, 0, 1.75], [0.42, 0.18, 1.35]]) {
      const w = s === 2 ? { c: '#3f7f70', c2: JADE2, kind: 7 } : { c: '#4a2a20', c2: '#6f4030', kind: 9 };
      b.cyl(0.2, 0.24, 0.06, 6, { ...w, p: [x, 0.03, z] }).cyl(0.02, 0.028, h - 0.5, 8, { ...w, p: [x, (h - 0.5) / 2 + 0.05, z] }).cyl(0.17, 0.12, 0.04, 6, { ...w, p: [x, h - 0.45, z] });
      if (s === 1) {
        b.ball(0.2, 3, { c: '#c42a26', c2: '#ff7a4a', kind: 2, p: [x, h - 0.2, z], s: [1, 0.86, 1] });
        for (let i = 0; i < 10; i++) b.add(new THREE.TorusGeometry(0.2, 0.004, 4, 18, Math.PI), { c: '#7a1a18', p: [x, h - 0.2, z], r: [0, (i / 10) * TAU, Math.PI / 2], s: [0.86, 1, 1] });
        b.cyl(0.07, 0.07, 0.035, 12, { c: GOLD, p: [x, h - 0.02, z] }).cyl(0.07, 0.07, 0.035, 12, { c: GOLD, p: [x, h - 0.38, z] });
      } else {
        b.cyl(0.15, 0.12, 0.38, 6, { c: s ? '#c9fff0' : '#ffe2a8', c2: s ? '#ffffff' : '#fff4d8', kind: 2, p: [x, h - 0.23, z] });
        for (let i = 0; i < 6; i++) b.box(0.014, 0.4, 0.014, { ...w, p: [x + Math.sin((i / 6) * TAU) * 0.14, h - 0.23, z + Math.cos((i / 6) * TAU) * 0.14] });
        b.add(new THREE.ConeGeometry(0.21, 0.1, 6), { ...w, p: [x, h + 0.015, z] }).ball(0.022, 1, { c: GOLD2, p: [x, h + 0.08, z] });
      }
    }
  },
  screen(b, s) {
    const [paper, paper2, frame] = [['#e6dcc0', '#f6f0dc', '#5a2c22'], ['#eadfc6', '#f8ecd4', '#2a1a16'], ['#121c38', '#2c4470', GOLD]][s];
    const wide = 0.68, tall = 1.75;
    for (let i = 0; i < 4; i++) {
      const lean = i % 2 ? -0.34 : 0.34, x = (i - 1.5) * wide * Math.cos(0.34);
      b.base.multiply(new THREE.Matrix4().makeTranslation(x, 0, 0).multiply(new THREE.Matrix4().makeRotationY(lean)));
      b.box(wide - 0.06, tall - 0.42, 0.018, { c: paper, c2: paper2, kind: s === 2 ? 0 : 10, p: [0, 1.06, 0] }).box(wide - 0.06, 0.2, 0.022, { c: frame, kind: s === 2 ? 0 : 9, p: [0, 0.28, 0] });
      for (const q of [-1, 1]) b.box(0.04, tall, 0.045, { c: frame, kind: s === 2 ? 0 : 9, p: [(q * (wide - 0.05)) / 2, tall / 2 + 0.03, 0] });
      for (const y of [0.17, 0.39, tall]) b.box(wide - 0.05, 0.04, 0.045, { c: frame, kind: s === 2 ? 0 : 9, p: [0, y, 0] });
      for (const f of [-1, 1]) {
        const at = (px: number, py: number): [number, number, number] => [px * f, py, f * 0.012], turn: [number, number, number] = [0, f > 0 ? 0 : Math.PI, 0];
        if (s === 0) {
          // Cranes over reeds, no two of them at the same height.
          const [cx, cy] = [(hash2(i, 1) - 0.5) * 0.22, 1.05 + (i % 2) * 0.32 - i * 0.04];
          b.add(card([[-0.24, 0.1], [-0.06, 0.05], [0, -0.02], [0.08, 0.06], [0.24, 0.16], [0.1, -0.02], [0.02, -0.06], [-0.08, -0.02]]), { c: '#fbfaf4', c2: '#ffffff', p: at(cx, cy), r: turn });
          b.add(card([[0, -0.03], [0.02, -0.04], [0.14, 0.02], [0.2, 0.0], [0.13, 0.035]]), { c: '#23262c', p: at(cx, cy), r: turn }).add(new THREE.CircleGeometry(0.012, 8), { c: '#c42a26', p: [at(cx + 0.14, cy + 0.028)[0], cy + 0.028, f * 0.0135], r: turn });
          for (let k = 0; k < 7; k++) b.add(card([[-0.004, 0], [0.004, 0], [0.03 * (k % 2 ? 1 : -1), 0.24 + hash2(k, i) * 0.2]]), { c: '#7f8f5a', p: at((k - 3) * 0.085, 0.42), r: turn });
        } else if (s === 1) {
          for (let k = 0; k < 4; k++) b.add(card([[-0.012, 0], [0.014, 0], [0.05 + k * 0.03, 0.5], [0.04 + k * 0.03, 0.5]]), { c: '#3a2620', p: at(-0.2 + k * 0.04, 0.45 + k * 0.24), r: [0, turn[1], f * -0.5 * k * 0.4] });
          for (let k = 0; k < 34; k++) {
            const [u, v] = [(hash2(k, i) - 0.5) * 0.56, 0.62 + hash2(i + 7, k) * 1], q = 0.02 + hash2(k, 3) * 0.022;
            b.add(new THREE.CircleGeometry(q, 5), { c: ['#c2321f', '#e0662a', '#a8261f', '#e89a3a'][k % 4], p: at(u, Math.min(1.7, v)), r: [0, turn[1], hash2(k, 5) * 3] });
          }
        } else {
          if (i === 1) b.add(new THREE.CircleGeometry(0.15, 30), { c: '#f4f0d8', c2: '#ffffff', kind: 5, p: at(0, 1.42), r: turn });
          for (let k = 0; k < 5; k++) b.add(new THREE.RingGeometry(0.16, 0.176, 24, 1, 0.3, Math.PI - 0.6), { c: k % 2 ? '#7f9fd8' : '#dfe8ff', p: at((k % 2 ? 0.14 : -0.12), 0.38 + k * 0.1), r: turn });
          for (let k = 0; k < 8; k++) b.add(new THREE.CircleGeometry(0.006, 6), { c: '#ffffff', kind: 5, p: at((hash2(k, i) - 0.5) * 0.5, 1.2 + hash2(i, k) * 0.48), r: turn });
        }
      }
      b.base.multiply(new THREE.Matrix4().makeRotationY(-lean).multiply(new THREE.Matrix4().makeTranslation(-x, 0, 0)));
    }
  },
  shelf(b, s) {
    const w = WOOD[s];
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.07, 2, 0.07, { ...w, p: [x * 0.98, 1, z * 0.19] });
    for (const y of [0.16, 0.68, 1.2, 1.72, 2]) b.box(2.02, 0.05, 0.44, { ...w, kind: s === 1 ? 9.5 : w.kind, p: [0, y, 0] });
    b.box(0.04, 0.5, 0.4, { ...w, p: [-0.25, 0.43, 0] }).box(0.04, 0.5, 0.4, { ...w, p: [0.35, 0.95, 0] }).box(0.04, 0.5, 0.4, { ...w, p: [-0.4, 1.47, 0] });
    for (const x of [-1, 1]) b.box(0.09, 0.09, 0.4, { c: EDGE[s], p: [x * 0.98, 2.06, 0] });
    // Scrolls lie in heaps; books lean on each other.
    const roll = (x: number, y: number, z: number, i: number) => {
      const c = ['#e8dcb8', '#d8c69a', '#efe6cc'][i % 3];
      b.add(new THREE.CylinderGeometry(0.036, 0.036, 0.34, 12).rotateX(Math.PI / 2), { c, p: [x, y, z] });
      for (const q of [-1, 1]) b.add(new THREE.CylinderGeometry(0.014, 0.014, 0.05, 8).rotateX(Math.PI / 2), { c: '#6a3020', p: [x, y, z + q * 0.19] });
      b.add(new THREE.TorusGeometry(0.037, 0.005, 4, 12), { c: RED, p: [x, y, z] });
    };
    let n = 0;
    for (const [ox, y, most] of [[-0.85, 0.22, 5], [0.55, 0.74, 5], [-0.85, 1.26, 4]]) for (let r = 0; r < 3; r++) for (let i = 0; i < most - r; i++) roll(ox + (i + r / 2) * 0.077, y + r * 0.064, 0.02, n++);
    for (let i = 0; i < 9; i++) b.box(0.05, 0.3 + (i % 3) * 0.03, 0.24, { c: ['#27406a', '#6a2430', '#3f5a3a'][i % 3], c2: ['#3f5f94', '#8f3a44', '#5f7f54'][i % 3], p: [-0.05 + i * 0.062, 0.35 + (i % 3) * 0.015, 0], r: [0, 0, i > 6 ? -0.14 : 0] });
    // Two jars, a stone somebody gave you, and a small gourd.
    const jar = (x: number, y: number, c: string, c2: string) => b.add(new THREE.LatheGeometry([[0, 0], [0.07, 0], [0.13, 0.12], [0.11, 0.23], [0.05, 0.28], [0.065, 0.32], [0.05, 0.32]].map(([a, h]) => new THREE.Vector2(a, h)), 24), { c, c2, p: [x, y, 0] });
    jar(-0.62, 0.71, '#2f5a94', '#dfeaf6');
    jar(0.05, 1.23, '#8fb8a0', '#e0f0e4');
    b.add(boulder(1, 5), { c: '#5f7f84', c2: '#b9d8d4', kind: 6, p: [0.2, 1.84, 0], s: 0.13 }).cyl(0.13, 0.15, 0.04, 14, { c: '#3a2018', p: [0.2, 1.76, 0] });
    b.ball(0.08, 2, { c: '#b87a34', c2: '#e0aa5a', p: [-0.68, 1.83, 0] }).ball(0.05, 2, { c: '#c88a40', c2: '#e8b868', p: [-0.68, 1.93, 0] }).add(new THREE.TorusGeometry(0.036, 0.008, 5, 14), { c: RED, p: [-0.68, 1.885, 0], r: [Math.PI / 2, 0, 0] });
    b.ball(0.07, 2, { c: JADE, c2: JADE2, kind: 7, p: [0.72, 1.3, 0] }).cyl(0.05, 0.07, 0.05, 12, { c: GOLD, p: [0.72, 1.245, 0] });
  },
  garden(b, s) {
    b.cyl(1.24, 1.24, 0.2, 36, { c: '#2a1d14', c2: '#4a3524', kind: 6.3, p: [0, 0.1, 0] });
    if (s === 2) {
      b.add(new THREE.TorusGeometry(1.28, 0.09, 8, 56), { c: '#7a5a2a', c2: '#d8ab58', kind: 11, p: [0, 0.2, 0], r: [Math.PI / 2, 0, 0] }).cyl(1.3, 1.36, 0.2, 48, { c: '#7a5a2a', c2: '#c09a4e', kind: 11, p: [0, 0.09, 0] });
      for (let i = 0; i < 4; i++) b.ball(0.13, 1, { c: GOLD, c2: GOLD2, p: [Math.cos((i / 4) * TAU + 0.8) * 1.36, 0.1, Math.sin((i / 4) * TAU + 0.8) * 1.36] });
    } else for (let i = 0; i < 17; i++) {
      const a = (i / 17) * TAU, k = 0.2 + hash2(i, 4) * 0.09;
      b.add(boulder(1, i + 3), { c: s ? '#c9c8c0' : '#6f7464', c2: s ? '#f2f1ea' : '#8fa06a', kind: 6, p: [Math.cos(a) * 1.3, 0.1, Math.sin(a) * 1.3], s: [k, k * 0.85, k] });
    }
    // Rows of herbs: broad leaves, thin ones, and the few that shine.
    for (let i = 0; i < 19; i++) {
      const a = i * 2.4, r = Math.sqrt(i / 19) * 1.02, [x, z] = [Math.cos(a) * r, Math.sin(a) * r], tall = i % 3 === 0;
      for (let k = 0; k < 6; k++) {
        const t = (k / 6) * TAU + i, h = tall ? 0.24 : 0.12;
        b.add(leaf(), { c: tall ? '#2f6a44' : '#3f7a36', c2: tall ? '#7fd0a0' : '#9fc860', kind: 4, p: [x + Math.cos(t) * 0.075, 0.2 + h, z + Math.sin(t) * 0.075], r: [Math.sin(t) * 0.6, -t, -Math.cos(t) * 0.6], s: [0.05, tall ? 0.15 : 0.02, 0.028], sway: 0.02 });
      }
      if (i % 5 === 1) b.ball(0.035, 1, { c: '#8fe8d0', c2: '#ffffff', kind: 5, p: [x, 0.5, z] }).cyl(0.006, 0.008, 0.28, 4, { c: '#5f9a6a', p: [x, 0.34, z] });
    }
    for (let k = 0; k < 9; k++) b.add(leaf(), { c: '#d8ecff', c2: '#ffffff', p: [Math.cos((k / 9) * TAU) * 0.07, 0.42 + (k % 2) * 0.02, Math.sin((k / 9) * TAU) * 0.07], r: [Math.sin((k / 9) * TAU) * 0.7, 0, -Math.cos((k / 9) * TAU) * 0.7], s: [0.03, 0.09, 0.03] });
  },
  pine(b, s) {
    // Rosewood stand, shallow dish, and the tree, which leans the way the wind used to come from.
    b.box(0.95, 0.06, 0.6, { ...WOOD[0], p: [0, 0.6, 0] });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(0.07, 0.58, 0.07, { ...WOOD[0], p: [x * 0.4, 0.29, z * 0.23] });
    b.box(0.8, 0.03, 0.46, { ...WOOD[0], p: [0, 0.16, 0] });
    b.cyl(0.36, 0.3, 0.13, 30, { c: ['#35507a', '#e4e8e2', '#6a2f22'][s], c2: ['#6f8ab8', '#ffffff', '#9a5038'][s], p: [0, 0.7, 0], s: [1.15, 1, 0.75] }).cyl(0.33, 0.33, 0.02, 28, { c: '#4a5a2e', c2: '#7a8f44', kind: 16, p: [0, 0.765, 0], s: [1.12, 1, 0.73] });
    b.add(boulder(1, 9), { c: '#7f7c72', c2: '#c4c2b4', kind: 6, p: [0.22, 0.8, 0.08], s: 0.08 });
    const trunk = new THREE.CatmullRomCurve3([[0, 0.74, 0], [-0.09, 0.9, 0.03], [0.05, 1.05, 0], [0.16, 1.18, -0.05], [0.02, 1.34, 0], [-0.05, 1.48, 0.02]].map((p) => new THREE.Vector3(...p)));
    for (let i = 0; i < 12; i++) {
      const [p, q] = [trunk.getPoint(i / 12), trunk.getPoint((i + 1) / 12)], r = 0.05 * (1 - (i / 12) * 0.72), d = q.clone().sub(p), m = p.clone().add(q).multiplyScalar(0.5);
      b.add(new THREE.CylinderGeometry(r * 0.94, r, d.length() * 1.12, 9).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())), { c: '#4a3626', c2: '#7f6248', kind: 14.5, p: [m.x, m.y, m.z] });
    }
    const pads: [number, number, number, number][] = [[0.36, 1.12, 0.02, 0.2], [-0.27, 1.16, 0.05, 0.19], [0.24, 1.36, -0.06, 0.17], [-0.24, 1.42, 0, 0.17], [-0.02, 1.58, 0.02, 0.21], [0.02, 1.26, 0.17, 0.13]];
    const col = [['#24502e', '#5f9a4a'], ['#e8a0b4', '#fff0f4'], ['#b03a22', '#f08a3a']][s];
    pads.forEach(([x, y, z, r], i) => {
      const from = trunk.getPoint([0.42, 0.3, 0.68, 0.76, 1, 0.55][i]);
      const d = new THREE.Vector3(x, y - 0.03, z).sub(from), m = from.clone().addScaledVector(d, 0.5);
      b.add(new THREE.CylinderGeometry(0.009, 0.016, d.length(), 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())), { c: '#4a3626', p: [m.x, m.y, m.z] });
      for (let k = 0; k < 34; k++) {
        const a = k * 2.4, e = Math.sqrt(k / 34) * r, q = s === 1 ? 0.024 : 0.04;
        b.add(s === 0 ? new THREE.ConeGeometry(0.03, 0.06, 5) : leaf(), { c: col[0], c2: col[1], kind: s === 1 ? 0 : 4, p: [x + Math.cos(a) * e, y + (1 - (e / r) ** 2) * r * 0.38 + (hash2(k, i) - 0.5) * 0.02, z + Math.sin(a) * e * 0.85], s: s === 0 ? 1 : [q, q * 0.6, q], r: [hash2(k, 1) - 0.5, a, hash2(k, 2) - 0.5] });
      }
    });
  },
  burner(b, s) {
    const m = [{ c: '#4f5f48', c2: '#a8874a', kind: 11 }, { c: '#7f8894', c2: '#eef3f8', kind: 11 }, { c: '#3f8f78', c2: JADE2, kind: 7 }][s];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      b.cyl(0.045, 0.028, 0.4, 10, { ...m, p: [Math.sin(a) * 0.25, 0.2, Math.cos(a) * 0.25], r: [Math.cos(a) * -0.14, 0, Math.sin(a) * 0.14] }).ball(0.06, 2, { ...m, p: [Math.sin(a) * 0.23, 0.38, Math.cos(a) * 0.23] });
    }
    b.add(new THREE.LatheGeometry([[0, 0.3], [0.2, 0.33], [0.33, 0.45], [0.35, 0.6], [0.29, 0.7], [0.34, 0.75], [0.34, 0.78], [0.26, 0.78]].map(([a, h]) => new THREE.Vector2(a, h)), 36), { ...m });
    b.add(new THREE.TorusGeometry(0.352, 0.016, 6, 40), { c: GOLD, c2: GOLD2, p: [0, 0.58, 0], r: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 12; i++) b.box(0.05, 0.06, 0.02, { c: GOLD, p: [Math.sin((i / 12) * TAU) * 0.346, 0.5, Math.cos((i / 12) * TAU) * 0.346], r: [0, (i / 12) * TAU, 0] });
    // Two dragons for handles, looking at each other over the smoke.
    for (const q of [-1, 1]) {
      const c = new THREE.CatmullRomCurve3([[0.3, 0.6, 0], [0.46, 0.66, 0], [0.47, 0.84, 0], [0.38, 0.93, 0], [0.3, 0.9, 0]].map(([x, y, z]) => new THREE.Vector3(x * q, y, z)));
      b.add(new THREE.TubeGeometry(c, 18, 0.026, 8), { c: GOLD, c2: GOLD2, kind: 11 }).ball(0.042, 2, { c: GOLD2, p: [q * 0.28, 0.91, 0], s: [1.4, 0.9, 0.9] });
      for (const z of [-1, 1]) b.add(new THREE.ConeGeometry(0.009, 0.07, 5), { c: GOLD, p: [q * 0.33, 0.965, z * 0.022], r: [0, 0, q * -0.9] });
    }
    // The lid: a mountain with holes for the smoke.
    b.add(new THREE.LatheGeometry([[0.29, 0.78], [0.27, 0.86], [0.18, 0.97], [0.07, 1.03], [0, 1.04]].map(([a, h]) => new THREE.Vector2(a, h)), 30), { ...m });
    for (let i = 0; i < 14; i++) b.add(new THREE.ConeGeometry(0.036, 0.1, 5), { ...m, p: [Math.sin(i * 2.4) * (0.25 - i * 0.015), 0.87 + i * 0.012, Math.cos(i * 2.4) * (0.25 - i * 0.015)] });
    for (let i = 0; i < 7; i++) b.ball(0.022, 1, { c: '#ff9a4a', kind: 2, p: [Math.sin((i / 7) * TAU) * 0.235, 0.9, Math.cos((i / 7) * TAU) * 0.235] });
    b.ball(0.036, 2, { c: GOLD, c2: GOLD2, p: [0, 1.07, 0] });
  },
  bed(b, s) {
    const [c, c2, rim] = [[RED, '#d06a58', GOLD], ['#26386e', '#6f8ac8', '#d8dce8'], ['#4a6a34', '#a0b868', '#c9a45a']][s];
    b.add(new THREE.LatheGeometry([[0, 0.17], [0.7, 0.18], [0.9, 0.24], [1.04, 0.33], [1.2, 0.33], [1.29, 0.2], [1.25, 0.05], [1.1, 0], [0, 0]].map(([a, h]) => new THREE.Vector2(a, h)), 48), { c, c2, kind: 12 });
    b.add(new THREE.TorusGeometry(1.27, 0.03, 6, 60), { c: rim, p: [0, 0.2, 0], r: [Math.PI / 2, 0, 0] }).add(new THREE.TorusGeometry(0.76, 0.018, 5, 48), { c: rim, p: [0, 0.2, 0], r: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 16; i++) b.ball(0.028, 1, { c: rim, p: [Math.sin((i / 16) * TAU) * 1.12, 0.35, Math.cos((i / 16) * TAU) * 1.12] });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.78;
      b.cyl(0.015, 0.05, 0.16, 8, { c: rim, p: [Math.sin(a) * 1.34, 0.1, Math.cos(a) * 1.34] }).ball(0.035, 1, { c: rim, p: [Math.sin(a) * 1.33, 0.2, Math.cos(a) * 1.33] });
    }
    // Hair, and something that was a bone.
    for (let i = 0; i < 22; i++) b.cyl(0.003, 0.002, 0.1, 3, { c: '#e8dcc4', p: [(hash2(i, 1) - 0.5) * 1.2, 0.2, (hash2(1, i) - 0.5) * 1.2], r: [1.5, i, hash2(i, 3)] });
    b.cyl(0.02, 0.02, 0.2, 8, { c: '#efe6d0', p: [0.42, 0.23, 0.3], r: [Math.PI / 2, 0, 0.8] });
    for (const q of [-1, 1]) for (const e of [-1, 1]) b.ball(0.03, 1, { c: '#efe6d0', p: [0.42 + q * 0.1 * Math.sin(0.8) + e * 0.018, 0.23, 0.3 - q * 0.1 * Math.cos(0.8) + e * 0.018] });
  },
  rack(b, s) {
    const w = WOOD[s];
    for (const x of [-1, 1]) {
      b.box(0.1, 1.5, 0.1, { ...w, p: [x * 1.25, 0.77, -0.1] }).box(0.14, 0.1, 0.8, { ...w, p: [x * 1.25, 0.05, 0] }).ball(0.075, 2, { c: EDGE[s], c2: s === 2 ? GOLD2 : undefined, p: [x * 1.25, 1.57, -0.1] });
      b.add(new THREE.TorusGeometry(0.16, 0.022, 6, 14, Math.PI / 2), { c: EDGE[s], p: [x * 1.25, 0.1, 0.12], r: [0, Math.PI / 2, 0] });
    }
    for (const [y, z] of [[1.28, -0.06], [0.62, 0.02]]) {
      b.box(2.5, 0.09, 0.07, { ...w, p: [0, y, z - 0.04] });
      // Notches lined with felt, one for each weapon.
      for (let i = 0; i < 5; i++) for (const q of [-1, 1]) b.box(0.035, 0.07, 0.12, { c: RED, c2: RED2, p: [(i - 2) * 0.46 + q * 0.055, y, z + 0.04] });
    }
    b.box(2.5, 0.06, 0.34, { ...w, kind: s === 1 ? 9.5 : w.kind, p: [0, 0.13, 0.08] }).box(2.42, 0.012, 0.28, { c: '#7a2028', c2: '#a03a3a', kind: 12, p: [0, 0.166, 0.08] });
  },
  spring(b, s) {
    const [c, c2, kind] = ([['#bfe6e0', '#effcf8', 0], ['#2f9a84', '#a8f0d8', 7.3], ['#101a44', '#3f5fb0', 7.3]] as const)[s];
    b.cyl(1.62, 1.62, 0.2, 48, { c, c2, kind, p: [0, 0.12, 0] });
    if (s === 2) for (let i = 0; i < 40; i++) b.add(new THREE.CircleGeometry(0.012 + hash2(i, 6) * 0.018, 6), { c: '#ffffff', kind: 5, p: [Math.cos(i * 2.4) * Math.sqrt(i / 40) * 1.5, 0.226, Math.sin(i * 2.4) * Math.sqrt(i / 40) * 1.5], r: [-Math.PI / 2, 0, 0] });
    for (let i = 0; i < 21; i++) {
      const a = (i / 21) * TAU, back = Math.max(0, -Math.sin(a)), k = 0.25 + hash2(i, 8) * 0.13 + back * 0.17;
      b.add(boulder(1, i), { c: '#6f6a60', c2: ['#b8b2a0', '#8fae84', '#8f96b8'][s], kind: 6, p: [Math.cos(a) * 1.74, 0.1 + back * 0.1, Math.sin(a) * 1.74], s: [k, k * (0.8 + back * 0.5), k], r: [0, i, 0] });
    }
    for (let i = 0; i < 7; i++) b.add(boulder(1, i + 30), { c: '#6f6a60', c2: '#a8a290', kind: 6, p: [(hash2(i, 1) - 0.5) * 1.2, 0.35 + hash2(i, 2) * 0.5, -1.85 - hash2(i, 3) * 0.35], s: 0.3 + hash2(i, 4) * 0.2 });
    // It comes out of a bamboo pipe, and there is a bucket for whoever wants to be polite.
    b.add(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 12).rotateX(1.25), { c: '#8fa050', c2: '#c6c97e', kind: 15, p: [0.15, 0.92, -1.55] }).cyl(0.018, 0.03, 0.68, 8, { c, c2: '#ffffff', kind: kind || 5, p: [0.15, 0.48, -1.12] });
    b.cyl(0.15, 0.12, 0.2, 16, { c: '#a8804a', c2: '#d8b478', kind: 9.5, p: [1.95, 0.1, 0.75] }).add(new THREE.TorusGeometry(0.147, 0.01, 5, 20), { c: '#4a3a2a', p: [1.95, 0.15, 0.75], r: [Math.PI / 2, 0, 0] });
    b.box(0.5, 0.05, 0.3, { c: '#e8e4da', c2: '#ffffff', p: [1.98, 0.03, 0.2], r: [0, 0.3, 0] });
  },
  gate(b, s) {
    const m = [{ c: '#cfcabb', c2: '#f4f1e6', kind: 3 }, { c: '#8c2420', c2: '#c4473a', kind: 0 }, { c: '#3f8f78', c2: JADE2, kind: 7 }][s];
    const R = 2.05, y = R + 0.32;
    b.add(new THREE.TorusGeometry(R + 0.2, 0.3, 4, 72).rotateZ(Math.PI / 4), { ...m, uv: 9, p: [0, y, 0], s: [1, 1, 1.5] });
    b.add(new THREE.TorusGeometry(R - 0.03, 0.045, 7, 80), { c: GOLD, c2: GOLD2, p: [0, y, 0.24] }).add(new THREE.TorusGeometry(R - 0.03, 0.045, 7, 80), { c: GOLD, c2: GOLD2, p: [0, y, -0.24] });
    b.add(new THREE.TorusGeometry(R + 0.44, 0.03, 6, 80), { c: GOLD, c2: GOLD2, p: [0, y, 0.2] });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      if (Math.sin(a) < -0.86) continue;
      for (const f of [-1, 1]) b.add(new THREE.TorusGeometry(0.1, 0.018, 5, 16), { c: s === 1 ? GOLD2 : s ? '#e8fff6' : '#a8a392', p: [Math.cos(a) * (R + 0.21), y + Math.sin(a) * (R + 0.21), f * 0.33] });
    }
    for (const q of [-1, 1]) {
      b.box(1.5, 0.75, 1.1, { ...m, p: [q * 1.85, 0.3, 0] }).box(1.66, 0.12, 1.24, { c: s === 1 ? GOLD : m.c, c2: m.c2, p: [q * 1.85, 0.72, 0] });
      b.add(boulder(2, 4 + q), { c: '#6f6a60', c2: '#a8a88a', kind: 6, p: [q * 2.85, 0.1, 0.2], s: 0.46 });
    }
    b.box(2.7, 0.16, 1.5, { c: '#cfcabb', c2: '#ece8da', kind: 3, p: [0, 0.03, 0] });
    // Cloud and pearl at the crown.
    b.ball(0.22, 3, { c: '#dff0ff', c2: '#ffffff', kind: 5, p: [0, y + R + 0.72, 0] });
    for (const q of [-1, 1]) for (let k = 0; k < 3; k++) b.add(new THREE.TorusGeometry(0.17 - k * 0.035, 0.05, 6, 18, Math.PI * 1.5), { c: GOLD, c2: GOLD2, p: [q * (0.32 + k * 0.27), y + R + 0.52 - k * 0.09, 0], r: [0, q > 0 ? 0 : Math.PI, 0] });
  },
};
const kept = new Map<string, THREE.BufferGeometry>();
/** A piece of furniture in one of its styles. */
export function pieceGeo(id: string, style: number) {
  const key = `${id}${style}`;
  let g = kept.get(key);
  if (!g) {
    const b = new Builder();
    MAKE[id](b, style);
    kept.set(key, (g = b.build()));
  }
  return g;
}
/** Where weapons lean in the rack. */
export const NOTCHES = [0, 1, 2, 3, 4].map((i) => [(i - 2) * 0.46, 0.18, 0.04] as const);
/** Lights that burn in some of the pieces: how high, how far they reach. */
export const GLOWS: Record<string, [y: number, r: number]> = { lamp: [1.6, 9], burner: [0.95, 4], gate: [5, 9], spring: [0.8, 6] };
/** What nobody walks through: circles as x, z and radius. The rest can be stepped on. */
export const BULK: Record<string, [number, number, number][]> = {
  table: [[-0.4, 0, 0.5], [0.4, 0, 0.5]], lamp: [[-0.42, 0, 0.2], [0.42, 0.18, 0.2]], screen: [[-0.95, 0, 0.35], [-0.32, 0, 0.35], [0.32, 0, 0.35], [0.95, 0, 0.35]], shelf: [[-0.7, 0, 0.35], [0, 0, 0.35], [0.7, 0, 0.35]],
  garden: [[0, 0, 1.4]], pine: [[0, 0, 0.55]], burner: [[0, 0, 0.42]], rack: [[-1, 0, 0.35], [-0.33, 0, 0.35], [0.33, 0, 0.35], [1, 0, 0.35]], spring: [[0, -1.75, 0.5], [-0.7, -1.7, 0.4], [0.7, -1.7, 0.4]], gate: [[-2, 0, 0.75], [2, 0, 0.75]],
};
