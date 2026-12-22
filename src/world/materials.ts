import * as THREE from 'three';
import { hash2 } from '../core/math';
import { CELL, N, type Heightfield } from './heightfield';
import { HALF, HEART, GATE, PLOTS, SECT, VILLAGE } from './layout';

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
  /** The nearest lamps after dark: position and reach, then colour. */
  uLampP: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -999, 0, 1)) },
  uLampC: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
};

export const GLSL_LAMP = /* glsl */ `
uniform vec4 uLampP[6]; uniform vec3 uLampC[6];
vec3 lampLight(vec3 w, vec3 n){
  vec3 s = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec3 d = uLampP[i].xyz - w;
    float q = 1.0 - dot(d, d) / (uLampP[i].w * uLampP[i].w);
    if (q > 0.0) s += uLampC[i] * q * q * (0.4 + 0.6 * max(0.0, dot(normalize(d), n)));
  }
  return s;
}`;

const f1 = (n: number) => n.toFixed(2);
/** Metres inside the paving of the sect court, its two paths and the village square; negative outside. */
export const GLSL_PAVE = /* glsl */ `
const vec2 PC = vec2(${f1(SECT.x + HEART[0])}, ${f1(SECT.z + HEART[1])});
const vec2 PH = vec2(${f1(PLOTS.hall[0] - HEART[0])}, ${f1(PLOTS.hall[1] + 8 - HEART[1])});
const vec2 PG = vec2(${f1(GATE[0] - HEART[0])}, ${f1(GATE[1] - HEART[1])});
const vec2 PV = vec2(${f1(VILLAGE.x + 3)}, ${f1(VILLAGE.z + 4)});
float strip(vec2 p, vec2 b){ return 1.9 - length(p - b * clamp(dot(p, b) / dot(b, b), 0.0, 1.0)); }
float paved(vec2 w){
  vec2 p = w - PC;
  return max(max(15.6 - length(p), 8.6 - length(w - PV)), max(strip(p, PH), strip(p, PG)));
}`;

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
function uberEdit(toon: boolean, leaf = false) {
  return (s: Shader) => {
    // Each material compiles only the surfaces it can carry.
    const set = !toon ? 'K_BUILD' : leaf ? 'K_BARK' : 'K_CLOTH';
    s.fragmentShader = `#define ${set}\n${s.fragmentShader}`;
    s.vertexShader = inject(s.vertexShader, 'common', 'attribute vec2 aFx; attribute vec2 aUv; varying float vKind; varying vec2 vKUv; varying vec3 vKP, vKW, vKN, vKT; uniform float uTime; uniform sampler2D uGround;');
    s.vertexShader = inject(
      s.vertexShader,
      'begin_vertex',
      `vKind = aFx.x; vKUv = aUv; vKP = position; vKT = vec3(-1.0);
      mat4 kM = modelMatrix;
      #ifdef USE_INSTANCING
        kM = modelMatrix * instanceMatrix;
        // Boulders take on the colour of the land they lie in.
        if (aFx.x > 5.5 && aFx.x < 6.2) vKT = textureLod(uGround, (kM[3].xz + ${HALF.toFixed(1)}) / ${(HALF * 2).toFixed(1)}, 2.0).rgb;
      #endif
      vKW = (kM * vec4(position, 1.0)).xyz; vKN = mat3(kM) * normal;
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
    s.fragmentShader = inject(s.fragmentShader, 'common', 'varying float vKind; varying vec2 vKUv; varying vec3 vKP, vKW, vKN, vKT; uniform float uTime, uNight, uFlash, uFade; uniform vec3 uRim, uFlashC; uniform sampler2D uDetail; float kCrack; vec3 kN0; float kHash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }' + GLSL_LAMP);
    s.fragmentShader = inject(
      s.fragmentShader,
      'color_fragment',
      `// Surface relief in metres, turned into a bumped normal further down. Fine work fades out before it can shimmer.
      float kH = 0.0, kD = length(vViewPosition), kN = 1.0 - smoothstep(16.0, 46.0, kD);
      #ifdef K_BUILD
      if (vKind > 0.5 && vKind < 1.5) {
        // Rows of barrel tiles: round caps over flat pans, each course lapping the next.
        float rib = 1.0 - abs(fract(vKUv.x) - 0.5) * 2.0;
        float cap = sqrt(max(0.0, 1.0 - pow((1.0 - rib) / 0.62, 2.0)));
        float row = fract(vKUv.y);
        float rt = kHash(floor(vKUv) + 0.5);
        kH = cap * 0.07 + (1.0 - row) * 0.018 * kN;
        diffuseColor.rgb *= (0.58 + 0.5 * cap) * (1.0 - 0.34 * smoothstep(0.86, 1.0, row) * kN) * mix(1.0, 0.84 + 0.3 * rt, kN);
        diffuseColor.rgb *= 0.82 + 0.36 * texture2D(uDetail, vKUv * vec2(0.05, 0.09)).g;
      } else if (vKind > 2.5 && vKind < 3.5) {
        // Dressed stone: every block its own tone, chipped edges, moss gathering in the joints.
        vec2 bl = vec2(vKUv.x + step(1.0, mod(vKUv.y, 2.0)) * 0.5, vKUv.y);
        vec2 e = min(fract(bl), 1.0 - fract(bl));
        float mn = texture2D(uDetail, vKUv * 0.31).r, mf = texture2D(uDetail, vKUv * 1.13 + 0.3).r;
        float je = smoothstep(0.0, 0.07, min(e.x, e.y * 0.6) + (mf - 0.5) * 0.035);
        kH = je * 0.028 + mf * 0.012 * kN;
        diffuseColor.rgb *= (0.62 + 0.38 * je) * (0.72 + 0.34 * mn + 0.2 * mf) * (0.86 + 0.26 * kHash(floor(bl)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.17, 0.07), (1.0 - je) * smoothstep(0.42, 0.62, mn) * 0.6);
      } else
      #endif
      if (vKind > 3.5 && vKind < 4.5) {
        // Foliage: clumps of light and shade, and a ragged leafy edge instead of a smooth one.
        float la = texture2D(uDetail, vKP.xy * 0.33 + 0.13).r, lb = texture2D(uDetail, vKP.zy * 0.33 + 0.57).r;
        float ln = la + lb - 0.5;
        float nv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        if (vKUv.x > 5.0) {
          // A card holds one spray of pointed leaves.
          vec2 lc = vec2(vKUv.x - 10.0, mod(vKUv.y + 1.0, 4.0) - 1.0);
          float la2 = atan(lc.y, lc.x), id = floor((vKUv.y + 1.0) / 4.0);
          float lobe = abs(cos(la2 * 3.5 + id * 1.7));
          float edge = (0.34 + 0.62 * pow(lobe, 0.65)) * (0.82 + 0.18 * cos(la2 * 2.0 + id));
          float lr = length(lc);
          if (lr > edge) discard;
          diffuseColor.rgb *= 0.74 + 0.42 * smoothstep(0.1, 0.9, lr);
        } else if (nv < (ln - 0.2) * 1.05) discard;
        diffuseColor.rgb *= 0.62 + 0.8 * ln;
      } else if (vKind > 5.5 && vKind < 6.5) {
        vec3 w = pow(abs(normalize(vKN)), vec3(4.0)); w /= w.x + w.y + w.z;
        vec4 s1 = texture2D(uDetail, vKW.zy * 0.17) * w.x + texture2D(uDetail, vKW.xz * 0.17) * w.y + texture2D(uDetail, vKW.xy * 0.17) * w.z;
        kCrack = smoothstep(0.0, 0.16, s1.a);
        kH = (s1.r * 0.09 + kCrack * 0.035) * (0.35 + 0.65 * kN);
        if (vKT.r >= 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vKT * 1.15, 0.68 + 0.22 * smoothstep(0.35, 0.8, w.y * step(0.0, vKN.y)));
        diffuseColor.rgb *= (0.5 + 0.95 * s1.r) * mix(0.76, 1.0, kCrack) * (0.78 + 0.44 * s1.g);
      }
      #ifdef K_BUILD
      if (vKind > 8.9 && vKind < 9.9) {
        // Timber: long grain, darker rings, and seams where it is boarded.
        float g1 = texture2D(uDetail, vec2(vKUv.x * 1.9, vKUv.y * 0.1)).r, g2 = texture2D(uDetail, vec2(vKUv.x * 7.0, vKUv.y * 0.34) + 0.37).r;
        float gr = g1 * 0.55 + g2 * 0.45;
        kH = gr * 0.02 * kN;
        diffuseColor.rgb *= 0.56 + 0.86 * mix(0.5, smoothstep(0.22, 0.78, gr), 0.35 + 0.65 * kN);
        if (vKind > 9.3) {
          float bx = vKUv.x / 0.24, bs = min(fract(bx), 1.0 - fract(bx));
          float bj = smoothstep(0.0, 0.07, bs);
          kH += bj * 0.012 * kN;
          diffuseColor.rgb *= mix(1.0, (0.5 + 0.5 * bj) * (0.84 + 0.3 * kHash(vec2(floor(bx), 3.0))), 0.3 + 0.7 * kN);
        }
      } else if (vKind > 9.9 && vKind < 10.9) {
        // Lime plaster: trowel marks, damp rising from the foot, rain streaks under the beam.
        float p1 = texture2D(uDetail, vKUv * 0.21).r, p2 = texture2D(uDetail, vKUv * vec2(1.3, 0.12) + 0.2).r, p3 = texture2D(uDetail, vKUv * 0.9).r;
        kH = p3 * 0.012 * kN;
        diffuseColor.rgb *= 0.8 + 0.2 * p1 + 0.14 * p3;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.66, 0.6, 0.48), clamp(smoothstep(1.5, 0.5, vKUv.y + p1 * 0.9) * 0.75 + smoothstep(0.52, 0.8, p2) * 0.3, 0.0, 0.8));
      } else if (vKind > 10.9 && vKind < 11.9) {
        // Bronze: worn bright on the edges, dull green in the hollows.
        float m1 = texture2D(uDetail, vKP.xy * 0.7 + vKP.z * 0.4).r, m2 = texture2D(uDetail, vKP.zy * 1.9 + 0.3).r;
        kH = m2 * 0.006 * kN;
        diffuseColor.rgb *= 0.62 + 0.5 * m1 + 0.2 * m2;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.23, 0.18), smoothstep(0.5, 0.72, m1) * 0.42);
      }
      #endif
      #ifdef K_CLOTH
      if (vKind > 11.9 && vKind < 12.9) {
        // Brocade: a gold lattice with a stitched knot in every diamond.
        float ku = atan(vKP.x, vKP.z + 0.0001) * 0.17;
        vec2 kd = vec2(ku + vKP.y, ku - vKP.y) / 0.034;
        vec2 kf = abs(fract(kd) - 0.5);
        float kn2 = 1.0 - smoothstep(3.0, 9.0, kD);
        float th = max(smoothstep(0.4, 0.47, max(kf.x, kf.y)), smoothstep(0.15, 0.09, length(kf)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.56, 0.22), th * 0.72 * kn2 + 0.12 * (1.0 - kn2));
      } else if (vKind > 12.9 && vKind < 13.9) {
        // Silk: soft weave, and cloud scrolls embroidered above the hem.
        float ku = atan(vKP.x, vKP.z + 0.0001) * 0.3;
        float kn2 = 1.0 - smoothstep(4.0, 12.0, kD);
        diffuseColor.rgb *= 0.93 + 0.12 * texture2D(uDetail, vec2(ku * 5.0, vKP.y * 0.6)).r;
        vec2 cq = vec2(ku / 0.115, (vKP.y - 0.3) / 0.115);
        float cr = floor(cq.y);
        cq.x += mod(cr, 2.0) * 0.5;
        vec2 cc = fract(cq) - vec2(0.5, 0.42);
        float ca = length(cc * vec2(1.0, 1.25)), cb = length((cc - vec2(0.24, -0.1)) * vec2(1.0, 1.2)), cd2 = length((cc + vec2(0.24, 0.1)) * vec2(1.0, 1.2));
        float cl = min(min(abs(ca - 0.22), abs(ca - 0.1)), min(abs(cb - 0.12), abs(cd2 - 0.12)));
        float hm = step(-0.5, cr) * step(cr, 1.5) * (1.0 - 0.45 * max(cr, 0.0)) * step(abs(vKP.x), 0.3);
        float lu = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.72, 0.62, 0.38), vec3(0.6, 0.42, 0.17), smoothstep(0.2, 0.6, lu)), smoothstep(0.045, 0.02, cl) * hm * 0.6 * kn2);
      }
      #endif
      #ifdef K_BARK
      if (vKind > 14.9) {
        // Bamboo: a pale raised ring at every joint, a dark line beneath it, faint length-wise ribs.
        float jy = fract((vKP.y + 0.4) / 0.72), jd = min(jy, 1.0 - jy) * 0.72;
        float jr = smoothstep(0.045, 0.02, jd);
        kH = jr * 0.02;
        diffuseColor.rgb *= 0.86 + 0.24 * texture2D(uDetail, vec2(vKUv.x * 6.0, vKP.y * 0.08)).r;
        diffuseColor.rgb = mix(diffuseColor.rgb * mix(0.62, 1.0, smoothstep(0.0, 0.16, jy)), vec3(0.62, 0.72, 0.36), jr * 0.8);
      } else if (vKind > 13.9) {
        // Bark: deep furrows running up the trunk, moss on the shaded side near the root.
        float b1 = texture2D(uDetail, vec2(vKUv.x * 1.5, vKUv.y * 0.22)).r, b2 = texture2D(uDetail, vec2(vKUv.x * 0.8, vKUv.y * 0.3) + 0.4).a;
        float bf = smoothstep(0.02, 0.3, b2) * 0.5 + b1 * 0.5;
        kH = bf * 0.06 * (0.3 + 0.7 * kN);
        diffuseColor.rgb *= 0.42 + 0.95 * bf;
        if (vKind < 14.3) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.2, 0.06), smoothstep(1.8, 0.2, vKP.y) * smoothstep(0.42, 0.7, b1) * 0.55);
      }
      #endif
      if (vKind > 7.5 && vKind < 8.9) {
        // Fur: fine strands lying along the body, or down it for beasts that stand upright.
        float ft = smoothstep(0.35, 0.8, abs(normalize(vKN).y));
        vec2 fa = vKind > 8.2 ? vec2((vKP.x + vKP.z) * 1.7, vKP.y * 0.42) : vec2(mix(vKP.y, vKP.x, ft) * 1.9, vKP.z * 0.5);
        float fn = texture2D(uDetail, fa).r * 0.65 + texture2D(uDetail, fa * 2.3 + 0.4).r * 0.35;
        diffuseColor.rgb *= 0.5 + 1.0 * smoothstep(0.22, 0.8, fn);
      }
      if (uFade > 0.0) {
        float hs = fract(sin(dot(floor(gl_FragCoord.xy * 0.5), vec2(12.9898, 78.233))) * 43758.5453);
        if (hs < uFade) discard;
      }`,
    );
    s.fragmentShader = inject(
      s.fragmentShader,
      'normal_fragment_begin',
      `{
        kN0 = normal;
        vec3 bp = -vViewPosition;
        vec3 bx1 = dFdx(bp), by1 = dFdy(bp);
        float hx = clamp(dFdx(kH), -0.03, 0.03), hy = clamp(dFdy(kH), -0.03, 0.03);
        vec3 br1 = cross(by1, normal), br2 = cross(normal, bx1);
        float bd = dot(bx1, br1);
        vec3 bg = sign(bd) * (hx * br1 + hy * br2);
        // Grazing faces would turn inside out, so the tilt is held in check.
        float bl2 = length(bg) / max(abs(bd), 1e-9);
        if (bl2 > 0.0) normal = normalize(normal - bg / max(abs(bd), 1e-9) * min(1.0, 0.9 / bl2));
      }`,
    );
    s.fragmentShader = inject(
      s.fragmentShader,
      'emissivemap_fragment',
      `
      #ifdef K_BUILD
      if (vKind > 10.9 && vKind < 11.9) {
        vec3 mv = normalize(vKW - cameraPosition), mn3 = normalize(vKN);
        vec3 mr = reflect(mv, mn3);
        float ml = 1.0 - uNight * 0.8;
        totalEmissiveRadiance += (diffuseColor.rgb * 1.6 + 0.12) * (pow(max(dot(mr, uSunDir), 0.0), 18.0) * 0.9 + 0.22 * smoothstep(-0.1, 0.9, mr.y)) * ml;
      }
      #endif
      if (vKind > 1.5 && vKind < 2.5) totalEmissiveRadiance += diffuseColor.rgb * (0.12 + uNight * 1.7);
      if (vKind > 3.5 && vKind < 4.5) totalEmissiveRadiance += diffuseColor.rgb * 0.1 * (1.0 - uNight);
      if (vKind > 4.5 && vKind < 5.5) totalEmissiveRadiance += diffuseColor.rgb * (1.1 + 0.35 * sin(uTime * 2.4));
      if (uNight > 0.02) totalEmissiveRadiance += diffuseColor.rgb * lampLight(vKW, normalize(vKN)) * uNight;
      if (vKind > 6.5 && vKind < 7.5) {
        // Cut crystal: dark heart, bright edges, light sliding through the facets.
        float cn = abs(dot(normal, normalize(vViewPosition)));
        float vein = texture2D(uDetail, vKP.xy * 0.22 + vec2(cn * 0.5, uTime * 0.02)).b;
        totalEmissiveRadiance += vec3(0.5, 1.0, 0.92) * pow(max(0.0, dot(normal, normalize(vec3(-0.35, 0.75, 0.55)))), 8.0) * 0.55;
        totalEmissiveRadiance += diffuseColor.rgb * (0.2 + 1.15 * pow(1.0 - cn, 1.6) + 0.75 * smoothstep(0.72, 0.98, vein)) * (0.9 + 0.2 * sin(uTime * 1.6));
        float cd = length(vViewPosition);
        if (cd < 4.2 && fract(sin(dot(floor(gl_FragCoord.xy * 0.5), vec2(12.9898, 78.233))) * 43758.5453) > smoothstep(1.4, 4.2, cd)) discard;
      }
      totalEmissiveRadiance += uFlashC * uFlash;`,
    );
    if (toon) {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_lambert_pars_fragment>',
        C.lights_lambert_pars_fragment.replace('saturate( dot( geometryNormal, directLight.direction ) )', leaf ? '(0.2 + 0.8 * smoothstep(-0.75, 0.8, dot( geometryNormal, directLight.direction )))' : 'smoothstep(-0.04, 0.34, dot( geometryNormal, directLight.direction )) * 0.92'),
      );
      s.fragmentShader = inject(
        s.fragmentShader,
        'opaque_fragment',
        '',
        `float rimT = pow(1.0 - saturate(dot(kN0, normalize(vViewPosition))), 3.2);
        if (vKind > 3.5 && vKind < 4.5) rimT *= 0.12;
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
    uberEdit(true, true)(s);
    // Leaf cards carry the canopy's normal, so the back of a card must light like its front.
    s.fragmentShader = inject(s.fragmentShader, 'normal_fragment_begin', 'normal = normalize(vNormal);');
  },
  { ...still() },
);

