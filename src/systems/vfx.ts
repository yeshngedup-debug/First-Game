import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, rnd, smooth, TAU } from '../core/math';
import { Builder, hdr, MARKS, propMat, U } from '../world/materials';
import { Flakes } from './flakes';
import { BLEND, lightMat, MISSILES, SHAPES, type Missile, type Shape } from './shapes';
import { Spirits } from './spirits';
import type { World } from '../world/world';
import { N } from '../world/heightfield';
import { HALF, SIZE } from '../world/layout';
import { Sparks, type Throw } from './sparks';
import { StrokeFx } from './strokefx';

const MAX = 900;
const V = () => new THREE.Vector3();
const tmp = V();
const tmp2 = V();
const tmpC = new THREE.Color();

/** How far to either side a wide sweep reaches, in radians. */
export const SWEEP = 1.3;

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
  /** Earth or smoke instead of light. */
  dust?: boolean;
}
export interface Shot {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  life: number;
  mesh: THREE.Object3D;
  color: string;
  trail: number;
  /** How far it is tipped over about the way it flies. */
  roll?: number;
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
  private p = { x: new Float32Array(MAX * 3), v: new Float32Array(MAX * 3), c: new Float32Array(MAX * 3), s: new Float32Array(MAX * 3), l: new Float32Array(MAX), m: new Float32Array(MAX), g: new Float32Array(MAX), d: new Float32Array(MAX), z: new Float32Array(MAX) };
  private dust = new Uint8Array(MAX);
  private head = 0;
  timed: Timed[] = [];
  /** Places where the picture itself is bent for a moment: where, how wide in metres, and how hard. */
  warps: { at: THREE.Vector3; r: number; k: number }[] = [];
  private pools = new Map<string, THREE.Object3D[]>();
  /** What blades and arts leave behind. */
  stroke = new StrokeFx(this);
  private steel = new Sparks(BLEND);
  /** Petals, ash, snow and leaves. */
  flakes = new Flakes();
  /** Holy beasts made of light. */
  spirits = new Spirits();

