import * as THREE from 'three';
import { hash2 } from '../core/math';
import { CELL, N, SOIL_N, type Heightfield, type Patch } from './heightfield';
import { HALF, HEART, GATE, PLOTS, SIZE, TOWN, VILLAGE } from './layout';
import { LANES } from './towns';

type V3 = [number, number, number];

function grey() {
  const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}
/** No land in the way of the sun, until its shadow has been found. */
function bright() {
  const t = new THREE.DataTexture(new Float32Array([-9999]), 1, 1, THREE.RedFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
}
/** One page that changes nothing, until the real surfaces have been read. */
function blankPage(px: number[]) {
  const t = new THREE.DataArrayTexture(new Uint8Array(px), 1, 1, 1);
  t.needsUpdate = true;
  return t;
}
/**
 * The photographed surfaces from Poly Haven, in the order of their pages: see art/surfaces.py. The first eight are soils, in the order
 * of SOIL in heightfield.ts with turf before them.
 */
export const SKINS = ['meadow', 'litter', 'dirt', 'sand', 'snow', 'ash', 'mud', 'pebble', 'paving', 'cliff', 'strata', 'moss', 'stone', 'wood', 'plank', 'plaster', 'thatch', 'metal', 'silk', 'bark'] as const;
export type Skinned = (typeof SKINS)[number];
/** The page of a surface, as the shaders want it. */
export const page = (name: Skinned) => SKINS.indexOf(name).toFixed(1);

/** One uniform set shared by every material, so sky, fog, wind and terrain always agree. */
/** How many lamps throw their light at once. */
export const LAMPS = 16;
/** How many paved courts the ground can show at once. */
export const COURTS = 3;
/** Under how many marks of coming blows the grass lies down at once. */
export const MARKS = 8;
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
  /** Where the grass lies flat under the marks of coming blows: from where to where, how wide and how flat, and how many there are. */
  uBowAt: { value: Array.from({ length: MARKS }, () => new THREE.Vector4()) },
  uBowBy: { value: Array.from({ length: MARKS }, () => new THREE.Vector2()) },
  uBowN: { value: 0 },
  /** How far off single blades of grass still stand: up to there the soil lies in their shade. */
  uSward: { value: 30 },
  uRim: { value: new THREE.Color(1, 0.95, 0.85) },
  uHeight: { value: null as THREE.DataTexture | null },
  uGround: { value: null as THREE.DataTexture | null },
  /** Where the roads run: see `path` in heightfield.ts. */
  uPath: { value: null as THREE.DataTexture | null },
  uGData: { value: null as THREE.DataTexture | null },
  uDetail: { value: null as THREE.Texture | null },
  /** The chiselled cliff every rock wears; plain grey until its picture arrives. */
  uRock: { value: grey() as THREE.Texture },
  /** The surfaces: how each spot differs from the whole; and its lean, roughness and height. */
  uSkinC: { value: blankPage([128, 128, 128, 255]) as THREE.Texture },
  uSkinD: { value: blankPage([128, 128, 217, 128]) as THREE.Texture },
  /** How much of each soil lies where: see `soilA` in heightfield.ts. */
  uSoilA: { value: null as THREE.DataTexture | null },
  uSoilB: { value: null as THREE.DataTexture | null },
  /** Height above which the sun clears the land, everywhere: see shade.ts. */
  uLandTop: { value: bright() as THREE.Texture },
  /** Shadows of drifting clouds: where the pattern has got to, and how dark it is. */
  uVeil: { value: new THREE.Vector4() },
  uVeilT: { value: grey() as THREE.Texture },
  /** Metres from the near to the far end of the sun's shadow camera. */
  uSunSpan: { value: 700 },
  /** The water the eye is under: its colour, and how soon things are lost in it. 0 in the open air. */
  uDive: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** The water at hand: how high its surface lies, the time, how strongly the sun plays on the bottom, and how deep it can be. */
  uSurf: { value: new THREE.Vector4(-1e4, 0, 0, 0) },
  /** Rings spreading on the water: where and when each began, and how strong it is. */
  uRip: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, -99, 0)) },
  /** 1 while the player is in the water: it clears round a swimmer. */
  uWade: { value: 0 },
  /** 1 under an open sky, 0 in the heart of a storm. */
  uClear: { value: 1 },
  /** The middle of the paved courts nearest to the player, one to a sect. */
  uCourts: { value: Array.from({ length: COURTS }, () => new THREE.Vector2(1e5, 1e5)) },
  /** The nearest lamps that burn now: how many, then position and reach, then colour. */
  uLampN: { value: 0 },
  uLampP: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -999, 0, 1)) },
  uLampC: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3()) },
};

export const GLSL_LAMP = /* glsl */ `
uniform int uLampN; uniform vec4 uLampP[${LAMPS}]; uniform vec3 uLampC[${LAMPS}];
vec3 lampLight(vec3 w, vec3 n){
  vec3 s = vec3(0.0);
  for (int i = 0; i < uLampN; i++) {
    vec3 d = uLampP[i].xyz - w;
    float q = 1.0 - dot(d, d) / (uLampP[i].w * uLampP[i].w);
    if (q > 0.0) s += uLampC[i] * q * q * (0.4 + 0.6 * max(0.0, dot(normalize(d), n)));
  }
  return s;
}`;

const f1 = (n: number) => n.toFixed(2);
const [PV, PT] = [[VILLAGE.x + 3, VILLAGE.z + 4], [TOWN.x + 36, TOWN.z + 2]];
/** Metres inside the paving of the sect court, its two paths, the squares of the two towns and their lanes; negative outside. */
export const GLSL_PAVE = /* glsl */ `
uniform vec2 uCourts[${COURTS}];
const vec2 PH = vec2(${f1(PLOTS.hall[0] - HEART[0])}, ${f1(PLOTS.hall[1] + 5.5 - HEART[1])});
const vec2 PG = vec2(${f1(GATE[0] - HEART[0])}, ${f1(GATE[1] - HEART[1])});
const vec2 PV = vec2(${PV.map(f1)});
const vec2 PT = vec2(${PT.map(f1)});
const vec4 LN[${LANES.length}] = vec4[${LANES.length}](${LANES.map((l) => `vec4(${l.slice(0, 4).map(f1)})`)});
const float LW[${LANES.length}] = float[${LANES.length}](${LANES.map((l) => f1(l[4]))});
const float COURT = 17.0;
/** An avenue to the great hall, and a broad way in from the gate. */
float strip(vec2 p, vec2 b){ return (b == PH ? 4.6 : 2.6) - length(p - b * clamp(dot(p, b) / dot(b, b), 0.0, 1.0)); }
/** How far inside the nearest lane of a town, and which way it runs. */
vec3 lane(vec2 w){
  vec3 q = vec3(-9.0, 1.0, 0.0);
  if (min(length(w - PV) - 72.0, length(w - PT) - 92.0) > 0.0) return q;
  for (int i = 0; i < ${LANES.length}; i++) {
    vec2 b = LN[i].zw - LN[i].xy, p = w - LN[i].xy;
    float d = LW[i] - length(p - b * clamp(dot(p, b) / dot(b, b), 0.0, 1.0));
    if (d > q.x) q = vec3(d, normalize(b));
  }
  return q;
}
/** From the nearest court of a sect to here. */
vec2 fromCourt(vec2 w){
  vec2 p = w - uCourts[0];
  for (int i = 1; i < ${COURTS}; i++) { vec2 q = w - uCourts[i]; if (dot(q, q) < dot(p, p)) p = q; }
  return p;
}
float paved(vec2 w){
  vec2 p = fromCourt(w);
  return max(lane(w).x, max(max(max(COURT - length(p), 8.6 - length(w - PV)), 13.0 - length(w - PT)), max(strip(p, PH), strip(p, PG))));
}`;

