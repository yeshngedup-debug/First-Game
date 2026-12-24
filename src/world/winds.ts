import * as THREE from 'three';
import { hdr, U } from './materials';
import { GEYSERS, gush, UPDRAFTS } from './layout';
import type { Vent } from './puffs';

/** Whether something carries one upwards at a spot: a rising wind, or a geyser while it blows. */
export const windAt = (x: number, y: number, z: number) =>
  UPDRAFTS.some((q) => y > q.from - 2 && y < q.to && Math.hypot(x - q.x, z - q.z) < q.r) ||
  GEYSERS.some((q) => Math.abs(x - q.x) < 5 && Math.abs(z - q.z) < 5 && Math.hypot(x - q.x, z - q.z) < (q.cone ? 1.9 : 3) * q.k && y > q.y! - 1 && y < q.y! + q.high * gush(q, U.uTime.value));

/** Rising winds, made visible: two sleeves of pale streaks turning about each other, and motes that they carry up. */
export function makeWinds(ground: (x: number, z: number) => number) {
  const pos: number[] = [];
  const at: number[] = [];
  const ix: number[] = [];
  const vents: Vent[] = [];
  UPDRAFTS.forEach((q, n) => {
    const low = Math.max(q.from, ground(q.x, q.z));
    const high = q.to - low;
    [1, 0.56].forEach((f, layer) => {
      const [A, R] = [28, 14];
      const base = pos.length / 3;
      for (let j = 0; j <= R; j++)
        for (let i = 0; i <= A; i++) {
          const [a, v] = [(i / A) * Math.PI * 2, j / R];
          // Narrow at the waist, open at the top like a flower.
          const r = q.r * f * (0.86 + 0.3 * v * v + 0.18 * (1 - v) ** 3);
          pos.push(q.x + Math.cos(a) * r, low + v * high, q.z + Math.sin(a) * r);
          at.push(i / A, v * high, v, layer + n * 2);
          if (j < R && i < A) {
            const k = base + j * (A + 1) + i;
            ix.push(k, k + A + 1, k + 1, k + 1, k + A + 1, k + A + 2);
          }
        }
    });
    vents.push({ x: q.x, y: low, z: q.z, n: 26, wide: q.r * 0.8, rise: high, life: high / 15, size: [0.16, 0.1], c: '#d8fff0', a: 0.9, glow: 1.6 });
    if (low > q.from - 1 && low < 200) vents.push({ x: q.x, y: low + 0.3, z: q.z, n: 10, wide: q.r * 0.7, rise: 5, life: 2.4, size: [1.2, 3.4], c: '#eef8f4', a: 0.16, burst: -2 });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 4));
  g.setIndex(ix);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uDetail: U.uDetail, uNight: U.uNight },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec4 aAt; varying vec4 vAt; varying float vD; void main(){ vAt = aAt; vec4 mv = viewMatrix * modelMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: hdr(`uniform sampler2D uDetail; uniform float uTime, uNight; varying vec4 vAt; varying float vD; void main(){
      float turn = vAt.x + vAt.y * 0.011 - uTime * 0.09, up = vAt.y * 0.012 - uTime * 0.21;
      float a = texture2D(uDetail, vec2(turn + vAt.w * 0.31, up * 0.32)).r, b = texture2D(uDetail, vec2(turn * 3.0 + 0.4, up * 0.55 + 0.2)).r;
      float streak = smoothstep(0.55, 0.76, a * 0.62 + b * 0.42);
      float ends = smoothstep(0.0, 0.06, vAt.z) * smoothstep(1.0, 0.8, vAt.z);
      float k = streak * ends * smoothstep(3.0, 16.0, vD) * (1.0 - 0.75 * smoothstep(300.0, 1100.0, vD));
      gl_FragColor = vec4(mix(vec3(0.62, 0.9, 0.86), vec3(0.95, 1.0, 0.96), b) * k * mix(0.5, 0.34, uNight), 1.0); }`),
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'winds';
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return { mesh, vents };
}
