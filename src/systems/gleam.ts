import * as THREE from 'three';
import { hdr, U } from '../world/materials';
import { BLEND } from './shapes';

/** What kinds of light there are: a halo, its pool on the ground, a shaft that stands over it, rays out of something opened, and a spark. */
const KIND = { halo: 0, pool: 1, shaft: 2, rays: 3, spark: 4 } as const;
const MAX = 260;
/** Ribbons at once, and points along each. */
const LANES = 80, STEPS = 14;

/** Small lights by the dozen: every one of them in a single drawing, and all ribbons in another. Told anew in every picture. */
export class Gleam {
  private lights: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private ribbons: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private at = this.slot(new Float32Array(MAX * 4), 4, true);
  private size = this.slot(new Float32Array(MAX * 4), 4, true);
  private tint = this.slot(new Float32Array(MAX * 3), 3, true);
  private pos = this.slot(new Float32Array(LANES * STEPS * 6), 3);
  private way = this.slot(new Float32Array(LANES * STEPS * 6), 3);
  private how = this.slot(new Float32Array(LANES * STEPS * 8), 4);
  private hue = this.slot(new Float32Array(LANES * STEPS * 6), 3);
  private n = 0;
  private lane = 0;
  private paints = new Map<string, THREE.Color>();

  constructor(scene: THREE.Object3D) {
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(2, 2);
    g.setIndex(quad.index).setAttribute('position', quad.attributes.position);
    g.setAttribute('iAt', this.at).setAttribute('iSize', this.size).setAttribute('iTint', this.tint);
    g.instanceCount = 0;
    const uniforms = { uTime: U.uTime, uDetail: U.uDetail };
    this.lights = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...BLEND, side: THREE.DoubleSide, uniforms,
      vertexShader: `attribute vec4 iAt, iSize; attribute vec3 iTint; varying vec2 vP; varying vec4 vS; varying vec3 vC;
        void main(){
          vP = position.xy; vS = vec4(iAt.w, iSize.zw, iSize.y / max(iSize.x, 0.001)); vC = iTint;
          vec3 c = iAt.xyz, q; float k = iAt.w;
          if (k < 0.5 || k > 3.5) q = c + vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * position.x * iSize.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * position.y * iSize.y;
          else if (k < 1.5) q = c + vec3(position.x, 0.0, position.y) * iSize.x;
          else {
            float up = position.y * 0.5 + 0.5; vec2 d = normalize(cameraPosition.xz - c.xz + vec2(0.0001));
            q = c + vec3(d.y, 0.0, -d.x) * position.x * iSize.x * (k > 2.5 ? 0.4 + 0.6 * up : 1.0) + vec3(0.0, up * iSize.y, 0.0);
          }
          // One that stands right before the eye would veil the whole picture.
          vS.y *= smoothstep(1.0, 4.5, length(cameraPosition.xz - c.xz) + max(0.0, abs(cameraPosition.y - c.y) - iSize.y));
          gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
        }`,
      fragmentShader: hdr(`varying vec2 vP; varying vec4 vS; varying vec3 vC; uniform float uTime; uniform sampler2D uDetail;
        void main(){
          float k = vS.x, d = length(vP), up = vP.y * 0.5 + 0.5, x = abs(vP.x), a, w = 0.0;
          if (k < 0.5) {
            // A halo, and for what is precious four thin points that come and go.
            float s = max(0.0, 1.0 - d); a = s * s * 0.8;
            float on = 0.55 + 0.45 * sin(uTime * 2.6 + vS.z * 9.0); vec2 q = abs(vP) + 0.012;
            float star = step(0.6, vS.y) * on * (0.0016 / (q.x * q.y)) * s * s; a += min(star, 1.0); w = clamp(star, 0.0, 0.9);
          } else if (k < 1.5) {
            float n = texture2D(uDetail, vP * 0.35 + uTime * 0.03 + vS.z).r; a = smoothstep(1.0, 0.0, d) * (0.45 + 0.55 * n) * 0.8 + smoothstep(0.09, 0.0, abs(d - 0.72)) * 0.28;
          } else if (k < 2.5) {
            float n = texture2D(uDetail, vec2(vP.x * 0.25 + vS.z, up * 0.35 - uTime * 0.16)).r;
            float body = pow(max(0.0001, 1.0 - x), 2.2), line = smoothstep(0.13, 0.0, x); a = (body * (0.25 + 0.65 * n) + line * 0.7) * pow(max(0.0001, 1.0 - up), 1.35) * smoothstep(0.0, 0.05, up); w = line * 0.6;
          } else if (k < 3.5) {
            // Rays that turn past one another.
            float t = vP.x / (0.4 + 0.6 * up) * (0.4 + 0.6 * up), n = texture2D(uDetail, vec2(vP.x * 0.55 + uTime * 0.045, 0.31 + vS.z)).r * texture2D(uDetail, vec2(vP.x * 0.8 - uTime * 0.06, 0.77)).r;
            a = smoothstep(0.08, 0.42, n) * smoothstep(1.0, 0.25, x) * pow(max(0.0001, 1.0 - up), 1.6) * 1.1 + smoothstep(0.35, 0.0, up) * smoothstep(1.0, 0.0, x) * 0.5; w = 0.35 * (1.0 - up);
          } else { float s = max(0.0, 1.0 - d); a = s * s * s * 0.9 + smoothstep(0.34, 0.1, d); w = smoothstep(0.4, 0.0, d); }
          a = clamp(a * vS.y, 0.0, 1.0); if (a < 0.006) discard;
          gl_FragColor = vec4(mix(vC, vec3(1.0), w) * a * 1.3, a * 0.42);
        }`, 2),
    }));
    const r = new THREE.BufferGeometry();
    r.setAttribute('position', this.pos).setAttribute('aWay', this.way).setAttribute('aHow', this.how).setAttribute('aHue', this.hue);
    const idx: number[] = [];
    for (let l = 0; l < LANES; l++) for (let i = 0; i < STEPS - 1; i++) {
      const a = (l * STEPS + i) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    r.setIndex(idx);
    r.setDrawRange(0, 0);
    this.ribbons = new THREE.Mesh(r, new THREE.ShaderMaterial({
      ...BLEND, side: THREE.DoubleSide, uniforms,
      vertexShader: `attribute vec3 aWay, aHue; attribute vec4 aHow; varying vec3 vC; varying vec3 vH;
        void main(){ vC = aHue; vH = aHow.xyz; vec3 s = cross(aWay, cameraPosition - position); float l = length(s); vec3 q = position + (l > 0.00001 ? s / l : vec3(0.0)) * aHow.x * aHow.w; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0); }`,
      fragmentShader: hdr(`varying vec3 vC; varying vec3 vH; uniform float uTime; uniform sampler2D uDetail;
        void main(){ float x = abs(vH.x), v = vH.y, n = texture2D(uDetail, vec2(vH.x * 0.3, v * 0.6 - uTime * 0.8)).r, tail = pow(max(0.0001, 1.0 - v), 1.4);
          float core = smoothstep(0.35, 0.0, x), a = clamp((core * 0.8 + pow(max(0.0001, 1.0 - x), 2.0) * (0.25 + 0.6 * n)) * tail * vH.z, 0.0, 1.0); if (a < 0.006) discard;
          gl_FragColor = vec4(mix(vC, vec3(1.0), core * (1.0 - v) * 0.7) * a * 1.4, a * 0.45); }`, 2),
    }));
    for (const m of [this.lights, this.ribbons]) {
      m.frustumCulled = false;
      m.renderOrder = 6;
      scene.add(m);
    }
  }
  private slot(a: Float32Array, n: number, each = false) {
    return (each ? new THREE.InstancedBufferAttribute(a, n) : new THREE.BufferAttribute(a, n)).setUsage(THREE.DynamicDrawUsage);
  }
  /** A colour the way these paints want it. */
  hueOf(c: string) {
    let q = this.paints.get(c);
    if (!q) this.paints.set(c, (q = new THREE.Color(c).convertLinearToSRGB()));
    return q;
  }
  begin() {
    this.n = this.lane = 0;
  }
  /** `w` half as wide as it is, `h` as high; `a` how bright (a halo above 0.6 also twinkles); `own` sets it apart from its neighbours. */
  light(kind: keyof typeof KIND, p: THREE.Vector3, w: number, h: number, a: number, c: THREE.Color, own = 0) {
    if (this.n >= MAX || a < 0.01) return;
    const i = this.n++;
    this.at.setXYZW(i, p.x, p.y, p.z, KIND[kind]);
    this.size.setXYZW(i, w, h, a, own);
    this.tint.setXYZ(i, c.r, c.g, c.b);
  }
  /** Light drawn out behind something. `where` tells the place it was at so many steps ago. */
  ribbon(where: (step: number, out: THREE.Vector3) => void, w: number, a: number, c: THREE.Color) {
    if (this.lane >= LANES || a < 0.02) return;
    const l = this.lane++;
    for (let i = 0; i < STEPS; i++) where(i, P[i]);
    for (let i = 0; i < STEPS; i++) {
      D.subVectors(P[Math.max(0, i - 1)], P[Math.min(STEPS - 1, i + 1)]);
      const v = i / (STEPS - 1);
      for (let s = 0; s < 2; s++) {
        const k = (l * STEPS + i) * 2 + s;
        this.pos.setXYZ(k, P[i].x, P[i].y, P[i].z);
        this.way.setXYZ(k, D.x, D.y, D.z);
        this.how.setXYZW(k, s * 2 - 1, v, a, w * (1 - v * 0.75));
        this.hue.setXYZ(k, c.r, c.g, c.b);
      }
    }
  }
  end() {
    this.lights.visible = this.n > 0;
    this.lights.geometry.instanceCount = this.n;
    this.ribbons.visible = this.lane > 0;
    this.ribbons.geometry.setDrawRange(0, this.lane * (STEPS - 1) * 6);
    // Only as much of it as is in use goes to the graphics card.
    const send = (q: THREE.BufferAttribute, n: number) => {
      if (!n) return;
      q.clearUpdateRanges();
      q.addUpdateRange(0, n * q.itemSize);
      q.needsUpdate = true;
    };
    for (const q of [this.at, this.size, this.tint]) send(q, this.n);
    for (const q of [this.pos, this.way, this.how, this.hue]) send(q, this.lane * STEPS * 2);
  }
}
const P = Array.from({ length: STEPS }, () => new THREE.Vector3());
const D = new THREE.Vector3();