/**
 * A sculpted tree: painted bark, and foliage printed on cards round dark hearts. `shade` tints the undersides.
 * `limber` is how far the top of the trunk itself bends, and `bare` how much snow is missing from the lower side of a bough.
 * The left half of the picture above its lowest quarter is bark, everything else foliage: see art/tree.py.
 */
export function treeMat(map: THREE.Texture | null, { shade, limber = 0.012, bare = 0 }: { shade: string; limber?: number; bare?: number }) {
  const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide });
  // Card edges are smoothed along with the edges of solid shapes.
  mat.alphaToCoverage = true;
  return patch(
    mat,
    'tree',
    (s) => {
      s.vertexShader = inject(s.vertexShader, 'common', 'uniform float uTime, uLimber; varying vec3 vKW, vKN; varying float vLeaf, vUp;');
      s.vertexShader = inject(
        s.vertexShader,
        'begin_vertex',
        `mat4 kM = modelMatrix;
        #ifdef USE_INSTANCING
          kM = modelMatrix * instanceMatrix;
        #endif
        vKW = (kM * vec4(position, 1.0)).xyz; vKN = normalize(mat3(kM) * normal);
        vLeaf = uv.x < 0.5 && uv.y < 0.75 ? 0.0 : 1.0;
        vUp = normal.y;
        float ph = dot(kM[3].xz, vec2(0.21, 0.17)) + uTime * 1.25;
        float sw = (uLimber + (0.097 - min(uLimber, 0.06)) * vLeaf) * smoothstep(1.0, 7.0, position.y) * (0.6 + 0.4 * sin(uTime * 0.37 + kM[3].x * 0.02));
        transformed.x += (sin(ph) + sin(ph * 2.3 + position.y) * 0.35) * sw;
        transformed.z += cos(ph * 0.8 + position.y * 0.4) * sw * 0.6;`,
      );
      s.fragmentShader = inject(s.fragmentShader, 'common', 'uniform vec3 uShade; uniform float uNight, uBare; varying vec3 vKW, vKN; varying float vLeaf, vUp;' + GLSL_LAMP);
      s.fragmentShader = inject(s.fragmentShader, 'color_fragment', 'diffuseColor.rgb *= mix(vec3(1.0), mix(uShade, vec3(1.08), smoothstep(-0.55, 0.85, vUp)), vLeaf); if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb, vec3(0.1, 0.17, 0.15)), uBare * vLeaf);');
      // A card carries the roundness of its clump, so its back lights like its front.
      s.fragmentShader = inject(s.fragmentShader, 'normal_fragment_begin', 'normal = normalize(vNormal);');
      s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', 'totalEmissiveRadiance += diffuseColor.rgb * 0.1 * vLeaf * (1.0 - uNight); if (uNight > 0.02) totalEmissiveRadiance += diffuseColor.rgb * lampLight(vKW, normalize(vKN)) * uNight;');
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_lambert_pars_fragment>',
        C.lights_lambert_pars_fragment.replace('saturate( dot( geometryNormal, directLight.direction ) )', '(vLeaf > 0.5 ? 0.2 + 0.8 * smoothstep(-0.75, 0.8, dot( geometryNormal, directLight.direction )) : saturate( dot( geometryNormal, directLight.direction ) ))'),
      );
    },
    { uShade: { value: new THREE.Color(shade) }, uLimber: { value: limber }, uBare: { value: bare } },
  );
}