/** The world is lit and mixed in linear light. The sky's colours are chosen as they should look on screen, so they pass through here. */
export const GLSL_LIN = /* glsl */ `
#ifndef HAS_LIN
#define HAS_LIN
vec3 toLin(vec3 c){ c = max(c, vec3(0.0)); return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }
vec3 toScreen(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
#endif`;
/** Makes a shader that paints in screen colours give off linear light instead, `gain` times as strong: above 1 it glows. */
export const hdr = (frag: string, gain = 1) => `${GLSL_LIN}\n${frag.replace(/void\s+main\s*\(\s*\)/, 'void paint()')}\nvoid main(){ paint(); gl_FragColor.rgb = toLin(gl_FragColor.rgb) * ${gain.toFixed(2)}; }`;

/**
 * Haze, in linear light. It lies in the valleys and thins out with height: mountains stand with their feet in mist and their crests
 * clear, one range paler than the next.
 */
export const GLSL_FOG = /* glsl */ `${GLSL_LIN}
uniform vec3 uHorizon, uGlow, uCloud, uSunDir, uZenith;
uniform float uFogD;
uniform vec4 uDive, uSurf;
// The colour of the sky behind, as in sky.ts: whatever stands far off melts into it, high or low.
vec3 fogTint(vec3 n){
  float s = max(dot(n, uSunDir), 0.0);
  return toLin(mix(mix(uHorizon, uGlow, pow(s, 5.0) * 0.7), uZenith, pow(smoothstep(-0.02, 0.8, n.y), 0.62)));
}
vec3 applyFog(vec3 c, vec3 dir){
  float d = length(dir);
  vec3 n = dir / max(d, 0.001);
  if (uDive.w > 0.0) {
    // Under water red is lost first, and everything melts into the water itself: bright towards the surface and the sun, dark below.
    float up = smoothstep(-0.8, 0.95, n.y), sunk = exp(min(0.0, cameraPosition.y - uSurf.x) * 0.03);
    vec3 w = uDive.rgb * sunk * (0.2 + 1.2 * up * up + 0.9 * pow(max(dot(n, uSunDir), 0.0), 5.0));
    return mix(w, c * exp(-d * uDive.w * vec3(1.3, 0.35, 0.22)), exp(-d * uDive.w));
  }
  float y = cameraPosition.y + dir.y;
  float low = smoothstep(30.0, -8.0, y) * smoothstep(15.0, 220.0, d);
  #ifdef FOG_THIN
    // The greatest landmarks show through the haze from much further off.
    d *= FOG_THIN;
  #endif
  // How much of the way lies in the thick air near the ground: the mean of exp(-height / 110) from the eye to the spot.
  float a = max(cameraPosition.y - 40.0, -60.0) / 110.0, b = max(y - 40.0, -60.0) / 110.0;
  float layer = abs(b - a) < 0.01 ? exp(-a) : (exp(-a) - exp(-b)) / (b - a);
  float f = 1.0 - exp(-pow(d * uFogD * (0.114 + 0.545 * layer), 1.35));
  c = mix(c, toLin(uCloud), pow(low * 0.92, 1.3));
  return mix(c, fogTint(n), f);
}`;

