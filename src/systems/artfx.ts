import * as THREE from 'three';
import { clamp, lerp, rnd, smooth, TAU } from '../core/math';
import { bareSword, type Humanoid } from '../entities/humanoid';
import { hdr, U } from '../world/materials';
import type { Vfx } from './vfx';

/** Half additive, half opaque, like every other effect: light adds, and the dark inside a wound in space covers. */
const OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const M = new THREE.Matrix4();
const M2 = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const P = new THREE.Vector3();
const W = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** A ribbon that lies along an axis in the world and always turns its flat side to the eye. */
const ALONG = `uniform vec3 uAxis; uniform vec2 uSize; varying vec2 vU; varying vec3 vD;
  void main(){ vU = uv; vec3 c = modelMatrix[3].xyz, e = cameraPosition - c; vec3 u = normalize(cross(e, uAxis));
    vec3 w = c + uAxis * position.x * uSize.x + u * position.y * uSize.y; vD = w - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`;

/** Bodies made of light: the shape a body had a moment ago, or the giant that copies it. */
const BODY_VERT = `#include <common>
  #include <skinning_pars_vertex>
  varying vec3 vN, vW; varying float vH; uniform float uFoot, uTall;
  void main(){
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vec4 w = modelMatrix * vec4(transformed, 1.0); vW = w.xyz; vH = (w.y - uFoot) / uTall; vN = normalize(mat3(modelMatrix) * objectNormal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const SWORD_VERT = `varying vec3 vN, vW; varying float vH; uniform float uFoot, uTall;
  void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vH = (w.y - uFoot) / uTall; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;

type Light = Record<'uC' | 'uK' | 'uTime' | 'uFoot' | 'uTall' | 'uDetail', { value: any }>;

/** A copy of a person in light. It holds one pose, or follows along at another size. */
class Shade {
  group = new THREE.Group();
  private body: THREE.SkinnedMesh;
  private sword: THREE.Mesh;
  private skel: THREE.Skeleton;
  constructor(who: Humanoid, frag: string, public u: Light, solid = false) {
    const src = who.rig.mesh;
    this.skel = new THREE.Skeleton(src.skeleton.bones, src.skeleton.boneInverses);
    this.skel.computeBoneTexture();
    // The bones belong to somebody else: this one only ever takes a copy of where they are.
    this.skel.update = () => {};
    const make = (vertexShader: string) => new THREE.ShaderMaterial({ ...OVER, uniforms: u, vertexShader, fragmentShader: hdr(frag, 2.2), depthWrite: solid });
    this.body = new THREE.SkinnedMesh(src.geometry, make(BODY_VERT));
    this.body.bind(this.skel, new THREE.Matrix4());
    this.sword = new THREE.Mesh(who.weapon.geometry, make(SWORD_VERT));
    this.sword.matrixAutoUpdate = this.sword.matrixWorldAutoUpdate = false;
    for (const m of [this.body, this.sword]) {
      m.frustumCulled = false;
      m.renderOrder = 6;
      this.group.add(m);
    }
    if (solid) {
      // First where it is, then what it looks like, so that no fold shows through another.
      const hide = (vertexShader: string) => new THREE.ShaderMaterial({ uniforms: u, vertexShader, fragmentShader: 'varying float vH; uniform float uK; void main(){ if (vH < 0.4 || uK < 0.2) discard; gl_FragColor = vec4(0.0); }', colorWrite: false });
      const b = new THREE.SkinnedMesh(src.geometry, hide(BODY_VERT));
      b.bind(this.skel, new THREE.Matrix4());
      b.frustumCulled = false;
      b.renderOrder = 5.5;
      this.group.add(b);
    }
  }
  /** Takes on the pose the person has now, moved by `by` if it is given. */
  copy(who: Humanoid, by?: THREE.Matrix4) {
    who.group.updateMatrixWorld(true);
    const s = who.rig.mesh.skeleton;
    s.update();
    const to = this.skel.boneMatrices as Float32Array;
    const n = s.bones.length;
    if (!by) to.set((s.boneMatrices as Float32Array).subarray(0, n * 16));
    else for (let i = 0; i < n; i++) M.fromArray(s.boneMatrices as Float32Array, i * 16).premultiply(by).toArray(to, i * 16);
    this.skel.boneTexture!.needsUpdate = true;
    this.sword.geometry = who.weapon.geometry;
    this.sword.visible = who.weapon.visible;
    this.sword.matrixWorld.copy(who.weapon.matrixWorld);
    if (by) this.sword.matrixWorld.premultiply(by);
  }
  dispose() {
    this.group.removeFromParent();
    this.skel.dispose();
    this.group.children.forEach((m) => ((m as THREE.Mesh).material as THREE.Material).dispose());
  }
}

