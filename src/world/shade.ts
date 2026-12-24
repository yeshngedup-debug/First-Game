import * as THREE from 'three';
import { CELL, N } from './heightfield';
import { HALF, ISLES, SIZE } from './layout';
import { lay, sheet } from './lens';
import { U } from './materials';

/** Shadows are kept at half as many points each way as the land. */
const M = N / 2;
/** Doublings of the step: the last one looks 256 points, a kilometre, towards the sun. */
const STEPS = 9;
const MANY = 48;

/**
 * The shadow the land itself throws. For every spot it keeps the height above which the sun gets through, so anything standing there,
 * at any distance from the eye, can tell whether a mountain is in the way. Found anew as the sun moves, one step a frame.
 */
export class LandShade {
  private work = [0, 1, 2].map(
    () => new THREE.WebGLRenderTarget(M, M, { type: THREE.FloatType, format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }),
  );
  private u = {
    tFrom: { value: null as THREE.Texture | null },
    uHeight: U.uHeight,
    uOff: { value: new THREE.Vector2() },
    uDrop: { value: 0 },
    uSun: { value: new THREE.Vector3() },
    uIsle: { value: Array.from({ length: MANY }, (_, i) => (ISLES[i] ? new THREE.Vector4(ISLES[i].x, ISLES[i].z, ISLES[i].r * (ISLES[i].grand ? 0.93 : 1), ISLES[i].top - ISLES[i].r * 0.3) : new THREE.Vector4())) },
  };
  private first = sheet('uniform highp sampler2D uHeight; void main(){ ivec2 p = ivec2(gl_FragCoord.xy) * 2; gl_FragColor = vec4((texelFetch(uHeight, p, 0).r + texelFetch(uHeight, p + ivec2(1, 0), 0).r + texelFetch(uHeight, p + ivec2(0, 1), 0).r + texelFetch(uHeight, p + 1, 0).r) * 0.25, 0.0, 0.0, 1.0); }', this.u);
  private march = sheet('uniform highp sampler2D tFrom; uniform vec2 uOff; uniform float uDrop; void main(){ gl_FragColor = vec4(max(textureLod(tFrom, v, 0.0).r, textureLod(tFrom, v + uOff, 0.0).r - uDrop), 0.0, 0.0, 1.0); }', this.u);
  /** The floating isles darken the ground beneath them: there the shadow reaches up from the land instead of down from a ridge. */
  private last = sheet(
    `uniform highp sampler2D tFrom, uHeight; uniform vec3 uSun; uniform vec4 uIsle[${MANY}];
    void main(){
      float s = textureLod(tFrom, v, 0.0).r, h = texelFetch(uHeight, ivec2(gl_FragCoord.xy) * 2, 0).r;
      vec2 p = v * ${SIZE.toFixed(1)} - ${HALF.toFixed(1)};
      for (int i = 0; i < ${MANY}; i++) {
        if (uIsle[i].z <= 0.0 || uIsle[i].w < h + 12.0) continue;
        float d = length(p + uSun.xz / uSun.y * (uIsle[i].w - h) - uIsle[i].xy) / uIsle[i].z;
        if (d < 1.06) s = max(s, h + 45.0 * smoothstep(1.06, 0.82, d));
      }
      gl_FragColor = vec4(s, 0.0, 0.0, 1.0);
    }`,
    this.u,
  );
  private k = -1;
  private now = new THREE.Vector3(0, -1, 0);

  /** `sun` points from the land to the light. */
  update(renderer: THREE.WebGLRenderer, sun: THREE.Vector3) {
    if (this.k < 0) {
      if (sun.angleTo(this.now) < 0.0015) return;
      this.now.copy(sun);
      this.k = 0;
    }
    const { u } = this;
    const flat = Math.hypot(this.now.x, this.now.z) || 1;
    const [from, to, shown] = this.work;
    u.tFrom.value = from.texture;
    if (this.k > STEPS) {
      u.uSun.value.copy(this.now);
      lay(renderer, this.last, to);
      // The finished sheet goes up, and the one it replaces is free for the next round.
      U.uLandTop.value = to.texture;
      this.work = [from, shown, to];
      this.k = -1;
      return;
    }
    if (this.k === 0) lay(renderer, this.first, to);
    else {
      const cells = 2 ** (this.k - 1);
      u.uOff.value.set((this.now.x / flat) * cells, (this.now.z / flat) * cells).divideScalar(M);
      u.uDrop.value = (cells * CELL * 2 * this.now.y) / flat;
      lay(renderer, this.march, to);
    }
    this.work = [to, from, shown];
    this.k++;
  }
  /** The whole round at once, for the first picture. */
  settle(renderer: THREE.WebGLRenderer, sun: THREE.Vector3) {
    this.now.set(0, -1, 0);
    this.k = -1;
    do this.update(renderer, sun);
    while (this.k >= 0);
  }
}
