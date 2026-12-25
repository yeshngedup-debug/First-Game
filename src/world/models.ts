import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { load } from '../core/load';
import type { BoneDef } from '../entities/rig';
import { GLSL_CLIFF, GLSL_LAMP, GLSL_SKIN, inject, page, patch, type Skinned } from './materials';
import { picture } from './press';

/** Where each model file lies. */
export const MODELS = import.meta.glob<string>(['../assets/*.glb', '!../assets/{pine,bamboo,maple,blossom,snowpine,ginkgo}.glb'], { query: '?url', import: 'default', eager: true });

/** A sculpted creature: a skin tied to named bones, painted with one texture. */
export interface Creature {
  geo: THREE.BufferGeometry;
  /** The same with the leader's mane. */
  alpha: THREE.BufferGeometry;
  bones: BoneDef[];
  map: THREE.Texture;
  /** Demons also have fine relief, and a sheet of what each part is made of. */
  relief?: THREE.Texture;
  stuff?: THREE.Texture;
  /** The part that carries the ink line, if not all of it does. */
  ink?: THREE.BufferGeometry;
  /** A person's face, a separate sheet for the game to draw on. */
  face?: THREE.BufferGeometry;
}

/** A sculpted model from a GLB file: one shape and one painted texture, ready to place many times. */
export interface Model {
  geo: THREE.BufferGeometry;
  mat: THREE.MeshStandardMaterial;
  /** A lighter copy to show at a distance, when the file has one. */
  far?: THREE.BufferGeometry;
}

/**
 * How each stuff a part can be made of takes the light, by the numbers art/kit.py gives them: a photographed surface, metres to one
 * tile of it, how much of its colour shows through the paint, metal, roughness, how far that follows the surface, and how deep its grain is.
 */
const MADE: [Skinned, number, number, number, number, number, number][] = [
  ['plaster', 1.6, 0.35, 0, 0.8, 0.3, 0.3],
  ['stone', 1.5, 0.85, 0, 0.84, 0.6, 0.9],
  ['stone', 2.6, 0.45, 0, 0.42, 0.9, 0.35],
  ['wood', 1.1, 0.5, 0, 0.36, 0.7, 0.35],
  ['plank', 1.3, 0.8, 0, 0.72, 0.6, 0.8],
  ['metal', 0.9, 0.3, 0.8, 0.3, 0.5, 0.25],
  ['metal', 1.1, 0.75, 0.7, 0.44, 0.8, 0.4],
  ['metal', 1.3, 0.55, 0.85, 0.36, 0.8, 0.35],
  ['plaster', 1.2, 0.3, 0, 0.3, 0.8, 0.2],
  ['plaster', 2.4, 0.8, 0, 0.92, 0.3, 0.8],
  ['silk', 0.5, 0.5, 0, 0.66, 0.6, 0.6],
  ['stone', 2.2, 0.25, 0, 0.14, 0.4, 0.15],
  ['cliff', 3.4, 0.6, 0, 0.72, 0.8, 0.9],
  ['thatch', 1.3, 0.95, 0, 0.95, 0.2, 1],
  ['snow', 2.8, 0.7, 0, 0.6, 0.6, 0.8],
  ['thatch', 0.5, 0.7, 0, 0.93, 0.2, 0.8],
  ['stone', 1.9, 0.4, 0, 0.55, 0.7, 0.4],
  ['metal', 0.8, 0.95, 0.3, 0.74, 0.7, 0.7],
  ['stone', 3.1, 0.12, 0, 0.12, 0.5, 0.3],
];
/** Ice, the last of them, which light passes through. */
const ICE = MADE.length - 1;
const list = (kind: string, f: (m: (typeof MADE)[number]) => string) => `${kind}[${MADE.length}](${MADE.map(f).join(', ')})`;
const GLSL_MADE = /* glsl */ `
const vec4 MADE[${MADE.length}] = ${list('vec4', (m) => `vec4(${page(m[0])}, ${(1 / m[1]).toFixed(4)}, ${m[2].toFixed(2)}, ${m[3].toFixed(2)})`)};
const vec3 FEEL[${MADE.length}] = ${list('vec3', (m) => `vec3(${m[4].toFixed(2)}, ${m[5].toFixed(2)}, ${m[6].toFixed(2)})`)};`;

