import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BoneDef } from '../entities/rig';
import { GLSL_LAMP, inject, patch } from './materials';

/** A sculpted creature: a skin tied to named bones, painted with one texture. */
export interface Creature {
  geo: THREE.BufferGeometry;
  /** The same with the leader's mane. */
  alpha: THREE.BufferGeometry;
  bones: BoneDef[];
  map: THREE.Texture;
}

/** A sculpted model from a GLB file: one shape and one painted texture, ready to place many times. */
export interface Model {
  geo: THREE.BufferGeometry;
  mat: THREE.MeshLambertMaterial;
  /** A lighter copy to show at a distance, when the file has one. */
  far?: THREE.BufferGeometry;
}

/** Painted texture under the game's own sun, fog and lamplight. */
function paintedMat(map: THREE.Texture | null, color: THREE.Color) {
  return patch(new THREE.MeshLambertMaterial({ map, color }), 'painted', (s) => {
    s.vertexShader = inject(s.vertexShader, 'common', 'varying vec3 vMW, vMN;');
    s.vertexShader = inject(s.vertexShader, 'begin_vertex', 'vMW = (modelMatrix * vec4(position, 1.0)).xyz; vMN = mat3(modelMatrix) * normal;');
    s.fragmentShader = inject(s.fragmentShader, 'common', `varying vec3 vMW, vMN; uniform float uNight;${GLSL_LAMP}`);
    s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', 'if (uNight > 0.02) totalEmissiveRadiance += diffuseColor.rgb * lampLight(vMW, normalize(vMN)) * uNight;');
  });
}

/**
 * Loads a GLB, stands it on the ground at its centre and scales it to `height` metres.
 * Without a height it keeps the size and origin it was made with.
 * Gives null when the file is missing, broken or slow, so the caller can build its own shape instead.
 */
export async function loadModel(url: string | undefined, height = 0, turn = 0): Promise<Model | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error(`${res.status}`);
    const { scene } = await new GLTFLoader().parseAsync(await res.arrayBuffer(), '');
    scene.updateMatrixWorld(true);
    const parts: THREE.BufferGeometry[] = [];
    const light: THREE.BufferGeometry[] = [];
    let src: THREE.MeshStandardMaterial | null = null;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const from = m.geometry;
      const g = new THREE.BufferGeometry();
      // Files often pack these as small integers, which cannot be scaled in place.
      for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]] as const) {
        const a = from.getAttribute(k);
        const out = new Float32Array(from.getAttribute('position').count * n);
        if (a) for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) out[i * n + j] = a.getComponent(i, j);
        g.setAttribute(k, new THREE.BufferAttribute(out, n));
      }
      g.setIndex(from.index ? Array.from(from.index.array) : Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
      if (!from.getAttribute('normal')) g.computeVertexNormals();
      // A mirrored piece has its faces wound the other way round.
      if (m.matrixWorld.determinant() < 0) {
        const ix = g.index!;
        for (let i = 0; i < ix.count; i += 3) {
          const t = ix.getX(i);
          ix.setX(i, ix.getX(i + 1));
          ix.setX(i + 1, t);
        }
      }
      (m.name.includes('_far') ? light : parts).push(g.applyMatrix4(m.matrixWorld));
      src ??= (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
    });
    const geo = parts.length ? mergeGeometries(parts) : null;
    if (!geo) throw new Error('no shape inside');
    const far = light.length ? mergeGeometries(light) : undefined;
    geo.rotateY(turn);
    geo.computeBoundingBox();
    const b = geo.boundingBox!;
    const k = height / (b.max.y - b.min.y);
    const [x, y, z] = [-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2];
    far?.rotateY(turn);
    for (const q of [geo, far]) {
      if (q && height) q.translate(x, y, z).scale(k, k, k);
      q?.computeBoundingSphere();
    }
    const from = src as THREE.MeshStandardMaterial | null;
    const map = from?.map ?? null;
    if (map) map.anisotropy = 4;
    return { geo, far, mat: paintedMat(map, from?.color ?? new THREE.Color(1, 1, 1)) };
  } catch (e) {
    console.warn(`Model ${url} was not used:`, e);
    return null;
  }
}