const SWORDS = 44;
/** One of the swords that stand in a Sword Domain. */
export interface Blade {
  /** Where it waits. */
  at: THREE.Vector3;
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  /** Seconds in what it is doing now. */
  t: number;
  flying: boolean;
}

/** The great effects: wounds in space, afterimages, the ice lotus, the golden giant, the domain, the sword over the sky. */
export class ArtFx {
  constructor(private v: Vfx) {}

  private along(key: string, frag: string) {
    return this.v.take(key, () => {
      const q = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({ ...OVER, side: THREE.DoubleSide, uniforms: { uAxis: { value: new THREE.Vector3(1, 0, 0) }, uSize: { value: new THREE.Vector2(1, 1) }, uC: { value: new THREE.Color() }, uK: { value: 0 }, uSeed: { value: 0 }, uTime: U.uTime, uDetail: U.uDetail }, vertexShader: ALONG, fragmentShader: hdr(`varying vec2 vU; varying vec3 vD; uniform vec3 uC; uniform float uK, uSeed, uTime; uniform sampler2D uDetail;\n${frag}`, 2.2) }),
      );
      q.frustumCulled = false;
      q.renderOrder = 7;
      return q;
    });
  }

  /**
   * A cut in space itself. Its lips part on the dark between the stars, which stays where it is while the cut moves over it,
   * as things behind a window do. Cracks run out from it, and it heals from the ends inwards.
   */
  rift(at: THREE.Vector3, axis: THREE.Vector3, len: number, dur = 0.6, color = '#a99cff', wide = 0.34) {
    const m = this.along('rift', `float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float stars(vec2 q, float n){ vec2 i = floor(q * n), f = fract(q * n) - 0.5; float h = hash(i); vec2 o = vec2(hash(i + 7.0), hash(i + 13.0)) * 0.6 - 0.3; return step(0.8, h) * smoothstep(0.13, 0.0, length(f - o)) * (h - 0.72) * 4.0; }
      void main(){
        vec2 p = (vU - 0.5) * 2.0; float in0 = smoothstep(0.0, 0.14, uK), out0 = 1.0 - smoothstep(0.6, 1.0, uK);
        float e = max(0.02, in0 * mix(0.55, 1.0, sqrt(out0)));
        float x = p.x / e;
        // Corners at uneven steps, joined by straight edges: each lip has its own.
        float s1 = p.x * 5.0 + uSeed * 31.0, i1 = floor(s1), f1 = s1 - i1, up = step(0.0, p.y) * 57.0, j0 = hash(vec2(i1, 3.0 + up)), j1 = hash(vec2(i1 + 1.0, 3.0 + up));
        float s2 = p.x * 13.0 - uSeed * 17.0, i2 = floor(s2), f2 = s2 - i2, k0 = hash(vec2(i2, 9.0 + up)), k1 = hash(vec2(i2 + 1.0, 9.0 + up));
        float tooth = mix(j0, j1, f1) * 0.62 + mix(k0, k1, f2) * 0.3;
        float y = p.y + (texture2D(uDetail, vec2(p.x * 0.05 + uSeed, 0.31)).r - 0.5) * 0.26 * out0;
        float lens = pow(max(0.0, 1.0 - x * x), 0.85), h = out0 * smoothstep(0.02, 0.2, uK) * 0.46 * lens * (0.4 + tooth);
        float d = abs(y) - h, inside = smoothstep(0.012, -0.012, d) * step(abs(x), 1.0) * step(0.004, h);
        vec3 r = normalize(vD); vec2 q = vec2(atan(r.z, r.x), r.y) * 2.4;
        float neb = texture2D(uDetail, q * 0.23 + uTime * 0.006).r * texture2D(uDetail, q * 0.61 - uTime * 0.01).r;
        vec3 deep = vec3(0.01, 0.004, 0.03) + uC * uC * pow(neb * 2.2, 3.0) * 0.32 + uC * 0.22 * exp(d * 13.0) + vec3(0.9, 0.92, 1.0) * (stars(q, 11.0) + stars(q + 3.7, 23.0) * 0.7);
        float edge = (exp(-abs(d) * 58.0) * 1.5 + exp(-max(d, 0.0) * 8.0) * 0.3 * (1.0 - inside)) * smoothstep(1.06, 0.8, abs(x)) * smoothstep(0.0, 0.05, lens + 0.05) * in0 * (1.0 - smoothstep(0.86, 1.0, uK));
        float c1 = abs(texture2D(uDetail, p * vec2(0.42, 0.16) + uSeed).r - 0.5), crack = smoothstep(0.016, 0.0, c1) * exp(-max(d, 0.0) * 5.0) * out0 * in0 * step(0.0, d) * lens;
        float fade = smoothstep(1.0, 0.7, abs(p.y));
        vec3 rim = mix(uC, vec3(1.0), clamp(edge * 0.75, 0.0, 1.0)) * (edge * 1.25 + crack * 0.8) * fade;
        float a = clamp(inside * 0.98 + (edge * 0.4 + crack * 0.3) * fade, 0.0, 1.0); if (a < 0.004) discard;
        gl_FragColor = vec4(deep * inside * (1.0 - clamp(edge * 0.6, 0.0, 1.0)) + rim, a); }`);
    m.position.copy(at);
    const u = (m.material as THREE.ShaderMaterial).uniforms;
    u.uAxis.value.copy(axis).normalize();
    u.uSize.value.set(len / 2, (len / 2) * wide * 1.6);
    u.uC.value.copy(this.v.col(color));
    u.uSeed.value = rnd.next();
    this.v.run('rift', m, dur, (k) => (u.uK.value = k));
  }

  /** A line of light left hanging where somebody passed too fast to be seen. */
  streak(from: THREE.Vector3, to: THREE.Vector3, color: string, w = 0.7, dur = 0.32) {
    const m = this.along('streak', `void main(){ float y = abs(vU.y - 0.5) * 2.0, n = texture2D(uDetail, vec2(vU.x * 3.0 + uSeed, vU.y * 0.8)).r; float tail = smoothstep(uK * 1.15 - 0.2, uK * 1.15 + 0.1, vU.x) * smoothstep(1.0, 0.96, vU.x);
      float a = (exp(-y * 9.0) + exp(-y * 3.0) * 0.32 * n) * tail * (1.0 - uK) * smoothstep(1.0, 0.6, y); if (a < 0.004) discard; gl_FragColor = vec4(mix(uC, vec3(1.0), exp(-y * 14.0)) * a * 1.5, a * 0.4); }`);
    m.position.copy(from).lerp(to, 0.5);
    const u = (m.material as THREE.ShaderMaterial).uniforms;
    u.uAxis.value.copy(to).sub(from);
    const len = u.uAxis.value.length() || 1;
    u.uAxis.value.divideScalar(len);
    u.uSize.value.set(len / 2, w);
    u.uC.value.copy(this.v.col(color));
    u.uSeed.value = rnd.next();
    this.v.run('streak', m, dur, (k) => (u.uK.value = k));
  }

  /** Splinters of space, or of ice, thrown out from a point. */
  shards(at: THREE.Vector3, r: number, color: string, size = 0.3, dur = 0.9, fall = 0) {
    const n = 40;
    const m = this.v.take('shards', () => {
      const pos: number[] = [];
      const dir: number[] = [];
      const spin: number[] = [];
      for (let i = 0; i < n; i++) {
        const a = i * 2.399963, y = 1 - ((i + 0.5) / n) * 2, s = Math.sqrt(1 - y * y);
        const far = 0.35 + 0.65 * ((i * 0.618) % 1), big = 0.45 + ((i * 0.377) % 1);
        const ax = [Math.sin(i * 7.1), Math.cos(i * 3.3), Math.sin(i * 1.7)];
        // A long, uneven splinter with a ridge, so that it has faces to catch the light.
        const c = [[-0.35, -0.8, 0], [0.4, -0.5, 0.05], [0.1, 1, 0], [0.02, -0.1, 0.24]].map((q) => q.map((v) => v * big));
        for (const f of [[0, 1, 3], [1, 2, 3], [2, 0, 3], [0, 2, 1]]) for (const j of f) {
          pos.push(...c[j]);
          dir.push(Math.cos(a) * s * far, y * far, Math.sin(a) * s * far);
          spin.push(...ax, 4 + (i % 7));
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 3));
      g.setAttribute('aSpin', new THREE.Float32BufferAttribute(spin, 4));
      g.computeVertexNormals();
      const q = new THREE.Mesh(g, new THREE.ShaderMaterial({
        ...OVER, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0 }, uR: { value: 1 }, uS: { value: 1 }, uFall: { value: 0 } },
        vertexShader: `attribute vec3 aDir; attribute vec4 aSpin; uniform float uK, uR, uS, uFall; varying float vF;
          vec3 turn(vec3 v, vec3 a, float t){ return v * cos(t) + cross(a, v) * sin(t) + a * dot(a, v) * (1.0 - cos(t)); }
          void main(){ vec3 a = normalize(aSpin.xyz); float t = uK * aSpin.w, go = 1.0 - pow(1.0 - uK, 3.0); vec3 n = turn(normal, a, t), w = (modelMatrix * vec4(aDir * uR * (0.15 + 0.85 * go) + turn(position, a, t) * uS * (1.0 - uK * uK), 1.0)).xyz; w.y -= uFall * uK * uK;
            vF = abs(dot(n, normalize(cameraPosition - w))); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
        fragmentShader: hdr('uniform vec3 uC; uniform float uK; varying float vF; void main(){ float g = pow(1.0 - vF, 2.0) + pow(vF, 18.0) * 1.6; float a = (0.25 + g) * (1.0 - smoothstep(0.55, 1.0, uK)); gl_FragColor = vec4(mix(uC, vec3(1.0), clamp(g, 0.0, 1.0) * 0.7) * a, a * 0.55); }', 2.2),
      }));
      q.frustumCulled = false;
      q.renderOrder = 7;
      return q;
    });
    m.position.copy(at);
    const u = (m.material as THREE.ShaderMaterial).uniforms;
    u.uC.value.copy(this.v.col(color));
    [u.uR.value, u.uS.value, u.uFall.value] = [r, size, fall];
    this.v.run('shards', m, dur, (k) => (u.uK.value = k));
  }

  /** Every effect once, very small, so that the graphics card has met them before the first fight. */
  warm(who: Humanoid, at: THREE.Vector3) {
    this.rift(at, UP, 0.1);
    this.streak(at, P.copy(at).setY(at.y + 0.1), '#ffffff', 0.1);
    this.shards(at, 0.1, '#ffffff', 0.01);
    this.lotus(at, 0.1, 1, () => {});
    this.heaven(at, 0, 0.1, () => {});
    this.image(who, '#ffffff');
    this.dharma(who, at, 0, 0.01);
    this.domain(at, 0.1, [], 0.01, '#ffffff');
    return () => {
      this.dharma(null, at, 0, 0);
      this.domain(at, 0.1, [], 0, '#ffffff');
      for (const t of this.v.timed) t.free();
      this.v.timed.length = 0;
    };
  }

  private images: { shade: Shade; who: Humanoid; busy: boolean }[] = [];
  /** The shape of somebody who is no longer there. */
  image(who: Humanoid, color: string, dur = 0.5, by?: THREE.Matrix4) {
    // A hero who changed looks needs new ones.
    for (const q of this.images.filter((s) => s.who !== who && !s.busy)) {
      q.shade.dispose();
      this.images.splice(this.images.indexOf(q), 1);
    }
    let q = this.images.find((s) => s.who === who && !s.busy);
    if (!q) {
      if (this.images.length > 9) return;
      q = {
        who, busy: false,
        shade: new Shade(who, `varying vec3 vN, vW; varying float vH; uniform vec3 uC; uniform float uK, uTime; uniform sampler2D uDetail; void main(){
          float f = 1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW))); float n = texture2D(uDetail, vec2(vW.x + vW.z, vW.y * 0.7) * 0.8).r; float gone = smoothstep(uK * 1.3 - 0.25, uK * 1.3, n + 0.05);
          float a = min(1.0, 0.34 + pow(f, 1.6) * 1.1) * gone * (1.0 - uK * uK); if (a < 0.01) discard; gl_FragColor = vec4(mix(uC * (0.75 + 0.5 * n), vec3(1.0), pow(f, 3.4) * 0.8) * a * 1.15, a * 0.72); }`,
        { uC: { value: new THREE.Color() }, uK: { value: 0 }, uTime: U.uTime, uFoot: { value: 0 }, uTall: { value: 1 }, uDetail: U.uDetail }),
      };
      this.images.push(q);
    }
    q.busy = true;
    q.shade.copy(who, by);
    q.shade.u.uC.value.copy(this.v.col(color));
    const { shade } = q;
    this.v.group.add(shade.group);
    this.v.timed.push({ o: shade.group, t: 0, dur, f: (k) => (shade.u.uK.value = k), free: () => { shade.group.removeFromParent(); q.busy = false; } });
  }

  private giant: { shade: Shade; who: Humanoid } | null = null;
  /** The golden body behind the hero. Called every frame with how far it has come into being, 0 to 1. */
  dharma(who: Humanoid | null, at: THREE.Vector3, yaw: number, k: number) {
    if (!who || k <= 0) {
      this.giant?.shade.group.removeFromParent();
      return;
    }
    if (this.giant?.who !== who) {
      this.giant?.shade.dispose();
      this.giant = {
        who,
        shade: new Shade(who, `varying vec3 vN, vW; varying float vH; uniform vec3 uC; uniform float uK, uTime; uniform sampler2D uDetail; void main(){
          vec3 e = cameraPosition - vW; float f = 1.0 - abs(dot(normalize(vN), normalize(e))); float veil = smoothstep(0.24, 0.62, vH + (texture2D(uDetail, vec2(atan(vN.z, vN.x) * 0.3, vH * 0.6 - uTime * 0.12)).r - 0.5) * 0.3) * smoothstep(3.0, 9.0, length(e));
          float run = smoothstep(0.06, 0.0, abs(fract(vH * 5.0 - uTime * 0.35) - 0.5)) * 0.35, light = 0.5 + 0.5 * vN.y;
          float a = (0.34 + light * 0.2 + pow(f, 1.8) * 0.8 + run * f) * veil * smoothstep(0.0, 1.0, uK * 1.6 - (1.0 - vH) * 0.6); if (a < 0.01) discard;
          gl_FragColor = vec4(mix(uC * (0.55 + 0.45 * light), vec3(1.0, 0.95, 0.76), pow(f, 3.5) * 0.85) * a * 0.92, min(0.9, a * 0.95)); }`,
        { uC: { value: new THREE.Color() }, uK: { value: 0 }, uTime: U.uTime, uFoot: { value: 0 }, uTall: { value: GIANT * 1.8 }, uDetail: U.uDetail }, true),
      };
      this.giant.shade.u.uC.value.copy(this.v.col('#ffab1f'));
    }
    const { shade } = this.giant!;
    if (!shade.group.parent) this.v.group.add(shade.group);
    // Grown about the hero's own feet, and standing a little behind.
    const s = GIANT * (0.72 + 0.28 * smooth(0, 1, k));
    M2.makeTranslation(at.x - Math.sin(yaw) * 1.6, at.y - 0.6, at.z - Math.cos(yaw) * 1.6).multiply(M.makeScale(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z));
    shade.copy(who, M2);
    shade.u.uK.value = k;
    shade.u.uFoot.value = at.y - 0.6;
  }

  /** A lotus of ice that opens on the ground, stands, and bursts. */
  lotus(at: THREE.Vector3, r: number, hold: number, burst: () => void) {
    const m = this.v.take('lotus', () => {
      const pos: number[] = [];
      const idx: number[] = [];
      /** How near the rim of the petal, 0 to 1. */
      const rim: number[] = [];
      const [nu, nv] = [12, 6];
      // Both sides of a petal: broad above the middle, pointed, hollow like a spoon, its tip curling out.
      for (const side of [1, -1]) {
        const base = pos.length / 3;
        for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
          const u = i / nu, v = (j / nv) * 2 - 1;
          const w = 0.3 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.75) * (1 - u * 0.12) + 0.03 * (1 - u);
          const cup = 0.16 * Math.sin(Math.PI * u) * (1 - v * v) + 0.05 * u * u;
          pos.push(v * w, u - 0.02, -cup * 1.2 + 0.24 * u * u * u + side * 0.02 * (1 - v * v) * (1 - u * u));
          rim.push(Math.max(Math.abs(v), u ** 5));
          if (i < nu && j < nv) {
            const a = base + i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1;
            if (side > 0) idx.push(a, b, d, a, d, c);
            else idx.push(a, d, b, a, c, d);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aRim', new THREE.Float32BufferAttribute(rim, 1));
      g.setIndex(idx);
      g.computeVertexNormals();
      // Clear ice: whoever stands among the petals has to see who else does. Only the rims, the veins and what lies edge on to the eye are bright.
      const q = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
        ...OVER, side: THREE.FrontSide, uniforms: { uK: { value: 1 }, uDetail: U.uDetail, uSun: U.uSunDir },
        vertexShader: 'attribute float aRim; varying float vR; varying vec3 vN, vW, vP; void main(){ vP = position; vR = aRim; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: hdr(`varying float vR; varying vec3 vN, vW, vP; uniform float uK; uniform vec3 uSun; uniform sampler2D uDetail; void main(){ vec3 e = normalize(cameraPosition - vW), n = normalize(vN); if (dot(n, e) < 0.0) n = -n; float f = pow(1.0 - dot(n, e), 2.2);
          float vein = smoothstep(0.05, 0.0, abs(texture2D(uDetail, vP.xy * vec2(1.4, 0.5)).r - 0.5)) * 0.5, s = pow(max(0.0, dot(reflect(-uSun, n), e)), 40.0), lit = 0.42 + 0.4 * max(0.0, dot(n, uSun)) + 0.18 * n.y;
          vec3 c = mix(vec3(0.16, 0.5, 0.82), vec3(0.82, 0.96, 1.0), clamp(vP.y * 0.75 + f * 0.5 + vein * 0.6, 0.0, 1.0)) * lit * 0.9 + vec3(0.6, 0.9, 1.0) * f * 0.5 + s; c += vec3(0.25, 0.75, 1.0) * exp(-vP.y * 5.0) * 0.9;
          float line = smoothstep(0.86, 0.99, vR); c = mix(c, vec3(0.86, 0.97, 1.0), line * 0.7); float a = clamp(0.11 + 0.4 * f + 0.55 * line + 0.22 * vein + 0.5 * s + 0.3 * exp(-vP.y * 7.0), 0.0, 1.0) * uK; gl_FragColor = vec4(c * a, a); }`, 1.7),
      }), 27);
      q.frustumCulled = false;
      q.renderOrder = 6;
      return q;
    });
    const spin = rnd.range(0, TAU);
    let done = false;
    const dur = hold + 0.12;
    const mat = m.material as THREE.ShaderMaterial;
    m.position.set(at.x, at.y - 0.15, at.z);
    this.v.run('lotus', m, dur, (k) => {
      const t = k * dur;
      for (let i = 0; i < 27; i++) {
        const [ring, j, n] = i < 12 ? [0, i, 12] : i < 21 ? [1, i - 12, 9] : [2, i - 21, 6];
        const open = smooth(0.04 + ring * 0.07, 0.42 + ring * 0.12, t);
        const over = 1 + 0.12 * Math.sin(Math.min(1, t / 0.7) * Math.PI);
        const a = spin + ((j + ring * 0.5) / n) * TAU + (1 - open) * 0.9;
        const len = r * [0.98, 0.84, 0.62][ring] * open * over;
        E.set(lerp(0.06, [0.98, 0.6, 0.22][ring], open), 0, 0);
        Q.setFromAxisAngle(UP, a).multiply(new THREE.Quaternion().setFromEuler(E));
        const root = r * [0.12, 0.08, 0.04][ring];
        M.compose(P.set(Math.sin(a) * root, 0, Math.cos(a) * root), Q, W.set(Math.max(0.001, len * 1.05), Math.max(0.001, len), Math.max(0.001, len)));
        m.setMatrixAt(i, M);
      }
      m.instanceMatrix.needsUpdate = true;
      mat.uniforms.uK.value = 1 - smooth(hold, dur, t);
      if (t >= hold && !done) {
        done = true;
        burst();
      }
    });
  }

  private field: { floor: THREE.Mesh; dome: THREE.Mesh; swords: THREE.InstancedMesh } | null = null;
  /** The ground, the sky and the swords of a Sword Domain. `k` is how far it has opened, 0 to 1. */
  domain(at: THREE.Vector3, r: number, blades: Blade[], k: number, color: string) {
    if (!this.field) {
      const u = () => ({ uC: { value: new THREE.Color() }, uK: { value: 0 }, uTime: U.uTime, uDetail: U.uDetail });
      const floor = new THREE.Mesh(new THREE.RingGeometry(0.001, 1, 72, 12).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
        ...OVER, uniforms: u(), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        // Rings of marks that turn against each other, like the plates of a compass.
        fragmentShader: hdr(`varying vec2 vU; uniform vec3 uC; uniform float uK, uTime; uniform sampler2D uDetail; float line(float x, float w){ return smoothstep(w, w * 0.3, abs(x)); }
          void main(){ vec2 p = (vU - 0.5) * 2.0; float d = length(p), a0 = atan(p.y, p.x); if (d > uK) discard; float s = 0.0;
            s += line(d - 0.975, 0.009) + line(d - 0.8, 0.004) + line(d - 0.62, 0.006) + line(d - 0.34, 0.006) + line(d - 0.3, 0.003);
            float a1 = a0 + uTime * 0.25, a2 = a0 - uTime * 0.4; float g1 = fract(a1 / 6.2832 * 24.0), i1 = floor(a1 / 6.2832 * 24.0), g2 = fract(a2 / 6.2832 * 8.0);
            float bar = step(0.2, g1) * step(g1, 0.8), row = floor((d - 0.82) / 0.05), y = fract((d - 0.82) / 0.05); s += step(0.82, d) * step(d, 0.97) * bar * step(0.3, y) * step(y, 0.62) * (mod(i1 + row * 2.0, 3.0) < 1.0 ? step(0.1, abs(g1 - 0.5)) : 1.0) * 0.8;
            vec2 q = vec2((g2 - 0.5) * 6.2832 / 8.0 * d, d - 0.48); s += step(0.35, d) * step(d, 0.61) * (line(q.x, 0.006) * step(abs(q.y), 0.1) + line(abs(q.x) + q.y - 0.12, 0.008) * step(-0.02, q.y) + line(q.y + 0.06, 0.005) * step(abs(q.x), 0.05));
            s += line(fract(a0 / 6.2832 * 6.0 + uTime * 0.02) - 0.5, 0.02) * step(d, 0.3) * 0.5; float w = texture2D(uDetail, p * 0.6 + uTime * 0.02).r;
            float wave = smoothstep(0.09, 0.0, abs(d - fract(uTime * 0.45))) * 0.25 * (1.0 - d); float a = s * (0.95 + 0.7 * w) + 0.12 + 0.2 * d * w + wave + smoothstep(0.05, 0.0, abs(d - uK)) * 1.2 * step(uK, 0.99);
            gl_FragColor = vec4(mix(uC, vec3(1.0), clamp(s, 0.0, 1.0) * 0.4) * a, min(0.85, a * 0.45 + 0.22)); }`, 2.2),
      }));
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, TAU, 0, Math.PI / 2), new THREE.ShaderMaterial({
        ...OVER, uniforms: u(), side: THREE.DoubleSide, vertexShader: 'varying vec3 vN, vW, vP; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: hdr(`varying vec3 vN, vW, vP; uniform vec3 uC; uniform float uK, uTime; uniform sampler2D uDetail; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW))); float n = texture2D(uDetail, vec2(atan(vP.z, vP.x) * 0.95, vP.y * 1.2 - uTime * 0.05)).r;
          float a = (pow(f, 3.0) * 0.5 + smoothstep(0.03, 0.0, abs(n - 0.5)) * 0.1 + exp(-vP.y * 9.0) * 0.35) * uK; gl_FragColor = vec4(uC * a, a * 0.25); }`, 2.2),
      }));
      const swords = new THREE.InstancedMesh(bareSword().geometry, new THREE.ShaderMaterial({
        ...OVER, uniforms: u(), depthWrite: true, vertexShader: 'varying vec3 vN, vW; varying float vY; void main(){ vY = position.y; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: hdr('varying vec3 vN, vW; varying float vY; uniform vec3 uC; uniform float uK; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW))); float a = 0.7 + 0.3 * f; gl_FragColor = vec4(mix(uC * 0.8, vec3(1.0), pow(f, 1.6) * 0.8 + 0.06) * a * 1.15, a * 0.92); }', 2.2),
      }), SWORDS);
      floor.renderOrder = 3;
      dome.renderOrder = 4;
      swords.renderOrder = 6;
      for (const m of [floor, dome, swords]) m.frustumCulled = false;
      this.field = { floor, dome, swords };
    }
    const { floor, dome, swords } = this.field;
    const all = [floor, dome, swords];
    if (k <= 0) {
      all.forEach((m) => m.removeFromParent());
      return;
    }
    if (!floor.parent) {
      this.v.group.add(...all);
      this.v.drape(floor, at, 0, r, r);
      dome.position.copy(at).setY(at.y - 1);
      for (const m of all) (m.material as THREE.ShaderMaterial).uniforms.uC.value.copy(this.v.col(color));
    }
    for (const m of all) (m.material as THREE.ShaderMaterial).uniforms.uK.value = k;
    dome.scale.set(r * k, r * 0.62 * k, r * k);
    blades.forEach((b, i) => {
      Q.setFromUnitVectors(UP, b.dir);
      swords.setMatrixAt(i, M.compose(b.pos, Q, W.set(3.1, 2.3, 3.1).multiplyScalar(clamp(k * 2))));
    });
    swords.count = blades.length;
    swords.instanceMatrix.needsUpdate = true;
  }
  /** How many swords a domain can hold. */
  readonly swords = SWORDS;

  /** One sword as long as a street: it gathers over the hero's head, then comes down along `yaw`. */
  heaven(at: THREE.Vector3, yaw: number, len: number, land: () => void) {
    const m = this.v.take('heaven', () => {
      const g = bareSword().geometry;
      const mat = new THREE.ShaderMaterial({
        ...OVER, depthWrite: true, uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0 }, uTime: U.uTime, uDetail: U.uDetail },
        vertexShader: 'varying vec3 vN, vW; varying float vY; void main(){ vY = position.y; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: hdr(`varying vec3 vN, vW; varying float vY; uniform vec3 uC; uniform float uK, uTime; uniform sampler2D uDetail; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW))); float n = texture2D(uDetail, vec2(vY * 1.4 - uTime * 0.7, vW.x * 0.02)).r;
          float show = smoothstep(vY, vY + 0.12, uK * 1.5 - 0.15); float a = (0.45 + 0.55 * f + n * 0.3) * show; if (a < 0.01) discard; gl_FragColor = vec4(mix(uC * (0.7 + n * 0.5), vec3(1.0, 0.98, 0.9), pow(f, 1.5) * 0.85) * a, min(1.0, a * 0.92)); }`, 2.4),
      });
      const q = new THREE.Mesh(g, mat);
      q.frustumCulled = false;
      q.renderOrder = 7;
      const o = new THREE.Group();
      o.add(q);
      return o;
    });
    const blade = m.children[0] as THREE.Mesh;
    const u = (blade.material as THREE.ShaderMaterial).uniforms;
    u.uC.value.copy(this.v.col('#ffbf4a'));
    const s = (len - 9) / 1.12;
    const [dx, dz] = [Math.sin(yaw), Math.cos(yaw)];
    let hit = false;
    m.position.copy(at);
    this.v.run('heaven', m, 2.3, (k) => {
      const t = k * 2.3;
      const fall = smooth(1.12, 1.4, t);
      u.uK.value = smooth(0, 0.95, t) * (1 - smooth(1.75, 2.3, t));
      // Raised straight up over the hero, drawn back a little, and then down along the ground.
      const lean = lerp(lerp(0, -0.34, smooth(0.6, 1.1, t)), 1.53, fall * fall);
      m.rotation.set(lean, yaw, 0, 'YXZ');
      const out = lerp(15, 9, fall);
      m.position.set(at.x + dx * out, at.y + lerp(9 + smooth(0, 1, t) * 5, 1.4, fall), at.z + dz * out);
      blade.scale.set(s * 1.15, s, s * 1.15);
      if (fall >= 1 && !hit) {
        hit = true;
        land();
      }
    });
  }
}
/** How many times as tall as the hero the golden body stands. */
export const GIANT = 5.2;