/** Painted parts, each wearing the surface it is made of. Something as big as a hill needs `grit`: rock laid over paint that would blur up close. */
function paintedMat(map: THREE.Texture | null, color: THREE.Color, grit = false) {
  return patch(new THREE.MeshStandardMaterial({ map, color }), grit ? 'painted-grit' : 'painted', (s) => {
    if (grit) s.fragmentShader = `#define FOG_THIN 0.62\n${s.fragmentShader}`;
    s.vertexShader = inject(s.vertexShader, 'common', 'attribute vec2 aGrain, aMade; flat varying vec2 vMade; varying vec2 vGrain; varying vec3 vMW, vMN;');
    s.vertexShader = inject(s.vertexShader, 'begin_vertex', 'mat4 kM = modelMatrix;\n#ifdef USE_INSTANCING\nkM = modelMatrix * instanceMatrix;\n#endif\nvMW = (kM * vec4(position, 1.0)).xyz; vMN = mat3(kM) * normal; vGrain = aGrain; vMade = aMade;');
    s.fragmentShader = inject(s.fragmentShader, 'common', `flat varying vec2 vMade; varying vec2 vGrain; varying vec3 vMW, vMN; uniform float uNight; vec2 kSt, kLean; float kRough, kMetal;${GLSL_LAMP}${GLSL_SKIN}${GLSL_MADE}${grit ? GLSL_CLIFF : ''}`);
    s.fragmentShader = inject(
      s.fragmentShader,
      'color_fragment',
      `int kn = clamp(int(vMade.x * 32.0 + 0.5), 0, ${MADE.length - 1});
      vec4 km = MADE[kn]; vec3 kf = FEEL[kn];
      kSt = vGrain * km.y;
      vec3 kc = skinC(km.x, kSt); vec4 kd = skinD(km.x, kSt);
      diffuseColor.rgb *= mix(vec3(1.0), kc, km.z) * (0.9 + 0.2 * vMade.y);
      kLean = kd.xy * kf.z; kRough = clamp(kf.x + (kd.z - 0.7) * kf.y, 0.06, 1.0); kMetal = km.w;
      ${grit ? 'cliffAt(normalize(vMN)); diffuseColor.rgb *= mix(vec3(1.0), cliff(vMW * 0.09) * 2.0, 0.55) * mix(vec3(1.0), cliff(vMW * 0.4 + 0.3) * 2.0, 0.4);' : ''}`,
    );
    s.fragmentShader = inject(s.fragmentShader, 'roughnessmap_fragment', 'roughnessFactor = kRough;');
    s.fragmentShader = inject(s.fragmentShader, 'metalnessmap_fragment', 'metalnessFactor = kMetal;');
    s.fragmentShader = inject(s.fragmentShader, 'normal_fragment_begin', 'normal = lean(normal, -vViewPosition, kSt, kLean); nonPerturbedNormal = normal;');
    s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', `if (uLampN > 0) totalEmissiveRadiance += diffuseColor.rgb * lampLight(vMW, normalize(vMN));
      #if NUM_DIR_LIGHTS > 0
      if (kn == ${ICE}) {
        // Deep and blue where one looks straight in, bright at the edges, and glowing when the sun stands behind it.
        vec3 kv = normalize(vViewPosition), kl = directionalLights[0].direction;
        float edge = pow(1.0 - abs(dot(kv, normal)), 1.6), wrap = 0.5 + 0.5 * dot(normal, kl), through = pow(max(dot(-kv, kl), 0.0), 3.0);
        diffuseColor.rgb *= mix(vec3(0.3, 0.7, 1.0), vec3(0.8, 1.02, 1.14), edge);
        totalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * (vec3(0.03, 0.1, 0.15) + 0.12 * wrap * wrap + 0.28 * through * (0.4 + 0.6 * edge));
      }
      #endif`);
  });
}
/** Metres along the grain and what each face is made of, from a model saved by art/kit.py. Models without them are plain paint. */
function grainOf(from: THREE.BufferGeometry, to: THREE.BufferGeometry) {
  const n = from.getAttribute('position').count;
  for (const [k, as, unit] of [['uv1', 'aGrain', 256], ['uv2', 'aMade', 1]] as const) {
    const a = from.getAttribute(k);
    const out = new Float32Array(n * 2);
    if (a) for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) out[i * 2 + j] = a.getComponent(i, j) / unit;
    to.setAttribute(as, new THREE.BufferAttribute(out, 2));
  }
}

