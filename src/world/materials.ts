import * as THREE from 'three';
import { hash2 } from '../core/math';
import { CELL, N, type Heightfield } from './heightfield';
import { HALF } from './layout';

type V3 = [number, number, number];

/** One uniform set shared by every material, so sky, fog, wind and terrain always agree. */
export const U = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.4) },
  uZenith: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uGlow: { value: new THREE.Color() },
  uCloud: { value: new THREE.Color() },
  uFogD: { value: 0.00128 },
  uNight: { value: 0 },
  uDoom: { value: 0 },
  uPlayer: { value: new THREE.Vector3() },
  uGrassC: { value: new THREE.Vector3() },
  uRim: { value: new THREE.Color(1, 0.95, 0.85) },
  uHeight: { value: null as THREE.DataTexture | null },
  uGround: { value: null as THREE.DataTexture | null },
  uGData: { value: null as THREE.DataTexture | null },
  uDetail: { value: null as THREE.DataTexture | null },
};

export const GLSL_FOG = /* glsl */ `
uniform vec3 uHorizon, uGlow, uCloud, uSunDir;
uniform float uFogD;
vec3 fogTint(vec3 n){
  float s = max(dot(n, uSunDir), 0.0);
  return mix(uHorizon, uGlow, pow(s, 5.0) * 0.7);
}
vec3 applyFog(vec3 c, vec3 dir){
  float d = length(dir);
  vec3 n = dir / max(d, 0.001);
  float f = 1.0 - exp(-pow(d * uFogD, 1.45));
  float y = cameraPosition.y + dir.y;
  float low = smoothstep(30.0, -8.0, y) * smoothstep(15.0, 220.0, d);
  c = mix(c, uCloud, low * 0.92);
  return mix(c, fogTint(n), f);
}`;

export const GLSL_TERRAIN = /* glsl */ `
uniform highp sampler2D uHeight;
float th(ivec2 p){ return texelFetch(uHeight, clamp(p, ivec2(0), ivec2(${N - 1})), 0).r; }
float terrainH(vec2 w){
  vec2 g = (w + ${HALF.toFixed(1)}) / ${CELL.toFixed(1)};
  ivec2 i = ivec2(floor(g)); vec2 f = fract(g);
  float b = th(i + ivec2(1,0)), c = th(i + ivec2(0,1));
  if (f.x + f.y <= 1.0) { float a = th(i); return a + (b-a)*f.x + (c-a)*f.y; }
  float d = th(i + ivec2(1,1)); return d + (c-d)*(1.0-f.x) + (b-d)*(1.0-f.y);
}`;

const C = THREE.ShaderChunk as unknown as Record<string, string>;
C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogDir;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\nvFogDir = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vFogDir;\n${GLSL_FOG}\n#endif`;
C.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb = applyFog(gl_FragColor.rgb, vFogDir);\n#endif';

type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> };

/** Attach the shared uniforms, then let the caller edit the shader. */
export function patch<T extends THREE.Material>(mat: T, key: string, edit?: (s: Shader) => void, extra: Record<string, THREE.IUniform> = {}): T {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, extra);
    edit?.(s as unknown as Shader);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
export const inject = (src: string, chunk: string, after: string, before = '') => src.replace(`#include <${chunk}>`, `${before}\n#include <${chunk}>\n${after}`);

