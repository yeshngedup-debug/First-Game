import * as THREE from 'three';
import { rnd, TAU } from '../core/math';
import { hdr, U } from '../world/materials';

const N = 420;
export type Flake = 'petal' | 'ash' | 'snow' | 'leaf';
const KIND: Record<Flake, number> = { petal: 0, ash: 1, snow: 2, leaf: 3 };
export interface Fling {
  n?: number;
  speed?: number;
  up?: number;
  /** How far from the middle they begin. */
  spread?: number;
  size?: number;
  life?: number;
  grav?: number;
  /** Carried round the middle, in turns a second. */
  swirl?: number;
}
const [M, Q, E, P, S, C] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];

/** Petals, ash, snow and leaves: small things that turn over as they fall, where a spark would only shine. */
export class Flakes {
  mesh: THREE.InstancedMesh;
  private p = new Float32Array(N * 3);
  private v = new Float32Array(N * 3);
  /** Life left, life at first, size, pull downwards; how it spins; and what it swirls round. */
  private a = new Float32Array(N * 4);
  private r = new Float32Array(N * 4);
  private c = new Float32Array(N * 3);
  private head = 0;
  private live = 0;
  constructor() {
    const g = new THREE.PlaneGeometry(1, 1, 2, 2);
    const q = g.attributes.position as THREE.BufferAttribute;
    // Cupped, as petals are.
    for (let i = 0; i < q.count; i++) q.setZ(i, 0.55 * (q.getX(i) ** 2 + 0.5 * q.getY(i) ** 2));
    g.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(N), 1));
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uNight: U.uNight, uTime: U.uTime },
      vertexShader: 'attribute float aKind; varying vec2 vU; varying vec3 vC; varying float vK, vL; void main(){ vU=uv*2.0-1.0; vC=instanceColor; vK=aKind; vec3 n=normalize(mat3(instanceMatrix)*vec3(0.0,0.0,1.0)); vL=abs(n.y); gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.0); }',
      fragmentShader: hdr(`varying vec2 vU; varying vec3 vC; varying float vK, vL; uniform float uNight; void main(){ vec2 p=vU; float on=0.0, vein=0.0, own=0.0;
        if(vK<0.5){ float w=0.62*pow(max(0.0001,sin(3.1416*clamp((p.y+1.0)*0.42+0.08,0.0,1.0))),0.7); on=step(abs(p.x),w)*step(p.y,0.9-0.25*smoothstep(0.2,0.0,abs(p.x))); vein=(1.0-smoothstep(-1.0,0.2,p.y))*0.35; }
        else if(vK<1.5){ float d=length(p*vec2(1.0,1.3))+0.22*sin(atan(p.y,p.x)*5.0); on=step(d,0.72); own=1.0; vein=-0.5*smoothstep(0.1,0.7,d); }
        else if(vK<2.5){ float d=length(p), a=abs(mod(atan(p.y,p.x),1.0472)-0.5236); float arm=step(abs(sin(a)*d),0.07)*step(d,0.95)*step(0.3,cos(a)); float twig=step(abs(d-0.55-a*0.6),0.07)*step(a,0.34); on=max(max(arm,twig),step(d,0.16)); own=0.35; }
        else { float w=0.42*pow(max(0.0001,sin(3.1416*clamp((p.y+1.0)*0.5,0.0,1.0))),0.8); on=step(abs(p.x),w); vein=smoothstep(0.05,0.0,abs(p.x))*0.3; }
        if(on<0.5) discard; float lit=mix(mix(0.8,0.24,uNight)*(0.72+0.4*vL),1.5,own); gl_FragColor=vec4(vC*(1.0-vein)*lit,1.0); }`, 1.25),
    }), N);
    this.mesh.setColorAt(0, C.set('#fff'));
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    M.makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, M);
  }
  fling(at: THREE.Vector3, kind: Flake, color: string, o: Fling = {}) {
    const n = o.n ?? 12;
    C.set(color).convertLinearToSRGB();
    const kinds = this.mesh.geometry.attributes.aKind as THREE.InstancedBufferAttribute;
    const cols = this.mesh.instanceColor!;
    for (let k = 0; k < n; k++) {
      const i = this.head;
      this.head = (this.head + 1) % N;
      const a = rnd.range(0, TAU), y = rnd.range(-1, 1), w = Math.sqrt(1 - y * y), q = (o.spread ?? 0.4) * Math.sqrt(rnd.next()), s = (o.speed ?? 2) * rnd.range(0.4, 1);
      this.p.set([at.x + Math.cos(a) * w * q, at.y + y * q * 0.7, at.z + Math.sin(a) * w * q], i * 3);
      this.v.set([Math.cos(a) * w * s, y * s * 0.6 + (o.up ?? 0.6), Math.sin(a) * w * s], i * 3);
      const life = (o.life ?? 1.6) * rnd.range(0.6, 1.2);
      this.a.set([life, life, (o.size ?? 0.11) * rnd.range(0.7, 1.3), o.grav ?? 1.1], i * 4);
      this.r.set([rnd.range(0, TAU), rnd.range(-5, 5), rnd.range(-4, 4), o.swirl ?? 0], i * 4);
      this.c.set([at.x, at.y, at.z], i * 3);
      kinds.setX(i, KIND[kind]);
      const f = rnd.range(0.78, 1.08);
      cols.setXYZ(i, C.r * f, C.g * f, C.b * f);
    }
    kinds.needsUpdate = cols.needsUpdate = true;
    this.live = Math.max(this.live, (o.life ?? 1.6) * 1.2);
  }
  update(dt: number) {
    this.mesh.visible = this.live > 0;
    if (this.live <= 0) return;
    this.live -= dt;
    const { p, v, a, r, c } = this;
    for (let i = 0; i < N; i++) {
      const o = i * 3, q = i * 4;
      if (a[q] <= 0) continue;
      a[q] -= dt;
      const drag = Math.exp(-2.2 * dt);
      v[o] *= drag;
      v[o + 1] = v[o + 1] * drag - a[q + 3] * dt * 2.2;
      v[o + 2] *= drag;
      const t = a[q + 1] - a[q];
      p[o] += (v[o] + 0.35 * Math.sin(t * 2.6 + i)) * dt;
      p[o + 1] += v[o + 1] * dt;
      p[o + 2] += (v[o + 2] + 0.35 * Math.cos(t * 2.1 + i * 2)) * dt;
      if (r[q + 3]) {
        const w = r[q + 3] * TAU * dt, x = p[o] - c[o], z = p[o + 2] - c[o + 2];
        p[o] = c[o] + x * Math.cos(w) - z * Math.sin(w);
        p[o + 2] = c[o + 2] + x * Math.sin(w) + z * Math.cos(w);
      }
      const k = Math.max(0, a[q] / a[q + 1]);
      Q.setFromEuler(E.set(r[q] + r[q + 1] * t, r[q] * 2 + r[q + 2] * t, r[q] * 3));
      M.compose(P.set(p[o], p[o + 1], p[o + 2]), Q, S.setScalar(a[q] <= 0 ? 0 : a[q + 2] * Math.min(1, k * 4) * Math.min(1, t * 12)));
      this.mesh.setMatrixAt(i, M);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