/** What the sky gives every solid surface: whether the sun reaches it past hills and clouds, and what it mirrors. */
const GLSL_LIGHT = /* glsl */ `
uniform highp sampler2D uLandTop; uniform sampler2D uVeilT; uniform vec4 uVeil; uniform float uSunSpan;
float landLight(vec3 w){
  float s = textureLod(uLandTop, (w.xz + ${HALF.toFixed(1)}) / ${SIZE.toFixed(1)} + ${(0.5 / N).toFixed(7)}, 0.0).r;
  vec2 c = w.xz * 0.00086 + uVeil.xy;
  float veil = smoothstep(0.5, 0.66, textureLod(uVeilT, c, 1.0).g * 0.75 + textureLod(uVeilT, c * 2.7 + 0.3, 1.0).g * 0.25) * uVeil.z;
  float lit = smoothstep(-2.6, -0.1, w.y - s) * (1.0 - veil), deep = uSurf.x - w.y;
  if (uSurf.z > 0.0 && deep > 0.0 && deep < uSurf.w) {
    // Light that came through the waves gathers in a net of bright lines, which drifts over the bottom.
    vec2 p = w.xz + uSunDir.xz * deep * 0.55;
    float b = textureLod(uVeilT, p * 0.07 + uSurf.y * 0.011, 0.0).r - 0.5;
    float n1 = textureLod(uVeilT, p * 0.058 + b * 0.035 + uSurf.y * vec2(0.011, 0.004), 0.0).a, n2 = textureLod(uVeilT, p.yx * 0.049 - b * 0.035 - uSurf.y * vec2(0.005, 0.01), 0.0).a;
    float net = pow(1.0 - min(1.0, abs(n1 - n2) * 2.6), 7.0);
    lit *= exp(-deep * 0.045) * mix(1.0, 0.6 + 2.6 * net, uSurf.z * smoothstep(0.0, 0.7, deep));
  }
  return lit;
}
vec3 skyEnv(vec3 r, float rough){
  vec3 hor = toLin(uHorizon);
  vec3 up = mix(hor, toLin(uZenith), smoothstep(0.0, 0.75, r.y)) + toLin(uGlow) * pow(max(dot(r, uSunDir), 0.0), mix(26.0, 3.0, rough)) * mix(0.9, 0.25, rough);
  return mix(hor * vec3(0.17, 0.18, 0.14), up, smoothstep(-0.1 - 0.5 * rough, 0.14 + 0.5 * rough, r.y));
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

/** One wind for the whole world: gusts roll over the land like waves, 0 calm and 1 strong. Declare uTime first. */
export const GLSL_WIND = /* glsl */ `
const vec2 WIND = vec2(0.86, 0.51);
float gust(vec2 w){
  vec2 p = w * 0.021 - uTime * WIND * 0.36;
  return smoothstep(-0.55, 0.95, sin(p.x * 1.9 + 1.7 * sin(p.y * 1.3)) * 0.5 + sin(p.x * 0.8 - p.y * 2.1 + uTime * 0.11) * 0.3 + sin(dot(p, vec2(3.7, 2.9))) * 0.2);
}`;

/** Reading the surfaces. Colours come as multiples of 1, so they can be laid over any paint. */
export const GLSL_SKIN = /* glsl */ `
uniform sampler2DArray uSkinC, uSkinD;
vec3 skinC(float k, vec2 p){ vec3 c = texture(uSkinC, vec3(p, k)).rgb; return c * c * 4.0; }
vec4 skinD(float k, vec2 p){ return texture(uSkinD, vec3(p, k)) * vec4(2.0, 2.0, 1.0, 1.0) - vec4(1.0, 1.0, 0.0, 0.0); }
vec3 skinCg(float k, vec2 p, vec2 gx, vec2 gy){ vec3 c = textureGrad(uSkinC, vec3(p, k), gx, gy).rgb; return c * c * 4.0; }
vec4 skinDg(float k, vec2 p, vec2 gx, vec2 gy){ return textureGrad(uSkinD, vec3(p, k), gx, gy) * vec4(2.0, 2.0, 1.0, 1.0) - vec4(1.0, 1.0, 0.0, 0.0); }
// Tips a surface by d along the ways in which st grows. n and p are as the eye sees them.
vec3 lean(vec3 n, vec3 p, vec2 st, vec2 d){
  vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 s0 = dFdx(st), s1 = dFdy(st);
  vec3 a = cross(q1, n), b = cross(n, q0);
  vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float m = max(dot(T, T), dot(B, B));
  return m < 1e-14 ? n : normalize(n + (T * d.x + B * d.y) * inversesqrt(m));
}
// A surface laid on from three sides, for shapes that have no grain of their own. \`way\` is which way to tip the normal, in the world.
struct Worn { vec3 c; vec3 way; float r; float h; };
Worn wornBy(float k, vec3 w, vec3 n, float size){
  vec3 f = pow(abs(n), vec3(5.0)); f *= step(0.05, f / (f.x + f.y + f.z)); f /= f.x + f.y + f.z;
  vec3 p = w / size, gx = dFdx(p), gy = dFdy(p);
  Worn q = Worn(vec3(0.0), vec3(0.0), 0.0, 0.0);
  if (f.x > 0.0) { vec4 d = skinDg(k, p.zy, gx.zy, gy.zy); q.c += skinCg(k, p.zy, gx.zy, gy.zy) * f.x; q.way += vec3(0.0, d.y, d.x) * f.x; q.r += d.z * f.x; q.h += d.w * f.x; }
  if (f.y > 0.0) { vec4 d = skinDg(k, p.xz, gx.xz, gy.xz); q.c += skinCg(k, p.xz, gx.xz, gy.xz) * f.y; q.way += vec3(d.x, 0.0, d.y) * f.y; q.r += d.z * f.y; q.h += d.w * f.y; }
  if (f.z > 0.0) { vec4 d = skinDg(k, p.xy, gx.xy, gy.xy); q.c += skinCg(k, p.xy, gx.xy, gy.xy) * f.z; q.way += vec3(d.x, d.y, 0.0) * f.z; q.r += d.z * f.z; q.h += d.w * f.z; }
  return q;
}`;

const C = THREE.ShaderChunk as unknown as Record<string, string>;
C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogDir;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\nvFogDir = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vFogDir;\n${GLSL_FOG}\n${GLSL_LIGHT}\n#endif`;
// The sun's light is stopped by the land and by clouds as well as by what stands near. gLit remembers how much got through.
C.lights_fragment_begin = C.lights_fragment_begin.replace('IncidentLight directLight;', 'IncidentLight directLight; float gLit = 1.0;').replace(/SunLight sunLight;[\s\S]*?#pragma unroll_loop_end/, (sun) =>
  sun
    .replace('getSunLightInfo( sunLight, directLight );', '$&\n#if defined( USE_FOG ) && defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0\ngLit = landLight( vSunShadowWorldPosition.xyz );\n#endif')
    .replace('directLight.color *= ( directLight.visible', 'gLit *= ( directLight.visible')
    .replace(/RE_Direct\([^;]*;/, (all) => `directLight.color *= gLit;\n${all}
#ifdef LEAF_THIN
{
  // Leaves glow when the sun stands behind them.
  float back = saturate( - dot( geometryNormal, directLight.direction ) ), thru = pow( saturate( - dot( geometryViewDir, directLight.direction ) ), 4.0 );
  reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * RECIPROCAL_PI * gThin * ( back * 0.6 + thru * 1.3 );
}
#endif`),
);
C.lights_fragment_maps += `
#if defined( STANDARD ) && defined( USE_FOG ) && defined( RE_IndirectSpecular )
  radiance += skyEnv( normalize( ( vec4( reflect( - geometryViewDir, geometryNormal ), 0.0 ) * viewMatrix ).xyz ), material.roughness ) * ( 0.35 + 0.65 * gLit );
#endif`;
if (!/gLit = landLight[\s\S]*gLit \*= \([\s\S]*color \*= gLit/.test(C.lights_fragment_begin)) throw new Error('three.js has changed how it lights: see materials.ts');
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
    s.fragmentShader = inject(s.fragmentShader, 'common', 'varying float vKind; varying vec2 vKUv; varying vec3 vKP, vKW, vKN, vKT; uniform float uTime, uNight, uFlash, uFade; uniform vec3 uRim, uFlashC; uniform sampler2D uDetail; float kCrack, kRough = 0.82, kMetal = 0.0; vec2 kSt = vec2(0.0), kLean = vec2(0.0); vec3 kWay = vec3(0.0), kGem = vec3(0.0); vec3 kN0; float kHash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }' + GLSL_LAMP + GLSL_SKIN);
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
        diffuseColor.rgb *= 0.82 + 0.34 * mix(0.5, smoothstep(0.22, 0.78, gr), 0.35 + 0.65 * kN);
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
      } else if (vKind > 15.5) {
        float t1 = texture2D(uDetail, vKW.xz * 0.13).r, t2 = texture2D(uDetail, vKW.xz * 0.016).g, t3 = texture2D(uDetail, vKW.zx * 0.47).r;
        diffuseColor.rgb *= mix(vec3(0.82, 0.96, 0.98), vec3(1.16, 1.06, 0.8), smoothstep(0.32, 0.68, t2)) * (0.72 + 0.56 * t1) * mix(1.0, 0.62 + 0.76 * t3, kN);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.36, 0.22) * (0.6 + 0.8 * t3), smoothstep(0.62, 0.8, t1 * 0.6 + t2 * 0.5) * 0.5);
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
      #ifdef K_BUILD
      // What the part is made of: a photographed surface laid over its colour.
      float kPage = -1.0, kSize = 1.0, kAmt = 1.0;
      if (vKind > 0.5 && vKind < 1.5) kRough = 0.34;
      else if (vKind > 1.5 && vKind < 2.5) kRough = 0.6;
      else if (vKind > 2.5 && vKind < 3.5) { kPage = ${page('stone')}; kSt = vKUv * vec2(0.92, 0.44); kSize = 1.8; }
      else if (vKind > 6.5 && vKind < 7.5) { kRough = 0.08; kGem = diffuseColor.rgb; diffuseColor.rgb *= 0.35 * kGem; }
      else if (vKind > 8.9 && vKind < 9.3) { kPage = ${page('wood')}; kSt = vKUv.yx; kSize = 1.3; kAmt = 0.75; }
      else if (vKind > 9.3 && vKind < 9.9) { kPage = ${page('plank')}; kSt = vKUv.yx; kSize = 1.9; }
      else if (vKind > 9.9 && vKind < 10.9) { kPage = ${page('plaster')}; kSt = vKUv; kSize = 2.4; }
      else if (vKind > 10.9 && vKind < 11.9) { kPage = ${page('metal')}; kSt = abs(vKN.y) > 0.6 * length(vKN) ? vKP.xz : vec2(vKP.x + vKP.z, vKP.y); kSize = 1.4; kAmt = 0.7; }
      else if (vKind > 15.5) { kPage = ${page('meadow')}; kSt = vKW.xz; kSize = 2.4; }
      if (kPage >= 0.0) {
        vec2 st = kSt / kSize;
        vec4 sd = skinD(kPage, st);
        float on = kAmt * (1.0 - smoothstep(50.0, 140.0, kD));
        diffuseColor.rgb *= mix(vec3(1.0), skinC(kPage, st), on);
        kLean = sd.xy * on; kRough = sd.z;
      }
      if (vKind > 10.9 && vKind < 11.9) { kMetal = 0.82; kRough = 0.2 + kRough * 0.5; diffuseColor.rgb *= 1.35; }
      #endif
      if (vKind > 5.5 && vKind < 6.5) {
        Worn wn = wornBy(${page('cliff')}, vKW, normalize(vKN), 3.6);
        diffuseColor.rgb *= mix(vec3(1.0), wn.c, 0.9); kWay = wn.way; kRough = wn.r;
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
        if (kLean != vec2(0.0)) normal = lean(normal, -vViewPosition, kSt, kLean);
        if (kWay != vec3(0.0)) normal = normalize(normal + (viewMatrix * vec4(kWay, 0.0)).xyz);
      }`,
    );
    s.fragmentShader = inject(s.fragmentShader, 'roughnessmap_fragment', 'roughnessFactor = kRough;');
    s.fragmentShader = inject(s.fragmentShader, 'metalnessmap_fragment', 'metalnessFactor = kMetal;');
    s.fragmentShader = inject(
      s.fragmentShader,
      'emissivemap_fragment',
      `
      if (vKind > 1.5 && vKind < 2.5) totalEmissiveRadiance += diffuseColor.rgb * (0.12 + uNight * 2.6);
      if (vKind > 3.5 && vKind < 4.5) totalEmissiveRadiance += diffuseColor.rgb * 0.1 * (1.0 - uNight);
      if (vKind > 4.5 && vKind < 5.5) totalEmissiveRadiance += diffuseColor.rgb * (1.9 + 0.6 * sin(uTime * 2.4));
      if (uLampN > 0) totalEmissiveRadiance += diffuseColor.rgb * lampLight(vKW, normalize(vKN));
      if (vKind > 6.5 && vKind < 7.5) {
        // Cut crystal: a deep heart with veils and cracks hanging in it that slide as the eye moves, and light gathered along the edges.
        vec3 cv = normalize(vViewPosition);
        float cn = abs(dot(normal, cv)), cd = length(vViewPosition);
        vec3 ci = (vec4(refract(-cv, normal, 0.64), 0.0) * viewMatrix).xyz, c1 = vKW + ci * 0.22, c2 = vKW + ci * 0.75;
        float near = 1.0 - smoothstep(18.0, 60.0, cd);
        float veil = smoothstep(0.7, 0.98, texture2D(uDetail, vec2((c1.x - c1.z) * 1.5, c1.y * 0.24) * 0.5).b) * 0.7 + smoothstep(0.62, 0.97, texture2D(uDetail, vec2((c2.x + c2.z) * 1.1, c2.y * 0.3 + c2.x * 0.4) * 0.3 + 0.37).b) * 0.45;
        float mist = texture2D(uDetail, vec2(c2.x + c2.z * 0.6, c2.y) * 0.13 + vec2(0.0, uTime * 0.012)).g;
        float face = 0.45 + 0.75 * fract(dot(floor(normalize(vKN) * 6.0 + 0.5), vec3(0.37, 0.71, 0.53)));
        vec3 body = kGem * kGem * mix(vec3(1.0), kGem, 0.3);
        totalEmissiveRadiance += body * face * (0.1 + 0.5 * smoothstep(0.32, 0.75, mist)) * (0.92 + 0.16 * sin(uTime * 1.3 + vKW.x));
        totalEmissiveRadiance += mix(kGem, vec3(1.0), 0.25) * veil * near * 0.42;
        totalEmissiveRadiance += mix(kGem, vec3(1.0), 0.4) * pow(1.0 - cn, 3.6) * 0.8;
        if (vKind < 7.2 && cd < 4.2 && fract(sin(dot(floor(gl_FragCoord.xy * 0.5), vec2(12.9898, 78.233))) * 43758.5453) > smoothstep(1.4, 4.2, cd)) discard;
      }
      if (uFlash > 0.0) {
        // Struck: light runs along the edges of the body and lifts its own colours, so that the movement under it can still be read.
        float fE = 1.0 - abs(dot(normal, normalize(vViewPosition)));
        totalEmissiveRadiance += (uFlashC * (0.05 + 0.95 * fE * fE) + diffuseColor.rgb * uFlashC * 0.45) * uFlash;
      }`,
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
  /** Colour of the cloth that takes a dye. */
  uDye: { value: THREE.Color };
  /** A colour for all of somebody's silk and cloth, and how strongly it covers what was painted there. */
  uCloth: { value: THREE.Vector4 };
}
/** Cloth that ripples: how far, at which moment, and how much a robe spread on the ground is rumpled; the run of bones that carries it, and how much of it lies on the ground. */
export interface Ripple {
  uWave: { value: THREE.Vector3 };
  uHem: { value: THREE.Vector3 };
}
const RIPPLE = {
  head: 'uniform vec3 uWave; uniform vec3 uHem;',
  // Wide sleeves and long hair gather on the ground they would hang through, one layer still above the other.
  pool: 'if (transformed.y < 0.05) transformed.y = mix(transformed.y, 0.012 + 0.038 * exp((transformed.y - 0.05) / 0.038), uHem.z);',
  body: `float hemB = dot(skinWeight, step(vec4(uHem.x), skinIndex) * step(skinIndex, vec4(uHem.y))) * smoothstep(1.0, 0.1, position.y);
    float hemK = hemB * uWave.x;
    float hemA = atan(position.x, position.z);
    // Broad waves that travel down to the hem.
    float hem1 = hemA * 3.0 + position.y * 5.5 + uWave.y, hem2 = position.y * 8.0 - hemA * 5.0 + uWave.y * 1.37;
    // Linings keep a little further in, or they would show through where the cloth dips.
    vec3 hemO = vec3(sin(hemA), 0.1, cos(hemA)) * (sin(hem1) * 0.62 + sin(hem2) * 0.38 - (aFx.y < -0.5 ? 0.75 : 0.0)) * hemK;
    // Spread on the ground: outward in the cut is upward now, so this lays soft folds in it.
    hemO += vec3(sin(hemA), 0.0, cos(hemA)) * (sin(hemA * 9.0 + sin(hemA * 4.0)) * 0.8 + sin(hemA * 17.0 + 1.0) * 0.3 - (aFx.y < -0.5 ? 0.6 : 0.0)) * hemB * uWave.z;`,
};
const still = (): FxUniforms => ({ uFlash: { value: 0 }, uFade: { value: 0 }, uFlashC: { value: new THREE.Color(1, 0.9, 0.75) }, uDye: { value: new THREE.Color(1, 1, 1) }, uCloth: { value: new THREE.Vector4(0, 0, 0, 0) } });

export const propMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true }), 'prop', uberEdit(false), { ...still() });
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
export function treeMat(map: THREE.Texture | null, { shade, limber = 0.012, bare = 0, grand = false }: { shade: string; limber?: number; bare?: number; grand?: boolean }) {
  const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide });
  // Card edges are smoothed along with the edges of solid shapes.
  mat.alphaToCoverage = true;
  return patch(
    mat,
    grand ? 'tree-grand' : 'tree',
    (s) => {
      if (grand) s.fragmentShader = `#define FOG_THIN 0.52\n${s.fragmentShader}`;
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
      s.fragmentShader = inject(s.fragmentShader, 'common', 'uniform vec3 uShade; uniform float uNight, uBare; varying vec3 vKW, vKN; varying float vLeaf, vUp; vec2 kSt, kLean;' + GLSL_LAMP + GLSL_SKIN + (grand ? GLSL_CLIFF : ''));
      s.fragmentShader = inject(
        s.fragmentShader,
        'color_fragment',
        `{
          vec3 bn = abs(vKN); kSt = (bn.x > bn.z ? vKW.zy : vKW.xy) / ${grand ? '5.0' : '1.3'}; kLean = vec2(0.0);
          vec3 bc = skinC(${page('bark')}, kSt); vec4 bd = skinD(${page('bark')}, kSt);
          if (vLeaf < 0.5) { diffuseColor.rgb *= mix(vec3(1.0), bc, 0.9); kLean = bd.xy; }
        }`,
      );
      // Bark the size of a cliff takes its grain from one.
      if (grand) s.fragmentShader = inject(s.fragmentShader, 'color_fragment', 'if (vLeaf < 0.5) { cliffAt(normalize(vKN)); diffuseColor.rgb *= pow(cliff(vKW * vec3(0.07, 0.022, 0.07)) * 2.0, vec3(1.2)) * mix(vec3(1.0), cliff(vKW * vec3(0.3, 0.1, 0.3)) * 2.0, 0.6); }');
      s.fragmentShader = inject(s.fragmentShader, 'color_fragment', 'diffuseColor.rgb *= mix(vec3(1.0), mix(uShade, vec3(1.08), smoothstep(-0.55, 0.85, vUp)), vLeaf); if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb, vec3(0.1, 0.17, 0.15)), uBare * vLeaf);');
      // A card carries the roundness of its clump, so its back lights like its front.
      s.fragmentShader = inject(s.fragmentShader, 'normal_fragment_begin', 'normal = normalize(vNormal); if (vLeaf < 0.5) normal = lean(normal, -vViewPosition, kSt, kLean);');
      s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', 'totalEmissiveRadiance += diffuseColor.rgb * 0.1 * vLeaf * (1.0 - uNight); if (uLampN > 0) totalEmissiveRadiance += diffuseColor.rgb * lampLight(vKW, normalize(vKN));');
      s.fragmentShader = s.fragmentShader.replace(
        '#include <lights_lambert_pars_fragment>',
        C.lights_lambert_pars_fragment.replace('saturate( dot( geometryNormal, directLight.direction ) )', '(vLeaf > 0.5 ? 0.2 + 0.8 * smoothstep(-0.75, 0.8, dot( geometryNormal, directLight.direction )) : saturate( dot( geometryNormal, directLight.direction ) ))'),
      );
    },
    { uShade: { value: new THREE.Color(shade) }, uLimber: { value: limber }, uBare: { value: bare } },
  );
}