/** Vertex-coloured material for props, plants and characters. aFx.x selects the surface kind. */
function uberEdit(toon: boolean) {
  return (s: Shader) => {
    s.vertexShader = inject(s.vertexShader, 'common', 'attribute vec2 aFx; attribute vec2 aUv; varying float vKind; varying vec2 vKUv; uniform float uTime;');
    s.vertexShader = inject(
      s.vertexShader,
      'begin_vertex',
      `vKind = aFx.x; vKUv = aUv;
      if (aFx.y > 0.0) {
        #ifdef USE_INSTANCING
          vec2 wo = instanceMatrix[3].xz;
        #else
          vec2 wo = modelMatrix[3].xz;
        #endif
        float ph = dot(wo, vec2(0.21, 0.17)) + uTime * 1.25;
        float gust = 0.6 + 0.4 * sin(uTime * 0.37 + wo.x * 0.02);
        transformed.x += (sin(ph) + sin(ph * 2.3 + position.y) * 0.35) * aFx.y * gust;
        transformed.z += cos(ph * 0.8 + position.y * 0.4) * aFx.y * 0.6 * gust;
      }`,
    );
    s.fragmentShader = inject(s.fragmentShader, 'common', 'varying float vKind; varying vec2 vKUv; uniform float uTime, uNight, uFlash, uFade; uniform vec3 uRim, uFlashC;');
    s.fragmentShader = inject(
      s.fragmentShader,
      'color_fragment',
      `if (vKind > 0.5 && vKind < 1.5) {
        float rib = abs(fract(vKUv.x) - 0.5) * 2.0;
        float row = fract(vKUv.y);
        diffuseColor.rgb *= 0.62 + 0.5 * smoothstep(0.1, 0.75, rib) - 0.16 * smoothstep(0.82, 1.0, row);
      } else if (vKind > 2.5 && vKind < 3.5) {
        vec2 bl = vec2(vKUv.x + step(1.0, mod(vKUv.y, 2.0)) * 0.5, vKUv.y);
        vec2 e = min(fract(bl), 1.0 - fract(bl));
        diffuseColor.rgb *= 0.78 + 0.22 * smoothstep(0.0, 0.07, min(e.x, e.y));
      }
      if (uFade > 0.0) {
        float hs = fract(sin(dot(floor(gl_FragCoord.xy * 0.5), vec2(12.9898, 78.233))) * 43758.5453);
        if (hs < uFade) discard;
      }`,
    );
    s.fragmentShader = inject(
      s.fragmentShader,
      'emissivemap_fragment',
      `if (vKind > 1.5 && vKind < 2.5) totalEmissiveRadiance += diffuseColor.rgb * (0.12 + uNight * 1.7);
      if (vKind > 4.5) totalEmissiveRadiance += diffuseColor.rgb * (1.1 + 0.35 * sin(uTime * 2.4));
      totalEmissiveRadiance += uFlashC * uFlash;`,
    );
    if (toon) {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_lambert_pars_fragment>',
        C.lights_lambert_pars_fragment.replace('saturate( dot( geometryNormal, directLight.direction ) )', 'smoothstep(-0.04, 0.34, dot( geometryNormal, directLight.direction )) * 0.92'),
      );
      s.fragmentShader = inject(
        s.fragmentShader,
        'opaque_fragment',
        '',
        `float rimT = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.2);
        outgoingLight += uRim * rimT * (0.16 + 0.3 * saturate(normal.y + 0.2)) ;`,
      );
    }
  };
}
export interface FxUniforms {
  uFlash: { value: number };
  uFade: { value: number };
  uFlashC: { value: THREE.Color };
}
const still = (): FxUniforms => ({ uFlash: { value: 0 }, uFade: { value: 0 }, uFlashC: { value: new THREE.Color(1, 0.9, 0.75) } });

export const propMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), 'prop', uberEdit(false), { ...still() });
export const leafMat = patch(
  new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  'leaf',
  (s) => {
    uberEdit(true)(s);
    // Leaf cards carry the canopy's normal, so the back of a card must light like its front.
    s.fragmentShader = inject(s.fragmentShader, 'normal_fragment_begin', 'normal = normalize(vNormal);');
  },
  { ...still() },
);

/** Per-creature instance: same program, its own hit flash and dissolve. */
export function creatureMat() {
  const fx = still();
  const mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'creature', uberEdit(true), { ...fx });
  return { mat, fx };
}

