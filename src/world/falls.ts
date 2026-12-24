import * as THREE from 'three';
import { hash2 } from '../core/math';
import { GLSL_FOG, U } from './materials';
import type { Vent } from './puffs';

/** Water going over an edge. */
export interface Fall {
  /** The middle of the lip. */
  x: number;
  y: number;
  z: number;
  /** The way it leaps, as a turn: 0 is +z, a quarter turn is +x. */
  way: number;
  wide: number;
  drop: number;
  /** Metres a second at the lip: how far it leaps out. */
  dash?: number;
  /** It never lands: it frays into cloud on the way down. */
  fray?: boolean;
}
/** Things this big fall slowly to the eye: metres a second, gained each second. */
const PULL = 6.5;

/**
 * Waterfalls as three veils, one behind the other, each following the curve that thrown water takes. The streaks are laid out by how
 * long the water has been falling, not by how far, so they draw out as it gathers speed.
 */
export function makeFalls(list: Fall[]) {
  const pos: number[] = [];
  const at: number[] = [];
  const how: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const COLS = 8;
  list.forEach((f, n) => {
    const [sx, sz] = [Math.cos(f.way), -Math.sin(f.way)];
    const [ox, oz] = [Math.sin(f.way), Math.cos(f.way)];
    const dash = f.dash ?? 3;
    const last = Math.sqrt((2 * f.drop) / PULL);
    const rows = Math.max(8, Math.min(40, Math.round(f.drop / 4)));
    for (let layer = 0; layer < 3; layer++) {
      const base = pos.length / 3;
      const v = dash * (1 + layer * 0.22);
      for (let j = 0; j <= rows; j++) {
        // A little before the lip the sheet still lies flat, so it joins the river.
        const t = (j / rows) * last;
        const h = 0.5 * PULL * t * t;
        const out = j ? v * t : -1.6;
        for (let i = 0; i <= COLS; i++) {
          const u = i / COLS;
          const s = (u - 0.5) * f.wide * (1 + layer * 0.06) * (1 + 0.16 * (h / f.drop) * (1 + layer * 0.4));
          const bend = (hash2(i + n * 31, layer + 5) - 0.5) * Math.min(2.2, f.wide * 0.09) * Math.min(1, t * 1.4) + layer * 0.28;
          const d = out + bend;
          pos.push(f.x + sx * s + ox * d, f.y - h + (j ? 0.05 : 0.08), f.z + sz * s + oz * d);
          at.push(u, t, h, last);
          how.push(layer, f.wide, f.fray ? 1 : 0, hash2(n, 77));
          nor.push(ox, 0.25, oz);
          if (j < rows && i < COLS) {
            const k = base + j * (COLS + 1) + i;
            idx.push(k, k + COLS + 1, k + 1, k + 1, k + COLS + 1, k + COLS + 2);
          }
        }
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 4));
  g.setAttribute('aHow', new THREE.Float32BufferAttribute(how, 4));
  g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: U as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: 'attribute vec4 aAt, aHow; varying vec4 vAt, vHow; varying vec3 vW, vN; void main(){ vAt = aAt; vHow = aHow; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${GLSL_FOG}
      uniform sampler2D uDetail; uniform float uTime, uNight; varying vec4 vAt, vHow; varying vec3 vW, vN;
      void main(){
        float u = vAt.x, t = vAt.y, k = vAt.z / max(0.1, vAt.w * vAt.w * ${(PULL / 2).toFixed(2)});
        float m = (u - 0.5) * vHow.y, layer = vHow.x, seed = vHow.w * 9.0 + layer * 0.37;
        float run = t - uTime;
        // Long threads, broad tongues that surge, and fine spray.
        float thread = texture2D(uDetail, vec2(m * 0.085 + seed, run * 0.05)).r;
        float tongue = texture2D(uDetail, vec2(m * 0.021 + seed * 2.0, run * 0.085)).g;
        float fine = texture2D(uDetail, vec2(m * 0.24 + seed, run * 0.13)).r;
        float body = thread * 0.5 + tongue * 0.34 + fine * 0.24;
        float edge = smoothstep(0.0, 0.16, u + (thread - 0.5) * 0.12) * smoothstep(1.0, 0.84, u + (thread - 0.5) * 0.12);
        // Whole at the lip, torn into strands lower down.
        float need = mix(0.12, layer < 0.5 ? 0.42 : 0.5, smoothstep(0.0, 0.5, k)) + layer * 0.05;
        float a = smoothstep(need, need + 0.22, body) * edge * mix(0.96, 0.72, layer * 0.5);
        a *= mix(1.0, 1.0 - smoothstep(0.35, 1.0, k), vHow.z) * (1.0 - 0.3 * smoothstep(0.9, 1.0, k));
        if (a < 0.01) discard;
        float day = 1.0 - uNight * 0.72;
        float sun = 0.5 + 0.5 * dot(normalize(vN), uSunDir);
        vec3 glassy = mix(vec3(0.42, 0.68, 0.7), vec3(0.62, 0.84, 0.86), body);
        vec3 foam = mix(uHorizon, vec3(1.0), 0.66) * (0.78 + 0.3 * sun);
        vec3 c = mix(glassy, foam, clamp(smoothstep(0.02, 0.3, k) * 0.6 + smoothstep(0.45, 0.75, body) * 0.7, 0.0, 1.0)) * day;
        vec3 dir = vW - cameraPosition;
        gl_FragColor = vec4(applyFog(toLin(c), dir), a);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'falls';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

/** The mist that stands about a fall: at its foot, or all down its length if it never lands. */
export function spray(f: Fall): Vent[] {
  const last = Math.sqrt((2 * f.drop) / PULL);
  const out = (f.dash ?? 3) * last;
  const [ox, oz] = [Math.sin(f.way), Math.cos(f.way)];
  const big = Math.min(30, 4 + f.drop * 0.09 + f.wide * 0.4);
  const at = (k: number) => ({ x: f.x + ox * out * Math.sqrt(k), y: f.y - f.drop * k, z: f.z + oz * out * Math.sqrt(k) });
  if (f.fray) return [0.5, 0.75, 1].map((k, i) => ({ ...at(k), n: 9, wide: f.wide * (0.5 + i * 0.3), tall: f.drop * 0.12, rise: -f.drop * 0.12, life: 7 + i * 2, size: [big * 0.4, big * (0.9 + i * 0.3)], c: '#eef6fa', a: 0.3 - i * 0.06, drift: 9 + i * 7 }));
  return [
    { ...at(1), y: f.y - f.drop + 1, n: Math.round(16 + f.wide * 0.8), wide: f.wide * 0.7, long: 1.2, way: f.way, rise: big * 0.7, life: 6, size: [big * 0.3, big * 0.95], c: '#f2f8fa', a: 0.42, drift: big * 0.4, burst: big * 0.55 },
    { ...at(1), y: f.y - f.drop + 0.6, n: Math.round(14 + f.wide), wide: f.wide * 0.55, long: 1.1, way: f.way, rise: big * 0.22, life: 2.2, size: [big * 0.12, big * 0.34], c: '#ffffff', a: 0.7, burst: big * 0.3 },
  ];
}
