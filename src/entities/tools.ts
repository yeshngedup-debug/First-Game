import * as THREE from 'three';
import { TAU } from '../core/math';
import { Builder } from '../world/materials';

/** Things of everyday work, held like a sword: the fist is at the origin and the thing points up. */
const MAKE: Record<string, (b: Builder) => void> = {
  // A bundle of twigs on a long handle.
  broom(b) {
    b.cyl(0.0125, 0.015, 1.42, 6, { c: '#a4793f', c2: '#c69a58', kind: 9, p: [0, 0.33, 0] });
    b.cyl(0.03, 0.022, 0.16, 7, { c: '#7a4a24', p: [0, 1.0, 0] });
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, r = 0.012 + 0.017 * Math.sqrt(i / 26), l = 0.4 + 0.12 * ((i * 7) % 5) * 0.2, tilt = 0.1 + r * 9;
      b.cyl(0.0022, 0.0055, l, 3, { c: '#8d6a34', c2: '#d8b567', p: [Math.cos(a) * (r + tilt * l * 0.5), 1.06 + l * 0.46, Math.sin(a) * (r * 0.7 + tilt * l * 0.24)], r: [Math.sin(a) * tilt * 0.5, 0, -Math.cos(a) * tilt] });
    }
    for (const y of [1.05, 1.09]) b.add(new THREE.TorusGeometry(0.033, 0.005, 4, 10), { c: '#c23a32', p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
  },
  hoe(b) {
    b.cyl(0.014, 0.016, 1.5, 6, { c: '#8a6236', c2: '#b98c54', kind: 9, p: [0, 0.42, 0] });
    b.cyl(0.026, 0.026, 0.07, 7, { c: '#3a3f44', p: [0, 1.12, 0] });
    // The iron stands square to the handle, on the side away from the man.
    b.box(0.15, 0.016, 0.24, { c: '#4c5258', c2: '#aeb8bd', p: [0, 1.115, -0.12], r: [0.24, 0, 0] });
  },
  ladle(b) {
    b.cyl(0.008, 0.01, 0.5, 5, { c: '#8a6236', c2: '#b98c54', kind: 9, p: [0, 0.14, 0] });
    b.add(new THREE.SphereGeometry(0.052, 10, 6, 0, TAU, Math.PI / 2, Math.PI / 2), { c: '#a88450', c2: '#d8b77c', p: [0, 0.42, 0.03] });
  },
  // Held round its foot between the fingers.
  cup(b) {
    b.add(new THREE.LatheGeometry([[0.012, 0], [0.02, 0.004], [0.021, 0.012], [0.034, 0.026], [0.043, 0.05], [0.046, 0.07], [0.042, 0.069], [0.032, 0.03], [0.001, 0.02]].map(([x, y]) => new THREE.Vector2(x, y)), 14), { c: '#dfe9e4', c2: '#ffffff', p: [0, 0.028, 0] });
    b.add(new THREE.CircleGeometry(0.039, 12).rotateX(-Math.PI / 2), { c: '#a9782e', p: [0, 0.086, 0] });
    b.add(new THREE.TorusGeometry(0.0445, 0.0016, 4, 16).rotateX(Math.PI / 2), { c: '#3f7f98', p: [0, 0.09, 0] });
  },
  // Oiled paper on split bamboo.
  parasol(b) {
    b.cyl(0.009, 0.011, 1.12, 6, { c: '#7a5230', c2: '#a97c4a', kind: 9, p: [0, 0.36, 0] });
    const n = 20, rows: [number, number][] = [[0.02, 0.93], [0.2, 0.885], [0.42, 0.8], [0.62, 0.69]];
    const tint = ['#f3d9b0', '#e9a39a', '#d9685e'];
    for (let j = 0; j < 3; j++) {
      const [r0, y0] = rows[j], [r1, y1] = rows[j + 1];
      for (const under of [0, 1]) {
        const g = new THREE.BufferGeometry();
        const at: number[] = [];
        for (let i = 0; i < n; i++) {
          const [a, c] = [(i / n) * TAU, ((i + 1) / n) * TAU];
          const q = (r: number, y: number, t: number) => [Math.cos(t) * r, y - under * 0.008, Math.sin(t) * r];
          const [A, B, C, D] = [q(r0, y0, a), q(r1, y1, a), q(r1, y1, c), q(r0, y0, c)];
          at.push(...(under ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C]));
        }
        g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
        g.computeVertexNormals();
        b.add(g, { c: tint[j], c2: tint[j], kind: under ? 0 : 13 });
      }
    }
    for (let i = 0; i < n; i += 2) {
      const a = (i / n) * TAU;
      b.cyl(0.0022, 0.003, 0.5, 3, { c: '#8a6236', p: [Math.cos(a) * 0.225, 0.73, Math.sin(a) * 0.225], r: [Math.sin(a) * 1.05, 0, -Math.cos(a) * 1.05] });
    }
    b.ball(0.018, 0, { c: '#7a5230', p: [0, 0.945, 0] });
  },
  pole(b) {
    b.cyl(0.018, 0.021, 4.3, 7, { c: '#8f8a4e', c2: '#c2b872', kind: 9, p: [0, 1.0, 0] });
    for (let i = 0; i < 10; i++) b.add(new THREE.TorusGeometry(0.0205, 0.0028, 3, 8), { c: '#7a713a', p: [0, -1.05 + i * 0.45, 0], r: [Math.PI / 2, 0, 0] });
  },
  rod(b) {
    b.cyl(0.003, 0.012, 2.7, 5, { c: '#8a7a3e', c2: '#cdbb74', kind: 9, p: [0, 1.12, 0] });
    b.cyl(0.014, 0.014, 0.2, 7, { c: '#5a3a24', p: [0, -0.02, 0] });
  },
};
export const isTool = (kind: string) => kind in MAKE;
export function toolGeo(kind: string) {
  const b = new Builder();
  MAKE[kind](b);
  return b.build();
}

