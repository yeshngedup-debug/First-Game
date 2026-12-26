import * as THREE from 'three';
import { TAU } from '../core/math';
import { WARM, type Site } from './architecture';
import { rimAt } from './isles';
import { COURT } from './layout';

/** How many bells hang round the court, one for each tenth of a storey but the last, which is the one that is rung below. */
const BELLS = 9;
/** Where they stand: just inside the rim, looking in. */
export const bellSpots = () => Array.from({ length: BELLS }, (_, i) => {
  const a = ((i + 0.5) / BELLS) * TAU, r = rimAt(COURT, a) - 1.1;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, a };
});

const RIBS = [[0.02, 0], [0.3, 0.02], [0.52, 0.16], [0.6, 0.42], [0.62, 0.9], [0.68, 1.28], [0.82, 1.52], [0.84, 1.6], [0.76, 1.6], [0.72, 1.5]] as const;
/** The court above the pagoda: bronze bells in frames of dark wood, and a lamp between every two. `y` is the turf under a spot. */
export function bellCourt(s: Site, y: (x: number, z: number) => number) {
  for (const { x, z, a } of bellSpots()) {
    s.at(x, y(x, z), z, -a - Math.PI / 2, () => {
      for (const q of [-1, 1]) {
        s.b.cyl(0.15, 0.19, 4.1, 10, { c: '#4a2620', kind: 9, p: [q * 1.35, 2.05, 0] }).box(0.62, 0.42, 0.72, { c: '#a8a294', kind: 3, p: [q * 1.35, 0.18, 0] });
        s.f.cyl(0.21, 0.21, 0.1, 10, { c: '#c79a4a', p: [q * 1.35, 3.72, 0] });
        s.solid(q * 1.35, 0, 0.34, 0, 4);
      }
      s.b.box(3.9, 0.26, 0.34, { c: '#4a2620', kind: 9, p: [0, 3.96, 0] }).box(4.5, 0.12, 0.62, { c: '#26343a', p: [0, 4.2, 0] }).box(3.1, 0.16, 0.2, { c: '#5a3028', kind: 9, p: [0, 3.4, 0] });
      // Struck so often that the lip has gone bright.
      const bell = new THREE.LatheGeometry(RIBS.map(([r, d]) => new THREE.Vector2(r, 1.6 - d)), 24);
      s.b.add(bell, { c: '#7f5a26', c2: '#d9ab55', p: [0, 1.55, 0] }).cyl(0.05, 0.05, 0.3, 6, { c: '#c79a4a', p: [0, 3.24, 0] });
      for (const d of [0.62, 0.72, 1.22]) s.f.add(new THREE.TorusGeometry(d < 1 ? 0.625 : 0.685, 0.022, 5, 24), { c: '#e0b866', p: [0, 3.15 - d, 0], r: [Math.PI / 2, 0, 0] });
    });
    const m = a + TAU / BELLS / 2, r = rimAt(COURT, m) - 1.4, [lx, lz] = [Math.cos(m) * r, Math.sin(m) * r];
    s.at(lx, y(lx, lz), lz, -m, () => {
      s.b.cyl(0.2, 0.3, 0.3, 8, { c: '#a8a294', kind: 3, p: [0, 0.12, 0] }).cyl(0.11, 0.13, 1.1, 8, { c: '#b4ae9e', kind: 3, p: [0, 0.75, 0] }).box(0.56, 0.12, 0.56, { c: '#a8a294', kind: 3, p: [0, 1.34, 0] });
      s.b.box(0.36, 0.36, 0.36, { c: '#ffb45a', c2: '#ffdf9a', kind: 2, p: [0, 1.58, 0] }).add(new THREE.ConeGeometry(0.52, 0.36, 4).rotateY(Math.PI / 4), { c: '#8f8a7b', kind: 3, p: [0, 1.94, 0] });
      s.lamp(0, 1.6, 0, 11, WARM);
    });
  }
}
