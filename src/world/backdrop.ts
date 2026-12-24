import * as THREE from 'three';
import { clamp, Rng, smooth, TAU } from '../core/math';
import { CELL, N, type Heightfield } from './heightfield';
import { HALF } from './layout';
import { GLSL_SKIN, inject, page, patch } from './materials';

/** Stretches of the real ranges that are copied: middle, bearing of the crest, length and breadth. */
const CUTS: [number, number, number, number, number][] = [
  [2290, 1540, -0.95, 1300, 900],
  [-1600, 2215, 0.2, 1350, 860],
  [-1170, -1060, -0.72, 1250, 760],
  [1290, 1080, -0.72, 1100, 700],
  [-2030, -1700, -0.75, 1300, 880],
];
/** Rings they stand in, in metres from the middle of the world: how many, how far, and how much larger than life. */
const RINGS: [number, number, number][] = [
  [11, 3500, 1.05],
  [12, 4250, 1.45],
  [13, 5150, 1.95],
  [13, 6250, 2.5],
];
const STEP = 14;

/**
 * Range behind range, out in the sea of clouds where nobody can go, as on a painted scroll. They are pieces of the world's own
 * mountains, turned and enlarged, so they are as finely worn as the ones nearby.
 */
export function backdrop(hf: Heightfield) {
  const g = new THREE.Group();
  g.name = 'backdrop';
  // Bare stone with its beds and clefts, blown up to the size of a mountain.
  const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 'backdrop', (s) => {
    s.vertexShader = inject(s.vertexShader, 'common', 'varying vec3 vK, vKN;');
    s.vertexShader = inject(s.vertexShader, 'begin_vertex', 'mat4 kM = modelMatrix * instanceMatrix; vK = (kM * vec4(position, 1.0)).xyz; vKN = normalize(mat3(kM) * normal);');
    s.fragmentShader = inject(s.fragmentShader, 'common', `varying vec3 vK, vKN; vec3 kWay;\n${GLSL_SKIN}`);
    s.fragmentShader = inject(s.fragmentShader, 'color_fragment', `vec3 kn = normalize(vKN); Worn w1 = wornBy(${page('cliff')}, vK, kn, 150.0), w2 = wornBy(${page('cliff')}, vK + 40.0, kn, 47.0);
      diffuseColor.rgb *= mix(vec3(1.0), w1.c, 0.8) * mix(vec3(1.0), w2.c, 0.6); kWay = w1.way * 1.3 + w2.way * 0.8;`);
    s.fragmentShader = inject(s.fragmentShader, 'normal_fragment_begin', 'normal = normalize((viewMatrix * vec4(normalize(kn + kWay), 0.0)).xyz);');
  });
  const shapes = CUTS.map(([x, z, turn, long, deep]) => cut(hf, x, z, turn, long, deep));
  const spots = shapes.map(() => [] as THREE.Matrix4[]);
  const rng = new Rng(61);
  const o = new THREE.Object3D();
  RINGS.forEach(([n, far, big], r) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5 * (r % 2) + rng.range(-0.24, 0.24)) / n) * TAU;
      const d = far * rng.range(0.94, 1.07);
      const s = big * rng.range(0.82, 1.2);
      o.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
      // They lie across the line of sight, now and then at a slant, either face forward.
      o.rotation.y = -a + Math.PI / 2 + rng.range(-0.35, 0.35) + (rng.chance(0.5) ? Math.PI : 0);
      // One in four stands head and shoulders above its fellows.
      o.scale.set(s * rng.range(0.95, 1.3), s * (rng.chance(0.27) ? rng.range(1.15, 1.45) : rng.range(0.7, 1)), s);
      o.updateMatrix();
      spots[(i * 2 + r) % shapes.length].push(o.matrix.clone());
    }
  });
  shapes.forEach((geo, k) => {
    const m = new THREE.InstancedMesh(geo, mat, spots[k].length);
    spots[k].forEach((q, i) => m.setMatrixAt(i, q));
    m.computeBoundingSphere();
    m.receiveShadow = true;
    m.frustumCulled = false;
    g.add(m);
  });
  return g;
}

/** One stretch of mountains lifted out of the land, its rim drowned in cloud. */
function cut(hf: Heightfield, cx: number, cz: number, turn: number, long: number, deep: number) {
  const [w, d] = [Math.round(long / STEP), Math.round(deep / STEP)];
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const pos = new Float32Array((w + 1) * (d + 1) * 3);
  const col = new Float32Array(pos.length);
  const tint = new THREE.Color();
  const ix: number[] = [];
  for (let j = 0; j <= d; j++)
    for (let i = 0; i <= w; i++) {
      const [u, v] = [(i / w) * 2 - 1, (j / d) * 2 - 1];
      const [lx, lz] = [(u * long) / 2, (v * deep) / 2];
      const [x, z] = [cx + lx * c - lz * s, cz + lx * s + lz * c];
      const k = (j * (w + 1) + i) * 3;
      // Full height in the middle, gone at the rim.
      const keep = smooth(1, 0.52, Math.pow(Math.pow(Math.abs(u), 3) + Math.pow(Math.abs(v), 3), 1 / 3));
      pos[k] = lx;
      pos[k + 1] = (Math.max(30, hf.at(x, z)) + 60) * keep - 90;
      pos[k + 2] = lz;
      const q = (clamp(Math.round((z + HALF) / CELL), 0, N - 1) * N + clamp(Math.round((x + HALF) / CELL), 0, N - 1)) * 4;
      tint.setRGB(hf.color[q] / 255, hf.color[q + 1] / 255, hf.color[q + 2] / 255, THREE.SRGBColorSpace);
      col.set([tint.r, tint.g, tint.b], k);
      if (i < w && j < d) {
        const a = j * (w + 1) + i;
        ix.push(a, a + w + 1, a + 1, a + 1, a + w + 1, a + w + 2);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}