interface Sheets {
  textures?: { source?: number; extensions?: { EXT_texture_webp?: { source: number } } }[];
  images?: { bufferView?: number; mimeType?: string }[];
  bufferViews?: { byteOffset?: number; byteLength: number }[];
  materials?: { normalTexture?: { index: number }; pbrMetallicRoughness?: { baseColorTexture?: { index: number } } }[];
}
interface Parcel {
  file: ArrayBuffer;
  /** Its pictures, already on their way through the press. */
  pics: Promise<THREE.Texture>[];
}
/** Fetches a GLB and has its pictures pressed while the rest is unpacked. For `late` see `picture`. */
async function send(url: string, late: boolean): Promise<Parcel> {
  const file = await load(url, 'arraybuffer');
  const size = new DataView(file).getUint32(12, true);
  const { textures = [], images = [], materials = [], bufferViews = [] } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, size))) as Sheets;
  const paint = new Set(materials.map((m) => m.pbrMetallicRoughness?.baseColorTexture?.index));
  const lean = new Set(materials.map((m) => m.normalTexture?.index));
  const pics = textures.map((t, i) => {
    const pic = images[t.extensions?.EXT_texture_webp?.source ?? t.source!];
    const { byteOffset = 0, byteLength } = bufferViews[pic.bufferView!];
    const bytes = new Uint8Array(file, 28 + size + byteOffset, byteLength);
    // The long head of a WebP file (VP8X) tells whether it has an outline.
    const clear = bytes[15] === 88 && (bytes[20] & 16) > 0;
    const made = picture(new Blob([bytes], { type: pic.mimeType }), paint.has(i) ? { holds: clear ? 'clear' : 'paint', sharp: 4 } : { holds: lean.has(i) ? 'lean' : 'plain' }, late);
    made.catch(() => {});
    return made;
  });
  return { file, pics };
}
/** Reads a GLB. */
export async function unpack(url: string, late = false): Promise<THREE.Group> {
  const { file, pics } = await send(url, late);
  const loader = new GLTFLoader().register((parser) => {
    // The loader would open pictures of this kind by itself before asking anybody.
    for (const t of (parser.json as Sheets).textures ?? []) delete t.extensions;
    return { name: 'pressed', loadTexture: (i: number) => pics[i] };
  });
  return (await loader.parseAsync(file, '')).scene;
}

/**
 * Loads a GLB, stands it on the ground at its centre and scales it to `height` metres.
 * Without a height it keeps the size and origin it was made with.
 * Gives null when the file is missing, broken or slow, so the caller can build its own shape instead.
 */
export async function loadModel(url: string | undefined, height = 0, turn = 0, late = false): Promise<Model | null> {
  if (!url) return null;
  try {
    const scene = await unpack(url, late);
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
      grainOf(from, g);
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
    return { geo, far, mat: paintedMat(map, from?.color ?? new THREE.Color(1, 1, 1)) };
  } catch (e) {
    console.warn(`Model ${url} was not used:`, e);
    return null;
  }
}

/** What a landmark brings besides its looks, in metres round its own origin: see `solid`, `floor` and `lamp` in art/kit.py. */
export interface Notes {
  /** x, z, half width, half depth (0 makes it round), turn, bottom, top. */
  solids?: number[][];
  /** x, z, half width, half depth (0 makes it round), turn, height; then for a ramp how much higher its back is; and for a roof also how far in from its sides and ends it climbs. */
  plats?: number[][];
  /** x, y, z, reach, colour. */
  lamps?: [number, number, number, number, string][];
}
export interface Piece {
  geo: THREE.BufferGeometry;
  far?: THREE.BufferGeometry;
  /** Panes, lanterns and flames, for `propMat`. */
  lit?: THREE.BufferGeometry;
  notes: Notes;
}
/** Several shapes from one GLB, sharing one painted picture. Shapes of bare rock have none, and wear `cragMat`. */
export interface Kit {
  mat: THREE.MeshStandardMaterial;
  pieces: Map<string, Piece>;
}

