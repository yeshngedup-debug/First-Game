import * as THREE from 'three';
import { bodyHere, bringBody, enemyModel, type EnemyModel } from '../entities/beasts';
import type { Body } from '../data/content';
import { hdr, U } from '../world/materials';
import { BLEND } from './shapes';

const VERT = `#include <common>
  #include <skinning_pars_vertex>
  varying vec3 vN, vW; varying vec2 vU;
  void main(){
    #include <beginnormal_vertex>
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <begin_vertex>
    #include <skinning_vertex>
    vU = uv; vec4 w = modelMatrix * vec4(transformed, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * objectNormal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = `varying vec3 vN, vW; varying vec2 vU; uniform vec3 uC; uniform float uK, uTime; uniform sampler2D uDetail, uMap; void main(){
  float f = 1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vW))); float n = texture2D(uDetail, vec2(vW.x + vW.z, vW.y * 0.8 - uTime * 0.6) * 0.45).r; vec3 m = texture2D(uMap, vU).rgb; float lum = dot(m, vec3(0.35, 0.45, 0.2));
  float torn = smoothstep(1.0 - uK - 0.12, 1.0 - uK + 0.12, n); float a = clamp(0.34 + lum * 0.75 + pow(f, 1.6) * 0.9, 0.0, 1.0) * torn; if (a < 0.02) discard;
  gl_FragColor = vec4(mix(uC * (0.4 + lum * 1.25), vec3(1.0), clamp(pow(f, 2.6) * 0.75 + lum * 0.22, 0.0, 1.0)) * a * 1.3, a * 0.86); }`;

export interface Spirit {
  o: THREE.Group;
  model: EnemyModel;
  u: { uC: { value: THREE.Color }; uK: { value: number } };
  busy: boolean;
}
/** The holy beasts, called up as light: the same bodies as the living ones wear, painted with qi. */
export class Spirits {
  private all = new Map<Body, Spirit[]>();
  /** Sees to it that the body is at hand when it is called. */
  bring(b: Body) {
    void bringBody(b);
  }
  /** Its body has left the memory: whoever calls it next gets a new one. */
  forget(b: string) {
    for (const s of this.all.get(b as Body) ?? []) {
      s.o.removeFromParent();
      s.model.rig.dispose();
    }
    this.all.delete(b as Body);
  }
  take(b: Body, color: THREE.Color): Spirit | null {
    if (!bodyHere(b)) {
      this.bring(b);
      return null;
    }
    const list = this.all.get(b) ?? [];
    this.all.set(b, list);
    let s = list.find((q) => !q.busy);
    if (!s) {
      if (list.length > 2) return null;
      const model = enemyModel(b, false);
      const { mesh, group } = model.rig;
      const map = (mesh.material as THREE.MeshStandardMaterial).map ?? U.uDetail.value;
      const u = { uC: { value: new THREE.Color() }, uK: { value: 1 }, uTime: U.uTime, uDetail: U.uDetail, uMap: { value: map } };
      // Only the body itself: no ink round it, and no eyes that glow on their own.
      group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o !== mesh) o.visible = false;
      });
      mesh.material = new THREE.ShaderMaterial({ ...BLEND, uniforms: u, vertexShader: VERT, fragmentShader: hdr(FRAG, 2.1), depthWrite: true });
      mesh.castShadow = mesh.receiveShadow = mesh.frustumCulled = false;
      mesh.renderOrder = 6;
      list.push((s = { o: group, model, u, busy: false }));
    }
    s.busy = true;
    s.o.visible = true;
    s.u.uC.value.copy(color);
    s.model.rig.reset();
    return s;
  }
}
