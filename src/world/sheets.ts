import * as THREE from 'three';
import { spend, unpack } from './models';
import { HALF, SIZE } from './layout';
import { GLSL_LAMP, GLSL_SKIN, inject, page, patch, type Skinned } from './materials';

/** Shapes out of one file, by name: `pine`, `pine_mid`, `pine_far` and so on. */
export type Shapes = Map<string, THREE.BufferGeometry>;

/**
 * Pictures shared by many shapes. `c` holds colour and, for sprays, the outline. `d` tells how sprays lean and how open they lie
 * (art/sprays.py), or for scanned pieces which way each spot faces (art/scans.py).
 */
export interface Sheet {
  c: { value: THREE.Texture };
  d: { value: THREE.Texture };
}
const dot = (r: number, g: number, b: number, a: number) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  t.needsUpdate = true;
  return t;
};
const spray = (): Sheet => ({ c: { value: dot(90, 120, 60, 0) }, d: { value: dot(128, 128, 255, 255) } });
const scan = (): Sheet => ({ c: { value: dot(140, 135, 125, 90) }, d: { value: dot(128, 255, 128, 255) } });
/** All sheets, blank until their pictures arrive. */
export const SHEETS = { trees: spray(), herbs: spray(), wild: scan(), wares: scan() };
export type SheetName = keyof typeof SHEETS;
const pics = import.meta.glob<string>('../assets/sheets/*.webp', { eager: true, query: '?url', import: 'default' });

async function picture(name: string, colour: boolean) {
  const url = pics[`../assets/sheets/${name}.webp`];
  if (!url) throw new Error(`no picture ${name}`);
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  // Clear pixels keep the colour that was bled into them, or every leaf would get a dark rim.
  const t = spend(new THREE.Texture(await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })));
  t.flipY = false;
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
export async function loadSheet(name: SheetName) {
  try {
    const [c, d] = await Promise.all([picture(`${name}-c`, true), picture(`${name}-d`, false)]);
    SHEETS[name].c.value = c;
    SHEETS[name].d.value = d;
  } catch (e) {
    console.warn(`The ${name} stay bare:`, e);
  }
}

/** Null if the file is no good, and the game makes do with plainer shapes of its own. */
export async function loadShapes(url: string | undefined): Promise<Shapes | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(25000) });
    if (!res.ok) throw new Error(`${res.status}`);
    const scene = await unpack(await res.arrayBuffer());
    scene.updateMatrixWorld(true);
    const out: Shapes = new Map();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const g = new THREE.BufferGeometry();
      const n = m.geometry.getAttribute('position').count;
      for (const [k, as, size] of [['position', 'position', 3], ['normal', 'normal', 3], ['uv', 'uv', 2], ['color', 'aTree', 4]] as const) {
        const a = m.geometry.getAttribute(k);
        const v = new Float32Array(n * size);
        for (let i = 0; i < n; i++) for (let j = 0; j < size; j++) v[i * size + j] = a.getComponent(i, j);
        g.setAttribute(as, new THREE.BufferAttribute(v, size));
      }
      g.setIndex(m.geometry.index!.clone());
      out.set(m.name, g.applyMatrix4(m.matrixWorld));
      g.computeBoundingSphere();
    });
    return out;
  } catch (e) {
    console.warn('Shapes were not used:', e);
    return null;
  }
}

/** Cut-out sprays shrink away with distance unless their outline is filled out again as the picture gets smaller. */
export const SPRAY = /* glsl */ `
vec4 spray(sampler2D s, vec2 p){
  vec2 a = dFdx(p) * 2048.0, b = dFdy(p) * 2048.0;
  float lod = 0.5 * log2(max(dot(a, a), dot(b, b)) + 1e-6);
  vec4 q = texture2D(s, p);
  // Beyond the fifth halving neighbours on the sheet would run into each other.
  if (lod > 5.0) q = textureLod(s, p, 5.0);
  q.a *= 1.0 + 0.26 * clamp(lod, 0.0, 6.0);
  return q;
}`;

/** Sets scanned pieces side by side as one shape: name, x, z, turn and scale of each, and how far above the ground it stands. */
export function pile(from: Shapes, list: [string, number, number, number, number, number?][], far = false) {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const tree: number[] = [];
  const ix: number[] = [];
  for (const [name, x, z, turn, k, y = 0] of list) {
    const g = from.get(far ? `${name}_far` : name);
    if (!g) continue;
    const first = pos.length / 3;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const { position: p, normal: n, uv: u } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      pos.push((p.getX(i) * c + p.getZ(i) * s) * k + x, p.getY(i) * k + y, (p.getZ(i) * c - p.getX(i) * s) * k + z);
      nor.push(n.getX(i) * c + n.getZ(i) * s, n.getY(i), n.getZ(i) * c - n.getX(i) * s);
      uv.push(u.getX(i), u.getY(i));
      // The sheet tells which way a spot of the unturned piece faces.
      tree.push(turn, 0, 0, 0);
    }
    for (let i = 0; i < g.index!.count; i++) ix.push(first + g.index!.getX(i));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute('aTree', new THREE.Float32BufferAttribute(tree, 4));
  out.setIndex(ix);
  return out;
}