/** The chiselled cliff laid on a shape from three sides. Call cliffAt with the normal first. */
export const GLSL_CLIFF = /* glsl */ `
uniform sampler2D uRock; vec3 gCliff;
void cliffAt(vec3 n){ gCliff = pow(abs(n), vec3(5.0)); gCliff /= gCliff.x + gCliff.y + gCliff.z; }
vec3 cliff(vec3 p){ return texture2D(uRock, p.zy).rgb * gCliff.x + texture2D(uRock, p.xz).rgb * gCliff.y + texture2D(uRock, p.xy).rgb * gCliff.z; }`;

/**
 * Sculpted rock that carries no picture of its own (see art/crags.py). It wears the cliff, with the land's colour on its
 * ledges. `aRock` tells how open each point lies, how worn it is, and whether it was carved. With `land` it takes the
 * colour of the ground it lies on.
 */
export function cragMat({ c, top = '#8aa253', cut = '#b9b5a6', cap = 1, moss = 1, grand = false, land = false }: { c: string; top?: string; cut?: string; cap?: number; moss?: number; grand?: boolean; land?: boolean }) {
  return patch(
    new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }),
    land ? 'crag-land' : grand ? 'crag-grand' : 'crag',
    (s) => {
      if (land) {
        s.vertexShader = inject(s.vertexShader, 'common', 'uniform sampler2D uGround; varying vec3 vLand;');
        s.vertexShader = inject(s.vertexShader, 'fog_vertex', `vLand = textureLod(uGround, (kM[3].xz + ${HALF.toFixed(1)}) / ${(HALF * 2).toFixed(1)}, 2.0).rgb;`);
        s.fragmentShader = inject(s.fragmentShader, 'common', 'varying vec3 vLand;');
      }
      if (grand) s.fragmentShader = `#define FOG_THIN 0.52\n${s.fragmentShader}`;
      s.vertexShader = inject(s.vertexShader, 'common', 'attribute vec3 aRock; varying vec3 vRock, vMW, vMN;');
      s.vertexShader = inject(
        s.vertexShader,
        'begin_vertex',
        `mat4 kM = modelMatrix;
        #ifdef USE_INSTANCING
          kM = modelMatrix * instanceMatrix;
        #endif
        vRock = aRock; vMW = (kM * vec4(position, 1.0)).xyz; vMN = mat3(kM) * normal;`,
      );
      s.fragmentShader = inject(s.fragmentShader, 'common', `varying vec3 vRock, vMW, vMN; uniform sampler2D uDetail; uniform vec3 uTop, uCut; uniform float uCap, uMoss, uNight;${GLSL_LAMP}${GLSL_CLIFF}${GLSL_SKIN}\nWorn gWorn;\n`);
      s.fragmentShader = inject(
        s.fragmentShader,
        'color_fragment',
        `${land ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vLand * 1.1, 0.6);' : ''}
        vec3 gn = normalize(vMN);
        cliffAt(gn);
        float nearK = 1.0 - smoothstep(20.0, 170.0, length(vMW - cameraPosition));
        vec3 r1 = cliff(vMW * 0.026);
        gWorn = wornBy(vRock.b > 0.5 ? ${page('stone')} : ${page('cliff')}, vMW, gn, vRock.b > 0.5 ? 2.6 : ${grand ? '11.0' : '5.0'});
        vec3 r2 = gWorn.c;
        float big = texture2D(uDetail, vMW.xz * 0.011 + vMW.y * 0.013).g;
        vec3 rock = diffuseColor.rgb * pow(r1 * 2.0, vec3(1.35)) * mix(vec3(1.0), r2, 0.5 + 0.5 * nearK) * (0.72 + 0.56 * big);
        rock = mix(rock, rock * vec3(0.72, 0.95, 0.62), smoothstep(0.42, 0.7, big) * 0.6 * uMoss);
        rock *= mix(0.4, 1.0, vRock.r) * (1.0 + 0.35 * vRock.g);
        // Worked stone keeps its own pale colour, scarred rather than split.
        vec3 cut = uCut * r2 * mix(0.34, 1.0, vRock.r) * (0.78 + 0.5 * vRock.g) * (0.8 + 0.4 * big);
        rock = mix(rock, cut, vRock.b);
        diffuseColor.rgb = mix(rock, ${land ? 'vLand' : 'uTop'} * (0.72 + 0.28 * r2.g), smoothstep(0.5, 0.8, gn.y + (r1.g - 0.5) * 0.8) * uCap);`,
      );
      s.fragmentShader = inject(s.fragmentShader, 'roughnessmap_fragment', 'roughnessFactor = gWorn.r;');
      s.fragmentShader = inject(s.fragmentShader, 'normal_fragment_begin', 'normal = normalize(normal + (viewMatrix * vec4(gWorn.way, 0.0)).xyz);');
      s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', 'if (uLampN > 0) totalEmissiveRadiance += diffuseColor.rgb * lampLight(vMW, gn);');
    },
    { uTop: { value: new THREE.Color(top) }, uCut: { value: new THREE.Color(cut) }, uCap: { value: cap }, uMoss: { value: moss } },
  );
}

