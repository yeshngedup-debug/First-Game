import * as THREE from 'three';
import { lerp } from '../core/math';
import { hdr, U } from '../world/materials';

/** Points a ribbon is drawn through between two that were measured. */
const FINE = 5;
/** Long torn threads along the way the blade went, burning away from the hilt outwards, and a white line at the point. */
const CUT = `varying vec2 vU; varying float vL; uniform vec3 uC; uniform float uO, uTime; uniform sampler2D uDetail; void main(){ float v = vU.y, u = vU.x, n = texture2D(uDetail, vec2(u * 1.9, v * 0.22 - uTime * 0.35)).r, n2 = texture2D(uDetail, vec2(u * 6.5, v * 0.5 + uTime * 0.6)).r;
  float edge = smoothstep(0.84, 0.965, u) * smoothstep(1.0, 0.985, u) * pow(max(0.0001, 1.0 - v), 0.8), torn = smoothstep(v * 1.05 - 0.08, v * 1.05 + 0.22, n * 0.55 + n2 * 0.25 + u * 0.42), body = pow(max(0.0001, 1.0 - v), 1.7) * (0.12 + 0.88 * u * u) * (0.4 + 0.9 * n2) * torn;
  float hot = smoothstep(0.22, 0.0, v) * smoothstep(0.1, 0.7, u) * 0.55, a = clamp((edge * 1.25 + body + hot * torn) * vL * uO, 0.0, 1.0); if (a < 0.008) discard;
  gl_FragColor = vec4(mix(uC, vec3(1.0), clamp(edge * 0.9 + hot * 0.8, 0.0, 1.0)) * a * 1.55, a * 0.5); }`;
const WAKE = `varying vec2 vU; varying float vL; uniform vec3 uC; uniform float uO; void main(){ float a = pow(max(0.0001, 1.0 - vU.y), 1.6) * uO * vL * smoothstep(0.0, 0.4, vU.x) * smoothstep(1.0, 0.7, vU.x);
  gl_FragColor = vec4(mix(uC, vec3(1.0), 0.45) * a, a * 0.5); }`;

/** Light left behind by a moving edge: the cut of a sword, or the wake of a flight. It is only drawn where the edge was bright when it passed. */
export class Trail {
  mesh: THREE.Mesh;
  private a: THREE.Vector3[] = [];
  private b: THREE.Vector3[] = [];
  private w: Float32Array;
  private pos: Float32Array;
  private lit: Float32Array;
  private acc = 0;
  /** `n`: how many sixtieths of a second it lasts. `max`: how bright. `cut`: the hot edge of a blade rather than a soft wake. */
  constructor(private n: number, color: string, max = 0.75, cut = false) {
    const rows = (n - 1) * FINE + 1;
    this.w = new Float32Array(n);
    this.pos = new Float32Array(rows * 6);
    this.lit = new Float32Array(rows * 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aLit', new THREE.BufferAttribute(this.lit, 1).setUsage(THREE.DynamicDrawUsage));
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < rows; i++) {
      uv.push(0, i / (rows - 1), 1, i / (rows - 1));
      if (i < rows - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    for (let i = 0; i < n; i++) {
      this.a.push(new THREE.Vector3());
      this.b.push(new THREE.Vector3());
    }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        side: THREE.DoubleSide,
        uniforms: { uC: { value: new THREE.Color(color).convertLinearToSRGB() }, uO: { value: max }, uTime: U.uTime, uDetail: U.uDetail },
        vertexShader: 'attribute float aLit; varying vec2 vU; varying float vL; void main(){ vU = uv; vL = aLit; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
        fragmentShader: hdr(cut ? CUT : WAKE, 2),
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }
  color(c: string) {
    (this.mesh.material as THREE.ShaderMaterial).uniforms.uC.value.set(c).convertLinearToSRGB();
  }
  reset(a: THREE.Vector3, b: THREE.Vector3) {
    for (let i = 0; i < this.n; i++) {
      this.a[i].copy(a);
      this.b[i].copy(b);
    }
    this.w.fill(0);
  }
  /** `on`, 0 to 1: how bright the edge is as it passes here. */
  update(dt: number, a: THREE.Vector3, b: THREE.Vector3, on: number) {
    if (this.a[0].distanceToSquared(a) > 900) this.reset(a, b);
    // Sixty samples a second at most, so the ribbon is as long on a fast screen as on a slow one.
    this.acc += dt;
    if (this.acc >= 0.0155) {
      this.acc = Math.min(this.acc - 0.0155, 0.0155);
      this.a.unshift(this.a.pop()!);
      this.b.unshift(this.b.pop()!);
      this.w.copyWithin(1, 0, this.n - 1);
    }
    this.a[0].copy(a);
    this.b[0].copy(b);
    this.w[0] = on;
    this.mesh.visible = this.w.some((q) => q > 0.01);
    if (!this.mesh.visible) return;
    // A curve through the measured points: at sixty pictures a second a fast cut is only a handful of them.
    const { n, pos, lit, w } = this;
    for (let side = 0; side < 2; side++) {
      const list = side ? this.b : this.a;
      for (let i = 0; i < n - 1; i++) {
        const p0 = list[Math.max(0, i - 1)], p1 = list[i], p2 = list[i + 1], p3 = list[Math.min(n - 1, i + 2)];
        for (let j = 0; j <= (i === n - 2 ? FINE : FINE - 1); j++) {
          const t = j / FINE, t2 = t * t, t3 = t2 * t, k = i * FINE + j, o = k * 6 + side * 3;
          const c0 = -0.5 * t3 + t2 - 0.5 * t, c1 = 1.5 * t3 - 2.5 * t2 + 1, c2 = -1.5 * t3 + 2 * t2 + 0.5 * t, c3 = 0.5 * t3 - 0.5 * t2;
          pos[o] = p0.x * c0 + p1.x * c1 + p2.x * c2 + p3.x * c3;
          pos[o + 1] = p0.y * c0 + p1.y * c1 + p2.y * c2 + p3.y * c3;
          pos[o + 2] = p0.z * c0 + p1.z * c1 + p2.z * c2 + p3.z * c3;
          lit[k * 2 + side] = lerp(w[i], w[i + 1], t);
        }
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.aLit.needsUpdate = true;
  }
}
