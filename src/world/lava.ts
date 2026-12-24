import * as THREE from 'three';
import { clamp } from '../core/math';
import { LIGHTS, type Lamp } from './architecture';
import type { Heightfield } from './heightfield';
import { LAVAS, NINEFIRES, VOLCANO } from './layout';
import { GLSL_FOG, GLSL_TERRAIN, U } from './materials';
import type { Vent } from './puffs';

/**
 * Molten rock on the move: rivers that run down from the craters and the lakes they feed. A river is a net laid along its bed; the
 * crust on it is carried downstream, faster in the middle than at the banks and fastest over the falls, and breaks up as it goes.
 */
export function makeLava(hf: Heightfield) {
  const pos: number[] = [];
  const at: number[] = [];
  const how: number[] = [];
  const idx: number[] = [];
  const vents: Vent[] = [];
  const lamps: Lamp[] = [];
  const COLS = 10;
  hf.flows.forEach(({ w, line }, n) => {
    const base = pos.length / 3;
    const wide = w + 2.2;
    let run = n * 317;
    const all = line.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - line[i - 1][0], p[2] - line[i - 1][2]) : 0), 0);
    let gone = 0;
    line.forEach((p, i) => {
      const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
      const flat = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      const steep = clamp((a[1] - b[1]) / flat, 0, 2.5);
      const [dx, dz] = [(b[0] - a[0]) / flat, (b[2] - a[2]) / flat];
      if (i) {
        const q = line[i - 1];
        const step = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        run += step;
        gone += Math.hypot(p[0] - q[0], p[2] - q[2]);
      }
      const k = gone / all;
      for (let c = 0; c <= COLS; c++) {
        const u = (c / COLS) * 2 - 1;
        // Thick stuff: it stands higher in the middle.
        pos.push(p[0] - dz * u * wide, p[1] + 0.28 * (1 - u * u) - 0.06, p[2] + dx * u * wide);
        at.push(u * wide, run, 1.5 + steep * 7, k);
        how.push(wide, 0, dx, dz);
        if (i && c < COLS) {
          const q = base + i * (COLS + 1) + c;
          idx.push(q - COLS - 1, q, q - COLS, q - COLS, q, q + 1);
        }
      }
      if (i % 7 === 3) {
        lamps.push({ x: p[0], y: p[1] + 2.4, z: p[2], r: 20 + w * 2, c: LIGHTS.fire });
        vents.push({ x: p[0], y: p[1] + 0.3, z: p[2], n: 7, wide: w * 0.8, rise: 16, life: 4.5, size: [0.16, 0.05], c: '#ff8b3a', a: 1, drift: 7, burst: 2, glow: 5 });
        if (steep > 0.3) vents.push({ x: p[0], y: p[1] + 0.6, z: p[2], n: 8, wide: w * 0.7, rise: 15, life: 6, size: [2.2, 8], c: '#8b7d78', a: 0.2, drift: 10 });
      }
    });
  });
  for (const q of LAVAS) {
    const base = pos.length / 3;
    const [A, R] = [72, 14];
    const far = q.r + 10;
    for (let j = 0; j <= R; j++)
      for (let i = 0; i <= A; i++) {
        const a = (i / A) * Math.PI * 2;
        const d = (j / R) * far;
        pos.push(q.x + Math.cos(a) * d, q.level, q.z + Math.sin(a) * d);
        at.push(0, 0, 0.8, 0.45);
        how.push(far, 1, 0, 0);
        if (j < R && i < A) {
          const k = base + j * (A + 1) + i;
          idx.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1);
        }
      }
    const crater = [VOLCANO, NINEFIRES].some((m) => m.x === q.x && m.z === q.z);
    vents.push({ x: q.x, y: q.level + 0.4, z: q.z, n: Math.round(q.r * 0.9), wide: q.r * 0.85, rise: 34, life: 7, size: [0.24, 0.06], c: '#ff9340', a: 1, drift: 14, burst: 5, glow: 6 });
    vents.push({ x: q.x, y: q.level + 3, z: q.z, n: Math.round(q.r * 0.55), wide: q.r * 0.7, rise: crater ? 150 : 46, life: crater ? 26 : 13, size: crater ? [14, 62] : [6, 24], c: crater ? '#8d8078' : '#a4948c', a: crater ? 0.5 : 0.2, drift: crater ? 95 : 24, burst: q.r * 0.2 });
    // The fire below lights the root of the column.
    if (crater) vents.push({ x: q.x, y: q.level + 2, z: q.z, n: 26, wide: q.r * 0.5, rise: 46, life: 11, size: [11, 30], c: '#d8703e', a: 0.17, drift: 16, burst: q.r * 0.1 });
    for (let i = 0; i < Math.max(3, q.r / 14); i++) lamps.push({ x: q.x + Math.cos(i * 2.4) * q.r * 0.66, y: q.level + 3, z: q.z + Math.sin(i * 2.4) * q.r * 0.66, r: 34, c: LIGHTS.fire });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 4));
  g.setAttribute('aHow', new THREE.Float32BufferAttribute(how, 4));
  g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: U as unknown as Record<string, THREE.IUniform>,
    side: THREE.DoubleSide,
    vertexShader: 'attribute vec4 aAt, aHow; varying vec4 vAt, vHow; varying vec3 vW; void main(){ vAt = aAt; vHow = aHow; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${GLSL_FOG}\n${GLSL_TERRAIN}
      uniform sampler2D uDetail; uniform float uTime, uNight; varying vec4 vAt, vHow; varying vec3 vW;
      // How whole the crust is at a spot: plates with ragged seams, and a skin of smaller cracks.
      vec2 crust(vec2 p){
        float w1 = texture2D(uDetail, p * 0.31 + 0.2).r - 0.5;
        float a = texture2D(uDetail, p * 0.055 + w1 * 0.02).a, b = texture2D(uDetail, p.yx * 0.17 + 0.37).a;
        return vec2(smoothstep(0.02, 0.36, a + w1 * 0.16), smoothstep(0.0, 0.3, b));
      }
      void main(){
        float depth = vW.y - terrainH(vW.xz);
        if (depth < 0.0) discard;
        bool lake = vHow.y > 0.5;
        vec3 dir = vW - cameraPosition; float dist = length(dir);
        // Two copies of the pattern, each carried a while and then laid down afresh while the other shows: so it can shear for ever.
        float T = 9.0, c1 = fract(uTime / T), c2 = fract(uTime / T + 0.5), k1 = 1.0 - abs(c1 * 2.0 - 1.0);
        vec2 q, v1, v2;
        if (lake) {
          vec2 s = vec2(texture2D(uDetail, vW.xz * 0.006 + uTime * 0.0007).r, texture2D(uDetail, vW.zx * 0.006 + 0.4 - uTime * 0.0006).g) - 0.5;
          q = vW.xz; v1 = s * 3.4; v2 = v1;
        } else {
          float mid = 1.0 - pow(abs(vAt.x) / vHow.x, 2.0) * 0.85;
          q = vAt.xy; v1 = vec2(0.0, vAt.z * mid); v2 = v1;
        }
        vec2 a = crust(q - v1 * (c1 - 0.5) * T), b = crust(q + 31.7 - v2 * (c2 - 0.5) * T);
        vec2 plate = mix(b, a, k1);
        float fast = lake ? 0.0 : smoothstep(2.6, 9.0, vAt.z);
        // It skins over as it cools: least at the crater and over the falls, most along the banks.
        float cool = clamp(mix(0.55, 0.95, vAt.w) - fast * 0.75, 0.0, 1.0);
        float bank = lake ? smoothstep(2.6, 0.3, depth) : smoothstep(0.62, 0.95, abs(vAt.x) / vHow.x);
        float hard = clamp(plate.x * mix(cool, 1.0, bank * 0.8) * mix(0.82, 1.0, plate.y), 0.0, 1.0);
        float surge = 0.72 + 0.5 * texture2D(uDetail, q * 0.012 - vec2(0.0, uTime * 0.02)).g;
        vec3 melt = mix(vec3(2.1, 0.32, 0.03), vec3(6.2, 2.5, 0.42), smoothstep(0.75, 0.05, plate.x) * surge + fast * 0.35);
        // The crust itself: near black, with the day on its ridges and a dull red from within.
        vec3 px = dFdx(vW), py = dFdy(vW);
        float hx = dFdx(plate.x + plate.y * 0.3), hy = dFdy(plate.x + plate.y * 0.3);
        vec3 n = normalize(vec3(0.0, 1.0, 0.0) - (cross(py, vec3(0.0, 1.0, 0.0)) * hx + cross(vec3(0.0, 1.0, 0.0), px) * hy) / max(1e-4, dot(cross(px, py), cross(px, py))) * length(cross(px, py)) * 0.5 * (1.0 - smoothstep(40.0, 160.0, dist)));
        float day = 1.0 - uNight * 0.85;
        vec3 rock = vec3(0.034, 0.027, 0.027) * (0.5 + 1.2 * max(dot(n, uSunDir), 0.0) * day + 0.5 * day) + vec3(0.32, 0.035, 0.006) * (1.0 - plate.y) * 0.7;
        vec3 c = mix(melt, rock, smoothstep(0.3, 0.72, hard));
        // A bright seam where it eats at its banks.
        c += vec3(3.2, 0.8, 0.09) * smoothstep(0.5, 0.0, depth) * (0.5 + 0.5 * surge);
        gl_FragColor = vec4(applyFog(c, dir), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'lava';
  mesh.frustumCulled = false;
  return { mesh, vents, lamps };
}