/** How much of the sky's light skin keeps in the shade, by colour: it grows warmer there, never grey. The fallen are lilac. */
const SHADE = { living: new THREE.Color(1.95, 1.5, 1.42), fallen: new THREE.Color(1.6, 1.4, 1.75) };
export type Skin = keyof typeof SHADE;
/** People take the sun's shadow only from things half a metre off or more: it is too coarse for a body to shade itself. */
const farShade = (s: Shader) => (s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', C.lights_fragment_begin.replace('sunLightShadow = sunLightShadows[ i ];', 'sunLightShadow = sunLightShadows[ i ]; sunLightShadow.shadowBias -= 0.55 / uSunSpan;')));
/**
 * Skin is known by what the sheet says it is made of, or by its colour: warm and pale, so neither cloth nor gold. The light turns softly round it.
 * `veil` is for paint laid over skin: wherever it is thin, it is lit as the skin beneath it.
 */
export function skinEdit(s: Shader, ramp: string, veil = false) {
  farShade(s);
  s.fragmentShader = inject(
    s.fragmentShader,
    'common',
    `uniform vec3 uTone; float gSkin;
    float skinness(vec3 c){
      float l = dot(c, vec3(0.299, 0.587, 0.114)), a = (c.r - c.g) / max(l, 0.02), b = (c.g - c.b) / max(l, 0.02);
      float warm = smoothstep(0.02, 0.2, a) * (1.0 - smoothstep(1.0, 1.5, a)) * smoothstep(-0.16, 0.02, b) * (1.0 - smoothstep(0.34, 0.5, b));
      return (uTone.b > uTone.r ? 1.0 : warm) * smoothstep(0.1, 0.3, l);
    }`,
  );
  const sun = 'dot( geometryNormal, directLight.direction )';
  s.fragmentShader = s.fragmentShader.replace('#include <lights_lambert_pars_fragment>', C.lights_lambert_pars_fragment);
  s.fragmentShader = s.fragmentShader.replace(`float dotNL = ${ramp};`, `float dotNL = mix(${ramp}, smoothstep(-0.45, 0.8, ${sun}) * 0.95, gSkin);`);
  s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', '', veil ? 'gSkin = mix(1.0, skinness(diffuseColor.rgb), smoothstep(0.5, 0.9, diffuseColor.a));' : 'gSkin = vKUv.x > 5.5 ? gBare : vKUv.x > 4.5 ? 1.0 : skinness(diffuseColor.rgb);');
  s.fragmentShader = inject(
    s.fragmentShader,
    'lights_fragment_end',
    `if (gSkin > 0.0) {
      vec3 sBase = max(diffuseColor.rgb, vec3(0.001)), sW = vec3(0.299, 0.587, 0.114);
      float sSky = dot(reflectedLight.indirectDiffuse / sBase, sW), sSun = dot(reflectedLight.directDiffuse / sBase, sW);
      reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, diffuseColor.rgb * uTone * sSky, gSkin * (1.0 - smoothstep(0.0, 1.0, sSun / max(sSky * 1.9, 0.001))));
    }`,
  );
}
export const skinTone = (skin: Skin) => ({ uTone: { value: SHADE[skin] } });

/**
 * How hair, metal, jade and silk answer the light, on top of what is painted on them. `vKUv.x` says which it is.
 * Hair shines in bands across its strands, which wander as it moves; metal and jade mirror the sky; silk has a soft gleam in its folds.
 */
const GLOSS = /* glsl */ `
#ifdef USE_FOG
if (vKUv.x > 0.5 && vKUv.x < 4.5) {
  vec3 gN = geometryNormal, gV = geometryViewDir, gL = directLight.direction, gH = normalize(gL + gV), gSun = directLight.color * RECIPROCAL_PI, gC = diffuseColor.rgb, gO = vec3(0.0);
  float gF = pow(1.0 - saturate(dot(gN, gV)), 4.0), gNH = saturate(dot(gN, gH)), gS = smoothstep(-0.1, 0.45, dot(gN, gL)), gSky = 0.35 + 0.65 * gLit;
  if (vKUv.x < 1.5) {
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv);
    // Along a strand the place across the lock stays the same.
    vec3 t = q0 * s1.x - q1 * s0.x;
    t -= gN * dot(t, gN);
    float l = dot(t, t);
    if (l > 1e-16) {
      vec3 gUp = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
      t *= inversesqrt(l) * (dot(t, gUp) > 0.0 ? -1.0 : 1.0);
      float grain = texture2D(uDetail, vec2(vMapUv.x * 46.0, vMapUv.y * 1.3)).r - 0.5;
      vec3 a = normalize(t + gN * (grain * 0.55 - 0.10)), b = normalize(t + gN * (grain * 0.75 + 0.14));
      float ah = dot(a, gH), bh = dot(b, gH), as = dot(a, normalize(gV + gUp));
      // A lock never shines from end to end: the light breaks up along it.
      float broken = smoothstep(0.34, 0.66, texture2D(uDetail, vec2(vMapUv.x * 9.0, vMapUv.y * 3.1)).g);
      gO = gSun * gS * (pow(sqrt(max(0.0, 1.0 - ah * ah)), 130.0) * 0.14 * (0.3 + gC * 2.2) + pow(sqrt(max(0.0, 1.0 - bh * bh)), 34.0) * (gC * 0.85 + 0.005)) * (0.3 + 0.7 * broken);
      gO += toLin(uZenith) * (pow(sqrt(max(0.0, 1.0 - as * as)), 44.0) * (0.022 + gC * 0.42) * (0.45 + 0.55 * broken) + gF * 0.04) * gSky;
    }
  } else if (vKUv.x < 3.5) {
    vec3 gR = normalize((vec4(reflect(-gV, gN), 0.0) * viewMatrix).xyz);
    if (vKUv.x < 2.5) {
      reflectedLight.directDiffuse *= 0.55; reflectedLight.indirectDiffuse *= 0.55;
      gO = skyEnv(gR, 0.22) * gSky * mix(gC, vec3(1.0), gF * 0.6) * 1.05 + gSun * gS * pow(gNH, 70.0) * mix(gC, vec3(1.0), 0.25) * 9.0;
    } else gO = gC * 0.10 + skyEnv(gR, 0.08) * gSky * (0.05 + 0.75 * gF) + gSun * gS * pow(gNH, 160.0) * 11.0;
  } else {
    float lum = dot(gC, vec3(0.3, 0.59, 0.11));
    gO = (gSun * gS * pow(gNH, 14.0) * 0.30 + toLin(uHorizon) * gF * gSky * 0.10) * mix(gC, vec3(1.0), 0.18) * (1.0 - 0.55 * smoothstep(0.35, 0.9, lum));
  }
  reflectedLight.directDiffuse += gO;
}
#endif`;

/** Per-creature instance: same program, its own hit flash and dissolve. */
export function creatureMat(map?: THREE.Texture, tint = '#fff', glow = true, ripple?: Ripple, skin: Skin = 'living') {
  const fx = still();
  if (map) {
    // Painted creatures: paint much greener than it is red glows, and so do amber eyes.
    const mat = new THREE.MeshLambertMaterial({ map, color: tint, side: glow ? THREE.FrontSide : THREE.DoubleSide });
    patch(
      mat,
      glow ? 'creature-map' : 'figure-map',
      (s) => {
        uberEdit(true)(s);
        if (ripple) {
          s.vertexShader = inject(s.vertexShader, 'common', RIPPLE.head);
          s.vertexShader = inject(s.vertexShader, 'beginnormal_vertex', `${RIPPLE.body}
            objectNormal = normalize(objectNormal - vec3(cos(hemA), 0.0, -sin(hemA)) * (cos(hem1) * 1.86 - cos(hem2) * 1.9) * hemK / 0.3 * (dot(objectNormal.xz, vec2(sin(hemA), cos(hemA))) < 0.0 ? -1.0 : 1.0));`);
          s.vertexShader = inject(s.vertexShader, 'begin_vertex', 'transformed += hemO;');
          s.vertexShader = inject(s.vertexShader, 'skinning_vertex', RIPPLE.pool);
        }
        if (!glow) {
          // Linings are seen only from inside the garment.
          s.vertexShader = inject(inject(s.vertexShader, 'common', 'varying float vIn;'), 'begin_vertex', 'vIn = aFx.y < -0.5 ? 1.0 : 0.0;');
          s.fragmentShader = inject(inject(s.fragmentShader, 'common', 'varying float vIn; uniform vec3 uDye; uniform vec4 uCloth; float gBare;'), 'color_fragment', `if (vIn > 0.5 && !gl_FrontFacing) discard;
          // Pale cloth takes the dye; the bare throat painted on the same sheet does not.
          if (vKUv.x > 5.5) { gBare = smoothstep(0.15, 0.205, (diffuseColor.r - diffuseColor.g) / max(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.02)); diffuseColor.rgb *= mix(uDye, vec3(1.0), gBare); }
          if (uCloth.a > 0.0 && (vKUv.x < 0.5 || abs(vKUv.x - 4.0) < 0.5 || vKUv.x > 5.5)) {
            // Folds and weave stay as they were painted. Gold thread takes no dye, and neither does skin.
            float cL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), cG = smoothstep(0.32, 0.6, (diffuseColor.r - diffuseColor.b) / max(cL, 0.03)) * smoothstep(0.1, 0.24, cL);
            diffuseColor.rgb = mix(diffuseColor.rgb, uCloth.rgb * (0.1 + 1.5 * sqrt(cL)) * 0.82, uCloth.a * (1.0 - cG) * (vKUv.x > 5.5 ? 1.0 - gBare : 1.0));
          }`);
        }
        if (!glow) {
          s.fragmentShader = inject(s.fragmentShader, 'lights_fragment_end', GLOSS);
          skinEdit(s, 'smoothstep(-0.04, 0.34, dot( geometryNormal, directLight.direction )) * 0.92');
        }
        // Light round the edge takes the colour of what it falls on, or black hair and black silk would turn khaki.
        if (!glow) s.fragmentShader = s.fragmentShader.replace('outgoingLight += uRim * rimT', 'rimT *= smoothstep(0.0, 0.42, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))); outgoingLight += uRim * mix(diffuseColor.rgb, vec3(1.0), 0.35) * rimT');
        // People wear jade and sky blue that must not light up, and open sleeves and skirts seen from within.
        if (glow) s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', 'totalEmissiveRadiance += diffuseColor.rgb / diffuse * max(smoothstep(0.1, 0.3, (diffuseColor.g - diffuseColor.r) / diffuse.g), smoothstep(0.45, 0.7, (diffuseColor.r - diffuseColor.b) / diffuse.r) * 0.6) * (0.75 + 0.3 * sin(uTime * 2.4));\n// A dyed coat, after its lights have been found: they keep their own colour.\nif (uCloth.a > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, uCloth.rgb * (0.05 + 1.6 * dot(diffuseColor.rgb, vec3(0.42, 0.46, 0.12))), uCloth.a);');
        if (glow) s.fragmentShader = inject(s.fragmentShader, 'common', 'uniform vec4 uCloth;');
      },
      { ...fx, ...ripple, ...(glow ? {} : skinTone(skin)) },
    );
    return { mat, fx };
  }
  const mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'creature', uberEdit(true), { ...fx });
  return { mat, fx };
}

