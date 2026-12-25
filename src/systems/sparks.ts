import * as THREE from 'three';
import { rnd, TAU } from '../core/math';
import { hdr } from '../world/materials';

const MAX = 320;
const [S, T, W] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

export interface Throw {
  n?: number;
  /** Metres a second for the fastest of them. */
  speed?: number;
  /** How wide they scatter: 0 all one way, 1 half a sphere. */
  cone?: number;
  size?: number;
  life?: number;
  grav?: number;
  drag?: number;
}

/** Sparks struck off by steel: thin streaks as long as they are fast, that fly where the blade went, fall, and skip once on the ground. */
export class Sparks {
  mesh: THREE.Mesh;
  private p = new Float32Array(MAX * 3);
  private v = new Float32Array(MAX * 3);
  private c = new Float32Array(MAX * 3);
  /** Width, and how bright it still is. */
  private s = new Float32Array(MAX * 2);
  private life = new Float32Array(MAX);
  private full = new Float32Array(MAX);
  private grav = new Float32Array(MAX);
  private drag = new Float32Array(MAX);
  private low = new Float32Array(MAX);
  private head = 0;
  private alive = 0;
  private parts: THREE.InstancedBufferAttribute[];

  constructor(blend: THREE.ShaderMaterialParameters) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
    g.setIndex([0, 1, 2, 1, 3, 2]);
    const part = (name: string, a: Float32Array, n: number) => {
      const q = new THREE.InstancedBufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
      g.setAttribute(name, q);
      return q;
    };
    this.parts = [part('iP', this.p, 3), part('iV', this.v, 3), part('iC', this.c, 3), part('iS', this.s, 2)];
    g.instanceCount = MAX;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...blend,
      side: THREE.DoubleSide,
      vertexShader: `attribute vec3 iP, iV, iC; attribute vec2 iS; varying vec2 vU; varying vec3 vC; varying float vA;
        void main(){ vU = position.xy; vC = iC; vA = iS.y; float l = length(iV);
          vec3 d = iV / max(l, 0.001), h = iP, e = cameraPosition - h; vec3 s = normalize(cross(d, e) + vec3(1e-5));
          vec3 q = h - d * (1.0 - position.y) * (0.04 + l * 0.034) + s * position.x * iS.x * (0.7 + length(e) * 0.06) * step(0.001, iS.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0); }`,
      fragmentShader: hdr(`varying vec2 vU; varying vec3 vC; varying float vA; void main(){ float x = 1.0 - abs(vU.x), y = vU.y; float a = x * y * y * vA; if (a < 0.01) discard;
          gl_FragColor = vec4(mix(vC, vec3(1.0), smoothstep(0.45, 1.0, x * y) * 0.75) * a * 1.9, a * 0.5); }`, 2.4),
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.mesh.visible = false;
  }

  /** `color` in display space. `floor`: the height on which they skip. */
  fly(at: THREE.Vector3, dir: THREE.Vector3, color: THREE.Color, floor: number, o: Throw = {}) {
    const n = o.n ?? 10, cone = o.cone ?? 0.4;
    W.copy(dir).normalize();
    S.set(W.y, W.z, W.x).cross(W).normalize();
    T.crossVectors(W, S);
    for (let k = 0; k < n; k++) {
      const i = this.head;
      this.head = (this.head + 1) % MAX;
      const a = rnd.range(0, TAU), w = Math.sqrt(rnd.next()) * cone * 1.5, sp = (o.speed ?? 11) * rnd.range(0.3, 1);
      const life = (o.life ?? 0.42) * rnd.range(0.5, 1.25);
      const [ca, sa] = [Math.cos(a) * Math.sin(w), Math.sin(a) * Math.sin(w)], cw = Math.cos(w);
      const [x, y, z] = [W.x * cw + S.x * ca + T.x * sa, W.y * cw + S.y * ca + T.y * sa, W.z * cw + S.z * ca + T.z * sa];
      this.v.set([x * sp, y * sp, z * sp], i * 3);
      // Already a hand's breadth on their way: the game holds still for a moment as a blow lands.
      this.p.set([at.x + x * sp * 0.028, at.y + y * sp * 0.028, at.z + z * sp * 0.028], i * 3);
      this.c.set([color.r, color.g, color.b], i * 3);
      this.s[i * 2] = (o.size ?? 0.022) * rnd.range(0.6, 1.4);
      this.s[i * 2 + 1] = 1;
      this.life[i] = this.full[i] = life;
      this.grav[i] = o.grav ?? 15;
      this.drag[i] = o.drag ?? 2.6;
      this.low[i] = floor + 0.03;
    }
    this.alive = Math.max(this.alive, 1);
    this.mesh.visible = true;
    this.send();
  }

  update(dt: number) {
    if (!this.alive) return;
    const { p, v } = this;
    let alive = 0;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const o = i * 3, k = Math.max(0, this.life[i] / this.full[i]);
      if (k > 0) alive++;
      const dr = Math.exp(-this.drag[i] * dt);
      v[o] *= dr;
      v[o + 1] = v[o + 1] * dr - this.grav[i] * dt;
      v[o + 2] *= dr;
      p[o] += v[o] * dt;
      p[o + 1] += v[o + 1] * dt;
      p[o + 2] += v[o + 2] * dt;
      if (p[o + 1] < this.low[i] && v[o + 1] < 0) {
        p[o + 1] = this.low[i];
        v[o + 1] *= -0.38;
        v[o] *= 0.6;
        v[o + 2] *= 0.6;
      }
      this.s[i * 2 + 1] = Math.min(1, k * 1.8);
    }
    this.alive = alive;
    this.mesh.visible = alive > 0;
    this.send();
  }
  private send() {
    for (const q of this.parts) q.needsUpdate = true;
  }
}