/** Per-creature instance: same program, its own hit flash and dissolve. */
export function creatureMat(map?: THREE.Texture, tint = '#fff') {
  const fx = still();
  if (map) {
    // Painted creatures: paint much greener than it is red glows, and so do amber eyes.
    const mat = new THREE.MeshLambertMaterial({ map, color: tint });
    patch(
      mat,
      'creature-map',
      (s) => {
        uberEdit(true)(s);
        s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', 'totalEmissiveRadiance += diffuseColor.rgb / diffuse * max(smoothstep(0.1, 0.3, (diffuseColor.g - diffuseColor.r) / diffuse.g), smoothstep(0.45, 0.7, (diffuseColor.r - diffuseColor.b) / diffuse.r) * 0.6) * (0.75 + 0.3 * sin(uTime * 2.4));');
      },
      { ...fx },
    );
    return { mat, fx };
  }
  const mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'creature', uberEdit(true), { ...fx });
  return { mat, fx };
}

export function outlineMat(width: number, color = 0x2e211f) {
  const uFade = { value: 0 };
  const mat = patch(
    new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }),
    'outline',
    (s) => {
      s.vertexShader = inject(s.vertexShader, 'common', 'uniform float uW; attribute vec2 aFx;');
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', // Thinner up close, so portraits keep a fine line.
        'vec3 transformed = position + normal * uW * clamp(distance(cameraPosition, modelMatrix[3].xyz) * 0.13, 0.22, 1.0) * (aFx.y < -0.5 ? -1.0 : 1.0);');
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
  // Distance to the nearest edge between scattered cells: cracks in rock, plates on lava.
  const F = 9;
  const crack = (u: number, v: number) => {
    u = u * F + (tile(u * S, v * S, 8) - 0.5) * 0.9;
    v = v * F + (tile(v * S, u * S, 8) - 0.5) * 0.9;
    const xi = Math.floor(u);
    const yi = Math.floor(v);
    let a = 9;
    let b = 9;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const cx = (((xi + i) % F) + F) % F;
        const cy = (((yi + j) % F) + F) % F;
        const d = Math.hypot(xi + i + hash2(cx, cy + 311) - u, yi + j + hash2(cx + 97, cy) - v);
        if (d < a) {
          b = a;
          a = d;
        } else if (d < b) b = d;
      }
    return Math.min(1, b - a);
  };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const o = (y * S + x) * 4;
      const sum = (f: number) => tile(x, y, f) * 0.5 + tile(x, y, f * 2) * 0.27 + tile(x, y, f * 4) * 0.15 + tile(x, y, f * 8) * 0.08;
      px[o] = sum(16) * 255;
      px[o + 1] = sum(4) * 255;
      px[o + 2] = (1 - Math.abs(sum(6) * 2 - 1)) * 255;
      px[o + 3] = crack(x / S, y / S) * 255;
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
    t.anisotropy = 8;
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
  /**
   * 0 plain, 1 roof tiles, 2 lit at night, 3 masonry, 4 foliage, 5 always glowing, 6 rock (6.3 keeps its own colour), 7 crystal, 8 fur along z, 8.5 fur along y,
   * 9 timber, 9.5 boards, 10 plaster, 11 bronze, 12 brocade, 13 silk, 14 bark (14.5 without moss), 15 bamboo.
   */
  kind?: number;
  sway?: number | ((x: number, y: number, z: number) => number);
  /** false keeps the ink outline off small surface details. */
  line?: boolean;
  /** Colours each point by place and facing, instead of the gradient. */
  paint?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => THREE.Color;
  bone?: number;
  skin?: (x: number, y: number, z: number) => [number, number, number, number];
  uv?: number;
  /** Axis the wood grain follows (0 x, 1 y, 2 z). Defaults to the part's longest side. */
  grain?: 0 | 1 | 2;
}