/** What people carry without holding it: a pole over the shoulder with a basket at either end, or a basket on the arm. Seen from the person. */
export function loadGeo(kind: 'yoke' | 'basket', hue: number) {
  const b = new Builder();
  const greens = [['#5d8a34', '#a6cf5a'], ['#c8602c', '#f2a24a'], ['#c9b23c', '#f3e08a'], ['#8a2f3c', '#d8606a']][hue % 4];
  const basket = (x: number, y: number, z: number, r: number) => {
    b.add(new THREE.CylinderGeometry(r, r * 0.74, r * 0.95, 16, 3, true), { c: '#8a6430', c2: '#d6ad66', p: [x, y, z], kind: 9 });
    b.add(new THREE.CylinderGeometry(r * 0.94, r * 0.7, r * 0.9, 16, 1, true).scale(-1, 1, 1), { c: '#5a3f1e', p: [x, y, z] });
    b.add(new THREE.CircleGeometry(r * 0.74, 14).rotateX(Math.PI / 2), { c: '#6d4d24', p: [x, y - r * 0.47, z] });
    b.add(new THREE.TorusGeometry(r, r * 0.055, 5, 20).rotateX(Math.PI / 2), { c: '#b98c48', p: [x, y + r * 0.47, z] });
    b.add(new THREE.TorusGeometry(r * 0.88, r * 0.035, 4, 18).rotateX(Math.PI / 2), { c: '#a87c3c', p: [x, y, z] });
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, q = r * 0.72 * Math.sqrt(i / 11);
      b.ball(r * (0.24 + 0.05 * (i % 3)), 1, { c: greens[0], c2: greens[1], p: [x + Math.cos(a) * q, y + r * (0.46 - 0.16 * (q / r)), z + Math.sin(a) * q], s: [1, 0.85, 1] });
    }
  };
  if (kind === 'yoke') {
    // The pole bows under its load.
    const curve = new THREE.CatmullRomCurve3([-0.92, -0.5, 0, 0.5, 0.92].map((z) => new THREE.Vector3(0, -0.085 * (z / 0.92) ** 2, z)));
    b.add(new THREE.TubeGeometry(curve, 16, 0.0165, 6), { c: '#9a7a3c', c2: '#d8b96c', kind: 9 });
    for (const s of [-1, 1]) {
      const z = s * 0.87;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.78, x1 = Math.cos(a) * 0.2, z1 = Math.sin(a) * 0.2;
        const long = Math.hypot(0.62, 0.2);
        b.cyl(0.004, 0.004, long, 3, { c: '#c9ab74', p: [x1 / 2, -0.085 - 0.31, z + z1 / 2], r: [-Math.atan2(z1, 0.62), 0, Math.atan2(x1, 0.62)] });
      }
      basket(0, -0.8, z, 0.215);
    }
  } else {
    basket(0, 0, 0, 0.15);
    b.add(new THREE.TorusGeometry(0.145, 0.01, 5, 14, Math.PI), { c: '#b98c48', p: [0, 0.07, 0] });
  }
  return b.build();
}
