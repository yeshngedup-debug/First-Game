import * as THREE from 'three';
import { hash2 } from '../core/math';
import { GLSL_FOG, GLSL_TERRAIN, U } from './materials';

/** A place that gives off mist, steam, smoke, cloud or sparks for as long as the world turns. */
export interface Vent {
  x: number;
  y: number;
  z: number;
  /** How many puffs are in the air at once. */
  n: number;
  /** Where they are born: metres to each side, and up and down. */
  wide: number;
  tall?: number;
  /** For places that are long rather than round: the way they run, and how much longer. */
  way?: number;
  long?: number;
  /** Metres each climbs in its life, and seconds that life lasts. */
  rise: number;
  life: number;
  /** Size at first and at last. */
  size: [number, number];
  c: string;
  /** How thick it is at its thickest. */
  a: number;
  /** Metres the wind carries it. */
  drift?: number;
  /** It swirls outwards from the middle by this many metres. */
  burst?: number;
  /** Gives off light of its own, this many times as strong: sparks and fire. Such puffs are small and sharp. */
  glow?: number;
  /** Rises and rests by turns: seconds from one breath to the next. */
  beat?: number;
}

/**
 * Soft billboards that the graphics card moves by itself: each knows where it was born, how it travels and when, and the
 * shader works out the rest from the clock. All that smokes, steams or drifts in the world is one single draw.
 */
export class Puffs {
  mesh: THREE.Mesh;
  private g = new THREE.InstancedBufferGeometry();
  private sets = new Map<string, Vent[]>();
  constructor() {
    const { g } = this;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const mat = new THREE.ShaderMaterial({
      uniforms: U as unknown as Record<string, THREE.IUniform>,
      transparent: true,
      depthWrite: false,
      // Colour is laid on ready mixed, so that sparks can add light while mist covers.
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 iAt, iGo, iLook, iWay; uniform float uTime;
        varying vec4 vC; varying vec3 vW; varying vec2 vQ; varying vec3 vK;
        const vec2 WIND = vec2(0.86, 0.51);
        void main(){
          float seed = iAt.w, life = iGo.y, beat = iWay.w;
          float clock = uTime / life + seed, t = fract(clock), turn = floor(clock);
          vec3 r = fract(sin(vec3(turn * 1.7 + seed * 91.7, turn * 2.9 + seed * 37.1, turn * 4.3 + seed * 11.9)) * 43758.5453) - 0.5;
          float glow = iWay.z;
          vec3 c = iAt.xyz + vec3(0.0, iGo.x * (glow > 0.0 ? t : 1.0 - (1.0 - t) * (1.0 - t)), 0.0);
          c.xz += WIND * iWay.x * t * t + normalize(r.xz + 1e-3) * iWay.y * (1.0 - (1.0 - t) * (1.0 - t));
          c.xz += vec2(sin(uTime * 0.7 + seed * 40.0), cos(uTime * 0.6 + seed * 23.0)) * iGo.z * 0.35 * t;
          float size = mix(iGo.z, iGo.w, t);
          float a = iLook.a * smoothstep(0.0, 0.16, t) * (1.0 - smoothstep(0.5, 1.0, t));
          if (beat > 0.0) { float b = fract(uTime / beat); a *= smoothstep(0.0, 0.05, b) * smoothstep(0.42, 0.2, b); }
          // No wall of white when the eye stands inside one.
          vec4 mv = viewMatrix * vec4(c, 1.0);
          float d = -mv.z;
          a *= glow > 0.0 ? smoothstep(0.4, 1.6, d) : smoothstep(size * 0.25, size * 0.9 + 2.0, d);
          if (a < 0.003 || d < -size) { gl_Position = vec4(0.0, 0.0, 9.0, 1.0); vC = vec4(0.0); vW = c; vQ = vec2(9.0); vK = vec3(0.0); return; }
          float spin = seed * 6.283 + t * (seed - 0.5) * 1.6; float s = sin(spin), k = cos(spin);
          vec2 q = mat2(k, s, -s, k) * position.xy;
          mv.xy += q * size;
          vW = (inverse(viewMatrix) * mv).xyz;
          vQ = position.xy; vC = vec4(iLook.rgb, a); vK = vec3(seed, glow, size);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `${GLSL_FOG}\n${GLSL_TERRAIN}
        uniform sampler2D uDetail; uniform float uTime, uNight; varying vec4 vC; varying vec3 vW, vK; varying vec2 vQ;
        void main(){
          float r = dot(vQ, vQ);
          if (r > 1.0) discard;
          vec3 dir = vW - cameraPosition;
          if (vK.y > 0.0) {
            float g = pow(1.0 - r, 3.0) * vC.a;
            gl_FragColor = vec4(toLin(vC.rgb) * g * vK.y, g * 0.35);
            return;
          }
          float n = texture2D(uDetail, vQ * 0.21 + vK.x * 7.0 + vec2(0.0, -uTime * 0.006)).r * 0.62 + texture2D(uDetail, vQ * 0.55 + vK.x * 3.0).g * 0.38;
          float a = smoothstep(0.0, 0.75, (1.0 - r) * (0.35 + n * 1.25) - 0.12) * vC.a;
          // It thins where it meets the ground, so no edge shows.
          float gap = vW.y - terrainH(vW.xz);
          if (gap > -30.0) a *= smoothstep(-0.1, min(3.0, vK.z * 0.35), gap);
          if (a < 0.004) discard;
          // Brighter towards the sun, duller below.
          float up = 0.5 + 0.5 * vQ.y;
          vec3 light = mix(uHorizon, vec3(1.0), 0.55) * (0.72 + 0.34 * up) + uGlow * 0.18 * up;
          vec3 c = toLin(vC.rgb * light * (1.0 - uNight * 0.72));
          gl_FragColor = vec4(applyFog(c, dir) * a, a);
        }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
  }

  /** Adds places that will always be there. */
  add(vents: Vent[]) {
    this.set('land', [...(this.sets.get('land') ?? []), ...vents]);
  }
  /** Replaces all that is known by a name, for what comes and goes. */
  set(name: string, vents: Vent[]) {
    this.sets.set(name, vents);
    const c = new THREE.Color();
    const rows: number[][] = [[], [], [], []];
    let n = 0;
    for (const v of [...this.sets.values()].flat()) {
      c.set(v.c).convertLinearToSRGB();
      const [s, k] = [Math.sin(v.way ?? 0), Math.cos(v.way ?? 0)];
      for (let i = 0; i < v.n; i++) {
        const [a, r] = [hash2(n, 3) * 6.283, Math.sqrt(hash2(n, 5))];
        const [u, w] = [Math.cos(a) * r * v.wide * (v.long ?? 1), Math.sin(a) * r * v.wide];
        rows[0].push(v.x + u * k + w * s, v.y + (hash2(n, 7) - 0.5) * 2 * (v.tall ?? 0), v.z - u * s + w * k, v.beat ? hash2(n, 9) * 0.2 : hash2(n, 9));
        rows[1].push(v.rise, v.life, v.size[0], v.size[1]);
        rows[2].push(c.r, c.g, c.b, v.a);
        rows[3].push(v.drift ?? 0, v.burst ?? 0, v.glow ?? 0, v.beat ?? 0);
        n++;
      }
    }
    ['iAt', 'iGo', 'iLook', 'iWay'].forEach((k, i) => this.g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(rows[i]), 4)));
    this.g.instanceCount = n;
    this.mesh.visible = n > 0;
  }
}