export function outlineMat(width: number, color = 0x1c1a22) {
  const uFade = { value: 0 };
  const mat = patch(
    new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }),
    'outline',
    (s) => {
      s.vertexShader = inject(s.vertexShader, 'common', 'uniform float uW; attribute vec2 aFx;');
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * uW * (aFx.y < -0.5 ? -1.0 : 1.0);');
      s.fragmentShader = inject(s.fragmentShader, 'common', 'uniform float uFade;');
      s.fragmentShader = inject(s.fragmentShader, 'color_fragment', 'if (uFade > 0.05) discard;');
    },
    { uW: { value: width }, uFade },
  );
  return { mat, uFade };
}

/** Soft additive or alpha surface with a fresnel edge: qi shells, wards, the giant palm. */
export function qiMat(color: THREE.ColorRepresentation, opts: { opacity?: number; edge?: number; side?: THREE.Side; add?: boolean } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uC: { value: new THREE.Color(color) }, uO: { value: opts.opacity ?? 1 }, uE: { value: opts.edge ?? 2 } },
    transparent: true,
    depthWrite: false,
    side: opts.side ?? THREE.DoubleSide,
    blending: opts.add === false ? THREE.NormalBlending : THREE.AdditiveBlending,
    vertexShader: `varying vec3 vN, vV, vP; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uC; uniform float uO,uE,uTime; varying vec3 vN,vV,vP;
      void main(){ float f = pow(1.0-abs(dot(normalize(vN),normalize(vV))), uE);
      float w = 0.8+0.2*sin(vP.y*5.0 - uTime*3.0 + vP.x*3.0);
      gl_FragColor = vec4(uC*(0.35+f*1.3)*w, uO*(0.16+f*0.9)); }`,
  });
}