/**
 * Loads a rigged GLB made by the scripts in art/. The mesh named `mane` is for leaders only.
 * Every bone in `needs` must be there, or the animation could not move it.
 */
export async function loadCreature(url: string | undefined, needs: string[]): Promise<Creature | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error(`${res.status}`);
    const { scene } = await new GLTFLoader().parseAsync(await res.arrayBuffer(), '');
    scene.updateMatrixWorld(true);
    const skins: THREE.SkinnedMesh[] = [];
    scene.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && skins.push(o as THREE.SkinnedMesh));
    const body = skins.find((m) => m.name !== 'mane');
    const map = (body?.material as THREE.MeshStandardMaterial | undefined)?.map;
    if (!body || !map) throw new Error('no painted body inside');
    // Only the places and names of the bones matter: at rest the game's own bones all point the same way.
    const at = new Map<string, THREE.Vector3>();
    const bones: BoneDef[] = [];
    const add = (b: THREE.Object3D) => {
      if (at.has(b.name)) return;
      const up = b.parent && (b.parent as THREE.Bone).isBone ? b.parent : null;
      if (up) add(up);
      const p = b.getWorldPosition(new THREE.Vector3());
      at.set(b.name, p);
      const o = up ? p.clone().sub(at.get(up.name)!) : p;
      bones.push([b.name, up?.name ?? null, o.x, o.y, o.z]);
    };
    // The game slides and lifts the first bone, so the root has to lead.
    body.skeleton.bones.forEach(add);
    const lost = needs.filter((n) => !at.has(n));
    if (lost.length || bones[0][1] || bones[0][0] !== needs[0]) throw new Error(`bones do not fit: ${lost.join(', ')}`);
    const index = new Map(bones.map((b, i) => [b[0], i]));
    const part = (m: THREE.SkinnedMesh) => {
      const g = new THREE.BufferGeometry();
      const n = m.geometry.getAttribute('position').count;
      for (const [k, size] of [['position', 3], ['normal', 3], ['uv', 2], ['skinWeight', 4]] as const) {
        const a = m.geometry.getAttribute(k);
        const out = new Float32Array(n * size);
        for (let i = 0; i < n; i++) for (let j = 0; j < size; j++) out[i * size + j] = a.getComponent(i, j);
        g.setAttribute(k, new THREE.BufferAttribute(out, size));
      }
      const a = m.geometry.getAttribute('skinIndex');
      const w = g.getAttribute('skinWeight');
      const out = new Uint16Array(n * 4);
      for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) if (w.getComponent(i, j) > 0) out[i * 4 + j] = index.get(m.skeleton.bones[a.getComponent(i, j)].name)!;
      g.setAttribute('skinIndex', new THREE.BufferAttribute(out, 4));
      // Loose tufts, painted from the upper right of the page, go without the ink line: with it they look like thorns.
      const uv = g.getAttribute('uv');
      const fx = new Float32Array(n * 2);
      if (m === body) for (let i = 0; i < n; i++) if (uv.getX(i) > 0.75 && uv.getY(i) < 0.65) fx[i * 2 + 1] = -1;
      g.setAttribute('aFx', new THREE.BufferAttribute(fx, 2));
      g.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      g.setIndex(Array.from(m.geometry.index!.array));
      return g;
    };
    const geo = part(body);
    const mane = skins.find((m) => m.name === 'mane');
    map.anisotropy = 4;
    return { geo, alpha: mane ? mergeGeometries([geo, part(mane)]) : geo, bones, map };
  } catch (e) {
    console.warn(`Creature ${url} was not used:`, e);
    return null;
  }
}