  constructor(private world: World) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p.x, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(this.p.c, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aS', new THREE.BufferAttribute(this.p.s, 3).setUsage(THREE.DynamicDrawUsage));
    this.pts = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        ...BLEND,
        uniforms: { uPx: { value: 600 }, uDetail: U.uDetail, uNight: U.uNight, uLandTop: U.uLandTop, uVeilT: U.uVeilT, uVeil: U.uVeil },
        vertexShader: `attribute vec3 aC; attribute vec3 aS; varying vec3 vC; varying float vA, vS; uniform float uPx; uniform highp sampler2D uLandTop; uniform sampler2D uVeilT; uniform vec4 uVeil;
          // Dust lies in the shade of hills and clouds like the ground it came from.
          float shade(vec3 w){ float s=textureLod(uLandTop,(w.xz+${HALF.toFixed(1)})/${SIZE.toFixed(1)}+${(0.5 / N).toFixed(7)},0.0).r; vec2 c=w.xz*0.00086+uVeil.xy;
            float veil=smoothstep(0.5,0.66,textureLod(uVeilT,c,1.0).g*0.75+textureLod(uVeilT,c*2.7+0.3,1.0).g*0.25)*uVeil.z; return smoothstep(-2.6,-0.1,w.y-s)*(1.0-veil); }
          void main(){ vC=aC; if(aS.y>1.5) vC*=mix(0.5,1.0,shade((modelMatrix*vec4(position,1.0)).xyz)); vA=aS.y; vS=aS.z; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=min(aS.x*uPx/max(0.4,-mv.z),160.0); }`,
        fragmentShader: hdr(`varying vec3 vC; varying float vA, vS; uniform sampler2D uDetail; uniform float uNight; void main(){ vec2 p=gl_PointCoord-0.5; float d=length(p)*2.0; float a=smoothstep(1.0,0.0,d);
          // Dust does not shine: it only lies in front of things. Torn at its edges, lit from above, no two clouds alike.
          if(vA>1.5){ float k=vA-2.0, r=vS*6.2832; vec2 q=vec2(p.x*cos(r)-p.y*sin(r),p.x*sin(r)+p.y*cos(r)); float n=texture2D(uDetail,q*0.55+vec2(vS*7.3,vS*3.1)).r*0.65+texture2D(uDetail,q*1.5+vS*5.0).r*0.35;
            a=smoothstep(1.0,0.45,d+(0.62-n)*1.1+(1.0-k)*0.35)*k*0.5*smoothstep(1.0,0.8,d); if(a<0.01) discard;
            // As bright as the ground it came from, however thin it is: what follows turns the colour into light only after it has been thinned.
            float lit=mix(1.05,0.1,uNight)*(0.62+0.4*n+0.5*(0.5-p.y)); gl_FragColor=vec4(vC*pow(max(0.0001,a*lit/2.2),0.4545),a); return; }
          a*=a*vA; if(a<0.01) discard;
          gl_FragColor=vec4(mix(vC,vec3(1.0),smoothstep(0.55,0.0,d)*0.65)*a*1.35, a*0.62); }`, 2.2),
      }),
    );
    this.pts.frustumCulled = false;
    this.pts.renderOrder = 5;
    this.group.add(this.pts, this.steel.mesh, this.flakes.mesh);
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
    p.s[i * 3] = size;
    p.s[i * 3 + 2] = rnd.next();
    p.z[i] = size;
    p.l[i] = p.m[i] = life;
    p.g[i] = grav;
    p.d[i] = drag;
    this.dust[i] = 0;
  }
  col(c: string) {
    // Particle colours are written straight to the screen, so keep them in display space.
    return tmpC.set(c).convertLinearToSRGB();
  }
  burst(at: THREE.Vector3, color: string, o: Burst = {}) {
    const c = this.col(color);
    const n = o.n ?? 14;
    const sp = o.speed ?? 5;
    if (o.dust) {
      for (let i = 0; i < n; i++) {
        const a = rnd.range(0, TAU), q = o.spread ?? 0.2, s = sp * rnd.range(0.35, 1);
        this.puff(at.x + Math.cos(a) * q, at.y + 0.1, at.z + Math.sin(a) * q, Math.cos(a) * s, (o.up ?? 0.6) * rnd.range(0.4, 1), Math.sin(a) * s, color, (o.size ?? 0.5) * rnd.range(0.7, 1.5), (o.life ?? 0.7) * rnd.range(0.7, 1.2), o.drag ?? 3);
      }
      return;
    }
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
  /** Sparks struck off along `dir`. */
  sparks(at: THREE.Vector3, dir: THREE.Vector3, color: string, o: Throw = {}) {
    this.steel.fly(at, dir, this.col(color), this.world.ground(at.x, at.z, at.y), o);
  }
  /** One soft speck of dust or mist. */
  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: string, size: number, life: number, drag: number) {
    const i = this.head;
    this.spawn(x, y, z, vx, vy, vz, this.col(color).multiplyScalar(this.world.shine(x, y, z)), size, life, -0.4, drag);
    this.dust[i] = 1;
  }
  /** What one would stand on there. */
  floor(x: number, z: number, y: number) {
    return this.world.ground(x, z, y);
  }
  bolt(from: THREE.Vector3, to: THREE.Vector3, color: string, w = 0.5, dur = 0.32) {
    this.stroke.bolt(from, to, color, w, dur);
  }
  mote(x: number, y: number, z: number, color: string, size = 0.16, life = 1.6, vy = 0.5) {
    this.spawn(x, y, z, rnd.range(-0.25, 0.25), vy, rnd.range(-0.25, 0.25), this.col(color), size, life, 0, 0.4);
  }

  take<T extends THREE.Object3D>(key: string, make: () => T): T {
    const pool = this.pools.get(key) ?? [];
    this.pools.set(key, pool);
    const o = (pool.pop() as T) ?? make();
    o.visible = true;
    this.group.add(o);
    return o;
  }
  run(key: string, o: THREE.Object3D, dur: number, f: Timed['f']) {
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
  /** Comet tails that chase six circling swords. Turn it with uK, in radians. */
  orbit() {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), this.fxMat(`vec2 p=(vU-0.5)*2.0; float r=length(p); float g=fract((atan(-p.y,p.x)-uK)/0.78539816);
      float w=mix(0.012,0.075,g); float a=smoothstep(w,0.0,abs(r-0.86-g*0.02))*pow(1.0-g,1.8); a+=smoothstep(0.88,0.2,abs(r-0.45)*2.0)*0.05; if(a<0.004) discard;
      gl_FragColor=vec4(mix(uC,vec3(1.0),pow(1.0-g,6.0)*0.7)*a*1.3,a*0.5);`));
    q.renderOrder = 5;
    q.frustumCulled = false;
    return q;
  }
  paint(o: THREE.Object3D, c: string, k: number) {
    this.tint(o, c).uniforms.uK.value = k;
  }
  private fxMat = lightMat;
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
      const q = new THREE.Mesh(g, this.fxMat(`float h=uK*1.75; float t=vU.x,r=vU.y; float front=smoothstep(h+0.02,h-0.04,t), tail=smoothstep(h-1.0,h-0.1,t); float n=texture2D(uDetail,vec2(t*0.55-uTime*0.4,r*1.9)).r, n2=texture2D(uDetail,vec2(t*1.4-uTime,r*5.5)).r;
        float edge=smoothstep(0.86,0.97,r)*smoothstep(1.0,0.985,r), body=pow(max(0.0001,r),2.4)*(0.15+1.05*n2)*smoothstep(0.25,0.6,n+r*0.35-(1.0-tail)*0.4); float a=(edge*1.25*tail+body*tail*tail)*front*(1.0-smoothstep(0.6,1.0,uK))*smoothstep(0.0,0.1,t)*smoothstep(1.0,0.9,t); if(a<0.008) discard;
        gl_FragColor=vec4(mix(uC,vec3(1.0),clamp(edge*0.9+smoothstep(h-0.25,h,t)*0.4,0.0,1.0))*a*1.4,a*0.5);`));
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
  ring(at: THREE.Vector3, color: string, r: number, dur = 0.5, vertical = 0, axis?: THREE.Vector3) {
    const m = this.take('ring', () => {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), this.fxMat(`float d=length(vU-0.5)*2.0; float e=0.25+0.75*uK; float a=smoothstep(e-0.28*(1.0-uK*0.7),e,d)*smoothstep(e+0.02,e,d); a*=1.0-uK*uK; if(a<0.01) discard; gl_FragColor=vec4(mix(uC,vec3(1.0),0.3)*a*1.2,a*0.6);`));
      q.renderOrder = 4;
      return q;
    });
    m.position.copy(at);
    m.rotation.set(vertical, 0, 0);
    // Standing across a line of flight rather than lying on the ground.
    if (axis) m.quaternion.setFromUnitVectors(tmp2.set(0, 1, 0), axis);
    m.scale.setScalar(r);
    const mat = this.tint(m, color);
    this.run('ring', m, dur, (k) => (mat.uniforms.uK.value = 1 - (1 - k) * (1 - k)));
  }

  /** Where warnings lie on the ground, each from one point to another and so wide about that line. The grass bows out of their way: see meadow.ts. */
  private bowed: { x: number; z: number; x1: number; z1: number; r: number; t: number; dur: number }[] = [];
  /** What is coming is felt before it lands: the grass goes flat under it, or it would hide the mark. */
  private bow(x: number, z: number, r: number, dur: number, x1 = x, z1 = z) {
    this.bowed.push({ x, z, x1, z1, r, t: 0, dur });
  }
  /** Tells the grass of the marks nearest to the hero. */
  private press(dt: number) {
    const all = this.bowed;
    for (let i = all.length - 1; i >= 0; i--) if ((all[i].t += dt) > all[i].dur + 0.5) all.splice(i, 1);
    const p = U.uPlayer.value;
    const far = (q: { x: number; z: number }) => Math.hypot(q.x - p.x, q.z - p.z);
    const near = all.length > MARKS ? [...all].sort((a, b) => far(a) - far(b)) : all;
    const n = Math.min(MARKS, near.length);
    for (let i = 0; i < n; i++) {
      const q = near[i];
      U.uBowAt.value[i].set(q.x, q.z, q.x1, q.z1);
      U.uBowBy.value[i].set(q.r, smooth(0, 0.16, q.t) * (1 - smooth(q.dur, q.dur + 0.5, q.t)));
    }
    // What room is left goes to the nearest of those who would otherwise vanish in the tall grass.
    const low = this.trod.sort((a, b) => far(a) - far(b)).slice(0, MARKS - n);
    low.forEach((q, i) => {
      U.uBowAt.value[n + i].set(q.x, q.z, q.x1, q.z1);
      U.uBowBy.value[n + i].set(q.r, 0.72);
    });
    U.uBowN.value = n + low.length;
    this.trod.length = 0;
  }
  /** Beasts too low to be seen over the grass, told anew with every frame: where they stand and how much they press down. */
  private trod: { x: number; z: number; x1: number; z1: number; r: number }[] = [];
  tread(x: number, z: number, r: number, x1 = x, z1 = z) {
    this.trod.push({ x, z, x1, z1, r });
  }
  /** Warns of a bolt out of the sky at `at`, on the ground and, if `who` hangs above it, at their height too. True: they do. */
  skyMark(at: THREE.Vector3, who: THREE.Vector3, r: number, dur: number, color: string) {
    this.circle(at, r, dur, color);
    if (who.y - at.y < 3) return false;
    this.circle(tmp2.set(at.x, who.y - 0.1, at.z), r, dur, color, true);
    return true;
  }
  /** Ground warning that fills as the blow nears. It hugs the terrain, or lies level in the air if it is meant for somebody up there. */
  circle(at: THREE.Vector3, r: number, dur: number, color = '#ff4a3a', aloft = false) {
    const m = this.take('circle', () => {
      const q = new THREE.Mesh(new THREE.RingGeometry(0.001, 1, 28, 4).rotateX(-Math.PI / 2), this.fxMat(`float d=length(vU-0.5)*2.0; float a=0.26*step(d,uK)+0.95*smoothstep(0.93,0.965,d)*step(d,0.998)+0.35*smoothstep(uK-0.1,uK,d)*step(d,uK); gl_FragColor=vec4(uC*a,a*0.75);`));
      q.renderOrder = 3;
      (q.material as THREE.Material).polygonOffset = true;
      (q.material as THREE.Material).polygonOffsetFactor = -4;
      q.frustumCulled = false;
      return q;
    });
    if (aloft) {
      m.position.copy(at);
      m.rotation.set(0, 0, 0);
      m.scale.set(r, 1, r);
      const p = m.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setY(i, 0);
      p.needsUpdate = true;
    } else {
      this.drape(m, at, 0, r, r);
      this.bow(at.x, at.z, r, dur);
    }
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
    this.bow(at.x, at.z, w / 2, dur, at.x + Math.sin(yaw) * len, at.z + Math.cos(yaw) * len);
    const mat = this.tint(m, color);
    return this.run('lane', m, dur, (k) => (mat.uniforms.uK.value = k));
  }
  /** Ground warning for a wide sweep: everything before it, `SWEEP` to either side. */
  fan(at: THREE.Vector3, yaw: number, r: number, dur: number, color = '#ff4a3a') {
    const m = this.take('fan', () => {
      const q = new THREE.Mesh(new THREE.RingGeometry(0.001, 1, 28, 4, -Math.PI / 2 - SWEEP, SWEEP * 2).rotateX(-Math.PI / 2), this.fxMat(`vec2 p=(vU-0.5)*2.0; float d=length(p); float rim=max(smoothstep(0.93,0.965,d)*step(d,0.998),smoothstep(0.05,0.03,d*(${SWEEP.toFixed(3)}-abs(atan(p.x,-p.y)))));
        float a=0.26*step(d,uK)+0.95*rim+0.35*smoothstep(uK-0.1,uK,d)*step(d,uK); gl_FragColor=vec4(uC*a,a*0.75);`));
      q.renderOrder = 3;
      (q.material as THREE.Material).polygonOffset = true;
      (q.material as THREE.Material).polygonOffsetFactor = -4;
      q.frustumCulled = false;
      return q;
    });
    this.drape(m, at, yaw, r, r);
    this.bow(at.x + Math.sin(yaw) * r * 0.35, at.z + Math.cos(yaw) * r * 0.35, r * 0.75, dur);
    const mat = this.tint(m, color);
    return this.run('fan', m, dur, (k) => (mat.uniforms.uK.value = k));
  }
  /** An iron chain with a hook at its end, for as long as `dur`. `ends` says where the hand and the hook are. */
  chain(dur: number, ends: (k: number, hand: THREE.Vector3, hook: THREE.Vector3) => void) {
    const LINK = 0.15;
    const m = this.take('chain', () => {
      const b = new Builder();
      const c = '#8d95a3';
      b.add(new THREE.TorusGeometry(0.34, 0.05, 7, 16, Math.PI * 1.25), { c: '#aab4c4', p: [0, 0, 0.12], r: [0, Math.PI / 2, 0] });
      b.add(new THREE.ConeGeometry(0.05, 0.2, 7), { c: '#d5dde8', p: [0, -0.3, 0.32], r: [-1.9, 0, 0] });
      const hook = new THREE.Mesh(b.build(), propMat);
      const links = new Builder();
      for (let i = 0; i < 100; i++) links.add(new THREE.TorusGeometry(0.07, 0.021, 5, 10), { c, p: [0, 0, -0.2 - i * LINK], s: [1, 0.68, 1.35], r: [Math.PI / 2, 0, (i % 2) * Math.PI / 2] });
      const line = new THREE.Mesh(links.build(), propMat);
      line.frustumCulled = hook.frustumCulled = false;
      line.castShadow = hook.castShadow = true;
      const g = new THREE.Group();
      g.add(line, hook);
      return g;
    });
    const line = (m.children[0] as THREE.Mesh).geometry;
    const each = (line.index ? line.index.count : line.attributes.position.count) / 100;
    const [hand, hook] = [V(), V()];
    return this.run('chain', m, dur, (k) => {
      ends(k, hand, hook);
      m.position.copy(hook);
      tmp2.copy(hook).sub(hand);
      const far = tmp2.length();
      if (far > 0.05) m.lookAt(tmp2.add(hook));
      // Only as many links as there are between the hand and the hook.
      line.setDrawRange(0, Math.max(0, Math.min(100, Math.round((far - 0.2) / LINK))) * each);
    });
  }
  drape(m: THREE.Mesh, at: THREE.Vector3, yaw: number, sx: number, sz: number) {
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

  /** Space gives way round a point and springs back. */
  warp(at: THREE.Vector3, r: number, force = 1, dur = 0.5) {
    const w = { at: at.clone(), r, k: 0 };
    this.warps.push(w);
    this.timed.push({ o: this.group, t: 0, dur, f: (k) => (w.k = force * Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5) * (1 - k) * (1 - k)), free: () => this.warps.splice(this.warps.indexOf(w), 1) });
  }

  /** Fire let go all at once: a ball that tears open as it grows. */
  blast(at: THREE.Vector3, color: string, r: number, dur = 0.5) {
    const m = this.take('blast', () => {
      // Billows, rather than one ball.
      const lobes: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 20; i++) {
        const [a, u] = [i * 2.4, i / 19];
        const w = 0.56 * Math.sqrt(1 - (u * 1.5 - 0.6) ** 2);
        lobes.push(new THREE.SphereGeometry(0.22 + 0.26 * ((i * 7) % 10) / 10, 12, 9).rotateY(i * 1.3).translate(Math.cos(a) * w, u * 0.85 - 0.12, Math.sin(a) * w));
      }
      // Bent out of round, so that tongues and hollows show instead of balls.
      const all = mergeGeometries(lobes), at3 = all.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < at3.count; i++) {
        const [x, y, z] = [at3.getX(i), at3.getY(i), at3.getZ(i)];
        const s = 1 + 0.16 * Math.sin(x * 7.3 + z * 4.1) * Math.sin(y * 8.7 + x * 3) + 0.1 * Math.sin(z * 13.7 + y * 11.3) * Math.sin(x * 12.1);
        at3.setXYZ(i, x * s, y * s + 0.05 * Math.sin(x * 15 + z * 9), z * s);
      }
      all.computeVertexNormals();
      const q = new THREE.Mesh(all, this.fxMat(`float n=texture2D(uDetail,vU*vec2(1.6,1.0)+vec2(0.0,-uK*0.5)).r*0.55+texture2D(uDetail,vU*vec2(4.3,2.7)+uK*0.3).r*0.45;
        float e=uK*1.05-0.12; float a=smoothstep(e,e+0.3,n*0.85+vF*0.25)*smoothstep(0.05,0.75,vF+(n-0.45)*1.9)*(1.0-smoothstep(0.55,1.0,uK)); if(a<0.01) discard;
        float heat=clamp(vF*0.5+n*1.2-0.42-uK*1.1,0.0,1.0); vec3 c=mix(uC*vec3(0.42,0.2,0.16),uC,smoothstep(0.0,0.4,heat)); c=mix(c,vec3(1.0,0.7,0.12),smoothstep(0.35,0.8,heat));
        gl_FragColor=vec4(c*a*0.92,a*0.95);`));
      q.renderOrder = 6;
      return q;
    });
    m.position.copy(at);
    m.rotation.set(0, rnd.range(0, TAU), rnd.range(-0.4, 0.4));
    const mat = this.tint(m, color);
    return this.run('blast', m, dur, (k, o) => {
      mat.uniforms.uK.value = k;
      o.scale.setScalar(r * (0.3 + 0.7 * (1 - (1 - k) ** 4)));
    });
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

  /** A column of light that stands for as long as it is wanted. Whoever asks for it moves it and takes it away: `uK` is how strong it is. */
  pillar(color: string) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0), this.fxMat(`float n=texture2D(uDetail,vec2(vU.x*2.0,vU.y*9.0-uTime*0.22)).r; float core=smoothstep(0.1,0.95,vF); float a=(0.3+0.6*n)*core*pow(1.0-vU.y,0.8)*uK; gl_FragColor=vec4(mix(uC,vec3(1.0,0.86,0.7),0.34*core*n)*a,a*0.62);`));
    m.renderOrder = 5;
    m.frustumCulled = false;
    this.tint(m, color);
    return m;
  }

  /** Keeps what is let fly tied to whoever let it fly: see `carry` of the player. */
  bind: <A extends unknown[], R>(f: (...a: A) => R) => (...a: A) => R = (f) => f;
  shot(kind: 'crescent' | 'sword' | 'orb' | Missile, o: Omit<Shot, 'mesh' | 'trail'> & { size?: number }) {
    const mesh = this.take(kind, () => {
      if (kind === 'sword') return StrokeFx.sword();
      if (kind === 'crescent') return StrokeFx.crescent();
      if (kind in MISSILES) return MISSILES[kind as Missile]();
      // A burning drop: white at its heart, coloured at its skin, and its tail torn off by the wind of its own flight.
      const rim: THREE.Vector2[] = [];
      for (let i = 0; i <= 18; i++) {
        const [a, u] = [Math.min(1, i / 6) * Math.PI * 0.5, Math.max(0, i - 6) / 12];
        rim.push(new THREE.Vector2(0.3 * Math.sin(a) * (1 - u) ** 0.75 + 0.002, 0.3 * Math.cos(a) - u * 1.7));
      }
      const q = new THREE.Mesh(new THREE.LatheGeometry(rim, 18).rotateX(Math.PI / 2), this.fxMat(`float t=max(0.0,vU.y*1.5-0.5); float n=texture2D(uDetail,vec2(vU.x*2.0,t*0.55+uTime*1.7)).r; float body=smoothstep(0.05,0.75,vF);
        float lick=1.0-smoothstep(0.12+0.5*n,0.35+0.75*n,t); float a=body*lick; float hot=smoothstep(0.3,0.95,vF)*(1.0-smoothstep(0.0,0.4,t+n*0.2-0.06));
        if(a<0.01) discard; vec3 c=mix(uC*uC*(0.55+0.6*n),uC,smoothstep(0.1,0.7,vF)*(1.0-t*0.7)); c=mix(c,min(vec3(1.0),uC+vec3(0.1,0.42,0.1)),hot); gl_FragColor=vec4(c*a,a*0.94);`));
      q.renderOrder = 6;
      q.frustumCulled = false;
      return q;
    }) as THREE.Mesh;
    if (kind !== 'sword') this.tint(mesh, o.color);
    if (kind === 'sword') this.stroke.shine(mesh, o.color, 1, 1);
    mesh.scale.setScalar(o.size ?? 1);
    mesh.position.copy(o.pos);
    mesh.userData.kind = kind;
    this.aim(mesh, o.dir, kind, o.roll);
    const s: Shot = { ...o, step: o.step && this.bind(o.step), mesh, trail: 0 };
    this.shots.push(s);
    return s;
  }
  /** Something of light that stands there for `dur` seconds. `f` moves it, and gives how strong it is. */
  stand(kind: Shape, color: string, dur: number, f: (k: number, o: THREE.Object3D, dt: number) => number) {
    const m = this.take(kind, SHAPES[kind]) as THREE.Object3D;
    const c = this.col(color).clone();
    const mats: THREE.ShaderMaterial[] = [];
    m.traverse((o) => mats.push((o as THREE.Mesh).material as THREE.ShaderMaterial));
    for (const q of mats) q.uniforms.uC.value.copy(c);
    return this.run(kind, m, dur, (k, o, dt) => {
      const v = f(k, o, dt);
      for (const q of mats) q.uniforms.uK.value = v;
      o.visible = v > 0.004;
    });
  }
  private aim(m: THREE.Object3D, d: THREE.Vector3, kind: string, roll = 0) {
    if (kind === 'sword') m.quaternion.setFromUnitVectors(tmp2.set(0, 1, 0), d);
    else {
      m.lookAt(tmp2.copy(m.position).add(d));
      if (roll) m.rotateZ(roll);
    }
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
      p.s[i * 3] = p.z[i] * (this.dust[i] ? 1.7 - 1.1 * k : 0.4 + 0.6 * k);
      p.s[i * 3 + 1] = Math.min(1, k * 2.2) * Math.min(1, (1 - k) * 12 + 0.2) + (this.dust[i] ? 2 : 0);
    }
    const g = this.pts.geometry;
    g.attributes.position.needsUpdate = g.attributes.aC.needsUpdate = g.attributes.aS.needsUpdate = true;
    this.steel.update(dt);
    this.flakes.update(dt);
    this.press(dt);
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
      this.aim(s.mesh, s.dir, s.mesh.userData.kind, s.roll);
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