export interface Lie {
  /** Rock that takes on the colour of the land it lies in. */
  land?: boolean;
  /** How much of the land has settled on top: grass and moss, snow or sand. */
  cap?: number;
  /** A photographed surface for a closer look, and how many metres one tile of it spans. */
  grain?: [Skinned, number];
}
/** What scanned pieces wear. Colour and finish come from one picture, the lie of each spot from the other, see art/scans.py. */
export function scanMat(name: 'wild' | 'wares', { land = false, cap = 0, grain }: Lie = {}) {
  return patch(
    new THREE.MeshStandardMaterial({ map: SHEETS[name].c.value }),
    `scan${land ? '-land' : ''}${cap ? '-cap' : ''}${grain ? `-${grain.join('')}` : ''}`,
    (s) => {
      s.vertexShader = inject(s.vertexShader, 'common', 'attribute vec4 aTree; varying mat3 vRot; varying vec3 vKW, vLand; uniform sampler2D uGround;');
      s.vertexShader = inject(
        s.vertexShader,
        'begin_vertex',
        `mat4 kM = modelMatrix;
        #ifdef USE_INSTANCING
          kM = modelMatrix * instanceMatrix;
        #endif
        float kc = cos(aTree.x), ks = sin(aTree.x);
        vRot = mat3(normalize(kM[0].xyz), normalize(kM[1].xyz), normalize(kM[2].xyz)) * mat3(kc, 0.0, -ks, 0.0, 1.0, 0.0, ks, 0.0, kc);
        vKW = (kM * vec4(position, 1.0)).xyz;
        vLand = ${land || cap ? `textureLod(uGround, (kM[3].xz + ${HALF.toFixed(1)}) / ${SIZE.toFixed(1)}, 2.0).rgb` : 'vec3(0.0)'};`,
      );
      s.fragmentShader = inject(s.fragmentShader, 'common', `varying mat3 vRot; varying vec3 vKW, vLand; uniform sampler2D uFace, uDetail; uniform float uNight, uCap; vec3 kFace; float kRough, kMetal, kGlow;\n${GLSL_LAMP}${GLSL_SKIN}`);
      s.fragmentShader = s.fragmentShader.replace(
        '#include <map_fragment>',
        `vec4 kPic = texture2D(map, vMapUv);
        kFace = normalize(vRot * (texture2D(uFace, vMapUv).xyz * 2.0 - 1.0));
        kGlow = step(0.97, kPic.a); kMetal = step(0.5, kPic.a) * (1.0 - kGlow);
        kRough = kGlow > 0.5 ? 0.7 : clamp(kMetal > 0.5 ? (kPic.a - 0.55) / 0.39 : kPic.a / 0.42, 0.04, 1.0);
        diffuseColor.rgb *= kPic.rgb;
        ${land ? 'diffuseColor.rgb *= 4.4 * mix(vec3(0.27, 0.262, 0.225), vLand, 0.34);' : ''}
        ${
          grain
            ? `float kNear = 1.0 - smoothstep(10.0, 45.0, length(vKW - cameraPosition));
        Worn kq = wornBy(${page(grain[0])}, vKW, kFace, ${grain[1].toFixed(2)});
        diffuseColor.rgb *= mix(vec3(1.0), kq.c, 0.75 * kNear); kFace = normalize(kFace + kq.way * 0.6 * kNear); kRough = mix(kRough, kq.r, 0.5);`
            : ''
        }
        ${
          cap
            ? `float kc = texture2D(uDetail, vKW.xz * 0.31 + vKW.y * 0.11).r, kTop = smoothstep(0.42, 0.78, kFace.y + (kc - 0.5) * 0.9) * uCap;
        diffuseColor.rgb = mix(diffuseColor.rgb, vLand * (0.55 + 0.75 * kc), kTop); kRough = mix(kRough, 0.93, kTop); kMetal *= 1.0 - kTop;`
            : ''
        }`,
      );
      s.fragmentShader = inject(s.fragmentShader, 'roughnessmap_fragment', 'roughnessFactor = kRough;');
      s.fragmentShader = inject(s.fragmentShader, 'metalnessmap_fragment', 'metalnessFactor = kMetal;');
      s.fragmentShader = inject(s.fragmentShader, 'normal_fragment_begin', 'normal = normalize((viewMatrix * vec4(kFace, 0.0)).xyz); nonPerturbedNormal = normal;');
      s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', 'if (uLampN > 0) totalEmissiveRadiance += diffuseColor.rgb * lampLight(vKW, kFace); totalEmissiveRadiance += kGlow * diffuseColor.rgb * vec3(1.0, 0.68, 0.36) * (0.35 + 3.2 * uNight);');
    },
    { uFace: SHEETS[name].d, uCap: { value: cap } },
  );
}
