import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, rnd, smooth, TAU } from '../core/math';
import { swordGeo } from '../entities/humanoid';
import { Builder, propMat, qiMat, U } from '../world/materials';
import type { World } from '../world/world';

const MAX = 900;
/** Half additive, half opaque: effects stay readable against a bright sky. */
const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const V = () => new THREE.Vector3();
const tmp = V();
const tmp2 = V();
const tmpC = new THREE.Color();

export interface Burst {
  n?: number;
  speed?: number;
  size?: number;
  life?: number;
  up?: number;
  grav?: number;
  spread?: number;
  drag?: number;
  /** Pulls inward instead of flying out. */
  implode?: boolean;
}
export interface Shot {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  life: number;
  mesh: THREE.Object3D;
  color: string;
  trail: number;
  /** Return true to end the shot. */
  step: (s: Shot, dt: number) => boolean;
}
interface Timed {
  o: THREE.Object3D;
  t: number;
  dur: number;
  f: (k: number, o: THREE.Object3D, dt: number) => void;
  free: () => void;
}

export class Vfx {
  group = new THREE.Group();
  shots: Shot[] = [];
  private pts: THREE.Points;
  private p = { x: new Float32Array(MAX * 3), v: new Float32Array(MAX * 3), c: new Float32Array(MAX * 3), s: new Float32Array(MAX * 2), l: new Float32Array(MAX), m: new Float32Array(MAX), g: new Float32Array(MAX), d: new Float32Array(MAX), z: new Float32Array(MAX) };
  private head = 0;
  private timed: Timed[] = [];
  private pools = new Map<string, THREE.Object3D[]>();
  private swordG = swordGeo(1);

