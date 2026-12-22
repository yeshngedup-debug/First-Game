import * as THREE from 'three';
import { creatureMat, outlineMat, type FxUniforms } from '../world/materials';

export type BoneDef = [name: string, parent: string | null, x: number, y: number, z: number];

/** One skinned mesh whose bones are driven by target angles each frame. */
export class Rig {
  group = new THREE.Group();
  bones: Record<string, THREE.Bone> = {};
  mesh: THREE.SkinnedMesh;
  fx: FxUniforms;
  private outline?: { mesh: THREE.SkinnedMesh; uFade: { value: number } };
  private names: string[];
  private cur: Float32Array;
  private tgt: Float32Array;
  private rest = new Map<string, THREE.Vector3>();
  private lift = 0;
  liftT = 0;
  slideT = 0;
  private slide = 0;

  constructor(geo: THREE.BufferGeometry, defs: BoneDef[], opts: { outline?: number; size?: number; map?: THREE.Texture; tint?: string } = {}) {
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
    this.names = defs.map((d) => d[0]);
    this.cur = new Float32Array(defs.length * 3);
    this.tgt = new Float32Array(defs.length * 3);
    this.group.updateMatrixWorld(true);
    const { mat, fx } = creatureMat(opts.map, opts.tint);
    this.fx = fx;
    const skel = new THREE.Skeleton(list);
    this.mesh = new THREE.SkinnedMesh(geo, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);
    this.mesh.bind(skel, new THREE.Matrix4());
    const size = opts.size ?? 1.6;
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, size * 0.55, 0), size * 1.4);
    if (opts.outline) {
      const o = outlineMat(opts.outline);
      const m = new THREE.SkinnedMesh(geo, o.mat);
      m.boundingSphere = this.mesh.boundingSphere;
      this.group.add(m);
      m.bind(skel, new THREE.Matrix4());
      this.outline = { mesh: m, uFade: o.uFade };
    }
  }

  /** Back to the rest pose, for a body that is used again. */
  reset() {
    this.cur.fill(0);
    this.lift = this.slide = 0;
    this.fx.uFlash.value = 0;
    this.fade(0);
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
  }
  dispose() {
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.skeleton.dispose();
    if (this.outline) (this.outline.mesh.material as THREE.Material).dispose();
  }
}