/** Loads a set made by `finish_set` in art/kit.py. Copies of a shape are joined, so each piece is one draw. Null if the file is no good. */
export async function loadKit(url: string | undefined, grit = false, late = false): Promise<Kit | null> {
  if (!url) return null;
  try {
    const scene = await unpack(url, late);
    scene.updateMatrixWorld(true);
    const parts = new Map<string, THREE.BufferGeometry[]>();
    const notes = new Map<string, Notes>();
    let map: THREE.Texture | null = null;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const name = (m.userData.of as string | undefined) ?? m.name;
      const from = m.geometry;
      const n = from.getAttribute('position').count;
      const g = new THREE.BufferGeometry();
      const copy = (k: string, as: string, size: number) => {
        const a = from.getAttribute(k);
        if (!a) return;
        const out = new Float32Array(n * size);
        for (let i = 0; i < n; i++) for (let j = 0; j < size; j++) out[i * size + j] = a.getComponent(i, j);
        g.setAttribute(as, new THREE.BufferAttribute(out, size));
      };
      copy('position', 'position', 3);
      copy('normal', 'normal', 3);
      copy('uv', 'uv', 2);
      const lit = name.endsWith('_lit');
      if (!lit && from.getAttribute('uv')) grainOf(from, g);
      copy('color', lit ? 'color' : 'aRock', 3);
      if (lit) {
        // Warm paper is lit at dusk; cold flames and spirit stones never go out.
        const c = g.getAttribute('color');
        const fx = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) fx[i * 2] = c.getX(i) > c.getZ(i) * 1.15 && c.getY(i) > 0.07 ? 2 : 5;
        g.setAttribute('aFx', new THREE.BufferAttribute(fx, 2));
        g.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      }
      const ix = from.index ? Array.from(from.index.array) : Array.from({ length: n }, (_, i) => i);
      // A mirrored piece has its faces wound the other way round.
      if (m.matrixWorld.determinant() < 0) for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
      g.setIndex(ix);
      g.applyMatrix4(m.matrixWorld);
      parts.set(name, [...(parts.get(name) ?? []), g]);
      if (typeof m.userData.notes === 'string') notes.set(name, JSON.parse(m.userData.notes) as Notes);
      map ??= ((Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial).map ?? null;
    });
    const whole = (name: string) => {
      const list = parts.get(name);
      if (!list) return undefined;
      const g = list.length > 1 ? mergeGeometries(list) : list[0];
      if (!g) throw new Error(`${name} does not fit together`);
      g.computeBoundingSphere();
      return g;
    };
    const pieces = new Map<string, Piece>();
    for (const name of parts.keys()) if (!/_(far|lit)$/.test(name)) pieces.set(name, { geo: whole(name)!, far: whole(`${name}_far`), lit: whole(`${name}_lit`), notes: notes.get(name) ?? {} });
    if (!pieces.size) throw new Error('no shapes inside');
    return { mat: paintedMat(map, new THREE.Color(1, 1, 1), grit), pieces };
  } catch (e) {
    console.warn(`Models ${url} were not used:`, e);
    return null;
  }
}

/**
 * Loads a rigged GLB made by the scripts in art/. The meshes named `mane` and `crown` are for leaders only, `plain` goes without
 * an ink line, and `face` is a sheet that belongs to the bone called head.
 * Every bone in `needs` must be there, or the animation could not move it.
 */
export async function loadCreature(url: string | undefined, needs: string[]): Promise<Creature | null> {
  if (!url) return null;
  try {
    const scene = await unpack(url);
    scene.updateMatrixWorld(true);
    const skins: THREE.SkinnedMesh[] = [];
    scene.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && skins.push(o as THREE.SkinnedMesh));
    const body = skins.find((m) => m.name !== 'mane' && m.name !== 'crown' && m.name !== 'plain');
    const paint = body?.material as THREE.MeshStandardMaterial | undefined;
    const map = paint?.map;
    const relief = paint?.normalMap ?? undefined;
    const stuff = paint?.roughnessMap ?? undefined;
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
    const mane = skins.find((m) => m.name === 'mane');
    const crown = skins.find((m) => m.name === 'crown');
    const plain = skins.find((m) => m.name === 'plain');
    const lining = skins.find((m) => m.name === 'lining');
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
      // People: a whole number added to the place across the page says what each sheet is made of. See STUFF in art/robe.py.
      const made = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const u = uv.getX(i), k = Math.max(0, Math.floor(u - 1e-4));
        if (!k) continue;
        made[i * 2] = k;
        uv.setX(i, u - k);
      }
      if (m === body && mane) for (let i = 0; i < n; i++) if (uv.getX(i) > 0.75 && uv.getY(i) < 0.65) fx[i * 2 + 1] = -1;
      g.setAttribute('aFx', new THREE.BufferAttribute(fx, 2));
      g.setAttribute('aUv', new THREE.BufferAttribute(made, 2));
      g.setIndex(Array.from(m.geometry.index!.array));
      return g;
    };
    let geo = part(body);
    let ink: THREE.BufferGeometry | undefined;
    if (plain) {
      // Linings lie so close under the cloth that their line would show through it: only the outer pieces get one.
      const n = geo.index!.count;
      geo = mergeGeometries([geo, part(plain)]);
      if (lining) {
        const inner = part(lining), fx = inner.getAttribute('aFx');
        for (let i = 0; i < fx.count; i++) fx.setY(i, -1);
        geo = mergeGeometries([geo, inner]);
      }
      ink = new THREE.BufferGeometry();
      for (const k in geo.attributes) ink.setAttribute(k, geo.attributes[k]);
      ink.setIndex(geo.index);
      ink.setDrawRange(0, n);
    }
    const sheet = scene.getObjectByName('face') as THREE.Mesh | undefined;
    const neck = at.get('head');
    const face = sheet?.isMesh && neck ? sheet.geometry.clone().applyMatrix4(sheet.matrixWorld).translate(-neck.x, -neck.y, -neck.z) : undefined;
    const more = mane ?? crown;
    return { geo, alpha: more ? mergeGeometries([geo, part(more)]) : geo, ink, bones, map, relief, stuff, face };
  } catch (e) {
    console.warn(`Creature ${url} was not used:`, e);
    return null;
  }
}