  constructor(private world: World) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p.x, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(this.p.c, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aS', new THREE.BufferAttribute(this.p.s, 2).setUsage(THREE.DynamicDrawUsage));
    this.pts = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        ...BLEND,
        uniforms: { uPx: { value: 600 } },
        vertexShader: `attribute vec3 aC; attribute vec2 aS; varying vec3 vC; varying float vA; uniform float uPx;
          void main(){ vC=aC; vA=aS.y; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=min(aS.x*uPx/max(0.4,-mv.z),160.0); }`,
        fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=smoothstep(1.0,0.0,d); a*=a*vA; if(a<0.01) discard;
          gl_FragColor=vec4(mix(vC,vec3(1.0),smoothstep(0.55,0.0,d)*0.65)*a*1.35, a*0.62); }`,
      }),
    );
    this.pts.frustumCulled = false;
    this.pts.renderOrder = 5;
    this.group.add(this.pts);
  }
  resize(h: number, fov: number) {
    (this.pts.material as THREE.ShaderMaterial).uniforms.uPx.value = h / (2 * Math.tan((fov * Math.PI) / 360));
  }

  private spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: THREE.Color, size: number, life: number, grav: number, drag: number) {
    const i = this.head;
    this.head = (this.head + 1) % MAX;
    const p = this.p;
    p.x.set([x, y, z], i * 3);
    p.v.set([vx, vy, vz], i * 3);
    p.c.set([color.r, color.g, color.b], i * 3);
    p.s[i * 2] = size;
    p.z[i] = size;
    p.l[i] = p.m[i] = life;
    p.g[i] = grav;
    p.d[i] = drag;
  }
  private col(c: string) {
    // Particle colours are written straight to the screen, so keep them in display space.
    return tmpC.set(c).convertLinearToSRGB();
  }
  burst(at: THREE.Vector3, color: string, o: Burst = {}) {
    const c = this.col(color);
    const n = o.n ?? 14;
    const sp = o.speed ?? 5;
    for (let i = 0; i < n; i++) {
      const a = rnd.range(0, TAU);
      const y = rnd.range(-1, 1);
      const r = Math.sqrt(1 - y * y);
      const s = sp * rnd.range(0.35, 1);
      const life = (o.life ?? 0.55) * rnd.range(0.6, 1.2);
      const q = o.spread ?? 0.2;
      const dx = Math.cos(a) * r;
      const dz = Math.sin(a) * r;
      if (o.implode) this.spawn(at.x + dx * q, at.y + y * q, at.z + dz * q, (-dx * q) / life, (-y * q) / life, (-dz * q) / life, c, (o.size ?? 0.2) * rnd.range(0.6, 1.3), life, 0, 0);
      else this.spawn(at.x + dx * q, at.y + y * q, at.z + dz * q, dx * s, y * s + (o.up ?? 0), dz * s, c, (o.size ?? 0.22) * rnd.range(0.6, 1.4), life, o.grav ?? 5, o.drag ?? 2.4);
    }
  }
  mote(x: number, y: number, z: number, color: string, size = 0.16, life = 1.6, vy = 0.5) {
    this.spawn(x, y, z, rnd.range(-0.25, 0.25), vy, rnd.range(-0.25, 0.25), this.col(color), size, life, 0, 0.4);
  }

  private take<T extends THREE.Object3D>(key: string, make: () => T): T {
    const pool = this.pools.get(key) ?? [];
    this.pools.set(key, pool);
    const o = (pool.pop() as T) ?? make();
    o.visible = true;
    this.group.add(o);
    return o;
  }
  private run(key: string, o: THREE.Object3D, dur: number, f: Timed['f']) {
    const free = () => {
      o.visible = false;
      this.group.remove(o);
      this.pools.get(key)!.push(o);
    };
    const t: Timed = { o, t: 0, dur, f, free };
    this.timed.push(t);
    f(0, o, 0);
    return { stop: () => (t.t = t.dur) };
  }
  /** A sword wrapped in light. Colour it with `shine`. */
  private glowSword() {
    const m = new THREE.Mesh(this.swordG, propMat);
    m.add(this.aura());
    return m;
  }
  /** Soft light around a blade, brightest at its heart. */
  aura() {
    const q = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), this.fxMat(`float a=pow(vF,2.6)*uK; gl_FragColor=vec4(mix(uC,vec3(1.0),pow(vF,9.0)*0.7)*a,a*0.18);`, THREE.FrontSide));
    q.scale.set(0.13, 0.66, 0.13);
    q.position.y = 0.56;
    q.renderOrder = 6;
    (q.material as THREE.ShaderMaterial).uniforms.uK.value = 0.75;
    return q;
  }
  shine(sword: THREE.Object3D, c: string, k = 0.75) {
    this.tint(sword.children[0], c).uniforms.uK.value = k;
  }
  /** Comet tails that chase six circling swords. Turn it with uK, in radians. */
  orbit() {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), this.fxMat(`vec2 p=(vU-0.5)*2.0; float r=length(p); float g=fract((atan(-p.y,p.x)-uK)/1.0471976);
      float w=mix(0.012,0.075,g); float a=smoothstep(w,0.0,abs(r-0.86-g*0.02))*pow(1.0-g,1.8); a+=smoothstep(0.88,0.2,abs(r-0.45)*2.0)*0.05; if(a<0.004) discard;
      gl_FragColor=vec4(mix(uC,vec3(1.0),pow(1.0-g,6.0)*0.7)*a*1.3,a*0.5);`));
    q.renderOrder = 5;
    q.frustumCulled = false;
    return q;
  }
  paint(o: THREE.Object3D, c: string, k: number) {
    this.tint(o, c).uniforms.uK.value = k;
  }
  private fxMat(frag: string, side: THREE.Side = THREE.DoubleSide) {
    return new THREE.ShaderMaterial({
      ...BLEND,
      side,
      uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0 }, uTime: U.uTime, uDetail: U.uDetail },
      vertexShader: 'varying vec2 vU; varying float vF; void main(){ vU=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vec3 n=normalize((modelViewMatrix*vec4(normal/vec3(dot(modelMatrix[0].xyz,modelMatrix[0].xyz),dot(modelMatrix[1].xyz,modelMatrix[1].xyz),dot(modelMatrix[2].xyz,modelMatrix[2].xyz)),0.0)).xyz); vF=abs(dot(n,normalize(mv.xyz))); gl_Position=projectionMatrix*mv; }',
      fragmentShader: `varying vec2 vU; varying float vF; uniform vec3 uC; uniform float uK,uTime; uniform sampler2D uDetail; void main(){ ${frag} }`,
    });
  }
  private tint(o: THREE.Object3D, c: string) {
    const m = (o as THREE.Mesh).material as THREE.ShaderMaterial;
    m.uniforms.uC.value.copy(this.col(c));
    return m;
  }

  /** Sword arc: a crescent sweeping around the wielder. */
  arc(at: THREE.Vector3, yaw: number, roll: number, color: string, r: number, dir = 1, dur = 0.26) {
    const m = this.take('arc', () => {
      const seg = 28;
      const pos: number[] = [];
      const uv: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= seg; i++) {
        const t = i / seg;
        const a = lerp(-1.75, 1.75, t);
        const th = Math.sin(t * Math.PI);
        for (const k of [0, 1]) {
          const q = k ? 1 : 1 - 0.46 * th - 0.03;
          pos.push(Math.sin(a) * q, 0, Math.cos(a) * q);
          uv.push(t, k);
        }
        if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const q = new THREE.Mesh(g, this.fxMat(`float h=uK*1.65; float t=vU.x; float a=smoothstep(h+0.02,h-0.03,t)*smoothstep(h-0.95,h-0.05,t);
        float n=texture2D(uDetail,vec2(t*1.3,vU.y*0.4)).r; a*=smoothstep(0.0,0.5,vU.y+n*0.4)*(1.0-smoothstep(0.72,1.0,uK));
        gl_FragColor=vec4(mix(uC,vec3(1.0),smoothstep(0.55,1.0,vU.y)*0.85)*a*1.25,a*0.7);`));
      q.frustumCulled = false;
      q.renderOrder = 6;
      return q;
    });
    m.position.copy(at);
    m.rotation.set(0, yaw, roll, 'YXZ');
    m.scale.set(r * dir, r, r);
    const mat = this.tint(m, color);
    this.run('arc', m, dur, (k) => (mat.uniforms.uK.value = k));
  }

  /** Flat expanding shockwave. */
  ring(at: THREE.Vector3, color: string, r: number, dur = 0.5, vertical = 0) {
    const m = this.take('ring', () => {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), this.fxMat(`float d=length(vU-0.5)*2.0; float e=0.25+0.75*uK; float a=smoothstep(e-0.28*(1.0-uK*0.7),e,d)*smoothstep(e+0.02,e,d); a*=1.0-uK*uK; if(a<0.01) discard; gl_FragColor=vec4(mix(uC,vec3(1.0),0.3)*a*1.2,a*0.6);`));
      q.renderOrder = 4;
      return q;
    });
    m.position.copy(at);
    m.rotation.set(vertical, 0, 0);
    m.scale.setScalar(r);
    const mat = this.tint(m, color);
    this.run('ring', m, dur, (k) => (mat.uniforms.uK.value = 1 - (1 - k) * (1 - k)));
  }

  /** Ground warning that fills as the blow nears. It hugs the terrain. */
  circle(at: THREE.Vector3, r: number, dur: number, color = '#ff4a3a') {
    const m = this.take('circle', () => {
      const q = new THREE.Mesh(new THREE.RingGeometry(0.001, 1, 28, 4).rotateX(-Math.PI / 2), this.fxMat(`float d=length(vU-0.5)*2.0; float a=0.26*step(d,uK)+0.95*smoothstep(0.93,0.965,d)*step(d,0.998)+0.35*smoothstep(uK-0.1,uK,d)*step(d,uK); gl_FragColor=vec4(uC*a,a*0.75);`));
      q.renderOrder = 3;
      (q.material as THREE.Material).polygonOffset = true;
      (q.material as THREE.Material).polygonOffsetFactor = -4;
      q.frustumCulled = false;
      return q;
    });
    this.drape(m, at, 0, r, r);
    const mat = this.tint(m, color);
    return this.run('circle', m, dur, (k) => (mat.uniforms.uK.value = k));
  }
  lane(at: THREE.Vector3, yaw: number, len: number, w: number, dur: number, color = '#ff4a3a') {
    const m = this.take('lane', () => {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 2, 10).rotateX(-Math.PI / 2).translate(0, 0, 0.5), this.fxMat(`float e=max(abs(vU.x-0.5)*2.0,abs(vU.y-0.5)*2.0); float f=1.0-vU.y; float a=0.26*step(f,uK)+0.8*smoothstep(0.86,0.93,abs(vU.x-0.5)*2.0)+0.5*smoothstep(uK-0.08,uK,f)*step(f,uK); gl_FragColor=vec4(uC*a,a*0.75);`));
      q.renderOrder = 3;
      (q.material as THREE.Material).polygonOffset = true;
      (q.material as THREE.Material).polygonOffsetFactor = -4;
      q.frustumCulled = false;
      return q;
    });
    this.drape(m, at, yaw, w, len);
    const mat = this.tint(m, color);
    return this.run('lane', m, dur, (k) => (mat.uniforms.uK.value = k));
  }
  private drape(m: THREE.Mesh, at: THREE.Vector3, yaw: number, sx: number, sz: number) {
    m.position.copy(at);
    m.rotation.set(0, yaw, 0);
    m.scale.set(sx, 1, sz);
    const p = m.geometry.attributes.position as THREE.BufferAttribute;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i) * sx;
      const lz = p.getZ(i) * sz;
      p.setY(i, this.world.ground(at.x + lx * c + lz * s, at.z - lx * s + lz * c, at.y + 1) - at.y + 0.12);
    }
    p.needsUpdate = true;
  }

  /** Column of light. */
  beam(at: THREE.Vector3, color: string, r: number, h: number, dur: number) {
    const m = this.take('beam', () => {
      const q = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0), this.fxMat(`float n=texture2D(uDetail,vec2(vU.x*2.0,vU.y*0.7-uTime*0.5)).r; float a=(0.05+0.42*n)*pow(1.0-vU.y,1.5)*smoothstep(0.05,0.85,vF)*sin(uK*3.1416)*0.8; gl_FragColor=vec4(mix(uC,vec3(1.0),0.3)*a,a*0.2);`));
      q.renderOrder = 5;
      return q;
    });
    m.position.copy(at);
    const mat = this.tint(m, color);
    this.run('beam', m, dur, (k, o) => {
      mat.uniforms.uK.value = clamp(k, 0.02, 0.98);
      o.scale.set(r * (1.1 - k * 0.5), h, r * (1.1 - k * 0.5));
    });
  }

  bolt(from: THREE.Vector3, to: THREE.Vector3, color: string, w = 0.5, dur = 0.32) {
    const N = 14;
    const m = this.take('bolt', () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3));
      const uv: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= N; i++) {
        uv.push(0, i / N, 1, i / N);
        if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const q = new THREE.Mesh(g, this.fxMat(`float d=abs(vU.x-0.5)*2.0; float a=(smoothstep(1.0,0.0,d)*0.7+smoothstep(0.35,0.1,d))*(1.0-uK); gl_FragColor=vec4(mix(uC,vec3(1.0),smoothstep(0.5,0.1,d))*a*1.6,a*0.6);`));
      q.frustumCulled = false;
      q.renderOrder = 7;
      return q;
    });
    const p = m.geometry.attributes.position as THREE.BufferAttribute;
    const d = tmp.copy(to).sub(from);
    const len = d.length();
    const side = tmp2.set(-d.z, 0, d.x);
    if (side.lengthSq() < 1) side.set(rnd.range(-1, 1), 0, rnd.range(-1, 1));
    side.normalize();
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const j = i === 0 || i === N ? 0 : len * 0.035;
      const x = from.x + d.x * t + rnd.range(-j, j);
      const y = from.y + d.y * t;
      const z = from.z + d.z * t + rnd.range(-j, j);
      p.setXYZ(i * 2, x - side.x * w, y, z - side.z * w);
      p.setXYZ(i * 2 + 1, x + side.x * w, y, z + side.z * w);
    }
    p.needsUpdate = true;
    const mat = this.tint(m, color);
    this.run('bolt', m, dur, (k) => (mat.uniforms.uK.value = k));
  }

  /** Swords dropping out of the sky onto a circle. */
  swordRain(at: THREE.Vector3, r: number, n: number, color: string, land: (p: THREE.Vector3) => void) {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4;
      const d = Math.sqrt((i + 0.5) / n) * r;
      const x = at.x + Math.cos(a) * d;
      const z = at.z + Math.sin(a) * d;
      const y = this.world.ground(x, z, at.y + 2);
      const m = this.take('fall', () => this.glowSword());
      this.shine(m, color, 0);
      const delay = i / n;
      const rx = rnd.range(-0.16, 0.16);
      let hit = false;
      this.run('fall', m, 1.55, (k, o) => {
        const t = k * 1.55 - delay * 0.55;
        const f = clamp(t / 0.32);
        o.visible = t > 0;
        // The light flares as the sword falls, then dies in the ground.
        this.shine(o, color, f < 1 ? 1 : 0.7 * (1 - smooth(0.55, 0.95, k)));
        o.children[0].scale.y = 0.66 + (1 - f) * 0.9;
        o.scale.setScalar(2.1 * (k > 0.85 ? (1 - k) / 0.15 : 1));
        o.rotation.set(Math.PI + rx, a, rx);
        o.position.set(x + rx * (1 - f) * 20, y + 1.7 + (1 - f) * 22, z);
        if (f >= 1 && !hit) {
          hit = true;
          this.ring(tmp.set(x, y + 0.15, z), color, 1.5, 0.35);
          land(new THREE.Vector3(x, y, z));
        }
      });
    }
  }

  /** The giant golden hand. */
  palm(at: THREE.Vector3, yaw: number, r: number, land: () => void) {
    const m = this.take('palm', () => {
      const b = new Builder();
      const c = '#ffffff';
      b.box(1.1, 0.34, 1.15, { c, p: [0, 0, 0] }).ball(0.6, 1, { c, p: [0, 0, 0], s: [1, 0.36, 1.05] });
      for (let i = 0; i < 4; i++) {
        const x = -0.42 + i * 0.28;
        const l = [0.68, 0.82, 0.78, 0.58][i];
        b.cyl(0.12, 0.135, l, 8, { c, p: [x * 1.12, 0, 0.55 + l / 2], r: [Math.PI / 2, 0, x * 0.22] }).ball(0.125, 1, { c, p: [x * 1.25, 0, 0.55 + l] });
      }
      b.cyl(0.13, 0.17, 0.72, 8, { c, p: [0.78, 0, 0.18], r: [Math.PI / 2, 0, -0.75] }).cyl(0.42, 0.36, 0.8, 10, { c, p: [0, 0.05, -0.85], r: [Math.PI / 2, 0, 0] });
      const g = new THREE.Group();
      const body = new THREE.Mesh(b.build(), qiMat('#ffc23a', { opacity: 1.6, edge: 1.4, add: false }));
      const halo = new THREE.Mesh(body.geometry, qiMat('#ffd98a', { opacity: 0.8, edge: 2.4 }));
      halo.scale.setScalar(1.05);
      body.renderOrder = 6;
      halo.renderOrder = 7;
      g.add(body, halo);
      return g;
    });
    m.rotation.set(0, yaw, 0);
    let hit = false;
    this.run('palm', m, 1.7, (k, o) => {
      const t = k * 1.7;
      const drop = smooth(0.55, 0.82, t);
      o.position.set(at.x, at.y + lerp(30, r * 0.14, drop * drop), at.z);
      const s = r * 0.72 * smooth(0, 0.4, t) * (1 + smooth(1.1, 1.7, t) * 0.12);
      o.scale.set(s, s * (1 - smooth(1.1, 1.7, t) * 0.9), s);
      if (drop >= 1 && !hit) {
        hit = true;
        land();
      }
    });
  }

  shot(kind: 'crescent' | 'sword' | 'orb', o: Omit<Shot, 'mesh' | 'trail'> & { size?: number }) {
    const mesh = this.take(kind, () => {
      if (kind === 'sword') return this.glowSword();
      if (kind === 'orb') {
        const q = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 2), new THREE.MeshBasicMaterial({ fog: false }));
        return q;
      }
      // Two crossed blades of qi, tilted so they read from behind, with light tearing off their backs.
      const g = new THREE.RingGeometry(0.42, 1, 30, 3, Math.PI * 0.14, Math.PI * 0.72).rotateX(-Math.PI / 2).rotateY(Math.PI);
      const q = new THREE.Mesh(mergeGeometries([g.clone().rotateZ(0.62), g.clone().scale(0.8, 0.8, 0.8).rotateZ(-0.5)]), this.fxMat(`vec2 p=(vU-0.5)*2.0; float d=length(p); float ang=atan(p.x,p.y); float e=smoothstep(1.13,0.45,abs(ang));
        float edge=smoothstep(0.8-0.14*e,0.96,d)*smoothstep(1.0,0.98,d); float n=texture2D(uDetail,vec2(ang*0.9,d*0.35-uTime*1.4)).r; float back=smoothstep(0.42,0.95,d)*smoothstep(0.28,0.75,n+(d-0.7)*0.6);
        float a=min(1.0,(edge*1.2+back*1.1)*e); gl_FragColor=vec4(mix(uC*1.15,vec3(1.0),edge*edge*0.85)*a*1.5,a*0.92);`));
      q.renderOrder = 6;
      return q;
    }) as THREE.Mesh;
    if (kind === 'orb') (mesh.material as THREE.MeshBasicMaterial).color.set(o.color).lerp(new THREE.Color('#ffffff'), 0.4);
    if (kind === 'crescent') this.tint(mesh, o.color);
    if (kind === 'sword') this.shine(mesh, o.color, 0.9);
    mesh.scale.setScalar(o.size ?? 1);
    mesh.position.copy(o.pos);
    mesh.userData.kind = kind;
    this.aim(mesh, o.dir, kind);
    const s: Shot = { ...o, mesh, trail: 0 };
    this.shots.push(s);
    return s;
  }
  private aim(m: THREE.Object3D, d: THREE.Vector3, kind: string) {
    if (kind === 'sword') m.quaternion.setFromUnitVectors(tmp2.set(0, 1, 0), d);
    else m.lookAt(tmp2.copy(m.position).add(d));
  }

  update(dt: number) {
    const p = this.p;
    for (let i = 0; i < MAX; i++) {
      if (p.l[i] <= 0) continue;
      p.l[i] -= dt;
      const k = Math.max(0, p.l[i] / p.m[i]);
      const o = i * 3;
      const dr = Math.exp(-p.d[i] * dt);
      p.v[o] *= dr;
      p.v[o + 1] = p.v[o + 1] * dr - p.g[i] * dt;
      p.v[o + 2] *= dr;
      p.x[o] += p.v[o] * dt;
      p.x[o + 1] += p.v[o + 1] * dt;
      p.x[o + 2] += p.v[o + 2] * dt;
      p.s[i * 2] = p.z[i] * (0.4 + 0.6 * k);
      p.s[i * 2 + 1] = Math.min(1, k * 2.2) * Math.min(1, (1 - k) * 12 + 0.2);
    }
    const g = this.pts.geometry;
    g.attributes.position.needsUpdate = g.attributes.aC.needsUpdate = g.attributes.aS.needsUpdate = true;
    for (let i = this.timed.length - 1; i >= 0; i--) {
      const t = this.timed[i];
      t.t += dt;
      const k = Math.min(1, t.t / t.dur);
      t.f(k, t.o, dt);
      if (k >= 1) {
        t.free();
        this.timed.splice(i, 1);
      }
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.life -= dt;
      s.pos.addScaledVector(s.dir, s.speed * dt);
      s.mesh.position.copy(s.pos);
      this.aim(s.mesh, s.dir, s.mesh.userData.kind);
      s.trail += dt;
      if (s.trail > 0.022) {
        s.trail = 0;
        if (s.mesh.userData.kind === 'crescent')
          for (const q of [-1, 1]) {
            // Sparks peel off along the whole edge.
            const w = q * rnd.range(0.3, 1) * s.mesh.scale.x;
            this.spawn(s.pos.x + s.dir.z * w, s.pos.y + rnd.range(-0.8, 0.8), s.pos.z - s.dir.x * w, s.dir.x * 5, rnd.range(-0.5, 1.5), s.dir.z * 5, this.col(s.color), 0.34, 0.45, 0, 1.5);
          }
        this.spawn(s.pos.x, s.pos.y, s.pos.z, rnd.range(-0.5, 0.5), rnd.range(-0.5, 0.5), rnd.range(-0.5, 0.5), this.col(s.color), 0.3, 0.38, 0, 0);
      }
      if (s.step(s, dt) || s.life <= 0) {
        s.mesh.visible = false;
        this.group.remove(s.mesh);
        this.pools.get(s.mesh.userData.kind)!.push(s.mesh);
        this.shots.splice(i, 1);
      }
    }
  }
}

/** Ribbon following a moving point: sword edges and flight wakes. */
export class Trail {
  mesh: THREE.Mesh;
  private a: THREE.Vector3[] = [];
  private b: THREE.Vector3[] = [];
  private pos: Float32Array;
  private acc = 0;
  constructor(private n: number, color: string, private max = 0.75) {
    this.pos = new Float32Array(n * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < n; i++) {
      uv.push(0, i / (n - 1), 1, i / (n - 1));
      if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      this.a.push(V());
      this.b.push(V());
    }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...BLEND,
        side: THREE.DoubleSide,
        uniforms: { uC: { value: new THREE.Color(color).convertLinearToSRGB() }, uO: { value: 0 } },
        vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }',
        fragmentShader: 'varying vec2 vU; uniform vec3 uC; uniform float uO; void main(){ float a=pow(1.0-vU.y,1.6)*uO*smoothstep(0.0,0.4,vU.x)*smoothstep(1.0,0.7,vU.x); gl_FragColor=vec4(mix(uC,vec3(1.0),0.45)*a,a*0.5); }',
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
  }
  update(dt: number, a: THREE.Vector3, b: THREE.Vector3, on: number) {
    if (this.a[0].distanceToSquared(a) > 900) this.reset(a, b);
    // Sixty samples a second at most, so the ribbon is as long on a fast screen as on a slow one.
    this.acc += dt;
    if (this.acc >= 0.0155) {
      this.acc = Math.min(this.acc - 0.0155, 0.0155);
      this.a.unshift(this.a.pop()!);
      this.b.unshift(this.b.pop()!);
    }
    this.a[0].copy(a);
    this.b[0].copy(b);
    for (let i = 0; i < this.n; i++) {
      this.a[i].toArray(this.pos, i * 6);
      this.b[i].toArray(this.pos, i * 6 + 3);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    const u = (this.mesh.material as THREE.ShaderMaterial).uniforms.uO;
    u.value += (on * this.max - u.value) * (1 - Math.exp(-13.4 * dt));
    this.mesh.visible = u.value > 0.01;
  }
}