function detailTexture() {
  const S = 256;
  const px = new Uint8Array(S * S * 4);
  const tile = (x: number, y: number, f: number) => {
    const g = (a: number, b: number) => hash2(((a % f) + f) % f, (((b % f) + f) % f) + f * 131);
    const u = (x / S) * f;
    const v = (y / S) * f;
    const xi = Math.floor(u);
    const yi = Math.floor(v);
    let fx = u - xi;
    let fy = v - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const a = g(xi, yi) * (1 - fx) + g(xi + 1, yi) * fx;
    const b = g(xi, yi + 1) * (1 - fx) + g(xi + 1, yi + 1) * fx;
    return a * (1 - fy) + b * fy;
  };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const o = (y * S + x) * 4;
      const sum = (f: number) => tile(x, y, f) * 0.5 + tile(x, y, f * 2) * 0.27 + tile(x, y, f * 4) * 0.15 + tile(x, y, f * 8) * 0.08;
      px[o] = sum(16) * 255;
      px[o + 1] = sum(4) * 255;
      px[o + 2] = (1 - Math.abs(sum(6) * 2 - 1)) * 255;
      px[o + 3] = 255;
    }
  const t = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function uploadWorld(hf: Heightfield) {
  const h = new THREE.DataTexture(hf.h, N, N, THREE.RedFormat, THREE.FloatType);
  h.needsUpdate = true;
  U.uHeight.value = h;
  const lin = (d: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, N, N, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  U.uGround.value = lin(hf.color, true);
  U.uGData.value = lin(hf.data, false);
  U.uDetail.value = detailTexture();
}

export interface PartOpts {
  c: string;
  /** Colour at the top of the part, for a vertical gradient. */
  c2?: string;
  p?: V3;
  r?: V3;
  s?: V3 | number;
  /** 0 plain, 1 roof tiles, 2 lit at night, 3 masonry, 5 always glowing. */
  kind?: number;
  sway?: number | ((x: number, y: number, z: number) => number);
  /** false keeps the ink outline off small surface details. */
  line?: boolean;
  bone?: number;
  skin?: (x: number, y: number, z: number) => [number, number, number, number];
  uv?: number;
}

/** Merges many primitive parts into one vertex-coloured (optionally skinned) geometry. */
export class Builder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private fx: number[] = [];
  private uv: number[] = [];
  private idx: number[] = [];
  private si: number[] = [];
  private sw: number[] = [];
  private skinned = false;
  /** Applied after each part's own transform; lets a caller place whole sub-assemblies. */
  base = new THREE.Matrix4();

  add(geo: THREE.BufferGeometry, o: PartOpts) {
    const s = o.s === undefined ? [1, 1, 1] : typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...(o.p ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.r ?? [0, 0, 0]))),
      new THREE.Vector3(s[0], s[1], s[2]),
    );
    m.premultiply(this.base);
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const P = geo.attributes.position;
    const Q = geo.attributes.normal;
    const T = geo.attributes.uv;
    const off = this.pos.length / 3;
    const v = new THREE.Vector3();
    const c1 = new THREE.Color(o.c);
    const c2 = new THREE.Color(o.c2 ?? o.c);
    const c = new THREE.Color();
    geo.computeBoundingBox();
    const b = geo.boundingBox!;
    const hy = b.max.y - b.min.y || 1;
    if (o.bone !== undefined || o.skin) this.skinned = true;
    for (let i = 0; i < P.count; i++) {
      const ly = (P.getY(i) - b.min.y) / hy;
      v.fromBufferAttribute(P, i).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      const { x, y, z } = v;
      v.fromBufferAttribute(Q, i).applyMatrix3(nm).normalize();
      this.nor.push(v.x, v.y, v.z);
      c.copy(c1).lerp(c2, ly);
      this.col.push(c.r, c.g, c.b);
      this.fx.push(o.kind ?? 0, o.line === false ? -1 : typeof o.sway === 'function' ? o.sway(x, y, z) : (o.sway ?? 0));
      const us = o.uv ?? 1;
      this.uv.push(T ? T.getX(i) * us : 0, T ? T.getY(i) * us : 0);
      if (o.skin) {
        const w = o.skin(x, y, z);
        this.si.push(w[0], w[2], 0, 0);
        this.sw.push(w[1], w[3], 0, 0);
      } else {
        this.si.push(o.bone ?? 0, 0, 0, 0);
        this.sw.push(1, 0, 0, 0);
      }
    }
    const flip = m.determinant() < 0;
    const I = geo.index;
    const n = I ? I.count : P.count;
    for (let i = 0; i < n; i += 3) {
      const a = I ? I.getX(i) : i;
      const d = I ? I.getX(i + 1) : i + 1;
      const e = I ? I.getX(i + 2) : i + 2;
      if (flip) this.idx.push(off + a, off + e, off + d);
      else this.idx.push(off + a, off + d, off + e);
    }
    return this;
  }
  box(w: number, h: number, d: number, o: PartOpts) {
    return this.add(new THREE.BoxGeometry(w, h, d), o);
  }
  cyl(r1: number, r2: number, h: number, seg: number, o: PartOpts, open = false) {
    return this.add(new THREE.CylinderGeometry(r1, r2, h, seg, 1, open), o);
  }
  ball(r: number, detail: number, o: PartOpts) {
    return this.add(new THREE.SphereGeometry(r, 6 + detail * 4, 4 + detail * 3), o);
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aFx', new THREE.Float32BufferAttribute(this.fx, 2));
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.skinned) {
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    }
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

/** Icosphere pushed around by noise, smooth normals: foliage and boulders. */
export function blob(detail: number, rough: number, seed: number, flat = false) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const nrm = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + (hash2(Math.round(x * 40 + seed * 7), Math.round(y * 40) + Math.round(z * 40) * 97) - 0.5) * rough;
    p.setXYZ(i, x * k, y * k, z * k);
    nrm.setXYZ(i, x, y, z);
  }
  if (flat) g.computeVertexNormals();
  return g;
}
