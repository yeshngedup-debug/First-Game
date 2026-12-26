import * as THREE from 'three';
import { creatureMat, fiendMat, outlineMat, type FxUniforms, type Ripple, type Skin } from '../world/materials';
import { Jolt } from './jolt';

export type BoneDef = [name: string, parent: string | null, x: number, y: number, z: number];

/** One skinned mesh whose bones are driven by target angles each frame. */
export class Rig {
  group = new THREE.Group();
  bones: Record<string, THREE.Bone> = {};
  mesh: THREE.SkinnedMesh;
  /** What a blow does to it, on top of whatever it is doing. */
  jolt: Jolt;
  fx: FxUniforms;
  /** How brightly a demon's embers burn: 1 as painted. */
  ember: { value: number };
  /** Another colour for the same body, and for what glows on it. */
  dye?: { value: THREE.Vector4 };
  hue?: { value: THREE.Vector4 };
  /** Rippling skirts, for painted people. */
  ripple?: Ripple;
  private outline?: { mesh: THREE.SkinnedMesh; uFade: { value: number } };
  private names: string[];
  private cur: Float32Array;
  private tgt: Float32Array;
  private rest = new Map<string, THREE.Vector3>();
  private lift = 0;
  liftT = 0;
  slideT = 0;
  private slide = 0;
  /** A sheet that cannot thin out with the body, such as a painted face: it leaves halfway. */
  veil?: THREE.Object3D;
  /** What is worn over the body. It cannot thin out either. */
  worn: THREE.Object3D[] = [];
  /** Told when the body is made ready for somebody new. */
  onReset?: () => void;

  constructor(geo: THREE.BufferGeometry, defs: BoneDef[], opts: { outline?: number; size?: number; map?: THREE.Texture; tint?: string; glow?: boolean; ink?: THREE.BufferGeometry; skin?: Skin; relief?: THREE.Texture; stuff?: THREE.Texture } = {}) {
    const list: THREE.Bone[] = [];
    for (const [name, parent, x, y, z] of defs) {
      const b = new THREE.Bone();
      b.name = name;
      b.rotation.order = 'YXZ';
      b.position.set(x, y, z);
      this.rest.set(name, b.position.clone());
      if (parent) this.bones[parent].add(b);
      else this.group.add(b);
      this.bones[name] = b;
      list.push(b);
    }
    this.jolt = new Jolt(this.bones);
    this.names = defs.map((d) => d[0]);
    this.cur = new Float32Array(defs.length * 3);
    this.tgt = new Float32Array(defs.length * 3);
    this.group.updateMatrixWorld(true);
    const robe = this.names.filter((n) => /^sk\d/.test(n)).map((n) => this.names.indexOf(n));
    if (opts.map && robe.length) this.ripple = { uWave: { value: new THREE.Vector3() }, uHem: { value: new THREE.Vector3(Math.min(...robe) - 0.5, Math.max(...robe) + 0.5, 0) } };
    const { map, relief, stuff } = opts;
    const { mat, fx, uEmber, uDye, uHue } = map && relief && stuff ? fiendMat(map, relief, stuff, opts.tint) : { ...creatureMat(map, opts.tint, opts.glow, this.ripple, opts.skin), uEmber: { value: 1 }, uDye: undefined, uHue: undefined };
    this.dye = uDye;
    this.hue = uHue;
    this.fx = fx;
    this.ember = uEmber;
    const skel = new THREE.Skeleton(list);
    this.mesh = new THREE.SkinnedMesh(geo, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);
    this.mesh.bind(skel, new THREE.Matrix4());
    const size = opts.size ?? 1.6;
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, size * 0.55, 0), size * 1.4);
    if (opts.outline) {
      const o = outlineMat(opts.outline, undefined, this.ripple);
      const m = new THREE.SkinnedMesh(opts.ink ?? geo, o.mat);
      m.boundingSphere = this.mesh.boundingSphere;
      this.group.add(m);
      m.bind(skel, new THREE.Matrix4());
      this.outline = { mesh: m, uFade: o.uFade };
    }
  }

  /** Gives the body another colour. `k` is how strongly, and `hue` the colour of its fires and eyes. */
  paint(dye?: [string, number], hue?: string) {
    const c = new THREE.Color();
    if (dye) (c.set(dye[0]), this.dye?.value.set(c.r, c.g, c.b, dye[1]));
    if (hue) (c.set(hue), this.hue?.value.set(c.r, c.g, c.b, 0.85));
  }
  /** Back to the rest pose, for a body that is used again. */
  reset() {
    this.jolt.off();
    this.jolt.reset();
    this.cur.fill(0);
    this.lift = this.slide = 0;
    this.fx.uFlash.value = 0;
    this.ember.value = 1;
    this.fade(0);
    this.onReset?.();
  }
  setOutline(on: boolean) {
    if (this.outline) this.outline.mesh.visible = on;
  }
  clear() {
    this.tgt.fill(0);
    this.liftT = 0;
    this.slideT = 0;
  }
  set(name: string, x: number, y = 0, z = 0) {
    const i = this.names.indexOf(name) * 3;
    if (i < 0) return;
    this.tgt[i] = x;
    this.tgt[i + 1] = y;
    this.tgt[i + 2] = z;
  }
  add(name: string, x: number, y = 0, z = 0) {
    const i = this.names.indexOf(name) * 3;
    if (i < 0) return;
    this.tgt[i] += x;
    this.tgt[i + 1] += y;
    this.tgt[i + 2] += z;
  }
  get(name: string, axis = 0) {
    return this.tgt[this.names.indexOf(name) * 3 + axis];
  }
  apply(dt: number, rate: number) {
    const k = 1 - Math.exp(-rate * dt);
    for (let i = 0; i < this.names.length; i++) {
      const o = i * 3;
      for (let a = 0; a < 3; a++) this.cur[o + a] += (this.tgt[o + a] - this.cur[o + a]) * k;
      this.bones[this.names[i]].rotation.set(this.cur[o], this.cur[o + 1], this.cur[o + 2]);
    }
    this.lift += (this.liftT - this.lift) * k;
    this.slide += (this.slideT - this.slide) * k;
    const root = this.names[0];
    const r = this.rest.get(root)!;
    this.bones[root].position.set(r.x, r.y + this.lift, r.z + this.slide);
  }
  fade(v: number) {
    this.fx.uFade.value = v;
    if (this.outline) this.outline.uFade.value = v;
    if (this.veil) this.veil.visible = v < 0.4;
    for (const m of this.worn) m.visible = v < 0.4;
  }
  dispose() {
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.skeleton.dispose();
    if (this.outline) (this.outline.mesh.material as THREE.Material).dispose();
  }
}