/** Merges many primitive parts into one vertex-coloured (optionally skinned) geometry. */
export class Builder {
  protected pos: number[] = [];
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
    // Wood, plaster and boxed masonry are measured in metres, so grain and blocks keep one size on every part.
    const kind = o.kind ?? 0;
    const flatBox = geo.type === 'BoxGeometry';
    const metric = (kind >= 9 && kind < 11) || kind >= 14 || (kind === 3 && flatBox);
    const size = [(b.max.x - b.min.x) * Math.abs(s[0]), hy * Math.abs(s[1]), (b.max.z - b.min.z) * Math.abs(s[2])];
    const long = kind === 3 || kind === 10 ? 1 : (o.grain ?? size.indexOf(Math.max(...size)));
    const shift = metric && kind !== 3 && kind !== 10 ? hash2(this.pos.length, 7) * 9 : 0;
    const measure = (i: number): [number, number] => {
      const at = [(P.getX(i) - b.min.x) * Math.abs(s[0]), (P.getY(i) - b.min.y) * Math.abs(s[1]), (P.getZ(i) - b.min.z) * Math.abs(s[2])];
      if (T && geo.type === 'CylinderGeometry' && long === 1) return [T.getX(i) * size[0] * Math.PI + shift, at[1] + shift];
      const n = [Math.abs(Q.getX(i)), Math.abs(Q.getY(i)), Math.abs(Q.getZ(i))];
      const [e, f] = [0, 1, 2].filter((q) => q !== long);
      // Across the face: the side axis that the face does not point along.
      const across = n[long] > 0.7 ? at[e] : n[e] > n[f] ? at[f] : at[e];
      const along = n[long] > 0.7 ? at[f] : at[long];
      return kind === 3 ? [across / 0.92, along / 0.44] : [across + (kind === 9.5 ? 0 : shift), along + shift];
    };
    for (let i = 0; i < P.count; i++) {
      const ly = (P.getY(i) - b.min.y) / hy;
      v.fromBufferAttribute(P, i).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      const { x, y, z } = v;
      v.fromBufferAttribute(Q, i).applyMatrix3(nm).normalize();
      this.nor.push(v.x, v.y, v.z);
      if (o.paint) c.copy(o.paint(x, y, z, v.x, v.y, v.z));
      else c.copy(c1).lerp(c2, ly);
      this.col.push(c.r, c.g, c.b);
      this.fx.push(o.kind ?? 0, o.line === false ? -1 : typeof o.sway === 'function' ? o.sway(x, y, z) : (o.sway ?? 0));
      const us = o.uv ?? 1;
      if (metric) this.uv.push(...measure(i));
      else this.uv.push(T ? T.getX(i) * us : 0, T ? T.getY(i) * us : 0);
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

  get empty() {
    return !this.idx.length;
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
    // Sites outlive their build, so the working lists are let go.
    for (const k of ['pos', 'nor', 'col', 'fx', 'uv', 'idx', 'si', 'sw'] as const) this[k] = [];
    return g;
  }
}

/** Notes down its parts and only shapes them when built, so a crowded place costs nothing until someone comes near. */
export class LazyBuilder extends Builder {
  private todo: (() => void)[] = [];
  private later(fn: () => void) {
    const at = this.base.clone();
    this.todo.push(() => {
      this.base = at;
      fn();
    });
    return this;
  }
  override add(geo: THREE.BufferGeometry, o: PartOpts) {
    return this.later(() => super.add(geo, o));
  }
  override box(w: number, h: number, d: number, o: PartOpts) {
    return this.later(() => super.add(new THREE.BoxGeometry(w, h, d), o));
  }
  override cyl(r1: number, r2: number, h: number, seg: number, o: PartOpts, open = false) {
    return this.later(() => super.add(new THREE.CylinderGeometry(r1, r2, h, seg, 1, open), o));
  }
  override ball(r: number, detail: number, o: PartOpts) {
    return this.later(() => super.add(new THREE.SphereGeometry(r, 6 + detail * 4, 4 + detail * 3), o));
  }
  override get empty() {
    return !this.todo.length;
  }
  override build() {
    for (const fn of this.todo) fn();
    this.todo = [];
    return super.build();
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

/** A boulder: a sphere cut by random planes, softened just enough to catch light. */
const quarry = new Map<string, THREE.BufferGeometry>();
export function boulder(detail: number, seed: number, cuts = 13) {
  // Cutting a stone is slow and many are shared, so each is cut once. Callers only read it.
  const key = `${detail},${seed},${cuts}`;
  const had = quarry.get(key);
  if (had) return had;
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const planes = Array.from({ length: cuts }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / cuts + (hash2(i, seed) - 0.5) * 0.4;
    const a = i * 2.39996 + hash2(seed, i) * 1.6;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    return { n: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).normalize(), d: 0.62 + hash2(i + 9, seed + 3) * 0.3 };
  });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const q of planes) {
      const o = v.dot(q.n) - q.d;
      if (o > 0) v.addScaledVector(q.n, -o * 0.92);
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  // Blend facet and averaged normals, so edges read as worn stone.
  const nrm = g.attributes.normal;
  const sum = new Map<string, THREE.Vector3>();
  const id = (i: number) => `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`;
  for (let i = 0; i < p.count; i++) {
    const s = sum.get(id(i)) ?? new THREE.Vector3();
    sum.set(id(i), s.add(v.fromBufferAttribute(nrm, i)));
  }
  for (let i = 0; i < p.count; i++) {
    v.copy(sum.get(id(i))!).normalize().multiplyScalar(1.6).add(new THREE.Vector3().fromBufferAttribute(nrm, i)).normalize();
    nrm.setXYZ(i, v.x, v.y, v.z);
  }
  quarry.set(key, g);
  return g;
}

/** A six-sided crystal, flat-faced, pointed at both ends, spanning -1..1. */
export function crystal(seed: number) {
  const ring = (y: number, r: number, k: number) => Array.from({ length: 6 }, (_, i) => new THREE.Vector3(Math.cos((i * Math.PI) / 3) * r * (0.86 + hash2(i, seed) * 0.28), y + (hash2(i + k, seed) - 0.5) * 0.16, Math.sin((i * Math.PI) / 3) * r * (0.86 + hash2(i, seed) * 0.28)));
  const lo = ring(-0.62, 0.72, 5);
  const hi = ring(0.5, 1, 11);
  const top = new THREE.Vector3((hash2(1, seed) - 0.5) * 0.3, 1, (hash2(2, seed) - 0.5) * 0.3);
  const bot = new THREE.Vector3(0, -1, 0);
  const pos: number[] = [];
  const t = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    t(lo[i], hi[j], lo[j]);
    t(lo[i], hi[i], hi[j]);
    t(hi[i], top, hi[j]);
    t(bot, lo[i], lo[j]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
