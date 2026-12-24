import * as THREE from 'three';
import { GLSL_WIND, inject, patch } from './materials';

/** Cloth on an arm: how far from the end of it the cloth begins, its width and its drop, in metres. */
export interface Cloth {
  in: number;
  w: number;
  h: number;
}

/** The cloth itself, cut to a swallow's tail that is `tail` metres deep. */
export function drape({ in: from, w, h }: Cloth, tail: number, across = 8, down = 26) {
  const g = new THREE.PlaneGeometry(w, h, across, down);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) p.setXY(i, from + uv.getX(i) * w, -(1 - uv.getY(i)) * (h - tail * (1 - Math.abs(uv.getX(i) * 2 - 1))));
  g.computeBoundingSphere();
  return g;
}

/** Silk in the wind: all of it is carried a little to leeward, and waves run down it to the tail. */
export function clothMat(map: THREE.Texture, { w, h }: Cloth) {
  // Short cloth does not swing as far as a long banner, but quicker.
  const k = h / 5.2;
  const f = (v: number) => v.toFixed(4);
  return patch(new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.66 }), `banner${h}`, (s) => {
    s.vertexShader = inject(s.vertexShader, 'common', `uniform float uTime; vec3 gP, gN;${GLSL_WIND}
      void wave(){
        float down = 1.0 - uv.y;
        vec3 o = modelMatrix[3].xyz;
        float g = 0.25 + 0.75 * gust(o.xz), k = down * (0.3 + 0.7 * down);
        vec2 lee = (vec3(WIND.x, 0.0, WIND.y) * mat3(modelMatrix)).xz;
        float p = uTime * (1.5 + g * 0.9) * ${f(1 / Math.sqrt(k))} - down * 5.4 - uv.x * 1.5 + dot(o.xz, vec2(0.7, 0.4)), q = p * 1.9 + uv.x * 2.6;
        gP = position;
        gP.xz += lee * k * g * vec2(${f(0.35 * k)}, ${f(1.1 * k)});
        gP.z += (sin(p) * ${f(0.19 * k)} + sin(q) * ${f(0.05 * k)}) * k * (0.5 + g);
        gP.y += down * k * g * ${f(0.3 * k)};
        float dz = (cos(p) * ${f((0.19 * 5.4 * k) / h)} + cos(q) * ${f((0.05 * 10.3 * k) / h)}) * k * (0.5 + g);
        float dx = (-cos(p) * ${f((0.19 * 1.5 * k) / w)} + cos(q) * ${f((0.05 * 5.4 * k) / w)}) * k * (0.5 + g);
        gN = normalize(vec3(-dx, -dz, 1.0));
      }`);
    s.vertexShader = inject(s.vertexShader.replace('#include <beginnormal_vertex>', 'wave(); vec3 objectNormal = gN;'), 'begin_vertex', 'transformed = gP;');
    // The words read the right way round on both sides.
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, gl_FrontFacing ? vMapUv : vec2(1.0 - vMapUv.x, vMapUv.y));');
  });
}