/** Sculpted demons: paint, fine relief, and a sheet that says what each part is made of: red glows, green is rough, blue is metal. */
export function fiendMat(map: THREE.Texture, relief: THREE.Texture, stuff: THREE.Texture, tint = '#fff') {
  const fx = still();
  const uEmber = { value: 1 };
  // A dye keeps light and dark but gives them one colour; the fourth number says how strongly. The second one is for whatever glows.
  const uDye = { value: new THREE.Vector4(0, 0, 0, 0) };
  const uHue = { value: new THREE.Vector4(0, 0, 0, 0) };
  const mat = patch(
    new THREE.MeshStandardMaterial({ map, normalMap: relief, roughnessMap: stuff, color: tint, roughness: 1, metalness: 0 }),
    'fiend',
    (s) => {
      uberEdit(true)(s);
      s.fragmentShader = s.fragmentShader.replace('roughnessFactor = kRough;', '').replace('metalnessFactor = kMetal;', 'metalnessFactor = texelRoughness.b;');
      s.fragmentShader = inject(s.fragmentShader, 'common', 'uniform float uEmber; uniform vec4 uDye, uHue;');
      // Embers breathe. Skin lets a little warm light through where it turns away from the sun.
      s.fragmentShader = inject(s.fragmentShader, 'emissivemap_fragment', `float ember = texelRoughness.r * texelRoughness.r;
      totalEmissiveRadiance += mix(diffuseColor.rgb, uHue.rgb * (0.25 + dot(diffuseColor.rgb, vec3(0.45, 0.5, 0.2))), uHue.a) * ember * uEmber * (2.6 + 0.7 * sin(uTime * 2.1 + vKP.y * 3.0));
      // Even in the shade the sky shows what it is made of.
      totalEmissiveRadiance += diffuseColor.rgb * vec3(0.24, 0.2, 0.2) * (0.75 + 0.5 * max(0.0, vKN.y)) * (1.0 - uNight * 0.7);`);
      s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `diffuseColor.rgb = pow(diffuseColor.rgb, vec3(0.86)) * 1.12;
      #include <roughnessmap_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb, uDye.rgb * (0.06 + 1.55 * dot(diffuseColor.rgb, vec3(0.42, 0.46, 0.12))), uDye.a * (1.0 - 0.75 * texelRoughness.r));`);
      s.fragmentShader = s.fragmentShader.replace('outgoingLight += uRim * rimT', 'outgoingLight += uRim * mix(diffuseColor.rgb, vec3(1.0), 0.3) * rimT');
    },
    { ...fx, uEmber, uDye, uHue },
  );
  return { mat, fx, uEmber, uDye, uHue };
}

export function outlineMat(width: number, color = 0x2e211f, ripple?: Ripple) {
  const uFade = { value: 0 };
  const mat = patch(
    new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }),
    ripple ? 'outline-cloth' : 'outline',
    (s) => {
      s.vertexShader = inject(s.vertexShader, 'common', 'uniform float uW; attribute vec2 aFx;');
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', // Thinner up close, so portraits keep a fine line.
        'vec3 transformed = position + normal * uW * clamp(distance(cameraPosition, modelMatrix[3].xyz) * 0.13, 0.22, 1.0) * (aFx.y < -0.5 ? -1.0 : 1.0);' + (ripple ? `${RIPPLE.body} transformed += hemO;` : ''));
      if (ripple) s.vertexShader = inject(inject(s.vertexShader, 'common', RIPPLE.head), 'skinning_vertex', RIPPLE.pool);
      s.fragmentShader = inject(s.fragmentShader, 'common', 'uniform float uFade;');
      s.fragmentShader = inject(s.fragmentShader, 'color_fragment', 'if (uFade > 0.05) discard;');
    },
    { uW: { value: width }, uFade, ...ripple },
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
    // Its colour is linear already.
    fragmentShader: `uniform vec3 uC; uniform float uO,uE,uTime; varying vec3 vN,vV,vP;
      void main(){ float f = pow(1.0-abs(dot(normalize(vN),normalize(vV))), uE);
      float w = 0.8+0.2*sin(vP.y*5.0 - uTime*3.0 + vP.x*3.0);
      gl_FragColor = vec4(uC*(0.3+f*1.9)*w, uO*(0.16+f*0.9)); }`,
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
  const lin = (d: Uint8Array, srgb: boolean, n = N, keep = true) => {
    const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, n, n, THREE.RGBAFormat);
    // Only the graphics card needs some of these: once it has them, the memory goes back.
    if (!keep)
      t.onUpdate = () => {
        t.source.data = { data: null, width: n, height: n };
        t.onUpdate = null;
      };
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  U.uGround.value = lin(hf.color, true, N, false);
  U.uGData.value = lin(hf.data, false);
  // Never blurred: a road seen from afar is in the ground's colour already.
  const p = new THREE.DataTexture(hf.path as Uint8Array<ArrayBuffer>, N, N, THREE.RGBAFormat);
  p.magFilter = p.minFilter = THREE.LinearFilter;
  p.needsUpdate = true;
  U.uPath.value = p;
  U.uSoilA.value = lin(hf.soilA, false, SOIL_N, false);
  U.uSoilB.value = lin(hf.soilB, false, SOIL_N, false);
  hf.color = hf.soilA = hf.soilB = new Uint8Array(0);
  U.uDetail.value = U.uVeilT.value = detailTexture();
}

/** Shows a piece of land that has changed since the world was made. */
export function patchWorld(renderer: THREE.WebGLRenderer, p: Patch) {
  const put = (to: THREE.DataTexture | null, data: Float32Array | Uint8Array, half = 1) => {
    if (!to) return;
    const from = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, p.w / half, p.d / half, to.format as THREE.PixelFormat, to.type);
    from.colorSpace = to.colorSpace;
    from.needsUpdate = true;
    renderer.copyTextureToTexture(from, to, null, new THREE.Vector2(p.i / half, p.j / half));
    from.dispose();
  };
  put(U.uHeight.value, p.h);
  put(U.uPath.value, p.path);
  put(U.uGround.value, p.color);
  put(U.uGData.value, p.data);
  put(U.uSoilA.value, p.soilA, 2);
  put(U.uSoilB.value, p.soilB, 2);
}

export interface PartOpts {
  c: string;
  /** Colour at the top of the part, for a vertical gradient. */
  c2?: string;
  p?: V3;
  r?: V3;
  s?: V3 | number;
  /**
   * 0 plain, 1 roof tiles, 2 lit at night, 3 masonry, 4 foliage, 5 always glowing, 6 rock (6.3 keeps its own colour), 7 crystal (7.3 also stays whole before the eye), 8 fur along z, 8.5 fur along y,
   * 9 timber, 9.5 boards, 10 plaster, 11 bronze, 12 brocade, 13 silk, 14 bark (14.5 without moss), 15 bamboo, 16 turf.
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
    const metric = (kind >= 9 && kind < 11) || (kind >= 14 && kind < 16) || (kind === 3 && flatBox);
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
